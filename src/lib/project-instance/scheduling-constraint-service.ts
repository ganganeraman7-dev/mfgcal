/**
 * Scheduling Constraint Service — Phase 11.3B
 *
 * Service layer for scheduling constraint CRUD and schedule mode switching.
 * This is the backend contract that the future UI/Gantt will consume.
 *
 * Operations:
 *   - setConstraint() — Create or update a scheduling constraint on a task
 *   - removeConstraint() — Remove constraint, clear conflicts, trigger recalculation
 *   - getConstraint() — Get current constraint state for a task
 *   - setScheduleMode() — Switch between auto and manual scheduling
 *
 * Design Principles:
 *   - Authorization checked BEFORE calling these functions (by API layer)
 *   - Validation of constraint values done here
 *   - Recalculation triggered AFTER mutation is persisted
 *   - Idempotent: no-op if state is already at target
 *   - Audit events recorded for every successful mutation
 *   - Conflict state read from scheduling engine output (never calculated here)
 *
 * Does NOT:
 *   - Perform authorization checks (caller responsibility)
 *   - Calculate calendar offsets (recalculateProjectSchedule handles that)
 *   - Duplicate CPM mathematics
 *   - Create a new scheduling engine
 */

import type { ServiceResult } from '../scheduling/types';
import type { ConstraintType, ScheduleMode, ConstraintConflictStatus } from '../scheduling/constraint-types';
import { recalculateProjectSchedule } from './project-scheduling-service';
import { recordTimelineEvent } from './project-timeline-service';
import type { TimelineEventType } from './project-timeline-service';

// ─── Types ────────────────────────────────────────────────────────────────────

/** Input for setting or updating a constraint */
export interface SetConstraintInput {
  task_id: string;
  project_id: string;
  constraint_type: 'MSO' | 'MFO' | 'SNET' | 'FNLT';
  constraint_date: string; // YYYY-MM-DD
}

/** Input for removing a constraint */
export interface RemoveConstraintInput {
  task_id: string;
  project_id: string;
}

/** Input for setting schedule mode */
export interface SetScheduleModeInput {
  task_id: string;
  project_id: string;
  schedule_mode: 'auto' | 'manual';
}

/** Constraint state returned by getConstraint */
export interface ConstraintState {
  task_id: string;
  constraint_type: ConstraintType;
  constraint_date: string | null;
  schedule_mode: ScheduleMode;
  constraint_conflict_status: ConstraintConflictStatus;
  constraint_conflict_details: any | null;
  planned_start: string | null;
  planned_finish: string | null;
  early_start_offset: number | null;
  early_finish_offset: number | null;
}

/** Result of a constraint mutation */
export interface ConstraintMutationResult {
  task_id: string;
  constraint_type: ConstraintType;
  constraint_date: string | null;
  schedule_mode: ScheduleMode;
  constraint_conflict_status: ConstraintConflictStatus;
  constraint_conflict_details: any | null;
  schedule_version: number;
  recalculated: boolean;
}

// ─── Valid Constraint Types ───────────────────────────────────────────────────

const VALID_CONSTRAINT_TYPES = new Set<string>(['MSO', 'MFO', 'SNET', 'FNLT']);
const VALID_SCHEDULE_MODES = new Set<string>(['auto', 'manual']);

// ─── Date Validation ──────────────────────────────────────────────────────────

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function isValidDate(dateStr: string): boolean {
  if (!DATE_REGEX.test(dateStr)) return false;
  const d = new Date(dateStr + 'T00:00:00Z');
  if (isNaN(d.getTime())) return false;
  // Verify the parsed date matches input (catches invalid dates like 2026-02-30)
  const [year, month, day] = dateStr.split('-').map(Number);
  return d.getUTCFullYear() === year && d.getUTCMonth() + 1 === month && d.getUTCDate() === day;
}

// ─── Task State Types That Block Constraint Modification ──────────────────────

