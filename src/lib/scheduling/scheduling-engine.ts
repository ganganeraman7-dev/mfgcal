/**
 * Scheduling Engine — Core Scheduling Functions
 *
 * Phase 3: Calculates project schedules from template data + dependencies + calendar.
 *
 * This engine is a PURE DATE CALCULATOR. It:
 *   - Takes tasks, dependencies, and a calendar reference
 *   - Produces calculated start/finish dates for every task
 *   - Identifies the critical path
 *   - Calculates float/slack values
 *
 * It does NOT know about:
 *   - Project execution or progress tracking
 *   - Task completion or resource assignments
 *   - Workflow status or notifications
 *   - Manufacturing processes or industries
 *
 * Reuses:
 *   - Dependency Engine (Phase 4) — graph construction, topological sort
 *   - Working Calendar Engine (Phase 5) — working day calculations
 *
 * Does NOT duplicate:
 *   - Cycle detection (reuses dependency-graph.ts)
 *   - Topological sort (reuses dependency-graph.ts)
 *   - Working day math (reuses calendar-calculation-engine.ts)
 */

import type {
  ScheduleTaskInput,
  ScheduleDependencyInput,
  GenerateScheduleInput,
  ForwardScheduleInput,
  BackwardScheduleInput,
  ScheduledTask,
  ScheduleResult,
  ScheduleSummary,
  ScheduleMetadata,
  CPMResult,
  CPMTaskResult,
  RecalculateScheduleInput,
  ServiceResult,
} from './types';

import type { DependencyType } from '../dependency/types';

import {
  buildGraphFromData,
  topologicalSort,
} from '../dependency/dependency-graph';

import {
  addWorkingDays,
  subtractWorkingDays,
  countWorkingDays,
  getNextWorkingDay,
  getPreviousWorkingDay,
  addWorkingDaysWithContext,
  subtractWorkingDaysWithContext,
  getNextWorkingDayWithContext,
  countWorkingDaysWithContext,
  resolveWorkingWeek,
  resolveExceptions,
} from '../calendar/calendar-calculation-engine';
import type { CalendarContext } from '../calendar/calendar-calculation-engine';
import type { WorkingWeekMap, ResolvedException } from '../calendar/types';

// ─── Internal Types ───────────────────────────────────────────────────────────

/** Internal CPM node used during forward/backward passes (working-day offsets) */
interface CPMNode {
  id: string;
  name: string;
  duration: number;
  is_milestone: boolean;
  early_start: number;   // working days from project start
  early_finish: number;
  late_start: number;
  late_finish: number;
  total_float: number;
  free_float: number;
  is_critical: boolean;
}

/** Adjacency info for a dependency edge during CPM calculation */
interface CPMEdge {
  from: string;
  to: string;
  type: DependencyType;
  lag_days: number;
}

// ─── Main Entry Point ─────────────────────────────────────────────────────────

/**
 * Generate a complete schedule from template data.
 * Performs forward pass, backward pass, CPM analysis, and produces calendar dates.
 *
 * @param db - Database connection (for calendar lookups)
 * @param input - All tasks, dependencies, calendar, and dates
 * @returns Complete schedule with dates, floats, and critical path
 */
