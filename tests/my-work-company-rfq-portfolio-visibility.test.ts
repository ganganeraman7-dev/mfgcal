/**
 * My Work — Company RFQ Portfolio Visibility (Business Rule 3b)
 * ============================================================
 *
 * BUSINESS RULE UNDER TEST:
 *   Only Business Development, Admin, and Management may see the COMPANY-WIDE
 *   RFQ portfolio / totals in the consolidated "My Work" dashboard compositions.
 *
 *   Product Development and Customer Pricing retain FULL operational access to
 *   the RFQs routed to them (they still have rfqs:view_all authorization, still
 *   open/work RFQ detail, costing, and consolidation), but their My Work
 *   compositions MUST NOT surface company-wide RFQ counts/overviews:
 *     - No company-wide "My RFQs" total (suppressed → null).
 *     - No company-wide Technical RFQ Overview.
 *     - No company-wide Department Review Status.
 *     - No company-wide Commercial Overview / Pipeline Stage Status.
 *   They keep their genuine assigned/stage work (personal review tasks; the
 *   Pricing costing queue).
 *
 *   Restricted departments and read-only see only their authorized/personal work.
 *   Project Leads gain NO company RFQ visibility merely by leading a project.
 *   Tenant isolation is always enforced.
 *
 * The unauthorized company-wide metrics are NOT returned by the composition in
 * the first place (no CSS hiding).
 *
 * PERSONAS: A=BD, B=Admin, C=Management, D=Restricted reviewer, E=Project Lead,
 * plus PD and Pricing (the two roles the rule newly restricts).
 *
 * Modules under test:
 *   - src/lib/rbac.ts                          (canViewCompanyRfqPortfolio)
 *   - src/lib/reviewer-workspace-service.ts    (PD technical/overview gating)
 *   - src/lib/commercial-workspace-service.ts  (Pricing commercial gating)
 *   - src/lib/management-workspace-service.ts  (Management portfolio)
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import {
  canViewCompanyRfqPortfolio,
  canViewAllRfqs,
  RFQ_PORTFOLIO_ACCESS_TYPES,
} from '../src/lib/rbac';
import {
  getReviewerWorkspace,
  getReviewerTaskKpis,
  getTechnicalRfqKpis,
} from '../src/lib/reviewer-workspace-service';
import {
  getCommercialWorkspace,
} from '../src/lib/commercial-workspace-service';
import {
  getManagementWorkspace,
} from '../src/lib/management-workspace-service';

// ── Minimal D1 adapter over node:sqlite ──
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

const U_BD = 'u-bd';
const U_ADMIN = 'u-admin';
const U_MGMT = 'u-mgmt';
const U_PD = 'u-pd';
const U_PRICING = 'u-pricing';
const U_DEPT = 'u-dept';       // manufacturing_engineering (restricted)
const U_READONLY = 'u-ro';
const U_LEAD = 'u-lead';       // acts as a project lead but is a restricted dept role
const U_B_ADMIN = 'u-b-admin'; // company B admin (tenant isolation)

function user(id: string, company: string, accessType: string) {
  return { id, company_id: company, access_type: accessType } as any;
}
function plusDays(n: number): string {
  const now = new Date(Date.now() + (5 * 60 + 30) * 60000 + n * 86400000);
  return now.toISOString().slice(0, 10);
}

let seq = 0;
function insRfq(raw: DatabaseSync, company: string, opts: { owner?: string; status?: string; due?: string | null } = {}): string {
  const id = `rfq-${company}-${++seq}`;
  const { owner = U_BD, status = 'new', due = null } = opts;
  raw.exec(`INSERT INTO rfqs (id, company_id, user_id, rfq_number, status, quote_submission_due_date, is_draft)
    VALUES ('${id}','${company}','${owner}','${id}-num','${status}',${due ? `'${due}'` : 'NULL'},0)`);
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
    quote_submission_due_date TEXT, estimated_value REAL, total_quote_value REAL,
    quote_submitted_at TEXT, won_at TEXT, is_draft INTEGER DEFAULT 0, customer_id TEXT,
    created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now'))
  )`);
  raw.exec(`CREATE TABLE rfq_department_tasks (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL, rfq_id TEXT NOT NULL,
    department_id TEXT, assigned_to TEXT, status TEXT DEFAULT 'assigned', target_date TEXT
  )`);
  raw.exec(`CREATE TABLE rfq_parallel_reviews (id TEXT PRIMARY KEY, company_id TEXT, rfq_id TEXT, assigned_to TEXT, status TEXT)`);
  raw.exec(`CREATE TABLE rfq_status_log (id TEXT PRIMARY KEY, rfq_id TEXT, new_status TEXT, created_at TEXT DEFAULT (datetime('now')))`);
  raw.exec(`CREATE TABLE workflow_instances (id TEXT PRIMARY KEY, company_id TEXT, rfq_id TEXT, current_step_id TEXT, status TEXT)`);
  raw.exec(`CREATE TABLE workflow_template_steps (id TEXT PRIMARY KEY, screen_key TEXT)`);
  raw.exec(`INSERT INTO companies (id) VALUES ('${COMP_A}'), ('${COMP_B}')`);
  raw.exec(`INSERT INTO customers (id, company_id, company_name) VALUES ('cust-a','${COMP_A}','Acme Co'), ('cust-b','${COMP_B}','Beta Co')`);
  raw.exec(`INSERT INTO departments (id, company_id, department_name) VALUES ('dept-mfg','${COMP_A}','Manufacturing Engineering')`);
}

function freshDb(): { raw: DatabaseSync; db: any } {
  const raw = new DatabaseSync(':memory:');
  buildSchema(raw);
  return { raw, db: new D1Adapter(raw) };
}

/** Seed a company-wide spread of RFQs across the technical review + costing states. */
function seedCompanyRfqs(raw: DatabaseSync, company: string) {
  insRfq(raw, company, { status: 'reviewing' });
  insRfq(raw, company, { status: 'parallel_review' });
  insRfq(raw, company, { status: 'consolidation' });
  insRfq(raw, company, { status: 'costing' });
  insRfq(raw, company, { status: 'quote_ready' });
  insRfq(raw, company, { status: 'won' });
  insRfq(raw, company, { status: 'lost' });
}

