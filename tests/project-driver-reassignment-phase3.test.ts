/**
 * Project Driver — Phase 3 (Post-activation Reassignment) tests
 * =============================================================
 * Verifies the controlled, audited change of the authoritative Project Driver
 * of an ACTIVE project to another accountable person (roadmap §1–§26).
 *
 * The authoritative driver lives on the PROJECT (Phase 0, migration 127). Phase 3
 * reuses that persistence + the shared role/user validation + the single
 * project_driver_history table with its deterministic ordering — no second
 * driver system, no second history table (roadmap §3, §10, §11).
 *
 * Coverage:
 *   - Basic reassignment (A → B); project ends with B; exactly one 'reassigned'
 *     history row (previous/new/changed_by/changed_at/reason preserved).
 *   - Role change (role AND user change together).
 *   - Same driver → no-op: no history, no notification, clear result.
 *   - Mandatory reason: blank/whitespace rejected (REASON_REQUIRED).
 *   - Validation: invalid user/role, user/role mismatch, inactive user/role,
 *     cross-company user/role, invalid project, ineligible (planning) project,
 *     no existing driver.
 *   - History ordering across multiple reassignments (Rahul → Amit → Priya)
 *     stays deterministic (newest first).
 *   - Notifications: old + new driver notified AFTER success; failed reassignment
 *     sends none; a notification failure does not corrupt the committed change.
 *   - Project Team (project_team_mappings) unchanged.
 *   - Activity owners / assignments unchanged.
 *   - RFQ intended driver unchanged; RFQ owner unchanged.
 *   - Active project already has a driver before reassignment.
 *   - Authorization enforced SERVER-SIDE (unauthorized user rejected regardless
 *     of UI); the reassign path cannot be reached by a non owner/admin.
 *   - Multi-tenant: no cross-tenant project access or driver assignment.
 *
 * Drives the REAL service (reassignProjectDriver) and a faithful reproduction of
 * the API reassign_driver orchestration ORDER (authorize → validate+commit via
 * service → audit → notify old+new), against real migrations 121/127/128 via a
 * node:sqlite D1 adapter (same harness shape as the Phase 2 suite).
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import {
  getProjectDriver,
  getProjectDriverHistory,
  reassignProjectDriver,
  isProjectStatusReassignable,
  REASSIGNABLE_PROJECT_STATUSES,
  assignDriverForActivation,
  DriverValidationError,
} from '../src/lib/project-driver-service';
import {
  getRfqIntendedDriver,
  assignRfqIntendedDriver,
} from '../src/lib/rfq-intended-driver-service';
import { createCompanyRole, assignUserRole } from '../src/lib/role-model';
import { isOwnerOrAdmin } from '../src/lib/rbac';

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
// A1 = RFQ Owner (BD) + owner/admin actor.  A2 = original driver (PM).
// A3 = new driver (Engineer).  A4 = dept/team + activity owner (must stay owner).
// A5 = a third driver (Priya) for multi-event history.  A6 = inactive user.
const USER_A1 = 'user-a1', USER_A2 = 'user-a2', USER_A3 = 'user-a3',
      USER_A4 = 'user-a4', USER_A5 = 'user-a5', USER_A6 = 'user-a6';
const USER_B1 = 'user-b1';
const PROJ_A = 'proj-a', PROJ_PLANNING = 'proj-plan', PROJ_B = 'proj-b';

function insUser(raw: DatabaseSync, id: string, company: string, first: string, last: string, active = 1) {
  raw.exec(`INSERT INTO users (id, company_id, first_name, last_name, email, is_active)
            VALUES ('${id}','${company}','${first}','${last}','${id}@ex.com',${active})`);
}
function insProject(raw: DatabaseSync, id: string, company: string, number: string, status = 'active', customerId: string | null = null) {
  raw.exec(`INSERT INTO projects (id, company_id, project_number, project_name, status, customer_id, created_by, updated_by)
            VALUES ('${id}','${company}','${number}','${number} name','${status}',${customerId ? `'${customerId}'` : 'NULL'},'${USER_A1}','${USER_A1}')`);
}
function insRfq(raw: DatabaseSync, id: string, company: string, projectId: string, owner: string, status = 'won') {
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
  raw.exec(`CREATE TABLE customers (id TEXT PRIMARY KEY, company_id TEXT, company_name TEXT)`);
  raw.exec(`CREATE TABLE departments (id TEXT PRIMARY KEY, company_id TEXT, department_name TEXT, is_active INTEGER DEFAULT 1)`);

  raw.exec(`CREATE TABLE projects (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    project_number TEXT NOT NULL,
    project_name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'planning',
    source_template_id TEXT,
    calendar_id TEXT,
    customer_id TEXT,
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
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  // Regression tables Phase 3 must NOT touch.
  raw.exec(`CREATE TABLE project_team_mappings (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    department_id TEXT NOT NULL,
    primary_owner_id TEXT NOT NULL,
    backup_owner_id TEXT,
    UNIQUE(project_id, department_id)
  )`);
  raw.exec(`CREATE TABLE project_tasks (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    task_name TEXT, owner_user_id TEXT, assigned_department_id TEXT, status TEXT DEFAULT 'not_started'
  )`);
  raw.exec(`CREATE TABLE notifications (
    id TEXT PRIMARY KEY, company_id TEXT, user_id TEXT, project_id TEXT, rfq_id TEXT,
    type TEXT, title TEXT, message TEXT, link TEXT, is_read INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  )`);

  raw.exec(readFileSync(new URL('../migrations/121_company_roles_foundation.sql', import.meta.url), 'utf8'));
  raw.exec(readFileSync(new URL('../migrations/127_project_driver_foundation.sql', import.meta.url), 'utf8'));
  raw.exec(readFileSync(new URL('../migrations/128_rfq_intended_project_driver.sql', import.meta.url), 'utf8'));

  raw.exec(`INSERT INTO companies (id) VALUES ('${COMP_A}'), ('${COMP_B}')`);
  raw.exec(`INSERT INTO customers (id, company_id, company_name) VALUES ('cust-a','${COMP_A}','Acme Co')`);
  insUser(raw, USER_A1, COMP_A, 'Rajesh', 'Rao');
  insUser(raw, USER_A2, COMP_A, 'Rahul', 'Sharma');
  insUser(raw, USER_A3, COMP_A, 'Amit', 'Patil');
  insUser(raw, USER_A4, COMP_A, 'Sunita', 'Verma');
  insUser(raw, USER_A5, COMP_A, 'Priya', 'Nair');
  insUser(raw, USER_A6, COMP_A, 'Inactive', 'Person', 0);
  insUser(raw, USER_B1, COMP_B, 'Bob', 'Baker');
}

async function makeRoleAndAssign(db: any, company: string, roleName: string, userId: string): Promise<string> {
  const roleId = await createCompanyRole(db, company, { name: roleName, role_category: 'coordinator', compat_access_type: null });
  await assignUserRole(db, company, userId, roleId, true);
  return roleId;
}

/** Give an active project an initial authoritative driver (as activation would). */
async function seedActiveDriver(db: any, company: string, projectId: string, roleId: string, userId: string, actor = USER_A1) {
  await assignDriverForActivation(db, company, projectId, { roleId, userId, performedBy: actor });
}

