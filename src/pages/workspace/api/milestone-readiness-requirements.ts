/**
 * Milestone Readiness Requirements — REST API Endpoint
 *
 * Phase 11A: Milestone Readiness Foundation API.
 * Supports GET, POST, PUT, PATCH, DELETE operations.
 * All operations require admin permissions.
 * Company-scoped — all queries are isolated by company_id.
 *
 * Follows the same pattern as /workspace/api/project-template-milestones.ts
 *
 * NOTE: UI deferred to Phase 11D.
 */
import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { isOwnerOrAdmin } from '../../../lib/rbac';
import { getClientIp } from '../../../lib/audit';
import {
  createRequirement,
  updateRequirement,
  deleteRequirement,
  getRequirement,
  listRequirements,
} from '../../../lib/project-instance/milestone-readiness-requirement-service';
import type { ListReadinessRequirementsOptions } from '../../../lib/project-instance/types';

const json = (data: any, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

// ─── GET: List requirements for a milestone or get a single requirement ───────

export const GET: APIRoute = async ({ locals, url }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);
  if (!isOwnerOrAdmin(user.access_type || user.role)) {
    return json({ error: 'Forbidden. Admin access required.' }, 403);
  }

  const db = env.DB;
  const companyId = user.company_id;

  // Single requirement by ID
  const requirementId = url.searchParams.get('id');
  if (requirementId) {
    const requirement = await getRequirement(db, companyId, requirementId);
    if (!requirement) return json({ error: 'Requirement not found.' }, 404);
    return json({ success: true, data: requirement });
  }

  // List requirements for a milestone
  const projectId = url.searchParams.get('project_id');
  const milestoneTaskId = url.searchParams.get('milestone_task_id');

  if (!projectId) {
    return json({ error: 'project_id is required.' }, 400);
  }
  if (!milestoneTaskId) {
    return json({ error: 'milestone_task_id is required.' }, 400);
  }

  const options: ListReadinessRequirementsOptions = {};

  const isActive = url.searchParams.get('is_active');
  if (isActive === 'true') options.is_active = true;
  else if (isActive === 'false') options.is_active = false;

  const requirementType = url.searchParams.get('requirement_type');
  if (requirementType === 'required' || requirementType === 'optional') {
    options.requirement_type = requirementType;
  }

  const sortBy = url.searchParams.get('sort_by');
  if (sortBy === 'sort_order' || sortBy === 'created_at') {
    options.sort_by = sortBy;
  }

  const sortDir = url.searchParams.get('sort_dir');
  if (sortDir === 'asc' || sortDir === 'desc') {
    options.sort_dir = sortDir;
  }

  const page = url.searchParams.get('page');
  if (page) options.page = parseInt(page, 10);

  const perPage = url.searchParams.get('per_page');
  if (perPage) options.per_page = parseInt(perPage, 10);

  const result = await listRequirements(db, companyId, projectId, milestoneTaskId, options);
  return json({ success: true, data: result });
};

// ─── POST: Create requirement or perform actions ──────────────────────────────

export const POST: APIRoute = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);
  if (!isOwnerOrAdmin(user.access_type || user.role)) {
    return json({ error: 'Forbidden. Admin access required.' }, 403);
  }

  const db = env.DB;
  const companyId = user.company_id;
  const ip = getClientIp(request);

  let body: any;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON body.' }, 400);
  }

  const { action } = body;

  // Action-based routing
  if (action) {
    switch (action) {
      case 'delete': {
        const id = body.requirement_id || body.id;
        if (!id) return json({ error: 'requirement_id is required.' }, 400);
        const result = await deleteRequirement(db, companyId, id, user.id, user.email, ip);
        return json(result, result.success ? 200 : 400);
      }
      case 'activate': {
        const id = body.requirement_id || body.id;
        if (!id) return json({ error: 'requirement_id is required.' }, 400);
        const result = await updateRequirement(db, companyId, id, { is_active: true }, user.id, user.email, ip);
        return json(result, result.success ? 200 : 400);
      }
      case 'deactivate': {
        const id = body.requirement_id || body.id;
        if (!id) return json({ error: 'requirement_id is required.' }, 400);
        const result = await updateRequirement(db, companyId, id, { is_active: false }, user.id, user.email, ip);
        return json(result, result.success ? 200 : 400);
      }
      default:
        return json({ error: `Unknown action: ${action}` }, 400);
    }
  }

  // No action = create new requirement
  const result = await createRequirement(db, companyId, {
    project_id: body.project_id,
    milestone_task_id: body.milestone_task_id,
    required_task_id: body.required_task_id,
    requirement_type: body.requirement_type,
    completion_criteria: body.completion_criteria,
    sort_order: body.sort_order,
    notes: body.notes,
  }, user.id, user.email, ip);

  return json(result, result.success ? 201 : 400);
};

// ─── PUT: Full update ─────────────────────────────────────────────────────────

export const PUT: APIRoute = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);
  if (!isOwnerOrAdmin(user.access_type || user.role)) {
    return json({ error: 'Forbidden. Admin access required.' }, 403);
  }

  const db = env.DB;
  const companyId = user.company_id;
  const ip = getClientIp(request);

  let body: any;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON body.' }, 400);
  }

  const requirementId = body.id || body.requirement_id;
  if (!requirementId) return json({ error: 'id is required.' }, 400);

  const result = await updateRequirement(db, companyId, requirementId, {
    requirement_type: body.requirement_type,
    completion_criteria: body.completion_criteria,
    sort_order: body.sort_order,
    notes: body.notes,
    is_active: body.is_active,
  }, user.id, user.email, ip);

  return json(result, result.success ? 200 : 400);
};

// ─── PATCH: Partial update ────────────────────────────────────────────────────

export const PATCH: APIRoute = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);
  if (!isOwnerOrAdmin(user.access_type || user.role)) {
    return json({ error: 'Forbidden. Admin access required.' }, 403);
  }

  const db = env.DB;
  const companyId = user.company_id;
  const ip = getClientIp(request);

  let body: any;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON body.' }, 400);
  }

  const requirementId = body.id || body.requirement_id;
  if (!requirementId) return json({ error: 'id is required.' }, 400);

  // Only include fields that are explicitly provided
  const input: any = {};
  if (body.requirement_type !== undefined) input.requirement_type = body.requirement_type;
  if (body.completion_criteria !== undefined) input.completion_criteria = body.completion_criteria;
  if (body.sort_order !== undefined) input.sort_order = body.sort_order;
  if (body.notes !== undefined) input.notes = body.notes;
  if (body.is_active !== undefined) input.is_active = body.is_active;

  const result = await updateRequirement(db, companyId, requirementId, input, user.id, user.email, ip);
  return json(result, result.success ? 200 : 400);
};

// ─── DELETE: Soft delete (deactivate) ─────────────────────────────────────────

export const DELETE: APIRoute = async ({ locals, request, url }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);
  if (!isOwnerOrAdmin(user.access_type || user.role)) {
    return json({ error: 'Forbidden. Admin access required.' }, 403);
  }

  const db = env.DB;
  const companyId = user.company_id;
  const ip = getClientIp(request);

  // Requirement ID from query param or body
  let requirementId = url.searchParams.get('id');
  if (!requirementId) {
    try {
      const body = await request.json();
      requirementId = body.id || body.requirement_id;
    } catch {
      // No body
    }
  }

  if (!requirementId) return json({ error: 'id is required.' }, 400);

  const result = await deleteRequirement(db, companyId, requirementId, user.id, user.email, ip);
  return json(result, result.success ? 200 : 400);
};
