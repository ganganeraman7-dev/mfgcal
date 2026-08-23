globalThis.process ??= {};
globalThis.process.env ??= {};
import { i as can } from "./rbac_CgUbvr9g.mjs";
import { n as getDeptHead } from "./service_D22-uxPO.mjs";
import { i as sendEmail } from "./email_BN7Bay6O.mjs";
//#region src/lib/reminders/service.ts
/**
* Smart Reminder & Escalation Service
*
* Enables BD, Management, and Admin users to manually send reminders
* and escalations for RFQs in pending workflow stages.
*
* Features:
* - Send Reminder (email via existing notification service)
* - Escalate (notify backup user / dept manager / program manager)
* - Cooldown enforcement (1 reminder per 2 hours per RFQ)
* - Reminder History tracking
* - Activity Trail integration
*/
function canSendReminder(accessType) {
	return can(accessType, "rfqs", "edit") || can(accessType, "rfqs", "approve");
}
function canEscalate(accessType) {
	return can(accessType, "rfqs", "approve");
}
var COOLDOWN_HOURS = 2;
async function checkCooldown(db, rfqId, reminderType) {
	const cutoff = (/* @__PURE__ */ new Date(Date.now() - COOLDOWN_HOURS * 60 * 60 * 1e3)).toISOString().replace("T", " ").slice(0, 19);
	const recent = await db.prepare(`SELECT created_at FROM rfq_reminders WHERE rfq_id = ? AND reminder_type = ? AND created_at > ? ORDER BY created_at DESC LIMIT 1`).bind(rfqId, reminderType, cutoff).first();
	if (recent) return {
		allowed: false,
		nextAllowedAt: new Date((/* @__PURE__ */ new Date(recent.created_at + "Z")).getTime() + COOLDOWN_HOURS * 60 * 60 * 1e3).toISOString()
	};
	return { allowed: true };
}
async function sendReminder(db, env, req) {
	if (!(await checkCooldown(db, req.rfq_id, "reminder")).allowed) return {
		success: false,
		error: "A reminder was already sent recently. Please wait before sending another reminder."
	};
	const id = crypto.randomUUID();
	const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	await db.prepare(`INSERT INTO rfq_reminders (id, company_id, rfq_id, reminder_type, sent_by, sent_to_email, sent_to_user_id, subject, message, created_at) VALUES (?, ?, ?, 'reminder', ?, ?, ?, ?, ?, ?)`).bind(id, req.company_id, req.rfq_id, req.sent_by_user_id, req.recipient_email, req.recipient_user_id || null, req.subject, req.message, ts).run();
	const html = buildReminderHtml(req.subject, req.message);
	let emailResult = {
		success: false,
		error: "Email service not configured"
	};
	if (env.BREVO_API_KEY) emailResult = await sendEmail(env.BREVO_API_KEY, {
		to: req.recipient_email,
		subject: req.subject,
		html
	});
	const emailStatus = emailResult.success ? "sent" : "pending";
	try {
		await db.prepare(`INSERT INTO email_queue (id, company_id, rfq_id, recipient_email, email_type, subject, status, created_at, retry_count, body_html, sent_at) VALUES (?, ?, ?, ?, 'rfq_reminder', ?, ?, ?, 0, ?, ?)`).bind(crypto.randomUUID(), req.company_id, req.rfq_id, req.recipient_email, req.subject, emailStatus, ts, html, emailResult.success ? ts : null).run();
	} catch (_) {}
	try {
		await db.prepare(`INSERT INTO rfq_activity_logs (id, company_id, rfq_id, action_type, new_value, performed_by, performed_at) VALUES (?, ?, ?, 'reminder.sent', ?, ?, ?)`).bind(crypto.randomUUID(), req.company_id, req.rfq_id, JSON.stringify({
			recipient: req.recipient_email,
			subject: req.subject
		}), req.sent_by_user_id, ts).run();
	} catch (_) {}
	try {
		await db.prepare(`INSERT INTO activity (id, user_id, type, entity_type, entity_id, description, created_at) VALUES (?, ?, 'reminder_sent', 'rfq', ?, ?, ?)`).bind(crypto.randomUUID(), req.sent_by_user_id, req.rfq_id, `Reminder sent to ${req.recipient_email}`, ts).run();
	} catch (_) {}
	return { success: true };
}
async function sendEscalation(db, env, req) {
	if (!(await checkCooldown(db, req.rfq_id, "escalation")).allowed) return {
		success: false,
		error: "An escalation was already sent recently. Please wait before escalating again."
	};
	const id = crypto.randomUUID();
	const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	const recipients = [];
	for (const target of req.targets) {
		if (target === "department_manager") {
			const head = await getDeptHead(db, req.company_id, req.department_code);
			if (head) recipients.push(head.email);
		}
		if (target === "backup_user") {
			const rfqProject = await db.prepare(`SELECT project_id FROM rfqs WHERE id = ?`).bind(req.rfq_id).first();
			if (rfqProject?.project_id) {
				const deptRow = await db.prepare(`SELECT id FROM departments WHERE department_code = ? AND company_id = ?`).bind(req.department_code, req.company_id).first();
				if (deptRow) {
					const backup = await db.prepare(`SELECT u.email FROM project_team_mappings ptm JOIN users u ON ptm.backup_owner_id = u.id WHERE ptm.project_id = ? AND ptm.department_id = ? AND ptm.backup_owner_id IS NOT NULL`).bind(rfqProject.project_id, deptRow.id).first();
					if (backup) recipients.push(backup.email);
				}
			}
		}
		if (target === "program_manager") {
			const mgmt = await getDeptHead(db, req.company_id, "MGMT");
			if (mgmt) recipients.push(mgmt.email);
		}
	}
	if (recipients.length === 0 && !req.manual_email) return {
		success: false,
		error: "No escalation recipients found. Please enter an email manually."
	};
	if (req.manual_email) {
		const manualList = req.manual_email.split(",").map((e) => e.trim()).filter((e) => e.length > 0);
		recipients.push(...manualList);
	}
	const uniqueRecipients = [...new Set(recipients)];
	const subject = `Escalation: RFQ ${req.rfq_number} Overdue`;
	const message = `This RFQ is overdue and requires immediate attention.${req.reason ? `\n\nReason: ${req.reason}` : ""}`;
	await db.prepare(`INSERT INTO rfq_reminders (id, company_id, rfq_id, reminder_type, sent_by, sent_to_email, escalation_targets, subject, message, reason, created_at) VALUES (?, ?, ?, 'escalation', ?, ?, ?, ?, ?, ?, ?)`).bind(id, req.company_id, req.rfq_id, req.sent_by_user_id, uniqueRecipients.join(","), JSON.stringify(req.targets), subject, message, req.reason || null, ts).run();
	const rfqDetails = await db.prepare(`SELECT r.due_date, r.rfq_received_date, c.company_name AS customer_name, r.part_name, r.priority
     FROM rfqs r LEFT JOIN customers c ON r.customer_id = c.id WHERE r.id = ?`).bind(req.rfq_id).first();
	let overdueDays = 0;
	if (rfqDetails?.due_date) {
		const due = new Date(rfqDetails.due_date);
		overdueDays = Math.max(0, Math.floor(((/* @__PURE__ */ new Date()).getTime() - due.getTime()) / 864e5));
	}
	const rfqLink = `https://mfgcal.com/workspace/rfqs/${req.rfq_id}/`;
	const escalationHtml = buildEscalationHtml(req.rfq_number, req.reason, req.targets, {
		customer_name: rfqDetails?.customer_name || void 0,
		part_name: rfqDetails?.part_name || void 0,
		due_date: rfqDetails?.due_date || void 0,
		overdue_days: overdueDays,
		priority: rfqDetails?.priority || void 0,
		department: req.department_code,
		rfq_link: rfqLink
	});
	for (const email of uniqueRecipients) {
		let emailResult = { success: false };
		if (env.BREVO_API_KEY) emailResult = await sendEmail(env.BREVO_API_KEY, {
			to: email,
			subject,
			html: escalationHtml
		});
		const emailStatus = emailResult.success ? "sent" : "pending";
		await db.prepare(`INSERT INTO email_queue (id, company_id, rfq_id, recipient_email, email_type, subject, status, created_at, retry_count, body_html, sent_at) VALUES (?, ?, ?, ?, 'rfq_escalation', ?, ?, ?, 0, ?, ?)`).bind(crypto.randomUUID(), req.company_id, req.rfq_id, email, subject, emailStatus, ts, escalationHtml, emailResult.success ? ts : null).run();
	}
	try {
		await db.prepare(`INSERT INTO rfq_activity_logs (id, company_id, rfq_id, action_type, new_value, performed_by, performed_at) VALUES (?, ?, ?, 'escalation.sent', ?, ?, ?)`).bind(crypto.randomUUID(), req.company_id, req.rfq_id, JSON.stringify({
			targets: req.targets,
			recipients: uniqueRecipients,
			reason: req.reason
		}), req.sent_by_user_id, ts).run();
	} catch (_) {}
	try {
		const targetLabels = req.targets.map((t) => t === "backup_user" ? "Backup User" : t === "department_manager" ? "Dept Manager" : "Program Manager");
		await db.prepare(`INSERT INTO activity (id, user_id, type, entity_type, entity_id, description, created_at) VALUES (?, ?, 'escalation_sent', 'rfq', ?, ?, ?)`).bind(crypto.randomUUID(), req.sent_by_user_id, req.rfq_id, `Escalation sent to ${targetLabels.join(", ")}`, ts).run();
	} catch (_) {}
	return { success: true };
}
async function resolveEscalationEmails(db, req) {
	const result = {
		backup_user: null,
		department_manager: null,
		program_manager: null
	};
	try {
		const rfqProject = await db.prepare(`SELECT project_id FROM rfqs WHERE id = ?`).bind(req.rfq_id).first();
		if (rfqProject?.project_id) {
			const deptRow = await db.prepare(`SELECT id FROM departments WHERE department_code = ? AND company_id = ?`).bind(req.department_code, req.company_id).first();
			if (deptRow) {
				const backup = await db.prepare(`SELECT u.email FROM project_team_mappings ptm JOIN users u ON ptm.backup_owner_id = u.id WHERE ptm.project_id = ? AND ptm.department_id = ? AND ptm.backup_owner_id IS NOT NULL`).bind(rfqProject.project_id, deptRow.id).first();
				if (backup) result.backup_user = backup.email;
			}
		}
	} catch (_) {}
	try {
		const head = await getDeptHead(db, req.company_id, req.department_code);
		if (head) result.department_manager = head.email;
	} catch (_) {}
	try {
		const mgmt = await getDeptHead(db, req.company_id, "MGMT");
		if (mgmt) result.program_manager = mgmt.email;
	} catch (_) {}
	return result;
}
async function getReminderHistory(db, rfqId, companyId) {
	const { results } = await db.prepare(`SELECT r.id, r.reminder_type, r.sent_by, r.sent_to_email, r.escalation_targets, r.subject, r.message, r.reason, r.created_at,
            u.name as sent_by_name
     FROM rfq_reminders r
     LEFT JOIN users u ON r.sent_by = u.id
     WHERE r.rfq_id = ? AND r.company_id = ?
     ORDER BY r.created_at DESC
     LIMIT 50`).bind(rfqId, companyId).all();
	return results || [];
}
function calculateReminderStatus(quoteDueDate, currentStatus) {
	if ([
		"won",
		"lost",
		"hold",
		"cancelled"
	].includes(currentStatus)) return { type: "normal" };
	if (!quoteDueDate) return { type: "normal" };
	const today = /* @__PURE__ */ new Date();
	today.setHours(0, 0, 0, 0);
	const diffMs = (/* @__PURE__ */ new Date(quoteDueDate + "T00:00:00")).getTime() - today.getTime();
	const diffDays = Math.floor(diffMs / 864e5);
	if (diffDays < 0) return {
		type: "overdue",
		days_overdue: Math.abs(diffDays)
	};
	if (diffDays === 0) return { type: "due_today" };
	if (diffDays <= 3) return {
		type: "due_soon",
		days_until_due: diffDays
	};
	return { type: "normal" };
}
function buildReminderHtml(subject, message) {
	return `<!DOCTYPE html><html><body style="font-family:Inter,sans-serif;color:#1a1a2e;max-width:600px;margin:0 auto;padding:24px;">
<div style="border:1px solid #e2e8f0;border-radius:12px;padding:24px;">
  <h2 style="margin:0 0 16px;font-size:18px;color:#1a1a2e;">${escapeHtml(subject)}</h2>
  <p style="margin:0;font-size:14px;line-height:1.6;white-space:pre-wrap;">${escapeHtml(message)}</p>
  <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0;">
  <p style="margin:0;font-size:12px;color:#64748b;">Sent via MfgCal RFQ Tracker</p>
</div></body></html>`;
}
function buildEscalationHtml(rfqNumber, reason, targets, details) {
	const targetLabels = (targets || []).map((t) => t === "backup_user" ? "Department Backup User" : t === "department_manager" ? "Department Manager" : "Program Manager");
	const d = details || {};
	const priorityColor = d.priority === "high" ? "#dc2626" : d.priority === "medium" ? "#f59e0b" : "#6b7280";
	const dueFormatted = d.due_date ? new Date(d.due_date).toLocaleDateString("en-IN", {
		day: "2-digit",
		month: "short",
		year: "numeric"
	}) : "—";
	return `<!DOCTYPE html><html><body style="font-family:Inter,-apple-system,sans-serif;color:#1a1a2e;max-width:600px;margin:0 auto;padding:24px;background:#f8fafc;">
<div style="border:1px solid #e2e8f0;border-radius:12px;padding:0;overflow:hidden;background:#ffffff;">
  <div style="background:#dc2626;padding:16px 24px;">
    <h2 style="margin:0;font-size:18px;color:#ffffff;">🚨 Escalation Notice</h2>
  </div>
  <div style="padding:24px;">
    <p style="margin:0 0 16px;font-size:14px;color:#475569;">This RFQ is overdue and has been escalated for immediate attention.</p>
    <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:16px;">
      <tr><td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;color:#64748b;width:140px;">RFQ Number</td><td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;font-weight:600;">${escapeHtml(rfqNumber)}</td></tr>
      ${d.customer_name ? `<tr><td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;color:#64748b;">Customer</td><td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;font-weight:600;">${escapeHtml(d.customer_name)}</td></tr>` : ""}
      ${d.part_name ? `<tr><td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;color:#64748b;">Part / Assembly</td><td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;">${escapeHtml(d.part_name)}</td></tr>` : ""}
      ${d.department ? `<tr><td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;color:#64748b;">Department</td><td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;">${escapeHtml(d.department)}</td></tr>` : ""}
      ${d.priority ? `<tr><td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;color:#64748b;">Priority</td><td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;"><span style="color:${priorityColor};font-weight:600;text-transform:capitalize;">${escapeHtml(d.priority)}</span></td></tr>` : ""}
      <tr><td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;color:#64748b;">Quote Due Date</td><td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;">${dueFormatted}</td></tr>
      <tr><td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;color:#64748b;">Overdue By</td><td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;"><span style="color:#dc2626;font-weight:700;">${d.overdue_days || 0} days</span></td></tr>
      <tr><td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;color:#64748b;">Escalated To</td><td style="padding:8px 12px;border-bottom:1px solid #f1f5f9;">${targetLabels.join(", ")}</td></tr>
    </table>
    ${reason ? `<div style="background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:12px 16px;margin-bottom:16px;"><p style="margin:0;font-size:13px;color:#991b1b;"><strong>Reason:</strong> ${escapeHtml(reason)}</p></div>` : ""}
    ${d.rfq_link ? `<div style="text-align:center;margin:20px 0 8px;"><a href="${d.rfq_link}" style="display:inline-block;background:#dc2626;color:#ffffff;text-decoration:none;padding:12px 32px;border-radius:8px;font-size:14px;font-weight:600;">View RFQ & Resolve →</a></div>` : ""}
    <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0 12px;">
    <p style="margin:0;font-size:11px;color:#94a3b8;text-align:center;">Sent via MfgCal RFQ Tracker · Please do not reply to this email</p>
  </div>
</div></body></html>`;
}
function escapeHtml(str) {
	return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
//#endregion
export { getReminderHistory as a, sendReminder as c, checkCooldown as i, canEscalate as n, resolveEscalationEmails as o, canSendReminder as r, sendEscalation as s, calculateReminderStatus as t };