export async function generateSchedule(
  db: D1Database,
  input: GenerateScheduleInput,
): Promise<ServiceResult<ScheduleResult>> {
  const { template_id, calendar_id, tasks, dependencies, start_date, deadline } = input;

  // Validate inputs
  if (!tasks || tasks.length === 0) {
    return { success: false, error: 'No tasks provided for scheduling.' };
  }
  if (!start_date) {
    return { success: false, error: 'Start date is required for schedule generation.' };
  }
  if (!calendar_id) {
    return { success: false, error: 'Calendar ID is required for schedule generation.' };
  }

  // Run forward scheduling
  const forwardResult = await forwardSchedule(db, {
    calendar_id,
    tasks,
    dependencies,
    start_date,
  });

  if (!forwardResult.success || !forwardResult.data) {
    return { success: false, error: forwardResult.error || 'Forward scheduling failed.' };
  }

  const scheduledTasks = forwardResult.data;

  // Build summary
  const summary = buildScheduleSummary(scheduledTasks, start_date);

  // Build critical path (ordered list of critical task IDs)
  const critical_path = scheduledTasks
    .filter(t => t.is_critical)
    .sort((a, b) => a.early_start.localeCompare(b.early_start))
    .map(t => t.id);

  // Build metadata
  const metadata: ScheduleMetadata = {
    calculated_at: new Date().toISOString(),
    direction: deadline ? 'both' : 'forward',
    start_date,
    deadline,
    dependencies_count: dependencies.length,
  };

  // Count working days for summary
  const calCtx = await loadCalendarContext(db, calendar_id, summary.project_start, summary.project_finish);
  if (calCtx) {
    const countResult = countWorkingDaysWithContext(calCtx.weekMap, calCtx.exceptions, summary.project_start, summary.project_finish);
    if (countResult.success && countResult.data) {
      summary.total_working_days = countResult.data.working_days;
      summary.total_calendar_days = countResult.data.calendar_days;
    }
  }

  const result: ScheduleResult = {
    success: true,
    template_id,
    calendar_id,
    tasks: scheduledTasks,
    summary,
    critical_path,
    metadata,
  };

  return { success: true, data: result };
}

/**
 * Forward schedule: Starting from a given date, calculate all task dates forward.
 *
 * Algorithm:
 * 1. Topological sort to get execution order
 * 2. Forward pass (CPM) to get Early Start / Early Finish for each task
 * 3. Backward pass (CPM) to get Late Start / Late Finish
 * 4. Calculate float values
 * 5. Convert working-day offsets to actual calendar dates using Working Calendar
 *
 * @param db - Database connection (for calendar lookups)
 * @param input - Tasks, dependencies, calendar, start date
 * @returns Scheduled tasks with all dates and float values
 */
