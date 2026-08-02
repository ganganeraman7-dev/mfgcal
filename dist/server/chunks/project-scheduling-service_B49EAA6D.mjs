globalThis.process ??= {};
globalThis.process.env ??= {};
import { i as generateSchedule } from "./scheduling-engine_CxzPH2bn.mjs";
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
/**
* Record a task status change event.
*/
async function recordTaskStatusEvent(db, companyId, projectId, taskId, userId, userName, data) {
	let eventType = "task_status_changed";
	if (data.to_status === "in_progress") eventType = "task_started";
	if (data.to_status === "completed") eventType = "task_completed";
	if (data.to_status === "blocked") eventType = "task_blocked";
	await recordTimelineEvent(db, companyId, {
		project_id: projectId,
		task_id: taskId,
		event_type: eventType,
		event_title: `${data.task_name}: ${data.from_status} → ${data.to_status}`,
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
export { getActivityTimeline as a, recordDependencyEvent as c, recordTimelineEvent as d, recalculateProjectSchedule as i, recordScheduleEvent as l, getProjectScheduleSummary as n, getTimelineEventCounts as o, getProjectTimelineData as r, listTimelineEvents as s, getProjectCriticalPath as t, recordTaskStatusEvent as u };
