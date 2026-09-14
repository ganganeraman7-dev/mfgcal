/**
 * RFQ Intended Project Driver — Phase 1 tests
 * ===========================================
 * Verifies the OPTIONAL, RFQ-level INTENDED Project Driver (role + user) — a
 * suggestion only, NOT the authoritative Project Driver (which lives on the
 * Project, Phase 0). Covers:
 *   - migration 128 applies: rfqs gains nullable intended-driver columns + the
 *     rfq_intended_driver_history audit table is created (with action CHECK,
 *     cascade on RFQ delete)
 *   - creation: RFQ with no intended driver; RFQ with intended driver role+user
 *   - assignment: assign after creation, change, remove
 *   - validation: invalid user, invalid role, cross-company user, cross-company
 *     role, invalid user/role relationship, inactive, missing fields, RFQ scope
 *   - independence: RFQ Owner (user_id) ≠ intended Project Driver is supported
 *   - multiple RFQs under one project: A→driver A, B→driver B, C→Not Assigned;
 *     and these NEVER overwrite the authoritative Project Driver
 *   - WON: marking an RFQ won does not activate execution / change the Project
 *     Driver / change Project status / generate project workflow; intent stays
 *   - regression: existing RFQ columns/behavior untouched by driver ops
 *   - security: cross-tenant isolation on assign/read/history
 *
 * Uses a real node:sqlite DB (D1 adapter) so migrations 121 + 127 + 128 SQL
 * execute for real (mirrors tests/project-driver-foundation.test.ts harness).
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import {
  getRfqIntendedDriver,
  assignRfqIntendedDriver,
  changeRfqIntendedDriver,
  removeRfqIntendedDriver,
  getRfqIntendedDriverHistory,
  DriverValidationError,
} from '../src/lib/rfq-intended-driver-service';
import {
  getProjectDriver,
  assignProjectDriver,
  getProjectDriverHistory,
} from '../src/lib/project-driver-service';
import { createCompanyRole, assignUserRole } from '../src/lib/role-model';

// ── D1 adapter over node:sqlite (same shape as project-driver-foundation.test.ts) ──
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
const USER_A1 = 'user-a1', USER_A2 = 'user-a2', USER_A3 = 'user-a3', USER_B1 = 'user-b1';
const PROJ_A = 'proj-a', PROJ_B = 'proj-b';
const RFQ_A1 = 'rfq-a1', RFQ_A2 = 'rfq-a2', RFQ_A3 = 'rfq-a3', RFQ_B1 = 'rfq-b1';

function insUser(raw: DatabaseSync, id: string, company: string, first: string, last: string, active = 1) {
  raw.exec(`INSERT INTO users (id, company_id, first_name, last_name, email, is_active)
            VALUES ('${id}','${company}','${first}','${last}','${id}@ex.com',${active})`);
}
function insProject(raw: DatabaseSync, id: string, company: string, number: string) {
  raw.exec(`INSERT INTO projects (id, company_id, project_number, project_name, created_by, updated_by)
            VALUES ('${id}','${company}','${number}','${number} name','${USER_A1}','${USER_A1}')`);
}
/** owner = the RFQ Owner (rfqs.user_id, commercial BD owner). */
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

  // Projects (authoritative Project Driver lives here — Phase 0 / mig 127).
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

  // RFQs (many per project) — production-shaped columns the tests/service touch.
  // user_id is the RFQ Owner (commercial BD owner) — distinct from the intended
  // Project Driver added by migration 128.
  raw.exec(`CREATE TABLE rfqs (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
    user_id TEXT NOT NULL,
    rfq_number TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new',
    won_at TEXT,
    notes TEXT,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);

  // Regression tables that driver ops must NOT touch.
  raw.exec(`CREATE TABLE project_team_mappings (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    department_id TEXT NOT NULL,
    primary_owner_id TEXT NOT NULL,
    UNIQUE(project_id, department_id)
  )`);

  // Apply migration 121 (roles) + 127 (project driver) + 128 (rfq intended driver).
  raw.exec(readFileSync(new URL('../migrations/121_company_roles_foundation.sql', import.meta.url), 'utf8'));
  raw.exec(readFileSync(new URL('../migrations/127_project_driver_foundation.sql', import.meta.url), 'utf8'));
  raw.exec(readFileSync(new URL('../migrations/128_rfq_intended_project_driver.sql', import.meta.url), 'utf8'));

  // Seed base data.
  raw.exec(`INSERT INTO companies (id) VALUES ('${COMP_A}'), ('${COMP_B}')`);
  insUser(raw, USER_A1, COMP_A, 'Rajesh', 'Rao');    // BD / RFQ Owner
  insUser(raw, USER_A2, COMP_A, 'Rahul', 'Sharma');  // intended Project Driver (PM)
  insUser(raw, USER_A3, COMP_A, 'Amit', 'Kumar');    // another intended driver
  insUser(raw, USER_B1, COMP_B, 'Bob', 'Baker');
  insProject(raw, PROJ_A, COMP_A, 'P-A-001');
  insProject(raw, PROJ_B, COMP_B, 'P-B-001');
}

/** Create a driver role for a company and assign it to a user (helper). */
async function makeRoleAndAssign(
  db: any, company: string, roleName: string, userId: string,
): Promise<string> {
  const roleId = await createCompanyRole(db, company, {
    name: roleName, role_category: 'coordinator', compat_access_type: null,
  });
  await assignUserRole(db, company, userId, roleId, true);
  return roleId;
}

// ─── 1. Migration / schema ──────────────────────────────────────────────────
describe('rfq-intended-driver — migration 128 schema', () => {
  it('adds nullable intended-driver columns to rfqs, default NULL', () => {
    const raw = new DatabaseSync(':memory:'); buildSchema(raw);
    const cols = (raw.prepare(`PRAGMA table_info(rfqs)`).all() as any[]).map(c => c.name);
    expect(cols).toContain('intended_project_driver_role_id');
    expect(cols).toContain('intended_project_driver_user_id');
    insRfq(raw, RFQ_A1, COMP_A, PROJ_A, USER_A1);
    const row = raw.prepare(`SELECT intended_project_driver_role_id r, intended_project_driver_user_id u FROM rfqs WHERE id='${RFQ_A1}'`).get() as any;
    expect(row.r).toBeNull();
    expect(row.u).toBeNull();
    raw.close();
  });

  it('creates rfq_intended_driver_history table with the action CHECK', () => {
    const raw = new DatabaseSync(':memory:'); buildSchema(raw);
    insRfq(raw, RFQ_A1, COMP_A, PROJ_A, USER_A1);
    const t = raw.prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name='rfq_intended_driver_history'`).get() as any;
    expect(t?.name).toBe('rfq_intended_driver_history');
    expect(() => raw.exec(
      `INSERT INTO rfq_intended_driver_history (id, company_id, rfq_id, action, performed_by)
       VALUES ('h1','${COMP_A}','${RFQ_A1}','not_valid','${USER_A1}')`,
    )).toThrow();
    raw.close();
  });

  it('rfq_intended_driver_history cascades when the RFQ is deleted', () => {
    const raw = new DatabaseSync(':memory:'); buildSchema(raw);
    insRfq(raw, RFQ_A1, COMP_A, PROJ_A, USER_A1);
    raw.exec(`INSERT INTO rfq_intended_driver_history (id, company_id, rfq_id, action, performed_by)
              VALUES ('h1','${COMP_A}','${RFQ_A1}','assigned','${USER_A1}')`);
    raw.exec(`DELETE FROM rfqs WHERE id='${RFQ_A1}'`);
    const c = raw.prepare(`SELECT COUNT(*) c FROM rfq_intended_driver_history`).get() as any;
    expect(c.c).toBe(0);
    raw.close();
  });

  it('does NOT add an intended-driver column to projects (Phase 0 untouched)', () => {
    const raw = new DatabaseSync(':memory:'); buildSchema(raw);
    const cols = (raw.prepare(`PRAGMA table_info(projects)`).all() as any[]).map(c => c.name);
    expect(cols).not.toContain('intended_project_driver_role_id');
    expect(cols).not.toContain('intended_project_driver_user_id');
    raw.close();
  });
});

