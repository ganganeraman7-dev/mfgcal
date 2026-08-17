/**
 * Test: Phase 12A — Project Risk Engine Foundation
 *
 * Comprehensive tests for:
 *   A. Task overdue risk detection
 *   B. Approaching deadline risk
 *   C. Blocked task detection
 *   D. Critical path risk (elevated severity)
 *   E. Float-based classification (key architectural decision)
 *   F. Forecast variance detection (baseline drift)
 *   G. Completed/skipped tasks produce no risk
 *   H. Batch evaluation (all tasks in single pass)
 *   I. Project risk summary aggregation
 *   J. Risk persistence (create/update/resolve lifecycle)
 *   K. Risk resolution (auto-resolve when condition clears)
 *   L. Company isolation
 *   M. Project isolation
 *   N. Deterministic output (same inputs → same result)
 *   O. Performance (100 tasks evaluated quickly)
 *   P. API endpoint behavior
 *   Q. Configuration overrides
 *   R. Edge cases (null dates, zero-duration tasks)
 */
import { describe, it, expect, beforeEach } from 'vitest';
import {
  evaluateTaskRisk,
  evaluateAllTaskRisks,
  buildProjectRiskSummary,
  persistRiskEvaluations,
  getActiveRisks,
  getEntityRisks,
  getRiskHistory,
  evaluateProjectRisk,
  getProjectRiskSummary,
} from '../src/lib/project-instance/risk-engine';
import {
  compareRiskLevels,
  maxRiskLevel,
  maxRiskLevelFromArray,
  DEFAULT_RISK_THRESHOLDS,
  RISK_LEVEL_ORDER,
  VALID_RISK_LEVELS,
  VALID_RISK_SOURCES,
} from '../src/lib/project-instance/risk-types';
import type {
  RiskLevel,
  RiskSource,
  TaskRiskInput,
  RiskThresholdConfig,
  RiskAssessment,
} from '../src/lib/project-instance/risk-types';

// ─── Test Helpers ─────────────────────────────────────────────────────────────

/** Create a task input with sensible defaults */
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
    planned_finish: '2026-08-10',
    actual_start: '2026-08-01',
    actual_finish: null,
    baseline_start: null,
    baseline_finish: null,
    estimated_duration_days: 5,
    ...overrides,
  };
}

/** Fixed "today" for deterministic testing */
const TODAY = '2026-08-17';

// ─── D1 Mock ──────────────────────────────────────────────────────────────────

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
  public batchCalls: any[][] = [];

  seed(projects: any[], tasks: any[]) {
    this.projects = [...projects];
    this.projectTasks = [...tasks];
    this.riskAssessments = [];
    this.batchCalls = [];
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

    // ── SELECT from project_tasks ────────────────────────────────────
    if (s.includes('from project_tasks') && !s.includes('project_risk')) {
      const projectId = params[0];
      const companyId = params[1];
      let tasks = this.projectTasks.filter(t => t.project_id === projectId && t.company_id === companyId);
      // Phase 12C milestone readiness queries filter by is_milestone = 1
      if (s.includes('is_milestone = 1')) {
        tasks = tasks.filter(t => t.is_milestone === 1);
      }
      // Batch milestone name lookup: SELECT id, task_name FROM project_tasks WHERE id IN (...)
      if (s.includes('id in (') || s.includes('id in(')) {
        tasks = this.projectTasks.filter(t => params.includes(t.id));
      }
      if (mode === 'first') return tasks[0] || null;
      return tasks;
    }

    // ── INSERT into project_risk_assessments ─────────────────────────
    if (s.includes('insert into project_risk_assessments')) {
      const row = {
        id: params[0],
        company_id: params[1],
        project_id: params[2],
        entity_type: params[3],
        entity_id: params[4],
        risk_level: params[5],
        risk_source: params[6],
        risk_reason: params[7],
        impact_description: params[8],
        forecast_impact_days: params[9],
        detected_at: params[10],
        is_active: 1,
        assessed_by: 'system',
        assessment_data: params[11],
        created_at: params[12],
        updated_at: params[13],
        resolved_at: null,
      };
      this.riskAssessments.push(row);
      return null;
    }

    // ── UPDATE project_risk_assessments (resolve) ────────────────────
    if (s.includes('update project_risk_assessments') && s.includes('is_active = 0')) {
      const resolvedAt = params[0];
      const updatedAt = params[1];
      if (s.includes('where id = ?')) {
        const id = params[2];
        const risk = this.riskAssessments.find(r => r.id === id);
        if (risk) {
          risk.is_active = 0;
          risk.resolved_at = resolvedAt;
          risk.updated_at = updatedAt;
        }
      } else if (s.includes('where project_id = ?')) {
        // Bulk resolve for completed projects
        const projectId = params[2];
        const companyId = params[3];
        for (const risk of this.riskAssessments) {
          if (risk.project_id === projectId && risk.company_id === companyId && risk.is_active === 1) {
            risk.is_active = 0;
            risk.resolved_at = resolvedAt;
            risk.updated_at = updatedAt;
          }
        }
      }
      return null;
    }

    // ── UPDATE project_risk_assessments (level change) ───────────────
    if (s.includes('update project_risk_assessments') && s.includes('risk_level = ?')) {
      const riskLevel = params[0];
      const reason = params[1];
      const impact = params[2];
      const forecastDays = params[3];
      const assessmentData = params[4];
      const updatedAt = params[5];
      const id = params[6];
      const risk = this.riskAssessments.find(r => r.id === id);
      if (risk) {
        risk.risk_level = riskLevel;
        risk.risk_reason = reason;
        risk.impact_description = impact;
        risk.forecast_impact_days = forecastDays;
        risk.assessment_data = assessmentData;
        risk.updated_at = updatedAt;
      }
      return null;
    }

    // ── SELECT from project_risk_assessments (active for project) ────
    if (s.includes('from project_risk_assessments') && s.includes('is_active = 1') && s.includes('project_id = ?')) {
      const projectId = params[0];
      const companyId = params[1];
      const risks = this.riskAssessments.filter(
        r => r.project_id === projectId && r.company_id === companyId && r.is_active === 1
      );
      if (mode === 'first') return risks[0] || null;
      return risks;
    }

    // ── SELECT from project_risk_assessments (entity) ────────────────
    if (s.includes('from project_risk_assessments') && s.includes('entity_type = ?') && s.includes('entity_id = ?')) {
      const entityType = params[0];
      const entityId = params[1];
      const companyId = params[2];
      const risks = this.riskAssessments.filter(
        r => r.entity_type === entityType && r.entity_id === entityId && r.company_id === companyId && r.is_active === 1
      );
      return risks;
    }

    // ── SELECT from project_risk_assessments (history) ───────────────
    if (s.includes('from project_risk_assessments') && s.includes('order by detected_at')) {
      const projectId = params[0];
      const companyId = params[1];
      const limit = params[2] || 50;
      const offset = params[3] || 0;
      const risks = this.riskAssessments.filter(
        r => r.project_id === projectId && r.company_id === companyId
      ).slice(offset, offset + limit);
      return risks;
    }

    // Default: empty
    if (mode === 'first') return null;
    return [];
  }
}

