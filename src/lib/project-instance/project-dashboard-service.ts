/**
 * Project Analytics Service — Progress Trend & Velocity
 *
 * Provides:
 *   - Progress trend (historical completion trajectory)
 *   - Velocity metrics (execution speed and ETA)
 *
 * Used by:
 *   - Project Overview tab (server-rendered charts)
 *
 * Platform Service compliance:
 *   - All operations scoped by company_id
 *   - Read-only aggregation (no mutations)
 *   - Performance-aware: aggregate SQL queries
 */

import type { ServiceResult } from './types';

// ─── Type Definitions ─────────────────────────────────────────────────────────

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


// ─── Phase 11E: Milestone Readiness Dashboard Integration ─────────────────────
// Re-export from the integration service (single source of truth remains Phase 11B engine)
export { getMilestoneReadinessSummary } from './milestone-readiness-integration-service';
export type { ProjectReadinessSummary, MilestoneReadinessBrief } from './milestone-readiness-integration-service';
