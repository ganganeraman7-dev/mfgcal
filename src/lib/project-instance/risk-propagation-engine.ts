/**
 * Risk Propagation Engine — Dependency-Based Risk Impact Analysis
 * Phase 12B: Uses EXISTING dependency engine for downstream impact propagation.
 *
 * Architecture:
 *   - IMPORTS from existing dependency-graph.ts (frozen, pure algorithms)
 *   - CALLS buildGraphFromData() to construct traversable graph from loaded data
 *   - WALKS successors using BFS with visited set (circular prevention)
 *   - ATTENUATES risk level as it propagates downstream
 *   - NO new graph engine — extends risk engine with dependency-aware analysis
 *
 * Data flow:
 *   1. Load project dependencies via listProjectDependencies() (single query)
 *   2. Feed into buildGraphFromData() → DependencyGraph
 *   3. For each at-risk task, traverse successors via graph.nodes
 *   4. Assign dependency_delay risk to downstream tasks (attenuated)
 *   5. Return enriched RiskEvaluation[] with propagated risks
 *
 * Attenuation strategy:
 *   Predecessor risk → Successor risk (one level lower)
 *   CRITICAL → HIGH → MEDIUM → LOW → (stop)
 *   Propagation stops when attenuated level reaches NONE or max depth reached.
 *
 * Performance:
 *   - Single query for all dependencies
 *   - In-memory BFS traversal (O(V+E))
 *   - Visited set prevents re-processing (bounded)
 *   - Max propagation depth configurable (default: 5)
 */

import { buildGraphFromData } from '../dependency/dependency-graph';
import type { DependencyGraph, DependencyGraphNode, DependencyEdge } from '../dependency/types';
import type {
  RiskLevel,
  RiskDetail,
  RiskEvaluation,
  TaskRiskInput,
} from './risk-types';
import { RISK_LEVEL_ORDER, maxRiskLevel } from './risk-types';

// ─── Configuration ────────────────────────────────────────────────────────────

export interface PropagationConfig {
  /** Maximum depth of propagation hops (default: 5) */
  max_depth: number;
  /** Whether to propagate through completed tasks (default: false) */
  propagate_through_completed: boolean;
  /** Minimum risk level to propagate (default: 'low' — stops at 'none') */
  min_propagation_level: RiskLevel;
}

export const DEFAULT_PROPAGATION_CONFIG: PropagationConfig = {
  max_depth: 5,
  propagate_through_completed: false,
  min_propagation_level: 'low',
} as const;

// ─── Propagation Result Types ─────────────────────────────────────────────────

/** A single propagated risk impact on a downstream task */
export interface PropagatedRisk {
  /** Task that receives the propagated risk */
  target_task_id: string;
  /** Original source task that has the primary risk */
  source_task_id: string;
  /** Source task name for display */
  source_task_name: string;
  /** Risk level after attenuation */
  propagated_level: RiskLevel;
  /** Original risk level at source */
  source_risk_level: RiskLevel;
  /** Propagation depth (1 = direct successor, 2 = 2nd-level, etc.) */
  depth: number;
  /** Dependency type from predecessor to this task */
  dependency_type: string;
  /** Lag days on the dependency edge */
  lag_days: number;
  /** Propagation chain from source to target */
  propagation_chain: string[];
}

/** Full propagation result for a project */
export interface PropagationResult {
  /** All propagated risks (keyed by target task ID for merging) */
  propagated_risks: Map<string, PropagatedRisk[]>;
  /** Total number of tasks affected by propagation */
  tasks_affected: number;
  /** Total propagated risk entries created */
  total_propagations: number;
}

// ─── Core Propagation ─────────────────────────────────────────────────────────

/**
 * Propagate risk through the dependency graph for all at-risk tasks.
 *
 * Uses the EXISTING dependency graph (buildGraphFromData from dependency-graph.ts)
 * to traverse successors of at-risk tasks and assign attenuated dependency_delay risks.
 *
 * @param graph - DependencyGraph built from existing buildGraphFromData()
 * @param taskEvaluations - Risk evaluations from Phase 12A evaluateAllTaskRisks()
 * @param taskMap - Map of task ID → TaskRiskInput (for status/name lookup)
 * @param config - Propagation configuration
 * @returns PropagationResult with all downstream impacts
 */
export function propagateRiskThroughGraph(
  graph: DependencyGraph,
  taskEvaluations: RiskEvaluation[],
  taskMap: Map<string, TaskRiskInput>,
  config: PropagationConfig = DEFAULT_PROPAGATION_CONFIG,
): PropagationResult {
  const propagatedRisks = new Map<string, PropagatedRisk[]>();
  let totalPropagations = 0;

  // Find all tasks that have active risk (risk_level > none)
  const atRiskTasks = taskEvaluations.filter(
    e => e.risk_level !== 'none' && e.entity_type === 'task'
  );

  // For each at-risk task, propagate downstream through successors
  for (const evaluation of atRiskTasks) {
    const sourceTaskId = evaluation.entity_id;
    const sourceTask = taskMap.get(sourceTaskId);
    if (!sourceTask) continue;

    // BFS through successors with attenuation
    const propagations = propagateFromSource(
      graph,
      sourceTaskId,
      sourceTask.task_name,
      evaluation.risk_level,
      taskMap,
      config,
    );

    // Merge into results
    for (const prop of propagations) {
      const existing = propagatedRisks.get(prop.target_task_id) || [];
      existing.push(prop);
      propagatedRisks.set(prop.target_task_id, existing);
      totalPropagations++;
    }
  }

  return {
    propagated_risks: propagatedRisks,
    tasks_affected: propagatedRisks.size,
    total_propagations: totalPropagations,
  };
}

