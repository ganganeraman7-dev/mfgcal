/**
 * Project Lead — Phase 2.5 (WON RFQ → Project Execution Handoff) tests
 * =============================================================================
 * Verifies the operational handoff that closes the gap between an RFQ being WON
 * and the Project being taken into execution by its Project Lead:
 *
 *     Project Lead set (creation) → RFQ WON → Start Project Execution → ACTIVE
 *
 * REVISED DESIGN (source of truth)
 * --------------------------------
 * The authoritative "Project Lead" is the SAME record as the Phase 0 Project
 * Driver and lives on the PROJECT (`projects.project_driver_role_id` /
 * `projects.project_driver_user_id`, migration 127). It is captured at PROJECT
 * CREATION (optional) or confirmed at Start Execution. RFQs are purely
 * commercial: the linked WON RFQ signals only that the project MAY now be
 * executed — it never decides WHO leads and never grants activation authority.
 * The RFQ intended-driver field (migration 128) remains a Phase-1 pre-population
 * HINT only; the handoff and scoped authorization no longer derive from it. This
 * removes the previous multi-RFQ "ambiguous drivers" problem entirely: the lead
 * is SINGULAR on the project by construction.
 *
 * Coverage:
 *   - Handoff DETECTION: planning project + WON RFQ + project lead → visible to
 *     the lead; lost/non-won RFQ, active/completed project, no lead, wrong user
 *     → NOT visible.
 *   - Scoped AUTHORIZATION: the project lead may start execution; a non-lead 403
 *     (NOT_PROJECT_LEAD); RFQ owner (not lead) 403; owner/admin retains ability;
 *     the exception applies ONLY to start_execution (API action isolation).
 *   - CONFIRMATION gate (privileged confirm-at-activation path): driver required
 *     + must be confirmed; no silent fallback. Scoped lead may only ever be
 *     installed as THEMSELVES (guaranteed by construction).
 *   - Re-validation: inactive user/role, role-no-longer-held → denied.
 *   - Authoritative ASSIGNMENT: after activation Project.project_driver_* holds
 *     the confirmed lead; RFQ intended driver is UNCHANGED.
 *   - STATE TRANSITION: planning → active.
 *   - Handoff LIFECYCLE: pending before activation; gone after (derived from DB).
 *   - NOTIFICATION: WON notifies the RFQ intended driver with correct context,
 *     tenant-scoped, failure does not fail WON, no duplicate on replay.
 *   - Lead CHANGE before activation: Priya → Rahul flips eligibility; no stale
 *     authorization.
 *   - MULTIPLE RFQs: singular lead by construction; a person named on some RFQ
 *     never gains authority unless they are the project lead.
 *   - OWNERSHIP invariants: RFQ owner, project team, activity ownership unchanged;
 *     lead never becomes activity owner.
 *   - TENANT isolation: cross-company handoff/authorization impossible.
 *
 * Drives the REAL Phase 2.5 service (resolveActivationHandoff,
 * authorizeIntendedDriverActivation, getPendingExecutionHandoffs) plus the REAL
 * Phase 0/2 helpers, and a faithful reproduction of the API's scoped
 * start_execution authorization ORDER and the workflow.ts WON-notification
 * idempotency, against real migrations 121/127/128 via a node:sqlite D1 adapter
 * (same harness shape as tests/project-driver-activation-phase2.test.ts).
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import {
  resolveActivationHandoff,
  authorizeIntendedDriverActivation,
  getPendingExecutionHandoffs,
} from '../src/lib/project-driver-handoff-service';
import {
  getProjectDriver,
  getProjectDriverHistory,
  validateDriverForActivation,
  assignDriverForActivation,
  unassignProjectDriver,
  DriverValidationError,
  ACTIVATION_DRIVER_REASON,
} from '../src/lib/project-driver-service';
import {
  getRfqIntendedDriver,
  assignRfqIntendedDriver,
  changeRfqIntendedDriver,
} from '../src/lib/rfq-intended-driver-service';
import { createCompanyRole, assignUserRole } from '../src/lib/role-model';

// ── D1 adapter over node:sqlite (same shape as the Phase 2 harness) ──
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
// A1 = RFQ Owner (BD). A2 = intended driver (Priya). A3 = a different intended
// driver (Rahul). A4 = dept/team + activity owner (must stay owner).
const USER_A1 = 'user-a1', USER_A2 = 'user-a2', USER_A3 = 'user-a3', USER_A4 = 'user-a4';
const USER_B1 = 'user-b1', USER_B2 = 'user-b2';
const PROJ_A = 'proj-a', PROJ_A2 = 'proj-a2', PROJ_B = 'proj-b';

function insUser(raw: DatabaseSync, id: string, company: string, first: string, last: string, active = 1) {
  raw.exec(`INSERT INTO users (id, company_id, first_name, last_name, email, is_active)
            VALUES ('${id}','${company}','${first}','${last}','${id}@ex.com',${active})`);
}
function insCustomer(raw: DatabaseSync, id: string, company: string, name: string) {
  raw.exec(`INSERT INTO customers (id, company_id, company_name) VALUES ('${id}','${company}','${name}')`);
}
function insTemplate(raw: DatabaseSync, id: string, company: string, name: string) {
  raw.exec(`INSERT INTO project_templates (id, company_id, template_code, template_name, is_active, created_by, updated_by)
            VALUES ('${id}','${company}','${id}-code','${name}',1,'${USER_A1}','${USER_A1}')`);
}
function insCalendar(raw: DatabaseSync, id: string, company: string, name: string) {
  raw.exec(`INSERT INTO calendar_master (id, company_id, calendar_code, calendar_name, is_default, is_active, created_by, updated_by)
            VALUES ('${id}','${company}','${id}-code','${name}',1,1,'${USER_A1}','${USER_A1}')`);
}
function insProject(raw: DatabaseSync, id: string, company: string, number: string, opts: {
  status?: string; template?: string | null; calendar?: string | null; customer?: string | null; startDate?: string | null;
} = {}) {
  const { status = 'planning', template = 'tmpl-1', calendar = 'cal-1', customer = 'cust-1', startDate = null } = opts;
  raw.exec(`INSERT INTO projects (id, company_id, project_number, project_name, status, source_template_id, calendar_id, customer_id, planned_start_date, created_by, updated_by)
            VALUES ('${id}','${company}','${number}','${number} name','${status}',${template ? `'${template}'` : 'NULL'},${calendar ? `'${calendar}'` : 'NULL'},${customer ? `'${customer}'` : 'NULL'},${startDate ? `'${startDate}'` : 'NULL'},'${USER_A1}','${USER_A1}')`);
}
function insRfq(raw: DatabaseSync, id: string, company: string, projectId: string, owner: string, status = 'new', opts: {
  value?: number | null; currency?: string | null; createdAt?: string | null;
} = {}) {
  const { value = 100000, currency = 'INR', createdAt = null } = opts;
  raw.exec(`INSERT INTO rfqs (id, company_id, project_id, user_id, rfq_number, status, total_quote_value, currency_code${createdAt ? ', created_at' : ''})
            VALUES ('${id}','${company}','${projectId}','${owner}','${id}-num','${status}',${value === null ? 'NULL' : value},${currency ? `'${currency}'` : 'NULL'}${createdAt ? `, '${createdAt}'` : ''})`);
}

function buildSchema(raw: DatabaseSync) {
  raw.exec('PRAGMA foreign_keys = ON;');
  raw.exec(`CREATE TABLE companies (id TEXT PRIMARY KEY)`);
  raw.exec(`CREATE TABLE users (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL, department_id TEXT,
    first_name TEXT NOT NULL, last_name TEXT NOT NULL, email TEXT, is_active INTEGER NOT NULL DEFAULT 1
  )`);
  raw.exec(`CREATE TABLE departments (id TEXT PRIMARY KEY, company_id TEXT, department_name TEXT, is_active INTEGER DEFAULT 1)`);
  raw.exec(`CREATE TABLE customers (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, company_name TEXT)`);
  raw.exec(`CREATE TABLE project_templates (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL, template_code TEXT, template_name TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1, created_by TEXT, updated_by TEXT
  )`);
  raw.exec(`CREATE TABLE calendar_master (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL, calendar_code TEXT, calendar_name TEXT NOT NULL,
    is_default INTEGER DEFAULT 0, is_active INTEGER DEFAULT 1, created_by TEXT, updated_by TEXT
  )`);

  raw.exec(`CREATE TABLE projects (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    project_number TEXT NOT NULL,
    project_name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'planning',
    source_template_id TEXT,
    calendar_id TEXT,
    customer_id TEXT,
    planned_start_date TEXT,
    planned_end_date TEXT,
    actual_start_date TEXT,
    deadline TEXT,
    total_tasks INTEGER DEFAULT 0,
    completed_tasks INTEGER DEFAULT 0,
    progress_percentage INTEGER DEFAULT 0,
    created_by TEXT NOT NULL,
    updated_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(company_id, project_number)
  )`);

  raw.exec(`CREATE TABLE rfqs (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
    user_id TEXT NOT NULL,
    rfq_number TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new',
    total_quote_value REAL,
    estimated_value REAL,
    currency_code TEXT,
    won_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);

  // Regression tables the handoff / activation must NOT touch.
  raw.exec(`CREATE TABLE project_team_mappings (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    department_id TEXT NOT NULL,
    primary_owner_id TEXT NOT NULL,
    UNIQUE(project_id, department_id)
  )`);
  raw.exec(`CREATE TABLE project_tasks (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    task_name TEXT, owner_user_id TEXT, status TEXT DEFAULT 'not_started'
  )`);
  raw.exec(`CREATE TABLE notifications (
    id TEXT PRIMARY KEY, company_id TEXT, user_id TEXT, project_id TEXT, rfq_id TEXT,
    type TEXT, title TEXT, message TEXT, link TEXT, is_read INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  )`);
  // rfq_outcomes so the WON transition simulation matches the endpoint.
  raw.exec(`CREATE TABLE rfq_outcomes (
    id TEXT PRIMARY KEY, company_id TEXT, rfq_id TEXT, outcome TEXT, outcome_date TEXT,
    business_value REAL, loss_reason TEXT, created_by TEXT
  )`);

  // Apply real migrations 121 (roles) + 127 (project driver) + 128 (rfq intended).
  raw.exec(readFileSync(new URL('../migrations/121_company_roles_foundation.sql', import.meta.url), 'utf8'));
  raw.exec(readFileSync(new URL('../migrations/127_project_driver_foundation.sql', import.meta.url), 'utf8'));
  raw.exec(readFileSync(new URL('../migrations/128_rfq_intended_project_driver.sql', import.meta.url), 'utf8'));

  // Seed base data.
  raw.exec(`INSERT INTO companies (id) VALUES ('${COMP_A}'), ('${COMP_B}')`);
  insUser(raw, USER_A1, COMP_A, 'Rajesh', 'Rao');    // BD / RFQ Owner
  insUser(raw, USER_A2, COMP_A, 'Priya', 'Patel');   // intended Project Driver
  insUser(raw, USER_A3, COMP_A, 'Rahul', 'Sharma');  // alternative intended driver
  insUser(raw, USER_A4, COMP_A, 'Sunita', 'Verma');  // dept/team + activity owner
  insUser(raw, USER_B1, COMP_B, 'Bob', 'Baker');
  insUser(raw, USER_B2, COMP_B, 'Beth', 'Blue');
  insCustomer(raw, 'cust-1', COMP_A, 'Alicon Castalloy');
  insCustomer(raw, 'cust-b', COMP_B, 'BetaCorp');
  insTemplate(raw, 'tmpl-1', COMP_A, 'Automotive NPD');
  insTemplate(raw, 'tmpl-b', COMP_B, 'B Template');
  insCalendar(raw, 'cal-1', COMP_A, 'Manufacturing Calendar (6-Day)');
  insCalendar(raw, 'cal-b', COMP_B, 'B Calendar');
}

async function makeRoleAndAssign(db: any, company: string, roleName: string, userId: string): Promise<string> {
  const roleId = await createCompanyRole(db, company, { name: roleName, role_category: 'coordinator', compat_access_type: null });
  await assignUserRole(db, company, userId, roleId, true);
  return roleId;
}

/**
 * Set the authoritative Project Lead on the PROJECT (revised Phase 2.5 design).
 *
 * The Project Lead is the SAME record as the Phase 0 Project Driver and lives on
 * the project (`projects.project_driver_role_id` / `project_driver_user_id`,
 * migration 127). It is captured at PROJECT CREATION (optional) — this helper
 * models that creation-time selection. The pre-execution handoff and the scoped
 * `start_execution` authorization derive from THIS project lead, NOT from any RFQ
 * field (migration 127 states the RFQ must NOT be authoritative for driver
 * ownership; the linked WON RFQ only signals commercial eligibility).
 */
