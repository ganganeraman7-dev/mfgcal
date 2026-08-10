/**
 * Project Scheduling Service — Runtime Scheduling Engine
 *
 * Phase 7.4: Timeline, Scheduling, Dependencies, Milestones, and Critical Path
 *
 * This service wraps the Phase 3 Scheduling Engine for project-level operations.
 * It is the single source of truth for all planned dates on runtime projects.
 *
 * Responsibilities:
 *   - Generate schedule when project execution starts
 *   - Recalculate schedule when dates/dependencies/calendar change
 *   - Persist calculated dates to project_tasks
 *   - Update project-level summary (planned_start, planned_end, critical path)
 *   - Maintain milestone dates as schedule outputs
 *   - Track schedule version for cache invalidation
 *
 * Reuses (does NOT duplicate):
 *   - Scheduling Engine (Phase 3) — generateSchedule(), forwardSchedule()
 *   - Dependency Engine (Phase 4) — graph construction, topological sort
 *   - Working Calendar Engine (Phase 5) — working day calculations
 *
 * Platform Service compliance:
 *   - All operations scoped by company_id
 *   - Deterministic results (same inputs → same outputs)
 *   - Batch database updates for performance
 *   - Supports projects with 1,000+ activities
 */

import type {
  ScheduleTaskInput,
  ScheduleDependencyInput,
  ScheduledTask,
  ScheduleResult,
  ServiceResult,
} from '../scheduling/types';

import type {
  ConstrainedScheduleTaskInput,
  ConstrainedCPMResult,
  ConstraintConflictUpdate,
  ConstraintType,
  ScheduleMode,
} from '../scheduling/constraint-types';

import { generateSchedule, calculateCriticalPath } from '../scheduling/scheduling-engine';
import {
  calculateConstrainedCriticalPath,
  requiresConstrainedEngine,
  getConstraintSnapDirection,
} from '../scheduling/scheduling-constraints-engine';

import {
  resolveWorkingWeek,
  resolveExceptions,
  getNextWorkingDayWithContext,
  getPreviousWorkingDayWithContext,
  addWorkingDaysWithContext,
  countWorkingDaysWithContext,
} from '../calendar/calendar-calculation-engine';
import type { WorkingWeekMap, ResolvedException } from '../calendar/types';

// ─── Types ────────────────────────────────────────────────────────────────────

/** Result of a project schedule generation/recalculation */
export interface ProjectScheduleResult {
  project_id: string;
  schedule_version: number;
  planned_start: string;
  planned_finish: string;
  total_working_days: number;
  total_calendar_days: number;
  total_tasks: number;
  critical_tasks: number;
  critical_path: string[];
  milestones_updated: number;
  tasks_updated: number;
}

/** Schedule summary for project dashboard display */
export interface ProjectScheduleSummary {
  planned_start: string | null;
  planned_finish: string | null;
  total_working_days: number;
  total_calendar_days: number;
  total_duration_label: string;
  critical_path_length: number;
  critical_activities_count: number;
  total_float_days: number;
  schedule_version: number;
  last_scheduled_at: string | null;
  schedule_health: 'healthy' | 'at_risk' | 'critical' | 'unscheduled';
}

/** Critical path information */
export interface CriticalPathInfo {
  tasks: CriticalPathTask[];
  total_duration: number;
  path_length: number;
}

/** A task on the critical path */
export interface CriticalPathTask {
  id: string;
  task_code: string;
  task_name: string;
  duration: number;
  planned_start: string | null;
  planned_finish: string | null;
  status: string;
  progress_percentage: number;
  sequence_no: number;
}

/** Options for triggering recalculation */
export interface RecalculateOptions {
  /** New start date (overrides current planned_start_date) */
  new_start_date?: string;
  /** Force recalculation even if nothing appears changed */
  force?: boolean;
  /** Task IDs to exclude from the batch date update (e.g., just manually edited) */
  exclude_task_ids?: string[];
}

// ─── Core Functions ───────────────────────────────────────────────────────────

/**
 * Generate or recalculate the full project schedule.
 * Reads tasks and dependencies from the database, invokes the scheduling engine,
 * and persists all calculated dates back to project_tasks and project_milestones.
 *
 * This is the primary entry point for all schedule calculations on a live project.
 *
 * @param db - D1 database connection
 * @param companyId - Company isolation
 * @param projectId - The project to schedule
 * @param userId - Who triggered the recalculation
 * @param options - Optional overrides (new start date, force flag)
 * @returns Schedule generation result with summary
 */
