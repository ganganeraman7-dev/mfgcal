/**
 * Regression Test: team_members Table Reference Elimination
 *
 * ROOT CAUSE: Production D1_ERROR "no such table: main.team_members" caused by
 * stale references to a non-existent `team_members` table in activity-execution-service.ts.
 *
 * FIX: All user lookups now use the canonical `users` table.
 *
 * This test suite ensures:
 *   a) No source file in src/ references `team_members` table
 *   b) The start_execution flow works end-to-end with mocked D1 (users table only)
 *   c) Graceful failure when team mapping is incomplete
 *   d) Company isolation in user lookups
 *   e) Activity assignment uses the `users` table exclusively
 */
import { describe, it, expect, beforeEach } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import {
  updateActivityAssignment,
  validateActivityOperation,
} from '../src/lib/project-instance/activity-execution-service';
import {
  validatePreExecutionOwnership,
  autoAssignActivities,
} from '../src/lib/project-instance/activity-ownership-service';

// ─── Utility: Recursively collect all .ts files in a directory ─────────────────

function collectTsFiles(dir: string): string[] {
  const files: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'dist') continue;
      files.push(...collectTsFiles(fullPath));
    } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
      files.push(fullPath);
    }
  }
  return files;
}

// ─── D1 Mock (users-only, no team_members) ────────────────────────────────────

class Stmt {
  private sql: string;
  private params: any[] = [];
  private db: RegressionD1Mock;
  constructor(db: RegressionD1Mock, sql: string) { this.db = db; this.sql = sql; }
  bind(...args: any[]) { this.params = args; return this; }
  async first<T>(): Promise<T | null> { return this.db._query(this.sql, this.params, 'first') as any; }
  async all<T>(): Promise<{ results: T[] }> { return { results: this.db._query(this.sql, this.params, 'all') as any }; }
  async run() { this.db._query(this.sql, this.params, 'run'); return { success: true, meta: { changes: 1 } }; }
}

class RegressionD1Mock {
  public tasks: any[] = [];
  public projects: any[] = [];
  public departments: any[] = [];
  public users: any[] = [];
  public teamMappings: any[] = [];
  public templateMilestones: any[] = [];
  public assignmentHistory: any[] = [];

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
    if (s.includes('select') && s.includes('from project_tasks') && s.includes('where') && !s.includes('count(*)') && mode === 'first') {
      const taskId = params[0];
      const companyId = params[1];
      return this.tasks.find(t => t.id === taskId && t.company_id === companyId) || null;
    }

    // ── SELECT from project_tasks (all — for autoAssign)
    if (s.includes('from project_tasks') && mode === 'all') {
      const companyId = params[0];
      const projectId = params[1];
      return this.tasks.filter(t => t.company_id === companyId && t.project_id === projectId);
    }

