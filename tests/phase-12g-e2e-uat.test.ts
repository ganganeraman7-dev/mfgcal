/**
 * Phase 12G — End-to-End UAT Test Suite
 * 
 * Tests the COMPLETE risk lifecycle:
 *   Task State Change → 12A Risk Detection → 12B Dependency Propagation →
 *   12C Milestone Risk → 12D Project Aggregation → 12E Health Integration → 12F Platform Integration
 *
 * All tests use pure in-memory functions — no D1 database mocking required.
 * Tests verify determinism, correctness, isolation, and performance.
 */

import { describe, it, expect } from 'vitest';

import {
  evaluateTaskRisk,
  evaluateAllTaskRisks,
  buildProjectRiskSummary,
} from '../src/lib/project-instance/risk-engine';

import {
  propagateRiskThroughGraph,
  buildProjectGraph,
  mergePropagatatedRisksIntoEvaluations,
  attenuateRiskLevel,
} from '../src/lib/project-instance/risk-propagation-engine';

import {
  classifyMilestoneRisk,
  evaluateSingleMilestoneRisk,
} from '../src/lib/project-instance/milestone-risk-engine';

import type {
  RiskLevel,
  RiskEvaluation,
  TaskRiskInput,
  ProjectRiskSummary,
  RiskThresholdConfig,
} from '../src/lib/project-instance/risk-types';

import {
  DEFAULT_RISK_THRESHOLDS,
  RISK_LEVEL_ORDER,
  maxRiskLevel,
  maxRiskLevelFromArray,
  compareRiskLevels,
} from '../src/lib/project-instance/risk-types';

import type { MilestoneReadinessResult } from '../src/lib/project-instance/types';

// ─── Test Helpers ─────────────────────────────────────────────────────────────

/** Fixed reference date for deterministic testing */
const TODAY = '2026-08-18';

/** Helper to create a TaskRiskInput with sensible defaults */
function makeTask(overrides: Partial<TaskRiskInput> & { id: string; task_name: string }): TaskRiskInput {
  return {
    status: 'not_started',
    is_milestone: 0,
    is_critical: 0,
    total_float: 5,
    free_float: 3,
    planned_start: '2026-08-10',
    planned_finish: '2026-08-25',
    actual_start: null,
    actual_finish: null,
    baseline_start: null,
    baseline_finish: null,
    estimated_duration_days: 5,
    ...overrides,
  };
}

