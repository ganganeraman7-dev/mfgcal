/**
 * Project Templates — REST API Endpoint
 *
 * Supports GET, POST, PUT, PATCH, DELETE operations.
 * All operations require admin permissions (settings resource).
 * Company-scoped — all queries are isolated by company_id.
 *
 * Follows the same pattern as /workspace/api/workflow.ts
 */
import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { isOwnerOrAdmin } from '../../../lib/rbac';
import { getClientIp } from '../../../lib/audit';
import {
  createProjectTemplate,
  getProjectTemplate,
  getDefaultProjectTemplate,
  listProjectTemplates,
  updateProjectTemplate,
  archiveProjectTemplate,
  activateProjectTemplate,
  deactivateProjectTemplate,
  restoreProjectTemplate,
  deleteProjectTemplate,
  setDefaultProjectTemplate,
} from '../../../lib/project/template-engine';
import type { ListProjectTemplatesOptions, ProjectTemplateSortField, SortDirection } from '../../../lib/project/types';

const json = (data: any, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

// ─── GET: List or get single template ─────────────────────────────────────────

export const GET: APIRoute = async ({ locals, url }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);
  if (!isOwnerOrAdmin(user.access_type || user.role)) {
    return json({ error: 'Forbidden. Admin access required.' }, 403);
  }

  const db = env.DB;
  const companyId = user.company_id;

  // Single template by ID
  const templateId = url.searchParams.get('id');
  if (templateId) {
    const template = await getProjectTemplate(db, companyId, templateId);
    if (!template) return json({ error: 'Template not found.' }, 404);
    return json({ success: true, data: template });
  }

  // Default template lookup
  if (url.searchParams.get('default') === 'true') {
    const template = await getDefaultProjectTemplate(db, companyId);
    return json({ success: true, data: template });
  }

  // List with filters
  const options: ListProjectTemplatesOptions = {};

  const search = url.searchParams.get('search') || url.searchParams.get('q');
  if (search) options.search = search;

  const isActive = url.searchParams.get('is_active');
  if (isActive === 'true') options.is_active = true;
  else if (isActive === 'false') options.is_active = false;

  const isDefault = url.searchParams.get('is_default');
  if (isDefault === 'true') options.is_default = true;
  else if (isDefault === 'false') options.is_default = false;

  const industryId = url.searchParams.get('industry_id');
  if (industryId) options.industry_id = industryId;

  const productTypeId = url.searchParams.get('product_type_id');
  if (productTypeId) options.product_type_id = productTypeId;

  const sortBy = url.searchParams.get('sort_by') as ProjectTemplateSortField | null;
  if (sortBy) options.sort_by = sortBy;

  const sortDir = url.searchParams.get('sort_dir') as SortDirection | null;
  if (sortDir) options.sort_dir = sortDir;

  const page = url.searchParams.get('page');
  if (page) options.page = parseInt(page, 10);

  const perPage = url.searchParams.get('per_page');
  if (perPage) options.per_page = parseInt(perPage, 10);

  const result = await listProjectTemplates(db, companyId, options);
  return json({ success: true, data: result });
};

// ─── POST: Create or perform actions ──────────────────────────────────────────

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

  // Action-based routing (for archive, activate, deactivate, restore, set_default, delete)
  if (action) {
    const templateId = body.template_id || body.id;
    if (!templateId) return json({ error: 'template_id is required.' }, 400);

    switch (action) {
      case 'archive': {
        const result = await archiveProjectTemplate(db, companyId, templateId, user.id, user.email, ip);
        return json(result, result.success ? 200 : 400);
      }
      case 'activate': {
        const result = await activateProjectTemplate(db, companyId, templateId, user.id, user.email, ip);
        return json(result, result.success ? 200 : 400);
      }
      case 'deactivate': {
        const result = await deactivateProjectTemplate(db, companyId, templateId, user.id, user.email, ip);
        return json(result, result.success ? 200 : 400);
      }
      case 'restore': {
        const result = await restoreProjectTemplate(db, companyId, templateId, user.id, user.email, ip);
        return json(result, result.success ? 200 : 400);
      }
      case 'set_default': {
        const result = await setDefaultProjectTemplate(db, companyId, templateId, user.id, user.email, ip);
        return json(result, result.success ? 200 : 400);
      }
      case 'delete': {
        const result = await deleteProjectTemplate(db, companyId, templateId, user.id, user.email, ip);
        return json(result, result.success ? 200 : 400);
      }
      default:
        return json({ error: `Unknown action: ${action}` }, 400);
    }
  }

  // No action = create new template
  const result = await createProjectTemplate(db, companyId, {
    template_code: body.template_code,
    template_name: body.template_name,
    description: body.description,
    industry_id: body.industry_id,
    product_type_id: body.product_type_id,
    default_project_duration_days: body.default_project_duration_days,
    is_default: body.is_default,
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

  const templateId = body.id || body.template_id;
  if (!templateId) return json({ error: 'id is required.' }, 400);

  const result = await updateProjectTemplate(db, companyId, templateId, {
    template_code: body.template_code,
    template_name: body.template_name,
    description: body.description,
    industry_id: body.industry_id,
    product_type_id: body.product_type_id,
    default_project_duration_days: body.default_project_duration_days,
    is_default: body.is_default,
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

  const templateId = body.id || body.template_id;
  if (!templateId) return json({ error: 'id is required.' }, 400);

  // Only include fields that are explicitly provided
  const input: any = {};
  if (body.template_code !== undefined) input.template_code = body.template_code;
  if (body.template_name !== undefined) input.template_name = body.template_name;
  if (body.description !== undefined) input.description = body.description;
  if (body.industry_id !== undefined) input.industry_id = body.industry_id;
  if (body.product_type_id !== undefined) input.product_type_id = body.product_type_id;
  if (body.default_project_duration_days !== undefined) input.default_project_duration_days = body.default_project_duration_days;
  if (body.is_default !== undefined) input.is_default = body.is_default;

  const result = await updateProjectTemplate(db, companyId, templateId, input, user.id, user.email, ip);
  return json(result, result.success ? 200 : 400);
};

// ─── DELETE: Logical delete (archive) ─────────────────────────────────────────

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

  // Template ID from query param or body
  let templateId = url.searchParams.get('id');
  if (!templateId) {
    try {
      const body = await request.json();
      templateId = body.id || body.template_id;
    } catch {
      // No body is fine — ID might be missing
    }
  }

  if (!templateId) return json({ error: 'id is required.' }, 400);

  // DELETE performs logical delete (archive). Use POST with action='delete' for hard delete.
  const result = await archiveProjectTemplate(db, companyId, templateId, user.id, user.email, ip);
  return json(result, result.success ? 200 : 400);
};
