/**
 * Dependency Graph — Pure Graph Algorithms
 *
 * Phase 4: All graph operations for the Dependency Engine.
 * This module contains ONLY pure functions that operate on graph data structures.
 *
 * It does NOT know about:
 * - Database (D1Database)
 * - Audit logging
 * - REST / HTTP
 * - Permissions
 * - Company isolation
 *
 * It is consumed by:
 * - dependency-service.ts (loads data from DB, then calls these functions)
 * - Future: Scheduling Engine (Phase 3) for topological ordering and validation
 * - Future: Any module needing graph algorithms on dependency structures
 *
 * IMPORTANT: This module models graph relationships ONLY.
 * - NO date calculations
 * - NO scheduling logic
 * - NO critical path calculations
 */

import type {
  ProjectTemplateTaskDependency,
  DependencyType,
  DependencyGraph,
  DependencyGraphNode,
  DependencyEdge,
  TopologicalSortResult,
  GraphValidationResult,
  GraphValidationError,
} from './types';

// ─── Graph Construction ───────────────────────────────────────────────────────

/**
 * Build a DependencyGraph from raw task IDs and dependency records.
 *
 * Pure function — takes data, returns a graph structure.
 * All tasks become nodes (including isolated ones with no dependencies).
 * All dependencies become directed edges.
 *
 * @param taskIds - All task IDs in the template (from milestones)
 * @param dependencies - All active dependency records
 * @returns A fully constructed DependencyGraph
 */
export function buildGraphFromData(
  taskIds: string[],
  dependencies: ProjectTemplateTaskDependency[],
): DependencyGraph {
  const nodes = new Map<string, DependencyGraphNode>();
  const edges: DependencyEdge[] = [];

  // Initialize all nodes
  for (const taskId of taskIds) {
    nodes.set(taskId, { taskId, predecessors: [], successors: [] });
  }

  // Build edges from dependency records
  for (const dep of dependencies) {
    const edge: DependencyEdge = {
      from: dep.predecessor_task_id,
      to: dep.successor_task_id,
      type: dep.dependency_type as DependencyType,
      lagDays: dep.lag_days,
      dependencyId: dep.id,
    };
    edges.push(edge);

    // Add to predecessor node's successors
    const predNode = nodes.get(dep.predecessor_task_id);
    if (predNode) {
      predNode.successors.push(edge);
    }

    // Add to successor node's predecessors
    const succNode = nodes.get(dep.successor_task_id);
    if (succNode) {
      succNode.predecessors.push(edge);
    }
  }

  return { nodes, edges, taskIds };
}

// ─── Topological Sort ─────────────────────────────────────────────────────────

/**
 * Perform a topological sort on a dependency graph.
 *
 * Uses Kahn's algorithm (BFS-based). Returns tasks in valid execution order.
 * If a cycle is detected (not all nodes processed), reports failure with cycle path.
 *
 * Pure function — no database access, no side effects.
 *
 * @param graph - The dependency graph to sort
 * @returns TopologicalSortResult with ordered task IDs or cycle information
 */
export function topologicalSort(graph: DependencyGraph): TopologicalSortResult {
  const inDegree = new Map<string, number>();
  const adjacency = new Map<string, string[]>();

  // Initialize
  for (const taskId of graph.taskIds) {
    inDegree.set(taskId, 0);
    adjacency.set(taskId, []);
  }

  // Build in-degree counts and adjacency list
  for (const edge of graph.edges) {
    const current = inDegree.get(edge.to) ?? 0;
    inDegree.set(edge.to, current + 1);

    const adj = adjacency.get(edge.from) ?? [];
    adj.push(edge.to);
    adjacency.set(edge.from, adj);
  }

  // Collect nodes with zero in-degree (starting points)
  const queue: string[] = [];
  for (const [taskId, degree] of inDegree) {
    if (degree === 0) {
      queue.push(taskId);
    }
  }

  const order: string[] = [];

  while (queue.length > 0) {
    const current = queue.shift()!;
    order.push(current);

    const neighbors = adjacency.get(current) ?? [];
    for (const neighbor of neighbors) {
      const deg = (inDegree.get(neighbor) ?? 0) - 1;
      inDegree.set(neighbor, deg);
      if (deg === 0) {
        queue.push(neighbor);
      }
    }
  }

  // If not all nodes were processed, there's a cycle
  if (order.length !== graph.taskIds.length) {
    const remaining = graph.taskIds.filter(id => !order.includes(id));
    const cycle = findCycleInSubgraph(remaining, adjacency);
    return { success: false, order: [], cycle };
  }

  return { success: true, order };
}

