globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { n as createStageHandlers } from "./stage-configs_CDO21MTq.mjs";
//#region src/lib/documents/stage-configs/customer-pricing.config.ts
var CUSTOMER_PRICING_CONFIG = {
	slug: "customer-pricing",
	source_type: "customer_pricing",
	dept_code: "CUSTOMER_PRICING",
	storage_folder: "customer-pricing",
	display_name: "Customer Pricing",
	category: "customer_pricing_doc",
	write_access: [
		"customer_pricing",
		"admin",
		"management"
	],
	delete_access: ["customer_pricing"],
	allowed_statuses: ["costing"],
	allowed_screen_keys: ["cost_entry"],
	lock_mode: "field",
	async getEnrichment(db, rfqId, companyId, rfq) {
		const { results: docs } = await db.prepare(`SELECT id, is_locked FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = 'customer_pricing'`).bind(rfqId, companyId).all();
		const allDocs = docs || [];
		const documentCount = allDocs.length;
		const docIsLocked = allDocs.length > 0 && allDocs[0].is_locked === 1;
		return {
			validation: {
				document_count: documentCount,
				has_quote_value: !!(rfq.total_quote_value || rfq.estimated_value) && (rfq.total_quote_value || rfq.estimated_value) > 0,
				has_submission_date: !!rfq.customer_submission_date,
				has_currency: !!rfq.currency_code,
				is_satisfied: documentCount >= 1,
				is_locked: docIsLocked
			},
			quote_info: {
				estimated_value: rfq.total_quote_value || rfq.estimated_value,
				currency_code: rfq.currency_code,
				quote_valid_until: rfq.quote_valid_until,
				customer_submission_date: rfq.customer_submission_date,
				payment_terms: rfq.payment_terms,
				delivery_terms: rfq.delivery_terms,
				commercial_remarks: rfq.commercial_remarks
			}
		};
	}
};
//#endregion
//#region src/pages/workspace/rfqs/[id]/documents/customer-pricing.ts
/**
* Customer Pricing Documents — Backward-Compatible Wrapper
* ─────────────────────────────────────────────────────────
* This file preserves the existing URL route:
*   /workspace/rfqs/[id]/documents/customer-pricing
*
* It delegates all logic to the generic stage document handler.
*
* DO NOT add logic here. All document handling lives in
* src/lib/documents/stage-document-handler.ts with configuration in
* src/lib/documents/stage-configs/customer-pricing.config.ts
*/
var customer_pricing_exports = /* @__PURE__ */ __exportAll({
	DELETE: () => DELETE,
	GET: () => GET,
	POST: () => POST,
	PUT: () => PUT,
	prerender: () => false
});
var { GET, POST, PUT, DELETE } = createStageHandlers(CUSTOMER_PRICING_CONFIG);
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/rfqs/[id]/documents/customer-pricing@_@ts
var page = () => customer_pricing_exports;
//#endregion
export { page };
