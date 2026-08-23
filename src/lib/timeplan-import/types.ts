/**
 * TPI-1: Canonical Timeplan Model — Type Definitions
 *
 * The single intermediate representation that ALL supported external timeplan
 * formats (Excel, MPP, Project XML) produce. The rest of the import system
 * operates exclusively on this model.
 *
 * Architecture:
 *   External Format → Adapter → CanonicalTimeplan → MfgCal Project Model
 *
 * Design Principles:
 *   - ONE canonical representation (no format-specific task tables)
 *   - Strongly typed (no `any`, minimal stringly-typed fields)
 *   - Reuses existing MfgCal domain types where available
 *   - Required vs optional fields are explicit
 *   - Missing data is represented as undefined/null (never invented)
 *   - External identity is preserved for reconciliation
 *   - Hierarchy is explicit (parent references + outline levels)
 *
 * Reused Types from Existing MfgCal:
 *   - DependencyType from dependency/types.ts
 *   - ConstraintType from scheduling/constraint-types.ts
 *   - ServiceResult from project/types.ts
 */

import type { DependencyType } from '../dependency/types';
import type { ConstraintType } from '../scheduling/constraint-types';

// Re-export for consumer convenience
export type { DependencyType } from '../dependency/types';
export type { ConstraintType } from '../scheduling/constraint-types';
export type { ServiceResult, ValidationError } from '../project/types';

// ═══════════════════════════════════════════════════════════════════════════════
// SOURCE FORMAT IDENTIFIERS
// ═══════════════════════════════════════════════════════════════════════════════

/** Supported import source formats (V1) */
export type ImportSourceFormat = 'excel' | 'microsoft_project_mpp' | 'microsoft_project_xml';

/** All valid source formats */
export const VALID_SOURCE_FORMATS: readonly ImportSourceFormat[] = [
  'excel',
  'microsoft_project_mpp',
  'microsoft_project_xml',
] as const;

// ═══════════════════════════════════════════════════════════════════════════════
// CANONICAL ITEM TYPES
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Canonical item type — distinguishes task roles in the schedule.
 *
 * - TASK: A schedulable work item with duration.
 * - SUMMARY_TASK: A parent item whose dates are derived from children.
 *   Summary tasks are NOT ordinary tasks with hidden assumptions.
 *   They must be explicitly marked and their dates computed from descendants.
 * - MILESTONE: A zero-duration marker representing a point in time.
 */
export type CanonicalItemType = 'TASK' | 'SUMMARY_TASK' | 'MILESTONE';

/** All valid item types */
export const VALID_ITEM_TYPES: readonly CanonicalItemType[] = [
  'TASK',
  'SUMMARY_TASK',
  'MILESTONE',
] as const;

// ═══════════════════════════════════════════════════════════════════════════════
// DURATION UNITS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Duration unit for canonical durations.
 * All adapters normalize to working days, but the original unit is preserved
 * for audit and display purposes.
 */
export type CanonicalDurationUnit = 'days' | 'hours' | 'weeks' | 'months';

// ═══════════════════════════════════════════════════════════════════════════════
// LAG UNITS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Lag unit for dependency lag values.
 * Adapters normalize lag to working days; original unit preserved for traceability.
 */
export type CanonicalLagUnit = 'days' | 'hours' | 'weeks' | 'percent';

// ═══════════════════════════════════════════════════════════════════════════════
// PRIORITY (reuses existing MfgCal values)
// ═══════════════════════════════════════════════════════════════════════════════

/** Priority levels — matches existing project_tasks.priority CHECK constraint */
export type CanonicalPriority = 'low' | 'medium' | 'high' | 'critical';

/** All valid priorities */
export const VALID_PRIORITIES: readonly CanonicalPriority[] = [
  'low', 'medium', 'high', 'critical',
] as const;

// ═══════════════════════════════════════════════════════════════════════════════
// STATUS (reuses existing MfgCal values)
// ═══════════════════════════════════════════════════════════════════════════════