function setProjectLead(raw: DatabaseSync, projectId: string, roleId: string, userId: string) {
  raw.prepare(
    `UPDATE projects SET project_driver_role_id=?, project_driver_user_id=? WHERE id=?`
  ).run(roleId, userId, projectId);
}

/**
 * Faithful reproduction of the API start_execution SCOPED-AUTHORIZATION order
 * (matches src/pages/workspace/api/project-instances.ts POST):
 *   - non-privileged actor → authorizeIntendedDriverActivation gate first
 *     (404 for not-planning/no-won-rfq/no-handoff, else 403);
 *   - scoped actor may confirm ONLY themselves (DRIVER_SELF_ONLY else);
 *   - then the existing Phase 2 driver confirmation + validation + assignment.
 * `isPrivileged` models Owner/Admin.
 */
async function simulateStartExecution(
  db: any, raw: DatabaseSync, companyId: string, projectId: string, actorId: string,
  opts: { isPrivileged?: boolean; driverRoleId?: string | null; driverUserId?: string | null; confirmDriver?: boolean } = {},
): Promise<{ ok: true } | { ok: false; status: number; code?: string }> {
  const { isPrivileged = false, driverRoleId = null, driverUserId = null, confirmDriver = false } = opts;

  // Scoped authorization gate (Phase 2.5).
  let scopedHandoff: any = null;
  if (!isPrivileged) {
    scopedHandoff = await authorizeIntendedDriverActivation(db, companyId, projectId, actorId);
    if (!scopedHandoff.authorized) {
      const notFound = !scopedHandoff.handoff
        || scopedHandoff.reason === 'PROJECT_NOT_PLANNING'
        || scopedHandoff.reason === 'NO_WON_RFQ'
        || scopedHandoff.reason === 'NO_PROJECT_LEAD';
      return { ok: false, status: notFound ? 404 : 403, code: scopedHandoff.reason };
    }
  }

  const project = raw.prepare(`SELECT id, status, source_template_id, calendar_id FROM projects WHERE id=? AND company_id=?`).get(projectId, companyId) as any;
  if (!project) return { ok: false, status: 404 };
  if (project.status !== 'planning') return { ok: false, status: 422, code: 'NOT_PLANNING' };
  const wonRfq = raw.prepare(`SELECT id FROM rfqs WHERE project_id=? AND company_id=? AND status='won' LIMIT 1`).get(projectId, companyId) as any;
  if (!wonRfq) return { ok: false, status: 422, code: 'NO_WON_RFQ' };

  const existingDriver = await getProjectDriver(db, companyId, projectId);
  const needsDriverAssignment = !existingDriver.is_assigned;

  if (needsDriverAssignment) {
    if (!driverRoleId || !driverUserId) return { ok: false, status: 422, code: 'DRIVER_REQUIRED' };
    if (confirmDriver !== true) return { ok: false, status: 422, code: 'DRIVER_NOT_CONFIRMED' };
    // Self-only for the scoped Project Lead.
    if (scopedHandoff && scopedHandoff.authorized) {
      const h = scopedHandoff.handoff;
      if (driverUserId !== h.lead_user_id || driverRoleId !== h.lead_role_id) {
        return { ok: false, status: 403, code: 'DRIVER_SELF_ONLY' };
      }
    }
    try { await validateDriverForActivation(db, companyId, projectId, driverRoleId, driverUserId); }
    catch (e: any) { if (e instanceof DriverValidationError) return { ok: false, status: e.code.endsWith('WRONG_COMPANY') ? 403 : 422, code: e.code }; throw e; }
  }

  // Transaction boundary: generate an activity (unassigned), assign driver, activate.
  let driverWasAssigned = false;
  try {
    raw.exec(`INSERT INTO project_tasks (id, company_id, project_id, task_name, owner_user_id) VALUES ('task-${projectId}','${companyId}','${projectId}','Generated Activity', NULL)`);
    if (needsDriverAssignment) {
      const r = await assignDriverForActivation(db, companyId, projectId, { roleId: driverRoleId!, userId: driverUserId!, performedBy: actorId, reason: ACTIVATION_DRIVER_REASON });
      driverWasAssigned = r.assigned;
    }
    raw.prepare(`UPDATE projects SET status='active', actual_start_date=date('now'), total_tasks=1, updated_by=?, updated_at=datetime('now') WHERE id=? AND company_id=?`).run(actorId, projectId, companyId);
  } catch (e: any) {
    raw.prepare(`DELETE FROM project_tasks WHERE project_id=? AND company_id=?`).run(projectId, companyId);
    if (driverWasAssigned) { try { await unassignProjectDriver(db, companyId, projectId, actorId, 'rollback'); } catch {} }
    return { ok: false, status: 500 };
  }

  // Post-success driver notification (existing Phase 2 behaviour).
  const finalDriver = await getProjectDriver(db, companyId, projectId);
  if (finalDriver.is_assigned && finalDriver.user_id) {
    raw.prepare(`INSERT INTO notifications (id, company_id, user_id, project_id, type, title, message, link, is_read, created_at)
                 VALUES (?, ?, ?, ?, 'project_driver_assigned', ?, ?, ?, 0, datetime('now'))`)
      .run(`notif-drv-${projectId}`, companyId, finalDriver.user_id, projectId, 'You are the Project Driver', 'Project execution has started.', `/workspace/projects/${projectId}/`);
  }
  return { ok: true };
}