// ─── 2. Creation ──────────────────────────────────────────────────────────────
describe('rfq-intended-driver — creation', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw); });

  it('an RFQ can be created with NO intended driver (default Not Assigned)', async () => {
    insRfq(raw, RFQ_A1, COMP_A, PROJ_A, USER_A1);
    const d = await getRfqIntendedDriver(db, COMP_A, RFQ_A1);
    expect(d.is_assigned).toBe(false);
    expect(d.role_id).toBeNull();
    expect(d.user_id).toBeNull();
    expect(d.role_name).toBeNull();
    expect(d.user_name).toBeNull();
  });

  it('an RFQ can be created and then given an intended driver role+user', async () => {
    insRfq(raw, RFQ_A1, COMP_A, PROJ_A, USER_A1);
    const roleId = await makeRoleAndAssign(db, COMP_A, 'Project Manager', USER_A2);
    const after = await assignRfqIntendedDriver(db, COMP_A, RFQ_A1, {
      roleId, userId: USER_A2, performedBy: USER_A1, reason: 'expected PM',
    });
    expect(after.is_assigned).toBe(true);
    expect(after.role_id).toBe(roleId);
    expect(after.user_id).toBe(USER_A2);
    expect(after.role_name).toBe('Project Manager');
    expect(after.user_name).toBe('Rahul Sharma');
    // Persisted.
    const read = await getRfqIntendedDriver(db, COMP_A, RFQ_A1);
    expect(read.user_id).toBe(USER_A2);
    expect(read.role_id).toBe(roleId);
  });
});

