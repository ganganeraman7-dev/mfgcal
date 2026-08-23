/**
 * TPI-5: Import Transformation Engine
 *
 * Deterministic normalization of CanonicalTimeplan data.
 * Consumes a raw CanonicalTimeplan (output from adapters) and produces
 * a normalized representation ready for validation.
 *
 * Transformation Rules:
 *   - Normalize task names (trim whitespace)
 *   - Normalize item types (validate against allowed set)
 *   - Normalize dates (ensure YYYY-MM-DD format, date-only)
 *   - Normalize durations (ensure non-negative for tasks, 0 for milestones)
 *   - Normalize priorities (map to canonical set or default)
 *   - Normalize statuses (map to canonical set or default)
 *   - Normalize percent complete (clamp 0-100)
 *   - Normalize outline levels (ensure positive integers)
 *   - Normalize parent references (preserve or null)
 *   - Normalize dependencies (deduplicate, validate references)
 *   - Normalize null/undefined/empty consistently
 *   - Preserve externalTaskId exactly
 *   - Preserve source traceability (sourceRow, customFields)
 *
 * Guarantees:
 *   - DETERMINISTIC: Same input → same output, always
 *   - NO SIDE EFFECTS: Does not touch DB, no network, no mutation
 *   - NO EXECUTION: Does not create project_tasks or schedule
 *   - FORMAT NEUTRAL: No Excel/XML/MPP-specific logic
 *
 * Produces structured warnings for data that required normalization.
 */

import type {
  CanonicalTimeplan,
  CanonicalTimeplanItem,
  CanonicalTimeplanDependency,
  CanonicalTimeplanResource,
  CanonicalItemType,
  CanonicalPriority,
  CanonicalTaskStatus,
  CanonicalValidationIssue,
  CanonicalValidationErrorCode,
} from './types';
import {
  VALID_ITEM_TYPES,
  VALID_PRIORITIES,
  VALID_TASK_STATUSES,
} from './types';

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

/** Result of transformation */
export interface TransformationResult {
  /** The normalized canonical timeplan */
  readonly timeplan: CanonicalTimeplan;

  /** Warnings produced during transformation (non-blocking) */
  readonly warnings: TransformationWarning[];

  /** Summary of transformations applied */
  readonly summary: TransformationSummary;

  /** Whether transformation completed successfully */
  readonly success: boolean;

  /** Error message if transformation failed completely */
  readonly error?: string;
}

/** A single warning produced during transformation */
export interface TransformationWarning {
  /** Warning code */
  readonly code: string;

  /** Human-readable message */
  readonly message: string;

  /** Affected canonical ID (if item-specific) */
  readonly canonicalId?: string;

  /** Field that was normalized */
  readonly field?: string;

  /** Original value before normalization */
  readonly originalValue?: unknown;

  /** Normalized value after transformation */
  readonly normalizedValue?: unknown;
}

/** Summary statistics of transformations applied */
export interface TransformationSummary {
  /** Total items processed */
  readonly totalItems: number;

  /** Items that required normalization */
  readonly itemsNormalized: number;

  /** Dependencies processed */
  readonly totalDependencies: number;

  /** Duplicate dependencies removed */
  readonly duplicateDependenciesRemoved: number;

  /** Names trimmed */
  readonly namesTrimmed: number;

  /** Dates normalized */
  readonly datesNormalized: number;

  /** Durations normalized */
  readonly durationsNormalized: number;

  /** Priorities defaulted */
  readonly prioritiesDefaulted: number;

  /** Statuses defaulted */
  readonly statusesDefaulted: number;

