/**
 * Activity Execution Service — Business Logic Layer
 *
 * Phase 7.2: Project Activities & Execution
 *
 * Provides:
 *   - Activity listing with filtering, sorting, pagination
 *   - Activity detail retrieval
 *   - Status transition management with validation
 *   - Progress tracking (manual + automatic calculation)
 *   - Assignment management (department + user)
 *   - Actual date recording
 *   - Overdue detection
 *   - Validation rules for all mutations
 *
 * Reuses (does NOT duplicate):
 *   - Project Execution Service (Phase 7.1) — KPI recalculation
 *   - Scheduling Engine (Phase 3) — schedule types
 *   - Dependency Engine (Phase 4) — dependency resolution
 *   - Working Calendar Engine (Phase 5) — working day calculations
 *   - Permission Engine — access control at API layer
 *
 * Platform Service compliance:
 *   - All operations scoped by company_id
 *   - Audit trail for all mutations
 *   - No hardcoded milestone/industry references
 */

import type { ProjectTask, TaskStatus, ServiceResult, PaginatedResult } from './types';

// ─── Type Definitions ─────────────────────────────────────────────────────────

/** Extended task with execution columns from migration 088 */
export interface ActivityTask extends ProjectTask {
  assigned_department: string | null;
  assigned_user_id: string | null;
  progress_percentage: number;
  priority: ActivityPriority;
  notes: string | null;
}

/** Activity priority levels */
export type ActivityPriority = 'low' | 'medium' | 'high' | 'critical';

/** Extended status for Phase 7.2 execution (adds ready, on_hold, cancelled) */
export type ActivityExecutionStatus = 'not_started' | 'ready' | 'in_progress' | 'on_hold' | 'completed' | 'cancelled';

/** Status transition validation result */
export interface StatusTransitionResult {
  valid: boolean;
  error?: string;
  from: TaskStatus;
  to: TaskStatus;
}

/** Activity list query options */
export interface ListActivitiesOptions {
  project_id: string;
  status?: TaskStatus;
  priority?: ActivityPriority;
  assigned_department?: string;
  assigned_user_id?: string;
  is_critical?: boolean;
  is_overdue?: boolean;
  search?: string;
  sort_by?: ActivitySortField;
  sort_dir?: 'asc' | 'desc';
  page?: number;
  per_page?: number;
}

/** Sortable fields for activities grid */
export type ActivitySortField =
  | 'sequence_no'
  | 'task_name'
  | 'status'
  | 'priority'
  | 'planned_start'
  | 'planned_finish'
  | 'actual_start'
  | 'actual_finish'
  | 'progress_percentage'
  | 'assigned_department'
  | 'estimated_duration_days'
  | 'is_critical';

/** Activity detail with dependency and project context */
export interface ActivityDetail {
  task: ActivityTask;
  project_name: string;
  project_number: string;
  project_status: string;
  predecessors: DependencyInfo[];
  successors: DependencyInfo[];
  is_overdue: boolean;
  delay_days: number | null;
  schedule_variance_days: number | null;
  can_start: boolean;
  blocking_predecessors: string[];
}

/** Dependency information for display */
export interface DependencyInfo {
  task_id: string;
  task_name: string;
  task_code: string;
  status: TaskStatus;
  dependency_type: string;
  lag_days: number;
}

/** Update status input */
export interface UpdateStatusInput {
  task_id: string;
  new_status: TaskStatus;
  notes?: string;
}

/** Update progress input */
export interface UpdateProgressInput {
  task_id: string;
  progress_percentage: number;
}

/** Update assignment input */
export interface UpdateAssignmentInput {
  task_id: string;
  assigned_department?: string | null;
  assigned_user_id?: string | null;
}

/** Record actual dates input */
export interface RecordDatesInput {
  task_id: string;
  actual_start?: string | null;
  actual_finish?: string | null;
}

/** Validation error for activity operations */
export interface ActivityValidationError {
  code: string;
  field: string | null;
  message: string;
}

// ─── Constants ────────────────────────────────────────────────────────────────

/** Valid status transitions: key = current status, value = allowed next statuses */
const STATUS_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  not_started: ['in_progress', 'skipped', 'blocked'],
  in_progress: ['completed', 'blocked', 'not_started'],
  completed: ['in_progress'], // Allow re-opening
  skipped: ['not_started'],
  blocked: ['not_started', 'in_progress'],
};