/**
 * Faithful reproduction of the API reassign_driver orchestration ORDER
 * (src/pages/workspace/api/project-instances.ts):
 *   1. AUTHORIZE server-side: isOwnerOrAdmin(actorAccessType) — else 403.
 *   2. field presence + mandatory reason surface via the service.
 *   3. reassignProjectDriver: validate (eligibility, reason, tenant/role/user)
 *      then commit driver change + ONE history row atomically.
 *   4. same-driver → no-op result (no history, no notification).
 *   5. AFTER success: notify OLD + NEW driver (non-fatal).
 * `failNotifications` forces the notification step to throw to prove it does not
 * corrupt the committed reassignment.
 */
async function simulateReassign(
  db: any, raw: DatabaseSync, companyId: string, projectId: string, actorId: string,
  opts: {
    actorAccessType?: string;
    roleId?: string | null; userId?: string | null; reason?: string | null;
    failNotifications?: boolean;
    actorEmail?: string;
  } = {},
): Promise<{ ok: true; changed: boolean; noop?: boolean } | { ok: false; status: number; code?: string; error: string }> {
  const {
    actorAccessType = 'owner', roleId = null, userId = null, reason = null,
    failNotifications = false, actorEmail = `${actorId}@ex.com`,
  } = opts;

  // Step 1: server-side authorization (mirrors the endpoint's isOwnerOrAdmin gate).
  if (!isOwnerOrAdmin(actorAccessType as any)) {
    return { ok: false, status: 403, error: 'Forbidden. Admin access required.' };
  }

  // Field presence (mirrors the API guards).
  if (!roleId || !userId) return { ok: false, status: 400, code: 'DRIVER_REQUIRED', error: 'A new Project Driver role and person are required.' };
  if (!reason || !String(reason).trim()) return { ok: false, status: 400, code: 'REASON_REQUIRED', error: 'A reason is required to change the Project Driver.' };

  // Step 3: service (validate + commit).
  let result;
  try {
    result = await reassignProjectDriver(db, companyId, projectId, { roleId, userId, performedBy: actorId, reason: String(reason) });
  } catch (e: any) {
    if (e instanceof DriverValidationError) {
      const status = e.code.endsWith('WRONG_COMPANY') ? 403
        : (e.code === 'REASON_REQUIRED' || e.code === 'MISSING_FIELDS') ? 400
        : (e.code === 'PROJECT_NOT_FOUND') ? 404
        : 422;
      return { ok: false, status, code: e.code, error: e.message };
    }
    throw e;
  }

  // Step 4: same-driver no-op.
  if (!result.changed) return { ok: true, changed: false, noop: true };

  // Step 5: notify OLD + NEW (only after success; non-fatal).
  try {
    if (failNotifications) throw new Error('Forced notification failure');
    const projRow = raw.prepare(`SELECT project_number FROM projects WHERE id=? AND company_id=?`).get(projectId, companyId) as any;
    const label = projRow?.project_number || projectId;
    if (result.driver.user_id) {
      raw.prepare(`INSERT INTO notifications (id, company_id, user_id, project_id, type, title, message, link, is_read, created_at)
                   VALUES (?, ?, ?, ?, 'project_driver_reassigned', ?, ?, ?, 0, datetime('now'))`)
        .run(`notif-new-${projectId}-${result.driver.user_id}`, companyId, result.driver.user_id, projectId, 'You are now the Project Driver', `You are now the Project Driver for ${label}. Changed by ${actorEmail}.`, `/workspace/projects/${projectId}/`);
    }
    if (result.previous.user_id && result.previous.user_id !== result.driver.user_id) {
      raw.prepare(`INSERT INTO notifications (id, company_id, user_id, project_id, type, title, message, link, is_read, created_at)
                   VALUES (?, ?, ?, ?, 'project_driver_reassigned', ?, ?, ?, 0, datetime('now'))`)
        .run(`notif-old-${projectId}-${result.previous.user_id}`, companyId, result.previous.user_id, projectId, 'You are no longer the Project Driver', `You are no longer the Project Driver for ${label}. Changed by ${actorEmail}.`, `/workspace/projects/${projectId}/`);
    }
  } catch { /* non-fatal — must not roll back the committed reassignment */ }

  return { ok: true, changed: true };
}

