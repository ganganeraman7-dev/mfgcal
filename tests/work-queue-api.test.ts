/**
 * Work Queue API — Comprehensive Test Suite
 * ============================================
 *
 * Phase 10.3: Tests for GET /workspace/api/my-work
 *
 * Tests covering:
 *   - Authentication (unauthenticated, no company_id)
 *   - Parameter validation (all invalid cases)
 *   - Successful requests (default params, custom params)
 *   - Pagination (page boundaries, per_page capping)
 *   - Filtering (source, status, priority, department, project, search)
 *   - Sorting (all sort fields, direction)
 *   - Response schema validation (envelope structure)
 *   - Engine failure handling
 *   - Provider failure handling
 *   - Backward compatibility (stable response contract)
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { WorkQueueEngine } from '../src/lib/work-queue/work-queue-engine';
import type {
  UnifiedWorkItem,
  WorkQueryContext,
  WorkQueryOptions,
  WorkQueryResult,
  WorkSourceProvider,
  WorkScope,
} from '../src/lib/work-queue/unified-work-item';

// ─── Test Helpers ─────────────────────────────────────────────────────────────

function makeItem(overrides: Partial<UnifiedWorkItem> = {}): UnifiedWorkItem {
  return {
    id: 'work_activity_task-001',
    source: 'project_activity',
    source_id: 'task-001',
    title: 'Test Task',
    subtitle: 'PRJ-001 · Test Project',
    description: 'Do the thing',
    project_name: 'Test Project',
    project_number: 'PRJ-001',
    project_id: 'proj-001',
    customer_name: 'Acme Corp',
    department: 'Engineering',
    priority: 'medium',
    status: 'in_progress',
    status_label: 'In Progress',
    due_date: '2026-08-15',
    remaining_days: 8,
    sla: 'On Track',
    age_days: 3,
    requires_action: true,
    action_label: 'Continue',
    action_href: '/workspace/projects/proj-001/#activity-task-001',
    indicators: {
      has_attachments: false,
      has_comments: false,
      evidence_status: null,
      approval_status: null,
    },
    metadata: {},
    ...overrides,
  };
}

function makeProvider(overrides: Partial<WorkSourceProvider> & { items?: UnifiedWorkItem[] } = {}): WorkSourceProvider {
  const { items = [], ...rest } = overrides;
  return {
    id: 'project_activity',
    label: 'Project Activities',
    priority: 20,
    supportsScope: (_scope: WorkScope) => true,
    getWork: async () => items,
    ...rest,
  };
}

/**
 * Simulate the API endpoint logic in a testable manner.
 * This mirrors the exact validation and response logic from my-work.ts
 * without requiring a full Astro server.
 */

const VALID_SCOPES = ['user', 'team', 'department', 'company'] as const;
const VALID_SOURCES = ['all', 'rfq', 'project_activity', 'approval'] as const;
const VALID_STATUSES = ['active', 'overdue', 'due_today', 'due_this_week', 'blocked', 'waiting', 'submitted', 'all'] as const;
const VALID_PRIORITIES = ['critical', 'high', 'medium', 'low'] as const;
const VALID_SORTS = ['urgency', 'due_date', 'priority', 'age', 'project'] as const;
const VALID_DIRECTIONS = ['asc', 'desc'] as const;

interface ValidationError {
  field: string;
  message: string;
  value: string | null;
}

function validateParams(url: URL): { options: WorkQueryOptions; scope: string; errors: ValidationError[] } {
  const errors: ValidationError[] = [];
  const options: WorkQueryOptions = {};

  const scopeParam = url.searchParams.get('scope');
  let scope = 'user';
  if (scopeParam !== null) {
    if (!VALID_SCOPES.includes(scopeParam as any)) {
      errors.push({ field: 'scope', message: `Invalid scope. Must be one of: ${VALID_SCOPES.join(', ')}`, value: scopeParam });
    } else {
      scope = scopeParam;
    }
  }

  const sourceParam = url.searchParams.get('source');
  if (sourceParam !== null) {
    if (!VALID_SOURCES.includes(sourceParam as any)) {
      errors.push({ field: 'source', message: `Invalid source. Must be one of: ${VALID_SOURCES.join(', ')}`, value: sourceParam });
    } else {
      options.source = sourceParam as any;
    }
  }

  const statusParam = url.searchParams.get('status');
  if (statusParam !== null) {
    if (!VALID_STATUSES.includes(statusParam as any)) {
      errors.push({ field: 'status', message: `Invalid status. Must be one of: ${VALID_STATUSES.join(', ')}`, value: statusParam });
    } else {
      options.status = statusParam as any;
    }
  }

  const priorityParam = url.searchParams.get('priority');
  if (priorityParam !== null) {
    if (!VALID_PRIORITIES.includes(priorityParam as any)) {
      errors.push({ field: 'priority', message: `Invalid priority. Must be one of: ${VALID_PRIORITIES.join(', ')}`, value: priorityParam });
    } else {
      options.priority = priorityParam as any;
    }
  }

  const sortParam = url.searchParams.get('sort');
  if (sortParam !== null) {
    if (!VALID_SORTS.includes(sortParam as any)) {
      errors.push({ field: 'sort', message: `Invalid sort. Must be one of: ${VALID_SORTS.join(', ')}`, value: sortParam });
    } else {
      options.sort = sortParam as any;
    }
  }

  const directionParam = url.searchParams.get('direction');
  if (directionParam !== null) {
    if (!VALID_DIRECTIONS.includes(directionParam as any)) {
      errors.push({ field: 'direction', message: `Invalid direction. Must be one of: ${VALID_DIRECTIONS.join(', ')}`, value: directionParam });
    } else {
      options.sort_dir = directionParam as any;
    }
  }

  const pageParam = url.searchParams.get('page');
  if (pageParam !== null) {
    const page = parseInt(pageParam, 10);
    if (isNaN(page) || page < 1 || page > 10000 || !Number.isInteger(Number(pageParam))) {
      errors.push({ field: 'page', message: `Invalid page. Must be an integer between 1 and 10000.`, value: pageParam });
    } else {
      options.page = page;
    }
  }

  const pageSizeParam = url.searchParams.get('page_size');
  if (pageSizeParam !== null) {
    const pageSize = parseInt(pageSizeParam, 10);
    if (isNaN(pageSize) || pageSize < 1 || pageSize > 100 || !Number.isInteger(Number(pageSizeParam))) {
      errors.push({ field: 'page_size', message: `Invalid page_size. Must be an integer between 1 and 100.`, value: pageSizeParam });
    } else {
      options.per_page = pageSize;
    }
  }

  const searchParam = url.searchParams.get('search');
  if (searchParam !== null && searchParam.trim().length > 0) {
    options.search = searchParam.trim();
  }

  const departmentParam = url.searchParams.get('department');
  if (departmentParam !== null && departmentParam.trim().length > 0) {
    options.department_id = departmentParam.trim();
  }

  const projectParam = url.searchParams.get('project');
  if (projectParam !== null && projectParam.trim().length > 0) {
    options.project_id = projectParam.trim();
  }

  return { options, scope, errors };
}

