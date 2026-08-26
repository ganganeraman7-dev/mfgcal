import { describe, it, expect, beforeEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadWorkQueue } from '../src/lib/work-queue';
import { WORKFLOW_MATRIX } from '../src/lib/workflow/ownership-matrix';

/**
 * INSTANT RFQ → PRODUCT DEVELOPMENT HANDOFF
 * -----------------------------------------
 * Creating an RFQ is an instant action, not a pending workflow stage. A saved
 * (non-draft) RFQ must:
 *   - be owned by Product Development immediately (status `reviewing`),
 *   - appear in Product Development's queue as "Start Product Development Review",
 *   - NEVER appear in Business Development's queue as a "Create RFQ" task.
 * Drafts stay in `new` but are excluded from every work queue.
 *
 * Built against the REAL deployed schema (schema.sql + migrations, incl. 052)
 * in node:sqlite so the queue SQL is exercised for real.
 */

class Stmt {
  constructor(private db: DatabaseSync, private sql: string, private binds: any[] = []) {}
  bind(...args: any[]) { return new Stmt(this.db, this.sql, args); }
  async first<T = any>(): Promise<T | null> { return (this.db.prepare(this.sql).get(...this.binds) as T) ?? null; }
  async all<T = any>(): Promise<{ results: T[] }> { return { results: this.db.prepare(this.sql).all(...this.binds) as T[] }; }
  async run() { return { success: true, meta: this.db.prepare(this.sql).run(...this.binds) } as any; }
  _exec() { this.db.prepare(this.sql).run(...this.binds); }
}
class D1Adapter {
  constructor(public raw: DatabaseSync) {}
  prepare(sql: string) { return new Stmt(this.raw, sql); }
  async batch(stmts: Stmt[]) { const out: any[] = []; for (const s of stmts) { (s as any)._exec(); out.push({ success: true }); } return out; }
}

function splitStatements(sql: string): string[] {
  return sql.split('\n').map(l => { const i = l.indexOf('--'); return i >= 0 ? l.slice(0, i) : l; })
    .join('\n').split(';').map(s => s.trim()).filter(Boolean);
}
function applyTolerant(db: DatabaseSync, sql: string) {
  for (const s of splitStatements(sql)) { try { db.exec(s); } catch { /* ignore dup/already-exists */ } }
}

let raw: DatabaseSync;
let db: any;
const CO = 'co-1';
const BD = { id: 'u-bd', company_id: CO, access_type: 'business_development' };
const PD = { id: 'u-pd', company_id: CO, access_type: 'product_development' };

beforeEach(() => {
  if (typeof globalThis.crypto?.randomUUID !== 'function') {
    // @ts-ignore
    globalThis.crypto = { ...(globalThis.crypto || {}), randomUUID: () => 'uuid-' + Math.random().toString(36).slice(2) } as any;
  }
  raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys = OFF;');
  const root = process.cwd();
  applyTolerant(raw, readFileSync(join(root, 'schema.sql'), 'utf8'));
  for (const f of readdirSync(join(root, 'migrations')).filter(f => f.endsWith('.sql')).sort()) {
    applyTolerant(raw, readFileSync(join(root, 'migrations', f), 'utf8'));
  }
  raw.exec('PRAGMA foreign_keys = OFF;');
  db = new D1Adapter(raw);

  raw.exec(`INSERT INTO users (id,email,password_hash,name,department,status,company_id,created_at) VALUES
    ('u-bd','bd@x.com','h','Bea','Business Development','active','${CO}','2026-01-01'),
    ('u-pd','pd@x.com','h','Pat','Product Development','active','${CO}','2026-01-02')`);
  raw.exec(`INSERT INTO customers (id,user_id,company_name,company_id) VALUES ('cust-1','u-bd','Acme','${CO}')`);

  // Simulate what new.astro now writes for a SAVED (non-draft) RFQ: status 'reviewing'.
  raw.exec(`INSERT INTO rfqs (id,user_id,customer_id,rfq_number,status,is_draft,company_id,created_at,updated_at) VALUES
    ('r-saved','u-bd','cust-1','RFQ-SAVED','reviewing',0,'${CO}','2026-06-01 10:00:00','2026-06-01 10:00:00')`);
  // A draft RFQ — work-in-progress, stays in 'new', must NOT surface in any queue.
  raw.exec(`INSERT INTO rfqs (id,user_id,customer_id,rfq_number,status,is_draft,company_id,created_at,updated_at) VALUES
    ('r-draft','u-bd','cust-1','RFQ-DRAFT','new',1,'${CO}','2026-06-02 10:00:00','2026-06-02 10:00:00')`);
  // A BD-owned actionable RFQ: awaiting customer decision.
  raw.exec(`INSERT INTO rfqs (id,user_id,customer_id,rfq_number,status,is_draft,company_id,created_at,updated_at) VALUES
    ('r-quote','u-bd','cust-1','RFQ-QUOTE','quote_sent',0,'${CO}','2026-06-03 10:00:00','2026-06-03 10:00:00')`);
});

