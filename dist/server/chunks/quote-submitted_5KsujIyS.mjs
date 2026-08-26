globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { n as createStageHandlers } from "./stage-configs_Cq8VG4Bl.mjs";
//#region src/lib/documents/stage-configs/quote-submitted.config.ts
/** Map source_type to workflow stage label and order */
var SOURCE_TYPE_STAGES = [
	{
		source_type: "customer",
		label: "Business Development",
		order: 1
	},
	{
		source_type: "department_handoff",
		label: "Product Development",
		order: 2
	},
	{
		source_type: "mfg_review",
		label: "Manufacturing Engineering",
		order: 3
	},
	{
		source_type: "tool_eng_review",
		label: "Tool Engineering",
		order: 4
	},
	{
		source_type: "material_review",
		label: "Material",
		order: 5
	},
	{
		source_type: "sourcing_review",
		label: "Sourcing",
		order: 6
	},
	{
		source_type: "pd_consolidation",
		label: "Product Development Consolidation",
		order: 7
	},
	{
		source_type: "customer_pricing",
		label: "Customer Pricing",
		order: 8
	},
	{
		source_type: "management_review",
		label: "Management Review",
		order: 9
	},
	{
		source_type: "quote_ready",
		label: "Quote Ready",
		order: 10
	},
	{
		source_type: "quote_submitted_customer",
		label: "Quote Submitted",
		order: 11
	},
	{
		source_type: "quote_submitted_communication",
		label: "Quote Submitted",
		order: 11
	}
];
var STAGE_ORDER = [
	{
		label: "Business Development",
		source_types: ["customer"],
		order: 1
	},
	{
		label: "Product Development",
		source_types: ["department_handoff"],
		order: 2
	},
	{
		label: "Manufacturing Engineering",
		source_types: ["mfg_review"],
		order: 3
	},
	{
		label: "Tool Engineering",
		source_types: ["tool_eng_review"],
		order: 4
	},
	{
		label: "Material",
		source_types: ["material_review"],
		order: 5
	},
	{
		label: "Sourcing",
		source_types: ["sourcing_review"],
		order: 6
	},
	{
		label: "Product Development Consolidation",
		source_types: ["pd_consolidation"],
		order: 7
	},
	{
		label: "Customer Pricing",
		source_types: ["customer_pricing"],
		order: 8
	},
	{
		label: "Management Review",
		source_types: ["management_review"],
		order: 9
	},
	{
		label: "Quote Ready",
		source_types: ["quote_ready"],
		order: 10
	},
	{
		label: "Quote Submitted",
		source_types: ["quote_submitted_customer", "quote_submitted_communication"],
		order: 11
	}
];
function getStageStatus(order, rfqStatus) {
	const currentLevel = {
		rfq_received: 1,
		rfq_preparation: 2,
		department_reviews: 3,
		development_consolidation: 7,
		pricing_review: 8,
		management_review: 9,
		quote_ready: 10,
		quote_sent: 11,
		won: 12,
		lost: 12
	}[rfqStatus] || 0;
	if (order < currentLevel) return "Completed";
	if (order === currentLevel) return "Current";
	return "Pending";
}
var QUOTE_SUBMITTED_CONFIG = {
	slug: "quote-submitted",
	source_type: "quote_submitted_customer",
	dept_code: "CUSTOMER_PRICING",
	storage_folder: "quote-submitted",
	display_name: "Quote Submitted",
	category: "quote_submitted",
	write_access: [
		"customer_pricing",
		"business_development",
		"admin"
	],
	allowed_statuses: ["quote_sent"],
	allowed_screen_keys: ["submission"],
	lock_mode: "always",
	auto_lock_on_create: true,
	supports_put: false,
	supports_delete: false,
	async extraPostFields(formData, db, rfqId, companyId) {
		return { source_type_override: (formData.get("doc_type") || "customer_submission") === "communication" ? "quote_submitted_communication" : "quote_submitted_customer" };
	},
	async getEnrichment(db, rfqId, companyId, rfq) {
		const stmts = [
			db.prepare("SELECT name, email FROM users WHERE id = ?").bind(rfq.quote_submitted_by || "___none___"),
			db.prepare("SELECT company_name FROM customers WHERE id = ?").bind(rfq.customer_id || "___none___"),
			db.prepare(`SELECT d.*, u.name as uploader_name
         FROM documents d LEFT JOIN users u ON d.uploaded_by = u.id
         WHERE d.rfq_id = ? AND d.company_id = ? AND d.source_type = 'quote_submitted_customer'
         ORDER BY d.created_at`).bind(rfqId, companyId),
			db.prepare(`SELECT d.*, u.name as uploader_name
         FROM documents d LEFT JOIN users u ON d.uploaded_by = u.id
         WHERE d.rfq_id = ? AND d.company_id = ? AND d.source_type = 'quote_submitted_communication'
         ORDER BY d.created_at`).bind(rfqId, companyId),
			db.prepare(`SELECT d.*, u.name as uploader_name
         FROM documents d LEFT JOIN users u ON d.uploaded_by = u.id
         WHERE d.rfq_id = ? AND d.company_id = ?
         ORDER BY d.created_at`).bind(rfqId, companyId)
		];
		const results = await db.batch(stmts);
		const submitterRow = results[0].results?.[0];
		const submitterName = submitterRow?.name || submitterRow?.email || "";
		const customerName = (results[1].results?.[0])?.company_name || "";
		const customerSubmissionDocs = results[2].results || [];
		const communicationDocs = results[3].results || [];
		const allDocs = results[4].results || [];
		const stagePackage = {};
		for (const stage of STAGE_ORDER) stagePackage[stage.label] = {
			label: stage.label,
			order: stage.order,
			status: getStageStatus(stage.order, rfq.status),
			documents: []
		};
		for (const doc of allDocs) if (SOURCE_TYPE_STAGES.find((s) => s.source_type === doc.source_type)) {
			const stageLabel = STAGE_ORDER.find((s) => s.source_types.includes(doc.source_type))?.label;
			if (stageLabel && stagePackage[stageLabel]) stagePackage[stageLabel].documents.push(doc);
		}
		const totalDocuments = allDocs.length;
		const departmentsUploaded = Object.values(stagePackage).filter((s) => s.documents.length > 0).length;
		let latestUploadDept = "";
		let latestUploadDate = "";
		for (const stage of Object.values(stagePackage)) for (const doc of stage.documents) if (!latestUploadDate || doc.created_at > latestUploadDate) {
			latestUploadDate = doc.created_at;
			latestUploadDept = stage.label;
		}
		return {
			customer_submission_documents: customerSubmissionDocs,
			customer_communication: communicationDocs,
			submission_info: {
				submitted_by: submitterName,
				submitted_at: rfq.quote_submitted_at,
				quote_value: rfq.total_quote_value || rfq.estimated_value,
				currency: rfq.currency_code,
				quote_valid_until: rfq.quote_valid_until,
				customer_name: customerName,
				rfq_status: rfq.status
			},
			documents_summary: {
				total_documents: totalDocuments,
				departments_uploaded: departmentsUploaded,
				latest_upload_dept: latestUploadDept,
				latest_upload_date: latestUploadDate
			},
			rfq_package: Object.values(stagePackage).sort((a, b) => a.order - b.order),
			rfq_number: rfq.rfq_number
		};
	}
};
//#endregion
//#region src/pages/workspace/rfqs/[id]/documents/quote-submitted.ts
/**
* Quote Submitted Documents — Backward-Compatible Wrapper
* ────────────────────────────────────────────────────────
* This file preserves the existing URL route:
*   /workspace/rfqs/[id]/documents/quote-submitted
*
* It delegates all logic to the generic stage document handler.
* Note: Only GET and POST are supported (no PUT/DELETE — documents are immutable).
*
* DO NOT add logic here. All document handling lives in
* src/lib/documents/stage-document-handler.ts with configuration in
* src/lib/documents/stage-configs/quote-submitted.config.ts
*/
var quote_submitted_exports = /* @__PURE__ */ __exportAll({
	GET: () => GET,
	POST: () => POST,
	prerender: () => false
});
var { GET, POST } = createStageHandlers(QUOTE_SUBMITTED_CONFIG);
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/rfqs/[id]/documents/quote-submitted@_@ts
var page = () => quote_submitted_exports;
//#endregion
export { page };
