/**
 * Project Scheduling & Timeline — REST API Endpoint
 *
 * Phase 7.4: Timeline, Scheduling, Dependencies, Milestones, and Critical Path
 * Phase 11.3B: Scheduling Constraints & Schedule Mode API
 * Phase 11.3C-3: Project Schedule Baseline API
 *
 * Unified endpoint for all scheduling operations:
 *
 * GET Endpoints:
 *   ?project_id=<id>&schedule_summary=true    — Schedule summary (for dashboard)
 *   ?project_id=<id>&critical_path=true       — Critical path activities
 *   ?project_id=<id>&timeline_data=true       — Full timeline/Gantt data
 *   ?project_id=<id>&timeline_events=true     — Timeline event history (paginated)
 *   ?project_id=<id>&dependencies=true        — List all dependencies
 *   ?task_id=<id>&task_dependencies=true      — Dependencies for a specific task
 *   ?task_id=<id>&activity_timeline=true      — Activity-level timeline events
 *   ?task_id=<id>&constraint=true             — Get task constraint state (Phase 11.3B)
 *   ?project_id=<id>&event_counts=true        — Event type counts
 *   ?project_id=<id>&baseline_status=true     — Baseline status (Phase 11.3C-3)
 *   ?project_id=<id>&baseline_variance=true   — Baseline variance per task (Phase 11.3C-3)
 *
 * POST Endpoints (action-based):
 *   { action: "recalculate", project_id, new_start_date? }
 *   { action: "update_start_date", project_id, planned_start_date }
 *   { action: "add_dependency", project_id, predecessor_task_id, successor_task_id, dependency_type, lag_days? }
 *   { action: "update_dependency", project_id, dependency_id, dependency_type?, lag_days? }
 *   { action: "remove_dependency", project_id, dependency_id }
 *   { action: "set_constraint", project_id, task_id, constraint_type, constraint_date }     (Phase 11.3B)
 *   { action: "remove_constraint", project_id, task_id }                                     (Phase 11.3B)
 *   { action: "set_schedule_mode", project_id, task_id, schedule_mode }                      (Phase 11.3B)
 *   { action: "set_baseline", project_id }                                                   (Phase 11.3C-3)
 *   { action: "clear_baseline", project_id }                                                 (Phase 11.3C-3)
 *
 * All operations scoped by company_id.
 * GET requires 'projects' view permission.
 * POST requires 'projects' edit permission (base check).
 * Constraint/mode mutations additionally require scheduling authority (Phase 11.3B).
 * Baseline set requires Admin/PE/PM; baseline clear requires Admin only (Phase 11.3C-3).
 */
import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import {
  recalculateProjectSchedule,
  getProjectScheduleSummary,
  getProjectCriticalPath,
  getProjectTimelineData,
} from '../../../lib/project-instance/project-scheduling-service';
import {
  addProjectDependency,
  updateProjectDependency,
  removeProjectDependency,
  listProjectDependencies,
  getTaskDependencies,
} from '../../../lib/project-instance/project-dependency-service';
import {
  listTimelineEvents,
  getActivityTimeline,
  getTimelineEventCounts,
  recordScheduleEvent,
  recordDependencyEvent,
} from '../../../lib/project-instance/project-timeline-service';
import type { ListTimelineOptions, TimelineEventType } from '../../../lib/project-instance/project-timeline-service';
import {
  setConstraint,
  removeConstraint,
  getConstraint,
  setScheduleMode,
} from '../../../lib/project-instance/scheduling-constraint-service';
import {
  authorizeScheduleModification,
} from '../../../lib/project-instance/scheduling-authorization';
import {
  setBaseline,
  clearBaseline,
  getBaselineStatus,
  getProjectBaselineVariance,
} from '../../../lib/project-instance/schedule-baseline-service';
import { isOwnerOrAdmin } from '../../../lib/rbac';

