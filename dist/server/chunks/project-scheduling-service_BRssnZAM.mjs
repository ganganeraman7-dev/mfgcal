globalThis.process ??= {};
globalThis.process.env ??= {};
import { c as getPreviousWorkingDayWithContext, d as resolveWorkingWeek, i as countWorkingDaysWithContext, n as addWorkingDaysWithContext, o as getNextWorkingDayWithContext, u as resolveExceptions } from "./calendar-calculation-engine_DEC-Ftlw.mjs";
import { i as topologicalSort, t as buildGraphFromData } from "./dependency-graph_CprdKplO.mjs";
import { i as generateSchedule } from "./scheduling-engine_DHUlJ51J.mjs";
//#region src/lib/scheduling/scheduling-constraints-engine.ts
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
function calculateConstrainedCriticalPath(tasks, dependencies) {
	if (!tasks || tasks.length === 0) return {
		success: false,
		critical_path: [],
		tasks: [],
		project_duration: 0,
		conflicts: [],
		conflict_count: 0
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
		critical_path: [],
		tasks: [],
		project_duration: 0,
		conflicts: [],
		conflict_count: 0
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
	const conflicts = [];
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
			is_critical: false,
			constraint_type: task.constraint_type,
			constraint_date_offset: task.constraint_date_offset,
			schedule_mode: task.schedule_mode,
			constraint_conflict_status: "none",
			constraint_satisfied: false
		};
		if (task.schedule_mode === "manual") {
			node.early_start = task.manual_start_offset ?? 0;
			node.early_finish = task.manual_finish_offset ?? node.early_start + task.duration;
			node.constraint_satisfied = true;
			cpmNodes.set(taskId, node);
			continue;
		}
		const predEdges = predecessorMap.get(taskId) || [];
		let esFromDeps = 0;
		if (predEdges.length > 0) for (const edge of predEdges) {
			const predNode = cpmNodes.get(edge.from);
			if (!predNode) continue;
			const constraint = calculateForwardConstraint(predNode, edge);
			if (constraint > esFromDeps) esFromDeps = constraint;
		}
		switch (task.constraint_type) {
			case "MSO": {
				const constraintOffset = task.constraint_date_offset ?? 0;
				node.early_start = Math.max(esFromDeps, constraintOffset);
				if (esFromDeps > constraintOffset) {
					node.constraint_conflict_status = "conflict";
					node.constraint_satisfied = false;
					conflicts.push({
						task_id: taskId,
						constraint_type: "MSO",
						constraint_date_offset: constraintOffset,
						calculated_date_offset: esFromDeps,
						violation_days: esFromDeps - constraintOffset,
						severity: "conflict"
					});
				} else node.constraint_satisfied = true;
				break;
			}
			case "MFO": {
				const constraintOffset = task.constraint_date_offset ?? 0;
				const desiredES = constraintOffset - task.duration;
				node.early_start = Math.max(esFromDeps, desiredES);
				const calculatedEF = node.early_start + task.duration;
				if (calculatedEF > constraintOffset) {
					node.constraint_conflict_status = "conflict";
					node.constraint_satisfied = false;
					conflicts.push({
						task_id: taskId,
						constraint_type: "MFO",
						constraint_date_offset: constraintOffset,
						calculated_date_offset: calculatedEF,
						violation_days: calculatedEF - constraintOffset,
						severity: "conflict"
					});
				} else {
					node.early_start = constraintOffset - task.duration;
					node.constraint_satisfied = true;
				}
				break;
			}
			case "SNET": {
				const constraintOffset = task.constraint_date_offset ?? 0;
				node.early_start = Math.max(esFromDeps, constraintOffset);
				node.constraint_satisfied = true;
				break;
			}
			case "FNLT":
				node.early_start = esFromDeps;
				node.constraint_satisfied = true;
				break;
			default:
				node.early_start = esFromDeps;
				break;
		}
		node.early_finish = task.is_milestone ? node.early_start : node.early_start + task.duration;
		if (task.constraint_type === "FNLT" && task.constraint_date_offset !== void 0) {
			if (node.early_finish > task.constraint_date_offset) {
				node.constraint_conflict_status = "conflict";
				node.constraint_satisfied = false;
				conflicts.push({
					task_id: taskId,
					constraint_type: "FNLT",
					constraint_date_offset: task.constraint_date_offset,
					calculated_date_offset: node.early_finish,
					violation_days: node.early_finish - task.constraint_date_offset,
					severity: "conflict"
				});
			}
		}
		cpmNodes.set(taskId, node);
	}
	let projectDuration = 0;
	for (const node of cpmNodes.values()) if (node.early_finish > projectDuration) projectDuration = node.early_finish;
	const reverseOrder = [...sortResult.order].reverse();
	for (const taskId of reverseOrder) {
		const node = cpmNodes.get(taskId);
		if (!node) continue;
		const task = taskMap.get(taskId);
		if (!task) continue;
		if (task.schedule_mode === "manual") {
			node.late_start = node.early_start;
			node.late_finish = node.early_finish;
			node.total_float = 0;
			node.is_critical = true;
			continue;
		}
		const succEdges = successorMap.get(taskId) || [];
		let lfFromSuccs;
		if (succEdges.length === 0) lfFromSuccs = projectDuration;
		else {
			lfFromSuccs = Infinity;
			for (const edge of succEdges) {
				const succNode = cpmNodes.get(edge.to);
				if (!succNode) continue;
				const constraint = calculateBackwardConstraint(succNode, edge);
				if (constraint < lfFromSuccs) lfFromSuccs = constraint;
			}
		}
		switch (task.constraint_type) {
			case "MSO":
				if (node.constraint_satisfied) {
					const constraintOffset = task.constraint_date_offset ?? 0;
					node.late_start = constraintOffset;
					node.late_finish = task.is_milestone ? constraintOffset : constraintOffset + task.duration;
				} else {
					node.late_finish = lfFromSuccs;
					node.late_start = task.is_milestone ? node.late_finish : node.late_finish - task.duration;
				}
				break;
			case "MFO":
				if (node.constraint_satisfied) {
					const constraintOffset = task.constraint_date_offset ?? 0;
					node.late_finish = constraintOffset;
					node.late_start = task.is_milestone ? constraintOffset : constraintOffset - task.duration;
				} else {
					node.late_finish = lfFromSuccs;
					node.late_start = task.is_milestone ? node.late_finish : node.late_finish - task.duration;
				}
				break;
			case "FNLT": {
				const constraintOffset = task.constraint_date_offset ?? projectDuration;
				node.late_finish = Math.min(lfFromSuccs, constraintOffset);
				node.late_start = task.is_milestone ? node.late_finish : node.late_finish - task.duration;
				break;
			}
			default:
				node.late_finish = lfFromSuccs;
				node.late_start = task.is_milestone ? node.late_finish : node.late_finish - task.duration;
				break;
		}
		node.total_float = node.late_start - node.early_start;
		node.is_critical = node.total_float <= 0;
	}
	for (const taskId of sortResult.order) {
		const node = cpmNodes.get(taskId);
		if (!node) continue;
		const task = taskMap.get(taskId);
		if (!task) continue;
		if (task.schedule_mode === "manual") {
			node.free_float = 0;
			continue;
		}
		const succEdges = successorMap.get(taskId) || [];
		if (succEdges.length === 0) node.free_float = node.total_float;
		else {
			let minSlack = Infinity;
			for (const edge of succEdges) {
				const succNode = cpmNodes.get(edge.to);
				if (!succNode) continue;
				const constraintVal = calculateForwardConstraint(node, edge);
				const slack = succNode.early_start - constraintVal;
				if (slack < minSlack) minSlack = slack;
			}
			node.free_float = Math.max(0, minSlack);
		}
	}
	const critical_path = [];
	const resultTasks = [];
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
			constraint_date_offset: node.constraint_date_offset
		});
		if (node.is_critical) critical_path.push(node.id);
	}
	return {
		success: true,
		critical_path,
		tasks: resultTasks,
		project_duration: projectDuration,
		conflicts,
		conflict_count: conflicts.length
	};
}
/**
* Calculate the forward constraint from a predecessor node via a given edge.
* Returns the earliest time the successor can begin based on dependency type.
*
* This is identical to Phase 11.1 logic — no modification needed.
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
* Returns the latest time the predecessor can finish based on dependency type.
*
* This is identical to Phase 11.1 logic — no modification needed.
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
* Determine the snap direction for a constraint type.
* - MSO/SNET: snap FORWARD (next working day)
* - MFO/FNLT: snap BACKWARD (previous working day)
*
* @param constraintType - The constraint type
* @returns 'forward' or 'backward'
*/
function getConstraintSnapDirection(constraintType) {
	switch (constraintType) {
		case "MSO":
		case "SNET": return "forward";
		case "MFO":
		case "FNLT": return "backward";
		default: return "forward";
	}
}
/**
* Determine if a set of tasks has ANY constraints that require the constrained engine.
* If all tasks are none/auto, the base CPM path can be used (backward compatibility).
*/
function requiresConstrainedEngine(tasks) {
	for (const task of tasks) if (task.constraint_type !== "none" || task.schedule_mode !== "auto") return true;
	return false;
}
//#endregion
//#region src/lib/project-instance/project-scheduling-service.ts
/**
* Generate or recalculate the full project schedule.
* Reads tasks and dependencies from the database, invokes the scheduling engine,
* and persists all calculated dates back to project_tasks and project_milestones.
*
* This is the primary entry point for all schedule calculations on a live project.
*
* @param db - D1 database connection
* @param companyId - Company isolation
* @param projectId - The project to schedule
* @param userId - Who triggered the recalculation
* @param options - Optional overrides (new start date, force flag)
* @returns Schedule generation result with summary
*/
async function recalculateProjectSchedule(db, companyId, projectId, userId, options = {}) {
	const project = await db.prepare(`SELECT id, calendar_id, planned_start_date, deadline, schedule_version, status
     FROM projects WHERE id = ? AND company_id = ?`).bind(projectId, companyId).first();
	if (!project) return {
		success: false,
		error: "Project not found."
	};
	const startDate = options.new_start_date || project.planned_start_date;
	if (!startDate) return {
		success: false,
		error: "No start date available. Cannot generate schedule."
	};
	const calendarId = project.calendar_id;
	if (!calendarId) return {
		success: false,
		error: "No calendar assigned to project. Cannot generate schedule."
	};
	const taskRows = await db.prepare(`SELECT id, task_name, estimated_duration_days, is_milestone, status,
            constraint_type, constraint_date, schedule_mode,
            planned_start, planned_finish,
            early_start_offset, early_finish_offset,
            constraint_conflict_status
     FROM project_tasks WHERE project_id = ? AND company_id = ?
     ORDER BY sequence_no ASC`).bind(projectId, companyId).all();
	if (!taskRows.results || taskRows.results.length === 0) return {
		success: false,
		error: "No tasks found in project. Cannot generate schedule."
	};
	const tasks = taskRows.results.map((row) => ({
		id: row.id,
		name: row.task_name,
		duration: row.status === "skipped" ? 0 : row.estimated_duration_days || 0,
		is_milestone: row.is_milestone === 1
	}));
	const previousConflictStatuses = /* @__PURE__ */ new Map();
	for (const row of taskRows.results) previousConflictStatuses.set(row.id, row.constraint_conflict_status || "none");
	const constrainedTasks = taskRows.results.map((row) => ({
		id: row.id,
		name: row.task_name,
		duration: row.status === "skipped" ? 0 : row.estimated_duration_days || 0,
		is_milestone: row.is_milestone === 1,
		constraint_type: row.constraint_type || "none",
		constraint_date_offset: void 0,
		schedule_mode: row.schedule_mode || "auto",
		manual_start_offset: row.schedule_mode === "manual" ? row.early_start_offset ?? 0 : void 0,
		manual_finish_offset: row.schedule_mode === "manual" ? row.early_finish_offset ?? 0 : void 0
	}));
	const useConstrainedEngine = requiresConstrainedEngine(constrainedTasks);
	let calendarWeekMap = null;
	let calendarExceptions = null;
	if (useConstrainedEngine) {
		calendarWeekMap = await resolveWorkingWeek(db, calendarId);
		if (calendarWeekMap.size === 0) return {
			success: false,
			error: "Calendar has no working days configured."
		};
		const estimatedMaxOffset = taskRows.results.reduce((max, r) => {
			const d = r.status === "skipped" ? 0 : r.estimated_duration_days || 0;
			return d > max ? d : max;
		}, 0) * taskRows.results.length + 365;
		const rangeEnd = new Date(startDate);
		rangeEnd.setDate(rangeEnd.getDate() + estimatedMaxOffset * 3);
		calendarExceptions = await resolveExceptions(db, calendarId, startDate, rangeEnd.toISOString().slice(0, 10));
		const effectiveStartResult = getNextWorkingDayWithContext(calendarWeekMap, calendarExceptions, startDate);
		const effectiveProjectStart = effectiveStartResult.success ? effectiveStartResult.data : startDate;
		for (let i = 0; i < constrainedTasks.length; i++) {
			const ct = constrainedTasks[i];
			const row = taskRows.results[i];
			if (ct.constraint_type !== "none" && row.constraint_date) {
				const snapDir = getConstraintSnapDirection(ct.constraint_type);
				let effectiveConstraintDate;
				if (snapDir === "forward") {
					const snapResult = getNextWorkingDayWithContext(calendarWeekMap, calendarExceptions, row.constraint_date);
					effectiveConstraintDate = snapResult.success ? snapResult.data : row.constraint_date;
				} else {
					const snapResult = getPreviousWorkingDayWithContext(calendarWeekMap, calendarExceptions, row.constraint_date);
					effectiveConstraintDate = snapResult.success ? snapResult.data : row.constraint_date;
				}
				if (effectiveConstraintDate >= effectiveProjectStart) {
					const countResult = countWorkingDaysWithContext(calendarWeekMap, calendarExceptions, effectiveProjectStart, effectiveConstraintDate);
					ct.constraint_date_offset = countResult.success && countResult.data ? Math.max(0, countResult.data.working_days - 1) : 0;
				} else ct.constraint_date_offset = 0;
			}
		}
	}
	const dependencies = ((await db.prepare(`SELECT id, predecessor_task_id, successor_task_id, dependency_type, lag_days
     FROM project_task_dependencies
     WHERE project_id = ? AND company_id = ? AND is_active = 1`).bind(projectId, companyId).all()).results || []).map((row) => ({
		id: row.id,
		predecessor_id: row.predecessor_task_id,
		successor_id: row.successor_task_id,
		type: row.dependency_type,
		lag_days: row.lag_days || 0
	}));
	let constraintConflictUpdates = [];
	let constrainedResult = null;
	const manualTaskIds = /* @__PURE__ */ new Set();
	if (useConstrainedEngine) {
		for (const row of taskRows.results) if (row.schedule_mode === "manual") manualTaskIds.add(row.id);
	}
	if (useConstrainedEngine) {
		constrainedResult = calculateConstrainedCriticalPath(constrainedTasks, dependencies);
		if (constrainedResult.success) {
			const conflictMap = /* @__PURE__ */ new Map();
			for (const c of constrainedResult.conflicts) conflictMap.set(c.task_id, {
				calculated_date_offset: c.calculated_date_offset,
				violation_days: c.violation_days
			});
			constraintConflictUpdates = constrainedResult.tasks.map((t) => {
				const conflict = conflictMap.get(t.id);
				return {
					task_id: t.id,
					constraint_conflict_status: t.constraint_conflict_status,
					constraint_conflict_details: t.constraint_conflict_status !== "none" ? JSON.stringify({
						constraint_date_offset: t.constraint_date_offset ?? 0,
						calculated_date_offset: conflict?.calculated_date_offset ?? 0,
						violation_days: conflict?.violation_days ?? 0,
						description: buildConflictDescription(t.constraint_type, t.constraint_conflict_status, conflict?.violation_days ?? 0),
						evaluated_at: (/* @__PURE__ */ new Date()).toISOString()
					}) : null
				};
			});
		}
	}
	const scheduleResult = await generateSchedule(db, {
		template_id: projectId,
		company_id: companyId,
		calendar_id: calendarId,
		tasks,
		dependencies,
		start_date: startDate,
		deadline: project.deadline || void 0
	});
	if (!scheduleResult.success || !scheduleResult.data) return {
		success: false,
		error: scheduleResult.error || "Schedule generation failed."
	};
	let schedule = scheduleResult.data;
	if (useConstrainedEngine && constrainedResult && constrainedResult.success && calendarWeekMap && calendarExceptions) {
		const constrainedOffsetMap = /* @__PURE__ */ new Map();
		for (const ct of constrainedResult.tasks) constrainedOffsetMap.set(ct.id, {
			es: ct.early_start,
			ef: ct.early_finish,
			ls: ct.late_start,
			lf: ct.late_finish,
			tf: ct.total_float,
			ff: ct.free_float,
			is_critical: ct.is_critical
		});
		const effStartResult = getNextWorkingDayWithContext(calendarWeekMap, calendarExceptions, startDate);
		const effectiveStart = effStartResult.success ? effStartResult.data : startDate;
		const dateCache = /* @__PURE__ */ new Map();
		dateCache.set(0, effectiveStart);
		const overriddenTasks = [];
		for (const st of schedule.tasks) {
			const co = constrainedOffsetMap.get(st.id);
			if (!co) {
				overriddenTasks.push(st);
				continue;
			}
			if (co.es === st.early_start_offset && co.ef === st.early_finish_offset && co.ls === st.late_start_offset && co.lf === st.late_finish_offset) {
				overriddenTasks.push({
					...st,
					total_float: co.tf,
					free_float: co.ff,
					is_critical: co.is_critical
				});
				continue;
			}
			const esDate = resolveOffsetToDate(calendarWeekMap, calendarExceptions, effectiveStart, co.es, dateCache);
			if (!esDate) {
				overriddenTasks.push(st);
				continue;
			}
			let efDate;
			const taskInput = constrainedTasks.find((t) => t.id === st.id);
			const duration = taskInput?.duration ?? st.duration;
			const isMilestone = taskInput?.is_milestone ?? st.is_milestone;
			if (isMilestone || duration === 0) efDate = esDate;
			else {
				const efResult = addWorkingDaysWithContext(calendarWeekMap, calendarExceptions, esDate, duration);
				efDate = efResult.success && efResult.data ? efResult.data.end_date : esDate;
			}
			const lsDate = resolveOffsetToDate(calendarWeekMap, calendarExceptions, effectiveStart, co.ls, dateCache);
			let lfDate;
			if (isMilestone || duration === 0) lfDate = lsDate || efDate;
			else if (lsDate) {
				const lfResult = addWorkingDaysWithContext(calendarWeekMap, calendarExceptions, lsDate, duration);
				lfDate = lfResult.success && lfResult.data ? lfResult.data.end_date : lsDate || efDate;
			} else lfDate = efDate;
			overriddenTasks.push({
				id: st.id,
				name: st.name,
				duration,
				is_milestone: isMilestone,
				early_start: esDate,
				early_finish: efDate,
				late_start: lsDate || esDate,
				late_finish: lfDate,
				total_float: co.tf,
				free_float: co.ff,
				early_start_offset: co.es,
				early_finish_offset: co.ef,
				late_start_offset: co.ls,
				late_finish_offset: co.lf,
				is_critical: co.is_critical
			});
		}
		schedule = {
			...schedule,
			tasks: overriddenTasks,
			critical_path: constrainedResult.critical_path
		};
	}
	const currentVersionCheck = await db.prepare(`SELECT schedule_version FROM projects WHERE id = ? AND company_id = ?`).bind(projectId, companyId).first();
	const expectedVersion = project.schedule_version || 0;
	if (currentVersionCheck && currentVersionCheck.schedule_version > expectedVersion) return {
		success: true,
		data: {
			project_id: projectId,
			schedule_version: currentVersionCheck.schedule_version,
			planned_start: project.planned_start_date || "",
			planned_finish: project.planned_end_date || "",
			total_working_days: 0,
			total_calendar_days: 0,
			total_tasks: schedule.tasks.length,
			critical_tasks: 0,
			critical_path: [],
			milestones_updated: 0,
			tasks_updated: 0
		}
	};
	const newVersion = expectedVersion + 1;
	const nowStr = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	const batchStatements = [];
	const excludeSet = new Set(options.exclude_task_ids || []);
	for (const id of manualTaskIds) excludeSet.add(id);
	for (const scheduledTask of schedule.tasks) {
		if (excludeSet.has(scheduledTask.id)) continue;
		batchStatements.push(db.prepare(`UPDATE project_tasks SET
           planned_start = ?,
           planned_finish = ?,
           is_critical = ?,
           total_float = ?,
           free_float = ?,
           early_start_offset = ?,
           early_finish_offset = ?,
           late_start_offset = ?,
           late_finish_offset = ?,
           updated_by = ?,
           updated_at = ?
         WHERE id = ? AND project_id = ? AND company_id = ?`).bind(scheduledTask.early_start, scheduledTask.early_finish, scheduledTask.is_critical ? 1 : 0, scheduledTask.total_float, scheduledTask.free_float, scheduledTask.early_start_offset, scheduledTask.early_finish_offset, scheduledTask.late_start_offset, scheduledTask.late_finish_offset, userId, nowStr, scheduledTask.id, projectId, companyId));
	}
	const BATCH_SIZE = 100;
	for (let i = 0; i < batchStatements.length; i += BATCH_SIZE) {
		const batch = batchStatements.slice(i, i + BATCH_SIZE);
		await db.batch(batch);
	}
	if (constraintConflictUpdates.length > 0) {
		const conflictStatements = [];
		for (const update of constraintConflictUpdates) conflictStatements.push(db.prepare(`UPDATE project_tasks SET
             constraint_conflict_status = ?,
             constraint_conflict_details = ?,
             updated_at = ?
           WHERE id = ? AND project_id = ? AND company_id = ?`).bind(update.constraint_conflict_status, update.constraint_conflict_details, nowStr, update.task_id, projectId, companyId));
		for (let i = 0; i < conflictStatements.length; i += BATCH_SIZE) {
			const batch = conflictStatements.slice(i, i + BATCH_SIZE);
			await db.batch(batch);
		}
	} else if (!useConstrainedEngine) await db.prepare(`UPDATE project_tasks SET
         constraint_conflict_status = 'none',
         constraint_conflict_details = NULL,
         updated_at = ?
       WHERE project_id = ? AND company_id = ? AND constraint_conflict_status != 'none'`).bind(nowStr, projectId, companyId).run();
	const conflictCount = constraintConflictUpdates.filter((u) => u.constraint_conflict_status === "conflict").length;
	await db.prepare(`UPDATE projects SET constraint_conflicts_count = ? WHERE id = ? AND company_id = ?`).bind(conflictCount, projectId, companyId).run();
	const { project_start, project_finish } = getProjectDatesFromSchedule(schedule.tasks);
	const milestoneStatements = await buildMilestoneUpdateStatements(db, companyId, projectId, schedule.tasks, nowStr);
	const summaryAndMilestonesBatch = [db.prepare(`UPDATE projects SET
         planned_start_date = ?,
         planned_end_date = ?,
         schedule_version = ?,
         last_scheduled_at = ?,
         updated_by = ?,
         updated_at = ?
       WHERE id = ? AND company_id = ? AND schedule_version = ?`).bind(project_start, project_finish, newVersion, nowStr, userId, nowStr, projectId, companyId, expectedVersion), ...milestoneStatements];
	if (summaryAndMilestonesBatch.length <= BATCH_SIZE) await db.batch(summaryAndMilestonesBatch);
	else {
		await db.batch(summaryAndMilestonesBatch.slice(0, BATCH_SIZE));
		for (let i = BATCH_SIZE; i < summaryAndMilestonesBatch.length; i += BATCH_SIZE) await db.batch(summaryAndMilestonesBatch.slice(i, i + BATCH_SIZE));
	}
	const milestonesUpdated = milestoneStatements.length;
	if (constraintConflictUpdates.length > 0) try {
		const { waitUntil } = await import("cloudflare:workers");
		waitUntil((async () => {
			try {
				const { processConstraintConflictNotifications } = await import("./constraint-conflict-notification-service_wDHtDYbI.mjs");
				await processConstraintConflictNotifications(db, {
					company_id: companyId,
					project_id: projectId,
					conflict_updates: constraintConflictUpdates,
					previous_conflict_statuses: previousConflictStatuses
				});
			} catch (notifErr) {
				console.error(`[ProjectScheduling] Constraint conflict notification failed: ${notifErr.message}`);
			}
		})());
	} catch {
		import("./constraint-conflict-notification-service_wDHtDYbI.mjs").then(({ processConstraintConflictNotifications }) => processConstraintConflictNotifications(db, {
			company_id: companyId,
			project_id: projectId,
			conflict_updates: constraintConflictUpdates,
			previous_conflict_statuses: previousConflictStatuses
		})).catch((e) => console.error(`[ProjectScheduling] Constraint conflict notification failed: ${e.message}`));
	}
	return {
		success: true,
		data: {
			project_id: projectId,
			schedule_version: newVersion,
			planned_start: project_start,
			planned_finish: project_finish,
			total_working_days: schedule.summary.total_working_days,
			total_calendar_days: schedule.summary.total_calendar_days,
			total_tasks: schedule.tasks.length,
			critical_tasks: schedule.critical_path.length,
			critical_path: schedule.critical_path,
			milestones_updated: milestonesUpdated,
			tasks_updated: schedule.tasks.length
		}
	};
}
/**
* Get schedule summary for a project (for dashboard/overview display).
*
* @param db - D1 database connection
* @param companyId - Company isolation
* @param projectId - The project
* @returns Schedule summary data
*/
async function getProjectScheduleSummary(db, companyId, projectId) {
	const project = await db.prepare(`SELECT planned_start_date, planned_end_date, schedule_version, last_scheduled_at, status, deadline
     FROM projects WHERE id = ? AND company_id = ?`).bind(projectId, companyId).first();
	if (!project) return {
		success: false,
		error: "Project not found."
	};
	const criticalCount = await db.prepare(`SELECT COUNT(*) as cnt FROM project_tasks
     WHERE project_id = ? AND company_id = ? AND is_critical = 1`).bind(projectId, companyId).first();
	const floatInfo = await db.prepare(`SELECT MAX(total_float) as max_float, COUNT(*) as total_tasks FROM project_tasks
     WHERE project_id = ? AND company_id = ?`).bind(projectId, companyId).first();
	let totalWorkingDays = 0;
	let totalCalendarDays = 0;
	if (project.planned_start_date && project.planned_end_date) {
		const start = new Date(project.planned_start_date);
		const end = new Date(project.planned_end_date);
		totalCalendarDays = Math.round((end.getTime() - start.getTime()) / (1e3 * 60 * 60 * 24));
		totalWorkingDays = Math.round(totalCalendarDays * 5 / 7);
	}
	const criticalActivities = criticalCount?.cnt || 0;
	const totalTasks = floatInfo?.total_tasks || 0;
	let scheduleHealth = "unscheduled";
	if (project.schedule_version > 0 && (totalTasks > 0 || project.planned_end_date)) {
		const deadline = project.deadline || null;
		if (!deadline) scheduleHealth = "healthy";
		else if (project.planned_end_date) {
			const calculatedFinish = project.planned_end_date;
			if (calculatedFinish <= deadline) scheduleHealth = "healthy";
			else {
				const finishDate = new Date(calculatedFinish);
				const deadlineDate = new Date(deadline);
				if (Math.round((finishDate.getTime() - deadlineDate.getTime()) / 864e5) > Math.max(5, Math.round(totalCalendarDays * .2))) scheduleHealth = "critical";
				else scheduleHealth = "at_risk";
			}
		} else scheduleHealth = "unscheduled";
	}
	let durationLabel = "—";
	if (totalCalendarDays > 0) if (totalCalendarDays >= 30) {
		const months = Math.round(totalCalendarDays / 30);
		durationLabel = `${months} month${months > 1 ? "s" : ""} (${totalCalendarDays} days)`;
	} else durationLabel = `${totalCalendarDays} days`;
	return {
		success: true,
		data: {
			planned_start: project.planned_start_date,
			planned_finish: project.planned_end_date,
			total_working_days: totalWorkingDays,
			total_calendar_days: totalCalendarDays,
			total_duration_label: durationLabel,
			critical_path_length: criticalActivities,
			critical_activities_count: criticalActivities,
			total_float_days: floatInfo?.max_float || 0,
			schedule_version: project.schedule_version || 0,
			last_scheduled_at: project.last_scheduled_at,
			schedule_health: scheduleHealth
		}
	};
}
/**
* Get the critical path for a project — ordered list of critical activities.
*
* @param db - D1 database connection
* @param companyId - Company isolation
* @param projectId - The project
* @returns Critical path task details
*/
async function getProjectCriticalPath(db, companyId, projectId) {
	const tasks = ((await db.prepare(`SELECT id, task_code, task_name, estimated_duration_days, planned_start, planned_finish,
            status, progress_percentage, sequence_no
     FROM project_tasks
     WHERE project_id = ? AND company_id = ? AND is_critical = 1
     ORDER BY planned_start ASC, sequence_no ASC`).bind(projectId, companyId).all()).results || []).map((row) => ({
		id: row.id,
		task_code: row.task_code,
		task_name: row.task_name,
		duration: row.estimated_duration_days,
		planned_start: row.planned_start,
		planned_finish: row.planned_finish,
		status: row.status,
		progress_percentage: row.progress_percentage || 0,
		sequence_no: row.sequence_no
	}));
	return {
		success: true,
		data: {
			tasks,
			total_duration: tasks.reduce((sum, t) => sum + t.duration, 0),
			path_length: tasks.length
		}
	};
}
/**
* Get all tasks with scheduling data for timeline display (Gantt chart).
*
* @param db - D1 database connection
* @param companyId - Company isolation
* @param projectId - The project
* @returns All tasks with scheduling info for Gantt visualization
*/
async function getProjectTimelineData(db, companyId, projectId) {
	const project = await db.prepare(`SELECT id, project_name, planned_start_date, planned_end_date, status, schedule_version
     FROM projects WHERE id = ? AND company_id = ?`).bind(projectId, companyId).first();
	if (!project) return {
		success: false,
		error: "Project not found."
	};
	const taskRows = await db.prepare(`SELECT id, task_code, task_name, estimated_duration_days, is_milestone,
            planned_start, planned_finish, actual_start, actual_finish,
            status, is_critical, total_float, free_float,
            progress_percentage, category, sequence_no,
            constraint_type, constraint_date, schedule_mode,
            constraint_conflict_status, constraint_conflict_details
     FROM project_tasks
     WHERE project_id = ? AND company_id = ?
     ORDER BY sort_order ASC, sequence_no ASC`).bind(projectId, companyId).all();
	const depRows = await db.prepare(`SELECT id, predecessor_task_id, successor_task_id, dependency_type, lag_days
     FROM project_task_dependencies
     WHERE project_id = ? AND company_id = ? AND is_active = 1`).bind(projectId, companyId).all();
	const milestoneRows = await db.prepare(`SELECT id, task_id, milestone_name, planned_date, actual_date, status, is_critical
     FROM project_milestones
     WHERE project_id = ? AND company_id = ?
     ORDER BY planned_date ASC`).bind(projectId, companyId).all();
	const tasks = (taskRows.results || []).map((row) => {
		let constraintConflictDetails = null;
		if (row.constraint_conflict_details) try {
			constraintConflictDetails = JSON.parse(row.constraint_conflict_details);
		} catch {
			constraintConflictDetails = null;
		}
		return {
			id: row.id,
			task_code: row.task_code,
			task_name: row.task_name,
			duration: row.estimated_duration_days,
			is_milestone: row.is_milestone === 1,
			planned_start: row.planned_start,
			planned_finish: row.planned_finish,
			actual_start: row.actual_start,
			actual_finish: row.actual_finish,
			status: row.status,
			is_critical: row.is_critical === 1,
			total_float: row.total_float,
			free_float: row.free_float,
			progress_percentage: row.progress_percentage || 0,
			category: row.category,
			sequence_no: row.sequence_no,
			constraint_type: row.constraint_type || "none",
			constraint_date: row.constraint_date || null,
			schedule_mode: row.schedule_mode || "auto",
			constraint_conflict_status: row.constraint_conflict_status || "none",
			constraint_conflict_details: constraintConflictDetails
		};
	});
	const dependencies = (depRows.results || []).map((row) => ({
		id: row.id,
		predecessor_id: row.predecessor_task_id,
		successor_id: row.successor_task_id,
		type: row.dependency_type,
		lag_days: row.lag_days
	}));
	const milestones = (milestoneRows.results || []).map((row) => ({
		id: row.id,
		task_id: row.task_id,
		name: row.milestone_name,
		planned_date: row.planned_date,
		actual_date: row.actual_date,
		status: row.status,
		is_critical: row.is_critical === 1
	}));
	return {
		success: true,
		data: {
			project: {
				id: project.id,
				name: project.project_name,
				planned_start: project.planned_start_date,
				planned_finish: project.planned_end_date,
				status: project.status,
				schedule_version: project.schedule_version || 0
			},
			tasks,
			dependencies,
			milestones,
			today: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)
		}
	};
}
/**
* Extract project start and finish dates from scheduled tasks.
*/
function getProjectDatesFromSchedule(tasks) {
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
* Build milestone update prepared statements (Phase 11.2).
* Returns statements to be included in an atomic batch with the project summary.
* Does NOT execute them — the caller batches them together with other statements.
*/
async function buildMilestoneUpdateStatements(db, companyId, projectId, scheduledTasks, nowStr) {
	const milestoneTasks = scheduledTasks.filter((t) => t.is_milestone);
	if (milestoneTasks.length === 0) return [];
	const existingMilestones = await db.prepare(`SELECT id, task_id, planned_date FROM project_milestones
     WHERE project_id = ? AND company_id = ?`).bind(projectId, companyId).all();
	const existingMap = /* @__PURE__ */ new Map();
	for (const m of existingMilestones.results || []) existingMap.set(m.task_id, m);
	const statements = [];
	for (const mt of milestoneTasks) {
		const existing = existingMap.get(mt.id);
		if (existing && existing.planned_date !== mt.early_start) statements.push(db.prepare(`UPDATE project_milestones SET planned_date = ?, is_critical = ?, updated_at = ?
           WHERE id = ? AND company_id = ?`).bind(mt.early_start, mt.is_critical ? 1 : 0, nowStr, existing.id, companyId));
	}
	return statements;
}
/**
* Convert a working-day offset from project start into a calendar date.
* Uses pre-loaded calendar context and a cache to avoid redundant computations.
* This is the service-layer equivalent of scheduling-engine.ts's resolveOffsetDateCached.
*
* @param weekMap - Pre-loaded working week pattern
* @param exceptions - Pre-loaded calendar exceptions
* @param effectiveStart - Project start date (already snapped to working day)
* @param offset - Working-day offset from project start (0 = first day)
* @param cache - Mutable cache of already-resolved offsets
* @returns Calendar date string (YYYY-MM-DD) or null on failure
*/
function resolveOffsetToDate(weekMap, exceptions, effectiveStart, offset, cache) {
	if (cache.has(offset)) return cache.get(offset);
	if (offset === 0) {
		cache.set(0, effectiveStart);
		return effectiveStart;
	}
	if (offset > 0) {
		const result = addWorkingDaysWithContext(weekMap, exceptions, effectiveStart, offset);
		if (!result.success || !result.data) return null;
		cache.set(offset, result.data.end_date);
		return result.data.end_date;
	} else {
		cache.set(offset, effectiveStart);
		return effectiveStart;
	}
}
/**
* Build a human-readable conflict description for storage in constraint_conflict_details.
*/
function buildConflictDescription(constraintType, status, violationDays) {
	if (status === "none") return "";
	switch (constraintType) {
		case "MSO": return `Must Start On constraint violated by ${violationDays} working day${violationDays !== 1 ? "s" : ""}. Dependencies require a later start.`;
		case "MFO": return `Must Finish On constraint violated by ${violationDays} working day${violationDays !== 1 ? "s" : ""}. Dependencies force a later finish.`;
		case "FNLT": return `Finish No Later Than constraint violated by ${violationDays} working day${violationDays !== 1 ? "s" : ""}. Schedule requires finishing after the constraint date.`;
		default: return `Constraint ${constraintType} has a ${status}: ${violationDays} working day violation.`;
	}
}
//#endregion
export { recalculateProjectSchedule as i, getProjectScheduleSummary as n, getProjectTimelineData as r, getProjectCriticalPath as t };
