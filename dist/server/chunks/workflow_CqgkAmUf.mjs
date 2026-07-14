globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { f as resolveAccessType } from "./rbac_ByeGJx0i.mjs";
import { i as getRecipientsByDept, t as dispatch } from "./service_CUw-wP8N.mjs";
import { n as logAudit, t as getClientIp } from "./audit_eI0ID59Q.mjs";
import { t as advanceWorkflow } from "./rfq-pipeline_-jIMotaB.mjs";
import { t as canPerformAction } from "./permissions_BQhpqPEq.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/rfqs/[id]/workflow.ts
var workflow_exports = /* @__PURE__ */ __exportAll({
	POST: () => POST,
	prerender: () => false
});
/**
* RFQ Workflow Transition API (JSON)
* 
* POST - Advance the RFQ to a new workflow stage
* 
* Body: { action: 'advance_mgmt' | 'advance_status', new_status?: string }
* 
* Used by client-side UI (e.g. Customer Pricing submit button) that needs
* JSON responses rather than HTML form redirects.
*/
var ACTION_MAP = {
	advance_mgmt: "management_review",
	advance_reviewing: "reviewing",
	advance_parallel: "parallel_review",
	advance_costing: "costing",
	approve: "quote_ready",
	reject: "costing",
	send_back_pd: "reviewing",
	send_back_pricing: "costing",
	resubmit_to_mgmt: "management_review",
	submit_quote: "quote_sent",
	mark_won: "won",
	mark_lost: "lost"
};
var POST = async ({ params, request, locals }) => {
	const db = env.DB;
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	const rfqId = params.id;
	if (!rfqId) return json({ error: "Missing RFQ ID" }, 400);
	const companyId = user.company_id;
	if (!companyId) return json({ error: "No company context" }, 403);
	let body;
	try {
		body = await request.json();
	} catch {
		return json({ error: "Invalid JSON body" }, 400);
	}
	const action = body.action;
	const newStatus = body.new_status || ACTION_MAP[action];
	if (!newStatus) return json({ error: `Unknown action: ${action}. Provide action or new_status.` }, 400);
	const rfq = await db.prepare("SELECT * FROM rfqs WHERE id = ? AND company_id = ?").bind(rfqId, companyId).first();
	if (!rfq) return json({ error: "RFQ not found" }, 404);
	const userAccessType = resolveAccessType(user);
	const isResubmitToMgmt = (rfq.status === "reviewing" || rfq.status === "costing") && newStatus === "management_review" && rfq.management_rejection_reason;
	if (!isResubmitToMgmt && !canPerformAction({
		currentStatus: rfq.status,
		userAccessType,
		userId: user.id,
		assignedUserId: rfq.assigned_to || rfq.rfq_owner_id || null
	}, newStatus)) return json({ error: "You do not have permission to perform this action." }, 403);
	if (isResubmitToMgmt) {
		if (userAccessType !== (rfq.status === "reviewing" ? "product_development" : "customer_pricing") && userAccessType !== "admin") return json({ error: "You do not have permission to perform this action." }, 403);
	}
	if (rfq.status === "costing" && newStatus === "management_review") {
		const cpDocCount = await db.prepare("SELECT COUNT(*) as cnt FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = 'customer_pricing'").bind(rfqId, companyId).first();
		if (!cpDocCount || cpDocCount.cnt < 1) return json({ error: "Please upload at least one Customer Pricing document before submitting." }, 400);
		const lockTs = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
		await db.prepare("UPDATE documents SET is_locked = 1, updated_at = ? WHERE rfq_id = ? AND company_id = ? AND source_type = 'customer_pricing' AND is_locked = 0").bind(lockTs, rfqId, companyId).run();
	}
	if (rfq.status === "management_review" && newStatus === "quote_ready") {
		const approvedAt = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
		await db.prepare("UPDATE rfqs SET management_approved_at = ?, management_approved_by = ?, management_rejection_reason = NULL WHERE id = ? AND company_id = ?").bind(approvedAt, user.id, rfqId, companyId).run();
		await db.prepare("UPDATE documents SET is_locked = 1, updated_at = ? WHERE rfq_id = ? AND company_id = ? AND source_type = 'management_review' AND is_locked = 0").bind(approvedAt, rfqId, companyId).run();
	}
	if ((rfq.status === "reviewing" || rfq.status === "costing") && newStatus === "management_review" && rfq.management_rejection_reason) {
		(/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
		await db.prepare("UPDATE rfqs SET management_rejection_reason = NULL WHERE id = ? AND company_id = ?").bind(rfqId, companyId).run();
		try {
			const deptLabel = rfq.status === "reviewing" ? "Product Development" : "Customer Pricing";
			await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description, metadata) VALUES (?, ?, 'resubmit_to_management', 'rfq', ?, ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, `${deptLabel} resubmitted to Management after correction`, JSON.stringify({
				from_status: rfq.status,
				resubmitted_by: user.id
			})).run();
		} catch (e) {
			console.error("[workflow API] resubmit activity insert failed", rfqId, e?.message);
		}
	}
	if (rfq.status === "management_review" && (newStatus === "costing" || newStatus === "reviewing")) {
		const reason = body.reason;
		if (!reason || reason.trim().length === 0) return json({ error: "A reason is required when sending back for revision." }, 400);
		(/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
		await db.prepare("UPDATE rfqs SET management_rejection_reason = ?, management_approved_at = NULL, management_approved_by = NULL WHERE id = ? AND company_id = ?").bind(reason.trim(), rfqId, companyId).run();
		try {
			const targetLabel = newStatus === "costing" ? "Customer Pricing" : "Product Development";
			await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description, metadata) VALUES (?, ?, 'management_send_back', 'rfq', ?, ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, `Management sent back to ${targetLabel}: ${reason.trim()}`, JSON.stringify({
				target_status: newStatus,
				target_label: targetLabel,
				reason: reason.trim()
			})).run();
		} catch (e) {
			console.error("[workflow API] activity timeline insert failed", rfqId, e?.message);
		}
	}
	if (rfq.status === "quote_ready" && newStatus === "quote_sent") {
		const submittedAt = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
		const totalDocs = await db.prepare("SELECT COUNT(*) as cnt FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type IN ('quote_ready', 'customer_pricing')").bind(rfqId, companyId).first();
		if (!totalDocs || totalDocs.cnt < 1) return json({ error: "At least one quotation document must be uploaded before submitting." }, 400);
		await db.prepare("UPDATE rfqs SET quote_submitted_at = ?, quote_submitted_by = ?, updated_at = ? WHERE id = ? AND company_id = ?").bind(submittedAt, user.id, submittedAt, rfqId, companyId).run();
		await db.prepare("UPDATE documents SET is_locked = 1, updated_at = ? WHERE rfq_id = ? AND company_id = ? AND source_type = 'quote_ready' AND is_locked = 0").bind(submittedAt, rfqId, companyId).run();
		await db.prepare("UPDATE documents SET is_locked = 1, updated_at = ? WHERE rfq_id = ? AND company_id = ? AND source_type = 'customer_pricing' AND is_locked = 0").bind(submittedAt, rfqId, companyId).run();
		try {
			await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description, metadata) VALUES (?, ?, 'quote_submitted', 'rfq', ?, ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, "Quotation submitted to customer.", JSON.stringify({
				submitted_at: submittedAt,
				submitted_by: user.id,
				estimated_value: rfq.estimated_value,
				currency_code: rfq.currency_code
			})).run();
		} catch (e) {
			console.error("[workflow API] quote submitted activity insert failed", rfqId, e?.message);
		}
		try {
			let customerName = "";
			if (rfq.customer_id) customerName = (await db.prepare("SELECT company_name FROM customers WHERE id = ?").bind(rfq.customer_id).first())?.company_name || "";
			const recipients = [...await getRecipientsByDept(db, companyId, "BD"), ...await getRecipientsByDept(db, companyId, "MGMT")];
			if (recipients.length > 0) await dispatch(db, env, {
				type: "quote_submitted",
				company_id: companyId,
				rfq_id: rfqId,
				recipients,
				vars: {
					rfq_number: rfq.rfq_number || rfq.internal_rfq_number || "",
					customer_name: customerName,
					rfq_link: `/workspace/rfqs/${rfqId}/`
				},
				triggered_by: user.id
			});
		} catch (e) {
			console.error("[workflow API] quote submitted notification failed", rfqId, e?.message);
		}
	}
	const result = await advanceWorkflow(db, rfqId, rfq.status, newStatus, user.id, companyId);
	if (!result.success) return json({ error: result.error || "Transition failed." }, 400);
	try {
		await logAudit(db, {
			userId: user.id,
			userEmail: user.email,
			action: "rfq.status_changed",
			entityType: "rfq",
			entityId: rfqId,
			oldValue: { status: rfq.status },
			newValue: { status: newStatus },
			ipAddress: getClientIp(request)
		});
	} catch (e) {
		console.error("[workflow API] audit log failed", rfqId, e?.message);
	}
	return json({
		success: true,
		from: rfq.status,
		to: newStatus
	});
};
function json(data, status = 200) {
	return new Response(JSON.stringify(data), {
		status,
		headers: { "Content-Type": "application/json" }
	});
}
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/rfqs/[id]/workflow@_@ts
var page = () => workflow_exports;
//#endregion
export { page };
