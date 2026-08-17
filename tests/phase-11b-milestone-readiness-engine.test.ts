/**
 * Test: Phase 11B — Milestone Readiness Engine
 *
 * Comprehensive unit tests for the deterministic milestone readiness calculation engine.
 * Covers:
 *   A. No requirements (zero-requirement behavior)
 *   B. One required completed
 *   C. One required incomplete
 *   D. Multiple required requirements
 *   E. Partial readiness
 *   F. 100% required readiness
 *   G. Optional completed
 *   H. Optional incomplete
 *   I. Optional does not block readiness
 *   J. completed criterion
 *   K. approved criterion
 *   L. evidence_submitted criterion
 *   M. Inactive requirement excluded
 *   N. Duplicate requirement protection
 *   O. Missing execution record
 *   P. Deleted/skipped execution record
 *   Q. Wrong project rejected
 *   R. Wrong company rejected
 *   S. Milestone from another project rejected
 *   T. Mixed required/optional requirements
 *   U. Multiple milestones in same project
 *   V. Zero requirements behavior (explicit)
 *   W. Deterministic repeated calculation
 *   X. Audit/evaluated timestamp behavior
 *   Y. Performance / no N+1 verification
 *
 * Uses a D1 mock that simulates the database patterns used by the engine.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import {
  calculateMilestoneReadiness,
  calculateProjectMilestoneReadiness,
  evaluateRequirement,
  identifyBlockingRequirements,
} from '../src/lib/project-instance/milestone-readiness-engine';
import type {
  MilestoneReadinessRequirement,
  EvaluatedRequirement,
  RequirementExecutionState,
} from '../src/lib/project-instance/types';

// ─── D1 Mock for Readiness Engine ─────────────────────────────────────────────

class Stmt {
  private sql: string;
  private params: any[] = [];
  private db: ReadinessD1Mock;
  constructor(db: ReadinessD1Mock, sql: string) { this.db = db; this.sql = sql; }
  bind(...args: any[]) { this.params = args; return this; }
  async first<T>(): Promise<T | null> { return this.db._query(this.sql, this.params, 'first') as any; }
  async all<T>(): Promise<{ results: T[] }> { return { results: this.db._query(this.sql, this.params, 'all') as any }; }
  async run() { this.db._query(this.sql, this.params, 'run'); return { success: true }; }
}

interface MockTask {
  id: string;
  company_id: string;
  project_id: string;
  is_milestone: number;
  status: string;
  sort_order?: number;
  sequence_no?: number;
}

interface MockProject {
  id: string;
  company_id: string;
}

interface MockRequirement {
  id: string;
  company_id: string;
  project_id: string;
  milestone_task_id: string;
  required_task_id: string;
  requirement_type: 'required' | 'optional';
  completion_criteria: 'completed' | 'approved' | 'evidence_submitted';
  sort_order: number;
  notes: string | null;
  is_active: number;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
}

interface MockApproval {
  task_id: string;
  company_id: string;
  status: string;
  requested_at: string;
}

interface MockEvidenceRequirement {
  task_id: string;
  company_id: string;
  is_required: number;
  is_satisfied: number;
}

class ReadinessD1Mock {
  public projects: MockProject[] = [];
  public tasks: MockTask[] = [];
  public requirements: MockRequirement[] = [];
  public approvals: MockApproval[] = [];
  public evidenceRequirements: MockEvidenceRequirement[] = [];
  public auditLogs: any[] = [];
  public queryCount: number = 0;

  prepare(sql: string) { return new Stmt(this, sql); }

  _query(sql: string, params: any[], mode: string): any {
    this.queryCount++;
    const s = sql.toLowerCase().replace(/\s+/g, ' ').trim();

    // ── INSERT into audit_logs ─────────────────────────────────────────
    if (s.includes('insert into audit_logs')) {
      this.auditLogs.push({ params });
      return null;
    }

    // ── SELECT: project_tasks by id + company_id (milestone validation) ──
    if (s.includes('from project_tasks') && s.includes('where id = ?') && s.includes('company_id = ?') && !s.includes('in (')) {
      const id = params[0];
      const companyId = params[1];
      const row = this.tasks.find(t => t.id === id && t.company_id === companyId);
      return mode === 'first' ? (row || null) : (row ? [row] : []);
    }

    // ── SELECT: projects by id + company_id ───────────────────────────
    if (s.includes('from projects') && s.includes('where id = ?') && s.includes('company_id = ?')) {
      const id = params[0];
      const companyId = params[1];
      const row = this.projects.find(p => p.id === id && p.company_id === companyId);
      return mode === 'first' ? (row || null) : (row ? [row] : []);
    }

    // ── SELECT: milestone tasks for a project (project-level) ─────────
    if (s.includes('from project_tasks') && s.includes('project_id = ?') && s.includes('company_id = ?') && s.includes('is_milestone = 1')) {
      const projectId = params[0];
      const companyId = params[1];
      const rows = this.tasks.filter(t => t.project_id === projectId && t.company_id === companyId && t.is_milestone === 1);
      return rows;
    }

    // ── SELECT: batch task statuses (id IN (...)) ─────────────────────
    if (s.includes('from project_tasks') && s.includes('in (')) {
      const companyId = params[0];
      const ids = params.slice(1);
      const rows = this.tasks.filter(t => t.company_id === companyId && ids.includes(t.id));
      return rows.map(t => ({ id: t.id, status: t.status }));
    }

    // ── SELECT: batch approval statuses (task_id IN (...)) ────────────
    if (s.includes('from activity_approval_requests') && s.includes('in (')) {
      const companyId = params[0];
      const ids = params.slice(1);
      const relevantApprovals = this.approvals.filter(a => a.company_id === companyId && ids.includes(a.task_id));
      // Sort by requested_at DESC per task, assign rn
      const byTask = new Map<string, MockApproval[]>();
      for (const a of relevantApprovals) {
        const arr = byTask.get(a.task_id) || [];
        arr.push(a);
        byTask.set(a.task_id, arr);
      }
      const rows: any[] = [];
      for (const [taskId, approvals] of byTask) {
        const sorted = approvals.sort((a, b) => b.requested_at.localeCompare(a.requested_at));
        sorted.forEach((a, idx) => {
          rows.push({ task_id: a.task_id, status: a.status, rn: idx + 1 });
        });
      }
      return rows;
    }

    // ── SELECT: batch evidence statuses (task_id IN (...)) ────────────
    if (s.includes('from activity_evidence_requirements') && s.includes('in (')) {
      const companyId = params[0];
      const ids = params.slice(1);
      const relevant = this.evidenceRequirements.filter(e => e.company_id === companyId && ids.includes(e.task_id));
      // Group by task_id
      const byTask = new Map<string, { required_total: number; required_satisfied: number }>();
      for (const e of relevant) {
        const current = byTask.get(e.task_id) || { required_total: 0, required_satisfied: 0 };
        if (e.is_required === 1) {
          current.required_total++;
          if (e.is_satisfied === 1) {
            current.required_satisfied++;
          }
        }
        byTask.set(e.task_id, current);
      }
      const rows: any[] = [];
      for (const [taskId, stats] of byTask) {
        rows.push({ task_id: taskId, required_total: stats.required_total, required_satisfied: stats.required_satisfied });
      }
      return rows;
    }

    // ── SELECT: all requirements for project (project-level batch) ─────
    if (s.includes('from milestone_readiness_requirements') && s.includes('project_id = ?') && s.includes('company_id = ?') && s.includes('is_active = 1') && !s.includes('milestone_task_id = ?')) {
      const projectId = params[0];
      const companyId = params[1];
      const rows = this.requirements.filter(r => r.project_id === projectId && r.company_id === companyId && r.is_active === 1);
      return rows;
    }

    // ── SELECT: active requirements for a specific milestone (listMilestoneRequirements) ──
    if (s.includes('from milestone_readiness_requirements') && s.includes('company_id = ?') && s.includes('project_id = ?') && s.includes('milestone_task_id = ?') && s.includes('is_active = 1')) {
      const companyId = params[0];
      const projectId = params[1];
      const milestoneTaskId = params[2];
      const rows = this.requirements.filter(
        r => r.company_id === companyId && r.project_id === projectId && r.milestone_task_id === milestoneTaskId && r.is_active === 1
      );
      return rows;
    }

    // Fallback
    return mode === 'first' ? null : [];
  }
}

// ─── Test Helpers ─────────────────────────────────────────────────────────────

const COMPANY_A = 'company-a';
const COMPANY_B = 'company-b';
const PROJECT_1 = 'project-1';
const PROJECT_2 = 'project-2';
const MILESTONE_1 = 'milestone-1';
const MILESTONE_2 = 'milestone-2';
const TASK_1 = 'task-1';
const TASK_2 = 'task-2';
const TASK_3 = 'task-3';
const TASK_4 = 'task-4';
const TASK_5 = 'task-5';
const USER_1 = 'user-1';

function makeRequirement(overrides: Partial<MockRequirement> = {}): MockRequirement {
  return {
    id: 'req-' + Math.random().toString(36).slice(2, 10),
    company_id: COMPANY_A,
    project_id: PROJECT_1,
    milestone_task_id: MILESTONE_1,
    required_task_id: TASK_1,
    requirement_type: 'required',
    completion_criteria: 'completed',
    sort_order: 0,
    notes: null,
    is_active: 1,
    created_by: USER_1,
    updated_by: USER_1,
    created_at: '2026-08-12 10:00:00',
    updated_at: '2026-08-12 10:00:00',
    ...overrides,
  };
}

function seedBasicData(db: ReadinessD1Mock) {
  db.projects = [
    { id: PROJECT_1, company_id: COMPANY_A },
    { id: PROJECT_2, company_id: COMPANY_A },
    { id: 'project-b', company_id: COMPANY_B },
  ];

  db.tasks = [
    { id: MILESTONE_1, company_id: COMPANY_A, project_id: PROJECT_1, is_milestone: 1, status: 'not_started', sort_order: 1, sequence_no: 1 },
    { id: MILESTONE_2, company_id: COMPANY_A, project_id: PROJECT_1, is_milestone: 1, status: 'not_started', sort_order: 5, sequence_no: 5 },
    { id: TASK_1, company_id: COMPANY_A, project_id: PROJECT_1, is_milestone: 0, status: 'not_started', sort_order: 2, sequence_no: 2 },
    { id: TASK_2, company_id: COMPANY_A, project_id: PROJECT_1, is_milestone: 0, status: 'completed', sort_order: 3, sequence_no: 3 },
    { id: TASK_3, company_id: COMPANY_A, project_id: PROJECT_1, is_milestone: 0, status: 'in_progress', sort_order: 4, sequence_no: 4 },
    { id: TASK_4, company_id: COMPANY_A, project_id: PROJECT_1, is_milestone: 0, status: 'submitted', sort_order: 6, sequence_no: 6 },
    { id: TASK_5, company_id: COMPANY_A, project_id: PROJECT_1, is_milestone: 0, status: 'completed', sort_order: 7, sequence_no: 7 },
    // Task from another project
    { id: 'task-other-project', company_id: COMPANY_A, project_id: PROJECT_2, is_milestone: 0, status: 'completed', sort_order: 1, sequence_no: 1 },
    // Milestone from another project
    { id: 'milestone-other-project', company_id: COMPANY_A, project_id: PROJECT_2, is_milestone: 1, status: 'not_started', sort_order: 1, sequence_no: 1 },
    // Task from company B
    { id: 'task-company-b', company_id: COMPANY_B, project_id: 'project-b', is_milestone: 0, status: 'completed', sort_order: 1, sequence_no: 1 },
    { id: 'milestone-company-b', company_id: COMPANY_B, project_id: 'project-b', is_milestone: 1, status: 'not_started', sort_order: 1, sequence_no: 1 },
  ];
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('Phase 11B — Milestone Readiness Engine', () => {
  let db: ReadinessD1Mock;

  beforeEach(() => {
    db = new ReadinessD1Mock();
    seedBasicData(db);
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // A. No requirements (zero-requirement behavior)
  // ═══════════════════════════════════════════════════════════════════════════

  describe('A. No requirements configured', () => {
    it('returns not_configured when milestone has zero active requirements', async () => {
      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.success).toBe(true);
      const data = result.data!;
      expect(data.configuration_state).toBe('not_configured');
      expect(data.is_ready).toBe(false);
      expect(data.readiness_percent).toBe(0);
      expect(data.required_total).toBe(0);
      expect(data.required_completed).toBe(0);
      expect(data.required_remaining).toBe(0);
      expect(data.optional_total).toBe(0);
      expect(data.optional_completed).toBe(0);
      expect(data.blocking_requirements).toHaveLength(0);
      expect(data.evaluated_requirements).toHaveLength(0);
    });

    it('does NOT return misleading 100% for zero requirements', async () => {
      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.data!.readiness_percent).toBe(0);
      expect(result.data!.is_ready).toBe(false);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // B. One required completed
  // ═══════════════════════════════════════════════════════════════════════════

  describe('B. One required completed', () => {
    it('returns 100% ready when single required task is completed', async () => {
      db.requirements = [
        makeRequirement({ id: 'req-1', required_task_id: TASK_2, requirement_type: 'required', completion_criteria: 'completed' }),
      ];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.success).toBe(true);
      const data = result.data!;
      expect(data.configuration_state).toBe('configured');
      expect(data.is_ready).toBe(true);
      expect(data.readiness_percent).toBe(100);
      expect(data.required_total).toBe(1);
      expect(data.required_completed).toBe(1);
      expect(data.required_remaining).toBe(0);
      expect(data.blocking_requirements).toHaveLength(0);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // C. One required incomplete
  // ═══════════════════════════════════════════════════════════════════════════

  describe('C. One required incomplete', () => {
    it('returns 0% ready when single required task is not completed', async () => {
      db.requirements = [
        makeRequirement({ id: 'req-1', required_task_id: TASK_1, requirement_type: 'required', completion_criteria: 'completed' }),
      ];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.success).toBe(true);
      const data = result.data!;
      expect(data.is_ready).toBe(false);
      expect(data.readiness_percent).toBe(0);
      expect(data.required_total).toBe(1);
      expect(data.required_completed).toBe(0);
      expect(data.required_remaining).toBe(1);
      expect(data.blocking_requirements).toHaveLength(1);
      expect(data.blocking_requirements[0].required_task_id).toBe(TASK_1);
      expect(data.blocking_requirements[0].current_execution_state).toBe('not_started');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // D. Multiple required requirements
  // ═══════════════════════════════════════════════════════════════════════════

  describe('D. Multiple required requirements', () => {
    it('evaluates all required requirements independently', async () => {
      db.requirements = [
        makeRequirement({ id: 'req-1', required_task_id: TASK_1, completion_criteria: 'completed' }),
        makeRequirement({ id: 'req-2', required_task_id: TASK_2, completion_criteria: 'completed' }),
        makeRequirement({ id: 'req-3', required_task_id: TASK_3, completion_criteria: 'completed' }),
      ];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.success).toBe(true);
      const data = result.data!;
      expect(data.required_total).toBe(3);
      expect(data.required_completed).toBe(1); // only TASK_2 is completed
      expect(data.required_remaining).toBe(2);
      expect(data.is_ready).toBe(false);
      expect(data.blocking_requirements).toHaveLength(2);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // E. Partial readiness
  // ═══════════════════════════════════════════════════════════════════════════

  describe('E. Partial readiness', () => {
    it('calculates correct readiness percentage for partially completed requirements', async () => {
      db.requirements = [
        makeRequirement({ id: 'req-1', required_task_id: TASK_2, completion_criteria: 'completed' }), // completed
        makeRequirement({ id: 'req-2', required_task_id: TASK_5, completion_criteria: 'completed' }), // completed
        makeRequirement({ id: 'req-3', required_task_id: TASK_1, completion_criteria: 'completed' }), // not_started
        makeRequirement({ id: 'req-4', required_task_id: TASK_3, completion_criteria: 'completed' }), // in_progress
        makeRequirement({ id: 'req-5', required_task_id: TASK_4, completion_criteria: 'completed' }), // submitted
      ];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.data!.required_total).toBe(5);
      expect(result.data!.required_completed).toBe(2);
      expect(result.data!.readiness_percent).toBe(40);
      expect(result.data!.is_ready).toBe(false);
      expect(result.data!.blocking_requirements).toHaveLength(3);
    });

    it('rounds readiness percentage correctly (3 of 7 = 43%)', async () => {
      // Need 7 tasks, 3 completed
      db.tasks.push(
        { id: 'task-6', company_id: COMPANY_A, project_id: PROJECT_1, is_milestone: 0, status: 'completed', sort_order: 8, sequence_no: 8 },
        { id: 'task-7', company_id: COMPANY_A, project_id: PROJECT_1, is_milestone: 0, status: 'not_started', sort_order: 9, sequence_no: 9 },
      );

      db.requirements = [
        makeRequirement({ id: 'req-1', required_task_id: TASK_2 }), // completed
        makeRequirement({ id: 'req-2', required_task_id: TASK_5 }), // completed
        makeRequirement({ id: 'req-3', required_task_id: 'task-6' }), // completed
        makeRequirement({ id: 'req-4', required_task_id: TASK_1 }), // not_started
        makeRequirement({ id: 'req-5', required_task_id: TASK_3 }), // in_progress
        makeRequirement({ id: 'req-6', required_task_id: TASK_4 }), // submitted
        makeRequirement({ id: 'req-7', required_task_id: 'task-7' }), // not_started
      ];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.data!.readiness_percent).toBe(43); // Math.round(3/7 * 100) = 43
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // F. 100% required readiness
  // ═══════════════════════════════════════════════════════════════════════════

  describe('F. 100% required readiness', () => {
    it('returns is_ready=true when all required requirements are satisfied', async () => {
      db.requirements = [
        makeRequirement({ id: 'req-1', required_task_id: TASK_2, completion_criteria: 'completed' }),
        makeRequirement({ id: 'req-2', required_task_id: TASK_5, completion_criteria: 'completed' }),
      ];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.data!.is_ready).toBe(true);
      expect(result.data!.readiness_percent).toBe(100);
      expect(result.data!.required_remaining).toBe(0);
      expect(result.data!.blocking_requirements).toHaveLength(0);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // G. Optional completed
  // ═══════════════════════════════════════════════════════════════════════════

  describe('G. Optional completed', () => {
    it('reports optional_completed count when optional requirements are met', async () => {
      db.requirements = [
        makeRequirement({ id: 'req-1', required_task_id: TASK_2, requirement_type: 'optional', completion_criteria: 'completed' }),
      ];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.data!.optional_total).toBe(1);
      expect(result.data!.optional_completed).toBe(1);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // H. Optional incomplete
  // ═══════════════════════════════════════════════════════════════════════════

  describe('H. Optional incomplete', () => {
    it('reports optional_completed=0 when optional requirement is not met', async () => {
      db.requirements = [
        makeRequirement({ id: 'req-1', required_task_id: TASK_1, requirement_type: 'optional', completion_criteria: 'completed' }),
      ];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.data!.optional_total).toBe(1);
      expect(result.data!.optional_completed).toBe(0);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // I. Optional does not block readiness
  // ═══════════════════════════════════════════════════════════════════════════

  describe('I. Optional does not block readiness', () => {
    it('returns is_ready=true even when optional requirements are unsatisfied', async () => {
      db.requirements = [
        makeRequirement({ id: 'req-1', required_task_id: TASK_2, requirement_type: 'required', completion_criteria: 'completed' }), // completed
        makeRequirement({ id: 'req-2', required_task_id: TASK_1, requirement_type: 'optional', completion_criteria: 'completed' }), // NOT completed
      ];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.data!.is_ready).toBe(true);
      expect(result.data!.readiness_percent).toBe(100);
      expect(result.data!.required_completed).toBe(1);
      expect(result.data!.optional_completed).toBe(0);
      expect(result.data!.blocking_requirements).toHaveLength(0);
    });

    it('optional requirements do NOT affect readiness_percent', async () => {
      db.requirements = [
        makeRequirement({ id: 'req-1', required_task_id: TASK_2, requirement_type: 'required' }), // completed
        makeRequirement({ id: 'req-2', required_task_id: TASK_5, requirement_type: 'required' }), // completed
        makeRequirement({ id: 'req-3', required_task_id: TASK_1, requirement_type: 'optional' }), // NOT completed
        makeRequirement({ id: 'req-4', required_task_id: TASK_3, requirement_type: 'optional' }), // NOT completed
      ];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      // Only required items count toward percentage
      expect(result.data!.readiness_percent).toBe(100);
      expect(result.data!.required_total).toBe(2);
      expect(result.data!.optional_total).toBe(2);
      expect(result.data!.optional_completed).toBe(0);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // J. completed criterion
  // ═══════════════════════════════════════════════════════════════════════════

  describe('J. completed criterion', () => {
    it('satisfied only when task status is "completed"', async () => {
      db.requirements = [
        makeRequirement({ id: 'req-1', required_task_id: TASK_2, completion_criteria: 'completed' }), // status = completed
      ];
      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.data!.evaluated_requirements[0].is_satisfied).toBe(true);
    });

    it('NOT satisfied when task is submitted but not completed', async () => {
      db.requirements = [
        makeRequirement({ id: 'req-1', required_task_id: TASK_4, completion_criteria: 'completed' }), // status = submitted
      ];
      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.data!.evaluated_requirements[0].is_satisfied).toBe(false);
      expect(result.data!.evaluated_requirements[0].current_execution_state).toBe('submitted');
    });

    it('NOT satisfied when task is in_progress', async () => {
      db.requirements = [
        makeRequirement({ id: 'req-1', required_task_id: TASK_3, completion_criteria: 'completed' }), // status = in_progress
      ];
      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.data!.evaluated_requirements[0].is_satisfied).toBe(false);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // K. approved criterion
  // ═══════════════════════════════════════════════════════════════════════════

  describe('K. approved criterion', () => {
    it('satisfied when latest approval request is approved', async () => {
      db.requirements = [
        makeRequirement({ id: 'req-1', required_task_id: TASK_2, completion_criteria: 'approved' }),
      ];
      db.approvals = [
        { task_id: TASK_2, company_id: COMPANY_A, status: 'approved', requested_at: '2026-08-12 09:00:00' },
      ];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.data!.evaluated_requirements[0].is_satisfied).toBe(true);
    });

    it('NOT satisfied when latest approval is pending', async () => {
      db.requirements = [
        makeRequirement({ id: 'req-1', required_task_id: TASK_2, completion_criteria: 'approved' }),
      ];
      db.approvals = [
        { task_id: TASK_2, company_id: COMPANY_A, status: 'pending', requested_at: '2026-08-12 09:00:00' },
      ];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.data!.evaluated_requirements[0].is_satisfied).toBe(false);
      expect(result.data!.evaluated_requirements[0].reason).toContain('pending');
    });

    it('NOT satisfied when latest approval is rejected', async () => {
      db.requirements = [
        makeRequirement({ id: 'req-1', required_task_id: TASK_2, completion_criteria: 'approved' }),
      ];
      db.approvals = [
        { task_id: TASK_2, company_id: COMPANY_A, status: 'rejected', requested_at: '2026-08-12 09:00:00' },
      ];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.data!.evaluated_requirements[0].is_satisfied).toBe(false);
      expect(result.data!.evaluated_requirements[0].reason).toContain('rejected');
    });

    it('NOT satisfied when no approval request exists', async () => {
      db.requirements = [
        makeRequirement({ id: 'req-1', required_task_id: TASK_2, completion_criteria: 'approved' }),
      ];
      // No approvals

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.data!.evaluated_requirements[0].is_satisfied).toBe(false);
      expect(result.data!.evaluated_requirements[0].reason).toContain('No approval request');
    });

    it('uses LATEST approval request when multiple exist', async () => {
      db.requirements = [
        makeRequirement({ id: 'req-1', required_task_id: TASK_2, completion_criteria: 'approved' }),
      ];
      db.approvals = [
        { task_id: TASK_2, company_id: COMPANY_A, status: 'rejected', requested_at: '2026-08-11 09:00:00' },
        { task_id: TASK_2, company_id: COMPANY_A, status: 'approved', requested_at: '2026-08-12 09:00:00' },
      ];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.data!.evaluated_requirements[0].is_satisfied).toBe(true);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // L. evidence_submitted criterion
  // ═══════════════════════════════════════════════════════════════════════════

  describe('L. evidence_submitted criterion', () => {
    it('satisfied when all required evidence is submitted', async () => {
      db.requirements = [
        makeRequirement({ id: 'req-1', required_task_id: TASK_2, completion_criteria: 'evidence_submitted' }),
      ];
      db.evidenceRequirements = [
        { task_id: TASK_2, company_id: COMPANY_A, is_required: 1, is_satisfied: 1 },
        { task_id: TASK_2, company_id: COMPANY_A, is_required: 1, is_satisfied: 1 },
      ];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.data!.evaluated_requirements[0].is_satisfied).toBe(true);
    });

    it('NOT satisfied when some required evidence is missing', async () => {
      db.requirements = [
        makeRequirement({ id: 'req-1', required_task_id: TASK_2, completion_criteria: 'evidence_submitted' }),
      ];
      db.evidenceRequirements = [
        { task_id: TASK_2, company_id: COMPANY_A, is_required: 1, is_satisfied: 1 },
        { task_id: TASK_2, company_id: COMPANY_A, is_required: 1, is_satisfied: 0 }, // missing!
      ];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.data!.evaluated_requirements[0].is_satisfied).toBe(false);
      expect(result.data!.evaluated_requirements[0].reason).toContain('not been fully submitted');
    });

    it('satisfied when task has zero required evidence items (optional-only evidence)', async () => {
      db.requirements = [
        makeRequirement({ id: 'req-1', required_task_id: TASK_2, completion_criteria: 'evidence_submitted' }),
      ];
      db.evidenceRequirements = [
        { task_id: TASK_2, company_id: COMPANY_A, is_required: 0, is_satisfied: 0 }, // optional only
      ];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.data!.evaluated_requirements[0].is_satisfied).toBe(true);
    });

    it('NOT satisfied when no evidence requirements exist for task', async () => {
      db.requirements = [
        makeRequirement({ id: 'req-1', required_task_id: TASK_2, completion_criteria: 'evidence_submitted' }),
      ];
      // No evidence requirements
      db.evidenceRequirements = [];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.data!.evaluated_requirements[0].is_satisfied).toBe(false);
      expect(result.data!.evaluated_requirements[0].reason).toContain('No evidence requirements');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // M. Inactive requirement excluded
  // ═══════════════════════════════════════════════════════════════════════════

  describe('M. Inactive requirement excluded', () => {
    it('does not evaluate inactive requirements', async () => {
      db.requirements = [
        makeRequirement({ id: 'req-1', required_task_id: TASK_1, is_active: 0 }), // inactive
        makeRequirement({ id: 'req-2', required_task_id: TASK_2, is_active: 1 }), // active
      ];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.data!.required_total).toBe(1); // only 1 active
      expect(result.data!.evaluated_requirements).toHaveLength(1);
      expect(result.data!.evaluated_requirements[0].required_task_id).toBe(TASK_2);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // N. Duplicate requirement protection
  // ═══════════════════════════════════════════════════════════════════════════

  describe('N. Duplicate requirement protection', () => {
    it('evaluates each requirement independently even if same task appears in both required and optional', async () => {
      db.requirements = [
        makeRequirement({ id: 'req-1', required_task_id: TASK_2, requirement_type: 'required', completion_criteria: 'completed' }),
        makeRequirement({ id: 'req-2', required_task_id: TASK_2, requirement_type: 'optional', completion_criteria: 'approved' }),
      ];
      // Only completion check passes, no approval
      db.approvals = [];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.data!.required_total).toBe(1);
      expect(result.data!.required_completed).toBe(1); // completed criterion met
      expect(result.data!.optional_total).toBe(1);
      expect(result.data!.optional_completed).toBe(0); // approved criterion NOT met
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // O. Missing execution record
  // ═══════════════════════════════════════════════════════════════════════════

  describe('O. Missing execution record', () => {
    it('reports not_found state when task does not exist', async () => {
      db.requirements = [
        makeRequirement({ id: 'req-1', required_task_id: 'nonexistent-task', completion_criteria: 'completed' }),
      ];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.data!.evaluated_requirements[0].is_satisfied).toBe(false);
      expect(result.data!.evaluated_requirements[0].current_execution_state).toBe('not_found');
      expect(result.data!.evaluated_requirements[0].reason).toContain('not found');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // P. Deleted/skipped execution record
  // ═══════════════════════════════════════════════════════════════════════════

  describe('P. Deleted/skipped execution record', () => {
    it('reports skipped status correctly — does NOT satisfy "completed" criterion', async () => {
      // Add a skipped task
      db.tasks.push({ id: 'task-skipped', company_id: COMPANY_A, project_id: PROJECT_1, is_milestone: 0, status: 'skipped', sort_order: 10, sequence_no: 10 });
      db.requirements = [
        makeRequirement({ id: 'req-1', required_task_id: 'task-skipped', completion_criteria: 'completed' }),
      ];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.data!.evaluated_requirements[0].is_satisfied).toBe(false);
      expect(result.data!.evaluated_requirements[0].current_execution_state).toBe('skipped');
      expect(result.data!.evaluated_requirements[0].reason).toContain('skipped');
    });

    it('reports blocked status — does NOT satisfy "completed" criterion', async () => {
      db.tasks.push({ id: 'task-blocked', company_id: COMPANY_A, project_id: PROJECT_1, is_milestone: 0, status: 'blocked', sort_order: 11, sequence_no: 11 });
      db.requirements = [
        makeRequirement({ id: 'req-1', required_task_id: 'task-blocked', completion_criteria: 'completed' }),
      ];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.data!.evaluated_requirements[0].is_satisfied).toBe(false);
      expect(result.data!.evaluated_requirements[0].current_execution_state).toBe('blocked');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // Q. Wrong project rejected
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Q. Wrong project rejected', () => {
    it('rejects milestone that does not belong to specified project', async () => {
      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_2, MILESTONE_1);
      expect(result.success).toBe(false);
      expect(result.error).toContain('does not belong to the specified project');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // R. Wrong company rejected
  // ═══════════════════════════════════════════════════════════════════════════

  describe('R. Wrong company rejected', () => {
    it('rejects when company does not match', async () => {
      const result = await calculateMilestoneReadiness(db as any, COMPANY_B, PROJECT_1, MILESTONE_1);
      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('project-level: rejects when project belongs to different company', async () => {
      const result = await calculateProjectMilestoneReadiness(db as any, COMPANY_B, PROJECT_1);
      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // S. Milestone from another project rejected
  // ═══════════════════════════════════════════════════════════════════════════

  describe('S. Milestone from another project rejected', () => {
    it('rejects milestone that belongs to project-2 when calculating for project-1', async () => {
      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, 'milestone-other-project');
      expect(result.success).toBe(false);
      expect(result.error).toContain('does not belong to the specified project');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // T. Mixed required/optional requirements
  // ═══════════════════════════════════════════════════════════════════════════

  describe('T. Mixed required/optional requirements', () => {
    it('correctly separates required and optional in mixed scenario', async () => {
      db.requirements = [
        makeRequirement({ id: 'req-1', required_task_id: TASK_2, requirement_type: 'required' }), // completed
        makeRequirement({ id: 'req-2', required_task_id: TASK_5, requirement_type: 'required' }), // completed
        makeRequirement({ id: 'req-3', required_task_id: TASK_1, requirement_type: 'required' }), // not completed
        makeRequirement({ id: 'req-4', required_task_id: TASK_2, requirement_type: 'optional', completion_criteria: 'approved' }), // will check approval
        makeRequirement({ id: 'req-5', required_task_id: TASK_3, requirement_type: 'optional' }), // not completed
      ];
      db.approvals = [
        { task_id: TASK_2, company_id: COMPANY_A, status: 'approved', requested_at: '2026-08-12 09:00:00' },
      ];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      const data = result.data!;
      expect(data.required_total).toBe(3);
      expect(data.required_completed).toBe(2);
      expect(data.readiness_percent).toBe(67); // Math.round(2/3 * 100) = 67
      expect(data.is_ready).toBe(false);
      expect(data.optional_total).toBe(2);
      expect(data.optional_completed).toBe(1); // TASK_2 is approved
      expect(data.blocking_requirements).toHaveLength(1); // TASK_1
      expect(data.blocking_requirements[0].required_task_id).toBe(TASK_1);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // U. Multiple milestones in same project
  // ═══════════════════════════════════════════════════════════════════════════

  describe('U. Multiple milestones in same project', () => {
    it('project-level calculation evaluates each milestone independently', async () => {
      db.requirements = [
        // Milestone 1: 2 required, one done
        makeRequirement({ id: 'req-1', milestone_task_id: MILESTONE_1, required_task_id: TASK_2, requirement_type: 'required' }), // completed
        makeRequirement({ id: 'req-2', milestone_task_id: MILESTONE_1, required_task_id: TASK_1, requirement_type: 'required' }), // not completed
        // Milestone 2: 1 required, done
        makeRequirement({ id: 'req-3', milestone_task_id: MILESTONE_2, required_task_id: TASK_5, requirement_type: 'required' }), // completed
      ];

      const result = await calculateProjectMilestoneReadiness(db as any, COMPANY_A, PROJECT_1);
      expect(result.success).toBe(true);
      const data = result.data!;

      expect(data.milestones).toHaveLength(2);

      const m1 = data.milestones.find(m => m.milestone_id === MILESTONE_1)!;
      expect(m1.configuration_state).toBe('configured');
      expect(m1.readiness_percent).toBe(50);
      expect(m1.is_ready).toBe(false);

      const m2 = data.milestones.find(m => m.milestone_id === MILESTONE_2)!;
      expect(m2.configuration_state).toBe('configured');
      expect(m2.readiness_percent).toBe(100);
      expect(m2.is_ready).toBe(true);

      // Summary
      expect(data.summary.total_milestones).toBe(2);
      expect(data.summary.configured_milestones).toBe(2);
      expect(data.summary.ready_milestones).toBe(1);
      expect(data.summary.not_ready_milestones).toBe(1);
      expect(data.summary.not_configured_milestones).toBe(0);
    });

    it('project-level includes not_configured milestones', async () => {
      // Only configure milestone 1
      db.requirements = [
        makeRequirement({ id: 'req-1', milestone_task_id: MILESTONE_1, required_task_id: TASK_2, requirement_type: 'required' }),
      ];

      const result = await calculateProjectMilestoneReadiness(db as any, COMPANY_A, PROJECT_1);
      const data = result.data!;

      expect(data.milestones).toHaveLength(2);

      const m1 = data.milestones.find(m => m.milestone_id === MILESTONE_1)!;
      expect(m1.configuration_state).toBe('configured');

      const m2 = data.milestones.find(m => m.milestone_id === MILESTONE_2)!;
      expect(m2.configuration_state).toBe('not_configured');
      expect(m2.is_ready).toBe(false);
      expect(m2.readiness_percent).toBe(0);

      expect(data.summary.not_configured_milestones).toBe(1);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // V. Zero requirements behavior (explicit)
  // ═══════════════════════════════════════════════════════════════════════════

  describe('V. Zero requirements behavior (explicit)', () => {
    it('explicitly returns not_configured, NOT 100% ready', async () => {
      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.data!.configuration_state).toBe('not_configured');
      expect(result.data!.is_ready).toBe(false);
      expect(result.data!.readiness_percent).toBe(0);
      expect(result.data!.required_total).toBe(0);
    });

    it('project-level with zero milestones returns empty summary', async () => {
      // Remove all milestone tasks
      db.tasks = db.tasks.filter(t => t.is_milestone !== 1 || t.project_id !== PROJECT_1);

      const result = await calculateProjectMilestoneReadiness(db as any, COMPANY_A, PROJECT_1);
      expect(result.data!.milestones).toHaveLength(0);
      expect(result.data!.summary.total_milestones).toBe(0);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // W. Deterministic repeated calculation
  // ═══════════════════════════════════════════════════════════════════════════

  describe('W. Deterministic repeated calculation', () => {
    it('produces same result on repeated calls with same data', async () => {
      db.requirements = [
        makeRequirement({ id: 'req-1', required_task_id: TASK_2, requirement_type: 'required' }),
        makeRequirement({ id: 'req-2', required_task_id: TASK_1, requirement_type: 'required' }),
        makeRequirement({ id: 'req-3', required_task_id: TASK_3, requirement_type: 'optional' }),
      ];

      const result1 = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      const result2 = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);

      expect(result1.data!.required_total).toBe(result2.data!.required_total);
      expect(result1.data!.required_completed).toBe(result2.data!.required_completed);
      expect(result1.data!.readiness_percent).toBe(result2.data!.readiness_percent);
      expect(result1.data!.is_ready).toBe(result2.data!.is_ready);
      expect(result1.data!.blocking_requirements.length).toBe(result2.data!.blocking_requirements.length);
      expect(result1.data!.optional_total).toBe(result2.data!.optional_total);
      expect(result1.data!.optional_completed).toBe(result2.data!.optional_completed);
    });

    it('changes result when underlying data changes', async () => {
      db.requirements = [
        makeRequirement({ id: 'req-1', required_task_id: TASK_1, requirement_type: 'required' }),
      ];

      const result1 = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result1.data!.is_ready).toBe(false);

      // Simulate task completion
      const task = db.tasks.find(t => t.id === TASK_1)!;
      task.status = 'completed';

      const result2 = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result2.data!.is_ready).toBe(true);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // X. Audit/evaluated timestamp behavior
  // ═══════════════════════════════════════════════════════════════════════════

  describe('X. Audit/evaluated timestamp behavior', () => {
    it('includes evaluated_at timestamp in result', async () => {
      db.requirements = [
        makeRequirement({ id: 'req-1', required_task_id: TASK_2 }),
      ];

      const before = new Date().toISOString();
      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      const after = new Date().toISOString();

      expect(result.data!.evaluated_at).toBeDefined();
      expect(result.data!.evaluated_at >= before).toBe(true);
      expect(result.data!.evaluated_at <= after).toBe(true);
    });

    it('project-level includes evaluated_at', async () => {
      const result = await calculateProjectMilestoneReadiness(db as any, COMPANY_A, PROJECT_1);
      expect(result.data!.evaluated_at).toBeDefined();
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // Y. Performance / no N+1 verification
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Y. Performance / no N+1 verification', () => {
    it('single milestone: uses bounded number of queries regardless of requirement count', async () => {
      // Add many requirements (10 different tasks)
      for (let i = 1; i <= 10; i++) {
        const taskId = `perf-task-${i}`;
        db.tasks.push({ id: taskId, company_id: COMPANY_A, project_id: PROJECT_1, is_milestone: 0, status: i % 2 === 0 ? 'completed' : 'in_progress', sort_order: 20 + i, sequence_no: 20 + i });
        db.requirements.push(
          makeRequirement({ id: `perf-req-${i}`, required_task_id: taskId, completion_criteria: 'completed' })
        );
      }

      db.queryCount = 0;
      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.success).toBe(true);

      // Expected queries:
      // 1. Validate milestone (project_tasks)
      // 2. Validate project (projects)
      // 3. listMilestoneRequirements (milestone_readiness_requirements)
      // 4. Batch task statuses (project_tasks IN)
      // Should NOT be 10+ queries (one per requirement)
      expect(db.queryCount).toBeLessThanOrEqual(6); // milestone + project + requirements + batch tasks (+ possible empty approval/evidence)
    });

    it('project-level: uses bounded number of queries for multiple milestones', async () => {
      // Configure both milestones
      db.requirements = [
        makeRequirement({ id: 'req-p1', milestone_task_id: MILESTONE_1, required_task_id: TASK_2 }),
        makeRequirement({ id: 'req-p2', milestone_task_id: MILESTONE_1, required_task_id: TASK_5 }),
        makeRequirement({ id: 'req-p3', milestone_task_id: MILESTONE_2, required_task_id: TASK_2 }),
        makeRequirement({ id: 'req-p4', milestone_task_id: MILESTONE_2, required_task_id: TASK_3 }),
      ];

      db.queryCount = 0;
      const result = await calculateProjectMilestoneReadiness(db as any, COMPANY_A, PROJECT_1);
      expect(result.success).toBe(true);

      // Expected queries:
      // 1. Validate project
      // 2. Load milestone tasks
      // 3. Load ALL requirements for project
      // 4. Batch task statuses
      // NOT 4+ queries per milestone
      expect(db.queryCount).toBeLessThanOrEqual(6);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // Additional: evaluateRequirement pure function tests
  // ═══════════════════════════════════════════════════════════════════════════

  describe('evaluateRequirement (pure function)', () => {
    it('returns satisfied for completed criterion when task is completed', () => {
      const req = makeRequirement({ id: 'req-1', required_task_id: TASK_1, completion_criteria: 'completed' });
      const taskMap = new Map<string, RequirementExecutionState>([[TASK_1, 'completed']]);
      const approvalMap = new Map<string, string>();
      const evidenceMap = new Map<string, boolean>();

      const result = evaluateRequirement(req, taskMap, approvalMap, evidenceMap);
      expect(result.is_satisfied).toBe(true);
      expect(result.current_execution_state).toBe('completed');
    });

    it('returns not satisfied for completed criterion when task is in_progress', () => {
      const req = makeRequirement({ id: 'req-1', required_task_id: TASK_1, completion_criteria: 'completed' });
      const taskMap = new Map<string, RequirementExecutionState>([[TASK_1, 'in_progress']]);
      const approvalMap = new Map<string, string>();
      const evidenceMap = new Map<string, boolean>();

      const result = evaluateRequirement(req, taskMap, approvalMap, evidenceMap);
      expect(result.is_satisfied).toBe(false);
      expect(result.reason).toContain('in_progress');
    });

    it('returns not_found state when task is not in map', () => {
      const req = makeRequirement({ id: 'req-1', required_task_id: 'missing-task', completion_criteria: 'completed' });
      const taskMap = new Map<string, RequirementExecutionState>();
      const approvalMap = new Map<string, string>();
      const evidenceMap = new Map<string, boolean>();

      const result = evaluateRequirement(req, taskMap, approvalMap, evidenceMap);
      expect(result.is_satisfied).toBe(false);
      expect(result.current_execution_state).toBe('not_found');
    });

    it('returns satisfied for approved criterion when approval map shows approved', () => {
      const req = makeRequirement({ id: 'req-1', required_task_id: TASK_1, completion_criteria: 'approved' });
      const taskMap = new Map<string, RequirementExecutionState>([[TASK_1, 'completed']]);
      const approvalMap = new Map<string, string>([[TASK_1, 'approved']]);
      const evidenceMap = new Map<string, boolean>();

      const result = evaluateRequirement(req, taskMap, approvalMap, evidenceMap);
      expect(result.is_satisfied).toBe(true);
    });

    it('returns satisfied for evidence_submitted criterion when evidence map shows true', () => {
      const req = makeRequirement({ id: 'req-1', required_task_id: TASK_1, completion_criteria: 'evidence_submitted' });
      const taskMap = new Map<string, RequirementExecutionState>([[TASK_1, 'submitted']]);
      const approvalMap = new Map<string, string>();
      const evidenceMap = new Map<string, boolean>([[TASK_1, true]]);

      const result = evaluateRequirement(req, taskMap, approvalMap, evidenceMap);
      expect(result.is_satisfied).toBe(true);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // Additional: identifyBlockingRequirements tests
  // ═══════════════════════════════════════════════════════════════════════════

  describe('identifyBlockingRequirements (pure function)', () => {
    it('returns only unsatisfied required requirements', () => {
      const evaluated: EvaluatedRequirement[] = [
        { requirement_id: 'r1', required_task_id: 't1', requirement_type: 'required', completion_criteria: 'completed', is_satisfied: true, current_execution_state: 'completed' },
        { requirement_id: 'r2', required_task_id: 't2', requirement_type: 'required', completion_criteria: 'completed', is_satisfied: false, current_execution_state: 'in_progress', reason: 'Not done' },
        { requirement_id: 'r3', required_task_id: 't3', requirement_type: 'optional', completion_criteria: 'completed', is_satisfied: false, current_execution_state: 'not_started', reason: 'Not started' },
      ];

      const blockers = identifyBlockingRequirements(evaluated);
      expect(blockers).toHaveLength(1);
      expect(blockers[0].requirement_id).toBe('r2');
      expect(blockers[0].reason_not_satisfied).toBe('Not done');
    });

    it('returns empty array when all required are satisfied', () => {
      const evaluated: EvaluatedRequirement[] = [
        { requirement_id: 'r1', required_task_id: 't1', requirement_type: 'required', completion_criteria: 'completed', is_satisfied: true, current_execution_state: 'completed' },
        { requirement_id: 'r2', required_task_id: 't2', requirement_type: 'optional', completion_criteria: 'completed', is_satisfied: false, current_execution_state: 'in_progress', reason: 'Not done' },
      ];

      const blockers = identifyBlockingRequirements(evaluated);
      expect(blockers).toHaveLength(0);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // Additional: Non-milestone task rejected
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Non-milestone task rejected', () => {
    it('rejects readiness calculation for a non-milestone task', async () => {
      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, TASK_1);
      expect(result.success).toBe(false);
      expect(result.error).toContain('not a milestone');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // Additional: Mixed criteria in same milestone
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Mixed completion criteria in same milestone', () => {
    it('handles mix of completed, approved, evidence_submitted criteria', async () => {
      db.requirements = [
        makeRequirement({ id: 'req-1', required_task_id: TASK_2, completion_criteria: 'completed' }), // completed
        makeRequirement({ id: 'req-2', required_task_id: TASK_5, completion_criteria: 'approved' }), // needs approval
        makeRequirement({ id: 'req-3', required_task_id: TASK_2, requirement_type: 'optional', completion_criteria: 'evidence_submitted' }), // needs evidence
      ];
      db.approvals = [
        { task_id: TASK_5, company_id: COMPANY_A, status: 'approved', requested_at: '2026-08-12 09:00:00' },
      ];
      db.evidenceRequirements = [
        { task_id: TASK_2, company_id: COMPANY_A, is_required: 1, is_satisfied: 1 },
      ];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      const data = result.data!;

      expect(data.required_total).toBe(2);
      expect(data.required_completed).toBe(2); // both satisfied
      expect(data.is_ready).toBe(true);
      expect(data.optional_total).toBe(1);
      expect(data.optional_completed).toBe(1); // evidence complete
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // Additional: Project not found
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Project not found', () => {
    it('returns error when project does not exist', async () => {
      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, 'nonexistent-project', MILESTONE_1);
      expect(result.success).toBe(false);
    });

    it('project-level returns error when project does not exist', async () => {
      const result = await calculateProjectMilestoneReadiness(db as any, COMPANY_A, 'nonexistent-project');
      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // Additional: Realistic combined scenarios
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Realistic combined scenarios', () => {
    it('T0 milestone with 5 required + 3 optional = partial readiness', async () => {
      // Simulate a milestone gate with mixed requirements
      db.tasks.push(
        { id: 'design-review', company_id: COMPANY_A, project_id: PROJECT_1, is_milestone: 0, status: 'completed', sort_order: 20, sequence_no: 20 },
        { id: 'fmea-doc', company_id: COMPANY_A, project_id: PROJECT_1, is_milestone: 0, status: 'completed', sort_order: 21, sequence_no: 21 },
        { id: 'tooling-order', company_id: COMPANY_A, project_id: PROJECT_1, is_milestone: 0, status: 'in_progress', sort_order: 22, sequence_no: 22 },
        { id: 'material-order', company_id: COMPANY_A, project_id: PROJECT_1, is_milestone: 0, status: 'not_started', sort_order: 23, sequence_no: 23 },
        { id: 'kick-off-meeting', company_id: COMPANY_A, project_id: PROJECT_1, is_milestone: 0, status: 'completed', sort_order: 24, sequence_no: 24 },
        { id: 'risk-assessment', company_id: COMPANY_A, project_id: PROJECT_1, is_milestone: 0, status: 'completed', sort_order: 25, sequence_no: 25 },
        { id: 'capacity-check', company_id: COMPANY_A, project_id: PROJECT_1, is_milestone: 0, status: 'not_started', sort_order: 26, sequence_no: 26 },
        { id: 'supplier-eval', company_id: COMPANY_A, project_id: PROJECT_1, is_milestone: 0, status: 'completed', sort_order: 27, sequence_no: 27 },
      );

      db.requirements = [
        // Required (5)
        makeRequirement({ id: 'r-1', required_task_id: 'design-review', requirement_type: 'required', completion_criteria: 'completed' }), // ✓
        makeRequirement({ id: 'r-2', required_task_id: 'fmea-doc', requirement_type: 'required', completion_criteria: 'evidence_submitted' }), // check evidence
        makeRequirement({ id: 'r-3', required_task_id: 'tooling-order', requirement_type: 'required', completion_criteria: 'completed' }), // ✗ in_progress
        makeRequirement({ id: 'r-4', required_task_id: 'material-order', requirement_type: 'required', completion_criteria: 'completed' }), // ✗ not_started
        makeRequirement({ id: 'r-5', required_task_id: 'kick-off-meeting', requirement_type: 'required', completion_criteria: 'approved' }), // check approval
        // Optional (3)
        makeRequirement({ id: 'o-1', required_task_id: 'risk-assessment', requirement_type: 'optional', completion_criteria: 'completed' }), // ✓
        makeRequirement({ id: 'o-2', required_task_id: 'capacity-check', requirement_type: 'optional', completion_criteria: 'completed' }), // ✗
        makeRequirement({ id: 'o-3', required_task_id: 'supplier-eval', requirement_type: 'optional', completion_criteria: 'completed' }), // ✓
      ];

      // Evidence for fmea-doc: all required satisfied
      db.evidenceRequirements = [
        { task_id: 'fmea-doc', company_id: COMPANY_A, is_required: 1, is_satisfied: 1 },
        { task_id: 'fmea-doc', company_id: COMPANY_A, is_required: 1, is_satisfied: 1 },
      ];

      // Approval for kick-off-meeting: approved
      db.approvals = [
        { task_id: 'kick-off-meeting', company_id: COMPANY_A, status: 'approved', requested_at: '2026-08-10 09:00:00' },
      ];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      const data = result.data!;

      expect(data.required_total).toBe(5);
      expect(data.required_completed).toBe(3); // design-review(completed) + fmea-doc(evidence) + kick-off(approved)
      expect(data.required_remaining).toBe(2); // tooling-order + material-order
      expect(data.readiness_percent).toBe(60);
      expect(data.is_ready).toBe(false);

      expect(data.optional_total).toBe(3);
      expect(data.optional_completed).toBe(2); // risk-assessment + supplier-eval

      expect(data.blocking_requirements).toHaveLength(2);
      const blockingIds = data.blocking_requirements.map(b => b.required_task_id);
      expect(blockingIds).toContain('tooling-order');
      expect(blockingIds).toContain('material-order');
    });
  });
});
