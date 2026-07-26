globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { n as createStageHandlers } from "./stage-configs_ClP74aQm.mjs";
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
		if (!await db.prepare("SELECT department_id FROM rfq_department_targets WHERE rfq_id = ? AND company_id = ? AND department_id = ?").bind(rfqId, companyId, departmentId).first()) return { error: "Department is not assigned to this RFQ" };
		return { department_id: departmentId };
	},
	buildStoragePath(companyId, rfqId, docId, version, ext, departmentId) {
		return `docs/${companyId}/${rfqId}/handoff/${departmentId}/${docId}_v${version}.${ext}`;
	},
	async getEnrichment(db, rfqId, companyId, rfq) {
		const [deptResult, docsResult] = await db.batch([db.prepare(`SELECT t.department_id, d.department_name, d.department_code, t.target_date
         FROM rfq_department_targets t
         JOIN departments d ON t.department_id = d.id
         WHERE t.rfq_id = ? AND t.company_id = ? AND d.department_code NOT IN ('PRICING', 'MGMT', 'BD', 'PD')
         ORDER BY d.sort_order`).bind(rfqId, companyId), db.prepare(`SELECT d.*, u.name as uploader_name
         FROM documents d
         LEFT JOIN users u ON d.uploaded_by = u.id
         WHERE d.rfq_id = ? AND d.company_id = ? AND d.source_type = 'department_handoff'
         ORDER BY d.department_id, d.created_at`).bind(rfqId, companyId)]);
		const departments = deptResult.results || [];
		const allDocs = docsResult.results || [];
		const docsByDept = {};
		for (const doc of allDocs) {
			if (!docsByDept[doc.department_id]) docsByDept[doc.department_id] = [];
			docsByDept[doc.department_id].push(doc);
		}
		const departmentSummary = departments.map((dept) => ({
			department_id: dept.department_id,
			department_name: dept.department_name,
			department_code: dept.department_code,
			target_date: dept.target_date,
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
