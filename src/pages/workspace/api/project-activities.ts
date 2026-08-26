/**
 * Project Activities — REST API Endpoint
 *
 * Phase 7.2: Project Activities & Execution
 * Enhanced: Activity Ownership (prerequisite for Phase 7.4)
 *
 * GET Endpoints:
 *   ?project_id=<id>                          — List activities (with filter/sort/page params)
 *   ?project_id=<id>&summary=true             — Activities summary stats
 *   ?project_id=<id>&assignment_summary=true  — Assignment ownership summary
 *   ?project_id=<id>&unassigned=true          — Get unassigned activities
 *   ?task_id=<id>                             — Single activity detail
 *   ?task_id=<id>&history=true                — Assignment history for a task
 *
 * POST Endpoints (action-based):
 *   { action: "update_status", task_id, new_status, notes? }
 *   { action: "update_progress", task_id, progress_percentage }
 *   { action: "update_assignment", task_id, assigned_department?, assigned_user_id? }
 *   { action: "record_dates", task_id, actual_start?, actual_finish? }
 *   { action: "reassign_activity", task_id, new_department_id?, new_user_id?, reason? }
 *
 * All operations scoped by company_id.
 * Requires 'projects' view/edit permission.
 */
import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import {
  listActivities,
  getActivityDetail,
  getActivitiesSummary,
  updateActivityStatus,
  updateActivityProgress,
  updateActivityAssignment,
  recordActivityDates,
  validateActivityOperation,
  getAllowedTransitions,
} from '../../../lib/project-instance/activity-execution-service';
import type {
  ListActivitiesOptions,
  ActivitySortField,
  ActivityPriority,
} from '../../../lib/project-instance/activity-execution-service';
import type { TaskStatus } from '../../../lib/project-instance/types';
import {
  reassignActivity,
  getAssignmentHistory,
  getUnassignedActivities,
  getAssignmentSummary,
} from '../../../lib/project-instance/activity-ownership-service';
import { isOwnerOrAdmin } from '../../../lib/rbac';
import { authorizeActivityExecution } from '../../../lib/project-instance/activity-authorization';

const json = (data: any, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

// ─── GET: List activities, activity detail, or summary ────────────────────────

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

  // Single activity detail
  const taskId = url.searchParams.get('task_id');
  if (taskId) {
    // Assignment history for this task
    if (url.searchParams.get('history') === 'true') {
      const result = await getAssignmentHistory(db, companyId, taskId);
      if (!result.success) return json({ success: false, error: result.error }, 500);
      return json({ success: true, data: result.data });
    }

    const result = await getActivityDetail(db, companyId, taskId);
    if (!result.success) return json({ success: false, error: result.error }, 404);
    return json({ success: true, data: result.data });
  }

  // Project activities list or summary
  const projectId = url.searchParams.get('project_id');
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

  // Assignment summary mode (ownership dashboard)
  if (url.searchParams.get('assignment_summary') === 'true') {
    const result = await getAssignmentSummary(db, companyId, projectId);
    if (!result.success) return json({ success: false, error: result.error }, 500);
    return json({ success: true, data: result.data });
  }

  // Unassigned activities mode
  if (url.searchParams.get('unassigned') === 'true') {
    const result = await getUnassignedActivities(db, companyId, projectId);
    if (!result.success) return json({ success: false, error: result.error }, 500);
    return json({ success: true, data: result.data });
  }

  // Summary mode
  if (url.searchParams.get('summary') === 'true') {
    const result = await getActivitiesSummary(db, companyId, projectId);
    if (!result.success) return json({ success: false, error: result.error }, 500);
    return json({ success: true, data: result.data });
  }

  // Build list options from query params
  const options: ListActivitiesOptions = {
    project_id: projectId,
    status: url.searchParams.get('status') as TaskStatus | undefined || undefined,
    priority: url.searchParams.get('priority') as ActivityPriority | undefined || undefined,
    assigned_department: url.searchParams.get('assigned_department') || undefined,
    assigned_user_id: url.searchParams.get('assigned_user_id') || undefined,
    is_critical: url.searchParams.get('is_critical') === 'true' ? true : url.searchParams.get('is_critical') === 'false' ? false : undefined,
    is_overdue: url.searchParams.get('is_overdue') === 'true' ? true : undefined,
    search: url.searchParams.get('search') || undefined,
    sort_by: url.searchParams.get('sort_by') as ActivitySortField | undefined || undefined,
    sort_dir: url.searchParams.get('sort_dir') === 'desc' ? 'desc' : url.searchParams.get('sort_dir') === 'asc' ? 'asc' : undefined,
    page: url.searchParams.get('page') ? parseInt(url.searchParams.get('page')!, 10) : undefined,
    per_page: url.searchParams.get('per_page') ? parseInt(url.searchParams.get('per_page')!, 10) : undefined,
  };

  const result = await listActivities(db, companyId, options);
  if (!result.success) return json({ success: false, error: result.error }, 500);
  return json({ success: true, data: result.data });
};

// ─── POST: Activity mutations (status, progress, assignment, dates) ───────────