// ─────────────────────────────────────────────────────────────────────────────

describe('Phase 3 — eligibility helper', () => {
  it('only active projects are reassignable', () => {
    expect(isProjectStatusReassignable('active')).toBe(true);
    expect(isProjectStatusReassignable('planning')).toBe(false);
    expect(isProjectStatusReassignable('completed')).toBe(false);
    expect(isProjectStatusReassignable('on_hold')).toBe(false);
    expect(REASSIGNABLE_PROJECT_STATUSES).toEqual(['active']);
  });
});

describe('Phase 3 — basic reassignment (A → B)', () => {
  let raw: DatabaseSync; let db: any; let pmRole: string; let engRole: string;
  beforeEach(async () => {
    raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw);
    insProject(raw, PROJ_A, COMP_A, 'P-A-001', 'active', 'cust-a');
    pmRole = await makeRoleAndAssign(db, COMP_A, 'Project Manager', USER_A2);
    engRole = await makeRoleAndAssign(db, COMP_A, 'Project Engineer', USER_A3);
    await seedActiveDriver(db, COMP_A, PROJ_A, pmRole, USER_A2);
  });

  it('changes the authoritative driver and records one reassigned history row', async () => {
    const r = await simulateReassign(db, raw, COMP_A, PROJ_A, USER_A1, { roleId: engRole, userId: USER_A3, reason: 'Project responsibility transferred' });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.changed).toBe(true);

    const d = await getProjectDriver(db, COMP_A, PROJ_A);
    expect(d.user_id).toBe(USER_A3);
    expect(d.role_id).toBe(engRole);

    const hist = await getProjectDriverHistory(db, COMP_A, PROJ_A);
    // one 'assigned' (seed) + one 'reassigned'.
    const reassigned = hist.filter(h => h.action === 'reassigned');
    expect(reassigned.length).toBe(1);
    const h = reassigned[0];
    expect(h.from_user_id).toBe(USER_A2);
    expect(h.from_user_name).toBe('Rahul Sharma');
    expect(h.to_user_id).toBe(USER_A3);
    expect(h.to_user_name).toBe('Amit Patil');
    expect(h.performed_by).toBe(USER_A1);   // changed_by
    expect(h.performed_at).toBeTruthy();     // changed_at
    expect(h.reason).toBe('Project responsibility transferred');
  });

  it('role AND user both change together', async () => {
    await simulateReassign(db, raw, COMP_A, PROJ_A, USER_A1, { roleId: engRole, userId: USER_A3, reason: 'Role change' });
    const d = await getProjectDriver(db, COMP_A, PROJ_A);
    expect(d.role_id).toBe(engRole);
    expect(d.role_name).toBe('Project Engineer');
    expect(d.user_id).toBe(USER_A3);
  });
});

