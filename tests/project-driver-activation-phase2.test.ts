/**
 * Project Driver — Phase 2 (Execution Activation) tests
 * =====================================================
 * Verifies the transition RFQ WON → controlled Project Execution activation
 * with authoritative Project Driver confirmation. MfgCal is Project-First: the
 * authoritative driver lives on the PROJECT (Phase 0, migration 127); the RFQ
 * holds only an OPTIONAL intended driver (Phase 1, migration 128) used as a
 * SUGGESTION for prefill.
 *
 * Coverage (roadmap §21):
 *   - Intended-driver prefill: RFQ intended driver → suggested; no intent → none;
 *     user can override the suggestion.
 *   - Driver requirement: activation without a confirmed driver fails; valid
 *     role+user allows it; invalid role/user fails.
 *   - Authoritative assignment: after activation Project.project_driver_* holds
 *     the CONFIRMED driver (not the RFQ suggestion if overridden).
 *   - Independence: RFQ Owner ≠ RFQ Intended Driver ≠ Project Driver all differ.
 *   - WON: marking an RFQ won does NOT activate execution / assign driver /
 *     change project status.
 *   - Activation: WON + confirmed driver + valid inputs activates the project.
 *   - Multiple RFQs: differing intended drivers never create multiple project
 *     drivers; only the confirmed one is authoritative.
 *   - Project Team: driver does not replace project_team_mappings.
 *   - Activities: driver does not become activity owner.
 *   - History: activation records previous/new/user/timestamp/activation reason.
 *   - Atomicity: a forced activation failure leaves NO partial driver / no
 *     committed driver / no orphaned generated data.
 *   - Already active: reopening activation does not overwrite the driver or add
 *     duplicate history.
 *   - Security: cross-tenant driver assignment is impossible; the activation
 *     authorization gate cannot be bypassed.
 *
 * These tests drive the REAL Phase 2 service helpers (validateDriverForActivation,
 * assignDriverForActivation) and a faithful reproduction of the API's
 * start_execution orchestration ORDER (validate up-front → assign inside the
 * transaction boundary → rollback on failure → notify on success), against real
 * migrations 121/127/128 via a node:sqlite D1 adapter (same harness shape as
 * tests/rfq-intended-driver-phase1.test.ts).
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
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
} from '../src/lib/rfq-intended-driver-service';
import { createCompanyRole, assignUserRole } from '../src/lib/role-model';

// ── D1 adapter over node:sqlite (same shape as the Phase 1 harness) ──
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
// USER_A1 = RFQ Owner (BD).  A2 = intended PM driver.  A3 = a different chosen
// driver (override).  A4 = a dept/team owner + activity owner (must stay owner).
const USER_A1 = 'user-a1', USER_A2 = 'user-a2', USER_A3 = 'user-a3', USER_A4 = 'user-a4';
const USER_B1 = 'user-b1';
const PROJ_A = 'proj-a', PROJ_A2 = 'proj-a2', PROJ_B = 'proj-b';

function insUser(raw: DatabaseSync, id: string, company: string, first: string, last: string, active = 1) {
  raw.exec(`INSERT INTO users (id, company_id, first_name, last_name, email, is_active)
            VALUES ('${id}','${company}','${first}','${last}','${id}@ex.com',${active})`);
}
function insProject(raw: DatabaseSync, id: string, company: string, number: string, status = 'planning', template = 'tmpl-1', calendar = 'cal-1') {
  raw.exec(`INSERT INTO projects (id, company_id, project_number, project_name, status, source_template_id, calendar_id, created_by, updated_by)
            VALUES ('${id}','${company}','${number}','${number} name','${status}','${template}','${calendar}','${USER_A1}','${USER_A1}')`);
}
function insRfq(raw: DatabaseSync, id: string, company: string, projectId: string, owner: string, status = 'new') {
  raw.exec(`INSERT INTO rfqs (id, company_id, project_id, user_id, rfq_number, status)
            VALUES ('${id}','${company}','${projectId}','${owner}','${id}-num','${status}')`);
}

function buildSchema(raw: DatabaseSync) {
  raw.exec('PRAGMA foreign_keys = ON;');
  raw.exec(`CREATE TABLE companies (id TEXT PRIMARY KEY)`);
  raw.exec(`CREATE TABLE users (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL, department_id TEXT,
    first_name TEXT NOT NULL, last_name TEXT NOT NULL, email TEXT, is_active INTEGER NOT NULL DEFAULT 1
  )`);
  raw.exec(`CREATE TABLE departments (id TEXT PRIMARY KEY, company_id TEXT, department_name TEXT, is_active INTEGER DEFAULT 1)`);

  // Projects — authoritative Project Driver lives here (Phase 0 / mig 127).
  // Includes the columns the activation flow updates so the simulation is faithful.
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

  // RFQs — many per project. user_id is the RFQ Owner (BD), distinct from the
  // intended driver added by migration 128.
  raw.exec(`CREATE TABLE rfqs (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
    user_id TEXT NOT NULL,
    rfq_number TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new',
    won_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);

  // Regression tables the activation / driver ops must NOT touch.
  raw.exec(`CREATE TABLE project_team_mappings (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    department_id TEXT NOT NULL,
    primary_owner_id TEXT NOT NULL,
    UNIQUE(project_id, department_id)
  )`);
  // Minimal activity table to prove the driver never becomes an activity owner.
  raw.exec(`CREATE TABLE project_tasks (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    task_name TEXT, owner_user_id TEXT, status TEXT DEFAULT 'not_started'
  )`);
  // Notifications — the activation handoff reuses this (mig 091 added project_id).
  raw.exec(`CREATE TABLE notifications (
    id TEXT PRIMARY KEY, company_id TEXT, user_id TEXT, project_id TEXT, rfq_id TEXT,
    type TEXT, title TEXT, message TEXT, link TEXT, is_read INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  )`);

  // Apply real migrations 121 (roles) + 127 (project driver) + 128 (rfq intended).
  raw.exec(readFileSync(new URL('../migrations/121_company_roles_foundation.sql', import.meta.url), 'utf8'));
  raw.exec(readFileSync(new URL('../migrations/127_project_driver_foundation.sql', import.meta.url), 'utf8'));
  raw.exec(readFileSync(new URL('../migrations/128_rfq_intended_project_driver.sql', import.meta.url), 'utf8'));

  // Seed base data.
  raw.exec(`INSERT INTO companies (id) VALUES ('${COMP_A}'), ('${COMP_B}')`);
  insUser(raw, USER_A1, COMP_A, 'Rajesh', 'Rao');    // BD / RFQ Owner
  insUser(raw, USER_A2, COMP_A, 'Rahul', 'Sharma');  // intended Project Driver (PM)
  insUser(raw, USER_A3, COMP_A, 'Amit', 'Kumar');    // override driver
  insUser(raw, USER_A4, COMP_A, 'Sunita', 'Verma');  // dept/team + activity owner
  insUser(raw, USER_B1, COMP_B, 'Bob', 'Baker');
}

async function makeRoleAndAssign(db: any, company: string, roleName: string, userId: string): Promise<string> {
  const roleId = await createCompanyRole(db, company, { name: roleName, role_category: 'coordinator', compat_access_type: null });
  await assignUserRole(db, company, userId, roleId, true);
  return roleId;
}

/**
 * Faithful reproduction of the API start_execution orchestration ORDER for the
 * Project-Driver-relevant steps (matches src/pages/workspace/api/project-instances.ts):
 *   1. gate: project must be planning + have Won RFQ (checked by caller/tests)
 *   2. determine existing driver → needsDriverAssignment = !is_assigned
 *   3. up-front VALIDATE driver (no write) when needed
 *   4. inside the transaction: simulate template expansion (insert a task) then
 *      assignDriverForActivation, then flip status → active
 *   5. on failure: rollback generated data AND unassign driver iff we assigned it
 *   6. on success: notify the driver (project-scoped notifications row)
 * `failAfterDriver` forces a post-driver-assignment failure to test atomicity.
 */
