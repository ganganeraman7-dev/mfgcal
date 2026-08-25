/**
 * Work Queue API — GET /workspace/api/my-work
 * ==============================================
 *
 * Phase 10.3: Public API layer that exposes the Work Queue Engine.
 *
 * This endpoint:
 *   - Validates request parameters
 *   - Resolves identity from authenticated session
 *   - Calls the Work Queue Engine with validated options
 *   - Returns a structured response envelope
 *
 * This endpoint NEVER:
 *   - Contains business logic
 *   - Contains SQL
 *   - Contains provider logic
 *   - Filters outside the engine
 *
 * Security:
 *   - Requires authenticated session (locals.user)
 *   - Requires company_id (user must belong to a workspace)
 *   - Identity resolved from session — never trusts client-supplied identity
 */
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { WorkQueueEngine } from '../../../lib/work-queue/work-queue-engine';
import { rfqProvider } from '../../../lib/work-queue/providers/rfq-provider';
import { projectProvider } from '../../../lib/work-queue/providers/project-provider';
import { approvalProvider } from '../../../lib/work-queue/providers/approval-provider';
import { resolveAccessType } from '../../../lib/rbac';
import type {
  WorkQueryContext,
  WorkQueryOptions,
  WorkItemSource,
  WorkSortField,
  WorkStatusFilter,
} from '../../../lib/work-queue/unified-work-item';

// ─── Validation Constants ─────────────────────────────────────────────────────

const VALID_SCOPES = ['user', 'team', 'department', 'company'] as const;
const VALID_SOURCES = ['all', 'rfq', 'project_activity', 'approval'] as const;
const VALID_STATUSES = ['active', 'overdue', 'due_today', 'due_this_week', 'blocked', 'waiting', 'submitted', 'all'] as const;
const VALID_PRIORITIES = ['critical', 'high', 'medium', 'low'] as const;
const VALID_SORTS = ['urgency', 'due_date', 'priority', 'age', 'project'] as const;
const VALID_DIRECTIONS = ['asc', 'desc'] as const;

const MIN_PAGE = 1;
const MAX_PAGE = 10000;
const MIN_PAGE_SIZE = 1;
const MAX_PAGE_SIZE = 100;
const DEFAULT_PAGE = 1;
const DEFAULT_PAGE_SIZE = 25;

const ENGINE_VERSION = '1.0';

// ─── Parameter Validation ─────────────────────────────────────────────────────

interface ValidationError {
  field: string;
  message: string;
  value: string | null;
}

function validateParams(url: URL): { options: WorkQueryOptions; scope: string; errors: ValidationError[] } {
  const errors: ValidationError[] = [];
  const options: WorkQueryOptions = {};

  // scope (determines engine context scope, default 'user')
  const scopeParam = url.searchParams.get('scope');
  let scope = 'user';
  if (scopeParam !== null) {
    if (!VALID_SCOPES.includes(scopeParam as any)) {
      errors.push({ field: 'scope', message: `Invalid scope. Must be one of: ${VALID_SCOPES.join(', ')}`, value: scopeParam });
    } else {
      scope = scopeParam;
    }
  }

  // source
  const sourceParam = url.searchParams.get('source');
  if (sourceParam !== null) {
    if (!VALID_SOURCES.includes(sourceParam as any)) {
      errors.push({ field: 'source', message: `Invalid source. Must be one of: ${VALID_SOURCES.join(', ')}`, value: sourceParam });
    } else {
      options.source = sourceParam as WorkItemSource | 'all';
    }
  }

  // status
  const statusParam = url.searchParams.get('status');
  if (statusParam !== null) {
    if (!VALID_STATUSES.includes(statusParam as any)) {
      errors.push({ field: 'status', message: `Invalid status. Must be one of: ${VALID_STATUSES.join(', ')}`, value: statusParam });
    } else {
      options.status = statusParam as WorkStatusFilter;
    }
  }

  // priority
  const priorityParam = url.searchParams.get('priority');
  if (priorityParam !== null) {
    if (!VALID_PRIORITIES.includes(priorityParam as any)) {
      errors.push({ field: 'priority', message: `Invalid priority. Must be one of: ${VALID_PRIORITIES.join(', ')}`, value: priorityParam });
    } else {
      options.priority = priorityParam as 'critical' | 'high' | 'medium' | 'low';
    }
  }

  // sort
  const sortParam = url.searchParams.get('sort');
  if (sortParam !== null) {
    if (!VALID_SORTS.includes(sortParam as any)) {
      errors.push({ field: 'sort', message: `Invalid sort. Must be one of: ${VALID_SORTS.join(', ')}`, value: sortParam });
    } else {
      options.sort = sortParam as WorkSortField;
    }
  }

  // direction
  const directionParam = url.searchParams.get('direction');
  if (directionParam !== null) {
    if (!VALID_DIRECTIONS.includes(directionParam as any)) {
      errors.push({ field: 'direction', message: `Invalid direction. Must be one of: ${VALID_DIRECTIONS.join(', ')}`, value: directionParam });
    } else {
      options.sort_dir = directionParam as 'asc' | 'desc';
    }
  }

  // page
  const pageParam = url.searchParams.get('page');
  if (pageParam !== null) {
    const page = parseInt(pageParam, 10);
    if (isNaN(page) || page < MIN_PAGE || page > MAX_PAGE || !Number.isInteger(Number(pageParam))) {
      errors.push({ field: 'page', message: `Invalid page. Must be an integer between ${MIN_PAGE} and ${MAX_PAGE}.`, value: pageParam });
    } else {
      options.page = page;
    }
  }

  // page_size
  const pageSizeParam = url.searchParams.get('page_size');
  if (pageSizeParam !== null) {
    const pageSize = parseInt(pageSizeParam, 10);
    if (isNaN(pageSize) || pageSize < MIN_PAGE_SIZE || pageSize > MAX_PAGE_SIZE || !Number.isInteger(Number(pageSizeParam))) {
      errors.push({ field: 'page_size', message: `Invalid page_size. Must be an integer between ${MIN_PAGE_SIZE} and ${MAX_PAGE_SIZE}.`, value: pageSizeParam });
    } else {
      options.per_page = pageSize;
    }
  }

  // search (free text, no validation beyond presence)
  const searchParam = url.searchParams.get('search');
  if (searchParam !== null && searchParam.trim().length > 0) {
    options.search = searchParam.trim();
  }

  // department (UUID or department_id, passed through)
  const departmentParam = url.searchParams.get('department');
  if (departmentParam !== null && departmentParam.trim().length > 0) {
    options.department_id = departmentParam.trim();
  }

  // project (UUID or project_id, passed through)
  const projectParam = url.searchParams.get('project');
  if (projectParam !== null && projectParam.trim().length > 0) {
    options.project_id = projectParam.trim();
  }

  return { options, scope, errors };
}