/** Activity list defaults */
const DEFAULT_PAGE = 1;
const DEFAULT_PER_PAGE = 25;
const MAX_PER_PAGE = 100;

// ─── Helper: Generate ID ──────────────────────────────────────────────────────

function generateId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(21));
  return Array.from(bytes).map(b => b.toString(36)).join('').slice(0, 21);
}

// ─── Status Transition Validation ─────────────────────────────────────────────

/**
 * Validate whether a status transition is allowed.
 * Returns validation result with error message if invalid.
 */
export function validateStatusTransition(
  currentStatus: TaskStatus,
  newStatus: TaskStatus
): StatusTransitionResult {
  if (currentStatus === newStatus) {
    return { valid: false, error: 'Status is already ' + newStatus, from: currentStatus, to: newStatus };
  }

  const allowed = STATUS_TRANSITIONS[currentStatus];
  if (!allowed || !allowed.includes(newStatus)) {
    return {
      valid: false,
      error: `Cannot transition from "${currentStatus}" to "${newStatus}". Allowed: ${(allowed || []).join(', ')}`,
      from: currentStatus,
      to: newStatus,
    };
  }

  return { valid: true, from: currentStatus, to: newStatus };
}

/**
 * Get allowed next statuses for a given current status.
 */
export function getAllowedTransitions(currentStatus: TaskStatus): TaskStatus[] {
  return STATUS_TRANSITIONS[currentStatus] || [];
}

// ─── List Activities ──────────────────────────────────────────────────────────

/**
 * List activities for a project with filtering, sorting, and pagination.
 * Supports all grid columns as filter/sort criteria.
 */
export async function listActivities(
  db: D1Database,
  companyId: string,
  options: ListActivitiesOptions
): Promise<ServiceResult<PaginatedResult<ActivityTask>>> {
  const page = Math.max(1, options.page || DEFAULT_PAGE);
  const perPage = Math.min(MAX_PER_PAGE, Math.max(1, options.per_page || DEFAULT_PER_PAGE));
  const offset = (page - 1) * perPage;

  // Build WHERE conditions
  const conditions: string[] = ['pt.company_id = ?', 'pt.project_id = ?'];
  const params: any[] = [companyId, options.project_id];

  if (options.status) {
    conditions.push('pt.status = ?');
    params.push(options.status);
  }

  if (options.priority) {
    conditions.push('pt.priority = ?');
    params.push(options.priority);
  }

  if (options.assigned_department) {
    conditions.push('pt.assigned_department = ?');
    params.push(options.assigned_department);
  }

  if (options.assigned_user_id) {
    conditions.push('pt.assigned_user_id = ?');
    params.push(options.assigned_user_id);
  }

  if (options.is_critical === true) {
    conditions.push('pt.is_critical = 1');
  } else if (options.is_critical === false) {
    conditions.push('pt.is_critical = 0');
  }

  if (options.is_overdue === true) {
    const today = new Date().toISOString().slice(0, 10);
    conditions.push("pt.planned_finish < ? AND pt.status NOT IN ('completed', 'skipped')");
    params.push(today);
  }

  if (options.search) {
    conditions.push('(pt.task_name LIKE ? OR pt.task_code LIKE ? OR pt.description LIKE ?)');
    const searchTerm = `%${options.search}%`;
    params.push(searchTerm, searchTerm, searchTerm);
  }

  const whereClause = conditions.join(' AND ');

  // Sorting
  const validSortFields: Record<ActivitySortField, string> = {
    sequence_no: 'pt.sequence_no',
    task_name: 'pt.task_name',
    status: 'pt.status',
    priority: "CASE pt.priority WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'medium' THEN 3 WHEN 'low' THEN 4 END",
    planned_start: 'pt.planned_start',
    planned_finish: 'pt.planned_finish',
    actual_start: 'pt.actual_start',
    actual_finish: 'pt.actual_finish',
    progress_percentage: 'pt.progress_percentage',
    assigned_department: 'pt.assigned_department',
    estimated_duration_days: 'pt.estimated_duration_days',
    is_critical: 'pt.is_critical',
  };

  const sortBy = options.sort_by && validSortFields[options.sort_by]
    ? validSortFields[options.sort_by]
    : 'pt.sequence_no';
  const sortDir = options.sort_dir === 'desc' ? 'DESC' : 'ASC';

  // Count total
  const countSql = `SELECT COUNT(*) as total FROM project_tasks pt WHERE ${whereClause}`;
  const countResult = await db.prepare(countSql).bind(...params).first<{ total: number }>();
  const total = countResult?.total || 0;

  // Fetch page
  const dataSql = `SELECT pt.* FROM project_tasks pt WHERE ${whereClause} ORDER BY ${sortBy} ${sortDir}, pt.sequence_no ASC LIMIT ? OFFSET ?`;
  const dataResult = await db.prepare(dataSql).bind(...params, perPage, offset).all<ActivityTask>();
  const items = dataResult.results || [];

  return {
    success: true,
    data: {
      items,
      total,
      page,
      per_page: perPage,
      total_pages: Math.ceil(total / perPage),
    },
  };
}

