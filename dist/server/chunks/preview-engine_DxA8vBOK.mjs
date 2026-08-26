globalThis.process ??= {};
globalThis.process.env ??= {};
import { r as logAudit } from "./audit_BpYC0cKo.mjs";
//#region src/lib/project/validation-engine.ts
/**
* Log an audit event for validation operations.
*/
async function auditValidationAction(db, action, userId, userEmail, templateId, details, ipAddress) {
	await logAudit(db, {
		userId,
		userEmail,
		action,
		entityType: "project_template_validation",
		entityId: templateId,
		newValue: details,
		ipAddress
	});
}
/**
* Validate template-level fields (required fields, active status, etc.)
*/
function validateTemplateFields(template) {
	const items = [];
	if (!template.template_code || !template.template_code.trim()) items.push({
		level: "error",
		category: "template",
		field: "template_code",
		message: "Template code is required.",
		code: "template.code_required"
	});
	if (!template.template_name || !template.template_name.trim()) items.push({
		level: "error",
		category: "template",
		field: "template_name",
		message: "Template name is required.",
		code: "template.name_required"
	});
	if (!template.is_active) items.push({
		level: "warning",
		category: "template",
		field: "is_active",
		message: "Template is not active. It cannot be used for new projects until activated.",
		code: "template.inactive"
	});
	if (!template.description || !template.description.trim()) items.push({
		level: "info",
		category: "template",
		field: "description",
		message: "Template has no description. Adding a description helps administrators understand its purpose.",
		code: "template.no_description"
	});
	if (!template.default_project_duration_days) items.push({
		level: "info",
		category: "template",
		field: "default_project_duration_days",
		message: "No default project duration set. Duration will be calculated from milestone sum.",
		code: "template.no_default_duration"
	});
	return items;
}
/**
* Validate version-level fields (lifecycle state, published state)
*/
function validateVersionFields(template) {
	const items = [];
	if (template.version_status === "deprecated") items.push({
		level: "error",
		category: "version",
		field: "version_status",
		message: "Template version is deprecated and cannot be used for project generation.",
		code: "version.deprecated"
	});
	if (template.version_status === "archived") items.push({
		level: "warning",
		category: "version",
		field: "version_status",
		message: "Template version is archived. Restore to draft before publishing.",
		code: "version.archived"
	});
	if (template.version_status === "draft") items.push({
		level: "info",
		category: "version",
		field: "version_status",
		message: "Template is in draft state. Publish when ready for use.",
		code: "version.draft"
	});
	if (!template.version_number || template.version_number < 1) items.push({
		level: "error",
		category: "version",
		field: "version_number",
		message: "Template has an invalid version number.",
		code: "version.invalid_number"
	});
	return items;
}
/**
* Validate milestone completeness and consistency.
*/
function validateMilestones(milestones) {
	const items = [];
	if (milestones.length === 0) {
		items.push({
			level: "error",
			category: "milestones",
			field: null,
			message: "Template has no milestones. At least one milestone is required.",
			code: "milestones.none_exist"
		});
		return items;
	}
	const activeMilestones = milestones.filter((m) => m.is_active);
	const sequenceNos = activeMilestones.map((m) => m.sequence_no);
	const duplicateSequences = sequenceNos.filter((seq, idx) => sequenceNos.indexOf(seq) !== idx);
	if (duplicateSequences.length > 0) {
		const unique = [...new Set(duplicateSequences)];
		items.push({
			level: "error",
			category: "milestones",
			field: "sequence_no",
			message: `Duplicate sequence numbers found: ${unique.join(", ")}. Each milestone must have a unique sequence number.`,
			code: "milestones.duplicate_sequence"
		});
	}
	const codes = activeMilestones.map((m) => m.milestone_code.toLowerCase());
	const duplicateCodes = codes.filter((code, idx) => codes.indexOf(code) !== idx);
	if (duplicateCodes.length > 0) {
		const unique = [...new Set(duplicateCodes)];
		items.push({
			level: "error",
			category: "milestones",
			field: "milestone_code",
			message: `Duplicate milestone codes found: ${unique.join(", ")}. Each milestone must have a unique code.`,
			code: "milestones.duplicate_code"
		});
	}
	for (const milestone of activeMilestones) {
		if (!milestone.milestone_name || !milestone.milestone_name.trim()) items.push({
			level: "error",
			category: "milestones",
			field: "milestone_name",
			message: `Milestone "${milestone.milestone_code}" has an empty name.`,
			code: "milestones.empty_name"
		});
		if (milestone.estimated_duration_days !== null && milestone.estimated_duration_days !== void 0) {
			if (milestone.estimated_duration_days < 0) items.push({
				level: "error",
				category: "milestones",
				field: "estimated_duration_days",
				message: `Milestone "${milestone.milestone_code}" has an invalid duration (${milestone.estimated_duration_days}). Duration must be at least 0 days.`,
				code: "milestones.invalid_duration"
			});
			if (milestone.estimated_duration_days > 365) items.push({
				level: "warning",
				category: "milestones",
				field: "estimated_duration_days",
				message: `Milestone "${milestone.milestone_code}" has a duration of ${milestone.estimated_duration_days} days (over 1 year). Verify this is intended.`,
				code: "milestones.long_duration"
			});
		} else items.push({
			level: "warning",
			category: "milestones",
			field: "estimated_duration_days",
			message: `Milestone "${milestone.milestone_code}" has no estimated duration. Schedule calculations will be incomplete.`,
			code: "milestones.no_duration"
		});
	}
	for (const milestone of activeMilestones) if (milestone.sequence_no < 1) items.push({
		level: "error",
		category: "milestones",
		field: "sequence_no",
		message: `Milestone "${milestone.milestone_code}" has an invalid sequence number (${milestone.sequence_no}).`,
		code: "milestones.invalid_sequence"
	});
	if (activeMilestones.filter((m) => m.is_required).length === 0) items.push({
		level: "warning",
		category: "milestones",
		field: "is_required",
		message: "No milestones are marked as required. Consider marking critical milestones as required.",
		code: "milestones.none_required"
	});
	if (activeMilestones.length === 1) items.push({
		level: "info",
		category: "milestones",
		field: null,
		message: "Template has only 1 milestone. Most projects have multiple milestones.",
		code: "milestones.single_milestone"
	});
	return items;
}
/**
* Validate RFQ-Project Template mapping presence.
*/
function validateMappings(mappingCount) {
	const items = [];
	if (mappingCount === 0) items.push({
		level: "warning",
		category: "mappings",
		field: null,
		message: "No RFQ Workflow Template mapping exists. This template will not be auto-suggested when creating projects from RFQs.",
		code: "mappings.none_exist"
	});
	else items.push({
		level: "info",
		category: "mappings",
		field: null,
		message: `Template is mapped to ${mappingCount} RFQ workflow template(s).`,
		code: "mappings.count"
	});
	return items;
}
/**
* Validate published version consistency within the family.
*/
function validatePublishedVersion(publishedCount, currentTemplate) {
	const items = [];
	if (publishedCount > 1) items.push({
		level: "error",
		category: "version",
		field: null,
		message: `Multiple published versions found (${publishedCount}). Only one published version should exist per template family.`,
		code: "version.multiple_published"
	});
	if (publishedCount === 0 && currentTemplate.version_status !== "published") items.push({
		level: "info",
		category: "version",
		field: null,
		message: "No published version exists for this template family. Publish a version to make it available for project generation.",
		code: "version.no_published"
	});
	return items;
}
/**
* Validate company isolation and ownership.
*/
function validateCompany(template, companyId) {
	const items = [];
	if (template.company_id !== companyId) items.push({
		level: "error",
		category: "company",
		field: "company_id",
		message: "Template does not belong to this company. Access denied.",
		code: "company.isolation_violation"
	});
	if (!template.created_by) items.push({
		level: "warning",
		category: "company",
		field: "created_by",
		message: "Template has no creator recorded. Ownership cannot be verified.",
		code: "company.no_creator"
	});
	return items;
}
/**
* Calculate a validation score (0-100) based on validation items.
*
* Scoring:
* - Starts at 100
* - Each error: -20 points (capped at total)
* - Each warning: -5 points
* - Minimum: 0
*/
function calculateScore(items) {
	let score = 100;
	const errors = items.filter((i) => i.level === "error").length;
	const warnings = items.filter((i) => i.level === "warning").length;
	score -= errors * 20;
	score -= warnings * 5;
	return Math.max(0, Math.min(100, score));
}
/**
* Validate a project template completely.
*
* Checks:
* - Template fields (required, active, etc.)
* - Version fields (lifecycle state)
* - Milestones (existence, uniqueness, completeness)
* - RFQ mappings (presence)
* - Published version consistency
* - Company isolation
*
* @param db - D1 database
* @param companyId - Company ID for scoping
* @param templateId - Template ID to validate
* @param userId - User performing validation (for audit)
* @param userEmail - User email (for audit)
* @param ipAddress - Client IP (for audit)
* @returns ServiceResult containing ValidationSummary
*/
async function validateTemplate(db, companyId, templateId, userId, userEmail, ipAddress) {
	const template = await db.prepare(`SELECT * FROM project_templates WHERE id = ? AND company_id = ?`).bind(templateId, companyId).first();
	if (!template) return {
		success: false,
		error: "Template not found."
	};
	const milestones = (await db.prepare(`SELECT * FROM project_template_milestones WHERE project_template_id = ? AND company_id = ? ORDER BY sort_order ASC, sequence_no ASC`).bind(templateId, companyId).all()).results || [];
	const mappingCount = (await db.prepare(`SELECT COUNT(*) as cnt FROM rfq_project_template_mappings WHERE project_template_id = ? AND company_id = ?`).bind(templateId, companyId).first())?.cnt || 0;
	const parentId = template.parent_template_id || templateId;
	const publishedCount = (await db.prepare(`SELECT COUNT(*) as cnt FROM project_templates WHERE parent_template_id = ? AND version_status = 'published' AND company_id = ?`).bind(parentId, companyId).first())?.cnt || 0;
	const items = [
		...validateTemplateFields(template),
		...validateVersionFields(template),
		...validateMilestones(milestones),
		...validateMappings(mappingCount),
		...validatePublishedVersion(publishedCount, template),
		...validateCompany(template, companyId)
	];
	const score = calculateScore(items);
	const errors = items.filter((i) => i.level === "error");
	const warnings = items.filter((i) => i.level === "warning");
	const info = items.filter((i) => i.level === "info");
	const readyForPublish = errors.length === 0 && template.version_status === "draft";
	const readyForProjectGeneration = errors.length === 0 && template.version_status === "published" && template.is_active === 1 && milestones.filter((m) => m.is_active).length > 0;
	const summary = {
		template_id: templateId,
		template_name: template.template_name,
		template_code: template.template_code,
		version_number: template.version_number || null,
		version_status: template.version_status || null,
		total_errors: errors.length,
		total_warnings: warnings.length,
		total_info: info.length,
		validation_score: score,
		ready_for_publish: readyForPublish,
		ready_for_project_generation: readyForProjectGeneration,
		validated_at: (/* @__PURE__ */ new Date()).toISOString(),
		items
	};
	const auditAction = errors.length === 0 ? "template_validation.passed" : "template_validation.failed";
	await auditValidationAction(db, "template_validation.executed", userId, userEmail, templateId, {
		score,
		errors: errors.length,
		warnings: warnings.length,
		ready_for_publish: readyForPublish
	}, ipAddress);
	await auditValidationAction(db, auditAction, userId, userEmail, templateId, {
		score,
		total_items: items.length
	}, ipAddress);
	return {
		success: true,
		data: summary
	};
}
/**
* Get a lightweight validation summary (score + readiness) without full audit.
* Useful for UI badges and list displays.
*
* @param db - D1 database
* @param companyId - Company ID for scoping
* @param templateId - Template ID to validate
* @returns ServiceResult containing ValidationSummary
*/
async function getValidationSummary(db, companyId, templateId) {
	const template = await db.prepare(`SELECT * FROM project_templates WHERE id = ? AND company_id = ?`).bind(templateId, companyId).first();
	if (!template) return {
		success: false,
		error: "Template not found."
	};
	const milestones = (await db.prepare(`SELECT * FROM project_template_milestones WHERE project_template_id = ? AND company_id = ? ORDER BY sort_order ASC, sequence_no ASC`).bind(templateId, companyId).all()).results || [];
	const mappingCount = (await db.prepare(`SELECT COUNT(*) as cnt FROM rfq_project_template_mappings WHERE project_template_id = ? AND company_id = ?`).bind(templateId, companyId).first())?.cnt || 0;
	const parentId = template.parent_template_id || templateId;
	const publishedCount = (await db.prepare(`SELECT COUNT(*) as cnt FROM project_templates WHERE parent_template_id = ? AND version_status = 'published' AND company_id = ?`).bind(parentId, companyId).first())?.cnt || 0;
	const items = [
		...validateTemplateFields(template),
		...validateVersionFields(template),
		...validateMilestones(milestones),
		...validateMappings(mappingCount),
		...validatePublishedVersion(publishedCount, template),
		...validateCompany(template, companyId)
	];
	const score = calculateScore(items);
	const errors = items.filter((i) => i.level === "error");
	const warnings = items.filter((i) => i.level === "warning");
	const info = items.filter((i) => i.level === "info");
	const readyForPublish = errors.length === 0 && template.version_status === "draft";
	const readyForProjectGeneration = errors.length === 0 && template.version_status === "published" && template.is_active === 1 && milestones.filter((m) => m.is_active).length > 0;
	return {
		success: true,
		data: {
			template_id: templateId,
			template_name: template.template_name,
			template_code: template.template_code,
			version_number: template.version_number || null,
			version_status: template.version_status || null,
			total_errors: errors.length,
			total_warnings: warnings.length,
			total_info: info.length,
			validation_score: score,
			ready_for_publish: readyForPublish,
			ready_for_project_generation: readyForProjectGeneration,
			validated_at: (/* @__PURE__ */ new Date()).toISOString(),
			items
		}
	};
}
/**
* Get the validation score as a simple number (0-100).
* Lightest-weight check for badges and indicators.
*
* @param db - D1 database
* @param companyId - Company ID
* @param templateId - Template ID
* @returns Score 0-100 or null if template not found
*/
async function getValidationScore(db, companyId, templateId) {
	const result = await getValidationSummary(db, companyId, templateId);
	if (!result.success || !result.data) return null;
	return result.data.validation_score;
}
//#endregion
//#region src/lib/project/preview-engine.ts
/**
* Log an audit event for preview operations.
*/
async function auditPreviewAction(db, userId, userEmail, templateId, details, ipAddress) {
	await logAudit(db, {
		userId,
		userEmail,
		action: "template_preview.generated",
		entityType: "project_template_preview",
		entityId: templateId,
		newValue: details,
		ipAddress
	});
}
/**
* Determine overall preview status from validation summary.
*
* 🟢 Ready — No errors, published, active
* 🟡 Ready with warnings — No errors but has warnings
* 🔴 Not ready — Has errors
*/
function resolvePreviewStatus(validation) {
	if (validation.total_errors > 0) return "not_ready";
	if (validation.total_warnings > 0) return "ready_with_warnings";
	return "ready";
}
/**
* Generate a complete template preview.
*
* Simulates what a project created from this template would contain:
* - Lists all active milestones in execution order
* - Calculates total estimated duration (simple sum, no scheduling)
* - Shows validation status and readiness
* - Shows RFQ mapping information
*
* Does NOT:
* - Create any project record
* - Calculate dates or schedules
* - Resolve dependencies
* - Use working calendars
*
* @param db - D1 database
* @param companyId - Company ID for scoping
* @param templateId - Template ID to preview
* @param userId - User generating preview (for audit)
* @param userEmail - User email (for audit)
* @param ipAddress - Client IP (for audit)
* @returns ServiceResult containing TemplatePreview
*/
async function generateTemplatePreview(db, companyId, templateId, userId, userEmail, ipAddress) {
	const template = await db.prepare(`SELECT * FROM project_templates WHERE id = ? AND company_id = ?`).bind(templateId, companyId).first();
	if (!template) return {
		success: false,
		error: "Template not found."
	};
	const milestones = (await db.prepare(`SELECT * FROM project_template_milestones
     WHERE project_template_id = ? AND company_id = ? AND is_active = 1
     ORDER BY sort_order ASC, sequence_no ASC`).bind(templateId, companyId).all()).results || [];
	const milestonePreviewItems = milestones.map((m) => ({
		id: m.id,
		sequence_no: m.sequence_no,
		milestone_code: m.milestone_code,
		milestone_name: m.milestone_name,
		category: m.category,
		estimated_duration_days: m.estimated_duration_days,
		is_required: m.is_required === 1,
		sort_order: m.sort_order
	}));
	const totalDuration = milestones.reduce((sum, m) => sum + (m.estimated_duration_days || 0), 0);
	const categories = [...new Set(milestones.map((m) => m.category).filter((c) => c !== null && c !== void 0 && c.trim() !== ""))].sort();
	const requiredCount = milestones.filter((m) => m.is_required === 1).length;
	const optionalCount = milestones.length - requiredCount;
	const mappingCount = (await db.prepare(`SELECT COUNT(*) as cnt FROM rfq_project_template_mappings WHERE project_template_id = ? AND company_id = ?`).bind(templateId, companyId).first())?.cnt || 0;
	const parentId = template.parent_template_id || templateId;
	const currentPublishedVersion = (await db.prepare(`SELECT version_number FROM project_templates WHERE parent_template_id = ? AND version_status = 'published' AND company_id = ? LIMIT 1`).bind(parentId, companyId).first())?.version_number || null;
	const summary = {
		total_milestones: milestones.length,
		required_milestones: requiredCount,
		optional_milestones: optionalCount,
		total_estimated_duration_days: totalDuration,
		categories,
		has_rfq_mapping: mappingCount > 0,
		rfq_mapping_count: mappingCount,
		current_published_version: currentPublishedVersion
	};
	const validation = (await getValidationSummary(db, companyId, templateId)).data || {
		template_id: templateId,
		template_name: template.template_name,
		template_code: template.template_code,
		version_number: template.version_number || null,
		version_status: template.version_status || null,
		total_errors: 0,
		total_warnings: 0,
		total_info: 0,
		validation_score: 0,
		ready_for_publish: false,
		ready_for_project_generation: false,
		validated_at: (/* @__PURE__ */ new Date()).toISOString(),
		items: []
	};
	const previewStatus = resolvePreviewStatus(validation);
	const preview = {
		template_id: templateId,
		template_name: template.template_name,
		template_code: template.template_code,
		description: template.description,
		version_number: template.version_number || null,
		version_status: template.version_status || null,
		is_active: template.is_active === 1,
		is_default: template.is_default === 1,
		milestones: milestonePreviewItems,
		summary,
		validation,
		preview_status: previewStatus,
		generated_at: (/* @__PURE__ */ new Date()).toISOString()
	};
	await auditPreviewAction(db, userId, userEmail, templateId, {
		total_milestones: milestones.length,
		total_duration: totalDuration,
		preview_status: previewStatus,
		validation_score: validation.validation_score
	}, ipAddress);
	return {
		success: true,
		data: preview
	};
}
/**
* Get preview data (lightweight, no audit).
* Same as generateTemplatePreview but without audit logging.
* Useful for embedded preview panels that refresh frequently.
*
* @param db - D1 database
* @param companyId - Company ID for scoping
* @param templateId - Template ID to preview
* @returns ServiceResult containing TemplatePreview
*/
async function getPreviewData(db, companyId, templateId) {
	const template = await db.prepare(`SELECT * FROM project_templates WHERE id = ? AND company_id = ?`).bind(templateId, companyId).first();
	if (!template) return {
		success: false,
		error: "Template not found."
	};
	const milestones = (await db.prepare(`SELECT * FROM project_template_milestones
     WHERE project_template_id = ? AND company_id = ? AND is_active = 1
     ORDER BY sort_order ASC, sequence_no ASC`).bind(templateId, companyId).all()).results || [];
	const milestonePreviewItems = milestones.map((m) => ({
		id: m.id,
		sequence_no: m.sequence_no,
		milestone_code: m.milestone_code,
		milestone_name: m.milestone_name,
		category: m.category,
		estimated_duration_days: m.estimated_duration_days,
		is_required: m.is_required === 1,
		sort_order: m.sort_order
	}));
	const totalDuration = milestones.reduce((sum, m) => sum + (m.estimated_duration_days || 0), 0);
	const categories = [...new Set(milestones.map((m) => m.category).filter((c) => c !== null && c !== void 0 && c.trim() !== ""))].sort();
	const requiredCount = milestones.filter((m) => m.is_required === 1).length;
	const optionalCount = milestones.length - requiredCount;
	const mappingCount = (await db.prepare(`SELECT COUNT(*) as cnt FROM rfq_project_template_mappings WHERE project_template_id = ? AND company_id = ?`).bind(templateId, companyId).first())?.cnt || 0;
	const parentId = template.parent_template_id || templateId;
	const currentPublishedVersion = (await db.prepare(`SELECT version_number FROM project_templates WHERE parent_template_id = ? AND version_status = 'published' AND company_id = ? LIMIT 1`).bind(parentId, companyId).first())?.version_number || null;
	const summary = {
		total_milestones: milestones.length,
		required_milestones: requiredCount,
		optional_milestones: optionalCount,
		total_estimated_duration_days: totalDuration,
		categories,
		has_rfq_mapping: mappingCount > 0,
		rfq_mapping_count: mappingCount,
		current_published_version: currentPublishedVersion
	};
	const validation = (await getValidationSummary(db, companyId, templateId)).data || {
		template_id: templateId,
		template_name: template.template_name,
		template_code: template.template_code,
		version_number: template.version_number || null,
		version_status: template.version_status || null,
		total_errors: 0,
		total_warnings: 0,
		total_info: 0,
		validation_score: 0,
		ready_for_publish: false,
		ready_for_project_generation: false,
		validated_at: (/* @__PURE__ */ new Date()).toISOString(),
		items: []
	};
	const previewStatus = resolvePreviewStatus(validation);
	return {
		success: true,
		data: {
			template_id: templateId,
			template_name: template.template_name,
			template_code: template.template_code,
			description: template.description,
			version_number: template.version_number || null,
			version_status: template.version_status || null,
			is_active: template.is_active === 1,
			is_default: template.is_default === 1,
			milestones: milestonePreviewItems,
			summary,
			validation,
			preview_status: previewStatus,
			generated_at: (/* @__PURE__ */ new Date()).toISOString()
		}
	};
}
//#endregion
export { validateTemplate as a, getValidationSummary as i, getPreviewData as n, getValidationScore as r, generateTemplatePreview as t };