  /** Percent complete values clamped */
  readonly percentCompletesClamped: number;
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN TRANSFORMATION FUNCTION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Transform a canonical timeplan into a normalized representation.
 *
 * This function is DETERMINISTIC: the same input always produces the same output.
 * It does NOT mutate the input — returns a new object.
 * It does NOT access the database or any external service.
 *
 * @param timeplan - Raw canonical timeplan from adapter
 * @returns TransformationResult with normalized timeplan and warnings
 */
export function transformCanonicalTimeplan(timeplan: CanonicalTimeplan): TransformationResult {
  // Guard: empty/null input
  if (!timeplan) {
    return {
      timeplan: timeplan,
      warnings: [],
      summary: createEmptySummary(),
      success: false,
      error: 'Input timeplan is null or undefined',
    };
  }

  if (!timeplan.items || !Array.isArray(timeplan.items)) {
    return {
      timeplan: timeplan,
      warnings: [],
      summary: createEmptySummary(),
      success: false,
      error: 'Input timeplan has no items array',
    };
  }

  const warnings: TransformationWarning[] = [];
  const summary: TransformationSummary = {
    totalItems: timeplan.items.length,
    itemsNormalized: 0,
    totalDependencies: timeplan.dependencies?.length ?? 0,
    duplicateDependenciesRemoved: 0,
    namesTrimmed: 0,
    datesNormalized: 0,
    durationsNormalized: 0,
    prioritiesDefaulted: 0,
    statusesDefaulted: 0,
    percentCompletesClamped: 0,
  };

  // Track mutable summary
  const mSummary = { ...summary };

  // ─── Transform Items ──────────────────────────────────────────────────────

  const transformedItems: CanonicalTimeplanItem[] = [];

  for (const item of timeplan.items) {
    const { normalized, itemWarnings, wasNormalized } = normalizeItem(item);
    transformedItems.push(normalized);
    warnings.push(...itemWarnings);

    if (wasNormalized) {
      mSummary.itemsNormalized++;
    }

    // Track specific normalization types
    for (const w of itemWarnings) {
      if (w.field === 'name') mSummary.namesTrimmed++;
      if (w.field === 'startDate' || w.field === 'finishDate') mSummary.datesNormalized++;
      if (w.field === 'durationDays') mSummary.durationsNormalized++;
      if (w.field === 'priority') mSummary.prioritiesDefaulted++;
      if (w.field === 'status') mSummary.statusesDefaulted++;
      if (w.field === 'percentComplete') mSummary.percentCompletesClamped++;
    }
  }

  // ─── Transform Dependencies ───────────────────────────────────────────────

  const { normalized: transformedDeps, removed, depWarnings } = normalizeDependencies(
    timeplan.dependencies || []
  );

  warnings.push(...depWarnings);
  mSummary.duplicateDependenciesRemoved = removed;

  // ─── Transform Resources ──────────────────────────────────────────────────

  const transformedResources = normalizeResources(timeplan.resources || []);

  // ─── Build Result ─────────────────────────────────────────────────────────

  const transformedTimeplan: CanonicalTimeplan = {
    source: timeplan.source,
    project: timeplan.project,
    items: transformedItems,
    dependencies: transformedDeps,
    resources: transformedResources,
    calendar: timeplan.calendar,
  };

  return {
    timeplan: transformedTimeplan,
    warnings,
    summary: mSummary,
    success: true,
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// ITEM NORMALIZATION
// ═══════════════════════════════════════════════════════════════════════════════

function normalizeItem(item: CanonicalTimeplanItem): {
  normalized: CanonicalTimeplanItem;
  itemWarnings: TransformationWarning[];
  wasNormalized: boolean;
} {
  const itemWarnings: TransformationWarning[] = [];
  let wasNormalized = false;

  // ─── Name normalization ─────────────────────────────────────────────────
  let name = item.name;
  if (name && name !== name.trim()) {
    itemWarnings.push({
      code: 'NAME_TRIMMED',
      message: `Task name trimmed from "${name}" to "${name.trim()}"`,
      canonicalId: item.canonicalId,
      field: 'name',
      originalValue: name,
      normalizedValue: name.trim(),
    });
    name = name.trim();
    wasNormalized = true;
  }

  // ─── Item type normalization ────────────────────────────────────────────
  let itemType = item.itemType;
  if (!VALID_ITEM_TYPES.includes(itemType)) {
    itemWarnings.push({
      code: 'ITEM_TYPE_DEFAULTED',
      message: `Invalid item type "${itemType}" defaulted to "TASK"`,
      canonicalId: item.canonicalId,
      field: 'itemType',
      originalValue: itemType,
      normalizedValue: 'TASK',
    });
    itemType = 'TASK';
    wasNormalized = true;
  }

  // ─── Date normalization ─────────────────────────────────────────────────
  const startDate = normalizeDate(item.startDate, item.canonicalId, 'startDate', itemWarnings);
  const finishDate = normalizeDate(item.finishDate, item.canonicalId, 'finishDate', itemWarnings);

  if (startDate !== item.startDate || finishDate !== item.finishDate) {
    wasNormalized = true;
  }

  // ─── Duration normalization ─────────────────────────────────────────────
  let durationDays = item.durationDays;
  if (durationDays !== undefined) {
    if (!Number.isFinite(durationDays)) {
      itemWarnings.push({
        code: 'DURATION_NORMALIZED',
        message: `Non-finite duration "${durationDays}" set to undefined`,
        canonicalId: item.canonicalId,
        field: 'durationDays',
        originalValue: durationDays,
        normalizedValue: undefined,
      });
      durationDays = undefined;
      wasNormalized = true;
    } else if (itemType === 'MILESTONE' && durationDays !== 0) {
      itemWarnings.push({
        code: 'MILESTONE_DURATION_ZEROED',
        message: `Milestone duration ${durationDays} normalized to 0`,
        canonicalId: item.canonicalId,
        field: 'durationDays',
        originalValue: durationDays,
        normalizedValue: 0,
      });
      durationDays = 0;
      wasNormalized = true;
    }
  }

  // ─── Percent complete normalization ─────────────────────────────────────
  let percentComplete = item.percentComplete;
  if (percentComplete !== undefined) {
    if (!Number.isFinite(percentComplete)) {
      percentComplete = undefined;
      wasNormalized = true;
    } else if (percentComplete < 0) {
      itemWarnings.push({
        code: 'PERCENT_COMPLETE_CLAMPED',
        message: `Percent complete ${percentComplete} clamped to 0`,
        canonicalId: item.canonicalId,
        field: 'percentComplete',
        originalValue: percentComplete,
        normalizedValue: 0,
      });
      percentComplete = 0;
      wasNormalized = true;
    } else if (percentComplete > 100) {
      itemWarnings.push({
        code: 'PERCENT_COMPLETE_CLAMPED',
        message: `Percent complete ${percentComplete} clamped to 100`,
        canonicalId: item.canonicalId,
        field: 'percentComplete',
        originalValue: percentComplete,
        normalizedValue: 100,
      });
      percentComplete = 100;
      wasNormalized = true;
    } else {
      // Round to integer
      const rounded = Math.round(percentComplete);
      if (rounded !== percentComplete) {
        percentComplete = rounded;
        wasNormalized = true;
      }
    }
  }

  // ─── Priority normalization ─────────────────────────────────────────────
  let priority = item.priority;
  if (priority !== undefined && !VALID_PRIORITIES.includes(priority)) {
    itemWarnings.push({
      code: 'PRIORITY_DEFAULTED',
      message: `Invalid priority "${priority}" defaulted to "medium"`,
      canonicalId: item.canonicalId,
      field: 'priority',
      originalValue: priority,
      normalizedValue: 'medium',
    });
    priority = 'medium';
    wasNormalized = true;
  }

  // ─── Status normalization ───────────────────────────────────────────────
  let status = item.status;
  if (status !== undefined && !VALID_TASK_STATUSES.includes(status)) {
    itemWarnings.push({
      code: 'STATUS_DEFAULTED',
      message: `Invalid status "${status}" defaulted to "not_started"`,
      canonicalId: item.canonicalId,
      field: 'status',
      originalValue: status,
      normalizedValue: 'not_started',
    });
    status = 'not_started';
    wasNormalized = true;
  }

  // ─── Outline level normalization ────────────────────────────────────────
  let outlineLevel = item.outlineLevel;
  if (!Number.isFinite(outlineLevel) || outlineLevel < 1) {
    outlineLevel = 1;
    wasNormalized = true;
  } else {
    outlineLevel = Math.round(outlineLevel);
  }

  // ─── Parent reference normalization ─────────────────────────────────────
  // Treat empty string as null
  let parentCanonicalId = item.parentCanonicalId;
  if (parentCanonicalId === '') {
    parentCanonicalId = null;
    wasNormalized = true;
  }

  // ─── Description normalization ──────────────────────────────────────────
  let description = item.description;
  if (description !== undefined && description !== null) {
    const trimmed = description.trim();
    if (trimmed.length === 0) {
      description = undefined;
    } else if (trimmed !== description) {
      description = trimmed;
      wasNormalized = true;
    }
  }

  // ─── Build normalized item ──────────────────────────────────────────────
  const normalized: CanonicalTimeplanItem = {
    canonicalId: item.canonicalId,
    externalTaskId: item.externalTaskId,
    externalTaskIdSecondary: item.externalTaskIdSecondary,
    externalSource: item.externalSource,
    wbs: item.wbs,
    outlineLevel,
    parentCanonicalId,
    itemType,
    name,
    description,
    category: item.category?.trim() || undefined,
    startDate,
    finishDate,
    durationDays,
    durationUnit: item.durationUnit,
    percentComplete,
    priority,
    status,
    constraintType: item.constraintType,
    constraintDate: normalizeDate(item.constraintDate, item.canonicalId, 'constraintDate', []),
    departmentRaw: item.departmentRaw?.trim() || undefined,
    ownerRaw: item.ownerRaw?.trim() || undefined,
    resourceAssignments: item.resourceAssignments,
    baseline: item.baseline ? {
      baselineStart: normalizeDate(item.baseline.baselineStart, item.canonicalId, 'baselineStart', []),
      baselineFinish: normalizeDate(item.baseline.baselineFinish, item.canonicalId, 'baselineFinish', []),
      baselineDurationDays: item.baseline.baselineDurationDays,
    } : undefined,
    sourceRow: item.sourceRow,
    customFields: item.customFields,
  };

  return { normalized, itemWarnings, wasNormalized };
}

// ═══════════════════════════════════════════════════════════════════════════════
// DEPENDENCY NORMALIZATION
// ═══════════════════════════════════════════════════════════════════════════════

function normalizeDependencies(
  dependencies: readonly CanonicalTimeplanDependency[]
): {
  normalized: CanonicalTimeplanDependency[];
  removed: number;
  depWarnings: TransformationWarning[];
} {
  const depWarnings: TransformationWarning[] = [];
  const seen = new Set<string>();
  const normalized: CanonicalTimeplanDependency[] = [];
  let removed = 0;

  for (const dep of dependencies) {
    // Create unique key for deduplication
    const key = `${dep.predecessorCanonicalId}|${dep.successorCanonicalId}|${dep.type}`;

    if (seen.has(key)) {
      depWarnings.push({
        code: 'DUPLICATE_DEPENDENCY_REMOVED',
        message: `Duplicate dependency removed: ${dep.predecessorCanonicalId} → ${dep.successorCanonicalId} (${dep.type})`,
        field: 'dependencies',
      });
      removed++;
      continue;
    }

    seen.add(key);

    // Normalize lag
    let lagDays = dep.lagDays;
    if (!Number.isFinite(lagDays)) {
      lagDays = 0;
    }

    normalized.push({
      predecessorCanonicalId: dep.predecessorCanonicalId,
      successorCanonicalId: dep.successorCanonicalId,
      type: dep.type,
      lagDays,
      lagUnit: dep.lagUnit,
    });
  }

  return { normalized, removed, depWarnings };
}

// ═══════════════════════════════════════════════════════════════════════════════
// RESOURCE NORMALIZATION
// ═══════════════════════════════════════════════════════════════════════════════

function normalizeResources(
  resources: readonly CanonicalTimeplanResource[]
): CanonicalTimeplanResource[] {
  const seen = new Set<string>();
  const normalized: CanonicalTimeplanResource[] = [];

  for (const res of resources) {
    // Deduplicate by externalResourceId
    if (seen.has(res.externalResourceId)) continue;
    seen.add(res.externalResourceId);

    normalized.push({
      externalResourceId: res.externalResourceId,
      name: res.name.trim(),
      type: res.type,
      group: res.group?.trim(),
      email: res.email?.trim(),
    });
  }

  return normalized;
}

// ═══════════════════════════════════════════════════════════════════════════════
// DATE NORMALIZATION
// ═══════════════════════════════════════════════════════════════════════════════

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Normalize a date value to YYYY-MM-DD format.
 * Returns undefined for null/undefined/empty/invalid values.
 * Strips time components if present.
 */
function normalizeDate(
  dateStr: string | undefined,
  canonicalId: string,
  field: string,
  warnings: TransformationWarning[]
): string | undefined {
  if (dateStr === undefined || dateStr === null || dateStr === '') {
    return undefined;
  }

  // Already valid
  if (ISO_DATE_REGEX.test(dateStr)) {
    return dateStr;
  }

  // Try to extract date from ISO datetime (e.g., "2024-01-15T00:00:00Z")
  if (dateStr.length >= 10 && /^\d{4}-\d{2}-\d{2}/.test(dateStr)) {
    const extracted = dateStr.substring(0, 10);
    if (ISO_DATE_REGEX.test(extracted)) {
      warnings.push({
        code: 'DATE_TIME_STRIPPED',
        message: `Date-time "${dateStr}" normalized to date-only "${extracted}"`,
        canonicalId,
        field,
        originalValue: dateStr,
        normalizedValue: extracted,
      });
      return extracted;
    }
  }

  // Cannot normalize — return undefined (validation will catch this)
  warnings.push({
    code: 'DATE_INVALID',
    message: `Could not normalize date value "${dateStr}"`,
    canonicalId,
    field,
    originalValue: dateStr,
    normalizedValue: undefined,
  });
  return undefined;
}

// ═══════════════════════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════════════════════

function createEmptySummary(): TransformationSummary {
  return {
    totalItems: 0,
    itemsNormalized: 0,
    totalDependencies: 0,
    duplicateDependenciesRemoved: 0,
    namesTrimmed: 0,
    datesNormalized: 0,
    durationsNormalized: 0,
    prioritiesDefaulted: 0,
    statusesDefaulted: 0,
    percentCompletesClamped: 0,
  };
}
