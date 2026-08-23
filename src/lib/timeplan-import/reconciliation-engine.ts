/**
 * TPI-7: Reconciliation Engine
 *
 * Pure, deterministic reconciliation engine that compares:
 *   BASELINE (previous transformed_snapshot) — optional
 *   CURRENT (live project_tasks)
 *   INCOMING (new transformed_snapshot)
 *
 * Produces a ReconciliationResult describing all changes needed.
 *
 * Architecture Principles:
 *   - NO database access (pure function on pre-loaded data)
 *   - NO random IDs in comparison logic
 *   - NO fuzzy matching
 *   - NO format-specific logic
 *   - Deterministic: same input → identical output
 *   - Stable ordering via source sequence / canonicalId
 *
 * Identity Strategy:
 *   Primary key: external_source + external_task_id
 *   Tasks without external identity → UNMATCHED
 *   Tasks with identity collision → CONFLICT
 *
 * Three-Way Comparison:
 *   If BASELINE available:
 *     BASELINE == CURRENT && INCOMING != BASELINE → safe UPDATE
 *     BASELINE != CURRENT && INCOMING != BASELINE → CONFLICT
 *     BASELINE != CURRENT && INCOMING == BASELINE → no incoming change (keep CURRENT)
 *   If BASELINE unavailable:
 *     Two-way only: CURRENT vs INCOMING (less safe, documented limitation)
 */

import type {
  CanonicalTimeplan,
  CanonicalTimeplanItem,
  CanonicalTimeplanDependency,
  ImportSourceFormat,
} from './types';
import type {
  ReconciliationResult,
  ReconciliationItem,
  ReconciliationSummary,
  ReconciliationInput,
  ReconciliationAction,
  ReconciliationWarning,
  DependencyChange,
  DependencyAction,
  FieldChange,
  ExistingTaskRecord,
  ExistingDependencyRecord,
} from './reconciliation-types';

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN ENTRY POINT
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Run the deterministic reconciliation engine.
 *
 * Given the same inputs, this function ALWAYS produces the same output.
 * No randomness, no timestamps in comparison logic, no AI/fuzzy matching.
 */
