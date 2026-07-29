/**
 * RFQ ↔ Project Template Mappings — REST API Endpoint
 *
 * Phase 2.3: Mapping between RFQ Workflow Templates and Project Templates.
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
  createMapping,
  getMappingWithNames,
  listMappings,
  updateMapping,
  deleteMapping,
  setDefaultMapping,
  suggestProjectTemplate,
  getAllSuggestionsForWorkflow,
  validateOverride,
} from '../../../lib/project/mapping-engine';
import type { ListMappingsOptions, MappingSortField, SortDirection } from '../../../lib/project/types';

const json = (data: any, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

// ─── GET: List mappings, get single, suggest, or validate override ────────────

export const GET: APIRoute = async ({ locals, url }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);
  if (!isOwnerOrAdmin(user.access_type || user.role)) {
    return json({ error: 'Forbidden. Admin access required.' }, 403);
  }

  const db = env.DB;
  const companyId = user.company_id;

  // Single mapping by ID
  const mappingId = url.searchParams.get('id');
  if (mappingId) {
    const mapping = await getMappingWithNames(db, companyId, mappingId);
    if (!mapping) return json({ error: 'Mapping not found.' }, 404);
    return json({ success: true, data: mapping });
  }

  // Auto-suggest: given a workflow template, suggest a project template
  const suggestFor = url.searchParams.get('suggest_for');
  if (suggestFor) {
    const suggestion = await suggestProjectTemplate(db, companyId, suggestFor);
    return json({ success: true, data: suggestion });
  }

  // All suggestions for a workflow template
  const allSuggestionsFor = url.searchParams.get('all_suggestions_for');
  if (allSuggestionsFor) {
    const suggestions = await getAllSuggestionsForWorkflow(db, companyId, allSuggestionsFor);
    return json({ success: true, data: suggestions });
  }

  // Validate override: check if a project template is valid for use
  const validateId = url.searchParams.get('validate_override');
  if (validateId) {
    const result = await validateOverride(db, companyId, validateId);
    return json(result, result.success ? 200 : 400);
  }

  // List with filters
  const options: ListMappingsOptions = {};

  const search = url.searchParams.get('search') || url.searchParams.get('q');
  if (search) options.search = search;

  const workflowTemplateId = url.searchParams.get('workflow_template_id');
  if (workflowTemplateId) options.workflow_template_id = workflowTemplateId;

  const projectTemplateId = url.searchParams.get('project_template_id');
  if (projectTemplateId) options.project_template_id = projectTemplateId;

  const isDefault = url.searchParams.get('is_default');
  if (isDefault === 'true') options.is_default = true;
  else if (isDefault === 'false') options.is_default = false;

  const sortBy = url.searchParams.get('sort_by') as MappingSortField | null;
  if (sortBy) options.sort_by = sortBy;

  const sortDir = url.searchParams.get('sort_dir') as SortDirection | null;
  if (sortDir) options.sort_dir = sortDir;

  const page = url.searchParams.get('page');
  if (page) options.page = parseInt(page, 10);

  const perPage = url.searchParams.get('per_page');
  if (perPage) options.per_page = parseInt(perPage, 10);

  const result = await listMappings(db, companyId, options);
  return json({ success: true, data: result });
};

// ─── POST: Create mapping or perform actions ──────────────────────────────────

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
    const id = body.mapping_id || body.id;
    if (!id) return json({ error: 'mapping_id is required.' }, 400);

    switch (action) {
      case 'set_default': {
        const result = await setDefaultMapping(db, companyId, id, user.id, user.email, ip);
        return json(result, result.success ? 200 : 400);
      }
      case 'delete': {
        const result = await deleteMapping(db, companyId, id, user.id, user.email, ip);
        return json(result, result.success ? 200 : 400);
      }
      default:
        return json({ error: `Unknown action: ${action}` }, 400);
    }
  }

  // No action = create new mapping
  const result = await createMapping(db, companyId, {
    workflow_template_id: body.workflow_template_id,
    project_template_id: body.project_template_id,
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

  const mappingId = body.id || body.mapping_id;
  if (!mappingId) return json({ error: 'id is required.' }, 400);

  const result = await updateMapping(db, companyId, mappingId, {
    workflow_template_id: body.workflow_template_id,
    project_template_id: body.project_template_id,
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

  const mappingId = body.id || body.mapping_id;
  if (!mappingId) return json({ error: 'id is required.' }, 400);

  // Only include fields that are explicitly provided
  const input: any = {};
  if (body.workflow_template_id !== undefined) input.workflow_template_id = body.workflow_template_id;
  if (body.project_template_id !== undefined) input.project_template_id = body.project_template_id;
  if (body.is_default !== undefined) input.is_default = body.is_default;

  const result = await updateMapping(db, companyId, mappingId, input, user.id, user.email, ip);
  return json(result, result.success ? 200 : 400);
};

// ─── DELETE: Remove mapping ───────────────────────────────────────────────────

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

  // Mapping ID from query param or body
  let mappingId = url.searchParams.get('id');
  if (!mappingId) {
    try {
      const body = await request.json();
      mappingId = body.id || body.mapping_id;
    } catch {
      // No body
    }
  }

  if (!mappingId) return json({ error: 'id is required.' }, 400);

  const result = await deleteMapping(db, companyId, mappingId, user.id, user.email, ip);
  return json(result, result.success ? 200 : 400);
};