async function simulateActivation(
  db: any, raw: DatabaseSync, companyId: string, projectId: string, actorId: string,
  opts: { driverRoleId?: string | null; driverUserId?: string | null; confirmDriver?: boolean; failAfterDriver?: boolean } = {},
): Promise<{ ok: true; assigned: boolean } | { ok: false; status: number; code?: string; error: string }> {
  const { driverRoleId = null, driverUserId = null, confirmDriver = false, failAfterDriver = false } = opts;

  const project = raw.prepare(`SELECT id, status, source_template_id, calendar_id FROM projects WHERE id=? AND company_id=?`).get(projectId, companyId) as any;
  if (!project) return { ok: false, status: 404, error: 'Project not found' };
  if (project.status !== 'planning') return { ok: false, status: 422, error: 'Project must be in Planning status to start execution' };
  if (!project.source_template_id) return { ok: false, status: 422, error: 'Project must have a template assigned' };
  if (!project.calendar_id) return { ok: false, status: 422, error: 'Project must have a working calendar assigned' };

  const wonRfq = raw.prepare(`SELECT id FROM rfqs WHERE project_id=? AND status='won' LIMIT 1`).get(projectId) as any;
  if (!wonRfq) return { ok: false, status: 422, error: 'No Won RFQ found' };

  // Step 2/3: driver gate (up-front validation, no write).
  let existingDriver;
  try { existingDriver = await getProjectDriver(db, companyId, projectId); }
  catch (e: any) { if (e instanceof DriverValidationError) return { ok: false, status: 422, code: e.code, error: e.message }; throw e; }
  const needsDriverAssignment = !existingDriver.is_assigned;

  if (needsDriverAssignment) {
    if (!driverRoleId || !driverUserId) return { ok: false, status: 422, code: 'DRIVER_REQUIRED', error: 'A Project Driver (role and person) must be selected' };
    if (confirmDriver !== true) return { ok: false, status: 422, code: 'DRIVER_NOT_CONFIRMED', error: 'You must confirm the Project Driver' };
    try { await validateDriverForActivation(db, companyId, projectId, driverRoleId, driverUserId); }
    catch (e: any) { if (e instanceof DriverValidationError) return { ok: false, status: e.code.endsWith('WRONG_COMPANY') ? 403 : 422, code: e.code, error: e.message }; throw e; }
  }

  // Step 4: transaction boundary.
  let driverWasAssigned = false;
  try {
    // Simulate template expansion: create an activity (unassigned by default).
    raw.exec(`INSERT INTO project_tasks (id, company_id, project_id, task_name, owner_user_id) VALUES ('task-${projectId}','${companyId}','${projectId}','Generated Activity', NULL)`);

    if (needsDriverAssignment) {
      const r = await assignDriverForActivation(db, companyId, projectId, { roleId: driverRoleId!, userId: driverUserId!, performedBy: actorId, reason: ACTIVATION_DRIVER_REASON });
      driverWasAssigned = r.assigned;
    }

    if (failAfterDriver) throw new Error('Forced activation failure (post-driver)');

    raw.prepare(`UPDATE projects SET status='active', actual_start_date=date('now'), total_tasks=1, updated_by=?, updated_at=datetime('now') WHERE id=? AND company_id=?`).run(actorId, projectId, companyId);
  } catch (e: any) {
    // Rollback generated data.
    raw.prepare(`DELETE FROM project_tasks WHERE project_id=? AND company_id=?`).run(projectId, companyId);
    if (driverWasAssigned) {
      try { await unassignProjectDriver(db, companyId, projectId, actorId, 'Rolled back: Project Execution activation failed'); } catch {}
    }
    return { ok: false, status: 500, error: `Execution start failed: ${e.message}` };
  }

  // Step 6: notify the driver (only after success).
  const finalDriver = await getProjectDriver(db, companyId, projectId);
  if (finalDriver.is_assigned && finalDriver.user_id) {
    raw.prepare(`INSERT INTO notifications (id, company_id, user_id, project_id, type, title, message, link, is_read, created_at)
                 VALUES (?, ?, ?, ?, 'project_driver_assigned', ?, ?, ?, 0, datetime('now'))`)
      .run(`notif-${projectId}`, companyId, finalDriver.user_id, projectId, 'You are the Project Driver', 'Project execution has started.', `/workspace/projects/${projectId}/`);
  }
  return { ok: true, assigned: driverWasAssigned };
}

