/**
 * Constrained Scheduling Engine — Phase 11.3A
 *
 * Extends the Phase 11.1 CPM engine additively with:
 *   - Scheduling constraint mathematics (MSO, MFO, SNET, FNLT)
 *   - Manual mode behavior (fixed dates, still in dependency graph)
 *   - Constraint conflict detection and reporting
 *   - Calendar snapping for constraint dates on non-working days
 *
 * CRITICAL BACKWARD COMPATIBILITY:
 *   When ALL tasks have constraint_type='none' AND schedule_mode='auto',
 *   this engine produces IDENTICAL results to calculateCriticalPath() in Phase 11.1.
 *   The constraint logic is entirely additive — the base CPM algorithm is unchanged.
 *
 * DEPENDENCY PRECEDENCE:
 *   Dependencies ALWAYS win over constraints. Constraints represent user desires;
 *   dependencies represent physical reality. When they conflict, the schedule
 *   respects dependencies and REPORTS the constraint violation.
 *
 * Reuses:
 *   - Dependency Engine (Phase 4) — graph construction, topological sort
 *   - Base CPM logic pattern from scheduling-engine.ts
 *
 * Does NOT modify:
 *   - scheduling-engine.ts (Phase 11.1 — FROZEN)
 *   - calendar-calculation-engine.ts (Phase 11.2 — FROZEN)
 *   - project-scheduling-service.ts (extended separately in service layer)
 */

import type { ScheduleDependencyInput } from './types';
import type { DependencyType } from '../dependency/types';
import type {
  ConstrainedScheduleTaskInput,
  ConstrainedCPMResult,
  ConstrainedCPMTaskResult,
  ConstraintConflict,
  ConstraintConflictStatus,
  ConstraintType,
  ScheduleMode,
} from './constraint-types';

import {
  buildGraphFromData,
  topologicalSort,
} from '../dependency/dependency-graph';

// ─── Internal Types ───────────────────────────────────────────────────────────

/** Internal CPM node with constraint extensions */
interface ConstrainedCPMNode {
  id: string;
  name: string;
  duration: number;
  is_milestone: boolean;
  early_start: number;
  early_finish: number;
  late_start: number;
  late_finish: number;
  total_float: number;
  free_float: number;
  is_critical: boolean;
  // Constraint extensions
  constraint_type: ConstraintType;
  constraint_date_offset?: number;
  schedule_mode: ScheduleMode;
  constraint_conflict_status: ConstraintConflictStatus;
  // Track whether constraint was satisfied (for backward pass logic)
  constraint_satisfied: boolean;
}

/** Adjacency info for a dependency edge */
interface CPMEdge {
  from: string;
  to: string;
  type: DependencyType;
  lag_days: number;
}

// ─── Main Public Function ─────────────────────────────────────────────────────

/**
 * Calculate Critical Path with constraint support.
 *
 * This is the pure mathematical engine for constrained scheduling.
 * It operates on working-day offsets (not calendar dates).
 * Calendar date conversion is handled by the service layer.
 *
 * @param tasks - All tasks with constraint data
 * @param dependencies - All dependencies between tasks
 * @returns Constrained CPM result with conflicts
 */