export function reconcile(input: ReconciliationInput): ReconciliationResult {
  const { projectId, importId, incoming, existingTasks, existingDependencies, baseline, baselineImportId } = input;

  const source = incoming.source.format;
  const warnings: ReconciliationWarning[] = [];

  // ─── Step 1: Build identity maps ────────────────────────────────────────────

  // Map: external_source + external_task_id → existing task record
  const existingByExternalId = new Map<string, ExistingTaskRecord>();
  const existingById = new Map<string, ExistingTaskRecord>();

  for (const task of existingTasks) {
    existingById.set(task.id, task);
    if (task.external_source && task.external_task_id) {
      const key = buildExternalKey(task.external_source, task.external_task_id);
      if (existingByExternalId.has(key)) {
        warnings.push({
          code: 'DUPLICATE_EXTERNAL_ID_EXISTING',
          message: `Duplicate external identity in existing tasks: ${key}`,
          relatedId: task.id,
        });
      }
      existingByExternalId.set(key, task);
    }
  }

  // Map: canonicalId → incoming item
  const incomingByCanonicalId = new Map<string, CanonicalTimeplanItem>();
  const incomingByExternalId = new Map<string, CanonicalTimeplanItem>();

  for (const item of incoming.items) {
    incomingByCanonicalId.set(item.canonicalId, item);
    const key = buildExternalKey(item.externalSource, item.externalTaskId);
    if (incomingByExternalId.has(key)) {
      warnings.push({
        code: 'DUPLICATE_EXTERNAL_ID_INCOMING',
        message: `Duplicate external identity in incoming timeplan: ${key} (task: ${item.name})`,
        relatedId: item.canonicalId,
      });
    }
    incomingByExternalId.set(key, item);
  }

  // Map: baseline items (if available)
  const baselineByExternalId = new Map<string, CanonicalTimeplanItem>();
  if (baseline) {
    for (const item of baseline.items) {
      const key = buildExternalKey(item.externalSource, item.externalTaskId);
      baselineByExternalId.set(key, item);
    }
  }

  const threeWayAvailable = baseline !== null && baselineByExternalId.size > 0;

  // ─── Step 2: Classify each incoming item ────────────────────────────────────

  const items: ReconciliationItem[] = [];
  const matchedExistingIds = new Set<string>();

  for (let i = 0; i < incoming.items.length; i++) {
    const item = incoming.items[i];
    const externalKey = buildExternalKey(item.externalSource, item.externalTaskId);

    // Check if identity is present
    if (!item.externalTaskId || !item.externalSource) {
      items.push({
        action: 'UNMATCHED',
        canonicalId: item.canonicalId,
        existingTaskId: null,
        externalSource: item.externalSource || null,
        externalTaskId: item.externalTaskId || null,
        taskName: item.name,
        itemType: item.itemType,
        changedFields: [],
        reason: 'Missing external identity (external_source or external_task_id)',
        sourceSequence: i,
      });
      continue;
    }

    // Try to find existing match
    const existingMatch = existingByExternalId.get(externalKey);

    if (!existingMatch) {
      // NEW: no existing task with this external identity
      items.push({
        action: 'CREATE',
        canonicalId: item.canonicalId,
        existingTaskId: null,
        externalSource: item.externalSource,
        externalTaskId: item.externalTaskId,
        taskName: item.name,
        itemType: item.itemType,
        changedFields: [],
        reason: 'No existing task matches this external identity',
        sourceSequence: i,
        parentCanonicalId: item.parentCanonicalId,
      });
      continue;
    }

    // Mark this existing task as matched
    matchedExistingIds.add(existingMatch.id);

    // Compare fields
    const baselineItem = threeWayAvailable ? baselineByExternalId.get(externalKey) : null;
    const comparison = compareFields(item, existingMatch, baselineItem);

    if (comparison.hasConflict) {
      // Three-way conflict detected
      items.push({
        action: 'CONFLICT',
        canonicalId: item.canonicalId,
        existingTaskId: existingMatch.id,
        externalSource: item.externalSource,
        externalTaskId: item.externalTaskId,
        taskName: item.name,
        itemType: item.itemType,
        changedFields: comparison.changes,
        reason: comparison.conflictReason || 'Manual modification conflicts with incoming change',
        sourceSequence: i,
        parentCanonicalId: item.parentCanonicalId,
        existingParentTaskId: existingMatch.parent_task_id,
        parentChanged: comparison.parentChanged,
      });
    } else if (comparison.changes.length === 0 && !comparison.parentChanged) {
      // UNCHANGED
      items.push({
        action: 'UNCHANGED',
        canonicalId: item.canonicalId,
        existingTaskId: existingMatch.id,
        externalSource: item.externalSource,
        externalTaskId: item.externalTaskId,
        taskName: item.name,
        itemType: item.itemType,
        changedFields: [],
        reason: 'All reconcilable fields are equivalent',
        sourceSequence: i,
        parentCanonicalId: item.parentCanonicalId,
        existingParentTaskId: existingMatch.parent_task_id,
        parentChanged: false,
      });
    } else {
      // MODIFIED
      items.push({
        action: 'UPDATE',
        canonicalId: item.canonicalId,
        existingTaskId: existingMatch.id,
        externalSource: item.externalSource,
        externalTaskId: item.externalTaskId,
        taskName: item.name,
        itemType: item.itemType,
        changedFields: comparison.changes,
        reason: `${comparison.changes.length} field(s) changed${comparison.parentChanged ? ' + hierarchy change' : ''}`,
        sourceSequence: i,
        parentCanonicalId: item.parentCanonicalId,
        existingParentTaskId: existingMatch.parent_task_id,
        parentChanged: comparison.parentChanged,
      });
    }
  }

  // ─── Step 3: Detect REMOVED candidates ──────────────────────────────────────
  // Only tasks that were previously imported from the SAME source qualify

  for (const existingTask of existingTasks) {
    if (matchedExistingIds.has(existingTask.id)) continue;

    // Only imported tasks from the same source are removal candidates
    if (
      existingTask.activity_source === 'imported' &&
      existingTask.external_source === source &&
      existingTask.external_source !== null &&
      existingTask.external_task_id !== null
    ) {
      const externalKey = buildExternalKey(existingTask.external_source, existingTask.external_task_id);
      // Verify it's genuinely not in the incoming set
      if (!incomingByExternalId.has(externalKey)) {
        items.push({
          action: 'REMOVE',
          canonicalId: null,
          existingTaskId: existingTask.id,
          externalSource: existingTask.external_source as ImportSourceFormat,
          externalTaskId: existingTask.external_task_id,
          taskName: existingTask.task_name,
          itemType: existingTask.is_milestone ? 'MILESTONE' : 'TASK',
          changedFields: [],
          reason: 'Existing imported task no longer present in source',
          sourceSequence: existingTask.sequence_no + 100000, // Sort after incoming items
          existingParentTaskId: existingTask.parent_task_id,
        });
      }
    }
    // Tasks with activity_source = 'manual' or 'template' or null are NEVER removal candidates
    // Tasks from a different external_source are NEVER removal candidates
  }

  // ─── Step 4: Reconcile dependencies ─────────────────────────────────────────

  const dependencyChanges = reconcileDependencies(
    incoming,
    existingDependencies,
    existingTasks,
    existingByExternalId,
    incomingByCanonicalId,
    source,
    warnings
  );

  // ─── Step 5: Sort items deterministically ───────────────────────────────────

  items.sort((a, b) => {
    // Sort by action priority: CONFLICT first, then CREATE, UPDATE, REMOVE, UNCHANGED, UNMATCHED
    const actionOrder: Record<ReconciliationAction, number> = {
      CONFLICT: 0, CREATE: 1, UPDATE: 2, REMOVE: 3, UNCHANGED: 4, UNMATCHED: 5,
    };
    const orderDiff = actionOrder[a.action] - actionOrder[b.action];
    if (orderDiff !== 0) return orderDiff;
    // Within same action, sort by source sequence (deterministic)
    return a.sourceSequence - b.sourceSequence;
  });

  // ─── Step 6: Build summary ──────────────────────────────────────────────────

  const conflicts = items.filter(i => i.action === 'CONFLICT');
  const hierarchyChanges = items.filter(i => i.parentChanged === true).length;

  const summary: ReconciliationSummary = {
    totalItems: items.length,
    newTasks: items.filter(i => i.action === 'CREATE').length,
    modifiedTasks: items.filter(i => i.action === 'UPDATE').length,
    unchangedTasks: items.filter(i => i.action === 'UNCHANGED').length,
    removedCandidates: items.filter(i => i.action === 'REMOVE').length,
    unmatchedTasks: items.filter(i => i.action === 'UNMATCHED').length,
    conflicts: conflicts.length,
    dependenciesAdded: dependencyChanges.filter(d => d.action === 'ADD').length,
    dependenciesRemoved: dependencyChanges.filter(d => d.action === 'REMOVE').length,
    dependenciesModified: dependencyChanges.filter(d => d.action === 'UPDATE').length,
    dependenciesUnchanged: dependencyChanges.filter(d => d.action === 'UNCHANGED').length,
    hierarchyChanges,
    hasBlockingConflicts: conflicts.length > 0,
  };

  // ─── Step 7: Build final result ─────────────────────────────────────────────

  const result: ReconciliationResult = {
    projectId,
    importId,
    source,
    status: 'generated',
    summary,
    items,
    dependencyChanges,
    conflicts,
    warnings,
    threeWayComparison: threeWayAvailable,
    baselineImportId: baselineImportId,
    generatedAt: new Date().toISOString(),
    version: 1,
  };

  return result;
}