/**
 * Per TDD Appendix B Decision #5: completed activities cannot receive constraints.
 * Constraints are forward-looking; completed activities use actual dates.
 *
 * Skipped activities: constraint becomes moot (duration=0). Allow removal but
 * block setting new constraints (no practical value).
 */
const STATUS_BLOCKS_NEW_CONSTRAINT = new Set(['completed', 'skipped']);

// ─── Set Constraint ───────────────────────────────────────────────────────────

/**
 * Set or update a scheduling constraint on a task.
 *
 * Validation:
 *   - constraint_type must be valid (MSO, MFO, SNET, FNLT)
 *   - constraint_date must be valid YYYY-MM-DD
 *   - task must exist and belong to specified project/company
 *   - task must not be completed/skipped (forward-looking constraint)
 *   - task must not be archived/deleted
 *
 * Behavior:
 *   - Persists constraint_type and constraint_date
 *   - Triggers project schedule recalculation
 *   - Records audit/timeline event
 *   - Returns updated conflict state from recalculation
 *
 * Idempotency:
 *   - If constraint_type and constraint_date match current state, no-op
 *   - No duplicate timeline events for identical mutations
 *
 * @param db - D1 database
 * @param companyId - Company isolation
 * @param userId - Actor performing the change
 * @param userName - Actor name for audit
 * @param input - Constraint parameters
 */
export async function setConstraint(
  db: D1Database,
  companyId: string,
  userId: string,
  userName: string,
  input: SetConstraintInput,
): Promise<ServiceResult<ConstraintMutationResult>> {
  // ─── Input Validation ─────────────────────────────────────────────────

  if (!VALID_CONSTRAINT_TYPES.has(input.constraint_type)) {
    return { success: false, error: `Invalid constraint type: ${input.constraint_type}. Must be MSO, MFO, SNET, or FNLT.` };
  }

  if (!input.constraint_date) {
    return { success: false, error: 'constraint_date is required for non-none constraint types.' };
  }

  if (!isValidDate(input.constraint_date)) {
    return { success: false, error: `Invalid constraint_date: ${input.constraint_date}. Must be valid YYYY-MM-DD.` };
  }

  // ─── Load Task State ──────────────────────────────────────────────────

  const task = await db.prepare(
    `SELECT id, status, constraint_type, constraint_date, schedule_mode,
            constraint_conflict_status, is_archived
     FROM project_tasks
     WHERE id = ? AND project_id = ? AND company_id = ?`
  ).bind(input.task_id, input.project_id, companyId).first<any>();

  if (!task) {
    return { success: false, error: 'Task not found in this project.' };
  }

  if (task.is_archived === 1) {
    return { success: false, error: 'Cannot set constraint on archived task.' };
  }

  // Completed/skipped tasks cannot receive new constraints (TDD decision)
  if (STATUS_BLOCKS_NEW_CONSTRAINT.has(task.status)) {
    return { success: false, error: `Cannot set constraint on ${task.status} task. Constraints are forward-looking.` };
  }

  // ─── Idempotency Check ────────────────────────────────────────────────

  if (task.constraint_type === input.constraint_type && task.constraint_date === input.constraint_date) {
    // Already at target state — return current state without recalculation
    return {
      success: true,
      data: {
        task_id: input.task_id,
        constraint_type: task.constraint_type,
        constraint_date: task.constraint_date,
        schedule_mode: task.schedule_mode || 'auto',
        constraint_conflict_status: task.constraint_conflict_status || 'none',
        constraint_conflict_details: null,
        schedule_version: 0,
        recalculated: false,
      },
    };
  }

  // ─── Determine Event Type ─────────────────────────────────────────────

  const oldType = task.constraint_type || 'none';
  const oldDate = task.constraint_date || null;
  const isCreate = oldType === 'none';
  const eventType: TimelineEventType = isCreate ? 'constraint_set' : 'constraint_changed';

  // ─── Persist Constraint ───────────────────────────────────────────────

  const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);

  await db.prepare(
    `UPDATE project_tasks SET
       constraint_type = ?,
       constraint_date = ?,
       updated_by = ?,
       updated_at = ?
     WHERE id = ? AND project_id = ? AND company_id = ?`
  ).bind(
    input.constraint_type,
    input.constraint_date,
    userId,
    nowStr,
    input.task_id,
    input.project_id,
    companyId,
  ).run();

  // ─── Trigger Recalculation ────────────────────────────────────────────

  const recalcResult = await recalculateProjectSchedule(db, companyId, input.project_id, userId);

  if (!recalcResult.success) {
    // Recalculation failed — but constraint was already persisted.
    // This shouldn't normally happen. Log and return partial success.
    return {
      success: false,
      error: `Constraint saved but recalculation failed: ${recalcResult.error}`,
    };
  }

  // ─── Record Timeline Event ────────────────────────────────────────────

  await recordTimelineEvent(db, companyId, {
    project_id: input.project_id,
    task_id: input.task_id,
    event_type: eventType,
    event_title: isCreate
      ? `Constraint set: ${input.constraint_type} (${input.constraint_date})`
      : `Constraint changed: ${oldType} → ${input.constraint_type} (${input.constraint_date})`,
    event_description: isCreate
      ? `${input.constraint_type} constraint set to ${input.constraint_date}`
      : `Changed from ${oldType} (${oldDate || 'none'}) to ${input.constraint_type} (${input.constraint_date})`,
    event_data: {
      old_constraint_type: oldType,
      old_constraint_date: oldDate,
      new_constraint_type: input.constraint_type,
      new_constraint_date: input.constraint_date,
    },
    performed_by: userId,
    performed_by_name: userName,
  });

  // ─── Read Updated Conflict State ──────────────────────────────────────

  const updatedTask = await db.prepare(
    `SELECT constraint_conflict_status, constraint_conflict_details
     FROM project_tasks WHERE id = ? AND company_id = ?`
  ).bind(input.task_id, companyId).first<any>();

  let conflictDetails: any = null;
  if (updatedTask?.constraint_conflict_details) {
    try { conflictDetails = JSON.parse(updatedTask.constraint_conflict_details); } catch {}
  }

  return {
    success: true,
    data: {
      task_id: input.task_id,
      constraint_type: input.constraint_type as ConstraintType,
      constraint_date: input.constraint_date,
      schedule_mode: (task.schedule_mode || 'auto') as ScheduleMode,
      constraint_conflict_status: (updatedTask?.constraint_conflict_status || 'none') as ConstraintConflictStatus,
      constraint_conflict_details: conflictDetails,
      schedule_version: recalcResult.data!.schedule_version,
      recalculated: true,
    },
  };
}

