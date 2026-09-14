/**
 * Project Driver Foundation — Phase 0 tests
 * =========================================
 * Verifies the authoritative Project Driver (role + user) foundation:
 *   - migration 127 applies: projects gains nullable driver columns + the
 *     project_driver_history audit table is created
 *   - assignment / retrieval / NULL (unassigned) state
 *   - validation: invalid user, invalid role, cross-company user, cross-company
 *     role, invalid project/company combination, user/role relationship
 *   - reassignment: Driver A -> Driver B, history preserves BOTH states
 *   - multiple RFQs under one project do NOT create separate authoritative
 *     drivers (Project is the single source of truth)
 *   - existing projects with NULL driver keep working exactly as before
 *   - regression: project_team_mappings + activity ownership (project_tasks)
 *     are untouched by driver operations
 *   - security: one company cannot assign another company's user/role
 *
 * Uses a real node:sqlite DB (D1 adapter) so migrations 121 + 127 SQL execute
 * for real (mirrors tests/role-model.test.ts harness).
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import {
  getProjectDriver,
  assignProjectDriver,
  changeProjectDriver,
  unassignProjectDriver,
  getProjectDriverHistory,
  validateDriverAssignment,
  DriverValidationError,
} from '../src/lib/project-driver-service';
import { createCompanyRole, assignUserRole } from '../src/lib/role-model';

// ── D1 adapter over node:sqlite (same shape as role-model.test.ts) ──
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
const USER_A1 = 'user-a1', USER_A2 = 'user-a2', USER_B1 = 'user-b1';
const PROJ_A = 'proj-a', PROJ_A_LEGACY = 'proj-a-legacy', PROJ_B = 'proj-b';

function insUser(raw: DatabaseSync, id: string, company: string, first: string, last: string, active = 1) {
  raw.exec(`INSERT INTO users (id, company_id, first_name, last_name, email, is_active)
            VALUES ('${id}','${company}','${first}','${last}','${id}@ex.com',${active})`);
}
function insProject(raw: DatabaseSync, id: string, company: string, number: string) {
  raw.exec(`INSERT INTO projects (id, company_id, project_number, project_name, created_by, updated_by)
            VALUES ('${id}','${company}','${number}','${number} name','${USER_A1}','${USER_A1}')`);
}
function insRfq(raw: DatabaseSync, id: string, company: string, projectId: string) {
  raw.exec(`INSERT INTO rfqs (id, company_id, project_id) VALUES ('${id}','${company}','${projectId}')`);
}

function buildSchema(raw: DatabaseSync) {
  raw.exec('PRAGMA foreign_keys = ON;');
  raw.exec(`CREATE TABLE companies (id TEXT PRIMARY KEY)`);
  raw.exec(`CREATE TABLE users (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL, department_id TEXT,
    first_name TEXT NOT NULL, last_name TEXT NOT NULL, email TEXT, is_active INTEGER NOT NULL DEFAULT 1
  )`);
  raw.exec(`CREATE TABLE departments (id TEXT PRIMARY KEY, company_id TEXT, department_name TEXT, is_active INTEGER DEFAULT 1)`);

  // Minimal projects table (production-shaped columns the service touches).
  raw.exec(`CREATE TABLE projects (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    project_number TEXT NOT NULL,
    project_name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'planning',
    created_by TEXT NOT NULL,
    updated_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(company_id, project_number)
  )`);

  // RFQs (many per project) — only the columns the tests need.
  raw.exec(`CREATE TABLE rfqs (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL,
    project_id TEXT REFERENCES projects(id) ON DELETE SET NULL
  )`);

  // Untouched-by-driver regression tables.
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
    task_code TEXT NOT NULL, task_name TEXT NOT NULL,
    assigned_department_id TEXT, assignment_status TEXT
  )`);

  // Apply migration 121 (company_roles + user_roles) then 127 (driver) verbatim.
  const mig121 = readFileSync(new URL('../migrations/121_company_roles_foundation.sql', import.meta.url), 'utf8');
  raw.exec(mig121);
  const mig127 = readFileSync(new URL('../migrations/127_project_driver_foundation.sql', import.meta.url), 'utf8');
  raw.exec(mig127);

  // Seed base data.
  raw.exec(`INSERT INTO companies (id) VALUES ('${COMP_A}'), ('${COMP_B}')`);
  insUser(raw, USER_A1, COMP_A, 'Alice', 'Anders');
  insUser(raw, USER_A2, COMP_A, 'Aaron', 'Ames');
  insUser(raw, USER_B1, COMP_B, 'Bob', 'Baker');
  insProject(raw, PROJ_A, COMP_A, 'P-A-001');
  insProject(raw, PROJ_A_LEGACY, COMP_A, 'P-A-LEGACY'); // simulates a pre-existing project
  insProject(raw, PROJ_B, COMP_B, 'P-B-001');
}

/** Create a driver role for a company and assign it to a user (helper). */
async function makeDriverRoleAndAssign(
  db: any, company: string, roleName: string, userId: string,
): Promise<string> {
  const roleId = await createCompanyRole(db, company, {
    name: roleName, role_category: 'coordinator', compat_access_type: null,
  });
  await assignUserRole(db, company, userId, roleId, true);
  return roleId;
}

