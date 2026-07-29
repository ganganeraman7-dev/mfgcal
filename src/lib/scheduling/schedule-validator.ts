/**
 * Schedule Validator — Schedule Validation Logic
 *
 * Phase 3: Validates schedule configuration before generation.
 * Detects structural problems that would prevent a valid schedule.
 *
 * Validation checks:
 *   - No tasks provided
 *   - Disconnected graphs (isolated tasks with no path to start/end)
 *   - Circular dependencies (already prevented by Dependency Engine, but verified)
 *   - Missing predecessors/successors (dependency references non-existent task)
 *   - Negative durations
 *   - Self-dependencies
 *   - Duplicate dependencies
 *   - Calendar availability
 *   - Impossible schedules (negative lag exceeds predecessor duration)
 *   - Invalid dates
 *
 * Returns structured validation results with errors (blocking) and warnings (advisory).
 *
 * Does NOT:
 *   - Calculate dates (that's the scheduling engine)
 *   - Modify any data
 *   - Access audit logs
 */

import type {
  ScheduleTaskInput,
  ScheduleDependencyInput,
  ScheduleValidationResult,
  ScheduleValidationError,
  ScheduleValidationWarning,
  ValidationSummary,
} from './types';

import { buildGraphFromData, topologicalSort, validateGraphData } from '../dependency/dependency-graph';
import { isWorkingDay } from '../calendar/calendar-calculation-engine';

// ─── Main Validation Function ─────────────────────────────────────────────────

/**
 * Validate a schedule configuration before generation.
 * Detects errors (blocking) and warnings (advisory).
 *
 * @param db - Database connection (for calendar checks)
 * @param calendarId - Calendar to validate against
 * @param tasks - Tasks to validate
 * @param dependencies - Dependencies to validate
 * @param startDate - Optional start date to validate
 * @param deadline - Optional deadline to validate
 * @returns Structured validation result
 */
