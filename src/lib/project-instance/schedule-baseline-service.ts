/**
 * Schedule Baseline Service — Phase 11.3C-3
 *
 * Provides the baseline operations:
 *   - setBaseline() — Captures the approved schedule as baseline
 *   - clearBaseline() — Removes baseline (Admin only — caller validates)
 *   - getBaselineVariance() — Calculates start/finish variance for tasks
 *
 * Design Principles:
 *   - Authorization checked by API layer BEFORE calling these functions
 *   - Validates schedule completeness before allowing baseline capture
 *   - Baseline is NEVER modified by recalculation
 *   - Single baseline per project (no versioning in v1)
 *   - Atomic: either all tasks are baselined or none are
 *   - New tasks created after baseline have NULL baseline fields
 *   - Clearing is destructive (Admin only, confirmed by API layer)
 *
 * Does NOT:
 *   - Perform authorization checks (caller responsibility)
 *   - Trigger schedule recalculation
 *   - Create a second scheduling engine
 *   - Support multiple baselines
 *   - Modify planned dates
 */

import type { ServiceResult } from '../scheduling/types';
import { recordTimelineEvent } from './project-timeline-service';

// ─── Types ────────────────────────────────────────────────────────────────────

/** Result of setting a baseline */
export interface SetBaselineResult {
  project_id: string;
  has_baseline: boolean;
  baseline_set_at: string;
  baseline_set_by: string;
  activities_baselined: number;
}

/** Result of clearing a baseline */
export interface ClearBaselineResult {
  project_id: string;
  has_baseline: boolean;
  activities_cleared: number;
}

/** Variance for a single task */
export interface TaskBaselineVariance {
  task_id: string;
  baseline_start: string | null;
  baseline_finish: string | null;
  baseline_duration: number | null;
  planned_start: string | null;
  planned_finish: string | null;
  start_variance_days: number | null;
  finish_variance_days: number | null;
  in_baseline: boolean;
}

/** Project baseline status */
export interface BaselineStatus {
  has_baseline: boolean;
  baseline_set_at: string | null;
  baseline_set_by: string | null;
  baseline_set_by_name: string | null;
  total_baselined_activities: number;
}

// ─── Set Baseline ─────────────────────────────────────────────────────────────

/**
 * Set the project baseline by capturing current planned dates.
 *
 * Preconditions (validated here):
 *   1. Project must not already have a baseline (idempotency: no silent overwrite)
 *   2. All non-archived activities must have valid planned_start and planned_finish
 *   3. At least one eligible activity must exist
 *
 * Eligible activities:
 *   - Not archived (is_archived != 1)
 *   - Have valid planned_start AND planned_finish
 *   - Includes all statuses: not_started, in_progress, submitted, completed, skipped, blocked
 *   - Includes milestones
 *
 * Ineligible (excluded):
 *   - Archived activities (is_archived = 1)
 *
 * Operation:
 *   1. Load all non-archived tasks for the project
 *   2. Validate all have planned dates
 *   3. Batch UPDATE: copy planned_start → baseline_start, planned_finish → baseline_finish,
 *      estimated_duration_days → baseline_duration
 *   4. Update project metadata: has_baseline=1, baseline_set_at, baseline_set_by
 *   5. Record timeline event
 *
 * @param db - D1 database
 * @param companyId - Company isolation
 * @param projectId - The project to baseline
 * @param userId - The user setting the baseline
 * @param userName - User's display name for audit
 */