// ─── Test Data ────────────────────────────────────────────────────────────────

const COMPANY_A = 'company-a';
const COMPANY_B = 'company-b';
const PROJECT_1 = 'project-1';
const PROJECT_2 = 'project-2';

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

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION A: Task Overdue Risk Detection
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12A — Task Overdue Risk', () => {
  it('detects overdue non-critical task as LOW risk when within float', () => {
    const task = makeTask({
      planned_finish: '2026-08-15', // 2 days overdue (today = 08-17)
      total_float: 5, // 5 days of buffer remain
      is_critical: 0,
    });
    const result = evaluateTaskRisk(task, TODAY);

    expect(result.risk_level).toBe('low');
    expect(result.risks).toHaveLength(1);
    expect(result.risks[0].source).toBe('overdue_task');
    expect(result.risks[0].forecast_impact_days).toBe(2);
  });

  it('detects overdue non-critical task as MEDIUM when float nearly consumed', () => {
    const task = makeTask({
      planned_finish: '2026-08-14', // 3 days overdue
      total_float: 5,
      is_critical: 0,
    });
    const result = evaluateTaskRisk(task, TODAY);

    expect(result.risk_level).toBe('medium');
    expect(result.risks[0].source).toBe('overdue_task');
    expect(result.risks[0].forecast_impact_days).toBe(3);
  });

  it('detects overdue non-critical task as MEDIUM when float exhausted', () => {
    const task = makeTask({
      planned_finish: '2026-08-15', // 2 days overdue
      total_float: 1, // Only 1 day float → exhausted (2 > 1)
      is_critical: 0,
    });
    const result = evaluateTaskRisk(task, TODAY);

    expect(result.risk_level).toBe('medium');
    expect(result.risks[0].assessment_data?.float_consumed).toBe(true);
  });

  it('detects heavily overdue task as HIGH', () => {
    const task = makeTask({
      planned_finish: '2026-08-10', // 7 days overdue
      total_float: 3,
      is_critical: 0,
    });
    const result = evaluateTaskRisk(task, TODAY);

    expect(result.risk_level).toBe('high');
  });

  it('detects extremely overdue task as CRITICAL', () => {
    const task = makeTask({
      planned_finish: '2026-08-03', // 14 days overdue
      total_float: 5,
      is_critical: 0,
    });
    const result = evaluateTaskRisk(task, TODAY);

    expect(result.risk_level).toBe('critical');
  });

  it('includes task name in reason', () => {
    const task = makeTask({
      task_name: 'OP20 Tool Trial',
      planned_finish: '2026-08-15',
      is_critical: 0,
    });
    const result = evaluateTaskRisk(task, TODAY);

    expect(result.risks[0].reason).toContain('OP20 Tool Trial');
    expect(result.risks[0].reason).toContain('2 days overdue');
  });

  it('provides impact description with float remaining', () => {
    const task = makeTask({
      planned_finish: '2026-08-15', // 2 days overdue
      total_float: 5, // 3 days float remaining
      is_critical: 0,
    });
    const result = evaluateTaskRisk(task, TODAY);

    expect(result.risks[0].impact_description).toContain('3 days of float remaining');
  });

  it('provides impact description when float exhausted', () => {
    const task = makeTask({
      planned_finish: '2026-08-12', // 5 days overdue
      total_float: 3, // exhausted by 2
      is_critical: 0,
    });
    const result = evaluateTaskRisk(task, TODAY);

    expect(result.risks[0].impact_description).toContain('Float exhausted');
    expect(result.risks[0].impact_description).toContain('downstream tasks now impacted');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION B: Approaching Deadline Risk
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12A — Approaching Deadline Risk', () => {
  it('detects not-started task due within 3 days', () => {
    const task = makeTask({
      planned_finish: '2026-08-19', // 2 days from now
      status: 'not_started',
      actual_start: null,
      is_critical: 0,
    });
    const result = evaluateTaskRisk(task, TODAY);

    expect(result.risk_level).not.toBe('none');
    const approachingRisk = result.risks.find(r => r.source === 'approaching_deadline');
    expect(approachingRisk).toBeDefined();
    expect(approachingRisk!.reason).toContain('due in 2 days');
    expect(approachingRisk!.reason).toContain('has not started');
  });

  it('does not flag in-progress task with actual start as approaching deadline', () => {
    const task = makeTask({
      planned_finish: '2026-08-19',
      status: 'in_progress',
      actual_start: '2026-08-15', // Already started
      is_critical: 0,
    });
    const result = evaluateTaskRisk(task, TODAY);

    const approachingRisk = result.risks.find(r => r.source === 'approaching_deadline');
    expect(approachingRisk).toBeUndefined();
  });

  it('elevates approaching deadline to MEDIUM for critical path tasks', () => {
    const task = makeTask({
      planned_finish: '2026-08-19', // 2 days remaining
      status: 'not_started',
      actual_start: null,
      is_critical: 1,
    });
    const result = evaluateTaskRisk(task, TODAY);

    const approachingRisk = result.risks.find(r => r.source === 'approaching_deadline');
    expect(approachingRisk).toBeDefined();
    expect(approachingRisk!.level).toBe('medium');
  });

  it('elevates to HIGH when critical path task has 1 day remaining', () => {
    const task = makeTask({
      planned_finish: '2026-08-18', // 1 day remaining
      status: 'not_started',
      actual_start: null,
      is_critical: 1,
    });
    const result = evaluateTaskRisk(task, TODAY);

    const approachingRisk = result.risks.find(r => r.source === 'approaching_deadline');
    expect(approachingRisk).toBeDefined();
    expect(approachingRisk!.level).toBe('high');
  });

  it('does not flag task with deadline >3 days away', () => {
    const task = makeTask({
      planned_finish: '2026-08-25', // 8 days from now
      status: 'not_started',
      actual_start: null,
      is_critical: 0,
    });
    const result = evaluateTaskRisk(task, TODAY);

    const approachingRisk = result.risks.find(r => r.source === 'approaching_deadline');
    expect(approachingRisk).toBeUndefined();
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION C: Blocked Task Detection
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12A — Blocked Task Risk', () => {
  it('detects blocked non-critical task as MEDIUM risk', () => {
    const task = makeTask({
      status: 'blocked',
      is_critical: 0,
      total_float: 5,
    });
    const result = evaluateTaskRisk(task, TODAY);

    expect(result.risk_level).toBe('medium');
    expect(result.risks[0].source).toBe('blocked_task');
    expect(result.risks[0].reason).toContain('is blocked');
  });

  it('detects blocked critical task as HIGH risk', () => {
    const task = makeTask({
      status: 'blocked',
      is_critical: 1,
      total_float: 0,
    });
    const result = evaluateTaskRisk(task, TODAY);

    expect(result.risk_level).toBe('high');
    expect(result.risks[0].source).toBe('blocked_task');
    expect(result.risks[0].impact_description).toContain('Critical path');
  });

  it('detects blocked task with zero float as HIGH even if not formally critical', () => {
    const task = makeTask({
      status: 'blocked',
      is_critical: 0,
      total_float: 0,
    });
    const result = evaluateTaskRisk(task, TODAY);

    expect(result.risk_level).toBe('high');
  });

  it('blocked task does not also produce overdue risk (exclusive)', () => {
    const task = makeTask({
      status: 'blocked',
      planned_finish: '2026-08-10', // Would be overdue
      is_critical: 0,
      total_float: 5,
    });
    const result = evaluateTaskRisk(task, TODAY);

    // Should only have blocked_task source, not overdue_task
    expect(result.risks).toHaveLength(1);
    expect(result.risks[0].source).toBe('blocked_task');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION D: Critical Path Risk (Elevated Severity)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12A — Critical Path Risk', () => {
  it('critical path task 1 day overdue = MEDIUM (minimum for critical)', () => {
    const task = makeTask({
      planned_finish: '2026-08-16', // 1 day overdue
      is_critical: 1,
      total_float: 0,
    });
    const result = evaluateTaskRisk(task, TODAY);

    expect(result.risk_level).toBe('medium');
    expect(result.risks[0].source).toBe('critical_path_delay');
  });

  it('critical path task 3 days overdue = HIGH', () => {
    const task = makeTask({
      planned_finish: '2026-08-14', // 3 days overdue
      is_critical: 1,
      total_float: 0,
    });
    const result = evaluateTaskRisk(task, TODAY);

    expect(result.risk_level).toBe('high');
  });

  it('critical path task 14 days overdue = CRITICAL', () => {
    const task = makeTask({
      planned_finish: '2026-08-03', // 14 days overdue
      is_critical: 1,
      total_float: 0,
    });
    const result = evaluateTaskRisk(task, TODAY);

    expect(result.risk_level).toBe('critical');
  });

  it('uses source critical_path_delay for critical tasks', () => {
    const task = makeTask({
      planned_finish: '2026-08-15',
      is_critical: 1,
      total_float: 0,
    });
    const result = evaluateTaskRisk(task, TODAY);

    expect(result.risks[0].source).toBe('critical_path_delay');
    expect(result.risks[0].impact_description).toContain('Critical path delay');
  });

  it('critical path impact description mentions project completion', () => {
    const task = makeTask({
      planned_finish: '2026-08-14',
      is_critical: 1,
      total_float: 0,
    });
    const result = evaluateTaskRisk(task, TODAY);

    expect(result.risks[0].impact_description).toContain('project completion impact');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION E: Float-Based Classification
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12A — Float-Based Classification', () => {
  it('same overdue days, different float = different risk levels', () => {
    const taskHighFloat = makeTask({
      planned_finish: '2026-08-15', // 2 days overdue
      total_float: 10,
      is_critical: 0,
    });
    const taskLowFloat = makeTask({
      id: 'task-2',
      planned_finish: '2026-08-15', // same 2 days overdue
      total_float: 1, // float consumed
      is_critical: 0,
    });

    const resultHighFloat = evaluateTaskRisk(taskHighFloat, TODAY);
    const resultLowFloat = evaluateTaskRisk(taskLowFloat, TODAY);

    // Same overdue days but different severity due to float
    expect(RISK_LEVEL_ORDER[resultLowFloat.risk_level]).toBeGreaterThan(
      RISK_LEVEL_ORDER[resultHighFloat.risk_level]
    );
  });

  it('task overdue 2 days with 10 days float = LOW risk', () => {
    const task = makeTask({
      planned_finish: '2026-08-15', // 2 days overdue
      total_float: 10,
      is_critical: 0,
    });
    const result = evaluateTaskRisk(task, TODAY);

    expect(result.risk_level).toBe('low');
  });

  it('task overdue 2 days with 0 float on non-critical = MEDIUM (float exhausted)', () => {
    const task = makeTask({
      planned_finish: '2026-08-15', // 2 days overdue
      total_float: 0, // No buffer
      is_critical: 0,
    });
    const result = evaluateTaskRisk(task, TODAY);

    expect(result.risk_level).toBe('medium');
  });

  it('assessment_data includes float_consumed flag', () => {
    const task = makeTask({
      planned_finish: '2026-08-12', // 5 days overdue
      total_float: 3, // consumed
      is_critical: 0,
    });
    const result = evaluateTaskRisk(task, TODAY);

    expect(result.risks[0].assessment_data?.float_consumed).toBe(true);
  });

  it('assessment_data shows float NOT consumed when buffer remains', () => {
    const task = makeTask({
      planned_finish: '2026-08-15', // 2 days overdue
      total_float: 10,
      is_critical: 0,
    });
    const result = evaluateTaskRisk(task, TODAY);

    expect(result.risks[0].assessment_data?.float_consumed).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION F: Forecast Variance (Baseline Drift)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12A — Forecast Variance Risk', () => {
  it('detects slippage from baseline for critical task', () => {
    const task = makeTask({
      planned_finish: '2026-08-24',
      baseline_finish: '2026-08-17', // 7 days of drift
      is_critical: 1,
      status: 'in_progress',
    });
    const result = evaluateTaskRisk(task, TODAY);

    const varianceRisk = result.risks.find(r => r.source === 'forecast_variance');
    expect(varianceRisk).toBeDefined();
    expect(varianceRisk!.level).toBe('high');
    expect(varianceRisk!.forecast_impact_days).toBe(7);
    expect(varianceRisk!.reason).toContain('slipped 7 days from baseline');
  });

  it('detects small slippage from baseline for non-critical as LOW or NONE', () => {
    const task = makeTask({
      planned_finish: '2026-08-20',
      baseline_finish: '2026-08-18', // 2 days drift, non-critical
      is_critical: 0,
      status: 'in_progress',
    });
    const result = evaluateTaskRisk(task, TODAY);

    const varianceRisk = result.risks.find(r => r.source === 'forecast_variance');
    // 2 days drift on non-critical = none (below medium threshold of 3)
    expect(varianceRisk).toBeUndefined();
  });

  it('does not flag variance when no baseline exists', () => {
    const task = makeTask({
      planned_finish: '2026-08-20',
      baseline_finish: null, // No baseline set
      is_critical: 1,
      status: 'in_progress',
    });
    const result = evaluateTaskRisk(task, TODAY);

    const varianceRisk = result.risks.find(r => r.source === 'forecast_variance');
    expect(varianceRisk).toBeUndefined();
  });

  it('does not flag variance when planned is same as or earlier than baseline', () => {
    const task = makeTask({
      planned_finish: '2026-08-17',
      baseline_finish: '2026-08-20', // Ahead of baseline
      is_critical: 1,
      status: 'in_progress',
    });
    const result = evaluateTaskRisk(task, TODAY);

    const varianceRisk = result.risks.find(r => r.source === 'forecast_variance');
    expect(varianceRisk).toBeUndefined();
  });

  it('does not flag variance for completed tasks', () => {
    const task = makeTask({
      planned_finish: '2026-08-24',
      baseline_finish: '2026-08-17',
      is_critical: 1,
      status: 'completed',
    });
    const result = evaluateTaskRisk(task, TODAY);

    expect(result.risk_level).toBe('none');
    expect(result.risks).toHaveLength(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION G: Completed/Skipped Tasks Produce No Risk
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12A — No Risk for Completed/Skipped Tasks', () => {
  it('completed task produces no risk even if overdue', () => {
    const task = makeTask({
      status: 'completed',
      planned_finish: '2026-08-10', // Would be 7 days overdue
      actual_finish: '2026-08-12', // Finished 2 days late but done
      is_critical: 1,
    });
    const result = evaluateTaskRisk(task, TODAY);

    expect(result.risk_level).toBe('none');
    expect(result.risks).toHaveLength(0);
    expect(result.highest_risk).toBeNull();
  });

  it('skipped task produces no risk', () => {
    const task = makeTask({
      status: 'skipped',
      planned_finish: '2026-08-10',
      is_critical: 1,
    });
    const result = evaluateTaskRisk(task, TODAY);

    expect(result.risk_level).toBe('none');
    expect(result.risks).toHaveLength(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION H: Batch Evaluation
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12A — Batch Evaluation', () => {
  it('evaluates all tasks in a single pass', () => {
    const tasks: TaskRiskInput[] = [
      makeTask({ id: 'task-1', planned_finish: '2026-08-10', is_critical: 0, total_float: 3 }), // overdue
      makeTask({ id: 'task-2', status: 'completed' }), // no risk
      makeTask({ id: 'task-3', status: 'blocked', is_critical: 1 }), // blocked
      makeTask({ id: 'task-4', planned_finish: '2026-08-25', status: 'not_started' }), // future
      makeTask({ id: 'task-5', planned_finish: '2026-08-16', is_critical: 1, total_float: 0 }), // critical overdue
    ];

    const results = evaluateAllTaskRisks(tasks, TODAY);

    expect(results).toHaveLength(5);
    expect(results[0].risk_level).not.toBe('none'); // overdue
    expect(results[1].risk_level).toBe('none'); // completed
    expect(results[2].risk_level).not.toBe('none'); // blocked
    expect(results[3].risk_level).toBe('none'); // future (no risk)
    expect(results[4].risk_level).not.toBe('none'); // critical overdue
  });

  it('returns entity_type = task for all evaluations', () => {
    const tasks: TaskRiskInput[] = [
      makeTask({ id: 'task-1', planned_finish: '2026-08-10' }),
      makeTask({ id: 'task-2', status: 'blocked' }),
    ];

    const results = evaluateAllTaskRisks(tasks, TODAY);

    results.forEach(r => expect(r.entity_type).toBe('task'));
  });

  it('preserves entity_id mapping', () => {
    const tasks: TaskRiskInput[] = [
      makeTask({ id: 'alpha' }),
      makeTask({ id: 'beta' }),
      makeTask({ id: 'gamma' }),
    ];

    const results = evaluateAllTaskRisks(tasks, TODAY);

    expect(results[0].entity_id).toBe('alpha');
    expect(results[1].entity_id).toBe('beta');
    expect(results[2].entity_id).toBe('gamma');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION I: Project Risk Summary Aggregation
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12A — Project Risk Summary', () => {
  it('aggregates task evaluations into project summary', () => {
    const tasks: TaskRiskInput[] = [
      makeTask({ id: 't1', planned_finish: '2026-08-10', is_critical: 0, total_float: 3 }), // HIGH (7 days, float exhausted)
      makeTask({ id: 't2', planned_finish: '2026-08-14', is_critical: 1, total_float: 0 }), // HIGH (critical, 3 days)
      makeTask({ id: 't3', status: 'completed' }), // NONE
      makeTask({ id: 't4', status: 'blocked', is_critical: 0, total_float: 5 }), // MEDIUM
      makeTask({ id: 't5', planned_finish: '2026-08-25' }), // NONE (future)
    ];

    const evaluations = evaluateAllTaskRisks(tasks, TODAY);
    const summary = buildProjectRiskSummary(PROJECT_1, evaluations, TODAY);

    expect(summary.project_id).toBe(PROJECT_1);
    expect(summary.overall_risk_level).not.toBe('none');
    expect(summary.tasks_at_risk).toBe(3); // t1, t2, t4
    expect(summary.top_risks.length).toBeGreaterThan(0);
    expect(summary.risk_explanation).toContain('task');
  });

  it('returns NONE overall when all tasks are healthy', () => {
    const tasks: TaskRiskInput[] = [
      makeTask({ id: 't1', status: 'completed' }),
      makeTask({ id: 't2', status: 'completed' }),
      makeTask({ id: 't3', planned_finish: '2026-08-25', status: 'in_progress', actual_start: '2026-08-10' }),
    ];

    const evaluations = evaluateAllTaskRisks(tasks, TODAY);
    const summary = buildProjectRiskSummary(PROJECT_1, evaluations, TODAY);

    expect(summary.overall_risk_level).toBe('none');
    expect(summary.tasks_at_risk).toBe(0);
    expect(summary.critical_risks).toBe(0);
    expect(summary.high_risks).toBe(0);
    expect(summary.risk_explanation).toContain('on track');
  });

  it('top_risks limited to 5 highest severity', () => {
    const tasks: TaskRiskInput[] = Array.from({ length: 10 }, (_, i) =>
      makeTask({
        id: `t${i}`,
        planned_finish: `2026-08-${String(10 + i).padStart(2, '0')}`, // All overdue
        is_critical: i < 5 ? 1 : 0,
        total_float: 0,
      })
    );

    const evaluations = evaluateAllTaskRisks(tasks, TODAY);
    const summary = buildProjectRiskSummary(PROJECT_1, evaluations, TODAY);

    expect(summary.top_risks.length).toBeLessThanOrEqual(5);
  });

  it('risk_explanation is human-readable', () => {
    const tasks: TaskRiskInput[] = [
      makeTask({ id: 't1', planned_finish: '2026-08-03', is_critical: 1, total_float: 0 }), // CRITICAL
    ];

    const evaluations = evaluateAllTaskRisks(tasks, TODAY);
    const summary = buildProjectRiskSummary(PROJECT_1, evaluations, TODAY);

    expect(summary.risk_explanation).toContain('CRITICAL');
    expect(summary.risk_explanation).toContain('critical risk');
    expect(summary.risk_explanation).toContain('Primary concern');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION J: Risk Persistence Lifecycle
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12A — Risk Persistence', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    db.seed(
      [makeProject()],
      [
        { ...makeTask({ id: 'task-1', planned_finish: '2026-08-10' }), project_id: PROJECT_1, company_id: COMPANY_A },
      ]
    );
  });

  it('creates new risk assessments for detected risks', async () => {
    const evaluations = evaluateAllTaskRisks(
      [makeTask({ id: 'task-1', planned_finish: '2026-08-10', total_float: 3 })],
      TODAY
    );

    const result = await persistRiskEvaluations(db as any, COMPANY_A, PROJECT_1, evaluations);

    expect(result.new_risks).toBeGreaterThan(0);
    expect(db.riskAssessments.length).toBeGreaterThan(0);
    expect(db.riskAssessments[0].company_id).toBe(COMPANY_A);
    expect(db.riskAssessments[0].project_id).toBe(PROJECT_1);
    expect(db.riskAssessments[0].is_active).toBe(1);
    expect(db.riskAssessments[0].assessed_by).toBe('system');
  });

  it('resolves risks when conditions clear', async () => {
    // First evaluation: risk detected
    const overdueTask = makeTask({ id: 'task-1', planned_finish: '2026-08-10', total_float: 3 });
    const evals1 = evaluateAllTaskRisks([overdueTask], TODAY);
    await persistRiskEvaluations(db as any, COMPANY_A, PROJECT_1, evals1);
    expect(db.riskAssessments[0].is_active).toBe(1);

    // Second evaluation: task completed (risk should resolve)
    const completedTask = makeTask({ id: 'task-1', status: 'completed' });
    const evals2 = evaluateAllTaskRisks([completedTask], TODAY);
    await persistRiskEvaluations(db as any, COMPANY_A, PROJECT_1, evals2);

    expect(db.riskAssessments[0].is_active).toBe(0);
    expect(db.riskAssessments[0].resolved_at).not.toBeNull();
  });

  it('updates risk level when severity changes', async () => {
    // First: LOW risk (2 days overdue, 10 float)
    const task1 = makeTask({ id: 'task-1', planned_finish: '2026-08-15', total_float: 10 });
    const evals1 = evaluateAllTaskRisks([task1], TODAY);
    await persistRiskEvaluations(db as any, COMPANY_A, PROJECT_1, evals1);
    const initialLevel = db.riskAssessments[0].risk_level;

    // Second: risk worsens (7 days overdue now, float exceeded)
    const task2 = makeTask({ id: 'task-1', planned_finish: '2026-08-10', total_float: 3 });
    const evals2 = evaluateAllTaskRisks([task2], '2026-08-17');
    await persistRiskEvaluations(db as any, COMPANY_A, PROJECT_1, evals2);

    // Level should have been updated
    expect(RISK_LEVEL_ORDER[db.riskAssessments[0].risk_level as RiskLevel])
      .toBeGreaterThanOrEqual(RISK_LEVEL_ORDER[initialLevel as RiskLevel]);
  });

  it('counts resolved risks correctly', async () => {
    // Setup: existing active risk
    db.seedRisks([{
      id: 'existing-risk-1',
      company_id: COMPANY_A,
      project_id: PROJECT_1,
      entity_type: 'task',
      entity_id: 'task-1',
      risk_source: 'overdue_task',
      risk_level: 'high',
      risk_reason: 'Test',
      is_active: 1,
      resolved_at: null,
    }]);

    // Task is now completed → no risks detected
    const evals = evaluateAllTaskRisks([makeTask({ id: 'task-1', status: 'completed' })], TODAY);
    const result = await persistRiskEvaluations(db as any, COMPANY_A, PROJECT_1, evals);

    expect(result.resolved_risks).toBe(1);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION K: Risk Resolution
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12A — Risk Resolution', () => {
  it('auto-resolves risk when task is completed', async () => {
    const db = new D1Mock();
    db.seed([makeProject()], []);
    db.seedRisks([{
      id: 'risk-1',
      company_id: COMPANY_A,
      project_id: PROJECT_1,
      entity_type: 'task',
      entity_id: 'task-1',
      risk_source: 'overdue_task',
      risk_level: 'high',
      risk_reason: 'Overdue',
      is_active: 1,
      resolved_at: null,
    }]);

    const evals = evaluateAllTaskRisks([makeTask({ id: 'task-1', status: 'completed' })], TODAY);
    await persistRiskEvaluations(db as any, COMPANY_A, PROJECT_1, evals);

    expect(db.riskAssessments[0].is_active).toBe(0);
    expect(db.riskAssessments[0].resolved_at).toBeTruthy();
  });

  it('auto-resolves all risks for completed project', async () => {
    const db = new D1Mock();
    db.seed([makeProject({ status: 'completed' })], []);
    db.seedRisks([
      { id: 'r1', company_id: COMPANY_A, project_id: PROJECT_1, entity_type: 'task', entity_id: 't1', risk_source: 'overdue_task', risk_level: 'high', is_active: 1, resolved_at: null },
      { id: 'r2', company_id: COMPANY_A, project_id: PROJECT_1, entity_type: 'task', entity_id: 't2', risk_source: 'blocked_task', risk_level: 'medium', is_active: 1, resolved_at: null },
    ]);

    const result = await evaluateProjectRisk(db as any, COMPANY_A, PROJECT_1);

    expect(result.success).toBe(true);
    // All risks should be resolved
    expect(db.riskAssessments.every(r => r.is_active === 0)).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION L: Company Isolation
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12A — Company Isolation', () => {
  it('evaluateProjectRisk returns not found for wrong company', async () => {
    const db = new D1Mock();
    db.seed([makeProject({ company_id: COMPANY_A })], []);

    const result = await evaluateProjectRisk(db as any, COMPANY_B, PROJECT_1);

    expect(result.success).toBe(false);
    expect(result.error).toContain('not found');
  });

  it('getProjectRiskSummary rejects cross-company access', async () => {
    const db = new D1Mock();
    db.seed([makeProject({ company_id: COMPANY_A })], []);

    const result = await getProjectRiskSummary(db as any, COMPANY_B, PROJECT_1);

    expect(result.success).toBe(false);
    expect(result.error).toContain('not found');
  });

  it('getActiveRisks only returns risks for specified company', async () => {
    const db = new D1Mock();
    db.seed([], []);
    db.seedRisks([
      { id: 'r1', company_id: COMPANY_A, project_id: PROJECT_1, entity_type: 'task', entity_id: 't1', risk_source: 'overdue_task', risk_level: 'high', is_active: 1 },
      { id: 'r2', company_id: COMPANY_B, project_id: PROJECT_1, entity_type: 'task', entity_id: 't2', risk_source: 'overdue_task', risk_level: 'medium', is_active: 1 },
    ]);

    const resultA = await getActiveRisks(db as any, COMPANY_A, PROJECT_1);
    const resultB = await getActiveRisks(db as any, COMPANY_B, PROJECT_1);

    expect(resultA.success).toBe(true);
    expect(resultA.data!.length).toBe(1);
    expect(resultA.data![0].company_id).toBe(COMPANY_A);

    expect(resultB.success).toBe(true);
    expect(resultB.data!.length).toBe(1);
    expect(resultB.data![0].company_id).toBe(COMPANY_B);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION M: Project Isolation
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12A — Project Isolation', () => {
  it('evaluateProjectRisk scopes to specific project', async () => {
    const db = new D1Mock();
    db.seed(
      [makeProject({ id: PROJECT_1 }), makeProject({ id: PROJECT_2 })],
      [
        { ...makeTask({ id: 'p1-t1', planned_finish: '2026-08-10' }), project_id: PROJECT_1, company_id: COMPANY_A },
        { ...makeTask({ id: 'p2-t1', planned_finish: '2026-08-10' }), project_id: PROJECT_2, company_id: COMPANY_A },
      ]
    );

    await evaluateProjectRisk(db as any, COMPANY_A, PROJECT_1);

    // Only project_1 tasks should produce risks
    const p1Risks = db.riskAssessments.filter(r => r.project_id === PROJECT_1);
    const p2Risks = db.riskAssessments.filter(r => r.project_id === PROJECT_2);

    expect(p1Risks.length).toBeGreaterThan(0);
    expect(p2Risks.length).toBe(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION N: Deterministic Output
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12A — Deterministic Output', () => {
  it('same inputs produce identical risk assessments', () => {
    const task = makeTask({
      planned_finish: '2026-08-12',
      is_critical: 1,
      total_float: 0,
    });

    const result1 = evaluateTaskRisk(task, TODAY);
    const result2 = evaluateTaskRisk(task, TODAY);

    expect(result1.risk_level).toBe(result2.risk_level);
    expect(result1.risks.length).toBe(result2.risks.length);
    expect(result1.risks[0].source).toBe(result2.risks[0].source);
    expect(result1.risks[0].level).toBe(result2.risks[0].level);
    expect(result1.risks[0].reason).toBe(result2.risks[0].reason);
  });

  it('different dates produce different results (time sensitivity)', () => {
    const task = makeTask({
      planned_finish: '2026-08-18',
      status: 'in_progress',
      actual_start: '2026-08-15',
      is_critical: 0,
      total_float: 5,
    });

    const resultBefore = evaluateTaskRisk(task, '2026-08-10'); // 8 days before due → no risk
    const resultAfter = evaluateTaskRisk(task, '2026-08-25'); // 7 days after due → HIGH risk

    expect(resultBefore.risk_level).toBe('none');
    expect(resultAfter.risk_level).not.toBe('none');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION O: Performance
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12A — Performance', () => {
  it('evaluates 100 tasks in under 50ms', () => {
    const tasks: TaskRiskInput[] = Array.from({ length: 100 }, (_, i) =>
      makeTask({
        id: `task-${i}`,
        planned_finish: i % 3 === 0 ? '2026-08-10' : '2026-08-25', // Mix of overdue and future
        is_critical: i % 5 === 0 ? 1 : 0,
        total_float: i % 4,
        status: i % 7 === 0 ? 'blocked' : (i % 10 === 0 ? 'completed' : 'in_progress'),
      })
    );

    const start = performance.now();
    const results = evaluateAllTaskRisks(tasks, TODAY);
    const elapsed = performance.now() - start;

    expect(results).toHaveLength(100);
    expect(elapsed).toBeLessThan(50); // Should be microseconds for pure calculations
  });

  it('evaluates 500 tasks (project limit) in under 100ms', () => {
    const tasks: TaskRiskInput[] = Array.from({ length: 500 }, (_, i) =>
      makeTask({
        id: `task-${i}`,
        planned_finish: `2026-08-${String((i % 28) + 1).padStart(2, '0')}`,
        is_critical: i < 20 ? 1 : 0,
        total_float: i % 10,
        status: ['not_started', 'in_progress', 'blocked', 'completed', 'skipped'][i % 5] as any,
      })
    );

    const start = performance.now();
    const results = evaluateAllTaskRisks(tasks, TODAY);
    const elapsed = performance.now() - start;

    expect(results).toHaveLength(500);
    expect(elapsed).toBeLessThan(100);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION P: API Query Functions
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12A — Query Functions', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    db.seed([makeProject()], []);
    db.seedRisks([
      { id: 'r1', company_id: COMPANY_A, project_id: PROJECT_1, entity_type: 'task', entity_id: 't1', risk_source: 'overdue_task', risk_level: 'high', risk_reason: 'Test overdue', is_active: 1, detected_at: '2026-08-17 10:00:00', resolved_at: null },
      { id: 'r2', company_id: COMPANY_A, project_id: PROJECT_1, entity_type: 'task', entity_id: 't2', risk_source: 'blocked_task', risk_level: 'medium', risk_reason: 'Test blocked', is_active: 1, detected_at: '2026-08-17 11:00:00', resolved_at: null },
      { id: 'r3', company_id: COMPANY_A, project_id: PROJECT_1, entity_type: 'task', entity_id: 't3', risk_source: 'overdue_task', risk_level: 'low', risk_reason: 'Resolved', is_active: 0, detected_at: '2026-08-16 10:00:00', resolved_at: '2026-08-17 09:00:00' },
    ]);
  });

  it('getActiveRisks returns only active risks', async () => {
    const result = await getActiveRisks(db as any, COMPANY_A, PROJECT_1);

    expect(result.success).toBe(true);
    expect(result.data!.length).toBe(2);
    expect(result.data!.every(r => r.is_active === 1)).toBe(true);
  });

  it('getEntityRisks returns risks for specific entity', async () => {
    const result = await getEntityRisks(db as any, COMPANY_A, 'task', 't1');

    expect(result.success).toBe(true);
    expect(result.data!.length).toBe(1);
    expect(result.data![0].entity_id).toBe('t1');
  });

  it('getRiskHistory returns both active and resolved', async () => {
    const result = await getRiskHistory(db as any, COMPANY_A, PROJECT_1);

    expect(result.success).toBe(true);
    expect(result.data!.length).toBe(3); // 2 active + 1 resolved
  });

  it('getRiskHistory supports pagination', async () => {
    const result = await getRiskHistory(db as any, COMPANY_A, PROJECT_1, { limit: 1, offset: 0 });

    expect(result.success).toBe(true);
    expect(result.data!.length).toBe(1);
  });

  it('getProjectRiskSummary aggregates correctly', async () => {
    const result = await getProjectRiskSummary(db as any, COMPANY_A, PROJECT_1);

    expect(result.success).toBe(true);
    expect(result.data!.project_id).toBe(PROJECT_1);
    expect(result.data!.overall_risk_level).toBe('high');
    expect(result.data!.tasks_at_risk).toBe(2);
    expect(result.data!.high_risks).toBe(1);
    expect(result.data!.medium_risks).toBe(1);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION Q: Configuration Overrides
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12A — Configuration', () => {
  it('respects custom approaching_deadline_days', () => {
    const config: RiskThresholdConfig = {
      ...DEFAULT_RISK_THRESHOLDS,
      approaching_deadline_days: 7, // Extended window
    };
    const task = makeTask({
      planned_finish: '2026-08-22', // 5 days from TODAY
      status: 'not_started',
      actual_start: null,
    });

    const resultDefault = evaluateTaskRisk(task, TODAY); // Default: 3 days window
    const resultCustom = evaluateTaskRisk(task, TODAY, config); // Custom: 7 days window

    // Default won't flag it (5 days > 3)
    const defaultApproaching = resultDefault.risks.find(r => r.source === 'approaching_deadline');
    expect(defaultApproaching).toBeUndefined();

    // Custom will flag it (5 days <= 7)
    const customApproaching = resultCustom.risks.find(r => r.source === 'approaching_deadline');
    expect(customApproaching).toBeDefined();
  });

  it('respects custom overdue thresholds', () => {
    const config: RiskThresholdConfig = {
      ...DEFAULT_RISK_THRESHOLDS,
      medium_overdue_days: 5, // Raised from 3
      high_overdue_days_absolute: 10, // Raised from 7
    };
    const task = makeTask({
      planned_finish: '2026-08-14', // 3 days overdue
      total_float: 10,
      is_critical: 0,
    });

    const resultDefault = evaluateTaskRisk(task, TODAY);
    const resultCustom = evaluateTaskRisk(task, TODAY, config);

    // Default: 3 days overdue = MEDIUM
    expect(resultDefault.risk_level).toBe('medium');
    // Custom: 3 days < 5 = LOW (not yet medium threshold)
    expect(resultCustom.risk_level).toBe('low');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION R: Edge Cases
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12A — Edge Cases', () => {
  it('task with null planned_finish produces no overdue/approaching risk', () => {
    const task = makeTask({
      planned_finish: null,
      planned_start: null,
      is_critical: 0,
    });
    const result = evaluateTaskRisk(task, TODAY);

    const dateRisks = result.risks.filter(r =>
      r.source === 'overdue_task' || r.source === 'approaching_deadline'
    );
    expect(dateRisks).toHaveLength(0);
  });

  it('task with zero duration still evaluates correctly', () => {
    const task = makeTask({
      estimated_duration_days: 0,
      planned_start: '2026-08-17',
      planned_finish: '2026-08-17', // Same day milestone
      status: 'not_started',
      actual_start: null,
      is_milestone: 1,
    });
    const result = evaluateTaskRisk(task, TODAY);

    // Due today, not started = approaching deadline
    const approachingRisk = result.risks.find(r => r.source === 'approaching_deadline');
    expect(approachingRisk).toBeDefined();
  });

  it('handles empty task list gracefully', () => {
    const results = evaluateAllTaskRisks([], TODAY);
    expect(results).toHaveLength(0);

    const summary = buildProjectRiskSummary(PROJECT_1, results, TODAY);
    expect(summary.overall_risk_level).toBe('none');
    expect(summary.tasks_at_risk).toBe(0);
  });

  it('highest_risk is the most severe among detected risks', () => {
    const task = makeTask({
      planned_finish: '2026-08-10', // 7 days overdue
      is_critical: 1,
      total_float: 0,
      baseline_finish: '2026-08-05', // Also has variance
    });
    const result = evaluateTaskRisk(task, TODAY);

    expect(result.highest_risk).not.toBeNull();
    // The highest_risk should be the one with the worst level
    for (const risk of result.risks) {
      expect(RISK_LEVEL_ORDER[result.highest_risk!.level])
        .toBeGreaterThanOrEqual(RISK_LEVEL_ORDER[risk.level]);
    }
  });

  it('multiple risks can coexist for the same task', () => {
    const task = makeTask({
      planned_finish: '2026-08-10', // overdue
      is_critical: 1,
      total_float: 0,
      baseline_finish: '2026-08-05', // baseline variance too
    });
    const result = evaluateTaskRisk(task, TODAY);

    // Should have both critical_path_delay and forecast_variance
    const sources = result.risks.map(r => r.source);
    expect(sources).toContain('critical_path_delay');
    expect(sources).toContain('forecast_variance');
    expect(result.risks.length).toBeGreaterThanOrEqual(2);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// UTILITY FUNCTION TESTS
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12A — Risk Utility Functions', () => {
  it('compareRiskLevels orders correctly', () => {
    expect(compareRiskLevels('critical', 'none')).toBeGreaterThan(0);
    expect(compareRiskLevels('none', 'critical')).toBeLessThan(0);
    expect(compareRiskLevels('medium', 'medium')).toBe(0);
    expect(compareRiskLevels('high', 'low')).toBeGreaterThan(0);
  });

  it('maxRiskLevel returns the higher level', () => {
    expect(maxRiskLevel('low', 'high')).toBe('high');
    expect(maxRiskLevel('critical', 'medium')).toBe('critical');
    expect(maxRiskLevel('none', 'none')).toBe('none');
  });

  it('maxRiskLevelFromArray handles all cases', () => {
    expect(maxRiskLevelFromArray([])).toBe('none');
    expect(maxRiskLevelFromArray(['low', 'medium', 'high'])).toBe('high');
    expect(maxRiskLevelFromArray(['none', 'none'])).toBe('none');
    expect(maxRiskLevelFromArray(['critical'])).toBe('critical');
  });

  it('RISK_LEVEL_ORDER is properly ordered', () => {
    expect(RISK_LEVEL_ORDER.none).toBe(0);
    expect(RISK_LEVEL_ORDER.low).toBe(1);
    expect(RISK_LEVEL_ORDER.medium).toBe(2);
    expect(RISK_LEVEL_ORDER.high).toBe(3);
    expect(RISK_LEVEL_ORDER.critical).toBe(4);
  });

  it('VALID_RISK_LEVELS contains all levels', () => {
    expect(VALID_RISK_LEVELS).toContain('none');
    expect(VALID_RISK_LEVELS).toContain('low');
    expect(VALID_RISK_LEVELS).toContain('medium');
    expect(VALID_RISK_LEVELS).toContain('high');
    expect(VALID_RISK_LEVELS).toContain('critical');
  });

  it('VALID_RISK_SOURCES contains all sources', () => {
    expect(VALID_RISK_SOURCES).toContain('overdue_task');
    expect(VALID_RISK_SOURCES).toContain('approaching_deadline');
    expect(VALID_RISK_SOURCES).toContain('dependency_delay');
    expect(VALID_RISK_SOURCES).toContain('blocked_task');
    expect(VALID_RISK_SOURCES).toContain('milestone_readiness');
    expect(VALID_RISK_SOURCES).toContain('schedule_overrun');
    expect(VALID_RISK_SOURCES).toContain('critical_path_delay');
    expect(VALID_RISK_SOURCES).toContain('forecast_variance');
  });

  it('DEFAULT_RISK_THRESHOLDS are reasonable values', () => {
    expect(DEFAULT_RISK_THRESHOLDS.approaching_deadline_days).toBeGreaterThan(0);
    expect(DEFAULT_RISK_THRESHOLDS.medium_overdue_days).toBeGreaterThan(0);
    expect(DEFAULT_RISK_THRESHOLDS.high_overdue_days_absolute).toBeGreaterThan(DEFAULT_RISK_THRESHOLDS.medium_overdue_days);
    expect(DEFAULT_RISK_THRESHOLDS.critical_overdue_days).toBeGreaterThan(DEFAULT_RISK_THRESHOLDS.high_overdue_days_absolute);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// FULL EVALUATION ORCHESTRATOR
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12A — evaluateProjectRisk Orchestrator', () => {
  it('loads tasks and evaluates in one call', async () => {
    const db = new D1Mock();
    db.seed(
      [makeProject()],
      [
        { ...makeTask({ id: 't1', planned_finish: '2026-08-10', total_float: 3 }), project_id: PROJECT_1, company_id: COMPANY_A },
        { ...makeTask({ id: 't2', status: 'completed' }), project_id: PROJECT_1, company_id: COMPANY_A },
        { ...makeTask({ id: 't3', status: 'blocked', is_critical: 1 }), project_id: PROJECT_1, company_id: COMPANY_A },
      ]
    );

    const result = await evaluateProjectRisk(db as any, COMPANY_A, PROJECT_1, { today: TODAY });

    expect(result.success).toBe(true);
    expect(result.data!.project_id).toBe(PROJECT_1);
    expect(result.data!.evaluations.length).toBe(3);
    expect(result.data!.new_risks).toBeGreaterThan(0);
  });

  it('accepts today override for deterministic testing', async () => {
    const db = new D1Mock();
    db.seed(
      [makeProject()],
      [
        { ...makeTask({ id: 't1', planned_finish: '2026-08-20' }), project_id: PROJECT_1, company_id: COMPANY_A },
      ]
    );

    const resultBefore = await evaluateProjectRisk(db as any, COMPANY_A, PROJECT_1, { today: '2026-08-15' });
    const resultAfter = await evaluateProjectRisk(db as any, COMPANY_A, PROJECT_1, { today: '2026-08-25' });

    // Before: not overdue
    expect(resultBefore.data!.evaluations[0].risk_level).toBe('none');
    // After: overdue
    expect(resultAfter.data!.evaluations[0].risk_level).not.toBe('none');
  });

  it('rejects evaluation for non-existent project', async () => {
    const db = new D1Mock();
    db.seed([], []);

    const result = await evaluateProjectRisk(db as any, COMPANY_A, 'nonexistent');

    expect(result.success).toBe(false);
    expect(result.error).toContain('not found');
  });

  it('resolves all risks for cancelled project', async () => {
    const db = new D1Mock();
    db.seed([makeProject({ status: 'cancelled' })], []);
    db.seedRisks([
      { id: 'r1', company_id: COMPANY_A, project_id: PROJECT_1, entity_type: 'task', entity_id: 't1', risk_source: 'overdue_task', risk_level: 'high', is_active: 1, resolved_at: null },
    ]);

    const result = await evaluateProjectRisk(db as any, COMPANY_A, PROJECT_1);

    expect(result.success).toBe(true);
    expect(result.data!.evaluations).toHaveLength(0);
    expect(db.riskAssessments[0].is_active).toBe(0);
  });
});