/**
 * Propagate risk from a single source task through its downstream successors.
 * Uses BFS with visited set to prevent circular traversal.
 * Attenuates risk level at each hop.
 */
function propagateFromSource(
  graph: DependencyGraph,
  sourceTaskId: string,
  sourceTaskName: string,
  sourceRiskLevel: RiskLevel,
  taskMap: Map<string, TaskRiskInput>,
  config: PropagationConfig,
): PropagatedRisk[] {
  const results: PropagatedRisk[] = [];
  const visited = new Set<string>();
  visited.add(sourceTaskId);

  // BFS queue: [taskId, currentLevel, depth, chain]
  interface BFSEntry {
    taskId: string;
    level: RiskLevel;
    depth: number;
    chain: string[];
  }

  const queue: BFSEntry[] = [];

  // Seed queue with direct successors of source
  const sourceNode = graph.nodes.get(sourceTaskId);
  if (!sourceNode) return results;

  const attenuatedLevel = attenuateRiskLevel(sourceRiskLevel);
  if (RISK_LEVEL_ORDER[attenuatedLevel] < RISK_LEVEL_ORDER[config.min_propagation_level]) {
    return results; // Source risk too low to propagate
  }

  for (const edge of sourceNode.successors) {
    if (!visited.has(edge.to)) {
      queue.push({
        taskId: edge.to,
        level: attenuatedLevel,
        depth: 1,
        chain: [sourceTaskId, edge.to],
      });
    }
  }

  // BFS traversal
  while (queue.length > 0) {
    const entry = queue.shift()!;
    const { taskId, level, depth, chain } = entry;

    // Skip if already visited (prevents cycles)
    if (visited.has(taskId)) continue;
    visited.add(taskId);

    // Skip if max depth reached
    if (depth > config.max_depth) continue;

    // Skip if target task is completed (unless config says otherwise)
    const targetTask = taskMap.get(taskId);
    if (targetTask && !config.propagate_through_completed) {
      if (targetTask.status === 'completed' || targetTask.status === 'skipped') {
        continue; // Don't propagate to/through completed tasks
      }
    }

    // Find the edge from predecessor to this task for metadata
    const targetNode = graph.nodes.get(taskId);
    const incomingEdge = targetNode?.predecessors.find(e =>
      chain.includes(e.from) || e.from === chain[chain.length - 2]
    );

    // Record propagated risk
    results.push({
      target_task_id: taskId,
      source_task_id: sourceTaskId,
      source_task_name: sourceTaskName,
      propagated_level: level,
      source_risk_level: sourceRiskLevel,
      depth,
      dependency_type: incomingEdge?.type || 'FS',
      lag_days: incomingEdge?.lagDays || 0,
      propagation_chain: [...chain],
    });

    // Continue propagation to next level (further attenuation)
    const nextLevel = attenuateRiskLevel(level);
    if (RISK_LEVEL_ORDER[nextLevel] >= RISK_LEVEL_ORDER[config.min_propagation_level]) {
      if (targetNode) {
        for (const edge of targetNode.successors) {
          if (!visited.has(edge.to)) {
            queue.push({
              taskId: edge.to,
              level: nextLevel,
              depth: depth + 1,
              chain: [...chain, edge.to],
            });
          }
        }
      }
    }
  }

  return results;
}

// ─── Risk Attenuation ─────────────────────────────────────────────────────────

/**
 * Attenuate risk level by one step.
 * CRITICAL → HIGH → MEDIUM → LOW → NONE
 *
 * This ensures downstream tasks have progressively lower risk
 * as distance from the source increases.
 */
export function attenuateRiskLevel(level: RiskLevel): RiskLevel {
  switch (level) {
    case 'critical': return 'high';
    case 'high': return 'medium';
    case 'medium': return 'low';
    case 'low': return 'none';
    case 'none': return 'none';
  }
}

// ─── Merge Propagated Risks into Evaluations ──────────────────────────────────

/**
 * Merge propagated dependency risks into the task risk evaluations.
 *
 * For each task that receives propagated risk:
 *   - Add a 'dependency_delay' RiskDetail
 *   - Update the overall risk_level if propagated risk is higher
 *   - Preserve existing risks (additive, not replacement)
 *
 * @param evaluations - Original task evaluations from Phase 12A
 * @param propagationResult - Result from propagateRiskThroughGraph()
 * @returns Updated evaluations with propagated risks merged in
 */
