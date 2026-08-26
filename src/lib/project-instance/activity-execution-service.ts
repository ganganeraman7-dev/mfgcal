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
import { recordTaskStatusEvent, recordTimelineEvent } from './project-timeline-service';
import type { TimelineEventType } from './project-timeline-service';
import { recalculateProjectSchedule } from './project-scheduling-service';
import { reassignActivity } from './activity-ownership-service';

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
  | 'sort_order'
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
  assigned_user_name: string | null;
  department_name: string | null;
  predecessors: DependencyInfo[];
  successors: DependencyInfo[];
  is_overdue: boolean;
  delay_days: number | null;
  schedule_variance_days: number | null;
  can_start: boolean;
  can_complete: boolean;
  blocking_predecessors: string[];
  blocking_for_completion: string[];
  allowed_transitions: TaskStatus[];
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
  assigned_department_id?: string | null;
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
  in_progress: ['completed', 'submitted', 'blocked', 'not_started'],
  submitted:   ['completed', 'in_progress'],  // completed (after approval), in_progress (rejection/rework)
  completed:   ['in_progress'], // Allow re-opening
  skipped:     ['not_started'],
  blocked:     ['not_started', 'in_progress'],
};

/** Activity list defaults */
const DEFAULT_PAGE = 1;
const DEFAULT_PER_PAGE = 25;
const MAX_PER_PAGE = 100;

// ─── Dependency Enforcement Types ─────────────────────────────────────────────

/** Structured error for dependency-blocked execution */
export interface DependencyBlockedError {
  success: false;
  code: 'DEPENDENCY_BLOCKED';
  error: string;
  blocking_predecessors: BlockingPredecessorInfo[];
}

/** Structured error for evidence-incomplete submission (Phase 9.2) */
export interface EvidenceIncompleteError {
  success: false;
  code: 'EVIDENCE_INCOMPLETE';
  error: string;
  missing: { id: string; label: string; category: string }[];
}

export interface BlockingPredecessorInfo {
  task_id: string;
  task_name: string;
  task_code: string;
  status: TaskStatus;
  dependency_type: string;
  lag_days: number;
  reason: string;
}

// ─── Helper: Generate ID ──────────────────────────────────────────────────────

function generateId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(21));
  return Array.from(bytes).map(b => b.toString(36)).join('').slice(0, 21);
}

// ─── Dependency Enforcement ───────────────────────────────────────────────────

/**
 * Enforce dependency constraints before allowing a status transition.
 * Consumes the existing dependency architecture — does NOT duplicate calculations.
 *
 * Rules by dependency type:
 *   FS (Finish-to-Start): Predecessor must be completed/skipped before successor starts
 *   SS (Start-to-Start): Predecessor must be started (in_progress/completed/skipped) before successor starts
 *   FF (Finish-to-Finish): Predecessor must be completed/skipped before successor completes
 *   SF (Start-to-Finish): Predecessor must be started before successor finishes
 *
 * @returns null if no blocking dependencies, or a structured DependencyBlockedError
 */