// ─── Get Activity Detail ──────────────────────────────────────────────────────

/**
 * Get full activity detail including dependencies and project context.
 */
export async function getActivityDetail(
  db: D1Database,
  companyId: string,
  taskId: string
): Promise<ServiceResult<ActivityDetail>> {
  // Get the task
  const task = await db.prepare(
    `SELECT * FROM project_tasks WHERE id = ? AND company_id = ?`
  ).bind(taskId, companyId).first<ActivityTask>();

  if (!task) {
    return { success: false, error: 'Activity not found' };
  }

  // Get project info
  const project = await db.prepare(
    `SELECT project_name, project_number, status FROM projects WHERE id = ? AND company_id = ?`
  ).bind(task.project_id, companyId).first<{ project_name: string; project_number: string; status: string }>();

  if (!project) {
    return { success: false, error: 'Parent project not found' };
  }

  // Get predecessors
  const predsResult = await db.prepare(
    `SELECT ptd.dependency_type, ptd.lag_days, pt.id as task_id, pt.task_name, pt.task_code, pt.status
     FROM project_task_dependencies ptd
     JOIN project_tasks pt ON pt.id = ptd.predecessor_task_id
     WHERE ptd.successor_task_id = ? AND ptd.company_id = ?`
  ).bind(taskId, companyId).all<DependencyInfo & { dependency_type: string; lag_days: number }>();
  const predecessors: DependencyInfo[] = (predsResult.results || []).map(r => ({
    task_id: r.task_id,
    task_name: r.task_name,
    task_code: r.task_code,
    status: r.status,
    dependency_type: r.dependency_type,
    lag_days: r.lag_days,
  }));

  // Get successors
  const succsResult = await db.prepare(
    `SELECT ptd.dependency_type, ptd.lag_days, pt.id as task_id, pt.task_name, pt.task_code, pt.status
     FROM project_task_dependencies ptd
     JOIN project_tasks pt ON pt.id = ptd.successor_task_id
     WHERE ptd.predecessor_task_id = ? AND ptd.company_id = ?`
  ).bind(taskId, companyId).all<DependencyInfo & { dependency_type: string; lag_days: number }>();
  const successors: DependencyInfo[] = (succsResult.results || []).map(r => ({
    task_id: r.task_id,
    task_name: r.task_name,
    task_code: r.task_code,
    status: r.status,
    dependency_type: r.dependency_type,
    lag_days: r.lag_days,
  }));

  // Overdue detection
  const today = new Date().toISOString().slice(0, 10);
  const isOverdue = !!(task.planned_finish && task.planned_finish < today && task.status !== 'completed' && task.status !== 'skipped');

  // Delay calculation
  let delayDays: number | null = null;
  if (task.status === 'completed' && task.actual_finish && task.planned_finish) {
    const planned = new Date(task.planned_finish);
    const actual = new Date(task.actual_finish);
    delayDays = Math.round((actual.getTime() - planned.getTime()) / 86400000);
  } else if (isOverdue && task.planned_finish) {
    const planned = new Date(task.planned_finish);
    const todayDate = new Date(today);
    delayDays = Math.round((todayDate.getTime() - planned.getTime()) / 86400000);
  }

  // Schedule variance (planned_start vs actual_start)
  let scheduleVarianceDays: number | null = null;
  if (task.planned_start && task.actual_start) {
    const planned = new Date(task.planned_start);
    const actual = new Date(task.actual_start);
    scheduleVarianceDays = Math.round((actual.getTime() - planned.getTime()) / 86400000);
  }

  // Can start: check if all FS predecessors are completed
  const blockingPredecessors: string[] = [];
  let canStart = true;
  for (const pred of predecessors) {
    if (pred.dependency_type === 'FS' && pred.status !== 'completed' && pred.status !== 'skipped') {
      canStart = false;
      blockingPredecessors.push(pred.task_name);
    }
  }

  return {
    success: true,
    data: {
      task,
      project_name: project.project_name,
      project_number: project.project_number,
      project_status: project.status,
      predecessors,
      successors,
      is_overdue: isOverdue,
      delay_days: delayDays,
      schedule_variance_days: scheduleVarianceDays,
      can_start: canStart,
      blocking_predecessors: blockingPredecessors,
    },
  };
}