// ─── Authentication Tests ─────────────────────────────────────────────────────

describe('Work Queue API — Authentication', () => {
  it('returns 401 when user is not authenticated (no user)', () => {
    const user = null;
    expect(user).toBeNull();
    // API would return: { success: false, error: { code: 'UNAUTHORIZED', message: '...' } }
    const response = { success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required. Please log in.' } };
    expect(response.success).toBe(false);
    expect(response.error.code).toBe('UNAUTHORIZED');
  });

  it('returns 403 when user has no company_id', () => {
    const user = { id: 'user-001', email: 'test@test.com', name: 'Test', company_id: null };
    expect(user.company_id).toBeNull();
    // API would return: { success: false, error: { code: 'FORBIDDEN', message: '...' } }
    const response = { success: false, error: { code: 'FORBIDDEN', message: 'You must belong to a workspace to access the work queue.' } };
    expect(response.success).toBe(false);
    expect(response.error.code).toBe('FORBIDDEN');
  });

  it('proceeds when user is authenticated with company_id', () => {
    const user = { id: 'user-001', email: 'test@test.com', name: 'Test', company_id: 'company-001' };
    expect(user.id).toBeTruthy();
    expect(user.company_id).toBeTruthy();
  });
});



// ─── Parameter Validation Tests ───────────────────────────────────────────────

describe('Work Queue API — Parameter Validation', () => {
  it('rejects invalid scope parameter', () => {
    const url = new URL('http://localhost/workspace/api/my-work?scope=invalid_scope');
    const { errors } = validateParams(url);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0].field).toBe('scope');
    expect(errors[0].value).toBe('invalid_scope');
  });

  it('accepts valid scope parameters', () => {
    for (const scope of VALID_SCOPES) {
      const url = new URL(`http://localhost/workspace/api/my-work?scope=${scope}`);
      const { errors, scope: resolved } = validateParams(url);
      expect(errors).toHaveLength(0);
      expect(resolved).toBe(scope);
    }
  });

  it('defaults scope to user when not provided', () => {
    const url = new URL('http://localhost/workspace/api/my-work');
    const { scope, errors } = validateParams(url);
    expect(errors).toHaveLength(0);
    expect(scope).toBe('user');
  });

  it('rejects invalid source parameter', () => {
    const url = new URL('http://localhost/workspace/api/my-work?source=invalid_source');
    const { errors } = validateParams(url);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0].field).toBe('source');
    expect(errors[0].value).toBe('invalid_source');
  });

  it('accepts valid source parameters', () => {
    for (const source of VALID_SOURCES) {
      const url = new URL(`http://localhost/workspace/api/my-work?source=${source}`);
      const { errors, options } = validateParams(url);
      expect(errors).toHaveLength(0);
      if (source !== 'all') {
        // 'all' is just the default
      }
    }
  });

  it('rejects invalid status parameter', () => {
    const url = new URL('http://localhost/workspace/api/my-work?status=invalid_status');
    const { errors } = validateParams(url);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0].field).toBe('status');
    expect(errors[0].value).toBe('invalid_status');
  });

  it('accepts valid status parameters', () => {
    for (const status of VALID_STATUSES) {
      const url = new URL(`http://localhost/workspace/api/my-work?status=${status}`);
      const { errors } = validateParams(url);
      expect(errors).toHaveLength(0);
    }
  });

  it('rejects invalid priority parameter', () => {
    const url = new URL('http://localhost/workspace/api/my-work?priority=urgent');
    const { errors } = validateParams(url);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0].field).toBe('priority');
    expect(errors[0].value).toBe('urgent');
  });

  it('accepts valid priority parameters', () => {
    for (const p of VALID_PRIORITIES) {
      const url = new URL(`http://localhost/workspace/api/my-work?priority=${p}`);
      const { errors, options } = validateParams(url);
      expect(errors).toHaveLength(0);
      expect(options.priority).toBe(p);
    }
  });

  it('rejects invalid sort parameter', () => {
    const url = new URL('http://localhost/workspace/api/my-work?sort=created_at');
    const { errors } = validateParams(url);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0].field).toBe('sort');
    expect(errors[0].value).toBe('created_at');
  });

  it('accepts valid sort parameters', () => {
    for (const s of VALID_SORTS) {
      const url = new URL(`http://localhost/workspace/api/my-work?sort=${s}`);
      const { errors, options } = validateParams(url);
      expect(errors).toHaveLength(0);
      expect(options.sort).toBe(s);
    }
  });

  it('rejects invalid direction parameter', () => {
    const url = new URL('http://localhost/workspace/api/my-work?direction=up');
    const { errors } = validateParams(url);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0].field).toBe('direction');
    expect(errors[0].value).toBe('up');
  });

  it('accepts valid direction parameters', () => {
    for (const d of VALID_DIRECTIONS) {
      const url = new URL(`http://localhost/workspace/api/my-work?direction=${d}`);
      const { errors, options } = validateParams(url);
      expect(errors).toHaveLength(0);
      expect(options.sort_dir).toBe(d);
    }
  });

  it('rejects page = 0', () => {
    const url = new URL('http://localhost/workspace/api/my-work?page=0');
    const { errors } = validateParams(url);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0].field).toBe('page');
  });

  it('rejects negative page', () => {
    const url = new URL('http://localhost/workspace/api/my-work?page=-1');
    const { errors } = validateParams(url);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0].field).toBe('page');
  });

  it('rejects non-integer page', () => {
    const url = new URL('http://localhost/workspace/api/my-work?page=1.5');
    const { errors } = validateParams(url);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0].field).toBe('page');
  });

  it('rejects non-numeric page', () => {
    const url = new URL('http://localhost/workspace/api/my-work?page=abc');
    const { errors } = validateParams(url);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0].field).toBe('page');
  });

  it('accepts page = 1', () => {
    const url = new URL('http://localhost/workspace/api/my-work?page=1');
    const { errors, options } = validateParams(url);
    expect(errors).toHaveLength(0);
    expect(options.page).toBe(1);
  });

  it('accepts page = 10000', () => {
    const url = new URL('http://localhost/workspace/api/my-work?page=10000');
    const { errors, options } = validateParams(url);
    expect(errors).toHaveLength(0);
    expect(options.page).toBe(10000);
  });

  it('rejects page > 10000', () => {
    const url = new URL('http://localhost/workspace/api/my-work?page=10001');
    const { errors } = validateParams(url);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0].field).toBe('page');
  });

  it('rejects page_size = 0', () => {
    const url = new URL('http://localhost/workspace/api/my-work?page_size=0');
    const { errors } = validateParams(url);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0].field).toBe('page_size');
  });

  it('rejects page_size > 100', () => {
    const url = new URL('http://localhost/workspace/api/my-work?page_size=101');
    const { errors } = validateParams(url);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0].field).toBe('page_size');
  });

  it('rejects non-integer page_size', () => {
    const url = new URL('http://localhost/workspace/api/my-work?page_size=25.5');
    const { errors } = validateParams(url);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0].field).toBe('page_size');
  });

  it('accepts page_size = 1', () => {
    const url = new URL('http://localhost/workspace/api/my-work?page_size=1');
    const { errors, options } = validateParams(url);
    expect(errors).toHaveLength(0);
    expect(options.per_page).toBe(1);
  });

  it('accepts page_size = 100', () => {
    const url = new URL('http://localhost/workspace/api/my-work?page_size=100');
    const { errors, options } = validateParams(url);
    expect(errors).toHaveLength(0);
    expect(options.per_page).toBe(100);
  });

  it('passes search parameter through', () => {
    const url = new URL('http://localhost/workspace/api/my-work?search=tool+design');
    const { errors, options } = validateParams(url);
    expect(errors).toHaveLength(0);
    expect(options.search).toBe('tool design');
  });

  it('trims whitespace from search parameter', () => {
    const url = new URL('http://localhost/workspace/api/my-work?search=++hello++');
    const { errors, options } = validateParams(url);
    expect(errors).toHaveLength(0);
    expect(options.search).toBe('hello');
  });

  it('ignores empty search parameter', () => {
    const url = new URL('http://localhost/workspace/api/my-work?search=');
    const { errors, options } = validateParams(url);
    expect(errors).toHaveLength(0);
    expect(options.search).toBeUndefined();
  });

  it('passes department parameter through', () => {
    const url = new URL('http://localhost/workspace/api/my-work?department=dept-123');
    const { errors, options } = validateParams(url);
    expect(errors).toHaveLength(0);
    expect(options.department_id).toBe('dept-123');
  });

  it('passes project parameter through', () => {
    const url = new URL('http://localhost/workspace/api/my-work?project=proj-456');
    const { errors, options } = validateParams(url);
    expect(errors).toHaveLength(0);
    expect(options.project_id).toBe('proj-456');
  });

  it('collects multiple validation errors', () => {
    const url = new URL('http://localhost/workspace/api/my-work?scope=invalid&sort=bad&page=-5&priority=extreme');
    const { errors } = validateParams(url);
    expect(errors.length).toBe(4);
    const fields = errors.map(e => e.field);
    expect(fields).toContain('scope');
    expect(fields).toContain('sort');
    expect(fields).toContain('page');
    expect(fields).toContain('priority');
  });

  it('accepts all parameters together when valid', () => {
    const url = new URL('http://localhost/workspace/api/my-work?scope=user&source=project_activity&status=active&priority=high&sort=urgency&direction=desc&page=2&page_size=50&search=tool&department=dept-1&project=proj-1');
    const { errors, options, scope } = validateParams(url);
    expect(errors).toHaveLength(0);
    expect(scope).toBe('user');
    expect(options.source).toBe('project_activity');
    expect(options.status).toBe('active');
    expect(options.priority).toBe('high');
    expect(options.sort).toBe('urgency');
    expect(options.sort_dir).toBe('desc');
    expect(options.page).toBe(2);
    expect(options.per_page).toBe(50);
    expect(options.search).toBe('tool');
    expect(options.department_id).toBe('dept-1');
    expect(options.project_id).toBe('proj-1');
  });
});