// ─── Remove Constraint ────────────────────────────────────────────────────────

/**
 * Remove a scheduling constraint from a task.
 *
 * Sets constraint_type='none', constraint_date=NULL.
 * Clears conflict status and details.
 * Triggers project recalculation (CPM calculates freely).
 * Records audit/timeline event.
 *
 * Idempotency:
 *   - If already constraint_type='none', no-op
 */
export async function removeConstraint(
  db: D1Database,
  companyId: string,
  userId: string,
  userName: string,
  input: RemoveConstraintInput,
): Promise<ServiceResult<ConstraintMutationResult>> {
  // ─── Load Task State ──────────────────────────────────────────────────

  const task = await db.prepare(
    `SELECT id, status, constraint_type, constraint_date, schedule_mode,
            constraint_conflict_status, is_archived
     FROM project_tasks
     WHERE id = ? AND project_id = ? AND company_id = ?`
  ).bind(input.task_id, input.project_id, companyId).first<any>();

  if (!task) {
    return { success: false, error: 'Task not found in this project.' };
  }

  if (task.is_archived === 1) {
    return { success: false, error: 'Cannot modify constraints on archived task.' };
  }

  // ─── Idempotency Check ────────────────────────────────────────────────

  if (task.constraint_type === 'none' || !task.constraint_type) {
    // Already no constraint — deterministic no-op
    return {
      success: true,
      data: {
        task_id: input.task_id,
        constraint_type: 'none',
        constraint_date: null,
        schedule_mode: (task.schedule_mode || 'auto') as ScheduleMode,
        constraint_conflict_status: 'none',
        constraint_conflict_details: null,
        schedule_version: 0,
        recalculated: false,
      },
    };
  }

  // ─── Record Previous State for Audit ──────────────────────────────────

  const oldType = task.constraint_type;
  const oldDate = task.constraint_date;

  // ─── Clear Constraint + Conflict State ────────────────────────────────

  const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);

  await db.prepare(
    `UPDATE project_tasks SET
       constraint_type = 'none',
       constraint_date = NULL,
       constraint_conflict_status = 'none',
       constraint_conflict_details = NULL,
       updated_by = ?,
       updated_at = ?
     WHERE id = ? AND project_id = ? AND company_id = ?`
  ).bind(userId, nowStr, input.task_id, input.project_id, companyId).run();

  // ─── Trigger Recalculation ────────────────────────────────────────────

  const recalcResult = await recalculateProjectSchedule(db, companyId, input.project_id, userId);

  if (!recalcResult.success) {
    return {
      success: false,
      error: `Constraint removed but recalculation failed: ${recalcResult.error}`,
    };
  }

  // ─── Record Timeline Event ────────────────────────────────────────────

  await recordTimelineEvent(db, companyId, {
    project_id: input.project_id,
    task_id: input.task_id,
    event_type: 'constraint_removed' as TimelineEventType,
    event_title: `Constraint removed: ${oldType} (${oldDate})`,
    event_description: `Removed ${oldType} constraint (date: ${oldDate}). Activity now scheduled by CPM.`,
    event_data: {
      old_constraint_type: oldType,
      old_constraint_date: oldDate,
      new_constraint_type: 'none',
      new_constraint_date: null,
    },
    performed_by: userId,
    performed_by_name: userName,
  });

  return {
    success: true,
    data: {
      task_id: input.task_id,
      constraint_type: 'none',
      constraint_date: null,
      schedule_mode: (task.schedule_mode || 'auto') as ScheduleMode,
      constraint_conflict_status: 'none',
      constraint_conflict_details: null,
      schedule_version: recalcResult.data!.schedule_version,
      recalculated: true,
    },
  };
}