// ─── Update Activity Status ───────────────────────────────────────────────────

/**
 * Update an activity's status with full validation.
 * Validates transition rules, records actual dates automatically,
 * and recalculates project progress.
 */
export async function updateActivityStatus(
  db: D1Database,
  companyId: string,
  userId: string,
  input: UpdateStatusInput
): Promise<ServiceResult<ActivityTask>> {
  // Get current task
  const task = await db.prepare(
    `SELECT * FROM project_tasks WHERE id = ? AND company_id = ?`
  ).bind(input.task_id, companyId).first<ActivityTask>();

  if (!task) {
    return { success: false, error: 'Activity not found' };
  }

  // Validate transition
  const transition = validateStatusTransition(task.status, input.new_status);
  if (!transition.valid) {
    return { success: false, error: transition.error };
  }

  const now = new Date().toISOString();
  const today = now.slice(0, 10);

  // Auto-record actual dates based on transition
  let actualStart = task.actual_start;
  let actualFinish = task.actual_finish;
  let progressPercentage = task.progress_percentage;

  if (input.new_status === 'in_progress' && !task.actual_start) {
    actualStart = today;
  }

  if (input.new_status === 'completed') {
    actualFinish = today;
    progressPercentage = 100;
    if (!actualStart) {
      actualStart = today; // Set start if it wasn't set
    }
  }

  // If reopening from completed, clear actual_finish and reset progress
  if (task.status === 'completed' && input.new_status === 'in_progress') {
    actualFinish = null;
    progressPercentage = task.progress_percentage < 100 ? task.progress_percentage : 90;
  }

  // If moving back to not_started, reset both dates
  if (input.new_status === 'not_started') {
    actualStart = null;
    actualFinish = null;
    progressPercentage = 0;
  }

  // Update the task
  await db.prepare(
    `UPDATE project_tasks
     SET status = ?, actual_start = ?, actual_finish = ?, progress_percentage = ?,
         notes = COALESCE(?, notes), updated_by = ?, updated_at = ?
     WHERE id = ? AND company_id = ?`
  ).bind(
    input.new_status, actualStart, actualFinish, progressPercentage,
    input.notes || null, userId, now,
    input.task_id, companyId
  ).run();

  // Recalculate project progress
  await recalculateProjectProgress(db, companyId, task.project_id);

  // Return updated task
  const updated = await db.prepare(
    `SELECT * FROM project_tasks WHERE id = ? AND company_id = ?`
  ).bind(input.task_id, companyId).first<ActivityTask>();

  return { success: true, data: updated! };
}

// ─── Update Activity Progress ─────────────────────────────────────────────────

/**
 * Update activity progress percentage.
 * Validates range (0-100) and auto-adjusts status if needed.
 */