// ─────────────────────────────────────────────────────────────────────────────

describe('Phase 2 — activation service helpers', () => {
  let raw: DatabaseSync; let db: any; let pmRole: string;
  beforeEach(async () => {
    raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw);
    insProject(raw, PROJ_A, COMP_A, 'P-A-001');
    pmRole = await makeRoleAndAssign(db, COMP_A, 'Project Manager', USER_A2);
  });

  it('validateDriverForActivation validates without writing', async () => {
    const res = await validateDriverForActivation(db, COMP_A, PROJ_A, pmRole, USER_A2);
    expect(res.userName).toBe('Rahul Sharma');
    // No write happened.
    const d = await getProjectDriver(db, COMP_A, PROJ_A);
    expect(d.is_assigned).toBe(false);
    expect((await getProjectDriverHistory(db, COMP_A, PROJ_A)).length).toBe(0);
  });

  it('assignDriverForActivation writes driver + one history row with the activation reason', async () => {
    const { driver, assigned } = await assignDriverForActivation(db, COMP_A, PROJ_A, { roleId: pmRole, userId: USER_A2, performedBy: USER_A1 });
    expect(assigned).toBe(true);
    expect(driver.is_assigned).toBe(true);
    expect(driver.user_id).toBe(USER_A2);
    const hist = await getProjectDriverHistory(db, COMP_A, PROJ_A);
    expect(hist.length).toBe(1);
    expect(hist[0].action).toBe('assigned');
    expect(hist[0].reason).toBe(ACTIVATION_DRIVER_REASON);
    expect(hist[0].to_user_id).toBe(USER_A2);
    expect(hist[0].from_user_id).toBeNull();
  });

  it('assignDriverForActivation is a no-op preserving an existing driver (no dup history)', async () => {
    await assignDriverForActivation(db, COMP_A, PROJ_A, { roleId: pmRole, userId: USER_A2, performedBy: USER_A1 });
    const overrideRole = await makeRoleAndAssign(db, COMP_A, 'Lead', USER_A3);
    const { driver, assigned } = await assignDriverForActivation(db, COMP_A, PROJ_A, { roleId: overrideRole, userId: USER_A3, performedBy: USER_A1 });
    expect(assigned).toBe(false);
    expect(driver.user_id).toBe(USER_A2); // preserved
    expect((await getProjectDriverHistory(db, COMP_A, PROJ_A)).length).toBe(1); // no duplicate
  });
});

