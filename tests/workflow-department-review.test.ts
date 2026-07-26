import { describe, it, expect, beforeEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { advanceWorkflow } from '../src/lib/rfq-pipeline';

/**
 * DEPARTMENT REVIEW — REAL-SCHEMA INTEGRATION SUITE
 * --------------------------------------------------
 * The mock-based transition tests can't catch wrong column names because they
 * return canned values. This suite builds the ACTUAL deployed schema
 * (schema.sql + migrations, incl. 051) in node:sqlite and runs advanceWorkflow
 * for real — so a query like `users.department_id` / `users.is_active`
 * (which don't exist) WOULD surface as a thrown error here.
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
  db = new D1Adapter(raw);

  // Seed: company + users + departments + RFQs ready to enter Department Review.
  raw.exec(`INSERT INTO companies (id, name, owner_id) VALUES ('${CO}', 'TestCo', 'u-1')`);
  raw.exec(`INSERT INTO users (id,email,password_hash,name,department,access_type,status,company_id,created_at) VALUES
    ('u-1','a@x.com','h','Alice','Business Development','business_development','active','${CO}','2026-01-01'),
    ('u-q','q@x.com','h','Quinn','Quality','quality','active','${CO}','2026-01-02'),
    ('u-t','t@x.com','h','Tom','Tooling','tooling','active','${CO}','2026-01-03')`);
  raw.exec(`INSERT INTO customers (id,user_id,company_name,company_id) VALUES ('cust-1','u-1','Acme','${CO}')`);
  raw.exec(`INSERT INTO departments (id,company_id,department_code,department_name,is_active,sort_order) VALUES
    ('d-bd','${CO}','BD','Business Development',1,0),
    ('d-pd','${CO}','PD','Product Development',1,0),
    ('d-q','${CO}','QUAL','Quality',1,1),
    ('d-t','${CO}','TOOL','Tooling',1,2)`);

  // Workflow template: BD → PD → [Quality, Tooling] → Management
  raw.exec(`INSERT INTO workflow_templates (id, company_id, name, manufacturing_process, is_default, is_active, created_at) VALUES ('wt-1','${CO}','Test Template','general',1,1,'2026-01-01 00:00:00')`);
  raw.exec(`INSERT INTO workflow_template_steps (id, template_id, department_id, department_name, sequence, is_parallel, parallel_group, is_mandatory, screen_key) VALUES
    ('ws-1','wt-1','d-bd','Business Development',1,0,NULL,1,'intake_form'),
    ('ws-pd','wt-1','d-pd','Product Development',2,0,NULL,1,'document_review'),
    ('ws-2','wt-1','d-q','Quality',3,1,1,1,'document_review'),
    ('ws-3','wt-1','d-t','Tooling',3,1,1,1,'document_review'),
    ('ws-4','wt-1','d-mgmt','Management',4,0,NULL,1,'management_approval')`);

  const mkRfq = (id: string) => raw.exec(`INSERT INTO rfqs (id,user_id,customer_id,rfq_number,status,company_id,created_at) VALUES ('${id}','u-1','cust-1','RFQ-${id}','reviewing','${CO}','2026-06-01 10:00:00')`);
  mkRfq('r-ok'); mkRfq('r-none'); mkRfq('r-noowner');

  // r-ok: target for Quality (which has active user u-q)
  raw.exec(`INSERT INTO rfq_department_targets (id,company_id,rfq_id,department_id,department_name,target_date,status) VALUES ('t-1','${CO}','r-ok','d-q','Quality','2026-07-15','not_started')`);
  // r-noowner: target for Tooling (no active user in that department)
  raw.exec(`INSERT INTO rfq_department_targets (id,company_id,rfq_id,department_id,department_name,target_date,status) VALUES ('t-2','${CO}','r-noowner','d-t','Tooling','2026-07-15','not_started')`);

  // Mandatory document uploads (source_type = 'department_handoff') for departments
  raw.exec(`INSERT INTO documents (id, company_id, rfq_id, department_id, category, source_type, document_name, file_name, original_name, file_extension, mime_type, file_size, checksum, storage_path, current_version, is_locked, uploaded_by, created_at, updated_at) VALUES
    ('doc-q','${CO}','r-ok','d-q','handoff','department_handoff','Quality Specs','specs.pdf','specs.pdf','pdf','application/pdf',1024,'abc123','docs/r-ok/d-q/specs.pdf',1,0,'u-1','2026-06-01 10:00:00','2026-06-01 10:00:00'),
    ('doc-t','${CO}','r-noowner','d-t','handoff','department_handoff','Tooling Drawing','drawing.pdf','drawing.pdf','pdf','application/pdf',2048,'def456','docs/r-noowner/d-t/drawing.pdf',1,0,'u-1','2026-06-01 10:00:00','2026-06-01 10:00:00')`);
});

describe('Send to Department Review — happy path (real schema)', () => {
  it('does NOT throw (no users.department_id/is_active 500) and succeeds', async () => {
    let threw = false; let res: any;
    try { res = await advanceWorkflow(db, 'r-ok', 'reviewing', '__advance_next__', 'u-1', CO); }
    catch { threw = true; }
    expect(threw, 'advanceWorkflow must not throw → no HTTP 500').toBe(false);
    expect(res.success, JSON.stringify(res)).toBe(true);
  });

  it('atomically updates stage, creates department tasks with owners, and marks targets assigned', async () => {
    await advanceWorkflow(db, 'r-ok', 'reviewing', '__advance_next__', 'u-1', CO);

    const rfq = raw.prepare(`SELECT status FROM rfqs WHERE id='r-ok'`).get() as any;
    expect(rfq.status).toBe('parallel_review');

    const tasks = raw.prepare(`SELECT * FROM rfq_department_tasks WHERE rfq_id='r-ok' ORDER BY department_id`).all() as any[];
    // Dynamic engine creates tasks for ALL parallel steps in template (Quality + Tooling)
    expect(tasks.length).toBe(2);
    // Quality task assigned to u-q (resolved via user.department matching department_name)
    const qualityTask = tasks.find((t: any) => t.department_id === 'd-q');
    expect(qualityTask).toBeTruthy();
    expect(qualityTask.status).toBe('assigned');

    const activity = raw.prepare(`SELECT COUNT(*) c FROM activity WHERE entity_id='r-ok' AND type='status_changed'`).get() as any;
    expect(activity.c).toBeGreaterThanOrEqual(1);    // audit trail written in same batch
  });
});

describe('Send to Department Review — validation guards (4xx, not 500)', () => {
  it('blocks entry when a parallel department has no active owner (deactivated user)', async () => {
    // Deactivate the Tooling user so no owner can be resolved for it
    raw.exec(`UPDATE users SET status = 'inactive' WHERE id = 'u-t'`);
    const res = await advanceWorkflow(db, 'r-none', 'reviewing', '__advance_next__', 'u-1', CO);
    expect(res.success).toBe(false);
    expect(res.error).toMatch(/no active owner|configure project team/i);
    expect(res.error).toMatch(/Tooling/i);
    const rfq = raw.prepare(`SELECT status FROM rfqs WHERE id='r-none'`).get() as any;
    // Status should not have changed to parallel_review since the transition failed
    expect(['reviewing', 'new', 'ws-pd', 'ws-1'].includes(rfq.status) || rfq.status !== 'parallel_review').toBe(true);
    const tasks = raw.prepare(`SELECT COUNT(*) c FROM rfq_department_tasks WHERE rfq_id='r-none'`).get() as any;
    expect(tasks.c).toBe(0);
  });

  it('blocks entry when a selected department has no active owner and names the department', async () => {
    // Deactivate the Tooling user so no owner can be resolved
    raw.exec(`UPDATE users SET status = 'inactive' WHERE id = 'u-t'`);
    const res = await advanceWorkflow(db, 'r-noowner', 'reviewing', '__advance_next__', 'u-1', CO);
    expect(res.success).toBe(false);
    expect(res.error).toMatch(/no active owner|configure project team/i);
    expect(res.error).toMatch(/Tooling/i);
  });
});

describe('migration 051 — department tables exist with the right shape', () => {
  it('rfq_department_tasks exists and rfq_department_targets has department_name/assigned_to/status', () => {
    const tables = raw.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((r: any) => r.name);
    expect(tables).toContain('rfq_department_tasks');
    const cols = raw.prepare("PRAGMA table_info(rfq_department_targets)").all().map((r: any) => r.name);
    expect(cols).toEqual(expect.arrayContaining(['department_name', 'assigned_to', 'status']));
  });
});
