globalThis.process ??= {};
globalThis.process.env ??= {};
//#region src/lib/notifications/types.ts
var ACTIVE_CHANNELS = ["in_app", "email"];
var REMINDER_SCHEDULE = [
	{
		days_before: 7,
		label: "7 days before due"
	},
	{
		days_before: 3,
		label: "3 days before due"
	},
	{
		days_before: 1,
		label: "1 day before due"
	},
	{
		days_before: 0,
		label: "Due today"
	}
];
var ESCALATION_MATRIX = [
	{
		overdue_days: 1,
		level: 1,
		targets: ["assigned_user"]
	},
	{
		overdue_days: 3,
		level: 2,
		targets: ["assigned_user", "department_head"]
	},
	{
		overdue_days: 5,
		level: 3,
		targets: [
			"assigned_user",
			"department_head",
			"product_development"
		]
	},
	{
		overdue_days: 7,
		level: 4,
		targets: [
			"assigned_user",
			"department_head",
			"product_development",
			"business_development"
		]
	},
	{
		overdue_days: 10,
		level: 5,
		targets: [
			"assigned_user",
			"department_head",
			"product_development",
			"business_development",
			"management"
		]
	}
];
//#endregion
//#region src/lib/notifications/templates.ts
var TEMPLATES = {
	rfq_created: {
		subject: "New RFQ Created: {{rfq_number}}",
		body: `<p>A new RFQ has been created.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Customer RFQ" customer_rfq_number}}{{row "Due Date" due_date}}{{row "Priority" priority}}</table><p><a href="{{rfq_link}}">View RFQ →</a></p>`
	},
	rfq_assigned: {
		subject: "RFQ Assigned: {{rfq_number}} — {{department}}",
		body: `<p>You have been assigned a review task.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Department" department}}{{row "Target Date" target_date}}{{row "Priority" priority}}</table><p><a href="{{rfq_link}}">View Task →</a></p>`
	},
	rfq_completed: {
		subject: "Review Completed: {{rfq_number}} — {{department}}",
		body: `<p>Department review has been completed.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Department" department}}{{row "Completed" completion_date}}{{row "Actual Days" actual_days}}{{row "Target Days" target_days}}{{row "Delay" delay_days}}</table><p><a href="{{rfq_link}}">View RFQ →</a></p>`
	},
	clarification_requested: {
		subject: "Clarification Needed: {{rfq_number}}",
		body: `<p>A department has requested clarification.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Department" department}}{{row "Requested By" assigned_user}}{{row "Reason" clarification_reason}}</table><p><a href="{{rfq_link}}">Respond →</a></p>`
	},
	clarification_resolved: {
		subject: "Clarification Resolved: {{rfq_number}}",
		body: `<p>Your clarification request has been resolved.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Department" department}}{{row "Remarks" remarks}}</table><p><a href="{{rfq_link}}">Continue Task →</a></p>`
	},
	rejected: {
		subject: "Task Rejected: {{rfq_number}} — {{department}}",
		body: `<p>A department task has been rejected.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Department" department}}{{row "Reason" rejection_reason}}{{row "Remarks" remarks}}</table><p><a href="{{rfq_link}}">Review →</a></p>`
	},
	revision_created: {
		subject: "Revision Created: {{rfq_number}} — Rev {{revision_number}}",
		body: `<p>A customer revision has been received.</p><table>{{row "RFQ Number" rfq_number}}{{row "Revision" revision_number}}{{row "Reason" remarks}}{{row "Customer" customer_name}}</table><p><a href="{{rfq_link}}">View Revision →</a></p>`
	},
	overdue_warning: {
		subject: "⚠️ Overdue: {{rfq_number}} — {{overdue_days}} days",
		body: `<p>Your task is overdue.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Department" department}}{{row "Target Date" target_date}}{{row "Overdue Days" overdue_days}}</table><p><a href="{{rfq_link}}">Take Action →</a></p>`
	},
	escalation_notice: {
		subject: "🚨 Escalation Level {{escalation_level}}: {{rfq_number}}",
		body: `<p>This RFQ requires immediate attention.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Overdue Days" overdue_days}}{{row "Escalation Level" escalation_level}}{{row "Department" department}}{{row "Assigned To" assigned_user}}</table><p><a href="{{rfq_link}}">Resolve Now →</a></p>`
	},
	management_approval_required: {
		subject: "Approval Required: {{rfq_number}}",
		body: `<p>An RFQ pricing is ready for your approval.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Priority" priority}}</table><p><a href="{{rfq_link}}">Review & Approve →</a></p>`
	},
	management_approved: {
		subject: "✅ Approved: {{rfq_number}}",
		body: `<p>Management has approved the quotation.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}</table><p><a href="{{rfq_link}}">Prepare Quotation →</a></p>`
	},
	management_rejected: {
		subject: "❌ Rejected: {{rfq_number}}",
		body: `<p>Management has rejected the pricing.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Reason" rejection_reason}}{{row "Remarks" remarks}}</table><p><a href="{{rfq_link}}">Revise Pricing →</a></p>`
	},
	quote_submitted: {
		subject: "Quotation Submitted: {{rfq_number}}",
		body: `<p>Quotation has been sent to customer.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Submitted By" assigned_user}}</table><p><a href="{{rfq_link}}">View →</a></p>`
	},
	rfq_won: {
		subject: "🎉 RFQ Won: {{rfq_number}}",
		body: `<p>Congratulations! This RFQ has been awarded.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Priority" priority}}</table><p><a href="{{rfq_link}}">View Details →</a></p>`
	},
	rfq_lost: {
		subject: "RFQ Lost: {{rfq_number}}",
		body: `<p>This RFQ has been marked as lost.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Reason" rejection_reason}}</table><p><a href="{{rfq_link}}">View Details →</a></p>`
	},
	rfq_accepted: {
		subject: "Task Accepted: {{rfq_number}} — {{department}}",
		body: `<p>A department has accepted the assigned task.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Department" department}}{{row "Accepted By" assigned_user}}{{row "Target Date" target_date}}{{row "Priority" priority}}</table><p><a href="{{rfq_link}}">View RFQ →</a></p>`
	},
	rfq_started: {
		subject: "Review Started: {{rfq_number}} — {{department}}",
		body: `<p>Department review has been started.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Department" department}}{{row "Started By" assigned_user}}{{row "Target Date" target_date}}</table><p><a href="{{rfq_link}}">View RFQ →</a></p>`
	},
	rejection_resolved: {
		subject: "Rejection Resolved: {{rfq_number}} — {{department}}",
		body: `<p>A previously rejected task has been resolved and resubmitted.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Department" department}}{{row "Resolved By" assigned_user}}{{row "Remarks" remarks}}</table><p><a href="{{rfq_link}}">Review →</a></p>`
	},
	revision_assigned: {
		subject: "Revision Task Assigned: {{rfq_number}} — Rev {{revision_number}}",
		body: `<p>A revision task has been assigned to your department.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Revision" revision_number}}{{row "Department" department}}{{row "Target Date" target_date}}{{row "Reason" remarks}}</table><p><a href="{{rfq_link}}">View Revision →</a></p>`
	},
	revision_completed: {
		subject: "Revision Completed: {{rfq_number}} — Rev {{revision_number}}",
		body: `<p>A department has completed the revision task.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Revision" revision_number}}{{row "Department" department}}{{row "Completed By" assigned_user}}</table><p><a href="{{rfq_link}}">View RFQ →</a></p>`
	},
	pricing_completed: {
		subject: "Pricing Completed: {{rfq_number}}",
		body: `<p>Pricing has been completed and is ready for management review.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Completed By" assigned_user}}{{row "Priority" priority}}</table><p><a href="{{rfq_link}}">Review Pricing →</a></p>`
	},
	quote_ready: {
		subject: "Quotation Ready: {{rfq_number}}",
		body: `<p>The quotation is ready to be sent to the customer.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Prepared By" assigned_user}}{{row "Priority" priority}}</table><p><a href="{{rfq_link}}">Send Quotation →</a></p>`
	},
	rfq_hold: {
		subject: "⏸️ RFQ On Hold: {{rfq_number}}",
		body: `<p>This RFQ has been placed on hold.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Reason" rejection_reason}}{{row "Priority" priority}}</table><p><a href="{{rfq_link}}">View Details →</a></p>`
	},
	rfq_cancelled: {
		subject: "🚫 RFQ Cancelled: {{rfq_number}}",
		body: `<p>This RFQ has been cancelled.</p><table>{{row "RFQ Number" rfq_number}}{{row "Customer" customer_name}}{{row "Reason" rejection_reason}}{{row "Priority" priority}}</table><p><a href="{{rfq_link}}">View Details →</a></p>`
	},
	system_announcement: {
		subject: "📢 {{remarks}}",
		body: `<p>A system announcement has been posted.</p><table>{{row "Message" remarks}}</table><p><a href="{{rfq_link}}">View →</a></p>`
	}
};
function renderVars(text, vars) {
	return text.replace(/\{\{(\w+)\}\}/g, (_, key) => vars[key] || "—");
}
function renderRows(text, vars) {
	return text.replace(/\{\{row "([^"]+)" (\w+)\}\}/g, (_, label, key) => {
		return `<tr><td style="padding:8px 12px;color:#71717a;font-size:13px">${label}</td><td style="padding:8px 12px;font-size:13px;font-weight:500">${vars[key] || "—"}</td></tr>`;
	});
}
function renderTemplate(type, vars) {
	const tmpl = TEMPLATES[type];
	if (!tmpl) return null;
	return {
		subject: renderVars(tmpl.subject, vars),
		html: `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f4f4f5">
<div style="max-width:600px;margin:0 auto;padding:32px 16px">
<div style="background:#fff;border-radius:12px;border:1px solid #e4e4e7;padding:32px">
<div style="margin-bottom:20px"><img src="https://mfgcal.com/favicon-96x96.png" width="32" height="32" alt="MfgCal" style="border-radius:6px"></div>
${renderRows(renderVars(tmpl.body, vars), vars)}
</div>
<p style="text-align:center;font-size:11px;color:#a1a1aa;margin:16px 0 0">MfgCal RFQ Tracker • <a href="https://mfgcal.com" style="color:#6366f1;text-decoration:none">mfgcal.com</a></p>
</div></body></html>`
	};
}
//#endregion
//#region src/lib/notifications/service.ts
function id() {
	return crypto.randomUUID();
}
function now() {
	return (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
}
async function dispatch(db, env, payload) {
	const ts = now();
	const template = renderTemplate(payload.type, payload.vars);
	const title = template?.subject || payload.type.replace(/_/g, " ");
	const message = buildMessage(payload);
	for (const recipient of payload.recipients) {
		await db.prepare(`INSERT INTO notifications (id, company_id, user_id, rfq_id, notification_type, title, message, is_read, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`).bind(id(), payload.company_id, recipient.user_id, payload.rfq_id, payload.type, title, message, ts).run();
		if (ACTIVE_CHANNELS.includes("email") && template) await db.prepare(`INSERT INTO email_queue (id, company_id, rfq_id, recipient_email, email_type, subject, status, created_at, retry_count, body_html) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, 0, ?)`).bind(id(), payload.company_id, payload.rfq_id, recipient.email, payload.type, template.subject, ts, template.html).run();
		await db.prepare(`INSERT INTO rfq_activity_logs (id, company_id, rfq_id, action_type, new_value, performed_by, performed_at) VALUES (?, ?, ?, 'notification.created', ?, ?, ?)`).bind(id(), payload.company_id, payload.rfq_id, JSON.stringify({
			type: payload.type,
			recipient: recipient.user_id
		}), payload.triggered_by, ts).run();
	}
}
function buildMessage(p) {
	const v = p.vars;
	const parts = [];
	if (v.rfq_number) parts.push(`RFQ: ${v.rfq_number}`);
	if (v.customer_name) parts.push(`Customer: ${v.customer_name}`);
	if (v.department) parts.push(`Dept: ${v.department}`);
	if (v.remarks) parts.push(v.remarks);
	return parts.join(" | ") || p.type.replace(/_/g, " ");
}
async function getRecipientsByDept(db, companyId, deptCode) {
	try {
		const { results } = await db.prepare(`SELECT u.id as user_id, u.email, u.name FROM users u WHERE u.access_type = ? AND u.company_id = ?`).bind(deptCode === "BD" ? "business_development" : deptCode === "PD" ? "product_development" : deptCode === "PRICING" ? "customer_pricing" : deptCode === "MGMT" ? "management" : deptCode, companyId).all();
		return results || [];
	} catch {
		return [];
	}
}
async function getRecipientById(db, userId) {
	try {
		return db.prepare(`SELECT id as user_id, email, name FROM users WHERE id = ?`).bind(userId).first();
	} catch {
		return null;
	}
}
async function getDeptHead(db, companyId, deptCode) {
	try {
		const accessType = deptCode === "BD" ? "business_development" : deptCode === "PD" ? "product_development" : deptCode === "PRICING" ? "customer_pricing" : deptCode === "MGMT" ? "management" : deptCode;
		return db.prepare(`SELECT id as user_id, email, name FROM users WHERE access_type = ? AND company_id = ? ORDER BY created_at LIMIT 1`).bind(accessType, companyId).first();
	} catch {
		return null;
	}
}
async function getParticipatingDepts(db, companyId, rfqId) {
	try {
		const { results } = await db.prepare(`SELECT DISTINCT u.id as user_id, u.email, u.name FROM rfq_department_tasks dt JOIN users u ON dt.assigned_to = u.id WHERE dt.rfq_id = ? AND dt.company_id = ?`).bind(rfqId, companyId).all();
		return results || [];
	} catch {
		return [];
	}
}
async function notifyRfqCreated(db, env, companyId, rfqId, vars, triggeredBy) {
	await dispatch(db, env, {
		type: "rfq_created",
		company_id: companyId,
		rfq_id: rfqId,
		recipients: [...await getRecipientsByDept(db, companyId, "PD"), ...vars.assigned_user ? [await getRecipientById(db, vars.assigned_user)].filter(Boolean) : []],
		vars,
		triggered_by: triggeredBy
	});
}
async function notifyRfqCompleted(db, env, companyId, rfqId, vars, triggeredBy) {
	await dispatch(db, env, {
		type: "rfq_completed",
		company_id: companyId,
		rfq_id: rfqId,
		recipients: [...await getRecipientsByDept(db, companyId, "PD"), ...await getRecipientsByDept(db, companyId, "BD")],
		vars,
		triggered_by: triggeredBy
	});
}
async function notifyClarificationRequested(db, env, companyId, rfqId, previousOwnerId, vars, triggeredBy) {
	const recipients = [];
	const prev = await getRecipientById(db, previousOwnerId);
	if (prev) recipients.push(prev);
	recipients.push(...await getRecipientsByDept(db, companyId, "BD"), ...await getRecipientsByDept(db, companyId, "PD"));
	await dispatch(db, env, {
		type: "clarification_requested",
		company_id: companyId,
		rfq_id: rfqId,
		recipients,
		vars,
		triggered_by: triggeredBy
	});
}
async function notifyClarificationResolved(db, env, companyId, rfqId, requestingUserId, vars, triggeredBy) {
	const user = await getRecipientById(db, requestingUserId);
	await dispatch(db, env, {
		type: "clarification_resolved",
		company_id: companyId,
		rfq_id: rfqId,
		recipients: user ? [user] : [],
		vars,
		triggered_by: triggeredBy
	});
}
async function notifyRejected(db, env, companyId, rfqId, assigningUserId, vars, triggeredBy) {
	const recipients = [];
	const assigner = await getRecipientById(db, assigningUserId);
	if (assigner) recipients.push(assigner);
	recipients.push(...await getRecipientsByDept(db, companyId, "BD"), ...await getRecipientsByDept(db, companyId, "PD"));
	await dispatch(db, env, {
		type: "rejected",
		company_id: companyId,
		rfq_id: rfqId,
		recipients,
		vars,
		triggered_by: triggeredBy
	});
}
async function notifyRevisionCreated(db, env, companyId, rfqId, affectedDepts, vars, triggeredBy) {
	const recipients = [];
	for (const dept of affectedDepts) recipients.push(...await getRecipientsByDept(db, companyId, dept));
	recipients.push(...await getRecipientsByDept(db, companyId, "PD"), ...await getRecipientsByDept(db, companyId, "PRICING"), ...await getRecipientsByDept(db, companyId, "MGMT"));
	await dispatch(db, env, {
		type: "revision_created",
		company_id: companyId,
		rfq_id: rfqId,
		recipients: dedup(recipients),
		vars,
		triggered_by: triggeredBy
	});
}
async function notifyManagementApprovalRequired(db, env, companyId, rfqId, vars, triggeredBy) {
	await dispatch(db, env, {
		type: "management_approval_required",
		company_id: companyId,
		rfq_id: rfqId,
		recipients: await getRecipientsByDept(db, companyId, "MGMT"),
		vars,
		triggered_by: triggeredBy
	});
}
async function notifyManagementApproved(db, env, companyId, rfqId, vars, triggeredBy) {
	await dispatch(db, env, {
		type: "management_approved",
		company_id: companyId,
		rfq_id: rfqId,
		recipients: [...await getRecipientsByDept(db, companyId, "PRICING"), ...await getRecipientsByDept(db, companyId, "BD")],
		vars,
		triggered_by: triggeredBy
	});
}
async function notifyManagementRejected(db, env, companyId, rfqId, vars, triggeredBy) {
	await dispatch(db, env, {
		type: "management_rejected",
		company_id: companyId,
		rfq_id: rfqId,
		recipients: [...await getRecipientsByDept(db, companyId, "PRICING"), ...await getRecipientsByDept(db, companyId, "BD")],
		vars,
		triggered_by: triggeredBy
	});
}
async function notifyQuoteSubmitted(db, env, companyId, rfqId, vars, triggeredBy) {
	await dispatch(db, env, {
		type: "quote_submitted",
		company_id: companyId,
		rfq_id: rfqId,
		recipients: [...await getRecipientsByDept(db, companyId, "BD"), ...await getRecipientsByDept(db, companyId, "MGMT")],
		vars,
		triggered_by: triggeredBy
	});
}
async function notifyRfqOutcome(db, env, companyId, rfqId, outcome, vars, triggeredBy) {
	await dispatch(db, env, {
		type: outcome === "won" ? "rfq_won" : outcome === "lost" ? "rfq_lost" : outcome === "hold" ? "rfq_hold" : "rfq_cancelled",
		company_id: companyId,
		rfq_id: rfqId,
		recipients: dedup([
			...await getRecipientsByDept(db, companyId, "MGMT"),
			...await getRecipientsByDept(db, companyId, "PRICING"),
			...await getRecipientsByDept(db, companyId, "PD"),
			...await getParticipatingDepts(db, companyId, rfqId)
		]),
		vars,
		triggered_by: triggeredBy
	});
}
function dedup(recipients) {
	const seen = /* @__PURE__ */ new Set();
	return recipients.filter((r) => {
		if (seen.has(r.user_id)) return false;
		seen.add(r.user_id);
		return true;
	});
}
//#endregion
export { REMINDER_SCHEDULE as _, notifyClarificationRequested as a, notifyManagementApproved as c, notifyRejected as d, notifyRevisionCreated as f, ESCALATION_MATRIX as g, notifyRfqOutcome as h, getRecipientsByDept as i, notifyManagementRejected as l, notifyRfqCreated as m, getDeptHead as n, notifyClarificationResolved as o, notifyRfqCompleted as p, getRecipientById as r, notifyManagementApprovalRequired as s, dispatch as t, notifyQuoteSubmitted as u };