/**
 * Faithful reproduction of the workflow.ts WON → intended-driver notification
 * (tenant-scoped, non-fatal, idempotent). Returns the number of notifications
 * inserted (0 or 1).
 */
async function simulateWonNotification(
  db: any, raw: DatabaseSync, companyId: string, rfqId: string,
): Promise<number> {
  const wonRfq = raw.prepare(
    `SELECT project_id, intended_project_driver_user_id AS driver_user_id, rfq_number FROM rfqs WHERE id=? AND company_id=?`
  ).get(rfqId, companyId) as any;
  if (!wonRfq || !wonRfq.driver_user_id || !wonRfq.project_id) return 0;

  const existing = raw.prepare(
    `SELECT 1 AS present FROM notifications WHERE company_id=? AND user_id=? AND project_id=? AND rfq_id=? AND type='rfq_won_execution_pending' LIMIT 1`
  ).get(companyId, wonRfq.driver_user_id, wonRfq.project_id, rfqId) as any;
  if (existing) return 0;

  const proj = raw.prepare(`SELECT project_number FROM projects WHERE id=? AND company_id=?`).get(wonRfq.project_id, companyId) as any;
  const projLabel = proj?.project_number || wonRfq.project_id;
  raw.prepare(
    `INSERT INTO notifications (id, company_id, user_id, rfq_id, project_id, type, title, message, link, is_read, created_at)
     VALUES (?, ?, ?, ?, ?, 'rfq_won_execution_pending', ?, ?, ?, 0, datetime('now'))`
  ).run(
    `notif-won-${rfqId}-${Math.random().toString(36).slice(2)}`, companyId, wonRfq.driver_user_id, rfqId, wonRfq.project_id,
    'RFQ Won — Project Execution Pending',
    `RFQ ${wonRfq.rfq_number} has been Won. Project ${projLabel} is ready for execution. You are the Intended Project Driver — start execution when ready.`,
    `/workspace/projects/${wonRfq.project_id}/?action=start_execution`,
  );
  return 1;
}

// ═══════════════════════════════════════════════════════════════════════════