const json = (data: any, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

// ─── GET: Read operations ─────────────────────────────────────────────────────

export const GET: APIRoute = async ({ locals, url }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);

  const can = locals.can;
  if (!can('projects', 'view')) {
    return json({ error: 'Forbidden. Insufficient permissions.' }, 403);
  }

  const db = env.DB;
  const companyId = user.company_id;

  const projectId = url.searchParams.get('project_id');
  const taskId = url.searchParams.get('task_id');

  // ─── Task-level endpoints ────────────────────────────────────────────────

  if (taskId) {
    // Get project_id from task (for company verification)
    const task = await db.prepare(
      `SELECT project_id FROM project_tasks WHERE id = ? AND company_id = ?`
    ).bind(taskId, companyId).first<any>();

    if (!task) return json({ success: false, error: 'Task not found' }, 404);
    const resolvedProjectId = task.project_id;

    // Task dependencies (predecessors/successors)
    if (url.searchParams.get('task_dependencies') === 'true') {
      const result = await getTaskDependencies(db, companyId, resolvedProjectId, taskId);
      if (!result.success) return json({ success: false, error: result.error }, 500);
      return json({ success: true, data: result.data });
    }

    // Activity timeline events
    if (url.searchParams.get('activity_timeline') === 'true') {
      const limit = parseInt(url.searchParams.get('limit') || '50', 10);
      const result = await getActivityTimeline(db, companyId, resolvedProjectId, taskId, limit);
      if (!result.success) return json({ success: false, error: result.error }, 500);
      return json({ success: true, data: result.data });
    }

    // Phase 11.3B: Get task constraint state
    if (url.searchParams.get('constraint') === 'true') {
      const result = await getConstraint(db, companyId, taskId, resolvedProjectId);
      if (!result.success) return json({ success: false, error: result.error }, 404);
      return json({ success: true, data: result.data });
    }

    return json({ success: false, error: 'Invalid task query. Use task_dependencies=true, activity_timeline=true, or constraint=true' }, 400);
  }

  // ─── Project-level endpoints ─────────────────────────────────────────────

  if (!projectId) {
    return json({ success: false, error: 'Missing required parameter: project_id or task_id' }, 400);
  }

  // Verify project exists and belongs to company
  const projectExists = await db.prepare(
    `SELECT id FROM projects WHERE id = ? AND company_id = ?`
  ).bind(projectId, companyId).first();
  if (!projectExists) {
    return json({ success: false, error: 'Project not found' }, 404);
  }

  // Schedule summary (for dashboard display)
  if (url.searchParams.get('schedule_summary') === 'true') {
    const result = await getProjectScheduleSummary(db, companyId, projectId);
    if (!result.success) return json({ success: false, error: result.error }, 500);
    return json({ success: true, data: result.data });
  }

  // Critical path
  if (url.searchParams.get('critical_path') === 'true') {
    const result = await getProjectCriticalPath(db, companyId, projectId);
    if (!result.success) return json({ success: false, error: result.error }, 500);
    return json({ success: true, data: result.data });
  }

  // Full timeline data (for Gantt chart)
  if (url.searchParams.get('timeline_data') === 'true') {
    const result = await getProjectTimelineData(db, companyId, projectId);
    if (!result.success) return json({ success: false, error: result.error }, 500);
    return json({ success: true, data: result.data });
  }

  // Timeline event history (paginated)
  if (url.searchParams.get('timeline_events') === 'true') {
    const options: ListTimelineOptions = {};

    const eventType = url.searchParams.get('event_type');
    if (eventType) {
      if (eventType.includes(',')) {
        options.event_type = eventType.split(',') as TimelineEventType[];
      } else {
        options.event_type = eventType as TimelineEventType;
      }
    }

    const fromDate = url.searchParams.get('from_date');
    if (fromDate) options.from_date = fromDate;

    const toDate = url.searchParams.get('to_date');
    if (toDate) options.to_date = toDate;

    const performedBy = url.searchParams.get('performed_by');
    if (performedBy) options.performed_by = performedBy;

    const page = url.searchParams.get('page');
    if (page) options.page = parseInt(page, 10);

    const perPage = url.searchParams.get('per_page');
    if (perPage) options.per_page = parseInt(perPage, 10);

    const result = await listTimelineEvents(db, companyId, projectId, options);
    if (!result.success) return json({ success: false, error: result.error }, 500);
    return json({ success: true, data: result.data });
  }

  // List dependencies
  if (url.searchParams.get('dependencies') === 'true') {
    const result = await listProjectDependencies(db, companyId, projectId);
    if (!result.success) return json({ success: false, error: result.error }, 500);
    return json({ success: true, data: result.data });
  }

  // Event counts
  if (url.searchParams.get('event_counts') === 'true') {
    const result = await getTimelineEventCounts(db, companyId, projectId);
    if (!result.success) return json({ success: false, error: result.error }, 500);
    return json({ success: true, data: result.data });
  }

  // Phase 11.3C-3: Baseline status
  if (url.searchParams.get('baseline_status') === 'true') {
    const result = await getBaselineStatus(db, companyId, projectId);
    if (!result.success) return json({ success: false, error: result.error }, 500);
    return json({ success: true, data: result.data });
  }

  // Phase 11.3C-3: Baseline variance
  if (url.searchParams.get('baseline_variance') === 'true') {
    const result = await getProjectBaselineVariance(db, companyId, projectId);
    if (!result.success) return json({ success: false, error: result.error }, 500);
    return json({ success: true, data: result.data });
  }

  return json({ success: false, error: 'Invalid query. Use: schedule_summary, critical_path, timeline_data, timeline_events, dependencies, event_counts, baseline_status, or baseline_variance' }, 400);
};