describe('Phase 3 — same driver no-op', () => {
  it('reassigning to the current role+user writes no history and sends no notification', async () => {
    const raw = new DatabaseSync(':memory:'); buildSchema(raw); const db = new D1Adapter(raw);
    insProject(raw, PROJ_A, COMP_A, 'P-A-001', 'active');
    const pmRole = await makeRoleAndAssign(db, COMP_A, 'Project Manager', USER_A2);
    await seedActiveDriver(db, COMP_A, PROJ_A, pmRole, USER_A2);
    const histBefore = (await getProjectDriverHistory(db, COMP_A, PROJ_A)).length;

    const r = await simulateReassign(db, raw, COMP_A, PROJ_A, USER_A1, { roleId: pmRole, userId: USER_A2, reason: 'No real change' });
    expect(r.ok).toBe(true);
    if (r.ok) { expect(r.changed).toBe(false); expect(r.noop).toBe(true); }

    // No new history, no notifications.
    expect((await getProjectDriverHistory(db, COMP_A, PROJ_A)).length).toBe(histBefore);
    expect((raw.prepare(`SELECT COUNT(*) c FROM notifications WHERE project_id=?`).get(PROJ_A) as any).c).toBe(0);
    // Service-level result exposes SAME_DRIVER.
    const svc = await reassignProjectDriver(db, COMP_A, PROJ_A, { roleId: pmRole, userId: USER_A2, performedBy: USER_A1, reason: 'x' });
    expect(svc.changed).toBe(false);
    expect(svc.noopReason).toBe('SAME_DRIVER');
  });
});

describe('Phase 3 — mandatory reason', () => {
  let raw: DatabaseSync; let db: any; let pmRole: string; let engRole: string;
  beforeEach(async () => {
    raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw);
    insProject(raw, PROJ_A, COMP_A, 'P-A-001', 'active');
    pmRole = await makeRoleAndAssign(db, COMP_A, 'Project Manager', USER_A2);
    engRole = await makeRoleAndAssign(db, COMP_A, 'Project Engineer', USER_A3);
    await seedActiveDriver(db, COMP_A, PROJ_A, pmRole, USER_A2);
  });

  it('blank reason is rejected at the API guard (REASON_REQUIRED)', async () => {
    const r = await simulateReassign(db, raw, COMP_A, PROJ_A, USER_A1, { roleId: engRole, userId: USER_A3, reason: '' });
    expect(r.ok).toBe(false);
    if (!r.ok) { expect(r.code).toBe('REASON_REQUIRED'); expect(r.status).toBe(400); }
  });

  it('whitespace-only reason is rejected by the service (REASON_REQUIRED)', async () => {
    await expect(
      reassignProjectDriver(db, COMP_A, PROJ_A, { roleId: engRole, userId: USER_A3, performedBy: USER_A1, reason: '   ' }),
    ).rejects.toMatchObject({ code: 'REASON_REQUIRED' });
    // Driver unchanged.
    expect((await getProjectDriver(db, COMP_A, PROJ_A)).user_id).toBe(USER_A2);
  });
});