export async function recalculateProjectSchedule(
  db: D1Database,
  companyId: string,
  projectId: string,
  userId: string,
  options: RecalculateOptions = {},
): Promise<ServiceResult<ProjectScheduleResult>> {
  // 1. Load project metadata
  const project = await db.prepare(
    `SELECT id, calendar_id, planned_start_date, deadline, schedule_version, status
     FROM projects WHERE id = ? AND company_id = ?`
  ).bind(projectId, companyId).first<any>();

  if (!project) {
    return { success: false, error: 'Project not found.' };
  }

  const startDate = options.new_start_date || project.planned_start_date;
  if (!startDate) {
    return { success: false, error: 'No start date available. Cannot generate schedule.' };
  }

  const calendarId = project.calendar_id;
  if (!calendarId) {
    return { success: false, error: 'No calendar assigned to project. Cannot generate schedule.' };
  }

  // 2. Load all tasks from project
  // Phase 11.2 fix: Include status so skipped activities can be treated as duration=0.
  // A skipped predecessor is satisfied for dependency purposes (Phase 10.8) and its
  // effective scheduling duration becomes 0, allowing successors to shift forward.
  // Phase 11.3A: Include constraint columns in the same bulk query (no N+1).
  // Phase 11.3C-4: Include constraint_conflict_status for notification transition detection.
  const taskRows = await db.prepare(
    `SELECT id, task_name, estimated_duration_days, is_milestone, status,
            constraint_type, constraint_date, schedule_mode,
            planned_start, planned_finish,
            early_start_offset, early_finish_offset,
            constraint_conflict_status
     FROM project_tasks WHERE project_id = ? AND company_id = ?
     ORDER BY sequence_no ASC`
  ).bind(projectId, companyId).all<any>();

  if (!taskRows.results || taskRows.results.length === 0) {
    return { success: false, error: 'No tasks found in project. Cannot generate schedule.' };
  }

  const tasks: ScheduleTaskInput[] = taskRows.results.map((row: any) => ({
    id: row.id,
    name: row.task_name,
    duration: row.status === 'skipped' ? 0 : (row.estimated_duration_days || 0),
    is_milestone: row.is_milestone === 1,
  }));

  // Phase 11.3C-4: Capture previous conflict statuses BEFORE recalculation for transition detection.
  // This uses data already loaded in the bulk query — no additional DB call.
  const previousConflictStatuses = new Map<string, string>();
  for (const row of taskRows.results) {
    previousConflictStatuses.set(row.id, row.constraint_conflict_status || 'none');
  }

  // Phase 11.3A: Build constrained task inputs from the same bulk-loaded data
  const constrainedTasks: ConstrainedScheduleTaskInput[] = taskRows.results.map((row: any) => ({
    id: row.id,
    name: row.task_name,
    duration: row.status === 'skipped' ? 0 : (row.estimated_duration_days || 0),
    is_milestone: row.is_milestone === 1,
    constraint_type: (row.constraint_type || 'none') as ConstraintType,
    constraint_date_offset: undefined, // Resolved below using project calendar
    schedule_mode: (row.schedule_mode || 'auto') as ScheduleMode,
    manual_start_offset: row.schedule_mode === 'manual' ? (row.early_start_offset ?? 0) : undefined,
    manual_finish_offset: row.schedule_mode === 'manual' ? (row.early_finish_offset ?? 0) : undefined,
  }));

  // Determine if constrained engine is needed (Phase 11.3A)
  const useConstrainedEngine = requiresConstrainedEngine(constrainedTasks);

  // Phase 11.3A Hardening: Load calendar context ONCE for constraint date→offset conversion
  // and for converting constrained offsets to calendar dates when useConstrainedEngine=true.
  // This reuses the same calendar data that generateSchedule loads internally — no extra queries
  // beyond what's already needed (weekMap + exceptions are loaded once).
  let calendarWeekMap: WorkingWeekMap | null = null;
  let calendarExceptions: Map<string, ResolvedException> | null = null;

  if (useConstrainedEngine) {
    calendarWeekMap = await resolveWorkingWeek(db, calendarId);
    if (calendarWeekMap.size === 0) {
      return { success: false, error: 'Calendar has no working days configured.' };
    }

    // Estimate date range for exceptions (generous: 3x max possible offset + buffer)
    const maxDuration = taskRows.results.reduce((max: number, r: any) => {
      const d = r.status === 'skipped' ? 0 : (r.estimated_duration_days || 0);
      return d > max ? d : max;
    }, 0);
    const taskCount = taskRows.results.length;
    const estimatedMaxOffset = maxDuration * taskCount + 365; // generous upper bound
    const rangeEnd = new Date(startDate);
    rangeEnd.setDate(rangeEnd.getDate() + estimatedMaxOffset * 3);
    const rangeEndStr = rangeEnd.toISOString().slice(0, 10);
    calendarExceptions = await resolveExceptions(db, calendarId, startDate, rangeEndStr);

    // Phase 11.3A Hardening: Convert constraint_date → working-day offset for each constrained task
    // This is the CANONICAL location for date→offset conversion (not in API endpoints).
    // Recalculated on every recalculation so calendar changes are always respected.
    const effectiveStartResult = getNextWorkingDayWithContext(calendarWeekMap, calendarExceptions, startDate);
    const effectiveProjectStart = effectiveStartResult.success ? effectiveStartResult.data! : startDate;

    for (let i = 0; i < constrainedTasks.length; i++) {
      const ct = constrainedTasks[i];
      const row = taskRows.results[i];

      if (ct.constraint_type !== 'none' && row.constraint_date) {
        // Snap constraint_date to a valid working day based on constraint direction
        const snapDir = getConstraintSnapDirection(ct.constraint_type);
        let effectiveConstraintDate: string;

        if (snapDir === 'forward') {
          const snapResult = getNextWorkingDayWithContext(calendarWeekMap, calendarExceptions, row.constraint_date);
          effectiveConstraintDate = snapResult.success ? snapResult.data! : row.constraint_date;
        } else {
          const snapResult = getPreviousWorkingDayWithContext(calendarWeekMap, calendarExceptions, row.constraint_date);
          effectiveConstraintDate = snapResult.success ? snapResult.data! : row.constraint_date;
        }

        // Convert snapped date to working-day offset from project start
        if (effectiveConstraintDate >= effectiveProjectStart) {
          const countResult = countWorkingDaysWithContext(
            calendarWeekMap, calendarExceptions, effectiveProjectStart, effectiveConstraintDate
          );
          // countWorkingDays counts inclusive, so offset = count - 1 (0-based)
          ct.constraint_date_offset = countResult.success && countResult.data
            ? Math.max(0, countResult.data.working_days - 1)
            : 0;
        } else {
          // Constraint date is before project start — offset 0 (cannot go negative)
          ct.constraint_date_offset = 0;
        }
      }
    }
  }

  // 3. Load all active dependencies
  const depRows = await db.prepare(
    `SELECT id, predecessor_task_id, successor_task_id, dependency_type, lag_days
     FROM project_task_dependencies
     WHERE project_id = ? AND company_id = ? AND is_active = 1`
  ).bind(projectId, companyId).all<any>();

  const dependencies: ScheduleDependencyInput[] = (depRows.results || []).map((row: any) => ({
    id: row.id,
    predecessor_id: row.predecessor_task_id,
    successor_id: row.successor_task_id,
    type: row.dependency_type,
    lag_days: row.lag_days || 0,
  }));

  // 4. Invoke scheduling engine
  // Phase 11.3A Hardening: The constrained engine is the canonical mathematical source
  // when constraints or manual mode are present. Its offsets are used for date persistence.
  // generateSchedule (Phase 11.1) still provides calendar date conversion infrastructure.
  let constraintConflictUpdates: ConstraintConflictUpdate[] = [];
  let constrainedResult: ConstrainedCPMResult | null = null;

  // Pre-build exclude set for manual tasks (they must not have dates overwritten)
  const manualTaskIds = new Set<string>();
  if (useConstrainedEngine) {
    for (const row of taskRows.results) {
      if (row.schedule_mode === 'manual') {
        manualTaskIds.add(row.id);
      }
    }
  }

  if (useConstrainedEngine) {
    // Run constrained CPM — this is the canonical schedule for offset computation
    constrainedResult = calculateConstrainedCriticalPath(constrainedTasks, dependencies);

    if (constrainedResult.success) {
      // Build conflict update list for persistence using a Map for O(1) lookup
      const conflictMap = new Map<string, { calculated_date_offset: number; violation_days: number }>();
      for (const c of constrainedResult.conflicts) {
        conflictMap.set(c.task_id, { calculated_date_offset: c.calculated_date_offset, violation_days: c.violation_days });
      }

      constraintConflictUpdates = constrainedResult.tasks.map(t => {
        const conflict = conflictMap.get(t.id);
        return {
          task_id: t.id,
          constraint_conflict_status: t.constraint_conflict_status,
          constraint_conflict_details: t.constraint_conflict_status !== 'none'
            ? JSON.stringify({
                constraint_date_offset: t.constraint_date_offset ?? 0,
                calculated_date_offset: conflict?.calculated_date_offset ?? 0,
                violation_days: conflict?.violation_days ?? 0,
                description: buildConflictDescription(t.constraint_type, t.constraint_conflict_status,
                  conflict?.violation_days ?? 0),
                evaluated_at: new Date().toISOString(),
              })
            : null,
        };
      });
    }
  }

  // Phase 11.3A Hardening: Always run generateSchedule for calendar date infrastructure.
  // When useConstrainedEngine=true, we then OVERRIDE the offsets for affected tasks
  // using the constrained engine's results before persisting.
  const scheduleResult = await generateSchedule(db, {
    template_id: projectId,
    company_id: companyId,
    calendar_id: calendarId,
    tasks,
    dependencies,
    start_date: startDate,
    deadline: project.deadline || undefined,
  });

  if (!scheduleResult.success || !scheduleResult.data) {
    return { success: false, error: scheduleResult.error || 'Schedule generation failed.' };
  }

  let schedule = scheduleResult.data;

  // Phase 11.3A Hardening: When constrained engine is active, override scheduled task data
  // with constraint-aware offsets and re-derive calendar dates. This ensures successors of
  // manual/constrained tasks get correct dates derived from the constrained schedule.
  if (useConstrainedEngine && constrainedResult && constrainedResult.success && calendarWeekMap && calendarExceptions) {
    // Build a lookup of constrained offsets by task ID
    const constrainedOffsetMap = new Map<string, {
      es: number; ef: number; ls: number; lf: number;
      tf: number; ff: number; is_critical: boolean;
    }>();
    for (const ct of constrainedResult.tasks) {
      constrainedOffsetMap.set(ct.id, {
        es: ct.early_start,
        ef: ct.early_finish,
        ls: ct.late_start,
        lf: ct.late_finish,
        tf: ct.total_float,
        ff: ct.free_float,
        is_critical: ct.is_critical,
      });
    }

    // Determine effective project start (snapped to working day) for date conversion
    const effStartResult = getNextWorkingDayWithContext(calendarWeekMap, calendarExceptions, startDate);
    const effectiveStart = effStartResult.success ? effStartResult.data! : startDate;

    // Date cache for offset→date conversion (avoid redundant calendar calculations)
    const dateCache = new Map<number, string>();
    dateCache.set(0, effectiveStart);

    // Override scheduled tasks with constrained engine offsets + convert to calendar dates
    const overriddenTasks: ScheduledTask[] = [];
    for (const st of schedule.tasks) {
      const co = constrainedOffsetMap.get(st.id);
      if (!co) {
        // Task not in constrained result (shouldn't happen) — keep original
        overriddenTasks.push(st);
        continue;
      }

      // Check if offsets differ from Phase 11.1 result (optimization: skip if identical)
      if (co.es === st.early_start_offset && co.ef === st.early_finish_offset &&
          co.ls === st.late_start_offset && co.lf === st.late_finish_offset) {
        // Offsets are identical — Phase 11.1 and constrained engine agree.
        // Use Phase 11.1 dates directly (already computed with calendar), but update float/critical
        overriddenTasks.push({
          ...st,
          total_float: co.tf,
          free_float: co.ff,
          is_critical: co.is_critical,
        });
        continue;
      }

      // Offsets differ — must re-derive calendar dates from constrained offsets
      const esDate = resolveOffsetToDate(calendarWeekMap, calendarExceptions, effectiveStart, co.es, dateCache);
      if (!esDate) { overriddenTasks.push(st); continue; }

      let efDate: string;
      const taskInput = constrainedTasks.find(t => t.id === st.id);
      const duration = taskInput?.duration ?? st.duration;
      const isMilestone = taskInput?.is_milestone ?? st.is_milestone;

      if (isMilestone || duration === 0) {
        efDate = esDate;
      } else {
        const efResult = addWorkingDaysWithContext(calendarWeekMap, calendarExceptions, esDate, duration);
        efDate = (efResult.success && efResult.data) ? efResult.data.end_date : esDate;
      }

      const lsDate = resolveOffsetToDate(calendarWeekMap, calendarExceptions, effectiveStart, co.ls, dateCache);
      let lfDate: string;
      if (isMilestone || duration === 0) {
        lfDate = lsDate || efDate;
      } else if (lsDate) {
        const lfResult = addWorkingDaysWithContext(calendarWeekMap, calendarExceptions, lsDate, duration);
        lfDate = (lfResult.success && lfResult.data) ? lfResult.data.end_date : (lsDate || efDate);
      } else {
        lfDate = efDate;
      }

      overriddenTasks.push({
        id: st.id,
        name: st.name,
        duration: duration,
        is_milestone: isMilestone,
        early_start: esDate,
        early_finish: efDate,
        late_start: lsDate || esDate,
        late_finish: lfDate,
        total_float: co.tf,
        free_float: co.ff,
        early_start_offset: co.es,
        early_finish_offset: co.ef,
        late_start_offset: co.ls,
        late_finish_offset: co.lf,
        is_critical: co.is_critical,
      });
    }

    // Replace schedule tasks with overridden versions
    schedule = {
      ...schedule,
      tasks: overriddenTasks,
      critical_path: constrainedResult.critical_path,
    };
  }

  // 5. Persist calculated dates to project_tasks (batch update)
  // Phase 11.2: Stale-result protection via optimistic concurrency.
  // Before writing, verify schedule_version hasn't been incremented by another calculation.
  // If it has, this calculation is stale and should be discarded — the newer calculation
  // already incorporated the latest data (D1 single-writer serialization ensures this).
  const currentVersionCheck = await db.prepare(
    `SELECT schedule_version FROM projects WHERE id = ? AND company_id = ?`
  ).bind(projectId, companyId).first<{ schedule_version: number }>();

  const expectedVersion = project.schedule_version || 0;
  if (currentVersionCheck && currentVersionCheck.schedule_version > expectedVersion) {
    // Another recalculation completed after ours started — our result is stale.
    // The newer calculation was based on more recent data, so its result is authoritative.
    return {
      success: true,
      data: {
        project_id: projectId,
        schedule_version: currentVersionCheck.schedule_version,
        planned_start: project.planned_start_date || '',
        planned_finish: project.planned_end_date || '',
        total_working_days: 0,
        total_calendar_days: 0,
        total_tasks: schedule.tasks.length,
        critical_tasks: 0,
        critical_path: [],
        milestones_updated: 0,
        tasks_updated: 0,
      },
    };
  }

  const newVersion = expectedVersion + 1;
  const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);

  const batchStatements: D1PreparedStatement[] = [];
  const excludeSet = new Set(options.exclude_task_ids || []);

  // Phase 11.3A: Manual tasks must NOT have dates overwritten by the engine
  for (const id of manualTaskIds) {
    excludeSet.add(id);
  }

  for (const scheduledTask of schedule.tasks) {
    // Skip tasks that were just manually edited — preserve user's dates
    if (excludeSet.has(scheduledTask.id)) continue;
    batchStatements.push(
      db.prepare(
        `UPDATE project_tasks SET
           planned_start = ?,
           planned_finish = ?,
           is_critical = ?,
           total_float = ?,
           free_float = ?,
           early_start_offset = ?,
           early_finish_offset = ?,
           late_start_offset = ?,
           late_finish_offset = ?,
           updated_by = ?,
           updated_at = ?
         WHERE id = ? AND project_id = ? AND company_id = ?`
      ).bind(
        scheduledTask.early_start,
        scheduledTask.early_finish,
        scheduledTask.is_critical ? 1 : 0,
        scheduledTask.total_float,
        scheduledTask.free_float,
        scheduledTask.early_start_offset,
        scheduledTask.early_finish_offset,
        scheduledTask.late_start_offset,
        scheduledTask.late_finish_offset,
        userId,
        nowStr,
        scheduledTask.id,
        projectId,
        companyId,
      )
    );
  }

  // Execute batch update (D1 supports up to 100 statements per batch)
  const BATCH_SIZE = 100;
  for (let i = 0; i < batchStatements.length; i += BATCH_SIZE) {
    const batch = batchStatements.slice(i, i + BATCH_SIZE);
    await db.batch(batch);
  }

  // Phase 11.3A: Persist constraint conflict status (batch update)
  if (constraintConflictUpdates.length > 0) {
    const conflictStatements: D1PreparedStatement[] = [];
    for (const update of constraintConflictUpdates) {
      conflictStatements.push(
        db.prepare(
          `UPDATE project_tasks SET
             constraint_conflict_status = ?,
             constraint_conflict_details = ?,
             updated_at = ?
           WHERE id = ? AND project_id = ? AND company_id = ?`
        ).bind(
          update.constraint_conflict_status,
          update.constraint_conflict_details,
          nowStr,
          update.task_id,
          projectId,
          companyId,
        )
      );
    }
    for (let i = 0; i < conflictStatements.length; i += BATCH_SIZE) {
      const batch = conflictStatements.slice(i, i + BATCH_SIZE);
      await db.batch(batch);
    }
  } else if (!useConstrainedEngine) {
    // Phase 11.3A Hardening (Fix 3): Clear stale conflict status when no constraints are active.
    // This handles the case where the last constraint was removed — requiresConstrainedEngine()
    // returns false so the constrained engine doesn't run, but individual tasks may retain
    // stale constraint_conflict_status from a previous run.
    await db.prepare(
      `UPDATE project_tasks SET
         constraint_conflict_status = 'none',
         constraint_conflict_details = NULL,
         updated_at = ?
       WHERE project_id = ? AND company_id = ? AND constraint_conflict_status != 'none'`
    ).bind(nowStr, projectId, companyId).run();
  }

  // Phase 11.3A: Update project-level constraint conflict count
  const conflictCount = constraintConflictUpdates.filter(
    u => u.constraint_conflict_status === 'conflict'
  ).length;
  await db.prepare(
    `UPDATE projects SET constraint_conflicts_count = ? WHERE id = ? AND company_id = ?`
  ).bind(conflictCount, projectId, companyId).run();

  // 6. Update project-level summary + milestones atomically (with version guard)
  // Phase 11.2: Combine project summary update and milestone updates into a single
  // db.batch() call. This ensures consumers never see task dates updated but milestone
  // dates stale, or vice versa. The version guard ensures stale results don't overwrite.
  const { project_start, project_finish } = getProjectDatesFromSchedule(schedule.tasks);

  // Build milestone update statements
  const milestoneStatements = await buildMilestoneUpdateStatements(db, companyId, projectId, schedule.tasks, nowStr);

  // Combine project summary + milestones into one atomic batch
  const summaryAndMilestonesBatch: D1PreparedStatement[] = [
    db.prepare(
      `UPDATE projects SET
         planned_start_date = ?,
         planned_end_date = ?,
         schedule_version = ?,
         last_scheduled_at = ?,
         updated_by = ?,
         updated_at = ?
       WHERE id = ? AND company_id = ? AND schedule_version = ?`
    ).bind(
      project_start,
      project_finish,
      newVersion,
      nowStr,
      userId,
      nowStr,
      projectId,
      companyId,
      expectedVersion,
    ),
    ...milestoneStatements,
  ];

  // Execute as single batch (project + milestones atomically)
  if (summaryAndMilestonesBatch.length <= BATCH_SIZE) {
    await db.batch(summaryAndMilestonesBatch);
  } else {
    // Very unlikely (>99 milestones), but handle gracefully
    await db.batch(summaryAndMilestonesBatch.slice(0, BATCH_SIZE));
    for (let i = BATCH_SIZE; i < summaryAndMilestonesBatch.length; i += BATCH_SIZE) {
      await db.batch(summaryAndMilestonesBatch.slice(i, i + BATCH_SIZE));
    }
  }

  const milestonesUpdated = milestoneStatements.length;

  // ── Phase 11.3C-4: Constraint Conflict Notifications (non-blocking) ─────────
  // Fire notifications for NEW constraint conflicts detected during this recalculation.
  // Uses waitUntil() to avoid blocking the scheduling API response.
  // Notification failure NEVER blocks or rolls back the schedule recalculation.
  if (constraintConflictUpdates.length > 0) {
    try {
      const { waitUntil } = await import('cloudflare:workers');
      const notificationPromise = (async () => {
        try {
          const { processConstraintConflictNotifications } = await import('./constraint-conflict-notification-service');
          await processConstraintConflictNotifications(db, {
            company_id: companyId,
            project_id: projectId,
            conflict_updates: constraintConflictUpdates,
            previous_conflict_statuses: previousConflictStatuses,
          });
        } catch (notifErr: any) {
          console.error(`[ProjectScheduling] Constraint conflict notification failed: ${notifErr.message}`);
        }
      })();
      waitUntil(notificationPromise);
    } catch {
      // Fallback: if waitUntil is not available (test environment), fire-and-forget
      import('./constraint-conflict-notification-service').then(
        ({ processConstraintConflictNotifications }) =>
          processConstraintConflictNotifications(db, {
            company_id: companyId,
            project_id: projectId,
            conflict_updates: constraintConflictUpdates,
            previous_conflict_statuses: previousConflictStatuses,
          })
      ).catch((e: any) => console.error(`[ProjectScheduling] Constraint conflict notification failed: ${e.message}`));
    }
  }

  // 8. Return result
  return {
    success: true,
    data: {
      project_id: projectId,
      schedule_version: newVersion,
      planned_start: project_start,
      planned_finish: project_finish,
      total_working_days: schedule.summary.total_working_days,
      total_calendar_days: schedule.summary.total_calendar_days,
      total_tasks: schedule.tasks.length,
      critical_tasks: schedule.critical_path.length,
      critical_path: schedule.critical_path,
      milestones_updated: milestonesUpdated,
      tasks_updated: schedule.tasks.length,
    },
  };
}