// ─── Engine Factory ───────────────────────────────────────────────────────────

/**
 * Create a fresh engine instance with registered providers.
 * Called per-request to ensure stateless execution.
 */
function createEngine(): WorkQueueEngine {
  const engine = new WorkQueueEngine();
  engine.registerProvider(rfqProvider);
  engine.registerProvider(projectProvider);
  engine.registerProvider(approvalProvider);
  return engine;
}

// ─── API Route Handler ────────────────────────────────────────────────────────

export const GET: APIRoute = async ({ locals, url }) => {
  // ─── Authentication ─────────────────────────────────────────────────
  const user = locals.user;
  if (!user) {
    return new Response(JSON.stringify({
      success: false,
      error: {
        code: 'UNAUTHORIZED',
        message: 'Authentication required. Please log in.',
      },
    }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  if (!user.company_id) {
    return new Response(JSON.stringify({
      success: false,
      error: {
        code: 'FORBIDDEN',
        message: 'You must belong to a workspace to access the work queue.',
      },
    }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // ─── Parameter Validation ───────────────────────────────────────────
  const { options, scope, errors } = validateParams(url);

  if (errors.length > 0) {
    return new Response(JSON.stringify({
      success: false,
      error: {
        code: 'INVALID_PARAMETERS',
        message: 'One or more request parameters are invalid.',
        details: errors,
      },
    }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // ─── Build Engine Context ───────────────────────────────────────────
  const db = env.DB;
  const accessType = resolveAccessType(user);

  // ─── Scope Authorization ────────────────────────────────────────────
  // Prevent department users from escalating scope to 'company' or
  // unauthorized visibility. Admin/management can use all scopes.
  const SCOPE_BY_ACCESS: Record<string, string[]> = {
    admin: ['user', 'team', 'department', 'company'],
    management: ['user', 'team', 'department', 'company'],
    business_development: ['user', 'team', 'department', 'company'],
    product_development: ['user', 'team', 'department'],
    customer_pricing: ['user', 'team', 'department'],
    manufacturing_engineering: ['user', 'team'],
    tool_engineering: ['user', 'team'],
    material: ['user', 'team'],
    sourcing: ['user', 'team'],
    read_only: ['user'],
  };
  const allowedScopes = SCOPE_BY_ACCESS[accessType] || ['user'];
  const effectiveScope = allowedScopes.includes(scope) ? scope : 'user';

  const context: WorkQueryContext = {
    scope: effectiveScope as WorkQueryContext['scope'],
    company_id: user.company_id,
    user_id: user.id,
    department_id: user.department || undefined,
    access_type: accessType,
    db,
  };

  // ─── Execute Engine ─────────────────────────────────────────────────
  try {
    const engine = createEngine();
    const result = await engine.execute(context, options);

    // ─── Build Response Envelope ────────────────────────────────────────
    const response = {
      success: true,
      data: {
        items: result.items,
        summary: result.summary,
        pagination: {
          page: result.pagination.page,
          page_size: result.pagination.per_page,
          total: result.pagination.total_items,
          total_pages: result.pagination.total_pages,
        },
        filters: {
          scope,
          source: options.source || 'all',
          status: options.status || 'active',
          sort: options.sort || 'urgency',
          direction: options.sort_dir || 'asc',
          ...(options.priority && { priority: options.priority }),
          ...(options.search && { search: options.search }),
          ...(options.department_id && { department: options.department_id }),
          ...(options.project_id && { project: options.project_id }),
        },
      },
      generated_at: new Date().toISOString(),
      engine_version: ENGINE_VERSION,
    };

    return new Response(JSON.stringify(response), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store, no-cache, must-revalidate, private',
      },
    });
  } catch (error: unknown) {
    // ─── Engine/Provider Failure ─────────────────────────────────────────
    const message = error instanceof Error ? error.message : 'Unknown engine failure';
    console.error('[Work Queue API] Engine failure:', message);

    return new Response(JSON.stringify({
      success: false,
      error: {
        code: 'ENGINE_FAILURE',
        message: 'Failed to load work items. Please try again.',
      },
    }), {
      status: 500,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      },
    });
  }
};
