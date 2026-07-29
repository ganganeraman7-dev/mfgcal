globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { i as topologicalSort, t as buildGraphFromData } from "./dependency-graph_CprdKplO.mjs";
import { i as generateSchedule } from "./scheduling-engine_CxzPH2bn.mjs";
import { env } from "cloudflare:workers";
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
	const taskRows = await db.prepare(`SELECT id, task_name, estimated_duration_days, is_milestone
     FROM project_tasks WHERE project_id = ? AND company_id = ?
     ORDER BY sequence_no ASC`).bind(projectId, companyId).all();
	if (!taskRows.results || taskRows.results.length === 0) return {
		success: false,
		error: "No tasks found in project. Cannot generate schedule."
	};
	const scheduleResult = await generateSchedule(db, {
		template_id: projectId,
		company_id: companyId,
		calendar_id: calendarId,
		tasks: taskRows.results.map((row) => ({
			id: row.id,
			name: row.task_name,
			duration: row.estimated_duration_days || 0,
			is_milestone: row.is_milestone === 1
		})),
		dependencies: ((await db.prepare(`SELECT id, predecessor_task_id, successor_task_id, dependency_type, lag_days
     FROM project_task_dependencies
     WHERE project_id = ? AND company_id = ? AND is_active = 1`).bind(projectId, companyId).all()).results || []).map((row) => ({
			id: row.id,
			predecessor_id: row.predecessor_task_id,
			successor_id: row.successor_task_id,
			type: row.dependency_type,
			lag_days: row.lag_days || 0
		})),
		start_date: startDate,
		deadline: project.deadline || void 0
	});
	if (!scheduleResult.success || !scheduleResult.data) return {
		success: false,
		error: scheduleResult.error || "Schedule generation failed."
	};
	const schedule = scheduleResult.data;
	const newVersion = (project.schedule_version || 0) + 1;
	const nowStr = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	const batchStatements = [];
	for (const scheduledTask of schedule.tasks) batchStatements.push(db.prepare(`UPDATE project_tasks SET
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
         WHERE id = ? AND project_id = ? AND company_id = ?`).bind(scheduledTask.early_start, scheduledTask.early_finish, scheduledTask.is_critical ? 1 : 0, scheduledTask.total_float, scheduledTask.free_float, scheduledTask.total_float, scheduledTask.total_float, scheduledTask.total_float, scheduledTask.total_float, userId, nowStr, scheduledTask.id, projectId, companyId));
	const BATCH_SIZE = 100;
	for (let i = 0; i < batchStatements.length; i += BATCH_SIZE) {
		const batch = batchStatements.slice(i, i + BATCH_SIZE);
		await db.batch(batch);
	}
	const { project_start, project_finish } = getProjectDatesFromSchedule(schedule.tasks);
	await db.prepare(`UPDATE projects SET
       planned_start_date = ?,
       planned_end_date = ?,
       schedule_version = ?,
       last_scheduled_at = ?,
       updated_by = ?,
       updated_at = ?
     WHERE id = ? AND company_id = ?`).bind(project_start, project_finish, newVersion, nowStr, userId, nowStr, projectId, companyId).run();
	const milestonesUpdated = await updateMilestones(db, companyId, projectId, schedule.tasks);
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
	const project = await db.prepare(`SELECT planned_start_date, planned_end_date, schedule_version, last_scheduled_at, status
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
	if (project.schedule_version > 0) {
		const criticalRatio = totalTasks > 0 ? criticalActivities / totalTasks : 0;
		if (criticalRatio > .7) scheduleHealth = "critical";
		else if (criticalRatio > .5) scheduleHealth = "at_risk";
		else scheduleHealth = "healthy";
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
            progress_percentage, category, sequence_no
     FROM project_tasks
     WHERE project_id = ? AND company_id = ?
     ORDER BY sequence_no ASC`).bind(projectId, companyId).all();
	const depRows = await db.prepare(`SELECT id, predecessor_task_id, successor_task_id, dependency_type, lag_days
     FROM project_task_dependencies
     WHERE project_id = ? AND company_id = ? AND is_active = 1`).bind(projectId, companyId).all();
	const milestoneRows = await db.prepare(`SELECT id, task_id, milestone_name, planned_date, actual_date, status, is_critical
     FROM project_milestones
     WHERE project_id = ? AND company_id = ?
     ORDER BY planned_date ASC`).bind(projectId, companyId).all();
	const tasks = (taskRows.results || []).map((row) => ({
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
		sequence_no: row.sequence_no
	}));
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
* Update project_milestones table from scheduled task results.
* Milestones are schedule outputs — their dates move when predecessors move.
*/
async function updateMilestones(db, companyId, projectId, scheduledTasks) {
	const milestoneTasks = scheduledTasks.filter((t) => t.is_milestone);
	if (milestoneTasks.length === 0) return 0;
	const existingMilestones = await db.prepare(`SELECT id, task_id, planned_date FROM project_milestones
     WHERE project_id = ? AND company_id = ?`).bind(projectId, companyId).all();
	const existingMap = /* @__PURE__ */ new Map();
	for (const m of existingMilestones.results || []) existingMap.set(m.task_id, m);
	const nowStr = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	let updated = 0;
	for (const mt of milestoneTasks) {
		const existing = existingMap.get(mt.id);
		if (existing) {
			if (existing.planned_date !== mt.early_start) {
				await db.prepare(`UPDATE project_milestones SET planned_date = ?, is_critical = ?, updated_at = ?
           WHERE id = ? AND company_id = ?`).bind(mt.early_start, mt.is_critical ? 1 : 0, nowStr, existing.id, companyId).run();
				updated++;
			}
		}
	}
	return updated;
}
//#endregion
//#region src/lib/project-instance/project-dependency-service.ts
/**
* Project Dependency Management Service — Runtime Dependency CRUD
*
* Phase 7.4: Timeline, Scheduling, Dependencies, Milestones, and Critical Path
*
* Provides CRUD operations for dependencies on live (runtime) projects.
* All mutations trigger automatic schedule recalculation.
*
* Responsibilities:
*   - Add dependencies between project activities
*   - Remove/deactivate dependencies
*   - Update dependency type or lag
*   - Validate dependencies (circular detection, task existence)
*   - List dependencies for a project or task
*   - Trigger recalculation after any change
*
* Reuses (does NOT duplicate):
*   - Dependency Engine (Phase 4) — cycle detection, graph validation
*   - Project Scheduling Service — recalculation trigger
*
* Platform Service compliance:
*   - All operations scoped by company_id
*   - Audit trail for all mutations
*   - Validation before mutation
*/
/**
* Add a dependency between two tasks in a project.
* Validates the dependency, checks for cycles, and triggers schedule recalculation.
*
* @param db - D1 database connection
* @param companyId - Company isolation
* @param projectId - The project
* @param userId - Who is making the change
* @param input - Dependency details
* @returns Created dependency or error
*/
async function addProjectDependency(db, companyId, projectId, userId, input) {
	const { predecessor_task_id, successor_task_id, dependency_type, lag_days = 0 } = input;
	if (!predecessor_task_id || !successor_task_id) return {
		success: false,
		error: "Both predecessor_task_id and successor_task_id are required."
	};
	if (predecessor_task_id === successor_task_id) return {
		success: false,
		error: "A task cannot depend on itself."
	};
	if (![
		"FS",
		"SS",
		"FF",
		"SF"
	].includes(dependency_type)) return {
		success: false,
		error: `Invalid dependency_type: ${dependency_type}. Must be FS, SS, FF, or SF.`
	};
	if (lag_days < -365 || lag_days > 365) return {
		success: false,
		error: "Lag value must be between -365 and 365 days."
	};
	const predTask = await db.prepare(`SELECT id, task_name, task_code FROM project_tasks WHERE id = ? AND project_id = ? AND company_id = ?`).bind(predecessor_task_id, projectId, companyId).first();
	if (!predTask) return {
		success: false,
		error: "Predecessor task not found in this project."
	};
	const succTask = await db.prepare(`SELECT id, task_name, task_code FROM project_tasks WHERE id = ? AND project_id = ? AND company_id = ?`).bind(successor_task_id, projectId, companyId).first();
	if (!succTask) return {
		success: false,
		error: "Successor task not found in this project."
	};
	if (await db.prepare(`SELECT id FROM project_task_dependencies
     WHERE project_id = ? AND predecessor_task_id = ? AND successor_task_id = ? AND is_active = 1`).bind(projectId, predecessor_task_id, successor_task_id).first()) return {
		success: false,
		error: "This dependency already exists."
	};
	const cycleResult = await checkForCycles(db, companyId, projectId, predecessor_task_id, successor_task_id);
	if (!cycleResult.valid) return {
		success: false,
		error: cycleResult.error || "Adding this dependency would create a circular dependency."
	};
	const id = generateId$1();
	const nowStr = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	await db.prepare(`INSERT INTO project_task_dependencies
       (id, company_id, project_id, predecessor_task_id, successor_task_id, dependency_type, lag_days, is_active, created_by, updated_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`).bind(id, companyId, projectId, predecessor_task_id, successor_task_id, dependency_type, lag_days, userId, userId, nowStr, nowStr).run();
	await recalculateProjectSchedule(db, companyId, projectId, userId);
	return {
		success: true,
		data: {
			id,
			project_id: projectId,
			predecessor_task_id,
			successor_task_id,
			dependency_type,
			lag_days,
			is_active: 1,
			predecessor_name: predTask.task_name,
			successor_name: succTask.task_name,
			predecessor_code: predTask.task_code,
			successor_code: succTask.task_code,
			created_at: nowStr,
			updated_at: nowStr
		}
	};
}
/**
* Update an existing dependency (type or lag).
* Triggers schedule recalculation.
*
* @param db - D1 database connection
* @param companyId - Company isolation
* @param projectId - The project
* @param dependencyId - ID of the dependency to update
* @param userId - Who is making the change
* @param input - Fields to update
* @returns Updated dependency
*/
async function updateProjectDependency(db, companyId, projectId, dependencyId, userId, input) {
	const existing = await db.prepare(`SELECT d.*, p.task_name as pred_name, p.task_code as pred_code,
            s.task_name as succ_name, s.task_code as succ_code
     FROM project_task_dependencies d
     JOIN project_tasks p ON p.id = d.predecessor_task_id
     JOIN project_tasks s ON s.id = d.successor_task_id
     WHERE d.id = ? AND d.project_id = ? AND d.company_id = ? AND d.is_active = 1`).bind(dependencyId, projectId, companyId).first();
	if (!existing) return {
		success: false,
		error: "Dependency not found."
	};
	if (input.dependency_type && ![
		"FS",
		"SS",
		"FF",
		"SF"
	].includes(input.dependency_type)) return {
		success: false,
		error: `Invalid dependency_type: ${input.dependency_type}. Must be FS, SS, FF, or SF.`
	};
	if (input.lag_days !== void 0 && (input.lag_days < -365 || input.lag_days > 365)) return {
		success: false,
		error: "Lag value must be between -365 and 365 days."
	};
	const newType = input.dependency_type || existing.dependency_type;
	const newLag = input.lag_days !== void 0 ? input.lag_days : existing.lag_days;
	const nowStr = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	await db.prepare(`UPDATE project_task_dependencies SET dependency_type = ?, lag_days = ?, updated_by = ?, updated_at = ?
     WHERE id = ? AND company_id = ?`).bind(newType, newLag, userId, nowStr, dependencyId, companyId).run();
	await recalculateProjectSchedule(db, companyId, projectId, userId);
	return {
		success: true,
		data: {
			id: dependencyId,
			project_id: projectId,
			predecessor_task_id: existing.predecessor_task_id,
			successor_task_id: existing.successor_task_id,
			dependency_type: newType,
			lag_days: newLag,
			is_active: 1,
			predecessor_name: existing.pred_name,
			successor_name: existing.succ_name,
			predecessor_code: existing.pred_code,
			successor_code: existing.succ_code,
			created_at: existing.created_at,
			updated_at: nowStr
		}
	};
}
/**
* Remove (deactivate) a dependency. Uses soft-delete for audit trail.
* Triggers schedule recalculation.
*
* @param db - D1 database connection
* @param companyId - Company isolation
* @param projectId - The project
* @param dependencyId - ID of the dependency to remove
* @param userId - Who is making the change
* @returns Success/failure
*/
async function removeProjectDependency(db, companyId, projectId, dependencyId, userId) {
	if (!await db.prepare(`SELECT id FROM project_task_dependencies
     WHERE id = ? AND project_id = ? AND company_id = ? AND is_active = 1`).bind(dependencyId, projectId, companyId).first()) return {
		success: false,
		error: "Dependency not found or already removed."
	};
	const nowStr = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	await db.prepare(`UPDATE project_task_dependencies SET is_active = 0, updated_by = ?, updated_at = ?
     WHERE id = ? AND company_id = ?`).bind(userId, nowStr, dependencyId, companyId).run();
	await recalculateProjectSchedule(db, companyId, projectId, userId);
	return { success: true };
}
/**
* List all active dependencies for a project.
*
* @param db - D1 database connection
* @param companyId - Company isolation
* @param projectId - The project
* @returns List of dependencies with task names
*/
async function listProjectDependencies(db, companyId, projectId) {
	return {
		success: true,
		data: ((await db.prepare(`SELECT d.id, d.project_id, d.predecessor_task_id, d.successor_task_id,
            d.dependency_type, d.lag_days, d.is_active, d.created_at, d.updated_at,
            p.task_name as predecessor_name, p.task_code as predecessor_code,
            s.task_name as successor_name, s.task_code as successor_code
     FROM project_task_dependencies d
     JOIN project_tasks p ON p.id = d.predecessor_task_id
     JOIN project_tasks s ON s.id = d.successor_task_id
     WHERE d.project_id = ? AND d.company_id = ? AND d.is_active = 1
     ORDER BY p.sequence_no ASC`).bind(projectId, companyId).all()).results || []).map((row) => ({
			id: row.id,
			project_id: row.project_id,
			predecessor_task_id: row.predecessor_task_id,
			successor_task_id: row.successor_task_id,
			dependency_type: row.dependency_type,
			lag_days: row.lag_days,
			is_active: row.is_active,
			predecessor_name: row.predecessor_name,
			successor_name: row.successor_name,
			predecessor_code: row.predecessor_code,
			successor_code: row.successor_code,
			created_at: row.created_at,
			updated_at: row.updated_at
		}))
	};
}
/**
* Get dependencies for a specific task (as predecessor or successor).
*
* @param db - D1 database connection
* @param companyId - Company isolation
* @param projectId - The project
* @param taskId - The task
* @returns Predecessors and successors
*/
async function getTaskDependencies(db, companyId, projectId, taskId) {
	const rows = await db.prepare(`SELECT d.id, d.project_id, d.predecessor_task_id, d.successor_task_id,
            d.dependency_type, d.lag_days, d.is_active, d.created_at, d.updated_at,
            p.task_name as predecessor_name, p.task_code as predecessor_code,
            s.task_name as successor_name, s.task_code as successor_code
     FROM project_task_dependencies d
     JOIN project_tasks p ON p.id = d.predecessor_task_id
     JOIN project_tasks s ON s.id = d.successor_task_id
     WHERE d.project_id = ? AND d.company_id = ? AND d.is_active = 1
       AND (d.predecessor_task_id = ? OR d.successor_task_id = ?)
     ORDER BY p.sequence_no ASC`).bind(projectId, companyId, taskId, taskId).all();
	const predecessors = [];
	const successors = [];
	for (const row of rows.results || []) {
		const dep = {
			id: row.id,
			project_id: row.project_id,
			predecessor_task_id: row.predecessor_task_id,
			successor_task_id: row.successor_task_id,
			dependency_type: row.dependency_type,
			lag_days: row.lag_days,
			is_active: row.is_active,
			predecessor_name: row.predecessor_name,
			successor_name: row.successor_name,
			predecessor_code: row.predecessor_code,
			successor_code: row.successor_code,
			created_at: row.created_at,
			updated_at: row.updated_at
		};
		if (row.successor_task_id === taskId) predecessors.push(dep);
		if (row.predecessor_task_id === taskId) successors.push(dep);
	}
	return {
		success: true,
		data: {
			predecessors,
			successors
		}
	};
}
/**
* Check if adding a new edge would create a cycle in the dependency graph.
* Uses the Phase 4 Dependency Engine's graph utilities.
*/
async function checkForCycles(db, companyId, projectId, newPredecessorId, newSuccessorId) {
	const depRows = await db.prepare(`SELECT predecessor_task_id, successor_task_id, dependency_type, lag_days, id
     FROM project_task_dependencies
     WHERE project_id = ? AND company_id = ? AND is_active = 1`).bind(projectId, companyId).all();
	const sortResult = topologicalSort(buildGraphFromData(((await db.prepare(`SELECT id FROM project_tasks WHERE project_id = ? AND company_id = ?`).bind(projectId, companyId).all()).results || []).map((r) => r.id), [...(depRows.results || []).map((d) => ({
		id: d.id,
		company_id: companyId,
		project_template_id: projectId,
		predecessor_task_id: d.predecessor_task_id,
		successor_task_id: d.successor_task_id,
		dependency_type: d.dependency_type,
		lag_days: d.lag_days,
		is_active: 1,
		created_by: "",
		updated_by: "",
		created_at: "",
		updated_at: ""
	})), {
		id: "proposed",
		company_id: companyId,
		project_template_id: projectId,
		predecessor_task_id: newPredecessorId,
		successor_task_id: newSuccessorId,
		dependency_type: "FS",
		lag_days: 0,
		is_active: 1,
		created_by: "",
		updated_by: "",
		created_at: "",
		updated_at: ""
	}]));
	if (!sortResult.success) return {
		valid: false,
		error: `Adding this dependency would create a circular dependency: ${(sortResult.cycle || []).join(" → ")}`,
		cycle_path: sortResult.cycle
	};
	return { valid: true };
}
function generateId$1() {
	const bytes = crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(21));
	return Array.from(bytes).map((b) => b.toString(36)).join("").slice(0, 21);
}
//#endregion
//#region src/lib/project-instance/project-timeline-service.ts
/**
* Record a single timeline event.
*
* @param db - D1 database connection
* @param companyId - Company isolation
* @param input - Event details
* @returns The created event record
*/
async function recordTimelineEvent(db, companyId, input) {
	const id = generateId();
	const nowStr = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	const eventDataStr = input.event_data ? JSON.stringify(input.event_data) : null;
	await db.prepare(`INSERT INTO project_timeline_events
       (id, company_id, project_id, task_id, event_type, event_title, event_description, event_data, performed_by, performed_by_name, performed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(id, companyId, input.project_id, input.task_id || null, input.event_type, input.event_title, input.event_description || null, eventDataStr, input.performed_by, input.performed_by_name || null, nowStr).run();
	return {
		success: true,
		data: {
			id,
			project_id: input.project_id,
			task_id: input.task_id || null,
			event_type: input.event_type,
			event_title: input.event_title,
			event_description: input.event_description || null,
			event_data: input.event_data || null,
			performed_by: input.performed_by,
			performed_by_name: input.performed_by_name || null,
			performed_at: nowStr
		}
	};
}
/**
* List timeline events for a project with filtering and pagination.
*
* @param db - D1 database connection
* @param companyId - Company isolation
* @param projectId - The project
* @param options - Filtering and pagination options
* @returns Paginated list of timeline events
*/
async function listTimelineEvents(db, companyId, projectId, options = {}) {
	const page = options.page || 1;
	const perPage = options.per_page || 25;
	const offset = (page - 1) * perPage;
	let whereClause = "WHERE e.project_id = ? AND e.company_id = ?";
	const params = [projectId, companyId];
	if (options.event_type) if (Array.isArray(options.event_type)) {
		const placeholders = options.event_type.map(() => "?").join(",");
		whereClause += ` AND e.event_type IN (${placeholders})`;
		params.push(...options.event_type);
	} else {
		whereClause += " AND e.event_type = ?";
		params.push(options.event_type);
	}
	if (options.task_id) {
		whereClause += " AND e.task_id = ?";
		params.push(options.task_id);
	}
	if (options.from_date) {
		whereClause += " AND e.performed_at >= ?";
		params.push(options.from_date);
	}
	if (options.to_date) {
		whereClause += " AND e.performed_at <= ?";
		params.push(options.to_date + " 23:59:59");
	}
	if (options.performed_by) {
		whereClause += " AND e.performed_by = ?";
		params.push(options.performed_by);
	}
	const countQuery = `SELECT COUNT(*) as cnt FROM project_timeline_events e ${whereClause}`;
	const total = (await db.prepare(countQuery).bind(...params).first())?.cnt || 0;
	const dataQuery = `
    SELECT e.id, e.project_id, e.task_id, e.event_type, e.event_title,
           e.event_description, e.event_data, e.performed_by, e.performed_by_name, e.performed_at
    FROM project_timeline_events e
    ${whereClause}
    ORDER BY e.performed_at DESC
    LIMIT ? OFFSET ?
  `;
	return {
		success: true,
		data: {
			items: ((await db.prepare(dataQuery).bind(...params, perPage, offset).all()).results || []).map((row) => ({
				id: row.id,
				project_id: row.project_id,
				task_id: row.task_id,
				event_type: row.event_type,
				event_title: row.event_title,
				event_description: row.event_description,
				event_data: row.event_data ? JSON.parse(row.event_data) : null,
				performed_by: row.performed_by,
				performed_by_name: row.performed_by_name,
				performed_at: row.performed_at
			})),
			total,
			page,
			per_page: perPage,
			total_pages: Math.ceil(total / perPage)
		}
	};
}
/**
* Get activity-level timeline (events for a specific task).
*
* @param db - D1 database connection
* @param companyId - Company isolation
* @param projectId - The project
* @param taskId - The specific task
* @param limit - Maximum events to return (default 50)
* @returns Task-level events in chronological order
*/
async function getActivityTimeline(db, companyId, projectId, taskId, limit = 50) {
	return {
		success: true,
		data: ((await db.prepare(`SELECT id, project_id, task_id, event_type, event_title,
            event_description, event_data, performed_by, performed_by_name, performed_at
     FROM project_timeline_events
     WHERE project_id = ? AND company_id = ? AND task_id = ?
     ORDER BY performed_at DESC
     LIMIT ?`).bind(projectId, companyId, taskId, limit).all()).results || []).map((row) => ({
			id: row.id,
			project_id: row.project_id,
			task_id: row.task_id,
			event_type: row.event_type,
			event_title: row.event_title,
			event_description: row.event_description,
			event_data: row.event_data ? JSON.parse(row.event_data) : null,
			performed_by: row.performed_by,
			performed_by_name: row.performed_by_name,
			performed_at: row.performed_at
		}))
	};
}
/**
* Get event counts by type for a project (for summary/dashboard).
*
* @param db - D1 database connection
* @param companyId - Company isolation
* @param projectId - The project
* @returns Event count per type
*/
async function getTimelineEventCounts(db, companyId, projectId) {
	const rows = await db.prepare(`SELECT event_type, COUNT(*) as cnt
     FROM project_timeline_events
     WHERE project_id = ? AND company_id = ?
     GROUP BY event_type`).bind(projectId, companyId).all();
	const counts = {};
	for (const row of rows.results || []) counts[row.event_type] = row.cnt;
	return {
		success: true,
		data: counts
	};
}
/**
* Record a schedule recalculation event.
*/
async function recordScheduleEvent(db, companyId, projectId, userId, userName, data) {
	await recordTimelineEvent(db, companyId, {
		project_id: projectId,
		event_type: "schedule_recalculated",
		event_title: `Schedule recalculated (v${data.version})`,
		event_description: `${data.tasks_updated} tasks updated. Triggered by: ${data.trigger}`,
		event_data: data,
		performed_by: userId,
		performed_by_name: userName
	});
}
/**
* Record a dependency change event.
*/
async function recordDependencyEvent(db, companyId, projectId, userId, userName, action, data) {
	await recordTimelineEvent(db, companyId, {
		project_id: projectId,
		event_type: action,
		event_title: {
			dependency_added: `Dependency added: ${data.predecessor_name} → ${data.successor_name}`,
			dependency_removed: `Dependency removed: ${data.predecessor_name} → ${data.successor_name}`,
			dependency_updated: `Dependency updated: ${data.predecessor_name} → ${data.successor_name}`
		}[action],
		event_description: `Type: ${data.type}${data.lag ? `, Lag: ${data.lag} days` : ""}`,
		event_data: data,
		performed_by: userId,
		performed_by_name: userName
	});
}
function generateId() {
	const bytes = crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(21));
	return Array.from(bytes).map((b) => b.toString(36)).join("").slice(0, 21);
}
//#endregion
//#region src/pages/workspace/api/project-scheduling.ts
/**
* Project Scheduling & Timeline — REST API Endpoint
*
* Phase 7.4: Timeline, Scheduling, Dependencies, Milestones, and Critical Path
*
* Unified endpoint for all Phase 7.4 operations:
*
* GET Endpoints:
*   ?project_id=<id>&schedule_summary=true    — Schedule summary (for dashboard)
*   ?project_id=<id>&critical_path=true       — Critical path activities
*   ?project_id=<id>&timeline_data=true       — Full timeline/Gantt data
*   ?project_id=<id>&timeline_events=true     — Timeline event history (paginated)
*   ?project_id=<id>&dependencies=true        — List all dependencies
*   ?task_id=<id>&task_dependencies=true      — Dependencies for a specific task
*   ?task_id=<id>&activity_timeline=true      — Activity-level timeline events
*   ?project_id=<id>&event_counts=true        — Event type counts
*
* POST Endpoints (action-based):
*   { action: "recalculate", project_id, new_start_date? }
*   { action: "add_dependency", project_id, predecessor_task_id, successor_task_id, dependency_type, lag_days? }
*   { action: "update_dependency", project_id, dependency_id, dependency_type?, lag_days? }
*   { action: "remove_dependency", project_id, dependency_id }
*
* All operations scoped by company_id.
* GET requires 'projects' view permission.
* POST requires 'projects' edit permission.
*/
var project_scheduling_exports = /* @__PURE__ */ __exportAll({
	GET: () => GET,
	POST: () => POST,
	prerender: () => false
});
var json = (data, status = 200) => new Response(JSON.stringify(data), {
	status,
	headers: { "Content-Type": "application/json" }
});
var GET = async ({ locals, url }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	const can = locals.can;
	if (!can("projects", "view")) return json({ error: "Forbidden. Insufficient permissions." }, 403);
	const db = env.DB;
	const companyId = user.company_id;
	const projectId = url.searchParams.get("project_id");
	const taskId = url.searchParams.get("task_id");
	if (taskId) {
		const task = await db.prepare(`SELECT project_id FROM project_tasks WHERE id = ? AND company_id = ?`).bind(taskId, companyId).first();
		if (!task) return json({
			success: false,
			error: "Task not found"
		}, 404);
		const resolvedProjectId = task.project_id;
		if (url.searchParams.get("task_dependencies") === "true") {
			const result = await getTaskDependencies(db, companyId, resolvedProjectId, taskId);
			if (!result.success) return json({
				success: false,
				error: result.error
			}, 500);
			return json({
				success: true,
				data: result.data
			});
		}
		if (url.searchParams.get("activity_timeline") === "true") {
			const result = await getActivityTimeline(db, companyId, resolvedProjectId, taskId, parseInt(url.searchParams.get("limit") || "50", 10));
			if (!result.success) return json({
				success: false,
				error: result.error
			}, 500);
			return json({
				success: true,
				data: result.data
			});
		}
		return json({
			success: false,
			error: "Invalid task query. Use task_dependencies=true or activity_timeline=true"
		}, 400);
	}
	if (!projectId) return json({
		success: false,
		error: "Missing required parameter: project_id or task_id"
	}, 400);
	if (!await db.prepare(`SELECT id FROM projects WHERE id = ? AND company_id = ?`).bind(projectId, companyId).first()) return json({
		success: false,
		error: "Project not found"
	}, 404);
	if (url.searchParams.get("schedule_summary") === "true") {
		const result = await getProjectScheduleSummary(db, companyId, projectId);
		if (!result.success) return json({
			success: false,
			error: result.error
		}, 500);
		return json({
			success: true,
			data: result.data
		});
	}
	if (url.searchParams.get("critical_path") === "true") {
		const result = await getProjectCriticalPath(db, companyId, projectId);
		if (!result.success) return json({
			success: false,
			error: result.error
		}, 500);
		return json({
			success: true,
			data: result.data
		});
	}
	if (url.searchParams.get("timeline_data") === "true") {
		const result = await getProjectTimelineData(db, companyId, projectId);
		if (!result.success) return json({
			success: false,
			error: result.error
		}, 500);
		return json({
			success: true,
			data: result.data
		});
	}
	if (url.searchParams.get("timeline_events") === "true") {
		const options = {};
		const eventType = url.searchParams.get("event_type");
		if (eventType) if (eventType.includes(",")) options.event_type = eventType.split(",");
		else options.event_type = eventType;
		const fromDate = url.searchParams.get("from_date");
		if (fromDate) options.from_date = fromDate;
		const toDate = url.searchParams.get("to_date");
		if (toDate) options.to_date = toDate;
		const performedBy = url.searchParams.get("performed_by");
		if (performedBy) options.performed_by = performedBy;
		const page = url.searchParams.get("page");
		if (page) options.page = parseInt(page, 10);
		const perPage = url.searchParams.get("per_page");
		if (perPage) options.per_page = parseInt(perPage, 10);
		const result = await listTimelineEvents(db, companyId, projectId, options);
		if (!result.success) return json({
			success: false,
			error: result.error
		}, 500);
		return json({
			success: true,
			data: result.data
		});
	}
	if (url.searchParams.get("dependencies") === "true") {
		const result = await listProjectDependencies(db, companyId, projectId);
		if (!result.success) return json({
			success: false,
			error: result.error
		}, 500);
		return json({
			success: true,
			data: result.data
		});
	}
	if (url.searchParams.get("event_counts") === "true") {
		const result = await getTimelineEventCounts(db, companyId, projectId);
		if (!result.success) return json({
			success: false,
			error: result.error
		}, 500);
		return json({
			success: true,
			data: result.data
		});
	}
	return json({
		success: false,
		error: "Invalid query. Use: schedule_summary, critical_path, timeline_data, timeline_events, dependencies, or event_counts"
	}, 400);
};
var POST = async ({ locals, request }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	const can = locals.can;
	if (!can("projects", "edit")) return json({ error: "Forbidden. Requires edit permission." }, 403);
	const db = env.DB;
	const companyId = user.company_id;
	const userId = user.id;
	const userName = user.name || user.email || "";
	let body;
	try {
		body = await request.json();
	} catch {
		return json({
			success: false,
			error: "Invalid JSON body"
		}, 400);
	}
	const { action, project_id } = body;
	if (!action) return json({
		success: false,
		error: "Missing \"action\" field."
	}, 400);
	if (!project_id) return json({
		success: false,
		error: "Missing \"project_id\" field."
	}, 400);
	if (!await db.prepare(`SELECT id, status FROM projects WHERE id = ? AND company_id = ?`).bind(project_id, companyId).first()) return json({
		success: false,
		error: "Project not found"
	}, 404);
	switch (action) {
		case "recalculate": {
			const result = await recalculateProjectSchedule(db, companyId, project_id, userId, {
				new_start_date: body.new_start_date || void 0,
				force: body.force || false
			});
			if (!result.success) return json({
				success: false,
				error: result.error
			}, 400);
			await recordScheduleEvent(db, companyId, project_id, userId, userName, {
				version: result.data.schedule_version,
				tasks_updated: result.data.tasks_updated,
				trigger: body.new_start_date ? "start_date_change" : "manual_recalculation"
			});
			return json({
				success: true,
				data: result.data
			});
		}
		case "add_dependency": {
			const { predecessor_task_id, successor_task_id, dependency_type, lag_days } = body;
			if (!predecessor_task_id || !successor_task_id || !dependency_type) return json({
				success: false,
				error: "Missing fields: predecessor_task_id, successor_task_id, dependency_type"
			}, 400);
			const result = await addProjectDependency(db, companyId, project_id, userId, {
				predecessor_task_id,
				successor_task_id,
				dependency_type,
				lag_days: lag_days || 0
			});
			if (!result.success) return json({
				success: false,
				error: result.error
			}, 400);
			await recordDependencyEvent(db, companyId, project_id, userId, userName, "dependency_added", {
				predecessor_name: result.data.predecessor_name || predecessor_task_id,
				successor_name: result.data.successor_name || successor_task_id,
				type: dependency_type,
				lag: lag_days
			});
			return json({
				success: true,
				data: result.data
			}, 201);
		}
		case "update_dependency": {
			const { dependency_id, dependency_type, lag_days } = body;
			if (!dependency_id) return json({
				success: false,
				error: "Missing field: dependency_id"
			}, 400);
			const result = await updateProjectDependency(db, companyId, project_id, dependency_id, userId, {
				dependency_type,
				lag_days
			});
			if (!result.success) return json({
				success: false,
				error: result.error
			}, 400);
			await recordDependencyEvent(db, companyId, project_id, userId, userName, "dependency_updated", {
				predecessor_name: result.data.predecessor_name || "",
				successor_name: result.data.successor_name || "",
				type: result.data.dependency_type,
				lag: result.data.lag_days
			});
			return json({
				success: true,
				data: result.data
			});
		}
		case "remove_dependency": {
			const { dependency_id } = body;
			if (!dependency_id) return json({
				success: false,
				error: "Missing field: dependency_id"
			}, 400);
			const depDetail = await db.prepare(`SELECT d.dependency_type, d.lag_days,
                p.task_name as pred_name, s.task_name as succ_name
         FROM project_task_dependencies d
         JOIN project_tasks p ON p.id = d.predecessor_task_id
         JOIN project_tasks s ON s.id = d.successor_task_id
         WHERE d.id = ? AND d.company_id = ?`).bind(dependency_id, companyId).first();
			const result = await removeProjectDependency(db, companyId, project_id, dependency_id, userId);
			if (!result.success) return json({
				success: false,
				error: result.error
			}, 400);
			if (depDetail) await recordDependencyEvent(db, companyId, project_id, userId, userName, "dependency_removed", {
				predecessor_name: depDetail.pred_name,
				successor_name: depDetail.succ_name,
				type: depDetail.dependency_type,
				lag: depDetail.lag_days
			});
			return json({ success: true });
		}
		case "update_duration": {
			const { task_id, duration } = body;
			if (!task_id) return json({
				success: false,
				error: "Missing field: task_id"
			}, 400);
			if (duration === void 0 || duration === null || duration < 0) return json({
				success: false,
				error: "Duration must be a non-negative integer."
			}, 400);
			if (duration > 3650) return json({
				success: false,
				error: "Duration cannot exceed 3650 working days."
			}, 400);
			const task = await db.prepare(`SELECT id, task_name FROM project_tasks WHERE id = ? AND project_id = ? AND company_id = ?`).bind(task_id, project_id, companyId).first();
			if (!task) return json({
				success: false,
				error: "Task not found in this project."
			}, 400);
			const nowStr = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
			await db.prepare(`UPDATE project_tasks SET estimated_duration_days = ?, updated_by = ?, updated_at = ?
         WHERE id = ? AND company_id = ?`).bind(duration, userId, nowStr, task_id, companyId).run();
			const result = await recalculateProjectSchedule(db, companyId, project_id, userId);
			if (!result.success) return json({
				success: false,
				error: result.error
			}, 400);
			await recordScheduleEvent(db, companyId, project_id, userId, userName, {
				version: result.data.schedule_version,
				tasks_updated: result.data.tasks_updated,
				trigger: `duration_change (${task.task_name}: ${duration}d)`
			});
			return json({
				success: true,
				data: result.data
			});
		}
		default: return json({
			success: false,
			error: `Unknown action: ${action}. Supported: recalculate, add_dependency, update_dependency, remove_dependency, update_duration`
		}, 400);
	}
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/project-scheduling@_@ts
var page = () => project_scheduling_exports;
//#endregion
export { page };
