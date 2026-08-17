/**
 * Work Queue Providers — Comprehensive Test Suite (Phase 10.2)
 * =============================================================
 *
 * Tests covering:
 *   - RFQ Provider: normalization, scope filtering, company isolation, SLA, action URLs
 *   - Project Provider: normalization, scope filtering, company isolation, SLA, remaining days,
 *     evidence indicators, action URLs
 *   - Permission filtering (both providers)
 *   - Parallel execution & provider failures (engine integration)
 *   - Backward compatibility (existing loadWorkQueue still works)
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { WorkQueueEngine } from '../src/lib/work-queue/work-queue-engine';
import { rfqProvider, normalizeRfqItem } from '../src/lib/work-queue/providers/rfq-provider';
import { projectProvider } from '../src/lib/work-queue/providers/project-provider';
import type {
  UnifiedWorkItem,
  WorkQueryContext,
  WorkSourceProvider,
  WorkScope,
} from '../src/lib/work-queue/unified-work-item';
import type { QueueItem, SlaBadge } from '../src/lib/work-queue';

// ─── Mock D1Database ──────────────────────────────────────────────────────────

interface MockQueryResult {
  results: any[];
}

class MockD1Database {
  private queries: Array<{ sql: string; binds: any[]; result: MockQueryResult }> = [];
  private defaultResult: MockQueryResult = { results: [] };
  public preparedStatements: Array<{ sql: string; binds: any[] }> = [];

  /**
   * Register a mock result for a query pattern.
   */
  onQuery(pattern: string, result: any[]): void {
    this.queries.push({ sql: pattern, binds: [], result: { results: result } });
  }

  /**
   * Set default result for all unmatched queries.
   */
  setDefault(results: any[]): void {
    this.defaultResult = { results };
  }

  prepare(sql: string) {
    const self = this;
    return {
      _sql: sql,
      _binds: [] as any[],
      bind(...args: any[]) {
        this._binds = args;
        self.preparedStatements.push({ sql: this._sql, binds: this._binds });
        return this;
      },
      async all<T>(): Promise<{ results: T[] }> {
        // Find matching query by pattern
        for (const q of self.queries) {
          if (sql.includes(q.sql) || q.sql === '*') {
            return q.result as any;
          }
        }
        return self.defaultResult as any;
      },
      async first<T>(): Promise<T | null> {
        for (const q of self.queries) {
          if (sql.includes(q.sql) || q.sql === '*') {
            return (q.result.results[0] || null) as T | null;
          }
        }
        return (self.defaultResult.results[0] || null) as T | null;
      },
      async run() {
        return { success: true };
      },
    };
  }
}

// ─── Test Data Factories ──────────────────────────────────────────────────────

function makeQueueItem(overrides: Partial<QueueItem> = {}): QueueItem {
  return {
    id: 'rfq-001',
    rfq_number: 'RFQ-2026-00451',
    customer_name: 'Tata Motors',
    project_name: 'Press Bracket Assembly',
    part_name: 'Bracket A',
    priority: 'high',
    status: 'reviewing',
    action_required: 'Start Product Development Review',
    days_in_department: 4,
    remaining_days: 3,
    target_date: '2026-08-10',
    sla: 'At Risk' as SlaBadge,
    estimated_value: 850000,
    currency_code: 'INR',
    has_unread_comments: false,
    has_attachments: true,
    revision_pending: false,
    waiting_customer: false,
    escalated: false,
    ...overrides,
  };
}

function makeActivityRow(overrides: any = {}): any {
  return {
    id: 'task-001',
    company_id: 'company-001',
    project_id: 'proj-001',
    task_code: 'TASK-003',
    task_name: 'Tool Design Review',
    description: 'Complete design review and upload CAD files',
    status: 'in_progress',
    priority: 'critical',
    planned_start: '2026-08-01',
    planned_finish: '2026-08-10',
    actual_start: '2026-08-02',
    progress_percentage: 60,
    assigned_user_id: 'user-001',
    assigned_department_id: 'dept-tool-eng',
    requires_approval: 0,
    category: 'design',
    updated_at: '2026-08-05T10:00:00Z',
    created_at: '2026-08-01T08:00:00Z',
    proj_id: 'proj-001',
    project_name: 'Progressive Tool Development',
    project_number: 'PRJ-2026-00125',
    project_status: 'active',
    customer_id: 'cust-001',
    customer_name: 'Mahindra Auto',
    department_name: 'Tool Engineering',
    ...overrides,
  };
}

// ─── RFQ Provider: Normalization ──────────────────────────────────────────────

