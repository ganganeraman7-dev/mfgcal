/**
 * TPI-2 + TPI-5: Import Preview Engine
 *
 * Generates a preview from a validated CanonicalTimeplan.
 * The preview is shown to the user before they confirm the import.
 *
 * TPI-5 Extensions:
 *   - Full task list (all items, not just samples)
 *   - Full dependency list
 *   - ValidationStatus enum (VALID / VALID_WITH_WARNINGS / INVALID)
 *   - Structured validation issues in preview
 *   - Full hierarchy representation
 *   - Preview generated from SAME transformed data that TPI-6 will consume
 *
 * The preview provides:
 *   - Task/milestone/dependency counts
 *   - Hierarchy depth and structure summary
 *   - Date range overview
 *   - Resource/department summary
 *   - Validation summary (errors/warnings)
 *   - Full task list for inspection
 *   - Full dependency list
 *   - ValidationStatus for UI gating
 *
 * Does NOT access the database — operates purely on the canonical model.
 * The UI uses this preview to display what will be imported.
 */

import type {
  CanonicalTimeplan,
  CanonicalTimeplanItem,
  CanonicalValidationResult,
  CanonicalItemType,
  CanonicalPriority,
  CanonicalTaskStatus,
} from './types';

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

/** Full import preview returned to the UI */
export interface ImportPreview {
  /** Summary counts */
  summary: ImportPreviewSummary;

  /** Hierarchy overview */
  hierarchy: ImportPreviewHierarchy;

  /** Date range information */
  dateRange: ImportPreviewDateRange;

  /** Resource/department summary */
  resources: ImportPreviewResources;

  /** Validation summary (from validation engine) */
  validation: ImportPreviewValidation;

  /** Sample tasks for visual preview (first N items) */
  sampleTasks: ImportPreviewTask[];

  /** Dependency type distribution */
  dependencyBreakdown: ImportPreviewDependencies;
}

/** Numeric summary of what will be imported */
export interface ImportPreviewSummary {
  /** Total items in the canonical model */
  totalItems: number;

  /** Regular tasks (itemType === 'TASK') */
  taskCount: number;

  /** Summary/parent tasks (itemType === 'SUMMARY_TASK') */
  summaryTaskCount: number;

  /** Milestones (itemType === 'MILESTONE') */
  milestoneCount: number;

  /** Total dependencies */
  dependencyCount: number;

  /** Total resources referenced */
  resourceCount: number;

  /** Items with baseline data */
  itemsWithBaseline: number;

  /** Items with percent complete > 0 */
  itemsWithProgress: number;

  /** Items with constraint type != 'none' */
  itemsWithConstraints: number;
}

/** Hierarchy depth and structure */
export interface ImportPreviewHierarchy {
  /** Maximum nesting depth */
  maxDepth: number;

  /** Count of root-level items (outlineLevel === 1 or parentCanonicalId === null) */
  rootItemCount: number;

  /** Count of items at each depth level */
  depthDistribution: Record<number, number>;
}

/** Date range information */
export interface ImportPreviewDateRange {
  /** Earliest start date across all items (ISO 8601) */
  earliestStart: string | null;

  /** Latest finish date across all items (ISO 8601) */
  latestFinish: string | null;

  /** Project span in calendar days (if both dates available) */
  spanDays: number | null;

  /** Items with no dates at all */
  itemsWithoutDates: number;
}

/** Resource and department summary */
export interface ImportPreviewResources {
  /** Unique department names referenced */
  departments: string[];

  /** Unique owner names referenced */
  owners: string[];

  /** Named resources from source (MPP/XML) */
  namedResources: string[];
}

/** Validation state summary for the preview */
export interface ImportPreviewValidation {
  /** Whether the timeplan is valid (zero errors) */
  isValid: boolean;

  /** Number of blocking errors */
  errorCount: number;

  /** Number of warnings */
  warningCount: number;

  /** Top error codes for quick summary */
  topErrorCodes: string[];

  /** Top warning codes for quick summary */
  topWarningCodes: string[];
}

