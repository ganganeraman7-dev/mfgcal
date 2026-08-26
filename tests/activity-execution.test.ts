/**
 * Test: Activity Execution Service
 *
 * Phase 7.2 — Unit tests for activity listing, status transitions,
 * progress tracking, assignment management, date recording, and validations.
 *
 * Uses a D1 mock that handles SQL patterns issued by the service.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import {
  validateStatusTransition,
  getAllowedTransitions,
  validateActivityOperation,
} from '../src/lib/project-instance/activity-execution-service';

// ─── Status Transition Tests ──────────────────────────────────────────────────

describe('Activity Status Transitions', () => {
  describe('validateStatusTransition', () => {
    it('allows not_started → in_progress', () => {
      const result = validateStatusTransition('not_started', 'in_progress');
      expect(result.valid).toBe(true);
    });

    it('allows not_started → skipped', () => {
      const result = validateStatusTransition('not_started', 'skipped');
      expect(result.valid).toBe(true);
    });

    it('allows not_started → blocked', () => {
      const result = validateStatusTransition('not_started', 'blocked');
      expect(result.valid).toBe(true);
    });

    it('allows in_progress → completed', () => {
      const result = validateStatusTransition('in_progress', 'completed');
      expect(result.valid).toBe(true);
    });

    it('allows in_progress → blocked', () => {
      const result = validateStatusTransition('in_progress', 'blocked');
      expect(result.valid).toBe(true);
    });

    it('allows in_progress → not_started (rollback)', () => {
      const result = validateStatusTransition('in_progress', 'not_started');
      expect(result.valid).toBe(true);
    });

    it('allows completed → in_progress (re-open)', () => {
      const result = validateStatusTransition('completed', 'in_progress');
      expect(result.valid).toBe(true);
    });

    it('allows blocked → not_started', () => {
      const result = validateStatusTransition('blocked', 'not_started');
      expect(result.valid).toBe(true);
    });

    it('allows blocked → in_progress', () => {
      const result = validateStatusTransition('blocked', 'in_progress');
      expect(result.valid).toBe(true);
    });

    it('allows skipped → not_started', () => {
      const result = validateStatusTransition('skipped', 'not_started');
      expect(result.valid).toBe(true);
    });

    // Invalid transitions
    it('rejects not_started → completed (must go through in_progress)', () => {
      const result = validateStatusTransition('not_started', 'completed');
      expect(result.valid).toBe(false);
      expect(result.error).toContain('Cannot transition');
    });

    it('rejects completed → not_started', () => {
      const result = validateStatusTransition('completed', 'not_started');
      expect(result.valid).toBe(false);
    });

    it('rejects completed → blocked', () => {
      const result = validateStatusTransition('completed', 'blocked');
      expect(result.valid).toBe(false);
    });

    it('rejects completed → skipped', () => {
      const result = validateStatusTransition('completed', 'skipped');
      expect(result.valid).toBe(false);
    });

    it('rejects skipped → completed', () => {
      const result = validateStatusTransition('skipped', 'completed');
      expect(result.valid).toBe(false);
    });

    it('rejects skipped → in_progress', () => {
      const result = validateStatusTransition('skipped', 'in_progress');
      expect(result.valid).toBe(false);
    });

    it('rejects same status transition', () => {
      const result = validateStatusTransition('in_progress', 'in_progress');
      expect(result.valid).toBe(false);
      expect(result.error).toContain('already');
    });

    it('rejects blocked → completed (must unblock first)', () => {
      const result = validateStatusTransition('blocked', 'completed');
      expect(result.valid).toBe(false);
    });

    it('rejects blocked → skipped', () => {
      const result = validateStatusTransition('blocked', 'skipped');
      expect(result.valid).toBe(false);
    });
  });

  describe('getAllowedTransitions', () => {
    it('returns correct transitions for not_started', () => {
      const allowed = getAllowedTransitions('not_started');
      expect(allowed).toContain('in_progress');
      expect(allowed).toContain('skipped');
      expect(allowed).toContain('blocked');
      expect(allowed).not.toContain('completed');
    });

    it('returns correct transitions for in_progress', () => {
      const allowed = getAllowedTransitions('in_progress');
      expect(allowed).toContain('completed');
      expect(allowed).toContain('blocked');
      expect(allowed).toContain('not_started');
      expect(allowed).not.toContain('skipped');
    });

    it('returns correct transitions for completed', () => {
      const allowed = getAllowedTransitions('completed');
      expect(allowed).toContain('in_progress');
      expect(allowed).toHaveLength(1);
    });

    it('returns correct transitions for blocked', () => {
      const allowed = getAllowedTransitions('blocked');
      expect(allowed).toContain('not_started');
      expect(allowed).toContain('in_progress');
      expect(allowed).toHaveLength(2);
    });

    it('returns correct transitions for skipped', () => {
      const allowed = getAllowedTransitions('skipped');
      expect(allowed).toContain('not_started');
      expect(allowed).toHaveLength(1);
    });
  });
});


// ─── Validation Tests ─────────────────────────────────────────────────────────

describe('Activity Validation', () => {
  describe('validateActivityOperation — status', () => {
    it('requires task_id', () => {
      const errors = validateActivityOperation('status', { new_status: 'in_progress' });
      expect(errors.length).toBe(1);
      expect(errors[0].code).toBe('missing_task_id');
    });

    it('requires new_status', () => {
      const errors = validateActivityOperation('status', { task_id: 'task1' });
      expect(errors.length).toBe(1);
      expect(errors[0].code).toBe('missing_status');
    });

    it('rejects invalid status value', () => {
      const errors = validateActivityOperation('status', { task_id: 'task1', new_status: 'invalid' });
      expect(errors.length).toBe(1);
      expect(errors[0].code).toBe('invalid_status');
    });

    it('passes for valid input', () => {
      const errors = validateActivityOperation('status', { task_id: 'task1', new_status: 'in_progress' });
      expect(errors.length).toBe(0);
    });

    it('accepts all valid statuses', () => {
      const statuses = ['not_started', 'in_progress', 'completed', 'skipped', 'blocked'];
      for (const status of statuses) {
        const errors = validateActivityOperation('status', { task_id: 'task1', new_status: status });
        expect(errors.length).toBe(0);
      }
    });
  });

  describe('validateActivityOperation — progress', () => {
    it('requires task_id', () => {
      const errors = validateActivityOperation('progress', { progress_percentage: 50 });
      expect(errors.length).toBe(1);
      expect(errors[0].code).toBe('missing_task_id');
    });

    it('requires progress_percentage', () => {
      const errors = validateActivityOperation('progress', { task_id: 'task1' });
      expect(errors.length).toBe(1);
      expect(errors[0].code).toBe('missing_progress');
    });

    it('rejects negative progress', () => {
      const errors = validateActivityOperation('progress', { task_id: 'task1', progress_percentage: -1 });
      expect(errors.length).toBe(1);
      expect(errors[0].code).toBe('progress_out_of_range');
    });

    it('rejects progress > 100', () => {
      const errors = validateActivityOperation('progress', { task_id: 'task1', progress_percentage: 101 });
      expect(errors.length).toBe(1);
      expect(errors[0].code).toBe('progress_out_of_range');
    });

    it('rejects non-integer progress', () => {
      const errors = validateActivityOperation('progress', { task_id: 'task1', progress_percentage: 50.5 });
      expect(errors.length).toBe(1);
      expect(errors[0].code).toBe('progress_not_integer');
    });

    it('rejects non-number progress', () => {
      const errors = validateActivityOperation('progress', { task_id: 'task1', progress_percentage: '50' });
      expect(errors.length).toBe(1);
      expect(errors[0].code).toBe('invalid_progress_type');
    });

    it('passes for 0', () => {
      const errors = validateActivityOperation('progress', { task_id: 'task1', progress_percentage: 0 });
      expect(errors.length).toBe(0);
    });

    it('passes for 100', () => {
      const errors = validateActivityOperation('progress', { task_id: 'task1', progress_percentage: 100 });
      expect(errors.length).toBe(0);
    });

    it('passes for 50', () => {
      const errors = validateActivityOperation('progress', { task_id: 'task1', progress_percentage: 50 });
      expect(errors.length).toBe(0);
    });
  });

  describe('validateActivityOperation — assignment', () => {
    it('requires task_id', () => {
      const errors = validateActivityOperation('assignment', { assigned_department: 'engineering' });
      expect(errors.length).toBe(1);
      expect(errors[0].code).toBe('missing_task_id');
    });

    it('requires at least one assignment field', () => {
      const errors = validateActivityOperation('assignment', { task_id: 'task1' });
      expect(errors.length).toBe(1);
      expect(errors[0].code).toBe('no_assignment_fields');
    });

    it('passes with assigned_department', () => {
      const errors = validateActivityOperation('assignment', { task_id: 'task1', assigned_department: 'engineering' });
      expect(errors.length).toBe(0);
    });

    it('passes with assigned_user_id', () => {
      const errors = validateActivityOperation('assignment', { task_id: 'task1', assigned_user_id: 'user1' });
      expect(errors.length).toBe(0);
    });

    it('passes with both fields', () => {
      const errors = validateActivityOperation('assignment', { task_id: 'task1', assigned_department: 'eng', assigned_user_id: 'u1' });
      expect(errors.length).toBe(0);
    });

    it('passes with null department (clearing)', () => {
      const errors = validateActivityOperation('assignment', { task_id: 'task1', assigned_department: null });
      expect(errors.length).toBe(0);
    });
  });

  describe('validateActivityOperation — dates', () => {
    it('requires task_id', () => {
      const errors = validateActivityOperation('dates', { actual_start: '2026-01-01' });
      expect(errors.length).toBe(1);
      expect(errors[0].code).toBe('missing_task_id');
    });

    it('requires at least one date field', () => {
      const errors = validateActivityOperation('dates', { task_id: 'task1' });
      expect(errors.length).toBe(1);
      expect(errors[0].code).toBe('no_date_fields');
    });

    it('passes with actual_start', () => {
      const errors = validateActivityOperation('dates', { task_id: 'task1', actual_start: '2026-01-01' });
      expect(errors.length).toBe(0);
    });

    it('passes with actual_finish', () => {
      const errors = validateActivityOperation('dates', { task_id: 'task1', actual_finish: '2026-01-15' });
      expect(errors.length).toBe(0);
    });

    it('passes with both dates', () => {
      const errors = validateActivityOperation('dates', { task_id: 'task1', actual_start: '2026-01-01', actual_finish: '2026-01-15' });
      expect(errors.length).toBe(0);
    });

    it('passes with null dates (clearing)', () => {
      const errors = validateActivityOperation('dates', { task_id: 'task1', actual_start: null });
      expect(errors.length).toBe(0);
    });
  });
});


// ─── D1 Mock for Service Tests ────────────────────────────────────────────────

class Stmt {
  private sql: string;
  private params: any[] = [];
  private db: D1Mock;
  constructor(db: D1Mock, sql: string) { this.db = db; this.sql = sql; }
  bind(...args: any[]) { this.params = args; return this; }
  async first<T>(): Promise<T | null> { return this.db._query(this.sql, this.params, 'first') as any; }
  async all<T>(): Promise<{ results: T[] }> { return { results: this.db._query(this.sql, this.params, 'all') as any }; }
  async run() { this.db._query(this.sql, this.params, 'run'); return { success: true }; }
}

class D1Mock {
  public tasks: any[] = [];
  public projects: any[] = [];
  public dependencies: any[] = [];
  public teamMembers: any[] = [];
  public assignmentHistory: any[] = [];

  seed(data: { tasks?: any[]; projects?: any[]; dependencies?: any[]; teamMembers?: any[] }) {
    if (data.tasks) this.tasks = [...data.tasks];
    if (data.projects) this.projects = [...data.projects];
    if (data.dependencies) this.dependencies = [...data.dependencies];
    if (data.teamMembers) this.teamMembers = [...data.teamMembers];
    this.assignmentHistory = [];
  }

  prepare(sql: string) { return new Stmt(this, sql); }

  async batch(stmts: any[]) {
    // Execute each statement and return D1-compatible results
    const results = [];
    for (const stmt of stmts) {
      if (stmt && typeof stmt.all === 'function') {
        const r = await stmt.all();
        results.push({ success: true, results: r.results || [] });
      } else if (stmt && typeof stmt.run === 'function') {
        await stmt.run();
        results.push({ success: true, results: [] });
      } else {
        results.push({ success: true, results: [] });
      }
    }
    return results;
  }

  _query(sql: string, params: any[], mode: string): any {
    const s = sql.toLowerCase().replace(/\s+/g, ' ').trim();

    // ── Aggregation queries for summary/recalculate (uses .first()) — MUST be first
    if (s.includes('count(*)') && s.includes('sum(') && s.includes('from project_tasks') && mode === 'first') {
      const projectId = params[0];
      const companyId = params[1];
      const filtered = this.tasks.filter(t => t.project_id === projectId && t.company_id === companyId);
      const completed = filtered.filter(t => t.status === 'completed').length;
      return {
        total: filtered.length,
        completed,
        avg_progress: filtered.length > 0 ? Math.round(filtered.reduce((acc, t) => acc + (t.progress_percentage || 0), 0) / filtered.length) : 0,
        not_started: filtered.filter(t => t.status === 'not_started').length,
        in_progress: filtered.filter(t => t.status === 'in_progress').length,
        skipped: filtered.filter(t => t.status === 'skipped').length,
        blocked: filtered.filter(t => t.status === 'blocked').length,
        p_low: filtered.filter(t => t.priority === 'low').length,
        p_medium: filtered.filter(t => t.priority === 'medium').length,
        p_high: filtered.filter(t => t.priority === 'high').length,
        p_critical: filtered.filter(t => t.priority === 'critical').length,
        overdue: 0,
        unassigned: filtered.filter(t => !t.assigned_department && !t.assigned_user_id).length,
        critical: filtered.filter(t => t.is_critical === 1).length,
      };
    }

    // ── SELECT COUNT from project_tasks (simple count for list pagination)
    if (s.includes('count(*)') && s.includes('from project_tasks') && !s.includes('sum(') && mode === 'first') {
      const companyId = params[0];
      const projectId = params[1];
      const filtered = this.tasks.filter(t => t.company_id === companyId && t.project_id === projectId);
      return { total: filtered.length };
    }

    // ── SELECT from project_tasks (single — no count, no sum)
    if (s.includes('select') && !s.includes('count(*)') && s.includes('from project_tasks') && s.includes('where') && !s.includes('select pt.*') && !s.includes('from projects') && (mode === 'first' || mode === 'all')) {
      const taskId = params[0];
      const companyId = params[1];
      const found = this.tasks.find(t => t.id === taskId && t.company_id === companyId) || null;
      if (mode === 'first') return found;
      return found ? [found] : [];
    }

    // ── SELECT pt.* with JOIN (getActivityDetail — includes assigned_user_name AND department_name)
    if (s.includes('select pt.*') && s.includes('assigned_user_name') && s.includes('department_name') && s.includes('from project_tasks') && (mode === 'first' || mode === 'all')) {
      const taskId = params[0];
      const companyId = params[1];
      const found = this.tasks.find(t => t.id === taskId && t.company_id === companyId) || null;
      if (!found) {
        if (mode === 'first') return null;
        return [];
      }
      // Return task with null user/dept names (existing test doesn't have users/departments tables)
      const result = { ...found, assigned_user_name: null, department_name: null };
      if (mode === 'first') return result;
      return [result];
    }

    // ── SELECT all from project_tasks (list)
    if (s.includes('select pt.*') && s.includes('from project_tasks') && mode === 'all') {
      const companyId = params[0];
      const projectId = params[1];
      let filtered = this.tasks.filter(t => t.company_id === companyId && t.project_id === projectId);
      // Simple pagination — last two params are LIMIT, OFFSET
      const limit = params[params.length - 2];
      const offsetVal = params[params.length - 1];
      if (typeof limit === 'number' && typeof offsetVal === 'number') {
        filtered = filtered.slice(offsetVal, offsetVal + limit);
      }
      return filtered;
    }

    // ── SELECT from projects
    if (s.includes('from projects') && !s.includes('select id from projects') && (mode === 'first' || mode === 'all')) {
      // Handle subquery pattern: WHERE p.id = (SELECT project_id FROM project_tasks WHERE id = ? AND company_id = ?) AND p.company_id = ?
      if (s.includes('select project_id from project_tasks')) {
        const taskId = params[0];
        const taskCompanyId = params[1];
        const projectCompanyId = params[2];
        const task = this.tasks.find(t => t.id === taskId && t.company_id === taskCompanyId);
        if (!task) { if (mode === 'first') return null; return []; }
        const found = this.projects.find(p => p.id === task.project_id && p.company_id === projectCompanyId) || null;
        if (mode === 'first') return found;
        return found ? [found] : [];
      }
      const projectId = params[0];
      const companyId = params[1];
      const found = this.projects.find(p => p.id === projectId && p.company_id === companyId) || null;
      if (mode === 'first') return found;
      return found ? [found] : [];
    }

    // ── SELECT from projects (existence check)
    if (s.includes('select id from projects') && mode === 'first') {
      const projectId = params[0];
      const companyId = params[1];
      const p = this.projects.find(p => p.id === projectId && p.company_id === companyId);
      return p ? { id: p.id } : null;
    }

    // ── SELECT from project_task_dependencies (successors — WHERE predecessor_task_id = ?)
    if (s.includes('from project_task_dependencies') && s.includes('where') && s.includes('predecessor_task_id =') && mode === 'all') {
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
            lag_days: d.lag_days,
          };
        });
    }

    // ── SELECT from project_task_dependencies (predecessors — WHERE successor_task_id = ?)
    if (s.includes('from project_task_dependencies') && s.includes('where') && s.includes('successor_task_id =') && mode === 'all') {
      const taskId = params[0];
      const filterActive = s.includes('is_active');
      return this.dependencies
        .filter(d => d.successor_task_id === taskId && (!filterActive || d.is_active !== 0))
        .map(d => {
          const pred = this.tasks.find(t => t.id === d.predecessor_task_id);
          return {
            task_id: pred?.id || d.predecessor_task_id,
            task_name: pred?.task_name || 'Unknown',
            task_code: pred?.task_code || 'T-?',
            status: pred?.status || 'not_started',
            dependency_type: d.dependency_type,
            lag_days: d.lag_days,
          };
        });
    }

    // ── SELECT from departments (for reassignActivity department resolution)
    if (s.includes('from departments') && mode === 'first') {
      // Return null — department not found (tests don't use department_id-based assignment)
      return null;
    }

    // ── SELECT from activity_assignment_history
    if (s.includes('from activity_assignment_history') && mode === 'first') {
      if (this.assignmentHistory.length > 0) {
        return this.assignmentHistory[this.assignmentHistory.length - 1];
      }
      return { id: 'hist-mock-1' };
    }

    // ── SELECT from users (canonical table for user lookup and existence validation)
    // Handles both: SELECT name FROM users WHERE id = ? AND company_id = ?
    //           and: SELECT id FROM users WHERE id = ? AND company_id = ?
    if (s.includes('from users') && mode === 'first') {
      if (params.length >= 2) {
        const userId = params[0];
        const compId = params[1];
        const found = this.teamMembers.find((m: any) => m.id === userId && m.company_id === compId);
        if (!found) return null;
        // Return both id and name to satisfy name lookups and existence checks
        return { id: found.id, name: found.name || found.email || 'Test User' };
      }
      return null;
    }

    // ── INSERT INTO activity_assignment_history
    if (s.includes('insert into activity_assignment_history')) {
      const histId = params[0];
      this.assignmentHistory.push({ id: histId });
      return null;
    }

    // ── INSERT INTO audit_log or similar audit tables
    if (s.includes('insert into') && (s.includes('audit') || s.includes('notification') || s.includes('activity_communication'))) {
      return null;
    }

    // ── SELECT from project_templates
    if (s.includes('from project_templates') && mode === 'first') {
      return { template_name: 'Test Template' };
    }

    // ── SELECT from calendar_master
    if (s.includes('from calendar_master') && mode === 'first') {
      return { calendar_name: 'Test Calendar' };
    }

    // ── UPDATE project_tasks
    if (s.includes('update project_tasks')) {
      const taskId = params[params.length - 2];
      const companyId = params[params.length - 1];
      const task = this.tasks.find(t => t.id === taskId && t.company_id === companyId);
      if (task) {
        // Parse SET clause for status updates
        if (s.includes('status =')) {
          const statusIdx = s.indexOf('status =');
          // Find the param position for status
          let paramPos = 0;
          for (let i = 0; i < statusIdx; i++) {
            if (s[i] === '?') paramPos++;
          }
          if (params[paramPos]) task.status = params[paramPos];
        }
        if (s.includes('progress_percentage =')) {
          // Find progress param
          const parts = s.split('?');
          let idx = 0;
          for (let i = 0; i < parts.length; i++) {
            if (parts[i].includes('progress_percentage =')) { idx = i; break; }
          }
          if (params[idx] !== undefined) task.progress_percentage = params[idx];
        }
        if (s.includes('actual_start =')) task.actual_start = params[2] || null;
        if (s.includes('actual_finish =')) task.actual_finish = params[3] || null;
        // Handle ownership fields from reassignActivity batch update
        if (s.includes('assigned_department_id =') && s.includes('assigned_department =') && s.includes('assigned_user_id =') && s.includes('assignment_source =') && s.includes('assignment_status =')) {
          task.assigned_department_id = params[0];
          task.assigned_department = params[1];
          task.assigned_user_id = params[2];
          task.assignment_status = params[3];
        } else {
          // Legacy partial assignment update (shouldn't happen after fix, but for safety)
          if (s.includes('assigned_user_id =') && !s.includes('assignment_source =')) {
            // Find assigned_user_id param position
            const parts = s.split('?');
            for (let i = 0; i < parts.length; i++) {
              if (parts[i].includes('assigned_user_id =')) {
                task.assigned_user_id = params[i];
                break;
              }
            }
          }
          if (s.includes('assigned_department =') && !s.includes('assignment_source =')) {
            const parts = s.split('?');
            for (let i = 0; i < parts.length; i++) {
              if (parts[i].includes('assigned_department =') && !parts[i].includes('assigned_department_id')) {
                task.assigned_department = params[i];
                break;
              }
            }
          }
        }
        task.updated_at = new Date().toISOString();
      }
      return null;
    }

    // ── UPDATE projects (recalculate progress)
    if (s.includes('update projects')) {
      // Params: progress_percentage, total_tasks, completed_tasks, [...statusParams], projectId, companyId
      const progressPct = params[0];
      const totalTasks = params[1];
      const completedTasks = params[2];
      // projectId is second-to-last or third-to-last (depends on statusUpdate)
      const projectId = params[params.length - 2];
      const project = this.projects.find(p => p.id === projectId);
      if (project) {
        project.progress_percentage = progressPct;
        project.total_tasks = totalTasks;
        project.completed_tasks = completedTasks;
      }
      return null;
    }

    // Default fallbacks
    if (mode === 'first') return null;
    if (mode === 'all') return [];
    return null;
  }
}


// ─── Import service functions for integration tests ───────────────────────────

import {
  listActivities,
  getActivityDetail,
  updateActivityStatus,
  updateActivityProgress,
  updateActivityAssignment,
  recordActivityDates,
  recalculateProjectProgress,
  getActivitiesSummary,
} from '../src/lib/project-instance/activity-execution-service';

// ─── Service Integration Tests ────────────────────────────────────────────────

describe('Activity Execution Service — Integration', () => {
  let db: D1Mock;
  const companyId = 'company-1';
  const projectId = 'project-1';
  const userId = 'user-1';

  const baseTasks = [
    {
      id: 'task-1', company_id: companyId, project_id: projectId,
      task_code: 'T-001', task_name: 'Design Review', description: 'Review design specs',
      sequence_no: 1, sort_order: 1, category: 'Design', is_required: 1, is_milestone: 0,
      estimated_duration_days: 5, planned_start: '2026-08-01', planned_finish: '2026-08-07',
      actual_start: null, actual_finish: null, status: 'not_started',
      is_critical: 1, total_float: 0, free_float: 0,
      early_start_offset: 0, early_finish_offset: 5, late_start_offset: 0, late_finish_offset: 5,
      assigned_department: 'product_development', assigned_user_id: null,
      progress_percentage: 0, priority: 'high', notes: null,
      created_by: userId, updated_by: userId, created_at: '2026-07-29', updated_at: '2026-07-29',
    },
    {
      id: 'task-2', company_id: companyId, project_id: projectId,
      task_code: 'T-002', task_name: 'Material Procurement', description: null,
      sequence_no: 2, sort_order: 2, category: 'Procurement', is_required: 1, is_milestone: 0,
      estimated_duration_days: 10, planned_start: '2026-08-08', planned_finish: '2026-08-21',
      actual_start: null, actual_finish: null, status: 'not_started',
      is_critical: 0, total_float: 3, free_float: 2,
      early_start_offset: 5, early_finish_offset: 15, late_start_offset: 8, late_finish_offset: 18,
      assigned_department: 'material', assigned_user_id: 'user-2',
      progress_percentage: 0, priority: 'medium', notes: null,
      created_by: userId, updated_by: userId, created_at: '2026-07-29', updated_at: '2026-07-29',
    },
    {
      id: 'task-3', company_id: companyId, project_id: projectId,
      task_code: 'T-003', task_name: 'Production', description: 'Main production phase',
      sequence_no: 3, sort_order: 3, category: 'Manufacturing', is_required: 1, is_milestone: 1,
      estimated_duration_days: 15, planned_start: '2026-08-22', planned_finish: '2026-09-12',
      actual_start: null, actual_finish: null, status: 'not_started',
      is_critical: 1, total_float: 0, free_float: 0,
      early_start_offset: 15, early_finish_offset: 30, late_start_offset: 15, late_finish_offset: 30,
      assigned_department: null, assigned_user_id: null,
      progress_percentage: 0, priority: 'critical', notes: null,
      created_by: userId, updated_by: userId, created_at: '2026-07-29', updated_at: '2026-07-29',
    },
  ];

  const baseProject = {
    id: projectId, company_id: companyId, project_number: 'PRJ-2026-001',
    project_name: 'Test Project', description: 'A test project', status: 'active',
    source_template_id: 'tmpl-1', source_template_version: 1, calendar_id: 'cal-1',
    planned_start_date: '2026-08-01', planned_end_date: '2026-09-12',
    actual_start_date: null, actual_end_date: null, deadline: '2026-09-15',
    progress_percentage: 0, total_tasks: 3, completed_tasks: 0,
    is_critical_path_enabled: 1, created_by: userId, updated_by: userId,
    created_at: '2026-07-29', updated_at: '2026-07-29',
  };

  const baseDependencies = [
    { predecessor_task_id: 'task-1', successor_task_id: 'task-2', dependency_type: 'FS', lag_days: 0, company_id: companyId },
    { predecessor_task_id: 'task-2', successor_task_id: 'task-3', dependency_type: 'FS', lag_days: 0, company_id: companyId },
  ];

  beforeEach(() => {
    db = new D1Mock();
    db.seed({
      tasks: JSON.parse(JSON.stringify(baseTasks)),
      projects: [JSON.parse(JSON.stringify(baseProject))],
      dependencies: [...baseDependencies],
      teamMembers: [
        { id: 'user-1', company_id: companyId, email: 'user1@test.com' },
        { id: 'user-2', company_id: companyId, email: 'user2@test.com' },
      ],
    });
  });

  describe('listActivities', () => {
    it('lists all activities for a project', async () => {
      const result = await listActivities(db as any, companyId, { project_id: projectId });
      expect(result.success).toBe(true);
      expect(result.data!.items.length).toBe(3);
      expect(result.data!.total).toBe(3);
    });

    it('returns pagination metadata', async () => {
      const result = await listActivities(db as any, companyId, { project_id: projectId, per_page: 2 });
      expect(result.success).toBe(true);
      expect(result.data!.per_page).toBe(2);
      expect(result.data!.total_pages).toBe(2);
    });

    it('filters are not applied in basic call (coverage)', async () => {
      const result = await listActivities(db as any, companyId, { project_id: projectId, search: 'Design' });
      expect(result.success).toBe(true);
    });
  });

  describe('getActivityDetail', () => {
    it('returns full activity detail', async () => {
      const result = await getActivityDetail(db as any, companyId, 'task-1');
      expect(result.success).toBe(true);
      expect(result.data!.task.task_name).toBe('Design Review');
      expect(result.data!.project_name).toBe('Test Project');
      expect(result.data!.project_number).toBe('PRJ-2026-001');
    });

    it('returns predecessors and successors', async () => {
      const result = await getActivityDetail(db as any, companyId, 'task-2');
      expect(result.success).toBe(true);
      expect(result.data!.predecessors.length).toBe(1);
      expect(result.data!.predecessors[0].task_name).toBe('Design Review');
      expect(result.data!.successors.length).toBe(1);
      expect(result.data!.successors[0].task_name).toBe('Production');
    });

    it('detects blocking predecessors', async () => {
      const result = await getActivityDetail(db as any, companyId, 'task-2');
      expect(result.success).toBe(true);
      expect(result.data!.can_start).toBe(false);
      expect(result.data!.blocking_predecessors).toContain('Design Review');
    });

    it('returns not found for invalid task', async () => {
      const result = await getActivityDetail(db as any, companyId, 'nonexistent');
      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('enforces company isolation', async () => {
      const result = await getActivityDetail(db as any, 'other-company', 'task-1');
      expect(result.success).toBe(false);
    });
  });

  describe('updateActivityStatus', () => {
    it('transitions not_started → in_progress', async () => {
      const result = await updateActivityStatus(db as any, companyId, userId, {
        task_id: 'task-1', new_status: 'in_progress',
      });
      expect(result.success).toBe(true);
    });

    it('rejects invalid transitions', async () => {
      const result = await updateActivityStatus(db as any, companyId, userId, {
        task_id: 'task-1', new_status: 'completed',
      });
      expect(result.success).toBe(false);
      expect(result.error).toContain('Cannot transition');
    });

    it('returns error for non-existent task', async () => {
      const result = await updateActivityStatus(db as any, companyId, userId, {
        task_id: 'nonexistent', new_status: 'in_progress',
      });
      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });
  });

  describe('updateActivityProgress', () => {
    it('updates progress within valid range', async () => {
      // First move task to in_progress
      db.tasks[0].status = 'in_progress';
      db.tasks[0].actual_start = '2026-08-01';

      const result = await updateActivityProgress(db as any, companyId, userId, {
        task_id: 'task-1', progress_percentage: 50,
      });
      expect(result.success).toBe(true);
    });

    it('rejects invalid progress values', async () => {
      const result = await updateActivityProgress(db as any, companyId, userId, {
        task_id: 'task-1', progress_percentage: 150,
      });
      expect(result.success).toBe(false);
      expect(result.error).toContain('between 0 and 100');
    });

    it('rejects non-integer progress', async () => {
      const result = await updateActivityProgress(db as any, companyId, userId, {
        task_id: 'task-1', progress_percentage: 33.3,
      });
      expect(result.success).toBe(false);
      expect(result.error).toContain('whole number');
    });

    it('rejects progress update on skipped tasks', async () => {
      db.tasks[0].status = 'skipped';
      const result = await updateActivityProgress(db as any, companyId, userId, {
        task_id: 'task-1', progress_percentage: 50,
      });
      expect(result.success).toBe(false);
      expect(result.error).toContain('skipped');
    });

    it('rejects progress update on blocked tasks', async () => {
      db.tasks[0].status = 'blocked';
      const result = await updateActivityProgress(db as any, companyId, userId, {
        task_id: 'task-1', progress_percentage: 25,
      });
      expect(result.success).toBe(false);
      expect(result.error).toContain('blocked');
    });
  });

  describe('updateActivityAssignment', () => {
    it('assigns a valid team member', async () => {
      const result = await updateActivityAssignment(db as any, companyId, userId, {
        task_id: 'task-1', assigned_user_id: 'user-2',
      });
      expect(result.success).toBe(true);
    });

    it('rejects assignment of non-existent user', async () => {
      const result = await updateActivityAssignment(db as any, companyId, userId, {
        task_id: 'task-1', assigned_user_id: 'nonexistent-user',
      });
      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('rejects assignment on skipped tasks', async () => {
      db.tasks[0].status = 'skipped';
      const result = await updateActivityAssignment(db as any, companyId, userId, {
        task_id: 'task-1', assigned_department: 'engineering',
      });
      expect(result.success).toBe(false);
      expect(result.error).toContain('skipped');
    });

    it('allows department assignment', async () => {
      const result = await updateActivityAssignment(db as any, companyId, userId, {
        task_id: 'task-1', assigned_department: 'manufacturing_engineering',
      });
      expect(result.success).toBe(true);
    });
  });

  describe('recordActivityDates', () => {
    it('records actual start date', async () => {
      const result = await recordActivityDates(db as any, companyId, userId, {
        task_id: 'task-1', actual_start: '2026-08-01',
      });
      expect(result.success).toBe(true);
    });

    it('records actual finish date', async () => {
      db.tasks[0].status = 'in_progress';
      db.tasks[0].actual_start = '2026-08-01';
      const result = await recordActivityDates(db as any, companyId, userId, {
        task_id: 'task-1', actual_finish: '2026-08-06',
      });
      expect(result.success).toBe(true);
    });

    it('rejects invalid date format', async () => {
      const result = await recordActivityDates(db as any, companyId, userId, {
        task_id: 'task-1', actual_start: '01-08-2026',
      });
      expect(result.success).toBe(false);
      expect(result.error).toContain('format');
    });

    it('rejects start after finish', async () => {
      db.tasks[0].actual_finish = '2026-08-01';
      const result = await recordActivityDates(db as any, companyId, userId, {
        task_id: 'task-1', actual_start: '2026-08-10',
      });
      expect(result.success).toBe(false);
      expect(result.error).toContain('before');
    });

    it('returns error for non-existent task', async () => {
      const result = await recordActivityDates(db as any, companyId, userId, {
        task_id: 'nonexistent', actual_start: '2026-08-01',
      });
      expect(result.success).toBe(false);
    });
  });

  describe('getActivitiesSummary', () => {
    it('returns summary stats', async () => {
      const result = await getActivitiesSummary(db as any, companyId, projectId);
      expect(result.success).toBe(true);
      expect(result.data!.total).toBe(3);
      expect(result.data!.by_status.not_started).toBe(3);
      expect(result.data!.by_priority.critical).toBe(1);
      expect(result.data!.by_priority.high).toBe(1);
      expect(result.data!.by_priority.medium).toBe(1);
      expect(result.data!.critical).toBe(2);
    });
  });

  describe('recalculateProjectProgress', () => {
    it('recalculates project totals after task updates', async () => {
      db.tasks[0].status = 'completed';
      db.tasks[0].progress_percentage = 100;
      await recalculateProjectProgress(db as any, companyId, projectId);
      const project = db.projects[0];
      expect(project.completed_tasks).toBe(1);
      expect(project.total_tasks).toBe(3);
      expect(project.progress_percentage).toBe(33);
    });
  });
});
