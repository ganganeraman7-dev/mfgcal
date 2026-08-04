/**
 * Project Dashboard Service — Aggregation Layer
 *
 * Phase 7.5: Dashboard & Reporting
 *
 * Provides:
 *   - Unified project dashboard data (aggregates all Phase 7.x services)
 *   - Department metrics (per-department activity breakdown)
 *   - Attention items (overdue, blocked, unassigned, at-risk tasks)
 *   - Progress trend (historical completion trajectory)
 *   - Velocity metrics (execution speed and ETA)
 *
 * Reuses (does NOT duplicate):
 *   - Project Execution Service (Phase 7.1) — KPIs, schedule variance, progress, milestones
 *   - Activity Execution Service (Phase 7.2) — activity summary
 *   - Activity Ownership Service (Phase 7.3) — assignment summary
 *   - Project Timeline Service (Phase 7.4) — timeline events
 *
 * Platform Service compliance:
 *   - All operations scoped by company_id
 *   - Read-only aggregation (no mutations)
 *   - Performance-aware: aggregate SQL queries for new data
 *   - No hardcoded milestone/industry references
 */

import type { ServiceResult, TaskStatus } from './types';
import type {
  ProjectKpiSummary,
  ScheduleVarianceSummary,
  ProjectProgressSummary,
  MilestoneOverview,
} from './project-execution-service';
import {
  calculateProjectKpis,
  calculateScheduleVariance,
  calculateProgressSummary,
  getMilestoneOverview,
} from './project-execution-service';
import { getActivitiesSummary } from './activity-execution-service';
import type { ActivityPriority } from './activity-execution-service';

// ─── Type Definitions ─────────────────────────────────────────────────────────

/** Per-department activity breakdown */
export interface DepartmentMetric {
  department_id: string;
  department_name: string;
  total_activities: number;
  completed: number;
  in_progress: number;
  not_started: number;
  blocked: number;
  overdue: number;
  completion_percentage: number;
}

/** Attention type categories */
export type AttentionType = 'overdue' | 'blocked' | 'unassigned' | 'critical_at_risk';

/** Attention severity levels */
export type AttentionSeverity = 'high' | 'medium' | 'low';

/** An item requiring immediate attention */
export interface AttentionItem {
  id: string;
  task_id: string;
  task_name: string;
  task_code: string;
  attention_type: AttentionType;
  severity: AttentionSeverity;
  description: string;
  planned_finish: string | null;
  days_overdue: number | null;
  assigned_department: string | null;
}

/** A single data point in the progress trend */
export interface ProgressTrendPoint {
  /** Date in YYYY-MM-DD format */
  date: string;
  /** Cumulative completed tasks as of that date */
  completed_count: number;
  /** Total tasks in the project (constant) */
  total_tasks: number;
}

/** Execution velocity metrics */
export interface VelocityMetrics {
  /** Tasks completed in the last 7 days */
  completed_last_7_days: number;
  /** Tasks completed in the last 14 days */
  completed_last_14_days: number;
  /** Tasks completed in the last 30 days */
  completed_last_30_days: number;
  /** Average completions per week since first completion */
  average_per_week: number;
  /** Estimated weeks remaining at current velocity (null if no velocity) */
  estimated_weeks_remaining: number | null;
  /** Total tasks remaining (not completed/skipped) */
  tasks_remaining: number;
}

/** Activity summary from getActivitiesSummary */
export interface ActivitySummaryData {
  total: number;
  by_status: Record<TaskStatus, number>;
  by_priority: Record<ActivityPriority, number>;
  overdue: number;
  unassigned: number;
  critical: number;
}

/** Full project dashboard aggregation */
export interface ProjectDashboardData {
  kpi: ProjectKpiSummary;
  schedule_variance: ScheduleVarianceSummary;
  progress: ProjectProgressSummary;
  milestones: MilestoneOverview;
  activity_summary: ActivitySummaryData;
  department_metrics: DepartmentMetric[];
  attention_items: AttentionItem[];
  progress_trend: ProgressTrendPoint[];
  velocity: VelocityMetrics;
}

