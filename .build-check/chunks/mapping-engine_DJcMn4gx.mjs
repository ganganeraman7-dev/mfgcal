globalThis.process ??= {};
globalThis.process.env ??= {};
import { r as logAudit } from "./audit_BpYC0cKo.mjs";
import { n as PAGINATION_DEFAULTS } from "./types_CdmKnifx.mjs";
//#region src/lib/project/mapping-engine.ts
/**
* Validate input for creating a mapping.
*/
function validateCreate(input) {
	const errors = [];
	if (!input.workflow_template_id || !input.workflow_template_id.trim()) errors.push({
		field: "workflow_template_id",
		message: "Workflow template is required.",
		code: "required"
	});
	if (!input.project_template_id || !input.project_template_id.trim()) errors.push({
		field: "project_template_id",
		message: "Project template is required.",
		code: "required"
	});
	return errors;
}
/**
* Validate input for updating a mapping.
*/
function validateUpdate(input) {
	const errors = [];
	if (input.workflow_template_id !== void 0) {
		if (!input.workflow_template_id || !input.workflow_template_id.trim()) errors.push({
			field: "workflow_template_id",
			message: "Workflow template cannot be empty.",
			code: "required"
		});
	}
	if (input.project_template_id !== void 0) {
		if (!input.project_template_id || !input.project_template_id.trim()) errors.push({
			field: "project_template_id",
			message: "Project template cannot be empty.",
			code: "required"
		});
	}
	return errors;
}
/**
* Verify a workflow template exists and belongs to the company.
*/
async function workflowTemplateExists(db, companyId, templateId) {
	return !!await db.prepare(`SELECT id FROM workflow_templates WHERE id = ? AND company_id = ?`).bind(templateId, companyId).first();
}
/**
* Verify a project template exists, belongs to the company, and is active.
*/
async function projectTemplateExists(db, companyId, templateId) {
	return !!await db.prepare(`SELECT id FROM project_templates WHERE id = ? AND company_id = ? AND is_active = 1`).bind(templateId, companyId).first();
}
/**
* Check if a mapping already exists for this workflow + project template pair.
*/
async function isDuplicateMapping(db, companyId, workflowTemplateId, projectTemplateId, excludeId) {
	const query = excludeId ? `SELECT id FROM rfq_project_template_mappings WHERE company_id = ? AND workflow_template_id = ? AND project_template_id = ? AND id != ?` : `SELECT id FROM rfq_project_template_mappings WHERE company_id = ? AND workflow_template_id = ? AND project_template_id = ?`;
	const params = excludeId ? [
		companyId,
		workflowTemplateId,
		projectTemplateId,
		excludeId
	] : [
		companyId,
		workflowTemplateId,
		projectTemplateId
	];
	return !!await db.prepare(query).bind(...params).first();
}
/**
* Log an audit event for mapping operations.
*/
async function auditMappingAction(db, action, userId, userEmail, mappingId, oldValue, newValue, ipAddress) {
	await logAudit(db, {
		userId,
		userEmail,
		action,
		entityType: "rfq_project_template_mapping",
		entityId: mappingId,
		oldValue,
		newValue,
		ipAddress
	});
}
/**
* Create a new RFQ ↔ Project Template mapping.
*
* Business Rules:
*   - Workflow template must exist and belong to company
*   - Project template must exist, be active, and belong to company
*   - No duplicate mappings for the same pair
*   - Only one default mapping per workflow template (if is_default = true,
*     clears existing defaults for that workflow template)
*/
async function createMapping(db, companyId, input, userId, userEmail, ipAddress) {
	const errors = validateCreate(input);
	if (errors.length > 0) return {
		success: false,
		error: "Validation failed.",
		errors
	};
	const workflowId = input.workflow_template_id.trim();
	const projectId = input.project_template_id.trim();
	if (!await workflowTemplateExists(db, companyId, workflowId)) return {
		success: false,
		error: "Validation failed.",
		errors: [{
			field: "workflow_template_id",
			message: "Workflow template not found or does not belong to this company.",
			code: "not_found"
		}]
	};
	if (!await projectTemplateExists(db, companyId, projectId)) return {
		success: false,
		error: "Validation failed.",
		errors: [{
			field: "project_template_id",
			message: "Project template not found, inactive, or does not belong to this company.",
			code: "not_found"
		}]
	};
	if (await isDuplicateMapping(db, companyId, workflowId, projectId)) return {
		success: false,
		error: "Validation failed.",
		errors: [{
			field: "workflow_template_id",
			message: "This mapping already exists.",
			code: "duplicate"
		}]
	};
	const id = crypto.randomUUID();
	const isDefault = input.is_default !== false ? 1 : 0;
	if (isDefault) await db.prepare(`UPDATE rfq_project_template_mappings SET is_default = 0, updated_at = datetime('now'), updated_by = ? WHERE company_id = ? AND workflow_template_id = ? AND is_default = 1`).bind(userId, companyId, workflowId).run();
	await db.prepare(`INSERT INTO rfq_project_template_mappings (id, company_id, workflow_template_id, project_template_id, is_default, created_by, updated_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`).bind(id, companyId, workflowId, projectId, isDefault, userId, userId).run();
	const created = await db.prepare(`SELECT * FROM rfq_project_template_mappings WHERE id = ? AND company_id = ?`).bind(id, companyId).first();
	await auditMappingAction(db, "rfq_project_mapping.created", userId, userEmail, id, null, created, ipAddress);
	return {
		success: true,
		data: created
	};
}
/**
* Get a single mapping by ID.
*/
async function getMapping(db, companyId, mappingId) {
	return await db.prepare(`SELECT * FROM rfq_project_template_mappings WHERE id = ? AND company_id = ?`).bind(mappingId, companyId).first() || null;
}
/**
* Get a single mapping by ID with joined template names.
*/
async function getMappingWithNames(db, companyId, mappingId) {
	return await db.prepare(`SELECT m.*,
            wt.name as workflow_template_name,
            pt.template_name as project_template_name,
            pt.template_code as project_template_code
     FROM rfq_project_template_mappings m
     LEFT JOIN workflow_templates wt ON m.workflow_template_id = wt.id
     LEFT JOIN project_templates pt ON m.project_template_id = pt.id
     WHERE m.id = ? AND m.company_id = ?`).bind(mappingId, companyId).first() || null;
}
/**
* List mappings with filtering, searching, sorting, and pagination.
* Returns mappings with joined workflow and project template names.
*/
async function listMappings(db, companyId, options = {}) {
	const { search, workflow_template_id, project_template_id, is_default, sort_by = "created_at", sort_dir = "desc", page = PAGINATION_DEFAULTS.PAGE, per_page = PAGINATION_DEFAULTS.PER_PAGE } = options;
	const safePage = Math.max(1, page);
	const safePerPage = Math.min(Math.max(1, per_page), PAGINATION_DEFAULTS.MAX_PER_PAGE);
	const offset = (safePage - 1) * safePerPage;
	const conditions = ["m.company_id = ?"];
	const params = [companyId];
	if (workflow_template_id) {
		conditions.push("m.workflow_template_id = ?");
		params.push(workflow_template_id);
	}
	if (project_template_id) {
		conditions.push("m.project_template_id = ?");
		params.push(project_template_id);
	}
	if (is_default !== void 0) {
		conditions.push("m.is_default = ?");
		params.push(is_default ? 1 : 0);
	}
	if (search && search.trim()) {
		const term = `%${search.trim()}%`;
		conditions.push("(wt.name LIKE ? OR pt.template_name LIKE ? OR pt.template_code LIKE ?)");
		params.push(term, term, term);
	}
	const whereClause = conditions.join(" AND ");
	const safeSortBy = [
		"created_at",
		"updated_at",
		"workflow_template_name",
		"project_template_name"
	].includes(sort_by) ? {
		"created_at": "m.created_at",
		"updated_at": "m.updated_at",
		"workflow_template_name": "wt.name",
		"project_template_name": "pt.template_name"
	}[sort_by] : "m.created_at";
	const safeSortDir = sort_dir === "asc" ? "ASC" : "DESC";
	const total = (await db.prepare(`SELECT COUNT(*) as cnt
     FROM rfq_project_template_mappings m
     LEFT JOIN workflow_templates wt ON m.workflow_template_id = wt.id
     LEFT JOIN project_templates pt ON m.project_template_id = pt.id
     WHERE ${whereClause}`).bind(...params).first())?.cnt || 0;
	const { results } = await db.prepare(`SELECT m.*,
            wt.name as workflow_template_name,
            pt.template_name as project_template_name,
            pt.template_code as project_template_code
     FROM rfq_project_template_mappings m
     LEFT JOIN workflow_templates wt ON m.workflow_template_id = wt.id
     LEFT JOIN project_templates pt ON m.project_template_id = pt.id
     WHERE ${whereClause}
     ORDER BY ${safeSortBy} ${safeSortDir}
     LIMIT ? OFFSET ?`).bind(...params, safePerPage, offset).all();
	return {
		items: results || [],
		total,
		page: safePage,
		per_page: safePerPage,
		total_pages: Math.ceil(total / safePerPage)
	};
}
/**
* Update a mapping.
* Only updates provided fields (partial update supported).
*/
async function updateMapping(db, companyId, mappingId, input, userId, userEmail, ipAddress) {
	const existing = await getMapping(db, companyId, mappingId);
	if (!existing) return {
		success: false,
		error: "Mapping not found."
	};
	const errors = validateUpdate(input);
	if (errors.length > 0) return {
		success: false,
		error: "Validation failed.",
		errors
	};
	const workflowId = input.workflow_template_id?.trim() || existing.workflow_template_id;
	const projectId = input.project_template_id?.trim() || existing.project_template_id;
	if (input.workflow_template_id !== void 0 && input.workflow_template_id !== existing.workflow_template_id) {
		if (!await workflowTemplateExists(db, companyId, workflowId)) return {
			success: false,
			error: "Validation failed.",
			errors: [{
				field: "workflow_template_id",
				message: "Workflow template not found or does not belong to this company.",
				code: "not_found"
			}]
		};
	}
	if (input.project_template_id !== void 0 && input.project_template_id !== existing.project_template_id) {
		if (!await projectTemplateExists(db, companyId, projectId)) return {
			success: false,
			error: "Validation failed.",
			errors: [{
				field: "project_template_id",
				message: "Project template not found, inactive, or does not belong to this company.",
				code: "not_found"
			}]
		};
	}
	if (input.workflow_template_id !== void 0 || input.project_template_id !== void 0) {
		if (await isDuplicateMapping(db, companyId, workflowId, projectId, mappingId)) return {
			success: false,
			error: "Validation failed.",
			errors: [{
				field: "workflow_template_id",
				message: "This mapping already exists.",
				code: "duplicate"
			}]
		};
	}
	const setClauses = [];
	const setParams = [];
	if (input.workflow_template_id !== void 0) {
		setClauses.push("workflow_template_id = ?");
		setParams.push(workflowId);
	}
	if (input.project_template_id !== void 0) {
		setClauses.push("project_template_id = ?");
		setParams.push(projectId);
	}
	if (input.is_default !== void 0) {
		if (input.is_default) await db.prepare(`UPDATE rfq_project_template_mappings SET is_default = 0, updated_at = datetime('now'), updated_by = ? WHERE company_id = ? AND workflow_template_id = ? AND is_default = 1 AND id != ?`).bind(userId, companyId, workflowId, mappingId).run();
		setClauses.push("is_default = ?");
		setParams.push(input.is_default ? 1 : 0);
	}
	if (setClauses.length === 0) return {
		success: true,
		data: existing
	};
	setClauses.push("updated_at = datetime('now')");
	setClauses.push("updated_by = ?");
	setParams.push(userId);
	await db.prepare(`UPDATE rfq_project_template_mappings SET ${setClauses.join(", ")} WHERE id = ? AND company_id = ?`).bind(...setParams, mappingId, companyId).run();
	const updated = await getMapping(db, companyId, mappingId);
	await auditMappingAction(db, input.is_default !== void 0 ? "rfq_project_mapping.default_changed" : "rfq_project_mapping.updated", userId, userEmail, mappingId, existing, updated, ipAddress);
	return {
		success: true,
		data: updated
	};
}
/**
* Delete a mapping (hard delete).
*/
async function deleteMapping(db, companyId, mappingId, userId, userEmail, ipAddress) {
	const existing = await getMapping(db, companyId, mappingId);
	if (!existing) return {
		success: false,
		error: "Mapping not found."
	};
	await db.prepare(`DELETE FROM rfq_project_template_mappings WHERE id = ? AND company_id = ?`).bind(mappingId, companyId).run();
	await auditMappingAction(db, "rfq_project_mapping.deleted", userId, userEmail, mappingId, existing, null, ipAddress);
	return { success: true };
}
/**
* Auto-suggest a Project Template for a given Workflow Template.
*
* Returns the default mapping's project template. If no default exists,
* returns the most recently created mapping for that workflow template.
*
* This is the core "suggestion" logic used when an RFQ is won and
* the user needs to select a Project Template.
*/
async function suggestProjectTemplate(db, companyId, workflowTemplateId) {
	const defaultMapping = await db.prepare(`SELECT m.id as mapping_id, m.project_template_id, m.is_default,
            pt.template_name as project_template_name,
            pt.template_code as project_template_code
     FROM rfq_project_template_mappings m
     JOIN project_templates pt ON m.project_template_id = pt.id AND pt.is_active = 1
     WHERE m.company_id = ? AND m.workflow_template_id = ? AND m.is_default = 1
     LIMIT 1`).bind(companyId, workflowTemplateId).first();
	if (defaultMapping) return {
		project_template_id: defaultMapping.project_template_id,
		project_template_name: defaultMapping.project_template_name,
		project_template_code: defaultMapping.project_template_code,
		is_default: true,
		mapping_id: defaultMapping.mapping_id
	};
	const fallback = await db.prepare(`SELECT m.id as mapping_id, m.project_template_id, m.is_default,
            pt.template_name as project_template_name,
            pt.template_code as project_template_code
     FROM rfq_project_template_mappings m
     JOIN project_templates pt ON m.project_template_id = pt.id AND pt.is_active = 1
     WHERE m.company_id = ? AND m.workflow_template_id = ?
     ORDER BY m.created_at DESC
     LIMIT 1`).bind(companyId, workflowTemplateId).first();
	if (fallback) return {
		project_template_id: fallback.project_template_id,
		project_template_name: fallback.project_template_name,
		project_template_code: fallback.project_template_code,
		is_default: fallback.is_default === 1,
		mapping_id: fallback.mapping_id
	};
	return null;
}
/**
* Get all Project Template suggestions for a Workflow Template.
* Returns all active mappings, with the default one marked.
* Used in the project creation UI where the user can override the suggestion.
*/
async function getAllSuggestionsForWorkflow(db, companyId, workflowTemplateId) {
	const { results } = await db.prepare(`SELECT m.id as mapping_id, m.project_template_id, m.is_default,
            pt.template_name as project_template_name,
            pt.template_code as project_template_code
     FROM rfq_project_template_mappings m
     JOIN project_templates pt ON m.project_template_id = pt.id AND pt.is_active = 1
     WHERE m.company_id = ? AND m.workflow_template_id = ?
     ORDER BY m.is_default DESC, m.created_at DESC`).bind(companyId, workflowTemplateId).all();
	return (results || []).map((r) => ({
		project_template_id: r.project_template_id,
		project_template_name: r.project_template_name,
		project_template_code: r.project_template_code,
		is_default: r.is_default === 1,
		mapping_id: r.mapping_id
	}));
}
/**
* Validate that a user's manual override (chosen project template)
* is valid for project creation.
*
* Rules:
*   - Project template must exist
*   - Project template must be active
*   - Project template must belong to the same company
*
* This does NOT require a mapping to exist — users can select any
* valid project template as an override.
*/
async function validateOverride(db, companyId, projectTemplateId) {
	const template = await db.prepare(`SELECT id, template_name FROM project_templates WHERE id = ? AND company_id = ? AND is_active = 1`).bind(projectTemplateId, companyId).first();
	if (!template) return {
		success: false,
		error: "Validation failed.",
		errors: [{
			field: "project_template_id",
			message: "Project template not found, inactive, or does not belong to this company.",
			code: "not_found"
		}]
	};
	return {
		success: true,
		data: {
			project_template_id: template.id,
			project_template_name: template.template_name
		}
	};
}
/**
* Set a mapping as the default for its workflow template.
* Clears any existing default for that workflow template.
*/
async function setDefaultMapping(db, companyId, mappingId, userId, userEmail, ipAddress) {
	const existing = await getMapping(db, companyId, mappingId);
	if (!existing) return {
		success: false,
		error: "Mapping not found."
	};
	if (existing.is_default === 1) return {
		success: true,
		data: existing
	};
	await db.prepare(`UPDATE rfq_project_template_mappings SET is_default = 0, updated_at = datetime('now'), updated_by = ? WHERE company_id = ? AND workflow_template_id = ? AND is_default = 1`).bind(userId, companyId, existing.workflow_template_id).run();
	await db.prepare(`UPDATE rfq_project_template_mappings SET is_default = 1, updated_at = datetime('now'), updated_by = ? WHERE id = ? AND company_id = ?`).bind(userId, mappingId, companyId).run();
	const updated = await getMapping(db, companyId, mappingId);
	await auditMappingAction(db, "rfq_project_mapping.default_changed", userId, userEmail, mappingId, existing, updated, ipAddress);
	return {
		success: true,
		data: updated
	};
}
//#endregion
export { getMappingWithNames as a, suggestProjectTemplate as c, getMapping as i, updateMapping as l, deleteMapping as n, listMappings as o, getAllSuggestionsForWorkflow as r, setDefaultMapping as s, createMapping as t, validateOverride as u };
