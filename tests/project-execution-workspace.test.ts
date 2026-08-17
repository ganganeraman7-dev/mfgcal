/**
 * Test: Project Execution Workspace — Phase 7.1
 *
 * Tests for the project-execution-service business logic layer:
 *   - KPI calculation (health, on-time %, overdue, progress)
 *   - Schedule variance (planned vs actual, task timing)
 *   - Progress summary (status breakdown, category breakdown, velocity)
 *   - Milestone overview (stats, next milestone, overdue detection)
 *   - Full project detail aggregation
 *
 * Uses a D1 mock that simulates projects, project_tasks, project_milestones,
 * project_templates, and calendar_master tables.
 */
import { describe, it, expect, beforeEach } from 'vitest';

// ─── D1 Mock ──────────────────────────────────────────────────────────────────

class ExecutionServiceD1Mock {
  public projects: any[] = [];
  public projectTasks: any[] = [];
  public projectMilestones: any[] = [];
  public templates: any[] = [];
  public calendars: any[] = [];

  prepare(sql: string) {
    return new MockStatement(this, sql);
  }

  async batch(statements: MockStatement[]): Promise<any[]> {
    const results: any[] = [];
    for (const stmt of statements) {
      const allResult = await stmt.all();
      results.push(allResult);
    }
    return results;
  }
}

class MockStatement {
  private db: ExecutionServiceD1Mock;
  private sql: string;
  private params: any[] = [];

  constructor(db: ExecutionServiceD1Mock, sql: string) {
    this.db = db;
    this.sql = sql;
  }

  bind(...params: any[]) {
    this.params = params;
    return this;
  }

  async first<T = any>(): Promise<T | null> {
    return this.execute('first') as any;
  }

  async all<T = any>(): Promise<{ results: T[] }> {
    const results = this.execute('all');
    // If execute returns a single object (from find()), wrap it in an array
    if (results === null || results === undefined) {
      return { results: [] as any[] };
    }
    if (!Array.isArray(results)) {
      return { results: [results] as any[] };
    }
    return { results: results as any[] };
  }

  async run(): Promise<any> {
    return { success: true };
  }

  private execute(mode: string): any {
    const s = this.sql.toLowerCase().replace(/\s+/g, ' ').trim();

    // Projects
    if (s.includes('from projects') && s.includes('where id = ?') && s.includes('company_id = ?')) {
      return this.db.projects.find(p => p.id === this.params[0] && p.company_id === this.params[1]) || null;
    }

    // Project tasks
    if (s.includes('from project_tasks') && s.includes('where project_id = ?') && s.includes('company_id = ?')) {
      const tasks = this.db.projectTasks.filter(t => t.project_id === this.params[0] && t.company_id === this.params[1]);
      // Handle GROUP BY assigned_department_id for department progress
      if (s.includes('group by')) {
        const deptMap = new Map<string, { department_id: string; department_name: string; total: number; completed: number }>();
        for (const t of tasks) {
          const deptId = t.assigned_department_id || '__unassigned__';
          const deptName = t.assigned_department || 'Unassigned';
          const key = `${deptId}::${deptName}`;
          if (!deptMap.has(key)) {
            deptMap.set(key, { department_id: deptId, department_name: deptName, total: 0, completed: 0 });
          }
          const entry = deptMap.get(key)!;
          entry.total++;
          if (t.status === 'completed') entry.completed++;
        }
        return Array.from(deptMap.values()).sort((a, b) => b.total - a.total);
      }
      if (mode === 'first') return tasks[0] || null;
      return tasks;
    }

    // Project milestones
    if (s.includes('from project_milestones') && s.includes('where') && s.includes('project_id = ?') && s.includes('company_id = ?')) {
      const milestones = this.db.projectMilestones.filter(m => m.project_id === this.params[0] && m.company_id === this.params[1]);
      return milestones;
    }

    // Templates
    if (s.includes('from project_templates') && s.includes('where id = ?')) {
      return this.db.templates.find(t => t.id === this.params[0]) || null;
    }

    // Calendars
    if (s.includes('from calendar_master') && s.includes('where id = ?')) {
      return this.db.calendars.find(c => c.id === this.params[0]) || null;
    }

    // RFQs (Phase 10.6 batch query)
    if (s.includes('from rfqs') && s.includes('project_id = ?')) {
      return (this.db as any).rfqs?.filter((r: any) => r.project_id === this.params[0]) || [];
    }

    // Customers (Phase 10.6 batch query)
    if (s.includes('from customers') && s.includes('where id = ?')) {
      return (this.db as any).customers?.find((c: any) => c.id === this.params[0]) || null;
    }

    // NULL fallback for conditional batch queries (e.g. SELECT NULL WHERE 0)
    if (s.includes('where 0')) {
      return mode === 'first' ? null : [];
    }

    if (mode === 'first') return null;
    return [];
  }
}

