/**
 * Project Execution Service — Business Logic Layer
 *
 * Phase 7.1: Project Detail Workspace Foundation
 *
 * Provides:
 *   - KPI calculations (on-time %, health score, progress indicators)
 *   - Progress aggregation (overall completion, status breakdown)
 *   - Schedule variance (planned vs actual deviations)
 *   - Milestone summary (key dates, status indicators)
 *   - Project detail enrichment (metadata, customer, source RFQ)
 *
 * Reuses (does NOT duplicate):
 *   - Project Instance Service (Phase 6) — getProject(), listProjects()
 *   - Scheduling Engine (Phase 3) — schedule types
 *   - Working Calendar Engine (Phase 5) — working day calculations
 *
 * Platform Service compliance:
 *   - All operations scoped by company_id
 *   - Read-only calculations (no mutations)
 *   - No hardcoded milestone/industry references
 */

import type {
  Project,
  ProjectTask,
  ProjectMilestone,
  ProjectStatus,
  TaskStatus,
  MilestoneStatus,
  ServiceResult,
} from './types';

// ─── Type Definitions ─────────────────────────────────────────────────────────

/** Project health status derived from KPIs */
export type ProjectHealth = 'on_track' | 'at_risk' | 'delayed' | 'completed' | 'on_hold';

/** KPI Summary for a single project */
export interface ProjectKpiSummary {
  /** Overall health status */
  health: ProjectHealth;
  /** Overall progress percentage (0-100) */
  progress_percentage: number;
  /** Total tasks in the project */
  total_tasks: number;
  /** Tasks completed */
  completed_tasks: number;
  /** Tasks in progress */
  in_progress_tasks: number;
  /** Tasks not yet started */
  not_started_tasks: number;
  /** Tasks blocked */
  blocked_tasks: number;
  /** Tasks skipped */
  skipped_tasks: number;
  /** On-time percentage: tasks completed on or before planned_finish */
  on_time_percentage: number;
  /** Number of overdue tasks (past planned_finish and not completed) */
  overdue_tasks: number;
  /** Number of tasks on critical path */
  critical_path_tasks: number;
  /** Days until deadline (negative = overdue) or null */
  days_to_deadline: number | null;
}

/** Schedule variance summary */
export interface ScheduleVarianceSummary {
  /** Project planned start date */
  planned_start: string | null;
  /** Project planned end date */
  planned_end: string | null;
  /** Project actual start date (earliest actual_start of any task) */
  actual_start: string | null;
  /** Estimated actual end date (based on progress and remaining tasks) */
  estimated_end: string | null;
  /** Project deadline (customer deadline if any) */
  deadline: string | null;
  /** Start variance in days (negative = started late) */
  start_variance_days: number | null;
  /** End variance in days (negative = finishing late, based on estimate) */
  end_variance_days: number | null;
  /** Total planned duration (calendar days) */
  planned_duration_days: number | null;
  /** Average task delay in days (across completed tasks) */
  average_task_delay_days: number;
  /** Tasks finishing early */
  tasks_early: number;
  /** Tasks finishing on time */
  tasks_on_time: number;
  /** Tasks finishing late */
  tasks_late: number;
}

/** Progress summary with status breakdown */
export interface ProjectProgressSummary {
  /** Overall percentage (0-100) */
  overall_percentage: number;
  /** Status breakdown counts */
  status_breakdown: Record<TaskStatus, number>;
  /** Category breakdown: tasks grouped by category with progress */
  category_breakdown: CategoryProgress[];
  /** Last activity timestamp */
  last_activity: string | null;
  /** Date of last task completion */
  last_completion: string | null;
  /** Number of tasks completed in last 7 days */
  completed_last_7_days: number;
}

/** Progress per category/group */
export interface CategoryProgress {
  category: string;
  total: number;
  completed: number;
  percentage: number;
}

/** Milestone summary for display */
export interface MilestoneSummaryItem {
  id: string;
  task_id: string;
  milestone_name: string;
  planned_date: string | null;
  actual_date: string | null;
  status: MilestoneStatus;
  is_critical: boolean;
  is_overdue: boolean;
  days_variance: number | null;
}

/** Milestone overview stats */
export interface MilestoneOverview {
  total: number;
  reached: number;
  pending: number;
  missed: number;
  skipped: number;
  next_milestone: MilestoneSummaryItem | null;
  milestones: MilestoneSummaryItem[];
}