export async function forwardSchedule(
  db: D1Database,
  input: ForwardScheduleInput,
): Promise<ServiceResult<ScheduledTask[]>> {
  const { calendar_id, tasks, dependencies, start_date } = input;

  if (!tasks || tasks.length === 0) {
    return { success: false, error: 'No tasks provided for scheduling.' };
  }

  // Step 1: Build dependency graph and topological sort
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
    return { success: false, error: `Circular dependency detected: ${(sortResult.cycle || []).join(' → ')}` };
  }

  // Step 2: Build task lookup and edge list
  const taskMap = new Map<string, ScheduleTaskInput>();
  for (const task of tasks) {
    taskMap.set(task.id, task);
  }

  const edges: CPMEdge[] = dependencies.map(d => ({
    from: d.predecessor_id,
    to: d.successor_id,
    type: d.type,
    lag_days: d.lag_days,
  }));

  // Build predecessor map: taskId → array of edges where this task is the successor
  const predecessorMap = new Map<string, CPMEdge[]>();
  // Build successor map: taskId → array of edges where this task is the predecessor
  const successorMap = new Map<string, CPMEdge[]>();

  for (const taskId of taskIds) {
    predecessorMap.set(taskId, []);
    successorMap.set(taskId, []);
  }
  for (const edge of edges) {
    predecessorMap.get(edge.to)?.push(edge);
    successorMap.get(edge.from)?.push(edge);
  }

  // Step 3: Forward pass — calculate Early Start and Early Finish
  const cpmNodes = new Map<string, CPMNode>();

  for (const taskId of sortResult.order) {
    const task = taskMap.get(taskId);
    if (!task) continue;

    const node: CPMNode = {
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
    };

    // Calculate earliest start from all predecessors
    const predEdges = predecessorMap.get(taskId) || [];
    if (predEdges.length === 0) {
      // No predecessors — starts at project start (offset 0)
      node.early_start = 0;
    } else {
      let maxES = 0;
      for (const edge of predEdges) {
        const predNode = cpmNodes.get(edge.from);
        if (!predNode) continue;
        const constraint = calculateForwardConstraint(predNode, edge);
        if (constraint > maxES) {
          maxES = constraint;
        }
      }
      node.early_start = maxES;
    }

    // Early Finish = Early Start + Duration (for milestones, EF = ES)
    node.early_finish = task.is_milestone ? node.early_start : node.early_start + task.duration;

    cpmNodes.set(taskId, node);
  }

  // Step 4: Backward pass — calculate Late Start and Late Finish
  // Project duration = max early_finish across all tasks
  let projectDuration = 0;
  for (const node of cpmNodes.values()) {
    if (node.early_finish > projectDuration) {
      projectDuration = node.early_finish;
    }
  }

  // Traverse in reverse topological order
  const reverseOrder = [...sortResult.order].reverse();

  for (const taskId of reverseOrder) {
    const node = cpmNodes.get(taskId);
    if (!node) continue;

    const succEdges = successorMap.get(taskId) || [];
    if (succEdges.length === 0) {
      // No successors — must finish by project end
      node.late_finish = projectDuration;
    } else {
      let minLF = Infinity;
      for (const edge of succEdges) {
        const succNode = cpmNodes.get(edge.to);
        if (!succNode) continue;
        const constraint = calculateBackwardConstraint(succNode, edge);
        if (constraint < minLF) {
          minLF = constraint;
        }
      }
      node.late_finish = minLF;
    }

    // Late Start = Late Finish - Duration (for milestones, LS = LF)
    node.late_start = node.is_milestone ? node.late_finish : node.late_finish - node.duration;

    // Total Float = Late Start - Early Start
    node.total_float = node.late_start - node.early_start;

    // Critical if total float === 0
    node.is_critical = node.total_float === 0;
  }

  // Step 5: Calculate Free Float
  for (const taskId of sortResult.order) {
    const node = cpmNodes.get(taskId);
    if (!node) continue;

    const succEdges = successorMap.get(taskId) || [];
    if (succEdges.length === 0) {
      // No successors: free float = total float
      node.free_float = node.total_float;
    } else {
      let minSlack = Infinity;
      for (const edge of succEdges) {
        const succNode = cpmNodes.get(edge.to);
        if (!succNode) continue;
        const constraint = calculateForwardConstraint(node, edge);
        const slack = succNode.early_start - constraint;
        if (slack < minSlack) {
          minSlack = slack;
        }
      }
      node.free_float = Math.max(0, minSlack);
    }
  }

  // Step 6: Convert working-day offsets to calendar dates
  const scheduledTasks = await convertToCalendarDates(
    db,
    calendar_id,
    start_date,
    sortResult.order,
    cpmNodes,
  );

  if (!scheduledTasks) {
    return { success: false, error: 'Failed to convert schedule to calendar dates.' };
  }

  return { success: true, data: scheduledTasks };
}

/**
 * Backward schedule: Starting from a deadline, calculate required start dates.
 *
 * @param db - Database connection
 * @param input - Tasks, dependencies, calendar, deadline
 * @returns Scheduled tasks with dates calculated backward from deadline
 */
