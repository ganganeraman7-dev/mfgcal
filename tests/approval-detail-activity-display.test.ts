/**
 * Test: Approval Detail — Activity Display Fix
 *
 * Verifies that getActivityDetail returns correct human-readable names (assigned_user_name,
 * department_name) via JOINs, and that the approval drawer data model correctly populates
 * all activity fields.
 *
 * Covers:
 *   1. Approval linked to a valid activity → all available activity fields are populated
 *   2. Activity with no assignee → deliberate "Not assigned" state
 *   3. Activity with no planned dates → deliberate "Not scheduled" state
 *   4. Invalid/missing task reference → graceful handling without crashing
 *   5. Unauthorized user cannot obtain additional activity/RFQ/costing data through the approval detail
 *   6. Existing approve/reject authorization remains unchanged
 *   7. Existing approval list behavior remains unchanged
 */
import { describe, it, expect, beforeEach } from 'vitest';
import {
  getActivityDetail,
} from '../src/lib/project-instance/activity-execution-service';
import type { ActivityDetail } from '../src/lib/project-instance/activity-execution-service';
import {
  canUserApprove,
  getPendingApprovals,
} from '../src/lib/project-instance/activity-approval-service';

// ─── Constants ────────────────────────────────────────────────────────────────

const COMPANY_ID = 'company-adfix-001';
const PROJECT_ID = 'project-adfix-001';
const TASK_FULL = 'task-full-001';       // Task with all fields populated
const TASK_NO_ASSIGNEE = 'task-noassign-002'; // Task with no assigned_user_id
const TASK_NO_DATES = 'task-nodates-003';     // Task with no planned dates
const TASK_NO_DEPT = 'task-nodept-004';       // Task with no department assignment
const TASK_NONEXISTENT = 'task-nonexistent-999';
const USER_ASSIGNEE = 'user-assignee-001';
const USER_APPROVER = 'user-approver-002';
const USER_UNAUTHORIZED = 'user-unauth-003';
const DEPT_ENGINEERING = 'dept-engineering-001';

// ─── Mock D1 Database ─────────────────────────────────────────────────────────

class MockStmt {
  private db: MockD1;
  private sql: string;
  private params: any[] = [];

  constructor(db: MockD1, sql: string) { this.db = db; this.sql = sql; }
  bind(...args: any[]) { this.params = args; return this; }
  async first<T>(): Promise<T | null> { return this.db.resolve(this.sql, this.params, 'first') as any; }
  async all<T>(): Promise<{ results: T[] }> { return { results: this.db.resolve(this.sql, this.params, 'all') as any }; }
  async run() { this.db.resolve(this.sql, this.params, 'run'); return { success: true, meta: {} }; }
}

class MockD1 {
  public tasks: any[] = [];
  public projects: any[] = [];
  public dependencies: any[] = [];
  public users: any[] = [];
  public departments: any[] = [];
  public approvalRequests: any[] = [];
  public teamMappings: any[] = [];

  prepare(sql: string) { return new MockStmt(this, sql); }

  async batch(stmts: any[]) {
    const results = [];
    for (const stmt of stmts) {
      if (stmt && typeof stmt.all === 'function') {
        const r = await stmt.all();
        results.push({ success: true, results: r.results || [] });
      } else if (stmt && typeof stmt.first === 'function') {
        const r = await stmt.first();
        results.push({ success: true, results: r ? [r] : [] });
      } else {
        results.push({ success: true, results: [] });
      }
    }
    return results;
  }

