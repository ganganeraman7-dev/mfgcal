import { describe, it, expect, beforeAll } from 'vitest';
import { advanceWorkflow, PIPELINE_STAGES } from '../src/lib/rfq-pipeline';

// Ensure crypto.randomUUID exists in the test environment
beforeAll(() => {
  if (typeof globalThis.crypto === 'undefined' || typeof globalThis.crypto.randomUUID !== 'function') {
    // @ts-ignore - provide a minimal stub for older Node
    globalThis.crypto = { ...(globalThis.crypto || {}), randomUUID: () => 'test-uuid-' + Math.random().toString(36).slice(2) } as any;
  }
});

/**
 * Minimal mock of the Cloudflare D1 database surface used by advanceWorkflow.
 * Since advanceWorkflow now always uses the dynamic engine, the mock must supply
 * template data. Terminal transitions bypass the engine.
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
    if (this.opts.batchShouldThrow) throw new Error('D1_ERROR: batch failed');
    for (const s of stmts) this.captured.push({ sql: s.sql, binds: s.binds });
    return stmts.map(() => ({ success: true }));
  }
}

describe('PIPELINE_STAGES constant', () => {
  it('includes cancelled and archived', () => {
    expect(PIPELINE_STAGES).toContain('cancelled');
    expect(PIPELINE_STAGES).toContain('archived');
  });

  it('has all canonical stages in order', () => {
    expect(PIPELINE_STAGES[0]).toBe('new');
    expect(PIPELINE_STAGES[1]).toBe('reviewing');
    expect(PIPELINE_STAGES).toContain('parallel_review');
    expect(PIPELINE_STAGES).toContain('consolidation');
    expect(PIPELINE_STAGES).toContain('costing');
    expect(PIPELINE_STAGES).toContain('management_review');
    expect(PIPELINE_STAGES).toContain('quote_ready');
    expect(PIPELINE_STAGES).toContain('quote_sent');
    expect(PIPELINE_STAGES).toContain('won');
    expect(PIPELINE_STAGES).toContain('lost');
  });
});

describe('advanceWorkflow — terminal transitions (won/lost/cancelled)', () => {
  it('marks RFQ as won and updates status via individual statements', async () => {
    const db = new MockD1({
      firstByMatch: [
        // useDynamicWorkflow check
        { match: 'use_dynamic_workflow', value: { use_dynamic_workflow: 1 } },
        // RFQ lookup (for terminal state handler)
        { match: 'FROM rfqs WHERE', value: { status: 'quote_sent', rfq_number: 'RFQ-2026-01-0001' } },
      ],
    });
    const result = await advanceWorkflow(db as any, 'rfq-1', 'quote_sent', 'won', 'user-1', 'company-1');
    expect(result.success).toBe(true);
    // Terminal path uses individual .run() calls, not batch
    const statusUpdates = db.captured.filter(c => c.sql.includes('UPDATE rfqs SET status'));
    expect(statusUpdates.length).toBeGreaterThan(0);
  });

  it('marks RFQ as lost and commits', async () => {
    const db = new MockD1({
      firstByMatch: [
        { match: 'use_dynamic_workflow', value: { use_dynamic_workflow: 1 } },
        { match: 'FROM rfqs WHERE', value: { status: 'quote_sent', rfq_number: 'RFQ-2026-01-0001' } },
      ],
    });
    const result = await advanceWorkflow(db as any, 'rfq-1', 'quote_sent', 'lost', 'user-1', 'company-1');
    expect(result.success).toBe(true);
  });

  it('does NOT throw and returns structured error when statement fails', async () => {
    // Create a mock where .run() throws for UPDATE statements
    const failDb = {
      prepared: [] as string[],
      prepare(sql: string) {
        failDb.prepared.push(sql);
        return {
          bind: (..._args: any[]) => ({
            run: async () => { throw new Error('D1_ERROR: database is locked'); },
            first: async () => null,
            all: async () => ({ results: [] }),
          }),
          run: async () => { throw new Error('D1_ERROR: database is locked'); },
          first: async () => null,
          all: async () => ({ results: [] }),
        };
      },
      async batch() { throw new Error('D1_ERROR: database is locked'); },
    };
    let threw = false;
    let result: any;
    try {
      result = await advanceWorkflow(failDb as any, 'rfq-1', 'quote_sent', 'won', 'user-1', 'company-1');
    } catch {
      threw = true;
    }
    expect(threw).toBe(false);
    expect(result.success).toBe(false);
    expect(typeof result.error).toBe('string');
  });
});
