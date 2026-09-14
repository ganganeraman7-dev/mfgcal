globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { c as getParallelDepartments } from "./template-service_BnaU4rYa.mjs";
import { n as createStageHandlers } from "./stage-configs_Dt5DUQlL.mjs";
//#region src/lib/documents/stage-configs/department-handoff.config.ts
var DEPARTMENT_HANDOFF_CONFIG = {
	slug: "department-handoff",
	source_type: "department_handoff",
	dept_code: "PD",
	storage_folder: "handoff",
	display_name: "Department Handoff",
	category: "department_handoff",
	write_access: ["product_development"],
	allowed_statuses: ["reviewing", "rfq_preparation"],
	allowed_screen_keys: ["document_review"],
	lock_mode: "field",
	async extraPostFields(formData, db, rfqId, companyId) {
		const departmentId = formData.get("department_id");
		if (!departmentId) return { error: "department_id is required" };
		if (!await db.prepare("SELECT id FROM departments WHERE id = ? AND company_id = ?").bind(departmentId, companyId).first()) return { error: "Department not found" };
		const parallelDepts = await getParallelDepartments(db, companyId);
		let isInTemplate = parallelDepts.some((d) => d.department_id === departmentId);
		if (!isInTemplate) {
			const targetDept = await db.prepare("SELECT department_name FROM departments WHERE id = ? AND company_id = ?").bind(departmentId, companyId).first();
			if (targetDept) {
				const targetName = targetDept.department_name.toLowerCase().trim();
				isInTemplate = parallelDepts.some((d) => d.department_name.toLowerCase().trim() === targetName);
			}
		}
		if (!isInTemplate) {
			if (!await db.prepare("SELECT department_id FROM rfq_department_targets WHERE rfq_id = ? AND company_id = ? AND department_id = ?").bind(rfqId, companyId, departmentId).first()) return { error: "Department is not a valid parallel review department" };
		}
		return { department_id: departmentId };
	},
	buildStoragePath(companyId, rfqId, docId, version, ext, departmentId) {
		return `docs/${companyId}/${rfqId}/handoff/${departmentId}/${docId}_v${version}.${ext}`;
	},
	async getEnrichment(db, rfqId, companyId, rfq) {
		const parallelSteps = await getParallelDepartments(db, companyId);
		const [deptResult, targetsResult, docsResult] = await db.batch([
			db.prepare(`SELECT id, department_name, department_code, sort_order
         FROM departments
         WHERE company_id = ?
         ORDER BY sort_order`).bind(companyId),
			db.prepare(`SELECT department_id, department_name, target_date
         FROM rfq_department_targets
         WHERE rfq_id = ? AND company_id = ?`).bind(rfqId, companyId),
			db.prepare(`SELECT d.*, u.name as uploader_name
         FROM documents d
         LEFT JOIN users u ON d.uploaded_by = u.id
         WHERE d.rfq_id = ? AND d.company_id = ? AND d.source_type = 'department_handoff'
         ORDER BY d.department_id, d.created_at`).bind(rfqId, companyId)
		]);
		const allDepts = deptResult.results || [];
		const deptById = {};
		const deptByName = {};
		for (const d of allDepts) {
			deptById[d.id] = d;
			deptByName[d.department_name.toLowerCase().trim()] = d;
		}
		const targetDates = targetsResult.results || [];
		const targetDateMap = {};
		for (const t of targetDates) {
			targetDateMap[t.department_id] = t.target_date;
			if (t.department_name) {
				const nameKey = "__name__" + t.department_name.toLowerCase().trim();
				targetDateMap[nameKey] = t.target_date;
			}
		}
		const allDocs = docsResult.results || [];
		const docsByDept = {};
		for (const doc of allDocs) {
			if (!docsByDept[doc.department_id]) docsByDept[doc.department_id] = [];
			docsByDept[doc.department_id].push(doc);
		}
		const NON_REVIEW_CODES = /* @__PURE__ */ new Set([
			"PRICING",
			"MGMT",
			"BD",
			"PD"
		]);
		const departments = [];
		const seenIds = /* @__PURE__ */ new Set();
		for (const step of parallelSteps) {
			let resolved = deptById[step.department_id];
			if (!resolved) resolved = deptByName[step.department_name.toLowerCase().trim()];
			if (!resolved) continue;
			if (NON_REVIEW_CODES.has(resolved.department_code)) continue;
			if (seenIds.has(resolved.id)) continue;
			seenIds.add(resolved.id);
			departments.push({
				department_id: resolved.id,
				department_name: resolved.department_name,
				department_code: resolved.department_code,
				sort_order: resolved.sort_order
			});
		}
		departments.sort((a, b) => a.sort_order - b.sort_order);
		const departmentSummary = departments.map((dept) => ({
			department_id: dept.department_id,
			department_name: dept.department_name,
			department_code: dept.department_code,
			target_date: targetDateMap[dept.department_id] || targetDateMap["__name__" + dept.department_name.toLowerCase().trim()] || null,
			documents: docsByDept[dept.department_id] || [],
			document_count: (docsByDept[dept.department_id] || []).length,
			is_satisfied: (docsByDept[dept.department_id] || []).length >= 1
		}));
		return {
			departments: departmentSummary,
			validation: {
				all_satisfied: departmentSummary.every((d) => d.is_satisfied),
				total_documents: allDocs.length,
				departments_with_docs: departmentSummary.filter((d) => d.is_satisfied).length,
				departments_total: departmentSummary.length
			}
		};
	}
};
//#endregion
//#region src/pages/workspace/rfqs/[id]/documents/department-handoff.ts
/**
* Department Handoff Documents — Backward-Compatible Wrapper
* ──────────────────────────────────────────────────────────
* This file preserves the existing URL route:
*   /workspace/rfqs/[id]/documents/department-handoff
*
* It delegates all logic to the generic stage document handler.
*
* DO NOT add logic here. All document handling lives in
* src/lib/documents/stage-document-handler.ts with configuration in
* src/lib/documents/stage-configs/department-handoff.config.ts
*/
var department_handoff_exports = /* @__PURE__ */ __exportAll({
	DELETE: () => DELETE,
	GET: () => GET,
	POST: () => POST,
	PUT: () => PUT,
	prerender: () => false
});
var { GET, POST, PUT, DELETE } = createStageHandlers(DEPARTMENT_HANDOFF_CONFIG);
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/rfqs/[id]/documents/department-handoff@_@ts
var page = () => department_handoff_exports;
//#endregion
export { page };
