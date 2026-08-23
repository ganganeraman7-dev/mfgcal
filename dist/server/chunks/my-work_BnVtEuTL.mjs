globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { d as resolveAccessType } from "./rbac_CgUbvr9g.mjs";
import { n as rfqProvider, r as WorkQueueEngine, t as projectProvider } from "./project-provider_BrJKj4Oz.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/api/my-work.ts
var my_work_exports = /* @__PURE__ */ __exportAll({ GET: () => GET });
var VALID_SCOPES = [
	"user",
	"team",
	"department",
	"company"
];
var VALID_SOURCES = [
	"all",
	"rfq",
	"project_activity",
	"approval"
];
var VALID_STATUSES = [
	"active",
	"overdue",
	"due_today",
	"due_this_week",
	"blocked",
	"waiting",
	"submitted",
	"all"
];
var VALID_PRIORITIES = [
	"critical",
	"high",
	"medium",
	"low"
];
var VALID_SORTS = [
	"urgency",
	"due_date",
	"priority",
	"age",
	"project"
];
var VALID_DIRECTIONS = ["asc", "desc"];
var MIN_PAGE = 1;
var MAX_PAGE = 1e4;
var MIN_PAGE_SIZE = 1;
var MAX_PAGE_SIZE = 100;
var ENGINE_VERSION = "1.0";
function validateParams(url) {
	const errors = [];
	const options = {};
	const scopeParam = url.searchParams.get("scope");
	let scope = "user";
	if (scopeParam !== null) if (!VALID_SCOPES.includes(scopeParam)) errors.push({
		field: "scope",
		message: `Invalid scope. Must be one of: ${VALID_SCOPES.join(", ")}`,
		value: scopeParam
	});
	else scope = scopeParam;
	const sourceParam = url.searchParams.get("source");
	if (sourceParam !== null) if (!VALID_SOURCES.includes(sourceParam)) errors.push({
		field: "source",
		message: `Invalid source. Must be one of: ${VALID_SOURCES.join(", ")}`,
		value: sourceParam
	});
	else options.source = sourceParam;
	const statusParam = url.searchParams.get("status");
	if (statusParam !== null) if (!VALID_STATUSES.includes(statusParam)) errors.push({
		field: "status",
		message: `Invalid status. Must be one of: ${VALID_STATUSES.join(", ")}`,
		value: statusParam
	});
	else options.status = statusParam;
	const priorityParam = url.searchParams.get("priority");
	if (priorityParam !== null) if (!VALID_PRIORITIES.includes(priorityParam)) errors.push({
		field: "priority",
		message: `Invalid priority. Must be one of: ${VALID_PRIORITIES.join(", ")}`,
		value: priorityParam
	});
	else options.priority = priorityParam;
	const sortParam = url.searchParams.get("sort");
	if (sortParam !== null) if (!VALID_SORTS.includes(sortParam)) errors.push({
		field: "sort",
		message: `Invalid sort. Must be one of: ${VALID_SORTS.join(", ")}`,
		value: sortParam
	});
	else options.sort = sortParam;
	const directionParam = url.searchParams.get("direction");
	if (directionParam !== null) if (!VALID_DIRECTIONS.includes(directionParam)) errors.push({
		field: "direction",
		message: `Invalid direction. Must be one of: ${VALID_DIRECTIONS.join(", ")}`,
		value: directionParam
	});
	else options.sort_dir = directionParam;
	const pageParam = url.searchParams.get("page");
	if (pageParam !== null) {
		const page = parseInt(pageParam, 10);
		if (isNaN(page) || page < MIN_PAGE || page > MAX_PAGE || !Number.isInteger(Number(pageParam))) errors.push({
			field: "page",
			message: `Invalid page. Must be an integer between ${MIN_PAGE} and ${MAX_PAGE}.`,
			value: pageParam
		});
		else options.page = page;
	}
	const pageSizeParam = url.searchParams.get("page_size");
	if (pageSizeParam !== null) {
		const pageSize = parseInt(pageSizeParam, 10);
		if (isNaN(pageSize) || pageSize < MIN_PAGE_SIZE || pageSize > MAX_PAGE_SIZE || !Number.isInteger(Number(pageSizeParam))) errors.push({
			field: "page_size",
			message: `Invalid page_size. Must be an integer between ${MIN_PAGE_SIZE} and ${MAX_PAGE_SIZE}.`,
			value: pageSizeParam
		});
		else options.per_page = pageSize;
	}
	const searchParam = url.searchParams.get("search");
	if (searchParam !== null && searchParam.trim().length > 0) options.search = searchParam.trim();
	const departmentParam = url.searchParams.get("department");
	if (departmentParam !== null && departmentParam.trim().length > 0) options.department_id = departmentParam.trim();
	const projectParam = url.searchParams.get("project");
	if (projectParam !== null && projectParam.trim().length > 0) options.project_id = projectParam.trim();
	return {
		options,
		scope,
		errors
	};
}
/**
* Create a fresh engine instance with registered providers.
* Called per-request to ensure stateless execution.
*/
function createEngine() {
	const engine = new WorkQueueEngine();
	engine.registerProvider(rfqProvider);
	engine.registerProvider(projectProvider);
	return engine;
}
var GET = async ({ locals, url }) => {
	const user = locals.user;
	if (!user) return new Response(JSON.stringify({
		success: false,
		error: {
			code: "UNAUTHORIZED",
			message: "Authentication required. Please log in."
		}
	}), {
		status: 401,
		headers: { "Content-Type": "application/json" }
	});
	if (!user.company_id) return new Response(JSON.stringify({
		success: false,
		error: {
			code: "FORBIDDEN",
			message: "You must belong to a workspace to access the work queue."
		}
	}), {
		status: 403,
		headers: { "Content-Type": "application/json" }
	});
	const { options, scope, errors } = validateParams(url);
	if (errors.length > 0) return new Response(JSON.stringify({
		success: false,
		error: {
			code: "INVALID_PARAMETERS",
			message: "One or more request parameters are invalid.",
			details: errors
		}
	}), {
		status: 400,
		headers: { "Content-Type": "application/json" }
	});
	const db = env.DB;
	const accessType = resolveAccessType(user);
	const context = {
		scope,
		company_id: user.company_id,
		user_id: user.id,
		department_id: user.department || void 0,
		access_type: accessType,
		db
	};
	try {
		const result = await createEngine().execute(context, options);
		const response = {
			success: true,
			data: {
				items: result.items,
				summary: result.summary,
				pagination: {
					page: result.pagination.page,
					page_size: result.pagination.per_page,
					total: result.pagination.total_items,
					total_pages: result.pagination.total_pages
				},
				filters: {
					scope,
					source: options.source || "all",
					status: options.status || "active",
					sort: options.sort || "urgency",
					direction: options.sort_dir || "asc",
					...options.priority && { priority: options.priority },
					...options.search && { search: options.search },
					...options.department_id && { department: options.department_id },
					...options.project_id && { project: options.project_id }
				}
			},
			generated_at: (/* @__PURE__ */ new Date()).toISOString(),
			engine_version: ENGINE_VERSION
		};
		return new Response(JSON.stringify(response), {
			status: 200,
			headers: {
				"Content-Type": "application/json",
				"Cache-Control": "no-store, no-cache, must-revalidate, private"
			}
		});
	} catch (error) {
		const message = error instanceof Error ? error.message : "Unknown engine failure";
		console.error("[Work Queue API] Engine failure:", message);
		return new Response(JSON.stringify({
			success: false,
			error: {
				code: "ENGINE_FAILURE",
				message: "Failed to load work items. Please try again."
			}
		}), {
			status: 500,
			headers: {
				"Content-Type": "application/json",
				"Cache-Control": "no-store"
			}
		});
	}
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/my-work@_@ts
var page = () => my_work_exports;
//#endregion
export { page };