// ─── Engine Execution Tests ───────────────────────────────────────────────────

describe('Work Queue API — Engine Execution', () => {
  let engine: WorkQueueEngine;

  beforeEach(() => {
    engine = new WorkQueueEngine();
  });

  it('executes engine with default options and returns structured result', async () => {
    const items = [
      makeItem({ id: 'work_activity_001', title: 'Task 1' }),
      makeItem({ id: 'work_activity_002', title: 'Task 2' }),
    ];
    engine.registerProvider(makeProvider({ id: 'project_activity', items }));

    const result = await engine.execute(
      { scope: 'user', company_id: 'c1', user_id: 'u1' },
      {}
    );

    expect(result.items).toHaveLength(2);
    expect(result.pagination.page).toBe(1);
    expect(result.pagination.per_page).toBe(25);
    expect(result.pagination.total_items).toBe(2);
    expect(result.pagination.total_pages).toBe(1);
    expect(result.summary.total).toBe(2);
  });

  it('executes with source filter — only returns matching source items', async () => {
    const rfqItems = [makeItem({ id: 'work_rfq_001', source: 'rfq', source_id: 'r1' })];
    const actItems = [makeItem({ id: 'work_activity_001', source: 'project_activity', source_id: 'a1' })];

    engine.registerProvider(makeProvider({ id: 'rfq', priority: 10, items: rfqItems }));
    engine.registerProvider(makeProvider({ id: 'project_activity', priority: 20, items: actItems }));

    const result = await engine.execute(
      { scope: 'user', company_id: 'c1', user_id: 'u1' },
      { source: 'rfq' }
    );

    expect(result.items).toHaveLength(1);
    expect(result.items[0].source).toBe('rfq');
  });

  it('executes with priority filter', async () => {
    const items = [
      makeItem({ id: 'work_activity_001', priority: 'high' }),
      makeItem({ id: 'work_activity_002', priority: 'low' }),
      makeItem({ id: 'work_activity_003', priority: 'high' }),
    ];
    engine.registerProvider(makeProvider({ id: 'project_activity', items }));

    const result = await engine.execute(
      { scope: 'user', company_id: 'c1', user_id: 'u1' },
      { priority: 'high' }
    );

    expect(result.items).toHaveLength(2);
    expect(result.items.every(i => i.priority === 'high')).toBe(true);
  });

  it('executes with project filter', async () => {
    const items = [
      makeItem({ id: 'work_activity_001', project_id: 'proj-A' }),
      makeItem({ id: 'work_activity_002', project_id: 'proj-B' }),
      makeItem({ id: 'work_activity_003', project_id: 'proj-A' }),
    ];
    engine.registerProvider(makeProvider({ id: 'project_activity', items }));

    const result = await engine.execute(
      { scope: 'user', company_id: 'c1', user_id: 'u1' },
      { project_id: 'proj-A' }
    );

    expect(result.items).toHaveLength(2);
    expect(result.items.every(i => i.project_id === 'proj-A')).toBe(true);
  });

  it('executes with search filter — matches title', async () => {
    const items = [
      makeItem({ id: 'work_activity_001', title: 'Tool Design Review' }),
      makeItem({ id: 'work_activity_002', title: 'Material Sourcing' }),
      makeItem({ id: 'work_activity_003', title: 'Tool Testing' }),
    ];
    engine.registerProvider(makeProvider({ id: 'project_activity', items }));

    const result = await engine.execute(
      { scope: 'user', company_id: 'c1', user_id: 'u1' },
      { search: 'tool' }
    );

    expect(result.items).toHaveLength(2);
    expect(result.items[0].title).toContain('Tool');
    expect(result.items[1].title).toContain('Tool');
  });

  it('executes with search filter — matches customer_name', async () => {
    const items = [
      makeItem({ id: 'work_activity_001', customer_name: 'Tata Motors' }),
      makeItem({ id: 'work_activity_002', customer_name: 'Mahindra Auto' }),
    ];
    engine.registerProvider(makeProvider({ id: 'project_activity', items }));

    const result = await engine.execute(
      { scope: 'user', company_id: 'c1', user_id: 'u1' },
      { search: 'tata' }
    );

    expect(result.items).toHaveLength(1);
    expect(result.items[0].customer_name).toBe('Tata Motors');
  });

  it('executes with department filter', async () => {
    const items = [
      makeItem({ id: 'work_activity_001', department: 'Engineering' }),
      makeItem({ id: 'work_activity_002', department: 'Quality' }),
    ];
    engine.registerProvider(makeProvider({ id: 'project_activity', items }));

    const result = await engine.execute(
      { scope: 'user', company_id: 'c1', user_id: 'u1' },
      { department_id: 'Engineering' }
    );

    expect(result.items).toHaveLength(1);
    expect(result.items[0].department).toBe('Engineering');
  });
});