// ─── 3. Assignment: assign / change / remove ──────────────────────────────────
describe('rfq-intended-driver — assign / change / remove', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw); insRfq(raw, RFQ_A1, COMP_A, PROJ_A, USER_A1); });

  it('assign after creation records an "assigned" history entry (who/what/when)', async () => {
    const roleId = await makeRoleAndAssign(db, COMP_A, 'PM', USER_A2);
    await assignRfqIntendedDriver(db, COMP_A, RFQ_A1, { roleId, userId: USER_A2, performedBy: USER_A1, reason: 'kickoff' });
    const hist = await getRfqIntendedDriverHistory(db, COMP_A, RFQ_A1);
    expect(hist.length).toBe(1);
    expect(hist[0].action).toBe('assigned');
    expect(hist[0].from_user_id).toBeNull();
    expect(hist[0].to_user_id).toBe(USER_A2);
    expect(hist[0].to_role_id).toBe(roleId);
    expect(hist[0].to_user_name).toBe('Rahul Sharma');
    expect(hist[0].performed_by).toBe(USER_A1);  // WHO
    expect(hist[0].reason).toBe('kickoff');       // WHY
    expect(hist[0].performed_at).toBeTruthy();    // WHEN
  });

  it('change reassigns the intended driver and preserves BOTH states', async () => {
    const roleId = await makeRoleAndAssign(db, COMP_A, 'PM', USER_A2);
    await assignUserRole(db, COMP_A, USER_A3, roleId, false); // A3 also holds the role
    await assignRfqIntendedDriver(db, COMP_A, RFQ_A1, { roleId, userId: USER_A2, performedBy: USER_A1, reason: 'first' });
    const after = await changeRfqIntendedDriver(db, COMP_A, RFQ_A1, { roleId, userId: USER_A3, performedBy: USER_A1, reason: 'handover' });
    expect(after.user_id).toBe(USER_A3);
    expect(after.user_name).toBe('Amit Kumar');

    const hist = await getRfqIntendedDriverHistory(db, COMP_A, RFQ_A1);
    expect(hist.length).toBe(2);
    const reassigned = hist[0], assigned = hist[1];
    expect(reassigned.action).toBe('reassigned');
    expect(reassigned.from_user_id).toBe(USER_A2);
    expect(reassigned.to_user_id).toBe(USER_A3);
    expect(reassigned.from_user_name).toBe('Rahul Sharma');
    expect(reassigned.to_user_name).toBe('Amit Kumar');
    expect(reassigned.reason).toBe('handover');
    expect(assigned.action).toBe('assigned');
    expect(assigned.to_user_id).toBe(USER_A2);
  });

  it('remove clears the intended driver and audits the transition', async () => {
    const roleId = await makeRoleAndAssign(db, COMP_A, 'PM', USER_A2);
    await assignRfqIntendedDriver(db, COMP_A, RFQ_A1, { roleId, userId: USER_A2, performedBy: USER_A1 });
    const after = await removeRfqIntendedDriver(db, COMP_A, RFQ_A1, USER_A1, 'no longer relevant');
    expect(after.is_assigned).toBe(false);
    expect(after.user_id).toBeNull();
    expect(after.role_id).toBeNull();
    const hist = await getRfqIntendedDriverHistory(db, COMP_A, RFQ_A1);
    const unassign = hist.find(h => h.action === 'unassigned');
    expect(unassign).toBeTruthy();
    expect(unassign!.from_user_id).toBe(USER_A2);
    expect(unassign!.to_user_id).toBeNull();
  });

  it('remove on an RFQ with no intended driver is a no-op (no history noise)', async () => {
    const after = await removeRfqIntendedDriver(db, COMP_A, RFQ_A1, USER_A1);
    expect(after.is_assigned).toBe(false);
    const hist = await getRfqIntendedDriverHistory(db, COMP_A, RFQ_A1);
    expect(hist.length).toBe(0);
  });

  it('supports full lifecycle Not Assigned -> Assigned -> Reassigned -> Removed', async () => {
    const roleId = await makeRoleAndAssign(db, COMP_A, 'PM', USER_A2);
    await assignUserRole(db, COMP_A, USER_A3, roleId, false);
    await assignRfqIntendedDriver(db, COMP_A, RFQ_A1, { roleId, userId: USER_A2, performedBy: USER_A1 });
    await changeRfqIntendedDriver(db, COMP_A, RFQ_A1, { roleId, userId: USER_A3, performedBy: USER_A1 });
    await removeRfqIntendedDriver(db, COMP_A, RFQ_A1, USER_A1, 'closed');
    const actions = (await getRfqIntendedDriverHistory(db, COMP_A, RFQ_A1)).map(h => h.action);
    expect(actions).toEqual(['unassigned', 'reassigned', 'assigned']); // newest first
  });
});