describe('Phase 3 — validation', () => {
  let raw: DatabaseSync; let db: any; let pmRole: string; let engRole: string;
  beforeEach(async () => {
    raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw);
    insProject(raw, PROJ_A, COMP_A, 'P-A-001', 'active');
    insProject(raw, PROJ_PLANNING, COMP_A, 'P-A-PLAN', 'planning');
    pmRole = await makeRoleAndAssign(db, COMP_A, 'Project Manager', USER_A2);
    engRole = await makeRoleAndAssign(db, COMP_A, 'Project Engineer', USER_A3);
    await seedActiveDriver(db, COMP_A, PROJ_A, pmRole, USER_A2);
  });

  it('invalid user → USER_NOT_FOUND', async () => {
    const r = await simulateReassign(db, raw, COMP_A, PROJ_A, USER_A1, { roleId: engRole, userId: 'nope', reason: 'x' });
    expect(r.ok).toBe(false); if (!r.ok) expect(r.code).toBe('USER_NOT_FOUND');
  });
  it('invalid role → ROLE_NOT_FOUND', async () => {
    const r = await simulateReassign(db, raw, COMP_A, PROJ_A, USER_A1, { roleId: 'nope', userId: USER_A3, reason: 'x' });
    expect(r.ok).toBe(false); if (!r.ok) expect(r.code).toBe('ROLE_NOT_FOUND');
  });
  it('user/role mismatch → USER_ROLE_MISMATCH', async () => {
    // USER_A5 does not hold engRole.
    const r = await simulateReassign(db, raw, COMP_A, PROJ_A, USER_A1, { roleId: engRole, userId: USER_A5, reason: 'x' });
    expect(r.ok).toBe(false); if (!r.ok) expect(r.code).toBe('USER_ROLE_MISMATCH');
  });
  it('inactive user → USER_INACTIVE', async () => {
    const inactiveRole = await createCompanyRole(db, COMP_A, { name: 'Temp', role_category: 'coordinator', compat_access_type: null });
    await assignUserRole(db, COMP_A, USER_A6, inactiveRole, true);
    const r = await simulateReassign(db, raw, COMP_A, PROJ_A, USER_A1, { roleId: inactiveRole, userId: USER_A6, reason: 'x' });
    expect(r.ok).toBe(false); if (!r.ok) expect(r.code).toBe('USER_INACTIVE');
  });
  it('inactive role → ROLE_INACTIVE', async () => {
    // Create a role, assign, then deactivate it.
    const roleId = await makeRoleAndAssign(db, COMP_A, 'Deactivated', USER_A3);
    raw.prepare(`UPDATE company_roles SET is_active=0 WHERE id=?`).run(roleId);
    const r = await simulateReassign(db, raw, COMP_A, PROJ_A, USER_A1, { roleId, userId: USER_A3, reason: 'x' });
    expect(r.ok).toBe(false); if (!r.ok) expect(r.code).toBe('ROLE_INACTIVE');
  });
  it('invalid project → PROJECT_NOT_FOUND (404)', async () => {
    const r = await simulateReassign(db, raw, COMP_A, 'ghost', USER_A1, { roleId: engRole, userId: USER_A3, reason: 'x' });
    expect(r.ok).toBe(false); if (!r.ok) { expect(r.code).toBe('PROJECT_NOT_FOUND'); expect(r.status).toBe(404); }
  });
  it('ineligible (planning) project → PROJECT_NOT_ELIGIBLE (422)', async () => {
    // Planning project even with a driver seeded would be rejected — but planning
    // projects have no driver; eligibility is checked before driver presence.
    const r = await simulateReassign(db, raw, COMP_A, PROJ_PLANNING, USER_A1, { roleId: engRole, userId: USER_A3, reason: 'x' });
    expect(r.ok).toBe(false); if (!r.ok) { expect(r.code).toBe('PROJECT_NOT_ELIGIBLE'); expect(r.status).toBe(422); }
  });
  it('active project with no driver → NO_EXISTING_DRIVER (422)', async () => {
    insProject(raw, 'proj-nodriver', COMP_A, 'P-A-ND', 'active');
    const r = await simulateReassign(db, raw, COMP_A, 'proj-nodriver', USER_A1, { roleId: engRole, userId: USER_A3, reason: 'x' });
    expect(r.ok).toBe(false); if (!r.ok) { expect(r.code).toBe('NO_EXISTING_DRIVER'); expect(r.status).toBe(422); }
  });
});

