/**
 * Template Task Dependencies — REST API Endpoint
 *
 * Phase 4: Dependency Engine API.
 * Supports GET, POST, PUT, DELETE operations.
 * All operations require admin permissions.
 * Company-scoped — all queries are isolated by company_id.
 *
 * Follows the same pattern as /workspace/api/calendars.ts
 *
 * IMPORTANT: This endpoint models dependencies ONLY.
 * - NO date calculations
 * - NO scheduling logic
 * - NO critical path calculations
 */
import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { isOwnerOrAdmin } from '../../../lib/rbac';
import { getClientIp } from '../../../lib/audit';
import {
  createDependency,
  getDependency,
  updateDependency,
  deleteDependency,
  archiveDependency,
  activateDependency,
  listDependencies,
  getPredecessors,
  getSuccessors,
  buildDependencyGraph,
  topologicalSort,
  validateGraph,
} from '../../../lib/dependency/dependency-service';
import type { ListDependenciesOptions, DependencySortField, SortDirection } from '../../../lib/dependency/types';

const json = (data: any, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

// ─── GET: List, get single, query predecessors/successors, graph ──────────────

export const GET: APIRoute = async ({ locals, url }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);
  if (!isOwnerOrAdmin(user.access_type || user.role)) {
    return json({ error: 'Forbidden. Admin access required.' }, 403);
  }

  const db = env.DB;
  const companyId = user.company_id;

  // ─── Single dependency by ID ─────────────────────────────────────────────
  const dependencyId = url.searchParams.get('id');
  if (dependencyId) {
    const result = await getDependency(db, companyId, dependencyId);
    if (!result.success) return json({ error: result.error }, 404);
    return json({ success: true, data: result.data });
  }

  // ─── Graph inspection ────────────────────────────────────────────────────
  const graphAction = url.searchParams.get('graph');
  if (graphAction) {
    const templateId = url.searchParams.get('template_id');
    if (!templateId) return json({ error: 'template_id is required for graph operations.' }, 400);

    switch (graphAction) {
      case 'build': {
        const result = await buildDependencyGraph(db, companyId, templateId);
        if (!result.success) return json({ error: result.error }, 400);
        // Serialize Map to plain object for JSON response
        const graph = result.data!;
        const nodesObj: Record<string, any> = {};
        for (const [key, node] of graph.nodes) {
          nodesObj[key] = node;
        }
        return json({
          success: true,
          data: {
            nodes: nodesObj,
            edges: graph.edges,
            taskIds: graph.taskIds,
            summary: {
              total_tasks: graph.taskIds.length,
              total_edges: graph.edges.length,
            },
          },
        });
      }
      case 'topological_sort': {
        const graphResult = await buildDependencyGraph(db, companyId, templateId);
        if (!graphResult.success) return json({ error: graphResult.error }, 400);
        const sortResult = topologicalSort(graphResult.data!);
        return json({ success: true, data: sortResult });
      }
      case 'validate': {
        const result = await validateGraph(db, companyId, templateId);
        if (!result.success) return json({ error: result.error }, 400);
        return json({ success: true, data: result.data });
      }
      default:
        return json({ error: `Unknown graph action: ${graphAction}. Valid: build, topological_sort, validate` }, 400);
    }
  }

  // ─── Predecessors / Successors ───────────────────────────────────────────
  const queryAction = url.searchParams.get('query');
  if (queryAction) {
    const templateId = url.searchParams.get('template_id');
    if (!templateId) return json({ error: 'template_id is required.' }, 400);
    const taskId = url.searchParams.get('task_id');
    if (!taskId) return json({ error: 'task_id is required.' }, 400);

    switch (queryAction) {
      case 'predecessors': {
        const result = await getPredecessors(db, companyId, templateId, taskId);
        return json({ success: true, data: result.data });
      }
      case 'successors': {
        const result = await getSuccessors(db, companyId, templateId, taskId);
        return json({ success: true, data: result.data });
      }
      default:
        return json({ error: `Unknown query action: ${queryAction}. Valid: predecessors, successors` }, 400);
    }
  }

  // ─── List dependencies for a template ────────────────────────────────────
  const templateId = url.searchParams.get('template_id');
  if (!templateId) {
    return json({ error: 'template_id is required for listing dependencies.' }, 400);
  }

  const options: ListDependenciesOptions = {};

  const predecessorTaskId = url.searchParams.get('predecessor_task_id');
  if (predecessorTaskId) options.predecessor_task_id = predecessorTaskId;

  const successorTaskId = url.searchParams.get('successor_task_id');
  if (successorTaskId) options.successor_task_id = successorTaskId;

  const dependencyType = url.searchParams.get('dependency_type');
  if (dependencyType) options.dependency_type = dependencyType as any;

  const isActive = url.searchParams.get('is_active');
  if (isActive === 'true') options.is_active = true;
  else if (isActive === 'false') options.is_active = false;

  const sortBy = url.searchParams.get('sort_by') as DependencySortField | null;
  if (sortBy) options.sort_by = sortBy;

  const sortDir = url.searchParams.get('sort_dir') as SortDirection | null;
  if (sortDir) options.sort_dir = sortDir;

  const page = url.searchParams.get('page');
  if (page) options.page = parseInt(page, 10);

  const perPage = url.searchParams.get('per_page');
  if (perPage) options.per_page = parseInt(perPage, 10);

  const result = await listDependencies(db, companyId, templateId, options);
  return json(result, result.success ? 200 : 400);
};