// ═══════════════════════════════════════════════════════════════════════════════
// FIELD COMPARISON
// ═══════════════════════════════════════════════════════════════════════════════

interface ComparisonResult {
  changes: FieldChange[];
  hasConflict: boolean;
  conflictReason: string | null;
  parentChanged: boolean;
}

/**
 * Compare an incoming item against the existing task record.
 * Optionally uses baseline for three-way conflict detection.
 */
function compareFields(
  incoming: CanonicalTimeplanItem,
  existing: ExistingTaskRecord,
  baseline: CanonicalTimeplanItem | null
): ComparisonResult {
  const changes: FieldChange[] = [];
  let hasConflict = false;
  let conflictReason: string | null = null;

  // Define field comparisons: [incomingValue, existingValue, baselineValue, fieldName]
  const comparisons: Array<{
    field: string;
    incomingVal: string | number | boolean | null | undefined;
    existingVal: string | number | boolean | null | undefined;
    baselineVal: string | number | boolean | null | undefined;
    normalize?: (v: any) => any;
  }> = [
    {
      field: 'name',
      incomingVal: incoming.name,
      existingVal: existing.task_name,
      baselineVal: baseline?.name,
    },
    {
      field: 'startDate',
      incomingVal: incoming.startDate || null,
      existingVal: existing.planned_start || null,
      baselineVal: baseline?.startDate || null,
      normalize: normalizeDate,
    },
    {
      field: 'finishDate',
      incomingVal: incoming.finishDate || null,
      existingVal: existing.planned_finish || null,
      baselineVal: baseline?.finishDate || null,
      normalize: normalizeDate,
    },
    {
      field: 'durationDays',
      incomingVal: incoming.durationDays ?? 0,
      existingVal: existing.estimated_duration_days,
      baselineVal: baseline?.durationDays ?? 0,
      normalize: normalizeNumber,
    },
    {
      field: 'percentComplete',
      incomingVal: incoming.percentComplete ?? 0,
      existingVal: existing.progress_percentage,
      baselineVal: baseline?.percentComplete ?? 0,
      normalize: normalizeNumber,
    },
    {
      field: 'priority',
      incomingVal: incoming.priority || 'medium',
      existingVal: existing.priority || 'medium',
      baselineVal: baseline?.priority || 'medium',
      normalize: normalizeString,
    },
    {
      field: 'status',
      incomingVal: incoming.status || 'not_started',
      existingVal: existing.status || 'not_started',
      baselineVal: baseline?.status || 'not_started',
      normalize: normalizeString,
    },
    {
      field: 'itemType',
      incomingVal: incoming.itemType === 'MILESTONE' ? true : false,
      existingVal: existing.is_milestone === 1,
      baselineVal: baseline ? (baseline.itemType === 'MILESTONE') : undefined,
    },
    {
      field: 'constraintType',
      incomingVal: incoming.constraintType || 'none',
      existingVal: existing.constraint_type || 'none',
      baselineVal: baseline?.constraintType || 'none',
      normalize: normalizeString,
    },
    {
      field: 'constraintDate',
      incomingVal: incoming.constraintDate || null,
      existingVal: existing.constraint_date || null,
      baselineVal: baseline?.constraintDate || null,
      normalize: normalizeDate,
    },
    {
      field: 'description',
      incomingVal: incoming.description || null,
      existingVal: existing.description || null,
      baselineVal: baseline?.description || null,
      normalize: normalizeString,
    },
    {
      field: 'category',
      incomingVal: incoming.category || null,
      existingVal: existing.category || null,
      baselineVal: baseline?.category || null,
      normalize: normalizeString,
    },
  ];

  for (const comp of comparisons) {
    const normalize = comp.normalize || ((v: any) => v);
    const incomingNorm = normalize(comp.incomingVal);
    const existingNorm = normalize(comp.existingVal);
    const baselineNorm = comp.baselineVal !== undefined ? normalize(comp.baselineVal) : undefined;

    if (!valuesEqual(incomingNorm, existingNorm)) {
      // Values differ between incoming and current
      const change: FieldChange = {
        field: comp.field,
        oldValue: comp.existingVal,
        newValue: comp.incomingVal,
        baselineValue: comp.baselineVal,
      };

      // Three-way conflict detection
      if (baseline !== null && baselineNorm !== undefined) {
        const baselineMatchesCurrent = valuesEqual(baselineNorm, existingNorm);
        const baselineMatchesIncoming = valuesEqual(baselineNorm, incomingNorm);

        if (!baselineMatchesCurrent && !baselineMatchesIncoming) {
          // Both current and incoming differ from baseline → CONFLICT
          hasConflict = true;
          conflictReason = conflictReason || `Field "${comp.field}" modified both locally and in source`;
          (change as any).isConflict = true;
        }
        // If baseline == current but incoming != baseline → safe to apply incoming
        // If baseline != current but incoming == baseline → no incoming change (skip)
        if (!baselineMatchesCurrent && baselineMatchesIncoming) {
          // Incoming matches baseline but current was changed locally → skip this field
          // It's not really a "change" from incoming perspective
          continue;
        }
      }

      changes.push(change);
    }
  }

  // Check parent relationship change
  // We detect parent changes but resolve them later (after all IDs are mapped)
  const parentChanged = detectParentChange(incoming, existing, baseline);

  return { changes, hasConflict, conflictReason, parentChanged };
}

