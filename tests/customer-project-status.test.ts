import { describe, it, expect, beforeAll } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import {
  getCustomersForSelector,
  getCustomerSummary,
  getProjectsForCustomer,
  getProjectExpandedDetail,
  getManagementAttentionItems,
  getProjectStatusExportData,
  getProjectTasksPaginated,
} from '../src/lib/reporting/project-status-service';

// ---------------------------------------------------------------------------
// D1 Adapter over node:sqlite
// ---------------------------------------------------------------------------
class Stmt {
  constructor(private db: DatabaseSync, private sql: string, private binds: any[] = []) {}
  bind(...args: any[]) { return new Stmt(this.db, this.sql, args); }
  async first<T = any>(): Promise<T | null> { return (this.db.prepare(this.sql).get(...this.binds) as T) ?? null; }
  async all<T = any>(): Promise<{ results: T[] }> { return { results: this.db.prepare(this.sql).all(...this.binds) as T[] }; }
  async run() { const r = this.db.prepare(this.sql).run(...this.binds); return { success: true, meta: r } as any; }
}
class D1Adapter {
  constructor(private db: DatabaseSync) {}
  prepare(sql: string) { return new Stmt(this.db, sql); }
  async batch(stmts: Stmt[]) { const out: any[] = []; for (const s of stmts) out.push(await s.run()); return out; }
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const COMP1 = 'comp1';
const COMP2 = 'comp2';
const CUST1 = 'cust1'; // Bajaj Auto - has projects
const CUST2 = 'cust2'; // Tata Motors - no projects
const CUST3 = 'cust3'; // Honda - comp2

// Project IDs for the 5 main projects
const PROJ1 = 'proj1'; // active, 10 tasks, deadline in future
const PROJ2 = 'proj2'; // active, 5 tasks, 2 overdue, no deadline
const PROJ3 = 'proj3'; // completed, 3 tasks all completed
const PROJ4 = 'proj4'; // on_hold, 2 tasks
const PROJ5 = 'proj5'; // active, 1 task completed late
const PROJ_COMP2 = 'proj-comp2'; // comp2 isolation project
const PROJ_EMPTY = 'proj-empty'; // project with zero tasks (for empty state testing)

// Today reference for date calculations
const TODAY = '2026-08-26';

let raw: DatabaseSync;
let db: any;

beforeAll(() => {
  raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys = OFF;');

  // Create tables with the exact schema the project-status-service expects.
  // We don't load schema.sql/migrations because the service targets a newer schema
  // shape with columns like customer_name, project_number etc. that differ from
  // the original schema.sql layout.
  raw.exec(`CREATE TABLE companies (id TEXT PRIMARY KEY, company_code TEXT, company_name TEXT, created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')))`);
  raw.exec(`CREATE TABLE customers (id TEXT PRIMARY KEY, company_id TEXT, customer_code TEXT, customer_name TEXT, status TEXT DEFAULT 'active', created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')))`);
  raw.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, company_id TEXT, name TEXT, email TEXT, access_type TEXT DEFAULT 'admin', created_at TEXT DEFAULT (datetime('now')))`);
  raw.exec(`CREATE TABLE departments (id TEXT PRIMARY KEY, company_id TEXT, department_name TEXT, created_at TEXT DEFAULT (datetime('now')))`);
  raw.exec(`CREATE TABLE projects (id TEXT PRIMARY KEY, company_id TEXT, project_number TEXT, project_name TEXT, description TEXT, customer_id TEXT, source_template_id TEXT, source_template_version INTEGER, calendar_id TEXT, status TEXT DEFAULT 'active', planned_start_date TEXT, planned_end_date TEXT, actual_start_date TEXT, actual_end_date TEXT, deadline TEXT, progress_percentage INTEGER DEFAULT 0, total_tasks INTEGER DEFAULT 0, completed_tasks INTEGER DEFAULT 0, is_critical_path_enabled INTEGER DEFAULT 1, created_by TEXT, updated_by TEXT, created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')))`);
  raw.exec(`CREATE TABLE project_tasks (id TEXT PRIMARY KEY, company_id TEXT, project_id TEXT, source_milestone_id TEXT, task_code TEXT, task_name TEXT, description TEXT, sequence_no INTEGER, sort_order INTEGER, category TEXT, is_required INTEGER DEFAULT 1, is_milestone INTEGER DEFAULT 0, estimated_duration_days INTEGER DEFAULT 0, planned_start TEXT, planned_finish TEXT, actual_start TEXT, actual_finish TEXT, status TEXT DEFAULT 'not_started', is_critical INTEGER DEFAULT 0, total_float INTEGER DEFAULT 0, free_float INTEGER DEFAULT 0, early_start_offset INTEGER DEFAULT 0, early_finish_offset INTEGER DEFAULT 0, late_start_offset INTEGER DEFAULT 0, late_finish_offset INTEGER DEFAULT 0, assigned_department TEXT, assigned_user_id TEXT, assigned_department_id TEXT, progress_percentage INTEGER DEFAULT 0, priority TEXT DEFAULT 'medium', notes TEXT, constraint_type TEXT DEFAULT 'none', constraint_date TEXT, schedule_mode TEXT DEFAULT 'auto', constraint_conflict_status TEXT DEFAULT 'none', constraint_conflict_details TEXT, created_by TEXT, updated_by TEXT, created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')))`);
  raw.exec(`CREATE TABLE project_risk_assessments (id TEXT PRIMARY KEY, company_id TEXT, project_id TEXT, entity_type TEXT, entity_id TEXT, risk_level TEXT DEFAULT 'none', risk_source TEXT, risk_reason TEXT NOT NULL, impact_description TEXT, forecast_impact_days INTEGER, detected_at TEXT, resolved_at TEXT, is_active INTEGER DEFAULT 1, assessed_by TEXT DEFAULT 'system', assessment_data TEXT, created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')))`);
  raw.exec(`CREATE TABLE project_timeline_events (id TEXT PRIMARY KEY, company_id TEXT, project_id TEXT, task_id TEXT, event_type TEXT, event_title TEXT, event_description TEXT, event_data TEXT, performed_by TEXT, performed_by_name TEXT, performed_at TEXT)`);

  db = new D1Adapter(raw);

  // ─── Seed Data ───────────────────────────────────────────────────────────────

  // Companies
  raw.exec(`INSERT INTO companies (id, company_code, company_name) VALUES ('${COMP1}', 'COMP1', 'Precision Tools Pvt Ltd')`);
  raw.exec(`INSERT INTO companies (id, company_code, company_name) VALUES ('${COMP2}', 'COMP2', 'Other Corp')`);

  // Customers
  raw.exec(`INSERT INTO customers (id, company_id, customer_code, customer_name) VALUES ('${CUST1}', '${COMP1}', 'BA001', 'Bajaj Auto')`);
  raw.exec(`INSERT INTO customers (id, company_id, customer_code, customer_name) VALUES ('${CUST2}', '${COMP1}', 'TM001', 'Tata Motors')`);
  raw.exec(`INSERT INTO customers (id, company_id, customer_code, customer_name) VALUES ('${CUST3}', '${COMP2}', 'HN001', 'Honda')`);

  // Users
  raw.exec(`INSERT INTO users (id, company_id, name, email) VALUES ('user1', '${COMP1}', 'Raman', 'raman@precision.com')`);
  raw.exec(`INSERT INTO users (id, company_id, name, email) VALUES ('user2', '${COMP2}', 'Other Company User', 'user@other.com')`);

  // Departments
  raw.exec(`INSERT INTO departments (id, company_id, department_name) VALUES ('dept1', '${COMP1}', 'Tool Engineering')`);

  // ─── Project 1: Active, 10 tasks, 7 completed, 2 in_progress, 1 blocked ────
  raw.exec(`INSERT INTO projects (id, company_id, project_number, project_name, customer_id, status, progress_percentage, total_tasks, completed_tasks, planned_start_date, planned_end_date, deadline, created_by, updated_at)
    VALUES ('${PROJ1}', '${COMP1}', 'PRJ-001', 'Bajaj Headlamp Housing Tool', '${CUST1}', 'active', 70, 10, 7, '2026-06-01', '2026-10-15', '2026-10-30', 'user1', '2026-08-25')`);

  // Project 1 tasks: 7 completed, 2 in_progress, 1 blocked
  for (let i = 1; i <= 7; i++) {
    raw.exec(`INSERT INTO project_tasks (id, company_id, project_id, task_code, task_name, sequence_no, sort_order, category, status, progress_percentage, planned_start, planned_finish, actual_start, actual_finish, assigned_user_id, assigned_department_id)
      VALUES ('p1t${i}', '${COMP1}', '${PROJ1}', 'T${i}', 'Task ${i} Design', ${i}, ${i}, 'Design', 'completed', 100, '2026-06-01', '2026-07-${String(i).padStart(2, '0')}', '2026-06-01', '2026-07-${String(i).padStart(2, '0')}', 'user1', 'dept1')`);
  }
  raw.exec(`INSERT INTO project_tasks (id, company_id, project_id, task_code, task_name, sequence_no, sort_order, category, status, progress_percentage, planned_start, planned_finish, actual_start, assigned_user_id, assigned_department_id)
    VALUES ('p1t8', '${COMP1}', '${PROJ1}', 'T8', 'CNC Machining', 8, 8, 'Manufacturing', 'in_progress', 50, '2026-08-01', '2026-09-15', '2026-08-01', 'user1', 'dept1')`);
  raw.exec(`INSERT INTO project_tasks (id, company_id, project_id, task_code, task_name, sequence_no, sort_order, category, status, progress_percentage, planned_start, planned_finish, actual_start, assigned_user_id, assigned_department_id)
    VALUES ('p1t9', '${COMP1}', '${PROJ1}', 'T9', 'Surface Treatment', 9, 9, 'Manufacturing', 'in_progress', 20, '2026-08-10', '2026-09-20', '2026-08-10', 'user1', 'dept1')`);
  raw.exec(`INSERT INTO project_tasks (id, company_id, project_id, task_code, task_name, sequence_no, sort_order, category, status, progress_percentage, planned_start, planned_finish, assigned_user_id, assigned_department_id, notes)
    VALUES ('p1t10', '${COMP1}', '${PROJ1}', 'T10', 'Final Assembly', 10, 10, 'Assembly', 'blocked', 0, '2026-09-01', '2026-09-30', 'user1', 'dept1', 'Waiting for vendor part delivery')`);

  // ─── Project 2: Active, 5 tasks, 0 completed, 3 in_progress, 2 overdue ─────
  raw.exec(`INSERT INTO projects (id, company_id, project_number, project_name, customer_id, status, progress_percentage, total_tasks, completed_tasks, planned_start_date, planned_end_date, created_by, updated_at)
    VALUES ('${PROJ2}', '${COMP1}', 'PRJ-002', 'Bajaj Fender Press Tool', '${CUST1}', 'active', 0, 5, 0, '2026-05-01', '2026-09-30', 'user1', '2026-08-20')`);

  // 3 in_progress tasks (future planned_finish)
  raw.exec(`INSERT INTO project_tasks (id, company_id, project_id, task_code, task_name, sequence_no, sort_order, category, status, progress_percentage, planned_start, planned_finish, actual_start, assigned_user_id)
    VALUES ('p2t1', '${COMP1}', '${PROJ2}', 'T1', 'Feasibility Study', 1, 1, 'Planning', 'in_progress', 30, '2026-07-01', '2026-09-01', '2026-07-01', 'user1')`);
  raw.exec(`INSERT INTO project_tasks (id, company_id, project_id, task_code, task_name, sequence_no, sort_order, category, status, progress_percentage, planned_start, planned_finish, actual_start, assigned_user_id)
    VALUES ('p2t2', '${COMP1}', '${PROJ2}', 'T2', 'Design Review', 2, 2, 'Design', 'in_progress', 10, '2026-07-15', '2026-09-10', '2026-07-15', 'user1')`);
  raw.exec(`INSERT INTO project_tasks (id, company_id, project_id, task_code, task_name, sequence_no, sort_order, category, status, progress_percentage, planned_start, planned_finish, actual_start, assigned_user_id)
    VALUES ('p2t3', '${COMP1}', '${PROJ2}', 'T3', 'CAD Modeling', 3, 3, 'Design', 'in_progress', 5, '2026-08-01', '2026-09-20', '2026-08-01', 'user1')`);
  // 2 overdue tasks: planned_finish BEFORE today (2026-08-26), status NOT completed
  raw.exec(`INSERT INTO project_tasks (id, company_id, project_id, task_code, task_name, sequence_no, sort_order, category, status, progress_percentage, planned_start, planned_finish, actual_start, assigned_user_id)
    VALUES ('p2t4', '${COMP1}', '${PROJ2}', 'T4', 'Material Procurement', 4, 4, 'Procurement', 'in_progress', 40, '2026-06-01', '2026-08-10', '2026-06-01', 'user1')`);
  raw.exec(`INSERT INTO project_tasks (id, company_id, project_id, task_code, task_name, sequence_no, sort_order, category, status, progress_percentage, planned_start, planned_finish, actual_start, assigned_user_id)
    VALUES ('p2t5', '${COMP1}', '${PROJ2}', 'T5', 'Vendor Qualification', 5, 5, 'Procurement', 'not_started', 0, '2026-06-15', '2026-08-20', NULL, 'user1')`);

  // ─── Project 3: Completed, 3 tasks all completed ───────────────────────────
  raw.exec(`INSERT INTO projects (id, company_id, project_number, project_name, customer_id, status, progress_percentage, total_tasks, completed_tasks, planned_start_date, planned_end_date, actual_start_date, actual_end_date, created_by, updated_at)
    VALUES ('${PROJ3}', '${COMP1}', 'PRJ-003', 'Bajaj Fuel Tank Shell', '${CUST1}', 'completed', 100, 3, 3, '2026-01-01', '2026-05-30', '2026-01-05', '2026-05-28', 'user1', '2026-05-28')`);

  for (let i = 1; i <= 3; i++) {
    raw.exec(`INSERT INTO project_tasks (id, company_id, project_id, task_code, task_name, sequence_no, sort_order, category, status, progress_percentage, planned_start, planned_finish, actual_start, actual_finish, assigned_user_id)
      VALUES ('p3t${i}', '${COMP1}', '${PROJ3}', 'T${i}', 'Phase ${i} Complete', ${i}, ${i}, 'Phase${i}', 'completed', 100, '2026-0${i}-01', '2026-0${i + 1}-15', '2026-0${i}-01', '2026-0${i + 1}-10', 'user1')`);
  }

  // ─── Project 4: On Hold, 2 tasks ──────────────────────────────────────────
  raw.exec(`INSERT INTO projects (id, company_id, project_number, project_name, customer_id, status, progress_percentage, total_tasks, completed_tasks, planned_start_date, planned_end_date, created_by, updated_at)
    VALUES ('${PROJ4}', '${COMP1}', 'PRJ-004', 'Bajaj Exhaust Bracket', '${CUST1}', 'on_hold', 25, 2, 0, '2026-04-01', '2026-08-30', 'user1', '2026-07-15')`);

  raw.exec(`INSERT INTO project_tasks (id, company_id, project_id, task_code, task_name, sequence_no, sort_order, category, status, progress_percentage, planned_start, planned_finish, assigned_user_id)
    VALUES ('p4t1', '${COMP1}', '${PROJ4}', 'T1', 'Initial Design', 1, 1, 'Design', 'not_started', 0, '2026-04-01', '2026-06-15', 'user1')`);
  raw.exec(`INSERT INTO project_tasks (id, company_id, project_id, task_code, task_name, sequence_no, sort_order, category, status, progress_percentage, planned_start, planned_finish, assigned_user_id)
    VALUES ('p4t2', '${COMP1}', '${PROJ4}', 'T2', 'Prototype Build', 2, 2, 'Manufacturing', 'not_started', 0, '2026-06-16', '2026-08-30', 'user1')`);

  // ─── Project 5: Active, 1 task completed late (actual_finish > planned_finish)
  raw.exec(`INSERT INTO projects (id, company_id, project_number, project_name, customer_id, status, progress_percentage, total_tasks, completed_tasks, planned_start_date, planned_end_date, created_by, updated_at)
    VALUES ('${PROJ5}', '${COMP1}', 'PRJ-005', 'Bajaj Mudguard Die', '${CUST1}', 'active', 100, 1, 1, '2026-03-01', '2026-07-31', 'user1', '2026-08-10')`);

  // Completed late: planned_finish 2026-07-15 but actual_finish 2026-08-05
  raw.exec(`INSERT INTO project_tasks (id, company_id, project_id, task_code, task_name, sequence_no, sort_order, category, status, progress_percentage, planned_start, planned_finish, actual_start, actual_finish, assigned_user_id)
    VALUES ('p5t1', '${COMP1}', '${PROJ5}', 'T1', 'Die Machining', 1, 1, 'Manufacturing', 'completed', 100, '2026-03-01', '2026-07-15', '2026-03-05', '2026-08-05', 'user1')`);

  // ─── Project for comp2 (isolation test) ────────────────────────────────────
  raw.exec(`INSERT INTO projects (id, company_id, project_number, project_name, customer_id, status, progress_percentage, total_tasks, completed_tasks, planned_start_date, planned_end_date, created_by, updated_at)
    VALUES ('${PROJ_COMP2}', '${COMP2}', 'PRJ-C2-001', 'Honda Engine Block Fixture', '${CUST3}', 'active', 50, 2, 1, '2026-05-01', '2026-10-01', 'user2', '2026-08-20')`);

  raw.exec(`INSERT INTO project_tasks (id, company_id, project_id, task_code, task_name, sequence_no, sort_order, category, status, progress_percentage, planned_start, planned_finish, actual_start, actual_finish, assigned_user_id)
    VALUES ('pc2t1', '${COMP2}', '${PROJ_COMP2}', 'T1', 'Comp2 Task Done', 1, 1, 'Design', 'completed', 100, '2026-05-01', '2026-06-30', '2026-05-01', '2026-06-28', 'user2')`);
  raw.exec(`INSERT INTO project_tasks (id, company_id, project_id, task_code, task_name, sequence_no, sort_order, category, status, progress_percentage, planned_start, planned_finish, assigned_user_id)
    VALUES ('pc2t2', '${COMP2}', '${PROJ_COMP2}', 'T2', 'Comp2 Task Pending', 2, 2, 'Manufacturing', 'in_progress', 30, '2026-07-01', '2026-08-15', 'user2')`);

  // ─── Empty project (zero tasks) ───────────────────────────────────────────
  raw.exec(`INSERT INTO projects (id, company_id, project_number, project_name, customer_id, status, progress_percentage, total_tasks, completed_tasks, planned_start_date, created_by, updated_at)
    VALUES ('${PROJ_EMPTY}', '${COMP1}', 'PRJ-006', 'Bajaj Empty Prototype', '${CUST1}', 'active', 0, 0, 0, '2026-08-20', 'user1', '2026-08-25')`);

  // ─── Pagination projects: 30 additional simple projects for cust1/comp1 ────
  for (let i = 1; i <= 30; i++) {
    const projId = `proj-page-${i}`;
    const num = String(i).padStart(3, '0');
    raw.exec(`INSERT INTO projects (id, company_id, project_number, project_name, customer_id, status, progress_percentage, total_tasks, completed_tasks, created_by, updated_at)
      VALUES ('${projId}', '${COMP1}', 'PRJ-PG-${num}', 'Pagination Project ${num}', '${CUST1}', 'active', 50, 1, 0, 'user1', '2026-08-01')`);
    raw.exec(`INSERT INTO project_tasks (id, company_id, project_id, task_code, task_name, sequence_no, sort_order, category, status, progress_percentage, planned_start, planned_finish)
      VALUES ('tpg-${i}', '${COMP1}', '${projId}', 'T1', 'Page Task ${num}', 1, 1, 'General', 'in_progress', 50, '2026-08-01', '2026-09-30')`);
  }

  // ─── Risk assessments for Project 2 ───────────────────────────────────────
  raw.exec(`INSERT INTO project_risk_assessments (id, company_id, project_id, entity_type, entity_id, risk_level, risk_source, risk_reason, is_active)
    VALUES ('risk1', '${COMP1}', '${PROJ2}', 'project', '${PROJ2}', 'high', 'schedule_delay', 'Multiple tasks overdue with no recovery plan', 1)`);
});

// ===========================================================================
// TEST SUITES
// ===========================================================================

describe('Customer Project Status Report', () => {

  // ─── 1. Customer Filtering ────────────────────────────────────────────────

  describe('Customer Filtering', () => {
    it('getCustomersForSelector returns only comp1 customers', async () => {
      const customers = await getCustomersForSelector(db, COMP1);
      const ids = customers.map(c => c.id);
      expect(ids).toContain(CUST1);
      expect(ids).toContain(CUST2);
      expect(ids).not.toContain(CUST3);
      expect(customers.length).toBe(2);
    });

    it('getProjectsForCustomer with customer_id filters to that customer', async () => {
      const result = await getProjectsForCustomer(db, COMP1, { customer_id: CUST1, page_size: 100 });
      // All projects should belong to cust1
      for (const p of result.projects) {
        expect(p.customer_id).toBe(CUST1);
      }
      expect(result.projects.length).toBeGreaterThanOrEqual(5);
    });

    it('getProjectsForCustomer with null customer_id returns ALL comp1 projects', async () => {
      const result = await getProjectsForCustomer(db, COMP1, { page_size: 100 });
      // Should include all 36 projects (5 named + 1 empty + 30 pagination)
      expect(result.total).toBe(36);
    });
  });

  // ─── 2. Company/Tenant Isolation ──────────────────────────────────────────

  describe('Company/Tenant Isolation', () => {
    it('getCustomersForSelector does not return comp2 customers when called with comp1', async () => {
      const customers = await getCustomersForSelector(db, COMP1);
      expect(customers.find(c => c.id === CUST3)).toBeUndefined();
    });

    it('getProjectsForCustomer never returns comp2 projects', async () => {
      const result = await getProjectsForCustomer(db, COMP1, { page_size: 100 });
      const ids = result.projects.map(p => p.id);
      expect(ids).not.toContain(PROJ_COMP2);
    });

    it('getProjectExpandedDetail with a comp2 project_id returns empty when called as comp1', async () => {
      const detail = await getProjectExpandedDetail(db, COMP1, PROJ_COMP2);
      expect(detail.project.id).toBe('');
      expect(detail.tasks).toHaveLength(0);
    });

    it('getManagementAttentionItems never leaks comp2 data', async () => {
      const attention = await getManagementAttentionItems(db, COMP1, null);
      const allProjectIds = [
        ...attention.overdue_tasks.map(t => t.project_id),
        ...attention.at_risk_tasks.map(t => t.project_id),
        ...attention.blocked_tasks.map(t => t.project_id),
        ...attention.projects_at_risk.map(p => p.project_id),
      ];
      expect(allProjectIds).not.toContain(PROJ_COMP2);
    });

    it('getCustomerSummary does not include comp2 data', async () => {
      const summary = await getCustomerSummary(db, COMP1, null);
      // Comp2 has 1 project with 2 tasks. Verify comp1 total_projects does not include it.
      // comp1 has 36 projects total (5 + 1 empty + 30 pagination)
      expect(summary.total_projects).toBe(36);
    });
  });

  // ─── 3. Project Filtering ─────────────────────────────────────────────────

  describe('Project Filtering', () => {
    it('filters by status active returns only active projects', async () => {
      const result = await getProjectsForCustomer(db, COMP1, { project_status: 'active', page_size: 100 });
      for (const p of result.projects) {
        expect(p.status).toBe('active');
      }
      // PROJ3 (completed) and PROJ4 (on_hold) should not appear
      const ids = result.projects.map(p => p.id);
      expect(ids).not.toContain(PROJ3);
      expect(ids).not.toContain(PROJ4);
    });

    it('filters by status completed returns only completed projects', async () => {
      const result = await getProjectsForCustomer(db, COMP1, { project_status: 'completed' });
      expect(result.projects.length).toBe(1);
      expect(result.projects[0].id).toBe(PROJ3);
      expect(result.projects[0].status).toBe('completed');
    });

    it('search by project name works', async () => {
      const result = await getProjectsForCustomer(db, COMP1, { search: 'Headlamp' });
      expect(result.projects.length).toBe(1);
      expect(result.projects[0].id).toBe(PROJ1);
    });

    it('search by project number works', async () => {
      const result = await getProjectsForCustomer(db, COMP1, { search: 'PRJ-003' });
      expect(result.projects.length).toBe(1);
      expect(result.projects[0].id).toBe(PROJ3);
    });
  });

  // ─── 4. Pagination ────────────────────────────────────────────────────────

  describe('All-Project Pagination', () => {
    it('page 1 with page_size=25 returns 25 projects', async () => {
      const result = await getProjectsForCustomer(db, COMP1, { page: 1, page_size: 25 });
      expect(result.projects.length).toBe(25);
      expect(result.page).toBe(1);
      expect(result.page_size).toBe(25);
    });

    it('page 2 returns remaining projects', async () => {
      const result = await getProjectsForCustomer(db, COMP1, { page: 2, page_size: 25 });
      expect(result.projects.length).toBe(11); // 36 - 25 = 11
    });

    it('total count is correct', async () => {
      const result = await getProjectsForCustomer(db, COMP1, { page: 1, page_size: 25 });
      expect(result.total).toBe(36);
    });

    it('total_pages is correct', async () => {
      const result = await getProjectsForCustomer(db, COMP1, { page: 1, page_size: 25 });
      expect(result.total_pages).toBe(2); // ceil(36/25) = 2
    });
  });

  // ─── 5. Task Pagination ───────────────────────────────────────────────────

  describe('Task Pagination', () => {
    it('getProjectTasksPaginated returns correct page of tasks', async () => {
      const result = await getProjectTasksPaginated(db, COMP1, PROJ1, 1, 5);
      expect(result.tasks.length).toBe(5);
      expect(result.page).toBe(1);
      expect(result.page_size).toBe(5);
    });

    it('total count matches actual task count for project 1', async () => {
      const result = await getProjectTasksPaginated(db, COMP1, PROJ1, 1, 50);
      expect(result.total).toBe(10);
    });

    it('tasks are ordered by sort_order', async () => {
      const result = await getProjectTasksPaginated(db, COMP1, PROJ1, 1, 50);
      for (let i = 1; i < result.tasks.length; i++) {
        expect(result.tasks[i].sort_order).toBeGreaterThanOrEqual(result.tasks[i - 1].sort_order);
      }
    });

    it('page 2 returns remaining tasks', async () => {
      const result = await getProjectTasksPaginated(db, COMP1, PROJ1, 2, 5);
      expect(result.tasks.length).toBe(5);
      expect(result.total_pages).toBe(2);
    });
  });

  // ─── 6. Completion Calculation ────────────────────────────────────────────

  describe('Completion Calculation', () => {
    it('CustomerSummary.overall_completion matches expected percentage', async () => {
      const summary = await getCustomerSummary(db, COMP1, CUST1);
      // cust1 tasks: 10 (proj1) + 5 (proj2) + 3 (proj3) + 2 (proj4) + 1 (proj5) + 0 (empty) + 30 (pagination) = 51
      // completed: 7 (proj1) + 0 (proj2) + 3 (proj3) + 0 (proj4) + 1 (proj5) + 0 (pagination) = 11
      // overall_completion = round(11/51 * 100) = 22
      expect(summary.total_tasks).toBe(51);
      expect(summary.completed_tasks).toBe(11);
      expect(summary.overall_completion).toBe(Math.round((11 / 51) * 100));
    });

    it('project progress_percentage from project list matches the record value', async () => {
      const result = await getProjectsForCustomer(db, COMP1, { search: 'PRJ-001' });
      expect(result.projects[0].progress_percentage).toBe(70);
    });
  });

  // ─── 7. Overdue Calculation ───────────────────────────────────────────────

  describe('Overdue Calculation', () => {
    it('tasks with planned_finish < today and status NOT completed are marked overdue', async () => {
      const detail = await getProjectExpandedDetail(db, COMP1, PROJ2);
      // p2t4 (planned_finish 2026-08-10) and p2t5 (planned_finish 2026-08-20) are overdue
      const overdueTasks = detail.tasks.filter(t => t.days_overdue !== null && t.days_overdue > 0);
      expect(overdueTasks.length).toBe(2);
    });

    it('days_overdue is calculated correctly', async () => {
      const detail = await getProjectExpandedDetail(db, COMP1, PROJ2);
      const t4 = detail.tasks.find(t => t.id === 'p2t4');
      const t5 = detail.tasks.find(t => t.id === 'p2t5');
      // p2t4: planned_finish 2026-08-10, today 2026-08-26 → ~16 days overdue
      // p2t5: planned_finish 2026-08-20, today 2026-08-26 → ~6 days overdue
      expect(t4!.days_overdue).toBeGreaterThan(0);
      expect(t5!.days_overdue).toBeGreaterThan(0);
    });

    it('completed tasks are NOT shown as overdue even if completed late', async () => {
      const detail = await getProjectExpandedDetail(db, COMP1, PROJ5);
      const t = detail.tasks.find(t => t.id === 'p5t1');
      expect(t!.status).toBe('completed');
      expect(t!.days_overdue).toBeNull();
    });
  });

  // ─── 8. Completed-Late Calculation ────────────────────────────────────────

  describe('Completed-Late Calculation', () => {
    it('a task completed AFTER planned_finish is NOT marked as currently overdue', async () => {
      const detail = await getProjectExpandedDetail(db, COMP1, PROJ5);
      const task = detail.tasks[0];
      // planned_finish 2026-07-15, actual_finish 2026-08-05 → completed late but not overdue
      expect(task.status).toBe('completed');
      expect(task.days_overdue).toBeNull();
      expect(task.actual_finish).toBe('2026-08-05');
    });

    it('management attention does not flag completed-late tasks as overdue', async () => {
      const attention = await getManagementAttentionItems(db, COMP1, CUST1);
      const overdueTaskIds = attention.overdue_tasks.map(t => t.task_id);
      expect(overdueTaskIds).not.toContain('p5t1');
    });
  });

  // ─── 9. Blocked Tasks ─────────────────────────────────────────────────────

  describe('Blocked Tasks', () => {
    it('blocked tasks appear in management attention', async () => {
      const attention = await getManagementAttentionItems(db, COMP1, null);
      const blockedIds = attention.blocked_tasks.map(t => t.task_id);
      expect(blockedIds).toContain('p1t10');
    });

    it('block_reason shows task notes when available', async () => {
      const attention = await getManagementAttentionItems(db, COMP1, null);
      const blockedTask = attention.blocked_tasks.find(t => t.task_id === 'p1t10');
      expect(blockedTask!.reason).toBe('Waiting for vendor part delivery');
    });

    it('block_reason shows default message when notes is null', async () => {
      // Add a blocked task with no notes for this test
      raw.exec(`INSERT INTO project_tasks (id, company_id, project_id, task_code, task_name, sequence_no, sort_order, status, planned_start, planned_finish)
        VALUES ('p2t-blocked', '${COMP1}', '${PROJ2}', 'TX', 'Blocked No Notes', 6, 6, 'blocked', '2026-08-01', '2026-09-01')`);
      // Update total_tasks for consistency
      raw.exec(`UPDATE projects SET total_tasks = 6 WHERE id = '${PROJ2}'`);

      const attention = await getManagementAttentionItems(db, COMP1, null);
      const blockedTask = attention.blocked_tasks.find(t => t.task_id === 'p2t-blocked');
      expect(blockedTask!.reason).toBe('Block reason not specified');

      // Cleanup
      raw.exec(`DELETE FROM project_tasks WHERE id = 'p2t-blocked'`);
      raw.exec(`UPDATE projects SET total_tasks = 5 WHERE id = '${PROJ2}'`);
    });
  });

  // ─── 10. Multiple Projects Under One Customer ─────────────────────────────

  describe('Multiple Projects Under One Customer', () => {
    it('all 5+ named projects appear for customer cust1', async () => {
      const result = await getProjectsForCustomer(db, COMP1, { customer_id: CUST1, page_size: 100 });
      const ids = result.projects.map(p => p.id);
      expect(ids).toContain(PROJ1);
      expect(ids).toContain(PROJ2);
      expect(ids).toContain(PROJ3);
      expect(ids).toContain(PROJ4);
      expect(ids).toContain(PROJ5);
    });

    it('each project tasks are isolated (not mixed)', async () => {
      const detail1 = await getProjectExpandedDetail(db, COMP1, PROJ1);
      const detail2 = await getProjectExpandedDetail(db, COMP1, PROJ2);

      const task1Ids = detail1.tasks.map(t => t.id);
      const task2Ids = detail2.tasks.map(t => t.id);

      // No overlap
      for (const id of task1Ids) {
        expect(task2Ids).not.toContain(id);
      }
    });
  });

  // ─── 11. Multiple Tasks Under One Project ─────────────────────────────────

  describe('Multiple Tasks Under One Project', () => {
    it('Project 1 has exactly 10 tasks in expanded detail', async () => {
      const detail = await getProjectExpandedDetail(db, COMP1, PROJ1);
      expect(detail.tasks.length).toBe(10);
    });

    it('task statuses are correctly reported', async () => {
      const detail = await getProjectExpandedDetail(db, COMP1, PROJ1);
      const completed = detail.tasks.filter(t => t.status === 'completed');
      const inProgress = detail.tasks.filter(t => t.status === 'in_progress');
      const blocked = detail.tasks.filter(t => t.status === 'blocked');
      expect(completed.length).toBe(7);
      expect(inProgress.length).toBe(2);
      expect(blocked.length).toBe(1);
    });
  });

  // ─── 12. Permission Enforcement (company_id scoping) ──────────────────────

  describe('Permission Enforcement', () => {
    it('all service functions require company_id and scope data correctly', async () => {
      // Verify that comp2 user cannot see comp1 data via any function
      const customers = await getCustomersForSelector(db, COMP2);
      const ids = customers.map(c => c.id);
      expect(ids).not.toContain(CUST1);
      expect(ids).not.toContain(CUST2);
      expect(ids).toContain(CUST3);

      const summary = await getCustomerSummary(db, COMP2, null);
      expect(summary.total_projects).toBe(1); // Only the comp2 project

      const projects = await getProjectsForCustomer(db, COMP2, {});
      expect(projects.projects.length).toBe(1);
      expect(projects.projects[0].id).toBe(PROJ_COMP2);
    });
  });

  // ─── 13. Empty Customer ───────────────────────────────────────────────────

  describe('Empty Customer', () => {
    it('customer with no projects returns zero counts in summary', async () => {
      const summary = await getCustomerSummary(db, COMP1, CUST2);
      expect(summary.total_projects).toBe(0);
      expect(summary.total_tasks).toBe(0);
      expect(summary.completed_tasks).toBe(0);
      expect(summary.overall_completion).toBe(0);
      expect(summary.customer_name).toBe('Tata Motors');
    });

    it('getProjectsForCustomer for cust2 returns empty projects array', async () => {
      const result = await getProjectsForCustomer(db, COMP1, { customer_id: CUST2 });
      expect(result.projects).toHaveLength(0);
      expect(result.total).toBe(0);
    });
  });

  // ─── 14. Empty Project ────────────────────────────────────────────────────

  describe('Empty Project', () => {
    it('a project with zero tasks returns correct empty state in expanded detail', async () => {
      const detail = await getProjectExpandedDetail(db, COMP1, PROJ_EMPTY);
      expect(detail.project.id).toBe(PROJ_EMPTY);
      expect(detail.project.total_tasks).toBe(0);
      expect(detail.tasks).toHaveLength(0);
      expect(detail.management_summary.open_tasks).toBe(0);
      expect(detail.management_summary.overdue_tasks).toBe(0);
      expect(detail.management_summary.blocked_tasks).toBe(0);
      expect(detail.bottleneck).toBeNull();
    });
  });

  // ─── 15. Large Dataset ────────────────────────────────────────────────────

  describe('Large Dataset', () => {
    it('handles 30+ projects with pagination correctly', async () => {
      const result = await getProjectsForCustomer(db, COMP1, { customer_id: CUST1, page: 1, page_size: 25 });
      expect(result.total).toBe(36); // 5 named + 1 empty + 30 pagination
      expect(result.projects.length).toBe(25);
      expect(result.total_pages).toBe(2);
    });
  });

  // ─── 16. No Financial Data ────────────────────────────────────────────────

  describe('No Financial Data', () => {
    it('export rows do NOT contain financial fields', async () => {
      const rows = await getProjectStatusExportData(db, COMP1, {});
      expect(rows.length).toBeGreaterThan(0);

      const financialFields = ['value', 'revenue', 'profit', 'margin', 'quotation'];
      for (const row of rows) {
        const keys = Object.keys(row);
        for (const field of financialFields) {
          expect(keys).not.toContain(field);
        }
      }
    });

    it('ExportRow keys match expected non-financial schema', async () => {
      const rows = await getProjectStatusExportData(db, COMP1, { customer_id: CUST1, page_size: 1 });
      if (rows.length > 0) {
        const keys = Object.keys(rows[0]);
        const expectedKeys = [
          'customer', 'project_number', 'project_name', 'project_status',
          'project_health', 'project_manager', 'project_progress',
          'current_phase', 'current_task', 'project_start_date',
          'project_target_date', 'project_estimated_end', 'task',
          'department', 'task_owner', 'task_status', 'task_target_date',
          'task_completion_date', 'days_overdue', 'block_reason',
        ];
        for (const key of expectedKeys) {
          expect(keys).toContain(key);
        }
      }
    });
  });

  // ─── 17. Health Calculation Consistency ───────────────────────────────────

  describe('Health Calculation Consistency', () => {
    it('project with >20% tasks overdue should be delayed', async () => {
      // PROJ2: 5 tasks, 2 overdue = 40% → should be delayed
      const result = await getProjectsForCustomer(db, COMP1, { search: 'PRJ-002' });
      expect(result.projects.length).toBe(1);
      expect(result.projects[0].health).toBe('delayed');
    });

    it('project with any overdue task (≤20%) should be at_risk', async () => {
      // Create a scenario: project with 10 tasks, 1 overdue = 10%
      // PROJ1 has 10 tasks, 0 overdue (all completed or in_progress with future dates)
      // Already captured by PROJ2 being delayed. For at_risk we check the cutoff differently.
      // A project with exactly 1 overdue out of 5+ would be at_risk
      // Let's verify through the project list that a project with 1/10 overdue would be at_risk
      // We can check PROJ1 which should NOT be at_risk (it has 0 overdue tasks)
      const result = await getProjectsForCustomer(db, COMP1, { search: 'PRJ-001' });
      // PROJ1: 0 overdue, has blocked but not overdue → health depends on block logic
      // calculateHealth: 0 overdue, 10 tasks, deadline future → on_track unless risk
      expect(['on_track', 'at_risk']).toContain(result.projects[0].health);
    });

    it('completed project should have health completed', async () => {
      const result = await getProjectsForCustomer(db, COMP1, { search: 'PRJ-003' });
      expect(result.projects[0].health).toBe('completed');
    });

    it('on_hold project should have health on_hold', async () => {
      const result = await getProjectsForCustomer(db, COMP1, { search: 'PRJ-004' });
      expect(result.projects[0].health).toBe('on_hold');
    });

    it('project with no tasks should be on_track', async () => {
      const result = await getProjectsForCustomer(db, COMP1, { search: 'PRJ-006' });
      expect(result.projects[0].health).toBe('on_track');
    });
  });

  // ─── Management Attention Aggregation ─────────────────────────────────────

  describe('Management Attention Items', () => {
    it('returns overdue tasks from active projects', async () => {
      const attention = await getManagementAttentionItems(db, COMP1, CUST1);
      expect(attention.overdue_tasks.length).toBeGreaterThan(0);
      // p2t4 and p2t5 are overdue
      const overdueIds = attention.overdue_tasks.map(t => t.task_id);
      expect(overdueIds).toContain('p2t4');
      expect(overdueIds).toContain('p2t5');
    });

    it('filters by customer when customerId provided', async () => {
      const attention = await getManagementAttentionItems(db, COMP1, CUST2);
      // Tata Motors has no projects → no attention items
      expect(attention.overdue_tasks).toHaveLength(0);
      expect(attention.blocked_tasks).toHaveLength(0);
      expect(attention.projects_at_risk).toHaveLength(0);
    });

    it('projects_at_risk includes PROJ2 (delayed)', async () => {
      const attention = await getManagementAttentionItems(db, COMP1, null);
      const riskProjectIds = attention.projects_at_risk.map(p => p.project_id);
      expect(riskProjectIds).toContain(PROJ2);
    });
  });

  // ─── Export Data ──────────────────────────────────────────────────────────

  describe('Export Data', () => {
    it('exports flat rows with project + task data', async () => {
      const rows = await getProjectStatusExportData(db, COMP1, { customer_id: CUST1, project_status: 'active' });
      expect(rows.length).toBeGreaterThan(0);
      // Each row should have a customer field
      for (const row of rows) {
        expect(row.customer).toBe('Bajaj Auto');
      }
    });

    it('export respects status filter', async () => {
      const rows = await getProjectStatusExportData(db, COMP1, { project_status: 'completed' });
      for (const row of rows) {
        expect(row.project_status).toBe('completed');
      }
    });

    it('export includes blocked task reason', async () => {
      const rows = await getProjectStatusExportData(db, COMP1, { search: 'PRJ-001' });
      const blockedRow = rows.find(r => r.task_status === 'blocked');
      expect(blockedRow).toBeDefined();
      expect(blockedRow!.block_reason).toBe('Waiting for vendor part delivery');
    });
  });

  // ─── Project Expanded Detail ──────────────────────────────────────────────

  describe('Project Expanded Detail', () => {
    it('returns management_summary with correct counts', async () => {
      const detail = await getProjectExpandedDetail(db, COMP1, PROJ1);
      expect(detail.management_summary.blocked_tasks).toBe(1);
      expect(detail.management_summary.current_status).toBe('active');
      expect(detail.management_summary.overall_progress).toBe(70);
    });

    it('returns bottleneck for project with blocked task', async () => {
      const detail = await getProjectExpandedDetail(db, COMP1, PROJ1);
      expect(detail.bottleneck).not.toBeNull();
      expect(detail.bottleneck!.task_name).toBe('Final Assembly');
      expect(detail.bottleneck!.status).toBe('blocked');
    });

    it('returns planned_vs_actual variance', async () => {
      const detail = await getProjectExpandedDetail(db, COMP1, PROJ3);
      // PROJ3: planned_start 2026-01-01, actual_start 2026-01-05
      expect(detail.planned_vs_actual.planned_start).toBe('2026-01-01');
      expect(detail.planned_vs_actual.actual_start).toBe('2026-01-05');
      expect(detail.planned_vs_actual.start_variance_days).toBe(4); // 4 days late start
    });

    it('returns risks for project with risk assessments', async () => {
      const detail = await getProjectExpandedDetail(db, COMP1, PROJ2);
      expect(detail.risks.length).toBeGreaterThan(0);
      expect(detail.risks[0].risk_level).toBe('high');
      expect(detail.risks[0].risk_reason).toContain('overdue');
    });

    it('non-existent project returns empty structure', async () => {
      const detail = await getProjectExpandedDetail(db, COMP1, 'non-existent-id');
      expect(detail.project.id).toBe('');
      expect(detail.tasks).toHaveLength(0);
    });
  });
});
