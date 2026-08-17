/**
 * Project Template Milestones — REST API Endpoint
 *
 * Phase 2.2: Milestone Template Engine API.
 * Supports GET, POST, PUT, PATCH, DELETE operations.
 * All operations require admin permissions (settings resource).
 * Company-scoped — all queries are isolated by company_id.
 *
 * Follows the same pattern as /workspace/api/project-templates.ts
 */
import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { isOwnerOrAdmin } from '../../../lib/rbac';
import { getClientIp } from '../../../lib/audit';
import {
  createMilestone,
  getMilestone,
  listMilestones,
  updateMilestone,
  archiveMilestone,
  activateMilestone,
  restoreMilestone,
  deleteMilestone,
  reorderMilestones,
  duplicateMilestone,
  copyMilestones,
  bulkArchiveMilestones,
  bulkActivateMilestones,
  bulkDeleteMilestones,
} from '../../../lib/project/milestone-engine';
import type { ListMilestonesOptions, MilestoneSortField, SortDirection } from '../../../lib/project/types';

const json = (data: any, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

// ─── GET: List milestones for a template or get a single milestone ────────────

export const GET: APIRoute = async ({ locals, url }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);
  if (!isOwnerOrAdmin(user.access_type || user.role)) {
    return json({ error: 'Forbidden. Admin access required.' }, 403);
  }

  const db = env.DB;
  const companyId = user.company_id;

  // Single milestone by ID
  const milestoneId = url.searchParams.get('id');
  if (milestoneId) {
    const milestone = await getMilestone(db, companyId, milestoneId);
    if (!milestone) return json({ error: 'Milestone not found.' }, 404);
    return json({ success: true, data: milestone });
  }

  // List milestones for a template
  const templateId = url.searchParams.get('template_id');
  if (!templateId) {
    return json({ error: 'template_id is required.' }, 400);
  }

  const options: ListMilestonesOptions = {};

  const search = url.searchParams.get('search') || url.searchParams.get('q');
  if (search) options.search = search;

  const isActive = url.searchParams.get('is_active');
  if (isActive === 'true') options.is_active = true;
  else if (isActive === 'false') options.is_active = false;

  const isRequired = url.searchParams.get('is_required');
  if (isRequired === 'true') options.is_required = true;
  else if (isRequired === 'false') options.is_required = false;

  const category = url.searchParams.get('category');
  if (category) options.category = category;

  const sortBy = url.searchParams.get('sort_by') as MilestoneSortField | null;
  if (sortBy) options.sort_by = sortBy;

  const sortDir = url.searchParams.get('sort_dir') as SortDirection | null;
  if (sortDir) options.sort_dir = sortDir;

  const page = url.searchParams.get('page');
  if (page) options.page = parseInt(page, 10);

  const perPage = url.searchParams.get('per_page');
  if (perPage) options.per_page = parseInt(perPage, 10);

  const result = await listMilestones(db, companyId, templateId, options);
  return json({ success: true, data: result });
};

