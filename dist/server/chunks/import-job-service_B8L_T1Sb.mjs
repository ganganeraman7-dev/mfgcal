globalThis.process ??= {};
globalThis.process.env ??= {};
//#region src/lib/timeplan-import/import-job-service.ts
/**
* Defines all valid state transitions.
* Key = current state, Value = array of states that can be transitioned TO.
*
* TPI-5 Extended Flow:
*   uploaded → analyzing → mapping_required → transforming → validating → preview_ready → ready → importing → completed
*   analyzing → transforming (skip mapping for MPP/XML)
*   mapping_required → transforming (after user mapping)
*   validating → failed (validation errors block)
*   Any non-terminal state → failed (via cancel)
*/
var VALID_TRANSITIONS = {
	uploaded: ["analyzing", "failed"],
	analyzing: [
		"mapping_required",
		"transforming",
		"validating",
		"failed"
	],
	mapping_required: [
		"transforming",
		"validating",
		"failed"
	],
	transforming: ["validating", "failed"],
	validating: [
		"preview_ready",
		"ready",
		"failed"
	],
	preview_ready: ["ready", "failed"],
	ready: ["importing", "failed"],
	importing: ["completed", "failed"],
	completed: ["reconciling"],
	failed: [],
	rolled_back: [],
	reconciling: ["reconciliation_ready", "failed"],
	reconciliation_ready: [
		"reconciliation_confirmed",
		"reconciling",
		"failed"
	],
	reconciliation_confirmed: ["updating", "failed"],
	updating: ["update_completed", "update_failed"],
	update_completed: ["reconciling"],
	update_failed: ["reconciling", "failed"]
};
/** Terminal states — no further transitions allowed */
var TERMINAL_STATES = ["failed", "rolled_back"];
function generateId() {
	const bytes = crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(21));
	return Array.from(bytes).map((b) => b.toString(36)).join("").slice(0, 21);
}
function nowISO() {
	return (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
}
/**
* Create a new import job.
*
* - Generates a unique ID
* - Assigns the next import_number for this project
* - Sets initial status to 'uploaded'
* - Enforces company isolation
*/
async function createImportJob(db, companyId, input) {
	if (!await db.prepare(`SELECT id FROM projects WHERE id = ? AND company_id = ?`).bind(input.project_id, companyId).first()) return {
		success: false,
		error: "Project not found or access denied"
	};
	const importNumber = ((await db.prepare(`SELECT COALESCE(MAX(import_number), 0) as max_num FROM timeplan_imports WHERE project_id = ?`).bind(input.project_id).first())?.max_num ?? 0) + 1;
	const id = generateId();
	const now = nowISO();
	const record = {
		id,
		company_id: companyId,
		project_id: input.project_id,
		import_number: importNumber,
		status: "uploaded",
		source_format: input.source_format,
		original_file_name: input.original_file_name,
		original_file_size: input.original_file_size,
		storage_key: input.storage_key,
		profile_id: input.profile_id || null,
		uploaded_by: input.uploaded_by,
		uploaded_at: now,
		records_detected: 0,
		tasks_detected: 0,
		milestones_detected: 0,
		dependencies_detected: 0,
		records_created: 0,
		records_updated: 0,
		records_skipped: 0,
		warning_count: 0,
		error_count: 0,
		completed_at: null,
		failure_reason: null,
		canonical_snapshot: null,
		mapping_state: null,
		validation_result: null,
		transformed_snapshot: null,
		created_at: now,
		updated_at: now
	};
	await db.prepare(`
    INSERT INTO timeplan_imports (
      id, company_id, project_id, import_number, status, source_format,
      original_file_name, original_file_size, storage_key, profile_id,
      uploaded_by, uploaded_at, records_detected, tasks_detected,
      milestones_detected, dependencies_detected, records_created,
      records_updated, records_skipped, warning_count, error_count,
      completed_at, failure_reason, canonical_snapshot, mapping_state,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(record.id, record.company_id, record.project_id, record.import_number, record.status, record.source_format, record.original_file_name, record.original_file_size, record.storage_key, record.profile_id, record.uploaded_by, record.uploaded_at, record.records_detected, record.tasks_detected, record.milestones_detected, record.dependencies_detected, record.records_created, record.records_updated, record.records_skipped, record.warning_count, record.error_count, record.completed_at, record.failure_reason, record.canonical_snapshot, record.mapping_state, record.created_at, record.updated_at).run();
	return {
		success: true,
		data: record
	};
}
/**
* Get an import job by ID (company-scoped).
*/
async function getImportJob(db, companyId, importId) {
	const record = await db.prepare(`SELECT * FROM timeplan_imports WHERE id = ? AND company_id = ?`).bind(importId, companyId).first();
	if (!record) return {
		success: false,
		error: "Import job not found"
	};
	return {
		success: true,
		data: record
	};
}
/**
* List import jobs for a project (company-scoped, paginated).
*/
async function listImportJobs(db, companyId, options) {
	const { project_id, status, page = 1, per_page = 20 } = options;
	const offset = (page - 1) * per_page;
	let countQuery = `SELECT COUNT(*) as total FROM timeplan_imports WHERE company_id = ? AND project_id = ?`;
	let listQuery = `SELECT * FROM timeplan_imports WHERE company_id = ? AND project_id = ?`;
	const params = [companyId, project_id];
	if (status) {
		countQuery += ` AND status = ?`;
		listQuery += ` AND status = ?`;
		params.push(status);
	}
	listQuery += ` ORDER BY import_number DESC LIMIT ? OFFSET ?`;
	const total = (await db.prepare(countQuery).bind(...params).first())?.total ?? 0;
	return {
		success: true,
		data: {
			items: (await db.prepare(listQuery).bind(...params, per_page, offset).all()).results || [],
			total
		}
	};
}
/**
* Transition an import job to a new state.
*
* Enforces the state machine: only valid transitions are allowed.
* Uses optimistic concurrency: the UPDATE includes WHERE status = ?
* to prevent race conditions where two requests transition simultaneously.
*
* Returns error if:
*   - Import job not found
*   - Transition is not valid from current state
*   - Import is in a terminal state
*   - Concurrent modification detected (0 rows updated)
*/
async function transitionImportStatus(db, companyId, importId, newStatus, failureReason) {
	const current = await db.prepare(`SELECT * FROM timeplan_imports WHERE id = ? AND company_id = ?`).bind(importId, companyId).first();
	if (!current) return {
		success: false,
		error: "Import job not found"
	};
	const currentStatus = current.status;
	const allowedTransitions = VALID_TRANSITIONS[currentStatus];
	if (!allowedTransitions || !allowedTransitions.includes(newStatus)) return {
		success: false,
		error: `Invalid state transition: ${current.status} → ${newStatus}. Allowed: [${allowedTransitions?.join(", ") || "none"}]`
	};
	const now = nowISO();
	const completedAt = newStatus === "completed" || newStatus === "failed" || newStatus === "rolled_back" ? now : null;
	const result = await db.prepare(`
    UPDATE timeplan_imports
    SET status = ?, failure_reason = ?, completed_at = COALESCE(?, completed_at), updated_at = ?
    WHERE id = ? AND company_id = ? AND status = ?
  `).bind(newStatus, newStatus === "failed" ? failureReason || null : current.failure_reason, completedAt, now, importId, companyId, currentStatus).run();
	if (!result.meta?.changes || result.meta.changes === 0) return {
		success: false,
		error: `Concurrent modification detected: import ${importId} status was changed by another request. Expected status "${currentStatus}" but it was already modified.`
	};
	return {
		success: true,
		data: await db.prepare(`SELECT * FROM timeplan_imports WHERE id = ? AND company_id = ?`).bind(importId, companyId).first()
	};
}
/**
* Update analysis results (records/tasks/milestones/dependencies detected).
* Typically called after format adapter parsing.
*/
async function updateAnalysisResults(db, companyId, importId, results) {
	if (!await db.prepare(`SELECT id FROM timeplan_imports WHERE id = ? AND company_id = ?`).bind(importId, companyId).first()) return {
		success: false,
		error: "Import job not found"
	};
	await db.prepare(`
    UPDATE timeplan_imports
    SET records_detected = ?, tasks_detected = ?, milestones_detected = ?,
        dependencies_detected = ?, updated_at = ?
    WHERE id = ? AND company_id = ?
  `).bind(results.records_detected, results.tasks_detected, results.milestones_detected, results.dependencies_detected, nowISO(), importId, companyId).run();
	return { success: true };
}
/**
* Update import execution results.
* Called after the import execution service finishes.
*/
async function updateImportResults(db, companyId, importId, results) {
	if (!await db.prepare(`SELECT id FROM timeplan_imports WHERE id = ? AND company_id = ?`).bind(importId, companyId).first()) return {
		success: false,
		error: "Import job not found"
	};
	await db.prepare(`
    UPDATE timeplan_imports
    SET records_created = ?, records_updated = ?, records_skipped = ?,
        warning_count = ?, error_count = ?, updated_at = ?
    WHERE id = ? AND company_id = ?
  `).bind(results.records_created, results.records_updated, results.records_skipped, results.warning_count, results.error_count, nowISO(), importId, companyId).run();
	return { success: true };
}
/**
* Store the canonical snapshot (serialized JSON) on the import job.
* Used to regenerate previews without re-parsing the source file.
*/
async function storeCanonicalSnapshot(db, companyId, importId, canonical) {
	if (!await db.prepare(`SELECT id FROM timeplan_imports WHERE id = ? AND company_id = ?`).bind(importId, companyId).first()) return {
		success: false,
		error: "Import job not found"
	};
	const snapshot = JSON.stringify(canonical);
	await db.prepare(`
    UPDATE timeplan_imports SET canonical_snapshot = ?, updated_at = ? WHERE id = ? AND company_id = ?
  `).bind(snapshot, nowISO(), importId, companyId).run();
	return { success: true };
}
/**
* Store the mapping state (for Excel column mapping persistence).
*/
async function storeMappingState(db, companyId, importId, mappingState) {
	if (!await db.prepare(`SELECT id FROM timeplan_imports WHERE id = ? AND company_id = ?`).bind(importId, companyId).first()) return {
		success: false,
		error: "Import job not found"
	};
	await db.prepare(`
    UPDATE timeplan_imports SET mapping_state = ?, updated_at = ? WHERE id = ? AND company_id = ?
  `).bind(JSON.stringify(mappingState), nowISO(), importId, companyId).run();
	return { success: true };
}
/**
* TPI-5: Store the validation result (serialized JSON) on the import job.
* Used to retrieve validation status without re-running validation.
*/
async function storeValidationResult(db, companyId, importId, validationResult) {
	if (!await db.prepare(`SELECT id FROM timeplan_imports WHERE id = ? AND company_id = ?`).bind(importId, companyId).first()) return {
		success: false,
		error: "Import job not found"
	};
	await db.prepare(`
    UPDATE timeplan_imports SET validation_result = ?, updated_at = ? WHERE id = ? AND company_id = ?
  `).bind(JSON.stringify(validationResult), nowISO(), importId, companyId).run();
	return { success: true };
}
/**
* TPI-5: Store the transformed canonical snapshot (serialized JSON).
* This is the normalized representation that both preview and execution use.
*/
async function storeTransformedSnapshot(db, companyId, importId, transformedCanonical) {
	if (!await db.prepare(`SELECT id FROM timeplan_imports WHERE id = ? AND company_id = ?`).bind(importId, companyId).first()) return {
		success: false,
		error: "Import job not found"
	};
	await db.prepare(`
    UPDATE timeplan_imports SET transformed_snapshot = ?, updated_at = ? WHERE id = ? AND company_id = ?
  `).bind(JSON.stringify(transformedCanonical), nowISO(), importId, companyId).run();
	return { success: true };
}
/**
* Cancel an import job (transition to 'failed' from any non-terminal state).
*/
async function cancelImportJob(db, companyId, importId, reason = "Cancelled by user") {
	const current = await db.prepare(`SELECT * FROM timeplan_imports WHERE id = ? AND company_id = ?`).bind(importId, companyId).first();
	if (!current) return {
		success: false,
		error: "Import job not found"
	};
	if (TERMINAL_STATES.includes(current.status)) return {
		success: false,
		error: `Cannot cancel import in terminal state: ${current.status}`
	};
	return transitionImportStatus(db, companyId, importId, "failed", reason);
}
//#endregion
export { storeCanonicalSnapshot as a, storeValidationResult as c, updateImportResults as d, listImportJobs as i, transitionImportStatus as l, createImportJob as n, storeMappingState as o, getImportJob as r, storeTransformedSnapshot as s, cancelImportJob as t, updateAnalysisResults as u };