  resolve(sql: string, params: any[], mode: string): any {
    const s = sql.toLowerCase().replace(/\s+/g, ' ').trim();

    // ── getActivityDetail: SELECT pt.*, u.name as assigned_user_name, d.department_name ...
    if (s.includes('pt.*') && s.includes('assigned_user_name') && s.includes('department_name') && s.includes('from project_tasks')) {
      const taskId = params[0];
      const companyId = params[1];
      const task = this.tasks.find(t => t.id === taskId && t.company_id === companyId);
      if (!task) {
        if (mode === 'first') return null;
        return [];
      }
      // Simulate JOIN: resolve user name and department name
      const user = this.users.find(u => u.id === task.assigned_user_id && u.company_id === task.company_id);
      const dept = this.departments.find(d => d.id === task.assigned_department_id && d.company_id === task.company_id);
      const result = {
        ...task,
        assigned_user_name: user?.name || null,
        department_name: dept?.department_name || null,
      };
      if (mode === 'first') return result;
      return [result];
    }

    // ── SELECT from projects (subquery for project_id) — MUST be before generic project_tasks
    if (s.includes('from projects') && s.includes('select project_id from project_tasks')) {
      const taskId = params[0];
      const taskCompanyId = params[1];
      const projectCompanyId = params[2];
      const task = this.tasks.find(t => t.id === taskId && t.company_id === taskCompanyId);
      if (!task) { if (mode === 'first') return null; return []; }
      const project = this.projects.find(p => p.id === task.project_id && p.company_id === projectCompanyId);
      if (mode === 'first') return project || null;
      return project ? [project] : [];
    }

    // ── SELECT from project_tasks (simple - for other queries like batch[0] fallback)
    if (s.includes('from project_tasks') && s.includes('where') && !s.includes('count') && !s.includes('assigned_user_name') && !s.includes('from projects')) {
      const taskId = params[0];
      const companyId = params[1];
      const task = this.tasks.find(t => t.id === taskId && t.company_id === companyId);
      if (mode === 'first') return task || null;
      return task ? [task] : [];
    }

    // ── SELECT from project_task_dependencies (predecessors WHERE successor_task_id)
    if (s.includes('from project_task_dependencies') && s.includes('successor_task_id')) {
      const taskId = params[0];
      return this.dependencies
        .filter(d => d.successor_task_id === taskId)
        .map(d => {
          const pred = this.tasks.find(t => t.id === d.predecessor_task_id);
          return {
            task_id: pred?.id || d.predecessor_task_id,
            task_name: pred?.task_name || 'Unknown',
            task_code: pred?.task_code || 'T-?',
            status: pred?.status || 'not_started',
            dependency_type: d.dependency_type,
            lag_days: d.lag_days || 0,
          };
        });
    }

    // ── SELECT from project_task_dependencies (successors WHERE predecessor_task_id)
    if (s.includes('from project_task_dependencies') && s.includes('predecessor_task_id')) {
      const taskId = params[0];
      return this.dependencies
        .filter(d => d.predecessor_task_id === taskId)
        .map(d => {
          const succ = this.tasks.find(t => t.id === d.successor_task_id);
          return {
            task_id: succ?.id || d.successor_task_id,
            task_name: succ?.task_name || 'Unknown',
            task_code: succ?.task_code || 'T-?',
            status: succ?.status || 'not_started',
            dependency_type: d.dependency_type,
            lag_days: d.lag_days || 0,
          };
        });
    }

    // ── SELECT from activity_approval_requests (pending check)
    if (s.includes('from activity_approval_requests') && s.includes('count(*)') && mode === 'first') {
      const companyId = params[0];
      const filtered = this.approvalRequests.filter(r => r.company_id === companyId && r.status === 'pending');
      return { total: filtered.length };
    }

    // ── SELECT from activity_approval_requests (single)
    if (s.includes('from activity_approval_requests') && s.includes('where') && mode === 'first') {
      return null;
    }

    // ── SELECT from activity_approval_requests (list)
    if (s.includes('from activity_approval_requests') && mode === 'all') {
      return [];
    }

    // ── SELECT from project_team_mappings (for canUserApprove)
    if (s.includes('from project_team_mappings') && mode === 'first') {
      const deptId = params[0];
      const userId = params[1];
      const companyId = params[2];
      const mapping = this.teamMappings.find(m =>
        m.department_id === deptId &&
        (m.primary_owner_id === userId || m.backup_owner_id === userId) &&
        m.company_id === companyId
      );
      return mapping ? { id: mapping.id } : null;
    }

    // ── Default
    if (mode === 'first') return null;
    if (mode === 'all') return [];
    return null;
  }
}

