/**
 * Ownership State Regression Tests — Phase 8.5 Final Correctness Pass
 *
 * Verifies ALL ownership invariants across the five mutation paths:
 *   1. autoAssignActivities()
 *   2. reassignActivity()
 *   3. repairProjectOwnership()
 *   4. createManualActivity()
 *   5. updateActivityAssignment()
 *
 * Cases A-R cover every ownership transition scenario.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { reassignActivity } from '../src/lib/project-instance/activity-ownership-service';
import { updateActivityAssignment } from '../src/lib/project-instance/activity-execution-service';
import { determineNotificationType } from '../src/lib/project-instance/activity-assignment-notification-service';
import * as fs from 'fs';

// ─── D1 Mock ──────────────────────────────────────────────────────────────────

class Stmt {
  private sql: string;
  private params: any[] = [];
  private db: OwnershipD1Mock;
  constructor(db: OwnershipD1Mock, sql: string) { this.db = db; this.sql = sql; }
  bind(...args: any[]) { this.params = args; return this; }
  async first<T>(): Promise<T | null> { return this.db._query(this.sql, this.params, 'first') as any; }
  async all<T>(): Promise<{ results: T[] }> { return { results: this.db._query(this.sql, this.params, 'all') as any }; }
  async run() { this.db._query(this.sql, this.params, 'run'); return { success: true }; }
}

class OwnershipD1Mock {
  public tasks: any[] = [];
  public projects: any[] = [];
  public departments: any[] = [];
  public teamMembers: any[] = [];
  public teamMappings: any[] = [];
  public assignmentHistory: any[] = [];
  public notifications: any[] = [];
  public communications: any[] = [];
  public users: any[] = [];

  prepare(sql: string) { return new Stmt(this, sql); }

  async batch(stmts: any[]) {
    for (const stmt of stmts) {
      if (stmt && typeof stmt.run === 'function') {
        await stmt.run();
      }
    }
    return stmts.map(() => ({ success: true }));
  }

  _query(sql: string, params: any[], mode: string): any {
    const s = sql.toLowerCase().replace(/\s+/g, ' ').trim();

    // ── SELECT from project_tasks (single)
    if (s.includes('select') && s.includes('from project_tasks') && s.includes('where') && mode === 'first') {
      const taskId = params[0];
      const companyId = params[1];
      return this.tasks.find(t => t.id === taskId && t.company_id === companyId) || null;
    }

    // ── SELECT from project_tasks (all — for autoAssign/repair)
    if (s.includes('from project_tasks') && mode === 'all') {
      const companyId = params[0];
      const projectId = params[1];
      return this.tasks.filter(t => t.company_id === companyId && t.project_id === projectId);
    }

    // ── SELECT from departments
    if (s.includes('from departments') && mode === 'first') {
      const deptId = params[0];
      const companyId = params[1];
      return this.departments.find(d => d.id === deptId && d.company_id === companyId) || null;
    }

    // ── SELECT from project_team_mappings
    if (s.includes('from project_team_mappings') && mode === 'all') {
      const companyId = params[0];
      const projectId = params[1];
      return this.teamMappings.filter(m => m.company_id === companyId && m.project_id === projectId);
    }

    // ── SELECT from projects
    if (s.includes('from projects') && mode === 'first') {
      const projectId = params[0];
      const companyId = params[1];
      return this.projects.find(p => p.id === projectId && p.company_id === companyId) || null;
    }

    // ── SELECT from activity_assignment_history
    if (s.includes('from activity_assignment_history') && mode === 'first') {
      if (this.assignmentHistory.length > 0) {
        return this.assignmentHistory[this.assignmentHistory.length - 1];
      }
      return { id: 'hist-' + Math.random().toString(36).slice(2, 10) };
    }

    // ── SELECT from users (canonical table for user lookup and existence validation)
    // Handles: SELECT name FROM users WHERE id = ? AND company_id = ?
    //      and: SELECT id FROM users WHERE id = ? AND company_id = ?
    //      and: SELECT id, department_id FROM users WHERE id = ? AND company_id = ? AND (is_active = 1 OR status = 'active')
    if (s.includes('from users') && mode === 'first') {
      const userId = params[0];
      const companyId = params[1];
      // Try users array first (preferred), fall back to teamMembers for legacy data
      const user = this.users.find(u => u.id === userId) ||
                   this.teamMembers.find(m => m.id === userId);
      if (!user) return null;
      // Enforce company scope when the query is company-scoped (2+ params).
      if (companyId !== undefined && user.company_id !== undefined && user.company_id !== companyId) {
        return null;
      }
      // Enforce active-user rule when the query filters on active status.
      if (s.includes('is_active') || s.includes("status = 'active'")) {
        const isActive = user.is_active === 1 || user.status === 'active';
        if (!isActive) return null;
      }
      return {
        id: user.id,
        name: user.name || user.email || 'Test User',
        company_id: user.company_id,
        department_id: user.department_id ?? null,
      };
    }

    // ── INSERT INTO activity_assignment_history
    if (s.includes('insert into activity_assignment_history')) {
      const entry: any = { id: params[0], company_id: params[1], project_id: params[2], task_id: params[3], action: params[4] };
      if (params.length >= 13) {
        entry.from_department_id = params[5];
        entry.to_department_id = params[6];
        entry.from_department_name = params[7];
        entry.to_department_name = params[8];
        entry.from_user_id = params[9];
        entry.to_user_id = params[10];
        entry.reason = params[11];
        entry.performed_by = params[12];
        entry.performed_at = params[13];
      }
      this.assignmentHistory.push(entry);
      return null;
    }

    // ── INSERT INTO audit_log
    if (s.includes('insert into') && s.includes('audit')) {
      return null;
    }

    // ── INSERT INTO notifications / activity_communications / activity_communication_recipients / email_queue
    if (s.includes('insert into')) {
      return null;
    }

    // ── UPDATE project_tasks
    if (s.includes('update project_tasks')) {
      const taskId = params[params.length - 2];
      const companyId = params[params.length - 1];
      const task = this.tasks.find(t => t.id === taskId && t.company_id === companyId);
      if (task) {
        // Full ownership update from reassignActivity
        if (s.includes('assigned_department_id =') && s.includes('assignment_source =') && s.includes('assignment_status =')) {
          task.assigned_department_id = params[0];
          task.assigned_department = params[1];
          task.assigned_user_id = params[2];
          // assignment_source is literal 'manual' in SQL, assignment_status is param[3]
          task.assignment_source = 'manual';
          task.assignment_status = params[3];
          task.updated_at = params[4];
        }
      }
      return null;
    }

    // ── UPDATE other tables
    if (s.includes('update')) {
      return null;
    }

    // ── SELECT 1 (existence checks)
    if (s.includes('select 1') && mode === 'first') {
      return null;
    }

    // Default
    if (mode === 'first') return null;
    if (mode === 'all') return [];
    return null;
  }
}

// ─── Test Data Factory ────────────────────────────────────────────────────────

const COMPANY_ID = 'company-1';
const PROJECT_ID = 'project-1';
const USER_RAHUL = 'user-rahul';
const USER_PRIYA = 'user-priya';
const USER_ADMIN = 'user-admin';
// A user who belongs to the Purchase department (for combined dept+user change tests).
const USER_PURCHASE = 'user-purchase';
const DEPT_SOURCING_ID = 'dept-sourcing';
const DEPT_PURCHASE_ID = 'dept-purchase';

function createMockDb(): OwnershipD1Mock {
  const db = new OwnershipD1Mock();
  db.tasks = [{
    id: 'task-1',
    company_id: COMPANY_ID,
    project_id: PROJECT_ID,
    task_name: 'Test Activity',
    task_code: 'T-001',
    status: 'in_progress',
    assigned_department_id: DEPT_SOURCING_ID,
    assigned_department: 'Sourcing',
    assigned_user_id: null,
    assignment_source: null,
    assignment_status: 'unassigned',
    progress_percentage: 0,
    priority: 'medium',
    notes: null,
    planned_start: '2026-08-01',
    planned_finish: '2026-08-15',
    actual_start: null,
    actual_finish: null,
    created_by: USER_ADMIN,
    updated_by: USER_ADMIN,
    created_at: '2026-07-29',
    updated_at: '2026-07-29',
  }];
  db.projects = [{
    id: PROJECT_ID,
    company_id: COMPANY_ID,
    project_name: 'Test Project',
    project_number: 'PRJ-001',
    status: 'active',
  }];
  db.departments = [
    { id: DEPT_SOURCING_ID, company_id: COMPANY_ID, department_name: 'Sourcing' },
    { id: DEPT_PURCHASE_ID, company_id: COMPANY_ID, department_name: 'Purchase' },
  ];
  db.teamMembers = [
    { id: USER_RAHUL, company_id: COMPANY_ID, email: 'rahul@test.com' },
    { id: USER_PRIYA, company_id: COMPANY_ID, email: 'priya@test.com' },
    { id: USER_ADMIN, company_id: COMPANY_ID, email: 'admin@test.com' },
  ];
  db.users = [
    { id: USER_RAHUL, email: 'rahul@test.com', name: 'Rahul', company_id: COMPANY_ID, is_active: 1, department_id: DEPT_SOURCING_ID },
    { id: USER_PRIYA, email: 'priya@test.com', name: 'Priya', company_id: COMPANY_ID, is_active: 1, department_id: DEPT_SOURCING_ID },
    { id: USER_PURCHASE, email: 'purchase@test.com', name: 'Purchase Owner', company_id: COMPANY_ID, is_active: 1, department_id: DEPT_PURCHASE_ID },
  ];
  db.assignmentHistory = [];
  return db;
}


// ═══════════════════════════════════════════════════════════════════════════════
// CASE A — NULL → MANUALLY ASSIGNED (Unassigned → Rahul)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Case A — NULL → Manually Assigned', () => {
  let db: OwnershipD1Mock;

  beforeEach(() => {
    db = createMockDb();
    // Task starts unassigned
    db.tasks[0].assigned_user_id = null;
    db.tasks[0].assignment_status = 'unassigned';
    db.tasks[0].assignment_source = null;
  });

  it('reassignActivity sets correct ownership state', async () => {
    const result = await reassignActivity(db as any, COMPANY_ID, {
      task_id: 'task-1',
      new_user_id: USER_RAHUL,
      performed_by: USER_ADMIN,
    });
    expect(result.success).toBe(true);
    expect(result.data!.assigned_user_id).toBe(USER_RAHUL);
    expect(result.data!.assignment_status).toBe('assigned');
    expect(result.data!.assignment_source).toBe('manual');
  });

  it('task state is atomically consistent after mutation', async () => {
    await reassignActivity(db as any, COMPANY_ID, {
      task_id: 'task-1',
      new_user_id: USER_RAHUL,
      performed_by: USER_ADMIN,
    });
    const task = db.tasks[0];
    expect(task.assigned_user_id).toBe(USER_RAHUL);
    expect(task.assignment_status).toBe('assigned');
    expect(task.assignment_source).toBe('manual');
  });

  it('records manual_assigned history action', async () => {
    await reassignActivity(db as any, COMPANY_ID, {
      task_id: 'task-1',
      new_user_id: USER_RAHUL,
      performed_by: USER_ADMIN,
    });
    const hist = db.assignmentHistory.find(h => h.task_id === 'task-1');
    expect(hist).toBeDefined();
    expect(hist.action).toBe('manual_assigned');
    expect(hist.to_user_id).toBe(USER_RAHUL);
  });

  it('updateActivityAssignment produces same correct state via delegation', async () => {
    const result = await updateActivityAssignment(db as any, COMPANY_ID, USER_ADMIN, {
      task_id: 'task-1',
      assigned_user_id: USER_RAHUL,
    });
    expect(result.success).toBe(true);
    const task = db.tasks[0];
    expect(task.assigned_user_id).toBe(USER_RAHUL);
    expect(task.assignment_status).toBe('assigned');
    expect(task.assignment_source).toBe('manual');
  });

  it('generates assignment notification type', () => {
    const type = determineNotificationType(null, USER_RAHUL);
    expect(type).toBe('assignment');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// CASE B — USER A → USER B (Rahul → Priya)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Case B — User A → User B (Reassignment)', () => {
  let db: OwnershipD1Mock;

  beforeEach(() => {
    db = createMockDb();
    db.tasks[0].assigned_user_id = USER_RAHUL;
    db.tasks[0].assignment_status = 'assigned';
    db.tasks[0].assignment_source = 'auto';
  });

  it('reassignActivity sets correct ownership state', async () => {
    const result = await reassignActivity(db as any, COMPANY_ID, {
      task_id: 'task-1',
      new_user_id: USER_PRIYA,
      performed_by: USER_ADMIN,
    });
    expect(result.success).toBe(true);
    expect(result.data!.assigned_user_id).toBe(USER_PRIYA);
    expect(result.data!.assignment_status).toBe('reassigned');
    expect(result.data!.assignment_source).toBe('manual');
  });

  it('task state atomically consistent', async () => {
    await reassignActivity(db as any, COMPANY_ID, {
      task_id: 'task-1',
      new_user_id: USER_PRIYA,
      performed_by: USER_ADMIN,
    });
    const task = db.tasks[0];
    expect(task.assigned_user_id).toBe(USER_PRIYA);
    expect(task.assignment_status).toBe('reassigned');
    expect(task.assignment_source).toBe('manual');
  });

  it('records reassigned history action', async () => {
    await reassignActivity(db as any, COMPANY_ID, {
      task_id: 'task-1',
      new_user_id: USER_PRIYA,
      performed_by: USER_ADMIN,
    });
    const hist = db.assignmentHistory.find(h => h.task_id === 'task-1');
    expect(hist).toBeDefined();
    expect(hist.action).toBe('reassigned');
    expect(hist.from_user_id).toBe(USER_RAHUL);
    expect(hist.to_user_id).toBe(USER_PRIYA);
  });

  it('updateActivityAssignment produces same state via delegation', async () => {
    const result = await updateActivityAssignment(db as any, COMPANY_ID, USER_ADMIN, {
      task_id: 'task-1',
      assigned_user_id: USER_PRIYA,
    });
    expect(result.success).toBe(true);
    const task = db.tasks[0];
    expect(task.assigned_user_id).toBe(USER_PRIYA);
    expect(task.assignment_status).toBe('reassigned');
    expect(task.assignment_source).toBe('manual');
  });

  it('generates reassignment notification type', () => {
    const type = determineNotificationType(USER_RAHUL, USER_PRIYA);
    expect(type).toBe('reassignment');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// CASE C — USER → NULL (Rahul → Unassigned)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Case C — User → NULL (Unassignment)', () => {
  let db: OwnershipD1Mock;

  beforeEach(() => {
    db = createMockDb();
    db.tasks[0].assigned_user_id = USER_RAHUL;
    db.tasks[0].assignment_status = 'assigned';
    db.tasks[0].assignment_source = 'manual';
  });

  it('reassignActivity sets correct ownership state', async () => {
    const result = await reassignActivity(db as any, COMPANY_ID, {
      task_id: 'task-1',
      new_user_id: null,
      performed_by: USER_ADMIN,
    });
    expect(result.success).toBe(true);
    expect(result.data!.assigned_user_id).toBeNull();
    expect(result.data!.assignment_status).toBe('unassigned');
    expect(result.data!.assignment_source).toBe('manual');
  });

  it('records unassigned history action', async () => {
    await reassignActivity(db as any, COMPANY_ID, {
      task_id: 'task-1',
      new_user_id: null,
      performed_by: USER_ADMIN,
    });
    const hist = db.assignmentHistory.find(h => h.task_id === 'task-1');
    expect(hist).toBeDefined();
    expect(hist.action).toBe('unassigned');
    expect(hist.from_user_id).toBe(USER_RAHUL);
    expect(hist.to_user_id).toBeNull();
  });

  it('updateActivityAssignment produces unassigned state via delegation', async () => {
    const result = await updateActivityAssignment(db as any, COMPANY_ID, USER_ADMIN, {
      task_id: 'task-1',
      assigned_user_id: null,
    });
    expect(result.success).toBe(true);
    const task = db.tasks[0];
    expect(task.assigned_user_id).toBeNull();
    expect(task.assignment_status).toBe('unassigned');
  });

  it('generates unassignment notification type', () => {
    const type = determineNotificationType(USER_RAHUL, null);
    expect(type).toBe('unassignment');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// CASE D — SAME USER (Rahul → Rahul)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Case D — Same User (No-Op)', () => {
  let db: OwnershipD1Mock;

  beforeEach(() => {
    db = createMockDb();
    db.tasks[0].assigned_user_id = USER_RAHUL;
    db.tasks[0].assignment_status = 'assigned';
    db.tasks[0].assignment_source = 'auto';
  });

  it('updateActivityAssignment detects no change and skips mutation', async () => {
    const result = await updateActivityAssignment(db as any, COMPANY_ID, USER_ADMIN, {
      task_id: 'task-1',
      assigned_user_id: USER_RAHUL,
    });
    expect(result.success).toBe(true);
    // No history should be created for same-user no-op
    expect(db.assignmentHistory.length).toBe(0);
  });

  it('does not generate notification for same user', () => {
    const type = determineNotificationType(USER_RAHUL, USER_RAHUL);
    expect(type).toBeNull();
  });

  it('assignment_status remains consistent after no-op', async () => {
    await updateActivityAssignment(db as any, COMPANY_ID, USER_ADMIN, {
      task_id: 'task-1',
      assigned_user_id: USER_RAHUL,
    });
    const task = db.tasks[0];
    expect(task.assignment_status).toBe('assigned');
    expect(task.assignment_source).toBe('auto'); // preserved, not changed to manual
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// CASE E — DEPARTMENT-ONLY CHANGE (user retained)
//
// Strengthened invariant: after any mutation, a retained assigned user must still
// belong to the effective department. So a department-only change that would leave
// an incompatible user in place is REJECTED; if the retained user belongs to the
// new department it is ACCEPTED.
// ═══════════════════════════════════════════════════════════════════════════════

describe('Case E — Department-Only Change', () => {
  let db: OwnershipD1Mock;

  beforeEach(() => {
    db = createMockDb();
    db.tasks[0].assigned_user_id = USER_RAHUL;
    db.tasks[0].assigned_department_id = DEPT_SOURCING_ID;
    db.tasks[0].assigned_department = 'Sourcing';
    db.tasks[0].assignment_status = 'assigned';
    db.tasks[0].assignment_source = 'auto';
  });

  it('REJECTS department-only change that retains an incompatible user', async () => {
    // Rahul belongs to Sourcing; moving the activity to Purchase while keeping
    // Rahul would violate the department↔user invariant.
    const result = await reassignActivity(db as any, COMPANY_ID, {
      task_id: 'task-1',
      new_department_id: DEPT_PURCHASE_ID,
      performed_by: USER_ADMIN,
    });
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/does not belong to the selected department/i);
    // Task must remain unchanged.
    expect(db.tasks[0].assigned_department_id).toBe(DEPT_SOURCING_ID);
    expect(db.tasks[0].assigned_user_id).toBe(USER_RAHUL);
  });

  it('ACCEPTS department-only change when the retained user belongs to the new department', async () => {
    // Retained user (Purchase owner) already belongs to the target department.
    db.tasks[0].assigned_user_id = USER_PURCHASE;
    const result = await reassignActivity(db as any, COMPANY_ID, {
      task_id: 'task-1',
      new_department_id: DEPT_PURCHASE_ID,
      performed_by: USER_ADMIN,
    });
    expect(result.success).toBe(true);
    expect(result.data!.assigned_department_id).toBe(DEPT_PURCHASE_ID);
    expect(result.data!.assigned_department).toBe('Purchase');
    expect(result.data!.assigned_user_id).toBe(USER_PURCHASE);
    expect(result.data!.assignment_status).toBe('assigned');
  });

  it('records department_changed history (retained-user belongs to new dept)', async () => {
    db.tasks[0].assigned_user_id = USER_PURCHASE;
    await reassignActivity(db as any, COMPANY_ID, {
      task_id: 'task-1',
      new_department_id: DEPT_PURCHASE_ID,
      performed_by: USER_ADMIN,
    });
    const hist = db.assignmentHistory.find(h => h.task_id === 'task-1');
    expect(hist).toBeDefined();
    expect(hist.action).toBe('department_changed');
  });

  it('does not generate user reassignment notification', () => {
    // Department-only means user didn't change
    const type = determineNotificationType(USER_RAHUL, USER_RAHUL);
    expect(type).toBeNull();
  });

  it('updateActivityAssignment handles dept-only change via delegation (compatible user)', async () => {
    db.tasks[0].assigned_user_id = USER_PURCHASE;
    const result = await updateActivityAssignment(db as any, COMPANY_ID, USER_ADMIN, {
      task_id: 'task-1',
      assigned_department_id: DEPT_PURCHASE_ID,
    });
    expect(result.success).toBe(true);
    const task = db.tasks[0];
    expect(task.assigned_department_id).toBe(DEPT_PURCHASE_ID);
    expect(task.assigned_department).toBe('Purchase');
    expect(task.assigned_user_id).toBe(USER_PURCHASE);
    expect(task.assignment_status).toBe('assigned');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// CASE F — DEPARTMENT + USER CHANGE (Sourcing/Rahul → Purchase/Priya)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Case F — Department + User Change', () => {
  let db: OwnershipD1Mock;

  beforeEach(() => {
    db = createMockDb();
    db.tasks[0].assigned_user_id = USER_RAHUL;
    db.tasks[0].assigned_department_id = DEPT_SOURCING_ID;
    db.tasks[0].assigned_department = 'Sourcing';
    db.tasks[0].assignment_status = 'assigned';
    db.tasks[0].assignment_source = 'auto';
  });

  it('reassignActivity handles combined department+user change', async () => {
    const result = await reassignActivity(db as any, COMPANY_ID, {
      task_id: 'task-1',
      new_department_id: DEPT_PURCHASE_ID,
      new_user_id: USER_PURCHASE,
      performed_by: USER_ADMIN,
    });
    expect(result.success).toBe(true);
    expect(result.data!.assigned_department_id).toBe(DEPT_PURCHASE_ID);
    expect(result.data!.assigned_department).toBe('Purchase');
    expect(result.data!.assigned_user_id).toBe(USER_PURCHASE);
    expect(result.data!.assignment_status).toBe('reassigned');
    expect(result.data!.assignment_source).toBe('manual');
  });

  it('records reassigned history for user change', async () => {
    await reassignActivity(db as any, COMPANY_ID, {
      task_id: 'task-1',
      new_department_id: DEPT_PURCHASE_ID,
      new_user_id: USER_PURCHASE,
      performed_by: USER_ADMIN,
    });
    const hist = db.assignmentHistory.find(h => h.task_id === 'task-1');
    expect(hist).toBeDefined();
    expect(hist.action).toBe('reassigned');
    expect(hist.from_user_id).toBe(USER_RAHUL);
    expect(hist.to_user_id).toBe(USER_PURCHASE);
  });

  it('generates reassignment notification', () => {
    const type = determineNotificationType(USER_RAHUL, USER_PURCHASE);
    expect(type).toBe('reassignment');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// CASE G — AUTO ASSIGNMENT (successful)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Case G — Auto Assignment', () => {
  it('autoAssignActivities sets source=auto, status=assigned (source inspection)', () => {
    const content = fs.readFileSync('src/lib/project-instance/activity-ownership-service.ts', 'utf-8');
    // Verify auto-assignment SQL sets correct values
    expect(content).toContain("assignment_source = 'auto'");
    expect(content).toContain("assignment_status = 'assigned'");
  });

  it('auto-assignment history uses auto_assigned action', () => {
    const content = fs.readFileSync('src/lib/project-instance/activity-ownership-service.ts', 'utf-8');
    expect(content).toContain("'auto_assigned'");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// CASE H — AUTO ASSIGNMENT FAILURE (no owner resolved)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Case H — Auto Assignment Failure (No Owner)', () => {
  it('autoAssignActivities sets status=unassigned, user=NULL for failed resolution', () => {
    const content = fs.readFileSync('src/lib/project-instance/activity-ownership-service.ts', 'utf-8');
    const autoFn = content.slice(
      content.indexOf('export async function autoAssignActivities'),
      content.indexOf('// ─── Manual Reassignment')
    );
    // Verify unassigned path exists
    expect(autoFn).toContain("assigned_user_id = NULL");
    expect(autoFn).toContain("assignment_status = 'unassigned'");
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// CASE I — MANUAL ACTIVITY WITH EXPLICIT USER
// ═══════════════════════════════════════════════════════════════════════════════

describe('Case I — Manual Activity Explicit User', () => {
  it('createManualActivity sets source=manual, status=assigned for explicit user', () => {
    const content = fs.readFileSync('src/lib/project-instance/activity-planning-service.ts', 'utf-8');
    const fn = content.slice(
      content.indexOf('export async function createManualActivity'),
      content.indexOf('// 8b. Record assignment history') > -1
        ? content.indexOf('// 8b. Record assignment history')
        : content.length
    );
    // When user explicitly assigned without department auto-resolution
    expect(fn).toContain("resolvedAssignmentSource = 'manual'");
    expect(fn).toContain("resolvedAssignmentStatus = 'assigned'");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// CASE J — MANUAL ACTIVITY WITH DEPARTMENT AUTO-RESOLUTION
// ═══════════════════════════════════════════════════════════════════════════════

describe('Case J — Manual Activity Department Auto-Resolution', () => {
  it('createManualActivity sets source=auto when auto-resolving from team mapping', () => {
    const content = fs.readFileSync('src/lib/project-instance/activity-planning-service.ts', 'utf-8');
    // When resolved from project_team_mappings
    expect(content).toContain("resolvedAssignmentSource = 'auto'");
    expect(content).toContain("resolvedAssignmentStatus = 'assigned'");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// CASE K — MANUAL ACTIVITY UNRESOLVED
// ═══════════════════════════════════════════════════════════════════════════════

describe('Case K — Manual Activity Unresolved', () => {
  it('createManualActivity sets status=unassigned when no primary owner found', () => {
    const content = fs.readFileSync('src/lib/project-instance/activity-planning-service.ts', 'utf-8');
    expect(content).toContain("resolvedAssignmentStatus = 'unassigned'");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// CASE L — REPAIR ASSIGNMENT
// ═══════════════════════════════════════════════════════════════════════════════

describe('Case L — Repair Assignment', () => {
  it('repairProjectOwnership sets source=auto, status=assigned', () => {
    const content = fs.readFileSync('src/lib/project-instance/activity-ownership-service.ts', 'utf-8');
    const repairFn = content.slice(
      content.indexOf('export async function repairProjectOwnership'),
      content.indexOf('// ─── Auto-Assignment')
    );
    expect(repairFn).toContain("assignment_source = 'auto'");
    expect(repairFn).toContain("assignment_status = 'assigned'");
  });

  it('repair uses auto_assigned history action', () => {
    const content = fs.readFileSync('src/lib/project-instance/activity-ownership-service.ts', 'utf-8');
    const repairFn = content.slice(
      content.indexOf('export async function repairProjectOwnership'),
      content.indexOf('// ─── Auto-Assignment')
    );
    expect(repairFn).toContain("'auto_assigned'");
  });

  it('repair never overwrites manual assignments', () => {
    const content = fs.readFileSync('src/lib/project-instance/activity-ownership-service.ts', 'utf-8');
    const repairFn = content.slice(
      content.indexOf('export async function repairProjectOwnership'),
      content.indexOf('// ─── Auto-Assignment')
    );
    expect(repairFn).toContain("assignment_source === 'manual'");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// CASE M — CROSS-COMPANY USER
// ═══════════════════════════════════════════════════════════════════════════════

describe('Case M — Cross-Company User Blocked', () => {
  let db: OwnershipD1Mock;

  beforeEach(() => {
    db = createMockDb();
    db.tasks[0].assigned_user_id = null;
    db.tasks[0].assignment_status = 'unassigned';
  });

  it('updateActivityAssignment blocks cross-company user before mutation', async () => {
    // User not in team_members for this company
    const result = await updateActivityAssignment(db as any, COMPANY_ID, USER_ADMIN, {
      task_id: 'task-1',
      assigned_user_id: 'cross-company-user',
    });
    expect(result.success).toBe(false);
    expect(result.error).toContain('not found');
    // Task should NOT have been mutated
    expect(db.tasks[0].assigned_user_id).toBeNull();
  });

  it('reassignActivity blocks non-existent department', async () => {
    const result = await reassignActivity(db as any, COMPANY_ID, {
      task_id: 'task-1',
      new_department_id: 'dept-nonexistent',
      performed_by: USER_ADMIN,
    });
    expect(result.success).toBe(false);
    expect(result.error).toContain('not found');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// CASE N — INACTIVE USER
// ═══════════════════════════════════════════════════════════════════════════════

describe('Case N — Inactive User Behavior', () => {
  it('notification service validates user is_active before sending', () => {
    const content = fs.readFileSync('src/lib/project-instance/activity-assignment-notification-service.ts', 'utf-8');
    expect(content).toContain('is_active');
    // loadAndValidateUser checks active status
    expect(content).toContain('loadAndValidateUser');
  });

  it('assignment notification skips inactive users without error', () => {
    const content = fs.readFileSync('src/lib/project-instance/activity-assignment-notification-service.ts', 'utf-8');
    // Should have a check that returns null for inactive
    expect(content).toContain('inactive');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// CASE O — PERMISSION PARITY
// ═══════════════════════════════════════════════════════════════════════════════

describe('Case O — Permission Parity', () => {
  it('update_assignment requires isOwnerOrAdmin for user changes', () => {
    const content = fs.readFileSync('src/pages/workspace/api/project-activities.ts', 'utf-8');
    const updateBlock = content.slice(
      content.indexOf("case 'update_assignment'"),
      content.indexOf("case 'record_dates'")
    );
    expect(updateBlock).toContain('isOwnerOrAdmin');
  });

  it('reassign_activity also requires isOwnerOrAdmin', () => {
    const content = fs.readFileSync('src/pages/workspace/api/project-activities.ts', 'utf-8');
    const reassignBlock = content.slice(
      content.indexOf("case 'reassign_activity'"),
      content.indexOf('default:')
    );
    expect(reassignBlock).toContain('isOwnerOrAdmin');
  });

  it('both routes use same permission function', () => {
    const content = fs.readFileSync('src/pages/workspace/api/project-activities.ts', 'utf-8');
    // Both should import and use isOwnerOrAdmin
    expect(content).toContain("import { isOwnerOrAdmin }");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// CASE P — ATOMIC STATE UPDATE
// ═══════════════════════════════════════════════════════════════════════════════

describe('Case P — Atomic State Update', () => {
  it('reassignActivity updates all ownership fields in single SQL statement', () => {
    const content = fs.readFileSync('src/lib/project-instance/activity-ownership-service.ts', 'utf-8');
    const reassignFn = content.slice(
      content.indexOf('export async function reassignActivity'),
      content.indexOf('// ─── Assignment History')
    );
    // Single UPDATE with all fields in one SET clause
    expect(reassignFn).toContain('SET assigned_department_id = ?');
    expect(reassignFn).toContain('assigned_department = ?');
    expect(reassignFn).toContain('assigned_user_id = ?');
    expect(reassignFn).toContain("assignment_source = 'manual'");
    expect(reassignFn).toContain('assignment_status = ?');
  });

  it('reassignActivity uses db.batch for task update + history insert', () => {
    const content = fs.readFileSync('src/lib/project-instance/activity-ownership-service.ts', 'utf-8');
    const reassignFn = content.slice(
      content.indexOf('export async function reassignActivity'),
      content.indexOf('// ─── Assignment History')
    );
    expect(reassignFn).toContain('db.batch([updateStmt, historyStmt])');
  });

  it('updateActivityAssignment no longer uses dynamic SET clause', () => {
    const content = fs.readFileSync('src/lib/project-instance/activity-execution-service.ts', 'utf-8');
    const fn = content.slice(
      content.indexOf('export async function updateActivityAssignment'),
      content.indexOf('export async function recordActivityDates')
    );
    // Should NOT have dynamic SQL building
    expect(fn).not.toContain("updates.push(");
    expect(fn).not.toContain("${updates.join(");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// CASE Q — NO DUPLICATE NOTIFICATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('Case Q — No Duplicate Notification', () => {
  it('updateActivityAssignment does not dispatch its own notification', () => {
    const content = fs.readFileSync('src/lib/project-instance/activity-execution-service.ts', 'utf-8');
    const fn = content.slice(
      content.indexOf('export async function updateActivityAssignment'),
      content.indexOf('export async function recordActivityDates')
    );
    // Should NOT directly call dispatchAssignmentNotification
    expect(fn).not.toContain('dispatchAssignmentNotification');
    // Should NOT directly create assignment history
    expect(fn).not.toContain('INSERT INTO activity_assignment_history');
  });

  it('reassignActivity dispatches notification exactly once per ownership change', () => {
    const content = fs.readFileSync('src/lib/project-instance/activity-ownership-service.ts', 'utf-8');
    const reassignFn = content.slice(
      content.indexOf('export async function reassignActivity'),
      content.indexOf('// ─── Assignment History')
    );
    // Should call dispatchAssignmentNotification exactly once
    const matches = reassignFn.match(/dispatchAssignmentNotification/g);
    expect(matches).toHaveLength(1);
  });

  it('idempotency key prevents duplicate communications', () => {
    const content = fs.readFileSync('src/lib/project-instance/activity-assignment-notification-service.ts', 'utf-8');
    expect(content).toContain('idempotency_key');
    expect(content).toContain('Already sent (idempotency)');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// CASE R — LEGITIMATE OWNERSHIP CYCLE (Rahul → Priya → Rahul)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Case R — Ownership Cycle (Rahul → Priya → Rahul)', () => {
  let db: OwnershipD1Mock;

  beforeEach(() => {
    db = createMockDb();
    db.tasks[0].assigned_user_id = USER_RAHUL;
    db.tasks[0].assignment_status = 'assigned';
    db.tasks[0].assignment_source = 'auto';
  });

  it('second assignment to original user creates new valid ownership event', async () => {
    // Step 1: Rahul → Priya
    await reassignActivity(db as any, COMPANY_ID, {
      task_id: 'task-1',
      new_user_id: USER_PRIYA,
      performed_by: USER_ADMIN,
    });
    expect(db.tasks[0].assigned_user_id).toBe(USER_PRIYA);
    expect(db.tasks[0].assignment_status).toBe('reassigned');

    // Step 2: Priya → Rahul
    await reassignActivity(db as any, COMPANY_ID, {
      task_id: 'task-1',
      new_user_id: USER_RAHUL,
      performed_by: USER_ADMIN,
    });
    expect(db.tasks[0].assigned_user_id).toBe(USER_RAHUL);
    expect(db.tasks[0].assignment_status).toBe('reassigned');
    expect(db.tasks[0].assignment_source).toBe('manual');
  });

  it('each cycle step creates separate history entries', async () => {
    await reassignActivity(db as any, COMPANY_ID, {
      task_id: 'task-1',
      new_user_id: USER_PRIYA,
      performed_by: USER_ADMIN,
    });
    await reassignActivity(db as any, COMPANY_ID, {
      task_id: 'task-1',
      new_user_id: USER_RAHUL,
      performed_by: USER_ADMIN,
    });
    // Should have 2 history entries
    const taskHistory = db.assignmentHistory.filter(h => h.task_id === 'task-1');
    expect(taskHistory.length).toBe(2);
    expect(taskHistory[0].action).toBe('reassigned');
    expect(taskHistory[0].to_user_id).toBe(USER_PRIYA);
    expect(taskHistory[1].action).toBe('reassigned');
    expect(taskHistory[1].to_user_id).toBe(USER_RAHUL);
  });

  it('each step generates independent notification type', () => {
    // Rahul → Priya: reassignment
    expect(determineNotificationType(USER_RAHUL, USER_PRIYA)).toBe('reassignment');
    // Priya → Rahul: also reassignment (new ownership event)
    expect(determineNotificationType(USER_PRIYA, USER_RAHUL)).toBe('reassignment');
  });
});