// ─── Main Dashboard Aggregation ───────────────────────────────────────────────

/**
 * Get the full project dashboard — aggregates data from all project services.
 *
 * Calls existing service functions for KPIs, variance, progress, milestones,
 * and activity summary. Adds new department metrics, attention items,
 * progress trend, and velocity calculations via efficient SQL queries.
 *
 * @param db - D1 database binding
 * @param companyId - Company scope
 * @param projectId - Target project
 * @returns Complete dashboard data or error
 */
export async function getProjectDashboard(
  db: D1Database,
  companyId: string,
  projectId: string
): Promise<ServiceResult<ProjectDashboardData>> {
  try {
    // Run all data fetches in parallel for performance
    const [
      kpiResult,
      varianceResult,
      progressResult,
      milestonesResult,
      activitySummaryResult,
      departmentMetricsResult,
      attentionItemsResult,
      progressTrendResult,
      velocityResult,
    ] = await Promise.all([
      calculateProjectKpis(db, companyId, projectId),
      calculateScheduleVariance(db, companyId, projectId),
      calculateProgressSummary(db, companyId, projectId),
      getMilestoneOverview(db, companyId, projectId),
      getActivitiesSummary(db, companyId, projectId),
      getDepartmentMetrics(db, companyId, projectId),
      getAttentionItems(db, companyId, projectId),
      getProgressTrend(db, companyId, projectId),
      getVelocityMetrics(db, companyId, projectId),
    ]);

    // If core data fails, return error
    if (!kpiResult.success || !kpiResult.data) {
      return { success: false, error: kpiResult.error || 'Failed to calculate KPIs' };
    }
    if (!varianceResult.success || !varianceResult.data) {
      return { success: false, error: varianceResult.error || 'Failed to calculate schedule variance' };
    }
    if (!progressResult.success || !progressResult.data) {
      return { success: false, error: progressResult.error || 'Failed to calculate progress' };
    }
    if (!milestonesResult.success || !milestonesResult.data) {
      return { success: false, error: milestonesResult.error || 'Failed to get milestone overview' };
    }
    if (!activitySummaryResult.success || !activitySummaryResult.data) {
      return { success: false, error: activitySummaryResult.error || 'Failed to get activity summary' };
    }
    if (!departmentMetricsResult.success || !departmentMetricsResult.data) {
      return { success: false, error: departmentMetricsResult.error || 'Failed to get department metrics' };
    }
    if (!attentionItemsResult.success || !attentionItemsResult.data) {
      return { success: false, error: attentionItemsResult.error || 'Failed to get attention items' };
    }
    if (!progressTrendResult.success || !progressTrendResult.data) {
      return { success: false, error: progressTrendResult.error || 'Failed to get progress trend' };
    }
    if (!velocityResult.success || !velocityResult.data) {
      return { success: false, error: velocityResult.error || 'Failed to get velocity metrics' };
    }

    return {
      success: true,
      data: {
        kpi: kpiResult.data,
        schedule_variance: varianceResult.data,
        progress: progressResult.data,
        milestones: milestonesResult.data,
        activity_summary: activitySummaryResult.data,
        department_metrics: departmentMetricsResult.data,
        attention_items: attentionItemsResult.data,
        progress_trend: progressTrendResult.data,
        velocity: velocityResult.data,
      },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error building dashboard';
    return { success: false, error: message };
  }
}

// ─── Department Metrics ───────────────────────────────────────────────────────

/**
 * Get per-department activity breakdown for a project.
 *
 * Uses a single aggregate SQL query grouped by assigned_department_id
 * to calculate status counts and completion percentage per department.
 *
 * @param db - D1 database binding
 * @param companyId - Company scope
 * @param projectId - Target project
 * @returns Array of department metrics
 */
export async function getDepartmentMetrics(
  db: D1Database,
  companyId: string,
  projectId: string
): Promise<ServiceResult<DepartmentMetric[]>> {
  try {
    const today = new Date().toISOString().slice(0, 10);

    interface DepartmentRow {
      department_id: string;
      department_name: string;
      total_activities: number;
      completed: number;
      in_progress: number;
      not_started: number;
      blocked: number;
      overdue: number;
    }

    const result = await db.prepare(`
      SELECT
        COALESCE(t.assigned_department_id, '__unassigned__') AS department_id,
        COALESCE(t.assigned_department, 'Unassigned') AS department_name,
        COUNT(*) AS total_activities,
        SUM(CASE WHEN t.status = 'completed' THEN 1 ELSE 0 END) AS completed,
        SUM(CASE WHEN t.status = 'in_progress' THEN 1 ELSE 0 END) AS in_progress,
        SUM(CASE WHEN t.status = 'not_started' THEN 1 ELSE 0 END) AS not_started,
        SUM(CASE WHEN t.status = 'blocked' THEN 1 ELSE 0 END) AS blocked,
        SUM(CASE WHEN t.planned_finish < ? AND t.status NOT IN ('completed','skipped') THEN 1 ELSE 0 END) AS overdue
      FROM project_tasks t
      WHERE t.project_id = ? AND t.company_id = ?
      GROUP BY t.assigned_department_id, t.assigned_department
      ORDER BY total_activities DESC
    `).bind(today, projectId, companyId).all<DepartmentRow>();

    const rows: DepartmentRow[] = result.results ?? [];
    const metrics: DepartmentMetric[] = rows.map(row => ({
      department_id: row.department_id,
      department_name: row.department_name,
      total_activities: row.total_activities || 0,
      completed: row.completed || 0,
      in_progress: row.in_progress || 0,
      not_started: row.not_started || 0,
      blocked: row.blocked || 0,
      overdue: row.overdue || 0,
      completion_percentage: row.total_activities > 0
        ? Math.round((row.completed / row.total_activities) * 100)
        : 0,
    }));

    return { success: true, data: metrics };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error fetching department metrics';
    return { success: false, error: message };
  }
}

// ─── Attention Items ──────────────────────────────────────────────────────────

/**
 * Get items needing immediate attention for a project.
 *
 * Identifies overdue tasks, blocked tasks, unassigned tasks, and
 * critical tasks at risk (due within 3 days). Results are ordered
 * by severity (high first), then by planned_finish ascending.
 *
 * @param db - D1 database binding
 * @param companyId - Company scope
 * @param projectId - Target project
 * @returns Array of attention items (max 20)
 */
export async function getAttentionItems(
  db: D1Database,
  companyId: string,
  projectId: string
): Promise<ServiceResult<AttentionItem[]>> {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const threeDaysFromNow = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);

    // Use a UNION ALL to gather all attention types in a single round-trip,
    // then sort and limit in the outer query.
    const query = `
      SELECT * FROM (
        -- Overdue tasks
        SELECT
          id,
          id AS task_id,
          task_name,
          task_code,
          'overdue' AS attention_type,
          'high' AS severity,
          'Task is overdue (past planned finish date)' AS description,
          planned_finish,
          CAST(julianday(?) - julianday(planned_finish) AS INTEGER) AS days_overdue,
          assigned_department,
          1 AS severity_order
        FROM project_tasks
        WHERE project_id = ? AND company_id = ?
          AND planned_finish < ?
          AND status NOT IN ('completed', 'skipped')

        UNION ALL

        -- Blocked tasks
        SELECT
          id,
          id AS task_id,
          task_name,
          task_code,
          'blocked' AS attention_type,
          'high' AS severity,
          'Task is blocked and cannot proceed' AS description,
          planned_finish,
          CASE WHEN planned_finish < ? THEN CAST(julianday(?) - julianday(planned_finish) AS INTEGER) ELSE NULL END AS days_overdue,
          assigned_department,
          1 AS severity_order
        FROM project_tasks
        WHERE project_id = ? AND company_id = ?
          AND status = 'blocked'

        UNION ALL

        -- Unassigned tasks
        SELECT
          id,
          id AS task_id,
          task_name,
          task_code,
          'unassigned' AS attention_type,
          'medium' AS severity,
          'Task has no department or user assigned' AS description,
          planned_finish,
          CASE WHEN planned_finish < ? THEN CAST(julianday(?) - julianday(planned_finish) AS INTEGER) ELSE NULL END AS days_overdue,
          assigned_department,
          2 AS severity_order
        FROM project_tasks
        WHERE project_id = ? AND company_id = ?
          AND assigned_department_id IS NULL
          AND assigned_user_id IS NULL
          AND status NOT IN ('completed', 'skipped')

        UNION ALL

        -- Critical tasks at risk (due within 3 days)
        SELECT
          id,
          id AS task_id,
          task_name,
          task_code,
          'critical_at_risk' AS attention_type,
          'high' AS severity,
          'Critical path task is at risk (due within 3 days)' AS description,
          planned_finish,
          NULL AS days_overdue,
          assigned_department,
          1 AS severity_order
        FROM project_tasks
        WHERE project_id = ? AND company_id = ?
          AND is_critical = 1
          AND status NOT IN ('completed', 'skipped')
          AND planned_finish IS NOT NULL
          AND planned_finish <= ?
          AND planned_finish >= ?
      )
      ORDER BY severity_order ASC, planned_finish ASC
      LIMIT 20
    `;

    const result = await db.prepare(query).bind(
      // overdue params
      today, projectId, companyId, today,
      // blocked params
      today, today, projectId, companyId,
      // unassigned params
      today, today, projectId, companyId,
      // critical_at_risk params
      projectId, companyId, threeDaysFromNow, today
    ).all<{
      id: string;
      task_id: string;
      task_name: string;
      task_code: string;
      attention_type: string;
      severity: string;
      description: string;
      planned_finish: string | null;
      days_overdue: number | null;
      assigned_department: string | null;
      severity_order: number;
    }>();

    // Deduplicate by task_id + attention_type (a task might match multiple categories)
    const seen = new Set<string>();
    const items: AttentionItem[] = [];

    for (const row of result.results || []) {
      const key = `${row.task_id}:${row.attention_type}`;
      if (seen.has(key)) continue;
      seen.add(key);

      items.push({
        id: row.id,
        task_id: row.task_id,
        task_name: row.task_name,
        task_code: row.task_code,
        attention_type: row.attention_type as AttentionType,
        severity: row.severity as AttentionSeverity,
        description: row.description,
        planned_finish: row.planned_finish,
        days_overdue: row.days_overdue,
        assigned_department: row.assigned_department,
      });
    }

    return { success: true, data: items.slice(0, 20) };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error fetching attention items';
    return { success: false, error: message };
  }
}

