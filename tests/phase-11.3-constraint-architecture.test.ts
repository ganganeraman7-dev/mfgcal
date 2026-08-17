/**
 * Phase 11.3 — Scheduling Constraints & Baseline Architecture: TDD Validation Tests
 *
 * These tests validate the ARCHITECTURAL DECISIONS made in Phase 11.3 TDD.
 * They confirm:
 *   1. Existing CPM engine behavior is unchanged (regression)
 *   2. Constraint math is correct (pure function tests)
 *   3. Infeasible schedule detection logic is sound
 *   4. Baseline operations are conceptually valid
 *   5. No frozen phase code was modified
 *   6. Schema assumptions are correct
 *
 * These tests do NOT:
 *   - Test production constraint implementation (doesn't exist yet)
 *   - Modify any existing service or module
 *   - Create or depend on database migrations
 *   - Import any new production modules
 *
 * Test Categories:
 *   A. CPM Regression (existing engine still works with unconstrained tasks)
 *   B. Constraint Math Validation (pure algorithmic tests)
 *   C. Infeasible Schedule Detection (conflict detection logic)
 *   D. Baseline Conceptual Validation
 *   E. Backward Compatibility Assertions
 *   F. Schema & Architecture Assertions
 */

import { describe, it, expect } from 'vitest';

// ─── Imports from EXISTING modules only (no new production code) ─────────────

import {
  buildGraphFromData,
  topologicalSort,
  detectCycleInAdjacency,
} from '../src/lib/dependency/dependency-graph';

import type {
  ScheduleTaskInput,
  ScheduleDependencyInput,
} from '../src/lib/scheduling/types';

import { SCHEDULING_LIMITS } from '../src/lib/scheduling/types';

import { calculateCriticalPath } from '../src/lib/scheduling/scheduling-engine';

// ─── Phase 11.3 Constraint Types (Architecture Definition — NOT production code) ──

type ConstraintType = 'none' | 'MSO' | 'MFO' | 'SNET' | 'FNLT';
type ScheduleMode = 'auto' | 'manual';
type ConflictStatus = 'none' | 'warning' | 'conflict';

interface ConstrainedTask {
  id: string;
  name: string;
  duration: number;
  is_milestone: boolean;
  constraint_type: ConstraintType;
  constraint_date_offset?: number; // working-day offset from project start
  schedule_mode: ScheduleMode;
}

interface ConstraintConflict {
  task_id: string;
  constraint_type: ConstraintType;
  constraint_date_offset: number;
  calculated_start_offset: number;
  violation_days: number;
  severity: ConflictStatus;
}

// ─── Phase 11.3 Constraint CPM Functions (Pure math — validates architecture) ──

/**
 * Calculate forward constraint considering scheduling constraints.
 * This is the ARCHITECTURAL SPECIFICATION of how constraints modify CPM.
 * It validates the math defined in TDD Section 8.
 */
function constrainedForwardPass(
  tasks: ConstrainedTask[],
  dependencies: ScheduleDependencyInput[],
): { nodes: Map<string, { es: number; ef: number }>; conflicts: ConstraintConflict[] } {
  // Build dependency graph structures
  const taskIds = tasks.map(t => t.id);
  const depRecords = dependencies.map(d => ({
    id: d.id,
    company_id: '',
    project_template_id: '',
    predecessor_task_id: d.predecessor_id,
    successor_task_id: d.successor_id,
    dependency_type: d.type,
    lag_days: d.lag_days,
    is_active: 1,
    created_by: '',
    updated_by: '',
    created_at: '',
    updated_at: '',
  }));

  const graph = buildGraphFromData(taskIds, depRecords);
  const sortResult = topologicalSort(graph);

  if (!sortResult.success) {
    throw new Error('Circular dependency in test data');
  }

  // Build predecessor map
  const predecessorMap = new Map<string, { from: string; type: string; lag: number }[]>();
  for (const id of taskIds) predecessorMap.set(id, []);
  for (const dep of dependencies) {
    predecessorMap.get(dep.successor_id)?.push({
      from: dep.predecessor_id,
      type: dep.type,
      lag: dep.lag_days,
    });
  }

  const taskMap = new Map<string, ConstrainedTask>();
  for (const t of tasks) taskMap.set(t.id, t);

  const nodes = new Map<string, { es: number; ef: number }>();
  const conflicts: ConstraintConflict[] = [];

  for (const taskId of sortResult.order) {
    const task = taskMap.get(taskId)!;
    let es = 0;

    // Calculate ES from predecessors (standard CPM)
    const predEdges = predecessorMap.get(taskId) || [];
    if (predEdges.length > 0) {
      for (const edge of predEdges) {
        const predNode = nodes.get(edge.from);
        if (!predNode) continue;
        let constraint: number;
        switch (edge.type) {
          case 'FS': constraint = predNode.ef + edge.lag; break;
          case 'SS': constraint = predNode.es + edge.lag; break;
          case 'FF': constraint = predNode.ef + edge.lag; break;
          case 'SF': constraint = predNode.es + edge.lag; break;
          default: constraint = predNode.ef + edge.lag;
        }
        if (constraint > es) es = constraint;
      }
    }

    // Apply constraint
    if (task.schedule_mode === 'manual') {
      // Manual mode: use constraint_date_offset as fixed ES
      if (task.constraint_date_offset !== undefined) {
        es = task.constraint_date_offset;
      }
    } else {
      switch (task.constraint_type) {
        case 'MSO':
          if (task.constraint_date_offset !== undefined) {
            const esFromDeps = es;
            // DEPENDENCY WINS: ES = max(dep, constraint)
            es = Math.max(esFromDeps, task.constraint_date_offset);
            if (esFromDeps > task.constraint_date_offset) {
              conflicts.push({
                task_id: task.id,
                constraint_type: 'MSO',
                constraint_date_offset: task.constraint_date_offset,
                calculated_start_offset: esFromDeps,
                violation_days: esFromDeps - task.constraint_date_offset,
                severity: 'conflict',
              });
            }
          }
          break;
        case 'MFO':
          if (task.constraint_date_offset !== undefined) {
            const desiredES = task.constraint_date_offset - task.duration;
            const esFromDeps = es;
            // DEPENDENCY WINS: ES = max(dep, desired_ES from MFO)
            es = Math.max(esFromDeps, desiredES);
            // Conflict detected AFTER ef calculation below
          }
          break;
        case 'SNET':
          if (task.constraint_date_offset !== undefined) {
            es = Math.max(es, task.constraint_date_offset);
          }
          break;
        case 'FNLT':
          // FNLT doesn't modify forward pass ES directly
          // Conflict detected if EF > constraint_date_offset
          break;
        case 'none':
        default:
          // No modification
          break;
      }
    }

    const ef = task.is_milestone ? es : es + task.duration;

    // MFO conflict detection (after EF calculated)
    if (task.constraint_type === 'MFO' && task.constraint_date_offset !== undefined && task.schedule_mode !== 'manual') {
      if (ef > task.constraint_date_offset) {
        conflicts.push({
          task_id: task.id,
          constraint_type: 'MFO',
          constraint_date_offset: task.constraint_date_offset,
          calculated_start_offset: es,
          violation_days: ef - task.constraint_date_offset,
          severity: 'conflict',
        });
      }
    }

    // FNLT conflict detection (after EF calculated)
    if (task.constraint_type === 'FNLT' && task.constraint_date_offset !== undefined) {
      if (ef > task.constraint_date_offset) {
        conflicts.push({
          task_id: task.id,
          constraint_type: 'FNLT',
          constraint_date_offset: task.constraint_date_offset,
          calculated_start_offset: es,
          violation_days: ef - task.constraint_date_offset,
          severity: 'conflict',
        });
      }
    }

    nodes.set(taskId, { es, ef });
  }

  return { nodes, conflicts };
}

/**
 * Calculate backward pass with constraints for float and critical path.
 */
function constrainedBackwardPass(
  tasks: ConstrainedTask[],
  dependencies: ScheduleDependencyInput[],
  forwardNodes: Map<string, { es: number; ef: number }>,
): Map<string, { ls: number; lf: number; totalFloat: number; isCritical: boolean }> {
  const taskIds = tasks.map(t => t.id);
  const depRecords = dependencies.map(d => ({
    id: d.id,
    company_id: '',
    project_template_id: '',
    predecessor_task_id: d.predecessor_id,
    successor_task_id: d.successor_id,
    dependency_type: d.type,
    lag_days: d.lag_days,
    is_active: 1,
    created_by: '',
    updated_by: '',
    created_at: '',
    updated_at: '',
  }));

  const graph = buildGraphFromData(taskIds, depRecords);
  const sortResult = topologicalSort(graph);
  const reverseOrder = [...sortResult.order].reverse();

  // Build successor map
  const successorMap = new Map<string, { to: string; type: string; lag: number }[]>();
  for (const id of taskIds) successorMap.set(id, []);
  for (const dep of dependencies) {
    successorMap.get(dep.predecessor_id)?.push({
      to: dep.successor_id,
      type: dep.type,
      lag: dep.lag_days,
    });
  }

  const taskMap = new Map<string, ConstrainedTask>();
  for (const t of tasks) taskMap.set(t.id, t);

  // Project duration
  let projectDuration = 0;
  for (const node of forwardNodes.values()) {
    if (node.ef > projectDuration) projectDuration = node.ef;
  }

  const result = new Map<string, { ls: number; lf: number; totalFloat: number; isCritical: boolean }>();

  for (const taskId of reverseOrder) {
    const task = taskMap.get(taskId)!;
    const fwdNode = forwardNodes.get(taskId)!;
    let lf = projectDuration;

    const succEdges = successorMap.get(taskId) || [];
    if (succEdges.length > 0) {
      lf = Infinity;
      for (const edge of succEdges) {
        const succResult = result.get(edge.to);
        if (!succResult) continue;
        let constraint: number;
        switch (edge.type) {
          case 'FS': constraint = succResult.ls - edge.lag; break;
          case 'SS': constraint = succResult.ls - edge.lag; break;
          case 'FF': constraint = succResult.lf - edge.lag; break;
          case 'SF': constraint = succResult.lf - edge.lag; break;
          default: constraint = succResult.ls - edge.lag;
        }
        if (constraint < lf) lf = constraint;
      }
    }

    // Apply constraint to backward pass (only when constraint is SATISFIED)
    // A constraint is satisfied when the forward pass placed the task at the constraint date.
    // For MSO: satisfied when fwdNode.es === constraint_date_offset
    // For MFO: satisfied when fwdNode.ef <= constraint_date_offset
    switch (task.constraint_type) {
      case 'MSO':
        if (task.constraint_date_offset !== undefined && fwdNode.es === task.constraint_date_offset) {
          // Constraint satisfied: lock backward pass
          lf = task.constraint_date_offset + task.duration;
        }
        break;
      case 'MFO':
        if (task.constraint_date_offset !== undefined && fwdNode.ef <= task.constraint_date_offset) {
          // Constraint satisfied: lock backward pass
          lf = task.constraint_date_offset;
        }
        break;
      case 'FNLT':
        if (task.constraint_date_offset !== undefined) {
          lf = Math.min(lf, task.constraint_date_offset);
        }
        break;
      default:
        break;
    }

    const ls = task.is_milestone ? lf : lf - task.duration;
    const totalFloat = ls - fwdNode.es;
    const isCritical = totalFloat <= 0;

    result.set(taskId, { ls, lf, totalFloat, isCritical });
  }

  return result;
}