// ─── POST: Create milestone or perform actions ────────────────────────────────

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
      case 'archive': {
        const id = body.milestone_id || body.id;
        if (!id) return json({ error: 'milestone_id is required.' }, 400);
        const result = await archiveMilestone(db, companyId, id, user.id, user.email, ip);
        return json(result, result.success ? 200 : 400);
      }
      case 'activate': {
        const id = body.milestone_id || body.id;
        if (!id) return json({ error: 'milestone_id is required.' }, 400);
        const result = await activateMilestone(db, companyId, id, user.id, user.email, ip);
        return json(result, result.success ? 200 : 400);
      }
      case 'restore': {
        const id = body.milestone_id || body.id;
        if (!id) return json({ error: 'milestone_id is required.' }, 400);
        const result = await restoreMilestone(db, companyId, id, user.id, user.email, ip);
        return json(result, result.success ? 200 : 400);
      }
      case 'delete': {
        const id = body.milestone_id || body.id;
        if (!id) return json({ error: 'milestone_id is required.' }, 400);
        const result = await deleteMilestone(db, companyId, id, user.id, user.email, ip);
        return json(result, result.success ? 200 : 400);
      }
      case 'reorder': {
        const templateId = body.template_id;
        if (!templateId) return json({ error: 'template_id is required.' }, 400);
        if (!body.items || !Array.isArray(body.items)) return json({ error: 'items array is required.' }, 400);
        const result = await reorderMilestones(db, companyId, templateId, body.items, user.id, user.email, ip);
        return json(result, result.success ? 200 : 400);
      }
      case 'duplicate': {
        const templateId = body.template_id;
        if (!templateId) return json({ error: 'template_id is required.' }, 400);
        if (!body.source_id) return json({ error: 'source_id is required.' }, 400);
        if (!body.new_milestone_code) return json({ error: 'new_milestone_code is required.' }, 400);
        const result = await duplicateMilestone(db, companyId, templateId, {
          source_id: body.source_id,
          new_milestone_code: body.new_milestone_code,
          new_milestone_name: body.new_milestone_name,
        }, user.id, user.email, ip);
        return json(result, result.success ? 201 : 400);
      }
      case 'copy': {
        const targetTemplateId = body.target_template_id || body.template_id;
        if (!targetTemplateId) return json({ error: 'target_template_id is required.' }, 400);
        if (!body.source_template_id) return json({ error: 'source_template_id is required.' }, 400);
        if (!body.milestone_ids || !Array.isArray(body.milestone_ids)) return json({ error: 'milestone_ids array is required.' }, 400);
        const result = await copyMilestones(db, companyId, targetTemplateId, {
          source_template_id: body.source_template_id,
          milestone_ids: body.milestone_ids,
        }, user.id, user.email, ip);
        return json(result, result.success ? 201 : 400);
      }
      case 'bulk_archive': {
        if (!body.milestone_ids || !Array.isArray(body.milestone_ids)) return json({ error: 'milestone_ids array is required.' }, 400);
        const result = await bulkArchiveMilestones(db, companyId, { milestone_ids: body.milestone_ids }, user.id, user.email, ip);
        return json(result, result.success ? 200 : 400);
      }
      case 'bulk_activate': {
        if (!body.milestone_ids || !Array.isArray(body.milestone_ids)) return json({ error: 'milestone_ids array is required.' }, 400);
        const result = await bulkActivateMilestones(db, companyId, { milestone_ids: body.milestone_ids }, user.id, user.email, ip);
        return json(result, result.success ? 200 : 400);
      }
      case 'bulk_delete': {
        if (!body.milestone_ids || !Array.isArray(body.milestone_ids)) return json({ error: 'milestone_ids array is required.' }, 400);
        const result = await bulkDeleteMilestones(db, companyId, { milestone_ids: body.milestone_ids }, user.id, user.email, ip);
        return json(result, result.success ? 200 : 400);
      }
      default:
        return json({ error: `Unknown action: ${action}` }, 400);
    }
  }

  // No action = create new milestone
  const templateId = body.template_id || body.project_template_id;
  if (!templateId) return json({ error: 'template_id is required.' }, 400);

  const result = await createMilestone(db, companyId, templateId, {
    milestone_code: body.milestone_code,
    milestone_name: body.milestone_name,
    description: body.description,
    category: body.category,
    is_required: body.is_required,
    estimated_duration_days: body.estimated_duration_days,
    sequence_no: body.sequence_no,
    sort_order: body.sort_order,
    requires_approval: body.requires_approval,
    approval_department_id: body.approval_department_id,
    evidence_config: body.evidence_config,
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

  const milestoneId = body.id || body.milestone_id;
  if (!milestoneId) return json({ error: 'id is required.' }, 400);

  const result = await updateMilestone(db, companyId, milestoneId, {
    milestone_code: body.milestone_code,
    milestone_name: body.milestone_name,
    description: body.description,
    category: body.category,
    is_required: body.is_required,
    estimated_duration_days: body.estimated_duration_days,
    sequence_no: body.sequence_no,
    sort_order: body.sort_order,
    requires_approval: body.requires_approval,
    approval_department_id: body.approval_department_id,
    evidence_config: body.evidence_config,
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

  const milestoneId = body.id || body.milestone_id;
  if (!milestoneId) return json({ error: 'id is required.' }, 400);

  // Only include fields that are explicitly provided
  const input: any = {};
  if (body.milestone_code !== undefined) input.milestone_code = body.milestone_code;
  if (body.milestone_name !== undefined) input.milestone_name = body.milestone_name;
  if (body.description !== undefined) input.description = body.description;
  if (body.category !== undefined) input.category = body.category;
  if (body.is_required !== undefined) input.is_required = body.is_required;
  if (body.estimated_duration_days !== undefined) input.estimated_duration_days = body.estimated_duration_days;
  if (body.sequence_no !== undefined) input.sequence_no = body.sequence_no;
  if (body.sort_order !== undefined) input.sort_order = body.sort_order;
  if (body.requires_approval !== undefined) input.requires_approval = body.requires_approval;
  if (body.approval_department_id !== undefined) input.approval_department_id = body.approval_department_id;
  if (body.evidence_config !== undefined) input.evidence_config = body.evidence_config;

  const result = await updateMilestone(db, companyId, milestoneId, input, user.id, user.email, ip);
  return json(result, result.success ? 200 : 400);
};

// ─── DELETE: Archive milestone ────────────────────────────────────────────────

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

  // Milestone ID from query param or body
  let milestoneId = url.searchParams.get('id');
  if (!milestoneId) {
    try {
      const body = await request.json();
      milestoneId = body.id || body.milestone_id;
    } catch {
      // No body
    }
  }

  if (!milestoneId) return json({ error: 'id is required.' }, 400);

  // DELETE performs logical delete (archive). Use POST with action='delete' for hard delete.
  const result = await archiveMilestone(db, companyId, milestoneId, user.id, user.email, ip);
  return json(result, result.success ? 200 : 400);
};