describe('RFQ Provider — Normalization', () => {
  it('normalizes QueueItem to UnifiedWorkItem with correct structure', () => {
    const item = makeQueueItem();
    const result = normalizeRfqItem(item);

    expect(result.id).toBe('work_rfq_rfq-001');
    expect(result.source).toBe('rfq');
    expect(result.source_id).toBe('rfq-001');
    expect(result.title).toBe('RFQ-2026-00451');
    expect(result.subtitle).toBe('Bracket A');
    expect(result.description).toBe('Start Product Development Review');
    expect(result.project_name).toBe('Press Bracket Assembly');
    expect(result.project_number).toBeNull();
    expect(result.project_id).toBeNull();
    expect(result.customer_name).toBe('Tata Motors');
    expect(result.priority).toBe('high');
    expect(result.status).toBe('reviewing');
    expect(result.status_label).toBe('Start Product Development Review');
    expect(result.due_date).toBe('2026-08-10');
    expect(result.remaining_days).toBe(3);
    expect(result.sla).toBe('At Risk');
    expect(result.age_days).toBe(4);
    expect(result.requires_action).toBe(true);
    expect(result.action_label).toBe('Review');
    expect(result.action_href).toBe('/workspace/rfqs/rfq-001/');
  });

  it('populates indicators correctly', () => {
    const item = makeQueueItem({ has_attachments: true, has_unread_comments: true });
    const result = normalizeRfqItem(item);

    expect(result.indicators.has_attachments).toBe(true);
    expect(result.indicators.has_comments).toBe(true);
    expect(result.indicators.evidence_status).toBeNull();
    expect(result.indicators.approval_status).toBeNull();
  });

  it('populates metadata with RFQ-specific fields', () => {
    const item = makeQueueItem({ estimated_value: 1200000, currency_code: 'USD' });
    const result = normalizeRfqItem(item);

    expect(result.metadata.rfq_number).toBe('RFQ-2026-00451');
    expect(result.metadata.estimated_value).toBe(1200000);
    expect(result.metadata.currency_code).toBe('USD');
  });

  it('handles missing part_name — falls back to project_name in subtitle', () => {
    const item = makeQueueItem({ part_name: null });
    const result = normalizeRfqItem(item);
    expect(result.subtitle).toBe('Press Bracket Assembly');
  });

  it('handles missing part_name AND project_name — subtitle is empty string', () => {
    const item = makeQueueItem({ part_name: null, project_name: null });
    const result = normalizeRfqItem(item);
    expect(result.subtitle).toBe('');
  });

  it('normalizes invalid priority to medium', () => {
    const item = makeQueueItem({ priority: 'super_urgent' });
    const result = normalizeRfqItem(item);
    expect(result.priority).toBe('medium');
  });

  it('maps each known status to correct action_label', () => {
    const statuses: Record<string, string> = {
      reviewing: 'Review',
      consolidation: 'Consolidate',
      costing: 'Prepare Pricing',
      management_review: 'Approve',
      quote_ready: 'Generate Quote',
      quote_submitted: 'Record Decision',
      assigned: 'Start Review',
      in_progress: 'Continue Review',
    };

    for (const [status, expectedLabel] of Object.entries(statuses)) {
      const item = makeQueueItem({ status });
      const result = normalizeRfqItem(item);
      expect(result.action_label).toBe(expectedLabel);
    }
  });

  it('handles null target_date', () => {
    const item = makeQueueItem({ target_date: null, remaining_days: null });
    const result = normalizeRfqItem(item);
    expect(result.due_date).toBeNull();
    expect(result.remaining_days).toBeNull();
  });

  it('handles null customer_name', () => {
    const item = makeQueueItem({ customer_name: null });
    const result = normalizeRfqItem(item);
    expect(result.customer_name).toBeNull();
  });
});


// ─── RFQ Provider: Scope Support ──────────────────────────────────────────────

describe('RFQ Provider — Scope Support', () => {
  it('supports user scope', () => {
    expect(rfqProvider.supportsScope('user')).toBe(true);
  });

  it('supports team scope', () => {
    expect(rfqProvider.supportsScope('team')).toBe(true);
  });

  it('supports department scope', () => {
    expect(rfqProvider.supportsScope('department')).toBe(true);
  });

  it('supports company scope', () => {
    expect(rfqProvider.supportsScope('company')).toBe(true);
  });

  it('does NOT support external scope', () => {
    expect(rfqProvider.supportsScope('external')).toBe(false);
  });

  it('does NOT support approver scope', () => {
    expect(rfqProvider.supportsScope('approver')).toBe(false);
  });
});

// ─── RFQ Provider: Company Isolation & Permissions ────────────────────────────