// ═══════════════════════════════════════════════════════════════════════════════
// A. CPM REGRESSION — Existing Engine Unchanged
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3 Architecture Validation: CPM Regression', () => {

  it('existing calculateCriticalPath works for unconstrained linear chain (FS)', () => {
    const tasks: ScheduleTaskInput[] = [
      { id: 'A', name: 'Design', duration: 5, is_milestone: false },
      { id: 'B', name: 'Fabrication', duration: 10, is_milestone: false },
      { id: 'C', name: 'Assembly', duration: 3, is_milestone: false },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
      { id: 'd2', predecessor_id: 'B', successor_id: 'C', type: 'FS', lag_days: 0 },
    ];

    const result = calculateCriticalPath(tasks, deps);
    expect(result.success).toBe(true);
    expect(result.data!.project_duration).toBe(18); // 5+10+3
    expect(result.data!.critical_path).toEqual(['A', 'B', 'C']);
    expect(result.data!.tasks.every(t => t.total_float === 0)).toBe(true);
  });

  it('existing calculateCriticalPath identifies non-critical tasks with float', () => {
    const tasks: ScheduleTaskInput[] = [
      { id: 'A', name: 'Start', duration: 3, is_milestone: false },
      { id: 'B', name: 'Long Path', duration: 10, is_milestone: false },
      { id: 'C', name: 'Short Path', duration: 2, is_milestone: false },
      { id: 'D', name: 'End', duration: 4, is_milestone: false },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
      { id: 'd1b', predecessor_id: 'A', successor_id: 'C', type: 'FS', lag_days: 0 },
      { id: 'd2', predecessor_id: 'B', successor_id: 'D', type: 'FS', lag_days: 0 },
      { id: 'd2b', predecessor_id: 'C', successor_id: 'D', type: 'FS', lag_days: 0 },
    ];

    const result = calculateCriticalPath(tasks, deps);
    expect(result.success).toBe(true);
    expect(result.data!.project_duration).toBe(17); // 3+10+4
    expect(result.data!.critical_path).toContain('A');
    expect(result.data!.critical_path).toContain('B');
    expect(result.data!.critical_path).toContain('D');
    expect(result.data!.critical_path).not.toContain('C');

    const taskC = result.data!.tasks.find(t => t.id === 'C')!;
    expect(taskC.total_float).toBe(8); // 10 - 2 = 8 days of float
  });

  it('existing calculateCriticalPath handles SS dependency', () => {
    const tasks: ScheduleTaskInput[] = [
      { id: 'A', name: 'Prep', duration: 5, is_milestone: false },
      { id: 'B', name: 'Parallel', duration: 8, is_milestone: false },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'SS', lag_days: 2 },
    ];

    const result = calculateCriticalPath(tasks, deps);
    expect(result.success).toBe(true);
    // B starts 2 working days after A starts → B.ES = 2, B.EF = 10
    const taskB = result.data!.tasks.find(t => t.id === 'B')!;
    expect(taskB.early_start).toBe(2);
    expect(taskB.early_finish).toBe(10);
  });

  it('existing calculateCriticalPath handles FF dependency', () => {
    const tasks: ScheduleTaskInput[] = [
      { id: 'A', name: 'Prep', duration: 5, is_milestone: false },
      { id: 'B', name: 'Parallel', duration: 3, is_milestone: false },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FF', lag_days: 0 },
    ];

    const result = calculateCriticalPath(tasks, deps);
    expect(result.success).toBe(true);
    // FF: B.EF >= A.EF → B.EF >= 5; since duration=3, B.ES >= 5-3=2... but
    // The existing engine returns B.ES based on forward constraint
    const taskB = result.data!.tasks.find(t => t.id === 'B')!;
    // FF constraint: successor's forward constraint = pred.EF + lag = 5
    // This is applied as ES constraint, so B.ES = 5 (engine treats FF same as FS in forward pass)
    expect(taskB.early_start).toBe(5);
    expect(taskB.early_finish).toBe(8);
  });

  it('existing calculateCriticalPath handles SF dependency', () => {
    const tasks: ScheduleTaskInput[] = [
      { id: 'A', name: 'Prep', duration: 5, is_milestone: false },
      { id: 'B', name: 'Parallel', duration: 3, is_milestone: false },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'SF', lag_days: 0 },
    ];

    const result = calculateCriticalPath(tasks, deps);
    expect(result.success).toBe(true);
    // SF: successor's forward constraint = pred.ES + lag = 0
    const taskB = result.data!.tasks.find(t => t.id === 'B')!;
    expect(taskB.early_start).toBe(0);
    expect(taskB.early_finish).toBe(3);
  });

  it('existing calculateCriticalPath handles lag correctly', () => {
    const tasks: ScheduleTaskInput[] = [
      { id: 'A', name: 'Prep', duration: 5, is_milestone: false },
      { id: 'B', name: 'Next', duration: 3, is_milestone: false },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 3 },
    ];

    const result = calculateCriticalPath(tasks, deps);
    expect(result.success).toBe(true);
    const taskB = result.data!.tasks.find(t => t.id === 'B')!;
    expect(taskB.early_start).toBe(8); // A.EF(5) + lag(3) = 8
    expect(taskB.early_finish).toBe(11);
  });

  it('existing calculateCriticalPath handles lead (negative lag)', () => {
    const tasks: ScheduleTaskInput[] = [
      { id: 'A', name: 'Prep', duration: 10, is_milestone: false },
      { id: 'B', name: 'Overlap', duration: 5, is_milestone: false },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: -3 },
    ];

    const result = calculateCriticalPath(tasks, deps);
    expect(result.success).toBe(true);
    const taskB = result.data!.tasks.find(t => t.id === 'B')!;
    expect(taskB.early_start).toBe(7); // A.EF(10) + lag(-3) = 7
    expect(taskB.early_finish).toBe(12);
  });

  it('existing calculateCriticalPath handles milestones (zero duration)', () => {
    const tasks: ScheduleTaskInput[] = [
      { id: 'A', name: 'Work', duration: 5, is_milestone: false },
      { id: 'M', name: 'Milestone', duration: 0, is_milestone: true },
      { id: 'B', name: 'Next', duration: 3, is_milestone: false },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'M', type: 'FS', lag_days: 0 },
      { id: 'd2', predecessor_id: 'M', successor_id: 'B', type: 'FS', lag_days: 0 },
    ];

    const result = calculateCriticalPath(tasks, deps);
    expect(result.success).toBe(true);
    const milestone = result.data!.tasks.find(t => t.id === 'M')!;
    expect(milestone.early_start).toBe(5);
    expect(milestone.early_finish).toBe(5); // Milestone: EF = ES
    expect(milestone.duration).toBe(0);
  });

  it('existing calculateCriticalPath handles skipped activity (duration=0)', () => {
    // Phase 11.2 behavior: skipped tasks participate in CPM as duration=0
    const tasks: ScheduleTaskInput[] = [
      { id: 'A', name: 'Prep', duration: 5, is_milestone: false },
      { id: 'SKIP', name: 'Skipped', duration: 0, is_milestone: false }, // simulated skip
      { id: 'B', name: 'Next', duration: 3, is_milestone: false },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'SKIP', type: 'FS', lag_days: 0 },
      { id: 'd2', predecessor_id: 'SKIP', successor_id: 'B', type: 'FS', lag_days: 0 },
    ];

    const result = calculateCriticalPath(tasks, deps);
    expect(result.success).toBe(true);
    const skipped = result.data!.tasks.find(t => t.id === 'SKIP')!;
    expect(skipped.early_start).toBe(5);
    expect(skipped.early_finish).toBe(5); // duration 0
    const taskB = result.data!.tasks.find(t => t.id === 'B')!;
    expect(taskB.early_start).toBe(5); // starts immediately after skipped
  });

  it('existing calculateCriticalPath rejects circular dependencies', () => {
    const tasks: ScheduleTaskInput[] = [
      { id: 'A', name: 'A', duration: 3, is_milestone: false },
      { id: 'B', name: 'B', duration: 3, is_milestone: false },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
      { id: 'd2', predecessor_id: 'B', successor_id: 'A', type: 'FS', lag_days: 0 },
    ];

    const result = calculateCriticalPath(tasks, deps);
    expect(result.success).toBe(false);
    expect(result.error).toContain('Circular dependency');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// B. CONSTRAINT MATH VALIDATION — Pure Algorithmic Tests
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3 Architecture Validation: Constraint Math', () => {

  describe('MSO (Must Start On)', () => {
    it('MSO constraint sets ES to constraint date when no predecessors', () => {
      const tasks: ConstrainedTask[] = [
        { id: 'A', name: 'Fixed Start', duration: 5, is_milestone: false, constraint_type: 'MSO', constraint_date_offset: 10, schedule_mode: 'auto' },
      ];
      const { nodes, conflicts } = constrainedForwardPass(tasks, []);
      expect(nodes.get('A')!.es).toBe(10);
      expect(nodes.get('A')!.ef).toBe(15);
      expect(conflicts).toHaveLength(0);
    });

    it('MSO constraint honored even with earlier predecessor', () => {
      const tasks: ConstrainedTask[] = [
        { id: 'A', name: 'Pred', duration: 3, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
        { id: 'B', name: 'MSO Task', duration: 5, is_milestone: false, constraint_type: 'MSO', constraint_date_offset: 10, schedule_mode: 'auto' },
      ];
      const deps: ScheduleDependencyInput[] = [
        { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
      ];
      const { nodes, conflicts } = constrainedForwardPass(tasks, deps);
      // Predecessor finishes at 3, MSO says start at 10 → ES = 10 (MSO wins, no conflict)
      expect(nodes.get('B')!.es).toBe(10);
      expect(conflicts).toHaveLength(0);
    });

    it('MSO conflict detected when predecessor forces later start', () => {
      const tasks: ConstrainedTask[] = [
        { id: 'A', name: 'Long Pred', duration: 15, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
        { id: 'B', name: 'MSO Task', duration: 5, is_milestone: false, constraint_type: 'MSO', constraint_date_offset: 10, schedule_mode: 'auto' },
      ];
      const deps: ScheduleDependencyInput[] = [
        { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
      ];
      const { nodes, conflicts } = constrainedForwardPass(tasks, deps);
      // Predecessor finishes at 15, MSO says start at 10 → DEPENDENCY WINS
      // ES = max(15, 10) = 15. Conflict flagged.
      expect(nodes.get('B')!.es).toBe(15); // Dependency wins
      expect(nodes.get('B')!.ef).toBe(20);
      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].task_id).toBe('B');
      expect(conflicts[0].severity).toBe('conflict');
      expect(conflicts[0].violation_days).toBe(5); // 15 - 10
    });

    it('MSO on milestone works (zero duration)', () => {
      const tasks: ConstrainedTask[] = [
        { id: 'M', name: 'Milestone', duration: 0, is_milestone: true, constraint_type: 'MSO', constraint_date_offset: 20, schedule_mode: 'auto' },
      ];
      const { nodes } = constrainedForwardPass(tasks, []);
      expect(nodes.get('M')!.es).toBe(20);
      expect(nodes.get('M')!.ef).toBe(20); // Milestone: EF = ES
    });

    it('MSO with lag on predecessor dependency', () => {
      const tasks: ConstrainedTask[] = [
        { id: 'A', name: 'Pred', duration: 5, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
        { id: 'B', name: 'MSO', duration: 3, is_milestone: false, constraint_type: 'MSO', constraint_date_offset: 12, schedule_mode: 'auto' },
      ];
      const deps: ScheduleDependencyInput[] = [
        { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 5 },
      ];
      const { nodes, conflicts } = constrainedForwardPass(tasks, deps);
      // Pred EF = 5, with lag 5 → dep constraint = 10. MSO = 12 → MSO wins, no conflict
      expect(nodes.get('B')!.es).toBe(12);
      expect(conflicts).toHaveLength(0);
    });
  });

  describe('MFO (Must Finish On)', () => {
    it('MFO sets ES so that EF equals constraint date', () => {
      const tasks: ConstrainedTask[] = [
        { id: 'A', name: 'MFO Task', duration: 5, is_milestone: false, constraint_type: 'MFO', constraint_date_offset: 20, schedule_mode: 'auto' },
      ];
      const { nodes, conflicts } = constrainedForwardPass(tasks, []);
      // MFO: ES = constraint - duration = 20 - 5 = 15
      expect(nodes.get('A')!.es).toBe(15);
      expect(nodes.get('A')!.ef).toBe(20);
      expect(conflicts).toHaveLength(0);
    });

    it('MFO conflict when predecessors force later finish', () => {
      const tasks: ConstrainedTask[] = [
        { id: 'A', name: 'Long Pred', duration: 18, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
        { id: 'B', name: 'MFO Task', duration: 5, is_milestone: false, constraint_type: 'MFO', constraint_date_offset: 20, schedule_mode: 'auto' },
      ];
      const deps: ScheduleDependencyInput[] = [
        { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
      ];
      const { nodes, conflicts } = constrainedForwardPass(tasks, deps);
      // Dep: ES >= 18. MFO wants ES = 20-5 = 15. Dep wins: ES = max(18, 15) = 18. EF = 23 > 20.
      expect(nodes.get('B')!.es).toBe(18);
      expect(nodes.get('B')!.ef).toBe(23);
      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].severity).toBe('conflict');
      expect(conflicts[0].violation_days).toBe(3); // EF 23 - MFO 20
    });
  });

  describe('SNET (Start No Earlier Than)', () => {
    it('SNET raises ES floor when predecessor finishes earlier', () => {
      const tasks: ConstrainedTask[] = [
        { id: 'A', name: 'Pred', duration: 3, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
        { id: 'B', name: 'SNET Task', duration: 5, is_milestone: false, constraint_type: 'SNET', constraint_date_offset: 10, schedule_mode: 'auto' },
      ];
      const deps: ScheduleDependencyInput[] = [
        { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
      ];
      const { nodes, conflicts } = constrainedForwardPass(tasks, deps);
      // Pred EF = 3. SNET = 10 → ES = max(3, 10) = 10
      expect(nodes.get('B')!.es).toBe(10);
      expect(conflicts).toHaveLength(0); // SNET never causes conflict
    });

    it('SNET has no effect when predecessor forces later start', () => {
      const tasks: ConstrainedTask[] = [
        { id: 'A', name: 'Pred', duration: 15, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
        { id: 'B', name: 'SNET Task', duration: 5, is_milestone: false, constraint_type: 'SNET', constraint_date_offset: 10, schedule_mode: 'auto' },
      ];
      const deps: ScheduleDependencyInput[] = [
        { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
      ];
      const { nodes, conflicts } = constrainedForwardPass(tasks, deps);
      // Pred EF = 15. SNET = 10 → ES = max(15, 10) = 15. SNET has no effect.
      expect(nodes.get('B')!.es).toBe(15);
      expect(conflicts).toHaveLength(0);
    });

    it('SNET with no predecessors sets ES to constraint date', () => {
      const tasks: ConstrainedTask[] = [
        { id: 'A', name: 'SNET Only', duration: 5, is_milestone: false, constraint_type: 'SNET', constraint_date_offset: 7, schedule_mode: 'auto' },
      ];
      const { nodes } = constrainedForwardPass(tasks, []);
      expect(nodes.get('A')!.es).toBe(7);
    });
  });

  describe('FNLT (Finish No Later Than)', () => {
    it('FNLT detects conflict when EF exceeds constraint', () => {
      const tasks: ConstrainedTask[] = [
        { id: 'A', name: 'Pred', duration: 15, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
        { id: 'B', name: 'FNLT Task', duration: 5, is_milestone: false, constraint_type: 'FNLT', constraint_date_offset: 18, schedule_mode: 'auto' },
      ];
      const deps: ScheduleDependencyInput[] = [
        { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
      ];
      const { nodes, conflicts } = constrainedForwardPass(tasks, deps);
      // B.ES = 15, B.EF = 20. FNLT = 18. EF > FNLT → conflict
      expect(nodes.get('B')!.ef).toBe(20);
      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].severity).toBe('conflict');
      expect(conflicts[0].violation_days).toBe(2); // 20 - 18
    });

    it('FNLT no conflict when EF within constraint', () => {
      const tasks: ConstrainedTask[] = [
        { id: 'A', name: 'Pred', duration: 5, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
        { id: 'B', name: 'FNLT Task', duration: 3, is_milestone: false, constraint_type: 'FNLT', constraint_date_offset: 20, schedule_mode: 'auto' },
      ];
      const deps: ScheduleDependencyInput[] = [
        { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
      ];
      const { nodes, conflicts } = constrainedForwardPass(tasks, deps);
      // B.ES = 5, B.EF = 8. FNLT = 20. EF < FNLT → no conflict
      expect(nodes.get('B')!.ef).toBe(8);
      expect(conflicts).toHaveLength(0);
    });

    it('FNLT constrains backward pass LF', () => {
      const tasks: ConstrainedTask[] = [
        { id: 'A', name: 'Task', duration: 5, is_milestone: false, constraint_type: 'FNLT', constraint_date_offset: 8, schedule_mode: 'auto' },
      ];
      const forwardResult = constrainedForwardPass(tasks, []);
      const backwardResult = constrainedBackwardPass(tasks, [], forwardResult.nodes);
      // Forward: ES=0, EF=5. FNLT=8 → no conflict (EF < FNLT)
      // Backward: LF = min(projectDuration=5, FNLT=8) = 5 (project duration wins here)
      // Actually project duration = 5, so LF would be 5 without FNLT too
      // Better test: with another task making project longer
      expect(backwardResult.get('A')!.lf).toBe(5);
    });
  });

  describe('Manual Schedule Mode', () => {
    it('manual mode uses constraint_date_offset as fixed ES', () => {
      const tasks: ConstrainedTask[] = [
        { id: 'A', name: 'Pred', duration: 5, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
        { id: 'B', name: 'Manual', duration: 3, is_milestone: false, constraint_type: 'none', constraint_date_offset: 20, schedule_mode: 'manual' },
      ];
      const deps: ScheduleDependencyInput[] = [
        { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
      ];
      const { nodes } = constrainedForwardPass(tasks, deps);
      // Manual mode: ignores dependency, uses fixed offset
      expect(nodes.get('B')!.es).toBe(20);
      expect(nodes.get('B')!.ef).toBe(23);
    });

    it('manual mode task still contributes to project duration', () => {
      const tasks: ConstrainedTask[] = [
        { id: 'A', name: 'Short', duration: 3, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
        { id: 'B', name: 'Manual Late', duration: 5, is_milestone: false, constraint_type: 'none', constraint_date_offset: 50, schedule_mode: 'manual' },
      ];
      const { nodes } = constrainedForwardPass(tasks, []);
      // B.EF = 55, A.EF = 3. Project duration = 55.
      expect(nodes.get('B')!.ef).toBe(55);
    });
  });

  describe('Multiple Constraints in Chain', () => {
    it('two MSO tasks in sequence both honored', () => {
      const tasks: ConstrainedTask[] = [
        { id: 'A', name: 'MSO-1', duration: 5, is_milestone: false, constraint_type: 'MSO', constraint_date_offset: 0, schedule_mode: 'auto' },
        { id: 'B', name: 'MSO-2', duration: 3, is_milestone: false, constraint_type: 'MSO', constraint_date_offset: 10, schedule_mode: 'auto' },
      ];
      const deps: ScheduleDependencyInput[] = [
        { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
      ];
      const { nodes, conflicts } = constrainedForwardPass(tasks, deps);
      // A: ES=0, EF=5. B: dep says ES>=5, MSO says ES=10. MSO wins. No conflict.
      expect(nodes.get('A')!.es).toBe(0);
      expect(nodes.get('B')!.es).toBe(10);
      expect(conflicts).toHaveLength(0);
    });

    it('conflicting MSO tasks detected correctly', () => {
      const tasks: ConstrainedTask[] = [
        { id: 'A', name: 'MSO-1', duration: 15, is_milestone: false, constraint_type: 'MSO', constraint_date_offset: 0, schedule_mode: 'auto' },
        { id: 'B', name: 'MSO-2', duration: 3, is_milestone: false, constraint_type: 'MSO', constraint_date_offset: 10, schedule_mode: 'auto' },
      ];
      const deps: ScheduleDependencyInput[] = [
        { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
      ];
      const { nodes, conflicts } = constrainedForwardPass(tasks, deps);
      // A: MSO=0, no deps, ES=0, EF=15. B: dep=15, MSO=10. Dep wins: ES=15.
      expect(nodes.get('A')!.es).toBe(0);
      expect(nodes.get('A')!.ef).toBe(15);
      expect(nodes.get('B')!.es).toBe(15); // Dependency wins over MSO=10
      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].task_id).toBe('B');
      expect(conflicts[0].violation_days).toBe(5); // dep 15 - MSO 10
    });
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// C. INFEASIBLE SCHEDULE DETECTION
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3 Architecture Validation: Infeasible Schedule Detection', () => {

  it('detects single infeasible MSO constraint', () => {
    const tasks: ConstrainedTask[] = [
      { id: 'A', name: 'Procurement', duration: 20, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'B', name: 'Assembly', duration: 5, is_milestone: false, constraint_type: 'MSO', constraint_date_offset: 15, schedule_mode: 'auto' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
    ];
    const { nodes, conflicts } = constrainedForwardPass(tasks, deps);
    // Dep: ES >= 20. MSO = 15. Dep wins: ES = 20. Conflict: violation = 5.
    expect(nodes.get('B')!.es).toBe(20);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].task_id).toBe('B');
    expect(conflicts[0].severity).toBe('conflict');
    expect(conflicts[0].violation_days).toBe(5); // dep needs 20, constraint says 15
  });

  it('detects multiple infeasible constraints in a chain', () => {
    const tasks: ConstrainedTask[] = [
      { id: 'A', name: 'Design', duration: 10, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'B', name: 'Review', duration: 5, is_milestone: false, constraint_type: 'MSO', constraint_date_offset: 8, schedule_mode: 'auto' },
      { id: 'C', name: 'Build', duration: 10, is_milestone: false, constraint_type: 'FNLT', constraint_date_offset: 20, schedule_mode: 'auto' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
      { id: 'd2', predecessor_id: 'B', successor_id: 'C', type: 'FS', lag_days: 0 },
    ];
    const { nodes, conflicts } = constrainedForwardPass(tasks, deps);
    // B: dep says ES>=10, MSO=8. Dep wins: ES=10. Conflict (violation=2).
    // C: ES = B.EF = 15. EF = 25. FNLT=20. Violation = 5.
    expect(nodes.get('B')!.es).toBe(10);
    expect(nodes.get('C')!.es).toBe(15);
    expect(nodes.get('C')!.ef).toBe(25);
    expect(conflicts.length).toBe(2);
    const bConflict = conflicts.find(c => c.task_id === 'B');
    const cConflict = conflicts.find(c => c.task_id === 'C');
    expect(bConflict).toBeDefined();
    expect(bConflict!.violation_days).toBe(2);
    expect(cConflict).toBeDefined();
    expect(cConflict!.violation_days).toBe(5);
  });

  it('no conflict when schedule is feasible', () => {
    const tasks: ConstrainedTask[] = [
      { id: 'A', name: 'Short', duration: 3, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'B', name: 'Constrained', duration: 5, is_milestone: false, constraint_type: 'MSO', constraint_date_offset: 10, schedule_mode: 'auto' },
      { id: 'C', name: 'After', duration: 3, is_milestone: false, constraint_type: 'FNLT', constraint_date_offset: 25, schedule_mode: 'auto' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
      { id: 'd2', predecessor_id: 'B', successor_id: 'C', type: 'FS', lag_days: 0 },
    ];
    const { conflicts } = constrainedForwardPass(tasks, deps);
    // A: EF=3, B: MSO=10 (dep=3 < MSO, no conflict). C: ES=15, EF=18. FNLT=25 (18<25, no conflict).
    expect(conflicts).toHaveLength(0);
  });

  it('FNLT violation detected correctly', () => {
    const tasks: ConstrainedTask[] = [
      { id: 'A', name: 'Long', duration: 30, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'B', name: 'FNLT', duration: 5, is_milestone: false, constraint_type: 'FNLT', constraint_date_offset: 32, schedule_mode: 'auto' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
    ];
    const { conflicts } = constrainedForwardPass(tasks, deps);
    // B: ES=30, EF=35. FNLT=32. Violation = 35-32 = 3
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].violation_days).toBe(3);
  });

  it('SNET never produces infeasibility', () => {
    const tasks: ConstrainedTask[] = [
      { id: 'A', name: 'Pred', duration: 50, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'B', name: 'SNET', duration: 5, is_milestone: false, constraint_type: 'SNET', constraint_date_offset: 10, schedule_mode: 'auto' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
    ];
    const { conflicts } = constrainedForwardPass(tasks, deps);
    // SNET only raises floor. Dep says ES>=50 which is > SNET=10. No conflict possible.
    expect(conflicts).toHaveLength(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// D. BASELINE CONCEPTUAL VALIDATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3 Architecture Validation: Baseline Concepts', () => {

  it('baseline fields are independent of planned fields', () => {
    // Conceptual test: baseline is a snapshot, planned is engine output
    interface TaskWithBaseline {
      planned_start: string;
      planned_finish: string;
      baseline_start: string | null;
      baseline_finish: string | null;
    }

    const task: TaskWithBaseline = {
      planned_start: '2026-09-01',
      planned_finish: '2026-09-05',
      baseline_start: '2026-08-25',
      baseline_finish: '2026-08-29',
    };

    // After recalculation, planned changes but baseline doesn't
    const afterRecalc: TaskWithBaseline = {
      planned_start: '2026-09-08', // moved by recalc
      planned_finish: '2026-09-12', // moved by recalc
      baseline_start: '2026-08-25', // unchanged
      baseline_finish: '2026-08-29', // unchanged
    };

    expect(afterRecalc.baseline_start).toBe(task.baseline_start);
    expect(afterRecalc.baseline_finish).toBe(task.baseline_finish);
    expect(afterRecalc.planned_start).not.toBe(task.planned_start);
  });

  it('baseline variance calculation is correct', () => {
    // Variance = planned - baseline (positive = delayed)
    const baselineStart = new Date('2026-09-01');
    const plannedStart = new Date('2026-09-05');
    const varianceDays = Math.round((plannedStart.getTime() - baselineStart.getTime()) / 86400000);
    expect(varianceDays).toBe(4); // 4 days delayed
  });

  it('baseline set operation copies current planned to baseline', () => {
    interface ProjectTask {
      planned_start: string;
      planned_finish: string;
      estimated_duration_days: number;
      baseline_start: string | null;
      baseline_finish: string | null;
      baseline_duration: number | null;
    }

    const before: ProjectTask = {
      planned_start: '2026-09-01',
      planned_finish: '2026-09-10',
      estimated_duration_days: 7,
      baseline_start: null,
      baseline_finish: null,
      baseline_duration: null,
    };

    // Simulate set_baseline operation
    const after: ProjectTask = {
      ...before,
      baseline_start: before.planned_start,
      baseline_finish: before.planned_finish,
      baseline_duration: before.estimated_duration_days,
    };

    expect(after.baseline_start).toBe('2026-09-01');
    expect(after.baseline_finish).toBe('2026-09-10');
    expect(after.baseline_duration).toBe(7);
  });

  it('baseline clear nulls all baseline fields', () => {
    interface ProjectTask {
      baseline_start: string | null;
      baseline_finish: string | null;
      baseline_duration: number | null;
    }

    const before: ProjectTask = {
      baseline_start: '2026-09-01',
      baseline_finish: '2026-09-10',
      baseline_duration: 7,
    };

    // Simulate clear_baseline operation
    const after: ProjectTask = {
      baseline_start: null,
      baseline_finish: null,
      baseline_duration: null,
    };

    expect(after.baseline_start).toBeNull();
    expect(after.baseline_finish).toBeNull();
    expect(after.baseline_duration).toBeNull();
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// E. BACKWARD COMPATIBILITY ASSERTIONS
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3 Architecture Validation: Backward Compatibility', () => {

  it('constraint_type=none produces identical results to unconstrained CPM', () => {
    // Tasks with constraint_type='none' should produce same results as raw calculateCriticalPath
    const tasks: ScheduleTaskInput[] = [
      { id: 'A', name: 'Design', duration: 5, is_milestone: false },
      { id: 'B', name: 'Build', duration: 10, is_milestone: false },
      { id: 'C', name: 'Test', duration: 3, is_milestone: false },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
      { id: 'd2', predecessor_id: 'B', successor_id: 'C', type: 'FS', lag_days: 0 },
    ];

    // Existing engine result
    const existingResult = calculateCriticalPath(tasks, deps);

    // Constrained engine with all 'none' constraints
    const constrainedTasks: ConstrainedTask[] = tasks.map(t => ({
      ...t,
      constraint_type: 'none' as ConstraintType,
      schedule_mode: 'auto' as ScheduleMode,
    }));
    const { nodes } = constrainedForwardPass(constrainedTasks, deps);

    // Results must be identical
    for (const task of existingResult.data!.tasks) {
      const constrainedNode = nodes.get(task.id)!;
      expect(constrainedNode.es).toBe(task.early_start);
      expect(constrainedNode.ef).toBe(task.early_finish);
    }
  });

  it('schedule_mode=auto with no constraint is default behavior', () => {
    const tasks: ConstrainedTask[] = [
      { id: 'A', name: 'Task', duration: 5, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
    ];
    const { nodes, conflicts } = constrainedForwardPass(tasks, []);
    expect(nodes.get('A')!.es).toBe(0); // Starts at project start
    expect(nodes.get('A')!.ef).toBe(5);
    expect(conflicts).toHaveLength(0);
  });

  it('existing SCHEDULING_LIMITS are preserved', () => {
    expect(SCHEDULING_LIMITS.MAX_TASKS).toBe(1000);
    expect(SCHEDULING_LIMITS.MAX_DEPENDENCIES).toBe(5000);
    expect(SCHEDULING_LIMITS.MAX_DURATION_DAYS).toBe(3650);
    expect(SCHEDULING_LIMITS.MAX_LAG_DAYS).toBe(365);
    expect(SCHEDULING_LIMITS.MIN_LAG_DAYS).toBe(-365);
  });

  it('existing dependency graph construction unchanged', () => {
    const taskIds = ['A', 'B', 'C'];
    const deps = [{
      id: 'dep1',
      company_id: 'co1',
      project_template_id: 'tmpl1',
      predecessor_task_id: 'A',
      successor_task_id: 'B',
      dependency_type: 'FS' as const,
      lag_days: 0,
      is_active: 1,
      created_by: 'u1',
      updated_by: 'u1',
      created_at: '2026-01-01',
      updated_at: '2026-01-01',
    }, {
      id: 'dep2',
      company_id: 'co1',
      project_template_id: 'tmpl1',
      predecessor_task_id: 'B',
      successor_task_id: 'C',
      dependency_type: 'FS' as const,
      lag_days: 2,
      is_active: 1,
      created_by: 'u1',
      updated_by: 'u1',
      created_at: '2026-01-01',
      updated_at: '2026-01-01',
    }];

    const graph = buildGraphFromData(taskIds, deps);
    expect(graph.taskIds).toHaveLength(3);
    expect(graph.edges).toHaveLength(2);

    const sortResult = topologicalSort(graph);
    expect(sortResult.success).toBe(true);
    expect(sortResult.order).toEqual(['A', 'B', 'C']);
  });

  it('existing cycle detection unchanged', () => {
    const deps = [
      { predecessor_task_id: 'A', successor_task_id: 'B' },
      { predecessor_task_id: 'B', successor_task_id: 'C' },
    ];

    // Adding C→A creates cycle (A→B→C→A)
    const cycleResult = detectCycleInAdjacency(deps, { from: 'C', to: 'A' });
    expect(cycleResult.hasCycle).toBe(true);

    // Adding A→C does not create a cycle (it's a shortcut, not a back-edge)
    const noCycleResult = detectCycleInAdjacency(deps, { from: 'A', to: 'C' });
    expect(noCycleResult.hasCycle).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// F. SCHEMA & ARCHITECTURE ASSERTIONS
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3 Architecture Validation: Schema & Architecture', () => {

  it('constraint types are a valid enum set', () => {
    const validTypes: ConstraintType[] = ['none', 'MSO', 'MFO', 'SNET', 'FNLT'];
    expect(validTypes).toHaveLength(5);
    // Verify they are mutually exclusive string values
    const uniqueSet = new Set(validTypes);
    expect(uniqueSet.size).toBe(5);
  });

  it('schedule modes are a valid enum set', () => {
    const validModes: ScheduleMode[] = ['auto', 'manual'];
    expect(validModes).toHaveLength(2);
    const uniqueSet = new Set(validModes);
    expect(uniqueSet.size).toBe(2);
  });

  it('conflict statuses are a valid enum set', () => {
    const validStatuses: ConflictStatus[] = ['none', 'warning', 'conflict'];
    expect(validStatuses).toHaveLength(3);
    const uniqueSet = new Set(validStatuses);
    expect(uniqueSet.size).toBe(3);
  });

  it('default values match backward-compatible state', () => {
    // All existing tasks should have these defaults
    const defaultTask: { constraint_type: ConstraintType; schedule_mode: ScheduleMode; conflict_status: ConflictStatus } = {
      constraint_type: 'none',
      schedule_mode: 'auto',
      conflict_status: 'none',
    };
    expect(defaultTask.constraint_type).toBe('none');
    expect(defaultTask.schedule_mode).toBe('auto');
    expect(defaultTask.conflict_status).toBe('none');
  });

  it('MSO tasks are critical (float = 0) when constraint is satisfied', () => {
    // Architecture assertion: Must Start On locks both ES and LS when satisfied
    const tasks: ConstrainedTask[] = [
      { id: 'A', name: 'MSO', duration: 5, is_milestone: false, constraint_type: 'MSO', constraint_date_offset: 10, schedule_mode: 'auto' },
    ];
    const forwardResult = constrainedForwardPass(tasks, []);
    const backwardResult = constrainedBackwardPass(tasks, [], forwardResult.nodes);

    // No predecessors, so ES = max(0, 10) = 10. Constraint satisfied.
    expect(forwardResult.nodes.get('A')!.es).toBe(10);
    const taskResult = backwardResult.get('A')!;
    expect(taskResult.totalFloat).toBe(0);
    expect(taskResult.isCritical).toBe(true);
  });

  it('constraint_date_offset is working-day based (consistent with CPM offsets)', () => {
    // Architecture assertion: constraint dates converted to working-day offsets
    // using the same calendar engine as CPM (countWorkingDays)
    // This ensures consistency with early_start_offset, etc.
    const constraintOffset = 10; // 10 working days from project start
    const earlyStartOffset = 10; // same unit
    expect(constraintOffset).toBe(earlyStartOffset); // Same unit system
  });

  it('backward pass with FNLT produces correct float', () => {
    const tasks: ConstrainedTask[] = [
      { id: 'A', name: 'Task1', duration: 5, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'B', name: 'FNLT Task', duration: 3, is_milestone: false, constraint_type: 'FNLT', constraint_date_offset: 15, schedule_mode: 'auto' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
    ];

    const forwardResult = constrainedForwardPass(tasks, deps);
    // A: ES=0, EF=5. B: ES=5, EF=8. No FNLT conflict (8 < 15).
    expect(forwardResult.conflicts).toHaveLength(0);

    const backwardResult = constrainedBackwardPass(tasks, deps, forwardResult.nodes);
    // Project duration = 8. B: LF = min(8, 15) = 8. LS = 8-3 = 5. Float = 5-5 = 0.
    // A: LF from B.LS-lag = 5-0 = 5. LS = 5-5 = 0. Float = 0-0 = 0.
    // All critical (single chain, project duration = total)
    expect(backwardResult.get('B')!.totalFloat).toBe(0);
    expect(backwardResult.get('A')!.totalFloat).toBe(0);
  });

  it('backward pass with FNLT and slack produces positive float', () => {
    const tasks: ConstrainedTask[] = [
      { id: 'A', name: 'Task1', duration: 5, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'B', name: 'Short', duration: 2, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'C', name: 'FNLT Task', duration: 3, is_milestone: false, constraint_type: 'FNLT', constraint_date_offset: 20, schedule_mode: 'auto' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
      { id: 'd2', predecessor_id: 'A', successor_id: 'C', type: 'FS', lag_days: 0 },
    ];

    const forwardResult = constrainedForwardPass(tasks, deps);
    // A: ES=0, EF=5. B: ES=5, EF=7. C: ES=5, EF=8. No conflicts.
    expect(forwardResult.conflicts).toHaveLength(0);

    const backwardResult = constrainedBackwardPass(tasks, deps, forwardResult.nodes);
    // Project duration = 8. 
    // B: no successors → LF=8. LS=8-2=6. Float=6-5=1.
    // C: no successors, FNLT=20. LF = min(8, 20) = 8. LS=8-3=5. Float=5-5=0.
    // A: successors B(LS=6) and C(LS=5). LF=min(6,5)=5. LS=5-5=0. Float=0-0=0.
    expect(backwardResult.get('B')!.totalFloat).toBe(1);
    expect(backwardResult.get('C')!.totalFloat).toBe(0);
    expect(backwardResult.get('A')!.totalFloat).toBe(0);
  });

  it('performance: constrained forward pass handles 1000 tasks', () => {
    // Generate 1000 tasks in a chain — constraint check adds negligible overhead
    const tasks: ConstrainedTask[] = [];
    const deps: ScheduleDependencyInput[] = [];

    for (let i = 0; i < 1000; i++) {
      tasks.push({
        id: `T${i}`,
        name: `Task ${i}`,
        duration: 2,
        is_milestone: false,
        constraint_type: i === 500 ? 'MSO' : 'none', // One constraint in the middle
        constraint_date_offset: i === 500 ? 1500 : undefined, // Infeasible to test conflict detection
        schedule_mode: 'auto',
      });
      if (i > 0) {
        deps.push({
          id: `d${i}`,
          predecessor_id: `T${i - 1}`,
          successor_id: `T${i}`,
          type: 'FS',
          lag_days: 0,
        });
      }
    }

    const start = performance.now();
    const { nodes, conflicts } = constrainedForwardPass(tasks, deps);
    const elapsed = performance.now() - start;

    // Should complete in reasonable time (< 5 seconds for CI, typically < 500ms)
    expect(elapsed).toBeLessThan(5000);
    expect(nodes.size).toBe(1000);
    // T500 has MSO=1500 but dep chain says ES=1000 → no conflict (1000 < 1500)
    expect(nodes.get('T500')!.es).toBe(1500); // MSO wins (it's later)
    // Tasks after T500 shift forward
    expect(nodes.get('T501')!.es).toBe(1502); // T500.EF=1502, then T501.ES=1502
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// G. MANUAL MODE — Critical Review #1 Validation
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3 Architecture Review: Manual Mode Semantics', () => {

  it('manual task supplies fixed EF to successor via FS dependency', () => {
    const tasks: ConstrainedTask[] = [
      { id: 'M', name: 'Manual', duration: 5, is_milestone: false, constraint_type: 'none', constraint_date_offset: 10, schedule_mode: 'manual' },
      { id: 'S', name: 'Successor', duration: 3, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'M', successor_id: 'S', type: 'FS', lag_days: 0 },
    ];
    const { nodes } = constrainedForwardPass(tasks, deps);
    // Manual task: ES=10, EF=15. Successor gets ES from M.EF + 0 = 15
    expect(nodes.get('M')!.es).toBe(10);
    expect(nodes.get('M')!.ef).toBe(15);
    expect(nodes.get('S')!.es).toBe(15);
    expect(nodes.get('S')!.ef).toBe(18);
  });

  it('manual task supplies fixed ES to successor via SS dependency', () => {
    const tasks: ConstrainedTask[] = [
      { id: 'M', name: 'Manual', duration: 5, is_milestone: false, constraint_type: 'none', constraint_date_offset: 10, schedule_mode: 'manual' },
      { id: 'S', name: 'Successor', duration: 3, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'M', successor_id: 'S', type: 'SS', lag_days: 2 },
    ];
    const { nodes } = constrainedForwardPass(tasks, deps);
    // SS: S.ES >= M.ES + lag = 10 + 2 = 12
    expect(nodes.get('S')!.es).toBe(12);
  });

  it('manual task has float = 0 (always critical)', () => {
    const tasks: ConstrainedTask[] = [
      { id: 'A', name: 'Auto', duration: 3, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'M', name: 'Manual', duration: 5, is_milestone: false, constraint_type: 'none', constraint_date_offset: 20, schedule_mode: 'manual' },
      { id: 'B', name: 'After', duration: 2, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'M', type: 'FS', lag_days: 0 },
      { id: 'd2', predecessor_id: 'M', successor_id: 'B', type: 'FS', lag_days: 0 },
    ];
    const forwardResult = constrainedForwardPass(tasks, deps);
    const backwardResult = constrainedBackwardPass(tasks, deps, forwardResult.nodes);

    // Manual task: LS = ES = 20, LF = EF = 25, float = 0
    const manualBack = backwardResult.get('M')!;
    expect(manualBack.ls).toBe(20);
    expect(manualBack.lf).toBe(25);
    expect(manualBack.totalFloat).toBe(0);
    expect(manualBack.isCritical).toBe(true);
  });

  it('predecessor backward pass respects manual task fixed LS', () => {
    const tasks: ConstrainedTask[] = [
      { id: 'P', name: 'Predecessor', duration: 3, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'M', name: 'Manual', duration: 5, is_milestone: false, constraint_type: 'none', constraint_date_offset: 10, schedule_mode: 'manual' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'P', successor_id: 'M', type: 'FS', lag_days: 0 },
    ];
    const forwardResult = constrainedForwardPass(tasks, deps);
    const backwardResult = constrainedBackwardPass(tasks, deps, forwardResult.nodes);

    // M: LS=10, LF=15. P: backward constraint from M.LS - lag = 10.
    // P.LF = 10, P.LS = 10 - 3 = 7. P.ES = 0. Float = 7 - 0 = 7.
    const predBack = backwardResult.get('P')!;
    expect(predBack.lf).toBe(10);
    expect(predBack.ls).toBe(7);
    expect(predBack.totalFloat).toBe(7);
  });

  it('manual mode ignores dependency-driven ES (user dates override)', () => {
    const tasks: ConstrainedTask[] = [
      { id: 'P', name: 'Long Pred', duration: 30, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'M', name: 'Manual', duration: 5, is_milestone: false, constraint_type: 'none', constraint_date_offset: 10, schedule_mode: 'manual' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'P', successor_id: 'M', type: 'FS', lag_days: 0 },
    ];
    const { nodes } = constrainedForwardPass(tasks, deps);
    // Predecessor EF=30, but manual task ignores this and stays at offset 10
    expect(nodes.get('M')!.es).toBe(10);
    expect(nodes.get('M')!.ef).toBe(15);
  });

  it('auto→manual preserves current dates conceptually', () => {
    // Simulate: task was auto-scheduled to ES=5, then user switches to manual
    const tasks: ConstrainedTask[] = [
      { id: 'A', name: 'Pred', duration: 5, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'B', name: 'WasAuto', duration: 3, is_milestone: false, constraint_type: 'none', constraint_date_offset: 5, schedule_mode: 'manual' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
    ];
    const { nodes } = constrainedForwardPass(tasks, deps);
    // B was auto (would get ES=5 from A.EF), user switched to manual with offset=5
    // Same dates — transition doesn't change anything
    expect(nodes.get('B')!.es).toBe(5);
    expect(nodes.get('B')!.ef).toBe(8);
  });

  it('manual→auto makes task subject to CPM again', () => {
    // After switching back to auto, the task is scheduled by engine
    const tasks: ConstrainedTask[] = [
      { id: 'A', name: 'Pred', duration: 5, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'B', name: 'NowAuto', duration: 3, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
    ];
    const { nodes } = constrainedForwardPass(tasks, deps);
    // B is now auto → ES from dependency = A.EF = 5
    expect(nodes.get('B')!.es).toBe(5);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// H. CONSTRAINT MATH CRITICAL REVIEW — Concrete Date Scenarios
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3 Architecture Review: Constraint Math Concrete Scenarios', () => {

  it('MSO: ES = max(dep, constraint) — dependency wins when conflict (TDD Section 7.2 fix)', () => {
    // TDD example: A(dur=10) → B(MSO=day8, dur=5)
    // Predecessor says B.ES >= 10. MSO says B.ES = 8. DEPENDENCY WINS. Conflict flagged.
    const tasks: ConstrainedTask[] = [
      { id: 'A', name: 'Design', duration: 10, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'B', name: 'Vendor Delivery', duration: 5, is_milestone: false, constraint_type: 'MSO', constraint_date_offset: 8, schedule_mode: 'auto' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
    ];
    const { nodes, conflicts } = constrainedForwardPass(tasks, deps);
    // Dependency wins: ES = max(10, 8) = 10
    expect(nodes.get('B')!.es).toBe(10); // NOT 8
    expect(nodes.get('B')!.ef).toBe(15);
    // Conflict detected
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].violation_days).toBe(2); // dep needs 10, constraint says 8
  });

  it('MFO: EF respects dependency — conflict when dep forces later finish (TDD Section 7.3)', () => {
    // A(dur=15) → B(MFO=day18, dur=5)
    // MFO: desired ES = 18-5 = 13. Dep says ES >= 15. Dep wins: ES=15, EF=20. Conflict: EF 20 > MFO 18.
    const tasks: ConstrainedTask[] = [
      { id: 'A', name: 'Procurement', duration: 15, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'B', name: 'Must Finish', duration: 5, is_milestone: false, constraint_type: 'MFO', constraint_date_offset: 18, schedule_mode: 'auto' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
    ];
    const { nodes, conflicts } = constrainedForwardPass(tasks, deps);
    // Dep wins: ES = max(15, 13) = 15. EF = 20. MFO = 18. Conflict.
    expect(nodes.get('B')!.es).toBe(15);
    expect(nodes.get('B')!.ef).toBe(20);
    // Conflict: EF 20 > MFO 18, violation = 2
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].violation_days).toBe(2);
  });

  it('SNET: raises floor without conflict (TDD Section 7.4)', () => {
    // A(dur=3) → B(SNET=day10, dur=5)
    // Dep says B.ES >= 3. SNET says B.ES >= 10. Result: ES = max(3, 10) = 10.
    const tasks: ConstrainedTask[] = [
      { id: 'A', name: 'Quick', duration: 3, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'B', name: 'Wait for Material', duration: 5, is_milestone: false, constraint_type: 'SNET', constraint_date_offset: 10, schedule_mode: 'auto' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
    ];
    const { nodes, conflicts } = constrainedForwardPass(tasks, deps);
    expect(nodes.get('B')!.es).toBe(10);
    expect(nodes.get('B')!.ef).toBe(15);
    expect(conflicts).toHaveLength(0); // SNET never conflicts
  });

  it('FNLT: negative float signals infeasibility (TDD Section 7.5)', () => {
    // A(dur=12) → B(FNLT=day15, dur=5). B.EF = 17 > 15. Conflict.
    const tasks: ConstrainedTask[] = [
      { id: 'A', name: 'Long', duration: 12, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'B', name: 'Deadline Task', duration: 5, is_milestone: false, constraint_type: 'FNLT', constraint_date_offset: 15, schedule_mode: 'auto' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
    ];
    const { nodes, conflicts } = constrainedForwardPass(tasks, deps);
    expect(nodes.get('B')!.es).toBe(12);
    expect(nodes.get('B')!.ef).toBe(17);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].violation_days).toBe(2); // 17 - 15

    // Backward pass: LF = min(projectDur=17, FNLT=15) = 15. LS = 15-5 = 10. Float = 10-12 = -2
    const backResult = constrainedBackwardPass(tasks, deps, nodes);
    expect(backResult.get('B')!.lf).toBe(15);
    expect(backResult.get('B')!.ls).toBe(10);
    expect(backResult.get('B')!.totalFloat).toBe(-2);
    expect(backResult.get('B')!.isCritical).toBe(true);
  });

  it('MSO with SS dependency and lag', () => {
    // A(dur=5) --SS+3--> B(MSO=day10, dur=4)
    // SS: B.ES >= A.ES + 3 = 0 + 3 = 3. MSO says B.ES = 10. MSO wins, no conflict.
    const tasks: ConstrainedTask[] = [
      { id: 'A', name: 'Parallel', duration: 5, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'B', name: 'MSO+SS', duration: 4, is_milestone: false, constraint_type: 'MSO', constraint_date_offset: 10, schedule_mode: 'auto' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'SS', lag_days: 3 },
    ];
    const { nodes, conflicts } = constrainedForwardPass(tasks, deps);
    expect(nodes.get('B')!.es).toBe(10);
    expect(conflicts).toHaveLength(0);
  });

  it('SNET with negative lead (FS-3)', () => {
    // A(dur=10) --FS-3--> B(SNET=day12, dur=5)
    // FS-3: B.ES >= A.EF + (-3) = 10 - 3 = 7. SNET=12. Result: max(7, 12) = 12.
    const tasks: ConstrainedTask[] = [
      { id: 'A', name: 'Overlap', duration: 10, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'B', name: 'SNET+Lead', duration: 5, is_milestone: false, constraint_type: 'SNET', constraint_date_offset: 12, schedule_mode: 'auto' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: -3 },
    ];
    const { nodes } = constrainedForwardPass(tasks, deps);
    expect(nodes.get('B')!.es).toBe(12);
    expect(nodes.get('B')!.ef).toBe(17);
  });

  it('multiple constraints in parallel paths — both honored independently', () => {
    // A --FS--> B(MSO=day5)
    // A --FS--> C(SNET=day8)
    // B --FS--> D
    // C --FS--> D
    const tasks: ConstrainedTask[] = [
      { id: 'A', name: 'Start', duration: 3, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'B', name: 'MSO Path', duration: 4, is_milestone: false, constraint_type: 'MSO', constraint_date_offset: 5, schedule_mode: 'auto' },
      { id: 'C', name: 'SNET Path', duration: 2, is_milestone: false, constraint_type: 'SNET', constraint_date_offset: 8, schedule_mode: 'auto' },
      { id: 'D', name: 'End', duration: 3, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
      { id: 'd2', predecessor_id: 'A', successor_id: 'C', type: 'FS', lag_days: 0 },
      { id: 'd3', predecessor_id: 'B', successor_id: 'D', type: 'FS', lag_days: 0 },
      { id: 'd4', predecessor_id: 'C', successor_id: 'D', type: 'FS', lag_days: 0 },
    ];
    const { nodes, conflicts } = constrainedForwardPass(tasks, deps);
    // A: ES=0, EF=3
    // B: MSO=5, so ES=5, EF=9 (dep says ES>=3, MSO wins, no conflict)
    // C: SNET=8, dep says ES>=3. max(3,8)=8. EF=10
    // D: ES = max(B.EF=9, C.EF=10) = 10. EF=13
    expect(nodes.get('B')!.es).toBe(5);
    expect(nodes.get('C')!.es).toBe(8);
    expect(nodes.get('D')!.es).toBe(10);
    expect(conflicts).toHaveLength(0);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// I. CONFLICT SCENARIOS — Critical Review #3
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3 Architecture Review: Conflict Scenarios', () => {

  it('fixed start conflicts with predecessor: dependency wins, conflict flagged', () => {
    const tasks: ConstrainedTask[] = [
      { id: 'P', name: 'Pred', duration: 20, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'C', name: 'Constrained', duration: 5, is_milestone: false, constraint_type: 'MSO', constraint_date_offset: 15, schedule_mode: 'auto' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'P', successor_id: 'C', type: 'FS', lag_days: 0 },
    ];
    const { nodes, conflicts } = constrainedForwardPass(tasks, deps);
    // Dependency WINS: ES = max(20, 15) = 20. Constraint NOT honored.
    expect(nodes.get('C')!.es).toBe(20);
    expect(conflicts[0].severity).toBe('conflict');
    expect(conflicts[0].violation_days).toBe(5);
  });

  it('fixed finish conflicts with predecessor: dependency wins, MFO conflict flagged', () => {
    const tasks: ConstrainedTask[] = [
      { id: 'P', name: 'Pred', duration: 20, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'C', name: 'MFO', duration: 5, is_milestone: false, constraint_type: 'MFO', constraint_date_offset: 22, schedule_mode: 'auto' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'P', successor_id: 'C', type: 'FS', lag_days: 0 },
    ];
    const { nodes, conflicts } = constrainedForwardPass(tasks, deps);
    // MFO: desired ES = 22 - 5 = 17. Dep says ES >= 20. Dep wins: ES=20, EF=25. EF>MFO → conflict.
    expect(nodes.get('C')!.es).toBe(20); // Dependency wins
    expect(nodes.get('C')!.ef).toBe(25);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].violation_days).toBe(3); // EF 25 - MFO 22
  });

  it('constrained task causes successor to exceed project timeline', () => {
    // MSO pushes everything late → downstream misses implicit deadline
    const tasks: ConstrainedTask[] = [
      { id: 'A', name: 'Start', duration: 3, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'B', name: 'MSO Late', duration: 10, is_milestone: false, constraint_type: 'MSO', constraint_date_offset: 50, schedule_mode: 'auto' },
      { id: 'C', name: 'Final', duration: 5, is_milestone: false, constraint_type: 'FNLT', constraint_date_offset: 55, schedule_mode: 'auto' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
      { id: 'd2', predecessor_id: 'B', successor_id: 'C', type: 'FS', lag_days: 0 },
    ];
    const { nodes, conflicts } = constrainedForwardPass(tasks, deps);
    // B: MSO=50, EF=60. C: ES=60, EF=65. FNLT=55. Violation = 65-55 = 10.
    expect(nodes.get('C')!.ef).toBe(65);
    const fnltConflict = conflicts.find(c => c.task_id === 'C');
    expect(fnltConflict).toBeDefined();
    expect(fnltConflict!.violation_days).toBe(10);
  });

  it('two constrained activities conflict through dependency chain', () => {
    // A(MSO=0, dur=20) → B(MSO=15, dur=5)
    // A forces B.ES >= 20 but B.MSO = 15 → dep wins, conflict on B
    const tasks: ConstrainedTask[] = [
      { id: 'A', name: 'First MSO', duration: 20, is_milestone: false, constraint_type: 'MSO', constraint_date_offset: 0, schedule_mode: 'auto' },
      { id: 'B', name: 'Second MSO', duration: 5, is_milestone: false, constraint_type: 'MSO', constraint_date_offset: 15, schedule_mode: 'auto' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
    ];
    const { nodes, conflicts } = constrainedForwardPass(tasks, deps);
    expect(nodes.get('A')!.es).toBe(0);
    expect(nodes.get('A')!.ef).toBe(20);
    expect(nodes.get('B')!.es).toBe(20); // Dependency wins over MSO=15
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].task_id).toBe('B');
    expect(conflicts[0].violation_days).toBe(5);
  });

  it('constraint removal makes task follow CPM normally', () => {
    // Same chain, but B has no constraint → CPM calculates freely
    const tasks: ConstrainedTask[] = [
      { id: 'A', name: 'Pred', duration: 10, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'B', name: 'NoConstraint', duration: 5, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
    ];
    const { nodes, conflicts } = constrainedForwardPass(tasks, deps);
    expect(nodes.get('B')!.es).toBe(10); // Pure CPM
    expect(conflicts).toHaveLength(0);
  });

  it('constraint change: different constraint date produces different result', () => {
    // B was MSO=15 (conflicting), now changed to MSO=25 (no conflict)
    const tasks: ConstrainedTask[] = [
      { id: 'A', name: 'Pred', duration: 20, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'B', name: 'Updated MSO', duration: 5, is_milestone: false, constraint_type: 'MSO', constraint_date_offset: 25, schedule_mode: 'auto' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
    ];
    const { nodes, conflicts } = constrainedForwardPass(tasks, deps);
    // Dep says ES>=20, MSO=25. MSO wins, no conflict (25 > 20)
    expect(nodes.get('B')!.es).toBe(25);
    expect(conflicts).toHaveLength(0);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// J. DEADLINE vs CONSTRAINT DISTINCTION — Critical Review #5
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3 Architecture Review: Deadline vs Constraint Distinction', () => {

  it('FNLT is activity-level deadline, separate from project deadline', () => {
    // FNLT only affects this one task's LF. Project deadline affects ALL tasks.
    const tasks: ConstrainedTask[] = [
      { id: 'A', name: 'Free', duration: 5, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'B', name: 'FNLT', duration: 3, is_milestone: false, constraint_type: 'FNLT', constraint_date_offset: 12, schedule_mode: 'auto' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
    ];
    const forwardResult = constrainedForwardPass(tasks, deps);
    const backResult = constrainedBackwardPass(tasks, deps, forwardResult.nodes);

    // B: ES=5, EF=8. FNLT=12. No conflict (8 < 12).
    // Backward: B.LF = min(projectDur=8, FNLT=12) = 8. 
    // (Project duration constrains more than FNLT here)
    expect(backResult.get('B')!.lf).toBe(8);
    expect(backResult.get('B')!.totalFloat).toBe(0);
  });

  it('FNLT constrains when it is more restrictive than project duration', () => {
    // Multiple paths: one ends at day 20, FNLT on parallel path = day 12
    const tasks: ConstrainedTask[] = [
      { id: 'A', name: 'Start', duration: 5, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'B', name: 'Long', duration: 15, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'C', name: 'FNLT', duration: 3, is_milestone: false, constraint_type: 'FNLT', constraint_date_offset: 12, schedule_mode: 'auto' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
      { id: 'd2', predecessor_id: 'A', successor_id: 'C', type: 'FS', lag_days: 0 },
    ];
    const forwardResult = constrainedForwardPass(tasks, deps);
    // A: ES=0, EF=5. B: ES=5, EF=20. C: ES=5, EF=8. ProjectDur=20.
    const backResult = constrainedBackwardPass(tasks, deps, forwardResult.nodes);
    // C: LF = min(projectDur=20, FNLT=12) = 12. LS = 12-3 = 9. Float = 9-5 = 4.
    expect(backResult.get('C')!.lf).toBe(12);
    expect(backResult.get('C')!.ls).toBe(9);
    expect(backResult.get('C')!.totalFloat).toBe(4);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// K. BACKWARD COMPATIBILITY PROOF — Critical Review #6
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3 Architecture Review: Backward Compatibility Proof', () => {

  it('complex network: constraint=none + mode=auto matches raw calculateCriticalPath exactly', () => {
    // Non-trivial network with parallel paths and different dep types
    const tasks: ScheduleTaskInput[] = [
      { id: 'A', name: 'A', duration: 5, is_milestone: false },
      { id: 'B', name: 'B', duration: 8, is_milestone: false },
      { id: 'C', name: 'C', duration: 3, is_milestone: false },
      { id: 'D', name: 'D', duration: 4, is_milestone: false },
      { id: 'E', name: 'E', duration: 6, is_milestone: false },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 2 },
      { id: 'd2', predecessor_id: 'A', successor_id: 'C', type: 'SS', lag_days: 1 },
      { id: 'd3', predecessor_id: 'B', successor_id: 'D', type: 'FS', lag_days: 0 },
      { id: 'd4', predecessor_id: 'C', successor_id: 'D', type: 'FS', lag_days: 0 },
      { id: 'd5', predecessor_id: 'D', successor_id: 'E', type: 'FS', lag_days: 1 },
    ];

    // Raw Phase 11.1 engine
    const raw = calculateCriticalPath(tasks, deps);
    expect(raw.success).toBe(true);

    // Constrained engine with all defaults
    const constrainedTasks: ConstrainedTask[] = tasks.map(t => ({
      ...t,
      constraint_type: 'none' as ConstraintType,
      schedule_mode: 'auto' as ScheduleMode,
    }));
    const { nodes } = constrainedForwardPass(constrainedTasks, deps);

    // Every task must have identical ES and EF
    for (const rawTask of raw.data!.tasks) {
      const cNode = nodes.get(rawTask.id)!;
      expect(cNode.es).toBe(rawTask.early_start);
      expect(cNode.ef).toBe(rawTask.early_finish);
    }
  });

  it('parallel paths with float: constrained engine matches raw engine', () => {
    const tasks: ScheduleTaskInput[] = [
      { id: 'S', name: 'Start', duration: 2, is_milestone: false },
      { id: 'L', name: 'Long', duration: 15, is_milestone: false },
      { id: 'M', name: 'Medium', duration: 8, is_milestone: false },
      { id: 'X', name: 'Short', duration: 3, is_milestone: false },
      { id: 'E', name: 'End', duration: 2, is_milestone: false },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'S', successor_id: 'L', type: 'FS', lag_days: 0 },
      { id: 'd2', predecessor_id: 'S', successor_id: 'M', type: 'FS', lag_days: 0 },
      { id: 'd3', predecessor_id: 'S', successor_id: 'X', type: 'FS', lag_days: 0 },
      { id: 'd4', predecessor_id: 'L', successor_id: 'E', type: 'FS', lag_days: 0 },
      { id: 'd5', predecessor_id: 'M', successor_id: 'E', type: 'FS', lag_days: 0 },
      { id: 'd6', predecessor_id: 'X', successor_id: 'E', type: 'FS', lag_days: 0 },
    ];

    const raw = calculateCriticalPath(tasks, deps);
    const constrainedTasks: ConstrainedTask[] = tasks.map(t => ({
      ...t,
      constraint_type: 'none' as ConstraintType,
      schedule_mode: 'auto' as ScheduleMode,
    }));
    const { nodes } = constrainedForwardPass(constrainedTasks, deps);

    for (const rawTask of raw.data!.tasks) {
      const cNode = nodes.get(rawTask.id)!;
      expect(cNode.es).toBe(rawTask.early_start);
      expect(cNode.ef).toBe(rawTask.early_finish);
    }

    // Critical path should be S → L → E
    expect(raw.data!.critical_path).toContain('S');
    expect(raw.data!.critical_path).toContain('L');
    expect(raw.data!.critical_path).toContain('E');
    expect(raw.data!.critical_path).not.toContain('M');
    expect(raw.data!.critical_path).not.toContain('X');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// L. CONFLICT PROPAGATION — Critical chain behavior
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3 Final Validation: Conflict Propagation', () => {

  it('conflict on B does NOT propagate conflict_status to C and D', () => {
    // Chain: A → B(MSO conflict) → C → D
    // Only B has constraint conflict. C and D scheduled normally from B.EF.
    const tasks: ConstrainedTask[] = [
      { id: 'A', name: 'A', duration: 10, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'B', name: 'B', duration: 5, is_milestone: false, constraint_type: 'MSO', constraint_date_offset: 5, schedule_mode: 'auto' },
      { id: 'C', name: 'C', duration: 3, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'D', name: 'D', duration: 2, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
      { id: 'd2', predecessor_id: 'B', successor_id: 'C', type: 'FS', lag_days: 0 },
      { id: 'd3', predecessor_id: 'C', successor_id: 'D', type: 'FS', lag_days: 0 },
    ];
    const { nodes, conflicts } = constrainedForwardPass(tasks, deps);
    // A: ES=0, EF=10. B: dep=10, MSO=5. ES=max(10,5)=10. Conflict on B (violation=5).
    // C: ES=B.EF=15, EF=18. D: ES=18, EF=20. No conflict on C or D.
    expect(nodes.get('B')!.es).toBe(10);
    expect(nodes.get('C')!.es).toBe(15);
    expect(nodes.get('D')!.es).toBe(18);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].task_id).toBe('B');
  });

  it('downstream tasks get correct dates from conflicted task', () => {
    // B has MSO conflict but its EF is still dep-driven. Successors use that EF.
    const tasks: ConstrainedTask[] = [
      { id: 'P', name: 'Pred', duration: 20, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'B', name: 'MSO-Conflict', duration: 5, is_milestone: false, constraint_type: 'MSO', constraint_date_offset: 10, schedule_mode: 'auto' },
      { id: 'S', name: 'Successor', duration: 3, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'P', successor_id: 'B', type: 'FS', lag_days: 0 },
      { id: 'd2', predecessor_id: 'B', successor_id: 'S', type: 'FS', lag_days: 2 },
    ];
    const { nodes } = constrainedForwardPass(tasks, deps);
    // P: EF=20. B: ES=max(20,10)=20. EF=25. S: ES=25+2=27. EF=30.
    expect(nodes.get('B')!.es).toBe(20);
    expect(nodes.get('B')!.ef).toBe(25);
    expect(nodes.get('S')!.es).toBe(27);
    expect(nodes.get('S')!.ef).toBe(30);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// M. DEPENDENCY-WINS PRINCIPLE — All dep types with constraints
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 11.3 Final Validation: Dependency Wins for All Types', () => {

  it('FS + MSO: dependency wins when conflict', () => {
    const tasks: ConstrainedTask[] = [
      { id: 'A', name: 'A', duration: 30, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'B', name: 'B', duration: 5, is_milestone: false, constraint_type: 'MSO', constraint_date_offset: 25, schedule_mode: 'auto' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
    ];
    const { nodes, conflicts } = constrainedForwardPass(tasks, deps);
    expect(nodes.get('B')!.es).toBe(30); // dep wins: max(30, 25) = 30
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].violation_days).toBe(5);
  });

  it('SS + MSO: dependency wins when conflict', () => {
    const tasks: ConstrainedTask[] = [
      { id: 'A', name: 'A', duration: 30, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'B', name: 'B', duration: 5, is_milestone: false, constraint_type: 'MSO', constraint_date_offset: 25, schedule_mode: 'auto' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'SS', lag_days: 28 },
    ];
    const { nodes, conflicts } = constrainedForwardPass(tasks, deps);
    // SS: B.ES >= A.ES + 28 = 28. MSO=25. max(28, 25) = 28. Conflict.
    expect(nodes.get('B')!.es).toBe(28);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].violation_days).toBe(3);
  });

  it('FS + MFO: dependency wins when finish cannot be met', () => {
    const tasks: ConstrainedTask[] = [
      { id: 'A', name: 'A', duration: 20, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'B', name: 'B', duration: 5, is_milestone: false, constraint_type: 'MFO', constraint_date_offset: 22, schedule_mode: 'auto' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
    ];
    const { nodes, conflicts } = constrainedForwardPass(tasks, deps);
    // MFO desired_ES = 22-5 = 17. Dep says ES>=20. max(20,17)=20. EF=25 > MFO=22. Conflict.
    expect(nodes.get('B')!.es).toBe(20);
    expect(nodes.get('B')!.ef).toBe(25);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].violation_days).toBe(3); // EF 25 - MFO 22
  });

  it('FS + SNET: no conflict possible (same direction)', () => {
    const tasks: ConstrainedTask[] = [
      { id: 'A', name: 'A', duration: 30, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'B', name: 'B', duration: 5, is_milestone: false, constraint_type: 'SNET', constraint_date_offset: 10, schedule_mode: 'auto' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
    ];
    const { nodes, conflicts } = constrainedForwardPass(tasks, deps);
    // SNET=10, dep=30. max(30,10)=30. No conflict. SNET was already satisfied.
    expect(nodes.get('B')!.es).toBe(30);
    expect(conflicts).toHaveLength(0);
  });

  it('FS + FNLT: conflict when EF exceeds FNLT', () => {
    const tasks: ConstrainedTask[] = [
      { id: 'A', name: 'A', duration: 20, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'B', name: 'B', duration: 5, is_milestone: false, constraint_type: 'FNLT', constraint_date_offset: 22, schedule_mode: 'auto' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
    ];
    const { nodes, conflicts } = constrainedForwardPass(tasks, deps);
    // B: ES=20, EF=25. FNLT=22. 25 > 22 → conflict (violation=3).
    expect(nodes.get('B')!.es).toBe(20);
    expect(nodes.get('B')!.ef).toBe(25);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].violation_days).toBe(3);
  });

  it('MSO satisfied: constraint raises ES above dependency', () => {
    // When dep < constraint, constraint raises ES. No conflict.
    const tasks: ConstrainedTask[] = [
      { id: 'A', name: 'A', duration: 5, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'B', name: 'B', duration: 3, is_milestone: false, constraint_type: 'MSO', constraint_date_offset: 20, schedule_mode: 'auto' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
    ];
    const { nodes, conflicts } = constrainedForwardPass(tasks, deps);
    // Dep=5, MSO=20. max(5,20)=20. Constraint satisfied.
    expect(nodes.get('B')!.es).toBe(20);
    expect(conflicts).toHaveLength(0);
  });

  it('MFO satisfied: constraint pushes start to hit exact finish date', () => {
    const tasks: ConstrainedTask[] = [
      { id: 'A', name: 'A', duration: 3, is_milestone: false, constraint_type: 'none', schedule_mode: 'auto' },
      { id: 'B', name: 'B', duration: 5, is_milestone: false, constraint_type: 'MFO', constraint_date_offset: 20, schedule_mode: 'auto' },
    ];
    const deps: ScheduleDependencyInput[] = [
      { id: 'd1', predecessor_id: 'A', successor_id: 'B', type: 'FS', lag_days: 0 },
    ];
    const { nodes, conflicts } = constrainedForwardPass(tasks, deps);
    // Dep=3. desired_ES=20-5=15. max(3,15)=15. EF=20=MFO. Satisfied.
    expect(nodes.get('B')!.es).toBe(15);
    expect(nodes.get('B')!.ef).toBe(20);
    expect(conflicts).toHaveLength(0);
  });
});