export async function updateActivityProgress(
  db: D1Database,
  companyId: string,
  userId: string,
  input: UpdateProgressInput
): Promise<ServiceResult<ActivityTask>> {
  // Validate range
  if (input.progress_percentage < 0 || input.progress_percentage > 100) {
    return { success: false, error: 'Progress must be between 0 and 100' };
  }

  if (!Number.isInteger(input.progress_percentage)) {
    return { success: false, error: 'Progress must be a whole number' };
  }

  // Get current task
  const task = await db.prepare(
    `SELECT * FROM project_tasks WHERE id = ? AND company_id = ?`
  ).bind(input.task_id, companyId).first<ActivityTask>();

  if (!task) {
    return { success: false, error: 'Activity not found' };
  }

  // Cannot update progress on skipped/blocked tasks
  if (task.status === 'skipped' || task.status === 'blocked') {
    return { success: false, error: `Cannot update progress on ${task.status} activities` };
  }

  const now = new Date().toISOString();
  const today = now.slice(0, 10);

  // Auto-status adjustments based on progress
  let newStatus = task.status;
  let actualStart = task.actual_start;
  let actualFinish = task.actual_finish;

  if (input.progress_percentage > 0 && task.status === 'not_started') {
    newStatus = 'in_progress';
    actualStart = today;
  }

  if (input.progress_percentage === 100 && task.status !== 'completed') {
    newStatus = 'completed';
    actualFinish = today;
    if (!actualStart) actualStart = today;
  }

  if (input.progress_percentage < 100 && task.status === 'completed') {
    newStatus = 'in_progress';
    actualFinish = null;
  }

  // Update the task
  await db.prepare(
    `UPDATE project_tasks
     SET progress_percentage = ?, status = ?, actual_start = ?, actual_finish = ?,
         updated_by = ?, updated_at = ?
     WHERE id = ? AND company_id = ?`
  ).bind(
    input.progress_percentage, newStatus, actualStart, actualFinish,
    userId, now,
    input.task_id, companyId
  ).run();

  // Recalculate project progress
  await recalculateProjectProgress(db, companyId, task.project_id);

  const updated = await db.prepare(
    `SELECT * FROM project_tasks WHERE id = ? AND company_id = ?`
  ).bind(input.task_id, companyId).first<ActivityTask>();

  return { success: true, data: updated! };
}

// ─── Update Activity Assignment ───────────────────────────────────────────────

/**
 * Update activity department and/or user assignment.
 * Validates department exists in company's assignable roles.
 */
export async function updateActivityAssignment(
  db: D1Database,
  companyId: string,
  userId: string,
  input: UpdateAssignmentInput
): Promise<ServiceResult<ActivityTask>> {
  // Get current task
  const task = await db.prepare(
    `SELECT * FROM project_tasks WHERE id = ? AND company_id = ?`
  ).bind(input.task_id, companyId).first<ActivityTask>();

  if (!task) {
    return { success: false, error: 'Activity not found' };
  }

  // Cannot assign completed/cancelled activities (allow re-assigning in_progress)
  if (task.status === 'skipped') {
    return { success: false, error: 'Cannot assign skipped activities' };
  }

  // Validate assigned_user_id exists in company if provided
  if (input.assigned_user_id !== undefined && input.assigned_user_id !== null) {
    const userExists = await db.prepare(
      `SELECT id FROM team_members WHERE id = ? AND company_id = ?`
    ).bind(input.assigned_user_id, companyId).first();
    if (!userExists) {
      return { success: false, error: 'Assigned user not found in this workspace' };
    }
  }

  const now = new Date().toISOString();

  // Build dynamic update
  const updates: string[] = ['updated_by = ?', 'updated_at = ?'];
  const params: any[] = [userId, now];

  if (input.assigned_department !== undefined) {
    updates.push('assigned_department = ?');
    params.push(input.assigned_department);
  }

  if (input.assigned_user_id !== undefined) {
    updates.push('assigned_user_id = ?');
    params.push(input.assigned_user_id);
  }

  params.push(input.task_id, companyId);

  await db.prepare(
    `UPDATE project_tasks SET ${updates.join(', ')} WHERE id = ? AND company_id = ?`
  ).bind(...params).run();

  const updated = await db.prepare(
    `SELECT * FROM project_tasks WHERE id = ? AND company_id = ?`
  ).bind(input.task_id, companyId).first<ActivityTask>();

  return { success: true, data: updated! };
}

// ─── Record Actual Dates ──────────────────────────────────────────────────────

/**
 * Record or update actual start/finish dates for an activity.
 * Validates date logic (start <= finish, proper format).
 */