describe('RFQ Provider — Company Isolation & Permissions', () => {
  it('returns empty array when db is not provided', async () => {
    const context: WorkQueryContext = {
      scope: 'user',
      company_id: 'company-001',
      user_id: 'user-001',
    };
    const result = await rfqProvider.getWork(context);
    expect(result).toEqual([]);
  });

  it('returns empty array when company_id is empty', async () => {
    const db = new MockD1Database();
    const context: WorkQueryContext = {
      scope: 'user',
      company_id: '',
      user_id: 'user-001',
      db: db as any,
    };
    const result = await rfqProvider.getWork(context);
    expect(result).toEqual([]);
  });

  it('gracefully handles database errors (returns empty array)', async () => {
    // Create a DB that throws on any query
    const throwingDb = {
      prepare() {
        return {
          bind() { return this; },
          async all() { throw new Error('DB connection failed'); },
          async first() { throw new Error('DB connection failed'); },
        };
      },
    };
    const context: WorkQueryContext = {
      scope: 'user',
      company_id: 'company-001',
      user_id: 'user-001',
      db: throwingDb as any,
    };
    const result = await rfqProvider.getWork(context);
    expect(result).toEqual([]);
  });

  it('has correct provider metadata', () => {
    expect(rfqProvider.id).toBe('rfq');
    expect(rfqProvider.label).toBe('RFQ Items');
    expect(rfqProvider.priority).toBe(10);
  });
});


// ─── Project Provider: Scope Support ──────────────────────────────────────────

describe('Project Provider — Scope Support', () => {
  it('supports user scope', () => {
    expect(projectProvider.supportsScope('user')).toBe(true);
  });

  it('supports team scope', () => {
    expect(projectProvider.supportsScope('team')).toBe(true);
  });

  it('supports department scope', () => {
    expect(projectProvider.supportsScope('department')).toBe(true);
  });

  it('supports company scope', () => {
    expect(projectProvider.supportsScope('company')).toBe(true);
  });

  it('supports external scope', () => {
    expect(projectProvider.supportsScope('external')).toBe(true);
  });

  it('does NOT support approver scope', () => {
    expect(projectProvider.supportsScope('approver')).toBe(false);
  });
});

// ─── Project Provider: Company Isolation ──────────────────────────────────────

describe('Project Provider — Company Isolation', () => {
  it('returns empty array when db is not provided', async () => {
    const context: WorkQueryContext = {
      scope: 'user',
      company_id: 'company-001',
      user_id: 'user-001',
    };
    const result = await projectProvider.getWork(context);
    expect(result).toEqual([]);
  });

  it('returns empty array when company_id is empty', async () => {
    const db = new MockD1Database();
    const context: WorkQueryContext = {
      scope: 'user',
      company_id: '',
      user_id: 'user-001',
      db: db as any,
    };
    const result = await projectProvider.getWork(context);
    expect(result).toEqual([]);
  });

  it('gracefully handles database errors (returns empty array)', async () => {
    const throwingDb = {
      prepare() {
        return {
          bind() { return this; },
          async all() { throw new Error('DB connection failed'); },
          async first() { throw new Error('DB connection failed'); },
        };
      },
    };
    const context: WorkQueryContext = {
      scope: 'user',
      company_id: 'company-001',
      user_id: 'user-001',
      db: throwingDb as any,
    };
    const result = await projectProvider.getWork(context);
    expect(result).toEqual([]);
  });

  it('has correct provider metadata', () => {
    expect(projectProvider.id).toBe('project_activity');
    expect(projectProvider.label).toBe('Project Activities');
    expect(projectProvider.priority).toBe(20);
  });
});

// ─── Project Provider: Query & Normalization ──────────────────────────────────