describe('Phase 2 — intended-driver prefill (suggestion)', () => {
  let raw: DatabaseSync; let db: any; let pmRole: string;
  beforeEach(async () => {
    raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw);
    insProject(raw, PROJ_A, COMP_A, 'P-A-001');
    pmRole = await makeRoleAndAssign(db, COMP_A, 'Project Manager', USER_A2);
  });

  it('RFQ with an intended driver yields it as the suggestion for prefill', async () => {
    insRfq(raw, 'rfq-1', COMP_A, PROJ_A, USER_A1, 'won');
    await assignRfqIntendedDriver(db, COMP_A, 'rfq-1', { roleId: pmRole, userId: USER_A2, performedBy: USER_A1 });
    const intended = await getRfqIntendedDriver(db, COMP_A, 'rfq-1');
    expect(intended.is_assigned).toBe(true);
    expect(intended.user_id).toBe(USER_A2);
    // Project driver still unset (suggestion is not authoritative).
    expect((await getProjectDriver(db, COMP_A, PROJ_A)).is_assigned).toBe(false);
  });

  it('RFQ with no intended driver yields no suggestion (no silent fallback)', async () => {
    insRfq(raw, 'rfq-1', COMP_A, PROJ_A, USER_A1, 'won');
    const intended = await getRfqIntendedDriver(db, COMP_A, 'rfq-1');
    expect(intended.is_assigned).toBe(false);
    expect(intended.role_id).toBeNull();
    expect(intended.user_id).toBeNull();
  });

  it('user can OVERRIDE the suggestion — the confirmed driver is authoritative', async () => {
    insRfq(raw, 'rfq-1', COMP_A, PROJ_A, USER_A1, 'won');
    await assignRfqIntendedDriver(db, COMP_A, 'rfq-1', { roleId: pmRole, userId: USER_A2, performedBy: USER_A1 });
    const overrideRole = await makeRoleAndAssign(db, COMP_A, 'Lead', USER_A3);
    // Activate with an OVERRIDE (A3), not the suggested A2.
    const r = await simulateActivation(db, raw, COMP_A, PROJ_A, USER_A1, { driverRoleId: overrideRole, driverUserId: USER_A3, confirmDriver: true });
    expect(r.ok).toBe(true);
    const d = await getProjectDriver(db, COMP_A, PROJ_A);
    expect(d.user_id).toBe(USER_A3); // override wins
    // The RFQ intended driver is unchanged (still A2).
    expect((await getRfqIntendedDriver(db, COMP_A, 'rfq-1')).user_id).toBe(USER_A2);
  });
});