/**
 * Detect if the parent relationship changed.
 * Uses outline level + parentCanonicalId vs existing parent_task_id.
 */
function detectParentChange(
  incoming: CanonicalTimeplanItem,
  existing: ExistingTaskRecord,
  baseline: CanonicalTimeplanItem | null
): boolean {
  // If incoming has no parent and existing has no parent → unchanged
  if (!incoming.parentCanonicalId && !existing.parent_task_id) return false;

  // If incoming has parent but existing doesn't (or vice versa) → changed
  if ((!incoming.parentCanonicalId) !== (!existing.parent_task_id)) return true;

  // Both have parents — we can't directly compare canonicalId to task_id
  // but we can compare via external identity if baseline is available
  if (baseline) {
    // If the incoming parent canonical ID changed from baseline → parent changed
    if (incoming.parentCanonicalId !== baseline.parentCanonicalId) return true;
  }

  // Without baseline, we trust that if both have parents, it may or may not
  // have changed. We'll resolve this during apply phase.
  // For now, mark as unchanged (conservative — avoids false positives)
  return false;
}

// ═══════════════════════════════════════════════════════════════════════════════
// DEPENDENCY RECONCILIATION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Reconcile dependencies between incoming and existing.
 * Only compares dependencies that involve imported tasks (same source).
 */