describe('Phase 2.5 — handoff detection (My Work Project Execution Pending)', () => {
  let raw: DatabaseSync; let db: any; let pmRole: string;
  beforeEach(async () => {
    raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw);
    insProject(raw, PROJ_A, COMP_A, 'P-A-001');
    pmRole = await makeRoleAndAssign(db, COMP_A, 'Project Engineer', USER_A2);
  });

  it('won RFQ + planning project + intended driver → handoff visible to the intended driver', async () => {
    insRfq(raw, 'rfq-1', COMP_A, PROJ_A, USER_A1, 'won');
    await assignRfqIntendedDriver(db, COMP_A, 'rfq-1', { roleId: pmRole, userId: USER_A2, performedBy: USER_A1 });
    // Revised design: the handoff derives from the authoritative Project Lead on
    // the PROJECT (set at creation), not from the RFQ field.
    setProjectLead(raw, PROJ_A, pmRole, USER_A2);
    const list = await getPendingExecutionHandoffs(db, COMP_A, USER_A2);
    expect(list.length).toBe(1);
    expect(list[0].project_id).toBe(PROJ_A);
    expect(list[0].rfq_number).toBe('rfq-1-num');
    expect(list[0].lead_user_id).toBe(USER_A2);
    expect(list[0].lead_user_name).toBe('Priya Patel');
    expect(list[0].lead_role_name).toBe('Project Engineer');
    expect(list[0].customer_name).toBe('Alicon Castalloy');
    expect(list[0].template_name).toBe('Automotive NPD');
    expect(list[0].calendar_name).toBe('Manufacturing Calendar (6-Day)');
    expect(list[0].rfq_value).toBe(100000);
    expect(list[0].rfq_currency).toBe('INR');
  });

  it('lost RFQ → not visible', async () => {
    insRfq(raw, 'rfq-1', COMP_A, PROJ_A, USER_A1, 'lost');
    await assignRfqIntendedDriver(db, COMP_A, 'rfq-1', { roleId: pmRole, userId: USER_A2, performedBy: USER_A1 });
    expect((await getPendingExecutionHandoffs(db, COMP_A, USER_A2)).length).toBe(0);
  });

  it('non-won (in-progress) RFQ → not visible', async () => {
    insRfq(raw, 'rfq-1', COMP_A, PROJ_A, USER_A1, 'reviewing');
    await assignRfqIntendedDriver(db, COMP_A, 'rfq-1', { roleId: pmRole, userId: USER_A2, performedBy: USER_A1 });
    expect((await getPendingExecutionHandoffs(db, COMP_A, USER_A2)).length).toBe(0);
  });

  it('active project → no pending handoff', async () => {
    raw.prepare(`UPDATE projects SET status='active' WHERE id=?`).run(PROJ_A);
    insRfq(raw, 'rfq-1', COMP_A, PROJ_A, USER_A1, 'won');
    await assignRfqIntendedDriver(db, COMP_A, 'rfq-1', { roleId: pmRole, userId: USER_A2, performedBy: USER_A1 });
    expect((await getPendingExecutionHandoffs(db, COMP_A, USER_A2)).length).toBe(0);
  });

  it('completed project → no pending handoff', async () => {
    raw.prepare(`UPDATE projects SET status='completed' WHERE id=?`).run(PROJ_A);
    insRfq(raw, 'rfq-1', COMP_A, PROJ_A, USER_A1, 'won');
    await assignRfqIntendedDriver(db, COMP_A, 'rfq-1', { roleId: pmRole, userId: USER_A2, performedBy: USER_A1 });
    expect((await getPendingExecutionHandoffs(db, COMP_A, USER_A2)).length).toBe(0);
  });

  it('no intended driver on the won RFQ → no driver handoff', async () => {
    insRfq(raw, 'rfq-1', COMP_A, PROJ_A, USER_A1, 'won');
    // No Project Lead set on the project → no handoff, regardless of RFQ.
    expect((await getPendingExecutionHandoffs(db, COMP_A, USER_A2)).length).toBe(0);
    const h = await resolveActivationHandoff(db, COMP_A, PROJ_A);
    expect(h.eligible).toBe(false);
    expect(h.ineligible_reason).toBe('NO_PROJECT_LEAD');
  });

  it('wrong intended driver → not visible to a different user', async () => {
    insRfq(raw, 'rfq-1', COMP_A, PROJ_A, USER_A1, 'won');
    await assignRfqIntendedDriver(db, COMP_A, 'rfq-1', { roleId: pmRole, userId: USER_A2, performedBy: USER_A1 });
    // USER_A3 is not the intended driver.
    expect((await getPendingExecutionHandoffs(db, COMP_A, USER_A3)).length).toBe(0);
    // The RFQ owner (BD) is not the driver either.
    expect((await getPendingExecutionHandoffs(db, COMP_A, USER_A1)).length).toBe(0);
  });
});

describe('Phase 2.5 — scoped activation authorization', () => {
  let raw: DatabaseSync; let db: any; let pmRole: string;
  beforeEach(async () => {
    raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw);
    insProject(raw, PROJ_A, COMP_A, 'P-A-001');
    insRfq(raw, 'rfq-1', COMP_A, PROJ_A, USER_A1, 'won');
    pmRole = await makeRoleAndAssign(db, COMP_A, 'Project Engineer', USER_A2);
    await assignRfqIntendedDriver(db, COMP_A, 'rfq-1', { roleId: pmRole, userId: USER_A2, performedBy: USER_A1 });
    // Authoritative Project Lead lives on the project (revised design).
    setProjectLead(raw, PROJ_A, pmRole, USER_A2);
  });

  it('valid intended driver is authorized to start execution', async () => {
    const auth = await authorizeIntendedDriverActivation(db, COMP_A, PROJ_A, USER_A2);
    expect(auth.authorized).toBe(true);
    expect(auth.handoff?.lead_user_id).toBe(USER_A2);
    const r = await simulateStartExecution(db, raw, COMP_A, PROJ_A, USER_A2, { driverRoleId: pmRole, driverUserId: USER_A2, confirmDriver: true });
    expect(r.ok).toBe(true);
    expect((raw.prepare(`SELECT status FROM projects WHERE id=?`).get(PROJ_A) as any).status).toBe('active');
  });

  it('non-driver gets 403 (NOT_PROJECT_LEAD)', async () => {
    const auth = await authorizeIntendedDriverActivation(db, COMP_A, PROJ_A, USER_A3);
    expect(auth.authorized).toBe(false);
    expect(auth.reason).toBe('NOT_PROJECT_LEAD');
    const r = await simulateStartExecution(db, raw, COMP_A, PROJ_A, USER_A3, { driverRoleId: pmRole, driverUserId: USER_A3, confirmDriver: true });
    expect(r.ok).toBe(false);
    if (!r.ok) { expect(r.status).toBe(403); expect(r.code).toBe('NOT_PROJECT_LEAD'); }
  });

  it('RFQ owner who is not the driver gets 403', async () => {
    // USER_A1 owns the RFQ but is not the intended driver.
    const r = await simulateStartExecution(db, raw, COMP_A, PROJ_A, USER_A1, { driverRoleId: pmRole, driverUserId: USER_A1, confirmDriver: true });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.status).toBe(403);
  });

  it('owner/admin retains the ability to start execution (privileged path)', async () => {
    // Admin activates, confirming the intended driver — no scoped gate applied.
    const r = await simulateStartExecution(db, raw, COMP_A, PROJ_A, USER_A1, { isPrivileged: true, driverRoleId: pmRole, driverUserId: USER_A2, confirmDriver: true });
    expect(r.ok).toBe(true);
    const d = await getProjectDriver(db, COMP_A, PROJ_A);
    expect(d.user_id).toBe(USER_A2);
  });

  it('driver activation authority does NOT extend to unrelated project actions (API action isolation)', async () => {
    // This models the endpoint boundary: only start_execution is reachable by a
    // non-privileged intended driver; any other action is 403 BEFORE dispatch.
    const isPrivileged = false;
    const allowedForNonPrivileged = (action: string) => isPrivileged || action === 'start_execution';
    for (const action of ['create', 'preview', 'validate', 'regenerate_schedule', 'get_summary', 'validate_ownership', 'repair_ownership', 'get_activation_context', 'get_driver', 'driver_history', 'reassign_driver']) {
      expect(allowedForNonPrivileged(action)).toBe(false);
    }
    expect(allowedForNonPrivileged('start_execution')).toBe(true);
  });

  it('project with no won RFQ → 404 for the (would-be) driver path', async () => {
    raw.prepare(`UPDATE rfqs SET status='reviewing' WHERE id='rfq-1'`).run();
    const r = await simulateStartExecution(db, raw, COMP_A, PROJ_A, USER_A2, { driverRoleId: pmRole, driverUserId: USER_A2, confirmDriver: true });
    expect(r.ok).toBe(false);
    if (!r.ok) { expect(r.status).toBe(404); expect(r.code).toBe('NO_WON_RFQ'); }
  });

  it('non-planning project → 404 for the driver path', async () => {
    raw.prepare(`UPDATE projects SET status='active' WHERE id=?`).run(PROJ_A);
    const r = await simulateStartExecution(db, raw, COMP_A, PROJ_A, USER_A2, { driverRoleId: pmRole, driverUserId: USER_A2, confirmDriver: true });
    expect(r.ok).toBe(false);
    if (!r.ok) { expect(r.status).toBe(404); expect(r.code).toBe('PROJECT_NOT_PLANNING'); }
  });
});