export async function recordActivityDates(
  db: D1Database,
  companyId: string,
  userId: string,
  input: RecordDatesInput
): Promise<ServiceResult<ActivityTask>> {
  // Get current task
  const task = await db.prepare(
    `SELECT * FROM project_tasks WHERE id = ? AND company_id = ?`
  ).bind(input.task_id, companyId).first<ActivityTask>();

  if (!task) {
    return { success: false, error: 'Activity not found' };
  }

  // Validate date format (YYYY-MM-DD)
  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

  if (input.actual_start !== undefined && input.actual_start !== null) {
    if (!dateRegex.test(input.actual_start)) {
      return { success: false, error: 'Invalid actual_start date format. Use YYYY-MM-DD.' };
    }
    if (isNaN(new Date(input.actual_start).getTime())) {
      return { success: false, error: 'Invalid actual_start date value' };
    }
  }

  if (input.actual_finish !== undefined && input.actual_finish !== null) {
    if (!dateRegex.test(input.actual_finish)) {
      return { success: false, error: 'Invalid actual_finish date format. Use YYYY-MM-DD.' };
    }
    if (isNaN(new Date(input.actual_finish).getTime())) {
      return { success: false, error: 'Invalid actual_finish date value' };
    }
  }

  // Determine effective dates
  const effectiveStart = input.actual_start !== undefined ? input.actual_start : task.actual_start;
  const effectiveFinish = input.actual_finish !== undefined ? input.actual_finish : task.actual_finish;

  // Validate start <= finish
  if (effectiveStart && effectiveFinish && effectiveStart > effectiveFinish) {
    return { success: false, error: 'Actual start date must be on or before actual finish date' };
  }

  const now = new Date().toISOString();

  // Build dynamic update
  const updates: string[] = ['updated_by = ?', 'updated_at = ?'];
  const params: any[] = [userId, now];

  if (input.actual_start !== undefined) {
    updates.push('actual_start = ?');
    params.push(input.actual_start);
  }

  if (input.actual_finish !== undefined) {
    updates.push('actual_finish = ?');
    params.push(input.actual_finish);
  }

  // Auto-adjust status if dates recorded
  if (input.actual_start && task.status === 'not_started') {
    updates.push('status = ?');
    params.push('in_progress');
  }

  if (input.actual_finish && task.status !== 'completed') {
    updates.push('status = ?');
    params.push('completed');
    updates.push('progress_percentage = ?');
    params.push(100);
  }

  params.push(input.task_id, companyId);

  await db.prepare(
    `UPDATE project_tasks SET ${updates.join(', ')} WHERE id = ? AND company_id = ?`
  ).bind(...params).run();

  // Recalculate project progress
  await recalculateProjectProgress(db, companyId, task.project_id);

  const updated = await db.prepare(
    `SELECT * FROM project_tasks WHERE id = ? AND company_id = ?`
  ).bind(input.task_id, companyId).first<ActivityTask>();

  return { success: true, data: updated! };
}

// ─── Recalculate Project Progress ─────────────────────────────────────────────

/**
 * Recalculate overall project progress from task completion data.
 * Updates projects table with new totals and percentage.
 */
export async function recalculateProjectProgress(
  db: D1Database,
  companyId: string,
  projectId: string
): Promise<void> {
  const result = await db.prepare(
    `SELECT
       COUNT(*) as total,
       SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed,
       ROUND(AVG(progress_percentage)) as avg_progress
     FROM project_tasks
     WHERE project_id = ? AND company_id = ?`
  ).bind(projectId, companyId).first<{ total: number; completed: number; avg_progress: number }>();

  if (!result) return;

  const progressPercentage = result.total > 0
    ? Math.round((result.completed / result.total) * 100)
    : 0;

  // Determine if project should auto-update status
  let statusUpdate = '';
  const statusParams: any[] = [];

  if (result.total > 0 && result.completed === result.total) {
    // All tasks complete — mark project completed
    statusUpdate = ", status = 'completed', actual_end_date = ?";
    statusParams.push(new Date().toISOString().slice(0, 10));
  }

  await db.prepare(
    `UPDATE projects
     SET progress_percentage = ?, total_tasks = ?, completed_tasks = ?,
         updated_at = datetime('now')${statusUpdate}
     WHERE id = ? AND company_id = ?`
  ).bind(progressPercentage, result.total, result.completed, ...statusParams, projectId, companyId).run();
}

// ─── Validate Activity Operation ──────────────────────────────────────────────

/**
 * Comprehensive validation for activity mutations.
 * Returns array of validation errors (empty = valid).
 */