// ─── 4. Validation ───────────────────────────────────────────────────────────
describe('rfq-intended-driver — validation', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw); insRfq(raw, RFQ_A1, COMP_A, PROJ_A, USER_A1); });

  it('rejects an invalid (non-existent) user', async () => {
    const roleId = await makeRoleAndAssign(db, COMP_A, 'PM', USER_A2);
    await expect(
      assignRfqIntendedDriver(db, COMP_A, RFQ_A1, { roleId, userId: 'ghost', performedBy: USER_A1 }),
    ).rejects.toMatchObject({ code: 'USER_NOT_FOUND' });
  });

  it('rejects an invalid (non-existent) role', async () => {
    await expect(
      assignRfqIntendedDriver(db, COMP_A, RFQ_A1, { roleId: 'ghost-role', userId: USER_A2, performedBy: USER_A1 }),
    ).rejects.toMatchObject({ code: 'ROLE_NOT_FOUND' });
  });

  it('rejects a cross-company user', async () => {
    const roleId = await makeRoleAndAssign(db, COMP_A, 'PM', USER_A2);
    await expect(
      assignRfqIntendedDriver(db, COMP_A, RFQ_A1, { roleId, userId: USER_B1, performedBy: USER_A1 }),
    ).rejects.toMatchObject({ code: 'USER_WRONG_COMPANY' });
  });

  it('rejects a cross-company role', async () => {
    const roleB = await createCompanyRole(db, COMP_B, { name: 'B PM', role_category: 'coordinator' });
    await assignUserRole(db, COMP_B, USER_B1, roleB, true);
    await expect(
      assignRfqIntendedDriver(db, COMP_A, RFQ_A1, { roleId: roleB, userId: USER_A2, performedBy: USER_A1 }),
    ).rejects.toMatchObject({ code: 'ROLE_WRONG_COMPANY' });
  });

  it('rejects an invalid user/role relationship (user does not hold the role)', async () => {
    const roleId = await makeRoleAndAssign(db, COMP_A, 'PM', USER_A2);
    // USER_A3 does NOT hold the role.
    await expect(
      assignRfqIntendedDriver(db, COMP_A, RFQ_A1, { roleId, userId: USER_A3, performedBy: USER_A1 }),
    ).rejects.toMatchObject({ code: 'USER_ROLE_MISMATCH' });
  });

  it('rejects an inactive user / inactive role', async () => {
    const roleId = await makeRoleAndAssign(db, COMP_A, 'PM', USER_A2);
    raw.exec(`UPDATE users SET is_active=0 WHERE id='${USER_A2}'`);
    await expect(
      assignRfqIntendedDriver(db, COMP_A, RFQ_A1, { roleId, userId: USER_A2, performedBy: USER_A1 }),
    ).rejects.toMatchObject({ code: 'USER_INACTIVE' });
    raw.exec(`UPDATE users SET is_active=1 WHERE id='${USER_A2}'`);
    raw.exec(`UPDATE company_roles SET is_active=0 WHERE id='${roleId}'`);
    await expect(
      assignRfqIntendedDriver(db, COMP_A, RFQ_A1, { roleId, userId: USER_A2, performedBy: USER_A1 }),
    ).rejects.toMatchObject({ code: 'ROLE_INACTIVE' });
  });

  it('rejects assignment to an RFQ outside the company (RFQ_NOT_FOUND)', async () => {
    insRfq(raw, RFQ_B1, COMP_B, PROJ_B, USER_B1);
    const roleId = await makeRoleAndAssign(db, COMP_A, 'PM', USER_A2);
    await expect(
      assignRfqIntendedDriver(db, COMP_A, RFQ_B1, { roleId, userId: USER_A2, performedBy: USER_A1 }),
    ).rejects.toMatchObject({ code: 'RFQ_NOT_FOUND' });
  });

  it('throws DriverValidationError for missing fields', async () => {
    await expect(
      assignRfqIntendedDriver(db, COMP_A, RFQ_A1, { roleId: '', userId: USER_A2, performedBy: USER_A1 }),
    ).rejects.toBeInstanceOf(DriverValidationError);
  });
});