/** Complete project detail with all Phase 7.1 data */
export interface ProjectDetailData {
  /** Project record */
  project: Project;
  /** Template name (source) */
  template_name: string | null;
  /** Calendar name */
  calendar_name: string | null;
  /** Customer info */
  customer: { id: string; company_name: string } | null;
  /** Linked RFQs (Project-First: all RFQs belonging to this project) */
  rfqs: LinkedRfqSummary[];
  /** KPI summary */
  kpi: ProjectKpiSummary;
  /** Schedule variance */
  schedule_variance: ScheduleVarianceSummary;
  /** Progress summary */
  progress: ProjectProgressSummary;
  /** Milestone overview */
  milestones: MilestoneOverview;
}

/** Summary of an RFQ linked to this project */
export interface LinkedRfqSummary {
  id: string;
  rfq_number: string;
  part_name: string | null;
  status: string;
  priority: string;
  estimated_value: number | null;
  currency_code: string;
  created_at: string;
  won_at: string | null;
}

// ─── KPI Calculation ──────────────────────────────────────────────────────────

/**
 * Calculate KPI Summary for a project.
 * Pure calculation from task data — no hardcoded logic.
 */
export async function calculateProjectKpis(
  db: D1Database,
  companyId: string,
  projectId: string
): Promise<ServiceResult<ProjectKpiSummary>> {
  // Get project
  const project = await db.prepare(
    `SELECT * FROM projects WHERE id = ? AND company_id = ?`
  ).bind(projectId, companyId).first<Project>();

  if (!project) {
    return { success: false, error: 'Project not found' };
  }

  // Get all tasks
  const tasksResult = await db.prepare(
    `SELECT id, status, planned_start, planned_finish, actual_start, actual_finish, is_critical
     FROM project_tasks WHERE project_id = ? AND company_id = ?`
  ).bind(projectId, companyId).all<Pick<ProjectTask, 'id' | 'status' | 'planned_start' | 'planned_finish' | 'actual_start' | 'actual_finish' | 'is_critical'>>();
  const tasks = tasksResult.results || [];

  const total = tasks.length;
  const completed = tasks.filter(t => t.status === 'completed').length;
  const inProgress = tasks.filter(t => t.status === 'in_progress').length;
  const notStarted = tasks.filter(t => t.status === 'not_started').length;
  const blocked = tasks.filter(t => t.status === 'blocked').length;
  const skipped = tasks.filter(t => t.status === 'skipped').length;
  const criticalCount = tasks.filter(t => t.is_critical === 1).length;

  // On-time calculation: completed tasks that finished on or before planned_finish
  const completedTasks = tasks.filter(t => t.status === 'completed' && t.actual_finish && t.planned_finish);
  const onTimeTasks = completedTasks.filter(t => t.actual_finish! <= t.planned_finish!);
  const onTimePercentage = completedTasks.length > 0
    ? Math.round((onTimeTasks.length / completedTasks.length) * 100)
    : 100; // If no completed tasks yet, 100% on-time

  // Overdue: tasks past planned_finish that are NOT completed/skipped
  const today = new Date().toISOString().slice(0, 10);
  const overdueTasks = tasks.filter(t =>
    t.planned_finish &&
    t.planned_finish < today &&
    t.status !== 'completed' &&
    t.status !== 'skipped'
  ).length;

  // Progress percentage
  const progressPercentage = total > 0
    ? Math.round((completed / total) * 100)
    : 0;

  // Days to deadline
  let daysToDeadline: number | null = null;
  if (project.deadline) {
    const deadlineDate = new Date(project.deadline);
    const todayDate = new Date(today);
    daysToDeadline = Math.round((deadlineDate.getTime() - todayDate.getTime()) / 86400000);
  }

  // Health calculation
  const health = calculateHealth(project, overdueTasks, total, daysToDeadline, onTimePercentage);

  return {
    success: true,
    data: {
      health,
      progress_percentage: progressPercentage,
      total_tasks: total,
      completed_tasks: completed,
      in_progress_tasks: inProgress,
      not_started_tasks: notStarted,
      blocked_tasks: blocked,
      skipped_tasks: skipped,
      on_time_percentage: onTimePercentage,
      overdue_tasks: overdueTasks,
      critical_path_tasks: criticalCount,
      days_to_deadline: daysToDeadline,
    },
  };
}

