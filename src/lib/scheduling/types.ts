/**
 * Scheduling Engine — Type Definitions
 *
 * Phase 3: Scheduling calculation engine types.
 * Platform Service — domain-agnostic, no imports from domain modules.
 *
 * The Scheduling Engine combines:
 *   - Project Templates (milestone durations)
 *   - Dependency Graph (execution order + relationships)
 *   - Working Calendar (working day calculations)
 *
 * It produces calculated schedules with:
 *   - Planned start/finish dates for every task
 *   - Critical path identification
 *   - Float/slack values
 *   - Schedule validation results
 *
 * The Scheduling Engine does NOT know about:
 *   - Project execution or progress tracking
 *   - Task completion or resource assignments
 *   - Workflow status or notifications
 *   - UI rendering or Gantt visualization
 */

import type { DependencyType } from '../dependency/types';

// ─── Core Scheduling Types ────────────────────────────────────────────────────

/**
 * Input task definition for scheduling calculations.
 * Represents a single schedulable unit (milestone/task from a template).
 */
export interface ScheduleTaskInput {
  /** Unique task identifier (milestone ID from template) */
  id: string;
  /** Task name (for display in results, not used in calculations) */
  name: string;
  /** Estimated duration in working days (0 = milestone marker) */
  duration: number;
  /** Whether this is a milestone (zero-duration marker) */
  is_milestone: boolean;
}

/**
 * Input dependency definition for scheduling calculations.
 * Represents a relationship between two tasks.
 */
export interface ScheduleDependencyInput {
  /** Unique dependency identifier */
  id: string;
  /** Predecessor task ID */
  predecessor_id: string;
  /** Successor task ID */
  successor_id: string;
  /** Dependency relationship type */
  type: DependencyType;
  /** Lag in working days (positive = gap, negative = lead/overlap) */
  lag_days: number;
}

/**
 * Complete input for schedule generation.
 * Bundles all data needed to produce a schedule.
 */
export interface GenerateScheduleInput {
  /** Project/template identifier (for reference in results) */
  template_id: string;
  /** Company identifier (for calendar lookups) */
  company_id: string;
  /** Calendar identifier (for working day calculations) */
  calendar_id: string;
  /** All tasks to schedule */
  tasks: ScheduleTaskInput[];
  /** All dependencies between tasks */
  dependencies: ScheduleDependencyInput[];
  /** Project start date (YYYY-MM-DD) — used for forward scheduling */
  start_date: string;
  /** Project deadline (YYYY-MM-DD) — used for backward scheduling */
  deadline?: string;
}

/**
 * Forward scheduling input.
 * Start from a given date and calculate all task end dates forward.
 */
export interface ForwardScheduleInput {
  /** Calendar identifier (for working day calculations) */
  calendar_id: string;
  /** All tasks to schedule */
  tasks: ScheduleTaskInput[];
  /** All dependencies between tasks */
  dependencies: ScheduleDependencyInput[];
  /** Project start date (YYYY-MM-DD) */
  start_date: string;
}

/**
 * Backward scheduling input.
 * Start from a deadline and calculate required start dates backward.
 */
export interface BackwardScheduleInput {
  /** Calendar identifier (for working day calculations) */
  calendar_id: string;
  /** All tasks to schedule */
  tasks: ScheduleTaskInput[];
  /** All dependencies between tasks */
  dependencies: ScheduleDependencyInput[];
  /** Project deadline (YYYY-MM-DD) — the date by which everything must finish */
  deadline: string;
}

// ─── Scheduling Results ───────────────────────────────────────────────────────

/**
 * Calculated schedule for a single task.
 * Produced by the scheduling engine's forward/backward pass.
 */
export interface ScheduledTask {
  /** Task identifier */
  id: string;
  /** Task name */
  name: string;
  /** Task duration in working days */
  duration: number;
  /** Whether this is a milestone (zero-duration marker) */
  is_milestone: boolean;