/**
 * Get schedule summary for a project (for dashboard/overview display).
 *
 * @param db - D1 database connection
 * @param companyId - Company isolation
 * @param projectId - The project
 * @returns Schedule summary data
 */
export async function getProjectScheduleSummary(
  db: D1Database,
  companyId: string,
  projectId: string,
): Promise<ServiceResult<ProjectScheduleSummary>> {
  const project = await db.prepare(
    `SELECT planned_start_date, planned_end_date, schedule_version, last_scheduled_at, status, deadline
     FROM projects WHERE id = ? AND company_id = ?`
  ).bind(projectId, companyId).first<any>();

  if (!project) {
    return { success: false, error: 'Project not found.' };
  }

  // Count critical activities
  const criticalCount = await db.prepare(
    `SELECT COUNT(*) as cnt FROM project_tasks
     WHERE project_id = ? AND company_id = ? AND is_critical = 1`
  ).bind(projectId, companyId).first<any>();

  // Get total float (max float across all tasks)
  const floatInfo = await db.prepare(
    `SELECT MAX(total_float) as max_float, COUNT(*) as total_tasks FROM project_tasks
     WHERE project_id = ? AND company_id = ?`
  ).bind(projectId, companyId).first<any>();

  // Calculate working/calendar days from dates
  let totalWorkingDays = 0;
  let totalCalendarDays = 0;
  if (project.planned_start_date && project.planned_end_date) {
    const start = new Date(project.planned_start_date);
    const end = new Date(project.planned_end_date);
    totalCalendarDays = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
    // Approximate working days (for display; actual is calculated during scheduling)
    totalWorkingDays = Math.round(totalCalendarDays * 5 / 7);
  }

  const criticalActivities = criticalCount?.cnt || 0;
  const totalTasks = floatInfo?.total_tasks || 0;

  // Determine schedule health — Phase 11.2: deadline-based deterministic rules
  // Rule precedence:
  //   1. No schedule generated (version 0) → 'unscheduled'
  //   2. No deadline set → always 'healthy' (no constraint to violate)
  //   3. Calculated finish > deadline by more than 20% of project duration → 'critical'
  //   4. Calculated finish > deadline → 'at_risk'
  //   5. Calculated finish <= deadline → 'healthy'
  let scheduleHealth: 'healthy' | 'at_risk' | 'critical' | 'unscheduled' = 'unscheduled';
  if (project.schedule_version > 0 && (totalTasks > 0 || project.planned_end_date)) {
    const deadline = project.deadline || null;

    if (!deadline) {
      // No deadline → no constraint to violate → healthy
      scheduleHealth = 'healthy';
    } else if (project.planned_end_date) {
      const calculatedFinish = project.planned_end_date;
      if (calculatedFinish <= deadline) {
        // Finish on or before deadline → healthy
        scheduleHealth = 'healthy';
      } else {
        // Finish after deadline — determine severity
        // Critical: overrun exceeds 20% of total project calendar days (or at least 5 days)
        const finishDate = new Date(calculatedFinish);
        const deadlineDate = new Date(deadline);
        const overrunDays = Math.round((finishDate.getTime() - deadlineDate.getTime()) / 86400000);

        const criticalThreshold = Math.max(5, Math.round(totalCalendarDays * 0.2));
        if (overrunDays > criticalThreshold) {
          scheduleHealth = 'critical';
        } else {
          scheduleHealth = 'at_risk';
        }
      }
    } else {
      // Has tasks but no calculated finish date → treat as unscheduled
      scheduleHealth = 'unscheduled';
    }
  }

  // Duration label
  let durationLabel = '—';
  if (totalCalendarDays > 0) {
    if (totalCalendarDays >= 30) {
      const months = Math.round(totalCalendarDays / 30);
      durationLabel = `${months} month${months > 1 ? 's' : ''} (${totalCalendarDays} days)`;
    } else {
      durationLabel = `${totalCalendarDays} days`;
    }
  }

  return {
    success: true,
    data: {
      planned_start: project.planned_start_date,
      planned_finish: project.planned_end_date,
      total_working_days: totalWorkingDays,
      total_calendar_days: totalCalendarDays,
      total_duration_label: durationLabel,
      critical_path_length: criticalActivities,
      critical_activities_count: criticalActivities,
      total_float_days: floatInfo?.max_float || 0,
      schedule_version: project.schedule_version || 0,
      last_scheduled_at: project.last_scheduled_at,
      schedule_health: scheduleHealth,
    },
  };
}