export async function validateSchedule(
  db: D1Database,
  calendarId: string,
  tasks: ScheduleTaskInput[],
  dependencies: ScheduleDependencyInput[],
  startDate?: string,
  deadline?: string,
): Promise<ScheduleValidationResult> {
  const errors: ScheduleValidationError[] = [];
  const warnings: ScheduleValidationWarning[] = [];

  // ─── Check: No tasks ─────────────────────────────────────────────
  if (!tasks || tasks.length === 0) {
    errors.push({
      type: 'no_tasks',
      message: 'No tasks provided. At least one task is required for scheduling.',
    });
    return buildResult(errors, warnings, 0, 0);
  }

  // ─── Check: Task-level validation ────────────────────────────────
  const taskIds = new Set<string>();
  for (const task of tasks) {
    taskIds.add(task.id);

    // Negative duration
    if (task.duration < 0) {
      errors.push({
        type: 'negative_duration',
        message: `Task "${task.name}" has a negative duration (${task.duration} days).`,
        task_ids: [task.id],
      });
    }

    // Zero duration but not marked as milestone (warning)
    if (task.duration === 0 && !task.is_milestone) {
      warnings.push({
        type: 'zero_duration_non_milestone',
        message: `Task "${task.name}" has zero duration but is not marked as a milestone.`,
        task_ids: [task.id],
      });
    }

    // Excessive duration (warning)
    if (task.duration > 180) {
      warnings.push({
        type: 'excessive_duration',
        message: `Task "${task.name}" has a very long duration (${task.duration} days). Consider breaking into smaller tasks.`,
        task_ids: [task.id],
      });
    }
  }

  // ─── Check: Dependency-level validation ──────────────────────────
  const depPairs = new Set<string>();

  for (const dep of dependencies) {
    // Self-dependency
    if (dep.predecessor_id === dep.successor_id) {
      errors.push({
        type: 'self_dependency',
        message: `Dependency references the same task as both predecessor and successor: ${dep.predecessor_id}`,
        task_ids: [dep.predecessor_id],
        dependency_ids: [dep.id],
      });
      continue;
    }

    // Missing predecessor
    if (!taskIds.has(dep.predecessor_id)) {
      errors.push({
        type: 'missing_predecessor',
        message: `Dependency references non-existent predecessor task: ${dep.predecessor_id}`,
        task_ids: [dep.predecessor_id],
        dependency_ids: [dep.id],
      });
    }

    // Missing successor
    if (!taskIds.has(dep.successor_id)) {
      errors.push({
        type: 'missing_successor',
        message: `Dependency references non-existent successor task: ${dep.successor_id}`,
        task_ids: [dep.successor_id],
        dependency_ids: [dep.id],
      });
    }

    // Duplicate dependency
    const pairKey = `${dep.predecessor_id}→${dep.successor_id}`;
    if (depPairs.has(pairKey)) {
      errors.push({
        type: 'duplicate_dependency',
        message: `Duplicate dependency: ${dep.predecessor_id} → ${dep.successor_id}`,
        task_ids: [dep.predecessor_id, dep.successor_id],
        dependency_ids: [dep.id],
      });
    }
    depPairs.add(pairKey);

    // Large lag (warning)
    if (Math.abs(dep.lag_days) > 60) {
      warnings.push({
        type: 'large_lag',
        message: `Dependency has a large lag value (${dep.lag_days} days): ${dep.predecessor_id} → ${dep.successor_id}`,
        task_ids: [dep.predecessor_id, dep.successor_id],
      });
    }

    // Negative lag exceeds predecessor duration (warning for impossible schedule risk)
    if (dep.lag_days < 0 && dep.type === 'FS') {
      const predTask = tasks.find(t => t.id === dep.predecessor_id);
      if (predTask && Math.abs(dep.lag_days) > predTask.duration) {
        warnings.push({
          type: 'negative_lag_exceeds_duration',
          message: `Lead time (${Math.abs(dep.lag_days)} days) exceeds predecessor duration (${predTask.duration} days) on FS dependency: ${dep.predecessor_id} → ${dep.successor_id}. This may produce an impossible schedule.`,
          task_ids: [dep.predecessor_id, dep.successor_id],
        });
      }
    }
  }

  // ─── Check: Circular dependencies ───────────────────────────────
  const depRecords = dependencies
    .filter(d => taskIds.has(d.predecessor_id) && taskIds.has(d.successor_id))
    .map(d => ({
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

  const graph = buildGraphFromData([...taskIds], depRecords);
  const sortResult = topologicalSort(graph);

  if (!sortResult.success) {
    errors.push({
      type: 'circular_dependency',
      message: `Circular dependency detected: ${(sortResult.cycle || []).join(' → ')}`,
      task_ids: sortResult.cycle,
    });
  }

  // ─── Check: Disconnected graph ──────────────────────────────────
  if (sortResult.success && dependencies.length > 0) {
    const disconnected = findDisconnectedTasks(tasks, dependencies);
    if (disconnected.length > 0) {
      warnings.push({
        type: 'isolated_task',
        message: `${disconnected.length} task(s) have no dependencies (isolated): ${disconnected.map(t => t.name).join(', ')}`,
        task_ids: disconnected.map(t => t.id),
      });
    }
  }

  // ─── Check: No dependencies at all (warning) ────────────────────
  if (dependencies.length === 0 && tasks.length > 1) {
    warnings.push({
      type: 'no_dependencies',
      message: 'No dependencies defined. All tasks will be scheduled to start on the same day.',
    });
  }

  // ─── Check: Calendar availability ───────────────────────────────
  if (calendarId) {
    const testDate = startDate || '2026-01-05'; // Use start date or a known Monday
    const calResult = await isWorkingDay(db, calendarId, testDate);
    if (!calResult.success) {
      errors.push({
        type: 'calendar_not_found',
        message: `Calendar not found or misconfigured: ${calResult.error}`,
      });
    }
  }

  // ─── Check: Date validity ───────────────────────────────────────
  if (startDate && !isValidDate(startDate)) {
    errors.push({
      type: 'invalid_date',
      message: `Invalid start date format: ${startDate}. Expected YYYY-MM-DD.`,
    });
  }

  if (deadline && !isValidDate(deadline)) {
    errors.push({
      type: 'invalid_date',
      message: `Invalid deadline format: ${deadline}. Expected YYYY-MM-DD.`,
    });
  }

  // Check impossible schedule: deadline before start date
  if (startDate && deadline && startDate > deadline) {
    errors.push({
      type: 'impossible_schedule',
      message: `Start date (${startDate}) is after deadline (${deadline}). Schedule is impossible.`,
    });
  }

  return buildResult(errors, warnings, tasks.length, dependencies.length);
}

// ─── Internal Helpers ─────────────────────────────────────────────────────────

/**
 * Find tasks that have zero incoming AND zero outgoing dependencies.
 * These are "isolated" tasks that won't be affected by the dependency graph.
 */
function findDisconnectedTasks(
  tasks: ScheduleTaskInput[],
  dependencies: ScheduleDependencyInput[],
): ScheduleTaskInput[] {
  const connected = new Set<string>();

  for (const dep of dependencies) {
    connected.add(dep.predecessor_id);
    connected.add(dep.successor_id);
  }

  return tasks.filter(t => !connected.has(t.id));
}

/**
 * Validate date format (YYYY-MM-DD) and calendar validity.
 */
function isValidDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [year, month, day] = dateStr.split('-').map(Number);
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

/**
 * Build the final validation result.
 */
function buildResult(
  errors: ScheduleValidationError[],
  warnings: ScheduleValidationWarning[],
  tasksValidated: number,
  dependenciesValidated: number,
): ScheduleValidationResult {
  const summary: ValidationSummary = {
    total_errors: errors.length,
    total_warnings: warnings.length,
    tasks_validated: tasksValidated,
    dependencies_validated: dependenciesValidated,
  };

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    summary,
  };
}
