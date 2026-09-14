globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { d as isOwnerOrAdmin } from "./rbac_CovylN5n.mjs";
import { n as getActivityAuthContext, t as authorizeActivityExecution } from "./activity-authorization_CdAJAu1R.mjs";
import { p as uploadDocument } from "./service_CFg3C3hT.mjs";
//#region src/lib/project-instance/activity-format-service.ts
/**
* Activity Format / Sample Documents — Service Layer
* ===================================================
*
* Feature: standard format/sample/checklist references for project activities
* (APQP / project execution tracking). A "format" is a reference document
* (e.g. PFMEA_Format.xlsx), NOT activity evidence.
*
* ARCHITECTURE (approved):
*   - Reuses the existing Document Engine (src/lib/documents/service.ts) and the
*     existing private R2 storage. No new storage subsystem. No file copying.
*   - Format documents are stored in `documents` with category = 'activity_format'
*     and activity_id = NULL, so they NEVER appear in activity evidence lists,
*     counts, readiness requirements, satisfied_document_id logic, or approval
*     evidence.
*   - Two thin mapping tables (Migration 129):
*       project_template_milestone_formats — template default (per template VERSION)
*       project_task_formats                — project-specific override (sparse)
*
* EFFECTIVE FORMAT RESOLUTION (server-side ONLY — the browser never computes this):
*
*     project_task_formats (override)
*              ↓ (if none)
*     project_template_milestone_formats (frozen template version)
*              ↓ (if none)
*     none
*
* The template lookup keys on project_tasks.source_milestone_id, which points at
* the milestone row of the FROZEN template version the project was created from
* (projects.source_template_id / source_template_version). Because each template
* version has its own milestone rows (and therefore its own format mappings),
* template-version freeze is automatic: publishing a newer version never changes
* the effective format for existing projects.
*
* ONE EFFECTIVE FORMAT INVARIANT: the business rule is exactly ZERO-or-ONE
* effective format per activity. Attach is implemented as an UPSERT (it removes
* any existing mapping for the milestone/task before inserting), so the mapping
* tables hold at most one row per milestone and per task. Migration 130 also adds
* a DB-level UNIQUE index (one row per milestone_id / per task_id) as a hard
* invariant. The resolver additionally uses deterministic ordering
* (created_at DESC, id DESC) as defense-in-depth for any legacy/corrupt data.
* The mapping tables remain physically capable of future multi-format use, but
* the service, DB, and UI all guarantee single-effective-format today.
*
* All queries are company-scoped for tenant isolation. Identity and company come
* from the authenticated session (locals.user), never from the request body.
*/
var activity_format_service_exports = /* @__PURE__ */ __exportAll({
	ACTIVITY_FORMAT_CATEGORY: () => ACTIVITY_FORMAT_CATEGORY,
	attachProjectActivityFormat: () => attachProjectActivityFormat,
	attachTemplateActivityFormat: () => attachTemplateActivityFormat,
	canManageTemplateFormat: () => canManageTemplateFormat,
	carryForwardTemplateFormats: () => carryForwardTemplateFormats,
	getTemplateMilestoneFormat: () => getTemplateMilestoneFormat,
	removeProjectActivityFormat: () => removeProjectActivityFormat,
	removeTemplateActivityFormat: () => removeTemplateActivityFormat,
	replaceProjectActivityFormat: () => replaceProjectActivityFormat,
	replaceTemplateActivityFormat: () => replaceTemplateActivityFormat,
	resolveActivityFormatForDownload: () => resolveActivityFormatForDownload,
	resolveEffectiveActivityFormat: () => resolveEffectiveActivityFormat,
	streamActivityFormat: () => streamActivityFormat,
	streamTemplateMilestoneFormat: () => streamTemplateMilestoneFormat
});
var ACTIVITY_FORMAT_CATEGORY = "activity_format";
function ok(data) {
	return data === void 0 ? { success: true } : {
		success: true,
		data
	};
}
function fail(error, status = 400) {
	return {
		success: false,
		error,
		status
	};
}
var nowISO = () => (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
/**
* Template format management authority.
* Reuses the SAME authority as the template milestone editor
* (isOwnerOrAdmin → admin / owner / super_admin / business_development / sales).
* Deliberately narrow: NOT every user who can view a template can manage formats.
*/
function canManageTemplateFormat(user) {
	return isOwnerOrAdmin(user.access_type || user.role);
}
/**
* Resolve the single EFFECTIVE format for a project activity (task).
*
* Precedence: project override → frozen template default → none.
* Company-scoped. Returns { source: 'none' } when nothing is attached.
*
* SECURITY: this function does NOT itself authorize the caller. Callers must
* ensure the task belongs to companyId (this query enforces it) AND that the
* user is authorized to view the project/activity before exposing the result.
*/
async function resolveEffectiveActivityFormat(db, companyId, taskId) {
	const override = await db.prepare(`SELECT ptf.document_id, ptf.label, d.original_name AS file_name
     FROM project_task_formats ptf
     JOIN documents d ON d.id = ptf.document_id AND d.company_id = ptf.company_id
     WHERE ptf.task_id = ? AND ptf.company_id = ?
     ORDER BY ptf.created_at DESC, ptf.id DESC
     LIMIT 1`).bind(taskId, companyId).first();
	if (override) return {
		source: "project_override",
		document_id: override.document_id,
		file_name: override.file_name,
		label: override.label,
		template_version: null
	};
	const templateFmt = await db.prepare(`SELECT ptmf.document_id, ptmf.label, d.original_name AS file_name,
            p.source_template_version AS template_version
     FROM project_tasks pt
     JOIN projects p ON p.id = pt.project_id AND p.company_id = pt.company_id
     JOIN project_template_milestone_formats ptmf
          ON ptmf.milestone_id = pt.source_milestone_id AND ptmf.company_id = pt.company_id
     JOIN documents d ON d.id = ptmf.document_id AND d.company_id = ptmf.company_id
     WHERE pt.id = ? AND pt.company_id = ?
     ORDER BY ptmf.created_at DESC, ptmf.id DESC
     LIMIT 1`).bind(taskId, companyId).first();
	if (templateFmt) return {
		source: "template",
		document_id: templateFmt.document_id,
		file_name: templateFmt.file_name,
		label: templateFmt.label,
		template_version: templateFmt.template_version ?? null
	};
	return {
		source: "none",
		document_id: null,
		file_name: null,
		label: null,
		template_version: null
	};
}
/**
* Resolve + authorize a format DOWNLOAD for a project activity.
*
* The caller passes ONLY the taskId (and the session user + companyId). This
* function:
*   1. Verifies the task exists in the user's company.
*   2. Verifies the user is authorized to access that project/activity
*      (admin/owner/BD/PD, project owner, or the activity assignee).
*   3. Resolves the EFFECTIVE format server-side.
*
* The client can NEVER supply a document_id to download — the document is
* derived from the task via the mapping tables. This prevents guessing another
* company's or another project's document id.
*
* Returns the resolved document_id to stream, or an error with status.
*/
async function resolveActivityFormatForDownload(db, user, taskId) {
	if (!user.company_id) return fail("No workspace.", 403);
	const auth = await authorizeActivityExecution(db, user, taskId);
	if (auth === null) return fail("Activity not found.", 404);
	if (!auth.authorized) return fail("You are not authorized to access this activity.", 403);
	const eff = await resolveEffectiveActivityFormat(db, user.company_id, taskId);
	if (eff.source === "none" || !eff.document_id) return fail("No format/sample is available for this activity.", 404);
	return ok({
		document_id: eff.document_id,
		file_name: eff.file_name || "format",
		source: eff.source
	});
}
/**
* Stream the effective format document for an activity, with full server-side
* authorization and company scoping. The document is resolved from the task via
* the mapping tables — the client NEVER supplies a document_id.
*
* Logs the download in the existing document audit tables. Returns a Response
* with the file stream, or a FormatServiceResult failure the caller can map to
* an HTTP error.
*/
async function streamActivityFormat(db, storage, user, taskId, ip) {
	const resolved = await resolveActivityFormatForDownload(db, user, taskId);
	if (!resolved.success) return {
		error: resolved.error,
		status: resolved.status || 400
	};
	const documentId = resolved.data.document_id;
	const companyId = user.company_id;
	const doc = await db.prepare(`SELECT id, original_name, mime_type, current_version, storage_path
     FROM documents WHERE id = ? AND company_id = ? AND category = ?`).bind(documentId, companyId, ACTIVITY_FORMAT_CATEGORY).first();
	if (!doc) return {
		error: "Format document not found.",
		status: 404
	};
	const path = (await db.prepare(`SELECT storage_path FROM document_versions WHERE document_id = ? AND company_id = ? AND version_number = ?`).bind(documentId, companyId, doc.current_version).first())?.storage_path || doc.storage_path;
	const obj = await storage.get(path);
	if (!obj) return {
		error: "Format file not found in storage.",
		status: 404
	};
	const ts = nowISO();
	try {
		await db.prepare(`INSERT INTO document_downloads (id, company_id, document_id, version_number, downloaded_by, ip_address, downloaded_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`).bind(crypto.randomUUID(), companyId, documentId, doc.current_version, user.id, ip, ts).run();
		await db.prepare(`INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at)
       VALUES (?, ?, ?, 'downloaded', ?, ?, ?, ?)`).bind(crypto.randomUUID(), companyId, documentId, JSON.stringify({
			context: "activity_format",
			task_id: taskId,
			source: resolved.data.source
		}), user.id, ip, ts).run();
	} catch {}
	return {
		stream: obj.body,
		fileName: doc.original_name,
		mimeType: doc.mime_type
	};
}
/**
* Read the currently attached template format for a milestone (company-scoped).
* Returns the most-recently-attached mapping, or null.
*/
async function getTemplateMilestoneFormat(db, companyId, templateId, milestoneId) {
	return await db.prepare(`SELECT ptmf.document_id, ptmf.label, d.original_name AS file_name
     FROM project_template_milestone_formats ptmf
     JOIN documents d ON d.id = ptmf.document_id AND d.company_id = ptmf.company_id
     WHERE ptmf.milestone_id = ? AND ptmf.project_template_id = ? AND ptmf.company_id = ?
     ORDER BY ptmf.created_at DESC, ptmf.id DESC
     LIMIT 1`).bind(milestoneId, templateId, companyId).first() || null;
}
/**
* Stream a template activity's format document for download from the template
* editor. Gated to template managers (canManageTemplateFormat) — the caller must
* enforce that. Resolves the document strictly from the milestone via the mapping
* table (the client never supplies a document_id), company-scoped and
* category-guarded. Reuses the existing Document Engine storage + audit tables.
*/
async function streamTemplateMilestoneFormat(db, storage, user, templateId, milestoneId, ip) {
	if (!user.company_id) return {
		error: "No workspace.",
		status: 403
	};
	if (!canManageTemplateFormat(user)) return {
		error: "You are not authorized to manage template formats.",
		status: 403
	};
	const companyId = user.company_id;
	const fmt = await getTemplateMilestoneFormat(db, companyId, templateId, milestoneId);
	if (!fmt) return {
		error: "No format is attached to this template activity.",
		status: 404
	};
	const doc = await db.prepare(`SELECT id, original_name, mime_type, current_version, storage_path
     FROM documents WHERE id = ? AND company_id = ? AND category = ?`).bind(fmt.document_id, companyId, ACTIVITY_FORMAT_CATEGORY).first();
	if (!doc) return {
		error: "Format document not found.",
		status: 404
	};
	const path = (await db.prepare(`SELECT storage_path FROM document_versions WHERE document_id = ? AND company_id = ? AND version_number = ?`).bind(fmt.document_id, companyId, doc.current_version).first())?.storage_path || doc.storage_path;
	const obj = await storage.get(path);
	if (!obj) return {
		error: "Format file not found in storage.",
		status: 404
	};
	const ts = nowISO();
	try {
		await db.prepare(`INSERT INTO document_downloads (id, company_id, document_id, version_number, downloaded_by, ip_address, downloaded_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`).bind(crypto.randomUUID(), companyId, fmt.document_id, doc.current_version, user.id, ip, ts).run();
		await db.prepare(`INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at)
       VALUES (?, ?, ?, 'downloaded', ?, ?, ?, ?)`).bind(crypto.randomUUID(), companyId, fmt.document_id, JSON.stringify({
			context: "template_activity_format",
			template_id: templateId,
			milestone_id: milestoneId
		}), user.id, ip, ts).run();
	} catch {}
	return {
		stream: obj.body,
		fileName: doc.original_name,
		mimeType: doc.mime_type
	};
}
/**
* Attach a NEW format document (uploaded file) to a template activity (milestone).
* Creates a `documents` row (category='activity_format', activity_id=NULL,
* project_id=NULL — a company format-library reference) and the mapping row.
*/
async function attachTemplateActivityFormat(db, storage, user, input, ip) {
	if (!user.company_id) return fail("No workspace.", 403);
	if (!canManageTemplateFormat(user)) return fail("You are not authorized to manage template formats.", 403);
	const companyId = user.company_id;
	if (!await db.prepare(`SELECT m.id FROM project_template_milestones m
     JOIN project_templates t ON t.id = m.project_template_id AND t.company_id = m.company_id
     WHERE m.id = ? AND m.project_template_id = ? AND m.company_id = ?`).bind(input.milestone_id, input.template_id, companyId).first()) return fail("Template activity not found.", 404);
	const cleared = await removeTemplateActivityFormat(db, storage, user, {
		template_id: input.template_id,
		milestone_id: input.milestone_id
	}, ip, true);
	if (!cleared.success) return cleared;
	const up = await uploadDocument(db, storage, input.file, { category: ACTIVITY_FORMAT_CATEGORY }, user.id, companyId, ip);
	const mappingId = crypto.randomUUID();
	await db.prepare(`INSERT INTO project_template_milestone_formats
       (id, company_id, project_template_id, milestone_id, document_id, label, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).bind(mappingId, companyId, input.template_id, input.milestone_id, up.document_id, input.label || input.file.name, user.id, nowISO()).run();
	return ok({
		mapping_id: mappingId,
		document_id: up.document_id
	});
}
/**
* Replace the template activity format. Since attach is now an UPSERT (it clears
* any existing mapping for the milestone first), Replace simply delegates to
* attach. Kept as a distinct export for API/UX clarity.
*/
async function replaceTemplateActivityFormat(db, storage, user, input, ip) {
	return attachTemplateActivityFormat(db, storage, user, input, ip);
}
/**
* Remove the template activity format mapping(s) for a milestone.
* Deletes the underlying format document(s) if no other mapping references them.
*/
async function removeTemplateActivityFormat(db, storage, user, input, ip, allowEmpty = false) {
	if (!user.company_id) return fail("No workspace.", 403);
	if (!canManageTemplateFormat(user)) return fail("You are not authorized to manage template formats.", 403);
	const companyId = user.company_id;
	const { results: mappings } = await db.prepare(`SELECT id, document_id FROM project_template_milestone_formats
     WHERE milestone_id = ? AND project_template_id = ? AND company_id = ?`).bind(input.milestone_id, input.template_id, companyId).all();
	if (!mappings || mappings.length === 0) return allowEmpty ? ok() : fail("No template format is attached to this activity.", 404);
	for (const m of mappings) {
		await db.prepare(`DELETE FROM project_template_milestone_formats WHERE id = ? AND company_id = ?`).bind(m.id, companyId).run();
		await maybeDeleteOrphanFormatDocument(db, storage, companyId, m.document_id);
	}
	return ok();
}
/**
* Verify the user has PROJECT-LEVEL authority over the activity (NOT merely the
* assignee). Project override management requires admin/owner/BD/PD or being the
* project owner. The plain activity assignee is intentionally excluded.
*/
async function authorizeProjectFormatManagement(db, user, taskId) {
	if (!user.company_id) return {
		ok: false,
		error: "No workspace.",
		status: 403
	};
	const ctx = await getActivityAuthContext(db, user.company_id, taskId);
	if (!ctx) return {
		ok: false,
		error: "Activity not found.",
		status: 404
	};
	const accessType = user.access_type || user.role;
	if (!(isOwnerOrAdmin(accessType) || accessType === "product_development" || ctx.project_owner_id != null && ctx.project_owner_id === user.id)) return {
		ok: false,
		error: "Only a project owner or authorized project editor may manage the project format.",
		status: 403
	};
	const row = await db.prepare(`SELECT project_id FROM project_tasks WHERE id = ? AND company_id = ?`).bind(taskId, user.company_id).first();
	if (!row) return {
		ok: false,
		error: "Activity not found.",
		status: 404
	};
	return {
		ok: true,
		projectId: row.project_id
	};
}
/**
* Attach a project-specific format override to a project activity (task).
* Creates a `documents` row (category='activity_format', activity_id=NULL,
* project_id set) and the override mapping.
*/
async function attachProjectActivityFormat(db, storage, user, input, ip) {
	const auth = await authorizeProjectFormatManagement(db, user, input.task_id);
	if (!auth.ok) return fail(auth.error, auth.status);
	const companyId = user.company_id;
	const cleared = await removeProjectActivityFormat(db, storage, user, { task_id: input.task_id }, ip, true);
	if (!cleared.success) return cleared;
	const up = await uploadDocument(db, storage, input.file, {
		category: ACTIVITY_FORMAT_CATEGORY,
		project_id: auth.projectId
	}, user.id, companyId, ip);
	const mappingId = crypto.randomUUID();
	await db.prepare(`INSERT INTO project_task_formats
       (id, company_id, project_id, task_id, document_id, label, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).bind(mappingId, companyId, auth.projectId, input.task_id, up.document_id, input.label || input.file.name, user.id, nowISO()).run();
	return ok({
		mapping_id: mappingId,
		document_id: up.document_id
	});
}
/**
* Replace the project override. Since attach is now an UPSERT (it clears any
* existing override for the task first), Replace simply delegates to attach.
* Kept as a distinct export for API/UX clarity.
*/
async function replaceProjectActivityFormat(db, storage, user, input, ip) {
	return attachProjectActivityFormat(db, storage, user, input, ip);
}
/**
* Remove the project override for a task. After removal the effective format
* automatically falls back to the template default (if any).
* Deletes underlying override document(s) if unreferenced.
*/
async function removeProjectActivityFormat(db, storage, user, input, ip, allowEmpty = false) {
	const auth = await authorizeProjectFormatManagement(db, user, input.task_id);
	if (!auth.ok) return fail(auth.error, auth.status);
	const companyId = user.company_id;
	const { results: mappings } = await db.prepare(`SELECT id, document_id FROM project_task_formats WHERE task_id = ? AND company_id = ?`).bind(input.task_id, companyId).all();
	if (!mappings || mappings.length === 0) return allowEmpty ? ok() : fail("No project format override is attached to this activity.", 404);
	for (const m of mappings) {
		await db.prepare(`DELETE FROM project_task_formats WHERE id = ? AND company_id = ?`).bind(m.id, companyId).run();
		await maybeDeleteOrphanFormatDocument(db, storage, companyId, m.document_id);
	}
	return ok();
}
/**
* Carry forward template activity format mappings when a new template version is
* created. Called by the versioning engine INSIDE the milestone copy loop, with a
* map of oldMilestoneId → newMilestoneId. For each old mapping we insert a new
* mapping pointing at the SAME underlying format document (no file copy) but
* scoped to the new template version + new milestone id.
*
* This preserves freeze semantics: v1 milestones keep their mappings; v2 gets its
* own mappings referencing the same documents. Existing projects (frozen to v1
* milestones) are unaffected.
*/
async function carryForwardTemplateFormats(db, companyId, newTemplateId, milestoneIdMap, userId) {
	if (milestoneIdMap.size === 0) return 0;
	let created = 0;
	const ts = nowISO();
	for (const [oldMilestoneId, newMilestoneId] of milestoneIdMap.entries()) {
		const { results: mappings } = await db.prepare(`SELECT document_id, label FROM project_template_milestone_formats
       WHERE milestone_id = ? AND company_id = ?`).bind(oldMilestoneId, companyId).all();
		for (const m of mappings || []) {
			await db.prepare(`INSERT INTO project_template_milestone_formats
           (id, company_id, project_template_id, milestone_id, document_id, label, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).bind(crypto.randomUUID(), companyId, newTemplateId, newMilestoneId, m.document_id, m.label, userId, ts).run();
			created++;
		}
	}
	return created;
}
/**
* Delete a format document from storage + DB only if no template mapping and no
* project override mapping still references it. Best-effort, company-scoped.
*/
async function maybeDeleteOrphanFormatDocument(db, storage, companyId, documentId) {
	const tmpl = await db.prepare(`SELECT COUNT(*) AS c FROM project_template_milestone_formats WHERE document_id = ? AND company_id = ?`).bind(documentId, companyId).first();
	const proj = await db.prepare(`SELECT COUNT(*) AS c FROM project_task_formats WHERE document_id = ? AND company_id = ?`).bind(documentId, companyId).first();
	if ((tmpl?.c || 0) + (proj?.c || 0) > 0) return;
	if (!await db.prepare(`SELECT id FROM documents WHERE id = ? AND company_id = ? AND category = ?`).bind(documentId, companyId, "activity_format").first()) return;
	const { results: versions } = await db.prepare(`SELECT storage_path FROM document_versions WHERE document_id = ? AND company_id = ?`).bind(documentId, companyId).all();
	for (const v of versions || []) if (v.storage_path) try {
		await storage.delete(v.storage_path);
	} catch {}
	await db.prepare(`DELETE FROM document_versions WHERE document_id = ? AND company_id = ?`).bind(documentId, companyId).run();
	await db.prepare(`DELETE FROM document_downloads WHERE document_id = ? AND company_id = ?`).bind(documentId, companyId).run();
	await db.prepare(`DELETE FROM document_activity_logs WHERE document_id = ? AND company_id = ?`).bind(documentId, companyId).run();
	await db.prepare(`DELETE FROM documents WHERE id = ? AND company_id = ?`).bind(documentId, companyId).run();
}
//#endregion
export { getTemplateMilestoneFormat as a, replaceProjectActivityFormat as c, streamActivityFormat as d, streamTemplateMilestoneFormat as f, canManageTemplateFormat as i, replaceTemplateActivityFormat as l, attachProjectActivityFormat as n, removeProjectActivityFormat as o, attachTemplateActivityFormat as r, removeTemplateActivityFormat as s, activity_format_service_exports as t, resolveEffectiveActivityFormat as u };