/** Task status — matches existing project_tasks.status CHECK constraint */
export type CanonicalTaskStatus = 'not_started' | 'in_progress' | 'completed' | 'skipped' | 'blocked';

/** All valid statuses */
export const VALID_TASK_STATUSES: readonly CanonicalTaskStatus[] = [
  'not_started', 'in_progress', 'completed', 'skipped', 'blocked',
] as const;

// ═══════════════════════════════════════════════════════════════════════════════
// CANONICAL TIMEPLAN (TOP-LEVEL)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * The top-level canonical timeplan produced by any format adapter.
 *
 * This is the SINGLE intermediate representation between external formats
 * and MfgCal's project execution infrastructure.
 */
export interface CanonicalTimeplan {
  /** Metadata about the import source */
  readonly source: CanonicalSourceMetadata;

  /** Project-level information extracted from source */
  readonly project: CanonicalTimeplanProject;

  /**
   * All items (tasks, summary tasks, milestones) in flat list.
   * Hierarchy is expressed via parent_canonical_id references.
   */
  readonly items: CanonicalTimeplanItem[];

  /** All dependencies between items */
  readonly dependencies: CanonicalTimeplanDependency[];

  /** Resources/owners referenced in the source */
  readonly resources: CanonicalTimeplanResource[];

  /** Calendar information from source (MPP/XML only, best-effort) */
  readonly calendar?: CanonicalCalendarInfo;
}

// ═══════════════════════════════════════════════════════════════════════════════
// SOURCE METADATA
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Metadata about the import source file and format.
 * Retained for audit, reconciliation, and provenance.
 */
export interface CanonicalSourceMetadata {
  /** Source format that produced this canonical timeplan */
  readonly format: ImportSourceFormat;

  /** Original file name (for display and audit) */
  readonly fileName: string;

  /** File size in bytes */
  readonly fileSize: number;

  /** Import ID — links to timeplan_imports table for provenance */
  readonly importId: string;

  /** Format-specific application version (e.g., "Microsoft Project 2021") */
  readonly sourceApplication?: string;

  /** When the source file was last modified (ISO 8601) */
  readonly sourceLastModified?: string;

  /** Raw record count in source before any filtering */
  readonly rawRecordCount: number;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PROJECT INFORMATION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Project-level information extracted from the source file.
 * Not all sources provide all fields.
 */
export interface CanonicalTimeplanProject {
  /** External source identifier (format type) */
  readonly externalSource: ImportSourceFormat;

  /**
   * External project identifier from the source.
   * - MPP: Project UID or GUID
   * - Project XML: Project GUID from <GUID> element
   * - Excel: Derived from file name + hash (no inherent project ID)
   */
  readonly externalProjectId?: string;

  /** Project name/title from source */
  readonly projectName?: string;

  /** Project start date (ISO 8601: YYYY-MM-DD) */
  readonly projectStart?: string;

  /** Project finish date (ISO 8601: YYYY-MM-DD) */
  readonly projectFinish?: string;

  /** Project manager/author */
  readonly manager?: string;

  /** Calendar information reference (name/ID from source) */
  readonly calendarName?: string;

  /** Additional project-level properties not mapped to standard fields */
  readonly properties?: Record<string, string>;
}

// ═══════════════════════════════════════════════════════════════════════════════
// CANONICAL TIMEPLAN ITEM
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * A single item (task, summary task, or milestone) in the canonical model.
 *
 * Required Fields:
 *   - canonicalId: Adapter-generated unique ID within this timeplan
 *   - externalTaskId: External identifier from source (for reconciliation)
 *   - name: Task name (must not be empty)
 *   - itemType: TASK | SUMMARY_TASK | MILESTONE
 *   - outlineLevel: Hierarchy depth (1 = top-level)
 *
 * Optional Fields:
 *   All other fields are optional because external formats may not provide them.
 *   Missing data is represented as `undefined` (never invented/defaulted).
 */
export interface CanonicalTimeplanItem {
  // ─── Identity ──────────────────────────────────────────────────────────────

