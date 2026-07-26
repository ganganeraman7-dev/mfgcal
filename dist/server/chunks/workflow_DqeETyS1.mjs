globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { b as useDynamicWorkflow } from "./template-service_DxDPreWZ.mjs";
import { f as resolveAccessType } from "./rbac_DRrRTgag.mjs";
import { i as getRecipientsByDept, t as dispatch } from "./service_fDMFasG9.mjs";
import { n as getWorkflowState, t as canUserActOnStep } from "./engine_DzhIOQat.mjs";
import { t as canPerformAction } from "./permissions_nvEqRzE9.mjs";
import { n as logAudit, t as getClientIp } from "./audit_eI0ID59Q.mjs";
import { t as advanceWorkflow } from "./rfq-pipeline_DCSVuCiG.mjs";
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
* When dynamic workflow is enabled (feature flag ON), actions are resolved from
* the template. The legacy ACTION_MAP is used only when the flag is OFF.
*/
var LEGACY_ACTION_MAP = {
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
	const isDynamic = await useDynamicWorkflow(db, companyId);
	let newStatus;
	if (isDynamic) if (body.step_id) newStatus = body.step_id;
	else if (action === "mark_won" || body.new_status === "won") newStatus = "won";
	else if (action === "mark_lost" || body.new_status === "lost") newStatus = "lost";
	else if (body.new_status === "cancelled") newStatus = "cancelled";
	else if (action === "reject" || action === "send_back_pricing") newStatus = "__go_back_one__";
	else if (action === "send_back_pd") newStatus = "__go_back_two__";
	else newStatus = "__advance_next__";
	else newStatus = body.new_status || LEGACY_ACTION_MAP[action];
	if (!newStatus) return json({ error: `Unknown action: ${action}. Provide action or new_status.` }, 400);
	const rfq = await db.prepare("SELECT * FROM rfqs WHERE id = ? AND company_id = ?").bind(rfqId, companyId).first();
	if (!rfq) return json({ error: "RFQ not found" }, 404);
	const expectedStatus = body.expected_status || body.from_status;
	if (expectedStatus && expectedStatus !== rfq.status) return json({
		error: "Workflow state has changed since you loaded this page. Please refresh and try again.",
		current_status: rfq.status
	}, 409);
	const terminalStatuses = [
		"won",
		"lost",
		"cancelled",
		"completed"
	];
	const isTerminalTarget = terminalStatuses.includes(newStatus);
	if (terminalStatuses.includes(rfq.status) && !isTerminalTarget) return json({ error: "Cannot perform workflow actions on a completed or closed RFQ." }, 409);
	const userAccessType = resolveAccessType(user);
	if (isDynamic) {
		const canAct = await canUserActOnStep(db, rfqId, companyId, userAccessType, user.id);
		const isTerminalAction = [
			"won",
			"lost",
			"cancelled"
		].includes(newStatus);
		const workflowState = await getWorkflowState(db, rfqId, companyId);
		console.log("[workflow.ts PERMISSION DEBUG]", JSON.stringify({
			rfqId,
			userId: user.id,
			userEmail: user.email,
			userAccessType,
			userRawAccessType: user.access_type,
			action,
			newStatus,
			isDynamic,
			canAct,
			isTerminalAction,
			rfqStatus: rfq.status,
			workflowInstanceId: workflowState?.instance?.id || null,
			currentStepId: workflowState?.instance?.current_step_id || null,
			currentSequence: workflowState?.instance?.current_sequence || null,
			currentStepDepartment: workflowState?.currentStep?.department_name || null,
			currentStepScreenKey: workflowState?.currentStep?.screen_key || null,
			isTerminal: workflowState?.isTerminal || false,
			wouldDeny: !canAct && !isTerminalAction
		}));
		if (!canAct) if (isTerminalAction) {
			if (!(userAccessType === "business_development" || userAccessType === "admin" && (rfq.assigned_to === user.id || rfq.rfq_owner_id === user.id))) return json({ error: "Only Business Development or the assigned admin can set workflow outcomes." }, 403);
		} else {
			console.error("[workflow.ts PERMISSION DENIED]", JSON.stringify({
				rfqId,
				userId: user.id,
				userAccessType,
				currentStepDepartment: workflowState?.currentStep?.department_name || null,
				canAct,
				reason: "canUserActOnStep returned false"
			}));
			return json({ error: "You do not have permission to perform this action." }, 403);
		}
	} else {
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
	}
	if (isDynamic ? action === "advance_mgmt" : rfq.status === "costing" && newStatus === "management_review") {
		const cpDocCount = await db.prepare("SELECT COUNT(*) as cnt FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = 'customer_pricing'").bind(rfqId, companyId).first();
		if (!cpDocCount || cpDocCount.cnt < 1) return json({ error: "Please upload at least one Customer Pricing document before submitting." }, 400);
		const lockTs = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
		await db.prepare("UPDATE documents SET is_locked = 1, updated_at = ? WHERE rfq_id = ? AND company_id = ? AND source_type = 'customer_pricing' AND is_locked = 0").bind(lockTs, rfqId, companyId).run();
	}
	if (isDynamic ? action === "approve" : rfq.status === "management_review" && newStatus === "quote_ready") {
		const approvedAt = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
		const approvalRemarks = body.remarks?.trim() || null;
		await db.prepare("UPDATE rfqs SET management_approved_at = ?, management_approved_by = ?, management_rejection_reason = NULL, management_remarks = ? WHERE id = ? AND company_id = ?").bind(approvedAt, user.id, approvalRemarks, rfqId, companyId).run();
		await db.prepare("UPDATE documents SET is_locked = 1, updated_at = ? WHERE rfq_id = ? AND company_id = ? AND source_type = 'management_review' AND is_locked = 0").bind(approvedAt, rfqId, companyId).run();
	}
	if (isDynamic ? action === "resubmit_to_mgmt" && rfq.management_rejection_reason : (rfq.status === "reviewing" || rfq.status === "costing") && newStatus === "management_review" && rfq.management_rejection_reason) {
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
	if (isDynamic ? action === "reject" || action === "send_back_pd" || action === "send_back_pricing" : rfq.status === "management_review" && (newStatus === "costing" || newStatus === "reviewing")) {
		const reason = body.reason;
		if (!reason || reason.trim().length === 0) return json({ error: "A reason is required when sending back for revision." }, 400);
		(/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
		await db.prepare("UPDATE rfqs SET management_rejection_reason = ?, management_approved_at = NULL, management_approved_by = NULL WHERE id = ? AND company_id = ?").bind(reason.trim(), rfqId, companyId).run();
		try {
			const targetLabel = action === "send_back_pd" || newStatus === "reviewing" ? "Product Development" : "Customer Pricing";
			await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description, metadata) VALUES (?, ?, 'management_send_back', 'rfq', ?, ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, `Management sent back to ${targetLabel}: ${reason.trim()}`, JSON.stringify({
				target_status: newStatus,
				target_label: targetLabel,
				reason: reason.trim()
			})).run();
		} catch (e) {
			console.error("[workflow API] activity timeline insert failed", rfqId, e?.message);
		}
	}
	if (isDynamic ? action === "submit_quote" : rfq.status === "quote_ready" && newStatus === "quote_sent") {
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
	const transitionTarget = isDynamic ? newStatus : newStatus;
	const result = await advanceWorkflow(db, rfqId, rfq.status, transitionTarget, user.id, companyId);
	if (!result.success) return json({ error: result.error || "Transition failed." }, 400);
	const actualNewStatus = (await db.prepare("SELECT status FROM rfqs WHERE id = ? AND company_id = ?").bind(rfqId, companyId).first())?.status || newStatus;
	if (actualNewStatus === "won" || actualNewStatus === "lost") try {
		const outcomeDate = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
		const businessValue = rfq.total_quote_value || rfq.estimated_value || null;
		const lossReason = actualNewStatus === "lost" ? body.reason || null : null;
		await db.prepare(`INSERT INTO rfq_outcomes (id, company_id, rfq_id, outcome, outcome_date, business_value, loss_reason, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).bind(crypto.randomUUID(), companyId, rfqId, actualNewStatus, outcomeDate, businessValue, lossReason, user.id).run();
	} catch (e) {
		console.error("[workflow API] rfq_outcomes insert failed", rfqId, e?.message);
	}
	try {
		await logAudit(db, {
			userId: user.id,
			userEmail: user.email,
			action: "rfq.status_changed",
			entityType: "rfq",
			entityId: rfqId,
			oldValue: { status: rfq.status },
			newValue: { status: actualNewStatus },
			ipAddress: getClientIp(request)
		});
	} catch (e) {
		console.error("[workflow API] audit log failed", rfqId, e?.message);
	}
	return json({
		success: true,
		from: rfq.status,
		to: actualNewStatus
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