describe('Phase 3 — multi-event history ordering (Rahul → Amit → Priya)', () => {
  it('preserves the complete history in deterministic newest-first order', async () => {
    const raw = new DatabaseSync(':memory:'); buildSchema(raw); const db = new D1Adapter(raw);
    insProject(raw, PROJ_A, COMP_A, 'P-A-001', 'active');
    const pmRole = await makeRoleAndAssign(db, COMP_A, 'Project Manager', USER_A2);
    const engRole = await makeRoleAndAssign(db, COMP_A, 'Project Engineer', USER_A3);
    const leadRole = await makeRoleAndAssign(db, COMP_A, 'Program Lead', USER_A5);

    await seedActiveDriver(db, COMP_A, PROJ_A, pmRole, USER_A2); // assigned: Rahul
    await reassignProjectDriver(db, COMP_A, PROJ_A, { roleId: engRole, userId: USER_A3, performedBy: USER_A1, reason: 'Rahul → Amit' });
    await reassignProjectDriver(db, COMP_A, PROJ_A, { roleId: leadRole, userId: USER_A5, performedBy: USER_A1, reason: 'Amit → Priya' });

    const hist = await getProjectDriverHistory(db, COMP_A, PROJ_A);
    expect(hist.length).toBe(3);
    // Newest first: Priya (reassigned), Amit (reassigned), Rahul (assigned).
    expect(hist[0].to_user_id).toBe(USER_A5);
    expect(hist[0].from_user_id).toBe(USER_A3);
    expect(hist[0].action).toBe('reassigned');
    expect(hist[1].to_user_id).toBe(USER_A3);
    expect(hist[1].from_user_id).toBe(USER_A2);
    expect(hist[1].action).toBe('reassigned');
    expect(hist[2].to_user_id).toBe(USER_A2);
    expect(hist[2].from_user_id).toBeNull();
    expect(hist[2].action).toBe('assigned');
    // Final authoritative driver = Priya.
    expect((await getProjectDriver(db, COMP_A, PROJ_A)).user_id).toBe(USER_A5);
  });
});

describe('Phase 3 — notifications', () => {
  let raw: DatabaseSync; let db: any; let pmRole: string; let engRole: string;
  beforeEach(async () => {
    raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw);
    insProject(raw, PROJ_A, COMP_A, 'P-A-001', 'active', 'cust-a');
    pmRole = await makeRoleAndAssign(db, COMP_A, 'Project Manager', USER_A2);
    engRole = await makeRoleAndAssign(db, COMP_A, 'Project Engineer', USER_A3);
    await seedActiveDriver(db, COMP_A, PROJ_A, pmRole, USER_A2);
  });

  it('notifies BOTH the previous and new driver after success', async () => {
    const r = await simulateReassign(db, raw, COMP_A, PROJ_A, USER_A1, { roleId: engRole, userId: USER_A3, reason: 'Workload redistribution' });
    expect(r.ok).toBe(true);
    const notifs = raw.prepare(`SELECT user_id, type, title FROM notifications WHERE project_id=? ORDER BY user_id`).all(PROJ_A) as any[];
    expect(notifs.length).toBe(2);
    const byUser: Record<string, any> = {}; notifs.forEach(n => { byUser[n.user_id] = n; });
    expect(byUser[USER_A3].title).toMatch(/now the Project Driver/i);
    expect(byUser[USER_A2].title).toMatch(/no longer the Project Driver/i);
    notifs.forEach(n => expect(n.type).toBe('project_driver_reassigned'));
  });

  it('a notification failure does NOT roll back the committed reassignment', async () => {
    const r = await simulateReassign(db, raw, COMP_A, PROJ_A, USER_A1, { roleId: engRole, userId: USER_A3, reason: 'x', failNotifications: true });
    expect(r.ok).toBe(true);
    // Driver + history committed despite notification failure.
    expect((await getProjectDriver(db, COMP_A, PROJ_A)).user_id).toBe(USER_A3);
    expect((await getProjectDriverHistory(db, COMP_A, PROJ_A)).filter(h => h.action === 'reassigned').length).toBe(1);
    // No notifications were written.
    expect((raw.prepare(`SELECT COUNT(*) c FROM notifications WHERE project_id=?`).get(PROJ_A) as any).c).toBe(0);
  });

  it('a failed (validation) reassignment sends no notification and leaves driver unchanged', async () => {
    const r = await simulateReassign(db, raw, COMP_A, PROJ_A, USER_A1, { roleId: engRole, userId: 'nope', reason: 'x' });
    expect(r.ok).toBe(false);
    expect((raw.prepare(`SELECT COUNT(*) c FROM notifications WHERE project_id=?`).get(PROJ_A) as any).c).toBe(0);
    expect((await getProjectDriver(db, COMP_A, PROJ_A)).user_id).toBe(USER_A2);
  });
});

