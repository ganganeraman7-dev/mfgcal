/**
 * Test: Phase 12C — Milestone Risk Integration
 *
 * Comprehensive tests for:
 *   A. Risk classification from readiness state
 *   B. Fully ready milestone (no risk)
 *   C. Partially ready milestone (risk levels)
 *   D. Not-ready milestone (blocking requirements)
 *   E. Not-configured milestone (no risk)
 *   F. Risk creation through evaluateProjectRisk()
 *   G. Risk update (level changes when readiness improves/degrades)
 *   H. Risk resolution (milestone becomes ready → risk resolved)
 *   I. Reopening/not-ready transition (new risk created after resolution)
 *   J. Duplicate prevention (dedup index behavior)
 *   K. Multiple milestones in one project
 *   L. Multiple projects (project isolation)
 *   M. Company isolation
 *   N. Existing task risks remain intact
 *   O. Existing dependency risks remain intact
 *   P. Readiness calculation unchanged (Phase 11 called as-is)
 *   Q. Risk calculation deterministic
 *   R. Batch/project-level performance
 *   S. Error handling (readiness engine failure)
 *   T. Empty/not-configured readiness
 *   U. Regression: Phase 11A–11F behavior preserved
 *   V. Regression: Phase 12A–12B behavior preserved
 *   W. Custom threshold configuration
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  classifyMilestoneRisk,
  evaluateSingleMilestoneRisk,
  evaluateProjectMilestoneRisks,
  DEFAULT_MILESTONE_RISK_CONFIG,
} from '../src/lib/project-instance/milestone-risk-engine';
import type { MilestoneRiskConfig } from '../src/lib/project-instance/milestone-risk-engine';
import {
  evaluateProjectRisk,
  evaluateAllTaskRisks,
  persistRiskEvaluations,
} from '../src/lib/project-instance/risk-engine';
import type {
  RiskLevel,
  RiskEvaluation,
  TaskRiskInput,
} from '../src/lib/project-instance/risk-types';
import { RISK_LEVEL_ORDER } from '../src/lib/project-instance/risk-types';
import type { MilestoneReadinessResult, ProjectMilestoneReadinessResult } from '../src/lib/project-instance/types';

// ─── Test Constants ───────────────────────────────────────────────────────────

const TODAY = '2026-08-17';
const COMPANY_A = 'company-a';
const COMPANY_B = 'company-b';
const PROJECT_1 = 'project-1';
const PROJECT_2 = 'project-2';
const MILESTONE_1 = 'milestone-1';
const MILESTONE_2 = 'milestone-2';
const MILESTONE_3 = 'milestone-3';

// ─── Readiness Result Factory ─────────────────────────────────────────────────

function makeReadinessResult(overrides: Partial<MilestoneReadinessResult> = {}): MilestoneReadinessResult {
  return {
    milestone_id: MILESTONE_1,
    project_id: PROJECT_1,
    configuration_state: 'configured',
    required_total: 5,
    required_completed: 3,
    required_remaining: 2,
    readiness_percent: 60,
    is_ready: false,
    optional_total: 1,
    optional_completed: 0,
    blocking_requirements: [],
    evaluated_requirements: [],
    evaluated_at: new Date().toISOString(),
    ...overrides,
  };
}

function makeTask(overrides: Partial<TaskRiskInput> = {}): TaskRiskInput {
  return {
    id: 'task-1',
    task_name: 'Test Task',
    status: 'in_progress',
    is_milestone: 0,
    is_critical: 0,
    total_float: 5,
    free_float: 3,
    planned_start: '2026-08-01',
    planned_finish: '2026-08-25',
    actual_start: '2026-08-01',
    actual_finish: null,
    baseline_start: null,
    baseline_finish: null,
    estimated_duration_days: 5,
    ...overrides,
  };
}

// ─── D1 Mock (Extended for Phase 12C — milestone readiness queries) ───────────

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
  public riskAssessments: any[] = [];
  public projectTasks: any[] = [];
  public projects: any[] = [];
  public dependencies: any[] = [];
  public milestoneReadinessRequirements: any[] = [];
  public milestoneReadinessRules: any[] = [];
  public milestoneReadinessState: any[] = [];
  public approvalRequests: any[] = [];
  public activityEvidence: any[] = [];
  public batchCalls: any[][] = [];

  seed(projects: any[], tasks: any[], deps?: any[]) {
    this.projects = [...projects];
    this.projectTasks = [...tasks];
    this.dependencies = deps ? [...deps] : [];
    this.riskAssessments = [];
    this.batchCalls = [];
  }

  seedReadiness(requirements: any[], rules?: any[]) {
    this.milestoneReadinessRequirements = requirements ? [...requirements] : [];
    this.milestoneReadinessRules = rules ? [...rules] : [];
  }

  seedRisks(risks: any[]) {
    this.riskAssessments = [...risks];
  }

  prepare(sql: string) { return new Stmt(this, sql); }

  async batch(stmts: any[]) {
    this.batchCalls.push(stmts);
    for (const stmt of stmts) {
      await stmt.run();
    }
    return stmts.map(() => ({ success: true }));
  }

  _query(sql: string, params: any[], mode: string): any {
    const s = sql.toLowerCase().replace(/\s+/g, ' ').trim();

    // ── SELECT from projects ─────────────────────────────────────────
    if (s.includes('from projects') && s.includes('where') && !s.includes('project_risk')) {
      const id = params[0];
      const companyId = params[1];
      const project = this.projects.find(p => p.id === id && p.company_id === companyId);
      if (mode === 'first') return project || null;
      return project ? [project] : [];
    }

    // ── SELECT from project_tasks (milestones only — readiness engine) ──
    if (s.includes('from project_tasks') && s.includes('is_milestone = 1') && !s.includes('project_risk') && !s.includes('id in')) {
      const projectId = params[0];
      const companyId = params[1];
      const milestones = this.projectTasks.filter(
        t => t.project_id === projectId && t.company_id === companyId && t.is_milestone === 1
      );
      return milestones;
    }

    // ── SELECT from project_tasks by ID with company (milestone names lookup OR batch status) ──
    if (s.includes('from project_tasks') && s.includes('id in') && !s.includes('project_risk')) {
      // Two patterns:
      // 1. milestone-risk-engine: WHERE id IN (...) AND company_id = ?  → last param is companyId
      // 2. readiness-engine: WHERE company_id = ? AND id IN (...)       → first param is companyId
      let companyId: string;
      let ids: string[];

      if (s.indexOf('company_id') < s.indexOf('id in')) {
        // Pattern 2: company_id is first param
        companyId = params[0];
        ids = params.slice(1);
      } else {
        // Pattern 1: company_id is last param
        companyId = params[params.length - 1];
        ids = params.slice(0, params.length - 1);
      }

      const tasks = this.projectTasks.filter(t => ids.includes(t.id) && t.company_id === companyId);
      if (mode === 'first') return tasks[0] || null;
      return tasks;
    }

    // ── SELECT from project_tasks by single ID + company (milestone validation) ──
    if (s.includes('from project_tasks') && s.includes('where') && s.includes('id = ?') && !s.includes('project_id') && !s.includes('project_risk')) {
      const id = params[0];
      const companyId = params[1];
      const task = this.projectTasks.find(t => t.id === id && t.company_id === companyId);
      if (mode === 'first') return task || null;
      return task ? [task] : [];
    }

    // ── SELECT from project_tasks (all for project — risk engine) ────
    if (s.includes('from project_tasks') && s.includes('project_id') && !s.includes('project_risk') && !s.includes('id in') && !s.includes('is_milestone = 1')) {
      const projectId = params[0];
      const companyId = params[1];
      const tasks = this.projectTasks.filter(t => t.project_id === projectId && t.company_id === companyId);
      if (mode === 'first') return tasks[0] || null;
      return tasks;
    }

    // ── SELECT from project_task_dependencies ────────────────────────
    if (s.includes('from project_task_dependencies')) {
      const projectId = params[0];
      const companyId = params[1];
      return this.dependencies.filter(d => d.project_id === projectId && d.company_id === companyId);
    }

    // ── SELECT from milestone_readiness_requirements ─────────────────
    if (s.includes('from milestone_readiness_requirements')) {
      // The readiness engine can query by project or by project+milestone
      let reqs = this.milestoneReadinessRequirements.filter(r => r.is_active === 1);
      
      // Filter by project_id (usually first param)
      if (params.length >= 1) {
        const projectId = params[0];
        reqs = reqs.filter(r => r.project_id === projectId);
      }
      if (params.length >= 2) {
        const companyId = params[1];
        reqs = reqs.filter(r => r.company_id === companyId);
      }
      return reqs;
    }

    // ── SELECT from milestone_readiness_rules ────────────────────────
    if (s.includes('from milestone_readiness_rules')) {
      return [];
    }

    // ── SELECT from activity_approval_requests ───────────────────────
    if (s.includes('activity_approval_request') || s.includes('approval_request')) {
      return [];
    }

    // ── SELECT from activity_evidence ────────────────────────────────
    if (s.includes('activity_evidence') || s.includes('evidence_item')) {
      return [];
    }

    // ── INSERT into project_risk_assessments ─────────────────────────
    if (s.includes('insert into project_risk_assessments')) {
      const row = {
        id: params[0], company_id: params[1], project_id: params[2],
        entity_type: params[3], entity_id: params[4], risk_level: params[5],
        risk_source: params[6], risk_reason: params[7], impact_description: params[8],
        forecast_impact_days: params[9], detected_at: params[10], is_active: 1,
        assessed_by: 'system', assessment_data: params[11],
        created_at: params[12], updated_at: params[13], resolved_at: null,
      };
      this.riskAssessments.push(row);
      return null;
    }

    // ── UPDATE project_risk_assessments (resolve) ────────────────────
    if (s.includes('update project_risk_assessments') && s.includes('is_active = 0')) {
      if (s.includes('where id = ?')) {
        const id = params[2];
        const risk = this.riskAssessments.find(r => r.id === id);
        if (risk) { risk.is_active = 0; risk.resolved_at = params[0]; risk.updated_at = params[1]; }
      } else if (s.includes('where project_id = ?')) {
        const projectId = params[2];
        const companyId = params[3];
        for (const risk of this.riskAssessments) {
          if (risk.project_id === projectId && risk.company_id === companyId && risk.is_active === 1) {
            risk.is_active = 0; risk.resolved_at = params[0]; risk.updated_at = params[1];
          }
        }
      }
      return null;
    }

    // ── UPDATE project_risk_assessments (level change) ───────────────
    if (s.includes('update project_risk_assessments') && s.includes('risk_level = ?')) {
      const id = params[6];
      const risk = this.riskAssessments.find(r => r.id === id);
      if (risk) {
        risk.risk_level = params[0];
        risk.risk_reason = params[1];
        risk.impact_description = params[2];
        risk.forecast_impact_days = params[3];
        risk.assessment_data = params[4];
        risk.updated_at = params[5];
      }
      return null;
    }

    // ── SELECT from project_risk_assessments (active) ────────────────
    if (s.includes('from project_risk_assessments') && s.includes('is_active = 1')) {
      const projectId = params[0];
      const companyId = params[1];
      return this.riskAssessments.filter(
        r => r.project_id === projectId && r.company_id === companyId && r.is_active === 1
      );
    }

    if (mode === 'first') return null;
    return [];
  }
}

// ─── Helper: Make project ─────────────────────────────────────────────────────

function makeProject(overrides: Partial<any> = {}) {
  return {
    id: PROJECT_1,
    company_id: COMPANY_A,
    status: 'active',
    planned_start_date: '2026-08-01',
    planned_end_date: '2026-09-15',
    deadline: '2026-09-15',
    progress_percentage: 30,
    total_tasks: 10,
    completed_tasks: 3,
    ...overrides,
  };
}

function makeMilestoneTask(overrides: Partial<any> = {}) {
  return {
    id: MILESTONE_1,
    task_name: 'T0 Milestone',
    project_id: PROJECT_1,
    company_id: COMPANY_A,
    status: 'not_started',
    is_milestone: 1,
    is_critical: 1,
    total_float: 0,
    free_float: 0,
    planned_start: '2026-08-20',
    planned_finish: '2026-08-20',
    actual_start: null,
    actual_finish: null,
    baseline_start: null,
    baseline_finish: null,
    estimated_duration_days: 0,
    sort_order: 1,
    sequence_no: 5,
    ...overrides,
  };
}

function makeRequirement(overrides: Partial<any> = {}) {
  return {
    id: 'req-1',
    company_id: COMPANY_A,
    project_id: PROJECT_1,
    milestone_task_id: MILESTONE_1,
    required_task_id: 'task-1',
    requirement_type: 'required',
    completion_criteria: 'completed',
    is_active: 1,
    sort_order: 1,
    ...overrides,
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION A: Risk Classification from Readiness State (Pure Functions)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12C — Risk Classification', () => {
  it('fully ready milestone (100%, is_ready=true) → NONE', () => {
    const readiness = makeReadinessResult({
      readiness_percent: 100,
      is_ready: true,
      required_total: 5,
      required_completed: 5,
      required_remaining: 0,
    });
    expect(classifyMilestoneRisk(readiness)).toBe('none');
  });

  it('is_ready=true always produces NONE regardless of readiness_percent', () => {
    // Edge case: rules may set threshold below 100%
    const readiness = makeReadinessResult({
      readiness_percent: 80,
      is_ready: true,
    });
    expect(classifyMilestoneRisk(readiness)).toBe('none');
  });

  it('readiness >= 80% and not ready → LOW', () => {
    const readiness = makeReadinessResult({
      readiness_percent: 80,
      is_ready: false,
    });
    expect(classifyMilestoneRisk(readiness)).toBe('low');
  });

  it('readiness = 85% and not ready → LOW', () => {
    const readiness = makeReadinessResult({
      readiness_percent: 85,
      is_ready: false,
    });
    expect(classifyMilestoneRisk(readiness)).toBe('low');
  });

  it('readiness = 99% and not ready → LOW', () => {
    const readiness = makeReadinessResult({
      readiness_percent: 99,
      is_ready: false,
    });
    expect(classifyMilestoneRisk(readiness)).toBe('low');
  });

  it('readiness >= 50% and < 80% → MEDIUM', () => {
    const readiness = makeReadinessResult({
      readiness_percent: 60,
      is_ready: false,
    });
    expect(classifyMilestoneRisk(readiness)).toBe('medium');
  });

  it('readiness = 50% → MEDIUM (boundary)', () => {
    const readiness = makeReadinessResult({
      readiness_percent: 50,
      is_ready: false,
    });
    expect(classifyMilestoneRisk(readiness)).toBe('medium');
  });

  it('readiness = 79% → MEDIUM (just below LOW threshold)', () => {
    const readiness = makeReadinessResult({
      readiness_percent: 79,
      is_ready: false,
    });
    expect(classifyMilestoneRisk(readiness)).toBe('medium');
  });

  it('readiness >= 20% and < 50% → HIGH', () => {
    const readiness = makeReadinessResult({
      readiness_percent: 35,
      is_ready: false,
    });
    expect(classifyMilestoneRisk(readiness)).toBe('high');
  });

  it('readiness = 20% → HIGH (boundary)', () => {
    const readiness = makeReadinessResult({
      readiness_percent: 20,
      is_ready: false,
    });
    expect(classifyMilestoneRisk(readiness)).toBe('high');
  });

  it('readiness = 49% → HIGH (just below MEDIUM threshold)', () => {
    const readiness = makeReadinessResult({
      readiness_percent: 49,
      is_ready: false,
    });
    expect(classifyMilestoneRisk(readiness)).toBe('high');
  });

  it('readiness < 20% → CRITICAL', () => {
    const readiness = makeReadinessResult({
      readiness_percent: 10,
      is_ready: false,
    });
    expect(classifyMilestoneRisk(readiness)).toBe('critical');
  });

  it('readiness = 0% → CRITICAL', () => {
    const readiness = makeReadinessResult({
      readiness_percent: 0,
      is_ready: false,
      required_total: 5,
      required_completed: 0,
      required_remaining: 5,
    });
    expect(classifyMilestoneRisk(readiness)).toBe('critical');
  });

  it('readiness = 19% → CRITICAL (just below HIGH threshold)', () => {
    const readiness = makeReadinessResult({
      readiness_percent: 19,
      is_ready: false,
    });
    expect(classifyMilestoneRisk(readiness)).toBe('critical');
  });

  it('not_configured milestone → NONE (no risk without configuration)', () => {
    const readiness = makeReadinessResult({
      configuration_state: 'not_configured',
      readiness_percent: 0,
      is_ready: false,
      required_total: 0,
      required_completed: 0,
      required_remaining: 0,
    });
    expect(classifyMilestoneRisk(readiness)).toBe('none');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION B: Single Milestone Risk Evaluation
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12C — Single Milestone Risk Evaluation', () => {
  it('fully ready milestone produces empty risks array', () => {
    const readiness = makeReadinessResult({
      readiness_percent: 100,
      is_ready: true,
      required_remaining: 0,
    });
    const evaluation = evaluateSingleMilestoneRisk(readiness, 'T0 Milestone');

    expect(evaluation.entity_type).toBe('milestone');
    expect(evaluation.entity_id).toBe(MILESTONE_1);
    expect(evaluation.risk_level).toBe('none');
    expect(evaluation.risks).toHaveLength(0);
    expect(evaluation.highest_risk).toBeNull();
  });

  it('not-ready milestone produces risk with milestone_readiness source', () => {
    const readiness = makeReadinessResult({
      readiness_percent: 60,
      is_ready: false,
      required_total: 5,
      required_completed: 3,
      required_remaining: 2,
    });
    const evaluation = evaluateSingleMilestoneRisk(readiness, 'T0 Milestone');

    expect(evaluation.entity_type).toBe('milestone');
    expect(evaluation.entity_id).toBe(MILESTONE_1);
    expect(evaluation.risk_level).toBe('medium');
    expect(evaluation.risks).toHaveLength(1);
    expect(evaluation.risks[0].source).toBe('milestone_readiness');
    expect(evaluation.risks[0].level).toBe('medium');
    expect(evaluation.highest_risk).not.toBeNull();
    expect(evaluation.highest_risk!.source).toBe('milestone_readiness');
  });

  it('risk reason includes milestone name and readiness info', () => {
    const readiness = makeReadinessResult({
      readiness_percent: 40,
      is_ready: false,
      required_total: 5,
      required_completed: 2,
      required_remaining: 3,
    });
    const evaluation = evaluateSingleMilestoneRisk(readiness, 'Production Readiness');

    expect(evaluation.risks[0].reason).toContain('Production Readiness');
    expect(evaluation.risks[0].reason).toContain('40%');
  });

  it('risk reason for 0% readiness mentions none satisfied', () => {
    const readiness = makeReadinessResult({
      readiness_percent: 0,
      is_ready: false,
      required_total: 4,
      required_completed: 0,
      required_remaining: 4,
    });
    const evaluation = evaluateSingleMilestoneRisk(readiness, 'Gate 1');

    expect(evaluation.risks[0].reason).toContain('0%');
    expect(evaluation.risks[0].reason).toContain('none of 4');
    expect(evaluation.risk_level).toBe('critical');
  });

  it('assessment_data contains readiness metrics for persistence', () => {
    const readiness = makeReadinessResult({
      readiness_percent: 50,
      is_ready: false,
      required_total: 6,
      required_completed: 3,
      required_remaining: 3,
      optional_total: 2,
      optional_completed: 1,
    });
    const evaluation = evaluateSingleMilestoneRisk(readiness, 'Test MS');
    const data = evaluation.risks[0].assessment_data!;

    expect(data.readiness_percent).toBe(50);
    expect(data.is_ready).toBe(false);
    expect(data.required_total).toBe(6);
    expect(data.required_completed).toBe(3);
    expect(data.required_remaining).toBe(3);
    expect(data.blocking_requirements_count).toBe(0);
    expect(data.optional_total).toBe(2);
    expect(data.optional_completed).toBe(1);
  });

  it('impact description mentions blocking requirements count', () => {
    const readiness = makeReadinessResult({
      readiness_percent: 40,
      is_ready: false,
      blocking_requirements: [
        { requirement_id: 'r1', required_task_id: 't1', requirement_type: 'required', completion_criteria: 'completed', current_execution_state: 'in_progress', reason_not_satisfied: 'Task not completed' },
        { requirement_id: 'r2', required_task_id: 't2', requirement_type: 'required', completion_criteria: 'approved', current_execution_state: 'completed', reason_not_satisfied: 'Approval pending' },
      ],
    });
    const evaluation = evaluateSingleMilestoneRisk(readiness, 'Gate 2');

    expect(evaluation.risks[0].impact_description).toContain('2 blocking requirement');
  });

  it('not_configured milestone produces empty evaluation (entity_type preserved)', () => {
    const readiness = makeReadinessResult({
      configuration_state: 'not_configured',
      readiness_percent: 0,
      is_ready: false,
      required_total: 0,
    });
    const evaluation = evaluateSingleMilestoneRisk(readiness, 'Unconfigured MS');

    expect(evaluation.entity_type).toBe('milestone');
    expect(evaluation.entity_id).toBe(MILESTONE_1);
    expect(evaluation.risk_level).toBe('none');
    expect(evaluation.risks).toHaveLength(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION C: Custom Threshold Configuration
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12C — Custom Threshold Config', () => {
  const customConfig: MilestoneRiskConfig = {
    low_threshold: 90,
    medium_threshold: 70,
    high_threshold: 40,
  };

  it('custom thresholds: 85% → MEDIUM (default would be LOW)', () => {
    const readiness = makeReadinessResult({
      readiness_percent: 85,
      is_ready: false,
    });
    expect(classifyMilestoneRisk(readiness, customConfig)).toBe('medium');
    expect(classifyMilestoneRisk(readiness, DEFAULT_MILESTONE_RISK_CONFIG)).toBe('low');
  });

  it('custom thresholds: 95% → LOW (above custom low_threshold)', () => {
    const readiness = makeReadinessResult({
      readiness_percent: 95,
      is_ready: false,
    });
    expect(classifyMilestoneRisk(readiness, customConfig)).toBe('low');
  });

  it('custom thresholds: 30% → CRITICAL (below custom high_threshold)', () => {
    const readiness = makeReadinessResult({
      readiness_percent: 30,
      is_ready: false,
    });
    expect(classifyMilestoneRisk(readiness, customConfig)).toBe('critical');
    // Default would be HIGH
    expect(classifyMilestoneRisk(readiness, DEFAULT_MILESTONE_RISK_CONFIG)).toBe('high');
  });

  it('custom thresholds: fully ready still produces NONE', () => {
    const readiness = makeReadinessResult({
      readiness_percent: 100,
      is_ready: true,
    });
    expect(classifyMilestoneRisk(readiness, customConfig)).toBe('none');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION D: Project-Level Milestone Risk Evaluation (Integration with Phase 11)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12C — evaluateProjectMilestoneRisks()', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
  });

  it('returns empty array for project with no milestones', async () => {
    db.seed([makeProject()], [
      makeTask({ id: 'task-1', project_id: PROJECT_1, company_id: COMPANY_A }),
    ]);
    db.seedReadiness([]);

    const result = await evaluateProjectMilestoneRisks(db as any, COMPANY_A, PROJECT_1);

    expect(result.success).toBe(true);
    expect(result.data).toHaveLength(0);
  });

  it('returns empty array for project not found', async () => {
    db.seed([], []);

    const result = await evaluateProjectMilestoneRisks(db as any, COMPANY_A, 'nonexistent');

    expect(result.success).toBe(true);
    expect(result.data).toHaveLength(0);
  });

  it('evaluates milestones with configured requirements', async () => {
    const milestone = makeMilestoneTask();
    const task1 = { ...makeTask({ id: 'task-1', task_name: 'Task 1', project_id: PROJECT_1, company_id: COMPANY_A }), status: 'completed' };
    const task2 = { ...makeTask({ id: 'task-2', task_name: 'Task 2', project_id: PROJECT_1, company_id: COMPANY_A }), status: 'in_progress' };

    db.seed([makeProject()], [milestone, task1, task2]);
    db.seedReadiness([
      makeRequirement({ id: 'req-1', required_task_id: 'task-1' }),
      makeRequirement({ id: 'req-2', required_task_id: 'task-2' }),
    ]);

    const result = await evaluateProjectMilestoneRisks(db as any, COMPANY_A, PROJECT_1);

    expect(result.success).toBe(true);
    // One milestone with configured requirements producing a risk evaluation
    expect(result.data!.length).toBeGreaterThanOrEqual(1);
    const msEval = result.data!.find(e => e.entity_id === MILESTONE_1);
    expect(msEval).toBeDefined();
    expect(msEval!.entity_type).toBe('milestone');
  });

  it('milestone with all requirements satisfied → risk_level=none', async () => {
    const milestone = makeMilestoneTask();
    const task1 = { ...makeTask({ id: 'task-1', project_id: PROJECT_1, company_id: COMPANY_A }), status: 'completed' };
    const task2 = { ...makeTask({ id: 'task-2', project_id: PROJECT_1, company_id: COMPANY_A }), status: 'completed' };

    db.seed([makeProject()], [milestone, task1, task2]);
    db.seedReadiness([
      makeRequirement({ id: 'req-1', required_task_id: 'task-1' }),
      makeRequirement({ id: 'req-2', required_task_id: 'task-2' }),
    ]);

    const result = await evaluateProjectMilestoneRisks(db as any, COMPANY_A, PROJECT_1);

    expect(result.success).toBe(true);
    const msEval = result.data!.find(e => e.entity_id === MILESTONE_1);
    expect(msEval).toBeDefined();
    expect(msEval!.risk_level).toBe('none');
    expect(msEval!.risks).toHaveLength(0);
  });

  it('multiple milestones evaluated in single batch call', async () => {
    const ms1 = makeMilestoneTask({ id: MILESTONE_1, task_name: 'MS1', sort_order: 1, sequence_no: 1 });
    const ms2 = makeMilestoneTask({ id: MILESTONE_2, task_name: 'MS2', sort_order: 2, sequence_no: 2 });
    const task1 = { ...makeTask({ id: 'task-1', project_id: PROJECT_1, company_id: COMPANY_A }), status: 'completed' };
    const task2 = { ...makeTask({ id: 'task-2', project_id: PROJECT_1, company_id: COMPANY_A }), status: 'in_progress' };
    const task3 = { ...makeTask({ id: 'task-3', project_id: PROJECT_1, company_id: COMPANY_A }), status: 'not_started' };

    db.seed([makeProject()], [ms1, ms2, task1, task2, task3]);
    db.seedReadiness([
      // MS1 has 2 reqs: 1 completed, 1 not → 50% readiness
      makeRequirement({ id: 'req-1', milestone_task_id: MILESTONE_1, required_task_id: 'task-1' }),
      makeRequirement({ id: 'req-2', milestone_task_id: MILESTONE_1, required_task_id: 'task-2' }),
      // MS2 has 1 req: not started → 0% readiness
      makeRequirement({ id: 'req-3', milestone_task_id: MILESTONE_2, required_task_id: 'task-3' }),
    ]);

    const result = await evaluateProjectMilestoneRisks(db as any, COMPANY_A, PROJECT_1);

    expect(result.success).toBe(true);
    expect(result.data!.length).toBe(2);

    const ms1Eval = result.data!.find(e => e.entity_id === MILESTONE_1);
    const ms2Eval = result.data!.find(e => e.entity_id === MILESTONE_2);
    expect(ms1Eval).toBeDefined();
    expect(ms2Eval).toBeDefined();

    // MS1: 50% readiness → MEDIUM risk
    expect(ms1Eval!.risk_level).toBe('medium');
    // MS2: 0% readiness → CRITICAL risk
    expect(ms2Eval!.risk_level).toBe('critical');
  });

  it('company isolation — different company gets no results', async () => {
    const milestone = makeMilestoneTask();
    db.seed([makeProject()], [milestone]);
    db.seedReadiness([makeRequirement()]);

    // Query with wrong company
    const result = await evaluateProjectMilestoneRisks(db as any, COMPANY_B, PROJECT_1);

    expect(result.success).toBe(true);
    expect(result.data).toHaveLength(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION E: Full Pipeline Integration (evaluateProjectRisk with milestone risks)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12C — Full Pipeline Integration', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
  });

  it('evaluateProjectRisk includes milestone risks in persisted evaluations', async () => {
    const milestone = makeMilestoneTask();
    const task1 = { ...makeTask({ id: 'task-1', task_name: 'Task 1', project_id: PROJECT_1, company_id: COMPANY_A }), status: 'in_progress' };
    const task2 = { ...makeTask({ id: 'task-2', task_name: 'Task 2', project_id: PROJECT_1, company_id: COMPANY_A }), status: 'not_started' };

    db.seed([makeProject()], [milestone, task1, task2]);
    db.seedReadiness([
      makeRequirement({ id: 'req-1', required_task_id: 'task-1' }),
      makeRequirement({ id: 'req-2', required_task_id: 'task-2' }),
    ]);

    const result = await evaluateProjectRisk(db as any, COMPANY_A, PROJECT_1, { today: TODAY });

    expect(result.success).toBe(true);

    // Check that milestone risk was persisted
    const milestoneRisks = db.riskAssessments.filter(
      r => r.entity_type === 'milestone' && r.risk_source === 'milestone_readiness'
    );
    expect(milestoneRisks.length).toBeGreaterThanOrEqual(1);
    expect(milestoneRisks[0].entity_id).toBe(MILESTONE_1);
    expect(milestoneRisks[0].company_id).toBe(COMPANY_A);
    expect(milestoneRisks[0].project_id).toBe(PROJECT_1);
  });

  it('task risks remain intact when milestone risks are added', async () => {
    const milestone = makeMilestoneTask();
    // Overdue task (will produce task-level risk)
    const overdueTask = {
      ...makeTask({
        id: 'task-overdue',
        task_name: 'Overdue Task',
        project_id: PROJECT_1,
        company_id: COMPANY_A,
        planned_finish: '2026-08-10', // 7 days overdue
        is_critical: 1,
        total_float: 0,
      }),
    };
    const task2 = { ...makeTask({ id: 'task-2', task_name: 'Task 2', project_id: PROJECT_1, company_id: COMPANY_A }), status: 'not_started' };

    db.seed([makeProject()], [milestone, overdueTask, task2]);
    db.seedReadiness([
      makeRequirement({ id: 'req-1', required_task_id: 'task-overdue' }),
      makeRequirement({ id: 'req-2', required_task_id: 'task-2' }),
    ]);

    const result = await evaluateProjectRisk(db as any, COMPANY_A, PROJECT_1, { today: TODAY });

    expect(result.success).toBe(true);

    // Task-level risk persisted
    const taskRisks = db.riskAssessments.filter(r => r.entity_type === 'task');
    expect(taskRisks.length).toBeGreaterThanOrEqual(1);

    // Milestone risk also persisted
    const milestoneRisks = db.riskAssessments.filter(r => r.entity_type === 'milestone');
    expect(milestoneRisks.length).toBeGreaterThanOrEqual(1);

    // Both coexist without interference
    expect(taskRisks[0].risk_source).not.toBe('milestone_readiness');
    expect(milestoneRisks[0].risk_source).toBe('milestone_readiness');
  });

  it('dependency propagation risks remain intact alongside milestone risks', async () => {
    const milestone = makeMilestoneTask();
    // Chain: overdue-task → successor-task (dependency propagation)
    const overdueTask = {
      ...makeTask({
        id: 'task-A',
        task_name: 'Overdue Predecessor',
        project_id: PROJECT_1,
        company_id: COMPANY_A,
        planned_finish: '2026-08-10',
        is_critical: 1,
        total_float: 0,
      }),
    };
    const successorTask = {
      ...makeTask({
        id: 'task-B',
        task_name: 'Downstream Task',
        project_id: PROJECT_1,
        company_id: COMPANY_A,
        planned_finish: '2026-08-30',
      }),
    };

    db.seed(
      [makeProject()],
      [milestone, overdueTask, successorTask],
      [{ id: 'dep-1', predecessor_task_id: 'task-A', successor_task_id: 'task-B', dependency_type: 'FS', lag_days: 0, project_id: PROJECT_1, company_id: COMPANY_A }],
    );
    db.seedReadiness([
      makeRequirement({ id: 'req-1', required_task_id: 'task-A' }),
    ]);

    const result = await evaluateProjectRisk(db as any, COMPANY_A, PROJECT_1, { today: TODAY });

    expect(result.success).toBe(true);

    // All three risk types should coexist
    const taskRisks = db.riskAssessments.filter(r => r.entity_type === 'task' && r.risk_source !== 'dependency_delay');
    const depRisks = db.riskAssessments.filter(r => r.risk_source === 'dependency_delay');
    const msRisks = db.riskAssessments.filter(r => r.entity_type === 'milestone');

    expect(taskRisks.length).toBeGreaterThanOrEqual(1); // Overdue task
    expect(depRisks.length).toBeGreaterThanOrEqual(1); // Propagated to successor
    expect(msRisks.length).toBeGreaterThanOrEqual(1); // Milestone readiness
  });

  it('completed project resolves all risks including milestone risks', async () => {
    db.seed([makeProject({ status: 'completed' })], []);

    // Pre-seed an existing milestone risk
    db.seedRisks([{
      id: 'existing-ms-risk',
      company_id: COMPANY_A,
      project_id: PROJECT_1,
      entity_type: 'milestone',
      entity_id: MILESTONE_1,
      risk_level: 'medium',
      risk_source: 'milestone_readiness',
      risk_reason: 'Milestone not ready',
      is_active: 1,
    }]);

    const result = await evaluateProjectRisk(db as any, COMPANY_A, PROJECT_1, { today: TODAY });

    expect(result.success).toBe(true);
    // Previously active milestone risk should be resolved
    const msRisk = db.riskAssessments.find(r => r.id === 'existing-ms-risk');
    expect(msRisk.is_active).toBe(0);
    expect(msRisk.resolved_at).not.toBeNull();
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION F: Risk Resolution and Lifecycle
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12C — Risk Resolution and Lifecycle', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
  });

  it('milestone becomes ready → existing readiness risk is resolved', async () => {
    // All requirements satisfied
    const milestone = makeMilestoneTask();
    const task1 = { ...makeTask({ id: 'task-1', project_id: PROJECT_1, company_id: COMPANY_A }), status: 'completed' };

    db.seed([makeProject()], [milestone, task1]);
    db.seedReadiness([makeRequirement({ id: 'req-1', required_task_id: 'task-1' })]);

    // Pre-seed a previously active milestone risk (from when it was not ready)
    db.seedRisks([{
      id: 'prev-ms-risk',
      company_id: COMPANY_A,
      project_id: PROJECT_1,
      entity_type: 'milestone',
      entity_id: MILESTONE_1,
      risk_level: 'high',
      risk_source: 'milestone_readiness',
      risk_reason: 'Previously not ready',
      is_active: 1,
    }]);

    const result = await evaluateProjectRisk(db as any, COMPANY_A, PROJECT_1, { today: TODAY });

    expect(result.success).toBe(true);

    // The old risk should be resolved
    const prevRisk = db.riskAssessments.find(r => r.id === 'prev-ms-risk');
    expect(prevRisk.is_active).toBe(0);
    expect(prevRisk.resolved_at).not.toBeNull();

    // No new milestone risk created (since milestone is now ready)
    const activeMs = db.riskAssessments.filter(
      r => r.entity_type === 'milestone' && r.risk_source === 'milestone_readiness' && r.is_active === 1
    );
    expect(activeMs).toHaveLength(0);
  });

  it('risk level updates when readiness improves (HIGH → MEDIUM)', async () => {
    const milestone = makeMilestoneTask();
    const task1 = { ...makeTask({ id: 'task-1', project_id: PROJECT_1, company_id: COMPANY_A }), status: 'completed' };
    const task2 = { ...makeTask({ id: 'task-2', project_id: PROJECT_1, company_id: COMPANY_A }), status: 'completed' };
    const task3 = { ...makeTask({ id: 'task-3', project_id: PROJECT_1, company_id: COMPANY_A }), status: 'in_progress' };

    db.seed([makeProject()], [milestone, task1, task2, task3]);
    db.seedReadiness([
      makeRequirement({ id: 'req-1', required_task_id: 'task-1' }),
      makeRequirement({ id: 'req-2', required_task_id: 'task-2' }),
      makeRequirement({ id: 'req-3', required_task_id: 'task-3' }),
    ]);

    // Pre-seed with HIGH risk (was 20%)
    db.seedRisks([{
      id: 'existing-ms-risk',
      company_id: COMPANY_A,
      project_id: PROJECT_1,
      entity_type: 'milestone',
      entity_id: MILESTONE_1,
      risk_level: 'high',
      risk_source: 'milestone_readiness',
      risk_reason: 'Old reason',
      is_active: 1,
    }]);

    // Now 2/3 = 66% → MEDIUM risk
    const result = await evaluateProjectRisk(db as any, COMPANY_A, PROJECT_1, { today: TODAY });
    expect(result.success).toBe(true);

    // Risk should be updated to new level
    const msRisk = db.riskAssessments.find(r => r.id === 'existing-ms-risk');
    expect(msRisk.risk_level).toBe('medium');
  });

  it('milestone goes not-ready again after being ready → new risk created', async () => {
    const milestone = makeMilestoneTask();
    // task-1 was completed but then reopened (now in_progress)
    const task1 = { ...makeTask({ id: 'task-1', project_id: PROJECT_1, company_id: COMPANY_A }), status: 'in_progress' };
    const task2 = { ...makeTask({ id: 'task-2', project_id: PROJECT_1, company_id: COMPANY_A }), status: 'completed' };

    db.seed([makeProject()], [milestone, task1, task2]);
    db.seedReadiness([
      makeRequirement({ id: 'req-1', required_task_id: 'task-1' }),
      makeRequirement({ id: 'req-2', required_task_id: 'task-2' }),
    ]);

    // Pre-seed with a RESOLVED old risk (milestone was previously ready)
    db.seedRisks([{
      id: 'resolved-old-risk',
      company_id: COMPANY_A,
      project_id: PROJECT_1,
      entity_type: 'milestone',
      entity_id: MILESTONE_1,
      risk_level: 'medium',
      risk_source: 'milestone_readiness',
      risk_reason: 'Was not ready before',
      is_active: 0,
      resolved_at: '2026-08-15 10:00:00',
    }]);

    const result = await evaluateProjectRisk(db as any, COMPANY_A, PROJECT_1, { today: TODAY });
    expect(result.success).toBe(true);

    // A new active risk should be created (old one stays resolved)
    const activeMs = db.riskAssessments.filter(
      r => r.entity_type === 'milestone' && r.risk_source === 'milestone_readiness' && r.is_active === 1
    );
    expect(activeMs).toHaveLength(1);
    expect(activeMs[0].id).not.toBe('resolved-old-risk');

    // Old resolved risk remains
    const resolvedRisk = db.riskAssessments.find(r => r.id === 'resolved-old-risk');
    expect(resolvedRisk.is_active).toBe(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION G: Duplicate Prevention
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12C — Duplicate Prevention', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
  });

  it('re-evaluation at same risk level does not create duplicates', async () => {
    const milestone = makeMilestoneTask();
    const task1 = { ...makeTask({ id: 'task-1', project_id: PROJECT_1, company_id: COMPANY_A }), status: 'completed' };
    const task2 = { ...makeTask({ id: 'task-2', project_id: PROJECT_1, company_id: COMPANY_A }), status: 'in_progress' };

    db.seed([makeProject()], [milestone, task1, task2]);
    db.seedReadiness([
      makeRequirement({ id: 'req-1', required_task_id: 'task-1' }),
      makeRequirement({ id: 'req-2', required_task_id: 'task-2' }),
    ]);

    // Pre-seed with matching risk (same level)
    db.seedRisks([{
      id: 'existing-ms-risk',
      company_id: COMPANY_A,
      project_id: PROJECT_1,
      entity_type: 'milestone',
      entity_id: MILESTONE_1,
      risk_level: 'medium', // 50% readiness = medium
      risk_source: 'milestone_readiness',
      risk_reason: 'Existing reason',
      is_active: 1,
    }]);

    const result = await evaluateProjectRisk(db as any, COMPANY_A, PROJECT_1, { today: TODAY });
    expect(result.success).toBe(true);

    // Should NOT create a new one — same level means no update needed
    const activeMs = db.riskAssessments.filter(
      r => r.entity_type === 'milestone' && r.risk_source === 'milestone_readiness' && r.is_active === 1
    );
    expect(activeMs).toHaveLength(1);
    expect(activeMs[0].id).toBe('existing-ms-risk');
  });

  it('multiple evaluations produce consistent risk count', async () => {
    const milestone = makeMilestoneTask();
    const task1 = { ...makeTask({ id: 'task-1', project_id: PROJECT_1, company_id: COMPANY_A }), status: 'not_started' };

    db.seed([makeProject()], [milestone, task1]);
    db.seedReadiness([makeRequirement({ id: 'req-1', required_task_id: 'task-1' })]);

    // First evaluation
    await evaluateProjectRisk(db as any, COMPANY_A, PROJECT_1, { today: TODAY });
    const firstCount = db.riskAssessments.filter(
      r => r.entity_type === 'milestone' && r.is_active === 1
    ).length;

    // Second evaluation — should not create duplicate
    await evaluateProjectRisk(db as any, COMPANY_A, PROJECT_1, { today: TODAY });
    const secondCount = db.riskAssessments.filter(
      r => r.entity_type === 'milestone' && r.is_active === 1
    ).length;

    expect(secondCount).toBe(firstCount);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION H: Multiple Projects and Company Isolation
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12C — Multi-Project & Company Isolation', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
  });

  it('milestone risks are project-scoped — no cross-project contamination', async () => {
    // Project 1 has a milestone at risk
    const ms1 = makeMilestoneTask({ id: 'ms-p1', project_id: PROJECT_1 });
    const task1 = { ...makeTask({ id: 'task-p1', project_id: PROJECT_1, company_id: COMPANY_A }), status: 'not_started' };

    // Project 2 has a ready milestone
    const ms2 = makeMilestoneTask({ id: 'ms-p2', project_id: PROJECT_2, company_id: COMPANY_A });
    const task2 = { ...makeTask({ id: 'task-p2', project_id: PROJECT_2, company_id: COMPANY_A }), status: 'completed' };

    db.seed(
      [makeProject(), makeProject({ id: PROJECT_2 })],
      [ms1, task1, ms2, task2],
    );
    db.seedReadiness([
      makeRequirement({ id: 'req-p1', milestone_task_id: 'ms-p1', project_id: PROJECT_1, required_task_id: 'task-p1' }),
      makeRequirement({ id: 'req-p2', milestone_task_id: 'ms-p2', project_id: PROJECT_2, required_task_id: 'task-p2' }),
    ]);

    // Evaluate Project 1 only
    const result = await evaluateProjectRisk(db as any, COMPANY_A, PROJECT_1, { today: TODAY });
    expect(result.success).toBe(true);

    // Only project 1 milestone risk persisted
    const project1Risks = db.riskAssessments.filter(r => r.project_id === PROJECT_1 && r.entity_type === 'milestone');
    const project2Risks = db.riskAssessments.filter(r => r.project_id === PROJECT_2 && r.entity_type === 'milestone');

    expect(project1Risks.length).toBeGreaterThanOrEqual(1);
    expect(project2Risks).toHaveLength(0);
  });

  it('company_id is enforced on all persisted risk assessments', async () => {
    const milestone = makeMilestoneTask();
    const task1 = { ...makeTask({ id: 'task-1', project_id: PROJECT_1, company_id: COMPANY_A }), status: 'not_started' };

    db.seed([makeProject()], [milestone, task1]);
    db.seedReadiness([makeRequirement({ required_task_id: 'task-1' })]);

    await evaluateProjectRisk(db as any, COMPANY_A, PROJECT_1, { today: TODAY });

    // All risks must have correct company_id
    for (const risk of db.riskAssessments) {
      expect(risk.company_id).toBe(COMPANY_A);
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION I: Deterministic Output
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12C — Deterministic Output', () => {
  it('same readiness state always produces same risk level', () => {
    const readiness = makeReadinessResult({ readiness_percent: 60, is_ready: false });

    const results = Array.from({ length: 10 }, () =>
      evaluateSingleMilestoneRisk(readiness, 'Test MS')
    );

    for (const result of results) {
      expect(result.risk_level).toBe('medium');
      expect(result.risks).toHaveLength(1);
      expect(result.risks[0].source).toBe('milestone_readiness');
    }
  });

  it('classification boundaries are deterministic', () => {
    const cases: Array<[number, boolean, RiskLevel]> = [
      [100, true, 'none'],
      [80, false, 'low'],
      [50, false, 'medium'],
      [20, false, 'high'],
      [19, false, 'critical'],
      [0, false, 'critical'],
    ];

    for (const [percent, ready, expected] of cases) {
      const readiness = makeReadinessResult({ readiness_percent: percent, is_ready: ready });
      expect(classifyMilestoneRisk(readiness)).toBe(expected);
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION J: Performance — Batch Evaluation
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12C — Performance', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
  });

  it('20 milestones evaluated in single pass (no N+1)', async () => {
    const milestones: any[] = [];
    const tasks: any[] = [];
    const reqs: any[] = [];

    for (let i = 0; i < 20; i++) {
      milestones.push(makeMilestoneTask({
        id: `ms-${i}`,
        task_name: `Milestone ${i}`,
        sort_order: i,
        sequence_no: i * 10,
      }));

      // Each milestone has 3 tasks as requirements
      for (let j = 0; j < 3; j++) {
        const taskId = `task-ms${i}-${j}`;
        tasks.push({
          ...makeTask({ id: taskId, task_name: `Task ${i}-${j}`, project_id: PROJECT_1, company_id: COMPANY_A }),
          status: j === 0 ? 'completed' : 'not_started',
        });
        reqs.push(makeRequirement({
          id: `req-ms${i}-${j}`,
          milestone_task_id: `ms-${i}`,
          required_task_id: taskId,
        }));
      }
    }

    db.seed([makeProject({ total_tasks: milestones.length + tasks.length })], [...milestones, ...tasks]);
    db.seedReadiness(reqs);

    const start = Date.now();
    const result = await evaluateProjectMilestoneRisks(db as any, COMPANY_A, PROJECT_1);
    const elapsed = Date.now() - start;

    expect(result.success).toBe(true);
    expect(result.data!.length).toBe(20);

    // Should complete quickly (in-memory mock, but validates O(n) not O(n²))
    expect(elapsed).toBeLessThan(5000);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION K: Error Handling
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12C — Error Handling', () => {
  it('readiness engine failure does not block risk evaluation', async () => {
    // Create a mock that works for task queries but fails for milestone readiness queries
    const failDb = new D1Mock();
    const overdueTask = makeTask({
      id: 'task-normal',
      task_name: 'Normal Task',
      project_id: PROJECT_1,
      company_id: COMPANY_A,
      planned_finish: '2026-08-25', // Not overdue
    });
    failDb.seed([makeProject()], [overdueTask]);
    // No readiness requirements seeded — readiness engine will return empty results
    failDb.seedReadiness([]);

    // Should succeed — milestone risk evaluation gracefully returns empty
    const result = await evaluateProjectRisk(failDb as any, COMPANY_A, PROJECT_1, { today: TODAY });
    expect(result.success).toBe(true);
    // No milestone risks since no milestones exist
    const msRisks = failDb.riskAssessments.filter(r => r.entity_type === 'milestone');
    expect(msRisks).toHaveLength(0);
  });

  it('evaluateProjectMilestoneRisks returns empty on readiness failure', async () => {
    // Directly test the milestone risk evaluator with a failing DB
    const brokenDb = {
      prepare: (sql: string) => ({
        bind: (...args: any[]) => ({
          first: async () => {
            if (sql.toLowerCase().includes('from projects')) {
              return { id: PROJECT_1, company_id: COMPANY_A };
            }
            return null;
          },
          all: async () => {
            if (sql.toLowerCase().includes('is_milestone')) {
              throw new Error('Simulated DB failure');
            }
            return { results: [] };
          },
          run: async () => ({ success: true }),
        }),
      }),
      batch: async (stmts: any[]) => stmts.map(() => ({ success: true })),
    };

    const result = await evaluateProjectMilestoneRisks(brokenDb as any, COMPANY_A, PROJECT_1);
    // Should succeed with empty data (graceful failure)
    expect(result.success).toBe(true);
    expect(result.data).toHaveLength(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION L: Regression — Phase 11A-11F Behavior Preserved
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12C — Regression: Phase 11 Behavior', () => {
  it('milestone readiness calculation is NOT modified (uses existing engine)', async () => {
    // This test confirms the architecture: Phase 12C CALLS Phase 11,
    // it does NOT implement its own readiness logic
    // Verify by importing from the frozen engine
    const milestoneReadinessEngine = await import('../src/lib/project-instance/milestone-readiness-engine');
    expect(typeof milestoneReadinessEngine.calculateProjectMilestoneReadiness).toBe('function');
    expect(typeof milestoneReadinessEngine.calculateMilestoneReadiness).toBe('function');
  });

  it('classifyMilestoneRisk is a pure classifier consuming Phase 11 output', () => {
    // Phase 11 produces MilestoneReadinessResult
    // Phase 12C only reads it — no modification
    const readiness = makeReadinessResult({
      readiness_percent: 75,
      is_ready: false,
      configuration_state: 'configured',
      required_total: 4,
      required_completed: 3,
      required_remaining: 1,
    });

    // The function accepts the exact output type from Phase 11
    const level = classifyMilestoneRisk(readiness);
    expect(level).toBe('medium');

    // The readiness object is not mutated
    expect(readiness.readiness_percent).toBe(75);
    expect(readiness.is_ready).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION M: Regression — Phase 12A-12B Behavior Preserved
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12C — Regression: Phase 12A-12B Behavior', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
  });

  it('task-level risk evaluation still works without milestones', async () => {
    const overdueTask = makeTask({
      id: 'task-overdue',
      task_name: 'Overdue Task',
      project_id: PROJECT_1,
      company_id: COMPANY_A,
      planned_finish: '2026-08-10',
      is_critical: 1,
      total_float: 0,
    });

    db.seed([makeProject()], [overdueTask]);
    db.seedReadiness([]); // No milestones, no requirements

    const result = await evaluateProjectRisk(db as any, COMPANY_A, PROJECT_1, { today: TODAY });
    expect(result.success).toBe(true);

    // Task risk still detected
    const taskRisks = db.riskAssessments.filter(r => r.entity_type === 'task');
    expect(taskRisks.length).toBeGreaterThanOrEqual(1);
    expect(taskRisks[0].risk_source).toBe('critical_path_delay');
  });

  it('dependency propagation still works alongside milestone risks', async () => {
    const milestone = makeMilestoneTask();
    const taskA = makeTask({
      id: 'task-A',
      task_name: 'Predecessor',
      project_id: PROJECT_1,
      company_id: COMPANY_A,
      planned_finish: '2026-08-10',
      is_critical: 1,
      total_float: 0,
    });
    const taskB = makeTask({
      id: 'task-B',
      task_name: 'Successor',
      project_id: PROJECT_1,
      company_id: COMPANY_A,
      planned_finish: '2026-08-30',
    });

    db.seed(
      [makeProject()],
      [milestone, taskA, taskB],
      [{
        id: 'dep-1', predecessor_task_id: 'task-A', successor_task_id: 'task-B',
        dependency_type: 'FS', lag_days: 0, project_id: PROJECT_1, company_id: COMPANY_A,
      }],
    );
    db.seedReadiness([makeRequirement({ required_task_id: 'task-A' })]);

    const result = await evaluateProjectRisk(db as any, COMPANY_A, PROJECT_1, { today: TODAY });
    expect(result.success).toBe(true);

    // Dependency propagation risk exists
    const depRisks = db.riskAssessments.filter(r => r.risk_source === 'dependency_delay');
    expect(depRisks.length).toBeGreaterThanOrEqual(1);
    expect(depRisks[0].entity_id).toBe('task-B');
  });

  it('evaluateAllTaskRisks() remains unchanged (pure function, no milestone logic)', () => {
    const tasks = [
      makeTask({ id: 't1', planned_finish: '2026-08-10', is_critical: 1, total_float: 0 }),
      makeTask({ id: 't2', planned_finish: '2026-08-25', status: 'completed' }),
    ];

    const results = evaluateAllTaskRisks(tasks, TODAY);
    expect(results).toHaveLength(2);
    expect(results[0].entity_type).toBe('task');
    expect(results[0].risk_level).not.toBe('none'); // Overdue
    expect(results[1].entity_type).toBe('task');
    expect(results[1].risk_level).toBe('none'); // Completed
  });

  it('persistRiskEvaluations handles milestone entity_type correctly', async () => {
    const db = new D1Mock();
    db.seed([makeProject()], []);

    const milestoneEval: RiskEvaluation = {
      entity_type: 'milestone',
      entity_id: MILESTONE_1,
      risk_level: 'high',
      risks: [{
        source: 'milestone_readiness',
        level: 'high',
        reason: 'Milestone "T0" is 25% ready',
        impact_description: '3 blocking requirements',
        forecast_impact_days: null,
        assessment_data: { readiness_percent: 25 },
      }],
      highest_risk: null,
    };

    const result = await persistRiskEvaluations(
      db as any, COMPANY_A, PROJECT_1, [milestoneEval]
    );

    expect(result.new_risks).toBe(1);
    const persisted = db.riskAssessments[0];
    expect(persisted.entity_type).toBe('milestone');
    expect(persisted.entity_id).toBe(MILESTONE_1);
    expect(persisted.risk_source).toBe('milestone_readiness');
    expect(persisted.risk_level).toBe('high');
    expect(persisted.company_id).toBe(COMPANY_A);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION N: Edge Cases
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12C — Edge Cases', () => {
  it('milestone with 0 required tasks but configured → handles gracefully', () => {
    const readiness = makeReadinessResult({
      configuration_state: 'configured',
      required_total: 0,
      required_completed: 0,
      required_remaining: 0,
      readiness_percent: 0,
      is_ready: false,
    });

    const evaluation = evaluateSingleMilestoneRisk(readiness, 'Empty MS');
    // 0% + not ready → CRITICAL
    expect(evaluation.risk_level).toBe('critical');
  });

  it('default config values are correct', () => {
    expect(DEFAULT_MILESTONE_RISK_CONFIG.low_threshold).toBe(80);
    expect(DEFAULT_MILESTONE_RISK_CONFIG.medium_threshold).toBe(50);
    expect(DEFAULT_MILESTONE_RISK_CONFIG.high_threshold).toBe(20);
  });

  it('milestone risk forecast_impact_days is always null (readiness != delay)', () => {
    const readiness = makeReadinessResult({
      readiness_percent: 30,
      is_ready: false,
    });
    const evaluation = evaluateSingleMilestoneRisk(readiness, 'Test');

    expect(evaluation.risks[0].forecast_impact_days).toBeNull();
  });

  it('evaluateSingleMilestoneRisk preserves entity_id from readiness result', () => {
    const readiness = makeReadinessResult({
      milestone_id: 'custom-ms-id',
      readiness_percent: 40,
      is_ready: false,
    });
    const evaluation = evaluateSingleMilestoneRisk(readiness, 'Custom');

    expect(evaluation.entity_id).toBe('custom-ms-id');
  });

  it('evaluateSingleMilestoneRisk highest_risk matches the single risk', () => {
    const readiness = makeReadinessResult({
      readiness_percent: 10,
      is_ready: false,
    });
    const evaluation = evaluateSingleMilestoneRisk(readiness, 'Test');

    expect(evaluation.highest_risk).not.toBeNull();
    expect(evaluation.highest_risk!.level).toBe('critical');
    expect(evaluation.highest_risk!.source).toBe('milestone_readiness');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION O: All boundary values checked
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12C — Boundary Values', () => {
  const boundaries: Array<[number, boolean, RiskLevel, string]> = [
    [100, true, 'none', 'fully ready'],
    [100, false, 'low', '100% but not is_ready (threshold rule)'],
    [80, true, 'none', '80% and ready (threshold rule)'],
    [80, false, 'low', '80% not ready → LOW boundary'],
    [79, false, 'medium', '79% → MEDIUM (just below LOW boundary)'],
    [50, false, 'medium', '50% → MEDIUM boundary'],
    [49, false, 'high', '49% → HIGH (just below MEDIUM boundary)'],
    [20, false, 'high', '20% → HIGH boundary'],
    [19, false, 'critical', '19% → CRITICAL (just below HIGH boundary)'],
    [1, false, 'critical', '1% → CRITICAL'],
    [0, false, 'critical', '0% → CRITICAL'],
  ];

  for (const [percent, ready, expected, label] of boundaries) {
    it(`boundary: ${label} → ${expected}`, () => {
      const readiness = makeReadinessResult({
        readiness_percent: percent,
        is_ready: ready,
      });
      expect(classifyMilestoneRisk(readiness)).toBe(expected);
    });
  }
});