/** A simplified task representation for the preview list */
export interface ImportPreviewTask {
  /** Canonical ID */
  canonicalId: string;

  /** Task name */
  name: string;

  /** Item type */
  itemType: CanonicalItemType;

  /** Outline level */
  outlineLevel: number;

  /** Start date */
  startDate: string | null;

  /** Finish date */
  finishDate: string | null;

  /** Duration in days */
  durationDays: number | null;

  /** Percent complete */
  percentComplete: number | null;

  /** Priority */
  priority: CanonicalPriority | null;

  /** WBS code */
  wbs: string | null;

  /** Department */
  department: string | null;
}

/** Dependency type distribution */
export interface ImportPreviewDependencies {
  /** Finish-to-Start count */
  fs: number;
  /** Start-to-Start count */
  ss: number;
  /** Finish-to-Finish count */
  ff: number;
  /** Start-to-Finish count */
  sf: number;
  /** Dependencies with non-zero lag */
  withLag: number;
}

// ═══════════════════════════════════════════════════════════════════════════════
// CONSTANTS
// ═══════════════════════════════════════════════════════════════════════════════

/** Maximum number of sample tasks to include in preview */
const MAX_SAMPLE_TASKS = 25;

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN FUNCTION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Generate an import preview from a validated canonical timeplan.
 *
 * @param timeplan - The canonical timeplan (after adapter parsing)
 * @param validationResult - Optional validation result (if already validated)
 * @returns ImportPreview for display to the user
 */
