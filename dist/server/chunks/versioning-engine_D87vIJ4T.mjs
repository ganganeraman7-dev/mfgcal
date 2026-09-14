globalThis.process ??= {};
globalThis.process.env ??= {};
import { r as logAudit } from "./audit_BpYC0cKo.mjs";
import { i as VALID_VERSION_TRANSITIONS, r as PROJECT_TEMPLATE_LIMITS } from "./types_CdmKnifx.mjs";
//#region src/lib/project/versioning-engine.ts
/**
* Log an audit event for versioning operations.
*/
async function auditVersionAction(db, action, userId, userEmail, templateId, oldValue, newValue, ipAddress) {
	await logAudit(db, {
		userId,
		userEmail,
		action,
		entityType: "project_template_version",
		entityId: templateId,
		oldValue,
		newValue,
		ipAddress
	});
}
/**
* Get a versioned template by ID, company-scoped.
*/
async function getVersionedTemplate(db, companyId, templateId) {
	return await db.prepare(`SELECT * FROM project_templates WHERE id = ? AND company_id = ?`).bind(templateId, companyId).first() || null;
}
/**
* Get the next version number for a template family.
*/
async function getNextVersionNumber(db, parentTemplateId) {
	return ((await db.prepare(`SELECT MAX(version_number) as max_ver FROM project_templates WHERE parent_template_id = ?`).bind(parentTemplateId).first())?.max_ver || 0) + 1;
}
/**
* Validate a version status transition.
*/
function isValidTransition(from, to) {
	return VALID_VERSION_TRANSITIONS[from]?.includes(to) ?? false;
}
/**
* Get milestones for a template (for comparison/duplication).
*/
async function getTemplateMilestones(db, templateId) {
	const { results } = await db.prepare(`SELECT milestone_code, milestone_name, sequence_no, category, is_required, estimated_duration_days
     FROM project_template_milestones
     WHERE project_template_id = ? AND is_active = 1
     ORDER BY sort_order ASC`).bind(templateId).all();
	return results || [];
}
/**
* Create a new draft version from an existing template.
* Copies the template metadata and all active milestones into a new record.
* The new version starts in 'draft' status.
*
* @param db - D1 Database instance
* @param companyId - Company scope
* @param input - Source template ID and optional version notes
* @param userId - User performing the action
* @param userEmail - User email for audit
* @param ipAddress - Client IP for audit
*/
async function createNewVersion(db, companyId, input, userId, userEmail, ipAddress) {
	if (!input.source_template_id || !input.source_template_id.trim()) return {
		success: false,
		error: "Validation failed.",
		errors: [{
			field: "source_template_id",
			message: "Source template is required.",
			code: "required"
		}]
	};
	if (input.version_notes && input.version_notes.length > PROJECT_TEMPLATE_LIMITS.VERSION_NOTES_MAX) return {
		success: false,
		error: "Validation failed.",
		errors: [{
			field: "version_notes",
			message: `Version notes must be at most ${PROJECT_TEMPLATE_LIMITS.VERSION_NOTES_MAX} characters.`,
			code: "max_length"
		}]
	};
	const source = await getVersionedTemplate(db, companyId, input.source_template_id);
	if (!source) return {
		success: false,
		error: "Source template not found."
	};
	const parentTemplateId = source.parent_template_id || source.id;
	const nextVersion = await getNextVersionNumber(db, parentTemplateId);
	const newId = crypto.randomUUID();
	const versionNotes = input.version_notes?.trim() || null;
	await db.prepare(`INSERT INTO project_templates (
      id, company_id, template_code, template_name, description,
      industry_id, product_type_id, default_project_duration_days,
      is_default, is_active, created_by, updated_by,
      version_number, version_status, parent_template_id,
      previous_version_id, published_at, published_by, version_notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?, ?, ?, 'draft', ?, ?, NULL, NULL, ?)`).bind(newId, companyId, source.template_code, source.template_name, source.description || null, source.industry_id || null, source.product_type_id || null, source.default_project_duration_days ?? null, userId, userId, nextVersion, parentTemplateId, source.id, versionNotes).run();
	const { results: milestones } = await db.prepare(`SELECT * FROM project_template_milestones WHERE project_template_id = ? AND is_active = 1 ORDER BY sort_order ASC`).bind(source.id).all();
	if (milestones && milestones.length > 0) {
		const milestoneIdMap = /* @__PURE__ */ new Map();
		for (const m of milestones) {
			const milestoneId = crypto.randomUUID();
			milestoneIdMap.set(m.id, milestoneId);
			await db.prepare(`INSERT INTO project_template_milestones (
          id, company_id, project_template_id, sequence_no, milestone_code,
          milestone_name, description, category, is_required,
          estimated_duration_days, sort_order, is_active, created_by, updated_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`).bind(milestoneId, companyId, newId, m.sequence_no, m.milestone_code, m.milestone_name, m.description || null, m.category || null, m.is_required, m.estimated_duration_days ?? null, m.sort_order, userId, userId).run();
		}
		try {
			const { carryForwardTemplateFormats } = await import("./activity-format-service_PP6wiyOH.mjs").then((n) => n.t);
			await carryForwardTemplateFormats(db, companyId, newId, milestoneIdMap, userId);
		} catch (e) {
			console.error("[versioning-engine] activity format carry-forward failed:", e?.message);
		}
	}
	const created = await getVersionedTemplate(db, companyId, newId);
	await auditVersionAction(db, "template_version.created", userId, userEmail, newId, {
		source_id: source.id,
		source_version: source.version_number
	}, created, ipAddress);
	return {
		success: true,
		data: created
	};
}
/**
* Publish a draft version. This makes it the active published version.
* Any previously published version in the same family is automatically archived.
* Only drafts can be published.
*/
async function publishVersion(db, companyId, input, userId, userEmail, ipAddress) {
	if (!input.template_id || !input.template_id.trim()) return {
		success: false,
		error: "Validation failed.",
		errors: [{
			field: "template_id",
			message: "Template ID is required.",
			code: "required"
		}]
	};
	if (input.version_notes && input.version_notes.length > PROJECT_TEMPLATE_LIMITS.VERSION_NOTES_MAX) return {
		success: false,
		error: "Validation failed.",
		errors: [{
			field: "version_notes",
			message: `Version notes must be at most ${PROJECT_TEMPLATE_LIMITS.VERSION_NOTES_MAX} characters.`,
			code: "max_length"
		}]
	};
	const template = await getVersionedTemplate(db, companyId, input.template_id);
	if (!template) return {
		success: false,
		error: "Template not found."
	};
	if (template.version_status !== "draft") return {
		success: false,
		error: `Cannot publish a template in '${template.version_status}' status. Only drafts can be published.`
	};
	const parentTemplateId = template.parent_template_id || template.id;
	await db.prepare(`UPDATE project_templates
     SET version_status = 'archived', updated_at = datetime('now'), updated_by = ?
     WHERE parent_template_id = ? AND version_status = 'published' AND id != ?`).bind(userId, parentTemplateId, template.id).run();
	const versionNotes = input.version_notes !== void 0 ? input.version_notes?.trim() || null : template.version_notes;
	await db.prepare(`UPDATE project_templates
     SET version_status = 'published',
         published_at = datetime('now'),
         published_by = ?,
         version_notes = ?,
         updated_at = datetime('now'),
         updated_by = ?
     WHERE id = ? AND company_id = ?`).bind(userId, versionNotes, userId, template.id, companyId).run();
	const updated = await getVersionedTemplate(db, companyId, template.id);
	await auditVersionAction(db, "template_version.published", userId, userEmail, template.id, template, updated, ipAddress);
	return {
		success: true,
		data: updated
	};
}
/**
* Archive a published or draft version.
* Archived versions are read-only historical records.
*/
async function archiveVersion(db, companyId, input, userId, userEmail, ipAddress) {
	if (!input.template_id || !input.template_id.trim()) return {
		success: false,
		error: "Validation failed.",
		errors: [{
			field: "template_id",
			message: "Template ID is required.",
			code: "required"
		}]
	};
	const template = await getVersionedTemplate(db, companyId, input.template_id);
	if (!template) return {
		success: false,
		error: "Template not found."
	};
	if (!isValidTransition(template.version_status, "archived")) return {
		success: false,
		error: `Cannot archive a template in '${template.version_status}' status.`
	};
	await db.prepare(`UPDATE project_templates
     SET version_status = 'archived', updated_at = datetime('now'), updated_by = ?
     WHERE id = ? AND company_id = ?`).bind(userId, template.id, companyId).run();
	const updated = await getVersionedTemplate(db, companyId, template.id);
	await auditVersionAction(db, "template_version.archived", userId, userEmail, template.id, template, updated, ipAddress);
	return {
		success: true,
		data: updated
	};
}
/**
* Deprecate a published version.
* Deprecated versions remain visible but cannot be used for new projects.
* This is a terminal state — deprecated versions cannot be restored.
*/
async function deprecateVersion(db, companyId, input, userId, userEmail, ipAddress) {
	if (!input.template_id || !input.template_id.trim()) return {
		success: false,
		error: "Validation failed.",
		errors: [{
			field: "template_id",
			message: "Template ID is required.",
			code: "required"
		}]
	};
	if (input.version_notes && input.version_notes.length > PROJECT_TEMPLATE_LIMITS.VERSION_NOTES_MAX) return {
		success: false,
		error: "Validation failed.",
		errors: [{
			field: "version_notes",
			message: `Version notes must be at most ${PROJECT_TEMPLATE_LIMITS.VERSION_NOTES_MAX} characters.`,
			code: "max_length"
		}]
	};
	const template = await getVersionedTemplate(db, companyId, input.template_id);
	if (!template) return {
		success: false,
		error: "Template not found."
	};
	if (!isValidTransition(template.version_status, "deprecated")) return {
		success: false,
		error: `Cannot deprecate a template in '${template.version_status}' status. Only published versions can be deprecated.`
	};
	const versionNotes = input.version_notes !== void 0 ? input.version_notes?.trim() || null : template.version_notes;
	await db.prepare(`UPDATE project_templates
     SET version_status = 'deprecated', version_notes = ?, updated_at = datetime('now'), updated_by = ?
     WHERE id = ? AND company_id = ?`).bind(versionNotes, userId, template.id, companyId).run();
	const updated = await getVersionedTemplate(db, companyId, template.id);
	await auditVersionAction(db, "template_version.deprecated", userId, userEmail, template.id, template, updated, ipAddress);
	return {
		success: true,
		data: updated
	};
}
/**
* Restore an archived version back to draft status.
* This allows re-editing and eventual re-publishing.
* Deprecated versions cannot be restored.
*/
async function restoreVersion(db, companyId, input, userId, userEmail, ipAddress) {
	if (!input.template_id || !input.template_id.trim()) return {
		success: false,
		error: "Validation failed.",
		errors: [{
			field: "template_id",
			message: "Template ID is required.",
			code: "required"
		}]
	};
	const template = await getVersionedTemplate(db, companyId, input.template_id);
	if (!template) return {
		success: false,
		error: "Template not found."
	};
	if (!isValidTransition(template.version_status, "draft")) return {
		success: false,
		error: `Cannot restore a template in '${template.version_status}' status. Only archived versions can be restored.`
	};
	await db.prepare(`UPDATE project_templates
     SET version_status = 'draft', updated_at = datetime('now'), updated_by = ?
     WHERE id = ? AND company_id = ?`).bind(userId, template.id, companyId).run();
	const updated = await getVersionedTemplate(db, companyId, template.id);
	await auditVersionAction(db, "template_version.restored", userId, userEmail, template.id, template, updated, ipAddress);
	return {
		success: true,
		data: updated
	};
}
/**
* Get the complete version history for a template family.
* Returns all versions ordered by version_number descending (newest first).
*/
async function getVersionHistory(db, companyId, templateId) {
	const template = await getVersionedTemplate(db, companyId, templateId);
	if (!template) return {
		success: false,
		error: "Template not found."
	};
	const parentId = template.parent_template_id || template.id;
	const { results } = await db.prepare(`SELECT id, version_number, version_status, version_notes, published_at, published_by,
            created_by, created_at, updated_at, template_name, template_code, is_active
     FROM project_templates
     WHERE parent_template_id = ? AND company_id = ?
     ORDER BY version_number DESC`).bind(parentId, companyId).all();
	return {
		success: true,
		data: results || []
	};
}
/**
* Get counts of versions by status for a template family.
*/
async function getVersionStatusCounts(db, companyId, templateId) {
	const template = await getVersionedTemplate(db, companyId, templateId);
	if (!template) return {
		success: false,
		error: "Template not found."
	};
	const parentId = template.parent_template_id || template.id;
	const { results } = await db.prepare(`SELECT version_status, COUNT(*) as cnt
     FROM project_templates
     WHERE parent_template_id = ? AND company_id = ?
     GROUP BY version_status`).bind(parentId, companyId).all();
	const counts = {
		total: 0,
		draft: 0,
		published: 0,
		archived: 0,
		deprecated: 0
	};
	for (const row of results || []) {
		const status = row.version_status;
		if (status in counts) counts[status] = row.cnt;
		counts.total += row.cnt;
	}
	return {
		success: true,
		data: counts
	};
}
/**
* Compare two versions of a template.
* Returns structured differences between the two versions.
*/
async function compareVersions(db, companyId, versionAId, versionBId, userId, userEmail, ipAddress) {
	const versionA = await getVersionedTemplate(db, companyId, versionAId);
	if (!versionA) return {
		success: false,
		error: "Version A not found."
	};
	const versionB = await getVersionedTemplate(db, companyId, versionBId);
	if (!versionB) return {
		success: false,
		error: "Version B not found."
	};
	if ((versionA.parent_template_id || versionA.id) !== (versionB.parent_template_id || versionB.id)) return {
		success: false,
		error: "Cannot compare versions from different template families."
	};
	const milestonesA = await getTemplateMilestones(db, versionAId);
	const milestonesB = await getTemplateMilestones(db, versionBId);
	const sideA = {
		id: versionA.id,
		version_number: versionA.version_number,
		template_name: versionA.template_name,
		template_code: versionA.template_code,
		description: versionA.description,
		default_project_duration_days: versionA.default_project_duration_days,
		version_status: versionA.version_status,
		version_notes: versionA.version_notes,
		created_at: versionA.created_at,
		milestones: milestonesA
	};
	const sideB = {
		id: versionB.id,
		version_number: versionB.version_number,
		template_name: versionB.template_name,
		template_code: versionB.template_code,
		description: versionB.description,
		default_project_duration_days: versionB.default_project_duration_days,
		version_status: versionB.version_status,
		version_notes: versionB.version_notes,
		created_at: versionB.created_at,
		milestones: milestonesB
	};
	const differences = [];
	if (versionA.template_name !== versionB.template_name) differences.push({
		field: "template_name",
		type: "changed",
		old_value: versionA.template_name,
		new_value: versionB.template_name
	});
	if (versionA.description !== versionB.description) differences.push({
		field: "description",
		type: "changed",
		old_value: versionA.description,
		new_value: versionB.description
	});
	if (versionA.default_project_duration_days !== versionB.default_project_duration_days) differences.push({
		field: "default_project_duration_days",
		type: "changed",
		old_value: versionA.default_project_duration_days,
		new_value: versionB.default_project_duration_days
	});
	const codesA = new Set(milestonesA.map((m) => m.milestone_code));
	const codesB = new Set(milestonesB.map((m) => m.milestone_code));
	for (const code of Array.from(codesA)) if (!codesB.has(code)) {
		const m = milestonesA.find((x) => x.milestone_code === code);
		differences.push({
			field: `milestone.${code}`,
			type: "removed",
			old_value: m
		});
	}
	for (const code of Array.from(codesB)) if (!codesA.has(code)) {
		const m = milestonesB.find((x) => x.milestone_code === code);
		differences.push({
			field: `milestone.${code}`,
			type: "added",
			new_value: m
		});
	}
	for (const code of Array.from(codesA)) if (codesB.has(code)) {
		const mA = milestonesA.find((x) => x.milestone_code === code);
		const mB = milestonesB.find((x) => x.milestone_code === code);
		if (mA.milestone_name !== mB.milestone_name || mA.sequence_no !== mB.sequence_no || mA.category !== mB.category || mA.is_required !== mB.is_required || mA.estimated_duration_days !== mB.estimated_duration_days) differences.push({
			field: `milestone.${code}`,
			type: "changed",
			old_value: mA,
			new_value: mB
		});
	}
	await auditVersionAction(db, "template_version.compared", userId, userEmail, versionAId, { version_a: versionAId }, { version_b: versionBId }, ipAddress);
	return {
		success: true,
		data: {
			version_a: sideA,
			version_b: sideB,
			differences
		}
	};
}
/**
* Get the latest published version for a template family.
* This is the version that should be used for new project creation.
*/
async function getLatestPublishedVersion(db, companyId, templateId) {
	const template = await getVersionedTemplate(db, companyId, templateId);
	if (!template) return {
		success: false,
		error: "Template not found."
	};
	const parentId = template.parent_template_id || template.id;
	return {
		success: true,
		data: await db.prepare(`SELECT * FROM project_templates
     WHERE parent_template_id = ? AND company_id = ? AND version_status = 'published'
     ORDER BY version_number DESC LIMIT 1`).bind(parentId, companyId).first() || null
	};
}
/**
* Duplicate a version — alias for createNewVersion.
* Creates a new draft version copying from the specified source version.
* Useful for creating a new version from any historical version (not just latest).
*/
async function duplicateVersion(db, companyId, sourceTemplateId, versionNotes, userId, userEmail, ipAddress) {
	return createNewVersion(db, companyId, {
		source_template_id: sourceTemplateId,
		version_notes: versionNotes
	}, userId, userEmail, ipAddress);
}
/**
* Get a single versioned template by ID.
* Public wrapper around the internal helper.
*/
async function getVersion(db, companyId, templateId) {
	return getVersionedTemplate(db, companyId, templateId);
}
/**
* Get a specific version by its family parent ID and version number.
* Useful for looking up the exact version a project was created from.
*/
async function getVersionByNumber(db, companyId, parentTemplateId, versionNumber) {
	return await db.prepare(`SELECT * FROM project_templates
     WHERE parent_template_id = ? AND company_id = ? AND version_number = ?`).bind(parentTemplateId, companyId, versionNumber).first() || null;
}
//#endregion
export { duplicateVersion as a, getVersionByNumber as c, publishVersion as d, restoreVersion as f, deprecateVersion as i, getVersionHistory as l, compareVersions as n, getLatestPublishedVersion as o, createNewVersion as r, getVersion as s, archiveVersion as t, getVersionStatusCounts as u };