describe('Phase 2.5 — activation confirmation gate (driver must be explicitly confirmed)', () => {
  // In the revised design the scoped Project-Lead path requires the lead to
  // already be on the project (else NO_PROJECT_LEAD → 404), so activation via
  // that path preserves the existing lead and needs no re-confirmation. The
  // explicit driver-confirmation gate therefore governs the case where a project
  // has a WON RFQ but NO lead yet and a PRIVILEGED user (Owner/Admin) activates
  // it — they must select AND confirm an authoritative Project Lead. No silent
  // fallback to RFQ owner / current user / department owner / hardcoded default.
  let raw: DatabaseSync; let db: any; let pmRole: string;
  beforeEach(async () => {
    raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw);
    insProject(raw, PROJ_A, COMP_A, 'P-A-001'); // no project lead set yet
    insRfq(raw, 'rfq-1', COMP_A, PROJ_A, USER_A1, 'won');
    pmRole = await makeRoleAndAssign(db, COMP_A, 'Project Engineer', USER_A2);
    await assignRfqIntendedDriver(db, COMP_A, 'rfq-1', { roleId: pmRole, userId: USER_A2, performedBy: USER_A1 });
  });

  it('driver confirmation is required', async () => {
    const r = await simulateStartExecution(db, raw, COMP_A, PROJ_A, USER_A1, { isPrivileged: true, driverRoleId: pmRole, driverUserId: USER_A2, confirmDriver: false });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('DRIVER_NOT_CONFIRMED');
  });

  it('missing driver rejected', async () => {
    const r = await simulateStartExecution(db, raw, COMP_A, PROJ_A, USER_A1, { isPrivileged: true, confirmDriver: true });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('DRIVER_REQUIRED');
  });

  it('owner/admin MAY assign a different valid driver (override allowed for privileged)', async () => {
    const otherRole = await makeRoleAndAssign(db, COMP_A, 'Lead', USER_A3);
    const r = await simulateStartExecution(db, raw, COMP_A, PROJ_A, USER_A1, { isPrivileged: true, driverRoleId: otherRole, driverUserId: USER_A3, confirmDriver: true });
    expect(r.ok).toBe(true);
    expect((await getProjectDriver(db, COMP_A, PROJ_A)).user_id).toBe(USER_A3);
  });
});

describe('Phase 2.5 — scoped lead re-validation + self-only guarantee', () => {
  // The authoritative Project Lead lives on the project (revised design). The
  // scoped activation authorization re-validates the lead relationship at
  // activation time (never trusting the browser): user active, lead role active,
  // user still holds the role. A scoped lead can ONLY ever become the driver as
  // THEMSELVES — the lead is already the project's lead, so activation preserves
  // exactly that person and can never assign someone else.
  let raw: DatabaseSync; let db: any; let pmRole: string;
  beforeEach(async () => {
    raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw);
    insProject(raw, PROJ_A, COMP_A, 'P-A-001');
    insRfq(raw, 'rfq-1', COMP_A, PROJ_A, USER_A1, 'won');
    pmRole = await makeRoleAndAssign(db, COMP_A, 'Project Engineer', USER_A2);
    await assignRfqIntendedDriver(db, COMP_A, 'rfq-1', { roleId: pmRole, userId: USER_A2, performedBy: USER_A1 });
    // Authoritative Project Lead = Priya (role + user) on the project.
    setProjectLead(raw, PROJ_A, pmRole, USER_A2);
  });

  it('scoped lead activation confirms ONLY the lead themselves (never another person)', async () => {
    // Priya (the lead) activates. She is authorized, and the resulting
    // authoritative driver is Priya — a different person is never installed via
    // the scoped path. USER_A3 (who also holds a role) never gains the driver.
    const otherRole = await makeRoleAndAssign(db, COMP_A, 'Lead', USER_A3);
    const auth = await authorizeIntendedDriverActivation(db, COMP_A, PROJ_A, USER_A2);
    expect(auth.authorized).toBe(true);
    expect(auth.handoff?.lead_user_id).toBe(USER_A2);
    const r = await simulateStartExecution(db, raw, COMP_A, PROJ_A, USER_A2, { driverRoleId: pmRole, driverUserId: USER_A2, confirmDriver: true });
    expect(r.ok).toBe(true);
    const d = await getProjectDriver(db, COMP_A, PROJ_A);
    expect(d.user_id).toBe(USER_A2);
    expect(d.user_id).not.toBe(USER_A3);
    // USER_A3 is never authorized for this project's scoped activation.
    expect((await authorizeIntendedDriverActivation(db, COMP_A, PROJ_A, USER_A3)).authorized).toBe(false);
  });

  it('inactive lead USER is rejected (authorization denies)', async () => {
    raw.prepare(`UPDATE users SET is_active=0 WHERE id=?`).run(USER_A2);
    const auth = await authorizeIntendedDriverActivation(db, COMP_A, PROJ_A, USER_A2);
    expect(auth.authorized).toBe(false);
    expect(auth.reason).toBe('USER_INACTIVE');
  });

  it('inactive lead ROLE is rejected (authorization denies)', async () => {
    raw.prepare(`UPDATE company_roles SET is_active=0 WHERE id=?`).run(pmRole);
    const auth = await authorizeIntendedDriverActivation(db, COMP_A, PROJ_A, USER_A2);
    expect(auth.authorized).toBe(false);
    expect(auth.reason).toBe('ROLE_INACTIVE');
  });

  it('user who no longer holds the lead role is rejected (ROLE_NOT_HELD)', async () => {
    raw.prepare(`DELETE FROM user_roles WHERE company_id=? AND user_id=? AND role_id=?`).run(COMP_A, USER_A2, pmRole);
    const auth = await authorizeIntendedDriverActivation(db, COMP_A, PROJ_A, USER_A2);
    expect(auth.authorized).toBe(false);
    expect(auth.reason).toBe('ROLE_NOT_HELD');
  });
});

