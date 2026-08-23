globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { d as resolveAccessType } from "./rbac_CgUbvr9g.mjs";
import { n as validateCommercialDates, t as formatValidationErrors } from "./commercial-dates_Czno_bsi.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/rfqs/[id]/documents/customer-pricing-quote.ts
var customer_pricing_quote_exports = /* @__PURE__ */ __exportAll({
	GET: () => GET,
	POST: () => POST,
	PUT: () => PUT,
	prerender: () => false
});
/**
* Customer Pricing Quote Information API
* 
* Saves/updates quote information fields on the RFQ during the costing stage.
* Only customer_pricing access type can edit.
* 
* POST/PUT - Update quote fields on the rfqs table
* GET      - Return current quote info
*/
var GET = async ({ params, locals }) => {
	const db = env.DB;
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	const rfqId = params.id;
	if (!rfqId) return json({ error: "Missing RFQ ID" }, 400);
	const companyId = user.company_id;
	if (!companyId) return json({ error: "No company context" }, 403);
	const rfq = await db.prepare("SELECT id, status, estimated_value, total_quote_value, currency_code, quote_valid_until, customer_submission_date, payment_terms, delivery_terms, commercial_remarks FROM rfqs WHERE id = ? AND company_id = ?").bind(rfqId, companyId).first();
	if (!rfq) return json({ error: "RFQ not found" }, 404);
	return json({
		quote_info: {
			estimated_value: rfq.total_quote_value || rfq.estimated_value,
			currency_code: rfq.currency_code,
			quote_valid_until: rfq.quote_valid_until,
			customer_submission_date: rfq.customer_submission_date,
			payment_terms: rfq.payment_terms,
			delivery_terms: rfq.delivery_terms,
			commercial_remarks: rfq.commercial_remarks
		},
		rfq_status: rfq.status
	});
};
var POST = async ({ params, request, locals }) => {
	return handleUpdate(params, request, locals);
};
var PUT = async ({ params, request, locals }) => {
	return handleUpdate(params, request, locals);
};
async function handleUpdate(params, request, locals) {
	const db = env.DB;
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	const rfqId = params.id;
	if (!rfqId) return json({ error: "Missing RFQ ID" }, 400);
	const userAccessType = resolveAccessType(user);
	const companyId = user.company_id;
	if (!companyId) return json({ error: "No company context" }, 403);
	if (userAccessType !== "customer_pricing" && userAccessType !== "admin" && userAccessType !== "management") return json({ error: "Only Customer Pricing, Admin, or Management can update quote information" }, 403);
	const rfq = await db.prepare("SELECT id, status, rfq_received_date, expected_award_date, customer_submission_date FROM rfqs WHERE id = ? AND company_id = ?").bind(rfqId, companyId).first();
	if (!rfq) return json({ error: "RFQ not found" }, 404);
	if (rfq.status !== "costing") return json({ error: `Cannot update quote information in current status: ${rfq.status}` }, 400);
	let body;
	try {
		body = await request.json();
	} catch {
		return json({ error: "Invalid JSON body" }, 400);
	}
	const updates = [];
	const bindings = [];
	if (body.customer_submission_date !== void 0 && body.customer_submission_date) {
		const dateCheck = validateCommercialDates({
			rfq_received_date: rfq.rfq_received_date,
			customer_submission_date: body.customer_submission_date,
			expected_award_date: rfq.expected_award_date
		});
		if (!dateCheck.valid) return json({ error: formatValidationErrors(dateCheck.errors) }, 400);
	}
	if (body.estimated_value !== void 0) {
		updates.push("estimated_value = ?");
		bindings.push(body.estimated_value !== null && body.estimated_value !== "" ? Number(body.estimated_value) : null);
	}
	if (body.currency_code !== void 0) {
		updates.push("currency_code = ?");
		bindings.push(body.currency_code || null);
	}
	if (body.quote_valid_until !== void 0) {
		updates.push("quote_valid_until = ?");
		bindings.push(body.quote_valid_until || null);
	}
	if (body.customer_submission_date !== void 0) {
		updates.push("customer_submission_date = ?");
		bindings.push(body.customer_submission_date || null);
	}
	if (body.payment_terms !== void 0) {
		updates.push("payment_terms = ?");
		bindings.push(body.payment_terms || null);
	}
	if (body.delivery_terms !== void 0) {
		updates.push("delivery_terms = ?");
		bindings.push(body.delivery_terms || null);
	}
	if (body.commercial_remarks !== void 0) {
		updates.push("commercial_remarks = ?");
		bindings.push(body.commercial_remarks || null);
	}
	if (updates.length === 0) return json({ error: "No fields to update" }, 400);
	const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	updates.push("updated_at = ?");
	bindings.push(ts);
	bindings.push(rfqId);
	bindings.push(companyId);
	await db.prepare(`UPDATE rfqs SET ${updates.join(", ")} WHERE id = ? AND company_id = ?`).bind(...bindings).run();
	const updated = await db.prepare("SELECT estimated_value, currency_code, quote_valid_until, customer_submission_date, payment_terms, delivery_terms, commercial_remarks FROM rfqs WHERE id = ? AND company_id = ?").bind(rfqId, companyId).first();
	return json({
		success: true,
		quote_info: {
			estimated_value: updated.estimated_value,
			currency_code: updated.currency_code,
			quote_valid_until: updated.quote_valid_until,
			customer_submission_date: updated.customer_submission_date,
			payment_terms: updated.payment_terms,
			delivery_terms: updated.delivery_terms,
			commercial_remarks: updated.commercial_remarks
		}
	});
}
function json(data, status = 200) {
	return new Response(JSON.stringify(data), {
		status,
		headers: { "Content-Type": "application/json" }
	});
}
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/rfqs/[id]/documents/customer-pricing-quote@_@ts
var page = () => customer_pricing_quote_exports;
//#endregion
export { page };