// ─── POST: Mutation operations ────────────────────────────────────────────────

export const POST: APIRoute = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);

  const can = locals.can;
  if (!can('projects', 'edit')) {
    return json({ error: 'Forbidden. Requires edit permission.' }, 403);
  }

  const db = env.DB;
  const companyId = user.company_id;
  const userId = user.id;
  const userName = user.name || user.email || '';

  let body: any;
  try {
    body = await request.json();
  } catch {
    return json({ success: false, error: 'Invalid JSON body' }, 400);
  }

  const { action, project_id } = body;

  if (!action) {
    return json({ success: false, error: 'Missing "action" field.' }, 400);
  }
  if (!project_id) {
    return json({ success: false, error: 'Missing "project_id" field.' }, 400);
  }

  // Verify project exists and belongs to company
  const project = await db.prepare(
    `SELECT id, status FROM projects WHERE id = ? AND company_id = ?`
  ).bind(project_id, companyId).first<any>();

  if (!project) {
    return json({ success: false, error: 'Project not found' }, 404);
  }

  try {
  switch (action) {
    // ─── Recalculate Schedule ────────────────────────────────────────────
    case 'recalculate': {
      const result = await recalculateProjectSchedule(db, companyId, project_id, userId, {
        new_start_date: body.new_start_date || undefined,
        force: body.force || false,
      });

      if (!result.success) {
        return json({ success: false, error: result.error }, 400);
      }

      // Record timeline event
      await recordScheduleEvent(db, companyId, project_id, userId, userName, {
        version: result.data!.schedule_version,
        tasks_updated: result.data!.tasks_updated,
        trigger: body.new_start_date ? 'start_date_change' : 'manual_recalculation',
      });

      return json({ success: true, data: result.data });
    }

    // ─── Update Start Date (persists + recalculates) ──────────────────────
    case 'update_start_date': {
      const { planned_start_date } = body;

      if (!planned_start_date) {
        return json({ success: false, error: 'Missing field: planned_start_date' }, 400);
      }
      if (typeof planned_start_date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(planned_start_date)) {
        return json({ success: false, error: 'planned_start_date must be a valid date (YYYY-MM-DD).' }, 400);
      }
      if (isNaN(new Date(planned_start_date).getTime())) {
        return json({ success: false, error: 'Invalid planned_start_date value.' }, 400);
      }

      // Persist planned_start_date to the projects table
      await db.prepare(
        `UPDATE projects SET planned_start_date = ?, updated_by = ?, updated_at = datetime('now') WHERE id = ? AND company_id = ?`
      ).bind(planned_start_date, userId, project_id, companyId).run();

      // Trigger schedule recalculation with the new start date
      const result = await recalculateProjectSchedule(db, companyId, project_id, userId, {
        new_start_date: planned_start_date,
      });

      if (!result.success) {
        return json({ success: false, error: result.error }, 400);
      }

      // Record timeline event
      await recordScheduleEvent(db, companyId, project_id, userId, userName, {
        version: result.data!.schedule_version,
        tasks_updated: result.data!.tasks_updated,
        trigger: 'start_date_set',
      });

      return json({ success: true, data: result.data });
    }

    // ─── Add Dependency ─────────────────────────────────────────────────
    case 'add_dependency': {
      const { predecessor_task_id, successor_task_id, dependency_type, lag_days } = body;

      if (!predecessor_task_id || !successor_task_id || !dependency_type) {
        return json({ success: false, error: 'Missing fields: predecessor_task_id, successor_task_id, dependency_type' }, 400);
      }

      const result = await addProjectDependency(db, companyId, project_id, userId, {
        predecessor_task_id,
        successor_task_id,
        dependency_type,
        lag_days: lag_days || 0,
      });

      if (!result.success) {
        return json({ success: false, error: result.error }, 400);
      }

      // Record timeline event
      await recordDependencyEvent(db, companyId, project_id, userId, userName, 'dependency_added', {
        predecessor_name: result.data!.predecessor_name || predecessor_task_id,
        successor_name: result.data!.successor_name || successor_task_id,
        type: dependency_type,
        lag: lag_days,
      });

      return json({ success: true, data: result.data }, 201);
    }

    // ─── Update Dependency ──────────────────────────────────────────────
    case 'update_dependency': {
      const { dependency_id, dependency_type, lag_days } = body;

      if (!dependency_id) {
        return json({ success: false, error: 'Missing field: dependency_id' }, 400);
      }

      const result = await updateProjectDependency(db, companyId, project_id, dependency_id, userId, {
        dependency_type,
        lag_days,
      });

      if (!result.success) {
        return json({ success: false, error: result.error }, 400);
      }

      // Record timeline event
      await recordDependencyEvent(db, companyId, project_id, userId, userName, 'dependency_updated', {
        predecessor_name: result.data!.predecessor_name || '',
        successor_name: result.data!.successor_name || '',
        type: result.data!.dependency_type,
        lag: result.data!.lag_days,
      });

      return json({ success: true, data: result.data });
    }

    // ─── Remove Dependency ──────────────────────────────────────────────
    case 'remove_dependency': {
      const { dependency_id } = body;

      if (!dependency_id) {
        return json({ success: false, error: 'Missing field: dependency_id' }, 400);
      }

      // Get dependency details before removal (for timeline event)
      const depDetail = await db.prepare(
        `SELECT d.dependency_type, d.lag_days,
                p.task_name as pred_name, s.task_name as succ_name
         FROM project_task_dependencies d
         JOIN project_tasks p ON p.id = d.predecessor_task_id
         JOIN project_tasks s ON s.id = d.successor_task_id
         WHERE d.id = ? AND d.company_id = ?`
      ).bind(dependency_id, companyId).first<any>();

      const result = await removeProjectDependency(db, companyId, project_id, dependency_id, userId);

      if (!result.success) {
        return json({ success: false, error: result.error }, 400);
      }

      // Record timeline event
      if (depDetail) {
        await recordDependencyEvent(db, companyId, project_id, userId, userName, 'dependency_removed', {
          predecessor_name: depDetail.pred_name,
          successor_name: depDetail.succ_name,
          type: depDetail.dependency_type,
          lag: depDetail.lag_days,
        });
      }

      return json({ success: true });
    }

    // ─── Update Project Deadline (Phase 11.2 — triggers schedule recalculation) ─────
    case 'update_deadline': {
      const { deadline } = body;

      // deadline can be null (remove deadline) or a valid YYYY-MM-DD string
      if (deadline !== null && deadline !== undefined) {
        if (typeof deadline !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(deadline)) {
          return json({ success: false, error: 'Deadline must be a valid date (YYYY-MM-DD) or null.' }, 400);
        }
        if (isNaN(new Date(deadline).getTime())) {
          return json({ success: false, error: 'Invalid deadline date value.' }, 400);
        }
      }

      // Update the project deadline (the engine NEVER moves the deadline — it's a user constraint)
      const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
      await db.prepare(
        `UPDATE projects SET deadline = ?, updated_by = ?, updated_at = ?
         WHERE id = ? AND company_id = ?`
      ).bind(deadline || null, userId, nowStr, project_id, companyId).run();

      // Trigger schedule recalculation (backward pass uses deadline for late dates)
      const result = await recalculateProjectSchedule(db, companyId, project_id, userId);

      if (!result.success) {
        return json({ success: false, error: result.error }, 400);
      }

      // Record timeline event
      await recordScheduleEvent(db, companyId, project_id, userId, userName, {
        version: result.data!.schedule_version,
        tasks_updated: result.data!.tasks_updated,
        trigger: `deadline_change (${deadline || 'removed'})`,
      });

      return json({ success: true, data: result.data });
    }

    // ─── Update Activity Duration (triggers auto-recalculation) ─────────
    case 'update_duration': {
      const { task_id, duration } = body;

      if (!task_id) {
        return json({ success: false, error: 'Missing field: task_id' }, 400);
      }
      if (duration === undefined || duration === null || duration < 0) {
        return json({ success: false, error: 'Duration must be a non-negative integer.' }, 400);
      }
      if (duration > 3650) {
        return json({ success: false, error: 'Duration cannot exceed 3650 working days.' }, 400);
      }

      // Verify task belongs to this project
      const task = await db.prepare(
        `SELECT id, task_name FROM project_tasks WHERE id = ? AND project_id = ? AND company_id = ?`
      ).bind(task_id, project_id, companyId).first<any>();

      if (!task) {
        return json({ success: false, error: 'Task not found in this project.' }, 400);
      }

      // Update duration
      const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
      await db.prepare(
        `UPDATE project_tasks SET estimated_duration_days = ?, updated_by = ?, updated_at = ?
         WHERE id = ? AND company_id = ?`
      ).bind(duration, userId, nowStr, task_id, companyId).run();

      // Auto-recalculate schedule
      const result = await recalculateProjectSchedule(db, companyId, project_id, userId);

      if (!result.success) {
        return json({ success: false, error: result.error }, 400);
      }

      // Record timeline event
      await recordScheduleEvent(db, companyId, project_id, userId, userName, {
        version: result.data!.schedule_version,
        tasks_updated: result.data!.tasks_updated,
        trigger: `duration_change (${task.task_name}: ${duration}d)`,
      });

      return json({ success: true, data: result.data });
    }

    // ─── Phase 11.3B: Set/Update Constraint ─────────────────────────────
    case 'set_constraint': {
      const { task_id, constraint_type, constraint_date } = body;

      if (!task_id) {
        return json({ success: false, error: 'Missing field: task_id' }, 400);
      }
      if (!constraint_type) {
        return json({ success: false, error: 'Missing field: constraint_type' }, 400);
      }
      if (!constraint_date) {
        return json({ success: false, error: 'Missing field: constraint_date' }, 400);
      }

      // Scheduling authorization (separate from project edit permission)
      const authResult = await authorizeScheduleModification(db, user, task_id, project_id);
      if (authResult === null) {
        return json({ success: false, error: 'Task not found in this project.' }, 404);
      }
      if (!authResult.authorized) {
        return json({ success: false, error: authResult.reason }, 403);
      }

      const result = await setConstraint(db, companyId, userId, userName, {
        task_id,
        project_id,
        constraint_type,
        constraint_date,
      });

      if (!result.success) {
        // Distinguish validation errors (400) from state conflicts (409)
        const errorMsg = result.error || 'Failed to set constraint.';
        const statusCode = errorMsg.includes('Cannot set constraint on') ? 409 : 400;
        return json({ success: false, error: errorMsg }, statusCode);
      }

      return json({ success: true, data: result.data });
    }

    // ─── Phase 11.3B: Remove Constraint ─────────────────────────────────
    case 'remove_constraint': {
      const { task_id } = body;

      if (!task_id) {
        return json({ success: false, error: 'Missing field: task_id' }, 400);
      }

      // Scheduling authorization
      const authResult = await authorizeScheduleModification(db, user, task_id, project_id);
      if (authResult === null) {
        return json({ success: false, error: 'Task not found in this project.' }, 404);
      }
      if (!authResult.authorized) {
        return json({ success: false, error: authResult.reason }, 403);
      }

      const result = await removeConstraint(db, companyId, userId, userName, {
        task_id,
        project_id,
      });

      if (!result.success) {
        return json({ success: false, error: result.error || 'Failed to remove constraint.' }, 400);
      }

      return json({ success: true, data: result.data });
    }

    // ─── Phase 11.3B: Set Schedule Mode ─────────────────────────────────
    case 'set_schedule_mode': {
      const { task_id, schedule_mode } = body;

      if (!task_id) {
        return json({ success: false, error: 'Missing field: task_id' }, 400);
      }
      if (!schedule_mode) {
        return json({ success: false, error: 'Missing field: schedule_mode' }, 400);
      }

      // Scheduling authorization
      const authResult = await authorizeScheduleModification(db, user, task_id, project_id);
      if (authResult === null) {
        return json({ success: false, error: 'Task not found in this project.' }, 404);
      }
      if (!authResult.authorized) {
        return json({ success: false, error: authResult.reason }, 403);
      }

      const result = await setScheduleMode(db, companyId, userId, userName, {
        task_id,
        project_id,
        schedule_mode,
      });

      if (!result.success) {
        const errorMsg = result.error || 'Failed to set schedule mode.';
        const statusCode = errorMsg.includes('Cannot') ? 409 : 400;
        return json({ success: false, error: errorMsg }, statusCode);
      }

      return json({ success: true, data: result.data });
    }

    // ─── Phase 11.3C-3: Set Baseline ──────────────────────────────────────
    case 'set_baseline': {
      // Authorization: Admin, BD, Product Development, Project owner (PM)
      // Uses scheduling authorization (same as set_constraint but project-level)
      const accessType = user.access_type || user.role;

      // We need to verify the user has project scheduling authority.
      // For project-level operations, check directly rather than per-task auth.
      const projectForAuth = await db.prepare(
        `SELECT id, created_by FROM projects WHERE id = ? AND company_id = ?`
      ).bind(project_id, companyId).first<any>();

      if (!projectForAuth) {
        return json({ success: false, error: 'Project not found.' }, 404);
      }

      // Admin / Owner / BD → ALLOW
      const isAdminOrBd = isOwnerOrAdmin(accessType);
      // Product Development (Project Engineer) → ALLOW
      const isPE = accessType === 'product_development';
      // Project owner (PM who created the project) → ALLOW
      const isPM = projectForAuth.created_by === userId;

      if (!isAdminOrBd && !isPE && !isPM) {
        return json({ success: false, error: 'Only Admin, Project Engineer, or Project Manager may set the project baseline.' }, 403);
      }

      const result = await setBaseline(db, companyId, project_id, userId, userName);

      if (!result.success) {
        const errorMsg = result.error || 'Failed to set baseline.';
        // Distinguish between validation errors and conflict (already baselined)
        const statusCode = errorMsg.includes('already has a baseline') ? 409 : 400;
        return json({ success: false, error: errorMsg }, statusCode);
      }

      return json({ success: true, data: result.data });
    }

    // ─── Phase 11.3C-3: Clear Baseline ────────────────────────────────────
    case 'clear_baseline': {
      // Authorization: Admin ONLY (destructive operation)
      const clearAccessType = user.access_type || user.role;

      // Only admin/owner can clear baseline (not PE, not PM)
      if (!isOwnerOrAdmin(clearAccessType)) {
        return json({ success: false, error: 'Only Admin may clear the project baseline.' }, 403);
      }

      const result = await clearBaseline(db, companyId, project_id, userId, userName);

      if (!result.success) {
        return json({ success: false, error: result.error || 'Failed to clear baseline.' }, 400);
      }

      return json({ success: true, data: result.data });
    }

    default:
      return json({ success: false, error: `Unknown action: ${action}. Supported: recalculate, update_start_date, add_dependency, update_dependency, remove_dependency, update_deadline, update_duration, set_constraint, remove_constraint, set_schedule_mode, set_baseline, clear_baseline` }, 400);
  }
  } catch (err: any) {
    const errMsg = err?.message || String(err);
    console.error(`[project-scheduling] action=${action} error:`, errMsg);
    return json({ success: false, error: `Server error: ${errMsg}` }, 500);
  }
};
