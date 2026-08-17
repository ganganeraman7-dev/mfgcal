/**
 * Test: Phase 11A — Milestone Readiness Requirements
 *
 * Unit tests for milestone readiness requirement CRUD, validation,
 * company isolation, duplicate detection, and filtering.
 *
 * Uses a D1 mock that handles the SQL patterns issued by the service.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import {
  createRequirement,
  updateRequirement,
  deleteRequirement,
  getRequirement,
  listRequirements,
  listMilestoneRequirements,
} from '../src/lib/project-instance/milestone-readiness-requirement-service';

// ─── D1 Mock Adapter ──────────────────────────────────────────────────────────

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
  public requirements: any[] = [];
  public projectTasks: any[] = [];
  public projects: any[] = [];
  public auditLogs: any[] = [];

  seed(projects: any[], tasks: any[], requirements?: any[]) {
    this.projects = [...projects];
    this.projectTasks = [...tasks];
    this.requirements = requirements ? [...requirements] : [];
  }

  prepare(sql: string) { return new Stmt(this, sql); }

  _query(sql: string, params: any[], mode: string): any {
    const s = sql.toLowerCase().replace(/\s+/g, ' ').trim();

    // ── INSERT into audit_logs ─────────────────────────────────────────
    if (s.includes('insert into audit_logs')) {
      this.auditLogs.push({
        id: params[0], user_id: params[1], user_email: params[2],
        action: params[3], entity_type: params[4], entity_id: params[5],
        old_value: params[6], new_value: params[7], ip_address: params[8],
      });
      return null;
    }

    // ── INSERT into milestone_readiness_requirements ───────────────────
    if (s.includes('insert into milestone_readiness_requirements')) {
      const row = {
        id: params[0],
        company_id: params[1],
        project_id: params[2],
        milestone_task_id: params[3],
        required_task_id: params[4],
        requirement_type: params[5],
        completion_criteria: params[6],
        sort_order: params[7],
        notes: params[8],
        is_active: 1,
        created_by: params[9],
        updated_by: params[10],
        created_at: params[11],
        updated_at: params[12],
      };
      this.requirements.push(row);
      return null;
    }

    // ── UPDATE: set is_active = 0 (delete/deactivate) ─────────────────
    if (s.includes('milestone_readiness_requirements') && s.includes('set is_active = 0')) {
      const updatedBy = params[0];
      const id = params[1];
      const companyId = params[2];
      const row = this.requirements.find(r => r.id === id && r.company_id === companyId);
      if (row) {
        row.is_active = 0;
        row.updated_by = updatedBy;
        row.updated_at = '2026-08-12T15:00:00';
      }
      return null;
    }

    // ── UPDATE: generic SET for updateRequirement ─────────────────────
    if (s.includes('update milestone_readiness_requirements set') && !s.includes('is_active = 0,')) {
      const id = params[params.length - 2];
      const companyId = params[params.length - 1];
      const row = this.requirements.find(r => r.id === id && r.company_id === companyId);
      if (row) {
        // Parse the SET clause to determine fields being updated
        const setClause = sql.substring(sql.toLowerCase().indexOf('set ') + 4, sql.toLowerCase().indexOf(' where'));
        const assignments = setClause.split(',').map(a => a.trim());
        let pIdx = 0;
        for (const a of assignments) {
          if (a.includes("datetime('now')")) continue;
          const field = a.split('=')[0].trim();
          if (['requirement_type', 'completion_criteria', 'sort_order', 'notes', 'is_active', 'updated_by'].includes(field)) {
            row[field] = params[pIdx];
          }
          pIdx++;
        }
        row.updated_at = '2026-08-12T15:00:00';
      }
      return null;
    }

    // ── SELECT: project_tasks by id + company_id ──────────────────────
    if (s.includes('from project_tasks') && s.includes('where id = ?') && s.includes('company_id = ?')) {
      const id = params[0];
      const companyId = params[1];
      const row = this.projectTasks.find(r => r.id === id && r.company_id === companyId);
      return mode === 'first' ? (row || null) : (row ? [row] : []);
    }

    // ── SELECT: duplicate check (project_id + milestone_task_id + required_task_id + company_id) ──
    if (s.includes('from milestone_readiness_requirements') && s.includes('project_id = ?') && s.includes('milestone_task_id = ?') && s.includes('required_task_id = ?') && s.includes('company_id = ?')) {
      const projectId = params[0];
      const milestoneTaskId = params[1];
      const requiredTaskId = params[2];
      const companyId = params[3];
      const row = this.requirements.find(r =>
        r.project_id === projectId &&
        r.milestone_task_id === milestoneTaskId &&
        r.required_task_id === requiredTaskId &&
        r.company_id === companyId
      );
      return mode === 'first' ? (row || null) : (row ? [row] : []);
    }

    // ── SELECT: requirement by id only (after INSERT) ─────────────────
    if (s.includes('from milestone_readiness_requirements') && s.includes('where id = ?') && !s.includes('company_id')) {
      const id = params[0];
      const row = this.requirements.find(r => r.id === id);
      return mode === 'first' ? (row || null) : (row ? [row] : []);
    }

    // ── SELECT: requirement by id + company_id ────────────────────────
    if (s.includes('from milestone_readiness_requirements') && s.includes('where id = ?') && s.includes('company_id = ?')) {
      const id = params[0];
      const companyId = params[1];
      const row = this.requirements.find(r => r.id === id && r.company_id === companyId);
      return mode === 'first' ? (row || null) : (row ? [row] : []);
    }

    // ── SELECT: COUNT for list ────────────────────────────────────────
    if (s.includes('count(*)') && s.includes('milestone_readiness_requirements')) {
      const filtered = this._filterRequirements(s, params);
      return mode === 'first' ? { cnt: filtered.length } : [{ cnt: filtered.length }];
    }

    // ── SELECT: list with ORDER BY ────────────────────────────────────
    if (s.includes('from milestone_readiness_requirements') && s.includes('order by')) {
      let filtered = this._filterRequirements(s, params);
      // Handle hardcoded is_active = 1 (listMilestoneRequirements uses it without param)
      if (s.includes('is_active = 1') && !s.includes('is_active = ?')) {
        filtered = filtered.filter(r => r.is_active === 1);
      }
      if (s.includes('limit')) {
        // Last two params are LIMIT and OFFSET
        const limit = params[params.length - 2];
        const offset = params[params.length - 1];
        const sliced = filtered.slice(offset, offset + limit);
        return mode === 'first' ? (sliced[0] || null) : sliced;
      }
      return mode === 'first' ? (filtered[0] || null) : filtered;
    }

    // Fallback
    return mode === 'first' ? null : [];
  }

  /** Filter requirement rows based on WHERE clause params */
  _filterRequirements(sql: string, params: any[]): any[] {
    const s = sql.toLowerCase().replace(/\s+/g, ' ').trim();
    let filtered = [...this.requirements];

    // company_id is always the first param
    const companyId = params[0];
    filtered = filtered.filter(r => r.company_id === companyId);

    // project_id is always second param
    const projectId = params[1];
    filtered = filtered.filter(r => r.project_id === projectId);

    // milestone_task_id is always third param
    const milestoneTaskId = params[2];
    filtered = filtered.filter(r => r.milestone_task_id === milestoneTaskId);

    let pIdx = 3;

    // is_active filter
    if (s.includes('is_active = ?')) {
      const isActive = params[pIdx];
      filtered = filtered.filter(r => r.is_active === isActive);
      pIdx++;
    }

    // requirement_type filter
    if (s.includes('requirement_type = ?')) {
      const reqType = params[pIdx];
      filtered = filtered.filter(r => r.requirement_type === reqType);
      pIdx++;
    }

    return filtered;
  }
}