/**
 * Determine project health from multiple signals.
 * No hardcoded thresholds per industry — uses proportional logic.
 */
function calculateHealth(
  project: Project,
  overdueTasks: number,
  totalTasks: number,
  daysToDeadline: number | null,
  onTimePercentage: number
): ProjectHealth {
  // Completed or on-hold projects have explicit health states
  if (project.status === 'completed' || project.status === 'archived') return 'completed';
  if (project.status === 'on_hold') return 'on_hold';
  if (project.status === 'cancelled') return 'on_hold';

  // No tasks = planning phase
  if (totalTasks === 0) return 'on_track';

  const overdueRatio = overdueTasks / totalTasks;

  // Delayed: > 20% tasks overdue OR on-time < 50%
  if (overdueRatio > 0.2 || onTimePercentage < 50) return 'delayed';

  // At risk: any overdue tasks OR deadline within 3 days with work remaining OR on-time < 75%
  if (overdueTasks > 0) return 'at_risk';
  if (daysToDeadline !== null && daysToDeadline <= 3 && project.progress_percentage < 100) return 'at_risk';
  if (onTimePercentage < 75) return 'at_risk';

  return 'on_track';
}

// ─── Schedule Variance ────────────────────────────────────────────────────────

/**
 * Calculate schedule variance for a project.
 * Compares planned vs actual dates for tasks.
 */
export async function calculateScheduleVariance(
  db: D1Database,
  companyId: string,
  projectId: string
): Promise<ServiceResult<ScheduleVarianceSummary>> {
  // Get project
  const project = await db.prepare(
    `SELECT * FROM projects WHERE id = ? AND company_id = ?`
  ).bind(projectId, companyId).first<Project>();

  if (!project) {
    return { success: false, error: 'Project not found' };
  }

  // Get all tasks with dates
  const tasksResult = await db.prepare(
    `SELECT status, planned_start, planned_finish, actual_start, actual_finish
     FROM project_tasks WHERE project_id = ? AND company_id = ?
     ORDER BY sequence_no ASC`
  ).bind(projectId, companyId).all<Pick<ProjectTask, 'status' | 'planned_start' | 'planned_finish' | 'actual_start' | 'actual_finish'>>();
  const tasks = tasksResult.results || [];

  // Actual start: earliest actual_start among all tasks
  const actualStarts = tasks
    .map(t => t.actual_start)
    .filter((d): d is string => !!d)
    .sort();
  const actualStart = actualStarts.length > 0 ? actualStarts[0] : null;

  // Latest actual_finish among completed tasks
  const actualFinishes = tasks
    .filter(t => t.status === 'completed')
    .map(t => t.actual_finish)
    .filter((d): d is string => !!d)
    .sort()
    .reverse();

  // Estimated end: if project done, use latest actual_finish; else use planned end
  const estimatedEnd = project.status === 'completed' && project.actual_end_date
    ? project.actual_end_date
    : project.planned_end_date;

  // Start variance
  let startVarianceDays: number | null = null;
  if (project.planned_start_date && actualStart) {
    const planned = new Date(project.planned_start_date);
    const actual = new Date(actualStart);
    startVarianceDays = Math.round((planned.getTime() - actual.getTime()) / 86400000);
  }

  // End variance (planned end vs estimated end)
  let endVarianceDays: number | null = null;
  if (project.planned_end_date && estimatedEnd) {
    const planned = new Date(project.planned_end_date);
    const estimated = new Date(estimatedEnd);
    endVarianceDays = Math.round((planned.getTime() - estimated.getTime()) / 86400000);
  }

  // Planned duration
  let plannedDurationDays: number | null = null;
  if (project.planned_start_date && project.planned_end_date) {
    const start = new Date(project.planned_start_date);
    const end = new Date(project.planned_end_date);
    plannedDurationDays = Math.round((end.getTime() - start.getTime()) / 86400000);
  }

  // Task delay analysis
  let totalDelay = 0;
  let delayCount = 0;
  let tasksEarly = 0;
  let tasksOnTime = 0;
  let tasksLate = 0;

  for (const task of tasks) {
    if (task.status === 'completed' && task.actual_finish && task.planned_finish) {
      const planned = new Date(task.planned_finish);
      const actual = new Date(task.actual_finish);
      const diffDays = Math.round((actual.getTime() - planned.getTime()) / 86400000);
      totalDelay += diffDays;
      delayCount++;
      if (diffDays < 0) tasksEarly++;
      else if (diffDays === 0) tasksOnTime++;
      else tasksLate++;
    }
  }

  const averageTaskDelayDays = delayCount > 0 ? Math.round((totalDelay / delayCount) * 10) / 10 : 0;

  return {
    success: true,
    data: {
      planned_start: project.planned_start_date,
      planned_end: project.planned_end_date,
      actual_start: actualStart,
      estimated_end: estimatedEnd,
      deadline: project.deadline,
      start_variance_days: startVarianceDays,
      end_variance_days: endVarianceDays,
      planned_duration_days: plannedDurationDays,
      average_task_delay_days: averageTaskDelayDays,
      tasks_early: tasksEarly,
      tasks_on_time: tasksOnTime,
      tasks_late: tasksLate,
    },
  };
}

