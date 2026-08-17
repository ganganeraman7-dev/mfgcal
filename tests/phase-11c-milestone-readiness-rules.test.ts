/**
 * Test: Phase 11C — Configurable Milestone Readiness Rules
 *
 * Comprehensive unit tests for the configurable milestone readiness rules system.
 * Covers all 26 scenarios A-Z as specified in the Phase 11C requirements:
 *
 *   A. No custom rules → Phase 11B behavior preserved
 *   B. Required ALL policy
 *   C. Threshold policy
 *   D. 100% threshold
 *   E. 80% threshold
 *   F. Weighted requirements
 *   G. Mixed weights
 *   H. Optional requirements default behavior
 *   I. Optional requirements under custom policy (INCLUDE_IN_PERCENTAGE)
 *   J. completed criterion
 *   K. approved criterion
 *   L. evidence_submitted criterion
 *   M. no evidence records behavior
 *   N. inactive rules ignored
 *   O. inactive requirements ignored
 *   P. company isolation
 *   Q. project isolation
 *   R. milestone isolation
 *   S. duplicate rules
 *   T. invalid rule types
 *   U. invalid configuration
 *   V. rule precedence (scope hierarchy)
 *   W. deterministic repeated calculations
 *   X. blocking requirement accuracy
 *   Y. project-level calculation
 *   Z. no N+1 behavior
 *
 * Uses a D1 mock that simulates the database patterns used by both the rule
 * service and the readiness engine.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import {
  evaluateRequirement,
  identifyBlockingRequirements,
  applyRulesAndComputeReadiness,
  calculateMilestoneReadiness,
  calculateProjectMilestoneReadiness,
} from '../src/lib/project-instance/milestone-readiness-engine';
import {
  createRule,
  updateRule,
  deleteRule,
  getRule,
  listRules,
  resolveEffectiveRules,
  batchResolveEffectiveRules,
  DEFAULT_EFFECTIVE_RULES,
} from '../src/lib/project-instance/milestone-readiness-rule-service';
import type {
  MilestoneReadinessRequirement,
  EvaluatedRequirement,
  RequirementExecutionState,
  EffectiveReadinessRules,
  MilestoneReadinessRule,
} from '../src/lib/project-instance/types';

// ─── D1 Mock for Phase 11C ────────────────────────────────────────────────────

class Stmt {
  private sql: string;
  private params: any[] = [];
  private db: Phase11CD1Mock;
  constructor(db: Phase11CD1Mock, sql: string) { this.db = db; this.sql = sql; }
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

interface MockRule {
  id: string;
  company_id: string;
  project_id: string | null;
  milestone_task_id: string | null;
  rule_type: string;
  rule_value: string;
  requirement_id: string | null;
  sort_order: number;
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

class Phase11CD1Mock {
  public projects: MockProject[] = [];
  public tasks: MockTask[] = [];
  public requirements: MockRequirement[] = [];
  public rules: MockRule[] = [];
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

    // ── INSERT into milestone_readiness_rules ──────────────────────────
    if (s.includes('insert into milestone_readiness_rules')) {
      const row: MockRule = {
        id: params[0],
        company_id: params[1],
        project_id: params[2],
        milestone_task_id: params[3],
        rule_type: params[4],
        rule_value: params[5],
        requirement_id: params[6],
        sort_order: params[7],
        is_active: 1,
        created_by: params[8],
        updated_by: params[9],
        created_at: params[10],
        updated_at: params[11],
      };
      this.rules.push(row);
      return null;
    }

    // ── UPDATE: milestone_readiness_rules set is_active = 0 ────────────
    if (s.includes('milestone_readiness_rules') && s.includes('set is_active = 0')) {
      const updatedBy = params[0];
      const id = params[1];
      const companyId = params[2];
      const row = this.rules.find(r => r.id === id && r.company_id === companyId);
      if (row) {
        row.is_active = 0;
        row.updated_by = updatedBy;
      }
      return null;
    }

    // ── UPDATE: milestone_readiness_rules SET (generic update) ──────────
    if (s.includes('update milestone_readiness_rules set') && !s.includes('is_active = 0,')) {
      const id = params[params.length - 2];
      const companyId = params[params.length - 1];
      const row = this.rules.find(r => r.id === id && r.company_id === companyId);
      if (row) {
        // Parse the SET clause to apply updates
        const setMatch = sql.match(/SET\s+(.+?)\s+WHERE/i);
        if (setMatch) {
          const setClauses = setMatch[1].split(',').map(c => c.trim());
          let paramIdx = 0;
          for (const clause of setClauses) {
            if (clause.includes("datetime('now')")) continue;
            const field = clause.split('=')[0].trim();
            if (field === 'rule_value') { row.rule_value = params[paramIdx]; }
            else if (field === 'requirement_id') { row.requirement_id = params[paramIdx]; }
            else if (field === 'sort_order') { row.sort_order = params[paramIdx]; }
            else if (field === 'is_active') { row.is_active = params[paramIdx]; }
            else if (field === 'updated_by') { row.updated_by = params[paramIdx]; }
            paramIdx++;
          }
        }
      }
      return null;
    }

    // ── SELECT: milestone_readiness_rules by id ────────────────────────
    if (s.includes('from milestone_readiness_rules') && s.includes('where id = ?') && !s.includes('company_id')) {
      const id = params[0];
      const row = this.rules.find(r => r.id === id);
      return mode === 'first' ? (row || null) : (row ? [row] : []);
    }

    // ── SELECT: milestone_readiness_rules by id + company_id ───────────
    if (s.includes('from milestone_readiness_rules') && s.includes('where id = ?') && s.includes('company_id = ?')) {
      const id = params[0];
      const companyId = params[1];
      const row = this.rules.find(r => r.id === id && r.company_id === companyId);
      return mode === 'first' ? (row || null) : (row ? [row] : []);
    }

    // ── SELECT: milestone_readiness_rules duplicate check (COALESCE) ───
    if (s.includes('from milestone_readiness_rules') && s.includes('coalesce')) {
      const companyId = params[0];
      const projectIdCoalesced = params[1];
      const milestoneCoalesced = params[2];
      const ruleType = params[3];
      const reqIdCoalesced = params[4];
      const row = this.rules.find(r =>
        r.company_id === companyId &&
        (r.project_id || '') === projectIdCoalesced &&
        (r.milestone_task_id || '') === milestoneCoalesced &&
        r.rule_type === ruleType &&
        (r.requirement_id || '') === reqIdCoalesced
      );
      return mode === 'first' ? (row || null) : (row ? [row] : []);
    }

    // ── SELECT: milestone_readiness_rules for resolution (resolveEffectiveRules) ──
    if (s.includes('from milestone_readiness_rules') && s.includes('is_active = 1') && s.includes('project_id is null or project_id = ?') && !s.includes('in (')) {
      const companyId = params[0];
      const projectId = params[1];
      const milestoneTaskId = params[2];
      const rows = this.rules.filter(r =>
        r.company_id === companyId &&
        r.is_active === 1 &&
        (r.project_id === null || r.project_id === projectId) &&
        (r.milestone_task_id === null || r.milestone_task_id === milestoneTaskId)
      );
      return rows;
    }

    // ── SELECT: milestone_readiness_rules for batch resolution (batchResolveEffectiveRules) ──
    if (s.includes('from milestone_readiness_rules') && s.includes('is_active = 1') && s.includes('in (')) {
      const companyId = params[0];
      const projectId = params[1];
      const milestoneIds = params.slice(2);
      const rows = this.rules.filter(r =>
        r.company_id === companyId &&
        r.is_active === 1 &&
        (r.project_id === null || r.project_id === projectId) &&
        (r.milestone_task_id === null || milestoneIds.includes(r.milestone_task_id))
      );
      return rows;
    }

    // ── SELECT: COUNT for listRules ────────────────────────────────────
    if (s.includes('count(*)') && s.includes('milestone_readiness_rules')) {
      const companyId = params[0];
      let rows = this.rules.filter(r => r.company_id === companyId);
      // Apply filters from remaining params based on SQL
      let paramIdx = 1;
      if (s.includes('project_id = ?')) { rows = rows.filter(r => r.project_id === params[paramIdx]); paramIdx++; }
      if (s.includes('project_id is null')) { rows = rows.filter(r => r.project_id === null); }
      if (s.includes('milestone_task_id = ?')) { rows = rows.filter(r => r.milestone_task_id === params[paramIdx]); paramIdx++; }
      if (s.includes('milestone_task_id is null')) { rows = rows.filter(r => r.milestone_task_id === null); }
      if (s.includes('rule_type = ?')) { rows = rows.filter(r => r.rule_type === params[paramIdx]); paramIdx++; }
      if (s.includes('is_active = ?')) { rows = rows.filter(r => r.is_active === params[paramIdx]); paramIdx++; }
      return mode === 'first' ? { cnt: rows.length } : [{ cnt: rows.length }];
    }

    // ── SELECT: listRules (with LIMIT/OFFSET) ──────────────────────────
    if (s.includes('from milestone_readiness_rules') && s.includes('limit ?') && !s.includes('is_active = 1 and (project_id')) {
      const companyId = params[0];
      let rows = this.rules.filter(r => r.company_id === companyId);
      let paramIdx = 1;
      if (s.includes('project_id = ?')) { rows = rows.filter(r => r.project_id === params[paramIdx]); paramIdx++; }
      if (s.includes('project_id is null')) { rows = rows.filter(r => r.project_id === null); }
      if (s.includes('milestone_task_id = ?')) { rows = rows.filter(r => r.milestone_task_id === params[paramIdx]); paramIdx++; }
      if (s.includes('milestone_task_id is null')) { rows = rows.filter(r => r.milestone_task_id === null); }
      if (s.includes('rule_type = ?')) { rows = rows.filter(r => r.rule_type === params[paramIdx]); paramIdx++; }
      if (s.includes('is_active = ?')) { rows = rows.filter(r => r.is_active === params[paramIdx]); paramIdx++; }
      return rows;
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

    // ── SELECT: batch approval statuses ───────────────────────────────
    if (s.includes('from activity_approval_requests') && s.includes('in (')) {
      const companyId = params[0];
      const ids = params.slice(1);
      const relevantApprovals = this.approvals.filter(a => a.company_id === companyId && ids.includes(a.task_id));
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

    // ── SELECT: batch evidence statuses ───────────────────────────────
    if (s.includes('from activity_evidence_requirements') && s.includes('in (')) {
      const companyId = params[0];
      const ids = params.slice(1);
      const relevant = this.evidenceRequirements.filter(e => e.company_id === companyId && ids.includes(e.task_id));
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

    // ── SELECT: milestone_readiness_requirements by id + company_id ────
    if (s.includes('from milestone_readiness_requirements') && s.includes('where id = ?') && s.includes('company_id = ?')) {
      const id = params[0];
      const companyId = params[1];
      const row = this.requirements.find(r => r.id === id && r.company_id === companyId);
      return mode === 'first' ? (row || null) : (row ? [row] : []);
    }

    // ── SELECT: all requirements for project (project-level batch) ─────
    if (s.includes('from milestone_readiness_requirements') && s.includes('project_id = ?') && s.includes('company_id = ?') && s.includes('is_active = 1') && !s.includes('milestone_task_id = ?')) {
      const projectId = params[0];
      const companyId = params[1];
      const rows = this.requirements.filter(r => r.project_id === projectId && r.company_id === companyId && r.is_active === 1);
      return rows;
    }

    // ── SELECT: active requirements for a specific milestone ───────────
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
const USER_EMAIL = 'user@test.com';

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

function makeRule(overrides: Partial<MockRule> = {}): MockRule {
  return {
    id: 'rule-' + Math.random().toString(36).slice(2, 10),
    company_id: COMPANY_A,
    project_id: PROJECT_1,
    milestone_task_id: MILESTONE_1,
    rule_type: 'completion_policy',
    rule_value: 'ALL_REQUIRED',
    requirement_id: null,
    sort_order: 0,
    is_active: 1,
    created_by: USER_1,
    updated_by: USER_1,
    created_at: '2026-08-12 10:00:00',
    updated_at: '2026-08-12 10:00:00',
    ...overrides,
  };
}

function seedBasicData(db: Phase11CD1Mock) {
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
    { id: TASK_4, company_id: COMPANY_A, project_id: PROJECT_1, is_milestone: 0, status: 'completed', sort_order: 6, sequence_no: 6 },
    { id: TASK_5, company_id: COMPANY_A, project_id: PROJECT_1, is_milestone: 0, status: 'completed', sort_order: 7, sequence_no: 7 },
    // Company B
    { id: 'milestone-b', company_id: COMPANY_B, project_id: 'project-b', is_milestone: 1, status: 'not_started', sort_order: 1, sequence_no: 1 },
    { id: 'task-b', company_id: COMPANY_B, project_id: 'project-b', is_milestone: 0, status: 'completed', sort_order: 2, sequence_no: 2 },
  ];
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('Phase 11C — Configurable Milestone Readiness Rules', () => {
  let db: Phase11CD1Mock;

  beforeEach(() => {
    db = new Phase11CD1Mock();
    seedBasicData(db);
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // A. No custom rules → Phase 11B behavior preserved
  // ═══════════════════════════════════════════════════════════════════════════

  describe('A. No custom rules → Phase 11B behavior preserved', () => {
    it('should calculate readiness with default behavior when no rules configured', async () => {
      const reqA = makeRequirement({ id: 'req-a', required_task_id: TASK_2, requirement_type: 'required' });
      const reqB = makeRequirement({ id: 'req-b', required_task_id: TASK_3, requirement_type: 'required' });
      db.requirements = [reqA, reqB];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.success).toBe(true);
      expect(result.data!.configuration_state).toBe('configured');
      expect(result.data!.required_total).toBe(2);
      expect(result.data!.required_completed).toBe(1); // TASK_2 = completed
      expect(result.data!.is_ready).toBe(false);
      expect(result.data!.readiness_percent).toBe(50);
    });

    it('should return not_configured when no requirements exist', async () => {
      db.requirements = [];
      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.success).toBe(true);
      expect(result.data!.configuration_state).toBe('not_configured');
      expect(result.data!.is_ready).toBe(false);
      expect(result.data!.readiness_percent).toBe(0);
    });

    it('should be 100% ready when all required are completed and no rules', async () => {
      const reqA = makeRequirement({ id: 'req-a', required_task_id: TASK_2, requirement_type: 'required' });
      const reqB = makeRequirement({ id: 'req-b', required_task_id: TASK_4, requirement_type: 'required' });
      db.requirements = [reqA, reqB];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.success).toBe(true);
      expect(result.data!.required_completed).toBe(2);
      expect(result.data!.is_ready).toBe(true);
      expect(result.data!.readiness_percent).toBe(100);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // B. Required ALL policy
  // ═══════════════════════════════════════════════════════════════════════════

  describe('B. Required ALL policy', () => {
    it('should require all requirements satisfied with ALL_REQUIRED policy', async () => {
      const reqA = makeRequirement({ id: 'req-a', required_task_id: TASK_2 });
      const reqB = makeRequirement({ id: 'req-b', required_task_id: TASK_3 });
      db.requirements = [reqA, reqB];
      db.rules = [makeRule({ rule_type: 'completion_policy', rule_value: 'ALL_REQUIRED' })];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.data!.is_ready).toBe(false);
      expect(result.data!.required_completed).toBe(1);
      expect(result.data!.required_remaining).toBe(1);
    });

    it('should be ready when all requirements satisfied with ALL_REQUIRED', async () => {
      const reqA = makeRequirement({ id: 'req-a', required_task_id: TASK_2 });
      const reqB = makeRequirement({ id: 'req-b', required_task_id: TASK_4 });
      const reqC = makeRequirement({ id: 'req-c', required_task_id: TASK_5 });
      db.requirements = [reqA, reqB, reqC];
      db.rules = [makeRule({ rule_type: 'completion_policy', rule_value: 'ALL_REQUIRED' })];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.data!.is_ready).toBe(true);
      expect(result.data!.readiness_percent).toBe(100);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // C. Threshold policy
  // ═══════════════════════════════════════════════════════════════════════════

  describe('C. Threshold policy', () => {
    it('should use threshold-based readiness when THRESHOLD policy is set', async () => {
      const reqA = makeRequirement({ id: 'req-a', required_task_id: TASK_2 });
      const reqB = makeRequirement({ id: 'req-b', required_task_id: TASK_4 });
      const reqC = makeRequirement({ id: 'req-c', required_task_id: TASK_5 });
      const reqD = makeRequirement({ id: 'req-d', required_task_id: TASK_3 }); // in_progress
      const reqE = makeRequirement({ id: 'req-e', required_task_id: TASK_1 }); // not_started
      db.requirements = [reqA, reqB, reqC, reqD, reqE];
      db.rules = [
        makeRule({ rule_type: 'completion_policy', rule_value: 'THRESHOLD' }),
        makeRule({ id: 'rule-thresh', rule_type: 'readiness_threshold', rule_value: '60' }),
      ];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      // 3 of 5 completed = 60%
      expect(result.data!.readiness_percent).toBe(60);
      expect(result.data!.is_ready).toBe(true);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // D. 100% threshold
  // ═══════════════════════════════════════════════════════════════════════════

  describe('D. 100% threshold', () => {
    it('should not be ready at 80% if threshold is 100', async () => {
      const reqA = makeRequirement({ id: 'req-a', required_task_id: TASK_2 });
      const reqB = makeRequirement({ id: 'req-b', required_task_id: TASK_4 });
      const reqC = makeRequirement({ id: 'req-c', required_task_id: TASK_5 });
      const reqD = makeRequirement({ id: 'req-d', required_task_id: TASK_1 }); // not_started
      const reqE = makeRequirement({ id: 'req-e', required_task_id: TASK_3 }); // in_progress
      db.requirements = [reqA, reqB, reqC, reqD, reqE];
      db.rules = [
        makeRule({ rule_type: 'completion_policy', rule_value: 'THRESHOLD' }),
        makeRule({ id: 'rule-thresh', rule_type: 'readiness_threshold', rule_value: '100' }),
      ];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.data!.readiness_percent).toBe(60);
      expect(result.data!.is_ready).toBe(false);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // E. 80% threshold
  // ═══════════════════════════════════════════════════════════════════════════

  describe('E. 80% threshold', () => {
    it('should be ready at 80% if threshold is 80', async () => {
      const reqA = makeRequirement({ id: 'req-a', required_task_id: TASK_2 });
      const reqB = makeRequirement({ id: 'req-b', required_task_id: TASK_4 });
      const reqC = makeRequirement({ id: 'req-c', required_task_id: TASK_5 });
      const reqD = makeRequirement({ id: 'req-d', required_task_id: TASK_1 }); // not_started
      // 4 reqs: 3 completed = 75% — not ready
      db.requirements = [reqA, reqB, reqC, reqD];
      db.rules = [
        makeRule({ rule_type: 'completion_policy', rule_value: 'THRESHOLD' }),
        makeRule({ id: 'rule-thresh', rule_type: 'readiness_threshold', rule_value: '80' }),
      ];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.data!.readiness_percent).toBe(75);
      expect(result.data!.is_ready).toBe(false);
    });

    it('should be ready at 80% when 4/5 completed = 80%', async () => {
      const reqA = makeRequirement({ id: 'req-a', required_task_id: TASK_2 });
      const reqB = makeRequirement({ id: 'req-b', required_task_id: TASK_4 });
      const reqC = makeRequirement({ id: 'req-c', required_task_id: TASK_5 });
      const reqD = makeRequirement({ id: 'req-d', required_task_id: TASK_1 }); // not_started
      const reqE = makeRequirement({ id: 'req-e', required_task_id: TASK_3 }); // in_progress
      // 5 reqs: TASK_2, TASK_4, TASK_5 completed = 3/5 = 60%... need different setup
      // Let's add another completed task
      db.tasks.push({ id: 'task-6', company_id: COMPANY_A, project_id: PROJECT_1, is_milestone: 0, status: 'completed', sort_order: 8, sequence_no: 8 });
      const reqF = makeRequirement({ id: 'req-f', required_task_id: 'task-6' });
      db.requirements = [reqA, reqB, reqC, reqF, reqE]; // 4 completed, 1 in_progress = 80%
      db.rules = [
        makeRule({ rule_type: 'completion_policy', rule_value: 'THRESHOLD' }),
        makeRule({ id: 'rule-thresh', rule_type: 'readiness_threshold', rule_value: '80' }),
      ];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.data!.readiness_percent).toBe(80);
      expect(result.data!.is_ready).toBe(true);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // F. Weighted requirements
  // ═══════════════════════════════════════════════════════════════════════════

  describe('F. Weighted requirements', () => {
    it('should calculate readiness using configured weights', async () => {
      const reqA = makeRequirement({ id: 'req-a', required_task_id: TASK_2 }); // completed, weight 1
      const reqB = makeRequirement({ id: 'req-b', required_task_id: TASK_3 }); // in_progress, weight 2
      const reqC = makeRequirement({ id: 'req-c', required_task_id: TASK_1 }); // not_started, weight 1
      db.requirements = [reqA, reqB, reqC];
      db.rules = [
        makeRule({ id: 'rw-b', rule_type: 'requirement_weight', rule_value: '2', requirement_id: 'req-b' }),
      ];
      // Total weight = 1 + 2 + 1 = 4
      // Satisfied weight = 1 (TASK_2)
      // Readiness = 1/4 * 100 = 25%

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.data!.readiness_percent).toBe(25);
      expect(result.data!.is_ready).toBe(false);
    });

    it('should calculate 75% with weights: A=1✓ B=2✓ C=1✗', async () => {
      const reqA = makeRequirement({ id: 'req-a', required_task_id: TASK_2 }); // completed, weight 1
      const reqB = makeRequirement({ id: 'req-b', required_task_id: TASK_4 }); // completed, weight 2
      const reqC = makeRequirement({ id: 'req-c', required_task_id: TASK_1 }); // not_started, weight 1
      db.requirements = [reqA, reqB, reqC];
      db.rules = [
        makeRule({ id: 'rw-b', rule_type: 'requirement_weight', rule_value: '2', requirement_id: 'req-b' }),
      ];
      // Total weight = 1 + 2 + 1 = 4
      // Satisfied weight = 1 + 2 = 3
      // Readiness = 3/4 * 100 = 75%

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.data!.readiness_percent).toBe(75);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // G. Mixed weights
  // ═══════════════════════════════════════════════════════════════════════════

  describe('G. Mixed weights', () => {
    it('should handle multiple custom weights correctly', async () => {
      const reqA = makeRequirement({ id: 'req-a', required_task_id: TASK_2 }); // completed, weight 3
      const reqB = makeRequirement({ id: 'req-b', required_task_id: TASK_4 }); // completed, weight 2
      const reqC = makeRequirement({ id: 'req-c', required_task_id: TASK_1 }); // not_started, weight 5
      db.requirements = [reqA, reqB, reqC];
      db.rules = [
        makeRule({ id: 'rw-a', rule_type: 'requirement_weight', rule_value: '3', requirement_id: 'req-a' }),
        makeRule({ id: 'rw-b', rule_type: 'requirement_weight', rule_value: '2', requirement_id: 'req-b' }),
        makeRule({ id: 'rw-c', rule_type: 'requirement_weight', rule_value: '5', requirement_id: 'req-c' }),
      ];
      // Total weight = 3 + 2 + 5 = 10
      // Satisfied weight = 3 + 2 = 5
      // Readiness = 5/10 * 100 = 50%

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.data!.readiness_percent).toBe(50);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // H. Optional requirements default behavior
  // ═══════════════════════════════════════════════════════════════════════════

  describe('H. Optional requirements default behavior', () => {
    it('should exclude optional requirements from readiness percentage by default', async () => {
      const reqA = makeRequirement({ id: 'req-a', required_task_id: TASK_2, requirement_type: 'required' }); // completed
      const reqB = makeRequirement({ id: 'req-b', required_task_id: TASK_1, requirement_type: 'optional' }); // not_started
      db.requirements = [reqA, reqB];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.data!.readiness_percent).toBe(100); // Only required contributes
      expect(result.data!.is_ready).toBe(true);
      expect(result.data!.optional_total).toBe(1);
      expect(result.data!.optional_completed).toBe(0);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // I. Optional requirements under custom policy (INCLUDE_IN_PERCENTAGE)
  // ═══════════════════════════════════════════════════════════════════════════

  describe('I. Optional requirements under custom policy', () => {
    it('should include optional requirements in readiness percentage when configured', async () => {
      const reqA = makeRequirement({ id: 'req-a', required_task_id: TASK_2, requirement_type: 'required' }); // completed
      const reqB = makeRequirement({ id: 'req-b', required_task_id: TASK_1, requirement_type: 'optional' }); // not_started
      db.requirements = [reqA, reqB];
      db.rules = [
        makeRule({ rule_type: 'optional_behavior', rule_value: 'INCLUDE_IN_PERCENTAGE' }),
      ];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      // Both contribute: 1 satisfied out of 2 = 50%
      expect(result.data!.readiness_percent).toBe(50);
      // Under ALL_REQUIRED policy, only required block readiness
      // 1 required, 1 completed → is_ready depends on all required being satisfied
      expect(result.data!.required_completed).toBe(1);
      expect(result.data!.required_remaining).toBe(0);
      expect(result.data!.is_ready).toBe(true);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // J. completed criterion
  // ═══════════════════════════════════════════════════════════════════════════

  describe('J. completed criterion', () => {
    it('should evaluate completed criterion correctly', () => {
      const req: MilestoneReadinessRequirement = {
        id: 'req-1', company_id: COMPANY_A, project_id: PROJECT_1,
        milestone_task_id: MILESTONE_1, required_task_id: TASK_1,
        requirement_type: 'required', completion_criteria: 'completed',
        sort_order: 0, notes: null, is_active: 1,
        created_by: USER_1, updated_by: USER_1,
        created_at: '2026-08-12', updated_at: '2026-08-12',
      };

      const taskStatusMap = new Map<string, RequirementExecutionState>();
      taskStatusMap.set(TASK_1, 'completed');

      const result = evaluateRequirement(req, taskStatusMap, new Map(), new Map());
      expect(result.is_satisfied).toBe(true);
    });

    it('should fail when task is in_progress for completed criterion', () => {
      const req: MilestoneReadinessRequirement = {
        id: 'req-1', company_id: COMPANY_A, project_id: PROJECT_1,
        milestone_task_id: MILESTONE_1, required_task_id: TASK_1,
        requirement_type: 'required', completion_criteria: 'completed',
        sort_order: 0, notes: null, is_active: 1,
        created_by: USER_1, updated_by: USER_1,
        created_at: '2026-08-12', updated_at: '2026-08-12',
      };

      const taskStatusMap = new Map<string, RequirementExecutionState>();
      taskStatusMap.set(TASK_1, 'in_progress');

      const result = evaluateRequirement(req, taskStatusMap, new Map(), new Map());
      expect(result.is_satisfied).toBe(false);
      expect(result.reason).toContain('in_progress');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // K. approved criterion
  // ═══════════════════════════════════════════════════════════════════════════

  describe('K. approved criterion', () => {
    it('should evaluate approved criterion correctly', () => {
      const req: MilestoneReadinessRequirement = {
        id: 'req-1', company_id: COMPANY_A, project_id: PROJECT_1,
        milestone_task_id: MILESTONE_1, required_task_id: TASK_1,
        requirement_type: 'required', completion_criteria: 'approved',
        sort_order: 0, notes: null, is_active: 1,
        created_by: USER_1, updated_by: USER_1,
        created_at: '2026-08-12', updated_at: '2026-08-12',
      };

      const taskStatusMap = new Map<string, RequirementExecutionState>();
      taskStatusMap.set(TASK_1, 'completed');
      const approvalMap = new Map<string, string>();
      approvalMap.set(TASK_1, 'approved');

      const result = evaluateRequirement(req, taskStatusMap, approvalMap, new Map());
      expect(result.is_satisfied).toBe(true);
    });

    it('should fail when approval status is pending', () => {
      const req: MilestoneReadinessRequirement = {
        id: 'req-1', company_id: COMPANY_A, project_id: PROJECT_1,
        milestone_task_id: MILESTONE_1, required_task_id: TASK_1,
        requirement_type: 'required', completion_criteria: 'approved',
        sort_order: 0, notes: null, is_active: 1,
        created_by: USER_1, updated_by: USER_1,
        created_at: '2026-08-12', updated_at: '2026-08-12',
      };

      const taskStatusMap = new Map<string, RequirementExecutionState>();
      taskStatusMap.set(TASK_1, 'completed');
      const approvalMap = new Map<string, string>();
      approvalMap.set(TASK_1, 'pending');

      const result = evaluateRequirement(req, taskStatusMap, approvalMap, new Map());
      expect(result.is_satisfied).toBe(false);
      expect(result.reason).toContain('pending');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // L. evidence_submitted criterion
  // ═══════════════════════════════════════════════════════════════════════════

  describe('L. evidence_submitted criterion', () => {
    it('should evaluate evidence_submitted criterion correctly', () => {
      const req: MilestoneReadinessRequirement = {
        id: 'req-1', company_id: COMPANY_A, project_id: PROJECT_1,
        milestone_task_id: MILESTONE_1, required_task_id: TASK_1,
        requirement_type: 'required', completion_criteria: 'evidence_submitted',
        sort_order: 0, notes: null, is_active: 1,
        created_by: USER_1, updated_by: USER_1,
        created_at: '2026-08-12', updated_at: '2026-08-12',
      };

      const taskStatusMap = new Map<string, RequirementExecutionState>();
      taskStatusMap.set(TASK_1, 'completed');
      const evidenceMap = new Map<string, boolean>();
      evidenceMap.set(TASK_1, true);

      const result = evaluateRequirement(req, taskStatusMap, new Map(), evidenceMap);
      expect(result.is_satisfied).toBe(true);
    });

    it('should fail when evidence not fully submitted', () => {
      const req: MilestoneReadinessRequirement = {
        id: 'req-1', company_id: COMPANY_A, project_id: PROJECT_1,
        milestone_task_id: MILESTONE_1, required_task_id: TASK_1,
        requirement_type: 'required', completion_criteria: 'evidence_submitted',
        sort_order: 0, notes: null, is_active: 1,
        created_by: USER_1, updated_by: USER_1,
        created_at: '2026-08-12', updated_at: '2026-08-12',
      };

      const taskStatusMap = new Map<string, RequirementExecutionState>();
      taskStatusMap.set(TASK_1, 'completed');
      const evidenceMap = new Map<string, boolean>();
      evidenceMap.set(TASK_1, false);

      const result = evaluateRequirement(req, taskStatusMap, new Map(), evidenceMap);
      expect(result.is_satisfied).toBe(false);
      expect(result.reason).toContain('evidence has not been fully submitted');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // M. No evidence records behavior
  // ═══════════════════════════════════════════════════════════════════════════

  describe('M. No evidence records behavior', () => {
    it('should be not satisfied when no evidence records exist (default)', () => {
      const req: MilestoneReadinessRequirement = {
        id: 'req-1', company_id: COMPANY_A, project_id: PROJECT_1,
        milestone_task_id: MILESTONE_1, required_task_id: TASK_1,
        requirement_type: 'required', completion_criteria: 'evidence_submitted',
        sort_order: 0, notes: null, is_active: 1,
        created_by: USER_1, updated_by: USER_1,
        created_at: '2026-08-12', updated_at: '2026-08-12',
      };

      const taskStatusMap = new Map<string, RequirementExecutionState>();
      taskStatusMap.set(TASK_1, 'completed');
      const evidenceMap = new Map<string, boolean>(); // no entry for TASK_1

      const result = evaluateRequirement(req, taskStatusMap, new Map(), evidenceMap);
      expect(result.is_satisfied).toBe(false);
      expect(result.reason).toContain('No evidence requirements found');
    });

    it('should be satisfied when no evidence records exist with SATISFIED_WHEN_EMPTY rule', () => {
      const req: MilestoneReadinessRequirement = {
        id: 'req-1', company_id: COMPANY_A, project_id: PROJECT_1,
        milestone_task_id: MILESTONE_1, required_task_id: TASK_1,
        requirement_type: 'required', completion_criteria: 'evidence_submitted',
        sort_order: 0, notes: null, is_active: 1,
        created_by: USER_1, updated_by: USER_1,
        created_at: '2026-08-12', updated_at: '2026-08-12',
      };

      const taskStatusMap = new Map<string, RequirementExecutionState>();
      taskStatusMap.set(TASK_1, 'completed');
      const evidenceMap = new Map<string, boolean>(); // no entry for TASK_1

      const rules: EffectiveReadinessRules = {
        ...DEFAULT_EFFECTIVE_RULES,
        evidence_behavior: 'SATISFIED_WHEN_EMPTY',
        requirement_weights: new Map(),
      };

      const result = evaluateRequirement(req, taskStatusMap, new Map(), evidenceMap, rules);
      expect(result.is_satisfied).toBe(true);
    });

    it('should apply evidence_behavior rule via engine integration', async () => {
      const reqA = makeRequirement({ id: 'req-a', required_task_id: TASK_2, completion_criteria: 'evidence_submitted' });
      db.requirements = [reqA];
      // No evidence records for TASK_2 → default = not satisfied
      db.rules = [
        makeRule({ rule_type: 'evidence_behavior', rule_value: 'SATISFIED_WHEN_EMPTY' }),
      ];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.data!.required_completed).toBe(1); // satisfied because SATISFIED_WHEN_EMPTY
      expect(result.data!.is_ready).toBe(true);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // N. Inactive rules ignored
  // ═══════════════════════════════════════════════════════════════════════════

  describe('N. Inactive rules ignored', () => {
    it('should ignore inactive rules during resolution', async () => {
      const reqA = makeRequirement({ id: 'req-a', required_task_id: TASK_2 });
      const reqB = makeRequirement({ id: 'req-b', required_task_id: TASK_3 });
      db.requirements = [reqA, reqB];
      // Inactive threshold rule should be ignored
      db.rules = [
        makeRule({ rule_type: 'completion_policy', rule_value: 'THRESHOLD', is_active: 0 }),
        makeRule({ id: 'rule-thresh', rule_type: 'readiness_threshold', rule_value: '50', is_active: 0 }),
      ];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      // Without active rules, defaults apply: ALL_REQUIRED
      expect(result.data!.is_ready).toBe(false); // TASK_3 is not completed
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // O. Inactive requirements ignored
  // ═══════════════════════════════════════════════════════════════════════════

  describe('O. Inactive requirements ignored', () => {
    it('should ignore inactive requirements in readiness calculation', async () => {
      const reqA = makeRequirement({ id: 'req-a', required_task_id: TASK_2 }); // completed, active
      const reqB = makeRequirement({ id: 'req-b', required_task_id: TASK_1, is_active: 0 }); // not_started, inactive
      db.requirements = [reqA, reqB];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      // Only active requirements matter
      expect(result.data!.required_total).toBe(1);
      expect(result.data!.required_completed).toBe(1);
      expect(result.data!.is_ready).toBe(true);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // P. Company isolation
  // ═══════════════════════════════════════════════════════════════════════════

  describe('P. Company isolation', () => {
    it('should not see rules from other companies', async () => {
      const reqA = makeRequirement({ id: 'req-a', required_task_id: TASK_2 });
      const reqB = makeRequirement({ id: 'req-b', required_task_id: TASK_3 });
      db.requirements = [reqA, reqB];
      // Rule from COMPANY_B should be invisible to COMPANY_A
      db.rules = [
        makeRule({ company_id: COMPANY_B, rule_type: 'completion_policy', rule_value: 'THRESHOLD' }),
        makeRule({ company_id: COMPANY_B, id: 'rule-thresh-b', rule_type: 'readiness_threshold', rule_value: '50' }),
      ];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      // No rules found for COMPANY_A → defaults → ALL_REQUIRED
      expect(result.data!.is_ready).toBe(false); // TASK_3 not completed
    });

    it('should reject rule creation for non-existing project in company', async () => {
      const result = await createRule(db as any, COMPANY_A, {
        project_id: 'project-b', // belongs to COMPANY_B
        rule_type: 'completion_policy',
        rule_value: 'THRESHOLD',
      }, USER_1, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.error).toContain('Project not found');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // Q. Project isolation
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Q. Project isolation', () => {
    it('should not apply project-level rules from another project', async () => {
      const reqA = makeRequirement({ id: 'req-a', required_task_id: TASK_2 });
      const reqB = makeRequirement({ id: 'req-b', required_task_id: TASK_3 });
      db.requirements = [reqA, reqB];
      // Rules for PROJECT_2 should not affect PROJECT_1
      db.rules = [
        makeRule({ project_id: PROJECT_2, milestone_task_id: null, rule_type: 'completion_policy', rule_value: 'THRESHOLD' }),
        makeRule({ project_id: PROJECT_2, milestone_task_id: null, id: 'rule-thresh-p2', rule_type: 'readiness_threshold', rule_value: '50' }),
      ];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      // No rules for PROJECT_1 → defaults → ALL_REQUIRED
      expect(result.data!.is_ready).toBe(false);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // R. Milestone isolation
  // ═══════════════════════════════════════════════════════════════════════════

  describe('R. Milestone isolation', () => {
    it('should not apply milestone-specific rules from another milestone', async () => {
      const reqA = makeRequirement({ id: 'req-a', required_task_id: TASK_2 });
      const reqB = makeRequirement({ id: 'req-b', required_task_id: TASK_3 });
      db.requirements = [reqA, reqB];
      // Rules for MILESTONE_2 should not affect MILESTONE_1
      db.rules = [
        makeRule({ milestone_task_id: MILESTONE_2, rule_type: 'completion_policy', rule_value: 'THRESHOLD' }),
        makeRule({ milestone_task_id: MILESTONE_2, id: 'rule-thresh-m2', rule_type: 'readiness_threshold', rule_value: '50' }),
      ];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      // No rules for MILESTONE_1 → defaults → ALL_REQUIRED
      expect(result.data!.is_ready).toBe(false);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // S. Duplicate rules
  // ═══════════════════════════════════════════════════════════════════════════

  describe('S. Duplicate rules', () => {
    it('should prevent duplicate rules at the same scope', async () => {
      // Create first rule
      const result1 = await createRule(db as any, COMPANY_A, {
        project_id: PROJECT_1,
        milestone_task_id: MILESTONE_1,
        rule_type: 'completion_policy',
        rule_value: 'ALL_REQUIRED',
      }, USER_1, USER_EMAIL);
      expect(result1.success).toBe(true);

      // Try to create duplicate
      const result2 = await createRule(db as any, COMPANY_A, {
        project_id: PROJECT_1,
        milestone_task_id: MILESTONE_1,
        rule_type: 'completion_policy',
        rule_value: 'THRESHOLD',
      }, USER_1, USER_EMAIL);
      expect(result2.success).toBe(false);
      expect(result2.error).toContain('already exists');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // T. Invalid rule types
  // ═══════════════════════════════════════════════════════════════════════════

  describe('T. Invalid rule types', () => {
    it('should reject invalid rule_type', async () => {
      const result = await createRule(db as any, COMPANY_A, {
        project_id: PROJECT_1,
        rule_type: 'invalid_type' as any,
        rule_value: 'something',
      }, USER_1, USER_EMAIL);
      expect(result.success).toBe(false);
      expect(result.error).toContain('Must be one of');
    });

    it('should reject empty rule_type', async () => {
      const result = await createRule(db as any, COMPANY_A, {
        project_id: PROJECT_1,
        rule_type: '' as any,
        rule_value: 'something',
      }, USER_1, USER_EMAIL);
      expect(result.success).toBe(false);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // U. Invalid configuration
  // ═══════════════════════════════════════════════════════════════════════════

  describe('U. Invalid configuration', () => {
    it('should reject invalid completion_policy value', async () => {
      const result = await createRule(db as any, COMPANY_A, {
        project_id: PROJECT_1,
        rule_type: 'completion_policy',
        rule_value: 'INVALID_POLICY',
      }, USER_1, USER_EMAIL);
      expect(result.success).toBe(false);
      expect(result.error).toContain('ALL_REQUIRED');
    });

    it('should reject readiness_threshold > 100', async () => {
      const result = await createRule(db as any, COMPANY_A, {
        project_id: PROJECT_1,
        rule_type: 'readiness_threshold',
        rule_value: '150',
      }, USER_1, USER_EMAIL);
      expect(result.success).toBe(false);
      expect(result.error).toContain('between 0 and 100');
    });

    it('should reject readiness_threshold < 0', async () => {
      const result = await createRule(db as any, COMPANY_A, {
        project_id: PROJECT_1,
        rule_type: 'readiness_threshold',
        rule_value: '-10',
      }, USER_1, USER_EMAIL);
      expect(result.success).toBe(false);
    });

    it('should reject non-numeric readiness_threshold', async () => {
      const result = await createRule(db as any, COMPANY_A, {
        project_id: PROJECT_1,
        rule_type: 'readiness_threshold',
        rule_value: 'abc',
      }, USER_1, USER_EMAIL);
      expect(result.success).toBe(false);
    });

    it('should reject requirement_weight <= 0', async () => {
      const result = await createRule(db as any, COMPANY_A, {
        project_id: PROJECT_1,
        rule_type: 'requirement_weight',
        rule_value: '0',
        requirement_id: 'req-a',
      }, USER_1, USER_EMAIL);
      expect(result.success).toBe(false);
      expect(result.error).toContain('positive number');
    });

    it('should reject requirement_weight without requirement_id', async () => {
      const result = await createRule(db as any, COMPANY_A, {
        project_id: PROJECT_1,
        rule_type: 'requirement_weight',
        rule_value: '2',
      }, USER_1, USER_EMAIL);
      expect(result.success).toBe(false);
      expect(result.error).toContain('requirement_id');
    });

    it('should reject invalid optional_behavior value', async () => {
      const result = await createRule(db as any, COMPANY_A, {
        project_id: PROJECT_1,
        rule_type: 'optional_behavior',
        rule_value: 'INVALID',
      }, USER_1, USER_EMAIL);
      expect(result.success).toBe(false);
      expect(result.error).toContain('EXCLUDE');
    });

    it('should reject invalid evidence_behavior value', async () => {
      const result = await createRule(db as any, COMPANY_A, {
        project_id: PROJECT_1,
        rule_type: 'evidence_behavior',
        rule_value: 'INVALID',
      }, USER_1, USER_EMAIL);
      expect(result.success).toBe(false);
      expect(result.error).toContain('NOT_SATISFIED');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // V. Rule precedence (scope hierarchy)
  // ═══════════════════════════════════════════════════════════════════════════

  describe('V. Rule precedence (scope hierarchy)', () => {
    it('should prefer milestone-specific rule over project-level rule', async () => {
      const reqA = makeRequirement({ id: 'req-a', required_task_id: TASK_2 });
      const reqB = makeRequirement({ id: 'req-b', required_task_id: TASK_4 });
      const reqC = makeRequirement({ id: 'req-c', required_task_id: TASK_3 }); // in_progress
      db.requirements = [reqA, reqB, reqC];
      db.rules = [
        // Project-level: 50% threshold
        makeRule({ id: 'r-proj', project_id: PROJECT_1, milestone_task_id: null, rule_type: 'readiness_threshold', rule_value: '50' }),
        makeRule({ id: 'r-proj-pol', project_id: PROJECT_1, milestone_task_id: null, rule_type: 'completion_policy', rule_value: 'THRESHOLD' }),
        // Milestone-specific: 100% threshold (overrides project-level)
        makeRule({ id: 'r-ms', project_id: PROJECT_1, milestone_task_id: MILESTONE_1, rule_type: 'readiness_threshold', rule_value: '100' }),
      ];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      // 2/3 completed = 66.67% — with threshold 100, not ready
      expect(result.data!.is_ready).toBe(false);
    });

    it('should prefer project-level rule over company-wide rule', async () => {
      const reqA = makeRequirement({ id: 'req-a', required_task_id: TASK_2 });
      const reqB = makeRequirement({ id: 'req-b', required_task_id: TASK_4 });
      const reqC = makeRequirement({ id: 'req-c', required_task_id: TASK_3 }); // in_progress
      db.requirements = [reqA, reqB, reqC];
      db.rules = [
        // Company-wide: ALL_REQUIRED
        makeRule({ id: 'r-co', project_id: null, milestone_task_id: null, rule_type: 'completion_policy', rule_value: 'ALL_REQUIRED' }),
        // Project-level: THRESHOLD with 60%
        makeRule({ id: 'r-proj', project_id: PROJECT_1, milestone_task_id: null, rule_type: 'completion_policy', rule_value: 'THRESHOLD' }),
        makeRule({ id: 'r-proj-thresh', project_id: PROJECT_1, milestone_task_id: null, rule_type: 'readiness_threshold', rule_value: '60' }),
      ];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      // 2/3 = 66.67% >= 60% threshold → ready
      expect(result.data!.is_ready).toBe(true);
    });

    it('should use resolveEffectiveRules to show hierarchy correctly', async () => {
      db.rules = [
        makeRule({ id: 'r-co', project_id: null, milestone_task_id: null, rule_type: 'completion_policy', rule_value: 'ALL_REQUIRED' }),
        makeRule({ id: 'r-proj', project_id: PROJECT_1, milestone_task_id: null, rule_type: 'completion_policy', rule_value: 'THRESHOLD' }),
        makeRule({ id: 'r-ms', project_id: PROJECT_1, milestone_task_id: MILESTONE_1, rule_type: 'readiness_threshold', rule_value: '80' }),
        makeRule({ id: 'r-co-thresh', project_id: null, milestone_task_id: null, rule_type: 'readiness_threshold', rule_value: '50' }),
      ];

      const effective = await resolveEffectiveRules(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      // completion_policy: project-level wins over company-wide → THRESHOLD
      expect(effective.completion_policy).toBe('THRESHOLD');
      // readiness_threshold: milestone-specific wins over company-wide → 80
      expect(effective.readiness_threshold).toBe(80);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // W. Deterministic repeated calculations
  // ═══════════════════════════════════════════════════════════════════════════

  describe('W. Deterministic repeated calculations', () => {
    it('should produce identical results on repeated calls', async () => {
      const reqA = makeRequirement({ id: 'req-a', required_task_id: TASK_2 });
      const reqB = makeRequirement({ id: 'req-b', required_task_id: TASK_3 });
      db.requirements = [reqA, reqB];
      db.rules = [
        makeRule({ rule_type: 'completion_policy', rule_value: 'THRESHOLD' }),
        makeRule({ id: 'rt', rule_type: 'readiness_threshold', rule_value: '50' }),
      ];

      const result1 = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      const result2 = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);

      expect(result1.data!.readiness_percent).toBe(result2.data!.readiness_percent);
      expect(result1.data!.is_ready).toBe(result2.data!.is_ready);
      expect(result1.data!.required_completed).toBe(result2.data!.required_completed);
      expect(result1.data!.blocking_requirements.length).toBe(result2.data!.blocking_requirements.length);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // X. Blocking requirement accuracy
  // ═══════════════════════════════════════════════════════════════════════════

  describe('X. Blocking requirement accuracy', () => {
    it('should accurately identify all blocking requirements', async () => {
      const reqA = makeRequirement({ id: 'req-a', required_task_id: TASK_2 }); // completed
      const reqB = makeRequirement({ id: 'req-b', required_task_id: TASK_1 }); // not_started
      const reqC = makeRequirement({ id: 'req-c', required_task_id: TASK_3 }); // in_progress
      db.requirements = [reqA, reqB, reqC];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.data!.blocking_requirements).toHaveLength(2);

      const blockerIds = result.data!.blocking_requirements.map(b => b.required_task_id);
      expect(blockerIds).toContain(TASK_1);
      expect(blockerIds).toContain(TASK_3);

      // Each blocker should have explanation
      for (const blocker of result.data!.blocking_requirements) {
        expect(blocker.reason_not_satisfied).toBeTruthy();
        expect(blocker.current_execution_state).toBeTruthy();
        expect(blocker.completion_criteria).toBe('completed');
      }
    });

    it('should report correct execution state in blockers', async () => {
      const reqA = makeRequirement({ id: 'req-a', required_task_id: TASK_1 }); // not_started
      db.requirements = [reqA];

      const result = await calculateMilestoneReadiness(db as any, COMPANY_A, PROJECT_1, MILESTONE_1);
      expect(result.data!.blocking_requirements[0].current_execution_state).toBe('not_started');
      expect(result.data!.blocking_requirements[0].reason_not_satisfied).toContain('not_started');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // Y. Project-level calculation
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Y. Project-level calculation', () => {
    it('should calculate readiness for all milestones in a project', async () => {
      // Milestone 1 requirements
      const reqA = makeRequirement({ id: 'req-a', milestone_task_id: MILESTONE_1, required_task_id: TASK_2 }); // completed
      const reqB = makeRequirement({ id: 'req-b', milestone_task_id: MILESTONE_1, required_task_id: TASK_1 }); // not_started
      // Milestone 2 requirements
      const reqC = makeRequirement({ id: 'req-c', milestone_task_id: MILESTONE_2, required_task_id: TASK_4 }); // completed
      const reqD = makeRequirement({ id: 'req-d', milestone_task_id: MILESTONE_2, required_task_id: TASK_5 }); // completed
      db.requirements = [reqA, reqB, reqC, reqD];

      const result = await calculateProjectMilestoneReadiness(db as any, COMPANY_A, PROJECT_1);
      expect(result.success).toBe(true);
      expect(result.data!.milestones).toHaveLength(2);
      expect(result.data!.summary.total_milestones).toBe(2);
      expect(result.data!.summary.ready_milestones).toBe(1); // MILESTONE_2 is ready
      expect(result.data!.summary.not_ready_milestones).toBe(1); // MILESTONE_1 is not
    });

    it('should apply rules per-milestone in project-level calculation', async () => {
      const reqA = makeRequirement({ id: 'req-a', milestone_task_id: MILESTONE_1, required_task_id: TASK_2 }); // completed
      const reqB = makeRequirement({ id: 'req-b', milestone_task_id: MILESTONE_1, required_task_id: TASK_3 }); // in_progress
      const reqC = makeRequirement({ id: 'req-c', milestone_task_id: MILESTONE_2, required_task_id: TASK_4 }); // completed
      const reqD = makeRequirement({ id: 'req-d', milestone_task_id: MILESTONE_2, required_task_id: TASK_3 }); // in_progress
      db.requirements = [reqA, reqB, reqC, reqD];

      // MILESTONE_1: THRESHOLD 50% → ready at 50%
      db.rules = [
        makeRule({ id: 'r1', milestone_task_id: MILESTONE_1, rule_type: 'completion_policy', rule_value: 'THRESHOLD' }),
        makeRule({ id: 'r2', milestone_task_id: MILESTONE_1, rule_type: 'readiness_threshold', rule_value: '50' }),
        // MILESTONE_2: defaults (ALL_REQUIRED) → not ready
      ];

      const result = await calculateProjectMilestoneReadiness(db as any, COMPANY_A, PROJECT_1);
      const m1 = result.data!.milestones.find(m => m.milestone_id === MILESTONE_1)!;
      const m2 = result.data!.milestones.find(m => m.milestone_id === MILESTONE_2)!;

      expect(m1.is_ready).toBe(true); // 50% >= 50% threshold
      expect(m2.is_ready).toBe(false); // ALL_REQUIRED, TASK_3 not completed
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // Z. No N+1 behavior
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Z. No N+1 behavior', () => {
    it('should not make excessive queries for project-level calculation', async () => {
      // Create many requirements across multiple milestones
      const reqs: MockRequirement[] = [];
      for (let i = 0; i < 5; i++) {
        reqs.push(makeRequirement({
          id: `req-m1-${i}`,
          milestone_task_id: MILESTONE_1,
          required_task_id: i < 3 ? TASK_2 : TASK_1,
        }));
      }
      for (let i = 0; i < 5; i++) {
        reqs.push(makeRequirement({
          id: `req-m2-${i}`,
          milestone_task_id: MILESTONE_2,
          required_task_id: i < 3 ? TASK_4 : TASK_5,
        }));
      }
      db.requirements = reqs;
      db.rules = [
        makeRule({ id: 'r1', project_id: PROJECT_1, milestone_task_id: null, rule_type: 'completion_policy', rule_value: 'THRESHOLD' }),
        makeRule({ id: 'r2', project_id: PROJECT_1, milestone_task_id: null, rule_type: 'readiness_threshold', rule_value: '60' }),
      ];

      db.queryCount = 0;
      const result = await calculateProjectMilestoneReadiness(db as any, COMPANY_A, PROJECT_1);
      expect(result.success).toBe(true);

      // Should NOT have one query per milestone or per requirement.
      // Expected pattern: project validation (1) + milestone tasks (1) + all requirements (1)
      // + batch rules (1) + batch task statuses (1) = ~5 queries minimum
      // Plus potential approval/evidence batch queries if criteria require them.
      // Should NOT be > 10 queries for 2 milestones with 10 requirements.
      expect(db.queryCount).toBeLessThan(10);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // Additional: Pure function tests for applyRulesAndComputeReadiness
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Pure function: applyRulesAndComputeReadiness', () => {
    it('should compute weighted readiness correctly', () => {
      const evaluatedReqs: EvaluatedRequirement[] = [
        { requirement_id: 'req-a', required_task_id: TASK_1, requirement_type: 'required', completion_criteria: 'completed', is_satisfied: true, current_execution_state: 'completed' },
        { requirement_id: 'req-b', required_task_id: TASK_2, requirement_type: 'required', completion_criteria: 'completed', is_satisfied: true, current_execution_state: 'completed' },
        { requirement_id: 'req-c', required_task_id: TASK_3, requirement_type: 'required', completion_criteria: 'completed', is_satisfied: false, current_execution_state: 'in_progress', reason: 'Task not completed' },
      ];

      const requirements: MilestoneReadinessRequirement[] = evaluatedReqs.map(r => ({
        id: r.requirement_id, company_id: COMPANY_A, project_id: PROJECT_1,
        milestone_task_id: MILESTONE_1, required_task_id: r.required_task_id,
        requirement_type: r.requirement_type, completion_criteria: r.completion_criteria,
        sort_order: 0, notes: null, is_active: 1,
        created_by: USER_1, updated_by: USER_1,
        created_at: '2026-08-12', updated_at: '2026-08-12',
      }));

      const rules: EffectiveReadinessRules = {
        completion_policy: 'ALL_REQUIRED',
        readiness_threshold: 100,
        requirement_weights: new Map([['req-a', 1], ['req-b', 2], ['req-c', 1]]),
        optional_behavior: 'EXCLUDE',
        evidence_behavior: 'NOT_SATISFIED',
      };

      const result = applyRulesAndComputeReadiness(
        evaluatedReqs, requirements, rules, MILESTONE_1, PROJECT_1, '2026-08-12T00:00:00Z'
      );

      // Total weight = 1 + 2 + 1 = 4, satisfied = 1 + 2 = 3
      expect(result.readiness_percent).toBe(75);
      expect(result.is_ready).toBe(false); // ALL_REQUIRED: not all satisfied
    });

    it('should handle THRESHOLD policy in pure function', () => {
      const evaluatedReqs: EvaluatedRequirement[] = [
        { requirement_id: 'req-a', required_task_id: TASK_1, requirement_type: 'required', completion_criteria: 'completed', is_satisfied: true, current_execution_state: 'completed' },
        { requirement_id: 'req-b', required_task_id: TASK_2, requirement_type: 'required', completion_criteria: 'completed', is_satisfied: true, current_execution_state: 'completed' },
        { requirement_id: 'req-c', required_task_id: TASK_3, requirement_type: 'required', completion_criteria: 'completed', is_satisfied: false, current_execution_state: 'in_progress', reason: 'Task not completed' },
      ];

      const requirements: MilestoneReadinessRequirement[] = evaluatedReqs.map(r => ({
        id: r.requirement_id, company_id: COMPANY_A, project_id: PROJECT_1,
        milestone_task_id: MILESTONE_1, required_task_id: r.required_task_id,
        requirement_type: r.requirement_type, completion_criteria: r.completion_criteria,
        sort_order: 0, notes: null, is_active: 1,
        created_by: USER_1, updated_by: USER_1,
        created_at: '2026-08-12', updated_at: '2026-08-12',
      }));

      const rules: EffectiveReadinessRules = {
        completion_policy: 'THRESHOLD',
        readiness_threshold: 60,
        requirement_weights: new Map(),
        optional_behavior: 'EXCLUDE',
        evidence_behavior: 'NOT_SATISFIED',
      };

      const result = applyRulesAndComputeReadiness(
        evaluatedReqs, requirements, rules, MILESTONE_1, PROJECT_1, '2026-08-12T00:00:00Z'
      );

      // 2/3 = 67% (integer rounding with equal weights) >= 60% → ready
      expect(result.readiness_percent).toBe(67);
      expect(result.is_ready).toBe(true);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // Additional: Rule CRUD tests
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Rule CRUD operations', () => {
    it('should create a rule successfully', async () => {
      const result = await createRule(db as any, COMPANY_A, {
        project_id: PROJECT_1,
        milestone_task_id: MILESTONE_1,
        rule_type: 'completion_policy',
        rule_value: 'THRESHOLD',
      }, USER_1, USER_EMAIL);

      expect(result.success).toBe(true);
      expect(result.data!.rule_type).toBe('completion_policy');
      expect(result.data!.rule_value).toBe('THRESHOLD');
      expect(result.data!.is_active).toBe(1);
    });

    it('should update a rule', async () => {
      db.rules = [makeRule({ id: 'rule-1', rule_type: 'readiness_threshold', rule_value: '80' })];

      const result = await updateRule(db as any, COMPANY_A, 'rule-1', {
        rule_value: '90',
      }, USER_1, USER_EMAIL);

      expect(result.success).toBe(true);
      expect(result.data!.rule_value).toBe('90');
    });

    it('should delete (deactivate) a rule', async () => {
      db.rules = [makeRule({ id: 'rule-1' })];

      const result = await deleteRule(db as any, COMPANY_A, 'rule-1', USER_1, USER_EMAIL);
      expect(result.success).toBe(true);
      expect(db.rules[0].is_active).toBe(0);
    });

    it('should return not found for non-existent rule', async () => {
      const result = await deleteRule(db as any, COMPANY_A, 'non-existent', USER_1, USER_EMAIL);
      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('should list rules with filtering', async () => {
      db.rules = [
        makeRule({ id: 'r1', project_id: PROJECT_1, rule_type: 'completion_policy', rule_value: 'THRESHOLD' }),
        makeRule({ id: 'r2', project_id: PROJECT_1, rule_type: 'readiness_threshold', rule_value: '80' }),
        makeRule({ id: 'r3', project_id: PROJECT_2, rule_type: 'completion_policy', rule_value: 'ALL_REQUIRED' }),
      ];

      const result = await listRules(db as any, COMPANY_A, { project_id: PROJECT_1 });
      expect(result.items).toHaveLength(2);
    });

    it('should get a single rule by ID', async () => {
      db.rules = [makeRule({ id: 'rule-1', rule_type: 'readiness_threshold', rule_value: '75' })];

      const result = await getRule(db as any, COMPANY_A, 'rule-1');
      expect(result).not.toBeNull();
      expect(result!.rule_value).toBe('75');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // Additional: Batch rule resolution
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Batch rule resolution', () => {
    it('should resolve rules for multiple milestones in one call', async () => {
      db.rules = [
        makeRule({ id: 'r1', project_id: PROJECT_1, milestone_task_id: null, rule_type: 'completion_policy', rule_value: 'THRESHOLD' }),
        makeRule({ id: 'r2', project_id: PROJECT_1, milestone_task_id: MILESTONE_1, rule_type: 'readiness_threshold', rule_value: '80' }),
        makeRule({ id: 'r3', project_id: PROJECT_1, milestone_task_id: MILESTONE_2, rule_type: 'readiness_threshold', rule_value: '60' }),
      ];

      const resolved = await batchResolveEffectiveRules(db as any, COMPANY_A, PROJECT_1, [MILESTONE_1, MILESTONE_2]);

      const m1Rules = resolved.get(MILESTONE_1)!;
      const m2Rules = resolved.get(MILESTONE_2)!;

      expect(m1Rules.completion_policy).toBe('THRESHOLD');
      expect(m1Rules.readiness_threshold).toBe(80);
      expect(m2Rules.completion_policy).toBe('THRESHOLD');
      expect(m2Rules.readiness_threshold).toBe(60);
    });

    it('should return defaults for milestones with no applicable rules', async () => {
      db.rules = []; // no rules

      const resolved = await batchResolveEffectiveRules(db as any, COMPANY_A, PROJECT_1, [MILESTONE_1, MILESTONE_2]);

      const m1Rules = resolved.get(MILESTONE_1)!;
      expect(m1Rules.completion_policy).toBe('ALL_REQUIRED');
      expect(m1Rules.readiness_threshold).toBe(100);
      expect(m1Rules.optional_behavior).toBe('EXCLUDE');
      expect(m1Rules.evidence_behavior).toBe('NOT_SATISFIED');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // Additional: DEFAULT_EFFECTIVE_RULES exports
  // ═══════════════════════════════════════════════════════════════════════════

  describe('DEFAULT_EFFECTIVE_RULES', () => {
    it('should export correct defaults for backward compatibility', () => {
      expect(DEFAULT_EFFECTIVE_RULES.completion_policy).toBe('ALL_REQUIRED');
      expect(DEFAULT_EFFECTIVE_RULES.readiness_threshold).toBe(100);
      expect(DEFAULT_EFFECTIVE_RULES.optional_behavior).toBe('EXCLUDE');
      expect(DEFAULT_EFFECTIVE_RULES.evidence_behavior).toBe('NOT_SATISFIED');
      expect(DEFAULT_EFFECTIVE_RULES.requirement_weights.size).toBe(0);
    });
  });
});