// ─── Test Data ────────────────────────────────────────────────────────────────

const COMPANY_A = 'company-a';
const COMPANY_B = 'company-b';
const PROJECT_A = 'project-a';
const PROJECT_B = 'project-b';
const USER_ID = 'user-1';
const USER_EMAIL = 'admin@example.com';
const IP = '127.0.0.1';

const TASK_ACTIVITY_1 = {
  id: 'task-activity-1',
  company_id: COMPANY_A,
  project_id: PROJECT_A,
  is_milestone: 0,
  task_name: 'Cut Sheet Metal',
  status: 'not_started',
};

const TASK_ACTIVITY_2 = {
  id: 'task-activity-2',
  company_id: COMPANY_A,
  project_id: PROJECT_A,
  is_milestone: 0,
  task_name: 'Bend Sheet Metal',
  status: 'not_started',
};

const TASK_ACTIVITY_3 = {
  id: 'task-activity-3',
  company_id: COMPANY_A,
  project_id: PROJECT_A,
  is_milestone: 0,
  task_name: 'Weld Sheet Metal',
  status: 'not_started',
};

const TASK_MILESTONE_1 = {
  id: 'task-milestone-1',
  company_id: COMPANY_A,
  project_id: PROJECT_A,
  is_milestone: 1,
  task_name: 'Fabrication Complete Milestone',
  status: 'not_started',
};

