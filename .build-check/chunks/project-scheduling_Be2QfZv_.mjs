globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { i as topologicalSort, t as buildGraphFromData } from "./dependency-graph_CprdKplO.mjs";
import { i as recalculateProjectSchedule, n as getProjectScheduleSummary, r as getProjectTimelineData, t as getProjectCriticalPath } from "./project-scheduling-service_DLv-qRl5.mjs";
import { a as recordScheduleEvent, i as recordDependencyEvent, n as getTimelineEventCounts, r as listTimelineEvents, t as getActivityTimeline } from "./project-timeline-service_CdJDxVMQ.mjs";
import { env } from "cloudflare:workers";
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
	const id = generateId();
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