// ─── 1. Migration / schema ──────────────────────────────────────────────────
describe('project-driver — migration 127 schema', () => {
  it('adds nullable driver columns to projects', () => {
    const raw = new DatabaseSync(':memory:'); buildSchema(raw);
    const cols = (raw.prepare(`PRAGMA table_info(projects)`).all() as any[]).map(c => c.name);
    expect(cols).toContain('project_driver_role_id');
    expect(cols).toContain('project_driver_user_id');
    // Existing project row has NULL driver (backfill semantics).
    const row = raw.prepare(`SELECT project_driver_role_id r, project_driver_user_id u FROM projects WHERE id='${PROJ_A}'`).get() as any;
    expect(row.r).toBeNull();
    expect(row.u).toBeNull();
    raw.close();
  });

  it('creates project_driver_history table with the action CHECK', () => {
    const raw = new DatabaseSync(':memory:'); buildSchema(raw);
    const t = raw.prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name='project_driver_history'`).get() as any;
    expect(t?.name).toBe('project_driver_history');
    // invalid action rejected
    expect(() => raw.exec(
      `INSERT INTO project_driver_history (id, company_id, project_id, action, performed_by)
       VALUES ('h1','${COMP_A}','${PROJ_A}','not_valid','${USER_A1}')`,
    )).toThrow();
    raw.close();
  });

  it('project_driver_history cascades when the project is deleted', () => {
    const raw = new DatabaseSync(':memory:'); buildSchema(raw);
    raw.exec(`INSERT INTO project_driver_history (id, company_id, project_id, action, performed_by)
              VALUES ('h1','${COMP_A}','${PROJ_A}','assigned','${USER_A1}')`);
    raw.exec(`DELETE FROM projects WHERE id='${PROJ_A}'`);
    const c = raw.prepare(`SELECT COUNT(*) c FROM project_driver_history`).get() as any;
    expect(c.c).toBe(0);
    raw.close();
  });
});

// ─── 2. Assignment / retrieval / NULL state ──────────────────────────────────
describe('project-driver — assignment & retrieval', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw); });

  it('unassigned project reports is_assigned=false with null role/user', async () => {
    const d = await getProjectDriver(db, COMP_A, PROJ_A);
    expect(d.is_assigned).toBe(false);
    expect(d.role_id).toBeNull();
    expect(d.user_id).toBeNull();
    expect(d.role_name).toBeNull();
    expect(d.user_name).toBeNull();
  });

  it('assigns role + user and retrieves the resolved driver', async () => {
    const roleId = await makeDriverRoleAndAssign(db, COMP_A, 'Project Driver', USER_A1);
    const after = await assignProjectDriver(db, COMP_A, PROJ_A, {
      roleId, userId: USER_A1, performedBy: USER_A1, reason: 'initial assignment',
    });
    expect(after.is_assigned).toBe(true);
    expect(after.role_id).toBe(roleId);
    expect(after.user_id).toBe(USER_A1);
    expect(after.role_name).toBe('Project Driver');
    expect(after.user_name).toBe('Alice Anders');

    // Persisted + retrievable via a fresh read.
    const read = await getProjectDriver(db, COMP_A, PROJ_A);
    expect(read.user_id).toBe(USER_A1);
    expect(read.role_id).toBe(roleId);
  });

  it('records an "assigned" history entry with correct who/what/when', async () => {
    const roleId = await makeDriverRoleAndAssign(db, COMP_A, 'Project Driver', USER_A1);
    await assignProjectDriver(db, COMP_A, PROJ_A, { roleId, userId: USER_A1, performedBy: USER_A2, reason: 'kickoff' });
    const hist = await getProjectDriverHistory(db, COMP_A, PROJ_A);
    expect(hist.length).toBe(1);
    expect(hist[0].action).toBe('assigned');
    expect(hist[0].from_user_id).toBeNull();     // previous = none
    expect(hist[0].to_user_id).toBe(USER_A1);    // new = Alice
    expect(hist[0].to_role_id).toBe(roleId);
    expect(hist[0].to_user_name).toBe('Alice Anders');
    expect(hist[0].performed_by).toBe(USER_A2);  // WHO
    expect(hist[0].reason).toBe('kickoff');       // WHY
    expect(hist[0].performed_at).toBeTruthy();    // WHEN
  });

  it('unassign clears the driver and audits the transition', async () => {
    const roleId = await makeDriverRoleAndAssign(db, COMP_A, 'Project Driver', USER_A1);
    await assignProjectDriver(db, COMP_A, PROJ_A, { roleId, userId: USER_A1, performedBy: USER_A1 });
    const after = await unassignProjectDriver(db, COMP_A, PROJ_A, USER_A1, 'driver left');
    expect(after.is_assigned).toBe(false);
    expect(after.user_id).toBeNull();
    const hist = await getProjectDriverHistory(db, COMP_A, PROJ_A);
    const unassign = hist.find(h => h.action === 'unassigned');
    expect(unassign).toBeTruthy();
    expect(unassign!.from_user_id).toBe(USER_A1);
    expect(unassign!.to_user_id).toBeNull();
  });

  it('unassign on an already-unassigned project is a no-op (no history noise)', async () => {
    const after = await unassignProjectDriver(db, COMP_A, PROJ_A, USER_A1);
    expect(after.is_assigned).toBe(false);
    const hist = await getProjectDriverHistory(db, COMP_A, PROJ_A);
    expect(hist.length).toBe(0);
  });
});

// ─── 3. Validation ───────────────────────────────────────────────────────────
describe('project-driver — validation', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw); });

  it('rejects an invalid (non-existent) user', async () => {
    const roleId = await makeDriverRoleAndAssign(db, COMP_A, 'PD', USER_A1);
    await expect(
      assignProjectDriver(db, COMP_A, PROJ_A, { roleId, userId: 'ghost', performedBy: USER_A1 }),
    ).rejects.toMatchObject({ code: 'USER_NOT_FOUND' });
  });

  it('rejects an invalid (non-existent) role', async () => {
    await expect(
      assignProjectDriver(db, COMP_A, PROJ_A, { roleId: 'ghost-role', userId: USER_A1, performedBy: USER_A1 }),
    ).rejects.toMatchObject({ code: 'ROLE_NOT_FOUND' });
  });

  it('rejects an invalid project/company combination', async () => {
    const roleId = await makeDriverRoleAndAssign(db, COMP_A, 'PD', USER_A1);
    // PROJ_B belongs to COMP_B; asking under COMP_A must fail.
    await expect(
      assignProjectDriver(db, COMP_A, PROJ_B, { roleId, userId: USER_A1, performedBy: USER_A1 }),
    ).rejects.toMatchObject({ code: 'PROJECT_NOT_FOUND' });
  });

  it('rejects a user that does not hold the role (invalid user/role relationship)', async () => {
    // Role exists + assigned to USER_A1; try to make USER_A2 the driver with it.
    const roleId = await makeDriverRoleAndAssign(db, COMP_A, 'PD', USER_A1);
    await expect(
      assignProjectDriver(db, COMP_A, PROJ_A, { roleId, userId: USER_A2, performedBy: USER_A1 }),
    ).rejects.toMatchObject({ code: 'USER_ROLE_MISMATCH' });
  });

  it('rejects an inactive user / inactive role', async () => {
    const roleId = await makeDriverRoleAndAssign(db, COMP_A, 'PD', USER_A1);
    // deactivate user
    raw.exec(`UPDATE users SET is_active=0 WHERE id='${USER_A1}'`);
    await expect(
      assignProjectDriver(db, COMP_A, PROJ_A, { roleId, userId: USER_A1, performedBy: USER_A1 }),
    ).rejects.toMatchObject({ code: 'USER_INACTIVE' });
    raw.exec(`UPDATE users SET is_active=1 WHERE id='${USER_A1}'`);
    // deactivate role
    raw.exec(`UPDATE company_roles SET is_active=0 WHERE id='${roleId}'`);
    await expect(
      assignProjectDriver(db, COMP_A, PROJ_A, { roleId, userId: USER_A1, performedBy: USER_A1 }),
    ).rejects.toMatchObject({ code: 'ROLE_INACTIVE' });
  });

  it('validateDriverAssignment returns resolved names on success', async () => {
    const roleId = await makeDriverRoleAndAssign(db, COMP_A, 'PD', USER_A1);
    const res = await validateDriverAssignment(db, COMP_A, PROJ_A, roleId, USER_A1);
    expect(res).toEqual({ roleName: 'PD', userName: 'Alice Anders' });
  });

  it('DriverValidationError is thrown for missing fields', async () => {
    await expect(
      validateDriverAssignment(db, COMP_A, PROJ_A, '', USER_A1),
    ).rejects.toBeInstanceOf(DriverValidationError);
  });
});

// ─── 4. Reassignment history ──────────────────────────────────────────────────
describe('project-driver — reassignment (Driver A -> Driver B)', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw); });

  it('preserves BOTH states across a reassignment', async () => {
    const roleId = await makeDriverRoleAndAssign(db, COMP_A, 'PD', USER_A1);
    // Same role also held by USER_A2 so USER_A2 can be a valid driver.
    await assignUserRole(db, COMP_A, USER_A2, roleId, false);

    // Driver A = USER_A1
    await assignProjectDriver(db, COMP_A, PROJ_A, { roleId, userId: USER_A1, performedBy: USER_A1, reason: 'first' });
    // Reassign to Driver B = USER_A2
    const after = await changeProjectDriver(db, COMP_A, PROJ_A, { roleId, userId: USER_A2, performedBy: USER_A1, reason: 'handover' });
    expect(after.user_id).toBe(USER_A2);
    expect(after.user_name).toBe('Aaron Ames');

    const hist = await getProjectDriverHistory(db, COMP_A, PROJ_A);
    expect(hist.length).toBe(2);
    // Newest first: reassigned then assigned.
    const reassigned = hist[0];
    const assigned = hist[1];
    expect(reassigned.action).toBe('reassigned');
    expect(reassigned.from_user_id).toBe(USER_A1);  // previous driver preserved
    expect(reassigned.to_user_id).toBe(USER_A2);    // new driver
    expect(reassigned.from_user_name).toBe('Alice Anders');
    expect(reassigned.to_user_name).toBe('Aaron Ames');
    expect(reassigned.reason).toBe('handover');
    expect(assigned.action).toBe('assigned');
    expect(assigned.to_user_id).toBe(USER_A1);
  });

  it('supports the full lifecycle Not Assigned -> Assigned -> Reassigned -> Unassigned', async () => {
    const roleId = await makeDriverRoleAndAssign(db, COMP_A, 'PD', USER_A1);
    await assignUserRole(db, COMP_A, USER_A2, roleId, false);
    await assignProjectDriver(db, COMP_A, PROJ_A, { roleId, userId: USER_A1, performedBy: USER_A1 });
    await changeProjectDriver(db, COMP_A, PROJ_A, { roleId, userId: USER_A2, performedBy: USER_A1 });
    await unassignProjectDriver(db, COMP_A, PROJ_A, USER_A1, 'closed');
    const actions = (await getProjectDriverHistory(db, COMP_A, PROJ_A)).map(h => h.action);
    // newest first
    expect(actions).toEqual(['unassigned', 'reassigned', 'assigned']);
  });
});

// ─── 5. Multiple RFQs under one Project ──────────────────────────────────────
describe('project-driver — multiple RFQs share one authoritative driver', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw); });

  it('three RFQs under one project resolve to the SAME single project driver', async () => {
    insRfq(raw, 'rfq-1', COMP_A, PROJ_A);
    insRfq(raw, 'rfq-2', COMP_A, PROJ_A);
    insRfq(raw, 'rfq-3', COMP_A, PROJ_A);
    const roleId = await makeDriverRoleAndAssign(db, COMP_A, 'PD', USER_A1);
    await assignProjectDriver(db, COMP_A, PROJ_A, { roleId, userId: USER_A1, performedBy: USER_A1 });

    // The driver is a property of the project, not the RFQ. All RFQs point at
    // the same project and therefore the same driver. There is exactly ONE
    // authoritative driver row (on the project), no per-RFQ driver state.
    const rfqs = raw.prepare(`SELECT id, project_id FROM rfqs WHERE company_id='${COMP_A}'`).all() as any[];
    expect(rfqs.length).toBe(3);
    for (const r of rfqs) expect(r.project_id).toBe(PROJ_A);

    const driver = await getProjectDriver(db, COMP_A, PROJ_A);
    expect(driver.is_assigned).toBe(true);
    expect(driver.user_id).toBe(USER_A1);

    // There is no rfqs.driver column — the RFQ is not authoritative.
    const rfqCols = (raw.prepare(`PRAGMA table_info(rfqs)`).all() as any[]).map(c => c.name);
    expect(rfqCols).not.toContain('project_driver_user_id');
    expect(rfqCols).not.toContain('driver_user_id');
  });
});

// ─── 6. Existing (NULL-driver) projects keep working ──────────────────────────
describe('project-driver — existing NULL-driver projects unaffected', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw); });

  it('a legacy project remains fully readable/updatable with a NULL driver', async () => {
    // Assign a driver only to PROJ_A; the legacy project stays untouched.
    const roleId = await makeDriverRoleAndAssign(db, COMP_A, 'PD', USER_A1);
    await assignProjectDriver(db, COMP_A, PROJ_A, { roleId, userId: USER_A1, performedBy: USER_A1 });

    const legacy = await getProjectDriver(db, COMP_A, PROJ_A_LEGACY);
    expect(legacy.is_assigned).toBe(false);
    expect(legacy.role_id).toBeNull();
    expect(legacy.user_id).toBeNull();

    // The legacy project row is otherwise intact and updatable.
    raw.exec(`UPDATE projects SET status='active' WHERE id='${PROJ_A_LEGACY}'`);
    const row = raw.prepare(`SELECT status FROM projects WHERE id='${PROJ_A_LEGACY}'`).get() as any;
    expect(row.status).toBe('active');
  });
});

// ─── 7. Regression: team mappings + activity ownership untouched ──────────────
describe('project-driver — regression (team + activity ownership untouched)', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw); });

  it('driver assignment does not create/alter project_team_mappings or project_tasks', async () => {
    // Seed existing dept ownership + an activity owner for PROJ_A.
    raw.exec(`INSERT INTO departments (id, company_id, department_name) VALUES ('dept-a','${COMP_A}','Tooling')`);
    raw.exec(`INSERT INTO project_team_mappings (id, company_id, project_id, department_id, primary_owner_id)
              VALUES ('ptm-1','${COMP_A}','${PROJ_A}','dept-a','${USER_A2}')`);
    raw.exec(`INSERT INTO project_tasks (id, company_id, project_id, task_code, task_name, assigned_department_id, assignment_status)
              VALUES ('t-1','${COMP_A}','${PROJ_A}','T1','Task 1','dept-a','assigned')`);

    const roleId = await makeDriverRoleAndAssign(db, COMP_A, 'PD', USER_A1);
    await assignProjectDriver(db, COMP_A, PROJ_A, { roleId, userId: USER_A1, performedBy: USER_A1 });
    await changeProjectDriver(db, COMP_A, PROJ_A, { roleId, userId: USER_A1, performedBy: USER_A1 });

    // Team mapping unchanged: owner is still USER_A2 (NOT the driver USER_A1).
    const ptm = raw.prepare(`SELECT primary_owner_id FROM project_team_mappings WHERE id='ptm-1'`).get() as any;
    expect(ptm.primary_owner_id).toBe(USER_A2);
    const ptmCount = raw.prepare(`SELECT COUNT(*) c FROM project_team_mappings`).get() as any;
    expect(ptmCount.c).toBe(1);

    // Activity ownership unchanged: still owned by dept-a, driver did not become owner.
    const task = raw.prepare(`SELECT assigned_department_id, assignment_status FROM project_tasks WHERE id='t-1'`).get() as any;
    expect(task.assigned_department_id).toBe('dept-a');
    expect(task.assignment_status).toBe('assigned');
  });
});

// ─── 8. Security: cross-tenant isolation ──────────────────────────────────────
describe('project-driver — security / cross-tenant isolation', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw); });

  it('company A cannot assign company B\'s user', async () => {
    const roleId = await makeDriverRoleAndAssign(db, COMP_A, 'PD', USER_A1);
    await expect(
      assignProjectDriver(db, COMP_A, PROJ_A, { roleId, userId: USER_B1, performedBy: USER_A1 }),
    ).rejects.toMatchObject({ code: 'USER_WRONG_COMPANY' });
  });

  it('company A cannot assign company B\'s role', async () => {
    // Role belongs to COMP_B.
    const roleB = await createCompanyRole(db, COMP_B, { name: 'B Driver', role_category: 'coordinator' });
    await assignUserRole(db, COMP_B, USER_B1, roleB, true);
    await expect(
      assignProjectDriver(db, COMP_A, PROJ_A, { roleId: roleB, userId: USER_A1, performedBy: USER_A1 }),
    ).rejects.toMatchObject({ code: 'ROLE_WRONG_COMPANY' });
  });

  it('company A cannot read/assign a driver on company B\'s project', async () => {
    await expect(getProjectDriver(db, COMP_A, PROJ_B)).rejects.toMatchObject({ code: 'PROJECT_NOT_FOUND' });
  });

  it('driver history is company-scoped (A cannot see B\'s history)', async () => {
    const roleB = await createCompanyRole(db, COMP_B, { name: 'B Driver', role_category: 'coordinator' });
    await assignUserRole(db, COMP_B, USER_B1, roleB, true);
    await assignProjectDriver(db, COMP_B, PROJ_B, { roleId: roleB, userId: USER_B1, performedBy: USER_B1 });
    // Company A querying PROJ_B's history gets nothing (scoped by company_id).
    const crossHist = await getProjectDriverHistory(db, COMP_A, PROJ_B);
    expect(crossHist.length).toBe(0);
    // Company B sees its own.
    const ownHist = await getProjectDriverHistory(db, COMP_B, PROJ_B);
    expect(ownHist.length).toBe(1);
  });
});
