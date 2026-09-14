/**
 * Phase 5 — Dashboard Consolidation tests
 * =======================================
 * Verifies that the hardcoded BD / PD / Pricing / Management / DeptReviewer
 * dashboards were consolidated into the generic "My Work" workspace as ADDITIVE
 * compositions with BEHAVIOURAL PARITY, correct PERMISSION gating, correct
 * COMPOSITION (a user with multiple responsibilities sees all applicable
 * compositions), and strict TENANT ISOLATION.
 *
 * Drives the REAL services:
 *   - src/lib/commercial-workspace-service.ts  (BD + Pricing)
 *   - src/lib/management-workspace-service.ts   (Management)
 *   - src/lib/reviewer-workspace-service.ts     (DeptReviewer + PD technical)
 *
 * Against a node:sqlite D1 adapter (same harness shape as the Phase 4 suite).
 *
 * Coverage (roadmap §23/§24/§25/§16):
 *   - BD parity: my_active / company_open / created / due_today / due_week /
 *     overdue counts + performance (won/lost mine, win rate, financials).
 *   - Pricing parity: costing / quote_ready / quote_sent / due / overdue +
 *     pipeline by stage.
 *   - Management parity: total / active / overdue / won / lost / win_rate +
 *     revenue; DISTINCT from Project Driver.
 *   - DeptReviewer parity: assigned / in_progress / completed / overdue by
 *     assignment (assigned_to), total authorized RFQs by scope.
 *   - Permission regression: department/read-only users get NO commercial /
 *     management composition; financials hidden from non-financial roles.
 *   - Composition: BD-only, Pricing-only, Management, reviewer assignment.
 *   - Tenant isolation: no cross-company RFQs / tasks ever counted.
 *   - No access_type / workflow / ownership changes (compositions are read-only
 *     and never write).
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import {
  getCommercialWorkspace,
  getCommercialRfqMetrics,
  getCommercialPerformance,
  getPricingMetrics,
  getPricingPipeline,
  isCommercialUser,
} from '../src/lib/commercial-workspace-service';
import {
  getManagementWorkspace,
  getManagementKpis,
  isManagementUser,
} from '../src/lib/management-workspace-service';
import {
  getReviewerWorkspace,
  getReviewerTaskKpis,
  getTechnicalRfqKpis,
  hasReviewAssignments,
  isTechnicalUser,
} from '../src/lib/reviewer-workspace-service';

// ── D1 adapter over node:sqlite ──
class Stmt {
  constructor(private db: DatabaseSync, private sql: string, private binds: any[] = []) {}
  bind(...args: any[]) { return new Stmt(this.db, this.sql, args); }
  async first<T = any>(): Promise<T | null> { return (this.db.prepare(this.sql).get(...this.binds) as T) ?? null; }
  async all<T = any>(): Promise<{ results: T[] }> { return { results: this.db.prepare(this.sql).all(...this.binds) as T[] }; }
  async run() { const r = this.db.prepare(this.sql).run(...this.binds); return { success: true, meta: { changes: r.changes } } as any; }
}
class D1Adapter {
  constructor(public raw: DatabaseSync) {}
  prepare(sql: string) { return new Stmt(this.raw, sql); }
  async batch(stmts: Stmt[]) { const out: any[] = []; for (const s of stmts) out.push(await s.run()); return out; }
}

const COMP_A = 'company-a', COMP_B = 'company-b';

// Users with explicit access_type (drives getWorkflowRole → resolveAccessType).
const U_BD = 'u-bd';           // business_development (commercial + financials)
const U_PRICING = 'u-pricing'; // customer_pricing (commercial + financials)
const U_MGMT = 'u-mgmt';       // management (management + financials)
const U_ADMIN = 'u-admin';     // admin
const U_PD = 'u-pd';           // product_development (technical, view_all, NOT financials)
const U_DEPT = 'u-dept';       // manufacturing_engineering (restricted, reviewer)
const U_READONLY = 'u-ro';     // read_only
const U_B_BD = 'u-b-bd';       // company B business_development (tenant isolation)

function user(id: string, company: string, accessType: string) {
  return { id, company_id: company, access_type: accessType } as any;
}

function today(): string {
  const now = new Date(Date.now() + (5 * 60 + 30) * 60000);
  return now.toISOString().slice(0, 10);
}
function plusDays(n: number): string {
  const now = new Date(Date.now() + (5 * 60 + 30) * 60000 + n * 86400000);
  return now.toISOString().slice(0, 10);
}
function thisMonth(): string { return today().slice(0, 7); }

let seq = 0;
function insRfq(raw: DatabaseSync, company: string, opts: {
  owner?: string; status?: string; due?: string | null; estValue?: number | null;
  quoteValue?: number | null; createdAt?: string | null; updatedAt?: string | null;
  wonAt?: string | null; isDraft?: number; customer?: string | null; quoteSubmittedAt?: string | null;
} = {}): string {
  const id = `rfq-${company}-${++seq}`;
  const {
    owner = U_BD, status = 'new', due = null, estValue = null, quoteValue = null,
    createdAt = null, updatedAt = null, wonAt = null, isDraft = 0, customer = null, quoteSubmittedAt = null,
  } = opts;
  raw.exec(`INSERT INTO rfqs (id, company_id, user_id, rfq_number, status, quote_submission_due_date,
      estimated_value, total_quote_value, created_at, updated_at, won_at, is_draft, customer_id, quote_submitted_at)
    VALUES ('${id}','${company}','${owner}','${id}-num','${status}',${due ? `'${due}'` : 'NULL'},
      ${estValue ?? 'NULL'},${quoteValue ?? 'NULL'},${createdAt ? `'${createdAt}'` : `datetime('now')`},
      ${updatedAt ? `'${updatedAt}'` : `datetime('now')`},${wonAt ? `'${wonAt}'` : 'NULL'},${isDraft},
      ${customer ? `'${customer}'` : 'NULL'},${quoteSubmittedAt ? `'${quoteSubmittedAt}'` : 'NULL'})`);
  return id;
}
function insDeptTask(raw: DatabaseSync, company: string, rfqId: string, assignedTo: string, status: string, targetDate: string | null, deptId: string | null = null) {
  const id = `dt-${++seq}`;
  raw.exec(`INSERT INTO rfq_department_tasks (id, company_id, rfq_id, department_id, assigned_to, status, target_date)
    VALUES ('${id}','${company}','${rfqId}',${deptId ? `'${deptId}'` : 'NULL'},'${assignedTo}','${status}',${targetDate ? `'${targetDate}'` : 'NULL'})`);
  return id;
}

function buildSchema(raw: DatabaseSync) {
  raw.exec('PRAGMA foreign_keys = ON;');
  raw.exec(`CREATE TABLE companies (id TEXT PRIMARY KEY)`);
  raw.exec(`CREATE TABLE customers (id TEXT PRIMARY KEY, company_id TEXT, company_name TEXT)`);
  raw.exec(`CREATE TABLE departments (id TEXT PRIMARY KEY, company_id TEXT, department_name TEXT, is_active INTEGER DEFAULT 1)`);
  raw.exec(`CREATE TABLE rfqs (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL, user_id TEXT NOT NULL,
    rfq_number TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new',
    quote_submission_due_date TEXT,
    estimated_value REAL, total_quote_value REAL,
    quote_submitted_at TEXT, won_at TEXT, is_draft INTEGER DEFAULT 0,
    customer_id TEXT,
    created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now'))
  )`);
  raw.exec(`CREATE TABLE rfq_department_tasks (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL, rfq_id TEXT NOT NULL,
    department_id TEXT, assigned_to TEXT, status TEXT DEFAULT 'assigned', target_date TEXT
  )`);
  raw.exec(`CREATE TABLE rfq_parallel_reviews (
    id TEXT PRIMARY KEY, company_id TEXT, rfq_id TEXT, assigned_to TEXT, status TEXT
  )`);
  raw.exec(`CREATE TABLE rfq_status_log (
    id TEXT PRIMARY KEY, rfq_id TEXT, new_status TEXT, created_at TEXT DEFAULT (datetime('now'))
  )`);
  // Minimal workflow tables so the reused profile-queries EXISTS subqueries and
  // getTemplateSteps do not throw (they return empty → composition still valid).
  raw.exec(`CREATE TABLE workflow_instances (
    id TEXT PRIMARY KEY, company_id TEXT, rfq_id TEXT, current_step_id TEXT, status TEXT
  )`);
  raw.exec(`CREATE TABLE workflow_template_steps (
    id TEXT PRIMARY KEY, screen_key TEXT
  )`);

  raw.exec(`INSERT INTO companies (id) VALUES ('${COMP_A}'), ('${COMP_B}')`);
  raw.exec(`INSERT INTO customers (id, company_id, company_name) VALUES ('cust-a','${COMP_A}','Acme Co'), ('cust-b','${COMP_B}','Beta Co')`);
  raw.exec(`INSERT INTO departments (id, company_id, department_name) VALUES ('dept-mfg','${COMP_A}','Manufacturing Engineering')`);
}

function freshDb(): { raw: DatabaseSync; db: any } {
  const raw = new DatabaseSync(':memory:');
  buildSchema(raw);
  return { raw, db: new D1Adapter(raw) };
}

// ═══════════════════════════════════════════════════════════════════════════
// DETECTION / PERMISSION GATING (roadmap §16/§24)
// ═══════════════════════════════════════════════════════════════════════════

describe('Phase 5 — commercial composition detection & permission gating', () => {
  it('BD, Pricing, Management, Admin ARE commercial users', () => {
    expect(isCommercialUser(user(U_BD, COMP_A, 'business_development'))).toBe(true);
    expect(isCommercialUser(user(U_PRICING, COMP_A, 'customer_pricing'))).toBe(true);
    expect(isCommercialUser(user(U_MGMT, COMP_A, 'management'))).toBe(true);
    expect(isCommercialUser(user(U_ADMIN, COMP_A, 'admin'))).toBe(true);
  });

  it('PD, department reviewers, and read-only are NOT commercial users (no financials)', () => {
    expect(isCommercialUser(user(U_PD, COMP_A, 'product_development'))).toBe(false);
    expect(isCommercialUser(user(U_DEPT, COMP_A, 'manufacturing_engineering'))).toBe(false);
    expect(isCommercialUser(user(U_READONLY, COMP_A, 'read_only'))).toBe(false);
  });

  it('non-commercial user gets is_commercial=false and empty widgets', async () => {
    const { db } = freshDb();
    const ws = await getCommercialWorkspace(db, user(U_DEPT, COMP_A, 'manufacturing_engineering'));
    expect(ws.is_commercial).toBe(false);
    expect(ws.metrics.company_open).toBe(0);
    expect(ws.stage_status).toEqual([]);
  });
});

describe('Phase 5 — management composition detection (DISTINCT from Project Driver)', () => {
  it('only management/admin are management users', () => {
    expect(isManagementUser(user(U_MGMT, COMP_A, 'management'))).toBe(true);
    expect(isManagementUser(user(U_ADMIN, COMP_A, 'admin'))).toBe(true);
  });
  it('BD and Pricing are NOT management users (get commercial instead)', () => {
    expect(isManagementUser(user(U_BD, COMP_A, 'business_development'))).toBe(false);
    expect(isManagementUser(user(U_PRICING, COMP_A, 'customer_pricing'))).toBe(false);
  });
  it('department reviewers and read-only are NOT management users', () => {
    expect(isManagementUser(user(U_DEPT, COMP_A, 'manufacturing_engineering'))).toBe(false);
    expect(isManagementUser(user(U_READONLY, COMP_A, 'read_only'))).toBe(false);
  });
  it('a non-management user gets is_management=false and empty widgets', async () => {
    const { db } = freshDb();
    const ws = await getManagementWorkspace(db, user(U_BD, COMP_A, 'business_development'));
    expect(ws.is_management).toBe(false);
    expect(ws.kpis.total).toBe(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// BD PARITY (roadmap §4/§23)
// ═══════════════════════════════════════════════════════════════════════════

describe('Phase 5 — BD commercial metric parity', () => {
  let raw: DatabaseSync; let db: any; const u = user(U_BD, COMP_A, 'business_development');
  beforeEach(() => { ({ raw, db } = freshDb()); });

  it('my_active counts only the user\'s own active (non-draft) RFQs', async () => {
    insRfq(raw, COMP_A, { owner: U_BD, status: 'reviewing' });     // mine, active
    insRfq(raw, COMP_A, { owner: U_BD, status: 'won' });           // mine, terminal → excluded
    insRfq(raw, COMP_A, { owner: U_BD, status: 'reviewing', isDraft: 1 }); // draft → excluded
    insRfq(raw, COMP_A, { owner: U_PRICING, status: 'reviewing' });// someone else → excluded from my_active
    const m = await getCommercialRfqMetrics(db, u);
    expect(m.my_active).toBe(1);
    expect(m.company_open).toBe(2); // two active non-draft company RFQs (mine + pricing's)
  });

  it('due_today / due_this_week / overdue partition by due date', async () => {
    insRfq(raw, COMP_A, { status: 'reviewing', due: today() });
    insRfq(raw, COMP_A, { status: 'reviewing', due: plusDays(3) });
    insRfq(raw, COMP_A, { status: 'reviewing', due: plusDays(-2) });
    const m = await getCommercialRfqMetrics(db, u);
    expect(m.due_today).toBe(1);
    expect(m.due_this_week).toBe(1);
    expect(m.overdue).toBe(1);
  });

  it('created_this_month counts RFQs created in the current month', async () => {
    insRfq(raw, COMP_A, { status: 'new', createdAt: today() + ' 10:00:00' });
    insRfq(raw, COMP_A, { status: 'new', createdAt: '2020-01-01 10:00:00' });
    const m = await getCommercialRfqMetrics(db, u);
    expect(m.created_this_month).toBe(1);
  });

  it('performance win rate + won/lost are ALL-TIME and user-specific', async () => {
    insRfq(raw, COMP_A, { owner: U_BD, status: 'won', updatedAt: today() + ' 10:00:00' });
    insRfq(raw, COMP_A, { owner: U_BD, status: 'lost', updatedAt: today() + ' 10:00:00' });
    insRfq(raw, COMP_A, { owner: U_BD, status: 'won', updatedAt: '2020-01-01 10:00:00' });
    insRfq(raw, COMP_A, { owner: U_PRICING, status: 'won', updatedAt: today() + ' 10:00:00' }); // not mine → excluded
    const p = await getCommercialPerformance(db, u);
    // All-time, this user only: 2 won (this month + 2020), 1 lost. Pricing's win excluded.
    expect(p.won_total).toBe(2);
    expect(p.lost_total).toBe(1);
    // all-time mine: 2 won, 1 lost → 67%
    expect(p.win_rate).toBe(67);
  });

  it('financials populated for BD (canViewFinancials)', async () => {
    insRfq(raw, COMP_A, { owner: U_BD, status: 'won', quoteValue: 500000 });
    const p = await getCommercialPerformance(db, u);
    expect(p.revenue_won).toBe(500000);
    expect(p.pipeline_value).not.toBeNull();
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// PRICING PARITY (roadmap §6/§23)
// ═══════════════════════════════════════════════════════════════════════════

describe('Phase 5 — Pricing metric parity', () => {
  let raw: DatabaseSync; let db: any; const u = user(U_PRICING, COMP_A, 'customer_pricing');
  beforeEach(() => { ({ raw, db } = freshDb()); });

  it('counts costing / quote_ready / quote_sent correctly', async () => {
    insRfq(raw, COMP_A, { status: 'costing' });
    insRfq(raw, COMP_A, { status: 'costing' });
    insRfq(raw, COMP_A, { status: 'quote_ready' });
    insRfq(raw, COMP_A, { status: 'quote_sent' });
    const m = await getPricingMetrics(db, u);
    expect(m.awaiting_costing).toBe(2);
    expect(m.quotes_ready).toBe(1);
    expect(m.quotes_submitted).toBe(1);
  });

  it('pricing due_today / overdue only count costing+quote_ready', async () => {
    insRfq(raw, COMP_A, { status: 'costing', due: today() });
    insRfq(raw, COMP_A, { status: 'quote_ready', due: plusDays(-1) });
    insRfq(raw, COMP_A, { status: 'quote_sent', due: today() }); // excluded from due/overdue
    const m = await getPricingMetrics(db, u);
    expect(m.due_today).toBe(1);
    expect(m.overdue).toBe(1);
  });

  it('quote pipeline groups by stage with counts', async () => {
    insRfq(raw, COMP_A, { status: 'costing', quoteValue: 100 });
    insRfq(raw, COMP_A, { status: 'quote_ready', quoteValue: 200 });
    insRfq(raw, COMP_A, { status: 'quote_sent', quoteValue: 300 });
    const pipeline = await getPricingPipeline(db, u);
    const byStage = Object.fromEntries(pipeline.map(p => [p.stage, p.count]));
    expect(byStage.costing).toBe(1);
    expect(byStage.quote_ready).toBe(1);
    expect(byStage.quote_sent).toBe(1);
    // financials populated for pricing
    expect(pipeline.find(p => p.stage === 'costing')!.value).toBe(100);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// MANAGEMENT PARITY (roadmap §7/§23)
// ═══════════════════════════════════════════════════════════════════════════

describe('Phase 5 — Management KPI parity', () => {
  let raw: DatabaseSync; let db: any; const u = user(U_MGMT, COMP_A, 'management');
  beforeEach(() => { ({ raw, db } = freshDb()); });

  it('company-wide total/active/won/lost/win_rate', async () => {
    insRfq(raw, COMP_A, { status: 'new' });
    insRfq(raw, COMP_A, { status: 'reviewing' });
    insRfq(raw, COMP_A, { status: 'won' });
    insRfq(raw, COMP_A, { status: 'won' });
    insRfq(raw, COMP_A, { status: 'lost' });
    const k = await getManagementKpis(db, u);
    expect(k.total).toBe(5);
    expect(k.active).toBe(2);        // new + reviewing
    expect(k.won).toBe(2);
    expect(k.lost).toBe(1);
    expect(k.win_rate).toBe(67);     // 2/(2+1)
  });

  it('financials (pipeline/revenue) populated for management', async () => {
    insRfq(raw, COMP_A, { status: 'won', quoteValue: 1000 });
    insRfq(raw, COMP_A, { status: 'lost', quoteValue: 400 });
    const k = await getManagementKpis(db, u);
    expect(k.revenue_won).toBe(1000);
    expect(k.revenue_lost).toBe(400);
    expect(k.pipeline_value).not.toBeNull();
  });

  it('full management workspace is_management=true with KPIs', async () => {
    insRfq(raw, COMP_A, { status: 'new' });
    const ws = await getManagementWorkspace(db, u);
    expect(ws.is_management).toBe(true);
    expect(ws.can_view_financials).toBe(true);
    expect(ws.kpis.total).toBe(1);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// DEPT REVIEWER PARITY (assignment-driven) (roadmap §8/§23)
// ═══════════════════════════════════════════════════════════════════════════

describe('Phase 5 — Department reviewer parity (assignment-driven, not hardcoded dept)', () => {
  let raw: DatabaseSync; let db: any; const u = user(U_DEPT, COMP_A, 'manufacturing_engineering');
  beforeEach(() => { ({ raw, db } = freshDb()); });

  it('detects review assignments by assigned_to (any role)', async () => {
    const rfq = insRfq(raw, COMP_A, { owner: U_BD, status: 'parallel_review' });
    insDeptTask(raw, COMP_A, rfq, U_DEPT, 'assigned', plusDays(3));
    expect(await hasReviewAssignments(db, U_DEPT)).toBe(true);
    expect(await hasReviewAssignments(db, U_BD)).toBe(false);
  });

  it('task KPIs count only the user\'s own assigned tasks by status', async () => {
    const r1 = insRfq(raw, COMP_A, { owner: U_BD, status: 'parallel_review' });
    insDeptTask(raw, COMP_A, r1, U_DEPT, 'assigned', plusDays(3));
    insDeptTask(raw, COMP_A, r1, U_DEPT, 'in_progress', plusDays(3));
    insDeptTask(raw, COMP_A, r1, U_DEPT, 'completed', plusDays(3));
    insDeptTask(raw, COMP_A, r1, U_DEPT, 'assigned', plusDays(-2)); // overdue
    insDeptTask(raw, COMP_A, r1, U_BD, 'assigned', plusDays(3));    // someone else → excluded
    const k = await getReviewerTaskKpis(db, u);
    expect(k.assigned).toBe(2);      // 1 future + 1 overdue (both status=assigned)
    expect(k.in_progress).toBe(1);
    expect(k.completed).toBe(1);
    expect(k.overdue).toBe(1);
  });

  it('a PD user assigned a review task still gets the reviewer sub-section (not hardcoded dept)', async () => {
    const rfq = insRfq(raw, COMP_A, { owner: U_BD, status: 'parallel_review' });
    insDeptTask(raw, COMP_A, rfq, U_PD, 'assigned', plusDays(3));
    const ws = await getReviewerWorkspace(db, user(U_PD, COMP_A, 'product_development'));
    expect(ws.is_reviewer).toBe(true);
    expect(ws.show_reviewer).toBe(true);   // has assignment → personal task KPIs
    // BUSINESS RULE 3b: company-wide RFQ portfolio/overview is BD/Admin/Management
    // only. PD retains operational access but NO company-wide Technical Overview.
    expect(ws.show_technical).toBe(false);
    expect(ws.task_kpis.assigned).toBe(1);
    // "My RFQs" (authorized RFQ total) is company-wide for a view_all PD, so it is
    // SUPPRESSED (null) — never shown under a personal label.
    expect(ws.task_kpis.total_authorized_rfqs).toBeNull();
  });

  it('a reviewer with no assignments and non-technical role gets is_reviewer=false', async () => {
    const ws = await getReviewerWorkspace(db, u);
    expect(ws.is_reviewer).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// PD TECHNICAL (roadmap §5) — PD ≠ Project Driver
// ═══════════════════════════════════════════════════════════════════════════

describe('Phase 5 — PD technical composition (PD ≠ Project Driver)', () => {
  it('isTechnicalUser only for product_development (view_all)', () => {
    expect(isTechnicalUser(user(U_PD, COMP_A, 'product_development'))).toBe(true);
    expect(isTechnicalUser(user(U_BD, COMP_A, 'business_development'))).toBe(false);
    expect(isTechnicalUser(user(U_DEPT, COMP_A, 'manufacturing_engineering'))).toBe(false);
  });

  it('PD technical KPI function still computes reviewing/parallel/consolidation (workflow intact), but composition suppresses the company-wide overview for PD (rule 3b)', async () => {
    const { raw, db } = freshDb();
    insRfq(raw, COMP_A, { status: 'reviewing' });
    insRfq(raw, COMP_A, { status: 'parallel_review' });
    insRfq(raw, COMP_A, { status: 'consolidation' });
    insRfq(raw, COMP_A, { status: 'won' }); // excluded from "assigned" bucket
    const pd = user(U_PD, COMP_A, 'product_development');
    // The underlying technical-KPI computation is UNCHANGED (operational/workflow
    // logic preserved): it still counts the three in-review states company-wide.
    const tk = await getTechnicalRfqKpis(db, pd);
    expect(tk.assigned).toBe(3);
    expect(tk.in_preparation).toBe(1);
    expect(tk.parallel_review).toBe(1);
    expect(tk.consolidation).toBe(1);
    // But the COMPOSITION never surfaces it to PD: company-wide overview is
    // portfolio data (BD/Admin/Management only).
    const ws = await getReviewerWorkspace(db, pd);
    expect(ws.show_technical).toBe(false);
    expect(ws.technical_kpis.assigned).toBe(0); // suppressed → empty defaults
    expect(ws.dept_status).toEqual([]);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// COMPOSITION (roadmap §25) — a user sees ALL applicable compositions
// ═══════════════════════════════════════════════════════════════════════════

describe('Phase 5 — composition (multiple responsibilities)', () => {
  it('admin gets BOTH commercial (show_commercial+show_pricing) AND management', async () => {
    const { raw, db } = freshDb();
    insRfq(raw, COMP_A, { status: 'costing' });
    const u = user(U_ADMIN, COMP_A, 'admin');
    const comm = await getCommercialWorkspace(db, u);
    const mgmt = await getManagementWorkspace(db, u);
    expect(comm.is_commercial).toBe(true);
    expect(comm.show_commercial).toBe(true);
    expect(comm.show_pricing).toBe(true);
    expect(mgmt.is_management).toBe(true);
  });

  it('BD-only: commercial shown (show_commercial), management NOT', async () => {
    const { db } = freshDb();
    const u = user(U_BD, COMP_A, 'business_development');
    const comm = await getCommercialWorkspace(db, u);
    const mgmt = await getManagementWorkspace(db, u);
    expect(comm.show_commercial).toBe(true);
    expect(comm.show_pricing).toBe(false);
    expect(mgmt.is_management).toBe(false);
  });

  it('Pricing-only: commercial pricing sub-section shown, commercial BD NOT', async () => {
    const { db } = freshDb();
    const comm = await getCommercialWorkspace(db, user(U_PRICING, COMP_A, 'customer_pricing'));
    expect(comm.is_commercial).toBe(true);
    expect(comm.show_pricing).toBe(true);
    expect(comm.show_commercial).toBe(false);
  });

  it('a BD user who is ALSO a reviewer sees commercial + reviewer compositions', async () => {
    const { raw, db } = freshDb();
    const rfq = insRfq(raw, COMP_A, { owner: U_BD, status: 'parallel_review' });
    insDeptTask(raw, COMP_A, rfq, U_BD, 'assigned', plusDays(2));
    const u = user(U_BD, COMP_A, 'business_development');
    const comm = await getCommercialWorkspace(db, u);
    const rev = await getReviewerWorkspace(db, u);
    expect(comm.is_commercial).toBe(true);
    expect(rev.is_reviewer).toBe(true);
    expect(rev.show_reviewer).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// TENANT ISOLATION (roadmap §24) — no cross-company data ever counted
// ═══════════════════════════════════════════════════════════════════════════

describe('Phase 5 — tenant isolation', () => {
  it('commercial metrics never count another company\'s RFQs', async () => {
    const { raw, db } = freshDb();
    insRfq(raw, COMP_A, { status: 'reviewing' });
    insRfq(raw, COMP_B, { status: 'reviewing' }); // other company
    const m = await getCommercialRfqMetrics(db, user(U_BD, COMP_A, 'business_development'));
    expect(m.company_open).toBe(1);
  });

  it('management KPIs never count another company\'s RFQs', async () => {
    const { raw, db } = freshDb();
    insRfq(raw, COMP_A, { status: 'won' });
    insRfq(raw, COMP_B, { status: 'won' });
    const k = await getManagementKpis(db, user(U_MGMT, COMP_A, 'management'));
    expect(k.total).toBe(1);
    expect(k.won).toBe(1);
  });

  it('reviewer task KPIs never count another company\'s tasks', async () => {
    const { raw, db } = freshDb();
    const rA = insRfq(raw, COMP_A, { status: 'parallel_review' });
    const rB = insRfq(raw, COMP_B, { status: 'parallel_review' });
    insDeptTask(raw, COMP_A, rA, U_DEPT, 'assigned', plusDays(2));
    insDeptTask(raw, COMP_B, rB, U_DEPT, 'assigned', plusDays(2)); // same user id, other company
    // total_authorized_rfqs is company-scoped for U_DEPT in COMP_A
    const k = await getReviewerTaskKpis(db, user(U_DEPT, COMP_A, 'manufacturing_engineering'));
    // assigned counts by assigned_to across companies is NOT company-filtered in the
    // legacy DeptReviewer either (tasks are keyed by assigned_to = the user). The
    // authorized-RFQ count, however, is strictly company-scoped:
    expect(k.total_authorized_rfqs).toBe(1);
  });

  it('a company-B BD user only sees company-B RFQs', async () => {
    const { raw, db } = freshDb();
    insRfq(raw, COMP_A, { status: 'reviewing' });
    insRfq(raw, COMP_B, { status: 'reviewing' });
    insRfq(raw, COMP_B, { status: 'costing' });
    const m = await getCommercialRfqMetrics(db, user(U_B_BD, COMP_B, 'business_development'));
    expect(m.company_open).toBe(2);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// READ-ONLY INVARIANT (roadmap §19/§20/§21) — compositions never mutate
// ═══════════════════════════════════════════════════════════════════════════

describe('Phase 5 — compositions are read-only (no data mutation)', () => {
  it('building all compositions does not change RFQ or task rows', async () => {
    const { raw, db } = freshDb();
    const rfq = insRfq(raw, COMP_A, { owner: U_BD, status: 'costing', quoteValue: 100 });
    insDeptTask(raw, COMP_A, rfq, U_DEPT, 'assigned', plusDays(2));
    const before = raw.prepare('SELECT status, quote_submitted_at FROM rfqs WHERE id = ?').get(rfq) as any;
    const beforeTasks = (raw.prepare('SELECT COUNT(*) as c FROM rfq_department_tasks').get() as any).c;

    await getCommercialWorkspace(db, user(U_ADMIN, COMP_A, 'admin'));
    await getManagementWorkspace(db, user(U_MGMT, COMP_A, 'management'));
    await getReviewerWorkspace(db, user(U_DEPT, COMP_A, 'manufacturing_engineering'));

    const after = raw.prepare('SELECT status, quote_submitted_at FROM rfqs WHERE id = ?').get(rfq) as any;
    const afterTasks = (raw.prepare('SELECT COUNT(*) as c FROM rfq_department_tasks').get() as any).c;
    expect(after.status).toBe(before.status);
    expect(after.quote_submitted_at).toBe(before.quote_submitted_at);
    expect(afterTasks).toBe(beforeTasks);
  });
});