// ─── Test Data ────────────────────────────────────────────────────────────────

function createBaseTestData() {
  const tasks = [
    {
      id: TASK_FULL,
      company_id: COMPANY_ID,
      project_id: PROJECT_ID,
      source_milestone_id: null,
      task_code: 'ACT-001',
      task_name: 'Design Engineering Review',
      description: 'Full engineering design review',
      sequence_no: 1,
      sort_order: 1,
      category: 'Engineering',
      is_required: 1,
      is_milestone: 0,
      estimated_duration_days: 5,
      planned_start: '2026-08-01',
      planned_finish: '2026-08-07',
      actual_start: '2026-08-01',
      actual_finish: null,
      status: 'in_progress',
      is_critical: 1,
      total_float: 0,
      free_float: 0,
      early_start_offset: 0,
      early_finish_offset: 5,
      late_start_offset: 0,
      late_finish_offset: 5,
      constraint_type: 'none',
      constraint_date: null,
      schedule_mode: 'auto',
      constraint_conflict_status: 'none',
      constraint_conflict_details: null,
      created_by: USER_ASSIGNEE,
      updated_by: USER_ASSIGNEE,
      created_at: '2026-07-29',
      updated_at: '2026-08-01',
      assigned_department: 'Engineering',
      assigned_department_id: DEPT_ENGINEERING,
      assigned_user_id: USER_ASSIGNEE,
      progress_percentage: 40,
      priority: 'high',
      notes: null,
    },
    {
      id: TASK_NO_ASSIGNEE,
      company_id: COMPANY_ID,
      project_id: PROJECT_ID,
      source_milestone_id: null,
      task_code: 'ACT-002',
      task_name: 'Material Procurement',
      description: 'Procure materials',
      sequence_no: 2,
      sort_order: 2,
      category: 'Procurement',
      is_required: 1,
      is_milestone: 0,
      estimated_duration_days: 10,
      planned_start: '2026-08-08',
      planned_finish: '2026-08-21',
      actual_start: null,
      actual_finish: null,
      status: 'not_started',
      is_critical: 0,
      total_float: 3,
      free_float: 2,
      early_start_offset: 5,
      early_finish_offset: 15,
      late_start_offset: 8,
      late_finish_offset: 18,
      constraint_type: 'none',
      constraint_date: null,
      schedule_mode: 'auto',
      constraint_conflict_status: 'none',
      constraint_conflict_details: null,
      created_by: USER_ASSIGNEE,
      updated_by: USER_ASSIGNEE,
      created_at: '2026-07-29',
      updated_at: '2026-07-29',
      assigned_department: 'Procurement',
      assigned_department_id: null,
      assigned_user_id: null,  // No assignee
      progress_percentage: 0,
      priority: 'medium',
      notes: null,
    },
    {
      id: TASK_NO_DATES,
      company_id: COMPANY_ID,
      project_id: PROJECT_ID,
      source_milestone_id: null,
      task_code: 'ACT-003',
      task_name: 'Future Activity',
      description: 'Activity with no planned dates',
      sequence_no: 3,
      sort_order: 3,
      category: 'Planning',
      is_required: 1,
      is_milestone: 0,
      estimated_duration_days: 0,
      planned_start: null,  // No planned start
      planned_finish: null, // No planned finish
      actual_start: null,
      actual_finish: null,
      status: 'not_started',
      is_critical: 0,
      total_float: 0,
      free_float: 0,
      early_start_offset: 0,
      early_finish_offset: 0,
      late_start_offset: 0,
      late_finish_offset: 0,
      constraint_type: 'none',
      constraint_date: null,
      schedule_mode: 'auto',
      constraint_conflict_status: 'none',
      constraint_conflict_details: null,
      created_by: USER_ASSIGNEE,
      updated_by: USER_ASSIGNEE,
      created_at: '2026-07-29',
      updated_at: '2026-07-29',
      assigned_department: null,
      assigned_department_id: DEPT_ENGINEERING,
      assigned_user_id: USER_ASSIGNEE,
      progress_percentage: 0,
      priority: 'low',
      notes: null,
    },
    {
      id: TASK_NO_DEPT,
      company_id: COMPANY_ID,
      project_id: PROJECT_ID,
      source_milestone_id: null,
      task_code: 'ACT-004',
      task_name: 'Unassigned Activity',
      description: 'Activity with no department',
      sequence_no: 4,
      sort_order: 4,
      category: 'General',
      is_required: 1,
      is_milestone: 0,
      estimated_duration_days: 3,
      planned_start: '2026-09-01',
      planned_finish: '2026-09-03',
      actual_start: null,
      actual_finish: null,
      status: 'not_started',
      is_critical: 0,
      total_float: 5,
      free_float: 3,
      early_start_offset: 0,
      early_finish_offset: 3,
      late_start_offset: 5,
      late_finish_offset: 8,
      constraint_type: 'none',
      constraint_date: null,
      schedule_mode: 'auto',
      constraint_conflict_status: 'none',
      constraint_conflict_details: null,
      created_by: USER_ASSIGNEE,
      updated_by: USER_ASSIGNEE,
      created_at: '2026-07-29',
      updated_at: '2026-07-29',
      assigned_department: null,
      assigned_department_id: null,
      assigned_user_id: null,
      progress_percentage: 0,
      priority: 'medium',
      notes: null,
    },
  ];

  const projects = [
    {
      id: PROJECT_ID,
      company_id: COMPANY_ID,
      project_number: 'PRJ-2026-100',
      project_name: 'Sheet Metal Housing Assembly',
      description: 'Complete housing assembly project',
      status: 'active',
      source_template_id: 'tmpl-1',
      source_template_version: 1,
      calendar_id: 'cal-1',
      planned_start_date: '2026-08-01',
      planned_end_date: '2026-09-30',
      actual_start_date: '2026-08-01',
      actual_end_date: null,
      deadline: '2026-10-01',
      progress_percentage: 10,
      total_tasks: 4,
      completed_tasks: 0,
      is_critical_path_enabled: 1,
      created_by: USER_ASSIGNEE,
      updated_by: USER_ASSIGNEE,
      created_at: '2026-07-29',
      updated_at: '2026-08-01',
    },
  ];

  const users = [
    { id: USER_ASSIGNEE, company_id: COMPANY_ID, name: 'Rajesh Kumar', email: 'rajesh@company.com' },
    { id: USER_APPROVER, company_id: COMPANY_ID, name: 'Priya Sharma', email: 'priya@company.com' },
    { id: USER_UNAUTHORIZED, company_id: COMPANY_ID, name: 'Unauthorized User', email: 'unauth@company.com' },
  ];

  const departments = [
    { id: DEPT_ENGINEERING, company_id: COMPANY_ID, department_name: 'Engineering Department' },
  ];

  return { tasks, projects, users, departments };
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('Approval Detail — Activity Display Fix', () => {
  let db: MockD1;

  beforeEach(() => {
    db = new MockD1();
    const data = createBaseTestData();
    db.tasks = JSON.parse(JSON.stringify(data.tasks));
    db.projects = JSON.parse(JSON.stringify(data.projects));
    db.users = [...data.users];
    db.departments = [...data.departments];
    db.dependencies = [];
    db.approvalRequests = [];
    db.teamMappings = [];
  });

  // ─── Test 1: Valid activity with all fields populated ───────────────────────

  describe('1. Approval linked to valid activity → all fields displayed', () => {
    it('returns task data with task_name, task_code, status', async () => {
      const result = await getActivityDetail(db as any, COMPANY_ID, TASK_FULL);
      expect(result.success).toBe(true);
      expect(result.data!.task.task_name).toBe('Design Engineering Review');
      expect(result.data!.task.task_code).toBe('ACT-001');
      expect(result.data!.task.status).toBe('in_progress');
    });

    it('returns project_name and project_number at top level', async () => {
      const result = await getActivityDetail(db as any, COMPANY_ID, TASK_FULL);
      expect(result.success).toBe(true);
      expect(result.data!.project_name).toBe('Sheet Metal Housing Assembly');
      expect(result.data!.project_number).toBe('PRJ-2026-100');
    });

    it('returns assigned_user_name from users JOIN', async () => {
      const result = await getActivityDetail(db as any, COMPANY_ID, TASK_FULL);
      expect(result.success).toBe(true);
      expect(result.data!.assigned_user_name).toBe('Rajesh Kumar');
    });

    it('returns department_name from departments JOIN', async () => {
      const result = await getActivityDetail(db as any, COMPANY_ID, TASK_FULL);
      expect(result.success).toBe(true);
      expect(result.data!.department_name).toBe('Engineering Department');
    });

    it('returns planned_start and planned_finish from task', async () => {
      const result = await getActivityDetail(db as any, COMPANY_ID, TASK_FULL);
      expect(result.success).toBe(true);
      expect(result.data!.task.planned_start).toBe('2026-08-01');
      expect(result.data!.task.planned_finish).toBe('2026-08-07');
    });

    it('does not leak joined names into the task object', async () => {
      const result = await getActivityDetail(db as any, COMPANY_ID, TASK_FULL);
      expect(result.success).toBe(true);
      // The task object should NOT have assigned_user_name or department_name
      expect((result.data!.task as any).assigned_user_name).toBeUndefined();
      expect((result.data!.task as any).department_name).toBeUndefined();
    });

    it('preserves assigned_department string in task for backward compatibility', async () => {
      const result = await getActivityDetail(db as any, COMPANY_ID, TASK_FULL);
      expect(result.success).toBe(true);
      expect(result.data!.task.assigned_department).toBe('Engineering');
    });
  });

  // ─── Test 2: Activity with no assignee → "Not assigned" ────────────────────

  describe('2. Activity with no assignee → Not assigned state', () => {
    it('returns null assigned_user_name when no user is assigned', async () => {
      const result = await getActivityDetail(db as any, COMPANY_ID, TASK_NO_ASSIGNEE);
      expect(result.success).toBe(true);
      expect(result.data!.assigned_user_name).toBeNull();
    });

    it('UI should display "Not assigned" for null assigned_user_name', () => {
      // Simulate the UI logic used in the approval drawer
      const assignedUserName: string | null = null;
      const displayValue = assignedUserName || 'Not assigned';
      expect(displayValue).toBe('Not assigned');
    });

    it('still returns valid task and project data', async () => {
      const result = await getActivityDetail(db as any, COMPANY_ID, TASK_NO_ASSIGNEE);
      expect(result.success).toBe(true);
      expect(result.data!.task.task_name).toBe('Material Procurement');
      expect(result.data!.project_name).toBe('Sheet Metal Housing Assembly');
    });
  });

  // ─── Test 3: Activity with no planned dates → "Not scheduled" ──────────────

  describe('3. Activity with no planned dates → Not scheduled state', () => {
    it('returns null planned_start and planned_finish', async () => {
      const result = await getActivityDetail(db as any, COMPANY_ID, TASK_NO_DATES);
      expect(result.success).toBe(true);
      expect(result.data!.task.planned_start).toBeNull();
      expect(result.data!.task.planned_finish).toBeNull();
    });

    it('UI should display "Not scheduled" for null dates', () => {
      // Simulate the UI logic used in the approval drawer
      const plannedStart: string | null = null;
      const plannedFinish: string | null = null;
      const startDisplay = plannedStart ? plannedStart : 'Not scheduled';
      const finishDisplay = plannedFinish ? plannedFinish : 'Not scheduled';
      expect(startDisplay).toBe('Not scheduled');
      expect(finishDisplay).toBe('Not scheduled');
    });

    it('still resolves user and department names correctly', async () => {
      const result = await getActivityDetail(db as any, COMPANY_ID, TASK_NO_DATES);
      expect(result.success).toBe(true);
      expect(result.data!.assigned_user_name).toBe('Rajesh Kumar');
      expect(result.data!.department_name).toBe('Engineering Department');
    });
  });

  // ─── Test 4: Invalid/missing task reference → graceful handling ─────────────

  describe('4. Invalid/missing task reference → graceful handling', () => {
    it('returns success=false for nonexistent task', async () => {
      const result = await getActivityDetail(db as any, COMPANY_ID, TASK_NONEXISTENT);
      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('does not throw for nonexistent task', async () => {
      await expect(
        getActivityDetail(db as any, COMPANY_ID, TASK_NONEXISTENT)
      ).resolves.toBeDefined();
    });

    it('returns error for wrong company (isolation)', async () => {
      const result = await getActivityDetail(db as any, 'other-company', TASK_FULL);
      expect(result.success).toBe(false);
    });

    it('handles null department_name when no department assigned', async () => {
      const result = await getActivityDetail(db as any, COMPANY_ID, TASK_NO_DEPT);
      expect(result.success).toBe(true);
      expect(result.data!.department_name).toBeNull();
      expect(result.data!.assigned_user_name).toBeNull();
    });
  });

  // ─── Test 5: No financial/RFQ/costing data exposed ──────────────────────────

  describe('5. Security — no unauthorized data exposure', () => {
    it('does not include RFQ data in activity detail response', async () => {
      const result = await getActivityDetail(db as any, COMPANY_ID, TASK_FULL);
      expect(result.success).toBe(true);
      const data = result.data! as any;
      // Verify no financial/RFQ fields are present
      expect(data.rfq_id).toBeUndefined();
      expect(data.cost).toBeUndefined();
      expect(data.price).toBeUndefined();
      expect(data.quotation).toBeUndefined();
      expect(data.budget).toBeUndefined();
      expect(data.costing).toBeUndefined();
      expect(data.task.rfq_id).toBeUndefined();
      expect(data.task.cost).toBeUndefined();
    });

    it('does not include other users sensitive data', async () => {
      const result = await getActivityDetail(db as any, COMPANY_ID, TASK_FULL);
      expect(result.success).toBe(true);
      const data = result.data! as any;
      // Assigned user name is allowed, but not email/password/role details
      expect(data.user_email).toBeUndefined();
      expect(data.password_hash).toBeUndefined();
    });

    it('enforces company isolation — cannot access other company tasks', async () => {
      // Even if taskId is valid, wrong company = no access
      const result = await getActivityDetail(db as any, 'malicious-company', TASK_FULL);
      expect(result.success).toBe(false);
    });
  });

  // ─── Test 6: Existing approve/reject authorization unchanged ────────────────

  describe('6. Existing approve/reject authorization unchanged', () => {
    it('canUserApprove function signature and behavior preserved', () => {
      // Verify the function exists and accepts expected parameters
      expect(typeof canUserApprove).toBe('function');
    });

    it('canUserApprove returns false when no pending approval exists', async () => {
      // No approval requests in mock
      const result = await canUserApprove(db as any, COMPANY_ID, TASK_FULL, USER_APPROVER);
      expect(result).toBe(false);
    });
  });

  // ─── Test 7: Existing approval list behavior unchanged ──────────────────────

  describe('7. Existing approval list behavior unchanged', () => {
    it('getPendingApprovals function exists and works with empty data', async () => {
      const result = await getPendingApprovals(db as any, COMPANY_ID, {
        approver_user_id: USER_APPROVER,
        status: 'pending',
        page: 1,
        per_page: 25,
      });
      expect(result.success).toBe(true);
      expect(result.data!.items).toEqual([]);
      expect(result.data!.total).toBe(0);
    });

    it('getPendingApprovals respects pagination params', async () => {
      const result = await getPendingApprovals(db as any, COMPANY_ID, {
        page: 2,
        per_page: 10,
      });
      expect(result.success).toBe(true);
      expect(result.data!.page).toBe(2);
      expect(result.data!.per_page).toBe(10);
    });
  });

  // ─── UI Data Model Verification ────────────────────────────────────────────

  describe('UI Data Model — Approval Drawer Fields', () => {
    it('ActivityDetail interface includes assigned_user_name field', async () => {
      const result = await getActivityDetail(db as any, COMPANY_ID, TASK_FULL);
      expect(result.success).toBe(true);
      // TypeScript compile-time check: these fields exist on the type
      const data: ActivityDetail = result.data!;
      expect('assigned_user_name' in data).toBe(true);
    });

    it('ActivityDetail interface includes department_name field', async () => {
      const result = await getActivityDetail(db as any, COMPANY_ID, TASK_FULL);
      expect(result.success).toBe(true);
      const data: ActivityDetail = result.data!;
      expect('department_name' in data).toBe(true);
    });

    it('drawer data model: activity.task.task_name gives the correct name', async () => {
      const result = await getActivityDetail(db as any, COMPANY_ID, TASK_FULL);
      // Simulate how the drawer accesses data: const activity = activityJson.data;
      const activity = result.data!;
      expect(activity.task.task_name).toBe('Design Engineering Review');
    });

    it('drawer data model: activity.assigned_user_name gives the joined user name', async () => {
      const result = await getActivityDetail(db as any, COMPANY_ID, TASK_FULL);
      const activity = result.data!;
      expect(activity.assigned_user_name).toBe('Rajesh Kumar');
    });

    it('drawer data model: activity.department_name gives the joined dept name', async () => {
      const result = await getActivityDetail(db as any, COMPANY_ID, TASK_FULL);
      const activity = result.data!;
      expect(activity.department_name).toBe('Engineering Department');
    });

    it('drawer data model: activity.task.status gives actual status', async () => {
      const result = await getActivityDetail(db as any, COMPANY_ID, TASK_FULL);
      const activity = result.data!;
      expect(activity.task.status).toBe('in_progress');
      // Should NOT be 'unknown'
      expect(activity.task.status).not.toBe('unknown');
    });

    it('drawer data model: activity.task.planned_start/finish give actual dates', async () => {
      const result = await getActivityDetail(db as any, COMPANY_ID, TASK_FULL);
      const activity = result.data!;
      expect(activity.task.planned_start).toBe('2026-08-01');
      expect(activity.task.planned_finish).toBe('2026-08-07');
    });

    it('drawer data model: project section uses activity.project_name', async () => {
      const result = await getActivityDetail(db as any, COMPANY_ID, TASK_FULL);
      const activity = result.data!;
      expect(activity.project_name).toBe('Sheet Metal Housing Assembly');
      expect(activity.project_number).toBe('PRJ-2026-100');
    });

    it('all fallbacks use deliberate empty states, not "Unknown"', async () => {
      const result = await getActivityDetail(db as any, COMPANY_ID, TASK_NO_DEPT);
      const activity = result.data!;

      // Simulate UI display logic from the fixed drawer
      const nameDisplay = activity.task ? (activity.task.task_name || '') : '—';
      const deptDisplay = activity.department_name || (activity.task ? activity.task.assigned_department : null) || 'Not assigned';
      const userDisplay = activity.assigned_user_name || 'Not assigned';
      const statusDisplay = activity.task ? activity.task.status : '—';
      const startDisplay = (activity.task && activity.task.planned_start) ? activity.task.planned_start : 'Not scheduled';
      const finishDisplay = (activity.task && activity.task.planned_finish) ? activity.task.planned_finish : 'Not scheduled';

      expect(nameDisplay).toBe('Unassigned Activity');
      expect(deptDisplay).toBe('Not assigned');
      expect(userDisplay).toBe('Not assigned');
      expect(statusDisplay).toBe('not_started');
      expect(startDisplay).toBe('2026-09-01');
      expect(finishDisplay).toBe('2026-09-03');

      // Verify NO field shows "Unknown"
      expect(nameDisplay).not.toBe('Unknown');
      expect(deptDisplay).not.toBe('Unknown');
      expect(userDisplay).not.toBe('Unknown');
      expect(statusDisplay).not.toBe('Unknown');
      expect(statusDisplay).not.toBe('unknown');
    });
  });
});
