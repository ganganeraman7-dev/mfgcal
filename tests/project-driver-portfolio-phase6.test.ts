/**
 * Project Lead Portfolio & Management Oversight — Phase 6 tests
 * ============================================================
 * Verifies the Phase 6 PORTFOLIO rollups (driver/lead-scoped) and the company-
 * wide MANAGEMENT project portfolio oversight, both composed inside the existing
 * generic My Work workspace. "Project Lead" is the user-facing name for the
 * existing Project Driver record (projects.project_driver_user_id) — Phase 6
 * reuses that single authoritative field, the canonical health engine, and the
 * canonical risk engine. No second ownership model, no new access_type.
 *
 * Drives the REAL services:
 *   - src/lib/project-portfolio-service.ts       (Project Lead portfolio)
 *   - src/lib/management-portfolio-service.ts     (management project oversight)
 *   - src/lib/project-driver-service.ts           (Phase 0/2/3 driver writes)
 * against real migrations 121/127/128 via a node:sqlite D1 adapter (same harness
 * shape as the Phase 3/4 suites).
 *
 * Coverage (roadmap §14):
 *   - Portfolio scope: lead sees ONLY projects they lead (active-scoped).
 *   - Multiple projects: portfolio KPIs aggregate across all led projects.
 *   - Lead reassignment: after A→B, A loses portfolio, B gains it.
 *   - Empty portfolio: non-lead gets is_project_lead=false, empty widgets.
 *   - Active vs planning/completed: only active counted as portfolio.
 *   - Project health distribution (reuses canonical health engine).
 *   - Milestone performance: upcoming / overdue / recently completed.
 *   - Risks/issues: severity counts from canonical risk engine.
 *   - Overdue / blocked activity rollups.
 *   - Department/workstream performance aggregated across the portfolio.
 *   - Customer → Project rollups (with RFQ counts, Project-First).
 *   - Management scope: company-wide, gated by isManagementUser.
 *   - Project Lead ≠ Management (a lead who is not mgmt gets NO oversight).
 *   - Project Lead ≠ RFQ Owner / Dept Owner / Activity Owner (invariants).
 *   - Cross-tenant isolation: company B data never appears for company A.
 *   - Multiple compositions: a user can be both lead + management.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import {
  getProjectLeadPortfolio,
  getRecentlyCompletedMilestones,
  getDepartmentPerformance,
  getCustomerRollups,
} from '../src/lib/project-portfolio-service';
import { getManagementPortfolio } from '../src/lib/management-portfolio-service';
import { getDriverProjects, getDriverRisks } from '../src/lib/project-driver-workspace-service';
import {
  assignDriverForActivation,
  reassignProjectDriver,
} from '../src/lib/project-driver-service';
import { createCompanyRole, assignUserRole } from '../src/lib/role-model';

// ── D1 adapter over node:sqlite (same shape as the Phase 3/4 harness) ──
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
const U_LEAD = 'u-lead';         // A: authoritative Project Lead of active projects
const U_LEAD2 = 'u-lead2';       // A: a second lead (dynamic separation)
const U_NEWLEAD = 'u-newlead';   // A: reassignment target
const U_EXEC = 'u-exec';         // A: pure executor (activity owner, not a lead)
const U_DEPTOWNER = 'u-deptowner';// A: department/team owner (must stay owner)
const U_MGR = 'u-mgr';           // A: management user
const U_B_LEAD = 'u-b-lead';     // B: cross-tenant lead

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
            VALUES ('${id}','${company}','${number}','${number} name','${status}',${customerId ? `'${customerId}'` : 'NULL'},${progress},${total},${completed},${deadline ? `'${deadline}'` : 'NULL'},'${U_LEAD}','${U_LEAD}')`);
}
function insTask(raw: DatabaseSync, id: string, company: string, projectId: string, name: string, opts: {
  status?: string; assignedUser?: string | null; assignedDept?: string | null; plannedFinish?: string | null; actualFinish?: string | null; isMilestone?: number; description?: string | null;
} = {}) {
  const { status = 'not_started', assignedUser = null, assignedDept = null, plannedFinish = null, actualFinish = null, isMilestone = 0, description = null } = opts;
  raw.exec(`INSERT INTO project_tasks (id, company_id, project_id, task_code, task_name, description, sequence_no, sort_order, is_milestone, status, assigned_user_id, assigned_department_id, planned_finish, actual_finish, created_by, updated_by)
            VALUES ('${id}','${company}','${projectId}','${id}','${name}',${description ? `'${description}'` : 'NULL'},1,1,${isMilestone},'${status}',${assignedUser ? `'${assignedUser}'` : 'NULL'},${assignedDept ? `'${assignedDept}'` : 'NULL'},${plannedFinish ? `'${plannedFinish}'` : 'NULL'},${actualFinish ? `'${actualFinish}'` : 'NULL'},'${U_LEAD}','${U_LEAD}')`);
}
function insTeamMapping(raw: DatabaseSync, id: string, company: string, projectId: string, deptId: string, ownerId: string) {
  raw.exec(`INSERT INTO project_team_mappings (id, company_id, project_id, department_id, primary_owner_id)
            VALUES ('${id}','${company}','${projectId}','${deptId}','${ownerId}')`);
}
function insRisk(raw: DatabaseSync, id: string, company: string, projectId: string, entityType: string, entityId: string, level: string, source: string, reason: string) {
  raw.exec(`INSERT INTO project_risk_assessments (id, company_id, project_id, entity_type, entity_id, risk_level, risk_source, risk_reason, is_active, assessed_by)
            VALUES ('${id}','${company}','${projectId}','${entityType}','${entityId}','${level}','${source}','${reason}',1,'${U_LEAD}')`);
}
function insRfq(raw: DatabaseSync, id: string, company: string, projectId: string | null, owner: string, status = 'won') {
  raw.exec(`INSERT INTO rfqs (id, company_id, project_id, user_id, rfq_number, status)
            VALUES ('${id}','${company}',${projectId ? `'${projectId}'` : 'NULL'},'${owner}','${id}-num','${status}')`);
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
  raw.exec(`INSERT INTO customers (id, company_id, company_name) VALUES ('cust-a','${COMP_A}','Acme Co'), ('cust-a2','${COMP_A}','Zenith Ltd'), ('cust-b','${COMP_B}','Beta Co')`);
  raw.exec(`INSERT INTO departments (id, company_id, department_name) VALUES ('${DEPT_ENG}','${COMP_A}','Engineering'), ('${DEPT_QA}','${COMP_A}','Quality')`);
  insUser(raw, U_LEAD, COMP_A, 'Deepa', 'Rao');
  insUser(raw, U_LEAD2, COMP_A, 'Vikram', 'Singh');
  insUser(raw, U_NEWLEAD, COMP_A, 'Anita', 'Kumar');
  insUser(raw, U_EXEC, COMP_A, 'Ravi', 'Menon');
  insUser(raw, U_DEPTOWNER, COMP_A, 'Sneha', 'Iyer');
  insUser(raw, U_MGR, COMP_A, 'Manoj', 'Gupta');
  insUser(raw, U_B_LEAD, COMP_B, 'Bob', 'Baker');
}

async function makeRoleAndAssign(db: any, company: string, roleName: string, userId: string): Promise<string> {
  const roleId = await createCompanyRole(db, company, { name: roleName, role_category: 'coordinator', compat_access_type: null });
  await assignUserRole(db, company, userId, roleId, true);
  return roleId;
}

// Management user fixture (session-shaped). isManagementUser reads access_type.
function mgmtUser(companyId = COMP_A, id = U_MGR) {
  return { id, company_id: companyId, access_type: 'management' } as any;
}
function nonMgmtUser(companyId = COMP_A, id = U_LEAD) {
  return { id, company_id: companyId, access_type: 'product_development' } as any;
}

// ─────────────────────────────────────────────────────────────────────────────

describe('Phase 6 — Project Lead portfolio scope & detection', () => {
  let raw: DatabaseSync; let db: any; let pmRole: string;
  beforeEach(async () => {
    raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw);
    pmRole = await makeRoleAndAssign(db, COMP_A, 'Project Manager', U_LEAD);
  });

  it('non-lead gets is_project_lead=false and empty portfolio', async () => {
    const portfolio = await getProjectLeadPortfolio(db, COMP_A, U_EXEC);
    expect(portfolio.is_project_lead).toBe(false);
    expect(portfolio.kpis.active_projects).toBe(0);
    expect(portfolio.projects).toEqual([]);
    expect(portfolio.customer_rollups).toEqual([]);
    expect(portfolio.department_performance).toEqual([]);
  });

  it('lead of one active project sees a portfolio of exactly that project', async () => {
    insProject(raw, 'p1', COMP_A, 'P-001', 'active', 'cust-a', { progress: 40, total: 5, completed: 2 });
    await assignDriverForActivation(db, COMP_A, 'p1', { roleId: pmRole, userId: U_LEAD, performedBy: U_LEAD });

    const portfolio = await getProjectLeadPortfolio(db, COMP_A, U_LEAD);
    expect(portfolio.is_project_lead).toBe(true);
    expect(portfolio.kpis.active_projects).toBe(1);
    expect(portfolio.projects.map(p => p.project_id)).toEqual(['p1']);
  });

  it('lead sees ONLY projects they lead, not another lead\'s projects', async () => {
    await makeRoleAndAssign(db, COMP_A, 'Program Lead', U_LEAD2);
    insProject(raw, 'p1', COMP_A, 'P-001', 'active', 'cust-a');
    insProject(raw, 'p2', COMP_A, 'P-002', 'active', 'cust-a');
    await assignDriverForActivation(db, COMP_A, 'p1', { roleId: pmRole, userId: U_LEAD, performedBy: U_LEAD });
    const role2 = await makeRoleAndAssign(db, COMP_A, 'PM2', U_LEAD2);
    await assignDriverForActivation(db, COMP_A, 'p2', { roleId: role2, userId: U_LEAD2, performedBy: U_LEAD2 });

    const a = await getProjectLeadPortfolio(db, COMP_A, U_LEAD);
    const b = await getProjectLeadPortfolio(db, COMP_A, U_LEAD2);
    expect(a.projects.map(p => p.project_id)).toEqual(['p1']);
    expect(b.projects.map(p => p.project_id)).toEqual(['p2']);
  });

  it('planning-only presence does NOT flip detection to true; active-only counts', async () => {
    insProject(raw, 'pp', COMP_A, 'P-PLAN', 'planning', 'cust-a');
    await assignDriverForActivation(db, COMP_A, 'pp', { roleId: pmRole, userId: U_LEAD, performedBy: U_LEAD });
    const portfolio = await getProjectLeadPortfolio(db, COMP_A, U_LEAD);
    expect(portfolio.is_project_lead).toBe(false);
    expect(portfolio.kpis.active_projects).toBe(0);
    expect(portfolio.kpis.planning_projects).toBe(1);
    expect(portfolio.planning_projects.map(p => p.project_id)).toEqual(['pp']);
  });

  it('completed projects are not part of the active portfolio', async () => {
    insProject(raw, 'p1', COMP_A, 'P-001', 'active', 'cust-a');
    insProject(raw, 'pc', COMP_A, 'P-DONE', 'completed', 'cust-a');
    await assignDriverForActivation(db, COMP_A, 'p1', { roleId: pmRole, userId: U_LEAD, performedBy: U_LEAD });
    // completed project driven by same lead (write directly since activation gates active)
    raw.exec(`UPDATE projects SET project_driver_user_id='${U_LEAD}', project_driver_role_id='${pmRole}' WHERE id='pc'`);
    const portfolio = await getProjectLeadPortfolio(db, COMP_A, U_LEAD);
    expect(portfolio.projects.map(p => p.project_id)).toEqual(['p1']);
    expect(portfolio.kpis.active_projects).toBe(1);
  });
});

describe('Phase 6 — portfolio KPIs, health distribution, milestones, risks', () => {
  let raw: DatabaseSync; let db: any; let pmRole: string;
  beforeEach(async () => {
    raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw);
    pmRole = await makeRoleAndAssign(db, COMP_A, 'Project Manager', U_LEAD);
  });

  it('aggregates KPIs across multiple led projects (overdue, blocked, risks)', async () => {
    insProject(raw, 'p1', COMP_A, 'P-001', 'active', 'cust-a', { progress: 50, total: 4, completed: 2 });
    insProject(raw, 'p2', COMP_A, 'P-002', 'active', 'cust-a2', { progress: 10, total: 6, completed: 0 });
    await assignDriverForActivation(db, COMP_A, 'p1', { roleId: pmRole, userId: U_LEAD, performedBy: U_LEAD });
    await assignDriverForActivation(db, COMP_A, 'p2', { roleId: pmRole, userId: U_LEAD, performedBy: U_LEAD });

    // p1: 1 overdue task, 1 blocked task
    insTask(raw, 't1', COMP_A, 'p1', 'Overdue A', { status: 'in_progress', plannedFinish: nowMinus(5) });
    insTask(raw, 't2', COMP_A, 'p1', 'Blocked A', { status: 'blocked' });
    // p2: 2 overdue tasks
    insTask(raw, 't3', COMP_A, 'p2', 'Overdue B1', { status: 'not_started', plannedFinish: nowMinus(3) });
    insTask(raw, 't4', COMP_A, 'p2', 'Overdue B2', { status: 'in_progress', plannedFinish: nowMinus(1) });
    // risks
    insRisk(raw, 'r1', COMP_A, 'p1', 'task', 't1', 'critical', 'overdue_task', 'Critical overdue');
    insRisk(raw, 'r2', COMP_A, 'p2', 'task', 't3', 'high', 'overdue_task', 'High overdue');

    const portfolio = await getProjectLeadPortfolio(db, COMP_A, U_LEAD);
    expect(portfolio.kpis.active_projects).toBe(2);
    expect(portfolio.kpis.overdue_activities).toBe(3);
    expect(portfolio.kpis.blocked_activities).toBe(1);
    expect(portfolio.kpis.open_risks).toBeGreaterThanOrEqual(2);
    expect(portfolio.kpis.critical_risks).toBeGreaterThanOrEqual(1);
    expect(portfolio.kpis.high_risks).toBeGreaterThanOrEqual(1);
    // task-weighted overall progress: (50*4 + 10*6)/10 = 26
    expect(portfolio.kpis.overall_progress).toBe(26);
  });

  it('health distribution reuses the canonical health engine bands', async () => {
    // healthy project (no overdue, high progress)
    insProject(raw, 'ph', COMP_A, 'P-OK', 'active', 'cust-a', { progress: 90, total: 2, completed: 2 });
    // delayed project (>20% overdue)
    insProject(raw, 'pd', COMP_A, 'P-BAD', 'active', 'cust-a', { progress: 20, total: 4, completed: 0 });
    await assignDriverForActivation(db, COMP_A, 'ph', { roleId: pmRole, userId: U_LEAD, performedBy: U_LEAD });
    await assignDriverForActivation(db, COMP_A, 'pd', { roleId: pmRole, userId: U_LEAD, performedBy: U_LEAD });
    insTask(raw, 'ok1', COMP_A, 'ph', 'done', { status: 'completed', plannedFinish: nowMinus(2), actualFinish: nowMinus(2) });
    insTask(raw, 'bad1', COMP_A, 'pd', 'od1', { status: 'in_progress', plannedFinish: nowMinus(5) });
    insTask(raw, 'bad2', COMP_A, 'pd', 'od2', { status: 'not_started', plannedFinish: nowMinus(4) });

    const portfolio = await getProjectLeadPortfolio(db, COMP_A, U_LEAD);
    const dist = portfolio.health_distribution;
    expect(dist.on_track + dist.at_risk + dist.delayed).toBe(2);
    expect(dist.delayed).toBeGreaterThanOrEqual(1); // pd has >20% overdue
  });

  it('milestone performance: upcoming, overdue, and recently completed', async () => {
    insProject(raw, 'p1', COMP_A, 'P-001', 'active', 'cust-a', { total: 5 });
    await assignDriverForActivation(db, COMP_A, 'p1', { roleId: pmRole, userId: U_LEAD, performedBy: U_LEAD });
    insTask(raw, 'm1', COMP_A, 'p1', 'Upcoming MS', { status: 'in_progress', plannedFinish: nowPlus(5), isMilestone: 1 });
    insTask(raw, 'm2', COMP_A, 'p1', 'Overdue MS', { status: 'not_started', plannedFinish: nowMinus(3), isMilestone: 1 });
    insTask(raw, 'm3', COMP_A, 'p1', 'Done OnTime', { status: 'completed', plannedFinish: nowMinus(4), actualFinish: nowMinus(5), isMilestone: 1 });
    insTask(raw, 'm4', COMP_A, 'p1', 'Done Late', { status: 'completed', plannedFinish: nowMinus(6), actualFinish: nowMinus(2), isMilestone: 1 });

    const portfolio = await getProjectLeadPortfolio(db, COMP_A, U_LEAD);
    const mp = portfolio.milestone_performance;
    expect(mp.upcoming_count).toBe(1);
    expect(mp.overdue_count).toBe(1);
    expect(mp.recently_completed_count).toBe(2);
    expect(mp.on_time_rate).toBe(50); // 1 of 2 on time

    const recent = await getRecentlyCompletedMilestones(db, COMP_A, U_LEAD);
    expect(recent.length).toBe(2);
    expect(recent.find(r => r.task_id === 'm3')?.on_time).toBe(true);
    expect(recent.find(r => r.task_id === 'm4')?.on_time).toBe(false);
  });

  it('risks are portfolio-wide and severity ordered (critical first)', async () => {
    insProject(raw, 'p1', COMP_A, 'P-001', 'active', 'cust-a', { total: 2 });
    await assignDriverForActivation(db, COMP_A, 'p1', { roleId: pmRole, userId: U_LEAD, performedBy: U_LEAD });
    insRisk(raw, 'r1', COMP_A, 'p1', 'project', 'p1', 'medium', 'schedule_overrun', 'Medium risk');
    insRisk(raw, 'r2', COMP_A, 'p1', 'project', 'p1', 'critical', 'critical_path_delay', 'Critical risk');
    const risks = await getDriverRisks(db, COMP_A, U_LEAD);
    expect(risks.length).toBeGreaterThanOrEqual(1);
    expect(risks[0].risk_level).toBe('critical');
  });
});

describe('Phase 6 — department performance & customer rollups', () => {
  let raw: DatabaseSync; let db: any; let pmRole: string;
  beforeEach(async () => {
    raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw);
    pmRole = await makeRoleAndAssign(db, COMP_A, 'Project Manager', U_LEAD);
  });

  it('aggregates department performance across the portfolio (one row per dept)', async () => {
    insProject(raw, 'p1', COMP_A, 'P-001', 'active', 'cust-a', { total: 2 });
    insProject(raw, 'p2', COMP_A, 'P-002', 'active', 'cust-a', { total: 2 });
    await assignDriverForActivation(db, COMP_A, 'p1', { roleId: pmRole, userId: U_LEAD, performedBy: U_LEAD });
    await assignDriverForActivation(db, COMP_A, 'p2', { roleId: pmRole, userId: U_LEAD, performedBy: U_LEAD });
    // Engineering appears in BOTH projects (owned by dept owner, not the lead)
    insTeamMapping(raw, 'tm1', COMP_A, 'p1', DEPT_ENG, U_DEPTOWNER);
    insTeamMapping(raw, 'tm2', COMP_A, 'p2', DEPT_ENG, U_DEPTOWNER);
    insTeamMapping(raw, 'tm3', COMP_A, 'p1', DEPT_QA, U_DEPTOWNER);
    // Engineering blocked in p1, overdue in p2
    insTask(raw, 't1', COMP_A, 'p1', 'Eng blocked', { status: 'blocked', assignedDept: DEPT_ENG });
    insTask(raw, 't2', COMP_A, 'p2', 'Eng overdue', { status: 'in_progress', assignedDept: DEPT_ENG, plannedFinish: nowMinus(2) });

    const perf = await getDepartmentPerformance(db, COMP_A, U_LEAD);
    const eng = perf.find(d => d.department_id === DEPT_ENG);
    expect(eng).toBeDefined();
    expect(eng!.project_count).toBe(2);      // aggregated across both projects
    expect(eng!.blocked_tasks).toBe(1);
    expect(eng!.overdue_tasks).toBe(1);
    expect(eng!.status).toBe('blocked');     // blocked dominates
    // Engineering is worst → sorted first
    expect(perf[0].department_id).toBe(DEPT_ENG);
  });

  it('customer rollups group projects by customer with RFQ counts (Project-First)', async () => {
    insProject(raw, 'p1', COMP_A, 'P-001', 'active', 'cust-a', { progress: 60, total: 5 });
    insProject(raw, 'p2', COMP_A, 'P-002', 'active', 'cust-a', { progress: 20, total: 5 });
    insProject(raw, 'p3', COMP_A, 'P-003', 'active', 'cust-a2', { progress: 30, total: 2 });
    for (const p of ['p1', 'p2', 'p3']) {
      await assignDriverForActivation(db, COMP_A, p, { roleId: pmRole, userId: U_LEAD, performedBy: U_LEAD });
    }
    // Project-First: Customer → Project → RFQ(s)
    insRfq(raw, 'rfq1', COMP_A, 'p1', U_EXEC);
    insRfq(raw, 'rfq2', COMP_A, 'p1', U_EXEC);
    insRfq(raw, 'rfq3', COMP_A, 'p3', U_EXEC);

    const projects = await getDriverProjects(db, COMP_A, U_LEAD);
    const risks = await getDriverRisks(db, COMP_A, U_LEAD);
    const rollups = await getCustomerRollups(db, COMP_A, U_LEAD, projects, risks);

    const acme = rollups.find(c => c.customer_id === 'cust-a');
    const zenith = rollups.find(c => c.customer_id === 'cust-a2');
    expect(acme).toBeDefined();
    expect(acme!.project_count).toBe(2);
    expect(acme!.rfq_count).toBe(2);          // 2 RFQs on p1
    expect(zenith!.project_count).toBe(1);
    expect(zenith!.rfq_count).toBe(1);
    // task-weighted progress for acme: (60*5 + 20*5)/10 = 40
    expect(acme!.overall_progress).toBe(40);
  });

  it('projects with no customer are grouped under a single null bucket', async () => {
    insProject(raw, 'p1', COMP_A, 'P-001', 'active', null, { progress: 10, total: 1 });
    await assignDriverForActivation(db, COMP_A, 'p1', { roleId: pmRole, userId: U_LEAD, performedBy: U_LEAD });
    const projects = await getDriverProjects(db, COMP_A, U_LEAD);
    const rollups = await getCustomerRollups(db, COMP_A, U_LEAD, projects, []);
    expect(rollups.length).toBe(1);
    expect(rollups[0].customer_id).toBeNull();
    expect(rollups[0].project_count).toBe(1);
  });
});

describe('Phase 6 — Project Lead reassignment visibility', () => {
  let raw: DatabaseSync; let db: any; let pmRole: string; let newRole: string;
  beforeEach(async () => {
    raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw);
    pmRole = await makeRoleAndAssign(db, COMP_A, 'Project Manager', U_LEAD);
    newRole = await makeRoleAndAssign(db, COMP_A, 'New Lead Role', U_NEWLEAD);
  });

  it('after reassignment A→B, A loses the project and B gains it', async () => {
    insProject(raw, 'p1', COMP_A, 'P-001', 'active', 'cust-a', { total: 1 });
    await assignDriverForActivation(db, COMP_A, 'p1', { roleId: pmRole, userId: U_LEAD, performedBy: U_LEAD });

    let a = await getProjectLeadPortfolio(db, COMP_A, U_LEAD);
    expect(a.is_project_lead).toBe(true);
    expect(a.projects.map(p => p.project_id)).toEqual(['p1']);

    await reassignProjectDriver(db, COMP_A, 'p1', {
      roleId: newRole, userId: U_NEWLEAD, performedBy: U_LEAD, reason: 'Handover to new lead',
    });

    a = await getProjectLeadPortfolio(db, COMP_A, U_LEAD);
    const b = await getProjectLeadPortfolio(db, COMP_A, U_NEWLEAD);
    expect(a.is_project_lead).toBe(false);
    expect(a.projects).toEqual([]);
    expect(b.is_project_lead).toBe(true);
    expect(b.projects.map(p => p.project_id)).toEqual(['p1']);
  });
});

describe('Phase 6 — Management project portfolio oversight', () => {
  let raw: DatabaseSync; let db: any; let pmRole: string;
  beforeEach(async () => {
    raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw);
    pmRole = await makeRoleAndAssign(db, COMP_A, 'Project Manager', U_LEAD);
  });

  it('management sees the company-wide project portfolio (all leads)', async () => {
    insProject(raw, 'p1', COMP_A, 'P-001', 'active', 'cust-a', { progress: 50, total: 4, completed: 2 });
    insProject(raw, 'p2', COMP_A, 'P-002', 'active', 'cust-a2', { progress: 10, total: 6 });
    await assignDriverForActivation(db, COMP_A, 'p1', { roleId: pmRole, userId: U_LEAD, performedBy: U_LEAD });
    await assignDriverForActivation(db, COMP_A, 'p2', { roleId: pmRole, userId: U_LEAD, performedBy: U_LEAD });
    insTask(raw, 't1', COMP_A, 'p2', 'Overdue', { status: 'in_progress', plannedFinish: nowMinus(3) });

    const mp = await getManagementPortfolio(db, mgmtUser());
    expect(mp.is_management).toBe(true);
    expect(mp.kpis.active_projects).toBe(2);
    expect(mp.kpis.project_leads).toBe(1);
    expect(mp.kpis.customers).toBe(2);
    expect(mp.kpis.overdue_activities).toBe(1);
    // at-risk / overdue alert lists carry the project lead name for drill-down
    const overdue = mp.overdue_projects.find(a => a.project_id === 'p2');
    expect(overdue).toBeDefined();
    expect(overdue!.project_lead_name).toBe('Deepa Rao');
  });

  it('a Project Lead who is NOT management gets NO management oversight (Lead ≠ Management)', async () => {
    insProject(raw, 'p1', COMP_A, 'P-001', 'active', 'cust-a', { total: 1 });
    await assignDriverForActivation(db, COMP_A, 'p1', { roleId: pmRole, userId: U_LEAD, performedBy: U_LEAD });

    // U_LEAD leads a project but is product_development (not management)
    const mp = await getManagementPortfolio(db, nonMgmtUser(COMP_A, U_LEAD));
    expect(mp.is_management).toBe(false);
    expect(mp.kpis.active_projects).toBe(0);
    expect(mp.at_risk_projects).toEqual([]);
    expect(mp.overdue_projects).toEqual([]);
  });

  it('management with no projects returns is_management=true, empty KPIs', async () => {
    const mp = await getManagementPortfolio(db, mgmtUser());
    expect(mp.is_management).toBe(true);
    expect(mp.kpis.total_projects).toBe(0);
  });

  it('company department performance aggregates across ALL company projects', async () => {
    insProject(raw, 'p1', COMP_A, 'P-001', 'active', 'cust-a', { total: 2 });
    insProject(raw, 'p2', COMP_A, 'P-002', 'active', 'cust-a2', { total: 2 });
    // led by two different leads — management still sees both
    const role2 = await makeRoleAndAssign(db, COMP_A, 'PM2', U_LEAD2);
    await assignDriverForActivation(db, COMP_A, 'p1', { roleId: pmRole, userId: U_LEAD, performedBy: U_LEAD });
    await assignDriverForActivation(db, COMP_A, 'p2', { roleId: role2, userId: U_LEAD2, performedBy: U_LEAD2 });
    insTeamMapping(raw, 'tm1', COMP_A, 'p1', DEPT_ENG, U_DEPTOWNER);
    insTeamMapping(raw, 'tm2', COMP_A, 'p2', DEPT_ENG, U_DEPTOWNER);
    insTask(raw, 't1', COMP_A, 'p1', 'Eng overdue', { status: 'in_progress', assignedDept: DEPT_ENG, plannedFinish: nowMinus(2) });

    const mp = await getManagementPortfolio(db, mgmtUser());
    const eng = mp.department_performance.find(d => d.department_id === DEPT_ENG);
    expect(eng).toBeDefined();
    expect(eng!.project_count).toBe(2);
    expect(eng!.overdue_tasks).toBe(1);
    expect(mp.kpis.project_leads).toBe(2);
  });
});

describe('Phase 6 — tenant isolation & ownership invariants', () => {
  let raw: DatabaseSync; let db: any; let pmRole: string; let bRole: string;
  beforeEach(async () => {
    raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw);
    pmRole = await makeRoleAndAssign(db, COMP_A, 'Project Manager', U_LEAD);
    bRole = await makeRoleAndAssign(db, COMP_B, 'B Manager', U_B_LEAD);
  });

  it('cross-company projects, risks, RFQs never appear in a lead portfolio', async () => {
    insProject(raw, 'pa', COMP_A, 'P-A', 'active', 'cust-a', { total: 1 });
    insProject(raw, 'pb', COMP_B, 'P-B', 'active', 'cust-b', { total: 1 });
    await assignDriverForActivation(db, COMP_A, 'pa', { roleId: pmRole, userId: U_LEAD, performedBy: U_LEAD });
    await assignDriverForActivation(db, COMP_B, 'pb', { roleId: bRole, userId: U_B_LEAD, performedBy: U_B_LEAD });
    insRisk(raw, 'rb', COMP_B, 'pb', 'project', 'pb', 'critical', 'schedule_overrun', 'B risk');
    insRfq(raw, 'rfqb', COMP_B, 'pb', U_B_LEAD);

    const a = await getProjectLeadPortfolio(db, COMP_A, U_LEAD);
    expect(a.projects.map(p => p.project_id)).toEqual(['pa']);
    expect(a.customer_rollups.every(c => c.customer_id !== 'cust-b')).toBe(true);
    // cross-tenant: even if U_LEAD id were reused in company B, scope is company A
    const crossScope = await getProjectLeadPortfolio(db, COMP_B, U_LEAD);
    expect(crossScope.is_project_lead).toBe(false);
  });

  it('management oversight is company-scoped (company B projects excluded for company A mgmt)', async () => {
    insProject(raw, 'pa', COMP_A, 'P-A', 'active', 'cust-a', { total: 1 });
    insProject(raw, 'pb', COMP_B, 'P-B', 'active', 'cust-b', { total: 1 });
    await assignDriverForActivation(db, COMP_A, 'pa', { roleId: pmRole, userId: U_LEAD, performedBy: U_LEAD });
    await assignDriverForActivation(db, COMP_B, 'pb', { roleId: bRole, userId: U_B_LEAD, performedBy: U_B_LEAD });

    const mp = await getManagementPortfolio(db, mgmtUser(COMP_A));
    expect(mp.kpis.total_projects).toBe(1);
    expect(mp.at_risk_projects.every(a => a.project_id !== 'pb')).toBe(true);
    expect(mp.overdue_projects.every(a => a.project_id !== 'pb')).toBe(true);
  });

  it('Lead ≠ RFQ Owner / Dept Owner / Activity Owner — portfolio does not change those', async () => {
    insProject(raw, 'p1', COMP_A, 'P-001', 'active', 'cust-a', { total: 2 });
    await assignDriverForActivation(db, COMP_A, 'p1', { roleId: pmRole, userId: U_LEAD, performedBy: U_LEAD });
    // dept owner is a DIFFERENT user; activity owner is a DIFFERENT user; RFQ owner too
    insTeamMapping(raw, 'tm1', COMP_A, 'p1', DEPT_ENG, U_DEPTOWNER);
    insTask(raw, 't1', COMP_A, 'p1', 'Owned by exec', { status: 'in_progress', assignedUser: U_EXEC, assignedDept: DEPT_ENG });
    insRfq(raw, 'rfq1', COMP_A, 'p1', U_EXEC);

    await getProjectLeadPortfolio(db, COMP_A, U_LEAD);

    // Invariants: the portfolio read must NOT have altered ownership records.
    const tm = raw.prepare(`SELECT primary_owner_id FROM project_team_mappings WHERE id='tm1'`).get() as any;
    const task = raw.prepare(`SELECT assigned_user_id FROM project_tasks WHERE id='t1'`).get() as any;
    const rfq = raw.prepare(`SELECT user_id FROM rfqs WHERE id='rfq1'`).get() as any;
    expect(tm.primary_owner_id).toBe(U_DEPTOWNER);   // dept owner unchanged
    expect(task.assigned_user_id).toBe(U_EXEC);       // activity owner unchanged
    expect(rfq.user_id).toBe(U_EXEC);                 // RFQ owner unchanged
    // And the lead is NOT auto-made owner of any of them.
    expect(tm.primary_owner_id).not.toBe(U_LEAD);
    expect(task.assigned_user_id).not.toBe(U_LEAD);
  });

  it('a user can be BOTH a Project Lead and Management (multiple compositions)', async () => {
    insProject(raw, 'p1', COMP_A, 'P-001', 'active', 'cust-a', { total: 1 });
    // Make the manager also lead a project.
    const mgrRole = await makeRoleAndAssign(db, COMP_A, 'Mgr Lead', U_MGR);
    await assignDriverForActivation(db, COMP_A, 'p1', { roleId: mgrRole, userId: U_MGR, performedBy: U_MGR });

    const portfolio = await getProjectLeadPortfolio(db, COMP_A, U_MGR);
    const oversight = await getManagementPortfolio(db, mgmtUser(COMP_A, U_MGR));
    expect(portfolio.is_project_lead).toBe(true);       // lead composition applies
    expect(oversight.is_management).toBe(true);          // AND management applies
    expect(portfolio.projects.map(p => p.project_id)).toEqual(['p1']);
    expect(oversight.kpis.active_projects).toBe(1);
  });
});
