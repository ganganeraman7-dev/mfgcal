/**
 * Assign Owner — Department → User Filtering Regression Tests
 *
 * Bug: In the Project Activity "Assign Owner" drawer, selecting a Department
 * (e.g. "Management") still listed users from the ENTIRE company in the
 * "Assign To" dropdown, and the server accepted any user regardless of
 * department. The Department must be authoritative for the available users,
 * both in the UI and on the server.
 *
 * These tests verify:
 *   A. Server-side validation in reassignActivity() (activity-ownership-service):
 *      1. Management department → only Management users accepted
 *      2. Quality department → only Quality users accepted
 *      3. Product Development department → only PD users accepted
 *      4. User from another department is REJECTED
 *      5. User from another company is REJECTED
 *      6. Inactive user cannot be newly assigned
 *      8. An existing valid assignment remains valid when its department matches
 *
 *   B. Frontend behavior (source-level assertions on index.astro):
 *      6/7. Changing department filters + clears incompatible selected user,
 *           "Select user..." remains the first option.
 *
 *   C. API contract (project-team.ts):
 *      The available-users query exposes department_id so the client can filter.
 *
 * Reuses the authoritative users.department_id → departments(id) relationship
 * (migration 073) — NOT access_type. No second data model is introduced.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { reassignActivity } from '../src/lib/project-instance/activity-ownership-service';
import * as fs from 'fs';
import * as path from 'path';

// ─── Minimal D1 mock honoring company / active / department constraints ───────

class Stmt {
  private sql: string;
  private params: any[] = [];
  private db: MockDb;
  constructor(db: MockDb, sql: string) { this.db = db; this.sql = sql; }
  bind(...args: any[]) { this.params = args; return this; }
  async first<T>(): Promise<T | null> { return this.db._query(this.sql, this.params, 'first') as any; }
  async all<T>(): Promise<{ results: T[] }> { return { results: this.db._query(this.sql, this.params, 'all') as any }; }
  async run() { this.db._query(this.sql, this.params, 'run'); return { success: true }; }
}

class MockDb {
  public tasks: any[] = [];
  public projects: any[] = [];
  public departments: any[] = [];
  public users: any[] = [];
  public assignmentHistory: any[] = [];

  prepare(sql: string) { return new Stmt(this, sql); }
  async batch(stmts: any[]) { for (const s of stmts) { if (s?.run) await s.run(); } return stmts.map(() => ({ success: true })); }

  _query(sql: string, params: any[], mode: string): any {
    const s = sql.toLowerCase().replace(/\s+/g, ' ').trim();

    // project_tasks single
    if (s.includes('from project_tasks') && mode === 'first') {
      return this.tasks.find(t => t.id === params[0] && t.company_id === params[1]) || null;
    }
    // departments single
    if (s.includes('from departments') && mode === 'first') {
      return this.departments.find(d => d.id === params[0] && d.company_id === params[1]) || null;
    }
    // projects single
    if (s.includes('from projects') && mode === 'first') {
      return this.projects.find(p => p.id === params[0] && p.company_id === params[1]) || null;
    }
    // users single — honor company scope + active filter + return department_id
    if (s.includes('from users') && mode === 'first') {
      const userId = params[0];
      const companyId = params[1];
      const user = this.users.find(u => u.id === userId);
      if (!user) return null;
      if (companyId !== undefined && user.company_id !== companyId) return null;
      if (s.includes('is_active') || s.includes("status = 'active'")) {
        const active = user.is_active === 1 || user.status === 'active';
        if (!active) return null;
      }
      return { id: user.id, department_id: user.department_id ?? null, company_id: user.company_id };
    }
    // assignment history — return latest
    if (s.includes('from activity_assignment_history') && mode === 'first') {
      return this.assignmentHistory[this.assignmentHistory.length - 1] || { id: 'hist-x' };
    }
    // INSERT history
    if (s.includes('insert into activity_assignment_history')) {
      this.assignmentHistory.push({
        id: params[0], task_id: params[3], action: params[4],
        to_department_id: params[6], to_user_id: params[10],
      });
      return null;
    }
    // UPDATE project_tasks — apply the mutation
    if (s.includes('update project_tasks')) {
      const taskId = params[params.length - 2];
      const companyId = params[params.length - 1];
      const task = this.tasks.find(t => t.id === taskId && t.company_id === companyId);
      if (task && s.includes('assigned_department_id =') && s.includes('assignment_status =')) {
        task.assigned_department_id = params[0];
        task.assigned_department = params[1];
        task.assigned_user_id = params[2];
        task.assignment_source = 'manual';
        task.assignment_status = params[3];
        task.updated_at = params[4];
      }
      return null;
    }
    // Any other insert/update (audit, notifications) — no-op
    if (s.includes('insert into') || s.includes('update')) return null;

    if (mode === 'all') return [];
    return null;
  }
}

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const COMPANY = 'company-A';
const OTHER_COMPANY = 'company-B';
const PROJECT = 'project-1';
const ADMIN = 'user-admin';

const DEPT_MGMT = 'dept-mgmt';
const DEPT_QUALITY = 'dept-quality';
const DEPT_PD = 'dept-pd';

// Users belonging to specific departments (authoritative users.department_id)
const U_MGMT = 'u-mgmt';       // Management, active, company A
const U_QUALITY = 'u-quality'; // Quality, active, company A
const U_PD = 'u-pd';           // Product Development, active, company A
const U_INACTIVE_MGMT = 'u-inactive-mgmt'; // Management, INACTIVE, company A
const U_OTHER_COMPANY = 'u-other-co';      // Management, active, company B

function makeDb(): MockDb {
  const db = new MockDb();
  db.projects = [{ id: PROJECT, company_id: COMPANY, project_name: 'P', project_number: 'PRJ-1' }];
  db.departments = [
    { id: DEPT_MGMT, company_id: COMPANY, department_name: 'Management' },
    { id: DEPT_QUALITY, company_id: COMPANY, department_name: 'Quality' },
    { id: DEPT_PD, company_id: COMPANY, department_name: 'Product Development' },
  ];
  db.users = [
    { id: U_MGMT, company_id: COMPANY, department_id: DEPT_MGMT, is_active: 1, status: 'active' },
    { id: U_QUALITY, company_id: COMPANY, department_id: DEPT_QUALITY, is_active: 1, status: 'active' },
    { id: U_PD, company_id: COMPANY, department_id: DEPT_PD, is_active: 1, status: 'active' },
    { id: U_INACTIVE_MGMT, company_id: COMPANY, department_id: DEPT_MGMT, is_active: 0, status: 'inactive' },
    { id: U_OTHER_COMPANY, company_id: OTHER_COMPANY, department_id: DEPT_MGMT, is_active: 1, status: 'active' },
  ];
  db.tasks = [{
    id: 'task-1',
    company_id: COMPANY,
    project_id: PROJECT,
    task_name: 'Sample Submission',
    assigned_department_id: null,
    assigned_department: null,
    assigned_user_id: null,
    assignment_source: null,
    assignment_status: 'unassigned',
  }];
  return db;
}

// ─── A. Server-side department/company/active validation ──────────────────────

describe('reassignActivity — Department controls valid users (server authoritative)', () => {
  let db: MockDb;
  beforeEach(() => { db = makeDb(); });

  it('Scenario 1: Management department accepts a Management user', async () => {
    const res = await reassignActivity(db as any, COMPANY, {
      task_id: 'task-1', new_department_id: DEPT_MGMT, new_user_id: U_MGMT, performed_by: ADMIN,
    });
    expect(res.success).toBe(true);
    expect(res.data!.assigned_department_id).toBe(DEPT_MGMT);
    expect(res.data!.assigned_user_id).toBe(U_MGMT);
  });

  it('Scenario 2: Quality department accepts a Quality user', async () => {
    const res = await reassignActivity(db as any, COMPANY, {
      task_id: 'task-1', new_department_id: DEPT_QUALITY, new_user_id: U_QUALITY, performed_by: ADMIN,
    });
    expect(res.success).toBe(true);
    expect(res.data!.assigned_user_id).toBe(U_QUALITY);
  });

  it('Scenario 3: Product Development department accepts a PD user', async () => {
    const res = await reassignActivity(db as any, COMPANY, {
      task_id: 'task-1', new_department_id: DEPT_PD, new_user_id: U_PD, performed_by: ADMIN,
    });
    expect(res.success).toBe(true);
    expect(res.data!.assigned_user_id).toBe(U_PD);
  });

  it('Scenario 4: user from a different department is REJECTED', async () => {
    // Management department, but assign a Quality user
    const res = await reassignActivity(db as any, COMPANY, {
      task_id: 'task-1', new_department_id: DEPT_MGMT, new_user_id: U_QUALITY, performed_by: ADMIN,
    });
    expect(res.success).toBe(false);
    expect(res.error).toMatch(/does not belong to the selected department/i);
    // Task must remain unassigned
    expect(db.tasks[0].assigned_user_id).toBeNull();
  });

  it('Scenario 5: user from another company is REJECTED', async () => {
    const res = await reassignActivity(db as any, COMPANY, {
      task_id: 'task-1', new_department_id: DEPT_MGMT, new_user_id: U_OTHER_COMPANY, performed_by: ADMIN,
    });
    expect(res.success).toBe(false);
    expect(res.error).toMatch(/not a valid, active member of this company/i);
    expect(db.tasks[0].assigned_user_id).toBeNull();
  });

  it('Scenario 6: inactive user cannot be newly assigned', async () => {
    const res = await reassignActivity(db as any, COMPANY, {
      task_id: 'task-1', new_department_id: DEPT_MGMT, new_user_id: U_INACTIVE_MGMT, performed_by: ADMIN,
    });
    expect(res.success).toBe(false);
    expect(res.error).toMatch(/not a valid, active member of this company/i);
    expect(db.tasks[0].assigned_user_id).toBeNull();
  });

  it('Scenario 8: existing valid assignment remains valid when its department matches', async () => {
    // Task already assigned to a Management user; a reason-only / same-user
    // re-save (no department change) must still succeed.
    db.tasks[0].assigned_department_id = DEPT_MGMT;
    db.tasks[0].assigned_department = 'Management';
    db.tasks[0].assigned_user_id = U_MGMT;
    db.tasks[0].assignment_status = 'assigned';

    const res = await reassignActivity(db as any, COMPANY, {
      task_id: 'task-1', new_user_id: U_MGMT, performed_by: ADMIN,
    });
    expect(res.success).toBe(true);
    expect(res.data!.assigned_user_id).toBe(U_MGMT);
    expect(res.data!.assigned_department_id).toBe(DEPT_MGMT);
  });

  it('rejects assigning a user to a department they left (department-mismatch on existing dept)', async () => {
    // Activity is in Quality; try to assign a Management user without changing dept
    db.tasks[0].assigned_department_id = DEPT_QUALITY;
    db.tasks[0].assigned_department = 'Quality';
    const res = await reassignActivity(db as any, COMPANY, {
      task_id: 'task-1', new_user_id: U_MGMT, performed_by: ADMIN,
    });
    expect(res.success).toBe(false);
    expect(res.error).toMatch(/does not belong to the selected department/i);
  });

  it('unassigning (null user) is always allowed regardless of department', async () => {
    db.tasks[0].assigned_department_id = DEPT_MGMT;
    db.tasks[0].assigned_user_id = U_MGMT;
    db.tasks[0].assignment_status = 'assigned';
    const res = await reassignActivity(db as any, COMPANY, {
      task_id: 'task-1', new_user_id: null, performed_by: ADMIN,
    });
    expect(res.success).toBe(true);
    expect(res.data!.assigned_user_id).toBeNull();
    expect(res.data!.assignment_status).toBe('unassigned');
  });
});

// ─── A2. Strengthened invariant: RETAINED user validated on department change ──
//
// After ANY mutation, if assigned_user_id != null it MUST belong to the effective
// department + company and be active — including a department-only change that
// retains the existing user.

describe('reassignActivity — retained user must match new department (invariant)', () => {
  let db: MockDb;
  beforeEach(() => {
    db = makeDb();
    // Start: activity assigned to a Quality user within the Quality department.
    db.tasks[0].assigned_department_id = DEPT_QUALITY;
    db.tasks[0].assigned_department = 'Quality';
    db.tasks[0].assigned_user_id = U_QUALITY;
    db.tasks[0].assignment_status = 'assigned';
  });

  it('Invariant 1: existing Quality user + change dept to Management, RETAIN user → REJECT', async () => {
    // Department-only change (no new_user_id) that would leave the Quality user
    // attached to a Management activity.
    const res = await reassignActivity(db as any, COMPANY, {
      task_id: 'task-1', new_department_id: DEPT_MGMT, performed_by: ADMIN,
    });
    expect(res.success).toBe(false);
    expect(res.error).toMatch(/does not belong to the selected department/i);
    // Nothing changed.
    expect(db.tasks[0].assigned_department_id).toBe(DEPT_QUALITY);
    expect(db.tasks[0].assigned_user_id).toBe(U_QUALITY);
  });

  it('Invariant 2: existing Quality user + change dept to Management + user=null → ACCEPT', async () => {
    const res = await reassignActivity(db as any, COMPANY, {
      task_id: 'task-1', new_department_id: DEPT_MGMT, new_user_id: null, performed_by: ADMIN,
    });
    expect(res.success).toBe(true);
    expect(res.data!.assigned_department_id).toBe(DEPT_MGMT);
    expect(res.data!.assigned_user_id).toBeNull();
    expect(res.data!.assignment_status).toBe('unassigned');
  });

  it('Invariant 3a: change dept to a department that CONTAINS the retained user → ACCEPT', async () => {
    // Move the activity to the retained user's actual department (Quality → Quality
    // is a no-op dept; instead retain a user who belongs to the target department).
    db.tasks[0].assigned_user_id = U_MGMT;      // Management user retained
    db.tasks[0].assigned_department_id = DEPT_QUALITY; // currently mismatched on paper
    const res = await reassignActivity(db as any, COMPANY, {
      task_id: 'task-1', new_department_id: DEPT_MGMT, performed_by: ADMIN,
    });
    expect(res.success).toBe(true);
    expect(res.data!.assigned_department_id).toBe(DEPT_MGMT);
    expect(res.data!.assigned_user_id).toBe(U_MGMT);
  });

  it('Invariant 3b: change dept to a department that does NOT contain the retained user → REJECT', async () => {
    db.tasks[0].assigned_user_id = U_MGMT; // Management user
    const res = await reassignActivity(db as any, COMPANY, {
      task_id: 'task-1', new_department_id: DEPT_PD, performed_by: ADMIN, // PD does not contain the Mgmt user
    });
    expect(res.success).toBe(false);
    expect(res.error).toMatch(/does not belong to the selected department/i);
  });

  it('Invariant 4: existing valid Management user + department stays Management → ACCEPT', async () => {
    db.tasks[0].assigned_department_id = DEPT_MGMT;
    db.tasks[0].assigned_department = 'Management';
    db.tasks[0].assigned_user_id = U_MGMT;
    // Re-save with a reason, no department/user change.
    const res = await reassignActivity(db as any, COMPANY, {
      task_id: 'task-1', new_user_id: U_MGMT, reason: 'no-op re-save', performed_by: ADMIN,
    });
    expect(res.success).toBe(true);
    expect(res.data!.assigned_department_id).toBe(DEPT_MGMT);
    expect(res.data!.assigned_user_id).toBe(U_MGMT);
  });

  it('Invariant 5: manipulated request forcing a dept/user mismatch → REJECT', async () => {
    // Attacker sends department=Management but user=Quality user directly.
    const res = await reassignActivity(db as any, COMPANY, {
      task_id: 'task-1', new_department_id: DEPT_MGMT, new_user_id: U_QUALITY, performed_by: ADMIN,
    });
    expect(res.success).toBe(false);
    expect(res.error).toMatch(/does not belong to the selected department/i);
    expect(db.tasks[0].assigned_department_id).toBe(DEPT_QUALITY);
  });

  it('Invariant 6a: retained user from another company (department change) → REJECT', async () => {
    db.tasks[0].assigned_user_id = U_OTHER_COMPANY;
    db.tasks[0].assigned_department_id = DEPT_MGMT;
    const res = await reassignActivity(db as any, COMPANY, {
      task_id: 'task-1', new_department_id: DEPT_MGMT, performed_by: ADMIN,
    });
    expect(res.success).toBe(false);
    expect(res.error).toMatch(/not a valid, active member of this company/i);
  });

  it('Invariant 6b: retained inactive user (department change) → REJECT', async () => {
    db.tasks[0].assigned_user_id = U_INACTIVE_MGMT;
    db.tasks[0].assigned_department_id = DEPT_MGMT;
    const res = await reassignActivity(db as any, COMPANY, {
      task_id: 'task-1', new_department_id: DEPT_MGMT, performed_by: ADMIN,
    });
    expect(res.success).toBe(false);
    expect(res.error).toMatch(/not a valid, active member of this company/i);
  });
});

// ─── B. Frontend source-level assertions (index.astro) ────────────────────────

describe('Assign Owner drawer — frontend filters Assign To by Department', () => {
  const src = fs.readFileSync(
    path.join(__dirname, '../src/pages/workspace/projects/[id]/index.astro'),
    'utf-8'
  );

  it('filters the user list by the selected department using users.department_id', () => {
    expect(src).toContain('allUsers.filter(u => u.department_id === deptId)');
  });

  it('renders "Select user..." as the first option', () => {
    expect(src).toContain("'<option value=\"\">Select user...</option>'");
  });

  it('binds a change listener on the department dropdown to refilter', () => {
    expect(src).toContain("reassignDept.addEventListener('change'");
  });

  it('clears an incompatible selected user when department changes', () => {
    // renderUsersForDept sets the value back to "" when the kept user is not valid
    expect(src).toContain('reassignUser.value = stillValid ? keepUserId :');
  });

  it('does NOT populate Assign To from the full unfiltered user list', () => {
    // The old buggy line mapped available.users directly into the reassign user select.
    expect(src).not.toContain('available.users.map(u => `<option value="${u.id}" ${u.id === task.assigned_user_id');
  });
});

// ─── C. API contract: available users expose department_id ────────────────────

describe('project-team API — available users expose department_id for filtering', () => {
  const src = fs.readFileSync(
    path.join(__dirname, '../src/pages/workspace/api/project-team.ts'),
    'utf-8'
  );

  it('selects department_id in the available-users query', () => {
    expect(src).toContain('name, email, access_type, status, department_id FROM users');
  });
});
