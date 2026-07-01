import { describe, it, expect, beforeAll } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { generateReport, REPORT_CATALOG } from '../src/lib/reporting/engine';

/**
 * REPORTING ENGINE — SCHEMA ALIGNMENT SUITE
 * ------------------------------------------
 * Builds the REAL deployed schema (schema.sql + migrations) in an in-memory
 * SQLite DB, seeds representative data, then runs every report through the
 * actual reporting engine.
 *
 * Because the engine swallows query errors and returns empty results, a column
 * that doesn't exist would surface as ZERO rows. So for data-backed reports we
 * assert rows/kpis are NON-EMPTY — proving the query executed against real
 * columns and returned the seeded data (i.e. no "no such column" was swallowed).
 */

// ---------------------------------------------------------------------------
// Minimal D1 adapter over node:sqlite
// ---------------------------------------------------------------------------
class Stmt {
  constructor(private db: DatabaseSync, private sql: string, private binds: any[] = []) {}
  bind(...args: any[]) { return new Stmt(this.db, this.sql, args); }
  async first<T = any>(): Promise<T | null> { return (this.db.prepare(this.sql).get(...this.binds) as T) ?? null; }
  async all<T = any>(): Promise<{ results: T[] }> { return { results: this.db.prepare(this.sql).all(...this.binds) as T[] }; }
  async run() { const r = this.db.prepare(this.sql).run(...this.binds); return { success: true, meta: r } as any; }
}
class D1Adapter {
  constructor(private db: DatabaseSync) {}
  prepare(sql: string) { return new Stmt(this.db, sql); }
  async batch(stmts: Stmt[]) { const out: any[] = []; for (const s of stmts) out.push(await s.run()); return out; }
}

/** Strip `--` comments and split a SQL file into individual statements. */
function splitStatements(sql: string): string[] {
  return sql
    .split('\n')
    .map(line => { const i = line.indexOf('--'); return i >= 0 ? line.slice(0, i) : line; })
    .join('\n')
    .split(';')
    .map(s => s.trim())
    .filter(s => s.length > 0);
}

function applyTolerant(db: DatabaseSync, sql: string) {
  for (const stmt of splitStatements(sql)) {
    try { db.exec(stmt); } catch { /* ignore dup-column / already-exists / data errors when reconstructing schema */ }
  }
}

let raw: DatabaseSync;
let db: any;
const CO = 'co-1';

beforeAll(() => {
  if (typeof globalThis.crypto?.randomUUID !== 'function') {
    // @ts-ignore
    globalThis.crypto = { ...(globalThis.crypto || {}), randomUUID: () => 'uuid-' + Math.random().toString(36).slice(2) } as any;
  }

  raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys = OFF;');

  // Build the real deployed schema: base schema.sql, then every migration in order.
  const root = process.cwd();
  applyTolerant(raw, readFileSync(join(root, 'schema.sql'), 'utf8'));
  const migDir = join(root, 'migrations');
  const migFiles = readdirSync(migDir).filter(f => f.endsWith('.sql')).sort();
  for (const f of migFiles) applyTolerant(raw, readFileSync(join(migDir, f), 'utf8'));

  db = new D1Adapter(raw);

  // ---- Seed representative data -------------------------------------------
  const today = new Date();
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const past = (days: number) => { const d = new Date(today); d.setDate(d.getDate() - days); return iso(d); };

  raw.exec(`INSERT INTO users (id, email, password_hash, name, company_id) VALUES ('u-1','a@x.com','h','Alice','${CO}')`);
  raw.exec(`INSERT INTO customers (id, user_id, company_name, contact_person, company_id) VALUES ('cust-1','u-1','Acme Corp','Bob','${CO}')`);

  const ins = (id: string, status: string, extra: string) =>
    raw.exec(`INSERT INTO rfqs (id, user_id, customer_id, rfq_number, status, estimated_value, rfq_received_date, quote_submission_due_date, company_id, created_at ${extra ? ',' + extra.split('::')[0] : ''}) VALUES ('${id}','u-1','cust-1','RFQ-${id}','${status}', 1000, '${past(20)}', '${past(5)}', '${CO}', '${past(20)} 10:00:00' ${extra ? ',' + extra.split('::')[1] : ''})`);

  ins('1', 'quote_sent', 'quoted_price,total_quote_value,quotation_reference::900,1000,\'Q-001\'');
  ins('2', 'won', 'won_at::\'' + past(2) + ' 10:00:00\'');
  ins('3', 'lost', '');
  ins('4', 'reviewing', '');

  raw.exec(`INSERT INTO departments (id, company_id, department_code, department_name, is_active, sort_order) VALUES ('d-1','${CO}','QUAL','Quality',1,1)`);
  raw.exec(`INSERT INTO cost_sheets (id, company_id, rfq_id, status, final_margin_pct, prepared_by) VALUES ('cs-1','${CO}','1','approved',15.5,'u-1')`);
  raw.exec(`INSERT INTO rfq_status_log (id, rfq_id, user_id, old_status, new_status, reason) VALUES ('sl-1','1','u-1','new','reviewing','progress')`);
});