// ─── Test Data Factory ────────────────────────────────────────────────────────

const COMPANY_ID = 'company-001';
const PROJECT_ID = 'project-001';
const USER_ID = 'user-001';

function createProject(overrides: any = {}) {
  return {
    id: PROJECT_ID,
    company_id: COMPANY_ID,
    project_number: 'PRJ-2026-00001',
    project_name: 'Test Manufacturing Project',
    description: 'Test project for Phase 7.1',
    source_template_id: 'tmpl-001',
    source_template_version: 1,
    calendar_id: 'cal-001',
    status: 'active',
    planned_start_date: '2026-08-01',
    planned_end_date: '2026-09-30',
    actual_start_date: null,
    actual_end_date: null,
    deadline: '2026-10-15',
    progress_percentage: 40,
    total_tasks: 10,
    completed_tasks: 4,
    is_critical_path_enabled: 1,
    created_by: USER_ID,
    updated_by: USER_ID,
    created_at: '2026-07-29 10:00:00',
    updated_at: '2026-07-29 10:00:00',
    ...overrides,
  };
}

function createTask(id: string, overrides: any = {}) {
  return {
    id,
    company_id: COMPANY_ID,
    project_id: PROJECT_ID,
    source_milestone_id: null,
    task_code: `TSK-${id}`,
    task_name: `Task ${id}`,
    description: null,
    sequence_no: 1,
    sort_order: 1,
    category: 'General',
    is_required: 1,
    is_milestone: 0,
    estimated_duration_days: 5,
    planned_start: '2026-08-01',
    planned_finish: '2026-08-07',
    actual_start: null,
    actual_finish: null,
    status: 'not_started',
    is_critical: 0,
    total_float: 0,
    free_float: 0,
    early_start_offset: 0,
    early_finish_offset: 5,
    late_start_offset: 0,
    late_finish_offset: 5,
    created_by: USER_ID,
    updated_by: USER_ID,
    created_at: '2026-07-29 10:00:00',
    updated_at: '2026-07-29 10:00:00',
    ...overrides,
  };
}

function createMilestone(id: string, overrides: any = {}) {
  return {
    id,
    company_id: COMPANY_ID,
    project_id: PROJECT_ID,
    task_id: `task-${id}`,
    milestone_name: `Milestone ${id}`,
    planned_date: '2026-08-15',
    actual_date: null,
    status: 'pending',
    is_critical: 0,
    created_at: '2026-07-29 10:00:00',
    updated_at: '2026-07-29 10:00:00',
    ...overrides,
  };
}

// ─── Import Service Functions ─────────────────────────────────────────────────