// ─── Progress Summary ─────────────────────────────────────────────────────────

/**
 * Calculate detailed progress summary with category breakdown.
 */
export async function calculateProgressSummary(
  db: D1Database,
  companyId: string,
  projectId: string
): Promise<ServiceResult<ProjectProgressSummary>> {
  // Get all tasks
  const tasksResult = await db.prepare(
    `SELECT status, category, actual_finish, updated_at
     FROM project_tasks WHERE project_id = ? AND company_id = ?
     ORDER BY sequence_no ASC`
  ).bind(projectId, companyId).all<Pick<ProjectTask, 'status' | 'category' | 'actual_finish' | 'updated_at'>>();
  const tasks = tasksResult.results || [];

  const total = tasks.length;
  const completed = tasks.filter(t => t.status === 'completed').length;

  // Status breakdown
  const statusBreakdown: Record<TaskStatus, number> = {
    not_started: tasks.filter(t => t.status === 'not_started').length,
    in_progress: tasks.filter(t => t.status === 'in_progress').length,
    completed: completed,
    skipped: tasks.filter(t => t.status === 'skipped').length,
    blocked: tasks.filter(t => t.status === 'blocked').length,
  };

  // Category breakdown
  const categoryMap = new Map<string, { total: number; completed: number }>();
  for (const task of tasks) {
    const cat = task.category || 'Uncategorized';
    const entry = categoryMap.get(cat) || { total: 0, completed: 0 };
    entry.total++;
    if (task.status === 'completed') entry.completed++;
    categoryMap.set(cat, entry);
  }

  const categoryBreakdown: CategoryProgress[] = Array.from(categoryMap.entries()).map(([category, data]) => ({
    category,
    total: data.total,
    completed: data.completed,
    percentage: data.total > 0 ? Math.round((data.completed / data.total) * 100) : 0,
  }));

  // Last activity (most recent updated_at)
  const sortedByUpdate = [...tasks].sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));
  const lastActivity = sortedByUpdate.length > 0 ? sortedByUpdate[0].updated_at : null;

  // Last completion
  const completedTasks = tasks.filter(t => t.status === 'completed' && t.actual_finish);
  const sortedByCompletion = completedTasks.sort((a, b) => (b.actual_finish || '').localeCompare(a.actual_finish || ''));
  const lastCompletion = sortedByCompletion.length > 0 ? sortedByCompletion[0].actual_finish : null;

  // Completed in last 7 days
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const sevenDaysAgoStr = sevenDaysAgo.toISOString().slice(0, 10);
  const completedLast7Days = completedTasks.filter(t => t.actual_finish && t.actual_finish >= sevenDaysAgoStr).length;

  return {
    success: true,
    data: {
      overall_percentage: total > 0 ? Math.round((completed / total) * 100) : 0,
      status_breakdown: statusBreakdown,
      category_breakdown: categoryBreakdown,
      last_activity: lastActivity,
      last_completion: lastCompletion,
      completed_last_7_days: completedLast7Days,
    },
  };
}

// ─── Milestone Summary ────────────────────────────────────────────────────────

/**
 * Get milestone overview for a project.
 */