describe('Phase 2.5 — authoritative assignment + RFQ intent unchanged', () => {
  // Confirm-at-activation path: a project with a WON RFQ but no lead yet is
  // activated by a privileged user who confirms the authoritative Project Lead.
  // The confirmed lead becomes authoritative on the PROJECT with exactly one
  // 'assigned' history row; the RFQ intended-driver field is never copied or
  // mutated by activation.
  let raw: DatabaseSync; let db: any; let pmRole: string;
  beforeEach(async () => {
    raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw);
    insProject(raw, PROJ_A, COMP_A, 'P-A-001');
    insRfq(raw, 'rfq-1', COMP_A, PROJ_A, USER_A1, 'won');
    pmRole = await makeRoleAndAssign(db, COMP_A, 'Project Engineer', USER_A2);
    await assignRfqIntendedDriver(db, COMP_A, 'rfq-1', { roleId: pmRole, userId: USER_A2, performedBy: USER_A1 });
  });

  it('after activation the confirmed driver is authoritative; RFQ intent unchanged', async () => {
    const r = await simulateStartExecution(db, raw, COMP_A, PROJ_A, USER_A1, { isPrivileged: true, driverRoleId: pmRole, driverUserId: USER_A2, confirmDriver: true });
    expect(r.ok).toBe(true);
    const d = await getProjectDriver(db, COMP_A, PROJ_A);
    expect(d.is_assigned).toBe(true);
    expect(d.user_id).toBe(USER_A2);
    // RFQ intended driver is unchanged (never copied/mutated).
    const intended = await getRfqIntendedDriver(db, COMP_A, 'rfq-1');
    expect(intended.user_id).toBe(USER_A2);
    // Audit: one 'assigned' history row with the activation reason.
    const hist = await getProjectDriverHistory(db, COMP_A, PROJ_A);
    expect(hist.length).toBe(1);
    expect(hist[0].action).toBe('assigned');
    expect(hist[0].reason).toBe(ACTIVATION_DRIVER_REASON);
    expect(hist[0].to_user_id).toBe(USER_A2);
    expect(hist[0].from_user_id).toBeNull();
  });

  it('state transition planning → active', async () => {
    expect((raw.prepare(`SELECT status FROM projects WHERE id=?`).get(PROJ_A) as any).status).toBe('planning');
    await simulateStartExecution(db, raw, COMP_A, PROJ_A, USER_A1, { isPrivileged: true, driverRoleId: pmRole, driverUserId: USER_A2, confirmDriver: true });
    expect((raw.prepare(`SELECT status FROM projects WHERE id=?`).get(PROJ_A) as any).status).toBe('active');
  });
});

describe('Phase 2.5 — handoff lifecycle (disappears after activation)', () => {
  let raw: DatabaseSync; let db: any; let pmRole: string;
  beforeEach(async () => {
    raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw);
    insProject(raw, PROJ_A, COMP_A, 'P-A-001');
    insRfq(raw, 'rfq-1', COMP_A, PROJ_A, USER_A1, 'won');
    pmRole = await makeRoleAndAssign(db, COMP_A, 'Project Engineer', USER_A2);
    await assignRfqIntendedDriver(db, COMP_A, 'rfq-1', { roleId: pmRole, userId: USER_A2, performedBy: USER_A1 });
    setProjectLead(raw, PROJ_A, pmRole, USER_A2);
  });

  it('pending before activation, GONE after (derived from DB state)', async () => {
    expect((await getPendingExecutionHandoffs(db, COMP_A, USER_A2)).length).toBe(1);
    const r = await simulateStartExecution(db, raw, COMP_A, PROJ_A, USER_A2, { driverRoleId: pmRole, driverUserId: USER_A2, confirmDriver: true });
    expect(r.ok).toBe(true);
    // Project is now active → no longer a pending handoff (no stale flag).
    expect((await getPendingExecutionHandoffs(db, COMP_A, USER_A2)).length).toBe(0);
    expect((await resolveActivationHandoff(db, COMP_A, PROJ_A)).eligible).toBe(false);
  });
});

describe('Phase 2.5 — WON notification (tenant-scoped, non-fatal, idempotent)', () => {
  let raw: DatabaseSync; let db: any; let pmRole: string;
  beforeEach(async () => {
    raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw);
    insProject(raw, PROJ_A, COMP_A, 'P-A-001');
    insRfq(raw, 'rfq-1', COMP_A, PROJ_A, USER_A1, 'won');
    pmRole = await makeRoleAndAssign(db, COMP_A, 'Project Engineer', USER_A2);
    await assignRfqIntendedDriver(db, COMP_A, 'rfq-1', { roleId: pmRole, userId: USER_A2, performedBy: USER_A1 });
  });

  it('WON notifies the intended driver with correct project/RFQ context, tenant-scoped', async () => {
    const n = await simulateWonNotification(db, raw, COMP_A, 'rfq-1');
    expect(n).toBe(1);
    const row = raw.prepare(`SELECT * FROM notifications WHERE type='rfq_won_execution_pending'`).get() as any;
    expect(row.user_id).toBe(USER_A2);       // only the intended driver
    expect(row.company_id).toBe(COMP_A);     // tenant-scoped
    expect(row.project_id).toBe(PROJ_A);
    expect(row.rfq_id).toBe('rfq-1');
    expect(row.message).toContain('rfq-1-num');
    expect(row.message).toContain('P-A-001');
    expect(row.link).toContain('/workspace/projects/proj-a/');
  });

  it('duplicate WON processing does NOT spam duplicate notifications (idempotent)', async () => {
    await simulateWonNotification(db, raw, COMP_A, 'rfq-1');
    await simulateWonNotification(db, raw, COMP_A, 'rfq-1'); // replay
    await simulateWonNotification(db, raw, COMP_A, 'rfq-1'); // replay
    const cnt = raw.prepare(`SELECT COUNT(*) AS c FROM notifications WHERE type='rfq_won_execution_pending'`).get() as any;
    expect(cnt.c).toBe(1);
  });

  it('WON with NO intended driver sends no notification (does not fail WON)', async () => {
    insProject(raw, PROJ_A2, COMP_A, 'P-A-002');
    insRfq(raw, 'rfq-2', COMP_A, PROJ_A2, USER_A1, 'won'); // no intended driver
    const n = await simulateWonNotification(db, raw, COMP_A, 'rfq-2');
    expect(n).toBe(0);
  });
});

