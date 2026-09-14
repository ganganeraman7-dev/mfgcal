globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { a as escapeHtml, i as deduplicateRecipients, s as validateCommunicationRequest } from "./communication-service_BkihSPW7.mjs";
//#region src/lib/reminders/communication-send.ts
/**
* RFQ Communication Service — Part 2: Send Operations
*
* Core functions for sending manual and automatic communications.
* Routes all emails through email_queue (never direct Brevo).
* Creates in-app notifications for internal users.
* Records timeline events.
*/
var communication_send_exports = /* @__PURE__ */ __exportAll({
	getCommunicationHistory: () => getCommunicationHistory,
	resolveDepartmentManager: () => resolveDepartmentManager,
	resolveManagementRecipient: () => resolveManagementRecipient,
	sendAutomaticCommunication: () => sendAutomaticCommunication,
	sendManualCommunication: () => sendManualCommunication
});
function uuid() {
	return crypto.randomUUID();
}
function now() {
	return (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
}
async function sendManualCommunication(db, req) {
	const errors = validateCommunicationRequest(req);
	if (errors.length > 0) return {
		success: false,
		error: errors.map((e) => e.message).join("; ")
	};
	const existing = await db.prepare(`SELECT id FROM rfq_communications WHERE request_id = ?`).bind(req.request_id).first();
	if (existing) return {
		success: true,
		communication_id: existing.id,
		duplicate: true
	};
	const recipients = deduplicateRecipients(req.recipients);
	if (recipients.length === 0) return {
		success: false,
		error: "No valid recipients after deduplication"
	};
	const commId = uuid();
	const ts = now();
	await db.prepare(`
    INSERT INTO rfq_communications (id, company_id, rfq_id, workflow_step_id, department_task_id,
      communication_type, source, subject, message, sent_by, sent_by_name, request_id, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 'manual', ?, ?, ?, ?, ?, 'sent', ?)
  `).bind(commId, req.company_id, req.rfq_id, req.workflow_step_id || null, req.department_task_id || null, req.communication_type, req.subject, req.message, req.sent_by_user_id, req.sent_by_name, req.request_id, ts).run();
	for (const r of recipients) {
		const recipId = uuid();
		const isInternal = !!r.user_id && !r.is_external;
		const channel = isInternal ? "both" : "email";
		await db.prepare(`
      INSERT INTO rfq_communication_recipients (id, communication_id, recipient_type, user_id, email, name, is_external, channel, delivery_status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
    `).bind(recipId, commId, r.type, r.user_id || null, r.email, r.name || null, r.is_external ? 1 : 0, channel, ts).run();
		const emailHtml = buildCommunicationEmailHtml(req.communication_type, req.subject, req.message, req.sent_by_name);
		await db.prepare(`
      INSERT INTO email_queue (id, company_id, rfq_id, recipient_email, email_type, subject, status, created_at, retry_count, body_html)
      VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, 0, ?)
    `).bind(uuid(), req.company_id, req.rfq_id, r.email, `rfq_${req.communication_type}`, req.subject, ts, emailHtml).run();
		if (isInternal && r.user_id) {
			const notifType = req.communication_type === "reminder" ? "overdue_warning" : "escalation_notice";
			await db.prepare(`
        INSERT INTO notifications (id, company_id, user_id, rfq_id, type, title, message, is_read, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
      `).bind(uuid(), req.company_id, r.user_id, req.rfq_id, notifType, req.subject, req.message.slice(0, 200), ts).run();
		}
	}
	const actionType = req.communication_type === "reminder" ? "reminder.sent" : req.communication_type === "manager_escalation" ? "escalation.manager" : "escalation.management";
	await db.prepare(`
    INSERT INTO rfq_activity_logs (id, company_id, rfq_id, action_type, new_value, performed_by, performed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).bind(uuid(), req.company_id, req.rfq_id, actionType, JSON.stringify({
		type: req.communication_type,
		source: "manual",
		recipients: recipients.map((r) => r.email),
		subject: req.subject
	}), req.sent_by_user_id, ts).run();
	return {
		success: true,
		communication_id: commId
	};
}
async function sendAutomaticCommunication(db, req) {
	const existing = await db.prepare(`SELECT id FROM rfq_communications WHERE auto_event_key = ?`).bind(req.auto_event_key).first();
	if (existing) return {
		success: true,
		communication_id: existing.id,
		duplicate: true
	};
	const recipients = deduplicateRecipients(req.recipients);
	if (recipients.length === 0) return {
		success: false,
		error: "no_valid_recipients"
	};
	const commId = uuid();
	const ts = now();
	await db.prepare(`
    INSERT INTO rfq_communications (id, company_id, rfq_id, workflow_step_id, department_task_id,
      communication_type, source, escalation_level, subject, message, sent_by, sent_by_name,
      auto_event_key, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 'automatic', ?, ?, ?, NULL, 'System', ?, 'sent', ?)
  `).bind(commId, req.company_id, req.rfq_id, req.workflow_step_id || null, req.department_task_id || null, req.communication_type, req.escalation_level || null, req.subject, req.message, req.auto_event_key, ts).run();
	for (const r of recipients) {
		const recipId = uuid();
		const isInternal = !!r.user_id;
		const channel = isInternal ? "both" : "email";
		await db.prepare(`
      INSERT INTO rfq_communication_recipients (id, communication_id, recipient_type, user_id, email, name, is_external, channel, delivery_status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
    `).bind(recipId, commId, r.type, r.user_id || null, r.email, r.name || null, r.is_external ? 1 : 0, channel, ts).run();
		const emailHtml = buildCommunicationEmailHtml(req.communication_type, req.subject, req.message, "System");
		await db.prepare(`
      INSERT INTO email_queue (id, company_id, rfq_id, recipient_email, email_type, subject, status, created_at, retry_count, body_html)
      VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, 0, ?)
    `).bind(uuid(), req.company_id, req.rfq_id, r.email, `rfq_${req.communication_type}`, req.subject, ts, emailHtml).run();
		if (isInternal && r.user_id) {
			const notifType = req.communication_type === "reminder" ? "overdue_warning" : "escalation_notice";
			await db.prepare(`
        INSERT INTO notifications (id, company_id, user_id, rfq_id, type, title, message, is_read, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
      `).bind(uuid(), req.company_id, r.user_id, req.rfq_id, notifType, req.subject, req.message.slice(0, 200), ts).run();
		}
	}
	const actionType = req.communication_type === "reminder" ? "reminder.sent" : req.communication_type === "manager_escalation" ? "escalation.manager" : "escalation.management";
	await db.prepare(`
    INSERT INTO rfq_activity_logs (id, company_id, rfq_id, action_type, new_value, performed_by, performed_at)
    VALUES (?, ?, ?, ?, ?, 'system', ?)
  `).bind(uuid(), req.company_id, req.rfq_id, actionType, JSON.stringify({
		type: req.communication_type,
		source: "automatic",
		level: req.escalation_level,
		recipients: recipients.map((r) => r.email)
	}), ts).run();
	return {
		success: true,
		communication_id: commId
	};
}
async function resolveDepartmentManager(db, companyId, departmentId) {
	try {
		const dept = await db.prepare(`SELECT d.manager_id, u.email, u.name
       FROM departments d
       LEFT JOIN users u ON d.manager_id = u.id AND u.company_id = ?
       WHERE d.id = ? AND d.company_id = ?`).bind(companyId, departmentId, companyId).first();
		if (dept?.manager_id && dept.email) return {
			user_id: dept.manager_id,
			email: dept.email,
			name: dept.name,
			configured: true
		};
		return {
			user_id: null,
			email: null,
			name: null,
			configured: false
		};
	} catch {
		return {
			user_id: null,
			email: null,
			name: null,
			configured: false
		};
	}
}
async function resolveManagementRecipient(db, companyId) {
	try {
		const mgmtDept = await db.prepare(`SELECT d.manager_id, u.email, u.name
       FROM departments d
       LEFT JOIN users u ON d.manager_id = u.id AND u.company_id = ? AND u.status = 'active'
       WHERE d.department_code = 'MGMT' AND d.company_id = ? AND d.is_active = 1`).bind(companyId, companyId).first();
		if (mgmtDept?.manager_id && mgmtDept.email) return {
			user_id: mgmtDept.manager_id,
			email: mgmtDept.email,
			name: mgmtDept.name,
			configured: true
		};
		return {
			user_id: null,
			email: null,
			name: null,
			configured: false
		};
	} catch {
		return {
			user_id: null,
			email: null,
			name: null,
			configured: false
		};
	}
}
async function getCommunicationHistory(db, rfqId, companyId, limit = 50) {
	const comms = await db.prepare(`
    SELECT id, communication_type, source, escalation_level, subject, message,
           sent_by_name, status, created_at, workflow_step_id
    FROM rfq_communications
    WHERE rfq_id = ? AND company_id = ?
    ORDER BY created_at DESC
    LIMIT ?
  `).bind(rfqId, companyId, limit).all();
	const entries = [];
	for (const c of comms.results || []) {
		const recipients = await db.prepare(`
      SELECT recipient_type as type, email, name, is_external
      FROM rfq_communication_recipients
      WHERE communication_id = ?
    `).bind(c.id).all();
		entries.push({
			...c,
			recipients: recipients.results || []
		});
	}
	return entries;
}
function buildCommunicationEmailHtml(type, subject, message, senderName) {
	const isEscalation = type !== "reminder";
	return `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="font-family:Inter,-apple-system,sans-serif;color:#1a1a2e;max-width:600px;margin:0 auto;padding:24px;background:#f8fafc;">
<div style="border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;background:#ffffff;">
  <div style="background:${isEscalation ? "#dc2626" : "#6366f1"};padding:16px 24px;">
    <h2 style="margin:0;font-size:16px;color:#ffffff;">${isEscalation ? "🚨" : "📧"} ${escapeHtml(type === "reminder" ? "Reminder" : type === "manager_escalation" ? "Manager Escalation" : "Management Escalation")}</h2>
  </div>
  <div style="padding:24px;">
    <h3 style="margin:0 0 16px;font-size:15px;color:#1a1a2e;">${escapeHtml(subject)}</h3>
    <div style="font-size:14px;line-height:1.6;white-space:pre-wrap;color:#374151;">${escapeHtml(message)}</div>
    <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0 12px;">
    <p style="margin:0;font-size:11px;color:#94a3b8;">Sent by ${escapeHtml(senderName)} via MfgCal RFQ Tracker</p>
  </div>
</div></body></html>`;
}
//#endregion
export { sendManualCommunication as a, resolveManagementRecipient as i, getCommunicationHistory as n, resolveDepartmentManager as r, communication_send_exports as t };