describe('Project Provider — Query & Normalization', () => {
  let db: MockD1Database;

  beforeEach(() => {
    db = new MockD1Database();
  });

  it('queries project_tasks and returns normalized UnifiedWorkItems', async () => {
    const row = makeActivityRow();
    db.onQuery('FROM project_tasks', [row]);
    db.onQuery('FROM activity_evidence_requirements', []);

    const context: WorkQueryContext = {
      scope: 'user',
      company_id: 'company-001',
      user_id: 'user-001',
      db: db as any,
    };

    const result = await projectProvider.getWork(context);
    expect(result).toHaveLength(1);

    const item = result[0];
    expect(item.id).toBe('work_activity_task-001');
    expect(item.source).toBe('project_activity');
    expect(item.source_id).toBe('task-001');
    expect(item.title).toBe('Tool Design Review');
    expect(item.subtitle).toBe('PRJ-2026-00125 · Progressive Tool Development');
    expect(item.project_name).toBe('Progressive Tool Development');
    expect(item.project_number).toBe('PRJ-2026-00125');
    expect(item.project_id).toBe('proj-001');
    expect(item.customer_name).toBe('Mahindra Auto');
    expect(item.department).toBe('Tool Engineering');
    expect(item.priority).toBe('critical');
    expect(item.status).toBe('in_progress');
    expect(item.status_label).toBe('In Progress');
    expect(item.action_label).toBe('Continue');
    expect(item.action_href).toBe('/workspace/projects/proj-001/activities/task-001/');
  });

  it('computes remaining_days from planned_finish', async () => {
    // Set a date in the future relative to IST today
    const futureDate = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
    const row = makeActivityRow({ planned_finish: futureDate });
    db.onQuery('FROM project_tasks', [row]);
    db.onQuery('FROM activity_evidence_requirements', []);

    const context: WorkQueryContext = {
      scope: 'user',
      company_id: 'company-001',
      user_id: 'user-001',
      db: db as any,
    };

    const result = await projectProvider.getWork(context);
    expect(result[0].remaining_days).toBeGreaterThanOrEqual(4);
    expect(result[0].remaining_days).toBeLessThanOrEqual(6);
  });

  it('computes negative remaining_days for overdue items', async () => {
    const pastDate = new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10);
    const row = makeActivityRow({ planned_finish: pastDate });
    db.onQuery('FROM project_tasks', [row]);
    db.onQuery('FROM activity_evidence_requirements', []);

    const context: WorkQueryContext = {
      scope: 'user',
      company_id: 'company-001',
      user_id: 'user-001',
      db: db as any,
    };

    const result = await projectProvider.getWork(context);
    expect(result[0].remaining_days).toBeLessThan(0);
    expect(result[0].sla).toMatch(/Overdue|Critical/);
  });

  it('handles null planned_finish gracefully', async () => {
    const row = makeActivityRow({ planned_finish: null });
    db.onQuery('FROM project_tasks', [row]);
    db.onQuery('FROM activity_evidence_requirements', []);

    const context: WorkQueryContext = {
      scope: 'user',
      company_id: 'company-001',
      user_id: 'user-001',
      db: db as any,
    };

    const result = await projectProvider.getWork(context);
    expect(result[0].due_date).toBeNull();
    expect(result[0].remaining_days).toBeNull();
    expect(result[0].sla).toBe('On Track');
  });

  it('normalizes invalid priority to medium', async () => {
    const row = makeActivityRow({ priority: 'urgent' });
    db.onQuery('FROM project_tasks', [row]);
    db.onQuery('FROM activity_evidence_requirements', []);

    const context: WorkQueryContext = {
      scope: 'user',
      company_id: 'company-001',
      user_id: 'user-001',
      db: db as any,
    };

    const result = await projectProvider.getWork(context);
    expect(result[0].priority).toBe('medium');
  });

  it('returns empty array when no active activities exist', async () => {
    db.onQuery('FROM project_tasks', []);

    const context: WorkQueryContext = {
      scope: 'user',
      company_id: 'company-001',
      user_id: 'user-001',
      db: db as any,
    };

    const result = await projectProvider.getWork(context);
    expect(result).toEqual([]);
  });
});


// ─── Project Provider: Evidence Indicators ────────────────────────────────────

describe('Project Provider — Evidence Indicators', () => {
  let db: MockD1Database;

  beforeEach(() => {
    db = new MockD1Database();
  });

  it('sets evidence_status to incomplete when requirements not satisfied', async () => {
    const row = makeActivityRow({ id: 'task-evid-1' });
    db.onQuery('FROM project_tasks', [row]);
    db.onQuery('FROM activity_evidence_requirements', [
      { task_id: 'task-evid-1', total: 3, required_total: 3, required_satisfied: 1 },
    ]);

    const context: WorkQueryContext = {
      scope: 'user',
      company_id: 'company-001',
      user_id: 'user-001',
      db: db as any,
    };

    const result = await projectProvider.getWork(context);
    expect(result[0].indicators.evidence_status).toBe('incomplete');
    expect(result[0].metadata.evidence_progress).toBe('1/3');
  });

  it('sets evidence_status to complete when all requirements satisfied', async () => {
    const row = makeActivityRow({ id: 'task-evid-2' });
    db.onQuery('FROM project_tasks', [row]);
    db.onQuery('FROM activity_evidence_requirements', [
      { task_id: 'task-evid-2', total: 3, required_total: 3, required_satisfied: 3 },
    ]);

    const context: WorkQueryContext = {
      scope: 'user',
      company_id: 'company-001',
      user_id: 'user-001',
      db: db as any,
    };

    const result = await projectProvider.getWork(context);
    expect(result[0].indicators.evidence_status).toBe('complete');
    expect(result[0].metadata.evidence_progress).toBe('3/3');
  });

  it('sets evidence_status to null when no evidence requirements exist', async () => {
    const row = makeActivityRow({ id: 'task-no-evid' });
    db.onQuery('FROM project_tasks', [row]);
    db.onQuery('FROM activity_evidence_requirements', []);

    const context: WorkQueryContext = {
      scope: 'user',
      company_id: 'company-001',
      user_id: 'user-001',
      db: db as any,
    };

    const result = await projectProvider.getWork(context);
    expect(result[0].indicators.evidence_status).toBeNull();
    expect(result[0].metadata.evidence_progress).toBeNull();
  });

  it('handles evidence query failure gracefully (indicators remain null)', async () => {
    const row = makeActivityRow();
    // Only register the main query, evidence query will hit default (empty)
    db.onQuery('FROM project_tasks', [row]);

    const context: WorkQueryContext = {
      scope: 'user',
      company_id: 'company-001',
      user_id: 'user-001',
      db: db as any,
    };

    const result = await projectProvider.getWork(context);
    expect(result[0].indicators.evidence_status).toBeNull();
  });
});

