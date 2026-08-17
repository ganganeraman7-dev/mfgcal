globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { c as isOwnerOrAdmin } from "./rbac_DWywGumT.mjs";
import { n as getClientIp } from "./audit_BpYC0cKo.mjs";
import { a as getRule, c as updateRule, i as deleteRule, o as listRules, r as createRule } from "./milestone-readiness-rule-service_Cnq-7DA7.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/api/milestone-readiness-rules.ts
/**
* Milestone Readiness Rules — REST API Endpoint
*
* Phase 11C: Configurable Milestone Readiness Rules API.
* Supports GET, POST, PUT, PATCH, DELETE operations.
* All operations require admin permissions.
* Company-scoped — all queries are isolated by company_id.
*
* Follows the same pattern as /workspace/api/milestone-readiness-requirements.ts
*
* NOTE: UI deferred to Phase 11D.
*/
var milestone_readiness_rules_exports = /* @__PURE__ */ __exportAll({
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
	const ruleId = url.searchParams.get("id");
	if (ruleId) {
		const rule = await getRule(db, companyId, ruleId);
		if (!rule) return json({ error: "Rule not found." }, 404);
		return json({
			success: true,
			data: rule
		});
	}
	const options = {};
	const projectId = url.searchParams.get("project_id");
	if (projectId === "null" || projectId === "") options.project_id = null;
	else if (projectId) options.project_id = projectId;
	const milestoneTaskId = url.searchParams.get("milestone_task_id");
	if (milestoneTaskId === "null" || milestoneTaskId === "") options.milestone_task_id = null;
	else if (milestoneTaskId) options.milestone_task_id = milestoneTaskId;
	const ruleType = url.searchParams.get("rule_type");
	if (ruleType) options.rule_type = ruleType;
	const isActive = url.searchParams.get("is_active");
	if (isActive === "true") options.is_active = true;
	else if (isActive === "false") options.is_active = false;
	const sortBy = url.searchParams.get("sort_by");
	if (sortBy === "sort_order" || sortBy === "created_at" || sortBy === "rule_type") options.sort_by = sortBy;
	const sortDir = url.searchParams.get("sort_dir");
	if (sortDir === "asc" || sortDir === "desc") options.sort_dir = sortDir;
	const page = url.searchParams.get("page");
	if (page) options.page = parseInt(page, 10);
	const perPage = url.searchParams.get("per_page");
	if (perPage) options.per_page = parseInt(perPage, 10);
	return json({
		success: true,
		data: await listRules(db, companyId, options)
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
			const id = body.rule_id || body.id;
			if (!id) return json({ error: "rule_id is required." }, 400);
			const result = await deleteRule(db, companyId, id, user.id, user.email, ip);
			return json(result, result.success ? 200 : 400);
		}
		case "activate": {
			const id = body.rule_id || body.id;
			if (!id) return json({ error: "rule_id is required." }, 400);
			const result = await updateRule(db, companyId, id, { is_active: true }, user.id, user.email, ip);
			return json(result, result.success ? 200 : 400);
		}
		case "deactivate": {
			const id = body.rule_id || body.id;
			if (!id) return json({ error: "rule_id is required." }, 400);
			const result = await updateRule(db, companyId, id, { is_active: false }, user.id, user.email, ip);
			return json(result, result.success ? 200 : 400);
		}
		default: return json({ error: `Unknown action: ${action}` }, 400);
	}
	const result = await createRule(db, companyId, {
		project_id: body.project_id || null,
		milestone_task_id: body.milestone_task_id || null,
		rule_type: body.rule_type,
		rule_value: body.rule_value,
		requirement_id: body.requirement_id || null,
		sort_order: body.sort_order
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
	const ruleId = body.id || body.rule_id;
	if (!ruleId) return json({ error: "id is required." }, 400);
	const result = await updateRule(db, companyId, ruleId, {
		rule_value: body.rule_value,
		requirement_id: body.requirement_id,
		sort_order: body.sort_order,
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
	const ruleId = body.id || body.rule_id;
	if (!ruleId) return json({ error: "id is required." }, 400);
	const input = {};
	if (body.rule_value !== void 0) input.rule_value = body.rule_value;
	if (body.requirement_id !== void 0) input.requirement_id = body.requirement_id;
	if (body.sort_order !== void 0) input.sort_order = body.sort_order;
	if (body.is_active !== void 0) input.is_active = body.is_active;
	const result = await updateRule(db, companyId, ruleId, input, user.id, user.email, ip);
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
	let ruleId = url.searchParams.get("id");
	if (!ruleId) try {
		const body = await request.json();
		ruleId = body.id || body.rule_id;
	} catch {}
	if (!ruleId) return json({ error: "id is required." }, 400);
	const result = await deleteRule(db, companyId, ruleId, user.id, user.email, ip);
	return json(result, result.success ? 200 : 400);
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/milestone-readiness-rules@_@ts
var page = () => milestone_readiness_rules_exports;
//#endregion
export { page };
