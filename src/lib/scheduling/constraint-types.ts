/**
 * Scheduling Constraints — Type Definitions
 *
 * Phase 11.3A: Constrained scheduling types.
 * Extends the base scheduling types (Phase 3) with constraint data.
 *
 * These types represent:
 *   - Constraint inputs for the CPM engine
 *   - Constraint conflict outputs
 *   - Manual mode scheduling behavior
 *   - Calendar snapping for constraint dates
 *
 * Backward Compatibility:
 *   When constraint_type = 'none' and schedule_mode = 'auto',
 *   the constrained engine produces identical results to Phase 11.1/11.2.
 */

import type { ScheduleTaskInput, CPMTaskResult } from './types';

// ─── Constraint Types ─────────────────────────────────────────────────────────

/**
 * Supported constraint types.
 * - none: Default. Engine calculates freely.
 * - MSO: Must Start On — ES = constraint_date
 * - MFO: Must Finish On — EF = constraint_date
 * - SNET: Start No Earlier Than — ES >= constraint_date (one-sided floor)
 * - FNLT: Finish No Later Than — LF <= constraint_date (one-sided ceiling)
 */
export type ConstraintType = 'none' | 'MSO' | 'MFO' | 'SNET' | 'FNLT';

/**
 * Schedule mode for a task.
 * - auto: Engine calculates dates (respects constraints if set)
 * - manual: User controls dates; engine reads them for successor/predecessor calculations
 */
export type ScheduleMode = 'auto' | 'manual';

/**
 * Constraint conflict status.
 * - none: No constraint violation
 * - warning: Informational (e.g., SNET/FNLT where float is reduced but not violated)
 * - conflict: Dependency forces dates beyond constraint (MSO/MFO/FNLT violated)
 */
export type ConstraintConflictStatus = 'none' | 'warning' | 'conflict';

// ─── Constrained Task Input ───────────────────────────────────────────────────

/**
 * Extended task input with constraint data for the scheduling engine.
 * Extends ScheduleTaskInput additively.
 */
export interface ConstrainedScheduleTaskInput extends ScheduleTaskInput {
  /** Constraint type applied to this task */
  constraint_type: ConstraintType;

  /**
   * Constraint date as working-day offset from project start.
   * Calculated by converting the user's constraint_date (YYYY-MM-DD) to an offset
   * using the project calendar. Only meaningful when constraint_type !== 'none'.
   */
  constraint_date_offset?: number;

  /** Schedule mode for this task */
  schedule_mode: ScheduleMode;

  /**
   * For manual mode: the fixed early start offset.
   * This is the user-controlled ES value that the engine reads but does not overwrite.
   * Successors use this value for their dependency calculations.
   */
  manual_start_offset?: number;

  /**
   * For manual mode: the fixed early finish offset.
   * This is the user-controlled EF value that the engine reads but does not overwrite.
   * Predecessors (backward pass) use this value for their constraint calculations.
   */
  manual_finish_offset?: number;
}

// ─── Constraint Conflict ──────────────────────────────────────────────────────

/**
 * Represents a detected constraint conflict.
 * Generated during the constrained forward/backward pass when a constraint
 * cannot be satisfied due to dependency requirements.
 */
export interface ConstraintConflict {
  /** Task ID that has the conflict */
  task_id: string;

  /** Type of constraint that was violated */
  constraint_type: ConstraintType;

  /**
   * The constraint date offset (what the user requested).
   * For MSO: the desired start offset.
   * For MFO: the desired finish offset.
   * For FNLT: the upper bound finish offset.
   */
  constraint_date_offset: number;

  /**
   * The actual calculated date offset (what dependencies require).
   * For MSO: the dependency-driven ES.
   * For MFO: the dependency-driven EF.
   * For FNLT: the forward-pass EF.
   */
  calculated_date_offset: number;

  /**
   * How many working days the constraint is violated.
   * Always positive when a conflict exists.
   */
  violation_days: number;

  /** Conflict severity */
  severity: ConstraintConflictStatus;
}

// ─── Constrained CPM Result ───────────────────────────────────────────────────

/**
 * Extended CPM task result with constraint information.
 */
export interface ConstrainedCPMTaskResult extends CPMTaskResult {
  /** Constraint type on this task */
  constraint_type: ConstraintType;

  /** Schedule mode for this task */
  schedule_mode: ScheduleMode;

  /** Constraint conflict status */
  constraint_conflict_status: ConstraintConflictStatus;

  /** Constraint date offset (if applicable) */
  constraint_date_offset?: number;
}

/**
 * Complete result of constrained CPM analysis.
 */
export interface ConstrainedCPMResult {
  /** Whether calculation succeeded */
  success: boolean;

  /** Ordered critical path task IDs */
  critical_path: string[];

  /** All tasks with ES, EF, LS, LF, TF, FF + constraint data */
  tasks: ConstrainedCPMTaskResult[];

  /** Total project duration (working days along critical path) */
  project_duration: number;

  /** All detected constraint conflicts */
  conflicts: ConstraintConflict[];

  /** Total number of tasks with conflicts */
  conflict_count: number;
}

// ─── Conflict Details (JSON stored in DB) ─────────────────────────────────────

/**
 * JSON structure stored in constraint_conflict_details column.
 * Persisted on each recalculation for tasks with conflicts.
 */
export interface ConstraintConflictDetails {
  /** The constraint date offset that was violated */
  constraint_date_offset: number;

  /** The actual calculated offset (dependency-driven) */
  calculated_date_offset: number;

  /** Working days of violation */
  violation_days: number;

  /** Human-readable description */
  description: string;

  /** When this conflict was last evaluated */
  evaluated_at: string;
}

// ─── Calendar Snapping ────────────────────────────────────────────────────────

/**
 * Direction for calendar snapping when a constraint date falls on a non-working day.
 * - forward: Snap to next working day (used for MSO, SNET)
 * - backward: Snap to previous working day (used for MFO, FNLT)
 */
export type CalendarSnapDirection = 'forward' | 'backward';

/**
 * Result of snapping a constraint date to a valid working day.
 */
export interface ConstraintDateSnapResult {
  /** Original user-entered date (YYYY-MM-DD) */
  original_date: string;

  /** Effective scheduling date after snap (YYYY-MM-DD) */
  effective_date: string;

  /** Whether the date was snapped (original was on non-working day) */
  was_snapped: boolean;

  /** Direction used for snapping */
  snap_direction: CalendarSnapDirection;

  /** Working-day offset from project start */
  offset_from_project_start: number;
}

// ─── Service Integration Types ────────────────────────────────────────────────

/**
 * Constraint data loaded from database for a single task.
 * Used by project-scheduling-service to pass to the constrained engine.
 */
export interface TaskConstraintData {
  task_id: string;
  constraint_type: ConstraintType;
  constraint_date: string | null;
  schedule_mode: ScheduleMode;
  /** For manual mode: current planned_start from DB */
  planned_start: string | null;
  /** For manual mode: current planned_finish from DB */
  planned_finish: string | null;
}

/**
 * Result of constraint conflict evaluation for persistence.
 * Used to batch-update conflict status after recalculation.
 */
export interface ConstraintConflictUpdate {
  task_id: string;
  constraint_conflict_status: ConstraintConflictStatus;
  constraint_conflict_details: string | null;  // JSON string or null
}