describe('Ownership matrix', () => {
  it('a saved RFQ at the entry hand-off (reviewing) is owned by Product Development', () => {
    expect(WORKFLOW_MATRIX.reviewing.ownerAccessType).toBe('product_development');
  });
  it("the entry stage 'new' is still defined as Business Development (drafts only)", () => {
    expect(WORKFLOW_MATRIX.new.ownerAccessType).toBe('business_development');
  });
});

describe('Business Development queue — never a "Create RFQ" / entry-stage task', () => {
  it('does NOT contain the saved (reviewing) RFQ, the draft, or any new RFQ', async () => {
    const items = await loadWorkQueue(db, BD);
    const numbers = items.map(i => i.rfq_number);
    expect(numbers).not.toContain('RFQ-SAVED');
    expect(numbers).not.toContain('RFQ-DRAFT');
    // No item is at the entry stage.
    expect(items.every(i => i.status !== 'new' && i.status !== 'rfq_received')).toBe(true);
  });

  it('only surfaces BD-owned actionable work (recording the customer decision)', async () => {
    const items = await loadWorkQueue(db, BD);
    expect(items.map(i => i.rfq_number)).toEqual(['RFQ-QUOTE']);
    expect(items[0].action_required).toBe('Record Customer Decision');
  });
});

describe('Product Development queue — instant ownership after save', () => {
  it('contains the saved RFQ with "Start Product Development Review" as the first action', async () => {
    const items = await loadWorkQueue(db, PD);
    const saved = items.find(i => i.rfq_number === 'RFQ-SAVED');
    expect(saved, 'saved RFQ must appear in PD queue').toBeTruthy();
    expect(saved!.action_required).toBe('Start Product Development Review');
  });

  it('does NOT contain the draft RFQ', async () => {
    const items = await loadWorkQueue(db, PD);
    expect(items.map(i => i.rfq_number)).not.toContain('RFQ-DRAFT');
  });
});

describe('Migration 052 — existing non-draft entry RFQs are handed to Product Development', () => {
  it('moves a pre-existing non-draft "new" RFQ to "reviewing" but leaves drafts alone', () => {
    raw.exec(`INSERT INTO rfqs (id,user_id,customer_id,rfq_number,status,is_draft,company_id,created_at,updated_at) VALUES
      ('r-legacy','u-bd','cust-1','RFQ-LEGACY','new',0,'${CO}','2026-05-01 10:00:00','2026-05-01 10:00:00')`);
    // Re-run migration 052 against this freshly inserted legacy row.
    applyTolerant(raw, readFileSync(join(process.cwd(), 'migrations', '052_instant_rfq_handoff.sql'), 'utf8'));
    const legacy = raw.prepare(`SELECT status FROM rfqs WHERE id='r-legacy'`).get() as any;
    expect(legacy.status).toBe('reviewing');
    const draft = raw.prepare(`SELECT status, is_draft FROM rfqs WHERE id='r-draft'`).get() as any;
    expect(draft.status).toBe('new');
    expect(draft.is_draft).toBe(1);
  });
});