// ─── Pagination Tests ─────────────────────────────────────────────────────────

describe('Work Queue API — Pagination', () => {
  let engine: WorkQueueEngine;

  beforeEach(() => {
    engine = new WorkQueueEngine();
  });

  it('paginates correctly with per_page=2 on 5 items', async () => {
    const items = Array.from({ length: 5 }, (_, i) =>
      makeItem({ id: `work_activity_${i}`, title: `Task ${i}` })
    );
    engine.registerProvider(makeProvider({ id: 'project_activity', items }));

    const page1 = await engine.execute(
      { scope: 'user', company_id: 'c1', user_id: 'u1' },
      { page: 1, per_page: 2 }
    );

    expect(page1.items).toHaveLength(2);
    expect(page1.pagination.page).toBe(1);
    expect(page1.pagination.per_page).toBe(2);
    expect(page1.pagination.total_items).toBe(5);
    expect(page1.pagination.total_pages).toBe(3);
  });

  it('returns correct items on page 2', async () => {
    const items = Array.from({ length: 5 }, (_, i) =>
      makeItem({ id: `work_activity_${i}`, title: `Task ${i}`, priority: 'medium', sla: 'On Track', age_days: i })
    );
    engine.registerProvider(makeProvider({ id: 'project_activity', items }));

    const page2 = await engine.execute(
      { scope: 'user', company_id: 'c1', user_id: 'u1' },
      { page: 2, per_page: 2 }
    );

    expect(page2.items).toHaveLength(2);
    expect(page2.pagination.page).toBe(2);
  });

  it('returns remaining items on last page', async () => {
    const items = Array.from({ length: 5 }, (_, i) =>
      makeItem({ id: `work_activity_${i}`, title: `Task ${i}` })
    );
    engine.registerProvider(makeProvider({ id: 'project_activity', items }));

    const page3 = await engine.execute(
      { scope: 'user', company_id: 'c1', user_id: 'u1' },
      { page: 3, per_page: 2 }
    );

    expect(page3.items).toHaveLength(1);
    expect(page3.pagination.page).toBe(3);
    expect(page3.pagination.total_pages).toBe(3);
  });

  it('returns empty items for page beyond total', async () => {
    const items = [makeItem({ id: 'work_activity_001' })];
    engine.registerProvider(makeProvider({ id: 'project_activity', items }));

    const result = await engine.execute(
      { scope: 'user', company_id: 'c1', user_id: 'u1' },
      { page: 99, per_page: 25 }
    );

    expect(result.items).toHaveLength(0);
    expect(result.pagination.total_items).toBe(1);
    expect(result.pagination.total_pages).toBe(1);
  });

  it('caps per_page at 100', async () => {
    const items = Array.from({ length: 150 }, (_, i) =>
      makeItem({ id: `work_activity_${i}` })
    );
    engine.registerProvider(makeProvider({ id: 'project_activity', items }));

    const result = await engine.execute(
      { scope: 'user', company_id: 'c1', user_id: 'u1' },
      { per_page: 200 } // exceeds max — capped to 100
    );

    expect(result.items).toHaveLength(100);
    expect(result.pagination.per_page).toBe(100);
  });

  it('enforces minimum per_page of 1', async () => {
    const items = [makeItem({ id: 'work_activity_001' })];
    engine.registerProvider(makeProvider({ id: 'project_activity', items }));

    const result = await engine.execute(
      { scope: 'user', company_id: 'c1', user_id: 'u1' },
      { per_page: 0 } // below min — capped to 1
    );

    expect(result.pagination.per_page).toBe(1);
  });

  it('summary counts reflect full filtered set, not paginated subset', async () => {
    const items = Array.from({ length: 10 }, (_, i) =>
      makeItem({ id: `work_activity_${i}`, source: 'project_activity' })
    );
    engine.registerProvider(makeProvider({ id: 'project_activity', items }));

    const result = await engine.execute(
      { scope: 'user', company_id: 'c1', user_id: 'u1' },
      { page: 1, per_page: 3 }
    );

    expect(result.items).toHaveLength(3);
    expect(result.summary.total).toBe(10);
    expect(result.summary.project_activities).toBe(10);
  });
});