// ─── Project Provider: Status Mapping & Action Labels ─────────────────────────

describe('Project Provider — Status Mapping & Action Labels', () => {
  let db: MockD1Database;

  beforeEach(() => {
    db = new MockD1Database();
  });

  it('maps not_started to Start action', async () => {
    const row = makeActivityRow({ status: 'not_started' });
    db.onQuery('FROM project_tasks', [row]);
    db.onQuery('FROM activity_evidence_requirements', []);

    const context: WorkQueryContext = {
      scope: 'user', company_id: 'c1', user_id: 'u1', db: db as any,
    };

    const result = await projectProvider.getWork(context);
    expect(result[0].action_label).toBe('Start');
    expect(result[0].status_label).toBe('Not Started');
    expect(result[0].requires_action).toBe(true);
  });

  it('maps in_progress to Continue action', async () => {
    const row = makeActivityRow({ status: 'in_progress' });
    db.onQuery('FROM project_tasks', [row]);
    db.onQuery('FROM activity_evidence_requirements', []);

    const context: WorkQueryContext = {
      scope: 'user', company_id: 'c1', user_id: 'u1', db: db as any,
    };

    const result = await projectProvider.getWork(context);
    expect(result[0].action_label).toBe('Continue');
    expect(result[0].status_label).toBe('In Progress');
    expect(result[0].requires_action).toBe(true);
  });

  it('maps submitted to View action (requires_action = false)', async () => {
    const row = makeActivityRow({ status: 'submitted', requires_approval: 1 });
    db.onQuery('FROM project_tasks', [row]);
    db.onQuery('FROM activity_evidence_requirements', []);

    const context: WorkQueryContext = {
      scope: 'user', company_id: 'c1', user_id: 'u1', db: db as any,
    };

    const result = await projectProvider.getWork(context);
    expect(result[0].action_label).toBe('View');
    expect(result[0].status_label).toBe('Submitted for Approval');
    expect(result[0].requires_action).toBe(false);
    expect(result[0].indicators.approval_status).toBe('pending');
  });

  it('maps blocked to Resolve action', async () => {
    const row = makeActivityRow({ status: 'blocked' });
    db.onQuery('FROM project_tasks', [row]);
    db.onQuery('FROM activity_evidence_requirements', []);

    const context: WorkQueryContext = {
      scope: 'user', company_id: 'c1', user_id: 'u1', db: db as any,
    };

    const result = await projectProvider.getWork(context);
    expect(result[0].action_label).toBe('Resolve');
    expect(result[0].status_label).toBe('Blocked');
    expect(result[0].requires_action).toBe(true);
  });
});

// ─── Project Provider: Action URLs ────────────────────────────────────────────

describe('Project Provider — Action URLs', () => {
  let db: MockD1Database;

  beforeEach(() => {
    db = new MockD1Database();
  });

  it('builds action_href with project ID and activity route', async () => {
    const row = makeActivityRow({ id: 'act-xyz', proj_id: 'proj-abc' });
    db.onQuery('FROM project_tasks', [row]);
    db.onQuery('FROM activity_evidence_requirements', []);

    const context: WorkQueryContext = {
      scope: 'user', company_id: 'c1', user_id: 'u1', db: db as any,
    };

    const result = await projectProvider.getWork(context);
    expect(result[0].action_href).toBe('/workspace/projects/proj-abc/activities/act-xyz/');
  });
});


// ─── Project Provider: Scope Filtering (SQL Clause) ───────────────────────────