/**
 * Get the critical path for a project — ordered list of critical activities.
 *
 * @param db - D1 database connection
 * @param companyId - Company isolation
 * @param projectId - The project
 * @returns Critical path task details
 */
export async function getProjectCriticalPath(
  db: D1Database,
  companyId: string,
  projectId: string,
): Promise<ServiceResult<CriticalPathInfo>> {
  const criticalTasks = await db.prepare(
    `SELECT id, task_code, task_name, estimated_duration_days, planned_start, planned_finish,
            status, progress_percentage, sequence_no
     FROM project_tasks
     WHERE project_id = ? AND company_id = ? AND is_critical = 1
     ORDER BY planned_start ASC, sequence_no ASC`
  ).bind(projectId, companyId).all<any>();

  const tasks: CriticalPathTask[] = (criticalTasks.results || []).map((row: any) => ({
    id: row.id,
    task_code: row.task_code,
    task_name: row.task_name,
    duration: row.estimated_duration_days,
    planned_start: row.planned_start,
    planned_finish: row.planned_finish,
    status: row.status,
    progress_percentage: row.progress_percentage || 0,
    sequence_no: row.sequence_no,
  }));

  const totalDuration = tasks.reduce((sum, t) => sum + t.duration, 0);

  return {
    success: true,
    data: {
      tasks,
      total_duration: totalDuration,
      path_length: tasks.length,
    },
  };
}