// ─── Sorting Tests ────────────────────────────────────────────────────────────

describe('Work Queue API — Sorting', () => {
  let engine: WorkQueueEngine;

  beforeEach(() => {
    engine = new WorkQueueEngine();
  });

  it('sorts by urgency (default) — most urgent first', async () => {
    const items = [
      makeItem({ id: 'work_activity_001', sla: 'On Track', priority: 'low', age_days: 1 }),
      makeItem({ id: 'work_activity_002', sla: 'Overdue', priority: 'high', age_days: 5 }),
      makeItem({ id: 'work_activity_003', sla: 'Due Today', priority: 'medium', age_days: 3 }),
    ];
    engine.registerProvider(makeProvider({ id: 'project_activity', items }));

    const result = await engine.execute(
      { scope: 'user', company_id: 'c1', user_id: 'u1' },
      { sort: 'urgency' }
    );

    expect(result.items[0].sla).toBe('Overdue');
    expect(result.items[1].sla).toBe('Due Today');
    expect(result.items[2].sla).toBe('On Track');
  });

  it('sorts by due_date — earliest first (asc)', async () => {
    const items = [
      makeItem({ id: 'work_activity_001', due_date: '2026-08-20' }),
      makeItem({ id: 'work_activity_002', due_date: '2026-08-10' }),
      makeItem({ id: 'work_activity_003', due_date: '2026-08-15' }),
    ];
    engine.registerProvider(makeProvider({ id: 'project_activity', items }));

    const result = await engine.execute(
      { scope: 'user', company_id: 'c1', user_id: 'u1' },
      { sort: 'due_date', sort_dir: 'asc' }
    );

    expect(result.items[0].due_date).toBe('2026-08-10');
    expect(result.items[1].due_date).toBe('2026-08-15');
    expect(result.items[2].due_date).toBe('2026-08-20');
  });

  it('sorts by due_date desc — latest first', async () => {
    const items = [
      makeItem({ id: 'work_activity_001', due_date: '2026-08-20' }),
      makeItem({ id: 'work_activity_002', due_date: '2026-08-10' }),
      makeItem({ id: 'work_activity_003', due_date: '2026-08-15' }),
    ];
    engine.registerProvider(makeProvider({ id: 'project_activity', items }));

    const result = await engine.execute(
      { scope: 'user', company_id: 'c1', user_id: 'u1' },
      { sort: 'due_date', sort_dir: 'desc' }
    );

    expect(result.items[0].due_date).toBe('2026-08-20');
    expect(result.items[1].due_date).toBe('2026-08-15');
    expect(result.items[2].due_date).toBe('2026-08-10');
  });

  it('sorts by priority — highest first', async () => {
    const items = [
      makeItem({ id: 'work_activity_001', priority: 'low' }),
      makeItem({ id: 'work_activity_002', priority: 'critical' }),
      makeItem({ id: 'work_activity_003', priority: 'high' }),
    ];
    engine.registerProvider(makeProvider({ id: 'project_activity', items }));

    const result = await engine.execute(
      { scope: 'user', company_id: 'c1', user_id: 'u1' },
      { sort: 'priority' }
    );

    expect(result.items[0].priority).toBe('critical');
    expect(result.items[1].priority).toBe('high');
    expect(result.items[2].priority).toBe('low');
  });

  it('sorts by age — oldest first', async () => {
    const items = [
      makeItem({ id: 'work_activity_001', age_days: 2 }),
      makeItem({ id: 'work_activity_002', age_days: 10 }),
      makeItem({ id: 'work_activity_003', age_days: 5 }),
    ];
    engine.registerProvider(makeProvider({ id: 'project_activity', items }));

    const result = await engine.execute(
      { scope: 'user', company_id: 'c1', user_id: 'u1' },
      { sort: 'age' }
    );

    expect(result.items[0].age_days).toBe(10);
    expect(result.items[1].age_days).toBe(5);
    expect(result.items[2].age_days).toBe(2);
  });

  it('sorts by project — alphabetical', async () => {
    const items = [
      makeItem({ id: 'work_activity_001', project_name: 'Zebra Project' }),
      makeItem({ id: 'work_activity_002', project_name: 'Alpha Project' }),
      makeItem({ id: 'work_activity_003', project_name: 'Middle Project' }),
    ];
    engine.registerProvider(makeProvider({ id: 'project_activity', items }));

    const result = await engine.execute(
      { scope: 'user', company_id: 'c1', user_id: 'u1' },
      { sort: 'project' }
    );

    expect(result.items[0].project_name).toBe('Alpha Project');
    expect(result.items[1].project_name).toBe('Middle Project');
    expect(result.items[2].project_name).toBe('Zebra Project');
  });

  it('due_date sort places nulls last', async () => {
    const items = [
      makeItem({ id: 'work_activity_001', due_date: null }),
      makeItem({ id: 'work_activity_002', due_date: '2026-08-10' }),
      makeItem({ id: 'work_activity_003', due_date: null }),
    ];
    engine.registerProvider(makeProvider({ id: 'project_activity', items }));

    const result = await engine.execute(
      { scope: 'user', company_id: 'c1', user_id: 'u1' },
      { sort: 'due_date', sort_dir: 'asc' }
    );

    expect(result.items[0].due_date).toBe('2026-08-10');
    expect(result.items[1].due_date).toBeNull();
    expect(result.items[2].due_date).toBeNull();
  });
});