describe('Project Provider — Scope Filtering', () => {
  let db: MockD1Database;

  beforeEach(() => {
    db = new MockD1Database();
    db.setDefault([]);
  });

  it('user scope includes assigned_user_id in query', async () => {
    db.onQuery('FROM project_tasks', []);

    const context: WorkQueryContext = {
      scope: 'user',
      company_id: 'company-001',
      user_id: 'user-target',
      db: db as any,
    };

    await projectProvider.getWork(context);

    // Verify the prepared statement includes the user_id bind
    const mainQuery = db.preparedStatements.find(s => s.sql.includes('FROM project_tasks'));
    expect(mainQuery).toBeDefined();
    expect(mainQuery!.binds).toContain('user-target');
    expect(mainQuery!.binds).toContain('company-001');
  });

  it('team scope includes assigned_department_id in query', async () => {
    db.onQuery('FROM project_tasks', []);

    const context: WorkQueryContext = {
      scope: 'team',
      company_id: 'company-001',
      user_id: 'user-001',
      department_id: 'dept-tool-eng',
      db: db as any,
    };

    await projectProvider.getWork(context);

    const mainQuery = db.preparedStatements.find(s => s.sql.includes('FROM project_tasks'));
    expect(mainQuery).toBeDefined();
    expect(mainQuery!.binds).toContain('dept-tool-eng');
    expect(mainQuery!.binds).toContain('company-001');
  });

  it('department scope includes assigned_department_id in query', async () => {
    db.onQuery('FROM project_tasks', []);

    const context: WorkQueryContext = {
      scope: 'department',
      company_id: 'company-001',
      department_id: 'dept-quality',
      db: db as any,
    };

    await projectProvider.getWork(context);

    const mainQuery = db.preparedStatements.find(s => s.sql.includes('FROM project_tasks'));
    expect(mainQuery).toBeDefined();
    expect(mainQuery!.binds).toContain('dept-quality');
  });

  it('company scope only filters by company_id (no user/dept filter)', async () => {
    db.onQuery('FROM project_tasks', []);

    const context: WorkQueryContext = {
      scope: 'company',
      company_id: 'company-001',
      db: db as any,
    };

    await projectProvider.getWork(context);

    const mainQuery = db.preparedStatements.find(s => s.sql.includes('FROM project_tasks'));
    expect(mainQuery).toBeDefined();
    // Should have company_id + active statuses only (no user/dept)
    expect(mainQuery!.binds).toContain('company-001');
    expect(mainQuery!.binds).not.toContain('user-001');
  });

  it('external scope uses assigned_user_id (same as user)', async () => {
    db.onQuery('FROM project_tasks', []);

    const context: WorkQueryContext = {
      scope: 'external',
      company_id: 'company-001',
      user_id: 'external-user-001',
      db: db as any,
    };

    await projectProvider.getWork(context);

    const mainQuery = db.preparedStatements.find(s => s.sql.includes('FROM project_tasks'));
    expect(mainQuery).toBeDefined();
    expect(mainQuery!.binds).toContain('external-user-001');
  });

  it('always includes active statuses in query binds', async () => {
    db.onQuery('FROM project_tasks', []);

    const context: WorkQueryContext = {
      scope: 'user',
      company_id: 'company-001',
      user_id: 'user-001',
      db: db as any,
    };

    await projectProvider.getWork(context);

    const mainQuery = db.preparedStatements.find(s => s.sql.includes('FROM project_tasks'));
    expect(mainQuery).toBeDefined();
    // Active statuses should be in the binds
    expect(mainQuery!.binds).toContain('not_started');
    expect(mainQuery!.binds).toContain('in_progress');
    expect(mainQuery!.binds).toContain('submitted');
    expect(mainQuery!.binds).toContain('blocked');
  });
});

// ─── SLA Calculation Integration ──────────────────────────────────────────────

describe('Project Provider — SLA Calculation', () => {
  let db: MockD1Database;

  beforeEach(() => {
    db = new MockD1Database();
  });

  it('computes On Track for items with plenty of remaining days', async () => {
    const futureDate = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
    const row = makeActivityRow({ planned_finish: futureDate, priority: 'medium' });
    db.onQuery('FROM project_tasks', [row]);
    db.onQuery('FROM activity_evidence_requirements', []);

    const context: WorkQueryContext = {
      scope: 'user', company_id: 'c1', user_id: 'u1', db: db as any,
    };

    const result = await projectProvider.getWork(context);
    expect(result[0].sla).toBe('On Track');
  });

  it('computes At Risk for items 1-3 days away', async () => {
    const nearDate = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
    const row = makeActivityRow({ planned_finish: nearDate, priority: 'medium' });
    db.onQuery('FROM project_tasks', [row]);
    db.onQuery('FROM activity_evidence_requirements', []);

    const context: WorkQueryContext = {
      scope: 'user', company_id: 'c1', user_id: 'u1', db: db as any,
    };

    const result = await projectProvider.getWork(context);
    expect(result[0].sla).toBe('At Risk');
  });

  it('computes Due Tomorrow for items 1 day away', async () => {
    const tomorrowDate = new Date(Date.now() + 1 * 86400000).toISOString().slice(0, 10);
    const row = makeActivityRow({ planned_finish: tomorrowDate, priority: 'medium' });
    db.onQuery('FROM project_tasks', [row]);
    db.onQuery('FROM activity_evidence_requirements', []);

    const context: WorkQueryContext = {
      scope: 'user', company_id: 'c1', user_id: 'u1', db: db as any,
    };

    const result = await projectProvider.getWork(context);
    expect(result[0].sla).toBe('Due Tomorrow');
  });

  it('computes Overdue for items past due date', async () => {
    const pastDate = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10);
    const row = makeActivityRow({ planned_finish: pastDate, priority: 'medium' });
    db.onQuery('FROM project_tasks', [row]);
    db.onQuery('FROM activity_evidence_requirements', []);

    const context: WorkQueryContext = {
      scope: 'user', company_id: 'c1', user_id: 'u1', db: db as any,
    };

    const result = await projectProvider.getWork(context);
    expect(result[0].sla).toBe('Overdue');
  });

  it('computes Critical for critical priority items 8+ days overdue', async () => {
    const pastDate = new Date(Date.now() - 10 * 86400000).toISOString().slice(0, 10);
    const row = makeActivityRow({ planned_finish: pastDate, priority: 'critical' });
    db.onQuery('FROM project_tasks', [row]);
    db.onQuery('FROM activity_evidence_requirements', []);

    const context: WorkQueryContext = {
      scope: 'user', company_id: 'c1', user_id: 'u1', db: db as any,
    };

    const result = await projectProvider.getWork(context);
    expect(result[0].sla).toBe('Critical');
  });
});