/**
 * Get all tasks with scheduling data for timeline display (Gantt chart).
 *
 * @param db - D1 database connection
 * @param companyId - Company isolation
 * @param projectId - The project
 * @returns All tasks with scheduling info for Gantt visualization
 */
export async function getProjectTimelineData(
  db: D1Database,
  companyId: string,
  projectId: string,
): Promise<ServiceResult<TimelineData>> {
  // Load project
  const project = await db.prepare(
    `SELECT id, project_name, planned_start_date, planned_end_date, status, schedule_version
     FROM projects WHERE id = ? AND company_id = ?`
  ).bind(projectId, companyId).first<any>();

  if (!project) {
    return { success: false, error: 'Project not found.' };
  }

  // Load all tasks with scheduling data
  const taskRows = await db.prepare(
    `SELECT id, task_code, task_name, estimated_duration_days, is_milestone,
            planned_start, planned_finish, actual_start, actual_finish,
            status, is_critical, total_float, free_float,
            progress_percentage, category, sequence_no,
            constraint_type, constraint_date, schedule_mode,
            constraint_conflict_status, constraint_conflict_details
     FROM project_tasks
     WHERE project_id = ? AND company_id = ?
     ORDER BY sort_order ASC, sequence_no ASC`
  ).bind(projectId, companyId).all<any>();

  // Load dependencies
  const depRows = await db.prepare(
    `SELECT id, predecessor_task_id, successor_task_id, dependency_type, lag_days
     FROM project_task_dependencies
     WHERE project_id = ? AND company_id = ? AND is_active = 1`
  ).bind(projectId, companyId).all<any>();

  // Load milestones
  const milestoneRows = await db.prepare(
    `SELECT id, task_id, milestone_name, planned_date, actual_date, status, is_critical
     FROM project_milestones
     WHERE project_id = ? AND company_id = ?
     ORDER BY planned_date ASC`
  ).bind(projectId, companyId).all<any>();

  const tasks: TimelineTask[] = (taskRows.results || []).map((row: any) => {
    let constraintConflictDetails: any | null = null;
    if (row.constraint_conflict_details) {
      try {
        constraintConflictDetails = JSON.parse(row.constraint_conflict_details);
      } catch {
        constraintConflictDetails = null;
      }
    }
    return {
      id: row.id,
      task_code: row.task_code,
      task_name: row.task_name,
      duration: row.estimated_duration_days,
      is_milestone: row.is_milestone === 1,
      planned_start: row.planned_start,
      planned_finish: row.planned_finish,
      actual_start: row.actual_start,
      actual_finish: row.actual_finish,
      status: row.status,
      is_critical: row.is_critical === 1,
      total_float: row.total_float,
      free_float: row.free_float,
      progress_percentage: row.progress_percentage || 0,
      category: row.category,
      sequence_no: row.sequence_no,
      constraint_type: row.constraint_type || 'none',
      constraint_date: row.constraint_date || null,
      schedule_mode: row.schedule_mode || 'auto',
      constraint_conflict_status: row.constraint_conflict_status || 'none',
      constraint_conflict_details: constraintConflictDetails,
    };
  });

  const dependencies: TimelineDependency[] = (depRows.results || []).map((row: any) => ({
    id: row.id,
    predecessor_id: row.predecessor_task_id,
    successor_id: row.successor_task_id,
    type: row.dependency_type,
    lag_days: row.lag_days,
  }));

  const milestones: TimelineMilestone[] = (milestoneRows.results || []).map((row: any) => ({
    id: row.id,
    task_id: row.task_id,
    name: row.milestone_name,
    planned_date: row.planned_date,
    actual_date: row.actual_date,
    status: row.status,
    is_critical: row.is_critical === 1,
  }));

  return {
    success: true,
    data: {
      project: {
        id: project.id,
        name: project.project_name,
        planned_start: project.planned_start_date,
        planned_finish: project.planned_end_date,
        status: project.status,
        schedule_version: project.schedule_version || 0,
      },
      tasks,
      dependencies,
      milestones,
      today: new Date().toISOString().slice(0, 10),
    },
  };
}