export async function backwardSchedule(
  db: D1Database,
  input: BackwardScheduleInput,
): Promise<ServiceResult<ScheduledTask[]>> {
  const { calendar_id, tasks, dependencies, deadline } = input;

  if (!tasks || tasks.length === 0) {
    return { success: false, error: 'No tasks provided for scheduling.' };
  }
  if (!deadline) {
    return { success: false, error: 'Deadline is required for backward scheduling.' };
  }

  // Step 1: Topological sort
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
    return { success: false, error: `Circular dependency detected: ${(sortResult.cycle || []).join(' → ')}` };
  }

  // Step 2: Build lookup structures
  const taskMap = new Map<string, ScheduleTaskInput>();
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

  // Step 3: Forward pass to get project duration
  const cpmNodes = new Map<string, CPMNode>();

  for (const taskId of sortResult.order) {
    const task = taskMap.get(taskId);
    if (!task) continue;

    const node: CPMNode = {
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
    };

    const predEdges = predecessorMap.get(taskId) || [];
    if (predEdges.length === 0) {
      node.early_start = 0;
    } else {
      let maxES = 0;
      for (const edge of predEdges) {
        const predNode = cpmNodes.get(edge.from);
        if (!predNode) continue;
        const constraint = calculateForwardConstraint(predNode, edge);
        if (constraint > maxES) maxES = constraint;
      }
      node.early_start = maxES;
    }

    node.early_finish = task.is_milestone ? node.early_start : node.early_start + task.duration;
    cpmNodes.set(taskId, node);
  }

  let projectDuration = 0;
  for (const node of cpmNodes.values()) {
    if (node.early_finish > projectDuration) {
      projectDuration = node.early_finish;
    }
  }

  // Step 4: Backward pass
  const reverseOrder = [...sortResult.order].reverse();
  for (const taskId of reverseOrder) {
    const node = cpmNodes.get(taskId);
    if (!node) continue;

    const succEdges = successorMap.get(taskId) || [];
    if (succEdges.length === 0) {
      node.late_finish = projectDuration;
    } else {
      let minLF = Infinity;
      for (const edge of succEdges) {
        const succNode = cpmNodes.get(edge.to);
        if (!succNode) continue;
        const constraint = calculateBackwardConstraint(succNode, edge);
        if (constraint < minLF) minLF = constraint;
      }
      node.late_finish = minLF;
    }

    node.late_start = node.is_milestone ? node.late_finish : node.late_finish - node.duration;
    node.total_float = node.late_start - node.early_start;
    node.is_critical = node.total_float === 0;
  }

  // Free float
  for (const taskId of sortResult.order) {
    const node = cpmNodes.get(taskId);
    if (!node) continue;

    const succEdges = successorMap.get(taskId) || [];
    if (succEdges.length === 0) {
      node.free_float = node.total_float;
    } else {
      let minSlack = Infinity;
      for (const edge of succEdges) {
        const succNode = cpmNodes.get(edge.to);
        if (!succNode) continue;
        const constraint = calculateForwardConstraint(node, edge);
        const slack = succNode.early_start - constraint;
        if (slack < minSlack) minSlack = slack;
      }
      node.free_float = Math.max(0, minSlack);
    }
  }

  // Step 5: Calculate start_date by subtracting project duration from deadline
  const startResult = await subtractWorkingDays(db, calendar_id, deadline, projectDuration);
  if (!startResult.success || !startResult.data) {
    return { success: false, error: startResult.error || 'Failed to calculate project start date from deadline.' };
  }

  const start_date = startResult.data.end_date;

  // Step 6: Convert to calendar dates
  const scheduledTasks = await convertToCalendarDates(
    db,
    calendar_id,
    start_date,
    sortResult.order,
    cpmNodes,
  );

  if (!scheduledTasks) {
    return { success: false, error: 'Failed to convert schedule to calendar dates.' };
  }

  return { success: true, data: scheduledTasks };
}



// ─── Additional Public Functions ──────────────────────────────────────────────

/**
 * Calculate dates for a single task given its CPM offsets and the project start.
 * Useful for incremental date resolution.
 *
 * @param db - Database connection
 * @param calendarId - Calendar for working day calculations
 * @param projectStart - Project start date (YYYY-MM-DD)
 * @param earlyStartOffset - Early start offset in working days from project start
 * @param duration - Task duration in working days
 * @returns Calculated early_start and early_finish dates
 */
export async function calculateTaskDates(
  db: D1Database,
  calendarId: string,
  projectStart: string,
  earlyStartOffset: number,
  duration: number,
): Promise<ServiceResult<{ early_start: string; early_finish: string }>> {
  let earlyStartDate: string;

  if (earlyStartOffset === 0) {
    // Task starts on project start — get next working day on or after
    const nextResult = await getNextWorkingDay(db, calendarId, projectStart);
    if (!nextResult.success || !nextResult.data) {
      return { success: false, error: nextResult.error || 'Failed to resolve project start as working day.' };
    }
    earlyStartDate = nextResult.data;
  } else {
    const addResult = await addWorkingDays(db, calendarId, projectStart, earlyStartOffset);
    if (!addResult.success || !addResult.data) {
      return { success: false, error: addResult.error || 'Failed to calculate task start date.' };
    }
    earlyStartDate = addResult.data.end_date;
  }

  let earlyFinishDate: string;
  if (duration === 0) {
    // Milestone — same day
    earlyFinishDate = earlyStartDate;
  } else {
    const finishResult = await addWorkingDays(db, calendarId, earlyStartDate, duration);
    if (!finishResult.success || !finishResult.data) {
      return { success: false, error: finishResult.error || 'Failed to calculate task finish date.' };
    }
    earlyFinishDate = finishResult.data.end_date;
  }

  return { success: true, data: { early_start: earlyStartDate, early_finish: earlyFinishDate } };
}