export const POST: APIRoute = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);

  const can = locals.can;

  const db = env.DB;
  const companyId = user.company_id;
  const userId = user.id;

  let body: any;
  try {
    body = await request.json();
  } catch {
    return json({ success: false, error: 'Invalid JSON body' }, 400);
  }

  const { action } = body;

  if (!action) {
    return json({ success: false, error: 'Missing required field: action' }, 400);
  }

  try {
  switch (action) {
    case 'update_status': {
      const errors = validateActivityOperation('status', body);
      if (errors.length > 0) {
        return json({ success: false, errors }, 400);
      }
      // Activity-level execution authorization
      const authResult = await authorizeActivityExecution(db, user, body.task_id);
      if (authResult === null) return json({ success: false, error: 'Activity not found' }, 404);
      if (!authResult.authorized) return json({ success: false, error: authResult.reason }, 403);

      const result = await updateActivityStatus(db, companyId, userId, {
        task_id: body.task_id,
        new_status: body.new_status,
        notes: body.notes,
      });
      if (!result.success) {
        // Check if it's a dependency-blocked error (structured)
        if ('code' in result && result.code === 'DEPENDENCY_BLOCKED') {
          return json(result, 409); // 409 Conflict — dependency constraint violation
        }
        return json({ success: false, error: result.error }, 400);
      }
      return json({ success: true, data: result.data });
    }

    case 'update_progress': {
      const errors = validateActivityOperation('progress', body);
      if (errors.length > 0) {
        return json({ success: false, errors }, 400);
      }
      // Activity-level execution authorization
      const authResult = await authorizeActivityExecution(db, user, body.task_id);
      if (authResult === null) return json({ success: false, error: 'Activity not found' }, 404);
      if (!authResult.authorized) return json({ success: false, error: authResult.reason }, 403);

      const result = await updateActivityProgress(db, companyId, userId, {
        task_id: body.task_id,
        progress_percentage: body.progress_percentage,
      });
      if (!result.success) {
        if ('code' in result && result.code === 'DEPENDENCY_BLOCKED') {
          return json(result, 409);
        }
        return json({ success: false, error: result.error }, 400);
      }
      return json({ success: true, data: result.data });
    }

    case 'update_assignment': {
      if (!can('projects', 'edit')) return json({ error: 'Forbidden. Insufficient permissions to edit projects.' }, 403);

      const errors = validateActivityOperation('assignment', body);
      if (errors.length > 0) {
        return json({ success: false, errors }, 400);
      }
      // Permission parity: user assignment changes require isOwnerOrAdmin
      // (same authorization level as reassign_activity)
      if (body.assigned_user_id !== undefined) {
        if (!isOwnerOrAdmin(user.access_type || user.role)) {
          return json({ success: false, error: 'Only Project Managers and Administrators may change activity assignments.' }, 403);
        }
      }
      const result = await updateActivityAssignment(db, companyId, userId, {
        task_id: body.task_id,
        assigned_department: body.assigned_department,
        assigned_department_id: body.assigned_department_id,
        assigned_user_id: body.assigned_user_id,
      });
      if (!result.success) return json({ success: false, error: result.error }, 400);
      return json({ success: true, data: result.data });
    }

    case 'record_dates': {
      const errors = validateActivityOperation('dates', body);
      if (errors.length > 0) {
        return json({ success: false, errors }, 400);
      }
      // Activity-level execution authorization
      const authResult = await authorizeActivityExecution(db, user, body.task_id);
      if (authResult === null) return json({ success: false, error: 'Activity not found' }, 404);
      if (!authResult.authorized) return json({ success: false, error: authResult.reason }, 403);

      const result = await recordActivityDates(db, companyId, userId, {
        task_id: body.task_id,
        actual_start: body.actual_start,
        actual_finish: body.actual_finish,
      });
      if (!result.success) return json({ success: false, error: result.error }, 400);
      return json({ success: true, data: result.data });
    }

    case 'get_transitions': {
      if (!can('projects', 'view')) return json({ error: 'Forbidden.' }, 403);

      if (!body.current_status) {
        return json({ success: false, error: 'Missing required field: current_status' }, 400);
      }
      const transitions = getAllowedTransitions(body.current_status);
      return json({ success: true, data: { current_status: body.current_status, allowed_transitions: transitions } });
    }

    case 'reassign_activity': {
      if (!can('projects', 'edit')) return json({ error: 'Forbidden. Insufficient permissions to edit projects.' }, 403);

      // Permission check: Only admins/project managers may reassign
      if (!isOwnerOrAdmin(user.access_type || user.role)) {
        return json({ success: false, error: 'Only Project Managers and Administrators may reassign activities.' }, 403);
      }

      if (!body.task_id) {
        return json({ success: false, error: 'Missing required field: task_id' }, 400);
      }
      if (!body.new_department_id && !body.new_user_id) {
        return json({ success: false, error: 'At least one of new_department_id or new_user_id is required.' }, 400);
      }

      const result = await reassignActivity(db, companyId, {
        task_id: body.task_id,
        new_department_id: body.new_department_id ?? undefined,
        new_user_id: body.new_user_id ?? undefined,
        reason: body.reason || undefined,
        performed_by: userId,
      });

      if (!result.success) return json({ success: false, error: result.error }, 400);
      return json({ success: true, data: result.data });
    }

    default:
      return json({ success: false, error: `Unknown action: ${action}` }, 400);
  }
  } catch (err: any) {
    console.error('[ProjectActivities POST] Unhandled error:', err?.message || err, err?.stack || '');
    return json({ success: false, error: `[DEBUG] ${err?.message || 'unknown'}` }, 500);
  }
};