const F = () => ({ company_id: CO, user_id: 'u-1' });

describe('reporting engine — schema reconstruction sanity', () => {
  it('built the core tables from schema.sql + migrations', () => {
    const names = raw.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((r: any) => r.name);
    for (const t of ['rfqs', 'customers', 'users', 'departments', 'cost_sheets', 'rfq_status_log', 'report_logs']) {
      expect(names, `table ${t} must exist`).toContain(t);
    }
  });
});

describe('reporting engine — data-backed reports return rows (no swallowed schema error)', () => {
  const cases: { id: string; min: number }[] = [
    { id: 'rfq_master', min: 4 },
    { id: 'rfq_status', min: 1 },
    { id: 'rfq_ageing', min: 5 },          // 5 buckets always
    { id: 'rfq_delay', min: 1 },           // overdue open RFQs
    { id: 'customer_master', min: 1 },
    { id: 'dept_performance', min: 1 },
    { id: 'quote_summary', min: 3 },       // quote_sent + won + lost
    { id: 'audit_workflow', min: 1 },
    { id: 'cost_material', min: 1 },       // generic fallback over rfqs
  ];

  for (const t of cases) {
    it(`${t.id} returns >= ${t.min} row(s)`, async () => {
      const res = await generateReport(db, t.id, F() as any);
      expect(res.rows.length, `${t.id} returned ${res.rows.length} rows`).toBeGreaterThanOrEqual(t.min);
    });
  }

  it('rfq_master rows reference real columns (rfq_number, customer, status, age)', async () => {
    const res = await generateReport(db, 'rfq_master', F() as any);
    const row = res.rows[0];
    expect(row.rfq_number).toBeTruthy();
    expect(row.customer).toBe('Acme Corp');
    expect(row).toHaveProperty('status');
    expect(row).toHaveProperty('age');
  });

  it('rfq_status aggregates the seeded statuses', async () => {
    const res = await generateReport(db, 'rfq_status', F() as any);
    const statuses = res.rows.map((r: any) => r.status);
    expect(statuses).toEqual(expect.arrayContaining(['quote_sent', 'won', 'lost', 'reviewing']));
  });

  it('quote_summary surfaces commercial fields', async () => {
    const res = await generateReport(db, 'quote_summary', F() as any);
    const q1 = res.rows.find((r: any) => r.rfq_number === 'RFQ-1');
    expect(q1).toBeTruthy();
    expect(q1!.quoted_price).toBe(900);
    expect(q1!.quote_ref).toBe('Q-001');
  });
});

describe('reporting engine — executive KPIs computed from rfqs.status', () => {
  it('exec_monthly returns numeric KPIs derived from real columns', async () => {
    const res = await generateReport(db, 'exec_monthly', F() as any);
    expect(res.kpis && res.kpis.length).toBeGreaterThan(0);
    const map: Record<string, any> = {};
    for (const k of res.kpis as any[]) map[k.label] = k.value;
    expect(map['Total RFQs']).toBe(4);
    expect(map['Won']).toBe(1);
    expect(map['Lost']).toBe(1);
    expect(map['Open RFQs']).toBe(2); // quote_sent + reviewing
  });
});

describe('reporting engine — every catalog report executes without throwing', () => {
  it('no report id throws (graceful for any unmapped report)', async () => {
    for (const def of REPORT_CATALOG) {
      const res = await generateReport(db, def.id, F() as any);
      expect(Array.isArray(res.rows), `${def.id} must return a rows array`).toBe(true);
    }
  });
});