// ─── Get Constraint ───────────────────────────────────────────────────────────

/**
 * Get the current scheduling constraint state for an activity.
 *
 * Returns constraint_type, constraint_date, schedule_mode, conflict_status,
 * conflict_details, and effective scheduled dates.
 *
 * Does NOT duplicate scheduling calculations — reads persisted state.
 */
export async function getConstraint(
  db: D1Database,
  companyId: string,
  taskId: string,
  projectId: string,
): Promise<ServiceResult<ConstraintState>> {
  const task = await db.prepare(
    `SELECT id, constraint_type, constraint_date, schedule_mode,
            constraint_conflict_status, constraint_conflict_details,
            planned_start, planned_finish,
            early_start_offset, early_finish_offset
     FROM project_tasks
     WHERE id = ? AND project_id = ? AND company_id = ?`
  ).bind(taskId, projectId, companyId).first<any>();

  if (!task) {
    return { success: false, error: 'Task not found in this project.' };
  }

  let conflictDetails: any = null;
  if (task.constraint_conflict_details) {
    try { conflictDetails = JSON.parse(task.constraint_conflict_details); } catch {}
  }

  return {
    success: true,
    data: {
      task_id: taskId,
      constraint_type: (task.constraint_type || 'none') as ConstraintType,
      constraint_date: task.constraint_date || null,
      schedule_mode: (task.schedule_mode || 'auto') as ScheduleMode,
      constraint_conflict_status: (task.constraint_conflict_status || 'none') as ConstraintConflictStatus,
      constraint_conflict_details: conflictDetails,
      planned_start: task.planned_start || null,
      planned_finish: task.planned_finish || null,
      early_start_offset: task.early_start_offset ?? null,
      early_finish_offset: task.early_finish_offset ?? null,
    },
  };
}