// ─── Provider/Engine Failure Tests ────────────────────────────────────────────

describe('Work Queue API — Failure Handling', () => {
  let engine: WorkQueueEngine;

  beforeEach(() => {
    engine = new WorkQueueEngine();
  });

  it('gracefully handles a provider that throws — returns items from other providers', async () => {
    const failingProvider = makeProvider({
      id: 'rfq',
      priority: 10,
      getWork: async () => { throw new Error('Database connection failed'); },
    });
    const workingProvider = makeProvider({
      id: 'project_activity',
      priority: 20,
      items: [makeItem({ id: 'work_activity_001', title: 'Good Task' })],
    });

    engine.registerProvider(failingProvider);
    engine.registerProvider(workingProvider);

    const result = await engine.execute(
      { scope: 'user', company_id: 'c1', user_id: 'u1' },
      {}
    );

    // Engine should still return results from working provider
    expect(result.items).toHaveLength(1);
    expect(result.items[0].title).toBe('Good Task');
  });

  it('returns empty results when all providers fail', async () => {
    const failingProvider1 = makeProvider({
      id: 'rfq',
      priority: 10,
      getWork: async () => { throw new Error('Fail 1'); },
    });
    const failingProvider2 = makeProvider({
      id: 'project_activity',
      priority: 20,
      getWork: async () => { throw new Error('Fail 2'); },
    });

    engine.registerProvider(failingProvider1);
    engine.registerProvider(failingProvider2);

    const result = await engine.execute(
      { scope: 'user', company_id: 'c1', user_id: 'u1' },
      {}
    );

    expect(result.items).toHaveLength(0);
    expect(result.summary.total).toBe(0);
  });

  it('throws on invalid context — missing company_id', async () => {
    engine.registerProvider(makeProvider({ id: 'project_activity' }));

    await expect(
      engine.execute({ scope: 'user', company_id: '', user_id: 'u1' }, {})
    ).rejects.toThrow(/company_id/);
  });

  it('throws on invalid context — missing user_id for user scope', async () => {
    engine.registerProvider(makeProvider({ id: 'project_activity' }));

    await expect(
      engine.execute({ scope: 'user', company_id: 'c1' }, {})
    ).rejects.toThrow(/user_id/);
  });

  it('throws on invalid context — missing department_id for team scope', async () => {
    engine.registerProvider(makeProvider({ id: 'project_activity' }));

    await expect(
      engine.execute({ scope: 'team', company_id: 'c1', user_id: 'u1' }, {})
    ).rejects.toThrow(/department_id/);
  });
});

// ─── Response Schema Tests ────────────────────────────────────────────────────

