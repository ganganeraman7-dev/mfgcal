import { describe, it, expect, beforeAll } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import * as XLSX from 'xlsx';
import { generateProjectReport } from '../src/lib/project-instance/project-report-export-service';
import { can, resolveAccessType, canViewFinancials } from '../src/lib/rbac';

/**
 * PROJECT REPORT EXPORT — COMPREHENSIVE TEST SUITE
 * =================================================
 * Tests:
 *   1. Authorized user can export authorized project
 *   2. Unauthorized user (read_only) receives 403
 *   3. Changing projectId cannot access another company's project
 *   4. Department restrictions are respected
 *   5. Financially unauthorized user does not receive financial fields
 *   6. All project activities are exported (no pagination)
 *   7. Activities are not duplicated by JOINs
 *   8. Assignments are correct
 *   9. Milestones are correct
 *  10. Approvals are correctly represented
 *  11. Evidence is correctly represented
 *  12. Empty project exports successfully
 *  13. Workbook opens successfully (valid .xlsx)
 *  14. Filename is correct format
 *  15. Existing project functionality has zero regressions
 *  16. All 7 sheets present
 */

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

function splitStatements(sql: string): string[] {
  return sql.split('\n').map(line => { const i = line.indexOf('--'); return i >= 0 ? line.slice(0, i) : line; }).join('\n').split(';').map(s => s.trim()).filter(s => s.length > 0);
}

function applyTolerant(db: DatabaseSync, sql: string) {
  for (const stmt of splitStatements(sql)) {
    try { db.exec(stmt); } catch { /* ignore schema errors during reconstruction */ }
  }
}

// ---------------------------------------------------------------------------
// Test Context
// ---------------------------------------------------------------------------
let raw: DatabaseSync;
let db: any;
const CO = 'company-export-1';
const CO2 = 'company-export-2';
const PROJECT_ID = 'proj-export-1';
const EMPTY_PROJECT_ID = 'proj-export-empty';
const PROJECT_NUMBER = 'PRJ-2026-00042';

const adminUser = {
  id: 'user-export-admin',
  email: 'admin@export.test',
  name: 'Admin User',
  company: 'Export Test Co',
  company_id: CO,
  department: null,
  created_at: '2026-01-01',
  role: 'admin' as any,
  access_type: 'admin' as any,
};

const readOnlyUser = {
  id: 'user-export-readonly',
  email: 'readonly@export.test',
  name: 'Read Only User',
  company: 'Export Test Co',
  company_id: CO,
  department: null,
  created_at: '2026-01-01',
  role: 'viewer' as any,
  access_type: 'read_only' as any,
};

const deptUser = {
  id: 'user-export-dept',
  email: 'mfg@export.test',
  name: 'Mfg Eng User',
  company: 'Export Test Co',
  company_id: CO,
  department: 'Manufacturing Engineering',
  created_at: '2026-01-01',
  role: 'engineering' as any,
  access_type: 'manufacturing_engineering' as any,
};

const otherCompanyUser = {
  id: 'user-export-other',
  email: 'other@other.test',
  name: 'Other Company User',
  company: 'Other Co',
  company_id: CO2,
  department: null,
  created_at: '2026-01-01',
  role: 'admin' as any,
  access_type: 'admin' as any,
};

const pdUser = {
  id: 'user-export-pd',
  email: 'pd@export.test',
  name: 'PD User',
  company: 'Export Test Co',
  company_id: CO,
  department: 'Product Development',
  created_at: '2026-01-01',
  role: 'engineering' as any,
  access_type: 'product_development' as any,
};