export function calculateConstrainedCriticalPath(
  tasks: ConstrainedScheduleTaskInput[],
  dependencies: ScheduleDependencyInput[],
): ConstrainedCPMResult {
  if (!tasks || tasks.length === 0) {
    return {
      success: false,
      critical_path: [],
      tasks: [],
      project_duration: 0,
      conflicts: [],
      conflict_count: 0,
    };
  }

  // ─── Step 1: Topological Sort ─────────────────────────────────────────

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
    return {
      success: false,
      critical_path: [],
      tasks: [],
      project_duration: 0,
      conflicts: [],
      conflict_count: 0,
    };
  }

  // ─── Step 2: Build Structures ─────────────────────────────────────────

  const taskMap = new Map<string, ConstrainedScheduleTaskInput>();
  for (const task of tasks) {
    taskMap.set(task.id, task);
  }

  const edges: CPMEdge[] = dependencies.map(d => ({
    from: d.predecessor_id,
    to: d.successor_id,
    type: d.type,
    lag_days: d.lag_days,
  }));

  const predecessorMap = new Map<string, CPMEdge[]>();
  const successorMap = new Map<string, CPMEdge[]>();
  for (const taskId of taskIds) {
    predecessorMap.set(taskId, []);
    successorMap.set(taskId, []);
  }
  for (const edge of edges) {
    predecessorMap.get(edge.to)?.push(edge);
    successorMap.get(edge.from)?.push(edge);
  }

  // ─── Step 3: Forward Pass (with constraints) ──────────────────────────

  const cpmNodes = new Map<string, ConstrainedCPMNode>();
  const conflicts: ConstraintConflict[] = [];

  for (const taskId of sortResult.order) {
    const task = taskMap.get(taskId);
    if (!task) continue;

    const node: ConstrainedCPMNode = {
      id: taskId,
      name: task.name,
      duration: task.duration,
      is_milestone: task.is_milestone,
      early_start: 0,
      early_finish: 0,
      late_start: 0,
      late_finish: 0,
      total_float: 0,
      free_float: 0,
      is_critical: false,
      constraint_type: task.constraint_type,
      constraint_date_offset: task.constraint_date_offset,
      schedule_mode: task.schedule_mode,
      constraint_conflict_status: 'none',
      constraint_satisfied: false,
    };

    // ─── Manual Mode: Fixed dates from user ───────────────────────────
    if (task.schedule_mode === 'manual') {
      // Manual mode: use the persisted manual dates as fixed CPM values.
      // These dates are NOT recalculated, but ARE visible to successors.
      node.early_start = task.manual_start_offset ?? 0;
      node.early_finish = task.manual_finish_offset ?? (node.early_start + task.duration);
      node.constraint_satisfied = true; // N/A for manual
      cpmNodes.set(taskId, node);
      continue;
    }

    // ─── Auto Mode: Normal CPM with constraint overlay ────────────────

    // Calculate ES from dependencies (same as Phase 11.1)
    const predEdges = predecessorMap.get(taskId) || [];
    let esFromDeps = 0;
    if (predEdges.length > 0) {
      for (const edge of predEdges) {
        const predNode = cpmNodes.get(edge.from);
        if (!predNode) continue;
        const constraint = calculateForwardConstraint(predNode, edge);
        if (constraint > esFromDeps) {
          esFromDeps = constraint;
        }
      }
    }

    // Apply constraint logic (DEPENDENCY ALWAYS WINS when conflict exists)
    switch (task.constraint_type) {
      case 'MSO': {
        const constraintOffset = task.constraint_date_offset ?? 0;
        node.early_start = Math.max(esFromDeps, constraintOffset);

        if (esFromDeps > constraintOffset) {
          // CONFLICT: dependency requires later start than constraint allows
          node.constraint_conflict_status = 'conflict';
          node.constraint_satisfied = false;
          conflicts.push({
            task_id: taskId,
            constraint_type: 'MSO',
            constraint_date_offset: constraintOffset,
            calculated_date_offset: esFromDeps,
            violation_days: esFromDeps - constraintOffset,
            severity: 'conflict',
          });
        } else {
          // Constraint satisfied — MSO pushes start to constraint date
          node.constraint_satisfied = true;
        }
        break;
      }

      case 'MFO': {
        const constraintOffset = task.constraint_date_offset ?? 0;
        const desiredES = constraintOffset - task.duration;
        node.early_start = Math.max(esFromDeps, desiredES);
        const calculatedEF = node.early_start + task.duration;

        if (calculatedEF > constraintOffset) {
          // CONFLICT: dependency forces finish beyond constraint
          node.constraint_conflict_status = 'conflict';
          node.constraint_satisfied = false;
          conflicts.push({
            task_id: taskId,
            constraint_type: 'MFO',
            constraint_date_offset: constraintOffset,
            calculated_date_offset: calculatedEF,
            violation_days: calculatedEF - constraintOffset,
            severity: 'conflict',
          });
        } else {
          // Constraint satisfied — push task to finish exactly on constraint date
          node.early_start = constraintOffset - task.duration;
          node.constraint_satisfied = true;
        }
        break;
      }

      case 'SNET': {
        const constraintOffset = task.constraint_date_offset ?? 0;
        node.early_start = Math.max(esFromDeps, constraintOffset);
        // SNET can never conflict — it only raises the floor (same direction as dependencies)
        node.constraint_satisfied = true;
        break;
      }

      case 'FNLT': {
        // FNLT does NOT modify forward pass dates
        node.early_start = esFromDeps;
        // Conflict detection happens after EF is calculated (below)
        node.constraint_satisfied = true; // Tentative, checked after EF calculation
        break;
      }

      case 'none':
      default: {
        // No constraint — pure CPM
        node.early_start = esFromDeps;
        break;
      }
    }

    // Calculate Early Finish
    node.early_finish = task.is_milestone
      ? node.early_start
      : node.early_start + task.duration;

    // FNLT conflict detection (after EF is known)
    if (task.constraint_type === 'FNLT' && task.constraint_date_offset !== undefined) {
      if (node.early_finish > task.constraint_date_offset) {
        node.constraint_conflict_status = 'conflict';
        node.constraint_satisfied = false;
        conflicts.push({
          task_id: taskId,
          constraint_type: 'FNLT',
          constraint_date_offset: task.constraint_date_offset,
          calculated_date_offset: node.early_finish,
          violation_days: node.early_finish - task.constraint_date_offset,
          severity: 'conflict',
        });
      }
    }

    cpmNodes.set(taskId, node);
  }

  // ─── Step 4: Determine Project Duration ─────────────────────────────────

  let projectDuration = 0;
  for (const node of cpmNodes.values()) {
    if (node.early_finish > projectDuration) {
      projectDuration = node.early_finish;
    }
  }

  // ─── Step 5: Backward Pass (with constraints) ─────────────────────────

  const reverseOrder = [...sortResult.order].reverse();

  for (const taskId of reverseOrder) {
    const node = cpmNodes.get(taskId);
    if (!node) continue;
    const task = taskMap.get(taskId);
    if (!task) continue;

    // ─── Manual Mode: Lock backward pass ─────────────────────────────
    if (task.schedule_mode === 'manual') {
      // Manual mode: dates are locked. Float = 0 by definition.
      // Predecessors see this task's fixed LS for backward constraints.
      node.late_start = node.early_start;
      node.late_finish = node.early_finish;
      node.total_float = 0;
      node.is_critical = true;
      continue;
    }

    // ─── Auto Mode: Backward pass with constraint logic ──────────────
    const succEdges = successorMap.get(taskId) || [];
    let lfFromSuccs: number;

    if (succEdges.length === 0) {
      lfFromSuccs = projectDuration;
    } else {
      lfFromSuccs = Infinity;
      for (const edge of succEdges) {
        const succNode = cpmNodes.get(edge.to);
        if (!succNode) continue;
        const constraint = calculateBackwardConstraint(succNode, edge);
        if (constraint < lfFromSuccs) {
          lfFromSuccs = constraint;
        }
      }
    }

    // Apply constraint logic on backward pass
    switch (task.constraint_type) {
      case 'MSO': {
        if (node.constraint_satisfied) {
          // Constraint met: lock backward pass dates to constraint
          const constraintOffset = task.constraint_date_offset ?? 0;
          node.late_start = constraintOffset;
          node.late_finish = task.is_milestone
            ? constraintOffset
            : constraintOffset + task.duration;
        } else {
          // Constraint in conflict: use normal backward pass
          node.late_finish = lfFromSuccs;
          node.late_start = task.is_milestone ? node.late_finish : node.late_finish - task.duration;
        }
        break;
      }

      case 'MFO': {
        if (node.constraint_satisfied) {
          // Constraint met: lock backward to constraint date
          const constraintOffset = task.constraint_date_offset ?? 0;
          node.late_finish = constraintOffset;
          node.late_start = task.is_milestone
            ? constraintOffset
            : constraintOffset - task.duration;
        } else {
          // Constraint in conflict: use normal backward pass
          node.late_finish = lfFromSuccs;
          node.late_start = task.is_milestone ? node.late_finish : node.late_finish - task.duration;
        }
        break;
      }

      case 'FNLT': {
        // FNLT: LF = min(successor-driven LF, constraint date)
        const constraintOffset = task.constraint_date_offset ?? projectDuration;
        node.late_finish = Math.min(lfFromSuccs, constraintOffset);
        node.late_start = task.is_milestone ? node.late_finish : node.late_finish - task.duration;
        break;
      }

      case 'SNET':
      case 'none':
      default: {
        // No backward pass modification for SNET or none
        node.late_finish = lfFromSuccs;
        node.late_start = task.is_milestone ? node.late_finish : node.late_finish - task.duration;
        break;
      }
    }

    // Calculate float
    node.total_float = node.late_start - node.early_start;

    // Critical path: float <= 0 (negative float = infeasible)
    node.is_critical = node.total_float <= 0;
  }

  // ─── Step 6: Free Float ───────────────────────────────────────────────

  for (const taskId of sortResult.order) {
    const node = cpmNodes.get(taskId);
    if (!node) continue;
    const task = taskMap.get(taskId);
    if (!task) continue;

    // Manual tasks: free float = 0
    if (task.schedule_mode === 'manual') {
      node.free_float = 0;
      continue;
    }

    const succEdges = successorMap.get(taskId) || [];
    if (succEdges.length === 0) {
      node.free_float = node.total_float;
    } else {
      let minSlack = Infinity;
      for (const edge of succEdges) {
        const succNode = cpmNodes.get(edge.to);
        if (!succNode) continue;
        // For free float: how much can this task be delayed without affecting any successor's ES?
        const constraintVal = calculateForwardConstraint(node, edge);
        const slack = succNode.early_start - constraintVal;
        if (slack < minSlack) {
          minSlack = slack;
        }
      }
      node.free_float = Math.max(0, minSlack);
    }
  }

  // ─── Step 7: Build Results ────────────────────────────────────────────

  const critical_path: string[] = [];
  const resultTasks: ConstrainedCPMTaskResult[] = [];

  for (const taskId of sortResult.order) {
    const node = cpmNodes.get(taskId);
    if (!node) continue;

    resultTasks.push({
      id: node.id,
      name: node.name,
      duration: node.duration,
      is_milestone: node.is_milestone,
      early_start: node.early_start,
      early_finish: node.early_finish,
      late_start: node.late_start,
      late_finish: node.late_finish,
      total_float: node.total_float,
      free_float: node.free_float,
      is_critical: node.is_critical,
      constraint_type: node.constraint_type,
      schedule_mode: node.schedule_mode,
      constraint_conflict_status: node.constraint_conflict_status,
      constraint_date_offset: node.constraint_date_offset,
    });

    if (node.is_critical) {
      critical_path.push(node.id);
    }
  }

  return {
    success: true,
    critical_path,
    tasks: resultTasks,
    project_duration: projectDuration,
    conflicts,
    conflict_count: conflicts.length,
  };
}

