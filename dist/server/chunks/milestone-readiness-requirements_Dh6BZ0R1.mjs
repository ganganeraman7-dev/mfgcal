globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { c as isOwnerOrAdmin } from "./rbac_DWywGumT.mjs";
import { n as getClientIp } from "./audit_BpYC0cKo.mjs";
import { a as listRequirements, n as deleteRequirement, o as updateRequirement, r as getRequirement, t as createRequirement } from "./milestone-readiness-requirement-service_BETd1VN8.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/api/milestone-readiness-requirements.ts
/**
* Milestone Readiness Requirements — REST API Endpoint
*
* Phase 11A: Milestone Readiness Foundation API.
* Supports GET, POST, PUT, PATCH, DELETE operations.
* All operations require admin permissions.
* Company-scoped — all queries are isolated by company_id.
*
* Follows the same pattern as /workspace/api/project-template-milestones.ts
*
* NOTE: UI deferred to Phase 11D.
*/
var milestone_readiness_requirements_exports = /* @__PURE__ */ __exportAll({
	DELETE: () => DELETE,
	GET: () => GET,
	PATCH: () => PATCH,
	POST: () => POST,
	PUT: () => PUT,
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
	const requirementId = url.searchParams.get("id");
	if (requirementId) {
		const requirement = await getRequirement(db, companyId, requirementId);
		if (!requirement) return json({ error: "Requirement not found." }, 404);
		return json({
			success: true,
			data: requirement
		});
	}
	const projectId = url.searchParams.get("project_id");
	const milestoneTaskId = url.searchParams.get("milestone_task_id");
	if (!projectId) return json({ error: "project_id is required." }, 400);
	if (!milestoneTaskId) return json({ error: "milestone_task_id is required." }, 400);
	const options = {};
	const isActive = url.searchParams.get("is_active");
	if (isActive === "true") options.is_active = true;
	else if (isActive === "false") options.is_active = false;
	const requirementType = url.searchParams.get("requirement_type");
	if (requirementType === "required" || requirementType === "optional") options.requirement_type = requirementType;
	const sortBy = url.searchParams.get("sort_by");
	if (sortBy === "sort_order" || sortBy === "created_at") options.sort_by = sortBy;
	const sortDir = url.searchParams.get("sort_dir");
	if (sortDir === "asc" || sortDir === "desc") options.sort_dir = sortDir;
	const page = url.searchParams.get("page");
	if (page) options.page = parseInt(page, 10);
	const perPage = url.searchParams.get("per_page");
	if (perPage) options.per_page = parseInt(perPage, 10);
	return json({
		success: true,
		data: await listRequirements(db, companyId, projectId, milestoneTaskId, options)
	});
};
var POST = async ({ locals, request }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	if (!isOwnerOrAdmin(user.access_type || user.role)) return json({ error: "Forbidden. Admin access required." }, 403);
	const db = env.DB;
	const companyId = user.company_id;
	const ip = getClientIp(request);
	let body;
	try {
		body = await request.json();
	} catch {
		return json({ error: "Invalid JSON body." }, 400);
	}
	const { action } = body;
	if (action) switch (action) {
		case "delete": {
			const id = body.requirement_id || body.id;
			if (!id) return json({ error: "requirement_id is required." }, 400);
			const result = await deleteRequirement(db, companyId, id, user.id, user.email, ip);
			return json(result, result.success ? 200 : 400);
		}
		case "activate": {
			const id = body.requirement_id || body.id;
			if (!id) return json({ error: "requirement_id is required." }, 400);
			const result = await updateRequirement(db, companyId, id, { is_active: true }, user.id, user.email, ip);
			return json(result, result.success ? 200 : 400);
		}
		case "deactivate": {
			const id = body.requirement_id || body.id;
			if (!id) return json({ error: "requirement_id is required." }, 400);
			const result = await updateRequirement(db, companyId, id, { is_active: false }, user.id, user.email, ip);
			return json(result, result.success ? 200 : 400);
		}
		default: return json({ error: `Unknown action: ${action}` }, 400);
	}
	const result = await createRequirement(db, companyId, {
		project_id: body.project_id,
		milestone_task_id: body.milestone_task_id,
		required_task_id: body.required_task_id,
		requirement_type: body.requirement_type,
		completion_criteria: body.completion_criteria,
		sort_order: body.sort_order,
		notes: body.notes
	}, user.id, user.email, ip);
	return json(result, result.success ? 201 : 400);
};
var PUT = async ({ locals, request }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	if (!isOwnerOrAdmin(user.access_type || user.role)) return json({ error: "Forbidden. Admin access required." }, 403);
	const db = env.DB;
	const companyId = user.company_id;
	const ip = getClientIp(request);
	let body;
	try {
		body = await request.json();
	} catch {
		return json({ error: "Invalid JSON body." }, 400);
	}
	const requirementId = body.id || body.requirement_id;
	if (!requirementId) return json({ error: "id is required." }, 400);
	const result = await updateRequirement(db, companyId, requirementId, {
		requirement_type: body.requirement_type,
		completion_criteria: body.completion_criteria,
		sort_order: body.sort_order,
		notes: body.notes,
		is_active: body.is_active
	}, user.id, user.email, ip);
	return json(result, result.success ? 200 : 400);
};
var PATCH = async ({ locals, request }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	if (!isOwnerOrAdmin(user.access_type || user.role)) return json({ error: "Forbidden. Admin access required." }, 403);
	const db = env.DB;
	const companyId = user.company_id;
	const ip = getClientIp(request);
	let body;
	try {
		body = await request.json();
	} catch {
		return json({ error: "Invalid JSON body." }, 400);
	}
	const requirementId = body.id || body.requirement_id;
	if (!requirementId) return json({ error: "id is required." }, 400);
	const input = {};
	if (body.requirement_type !== void 0) input.requirement_type = body.requirement_type;
	if (body.completion_criteria !== void 0) input.completion_criteria = body.completion_criteria;
	if (body.sort_order !== void 0) input.sort_order = body.sort_order;
	if (body.notes !== void 0) input.notes = body.notes;
	if (body.is_active !== void 0) input.is_active = body.is_active;
	const result = await updateRequirement(db, companyId, requirementId, input, user.id, user.email, ip);
	return json(result, result.success ? 200 : 400);
};
var DELETE = async ({ locals, request, url }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	if (!isOwnerOrAdmin(user.access_type || user.role)) return json({ error: "Forbidden. Admin access required." }, 403);
	const db = env.DB;
	const companyId = user.company_id;
	const ip = getClientIp(request);
	let requirementId = url.searchParams.get("id");
	if (!requirementId) try {
		const body = await request.json();
		requirementId = body.id || body.requirement_id;
	} catch {}
	if (!requirementId) return json({ error: "id is required." }, 400);
	const result = await deleteRequirement(db, companyId, requirementId, user.id, user.email, ip);
	return json(result, result.success ? 200 : 400);
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/milestone-readiness-requirements@_@ts
var page = () => milestone_readiness_requirements_exports;
//#endregion
export { page };