  /**
   * Unique identifier within this canonical timeplan.
   * Generated by the adapter. Used for internal cross-references
   * (parent_canonical_id, dependency references).
   *
   * Format: `{format}-{externalTaskId}` for deterministic generation.
   * Example: "excel-row-5", "mpp-uid-42", "xml-uid-1001"
   */
  readonly canonicalId: string;

  /**
   * External task identifier from the source.
   *
   * Deterministic ID Strategy:
   * - MPP: Task UID (stable across file saves)
   * - Project XML: Task UID from <UID> element (stable)
   * - Excel: Row-based ID derived as `row-{rowNumber}` when no explicit ID column.
   *   If the Excel file contains a WBS or Task ID column mapped by the user,
   *   that value is used instead. This ensures the same file imported twice
   *   produces the same external_task_id for reconciliation.
   *
   * IMPORTANT: IDs must be deterministic — the same source file imported
   * multiple times must produce the same external_task_id values.
   */
  readonly externalTaskId: string;

  /** Secondary external ID (e.g., MPP has both ID and UID) */
  readonly externalTaskIdSecondary?: string;

  /** External source format (for import provenance) */
  readonly externalSource: ImportSourceFormat;

  // ─── Hierarchy ─────────────────────────────────────────────────────────────

  /** WBS code if available (e.g., "1.2.3") */
  readonly wbs?: string;

  /**
   * Outline level (1 = top-level, 2 = child of level 1, etc.).
   * Used to derive hierarchy when parent references aren't explicit.
   */
  readonly outlineLevel: number;

  /**
   * Reference to parent item's canonicalId (null = top-level/root item).
   * Constructed by the adapter from outline level relationships.
   */
  readonly parentCanonicalId: string | null;

  // ─── Classification ────────────────────────────────────────────────────────

  /**
   * Item type — explicitly distinguishes different task roles.
   * SUMMARY_TASK items have dates derived from their children.
   * MILESTONE items have zero duration.
   * TASK items are schedulable work items.
   */
  readonly itemType: CanonicalItemType;

  /** Task name (required — must not be empty) */
  readonly name: string;

  /** Description/notes (if available in source) */
  readonly description?: string;

  /** Category/group label */
  readonly category?: string;

  // ─── Schedule ──────────────────────────────────────────────────────────────

  /** Planned start date (ISO 8601: YYYY-MM-DD) */
  readonly startDate?: string;

  /** Planned finish date (ISO 8601: YYYY-MM-DD) */
  readonly finishDate?: string;

  /**
   * Duration in working days (canonical normalized value).
   * Adapters must convert all source representations to working days:
   *   - Excel "10 days" → 10
   *   - MPP "PT80H0M0S" → 10 (assuming 8h/day)
   *   - Project XML "PT80H0M0S" → 10
   */
  readonly durationDays?: number;

  /** Original duration unit from source (for audit/traceability) */
  readonly durationUnit?: CanonicalDurationUnit;

  /** Percent complete (0–100 integer) */
  readonly percentComplete?: number;

  // ─── Priority & Status ─────────────────────────────────────────────────────

  /**
   * Priority (normalized to MfgCal values).
   * Adapters must map source priorities to: low | medium | high | critical.
   */
  readonly priority?: CanonicalPriority;

  /**
   * Status (normalized to MfgCal values).
   * Adapters must map source statuses to: not_started | in_progress | completed | skipped | blocked.
   */
  readonly status?: CanonicalTaskStatus;

  // ─── Constraints ───────────────────────────────────────────────────────────

  /**
   * Scheduling constraint type (normalized to MfgCal values).
   * Adapters must map source constraints to: none | MSO | MFO | SNET | FNLT.
   */
  readonly constraintType?: ConstraintType;

  /** Constraint date (ISO 8601: YYYY-MM-DD) — only meaningful when constraintType !== 'none' */
  readonly constraintDate?: string;

  // ─── Assignment ────────────────────────────────────────────────────────────

  /**
   * Department name (raw from source, resolved during mapping phase).
   * NOT resolved to department_id at canonical stage.
   */
  readonly departmentRaw?: string;