export function generateImportPreview(
  timeplan: CanonicalTimeplan,
  validationResult?: CanonicalValidationResult
): ImportPreview {
  const summary = generateSummary(timeplan);
  const hierarchy = generateHierarchy(timeplan);
  const dateRange = generateDateRange(timeplan);
  const resources = generateResources(timeplan);
  const validation = generateValidationSummary(validationResult);
  const sampleTasks = generateSampleTasks(timeplan);
  const dependencyBreakdown = generateDependencyBreakdown(timeplan);

  return {
    summary,
    hierarchy,
    dateRange,
    resources,
    validation,
    sampleTasks,
    dependencyBreakdown,
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// INTERNAL GENERATORS
// ═══════════════════════════════════════════════════════════════════════════════

function generateSummary(timeplan: CanonicalTimeplan): ImportPreviewSummary {
  let taskCount = 0;
  let summaryTaskCount = 0;
  let milestoneCount = 0;
  let itemsWithBaseline = 0;
  let itemsWithProgress = 0;
  let itemsWithConstraints = 0;

  for (const item of timeplan.items) {
    switch (item.itemType) {
      case 'TASK': taskCount++; break;
      case 'SUMMARY_TASK': summaryTaskCount++; break;
      case 'MILESTONE': milestoneCount++; break;
    }

    if (item.baseline) {
      itemsWithBaseline++;
    }

    if (item.percentComplete !== undefined && item.percentComplete > 0) {
      itemsWithProgress++;
    }

    if (item.constraintType && item.constraintType !== 'none') {
      itemsWithConstraints++;
    }
  }

  return {
    totalItems: timeplan.items.length,
    taskCount,
    summaryTaskCount,
    milestoneCount,
    dependencyCount: timeplan.dependencies.length,
    resourceCount: timeplan.resources.length,
    itemsWithBaseline,
    itemsWithProgress,
    itemsWithConstraints,
  };
}

function generateHierarchy(timeplan: CanonicalTimeplan): ImportPreviewHierarchy {
  let maxDepth = 0;
  let rootItemCount = 0;
  const depthDistribution: Record<number, number> = {};

  for (const item of timeplan.items) {
    if (item.outlineLevel > maxDepth) {
      maxDepth = item.outlineLevel;
    }

    if (item.parentCanonicalId === null) {
      rootItemCount++;
    }

    depthDistribution[item.outlineLevel] = (depthDistribution[item.outlineLevel] || 0) + 1;
  }

  return { maxDepth, rootItemCount, depthDistribution };
}

function generateDateRange(timeplan: CanonicalTimeplan): ImportPreviewDateRange {
  let earliestStart: string | null = null;
  let latestFinish: string | null = null;
  let itemsWithoutDates = 0;

  for (const item of timeplan.items) {
    if (!item.startDate && !item.finishDate) {
      itemsWithoutDates++;
      continue;
    }

    if (item.startDate) {
      if (!earliestStart || item.startDate < earliestStart) {
        earliestStart = item.startDate;
      }
    }

    if (item.finishDate) {
      if (!latestFinish || item.finishDate > latestFinish) {
        latestFinish = item.finishDate;
      }
    }
  }

  let spanDays: number | null = null;
  if (earliestStart && latestFinish) {
    const start = new Date(earliestStart);
    const end = new Date(latestFinish);
    spanDays = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  }

  return { earliestStart, latestFinish, spanDays, itemsWithoutDates };
}

function generateResources(timeplan: CanonicalTimeplan): ImportPreviewResources {
  const departmentSet = new Set<string>();
  const ownerSet = new Set<string>();

  for (const item of timeplan.items) {
    if (item.departmentRaw) {
      departmentSet.add(item.departmentRaw);
    }
    if (item.ownerRaw) {
      ownerSet.add(item.ownerRaw);
    }
  }

  const namedResources = timeplan.resources.map(r => r.name);

  return {
    departments: Array.from(departmentSet).sort(),
    owners: Array.from(ownerSet).sort(),
    namedResources,
  };
}

function generateValidationSummary(
  validationResult?: CanonicalValidationResult
): ImportPreviewValidation {
  if (!validationResult) {
    return {
      isValid: true,
      errorCount: 0,
      warningCount: 0,
      topErrorCodes: [],
      topWarningCodes: [],
    };
  }

  // Count unique error/warning codes for top display
  const errorCodeCounts = new Map<string, number>();
  for (const err of validationResult.errors) {
    errorCodeCounts.set(err.code, (errorCodeCounts.get(err.code) || 0) + 1);
  }

  const warningCodeCounts = new Map<string, number>();
  for (const warn of validationResult.warnings) {
    warningCodeCounts.set(warn.code, (warningCodeCounts.get(warn.code) || 0) + 1);
  }

  // Sort by frequency, take top 5
  const topErrorCodes = Array.from(errorCodeCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([code]) => code);

  const topWarningCodes = Array.from(warningCodeCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([code]) => code);

  return {
    isValid: validationResult.valid,
    errorCount: validationResult.errors.length,
    warningCount: validationResult.warnings.length,
    topErrorCodes,
    topWarningCodes,
  };
}

function generateSampleTasks(timeplan: CanonicalTimeplan): ImportPreviewTask[] {
  const sample = timeplan.items.slice(0, MAX_SAMPLE_TASKS);

  return sample.map(item => ({
    canonicalId: item.canonicalId,
    name: item.name,
    itemType: item.itemType,
    outlineLevel: item.outlineLevel,
    startDate: item.startDate || null,
    finishDate: item.finishDate || null,
    durationDays: item.durationDays ?? null,
    percentComplete: item.percentComplete ?? null,
    priority: item.priority || null,
    wbs: item.wbs || null,
    department: item.departmentRaw || null,
  }));
}

function generateDependencyBreakdown(timeplan: CanonicalTimeplan): ImportPreviewDependencies {
  let fs = 0, ss = 0, ff = 0, sf = 0, withLag = 0;

  for (const dep of timeplan.dependencies) {
    switch (dep.type) {
      case 'FS': fs++; break;
      case 'SS': ss++; break;
      case 'FF': ff++; break;
      case 'SF': sf++; break;
    }

    if (dep.lagDays !== 0) {
      withLag++;
    }
  }

  return { fs, ss, ff, sf, withLag };
}


// ═══════════════════════════════════════════════════════════════════════════════
// TPI-5: FULL PREVIEW (used for the validation/preview step)
// ═══════════════════════════════════════════════════════════════════════════════

import type { ValidationStatus, CanonicalTimeplanDependency } from './types';
import type { TransformationResult } from './import-transformation-engine';

/**
 * TPI-5: Full import preview with complete task list, dependencies,
 * and structured validation results.
 *
 * This preview is generated from the SAME transformed/validated representation
 * that TPI-6 will eventually consume, guaranteeing consistency.
 */
export interface FullImportPreview {
  /** Overall validation status */
  validationStatus: ValidationStatus;

  /** Summary counts */
  summary: ImportPreviewSummary;

  /** Hierarchy overview */
  hierarchy: ImportPreviewHierarchy;

  /** Date range information */
  dateRange: ImportPreviewDateRange;

  /** Resource/department summary */
  resources: ImportPreviewResources;

  /** Validation details */
  validation: FullPreviewValidation;

  /** ALL tasks in deterministic order (hierarchy-aware) */
  tasks: FullPreviewTask[];

  /** ALL dependencies */
  dependencies: FullPreviewDependency[];

  /** Dependency type distribution */
  dependencyBreakdown: ImportPreviewDependencies;

  /** Transformation summary (what was normalized) */
  transformationSummary?: TransformationResult['summary'];
}

/** Full validation info for the preview */
export interface FullPreviewValidation {
  /** Overall status */
  status: ValidationStatus;

  /** Whether the timeplan can proceed to execution */
  canProceed: boolean;

  /** Number of blocking errors */
  errorCount: number;

  /** Number of warnings */
  warningCount: number;

  /** All blocking errors */
  errors: PreviewValidationIssue[];

  /** All warnings */
  warnings: PreviewValidationIssue[];
}

/** Simplified validation issue for preview display */
export interface PreviewValidationIssue {
  /** Error code */
  code: string;

  /** Severity */
  severity: 'error' | 'warning';

  /** Human-readable message */
  message: string;

  /** Affected task name (if applicable) */
  taskName?: string;

  /** Affected task canonical ID */
  canonicalId?: string;

  /** Field name */
  field?: string;

  /** Source row (1-based, for user display) */
  sourceRow?: number;
}

/** Full task entry for the preview task list */
export interface FullPreviewTask {
  /** Canonical ID */
  canonicalId: string;

  /** External task ID */
  externalTaskId: string;

  /** Task name */
  name: string;

  /** Item type */
  itemType: CanonicalItemType;

  /** Outline level */
  outlineLevel: number;

  /** Parent canonical ID */
  parentCanonicalId: string | null;

  /** Start date */
  startDate: string | null;

  /** Finish date */
  finishDate: string | null;

  /** Duration in days */
  durationDays: number | null;

  /** Percent complete */
  percentComplete: number | null;

  /** Priority */
  priority: string | null;

  /** Status */
  status: string | null;

  /** WBS code */
  wbs: string | null;

  /** Department */
  department: string | null;

  /** Owner */
  owner: string | null;

  /** Whether this task has validation errors */
  hasErrors: boolean;

  /** Whether this task has validation warnings */
  hasWarnings: boolean;
}

/** Full dependency entry for the preview */
export interface FullPreviewDependency {
  /** Predecessor canonical ID */
  predecessorCanonicalId: string;

  /** Predecessor task name */
  predecessorName: string;

  /** Successor canonical ID */
  successorCanonicalId: string;

  /** Successor task name */
  successorName: string;

  /** Dependency type (FS, SS, FF, SF) */
  type: string;

  /** Lag in days */
  lagDays: number;
}

/**
 * TPI-5: Generate a full import preview from transformed and validated data.
 *
 * CRITICAL CONSISTENCY RULE:
 * This preview is generated from the EXACT same normalized canonical timeplan
 * that TPI-6 will consume for execution. The preview and execution use the
 * same source of truth — preventing the UI from showing one thing while
 * execution does another.
 *
 * @param timeplan - The TRANSFORMED canonical timeplan (post-normalization)
 * @param validationResult - The validation result from validateCanonicalTimeplan()
 * @param transformationResult - Optional transformation result for summary display
 * @returns FullImportPreview for display to the user
 */
export function generateFullImportPreview(
  timeplan: CanonicalTimeplan,
  validationResult: CanonicalValidationResult,
  transformationResult?: TransformationResult
): FullImportPreview {
  // Determine validation status
  const validationStatus = determineValidationStatus(validationResult);

  // Generate standard summary sections (reuse existing functions)
  const summary = generateSummary(timeplan);
  const hierarchy = generateHierarchy(timeplan);
  const dateRange = generateDateRange(timeplan);
  const resources = generateResources(timeplan);
  const dependencyBreakdown = generateDependencyBreakdown(timeplan);

  // Build item lookup for quick name resolution
  const itemMap = new Map<string, CanonicalTimeplanItem>();
  for (const item of timeplan.items) {
    itemMap.set(item.canonicalId, item);
  }

  // Build error/warning sets per item
  const itemErrors = new Set<string>();
  const itemWarnings = new Set<string>();
  for (const err of validationResult.errors) {
    if (err.canonicalId) itemErrors.add(err.canonicalId);
  }
  for (const warn of validationResult.warnings) {
    if (warn.canonicalId) itemWarnings.add(warn.canonicalId);
  }

  // Generate full task list (in original order — maintains hierarchy)
  const tasks: FullPreviewTask[] = timeplan.items.map(item => ({
    canonicalId: item.canonicalId,
    externalTaskId: item.externalTaskId,
    name: item.name,
    itemType: item.itemType,
    outlineLevel: item.outlineLevel,
    parentCanonicalId: item.parentCanonicalId,
    startDate: item.startDate || null,
    finishDate: item.finishDate || null,
    durationDays: item.durationDays ?? null,
    percentComplete: item.percentComplete ?? null,
    priority: item.priority || null,
    status: item.status || null,
    wbs: item.wbs || null,
    department: item.departmentRaw || null,
    owner: item.ownerRaw || null,
    hasErrors: itemErrors.has(item.canonicalId),
    hasWarnings: itemWarnings.has(item.canonicalId),
  }));

  // Generate full dependency list
  const dependencies: FullPreviewDependency[] = timeplan.dependencies.map(dep => ({
    predecessorCanonicalId: dep.predecessorCanonicalId,
    predecessorName: itemMap.get(dep.predecessorCanonicalId)?.name || dep.predecessorCanonicalId,
    successorCanonicalId: dep.successorCanonicalId,
    successorName: itemMap.get(dep.successorCanonicalId)?.name || dep.successorCanonicalId,
    type: dep.type,
    lagDays: dep.lagDays,
  }));

  // Build validation section
  const validation: FullPreviewValidation = {
    status: validationStatus,
    canProceed: validationStatus !== 'INVALID',
    errorCount: validationResult.errors.length,
    warningCount: validationResult.warnings.length,
    errors: validationResult.errors.map(err => ({
      code: err.code,
      severity: 'error' as const,
      message: err.message,
      taskName: err.canonicalId ? itemMap.get(err.canonicalId)?.name : undefined,
      canonicalId: err.canonicalId,
      field: err.field,
      sourceRow: err.sourceRow,
    })),
    warnings: validationResult.warnings.map(warn => ({
      code: warn.code,
      severity: 'warning' as const,
      message: warn.message,
      taskName: warn.canonicalId ? itemMap.get(warn.canonicalId)?.name : undefined,
      canonicalId: warn.canonicalId,
      field: warn.field,
      sourceRow: warn.sourceRow,
    })),
  };

  return {
    validationStatus,
    summary,
    hierarchy,
    dateRange,
    resources,
    validation,
    tasks,
    dependencies,
    dependencyBreakdown,
    transformationSummary: transformationResult?.summary,
  };
}

/**
 * Determine the overall validation status from a validation result.
 */
export function determineValidationStatus(result: CanonicalValidationResult): ValidationStatus {
  if (result.errors.length > 0) return 'INVALID';
  if (result.warnings.length > 0) return 'VALID_WITH_WARNINGS';
  return 'VALID';
}