const TASK_NOT_MILESTONE = {
  id: 'task-not-milestone',
  company_id: COMPANY_A,
  project_id: PROJECT_A,
  is_milestone: 0,
  task_name: 'Regular Activity',
  status: 'not_started',
};

const TASK_PROJECT_B = {
  id: 'task-project-b',
  company_id: COMPANY_A,
  project_id: PROJECT_B,
  is_milestone: 0,
  task_name: 'Task in Project B',
  status: 'not_started',
};

const TASK_COMPANY_B = {
  id: 'task-company-b',
  company_id: COMPANY_B,
  project_id: 'project-c',
  is_milestone: 1,
  task_name: 'Milestone in Company B',
  status: 'not_started',
};

const ALL_TASKS = [
  TASK_ACTIVITY_1, TASK_ACTIVITY_2, TASK_ACTIVITY_3,
  TASK_MILESTONE_1, TASK_NOT_MILESTONE, TASK_PROJECT_B, TASK_COMPANY_B,
];

const ALL_PROJECTS = [
  { id: PROJECT_A, company_id: COMPANY_A, project_name: 'Project A' },
  { id: PROJECT_B, company_id: COMPANY_A, project_name: 'Project B' },
];

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('Phase 11A — Milestone Readiness Requirements', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    db.seed(ALL_PROJECTS, ALL_TASKS);
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // CREATE — Happy Path
  // ═══════════════════════════════════════════════════════════════════════════

  describe('createRequirement — happy path', () => {
    it('creates a requirement with default values', async () => {
      const result = await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id,
        required_task_id: TASK_ACTIVITY_1.id,
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.milestone_task_id).toBe(TASK_MILESTONE_1.id);
      expect(result.data!.required_task_id).toBe(TASK_ACTIVITY_1.id);
      expect(result.data!.requirement_type).toBe('required');
      expect(result.data!.completion_criteria).toBe('completed');
      expect(result.data!.is_active).toBe(1);
      expect(result.data!.sort_order).toBe(0);
    });

    it('creates a requirement with custom values', async () => {
      const result = await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id,
        required_task_id: TASK_ACTIVITY_1.id,
        requirement_type: 'optional',
        completion_criteria: 'approved',
        sort_order: 5,
        notes: 'Must be approved by QA',
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(true);
      expect(result.data!.requirement_type).toBe('optional');
      expect(result.data!.completion_criteria).toBe('approved');
      expect(result.data!.sort_order).toBe(5);
      expect(result.data!.notes).toBe('Must be approved by QA');
    });

    it('creates an audit log entry', async () => {
      await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id,
        required_task_id: TASK_ACTIVITY_1.id,
      }, USER_ID, USER_EMAIL, IP);

      expect(db.auditLogs.length).toBe(1);
      expect(db.auditLogs[0].action).toBe('milestone_readiness_requirement.created');
      expect(db.auditLogs[0].user_id).toBe(USER_ID);
      expect(db.auditLogs[0].user_email).toBe(USER_EMAIL);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // CREATE — Duplicate Rejection
  // ═══════════════════════════════════════════════════════════════════════════

  describe('createRequirement — duplicate rejection', () => {
    it('rejects duplicate requirement mapping', async () => {
      // Create first
      await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id,
        required_task_id: TASK_ACTIVITY_1.id,
      }, USER_ID, USER_EMAIL, IP);

      // Try to create same mapping again
      const result = await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id,
        required_task_id: TASK_ACTIVITY_1.id,
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(false);
      expect(result.error).toContain('already exists');
      expect(result.errors![0].code).toBe('duplicate');
    });

    it('allows different required_task for same milestone', async () => {
      await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id,
        required_task_id: TASK_ACTIVITY_1.id,
      }, USER_ID, USER_EMAIL, IP);

      const result = await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id,
        required_task_id: TASK_ACTIVITY_2.id,
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(true);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // CREATE — Milestone Ownership Validation
  // ═══════════════════════════════════════════════════════════════════════════

  describe('createRequirement — milestone ownership validation', () => {
    it('rejects when milestone_task_id has is_milestone=0', async () => {
      const result = await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_NOT_MILESTONE.id, // is_milestone=0
        required_task_id: TASK_ACTIVITY_1.id,
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(false);
      expect(result.error).toContain('not a milestone');
      expect(result.errors![0].code).toBe('not_milestone');
    });

    it('rejects when milestone_task_id does not exist', async () => {
      const result = await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: 'nonexistent-id',
        required_task_id: TASK_ACTIVITY_1.id,
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(false);
      expect(result.error).toContain('Milestone task not found');
      expect(result.errors![0].code).toBe('not_found');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // CREATE — Project Ownership Validation
  // ═══════════════════════════════════════════════════════════════════════════

  describe('createRequirement — project ownership validation', () => {
    it('rejects when milestone_task_id belongs to different project', async () => {
      const result = await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_B, // wrong project
        milestone_task_id: TASK_MILESTONE_1.id, // belongs to PROJECT_A
        required_task_id: TASK_PROJECT_B.id,
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(false);
      expect(result.error).toContain('does not belong to the specified project');
      expect(result.errors![0].code).toBe('wrong_project');
    });

    it('rejects when required_task_id belongs to different project', async () => {
      const result = await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id,
        required_task_id: TASK_PROJECT_B.id, // belongs to PROJECT_B
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(false);
      expect(result.error).toContain('does not belong to the specified project');
      expect(result.errors![0].code).toBe('wrong_project');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // CREATE — Cross-Project Reference Rejection
  // ═══════════════════════════════════════════════════════════════════════════

  describe('createRequirement — cross-project reference rejection', () => {
    it('rejects milestone from project A with task from project B', async () => {
      const result = await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id, // project A
        required_task_id: TASK_PROJECT_B.id, // project B
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(false);
      expect(result.errors![0].field).toBe('required_task_id');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // CREATE — Company Isolation
  // ═══════════════════════════════════════════════════════════════════════════

  describe('createRequirement — company isolation', () => {
    it('rejects task from different company', async () => {
      const result = await createRequirement(db as any, COMPANY_B, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id, // company A
        required_task_id: TASK_ACTIVITY_1.id,
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // CREATE — Self-Reference Rejection
  // ═══════════════════════════════════════════════════════════════════════════

  describe('createRequirement — self-reference rejection', () => {
    it('rejects when milestone_task_id equals required_task_id', async () => {
      const result = await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id,
        required_task_id: TASK_MILESTONE_1.id, // same as milestone
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(false);
      expect(result.errors![0].code).toBe('self_reference');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // CREATE — Invalid Required Task
  // ═══════════════════════════════════════════════════════════════════════════

  describe('createRequirement — invalid execution item rejected', () => {
    it('rejects nonexistent required_task_id', async () => {
      const result = await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id,
        required_task_id: 'nonexistent-task-id',
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(false);
      expect(result.error).toContain('Required task not found');
      expect(result.errors![0].code).toBe('not_found');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // CREATE — Required vs Optional Persistence
  // ═══════════════════════════════════════════════════════════════════════════

  describe('createRequirement — required vs optional persistence', () => {
    it('persists requirement_type as "required" by default', async () => {
      const result = await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id,
        required_task_id: TASK_ACTIVITY_1.id,
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(true);
      expect(result.data!.requirement_type).toBe('required');
    });

    it('persists requirement_type as "optional" when specified', async () => {
      const result = await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id,
        required_task_id: TASK_ACTIVITY_1.id,
        requirement_type: 'optional',
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(true);
      expect(result.data!.requirement_type).toBe('optional');
    });

    it('persists completion_criteria as "evidence_submitted" when specified', async () => {
      const result = await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id,
        required_task_id: TASK_ACTIVITY_1.id,
        completion_criteria: 'evidence_submitted',
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(true);
      expect(result.data!.completion_criteria).toBe('evidence_submitted');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // UPDATE
  // ═══════════════════════════════════════════════════════════════════════════

  describe('updateRequirement', () => {
    it('updates requirement_type', async () => {
      // Create first
      const created = await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id,
        required_task_id: TASK_ACTIVITY_1.id,
        requirement_type: 'required',
      }, USER_ID, USER_EMAIL, IP);

      const result = await updateRequirement(db as any, COMPANY_A, created.data!.id, {
        requirement_type: 'optional',
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(true);
      expect(result.data!.requirement_type).toBe('optional');
    });

    it('updates completion_criteria', async () => {
      const created = await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id,
        required_task_id: TASK_ACTIVITY_1.id,
      }, USER_ID, USER_EMAIL, IP);

      const result = await updateRequirement(db as any, COMPANY_A, created.data!.id, {
        completion_criteria: 'approved',
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(true);
      expect(result.data!.completion_criteria).toBe('approved');
    });

    it('returns error for nonexistent requirement', async () => {
      const result = await updateRequirement(db as any, COMPANY_A, 'nonexistent-id', {
        requirement_type: 'optional',
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('creates audit log on update', async () => {
      const created = await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id,
        required_task_id: TASK_ACTIVITY_1.id,
      }, USER_ID, USER_EMAIL, IP);

      db.auditLogs = []; // Clear create audit

      await updateRequirement(db as any, COMPANY_A, created.data!.id, {
        requirement_type: 'optional',
      }, USER_ID, USER_EMAIL, IP);

      expect(db.auditLogs.length).toBe(1);
      expect(db.auditLogs[0].action).toBe('milestone_readiness_requirement.updated');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // DELETE / DEACTIVATE
  // ═══════════════════════════════════════════════════════════════════════════

  describe('deleteRequirement', () => {
    it('soft-deletes by setting is_active = 0', async () => {
      const created = await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id,
        required_task_id: TASK_ACTIVITY_1.id,
      }, USER_ID, USER_EMAIL, IP);

      const result = await deleteRequirement(db as any, COMPANY_A, created.data!.id, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(true);

      // Verify the row is deactivated
      const row = db.requirements.find(r => r.id === created.data!.id);
      expect(row!.is_active).toBe(0);
    });

    it('returns error for nonexistent requirement', async () => {
      const result = await deleteRequirement(db as any, COMPANY_A, 'nonexistent-id', USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('creates audit log with deleted action', async () => {
      const created = await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id,
        required_task_id: TASK_ACTIVITY_1.id,
      }, USER_ID, USER_EMAIL, IP);

      db.auditLogs = [];

      await deleteRequirement(db as any, COMPANY_A, created.data!.id, USER_ID, USER_EMAIL, IP);

      expect(db.auditLogs.length).toBe(1);
      expect(db.auditLogs[0].action).toBe('milestone_readiness_requirement.deleted');
    });

    it('respects company isolation on delete', async () => {
      const created = await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id,
        required_task_id: TASK_ACTIVITY_1.id,
      }, USER_ID, USER_EMAIL, IP);

      // Try to delete with company B
      const result = await deleteRequirement(db as any, COMPANY_B, created.data!.id, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // GET
  // ═══════════════════════════════════════════════════════════════════════════

  describe('getRequirement', () => {
    it('returns requirement by id and company', async () => {
      const created = await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id,
        required_task_id: TASK_ACTIVITY_1.id,
      }, USER_ID, USER_EMAIL, IP);

      const result = await getRequirement(db as any, COMPANY_A, created.data!.id);

      expect(result).not.toBeNull();
      expect(result!.id).toBe(created.data!.id);
    });

    it('returns null for wrong company', async () => {
      const created = await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id,
        required_task_id: TASK_ACTIVITY_1.id,
      }, USER_ID, USER_EMAIL, IP);

      const result = await getRequirement(db as any, COMPANY_B, created.data!.id);

      expect(result).toBeNull();
    });

    it('returns null for nonexistent id', async () => {
      const result = await getRequirement(db as any, COMPANY_A, 'nonexistent-id');
      expect(result).toBeNull();
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // LIST
  // ═══════════════════════════════════════════════════════════════════════════

  describe('listRequirements', () => {
    it('lists requirements for a milestone', async () => {
      // Create two requirements
      await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id,
        required_task_id: TASK_ACTIVITY_1.id,
      }, USER_ID, USER_EMAIL, IP);

      await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id,
        required_task_id: TASK_ACTIVITY_2.id,
      }, USER_ID, USER_EMAIL, IP);

      const result = await listRequirements(db as any, COMPANY_A, PROJECT_A, TASK_MILESTONE_1.id);

      expect(result.items.length).toBe(2);
      expect(result.total).toBe(2);
      expect(result.page).toBe(1);
      expect(result.total_pages).toBe(1);
    });

    it('filters by is_active', async () => {
      // Create and then deactivate one
      const created = await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id,
        required_task_id: TASK_ACTIVITY_1.id,
      }, USER_ID, USER_EMAIL, IP);

      await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id,
        required_task_id: TASK_ACTIVITY_2.id,
      }, USER_ID, USER_EMAIL, IP);

      await deleteRequirement(db as any, COMPANY_A, created.data!.id, USER_ID, USER_EMAIL, IP);

      // List only active
      const activeResult = await listRequirements(db as any, COMPANY_A, PROJECT_A, TASK_MILESTONE_1.id, { is_active: true });
      expect(activeResult.items.length).toBe(1);

      // List only inactive
      const inactiveResult = await listRequirements(db as any, COMPANY_A, PROJECT_A, TASK_MILESTONE_1.id, { is_active: false });
      expect(inactiveResult.items.length).toBe(1);
    });

    it('filters by requirement_type', async () => {
      await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id,
        required_task_id: TASK_ACTIVITY_1.id,
        requirement_type: 'required',
      }, USER_ID, USER_EMAIL, IP);

      await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id,
        required_task_id: TASK_ACTIVITY_2.id,
        requirement_type: 'optional',
      }, USER_ID, USER_EMAIL, IP);

      const requiredResult = await listRequirements(db as any, COMPANY_A, PROJECT_A, TASK_MILESTONE_1.id, { requirement_type: 'required' });
      expect(requiredResult.items.length).toBe(1);
      expect(requiredResult.items[0].requirement_type).toBe('required');

      const optionalResult = await listRequirements(db as any, COMPANY_A, PROJECT_A, TASK_MILESTONE_1.id, { requirement_type: 'optional' });
      expect(optionalResult.items.length).toBe(1);
      expect(optionalResult.items[0].requirement_type).toBe('optional');
    });

    it('returns empty for different company', async () => {
      await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id,
        required_task_id: TASK_ACTIVITY_1.id,
      }, USER_ID, USER_EMAIL, IP);

      const result = await listRequirements(db as any, COMPANY_B, PROJECT_A, TASK_MILESTONE_1.id);
      expect(result.items.length).toBe(0);
      expect(result.total).toBe(0);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // LIST MILESTONE REQUIREMENTS (no pagination)
  // ═══════════════════════════════════════════════════════════════════════════

  describe('listMilestoneRequirements', () => {
    it('returns all active requirements without pagination', async () => {
      await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id,
        required_task_id: TASK_ACTIVITY_1.id,
      }, USER_ID, USER_EMAIL, IP);

      await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id,
        required_task_id: TASK_ACTIVITY_2.id,
      }, USER_ID, USER_EMAIL, IP);

      await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id,
        required_task_id: TASK_ACTIVITY_3.id,
      }, USER_ID, USER_EMAIL, IP);

      const result = await listMilestoneRequirements(db as any, COMPANY_A, PROJECT_A, TASK_MILESTONE_1.id);

      expect(Array.isArray(result)).toBe(true);
      expect(result.length).toBe(3);
    });

    it('excludes deactivated requirements', async () => {
      const created = await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id,
        required_task_id: TASK_ACTIVITY_1.id,
      }, USER_ID, USER_EMAIL, IP);

      await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id,
        required_task_id: TASK_ACTIVITY_2.id,
      }, USER_ID, USER_EMAIL, IP);

      // Deactivate one
      await deleteRequirement(db as any, COMPANY_A, created.data!.id, USER_ID, USER_EMAIL, IP);

      const result = await listMilestoneRequirements(db as any, COMPANY_A, PROJECT_A, TASK_MILESTONE_1.id);

      expect(result.length).toBe(1);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // INPUT VALIDATION
  // ═══════════════════════════════════════════════════════════════════════════

  describe('createRequirement — input validation', () => {
    it('rejects missing project_id', async () => {
      const result = await createRequirement(db as any, COMPANY_A, {
        project_id: '',
        milestone_task_id: TASK_MILESTONE_1.id,
        required_task_id: TASK_ACTIVITY_1.id,
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(false);
      expect(result.errors![0].field).toBe('project_id');
    });

    it('rejects missing milestone_task_id', async () => {
      const result = await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: '',
        required_task_id: TASK_ACTIVITY_1.id,
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(false);
      expect(result.errors![0].field).toBe('milestone_task_id');
    });

    it('rejects missing required_task_id', async () => {
      const result = await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id,
        required_task_id: '',
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(false);
      expect(result.errors![0].field).toBe('required_task_id');
    });

    it('rejects invalid requirement_type', async () => {
      const result = await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id,
        required_task_id: TASK_ACTIVITY_1.id,
        requirement_type: 'invalid' as any,
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(false);
      expect(result.errors![0].field).toBe('requirement_type');
    });

    it('rejects invalid completion_criteria', async () => {
      const result = await createRequirement(db as any, COMPANY_A, {
        project_id: PROJECT_A,
        milestone_task_id: TASK_MILESTONE_1.id,
        required_task_id: TASK_ACTIVITY_1.id,
        completion_criteria: 'invalid' as any,
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(false);
      expect(result.errors![0].field).toBe('completion_criteria');
    });
  });
});