describe('Phase 3 — separation of concerns (team / activities / RFQ)', () => {
  let raw: DatabaseSync; let db: any; let pmRole: string; let engRole: string;
  beforeEach(async () => {
    raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw);
    insProject(raw, PROJ_A, COMP_A, 'P-A-001', 'active', 'cust-a');
    insRfq(raw, 'rfq-1', COMP_A, PROJ_A, USER_A1, 'won'); // owner A1
    pmRole = await makeRoleAndAssign(db, COMP_A, 'Project Manager', USER_A2);
    engRole = await makeRoleAndAssign(db, COMP_A, 'Project Engineer', USER_A3);
    await seedActiveDriver(db, COMP_A, PROJ_A, pmRole, USER_A2);
    // Team mapping owned by A4; activity owned by A4.
    raw.exec(`INSERT INTO project_team_mappings (id, company_id, project_id, department_id, primary_owner_id, backup_owner_id) VALUES ('ptm-1','${COMP_A}','${PROJ_A}','dept-1','${USER_A4}','${USER_A1}')`);
    raw.exec(`INSERT INTO project_tasks (id, company_id, project_id, task_name, owner_user_id, assigned_department_id) VALUES ('task-1','${COMP_A}','${PROJ_A}','Activity 1','${USER_A4}','dept-1')`);
    // RFQ intended driver = A5 (independent of the authoritative driver).
    const leadRole = await makeRoleAndAssign(db, COMP_A, 'Program Lead', USER_A5);
    await assignRfqIntendedDriver(db, COMP_A, 'rfq-1', { roleId: leadRole, userId: USER_A5, performedBy: USER_A1 });
  });

  it('project_team_mappings are unchanged by reassignment', async () => {
    await simulateReassign(db, raw, COMP_A, PROJ_A, USER_A1, { roleId: engRole, userId: USER_A3, reason: 'x' });
    const ptm = raw.prepare(`SELECT primary_owner_id, backup_owner_id, department_id FROM project_team_mappings WHERE project_id=?`).get(PROJ_A) as any;
    expect(ptm.primary_owner_id).toBe(USER_A4);
    expect(ptm.backup_owner_id).toBe(USER_A1);
    expect(ptm.department_id).toBe('dept-1');
    // The new driver A3 was NOT added to the team.
    expect((raw.prepare(`SELECT COUNT(*) c FROM project_team_mappings WHERE primary_owner_id=? OR backup_owner_id=?`).get(USER_A3, USER_A3) as any).c).toBe(0);
  });

  it('activity owners / departments are unchanged by reassignment', async () => {
    await simulateReassign(db, raw, COMP_A, PROJ_A, USER_A1, { roleId: engRole, userId: USER_A3, reason: 'x' });
    const task = raw.prepare(`SELECT owner_user_id, assigned_department_id FROM project_tasks WHERE id='task-1'`).get() as any;
    expect(task.owner_user_id).toBe(USER_A4);
    expect(task.assigned_department_id).toBe('dept-1');
  });

  it('RFQ intended driver and RFQ owner are unchanged by reassignment', async () => {
    await simulateReassign(db, raw, COMP_A, PROJ_A, USER_A1, { roleId: engRole, userId: USER_A3, reason: 'x' });
    const intended = await getRfqIntendedDriver(db, COMP_A, 'rfq-1');
    expect(intended.user_id).toBe(USER_A5); // unchanged
    const owner = (raw.prepare(`SELECT user_id FROM rfqs WHERE id='rfq-1'`).get() as any).user_id;
    expect(owner).toBe(USER_A1); // unchanged
    // And the authoritative driver did change to A3.
    expect((await getProjectDriver(db, COMP_A, PROJ_A)).user_id).toBe(USER_A3);
  });

  it('active project already has a driver before reassignment', async () => {
    const before = await getProjectDriver(db, COMP_A, PROJ_A);
    expect(before.is_assigned).toBe(true);
    expect(before.user_id).toBe(USER_A2);
  });
});

