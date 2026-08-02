/**
 * Performance Benchmark — Phase 7.6
 *
 * Measures pure-computation performance of scheduling and dependency engines
 * at representative project sizes: 10, 100, 500, 1000 activities.
 *
 * These benchmarks test the CPU-bound portion (no DB I/O) which is the part
 * we can meaningfully optimize. DB I/O is dominated by D1 network latency.
 */

import { describe, it, expect } from 'vitest';
import { buildGraphFromData, topologicalSort, detectCycleInAdjacency } from '../src/lib/dependency/dependency-graph';

// ─── Test Data Generators ─────────────────────────────────────────────────────

function generateLinearChain(size: number) {
  const taskIds = Array.from({ length: size }, (_, i) => `task-${i}`);
  const deps = Array.from({ length: size - 1 }, (_, i) => ({
    id: `dep-${i}`,
    company_id: 'c1',
    project_template_id: 'tpl',
    predecessor_task_id: `task-${i}`,
    successor_task_id: `task-${i + 1}`,
    dependency_type: 'FS' as const,
    lag_days: 0,
    is_active: 1,
    created_by: '', updated_by: '', created_at: '', updated_at: '',
  }));
  return { taskIds, deps };
}

function generateComplexGraph(size: number) {
  // Mix of linear chains with cross-dependencies (DAG, no cycles)
  const taskIds = Array.from({ length: size }, (_, i) => `task-${i}`);
  const deps: any[] = [];
  let depId = 0;

  // Main chain: 0→1→2→...→(size-1)
  for (let i = 0; i < size - 1; i++) {
    deps.push({
      id: `dep-${depId++}`,
      company_id: 'c1', project_template_id: 'tpl',
      predecessor_task_id: `task-${i}`,
      successor_task_id: `task-${i + 1}`,
      dependency_type: 'FS', lag_days: 0, is_active: 1,
      created_by: '', updated_by: '', created_at: '', updated_at: '',
    });
  }

  // Cross-dependencies (every 5th task depends on task 3 positions back)
  for (let i = 5; i < size; i += 5) {
    if (i - 3 >= 0) {
      deps.push({
        id: `dep-${depId++}`,
        company_id: 'c1', project_template_id: 'tpl',
        predecessor_task_id: `task-${i - 3}`,
        successor_task_id: `task-${i}`,
        dependency_type: 'SS', lag_days: 1, is_active: 1,
        created_by: '', updated_by: '', created_at: '', updated_at: '',
      });
    }
  }

  return { taskIds, deps };
}

// ─── Benchmarks ───────────────────────────────────────────────────────────────

describe('Performance: Topological Sort', () => {
  const sizes = [10, 100, 500, 1000];

  for (const size of sizes) {
    it(`sorts ${size} tasks (linear chain) under budget`, () => {
      const { taskIds, deps } = generateLinearChain(size);
      const graph = buildGraphFromData(taskIds, deps);

      const start = performance.now();
      const result = topologicalSort(graph);
      const elapsed = performance.now() - start;

      expect(result.success).toBe(true);
      expect(result.order!.length).toBe(size);
      // Budget: < 50ms even for 1000 tasks
      expect(elapsed).toBeLessThan(50);
    });

    it(`sorts ${size} tasks (complex DAG) under budget`, () => {
      const { taskIds, deps } = generateComplexGraph(size);
      const graph = buildGraphFromData(taskIds, deps);

      const start = performance.now();
      const result = topologicalSort(graph);
      const elapsed = performance.now() - start;

      expect(result.success).toBe(true);
      expect(result.order!.length).toBe(size);
      expect(elapsed).toBeLessThan(50);
    });
  }
});

describe('Performance: Cycle Detection', () => {
  const sizes = [10, 100, 500, 1000];

  for (const size of sizes) {
    it(`detects no cycle in ${size}-task DAG under budget`, () => {
      const { taskIds, deps } = generateLinearChain(size);
      const depsForDetection = deps.map(d => ({
        predecessor_task_id: d.predecessor_task_id,
        successor_task_id: d.successor_task_id,
      }));

      const start = performance.now();
      const result = detectCycleInAdjacency(depsForDetection);
      const elapsed = performance.now() - start;

      expect(result.hasCycle).toBe(false);
      expect(elapsed).toBeLessThan(50);
    });

    it(`detects cycle in ${size}-task graph with added back-edge under budget`, () => {
      const { taskIds, deps } = generateLinearChain(size);
      const depsForDetection = deps.map(d => ({
        predecessor_task_id: d.predecessor_task_id,
        successor_task_id: d.successor_task_id,
      }));

      const start = performance.now();
      // Add a back-edge from last to first to create a cycle
      const result = detectCycleInAdjacency(depsForDetection, {
        from: `task-${size - 1}`,
        to: 'task-0',
      });
      const elapsed = performance.now() - start;

      expect(result.hasCycle).toBe(true);
      expect(elapsed).toBeLessThan(50);
    });
  }
});

describe('Performance: Graph Construction', () => {
  const sizes = [10, 100, 500, 1000];

  for (const size of sizes) {
    it(`builds graph for ${size} tasks under budget`, () => {
      const { taskIds, deps } = generateComplexGraph(size);

      const start = performance.now();
      const graph = buildGraphFromData(taskIds, deps);
      const elapsed = performance.now() - start;

      expect(graph.taskIds.length).toBe(size);
      expect(elapsed).toBeLessThan(20);
    });
  }
});

describe('Performance: Parent Rollup Calculation (In-Memory)', () => {
  const sizes = [10, 100, 500];

  for (const size of sizes) {
    it(`calculates rollup for ${size} children under budget`, () => {
      const children = Array.from({ length: size }, (_, i) => ({
        progress_percentage: Math.floor(Math.random() * 100),
        estimated_duration_days: Math.floor(Math.random() * 10) + 1,
        status: i % 3 === 0 ? 'completed' : i % 3 === 1 ? 'in_progress' : 'not_started',
      }));

      const start = performance.now();
      // Simulate the rollup calculation (same logic as service)
      const totalDuration = children.reduce((sum, c) => sum + c.estimated_duration_days, 0);
      const weightedSum = children.reduce((sum, c) => sum + c.progress_percentage * c.estimated_duration_days, 0);
      const progress = totalDuration > 0 ? Math.round(weightedSum / totalDuration) : 0;
      const elapsed = performance.now() - start;

      expect(progress).toBeGreaterThanOrEqual(0);
      expect(progress).toBeLessThanOrEqual(100);
      expect(elapsed).toBeLessThan(10);
    });
  }
});