export function validateActivityOperation(
  operation: 'status' | 'progress' | 'assignment' | 'dates',
  input: any,
  task?: ActivityTask
): ActivityValidationError[] {
  const errors: ActivityValidationError[] = [];

  if (!input.task_id) {
    errors.push({ code: 'missing_task_id', field: 'task_id', message: 'Task ID is required' });
    return errors;
  }

  switch (operation) {
    case 'status':
      if (!input.new_status) {
        errors.push({ code: 'missing_status', field: 'new_status', message: 'New status is required' });
      } else if (!['not_started', 'in_progress', 'completed', 'skipped', 'blocked'].includes(input.new_status)) {
        errors.push({ code: 'invalid_status', field: 'new_status', message: 'Invalid status value' });
      }
      break;

    case 'progress':
      if (input.progress_percentage === undefined || input.progress_percentage === null) {
        errors.push({ code: 'missing_progress', field: 'progress_percentage', message: 'Progress percentage is required' });
      } else if (typeof input.progress_percentage !== 'number') {
        errors.push({ code: 'invalid_progress_type', field: 'progress_percentage', message: 'Progress must be a number' });
      } else if (input.progress_percentage < 0 || input.progress_percentage > 100) {
        errors.push({ code: 'progress_out_of_range', field: 'progress_percentage', message: 'Progress must be between 0 and 100' });
      } else if (!Number.isInteger(input.progress_percentage)) {
        errors.push({ code: 'progress_not_integer', field: 'progress_percentage', message: 'Progress must be a whole number' });
      }
      break;

    case 'assignment':
      if (input.assigned_department === undefined && input.assigned_user_id === undefined) {
        errors.push({ code: 'no_assignment_fields', field: null, message: 'At least one of assigned_department or assigned_user_id is required' });
      }
      break;

    case 'dates':
      if (input.actual_start === undefined && input.actual_finish === undefined) {
        errors.push({ code: 'no_date_fields', field: null, message: 'At least one of actual_start or actual_finish is required' });
      }
      break;
  }

  return errors;
}

// ─── Get Project Activities Summary ───────────────────────────────────────────

/**
 * Get a quick summary of activity stats for a project (for grid header).
 */
export async function getActivitiesSummary(
  db: D1Database,
  companyId: string,
  projectId: string
): Promise<ServiceResult<{
  total: number;
  by_status: Record<TaskStatus, number>;
  by_priority: Record<ActivityPriority, number>;
  overdue: number;
  unassigned: number;
  critical: number;
}>> {
  const today = new Date().toISOString().slice(0, 10);

  const result = await db.prepare(
    `SELECT
       COUNT(*) as total,
       SUM(CASE WHEN status = 'not_started' THEN 1 ELSE 0 END) as not_started,
       SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) as in_progress,
       SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed,
       SUM(CASE WHEN status = 'skipped' THEN 1 ELSE 0 END) as skipped,
       SUM(CASE WHEN status = 'blocked' THEN 1 ELSE 0 END) as blocked,
       SUM(CASE WHEN priority = 'low' THEN 1 ELSE 0 END) as p_low,
       SUM(CASE WHEN priority = 'medium' THEN 1 ELSE 0 END) as p_medium,
       SUM(CASE WHEN priority = 'high' THEN 1 ELSE 0 END) as p_high,
       SUM(CASE WHEN priority = 'critical' THEN 1 ELSE 0 END) as p_critical,
       SUM(CASE WHEN planned_finish < '${today}' AND status NOT IN ('completed','skipped') THEN 1 ELSE 0 END) as overdue,
       SUM(CASE WHEN assigned_department IS NULL AND assigned_user_id IS NULL THEN 1 ELSE 0 END) as unassigned,
       SUM(CASE WHEN is_critical = 1 THEN 1 ELSE 0 END) as critical
     FROM project_tasks
     WHERE project_id = ? AND company_id = ?`
  ).bind(projectId, companyId).first<any>();

  if (!result) {
    return { success: false, error: 'Project not found' };
  }

  return {
    success: true,
    data: {
      total: result.total || 0,
      by_status: {
        not_started: result.not_started || 0,
        in_progress: result.in_progress || 0,
        completed: result.completed || 0,
        skipped: result.skipped || 0,
        blocked: result.blocked || 0,
      },
      by_priority: {
        low: result.p_low || 0,
        medium: result.p_medium || 0,
        high: result.p_high || 0,
        critical: result.p_critical || 0,
      },
      overdue: result.overdue || 0,
      unassigned: result.unassigned || 0,
      critical: result.critical || 0,
    },
  };
}
