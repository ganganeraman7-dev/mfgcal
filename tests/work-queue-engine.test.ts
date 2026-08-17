/**
 * Work Queue Engine — Comprehensive Test Suite
 * ==============================================
 *
 * Tests covering:
 *   - Provider registration (register, duplicate prevention, priority ordering)
 *   - Execution ordering (parallel execution, graceful degradation)
 *   - Context validation (required fields per scope)
 *   - Aggregation (merging items from multiple providers)
 *   - Filtering (source, status, priority, project, department, search)
 *   - Sorting (urgency, due_date, priority, age, project)
 *   - Pagination (page boundaries, total counts, per_page capping)
 *   - Read-only guarantees (engine never mutates)
 *   - UnifiedWorkItem shape validation
 *   - Placeholder providers (empty array returns)
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { WorkQueueEngine } from '../src/lib/work-queue/work-queue-engine';
import { rfqProvider } from '../src/lib/work-queue/providers/rfq-provider';
import { projectProvider } from '../src/lib/work-queue/providers/project-provider';
import type {
  UnifiedWorkItem,
  WorkQueryContext,
  WorkSourceProvider,
  WorkScope,
} from '../src/lib/work-queue/unified-work-item';

// ─── Test Helpers ─────────────────────────────────────────────────────────────

function makeItem(overrides: Partial<UnifiedWorkItem> = {}): UnifiedWorkItem {
  return {
    id: 'work_test_001',
    source: 'project_activity',
    source_id: 'task-001',
    title: 'Test Task',
    subtitle: 'PRJ-001 · Test Project',
    description: 'Do the thing',
    project_name: 'Test Project',
    project_number: 'PRJ-001',
    project_id: 'proj-001',
    customer_name: 'Acme Corp',
    department: 'dept-engineering',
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

const BASE_CONTEXT: WorkQueryContext = {
  scope: 'user',
  company_id: 'company-001',
  user_id: 'user-001',
};

// ─── Provider Registration ────────────────────────────────────────────────────

describe('WorkQueueEngine — Provider Registration', () => {
  let engine: WorkQueueEngine;

  beforeEach(() => {
    engine = new WorkQueueEngine();
  });

  it('registers a provider successfully', () => {
    const provider = makeProvider({ id: 'rfq', label: 'RFQ Items', priority: 10 });
    engine.registerProvider(provider);
    expect(engine.hasProvider('rfq')).toBe(true);
  });

  it('returns registered providers via getProviders()', () => {
    const p1 = makeProvider({ id: 'rfq', priority: 10 });
    const p2 = makeProvider({ id: 'project_activity', priority: 20 });
    engine.registerProvider(p1);
    engine.registerProvider(p2);
    const providers = engine.getProviders();
    expect(providers).toHaveLength(2);
  });

  it('prevents duplicate provider registration', () => {
    const p1 = makeProvider({ id: 'rfq', priority: 10 });
    engine.registerProvider(p1);
    const p2 = makeProvider({ id: 'rfq', priority: 5 });
    expect(() => engine.registerProvider(p2)).toThrow(/already registered/);
  });

  it('returns providers sorted by priority (lowest first)', () => {
    const pHigh = makeProvider({ id: 'approval', priority: 30, label: 'Approvals' });
    const pLow = makeProvider({ id: 'rfq', priority: 10, label: 'RFQ' });
    const pMid = makeProvider({ id: 'project_activity', priority: 20, label: 'Activities' });
    engine.registerProvider(pHigh);
    engine.registerProvider(pLow);
    engine.registerProvider(pMid);
    const providers = engine.getProviders();
    expect(providers[0].id).toBe('rfq');
    expect(providers[1].id).toBe('project_activity');
    expect(providers[2].id).toBe('approval');
  });

  it('hasProvider returns false for unregistered provider', () => {
    expect(engine.hasProvider('rfq')).toBe(false);
  });

  it('allows registering all three source types', () => {
    engine.registerProvider(makeProvider({ id: 'rfq', priority: 10 }));
    engine.registerProvider(makeProvider({ id: 'project_activity', priority: 20 }));
    engine.registerProvider(makeProvider({ id: 'approval', priority: 30 }));
    expect(engine.getProviders()).toHaveLength(3);
  });
});


// ─── Context Validation ───────────────────────────────────────────────────────

describe('WorkQueueEngine — Context Validation', () => {
  let engine: WorkQueueEngine;

  beforeEach(() => {
    engine = new WorkQueueEngine();
    engine.registerProvider(makeProvider({ id: 'rfq', priority: 10 }));
  });

  it('throws if company_id is missing', async () => {
    await expect(
      engine.execute({ scope: 'user', company_id: '', user_id: 'u1' })
    ).rejects.toThrow(/company_id is required/);
  });

  it('throws if scope is missing', async () => {
    await expect(
      engine.execute({ scope: '' as any, company_id: 'c1', user_id: 'u1' })
    ).rejects.toThrow(/scope is required/);
  });

  it('throws if user_id missing for scope=user', async () => {
    await expect(
      engine.execute({ scope: 'user', company_id: 'c1' })
    ).rejects.toThrow(/user_id is required/);
  });

  it('throws if user_id missing for scope=approver', async () => {
    await expect(
      engine.execute({ scope: 'approver', company_id: 'c1' })
    ).rejects.toThrow(/user_id is required/);
  });

  it('throws if user_id missing for scope=external', async () => {
    await expect(
      engine.execute({ scope: 'external', company_id: 'c1' })
    ).rejects.toThrow(/user_id is required/);
  });

  it('throws if department_id missing for scope=team', async () => {
    await expect(
      engine.execute({ scope: 'team', company_id: 'c1', user_id: 'u1' })
    ).rejects.toThrow(/department_id is required/);
  });

  it('throws if department_id missing for scope=department', async () => {
    await expect(
      engine.execute({ scope: 'department', company_id: 'c1' })
    ).rejects.toThrow(/department_id is required/);
  });

  it('does NOT throw for scope=company with only company_id', async () => {
    const result = await engine.execute({ scope: 'company', company_id: 'c1' });
    expect(result.items).toEqual([]);
  });

  it('does NOT throw for scope=user with user_id + company_id', async () => {
    const result = await engine.execute(BASE_CONTEXT);
    expect(result.items).toEqual([]);
  });

  it('does NOT throw for scope=team with department_id', async () => {
    const result = await engine.execute({
      scope: 'team', company_id: 'c1', user_id: 'u1', department_id: 'd1',
    });
    expect(result.items).toEqual([]);
  });
});

// ─── Execution & Aggregation ──────────────────────────────────────────────────

describe('WorkQueueEngine — Execution & Aggregation', () => {
  let engine: WorkQueueEngine;

  beforeEach(() => {
    engine = new WorkQueueEngine();
  });

  it('returns empty result when no providers registered', async () => {
    const result = await engine.execute(BASE_CONTEXT);
    expect(result.items).toEqual([]);
    expect(result.pagination.total_items).toBe(0);
    expect(result.summary.total).toBe(0);
  });

  it('aggregates items from multiple providers', async () => {
    const rfqItem = makeItem({ id: 'work_rfq_001', source: 'rfq', source_id: 'rfq-001' });
    const actItem = makeItem({ id: 'work_activity_001', source: 'project_activity', source_id: 'task-001' });

    engine.registerProvider(makeProvider({ id: 'rfq', priority: 10, items: [rfqItem] }));
    engine.registerProvider(makeProvider({ id: 'project_activity', priority: 20, items: [actItem] }));

    const result = await engine.execute(BASE_CONTEXT);
    expect(result.items).toHaveLength(2);
    expect(result.pagination.total_items).toBe(2);
  });

  it('executes providers in parallel (graceful degradation on failure)', async () => {
    const goodItem = makeItem({ id: 'work_rfq_001', source: 'rfq' });
    engine.registerProvider(makeProvider({ id: 'rfq', priority: 10, items: [goodItem] }));
    engine.registerProvider({
      id: 'project_activity',
      label: 'Failing Provider',
      priority: 20,
      supportsScope: () => true,
      getWork: async () => { throw new Error('DB connection failed'); },
    });

    const result = await engine.execute(BASE_CONTEXT);
    // Should still return the successful provider's items
    expect(result.items).toHaveLength(1);
    expect(result.items[0].id).toBe('work_rfq_001');
  });

  it('skips providers that do not support the current scope', async () => {
    const rfqItem = makeItem({ id: 'work_rfq_001', source: 'rfq' });
    engine.registerProvider({
      id: 'rfq',
      label: 'RFQ',
      priority: 10,
      supportsScope: (scope) => scope !== 'external',
      getWork: async () => [rfqItem],
    });

    const result = await engine.execute({
      scope: 'external',
      company_id: 'c1',
      user_id: 'u1',
    });
    expect(result.items).toHaveLength(0);
  });

  it('filters providers by source option', async () => {
    const rfqItem = makeItem({ id: 'work_rfq_001', source: 'rfq' });
    const actItem = makeItem({ id: 'work_activity_001', source: 'project_activity' });

    engine.registerProvider(makeProvider({ id: 'rfq', priority: 10, items: [rfqItem] }));
    engine.registerProvider(makeProvider({ id: 'project_activity', priority: 20, items: [actItem] }));

    const result = await engine.execute(BASE_CONTEXT, { source: 'rfq' });
    expect(result.items).toHaveLength(1);
    expect(result.items[0].source).toBe('rfq');
  });

  it('returns all items when source=all', async () => {
    const rfqItem = makeItem({ id: 'work_rfq_001', source: 'rfq' });
    const actItem = makeItem({ id: 'work_activity_001', source: 'project_activity' });

    engine.registerProvider(makeProvider({ id: 'rfq', priority: 10, items: [rfqItem] }));
    engine.registerProvider(makeProvider({ id: 'project_activity', priority: 20, items: [actItem] }));

    const result = await engine.execute(BASE_CONTEXT, { source: 'all' });
    expect(result.items).toHaveLength(2);
  });
});


// ─── Filtering ────────────────────────────────────────────────────────────────

describe('WorkQueueEngine — Filtering', () => {
  let engine: WorkQueueEngine;

  const items: UnifiedWorkItem[] = [
    makeItem({ id: '1', source: 'rfq', priority: 'high', status: 'in_progress', due_date: '2026-08-01', project_id: 'p1', department: 'dept-a', customer_name: 'Tata Motors' }),
    makeItem({ id: '2', source: 'project_activity', priority: 'critical', status: 'blocked', due_date: '2026-08-07', project_id: 'p2', department: 'dept-b', title: 'Design Review' }),
    makeItem({ id: '3', source: 'approval', priority: 'medium', status: 'submitted', due_date: '2026-08-20', project_id: 'p1', department: 'dept-a', title: 'Approve FAI' }),
    makeItem({ id: '4', source: 'project_activity', priority: 'low', status: 'not_started', due_date: null, project_id: 'p3', department: 'dept-c', project_name: 'Widget Fabrication' }),
    makeItem({ id: '5', source: 'rfq', priority: 'high', status: 'waiting_customer', due_date: '2026-08-10', project_id: null, department: 'dept-a' }),
  ];

  beforeEach(() => {
    engine = new WorkQueueEngine();
    engine.registerProvider(makeProvider({ id: 'rfq', priority: 10, items: items.filter(i => i.source === 'rfq') }));
    engine.registerProvider(makeProvider({ id: 'project_activity', priority: 20, items: items.filter(i => i.source === 'project_activity') }));
    engine.registerProvider(makeProvider({ id: 'approval', priority: 30, items: items.filter(i => i.source === 'approval') }));
  });

  it('filters by source', async () => {
    const result = await engine.execute(BASE_CONTEXT, { source: 'approval' });
    expect(result.items).toHaveLength(1);
    expect(result.items[0].id).toBe('3');
  });

  it('filters by priority', async () => {
    const result = await engine.execute(BASE_CONTEXT, { priority: 'high' });
    expect(result.items).toHaveLength(2);
    expect(result.items.every(i => i.priority === 'high')).toBe(true);
  });

  it('filters by project_id', async () => {
    const result = await engine.execute(BASE_CONTEXT, { project_id: 'p1' });
    expect(result.items).toHaveLength(2);
    expect(result.items.every(i => i.project_id === 'p1')).toBe(true);
  });

  it('filters by department_id', async () => {
    const result = await engine.execute(BASE_CONTEXT, { department_id: 'dept-a' });
    expect(result.items).toHaveLength(3);
    expect(result.items.every(i => i.department === 'dept-a')).toBe(true);
  });

  it('filters by search term (case-insensitive, matches title)', async () => {
    const result = await engine.execute(BASE_CONTEXT, { search: 'design' });
    expect(result.items).toHaveLength(1);
    expect(result.items[0].id).toBe('2');
  });

  it('filters by search term (matches customer_name)', async () => {
    const result = await engine.execute(BASE_CONTEXT, { search: 'tata' });
    expect(result.items).toHaveLength(1);
    expect(result.items[0].id).toBe('1');
  });

  it('filters by search term (matches project_name)', async () => {
    const result = await engine.execute(BASE_CONTEXT, { search: 'widget' });
    expect(result.items).toHaveLength(1);
    expect(result.items[0].id).toBe('4');
  });

  it('empty search returns all items', async () => {
    const result = await engine.execute(BASE_CONTEXT, { search: '  ' });
    expect(result.items).toHaveLength(5);
  });

  it('status=blocked filters to blocked items only', async () => {
    const result = await engine.execute(BASE_CONTEXT, { status: 'blocked' });
    expect(result.items).toHaveLength(1);
    expect(result.items[0].status).toBe('blocked');
  });

  it('status=waiting filters to submitted + waiting_customer', async () => {
    const result = await engine.execute(BASE_CONTEXT, { status: 'waiting' });
    expect(result.items).toHaveLength(2);
  });

  it('status=submitted filters to submitted only', async () => {
    const result = await engine.execute(BASE_CONTEXT, { status: 'submitted' });
    expect(result.items).toHaveLength(1);
    expect(result.items[0].status).toBe('submitted');
  });

  it('status=all returns everything', async () => {
    const result = await engine.execute(BASE_CONTEXT, { status: 'all' });
    expect(result.items).toHaveLength(5);
  });

  it('combines multiple filters (source + priority)', async () => {
    const result = await engine.execute(BASE_CONTEXT, { source: 'rfq', priority: 'high' });
    expect(result.items).toHaveLength(2);
    expect(result.items.every(i => i.source === 'rfq' && i.priority === 'high')).toBe(true);
  });
});

// ─── Status Filter (Date-based) ──────────────────────────────────────────────

describe('WorkQueueEngine — Date-based Status Filters', () => {
  let engine: WorkQueueEngine;

  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const nextWeek = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const farFuture = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const items: UnifiedWorkItem[] = [
    makeItem({ id: '1', due_date: yesterday, status: 'in_progress' }),
    makeItem({ id: '2', due_date: today, status: 'in_progress' }),
    makeItem({ id: '3', due_date: tomorrow, status: 'in_progress' }),
    makeItem({ id: '4', due_date: nextWeek, status: 'in_progress' }),
    makeItem({ id: '5', due_date: farFuture, status: 'in_progress' }),
    makeItem({ id: '6', due_date: null, status: 'in_progress' }),
  ];

  beforeEach(() => {
    engine = new WorkQueueEngine();
    engine.registerProvider(makeProvider({ id: 'project_activity', priority: 20, items }));
  });

  it('status=overdue returns items with due_date < today', async () => {
    const result = await engine.execute(BASE_CONTEXT, { status: 'overdue' });
    expect(result.items).toHaveLength(1);
    expect(result.items[0].id).toBe('1');
  });

  it('status=due_today returns items with due_date = today', async () => {
    const result = await engine.execute(BASE_CONTEXT, { status: 'due_today' });
    expect(result.items).toHaveLength(1);
    expect(result.items[0].id).toBe('2');
  });

  it('status=due_this_week returns items within 7 days from today', async () => {
    const result = await engine.execute(BASE_CONTEXT, { status: 'due_this_week' });
    // today, tomorrow, nextWeek (5 days from now) should all be within 7 days
    const ids = result.items.map(i => i.id);
    expect(ids).toContain('2'); // today
    expect(ids).toContain('3'); // tomorrow
    expect(ids).toContain('4'); // next week (5 days)
    expect(ids).not.toContain('5'); // 30 days = too far
    expect(ids).not.toContain('6'); // null due_date
  });

  it('status=overdue excludes items with null due_date', async () => {
    const result = await engine.execute(BASE_CONTEXT, { status: 'overdue' });
    expect(result.items.every(i => i.due_date !== null)).toBe(true);
  });
});


// ─── Sorting ──────────────────────────────────────────────────────────────────

describe('WorkQueueEngine — Sorting', () => {
  let engine: WorkQueueEngine;

  beforeEach(() => {
    engine = new WorkQueueEngine();
  });

  it('sort=urgency: higher SLA weight appears first', async () => {
    const items = [
      makeItem({ id: '1', sla: 'On Track', priority: 'medium' }),
      makeItem({ id: '2', sla: 'Critical', priority: 'medium' }),
      makeItem({ id: '3', sla: 'Overdue', priority: 'medium' }),
    ];
    engine.registerProvider(makeProvider({ id: 'project_activity', priority: 20, items }));

    const result = await engine.execute(BASE_CONTEXT, { sort: 'urgency' });
    expect(result.items[0].id).toBe('2'); // Critical (weight 7)
    expect(result.items[1].id).toBe('3'); // Overdue (weight 6)
    expect(result.items[2].id).toBe('1'); // On Track (weight 0)
  });

  it('sort=urgency: same SLA, higher priority wins', async () => {
    const items = [
      makeItem({ id: '1', sla: 'Overdue', priority: 'low' }),
      makeItem({ id: '2', sla: 'Overdue', priority: 'critical' }),
      makeItem({ id: '3', sla: 'Overdue', priority: 'high' }),
    ];
    engine.registerProvider(makeProvider({ id: 'project_activity', priority: 20, items }));

    const result = await engine.execute(BASE_CONTEXT, { sort: 'urgency' });
    expect(result.items[0].id).toBe('2'); // critical
    expect(result.items[1].id).toBe('3'); // high
    expect(result.items[2].id).toBe('1'); // low
  });

  it('sort=urgency: approval items get priority over same-score non-approvals', async () => {
    const items = [
      makeItem({ id: '1', source: 'project_activity', sla: 'At Risk', priority: 'high', age_days: 5, due_date: '2026-08-10' }),
      makeItem({ id: '2', source: 'approval', sla: 'At Risk', priority: 'high', age_days: 5, due_date: '2026-08-10' }),
    ];
    engine.registerProvider(makeProvider({ id: 'project_activity', priority: 20, items: [items[0]] }));
    engine.registerProvider(makeProvider({ id: 'approval', priority: 30, items: [items[1]] }));

    const result = await engine.execute(BASE_CONTEXT, { sort: 'urgency' });
    expect(result.items[0].id).toBe('2'); // approval gets priority
  });

  it('sort=urgency: same SLA+priority, earlier due_date wins', async () => {
    const items = [
      makeItem({ id: '1', sla: 'On Track', priority: 'medium', due_date: '2026-08-20', age_days: 1 }),
      makeItem({ id: '2', sla: 'On Track', priority: 'medium', due_date: '2026-08-10', age_days: 1 }),
    ];
    engine.registerProvider(makeProvider({ id: 'project_activity', priority: 20, items }));

    const result = await engine.execute(BASE_CONTEXT, { sort: 'urgency' });
    expect(result.items[0].id).toBe('2'); // earlier due_date
  });

  it('sort=urgency: null due_date sorts after items with due_date', async () => {
    const items = [
      makeItem({ id: '1', sla: 'On Track', priority: 'medium', due_date: null, age_days: 1 }),
      makeItem({ id: '2', sla: 'On Track', priority: 'medium', due_date: '2026-08-10', age_days: 1 }),
    ];
    engine.registerProvider(makeProvider({ id: 'project_activity', priority: 20, items }));

    const result = await engine.execute(BASE_CONTEXT, { sort: 'urgency' });
    expect(result.items[0].id).toBe('2'); // has due_date
    expect(result.items[1].id).toBe('1'); // null due_date last
  });

  it('sort=due_date: earliest first (asc default)', async () => {
    const items = [
      makeItem({ id: '1', due_date: '2026-08-20' }),
      makeItem({ id: '2', due_date: '2026-08-05' }),
      makeItem({ id: '3', due_date: '2026-08-15' }),
      makeItem({ id: '4', due_date: null }),
    ];
    engine.registerProvider(makeProvider({ id: 'project_activity', priority: 20, items }));

    const result = await engine.execute(BASE_CONTEXT, { sort: 'due_date' });
    expect(result.items[0].id).toBe('2');
    expect(result.items[1].id).toBe('3');
    expect(result.items[2].id).toBe('1');
    expect(result.items[3].id).toBe('4'); // null last
  });

  it('sort=due_date desc: latest first', async () => {
    const items = [
      makeItem({ id: '1', due_date: '2026-08-20' }),
      makeItem({ id: '2', due_date: '2026-08-05' }),
      makeItem({ id: '3', due_date: null }),
    ];
    engine.registerProvider(makeProvider({ id: 'project_activity', priority: 20, items }));

    const result = await engine.execute(BASE_CONTEXT, { sort: 'due_date', sort_dir: 'desc' });
    expect(result.items[0].id).toBe('3'); // null (reversed from last to first)
    expect(result.items[1].id).toBe('1');
    expect(result.items[2].id).toBe('2');
  });

  it('sort=priority: highest priority first', async () => {
    const items = [
      makeItem({ id: '1', priority: 'low' }),
      makeItem({ id: '2', priority: 'critical' }),
      makeItem({ id: '3', priority: 'medium' }),
      makeItem({ id: '4', priority: 'high' }),
    ];
    engine.registerProvider(makeProvider({ id: 'project_activity', priority: 20, items }));

    const result = await engine.execute(BASE_CONTEXT, { sort: 'priority' });
    expect(result.items[0].id).toBe('2'); // critical
    expect(result.items[1].id).toBe('4'); // high
    expect(result.items[2].id).toBe('3'); // medium
    expect(result.items[3].id).toBe('1'); // low
  });

  it('sort=age: oldest first', async () => {
    const items = [
      makeItem({ id: '1', age_days: 2 }),
      makeItem({ id: '2', age_days: 15 }),
      makeItem({ id: '3', age_days: 7 }),
    ];
    engine.registerProvider(makeProvider({ id: 'project_activity', priority: 20, items }));

    const result = await engine.execute(BASE_CONTEXT, { sort: 'age' });
    expect(result.items[0].id).toBe('2'); // 15 days
    expect(result.items[1].id).toBe('3'); // 7 days
    expect(result.items[2].id).toBe('1'); // 2 days
  });

  it('sort=project: alphabetical by project_name', async () => {
    const items = [
      makeItem({ id: '1', project_name: 'Zebra Project' }),
      makeItem({ id: '2', project_name: 'Alpha Project' }),
      makeItem({ id: '3', project_name: 'Mango Project' }),
    ];
    engine.registerProvider(makeProvider({ id: 'project_activity', priority: 20, items }));

    const result = await engine.execute(BASE_CONTEXT, { sort: 'project' });
    expect(result.items[0].id).toBe('2'); // Alpha
    expect(result.items[1].id).toBe('3'); // Mango
    expect(result.items[2].id).toBe('1'); // Zebra
  });

  it('sort=project: items with null project_name group together', async () => {
    const items = [
      makeItem({ id: '1', project_name: 'Beta' }),
      makeItem({ id: '2', project_name: null }),
      makeItem({ id: '3', project_name: 'Alpha' }),
    ];
    engine.registerProvider(makeProvider({ id: 'project_activity', priority: 20, items }));

    const result = await engine.execute(BASE_CONTEXT, { sort: 'project' });
    // Empty string sorts before 'Alpha'
    expect(result.items[0].id).toBe('2'); // null → ''
    expect(result.items[1].id).toBe('3'); // Alpha
    expect(result.items[2].id).toBe('1'); // Beta
  });
});


// ─── Pagination ───────────────────────────────────────────────────────────────

describe('WorkQueueEngine — Pagination', () => {
  let engine: WorkQueueEngine;

  const items = Array.from({ length: 60 }, (_, i) =>
    makeItem({ id: `item-${String(i + 1).padStart(3, '0')}`, age_days: 60 - i })
  );

  beforeEach(() => {
    engine = new WorkQueueEngine();
    engine.registerProvider(makeProvider({ id: 'project_activity', priority: 20, items }));
  });

  it('defaults to page=1, per_page=25', async () => {
    const result = await engine.execute(BASE_CONTEXT);
    expect(result.items).toHaveLength(25);
    expect(result.pagination.page).toBe(1);
    expect(result.pagination.per_page).toBe(25);
    expect(result.pagination.total_items).toBe(60);
    expect(result.pagination.total_pages).toBe(3);
  });

  it('returns correct items for page 2', async () => {
    const result = await engine.execute(BASE_CONTEXT, { page: 2, per_page: 25 });
    expect(result.items).toHaveLength(25);
    expect(result.pagination.page).toBe(2);
  });

  it('returns remaining items on last page', async () => {
    const result = await engine.execute(BASE_CONTEXT, { page: 3, per_page: 25 });
    expect(result.items).toHaveLength(10); // 60 - 50 = 10
    expect(result.pagination.page).toBe(3);
  });

  it('returns empty items for page beyond total', async () => {
    const result = await engine.execute(BASE_CONTEXT, { page: 10, per_page: 25 });
    expect(result.items).toHaveLength(0);
    expect(result.pagination.total_items).toBe(60);
  });

  it('caps per_page at 100', async () => {
    const result = await engine.execute(BASE_CONTEXT, { per_page: 500 });
    expect(result.pagination.per_page).toBe(100);
  });

  it('enforces per_page minimum of 1', async () => {
    const result = await engine.execute(BASE_CONTEXT, { per_page: 0 });
    expect(result.pagination.per_page).toBe(1);
  });

  it('enforces page minimum of 1', async () => {
    const result = await engine.execute(BASE_CONTEXT, { page: -5 });
    expect(result.pagination.page).toBe(1);
  });

  it('total_pages is at least 1 even with 0 items', async () => {
    const emptyEngine = new WorkQueueEngine();
    emptyEngine.registerProvider(makeProvider({ id: 'project_activity', priority: 20, items: [] }));
    const result = await emptyEngine.execute(BASE_CONTEXT);
    expect(result.pagination.total_pages).toBe(1);
  });

  it('custom per_page calculates total_pages correctly', async () => {
    const result = await engine.execute(BASE_CONTEXT, { per_page: 10 });
    expect(result.pagination.total_pages).toBe(6); // 60 / 10
    expect(result.items).toHaveLength(10);
  });

  it('summary reflects full filtered set, not paginated subset', async () => {
    const result = await engine.execute(BASE_CONTEXT, { page: 1, per_page: 5 });
    expect(result.items).toHaveLength(5);
    expect(result.summary.total).toBe(60); // full set count
  });
});

// ─── Read-Only Guarantees ─────────────────────────────────────────────────────

describe('WorkQueueEngine — Read-Only Guarantees', () => {
  it('engine has no mutation methods', () => {
    const engine = new WorkQueueEngine();
    const methods = Object.getOwnPropertyNames(Object.getPrototypeOf(engine));
    const mutationKeywords = ['approve', 'reject', 'submit', 'complete', 'update', 'delete', 'insert', 'create', 'remove', 'write', 'save'];
    for (const method of methods) {
      for (const keyword of mutationKeywords) {
        expect(method.toLowerCase()).not.toContain(keyword);
      }
    }
  });

  it('execute does not modify the original items array', async () => {
    const originalItems = [
      makeItem({ id: '1', priority: 'low' }),
      makeItem({ id: '2', priority: 'critical' }),
    ];
    const itemsCopy = JSON.parse(JSON.stringify(originalItems));

    const engine = new WorkQueueEngine();
    engine.registerProvider(makeProvider({ id: 'project_activity', priority: 20, items: originalItems }));

    await engine.execute(BASE_CONTEXT, { sort: 'priority' });
    // Original array should not be reordered
    expect(originalItems).toEqual(itemsCopy);
  });

  it('returned items are a new array (not a reference to internal state)', async () => {
    const items = [makeItem({ id: '1' })];
    const engine = new WorkQueueEngine();
    engine.registerProvider(makeProvider({ id: 'project_activity', priority: 20, items }));

    const result1 = await engine.execute(BASE_CONTEXT);
    const result2 = await engine.execute(BASE_CONTEXT);
    expect(result1.items).not.toBe(result2.items);
  });
});

// ─── UnifiedWorkItem Shape ────────────────────────────────────────────────────

describe('WorkQueueEngine — UnifiedWorkItem Shape', () => {
  it('makeItem produces a valid UnifiedWorkItem with all required fields', () => {
    const item = makeItem();
    // All required fields present
    expect(item.id).toBeDefined();
    expect(item.source).toBeDefined();
    expect(item.source_id).toBeDefined();
    expect(item.title).toBeDefined();
    expect(item.subtitle).toBeDefined();
    expect(item.description).toBeDefined();
    expect(typeof item.priority).toBe('string');
    expect(['critical', 'high', 'medium', 'low']).toContain(item.priority);
    expect(item.status).toBeDefined();
    expect(item.status_label).toBeDefined();
    expect(typeof item.age_days).toBe('number');
    expect(typeof item.requires_action).toBe('boolean');
    expect(item.action_label).toBeDefined();
    expect(item.action_href).toBeDefined();
    expect(item.indicators).toBeDefined();
    expect(item.metadata).toBeDefined();
  });

  it('UnifiedWorkItem supports all source types', () => {
    const rfq = makeItem({ id: 'work_rfq_1', source: 'rfq' });
    const activity = makeItem({ id: 'work_activity_1', source: 'project_activity' });
    const approval = makeItem({ id: 'work_approval_1', source: 'approval' });

    expect(rfq.source).toBe('rfq');
    expect(activity.source).toBe('project_activity');
    expect(approval.source).toBe('approval');
  });

  it('indicators fields are properly typed', () => {
    const item = makeItem({
      indicators: {
        has_attachments: true,
        has_comments: true,
        evidence_status: 'incomplete',
        approval_status: 'pending',
      },
    });
    expect(item.indicators.has_attachments).toBe(true);
    expect(item.indicators.has_comments).toBe(true);
    expect(item.indicators.evidence_status).toBe('incomplete');
    expect(item.indicators.approval_status).toBe('pending');
  });

  it('nullable fields accept null', () => {
    const item = makeItem({
      due_date: null,
      remaining_days: null,
      project_name: null,
      project_number: null,
      project_id: null,
      customer_name: null,
      department: null,
    });
    expect(item.due_date).toBeNull();
    expect(item.remaining_days).toBeNull();
    expect(item.project_name).toBeNull();
    expect(item.project_number).toBeNull();
    expect(item.project_id).toBeNull();
    expect(item.customer_name).toBeNull();
    expect(item.department).toBeNull();
  });
});

// ─── Placeholder Providers ────────────────────────────────────────────────────

describe('WorkQueueEngine — Placeholder Providers', () => {
  it('rfqProvider returns empty array', async () => {
    const items = await rfqProvider.getWork(BASE_CONTEXT);
    expect(items).toEqual([]);
  });

  it('rfqProvider has correct id and label', () => {
    expect(rfqProvider.id).toBe('rfq');
    expect(rfqProvider.label).toBe('RFQ Items');
    expect(rfqProvider.priority).toBe(10);
  });

  it('rfqProvider supports all scopes except external and approver', () => {
    expect(rfqProvider.supportsScope('user')).toBe(true);
    expect(rfqProvider.supportsScope('team')).toBe(true);
    expect(rfqProvider.supportsScope('department')).toBe(true);
    expect(rfqProvider.supportsScope('company')).toBe(true);
    expect(rfqProvider.supportsScope('approver')).toBe(false);
    expect(rfqProvider.supportsScope('external')).toBe(false);
  });

  it('projectProvider returns empty array', async () => {
    const items = await projectProvider.getWork(BASE_CONTEXT);
    expect(items).toEqual([]);
  });

  it('projectProvider has correct id and label', () => {
    expect(projectProvider.id).toBe('project_activity');
    expect(projectProvider.label).toBe('Project Activities');
    expect(projectProvider.priority).toBe(20);
  });

  it('projectProvider supports all scopes except approver', () => {
    expect(projectProvider.supportsScope('user')).toBe(true);
    expect(projectProvider.supportsScope('team')).toBe(true);
    expect(projectProvider.supportsScope('department')).toBe(true);
    expect(projectProvider.supportsScope('company')).toBe(true);
    expect(projectProvider.supportsScope('external')).toBe(true);
    expect(projectProvider.supportsScope('approver')).toBe(false);
  });

  it('placeholder providers integrate with engine (produce empty results)', async () => {
    const engine = new WorkQueueEngine();
    engine.registerProvider(rfqProvider);
    engine.registerProvider(projectProvider);

    const result = await engine.execute(BASE_CONTEXT);
    expect(result.items).toEqual([]);
    expect(result.pagination.total_items).toBe(0);
    expect(result.summary.total).toBe(0);
  });
});

// ─── Summary Computation ──────────────────────────────────────────────────────

describe('WorkQueueEngine — Summary Computation', () => {
  let engine: WorkQueueEngine;

  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  beforeEach(() => {
    engine = new WorkQueueEngine();
  });

  it('correctly counts items by source', async () => {
    const items = [
      makeItem({ id: '1', source: 'rfq' }),
      makeItem({ id: '2', source: 'rfq' }),
      makeItem({ id: '3', source: 'project_activity' }),
      makeItem({ id: '4', source: 'approval' }),
    ];
    engine.registerProvider(makeProvider({ id: 'rfq', priority: 10, items: items.filter(i => i.source === 'rfq') }));
    engine.registerProvider(makeProvider({ id: 'project_activity', priority: 20, items: items.filter(i => i.source === 'project_activity') }));
    engine.registerProvider(makeProvider({ id: 'approval', priority: 30, items: items.filter(i => i.source === 'approval') }));

    const result = await engine.execute(BASE_CONTEXT);
    expect(result.summary.rfq_items).toBe(2);
    expect(result.summary.project_activities).toBe(1);
    expect(result.summary.pending_approvals).toBe(1);
    expect(result.summary.total).toBe(4);
  });

  it('correctly counts overdue, due_today items', async () => {
    const items = [
      makeItem({ id: '1', due_date: yesterday, status: 'in_progress' }),
      makeItem({ id: '2', due_date: today, status: 'in_progress' }),
      makeItem({ id: '3', due_date: tomorrow, status: 'in_progress' }),
    ];
    engine.registerProvider(makeProvider({ id: 'project_activity', priority: 20, items }));

    const result = await engine.execute(BASE_CONTEXT);
    expect(result.summary.overdue).toBe(1);
    expect(result.summary.due_today).toBe(1);
  });

  it('correctly counts blocked and submitted_awaiting', async () => {
    const items = [
      makeItem({ id: '1', status: 'blocked' }),
      makeItem({ id: '2', status: 'blocked' }),
      makeItem({ id: '3', status: 'submitted' }),
      makeItem({ id: '4', status: 'in_progress' }),
    ];
    engine.registerProvider(makeProvider({ id: 'project_activity', priority: 20, items }));

    const result = await engine.execute(BASE_CONTEXT);
    expect(result.summary.blocked).toBe(2);
    expect(result.summary.submitted_awaiting).toBe(1);
  });
});
