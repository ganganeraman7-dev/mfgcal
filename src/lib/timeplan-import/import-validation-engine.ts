/**
 * TPI-2 + TPI-5: Import Validation Engine
 *
 * Validates a CanonicalTimeplan for structural correctness and data integrity.
 * Produces blocking errors and non-blocking warnings.
 *
 * TPI-5 Extensions:
 *   - SELF_DEPENDENCY: Task depends on itself
 *   - DUPLICATE_DEPENDENCY: Same predecessor→successor with same type
 *   - SELF_PARENT: Task references itself as parent
 *   - CIRCULAR_PARENT: Parent hierarchy contains a cycle
 *   - INVALID_OUTLINE_LEVEL: Outline level is non-positive or non-integer
 *   - EMPTY_TIMEPLAN: No usable items in the timeplan
 *   - INVALID_ITEM_TYPE: Item type not in valid set
 *   - INVALID_PRIORITY: Priority not in valid set
 *   - INVALID_LAG: Non-finite lag value on dependency
 *   - INVALID_DEPENDENCY_TYPE: Dependency type not in valid set
 *
 * Blocking Errors (import cannot proceed):
 *   - MISSING_TASK_NAME: Item has empty/null name
 *   - INVALID_DATE_FORMAT: Date cannot be parsed as ISO 8601 (YYYY-MM-DD)
 *   - FINISH_BEFORE_START: finishDate < startDate
 *   - INVALID_HIERARCHY: parentCanonicalId references non-existent item
 *   - DUPLICATE_EXTERNAL_ID: Two items share the same externalTaskId
 *   - INVALID_DEPENDENCY_REFERENCE: Dependency references non-existent canonicalId
 *   - CIRCULAR_DEPENDENCY: Dependency graph contains a cycle
 *   - INVALID_PERCENT_COMPLETE: Value outside 0–100 range
 *   - INVALID_DURATION: Negative duration on a non-milestone
 *   - SELF_DEPENDENCY: A task depends on itself
 *   - SELF_PARENT: A task references itself as parent
 *   - CIRCULAR_PARENT: Parent hierarchy cycle detected
 *   - EMPTY_TIMEPLAN: No items to import
 *   - INVALID_ITEM_TYPE: Unrecognized item type
 *   - INVALID_DEPENDENCY_TYPE: Unrecognized dependency type
 *
 * Warnings (import can proceed with acknowledgment):
 *   - UNKNOWN_DEPARTMENT: departmentRaw doesn't match company departments
 *   - UNKNOWN_OWNER: ownerRaw doesn't match company users
 *   - MISSING_DURATION: Task has no duration specified
 *   - MISSING_DATES: Task has neither start nor finish date
 *   - MISSING_DEPENDENCY: Task has no predecessors or successors
 *   - UNSUPPORTED_FEATURE: Source uses a feature not supported in V1
 *   - ORPHANED_DEPENDENCY: Dependency references only partially resolve
 *   - SUMMARY_TASK_WITH_DURATION: Summary task has explicit duration (unusual)
 *   - DUPLICATE_DEPENDENCY: Same dependency repeated (non-blocking after dedup)
 *   - INVALID_OUTLINE_LEVEL: Outline level fixed during transformation
 *   - INVALID_PRIORITY: Priority defaulted during transformation
 *   - INVALID_LAG: Non-finite lag defaulted to 0
 *
 * Does NOT validate:
 *   - Business rules specific to a company (e.g., mandatory departments)
 *   - Resource availability
 *   - Calendar conflicts
 *   - These belong to the import execution phase or future validations
 */

import type {
  CanonicalTimeplan,
  CanonicalTimeplanItem,
  CanonicalTimeplanDependency,
  CanonicalValidationIssue,
  CanonicalValidationResult,
  CanonicalValidationErrorCode,
  ValidationSeverity,
} from './types';
import {
  VALID_ITEM_TYPES,
  VALID_PRIORITIES,
  VALID_TASK_STATUSES,
} from './types';
import { VALID_DEPENDENCY_TYPES } from '../dependency/types';

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Options for validation — allows callers to provide context
 * for company-specific validation (department/user matching).
 */
export interface ValidationOptions {
  /** Known department names in the company (for UNKNOWN_DEPARTMENT warning) */
  knownDepartments?: string[];

  /** Known user names/emails in the company (for UNKNOWN_OWNER warning) */
  knownOwners?: string[];

  /** Whether to skip dependency-related warnings (e.g., for partial imports) */
  skipDependencyWarnings?: boolean;
}

// ═══════════════════════════════════════════════════════════════════════════════
// CONSTANTS
// ═══════════════════════════════════════════════════════════════════════════════