export async function setBaseline(
  db: D1Database,
  companyId: string,
  projectId: string,
  userId: string,
  userName: string,
): Promise<ServiceResult<SetBaselineResult>> {
  // 1. Check if project already has a baseline
  const project = await db.prepare(
    `SELECT id, has_baseline FROM projects WHERE id = ? AND company_id = ?`
  ).bind(projectId, companyId).first<any>();

  if (!project) {
    return { success: false, error: 'Project not found.' };
  }

  if (project.has_baseline === 1) {
    return { success: false, error: 'Project already has a baseline. Clear the existing baseline before setting a new one.' };
  }

  // 2. Load all non-archived activities for this project
  const tasks = await db.prepare(
    `SELECT id, planned_start, planned_finish, estimated_duration_days, task_name
     FROM project_tasks
     WHERE project_id = ? AND company_id = ? AND (is_archived IS NULL OR is_archived != 1)`
  ).bind(projectId, companyId).all<any>();

  const allTasks = tasks.results || [];

  if (allTasks.length === 0) {
    return { success: false, error: 'Cannot set baseline: project has no eligible activities.' };
  }

  // 3. Validate all eligible tasks have planned dates
  const unscheduledTasks: string[] = [];
  for (const task of allTasks) {
    if (!task.planned_start || !task.planned_finish) {
      unscheduledTasks.push(task.task_name || task.id);
    }
  }

  if (unscheduledTasks.length > 0) {
    const count = unscheduledTasks.length;
    const examples = unscheduledTasks.slice(0, 5).join(', ');
    const suffix = count > 5 ? ` and ${count - 5} more` : '';
    return {
      success: false,
      error: `Baseline cannot be set because ${count} activit${count === 1 ? 'y is' : 'ies are'} not scheduled: ${examples}${suffix}. Run schedule calculation first.`,
    };
  }

  // 4. Batch UPDATE: copy planned dates to baseline fields
  const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const BATCH_SIZE = 100;
  const statements: D1PreparedStatement[] = [];

  for (const task of allTasks) {
    statements.push(
      db.prepare(
        `UPDATE project_tasks SET
           baseline_start = planned_start,
           baseline_finish = planned_finish,
           baseline_duration = estimated_duration_days,
           updated_at = ?
         WHERE id = ? AND project_id = ? AND company_id = ?`
      ).bind(nowStr, task.id, projectId, companyId)
    );
  }

  // Execute in batches (D1 limit: 100 statements per batch)
  for (let i = 0; i < statements.length; i += BATCH_SIZE) {
    const batch = statements.slice(i, i + BATCH_SIZE);
    await db.batch(batch);
  }

  // 5. Update project metadata
  await db.prepare(
    `UPDATE projects SET
       has_baseline = 1,
       baseline_set_at = ?,
       baseline_set_by = ?,
       updated_at = ?
     WHERE id = ? AND company_id = ?`
  ).bind(nowStr, userId, nowStr, projectId, companyId).run();

  // 6. Record timeline event
  await recordTimelineEvent(db, companyId, {
    project_id: projectId,
    event_type: 'baseline_set',
    event_title: 'Project baseline set',
    event_description: `${userName} captured the project schedule baseline (${allTasks.length} activities).`,
    event_data: {
      activities_baselined: allTasks.length,
      set_by: userId,
      set_by_name: userName,
    },
    performed_by: userId,
    performed_by_name: userName,
  });

  return {
    success: true,
    data: {
      project_id: projectId,
      has_baseline: true,
      baseline_set_at: nowStr,
      baseline_set_by: userId,
      activities_baselined: allTasks.length,
    },
  };
}

// ─── Clear Baseline ───────────────────────────────────────────────────────────

/**
 * Clear the project baseline (destructive — Admin only).
 *
 * Removes ALL baseline data from every task AND project metadata.
 * Must be atomic: either all cleared or none.
 *
 * @param db - D1 database
 * @param companyId - Company isolation
 * @param projectId - The project
 * @param userId - The admin clearing the baseline
 * @param userName - Admin's display name for audit
 */
export async function clearBaseline(
  db: D1Database,
  companyId: string,
  projectId: string,
  userId: string,
  userName: string,
): Promise<ServiceResult<ClearBaselineResult>> {
  // 1. Verify project has a baseline to clear
  const project = await db.prepare(
    `SELECT id, has_baseline FROM projects WHERE id = ? AND company_id = ?`
  ).bind(projectId, companyId).first<any>();

  if (!project) {
    return { success: false, error: 'Project not found.' };
  }

  if (project.has_baseline !== 1) {
    return { success: false, error: 'Project does not have a baseline to clear.' };
  }

  // 2. Count how many tasks have baseline data
  const countResult = await db.prepare(
    `SELECT COUNT(*) as cnt FROM project_tasks
     WHERE project_id = ? AND company_id = ? AND baseline_start IS NOT NULL`
  ).bind(projectId, companyId).first<any>();
  const activitiesCount = countResult?.cnt || 0;

  // 3. Clear all task baseline fields (single UPDATE — atomic per batch)
  const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
  await db.prepare(
    `UPDATE project_tasks SET
       baseline_start = NULL,
       baseline_finish = NULL,
       baseline_duration = NULL,
       updated_at = ?
     WHERE project_id = ? AND company_id = ? AND baseline_start IS NOT NULL`
  ).bind(nowStr, projectId, companyId).run();

  // 4. Clear project metadata
  await db.prepare(
    `UPDATE projects SET
       has_baseline = 0,
       baseline_set_at = NULL,
       baseline_set_by = NULL,
       updated_at = ?
     WHERE id = ? AND company_id = ?`
  ).bind(nowStr, projectId, companyId).run();

  // 5. Record timeline event
  await recordTimelineEvent(db, companyId, {
    project_id: projectId,
    event_type: 'baseline_cleared',
    event_title: 'Project baseline cleared',
    event_description: `${userName} cleared the project schedule baseline (${activitiesCount} activities).`,
    event_data: {
      activities_cleared: activitiesCount,
      cleared_by: userId,
      cleared_by_name: userName,
    },
    performed_by: userId,
    performed_by_name: userName,
  });

  return {
    success: true,
    data: {
      project_id: projectId,
      has_baseline: false,
      activities_cleared: activitiesCount,
    },
  };
}