  /**
   * Owner/assignee name (raw from source, resolved during mapping phase).
   * NOT resolved to user_id at canonical stage.
   */
  readonly ownerRaw?: string;

  /** Resource assignments (from MPP/XML structured sources) */
  readonly resourceAssignments?: CanonicalResourceAssignment[];

  // ─── Baseline ──────────────────────────────────────────────────────────────

  /** Baseline data (if available from source) */
  readonly baseline?: CanonicalTimeplanBaseline;

  // ─── Provenance ────────────────────────────────────────────────────────────

  /**
   * Original row/position in source file (1-based for user-facing error reporting).
   * - Excel: row number
   * - MPP/XML: sequential position in task list
   */
  readonly sourceRow?: number;

  /**
   * Additional source-specific properties not mapped to standard fields.
   * Stored as JSON for traceability. Not used in import logic.
   */
  readonly customFields?: Record<string, unknown>;
}

// ═══════════════════════════════════════════════════════════════════════════════
// CANONICAL BASELINE
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Baseline schedule data for a single item.
 * Preserved from source for comparison with current schedule.
 */
export interface CanonicalTimeplanBaseline {
  /** Baseline start date (ISO 8601: YYYY-MM-DD) */
  readonly baselineStart?: string;

  /** Baseline finish date (ISO 8601: YYYY-MM-DD) */
  readonly baselineFinish?: string;

  /** Baseline duration in working days */
  readonly baselineDurationDays?: number;
}

// ═══════════════════════════════════════════════════════════════════════════════
// CANONICAL DEPENDENCY
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * A dependency between two items in the canonical model.
 *
 * Dependencies reference items by canonicalId (internal to this timeplan).
 * During import execution, these resolve to native MfgCal task IDs.
 *
 * Uses existing DependencyType from dependency/types.ts: FS | SS | FF | SF
 */
export interface CanonicalTimeplanDependency {
  /** canonicalId of the predecessor item */
  readonly predecessorCanonicalId: string;

  /** canonicalId of the successor item */
  readonly successorCanonicalId: string;

  /**
   * Dependency type — reuses existing MfgCal DependencyType.
   * FS = Finish-to-Start, SS = Start-to-Start, FF = Finish-to-Finish, SF = Start-to-Finish
   */
  readonly type: DependencyType;

  /**
   * Lag in working days (canonical normalized value).
   * Positive = delay/gap, Negative = lead/overlap.
   *
   * Adapters must convert all source representations to working days:
   *   - Excel "2d" → 2
   *   - MPP "PT16H0M0S" → 2
   *   - Percentage lag is NOT supported in V1 (converted to days by adapter)
   */
  readonly lagDays: number;

  /** Original lag unit from source (for audit/traceability) */
  readonly lagUnit?: CanonicalLagUnit;
}

// ═══════════════════════════════════════════════════════════════════════════════
// CANONICAL RESOURCE
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * A resource/person referenced in the source file.
 * Resources are resolved to MfgCal departments/users during the mapping phase.
 */
export interface CanonicalTimeplanResource {
  /** External resource ID from source (MPP UID, XML UID) */
  readonly externalResourceId: string;

  /** Resource name */
  readonly name: string;

  /** Resource type (from structured sources) */
  readonly type?: 'work' | 'material' | 'cost';

  /** Group/department the resource belongs to */
  readonly group?: string;

  /** Email address (if available) */
  readonly email?: string;
}

/**
 * Resource assignment linking a resource to a task.
 */
export interface CanonicalResourceAssignment {
  /** External resource ID (references CanonicalTimeplanResource.externalResourceId) */
  readonly externalResourceId: string;

  /** Resource name (denormalized for convenience) */
  readonly resourceName: string;

  /** Assignment percentage (0–100, where 100 = full-time) */
  readonly units?: number;
}

// ═══════════════════════════════════════════════════════════════════════════════
// CANONICAL CALENDAR INFO
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Calendar information extracted from source (best-effort, MPP/XML only).
 * Advisory in V1 — the project uses its assigned MfgCal calendar.
 * Future: may auto-create calendar exceptions from imported data.
 */
export interface CanonicalCalendarInfo {
  /** Calendar name from source */
  readonly name?: string;