describe('Phase 2 — driver requirement + validation', () => {
  let raw: DatabaseSync; let db: any; let pmRole: string;
  beforeEach(async () => {
    raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw);
    insProject(raw, PROJ_A, COMP_A, 'P-A-001');
    insRfq(raw, 'rfq-1', COMP_A, PROJ_A, USER_A1, 'won');
    pmRole = await makeRoleAndAssign(db, COMP_A, 'Project Manager', USER_A2);
  });

  it('activation without a driver fails (DRIVER_REQUIRED) and leaves project planning', async () => {
    const r = await simulateActivation(db, raw, COMP_A, PROJ_A, USER_A1, {});
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('DRIVER_REQUIRED');
    expect((raw.prepare(`SELECT status FROM projects WHERE id=?`).get(PROJ_A) as any).status).toBe('planning');
  });

  it('driver provided but not confirmed fails (DRIVER_NOT_CONFIRMED)', async () => {
    const r = await simulateActivation(db, raw, COMP_A, PROJ_A, USER_A1, { driverRoleId: pmRole, driverUserId: USER_A2, confirmDriver: false });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('DRIVER_NOT_CONFIRMED');
  });

  it('valid role+user confirmed allows activation', async () => {
    const r = await simulateActivation(db, raw, COMP_A, PROJ_A, USER_A1, { driverRoleId: pmRole, driverUserId: USER_A2, confirmDriver: true });
    expect(r.ok).toBe(true);
    expect((raw.prepare(`SELECT status FROM projects WHERE id=?`).get(PROJ_A) as any).status).toBe('active');
  });

  it('invalid role fails', async () => {
    const r = await simulateActivation(db, raw, COMP_A, PROJ_A, USER_A1, { driverRoleId: 'nope-role', driverUserId: USER_A2, confirmDriver: true });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('ROLE_NOT_FOUND');
  });

  it('user who does not hold the role fails (USER_ROLE_MISMATCH)', async () => {
    // USER_A3 does not hold pmRole.
    const r = await simulateActivation(db, raw, COMP_A, PROJ_A, USER_A1, { driverRoleId: pmRole, driverUserId: USER_A3, confirmDriver: true });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('USER_ROLE_MISMATCH');
  });
});

describe('Phase 2 — authoritative assignment + independence', () => {
  let raw: DatabaseSync; let db: any; let pmRole: string;
  beforeEach(async () => {
    raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw);
    insProject(raw, PROJ_A, COMP_A, 'P-A-001');
    pmRole = await makeRoleAndAssign(db, COMP_A, 'Project Manager', USER_A2);
  });

  it('after activation, projects.project_driver_* holds the confirmed driver', async () => {
    insRfq(raw, 'rfq-1', COMP_A, PROJ_A, USER_A1, 'won');
    await simulateActivation(db, raw, COMP_A, PROJ_A, USER_A1, { driverRoleId: pmRole, driverUserId: USER_A2, confirmDriver: true });
    const row = raw.prepare(`SELECT project_driver_role_id r, project_driver_user_id u FROM projects WHERE id=?`).get(PROJ_A) as any;
    expect(row.r).toBe(pmRole);
    expect(row.u).toBe(USER_A2);
  });

  it('RFQ Owner ≠ RFQ Intended Driver ≠ Project Driver can all differ', async () => {
    // Owner = A1. Intended = A2. Confirmed Project Driver (override) = A3.
    insRfq(raw, 'rfq-1', COMP_A, PROJ_A, USER_A1, 'won'); // owner A1
    await assignRfqIntendedDriver(db, COMP_A, 'rfq-1', { roleId: pmRole, userId: USER_A2, performedBy: USER_A1 });
    const leadRole = await makeRoleAndAssign(db, COMP_A, 'Lead', USER_A3);
    await simulateActivation(db, raw, COMP_A, PROJ_A, USER_A1, { driverRoleId: leadRole, driverUserId: USER_A3, confirmDriver: true });

    const owner = (raw.prepare(`SELECT user_id FROM rfqs WHERE id='rfq-1'`).get() as any).user_id;
    const intended = (await getRfqIntendedDriver(db, COMP_A, 'rfq-1')).user_id;
    const driver = (await getProjectDriver(db, COMP_A, PROJ_A)).user_id;
    expect(owner).toBe(USER_A1);
    expect(intended).toBe(USER_A2);
    expect(driver).toBe(USER_A3);
    expect(new Set([owner, intended, driver]).size).toBe(3);
  });
});