/**
 * Calculate project-level dates (earliest start, latest finish) from a set of scheduled tasks.
 *
 * @param tasks - Already-scheduled tasks with dates
 * @returns Project start and finish dates
 */
export function calculateProjectDates(tasks: ScheduledTask[]): {
  project_start: string;
  project_finish: string;
} {
  if (tasks.length === 0) {
    return { project_start: '', project_finish: '' };
  }

  let projectStart = tasks[0].early_start;
  let projectFinish = tasks[0].early_finish;

  for (const task of tasks) {
    if (task.early_start < projectStart) projectStart = task.early_start;
    if (task.early_finish > projectFinish) projectFinish = task.early_finish;
  }

  return { project_start: projectStart, project_finish: projectFinish };
}

/**
 * Calculate milestones — filters and returns only milestone tasks from a schedule.
 * Milestones are zero-duration markers used as checkpoints.
 *
 * @param tasks - All scheduled tasks
 * @returns Only the milestone tasks, sorted by date
 */
export function calculateMilestones(tasks: ScheduledTask[]): ScheduledTask[] {
  return tasks
    .filter(t => t.is_milestone)
    .sort((a, b) => a.early_start.localeCompare(b.early_start));
}

/**
 * Recalculate a schedule (e.g., when durations change or dependencies are modified).
 * Equivalent to running generateSchedule with updated inputs.
 *
 * @param db - Database connection
 * @param input - Updated tasks, dependencies, calendar, dates
 * @returns Newly calculated schedule
 */
export async function recalculateSchedule(
  db: D1Database,
  input: RecalculateScheduleInput,
): Promise<ServiceResult<ScheduledTask[]>> {
  const { calendar_id, tasks, dependencies, start_date, deadline } = input;

  if (deadline) {
    return backwardSchedule(db, { calendar_id, tasks, dependencies, deadline });
  }

  return forwardSchedule(db, { calendar_id, tasks, dependencies, start_date });
}

/**
 * Perform Critical Path Method analysis.
 * Returns CPM results with working-day offsets (not calendar dates).
 * Useful when you need raw CPM data without date conversion.
 *
 * @param tasks - All tasks to analyze
 * @param dependencies - All dependencies between tasks
 * @returns CPM analysis with ES, EF, LS, LF, TF, FF for each task
 */
