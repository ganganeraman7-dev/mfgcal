globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { p as resolveAccessType } from "./rbac_CXsJaLWw.mjs";
import { n as rfqProvider, r as WorkQueueEngine, t as projectProvider } from "./project-provider_bME375pi.mjs";
import { env } from "cloudflare:workers";
//#region src/lib/work-queue/providers/approval-provider.ts
/**
* Approval Provider — Work Queue Provider for Pending Approvals
*
* Phase 9.5: Surfaces pending approval requests in the My Work queue.
*
* Scopes supported:
*   - user: Approvals assigned to the current user (approver_user_id = userId)
*   - company: All pending approvals in the company
*
* Returns UnifiedWorkItem[] with source='approval' for pending approval requests.
*/
var approvalProvider = {
	id: "approval",
	label: "Pending Approvals",
	priority: 5,
	supportsScope(scope) {
		return [
			"user",
			"team",
			"department",
			"company"
		].includes(scope);
	},
	async getWork(context) {
		const db = env.DB;
		if (!db) return [];
		const { company_id, user_id, scope } = context;
		if (!company_id) return [];
		let scopeCondition = "";
		const params = [company_id];
		if (scope === "user" && user_id) {
			scopeCondition = "AND aar.approver_user_id = ?";
			params.push(user_id);
		}
		const sql = `
      SELECT
        aar.id as approval_id,
        aar.task_id,
        aar.project_id,
        aar.requested_by,
        aar.requested_at,
        aar.approver_user_id,
        aar.approver_department_id,
        pt.task_name,
        pt.task_code,
        pt.priority,
        pt.planned_finish,
        pt.assigned_user_id,
        p.project_name,
        p.project_number,
        c.company_name as customer_name,
        u.name as requested_by_name,
        d.department_name as approver_department_name
      FROM activity_approval_requests aar
      JOIN project_tasks pt ON pt.id = aar.task_id
      JOIN projects p ON p.id = aar.project_id
      LEFT JOIN customers c ON p.customer_id = c.id
      LEFT JOIN users u ON u.id = aar.requested_by
      LEFT JOIN departments d ON d.id = aar.approver_department_id
      WHERE aar.company_id = ? AND aar.status = 'pending'
      ${scopeCondition}
      ORDER BY aar.requested_at ASC
      LIMIT 100
    `;
		try {
			return ((await db.prepare(sql).bind(...params).all()).results || []).map((row) => {
				const dueDate = row.planned_finish || null;
				const requestedAt = row.requested_at || "";
				return {
					id: `work_approval_${row.approval_id}`,
					source: "approval",
					source_id: row.approval_id,
					title: `Approve: ${row.task_name}`,
					subtitle: `${row.project_name || ""} ${row.project_number ? "· " + row.project_number : ""}`.trim(),
					description: `Submitted by ${row.requested_by_name || "Unknown"} for approval`,
					project_name: row.project_name || null,
					project_number: row.project_number || null,
					project_id: row.project_id,
					customer_name: row.customer_name || null,
					department: row.approver_department_name || null,
					priority: row.priority || "medium",
					status: "pending",
					due_date: dueDate,
					started_at: requestedAt,
					created_at: requestedAt,
					age_days: requestedAt ? Math.max(0, Math.floor((Date.now() - new Date(requestedAt).getTime()) / 864e5)) : 0,
					is_overdue: dueDate ? new Date(dueDate) < /* @__PURE__ */ new Date() : false,
					sla_badge: null,
					approval_status: "pending",
					assigned_to_name: null,
					action_label: "Review",
					action_href: `/workspace/projects/${row.project_id}/activities/${row.task_id}/`,
					metadata: {
						task_id: row.task_id,
						approval_id: row.approval_id,
						requested_by: row.requested_by,
						requested_by_name: row.requested_by_name
					}
				};
			});
		} catch (err) {
			console.error("[ApprovalProvider] Failed to fetch approvals:", err?.message);
			return [];
		}
	}
};
//#endregion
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
	engine.registerProvider(approvalProvider);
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
		scope: ({
			admin: [
				"user",
				"team",
				"department",
				"company"
			],
			management: [
				"user",
				"team",
				"department",
				"company"
			],
			business_development: [
				"user",
				"team",
				"department",
				"company"
			],
			product_development: [
				"user",
				"team",
				"department"
			],
			customer_pricing: [
				"user",
				"team",
				"department"
			],
			manufacturing_engineering: ["user", "team"],
			tool_engineering: ["user", "team"],
			material: ["user", "team"],
			sourcing: ["user", "team"],
			read_only: ["user"]
		}[accessType] || ["user"]).includes(scope) ? scope : "user",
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
