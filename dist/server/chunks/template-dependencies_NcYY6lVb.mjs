globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { c as isOwnerOrAdmin } from "./rbac_3zVccNoL.mjs";
import { n as getClientIp, r as logAudit } from "./audit_BpYC0cKo.mjs";
import { a as validateGraphData, i as topologicalSort$1, r as detectCycleInAdjacency, t as buildGraphFromData } from "./dependency-graph_CprdKplO.mjs";
import { env } from "cloudflare:workers";
//#region src/lib/dependency/types.ts
/** All valid dependency types */
var VALID_DEPENDENCY_TYPES = [
	"FS",
	"SS",
	"FF",
	"SF"
];
/** Dependency engine limits for validation */
var DEPENDENCY_LIMITS = {
	MAX_LAG_DAYS: 365,
	MIN_LAG_DAYS: -365,
	MAX_DEPENDENCIES_PER_TEMPLATE: 500,
	MAX_DEPENDENCIES_PER_TASK: 50
};
/** Default pagination values */
var PAGINATION_DEFAULTS = {
	PAGE: 1,
	PER_PAGE: 25,
	MAX_PER_PAGE: 100
};
//#endregion
//#region src/lib/dependency/dependency-service.ts
/** Generate a unique ID using crypto random values */
function generateId() {
	const bytes = crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(21));
	return Array.from(bytes).map((b) => b.toString(36)).join("").slice(0, 21);
}
/**
* Verify a project template exists and belongs to the given company.
*/
async function verifyTemplateOwnership(db, companyId, templateId) {
	return await db.prepare(`SELECT id FROM project_templates WHERE id = ? AND company_id = ?`).bind(templateId, companyId).first() !== null;
}
/**
* Verify a milestone/task belongs to a given template and company.
*/
async function verifyTaskBelongsToTemplate(db, companyId, templateId, taskId) {
	return await db.prepare(`SELECT id FROM project_template_milestones WHERE id = ? AND company_id = ? AND project_template_id = ? AND is_active = 1`).bind(taskId, companyId, templateId).first() !== null;
}
/**
* Count active dependencies for a template.
*/
async function countTemplateDependencies(db, templateId) {
	return (await db.prepare(`SELECT COUNT(*) as cnt FROM project_template_task_dependencies WHERE project_template_id = ? AND is_active = 1`).bind(templateId).first())?.cnt ?? 0;
}
/**
* Check if a duplicate dependency (same predecessor→successor) already exists in a template.
*/
async function isDuplicateDependency(db, templateId, predecessorId, successorId, excludeId) {
	let sql = `SELECT id FROM project_template_task_dependencies WHERE project_template_id = ? AND predecessor_task_id = ? AND successor_task_id = ?`;
	const params = [
		templateId,
		predecessorId,
		successorId
	];
	if (excludeId) {
		sql += ` AND id != ?`;
		params.push(excludeId);
	}
	return await db.prepare(sql).bind(...params).first() !== null;
}
/**
* Validate CreateDependencyInput fields.
*/
function validateCreateInput(input) {
	const errors = [];
	if (!input.predecessor_task_id || !input.predecessor_task_id.trim()) errors.push({
		field: "predecessor_task_id",
		message: "Predecessor task ID is required.",
		code: "required"
	});
	if (!input.successor_task_id || !input.successor_task_id.trim()) errors.push({
		field: "successor_task_id",
		message: "Successor task ID is required.",
		code: "required"
	});
	if (!input.dependency_type) errors.push({
		field: "dependency_type",
		message: "Dependency type is required.",
		code: "required"
	});
	else if (!VALID_DEPENDENCY_TYPES.includes(input.dependency_type)) errors.push({
		field: "dependency_type",
		message: `Invalid dependency type. Must be one of: ${VALID_DEPENDENCY_TYPES.join(", ")}`,
		code: "invalid"
	});
	if (input.lag_days !== void 0 && input.lag_days !== null) {
		if (!Number.isInteger(input.lag_days)) errors.push({
			field: "lag_days",
			message: "Lag days must be a whole number.",
			code: "integer"
		});
		else if (input.lag_days < DEPENDENCY_LIMITS.MIN_LAG_DAYS) errors.push({
			field: "lag_days",
			message: `Lag days must be at least ${DEPENDENCY_LIMITS.MIN_LAG_DAYS}.`,
			code: "min_value"
		});
		else if (input.lag_days > DEPENDENCY_LIMITS.MAX_LAG_DAYS) errors.push({
			field: "lag_days",
			message: `Lag days must be at most ${DEPENDENCY_LIMITS.MAX_LAG_DAYS}.`,
			code: "max_value"
		});
	}
	if (input.predecessor_task_id && input.successor_task_id && input.predecessor_task_id === input.successor_task_id) errors.push({
		field: "successor_task_id",
		message: "A task cannot depend on itself.",
		code: "self_dependency"
	});
	return errors;
}
/**
* Validate UpdateDependencyInput fields.
*/
function validateUpdateInput(input) {
	const errors = [];
	if (input.dependency_type !== void 0) {
		if (!VALID_DEPENDENCY_TYPES.includes(input.dependency_type)) errors.push({
			field: "dependency_type",
			message: `Invalid dependency type. Must be one of: ${VALID_DEPENDENCY_TYPES.join(", ")}`,
			code: "invalid"
		});
	}
	if (input.lag_days !== void 0 && input.lag_days !== null) {
		if (!Number.isInteger(input.lag_days)) errors.push({
			field: "lag_days",
			message: "Lag days must be a whole number.",
			code: "integer"
		});
		else if (input.lag_days < DEPENDENCY_LIMITS.MIN_LAG_DAYS) errors.push({
			field: "lag_days",
			message: `Lag days must be at least ${DEPENDENCY_LIMITS.MIN_LAG_DAYS}.`,
			code: "min_value"
		});
		else if (input.lag_days > DEPENDENCY_LIMITS.MAX_LAG_DAYS) errors.push({
			field: "lag_days",
			message: `Lag days must be at most ${DEPENDENCY_LIMITS.MAX_LAG_DAYS}.`,
			code: "max_value"
		});
	}
	return errors;
}
/**
* Create a new task dependency within a project template.
*
* Validates input, checks ownership, detects duplicates and cycles.
*/
async function createDependency(db, companyId, templateId, input, userId, userEmail, ipAddress) {
	const errors = validateCreateInput(input);
	if (errors.length > 0) return {
		success: false,
		errors
	};
	if (!await verifyTemplateOwnership(db, companyId, templateId)) return {
		success: false,
		error: "Project template not found or access denied."
	};
	if (!await verifyTaskBelongsToTemplate(db, companyId, templateId, input.predecessor_task_id)) return {
		success: false,
		error: "Predecessor task not found in this template."
	};
	if (!await verifyTaskBelongsToTemplate(db, companyId, templateId, input.successor_task_id)) return {
		success: false,
		error: "Successor task not found in this template."
	};
	if (await isDuplicateDependency(db, templateId, input.predecessor_task_id, input.successor_task_id)) return {
		success: false,
		error: "A dependency between these two tasks already exists."
	};
	if (await countTemplateDependencies(db, templateId) >= DEPENDENCY_LIMITS.MAX_DEPENDENCIES_PER_TEMPLATE) return {
		success: false,
		error: `Maximum of ${DEPENDENCY_LIMITS.MAX_DEPENDENCIES_PER_TEMPLATE} dependencies per template reached.`
	};
	const cycleCheck = await hasCycle(db, companyId, templateId, input.predecessor_task_id, input.successor_task_id);
	if (cycleCheck.hasCycle) {
		await logAudit(db, {
			userId,
			userEmail,
			action: "dependency.validation_failed",
			entityType: "project_template_task_dependency",
			entityId: templateId,
			newValue: {
				reason: "cycle_detected",
				path: cycleCheck.cyclePath,
				input
			},
			ipAddress: ipAddress || void 0
		});
		return {
			success: false,
			error: `Adding this dependency would create a circular dependency: ${(cycleCheck.cyclePath || []).join(" → ")}`
		};
	}
	const id = generateId();
	const lagDays = input.lag_days ?? 0;
	await db.prepare(`INSERT INTO project_template_task_dependencies (id, company_id, project_template_id, predecessor_task_id, successor_task_id, dependency_type, lag_days, is_active, created_by, updated_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`).bind(id, companyId, templateId, input.predecessor_task_id, input.successor_task_id, input.dependency_type, lagDays, userId, userId).run();
	const created = await db.prepare(`SELECT * FROM project_template_task_dependencies WHERE id = ?`).bind(id).first();
	await logAudit(db, {
		userId,
		userEmail,
		action: "dependency.created",
		entityType: "project_template_task_dependency",
		entityId: id,
		newValue: {
			predecessor_task_id: input.predecessor_task_id,
			successor_task_id: input.successor_task_id,
			dependency_type: input.dependency_type,
			lag_days: lagDays
		},
		ipAddress: ipAddress || void 0
	});
	return {
		success: true,
		data: created
	};
}
/**
* Get a single dependency by ID, scoped by company.
*/
async function getDependency(db, companyId, dependencyId) {
	const row = await db.prepare(`SELECT * FROM project_template_task_dependencies WHERE id = ? AND company_id = ?`).bind(dependencyId, companyId).first();
	if (!row) return {
		success: false,
		error: "Dependency not found."
	};
	return {
		success: true,
		data: row
	};
}
/**
* Update an existing dependency (type and/or lag).
*/
async function updateDependency(db, companyId, dependencyId, input, userId, userEmail, ipAddress) {
	const errors = validateUpdateInput(input);
	if (errors.length > 0) return {
		success: false,
		errors
	};
	const existing = await db.prepare(`SELECT * FROM project_template_task_dependencies WHERE id = ? AND company_id = ?`).bind(dependencyId, companyId).first();
	if (!existing) return {
		success: false,
		error: "Dependency not found."
	};
	const updates = [];
	const params = [];
	if (input.dependency_type !== void 0) {
		updates.push("dependency_type = ?");
		params.push(input.dependency_type);
	}
	if (input.lag_days !== void 0) {
		updates.push("lag_days = ?");
		params.push(input.lag_days);
	}
	if (updates.length === 0) return {
		success: true,
		data: existing
	};
	updates.push("updated_by = ?");
	params.push(userId);
	updates.push("updated_at = datetime('now')");
	params.push(dependencyId, companyId);
	await db.prepare(`UPDATE project_template_task_dependencies SET ${updates.join(", ")} WHERE id = ? AND company_id = ?`).bind(...params).run();
	const updated = await db.prepare(`SELECT * FROM project_template_task_dependencies WHERE id = ?`).bind(dependencyId).first();
	await logAudit(db, {
		userId,
		userEmail,
		action: "dependency.updated",
		entityType: "project_template_task_dependency",
		entityId: dependencyId,
		oldValue: {
			dependency_type: existing.dependency_type,
			lag_days: existing.lag_days
		},
		newValue: {
			dependency_type: updated.dependency_type,
			lag_days: updated.lag_days
		},
		ipAddress: ipAddress || void 0
	});
	return {
		success: true,
		data: updated
	};
}
/**
* Hard-delete a dependency. Removes the relationship entirely.
*/
async function deleteDependency(db, companyId, dependencyId, userId, userEmail, ipAddress) {
	const existing = await db.prepare(`SELECT * FROM project_template_task_dependencies WHERE id = ? AND company_id = ?`).bind(dependencyId, companyId).first();
	if (!existing) return {
		success: false,
		error: "Dependency not found."
	};
	await db.prepare(`DELETE FROM project_template_task_dependencies WHERE id = ? AND company_id = ?`).bind(dependencyId, companyId).run();
	await logAudit(db, {
		userId,
		userEmail,
		action: "dependency.deleted",
		entityType: "project_template_task_dependency",
		entityId: dependencyId,
		oldValue: {
			predecessor_task_id: existing.predecessor_task_id,
			successor_task_id: existing.successor_task_id,
			dependency_type: existing.dependency_type,
			lag_days: existing.lag_days
		},
		ipAddress: ipAddress || void 0
	});
	return { success: true };
}
/**
* Soft-archive a dependency (set is_active = 0).
*/
async function archiveDependency(db, companyId, dependencyId, userId, userEmail, ipAddress) {
	const existing = await db.prepare(`SELECT * FROM project_template_task_dependencies WHERE id = ? AND company_id = ?`).bind(dependencyId, companyId).first();
	if (!existing) return {
		success: false,
		error: "Dependency not found."
	};
	if (existing.is_active === 0) return {
		success: false,
		error: "Dependency is already archived."
	};
	await db.prepare(`UPDATE project_template_task_dependencies SET is_active = 0, updated_by = ?, updated_at = datetime('now') WHERE id = ? AND company_id = ?`).bind(userId, dependencyId, companyId).run();
	await logAudit(db, {
		userId,
		userEmail,
		action: "dependency.archived",
		entityType: "project_template_task_dependency",
		entityId: dependencyId,
		ipAddress: ipAddress || void 0
	});
	return { success: true };
}
/**
* Re-activate an archived dependency.
* Re-checks for cycles before reactivation.
*/
async function activateDependency(db, companyId, dependencyId, userId, userEmail, ipAddress) {
	const existing = await db.prepare(`SELECT * FROM project_template_task_dependencies WHERE id = ? AND company_id = ?`).bind(dependencyId, companyId).first();
	if (!existing) return {
		success: false,
		error: "Dependency not found."
	};
	if (existing.is_active === 1) return {
		success: false,
		error: "Dependency is already active."
	};
	const cycleCheck = await hasCycle(db, companyId, existing.project_template_id, existing.predecessor_task_id, existing.successor_task_id);
	if (cycleCheck.hasCycle) return {
		success: false,
		error: `Reactivating this dependency would create a circular dependency: ${(cycleCheck.cyclePath || []).join(" → ")}`
	};
	await db.prepare(`UPDATE project_template_task_dependencies SET is_active = 1, updated_by = ?, updated_at = datetime('now') WHERE id = ? AND company_id = ?`).bind(userId, dependencyId, companyId).run();
	await logAudit(db, {
		userId,
		userEmail,
		action: "dependency.activated",
		entityType: "project_template_task_dependency",
		entityId: dependencyId,
		ipAddress: ipAddress || void 0
	});
	return { success: true };
}
/**
* List dependencies for a template with filtering, sorting, and pagination.
*/
async function listDependencies(db, companyId, templateId, options = {}) {
	const page = options.page ?? PAGINATION_DEFAULTS.PAGE;
	const perPage = Math.min(options.per_page ?? PAGINATION_DEFAULTS.PER_PAGE, PAGINATION_DEFAULTS.MAX_PER_PAGE);
	const offset = (page - 1) * perPage;
	const sortBy = options.sort_by ?? "created_at";
	const sortDir = options.sort_dir ?? "asc";
	const conditions = ["company_id = ?", "project_template_id = ?"];
	const params = [companyId, templateId];
	if (options.predecessor_task_id) {
		conditions.push("predecessor_task_id = ?");
		params.push(options.predecessor_task_id);
	}
	if (options.successor_task_id) {
		conditions.push("successor_task_id = ?");
		params.push(options.successor_task_id);
	}
	if (options.dependency_type) {
		conditions.push("dependency_type = ?");
		params.push(options.dependency_type);
	}
	if (options.is_active !== void 0) {
		conditions.push("is_active = ?");
		params.push(options.is_active ? 1 : 0);
	}
	const whereClause = conditions.join(" AND ");
	const safeSortBy = [
		"created_at",
		"updated_at",
		"dependency_type",
		"lag_days"
	].includes(sortBy) ? sortBy : "created_at";
	const safeSortDir = sortDir === "desc" ? "DESC" : "ASC";
	const total = (await db.prepare(`SELECT COUNT(*) as cnt FROM project_template_task_dependencies WHERE ${whereClause}`).bind(...params).first())?.cnt ?? 0;
	const listParams = [
		...params,
		perPage,
		offset
	];
	const { results } = await db.prepare(`SELECT * FROM project_template_task_dependencies WHERE ${whereClause} ORDER BY ${safeSortBy} ${safeSortDir} LIMIT ? OFFSET ?`).bind(...listParams).all();
	return {
		success: true,
		data: {
			items: results || [],
			total,
			page,
			per_page: perPage,
			total_pages: Math.ceil(total / perPage)
		}
	};
}
/**
* Get all predecessors (incoming dependencies) for a task.
* Returns dependencies where successor_task_id = taskId.
*/
async function getPredecessors(db, companyId, templateId, taskId) {
	const { results } = await db.prepare(`SELECT * FROM project_template_task_dependencies WHERE company_id = ? AND project_template_id = ? AND successor_task_id = ? AND is_active = 1 ORDER BY created_at ASC`).bind(companyId, templateId, taskId).all();
	return {
		success: true,
		data: results || []
	};
}
/**
* Get all successors (outgoing dependencies) for a task.
* Returns dependencies where predecessor_task_id = taskId.
*/
async function getSuccessors(db, companyId, templateId, taskId) {
	const { results } = await db.prepare(`SELECT * FROM project_template_task_dependencies WHERE company_id = ? AND project_template_id = ? AND predecessor_task_id = ? AND is_active = 1 ORDER BY created_at ASC`).bind(companyId, templateId, taskId).all();
	return {
		success: true,
		data: results || []
	};
}
/**
* Build a dependency graph from all active dependencies and milestones in a template.
*
* Returns a graph structure with nodes (tasks) and directed edges (dependencies).
* Includes all active milestones as nodes, even those without dependencies (isolated nodes).
*/
async function buildDependencyGraph(db, companyId, templateId) {
	if (!await verifyTemplateOwnership(db, companyId, templateId)) return {
		success: false,
		error: "Project template not found or access denied."
	};
	const { results: milestones } = await db.prepare(`SELECT id FROM project_template_milestones WHERE company_id = ? AND project_template_id = ? AND is_active = 1`).bind(companyId, templateId).all();
	const taskIds = (milestones || []).map((m) => m.id);
	const { results: deps } = await db.prepare(`SELECT * FROM project_template_task_dependencies WHERE company_id = ? AND project_template_id = ? AND is_active = 1`).bind(companyId, templateId).all();
	return {
		success: true,
		data: buildGraphFromData(taskIds, deps || [])
	};
}
/**
* Perform a topological sort on a dependency graph.
*
* Uses Kahn's algorithm (BFS-based). Returns tasks in valid execution order.
* If a cycle is detected (not all nodes processed), reports failure with cycle path.
*
* Pure function — delegates to dependency-graph module.
*/
function topologicalSort(graph) {
	return topologicalSort$1(graph);
}
/**
* Validate the complete dependency graph for a template.
*
* Checks for:
* - Circular dependencies (cycles)
* - References to missing/inactive tasks
* - Self-references (should be caught by DB constraint, but validated here too)
*/
async function validateGraph(db, companyId, templateId) {
	const graphResult = await buildDependencyGraph(db, companyId, templateId);
	if (!graphResult.success || !graphResult.data) return {
		success: false,
		error: graphResult.error || "Failed to build dependency graph."
	};
	const validationResult = validateGraphData(graphResult.data);
	await logAudit(db, {
		userId: "system",
		userEmail: "system",
		action: "dependency.graph_validated",
		entityType: "project_template_task_dependency",
		entityId: templateId,
		newValue: {
			valid: validationResult.valid,
			error_count: validationResult.errors.length
		}
	});
	return {
		success: true,
		data: validationResult
	};
}
/**
* Check if adding a new edge (predecessor → successor) would create a cycle.
*
* Builds the current active dependency graph, optionally adds a proposed edge,
* then uses DFS-based cycle detection.
*
* @param newPredecessorId - Optional: predecessor of the proposed new edge
* @param newSuccessorId - Optional: successor of the proposed new edge
*/
async function hasCycle(db, companyId, templateId, newPredecessorId, newSuccessorId) {
	const { results: deps } = await db.prepare(`SELECT predecessor_task_id, successor_task_id FROM project_template_task_dependencies WHERE company_id = ? AND project_template_id = ? AND is_active = 1`).bind(companyId, templateId).all();
	return detectCycleInAdjacency(deps || [], newPredecessorId && newSuccessorId ? {
		from: newPredecessorId,
		to: newSuccessorId
	} : void 0);
}
//#endregion
//#region src/pages/workspace/api/template-dependencies.ts
/**
* Template Task Dependencies — REST API Endpoint
*
* Phase 4: Dependency Engine API.
* Supports GET, POST, PUT, DELETE operations.
* All operations require admin permissions.
* Company-scoped — all queries are isolated by company_id.
*
* Follows the same pattern as /workspace/api/calendars.ts
*
* IMPORTANT: This endpoint models dependencies ONLY.
* - NO date calculations
* - NO scheduling logic
* - NO critical path calculations
*/
var template_dependencies_exports = /* @__PURE__ */ __exportAll({
	DELETE: () => DELETE,
	GET: () => GET,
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
	const dependencyId = url.searchParams.get("id");
	if (dependencyId) {
		const result = await getDependency(db, companyId, dependencyId);
		if (!result.success) return json({ error: result.error }, 404);
		return json({
			success: true,
			data: result.data
		});
	}
	const graphAction = url.searchParams.get("graph");
	if (graphAction) {
		const templateId = url.searchParams.get("template_id");
		if (!templateId) return json({ error: "template_id is required for graph operations." }, 400);
		switch (graphAction) {
			case "build": {
				const result = await buildDependencyGraph(db, companyId, templateId);
				if (!result.success) return json({ error: result.error }, 400);
				const graph = result.data;
				const nodesObj = {};
				for (const [key, node] of graph.nodes) nodesObj[key] = node;
				return json({
					success: true,
					data: {
						nodes: nodesObj,
						edges: graph.edges,
						taskIds: graph.taskIds,
						summary: {
							total_tasks: graph.taskIds.length,
							total_edges: graph.edges.length
						}
					}
				});
			}
			case "topological_sort": {
				const graphResult = await buildDependencyGraph(db, companyId, templateId);
				if (!graphResult.success) return json({ error: graphResult.error }, 400);
				return json({
					success: true,
					data: topologicalSort(graphResult.data)
				});
			}
			case "validate": {
				const result = await validateGraph(db, companyId, templateId);
				if (!result.success) return json({ error: result.error }, 400);
				return json({
					success: true,
					data: result.data
				});
			}
			default: return json({ error: `Unknown graph action: ${graphAction}. Valid: build, topological_sort, validate` }, 400);
		}
	}
	const queryAction = url.searchParams.get("query");
	if (queryAction) {
		const templateId = url.searchParams.get("template_id");
		if (!templateId) return json({ error: "template_id is required." }, 400);
		const taskId = url.searchParams.get("task_id");
		if (!taskId) return json({ error: "task_id is required." }, 400);
		switch (queryAction) {
			case "predecessors": return json({
				success: true,
				data: (await getPredecessors(db, companyId, templateId, taskId)).data
			});
			case "successors": return json({
				success: true,
				data: (await getSuccessors(db, companyId, templateId, taskId)).data
			});
			default: return json({ error: `Unknown query action: ${queryAction}. Valid: predecessors, successors` }, 400);
		}
	}
	const templateId = url.searchParams.get("template_id");
	if (!templateId) return json({ error: "template_id is required for listing dependencies." }, 400);
	const options = {};
	const predecessorTaskId = url.searchParams.get("predecessor_task_id");
	if (predecessorTaskId) options.predecessor_task_id = predecessorTaskId;
	const successorTaskId = url.searchParams.get("successor_task_id");
	if (successorTaskId) options.successor_task_id = successorTaskId;
	const dependencyType = url.searchParams.get("dependency_type");
	if (dependencyType) options.dependency_type = dependencyType;
	const isActive = url.searchParams.get("is_active");
	if (isActive === "true") options.is_active = true;
	else if (isActive === "false") options.is_active = false;
	const sortBy = url.searchParams.get("sort_by");
	if (sortBy) options.sort_by = sortBy;
	const sortDir = url.searchParams.get("sort_dir");
	if (sortDir) options.sort_dir = sortDir;
	const page = url.searchParams.get("page");
	if (page) options.page = parseInt(page, 10);
	const perPage = url.searchParams.get("per_page");
	if (perPage) options.per_page = parseInt(perPage, 10);
	const result = await listDependencies(db, companyId, templateId, options);
	return json(result, result.success ? 200 : 400);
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
		const depId = body.dependency_id || body.id;
		if (!depId) return json({ error: "dependency_id is required." }, 400);
		switch (action) {
			case "archive": {
				const result = await archiveDependency(db, companyId, depId, user.id, user.email, ip);
				return json(result, result.success ? 200 : 400);
			}
			case "activate": {
				const result = await activateDependency(db, companyId, depId, user.id, user.email, ip);
				return json(result, result.success ? 200 : 400);
			}
			case "validate": {
				const templateId = body.template_id;
				if (!templateId) return json({ error: "template_id is required for validation." }, 400);
				const result = await validateGraph(db, companyId, templateId);
				return json(result, result.success ? 200 : 400);
			}
			default: return json({ error: `Unknown action: ${action}. Valid: archive, activate, validate` }, 400);
		}
	}
	const templateId = body.template_id || body.project_template_id;
	if (!templateId) return json({ error: "template_id is required." }, 400);
	const result = await createDependency(db, companyId, templateId, {
		predecessor_task_id: body.predecessor_task_id,
		successor_task_id: body.successor_task_id,
		dependency_type: body.dependency_type,
		lag_days: body.lag_days
	}, user.id, user.email, ip);
	if (!result.success) return json(result, result.errors ? 422 : 400);
	return json(result, 201);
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
	const dependencyId = body.id || body.dependency_id;
	if (!dependencyId) return json({ error: "id or dependency_id is required." }, 400);
	const input = {};
	if (body.dependency_type !== void 0) input.dependency_type = body.dependency_type;
	if (body.lag_days !== void 0) input.lag_days = body.lag_days;
	const result = await updateDependency(db, companyId, dependencyId, input, user.id, user.email, ip);
	if (!result.success) return json(result, result.errors ? 422 : 400);
	return json(result);
};
var DELETE = async ({ locals, request }) => {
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
	const dependencyId = body.id || body.dependency_id;
	if (!dependencyId) return json({ error: "id or dependency_id is required." }, 400);
	const result = await deleteDependency(db, companyId, dependencyId, user.id, user.email, ip);
	if (!result.success) return json(result, 400);
	return json(result);
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/template-dependencies@_@ts
var page = () => template_dependencies_exports;
//#endregion
export { page };
