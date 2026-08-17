/**
 * Milestone Readiness Rules — REST API Endpoint
 *
 * Phase 11C: Configurable Milestone Readiness Rules API.
 * Supports GET, POST, PUT, PATCH, DELETE operations.
 * All operations require admin permissions.
 * Company-scoped — all queries are isolated by company_id.
 *
 * Follows the same pattern as /workspace/api/milestone-readiness-requirements.ts
 *
 * NOTE: UI deferred to Phase 11D.
 */
import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { isOwnerOrAdmin } from '../../../lib/rbac';
import { getClientIp } from '../../../lib/audit';
import {
  createRule,
  updateRule,
  deleteRule,
  getRule,
  listRules,
} from '../../../lib/project-instance/milestone-readiness-rule-service';
import type { ListReadinessRulesOptions } from '../../../lib/project-instance/types';

const json = (data: any, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

// ─── GET: List rules or get a single rule ─────────────────────────────────────

export const GET: APIRoute = async ({ locals, url }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);
  if (!isOwnerOrAdmin(user.access_type || user.role)) {
    return json({ error: 'Forbidden. Admin access required.' }, 403);
  }

  const db = env.DB;
  const companyId = user.company_id;

  // Single rule by ID
  const ruleId = url.searchParams.get('id');
  if (ruleId) {
    const rule = await getRule(db, companyId, ruleId);
    if (!rule) return json({ error: 'Rule not found.' }, 404);
    return json({ success: true, data: rule });
  }

  // List rules with optional filters
  const options: ListReadinessRulesOptions = {};

  const projectId = url.searchParams.get('project_id');
  if (projectId === 'null' || projectId === '') {
    options.project_id = null;
  } else if (projectId) {
    options.project_id = projectId;
  }

  const milestoneTaskId = url.searchParams.get('milestone_task_id');
  if (milestoneTaskId === 'null' || milestoneTaskId === '') {
    options.milestone_task_id = null;
  } else if (milestoneTaskId) {
    options.milestone_task_id = milestoneTaskId;
  }

  const ruleType = url.searchParams.get('rule_type');
  if (ruleType) {
    options.rule_type = ruleType as any;
  }

  const isActive = url.searchParams.get('is_active');
  if (isActive === 'true') options.is_active = true;
  else if (isActive === 'false') options.is_active = false;

  const sortBy = url.searchParams.get('sort_by');
  if (sortBy === 'sort_order' || sortBy === 'created_at' || sortBy === 'rule_type') {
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

  const result = await listRules(db, companyId, options);
  return json({ success: true, data: result });
};

// ─── POST: Create rule or perform actions ─────────────────────────────────────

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
        const id = body.rule_id || body.id;
        if (!id) return json({ error: 'rule_id is required.' }, 400);
        const result = await deleteRule(db, companyId, id, user.id, user.email, ip);
        return json(result, result.success ? 200 : 400);
      }
      case 'activate': {
        const id = body.rule_id || body.id;
        if (!id) return json({ error: 'rule_id is required.' }, 400);
        const result = await updateRule(db, companyId, id, { is_active: true }, user.id, user.email, ip);
        return json(result, result.success ? 200 : 400);
      }
      case 'deactivate': {
        const id = body.rule_id || body.id;
        if (!id) return json({ error: 'rule_id is required.' }, 400);
        const result = await updateRule(db, companyId, id, { is_active: false }, user.id, user.email, ip);
        return json(result, result.success ? 200 : 400);
      }
      default:
        return json({ error: `Unknown action: ${action}` }, 400);
    }
  }

  // No action = create new rule
  const result = await createRule(db, companyId, {
    project_id: body.project_id || null,
    milestone_task_id: body.milestone_task_id || null,
    rule_type: body.rule_type,
    rule_value: body.rule_value,
    requirement_id: body.requirement_id || null,
    sort_order: body.sort_order,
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

  const ruleId = body.id || body.rule_id;
  if (!ruleId) return json({ error: 'id is required.' }, 400);

  const result = await updateRule(db, companyId, ruleId, {
    rule_value: body.rule_value,
    requirement_id: body.requirement_id,
    sort_order: body.sort_order,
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

  const ruleId = body.id || body.rule_id;
  if (!ruleId) return json({ error: 'id is required.' }, 400);

  // Only include fields that are explicitly provided
  const input: any = {};
  if (body.rule_value !== undefined) input.rule_value = body.rule_value;
  if (body.requirement_id !== undefined) input.requirement_id = body.requirement_id;
  if (body.sort_order !== undefined) input.sort_order = body.sort_order;
  if (body.is_active !== undefined) input.is_active = body.is_active;

  const result = await updateRule(db, companyId, ruleId, input, user.id, user.email, ip);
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

  // Rule ID from query param or body
  let ruleId = url.searchParams.get('id');
  if (!ruleId) {
    try {
      const body = await request.json();
      ruleId = body.id || body.rule_id;
    } catch {
      // No body
    }
  }

  if (!ruleId) return json({ error: 'id is required.' }, 400);

  const result = await deleteRule(db, companyId, ruleId, user.id, user.email, ip);
  return json(result, result.success ? 200 : 400);
};