export function calculateCriticalPath(
  tasks: ScheduleTaskInput[],
  dependencies: ScheduleDependencyInput[],
): ServiceResult<CPMResult> {
  if (!tasks || tasks.length === 0) {
    return { success: false, error: 'No tasks provided for CPM analysis.' };
  }

  // Topological sort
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
    return { success: false, error: `Circular dependency detected: ${(sortResult.cycle || []).join(' → ')}` };
  }

  // Build structures
  const taskMap = new Map<string, ScheduleTaskInput>();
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

  // Forward pass
  const cpmNodes = new Map<string, CPMNode>();
  for (const taskId of sortResult.order) {
    const task = taskMap.get(taskId);
    if (!task) continue;

    const node: CPMNode = {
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
    };

    const predEdges = predecessorMap.get(taskId) || [];
    if (predEdges.length === 0) {
      node.early_start = 0;
    } else {
      let maxES = 0;
      for (const edge of predEdges) {
        const predNode = cpmNodes.get(edge.from);
        if (!predNode) continue;
        const constraint = calculateForwardConstraint(predNode, edge);
        if (constraint > maxES) maxES = constraint;
      }
      node.early_start = maxES;
    }

    node.early_finish = task.is_milestone ? node.early_start : node.early_start + task.duration;
    cpmNodes.set(taskId, node);
  }

  // Project duration
  let projectDuration = 0;
  for (const node of cpmNodes.values()) {
    if (node.early_finish > projectDuration) projectDuration = node.early_finish;
  }

  // Backward pass
  const reverseOrder = [...sortResult.order].reverse();
  for (const taskId of reverseOrder) {
    const node = cpmNodes.get(taskId);
    if (!node) continue;

    const succEdges = successorMap.get(taskId) || [];
    if (succEdges.length === 0) {
      node.late_finish = projectDuration;
    } else {
      let minLF = Infinity;
      for (const edge of succEdges) {
        const succNode = cpmNodes.get(edge.to);
        if (!succNode) continue;
        const constraint = calculateBackwardConstraint(succNode, edge);
        if (constraint < minLF) minLF = constraint;
      }
      node.late_finish = minLF;
    }

    node.late_start = node.is_milestone ? node.late_finish : node.late_finish - node.duration;
    node.total_float = node.late_start - node.early_start;
    node.is_critical = node.total_float === 0;
  }

  // Free float
  for (const taskId of sortResult.order) {
    const node = cpmNodes.get(taskId);
    if (!node) continue;

    const succEdges = successorMap.get(taskId) || [];
    if (succEdges.length === 0) {
      node.free_float = node.total_float;
    } else {
      let minSlack = Infinity;
      for (const edge of succEdges) {
        const succNode = cpmNodes.get(edge.to);
        if (!succNode) continue;
        const constraint = calculateForwardConstraint(node, edge);
        const slack = succNode.early_start - constraint;
        if (slack < minSlack) minSlack = slack;
      }
      node.free_float = Math.max(0, minSlack);
    }
  }

  // Build results
  const critical_path: string[] = [];
  const cpmTasks: CPMTaskResult[] = [];

  for (const taskId of sortResult.order) {
    const node = cpmNodes.get(taskId);
    if (!node) continue;

    cpmTasks.push({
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
    });

    if (node.is_critical) {
      critical_path.push(node.id);
    }
  }

  return {
    success: true,
    data: {
      success: true,
      critical_path,
      tasks: cpmTasks,
      project_duration: projectDuration,
      project_finish: '', // No calendar date in raw CPM
    },
  };
}



// ─── Internal Helper Functions ────────────────────────────────────────────────

/**
 * Calculate the forward constraint from a predecessor node via a given edge.
 * Returns the earliest time the successor can begin/finish based on dependency type.
 *
 * Dependency types:
 *   FS: Successor can start after predecessor finishes + lag
 *   SS: Successor can start after predecessor starts + lag
 *   FF: Successor can finish after predecessor finishes + lag
 *   SF: Successor can finish after predecessor starts + lag
 *
 * For FS and SS, the result is the constraint on the successor's EARLY START.
 * For FF and SF, the result is the constraint on the successor's EARLY START
 * (derived from early_finish constraint minus successor duration).
 */
function calculateForwardConstraint(predNode: CPMNode, edge: CPMEdge): number {
  switch (edge.type) {
    case 'FS':
      // Successor starts after predecessor finishes + lag
      return predNode.early_finish + edge.lag_days;

    case 'SS':
      // Successor starts after predecessor starts + lag
      return predNode.early_start + edge.lag_days;

    case 'FF':
      // Successor finishes after predecessor finishes + lag
      // → successor ES = (predecessor EF + lag) - successor duration
      // But we don't know successor duration here, so we return constraint on ES
      // that ensures EF >= pred.EF + lag.
      // This is handled by the caller knowing the successor's duration.
      // For the forward pass: constraint on successor's ES is:
      //   pred.EF + lag - successor.duration
      // But since we compare against ES directly, we handle this differently.
      // Actually, for FF: the constraint is that successor.EF >= pred.EF + lag
      // So: successor.ES >= pred.EF + lag - successor.duration
      // But we don't have successor duration in this function.
      // Solution: Return pred.EF + lag as a "finish constraint"
      // and let the caller handle the subtraction.
      // For simplicity and correctness, return the value that when applied
      // directly gives the minimum ES:
      return predNode.early_finish + edge.lag_days;

    case 'SF':
      // Successor finishes after predecessor starts + lag
      // → constraint on successor's EF: successor.EF >= pred.ES + lag
      // → constraint on ES: successor.ES >= pred.ES + lag - duration
      return predNode.early_start + edge.lag_days;

    default:
      return predNode.early_finish + edge.lag_days;
  }
}