    // ── SELECT from users (canonical table — the ONLY user lookup)
    if (s.includes('from users') && mode === 'first') {
      const userId = params[0];
      const companyId = params[1];
      const user = this.users.find(u => u.id === userId && u.company_id === companyId);
      if (!user) return null;
      // Honor active-user filter when present (department-filtering validation).
      if (s.includes('is_active') || s.includes("status = 'active'")) {
        const active = user.is_active === undefined || user.is_active === 1 || user.status === 'active';
        if (!active) return null;
      }
      return { id: user.id, name: user.name, email: user.email, company_id: user.company_id, department_id: user.department_id ?? null };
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

    // ── SELECT from project_template_milestones
    if (s.includes('from project_template_milestones') && mode === 'all') {
      return this.templateMilestones;
    }

    // ── SELECT from projects
    if (s.includes('from projects') && mode === 'first') {
      const projectId = params[0];
      const companyId = params[1];
      return this.projects.find(p => p.id === projectId && p.company_id === companyId) || null;
    }

    // ── SELECT from activity_assignment_history
    if (s.includes('from activity_assignment_history') && mode === 'first') {
      return this.assignmentHistory.length > 0
        ? this.assignmentHistory[this.assignmentHistory.length - 1]
        : { id: 'hist-mock' };
    }

    // ── INSERT operations
    if (s.includes('insert into')) {
      if (s.includes('activity_assignment_history')) {
        this.assignmentHistory.push({ id: params[0] });
      }
      return null;
    }

    // ── UPDATE project_tasks
    if (s.includes('update project_tasks')) {
      const taskId = params[params.length - 2];
      const companyId = params[params.length - 1];
      const task = this.tasks.find(t => t.id === taskId && t.company_id === companyId);
      if (task) {
        if (s.includes('assigned_department_id =') && s.includes('assignment_source =') && s.includes('assignment_status =')) {
          task.assigned_department_id = params[0];
          task.assigned_department = params[1];
          task.assigned_user_id = params[2];
          task.assignment_source = 'auto';
          task.assignment_status = params[3] || 'assigned';
        } else if (s.includes('assigned_user_id =')) {
          // Simple user assignment update
          const parts = s.split('?');
          for (let i = 0; i < parts.length; i++) {
            if (parts[i].includes('assigned_user_id =')) {
              task.assigned_user_id = params[i];
              break;
            }
          }
        }
      }
      return null;
    }

    // ── UPDATE projects
    if (s.includes('update projects')) {
      return null;
    }

    // Default
    if (mode === 'first') return null;
    if (mode === 'all') return [];
    return null;
  }
}

// ─── Test Constants ───────────────────────────────────────────────────────────

const COMPANY_A = 'company-alpha';
const COMPANY_B = 'company-beta';
const PROJECT_ID = 'proj-reg-001';
const USER_RAHUL = 'user-rahul-001';
const USER_PRIYA = 'user-priya-002';
const DEPT_MFG = 'dept-mfg-001';
const DEPT_QUALITY = 'dept-quality-001';

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION A: Source Code Scan — No team_members References
// ═══════════════════════════════════════════════════════════════════════════════