describe('Phase 2 — WON does not auto-activate', () => {
  it('marking an RFQ won changes nothing about project status / driver', async () => {
    const raw = new DatabaseSync(':memory:'); buildSchema(raw); const db = new D1Adapter(raw);
    insProject(raw, PROJ_A, COMP_A, 'P-A-001');
    insRfq(raw, 'rfq-1', COMP_A, PROJ_A, USER_A1, 'new');
    // Simulate WON transition (commercial only).
    raw.prepare(`UPDATE rfqs SET status='won', won_at=datetime('now') WHERE id='rfq-1'`).run();
    const proj = raw.prepare(`SELECT status, project_driver_role_id r, project_driver_user_id u, total_tasks FROM projects WHERE id=?`).get(PROJ_A) as any;
    expect(proj.status).toBe('planning');
    expect(proj.r).toBeNull();
    expect(proj.u).toBeNull();
    expect(proj.total_tasks).toBe(0);
    expect((raw.prepare(`SELECT COUNT(*) c FROM project_tasks WHERE project_id=?`).get(PROJ_A) as any).c).toBe(0);
    expect((await getProjectDriverHistory(db, COMP_A, PROJ_A)).length).toBe(0);
  });
});

describe('Phase 2 — full activation success', () => {
  it('WON + confirmed driver + valid inputs activates the project and notifies the driver', async () => {
    const raw = new DatabaseSync(':memory:'); buildSchema(raw); const db = new D1Adapter(raw);
    insProject(raw, PROJ_A, COMP_A, 'P-A-001');
    insRfq(raw, 'rfq-1', COMP_A, PROJ_A, USER_A1, 'won');
    const pmRole = await makeRoleAndAssign(db, COMP_A, 'Project Manager', USER_A2);

    const r = await simulateActivation(db, raw, COMP_A, PROJ_A, USER_A1, { driverRoleId: pmRole, driverUserId: USER_A2, confirmDriver: true });
    expect(r.ok).toBe(true);

    const proj = raw.prepare(`SELECT status, project_driver_user_id u FROM projects WHERE id=?`).get(PROJ_A) as any;
    expect(proj.status).toBe('active');
    expect(proj.u).toBe(USER_A2);
    // Driver notified (after success).
    const notif = raw.prepare(`SELECT user_id, type FROM notifications WHERE project_id=?`).get(PROJ_A) as any;
    expect(notif.user_id).toBe(USER_A2);
    expect(notif.type).toBe('project_driver_assigned');
  });
});

describe('Phase 2 — multiple RFQs per project', () => {
  it('differing intended drivers never create multiple project drivers; only the confirmed one is authoritative', async () => {
    const raw = new DatabaseSync(':memory:'); buildSchema(raw); const db = new D1Adapter(raw);
    insProject(raw, PROJ_A, COMP_A, 'P-A-001');
    const pmRole = await makeRoleAndAssign(db, COMP_A, 'Project Manager', USER_A2);
    const leadRole = await makeRoleAndAssign(db, COMP_A, 'Lead', USER_A3);
    // RFQ 001 → A2, RFQ 002 → A3, RFQ 003 → none. One is Won.
    insRfq(raw, 'rfq-1', COMP_A, PROJ_A, USER_A1, 'won');
    insRfq(raw, 'rfq-2', COMP_A, PROJ_A, USER_A1, 'lost');
    insRfq(raw, 'rfq-3', COMP_A, PROJ_A, USER_A1, 'new');
    await assignRfqIntendedDriver(db, COMP_A, 'rfq-1', { roleId: pmRole, userId: USER_A2, performedBy: USER_A1 });
    await assignRfqIntendedDriver(db, COMP_A, 'rfq-2', { roleId: leadRole, userId: USER_A3, performedBy: USER_A1 });

    await simulateActivation(db, raw, COMP_A, PROJ_A, USER_A1, { driverRoleId: pmRole, driverUserId: USER_A2, confirmDriver: true });

    // Exactly ONE authoritative project driver.
    const d = await getProjectDriver(db, COMP_A, PROJ_A);
    expect(d.user_id).toBe(USER_A2);
    // Only one 'assigned' history row for the project.
    const assignedRows = (await getProjectDriverHistory(db, COMP_A, PROJ_A)).filter(h => h.action === 'assigned');
    expect(assignedRows.length).toBe(1);
    // Both RFQ intents are preserved independently.
    expect((await getRfqIntendedDriver(db, COMP_A, 'rfq-1')).user_id).toBe(USER_A2);
    expect((await getRfqIntendedDriver(db, COMP_A, 'rfq-2')).user_id).toBe(USER_A3);
  });
});