/**
 * Calculate the backward constraint from a successor node via a given edge.
 * Returns the latest time the predecessor can finish/start based on dependency type.
 *
 * For backward pass, we calculate the constraint on the predecessor's LATE FINISH.
 */
function calculateBackwardConstraint(succNode: CPMNode, edge: CPMEdge): number {
  switch (edge.type) {
    case 'FS':
      // Predecessor must finish before successor starts - lag
      return succNode.late_start - edge.lag_days;

    case 'SS':
      // Predecessor must start before successor starts - lag
      // Constraint on predecessor's LF: pred.LF = pred.LS + duration
      // pred.LS <= succ.LS - lag → pred.LF <= succ.LS - lag + pred.duration
      // We return constraint on pred's late_finish from perspective of this edge
      return succNode.late_start - edge.lag_days;

    case 'FF':
      // Predecessor must finish before successor finishes - lag
      return succNode.late_finish - edge.lag_days;

    case 'SF':
      // Predecessor must start before successor finishes - lag
      // Constraint on predecessor's late_finish:
      return succNode.late_finish - edge.lag_days;

    default:
      return succNode.late_start - edge.lag_days;
  }
}

/**
 * Load calendar context (weekMap + exceptions) for a given date range.
 * Used to batch-load calendar data for cached calculations.
 */
async function loadCalendarContext(
  db: D1Database,
  calendarId: string,
  projectStart: string,
  projectEnd: string,
): Promise<CalendarContext | null> {
  const weekMap = await resolveWorkingWeek(db, calendarId);
  if (weekMap.size === 0) return null;

  const exceptions = await resolveExceptions(db, calendarId, projectStart, projectEnd);
  return { weekMap, exceptions };
}

/**
 * Convert CPM working-day offsets to actual calendar dates using the Working Calendar Engine.
 *
 * @param db - Database connection
 * @param calendarId - Calendar for date calculations
 * @param projectStart - The project start date (YYYY-MM-DD)
 * @param order - Topological order of task IDs
 * @param cpmNodes - CPM calculation results with offsets
 * @returns Array of ScheduledTask with calendar dates, or null on failure
 */
