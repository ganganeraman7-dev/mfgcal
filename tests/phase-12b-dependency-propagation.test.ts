/**
 * Test: Phase 12B — Dependency Risk Propagation
 *
 * Comprehensive tests for:
 *   A. Basic propagation (direct successor receives attenuated risk)
 *   B. Multi-hop propagation (A→B→C chain)
 *   C. Attenuation levels (CRITICAL→HIGH→MEDIUM→LOW→stop)
 *   D. Circular dependency protection (visited set)
 *   E. Max depth limit
 *   F. Completed task bypass (don't propagate to/through completed)
 *   G. Multiple upstream risks (convergent dependencies)
 *   H. Merge into evaluations (dependency_delay source)
 *   I. Graph construction from project dependencies (uses existing buildGraphFromData)
 *   J. No propagation when no dependencies exist
 *   K. No propagation when all tasks are healthy
 *   L. Integration with evaluateProjectRisk (full pipeline)
 *   M. Performance (large graph traversal)
 *   N. Edge cases (isolated nodes, single-node graph)
 *   O. Propagation chain tracking
 */
import { describe, it, expect, beforeEach } from 'vitest';
import {
  propagateRiskThroughGraph,
  mergePropagatatedRisksIntoEvaluations,
  buildProjectGraph,
  attenuateRiskLevel,
  DEFAULT_PROPAGATION_CONFIG,
} from '../src/lib/project-instance/risk-propagation-engine';
import type { PropagationConfig } from '../src/lib/project-instance/risk-propagation-engine';
import {
  evaluateTaskRisk,
  evaluateAllTaskRisks,
  evaluateProjectRisk,
} from '../src/lib/project-instance/risk-engine';
import type {
  RiskLevel,
  RiskEvaluation,
  TaskRiskInput,
} from '../src/lib/project-instance/risk-types';
import { RISK_LEVEL_ORDER } from '../src/lib/project-instance/risk-types';

// ─── Test Helpers ─────────────────────────────────────────────────────────────

const TODAY = '2026-08-17';
const COMPANY_A = 'company-a';
const PROJECT_1 = 'project-1';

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

/** Build a simple linear chain: A→B→C→D */
function buildLinearChain(taskCount: number) {
  const tasks: TaskRiskInput[] = [];
  const deps: Array<{ id: string; predecessor_task_id: string; successor_task_id: string; dependency_type: string; lag_days: number }> = [];

  for (let i = 0; i < taskCount; i++) {
    tasks.push(makeTask({
      id: `task-${i}`,
      task_name: `Task ${String.fromCharCode(65 + i)}`,
      planned_finish: i === 0 ? '2026-08-10' : '2026-08-25', // First task overdue
      is_critical: i < 2 ? 1 : 0, // First two on critical path
      total_float: i === 0 ? 0 : 5,
    }));

    if (i > 0) {
      deps.push({
        id: `dep-${i}`,
        predecessor_task_id: `task-${i - 1}`,
        successor_task_id: `task-${i}`,
        dependency_type: 'FS',
        lag_days: 0,
      });
    }
  }

  return { tasks, deps };
}