// ════════════════════════════════════════════════════════════════════════════
// 1. Centralized authorization helper (single source of truth)
// ════════════════════════════════════════════════════════════════════════════

describe('canViewCompanyRfqPortfolio — single source of truth', () => {
  it('ONLY BD, Admin, Management are authorized for the company RFQ portfolio', () => {
    expect(canViewCompanyRfqPortfolio('business_development')).toBe(true);
    expect(canViewCompanyRfqPortfolio('admin')).toBe(true);
    expect(canViewCompanyRfqPortfolio('management')).toBe(true);
  });

  it('PD and Pricing are NOT authorized for the company RFQ portfolio', () => {
    expect(canViewCompanyRfqPortfolio('product_development')).toBe(false);
    expect(canViewCompanyRfqPortfolio('customer_pricing')).toBe(false);
  });

  it('restricted departments and read-only are NOT authorized', () => {
    expect(canViewCompanyRfqPortfolio('manufacturing_engineering')).toBe(false);
    expect(canViewCompanyRfqPortfolio('tool_engineering')).toBe(false);
    expect(canViewCompanyRfqPortfolio('material')).toBe(false);
    expect(canViewCompanyRfqPortfolio('sourcing')).toBe(false);
    expect(canViewCompanyRfqPortfolio('read_only')).toBe(false);
    expect(canViewCompanyRfqPortfolio(null)).toBe(false);
    expect(canViewCompanyRfqPortfolio(undefined)).toBe(false);
  });

  it('portfolio visibility is STRICTLY NARROWER than operational view_all (PD/Pricing keep view_all)', () => {
    // Operational authorization (open/work RFQs) is unchanged for PD & Pricing…
    expect(canViewAllRfqs('product_development')).toBe(true);
    expect(canViewAllRfqs('customer_pricing')).toBe(true);
    // …but the portfolio VISIBILITY is denied to them.
    expect(canViewCompanyRfqPortfolio('product_development')).toBe(false);
    expect(canViewCompanyRfqPortfolio('customer_pricing')).toBe(false);
  });

  it('the authorized set is exactly {admin, management, business_development}', () => {
    expect([...RFQ_PORTFOLIO_ACCESS_TYPES].sort()).toEqual(
      ['admin', 'business_development', 'management'].sort(),
    );
  });
});

// ════════════════════════════════════════════════════════════════════════════
// 2. Persona A/B/C — BD, Admin, Management SEE the company RFQ portfolio
// ════════════════════════════════════════════════════════════════════════════