// ─── POST: Create dependency or perform actions ───────────────────────────────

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

  // ─── Action-based routing ────────────────────────────────────────────────
  if (action) {
    const depId = body.dependency_id || body.id;
    if (!depId) return json({ error: 'dependency_id is required.' }, 400);

    switch (action) {
      case 'archive': {
        const result = await archiveDependency(db, companyId, depId, user.id, user.email, ip);
        return json(result, result.success ? 200 : 400);
      }
      case 'activate': {
        const result = await activateDependency(db, companyId, depId, user.id, user.email, ip);
        return json(result, result.success ? 200 : 400);
      }
      case 'validate': {
        // Validate the entire graph for a template
        const templateId = body.template_id;
        if (!templateId) return json({ error: 'template_id is required for validation.' }, 400);
        const result = await validateGraph(db, companyId, templateId);
        return json(result, result.success ? 200 : 400);
      }
      default:
        return json({ error: `Unknown action: ${action}. Valid: archive, activate, validate` }, 400);
    }
  }

  // ─── Create new dependency ───────────────────────────────────────────────
  const templateId = body.template_id || body.project_template_id;
  if (!templateId) return json({ error: 'template_id is required.' }, 400);

  const result = await createDependency(db, companyId, templateId, {
    predecessor_task_id: body.predecessor_task_id,
    successor_task_id: body.successor_task_id,
    dependency_type: body.dependency_type,
    lag_days: body.lag_days,
  }, user.id, user.email, ip);

  if (!result.success) {
    const status = result.errors ? 422 : 400;
    return json(result, status);
  }

  return json(result, 201);
};

// ─── PUT: Update dependency ───────────────────────────────────────────────────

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

  const dependencyId = body.id || body.dependency_id;
  if (!dependencyId) return json({ error: 'id or dependency_id is required.' }, 400);

  const input: any = {};
  if (body.dependency_type !== undefined) input.dependency_type = body.dependency_type;
  if (body.lag_days !== undefined) input.lag_days = body.lag_days;

  const result = await updateDependency(db, companyId, dependencyId, input, user.id, user.email, ip);
  if (!result.success) {
    const status = result.errors ? 422 : 400;
    return json(result, status);
  }

  return json(result);
};

// ─── DELETE: Remove dependency ────────────────────────────────────────────────

export const DELETE: APIRoute = async ({ locals, request }) => {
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

  const dependencyId = body.id || body.dependency_id;
  if (!dependencyId) return json({ error: 'id or dependency_id is required.' }, 400);

  const result = await deleteDependency(db, companyId, dependencyId, user.id, user.email, ip);
  if (!result.success) return json(result, 400);

  return json(result);
};