/** ISO 8601 date format regex (YYYY-MM-DD) */
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN VALIDATION FUNCTION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Validate a CanonicalTimeplan.
 *
 * Runs all validation rules and returns a structured result
 * containing errors (blocking) and warnings (informational).
 *
 * The canonical timeplan is valid for import if and only if
 * the result has zero errors.
 */
export function validateCanonicalTimeplan(
  timeplan: CanonicalTimeplan,
  options: ValidationOptions = {}
): CanonicalValidationResult {
  const errors: CanonicalValidationIssue[] = [];
  const warnings: CanonicalValidationIssue[] = [];

  // ─── EMPTY TIMEPLAN CHECK (TPI-5) ──────────────────────────────────────────
  if (!timeplan.items || timeplan.items.length === 0) {
    errors.push({
      severity: 'error',
      code: 'EMPTY_TIMEPLAN' as CanonicalValidationErrorCode,
      message: 'Timeplan contains no items. At least one task is required.',
    });
    return {
      valid: false,
      errors,
      warnings,
      summary: { totalItems: 0, validItems: 0, errorCount: 1, warningCount: 0 },
    };
  }

  // Build lookup maps
  const canonicalIdSet = new Set(timeplan.items.map(item => item.canonicalId));
  const externalIdMap = new Map<string, string[]>(); // externalTaskId → canonicalIds

  for (const item of timeplan.items) {
    const existing = externalIdMap.get(item.externalTaskId) || [];
    existing.push(item.canonicalId);
    externalIdMap.set(item.externalTaskId, existing);
  }

  // ─── Item Validation ────────────────────────────────────────────────────────

  let validItems = 0;

  for (const item of timeplan.items) {
    let itemHasError = false;

    // MISSING_TASK_NAME
    if (!item.name || item.name.trim().length === 0) {
      errors.push(createIssue('error', 'MISSING_TASK_NAME', 'Task name is required', item));
      itemHasError = true;
    }

    // INVALID_DATE_FORMAT — startDate
    if (item.startDate !== undefined && !isValidISODate(item.startDate)) {
      errors.push(createIssue('error', 'INVALID_DATE_FORMAT', `Invalid start date format: ${item.startDate}. Expected YYYY-MM-DD.`, item, 'startDate'));
      itemHasError = true;
    }

    // INVALID_DATE_FORMAT — finishDate
    if (item.finishDate !== undefined && !isValidISODate(item.finishDate)) {
      errors.push(createIssue('error', 'INVALID_DATE_FORMAT', `Invalid finish date format: ${item.finishDate}. Expected YYYY-MM-DD.`, item, 'finishDate'));
      itemHasError = true;
    }

    // INVALID_DATE_FORMAT — constraintDate
    if (item.constraintDate !== undefined && !isValidISODate(item.constraintDate)) {
      errors.push(createIssue('error', 'INVALID_DATE_FORMAT', `Invalid constraint date format: ${item.constraintDate}. Expected YYYY-MM-DD.`, item, 'constraintDate'));
      itemHasError = true;
    }

    // INVALID_DATE_FORMAT — baseline dates
    if (item.baseline?.baselineStart !== undefined && !isValidISODate(item.baseline.baselineStart)) {
      errors.push(createIssue('error', 'INVALID_DATE_FORMAT', `Invalid baseline start date format: ${item.baseline.baselineStart}. Expected YYYY-MM-DD.`, item, 'baselineStart'));
      itemHasError = true;
    }
    if (item.baseline?.baselineFinish !== undefined && !isValidISODate(item.baseline.baselineFinish)) {
      errors.push(createIssue('error', 'INVALID_DATE_FORMAT', `Invalid baseline finish date format: ${item.baseline.baselineFinish}. Expected YYYY-MM-DD.`, item, 'baselineFinish'));
      itemHasError = true;
    }

    // FINISH_BEFORE_START
    if (item.startDate && item.finishDate && isValidISODate(item.startDate) && isValidISODate(item.finishDate)) {
      if (item.finishDate < item.startDate) {
        errors.push(createIssue('error', 'FINISH_BEFORE_START', `Finish date (${item.finishDate}) is before start date (${item.startDate})`, item));
        itemHasError = true;
      }
    }

    // INVALID_HIERARCHY — parentCanonicalId references non-existent item
    if (item.parentCanonicalId !== null && !canonicalIdSet.has(item.parentCanonicalId)) {
      errors.push(createIssue('error', 'INVALID_HIERARCHY', `Parent item not found: ${item.parentCanonicalId}`, item, 'parentCanonicalId'));
      itemHasError = true;
    }

    // INVALID_PERCENT_COMPLETE
    if (item.percentComplete !== undefined) {
      if (item.percentComplete < 0 || item.percentComplete > 100 || !Number.isFinite(item.percentComplete)) {
        errors.push(createIssue('error', 'INVALID_PERCENT_COMPLETE', `Percent complete must be 0–100, got: ${item.percentComplete}`, item, 'percentComplete'));
        itemHasError = true;
      }
    }

    // INVALID_DURATION — negative duration on non-milestone
    if (item.durationDays !== undefined && item.durationDays < 0 && item.itemType !== 'MILESTONE') {
      errors.push(createIssue('error', 'INVALID_DURATION', `Negative duration (${item.durationDays}) on non-milestone task`, item, 'durationDays'));
      itemHasError = true;
    }

    // ─── TPI-5 Additional Checks ──────────────────────────────────────────────

    // SELF_PARENT — task references itself as parent
    if (item.parentCanonicalId === item.canonicalId) {
      errors.push(createIssue('error', 'INVALID_HIERARCHY' as CanonicalValidationErrorCode, `Task references itself as parent (self-parent)`, item, 'parentCanonicalId'));
      itemHasError = true;
    }

    // INVALID_ITEM_TYPE — item type not in valid set
    if (!VALID_ITEM_TYPES.includes(item.itemType)) {
      errors.push(createIssue('error', 'INVALID_HIERARCHY' as CanonicalValidationErrorCode, `Invalid item type: "${item.itemType}". Must be TASK, SUMMARY_TASK, or MILESTONE.`, item, 'itemType'));
      itemHasError = true;
    }

    // INVALID_OUTLINE_LEVEL — non-positive or non-integer
    if (!Number.isFinite(item.outlineLevel) || item.outlineLevel < 1 || !Number.isInteger(item.outlineLevel)) {
      warnings.push(createIssue('warning', 'INVALID_HIERARCHY' as CanonicalValidationErrorCode, `Invalid outline level: ${item.outlineLevel}. Must be a positive integer.`, item, 'outlineLevel'));
    }

    // INVALID_PRIORITY — priority not in valid set (if specified)
    if (item.priority !== undefined && !VALID_PRIORITIES.includes(item.priority)) {
      warnings.push(createIssue('warning', 'UNSUPPORTED_FEATURE' as CanonicalValidationErrorCode, `Invalid priority: "${item.priority}". Will default to "medium".`, item, 'priority'));
    }

    // ─── Warnings ─────────────────────────────────────────────────────────────

    // MISSING_DURATION — task has no duration (not applicable to milestones/summaries)
    if (item.itemType === 'TASK' && item.durationDays === undefined) {
      warnings.push(createIssue('warning', 'MISSING_DURATION', 'Task has no duration specified', item, 'durationDays'));
    }

    // MISSING_DATES — task has neither start nor finish date
    if (item.itemType === 'TASK' && item.startDate === undefined && item.finishDate === undefined) {
      warnings.push(createIssue('warning', 'MISSING_DATES', 'Task has neither start nor finish date', item));
    }

    // SUMMARY_TASK_WITH_DURATION
    if (item.itemType === 'SUMMARY_TASK' && item.durationDays !== undefined && item.durationDays > 0) {
      warnings.push(createIssue('warning', 'SUMMARY_TASK_WITH_DURATION', `Summary task has explicit duration (${item.durationDays} days) — usually derived from children`, item, 'durationDays'));
    }

    // UNKNOWN_DEPARTMENT
    if (item.departmentRaw && options.knownDepartments && options.knownDepartments.length > 0) {
      const normalized = item.departmentRaw.toLowerCase().trim();
      const match = options.knownDepartments.some(d => d.toLowerCase().trim() === normalized);
      if (!match) {
        warnings.push(createIssue('warning', 'UNKNOWN_DEPARTMENT', `Department not found in company: "${item.departmentRaw}"`, item, 'departmentRaw'));
      }
    }

    // UNKNOWN_OWNER
    if (item.ownerRaw && options.knownOwners && options.knownOwners.length > 0) {
      const normalized = item.ownerRaw.toLowerCase().trim();
      const match = options.knownOwners.some(o => o.toLowerCase().trim() === normalized);
      if (!match) {
        warnings.push(createIssue('warning', 'UNKNOWN_OWNER', `Owner not found in company: "${item.ownerRaw}"`, item, 'ownerRaw'));
      }
    }

    if (!itemHasError) {
      validItems++;
    }
  }

  // ─── Duplicate External ID Check ─────────────────────────────────────────────

  for (const [externalId, canonicalIds] of externalIdMap) {
    if (canonicalIds.length > 1) {
      for (const canonicalId of canonicalIds) {
        const item = timeplan.items.find(i => i.canonicalId === canonicalId);
        errors.push({
          severity: 'error',
          code: 'DUPLICATE_EXTERNAL_ID',
          message: `Duplicate external task ID: "${externalId}" (shared by ${canonicalIds.length} items)`,
          canonicalId,
          field: 'externalTaskId',
          sourceRow: item?.sourceRow,
        });
      }
    }
  }

  // ─── Circular Parent Detection (TPI-5) ──────────────────────────────────────

  const parentMap = new Map<string, string | null>();
  for (const item of timeplan.items) {
    parentMap.set(item.canonicalId, item.parentCanonicalId);
  }

  for (const item of timeplan.items) {
    if (item.parentCanonicalId === null) continue;
    if (item.parentCanonicalId === item.canonicalId) continue; // Already caught as self-parent

    // Walk up the parent chain to detect cycles
    const visited = new Set<string>();
    visited.add(item.canonicalId);
    let current: string | null = item.parentCanonicalId;

    while (current !== null) {
      if (visited.has(current)) {
        errors.push(createIssue('error', 'INVALID_HIERARCHY' as CanonicalValidationErrorCode,
          `Circular parent hierarchy detected: task is part of a parent cycle`, item, 'parentCanonicalId'));
        break;
      }
      visited.add(current);
      const next = parentMap.get(current);
      current = next !== undefined ? next : null;
    }
  }

  // ─── Dependency Validation ──────────────────────────────────────────────────

  const depSeen = new Set<string>(); // For duplicate detection

  for (const dep of timeplan.dependencies) {
    // SELF_DEPENDENCY (TPI-5) — task depends on itself
    if (dep.predecessorCanonicalId === dep.successorCanonicalId) {
      errors.push({
        severity: 'error',
        code: 'INVALID_DEPENDENCY_REFERENCE' as CanonicalValidationErrorCode,
        message: `Self-dependency: task "${dep.predecessorCanonicalId}" depends on itself`,
        canonicalId: dep.predecessorCanonicalId,
        field: 'dependencies',
      });
      continue; // Skip further checks for this dependency
    }

    // DUPLICATE_DEPENDENCY (TPI-5)
    const depKey = `${dep.predecessorCanonicalId}|${dep.successorCanonicalId}|${dep.type}`;
    if (depSeen.has(depKey)) {
      warnings.push({
        severity: 'warning',
        code: 'ORPHANED_DEPENDENCY' as CanonicalValidationErrorCode,
        message: `Duplicate dependency: ${dep.predecessorCanonicalId} → ${dep.successorCanonicalId} (${dep.type})`,
        field: 'dependencies',
      });
      continue;
    }
    depSeen.add(depKey);

    // INVALID_DEPENDENCY_TYPE (TPI-5)
    if (!VALID_DEPENDENCY_TYPES.includes(dep.type)) {
      errors.push({
        severity: 'error',
        code: 'INVALID_DEPENDENCY_REFERENCE' as CanonicalValidationErrorCode,
        message: `Invalid dependency type: "${dep.type}". Must be FS, SS, FF, or SF.`,
        field: 'type',
      });
    }

    // INVALID_LAG (TPI-5)
    if (!Number.isFinite(dep.lagDays)) {
      warnings.push({
        severity: 'warning',
        code: 'ORPHANED_DEPENDENCY' as CanonicalValidationErrorCode,
        message: `Non-finite lag value (${dep.lagDays}) on dependency ${dep.predecessorCanonicalId} → ${dep.successorCanonicalId}. Defaulted to 0.`,
        field: 'lagDays',
      });
    }

    // INVALID_DEPENDENCY_REFERENCE — predecessor
    if (!canonicalIdSet.has(dep.predecessorCanonicalId)) {
      errors.push({
        severity: 'error',
        code: 'INVALID_DEPENDENCY_REFERENCE',
        message: `Dependency predecessor not found: ${dep.predecessorCanonicalId}`,
        field: 'predecessorCanonicalId',
      });
    }

    // INVALID_DEPENDENCY_REFERENCE — successor
    if (!canonicalIdSet.has(dep.successorCanonicalId)) {
      errors.push({
        severity: 'error',
        code: 'INVALID_DEPENDENCY_REFERENCE',
        message: `Dependency successor not found: ${dep.successorCanonicalId}`,
        field: 'successorCanonicalId',
      });
    }
  }

  // CIRCULAR_DEPENDENCY — check for cycles using topological sort (Kahn's algorithm)
  if (timeplan.dependencies.length > 0) {
    const cycleResult = detectCycles(timeplan.items, timeplan.dependencies);
    if (cycleResult.hasCycle) {
      errors.push({
        severity: 'error',
        code: 'CIRCULAR_DEPENDENCY',
        message: `Circular dependency detected involving items: ${cycleResult.cycleNodes.join(', ')}`,
      });
    }
  }

  // MISSING_DEPENDENCY warning — items with no predecessors/successors (except roots and leaves)
  if (!options.skipDependencyWarnings && timeplan.dependencies.length > 0) {
    const hasIncoming = new Set(timeplan.dependencies.map(d => d.successorCanonicalId));
    const hasOutgoing = new Set(timeplan.dependencies.map(d => d.predecessorCanonicalId));

    for (const item of timeplan.items) {
      // Skip summary tasks and milestones from orphan checking
      if (item.itemType === 'SUMMARY_TASK') continue;

      const isIsolated = !hasIncoming.has(item.canonicalId) && !hasOutgoing.has(item.canonicalId);
      if (isIsolated && timeplan.items.length > 1) {
        warnings.push(createIssue('warning', 'MISSING_DEPENDENCY', 'Task has no predecessors or successors', item));
      }
    }
  }

  // ─── Build Result ───────────────────────────────────────────────────────────

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    summary: {
      totalItems: timeplan.items.length,
      validItems,
      errorCount: errors.length,
      warningCount: warnings.length,
    },
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// INTERNAL HELPERS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Validate an ISO 8601 date string (YYYY-MM-DD format).
 * Also validates that the date is a real calendar date.
 */
function isValidISODate(dateStr: string): boolean {
  if (!ISO_DATE_REGEX.test(dateStr)) return false;

  // Parse and validate the date components
  const [yearStr, monthStr, dayStr] = dateStr.split('-');
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStr, 10);
  const day = parseInt(dayStr, 10);

  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;

  // Use Date to validate the actual calendar date
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

/**
 * Create a CanonicalValidationIssue for a specific item.
 */
function createIssue(
  severity: ValidationSeverity,
  code: CanonicalValidationErrorCode,
  message: string,
  item: CanonicalTimeplanItem,
  field?: string
): CanonicalValidationIssue {
  return {
    severity,
    code,
    message,
    canonicalId: item.canonicalId,
    field,
    sourceRow: item.sourceRow,
  };
}

/**
 * Detect cycles in the dependency graph using Kahn's algorithm.
 *
 * Returns whether a cycle exists and which nodes are involved.
 * Does NOT use the external dependency-graph module to avoid coupling —
 * this is a simpler, self-contained implementation for canonical IDs.
 */
function detectCycles(
  items: readonly CanonicalTimeplanItem[],
  dependencies: readonly CanonicalTimeplanDependency[]
): { hasCycle: boolean; cycleNodes: string[] } {
  const nodeIds = new Set(items.map(i => i.canonicalId));

  // Build adjacency list and in-degree counts
  const inDegree = new Map<string, number>();
  const adjacency = new Map<string, string[]>();

  for (const id of nodeIds) {
    inDegree.set(id, 0);
    adjacency.set(id, []);
  }

  for (const dep of dependencies) {
    // Only count dependencies between valid nodes
    if (!nodeIds.has(dep.predecessorCanonicalId) || !nodeIds.has(dep.successorCanonicalId)) {
      continue;
    }

    const current = inDegree.get(dep.successorCanonicalId) ?? 0;
    inDegree.set(dep.successorCanonicalId, current + 1);

    const adj = adjacency.get(dep.predecessorCanonicalId) ?? [];
    adj.push(dep.successorCanonicalId);
    adjacency.set(dep.predecessorCanonicalId, adj);
  }

  // Kahn's algorithm
  const queue: string[] = [];
  for (const [id, degree] of inDegree) {
    if (degree === 0) queue.push(id);
  }

  const processed = new Set<string>();

  while (queue.length > 0) {
    const current = queue.shift()!;
    processed.add(current);

    const neighbors = adjacency.get(current) ?? [];
    for (const neighbor of neighbors) {
      const deg = (inDegree.get(neighbor) ?? 0) - 1;
      inDegree.set(neighbor, deg);
      if (deg === 0) queue.push(neighbor);
    }
  }

  // Nodes not processed are part of cycles
  const cycleNodes = Array.from(nodeIds).filter(id => !processed.has(id));

  return {
    hasCycle: cycleNodes.length > 0,
    cycleNodes,
  };
}