async function enforceDependencyConstraints(
  db: D1Database,
  companyId: string,
  taskId: string,
  newStatus: TaskStatus,
): Promise<DependencyBlockedError | null> {
  // Only enforce for start (in_progress) and complete (completed/submitted) transitions
  if (newStatus !== 'in_progress' && newStatus !== 'completed' && newStatus !== 'submitted') {
    return null;
  }

  // Load predecessors with their current status
  const predsResult = await db.prepare(
    `SELECT ptd.dependency_type, ptd.lag_days,
            pt.id as task_id, pt.task_name, pt.task_code, pt.status
     FROM project_task_dependencies ptd
     JOIN project_tasks pt ON pt.id = ptd.predecessor_task_id
     WHERE ptd.successor_task_id = ? AND ptd.company_id = ? AND ptd.is_active = 1`
  ).bind(taskId, companyId).all<any>();

  const predecessors = predsResult.results || [];
  if (predecessors.length === 0) return null;

  const blockingPreds: BlockingPredecessorInfo[] = [];

  for (const pred of predecessors) {
    const depType = pred.dependency_type as string;
    const predStatus = pred.status as TaskStatus;
    const isFinished = predStatus === 'completed' || predStatus === 'skipped';
    const isStarted = predStatus === 'in_progress' || predStatus === 'submitted' || isFinished;

    let blocked = false;
    let reason = '';

    if (newStatus === 'in_progress') {
      // Starting the successor — check start constraints
      switch (depType) {
        case 'FS':
          // Finish-to-Start: predecessor must be finished before successor starts
          if (!isFinished) {
            blocked = true;
            reason = `Predecessor must be completed before this activity can start (FS dependency)`;
          }
          break;
        case 'SS':
          // Start-to-Start: predecessor must be started before successor starts
          if (!isStarted) {
            blocked = true;
            reason = `Predecessor must be started before this activity can start (SS dependency)`;
          }
          break;
        // SF and FF do not constrain starting the successor
      }
    } else if (newStatus === 'completed' || newStatus === 'submitted') {
      // Completing/submitting the successor — check finish constraints
      // submitted is treated as declaring work done (same finish constraints apply)
      switch (depType) {
        case 'FF':
          // Finish-to-Finish: predecessor must be finished before successor finishes
          if (!isFinished) {
            blocked = true;
            reason = `Predecessor must be completed before this activity can ${newStatus === 'submitted' ? 'be submitted' : 'complete'} (FF dependency)`;
          }
          break;
        case 'SF':
          // Start-to-Finish: predecessor must be started before successor finishes
          if (!isStarted) {
            blocked = true;
            reason = `Predecessor must be started before this activity can ${newStatus === 'submitted' ? 'be submitted' : 'complete'} (SF dependency)`;
          }
          break;
        // FS: already checked at start time, not re-checked at completion
        // However, if activity was never properly started, FS predecessor still blocks
        case 'FS':
          if (!isFinished) {
            blocked = true;
            reason = `Predecessor must be completed (FS dependency)`;
          }
          break;
      }
    }

    if (blocked) {
      blockingPreds.push({
        task_id: pred.task_id,
        task_name: pred.task_name,
        task_code: pred.task_code,
        status: predStatus,
        dependency_type: depType,
        lag_days: pred.lag_days || 0,
        reason,
      });
    }
  }

  if (blockingPreds.length === 0) return null;

  const names = blockingPreds.map(p => p.task_name).join(', ');
  const actionWord = newStatus === 'in_progress' ? 'start' : newStatus === 'submitted' ? 'submit' : 'complete';

  return {
    success: false,
    code: 'DEPENDENCY_BLOCKED',
    error: `Cannot ${actionWord} activity. Blocking predecessor${blockingPreds.length > 1 ? 's' : ''}: ${names}`,
    blocking_predecessors: blockingPreds,
  };
}

/**
 * Check dynamic successor eligibility (can_start) for dependency display.
 * This is the existing logic from getActivityDetail, now also usable standalone.
 */
