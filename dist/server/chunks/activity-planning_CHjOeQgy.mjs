globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { a as getActivityHierarchy, i as editActivitySchedule, n as calculateParentRollup, o as reorderActivity, r as createManualActivity, s as updateParentRollup, t as archiveActivity } from "./activity-planning-service_D1peyPBp.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/api/activity-planning.ts
/**
* Activity Planning — REST API Endpoint
*
* Pre-Phase 7.6 Enhancement: Project Activity Planning & Schedule Management
*
* GET Endpoints:
*   ?project_id=<id>&hierarchy=true          — Get hierarchical activity tree
*   ?project_id=<id>&parent_rollup=<task_id> — Get parent rollup calculation
*
* POST Endpoints (action-based):
*   { action: "edit_schedule", project_id, task_id, planned_start?, planned_finish?, estimated_duration_days? }
*   { action: "create_activity", project_id, task_name, ... }
*   { action: "create_subactivity", project_id, parent_task_id, task_name, ... }
*   { action: "reorder", project_id, task_id, new_sort_order, new_parent_task_id? }
*   { action: "archive_activity", project_id, task_id, force? }
*   { action: "update_parent_rollup", project_id, parent_task_id }
*
* All operations scoped by company_id.
* Schedule editing requires 'projects.edit' permission.
* Activity creation requires 'projects.edit' permission.
*/
var activity_planning_exports = /* @__PURE__ */ __exportAll({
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
	if (!projectId) return json({ error: "project_id is required." }, 400);
	if (url.searchParams.get("hierarchy") === "true") {
		const result = await getActivityHierarchy(db, companyId, projectId);
		if (!result.success) return json({
			success: false,
			error: result.error
		}, 500);
		return json({
			success: true,
			data: result.data
		});
	}
	const parentRollupId = url.searchParams.get("parent_rollup");
	if (parentRollupId) {
		const result = await calculateParentRollup(db, companyId, projectId, parentRollupId);
		if (!result.success) return json({
			success: false,
			error: result.error
		}, 500);
		return json({
			success: true,
			data: result.data
		});
	}
	return json({ error: "Invalid GET request. Use hierarchy=true or parent_rollup=<task_id>." }, 400);
};
var POST = async ({ locals, request }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	const can = locals.can;
	if (!can("projects", "edit")) return json({ error: "Forbidden. Schedule management requires edit permission." }, 403);
	const db = env.DB;
	const companyId = user.company_id;
	let body;
	try {
		body = await request.json();
	} catch {
		return json({ error: "Invalid JSON body." }, 400);
	}
	const { action, project_id } = body;
	if (!action) return json({ error: "action is required." }, 400);
	if (!project_id) return json({ error: "project_id is required." }, 400);
	const userId = user.id;
	try {
		switch (action) {
			case "edit_schedule": {
				const { task_id, planned_start, planned_finish, estimated_duration_days } = body;
				if (!task_id) return json({ error: "task_id is required." }, 400);
				const result = await editActivitySchedule(db, companyId, project_id, userId, {
					task_id,
					planned_start,
					planned_finish,
					estimated_duration_days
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
			case "create_activity":
			case "create_subactivity": {
				const { task_name, task_code, description, category, parent_task_id, assigned_department_id, assigned_department, assigned_user_id, priority, estimated_duration_days, planned_start, planned_finish, is_required, is_milestone, predecessor_task_id, dependency_type } = body;
				if (!task_name) return json({ error: "task_name is required." }, 400);
				if (action === "create_subactivity" && !parent_task_id) return json({ error: "parent_task_id is required for create_subactivity." }, 400);
				const result = await createManualActivity(db, companyId, project_id, userId, {
					project_id,
					task_name,
					task_code,
					description,
					category,
					parent_task_id: parent_task_id || null,
					assigned_department_id,
					assigned_department,
					assigned_user_id,
					priority,
					estimated_duration_days,
					planned_start,
					planned_finish,
					is_required,
					is_milestone,
					predecessor_task_id,
					dependency_type
				});
				if (!result.success) return json({
					success: false,
					error: result.error
				}, 400);
				return json({
					success: true,
					data: result.data
				}, 201);
			}
			case "reorder": {
				const { task_id, new_sort_order, new_parent_task_id } = body;
				if (!task_id) return json({ error: "task_id is required." }, 400);
				if (new_sort_order === void 0 || new_sort_order === null) return json({ error: "new_sort_order is required." }, 400);
				const result = await reorderActivity(db, companyId, project_id, userId, {
					task_id,
					new_sort_order,
					new_parent_task_id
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
			case "archive_activity": {
				const { task_id, force } = body;
				if (!task_id) return json({ error: "task_id is required." }, 400);
				const result = await archiveActivity(db, companyId, project_id, userId, task_id, force === true);
				if (!result.success) return json({
					success: false,
					error: result.error
				}, 400);
				return json({
					success: true,
					data: result.data
				});
			}
			case "update_parent_rollup": {
				const { parent_task_id } = body;
				if (!parent_task_id) return json({ error: "parent_task_id is required." }, 400);
				const result = await updateParentRollup(db, companyId, project_id, parent_task_id, userId);
				if (!result.success) return json({
					success: false,
					error: result.error
				}, 400);
				return json({
					success: true,
					data: result.data
				});
			}
			default: return json({ error: `Unknown action: ${action}` }, 400);
		}
	} catch (err) {
		console.error(`[activity-planning] action=${action} error:`, err?.message || err);
		return json({
			success: false,
			error: err?.message || "Internal server error."
		}, 500);
	}
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/activity-planning@_@ts
var page = () => activity_planning_exports;
//#endregion
export { page };
