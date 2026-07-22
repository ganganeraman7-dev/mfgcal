import { describe, it, expect, beforeAll } from 'vitest';
import {
  advanceWorkflow,
  canTransition,
  getNextStages,
  isTerminal,
  OWNER_MAP,
  PIPELINE_STAGES,
} from '../src/lib/rfq-pipeline';

/**
 * P0 REGRESSION SUITE — Workflow Transition Engine
 * ------------------------------------------------
 * Root cause of the "every transition returns 500" incident: the shared
 * transition writer inserted into the `notifications` table using columns
 * that DO NOT exist in the deployed schema (`company_id`, `notification_type`).
 * The real, deployed table is:
 *     notifications(id, user_id, rfq_id, type, title, message, link, is_read, created_at)
 *
 * D1 raised `D1_ERROR: no such column: company_id`, which bubbled up as an
 * uncaught exception → HTTP 500 on EVERY workflow button.
 *
 * These tests assert, for EVERY transition in the active pipeline, that:
 *   1. The transition succeeds and commits via db.batch.
 *   2. The RFQ status is updated (UPDATE rfqs SET status = ?).
 *   3. An activity-log row is written (audit trail).
 *   4. Any notification insert uses the DEPLOYED columns (type/link) and NEVER
 *      the forbidden ones (company_id/notification_type).
 *   5. A DB failure returns a controlled error and NEVER throws (no 500).
 *   6. Illegal / backward transitions are rejected without touching the DB.
 */

beforeAll(() => {
  if (typeof globalThis.crypto === 'undefined' || typeof globalThis.crypto.randomUUID !== 'function') {
    // @ts-ignore - minimal stub for older Node runtimes
    globalThis.crypto = { ...(globalThis.crypto || {}), randomUUID: () => 'test-uuid-' + Math.random().toString(36).slice(2) } as any;
  }
});

// ----------------------------------------------------------------------------
// Minimal mock of the Cloudflare D1 surface used by advanceWorkflow.
// Captures every prepared SQL string + bind set for assertions.
// ----------------------------------------------------------------------------
class MockStatement {
  constructor(public sql: string, public binds: any[], private db: MockD1) {}
  bind(...args: any[]) { return new MockStatement(this.sql, args, this.db); }
  async first<T = any>(): Promise<T | null> { return this.db.resolveFirst(this.sql) as T; }
  async all<T = any>(): Promise<{ results: T[] }> { return { results: this.db.resolveAll(this.sql) as T[] }; }
  async run() { this.db.captured.push({ sql: this.sql, binds: this.binds }); return { success: true } as any; }
}

interface MockOptions {
  batchShouldThrow?: boolean;
  firstByMatch?: { match: string; value: any }[];
  allByMatch?: { match: string; value: any[] }[];
}

class MockD1 {
  prepared: string[] = [];
  captured: { sql: string; binds: any[] }[] = [];
  batchCalled = false;
  constructor(private opts: MockOptions = {}) {}

  prepare(sql: string) { this.prepared.push(sql); return new MockStatement(sql, [], this); }

  resolveFirst(sql: string): any {
    for (const r of this.opts.firstByMatch || []) if (sql.includes(r.match)) return r.value;
    return null;
  }
  resolveAll(sql: string): any[] {
    for (const r of this.opts.allByMatch || []) if (sql.includes(r.match)) return r.value;
    return [];
  }

  async batch(stmts: MockStatement[]) {
    this.batchCalled = true;
    if (this.opts.batchShouldThrow) throw new Error('D1_ERROR: no such column: company_id');
    for (const s of stmts) this.captured.push({ sql: s.sql, binds: s.binds });
    return stmts.map(() => ({ success: true }));
  }
}

// Columns that DO NOT EXIST in the deployed notifications table.
const FORBIDDEN_NOTIFICATION_COLUMNS = ['company_id', 'notification_type'];

function allSql(db: MockD1): string[] {
  return [...db.prepared, ...db.captured.map(c => c.sql)];
}
function notificationInserts(db: MockD1): string[] {
  return allSql(db).filter(sql => /INSERT\s+INTO\s+notifications/i.test(sql));
}
function assertNotificationsUseDeployedSchema(db: MockD1) {
  for (const sql of notificationInserts(db)) {
    for (const col of FORBIDDEN_NOTIFICATION_COLUMNS) {
      expect(sql.includes(col), `notification insert must not reference "${col}": ${sql}`).toBe(false);
    }
    expect(sql).toMatch(/\btype\b/);
    expect(sql).toMatch(/\blink\b/);
  }
}
function hasStatusUpdate(db: MockD1): boolean {
  return allSql(db).some(sql => /UPDATE\s+rfqs\s+SET\s+status\s*=/i.test(sql));
}
function hasActivityLog(db: MockD1): boolean {
  return allSql(db).some(sql => /INSERT\s+INTO\s+activity\b/i.test(sql));
}