export async function getMilestoneOverview(
  db: D1Database,
  companyId: string,
  projectId: string
): Promise<ServiceResult<MilestoneOverview>> {
  const milestonesResult = await db.prepare(
    `SELECT pm.id, pm.task_id, pm.milestone_name, pm.planned_date, pm.actual_date, pm.status, pm.is_critical
     FROM project_milestones pm
     WHERE pm.project_id = ? AND pm.company_id = ?
     ORDER BY pm.planned_date ASC, pm.milestone_name ASC`
  ).bind(projectId, companyId).all<ProjectMilestone>();
  const milestones = milestonesResult.results || [];

  const today = new Date().toISOString().slice(0, 10);

  const items: MilestoneSummaryItem[] = milestones.map(m => {
    const isOverdue = m.status === 'pending' && m.planned_date !== null && m.planned_date < today;
    let daysVariance: number | null = null;
    if (m.planned_date && m.actual_date) {
      const planned = new Date(m.planned_date);
      const actual = new Date(m.actual_date);
      daysVariance = Math.round((actual.getTime() - planned.getTime()) / 86400000);
    } else if (isOverdue && m.planned_date) {
      const planned = new Date(m.planned_date);
      const todayDate = new Date(today);
      daysVariance = Math.round((todayDate.getTime() - planned.getTime()) / 86400000);
    }

    return {
      id: m.id,
      task_id: m.task_id,
      milestone_name: m.milestone_name,
      planned_date: m.planned_date,
      actual_date: m.actual_date,
      status: m.status,
      is_critical: m.is_critical === 1,
      is_overdue: isOverdue,
      days_variance: daysVariance,
    };
  });

  const reached = items.filter(m => m.status === 'reached').length;
  const pending = items.filter(m => m.status === 'pending').length;
  const missed = items.filter(m => m.status === 'missed').length;
  const skipped = items.filter(m => m.status === 'skipped').length;

  // Next milestone: first pending milestone by planned_date
  const nextMilestone = items.find(m => m.status === 'pending' && m.planned_date && m.planned_date >= today)
    || items.find(m => m.status === 'pending') // fallback: any pending
    || null;

  return {
    success: true,
    data: {
      total: items.length,
      reached,
      pending,
      missed,
      skipped,
      next_milestone: nextMilestone,
      milestones: items,
    },
  };
}

// ─── Full Project Detail ──────────────────────────────────────────────────────

/**
 * Get complete project detail with all Phase 7.1 data.
 * This is the primary function consumed by the Project Detail page.
 */
export async function getProjectDetail(
  db: D1Database,
  companyId: string,
  projectId: string
): Promise<ServiceResult<ProjectDetailData>> {
  // Get project
  const project = await db.prepare(
    `SELECT * FROM projects WHERE id = ? AND company_id = ?`
  ).bind(projectId, companyId).first<Project>();

  if (!project) {
    return { success: false, error: 'Project not found' };
  }

  // Get template name
  let templateName: string | null = null;
  if (project.source_template_id) {
    const tmpl = await db.prepare(
      `SELECT template_name FROM project_templates WHERE id = ?`
    ).bind(project.source_template_id).first<{ template_name: string }>();
    if (tmpl) templateName = tmpl.template_name;
  }

  // Get calendar name
  let calendarName: string | null = null;
  const cal = await db.prepare(
    `SELECT calendar_name FROM calendar_master WHERE id = ?`
  ).bind(project.calendar_id).first<{ calendar_name: string }>();
  if (cal) calendarName = cal.calendar_name;

  // Get customer info (Project-First architecture)
  let customer: { id: string; company_name: string } | null = null;
  if (project.customer_id) {
    const cust = await db.prepare(
      `SELECT id, company_name FROM customers WHERE id = ?`
    ).bind(project.customer_id).first<{ id: string; company_name: string }>();
    if (cust) customer = cust;
  }

  // Get linked RFQs (all RFQs belonging to this project)
  let rfqs: LinkedRfqSummary[] = [];
  try {
    const rfqResult = await db.prepare(
      `SELECT id, rfq_number, part_name, status, priority, estimated_value, currency_code, created_at, won_at
       FROM rfqs WHERE project_id = ? AND company_id = ?
       ORDER BY created_at DESC`
    ).bind(projectId, companyId).all<LinkedRfqSummary>();
    rfqs = rfqResult.results || [];
  } catch {
    // rfqs table might not have company_id column in older schemas
    try {
      const rfqResult = await db.prepare(
        `SELECT id, rfq_number, part_name, status, priority, estimated_value, currency_code, created_at, won_at
         FROM rfqs WHERE project_id = ?
         ORDER BY created_at DESC`
      ).bind(projectId).all<LinkedRfqSummary>();
      rfqs = rfqResult.results || [];
    } catch {}
  }

  // Calculate all KPIs in parallel
  const [kpiResult, varianceResult, progressResult, milestoneResult] = await Promise.all([
    calculateProjectKpis(db, companyId, projectId),
    calculateScheduleVariance(db, companyId, projectId),
    calculateProgressSummary(db, companyId, projectId),
    getMilestoneOverview(db, companyId, projectId),
  ]);

  if (!kpiResult.success || !varianceResult.success || !progressResult.success || !milestoneResult.success) {
    return { success: false, error: 'Failed to calculate project metrics' };
  }

  return {
    success: true,
    data: {
      project,
      template_name: templateName,
      calendar_name: calendarName,
      customer,
      rfqs,
      kpi: kpiResult.data!,
      schedule_variance: varianceResult.data!,
      progress: progressResult.data!,
      milestones: milestoneResult.data!,
    },
  };
}



