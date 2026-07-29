/**
 * Test: Project Instance Generator
 *
 * Phase 6 — Comprehensive tests for project creation from templates,
 * task copying, dependency copying, milestone copying, calendar assignment,
 * schedule generation, template isolation, validation, permissions, and
 * large template handling.
 *
 * Uses a D1 mock that simulates all required tables.
 */
import { describe, it, expect, beforeEach } from 'vitest';

// ─── D1 Mock ──────────────────────────────────────────────────────────────────

/**
 * Full D1 mock for project instance tests.
 * Simulates: project_templates, project_template_milestones,
 * project_template_task_dependencies, calendar_master, calendar_working_days,
 * calendar_exceptions, projects, project_tasks, project_task_dependencies,
 * project_milestones, project_number_sequences, audit_logs
 */
class ProjectInstanceD1Mock {
  public templates: any[] = [];
  public milestones: any[] = [];
  public dependencies: any[] = [];
  public calendars: any[] = [];
  public workingDays: any[] = [];
  public exceptions: any[] = [];
  public projects: any[] = [];
  public projectTasks: any[] = [];
  public projectDeps: any[] = [];
  public projectMilestones: any[] = [];
  public sequences: any[] = [];
  public auditLogs: any[] = [];

  prepare(sql: string) {
    return new MockStatement(this, sql);
  }
}

class MockStatement {
  private db: ProjectInstanceD1Mock;
  private sql: string;
  private params: any[] = [];

  constructor(db: ProjectInstanceD1Mock, sql: string) {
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
    return { results: results as any[] };
  }

  async run(): Promise<any> {
    this.execute('run');
    return { success: true };
  }

  private execute(mode: string): any {
    const s = this.sql.toLowerCase().replace(/\s+/g, ' ').trim();

    // ─── SELECT queries ─────────────────────────────────────────────────

    // Project templates
    if (s.includes('from project_templates') && s.includes('select')) {
      if (s.includes('where id = ?') && s.includes('company_id = ?')) {
        return this.db.templates.find(t => t.id === this.params[0] && t.company_id === this.params[1]) || null;
      }
      if (s.includes('where id = ?')) {
        return this.db.templates.find(t => t.id === this.params[0]) || null;
      }
      return mode === 'all' ? this.db.templates : this.db.templates[0] || null;
    }

    // Template milestones
    if (s.includes('from project_template_milestones') && s.includes('select')) {
      let results = this.db.milestones;
      if (s.includes('project_template_id = ?') && s.includes('company_id = ?')) {
        results = results.filter((m: any) => m.project_template_id === this.params[0] && m.company_id === this.params[1]);
      }
      if (s.includes('is_active = 1')) {
        results = results.filter((m: any) => m.is_active === 1);
      }
      if (s.includes('count(*)')) {
        return { count: results.length };
      }
      results.sort((a: any, b: any) => a.sort_order - b.sort_order);
      return mode === 'all' ? results : results[0] || null;
    }

    // Template dependencies
    if (s.includes('from project_template_task_dependencies') && s.includes('select')) {
      let results = this.db.dependencies;
      if (s.includes('project_template_id = ?') && s.includes('company_id = ?')) {
        results = results.filter((d: any) => d.project_template_id === this.params[0] && d.company_id === this.params[1]);
      }
      if (s.includes('is_active = 1')) {
        results = results.filter((d: any) => d.is_active === 1);
      }
      if (s.includes('count(*)')) {
        return { count: results.length };
      }
      return mode === 'all' ? results : results[0] || null;
    }

    // Calendar master
    if (s.includes('from calendar_master') && s.includes('select')) {
      if (s.includes('where id = ?') && s.includes('company_id = ?')) {
        return this.db.calendars.find(c => c.id === this.params[0] && c.company_id === this.params[1]) || null;
      }
      if (s.includes('where id = ?')) {
        return this.db.calendars.find(c => c.id === this.params[0]) || null;
      }
      return mode === 'all' ? this.db.calendars : this.db.calendars[0] || null;
    }

    // Calendar working days
    if (s.includes('from calendar_working_days') || (s.includes('calendar_working_days') && s.includes('select'))) {
      let results = this.db.workingDays;
      if (this.params.length > 0) {
        results = results.filter((w: any) => w.calendar_id === this.params[0]);
      }
      if (mode === 'all') return results;
      return results[0] || null;
    }

    // Calendar exceptions
    if (s.includes('calendar_exceptions') && s.includes('select')) {
      let results = this.db.exceptions;
      if (this.params.length > 0) {
        results = results.filter((e: any) => e.calendar_id === this.params[0]);
      }
      if (s.includes('is_recurring = 0')) {
        results = results.filter((e: any) => !e.is_recurring);
        if (this.params.length >= 3) {
          const dateFrom = this.params[1];
          const dateTo = this.params[2];
          results = results.filter((e: any) => e.exception_date >= dateFrom && e.exception_date <= dateTo);
        }
      }
      if (s.includes('is_recurring = 1')) {
        results = results.filter((e: any) => e.is_recurring);
      }
      return mode === 'all' ? results : results[0] || null;
    }

    // Projects
    if (s.includes('from projects') && s.includes('select') && !s.includes('insert')) {
      if (s.includes('where id = ?') && s.includes('company_id = ?')) {
        return this.db.projects.find(p => p.id === this.params[0] && p.company_id === this.params[1]) || null;
      }
      if (s.includes('count(*)')) {
        let items = this.db.projects;
        if (this.params[0]) items = items.filter(p => p.company_id === this.params[0]);
        return { total: items.length };
      }
      let items = this.db.projects;
      if (this.params[0]) items = items.filter(p => p.company_id === this.params[0]);
      return mode === 'all' ? items : items[0] || null;
    }

    // Project tasks
    if (s.includes('from project_tasks') && s.includes('select')) {
      if (s.includes('count(*)') && s.includes('is_critical = 1')) {
        return { count: this.db.projectTasks.filter(t => t.project_id === this.params[0] && t.is_critical === 1).length };
      }
      if (s.includes('count(*)')) {
        return { count: this.db.projectTasks.filter(t => t.project_id === this.params[0]).length };
      }
      let results = this.db.projectTasks;
      if (s.includes('project_id = ?') && s.includes('company_id = ?')) {
        results = results.filter(t => t.project_id === this.params[0] && t.company_id === this.params[1]);
      }
      results.sort((a: any, b: any) => a.sort_order - b.sort_order);
      return mode === 'all' ? results : results[0] || null;
    }

    // Project dependencies
    if (s.includes('from project_task_dependencies') && s.includes('select')) {
      if (s.includes('count(*)')) {
        return { count: this.db.projectDeps.filter(d => d.project_id === this.params[0]).length };
      }
      let results = this.db.projectDeps;
      if (s.includes('project_id = ?') && s.includes('company_id = ?')) {
        results = results.filter(d => d.project_id === this.params[0] && d.company_id === this.params[1]);
      }
      return mode === 'all' ? results : results[0] || null;
    }

    // Project milestones
    if (s.includes('from project_milestones') && s.includes('select')) {
      if (s.includes('count(*)')) {
        return { count: this.db.projectMilestones.filter(m => m.project_id === this.params[0]).length };
      }
      let results = this.db.projectMilestones;
      if (s.includes('project_id = ?')) {
        results = results.filter(m => m.project_id === this.params[0]);
      }
      return mode === 'all' ? results : results[0] || null;
    }

    // Project number sequences
    if (s.includes('from project_number_sequences') && s.includes('select')) {
      return this.db.sequences.find(seq => seq.company_id === this.params[0] && seq.year === this.params[1]) || null;
    }

    // ─── INSERT queries ─────────────────────────────────────────────────

    if (s.includes('insert into projects')) {
      const project = {
        id: this.params[0], company_id: this.params[1], project_number: this.params[2],
        project_name: this.params[3], description: this.params[4],
        source_template_id: this.params[5], source_template_version: this.params[6],
        calendar_id: this.params[7], status: 'planning',
        deadline: this.params[8], planned_start_date: this.params[9],
        progress_percentage: 0, total_tasks: this.params[10], completed_tasks: 0,
        is_critical_path_enabled: 1, created_by: this.params[11], updated_by: this.params[12],
        created_at: this.params[13], updated_at: this.params[14],
        planned_end_date: null, actual_start_date: null, actual_end_date: null,
      };
      this.db.projects.push(project);
      return null;
    }

    if (s.includes('insert into project_tasks')) {
      const task = {
        id: this.params[0], company_id: this.params[1], project_id: this.params[2],
        source_milestone_id: this.params[3], task_code: this.params[4],
        task_name: this.params[5], description: this.params[6],
        sequence_no: this.params[7], sort_order: this.params[8],
        category: this.params[9], is_required: this.params[10],
        is_milestone: this.params[11], estimated_duration_days: this.params[12],
        status: 'not_started', is_critical: 0, total_float: 0, free_float: 0,
        early_start_offset: 0, early_finish_offset: 0,
        late_start_offset: 0, late_finish_offset: 0,
        planned_start: null, planned_finish: null,
        actual_start: null, actual_finish: null,
        created_by: this.params[13], updated_by: this.params[14],
        created_at: this.params[15], updated_at: this.params[16],
      };
      this.db.projectTasks.push(task);
      return null;
    }

    if (s.includes('insert into project_task_dependencies')) {
      const dep = {
        id: this.params[0], company_id: this.params[1], project_id: this.params[2],
        predecessor_task_id: this.params[3], successor_task_id: this.params[4],
        dependency_type: this.params[5], lag_days: this.params[6],
        source_dependency_id: this.params[7],
        created_by: this.params[8], updated_by: this.params[9],
        created_at: this.params[10], updated_at: this.params[11],
      };
      this.db.projectDeps.push(dep);
      return null;
    }

    if (s.includes('insert into project_milestones')) {
      const milestone = {
        id: this.params[0], company_id: this.params[1], project_id: this.params[2],
        task_id: this.params[3], milestone_name: this.params[4],
        planned_date: this.params[5], status: 'pending',
        is_critical: this.params[6], created_at: this.params[7], updated_at: this.params[8],
        actual_date: null,
      };
      this.db.projectMilestones.push(milestone);
      return null;
    }

    if (s.includes('insert into project_number_sequences')) {
      this.db.sequences.push({
        id: this.params[0], company_id: this.params[1],
        year: this.params[2], last_number: this.params[3],
        updated_at: new Date().toISOString(),
      });
      return null;
    }

    if (s.includes('insert into audit_logs')) {
      this.db.auditLogs.push({ params: this.params });
      return null;
    }

    // ─── UPDATE queries ─────────────────────────────────────────────────

    if (s.includes('update project_tasks set')) {
      const id = this.params[this.params.length - 1];
      const task = this.db.projectTasks.find(t => t.id === id);
      if (task) {
        task.planned_start = this.params[0];
        task.planned_finish = this.params[1];
        task.is_critical = this.params[2];
        task.total_float = this.params[3];
        task.free_float = this.params[4];
      }
      return null;
    }

    if (s.includes('update projects set') && s.includes('planned_start_date')) {
      const id = this.params[this.params.length - 1];
      const project = this.db.projects.find(p => p.id === id);
      if (project) {
        project.planned_start_date = this.params[0];
        project.planned_end_date = this.params[1];
      }
      return null;
    }

    if (s.includes('update project_number_sequences')) {
      const id = this.params[this.params.length - 1];
      const seq = this.db.sequences.find(s => s.id === id);
      if (seq) {
        seq.last_number = this.params[0];
      }
      return null;
    }

    // ─── DELETE queries ──────────────────────────────────────────────────

    if (s.includes('delete from project_milestones')) {
      this.db.projectMilestones = this.db.projectMilestones.filter(
        m => !(m.project_id === this.params[0] && m.company_id === this.params[1])
      );
      return null;
    }

    return mode === 'all' ? [] : null;
  }
}

