globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { c as isOwnerOrAdmin } from "./rbac_3zVccNoL.mjs";
import { n as getClientIp } from "./audit_BpYC0cKo.mjs";
import { a as getMappingWithNames, c as suggestProjectTemplate, l as updateMapping, n as deleteMapping, o as listMappings, r as getAllSuggestionsForWorkflow, s as setDefaultMapping, t as createMapping, u as validateOverride } from "./mapping-engine_DJcMn4gx.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/api/project-template-mappings.ts
/**
* RFQ ↔ Project Template Mappings — REST API Endpoint
*
* Phase 2.3: Mapping between RFQ Workflow Templates and Project Templates.
* Supports GET, POST, PUT, PATCH, DELETE operations.
* All operations require admin permissions (settings resource).
* Company-scoped — all queries are isolated by company_id.
*
* Follows the same pattern as /workspace/api/project-templates.ts
*/
var project_template_mappings_exports = /* @__PURE__ */ __exportAll({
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
	const mappingId = url.searchParams.get("id");
	if (mappingId) {
		const mapping = await getMappingWithNames(db, companyId, mappingId);
		if (!mapping) return json({ error: "Mapping not found." }, 404);
		return json({
			success: true,
			data: mapping
		});
	}
	const suggestFor = url.searchParams.get("suggest_for");
	if (suggestFor) return json({
		success: true,
		data: await suggestProjectTemplate(db, companyId, suggestFor)
	});
	const allSuggestionsFor = url.searchParams.get("all_suggestions_for");
	if (allSuggestionsFor) return json({
		success: true,
		data: await getAllSuggestionsForWorkflow(db, companyId, allSuggestionsFor)
	});
	const validateId = url.searchParams.get("validate_override");
	if (validateId) {
		const result = await validateOverride(db, companyId, validateId);
		return json(result, result.success ? 200 : 400);
	}
	const options = {};
	const search = url.searchParams.get("search") || url.searchParams.get("q");
	if (search) options.search = search;
	const workflowTemplateId = url.searchParams.get("workflow_template_id");
	if (workflowTemplateId) options.workflow_template_id = workflowTemplateId;
	const projectTemplateId = url.searchParams.get("project_template_id");
	if (projectTemplateId) options.project_template_id = projectTemplateId;
	const isDefault = url.searchParams.get("is_default");
	if (isDefault === "true") options.is_default = true;
	else if (isDefault === "false") options.is_default = false;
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
		data: await listMappings(db, companyId, options)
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
		const id = body.mapping_id || body.id;
		if (!id) return json({ error: "mapping_id is required." }, 400);
		switch (action) {
			case "set_default": {
				const result = await setDefaultMapping(db, companyId, id, user.id, user.email, ip);
				return json(result, result.success ? 200 : 400);
			}
			case "delete": {
				const result = await deleteMapping(db, companyId, id, user.id, user.email, ip);
				return json(result, result.success ? 200 : 400);
			}
			default: return json({ error: `Unknown action: ${action}` }, 400);
		}
	}
	const result = await createMapping(db, companyId, {
		workflow_template_id: body.workflow_template_id,
		project_template_id: body.project_template_id,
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
	const mappingId = body.id || body.mapping_id;
	if (!mappingId) return json({ error: "id is required." }, 400);
	const result = await updateMapping(db, companyId, mappingId, {
		workflow_template_id: body.workflow_template_id,
		project_template_id: body.project_template_id,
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
	const mappingId = body.id || body.mapping_id;
	if (!mappingId) return json({ error: "id is required." }, 400);
	const input = {};
	if (body.workflow_template_id !== void 0) input.workflow_template_id = body.workflow_template_id;
	if (body.project_template_id !== void 0) input.project_template_id = body.project_template_id;
	if (body.is_default !== void 0) input.is_default = body.is_default;
	const result = await updateMapping(db, companyId, mappingId, input, user.id, user.email, ip);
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
	let mappingId = url.searchParams.get("id");
	if (!mappingId) try {
		const body = await request.json();
		mappingId = body.id || body.mapping_id;
	} catch {}
	if (!mappingId) return json({ error: "id is required." }, 400);
	const result = await deleteMapping(db, companyId, mappingId, user.id, user.email, ip);
	return json(result, result.success ? 200 : 400);
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/project-template-mappings@_@ts
var page = () => project_template_mappings_exports;
//#endregion
export { page };