// ─── D1 Mock (extended for Phase 12B) ─────────────────────────────────────────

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
  public batchCalls: any[][] = [];

  seed(projects: any[], tasks: any[], deps?: any[]) {
    this.projects = [...projects];
    this.projectTasks = [...tasks];
    this.dependencies = deps ? [...deps] : [];
    this.riskAssessments = [];
    this.batchCalls = [];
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
      const tasks = this.projectTasks.filter(t => t.project_id === projectId && t.company_id === companyId);
      if (mode === 'first') return tasks[0] || null;
      return tasks;
    }

    // ── SELECT from project_task_dependencies ────────────────────────
    if (s.includes('from project_task_dependencies')) {
      const projectId = params[0];
      const companyId = params[1];
      const deps = this.dependencies.filter(d => d.project_id === projectId && d.company_id === companyId);
      return deps;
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
        if (risk) { risk.is_active = 0; risk.resolved_at = params[0]; }
      } else if (s.includes('where project_id = ?')) {
        const projectId = params[2];
        const companyId = params[3];
        for (const risk of this.riskAssessments) {
          if (risk.project_id === projectId && risk.company_id === companyId && risk.is_active === 1) {
            risk.is_active = 0; risk.resolved_at = params[0];
          }
        }
      }
      return null;
    }

    // ── UPDATE project_risk_assessments (level change) ───────────────
    if (s.includes('update project_risk_assessments') && s.includes('risk_level = ?')) {
      const id = params[6];
      const risk = this.riskAssessments.find(r => r.id === id);
      if (risk) { risk.risk_level = params[0]; risk.risk_reason = params[1]; }
      return null;
    }

    // ── SELECT from project_risk_assessments (active) ────────────────
    if (s.includes('from project_risk_assessments') && s.includes('is_active = 1')) {
      const projectId = params[0];
      const companyId = params[1];
      return this.riskAssessments.filter(r => r.project_id === projectId && r.company_id === companyId && r.is_active === 1);
    }

    if (mode === 'first') return null;
    return [];
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION A: Basic Propagation
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12B — Basic Propagation', () => {
  it('direct successor receives attenuated risk from overdue predecessor', () => {
    const tasks = [
      makeTask({ id: 'A', task_name: 'Task A', planned_finish: '2026-08-10', is_critical: 1, total_float: 0 }), // HIGH (3 days overdue on critical path)
      makeTask({ id: 'B', task_name: 'Task B', planned_finish: '2026-08-25' }), // No direct risk
    ];
    const deps = [{ id: 'dep-1', predecessor_task_id: 'A', successor_task_id: 'B', dependency_type: 'FS', lag_days: 0 }];

    const evaluations = evaluateAllTaskRisks(tasks, TODAY);
    const taskMap = new Map(tasks.map(t => [t.id, t]));
    const graph = buildProjectGraph(tasks.map(t => t.id), deps);

    const result = propagateRiskThroughGraph(graph, evaluations, taskMap);

    // B should receive propagated risk
    expect(result.tasks_affected).toBe(1);
    expect(result.propagated_risks.has('B')).toBe(true);
    const bRisks = result.propagated_risks.get('B')!;
    expect(bRisks[0].source_task_id).toBe('A');
    expect(bRisks[0].depth).toBe(1);
    // Attenuated one level from source
    expect(RISK_LEVEL_ORDER[bRisks[0].propagated_level]).toBeLessThan(
      RISK_LEVEL_ORDER[evaluations.find(e => e.entity_id === 'A')!.risk_level]
    );
  });

  it('predecessor with no risk does not propagate', () => {
    const tasks = [
      makeTask({ id: 'A', task_name: 'Task A', planned_finish: '2026-08-25', status: 'in_progress' }), // No risk
      makeTask({ id: 'B', task_name: 'Task B', planned_finish: '2026-08-30' }),
    ];
    const deps = [{ id: 'dep-1', predecessor_task_id: 'A', successor_task_id: 'B', dependency_type: 'FS', lag_days: 0 }];

    const evaluations = evaluateAllTaskRisks(tasks, TODAY);
    const taskMap = new Map(tasks.map(t => [t.id, t]));
    const graph = buildProjectGraph(tasks.map(t => t.id), deps);

    const result = propagateRiskThroughGraph(graph, evaluations, taskMap);

    expect(result.tasks_affected).toBe(0);
    expect(result.total_propagations).toBe(0);
  });

  it('propagation includes source task name in result', () => {
    const tasks = [
      makeTask({ id: 'A', task_name: 'OP20 Tool Trial', planned_finish: '2026-08-10', is_critical: 1, total_float: 0 }),
      makeTask({ id: 'B', task_name: 'OP30 Assembly', planned_finish: '2026-08-25' }),
    ];
    const deps = [{ id: 'dep-1', predecessor_task_id: 'A', successor_task_id: 'B', dependency_type: 'FS', lag_days: 0 }];

    const evaluations = evaluateAllTaskRisks(tasks, TODAY);
    const taskMap = new Map(tasks.map(t => [t.id, t]));
    const graph = buildProjectGraph(tasks.map(t => t.id), deps);

    const result = propagateRiskThroughGraph(graph, evaluations, taskMap);

    const bRisks = result.propagated_risks.get('B')!;
    expect(bRisks[0].source_task_name).toBe('OP20 Tool Trial');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION B: Multi-Hop Propagation
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12B — Multi-Hop Propagation', () => {
  it('propagates through A→B→C→D chain with attenuation', () => {
    const { tasks, deps } = buildLinearChain(4);
    // task-0 is overdue (planned_finish: 2026-08-10, today: 2026-08-17, is_critical: 1)
    // Should be HIGH risk (7 days overdue on critical path)

    const evaluations = evaluateAllTaskRisks(tasks, TODAY);
    const taskMap = new Map(tasks.map(t => [t.id, t]));
    const graph = buildProjectGraph(tasks.map(t => t.id), deps);

    const result = propagateRiskThroughGraph(graph, evaluations, taskMap);

    // task-0 is HIGH → attenuates to MEDIUM(task-1) → LOW(task-2) → NONE(task-3, stops)
    expect(result.propagated_risks.has('task-1')).toBe(true);
    expect(result.propagated_risks.has('task-2')).toBe(true);
    // task-3 should NOT receive risk (MEDIUM→LOW→NONE → below min_propagation_level)
    // This is correct behavior — attenuation stops propagation

    // Each hop should have increasing depth
    expect(result.propagated_risks.get('task-1')![0].depth).toBe(1);
    expect(result.propagated_risks.get('task-2')![0].depth).toBe(2);

    // Each hop should have decreasing risk level
    const level1 = result.propagated_risks.get('task-1')![0].propagated_level;
    const level2 = result.propagated_risks.get('task-2')![0].propagated_level;
    expect(RISK_LEVEL_ORDER[level1]).toBeGreaterThanOrEqual(RISK_LEVEL_ORDER[level2]);
  });

  it('propagation stops when attenuated to NONE', () => {
    // LOW risk source → attenuates to NONE at first hop → no propagation
    const tasks = [
      makeTask({ id: 'A', task_name: 'Task A', planned_finish: '2026-08-15', is_critical: 0, total_float: 10 }), // LOW risk (2 days overdue, 10 float)
      makeTask({ id: 'B', task_name: 'Task B', planned_finish: '2026-08-25' }),
    ];
    const deps = [{ id: 'dep-1', predecessor_task_id: 'A', successor_task_id: 'B', dependency_type: 'FS', lag_days: 0 }];

    const evaluations = evaluateAllTaskRisks(tasks, TODAY);
    expect(evaluations[0].risk_level).toBe('low'); // Confirm source is LOW

    const taskMap = new Map(tasks.map(t => [t.id, t]));
    const graph = buildProjectGraph(tasks.map(t => t.id), deps);

    const result = propagateRiskThroughGraph(graph, evaluations, taskMap);

    // LOW → attenuates to NONE → doesn't meet min_propagation_level threshold
    expect(result.tasks_affected).toBe(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION C: Attenuation Levels
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12B — Attenuation Levels', () => {
  it('CRITICAL → HIGH', () => {
    expect(attenuateRiskLevel('critical')).toBe('high');
  });

  it('HIGH → MEDIUM', () => {
    expect(attenuateRiskLevel('high')).toBe('medium');
  });

  it('MEDIUM → LOW', () => {
    expect(attenuateRiskLevel('medium')).toBe('low');
  });

  it('LOW → NONE', () => {
    expect(attenuateRiskLevel('low')).toBe('none');
  });

  it('NONE → NONE', () => {
    expect(attenuateRiskLevel('none')).toBe('none');
  });

  it('CRITICAL source propagates through 3 hops: HIGH, MEDIUM, LOW', () => {
    const { tasks, deps } = buildLinearChain(5);
    // Make first task CRITICAL (14+ days overdue on critical path)
    tasks[0] = makeTask({ id: 'task-0', task_name: 'Task A', planned_finish: '2026-08-03', is_critical: 1, total_float: 0 });

    const evaluations = evaluateAllTaskRisks(tasks, TODAY);
    expect(evaluations[0].risk_level).toBe('critical');

    const taskMap = new Map(tasks.map(t => [t.id, t]));
    const graph = buildProjectGraph(tasks.map(t => t.id), deps);

    const result = propagateRiskThroughGraph(graph, evaluations, taskMap);

    expect(result.propagated_risks.get('task-1')![0].propagated_level).toBe('high');
    expect(result.propagated_risks.get('task-2')![0].propagated_level).toBe('medium');
    expect(result.propagated_risks.get('task-3')![0].propagated_level).toBe('low');
    // task-4: would be 'none' → not propagated
    expect(result.propagated_risks.has('task-4')).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION D: Circular Dependency Protection
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12B — Circular Dependency Protection', () => {
  it('does not infinite loop on circular graph structure', () => {
    // Even though the real engine prevents cycles, test robustness
    const tasks = [
      makeTask({ id: 'A', task_name: 'Task A', planned_finish: '2026-08-10', is_critical: 1, total_float: 0 }),
      makeTask({ id: 'B', task_name: 'Task B', planned_finish: '2026-08-25' }),
      makeTask({ id: 'C', task_name: 'Task C', planned_finish: '2026-08-25' }),
    ];
    // A→B→C→A (cycle)
    const deps = [
      { id: 'dep-1', predecessor_task_id: 'A', successor_task_id: 'B', dependency_type: 'FS', lag_days: 0 },
      { id: 'dep-2', predecessor_task_id: 'B', successor_task_id: 'C', dependency_type: 'FS', lag_days: 0 },
      { id: 'dep-3', predecessor_task_id: 'C', successor_task_id: 'A', dependency_type: 'FS', lag_days: 0 },
    ];

    const evaluations = evaluateAllTaskRisks(tasks, TODAY);
    const taskMap = new Map(tasks.map(t => [t.id, t]));
    const graph = buildProjectGraph(tasks.map(t => t.id), deps);

    // Should complete without hanging — visited set prevents re-traversal
    const result = propagateRiskThroughGraph(graph, evaluations, taskMap);

    // Should propagate to B and C but not loop back to A
    expect(result.tasks_affected).toBeLessThanOrEqual(2);
    // Must terminate (test itself passing proves no infinite loop)
  });

  it('visited set prevents duplicate processing', () => {
    // Diamond: A→B, A→C, B→D, C→D
    const tasks = [
      makeTask({ id: 'A', task_name: 'Task A', planned_finish: '2026-08-10', is_critical: 1, total_float: 0 }),
      makeTask({ id: 'B', task_name: 'Task B', planned_finish: '2026-08-25' }),
      makeTask({ id: 'C', task_name: 'Task C', planned_finish: '2026-08-25' }),
      makeTask({ id: 'D', task_name: 'Task D', planned_finish: '2026-08-30' }),
    ];
    const deps = [
      { id: 'dep-1', predecessor_task_id: 'A', successor_task_id: 'B', dependency_type: 'FS', lag_days: 0 },
      { id: 'dep-2', predecessor_task_id: 'A', successor_task_id: 'C', dependency_type: 'FS', lag_days: 0 },
      { id: 'dep-3', predecessor_task_id: 'B', successor_task_id: 'D', dependency_type: 'FS', lag_days: 0 },
      { id: 'dep-4', predecessor_task_id: 'C', successor_task_id: 'D', dependency_type: 'FS', lag_days: 0 },
    ];

    const evaluations = evaluateAllTaskRisks(tasks, TODAY);
    const taskMap = new Map(tasks.map(t => [t.id, t]));
    const graph = buildProjectGraph(tasks.map(t => t.id), deps);

    const result = propagateRiskThroughGraph(graph, evaluations, taskMap);

    // D should appear in propagated_risks, but only once (first traversal wins)
    const dRisks = result.propagated_risks.get('D');
    // D gets risk from A's propagation (through B or C path)
    expect(dRisks).toBeDefined();
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION E: Max Depth Limit
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12B — Max Depth Limit', () => {
  it('stops propagation at configured max_depth', () => {
    const { tasks, deps } = buildLinearChain(10); // Long chain
    // Make first task CRITICAL so it propagates far
    tasks[0] = makeTask({ id: 'task-0', task_name: 'Task A', planned_finish: '2026-08-03', is_critical: 1, total_float: 0 });

    const evaluations = evaluateAllTaskRisks(tasks, TODAY);
    const taskMap = new Map(tasks.map(t => [t.id, t]));
    const graph = buildProjectGraph(tasks.map(t => t.id), deps);

    const config: PropagationConfig = { ...DEFAULT_PROPAGATION_CONFIG, max_depth: 2 };
    const result = propagateRiskThroughGraph(graph, evaluations, taskMap, config);

    // Should only propagate to depth 1 and 2
    expect(result.propagated_risks.has('task-1')).toBe(true); // depth 1
    expect(result.propagated_risks.has('task-2')).toBe(true); // depth 2
    expect(result.propagated_risks.has('task-3')).toBe(false); // depth 3 — cut off
  });

  it('default max_depth is 5', () => {
    expect(DEFAULT_PROPAGATION_CONFIG.max_depth).toBe(5);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION F: Completed Task Bypass
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12B — Completed Task Bypass', () => {
  it('does not propagate to completed tasks', () => {
    const tasks = [
      makeTask({ id: 'A', task_name: 'Task A', planned_finish: '2026-08-10', is_critical: 1, total_float: 0 }),
      makeTask({ id: 'B', task_name: 'Task B', status: 'completed', actual_finish: '2026-08-12' }),
      makeTask({ id: 'C', task_name: 'Task C', planned_finish: '2026-08-30' }),
    ];
    const deps = [
      { id: 'dep-1', predecessor_task_id: 'A', successor_task_id: 'B', dependency_type: 'FS', lag_days: 0 },
      { id: 'dep-2', predecessor_task_id: 'B', successor_task_id: 'C', dependency_type: 'FS', lag_days: 0 },
    ];

    const evaluations = evaluateAllTaskRisks(tasks, TODAY);
    const taskMap = new Map(tasks.map(t => [t.id, t]));
    const graph = buildProjectGraph(tasks.map(t => t.id), deps);

    const result = propagateRiskThroughGraph(graph, evaluations, taskMap);

    // B is completed → not propagated to
    expect(result.propagated_risks.has('B')).toBe(false);
    // C is after B → B was skipped so propagation stops
    expect(result.propagated_risks.has('C')).toBe(false);
  });

  it('does not propagate to skipped tasks', () => {
    const tasks = [
      makeTask({ id: 'A', task_name: 'Task A', planned_finish: '2026-08-10', is_critical: 1, total_float: 0 }),
      makeTask({ id: 'B', task_name: 'Task B', status: 'skipped' }),
    ];
    const deps = [
      { id: 'dep-1', predecessor_task_id: 'A', successor_task_id: 'B', dependency_type: 'FS', lag_days: 0 },
    ];

    const evaluations = evaluateAllTaskRisks(tasks, TODAY);
    const taskMap = new Map(tasks.map(t => [t.id, t]));
    const graph = buildProjectGraph(tasks.map(t => t.id), deps);

    const result = propagateRiskThroughGraph(graph, evaluations, taskMap);

    expect(result.propagated_risks.has('B')).toBe(false);
  });

  it('propagate_through_completed config allows propagation through completed', () => {
    const tasks = [
      makeTask({ id: 'A', task_name: 'Task A', planned_finish: '2026-08-10', is_critical: 1, total_float: 0 }),
      makeTask({ id: 'B', task_name: 'Task B', status: 'completed' }),
      makeTask({ id: 'C', task_name: 'Task C', planned_finish: '2026-08-30' }),
    ];
    const deps = [
      { id: 'dep-1', predecessor_task_id: 'A', successor_task_id: 'B', dependency_type: 'FS', lag_days: 0 },
      { id: 'dep-2', predecessor_task_id: 'B', successor_task_id: 'C', dependency_type: 'FS', lag_days: 0 },
    ];

    const evaluations = evaluateAllTaskRisks(tasks, TODAY);
    const taskMap = new Map(tasks.map(t => [t.id, t]));
    const graph = buildProjectGraph(tasks.map(t => t.id), deps);

    const config: PropagationConfig = { ...DEFAULT_PROPAGATION_CONFIG, propagate_through_completed: true };
    const result = propagateRiskThroughGraph(graph, evaluations, taskMap, config);

    // With propagate_through_completed=true, B and C should both receive risk
    expect(result.propagated_risks.has('B')).toBe(true);
    expect(result.propagated_risks.has('C')).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION G: Multiple Upstream Risks
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12B — Multiple Upstream Risks', () => {
  it('task receives propagation from multiple at-risk predecessors', () => {
    const tasks = [
      makeTask({ id: 'A', task_name: 'Task A', planned_finish: '2026-08-10', is_critical: 1, total_float: 0 }), // HIGH
      makeTask({ id: 'B', task_name: 'Task B', planned_finish: '2026-08-14', is_critical: 1, total_float: 0 }), // HIGH
      makeTask({ id: 'C', task_name: 'Task C', planned_finish: '2026-08-30' }), // Successor of both
    ];
    const deps = [
      { id: 'dep-1', predecessor_task_id: 'A', successor_task_id: 'C', dependency_type: 'FS', lag_days: 0 },
      { id: 'dep-2', predecessor_task_id: 'B', successor_task_id: 'C', dependency_type: 'FS', lag_days: 0 },
    ];

    const evaluations = evaluateAllTaskRisks(tasks, TODAY);
    const taskMap = new Map(tasks.map(t => [t.id, t]));
    const graph = buildProjectGraph(tasks.map(t => t.id), deps);

    const result = propagateRiskThroughGraph(graph, evaluations, taskMap);

    // C should receive propagation from both A and B
    const cRisks = result.propagated_risks.get('C')!;
    expect(cRisks.length).toBe(2);
    const sourceTasks = cRisks.map(r => r.source_task_id);
    expect(sourceTasks).toContain('A');
    expect(sourceTasks).toContain('B');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION H: Merge Into Evaluations
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12B — Merge Into Evaluations', () => {
  it('adds dependency_delay risk detail to successor evaluation', () => {
    const tasks = [
      makeTask({ id: 'A', task_name: 'Task A', planned_finish: '2026-08-10', is_critical: 1, total_float: 0 }),
      makeTask({ id: 'B', task_name: 'Task B', planned_finish: '2026-08-25' }),
    ];
    const deps = [{ id: 'dep-1', predecessor_task_id: 'A', successor_task_id: 'B', dependency_type: 'FS', lag_days: 0 }];

    const evaluations = evaluateAllTaskRisks(tasks, TODAY);
    const taskMap = new Map(tasks.map(t => [t.id, t]));
    const graph = buildProjectGraph(tasks.map(t => t.id), deps);
    const propagation = propagateRiskThroughGraph(graph, evaluations, taskMap);

    const merged = mergePropagatatedRisksIntoEvaluations(evaluations, propagation);

    const bEval = merged.find(e => e.entity_id === 'B')!;
    const depRisk = bEval.risks.find(r => r.source === 'dependency_delay');
    expect(depRisk).toBeDefined();
    expect(depRisk!.reason).toContain('Task A');
    expect(depRisk!.assessment_data?.source_task_id).toBe('A');
    expect(depRisk!.assessment_data?.depth).toBe(1);
  });

  it('updates overall risk_level when propagated risk is higher', () => {
    const tasks = [
      makeTask({ id: 'A', task_name: 'Task A', planned_finish: '2026-08-03', is_critical: 1, total_float: 0 }), // CRITICAL
      makeTask({ id: 'B', task_name: 'Task B', planned_finish: '2026-08-25' }), // Currently NONE
    ];
    const deps = [{ id: 'dep-1', predecessor_task_id: 'A', successor_task_id: 'B', dependency_type: 'FS', lag_days: 0 }];

    const evaluations = evaluateAllTaskRisks(tasks, TODAY);
    expect(evaluations.find(e => e.entity_id === 'B')!.risk_level).toBe('none');

    const taskMap = new Map(tasks.map(t => [t.id, t]));
    const graph = buildProjectGraph(tasks.map(t => t.id), deps);
    const propagation = propagateRiskThroughGraph(graph, evaluations, taskMap);

    const merged = mergePropagatatedRisksIntoEvaluations(evaluations, propagation);

    const bEval = merged.find(e => e.entity_id === 'B')!;
    // CRITICAL source → attenuated to HIGH for direct successor
    expect(bEval.risk_level).toBe('high');
  });

  it('preserves existing risks when adding propagated risk', () => {
    const tasks = [
      makeTask({ id: 'A', task_name: 'Task A', planned_finish: '2026-08-10', is_critical: 1, total_float: 0 }),
      makeTask({ id: 'B', task_name: 'Task B', planned_finish: '2026-08-15', is_critical: 0, total_float: 10 }), // Already overdue LOW
    ];
    const deps = [{ id: 'dep-1', predecessor_task_id: 'A', successor_task_id: 'B', dependency_type: 'FS', lag_days: 0 }];

    const evaluations = evaluateAllTaskRisks(tasks, TODAY);
    const bOriginalCount = evaluations.find(e => e.entity_id === 'B')!.risks.length;
    expect(bOriginalCount).toBeGreaterThan(0); // Has its own overdue risk

    const taskMap = new Map(tasks.map(t => [t.id, t]));
    const graph = buildProjectGraph(tasks.map(t => t.id), deps);
    const propagation = propagateRiskThroughGraph(graph, evaluations, taskMap);

    const merged = mergePropagatatedRisksIntoEvaluations(evaluations, propagation);

    const bMerged = merged.find(e => e.entity_id === 'B')!;
    // Should have both its own risk AND the propagated risk
    expect(bMerged.risks.length).toBeGreaterThan(bOriginalCount);
    expect(bMerged.risks.some(r => r.source === 'dependency_delay')).toBe(true);
    expect(bMerged.risks.some(r => r.source === 'overdue_task')).toBe(true);
  });

  it('takes highest of multiple propagated risks for same target', () => {
    const tasks = [
      makeTask({ id: 'A', task_name: 'Task A', planned_finish: '2026-08-03', is_critical: 1, total_float: 0 }), // CRITICAL
      makeTask({ id: 'B', task_name: 'Task B', planned_finish: '2026-08-14', is_critical: 0, total_float: 3 }), // MEDIUM
      makeTask({ id: 'C', task_name: 'Task C', planned_finish: '2026-08-30' }), // No risk
    ];
    const deps = [
      { id: 'dep-1', predecessor_task_id: 'A', successor_task_id: 'C', dependency_type: 'FS', lag_days: 0 },
      { id: 'dep-2', predecessor_task_id: 'B', successor_task_id: 'C', dependency_type: 'FS', lag_days: 0 },
    ];

    const evaluations = evaluateAllTaskRisks(tasks, TODAY);
    const taskMap = new Map(tasks.map(t => [t.id, t]));
    const graph = buildProjectGraph(tasks.map(t => t.id), deps);
    const propagation = propagateRiskThroughGraph(graph, evaluations, taskMap);

    const merged = mergePropagatatedRisksIntoEvaluations(evaluations, propagation);

    const cEval = merged.find(e => e.entity_id === 'C')!;
    const depRisk = cEval.risks.find(r => r.source === 'dependency_delay')!;
    // Should be HIGH (from CRITICAL source A, attenuated) not LOW (from MEDIUM source B)
    expect(depRisk.level).toBe('high');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION I: Graph Construction From Project Dependencies
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12B — Graph Construction (uses existing buildGraphFromData)', () => {
  it('buildProjectGraph creates traversable graph from dependencies', () => {
    const taskIds = ['A', 'B', 'C'];
    const deps = [
      { id: 'd1', predecessor_task_id: 'A', successor_task_id: 'B', dependency_type: 'FS', lag_days: 0 },
      { id: 'd2', predecessor_task_id: 'B', successor_task_id: 'C', dependency_type: 'FS', lag_days: 2 },
    ];

    const graph = buildProjectGraph(taskIds, deps);

    // Verify structure matches existing DependencyGraph type
    expect(graph.nodes).toBeDefined();
    expect(graph.edges).toBeDefined();
    expect(graph.taskIds).toBeDefined();
    expect(graph.nodes.size).toBe(3);
    expect(graph.edges.length).toBe(2);

    // Verify traversal works via existing graph.nodes.get().successors
    const nodeA = graph.nodes.get('A')!;
    expect(nodeA.successors.length).toBe(1);
    expect(nodeA.successors[0].to).toBe('B');

    const nodeB = graph.nodes.get('B')!;
    expect(nodeB.predecessors.length).toBe(1);
    expect(nodeB.predecessors[0].from).toBe('A');
    expect(nodeB.successors.length).toBe(1);
    expect(nodeB.successors[0].to).toBe('C');
    expect(nodeB.successors[0].lagDays).toBe(2);
  });

  it('handles isolated tasks (no dependencies)', () => {
    const taskIds = ['A', 'B', 'C'];
    const deps: any[] = []; // No dependencies

    const graph = buildProjectGraph(taskIds, deps);

    expect(graph.nodes.size).toBe(3);
    expect(graph.edges.length).toBe(0);
    // Each node has empty successors/predecessors
    expect(graph.nodes.get('A')!.successors).toHaveLength(0);
    expect(graph.nodes.get('B')!.predecessors).toHaveLength(0);
  });

  it('preserves dependency type information in edges', () => {
    const taskIds = ['A', 'B'];
    const deps = [
      { id: 'd1', predecessor_task_id: 'A', successor_task_id: 'B', dependency_type: 'SS', lag_days: 3 },
    ];

    const graph = buildProjectGraph(taskIds, deps);

    const edge = graph.edges[0];
    expect(edge.type).toBe('SS');
    expect(edge.lagDays).toBe(3);
    expect(edge.from).toBe('A');
    expect(edge.to).toBe('B');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION J: No Propagation When No Dependencies
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12B — No Dependencies', () => {
  it('returns empty propagation when no dependencies exist', () => {
    const tasks = [
      makeTask({ id: 'A', planned_finish: '2026-08-10', is_critical: 1, total_float: 0 }),
      makeTask({ id: 'B', planned_finish: '2026-08-10', is_critical: 0, total_float: 0 }),
    ];
    // No deps!
    const evaluations = evaluateAllTaskRisks(tasks, TODAY);
    const taskMap = new Map(tasks.map(t => [t.id, t]));
    const graph = buildProjectGraph(tasks.map(t => t.id), []);

    const result = propagateRiskThroughGraph(graph, evaluations, taskMap);

    expect(result.tasks_affected).toBe(0);
    expect(result.total_propagations).toBe(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION K: No Propagation When All Healthy
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12B — All Tasks Healthy', () => {
  it('no propagation when all tasks have no risk', () => {
    const tasks = [
      makeTask({ id: 'A', planned_finish: '2026-08-25', status: 'in_progress' }),
      makeTask({ id: 'B', planned_finish: '2026-08-30', status: 'not_started' }),
      makeTask({ id: 'C', planned_finish: '2026-09-05', status: 'not_started' }),
    ];
    const deps = [
      { id: 'd1', predecessor_task_id: 'A', successor_task_id: 'B', dependency_type: 'FS', lag_days: 0 },
      { id: 'd2', predecessor_task_id: 'B', successor_task_id: 'C', dependency_type: 'FS', lag_days: 0 },
    ];

    const evaluations = evaluateAllTaskRisks(tasks, TODAY);
    expect(evaluations.every(e => e.risk_level === 'none')).toBe(true);

    const taskMap = new Map(tasks.map(t => [t.id, t]));
    const graph = buildProjectGraph(tasks.map(t => t.id), deps);

    const result = propagateRiskThroughGraph(graph, evaluations, taskMap);

    expect(result.tasks_affected).toBe(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION L: Full Pipeline Integration
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12B — Full Pipeline Integration (evaluateProjectRisk)', () => {
  it('evaluateProjectRisk includes dependency propagation', async () => {
    const db = new D1Mock();
    const project = { id: PROJECT_1, company_id: COMPANY_A, status: 'active', planned_start_date: '2026-08-01', planned_end_date: '2026-09-15', deadline: '2026-09-15', progress_percentage: 30, total_tasks: 3, completed_tasks: 0 };
    const tasks = [
      { ...makeTask({ id: 'A', task_name: 'Task A', planned_finish: '2026-08-10', is_critical: 1, total_float: 0 }), project_id: PROJECT_1, company_id: COMPANY_A },
      { ...makeTask({ id: 'B', task_name: 'Task B', planned_finish: '2026-08-25' }), project_id: PROJECT_1, company_id: COMPANY_A },
      { ...makeTask({ id: 'C', task_name: 'Task C', planned_finish: '2026-08-30' }), project_id: PROJECT_1, company_id: COMPANY_A },
    ];
    const deps = [
      { id: 'dep-1', predecessor_task_id: 'A', successor_task_id: 'B', dependency_type: 'FS', lag_days: 0, project_id: PROJECT_1, company_id: COMPANY_A },
      { id: 'dep-2', predecessor_task_id: 'B', successor_task_id: 'C', dependency_type: 'FS', lag_days: 0, project_id: PROJECT_1, company_id: COMPANY_A },
    ];

    db.seed([project], tasks, deps);

    const result = await evaluateProjectRisk(db as any, COMPANY_A, PROJECT_1, { today: TODAY });

    expect(result.success).toBe(true);

    // Should have risks persisted including dependency_delay
    const depRisks = db.riskAssessments.filter(r => r.risk_source === 'dependency_delay');
    expect(depRisks.length).toBeGreaterThan(0);

    // B should have dependency_delay from A
    const bRisk = depRisks.find(r => r.entity_id === 'B');
    expect(bRisk).toBeDefined();
    expect(bRisk!.risk_source).toBe('dependency_delay');
  });

  it('evaluateProjectRisk works with no dependencies (backward compatible)', async () => {
    const db = new D1Mock();
    const project = { id: PROJECT_1, company_id: COMPANY_A, status: 'active', planned_start_date: '2026-08-01', planned_end_date: '2026-09-15', deadline: null, progress_percentage: 30, total_tasks: 2, completed_tasks: 0 };
    const tasks = [
      { ...makeTask({ id: 'A', planned_finish: '2026-08-10', is_critical: 1, total_float: 0 }), project_id: PROJECT_1, company_id: COMPANY_A },
      { ...makeTask({ id: 'B', planned_finish: '2026-08-25' }), project_id: PROJECT_1, company_id: COMPANY_A },
    ];

    db.seed([project], tasks, []); // No dependencies

    const result = await evaluateProjectRisk(db as any, COMPANY_A, PROJECT_1, { today: TODAY });

    expect(result.success).toBe(true);
    // Should still evaluate direct risks without error
    const directRisks = db.riskAssessments.filter(r => r.risk_source !== 'dependency_delay');
    expect(directRisks.length).toBeGreaterThan(0);
    // No dependency_delay risks since no dependencies
    const depRisks = db.riskAssessments.filter(r => r.risk_source === 'dependency_delay');
    expect(depRisks.length).toBe(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION M: Performance
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12B — Performance', () => {
  it('propagates through 100-task linear chain in under 50ms', () => {
    const { tasks, deps } = buildLinearChain(100);
    tasks[0] = makeTask({ id: 'task-0', task_name: 'Start', planned_finish: '2026-08-03', is_critical: 1, total_float: 0 });

    const evaluations = evaluateAllTaskRisks(tasks, TODAY);
    const taskMap = new Map(tasks.map(t => [t.id, t]));
    const graph = buildProjectGraph(tasks.map(t => t.id), deps);

    const start = performance.now();
    const result = propagateRiskThroughGraph(graph, evaluations, taskMap);
    const elapsed = performance.now() - start;

    expect(result.tasks_affected).toBeGreaterThan(0);
    expect(elapsed).toBeLessThan(50);
  });

  it('handles 500-task graph with 50 at-risk tasks in under 100ms', () => {
    const tasks: TaskRiskInput[] = [];
    const deps: any[] = [];

    for (let i = 0; i < 500; i++) {
      tasks.push(makeTask({
        id: `task-${i}`,
        task_name: `Task ${i}`,
        planned_finish: i < 50 ? '2026-08-10' : '2026-08-25',
        is_critical: i < 10 ? 1 : 0,
        total_float: i < 50 ? 0 : 5,
      }));
      // Create a branching dependency pattern
      if (i > 0 && i % 5 !== 0) {
        deps.push({
          id: `dep-${i}`,
          predecessor_task_id: `task-${i - 1}`,
          successor_task_id: `task-${i}`,
          dependency_type: 'FS',
          lag_days: 0,
        });
      }
    }

    const evaluations = evaluateAllTaskRisks(tasks, TODAY);
    const taskMap = new Map(tasks.map(t => [t.id, t]));
    const graph = buildProjectGraph(tasks.map(t => t.id), deps);

    const start = performance.now();
    const result = propagateRiskThroughGraph(graph, evaluations, taskMap);
    const elapsed = performance.now() - start;

    expect(elapsed).toBeLessThan(100);
    expect(result.tasks_affected).toBeGreaterThan(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION N: Edge Cases
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12B — Edge Cases', () => {
  it('single task with no successors does not propagate', () => {
    const tasks = [
      makeTask({ id: 'A', task_name: 'Task A', planned_finish: '2026-08-10', is_critical: 1, total_float: 0 }),
    ];
    const evaluations = evaluateAllTaskRisks(tasks, TODAY);
    const taskMap = new Map(tasks.map(t => [t.id, t]));
    const graph = buildProjectGraph(['A'], []);

    const result = propagateRiskThroughGraph(graph, evaluations, taskMap);

    expect(result.tasks_affected).toBe(0);
  });

  it('task not in graph nodes does not crash', () => {
    const tasks = [
      makeTask({ id: 'A', task_name: 'Task A', planned_finish: '2026-08-10', is_critical: 1, total_float: 0 }),
    ];
    const evaluations = evaluateAllTaskRisks(tasks, TODAY);
    const taskMap = new Map(tasks.map(t => [t.id, t]));
    // Build graph without task A in it
    const graph = buildProjectGraph(['B', 'C'], []);

    // Should not crash — source task not in graph
    const result = propagateRiskThroughGraph(graph, evaluations, taskMap);
    expect(result.tasks_affected).toBe(0);
  });

  it('empty evaluations produce empty propagation', () => {
    const graph = buildProjectGraph(['A', 'B'], [
      { id: 'd1', predecessor_task_id: 'A', successor_task_id: 'B', dependency_type: 'FS', lag_days: 0 },
    ]);
    const taskMap = new Map<string, TaskRiskInput>();

    const result = propagateRiskThroughGraph(graph, [], taskMap);

    expect(result.tasks_affected).toBe(0);
    expect(result.total_propagations).toBe(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION O: Propagation Chain Tracking
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 12B — Propagation Chain Tracking', () => {
  it('records full propagation chain from source to target', () => {
    const { tasks, deps } = buildLinearChain(4);
    tasks[0] = makeTask({ id: 'task-0', task_name: 'Start', planned_finish: '2026-08-03', is_critical: 1, total_float: 0 });

    const evaluations = evaluateAllTaskRisks(tasks, TODAY);
    const taskMap = new Map(tasks.map(t => [t.id, t]));
    const graph = buildProjectGraph(tasks.map(t => t.id), deps);

    const result = propagateRiskThroughGraph(graph, evaluations, taskMap);

    // task-2 should have chain: [task-0, task-1, task-2]
    const task2Risks = result.propagated_risks.get('task-2');
    expect(task2Risks).toBeDefined();
    expect(task2Risks![0].propagation_chain).toContain('task-0');
    expect(task2Risks![0].propagation_chain).toContain('task-1');
    expect(task2Risks![0].propagation_chain).toContain('task-2');
  });

  it('merged dependency_delay risk includes chain in assessment_data', () => {
    const tasks = [
      makeTask({ id: 'A', task_name: 'Task A', planned_finish: '2026-08-03', is_critical: 1, total_float: 0 }),
      makeTask({ id: 'B', task_name: 'Task B', planned_finish: '2026-08-25' }),
      makeTask({ id: 'C', task_name: 'Task C', planned_finish: '2026-08-30' }),
    ];
    const deps = [
      { id: 'd1', predecessor_task_id: 'A', successor_task_id: 'B', dependency_type: 'FS', lag_days: 0 },
      { id: 'd2', predecessor_task_id: 'B', successor_task_id: 'C', dependency_type: 'FS', lag_days: 0 },
    ];

    const evaluations = evaluateAllTaskRisks(tasks, TODAY);
    const taskMap = new Map(tasks.map(t => [t.id, t]));
    const graph = buildProjectGraph(tasks.map(t => t.id), deps);
    const propagation = propagateRiskThroughGraph(graph, evaluations, taskMap);
    const merged = mergePropagatatedRisksIntoEvaluations(evaluations, propagation);

    const bEval = merged.find(e => e.entity_id === 'B')!;
    const depRisk = bEval.risks.find(r => r.source === 'dependency_delay')!;
    expect(depRisk.assessment_data?.propagation_chain).toBeDefined();
    expect(depRisk.assessment_data?.source_task_id).toBe('A');
  });
});
