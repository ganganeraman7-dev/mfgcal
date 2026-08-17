globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { c as isOwnerOrAdmin } from "./rbac_DWywGumT.mjs";
import { o as repairProjectOwnership, s as validatePreExecutionOwnership, t as autoAssignActivities } from "./activity-ownership-service_BoswOCrJ.mjs";
import { a as previewProjectGeneration, i as listProjects, n as getGenerationSummary, o as regenerateSchedule, r as getProject, s as validateTemplate, t as createProjectFromTemplate } from "./project-instance-service_DwCD-9Ze.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/api/project-instances.ts
/**
* Project Instances — REST API Endpoint
*
* Phase 6: Project Instance Generator API
*
* Endpoints:
*   GET  — Get project by ID, list projects, get generation summary
*   POST — Create project from template, preview, validate, regenerate schedule
*
* All operations require admin permissions.
* Company-scoped — all queries isolated by company_id.
*/
var project_instances_exports = /* @__PURE__ */ __exportAll({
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
	if (!isOwnerOrAdmin(user.access_type || user.role)) return json({ error: "Forbidden. Admin access required." }, 403);
	const db = env.DB;
	const companyId = user.company_id;
	const projectId = url.searchParams.get("id");
	if (projectId) {
		const result = await getProject(db, companyId, projectId);
		if (!result.success) return json({
			success: false,
			error: result.error
		}, 404);
		return json({
			success: true,
			data: result.data
		});
	}
	const summaryId = url.searchParams.get("summary");
	if (summaryId) {
		const result = await getGenerationSummary(db, companyId, summaryId);
		if (!result.success) return json({
			success: false,
			error: result.error
		}, 404);
		return json({
			success: true,
			data: result.data
		});
	}
	const options = {};
	const search = url.searchParams.get("search") || url.searchParams.get("q");
	if (search) options.search = search;
	const status = url.searchParams.get("status");
	if (status) options.status = status;
	const calendarId = url.searchParams.get("calendar_id");
	if (calendarId) options.calendar_id = calendarId;
	const templateId = url.searchParams.get("template_id");
	if (templateId) options.template_id = templateId;
	const sortBy = url.searchParams.get("sort_by");
	if (sortBy) options.sort_by = sortBy;
	const sortDir = url.searchParams.get("sort_dir");
	if (sortDir === "asc" || sortDir === "desc") options.sort_dir = sortDir;
	const page = url.searchParams.get("page");
	if (page) options.page = parseInt(page, 10);
	const perPage = url.searchParams.get("per_page");
	if (perPage) options.per_page = parseInt(perPage, 10);
	return json({
		success: true,
		data: (await listProjects(db, companyId, options)).data
	});
};
var POST = async ({ locals, url, request }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	if (!isOwnerOrAdmin(user.access_type || user.role)) return json({ error: "Forbidden. Admin access required." }, 403);
	const db = env.DB;
	const companyId = user.company_id;
	const userId = user.id;
	const userEmail = user.email || "";
	let body;
	try {
		body = await request.json();
	} catch {
		return json({
			success: false,
			error: "Invalid JSON body"
		}, 400);
	}
	const action = body.action;
	if (!action || action === "create") {
		const { template_id, project_name, description, calendar_id, start_date, deadline } = body;
		if (!template_id || !project_name || !calendar_id || !start_date) return json({
			success: false,
			error: "Missing required fields: template_id, project_name, calendar_id, start_date"
		}, 400);
		const result = await createProjectFromTemplate(db, companyId, userId, userEmail, {
			template_id,
			project_name: project_name.trim(),
			description: description || null,
			calendar_id,
			start_date,
			deadline: deadline || null
		});
		if (!result.success) return json({
			success: false,
			error: result.error,
			errors: result.errors
		}, result.errors ? 422 : 400);
		return json({
			success: true,
			data: result.data
		}, 201);
	}
	if (action === "preview") {
		const { template_id, calendar_id, start_date, deadline } = body;
		if (!template_id || !calendar_id || !start_date) return json({
			success: false,
			error: "Missing required fields: template_id, calendar_id, start_date"
		}, 400);
		const result = await previewProjectGeneration(db, companyId, {
			template_id,
			calendar_id,
			start_date,
			deadline: deadline || null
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
	if (action === "validate") {
		const { template_id, calendar_id } = body;
		if (!template_id || !calendar_id) return json({
			success: false,
			error: "Missing required fields: template_id, calendar_id"
		}, 400);
		return json({
			success: true,
			data: (await validateTemplate(db, companyId, template_id, calendar_id)).data
		});
	}
	if (action === "regenerate_schedule") {
		const { project_id, start_date, deadline } = body;
		if (!project_id) return json({
			success: false,
			error: "Missing required field: project_id"
		}, 400);
		const result = await regenerateSchedule(db, companyId, userId, userEmail, {
			project_id,
			start_date: start_date || void 0,
			deadline: deadline !== void 0 ? deadline : void 0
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
	if (action === "get_summary") {
		const { project_id } = body;
		if (!project_id) return json({
			success: false,
			error: "Missing required field: project_id"
		}, 400);
		const result = await getGenerationSummary(db, companyId, project_id);
		if (!result.success) return json({
			success: false,
			error: result.error
		}, 404);
		return json({
			success: true,
			data: result.data
		});
	}
	if (action === "validate_ownership") {
		const { project_id } = body;
		if (!project_id) return json({
			success: false,
			error: "Missing required field: project_id"
		}, 400);
		const project = await db.prepare(`SELECT id, status, source_template_id FROM projects WHERE id = ? AND company_id = ?`).bind(project_id, companyId).first();
		if (!project) return json({
			success: false,
			error: "Project not found"
		}, 404);
		if (!project.source_template_id) return json({
			success: false,
			error: "Project must have a template assigned"
		}, 422);
		return json({
			success: true,
			data: await validatePreExecutionOwnership(db, companyId, project_id, project.source_template_id)
		});
	}
	if (action === "repair_ownership") {
		const { project_id } = body;
		if (!project_id) return json({
			success: false,
			error: "Missing required field: project_id"
		}, 400);
		const project = await db.prepare(`SELECT id, status FROM projects WHERE id = ? AND company_id = ?`).bind(project_id, companyId).first();
		if (!project) return json({
			success: false,
			error: "Project not found"
		}, 404);
		if (project.status !== "active") return json({
			success: false,
			error: "Ownership repair is only available for active projects."
		}, 422);
		const repairResult = await repairProjectOwnership(db, companyId, project_id, userId);
		if (!repairResult.success) return json({
			success: false,
			error: repairResult.error
		}, 500);
		return json({
			success: true,
			data: repairResult.data
		});
	}
	if (action === "start_execution") {
		const { project_id, start_date, deadline } = body;
		if (!project_id) return json({
			success: false,
			error: "Missing required field: project_id"
		}, 400);
		if (!start_date) return json({
			success: false,
			error: "Missing required field: start_date"
		}, 400);
		const project = await db.prepare(`SELECT id, status, source_template_id, calendar_id, customer_id
       FROM projects WHERE id = ? AND company_id = ?`).bind(project_id, companyId).first();
		if (!project) return json({
			success: false,
			error: "Project not found"
		}, 404);
		if (project.status !== "planning") return json({
			success: false,
			error: "Project must be in Planning status to start execution"
		}, 422);
		if (!project.source_template_id) return json({
			success: false,
			error: "Project must have a template assigned to start execution"
		}, 422);
		if (!project.calendar_id) return json({
			success: false,
			error: "Project must have a working calendar assigned. Go to Project Settings to assign one."
		}, 422);
		if (!await db.prepare(`SELECT id FROM rfqs WHERE project_id = ? AND status = 'won' LIMIT 1`).bind(project_id).first()) return json({
			success: false,
			error: "No Won RFQ found. A linked RFQ must reach Won status before execution can begin."
		}, 422);
		try {
			await validatePreExecutionOwnership(db, companyId, project_id, project.source_template_id);
		} catch (e) {}
		const startDate = start_date;
		let result;
		try {
			result = await createProjectFromTemplate(db, companyId, userId, userEmail, {
				template_id: project.source_template_id,
				project_name: "__EXECUTION_START__",
				description: null,
				customer_id: project.customer_id || null,
				calendar_id: project.calendar_id,
				start_date: startDate,
				deadline: deadline || null
			});
		} catch (e) {
			return json({
				success: false,
				error: `Execution generation failed: ${e.message || "Unknown error"}`
			}, 500);
		}
		if (!result.success) return json({
			success: false,
			error: result.error || "Failed to generate execution data",
			errors: result.errors
		}, 422);
		const tempProject = result.data.project;
		const tempProjectId = tempProject.id;
		try {
			await db.prepare(`UPDATE project_tasks SET project_id = ? WHERE project_id = ? AND company_id = ?`).bind(project_id, tempProjectId, companyId).run();
			await db.prepare(`UPDATE project_task_dependencies SET project_id = ? WHERE project_id = ? AND company_id = ?`).bind(project_id, tempProjectId, companyId).run();
			await db.prepare(`UPDATE project_milestones SET project_id = ? WHERE project_id = ? AND company_id = ?`).bind(project_id, tempProjectId, companyId).run();
			let assignResult = {
				assigned: 0,
				unassigned: 0,
				skipped: 0
			};
			try {
				assignResult = await autoAssignActivities(db, companyId, project_id, userId);
			} catch (assignErr) {
				console.error("[start_execution] autoAssignActivities failed (non-fatal):", assignErr?.message);
			}
			await db.prepare(`UPDATE projects SET
           status = 'active',
           planned_start_date = ?,
           planned_end_date = ?,
           deadline = ?,
           actual_start_date = ?,
           total_tasks = ?,
           completed_tasks = 0,
           progress_percentage = 0,
           updated_by = ?,
           updated_at = datetime('now')
         WHERE id = ? AND company_id = ?`).bind(tempProject.planned_start_date || null, tempProject.planned_end_date || null, deadline || null, (/* @__PURE__ */ new Date()).toISOString().slice(0, 10), tempProject.total_tasks || 0, userId, project_id, companyId).run();
			await db.prepare(`DELETE FROM projects WHERE id = ? AND company_id = ?`).bind(tempProjectId, companyId).run();
			const { logAudit } = await import("./audit_BpYC0cKo.mjs").then((n) => n.t);
			await logAudit(db, {
				user_id: userId,
				action: "project.execution_started",
				entity_type: "project",
				entity_id: project_id,
				details: `Started project execution. ${tempProject.total_tasks} activities generated.`,
				ip_address: ""
			});
			return json({
				success: true,
				data: {
					project_id,
					status: "active",
					tasks_generated: tempProject.total_tasks,
					assignment: {
						assigned: assignResult.assigned,
						unassigned: assignResult.unassigned,
						skipped: assignResult.skipped
					}
				}
			});
		} catch (e) {
			try {
				await db.prepare(`DELETE FROM project_tasks WHERE project_id = ? AND company_id = ?`).bind(project_id, companyId).run();
			} catch {}
			try {
				await db.prepare(`DELETE FROM project_task_dependencies WHERE project_id = ? AND company_id = ?`).bind(project_id, companyId).run();
			} catch {}
			try {
				await db.prepare(`DELETE FROM project_milestones WHERE project_id = ? AND company_id = ?`).bind(project_id, companyId).run();
			} catch {}
			try {
				await db.prepare(`DELETE FROM projects WHERE id = ?`).bind(tempProjectId).run();
			} catch {}
			return json({
				success: false,
				error: `Execution start failed: ${e.message || "Unknown error"}`
			}, 500);
		}
	}
	return json({
		success: false,
		error: `Unknown action: ${action}`
	}, 400);
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/project-instances@_@ts
var page = () => project_instances_exports;
//#endregion
export { page };