  /** Working days (0=Sunday, 1=Monday, ..., 6=Saturday) */
  readonly workingDays?: number[];

  /** Exception dates (holidays, special working days) */
  readonly exceptions?: CanonicalCalendarException[];
}

/** A single calendar exception (holiday or special working day) */
export interface CanonicalCalendarException {
  /** Exception date (ISO 8601: YYYY-MM-DD) */
  readonly date: string;

  /** Exception name/description */
  readonly name?: string;

  /** Whether this date is working (true) or non-working (false) */
  readonly isWorking: boolean;
}

// ═══════════════════════════════════════════════════════════════════════════════
// VALIDATION CONTRACT
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Validation error/warning severity.
 * - error: Blocks import (must be fixed before proceeding)
 * - warning: Informational (import can proceed with acknowledgment)
 */
export type ValidationSeverity = 'error' | 'warning';

/**
 * Canonical validation error codes.
 * The full validation engine (TPI-5) implements checks against these.
 * Defined here as the canonical contract.
 */
export type CanonicalValidationErrorCode =
  // Blocking errors
  | 'MISSING_TASK_NAME'
  | 'INVALID_DATE_FORMAT'
  | 'FINISH_BEFORE_START'
  | 'INVALID_HIERARCHY'
  | 'DUPLICATE_EXTERNAL_ID'
  | 'INVALID_DEPENDENCY_REFERENCE'
  | 'CIRCULAR_DEPENDENCY'
  | 'INVALID_PERCENT_COMPLETE'
  | 'INVALID_DURATION'
  // TPI-5 additions
  | 'SELF_DEPENDENCY'
  | 'SELF_PARENT'
  | 'CIRCULAR_PARENT'
  | 'EMPTY_TIMEPLAN'
  | 'INVALID_ITEM_TYPE'
  | 'INVALID_DEPENDENCY_TYPE'
  | 'INVALID_OUTLINE_LEVEL'
  | 'INVALID_PRIORITY'
  | 'INVALID_LAG'
  // Warnings
  | 'UNKNOWN_DEPARTMENT'
  | 'UNKNOWN_OWNER'
  | 'MISSING_DURATION'
  | 'MISSING_DATES'
  | 'MISSING_DEPENDENCY'
  | 'UNSUPPORTED_FEATURE'
  | 'ORPHANED_DEPENDENCY'
  | 'SUMMARY_TASK_WITH_DURATION'
  | 'DUPLICATE_DEPENDENCY';

/**
 * TPI-5: Validation status enum.
 * Represents the overall validation outcome for the import.
 */
export type ValidationStatus = 'VALID' | 'VALID_WITH_WARNINGS' | 'INVALID';

/**
 * A single validation issue detected in the canonical model.
 */
export interface CanonicalValidationIssue {
  /** Severity: error blocks import, warning is informational */
  readonly severity: ValidationSeverity;

  /** Error code for programmatic handling */
  readonly code: CanonicalValidationErrorCode;

  /** Human-readable description */
  readonly message: string;

  /** canonicalId of the affected item (if item-specific) */
  readonly canonicalId?: string;

  /** Field name that has the issue */
  readonly field?: string;

  /** Source row for user-facing error reporting */
  readonly sourceRow?: number;
}

/**
 * Result of validating a canonical timeplan.
 * Import can proceed only when there are zero errors.
 */
export interface CanonicalValidationResult {
  /** Whether the canonical timeplan is valid for import */
  readonly valid: boolean;

  /** Blocking errors (import cannot proceed) */
  readonly errors: CanonicalValidationIssue[];

  /** Non-blocking warnings (import can proceed with acknowledgment) */
  readonly warnings: CanonicalValidationIssue[];

