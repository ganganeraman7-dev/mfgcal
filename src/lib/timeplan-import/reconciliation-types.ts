/**
 * TPI-7: Reconciliation Types
 *
 * Type definitions for the deterministic reconciliation engine.
 * These types describe the change set produced when comparing a new
 * CanonicalTimeplan (INCOMING) against existing project_tasks (CURRENT)
 * with optional three-way detection using a BASELINE snapshot.
 *
 * Architecture:
 *   BASELINE (previous transformed_snapshot) + CURRENT (live project_tasks) + INCOMING (new transformed_snapshot)
 *   → ReconciliationResult
 *
 * Principles:
 *   - Deterministic: same input → same output
 *   - Serializable: result can be persisted as JSON
 *   - No fuzzy matching: identity is external_source + external_task_id
 *   - No random IDs in comparison logic
 *   - Stable ordering for deterministic output
 */

import type {
  CanonicalTimeplan,
  CanonicalTimeplanItem,
  CanonicalTimeplanDependency,
  ImportSourceFormat,
  CanonicalItemType,
  CanonicalPriority,
  CanonicalTaskStatus,
} from './types';
import type { DependencyType } from '../dependency/types';
import type { ConstraintType } from '../scheduling/constraint-types';

// ═══════════════════════════════════════════════════════════════════════════════
// RECONCILIATION ACTIONS
// ═══════════════════════════════════════════════════════════════════════════════

/** Actions that the reconciliation engine can assign to each item */
export type ReconciliationAction =
  | 'CREATE'      // New task, no existing match
  | 'UPDATE'      // Matched task with field differences
  | 'UNCHANGED'   // Matched task, all fields equivalent
  | 'REMOVE'      // Existing imported task absent from new source
  | 'UNMATCHED'   // Cannot be safely matched (missing identity)
  | 'CONFLICT';   // Identity collision or unsafe update (manual-change conflict)

/** Actions for dependency changes */
export type DependencyAction = 'ADD' | 'REMOVE' | 'UPDATE' | 'UNCHANGED';

// ═══════════════════════════════════════════════════════════════════════════════
// RECONCILIATION STATUS
// ═══════════════════════════════════════════════════════════════════════════════

/** Overall reconciliation status */
export type ReconciliationStatus =
  | 'generated'       // Reconciliation computed, awaiting review
  | 'confirmed'       // User confirmed the change set
  | 'applying'        // Currently being applied
  | 'applied'         // Successfully applied
  | 'failed'          // Application failed (rolled back)
  | 'cancelled';      // User cancelled before applying

// ═══════════════════════════════════════════════════════════════════════════════
// FIELD CHANGE TRACKING
// ═══════════════════════════════════════════════════════════════════════════════

/** A single field-level change detected on a task */
export interface FieldChange {
  /** Field name (e.g., 'name', 'startDate', 'durationDays') */
  readonly field: string;

  /** Previous/current value */
  readonly oldValue: string | number | boolean | null | undefined;

  /** New/incoming value */
  readonly newValue: string | number | boolean | null | undefined;

  /** Whether this field was also modified locally (three-way conflict) */
  readonly isConflict?: boolean;

  /** Baseline value (if three-way comparison available) */
  readonly baselineValue?: string | number | boolean | null | undefined;
}

// ═══════════════════════════════════════════════════════════════════════════════
// RECONCILIATION ITEM
// ═══════════════════════════════════════════════════════════════════════════════

/** A single item in the reconciliation result */
export interface ReconciliationItem {
  /** Assigned action */
  readonly action: ReconciliationAction;

  /** Canonical ID from the incoming timeplan (null for REMOVE) */
  readonly canonicalId: string | null;

  /** Existing project_tasks.id (null for CREATE) */
  readonly existingTaskId: string | null;

  /** External source (e.g., 'excel', 'ms-project-xml') */
  readonly externalSource: ImportSourceFormat | null;

  /** External task ID */
  readonly externalTaskId: string | null;

  /** Task name (for display) */
  readonly taskName: string;

  /** Item type */
  readonly itemType: CanonicalItemType | null;

  /** Changed fields (only for UPDATE and CONFLICT) */
  readonly changedFields: FieldChange[];

  /** Reason for this classification */
  readonly reason: string;

  /** Sequence/order from source (for deterministic ordering) */
  readonly sourceSequence: number;