describe('Phase 3 — authorization (server-side)', () => {
  let raw: DatabaseSync; let db: any; let pmRole: string; let engRole: string;
  beforeEach(async () => {
    raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw);
    insProject(raw, PROJ_A, COMP_A, 'P-A-001', 'active');
    pmRole = await makeRoleAndAssign(db, COMP_A, 'Project Manager', USER_A2);
    engRole = await makeRoleAndAssign(db, COMP_A, 'Project Engineer', USER_A3);
    await seedActiveDriver(db, COMP_A, PROJ_A, pmRole, USER_A2);
  });

  it('owner/admin can reassign', async () => {
    const rOwner = await simulateReassign(db, raw, COMP_A, PROJ_A, USER_A1, { actorAccessType: 'owner', roleId: engRole, userId: USER_A3, reason: 'ok' });
    expect(rOwner.ok).toBe(true);
  });

  it('admin can reassign', async () => {
    const rAdmin = await simulateReassign(db, raw, COMP_A, PROJ_A, USER_A1, { actorAccessType: 'admin', roleId: engRole, userId: USER_A3, reason: 'ok' });
    expect(rAdmin.ok).toBe(true);
  });

  it('a non owner/admin user is rejected server-side (403) and the driver is unchanged', async () => {
    const r = await simulateReassign(db, raw, COMP_A, PROJ_A, USER_A4, { actorAccessType: 'member', roleId: engRole, userId: USER_A3, reason: 'blocked' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.status).toBe(403);
    // Driver unchanged; no history added.
    expect((await getProjectDriver(db, COMP_A, PROJ_A)).user_id).toBe(USER_A2);
    expect((await getProjectDriverHistory(db, COMP_A, PROJ_A)).filter(h => h.action === 'reassigned').length).toBe(0);
  });
});

describe('Phase 3 — multi-tenant security', () => {
  let raw: DatabaseSync; let db: any; let pmRoleA: string; let engRoleA: string;
  beforeEach(async () => {
    raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw);
    insProject(raw, PROJ_A, COMP_A, 'P-A-001', 'active');
    insProject(raw, PROJ_B, COMP_B, 'P-B-001', 'active');
    pmRoleA = await makeRoleAndAssign(db, COMP_A, 'Project Manager', USER_A2);
    engRoleA = await makeRoleAndAssign(db, COMP_A, 'Project Engineer', USER_A3);
    await seedActiveDriver(db, COMP_A, PROJ_A, pmRoleA, USER_A2);
  });

  it('cannot reassign a driver on another company\'s project (PROJECT_NOT_FOUND in own scope)', async () => {
    // Company B actor tries to reassign Company A's project via company B scope.
    const r = await simulateReassign(db, raw, COMP_B, PROJ_A, USER_B1, { roleId: engRoleA, userId: USER_A3, reason: 'x' });
    expect(r.ok).toBe(false);
    if (!r.ok) { expect(r.code).toBe('PROJECT_NOT_FOUND'); expect(r.status).toBe(404); }
    // Driver in company A unchanged.
    expect((await getProjectDriver(db, COMP_A, PROJ_A)).user_id).toBe(USER_A2);
  });

  it('cannot assign a cross-company USER as the new driver', async () => {
    const r = await simulateReassign(db, raw, COMP_A, PROJ_A, USER_A1, { roleId: pmRoleA, userId: USER_B1, reason: 'x' });
    expect(r.ok).toBe(false);
    if (!r.ok) { expect(r.code).toBe('USER_WRONG_COMPANY'); expect(r.status).toBe(403); }
    expect((await getProjectDriver(db, COMP_A, PROJ_A)).user_id).toBe(USER_A2);
  });

  it('cannot assign a cross-company ROLE as the new driver', async () => {
    const roleB = await makeRoleAndAssign(db, COMP_B, 'PM B', USER_B1);
    const r = await simulateReassign(db, raw, COMP_A, PROJ_A, USER_A1, { roleId: roleB, userId: USER_A3, reason: 'x' });
    expect(r.ok).toBe(false);
    if (!r.ok) { expect(r.code).toBe('ROLE_WRONG_COMPANY'); expect(r.status).toBe(403); }
  });
});