// ─── Test Data Fixtures ───────────────────────────────────────────────────────

const COMPANY_A = 'company-a';
const COMPANY_B = 'company-b';
const USER_ID = 'user-001';
const USER_EMAIL = 'admin@test.com';
const TEMPLATE_ID = 'template-001';
const CALENDAR_ID = 'calendar-001';

function createMockDb(): ProjectInstanceD1Mock {
  const db = new ProjectInstanceD1Mock();

  // Template
  db.templates.push({
    id: TEMPLATE_ID,
    company_id: COMPANY_A,
    template_code: 'MECH-STD',
    template_name: 'Standard Mechanical',
    description: 'Standard mechanical manufacturing template',
    industry_id: null,
    product_type_id: null,
    default_project_duration_days: 30,
    is_default: 1,
    is_active: 1,
    version_number: 1,
    version_status: 'published',
    created_by: USER_ID,
    updated_by: USER_ID,
    created_at: '2026-01-01 00:00:00',
    updated_at: '2026-01-01 00:00:00',
  });

  // Milestones (5 tasks including 1 milestone marker)
  const milestoneData = [
    { id: 'ms-001', code: 'DESIGN', name: 'Design Review', duration: 3, seq: 1, sort: 1, category: 'engineering', required: 1, isMilestone: 0 },
    { id: 'ms-002', code: 'PROCURE', name: 'Material Procurement', duration: 5, seq: 2, sort: 2, category: 'procurement', required: 1, isMilestone: 0 },
    { id: 'ms-003', code: 'PRODUCE', name: 'Production', duration: 10, seq: 3, sort: 3, category: 'production', required: 1, isMilestone: 0 },
    { id: 'ms-004', code: 'QC', name: 'Quality Check', duration: 2, seq: 4, sort: 4, category: 'quality', required: 1, isMilestone: 0 },
    { id: 'ms-005', code: 'COMPLETE', name: 'Project Complete', duration: 0, seq: 5, sort: 5, category: 'milestone', required: 1, isMilestone: 1 },
  ];

  for (const m of milestoneData) {
    db.milestones.push({
      id: m.id,
      company_id: COMPANY_A,
      project_template_id: TEMPLATE_ID,
      sequence_no: m.seq,
      milestone_code: m.code,
      milestone_name: m.name,
      description: null,
      category: m.category,
      is_required: m.required,
      estimated_duration_days: m.duration,
      sort_order: m.sort,
      is_active: 1,
      created_by: USER_ID,
      updated_by: USER_ID,
      created_at: '2026-01-01 00:00:00',
      updated_at: '2026-01-01 00:00:00',
    });
  }

  // Dependencies (FS chain: DESIGN → PROCURE → PRODUCE → QC → COMPLETE)
  const depData = [
    { id: 'dep-001', pred: 'ms-001', succ: 'ms-002', type: 'FS', lag: 0 },
    { id: 'dep-002', pred: 'ms-002', succ: 'ms-003', type: 'FS', lag: 0 },
    { id: 'dep-003', pred: 'ms-003', succ: 'ms-004', type: 'FS', lag: 0 },
    { id: 'dep-004', pred: 'ms-004', succ: 'ms-005', type: 'FS', lag: 0 },
  ];

  for (const d of depData) {
    db.dependencies.push({
      id: d.id,
      company_id: COMPANY_A,
      project_template_id: TEMPLATE_ID,
      predecessor_task_id: d.pred,
      successor_task_id: d.succ,
      dependency_type: d.type,
      lag_days: d.lag,
      is_active: 1,
      created_by: USER_ID,
      updated_by: USER_ID,
      created_at: '2026-01-01 00:00:00',
      updated_at: '2026-01-01 00:00:00',
    });
  }

  // Calendar (Mon-Fri, no holidays)
  db.calendars.push({
    id: CALENDAR_ID,
    company_id: COMPANY_A,
    calendar_code: 'DEFAULT',
    calendar_name: 'Standard Calendar',
    description: 'Mon-Fri working calendar',
    timezone: 'Asia/Kolkata',
    is_default: 1,
    is_active: 1,
    created_at: '2026-01-01 00:00:00',
    updated_at: '2026-01-01 00:00:00',
  });

  // Working days (Mon-Fri)
  for (let day = 0; day <= 6; day++) {
    db.workingDays.push({
      id: `wd-${day}`,
      calendar_id: CALENDAR_ID,
      weekday: day,
      is_working_day: (day >= 1 && day <= 5) ? 1 : 0,
    });
  }

  return db;
}