// ─── Engine Integration: Parallel Execution ───────────────────────────────────

describe('Engine Integration — Parallel Execution with Real Providers', () => {
  it('executes both providers in parallel and merges results', async () => {
    const engine = new WorkQueueEngine();

    // Create mock providers that simulate real behavior
    const mockRfqProvider: WorkSourceProvider = {
      id: 'rfq',
      label: 'RFQ Items',
      priority: 10,
      supportsScope: (scope) => scope !== 'external' && scope !== 'approver',
      getWork: async () => [{
        id: 'work_rfq_001',
        source: 'rfq',
        source_id: 'rfq-001',
        title: 'RFQ-2026-00451',
        subtitle: 'Bracket A',
        description: 'Review',
        project_name: null,
        project_number: null,
        project_id: null,
        customer_name: 'Tata Motors',
        department: null,
        priority: 'high',
        status: 'reviewing',
        status_label: 'Awaiting Review',
        due_date: '2026-08-10',
        remaining_days: 3,
        sla: 'At Risk' as SlaBadge,
        age_days: 4,
        requires_action: true,
        action_label: 'Review',
        action_href: '/workspace/rfqs/rfq-001/',
        indicators: { has_attachments: false, has_comments: false, evidence_status: null, approval_status: null },
        metadata: { rfq_number: 'RFQ-2026-00451' },
      }],
    };

    const mockProjectProvider: WorkSourceProvider = {
      id: 'project_activity',
      label: 'Project Activities',
      priority: 20,
      supportsScope: (scope) => scope !== 'approver',
      getWork: async () => [{
        id: 'work_activity_001',
        source: 'project_activity',
        source_id: 'task-001',
        title: 'Tool Design Review',
        subtitle: 'PRJ-001 · Project',
        description: 'Continue',
        project_name: 'Project',
        project_number: 'PRJ-001',
        project_id: 'proj-001',
        customer_name: 'Mahindra',
        department: 'Tool Engineering',
        priority: 'critical',
        status: 'in_progress',
        status_label: 'In Progress',
        due_date: '2026-08-08',
        remaining_days: 1,
        sla: 'Due Tomorrow' as SlaBadge,
        age_days: 7,
        requires_action: true,
        action_label: 'Continue',
        action_href: '/workspace/projects/proj-001/activities/task-001/',
        indicators: { has_attachments: false, has_comments: false, evidence_status: 'incomplete' as const, approval_status: null },
        metadata: { task_code: 'TASK-003' },
      }],
    };

    engine.registerProvider(mockRfqProvider);
    engine.registerProvider(mockProjectProvider);

    const result = await engine.execute({
      scope: 'user',
      company_id: 'company-001',
      user_id: 'user-001',
    });

    expect(result.items).toHaveLength(2);
    expect(result.summary.rfq_items).toBe(1);
    expect(result.summary.project_activities).toBe(1);
    expect(result.pagination.total_items).toBe(2);
  });

  it('handles one provider failure gracefully', async () => {
    const engine = new WorkQueueEngine();

    const goodProvider: WorkSourceProvider = {
      id: 'rfq',
      label: 'RFQ',
      priority: 10,
      supportsScope: () => true,
      getWork: async () => [{
        id: 'work_rfq_001',
        source: 'rfq',
        source_id: 'rfq-001',
        title: 'RFQ-001',
        subtitle: '',
        description: 'Review',
        project_name: null,
        project_number: null,
        project_id: null,
        customer_name: null,
        department: null,
        priority: 'medium',
        status: 'reviewing',
        status_label: 'Review',
        due_date: null,
        remaining_days: null,
        sla: 'On Track' as SlaBadge,
        age_days: 1,
        requires_action: true,
        action_label: 'Open',
        action_href: '/workspace/rfqs/rfq-001/',
        indicators: { has_attachments: false, has_comments: false, evidence_status: null, approval_status: null },
        metadata: {},
      }],
    };

    const failingProvider: WorkSourceProvider = {
      id: 'project_activity',
      label: 'Failing',
      priority: 20,
      supportsScope: () => true,
      getWork: async () => { throw new Error('Database timeout'); },
    };

    engine.registerProvider(goodProvider);
    engine.registerProvider(failingProvider);

    const result = await engine.execute({
      scope: 'user',
      company_id: 'company-001',
      user_id: 'user-001',
    });

    // Good provider's items should still be returned
    expect(result.items).toHaveLength(1);
    expect(result.items[0].id).toBe('work_rfq_001');
  });
});