function reconcileDependencies(
  incoming: CanonicalTimeplan,
  existingDeps: ExistingDependencyRecord[],
  existingTasks: ExistingTaskRecord[],
  existingByExternalId: Map<string, ExistingTaskRecord>,
  incomingByCanonicalId: Map<string, CanonicalTimeplanItem>,
  source: ImportSourceFormat,
  warnings: ReconciliationWarning[]
): DependencyChange[] {
  const changes: DependencyChange[] = [];

  // Build maps for dependency comparison
  // Existing deps keyed by: predecessorExternalId + successorExternalId
  const existingDepsByExternalPair = new Map<string, ExistingDependencyRecord & { predExtId: string; succExtId: string }>();
  const existingTaskById = new Map<string, ExistingTaskRecord>();

  for (const task of existingTasks) {
    existingTaskById.set(task.id, task);
  }

  for (const dep of existingDeps) {
    const predTask = existingTaskById.get(dep.predecessor_task_id);
    const succTask = existingTaskById.get(dep.successor_task_id);

    // Only consider dependencies between imported tasks from the same source
    if (predTask?.external_source === source && predTask?.external_task_id &&
        succTask?.external_source === source && succTask?.external_task_id) {
      const key = buildDepKey(predTask.external_task_id, succTask.external_task_id);
      existingDepsByExternalPair.set(key, {
        ...dep,
        predExtId: predTask.external_task_id,
        succExtId: succTask.external_task_id,
      });
    }
  }

  // Build incoming deps keyed by external IDs
  const incomingDepsByExternalPair = new Map<string, CanonicalTimeplanDependency & { predExtId: string; succExtId: string }>();

  for (const dep of incoming.dependencies) {
    const predItem = incomingByCanonicalId.get(dep.predecessorCanonicalId);
    const succItem = incomingByCanonicalId.get(dep.successorCanonicalId);

    if (!predItem || !succItem) {
      warnings.push({
        code: 'ORPHAN_DEPENDENCY_INCOMING',
        message: `Incoming dependency references unknown task(s): ${dep.predecessorCanonicalId} → ${dep.successorCanonicalId}`,
      });
      continue;
    }

    const key = buildDepKey(predItem.externalTaskId, succItem.externalTaskId);
    if (incomingDepsByExternalPair.has(key)) {
      // Duplicate dependency in incoming — skip (already handled by validation)
      continue;
    }
    incomingDepsByExternalPair.set(key, {
      ...dep,
      predExtId: predItem.externalTaskId,
      succExtId: succItem.externalTaskId,
    });
  }

  // Compare: incoming vs existing
  const matchedExistingDepKeys = new Set<string>();

  for (const [key, incomingDep] of incomingDepsByExternalPair) {
    const existingDep = existingDepsByExternalPair.get(key);

    if (!existingDep) {
      // NEW dependency
      changes.push({
        action: 'ADD',
        predecessorExternalId: incomingDep.predExtId,
        successorExternalId: incomingDep.succExtId,
        predecessorCanonicalId: incomingDep.predecessorCanonicalId,
        successorCanonicalId: incomingDep.successorCanonicalId,
        existingPredecessorId: null,
        existingSuccessorId: null,
        type: incomingDep.type,
        lagDays: incomingDep.lagDays,
        reason: 'New dependency not present in current project',
      });
    } else {
      matchedExistingDepKeys.add(key);

      // Compare type and lag
      const typeChanged = incomingDep.type !== existingDep.dependency_type;
      const lagChanged = incomingDep.lagDays !== existingDep.lag_days;

      if (typeChanged || lagChanged) {
        changes.push({
          action: 'UPDATE',
          predecessorExternalId: incomingDep.predExtId,
          successorExternalId: incomingDep.succExtId,
          predecessorCanonicalId: incomingDep.predecessorCanonicalId,
          successorCanonicalId: incomingDep.successorCanonicalId,
          existingPredecessorId: existingDep.predecessor_task_id,
          existingSuccessorId: existingDep.successor_task_id,
          type: incomingDep.type,
          oldType: existingDep.dependency_type as any,
          lagDays: incomingDep.lagDays,
          oldLagDays: existingDep.lag_days,
          reason: `${typeChanged ? 'Type changed' : ''}${typeChanged && lagChanged ? ' + ' : ''}${lagChanged ? 'Lag changed' : ''}`,
        });
      } else {
        changes.push({
          action: 'UNCHANGED',
          predecessorExternalId: incomingDep.predExtId,
          successorExternalId: incomingDep.succExtId,
          predecessorCanonicalId: incomingDep.predecessorCanonicalId,
          successorCanonicalId: incomingDep.successorCanonicalId,
          existingPredecessorId: existingDep.predecessor_task_id,
          existingSuccessorId: existingDep.successor_task_id,
          type: incomingDep.type,
          lagDays: incomingDep.lagDays,
          reason: 'Dependency unchanged',
        });
      }
    }
  }

  // Detect REMOVED dependencies (existing but not in incoming)
  for (const [key, existingDep] of existingDepsByExternalPair) {
    if (!matchedExistingDepKeys.has(key)) {
      changes.push({
        action: 'REMOVE',
        predecessorExternalId: existingDep.predExtId,
        successorExternalId: existingDep.succExtId,
        predecessorCanonicalId: null,
        successorCanonicalId: null,
        existingPredecessorId: existingDep.predecessor_task_id,
        existingSuccessorId: existingDep.successor_task_id,
        type: existingDep.dependency_type as any,
        lagDays: existingDep.lag_days,
        reason: 'Existing dependency no longer present in source',
      });
    }
  }

  // Sort dependency changes deterministically
  changes.sort((a, b) => {
    const actionOrder: Record<DependencyAction, number> = {
      ADD: 0, UPDATE: 1, REMOVE: 2, UNCHANGED: 3,
    };
    const orderDiff = actionOrder[a.action] - actionOrder[b.action];
    if (orderDiff !== 0) return orderDiff;
    const keyA = `${a.predecessorExternalId}→${a.successorExternalId}`;
    const keyB = `${b.predecessorExternalId}→${b.successorExternalId}`;
    return keyA.localeCompare(keyB);
  });

  return changes;
}