/** Mock pre-seeded so that any side-effect lookup the engine performs resolves. */
function readyDb(extra: MockOptions = {}): MockD1 {
  return new MockD1({
    firstByMatch: [
      { match: 'COUNT(*) as cnt FROM rfq_department_tasks', value: { cnt: 0 } },
      { match: 'FROM departments WHERE id', value: { department_code: 'MFG_ENG', department_name: 'Manufacturing Engineering' } },
      { match: 'access_type = ?', value: { id: 'assignee-1' } },
      { match: 'SELECT id FROM users', value: { id: 'assignee-1' } },
      { match: 'SELECT email, name FROM users', value: { email: 'test@test.com', name: 'Test User' } },
      { match: 'SELECT department_name FROM departments', value: { department_name: 'Manufacturing Engineering' } },
      ...(extra.firstByMatch || []),
    ],
    allByMatch: [
      { match: 'FROM rfq_department_targets', value: [{ department_id: 'dept-1', target_date: '2026-07-15', department_name: 'Manufacturing Engineering', department_code: 'MFG_ENG' }] },
      // Satisfy mandatory document upload validation for reviewing → parallel_review
      { match: "source_type = 'department_handoff'", value: [{ department_id: 'dept-1', doc_count: 1 }] },
      // All department review tasks complete (lets parallel_review → consolidation pass the gate)
      { match: 'FROM rfq_department_tasks dt JOIN departments', value: [{ status: 'completed', department_name: 'Manufacturing Engineering' }] },
      ...(extra.allByMatch || []),
    ],
    batchShouldThrow: extra.batchShouldThrow,
  });
}

// ----------------------------------------------------------------------------
// Every forward transition in the deployed pipeline.
// ----------------------------------------------------------------------------
interface TransitionCase {
  name: string;
  from: string;
  to: string;
  expectsNotification: boolean; // engine emits an in-app notification for this target
}

const FORWARD_TRANSITIONS: TransitionCase[] = [
  { name: 'Assign to Product Development', from: 'new', to: 'reviewing', expectsNotification: true },
  { name: 'Send to Department Review', from: 'reviewing', to: 'parallel_review', expectsNotification: true },
  { name: 'Department Reviews → Consolidation', from: 'parallel_review', to: 'consolidation', expectsNotification: true },
  { name: 'Consolidation → Customer Pricing', from: 'consolidation', to: 'costing', expectsNotification: true },
  { name: 'Customer Pricing → Management Review', from: 'costing', to: 'management_review', expectsNotification: true },
  { name: 'Management Approval → Quote Ready', from: 'management_review', to: 'quote_ready', expectsNotification: true },
  { name: 'Management Rework → Customer Pricing', from: 'management_review', to: 'costing', expectsNotification: true },
  { name: 'Quote Ready → Quote Sent', from: 'quote_ready', to: 'quote_sent', expectsNotification: false },
  { name: 'Quote Sent → Won', from: 'quote_sent', to: 'won', expectsNotification: false },
  { name: 'Quote Sent → Lost', from: 'quote_sent', to: 'lost', expectsNotification: false },
  { name: 'Quote Sent → Cancelled', from: 'quote_sent', to: 'cancelled', expectsNotification: false },
  { name: 'Won → Archived', from: 'won', to: 'archived', expectsNotification: false },
  { name: 'Lost → Archived', from: 'lost', to: 'archived', expectsNotification: false },
  { name: 'Cancelled → Archived', from: 'cancelled', to: 'archived', expectsNotification: false },
];

describe('Workflow transition map integrity (no removed/deprecated stages)', () => {
  it('every transition target is a known pipeline stage', () => {
    for (const t of FORWARD_TRANSITIONS) {
      expect(PIPELINE_STAGES, `${t.to} must be a valid stage`).toContain(t.to as any);
      expect(PIPELINE_STAGES, `${t.from} must be a valid stage`).toContain(t.from as any);
    }
  });

  it('contains no references to removed stages (follow-up / awaiting decision / quote_submitted enum)', () => {
    const removed = ['follow_up', 'followup', 'awaiting_decision', 'rfq_received', 'department_reviews', 'pricing_review', 'quote_submitted'];
    for (const stage of PIPELINE_STAGES) {
      expect(removed).not.toContain(stage as any);
    }
  });

  it('every transition declared here is actually allowed by canTransition()', () => {
    for (const t of FORWARD_TRANSITIONS) {
      expect(canTransition(t.from, t.to), `${t.from} → ${t.to} must be allowed`).toBe(true);
    }
  });

  it('every non-terminal, non-archived stage has a defined owner', () => {
    for (const stage of PIPELINE_STAGES) {
      expect(OWNER_MAP[stage], `owner for ${stage}`).toBeTypeOf('string');
    }
  });
});