// ─── 5. Independence: RFQ Owner ≠ intended Project Driver ─────────────────────
describe('rfq-intended-driver — RFQ Owner ≠ intended Project Driver', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw); });

  it('supports an intended driver DIFFERENT from the RFQ Owner', async () => {
    // RFQ Owner is USER_A1 (Rajesh, BD). Intended driver is USER_A2 (Rahul, PM).
    insRfq(raw, RFQ_A1, COMP_A, PROJ_A, USER_A1);
    const roleId = await makeRoleAndAssign(db, COMP_A, 'Project Manager', USER_A2);
    await assignRfqIntendedDriver(db, COMP_A, RFQ_A1, { roleId, userId: USER_A2, performedBy: USER_A1 });

    const ownerRow = raw.prepare(`SELECT user_id FROM rfqs WHERE id='${RFQ_A1}'`).get() as any;
    const driver = await getRfqIntendedDriver(db, COMP_A, RFQ_A1);
    expect(ownerRow.user_id).toBe(USER_A1);   // RFQ Owner (unchanged)
    expect(driver.user_id).toBe(USER_A2);     // intended driver (different person)
    expect(driver.user_id).not.toBe(ownerRow.user_id);
  });

  it('assigning the intended driver does NOT change the RFQ Owner', async () => {
    insRfq(raw, RFQ_A1, COMP_A, PROJ_A, USER_A1);
    const roleId = await makeRoleAndAssign(db, COMP_A, 'PM', USER_A2);
    await assignRfqIntendedDriver(db, COMP_A, RFQ_A1, { roleId, userId: USER_A2, performedBy: USER_A1 });
    const ownerRow = raw.prepare(`SELECT user_id FROM rfqs WHERE id='${RFQ_A1}'`).get() as any;
    expect(ownerRow.user_id).toBe(USER_A1); // owner untouched
  });
});

