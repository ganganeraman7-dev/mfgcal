globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { b as useDynamicWorkflow, h as resolveEffectiveStatus } from "./template-service_DxDPreWZ.mjs";
import { f as resolveAccessType } from "./rbac_DRrRTgag.mjs";
import { n as logAudit, t as getClientIp } from "./audit_eI0ID59Q.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/rfqs/[id]/documents/quote-revisions.ts
var quote_revisions_exports = /* @__PURE__ */ __exportAll({
	GET: () => GET,
	POST: () => POST,
	prerender: () => false
});
/**
* Quote Revisions API
* 
* GET  - Returns all quote revisions for this RFQ
* POST - Creates a new quote revision (BD/Admin only while quote_sent)
* 
* Each revision represents a price change after customer negotiation.
* Revisions are numbered sequentially (R1, R2, R3, ...).
*/
var GET = async ({ params, locals }) => {
	const db = env.DB;
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	const rfqId = params.id;
	if (!rfqId) return json({ error: "Missing RFQ ID" }, 400);
	const companyId = user.company_id;
	if (!companyId) return json({ error: "No company context" }, 403);
	const rfq = await db.prepare(`SELECT id, status, estimated_value, total_quote_value, currency_code FROM rfqs WHERE id = ? AND company_id = ?`).bind(rfqId, companyId).first();
	if (!rfq) return json({ error: "RFQ not found" }, 404);
	const { results: revisions } = await db.prepare(`SELECT qr.*, u.name as created_by_name, u.email as created_by_email,
            d.document_name as document_name, d.original_name as document_original_name
     FROM quote_revisions qr
     LEFT JOIN users u ON qr.created_by = u.id
     LEFT JOIN documents d ON qr.document_id = d.id
     WHERE qr.rfq_id = ? AND qr.company_id = ?
     ORDER BY qr.revision_number DESC`).bind(rfqId, companyId).all();
	return json({
		revisions: revisions || [],
		total_revisions: (revisions || []).length,
		current_quote_value: rfq.total_quote_value || rfq.estimated_value,
		currency: rfq.currency_code || "INR",
		rfq_status: rfq.status
	});
};
var POST = async ({ params, request, locals }) => {
	const db = env.DB;
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	const rfqId = params.id;
	if (!rfqId) return json({ error: "Missing RFQ ID" }, 400);
	const companyId = user.company_id;
	if (!companyId) return json({ error: "No company context" }, 403);
	const userAccessType = resolveAccessType(user);
	if (userAccessType !== "business_development" && userAccessType !== "admin") return json({ error: "Only Business Development can create quote revisions." }, 403);
	const rfq = await db.prepare(`SELECT id, status, estimated_value, total_quote_value, currency_code FROM rfqs WHERE id = ? AND company_id = ?`).bind(rfqId, companyId).first();
	if (!rfq) return json({ error: "RFQ not found" }, 404);
	if ((await useDynamicWorkflow(db, companyId) ? await resolveEffectiveStatus(db, companyId, rfq.status, rfqId) : rfq.status) !== "quote_sent") return json({ error: "Quote revisions can only be created while RFQ is in Quote Submitted stage." }, 400);
	let body;
	try {
		body = await request.json();
	} catch {
		return json({ error: "Invalid JSON body" }, 400);
	}
	const quoteValue = body.quote_value != null && body.quote_value !== "" ? parseFloat(body.quote_value) : null;
	const currency = (body.currency || rfq.currency_code || "INR").trim();
	const changesSummary = (body.changes_summary || "").trim();
	const reason = (body.reason || "").trim();
	const remarks = (body.remarks || "").trim();
	const documentId = (body.document_id || "").trim() || null;
	if (!quoteValue && quoteValue !== 0) return json({ error: "New quote value is required." }, 400);
	if (!reason) return json({ error: "Reason for revision is required." }, 400);
	const revisionNumber = ((await db.prepare(`SELECT MAX(revision_number) as max_rev FROM quote_revisions WHERE rfq_id = ? AND company_id = ?`).bind(rfqId, companyId).first())?.max_rev || 0) + 1;
	const previousValue = rfq.total_quote_value || rfq.estimated_value || null;
	const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	const revisionId = crypto.randomUUID();
	await db.prepare(`INSERT INTO quote_revisions (id, rfq_id, company_id, revision_number, quote_value, currency, previous_value, changes_summary, reason, remarks, document_id, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(revisionId, rfqId, companyId, revisionNumber, quoteValue, currency, previousValue, changesSummary || null, reason, remarks || null, documentId, user.id, ts).run();
	await db.prepare(`UPDATE rfqs SET total_quote_value = ?, estimated_value = ?, currency_code = ?, updated_at = ? WHERE id = ? AND company_id = ?`).bind(quoteValue, quoteValue, currency, ts, rfqId, companyId).run();
	const activityDesc = `Quote Revision R${revisionNumber}: ${currency} ${quoteValue.toLocaleString()} (was ${currency} ${previousValue ? previousValue.toLocaleString() : "—"})`;
	try {
		await db.prepare(`INSERT INTO activity (id, user_id, type, entity_type, entity_id, description, metadata, created_at)
       VALUES (?, ?, 'quote_revision', 'rfq', ?, ?, ?, ?)`).bind(crypto.randomUUID(), user.id, rfqId, activityDesc, JSON.stringify({
			revision_number: revisionNumber,
			quote_value: quoteValue,
			previous_value: previousValue,
			currency,
			reason,
			changes_summary: changesSummary
		}), ts).run();
	} catch (e) {
		console.error("[quote-revisions] activity insert failed", rfqId, e?.message);
	}
	try {
		await logAudit(db, {
			userId: user.id,
			userEmail: user.email,
			action: "rfq.updated",
			entityType: "rfq",
			entityId: rfqId,
			oldValue: { estimated_value: previousValue },
			newValue: {
				estimated_value: quoteValue,
				revision_number: revisionNumber
			},
			ipAddress: getClientIp(request)
		});
	} catch (e) {
		console.error("[quote-revisions] audit log failed", rfqId, e?.message);
	}
	const creator = await db.prepare("SELECT name, email FROM users WHERE id = ?").bind(user.id).first();
	return json({
		id: revisionId,
		rfq_id: rfqId,
		company_id: companyId,
		revision_number: revisionNumber,
		quote_value: quoteValue,
		currency,
		previous_value: previousValue,
		changes_summary: changesSummary || null,
		reason,
		remarks: remarks || null,
		document_id: documentId,
		created_by: user.id,
		created_by_name: creator?.name || creator?.email || "",
		created_at: ts
	}, 201);
};
function json(data, status = 200) {
	return new Response(JSON.stringify(data), {
		status,
		headers: { "Content-Type": "application/json" }
	});
}
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/rfqs/[id]/documents/quote-revisions@_@ts
var page = () => quote_revisions_exports;
//#endregion
export { page };
