globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { u as isOwnerOrAdmin } from "./rbac_CXsJaLWw.mjs";
import { t as authorizeActivityExecution } from "./activity-authorization_DhWtuHd4.mjs";
import { a as reassignActivity, i as getUnassignedActivities, n as getAssignmentHistory, r as getAssignmentSummary } from "./activity-ownership-service_BoswOCrJ.mjs";
import { a as recordActivityDates, c as updateActivityStatus, i as listActivities, l as validateActivityOperation, n as getActivityDetail, o as updateActivityAssignment, r as getAllowedTransitions, s as updateActivityProgress, t as getActivitiesSummary } from "./activity-execution-service_Ct4EjF-V.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/api/project-activities.ts
/**
* Project Activities — REST API Endpoint
*
* Phase 7.2: Project Activities & Execution
* Enhanced: Activity Ownership (prerequisite for Phase 7.4)
*
* GET Endpoints:
*   ?project_id=<id>                          — List activities (with filter/sort/page params)
*   ?project_id=<id>&summary=true             — Activities summary stats
*   ?project_id=<id>&assignment_summary=true  — Assignment ownership summary
*   ?project_id=<id>&unassigned=true          — Get unassigned activities
*   ?task_id=<id>                             — Single activity detail
*   ?task_id=<id>&history=true                — Assignment history for a task
*
* POST Endpoints (action-based):
*   { action: "update_status", task_id, new_status, notes? }
*   { action: "update_progress", task_id, progress_percentage }
*   { action: "update_assignment", task_id, assigned_department?, assigned_user_id? }
*   { action: "record_dates", task_id, actual_start?, actual_finish? }
*   { action: "reassign_activity", task_id, new_department_id?, new_user_id?, reason? }
*
* All operations scoped by company_id.
* Requires 'projects' view/edit permission.
*/
var project_activities_exports = /* @__PURE__ */ __exportAll({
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
	const taskId = url.searchParams.get("task_id");
	if (taskId) {
		if (url.searchParams.get("history") === "true") {
			const result = await getAssignmentHistory(db, companyId, taskId);
			if (!result.success) return json({
				success: false,
				error: result.error
			}, 500);
			return json({
				success: true,
				data: result.data
			});
		}
		const result = await getActivityDetail(db, companyId, taskId);
		if (!result.success) return json({
			success: false,
			error: result.error
		}, 404);
		return json({
			success: true,
			data: result.data
		});
	}
	const projectId = url.searchParams.get("project_id");
	if (!projectId) return json({
		success: false,
		error: "Missing required parameter: project_id or task_id"
	}, 400);
	if (!await db.prepare(`SELECT id FROM projects WHERE id = ? AND company_id = ?`).bind(projectId, companyId).first()) return json({
		success: false,
		error: "Project not found"
	}, 404);
	if (url.searchParams.get("assignment_summary") === "true") {
		const result = await getAssignmentSummary(db, companyId, projectId);
		if (!result.success) return json({
			success: false,
			error: result.error
		}, 500);
		return json({
			success: true,
			data: result.data
		});
	}
	if (url.searchParams.get("unassigned") === "true") {
		const result = await getUnassignedActivities(db, companyId, projectId);
		if (!result.success) return json({
			success: false,
			error: result.error
		}, 500);
		return json({
			success: true,
			data: result.data
		});
	}
	if (url.searchParams.get("summary") === "true") {
		const result = await getActivitiesSummary(db, companyId, projectId);
		if (!result.success) return json({
			success: false,
			error: result.error
		}, 500);
		return json({
			success: true,
			data: result.data
		});
	}
	const result = await listActivities(db, companyId, {
		project_id: projectId,
		status: url.searchParams.get("status") || void 0,
		priority: url.searchParams.get("priority") || void 0,
		assigned_department: url.searchParams.get("assigned_department") || void 0,
		assigned_user_id: url.searchParams.get("assigned_user_id") || void 0,
		is_critical: url.searchParams.get("is_critical") === "true" ? true : url.searchParams.get("is_critical") === "false" ? false : void 0,
		is_overdue: url.searchParams.get("is_overdue") === "true" ? true : void 0,
		search: url.searchParams.get("search") || void 0,
		sort_by: url.searchParams.get("sort_by") || void 0,
		sort_dir: url.searchParams.get("sort_dir") === "desc" ? "desc" : url.searchParams.get("sort_dir") === "asc" ? "asc" : void 0,
		page: url.searchParams.get("page") ? parseInt(url.searchParams.get("page"), 10) : void 0,
		per_page: url.searchParams.get("per_page") ? parseInt(url.searchParams.get("per_page"), 10) : void 0
	});
	if (!result.success) return json({
		success: false,
		error: result.error
	}, 500);
	return json({
		success: true,
		data: result.data
	});
};
var POST = async ({ locals, request }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	const can = locals.can;
	const db = env.DB;
	const companyId = user.company_id;
	const userId = user.id;
	let body;
	try {
		body = await request.json();
	} catch {
		return json({
			success: false,
			error: "Invalid JSON body"
		}, 400);
	}
	const { action } = body;
	if (!action) return json({
		success: false,
		error: "Missing required field: action"
	}, 400);
	try {
		switch (action) {
			case "update_status": {
				const errors = validateActivityOperation("status", body);
				if (errors.length > 0) return json({
					success: false,
					errors
				}, 400);
				const authResult = await authorizeActivityExecution(db, user, body.task_id);
				if (authResult === null) return json({
					success: false,
					error: "Activity not found"
				}, 404);
				if (!authResult.authorized) return json({
					success: false,
					error: authResult.reason
				}, 403);
				const result = await updateActivityStatus(db, companyId, userId, {
					task_id: body.task_id,
					new_status: body.new_status,
					notes: body.notes
				});
				if (!result.success) {
					if ("code" in result && result.code === "DEPENDENCY_BLOCKED") return json(result, 409);
					return json({
						success: false,
						error: result.error
					}, 400);
				}
				return json({
					success: true,
					data: result.data
				});
			}
			case "update_progress": {
				const errors = validateActivityOperation("progress", body);
				if (errors.length > 0) return json({
					success: false,
					errors
				}, 400);
				const authResult = await authorizeActivityExecution(db, user, body.task_id);
				if (authResult === null) return json({
					success: false,
					error: "Activity not found"
				}, 404);
				if (!authResult.authorized) return json({
					success: false,
					error: authResult.reason
				}, 403);
				const result = await updateActivityProgress(db, companyId, userId, {
					task_id: body.task_id,
					progress_percentage: body.progress_percentage
				});
				if (!result.success) {
					if ("code" in result && result.code === "DEPENDENCY_BLOCKED") return json(result, 409);
					return json({
						success: false,
						error: result.error
					}, 400);
				}
				return json({
					success: true,
					data: result.data
				});
			}
			case "update_assignment": {
				if (!can("projects", "edit")) return json({ error: "Forbidden. Insufficient permissions to edit projects." }, 403);
				const errors = validateActivityOperation("assignment", body);
				if (errors.length > 0) return json({
					success: false,
					errors
				}, 400);
				if (body.assigned_user_id !== void 0) {
					if (!isOwnerOrAdmin(user.access_type || user.role)) return json({
						success: false,
						error: "Only Project Managers and Administrators may change activity assignments."
					}, 403);
				}
				const result = await updateActivityAssignment(db, companyId, userId, {
					task_id: body.task_id,
					assigned_department: body.assigned_department,
					assigned_department_id: body.assigned_department_id,
					assigned_user_id: body.assigned_user_id
				});
				if (!result.success) return json({
					success: false,
					error: result.error
				}, 400);
				return json({
					success: true,
					data: result.data
				});
			}
			case "record_dates": {
				const errors = validateActivityOperation("dates", body);
				if (errors.length > 0) return json({
					success: false,
					errors
				}, 400);
				const authResult = await authorizeActivityExecution(db, user, body.task_id);
				if (authResult === null) return json({
					success: false,
					error: "Activity not found"
				}, 404);
				if (!authResult.authorized) return json({
					success: false,
					error: authResult.reason
				}, 403);
				const result = await recordActivityDates(db, companyId, userId, {
					task_id: body.task_id,
					actual_start: body.actual_start,
					actual_finish: body.actual_finish
				});
				if (!result.success) return json({
					success: false,
					error: result.error
				}, 400);
				return json({
					success: true,
					data: result.data
				});
			}
			case "get_transitions": {
				if (!can("projects", "view")) return json({ error: "Forbidden." }, 403);
				if (!body.current_status) return json({
					success: false,
					error: "Missing required field: current_status"
				}, 400);
				const transitions = getAllowedTransitions(body.current_status);
				return json({
					success: true,
					data: {
						current_status: body.current_status,
						allowed_transitions: transitions
					}
				});
			}
			case "reassign_activity": {
				if (!can("projects", "edit")) return json({ error: "Forbidden. Insufficient permissions to edit projects." }, 403);
				if (!isOwnerOrAdmin(user.access_type || user.role)) return json({
					success: false,
					error: "Only Project Managers and Administrators may reassign activities."
				}, 403);
				if (!body.task_id) return json({
					success: false,
					error: "Missing required field: task_id"
				}, 400);
				if (!body.new_department_id && !body.new_user_id) return json({
					success: false,
					error: "At least one of new_department_id or new_user_id is required."
				}, 400);
				const result = await reassignActivity(db, companyId, {
					task_id: body.task_id,
					new_department_id: body.new_department_id ?? void 0,
					new_user_id: body.new_user_id ?? void 0,
					reason: body.reason || void 0,
					performed_by: userId
				});
				if (!result.success) return json({
					success: false,
					error: result.error
				}, 400);
				return json({
					success: true,
					data: result.data
				});
			}
			default: return json({
				success: false,
				error: `Unknown action: ${action}`
			}, 400);
		}
	} catch (err) {
		console.error("[ProjectActivities POST] Unhandled error:", err?.message || err, err?.stack || "");
		return json({
			success: false,
			error: `[DEBUG] ${err?.message || "unknown"}`
		}, 500);
	}
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/project-activities@_@ts
var page = () => project_activities_exports;
//#endregion
export { page };