describe('Personas A/B/C — BD, Admin, Management see company-wide RFQ portfolio', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { ({ raw, db } = freshDb()); seedCompanyRfqs(raw, COMP_A); });

  it('Persona C (Management) sees company-wide totals in the management composition', async () => {
    const ws = await getManagementWorkspace(db, user(U_MGMT, COMP_A, 'management'));
    expect(ws.is_management).toBe(true);
    expect(ws.kpis.total).toBe(7);          // all company RFQs
    expect(ws.kpis.won).toBe(1);
    expect(ws.kpis.lost).toBe(1);
  });

  it('Persona B (Admin) sees company-wide totals in the management composition', async () => {
    const ws = await getManagementWorkspace(db, user(U_ADMIN, COMP_A, 'admin'));
    expect(ws.is_management).toBe(true);
    expect(ws.kpis.total).toBe(7);
  });

  it('Persona A (BD) sees the company-wide Commercial Overview + stage status', async () => {
    const ws = await getCommercialWorkspace(db, user(U_BD, COMP_A, 'business_development'));
    expect(ws.is_commercial).toBe(true);
    expect(ws.show_commercial).toBe(true);         // company overview visible
    expect(ws.metrics.company_open).toBeGreaterThan(0);
  });

  it('BD/Admin/Management reviewer "My RFQs" (authorized total) is NOT suppressed', async () => {
    // A portfolio role that also happens to have a review assignment still gets
    // the authorized total (it is legitimately company-wide for them).
    const rfq = insRfq(raw, COMP_A, { status: 'parallel_review' });
    insDeptTask(raw, COMP_A, rfq, U_ADMIN, 'assigned', plusDays(2));
    const k = await getReviewerTaskKpis(db, user(U_ADMIN, COMP_A, 'admin'));
    expect(k.total_authorized_rfqs).not.toBeNull();
    expect(k.total_authorized_rfqs).toBe(8); // 7 seeded + 1 new
  });
});

// ════════════════════════════════════════════════════════════════════════════
// 3. PD — no company-wide portfolio, but technical/consolidation access intact
// ════════════════════════════════════════════════════════════════════════════

describe('Product Development — company-wide portfolio DENIED, operational access INTACT', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { ({ raw, db } = freshDb()); seedCompanyRfqs(raw, COMP_A); });

  it('PD does NOT get the company-wide Technical RFQ Overview or Department Review Status', async () => {
    const ws = await getReviewerWorkspace(db, user(U_PD, COMP_A, 'product_development'));
    expect(ws.show_technical).toBe(false);
    expect(ws.technical_kpis.assigned).toBe(0);   // suppressed empty defaults
    expect(ws.dept_status).toEqual([]);
  });

  it('PD "My RFQs" company-wide total is SUPPRESSED (null) even with personal assignments', async () => {
    const rfq = insRfq(raw, COMP_A, { status: 'parallel_review' });
    insDeptTask(raw, COMP_A, rfq, U_PD, 'assigned', plusDays(2));
    const ws = await getReviewerWorkspace(db, user(U_PD, COMP_A, 'product_development'));
    expect(ws.show_reviewer).toBe(true);                 // personal tasks still shown
    expect(ws.task_kpis.assigned).toBe(1);
    expect(ws.task_kpis.total_authorized_rfqs).toBeNull(); // company total suppressed
  });

  it('PD with NO assignments gets the whole reviewer composition hidden (is_reviewer=false)', async () => {
    const ws = await getReviewerWorkspace(db, user(U_PD, COMP_A, 'product_development'));
    expect(ws.is_reviewer).toBe(false);
  });

  it('PD OPERATIONAL access is unchanged: view_all + the technical KPI computation still work', async () => {
    // rfqs:view_all is unchanged (opens RFQ detail, costing, consolidation).
    expect(canViewAllRfqs('product_development')).toBe(true);
    // The technical/consolidation KPI COMPUTATION is preserved (workflow intact) —
    // it is merely not surfaced as a My Work portfolio card.
    const tk = await getTechnicalRfqKpis(db, user(U_PD, COMP_A, 'product_development'));
    expect(tk.assigned).toBe(3); // reviewing + parallel_review + consolidation
    expect(tk.consolidation).toBe(1);
  });
});

// ════════════════════════════════════════════════════════════════════════════
// 4. Pricing — no company-wide portfolio, but costing queue/workflow intact
// ════════════════════════════════════════════════════════════════════════════