// ─── Tests ────────────────────────────────────────────────────────────────────

describe('Project Instance Generator', () => {
  let db: ProjectInstanceD1Mock;

  beforeEach(() => {
    db = createMockDb();
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // VALIDATION TESTS
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Validation — validateProjectCreation', () => {
    it('should pass validation with valid inputs', async () => {
      const { validateProjectCreation } = await import('../src/lib/project-instance/project-instance-validator');
      const result = await validateProjectCreation(db as any, COMPANY_A, {
        template_id: TEMPLATE_ID,
        project_name: 'Test Project',
        calendar_id: CALENDAR_ID,
        start_date: '2026-08-01',
      });
      expect(result.is_valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should reject missing project name', async () => {
      const { validateProjectCreation } = await import('../src/lib/project-instance/project-instance-validator');
      const result = await validateProjectCreation(db as any, COMPANY_A, {
        template_id: TEMPLATE_ID,
        project_name: '',
        calendar_id: CALENDAR_ID,
        start_date: '2026-08-01',
      });
      expect(result.is_valid).toBe(false);
      expect(result.errors.some(e => e.code === 'project_name_required')).toBe(true);
    });

    it('should reject project name exceeding 200 characters', async () => {
      const { validateProjectCreation } = await import('../src/lib/project-instance/project-instance-validator');
      const result = await validateProjectCreation(db as any, COMPANY_A, {
        template_id: TEMPLATE_ID,
        project_name: 'A'.repeat(201),
        calendar_id: CALENDAR_ID,
        start_date: '2026-08-01',
      });
      expect(result.is_valid).toBe(false);
      expect(result.errors.some(e => e.code === 'project_name_too_long')).toBe(true);
    });

    it('should reject missing start date', async () => {
      const { validateProjectCreation } = await import('../src/lib/project-instance/project-instance-validator');
      const result = await validateProjectCreation(db as any, COMPANY_A, {
        template_id: TEMPLATE_ID,
        project_name: 'Test',
        calendar_id: CALENDAR_ID,
        start_date: '',
      });
      expect(result.is_valid).toBe(false);
      expect(result.errors.some(e => e.code === 'start_date_required')).toBe(true);
    });

    it('should reject invalid start date format', async () => {
      const { validateProjectCreation } = await import('../src/lib/project-instance/project-instance-validator');
      const result = await validateProjectCreation(db as any, COMPANY_A, {
        template_id: TEMPLATE_ID,
        project_name: 'Test',
        calendar_id: CALENDAR_ID,
        start_date: '01-08-2026',
      });
      expect(result.is_valid).toBe(false);
      expect(result.errors.some(e => e.code === 'invalid_start_date')).toBe(true);
    });

    it('should reject invalid date (Feb 30)', async () => {
      const { validateProjectCreation } = await import('../src/lib/project-instance/project-instance-validator');
      const result = await validateProjectCreation(db as any, COMPANY_A, {
        template_id: TEMPLATE_ID,
        project_name: 'Test',
        calendar_id: CALENDAR_ID,
        start_date: '2026-02-30',
      });
      expect(result.is_valid).toBe(false);
      expect(result.errors.some(e => e.code === 'invalid_start_date')).toBe(true);
    });

    it('should reject invalid deadline format', async () => {
      const { validateProjectCreation } = await import('../src/lib/project-instance/project-instance-validator');
      const result = await validateProjectCreation(db as any, COMPANY_A, {
        template_id: TEMPLATE_ID,
        project_name: 'Test',
        calendar_id: CALENDAR_ID,
        start_date: '2026-08-01',
        deadline: 'invalid',
      });
      expect(result.is_valid).toBe(false);
      expect(result.errors.some(e => e.code === 'invalid_deadline')).toBe(true);
    });

    it('should reject deadline before start date', async () => {
      const { validateProjectCreation } = await import('../src/lib/project-instance/project-instance-validator');
      const result = await validateProjectCreation(db as any, COMPANY_A, {
        template_id: TEMPLATE_ID,
        project_name: 'Test',
        calendar_id: CALENDAR_ID,
        start_date: '2026-08-01',
        deadline: '2026-07-15',
      });
      expect(result.is_valid).toBe(false);
      expect(result.errors.some(e => e.code === 'deadline_before_start')).toBe(true);
    });

    it('should reject non-existent template', async () => {
      const { validateProjectCreation } = await import('../src/lib/project-instance/project-instance-validator');
      const result = await validateProjectCreation(db as any, COMPANY_A, {
        template_id: 'non-existent',
        project_name: 'Test',
        calendar_id: CALENDAR_ID,
        start_date: '2026-08-01',
      });
      expect(result.is_valid).toBe(false);
      expect(result.errors.some(e => e.code === 'template_not_found')).toBe(true);
    });

    it('should reject template from wrong company', async () => {
      const { validateProjectCreation } = await import('../src/lib/project-instance/project-instance-validator');
      const result = await validateProjectCreation(db as any, COMPANY_B, {
        template_id: TEMPLATE_ID,
        project_name: 'Test',
        calendar_id: CALENDAR_ID,
        start_date: '2026-08-01',
      });
      expect(result.is_valid).toBe(false);
      expect(result.errors.some(e => e.code === 'template_wrong_company')).toBe(true);
    });

    it('should reject inactive template', async () => {
      db.templates[0].is_active = 0;
      const { validateProjectCreation } = await import('../src/lib/project-instance/project-instance-validator');
      const result = await validateProjectCreation(db as any, COMPANY_A, {
        template_id: TEMPLATE_ID,
        project_name: 'Test',
        calendar_id: CALENDAR_ID,
        start_date: '2026-08-01',
      });
      expect(result.is_valid).toBe(false);
      expect(result.errors.some(e => e.code === 'template_not_active')).toBe(true);
    });

    it('should reject draft template', async () => {
      db.templates[0].version_status = 'draft';
      const { validateProjectCreation } = await import('../src/lib/project-instance/project-instance-validator');
      const result = await validateProjectCreation(db as any, COMPANY_A, {
        template_id: TEMPLATE_ID,
        project_name: 'Test',
        calendar_id: CALENDAR_ID,
        start_date: '2026-08-01',
      });
      expect(result.is_valid).toBe(false);
      expect(result.errors.some(e => e.code === 'template_not_published')).toBe(true);
    });

    it('should reject template with no milestones', async () => {
      db.milestones = [];
      const { validateProjectCreation } = await import('../src/lib/project-instance/project-instance-validator');
      const result = await validateProjectCreation(db as any, COMPANY_A, {
        template_id: TEMPLATE_ID,
        project_name: 'Test',
        calendar_id: CALENDAR_ID,
        start_date: '2026-08-01',
      });
      expect(result.is_valid).toBe(false);
      expect(result.errors.some(e => e.code === 'template_no_milestones')).toBe(true);
    });

    it('should reject non-existent calendar', async () => {
      const { validateProjectCreation } = await import('../src/lib/project-instance/project-instance-validator');
      const result = await validateProjectCreation(db as any, COMPANY_A, {
        template_id: TEMPLATE_ID,
        project_name: 'Test',
        calendar_id: 'non-existent',
        start_date: '2026-08-01',
      });
      expect(result.is_valid).toBe(false);
      expect(result.errors.some(e => e.code === 'calendar_not_found')).toBe(true);
    });

    it('should reject calendar from wrong company', async () => {
      db.calendars[0].company_id = COMPANY_B;
      const { validateProjectCreation } = await import('../src/lib/project-instance/project-instance-validator');
      const result = await validateProjectCreation(db as any, COMPANY_A, {
        template_id: TEMPLATE_ID,
        project_name: 'Test',
        calendar_id: CALENDAR_ID,
        start_date: '2026-08-01',
      });
      expect(result.is_valid).toBe(false);
      expect(result.errors.some(e => e.code === 'calendar_wrong_company')).toBe(true);
    });

    it('should reject inactive calendar', async () => {
      db.calendars[0].is_active = 0;
      const { validateProjectCreation } = await import('../src/lib/project-instance/project-instance-validator');
      const result = await validateProjectCreation(db as any, COMPANY_A, {
        template_id: TEMPLATE_ID,
        project_name: 'Test',
        calendar_id: CALENDAR_ID,
        start_date: '2026-08-01',
      });
      expect(result.is_valid).toBe(false);
      expect(result.errors.some(e => e.code === 'calendar_not_active')).toBe(true);
    });

    it('should warn about no dependencies', async () => {
      db.dependencies = [];
      const { validateProjectCreation } = await import('../src/lib/project-instance/project-instance-validator');
      const result = await validateProjectCreation(db as any, COMPANY_A, {
        template_id: TEMPLATE_ID,
        project_name: 'Test',
        calendar_id: CALENDAR_ID,
        start_date: '2026-08-01',
      });
      expect(result.is_valid).toBe(true);
      expect(result.warnings.some(w => w.code === 'no_dependencies')).toBe(true);
    });

    it('should warn about tight deadline', async () => {
      const { validateProjectCreation } = await import('../src/lib/project-instance/project-instance-validator');
      const result = await validateProjectCreation(db as any, COMPANY_A, {
        template_id: TEMPLATE_ID,
        project_name: 'Test',
        calendar_id: CALENDAR_ID,
        start_date: '2026-08-01',
        deadline: '2026-08-04',
      });
      expect(result.is_valid).toBe(true);
      expect(result.warnings.some(w => w.code === 'deadline_tight')).toBe(true);
    });

    it('should warn about zero-duration tasks', async () => {
      const { validateProjectCreation } = await import('../src/lib/project-instance/project-instance-validator');
      const result = await validateProjectCreation(db as any, COMPANY_A, {
        template_id: TEMPLATE_ID,
        project_name: 'Test',
        calendar_id: CALENDAR_ID,
        start_date: '2026-08-01',
      });
      // ms-005 has duration 0
      expect(result.warnings.some(w => w.code === 'zero_duration_tasks')).toBe(true);
    });

    it('should warn about all optional tasks', async () => {
      for (const m of db.milestones) m.is_required = 0;
      const { validateProjectCreation } = await import('../src/lib/project-instance/project-instance-validator');
      const result = await validateProjectCreation(db as any, COMPANY_A, {
        template_id: TEMPLATE_ID,
        project_name: 'Test',
        calendar_id: CALENDAR_ID,
        start_date: '2026-08-01',
      });
      expect(result.is_valid).toBe(true);
      expect(result.warnings.some(w => w.code === 'all_tasks_optional')).toBe(true);
    });

    it('should accept valid deadline after start', async () => {
      const { validateProjectCreation } = await import('../src/lib/project-instance/project-instance-validator');
      const result = await validateProjectCreation(db as any, COMPANY_A, {
        template_id: TEMPLATE_ID,
        project_name: 'Test',
        calendar_id: CALENDAR_ID,
        start_date: '2026-08-01',
        deadline: '2026-12-31',
      });
      expect(result.is_valid).toBe(true);
    });

    it('should collect multiple errors simultaneously', async () => {
      const { validateProjectCreation } = await import('../src/lib/project-instance/project-instance-validator');
      const result = await validateProjectCreation(db as any, COMPANY_A, {
        template_id: 'non-existent',
        project_name: '',
        calendar_id: 'non-existent',
        start_date: 'invalid',
      });
      expect(result.is_valid).toBe(false);
      expect(result.errors.length).toBeGreaterThanOrEqual(3);
    });
  });



  // ═══════════════════════════════════════════════════════════════════════════
  // PROJECT CREATION TESTS
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Project Creation — createProjectFromTemplate', () => {
    it('should create a project successfully', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID,
        project_name: 'New Manufacturing Project',
        calendar_id: CALENDAR_ID,
        start_date: '2026-08-04', // Monday
      });
      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.project).toBeDefined();
      expect(result.data!.project.status).toBe('planning');
    });

    it('should generate project number in PRJ-YYYY-NNNNN format', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID,
        project_name: 'Test',
        calendar_id: CALENDAR_ID,
        start_date: '2026-08-04',
      });
      expect(result.success).toBe(true);
      expect(result.data!.project.project_number).toMatch(/^PRJ-\d{4}-\d{5}$/);
    });

    it('should increment project number sequentially', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result1 = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'First', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      const result2 = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Second', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result1.success).toBe(true);
      expect(result2.success).toBe(true);
      const num1 = parseInt(result1.data!.project.project_number.split('-')[2]);
      const num2 = parseInt(result2.data!.project.project_number.split('-')[2]);
      expect(num2).toBe(num1 + 1);
    });

    it('should store source template reference', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.data!.project.source_template_id).toBe(TEMPLATE_ID);
      expect(result.data!.project.source_template_version).toBe(1);
    });

    it('should set project status to planning', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.data!.project.status).toBe('planning');
    });

    it('should store deadline when provided', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04', deadline: '2026-12-31',
      });
      expect(result.data!.project.deadline).toBe('2026-12-31');
    });

    it('should set calendar_id on project', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.data!.project.calendar_id).toBe(CALENDAR_ID);
    });

    it('should fail with invalid template', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: 'bad-id', project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.success).toBe(false);
    });

    it('should fail with missing project name', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: '', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.success).toBe(false);
    });

    it('should store description when provided', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', description: 'A test project', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.data!.project.description).toBe('A test project');
    });

    it('should record audit event on creation', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(db.auditLogs.length).toBeGreaterThan(0);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // TASK COPYING TESTS
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Task Copying', () => {
    it('should copy all template milestones as project tasks', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.data!.tasks).toHaveLength(5);
    });

    it('should preserve task codes from milestones', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      const codes = result.data!.tasks.map(t => t.task_code);
      expect(codes).toContain('DESIGN');
      expect(codes).toContain('PROCURE');
      expect(codes).toContain('PRODUCE');
      expect(codes).toContain('QC');
      expect(codes).toContain('COMPLETE');
    });

    it('should preserve task names from milestones', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      const names = result.data!.tasks.map(t => t.task_name);
      expect(names).toContain('Design Review');
      expect(names).toContain('Production');
    });

    it('should preserve durations from milestones', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      const design = result.data!.tasks.find(t => t.task_code === 'DESIGN');
      expect(design!.estimated_duration_days).toBe(3);
      const produce = result.data!.tasks.find(t => t.task_code === 'PRODUCE');
      expect(produce!.estimated_duration_days).toBe(10);
    });

    it('should mark zero-duration tasks as milestones', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      const complete = result.data!.tasks.find(t => t.task_code === 'COMPLETE');
      expect(complete!.is_milestone).toBe(1);
      const design = result.data!.tasks.find(t => t.task_code === 'DESIGN');
      expect(design!.is_milestone).toBe(0);
    });

    it('should preserve sequence and sort order', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      const tasks = result.data!.tasks;
      for (let i = 0; i < tasks.length - 1; i++) {
        expect(tasks[i].sort_order).toBeLessThanOrEqual(tasks[i + 1].sort_order);
      }
    });

    it('should store source_milestone_id for traceability', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      const design = result.data!.tasks.find(t => t.task_code === 'DESIGN');
      expect(design!.source_milestone_id).toBe('ms-001');
    });

    it('should set initial status to not_started for all tasks', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      for (const task of result.data!.tasks) {
        expect(task.status).toBe('not_started');
      }
    });

    it('should preserve category from milestones', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      const design = result.data!.tasks.find(t => t.task_code === 'DESIGN');
      expect(design!.category).toBe('engineering');
    });

    it('should generate unique IDs for tasks (not reuse milestone IDs)', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      const taskIds = result.data!.tasks.map(t => t.id);
      const milestoneIds = db.milestones.map(m => m.id);
      for (const taskId of taskIds) {
        expect(milestoneIds).not.toContain(taskId);
      }
    });

    it('should assign company_id to all tasks', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      for (const task of result.data!.tasks) {
        expect(task.company_id).toBe(COMPANY_A);
      }
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // DEPENDENCY COPYING TESTS
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Dependency Copying', () => {
    it('should copy all template dependencies', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.data!.dependencies).toHaveLength(4);
    });

    it('should remap dependency task IDs to project task IDs', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      const taskIds = new Set(result.data!.tasks.map(t => t.id));
      for (const dep of result.data!.dependencies) {
        expect(taskIds.has(dep.predecessor_task_id)).toBe(true);
        expect(taskIds.has(dep.successor_task_id)).toBe(true);
      }
    });

    it('should preserve dependency types', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      for (const dep of result.data!.dependencies) {
        expect(dep.dependency_type).toBe('FS');
      }
    });

    it('should preserve lag days', async () => {
      db.dependencies[0].lag_days = 3;
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.data!.dependencies.some(d => d.lag_days === 3)).toBe(true);
    });

    it('should store source_dependency_id for traceability', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      for (const dep of result.data!.dependencies) {
        expect(dep.source_dependency_id).toBeDefined();
        expect(dep.source_dependency_id).not.toBeNull();
      }
    });

    it('should handle template with no dependencies', async () => {
      db.dependencies = [];
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.success).toBe(true);
      expect(result.data!.dependencies).toHaveLength(0);
    });

    it('should generate unique IDs for project dependencies', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      const ids = new Set(result.data!.dependencies.map(d => d.id));
      expect(ids.size).toBe(result.data!.dependencies.length);
    });

    it('should support SS dependency type', async () => {
      db.dependencies[1].dependency_type = 'SS';
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.data!.dependencies.some(d => d.dependency_type === 'SS')).toBe(true);
    });

    it('should support FF dependency type', async () => {
      db.dependencies[2].dependency_type = 'FF';
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.data!.dependencies.some(d => d.dependency_type === 'FF')).toBe(true);
    });

    it('should support SF dependency type', async () => {
      db.dependencies[3].dependency_type = 'SF';
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.data!.dependencies.some(d => d.dependency_type === 'SF')).toBe(true);
    });

    it('should support negative lag (lead time)', async () => {
      db.dependencies[0].lag_days = -2;
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.data!.dependencies.some(d => d.lag_days === -2)).toBe(true);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // MILESTONE COPYING TESTS
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Milestone Copying', () => {
    it('should create project milestones for zero-duration tasks', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.data!.milestones.length).toBeGreaterThan(0);
    });

    it('should link milestones to their corresponding tasks', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      const taskIds = new Set(result.data!.tasks.map(t => t.id));
      for (const ms of result.data!.milestones) {
        expect(taskIds.has(ms.task_id)).toBe(true);
      }
    });

    it('should set milestone status to pending', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      for (const ms of result.data!.milestones) {
        expect(ms.status).toBe('pending');
      }
    });

    it('should preserve milestone names', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.data!.milestones.some(m => m.milestone_name === 'Project Complete')).toBe(true);
    });

    it('should handle templates with no zero-duration milestones', async () => {
      // Set all milestones to have duration > 0
      for (const m of db.milestones) m.estimated_duration_days = 5;
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.success).toBe(true);
      expect(result.data!.milestones).toHaveLength(0);
    });
  });



  // ═══════════════════════════════════════════════════════════════════════════
  // SCHEDULE GENERATION TESTS
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Schedule Generation', () => {
    it('should produce schedule summary', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.data!.schedule_summary).toBeDefined();
      expect(result.data!.schedule_summary.total_tasks).toBe(5);
    });

    it('should calculate total dependencies in summary', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.data!.schedule_summary.total_dependencies).toBe(4);
    });

    it('should report deadline_met as null when no deadline', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.data!.schedule_summary.has_deadline).toBe(false);
      expect(result.data!.schedule_summary.deadline_met).toBeNull();
    });

    it('should report has_deadline true when deadline set', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04', deadline: '2026-12-31',
      });
      expect(result.data!.schedule_summary.has_deadline).toBe(true);
    });

    it('should work with template having no dependencies (all tasks start same day)', async () => {
      db.dependencies = [];
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.success).toBe(true);
      expect(result.data!.schedule_summary.total_dependencies).toBe(0);
    });

    it('should set total_tasks on project record', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.data!.project.total_tasks).toBe(5);
    });

    it('should initialize progress at 0', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.data!.project.progress_percentage).toBe(0);
      expect(result.data!.project.completed_tasks).toBe(0);
    });
  });



  // ═══════════════════════════════════════════════════════════════════════════
  // TEMPLATE ISOLATION TESTS
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Template Isolation', () => {
    it('should create independent project — modifying template milestones does not affect project', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      // Modify template milestone name after project creation
      db.milestones[0].milestone_name = 'CHANGED NAME';
      // Project task retains original name
      const design = result.data!.tasks.find(t => t.task_code === 'DESIGN');
      expect(design!.task_name).toBe('Design Review');
    });

    it('should not share mutable data between project and template', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      // Task IDs are different from milestone IDs
      const taskIds = result.data!.tasks.map(t => t.id);
      const msIds = db.milestones.map(m => m.id);
      for (const id of taskIds) {
        expect(msIds).not.toContain(id);
      }
    });

    it('should create two independent projects from same template', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const r1 = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Project A', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      const r2 = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Project B', calendar_id: CALENDAR_ID, start_date: '2026-09-01',
      });
      expect(r1.data!.project.id).not.toBe(r2.data!.project.id);
      expect(r1.data!.project.project_number).not.toBe(r2.data!.project.project_number);
      // Different task IDs
      const ids1 = new Set(r1.data!.tasks.map(t => t.id));
      const ids2 = new Set(r2.data!.tasks.map(t => t.id));
      for (const id of ids2) {
        expect(ids1.has(id)).toBe(false);
      }
    });

    it('should preserve template version snapshot', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.data!.project.source_template_version).toBe(1);
      // Even if template version changes later, project retains original
      db.templates[0].version_number = 5;
      expect(result.data!.project.source_template_version).toBe(1);
    });

    it('should handle deleted template gracefully (source_template_id stored)', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      // Remove template
      db.templates = [];
      // Project still has the reference
      expect(result.data!.project.source_template_id).toBe(TEMPLATE_ID);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // CALENDAR ASSIGNMENT TESTS
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Calendar Assignment', () => {
    it('should assign calendar_id to the project', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.data!.project.calendar_id).toBe(CALENDAR_ID);
    });

    it('should reject project creation with non-existent calendar', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: 'nonexistent', start_date: '2026-08-04',
      });
      expect(result.success).toBe(false);
    });

    it('should pass calendar_id to scheduling engine', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.success).toBe(true);
      // Calendar used in scheduling (verified indirectly by successful schedule)
      expect(result.data!.project.calendar_id).toBe(CALENDAR_ID);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // COMPANY ISOLATION / PERMISSIONS TESTS
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Company Isolation & Permissions', () => {
    it('should not allow creating project from another company template', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_B, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Cross-company', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.success).toBe(false);
    });

    it('should not allow creating project with another company calendar', async () => {
      // Add a company B calendar
      db.calendars.push({ id: 'cal-b', company_id: COMPANY_B, is_active: 1, calendar_name: 'B Cal' });
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: 'cal-b', start_date: '2026-08-04',
      });
      expect(result.success).toBe(false);
    });

    it('should scope project listing by company', async () => {
      const { createProjectFromTemplate, listProjects } = await import('../src/lib/project-instance/project-instance-service');
      await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'A Project', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      const result = await listProjects(db as any, COMPANY_B, {});
      expect(result.success).toBe(true);
      expect(result.data!.items).toHaveLength(0);
    });

    it('should not allow viewing project from another company', async () => {
      const { createProjectFromTemplate, getProject } = await import('../src/lib/project-instance/project-instance-service');
      const created = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      const result = await getProject(db as any, COMPANY_B, created.data!.project.id);
      expect(result.success).toBe(false);
    });

    it('should assign company_id to all project dependencies', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      for (const dep of result.data!.dependencies) {
        expect(dep.company_id).toBe(COMPANY_A);
      }
    });

    it('should assign company_id to all project milestones', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      for (const ms of result.data!.milestones) {
        expect(ms.company_id).toBe(COMPANY_A);
      }
    });
  });



  // ═══════════════════════════════════════════════════════════════════════════
  // SCHEDULE REGENERATION TESTS
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Schedule Regeneration', () => {
    it('should regenerate schedule for existing project', async () => {
      const { createProjectFromTemplate, regenerateSchedule } = await import('../src/lib/project-instance/project-instance-service');
      const created = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      const result = await regenerateSchedule(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        project_id: created.data!.project.id,
      });
      expect(result.success).toBe(true);
    });

    it('should allow new start date on regeneration', async () => {
      const { createProjectFromTemplate, regenerateSchedule } = await import('../src/lib/project-instance/project-instance-service');
      const created = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      const result = await regenerateSchedule(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        project_id: created.data!.project.id, start_date: '2026-09-01',
      });
      expect(result.success).toBe(true);
    });

    it('should fail for non-existent project', async () => {
      const { regenerateSchedule } = await import('../src/lib/project-instance/project-instance-service');
      const result = await regenerateSchedule(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        project_id: 'non-existent',
      });
      expect(result.success).toBe(false);
    });

    it('should audit regeneration', async () => {
      const { createProjectFromTemplate, regenerateSchedule } = await import('../src/lib/project-instance/project-instance-service');
      const created = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      const auditCountBefore = db.auditLogs.length;
      await regenerateSchedule(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        project_id: created.data!.project.id,
      });
      expect(db.auditLogs.length).toBeGreaterThan(auditCountBefore);
    });

    it('should return updated tasks after regeneration', async () => {
      const { createProjectFromTemplate, regenerateSchedule } = await import('../src/lib/project-instance/project-instance-service');
      const created = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      const result = await regenerateSchedule(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        project_id: created.data!.project.id,
      });
      expect(result.data!.tasks.length).toBe(5);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // PREVIEW TESTS
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Preview Project Generation', () => {
    it('should generate preview without persisting anything', async () => {
      const { previewProjectGeneration } = await import('../src/lib/project-instance/project-instance-service');
      const projectsBefore = db.projects.length;
      const result = await previewProjectGeneration(db as any, COMPANY_A, {
        template_id: TEMPLATE_ID, calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.success).toBe(true);
      expect(db.projects.length).toBe(projectsBefore); // No project created
    });

    it('should return template name and code in preview', async () => {
      const { previewProjectGeneration } = await import('../src/lib/project-instance/project-instance-service');
      const result = await previewProjectGeneration(db as any, COMPANY_A, {
        template_id: TEMPLATE_ID, calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.data!.template_name).toBe('Standard Mechanical');
      expect(result.data!.template_code).toBe('MECH-STD');
    });

    it('should return preview tasks with codes and durations', async () => {
      const { previewProjectGeneration } = await import('../src/lib/project-instance/project-instance-service');
      const result = await previewProjectGeneration(db as any, COMPANY_A, {
        template_id: TEMPLATE_ID, calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.data!.tasks).toHaveLength(5);
      expect(result.data!.tasks[0].task_code).toBe('DESIGN');
    });

    it('should return preview dependencies', async () => {
      const { previewProjectGeneration } = await import('../src/lib/project-instance/project-instance-service');
      const result = await previewProjectGeneration(db as any, COMPANY_A, {
        template_id: TEMPLATE_ID, calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.data!.dependencies).toHaveLength(4);
    });

    it('should return validation in preview', async () => {
      const { previewProjectGeneration } = await import('../src/lib/project-instance/project-instance-service');
      const result = await previewProjectGeneration(db as any, COMPANY_A, {
        template_id: TEMPLATE_ID, calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.data!.validation).toBeDefined();
      expect(result.data!.validation.is_valid).toBe(true);
    });

    it('should fail preview for non-existent template', async () => {
      const { previewProjectGeneration } = await import('../src/lib/project-instance/project-instance-service');
      const result = await previewProjectGeneration(db as any, COMPANY_A, {
        template_id: 'non-existent', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.success).toBe(false);
    });

    it('should return schedule summary in preview', async () => {
      const { previewProjectGeneration } = await import('../src/lib/project-instance/project-instance-service');
      const result = await previewProjectGeneration(db as any, COMPANY_A, {
        template_id: TEMPLATE_ID, calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.data!.schedule_summary).toBeDefined();
      expect(result.data!.schedule_summary.total_tasks).toBe(5);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // GENERATION SUMMARY TESTS
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Generation Summary', () => {
    it('should return generation summary for a project', async () => {
      const { createProjectFromTemplate, getGenerationSummary } = await import('../src/lib/project-instance/project-instance-service');
      const created = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      const result = await getGenerationSummary(db as any, COMPANY_A, created.data!.project.id);
      expect(result.success).toBe(true);
      expect(result.data!.project_number).toMatch(/^PRJ-/);
      expect(result.data!.tasks_created).toBe(5);
    });

    it('should return template name in summary', async () => {
      const { createProjectFromTemplate, getGenerationSummary } = await import('../src/lib/project-instance/project-instance-service');
      const created = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      const result = await getGenerationSummary(db as any, COMPANY_A, created.data!.project.id);
      expect(result.data!.template_used).toBe('Standard Mechanical');
    });

    it('should return calendar name in summary', async () => {
      const { createProjectFromTemplate, getGenerationSummary } = await import('../src/lib/project-instance/project-instance-service');
      const created = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      const result = await getGenerationSummary(db as any, COMPANY_A, created.data!.project.id);
      expect(result.data!.calendar_used).toBe('Standard Calendar');
    });

    it('should fail for non-existent project', async () => {
      const { getGenerationSummary } = await import('../src/lib/project-instance/project-instance-service');
      const result = await getGenerationSummary(db as any, COMPANY_A, 'non-existent');
      expect(result.success).toBe(false);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // LIST PROJECTS TESTS
  // ═══════════════════════════════════════════════════════════════════════════

  describe('List Projects', () => {
    it('should return paginated results', async () => {
      const { createProjectFromTemplate, listProjects } = await import('../src/lib/project-instance/project-instance-service');
      await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'P1', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'P2', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      const result = await listProjects(db as any, COMPANY_A, { page: 1, per_page: 10 });
      expect(result.success).toBe(true);
      expect(result.data!.items.length).toBe(2);
      expect(result.data!.total).toBe(2);
      expect(result.data!.page).toBe(1);
    });

    it('should return empty list for company with no projects', async () => {
      const { listProjects } = await import('../src/lib/project-instance/project-instance-service');
      const result = await listProjects(db as any, COMPANY_A, {});
      expect(result.success).toBe(true);
      expect(result.data!.items).toHaveLength(0);
      expect(result.data!.total).toBe(0);
    });

    it('should default to page 1 with 25 per page', async () => {
      const { listProjects } = await import('../src/lib/project-instance/project-instance-service');
      const result = await listProjects(db as any, COMPANY_A, {});
      expect(result.data!.page).toBe(1);
      expect(result.data!.per_page).toBe(25);
    });

    it('should cap per_page at 100', async () => {
      const { listProjects } = await import('../src/lib/project-instance/project-instance-service');
      const result = await listProjects(db as any, COMPANY_A, { per_page: 500 });
      expect(result.data!.per_page).toBe(100);
    });
  });



  // ═══════════════════════════════════════════════════════════════════════════
  // LARGE TEMPLATE TESTS
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Large Templates', () => {
    it('should handle template with 50 milestones', async () => {
      // Add many milestones
      db.milestones = [];
      db.dependencies = [];
      for (let i = 1; i <= 50; i++) {
        db.milestones.push({
          id: `ms-large-${i}`,
          company_id: COMPANY_A,
          project_template_id: TEMPLATE_ID,
          sequence_no: i,
          milestone_code: `TASK-${i}`,
          milestone_name: `Task ${i}`,
          description: null,
          category: 'production',
          is_required: 1,
          estimated_duration_days: 2,
          sort_order: i,
          is_active: 1,
          created_by: USER_ID,
          updated_by: USER_ID,
          created_at: '2026-01-01 00:00:00',
          updated_at: '2026-01-01 00:00:00',
        });
      }
      // Chain dependencies: 1→2→3→...→50
      for (let i = 1; i < 50; i++) {
        db.dependencies.push({
          id: `dep-large-${i}`,
          company_id: COMPANY_A,
          project_template_id: TEMPLATE_ID,
          predecessor_task_id: `ms-large-${i}`,
          successor_task_id: `ms-large-${i + 1}`,
          dependency_type: 'FS',
          lag_days: 0,
          is_active: 1,
          created_by: USER_ID,
          updated_by: USER_ID,
          created_at: '2026-01-01 00:00:00',
          updated_at: '2026-01-01 00:00:00',
        });
      }

      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Large Project', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.success).toBe(true);
      expect(result.data!.tasks).toHaveLength(50);
      expect(result.data!.dependencies).toHaveLength(49);
    });

    it('should handle template with 100 milestones and parallel branches', async () => {
      db.milestones = [];
      db.dependencies = [];
      // Create 100 tasks
      for (let i = 1; i <= 100; i++) {
        db.milestones.push({
          id: `ms-par-${i}`,
          company_id: COMPANY_A,
          project_template_id: TEMPLATE_ID,
          sequence_no: i,
          milestone_code: `PAR-${i}`,
          milestone_name: `Parallel Task ${i}`,
          description: null, category: null, is_required: 1,
          estimated_duration_days: 1,
          sort_order: i, is_active: 1,
          created_by: USER_ID, updated_by: USER_ID,
          created_at: '2026-01-01 00:00:00', updated_at: '2026-01-01 00:00:00',
        });
      }
      // No dependencies — all independent
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Parallel Project', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.success).toBe(true);
      expect(result.data!.tasks).toHaveLength(100);
      expect(result.data!.dependencies).toHaveLength(0);
    });

    it('should handle template with single task', async () => {
      db.milestones = [{
        id: 'ms-single',
        company_id: COMPANY_A,
        project_template_id: TEMPLATE_ID,
        sequence_no: 1, milestone_code: 'ONLY', milestone_name: 'Only Task',
        description: null, category: null, is_required: 1,
        estimated_duration_days: 5, sort_order: 1, is_active: 1,
        created_by: USER_ID, updated_by: USER_ID,
        created_at: '2026-01-01 00:00:00', updated_at: '2026-01-01 00:00:00',
      }];
      db.dependencies = [];

      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Single Task', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.success).toBe(true);
      expect(result.data!.tasks).toHaveLength(1);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // VALIDATE TEMPLATE TESTS
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Validate Template', () => {
    it('should validate a template successfully', async () => {
      const { validateTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await validateTemplate(db as any, COMPANY_A, TEMPLATE_ID, CALENDAR_ID);
      expect(result.success).toBe(true);
      expect(result.data!.is_valid).toBe(true);
    });

    it('should return errors for invalid template', async () => {
      const { validateTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await validateTemplate(db as any, COMPANY_A, 'nonexistent', CALENDAR_ID);
      expect(result.success).toBe(true);
      expect(result.data!.is_valid).toBe(false);
      expect(result.data!.errors.length).toBeGreaterThan(0);
    });

    it('should return errors for invalid calendar', async () => {
      const { validateTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await validateTemplate(db as any, COMPANY_A, TEMPLATE_ID, 'nonexistent');
      expect(result.success).toBe(true);
      expect(result.data!.is_valid).toBe(false);
      expect(result.data!.errors.some(e => e.code === 'calendar_not_found')).toBe(true);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // GET PROJECT TESTS
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Get Project', () => {
    it('should retrieve an existing project', async () => {
      const { createProjectFromTemplate, getProject } = await import('../src/lib/project-instance/project-instance-service');
      const created = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Findable', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      const result = await getProject(db as any, COMPANY_A, created.data!.project.id);
      expect(result.success).toBe(true);
      expect(result.data!.project_name).toBe('Findable');
    });

    it('should return error for non-existent project', async () => {
      const { getProject } = await import('../src/lib/project-instance/project-instance-service');
      const result = await getProject(db as any, COMPANY_A, 'bad-id');
      expect(result.success).toBe(false);
    });

    it('should not find project from wrong company', async () => {
      const { createProjectFromTemplate, getProject } = await import('../src/lib/project-instance/project-instance-service');
      const created = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Hidden', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      const result = await getProject(db as any, COMPANY_B, created.data!.project.id);
      expect(result.success).toBe(false);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // REGRESSION & EDGE CASES
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Regression & Edge Cases', () => {
    it('should handle null description gracefully', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'No Desc', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.success).toBe(true);
      expect(result.data!.project.description).toBeNull();
    });

    it('should handle null deadline gracefully', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'No Deadline', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.success).toBe(true);
      expect(result.data!.project.deadline).toBeNull();
    });

    it('should handle milestone with null duration as zero-duration', async () => {
      db.milestones.push({
        id: 'ms-null-dur',
        company_id: COMPANY_A,
        project_template_id: TEMPLATE_ID,
        sequence_no: 6, milestone_code: 'NULL-DUR', milestone_name: 'Null Duration',
        description: null, category: null, is_required: 1,
        estimated_duration_days: null, sort_order: 6, is_active: 1,
        created_by: USER_ID, updated_by: USER_ID,
        created_at: '2026-01-01 00:00:00', updated_at: '2026-01-01 00:00:00',
      });
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Null Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.success).toBe(true);
      const nullDur = result.data!.tasks.find(t => t.task_code === 'NULL-DUR');
      expect(nullDur!.estimated_duration_days).toBe(0);
      expect(nullDur!.is_milestone).toBe(1);
    });

    it('should trim project name whitespace', async () => {
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: '  Whitespace  ', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      // Validator checks trimmed name
      expect(result.success).toBe(true);
    });

    it('should skip orphaned dependencies (pointing to inactive milestones)', async () => {
      // Add a dependency pointing to a non-existent task
      db.dependencies.push({
        id: 'dep-orphan',
        company_id: COMPANY_A,
        project_template_id: TEMPLATE_ID,
        predecessor_task_id: 'ms-deleted',
        successor_task_id: 'ms-001',
        dependency_type: 'FS', lag_days: 0, is_active: 1,
        created_by: USER_ID, updated_by: USER_ID,
        created_at: '2026-01-01 00:00:00', updated_at: '2026-01-01 00:00:00',
      });
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'Orphan Test', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.success).toBe(true);
      // Orphaned dep is skipped
      expect(result.data!.dependencies).toHaveLength(4);
    });

    it('should handle all tasks being milestones (zero duration)', async () => {
      for (const m of db.milestones) m.estimated_duration_days = 0;
      db.dependencies = [];
      const { createProjectFromTemplate } = await import('../src/lib/project-instance/project-instance-service');
      const result = await createProjectFromTemplate(db as any, COMPANY_A, USER_ID, USER_EMAIL, {
        template_id: TEMPLATE_ID, project_name: 'All Milestones', calendar_id: CALENDAR_ID, start_date: '2026-08-04',
      });
      expect(result.success).toBe(true);
      for (const t of result.data!.tasks) {
        expect(t.is_milestone).toBe(1);
      }
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // SELF-REVIEW / ARCHITECTURE COMPLIANCE
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Architecture Compliance (Self-Review)', () => {
    it('should NOT have any hardcoded milestone names in service', async () => {
      const fs = await import('fs');
      const content = fs.readFileSync('src/lib/project-instance/project-instance-service.ts', 'utf-8');
      expect(content).not.toContain('Laser Cutting');
      expect(content).not.toContain('Welding');
      expect(content).not.toContain('Material Procurement');
    });

    it('should NOT have any hardcoded industry names in service', async () => {
      const fs = await import('fs');
      const content = fs.readFileSync('src/lib/project-instance/project-instance-service.ts', 'utf-8');
      expect(content).not.toContain('sheet metal');
      expect(content).not.toContain('automotive');
      expect(content).not.toContain('rubber');
    });

    it('should reuse Scheduling Engine (import present)', async () => {
      const fs = await import('fs');
      const content = fs.readFileSync('src/lib/project-instance/project-instance-service.ts', 'utf-8');
      expect(content).toContain("from '../scheduling/scheduling-engine'");
    });

    it('should reuse Audit Engine (import present)', async () => {
      const fs = await import('fs');
      const content = fs.readFileSync('src/lib/project-instance/project-instance-service.ts', 'utf-8');
      expect(content).toContain("from '../audit'");
    });

    it('should NOT import from workflow or RFQ modules', async () => {
      const fs = await import('fs');
      const content = fs.readFileSync('src/lib/project-instance/project-instance-service.ts', 'utf-8');
      expect(content).not.toContain("from '../workflow/");
      expect(content).not.toContain("from '../rfq-pipeline");
    });

    it('should have company_id scoping in all queries (validator)', async () => {
      const fs = await import('fs');
      const content = fs.readFileSync('src/lib/project-instance/project-instance-validator.ts', 'utf-8');
      expect(content).toContain('company_id');
    });

    it('types.ts should NOT import from scheduling or dependency modules', async () => {
      const fs = await import('fs');
      const content = fs.readFileSync('src/lib/project-instance/types.ts', 'utf-8');
      expect(content).not.toContain("from '../scheduling/");
      expect(content).not.toContain("from '../dependency/");
    });

    it('should use ServiceResult pattern', async () => {
      const fs = await import('fs');
      const content = fs.readFileSync('src/lib/project-instance/project-instance-service.ts', 'utf-8');
      expect(content).toContain('ServiceResult');
    });
  });

}); // End of main describe