// ─── Internal Helper Functions ────────────────────────────────────────────────

/**
 * Calculate the forward constraint from a predecessor node via a given edge.
 * Returns the earliest time the successor can begin based on dependency type.
 *
 * This is identical to Phase 11.1 logic — no modification needed.
 */
function calculateForwardConstraint(predNode: ConstrainedCPMNode, edge: CPMEdge): number {
  switch (edge.type) {
    case 'FS':
      return predNode.early_finish + edge.lag_days;
    case 'SS':
      return predNode.early_start + edge.lag_days;
    case 'FF':
      return predNode.early_finish + edge.lag_days;
    case 'SF':
      return predNode.early_start + edge.lag_days;
    default:
      return predNode.early_finish + edge.lag_days;
  }
}

/**
 * Calculate the backward constraint from a successor node via a given edge.
 * Returns the latest time the predecessor can finish based on dependency type.
 *
 * This is identical to Phase 11.1 logic — no modification needed.
 */
function calculateBackwardConstraint(succNode: ConstrainedCPMNode, edge: CPMEdge): number {
  switch (edge.type) {
    case 'FS':
      return succNode.late_start - edge.lag_days;
    case 'SS':
      return succNode.late_start - edge.lag_days;
    case 'FF':
      return succNode.late_finish - edge.lag_days;
    case 'SF':
      return succNode.late_finish - edge.lag_days;
    default:
      return succNode.late_start - edge.lag_days;
  }
}

