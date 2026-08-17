globalThis.process ??= {};
globalThis.process.env ??= {};
import { d as resolveWorkingWeek, f as subtractWorkingDays, i as countWorkingDaysWithContext, n as addWorkingDaysWithContext, o as getNextWorkingDayWithContext, p as subtractWorkingDaysWithContext, u as resolveExceptions } from "./calendar-calculation-engine_DEC-Ftlw.mjs";
import { i as topologicalSort, t as buildGraphFromData } from "./dependency-graph_CprdKplO.mjs";
//#region src/lib/scheduling/scheduling-engine.ts
/**
* Generate a complete schedule from template data.
* Performs forward pass, backward pass, CPM analysis, and produces calendar dates.
*
* @param db - Database connection (for calendar lookups)
* @param input - All tasks, dependencies, calendar, and dates
* @returns Complete schedule with dates, floats, and critical path
*/
async function generateSchedule(db, input) {
	const { template_id, calendar_id, tasks, dependencies, start_date, deadline } = input;
	if (!tasks || tasks.length === 0) return {
		success: false,
		error: "No tasks provided for scheduling."
	};
	if (!start_date) return {
		success: false,
		error: "Start date is required for schedule generation."
	};
	if (!calendar_id) return {
		success: false,
		error: "Calendar ID is required for schedule generation."
	};
	const forwardResult = await forwardSchedule(db, {
		calendar_id,
		tasks,
		dependencies,
		start_date
	});
	if (!forwardResult.success || !forwardResult.data) return {
		success: false,
		error: forwardResult.error || "Forward scheduling failed."
	};
	const scheduledTasks = forwardResult.data;
	const summary = buildScheduleSummary(scheduledTasks, start_date);
	const critical_path = scheduledTasks.filter((t) => t.is_critical).sort((a, b) => a.early_start.localeCompare(b.early_start)).map((t) => t.id);
	const metadata = {
		calculated_at: (/* @__PURE__ */ new Date()).toISOString(),
		direction: deadline ? "both" : "forward",
		start_date,
		deadline,
		dependencies_count: dependencies.length
	};
	const calCtx = await loadCalendarContext(db, calendar_id, summary.project_start, summary.project_finish);
	if (calCtx) {
		const countResult = countWorkingDaysWithContext(calCtx.weekMap, calCtx.exceptions, summary.project_start, summary.project_finish);
		if (countResult.success && countResult.data) {
			summary.total_working_days = countResult.data.working_days;
			summary.total_calendar_days = countResult.data.calendar_days;
		}
	}
	return {
		success: true,
		data: {
			success: true,
			template_id,
			calendar_id,
			tasks: scheduledTasks,
			summary,
			critical_path,
			metadata
		}
	};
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
async function forwardSchedule(db, input) {
	const { calendar_id, tasks, dependencies, start_date } = input;
	if (!tasks || tasks.length === 0) return {
		success: false,
		error: "No tasks provided for scheduling."
	};
	const taskIds = tasks.map((t) => t.id);
	const sortResult = topologicalSort(buildGraphFromData(taskIds, dependencies.map((d) => ({
		id: d.id,
		company_id: "",
		project_template_id: "",
		predecessor_task_id: d.predecessor_id,
		successor_task_id: d.successor_id,
		dependency_type: d.type,
		lag_days: d.lag_days,
		is_active: 1,
		created_by: "",
		updated_by: "",
		created_at: "",
		updated_at: ""
	}))));
	if (!sortResult.success) return {
		success: false,
		error: `Circular dependency detected: ${(sortResult.cycle || []).join(" → ")}`
	};
	const taskMap = /* @__PURE__ */ new Map();
	for (const task of tasks) taskMap.set(task.id, task);
	const edges = dependencies.map((d) => ({
		from: d.predecessor_id,
		to: d.successor_id,
		type: d.type,
		lag_days: d.lag_days
	}));
	const predecessorMap = /* @__PURE__ */ new Map();
	const successorMap = /* @__PURE__ */ new Map();
	for (const taskId of taskIds) {
		predecessorMap.set(taskId, []);
		successorMap.set(taskId, []);
	}
	for (const edge of edges) {
		predecessorMap.get(edge.to)?.push(edge);
		successorMap.get(edge.from)?.push(edge);
	}
	const cpmNodes = /* @__PURE__ */ new Map();
	for (const taskId of sortResult.order) {
		const task = taskMap.get(taskId);
		if (!task) continue;
		const node = {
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
			is_critical: false
		};
		const predEdges = predecessorMap.get(taskId) || [];
		if (predEdges.length === 0) node.early_start = 0;
		else {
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
	for (const node of cpmNodes.values()) if (node.early_finish > projectDuration) projectDuration = node.early_finish;
	const reverseOrder = [...sortResult.order].reverse();
	for (const taskId of reverseOrder) {
		const node = cpmNodes.get(taskId);
		if (!node) continue;
		const succEdges = successorMap.get(taskId) || [];
		if (succEdges.length === 0) node.late_finish = projectDuration;
		else {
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
	for (const taskId of sortResult.order) {
		const node = cpmNodes.get(taskId);
		if (!node) continue;
		const succEdges = successorMap.get(taskId) || [];
		if (succEdges.length === 0) node.free_float = node.total_float;
		else {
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
	const scheduledTasks = await convertToCalendarDates(db, calendar_id, start_date, sortResult.order, cpmNodes);
	if (!scheduledTasks) return {
		success: false,
		error: "Failed to convert schedule to calendar dates."
	};
	return {
		success: true,
		data: scheduledTasks
	};
}
/**
* Backward schedule: Starting from a deadline, calculate required start dates.
*
* @param db - Database connection
* @param input - Tasks, dependencies, calendar, deadline
* @returns Scheduled tasks with dates calculated backward from deadline
*/
async function backwardSchedule(db, input) {
	const { calendar_id, tasks, dependencies, deadline } = input;
	if (!tasks || tasks.length === 0) return {
		success: false,
		error: "No tasks provided for scheduling."
	};
	if (!deadline) return {
		success: false,
		error: "Deadline is required for backward scheduling."
	};
	const taskIds = tasks.map((t) => t.id);
	const sortResult = topologicalSort(buildGraphFromData(taskIds, dependencies.map((d) => ({
		id: d.id,
		company_id: "",
		project_template_id: "",
		predecessor_task_id: d.predecessor_id,
		successor_task_id: d.successor_id,
		dependency_type: d.type,
		lag_days: d.lag_days,
		is_active: 1,
		created_by: "",
		updated_by: "",
		created_at: "",
		updated_at: ""
	}))));
	if (!sortResult.success) return {
		success: false,
		error: `Circular dependency detected: ${(sortResult.cycle || []).join(" → ")}`
	};
	const taskMap = /* @__PURE__ */ new Map();
	for (const task of tasks) taskMap.set(task.id, task);
	const edges = dependencies.map((d) => ({
		from: d.predecessor_id,
		to: d.successor_id,
		type: d.type,
		lag_days: d.lag_days
	}));
	const predecessorMap = /* @__PURE__ */ new Map();
	const successorMap = /* @__PURE__ */ new Map();
	for (const taskId of taskIds) {
		predecessorMap.set(taskId, []);
		successorMap.set(taskId, []);
	}
	for (const edge of edges) {
		predecessorMap.get(edge.to)?.push(edge);
		successorMap.get(edge.from)?.push(edge);
	}
	const cpmNodes = /* @__PURE__ */ new Map();
	for (const taskId of sortResult.order) {
		const task = taskMap.get(taskId);
		if (!task) continue;
		const node = {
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
			is_critical: false
		};
		const predEdges = predecessorMap.get(taskId) || [];
		if (predEdges.length === 0) node.early_start = 0;
		else {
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
	for (const node of cpmNodes.values()) if (node.early_finish > projectDuration) projectDuration = node.early_finish;
	const reverseOrder = [...sortResult.order].reverse();
	for (const taskId of reverseOrder) {
		const node = cpmNodes.get(taskId);
		if (!node) continue;
		const succEdges = successorMap.get(taskId) || [];
		if (succEdges.length === 0) node.late_finish = projectDuration;
		else {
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
	for (const taskId of sortResult.order) {
		const node = cpmNodes.get(taskId);
		if (!node) continue;
		const succEdges = successorMap.get(taskId) || [];
		if (succEdges.length === 0) node.free_float = node.total_float;
		else {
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
	const startResult = await subtractWorkingDays(db, calendar_id, deadline, projectDuration);
	if (!startResult.success || !startResult.data) return {
		success: false,
		error: startResult.error || "Failed to calculate project start date from deadline."
	};
	const start_date = startResult.data.end_date;
	const scheduledTasks = await convertToCalendarDates(db, calendar_id, start_date, sortResult.order, cpmNodes);
	if (!scheduledTasks) return {
		success: false,
		error: "Failed to convert schedule to calendar dates."
	};
	return {
		success: true,
		data: scheduledTasks
	};
}
/**
* Calculate project-level dates (earliest start, latest finish) from a set of scheduled tasks.
*
* @param tasks - Already-scheduled tasks with dates
* @returns Project start and finish dates
*/
function calculateProjectDates(tasks) {
	if (tasks.length === 0) return {
		project_start: "",
		project_finish: ""
	};
	let projectStart = tasks[0].early_start;
	let projectFinish = tasks[0].early_finish;
	for (const task of tasks) {
		if (task.early_start < projectStart) projectStart = task.early_start;
		if (task.early_finish > projectFinish) projectFinish = task.early_finish;
	}
	return {
		project_start: projectStart,
		project_finish: projectFinish
	};
}
/**
* Recalculate a schedule (e.g., when durations change or dependencies are modified).
* Equivalent to running generateSchedule with updated inputs.
*
* @param db - Database connection
* @param input - Updated tasks, dependencies, calendar, dates
* @returns Newly calculated schedule
*/
async function recalculateSchedule(db, input) {
	const { calendar_id, tasks, dependencies, start_date, deadline } = input;
	if (deadline) return backwardSchedule(db, {
		calendar_id,
		tasks,
		dependencies,
		deadline
	});
	return forwardSchedule(db, {
		calendar_id,
		tasks,
		dependencies,
		start_date
	});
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
function calculateCriticalPath(tasks, dependencies) {
	if (!tasks || tasks.length === 0) return {
		success: false,
		error: "No tasks provided for CPM analysis."
	};
	const taskIds = tasks.map((t) => t.id);
	const sortResult = topologicalSort(buildGraphFromData(taskIds, dependencies.map((d) => ({
		id: d.id,
		company_id: "",
		project_template_id: "",
		predecessor_task_id: d.predecessor_id,
		successor_task_id: d.successor_id,
		dependency_type: d.type,
		lag_days: d.lag_days,
		is_active: 1,
		created_by: "",
		updated_by: "",
		created_at: "",
		updated_at: ""
	}))));
	if (!sortResult.success) return {
		success: false,
		error: `Circular dependency detected: ${(sortResult.cycle || []).join(" → ")}`
	};
	const taskMap = /* @__PURE__ */ new Map();
	for (const task of tasks) taskMap.set(task.id, task);
	const edges = dependencies.map((d) => ({
		from: d.predecessor_id,
		to: d.successor_id,
		type: d.type,
		lag_days: d.lag_days
	}));
	const predecessorMap = /* @__PURE__ */ new Map();
	const successorMap = /* @__PURE__ */ new Map();
	for (const taskId of taskIds) {
		predecessorMap.set(taskId, []);
		successorMap.set(taskId, []);
	}
	for (const edge of edges) {
		predecessorMap.get(edge.to)?.push(edge);
		successorMap.get(edge.from)?.push(edge);
	}
	const cpmNodes = /* @__PURE__ */ new Map();
	for (const taskId of sortResult.order) {
		const task = taskMap.get(taskId);
		if (!task) continue;
		const node = {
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
			is_critical: false
		};
		const predEdges = predecessorMap.get(taskId) || [];
		if (predEdges.length === 0) node.early_start = 0;
		else {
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
	for (const node of cpmNodes.values()) if (node.early_finish > projectDuration) projectDuration = node.early_finish;
	const reverseOrder = [...sortResult.order].reverse();
	for (const taskId of reverseOrder) {
		const node = cpmNodes.get(taskId);
		if (!node) continue;
		const succEdges = successorMap.get(taskId) || [];
		if (succEdges.length === 0) node.late_finish = projectDuration;
		else {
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
	for (const taskId of sortResult.order) {
		const node = cpmNodes.get(taskId);
		if (!node) continue;
		const succEdges = successorMap.get(taskId) || [];
		if (succEdges.length === 0) node.free_float = node.total_float;
		else {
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
	const critical_path = [];
	const cpmTasks = [];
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
			is_critical: node.is_critical
		});
		if (node.is_critical) critical_path.push(node.id);
	}
	return {
		success: true,
		data: {
			success: true,
			critical_path,
			tasks: cpmTasks,
			project_duration: projectDuration,
			project_finish: ""
		}
	};
}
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
function calculateForwardConstraint(predNode, edge) {
	switch (edge.type) {
		case "FS": return predNode.early_finish + edge.lag_days;
		case "SS": return predNode.early_start + edge.lag_days;
		case "FF": return predNode.early_finish + edge.lag_days;
		case "SF": return predNode.early_start + edge.lag_days;
		default: return predNode.early_finish + edge.lag_days;
	}
}
/**
* Calculate the backward constraint from a successor node via a given edge.
* Returns the latest time the predecessor can finish/start based on dependency type.
*
* For backward pass, we calculate the constraint on the predecessor's LATE FINISH.
*/
function calculateBackwardConstraint(succNode, edge) {
	switch (edge.type) {
		case "FS": return succNode.late_start - edge.lag_days;
		case "SS": return succNode.late_start - edge.lag_days;
		case "FF": return succNode.late_finish - edge.lag_days;
		case "SF": return succNode.late_finish - edge.lag_days;
		default: return succNode.late_start - edge.lag_days;
	}
}
/**
* Load calendar context (weekMap + exceptions) for a given date range.
* Used to batch-load calendar data for cached calculations.
*/
async function loadCalendarContext(db, calendarId, projectStart, projectEnd) {
	const weekMap = await resolveWorkingWeek(db, calendarId);
	if (weekMap.size === 0) return null;
	return {
		weekMap,
		exceptions: await resolveExceptions(db, calendarId, projectStart, projectEnd)
	};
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
async function convertToCalendarDates(db, calendarId, projectStart, order, cpmNodes) {
	const weekMap = await resolveWorkingWeek(db, calendarId);
	if (weekMap.size === 0) return null;
	let maxOffset = 0;
	for (const node of cpmNodes.values()) {
		if (node.early_finish > maxOffset) maxOffset = node.early_finish;
		if (node.late_finish > maxOffset) maxOffset = node.late_finish;
	}
	const estimatedCalendarDays = maxOffset * 3 + 30;
	const rangeEndDate = new Date(Date.UTC(parseInt(projectStart.slice(0, 4)), parseInt(projectStart.slice(5, 7)) - 1, parseInt(projectStart.slice(8, 10))));
	rangeEndDate.setUTCDate(rangeEndDate.getUTCDate() + estimatedCalendarDays);
	const exceptions = await resolveExceptions(db, calendarId, projectStart, rangeEndDate.toISOString().slice(0, 10));
	const startResult = getNextWorkingDayWithContext(weekMap, exceptions, projectStart);
	if (!startResult.success || !startResult.data) return null;
	const effectiveStart = startResult.data;
	const scheduledTasks = [];
	const dateCache = /* @__PURE__ */ new Map();
	dateCache.set(0, effectiveStart);
	for (const taskId of order) {
		const node = cpmNodes.get(taskId);
		if (!node) continue;
		const esDate = resolveOffsetDateCached(weekMap, exceptions, effectiveStart, node.early_start, dateCache);
		if (!esDate) return null;
		let efDate;
		if (node.is_milestone || node.duration === 0) efDate = esDate;
		else {
			const efResult = addWorkingDaysWithContext(weekMap, exceptions, esDate, node.duration);
			if (!efResult.success || !efResult.data) return null;
			efDate = efResult.data.end_date;
		}
		const lsDate = resolveOffsetDateCached(weekMap, exceptions, effectiveStart, node.late_start, dateCache);
		if (!lsDate) return null;
		let lfDate;
		if (node.is_milestone || node.duration === 0) lfDate = lsDate;
		else {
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
			is_critical: node.is_critical
		});
	}
	return scheduledTasks;
}
/**
* Resolve a working-day offset from a base date into a calendar date.
* Uses a cache to avoid redundant calculations and pre-loaded calendar context.
*/
function resolveOffsetDateCached(weekMap, exceptions, baseDate, offset, cache) {
	if (cache.has(offset)) return cache.get(offset);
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
		const result = subtractWorkingDaysWithContext(weekMap, exceptions, baseDate, Math.abs(offset));
		if (!result.success || !result.data) return null;
		cache.set(offset, result.data.end_date);
		return result.data.end_date;
	}
}
/**
* Build schedule summary from calculated tasks.
*/
function buildScheduleSummary(tasks, startDate) {
	const { project_start, project_finish } = calculateProjectDates(tasks);
	return {
		total_tasks: tasks.length,
		total_milestones: tasks.filter((t) => t.is_milestone).length,
		critical_tasks: tasks.filter((t) => t.is_critical).length,
		project_start: project_start || startDate,
		project_finish: project_finish || startDate,
		total_working_days: 0,
		total_calendar_days: 0
	};
}
//#endregion
export { recalculateSchedule as a, generateSchedule as i, calculateCriticalPath as n, forwardSchedule as r, backwardSchedule as t };