describe('Customer Pricing — company-wide portfolio DENIED, costing workflow INTACT', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { ({ raw, db } = freshDb()); seedCompanyRfqs(raw, COMP_A); });

  it('Pricing does NOT get the company-wide Commercial Overview / Pipeline Stage Status', async () => {
    const ws = await getCommercialWorkspace(db, user(U_PRICING, COMP_A, 'customer_pricing'));
    expect(ws.show_commercial).toBe(false); // company overview + stage status hidden
  });

  it('Pricing KEEPS its actionable costing/quote queue (operational stage work)', async () => {
    const ws = await getCommercialWorkspace(db, user(U_PRICING, COMP_A, 'customer_pricing'));
    expect(ws.is_commercial).toBe(true);
    expect(ws.show_pricing).toBe(true);                 // costing queue retained
    expect(ws.pricing.awaiting_costing).toBe(1);        // the seeded costing RFQ
    expect(ws.pricing.quotes_ready).toBe(1);            // the seeded quote_ready RFQ
  });

  it('Pricing OPERATIONAL access is unchanged: rfqs:view_all preserved', () => {
    expect(canViewAllRfqs('customer_pricing')).toBe(true);
  });
});

// ════════════════════════════════════════════════════════════════════════════
// 5. Persona D — restricted department reviewer sees ONLY authorized/personal
// ════════════════════════════════════════════════════════════════════════════

describe('Persona D — restricted department reviewer sees only authorized/personal work', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { ({ raw, db } = freshDb()); seedCompanyRfqs(raw, COMP_A); });

  it('a restricted reviewer never sees company totals; "My RFQs" = only their assigned/created RFQs', async () => {
    // Company has 7 RFQs, but this reviewer is assigned exactly ONE.
    const mine = insRfq(raw, COMP_A, { status: 'parallel_review' });
    insDeptTask(raw, COMP_A, mine, U_DEPT, 'assigned', plusDays(2));
    const k = await getReviewerTaskKpis(db, user(U_DEPT, COMP_A, 'manufacturing_engineering'));
    expect(k.assigned).toBe(1);
    // total_authorized_rfqs is a LEGITIMATE personal figure here (view_assigned
    // scope = own assigned/created), NOT the company total of 8.
    expect(k.total_authorized_rfqs).toBe(1);
  });

  it('a restricted reviewer never gets the technical overview or company dept status', async () => {
    const mine = insRfq(raw, COMP_A, { status: 'parallel_review' });
    insDeptTask(raw, COMP_A, mine, U_DEPT, 'assigned', plusDays(2));
    const ws = await getReviewerWorkspace(db, user(U_DEPT, COMP_A, 'manufacturing_engineering'));
    expect(ws.show_technical).toBe(false);
    expect(ws.dept_status).toEqual([]);
  });

  it('read-only sees no commercial/management composition at all', async () => {
    const comm = await getCommercialWorkspace(db, user(U_READONLY, COMP_A, 'read_only'));
    const mgmt = await getManagementWorkspace(db, user(U_READONLY, COMP_A, 'read_only'));
    expect(comm.is_commercial).toBe(false);
    expect(mgmt.is_management).toBe(false);
  });
});

// ════════════════════════════════════════════════════════════════════════════
// 6. Persona E — Project Lead does NOT gain company RFQ visibility from leading
// ════════════════════════════════════════════════════════════════════════════

describe('Persona E — Project Lead gains NO company RFQ portfolio visibility', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { ({ raw, db } = freshDb()); seedCompanyRfqs(raw, COMP_A); });

  it('a restricted-role user who leads a project still cannot see company RFQ portfolio', async () => {
    // U_LEAD is a restricted department role; "leading a project" is orthogonal to
    // RFQ portfolio authorization, which is role-based only.
    expect(canViewCompanyRfqPortfolio('manufacturing_engineering')).toBe(false);
    const comm = await getCommercialWorkspace(db, user(U_LEAD, COMP_A, 'manufacturing_engineering'));
    const mgmt = await getManagementWorkspace(db, user(U_LEAD, COMP_A, 'manufacturing_engineering'));
    expect(comm.is_commercial).toBe(false);
    expect(mgmt.is_management).toBe(false);
  });
});

// ════════════════════════════════════════════════════════════════════════════
// 7. Tenant isolation — portfolio numbers never cross companies
// ════════════════════════════════════════════════════════════════════════════

describe('Tenant isolation — company-wide portfolio never leaks across companies', () => {
  it('a company-A manager sees only company-A totals; a company-B admin sees only company-B', async () => {
    const { raw, db } = freshDb();
    seedCompanyRfqs(raw, COMP_A);                 // 7 in A
    insRfq(raw, COMP_B, { status: 'reviewing' }); // 1 in B
    insRfq(raw, COMP_B, { status: 'won' });       // + 1 in B = 2

    const a = await getManagementWorkspace(db, user(U_MGMT, COMP_A, 'management'));
    const b = await getManagementWorkspace(db, user(U_B_ADMIN, COMP_B, 'admin'));
    expect(a.kpis.total).toBe(7);
    expect(b.kpis.total).toBe(2);
  });
});