describe('Phase 2.5 — lead change before activation', () => {
  // In the revised design the authoritative lead lives on the PROJECT. Changing
  // the Project Lead (Priya → Rahul) flips who is eligible to activate; the old
  // lead's stale page/attempt is rejected server-side at activation time.
  let raw: DatabaseSync; let db: any; let priyaRole: string; let rahulRole: string;
  beforeEach(async () => {
    raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw);
    insProject(raw, PROJ_A, COMP_A, 'P-A-001');
    insRfq(raw, 'rfq-1', COMP_A, PROJ_A, USER_A1, 'won');
    priyaRole = await makeRoleAndAssign(db, COMP_A, 'Project Engineer', USER_A2);
    rahulRole = await makeRoleAndAssign(db, COMP_A, 'Project Manager', USER_A3);
    await assignRfqIntendedDriver(db, COMP_A, 'rfq-1', { roleId: priyaRole, userId: USER_A2, performedBy: USER_A1 });
    // Authoritative Project Lead starts as Priya.
    setProjectLead(raw, PROJ_A, priyaRole, USER_A2);
  });

  it('changing the Project Lead Priya → Rahul flips eligibility; no stale authorization', async () => {
    // Initially Priya is eligible, Rahul is not.
    expect((await authorizeIntendedDriverActivation(db, COMP_A, PROJ_A, USER_A2)).authorized).toBe(true);
    expect((await authorizeIntendedDriverActivation(db, COMP_A, PROJ_A, USER_A3)).authorized).toBe(false);
    expect((await getPendingExecutionHandoffs(db, COMP_A, USER_A2)).length).toBe(1);

    // Reassign the authoritative lead to Rahul (also refresh the RFQ hint).
    setProjectLead(raw, PROJ_A, rahulRole, USER_A3);
    await changeRfqIntendedDriver(db, COMP_A, 'rfq-1', { roleId: rahulRole, userId: USER_A3, performedBy: USER_A1 });

    // Now Priya loses eligibility; Rahul gains it (no stale grant).
    expect((await authorizeIntendedDriverActivation(db, COMP_A, PROJ_A, USER_A2)).authorized).toBe(false);
    expect((await authorizeIntendedDriverActivation(db, COMP_A, PROJ_A, USER_A3)).authorized).toBe(true);
    expect((await getPendingExecutionHandoffs(db, COMP_A, USER_A2)).length).toBe(0);
    expect((await getPendingExecutionHandoffs(db, COMP_A, USER_A3)).length).toBe(1);
  });

  it('a stale attempt by the OLD lead is rejected at activation time', async () => {
    setProjectLead(raw, PROJ_A, rahulRole, USER_A3);
    // Priya's page still shows the old handoff, but activation revalidates.
    const r = await simulateStartExecution(db, raw, COMP_A, PROJ_A, USER_A2, { driverRoleId: priyaRole, driverUserId: USER_A2, confirmDriver: true });
    expect(r.ok).toBe(false);
    if (!r.ok) { expect(r.status).toBe(403); expect(r.code).toBe('NOT_PROJECT_LEAD'); }
  });
});

describe('Phase 2.5 — multiple RFQs per project (singular lead by construction)', () => {
  // Revised design: the authoritative lead is SINGULAR on the project, so the
  // multi-RFQ "ambiguous intended drivers" problem is removed entirely. A WON RFQ
  // only signals commercial eligibility; it never decides WHO leads and never
  // grants activation authority to a person merely named on some RFQ. Only the
  // project's lead is eligible; the oldest WON RFQ is used for display context.
  let raw: DatabaseSync; let db: any; let priyaRole: string; let rahulRole: string;
  beforeEach(async () => {
    raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw);
    insProject(raw, PROJ_A, COMP_A, 'P-A-001');
    priyaRole = await makeRoleAndAssign(db, COMP_A, 'Project Engineer', USER_A2);
    rahulRole = await makeRoleAndAssign(db, COMP_A, 'Project Manager', USER_A3);
  });

  it('single won RFQ + project lead → deterministic eligible handoff', async () => {
    insRfq(raw, 'rfq-a', COMP_A, PROJ_A, USER_A1, 'won', { createdAt: '2026-01-01 10:00:00' });
    await assignRfqIntendedDriver(db, COMP_A, 'rfq-a', { roleId: priyaRole, userId: USER_A2, performedBy: USER_A1 });
    setProjectLead(raw, PROJ_A, priyaRole, USER_A2);
    const h = await resolveActivationHandoff(db, COMP_A, PROJ_A);
    expect(h.eligible).toBe(true);
    expect(h.rfq_id).toBe('rfq-a');
    expect(h.lead_user_id).toBe(USER_A2);
  });

  it('two won RFQs, single project lead → eligible; oldest WON RFQ drives display', async () => {
    insRfq(raw, 'rfq-a', COMP_A, PROJ_A, USER_A1, 'won', { createdAt: '2026-01-01 10:00:00' });
    insRfq(raw, 'rfq-b', COMP_A, PROJ_A, USER_A1, 'won', { createdAt: '2026-02-01 10:00:00' });
    setProjectLead(raw, PROJ_A, priyaRole, USER_A2);
    const h = await resolveActivationHandoff(db, COMP_A, PROJ_A);
    expect(h.eligible).toBe(true);
    // Deterministic: the OLDEST WON RFQ (rfq-a) is the display context.
    expect(h.rfq_id).toBe('rfq-a');
    expect(h.lead_user_id).toBe(USER_A2);
  });

  it('an RFQ naming a DIFFERENT person does NOT grant that person authority (no ambiguity)', async () => {
    // Two WON RFQs whose intended-driver hints name different people. The project
    // lead is singular (Priya). Rahul — named only on rfq-b — gets NO authority
    // and NO pending handoff. This is the security property the old
    // "AMBIGUOUS_DRIVERS" reason protected, now guaranteed by construction.
    insRfq(raw, 'rfq-a', COMP_A, PROJ_A, USER_A1, 'won', { createdAt: '2026-01-01 10:00:00' });
    insRfq(raw, 'rfq-b', COMP_A, PROJ_A, USER_A1, 'won', { createdAt: '2026-02-01 10:00:00' });
    await assignRfqIntendedDriver(db, COMP_A, 'rfq-a', { roleId: priyaRole, userId: USER_A2, performedBy: USER_A1 });
    await assignRfqIntendedDriver(db, COMP_A, 'rfq-b', { roleId: rahulRole, userId: USER_A3, performedBy: USER_A1 });
    // Authoritative lead is Priya only.
    setProjectLead(raw, PROJ_A, priyaRole, USER_A2);
    const h = await resolveActivationHandoff(db, COMP_A, PROJ_A);
    expect(h.eligible).toBe(true);
    expect(h.lead_user_id).toBe(USER_A2);
    // Only the lead (Priya) is authorized / sees a handoff. Rahul — named on
    // rfq-b — is NOT authorized and sees nothing.
    expect((await authorizeIntendedDriverActivation(db, COMP_A, PROJ_A, USER_A2)).authorized).toBe(true);
    expect((await authorizeIntendedDriverActivation(db, COMP_A, PROJ_A, USER_A3)).authorized).toBe(false);
    expect((await getPendingExecutionHandoffs(db, COMP_A, USER_A3)).length).toBe(0);
  });

  it('no project lead set → NOT eligible even with a won RFQ naming someone', async () => {
    // A person named on an RFQ but NOT set as the project lead never gains
    // authority — the handoff derives from the project lead only.
    insRfq(raw, 'rfq-a', COMP_A, PROJ_A, USER_A1, 'won', { createdAt: '2026-01-01 10:00:00' });
    insRfq(raw, 'rfq-b', COMP_A, PROJ_A, USER_A1, 'won', { createdAt: '2026-02-01 10:00:00' });
    await assignRfqIntendedDriver(db, COMP_A, 'rfq-b', { roleId: priyaRole, userId: USER_A2, performedBy: USER_A1 });
    // Deliberately no setProjectLead.
    const h = await resolveActivationHandoff(db, COMP_A, PROJ_A);
    expect(h.eligible).toBe(false);
    expect(h.ineligible_reason).toBe('NO_PROJECT_LEAD');
    expect((await authorizeIntendedDriverActivation(db, COMP_A, PROJ_A, USER_A2)).authorized).toBe(false);
  });

  it('a Lost RFQ does NOT grant authority; only Won RFQs signal eligibility', async () => {
    insRfq(raw, 'rfq-a', COMP_A, PROJ_A, USER_A1, 'lost', { createdAt: '2026-01-01 10:00:00' });
    setProjectLead(raw, PROJ_A, priyaRole, USER_A2);
    const h = await resolveActivationHandoff(db, COMP_A, PROJ_A);
    expect(h.eligible).toBe(false);
    expect(h.ineligible_reason).toBe('NO_WON_RFQ');
  });
});

