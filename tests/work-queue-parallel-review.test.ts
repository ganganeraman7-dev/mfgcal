import { describe, it, expect, beforeEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadWorkQueue } from '../src/lib/work-queue';

/**
 * WORK QUEUE — PARALLEL REVIEW DEPARTMENT CONSISTENCY TEST
 * =========================================================
 * Verifies that loadWorkQueue returns the same items that the Dashboard
 * KPIs count for all parallel review departments:
 *   - Manufacturing Engineering
 *   - Tool Engineering
 *   - Material
 *   - Sourcing
 *
 * The root cause of the inconsistency was: loadWorkQueue queried rfqs.status
 * using STAGE_OWNER_ACCESS_TYPE_MAP, but no stage maps to these parallel
 * review departments (the parallel_review stage is owned by product_development).
 * So ownedStatuses=[] and loadWorkQueue returned [].
 *
 * After the fix, loadWorkQueue queries rfq_department_tasks directly for these
 * departments — the same table the Dashboard uses.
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

const CO = 'company-test';
let raw: DatabaseSync;
let db: any;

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

  // ── Seed: Company, Departments, Users, RFQ in parallel_review, Department Tasks ──
  raw.exec(`INSERT INTO companies (id, name, owner_id) VALUES ('${CO}', 'TestCo', 'u-mfg')`);

  // Departments
  raw.exec(`INSERT INTO departments (id, company_id, department_code, department_name, is_active, sort_order) VALUES
    ('d-mfg', '${CO}', 'MFG_ENG', 'Manufacturing Engineering', 1, 1),
    ('d-tool', '${CO}', 'TOOL_ENG', 'Tool Engineering', 1, 2),
    ('d-mat', '${CO}', 'MATERIAL', 'Material', 1, 3),
    ('d-src', '${CO}', 'SOURCING', 'Sourcing', 1, 4),
    ('d-pd', '${CO}', 'PD', 'Product Development', 1, 5)`);

  // Users — one per parallel review department
  raw.exec(`INSERT INTO users (id, email, password_hash, name, company_id, access_type, status, created_at) VALUES
    ('u-mfg', 'mfg@x.com', 'h', 'Mfg User', '${CO}', 'manufacturing_engineering', 'active', '2026-01-01'),
    ('u-tool', 'tool@x.com', 'h', 'Tool User', '${CO}', 'tool_engineering', 'active', '2026-01-01'),
    ('u-mat', 'mat@x.com', 'h', 'Mat User', '${CO}', 'material', 'active', '2026-01-01'),
    ('u-src', 'src@x.com', 'h', 'Src User', '${CO}', 'sourcing', 'active', '2026-01-01'),
    ('u-pd', 'pd@x.com', 'h', 'PD User', '${CO}', 'product_development', 'active', '2026-01-01')`);

  // Customer
  raw.exec(`INSERT INTO customers (id, user_id, company_name, company_id) VALUES ('cust-1', 'u-mfg', 'Acme Corp', '${CO}')`);

  // RFQ in parallel_review stage
  raw.exec(`INSERT INTO rfqs (id, user_id, company_id, rfq_number, customer_id, status, priority, estimated_value, currency_code, is_draft, created_at, updated_at) VALUES
    ('rfq-1', 'u-pd', '${CO}', 'RFQ-2026-07-0001', 'cust-1', 'parallel_review', 'high', 500000, 'INR', 0, '2026-06-28 10:00:00', '2026-06-30 14:00:00'),
    ('rfq-2', 'u-pd', '${CO}', 'RFQ-2026-07-0002', 'cust-1', 'parallel_review', 'medium', 200000, 'INR', 0, '2026-06-29 10:00:00', '2026-07-01 14:00:00')`);

  // Department tasks — assigned to each user
  raw.exec(`INSERT INTO rfq_department_tasks (id, company_id, rfq_id, department_id, assigned_to, assigned_by, assigned_date, target_date, status, created_at, updated_at) VALUES
    ('t-mfg-1', '${CO}', 'rfq-1', 'd-mfg', 'u-mfg', 'u-pd', '2026-06-30', '2026-07-05', 'assigned', '2026-06-30 10:00:00', '2026-06-30 10:00:00'),
    ('t-mfg-2', '${CO}', 'rfq-2', 'd-mfg', 'u-mfg', 'u-pd', '2026-07-01', '2026-07-08', 'in_progress', '2026-07-01 10:00:00', '2026-07-01 10:00:00'),
    ('t-tool-1', '${CO}', 'rfq-1', 'd-tool', 'u-tool', 'u-pd', '2026-06-30', '2026-07-05', 'assigned', '2026-06-30 10:00:00', '2026-06-30 10:00:00'),
    ('t-mat-1', '${CO}', 'rfq-1', 'd-mat', 'u-mat', 'u-pd', '2026-06-30', '2026-07-05', 'assigned', '2026-06-30 10:00:00', '2026-06-30 10:00:00'),
    ('t-mat-2', '${CO}', 'rfq-2', 'd-mat', 'u-mat', 'u-pd', '2026-07-01', '2026-07-08', 'assigned', '2026-07-01 10:00:00', '2026-07-01 10:00:00'),
    ('t-src-1', '${CO}', 'rfq-1', 'd-src', 'u-src', 'u-pd', '2026-06-30', '2026-07-05', 'in_progress', '2026-06-30 10:00:00', '2026-06-30 10:00:00')`);

  // Completed task (should NOT appear)
  raw.exec(`INSERT INTO rfq_department_tasks (id, company_id, rfq_id, department_id, assigned_to, assigned_by, assigned_date, target_date, status, created_at, updated_at) VALUES
    ('t-mfg-done', '${CO}', 'rfq-1', 'd-mfg', 'u-mfg', 'u-pd', '2026-06-25', '2026-06-28', 'completed', '2026-06-25 10:00:00', '2026-06-28 10:00:00')`);
});

describe('loadWorkQueue — Parallel Review Departments', () => {

  const DEPARTMENTS = [
    { accessType: 'manufacturing_engineering', userId: 'u-mfg', expectedCount: 2, label: 'Manufacturing Engineering' },
    { accessType: 'tool_engineering', userId: 'u-tool', expectedCount: 1, label: 'Tool Engineering' },
    { accessType: 'material', userId: 'u-mat', expectedCount: 2, label: 'Material' },
    { accessType: 'sourcing', userId: 'u-src', expectedCount: 1, label: 'Sourcing' },
  ];

  for (const dept of DEPARTMENTS) {
    describe(dept.label, () => {
      it(`returns ${dept.expectedCount} items (same as Dashboard KPI count)`, async () => {
        const items = await loadWorkQueue(db as any, {
          id: dept.userId,
          company_id: CO,
          access_type: dept.accessType,
        });

        // The Dashboard KPI counts tasks with: assigned_to=userId AND status IN ('assigned','in_progress')
        const dashboardCount = raw.prepare(
          `SELECT COUNT(*) as c FROM rfq_department_tasks WHERE assigned_to = ? AND status IN ('assigned','in_progress')`
        ).get(dept.userId) as any;

        expect(items.length).toBe(dept.expectedCount);
        expect(items.length).toBe(dashboardCount.c);
      });

      it('does NOT include completed tasks', async () => {
        const items = await loadWorkQueue(db as any, {
          id: dept.userId,
          company_id: CO,
          access_type: dept.accessType,
        });
        expect(items.every(i => i.status !== 'completed')).toBe(true);
      });

      it('returns valid QueueItem shape with rfq_number', async () => {
        const items = await loadWorkQueue(db as any, {
          id: dept.userId,
          company_id: CO,
          access_type: dept.accessType,
        });
        for (const item of items) {
          expect(item.rfq_number).toBeTruthy();
          expect(item.id).toBeTruthy();
          expect(item.priority).toBeTruthy();
          expect(item.sla).toBeTruthy();
          expect(item.action_required).toBeTruthy();
          expect(typeof item.days_in_department).toBe('number');
        }
      });
    });
  }

  it('returns [] for a user with no assigned tasks', async () => {
    const items = await loadWorkQueue(db as any, {
      id: 'u-pd', // PD user has no department tasks
      company_id: CO,
      access_type: 'manufacturing_engineering', // pretend they are mfg_eng
    });
    expect(items.length).toBe(0);
  });

  it('returns [] when company_id is null', async () => {
    const items = await loadWorkQueue(db as any, {
      id: 'u-mfg',
      company_id: null,
      access_type: 'manufacturing_engineering',
    });
    expect(items.length).toBe(0);
  });

  describe('Dashboard vs My Queue parity — all departments', () => {
    for (const dept of DEPARTMENTS) {
      it(`${dept.label}: Dashboard Assigned count === My Queue count`, async () => {
        // Dashboard KPI query (from DeptReviewerDashboard.astro)
        const dashKpi = raw.prepare(
          `SELECT COUNT(*) as c FROM rfq_department_tasks WHERE assigned_to = ? AND status IN ('assigned','in_progress')`
        ).get(dept.userId) as any;

        // My Queue (loadWorkQueue)
        const queueItems = await loadWorkQueue(db as any, {
          id: dept.userId,
          company_id: CO,
          access_type: dept.accessType,
        });

        expect(queueItems.length).toBe(dashKpi.c);
      });
    }
  });

  describe('non-parallel departments still work via rfqs.status', () => {
    it('product_development sees RFQs in reviewing stage', async () => {
      // Add an RFQ in 'reviewing' stage
      raw.exec(`INSERT INTO rfqs (id, user_id, company_id, rfq_number, customer_id, status, priority, is_draft, created_at, updated_at) VALUES
        ('rfq-pd', 'u-pd', '${CO}', 'RFQ-PD-001', 'cust-1', 'reviewing', 'medium', 0, '2026-06-28 10:00:00', '2026-06-30 14:00:00')`);

      const items = await loadWorkQueue(db as any, {
        id: 'u-pd',
        company_id: CO,
        access_type: 'product_development',
      });
      expect(items.length).toBeGreaterThanOrEqual(1);
      expect(items.some(i => i.rfq_number === 'RFQ-PD-001')).toBe(true);
    });
  });
});
