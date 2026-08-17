globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
//#region src/lib/dependency/dependency-graph.ts
var dependency_graph_exports = /* @__PURE__ */ __exportAll({
	buildGraphFromData: () => buildGraphFromData,
	detectCycleDFS: () => detectCycleDFS,
	detectCycleInAdjacency: () => detectCycleInAdjacency,
	findCycleInSubgraph: () => findCycleInSubgraph,
	topologicalSort: () => topologicalSort,
	validateGraphData: () => validateGraphData
});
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
function buildGraphFromData(taskIds, dependencies) {
	const nodes = /* @__PURE__ */ new Map();
	const edges = [];
	for (const taskId of taskIds) nodes.set(taskId, {
		taskId,
		predecessors: [],
		successors: []
	});
	for (const dep of dependencies) {
		const edge = {
			from: dep.predecessor_task_id,
			to: dep.successor_task_id,
			type: dep.dependency_type,
			lagDays: dep.lag_days,
			dependencyId: dep.id
		};
		edges.push(edge);
		const predNode = nodes.get(dep.predecessor_task_id);
		if (predNode) predNode.successors.push(edge);
		const succNode = nodes.get(dep.successor_task_id);
		if (succNode) succNode.predecessors.push(edge);
	}
	return {
		nodes,
		edges,
		taskIds
	};
}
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
function topologicalSort(graph) {
	const inDegree = /* @__PURE__ */ new Map();
	const adjacency = /* @__PURE__ */ new Map();
	for (const taskId of graph.taskIds) {
		inDegree.set(taskId, 0);
		adjacency.set(taskId, []);
	}
	for (const edge of graph.edges) {
		const current = inDegree.get(edge.to) ?? 0;
		inDegree.set(edge.to, current + 1);
		const adj = adjacency.get(edge.from) ?? [];
		adj.push(edge.to);
		adjacency.set(edge.from, adj);
	}
	const queue = [];
	for (const [taskId, degree] of inDegree) if (degree === 0) queue.push(taskId);
	const order = [];
	while (queue.length > 0) {
		const current = queue.shift();
		order.push(current);
		const neighbors = adjacency.get(current) ?? [];
		for (const neighbor of neighbors) {
			const deg = (inDegree.get(neighbor) ?? 0) - 1;
			inDegree.set(neighbor, deg);
			if (deg === 0) queue.push(neighbor);
		}
	}
	if (order.length !== graph.taskIds.length) return {
		success: false,
		order: [],
		cycle: findCycleInSubgraph(graph.taskIds.filter((id) => !order.includes(id)), adjacency)
	};
	return {
		success: true,
		order
	};
}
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
function validateGraphData(graph) {
	const errors = [];
	for (const edge of graph.edges) if (edge.from === edge.to) errors.push({
		type: "self_reference",
		message: `Task ${edge.from} has a self-dependency.`,
		taskIds: [edge.from],
		dependencyId: edge.dependencyId
	});
	for (const edge of graph.edges) {
		if (!graph.nodes.has(edge.from)) errors.push({
			type: "missing_task",
			message: `Dependency references non-existent or inactive predecessor task: ${edge.from}`,
			taskIds: [edge.from],
			dependencyId: edge.dependencyId
		});
		if (!graph.nodes.has(edge.to)) errors.push({
			type: "missing_task",
			message: `Dependency references non-existent or inactive successor task: ${edge.to}`,
			taskIds: [edge.to],
			dependencyId: edge.dependencyId
		});
	}
	const sortResult = topologicalSort(graph);
	if (!sortResult.success) errors.push({
		type: "cycle",
		message: `Circular dependency detected: ${(sortResult.cycle || []).join(" → ")}`,
		taskIds: sortResult.cycle || []
	});
	return {
		valid: errors.length === 0,
		errors
	};
}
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
function detectCycleInAdjacency(dependencies, proposedEdge) {
	const adjacency = /* @__PURE__ */ new Map();
	const allNodes = /* @__PURE__ */ new Set();
	for (const dep of dependencies) {
		allNodes.add(dep.predecessor_task_id);
		allNodes.add(dep.successor_task_id);
		const adj = adjacency.get(dep.predecessor_task_id) ?? [];
		adj.push(dep.successor_task_id);
		adjacency.set(dep.predecessor_task_id, adj);
	}
	if (proposedEdge) {
		allNodes.add(proposedEdge.from);
		allNodes.add(proposedEdge.to);
		const adj = adjacency.get(proposedEdge.from) ?? [];
		adj.push(proposedEdge.to);
		adjacency.set(proposedEdge.from, adj);
	}
	const visited = /* @__PURE__ */ new Set();
	const recStack = /* @__PURE__ */ new Set();
	for (const node of allNodes) {
		if (visited.has(node)) continue;
		const cyclePath = detectCycleDFS(node, adjacency, visited, recStack);
		if (cyclePath) return {
			hasCycle: true,
			cyclePath
		};
	}
	return { hasCycle: false };
}
/**
* Find a cycle in a subgraph of remaining (unprocessed) nodes using iterative DFS.
*
* Called by topologicalSort when Kahn's algorithm doesn't process all nodes.
*
* @param nodes - The remaining unprocessed node IDs
* @param adjacency - The full adjacency list
* @returns Array of task IDs forming the cycle
*/
function findCycleInSubgraph(nodes, adjacency) {
	const nodeSet = new Set(nodes);
	const visited = /* @__PURE__ */ new Set();
	const recStack = /* @__PURE__ */ new Set();
	for (const startNode of nodes) {
		if (visited.has(startNode)) continue;
		const stack = [{
			node: startNode,
			neighborIdx: 0
		}];
		visited.add(startNode);
		recStack.add(startNode);
		while (stack.length > 0) {
			const frame = stack[stack.length - 1];
			const neighbors = (adjacency.get(frame.node) ?? []).filter((n) => nodeSet.has(n));
			if (frame.neighborIdx >= neighbors.length) {
				recStack.delete(frame.node);
				stack.pop();
				continue;
			}
			const neighbor = neighbors[frame.neighborIdx];
			frame.neighborIdx++;
			if (recStack.has(neighbor)) {
				const cycle = [neighbor];
				for (let i = stack.length - 1; i >= 0; i--) {
					cycle.unshift(stack[i].node);
					if (stack[i].node === neighbor) break;
				}
				return cycle;
			}
			if (!visited.has(neighbor)) {
				visited.add(neighbor);
				recStack.add(neighbor);
				stack.push({
					node: neighbor,
					neighborIdx: 0
				});
			}
		}
	}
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
function detectCycleDFS(startNode, adjacency, visited, recStack) {
	const stack = [{
		node: startNode,
		neighborIdx: 0
	}];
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
			const cycle = [neighbor];
			for (let i = stack.length - 1; i >= 0; i--) {
				cycle.unshift(stack[i].node);
				if (stack[i].node === neighbor) break;
			}
			return cycle;
		}
		if (!visited.has(neighbor)) {
			visited.add(neighbor);
			recStack.add(neighbor);
			stack.push({
				node: neighbor,
				neighborIdx: 0
			});
		}
	}
	return null;
}
//#endregion
export { validateGraphData as a, topologicalSort as i, dependency_graph_exports as n, detectCycleInAdjacency as r, buildGraphFromData as t };