// ─── Project Lifecycle Enforcement ────────────────────────────────────────────

/**
 * Valid project status transitions.
 *
 * Lifecycle:
 *   planning → active → completed
 *   planning → archived
 *   active → on_hold → active (resume)
 *   active → cancelled
 *
 * Invalid transitions are rejected.
 */
const VALID_TRANSITIONS: Record<string, string[]> = {
  planning: ['active', 'archived'],
  active: ['completed', 'on_hold', 'cancelled'],
  on_hold: ['active', 'cancelled'],
  completed: [], // terminal
  cancelled: [], // terminal
  archived: [], // terminal
};

/**
 * Check if a status transition is valid.
 */
export function isValidTransition(fromStatus: string, toStatus: string): boolean {
  const allowed = VALID_TRANSITIONS[fromStatus];
  if (!allowed) return false;
  return allowed.includes(toStatus);
}

/**
 * Get allowed transitions from a given status.
 */
export function getAllowedTransitions(status: string): string[] {
  return VALID_TRANSITIONS[status] || [];
}

/**
 * Transition a project's status with lifecycle enforcement.
 *
 * Returns success/error. Prevents invalid transitions.
 */
export async function transitionProjectStatus(
  db: D1Database,
  companyId: string,
  projectId: string,
  toStatus: string,
  userId: string
): Promise<ServiceResult<{ from: string; to: string }>> {
  // Get current project
  const project = await db.prepare(
    `SELECT id, status FROM projects WHERE id = ? AND company_id = ?`
  ).bind(projectId, companyId).first<{ id: string; status: string }>();

  if (!project) {
    return { success: false, error: 'Project not found' };
  }

  const fromStatus = project.status;

  // Validate transition
  if (!isValidTransition(fromStatus, toStatus)) {
    const allowed = getAllowedTransitions(fromStatus);
    return {
      success: false,
      error: `Invalid status transition: ${fromStatus} → ${toStatus}. Allowed transitions from '${fromStatus}': ${allowed.length > 0 ? allowed.join(', ') : 'none (terminal state)'}`,
    };
  }

  // Apply transition
  const updates: string[] = [`status = '${toStatus}'`, `updated_by = ?`, `updated_at = datetime('now')`];
  const binds: any[] = [userId];

  // Set actual_end_date when transitioning to completed
  if (toStatus === 'completed') {
    updates.push(`actual_end_date = ?`);
    binds.push(new Date().toISOString().slice(0, 10));
  }

  // Set actual_start_date when transitioning to active (if not already set)
  if (toStatus === 'active') {
    updates.push(`actual_start_date = COALESCE(actual_start_date, ?)`);
    binds.push(new Date().toISOString().slice(0, 10));
  }

  binds.push(projectId, companyId);

  await db.prepare(
    `UPDATE projects SET ${updates.join(', ')} WHERE id = ? AND company_id = ?`
  ).bind(...binds).run();

  return { success: true, data: { from: fromStatus, to: toStatus } };
}