describe('Phase 2 — driver does not own team or activities', () => {
  it('activation does not replace project_team_mappings and does not own generated activities', async () => {
    const raw = new DatabaseSync(':memory:'); buildSchema(raw); const db = new D1Adapter(raw);
    insProject(raw, PROJ_A, COMP_A, 'P-A-001');
    insRfq(raw, 'rfq-1', COMP_A, PROJ_A, USER_A1, 'won');
    const pmRole = await makeRoleAndAssign(db, COMP_A, 'Project Manager', USER_A2);
    // A pre-existing dept owner (A4) — must remain owner.
    raw.exec(`INSERT INTO project_team_mappings (id, company_id, project_id, department_id, primary_owner_id) VALUES ('ptm-1','${COMP_A}','${PROJ_A}','dept-1','${USER_A4}')`);

    await simulateActivation(db, raw, COMP_A, PROJ_A, USER_A1, { driverRoleId: pmRole, driverUserId: USER_A2, confirmDriver: true });

    // Team mapping unchanged: still owned by A4, driver A2 did not replace it.
    const ptm = raw.prepare(`SELECT primary_owner_id FROM project_team_mappings WHERE project_id=?`).get(PROJ_A) as any;
    expect(ptm.primary_owner_id).toBe(USER_A4);
    // Generated activity is NOT owned by the driver (stays unassigned here).
    const task = raw.prepare(`SELECT owner_user_id FROM project_tasks WHERE project_id=?`).get(PROJ_A) as any;
    expect(task.owner_user_id).not.toBe(USER_A2);
    expect(task.owner_user_id).toBeNull();
  });
});

describe('Phase 2 — history records the activation assignment', () => {
  it('records previous(NULL) → new driver, performed_by, timestamp, activation reason', async () => {
    const raw = new DatabaseSync(':memory:'); buildSchema(raw); const db = new D1Adapter(raw);
    insProject(raw, PROJ_A, COMP_A, 'P-A-001');
    insRfq(raw, 'rfq-1', COMP_A, PROJ_A, USER_A1, 'won');
    const pmRole = await makeRoleAndAssign(db, COMP_A, 'Project Manager', USER_A2);

    await simulateActivation(db, raw, COMP_A, PROJ_A, USER_A2 /* actor */, { driverRoleId: pmRole, driverUserId: USER_A2, confirmDriver: true });

    const hist = await getProjectDriverHistory(db, COMP_A, PROJ_A);
    expect(hist.length).toBe(1);
    const h = hist[0];
    expect(h.action).toBe('assigned');
    expect(h.from_role_id).toBeNull();
    expect(h.from_user_id).toBeNull();
    expect(h.to_user_id).toBe(USER_A2);
    expect(h.to_user_name).toBe('Rahul Sharma');
    expect(h.performed_by).toBe(USER_A2);
    expect(h.reason).toBe(ACTIVATION_DRIVER_REASON);
    expect(h.performed_at).toBeTruthy();
  });
});

describe('Phase 2 — atomicity / failure rollback', () => {
  it('a forced failure after driver assignment leaves NO committed driver and NO generated data; project stays planning', async () => {
    const raw = new DatabaseSync(':memory:'); buildSchema(raw); const db = new D1Adapter(raw);
    insProject(raw, PROJ_A, COMP_A, 'P-A-001');
    insRfq(raw, 'rfq-1', COMP_A, PROJ_A, USER_A1, 'won');
    const pmRole = await makeRoleAndAssign(db, COMP_A, 'Project Manager', USER_A2);

    const r = await simulateActivation(db, raw, COMP_A, PROJ_A, USER_A1, { driverRoleId: pmRole, driverUserId: USER_A2, confirmDriver: true, failAfterDriver: true });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.status).toBe(500);

    // Project remains planning.
    expect((raw.prepare(`SELECT status FROM projects WHERE id=?`).get(PROJ_A) as any).status).toBe('planning');
    // No authoritative driver committed (rolled back to NULL).
    const d = await getProjectDriver(db, COMP_A, PROJ_A);
    expect(d.is_assigned).toBe(false);
    expect(d.role_id).toBeNull();
    expect(d.user_id).toBeNull();
    // No generated activities left behind.
    expect((raw.prepare(`SELECT COUNT(*) c FROM project_tasks WHERE project_id=?`).get(PROJ_A) as any).c).toBe(0);
    // No success notification sent.
    expect((raw.prepare(`SELECT COUNT(*) c FROM notifications WHERE project_id=?`).get(PROJ_A) as any).c).toBe(0);
  });
});