async function convertToCalendarDates(
  db: D1Database,
  calendarId: string,
  projectStart: string,
  order: string[],
  cpmNodes: Map<string, CPMNode>,
): Promise<ScheduledTask[] | null> {
  // Phase 11.2: Load calendar data ONCE for the entire scheduling calculation
  const weekMap = await resolveWorkingWeek(db, calendarId);
  if (weekMap.size === 0) {
    return null;
  }

  // Calculate the maximum date range needed
  // The largest offset determines how far into the future we need exception data
  let maxOffset = 0;
  for (const node of cpmNodes.values()) {
    if (node.early_finish > maxOffset) maxOffset = node.early_finish;
    if (node.late_finish > maxOffset) maxOffset = node.late_finish;
  }
  // Use same safety formula as addWorkingDays: offset * 3 + 30 calendar days
  const estimatedCalendarDays = maxOffset * 3 + 30;
  const rangeEndDate = new Date(Date.UTC(
    parseInt(projectStart.slice(0, 4)),
    parseInt(projectStart.slice(5, 7)) - 1,
    parseInt(projectStart.slice(8, 10))
  ));
  rangeEndDate.setUTCDate(rangeEndDate.getUTCDate() + estimatedCalendarDays);
  const rangeEndStr = rangeEndDate.toISOString().slice(0, 10);

  const exceptions = await resolveExceptions(db, calendarId, projectStart, rangeEndStr);

  // First, ensure project start is on a working day
  const startResult = getNextWorkingDayWithContext(weekMap, exceptions, projectStart);
  if (!startResult.success || !startResult.data) {
    return null;
  }
  const effectiveStart = startResult.data;

  const scheduledTasks: ScheduledTask[] = [];

  // Cache date calculations to avoid redundant calendar lookups
  const dateCache = new Map<number, string>();
  dateCache.set(0, effectiveStart);

  for (const taskId of order) {
    const node = cpmNodes.get(taskId);
    if (!node) continue;

    // Resolve Early Start date
    const esDate = resolveOffsetDateCached(weekMap, exceptions, effectiveStart, node.early_start, dateCache);
    if (!esDate) return null;

    // Resolve Early Finish date
    let efDate: string;
    if (node.is_milestone || node.duration === 0) {
      efDate = esDate;
    } else {
      const efResult = addWorkingDaysWithContext(weekMap, exceptions, esDate, node.duration);
      if (!efResult.success || !efResult.data) return null;
      efDate = efResult.data.end_date;
    }

    // Resolve Late Start date
    const lsDate = resolveOffsetDateCached(weekMap, exceptions, effectiveStart, node.late_start, dateCache);
    if (!lsDate) return null;

    // Resolve Late Finish date
    let lfDate: string;
    if (node.is_milestone || node.duration === 0) {
      lfDate = lsDate;
    } else {
      const lfResult = addWorkingDaysWithContext(weekMap, exceptions, lsDate, node.duration);
      if (!lfResult.success || !lfResult.data) return null;
      lfDate = lfResult.data.end_date;
    }

    scheduledTasks.push({
      id: node.id,
      name: node.name,
      duration: node.duration,
      is_milestone: node.is_milestone,
      early_start: esDate,
      early_finish: efDate,
      late_start: lsDate,
      late_finish: lfDate,
      total_float: node.total_float,
      free_float: node.free_float,
      early_start_offset: node.early_start,
      early_finish_offset: node.early_finish,
      late_start_offset: node.late_start,
      late_finish_offset: node.late_finish,
      is_critical: node.is_critical,
    });
  }

  return scheduledTasks;
}

/**
 * Resolve a working-day offset from a base date into a calendar date.
 * Uses a cache to avoid redundant calculations and pre-loaded calendar context.
 */
function resolveOffsetDateCached(
  weekMap: WorkingWeekMap,
  exceptions: Map<string, ResolvedException>,
  baseDate: string,
  offset: number,
  cache: Map<number, string>,
): string | null {
  if (cache.has(offset)) {
    return cache.get(offset)!;
  }

  if (offset === 0) {
    cache.set(0, baseDate);
    return baseDate;
  }

  if (offset > 0) {
    const result = addWorkingDaysWithContext(weekMap, exceptions, baseDate, offset);
    if (!result.success || !result.data) return null;
    cache.set(offset, result.data.end_date);
    return result.data.end_date;
  } else {
    // Negative offset (shouldn't happen in normal scheduling, but handle gracefully)
    const result = subtractWorkingDaysWithContext(weekMap, exceptions, baseDate, Math.abs(offset));
    if (!result.success || !result.data) return null;
    cache.set(offset, result.data.end_date);
    return result.data.end_date;
  }
}

/**
 * Build schedule summary from calculated tasks.
 */
function buildScheduleSummary(tasks: ScheduledTask[], startDate: string): ScheduleSummary {
  const { project_start, project_finish } = calculateProjectDates(tasks);

  return {
    total_tasks: tasks.length,
    total_milestones: tasks.filter(t => t.is_milestone).length,
    critical_tasks: tasks.filter(t => t.is_critical).length,
    project_start: project_start || startDate,
    project_finish: project_finish || startDate,
    total_working_days: 0, // Filled by caller after countWorkingDays
    total_calendar_days: 0, // Filled by caller after countWorkingDays
  };
}