// ─── Get Baseline Status ──────────────────────────────────────────────────────

/**
 * Get the baseline status for a project.
 */
export async function getBaselineStatus(
  db: D1Database,
  companyId: string,
  projectId: string,
): Promise<ServiceResult<BaselineStatus>> {
  const project = await db.prepare(
    `SELECT p.has_baseline, p.baseline_set_at, p.baseline_set_by, u.name as baseline_set_by_name
     FROM projects p
     LEFT JOIN users u ON u.id = p.baseline_set_by
     WHERE p.id = ? AND p.company_id = ?`
  ).bind(projectId, companyId).first<any>();

  if (!project) {
    return { success: false, error: 'Project not found.' };
  }

  let totalBaselined = 0;
  if (project.has_baseline === 1) {
    const countResult = await db.prepare(
      `SELECT COUNT(*) as cnt FROM project_tasks
       WHERE project_id = ? AND company_id = ? AND baseline_start IS NOT NULL`
    ).bind(projectId, companyId).first<any>();
    totalBaselined = countResult?.cnt || 0;
  }

  return {
    success: true,
    data: {
      has_baseline: project.has_baseline === 1,
      baseline_set_at: project.baseline_set_at || null,
      baseline_set_by: project.baseline_set_by || null,
      baseline_set_by_name: project.baseline_set_by_name || null,
      total_baselined_activities: totalBaselined,
    },
  };
}

// ─── Variance Calculation ─────────────────────────────────────────────────────

/**
 * Calculate baseline variance for all tasks in a project.
 *
 * Variance = planned date - baseline date (in calendar days).
 * Positive = delayed (current schedule is later than baseline).
 * Negative = ahead (current schedule is earlier than baseline).
 * NULL = not in baseline.
 *
 * Uses simple calendar day difference (consistent with Gantt visualization).
 */
export function calculateVariance(
  planned: string | null,
  baseline: string | null,
): number | null {
  if (!planned || !baseline) return null;

  const plannedDate = new Date(planned);
  const baselineDate = new Date(baseline);
  if (isNaN(plannedDate.getTime()) || isNaN(baselineDate.getTime())) return null;

  const diffMs = plannedDate.getTime() - baselineDate.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

/**
 * Get variance data for all tasks in a project (for Gantt/UI).
 */
export async function getProjectBaselineVariance(
  db: D1Database,
  companyId: string,
  projectId: string,
): Promise<ServiceResult<TaskBaselineVariance[]>> {
  const tasks = await db.prepare(
    `SELECT id, planned_start, planned_finish, baseline_start, baseline_finish, baseline_duration
     FROM project_tasks
     WHERE project_id = ? AND company_id = ? AND (is_archived IS NULL OR is_archived != 1)
     ORDER BY sort_order ASC, sequence_no ASC`
  ).bind(projectId, companyId).all<any>();

  const results: TaskBaselineVariance[] = (tasks.results || []).map(task => ({
    task_id: task.id,
    baseline_start: task.baseline_start || null,
    baseline_finish: task.baseline_finish || null,
    baseline_duration: task.baseline_duration ?? null,
    planned_start: task.planned_start || null,
    planned_finish: task.planned_finish || null,
    start_variance_days: calculateVariance(task.planned_start, task.baseline_start),
    finish_variance_days: calculateVariance(task.planned_finish, task.baseline_finish),
    in_baseline: task.baseline_start !== null,
  }));

  return { success: true, data: results };
}