describe('Phase 2 — already-active project preserves its driver', () => {
  it('reopening activation does not overwrite the driver or add duplicate history', async () => {
    const raw = new DatabaseSync(':memory:'); buildSchema(raw); const db = new D1Adapter(raw);
    insProject(raw, PROJ_A, COMP_A, 'P-A-001');
    insRfq(raw, 'rfq-1', COMP_A, PROJ_A, USER_A1, 'won');
    const pmRole = await makeRoleAndAssign(db, COMP_A, 'Project Manager', USER_A2);
    const leadRole = await makeRoleAndAssign(db, COMP_A, 'Lead', USER_A3);

    // First activation → driver A2, project active.
    await simulateActivation(db, raw, COMP_A, PROJ_A, USER_A1, { driverRoleId: pmRole, driverUserId: USER_A2, confirmDriver: true });
    expect((await getProjectDriver(db, COMP_A, PROJ_A)).user_id).toBe(USER_A2);
    const histBefore = (await getProjectDriverHistory(db, COMP_A, PROJ_A)).length;

    // Attempt to "reactivate" with a different driver — blocked because status is active.
    const r = await simulateActivation(db, raw, COMP_A, PROJ_A, USER_A1, { driverRoleId: leadRole, driverUserId: USER_A3, confirmDriver: true });
    expect(r.ok).toBe(false); // not planning anymore
    // Driver unchanged; no new history.
    expect((await getProjectDriver(db, COMP_A, PROJ_A)).user_id).toBe(USER_A2);
    expect((await getProjectDriverHistory(db, COMP_A, PROJ_A)).length).toBe(histBefore);
  });

  it('assignDriverForActivation on an already-driven planning project is a no-op (defense in depth)', async () => {
    const raw = new DatabaseSync(':memory:'); buildSchema(raw); const db = new D1Adapter(raw);
    insProject(raw, PROJ_A, COMP_A, 'P-A-001');
    const pmRole = await makeRoleAndAssign(db, COMP_A, 'Project Manager', USER_A2);
    const leadRole = await makeRoleAndAssign(db, COMP_A, 'Lead', USER_A3);
    await assignDriverForActivation(db, COMP_A, PROJ_A, { roleId: pmRole, userId: USER_A2, performedBy: USER_A1 });
    const { assigned } = await assignDriverForActivation(db, COMP_A, PROJ_A, { roleId: leadRole, userId: USER_A3, performedBy: USER_A1 });
    expect(assigned).toBe(false);
    expect((await getProjectDriver(db, COMP_A, PROJ_A)).user_id).toBe(USER_A2);
    expect((await getProjectDriverHistory(db, COMP_A, PROJ_A)).length).toBe(1);
  });
});

describe('Phase 2 — security / cross-tenant', () => {
  let raw: DatabaseSync; let db: any;
  beforeEach(() => {
    raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw);
    insProject(raw, PROJ_A, COMP_A, 'P-A-001');
    insProject(raw, PROJ_B, COMP_B, 'P-B-001');
    insRfq(raw, 'rfq-a', COMP_A, PROJ_A, USER_A1, 'won');
  });

  it('cannot assign a cross-company USER as driver during activation', async () => {
    // Role belongs to A and A2 holds it; but we try to confirm B1 (company B).
    const pmRole = await makeRoleAndAssign(db, COMP_A, 'Project Manager', USER_A2);
    const r = await simulateActivation(db, raw, COMP_A, PROJ_A, USER_A1, { driverRoleId: pmRole, driverUserId: USER_B1, confirmDriver: true });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('USER_WRONG_COMPANY');
    expect(r.ok === false && r.status).toBe(403);
    expect((await getProjectDriver(db, COMP_A, PROJ_A)).is_assigned).toBe(false);
  });

  it('cannot assign a cross-company ROLE as driver during activation', async () => {
    const roleB = await makeRoleAndAssign(db, COMP_B, 'PM B', USER_B1);
    const r = await simulateActivation(db, raw, COMP_A, PROJ_A, USER_A1, { driverRoleId: roleB, driverUserId: USER_A2, confirmDriver: true });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('ROLE_WRONG_COMPANY');
    expect(r.ok === false && r.status).toBe(403);
  });

  it('cannot activate another company\'s project via a cross-tenant company scope', async () => {
    const pmRole = await makeRoleAndAssign(db, COMP_A, 'Project Manager', USER_A2);
    // Company B actor tries to activate Company A's project.
    const r = await simulateActivation(db, raw, COMP_B, PROJ_A, USER_B1, { driverRoleId: pmRole, driverUserId: USER_A2, confirmDriver: true });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.status).toBe(404); // project not visible in company B scope
  });
});