// ─── 6. Multiple RFQs under one Project ──────────────────────────────────────
describe('rfq-intended-driver — multiple RFQs under one Project', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw); });

  it('A→driver A, B→driver B, C→Not Assigned are all valid & independent', async () => {
    insRfq(raw, RFQ_A1, COMP_A, PROJ_A, USER_A1);
    insRfq(raw, RFQ_A2, COMP_A, PROJ_A, USER_A1);
    insRfq(raw, RFQ_A3, COMP_A, PROJ_A, USER_A1);
    const roleId = await makeRoleAndAssign(db, COMP_A, 'PM', USER_A2);
    await assignUserRole(db, COMP_A, USER_A3, roleId, false);

    await assignRfqIntendedDriver(db, COMP_A, RFQ_A1, { roleId, userId: USER_A2, performedBy: USER_A1 });
    await assignRfqIntendedDriver(db, COMP_A, RFQ_A2, { roleId, userId: USER_A3, performedBy: USER_A1 });
    // RFQ_A3 intentionally left unassigned.

    const d1 = await getRfqIntendedDriver(db, COMP_A, RFQ_A1);
    const d2 = await getRfqIntendedDriver(db, COMP_A, RFQ_A2);
    const d3 = await getRfqIntendedDriver(db, COMP_A, RFQ_A3);
    expect(d1.user_id).toBe(USER_A2);
    expect(d2.user_id).toBe(USER_A3);
    expect(d3.is_assigned).toBe(false);
    expect(d1.user_id).not.toBe(d2.user_id);
  });

  it('RFQ-level intent does NOT overwrite the authoritative Project Driver', async () => {
    insRfq(raw, RFQ_A1, COMP_A, PROJ_A, USER_A1);
    insRfq(raw, RFQ_A2, COMP_A, PROJ_A, USER_A1);
    const roleId = await makeRoleAndAssign(db, COMP_A, 'PM', USER_A2);
    await assignUserRole(db, COMP_A, USER_A3, roleId, false);

    // Project has its OWN authoritative driver = USER_A2 (set by Phase 0 flow).
    await assignProjectDriver(db, COMP_A, PROJ_A, { roleId, userId: USER_A2, performedBy: USER_A1 });

    // RFQs suggest DIFFERENT intended drivers.
    await assignRfqIntendedDriver(db, COMP_A, RFQ_A1, { roleId, userId: USER_A3, performedBy: USER_A1 });
    await assignRfqIntendedDriver(db, COMP_A, RFQ_A2, { roleId, userId: USER_A3, performedBy: USER_A1 });

    // Authoritative Project Driver is UNCHANGED by RFQ intent.
    const projDriver = await getProjectDriver(db, COMP_A, PROJ_A);
    expect(projDriver.user_id).toBe(USER_A2);
    expect(projDriver.is_assigned).toBe(true);

    // RFQ intent lives only on the RFQs.
    expect((await getRfqIntendedDriver(db, COMP_A, RFQ_A1)).user_id).toBe(USER_A3);
    expect((await getRfqIntendedDriver(db, COMP_A, RFQ_A2)).user_id).toBe(USER_A3);

    // No project-driver history rows were created by the RFQ operations
    // (only the single authoritative assignment).
    const projHist = await getProjectDriverHistory(db, COMP_A, PROJ_A);
    expect(projHist.length).toBe(1);
    expect(projHist[0].to_user_id).toBe(USER_A2);
  });
});

// ─── 7. WON behavior unchanged ────────────────────────────────────────────────
describe('rfq-intended-driver — WON behavior unchanged', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw); });

  it('marking an RFQ WON does not activate execution / change Project Driver / status / intent', async () => {
    insRfq(raw, RFQ_A1, COMP_A, PROJ_A, USER_A1, 'quote_sent');
    const roleId = await makeRoleAndAssign(db, COMP_A, 'PM', USER_A2);
    await assignRfqIntendedDriver(db, COMP_A, RFQ_A1, { roleId, userId: USER_A2, performedBy: USER_A1 });

    // Simulate the existing WON transition (commercial-only status change).
    raw.exec(`UPDATE rfqs SET status='won', won_at=datetime('now') WHERE id='${RFQ_A1}'`);

    // Project Driver was NOT auto-assigned from the RFQ intent.
    const projDriver = await getProjectDriver(db, COMP_A, PROJ_A);
    expect(projDriver.is_assigned).toBe(false);
    expect(projDriver.user_id).toBeNull();

    // Project status untouched (still planning), no project-driver history.
    const projStatus = (raw.prepare(`SELECT status FROM projects WHERE id='${PROJ_A}'`).get() as any).status;
    expect(projStatus).toBe('planning');
    expect((await getProjectDriverHistory(db, COMP_A, PROJ_A)).length).toBe(0);

    // The intended driver REMAINS stored on the RFQ after WON.
    const rfqDriver = await getRfqIntendedDriver(db, COMP_A, RFQ_A1);
    expect(rfqDriver.is_assigned).toBe(true);
    expect(rfqDriver.user_id).toBe(USER_A2);
    const wonRow = raw.prepare(`SELECT status, won_at FROM rfqs WHERE id='${RFQ_A1}'`).get() as any;
    expect(wonRow.status).toBe('won');
    expect(wonRow.won_at).toBeTruthy();
  });
});