// ─── Calendar Snapping Utility ────────────────────────────────────────────────

/**
 * Determine the snap direction for a constraint type.
 * - MSO/SNET: snap FORWARD (next working day)
 * - MFO/FNLT: snap BACKWARD (previous working day)
 *
 * @param constraintType - The constraint type
 * @returns 'forward' or 'backward'
 */
export function getConstraintSnapDirection(
  constraintType: ConstraintType,
): 'forward' | 'backward' {
  switch (constraintType) {
    case 'MSO':
    case 'SNET':
      return 'forward';
    case 'MFO':
    case 'FNLT':
      return 'backward';
    default:
      return 'forward';
  }
}

/**
 * Check if a task has any active constraint that requires engine processing.
 * Used to short-circuit constraint logic for unconstrained tasks.
 */
export function hasActiveConstraint(task: ConstrainedScheduleTaskInput): boolean {
  return task.constraint_type !== 'none' || task.schedule_mode === 'manual';
}

/**
 * Determine if a set of tasks has ANY constraints that require the constrained engine.
 * If all tasks are none/auto, the base CPM path can be used (backward compatibility).
 */
export function requiresConstrainedEngine(tasks: ConstrainedScheduleTaskInput[]): boolean {
  for (const task of tasks) {
    if (task.constraint_type !== 'none' || task.schedule_mode !== 'auto') {
      return true;
    }
  }
  return false;
}
