globalThis.process ??= {};
globalThis.process.env ??= {};
import { i as can } from "./rbac_CXsJaLWw.mjs";
//#region src/lib/reminders/communication-service.ts
/**
* RFQ Communication Service — Reminder & Escalation System
*
* Handles manual and automatic reminders/escalations with:
* - Proper workflow-step identity (supports repeated departments)
* - Idempotency (request_id for manual, auto_event_key for automatic)
* - Multiple TO/CC recipients with manual email entry
* - Email delivery through existing email_queue (NOT direct Brevo)
* - In-app notifications for internal users
* - Timeline integration
* - Tenant isolation
*/
/**
* Can this user send reminders?
* Requires rfqs.edit OR rfqs.approve — any operational user who can manage/action RFQs.
* rfqs.edit covers: admin, BD, PD, customer_pricing, and ALL dynamic departments.
* rfqs.approve covers: management (who can approve but not edit).
* Excludes: read_only users.
*/
function canSendReminderV2(accessType) {
	return can(accessType, "rfqs", "edit") || can(accessType, "rfqs", "approve");
}
/**
* Can this user escalate to the department manager?
* Requires rfqs.edit OR rfqs.approve — same as Send Reminder.
* Any operational user who can manage the RFQ should be able to escalate.
*/
function canEscalateToManager(accessType) {
	return can(accessType, "rfqs", "edit") || can(accessType, "rfqs", "approve");
}
/**
* Can this user escalate to Management?
* Requires rfqs.approve — intentionally stronger permission.
* Currently: admin, management, BD.
* NOT available to department reviewers (PD, engineering, pricing, etc.)
*/
function canEscalateToManagement(accessType) {
	return can(accessType, "rfqs", "approve");
}
var TERMINAL_STATUSES = [
	"won",
	"lost",
	"cancelled",
	"archived"
];
function isTerminalRfq(status) {
	return TERMINAL_STATUSES.includes(status);
}
var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
var MAX_RECIPIENTS = 20;
var MAX_SUBJECT_LENGTH = 500;
var MAX_MESSAGE_LENGTH = 5e3;
function validateCommunicationRequest(req) {
	const errors = [];
	if (!req.request_id || req.request_id.length < 10) errors.push({
		field: "request_id",
		message: "Valid request_id required for idempotency"
	});
	if (!req.rfq_id) errors.push({
		field: "rfq_id",
		message: "RFQ ID is required"
	});
	if (!req.company_id) errors.push({
		field: "company_id",
		message: "Company ID is required"
	});
	if (!req.subject || req.subject.trim().length === 0) errors.push({
		field: "subject",
		message: "Subject is required"
	});
	if (req.subject && req.subject.length > MAX_SUBJECT_LENGTH) errors.push({
		field: "subject",
		message: `Subject must be under ${MAX_SUBJECT_LENGTH} characters`
	});
	if (!req.message || req.message.trim().length === 0) errors.push({
		field: "message",
		message: "Message is required"
	});
	if (req.message && req.message.length > MAX_MESSAGE_LENGTH) errors.push({
		field: "message",
		message: `Message must be under ${MAX_MESSAGE_LENGTH} characters`
	});
	if (!req.recipients || req.recipients.length === 0) errors.push({
		field: "recipients",
		message: "At least one recipient is required"
	});
	if (req.recipients && req.recipients.length > MAX_RECIPIENTS) errors.push({
		field: "recipients",
		message: `Maximum ${MAX_RECIPIENTS} recipients allowed`
	});
	if (req.recipients) for (let i = 0; i < req.recipients.length; i++) {
		const r = req.recipients[i];
		if (!r.email || !EMAIL_RE.test(r.email)) errors.push({
			field: `recipients[${i}].email`,
			message: `Invalid email: ${r.email || "(empty)"}`
		});
	}
	return errors;
}
function escapeHtml(str) {
	return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function deduplicateRecipients(recipients) {
	const seen = /* @__PURE__ */ new Set();
	return recipients.filter((r) => {
		const key = r.email.toLowerCase();
		if (seen.has(key)) return false;
		seen.add(key);
		return true;
	});
}
//#endregion
export { escapeHtml as a, deduplicateRecipients as i, canEscalateToManager as n, isTerminalRfq as o, canSendReminderV2 as r, validateCommunicationRequest as s, canEscalateToManagement as t };
