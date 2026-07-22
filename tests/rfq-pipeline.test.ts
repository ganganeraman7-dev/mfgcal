import { describe, it, expect, beforeAll } from 'vitest';
import { advanceWorkflow, canTransition, PIPELINE_STAGES } from '../src/lib/rfq-pipeline';

// Ensure crypto.randomUUID exists in the test environment
beforeAll(() => {
  if (typeof globalThis.crypto === 'undefined' || typeof globalThis.crypto.randomUUID !== 'function') {
    // @ts-ignore - provide a minimal stub for older Node
    globalThis.crypto = { ...(globalThis.crypto || {}), randomUUID: () => 'test-uuid-' + Math.random().toString(36).slice(2) } as any;
  }
});

/**
 * Minimal mock of the Cloudflare D1 database surface used by advanceWorkflow.
 * Captures every prepared SQL string + bind set so we can assert against the
 * ACTUAL deployed `notifications` schema: (id, user_id, rfq_id, type, title,
 * message, link, is_read, created_at) — NOT company_id / notification_type.
 */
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

// Columns that DO NOT EXIST in the deployed notifications table (migration 003 / schema.sql)
const FORBIDDEN_NOTIFICATION_COLUMNS = ['company_id', 'notification_type'];

function notificationInserts(db: MockD1): string[] {
  return [...db.prepared, ...db.captured.map(c => c.sql)]
    .filter(sql => /INSERT\s+INTO\s+notifications/i.test(sql));
}

describe('canTransition', () => {
  it('allows new → reviewing (Assign to Product Development)', () => {
    expect(canTransition('new', 'reviewing')).toBe(true);
  });
  it('rejects illegal transitions', () => {
    expect(canTransition('new', 'costing')).toBe(false);
    expect(canTransition('new', 'won')).toBe(false);
  });
  it('includes cancelled and archived in pipeline stages', () => {
    expect(PIPELINE_STAGES).toContain('cancelled');
    expect(PIPELINE_STAGES).toContain('archived');
  });
});

describe('advanceWorkflow — Assign to Product Development (new → reviewing)', () => {
  it('succeeds and commits via db.batch', async () => {
    const db = new MockD1();
    const result = await advanceWorkflow(db as any, 'rfq-1', 'new', 'reviewing', 'user-1', 'company-1');
    expect(result.success).toBe(true);
    expect(db.batchCalled).toBe(true);
  });

  it('inserts a notification using the DEPLOYED schema columns (type/link), never company_id/notification_type', async () => {
    const db = new MockD1();
    await advanceWorkflow(db as any, 'rfq-1', 'new', 'reviewing', 'user-1', 'company-1');

    const inserts = notificationInserts(db);
    expect(inserts.length).toBeGreaterThan(0); // a notification is created for the next owner

    for (const sql of inserts) {
      for (const col of FORBIDDEN_NOTIFICATION_COLUMNS) {
        expect(sql.includes(col)).toBe(false);
      }
      // Must use the real columns
      expect(sql).toMatch(/\btype\b/);
      expect(sql).toMatch(/\blink\b/);
    }
  });

  it('does NOT throw and returns a structured error when the DB batch fails (500 regression guard)', async () => {
    const db = new MockD1({ batchShouldThrow: true });
    let threw = false;
    let result: any;
    try {
      result = await advanceWorkflow(db as any, 'rfq-1', 'new', 'reviewing', 'user-1', 'company-1');
    } catch {
      threw = true;
    }
    expect(threw).toBe(false);                 // never crashes → no 500
    expect(result.success).toBe(false);        // surfaces a controlled failure
    expect(typeof result.error).toBe('string');
  });
});

describe('advanceWorkflow — invalid transition', () => {
  it('returns a controlled error and never touches the database', async () => {
    const db = new MockD1();
    const result = await advanceWorkflow(db as any, 'new', 'won', 'won', 'user-1', 'company-1');
    expect(result.success).toBe(false);
    expect(db.batchCalled).toBe(false);
  });
});

describe('advanceWorkflow — entering parallel_review creates department-task notifications', () => {
  it('task_assigned notification also uses the deployed schema (type/link)', async () => {
    const db = new MockD1({
      firstByMatch: [
        { match: 'COUNT(*) as cnt FROM rfq_department_tasks', value: { cnt: 0 } },
        { match: 'FROM departments WHERE id', value: { department_code: 'MFG_ENG', department_name: 'Manufacturing Engineering' } },
        { match: 'access_type = ?', value: { id: 'assignee-1' } },
        { match: 'SELECT id FROM users', value: { id: 'assignee-1' } },
        { match: 'SELECT email, name FROM users', value: { email: 'test@test.com', name: 'Test User' } },
        { match: 'SELECT department_name FROM departments', value: { department_name: 'Manufacturing Engineering' } },
      ],
      allByMatch: [
        { match: 'FROM rfq_department_targets', value: [{ department_id: 'dept-1', target_date: '2026-07-15', department_name: 'Manufacturing Engineering', department_code: 'MFG_ENG' }] },
        { match: "source_type = 'department_handoff'", value: [{ department_id: 'dept-1', doc_count: 1 }] },
      ],
    });

    const result = await advanceWorkflow(db as any, 'rfq-1', 'reviewing', 'parallel_review', 'user-1', 'company-1');
    expect(result.success).toBe(true);

    const inserts = notificationInserts(db);
    expect(inserts.length).toBeGreaterThan(0);
    for (const sql of inserts) {
      for (const col of FORBIDDEN_NOTIFICATION_COLUMNS) {
        expect(sql.includes(col)).toBe(false);
      }
      expect(sql).toMatch(/\btype\b/);
      expect(sql).toMatch(/\blink\b/);
    }
  });
});
