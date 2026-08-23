globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { n as createStageHandlers } from "./stage-configs_DO4po5-P.mjs";
//#region src/lib/documents/stage-configs/quote-ready.config.ts
var QUOTE_READY_CONFIG = {
	slug: "quote-ready",
	source_type: "quote_ready",
	dept_code: "CUSTOMER_PRICING",
	storage_folder: "quote-ready",
	display_name: "Quote Ready",
	category: "quote_ready_doc",
	write_access: ["customer_pricing", "admin"],
	allowed_statuses: ["quote_ready"],
	allowed_screen_keys: ["quote_preparation"],
	lock_mode: "status",
	locked_statuses: [
		"quote_sent",
		"won",
		"lost"
	],
	async getEnrichment(db, rfqId, companyId, rfq) {
		const stmts = [
			db.prepare(`SELECT id FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = 'quote_ready'`).bind(rfqId, companyId),
			db.prepare(`SELECT COUNT(*) as cnt FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = 'customer_pricing'`).bind(rfqId, companyId),
			db.prepare("SELECT company_name FROM customers WHERE id = ?").bind(rfq.customer_id || "___none___"),
			db.prepare("SELECT name FROM users WHERE id = ?").bind(rfq.management_approved_by || "___none___")
		];
		const results = await db.batch(stmts);
		const documentCount = (results[0].results || []).length;
		const isLocked = rfq.status === "quote_sent" || rfq.status === "won" || rfq.status === "lost";
		const cpDocCount = (results[1].results?.[0])?.cnt || 0;
		const customerName = (results[2].results?.[0])?.company_name || "";
		const approverName = (results[3].results?.[0])?.name || "";
		const hasManagementApproval = !!rfq.management_approved_at || [
			"quote_ready",
			"quote_sent",
			"won",
			"lost"
		].includes(rfq.status);
		const hasFinalDocument = documentCount >= 1;
		const quoteValue = rfq.total_quote_value || rfq.estimated_value;
		const hasQuoteValue = !!quoteValue && quoteValue > 0;
		const hasSubmissionDate = !!rfq.customer_submission_date;
		const hasCustomer = !!rfq.customer_id && customerName.length > 0;
		return {
			verification: {
				management_approval: hasManagementApproval,
				final_document_available: hasFinalDocument,
				quote_value_entered: hasQuoteValue,
				submission_date_ready: hasSubmissionDate,
				customer_verified: hasCustomer,
				all_passed: hasManagementApproval && hasFinalDocument && hasQuoteValue && hasSubmissionDate && hasCustomer,
				is_locked: isLocked,
				document_count: documentCount,
				commercial_doc_count: cpDocCount
			},
			quote_info: {
				estimated_value: rfq.total_quote_value || rfq.estimated_value,
				total_quote_value: rfq.total_quote_value,
				currency_code: rfq.currency_code,
				quote_valid_until: rfq.quote_valid_until,
				customer_submission_date: rfq.customer_submission_date,
				payment_terms: rfq.payment_terms,
				delivery_terms: rfq.delivery_terms,
				commercial_remarks: rfq.commercial_remarks
			},
			approval_info: {
				approved_at: rfq.management_approved_at,
				approved_by: approverName
			},
			customer_name: customerName,
			quote_submitted_at: rfq.quote_submitted_at
		};
	}
};
//#endregion
//#region src/pages/workspace/rfqs/[id]/documents/quote-ready.ts
/**
* Quote Ready Documents — Backward-Compatible Wrapper
* ────────────────────────────────────────────────────
* This file preserves the existing URL route:
*   /workspace/rfqs/[id]/documents/quote-ready
*
* It delegates all logic to the generic stage document handler.
*
* DO NOT add logic here. All document handling lives in
* src/lib/documents/stage-document-handler.ts with configuration in
* src/lib/documents/stage-configs/quote-ready.config.ts
*/
var quote_ready_exports = /* @__PURE__ */ __exportAll({
	DELETE: () => DELETE,
	GET: () => GET,
	POST: () => POST,
	PUT: () => PUT,
	prerender: () => false
});
var { GET, POST, PUT, DELETE } = createStageHandlers(QUOTE_READY_CONFIG);
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/rfqs/[id]/documents/quote-ready@_@ts
var page = () => quote_ready_exports;
//#endregion
export { page };
