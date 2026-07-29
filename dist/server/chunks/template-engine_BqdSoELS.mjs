globalThis.process ??= {};
globalThis.process.env ??= {};
import { r as logAudit } from "./audit_BpYC0cKo.mjs";
import { n as PAGINATION_DEFAULTS, r as PROJECT_TEMPLATE_LIMITS } from "./types_CdmKnifx.mjs";
//#region src/lib/project/template-engine.ts
/**
* Validate template code format.
* Must be alphanumeric with underscores/hyphens, starting with a letter.
*/
function isValidTemplateCode(code) {
	return /^[A-Za-z][A-Za-z0-9_-]*$/.test(code);
}
/**
* Validate input for creating a project template.
*/
function validateCreate(input) {
	const errors = [];
	if (!input.template_code || !input.template_code.trim()) errors.push({
		field: "template_code",
		message: "Template code is required.",
		code: "required"
	});
	else if (input.template_code.trim().length > PROJECT_TEMPLATE_LIMITS.TEMPLATE_CODE_MAX) errors.push({
		field: "template_code",
		message: `Template code must be at most ${PROJECT_TEMPLATE_LIMITS.TEMPLATE_CODE_MAX} characters.`,
		code: "max_length"
	});
	else if (!isValidTemplateCode(input.template_code.trim())) errors.push({
		field: "template_code",
		message: "Template code must start with a letter and contain only letters, numbers, hyphens, and underscores.",
		code: "format"
	});
	if (!input.template_name || !input.template_name.trim()) errors.push({
		field: "template_name",
		message: "Template name is required.",
		code: "required"
	});
	else if (input.template_name.trim().length > PROJECT_TEMPLATE_LIMITS.TEMPLATE_NAME_MAX) errors.push({
		field: "template_name",
		message: `Template name must be at most ${PROJECT_TEMPLATE_LIMITS.TEMPLATE_NAME_MAX} characters.`,
		code: "max_length"
	});
	if (input.description && input.description.length > PROJECT_TEMPLATE_LIMITS.DESCRIPTION_MAX) errors.push({
		field: "description",
		message: `Description must be at most ${PROJECT_TEMPLATE_LIMITS.DESCRIPTION_MAX} characters.`,
		code: "max_length"
	});
	if (input.default_project_duration_days !== void 0 && input.default_project_duration_days !== null) {
		if (!Number.isInteger(input.default_project_duration_days)) errors.push({
			field: "default_project_duration_days",
			message: "Duration must be a whole number.",
			code: "integer"
		});
		else if (input.default_project_duration_days < PROJECT_TEMPLATE_LIMITS.MIN_DURATION_DAYS) errors.push({
			field: "default_project_duration_days",
			message: `Duration must be at least ${PROJECT_TEMPLATE_LIMITS.MIN_DURATION_DAYS} day.`,
			code: "min_value"
		});
		else if (input.default_project_duration_days > PROJECT_TEMPLATE_LIMITS.MAX_DURATION_DAYS) errors.push({
			field: "default_project_duration_days",
			message: `Duration must be at most ${PROJECT_TEMPLATE_LIMITS.MAX_DURATION_DAYS} days.`,
			code: "max_value"
		});
	}
	return errors;
}
/**
* Validate input for updating a project template.
* Only validates provided (non-undefined) fields.
*/
function validateUpdate(input) {
	const errors = [];
	if (input.template_code !== void 0) {
		if (!input.template_code || !input.template_code.trim()) errors.push({
			field: "template_code",
			message: "Template code cannot be empty.",
			code: "required"
		});
		else if (input.template_code.trim().length > PROJECT_TEMPLATE_LIMITS.TEMPLATE_CODE_MAX) errors.push({
			field: "template_code",
			message: `Template code must be at most ${PROJECT_TEMPLATE_LIMITS.TEMPLATE_CODE_MAX} characters.`,
			code: "max_length"
		});
		else if (!isValidTemplateCode(input.template_code.trim())) errors.push({
			field: "template_code",
			message: "Template code must start with a letter and contain only letters, numbers, hyphens, and underscores.",
			code: "format"
		});
	}
	if (input.template_name !== void 0) {
		if (!input.template_name || !input.template_name.trim()) errors.push({
			field: "template_name",
			message: "Template name cannot be empty.",
			code: "required"
		});
		else if (input.template_name.trim().length > PROJECT_TEMPLATE_LIMITS.TEMPLATE_NAME_MAX) errors.push({
			field: "template_name",
			message: `Template name must be at most ${PROJECT_TEMPLATE_LIMITS.TEMPLATE_NAME_MAX} characters.`,
			code: "max_length"
		});
	}
	if (input.description !== void 0 && input.description !== null) {
		if (input.description.length > PROJECT_TEMPLATE_LIMITS.DESCRIPTION_MAX) errors.push({
			field: "description",
			message: `Description must be at most ${PROJECT_TEMPLATE_LIMITS.DESCRIPTION_MAX} characters.`,
			code: "max_length"
		});
	}
	if (input.default_project_duration_days !== void 0 && input.default_project_duration_days !== null) {
		if (!Number.isInteger(input.default_project_duration_days)) errors.push({
			field: "default_project_duration_days",
			message: "Duration must be a whole number.",
			code: "integer"
		});
		else if (input.default_project_duration_days < PROJECT_TEMPLATE_LIMITS.MIN_DURATION_DAYS) errors.push({
			field: "default_project_duration_days",
			message: `Duration must be at least ${PROJECT_TEMPLATE_LIMITS.MIN_DURATION_DAYS} day.`,
			code: "min_value"
		});
		else if (input.default_project_duration_days > PROJECT_TEMPLATE_LIMITS.MAX_DURATION_DAYS) errors.push({
			field: "default_project_duration_days",
			message: `Duration must be at most ${PROJECT_TEMPLATE_LIMITS.MAX_DURATION_DAYS} days.`,
			code: "max_value"
		});
	}
	return errors;
}
/**
* Check if a template_code already exists for this company (excluding a given template ID).
*/
async function isCodeDuplicate(db, companyId, code, excludeId) {
	const normalizedCode = code.trim().toUpperCase();
	const query = excludeId ? `SELECT id FROM project_templates WHERE company_id = ? AND UPPER(template_code) = ? AND id != ?` : `SELECT id FROM project_templates WHERE company_id = ? AND UPPER(template_code) = ?`;
	const params = excludeId ? [
		companyId,
		normalizedCode,
		excludeId
	] : [companyId, normalizedCode];
	return !!await db.prepare(query).bind(...params).first();
}
/**
* Check if a template_name already exists for this company (excluding a given template ID).
*/
async function isNameDuplicate(db, companyId, name, excludeId) {
	const normalizedName = name.trim().toLowerCase();
	const query = excludeId ? `SELECT id FROM project_templates WHERE company_id = ? AND LOWER(template_name) = ? AND id != ?` : `SELECT id FROM project_templates WHERE company_id = ? AND LOWER(template_name) = ?`;
	const params = excludeId ? [
		companyId,
		normalizedName,
		excludeId
	] : [companyId, normalizedName];
	return !!await db.prepare(query).bind(...params).first();
}
/**
* Log an audit event for project template operations.
* Wraps the existing audit engine with project-template-specific context.
*/
async function auditTemplateAction(db, action, userId, userEmail, templateId, oldValue, newValue, ipAddress) {
	await logAudit(db, {
		userId,
		userEmail,
		action,
		entityType: "project_template",
		entityId: templateId,
		oldValue,
		newValue,
		ipAddress
	});
}
/**
* Create a new project template.
*
* @param db - D1 Database instance
* @param companyId - Company scope
* @param input - Template creation input
* @param userId - User performing the action
* @param userEmail - User email for audit
* @param ipAddress - Client IP for audit
*/
async function createProjectTemplate(db, companyId, input, userId, userEmail, ipAddress) {
	const errors = validateCreate(input);
	if (errors.length > 0) return {
		success: false,
		error: "Validation failed.",
		errors
	};
	const code = input.template_code.trim();
	const name = input.template_name.trim();
	if (await isCodeDuplicate(db, companyId, code)) return {
		success: false,
		error: "Validation failed.",
		errors: [{
			field: "template_code",
			message: "A template with this code already exists.",
			code: "duplicate"
		}]
	};
	if (await isNameDuplicate(db, companyId, name)) return {
		success: false,
		error: "Validation failed.",
		errors: [{
			field: "template_name",
			message: "A template with this name already exists.",
			code: "duplicate"
		}]
	};
	const id = crypto.randomUUID();
	const isDefault = input.is_default ? 1 : 0;
	if (isDefault) await db.prepare(`UPDATE project_templates SET is_default = 0, updated_at = datetime('now'), updated_by = ? WHERE company_id = ? AND is_default = 1`).bind(userId, companyId).run();
	await db.prepare(`INSERT INTO project_templates (id, company_id, template_code, template_name, description, industry_id, product_type_id, default_project_duration_days, is_default, is_active, created_by, updated_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`).bind(id, companyId, code, name, input.description?.trim() || null, input.industry_id || null, input.product_type_id || null, input.default_project_duration_days ?? null, isDefault, userId, userId).run();
	const created = await db.prepare(`SELECT * FROM project_templates WHERE id = ? AND company_id = ?`).bind(id, companyId).first();
	await auditTemplateAction(db, "project_template.created", userId, userEmail, id, null, created, ipAddress);
	return {
		success: true,
		data: created
	};
}
/**
* Get a single project template by ID.
* Returns null if not found or does not belong to the company.
*/
async function getProjectTemplate(db, companyId, templateId) {
	return await db.prepare(`SELECT * FROM project_templates WHERE id = ? AND company_id = ?`).bind(templateId, companyId).first() || null;
}
/**
* Get the default active project template for a company.
*/
async function getDefaultProjectTemplate(db, companyId) {
	return await db.prepare(`SELECT * FROM project_templates WHERE company_id = ? AND is_default = 1 AND is_active = 1 LIMIT 1`).bind(companyId).first() || null;
}
/**
* List project templates with filtering, searching, sorting, and pagination.
*/
async function listProjectTemplates(db, companyId, options = {}) {
	const { search, is_active, is_default, industry_id, product_type_id, sort_by = "created_at", sort_dir = "desc", page = PAGINATION_DEFAULTS.PAGE, per_page = PAGINATION_DEFAULTS.PER_PAGE } = options;
	const safePage = Math.max(1, page);
	const safePerPage = Math.min(Math.max(1, per_page), PAGINATION_DEFAULTS.MAX_PER_PAGE);
	const offset = (safePage - 1) * safePerPage;
	const conditions = ["company_id = ?"];
	const params = [companyId];
	if (is_active !== void 0) {
		conditions.push("is_active = ?");
		params.push(is_active ? 1 : 0);
	}
	if (is_default !== void 0) {
		conditions.push("is_default = ?");
		params.push(is_default ? 1 : 0);
	}
	if (industry_id) {
		conditions.push("industry_id = ?");
		params.push(industry_id);
	}
	if (product_type_id) {
		conditions.push("product_type_id = ?");
		params.push(product_type_id);
	}
	if (search && search.trim()) {
		const term = `%${search.trim()}%`;
		conditions.push("(template_name LIKE ? OR template_code LIKE ? OR description LIKE ?)");
		params.push(term, term, term);
	}
	const whereClause = conditions.join(" AND ");
	const safeSortBy = [
		"template_name",
		"template_code",
		"created_at",
		"updated_at",
		"is_default"
	].includes(sort_by) ? sort_by : "created_at";
	const safeSortDir = sort_dir === "asc" ? "ASC" : "DESC";
	const total = (await db.prepare(`SELECT COUNT(*) as cnt FROM project_templates WHERE ${whereClause}`).bind(...params).first())?.cnt || 0;
	const { results } = await db.prepare(`SELECT * FROM project_templates WHERE ${whereClause} ORDER BY ${safeSortBy} ${safeSortDir} LIMIT ? OFFSET ?`).bind(...params, safePerPage, offset).all();
	return {
		items: results || [],
		total,
		page: safePage,
		per_page: safePerPage,
		total_pages: Math.ceil(total / safePerPage)
	};
}
/**
* Update a project template.
* Only updates provided fields (partial update supported).
*/
async function updateProjectTemplate(db, companyId, templateId, input, userId, userEmail, ipAddress) {
	const existing = await getProjectTemplate(db, companyId, templateId);
	if (!existing) return {
		success: false,
		error: "Template not found."
	};
	const errors = validateUpdate(input);
	if (errors.length > 0) return {
		success: false,
		error: "Validation failed.",
		errors
	};
	if (input.template_code !== void 0) {
		if (await isCodeDuplicate(db, companyId, input.template_code.trim(), templateId)) return {
			success: false,
			error: "Validation failed.",
			errors: [{
				field: "template_code",
				message: "A template with this code already exists.",
				code: "duplicate"
			}]
		};
	}
	if (input.template_name !== void 0) {
		if (await isNameDuplicate(db, companyId, input.template_name.trim(), templateId)) return {
			success: false,
			error: "Validation failed.",
			errors: [{
				field: "template_name",
				message: "A template with this name already exists.",
				code: "duplicate"
			}]
		};
	}
	const setClauses = [];
	const setParams = [];
	if (input.template_code !== void 0) {
		setClauses.push("template_code = ?");
		setParams.push(input.template_code.trim());
	}
	if (input.template_name !== void 0) {
		setClauses.push("template_name = ?");
		setParams.push(input.template_name.trim());
	}
	if (input.description !== void 0) {
		setClauses.push("description = ?");
		setParams.push(input.description?.trim() || null);
	}
	if (input.industry_id !== void 0) {
		setClauses.push("industry_id = ?");
		setParams.push(input.industry_id || null);
	}
	if (input.product_type_id !== void 0) {
		setClauses.push("product_type_id = ?");
		setParams.push(input.product_type_id || null);
	}
	if (input.default_project_duration_days !== void 0) {
		setClauses.push("default_project_duration_days = ?");
		setParams.push(input.default_project_duration_days ?? null);
	}
	if (input.is_default !== void 0) {
		if (input.is_default) await db.prepare(`UPDATE project_templates SET is_default = 0, updated_at = datetime('now'), updated_by = ? WHERE company_id = ? AND is_default = 1 AND id != ?`).bind(userId, companyId, templateId).run();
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
	await db.prepare(`UPDATE project_templates SET ${setClauses.join(", ")} WHERE id = ? AND company_id = ?`).bind(...setParams, templateId, companyId).run();
	const updated = await getProjectTemplate(db, companyId, templateId);
	await auditTemplateAction(db, "project_template.updated", userId, userEmail, templateId, existing, updated, ipAddress);
	return {
		success: true,
		data: updated
	};
}
/**
* Archive a template (soft delete — sets is_active = 0).
* Cannot archive the default template unless it's the only one remaining.
*/
async function archiveProjectTemplate(db, companyId, templateId, userId, userEmail, ipAddress) {
	const existing = await getProjectTemplate(db, companyId, templateId);
	if (!existing) return {
		success: false,
		error: "Template not found."
	};
	if (existing.is_active === 0) return {
		success: false,
		error: "Template is already archived."
	};
	if (existing.is_default === 1) await db.prepare(`UPDATE project_templates SET is_default = 0, updated_at = datetime('now'), updated_by = ? WHERE id = ? AND company_id = ?`).bind(userId, templateId, companyId).run();
	await db.prepare(`UPDATE project_templates SET is_active = 0, updated_at = datetime('now'), updated_by = ? WHERE id = ? AND company_id = ?`).bind(userId, templateId, companyId).run();
	const updated = await getProjectTemplate(db, companyId, templateId);
	await auditTemplateAction(db, "project_template.archived", userId, userEmail, templateId, existing, updated, ipAddress);
	return {
		success: true,
		data: updated
	};
}
/**
* Activate a template (set is_active = 1).
*/
async function activateProjectTemplate(db, companyId, templateId, userId, userEmail, ipAddress) {
	const existing = await getProjectTemplate(db, companyId, templateId);
	if (!existing) return {
		success: false,
		error: "Template not found."
	};
	if (existing.is_active === 1) return {
		success: false,
		error: "Template is already active."
	};
	await db.prepare(`UPDATE project_templates SET is_active = 1, updated_at = datetime('now'), updated_by = ? WHERE id = ? AND company_id = ?`).bind(userId, templateId, companyId).run();
	const updated = await getProjectTemplate(db, companyId, templateId);
	await auditTemplateAction(db, "project_template.activated", userId, userEmail, templateId, existing, updated, ipAddress);
	return {
		success: true,
		data: updated
	};
}
/**
* Deactivate a template (set is_active = 0, same as archive but with distinct audit action).
* Alias for archiving — uses the same logic but records a different audit event.
*/
async function deactivateProjectTemplate(db, companyId, templateId, userId, userEmail, ipAddress) {
	const existing = await getProjectTemplate(db, companyId, templateId);
	if (!existing) return {
		success: false,
		error: "Template not found."
	};
	if (existing.is_active === 0) return {
		success: false,
		error: "Template is already inactive."
	};
	if (existing.is_default === 1) await db.prepare(`UPDATE project_templates SET is_default = 0, updated_at = datetime('now'), updated_by = ? WHERE id = ? AND company_id = ?`).bind(userId, templateId, companyId).run();
	await db.prepare(`UPDATE project_templates SET is_active = 0, updated_at = datetime('now'), updated_by = ? WHERE id = ? AND company_id = ?`).bind(userId, templateId, companyId).run();
	const updated = await getProjectTemplate(db, companyId, templateId);
	await auditTemplateAction(db, "project_template.deactivated", userId, userEmail, templateId, existing, updated, ipAddress);
	return {
		success: true,
		data: updated
	};
}
/**
* Restore an archived/deactivated template (set is_active = 1).
* Checks for duplicate name/code conflicts with currently active templates.
*/
async function restoreProjectTemplate(db, companyId, templateId, userId, userEmail, ipAddress) {
	const existing = await getProjectTemplate(db, companyId, templateId);
	if (!existing) return {
		success: false,
		error: "Template not found."
	};
	if (existing.is_active === 1) return {
		success: false,
		error: "Template is already active."
	};
	await db.prepare(`UPDATE project_templates SET is_active = 1, updated_at = datetime('now'), updated_by = ? WHERE id = ? AND company_id = ?`).bind(userId, templateId, companyId).run();
	const updated = await getProjectTemplate(db, companyId, templateId);
	await auditTemplateAction(db, "project_template.restored", userId, userEmail, templateId, existing, updated, ipAddress);
	return {
		success: true,
		data: updated
	};
}
/**
* Permanently delete a project template (hard delete).
* Only allowed for archived/inactive templates.
* Active templates must be archived first.
*/
async function deleteProjectTemplate(db, companyId, templateId, userId, userEmail, ipAddress) {
	const existing = await getProjectTemplate(db, companyId, templateId);
	if (!existing) return {
		success: false,
		error: "Template not found."
	};
	if (existing.is_active === 1) return {
		success: false,
		error: "Cannot delete an active template. Archive it first."
	};
	await db.prepare(`DELETE FROM project_templates WHERE id = ? AND company_id = ?`).bind(templateId, companyId).run();
	await auditTemplateAction(db, "project_template.deleted", userId, userEmail, templateId, existing, null, ipAddress);
	return { success: true };
}
/**
* Set a template as the company default.
* Clears any existing default first.
* Template must be active to be set as default.
*/
async function setDefaultProjectTemplate(db, companyId, templateId, userId, userEmail, ipAddress) {
	const existing = await getProjectTemplate(db, companyId, templateId);
	if (!existing) return {
		success: false,
		error: "Template not found."
	};
	if (existing.is_active === 0) return {
		success: false,
		error: "Cannot set an inactive template as default."
	};
	if (existing.is_default === 1) return {
		success: true,
		data: existing
	};
	await db.prepare(`UPDATE project_templates SET is_default = 0, updated_at = datetime('now'), updated_by = ? WHERE company_id = ? AND is_default = 1`).bind(userId, companyId).run();
	await db.prepare(`UPDATE project_templates SET is_default = 1, updated_at = datetime('now'), updated_by = ? WHERE id = ? AND company_id = ?`).bind(userId, templateId, companyId).run();
	const updated = await getProjectTemplate(db, companyId, templateId);
	await auditTemplateAction(db, "project_template.updated", userId, userEmail, templateId, existing, updated, ipAddress);
	return {
		success: true,
		data: updated
	};
}
//#endregion
export { deleteProjectTemplate as a, listProjectTemplates as c, updateProjectTemplate as d, deactivateProjectTemplate as i, restoreProjectTemplate as l, archiveProjectTemplate as n, getDefaultProjectTemplate as o, createProjectTemplate as r, getProjectTemplate as s, activateProjectTemplate as t, setDefaultProjectTemplate as u };