export function mergePropagatatedRisksIntoEvaluations(
  evaluations: RiskEvaluation[],
  propagationResult: PropagationResult,
): RiskEvaluation[] {
  // Build evaluation lookup by entity_id
  const evalMap = new Map<string, RiskEvaluation>();
  for (const evaluation of evaluations) {
    evalMap.set(evaluation.entity_id, evaluation);
  }

  // Merge propagated risks
  for (const [targetTaskId, propagations] of propagationResult.propagated_risks) {
    let evaluation = evalMap.get(targetTaskId);

    if (!evaluation) {
      // Task exists in graph but wasn't in original evaluations (shouldn't happen, but guard)
      evaluation = {
        entity_type: 'task',
        entity_id: targetTaskId,
        risk_level: 'none',
        risks: [],
        highest_risk: null,
      };
      evalMap.set(targetTaskId, evaluation);
    }

    // Determine the highest propagated risk for this task
    // (a task may receive propagated risk from multiple predecessors)
    const highestPropagation = propagations.reduce((max, p) =>
      RISK_LEVEL_ORDER[p.propagated_level] > RISK_LEVEL_ORDER[max.propagated_level] ? p : max,
      propagations[0]
    );

    // Only add dependency_delay risk if it would meaningfully contribute
    // (don't add 'none' level propagated risks)
    if (RISK_LEVEL_ORDER[highestPropagation.propagated_level] > RISK_LEVEL_ORDER['none']) {
      // Build propagation chain description
      const chainDescription = buildPropagationChainDescription(propagations);

      const dependencyRisk: RiskDetail = {
        source: 'dependency_delay',
        level: highestPropagation.propagated_level,
        reason: `Predecessor "${highestPropagation.source_task_name}" is at risk (${highestPropagation.source_risk_level})`,
        impact_description: chainDescription,
        forecast_impact_days: null, // Dependency delay impact is indirect
        assessment_data: {
          source_task_id: highestPropagation.source_task_id,
          source_task_name: highestPropagation.source_task_name,
          source_risk_level: highestPropagation.source_risk_level,
          propagated_level: highestPropagation.propagated_level,
          depth: highestPropagation.depth,
          dependency_type: highestPropagation.dependency_type,
          lag_days: highestPropagation.lag_days,
          propagation_chain: highestPropagation.propagation_chain,
          total_upstream_risks: propagations.length,
        },
      };

      // Add to evaluation risks
      evaluation.risks.push(dependencyRisk);

      // Update overall risk level (take max of existing and propagated)
      evaluation.risk_level = maxRiskLevel(evaluation.risk_level, highestPropagation.propagated_level);

      // Update highest_risk if propagated is now the highest
      if (!evaluation.highest_risk ||
          RISK_LEVEL_ORDER[highestPropagation.propagated_level] > RISK_LEVEL_ORDER[evaluation.highest_risk.level]) {
        evaluation.highest_risk = dependencyRisk;
      }
    }
  }

  // Return all evaluations (original array order preserved)
  return evaluations.map(e => evalMap.get(e.entity_id) || e);
}

/**
 * Build a human-readable description of propagation chain(s).
 */
function buildPropagationChainDescription(propagations: PropagatedRisk[]): string {
  if (propagations.length === 1) {
    const p = propagations[0];
    if (p.depth === 1) {
      return `Direct dependency: delay propagates via ${p.dependency_type} relationship`;
    }
    return `Indirect dependency (${p.depth} hops): ${p.propagation_chain.map((_, i) => `Task ${i + 1}`).join(' → ')}`;
  }

  // Multiple upstream risks converging
  const sources = [...new Set(propagations.map(p => p.source_task_name))];
  return `${propagations.length} upstream risk${propagations.length !== 1 ? 's' : ''} from: ${sources.join(', ')}`;
}

// ─── Graph Construction Helper ────────────────────────────────────────────────

/**
 * Build a DependencyGraph from project dependency records.
 *
 * This is a thin adapter that converts ProjectDependency[] (from listProjectDependencies)
 * into the format expected by the EXISTING buildGraphFromData() function.
 *
 * @param taskIds - All task IDs in the project
 * @param dependencies - Dependencies from listProjectDependencies()
 * @returns DependencyGraph ready for traversal
 */
export function buildProjectGraph(
  taskIds: string[],
  dependencies: Array<{
    id: string;
    predecessor_task_id: string;
    successor_task_id: string;
    dependency_type: string;
    lag_days: number;
  }>,
): DependencyGraph {
  // Convert to the format expected by the existing buildGraphFromData
  // (which expects ProjectTemplateTaskDependency shape)
  const depRecords = dependencies.map(d => ({
    id: d.id,
    company_id: '', // Not used by graph construction
    project_template_id: '', // Not used by graph construction
    predecessor_task_id: d.predecessor_task_id,
    successor_task_id: d.successor_task_id,
    dependency_type: d.dependency_type,
    lag_days: d.lag_days,
    is_active: 1,
    created_by: '',
    updated_by: '',
    created_at: '',
    updated_at: '',
  }));

  // Call the EXISTING graph construction function (frozen dependency-graph.ts)
  return buildGraphFromData(taskIds, depRecords);
}
