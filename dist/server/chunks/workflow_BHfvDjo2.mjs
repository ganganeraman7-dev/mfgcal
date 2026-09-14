globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { m as resolveAccessType } from "./rbac_CovylN5n.mjs";
import { n as getClientIp, r as logAudit } from "./audit_BpYC0cKo.mjs";
import { i as getRecipientsByDept, t as dispatch } from "./service_D22-uxPO.mjs";
import { r as getWorkflowState, t as canUserActOnStep } from "./engine_Dkz1RP_o.mjs";
import { t as advanceWorkflow } from "./rfq-pipeline_mB9qz-wk.mjs";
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
	let newStatus;
	if (body.step_id) newStatus = body.step_id;
	else if (action === "mark_won" || body.new_status === "won") newStatus = "won";
	else if (action === "mark_lost" || body.new_status === "lost") newStatus = "lost";
	else if (body.new_status === "cancelled") newStatus = "cancelled";
	else if (action === "reject" || action === "send_back_pricing") newStatus = "__go_back_one__";
	else if (action === "send_back_pd") newStatus = "__go_back_two__";
	else newStatus = "__advance_next__";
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
	if (action === "advance_mgmt") {
		const cpDocCount = await db.prepare("SELECT COUNT(*) as cnt FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = 'customer_pricing'").bind(rfqId, companyId).first();
		if (!cpDocCount || cpDocCount.cnt < 1) return json({ error: "Please upload at least one Customer Pricing document before submitting." }, 400);
		const lockTs = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
		await db.prepare("UPDATE documents SET is_locked = 1, updated_at = ? WHERE rfq_id = ? AND company_id = ? AND source_type = 'customer_pricing' AND is_locked = 0").bind(lockTs, rfqId, companyId).run();
	}
	if (action === "approve") {
		const approvedAt = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
		const approvalRemarks = body.remarks?.trim() || null;
		await db.prepare("UPDATE rfqs SET management_approved_at = ?, management_approved_by = ?, management_rejection_reason = NULL, management_remarks = ? WHERE id = ? AND company_id = ?").bind(approvedAt, user.id, approvalRemarks, rfqId, companyId).run();
		await db.prepare("UPDATE documents SET is_locked = 1, updated_at = ? WHERE rfq_id = ? AND company_id = ? AND source_type = 'management_review' AND is_locked = 0").bind(approvedAt, rfqId, companyId).run();
	}
	if (action === "resubmit_to_mgmt" && rfq.management_rejection_reason) {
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
	if (action === "reject" || action === "send_back_pd" || action === "send_back_pricing") {
		const reason = body.reason;
		if (!reason || reason.trim().length === 0) return json({ error: "A reason is required when sending back for revision." }, 400);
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
	if (action === "submit_quote") {
		const submittedAt = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
		const totalDocs = await db.prepare("SELECT COUNT(*) as cnt FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type IN ('quote_ready', 'customer_pricing')").bind(rfqId, companyId).first();
		if (!totalDocs || totalDocs.cnt < 1) return json({ error: "At least one quotation document must be uploaded before submitting." }, 400);
		await db.prepare("UPDATE rfqs SET quote_submitted_at = ?, customer_submission_date = ?, quote_submitted_by = ?, updated_at = ? WHERE id = ? AND company_id = ?").bind(submittedAt, submittedAt, user.id, submittedAt, rfqId, companyId).run();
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
	const transitionTarget = newStatus;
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
	if (actualNewStatus === "won") try {
		const wonRfq = await db.prepare(`SELECT r.project_id AS project_id, r.rfq_number AS rfq_number,
                p.project_number AS project_number, p.project_name AS project_name,
                p.project_driver_user_id AS lead_user_id
           FROM rfqs r
           LEFT JOIN projects p ON p.id = r.project_id AND p.company_id = r.company_id
          WHERE r.id = ? AND r.company_id = ?`).bind(rfqId, companyId).first();
		if (wonRfq && wonRfq.lead_user_id && wonRfq.project_id) {
			if (!await db.prepare(`SELECT 1 AS present FROM notifications
            WHERE company_id = ? AND user_id = ? AND project_id = ? AND rfq_id = ?
              AND type = 'rfq_won_execution_pending'
            LIMIT 1`).bind(companyId, wonRfq.lead_user_id, wonRfq.project_id, rfqId).first()) {
				const projLabel = wonRfq.project_number || wonRfq.project_name || wonRfq.project_id;
				const rfqLabel = wonRfq.rfq_number || rfqId;
				await db.prepare(`INSERT INTO notifications (id, company_id, user_id, rfq_id, project_id, type, title, message, link, is_read, created_at)
             VALUES (?, ?, ?, ?, ?, 'rfq_won_execution_pending', ?, ?, ?, 0, datetime('now'))`).bind(crypto.randomUUID(), companyId, wonRfq.lead_user_id, rfqId, wonRfq.project_id, "RFQ Won — Project Execution Pending", `RFQ ${rfqLabel} has been Won. Project ${projLabel} is ready for execution. You are the Project Lead — start execution when ready.`, `/workspace/projects/${wonRfq.project_id}/?action=start_execution`).run();
			}
		}
	} catch (e) {
		console.error("[workflow API] WON execution-pending notification failed (non-fatal)", rfqId, e?.message);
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
