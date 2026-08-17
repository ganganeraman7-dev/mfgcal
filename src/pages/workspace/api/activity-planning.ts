/**
 * Activity Planning — REST API Endpoint
 *
 * Pre-Phase 7.6 Enhancement: Project Activity Planning & Schedule Management
 *
 * GET Endpoints:
 *   ?project_id=<id>&hierarchy=true          — Get hierarchical activity tree
 *   ?project_id=<id>&parent_rollup=<task_id> — Get parent rollup calculation
 *
 * POST Endpoints (action-based):
 *   { action: "edit_schedule", project_id, task_id, planned_start?, planned_finish?, estimated_duration_days? }
 *   { action: "create_activity", project_id, task_name, ... }
 *   { action: "create_subactivity", project_id, parent_task_id, task_name, ... }
 *   { action: "reorder", project_id, task_id, new_sort_order, new_parent_task_id? }
 *   { action: "archive_activity", project_id, task_id, force? }
 *   { action: "update_parent_rollup", project_id, parent_task_id }
 *
 * All operations scoped by company_id.
 * Schedule editing requires 'projects.edit' permission.
 * Activity creation requires 'projects.edit' permission.
 */
import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import {
  editActivitySchedule,
  createManualActivity,
  getActivityHierarchy,
  reorderActivity,
  archiveActivity,
  calculateParentRollup,
  updateParentRollup,
} from '../../../lib/project-instance/activity-planning-service';
import type {
  EditScheduleInput,
  CreateActivityInput,
  ReorderInput,
} from '../../../lib/project-instance/activity-planning-service';

const json = (data: any, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

// ─── GET: Hierarchy, Rollup ───────────────────────────────────────────────────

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

  if (!projectId) {
    return json({ error: 'project_id is required.' }, 400);
  }

  // Hierarchy tree
  if (url.searchParams.get('hierarchy') === 'true') {
    const result = await getActivityHierarchy(db, companyId, projectId);
    if (!result.success) return json({ success: false, error: result.error }, 500);
    return json({ success: true, data: result.data });
  }

  // Parent rollup
  const parentRollupId = url.searchParams.get('parent_rollup');
  if (parentRollupId) {
    const result = await calculateParentRollup(db, companyId, projectId, parentRollupId);
    if (!result.success) return json({ success: false, error: result.error }, 500);
    return json({ success: true, data: result.data });
  }

  return json({ error: 'Invalid GET request. Use hierarchy=true or parent_rollup=<task_id>.' }, 400);
};

// ─── POST: Schedule Edit, Create, Reorder, Archive ────────────────────────────

export const POST: APIRoute = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);

  const can = locals.can;
  if (!can('projects', 'edit')) {
    return json({ error: 'Forbidden. Schedule management requires edit permission.' }, 403);
  }

  const db = env.DB;
  const companyId = user.company_id;

  let body: any;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON body.' }, 400);
  }

  const { action, project_id } = body;
  if (!action) return json({ error: 'action is required.' }, 400);
  if (!project_id) return json({ error: 'project_id is required.' }, 400);

  const userId = user.id;

  try {
  switch (action) {
    case 'edit_schedule': {
      const { task_id, planned_start, planned_finish, estimated_duration_days } = body;
      if (!task_id) return json({ error: 'task_id is required.' }, 400);

      const input: EditScheduleInput = { task_id, planned_start, planned_finish, estimated_duration_days };
      const result = await editActivitySchedule(db, companyId, project_id, userId, input);

      if (!result.success) return json({ success: false, error: result.error }, 400);
      return json({ success: true, data: result.data });
    }

    case 'create_activity':
    case 'create_subactivity': {
      const {
        task_name, task_code, description, category, parent_task_id,
        assigned_department_id, assigned_department, assigned_user_id,
        priority, estimated_duration_days, planned_start, planned_finish,
        is_required, is_milestone, predecessor_task_id, dependency_type,
      } = body;

      if (!task_name) return json({ error: 'task_name is required.' }, 400);

      // For create_subactivity, parent_task_id is required
      if (action === 'create_subactivity' && !parent_task_id) {
        return json({ error: 'parent_task_id is required for create_subactivity.' }, 400);
      }

      const input: CreateActivityInput = {
        project_id,
        task_name,
        task_code,
        description,
        category,
        parent_task_id: parent_task_id || null,
        assigned_department_id,
        assigned_department,
        assigned_user_id,
        priority,
        estimated_duration_days,
        planned_start,
        planned_finish,
        is_required,
        is_milestone,
        predecessor_task_id,
        dependency_type,
      };

      const result = await createManualActivity(db, companyId, project_id, userId, input);
      if (!result.success) return json({ success: false, error: result.error }, 400);
      return json({ success: true, data: result.data }, 201);
    }

    case 'reorder': {
      const { task_id, new_sort_order, new_parent_task_id } = body;
      if (!task_id) return json({ error: 'task_id is required.' }, 400);
      if (new_sort_order === undefined || new_sort_order === null) {
        return json({ error: 'new_sort_order is required.' }, 400);
      }

      const input: ReorderInput = { task_id, new_sort_order, new_parent_task_id };
      const result = await reorderActivity(db, companyId, project_id, userId, input);

      if (!result.success) return json({ success: false, error: result.error }, 400);
      return json({ success: true, data: result.data });
    }

    case 'archive_activity': {
      const { task_id, force } = body;
      if (!task_id) return json({ error: 'task_id is required.' }, 400);

      const result = await archiveActivity(db, companyId, project_id, userId, task_id, force === true);
      if (!result.success) return json({ success: false, error: result.error }, 400);
      return json({ success: true, data: result.data });
    }

    case 'update_parent_rollup': {
      const { parent_task_id } = body;
      if (!parent_task_id) return json({ error: 'parent_task_id is required.' }, 400);

      const result = await updateParentRollup(db, companyId, project_id, parent_task_id, userId);
      if (!result.success) return json({ success: false, error: result.error }, 400);
      return json({ success: true, data: result.data });
    }

    default:
      return json({ error: `Unknown action: ${action}` }, 400);
  }
  } catch (err: any) {
    console.error(`[activity-planning] action=${action} error:`, err?.message || err);
    return json({ success: false, error: err?.message || 'Internal server error.' }, 500);
  }
};