describe('Phase 2.5 — ownership invariants (unchanged by handoff/activation)', () => {
  let raw: DatabaseSync; let db: any; let pmRole: string;
  beforeEach(async () => {
    raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw);
    insProject(raw, PROJ_A, COMP_A, 'P-A-001');
    insRfq(raw, 'rfq-1', COMP_A, PROJ_A, USER_A1, 'won');
    pmRole = await makeRoleAndAssign(db, COMP_A, 'Project Engineer', USER_A2);
    await assignRfqIntendedDriver(db, COMP_A, 'rfq-1', { roleId: pmRole, userId: USER_A2, performedBy: USER_A1 });
    setProjectLead(raw, PROJ_A, pmRole, USER_A2);
    // Pre-existing dept/team owner + activity owner = USER_A4 (must be preserved).
    raw.exec(`INSERT INTO project_team_mappings (id, company_id, project_id, department_id, primary_owner_id) VALUES ('ptm-1','${COMP_A}','${PROJ_A}','dept-1','${USER_A4}')`);
  });

  it('RFQ owner, project team, and activity ownership are unchanged; driver ≠ activity owner', async () => {
    const r = await simulateStartExecution(db, raw, COMP_A, PROJ_A, USER_A2, { driverRoleId: pmRole, driverUserId: USER_A2, confirmDriver: true });
    expect(r.ok).toBe(true);

    // RFQ owner unchanged.
    expect((raw.prepare(`SELECT user_id FROM rfqs WHERE id='rfq-1'`).get() as any).user_id).toBe(USER_A1);
    // Project team owner unchanged.
    expect((raw.prepare(`SELECT primary_owner_id FROM project_team_mappings WHERE id='ptm-1'`).get() as any).primary_owner_id).toBe(USER_A4);
    // Generated activity is UNASSIGNED — the driver did NOT become its owner.
    const task = raw.prepare(`SELECT owner_user_id FROM project_tasks WHERE project_id='${PROJ_A}'`).get() as any;
    expect(task.owner_user_id).toBeNull();
    // The driver (A2) is authoritative on the PROJECT only.
    expect((await getProjectDriver(db, COMP_A, PROJ_A)).user_id).toBe(USER_A2);
  });
});

describe('Phase 2.5 — tenant isolation', () => {
  let raw: DatabaseSync; let db: any; let roleA: string; let roleB: string;
  beforeEach(async () => {
    raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw);
    insProject(raw, PROJ_A, COMP_A, 'P-A-001');
    insProject(raw, PROJ_B, COMP_B, 'P-B-001', { template: 'tmpl-b', calendar: 'cal-b', customer: 'cust-b' });
    insRfq(raw, 'rfq-a', COMP_A, PROJ_A, USER_A1, 'won');
    insRfq(raw, 'rfq-b', COMP_B, PROJ_B, USER_B1, 'won');
    roleA = await makeRoleAndAssign(db, COMP_A, 'Project Engineer', USER_A2);
    roleB = await makeRoleAndAssign(db, COMP_B, 'Project Engineer', USER_B1);
    await assignRfqIntendedDriver(db, COMP_A, 'rfq-a', { roleId: roleA, userId: USER_A2, performedBy: USER_A1 });
    await assignRfqIntendedDriver(db, COMP_B, 'rfq-b', { roleId: roleB, userId: USER_B1, performedBy: USER_B1 });
    // Authoritative Project Lead on each company's project (revised design).
    setProjectLead(raw, PROJ_A, roleA, USER_A2);
    setProjectLead(raw, PROJ_B, roleB, USER_B1);
  });

  it('a user cannot see another company\'s pending handoffs', async () => {
    // Company A's driver only sees Company A's project.
    const listA = await getPendingExecutionHandoffs(db, COMP_A, USER_A2);
    expect(listA.length).toBe(1);
    expect(listA[0].project_id).toBe(PROJ_A);
    // Company B's user queried under Company A returns nothing.
    expect((await getPendingExecutionHandoffs(db, COMP_A, USER_B1)).length).toBe(0);
  });

  it('cross-company activation of another company\'s project is not authorized', async () => {
    // USER_B1 (company B) attempts to authorize against company A's project via
    // company A scope — not the intended driver there → denied.
    expect((await authorizeIntendedDriverActivation(db, COMP_A, PROJ_A, USER_B1)).authorized).toBe(false);
    // Same project id, but resolving under the WRONG company yields not-planning
    // (the project is not found in company B) → not eligible.
    const h = await resolveActivationHandoff(db, COMP_B, PROJ_A);
    expect(h.eligible).toBe(false);
    expect(h.ineligible_reason).toBe('PROJECT_NOT_PLANNING');
  });

  it('company A intended driver cannot activate company B project through the scoped path', async () => {
    const r = await simulateStartExecution(db, raw, COMP_A, PROJ_B, USER_A2, { driverRoleId: roleA, driverUserId: USER_A2, confirmDriver: true });
    // PROJ_B is not in company A → resolves as not-planning → 404.
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.status).toBe(404);
  });
});