// ─── Graph Validation ─────────────────────────────────────────────────────────

/**
 * Validate a dependency graph for structural integrity.
 *
 * Checks for:
 * - Self-references (edge where from === to)
 * - References to missing tasks (edge referencing a node not in the graph)
 * - Circular dependencies (cycles detected via topological sort)
 *
 * Pure function — no database access, no side effects.
 *
 * @param graph - The dependency graph to validate
 * @returns GraphValidationResult with errors if any
 */
export function validateGraphData(graph: DependencyGraph): GraphValidationResult {
  const errors: GraphValidationError[] = [];

  // Check for self-references in edges
  for (const edge of graph.edges) {
    if (edge.from === edge.to) {
      errors.push({
        type: 'self_reference',
        message: `Task ${edge.from} has a self-dependency.`,
        taskIds: [edge.from],
        dependencyId: edge.dependencyId,
      });
    }
  }

  // Check for references to missing tasks (tasks in edges but not in nodes)
  for (const edge of graph.edges) {
    if (!graph.nodes.has(edge.from)) {
      errors.push({
        type: 'missing_task',
        message: `Dependency references non-existent or inactive predecessor task: ${edge.from}`,
        taskIds: [edge.from],
        dependencyId: edge.dependencyId,
      });
    }
    if (!graph.nodes.has(edge.to)) {
      errors.push({
        type: 'missing_task',
        message: `Dependency references non-existent or inactive successor task: ${edge.to}`,
        taskIds: [edge.to],
        dependencyId: edge.dependencyId,
      });
    }
  }

  // Check for cycles using topological sort
  const sortResult = topologicalSort(graph);
  if (!sortResult.success) {
    errors.push({
      type: 'cycle',
      message: `Circular dependency detected: ${(sortResult.cycle || []).join(' → ')}`,
      taskIds: sortResult.cycle || [],
    });
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

// ─── Cycle Detection ──────────────────────────────────────────────────────────

/**
 * Detect whether an adjacency list (with an optional proposed edge) contains a cycle.
 *
 * Pure function. Builds adjacency from raw dependency data, optionally adds
 * a proposed edge, then performs DFS-based cycle detection.
 *
 * @param dependencies - Array of { predecessor_task_id, successor_task_id }
 * @param proposedEdge - Optional edge to test before actual insertion
 * @returns { hasCycle, cyclePath }
 */
export function detectCycleInAdjacency(
  dependencies: Array<{ predecessor_task_id: string; successor_task_id: string }>,
  proposedEdge?: { from: string; to: string },
): { hasCycle: boolean; cyclePath?: string[] } {
  const adjacency = new Map<string, string[]>();
  const allNodes = new Set<string>();

  for (const dep of dependencies) {
    allNodes.add(dep.predecessor_task_id);
    allNodes.add(dep.successor_task_id);
    const adj = adjacency.get(dep.predecessor_task_id) ?? [];
    adj.push(dep.successor_task_id);
    adjacency.set(dep.predecessor_task_id, adj);
  }

  // Add proposed edge if provided
  if (proposedEdge) {
    allNodes.add(proposedEdge.from);
    allNodes.add(proposedEdge.to);
    const adj = adjacency.get(proposedEdge.from) ?? [];
    adj.push(proposedEdge.to);
    adjacency.set(proposedEdge.from, adj);
  }

  // DFS-based cycle detection
  const visited = new Set<string>();
  const recStack = new Set<string>();

  for (const node of allNodes) {
    if (visited.has(node)) continue;

    const cyclePath = detectCycleDFS(node, adjacency, visited, recStack);
    if (cyclePath) {
      return { hasCycle: true, cyclePath };
    }
  }

  return { hasCycle: false };
}

// ─── Internal Helpers ─────────────────────────────────────────────────────────

/**
 * Find a cycle in a subgraph of remaining (unprocessed) nodes using iterative DFS.
 *
 * Called by topologicalSort when Kahn's algorithm doesn't process all nodes.
 *
 * @param nodes - The remaining unprocessed node IDs
 * @param adjacency - The full adjacency list
 * @returns Array of task IDs forming the cycle
 */
export function findCycleInSubgraph(nodes: string[], adjacency: Map<string, string[]>): string[] {
  const nodeSet = new Set(nodes);
  const visited = new Set<string>();
  const recStack = new Set<string>();

  for (const startNode of nodes) {
    if (visited.has(startNode)) continue;

    const stack: Array<{ node: string; neighborIdx: number }> = [{ node: startNode, neighborIdx: 0 }];
    visited.add(startNode);
    recStack.add(startNode);

    while (stack.length > 0) {
      const frame = stack[stack.length - 1];
      const neighbors = (adjacency.get(frame.node) ?? []).filter(n => nodeSet.has(n));

      if (frame.neighborIdx >= neighbors.length) {
        recStack.delete(frame.node);
        stack.pop();
        continue;
      }

      const neighbor = neighbors[frame.neighborIdx];
      frame.neighborIdx++;

      if (recStack.has(neighbor)) {
        // Found a cycle — reconstruct path
        const cycle: string[] = [neighbor];
        for (let i = stack.length - 1; i >= 0; i--) {
          cycle.unshift(stack[i].node);
          if (stack[i].node === neighbor) break;
        }
        return cycle;
      }

      if (!visited.has(neighbor)) {
        visited.add(neighbor);
        recStack.add(neighbor);
        stack.push({ node: neighbor, neighborIdx: 0 });
      }
    }
  }

  // Fallback — return the first few remaining nodes
  return nodes.slice(0, 3);
}

/**
 * DFS-based cycle detection starting from a single node.
 *
 * Uses iterative DFS with explicit stack to handle arbitrary graph depth
 * without risk of call stack overflow.
 *
 * @param startNode - Node to start DFS from
 * @param adjacency - Adjacency list (node → neighbors)
 * @param visited - Set of fully explored nodes (mutated)
 * @param recStack - Set of nodes in current DFS path (mutated)
 * @returns Cycle path if found, or null
 */
export function detectCycleDFS(
  startNode: string,
  adjacency: Map<string, string[]>,
  visited: Set<string>,
  recStack: Set<string>,
): string[] | null {
  const stack: Array<{ node: string; neighborIdx: number }> = [{ node: startNode, neighborIdx: 0 }];
  visited.add(startNode);
  recStack.add(startNode);

  while (stack.length > 0) {
    const frame = stack[stack.length - 1];
    const neighbors = adjacency.get(frame.node) ?? [];

    if (frame.neighborIdx >= neighbors.length) {
      recStack.delete(frame.node);
      stack.pop();
      continue;
    }

    const neighbor = neighbors[frame.neighborIdx];
    frame.neighborIdx++;

    if (recStack.has(neighbor)) {
      // Cycle found — reconstruct path
      const cycle: string[] = [neighbor];
      for (let i = stack.length - 1; i >= 0; i--) {
        cycle.unshift(stack[i].node);
        if (stack[i].node === neighbor) break;
      }
      return cycle;
    }

    if (!visited.has(neighbor)) {
      visited.add(neighbor);
      recStack.add(neighbor);
      stack.push({ node: neighbor, neighborIdx: 0 });
    }
  }

  return null;
}