// ─── Timeline Data Types ──────────────────────────────────────────────────────

export interface TimelineData {
  project: {
    id: string;
    name: string;
    planned_start: string | null;
    planned_finish: string | null;
    status: string;
    schedule_version: number;
  };
  tasks: TimelineTask[];
  dependencies: TimelineDependency[];
  milestones: TimelineMilestone[];
  today: string;
}

export interface TimelineTask {
  id: string;
  task_code: string;
  task_name: string;
  duration: number;
  is_milestone: boolean;
  planned_start: string | null;
  planned_finish: string | null;
  actual_start: string | null;
  actual_finish: string | null;
  status: string;
  is_critical: boolean;
  total_float: number;
  free_float: number;
  progress_percentage: number;
  category: string | null;
  sequence_no: number;
  constraint_type: string;
  constraint_date: string | null;
  schedule_mode: string;
  constraint_conflict_status: string;
  constraint_conflict_details: any | null;
}

export interface TimelineDependency {
  id: string;
  predecessor_id: string;
  successor_id: string;
  type: string;
  lag_days: number;
}

export interface TimelineMilestone {
  id: string;
  task_id: string;
  name: string;
  planned_date: string | null;
  actual_date: string | null;
  status: string;
  is_critical: boolean;
}

// ─── Internal Helpers ─────────────────────────────────────────────────────────