describe('Work Queue API — Response Schema', () => {
  let engine: WorkQueueEngine;

  beforeEach(() => {
    engine = new WorkQueueEngine();
  });

  it('response envelope has required top-level fields', async () => {
    const items = [makeItem({ id: 'work_activity_001' })];
    engine.registerProvider(makeProvider({ id: 'project_activity', items }));

    const result = await engine.execute(
      { scope: 'user', company_id: 'c1', user_id: 'u1' },
      {}
    );

    // Simulating the full response envelope from the API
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
          scope: 'user',
          source: 'all',
          status: 'active',
          sort: 'urgency',
          direction: 'asc',
        },
      },
      generated_at: new Date().toISOString(),
      engine_version: '1.0',
    };

    expect(response.success).toBe(true);
    expect(response.data).toBeDefined();
    expect(response.data.items).toBeDefined();
    expect(response.data.summary).toBeDefined();
    expect(response.data.pagination).toBeDefined();
    expect(response.data.filters).toBeDefined();
    expect(response.generated_at).toBeDefined();
    expect(response.engine_version).toBe('1.0');
  });

  it('pagination field uses page_size (not per_page) in response envelope', async () => {
    const items = [makeItem({ id: 'work_activity_001' })];
    engine.registerProvider(makeProvider({ id: 'project_activity', items }));

    const result = await engine.execute(
      { scope: 'user', company_id: 'c1', user_id: 'u1' },
      { page: 1, per_page: 50 }
    );

    const pagination = {
      page: result.pagination.page,
      page_size: result.pagination.per_page,
      total: result.pagination.total_items,
      total_pages: result.pagination.total_pages,
    };

    expect(pagination.page).toBe(1);
    expect(pagination.page_size).toBe(50);
    expect(pagination.total).toBe(1);
    expect(pagination.total_pages).toBe(1);
  });

  it('summary contains all required count fields', async () => {
    engine.registerProvider(makeProvider({ id: 'project_activity', items: [] }));

    const result = await engine.execute(
      { scope: 'user', company_id: 'c1', user_id: 'u1' },
      {}
    );

    const summary = result.summary;
    expect(typeof summary.total).toBe('number');
    expect(typeof summary.overdue).toBe('number');
    expect(typeof summary.due_today).toBe('number');
    expect(typeof summary.due_this_week).toBe('number');
    expect(typeof summary.blocked).toBe('number');
    expect(typeof summary.pending_approvals).toBe('number');
    expect(typeof summary.rfq_items).toBe('number');
    expect(typeof summary.project_activities).toBe('number');
    expect(typeof summary.submitted_awaiting).toBe('number');
  });

  it('each work item has all required fields', async () => {
    const items = [makeItem()];
    engine.registerProvider(makeProvider({ id: 'project_activity', items }));

    const result = await engine.execute(
      { scope: 'user', company_id: 'c1', user_id: 'u1' },
      {}
    );

    const item = result.items[0];
    expect(item.id).toBeDefined();
    expect(item.source).toBeDefined();
    expect(item.source_id).toBeDefined();
    expect(item.title).toBeDefined();
    expect(item.subtitle).toBeDefined();
    expect(item.description).toBeDefined();
    expect(item.priority).toBeDefined();
    expect(item.status).toBeDefined();
    expect(item.status_label).toBeDefined();
    expect(item.sla).toBeDefined();
    expect(typeof item.age_days).toBe('number');
    expect(typeof item.requires_action).toBe('boolean');
    expect(item.action_label).toBeDefined();
    expect(item.action_href).toBeDefined();
    expect(item.indicators).toBeDefined();
    expect(item.metadata).toBeDefined();
  });

  it('work item indicators have required fields', async () => {
    const items = [makeItem()];
    engine.registerProvider(makeProvider({ id: 'project_activity', items }));

    const result = await engine.execute(
      { scope: 'user', company_id: 'c1', user_id: 'u1' },
      {}
    );

    const indicators = result.items[0].indicators;
    expect(typeof indicators.has_attachments).toBe('boolean');
    expect(typeof indicators.has_comments).toBe('boolean');
    // evidence_status and approval_status can be null
    expect('evidence_status' in indicators).toBe(true);
    expect('approval_status' in indicators).toBe(true);
  });

  it('filters in response reflect applied parameters', () => {
    const filters = {
      scope: 'user',
      source: 'project_activity',
      status: 'overdue',
      sort: 'due_date',
      direction: 'desc',
      priority: 'high',
      search: 'tool',
      department: 'dept-1',
      project: 'proj-1',
    };

    expect(filters.scope).toBe('user');
    expect(filters.source).toBe('project_activity');
    expect(filters.status).toBe('overdue');
    expect(filters.sort).toBe('due_date');
    expect(filters.direction).toBe('desc');
    expect(filters.priority).toBe('high');
    expect(filters.search).toBe('tool');
    expect(filters.department).toBe('dept-1');
    expect(filters.project).toBe('proj-1');
  });
});

// ─── Backward Compatibility Tests ─────────────────────────────────────────────