import {
  calculateProjectKpis,
  calculateScheduleVariance,
  calculateProgressSummary,
  getMilestoneOverview,
  getProjectDetail,
} from '../src/lib/project-instance/project-execution-service';

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('Phase 7.1 — Project Execution Workspace', () => {
  let db: ExecutionServiceD1Mock;

  beforeEach(() => {
    db = new ExecutionServiceD1Mock();
    db.templates.push({ id: 'tmpl-001', template_name: 'Sheet Metal Standard' });
    db.calendars.push({ id: 'cal-001', calendar_name: 'India Standard Calendar' });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // KPI Calculation Tests
  // ═══════════════════════════════════════════════════════════════════════════

  describe('calculateProjectKpis', () => {
    it('should return error for non-existent project', async () => {
      const result = await calculateProjectKpis(db as any, COMPANY_ID, 'non-existent');
      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('should return 0% progress for project with no tasks', async () => {
      db.projects.push(createProject({ total_tasks: 0, completed_tasks: 0 }));
      const result = await calculateProjectKpis(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      expect(result.data!.progress_percentage).toBe(0);
      expect(result.data!.total_tasks).toBe(0);
      expect(result.data!.health).toBe('on_track');
    });

    it('should calculate correct progress for mixed task statuses', async () => {
      db.projects.push(createProject());
      db.projectTasks.push(
        createTask('t1', { status: 'completed', actual_finish: '2026-08-05', planned_finish: '2026-08-07' }),
        createTask('t2', { status: 'completed', actual_finish: '2026-08-10', planned_finish: '2026-08-09' }),
        createTask('t3', { status: 'in_progress' }),
        createTask('t4', { status: 'not_started' }),
        createTask('t5', { status: 'blocked' }),
      );

      const result = await calculateProjectKpis(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      expect(result.data!.total_tasks).toBe(5);
      expect(result.data!.completed_tasks).toBe(2);
      expect(result.data!.in_progress_tasks).toBe(1);
      expect(result.data!.not_started_tasks).toBe(1);
      expect(result.data!.blocked_tasks).toBe(1);
      expect(result.data!.progress_percentage).toBe(40); // 2/5 = 40%
    });

    it('should calculate on-time percentage correctly', async () => {
      db.projects.push(createProject());
      // 3 completed: 2 on-time, 1 late
      db.projectTasks.push(
        createTask('t1', { status: 'completed', planned_finish: '2026-08-07', actual_finish: '2026-08-06' }), // early
        createTask('t2', { status: 'completed', planned_finish: '2026-08-07', actual_finish: '2026-08-07' }), // on-time
        createTask('t3', { status: 'completed', planned_finish: '2026-08-07', actual_finish: '2026-08-10' }), // late
      );

      const result = await calculateProjectKpis(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      // 2 on-time (early or exact) out of 3 completed = 66.67% → rounds to 67%
      expect(result.data!.on_time_percentage).toBe(67);
    });

    it('should return 100% on-time when no tasks are completed yet', async () => {
      db.projects.push(createProject());
      db.projectTasks.push(
        createTask('t1', { status: 'not_started' }),
        createTask('t2', { status: 'in_progress' }),
      );

      const result = await calculateProjectKpis(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      expect(result.data!.on_time_percentage).toBe(100);
    });

    it('should detect overdue tasks correctly', async () => {
      db.projects.push(createProject());
      // Use past dates so they're overdue
      db.projectTasks.push(
        createTask('t1', { status: 'in_progress', planned_finish: '2026-01-01' }), // overdue
        createTask('t2', { status: 'not_started', planned_finish: '2026-01-05' }), // overdue
        createTask('t3', { status: 'completed', planned_finish: '2026-01-01', actual_finish: '2026-01-03' }), // not overdue (completed)
        createTask('t4', { status: 'in_progress', planned_finish: '2099-12-31' }), // future, not overdue
      );

      const result = await calculateProjectKpis(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      expect(result.data!.overdue_tasks).toBe(2);
    });

    it('should count critical path tasks', async () => {
      db.projects.push(createProject());
      db.projectTasks.push(
        createTask('t1', { is_critical: 1 }),
        createTask('t2', { is_critical: 1 }),
        createTask('t3', { is_critical: 0 }),
      );

      const result = await calculateProjectKpis(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      expect(result.data!.critical_path_tasks).toBe(2);
    });

    it('should calculate days to deadline', async () => {
      // Project with deadline far in the future
      db.projects.push(createProject({ deadline: '2099-12-31' }));
      db.projectTasks.push(createTask('t1'));

      const result = await calculateProjectKpis(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      expect(result.data!.days_to_deadline).toBeGreaterThan(0);
    });

    it('should return null days_to_deadline when no deadline', async () => {
      db.projects.push(createProject({ deadline: null }));
      db.projectTasks.push(createTask('t1'));

      const result = await calculateProjectKpis(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      expect(result.data!.days_to_deadline).toBeNull();
    });

    it('should determine health: on_track when all is well', async () => {
      db.projects.push(createProject({ status: 'active', deadline: '2099-12-31', progress_percentage: 50 }));
      db.projectTasks.push(
        createTask('t1', { status: 'completed', planned_finish: '2026-08-07', actual_finish: '2026-08-06' }),
        createTask('t2', { status: 'in_progress', planned_finish: '2099-12-31' }),
      );

      const result = await calculateProjectKpis(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      expect(result.data!.health).toBe('on_track');
    });

    it('should determine health: at_risk when tasks are overdue', async () => {
      db.projects.push(createProject({ status: 'active', deadline: '2099-12-31', progress_percentage: 50 }));
      db.projectTasks.push(
        createTask('t1', { status: 'completed', planned_finish: '2026-08-07', actual_finish: '2026-08-06' }),
        createTask('t2', { status: 'in_progress', planned_finish: '2026-01-01' }), // overdue
        createTask('t3', { status: 'not_started', planned_finish: '2099-12-31' }),
        createTask('t4', { status: 'not_started', planned_finish: '2099-12-31' }),
        createTask('t5', { status: 'not_started', planned_finish: '2099-12-31' }),
      );

      const result = await calculateProjectKpis(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      expect(result.data!.health).toBe('at_risk');
    });

    it('should determine health: delayed when many tasks are overdue', async () => {
      db.projects.push(createProject({ status: 'active', progress_percentage: 20 }));
      // 3 out of 5 overdue = 60% > 20% threshold
      db.projectTasks.push(
        createTask('t1', { status: 'in_progress', planned_finish: '2026-01-01' }),
        createTask('t2', { status: 'not_started', planned_finish: '2026-01-01' }),
        createTask('t3', { status: 'not_started', planned_finish: '2026-01-01' }),
        createTask('t4', { status: 'not_started', planned_finish: '2099-12-31' }),
        createTask('t5', { status: 'completed', planned_finish: '2026-01-01', actual_finish: '2026-01-05' }),
      );

      const result = await calculateProjectKpis(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      expect(result.data!.health).toBe('delayed');
    });

    it('should determine health: completed for completed projects', async () => {
      db.projects.push(createProject({ status: 'completed' }));
      db.projectTasks.push(createTask('t1', { status: 'completed' }));

      const result = await calculateProjectKpis(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      expect(result.data!.health).toBe('completed');
    });

    it('should determine health: on_hold for on_hold projects', async () => {
      db.projects.push(createProject({ status: 'on_hold' }));
      db.projectTasks.push(createTask('t1', { status: 'in_progress', planned_finish: '2026-01-01' }));

      const result = await calculateProjectKpis(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      expect(result.data!.health).toBe('on_hold');
    });

    it('should enforce company isolation', async () => {
      db.projects.push(createProject({ company_id: 'other-company' }));
      const result = await calculateProjectKpis(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(false);
    });
  });


  // ═══════════════════════════════════════════════════════════════════════════
  // Schedule Variance Tests
  // ═══════════════════════════════════════════════════════════════════════════

  describe('calculateScheduleVariance', () => {
    it('should return error for non-existent project', async () => {
      const result = await calculateScheduleVariance(db as any, COMPANY_ID, 'non-existent');
      expect(result.success).toBe(false);
    });

    it('should return null variances when no actual data exists', async () => {
      db.projects.push(createProject());
      db.projectTasks.push(
        createTask('t1', { status: 'not_started', actual_start: null, actual_finish: null }),
      );

      const result = await calculateScheduleVariance(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      expect(result.data!.actual_start).toBeNull();
      expect(result.data!.start_variance_days).toBeNull();
      expect(result.data!.planned_start).toBe('2026-08-01');
      expect(result.data!.planned_end).toBe('2026-09-30');
    });

    it('should calculate positive start variance (started early)', async () => {
      db.projects.push(createProject({ planned_start_date: '2026-08-05' }));
      db.projectTasks.push(
        createTask('t1', { actual_start: '2026-08-01', status: 'in_progress' }),
        createTask('t2', { actual_start: '2026-08-03', status: 'in_progress' }),
      );

      const result = await calculateScheduleVariance(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      expect(result.data!.actual_start).toBe('2026-08-01'); // earliest
      expect(result.data!.start_variance_days).toBe(4); // planned 5th, actual 1st = 4 days ahead
    });

    it('should calculate negative start variance (started late)', async () => {
      db.projects.push(createProject({ planned_start_date: '2026-08-01' }));
      db.projectTasks.push(
        createTask('t1', { actual_start: '2026-08-05', status: 'in_progress' }),
      );

      const result = await calculateScheduleVariance(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      expect(result.data!.start_variance_days).toBe(-4); // started 4 days late
    });

    it('should count early/on-time/late tasks', async () => {
      db.projects.push(createProject());
      db.projectTasks.push(
        createTask('t1', { status: 'completed', planned_finish: '2026-08-10', actual_finish: '2026-08-08' }), // early
        createTask('t2', { status: 'completed', planned_finish: '2026-08-10', actual_finish: '2026-08-10' }), // on-time
        createTask('t3', { status: 'completed', planned_finish: '2026-08-10', actual_finish: '2026-08-12' }), // late
        createTask('t4', { status: 'completed', planned_finish: '2026-08-10', actual_finish: '2026-08-15' }), // late
      );

      const result = await calculateScheduleVariance(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      expect(result.data!.tasks_early).toBe(1);
      expect(result.data!.tasks_on_time).toBe(1);
      expect(result.data!.tasks_late).toBe(2);
    });

    it('should calculate average task delay', async () => {
      db.projects.push(createProject());
      db.projectTasks.push(
        createTask('t1', { status: 'completed', planned_finish: '2026-08-10', actual_finish: '2026-08-08' }), // -2 days
        createTask('t2', { status: 'completed', planned_finish: '2026-08-10', actual_finish: '2026-08-10' }), // 0 days
        createTask('t3', { status: 'completed', planned_finish: '2026-08-10', actual_finish: '2026-08-14' }), // +4 days
      );

      const result = await calculateScheduleVariance(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      // Average: (-2 + 0 + 4) / 3 = 0.67 → rounds to 0.7
      expect(result.data!.average_task_delay_days).toBeCloseTo(0.7, 1);
    });

    it('should show deadline when present', async () => {
      db.projects.push(createProject({ deadline: '2026-10-15' }));
      db.projectTasks.push(createTask('t1'));

      const result = await calculateScheduleVariance(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      expect(result.data!.deadline).toBe('2026-10-15');
    });

    it('should calculate planned duration', async () => {
      db.projects.push(createProject({ planned_start_date: '2026-08-01', planned_end_date: '2026-09-30' }));
      db.projectTasks.push(createTask('t1'));

      const result = await calculateScheduleVariance(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      expect(result.data!.planned_duration_days).toBe(60); // Aug 1 to Sep 30
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // Progress Summary Tests
  // ═══════════════════════════════════════════════════════════════════════════

  describe('calculateProgressSummary', () => {
    it('should return 0% for empty project', async () => {
      db.projects.push(createProject());
      // No tasks

      const result = await calculateProgressSummary(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      expect(result.data!.overall_percentage).toBe(0);
      expect(result.data!.status_breakdown.completed).toBe(0);
    });

    it('should calculate correct status breakdown', async () => {
      db.projects.push(createProject());
      db.projectTasks.push(
        createTask('t1', { status: 'completed' }),
        createTask('t2', { status: 'completed' }),
        createTask('t3', { status: 'in_progress' }),
        createTask('t4', { status: 'not_started' }),
        createTask('t5', { status: 'blocked' }),
        createTask('t6', { status: 'skipped' }),
      );

      const result = await calculateProgressSummary(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      expect(result.data!.overall_percentage).toBe(33); // 2/6 = 33%
      expect(result.data!.status_breakdown.completed).toBe(2);
      expect(result.data!.status_breakdown.in_progress).toBe(1);
      expect(result.data!.status_breakdown.not_started).toBe(1);
      expect(result.data!.status_breakdown.blocked).toBe(1);
      expect(result.data!.status_breakdown.skipped).toBe(1);
    });

    it('should calculate department progress breakdown', async () => {
      db.projects.push(createProject());
      db.projectTasks.push(
        createTask('t1', { status: 'completed', assigned_department_id: 'dept-design', assigned_department: 'Design' }),
        createTask('t2', { status: 'completed', assigned_department_id: 'dept-design', assigned_department: 'Design' }),
        createTask('t3', { status: 'in_progress', assigned_department_id: 'dept-design', assigned_department: 'Design' }),
        createTask('t4', { status: 'completed', assigned_department_id: 'dept-prod', assigned_department: 'Production' }),
        createTask('t5', { status: 'not_started', assigned_department_id: 'dept-prod', assigned_department: 'Production' }),
      );

      const result = await calculateProgressSummary(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      expect(result.data!.department_progress.length).toBe(2);

      const design = result.data!.department_progress.find(c => c.department_name === 'Design');
      expect(design).toBeDefined();
      expect(design!.total).toBe(3);
      expect(design!.completed).toBe(2);
      expect(design!.percentage).toBe(67); // 2/3 = 66.67% → 67%

      const production = result.data!.department_progress.find(c => c.department_name === 'Production');
      expect(production).toBeDefined();
      expect(production!.total).toBe(2);
      expect(production!.completed).toBe(1);
      expect(production!.percentage).toBe(50);
    });

    it('should group tasks with null department as Unassigned', async () => {
      db.projects.push(createProject());
      db.projectTasks.push(
        createTask('t1', { status: 'completed', assigned_department_id: null, assigned_department: null }),
        createTask('t2', { status: 'not_started', assigned_department_id: null, assigned_department: null }),
      );

      const result = await calculateProgressSummary(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      expect(result.data!.department_progress.length).toBe(1);
      expect(result.data!.department_progress[0].department_name).toBe('Unassigned');
    });

    it('should track last completion date', async () => {
      db.projects.push(createProject());
      db.projectTasks.push(
        createTask('t1', { status: 'completed', actual_finish: '2026-08-05' }),
        createTask('t2', { status: 'completed', actual_finish: '2026-08-10' }),
        createTask('t3', { status: 'completed', actual_finish: '2026-08-07' }),
      );

      const result = await calculateProgressSummary(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      expect(result.data!.last_completion).toBe('2026-08-10'); // most recent
    });

    it('should return null for last_completion when no tasks completed', async () => {
      db.projects.push(createProject());
      db.projectTasks.push(
        createTask('t1', { status: 'in_progress' }),
      );

      const result = await calculateProgressSummary(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      expect(result.data!.last_completion).toBeNull();
    });
  });


  // ═══════════════════════════════════════════════════════════════════════════
  // Milestone Overview Tests
  // ═══════════════════════════════════════════════════════════════════════════

  describe('getMilestoneOverview', () => {
    it('should return empty overview for project with no milestones', async () => {
      db.projects.push(createProject());

      const result = await getMilestoneOverview(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      expect(result.data!.total).toBe(0);
      expect(result.data!.reached).toBe(0);
      expect(result.data!.pending).toBe(0);
      expect(result.data!.missed).toBe(0);
      expect(result.data!.next_milestone).toBeNull();
      expect(result.data!.milestones).toHaveLength(0);
    });

    it('should count milestones by status', async () => {
      db.projects.push(createProject());
      db.projectMilestones.push(
        createMilestone('m1', { status: 'reached', actual_date: '2026-08-05' }),
        createMilestone('m2', { status: 'reached', actual_date: '2026-08-10' }),
        createMilestone('m3', { status: 'pending', planned_date: '2099-09-01' }),
        createMilestone('m4', { status: 'missed' }),
        createMilestone('m5', { status: 'skipped' }),
      );

      const result = await getMilestoneOverview(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      expect(result.data!.total).toBe(5);
      expect(result.data!.reached).toBe(2);
      expect(result.data!.pending).toBe(1);
      expect(result.data!.missed).toBe(1);
      expect(result.data!.skipped).toBe(1);
    });

    it('should identify the next pending milestone', async () => {
      db.projects.push(createProject());
      db.projectMilestones.push(
        createMilestone('m1', { status: 'reached', planned_date: '2026-08-01' }),
        createMilestone('m2', { status: 'pending', planned_date: '2099-08-15', milestone_name: 'Design Complete' }),
        createMilestone('m3', { status: 'pending', planned_date: '2099-09-01', milestone_name: 'Production Start' }),
      );

      const result = await getMilestoneOverview(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      expect(result.data!.next_milestone).not.toBeNull();
      expect(result.data!.next_milestone!.milestone_name).toBe('Design Complete');
    });

    it('should detect overdue milestones', async () => {
      db.projects.push(createProject());
      db.projectMilestones.push(
        createMilestone('m1', { status: 'pending', planned_date: '2026-01-01' }), // past = overdue
        createMilestone('m2', { status: 'pending', planned_date: '2099-12-31' }), // future = not overdue
      );

      const result = await getMilestoneOverview(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      const overdueMilestone = result.data!.milestones.find(m => m.id === 'm1');
      const futureMilestone = result.data!.milestones.find(m => m.id === 'm2');
      expect(overdueMilestone!.is_overdue).toBe(true);
      expect(futureMilestone!.is_overdue).toBe(false);
    });

    it('should calculate days variance for reached milestones', async () => {
      db.projects.push(createProject());
      db.projectMilestones.push(
        createMilestone('m1', { status: 'reached', planned_date: '2026-08-10', actual_date: '2026-08-12' }), // +2 days late
        createMilestone('m2', { status: 'reached', planned_date: '2026-08-15', actual_date: '2026-08-13' }), // -2 days early
      );

      const result = await getMilestoneOverview(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      const m1 = result.data!.milestones.find(m => m.id === 'm1');
      const m2 = result.data!.milestones.find(m => m.id === 'm2');
      expect(m1!.days_variance).toBe(2); // 2 days late
      expect(m2!.days_variance).toBe(-2); // 2 days early
    });

    it('should mark critical milestones', async () => {
      db.projects.push(createProject());
      db.projectMilestones.push(
        createMilestone('m1', { is_critical: 1, milestone_name: 'Critical Gate' }),
        createMilestone('m2', { is_critical: 0, milestone_name: 'Non-critical' }),
      );

      const result = await getMilestoneOverview(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      const critical = result.data!.milestones.find(m => m.id === 'm1');
      const nonCritical = result.data!.milestones.find(m => m.id === 'm2');
      expect(critical!.is_critical).toBe(true);
      expect(nonCritical!.is_critical).toBe(false);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // Full Project Detail Tests
  // ═══════════════════════════════════════════════════════════════════════════

  describe('getProjectDetail', () => {
    it('should return error for non-existent project', async () => {
      const result = await getProjectDetail(db as any, COMPANY_ID, 'non-existent');
      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('should return complete project detail with all sections', async () => {
      db.projects.push(createProject());
      db.projectTasks.push(
        createTask('t1', { status: 'completed', actual_start: '2026-08-01', actual_finish: '2026-08-05', planned_finish: '2026-08-07', is_critical: 1, assigned_department_id: 'dept-a', assigned_department: 'Phase A' }),
        createTask('t2', { status: 'in_progress', actual_start: '2026-08-06', planned_finish: '2099-12-31', assigned_department_id: 'dept-a', assigned_department: 'Phase A' }),
        createTask('t3', { status: 'not_started', planned_finish: '2099-12-31', assigned_department_id: 'dept-b', assigned_department: 'Phase B' }),
      );
      db.projectMilestones.push(
        createMilestone('m1', { status: 'reached', planned_date: '2026-08-05', actual_date: '2026-08-05' }),
        createMilestone('m2', { status: 'pending', planned_date: '2099-09-15' }),
      );

      const result = await getProjectDetail(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      const data = result.data!;

      // Project
      expect(data.project.id).toBe(PROJECT_ID);
      expect(data.project.project_name).toBe('Test Manufacturing Project');

      // Template & Calendar
      expect(data.template_name).toBe('Sheet Metal Standard');
      expect(data.calendar_name).toBe('India Standard Calendar');

      // KPI
      expect(data.kpi).toBeDefined();
      expect(data.kpi.total_tasks).toBe(3);
      expect(data.kpi.completed_tasks).toBe(1);
      expect(data.kpi.progress_percentage).toBe(33);

      // Schedule Variance
      expect(data.schedule_variance).toBeDefined();
      expect(data.schedule_variance.planned_start).toBe('2026-08-01');
      expect(data.schedule_variance.actual_start).toBe('2026-08-01');

      // Progress
      expect(data.progress).toBeDefined();
      expect(data.progress.overall_percentage).toBe(33);
      expect(data.progress.status_breakdown.completed).toBe(1);
      expect(data.progress.department_progress.length).toBe(2);

      // Milestones
      expect(data.milestones).toBeDefined();
      expect(data.milestones.total).toBe(2);
      expect(data.milestones.reached).toBe(1);
      expect(data.milestones.pending).toBe(1);
    });

    it('should enforce company isolation on full detail', async () => {
      db.projects.push(createProject({ company_id: 'other-company' }));
      const result = await getProjectDetail(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(false);
    });

    it('should handle project with no template gracefully', async () => {
      db.projects.push(createProject({ source_template_id: null }));
      db.projectTasks.push(createTask('t1', { status: 'not_started' }));

      const result = await getProjectDetail(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      expect(result.data!.template_name).toBeNull();
    });

    it('should work with 100% complete project', async () => {
      db.projects.push(createProject({ status: 'completed', progress_percentage: 100, total_tasks: 3, completed_tasks: 3 }));
      db.projectTasks.push(
        createTask('t1', { status: 'completed', planned_finish: '2026-08-07', actual_finish: '2026-08-06' }),
        createTask('t2', { status: 'completed', planned_finish: '2026-08-14', actual_finish: '2026-08-14' }),
        createTask('t3', { status: 'completed', planned_finish: '2026-08-21', actual_finish: '2026-08-20' }),
      );
      db.projectMilestones.push(
        createMilestone('m1', { status: 'reached', planned_date: '2026-08-21', actual_date: '2026-08-20' }),
      );

      const result = await getProjectDetail(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      expect(result.data!.kpi.health).toBe('completed');
      expect(result.data!.kpi.on_time_percentage).toBe(100);
      expect(result.data!.progress.overall_percentage).toBe(100);
    });

    it('should handle project with only planning status and no actual work', async () => {
      db.projects.push(createProject({ status: 'planning', progress_percentage: 0, total_tasks: 5, completed_tasks: 0 }));
      db.projectTasks.push(
        createTask('t1', { status: 'not_started', planned_finish: '2099-08-07' }),
        createTask('t2', { status: 'not_started', planned_finish: '2099-08-14' }),
        createTask('t3', { status: 'not_started', planned_finish: '2099-08-21' }),
        createTask('t4', { status: 'not_started', planned_finish: '2099-08-28' }),
        createTask('t5', { status: 'not_started', planned_finish: '2099-09-04' }),
      );

      const result = await getProjectDetail(db as any, COMPANY_ID, PROJECT_ID);
      expect(result.success).toBe(true);
      expect(result.data!.kpi.progress_percentage).toBe(0);
      expect(result.data!.kpi.on_time_percentage).toBe(100);
      expect(result.data!.kpi.overdue_tasks).toBe(0);
      expect(result.data!.schedule_variance.actual_start).toBeNull();
    });
  });
});