  /** Summary counts */
  readonly summary: {
    readonly totalItems: number;
    readonly validItems: number;
    readonly errorCount: number;
    readonly warningCount: number;
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// MFGCAL MAPPING BOUNDARY
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Defines the mapping from CanonicalTimeplanItem → project_tasks.
 *
 * This interface documents how canonical fields map to existing MfgCal columns
 * WITHOUT implementing the full import commit flow (that's TPI-2+).
 *
 * Mapping Rules:
 *   canonicalId                → (used internally during import for dependency resolution)
 *   externalTaskId             → project_tasks.external_task_id
 *   externalSource             → project_tasks.external_source
 *   importId (from source)     → project_tasks.import_id
 *   name                       → project_tasks.task_name
 *   description                → project_tasks.description
 *   itemType=MILESTONE         → project_tasks.is_milestone = 1
 *   itemType=SUMMARY_TASK      → project_tasks (parent with children, is_milestone = 0)
 *   outlineLevel + parent      → project_tasks.parent_task_id (resolved after insert)
 *   startDate                  → project_tasks.planned_start
 *   finishDate                 → project_tasks.planned_finish
 *   durationDays               → project_tasks.estimated_duration_days
 *   percentComplete            → project_tasks.progress_percentage
 *   priority                   → project_tasks.priority
 *   status                     → project_tasks.status
 *   constraintType             → project_tasks.constraint_type
 *   constraintDate             → project_tasks.constraint_date
 *   departmentRaw (resolved)   → project_tasks.assigned_department
 *   ownerRaw (resolved)        → project_tasks.assigned_user_id
 *   category                   → project_tasks.category
 *   baseline.baselineStart     → project_tasks.baseline_start
 *   baseline.baselineFinish    → project_tasks.baseline_finish
 *   baseline.baselineDuration  → project_tasks.baseline_duration
 *   (generated)                → project_tasks.task_code
 *   (calculated)               → project_tasks.sequence_no, sort_order
 *   'imported'                 → project_tasks.activity_source
 *
 * Dependency Mapping:
 *   predecessorCanonicalId     → project_task_dependencies.predecessor_task_id (resolved)
 *   successorCanonicalId       → project_task_dependencies.successor_task_id (resolved)
 *   type                       → project_task_dependencies.dependency_type
 *   lagDays                    → project_task_dependencies.lag_days
 *
 * Project Mapping:
 *   project.externalSource     → projects.external_source
 *   project.externalProjectId  → projects.external_project_id
 *   source.importId            → projects.import_id
 */

// ═══════════════════════════════════════════════════════════════════════════════
// IMPORT PROVENANCE
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Import provenance metadata for tracing any item back to its source.
 * Stored on project_tasks as external_source, external_task_id, import_id.
 *
 * Purpose:
 *   - Audit: trace any task to its source import
 *   - Reconciliation: match tasks across re-imports
 *   - Duplicate detection: prevent re-importing same data
 *   - Rollback: identify all tasks from a specific import
 */
export interface ImportProvenance {
  /** The import job ID (references timeplan_imports.id) */
  readonly importId: string;

  /** Source format identifier */
  readonly externalSource: ImportSourceFormat;

  /** External project ID (from source or derived) */
  readonly externalProjectId?: string;

  /** External task ID (from source or deterministically generated) */
  readonly externalTaskId: string;
}

// ═══════════════════════════════════════════════════════════════════════════════
// ADAPTER CONTRACT
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Contract that all format adapters must implement (TPI-2+).
 * Defined here as the canonical contract specification.
 *
 * Each adapter converts its source format into a CanonicalTimeplan.
 * Adapters must NOT access the database or external services.
 * They perform pure data transformation only.
 */
export interface TimeplanImportAdapterContract {
  /** Supported file extensions (e.g., ['.xlsx', '.xls']) */
  readonly supportedExtensions: string[];

  /** Human-readable format name */
  readonly formatName: string;

  /** Source format identifier */
  readonly sourceFormat: ImportSourceFormat;
}

// ═══════════════════════════════════════════════════════════════════════════════
// EXTERNAL ID GENERATION STRATEGY
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Deterministic External ID Generation Strategy
 *
 * External task IDs must be deterministic: the same source file imported
 * multiple times MUST produce the same external_task_id values to enable
 * reconciliation.
 *
 * Strategy by format:
 *
 * 1. Microsoft Project (.mpp):
 *    - Uses Task UID (stable across file saves in MS Project)
 *    - Format: "mpp-uid-{UID}"
 *    - Example: "mpp-uid-42"
 *
 * 2. Microsoft Project XML (.xml):
 *    - Uses Task UID from <UID> element (stable, same as MPP)
 *    - Format: "xml-uid-{UID}"
 *    - Example: "xml-uid-1001"
 *
 * 3. Excel (.xlsx/.xls):
 *    - Excel has NO inherent stable task ID.
 *    - Strategy: Use row number as the base identifier.
 *    - If user maps a "Task ID" or "WBS" column, use that value instead.
 *    - When using row-based IDs, IDs are relative to the header row:
 *      Format: "excel-row-{dataRowIndex}" (1-based from first data row)
 *    - When using a mapped ID column:
 *      Format: "excel-id-{mappedValue}"
 *    - CAVEAT: Row-based IDs break if rows are inserted/deleted between imports.
 *      This is an inherent limitation of Excel. Users should prefer a mapped ID column
 *      for reconciliation scenarios.
 */
export type ExternalIdStrategy = 'source_uid' | 'row_based' | 'mapped_column';

/**
 * Configuration for external ID generation.
 * Adapters use this to determine how to generate deterministic IDs.
 */
export interface ExternalIdConfig {
  /** Strategy being used */
  readonly strategy: ExternalIdStrategy;

  /** For mapped_column strategy: which column provides the ID */
  readonly idColumnName?: string;

  /** Prefix applied to all generated IDs */
  readonly prefix: string;
}

// ═══════════════════════════════════════════════════════════════════════════════
// IMPORT JOB STATUS (for timeplan_imports table)
// ═══════════════════════════════════════════════════════════════════════════════

/** Import job status — matches timeplan_imports.status CHECK constraint */
export type ImportJobStatus =
  | 'uploaded'
  | 'analyzing'
  | 'mapping_required'
  | 'transforming'
  | 'validating'
  | 'preview_ready'
  | 'ready'
  | 'importing'
  | 'completed'
  | 'failed'
  | 'rolled_back'
  // TPI-7: Reconciliation states
  | 'reconciling'
  | 'reconciliation_ready'
  | 'reconciliation_confirmed'
  | 'updating'
  | 'update_completed'
  | 'update_failed';

/** All valid import job statuses */
export const VALID_IMPORT_STATUSES: readonly ImportJobStatus[] = [
  'uploaded', 'analyzing', 'mapping_required', 'transforming', 'validating',
  'preview_ready', 'ready', 'importing', 'completed', 'failed', 'rolled_back',
  'reconciling', 'reconciliation_ready', 'reconciliation_confirmed',
  'updating', 'update_completed', 'update_failed',
] as const;

// ═══════════════════════════════════════════════════════════════════════════════
// CONSTANTS
// ═══════════════════════════════════════════════════════════════════════════════

/** Maximum file sizes by format */
export const IMPORT_FILE_LIMITS = {
  /** Maximum file size in bytes (50 MB) */
  MAX_FILE_SIZE_BYTES: 50 * 1024 * 1024,
  /** Maximum tasks per import */
  MAX_TASKS_PER_IMPORT: 10_000,
  /** Maximum dependencies per import */
  MAX_DEPENDENCIES_PER_IMPORT: 50_000,
} as const;

/** Allowed file extensions */
export const ALLOWED_EXTENSIONS: Record<ImportSourceFormat, readonly string[]> = {
  excel: ['.xlsx', '.xls'],
  microsoft_project_mpp: ['.mpp'],
  microsoft_project_xml: ['.xml'],
} as const;

/** All allowed extensions flattened */
export const ALL_ALLOWED_EXTENSIONS: readonly string[] = [
  '.xlsx', '.xls', '.mpp', '.xml',
] as const;