// ─── Backward Compatibility ───────────────────────────────────────────────────

describe('Backward Compatibility', () => {
  it('rfqProvider has same id as before (rfq)', () => {
    expect(rfqProvider.id).toBe('rfq');
  });

  it('projectProvider has same id as before (project_activity)', () => {
    expect(projectProvider.id).toBe('project_activity');
  });

  it('providers can still be registered with engine', () => {
    const engine = new WorkQueueEngine();
    engine.registerProvider(rfqProvider);
    engine.registerProvider(projectProvider);
    expect(engine.hasProvider('rfq')).toBe(true);
    expect(engine.hasProvider('project_activity')).toBe(true);
  });

  it('engine still returns empty when db not provided (safe degradation)', async () => {
    const engine = new WorkQueueEngine();
    engine.registerProvider(rfqProvider);
    engine.registerProvider(projectProvider);

    const result = await engine.execute({
      scope: 'user',
      company_id: 'company-001',
      user_id: 'user-001',
    });

    // Without db, providers return empty arrays
    expect(result.items).toEqual([]);
    expect(result.summary.total).toBe(0);
  });

  it('WorkQueryContext db field is optional', () => {
    const context: WorkQueryContext = {
      scope: 'user',
      company_id: 'c1',
      user_id: 'u1',
      // db intentionally omitted
    };
    expect(context.db).toBeUndefined();
  });
});

// ─── Multiple Items & Summary ─────────────────────────────────────────────────

describe('Project Provider — Multiple Items & Summary', () => {
  let db: MockD1Database;

  beforeEach(() => {
    db = new MockD1Database();
  });

  it('normalizes multiple activity rows correctly', async () => {
    const rows = [
      makeActivityRow({ id: 'task-1', task_name: 'Design Review', status: 'not_started' }),
      makeActivityRow({ id: 'task-2', task_name: 'FAI Inspection', status: 'in_progress' }),
      makeActivityRow({ id: 'task-3', task_name: 'Material Sourcing', status: 'blocked' }),
    ];
    db.onQuery('FROM project_tasks', rows);
    db.onQuery('FROM activity_evidence_requirements', []);

    const context: WorkQueryContext = {
      scope: 'user', company_id: 'c1', user_id: 'u1', db: db as any,
    };

    const result = await projectProvider.getWork(context);
    expect(result).toHaveLength(3);
    expect(result[0].title).toBe('Design Review');
    expect(result[1].title).toBe('FAI Inspection');
    expect(result[2].title).toBe('Material Sourcing');
    // Each has unique id
    expect(new Set(result.map(r => r.id)).size).toBe(3);
  });

  it('each item has fully populated UnifiedWorkItem (no partial objects)', async () => {
    const row = makeActivityRow();
    db.onQuery('FROM project_tasks', [row]);
    db.onQuery('FROM activity_evidence_requirements', []);

    const context: WorkQueryContext = {
      scope: 'user', company_id: 'c1', user_id: 'u1', db: db as any,
    };

    const result = await projectProvider.getWork(context);
    const item = result[0];

    // Verify every field defined in UnifiedWorkItem is present
    expect(item).toHaveProperty('id');
    expect(item).toHaveProperty('source');
    expect(item).toHaveProperty('source_id');
    expect(item).toHaveProperty('title');
    expect(item).toHaveProperty('subtitle');
    expect(item).toHaveProperty('description');
    expect(item).toHaveProperty('project_name');
    expect(item).toHaveProperty('project_number');
    expect(item).toHaveProperty('project_id');
    expect(item).toHaveProperty('customer_name');
    expect(item).toHaveProperty('department');
    expect(item).toHaveProperty('priority');
    expect(item).toHaveProperty('status');
    expect(item).toHaveProperty('status_label');
    expect(item).toHaveProperty('due_date');
    expect(item).toHaveProperty('remaining_days');
    expect(item).toHaveProperty('sla');
    expect(item).toHaveProperty('age_days');
    expect(item).toHaveProperty('requires_action');
    expect(item).toHaveProperty('action_label');
    expect(item).toHaveProperty('action_href');
    expect(item).toHaveProperty('indicators');
    expect(item).toHaveProperty('metadata');

    // Verify indicators sub-object
    expect(item.indicators).toHaveProperty('has_attachments');
    expect(item.indicators).toHaveProperty('has_comments');
    expect(item.indicators).toHaveProperty('evidence_status');
    expect(item.indicators).toHaveProperty('approval_status');
  });
});