// ═══════════════════════════════════════════════════════════════════════════════
// NORMALIZATION HELPERS
// ═══════════════════════════════════════════════════════════════════════════════

/** Normalize date strings for comparison (strip time component, handle ISO variants) */
function normalizeDate(value: any): string | null {
  if (value === null || value === undefined || value === '') return null;
  const str = String(value).trim();
  // Extract YYYY-MM-DD from any ISO 8601 variant
  const match = str.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  return str;
}

/** Normalize numbers for comparison */
function normalizeNumber(value: any): number {
  if (value === null || value === undefined) return 0;
  const num = Number(value);
  return isNaN(num) ? 0 : num;
}

/** Normalize strings for comparison (trim, lowercase not applied — exact match) */
function normalizeString(value: any): string | null {
  if (value === null || value === undefined || value === '') return null;
  return String(value).trim();
}

/** Compare two normalized values for equality */
function valuesEqual(a: any, b: any): boolean {
  if (a === b) return true;
  if (a === null && b === null) return true;
  if (a === null || b === null) return false;
  if (a === undefined && b === undefined) return true;
  if (a === undefined || b === undefined) return false;
  // Numeric comparison with tolerance
  if (typeof a === 'number' && typeof b === 'number') {
    return Math.abs(a - b) < 0.001;
  }
  return String(a) === String(b);
}

// ═══════════════════════════════════════════════════════════════════════════════
// KEY BUILDING HELPERS
// ═══════════════════════════════════════════════════════════════════════════════

/** Build a unique key from external_source + external_task_id */
function buildExternalKey(source: string, taskId: string): string {
  return `${source}::${taskId}`;
}

/** Build a unique key for a dependency pair */
function buildDepKey(predExternalId: string, succExternalId: string): string {
  return `${predExternalId}→${succExternalId}`;
}