// ─── 8. Regression: existing RFQ columns/behavior untouched ───────────────────
describe('rfq-intended-driver — regression (existing RFQ behavior intact)', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw); });

  it('driver ops touch only the intended-driver columns; other RFQ fields intact', async () => {
    insRfq(raw, RFQ_A1, COMP_A, PROJ_A, USER_A1);
    raw.exec(`UPDATE rfqs SET notes='original notes' WHERE id='${RFQ_A1}'`);
    const roleId = await makeRoleAndAssign(db, COMP_A, 'PM', USER_A2);
    await assignRfqIntendedDriver(db, COMP_A, RFQ_A1, { roleId, userId: USER_A2, performedBy: USER_A1 });
    await changeRfqIntendedDriver(db, COMP_A, RFQ_A1, { roleId, userId: USER_A2, performedBy: USER_A1 });
    await removeRfqIntendedDriver(db, COMP_A, RFQ_A1, USER_A1);

    const row = raw.prepare(`SELECT user_id, rfq_number, status, project_id, notes FROM rfqs WHERE id='${RFQ_A1}'`).get() as any;
    expect(row.user_id).toBe(USER_A1);          // RFQ Owner intact
    expect(row.rfq_number).toBe(`${RFQ_A1}-num`);
    expect(row.status).toBe('new');
    expect(row.project_id).toBe(PROJ_A);
    expect(row.notes).toBe('original notes');    // untouched
  });

  it('driver assignment does not create/alter project_team_mappings', async () => {
    insRfq(raw, RFQ_A1, COMP_A, PROJ_A, USER_A1);
    raw.exec(`INSERT INTO departments (id, company_id, department_name) VALUES ('dept-a','${COMP_A}','Tooling')`);
    raw.exec(`INSERT INTO project_team_mappings (id, company_id, project_id, department_id, primary_owner_id)
              VALUES ('ptm-1','${COMP_A}','${PROJ_A}','dept-a','${USER_A3}')`);
    const roleId = await makeRoleAndAssign(db, COMP_A, 'PM', USER_A2);
    await assignRfqIntendedDriver(db, COMP_A, RFQ_A1, { roleId, userId: USER_A2, performedBy: USER_A1 });

    const ptm = raw.prepare(`SELECT primary_owner_id FROM project_team_mappings WHERE id='ptm-1'`).get() as any;
    expect(ptm.primary_owner_id).toBe(USER_A3); // unchanged, not the intended driver
    const c = raw.prepare(`SELECT COUNT(*) c FROM project_team_mappings`).get() as any;
    expect(c.c).toBe(1);
  });
});

// ─── 9. Security: cross-tenant isolation ──────────────────────────────────────
describe('rfq-intended-driver — security / cross-tenant isolation', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw); insRfq(raw, RFQ_A1, COMP_A, PROJ_A, USER_A1); insRfq(raw, RFQ_B1, COMP_B, PROJ_B, USER_B1); });

  it('company A cannot read/assign an intended driver on company B\'s RFQ', async () => {
    await expect(getRfqIntendedDriver(db, COMP_A, RFQ_B1)).rejects.toMatchObject({ code: 'RFQ_NOT_FOUND' });
  });

  it('intended-driver history is company-scoped (A cannot see B\'s history)', async () => {
    const roleB = await createCompanyRole(db, COMP_B, { name: 'B PM', role_category: 'coordinator' });
    await assignUserRole(db, COMP_B, USER_B1, roleB, true);
    await assignRfqIntendedDriver(db, COMP_B, RFQ_B1, { roleId: roleB, userId: USER_B1, performedBy: USER_B1 });
    const crossHist = await getRfqIntendedDriverHistory(db, COMP_A, RFQ_B1);
    expect(crossHist.length).toBe(0);
    const ownHist = await getRfqIntendedDriverHistory(db, COMP_B, RFQ_B1);
    expect(ownHist.length).toBe(1);
  });
});
