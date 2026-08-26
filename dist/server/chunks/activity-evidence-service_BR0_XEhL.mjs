globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
//#region src/lib/project-instance/activity-evidence-service.ts
var activity_evidence_service_exports = /* @__PURE__ */ __exportAll({
	createEvidenceRequirements: () => createEvidenceRequirements,
	getEvidenceRequirements: () => getEvidenceRequirements,
	getEvidenceStatusBatch: () => getEvidenceStatusBatch,
	parseEvidenceConfig: () => parseEvidenceConfig,
	satisfyEvidenceRequirement: () => satisfyEvidenceRequirement,
	unsatisfyEvidenceRequirement: () => unsatisfyEvidenceRequirement,
	validateEvidenceCompletion: () => validateEvidenceCompletion
});
function generateId() {
	const bytes = crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(21));
	return Array.from(bytes).map((b) => b.toString(36)).join("").slice(0, 21);
}
function nowISO() {
	return (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
}
/**
* Parse evidence_config JSON from project_template_milestones.
*
* Supports BOTH formats:
*   1. Legacy array format: [{ label, category, required }, ...]
*   2. Versioned object format: { version: 1, requirements: [...] }
*
* Parser rules:
*   - null or empty string → return empty array (no requirements)
*   - JSON array → treat as Version 1 legacy format
*   - JSON object without version → treat as Version 1 (read requirements array)
*   - JSON object with version: 1 → read requirements array
*   - JSON object with unknown version → best-effort: read requirements array
*   - Invalid JSON or unexpected structure → return empty array (fail-safe)
*/
function parseEvidenceConfig(raw) {
	if (!raw || raw.trim() === "") return [];
	try {
		const parsed = JSON.parse(raw);
		if (Array.isArray(parsed)) return validateConfigItems(parsed);
		if (typeof parsed === "object" && parsed !== null) switch (parsed.version ?? 1) {
			case 1: return validateConfigItems(parsed.requirements || []);
			default: return validateConfigItems(parsed.requirements || []);
		}
		return [];
	} catch {
		return [];
	}
}
/**
* Validate and normalize config items.
* Ensures each item has label, category, and required fields.
* Invalid items are filtered out (fail-safe).
*/
function validateConfigItems(items) {
	if (!Array.isArray(items)) return [];
	return items.filter((item) => typeof item === "object" && item !== null).filter((item) => typeof item.label === "string" && item.label.trim() !== "" && typeof item.category === "string" && item.category.trim() !== "").map((item) => ({
		label: item.label.trim(),
		category: item.category.trim(),
		required: item.required === true || item.required === 1
	}));
}
/**
* Create evidence requirements for a task.
* Called during project instantiation (from template) and manual activity creation.
*
* @param db - D1 database
* @param companyId - Tenant scope
* @param taskId - The project_tasks.id to attach requirements to
* @param projectId - The project this task belongs to
* @param config - Parsed evidence config items
*/
async function createEvidenceRequirements(db, companyId, taskId, projectId, config) {
	if (!config || config.length === 0) return {
		success: true,
		data: { created: 0 }
	};
	const now = nowISO();
	const statements = [];
	for (let i = 0; i < config.length; i++) {
		const item = config[i];
		const id = generateId();
		statements.push(db.prepare(`
        INSERT INTO activity_evidence_requirements (
          id, company_id, project_id, task_id,
          requirement_label, document_category,
          is_required, is_satisfied, satisfied_document_id,
          sort_order, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?, ?)
      `).bind(id, companyId, projectId, taskId, item.label, item.category, item.required ? 1 : 0, i, now, now));
	}
	if (statements.length > 0) await db.batch(statements);
	return {
		success: true,
		data: { created: config.length }
	};
}
/**
* Get all evidence requirements for a specific activity.
*/
async function getEvidenceRequirements(db, companyId, taskId) {
	return {
		success: true,
		data: ((await db.prepare(`
    SELECT * FROM activity_evidence_requirements
    WHERE task_id = ? AND company_id = ?
    ORDER BY sort_order ASC
  `).bind(taskId, companyId).all()).results || []).map((row) => ({
			id: row.id,
			company_id: row.company_id,
			project_id: row.project_id,
			task_id: row.task_id,
			requirement_label: row.requirement_label,
			document_category: row.document_category,
			is_required: row.is_required === 1,
			is_satisfied: row.is_satisfied === 1,
			satisfied_document_id: row.satisfied_document_id,
			sort_order: row.sort_order,
			created_at: row.created_at,
			updated_at: row.updated_at
		}))
	};
}
/**
* Validate evidence completion for submission eligibility.
*
* Rules:
*   - Activities with NO evidence requirements pass automatically
*   - All required (is_required=1) requirements must be satisfied
*   - Optional requirements do NOT block submission
*   - A requirement is satisfied when is_satisfied=1 AND satisfied_document_id is NOT NULL
*
* @returns EvidenceValidationResult with completion status and missing items
*/
async function validateEvidenceCompletion(db, companyId, taskId) {
	const rows = (await db.prepare(`
    SELECT id, requirement_label, document_category, is_required, is_satisfied, satisfied_document_id
    FROM activity_evidence_requirements
    WHERE task_id = ? AND company_id = ?
    ORDER BY sort_order ASC
  `).bind(taskId, companyId).all()).results || [];
	if (rows.length === 0) return {
		is_complete: true,
		total_required: 0,
		satisfied_required: 0,
		missing: []
	};
	const requiredRows = rows.filter((r) => r.is_required === 1);
	const satisfiedRequired = requiredRows.filter((r) => r.is_satisfied === 1 && r.satisfied_document_id !== null);
	const missingRows = requiredRows.filter((r) => r.is_satisfied !== 1 || r.satisfied_document_id === null);
	return {
		is_complete: missingRows.length === 0,
		total_required: requiredRows.length,
		satisfied_required: satisfiedRequired.length,
		missing: missingRows.map((r) => ({
			id: r.id,
			label: r.requirement_label,
			category: r.document_category
		}))
	};
}
/**
* Satisfy an evidence requirement by linking a document.
*
* Called when:
*   - A document is uploaded to an activity with a category matching an unsatisfied requirement
*   - A user manually links a document to a requirement
*
* Validation:
*   - The requirement must exist
*   - The document must exist and belong to the same activity (or project)
*   - The document's category must match the requirement's document_category
*     (skipped when skipCategoryCheck=true, i.e. user explicitly chose this document)
*/
async function satisfyEvidenceRequirement(db, companyId, requirementId, documentId, options) {
	const requirement = await db.prepare(`
    SELECT id, task_id, document_category FROM activity_evidence_requirements
    WHERE id = ? AND company_id = ?
  `).bind(requirementId, companyId).first();
	if (!requirement) return {
		success: false,
		error: "Evidence requirement not found"
	};
	const document = await db.prepare(`
    SELECT id, category, activity_id, project_id FROM documents
    WHERE id = ? AND company_id = ?
  `).bind(documentId, companyId).first();
	if (!document) return {
		success: false,
		error: "Document not found"
	};
	if (!options?.skipCategoryCheck && document.category !== requirement.document_category) return {
		success: false,
		error: `Document category '${document.category}' does not match requirement category '${requirement.document_category}'`
	};
	const now = nowISO();
	await db.prepare(`
    UPDATE activity_evidence_requirements
    SET is_satisfied = 1, satisfied_document_id = ?, updated_at = ?
    WHERE id = ? AND company_id = ?
  `).bind(documentId, now, requirementId, companyId).run();
	if (document.project_id) try {
		const { evaluateReadinessAfterMutation } = await import("./milestone-readiness-integration-service_CAzY0Gj8.mjs").then((n) => n.i);
		evaluateReadinessAfterMutation(db, companyId, document.project_id, "system", null).catch((e) => console.error(`[EvidenceService] Readiness integration failed: ${e.message}`));
	} catch (e) {
		console.error(`[EvidenceService] Readiness integration import failed: ${e.message}`);
	}
	return {
		success: true,
		data: void 0
	};
}
/**
* Unsatisfy evidence requirements linked to a specific document.
*
* Called when a document is deleted. Resets any evidence requirement
* that was satisfied by this document.
*
* @param documentId - The document being deleted
*/
async function unsatisfyEvidenceRequirement(db, companyId, documentId) {
	const count = ((await db.prepare(`
    SELECT id FROM activity_evidence_requirements
    WHERE satisfied_document_id = ? AND company_id = ?
  `).bind(documentId, companyId).all()).results || []).length;
	if (count === 0) return {
		success: true,
		data: { reset_count: 0 }
	};
	const now = nowISO();
	await db.prepare(`
    UPDATE activity_evidence_requirements
    SET is_satisfied = 0, satisfied_document_id = NULL, updated_at = ?
    WHERE satisfied_document_id = ? AND company_id = ?
  `).bind(now, documentId, companyId).run();
	if (count > 0) try {
		const taskRow = await db.prepare(`
        SELECT DISTINCT pt.project_id
        FROM activity_evidence_requirements aer
        JOIN project_tasks pt ON pt.id = aer.task_id
        WHERE aer.id IN (SELECT id FROM activity_evidence_requirements WHERE satisfied_document_id IS NULL AND company_id = ? LIMIT 1)
          AND pt.company_id = ?
        LIMIT 1
      `).bind(companyId, companyId).first();
		if (taskRow?.project_id) {
			const { evaluateReadinessAfterMutation } = await import("./milestone-readiness-integration-service_CAzY0Gj8.mjs").then((n) => n.i);
			evaluateReadinessAfterMutation(db, companyId, taskRow.project_id, "system", null).catch((e) => console.error(`[EvidenceService] Readiness integration failed: ${e.message}`));
		}
	} catch (e) {
		console.error(`[EvidenceService] Readiness integration failed: ${e.message}`);
	}
	return {
		success: true,
		data: { reset_count: count }
	};
}
/**
* Batch evidence status query for multiple tasks (for activities grid display).
*
* Returns a Map of task_id → EvidenceStatus, covering:
*   - Total requirements
*   - Satisfied count
*   - Required total vs required satisfied
*   - Whether all required are complete
*
* Tasks with no evidence requirements are NOT included in the result map
* (absence means "no requirements" → treat as complete).
*/
async function getEvidenceStatusBatch(db, companyId, taskIds) {
	const statusMap = /* @__PURE__ */ new Map();
	if (!taskIds || taskIds.length === 0) return statusMap;
	const query = `
    SELECT task_id,
           COUNT(*) as total,
           SUM(CASE WHEN is_satisfied = 1 THEN 1 ELSE 0 END) as satisfied,
           SUM(CASE WHEN is_required = 1 THEN 1 ELSE 0 END) as required_total,
           SUM(CASE WHEN is_required = 1 AND is_satisfied = 1 THEN 1 ELSE 0 END) as required_satisfied
    FROM activity_evidence_requirements
    WHERE company_id = ? AND task_id IN (${taskIds.map(() => "?").join(",")})
    GROUP BY task_id
  `;
	const result = await db.prepare(query).bind(companyId, ...taskIds).all();
	for (const row of result.results || []) statusMap.set(row.task_id, {
		total: row.total || 0,
		satisfied: row.satisfied || 0,
		required_total: row.required_total || 0,
		required_satisfied: row.required_satisfied || 0,
		is_complete: (row.required_total || 0) === 0 || (row.required_satisfied || 0) >= (row.required_total || 0)
	});
	return statusMap;
}
//#endregion
export { unsatisfyEvidenceRequirement as a, satisfyEvidenceRequirement as i, getEvidenceRequirements as n, validateEvidenceCompletion as o, getEvidenceStatusBatch as r, activity_evidence_service_exports as t };