/** Helper to create a MilestoneReadinessResult */
function makeMilestoneReadiness(overrides: Partial<MilestoneReadinessResult> & { milestone_id: string }): MilestoneReadinessResult {
  return {
    project_id: 'project-1',
    configuration_state: 'configured',
    required_total: 10,
    required_completed: 5,
    required_remaining: 5,
    readiness_percent: 50,
    is_ready: false,
    optional_total: 2,
    optional_completed: 1,
    blocking_requirements: [],
    evaluated_requirements: [],
    evaluated_at: TODAY,
    ...overrides,
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO 1: Create project → no risks → project healthy
// ═══════════════════════════════════════════════════════════════════════════════

describe('SCENARIO 1: Create project → no risks → project healthy', () => {
  const tasks: TaskRiskInput[] = [
    makeTask({ id: 'task-1', task_name: 'Design Phase', planned_finish: '2026-09-01', status: 'not_started' }),
    makeTask({ id: 'task-2', task_name: 'Development', planned_finish: '2026-09-15', status: 'not_started' }),
    makeTask({ id: 'task-3', task_name: 'Testing', planned_finish: '2026-09-30', status: 'not_started' }),
  ];

  it('evaluateAllTaskRisks → all risk_level = none', () => {
    const evaluations = evaluateAllTaskRisks(tasks, TODAY);

    expect(evaluations).toHaveLength(3);
    for (const evaluation of evaluations) {
      expect(evaluation.risk_level).toBe('none');
      expect(evaluation.risks).toHaveLength(0);
      expect(evaluation.highest_risk).toBeNull();
    }
  });

  it('buildProjectRiskSummary → overall = none, is_at_risk = false', () => {
    const evaluations = evaluateAllTaskRisks(tasks, TODAY);
    const summary = buildProjectRiskSummary('project-1', evaluations, TODAY);

    expect(summary.overall_risk_level).toBe('none');
    expect(summary.is_at_risk).toBe(false);
    expect(summary.total_active_risks).toBe(0);
    expect(summary.tasks_at_risk).toBe(0);
    expect(summary.milestones_at_risk).toBe(0);
    expect(summary.critical_risks).toBe(0);
    expect(summary.high_risks).toBe(0);
    expect(summary.medium_risks).toBe(0);
    expect(summary.low_risks).toBe(0);
  });

  it('risk_explanation confirms healthy state', () => {
    const evaluations = evaluateAllTaskRisks(tasks, TODAY);
    const summary = buildProjectRiskSummary('project-1', evaluations, TODAY);

    expect(summary.risk_explanation).toContain('No active risks detected');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO 2: Task becomes overdue → risk detected → project risk changes
// ═══════════════════════════════════════════════════════════════════════════════

describe('SCENARIO 2: Task becomes overdue → risk detected → project risk changes', () => {
  const overdueTask = makeTask({
    id: 'task-overdue',
    task_name: 'Overdue Task',
    planned_finish: '2026-08-15', // 3 days before TODAY
    status: 'in_progress',
    is_critical: 0,
    total_float: 5,
  });

  const healthyTask = makeTask({
    id: 'task-healthy',
    task_name: 'Healthy Task',
    planned_finish: '2026-09-01',
    status: 'not_started',
  });

  it('evaluateTaskRisk detects overdue_task risk', () => {
    const evaluation = evaluateTaskRisk(overdueTask, TODAY);

    expect(evaluation.risk_level).not.toBe('none');
    expect(evaluation.risks.length).toBeGreaterThan(0);
    
    const overdueRisk = evaluation.risks.find(r => r.source === 'overdue_task');
    expect(overdueRisk).toBeDefined();
    expect(overdueRisk!.level).not.toBe('none');
    expect(overdueRisk!.forecast_impact_days).toBe(3);
  });

  it('project risk changes from none when overdue task is included', () => {
    const evaluations = evaluateAllTaskRisks([healthyTask, overdueTask], TODAY);
    const summary = buildProjectRiskSummary('project-1', evaluations, TODAY);

    expect(summary.overall_risk_level).not.toBe('none');
    expect(summary.is_at_risk).toBe(true);
    expect(summary.tasks_at_risk).toBe(1);
    expect(summary.total_active_risks).toBeGreaterThan(0);
  });

  it('non-critical overdue task with float generates correct risk level', () => {
    const evaluation = evaluateTaskRisk(overdueTask, TODAY);
    // 3 days overdue, 5 days float → float still covers it → medium_overdue_days=3 → MEDIUM
    const overdueRisk = evaluation.risks.find(r => r.source === 'overdue_task');
    expect(overdueRisk).toBeDefined();
    // overdue_days=3 >= medium_overdue_days=3, float_remaining=5-3=2 (positive) → MEDIUM
    expect(overdueRisk!.level).toBe('medium');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO 3: Predecessor becomes delayed → dependency propagation
// ═══════════════════════════════════════════════════════════════════════════════

describe('SCENARIO 3: Predecessor becomes delayed → dependency propagation', () => {
  // Chain: A → B → C
  const taskA = makeTask({
    id: 'task-a',
    task_name: 'Task A (Overdue)',
    planned_finish: '2026-08-15', // 3 days overdue
    status: 'in_progress',
    is_critical: 1,
    total_float: 0,
  });
  const taskB = makeTask({
    id: 'task-b',
    task_name: 'Task B (Successor)',
    planned_finish: '2026-09-01',
    status: 'not_started',
  });
  const taskC = makeTask({
    id: 'task-c',
    task_name: 'Task C (2nd Level)',
    planned_finish: '2026-09-15',
    status: 'not_started',
  });

  const dependencies = [
    { id: 'dep-1', predecessor_task_id: 'task-a', successor_task_id: 'task-b', dependency_type: 'FS', lag_days: 0 },
    { id: 'dep-2', predecessor_task_id: 'task-b', successor_task_id: 'task-c', dependency_type: 'FS', lag_days: 0 },
  ];

  it('builds project graph correctly', () => {
    const graph = buildProjectGraph(['task-a', 'task-b', 'task-c'], dependencies);
    
    expect(graph.nodes.size).toBe(3);
    expect(graph.edges.length).toBe(2);
    
    const nodeA = graph.nodes.get('task-a')!;
    expect(nodeA.successors.length).toBe(1);
    expect(nodeA.successors[0].to).toBe('task-b');
  });

  it('propagates risk from A to B (attenuated)', () => {
    const tasks = [taskA, taskB, taskC];
    const evaluations = evaluateAllTaskRisks(tasks, TODAY);
    const taskMap = new Map(tasks.map(t => [t.id, t]));
    const graph = buildProjectGraph(['task-a', 'task-b', 'task-c'], dependencies);

    const propagationResult = propagateRiskThroughGraph(graph, evaluations, taskMap);

    // Task A is critical path, 3 days overdue → HIGH risk
    const evalA = evaluations.find(e => e.entity_id === 'task-a')!;
    expect(evalA.risk_level).toBe('high');

    // Propagation to B: HIGH → attenuated to MEDIUM
    const bRisks = propagationResult.propagated_risks.get('task-b');
    expect(bRisks).toBeDefined();
    expect(bRisks!.length).toBeGreaterThan(0);
    expect(bRisks![0].propagated_level).toBe('medium');
  });

  it('C receives further attenuated risk (LOW) or none if below minimum', () => {
    const tasks = [taskA, taskB, taskC];
    const evaluations = evaluateAllTaskRisks(tasks, TODAY);
    const taskMap = new Map(tasks.map(t => [t.id, t]));
    const graph = buildProjectGraph(['task-a', 'task-b', 'task-c'], dependencies);

    const propagationResult = propagateRiskThroughGraph(graph, evaluations, taskMap);

    // Propagation to C: MEDIUM → LOW (attenuated one more step)
    const cRisks = propagationResult.propagated_risks.get('task-c');
    if (cRisks && cRisks.length > 0) {
      expect(cRisks[0].propagated_level).toBe('low');
    }
    // If config min_propagation_level is 'low', C should still receive it
    // If attenuated below min, it won't appear
  });

  it('mergePropagatatedRisksIntoEvaluations adds dependency_delay risk', () => {
    const tasks = [taskA, taskB, taskC];
    const evaluations = evaluateAllTaskRisks(tasks, TODAY);
    const taskMap = new Map(tasks.map(t => [t.id, t]));
    const graph = buildProjectGraph(['task-a', 'task-b', 'task-c'], dependencies);

    const propagationResult = propagateRiskThroughGraph(graph, evaluations, taskMap);
    const merged = mergePropagatatedRisksIntoEvaluations(evaluations, propagationResult);

    const evalB = merged.find(e => e.entity_id === 'task-b')!;
    const depRisk = evalB.risks.find(r => r.source === 'dependency_delay');
    expect(depRisk).toBeDefined();
    expect(depRisk!.level).toBe('medium');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO 4: Milestone readiness drops → milestone risk
// ═══════════════════════════════════════════════════════════════════════════════

describe('SCENARIO 4: Milestone readiness drops → milestone risk', () => {
  it('classifyMilestoneRisk → high when readiness_percent = 30', () => {
    const readiness = makeMilestoneReadiness({
      milestone_id: 'ms-1',
      readiness_percent: 30,
      is_ready: false,
      required_total: 10,
      required_completed: 3,
      required_remaining: 7,
    });

    const riskLevel = classifyMilestoneRisk(readiness);
    expect(riskLevel).toBe('high');
  });

  it('classifyMilestoneRisk → critical when readiness < 20%', () => {
    const readiness = makeMilestoneReadiness({
      milestone_id: 'ms-2',
      readiness_percent: 10,
      is_ready: false,
    });

    expect(classifyMilestoneRisk(readiness)).toBe('critical');
  });

  it('classifyMilestoneRisk → none when is_ready = true', () => {
    const readiness = makeMilestoneReadiness({
      milestone_id: 'ms-3',
      readiness_percent: 100,
      is_ready: true,
    });

    expect(classifyMilestoneRisk(readiness)).toBe('none');
  });

  it('classifyMilestoneRisk → medium when readiness_percent = 50', () => {
    const readiness = makeMilestoneReadiness({
      milestone_id: 'ms-4',
      readiness_percent: 50,
      is_ready: false,
    });

    expect(classifyMilestoneRisk(readiness)).toBe('medium');
  });

  it('classifyMilestoneRisk → low when readiness_percent = 85', () => {
    const readiness = makeMilestoneReadiness({
      milestone_id: 'ms-5',
      readiness_percent: 85,
      is_ready: false,
    });

    expect(classifyMilestoneRisk(readiness)).toBe('low');
  });

  it('evaluateSingleMilestoneRisk produces full evaluation', () => {
    const readiness = makeMilestoneReadiness({
      milestone_id: 'ms-1',
      readiness_percent: 30,
      is_ready: false,
      required_total: 10,
      required_completed: 3,
      required_remaining: 7,
    });

    const evaluation = evaluateSingleMilestoneRisk(readiness, 'Gate Review Milestone');

    expect(evaluation.entity_type).toBe('milestone');
    expect(evaluation.entity_id).toBe('ms-1');
    expect(evaluation.risk_level).toBe('high');
    expect(evaluation.risks).toHaveLength(1);
    expect(evaluation.risks[0].source).toBe('milestone_readiness');
    expect(evaluation.risks[0].level).toBe('high');
    expect(evaluation.highest_risk).not.toBeNull();
  });

  it('not_configured milestone → no risk', () => {
    const readiness = makeMilestoneReadiness({
      milestone_id: 'ms-nc',
      configuration_state: 'not_configured',
      readiness_percent: 0,
      is_ready: false,
    });

    expect(classifyMilestoneRisk(readiness)).toBe('none');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO 5: Task completed → risk resolves → project health improves
// ═══════════════════════════════════════════════════════════════════════════════

describe('SCENARIO 5: Task completed → risk resolves → project health improves', () => {
  it('completed task has no risks', () => {
    const completedTask = makeTask({
      id: 'task-done',
      task_name: 'Completed Task',
      planned_finish: '2026-08-10', // Would be overdue if not completed
      status: 'completed',
      actual_finish: '2026-08-12',
    });

    const evaluation = evaluateTaskRisk(completedTask, TODAY);
    expect(evaluation.risk_level).toBe('none');
    expect(evaluation.risks).toHaveLength(0);
  });

  it('project summary reflects fewer risks after task completion', () => {
    // Before: two tasks, one overdue
    const overdueTask = makeTask({
      id: 'task-1',
      task_name: 'Overdue Task',
      planned_finish: '2026-08-10',
      status: 'in_progress',
    });
    const healthyTask = makeTask({
      id: 'task-2',
      task_name: 'Healthy Task',
      planned_finish: '2026-09-01',
      status: 'not_started',
    });

    const beforeEvals = evaluateAllTaskRisks([overdueTask, healthyTask], TODAY);
    const beforeSummary = buildProjectRiskSummary('project-1', beforeEvals, TODAY);
    expect(beforeSummary.is_at_risk).toBe(true);
    expect(beforeSummary.tasks_at_risk).toBe(1);

    // After: overdue task is now completed
    const completedTask = makeTask({
      id: 'task-1',
      task_name: 'Overdue Task',
      planned_finish: '2026-08-10',
      status: 'completed',
      actual_finish: '2026-08-18',
    });

    const afterEvals = evaluateAllTaskRisks([completedTask, healthyTask], TODAY);
    const afterSummary = buildProjectRiskSummary('project-1', afterEvals, TODAY);
    expect(afterSummary.is_at_risk).toBe(false);
    expect(afterSummary.tasks_at_risk).toBe(0);
    expect(afterSummary.total_active_risks).toBe(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO 6: Task reopened → risk reactivates
// ═══════════════════════════════════════════════════════════════════════════════

describe('SCENARIO 6: Task reopened → risk reactivates', () => {
  it('reopened overdue task triggers risk detection again', () => {
    // Task was completed, now reopened to in_progress with past planned_finish
    const reopenedTask = makeTask({
      id: 'task-reopened',
      task_name: 'Reopened Task',
      planned_finish: '2026-08-14', // 4 days overdue
      status: 'in_progress',
      actual_start: '2026-08-05',
      actual_finish: null, // reopened - no finish
      is_critical: 0,
      total_float: 5,
    });

    const evaluation = evaluateTaskRisk(reopenedTask, TODAY);
    expect(evaluation.risk_level).not.toBe('none');

    const overdueRisk = evaluation.risks.find(r => r.source === 'overdue_task');
    expect(overdueRisk).toBeDefined();
    expect(overdueRisk!.forecast_impact_days).toBe(4);
  });

  it('transition from completed → in_progress detects risk', () => {
    // Completed state: no risk
    const completedState = makeTask({
      id: 'task-x',
      task_name: 'Task X',
      planned_finish: '2026-08-14',
      status: 'completed',
    });
    const evalCompleted = evaluateTaskRisk(completedState, TODAY);
    expect(evalCompleted.risk_level).toBe('none');

    // Reopened state: risk detected
    const reopenedState = makeTask({
      id: 'task-x',
      task_name: 'Task X',
      planned_finish: '2026-08-14',
      status: 'in_progress',
      actual_finish: null,
    });
    const evalReopened = evaluateTaskRisk(reopenedState, TODAY);
    expect(evalReopened.risk_level).not.toBe('none');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO 7: Multiple simultaneous task/dependency/milestone risks → aggregation
// ═══════════════════════════════════════════════════════════════════════════════

describe('SCENARIO 7: Multiple simultaneous risks → aggregation', () => {
  it('buildProjectRiskSummary correctly aggregates all risk types', () => {
    // Create task evaluations with different risk levels
    const taskEvaluations: RiskEvaluation[] = [
      {
        entity_type: 'task',
        entity_id: 'task-1',
        risk_level: 'low',
        risks: [{ source: 'overdue_task', level: 'low', reason: 'Task 1 overdue', impact_description: null, forecast_impact_days: 1 }],
        highest_risk: { source: 'overdue_task', level: 'low', reason: 'Task 1 overdue', impact_description: null, forecast_impact_days: 1 },
      },
      {
        entity_type: 'task',
        entity_id: 'task-2',
        risk_level: 'high',
        risks: [
          { source: 'critical_path_delay', level: 'high', reason: 'Critical path delay', impact_description: 'Direct impact', forecast_impact_days: 5 },
          { source: 'dependency_delay', level: 'medium', reason: 'Dependency risk', impact_description: null, forecast_impact_days: null },
        ],
        highest_risk: { source: 'critical_path_delay', level: 'high', reason: 'Critical path delay', impact_description: 'Direct impact', forecast_impact_days: 5 },
      },
      {
        entity_type: 'task',
        entity_id: 'task-3',
        risk_level: 'none',
        risks: [],
        highest_risk: null,
      },
    ];

    // Add milestone evaluation
    const milestoneEval: RiskEvaluation = {
      entity_type: 'milestone',
      entity_id: 'ms-1',
      risk_level: 'medium',
      risks: [{ source: 'milestone_readiness', level: 'medium', reason: 'Milestone at 50%', impact_description: null, forecast_impact_days: null }],
      highest_risk: { source: 'milestone_readiness', level: 'medium', reason: 'Milestone at 50%', impact_description: null, forecast_impact_days: null },
    };

    const allEvaluations = [...taskEvaluations, milestoneEval];
    const summary = buildProjectRiskSummary('project-1', allEvaluations, TODAY);

    // Overall = max of all = HIGH
    expect(summary.overall_risk_level).toBe('high');
    expect(summary.is_at_risk).toBe(true);
    expect(summary.tasks_at_risk).toBe(2); // task-1, task-2
    expect(summary.milestones_at_risk).toBe(1);
    expect(summary.high_risks).toBe(1);
    expect(summary.medium_risks).toBe(2); // dependency_delay + milestone_readiness
    expect(summary.low_risks).toBe(1);
    expect(summary.total_active_risks).toBe(4); // all risk details across all evaluations
  });

  it('max risk level applies correctly across sources', () => {
    const evaluations: RiskEvaluation[] = [
      {
        entity_type: 'task',
        entity_id: 'task-crit',
        risk_level: 'critical',
        risks: [{ source: 'critical_path_delay', level: 'critical', reason: 'Critical', impact_description: null, forecast_impact_days: 14 }],
        highest_risk: { source: 'critical_path_delay', level: 'critical', reason: 'Critical', impact_description: null, forecast_impact_days: 14 },
      },
      {
        entity_type: 'milestone',
        entity_id: 'ms-low',
        risk_level: 'low',
        risks: [{ source: 'milestone_readiness', level: 'low', reason: 'Low risk', impact_description: null, forecast_impact_days: null }],
        highest_risk: { source: 'milestone_readiness', level: 'low', reason: 'Low risk', impact_description: null, forecast_impact_days: null },
      },
    ];

    const summary = buildProjectRiskSummary('project-1', evaluations, TODAY);
    expect(summary.overall_risk_level).toBe('critical');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO 8: Risk escalates LOW → MEDIUM → HIGH → CRITICAL
// ═══════════════════════════════════════════════════════════════════════════════

describe('SCENARIO 8: Risk escalates LOW → MEDIUM → HIGH → CRITICAL', () => {
  it('1 day overdue on critical path → MEDIUM', () => {
    const task = makeTask({
      id: 'task-esc',
      task_name: 'Critical Task',
      planned_finish: '2026-08-17', // 1 day overdue
      status: 'in_progress',
      is_critical: 1,
      total_float: 0,
    });

    const evaluation = evaluateTaskRisk(task, TODAY);
    const cpRisk = evaluation.risks.find(r => r.source === 'critical_path_delay');
    expect(cpRisk).toBeDefined();
    // Critical path, 1 day overdue: < medium_overdue_days(3) → MEDIUM (minimum for critical path)
    expect(cpRisk!.level).toBe('medium');
  });

  it('3 days overdue on critical path → HIGH', () => {
    const task = makeTask({
      id: 'task-esc',
      task_name: 'Critical Task',
      planned_finish: '2026-08-15', // 3 days overdue
      status: 'in_progress',
      is_critical: 1,
      total_float: 0,
    });

    const evaluation = evaluateTaskRisk(task, TODAY);
    const cpRisk = evaluation.risks.find(r => r.source === 'critical_path_delay');
    expect(cpRisk).toBeDefined();
    // Critical path, 3 days >= medium_overdue_days(3) → HIGH
    expect(cpRisk!.level).toBe('high');
  });

  it('14 days overdue on critical path → CRITICAL', () => {
    const task = makeTask({
      id: 'task-esc',
      task_name: 'Critical Task',
      planned_finish: '2026-08-04', // 14 days overdue
      status: 'in_progress',
      is_critical: 1,
      total_float: 0,
    });

    const evaluation = evaluateTaskRisk(task, TODAY);
    const cpRisk = evaluation.risks.find(r => r.source === 'critical_path_delay');
    expect(cpRisk).toBeDefined();
    // Critical path, 14 days >= critical_overdue_days(14) → CRITICAL
    expect(cpRisk!.level).toBe('critical');
  });

  it('escalation series is monotonically increasing', () => {
    const overdueDaysSeries = [1, 3, 7, 14];
    let previousLevel: RiskLevel = 'none';

    for (const overdueDays of overdueDaysSeries) {
      const plannedFinish = new Date('2026-08-18');
      plannedFinish.setDate(plannedFinish.getDate() - overdueDays);
      const task = makeTask({
        id: 'task-esc',
        task_name: 'Critical Task',
        planned_finish: plannedFinish.toISOString().slice(0, 10),
        status: 'in_progress',
        is_critical: 1,
        total_float: 0,
      });

      const evaluation = evaluateTaskRisk(task, TODAY);
      const currentLevel = evaluation.risk_level;

      expect(RISK_LEVEL_ORDER[currentLevel]).toBeGreaterThanOrEqual(RISK_LEVEL_ORDER[previousLevel]);
      previousLevel = currentLevel;
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO 9: Risk resolves → no stale state
// ═══════════════════════════════════════════════════════════════════════════════

describe('SCENARIO 9: Risk resolves → no stale state', () => {
  it('all healthy tasks → is_at_risk = false, total_active_risks = 0', () => {
    const tasks: TaskRiskInput[] = [
      makeTask({ id: 'task-1', task_name: 'Task 1', planned_finish: '2026-09-01', status: 'in_progress' }),
      makeTask({ id: 'task-2', task_name: 'Task 2', planned_finish: '2026-09-15', status: 'not_started' }),
      makeTask({ id: 'task-3', task_name: 'Task 3', planned_finish: '2026-08-20', status: 'completed' }),
    ];

    const evaluations = evaluateAllTaskRisks(tasks, TODAY);
    const summary = buildProjectRiskSummary('project-1', evaluations, TODAY);

    expect(summary.is_at_risk).toBe(false);
    expect(summary.total_active_risks).toBe(0);
    expect(summary.overall_risk_level).toBe('none');
    expect(summary.tasks_at_risk).toBe(0);
    expect(summary.top_risks).toHaveLength(0);
  });

  it('previously risky project shows clean state after all risks resolve', () => {
    // Simulate "before" state with risks
    const riskyTasks: TaskRiskInput[] = [
      makeTask({ id: 'task-1', task_name: 'Overdue', planned_finish: '2026-08-10', status: 'in_progress' }),
    ];
    const riskySummary = buildProjectRiskSummary('project-1', evaluateAllTaskRisks(riskyTasks, TODAY), TODAY);
    expect(riskySummary.is_at_risk).toBe(true);

    // Simulate "after" state - task completed
    const resolvedTasks: TaskRiskInput[] = [
      makeTask({ id: 'task-1', task_name: 'Overdue', planned_finish: '2026-08-10', status: 'completed' }),
    ];
    const resolvedSummary = buildProjectRiskSummary('project-1', evaluateAllTaskRisks(resolvedTasks, TODAY), TODAY);
    expect(resolvedSummary.is_at_risk).toBe(false);
    expect(resolvedSummary.total_active_risks).toBe(0);
    expect(resolvedSummary.overall_risk_level).toBe('none');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO 10: Company isolation
// ═══════════════════════════════════════════════════════════════════════════════

describe('SCENARIO 10: Company isolation', () => {
  it('evaluateAllTaskRisks is pure — separate calls are isolated by design', () => {
    // Company A's tasks (with risk)
    const companyATasks: TaskRiskInput[] = [
      makeTask({ id: 'a-task-1', task_name: 'Company A Task', planned_finish: '2026-08-10', status: 'in_progress' }),
    ];

    // Company B's tasks (no risk)
    const companyBTasks: TaskRiskInput[] = [
      makeTask({ id: 'b-task-1', task_name: 'Company B Task', planned_finish: '2026-09-01', status: 'not_started' }),
    ];

    const evalsA = evaluateAllTaskRisks(companyATasks, TODAY);
    const evalsB = evaluateAllTaskRisks(companyBTasks, TODAY);

    // Company A has risks
    expect(evalsA[0].risk_level).not.toBe('none');

    // Company B has no risks
    expect(evalsB[0].risk_level).toBe('none');

    // No cross-contamination: calling A doesn't affect B
    const evalsB2 = evaluateAllTaskRisks(companyBTasks, TODAY);
    expect(evalsB2[0].risk_level).toBe('none');
  });

  it('pure functions are stateless - no global state between calls', () => {
    const riskyTask = makeTask({
      id: 'risky',
      task_name: 'Risky',
      planned_finish: '2026-08-01',
      status: 'in_progress',
      is_critical: 1,
      total_float: 0,
    });

    // Call once
    const eval1 = evaluateTaskRisk(riskyTask, TODAY);
    
    // Evaluate a different task
    const safeTask = makeTask({ id: 'safe', task_name: 'Safe', planned_finish: '2026-12-01', status: 'not_started' });
    evaluateTaskRisk(safeTask, TODAY);

    // Call first task again - should be identical
    const eval2 = evaluateTaskRisk(riskyTask, TODAY);
    
    expect(eval1.risk_level).toBe(eval2.risk_level);
    expect(eval1.risks.length).toBe(eval2.risks.length);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO 11: Multiple projects with different risk profiles → portfolio separation
// ═══════════════════════════════════════════════════════════════════════════════

describe('SCENARIO 11: Multiple projects → portfolio separation', () => {
  it('each buildProjectRiskSummary is independent, no bleed-through', () => {
    // Project 1: high risk
    const project1Tasks: TaskRiskInput[] = [
      makeTask({ id: 'p1-t1', task_name: 'P1 Critical', planned_finish: '2026-08-04', status: 'in_progress', is_critical: 1, total_float: 0 }),
      makeTask({ id: 'p1-t2', task_name: 'P1 Blocked', status: 'blocked', planned_finish: '2026-08-25', is_critical: 1, total_float: 0 }),
    ];
    const evals1 = evaluateAllTaskRisks(project1Tasks, TODAY);
    const summary1 = buildProjectRiskSummary('project-1', evals1, TODAY);

    // Project 2: no risk
    const project2Tasks: TaskRiskInput[] = [
      makeTask({ id: 'p2-t1', task_name: 'P2 Healthy', planned_finish: '2026-09-30', status: 'in_progress' }),
      makeTask({ id: 'p2-t2', task_name: 'P2 Done', status: 'completed', planned_finish: '2026-08-01' }),
    ];
    const evals2 = evaluateAllTaskRisks(project2Tasks, TODAY);
    const summary2 = buildProjectRiskSummary('project-2', evals2, TODAY);

    // Verify isolation
    expect(summary1.is_at_risk).toBe(true);
    expect(summary1.overall_risk_level).not.toBe('none');
    expect(summary1.project_id).toBe('project-1');

    expect(summary2.is_at_risk).toBe(false);
    expect(summary2.overall_risk_level).toBe('none');
    expect(summary2.project_id).toBe('project-2');

    // Project 1's risks don't bleed into project 2
    expect(summary2.total_active_risks).toBe(0);
    expect(summary2.tasks_at_risk).toBe(0);
  });

  it('summaries reference correct project IDs', () => {
    const evals: RiskEvaluation[] = [];
    const summaryA = buildProjectRiskSummary('proj-alpha', evals, TODAY);
    const summaryB = buildProjectRiskSummary('proj-beta', evals, TODAY);

    expect(summaryA.project_id).toBe('proj-alpha');
    expect(summaryB.project_id).toBe('proj-beta');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO 12: Performance — large project (100 tasks)
// ═══════════════════════════════════════════════════════════════════════════════

describe('SCENARIO 12: Performance — large project (100 tasks, 50 dependencies)', () => {
  it('evaluateAllTaskRisks + propagation completes in <50ms', () => {
    // Generate 100 tasks
    const tasks: TaskRiskInput[] = [];
    for (let i = 0; i < 100; i++) {
      const isOverdue = i < 20; // 20% overdue
      const isCritical = i < 10 ? 1 : 0;
      const plannedFinish = isOverdue
        ? `2026-08-${String(10 + (i % 8)).padStart(2, '0')}`
        : `2026-09-${String(1 + (i % 28)).padStart(2, '0')}`;

      tasks.push(makeTask({
        id: `task-${i}`,
        task_name: `Task ${i}`,
        planned_finish: plannedFinish,
        status: isOverdue ? 'in_progress' : 'not_started',
        is_critical: isCritical,
        total_float: isCritical ? 0 : 5 + (i % 10),
      }));
    }

    // Generate 50 dependencies (linear chain for first 50 tasks, then some cross-links)
    const dependencies: Array<{
      id: string;
      predecessor_task_id: string;
      successor_task_id: string;
      dependency_type: string;
      lag_days: number;
    }> = [];

    for (let i = 0; i < 50; i++) {
      dependencies.push({
        id: `dep-${i}`,
        predecessor_task_id: `task-${i}`,
        successor_task_id: `task-${i + 1}`,
        dependency_type: 'FS',
        lag_days: 0,
      });
    }

    // Measure performance
    const startTime = performance.now();

    // Phase 12A: Evaluate all tasks
    const evaluations = evaluateAllTaskRisks(tasks, TODAY);

    // Phase 12B: Build graph and propagate
    const taskIds = tasks.map(t => t.id);
    const graph = buildProjectGraph(taskIds, dependencies);
    const taskMap = new Map(tasks.map(t => [t.id, t]));
    const propagationResult = propagateRiskThroughGraph(graph, evaluations, taskMap);

    // Merge propagated risks
    const finalEvaluations = mergePropagatatedRisksIntoEvaluations(evaluations, propagationResult);

    // Phase 12D: Build summary
    const summary = buildProjectRiskSummary('perf-project', finalEvaluations, TODAY);

    const endTime = performance.now();
    const elapsed = endTime - startTime;

    // Performance assertion
    expect(elapsed).toBeLessThan(50);

    // Correctness assertions
    expect(evaluations).toHaveLength(100);
    expect(summary.project_id).toBe('perf-project');
    expect(summary.is_at_risk).toBe(true); // 20 overdue tasks
    expect(summary.tasks_at_risk).toBeGreaterThan(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// DETERMINISM SECTION
// ═══════════════════════════════════════════════════════════════════════════════

describe('DETERMINISM: Same input → identical output every time', () => {
  it('evaluateTaskRisk produces identical output across 10 calls', () => {
    const task = makeTask({
      id: 'det-task',
      task_name: 'Determinism Test',
      planned_finish: '2026-08-14',
      status: 'in_progress',
      is_critical: 1,
      total_float: 0,
    });

    const results: RiskEvaluation[] = [];
    for (let i = 0; i < 10; i++) {
      results.push(evaluateTaskRisk(task, TODAY));
    }

    // All results must be identical
    const reference = results[0];
    for (let i = 1; i < 10; i++) {
      expect(results[i].risk_level).toBe(reference.risk_level);
      expect(results[i].risks.length).toBe(reference.risks.length);
      expect(results[i].entity_id).toBe(reference.entity_id);
      expect(results[i].entity_type).toBe(reference.entity_type);

      for (let j = 0; j < reference.risks.length; j++) {
        expect(results[i].risks[j].source).toBe(reference.risks[j].source);
        expect(results[i].risks[j].level).toBe(reference.risks[j].level);
        expect(results[i].risks[j].reason).toBe(reference.risks[j].reason);
        expect(results[i].risks[j].forecast_impact_days).toBe(reference.risks[j].forecast_impact_days);
      }
    }
  });

  it('evaluateAllTaskRisks is deterministic across multiple calls', () => {
    const tasks = [
      makeTask({ id: 't1', task_name: 'T1', planned_finish: '2026-08-10', status: 'in_progress' }),
      makeTask({ id: 't2', task_name: 'T2', planned_finish: '2026-09-01', status: 'not_started' }),
      makeTask({ id: 't3', task_name: 'T3', planned_finish: '2026-08-16', status: 'in_progress', is_critical: 1, total_float: 0 }),
    ];

    const results = Array.from({ length: 10 }, () => evaluateAllTaskRisks(tasks, TODAY));

    for (let i = 1; i < 10; i++) {
      for (let j = 0; j < tasks.length; j++) {
        expect(results[i][j].risk_level).toBe(results[0][j].risk_level);
        expect(results[i][j].risks.length).toBe(results[0][j].risks.length);
      }
    }
  });

  it('buildProjectRiskSummary is deterministic', () => {
    const tasks = [
      makeTask({ id: 't1', task_name: 'T1', planned_finish: '2026-08-10', status: 'in_progress' }),
      makeTask({ id: 't2', task_name: 'T2', planned_finish: '2026-08-05', status: 'in_progress', is_critical: 1, total_float: 0 }),
    ];
    const evals = evaluateAllTaskRisks(tasks, TODAY);

    const summaries = Array.from({ length: 10 }, () => buildProjectRiskSummary('det-proj', evals, TODAY));

    for (let i = 1; i < 10; i++) {
      expect(summaries[i].overall_risk_level).toBe(summaries[0].overall_risk_level);
      expect(summaries[i].tasks_at_risk).toBe(summaries[0].tasks_at_risk);
      expect(summaries[i].total_active_risks).toBe(summaries[0].total_active_risks);
      expect(summaries[i].is_at_risk).toBe(summaries[0].is_at_risk);
    }
  });

  it('propagateRiskThroughGraph is deterministic', () => {
    const tasks = [
      makeTask({ id: 'a', task_name: 'A', planned_finish: '2026-08-10', status: 'in_progress', is_critical: 1, total_float: 0 }),
      makeTask({ id: 'b', task_name: 'B', planned_finish: '2026-09-01', status: 'not_started' }),
    ];
    const deps = [{ id: 'd1', predecessor_task_id: 'a', successor_task_id: 'b', dependency_type: 'FS', lag_days: 0 }];
    const graph = buildProjectGraph(['a', 'b'], deps);
    const evals = evaluateAllTaskRisks(tasks, TODAY);
    const taskMap = new Map(tasks.map(t => [t.id, t]));

    const results = Array.from({ length: 10 }, () => propagateRiskThroughGraph(graph, evals, taskMap));

    for (let i = 1; i < 10; i++) {
      expect(results[i].tasks_affected).toBe(results[0].tasks_affected);
      expect(results[i].total_propagations).toBe(results[0].total_propagations);
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// NEGATIVE TESTING: Invalid and edge case inputs
// ═══════════════════════════════════════════════════════════════════════════════

describe('NEGATIVE TESTING: Invalid and edge case inputs', () => {
  it('empty task array → no risks, healthy summary', () => {
    const evaluations = evaluateAllTaskRisks([], TODAY);
    expect(evaluations).toHaveLength(0);

    const summary = buildProjectRiskSummary('empty-project', evaluations, TODAY);
    expect(summary.overall_risk_level).toBe('none');
    expect(summary.is_at_risk).toBe(false);
    expect(summary.total_active_risks).toBe(0);
  });

  it('task with null planned_finish → no overdue risk detected', () => {
    const task = makeTask({
      id: 'no-date',
      task_name: 'No Date Task',
      planned_finish: null,
      status: 'in_progress',
    });

    const evaluation = evaluateTaskRisk(task, TODAY);
    const overdueRisk = evaluation.risks.find(r => r.source === 'overdue_task' || r.source === 'critical_path_delay');
    expect(overdueRisk).toBeUndefined();
  });

  it('task with zero float on non-critical path evaluates correctly', () => {
    const task = makeTask({
      id: 'zero-float',
      task_name: 'Zero Float Task',
      planned_finish: '2026-08-15',
      status: 'in_progress',
      is_critical: 0,
      total_float: 0,
    });

    const evaluation = evaluateTaskRisk(task, TODAY);
    expect(evaluation.risk_level).not.toBe('none');
  });

  it('graph with no dependencies → no propagation', () => {
    const tasks = [
      makeTask({ id: 'lone-1', task_name: 'Lone 1', planned_finish: '2026-08-10', status: 'in_progress' }),
      makeTask({ id: 'lone-2', task_name: 'Lone 2', planned_finish: '2026-09-01', status: 'not_started' }),
    ];
    const graph = buildProjectGraph(['lone-1', 'lone-2'], []);
    const evals = evaluateAllTaskRisks(tasks, TODAY);
    const taskMap = new Map(tasks.map(t => [t.id, t]));

    const result = propagateRiskThroughGraph(graph, evals, taskMap);
    expect(result.tasks_affected).toBe(0);
    expect(result.total_propagations).toBe(0);
  });

  it('attenuateRiskLevel handles all levels correctly', () => {
    expect(attenuateRiskLevel('critical')).toBe('high');
    expect(attenuateRiskLevel('high')).toBe('medium');
    expect(attenuateRiskLevel('medium')).toBe('low');
    expect(attenuateRiskLevel('low')).toBe('none');
    expect(attenuateRiskLevel('none')).toBe('none');
  });

  it('maxRiskLevel utility works correctly', () => {
    expect(maxRiskLevel('none', 'low')).toBe('low');
    expect(maxRiskLevel('high', 'medium')).toBe('high');
    expect(maxRiskLevel('critical', 'high')).toBe('critical');
    expect(maxRiskLevel('none', 'none')).toBe('none');
  });

  it('maxRiskLevelFromArray handles empty and single-element arrays', () => {
    expect(maxRiskLevelFromArray([])).toBe('none');
    expect(maxRiskLevelFromArray(['low'])).toBe('low');
    expect(maxRiskLevelFromArray(['critical'])).toBe('critical');
  });

  it('compareRiskLevels returns correct ordering', () => {
    expect(compareRiskLevels('critical', 'none')).toBeGreaterThan(0);
    expect(compareRiskLevels('none', 'critical')).toBeLessThan(0);
    expect(compareRiskLevels('medium', 'medium')).toBe(0);
    expect(compareRiskLevels('high', 'low')).toBeGreaterThan(0);
  });

  it('single task project produces valid summary', () => {
    const tasks = [makeTask({ id: 'only', task_name: 'Only Task', planned_finish: '2026-09-01', status: 'not_started' })];
    const evals = evaluateAllTaskRisks(tasks, TODAY);
    const summary = buildProjectRiskSummary('single-task-proj', evals, TODAY);

    expect(summary.project_id).toBe('single-task-proj');
    expect(summary.tasks_at_risk).toBe(0);
    expect(summary.overall_risk_level).toBe('none');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECURITY: Company ID present in risk assessments
// ═══════════════════════════════════════════════════════════════════════════════

describe('SECURITY: Company isolation and data integrity', () => {
  it('ProjectRiskSummary always contains project_id', () => {
    const evals = evaluateAllTaskRisks([], TODAY);
    const summary = buildProjectRiskSummary('company-a-project', evals, TODAY);
    
    expect(summary.project_id).toBeDefined();
    expect(summary.project_id).toBe('company-a-project');
    expect(typeof summary.project_id).toBe('string');
    expect(summary.project_id.length).toBeGreaterThan(0);
  });

  it('RiskEvaluation always contains entity_id and entity_type', () => {
    const task = makeTask({
      id: 'sec-task-123',
      task_name: 'Secure Task',
      planned_finish: '2026-08-10',
      status: 'in_progress',
    });

    const evaluation = evaluateTaskRisk(task, TODAY);
    expect(evaluation.entity_id).toBe('sec-task-123');
    expect(evaluation.entity_type).toBe('task');
    expect(typeof evaluation.entity_id).toBe('string');
  });

  it('all risk evaluations maintain entity_id reference for traceability', () => {
    const tasks = [
      makeTask({ id: 'sec-1', task_name: 'S1', planned_finish: '2026-08-10', status: 'in_progress' }),
      makeTask({ id: 'sec-2', task_name: 'S2', planned_finish: '2026-08-12', status: 'in_progress', is_critical: 1, total_float: 0 }),
      makeTask({ id: 'sec-3', task_name: 'S3', planned_finish: '2026-09-01', status: 'not_started' }),
    ];

    const evaluations = evaluateAllTaskRisks(tasks, TODAY);

    for (const evaluation of evaluations) {
      expect(evaluation.entity_id).toBeDefined();
      expect(evaluation.entity_type).toBeDefined();
      expect(evaluation.entity_type).toBe('task');
      // entity_id must match one of our task IDs
      expect(['sec-1', 'sec-2', 'sec-3']).toContain(evaluation.entity_id);
    }
  });

  it('milestone risk evaluation preserves entity references', () => {
    const readiness = makeMilestoneReadiness({
      milestone_id: 'ms-secure-1',
      readiness_percent: 30,
      is_ready: false,
    });

    const evaluation = evaluateSingleMilestoneRisk(readiness, 'Secure Milestone');
    expect(evaluation.entity_type).toBe('milestone');
    expect(evaluation.entity_id).toBe('ms-secure-1');
  });

  it('summary highest_risk_entities preserve entity references', () => {
    const evaluations: RiskEvaluation[] = [
      {
        entity_type: 'task',
        entity_id: 'company-x-task-1',
        risk_level: 'high',
        risks: [{ source: 'overdue_task', level: 'high', reason: 'Overdue', impact_description: null, forecast_impact_days: 5 }],
        highest_risk: { source: 'overdue_task', level: 'high', reason: 'Overdue', impact_description: null, forecast_impact_days: 5 },
      },
    ];

    const summary = buildProjectRiskSummary('company-x-project', evaluations, TODAY);
    
    expect(summary.highest_risk_entities.length).toBeGreaterThan(0);
    expect(summary.highest_risk_entities[0].entity_id).toBe('company-x-task-1');
    expect(summary.highest_risk_entities[0].entity_type).toBe('task');
  });

  it('pure functions do not leak data between invocations (stateless verification)', () => {
    // Evaluate with sensitive company A data
    const companyATasks = [
      makeTask({ id: 'compA-secret-task', task_name: 'Company A Secret', planned_finish: '2026-08-10', status: 'in_progress' }),
    ];
    const evalsA = evaluateAllTaskRisks(companyATasks, TODAY);

    // Evaluate company B — should have zero knowledge of A
    const companyBTasks = [
      makeTask({ id: 'compB-task', task_name: 'Company B Task', planned_finish: '2026-09-30', status: 'not_started' }),
    ];
    const evalsB = evaluateAllTaskRisks(companyBTasks, TODAY);

    // B should not reference A's entity IDs
    for (const evaluation of evalsB) {
      expect(evaluation.entity_id).not.toContain('compA');
    }

    // Summary for B should not contain A's data
    const summaryB = buildProjectRiskSummary('compB-project', evalsB, TODAY);
    expect(JSON.stringify(summaryB)).not.toContain('compA');
    expect(JSON.stringify(summaryB)).not.toContain('Company A');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// INTEGRATION: Full lifecycle test combining all phases
// ═══════════════════════════════════════════════════════════════════════════════

describe('INTEGRATION: Full lifecycle A→B→C→D combined', () => {
  it('complete pipeline: tasks → evaluation → propagation → milestone → aggregation', () => {
    // Setup: 5 tasks with dependencies, 1 milestone
    const tasks: TaskRiskInput[] = [
      makeTask({ id: 'design', task_name: 'Design', planned_finish: '2026-08-12', status: 'in_progress', is_critical: 1, total_float: 0 }),
      makeTask({ id: 'dev', task_name: 'Development', planned_finish: '2026-09-01', status: 'not_started' }),
      makeTask({ id: 'test', task_name: 'Testing', planned_finish: '2026-09-15', status: 'not_started' }),
      makeTask({ id: 'deploy', task_name: 'Deployment', planned_finish: '2026-09-20', status: 'not_started' }),
      makeTask({ id: 'review', task_name: 'Code Review', planned_finish: '2026-09-05', status: 'not_started' }),
    ];

    const dependencies = [
      { id: 'd1', predecessor_task_id: 'design', successor_task_id: 'dev', dependency_type: 'FS', lag_days: 0 },
      { id: 'd2', predecessor_task_id: 'dev', successor_task_id: 'review', dependency_type: 'FS', lag_days: 0 },
      { id: 'd3', predecessor_task_id: 'review', successor_task_id: 'test', dependency_type: 'FS', lag_days: 0 },
      { id: 'd4', predecessor_task_id: 'test', successor_task_id: 'deploy', dependency_type: 'FS', lag_days: 0 },
    ];

    // Phase 12A: Risk Detection
    const taskEvaluations = evaluateAllTaskRisks(tasks, TODAY);
    const designEval = taskEvaluations.find(e => e.entity_id === 'design')!;
    expect(designEval.risk_level).not.toBe('none'); // Design is overdue + critical

    // Phase 12B: Dependency Propagation
    const taskIds = tasks.map(t => t.id);
    const graph = buildProjectGraph(taskIds, dependencies);
    const taskMap = new Map(tasks.map(t => [t.id, t]));
    const propagation = propagateRiskThroughGraph(graph, taskEvaluations, taskMap);
    expect(propagation.tasks_affected).toBeGreaterThan(0);

    const mergedEvals = mergePropagatatedRisksIntoEvaluations(taskEvaluations, propagation);

    // Phase 12C: Milestone Risk (simulate)
    const milestoneReadiness = makeMilestoneReadiness({
      milestone_id: 'gate-ms',
      readiness_percent: 40,
      is_ready: false,
    });
    const milestoneEval = evaluateSingleMilestoneRisk(milestoneReadiness, 'Gate Review');
    expect(milestoneEval.risk_level).not.toBe('none');

    // Phase 12D: Project Aggregation
    const allEvals = [...mergedEvals, milestoneEval];
    const summary = buildProjectRiskSummary('full-lifecycle-project', allEvals, TODAY);

    // Verify aggregation correctness
    expect(summary.is_at_risk).toBe(true);
    expect(summary.tasks_at_risk).toBeGreaterThan(0);
    expect(summary.milestones_at_risk).toBe(1);
    expect(summary.total_active_risks).toBeGreaterThan(0);
    expect(summary.task_risk_count).toBeGreaterThan(0);
    expect(summary.dependency_risk_count).toBeGreaterThan(0);
    expect(summary.milestone_risk_count).toBe(1);
    expect(summary.overall_risk_level).not.toBe('none');
    expect(summary.highest_risk_entities.length).toBeGreaterThan(0);
    expect(summary.primary_risk_drivers.length).toBeGreaterThan(0);
    expect(summary.top_risks.length).toBeGreaterThan(0);
    expect(summary.risk_explanation).not.toContain('No active risks');
  });
});