// ─── Progress Trend ───────────────────────────────────────────────────────────

/**
 * Get historical completion trend for a project.
 *
 * Queries task_completed events from the timeline, groups by date,
 * and builds a cumulative running total. The total_tasks value is the
 * current project total (constant in our model).
 *
 * @param db - D1 database binding
 * @param companyId - Company scope
 * @param projectId - Target project
 * @returns Array of progress trend data points
 */
export async function getProgressTrend(
  db: D1Database,
  companyId: string,
  projectId: string
): Promise<ServiceResult<ProgressTrendPoint[]>> {
  try {
    // Get current total tasks
    const totalResult = await db.prepare(
      `SELECT COUNT(*) AS total FROM project_tasks WHERE project_id = ? AND company_id = ?`
    ).bind(projectId, companyId).first<{ total: number }>();

    const totalTasks = totalResult?.total || 0;

    interface DailyCompletionRow {
      date: string;
      completed_that_day: number;
    }

    // Get daily completions from timeline events
    const dailyResult = await db.prepare(`
      SELECT
        DATE(performed_at) AS date,
        COUNT(*) AS completed_that_day
      FROM project_timeline_events
      WHERE project_id = ? AND company_id = ? AND event_type = 'task_completed'
      GROUP BY DATE(performed_at)
      ORDER BY date ASC
    `).bind(projectId, companyId).all<DailyCompletionRow>();

    // Build cumulative running total
    let cumulativeCount = 0;
    const dailyRows: DailyCompletionRow[] = dailyResult.results ?? [];
    const trend: ProgressTrendPoint[] = dailyRows.map(row => {
      cumulativeCount += row.completed_that_day;
      return {
        date: row.date,
        completed_count: cumulativeCount,
        total_tasks: totalTasks,
      };
    });

    return { success: true, data: trend };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error fetching progress trend';
    return { success: false, error: message };
  }
}