  // ─── Forward Pass Results ─────────────────────
  /** Earliest possible start date (YYYY-MM-DD) */
  early_start: string;
  /** Earliest possible finish date (YYYY-MM-DD) */
  early_finish: string;

  // ─── Backward Pass Results ────────────────────
  /** Latest allowable start date without delaying project (YYYY-MM-DD) */
  late_start: string;
  /** Latest allowable finish date without delaying project (YYYY-MM-DD) */
  late_finish: string;

  // ─── Float / Slack ────────────────────────────
  /** Total float: days task can be delayed without delaying project end */
  total_float: number;
  /** Free float: days task can be delayed without delaying any successor */
  free_float: number;

  // ─── Working-Day Offsets (Phase 11.2) ─────────
  /** Early Start as working-day offset from project start (0 = first day) */
  early_start_offset: number;
  /** Early Finish as working-day offset from project start */
  early_finish_offset: number;
  /** Late Start as working-day offset from project start */
  late_start_offset: number;
  /** Late Finish as working-day offset from project start */
  late_finish_offset: number;

  // ─── Critical Path ────────────────────────────
  /** Whether this task is on the critical path (total_float === 0) */
  is_critical: boolean;
}

/**
 * Complete schedule result for all tasks.
 * Produced by generateSchedule().
 */
export interface ScheduleResult {
  /** Whether schedule generation succeeded */
  success: boolean;
  /** Template/project identifier */
  template_id: string;
  /** Calendar used for calculations */
  calendar_id: string;
  /** All scheduled tasks with dates, floats, and critical path status */
  tasks: ScheduledTask[];
  /** Project-level summary */
  summary: ScheduleSummary;
  /** Critical path (ordered list of task IDs) */
  critical_path: string[];
  /** Generation metadata */
  metadata: ScheduleMetadata;
}

/**
 * Project-level schedule summary.
 */
export interface ScheduleSummary {
  /** Total number of tasks scheduled */
  total_tasks: number;
  /** Number of milestone markers (zero-duration) */
  total_milestones: number;
  /** Number of tasks on the critical path */
  critical_tasks: number;
  /** Project start date (earliest early_start across all tasks) */
  project_start: string;
  /** Project finish date (latest early_finish across all tasks) */
  project_finish: string;
  /** Total project duration in working days */
  total_working_days: number;
  /** Total project duration in calendar days */
  total_calendar_days: number;
}

/**
 * Schedule generation metadata.
 */
export interface ScheduleMetadata {
  /** When the schedule was calculated */
  calculated_at: string;
  /** Scheduling direction used */
  direction: 'forward' | 'backward' | 'both';
  /** Start date used for forward pass */
  start_date: string;
  /** Deadline used for backward pass (if applicable) */
  deadline?: string;
  /** Number of dependencies processed */
  dependencies_count: number;
}

// ─── Critical Path Method (CPM) ──────────────────────────────────────────────

/**
 * Result of Critical Path Method analysis.
 */
export interface CPMResult {
  /** Whether CPM calculation succeeded */
  success: boolean;
  /** Ordered list of task IDs on the critical path */
  critical_path: string[];
  /** All tasks with ES, EF, LS, LF, TF, FF values */
  tasks: CPMTaskResult[];
  /** Total project duration (in working days, along critical path) */
  project_duration: number;
  /** Project finish date */
  project_finish: string;
}

/**
 * CPM results for a single task.
 */
export interface CPMTaskResult {
  id: string;
  name: string;
  duration: number;
  is_milestone: boolean;
  /** Early Start (working days from project start, 0-based) */
  early_start: number;
  /** Early Finish (working days from project start) */
  early_finish: number;
  /** Late Start (working days from project start) */
  late_start: number;
  /** Late Finish (working days from project start) */
  late_finish: number;
  /** Total Float = Late Start - Early Start */
  total_float: number;
  /** Free Float = min(successor ES) - own EF - lag adjustments */
  free_float: number;
  /** Whether this task is on the critical path */
  is_critical: boolean;
}