beforeAll(() => {
  if (typeof globalThis.crypto?.randomUUID !== 'function') {
    // @ts-ignore
    globalThis.crypto = { ...(globalThis.crypto || {}), randomUUID: () => 'uuid-' + Math.random().toString(36).slice(2) } as any;
  }

  raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys = OFF;');

  // Build real schema
  const root = process.cwd();
  applyTolerant(raw, readFileSync(join(root, 'schema.sql'), 'utf8'));
  const migDir = join(root, 'migrations');
  const migFiles = readdirSync(migDir).filter(f => f.endsWith('.sql')).sort();
  for (const f of migFiles) applyTolerant(raw, readFileSync(join(migDir, f), 'utf8'));

  raw.exec('PRAGMA foreign_keys = OFF;');
  db = new D1Adapter(raw);

  // ─── Seed test data ───────────────────────────────────────────────────────

  // Users
  raw.exec(`INSERT INTO users (id, email, password_hash, name, company_id) VALUES ('${adminUser.id}','${adminUser.email}','h','${adminUser.name}','${CO}')`);
  raw.exec(`INSERT INTO users (id, email, password_hash, name, company_id) VALUES ('${readOnlyUser.id}','${readOnlyUser.email}','h','${readOnlyUser.name}','${CO}')`);
  raw.exec(`INSERT INTO users (id, email, password_hash, name, company_id) VALUES ('${deptUser.id}','${deptUser.email}','h','${deptUser.name}','${CO}')`);
  raw.exec(`INSERT INTO users (id, email, password_hash, name, company_id) VALUES ('${otherCompanyUser.id}','${otherCompanyUser.email}','h','${otherCompanyUser.name}','${CO2}')`);
  raw.exec(`INSERT INTO users (id, email, password_hash, name, company_id) VALUES ('${pdUser.id}','${pdUser.email}','h','${pdUser.name}','${CO}')`);

  // Customers
  raw.exec(`INSERT INTO customers (id, user_id, company_name, contact_person, email, phone, company_id) VALUES ('cust-exp-1','${adminUser.id}','Tata Motors','Raj','raj@tata.com','+91-98765','${CO}')`);

  // Calendar
  raw.exec(`INSERT INTO calendar_master (id, company_id, calendar_code, calendar_name, timezone, is_default, is_active, created_by, updated_by) VALUES ('cal-exp-1','${CO}','DEFAULT','Standard Calendar','Asia/Kolkata',1,1,'${adminUser.id}','${adminUser.id}')`);

  // Departments
  raw.exec(`INSERT INTO departments (id, company_id, department_code, department_name, is_active, sort_order, default_sla_days) VALUES ('dept-exp-qual','${CO}','QUAL','Quality',1,1,5)`);
  raw.exec(`INSERT INTO departments (id, company_id, department_code, department_name, is_active, sort_order, default_sla_days) VALUES ('dept-exp-mfg','${CO}','MFG','Manufacturing Engineering',1,2,7)`);

  // Project with activities
  raw.exec(`INSERT INTO projects (id, company_id, project_number, project_name, description, customer_id, status, planned_start_date, planned_end_date, actual_start_date, deadline, progress_percentage, total_tasks, completed_tasks, is_critical_path_enabled, created_by, updated_by, calendar_id, source_template_id, created_at, updated_at) VALUES ('${PROJECT_ID}','${CO}','${PROJECT_NUMBER}','Tool Manufacturing Project','Sheet metal tool project','cust-exp-1','active','2026-08-01','2026-12-31','2026-08-01','2026-12-31',35,10,3,1,'${adminUser.id}','${adminUser.id}','cal-exp-1',NULL,'2026-08-01 10:00:00','2026-08-20 10:00:00')`);

  // Empty project
  raw.exec(`INSERT INTO projects (id, company_id, project_number, project_name, description, customer_id, status, planned_start_date, planned_end_date, progress_percentage, total_tasks, completed_tasks, is_critical_path_enabled, created_by, updated_by, calendar_id, created_at, updated_at) VALUES ('${EMPTY_PROJECT_ID}','${CO}','PRJ-2026-00043','Empty Project','No activities','cust-exp-1','planning','2026-09-01','2026-11-30',0,0,0,0,'${adminUser.id}','${adminUser.id}','cal-exp-1','2026-09-01 10:00:00','2026-09-01 10:00:00')`);

  // Project in other company (for cross-company test)
  raw.exec(`INSERT INTO projects (id, company_id, project_number, project_name, status, planned_start_date, planned_end_date, progress_percentage, total_tasks, completed_tasks, is_critical_path_enabled, created_by, updated_by, calendar_id, created_at, updated_at) VALUES ('proj-other-co','${CO2}','PRJ-2026-99999','Secret Project','active','2026-08-01','2026-12-31',50,5,2,1,'${otherCompanyUser.id}','${otherCompanyUser.id}','cal-exp-1','2026-08-01 10:00:00','2026-08-01 10:00:00')`);

  // Activities (10 activities covering various scenarios)
  const activities = [
    { id: 'act-1', code: 'RFQ-001', name: 'RFQ Review & Feasibility', status: 'completed', progress: 100, priority: 'high', dept: 'Business Development', user_id: adminUser.id, start: '2026-08-01', finish: '2026-08-05', a_start: '2026-08-01', a_finish: '2026-08-04', duration: 5, critical: 1, seq: 1, sort: 1, approval_required: 0, evidence_required: 0 },
    { id: 'act-2', code: 'DES-001', name: 'Design & Engineering', status: 'completed', progress: 100, priority: 'critical', dept: 'Product Development', user_id: pdUser.id, start: '2026-08-06', finish: '2026-08-20', a_start: '2026-08-06', a_finish: '2026-08-22', duration: 15, critical: 1, seq: 2, sort: 2, approval_required: 1, evidence_required: 1 },
    { id: 'act-3', code: 'TDG-001', name: 'Tool Design', status: 'completed', progress: 100, priority: 'high', dept: 'Tool Engineering', user_id: deptUser.id, start: '2026-08-21', finish: '2026-09-05', a_start: '2026-08-23', a_finish: '2026-09-06', duration: 16, critical: 1, seq: 3, sort: 3, approval_required: 1, evidence_required: 1 },
    { id: 'act-4', code: 'MAT-001', name: 'Material Procurement', status: 'in_progress', progress: 60, priority: 'medium', dept: 'Material', user_id: null, start: '2026-08-21', finish: '2026-09-10', a_start: '2026-08-23', a_finish: null, duration: 20, critical: 0, seq: 4, sort: 4, approval_required: 0, evidence_required: 0 },
    { id: 'act-5', code: 'MFG-001', name: 'Tool Manufacturing', status: 'in_progress', progress: 25, priority: 'critical', dept: 'Manufacturing Engineering', user_id: deptUser.id, start: '2026-09-06', finish: '2026-10-15', a_start: '2026-09-08', a_finish: null, duration: 40, critical: 1, seq: 5, sort: 5, approval_required: 1, evidence_required: 1 },
    { id: 'act-6', code: 'TRL-001', name: 'Tool Trial & Validation', status: 'not_started', progress: 0, priority: 'high', dept: 'Quality', user_id: null, start: '2026-10-16', finish: '2026-10-30', a_start: null, a_finish: null, duration: 14, critical: 1, seq: 6, sort: 6, approval_required: 1, evidence_required: 1 },
    { id: 'act-7', code: 'SAM-001', name: 'Sample Submission', status: 'not_started', progress: 0, priority: 'medium', dept: 'Quality', user_id: null, start: '2026-10-31', finish: '2026-11-10', a_start: null, a_finish: null, duration: 10, critical: 0, seq: 7, sort: 7, approval_required: 0, evidence_required: 1 },
    { id: 'act-8', code: 'CUS-001', name: 'Customer Approval', status: 'not_started', progress: 0, priority: 'high', dept: 'Business Development', user_id: adminUser.id, start: '2026-11-11', finish: '2026-11-25', a_start: null, a_finish: null, duration: 14, critical: 1, seq: 8, sort: 8, approval_required: 1, evidence_required: 0 },
    { id: 'act-9', code: 'RMP-001', name: 'Production Ramp-Up', status: 'not_started', progress: 0, priority: 'medium', dept: 'Manufacturing Engineering', user_id: deptUser.id, start: '2026-11-26', finish: '2026-12-15', a_start: null, a_finish: null, duration: 20, critical: 0, seq: 9, sort: 9, approval_required: 0, evidence_required: 0 },
    { id: 'act-10', code: 'SOP-001', name: 'Start of Production', status: 'not_started', progress: 0, priority: 'critical', dept: 'Management', user_id: null, start: '2026-12-16', finish: '2026-12-31', a_start: null, a_finish: null, duration: 15, critical: 1, seq: 10, sort: 10, approval_required: 1, evidence_required: 1 },
  ];

  for (const a of activities) {
    raw.exec(`INSERT INTO project_tasks (id, company_id, project_id, task_code, task_name, description, sequence_no, sort_order, status, progress_percentage, priority, estimated_duration_days, planned_start, planned_finish, actual_start, actual_finish, is_critical, is_required, is_milestone, assigned_department, assigned_user_id, requires_approval, approval_department_id, constraint_type, total_float, free_float, early_start_offset, early_finish_offset, late_start_offset, late_finish_offset, schedule_mode, constraint_conflict_status, created_by, updated_by, created_at, updated_at) VALUES ('${a.id}','${CO}','${PROJECT_ID}','${a.code}','${a.name}','Description for ${a.name}',${a.seq},${a.sort},'${a.status}',${a.progress},'${a.priority}',${a.duration},${a.start ? `'${a.start}'` : 'NULL'},${a.finish ? `'${a.finish}'` : 'NULL'},${a.a_start ? `'${a.a_start}'` : 'NULL'},${a.a_finish ? `'${a.a_finish}'` : 'NULL'},${a.critical},1,0,'${a.dept}',${a.user_id ? `'${a.user_id}'` : 'NULL'},${a.approval_required},${a.approval_required ? `'dept-exp-qual'` : 'NULL'},'none',${a.critical ? 0 : 5},0,0,0,0,0,'auto','none','${adminUser.id}','${adminUser.id}','2026-08-01 10:00:00','2026-08-20 10:00:00')`);
  }

  // Dependencies
  raw.exec(`INSERT INTO project_task_dependencies (id, company_id, project_id, predecessor_task_id, successor_task_id, dependency_type, lag_days, created_by, updated_by, created_at, updated_at) VALUES ('dep-1','${CO}','${PROJECT_ID}','act-1','act-2','FS',0,'${adminUser.id}','${adminUser.id}','2026-08-01','2026-08-01')`);
  raw.exec(`INSERT INTO project_task_dependencies (id, company_id, project_id, predecessor_task_id, successor_task_id, dependency_type, lag_days, created_by, updated_by, created_at, updated_at) VALUES ('dep-2','${CO}','${PROJECT_ID}','act-2','act-3','FS',0,'${adminUser.id}','${adminUser.id}','2026-08-01','2026-08-01')`);
  raw.exec(`INSERT INTO project_task_dependencies (id, company_id, project_id, predecessor_task_id, successor_task_id, dependency_type, lag_days, created_by, updated_by, created_at, updated_at) VALUES ('dep-3','${CO}','${PROJECT_ID}','act-3','act-5','FS',1,'${adminUser.id}','${adminUser.id}','2026-08-01','2026-08-01')`);

  // Milestones
  raw.exec(`INSERT INTO project_milestones (id, company_id, project_id, task_id, milestone_name, planned_date, actual_date, status, is_critical, created_at, updated_at) VALUES ('ms-1','${CO}','${PROJECT_ID}','act-3','Tool Design Complete','2026-09-05','2026-09-06','reached',1,'2026-08-01','2026-09-06')`);
  raw.exec(`INSERT INTO project_milestones (id, company_id, project_id, task_id, milestone_name, planned_date, actual_date, status, is_critical, created_at, updated_at) VALUES ('ms-2','${CO}','${PROJECT_ID}','act-6','Tool Trial Complete','2026-10-30',NULL,'pending',1,'2026-08-01','2026-08-01')`);
  raw.exec(`INSERT INTO project_milestones (id, company_id, project_id, task_id, milestone_name, planned_date, actual_date, status, is_critical, created_at, updated_at) VALUES ('ms-3','${CO}','${PROJECT_ID}','act-10','SOP Milestone','2026-12-31',NULL,'pending',1,'2026-08-01','2026-08-01')`);

  // Risk assessments
  raw.exec(`INSERT INTO project_risk_assessments (id, company_id, project_id, entity_type, entity_id, risk_level, risk_source, risk_reason, impact_description, forecast_impact_days, detected_at, resolved_at, is_active, assessed_by, created_at, updated_at) VALUES ('risk-1','${CO}','${PROJECT_ID}','task','act-5','high','critical_path_delay','Tool manufacturing behind schedule','May delay trial by 5 days',5,'2026-09-15',NULL,1,'system','2026-09-15','2026-09-15')`);
  raw.exec(`INSERT INTO project_risk_assessments (id, company_id, project_id, entity_type, entity_id, risk_level, risk_source, risk_reason, impact_description, forecast_impact_days, detected_at, resolved_at, is_active, assessed_by, created_at, updated_at) VALUES ('risk-2','${CO}','${PROJECT_ID}','task','act-2','low','overdue_task','Design completed 2 days late','Minor delay, absorbed by buffer',0,'2026-08-22','2026-08-22',0,'system','2026-08-22','2026-08-22')`);

  // Approval requests
  raw.exec(`INSERT INTO activity_approval_requests (id, company_id, project_id, task_id, requested_by, approver_user_id, approver_department_id, status, requested_at, decided_at, decision_remarks, created_at, updated_at) VALUES ('apr-1','${CO}','${PROJECT_ID}','act-2','${pdUser.id}','${adminUser.id}','dept-exp-qual','approved','2026-08-22 10:00:00','2026-08-22 14:00:00','Design approved. Good work.','2026-08-22','2026-08-22')`);
  raw.exec(`INSERT INTO activity_approval_requests (id, company_id, project_id, task_id, requested_by, approver_user_id, approver_department_id, status, requested_at, decided_at, decision_remarks, created_at, updated_at) VALUES ('apr-2','${CO}','${PROJECT_ID}','act-3','${deptUser.id}','${adminUser.id}','dept-exp-qual','approved','2026-09-06 10:00:00','2026-09-06 16:00:00','Tool design verified.','2026-09-06','2026-09-06')`);

  // Evidence requirements
  raw.exec(`INSERT INTO activity_evidence_requirements (id, company_id, project_id, task_id, requirement_label, document_category, is_required, is_satisfied, satisfied_document_id, sort_order, created_at, updated_at) VALUES ('ev-1','${CO}','${PROJECT_ID}','act-2','Design Drawing','design_documents',1,1,'doc-1',1,'2026-08-01','2026-08-22')`);
  raw.exec(`INSERT INTO activity_evidence_requirements (id, company_id, project_id, task_id, requirement_label, document_category, is_required, is_satisfied, satisfied_document_id, sort_order, created_at, updated_at) VALUES ('ev-2','${CO}','${PROJECT_ID}','act-2','Simulation Report','simulation',1,1,'doc-2',2,'2026-08-01','2026-08-22')`);
  raw.exec(`INSERT INTO activity_evidence_requirements (id, company_id, project_id, task_id, requirement_label, document_category, is_required, is_satisfied, satisfied_document_id, sort_order, created_at, updated_at) VALUES ('ev-3','${CO}','${PROJECT_ID}','act-5','Tool Inspection Report','inspection',1,0,NULL,1,'2026-08-01','2026-08-01')`);
  raw.exec(`INSERT INTO activity_evidence_requirements (id, company_id, project_id, task_id, requirement_label, document_category, is_required, is_satisfied, satisfied_document_id, sort_order, created_at, updated_at) VALUES ('ev-4','${CO}','${PROJECT_ID}','act-5','CMM Report','inspection',0,0,NULL,2,'2026-08-01','2026-08-01')`);
});

