/**
 * Project Driver Workspace — Phase 4 (Dynamic Project-Oriented Workspace) tests
 * =============================================================================
 * Verifies that the generic My Work workspace recognises the AUTHORITATIVE
 * Project Driver relationship (projects.project_driver_user_id) and composes
 * Project-oriented widgets — reusing the existing health/risk/progress/milestone
 * infrastructure — WITHOUT a new access_type, dashboard, or ownership change.
 *
 * Drives the REAL service (src/lib/project-driver-workspace-service.ts) and the
 * REAL Phase 0/3 driver service (assign / reassign) against real migrations
 * 121/127/128 via a node:sqlite D1 adapter (same harness shape as the Phase 3
 * suite).
 *
 * Coverage (roadmap §29):
 *   - Driver detection: 1 active project, multiple, none.
 *   - Scope: driver sees ONLY projects they drive.
 *   - Dynamic behaviour: A→ProjectA, B→ProjectB each see the correct project.
 *   - Reassignment integration: after A→B, A loses ProjectA, B gains it.
 *   - Executor behaviour: non-driver still gets assigned activities (unaffected).
 *   - Combined responsibility: Driver + Activity owner sees both.
 *   - Multiple projects: portfolio visibility across all driven projects.
 *   - Project status: active appears; planning surfaced separately, not active.
 *   - RFQ independence: changing RFQ intended driver does NOT change membership.
 *   - Team ownership invariant: changing driver does NOT change team mappings.
 *   - Activity ownership invariant: changing driver does NOT change assignees.
 *   - Permissions/scope: unauthorised projects not exposed.
 *   - Tenant isolation: cross-company projects/risks/milestones never appear.
 *   - Widget correctness: counts/lists match the underlying records.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import {
  isProjectDriver,
  getDrivenActiveProjectIds,
  getDriverProjects,
  getDriverPlanningProjects,
  getDriverOverdueWork,
  getDriverBlockedWork,
  getDriverMilestones,
  getDriverRisks,
  getDriverDepartmentStatus,
  getDriverWorkspace,
} from '../src/lib/project-driver-workspace-service';
import {
  assignDriverForActivation,
  reassignProjectDriver,
} from '../src/lib/project-driver-service';
import {
  assignRfqIntendedDriver,
  getRfqIntendedDriver,
} from '../src/lib/rfq-intended-driver-service';
import { createCompanyRole, assignUserRole } from '../src/lib/role-model';

// ── D1 adapter over node:sqlite (same shape as the Phase 3 harness) ──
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
const U_DRIVER = 'u-driver';     // A: authoritative driver of active projects
const U_DRIVER2 = 'u-driver2';   // A: a second driver (dynamic separation)
const U_NEWDRIVER = 'u-newdriver';// A: reassignment target
const U_EXEC = 'u-exec';         // A: pure executor (activity owner, not a driver)
const U_DEPTOWNER = 'u-deptowner';// A: department/team owner (must stay owner)
const U_B_DRIVER = 'u-b-driver';  // B: cross-tenant driver

const DEPT_ENG = 'dept-eng', DEPT_QA = 'dept-qa';

function nowMinus(days: number): string {
  return new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
}
function nowPlus(days: number): string {
  return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
}

function insUser(raw: DatabaseSync, id: string, company: string, first: string, last: string, active = 1) {
  raw.exec(`INSERT INTO users (id, company_id, first_name, last_name, email, is_active)
            VALUES ('${id}','${company}','${first}','${last}','${id}@ex.com',${active})`);
}
function insProject(raw: DatabaseSync, id: string, company: string, number: string, status: string, customerId: string | null, opts: { progress?: number; total?: number; completed?: number; deadline?: string | null } = {}) {
  const { progress = 0, total = 0, completed = 0, deadline = null } = opts;
  raw.exec(`INSERT INTO projects (id, company_id, project_number, project_name, status, customer_id, progress_percentage, total_tasks, completed_tasks, deadline, created_by, updated_by)
            VALUES ('${id}','${company}','${number}','${number} name','${status}',${customerId ? `'${customerId}'` : 'NULL'},${progress},${total},${completed},${deadline ? `'${deadline}'` : 'NULL'},'${U_DRIVER}','${U_DRIVER}')`);
}
function insTask(raw: DatabaseSync, id: string, company: string, projectId: string, name: string, opts: {
  status?: string; assignedUser?: string | null; assignedDept?: string | null; plannedFinish?: string | null; actualFinish?: string | null; isMilestone?: number; description?: string | null;
} = {}) {
  const { status = 'not_started', assignedUser = null, assignedDept = null, plannedFinish = null, actualFinish = null, isMilestone = 0, description = null } = opts;
  raw.exec(`INSERT INTO project_tasks (id, company_id, project_id, task_code, task_name, description, sequence_no, sort_order, is_milestone, status, assigned_user_id, assigned_department_id, planned_finish, actual_finish, created_by, updated_by)
            VALUES ('${id}','${company}','${projectId}','${id}','${name}',${description ? `'${description}'` : 'NULL'},1,1,${isMilestone},'${status}',${assignedUser ? `'${assignedUser}'` : 'NULL'},${assignedDept ? `'${assignedDept}'` : 'NULL'},${plannedFinish ? `'${plannedFinish}'` : 'NULL'},${actualFinish ? `'${actualFinish}'` : 'NULL'},'${U_DRIVER}','${U_DRIVER}')`);
}
function insTeamMapping(raw: DatabaseSync, id: string, company: string, projectId: string, deptId: string, ownerId: string) {
  raw.exec(`INSERT INTO project_team_mappings (id, company_id, project_id, department_id, primary_owner_id)
            VALUES ('${id}','${company}','${projectId}','${deptId}','${ownerId}')`);
}
function insRisk(raw: DatabaseSync, id: string, company: string, projectId: string, entityType: string, entityId: string, level: string, source: string, reason: string) {
  raw.exec(`INSERT INTO project_risk_assessments (id, company_id, project_id, entity_type, entity_id, risk_level, risk_source, risk_reason, is_active, assessed_by)
            VALUES ('${id}','${company}','${projectId}','${entityType}','${entityId}','${level}','${source}','${reason}',1,'${U_DRIVER}')`);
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
    customer_id TEXT,
    progress_percentage INTEGER NOT NULL DEFAULT 0,
    total_tasks INTEGER NOT NULL DEFAULT 0,
    completed_tasks INTEGER NOT NULL DEFAULT 0,
    deadline TEXT,
    created_by TEXT NOT NULL,
    updated_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(company_id, project_number)
  )`);
  raw.exec(`CREATE TABLE project_tasks (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    task_code TEXT, task_name TEXT, description TEXT,
    sequence_no INTEGER DEFAULT 1, sort_order INTEGER DEFAULT 1,
    category TEXT, is_milestone INTEGER NOT NULL DEFAULT 0,
    status TEXT DEFAULT 'not_started',
    assigned_user_id TEXT, assigned_department_id TEXT,
    planned_finish TEXT, actual_finish TEXT,
    created_by TEXT, updated_by TEXT
  )`);
  raw.exec(`CREATE TABLE project_team_mappings (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    department_id TEXT NOT NULL,
    primary_owner_id TEXT NOT NULL,
    backup_owner_id TEXT,
    UNIQUE(project_id, department_id)
  )`);
  raw.exec(`CREATE TABLE project_risk_assessments (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL, project_id TEXT NOT NULL,
    entity_type TEXT NOT NULL, entity_id TEXT NOT NULL,
    risk_level TEXT NOT NULL, risk_source TEXT NOT NULL, risk_reason TEXT NOT NULL,
    impact_description TEXT, forecast_impact_days INTEGER,
    detected_at TEXT DEFAULT (datetime('now')), resolved_at TEXT,
    is_active INTEGER NOT NULL DEFAULT 1, assessed_by TEXT,
    assessment_data TEXT,
    created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now'))
  )`);
  raw.exec(`CREATE TABLE project_task_dependencies (
    id TEXT PRIMARY KEY, company_id TEXT, project_id TEXT,
    predecessor_task_id TEXT, successor_task_id TEXT
  )`);
  raw.exec(`CREATE TABLE rfqs (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL,
    project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
    user_id TEXT NOT NULL, rfq_number TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new',
    created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now'))
  )`);
  raw.exec(`CREATE TABLE notifications (
    id TEXT PRIMARY KEY, company_id TEXT, user_id TEXT, project_id TEXT, rfq_id TEXT,
    type TEXT, title TEXT, message TEXT, link TEXT, is_read INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  )`);

  // Real migrations for the driver service reuse (roles + driver columns/history).
  raw.exec(readFileSync(new URL('../migrations/121_company_roles_foundation.sql', import.meta.url), 'utf8'));
  raw.exec(readFileSync(new URL('../migrations/127_project_driver_foundation.sql', import.meta.url), 'utf8'));
  raw.exec(readFileSync(new URL('../migrations/128_rfq_intended_project_driver.sql', import.meta.url), 'utf8'));

  raw.exec(`INSERT INTO companies (id) VALUES ('${COMP_A}'), ('${COMP_B}')`);
  raw.exec(`INSERT INTO customers (id, company_id, company_name) VALUES ('cust-a','${COMP_A}','Acme Co'), ('cust-b','${COMP_B}','Beta Co')`);
  raw.exec(`INSERT INTO departments (id, company_id, department_name) VALUES ('${DEPT_ENG}','${COMP_A}','Engineering'), ('${DEPT_QA}','${COMP_A}','Quality')`);
  insUser(raw, U_DRIVER, COMP_A, 'Deepa', 'Rao');
  insUser(raw, U_DRIVER2, COMP_A, 'Vikram', 'Singh');
  insUser(raw, U_NEWDRIVER, COMP_A, 'Anita', 'Kumar');
  insUser(raw, U_EXEC, COMP_A, 'Ravi', 'Menon');
  insUser(raw, U_DEPTOWNER, COMP_A, 'Sneha', 'Iyer');
  insUser(raw, U_B_DRIVER, COMP_B, 'Bob', 'Baker');
}

async function makeRoleAndAssign(db: any, company: string, roleName: string, userId: string): Promise<string> {
  const roleId = await createCompanyRole(db, company, { name: roleName, role_category: 'coordinator', compat_access_type: null });
  await assignUserRole(db, company, userId, roleId, true);
  return roleId;
}

// ─────────────────────────────────────────────────────────────────────────────

describe('Phase 4 — driver detection (authoritative, active-scoped)', () => {
  let raw: DatabaseSync; let db: any; let pmRole: string;
  beforeEach(async () => {
    raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw);
    pmRole = await makeRoleAndAssign(db, COMP_A, 'Project Manager', U_DRIVER);
  });

  it('detects a user driving one active project', async () => {
    insProject(raw, 'p1', COMP_A, 'P-001', 'active', 'cust-a');
    await assignDriverForActivation(db, COMP_A, 'p1', { roleId: pmRole, userId: U_DRIVER, performedBy: U_DRIVER });
    expect(await isProjectDriver(db, COMP_A, U_DRIVER)).toBe(true);
  });

  it('detects a user driving multiple active projects', async () => {
    insProject(raw, 'p1', COMP_A, 'P-001', 'active', 'cust-a');
    insProject(raw, 'p2', COMP_A, 'P-002', 'active', 'cust-a');
    await assignDriverForActivation(db, COMP_A, 'p1', { roleId: pmRole, userId: U_DRIVER, performedBy: U_DRIVER });
    await assignDriverForActivation(db, COMP_A, 'p2', { roleId: pmRole, userId: U_DRIVER, performedBy: U_DRIVER });
    expect(await isProjectDriver(db, COMP_A, U_DRIVER)).toBe(true);
    expect((await getDrivenActiveProjectIds(db, COMP_A, U_DRIVER)).sort()).toEqual(['p1', 'p2']);
  });

  it('does NOT detect a user with no driver relationship', async () => {
    insProject(raw, 'p1', COMP_A, 'P-001', 'active', 'cust-a');
    await assignDriverForActivation(db, COMP_A, 'p1', { roleId: pmRole, userId: U_DRIVER, performedBy: U_DRIVER });
    expect(await isProjectDriver(db, COMP_A, U_EXEC)).toBe(false);
  });

  it('detection is NOT derived from access_type/department/title (only the project column)', async () => {
    // A planning project driven by the user is NOT active → not detected.
    insProject(raw, 'p-plan', COMP_A, 'P-PLAN', 'planning', 'cust-a');
    raw.exec(`UPDATE projects SET project_driver_role_id='${pmRole}', project_driver_user_id='${U_DRIVER}' WHERE id='p-plan'`);
    expect(await isProjectDriver(db, COMP_A, U_DRIVER)).toBe(false);
  });
});

describe('Phase 4 — scope: driver sees ONLY projects they drive', () => {
  it('a driver does not see projects driven by someone else', async () => {
    const raw = new DatabaseSync(':memory:'); buildSchema(raw); const db = new D1Adapter(raw);
    const pmRole = await makeRoleAndAssign(db, COMP_A, 'PM', U_DRIVER);
    const pmRole2 = await makeRoleAndAssign(db, COMP_A, 'PM2', U_DRIVER2);
    insProject(raw, 'p1', COMP_A, 'P-001', 'active', 'cust-a');
    insProject(raw, 'p2', COMP_A, 'P-002', 'active', 'cust-a');
    insProject(raw, 'p3', COMP_A, 'P-003', 'active', 'cust-a'); // undriven
    await assignDriverForActivation(db, COMP_A, 'p1', { roleId: pmRole, userId: U_DRIVER, performedBy: U_DRIVER });
    await assignDriverForActivation(db, COMP_A, 'p2', { roleId: pmRole2, userId: U_DRIVER2, performedBy: U_DRIVER2 });

    const mine = await getDriverProjects(db, COMP_A, U_DRIVER);
    expect(mine.map(p => p.project_id)).toEqual(['p1']);
    // p2 (other driver) and p3 (undriven) never appear.
    expect(mine.find(p => p.project_id === 'p2')).toBeUndefined();
    expect(mine.find(p => p.project_id === 'p3')).toBeUndefined();
  });
});

describe('Phase 4 — dynamic behaviour (A→ProjectA, B→ProjectB)', () => {
  it('each driver sees the correct project', async () => {
    const raw = new DatabaseSync(':memory:'); buildSchema(raw); const db = new D1Adapter(raw);
    const rA = await makeRoleAndAssign(db, COMP_A, 'PM', U_DRIVER);
    const rB = await makeRoleAndAssign(db, COMP_A, 'PM2', U_DRIVER2);
    insProject(raw, 'pA', COMP_A, 'P-A', 'active', 'cust-a');
    insProject(raw, 'pB', COMP_A, 'P-B', 'active', 'cust-a');
    await assignDriverForActivation(db, COMP_A, 'pA', { roleId: rA, userId: U_DRIVER, performedBy: U_DRIVER });
    await assignDriverForActivation(db, COMP_A, 'pB', { roleId: rB, userId: U_DRIVER2, performedBy: U_DRIVER2 });

    expect((await getDriverProjects(db, COMP_A, U_DRIVER)).map(p => p.project_id)).toEqual(['pA']);
    expect((await getDriverProjects(db, COMP_A, U_DRIVER2)).map(p => p.project_id)).toEqual(['pB']);
  });
});

describe('Phase 4 — reassignment integration (A → B)', () => {
  it('after reassignment A loses the project through driver widgets and B gains it', async () => {
    const raw = new DatabaseSync(':memory:'); buildSchema(raw); const db = new D1Adapter(raw);
    const rOld = await makeRoleAndAssign(db, COMP_A, 'PM', U_DRIVER);
    const rNew = await makeRoleAndAssign(db, COMP_A, 'Engineer', U_NEWDRIVER);
    insProject(raw, 'pA', COMP_A, 'P-A', 'active', 'cust-a');
    await assignDriverForActivation(db, COMP_A, 'pA', { roleId: rOld, userId: U_DRIVER, performedBy: U_DRIVER });

    expect(await isProjectDriver(db, COMP_A, U_DRIVER)).toBe(true);
    expect(await isProjectDriver(db, COMP_A, U_NEWDRIVER)).toBe(false);

    await reassignProjectDriver(db, COMP_A, 'pA', { roleId: rNew, userId: U_NEWDRIVER, performedBy: U_DRIVER, reason: 'Handover' });

    // Immediately reflects the new state — no stale cached ownership (roadmap §26).
    expect(await isProjectDriver(db, COMP_A, U_DRIVER)).toBe(false);
    expect(await isProjectDriver(db, COMP_A, U_NEWDRIVER)).toBe(true);
    expect((await getDriverProjects(db, COMP_A, U_DRIVER)).length).toBe(0);
    expect((await getDriverProjects(db, COMP_A, U_NEWDRIVER)).map(p => p.project_id)).toEqual(['pA']);
  });
});

describe('Phase 4 — executor behaviour (non-driver keeps assigned activities)', () => {
  it('changing driver does NOT change activity ownership; executor still owns their tasks', async () => {
    const raw = new DatabaseSync(':memory:'); buildSchema(raw); const db = new D1Adapter(raw);
    const pmRole = await makeRoleAndAssign(db, COMP_A, 'PM', U_DRIVER);
    insProject(raw, 'pA', COMP_A, 'P-A', 'active', 'cust-a');
    await assignDriverForActivation(db, COMP_A, 'pA', { roleId: pmRole, userId: U_DRIVER, performedBy: U_DRIVER });
    // Executor owns an activity on the driver's project.
    insTask(raw, 't1', COMP_A, 'pA', 'Design', { status: 'in_progress', assignedUser: U_EXEC, assignedDept: DEPT_ENG });

    // Executor is not a project driver.
    expect(await isProjectDriver(db, COMP_A, U_EXEC)).toBe(false);
    // Activity assignee is unchanged by driver assignment.
    const t = raw.prepare(`SELECT assigned_user_id FROM project_tasks WHERE id='t1'`).get() as any;
    expect(t.assigned_user_id).toBe(U_EXEC);
  });
});

describe('Phase 4 — combined responsibility (Driver + Activity owner)', () => {
  it('a user who is both a driver and an activity owner shows both in the composition', async () => {
    const raw = new DatabaseSync(':memory:'); buildSchema(raw); const db = new D1Adapter(raw);
    const pmRole = await makeRoleAndAssign(db, COMP_A, 'PM', U_DRIVER);
    insProject(raw, 'pA', COMP_A, 'P-A', 'active', 'cust-a', { total: 2, completed: 0 });
    await assignDriverForActivation(db, COMP_A, 'pA', { roleId: pmRole, userId: U_DRIVER, performedBy: U_DRIVER });
    // The driver ALSO personally owns an overdue activity on the same project.
    insTask(raw, 't1', COMP_A, 'pA', 'Own Task', { status: 'in_progress', assignedUser: U_DRIVER, assignedDept: DEPT_ENG, plannedFinish: nowMinus(3) });

    const ws = await getDriverWorkspace(db, COMP_A, U_DRIVER);
    expect(ws.is_project_driver).toBe(true);
    expect(ws.projects.map(p => p.project_id)).toEqual(['pA']);
    // Overdue work surfaces the driver's own overdue task (owner unchanged).
    expect(ws.overdue_work.map(w => w.task_id)).toContain('t1');
    expect(ws.overdue_work.find(w => w.task_id === 't1')!.owner_user_id).toBe(U_DRIVER);
    // Driver identity does NOT overwrite the activity owner: it is still U_DRIVER
    // because THAT user happens to be the assignee — driver-ness didn't set it.
  });
});

describe('Phase 4 — multiple projects portfolio', () => {
  it('a driver of many projects sees them all with per-project health/progress', async () => {
    const raw = new DatabaseSync(':memory:'); buildSchema(raw); const db = new D1Adapter(raw);
    const pmRole = await makeRoleAndAssign(db, COMP_A, 'PM', U_DRIVER);
    for (const [id, num, prog] of [['p1', 'P-1', 100], ['p2', 'P-2', 50], ['p3', 'P-3', 10], ['p4', 'P-4', 0]] as const) {
      insProject(raw, id, COMP_A, num, 'active', 'cust-a', { progress: prog as number, total: 4, completed: 0 });
      await assignDriverForActivation(db, COMP_A, id, { roleId: pmRole, userId: U_DRIVER, performedBy: U_DRIVER });
    }
    const projects = await getDriverProjects(db, COMP_A, U_DRIVER);
    expect(projects.length).toBe(4);
    expect(projects.every(p => typeof p.health === 'string')).toBe(true);
    const ws = await getDriverWorkspace(db, COMP_A, U_DRIVER);
    expect(ws.summary.active_projects).toBe(4);
  });
});

describe('Phase 4 — project status (active vs planning)', () => {
  let raw: DatabaseSync; let db: any; let pmRole: string;
  beforeEach(async () => {
    raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw);
    pmRole = await makeRoleAndAssign(db, COMP_A, 'PM', U_DRIVER);
  });

  it('active projects appear in the active portfolio', async () => {
    insProject(raw, 'p1', COMP_A, 'P-1', 'active', 'cust-a');
    await assignDriverForActivation(db, COMP_A, 'p1', { roleId: pmRole, userId: U_DRIVER, performedBy: U_DRIVER });
    const ws = await getDriverWorkspace(db, COMP_A, U_DRIVER);
    expect(ws.projects.map(p => p.project_id)).toEqual(['p1']);
    expect(ws.planning_projects.length).toBe(0);
  });

  it('planning projects are surfaced SEPARATELY and never as active; detection stays false when planning-only', async () => {
    insProject(raw, 'p-plan', COMP_A, 'P-PLAN', 'planning', 'cust-a');
    raw.exec(`UPDATE projects SET project_driver_role_id='${pmRole}', project_driver_user_id='${U_DRIVER}' WHERE id='p-plan'`);

    expect(await isProjectDriver(db, COMP_A, U_DRIVER)).toBe(false);
    const planning = await getDriverPlanningProjects(db, COMP_A, U_DRIVER);
    expect(planning.map(p => p.project_id)).toEqual(['p-plan']);

    const ws = await getDriverWorkspace(db, COMP_A, U_DRIVER);
    expect(ws.is_project_driver).toBe(false);         // planning-only ≠ driver
    expect(ws.projects.length).toBe(0);               // not in active portfolio
    expect(ws.planning_projects.map(p => p.project_id)).toEqual(['p-plan']); // surfaced separately
    expect(ws.summary.planning_projects).toBe(1);
  });

  it('on_hold / completed projects do not appear in the active portfolio', async () => {
    insProject(raw, 'p-hold', COMP_A, 'P-HOLD', 'on_hold', 'cust-a');
    insProject(raw, 'p-done', COMP_A, 'P-DONE', 'completed', 'cust-a');
    raw.exec(`UPDATE projects SET project_driver_user_id='${U_DRIVER}' WHERE id IN ('p-hold','p-done')`);
    expect(await isProjectDriver(db, COMP_A, U_DRIVER)).toBe(false);
    expect((await getDriverProjects(db, COMP_A, U_DRIVER)).length).toBe(0);
  });
});

describe('Phase 4 — RFQ independence', () => {
  it('changing the RFQ intended driver does NOT change Project Driver workspace membership', async () => {
    const raw = new DatabaseSync(':memory:'); buildSchema(raw); const db = new D1Adapter(raw);
    const pmRole = await makeRoleAndAssign(db, COMP_A, 'PM', U_DRIVER);
    const otherRole = await makeRoleAndAssign(db, COMP_A, 'Other', U_DRIVER2);
    insProject(raw, 'pA', COMP_A, 'P-A', 'active', 'cust-a');
    insRfq(raw, 'rfq1', COMP_A, 'pA', U_EXEC, 'won');
    await assignDriverForActivation(db, COMP_A, 'pA', { roleId: pmRole, userId: U_DRIVER, performedBy: U_DRIVER });

    // Set the RFQ intended driver to a DIFFERENT person.
    await assignRfqIntendedDriver(db, COMP_A, 'rfq1', { roleId: otherRole, userId: U_DRIVER2, performedBy: U_DRIVER });
    const intended = await getRfqIntendedDriver(db, COMP_A, 'rfq1');
    expect(intended.user_id).toBe(U_DRIVER2);

    // Workspace membership follows ONLY the authoritative project driver.
    expect((await getDriverProjects(db, COMP_A, U_DRIVER)).map(p => p.project_id)).toEqual(['pA']);
    expect((await getDriverProjects(db, COMP_A, U_DRIVER2)).length).toBe(0); // RFQ intent gives NO membership
  });
});

describe('Phase 4 — team ownership invariant', () => {
  it('changing the Project Driver does NOT change project_team_mappings', async () => {
    const raw = new DatabaseSync(':memory:'); buildSchema(raw); const db = new D1Adapter(raw);
    const rOld = await makeRoleAndAssign(db, COMP_A, 'PM', U_DRIVER);
    const rNew = await makeRoleAndAssign(db, COMP_A, 'Engineer', U_NEWDRIVER);
    insProject(raw, 'pA', COMP_A, 'P-A', 'active', 'cust-a');
    insTeamMapping(raw, 'ptm1', COMP_A, 'pA', DEPT_ENG, U_DEPTOWNER);
    await assignDriverForActivation(db, COMP_A, 'pA', { roleId: rOld, userId: U_DRIVER, performedBy: U_DRIVER });

    await reassignProjectDriver(db, COMP_A, 'pA', { roleId: rNew, userId: U_NEWDRIVER, performedBy: U_DRIVER, reason: 'Handover' });

    const ptm = raw.prepare(`SELECT primary_owner_id FROM project_team_mappings WHERE id='ptm1'`).get() as any;
    expect(ptm.primary_owner_id).toBe(U_DEPTOWNER); // unchanged
    // Department status still shows the ORIGINAL team owner under the NEW driver.
    const deptStatus = await getDriverDepartmentStatus(db, COMP_A, U_NEWDRIVER);
    expect(deptStatus.find(d => d.department_id === DEPT_ENG)!.primary_owner_id).toBe(U_DEPTOWNER);
  });
});

describe('Phase 4 — activity ownership invariant', () => {
  it('changing the Project Driver does NOT change activity assignees', async () => {
    const raw = new DatabaseSync(':memory:'); buildSchema(raw); const db = new D1Adapter(raw);
    const rOld = await makeRoleAndAssign(db, COMP_A, 'PM', U_DRIVER);
    const rNew = await makeRoleAndAssign(db, COMP_A, 'Engineer', U_NEWDRIVER);
    insProject(raw, 'pA', COMP_A, 'P-A', 'active', 'cust-a');
    insTask(raw, 't1', COMP_A, 'pA', 'Task', { status: 'in_progress', assignedUser: U_EXEC });
    await assignDriverForActivation(db, COMP_A, 'pA', { roleId: rOld, userId: U_DRIVER, performedBy: U_DRIVER });

    await reassignProjectDriver(db, COMP_A, 'pA', { roleId: rNew, userId: U_NEWDRIVER, performedBy: U_DRIVER, reason: 'Handover' });

    const t = raw.prepare(`SELECT assigned_user_id FROM project_tasks WHERE id='t1'`).get() as any;
    expect(t.assigned_user_id).toBe(U_EXEC); // owner is NOT the driver
  });
});

describe('Phase 4 — tenant isolation', () => {
  it('a driver never sees another company projects/tasks/risks/milestones', async () => {
    const raw = new DatabaseSync(':memory:'); buildSchema(raw); const db = new D1Adapter(raw);
    const rA = await makeRoleAndAssign(db, COMP_A, 'PM', U_DRIVER);
    // Company B project driven by a B user, with tasks/risks/milestones.
    insProject(raw, 'pB', COMP_B, 'P-B', 'active', 'cust-b');
    raw.exec(`UPDATE projects SET project_driver_user_id='${U_B_DRIVER}' WHERE id='pB'`);
    insTask(raw, 'tB', COMP_B, 'pB', 'B Task', { status: 'blocked', plannedFinish: nowMinus(2), isMilestone: 1 });
    insRisk(raw, 'rB', COMP_B, 'pB', 'task', 'tB', 'high', 'overdue_task', 'B risk');

    // Company A project driven by U_DRIVER.
    insProject(raw, 'pA', COMP_A, 'P-A', 'active', 'cust-a');
    await assignDriverForActivation(db, COMP_A, 'pA', { roleId: rA, userId: U_DRIVER, performedBy: U_DRIVER });

    // Same user id existing in company A must never pull company B data.
    const ws = await getDriverWorkspace(db, COMP_A, U_DRIVER);
    expect(ws.projects.every(p => p.project_id === 'pA')).toBe(true);
    // A cross-tenant driver id queried under company A sees nothing.
    expect((await getDriverProjects(db, COMP_A, U_B_DRIVER)).length).toBe(0);
    expect((await getDriverMilestones(db, COMP_A, U_B_DRIVER)).length).toBe(0);
    expect((await getDriverRisks(db, COMP_A, U_B_DRIVER)).length).toBe(0);
    expect((await getDriverBlockedWork(db, COMP_A, U_B_DRIVER)).length).toBe(0);
  });
});

describe('Phase 4 — widget/data correctness', () => {
  let raw: DatabaseSync; let db: any; let pmRole: string;
  beforeEach(async () => {
    raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw);
    pmRole = await makeRoleAndAssign(db, COMP_A, 'PM', U_DRIVER);
    insProject(raw, 'pA', COMP_A, 'P-A', 'active', 'cust-a', { progress: 40, total: 6, completed: 2, deadline: nowPlus(10) });
    await assignDriverForActivation(db, COMP_A, 'pA', { roleId: pmRole, userId: U_DRIVER, performedBy: U_DRIVER });
    // 2 overdue tasks (1 assigned to exec, 1 to deptowner), 1 blocked, 1 upcoming milestone, 1 overdue milestone.
    insTask(raw, 'ov1', COMP_A, 'pA', 'Overdue 1', { status: 'in_progress', assignedUser: U_EXEC, assignedDept: DEPT_ENG, plannedFinish: nowMinus(5) });
    insTask(raw, 'ov2', COMP_A, 'pA', 'Overdue 2', { status: 'not_started', assignedUser: U_DEPTOWNER, assignedDept: DEPT_QA, plannedFinish: nowMinus(1) });
    insTask(raw, 'bl1', COMP_A, 'pA', 'Blocked 1', { status: 'blocked', assignedUser: U_EXEC, assignedDept: DEPT_ENG, description: 'Waiting on supplier' });
    insTask(raw, 'ms1', COMP_A, 'pA', 'Upcoming MS', { status: 'not_started', isMilestone: 1, plannedFinish: nowPlus(5) });
    insTask(raw, 'ms2', COMP_A, 'pA', 'Overdue MS', { status: 'in_progress', isMilestone: 1, plannedFinish: nowMinus(2) });
    insTask(raw, 'done', COMP_A, 'pA', 'Done', { status: 'completed', plannedFinish: nowMinus(20), actualFinish: nowMinus(21) });
    // 2 risks.
    insRisk(raw, 'rk1', COMP_A, 'pA', 'task', 'ov1', 'high', 'overdue_task', 'Task overdue');
    insRisk(raw, 'rk2', COMP_A, 'pA', 'task', 'bl1', 'critical', 'blocked_task', 'Task blocked');
    // Team mappings for 2 departments.
    insTeamMapping(raw, 'ptm-eng', COMP_A, 'pA', DEPT_ENG, U_DEPTOWNER);
    insTeamMapping(raw, 'ptm-qa', COMP_A, 'pA', DEPT_QA, U_DEPTOWNER);
  });

  it('overdue work matches underlying overdue non-done tasks; owner preserved', async () => {
    const overdue = await getDriverOverdueWork(db, COMP_A, U_DRIVER);
    expect(overdue.map(w => w.task_id).sort()).toEqual(['ov1', 'ov2']);
    const ov1 = overdue.find(w => w.task_id === 'ov1')!;
    expect(ov1.owner_user_id).toBe(U_EXEC);
    expect(ov1.days_overdue).toBe(5);
    expect(ov1.department).toBe('Engineering');
  });

  it('blocked work matches blocked tasks with reason + owner', async () => {
    const blocked = await getDriverBlockedWork(db, COMP_A, U_DRIVER);
    expect(blocked.map(w => w.task_id)).toEqual(['bl1']);
    expect(blocked[0].reason).toBe('Waiting on supplier');
    expect(blocked[0].owner_user_id).toBe(U_EXEC);
  });

  it('milestones split into upcoming vs overdue, excluding done', async () => {
    const ms = await getDriverMilestones(db, COMP_A, U_DRIVER);
    expect(ms.map(m => m.task_id).sort()).toEqual(['ms1', 'ms2']);
    expect(ms.find(m => m.task_id === 'ms2')!.is_overdue).toBe(true);
    expect(ms.find(m => m.task_id === 'ms1')!.is_overdue).toBe(false);
  });

  it('risks match active risk records (from the canonical engine), highest severity first', async () => {
    const risks = await getDriverRisks(db, COMP_A, U_DRIVER);
    expect(risks.length).toBe(2);
    expect(risks[0].risk_level).toBe('critical'); // sorted severity desc
    expect(risks.map(r => r.risk_level).sort()).toEqual(['critical', 'high']);
  });

  it('department status reflects overdue/blocked per department with correct rollup', async () => {
    const depts = await getDriverDepartmentStatus(db, COMP_A, U_DRIVER);
    const eng = depts.find(d => d.department_id === DEPT_ENG)!;
    const qa = depts.find(d => d.department_id === DEPT_QA)!;
    // Engineering has a blocked task → blocked. QA has an overdue task → at_risk.
    expect(eng.status).toBe('blocked');
    expect(qa.status).toBe('at_risk');
    expect(eng.blocked_tasks).toBe(1);
    expect(qa.overdue_tasks).toBe(1);
  });

  it('full workspace summary KPIs match the composition', async () => {
    const ws = await getDriverWorkspace(db, COMP_A, U_DRIVER);
    expect(ws.is_project_driver).toBe(true);
    expect(ws.summary.active_projects).toBe(1);
    expect(ws.summary.overdue_projects).toBe(1);   // pA has overdue tasks
    expect(ws.summary.blocked_projects).toBe(1);   // pA has a blocked task
    expect(ws.summary.upcoming_milestones).toBe(1);
    expect(ws.summary.overdue_milestones).toBe(1);
    expect(ws.summary.open_risks).toBe(2);
  });
});

describe('Phase 4 — empty composition for non-drivers', () => {
  it('returns is_project_driver=false with empty widgets when the user drives nothing', async () => {
    const raw = new DatabaseSync(':memory:'); buildSchema(raw); const db = new D1Adapter(raw);
    const ws = await getDriverWorkspace(db, COMP_A, U_EXEC);
    expect(ws.is_project_driver).toBe(false);
    expect(ws.projects.length).toBe(0);
    expect(ws.milestones.length).toBe(0);
    expect(ws.risks.length).toBe(0);
    expect(ws.summary.active_projects).toBe(0);
  });
});