// ─── Schedule Validation ──────────────────────────────────────────────────────

/**
 * Overall schedule validation result.
 */
export interface ScheduleValidationResult {
  /** Whether the schedule configuration is valid (no errors) */
  valid: boolean;
  /** Validation error items */
  errors: ScheduleValidationError[];
  /** Validation warning items */
  warnings: ScheduleValidationWarning[];
  /** Summary counts */
  summary: ValidationSummary;
}

/**
 * A single validation error (blocks scheduling).
 */
export interface ScheduleValidationError {
  /** Error type classification */
  type: ScheduleValidationErrorType;
  /** Human-readable error message */
  message: string;
  /** Related task IDs (if applicable) */
  task_ids?: string[];
  /** Related dependency IDs (if applicable) */
  dependency_ids?: string[];
}

/**
 * A single validation warning (does not block scheduling).
 */
export interface ScheduleValidationWarning {
  /** Warning type classification */
  type: ScheduleValidationWarningType;
  /** Human-readable warning message */
  message: string;
  /** Related task IDs (if applicable) */
  task_ids?: string[];
}

/** Validation error types */
export type ScheduleValidationErrorType =
  | 'circular_dependency'
  | 'missing_predecessor'
  | 'missing_successor'
  | 'negative_duration'
  | 'calendar_not_found'
  | 'impossible_schedule'
  | 'disconnected_graph'
  | 'self_dependency'
  | 'duplicate_dependency'
  | 'invalid_date'
  | 'no_tasks';

/** Validation warning types */
export type ScheduleValidationWarningType =
  | 'zero_duration_non_milestone'
  | 'excessive_duration'
  | 'no_dependencies'
  | 'isolated_task'
  | 'large_lag'
  | 'negative_lag_exceeds_duration';

/** Validation summary counts */
export interface ValidationSummary {
  total_errors: number;
  total_warnings: number;
  tasks_validated: number;
  dependencies_validated: number;
}

// ─── Recalculation ────────────────────────────────────────────────────────────

/**
 * Input for schedule recalculation (e.g., when a task duration changes).
 */
export interface RecalculateScheduleInput {
  /** Calendar identifier */
  calendar_id: string;
  /** All tasks (possibly with updated durations) */
  tasks: ScheduleTaskInput[];
  /** All dependencies */
  dependencies: ScheduleDependencyInput[];
  /** Original start date */
  start_date: string;
  /** Original deadline (if applicable) */
  deadline?: string;
}

// ─── Service Result Types ─────────────────────────────────────────────────────

/** Standard service result with success/error pattern */
export interface ServiceResult<T = void> {
  success: boolean;
  data?: T;
  error?: string;
  errors?: ValidationError[];
}

/** Validation error with field-level detail */
export interface ValidationError {
  field: string;
  message: string;
  code: string;
}

// ─── Audit Action Types ───────────────────────────────────────────────────────

/** Audit actions specific to scheduling operations */
export type SchedulingAuditAction =
  | 'schedule.generated'
  | 'schedule.recalculated'
  | 'schedule.validation_failed';

// ─── Constants ────────────────────────────────────────────────────────────────

/** Scheduling engine limits */
export const SCHEDULING_LIMITS = {
  /** Maximum number of tasks in a single schedule calculation */
  MAX_TASKS: 1000,
  /** Maximum number of dependencies in a single schedule calculation */
  MAX_DEPENDENCIES: 5000,
  /** Maximum task duration in working days (10 years) */
  MAX_DURATION_DAYS: 3650,
  /** Maximum lag in working days */
  MAX_LAG_DAYS: 365,
  /** Minimum lag (negative = lead) */
  MIN_LAG_DAYS: -365,
  /** Maximum project duration safety cap (prevent infinite loops) */
  MAX_PROJECT_CALENDAR_DAYS: 3650,
  /** Warning threshold for task duration */
  EXCESSIVE_DURATION_DAYS: 180,
  /** Warning threshold for lag */
  LARGE_LAG_DAYS: 60,
} as const;