  /** Hierarchy info: new parent canonical ID */
  readonly parentCanonicalId?: string | null;

  /** Hierarchy info: existing parent task ID */
  readonly existingParentTaskId?: string | null;

  /** Whether parent relationship changed */
  readonly parentChanged?: boolean;
}

// ═══════════════════════════════════════════════════════════════════════════════
// DEPENDENCY CHANGE
// ═══════════════════════════════════════════════════════════════════════════════

/** A single dependency change in the reconciliation result */
export interface DependencyChange {
  /** Action */
  readonly action: DependencyAction;

  /** Predecessor external task ID */
  readonly predecessorExternalId: string;

  /** Successor external task ID */
  readonly successorExternalId: string;

  /** Predecessor canonical ID (incoming) */
  readonly predecessorCanonicalId: string | null;

  /** Successor canonical ID (incoming) */
  readonly successorCanonicalId: string | null;

  /** Existing predecessor task ID (current) */
  readonly existingPredecessorId: string | null;

  /** Existing successor task ID (current) */
  readonly existingSuccessorId: string | null;

  /** Dependency type */
  readonly type: DependencyType;

  /** Old dependency type (for UPDATE) */
  readonly oldType?: DependencyType;

  /** Lag days */
  readonly lagDays: number;

  /** Old lag days (for UPDATE) */
  readonly oldLagDays?: number;

  /** Reason for this classification */
  readonly reason: string;
}

// ═══════════════════════════════════════════════════════════════════════════════
// RECONCILIATION SUMMARY
// ═══════════════════════════════════════════════════════════════════════════════

/** Summary counts for quick display */
export interface ReconciliationSummary {
  readonly totalItems: number;
  readonly newTasks: number;
  readonly modifiedTasks: number;
  readonly unchangedTasks: number;
  readonly removedCandidates: number;
  readonly unmatchedTasks: number;
  readonly conflicts: number;
  readonly dependenciesAdded: number;
  readonly dependenciesRemoved: number;
  readonly dependenciesModified: number;
  readonly dependenciesUnchanged: number;
  readonly hierarchyChanges: number;
  readonly hasBlockingConflicts: boolean;
}

// ═══════════════════════════════════════════════════════════════════════════════
// RECONCILIATION WARNING
// ═══════════════════════════════════════════════════════════════════════════════

/** A warning generated during reconciliation (non-blocking) */
export interface ReconciliationWarning {
  /** Warning code */
  readonly code: string;

  /** Human-readable message */
  readonly message: string;

  /** Related canonical ID or task ID */
  readonly relatedId?: string;
}

// ═══════════════════════════════════════════════════════════════════════════════
// RECONCILIATION RESULT (TOP-LEVEL)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * The complete reconciliation result.
 * This is serialized and stored on the import job for user review.
 */
export interface ReconciliationResult {
  /** Project being reconciled against */
  readonly projectId: string;

  /** Import job ID (new import being reconciled) */
  readonly importId: string;

  /** External source format */
  readonly source: ImportSourceFormat;

  /** Overall status */
  readonly status: ReconciliationStatus;

  /** Summary counts */
  readonly summary: ReconciliationSummary;

  /** Per-item reconciliation decisions */
  readonly items: ReconciliationItem[];

  /** Dependency changes */
  readonly dependencyChanges: DependencyChange[];

  /** Conflicts requiring resolution */
  readonly conflicts: ReconciliationItem[];

  /** Non-blocking warnings */
  readonly warnings: ReconciliationWarning[];

  /** Whether three-way comparison was used */
  readonly threeWayComparison: boolean;

  /** Baseline import ID (if three-way) */
  readonly baselineImportId: string | null;

  /** Timestamp of reconciliation generation (ISO 8601) */
  readonly generatedAt: string;

  /** Version for future schema evolution */
  readonly version: number;
}

// ═══════════════════════════════════════════════════════════════════════════════
// EXISTING TASK RECORD (read from DB for comparison)
// ═══════════════════════════════════════════════════════════════════════════════