// ===========================================================================
// TEST SUITE
// ===========================================================================

describe('Project Report Export Service', () => {
  // ─── 1. Authorized user can export ──────────────────────────────────────
  describe('Authorization', () => {
    it('1. Authorized user (admin) can export their project', async () => {
      const result = await generateProjectReport(db, adminUser, { projectId: PROJECT_ID });
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.buffer).toBeInstanceOf(ArrayBuffer);
      expect(result.data!.buffer.byteLength).toBeGreaterThan(0);
      expect(result.data!.contentType).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    });

    it('1b. Department user (mfg_eng) with export permission can export', async () => {
      const result = await generateProjectReport(db, deptUser, { projectId: PROJECT_ID });
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
    });

    it('1c. Product Development user can export', async () => {
      const result = await generateProjectReport(db, pdUser, { projectId: PROJECT_ID });
      expect(result.success).toBe(true);
    });

    it('2. Unauthorized user (read_only) receives forbidden', async () => {
      const result = await generateProjectReport(db, readOnlyUser, { projectId: PROJECT_ID });
      expect(result.success).toBe(false);
      expect(result.error).toContain('Forbidden');
    });

    it('3. Changing projectId cannot access another company project', async () => {
      // Admin from company 1 tries to export company 2's project
      const result = await generateProjectReport(db, adminUser, { projectId: 'proj-other-co' });
      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('3b. Other company admin cannot access our project', async () => {
      const result = await generateProjectReport(db, otherCompanyUser, { projectId: PROJECT_ID });
      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('4. read_only RBAC correctly denies exports.download', () => {
      expect(can('read_only', 'exports', 'download')).toBe(false);
    });

    it('4b. admin RBAC correctly allows exports.download', () => {
      expect(can('admin', 'exports', 'download')).toBe(true);
    });

    it('4c. manufacturing_engineering RBAC allows exports.download', () => {
      expect(can('manufacturing_engineering', 'exports', 'download')).toBe(true);
    });

    it('4d. product_development RBAC allows exports.download', () => {
      expect(can('product_development', 'exports', 'download')).toBe(true);
    });
  });

  // ─── 5. Financial authorization ─────────────────────────────────────────
  describe('Financial / PII Security', () => {
    it('5. Admin has financial visibility', () => {
      expect(canViewFinancials('admin')).toBe(true);
    });

    it('5b. Management has financial visibility', () => {
      expect(canViewFinancials('management')).toBe(true);
    });

    it('5c. Manufacturing Engineering does NOT have financial visibility', () => {
      expect(canViewFinancials('manufacturing_engineering')).toBe(false);
    });

    it('5d. Product Development does NOT have financial visibility', () => {
      expect(canViewFinancials('product_development')).toBe(false);
    });

    it('5e. read_only does NOT have financial visibility', () => {
      expect(canViewFinancials('read_only')).toBe(false);
    });
  });

  // ─── 6-12. Data integrity ──────────────────────────────────────────────
  describe('Data Integrity & Workbook Structure', () => {
    let workbook: XLSX.WorkBook;
    let result: any;

    beforeAll(async () => {
      result = await generateProjectReport(db, adminUser, { projectId: PROJECT_ID });
      expect(result.success).toBe(true);
      workbook = XLSX.read(new Uint8Array(result.data!.buffer), { type: 'array' });
    });

    it('13. Workbook opens successfully (valid .xlsx)', () => {
      expect(workbook).toBeDefined();
      expect(workbook.SheetNames).toBeDefined();
      expect(workbook.SheetNames.length).toBeGreaterThan(0);
    });

    it('16. All 7 sheets are present', () => {
      expect(workbook.SheetNames).toContain('Project Summary');
      expect(workbook.SheetNames).toContain('Project Timeplan');
      expect(workbook.SheetNames).toContain('Assignments');
      expect(workbook.SheetNames).toContain('Milestones');
      expect(workbook.SheetNames).toContain('Risks & Health');
      expect(workbook.SheetNames).toContain('Approvals');
      expect(workbook.SheetNames).toContain('Evidence');
      expect(workbook.SheetNames.length).toBe(7);
    });

    it('6. All 10 project activities are exported (no pagination limit)', () => {
      const ws = workbook.Sheets['Project Timeplan'];
      const data = XLSX.utils.sheet_to_json<any>(ws);
      // Data rows (header row not counted in json output)
      expect(data.length).toBe(10);
    });

    it('7. Activities are not duplicated by JOINs', () => {
      const ws = workbook.Sheets['Project Timeplan'];
      const data = XLSX.utils.sheet_to_json<any>(ws);
      const activityIds = data.map((r: any) => r['Activity ID']);
      const uniqueIds = new Set(activityIds);
      expect(uniqueIds.size).toBe(activityIds.length);
    });

    it('7b. Activity names match expected values', () => {
      const ws = workbook.Sheets['Project Timeplan'];
      const data = XLSX.utils.sheet_to_json<any>(ws);
      const names = data.map((r: any) => r['Activity Name']);
      expect(names).toContain('RFQ Review & Feasibility');
      expect(names).toContain('Design & Engineering');
      expect(names).toContain('Tool Design');
      expect(names).toContain('Material Procurement');
      expect(names).toContain('Tool Manufacturing');
      expect(names).toContain('Tool Trial & Validation');
      expect(names).toContain('Sample Submission');
      expect(names).toContain('Customer Approval');
      expect(names).toContain('Production Ramp-Up');
      expect(names).toContain('Start of Production');
    });

    it('8. Assignments sheet has correct data', () => {
      const ws = workbook.Sheets['Assignments'];
      const data = XLSX.utils.sheet_to_json<any>(ws);
      expect(data.length).toBe(10);

      // Check an assigned activity
      const mfgRow = data.find((r: any) => r['Activity Code'] === 'MFG-001');
      expect(mfgRow).toBeDefined();
      expect(mfgRow['Department']).toBe('Manufacturing Engineering');
      expect(mfgRow['Assigned To']).toBe('Mfg Eng User');
      expect(mfgRow['Assignment Status']).toBe('Assigned');
      expect(mfgRow['Status']).toBe('In Progress');
      expect(mfgRow['Progress %']).toBe(25);

      // Check unassigned activity
      const matRow = data.find((r: any) => r['Activity Code'] === 'MAT-001');
      expect(matRow).toBeDefined();
      expect(matRow['Assignment Status']).toBe('Department Only');
    });

    it('9. Milestones are correctly exported', () => {
      const ws = workbook.Sheets['Milestones'];
      const data = XLSX.utils.sheet_to_json<any>(ws);
      expect(data.length).toBe(3);

      const ms1 = data.find((r: any) => r['Milestone'] === 'Tool Design Complete');
      expect(ms1).toBeDefined();
      expect(ms1['Status']).toBe('Reached');
      expect(ms1['Critical']).toBe('Yes');

      const ms2 = data.find((r: any) => r['Milestone'] === 'Tool Trial Complete');
      expect(ms2).toBeDefined();
      expect(ms2['Status']).toBe('Pending');
    });

    it('10. Approvals are correctly represented', () => {
      const ws = workbook.Sheets['Approvals'];
      const data = XLSX.utils.sheet_to_json<any>(ws);
      expect(data.length).toBeGreaterThanOrEqual(2);

      const apr1 = data.find((r: any) => r['Activity Code'] === 'DES-001');
      expect(apr1).toBeDefined();
      expect(apr1['Approval Status']).toBe('Approved');
      expect(apr1['Requested By']).toBe('PD User');
    });

    it('11. Evidence is correctly represented', () => {
      const ws = workbook.Sheets['Evidence'];
      const data = XLSX.utils.sheet_to_json<any>(ws);
      expect(data.length).toBe(4);

      const ev1 = data.find((r: any) => r['Evidence Name'] === 'Design Drawing');
      expect(ev1).toBeDefined();
      expect(ev1['Submission Status']).toBe('Submitted');

      const ev3 = data.find((r: any) => r['Evidence Name'] === 'Tool Inspection Report');
      expect(ev3).toBeDefined();
      expect(ev3['Submission Status']).toBe('Pending (Required)');

      const ev4 = data.find((r: any) => r['Evidence Name'] === 'CMM Report');
      expect(ev4).toBeDefined();
      expect(ev4['Submission Status']).toBe('Pending (Optional)');
    });

    it('14. Filename is correct format', () => {
      const filename = result.data!.filename;
      expect(filename).toMatch(/^MFGCAL_PRJ-2026-00042_Project_Report_\d{4}-\d{2}-\d{2}\.xlsx$/);
    });

    it('Project Summary sheet contains project metadata', () => {
      const ws = workbook.Sheets['Project Summary'];
      const data = XLSX.utils.sheet_to_json<any>(ws, { header: 1 });
      // Find Project Number row
      const projectNumRow = data.find((r: any[]) => r[0] === 'Project Number');
      expect(projectNumRow).toBeDefined();
      expect(projectNumRow[1]).toBe(PROJECT_NUMBER);

      const projectNameRow = data.find((r: any[]) => r[0] === 'Project Name');
      expect(projectNameRow).toBeDefined();
      expect(projectNameRow[1]).toBe('Tool Manufacturing Project');

      const customerRow = data.find((r: any[]) => r[0] === 'Customer');
      expect(customerRow).toBeDefined();
      expect(customerRow[1]).toBe('Tata Motors');

      const statusRow = data.find((r: any[]) => r[0] === 'Project Status');
      expect(statusRow).toBeDefined();
      expect(statusRow[1]).toBe('Active');
    });

    it('Risks sheet contains risk data', () => {
      const ws = workbook.Sheets['Risks & Health'];
      const data = XLSX.utils.sheet_to_json<any>(ws);
      expect(data.length).toBe(2);

      const activeRisk = data.find((r: any) => r['Status'] === 'Active');
      expect(activeRisk).toBeDefined();
      expect(activeRisk['Severity']).toBe('High');
      expect(activeRisk['Related Activity']).toBe('Tool Manufacturing');

      const resolvedRisk = data.find((r: any) => r['Status'] === 'Resolved');
      expect(resolvedRisk).toBeDefined();
      expect(resolvedRisk['Severity']).toBe('Low');
    });

    it('Timeplan includes dependencies info', () => {
      const ws = workbook.Sheets['Project Timeplan'];
      const data = XLSX.utils.sheet_to_json<any>(ws);

      // act-2 should show act-1 as dependency
      const desRow = data.find((r: any) => r['Activity Code'] === 'DES-001');
      expect(desRow).toBeDefined();
      expect(desRow['Dependencies']).toContain('RFQ Review & Feasibility');
      expect(desRow['Dependencies']).toContain('FS');

      // act-5 should show act-3 with lag
      const mfgRow = data.find((r: any) => r['Activity Code'] === 'MFG-001');
      expect(mfgRow).toBeDefined();
      expect(mfgRow['Dependencies']).toContain('Tool Design');
      expect(mfgRow['Dependencies']).toContain('+1d');
    });

    it('Timeplan shows critical path correctly', () => {
      const ws = workbook.Sheets['Project Timeplan'];
      const data = XLSX.utils.sheet_to_json<any>(ws);

      const criticalActivities = data.filter((r: any) => r['Critical Path'] === 'Yes');
      // Activities marked as critical: act-1, act-2, act-3, act-5, act-6, act-8, act-10
      expect(criticalActivities.length).toBe(7);

      const nonCritical = data.filter((r: any) => r['Critical Path'] === 'No');
      expect(nonCritical.length).toBe(3);
    });

    it('Status values are human-readable (not raw)', () => {
      const ws = workbook.Sheets['Project Timeplan'];
      const data = XLSX.utils.sheet_to_json<any>(ws);

      const statuses = data.map((r: any) => r['Status']);
      // Should NOT contain raw values like 'not_started', 'in_progress'
      expect(statuses).not.toContain('not_started');
      expect(statuses).not.toContain('in_progress');
      // Should contain formatted values
      expect(statuses).toContain('Completed');
      expect(statuses).toContain('In Progress');
      expect(statuses).toContain('Not Started');
    });

    it('Priority values are human-readable', () => {
      const ws = workbook.Sheets['Project Timeplan'];
      const data = XLSX.utils.sheet_to_json<any>(ws);

      const priorities = data.map((r: any) => r['Priority']);
      expect(priorities).toContain('High');
      expect(priorities).toContain('Critical');
      expect(priorities).toContain('Medium');
    });
  });

  // ─── 12. Empty project ──────────────────────────────────────────────────
  describe('Empty Project Export', () => {
    it('12. Empty project exports successfully with all sheets', async () => {
      const result = await generateProjectReport(db, adminUser, { projectId: EMPTY_PROJECT_ID });
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();

      const wb = XLSX.read(new Uint8Array(result.data!.buffer), { type: 'array' });
      expect(wb.SheetNames.length).toBe(7);

      // Timeplan should have headers but no data rows
      const tp = XLSX.utils.sheet_to_json<any>(wb.Sheets['Project Timeplan']);
      expect(tp.length).toBe(0);

      // Milestones should indicate no milestones
      const ms = XLSX.utils.sheet_to_json<any>(wb.Sheets['Milestones']);
      expect(ms.length).toBe(1); // "No milestones" row
      expect(ms[0]['Milestone']).toContain('No milestones');
    });
  });

  // ─── 15. Non-regression ─────────────────────────────────────────────────
  describe('Non-Regression', () => {
    it('15. Export does not modify any project data', async () => {
      // Get project state before
      const beforeRow = await db.prepare('SELECT progress_percentage, total_tasks, completed_tasks, status FROM projects WHERE id = ? AND company_id = ?').bind(PROJECT_ID, CO).first();

      // Run export
      await generateProjectReport(db, adminUser, { projectId: PROJECT_ID });

      // Verify state unchanged
      const afterRow = await db.prepare('SELECT progress_percentage, total_tasks, completed_tasks, status FROM projects WHERE id = ? AND company_id = ?').bind(PROJECT_ID, CO).first();
      expect(afterRow).toEqual(beforeRow);
    });

    it('15b. Export does not modify activity data', async () => {
      const before = await db.prepare('SELECT id, status, progress_percentage FROM project_tasks WHERE project_id = ? AND company_id = ? ORDER BY sort_order').bind(PROJECT_ID, CO).all();

      await generateProjectReport(db, adminUser, { projectId: PROJECT_ID });

      const after = await db.prepare('SELECT id, status, progress_percentage FROM project_tasks WHERE project_id = ? AND company_id = ? ORDER BY sort_order').bind(PROJECT_ID, CO).all();
      expect(after.results).toEqual(before.results);
    });

    it('15c. Non-existent project returns failure (not crash)', async () => {
      const result = await generateProjectReport(db, adminUser, { projectId: 'non-existent-project' });
      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('15d. User without company returns failure', async () => {
      const noCompanyUser = { ...adminUser, company_id: null };
      const result = await generateProjectReport(db, noCompanyUser as any, { projectId: PROJECT_ID });
      expect(result.success).toBe(false);
      expect(result.error).toContain('workspace');
    });
  });

  // ─── API Security Patterns ──────────────────────────────────────────────
  describe('RBAC Permission Matrix', () => {
    it('All non-read_only access types can download exports', () => {
      const types = ['admin', 'management', 'business_development', 'product_development',
                     'manufacturing_engineering', 'tool_engineering', 'material',
                     'sourcing', 'customer_pricing'];
      for (const at of types) {
        expect(can(at as any, 'exports', 'download')).toBe(true);
      }
    });

    it('read_only cannot download exports', () => {
      expect(can('read_only', 'exports', 'download')).toBe(false);
    });
  });

  // ─── Management Report Features ────────────────────────────────────────
  describe('Management Report — Dashboard & Presentation', () => {
    let workbook: XLSX.WorkBook;
    let summaryData: any[];

    beforeAll(async () => {
      const result = await generateProjectReport(db, adminUser, { projectId: PROJECT_ID });
      expect(result.success).toBe(true);
      workbook = XLSX.read(new Uint8Array(result.data!.buffer), { type: 'array' });
      summaryData = XLSX.utils.sheet_to_json<any>(workbook.Sheets['Project Summary'], { header: 1 });
    });

    it('Summary sheet has MFGCAL report title', () => {
      // First non-empty cell should contain the title
      const titleRow = summaryData.find((r: any[]) => r && r.some && r.some((c: any) => typeof c === 'string' && c.includes('MFGCAL')));
      expect(titleRow).toBeDefined();
    });

    it('Summary sheet has KEY PERFORMANCE INDICATORS section', () => {
      const kpiRow = summaryData.find((r: any[]) => r && r.some && r.some((c: any) => typeof c === 'string' && c.includes('KEY PERFORMANCE INDICATORS')));
      expect(kpiRow).toBeDefined();
    });

    it('Summary sheet has Overall Progress KPI with correct value', () => {
      const progressRow = summaryData.find((r: any[]) => r && r.some && r.some((c: any) => typeof c === 'string' && c === 'Overall Progress'));
      expect(progressRow).toBeDefined();
      // The value should be "35%" based on test data
      const valueInRow = progressRow.find((c: any) => typeof c === 'string' && c.includes('35%'));
      expect(valueInRow).toBeDefined();
    });

    it('Summary sheet has Project Health KPI', () => {
      const healthRow = summaryData.find((r: any[]) => r && r.some && r.some((c: any) => typeof c === 'string' && c === 'Project Health'));
      expect(healthRow).toBeDefined();
    });

    it('Summary sheet has Total Tasks KPI with correct value', () => {
      const tasksRow = summaryData.find((r: any[]) => r && r.some && r.some((c: any) => typeof c === 'string' && c === 'Total Tasks'));
      expect(tasksRow).toBeDefined();
      // Should show 10
      const valueCell = tasksRow.find((c: any) => c === '10' || c === 10);
      expect(valueCell).toBeDefined();
    });

    it('Summary sheet has MANAGEMENT HIGHLIGHTS section', () => {
      const hlRow = summaryData.find((r: any[]) => r && r.some && r.some((c: any) => typeof c === 'string' && c.includes('MANAGEMENT HIGHLIGHTS')));
      expect(hlRow).toBeDefined();
    });

    it('Management highlights include project progress', () => {
      const progressHighlight = summaryData.find((r: any[]) => r && r.some && r.some((c: any) => typeof c === 'string' && c.includes('Project Progress:')));
      expect(progressHighlight).toBeDefined();
    });

    it('Management highlights include project health', () => {
      const healthHighlight = summaryData.find((r: any[]) => r && r.some && r.some((c: any) => typeof c === 'string' && c.includes('Project Health:')));
      expect(healthHighlight).toBeDefined();
    });

    it('Management highlights include completed tasks count', () => {
      const completedHighlight = summaryData.find((r: any[]) => r && r.some && r.some((c: any) => typeof c === 'string' && c.includes('Completed Tasks:')));
      expect(completedHighlight).toBeDefined();
      // Should contain "3 of 10"
      const cell = completedHighlight.find((c: any) => typeof c === 'string' && c.includes('3 of 10'));
      expect(cell).toBeDefined();
    });

    it('Summary sheet has PROJECT SCHEDULE section', () => {
      const schedRow = summaryData.find((r: any[]) => r && r.some && r.some((c: any) => typeof c === 'string' && c.includes('PROJECT SCHEDULE')));
      expect(schedRow).toBeDefined();
    });

    it('Schedule section includes Planned Start', () => {
      const row = summaryData.find((r: any[]) => r && r.some && r.some((c: any) => typeof c === 'string' && c === 'Planned Start'));
      expect(row).toBeDefined();
    });

    it('Schedule section includes Customer Deadline', () => {
      const row = summaryData.find((r: any[]) => r && r.some && r.some((c: any) => typeof c === 'string' && c === 'Customer Deadline'));
      expect(row).toBeDefined();
    });

    it('Summary sheet has CHARTS & ANALYTICS section', () => {
      const chartsRow = summaryData.find((r: any[]) => r && r.some && r.some((c: any) => typeof c === 'string' && c.includes('CHARTS')));
      expect(chartsRow).toBeDefined();
    });

    it('Chart data includes Task Status distribution', () => {
      const statusHeader = summaryData.find((r: any[]) => r && r.some && r.some((c: any) => typeof c === 'string' && c === 'Task Status'));
      expect(statusHeader).toBeDefined();
      // Verify data values
      const completedRow = summaryData.find((r: any[]) => r && r.some && r.some((c: any) => typeof c === 'string' && c === 'Completed'));
      expect(completedRow).toBeDefined();
      const inProgRow = summaryData.find((r: any[]) => r && r.some && r.some((c: any) => typeof c === 'string' && c === 'In Progress'));
      expect(inProgRow).toBeDefined();
      const notStartedRow = summaryData.find((r: any[]) => r && r.some && r.some((c: any) => typeof c === 'string' && c === 'Not Started'));
      expect(notStartedRow).toBeDefined();
    });

    it('Chart data includes Priority distribution', () => {
      const priorityHeader = summaryData.find((r: any[]) => r && r.some && r.some((c: any) => typeof c === 'string' && c === 'Priority'));
      expect(priorityHeader).toBeDefined();
      // Check priority values
      const critRow = summaryData.find((r: any[]) => r && r.some && r.some((c: any) => typeof c === 'string' && c === 'Critical'));
      expect(critRow).toBeDefined();
    });

    it('Chart data includes Schedule performance', () => {
      const schedHeader = summaryData.find((r: any[]) => r && r.some && r.some((c: any) => typeof c === 'string' && c === 'Schedule'));
      expect(schedHeader).toBeDefined();
      const earlyRow = summaryData.find((r: any[]) => r && r.some && r.some((c: any) => typeof c === 'string' && c === 'Early'));
      expect(earlyRow).toBeDefined();
    });

    it('Chart data includes Department distribution', () => {
      const deptHeader = summaryData.find((r: any[]) => r && r.some && r.some((c: any) => typeof c === 'string' && c === 'Department'));
      expect(deptHeader).toBeDefined();
      // Should have at least one department listed
      const mfgRow = summaryData.find((r: any[]) => r && r.some && r.some((c: any) => typeof c === 'string' && c === 'Manufacturing Engineering'));
      expect(mfgRow).toBeDefined();
    });

    it('KPI values match underlying project data (not hardcoded)', () => {
      // Progress should be 35% (from project seed data)
      const progressRow = summaryData.find((r: any[]) => r && r.some && r.some((c: any) => typeof c === 'string' && c === 'Overall Progress'));
      expect(progressRow).toBeDefined();
      const has35 = progressRow.some((c: any) => String(c).includes('35'));
      expect(has35).toBe(true);

      // Total Tasks should be 10
      const tasksRow = summaryData.find((r: any[]) => r && r.some && r.some((c: any) => typeof c === 'string' && c === 'Total Tasks'));
      const has10 = tasksRow.some((c: any) => c === 10 || c === '10');
      expect(has10).toBe(true);

      // Completed should be 3
      const completedRow = summaryData.find((r: any[]) => r && r.some && r.some((c: any) => typeof c === 'string' && c === 'Completed'));
      const has3 = completedRow.some((c: any) => c === 3 || c === '3');
      expect(has3).toBe(true);
    });

    it('Summary sheet contains export date/time', () => {
      const exportRow = summaryData.find((r: any[]) => r && r.some && r.some((c: any) => typeof c === 'string' && c.includes('Export Date')));
      expect(exportRow).toBeDefined();
    });

    it('Summary sheet contains exporter name', () => {
      const exportRow = summaryData.find((r: any[]) => r && r.some && r.some((c: any) => typeof c === 'string' && c.includes('Admin User')));
      expect(exportRow).toBeDefined();
    });

    it('Timeplan has Department column in correct position', () => {
      const tp = workbook.Sheets['Project Timeplan'];
      const data = XLSX.utils.sheet_to_json<any>(tp);
      expect(data.length).toBe(10);
      // Check department column exists
      const firstRow = data[0];
      expect(firstRow).toHaveProperty('Department');
    });

    it('Timeplan has Assigned To column', () => {
      const tp = workbook.Sheets['Project Timeplan'];
      const data = XLSX.utils.sheet_to_json<any>(tp);
      const firstRow = data[0];
      expect(firstRow).toHaveProperty('Assigned To');
    });

    it('All data sheets maintain correct row counts', () => {
      const tp = XLSX.utils.sheet_to_json<any>(workbook.Sheets['Project Timeplan']);
      expect(tp.length).toBe(10);

      const assign = XLSX.utils.sheet_to_json<any>(workbook.Sheets['Assignments']);
      expect(assign.length).toBe(10);

      const ms = XLSX.utils.sheet_to_json<any>(workbook.Sheets['Milestones']);
      expect(ms.length).toBe(3);

      const risks = XLSX.utils.sheet_to_json<any>(workbook.Sheets['Risks & Health']);
      expect(risks.length).toBe(2);

      const ev = XLSX.utils.sheet_to_json<any>(workbook.Sheets['Evidence']);
      expect(ev.length).toBe(4);
    });

    it('No data is duplicated across sheets', () => {
      const tp = XLSX.utils.sheet_to_json<any>(workbook.Sheets['Project Timeplan']);
      const activityIds = tp.map((r: any) => r['Activity ID']);
      const uniqueIds = new Set(activityIds);
      expect(uniqueIds.size).toBe(activityIds.length);
      expect(uniqueIds.size).toBe(10);
    });

    it('Empty project still has all management report sections', async () => {
      const result = await generateProjectReport(db, adminUser, { projectId: EMPTY_PROJECT_ID });
      expect(result.success).toBe(true);
      const wb = XLSX.read(new Uint8Array(result.data!.buffer), { type: 'array' });
      const summary = XLSX.utils.sheet_to_json<any>(wb.Sheets['Project Summary'], { header: 1 });

      // Should still have title
      const titleRow = summary.find((r: any[]) => r && r.some && r.some((c: any) => typeof c === 'string' && c.includes('MFGCAL')));
      expect(titleRow).toBeDefined();

      // Should still have KPI section
      const kpiRow = summary.find((r: any[]) => r && r.some && r.some((c: any) => typeof c === 'string' && c.includes('KEY PERFORMANCE INDICATORS')));
      expect(kpiRow).toBeDefined();

      // Should still have highlights
      const hlRow = summary.find((r: any[]) => r && r.some && r.some((c: any) => typeof c === 'string' && c.includes('MANAGEMENT HIGHLIGHTS')));
      expect(hlRow).toBeDefined();
    });
  });
});