// ─── Set Schedule Mode ────────────────────────────────────────────────────────

/**
 * Switch an activity's schedule mode between 'auto' and 'manual'.
 *
 * AUTO → MANUAL:
 *   - Preserves current planned_start/planned_finish as the manual dates
 *   - Stores early_start_offset/early_finish_offset for the engine
 *   - Activity remains in dependency graph
 *   - Successors continue using manual task's finish
 *   - No recalculation needed (dates don't change)
 *   - Constraint (if set) becomes inert (stored but not enforced by CPM)
 *
 * MANUAL → AUTO:
 *   - Task becomes CPM-controlled again
 *   - Engine calculates new dates from dependencies/constraints
 *   - Triggers full project recalculation
 *   - If constraint_type was set while manual, it becomes active
 *   - Successors update accordingly
 *
 * TDD Section 6 — Manual mode + constraint interaction:
 *   - A task CAN be manual AND have constraint_type != 'none' simultaneously
 *   - While manual, constraint is stored but inert
 *   - When switched back to auto, constraint becomes active
 *
 * Validation:
 *   - Task must exist and belong to project/company
 *   - Task must not be archived
 *   - schedule_mode must be 'auto' or 'manual'
 *   - No switching completed tasks to manual (actual dates are authoritative)
 *
 * Idempotency:
 *   - If already at target mode, no-op
 */