describe('advanceWorkflow — EVERY pipeline transition succeeds without a 500', () => {
  for (const t of FORWARD_TRANSITIONS) {
    describe(`${t.name} (${t.from} → ${t.to})`, () => {
      it('commits via db.batch, updates status, and writes an activity log', async () => {
        const db = readyDb();
        const result = await advanceWorkflow(db as any, 'rfq-1', t.from, t.to, 'user-1', 'company-1');

        expect(result.success, JSON.stringify(result)).toBe(true);
        expect(db.batchCalled).toBe(true);
        expect(hasStatusUpdate(db), 'must UPDATE rfqs SET status').toBe(true);
        expect(hasActivityLog(db), 'must INSERT INTO activity').toBe(true);
      });

      it('never writes a notification with a non-existent column (root-cause guard)', async () => {
        const db = readyDb();
        await advanceWorkflow(db as any, 'rfq-1', t.from, t.to, 'user-1', 'company-1');
        assertNotificationsUseDeployedSchema(db);
        if (t.expectsNotification) {
          expect(notificationInserts(db).length, 'expected at least one notification').toBeGreaterThan(0);
        }
      });

      it('does NOT throw and returns a structured error when the DB batch fails', async () => {
        const db = readyDb({ batchShouldThrow: true });
        let threw = false;
        let result: any;
        try {
          result = await advanceWorkflow(db as any, 'rfq-1', t.from, t.to, 'user-1', 'company-1');
        } catch {
          threw = true;
        }
        expect(threw, 'engine must never throw → no HTTP 500').toBe(false);
        expect(result.success).toBe(false);
        expect(typeof result.error).toBe('string');
      });
    });
  }
});

describe('advanceWorkflow — entering parallel_review provisions department tasks', () => {
  it('creates task rows AND task_assigned notifications using the deployed schema', async () => {
    const db = readyDb();
    const result = await advanceWorkflow(db as any, 'rfq-1', 'reviewing', 'parallel_review', 'user-1', 'company-1');
    expect(result.success).toBe(true);

    const createsTask = allSql(db).some(sql => /INSERT\s+INTO\s+rfq_department_tasks/i.test(sql));
    expect(createsTask, 'must create a department task').toBe(true);
    assertNotificationsUseDeployedSchema(db);
    expect(notificationInserts(db).length).toBeGreaterThan(0);
  });
});

describe('advanceWorkflow — parallel_review gating', () => {
  it('BLOCKS consolidation while a department review is still pending', async () => {
    const db = new MockD1({
      allByMatch: [
        { match: 'FROM rfq_department_tasks dt JOIN departments', value: [
          { status: 'completed', department_name: 'Quality' },
          { status: 'in_progress', department_name: 'Manufacturing Engineering' },
        ] },
      ],
    });
    const result = await advanceWorkflow(db as any, 'rfq-1', 'parallel_review', 'consolidation', 'user-1', 'company-1');
    expect(result.success).toBe(false);
    expect(result.error).toContain('Manufacturing Engineering');
    expect(db.batchCalled, 'must not commit when gated').toBe(false);
  });

  it('ALLOWS consolidation once all department reviews are completed', async () => {
    const db = readyDb();
    const result = await advanceWorkflow(db as any, 'rfq-1', 'parallel_review', 'consolidation', 'user-1', 'company-1');
    expect(result.success).toBe(true);
    expect(db.batchCalled).toBe(true);
  });
});

describe('advanceWorkflow — illegal / backward transitions are rejected', () => {
  const ILLEGAL: [string, string][] = [
    ['new', 'won'],
    ['new', 'costing'],
    ['reviewing', 'new'],          // backward
    ['costing', 'reviewing'],      // backward
    ['quote_sent', 'quote_ready'], // backward
    ['archived', 'won'],           // terminal
    ['won', 'lost'],               // terminal cross-over
  ];

  for (const [from, to] of ILLEGAL) {
    it(`rejects ${from} → ${to} without touching the database`, async () => {
      const db = readyDb();
      const result = await advanceWorkflow(db as any, 'rfq-1', from, to, 'user-1', 'company-1');
      expect(result.success).toBe(false);
      expect(db.batchCalled).toBe(false);
    });
  }
});

describe('pipeline helpers', () => {
  it('marks won/lost/cancelled/archived as terminal', () => {
    expect(isTerminal('won')).toBe(true);
    expect(isTerminal('lost')).toBe(true);
    expect(isTerminal('cancelled')).toBe(true);
    expect(isTerminal('archived')).toBe(true);
    expect(isTerminal('costing')).toBe(false);
  });

  it('quote_sent can fork to won/lost/cancelled', () => {
    const next = getNextStages('quote_sent');
    expect(next).toEqual(expect.arrayContaining(['won', 'lost', 'cancelled']));
  });
});