export async function checkActivityEligibility(
  db: D1Database,
  companyId: string,
  taskId: string,
): Promise<{ can_start: boolean; blocking_predecessors: BlockingPredecessorInfo[] }> {
  const result = await enforceDependencyConstraints(db, companyId, taskId, 'in_progress');
  if (result === null) {
    return { can_start: true, blocking_predecessors: [] };
  }
  return { can_start: false, blocking_predecessors: result.blocking_predecessors };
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
    sort_order: 'pt.sort_order',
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
    : 'pt.sort_order';
  const sortDir = options.sort_dir === 'desc' ? 'DESC' : 'ASC';

  // Count total
  const countSql = `SELECT COUNT(*) as total FROM project_tasks pt WHERE ${whereClause}`;
  const countResult = await db.prepare(countSql).bind(...params).first<{ total: number }>();
  const total = countResult?.total || 0;

  // Fetch page — secondary sort by sequence_no ensures deterministic ordering for ties
  const dataSql = `SELECT pt.*, u.name as assigned_user_name FROM project_tasks pt LEFT JOIN users u ON u.id = pt.assigned_user_id WHERE ${whereClause} ORDER BY ${sortBy} ${sortDir}, pt.sequence_no ASC LIMIT ? OFFSET ?`;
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
  // Single batch: merge task query + all secondary queries into ONE D1 round-trip
  // [0] task + joined user/dept names, [1] project info (uses subquery for project_id), [2] predecessors, [3] successors, [4] active predecessors
  const [taskResult, projectResult, predsResult, succsResult, activePredsResult] = await db.batch([
    db.prepare(
      `SELECT pt.*, u.name as assigned_user_name, d.department_name as department_name
       FROM project_tasks pt
       LEFT JOIN users u ON u.id = pt.assigned_user_id AND u.company_id = pt.company_id
       LEFT JOIN departments d ON d.id = pt.assigned_department_id AND d.company_id = pt.company_id
       WHERE pt.id = ? AND pt.company_id = ?`
    ).bind(taskId, companyId),
    db.prepare(
      `SELECT p.project_name, p.project_number, p.status
       FROM projects p
       WHERE p.id = (SELECT project_id FROM project_tasks WHERE id = ? AND company_id = ?)
         AND p.company_id = ?`
    ).bind(taskId, companyId, companyId),
    db.prepare(
      `SELECT ptd.dependency_type, ptd.lag_days, pt.id as task_id, pt.task_name, pt.task_code, pt.status
       FROM project_task_dependencies ptd
       JOIN project_tasks pt ON pt.id = ptd.predecessor_task_id
       WHERE ptd.successor_task_id = ? AND ptd.company_id = ?`
    ).bind(taskId, companyId),
    db.prepare(
      `SELECT ptd.dependency_type, ptd.lag_days, pt.id as task_id, pt.task_name, pt.task_code, pt.status
       FROM project_task_dependencies ptd
       JOIN project_tasks pt ON pt.id = ptd.successor_task_id
       WHERE ptd.predecessor_task_id = ? AND ptd.company_id = ?`
    ).bind(taskId, companyId),
    db.prepare(
      `SELECT ptd.dependency_type, ptd.lag_days,
              pt.id as task_id, pt.task_name, pt.task_code, pt.status
       FROM project_task_dependencies ptd
       JOIN project_tasks pt ON pt.id = ptd.predecessor_task_id
       WHERE ptd.successor_task_id = ? AND ptd.company_id = ? AND ptd.is_active = 1`
    ).bind(taskId, companyId),
  ]);

  const task = taskResult.results?.[0] as (ActivityTask & { assigned_user_name?: string; department_name?: string }) | undefined;
  if (!task) {
    return { success: false, error: 'Activity not found' };
  }

  // Extract joined names before cleaning task object
  const assignedUserName = task.assigned_user_name || null;
  const departmentName = task.department_name || task.assigned_department || null;
  // Remove joined fields from task to keep its shape clean
  delete task.assigned_user_name;
  delete task.department_name;

  const project = projectResult.results?.[0] as { project_name: string; project_number: string; status: string } | undefined;
  if (!project) {
    return { success: false, error: 'Parent project not found' };
  }

  // Map predecessors (all, for display)
  const predecessors: DependencyInfo[] = ((predsResult.results || []) as any[]).map(r => ({
    task_id: r.task_id,
    task_name: r.task_name,
    task_code: r.task_code,
    status: r.status,
    dependency_type: r.dependency_type,
    lag_days: r.lag_days,
  }));

  // Map successors
  const successors: DependencyInfo[] = ((succsResult.results || []) as any[]).map(r => ({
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

  // Compute eligibility in-memory using the active predecessors (same logic as enforceDependencyConstraints)
  const activePreds = (activePredsResult.results || []) as any[];

  // can_start: check constraints for 'in_progress' transition
  const blockingForStart: BlockingPredecessorInfo[] = [];
  for (const pred of activePreds) {
    const depType = pred.dependency_type as string;
    const predStatus = pred.status as TaskStatus;
    const isFinished = predStatus === 'completed' || predStatus === 'skipped';
    const isStarted = predStatus === 'in_progress' || predStatus === 'submitted' || isFinished;

    let blocked = false;
    let reason = '';

    switch (depType) {
      case 'FS':
        if (!isFinished) {
          blocked = true;
          reason = `Predecessor must be completed before this activity can start (FS dependency)`;
        }
        break;
      case 'SS':
        if (!isStarted) {
          blocked = true;
          reason = `Predecessor must be started before this activity can start (SS dependency)`;
        }
        break;
    }

    if (blocked) {
      blockingForStart.push({
        task_id: pred.task_id,
        task_name: pred.task_name,
        task_code: pred.task_code,
        status: predStatus,
        dependency_type: depType,
        lag_days: pred.lag_days || 0,
        reason,
      });
    }
  }
  const canStart = blockingForStart.length === 0;
  const blockingPredecessors = blockingForStart.map(bp => bp.task_name);

  // can_complete: check constraints for 'completed' transition
  const blockingForCompletion: BlockingPredecessorInfo[] = [];
  for (const pred of activePreds) {
    const depType = pred.dependency_type as string;
    const predStatus = pred.status as TaskStatus;
    const isFinished = predStatus === 'completed' || predStatus === 'skipped';
    const isStarted = predStatus === 'in_progress' || predStatus === 'submitted' || isFinished;

    let blocked = false;
    let reason = '';

    switch (depType) {
      case 'FF':
        if (!isFinished) {
          blocked = true;
          reason = `Predecessor must be completed before this activity can complete (FF dependency)`;
        }
        break;
      case 'SF':
        if (!isStarted) {
          blocked = true;
          reason = `Predecessor must be started before this activity can complete (SF dependency)`;
        }
        break;
      case 'FS':
        if (!isFinished) {
          blocked = true;
          reason = `Predecessor must be completed (FS dependency)`;
        }
        break;
    }

    if (blocked) {
      blockingForCompletion.push({
        task_id: pred.task_id,
        task_name: pred.task_name,
        task_code: pred.task_code,
        status: predStatus,
        dependency_type: depType,
        lag_days: pred.lag_days || 0,
        reason,
      });
    }
  }
  const canComplete = blockingForCompletion.length === 0;

  return {
    success: true,
    data: {
      task,
      project_name: project.project_name,
      project_number: project.project_number,
      project_status: project.status,
      assigned_user_name: assignedUserName,
      department_name: departmentName,
      predecessors,
      successors,
      is_overdue: isOverdue,
      delay_days: delayDays,
      schedule_variance_days: scheduleVarianceDays,
      can_start: canStart,
      can_complete: canComplete,
      blocking_predecessors: blockingPredecessors,
      blocking_for_completion: blockingForCompletion.map(bp => bp.task_name),
      allowed_transitions: getAllowedTransitions(task.status),
    },
  };
}



// ─── Update Activity Status ───────────────────────────────────────────────────

/**
 * Update an activity's status with full validation.
 * Enforces dependency constraints, validates transition rules, records actual dates,
 * records timeline events, recalculates project progress, and triggers schedule
 * recalculation when actual dates affect forecast.
 *
 * Dependency Enforcement Decision:
 *   - Starting (→ in_progress): FS predecessors must be complete, SS predecessors must be started
 *   - Completing (→ completed): FF predecessors must be complete, SF predecessors must be started, FS predecessors must be complete
 *   - Blocking/Skipping/Reopening: No dependency check (manual override by user)
 *
 * Actual Date Decision:
 *   - Start → sets actual_start if not already populated (never overwrites planned_start)
 *   - Complete → sets actual_finish if not already populated (never overwrites planned_finish)
 *   - Reopen (completed → in_progress) → clears actual_finish, keeps actual_start intact
 *   - Reset (→ not_started) → clears actual_start and actual_finish
 *
 * Schedule Recalculation Triggers:
 *   - Activity completed (affects successor forecasts via actual_finish)
 *   - Activity started (affects SS/SF successor forecasts via actual_start)
 *   - Activity reopened (previously complete, now reverts successor forecasts)
 */
export async function updateActivityStatus(
  db: D1Database,
  companyId: string,
  userId: string,
  input: UpdateStatusInput
): Promise<ServiceResult<ActivityTask> | DependencyBlockedError> {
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

  // ── DEPENDENCY ENFORCEMENT ──────────────────────────────────────────────────
  const depBlock = await enforceDependencyConstraints(db, companyId, input.task_id, input.new_status);
  if (depBlock !== null) {
    return depBlock;
  }

  // ── EVIDENCE VALIDATION GATE (Phase 9.2) ────────────────────────────────────
  // When transitioning to 'submitted', validate that all required evidence is satisfied.
  // Activities with NO evidence requirements pass automatically (backward compatible).
  if (input.new_status === 'submitted') {
    const { validateEvidenceCompletion } = await import('./activity-evidence-service');
    const evidenceResult = await validateEvidenceCompletion(db, companyId, input.task_id);
    if (!evidenceResult.is_complete) {
      return {
        success: false,
        error: `Cannot submit: ${evidenceResult.missing.length} required evidence item(s) missing`,
        code: 'EVIDENCE_INCOMPLETE',
        missing: evidenceResult.missing,
      } as any;
    }
  }

  const now = new Date().toISOString();
  const today = now.slice(0, 10);

  // ── ACTUAL DATE LOGIC ───────────────────────────────────────────────────────
  // Planned dates are NEVER modified by execution actions.
  let actualStart = task.actual_start;
  let actualFinish = task.actual_finish;
  let progressPercentage = task.progress_percentage;

  if (input.new_status === 'in_progress' && !task.actual_start) {
    // Starting activity: set actual_start if not already populated
    actualStart = today;
  }

  if (input.new_status === 'completed') {
    // Completing activity: set actual_finish, ensure progress=100
    actualFinish = today;
    progressPercentage = 100;
    if (!actualStart) {
      actualStart = today; // Set start if it wasn't set (edge case: direct not_started→completed is not allowed by transitions, but blocked→completed could skip)
    }
  }

  if (task.status === 'completed' && input.new_status === 'in_progress') {
    // REOPEN: Clear actual_finish, keep actual_start intact.
    // Rationale: The activity DID start on that date. Only the finish is reverted.
    actualFinish = null;
    // Reduce progress from 100% to 90% to indicate reopened state
    progressPercentage = task.progress_percentage < 100 ? task.progress_percentage : 90;
  }

  if (task.status === 'submitted' && input.new_status === 'in_progress') {
    // REJECTION/REWORK: Keep actual_start intact, keep progress as-is.
    // Rationale: The activity was submitted and rejected — work continues from where it was.
  }

  if (input.new_status === 'not_started') {
    // Full reset (from blocked→not_started or in_progress→not_started)
    actualStart = null;
    actualFinish = null;
    progressPercentage = 0;
  }

  // ── DATABASE UPDATE ─────────────────────────────────────────────────────────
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

  // ── TIMELINE EVENT ──────────────────────────────────────────────────────────
  // Resolve user display name for timeline
  const userRow = await db.prepare(
    `SELECT name FROM users WHERE id = ? AND company_id = ?`
  ).bind(userId, companyId).first<{ name: string }>();
  const userName = userRow?.name || userId;

  await recordTaskStatusEvent(db, companyId, task.project_id, input.task_id, userId, userName, {
    task_name: task.task_name,
    from_status: task.status,
    to_status: input.new_status,
  });

  // Record actual date timeline events where relevant
  if (input.new_status === 'in_progress' && !task.actual_start && actualStart) {
    await recordTimelineEvent(db, companyId, {
      project_id: task.project_id,
      task_id: input.task_id,
      event_type: 'task_dates_recorded',
      event_title: `${task.task_name}: Actual Start recorded`,
      event_description: `Actual Start: ${actualStart}`,
      event_data: { actual_start: actualStart, task_name: task.task_name },
      performed_by: userId,
      performed_by_name: userName,
    });
  }

  if (input.new_status === 'completed' && actualFinish) {
    await recordTimelineEvent(db, companyId, {
      project_id: task.project_id,
      task_id: input.task_id,
      event_type: 'task_dates_recorded',
      event_title: `${task.task_name}: Actual Finish recorded`,
      event_description: `Actual Finish: ${actualFinish}`,
      event_data: { actual_finish: actualFinish, task_name: task.task_name },
      performed_by: userId,
      performed_by_name: userName,
    });
  }

  // ── PROJECT PROGRESS RECALCULATION ──────────────────────────────────────────
  await recalculateProjectProgress(db, companyId, task.project_id);

  // ── SCHEDULE RECALCULATION (conditional) ────────────────────────────────────
  // Recalculate schedule only when execution changes affect forecast dates:
  //   - Activity completed: successor FS/FF dates may need to shift to actuals
  //   - Activity skipped: treated as satisfied for dependency purposes (Phase 10.8),
  //     so successor dates may shift forward (duration effectively becomes 0)
  //   - Activity reopened from completed: previously forecasted successors revert to planned
  //   - Activity restored from skipped: duration reverts from 0 to original,
  //     so successor dates must shift back to their scheduled positions
  const scheduleRecalcTriggers: TaskStatus[] = ['completed', 'skipped'];
  const wasCompleted = task.status === 'completed' && input.new_status !== 'completed';
  const wasSkipped = task.status === 'skipped' && input.new_status !== 'skipped';

  if (scheduleRecalcTriggers.includes(input.new_status) || wasCompleted || wasSkipped) {
    await recalculateProjectSchedule(db, companyId, task.project_id, userId);
  }

  // ── DEPENDENCY-READY NOTIFICATIONS (Phase 10.8) ─────────────────────────────
  // When an activity completes (or is skipped), evaluate successor eligibility
  // and notify assigned users whose activities are now ready to start.
  // Notification failure NEVER blocks the completion operation.
  // Phase 11.2: Use waitUntil() to run notifications in background without blocking
  // the response. This saves ~2-4 seconds of user-visible latency.
  if (input.new_status === 'completed' || input.new_status === 'skipped') {
    try {
      const { waitUntil } = await import('cloudflare:workers');
      const notificationPromise = (async () => {
        try {
          const { notifyEligibleSuccessors } = await import('./dependency-ready-notification-service');
          await notifyEligibleSuccessors(db, companyId, input.task_id, task.project_id);
        } catch (notifErr: any) {
          console.error(`[ActivityExecution] Dependency-ready notification failed: ${notifErr.message}`);
        }
      })();
      waitUntil(notificationPromise);
    } catch {
      // Fallback: if waitUntil is not available (test environment), fire-and-forget
      import('./dependency-ready-notification-service').then(
        ({ notifyEligibleSuccessors }) => notifyEligibleSuccessors(db, companyId, input.task_id, task.project_id)
      ).catch((e: any) => console.error(`[ActivityExecution] Dependency-ready notification failed: ${e.message}`));
    }
  }

  // ── MILESTONE READINESS INTEGRATION (Phase 11E) ─────────────────────────────
  // When activity state changes (completion, reopening, skipping, etc.),
  // evaluate readiness for milestones that depend on this activity.
  // Notification/audit failure NEVER blocks the status change.
  // Uses the same waitUntil pattern as dependency-ready notifications.
  try {
    const { waitUntil: waitUntilReadiness } = await import('cloudflare:workers');
    const readinessPromise = (async () => {
      try {
        const { evaluateReadinessAfterMutation } = await import('./milestone-readiness-integration-service');
        await evaluateReadinessAfterMutation(db, companyId, task.project_id, userId, userName);
      } catch (readinessErr: any) {
        console.error(`[ActivityExecution] Readiness integration failed: ${readinessErr.message}`);
      }
    })();
    waitUntilReadiness(readinessPromise);
  } catch {
    // Fallback: if waitUntil is not available (test environment), fire-and-forget
    import('./milestone-readiness-integration-service').then(
      ({ evaluateReadinessAfterMutation }) => evaluateReadinessAfterMutation(db, companyId, task.project_id, userId, userName)
    ).catch((e: any) => console.error(`[ActivityExecution] Readiness integration failed: ${e.message}`));
  }

  // ── RISK EVALUATION (Phase 12F) ─────────────────────────────────────────────
  // When activity state changes, evaluate project risk.
  // Risk evaluation failure NEVER blocks the status change.
  // Uses the same waitUntil pattern as dependency-ready notifications.
  try {
    const { waitUntil: waitUntilRisk } = await import('cloudflare:workers');
    const riskPromise = (async () => {
      try {
        const { triggerRiskEvaluationAfterMutation } = await import('./risk-platform-integration');
        await triggerRiskEvaluationAfterMutation(db, {
          company_id: companyId,
          project_id: task.project_id,
          task_id: input.task_id,
          triggered_by: userId,
          triggered_by_name: userName,
          trigger_reason: input.new_status === 'completed' ? 'task_completion'
            : (task.status === 'completed' && input.new_status !== 'completed') ? 'task_reopened'
            : 'task_status_change',
        });
      } catch (riskErr: any) {
        console.error(`[ActivityExecution] Risk evaluation failed: ${riskErr.message}`);
      }
    })();
    waitUntilRisk(riskPromise);
  } catch {
    // Fallback: if waitUntil is not available (test environment), fire-and-forget
    import('./risk-platform-integration').then(
      ({ triggerRiskEvaluationAfterMutation }) => triggerRiskEvaluationAfterMutation(db, {
        company_id: companyId,
        project_id: task.project_id,
        task_id: input.task_id,
        triggered_by: userId,
        triggered_by_name: userName,
        trigger_reason: input.new_status === 'completed' ? 'task_completion'
          : (task.status === 'completed' && input.new_status !== 'completed') ? 'task_reopened'
          : 'task_status_change',
      })
    ).catch((e: any) => console.error(`[ActivityExecution] Risk evaluation failed: ${e.message}`));
  }

  // ── AUTOMATIC APPROVAL REQUEST CREATION (Phase 9.3) ──────────────────────────
  // When an activity transitions to 'submitted' AND requires_approval = 1,
  // automatically create an approval request. This is the NORMAL template-driven
  // approval workflow — no manual "Request Approval" action is required.
  // The approval request MUST be created synchronously so the user sees the
  // approval state immediately. Failure is logged but does NOT revert the submission.
  // NOTE: createApprovalRequest internally dispatches approver notifications
  // (in-app + email) via waitUntil, so notification is non-blocking.
  if (input.new_status === 'submitted' && (task as any).requires_approval === 1) {
    try {
      const { createApprovalRequest } = await import('./activity-approval-service');
      const approvalResult = await createApprovalRequest(db, companyId, {
        project_id: task.project_id,
        task_id: input.task_id,
        requested_by: userId,
      });
      if (!approvalResult.success) {
        // Log but don't fail — the submission is already committed.
        // Common benign case: duplicate (already has a pending approval).
        console.error(`[ActivityExecution] Automatic approval creation returned error: ${approvalResult.error}`);
      }
    } catch (approvalErr: any) {
      console.error(`[ActivityExecution] Automatic approval creation failed: ${approvalErr.message}`);
    }
  }

  // Return updated task
  const updated = await db.prepare(
    `SELECT * FROM project_tasks WHERE id = ? AND company_id = ?`
  ).bind(input.task_id, companyId).first<ActivityTask>();

  return { success: true, data: updated! };
}

// ─── Update Activity Progress ─────────────────────────────────────────────────

/**
 * Update activity progress percentage.
 * Validates range (0-100), enforces dependency constraints, records timeline events.
 *
 * Progress Rules:
 *   - 0–100 integer validation
 *   - Progress > 0 on a not_started activity auto-starts it (with dependency check)
 *   - Progress = 100 does NOT auto-complete the activity (prefer explicit completion)
 *   - Progress < 100 on a completed activity reverts to in_progress
 *   - Cannot update progress on skipped/blocked tasks
 *   - Starting via progress sets Actual Start if not already populated
 */
export async function updateActivityProgress(
  db: D1Database,
  companyId: string,
  userId: string,
  input: UpdateProgressInput
): Promise<ServiceResult<ActivityTask> | DependencyBlockedError> {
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

  // Progress > 0 on not_started → auto-start (with dependency enforcement)
  if (input.progress_percentage > 0 && task.status === 'not_started') {
    // Enforce dependency constraints before implicit start
    const depBlock = await enforceDependencyConstraints(db, companyId, input.task_id, 'in_progress');
    if (depBlock !== null) {
      return depBlock;
    }
    newStatus = 'in_progress';
    if (!actualStart) actualStart = today;
  }

  // Progress = 100 does NOT auto-complete (prefer explicit completion action)
  // The activity stays in_progress at 100% until user explicitly marks Complete

  // Progress < 100 on completed → revert to in_progress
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

  // ── TIMELINE EVENT ──────────────────────────────────────────────────────────
  const userRow = await db.prepare(
    `SELECT name FROM users WHERE id = ? AND company_id = ?`
  ).bind(userId, companyId).first<{ name: string }>();
  const userName = userRow?.name || userId;

  await recordTimelineEvent(db, companyId, {
    project_id: task.project_id,
    task_id: input.task_id,
    event_type: 'task_progress_updated',
    event_title: `${task.task_name}: Progress updated to ${input.progress_percentage}%`,
    event_description: `Progress: ${task.progress_percentage}% → ${input.progress_percentage}%`,
    event_data: {
      task_name: task.task_name,
      from_progress: task.progress_percentage,
      to_progress: input.progress_percentage,
    },
    performed_by: userId,
    performed_by_name: userName,
  });

  // If status changed (implicit start or revert from completed), record that too
  if (newStatus !== task.status) {
    await recordTaskStatusEvent(db, companyId, task.project_id, input.task_id, userId, userName, {
      task_name: task.task_name,
      from_status: task.status,
      to_status: newStatus,
    });
  }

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
 *
 * Delegates ownership mutation to reassignActivity() from the ownership service
 * to ensure ALL ownership fields (assigned_user_id, assigned_department_id,
 * assigned_department, assignment_source, assignment_status) are updated atomically
 * and consistently.
 *
 * reassignActivity() also handles:
 *   - Assignment history recording
 *   - Notification dispatch (Phase 8.5)
 *   - Department name resolution
 *   - Audit logging
 *
 * This function adds:
 *   - Skipped activity guard
 *   - User validation (users table)
 *   - Same-user no-op detection (skip if no meaningful change)
 *   - Department-only change passthrough
 *
 * INVARIANT: After this function returns successfully, the ownership state in
 * project_tasks is fully consistent (all five fields agree).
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
  ).bind(input.task_id, companyId).first<ActivityTask & {
    assigned_department_id: string | null;
    assignment_source: string | null;
    assignment_status: string | null;
  }>();

  if (!task) {
    return { success: false, error: 'Activity not found' };
  }

  // Cannot assign completed/cancelled/skipped activities
  if (task.status === 'skipped') {
    return { success: false, error: 'Cannot assign skipped activities' };
  }

  // Validate assigned_user_id exists in company if provided (same as reassignActivity)
  if (input.assigned_user_id !== undefined && input.assigned_user_id !== null) {
    const userExists = await db.prepare(
      `SELECT id FROM users WHERE id = ? AND company_id = ?`
    ).bind(input.assigned_user_id, companyId).first();
    if (!userExists) {
      return { success: false, error: 'Assigned user not found in this workspace' };
    }
  }

  // Resolve the department_id for the delegation:
  // - If assigned_department_id provided explicitly, use it
  // - If only assigned_department (text) provided, look up the department_id
  // - Otherwise, keep current
  let newDepartmentId: string | null | undefined = undefined;
  if (input.assigned_department_id !== undefined) {
    newDepartmentId = input.assigned_department_id;
  } else if (input.assigned_department !== undefined) {
    if (input.assigned_department === null || input.assigned_department === '') {
      newDepartmentId = null;
    } else {
      // Resolve department_id from name within this company
      const dept = await db.prepare(
        `SELECT id FROM departments WHERE department_name = ? AND company_id = ?`
      ).bind(input.assigned_department, companyId).first<{ id: string }>();
      newDepartmentId = dept?.id ?? task.assigned_department_id;
    }
  }

  // Determine what's actually changing
  const currentUserId = task.assigned_user_id || null;
  const newUserId = input.assigned_user_id !== undefined ? (input.assigned_user_id || null) : currentUserId;
  const currentDeptId = task.assigned_department_id || null;
  const finalDeptId = newDepartmentId !== undefined ? (newDepartmentId || null) : currentDeptId;

  const userChanged = currentUserId !== newUserId;
  const deptChanged = currentDeptId !== finalDeptId;

  // No meaningful change → no-op, just return current state
  if (!userChanged && !deptChanged) {
    const updated = await db.prepare(
      `SELECT * FROM project_tasks WHERE id = ? AND company_id = ?`
    ).bind(input.task_id, companyId).first<ActivityTask>();
    return { success: true, data: updated! };
  }

  // ── DELEGATE to reassignActivity() for the actual ownership mutation ────
  // This ensures atomic update of all five ownership fields + history + notification.
  // reassignActivity() handles:
  //   - assigned_department_id, assigned_department, assigned_user_id
  //   - assignment_source = 'manual'
  //   - assignment_status = 'reassigned' | 'unassigned'
  //   - assignment_history recording
  //   - notification dispatch (Phase 8.5)
  const reassignResult = await reassignActivity(db, companyId, {
    task_id: input.task_id,
    new_department_id: newDepartmentId !== undefined ? finalDeptId : undefined,
    new_user_id: input.assigned_user_id !== undefined ? newUserId : undefined,
    reason: 'Updated via activity execution interface',
    performed_by: userId,
  });

  if (!reassignResult.success) {
    return { success: false, error: reassignResult.error };
  }

  // Return updated task state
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
      } else if (!['not_started', 'in_progress', 'submitted', 'completed', 'skipped', 'blocked'].includes(input.new_status)) {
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
      if (input.assigned_department === undefined && input.assigned_user_id === undefined && input.assigned_department_id === undefined) {
        errors.push({ code: 'no_assignment_fields', field: null, message: 'At least one of assigned_department, assigned_department_id, or assigned_user_id is required' });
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
       SUM(CASE WHEN status = 'submitted' THEN 1 ELSE 0 END) as submitted,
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
        submitted: result.submitted || 0,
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
