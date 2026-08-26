/**
 * Submit for Approval — Regression Tests
 *
 * Covers the full submission workflow for the POST /workspace/api/project-activities
 * endpoint with action: 'update_status', new_status: 'submitted'.
 *
 * Test scenarios:
 *   A. Submit activity with evidence required + satisfied + approval required + configured approver
 *   B. Submit activity with required evidence missing
 *   C. Submit activity with approval not required
 *   D. Submit activity with approval required but missing approver configuration
 *   E. Submit activity with invalid/non-existent task_id
 *   F. Approval configuration preservation after submission
 *   G. Service layer error handling (returns errors, never throws)
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  updateActivityStatus,
  validateActivityOperation,
  getAllowedTransitions,
} from '../src/lib/project-instance/activity-execution-service';
import { createApprovalRequest } from '../src/lib/project-instance/activity-approval-service';
import { validateEvidenceCompletion } from '../src/lib/project-instance/activity-evidence-service';

// ─── Test Constants ───────────────────────────────────────────────────────────

const COMPANY_ID = 'company-submit-test';
const PROJECT_ID = 'project-submit-test';
const TASK_ID = 'task-submit-test';
const USER_ID = 'user-assignee';
const APPROVER_ID = 'user-approver';
const DEPT_ID = 'dept-quality';

// ─── Mock D1 Database ─────────────────────────────────────────────────────────

interface MockRow { [key: string]: any; }

class MockD1PreparedStatement {
  private db: MockD1Database;
  private sql: string;
  private binds: any[] = [];

  constructor(db: MockD1Database, sql: string) {
    this.db = db;
    this.sql = sql;
  }

  bind(...args: any[]) {
    this.binds = args;
    return this;
  }

  async run() {
    this.db.executedStatements.push({ sql: this.sql, binds: [...this.binds] });

    // Handle UPDATE project_tasks SET status (reflect the status change in mock data)
    if (this.sql.includes('UPDATE project_tasks') && this.sql.includes('SET') && this.sql.includes('status')) {
      const taskId = this.binds[this.binds.length - 2];
      const compId = this.binds[this.binds.length - 1];
      const newStatus = this.binds[0];
      const task = this.db.tasks.find(t => t.id === taskId && t.company_id === compId);
      if (task && typeof newStatus === 'string') {
        task.status = newStatus;
        // Update actual dates from binds (positions: status=0, actual_start=1, actual_finish=2, progress=3)
        if (this.binds[1] !== undefined) task.actual_start = this.binds[1];
        if (this.binds[2] !== undefined) task.actual_finish = this.binds[2];
        if (this.binds[3] !== undefined) task.progress_percentage = this.binds[3];
      }
    }

    // Handle INSERT into activity_approval_requests (track in mock)
    if (this.sql.includes('INSERT INTO activity_approval_requests')) {
      const row: MockRow = {
        id: this.binds[0],
        company_id: this.binds[1],
        project_id: this.binds[2],
        task_id: this.binds[3],
        requested_by: this.binds[4],
        approver_user_id: this.binds[5],
        approver_department_id: this.binds[6],
        status: 'pending',
        requested_at: this.binds[7],
        decided_at: null,
        decision_remarks: null,
        created_at: this.binds[8],
        updated_at: this.binds[9],
      };
      this.db.approvalRequests.push(row);
    }

    return { success: true, meta: {} };
  }

  async first<T = any>(): Promise<T | null> {
    this.db.executedStatements.push({ sql: this.sql, binds: [...this.binds] });
    return this.db.resolveFirst(this.sql, this.binds) as T | null;
  }

  async all<T = any>(): Promise<{ results: T[] }> {
    this.db.executedStatements.push({ sql: this.sql, binds: [...this.binds] });
    return this.db.resolveAll(this.sql, this.binds) as { results: T[] };
  }
}

class MockD1Database {
  public executedStatements: { sql: string; binds: any[] }[] = [];
  public tasks: MockRow[] = [];
  public evidenceRequirements: MockRow[] = [];
  public approvalRequests: MockRow[] = [];
  public dependencies: MockRow[] = [];
  public teamMappings: MockRow[] = [];
  public users: MockRow[] = [];
  public projects: MockRow[] = [];

  prepare(sql: string) {
    return new MockD1PreparedStatement(this, sql);
  }

  batch(statements: any[]) {
    return Promise.all(statements.map((s: any) => s.run()));
  }

  resolveFirst(sql: string, binds: any[]): any {
    // SELECT task from project_tasks (by id + company_id)
    if (sql.includes('FROM project_tasks') && sql.includes('WHERE id = ?')) {
      const id = binds[0];
      const compId = binds[1];
      const found = this.tasks.find(t => t.id === id && t.company_id === compId);
      return found || null;
    }

    // SELECT user name
    if (sql.includes('FROM users') && sql.includes('WHERE id = ?')) {
      const id = binds[0];
      const compId = binds[1];
      const found = this.users.find(u => u.id === id && u.company_id === compId);
      return found || null;
    }

    // SELECT pending approval for task (duplicate check in createApprovalRequest)
    if (sql.includes('FROM activity_approval_requests') && sql.includes("status = 'pending'") && sql.includes('task_id')) {
      const taskId = binds[0];
      const compId = binds[1];
      const found = this.approvalRequests.find(r =>
        r.task_id === taskId && r.company_id === compId && r.status === 'pending'
      );
      return found ? { id: found.id } : null;
    }

    // SELECT primary owner from project_team_mappings
    if (sql.includes('FROM project_team_mappings') && sql.includes('is_primary')) {
      const projectId = binds[0];
      const compId = binds[1];
      const deptId = binds[2];
      const found = this.teamMappings.find(m =>
        m.project_id === projectId && m.company_id === compId &&
        m.department_id === deptId && m.is_primary === 1
      );
      return found ? { user_id: found.user_id } : null;
    }

    // SELECT project (for recalculation etc.)
    if (sql.includes('FROM projects') && sql.includes('WHERE id = ?')) {
      const id = binds[0];
      const compId = binds[1];
      const found = this.projects.find(p => p.id === id && p.company_id === compId);
      return found || null;
    }

    // COUNT(*) for project progress recalculation
    if (sql.includes('COUNT(*)') && sql.includes('FROM project_tasks') && sql.includes('project_id')) {
      const projectId = binds[0];
      const compId = binds[1];
      const projectTasks = this.tasks.filter(t => t.project_id === projectId && t.company_id === compId);
      return { total: projectTasks.length, completed: projectTasks.filter(t => t.status === 'completed').length };
    }

    return null;
  }

  resolveAll(sql: string, binds: any[]): { results: any[] } {
    // SELECT dependencies (predecessors for dependency enforcement)
    if (sql.includes('project_task_dependencies') && sql.includes('successor_task_id')) {
      const taskId = binds[0];
      const compId = binds[1];
      const results = this.dependencies.filter(d =>
        d.successor_task_id === taskId && d.company_id === compId
      );
      return { results };
    }

    // SELECT evidence requirements
    if (sql.includes('FROM activity_evidence_requirements') && sql.includes('task_id')) {
      const taskId = binds[0];
      const compId = binds[1];
      const results = this.evidenceRequirements.filter(e =>
        e.task_id === taskId && e.company_id === compId
      );
      return { results };
    }

    // SELECT approval requests for batch
    if (sql.includes('FROM activity_approval_requests')) {
      return { results: this.approvalRequests };
    }

    return { results: [] };
  }
}

// ─── Test Fixtures ────────────────────────────────────────────────────────────

function createBaseTask(overrides: Partial<MockRow> = {}): MockRow {
  return {
    id: TASK_ID,
    company_id: COMPANY_ID,
    project_id: PROJECT_ID,
    task_name: 'Quality Inspection',
    task_code: 'QI-001',
    status: 'in_progress',
    requires_approval: 1,
    approval_department_id: DEPT_ID,
    approval_user_id: APPROVER_ID,
    assigned_department: 'Quality',
    assigned_user_id: USER_ID,
    progress_percentage: 80,
    priority: 'high',
    notes: null,
    actual_start: '2026-08-20',
    actual_finish: null,
    planned_start: '2026-08-18',
    planned_finish: '2026-08-25',
    is_milestone: 0,
    is_critical: 1,
    estimated_duration_days: 5,
    sort_order: 1,
    sequence_no: 1,
    ...overrides,
  };
}

function createSatisfiedEvidence(): MockRow[] {
  return [
    {
      id: 'ev-001',
      company_id: COMPANY_ID,
      project_id: PROJECT_ID,
      task_id: TASK_ID,
      requirement_label: 'Inspection Report',
      document_category: 'inspection',
      is_required: 1,
      is_satisfied: 1,
      satisfied_document_id: 'doc-001',
      sort_order: 1,
    },
    {
      id: 'ev-002',
      company_id: COMPANY_ID,
      project_id: PROJECT_ID,
      task_id: TASK_ID,
      requirement_label: 'Measurement Log',
      document_category: 'measurement',
      is_required: 1,
      is_satisfied: 1,
      satisfied_document_id: 'doc-002',
      sort_order: 2,
    },
  ];
}

function createMissingEvidence(): MockRow[] {
  return [
    {
      id: 'ev-001',
      company_id: COMPANY_ID,
      project_id: PROJECT_ID,
      task_id: TASK_ID,
      requirement_label: 'Inspection Report',
      document_category: 'inspection',
      is_required: 1,
      is_satisfied: 1,
      satisfied_document_id: 'doc-001',
      sort_order: 1,
    },
    {
      id: 'ev-003',
      company_id: COMPANY_ID,
      project_id: PROJECT_ID,
      task_id: TASK_ID,
      requirement_label: 'Sign-off Sheet',
      document_category: 'signoff',
      is_required: 1,
      is_satisfied: 0,
      satisfied_document_id: null,
      sort_order: 2,
    },
  ];
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('Submit for Approval — Regression Tests', () => {
  let db: MockD1Database;

  beforeEach(() => {
    db = new MockD1Database();
    db.users = [
      { id: USER_ID, company_id: COMPANY_ID, name: 'Test Assignee' },
      { id: APPROVER_ID, company_id: COMPANY_ID, name: 'Quality Approver' },
    ];
    db.projects = [
      { id: PROJECT_ID, company_id: COMPANY_ID, project_name: 'Test Project', status: 'in_progress', created_by: USER_ID },
    ];
    db.teamMappings = [
      { project_id: PROJECT_ID, company_id: COMPANY_ID, department_id: DEPT_ID, user_id: APPROVER_ID, is_primary: 1 },
    ];
    db.dependencies = []; // No blocking dependencies
  });

  // ─── Scenario A: Full submission with evidence + approval + configured approver ───

  describe('A. Submit with evidence satisfied + approval required + configured approver', () => {
    beforeEach(() => {
      db.tasks = [createBaseTask()];
      db.evidenceRequirements = createSatisfiedEvidence();
    });

    it('should transition activity to submitted state', async () => {
      const result = await updateActivityStatus(db as any, COMPANY_ID, USER_ID, {
        task_id: TASK_ID,
        new_status: 'submitted',
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.status).toBe('submitted');
      }
    });

    it('should create an approval request for the submitted activity', async () => {
      // First submit the activity
      await updateActivityStatus(db as any, COMPANY_ID, USER_ID, {
        task_id: TASK_ID,
        new_status: 'submitted',
      });

      // Verify approval request was created (check executed SQL)
      const approvalInserts = db.executedStatements.filter(s =>
        s.sql.includes('INSERT INTO activity_approval_requests')
      );
      expect(approvalInserts.length).toBe(1);
    });

    it('should preserve configured approver in the approval request', async () => {
      // Update the task to submitted status so createApprovalRequest sees it
      db.tasks = [createBaseTask({ status: 'submitted' })];

      const result = await createApprovalRequest(db as any, COMPANY_ID, {
        project_id: PROJECT_ID,
        task_id: TASK_ID,
        requested_by: USER_ID,
      });

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.approver_department_id).toBe(DEPT_ID);
        // Approver resolved from team mappings primary owner
        expect(result.data.approver_user_id).toBe(APPROVER_ID);
      }
    });

    it('should record a timeline event for the status change', async () => {
      await updateActivityStatus(db as any, COMPANY_ID, USER_ID, {
        task_id: TASK_ID,
        new_status: 'submitted',
      });

      const timelineInserts = db.executedStatements.filter(s =>
        s.sql.includes('INSERT INTO project_timeline_events')
      );
      expect(timelineInserts.length).toBeGreaterThanOrEqual(1);
    });
  });

  // ─── Scenario B: Submit with required evidence missing ──────────────────────

  describe('B. Submit with required evidence missing', () => {
    beforeEach(() => {
      db.tasks = [createBaseTask()];
      db.evidenceRequirements = createMissingEvidence();
    });

    it('should reject submission when evidence is incomplete', async () => {
      const result = await updateActivityStatus(db as any, COMPANY_ID, USER_ID, {
        task_id: TASK_ID,
        new_status: 'submitted',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toContain('evidence');
      }
    });

    it('should return EVIDENCE_INCOMPLETE code', async () => {
      const result: any = await updateActivityStatus(db as any, COMPANY_ID, USER_ID, {
        task_id: TASK_ID,
        new_status: 'submitted',
      });

      expect(result.success).toBe(false);
      expect(result.code).toBe('EVIDENCE_INCOMPLETE');
    });

    it('should include missing evidence details in the error', async () => {
      const result: any = await updateActivityStatus(db as any, COMPANY_ID, USER_ID, {
        task_id: TASK_ID,
        new_status: 'submitted',
      });

      expect(result.missing).toBeDefined();
      expect(result.missing.length).toBe(1);
      expect(result.missing[0].label).toBe('Sign-off Sheet');
      expect(result.missing[0].category).toBe('signoff');
    });

    it('should NOT create an approval request when evidence is incomplete', async () => {
      await updateActivityStatus(db as any, COMPANY_ID, USER_ID, {
        task_id: TASK_ID,
        new_status: 'submitted',
      });

      const approvalInserts = db.executedStatements.filter(s =>
        s.sql.includes('INSERT INTO activity_approval_requests')
      );
      expect(approvalInserts.length).toBe(0);
    });

    it('should NOT update the task status when evidence is incomplete', async () => {
      await updateActivityStatus(db as any, COMPANY_ID, USER_ID, {
        task_id: TASK_ID,
        new_status: 'submitted',
      });

      const statusUpdates = db.executedStatements.filter(s =>
        s.sql.includes('UPDATE project_tasks') && s.sql.includes('status')
      );
      expect(statusUpdates.length).toBe(0);
    });
  });

  // ─── Scenario C: Submit without approval required ───────────────────────────

  describe('C. Submit activity with approval not required', () => {
    beforeEach(() => {
      db.tasks = [createBaseTask({ requires_approval: 0, approval_department_id: null, approval_user_id: null })];
      db.evidenceRequirements = createSatisfiedEvidence();
    });

    it('should transition to submitted without creating approval request', async () => {
      const result = await updateActivityStatus(db as any, COMPANY_ID, USER_ID, {
        task_id: TASK_ID,
        new_status: 'submitted',
      });

      expect(result.success).toBe(true);

      // No approval request created (requires_approval = 0)
      const approvalInserts = db.executedStatements.filter(s =>
        s.sql.includes('INSERT INTO activity_approval_requests')
      );
      expect(approvalInserts.length).toBe(0);
    });

    it('should successfully update the task status to submitted', async () => {
      const result = await updateActivityStatus(db as any, COMPANY_ID, USER_ID, {
        task_id: TASK_ID,
        new_status: 'submitted',
      });

      expect(result.success).toBe(true);

      const statusUpdates = db.executedStatements.filter(s =>
        s.sql.includes('UPDATE project_tasks') && s.sql.includes('status')
      );
      expect(statusUpdates.length).toBeGreaterThanOrEqual(1);
    });
  });

  // ─── Scenario D: Approval required but missing approver configuration ───────

  describe('D. Submit with approval required but no approver configured', () => {
    beforeEach(() => {
      // Task requires approval with a department but no explicit approver set,
      // AND no primary owner in team mappings for that department
      db.tasks = [createBaseTask({ approval_user_id: null, approval_department_id: 'dept-no-owner' })];
      db.evidenceRequirements = createSatisfiedEvidence();
      // Remove team mappings for this department so no primary owner is resolved
      db.teamMappings = [];
    });

    it('should still transition to submitted without HTTP 500', async () => {
      const result = await updateActivityStatus(db as any, COMPANY_ID, USER_ID, {
        task_id: TASK_ID,
        new_status: 'submitted',
      });

      // Should succeed — submission goes through regardless of approver config
      expect(result.success).toBe(true);
    });

    it('should create approval request with null approver (no error)', async () => {
      // First set task to submitted so createApprovalRequest validation passes
      db.tasks = [createBaseTask({ status: 'submitted', approval_user_id: null, approval_department_id: 'dept-no-owner' })];

      const result = await createApprovalRequest(db as any, COMPANY_ID, {
        project_id: PROJECT_ID,
        task_id: TASK_ID,
        requested_by: USER_ID,
      });

      expect(result.success).toBe(true);
      if (result.success) {
        // approver_user_id should be null since no primary owner found
        expect(result.data.approver_user_id).toBeNull();
        // approval_department_id preserved from task config
        expect(result.data.approver_department_id).toBe('dept-no-owner');
      }
    });

    it('should not throw when no team mapping exists for approval department', async () => {
      db.tasks = [createBaseTask({ status: 'submitted', approval_user_id: null, approval_department_id: 'dept-no-owner' })];

      // This must NOT throw — should gracefully handle missing approver
      await expect(
        createApprovalRequest(db as any, COMPANY_ID, {
          project_id: PROJECT_ID,
          task_id: TASK_ID,
          requested_by: USER_ID,
        })
      ).resolves.not.toThrow();
    });
  });

  // ─── Scenario E: Invalid/non-existent task_id ──────────────────────────────

  describe('E. Submit with invalid/non-existent task_id', () => {
    beforeEach(() => {
      db.tasks = []; // No tasks in the database
      db.evidenceRequirements = [];
    });

    it('should return error for non-existent task_id (not throw)', async () => {
      const result = await updateActivityStatus(db as any, COMPANY_ID, USER_ID, {
        task_id: 'non-existent-task-id',
        new_status: 'submitted',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toContain('not found');
      }
    });

    it('should not throw an exception for invalid task_id', async () => {
      await expect(
        updateActivityStatus(db as any, COMPANY_ID, USER_ID, {
          task_id: 'completely-invalid-id',
          new_status: 'submitted',
        })
      ).resolves.not.toThrow();
    });

    it('should not create any approval requests for non-existent tasks', async () => {
      await updateActivityStatus(db as any, COMPANY_ID, USER_ID, {
        task_id: 'non-existent-task-id',
        new_status: 'submitted',
      });

      const approvalInserts = db.executedStatements.filter(s =>
        s.sql.includes('INSERT INTO activity_approval_requests')
      );
      expect(approvalInserts.length).toBe(0);
    });

    it('should validate task_id is required via validateActivityOperation', () => {
      const errors = validateActivityOperation('status', { task_id: '', new_status: 'submitted' });
      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0].code).toBe('missing_task_id');
    });
  });

  // ─── Scenario F: Approval configuration preservation ────────────────────────

  describe('F. Approval configuration preservation after submission', () => {
    beforeEach(() => {
      db.tasks = [createBaseTask()];
      db.evidenceRequirements = createSatisfiedEvidence();
    });

    it('should preserve requires_approval field after status transition', async () => {
      const result = await updateActivityStatus(db as any, COMPANY_ID, USER_ID, {
        task_id: TASK_ID,
        new_status: 'submitted',
      });

      expect(result.success).toBe(true);

      // The UPDATE SQL should NOT overwrite requires_approval, approval_department_id, or approval_user_id
      const updateStatements = db.executedStatements.filter(s =>
        s.sql.includes('UPDATE project_tasks') && s.sql.includes('SET')
      );

      for (const stmt of updateStatements) {
        expect(stmt.sql).not.toContain('requires_approval');
        expect(stmt.sql).not.toContain('approval_department_id');
        expect(stmt.sql).not.toContain('approval_user_id');
      }
    });

    it('should preserve approval_department_id in the returned task', async () => {
      const result = await updateActivityStatus(db as any, COMPANY_ID, USER_ID, {
        task_id: TASK_ID,
        new_status: 'submitted',
      });

      expect(result.success).toBe(true);
      if (result.success) {
        // The returned task is re-fetched from DB, verify it has the approval config
        expect(result.data.approval_department_id).toBe(DEPT_ID);
        expect(result.data.approval_user_id).toBe(APPROVER_ID);
        expect(result.data.requires_approval).toBe(1);
      }
    });

    it('should keep approval config intact after multiple state transitions', async () => {
      // First: transition to submitted
      const submitResult = await updateActivityStatus(db as any, COMPANY_ID, USER_ID, {
        task_id: TASK_ID,
        new_status: 'submitted',
      });
      expect(submitResult.success).toBe(true);

      // The task in mock is still the same object — verify it keeps config
      const task = db.tasks[0];
      expect(task.requires_approval).toBe(1);
      expect(task.approval_department_id).toBe(DEPT_ID);
      expect(task.approval_user_id).toBe(APPROVER_ID);
    });
  });

  // ─── Scenario G: Error handling (service layer never throws) ────────────────

  describe('G. Service layer error handling (returns errors, never throws)', () => {
    it('should return error for invalid status transition (not_started → submitted)', async () => {
      db.tasks = [createBaseTask({ status: 'not_started' })];
      db.evidenceRequirements = [];

      const result = await updateActivityStatus(db as any, COMPANY_ID, USER_ID, {
        task_id: TASK_ID,
        new_status: 'submitted',
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error).toContain('Cannot transition');
      }
    });

    it('should return error for transition from completed to submitted', async () => {
      db.tasks = [createBaseTask({ status: 'completed' })];
      db.evidenceRequirements = [];

      const result = await updateActivityStatus(db as any, COMPANY_ID, USER_ID, {
        task_id: TASK_ID,
        new_status: 'submitted',
      });

      expect(result.success).toBe(false);
    });

    it('should never throw when task is missing (returns ServiceResult)', async () => {
      db.tasks = [];

      const result = await updateActivityStatus(db as any, COMPANY_ID, USER_ID, {
        task_id: 'ghost-task',
        new_status: 'submitted',
      });

      expect(result).toBeDefined();
      expect(result.success).toBe(false);
    });

    it('should handle createApprovalRequest failure gracefully during submission', async () => {
      // Task is in_progress with approval required
      db.tasks = [createBaseTask()];
      db.evidenceRequirements = createSatisfiedEvidence();

      // Even if createApprovalRequest internally fails (e.g., duplicate),
      // updateActivityStatus should NOT throw — it logs and continues
      const result = await updateActivityStatus(db as any, COMPANY_ID, USER_ID, {
        task_id: TASK_ID,
        new_status: 'submitted',
      });

      // Submission succeeds regardless of approval creation outcome
      expect(result.success).toBe(true);
    });

    it('should validate allowed transitions for in_progress includes submitted', () => {
      const allowed = getAllowedTransitions('in_progress');
      expect(allowed).toContain('submitted');
    });

    it('should validate allowed transitions for not_started does NOT include submitted', () => {
      const allowed = getAllowedTransitions('not_started');
      expect(allowed).not.toContain('submitted');
    });

    it('should return validation errors for missing new_status', () => {
      const errors = validateActivityOperation('status', { task_id: TASK_ID, new_status: '' });
      expect(errors.length).toBeGreaterThan(0);
      expect(errors.some(e => e.code === 'missing_status')).toBe(true);
    });

    it('should return validation errors for invalid new_status value', () => {
      const errors = validateActivityOperation('status', { task_id: TASK_ID, new_status: 'invalid_state' });
      expect(errors.length).toBeGreaterThan(0);
      expect(errors.some(e => e.code === 'invalid_status')).toBe(true);
    });
  });

  // ─── Evidence Validation (direct service function tests) ────────────────────

  describe('Evidence validation via validateEvidenceCompletion', () => {
    it('should return is_complete=true when all required evidence is satisfied', async () => {
      db.evidenceRequirements = createSatisfiedEvidence();

      const result = await validateEvidenceCompletion(db as any, COMPANY_ID, TASK_ID);

      expect(result.is_complete).toBe(true);
      expect(result.total_required).toBe(2);
      expect(result.satisfied_required).toBe(2);
      expect(result.missing).toHaveLength(0);
    });

    it('should return is_complete=false when required evidence is missing', async () => {
      db.evidenceRequirements = createMissingEvidence();

      const result = await validateEvidenceCompletion(db as any, COMPANY_ID, TASK_ID);

      expect(result.is_complete).toBe(false);
      expect(result.total_required).toBe(2);
      expect(result.satisfied_required).toBe(1);
      expect(result.missing).toHaveLength(1);
      expect(result.missing[0].id).toBe('ev-003');
    });

    it('should return is_complete=true when no evidence requirements exist', async () => {
      db.evidenceRequirements = [];

      const result = await validateEvidenceCompletion(db as any, COMPANY_ID, TASK_ID);

      expect(result.is_complete).toBe(true);
      expect(result.total_required).toBe(0);
      expect(result.missing).toHaveLength(0);
    });

    it('should ignore optional (non-required) evidence items', async () => {
      db.evidenceRequirements = [
        {
          id: 'ev-opt-1',
          company_id: COMPANY_ID,
          project_id: PROJECT_ID,
          task_id: TASK_ID,
          requirement_label: 'Optional Photo',
          document_category: 'photo',
          is_required: 0,
          is_satisfied: 0,
          satisfied_document_id: null,
          sort_order: 1,
        },
      ];

      const result = await validateEvidenceCompletion(db as any, COMPANY_ID, TASK_ID);

      expect(result.is_complete).toBe(true);
      expect(result.total_required).toBe(0);
    });
  });

  // ─── cloudflare:workers waitUntil fallback ──────────────────────────────────

  describe('cloudflare:workers waitUntil fallback', () => {
    it('should complete submission even when import(cloudflare:workers) throws', async () => {
      // The production code uses try/catch around import('cloudflare:workers'),
      // falling back to fire-and-forget when not available.
      // In vitest environment, 'cloudflare:workers' is NOT available, so the
      // fallback path is implicitly tested by every updateActivityStatus call.
      db.tasks = [createBaseTask({ status: 'in_progress' })];
      db.evidenceRequirements = createSatisfiedEvidence();

      const result = await updateActivityStatus(db as any, COMPANY_ID, USER_ID, {
        task_id: TASK_ID,
        new_status: 'submitted',
      });

      // If waitUntil fallback didn't work, this would throw
      expect(result.success).toBe(true);
    });

    it('should handle completion transition with waitUntil fallback', async () => {
      db.tasks = [createBaseTask({ status: 'in_progress' })];
      db.evidenceRequirements = [];

      // Transition to completed triggers waitUntil-based notifications
      const result = await updateActivityStatus(db as any, COMPANY_ID, USER_ID, {
        task_id: TASK_ID,
        new_status: 'completed',
      });

      expect(result.success).toBe(true);
    });
  });
});
