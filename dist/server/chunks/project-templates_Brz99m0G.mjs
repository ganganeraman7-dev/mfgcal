globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { c as isOwnerOrAdmin } from "./rbac_DWywGumT.mjs";
import { n as getClientIp } from "./audit_BpYC0cKo.mjs";
import { a as deleteProjectTemplate, c as listProjectTemplates, d as updateProjectTemplate, i as deactivateProjectTemplate, l as restoreProjectTemplate, n as archiveProjectTemplate, o as getDefaultProjectTemplate, r as createProjectTemplate, s as getProjectTemplate, t as activateProjectTemplate, u as setDefaultProjectTemplate } from "./template-engine_BqdSoELS.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/api/project-templates.ts
/**
* Project Templates — REST API Endpoint
*
* Supports GET, POST, PUT, PATCH, DELETE operations.
* All operations require admin permissions (settings resource).
* Company-scoped — all queries are isolated by company_id.
*
* Follows the same pattern as /workspace/api/workflow.ts
*/
var project_templates_exports = /* @__PURE__ */ __exportAll({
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
	const templateId = url.searchParams.get("id");
	if (templateId) {
		const template = await getProjectTemplate(db, companyId, templateId);
		if (!template) return json({ error: "Template not found." }, 404);
		return json({
			success: true,
			data: template
		});
	}
	if (url.searchParams.get("default") === "true") return json({
		success: true,
		data: await getDefaultProjectTemplate(db, companyId)
	});
	const options = {};
	const search = url.searchParams.get("search") || url.searchParams.get("q");
	if (search) options.search = search;
	const isActive = url.searchParams.get("is_active");
	if (isActive === "true") options.is_active = true;
	else if (isActive === "false") options.is_active = false;
	const isDefault = url.searchParams.get("is_default");
	if (isDefault === "true") options.is_default = true;
	else if (isDefault === "false") options.is_default = false;
	const industryId = url.searchParams.get("industry_id");
	if (industryId) options.industry_id = industryId;
	const productTypeId = url.searchParams.get("product_type_id");
	if (productTypeId) options.product_type_id = productTypeId;
	const sortBy = url.searchParams.get("sort_by");
	if (sortBy) options.sort_by = sortBy;
	const sortDir = url.searchParams.get("sort_dir");
	if (sortDir) options.sort_dir = sortDir;
	const page = url.searchParams.get("page");
	if (page) options.page = parseInt(page, 10);
	const perPage = url.searchParams.get("per_page");
	if (perPage) options.per_page = parseInt(perPage, 10);
	return json({
		success: true,
		data: await listProjectTemplates(db, companyId, options)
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
	if (action) {
		const templateId = body.template_id || body.id;
		if (!templateId) return json({ error: "template_id is required." }, 400);
		switch (action) {
			case "archive": {
				const result = await archiveProjectTemplate(db, companyId, templateId, user.id, user.email, ip);
				return json(result, result.success ? 200 : 400);
			}
			case "activate": {
				const result = await activateProjectTemplate(db, companyId, templateId, user.id, user.email, ip);
				return json(result, result.success ? 200 : 400);
			}
			case "deactivate": {
				const result = await deactivateProjectTemplate(db, companyId, templateId, user.id, user.email, ip);
				return json(result, result.success ? 200 : 400);
			}
			case "restore": {
				const result = await restoreProjectTemplate(db, companyId, templateId, user.id, user.email, ip);
				return json(result, result.success ? 200 : 400);
			}
			case "set_default": {
				const result = await setDefaultProjectTemplate(db, companyId, templateId, user.id, user.email, ip);
				return json(result, result.success ? 200 : 400);
			}
			case "delete": {
				const result = await deleteProjectTemplate(db, companyId, templateId, user.id, user.email, ip);
				return json(result, result.success ? 200 : 400);
			}
			default: return json({ error: `Unknown action: ${action}` }, 400);
		}
	}
	const result = await createProjectTemplate(db, companyId, {
		template_code: body.template_code,
		template_name: body.template_name,
		description: body.description,
		industry_id: body.industry_id,
		product_type_id: body.product_type_id,
		default_project_duration_days: body.default_project_duration_days,
		is_default: body.is_default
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
	const templateId = body.id || body.template_id;
	if (!templateId) return json({ error: "id is required." }, 400);
	const result = await updateProjectTemplate(db, companyId, templateId, {
		template_code: body.template_code,
		template_name: body.template_name,
		description: body.description,
		industry_id: body.industry_id,
		product_type_id: body.product_type_id,
		default_project_duration_days: body.default_project_duration_days,
		is_default: body.is_default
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
	const templateId = body.id || body.template_id;
	if (!templateId) return json({ error: "id is required." }, 400);
	const input = {};
	if (body.template_code !== void 0) input.template_code = body.template_code;
	if (body.template_name !== void 0) input.template_name = body.template_name;
	if (body.description !== void 0) input.description = body.description;
	if (body.industry_id !== void 0) input.industry_id = body.industry_id;
	if (body.product_type_id !== void 0) input.product_type_id = body.product_type_id;
	if (body.default_project_duration_days !== void 0) input.default_project_duration_days = body.default_project_duration_days;
	if (body.is_default !== void 0) input.is_default = body.is_default;
	const result = await updateProjectTemplate(db, companyId, templateId, input, user.id, user.email, ip);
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
	let templateId = url.searchParams.get("id");
	if (!templateId) try {
		const body = await request.json();
		templateId = body.id || body.template_id;
	} catch {}
	if (!templateId) return json({ error: "id is required." }, 400);
	const result = await archiveProjectTemplate(db, companyId, templateId, user.id, user.email, ip);
	return json(result, result.success ? 200 : 400);
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/project-templates@_@ts
var page = () => project_templates_exports;
//#endregion
export { page };