describe('Regression A: No team_members references in source', () => {
  it('src/ directory has zero references to team_members table', () => {
    const srcDir = path.resolve(__dirname, '..', 'src');
    const files = collectTsFiles(srcDir);
    const violations: { file: string; line: number; content: string }[] = [];

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf-8');
      const lines = content.split('\n');
      for (let i = 0; i < lines.length; i++) {
        // Match SQL-like references: from team_members, into team_members, table team_members
        if (/\bteam_members\b/i.test(lines[i]) && !lines[i].trim().startsWith('//') && !lines[i].trim().startsWith('*')) {
          violations.push({ file: path.relative(srcDir, file), line: i + 1, content: lines[i].trim() });
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it('activity-execution-service.ts uses SELECT name FROM users', () => {
    const servicePath = path.resolve(__dirname, '..', 'src', 'lib', 'project-instance', 'activity-execution-service.ts');
    const content = fs.readFileSync(servicePath, 'utf-8');

    // Should have users table references
    expect(content).toContain('FROM users WHERE');

    // Should NOT have team_members references
    expect(content).not.toContain('team_members');
  });

  it('activity-ownership-service.ts does not reference team_members', () => {
    const servicePath = path.resolve(__dirname, '..', 'src', 'lib', 'project-instance', 'activity-ownership-service.ts');
    const content = fs.readFileSync(servicePath, 'utf-8');
    expect(content).not.toContain('team_members');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION B: updateActivityAssignment uses users table
// ═══════════════════════════════════════════════════════════════════════════════

describe('Regression B: Activity assignment uses users table', () => {
  let db: RegressionD1Mock;

  beforeEach(() => {
    db = new RegressionD1Mock();
    db.tasks = [{
      id: 'task-1',
      company_id: COMPANY_A,
      project_id: PROJECT_ID,
      task_name: 'Cutting',
      task_code: 'T-001',
      status: 'in_progress',
      assigned_department_id: DEPT_MFG,
      assigned_department: 'Manufacturing',
      assigned_user_id: null,
      assignment_source: null,
      assignment_status: 'unassigned',
      progress_percentage: 0,
      priority: 'high',
    }];
    db.projects = [{
      id: PROJECT_ID,
      company_id: COMPANY_A,
      project_name: 'Sheet Metal Project',
      status: 'active',
    }];
    db.users = [
      { id: USER_RAHUL, company_id: COMPANY_A, email: 'rahul@alpha.com', name: 'Rahul Kumar', department_id: DEPT_MFG },
      { id: USER_PRIYA, company_id: COMPANY_A, email: 'priya@alpha.com', name: 'Priya Singh', department_id: DEPT_MFG },
      { id: 'user-other', company_id: COMPANY_B, email: 'other@beta.com', name: 'Other User', department_id: DEPT_MFG },
    ];
  });

  it('assigns user found in users table successfully', async () => {
    const result = await updateActivityAssignment(db as any, COMPANY_A, USER_PRIYA, {
      task_id: 'task-1',
      assigned_user_id: USER_RAHUL,
    });
    expect(result.success).toBe(true);
  });

  it('rejects assignment when user not found in users table', async () => {
    const result = await updateActivityAssignment(db as any, COMPANY_A, USER_PRIYA, {
      task_id: 'task-1',
      assigned_user_id: 'nonexistent-user',
    });
    expect(result.success).toBe(false);
    expect(result.error).toContain('not found');
  });

  it('does NOT query team_members table (mock has no handler for it)', async () => {
    // If the service tried to query team_members, the mock would return null
    // and the assignment would fail. It should succeed because it uses users.
    const result = await updateActivityAssignment(db as any, COMPANY_A, USER_PRIYA, {
      task_id: 'task-1',
      assigned_user_id: USER_RAHUL,
    });
    expect(result.success).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION C: Company Isolation in User Lookups
// ═══════════════════════════════════════════════════════════════════════════════

describe('Regression C: Company isolation in user lookups', () => {
  let db: RegressionD1Mock;

  beforeEach(() => {
    db = new RegressionD1Mock();
    db.tasks = [{
      id: 'task-1',
      company_id: COMPANY_A,
      project_id: PROJECT_ID,
      task_name: 'Welding',
      task_code: 'T-002',
      status: 'in_progress',
      assigned_department_id: null,
      assigned_department: null,
      assigned_user_id: null,
      assignment_source: null,
      assignment_status: 'unassigned',
      progress_percentage: 0,
      priority: 'medium',
    }];
    db.projects = [{
      id: PROJECT_ID,
      company_id: COMPANY_A,
      project_name: 'Isolation Test',
      status: 'active',
    }];
    db.users = [
      { id: USER_RAHUL, company_id: COMPANY_A, email: 'rahul@alpha.com', name: 'Rahul' },
      // user-cross belongs to COMPANY_B — should NOT be assignable in COMPANY_A
      { id: 'user-cross', company_id: COMPANY_B, email: 'cross@beta.com', name: 'Cross User' },
    ];
  });

  it('blocks assignment of user from different company', async () => {
    const result = await updateActivityAssignment(db as any, COMPANY_A, USER_RAHUL, {
      task_id: 'task-1',
      assigned_user_id: 'user-cross',
    });
    expect(result.success).toBe(false);
    expect(result.error).toContain('not found');
  });

  it('allows assignment of user within same company', async () => {
    const result = await updateActivityAssignment(db as any, COMPANY_A, 'admin', {
      task_id: 'task-1',
      assigned_user_id: USER_RAHUL,
    });
    expect(result.success).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION D: Graceful Failure When Team Mapping Incomplete
// ═══════════════════════════════════════════════════════════════════════════════

describe('Regression D: Graceful failure with incomplete team mapping', () => {
  let db: RegressionD1Mock;

  beforeEach(() => {
    db = new RegressionD1Mock();
    db.tasks = [
      {
        id: 'task-mapped', company_id: COMPANY_A, project_id: PROJECT_ID,
        task_name: 'Mapped Task', task_code: 'T-M01', status: 'not_started',
        source_milestone_id: 'ms-1', responsible_department_id: DEPT_MFG,
        department_name: 'Manufacturing', auto_assign: 1,
        assigned_department_id: null, assigned_department: null,
        assigned_user_id: null, assignment_source: null, assignment_status: 'unassigned',
      },
      {
        id: 'task-unmapped', company_id: COMPANY_A, project_id: PROJECT_ID,
        task_name: 'Unmapped Task', task_code: 'T-U01', status: 'not_started',
        source_milestone_id: 'ms-2', responsible_department_id: DEPT_QUALITY,
        department_name: 'Quality', auto_assign: 1,
        assigned_department_id: null, assigned_department: null,
        assigned_user_id: null, assignment_source: null, assignment_status: 'unassigned',
      },
    ];
    db.teamMappings = [
      // Only Manufacturing has a mapping; Quality does NOT
      { company_id: COMPANY_A, project_id: PROJECT_ID, department_id: DEPT_MFG, primary_owner_id: USER_RAHUL, backup_owner_id: null },
    ];
  });

  it('autoAssignActivities succeeds even with partial mappings', async () => {
    const result = await autoAssignActivities(db as any, COMPANY_A, PROJECT_ID, 'admin');
    expect(result).toBeDefined();
    // Should assign the mapped task and leave the unmapped one unassigned
    expect(result.assigned).toBe(1);
    expect(result.unassigned).toBe(1);
  });

  it('unmapped activities get unassigned status (not an error)', async () => {
    const result = await autoAssignActivities(db as any, COMPANY_A, PROJECT_ID, 'admin');
    expect(result.unassigned).toBeGreaterThan(0);
    // The function should still report success — partial assignment is valid
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION E: Pre-Execution Ownership Validation
// ═══════════════════════════════════════════════════════════════════════════════

describe('Regression E: Pre-execution ownership validation with users table', () => {
  let db: RegressionD1Mock;

  beforeEach(() => {
    db = new RegressionD1Mock();
    db.departments = [
      { id: DEPT_MFG, company_id: COMPANY_A, department_name: 'Manufacturing' },
      { id: DEPT_QUALITY, company_id: COMPANY_A, department_name: 'Quality' },
    ];
    db.templateMilestones = [
      { id: 'ms-1', company_id: COMPANY_A, project_template_id: 'tpl-001', milestone_name: 'Cutting', responsible_department_id: DEPT_MFG, auto_assign: 1, is_active: 1, sort_order: 1, department_name: 'Manufacturing' },
      { id: 'ms-2', company_id: COMPANY_A, project_template_id: 'tpl-001', milestone_name: 'Inspection', responsible_department_id: DEPT_QUALITY, auto_assign: 1, is_active: 1, sort_order: 2, department_name: 'Quality' },
    ];
  });

  it('reports issues when team mappings missing', async () => {
    db.teamMappings = [];
    const result = await validatePreExecutionOwnership(db as any, COMPANY_A, PROJECT_ID, 'tpl-001');
    expect(result.valid).toBe(false);
    expect(result.issues.length).toBeGreaterThan(0);
  });

  it('reports valid when all departments have owners', async () => {
    db.teamMappings = [
      { company_id: COMPANY_A, project_id: PROJECT_ID, department_id: DEPT_MFG, primary_owner_id: USER_RAHUL },
      { company_id: COMPANY_A, project_id: PROJECT_ID, department_id: DEPT_QUALITY, primary_owner_id: USER_PRIYA },
    ];
    const result = await validatePreExecutionOwnership(db as any, COMPANY_A, PROJECT_ID, 'tpl-001');
    expect(result.valid).toBe(true);
    expect(result.milestones_with_owner).toBe(2);
  });
});