/**
 * Extract project start and finish dates from scheduled tasks.
 */
function getProjectDatesFromSchedule(tasks: ScheduledTask[]): { project_start: string; project_finish: string } {
  if (tasks.length === 0) {
    return { project_start: '', project_finish: '' };
  }

  let projectStart = tasks[0].early_start;
  let projectFinish = tasks[0].early_finish;

  for (const task of tasks) {
    if (task.early_start < projectStart) projectStart = task.early_start;
    if (task.early_finish > projectFinish) projectFinish = task.early_finish;
  }

  return { project_start: projectStart, project_finish: projectFinish };
}

/**
 * Update project_milestones table from scheduled task results.
 * Milestones are schedule outputs — their dates move when predecessors move.
 */
async function updateMilestones(
  db: D1Database,
  companyId: string,
  projectId: string,
  scheduledTasks: ScheduledTask[],
): Promise<number> {
  // Get milestone tasks from scheduled results
  const milestoneTasks = scheduledTasks.filter(t => t.is_milestone);
  if (milestoneTasks.length === 0) return 0;

  // Get existing milestone records
  const existingMilestones = await db.prepare(
    `SELECT id, task_id, planned_date FROM project_milestones
     WHERE project_id = ? AND company_id = ?`
  ).bind(projectId, companyId).all<any>();

  const existingMap = new Map<string, any>();
  for (const m of (existingMilestones.results || [])) {
    existingMap.set(m.task_id, m);
  }

  const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
  let updated = 0;

  for (const mt of milestoneTasks) {
    const existing = existingMap.get(mt.id);
    if (existing) {
      // Update planned_date if changed
      if (existing.planned_date !== mt.early_start) {
        await db.prepare(
          `UPDATE project_milestones SET planned_date = ?, is_critical = ?, updated_at = ?
           WHERE id = ? AND company_id = ?`
        ).bind(mt.early_start, mt.is_critical ? 1 : 0, nowStr, existing.id, companyId).run();
        updated++;
      }
    }
    // If milestone record doesn't exist yet, it was already created during project instantiation
  }

  return updated;
}

