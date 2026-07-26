globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { b as useDynamicWorkflow } from "./template-service_DxDPreWZ.mjs";
import { c as getWorkflowRole, f as resolveAccessType } from "./rbac_DRrRTgag.mjs";
import { a as notifyClarificationRequested, c as notifyManagementApproved, d as notifyRejected, f as notifyRevisionCreated, h as notifyRfqOutcome, i as getRecipientsByDept, l as notifyManagementRejected, m as notifyRfqCreated, o as notifyClarificationResolved, p as notifyRfqCompleted, r as getRecipientById, s as notifyManagementApprovalRequired, t as dispatch, u as notifyQuoteSubmitted } from "./service_fDMFasG9.mjs";
import { a as isWorkflowOwnerDynamic, n as canPerformActionDynamic, t as canPerformAction } from "./permissions_nvEqRzE9.mjs";
import { env } from "cloudflare:workers";
//#region src/lib/workflow/types.ts
var STAGE_OWNER = {
	rfq_received: "BD",
	rfq_preparation: "PD",
	department_reviews: "PD",
	development_consolidation: "PD",
	pricing_review: "PRICING",
	management_review: "MGMT",
	quote_ready: "PRICING",
	quote_submitted: "PRICING",
	won: "BD",
	lost: "BD",
	hold: "MGMT",
	cancelled: "MGMT"
};
var VALID_TRANSITIONS = {
	rfq_received: ["rfq_preparation"],
	rfq_preparation: ["department_reviews"],
	department_reviews: ["development_consolidation"],
	development_consolidation: ["pricing_review"],
	pricing_review: ["management_review"],
	management_review: ["quote_ready", "pricing_review"],
	quote_ready: ["quote_submitted"],
	quote_submitted: [
		"won",
		"lost",
		"hold",
		"cancelled"
	],
	won: [],
	lost: [],
	hold: ["quote_submitted"],
	cancelled: []
};
var VALID_TASK_TRANSITIONS = {
	assigned: ["in_progress"],
	in_progress: [
		"completed",
		"clarification_requested",
		"rejected"
	],
	completed: [],
	clarification_requested: ["in_progress"],
	rejected: [],
	overdue: ["in_progress", "completed"],
	revision_pending: ["assigned"]
};
//#endregion
//#region src/lib/workflow/validation.ts
/** Validate RFQ status transition is legal */
function validateTransition(req) {
	const errors = [];
	const allowed = VALID_TRANSITIONS[req.from_status];
	if (!allowed || !allowed.includes(req.to_status)) {
		errors.push(`Transition from "${req.from_status}" to "${req.to_status}" is not permitted.`);
		return {
			allowed: false,
			errors
		};
	}
	const owner = STAGE_OWNER[req.from_status];
	const userCode = req.user_department.toUpperCase();
	if (userCode !== owner && userCode !== "ADMIN") errors.push(`Only ${owner} department can advance from "${req.from_status}". Your department: ${req.user_department}.`);
	return {
		allowed: errors.length === 0,
		errors
	};
}
/** Check if entry conditions for target status are met */
function validateEntryConditions(to_status, ctx) {
	const errors = [];
	switch (to_status) {
		case "rfq_preparation":
			if (!ctx.has_customer) errors.push("Customer is required.");
			if (!ctx.has_rfq_number) errors.push("Internal RFQ number is required.");
			if (!ctx.has_received_date) errors.push("RFQ received date is required.");
			if (!ctx.has_due_date) errors.push("Quote due date is required.");
			if (!ctx.has_development_assignee) errors.push("Development engineer must be assigned.");
			break;
		case "department_reviews":
			if (!ctx.development_remarks_complete) errors.push("Development remarks must be completed.");
			if (!ctx.mandatory_fields_complete) errors.push("All mandatory fields must be filled.");
			if (!ctx.attachments_verified) errors.push("Attachments must be verified.");
			if (!ctx.has_department_targets) errors.push("Department target dates must be set.");
			break;
		case "development_consolidation":
			if (!ctx.all_dept_tasks_complete) {
				errors.push("All mandatory department tasks must be completed.");
				for (const dept of ctx.pending_dept_tasks) errors.push(`  - ${dept}: task not completed`);
			}
			break;
		case "pricing_review":
			if (!ctx.consolidation_complete) errors.push("Development consolidation must be complete.");
			break;
		case "management_review":
			if (!ctx.pricing_complete) errors.push("All pricing sections must be completed.");
			break;
		case "quote_ready":
			if (ctx.management_decision !== "approved") errors.push("Management approval is required.");
			break;
		case "quote_submitted":
			if (!ctx.quotation_uploaded) errors.push("Quotation document must be uploaded.");
			break;
	}
	return {
		allowed: errors.length === 0,
		errors
	};
}
function validateTaskTransition(req) {
	const errors = [];
	const allowed = VALID_TASK_TRANSITIONS[req.from_status];
	if (!allowed || !allowed.includes(req.to_status)) {
		errors.push(`Task cannot move from "${req.from_status}" to "${req.to_status}".`);
		return {
			allowed: false,
			errors
		};
	}
	if (req.to_status === "completed") {
		if (!req.remarks || req.remarks.trim().length === 0) errors.push("Remarks are mandatory when completing a task.");
	}
	if (req.to_status === "rejected") {
		if (!req.rejection_category) errors.push("Rejection category is required.");
		if (!req.rejection_reason || req.rejection_reason.trim().length === 0) errors.push("Rejection reason is required.");
		if (!req.remarks || req.remarks.trim().length === 0) errors.push("Remarks are mandatory for rejection.");
	}
	if (req.to_status === "clarification_requested") {
		if (!req.clarification_reason || req.clarification_reason.trim().length === 0) errors.push("Clarification description is required.");
	}
	return {
		allowed: errors.length === 0,
		errors
	};
}
function validateRevision(req) {
	const errors = [];
	const userCode = req.user_department.toUpperCase();
	if (userCode !== "BD" && userCode !== "ADMIN") errors.push("Only Business Development can create revisions.");
	if (!req.customer_revision || req.customer_revision.trim().length === 0) errors.push("Customer revision reference is required.");
	if (!req.revision_reason || req.revision_reason.trim().length === 0) errors.push("Revision reason is required.");
	if (!req.affected_department_ids || req.affected_department_ids.length === 0) errors.push("At least one affected department must be selected.");
	if (!req.has_documents) errors.push("Revision documents must be attached.");
	return {
		allowed: errors.length === 0,
		errors
	};
}
//#endregion
//#region src/lib/workflow/service.ts
function id() {
	return crypto.randomUUID();
}
function now() {
	return (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
}
async function transitionRfqStatus(db, env, rfqId, toStatus, userId, userDept, companyId, reason) {
	const rfq = await db.prepare(`SELECT current_status, internal_rfq_number, rfq_owner_id, customer_id FROM rfqs WHERE id = ? AND company_id = ?`).bind(rfqId, companyId).first();
	if (!rfq) return {
		success: false,
		errors: ["RFQ not found."]
	};
	const transResult = validateTransition({
		rfq_id: rfqId,
		from_status: rfq.current_status,
		to_status: toStatus,
		user_department: userDept,
		user_id: userId
	});
	if (!transResult.allowed) return {
		success: false,
		errors: transResult.errors
	};
	const entryResult = validateEntryConditions(toStatus, await buildRfqContext(db, rfqId, companyId, toStatus));
	if (!entryResult.allowed) return {
		success: false,
		errors: entryResult.errors
	};
	const ts = now();
	const stmts = [
		db.prepare(`UPDATE rfqs SET current_status = ?, updated_at = ? WHERE id = ? AND company_id = ?`).bind(toStatus, ts, rfqId, companyId),
		db.prepare(`INSERT INTO rfq_status_history (id, company_id, rfq_id, old_status, new_status, changed_by, change_reason, changed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).bind(id(), companyId, rfqId, rfq.current_status, toStatus, userId, reason || null, ts),
		db.prepare(`INSERT INTO rfq_activity_logs (id, company_id, rfq_id, action_type, old_value, new_value, performed_by, performed_at) VALUES (?, ?, ?, 'rfq.status_changed', ?, ?, ?, ?)`).bind(id(), companyId, rfqId, JSON.stringify({ status: rfq.current_status }), JSON.stringify({ status: toStatus }), userId, ts)
	];
	if (toStatus === "department_reviews") {
		const taskStmts = await createDepartmentTasks(db, rfqId, companyId, userId);
		stmts.push(...taskStmts);
	}
	await db.batch(stmts);
	const customer = await db.prepare(`SELECT customer_name FROM customers WHERE id = ?`).bind(rfq.customer_id).first();
	const baseVars = {
		rfq_number: rfq.internal_rfq_number,
		customer_name: customer?.customer_name || "",
		rfq_link: `https://mfgcal.com/workspace/rfqs/${rfqId}/`
	};
	try {
		await dispatchForTransition(db, env, companyId, rfqId, rfq.current_status, toStatus, userId, baseVars, reason);
	} catch (_) {}
	return {
		success: true,
		errors: []
	};
}
async function dispatchForTransition(db, env, companyId, rfqId, fromStatus, toStatus, triggeredBy, baseVars, reason) {
	switch (toStatus) {
		case "rfq_preparation":
			await notifyRfqCreated(db, env, companyId, rfqId, baseVars, triggeredBy);
			break;
		case "department_reviews":
			await dispatch(db, env, {
				type: "rfq_assigned",
				company_id: companyId,
				rfq_id: rfqId,
				recipients: await getRecipientsByDept(db, companyId, "BD"),
				vars: {
					...baseVars,
					department: "All Departments"
				},
				triggered_by: triggeredBy
			});
			break;
		case "development_consolidation":
			await notifyRfqCompleted(db, env, companyId, rfqId, baseVars, triggeredBy);
			break;
		case "pricing_review":
			if (fromStatus === "management_review") await notifyManagementRejected(db, env, companyId, rfqId, {
				...baseVars,
				rejection_reason: reason || "",
				remarks: reason || ""
			}, triggeredBy);
			else await dispatch(db, env, {
				type: "rfq_assigned",
				company_id: companyId,
				rfq_id: rfqId,
				recipients: await getRecipientsByDept(db, companyId, "PRICING"),
				vars: {
					...baseVars,
					department: "Customer Pricing"
				},
				triggered_by: triggeredBy
			});
			break;
		case "management_review":
			await notifyManagementApprovalRequired(db, env, companyId, rfqId, baseVars, triggeredBy);
			break;
		case "quote_ready":
			await notifyManagementApproved(db, env, companyId, rfqId, baseVars, triggeredBy);
			break;
		case "quote_submitted":
			await notifyQuoteSubmitted(db, env, companyId, rfqId, baseVars, triggeredBy);
			break;
		case "won":
		case "lost":
		case "hold":
		case "cancelled":
			await notifyRfqOutcome(db, env, companyId, rfqId, toStatus, {
				...baseVars,
				rejection_reason: reason || ""
			}, triggeredBy);
			break;
	}
}
async function buildRfqContext(db, rfqId, companyId, toStatus) {
	const rfq = await db.prepare(`SELECT customer_id, internal_rfq_number, rfq_received_date, quote_due_date, assigned_development_user_id FROM rfqs WHERE id = ? AND company_id = ?`).bind(rfqId, companyId).first();
	const targets = await db.prepare(`SELECT COUNT(*) as cnt FROM rfq_department_targets WHERE rfq_id = ? AND company_id = ?`).bind(rfqId, companyId).first();
	const tasks = await db.prepare(`SELECT dt.status, d.department_name FROM rfq_department_tasks dt JOIN departments d ON dt.department_id = d.id WHERE dt.rfq_id = ? AND dt.company_id = ?`).bind(rfqId, companyId).all();
	const pendingTasks = (tasks.results || []).filter((t) => t.status !== "completed");
	const allComplete = (tasks.results || []).length > 0 && pendingTasks.length === 0;
	const pricing = await db.prepare(`SELECT id FROM rfq_pricing WHERE rfq_id = ?`).bind(rfqId).first();
	const quotation = await db.prepare(`SELECT id FROM rfq_attachments WHERE rfq_id = ? AND attachment_category = 'quotation'`).bind(rfqId).first();
	const mgmtDecision = await db.prepare(`SELECT new_status, change_reason FROM rfq_status_history WHERE rfq_id = ? AND old_status = 'management_review' ORDER BY changed_at DESC LIMIT 1`).bind(rfqId).first();
	return {
		has_customer: !!rfq?.customer_id,
		has_rfq_number: !!rfq?.internal_rfq_number,
		has_received_date: !!rfq?.rfq_received_date,
		has_due_date: !!rfq?.quote_due_date,
		has_development_assignee: !!rfq?.assigned_development_user_id,
		has_department_targets: (targets?.cnt || 0) > 0,
		development_remarks_complete: true,
		mandatory_fields_complete: !!rfq?.customer_id && !!rfq?.quote_due_date,
		attachments_verified: true,
		all_dept_tasks_complete: allComplete,
		pending_dept_tasks: pendingTasks.map((t) => t.department_name),
		consolidation_complete: allComplete,
		pricing_complete: !!pricing,
		management_decision: mgmtDecision?.new_status === "quote_ready" ? "approved" : mgmtDecision?.new_status === "pricing_review" ? "rejected" : null,
		quotation_uploaded: !!quotation
	};
}
async function createDepartmentTasks(db, rfqId, companyId, assignedBy) {
	const targets = await db.prepare(`SELECT department_id, target_date FROM rfq_department_targets WHERE rfq_id = ? AND company_id = ?`).bind(rfqId, companyId).all();
	const stmts = [];
	const ts = now();
	const rfqProject = await db.prepare(`SELECT project_id FROM rfqs WHERE id = ? AND company_id = ?`).bind(rfqId, companyId).first();
	let ptmMap = {};
	if (rfqProject?.project_id) {
		const ptm = await db.prepare(`SELECT department_id, primary_owner_id FROM project_team_mappings WHERE project_id = ? AND company_id = ?`).bind(rfqProject.project_id, companyId).all();
		for (const m of ptm.results || []) ptmMap[m.department_id] = m.primary_owner_id;
	}
	for (const target of targets.results || []) {
		let assigneeId = ptmMap[target.department_id] || null;
		if (!assigneeId) try {
			assigneeId = (await db.prepare(`SELECT u.id FROM users u
           LEFT JOIN departments d ON d.id = ? AND d.manager_id = u.id
           WHERE u.department_id = ? AND u.company_id = ? AND (u.is_active = 1 OR u.status = 'active')
           ORDER BY CASE WHEN d.manager_id = u.id THEN 0 ELSE 1 END
           LIMIT 1`).bind(target.department_id, target.department_id, companyId).first())?.id || null;
		} catch {}
		if (!assigneeId) try {
			const dept = await db.prepare(`SELECT department_name, department_code FROM departments WHERE id = ?`).bind(target.department_id).first();
			if (dept) {
				const deptAccessType = dept.department_code.toLowerCase();
				assigneeId = (await db.prepare(`SELECT id FROM users WHERE access_type = ? AND company_id = ? AND (is_active = 1 OR status = 'active') LIMIT 1`).bind(deptAccessType, companyId).first())?.id || null;
				if (!assigneeId) {
					const nameAccessType = dept.department_name.toLowerCase().replace(/\s+/g, "_");
					if (nameAccessType !== deptAccessType) assigneeId = (await db.prepare(`SELECT id FROM users WHERE access_type = ? AND company_id = ? AND (is_active = 1 OR status = 'active') LIMIT 1`).bind(nameAccessType, companyId).first())?.id || null;
				}
			}
		} catch {}
		if (assigneeId) {
			const taskId = id();
			stmts.push(db.prepare(`INSERT INTO rfq_department_tasks (id, company_id, rfq_id, department_id, assigned_to, assigned_by, assigned_date, target_date, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'assigned', ?, ?)`).bind(taskId, companyId, rfqId, target.department_id, assigneeId, assignedBy, ts, target.target_date, ts, ts));
			const email = await db.prepare(`SELECT email FROM users WHERE id = ?`).bind(assigneeId).first();
			if (email) {
				const dept = await db.prepare(`SELECT department_name FROM departments WHERE id = ?`).bind(target.department_id).first();
				const rfq = await db.prepare(`SELECT internal_rfq_number FROM rfqs WHERE id = ?`).bind(rfqId).first();
				const subject = `RFQ Assigned: ${rfq?.internal_rfq_number || ""} — ${dept?.department_name || ""}`;
				const bodyHtml = `<p>You have been assigned a review task for <strong>${rfq?.internal_rfq_number || ""}</strong> in <strong>${dept?.department_name || ""}</strong>. Target date: ${target.target_date}.</p><p><a href="https://mfgcal.com/workspace/rfqs/${rfqId}">View Task →</a></p>`;
				stmts.push(db.prepare(`INSERT INTO email_queue (id, company_id, rfq_id, recipient_email, email_type, subject, status, created_at, retry_count, body_html) VALUES (?, ?, ?, ?, 'rfq_assigned', ?, 'pending', ?, 0, ?)`).bind(id(), companyId, rfqId, email.email, subject, ts, bodyHtml));
				stmts.push(db.prepare(`INSERT INTO notifications (id, company_id, user_id, rfq_id, notification_type, title, message, is_read, created_at) VALUES (?, ?, ?, ?, 'rfq_assigned', ?, ?, 0, ?)`).bind(id(), companyId, assigneeId, rfqId, subject, `Review task assigned: ${dept?.department_name || ""}`, ts));
			}
		}
	}
	return stmts;
}
async function transitionTaskStatus(db, env, taskId, toStatus, userId, companyId, opts = {}) {
	const task = await db.prepare(`SELECT dt.id, dt.rfq_id, dt.status, dt.assigned_by, dt.assigned_to, dt.department_id,
            d.department_name, d.department_code,
            r.internal_rfq_number, c.customer_name
     FROM rfq_department_tasks dt
     JOIN departments d ON dt.department_id = d.id
     JOIN rfqs r ON dt.rfq_id = r.id
     LEFT JOIN customers c ON r.customer_id = c.id
     WHERE dt.id = ? AND dt.company_id = ?`).bind(taskId, companyId).first();
	if (!task) return {
		success: false,
		errors: ["Task not found."]
	};
	const result = validateTaskTransition({
		task_id: taskId,
		from_status: task.status,
		to_status: toStatus,
		user_id: userId,
		remarks: opts.remarks,
		rejection_category: opts.rejection_category,
		rejection_reason: opts.rejection_reason,
		clarification_reason: opts.clarification_reason
	});
	if (!result.allowed) return {
		success: false,
		errors: result.errors
	};
	if (toStatus === "completed") {
		const docCount = await db.prepare(`SELECT COUNT(*) as cnt FROM documents WHERE rfq_id = ? AND company_id = ? AND department_id = ?`).bind(task.rfq_id, companyId, task.department_id).first();
		if (!docCount || docCount.cnt < 1) return {
			success: false,
			errors: [`Please upload at least one document for ${task.department_name} before completing the review.`]
		};
	}
	const ts = now();
	const stmts = [db.prepare(`UPDATE rfq_department_tasks SET status = ?, remarks = ?, rejection_reason = ?, clarification_reason = ?, updated_at = ? WHERE id = ? AND company_id = ?`).bind(toStatus, opts.remarks || null, opts.rejection_reason || null, opts.clarification_reason || null, ts, taskId, companyId), db.prepare(`INSERT INTO rfq_activity_logs (id, company_id, rfq_id, action_type, old_value, new_value, performed_by, performed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).bind(id(), companyId, task.rfq_id, `task.${toStatus}`, JSON.stringify({ status: task.status }), JSON.stringify({
		status: toStatus,
		remarks: opts.remarks
	}), userId, ts)];
	if (toStatus === "completed") stmts.push(db.prepare(`UPDATE rfq_department_tasks SET actual_completion_date = ? WHERE id = ?`).bind(ts, taskId));
	await db.batch(stmts);
	const baseVars = {
		rfq_number: task.internal_rfq_number,
		customer_name: task.customer_name || "",
		department: task.department_name,
		rfq_link: `https://mfgcal.com/workspace/rfqs/${task.rfq_id}/`
	};
	try {
		if (toStatus === "rejected") await notifyRejected(db, env, companyId, task.rfq_id, task.assigned_by, {
			...baseVars,
			rejection_reason: opts.rejection_reason || "",
			remarks: opts.remarks || ""
		}, userId);
		else if (toStatus === "clarification_requested") await notifyClarificationRequested(db, env, companyId, task.rfq_id, task.assigned_by, {
			...baseVars,
			clarification_reason: opts.clarification_reason || "",
			assigned_user: ""
		}, userId);
		else if (toStatus === "in_progress" && task.status === "clarification_requested") await notifyClarificationResolved(db, env, companyId, task.rfq_id, task.assigned_to, {
			...baseVars,
			remarks: opts.remarks || "Clarification provided"
		}, userId);
		else if (toStatus === "completed") await dispatch(db, env, {
			type: "rfq_completed",
			company_id: companyId,
			rfq_id: task.rfq_id,
			recipients: await getRecipientById(db, task.assigned_by) ? [await getRecipientById(db, task.assigned_by)] : [],
			vars: {
				...baseVars,
				completion_date: ts
			},
			triggered_by: userId
		});
	} catch (_) {}
	return {
		success: true,
		errors: []
	};
}
async function managementAction(db, env, rfqId, action, userId, companyId, reason) {
	if (action === "approve") return transitionRfqStatus(db, env, rfqId, "quote_ready", userId, "MGMT", companyId, "Management approved");
	if (action === "reject" || action === "rework") {
		if (!reason) return {
			success: false,
			errors: ["Rejection/rework reason is mandatory."]
		};
		return transitionRfqStatus(db, env, rfqId, "pricing_review", userId, "MGMT", companyId, reason);
	}
	return {
		success: false,
		errors: ["Invalid management action."]
	};
}
async function createRevision(db, env, rfqId, userId, userDept, companyId, data) {
	const result = validateRevision({
		rfq_id: rfqId,
		user_department: userDept,
		...data
	});
	if (!result.allowed) return {
		success: false,
		errors: result.errors
	};
	const rfq = await db.prepare(`SELECT revision_count, internal_rfq_number, customer_id FROM rfqs WHERE id = ? AND company_id = ?`).bind(rfqId, companyId).first();
	if (!rfq) return {
		success: false,
		errors: ["RFQ not found."]
	};
	const nextRev = rfq.revision_count + 1;
	const ts = now();
	const revId = id();
	const stmts = [
		db.prepare(`INSERT INTO rfq_revisions (id, company_id, rfq_id, revision_number, revision_reason, created_by, revision_date, affected_departments, revision_status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`).bind(revId, companyId, rfqId, nextRev, data.revision_reason, userId, ts, JSON.stringify(data.affected_department_ids), ts),
		db.prepare(`UPDATE rfqs SET revision_count = ?, customer_revision = ?, updated_at = ? WHERE id = ? AND company_id = ?`).bind(nextRev, data.customer_revision, ts, rfqId, companyId),
		db.prepare(`INSERT INTO rfq_activity_logs (id, company_id, rfq_id, action_type, new_value, performed_by, performed_at) VALUES (?, ?, ?, 'rfq.revision_created', ?, ?, ?)`).bind(id(), companyId, rfqId, JSON.stringify({
			revision: nextRev,
			reason: data.revision_reason
		}), userId, ts)
	];
	for (const deptId of data.affected_department_ids) stmts.push(db.prepare(`UPDATE rfq_department_tasks SET status = 'revision_pending', revision_required = 1, updated_at = ? WHERE rfq_id = ? AND company_id = ? AND department_id = ? AND status = 'completed'`).bind(ts, rfqId, companyId, deptId));
	await db.batch(stmts);
	try {
		const deptCodes = await db.prepare(`SELECT department_code FROM departments WHERE id IN (${data.affected_department_ids.map(() => "?").join(",")}) AND company_id = ?`).bind(...data.affected_department_ids, companyId).all();
		const customer = await db.prepare(`SELECT customer_name FROM customers WHERE id = ?`).bind(rfq.customer_id).first();
		await notifyRevisionCreated(db, env, companyId, rfqId, (deptCodes.results || []).map((d) => d.department_code), {
			rfq_number: rfq.internal_rfq_number,
			customer_name: customer?.customer_name || "",
			revision_number: String(nextRev),
			remarks: data.revision_reason,
			rfq_link: `https://mfgcal.com/workspace/rfqs/${rfqId}/`
		}, userId);
	} catch (_) {}
	return {
		success: true,
		errors: [],
		revision_number: nextRev
	};
}
async function recordOutcome(db, env, rfqId, outcome, userId, companyId, opts = {}) {
	const result = await transitionRfqStatus(db, env, rfqId, outcome, userId, "BD", companyId, opts.loss_reason);
	if (!result.success) return result;
	const ts = now();
	await db.batch([db.prepare(`INSERT INTO rfq_outcomes (id, company_id, rfq_id, outcome, outcome_date, loss_reason, business_value, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).bind(id(), companyId, rfqId, outcome, ts, opts.loss_reason || null, opts.business_value || null, userId), db.prepare(`INSERT INTO rfq_activity_logs (id, company_id, rfq_id, action_type, new_value, performed_by, performed_at) VALUES (?, ?, ?, 'outcome.recorded', ?, ?, ?)`).bind(id(), companyId, rfqId, JSON.stringify({
		outcome,
		value: opts.business_value
	}), userId, ts)]);
	return {
		success: true,
		errors: []
	};
}
//#endregion
//#region src/pages/workspace/api/workflow.ts
var workflow_exports = /* @__PURE__ */ __exportAll({
	POST: () => POST,
	prerender: () => false
});
var json = (d, s = 200) => new Response(JSON.stringify(d), {
	status: s,
	headers: { "Content-Type": "application/json" }
});
var POST = async ({ locals, request }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	const db = env.DB;
	let body;
	try {
		body = await request.json();
	} catch {
		return json({ error: "Invalid JSON body" }, 400);
	}
	const { action } = body;
	const companyId = user.company_id;
	try {
		const dept = getWorkflowRole(user).toUpperCase();
		const userAccessType = resolveAccessType(user);
		const isDynamic = await useDynamicWorkflow(db, companyId);
		if (action === "transition") {
			if (!body.rfq_id || !body.to_status) return json({ error: "Missing rfq_id or to_status" }, 400);
			const rfq = await db.prepare("SELECT status, assigned_to, rfq_owner_id FROM rfqs WHERE id = ? AND company_id = ?").bind(body.rfq_id, companyId).first();
			if (!rfq) return json({ error: "RFQ not found" }, 404);
			if (body.from_status && body.from_status !== rfq.status) return json({ error: "Workflow state has changed. Please refresh and try again." }, 409);
			if (isDynamic) {
				if (!await canPerformActionDynamic(db, {
					rfqId: body.rfq_id,
					companyId,
					userAccessType,
					userId: user.id
				}, body.to_status)) return json({ error: "You do not have permission to perform this transition." }, 403);
			} else if (!canPerformAction({
				currentStatus: rfq.status,
				userAccessType,
				userId: user.id,
				assignedUserId: rfq.assigned_to || rfq.rfq_owner_id || null
			}, body.to_status)) return json({ error: "You do not have permission to perform this transition." }, 403);
			const result = await transitionRfqStatus(db, env, body.rfq_id, body.to_status, user.id, dept, companyId, body.reason);
			return json(result, result.success ? 200 : 400);
		}
		if (action === "task_transition") {
			if (!body.task_id || !body.to_status) return json({ error: "Missing task_id or to_status" }, 400);
			const task = await db.prepare("SELECT assigned_to, department_id, rfq_id FROM rfq_department_tasks WHERE id = ? AND company_id = ?").bind(body.task_id, companyId).first();
			if (!task) return json({ error: "Task not found" }, 404);
			if (!(task.assigned_to === user.id) && !(userAccessType === "admin")) return json({ error: "You do not have permission to modify this task." }, 403);
			const result = await transitionTaskStatus(db, env, body.task_id, body.to_status, user.id, companyId, body);
			return json(result, result.success ? 200 : 400);
		}
		if (action === "management_action") {
			if (!body.rfq_id || !body.mgmt_action) return json({ error: "Missing rfq_id or mgmt_action" }, 400);
			const rfq = await db.prepare("SELECT status FROM rfqs WHERE id = ? AND company_id = ?").bind(body.rfq_id, companyId).first();
			if (!rfq) return json({ error: "RFQ not found" }, 404);
			if (isDynamic) {
				if (!await isWorkflowOwnerDynamic(db, {
					rfqId: body.rfq_id,
					companyId,
					userAccessType,
					userId: user.id
				})) return json({ error: "You do not have permission to perform this management action." }, 403);
			} else {
				if (userAccessType !== "management" && userAccessType !== "admin") return json({ error: "Only Management can perform this action." }, 403);
				if (rfq.status !== "management_review") return json({ error: "RFQ is not in management review state." }, 409);
			}
			const result = await managementAction(db, env, body.rfq_id, body.mgmt_action, user.id, companyId, body.reason);
			return json(result, result.success ? 200 : 400);
		}
		if (action === "revision") {
			if (!body.rfq_id) return json({ error: "Missing rfq_id" }, 400);
			if (userAccessType !== "business_development" && userAccessType !== "admin") return json({ error: "Only Business Development can create revisions." }, 403);
			if (!await db.prepare("SELECT id FROM rfqs WHERE id = ? AND company_id = ?").bind(body.rfq_id, companyId).first()) return json({ error: "RFQ not found" }, 404);
			const result = await createRevision(db, env, body.rfq_id, user.id, dept, companyId, body);
			return json(result, result.success ? 200 : 400);
		}
		if (action === "outcome") {
			if (!body.rfq_id || !body.outcome) return json({ error: "Missing rfq_id or outcome" }, 400);
			if (isDynamic) {
				if (!await canPerformActionDynamic(db, {
					rfqId: body.rfq_id,
					companyId,
					userAccessType,
					userId: user.id
				}, body.outcome)) return json({ error: "You do not have permission to record this outcome." }, 403);
			} else if (userAccessType !== "business_development" && userAccessType !== "admin") return json({ error: "Only Business Development can record outcomes." }, 403);
			const rfq = await db.prepare("SELECT id, status FROM rfqs WHERE id = ? AND company_id = ?").bind(body.rfq_id, companyId).first();
			if (!rfq) return json({ error: "RFQ not found" }, 404);
			if ([
				"won",
				"lost",
				"cancelled",
				"completed"
			].includes(rfq.status)) return json({ error: "Cannot change outcome of a completed/closed RFQ." }, 409);
			const result = await recordOutcome(db, env, body.rfq_id, body.outcome, user.id, companyId, body);
			return json(result, result.success ? 200 : 400);
		}
		return json({ error: "Invalid action" }, 400);
	} catch (e) {
		return json({ error: e.message }, 500);
	}
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/workflow@_@ts
var page = () => workflow_exports;
//#endregion
export { page };