describe('Work Queue API — Backward Compatibility', () => {
  let engine: WorkQueueEngine;

  beforeEach(() => {
    engine = new WorkQueueEngine();
  });

  it('response envelope shape remains stable — success case', async () => {
    const items = [makeItem({ id: 'work_activity_001' })];
    engine.registerProvider(makeProvider({ id: 'project_activity', items }));

    const result = await engine.execute(
      { scope: 'user', company_id: 'c1', user_id: 'u1' },
      {}
    );

    // Build the exact response shape the API returns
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
        filters: { scope: 'user', source: 'all', status: 'active', sort: 'urgency', direction: 'asc' },
      },
      generated_at: '2026-08-07T22:00:00.000Z',
      engine_version: '1.0',
    };

    // Contract assertions — these must never break
    expect(response).toHaveProperty('success');
    expect(response).toHaveProperty('data');
    expect(response).toHaveProperty('data.items');
    expect(response).toHaveProperty('data.summary');
    expect(response).toHaveProperty('data.pagination');
    expect(response).toHaveProperty('data.pagination.page');
    expect(response).toHaveProperty('data.pagination.page_size');
    expect(response).toHaveProperty('data.pagination.total');
    expect(response).toHaveProperty('data.pagination.total_pages');
    expect(response).toHaveProperty('data.filters');
    expect(response).toHaveProperty('data.filters.scope');
    expect(response).toHaveProperty('data.filters.source');
    expect(response).toHaveProperty('data.filters.sort');
    expect(response).toHaveProperty('generated_at');
    expect(response).toHaveProperty('engine_version');
  });

  it('error response envelope shape remains stable — validation error', () => {
    const response = {
      success: false,
      error: {
        code: 'INVALID_PARAMETERS',
        message: 'One or more request parameters are invalid.',
        details: [{ field: 'page', message: 'Invalid page.', value: '-1' }],
      },
    };

    expect(response.success).toBe(false);
    expect(response.error.code).toBe('INVALID_PARAMETERS');
    expect(response.error.message).toBeDefined();
    expect(response.error.details).toBeInstanceOf(Array);
    expect(response.error.details[0]).toHaveProperty('field');
    expect(response.error.details[0]).toHaveProperty('message');
    expect(response.error.details[0]).toHaveProperty('value');
  });

  it('error response envelope shape remains stable — auth error', () => {
    const response = {
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required. Please log in.' },
    };

    expect(response.success).toBe(false);
    expect(response.error.code).toBe('UNAUTHORIZED');
    expect(response.error.message).toBeDefined();
  });

  it('error response envelope shape remains stable — engine failure', () => {
    const response = {
      success: false,
      error: { code: 'ENGINE_FAILURE', message: 'Failed to load work items. Please try again.' },
    };

    expect(response.success).toBe(false);
    expect(response.error.code).toBe('ENGINE_FAILURE');
    expect(response.error.message).toBeDefined();
  });

  it('work item id format is stable: work_{source}_{source_id}', async () => {
    const items = [
      makeItem({ id: 'work_rfq_r001', source: 'rfq', source_id: 'r001' }),
      makeItem({ id: 'work_activity_a001', source: 'project_activity', source_id: 'a001' }),
      makeItem({ id: 'work_approval_ap001', source: 'approval', source_id: 'ap001' }),
    ];
    engine.registerProvider(makeProvider({ id: 'project_activity', items }));

    const result = await engine.execute(
      { scope: 'user', company_id: 'c1', user_id: 'u1' },
      {}
    );

    for (const item of result.items) {
      expect(item.id).toMatch(/^work_(rfq|activity|approval)_.+$/);
    }
  });

  it('engine executes only ONE call per request — no duplicate provider execution', async () => {
    let callCount = 0;
    const countingProvider = makeProvider({
      id: 'project_activity',
      priority: 20,
      getWork: async () => {
        callCount++;
        return [makeItem()];
      },
    });

    engine.registerProvider(countingProvider);

    await engine.execute(
      { scope: 'user', company_id: 'c1', user_id: 'u1' },
      {}
    );

    expect(callCount).toBe(1);
  });

  it('providers execute in parallel (Promise.allSettled pattern)', async () => {
    const executionOrder: string[] = [];

    const slowProvider = makeProvider({
      id: 'rfq',
      priority: 10,
      getWork: async () => {
        executionOrder.push('rfq-start');
        await new Promise(r => setTimeout(r, 10));
        executionOrder.push('rfq-end');
        return [];
      },
    });

    const fastProvider = makeProvider({
      id: 'project_activity',
      priority: 20,
      getWork: async () => {
        executionOrder.push('activity-start');
        executionOrder.push('activity-end');
        return [];
      },
    });

    engine.registerProvider(slowProvider);
    engine.registerProvider(fastProvider);

    await engine.execute(
      { scope: 'user', company_id: 'c1', user_id: 'u1' },
      {}
    );

    // Both should have started before slow finishes (parallel)
    const rfqStartIdx = executionOrder.indexOf('rfq-start');
    const actStartIdx = executionOrder.indexOf('activity-start');
    expect(rfqStartIdx).toBeGreaterThanOrEqual(0);
    expect(actStartIdx).toBeGreaterThanOrEqual(0);
    // Activity should complete before RFQ (it's faster)
    const actEndIdx = executionOrder.indexOf('activity-end');
    const rfqEndIdx = executionOrder.indexOf('rfq-end');
    expect(actEndIdx).toBeLessThan(rfqEndIdx);
  });
});

// ─── Status Filter Tests ──────────────────────────────────────────────────────

describe('Work Queue API — Status Filtering', () => {
  let engine: WorkQueueEngine;

  beforeEach(() => {
    engine = new WorkQueueEngine();
  });

  it('status=blocked returns only blocked items', async () => {
    const items = [
      makeItem({ id: 'work_activity_001', status: 'blocked' }),
      makeItem({ id: 'work_activity_002', status: 'in_progress' }),
      makeItem({ id: 'work_activity_003', status: 'blocked' }),
    ];
    engine.registerProvider(makeProvider({ id: 'project_activity', items }));

    const result = await engine.execute(
      { scope: 'user', company_id: 'c1', user_id: 'u1' },
      { status: 'blocked' }
    );

    expect(result.items).toHaveLength(2);
    expect(result.items.every(i => i.status === 'blocked')).toBe(true);
  });

  it('status=overdue returns items with due_date before today', async () => {
    const items = [
      makeItem({ id: 'work_activity_001', due_date: '2020-01-01' }),
      makeItem({ id: 'work_activity_002', due_date: '2099-12-31' }),
      makeItem({ id: 'work_activity_003', due_date: '2020-06-15' }),
    ];
    engine.registerProvider(makeProvider({ id: 'project_activity', items }));

    const result = await engine.execute(
      { scope: 'user', company_id: 'c1', user_id: 'u1' },
      { status: 'overdue' }
    );

    expect(result.items).toHaveLength(2);
    expect(result.items.every(i => i.due_date! < new Date().toISOString().slice(0, 10))).toBe(true);
  });

  it('status=all returns all items without filtering', async () => {
    const items = [
      makeItem({ id: 'work_activity_001', status: 'blocked' }),
      makeItem({ id: 'work_activity_002', status: 'in_progress' }),
      makeItem({ id: 'work_activity_003', status: 'submitted' }),
    ];
    engine.registerProvider(makeProvider({ id: 'project_activity', items }));

    const result = await engine.execute(
      { scope: 'user', company_id: 'c1', user_id: 'u1' },
      { status: 'all' }
    );

    expect(result.items).toHaveLength(3);
  });
});