/** Shape of project_tasks record as read for reconciliation */
export interface ExistingTaskRecord {
  readonly id: string;
  readonly company_id: string;
  readonly project_id: string;
  readonly task_name: string;
  readonly description: string | null;
  readonly sequence_no: number;
  readonly sort_order: number;
  readonly category: string | null;
  readonly is_milestone: number;
  readonly estimated_duration_days: number;
  readonly planned_start: string | null;
  readonly planned_finish: string | null;
  readonly status: string;
  readonly priority: string;
  readonly progress_percentage: number;
  readonly parent_task_id: string | null;
  readonly activity_source: string | null;
  readonly external_source: string | null;
  readonly external_task_id: string | null;
  readonly import_id: string | null;
  readonly constraint_type: string;
  readonly constraint_date: string | null;
  readonly baseline_start: string | null;
  readonly baseline_finish: string | null;
  readonly baseline_duration: number | null;
  readonly assigned_department: string | null;
  readonly assigned_user_id: string | null;
}

/** Shape of project_task_dependencies record as read for reconciliation */
export interface ExistingDependencyRecord {
  readonly id: string;
  readonly predecessor_task_id: string;
  readonly successor_task_id: string;
  readonly dependency_type: string;
  readonly lag_days: number;
}

/** Shape of project_milestones record as read for reconciliation */
export interface ExistingMilestoneRecord {
  readonly id: string;
  readonly task_id: string;
  readonly milestone_name: string;
  readonly planned_date: string | null;
  readonly status: string;
  readonly is_critical: number;
}

// ═══════════════════════════════════════════════════════════════════════════════
// RECONCILIATION INPUT
// ═══════════════════════════════════════════════════════════════════════════════

/** Input to the reconciliation engine */
export interface ReconciliationInput {
  /** Project ID to reconcile against */
  readonly projectId: string;

  /** Import ID (new import) */
  readonly importId: string;

  /** New transformed canonical timeplan (INCOMING) */
  readonly incoming: CanonicalTimeplan;

  /** Existing tasks from the project (CURRENT) */
  readonly existingTasks: ExistingTaskRecord[];

  /** Existing dependencies from the project */
  readonly existingDependencies: ExistingDependencyRecord[];

  /** Existing milestones */
  readonly existingMilestones: ExistingMilestoneRecord[];

  /**
   * Baseline canonical timeplan from previous completed import (BASELINE).
   * If null, three-way comparison is not available — only two-way (CURRENT vs INCOMING).
   */
  readonly baseline: CanonicalTimeplan | null;

  /** Baseline import ID (for reference) */
  readonly baselineImportId: string | null;
}

// ═══════════════════════════════════════════════════════════════════════════════
// RECONCILIATION APPLY INPUT
// ═══════════════════════════════════════════════════════════════════════════════

/** Input for applying a confirmed reconciliation */
export interface ReconciliationApplyInput {
  readonly importId: string;
  readonly projectId: string;
  readonly companyId: string;
  readonly userId: string;
  readonly userEmail: string;
  readonly ipAddress: string;
  readonly reconciliation: ReconciliationResult;
  readonly incoming: CanonicalTimeplan;
  readonly existingTasks: ExistingTaskRecord[];
  readonly existingDependencies: ExistingDependencyRecord[];
}

// ═══════════════════════════════════════════════════════════════════════════════
// RECONCILIATION APPLY RESULT
// ═══════════════════════════════════════════════════════════════════════════════

/** Result of applying reconciliation */
export interface ReconciliationApplyResult {
  readonly tasksCreated: number;
  readonly tasksUpdated: number;
  readonly tasksRemoved: number;
  readonly dependenciesAdded: number;
  readonly dependenciesRemoved: number;
  readonly dependenciesModified: number;
  readonly milestonesCreated: number;
  readonly milestonesRemoved: number;
  readonly appliedAt: string;
  readonly warnings: string[];
}

// ═══════════════════════════════════════════════════════════════════════════════
// ERROR CODES
// ═══════════════════════════════════════════════════════════════════════════════

/** Structured error codes for reconciliation operations */
export type ReconciliationErrorCode =
  | 'RECONCILIATION_NOT_READY'
  | 'IMPORT_NOT_VALIDATED'
  | 'PROJECT_NOT_FOUND'
  | 'IMPORT_NOT_FOUND'
  | 'IDENTITY_CONFLICT'
  | 'UNMATCHED_TASK'
  | 'RECONCILIATION_CONFLICT'
  | 'RECONCILIATION_ALREADY_APPLIED'
  | 'CONCURRENT_RECONCILIATION'
  | 'INVALID_RECONCILIATION'
  | 'RECONCILIATION_APPLY_FAILED'
  | 'NO_EXISTING_IMPORT'
  | 'IMPORT_NOT_COMPLETED';