/**
 * Build milestone update prepared statements (Phase 11.2).
 * Returns statements to be included in an atomic batch with the project summary.
 * Does NOT execute them — the caller batches them together with other statements.
 */
async function buildMilestoneUpdateStatements(
  db: D1Database,
  companyId: string,
  projectId: string,
  scheduledTasks: ScheduledTask[],
  nowStr: string,
): Promise<D1PreparedStatement[]> {
  const milestoneTasks = scheduledTasks.filter(t => t.is_milestone);
  if (milestoneTasks.length === 0) return [];

  // Get existing milestone records
  const existingMilestones = await db.prepare(
    `SELECT id, task_id, planned_date FROM project_milestones
     WHERE project_id = ? AND company_id = ?`
  ).bind(projectId, companyId).all<any>();

  const existingMap = new Map<string, any>();
  for (const m of (existingMilestones.results || [])) {
    existingMap.set(m.task_id, m);
  }

  const statements: D1PreparedStatement[] = [];

  for (const mt of milestoneTasks) {
    const existing = existingMap.get(mt.id);
    if (existing && existing.planned_date !== mt.early_start) {
      statements.push(
        db.prepare(
          `UPDATE project_milestones SET planned_date = ?, is_critical = ?, updated_at = ?
           WHERE id = ? AND company_id = ?`
        ).bind(mt.early_start, mt.is_critical ? 1 : 0, nowStr, existing.id, companyId)
      );
    }
  }

  return statements;
}


// ─── Phase 11.3A: Constraint Conflict Helpers ─────────────────────────────────

/**
 * Convert a working-day offset from project start into a calendar date.
 * Uses pre-loaded calendar context and a cache to avoid redundant computations.
 * This is the service-layer equivalent of scheduling-engine.ts's resolveOffsetDateCached.
 *
 * @param weekMap - Pre-loaded working week pattern
 * @param exceptions - Pre-loaded calendar exceptions
 * @param effectiveStart - Project start date (already snapped to working day)
 * @param offset - Working-day offset from project start (0 = first day)
 * @param cache - Mutable cache of already-resolved offsets
 * @returns Calendar date string (YYYY-MM-DD) or null on failure
 */
function resolveOffsetToDate(
  weekMap: WorkingWeekMap,
  exceptions: Map<string, ResolvedException>,
  effectiveStart: string,
  offset: number,
  cache: Map<number, string>,
): string | null {
  if (cache.has(offset)) {
    return cache.get(offset)!;
  }

  if (offset === 0) {
    cache.set(0, effectiveStart);
    return effectiveStart;
  }

  if (offset > 0) {
    const result = addWorkingDaysWithContext(weekMap, exceptions, effectiveStart, offset);
    if (!result.success || !result.data) return null;
    cache.set(offset, result.data.end_date);
    return result.data.end_date;
  } else {
    // Negative offset (FNLT can produce negative LS) — shouldn't normally happen
    // but handle gracefully to avoid crashes
    cache.set(offset, effectiveStart);
    return effectiveStart;
  }
}

/**
 * Build a human-readable conflict description for storage in constraint_conflict_details.
 */
function buildConflictDescription(
  constraintType: string,
  status: string,
  violationDays: number,
): string {
  if (status === 'none') return '';

  switch (constraintType) {
    case 'MSO':
      return `Must Start On constraint violated by ${violationDays} working day${violationDays !== 1 ? 's' : ''}. Dependencies require a later start.`;
    case 'MFO':
      return `Must Finish On constraint violated by ${violationDays} working day${violationDays !== 1 ? 's' : ''}. Dependencies force a later finish.`;
    case 'FNLT':
      return `Finish No Later Than constraint violated by ${violationDays} working day${violationDays !== 1 ? 's' : ''}. Schedule requires finishing after the constraint date.`;
    default:
      return `Constraint ${constraintType} has a ${status}: ${violationDays} working day violation.`;
  }
}