export async function setScheduleMode(
  db: D1Database,
  companyId: string,
  userId: string,
  userName: string,
  input: SetScheduleModeInput,
): Promise<ServiceResult<ConstraintMutationResult>> {
  // ─── Input Validation ─────────────────────────────────────────────────

  if (!VALID_SCHEDULE_MODES.has(input.schedule_mode)) {
    return { success: false, error: `Invalid schedule mode: ${input.schedule_mode}. Must be 'auto' or 'manual'.` };
  }

  // ─── Load Task State ──────────────────────────────────────────────────

  const task = await db.prepare(
    `SELECT id, status, constraint_type, constraint_date, schedule_mode,
            constraint_conflict_status, planned_start, planned_finish,
            early_start_offset, early_finish_offset, is_archived
     FROM project_tasks
     WHERE id = ? AND project_id = ? AND company_id = ?`
  ).bind(input.task_id, input.project_id, companyId).first<any>();

  if (!task) {
    return { success: false, error: 'Task not found in this project.' };
  }

  if (task.is_archived === 1) {
    return { success: false, error: 'Cannot change schedule mode on archived task.' };
  }

  // Completed tasks cannot switch to manual (actual dates are authoritative)
  if (task.status === 'completed' && input.schedule_mode === 'manual') {
    return { success: false, error: 'Cannot switch completed task to manual mode. Actual dates are authoritative.' };
  }

  const currentMode = task.schedule_mode || 'auto';

  // ─── Idempotency Check ────────────────────────────────────────────────

  if (currentMode === input.schedule_mode) {
    return {
      success: true,
      data: {
        task_id: input.task_id,
        constraint_type: (task.constraint_type || 'none') as ConstraintType,
        constraint_date: task.constraint_date || null,
        schedule_mode: input.schedule_mode as ScheduleMode,
        constraint_conflict_status: (task.constraint_conflict_status || 'none') as ConstraintConflictStatus,
        constraint_conflict_details: null,
        schedule_version: 0,
        recalculated: false,
      },
    };
  }

  const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);

  // ─── AUTO → MANUAL ────────────────────────────────────────────────────

  if (input.schedule_mode === 'manual') {
    // Preserve current planned dates as the manual dates.
    // The early_start_offset / early_finish_offset are already stored from the last recalculation.
    // The engine will read these offsets as manual_start_offset / manual_finish_offset.

    await db.prepare(
      `UPDATE project_tasks SET
         schedule_mode = 'manual',
         updated_by = ?,
         updated_at = ?
       WHERE id = ? AND project_id = ? AND company_id = ?`
    ).bind(userId, nowStr, input.task_id, input.project_id, companyId).run();

    // Record timeline event
    await recordTimelineEvent(db, companyId, {
      project_id: input.project_id,
      task_id: input.task_id,
      event_type: 'schedule_mode_changed' as TimelineEventType,
      event_title: `Schedule mode: auto → manual`,
      event_description: `Activity dates locked at ${task.planned_start || 'N/A'} – ${task.planned_finish || 'N/A'}. Engine will not move this activity.`,
      event_data: {
        old_mode: 'auto',
        new_mode: 'manual',
        locked_start: task.planned_start,
        locked_finish: task.planned_finish,
        locked_start_offset: task.early_start_offset,
        locked_finish_offset: task.early_finish_offset,
      },
      performed_by: userId,
      performed_by_name: userName,
    });

    // AUTO → MANUAL does NOT require recalculation (dates don't change).
    // However, we do a recalculation to ensure successor/predecessor float
    // is updated to reflect the now-fixed task.
    const recalcResult = await recalculateProjectSchedule(db, companyId, input.project_id, userId);

    return {
      success: true,
      data: {
        task_id: input.task_id,
        constraint_type: (task.constraint_type || 'none') as ConstraintType,
        constraint_date: task.constraint_date || null,
        schedule_mode: 'manual',
        constraint_conflict_status: 'none', // Manual mode clears conflict (constraint is inert)
        constraint_conflict_details: null,
        schedule_version: recalcResult.success ? recalcResult.data!.schedule_version : 0,
        recalculated: recalcResult.success,
      },
    };
  }

  // ─── MANUAL → AUTO ────────────────────────────────────────────────────

  // Switch back to auto — task becomes CPM-controlled again
  await db.prepare(
    `UPDATE project_tasks SET
       schedule_mode = 'auto',
       updated_by = ?,
       updated_at = ?
     WHERE id = ? AND project_id = ? AND company_id = ?`
  ).bind(userId, nowStr, input.task_id, input.project_id, companyId).run();

  // Trigger full recalculation — engine will calculate new dates
  const recalcResult = await recalculateProjectSchedule(db, companyId, input.project_id, userId);

  if (!recalcResult.success) {
    return {
      success: false,
      error: `Schedule mode changed but recalculation failed: ${recalcResult.error}`,
    };
  }

  // Record timeline event
  await recordTimelineEvent(db, companyId, {
    project_id: input.project_id,
    task_id: input.task_id,
    event_type: 'schedule_mode_changed' as TimelineEventType,
    event_title: `Schedule mode: manual → auto`,
    event_description: `Activity returned to CPM control. Engine will calculate dates from dependencies/constraints.`,
    event_data: {
      old_mode: 'manual',
      new_mode: 'auto',
      previous_manual_start: task.planned_start,
      previous_manual_finish: task.planned_finish,
    },
    performed_by: userId,
    performed_by_name: userName,
  });

  // Read updated state after recalculation
  const updatedTask = await db.prepare(
    `SELECT constraint_conflict_status, constraint_conflict_details, constraint_type, constraint_date
     FROM project_tasks WHERE id = ? AND company_id = ?`
  ).bind(input.task_id, companyId).first<any>();

  let conflictDetails: any = null;
  if (updatedTask?.constraint_conflict_details) {
    try { conflictDetails = JSON.parse(updatedTask.constraint_conflict_details); } catch {}
  }

  return {
    success: true,
    data: {
      task_id: input.task_id,
      constraint_type: (updatedTask?.constraint_type || task.constraint_type || 'none') as ConstraintType,
      constraint_date: updatedTask?.constraint_date || task.constraint_date || null,
      schedule_mode: 'auto',
      constraint_conflict_status: (updatedTask?.constraint_conflict_status || 'none') as ConstraintConflictStatus,
      constraint_conflict_details: conflictDetails,
      schedule_version: recalcResult.data!.schedule_version,
      recalculated: true,
    },
  };
}
