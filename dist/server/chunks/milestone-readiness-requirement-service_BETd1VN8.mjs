globalThis.process ??= {};
globalThis.process.env ??= {};
import { r as logAudit } from "./audit_BpYC0cKo.mjs";
//#region src/lib/project-instance/milestone-readiness-requirement-service.ts
var VALID_REQUIREMENT_TYPES = ["required", "optional"];
var VALID_COMPLETION_CRITERIA = [
	"completed",
	"approved",
	"evidence_submitted"
];
var DEFAULT_PAGE = 1;
var DEFAULT_PER_PAGE = 50;
async function auditLog(db, action, userId, userEmail, entityId, oldValue, newValue, ipAddress) {
	await logAudit(db, {
		userId,
		userEmail,
		action,
		entityType: "milestone_readiness_requirement",
		entityId,
		oldValue,
		newValue,
		ipAddress
	});
}
function validateCreateInput(input) {
	const errors = [];
	if (!input.project_id || !input.project_id.trim()) errors.push({
		field: "project_id",
		message: "Project ID is required.",
		code: "required"
	});
	if (!input.milestone_task_id || !input.milestone_task_id.trim()) errors.push({
		field: "milestone_task_id",
		message: "Milestone task ID is required.",
		code: "required"
	});
	if (!input.required_task_id || !input.required_task_id.trim()) errors.push({
		field: "required_task_id",
		message: "Required task ID is required.",
		code: "required"
	});
	if (input.milestone_task_id && input.required_task_id && input.milestone_task_id === input.required_task_id) errors.push({
		field: "required_task_id",
		message: "Required task cannot be the same as the milestone task.",
		code: "self_reference"
	});
	if (input.requirement_type && !VALID_REQUIREMENT_TYPES.includes(input.requirement_type)) errors.push({
		field: "requirement_type",
		message: "Must be \"required\" or \"optional\".",
		code: "invalid_value"
	});
	if (input.completion_criteria && !VALID_COMPLETION_CRITERIA.includes(input.completion_criteria)) errors.push({
		field: "completion_criteria",
		message: "Must be \"completed\", \"approved\", or \"evidence_submitted\".",
		code: "invalid_value"
	});
	if (input.sort_order !== void 0 && input.sort_order !== null) {
		if (!Number.isInteger(input.sort_order) || input.sort_order < 0) errors.push({
			field: "sort_order",
			message: "Sort order must be a non-negative integer.",
			code: "invalid_value"
		});
	}
	return errors;
}
function validateUpdateInput(input) {
	const errors = [];
	if (input.requirement_type !== void 0 && !VALID_REQUIREMENT_TYPES.includes(input.requirement_type)) errors.push({
		field: "requirement_type",
		message: "Must be \"required\" or \"optional\".",
		code: "invalid_value"
	});
	if (input.completion_criteria !== void 0 && !VALID_COMPLETION_CRITERIA.includes(input.completion_criteria)) errors.push({
		field: "completion_criteria",
		message: "Must be \"completed\", \"approved\", or \"evidence_submitted\".",
		code: "invalid_value"
	});
	if (input.sort_order !== void 0 && input.sort_order !== null) {
		if (!Number.isInteger(input.sort_order) || input.sort_order < 0) errors.push({
			field: "sort_order",
			message: "Sort order must be a non-negative integer.",
			code: "invalid_value"
		});
	}
	return errors;
}
/**
* Create a new milestone readiness requirement.
*
* Validates that:
* - milestone_task_id exists, belongs to the project, and is a milestone (is_milestone=1)
* - required_task_id exists and belongs to the same project
* - No duplicate mapping already exists
* - Company isolation is maintained
*/
async function createRequirement(db, companyId, input, userId, userEmail, ipAddress) {
	const errors = validateCreateInput(input);
	if (errors.length > 0) return {
		success: false,
		error: errors[0].message,
		errors
	};
	const milestoneTask = await db.prepare(`SELECT id, project_id, company_id, is_milestone FROM project_tasks WHERE id = ? AND company_id = ?`).bind(input.milestone_task_id, companyId).first();
	if (!milestoneTask) return {
		success: false,
		error: "Milestone task not found.",
		errors: [{
			field: "milestone_task_id",
			message: "Milestone task not found.",
			code: "not_found"
		}]
	};
	if (milestoneTask.project_id !== input.project_id) return {
		success: false,
		error: "Milestone task does not belong to the specified project.",
		errors: [{
			field: "milestone_task_id",
			message: "Milestone task does not belong to the specified project.",
			code: "wrong_project"
		}]
	};
	if (milestoneTask.is_milestone !== 1) return {
		success: false,
		error: "The specified task is not a milestone.",
		errors: [{
			field: "milestone_task_id",
			message: "The specified task is not a milestone (is_milestone must be 1).",
			code: "not_milestone"
		}]
	};
	const requiredTask = await db.prepare(`SELECT id, project_id, company_id FROM project_tasks WHERE id = ? AND company_id = ?`).bind(input.required_task_id, companyId).first();
	if (!requiredTask) return {
		success: false,
		error: "Required task not found.",
		errors: [{
			field: "required_task_id",
			message: "Required task not found.",
			code: "not_found"
		}]
	};
	if (requiredTask.project_id !== input.project_id) return {
		success: false,
		error: "Required task does not belong to the specified project.",
		errors: [{
			field: "required_task_id",
			message: "Required task does not belong to the specified project.",
			code: "wrong_project"
		}]
	};
	if (await db.prepare(`SELECT id FROM milestone_readiness_requirements WHERE project_id = ? AND milestone_task_id = ? AND required_task_id = ? AND company_id = ?`).bind(input.project_id, input.milestone_task_id, input.required_task_id, companyId).first()) return {
		success: false,
		error: "This requirement mapping already exists.",
		errors: [{
			field: "required_task_id",
			message: "Duplicate requirement: this task is already mapped to this milestone.",
			code: "duplicate"
		}]
	};
	const id = crypto.randomUUID();
	const now = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	await db.prepare(`INSERT INTO milestone_readiness_requirements (id, company_id, project_id, milestone_task_id, required_task_id, requirement_type, completion_criteria, sort_order, notes, is_active, created_by, updated_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`).bind(id, companyId, input.project_id, input.milestone_task_id, input.required_task_id, input.requirement_type || "required", input.completion_criteria || "completed", input.sort_order ?? 0, input.notes || null, userId, userId, now, now).run();
	const created = await db.prepare(`SELECT * FROM milestone_readiness_requirements WHERE id = ?`).bind(id).first();
	await auditLog(db, "milestone_readiness_requirement.created", userId, userEmail, id, null, created, ipAddress);
	return {
		success: true,
		data: created
	};
}
/**
* Update an existing milestone readiness requirement.
*/
async function updateRequirement(db, companyId, requirementId, input, userId, userEmail, ipAddress) {
	const errors = validateUpdateInput(input);
	if (errors.length > 0) return {
		success: false,
		error: errors[0].message,
		errors
	};
	const existing = await db.prepare(`SELECT * FROM milestone_readiness_requirements WHERE id = ? AND company_id = ?`).bind(requirementId, companyId).first();
	if (!existing) return {
		success: false,
		error: "Requirement not found.",
		errors: [{
			field: "id",
			message: "Requirement not found.",
			code: "not_found"
		}]
	};
	const setClauses = [];
	const params = [];
	if (input.requirement_type !== void 0) {
		setClauses.push("requirement_type = ?");
		params.push(input.requirement_type);
	}
	if (input.completion_criteria !== void 0) {
		setClauses.push("completion_criteria = ?");
		params.push(input.completion_criteria);
	}
	if (input.sort_order !== void 0) {
		setClauses.push("sort_order = ?");
		params.push(input.sort_order);
	}
	if (input.notes !== void 0) {
		setClauses.push("notes = ?");
		params.push(input.notes);
	}
	if (input.is_active !== void 0) {
		setClauses.push("is_active = ?");
		params.push(input.is_active ? 1 : 0);
	}
	if (setClauses.length === 0) return {
		success: true,
		data: existing
	};
	setClauses.push("updated_by = ?");
	params.push(userId);
	setClauses.push("updated_at = datetime('now')");
	params.push(requirementId);
	params.push(companyId);
	await db.prepare(`UPDATE milestone_readiness_requirements SET ${setClauses.join(", ")} WHERE id = ? AND company_id = ?`).bind(...params).run();
	const updated = await db.prepare(`SELECT * FROM milestone_readiness_requirements WHERE id = ?`).bind(requirementId).first();
	let auditAction = "milestone_readiness_requirement.updated";
	if (input.is_active === false && existing.is_active === 1) auditAction = "milestone_readiness_requirement.deactivated";
	else if (input.is_active === true && existing.is_active === 0) auditAction = "milestone_readiness_requirement.activated";
	await auditLog(db, auditAction, userId, userEmail, requirementId, existing, updated, ipAddress);
	return {
		success: true,
		data: updated
	};
}
/**
* Delete (deactivate) a milestone readiness requirement.
* Performs soft delete by setting is_active = 0.
*/
async function deleteRequirement(db, companyId, requirementId, userId, userEmail, ipAddress) {
	const existing = await db.prepare(`SELECT * FROM milestone_readiness_requirements WHERE id = ? AND company_id = ?`).bind(requirementId, companyId).first();
	if (!existing) return {
		success: false,
		error: "Requirement not found.",
		errors: [{
			field: "id",
			message: "Requirement not found.",
			code: "not_found"
		}]
	};
	await db.prepare(`UPDATE milestone_readiness_requirements SET is_active = 0, updated_by = ?, updated_at = datetime('now') WHERE id = ? AND company_id = ?`).bind(userId, requirementId, companyId).run();
	await auditLog(db, "milestone_readiness_requirement.deleted", userId, userEmail, requirementId, existing, null, ipAddress);
	return { success: true };
}
/**
* Get a single requirement by ID with company isolation.
*/
async function getRequirement(db, companyId, requirementId) {
	return db.prepare(`SELECT * FROM milestone_readiness_requirements WHERE id = ? AND company_id = ?`).bind(requirementId, companyId).first();
}
/**
* List requirements for a milestone with pagination, filtering, and sorting.
*/
async function listRequirements(db, companyId, projectId, milestoneTaskId, options) {
	const page = options?.page || DEFAULT_PAGE;
	const perPage = options?.per_page || DEFAULT_PER_PAGE;
	const offset = (page - 1) * perPage;
	const sortBy = options?.sort_by || "sort_order";
	const sortDir = options?.sort_dir || "asc";
	const whereClauses = [
		"company_id = ?",
		"project_id = ?",
		"milestone_task_id = ?"
	];
	const whereParams = [
		companyId,
		projectId,
		milestoneTaskId
	];
	if (options?.is_active !== void 0) {
		whereClauses.push("is_active = ?");
		whereParams.push(options.is_active ? 1 : 0);
	}
	if (options?.requirement_type) {
		whereClauses.push("requirement_type = ?");
		whereParams.push(options.requirement_type);
	}
	const whereSQL = whereClauses.join(" AND ");
	const total = (await db.prepare(`SELECT COUNT(*) as cnt FROM milestone_readiness_requirements WHERE ${whereSQL}`).bind(...whereParams).first())?.cnt || 0;
	return {
		items: (await db.prepare(`SELECT * FROM milestone_readiness_requirements WHERE ${whereSQL} ORDER BY ${sortBy} ${sortDir} LIMIT ? OFFSET ?`).bind(...whereParams, perPage, offset).all()).results || [],
		total,
		page,
		per_page: perPage,
		total_pages: Math.ceil(total / perPage)
	};
}
/**
* List all active requirements for a milestone (no pagination).
* Used by the future readiness calculation engine.
*/
async function listMilestoneRequirements(db, companyId, projectId, milestoneTaskId) {
	return (await db.prepare(`SELECT * FROM milestone_readiness_requirements WHERE company_id = ? AND project_id = ? AND milestone_task_id = ? AND is_active = 1 ORDER BY sort_order ASC`).bind(companyId, projectId, milestoneTaskId).all()).results || [];
}
//#endregion
export { listRequirements as a, listMilestoneRequirements as i, deleteRequirement as n, updateRequirement as o, getRequirement as r, createRequirement as t };