// ─── Velocity Metrics ─────────────────────────────────────────────────────────

/**
 * Get execution velocity metrics for a project.
 *
 * Calculates completion rates over 7, 14, and 30 day windows,
 * average weekly throughput since first completion, and estimated
 * weeks remaining at current velocity.
 *
 * @param db - D1 database binding
 * @param companyId - Company scope
 * @param projectId - Target project
 * @returns Velocity metrics or error
 */
export async function getVelocityMetrics(
  db: D1Database,
  companyId: string,
  projectId: string
): Promise<ServiceResult<VelocityMetrics>> {
  try {
    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    const sevenDaysAgo = new Date(now.getTime() - 7 * 86400000).toISOString().slice(0, 10);
    const fourteenDaysAgo = new Date(now.getTime() - 14 * 86400000).toISOString().slice(0, 10);
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 86400000).toISOString().slice(0, 10);

    // Get completion counts for different time windows + first completion date + total completions
    const velocityResult = await db.prepare(`
      SELECT
        COUNT(*) AS total_completed,
        MIN(DATE(performed_at)) AS first_completion_date,
        SUM(CASE WHEN DATE(performed_at) >= ? THEN 1 ELSE 0 END) AS last_7,
        SUM(CASE WHEN DATE(performed_at) >= ? THEN 1 ELSE 0 END) AS last_14,
        SUM(CASE WHEN DATE(performed_at) >= ? THEN 1 ELSE 0 END) AS last_30
      FROM project_timeline_events
      WHERE project_id = ? AND company_id = ? AND event_type = 'task_completed'
    `).bind(sevenDaysAgo, fourteenDaysAgo, thirtyDaysAgo, projectId, companyId).first<{
      total_completed: number;
      first_completion_date: string | null;
      last_7: number;
      last_14: number;
      last_30: number;
    }>();

    // Get total tasks and remaining tasks
    const taskCountResult = await db.prepare(`
      SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status NOT IN ('completed', 'skipped') THEN 1 ELSE 0 END) AS remaining
      FROM project_tasks
      WHERE project_id = ? AND company_id = ?
    `).bind(projectId, companyId).first<{
      total: number;
      remaining: number;
    }>();

    const totalCompleted = velocityResult?.total_completed || 0;
    const firstCompletionDate = velocityResult?.first_completion_date;
    const completedLast7 = velocityResult?.last_7 || 0;
    const completedLast14 = velocityResult?.last_14 || 0;
    const completedLast30 = velocityResult?.last_30 || 0;
    const tasksRemaining = taskCountResult?.remaining || 0;

    // Calculate average per week
    let averagePerWeek = 0;
    let estimatedWeeksRemaining: number | null = null;

    if (firstCompletionDate && totalCompleted > 0) {
      const firstDate = new Date(firstCompletionDate);
      const todayDate = new Date(today);
      const msElapsed = todayDate.getTime() - firstDate.getTime();
      const weeksElapsed = Math.max(msElapsed / (7 * 86400000), 1); // At least 1 week to avoid division issues

      averagePerWeek = Math.round((totalCompleted / weeksElapsed) * 100) / 100;

      if (averagePerWeek > 0 && tasksRemaining > 0) {
        estimatedWeeksRemaining = Math.round((tasksRemaining / averagePerWeek) * 100) / 100;
      } else if (tasksRemaining === 0) {
        estimatedWeeksRemaining = 0;
      }
    }

    return {
      success: true,
      data: {
        completed_last_7_days: completedLast7,
        completed_last_14_days: completedLast14,
        completed_last_30_days: completedLast30,
        average_per_week: averagePerWeek,
        estimated_weeks_remaining: estimatedWeeksRemaining,
        tasks_remaining: tasksRemaining,
      },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error fetching velocity metrics';
    return { success: false, error: message };
  }
}
