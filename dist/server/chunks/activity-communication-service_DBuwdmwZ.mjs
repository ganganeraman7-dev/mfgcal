globalThis.process ??= {};
globalThis.process.env ??= {};
import { i as can } from "./rbac_DWywGumT.mjs";
import { s as recordTimelineEvent } from "./project-timeline-service_CdJDxVMQ.mjs";
import { f as subtractWorkingDays, t as addWorkingDays } from "./calendar-calculation-engine_DEC-Ftlw.mjs";
//#region src/lib/project-instance/activity-communication-service.ts
function generateId() {
	const bytes = crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(21));
	return Array.from(bytes).map((b) => b.toString(36)).join("").slice(0, 21);
}
function nowISO() {
	return (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
}
/**
* Generate a deterministic idempotency key for automatic events.
*
* Format: `auto:{projectId}:{taskId}:{type}:{effectiveDueDate}`
*
* Semantics:
*   - Same logical event for same effective schedule cannot be sent twice
*   - If planned_finish changes, the key changes → new event eligible
*   - Manual sends have NO idempotency key (NULL) → always allowed
*
* @param projectId - Project identifier
* @param taskId - Task identifier
* @param communicationType - Type of communication
* @param effectiveDueDate - The planned_finish date at time of evaluation (YYYY-MM-DD)
*/
function generateIdempotencyKey(projectId, taskId, communicationType, effectiveDueDate) {
	return `auto:${projectId}:${taskId}:${communicationType}:${effectiveDueDate}`;
}
/**
* Check if an automatic event has already been sent.
*
* Queries the activity_communications table for an existing record
* with the given idempotency_key.
*
* @param db - D1 database connection
* @param idempotencyKey - The deterministic key to check
* @returns true if a record with this key already exists
*/
async function isAutomaticEventSent(db, idempotencyKey) {
	return await db.prepare(`SELECT 1 FROM activity_communications WHERE idempotency_key = ? LIMIT 1`).bind(idempotencyKey).first() !== null;
}
/**
* Calculate the reminder trigger date for an activity.
*
* Uses subtractWorkingDays to determine when the reminder should fire
* relative to the planned finish date.
*
* Zero-day semantics: reminder_before_due_days = 0 → trigger ON the planned_finish date.
*
* @param db - D1 database connection
* @param calendarId - Working calendar for date calculations
* @param plannedFinish - Activity planned finish date (YYYY-MM-DD)
* @param reminderDaysBefore - Working days before due date to trigger
* @returns The calculated trigger date (YYYY-MM-DD)
*/
async function calculateReminderDate(db, calendarId, plannedFinish, reminderDaysBefore) {
	if (reminderDaysBefore === 0) return {
		success: true,
		data: plannedFinish
	};
	const result = await subtractWorkingDays(db, calendarId, plannedFinish, reminderDaysBefore);
	if (!result.success) return {
		success: false,
		error: result.error
	};
	return {
		success: true,
		data: result.data.end_date
	};
}
/**
* Calculate the escalation trigger date for an activity.
*
* Uses addWorkingDays to determine when the escalation should fire
* relative to the planned finish date.
*
* INVARIANT: Automatic escalation must NEVER occur before the activity is actually
* overdue. An activity is overdue starting the first working day AFTER its
* planned_finish date. The assignee has the entire planned_finish working day
* to complete the activity.
*
* Zero-day semantics:
*   escalation_after_due_days = 0 → first working day AFTER planned_finish
*   escalation_after_due_days = 1 → second working day AFTER planned_finish
*   escalation_after_due_days = N → (N+1) working days AFTER planned_finish
*
* Formula: addWorkingDays(plannedFinish, escalationDaysAfter + 1)
*
* This ensures:
*   - escalation_after_due_days=0 never fires ON the due date
*   - Weekends/holidays after planned_finish are skipped correctly
*   - The assignee always has the full due date to complete the work
*
* @param db - D1 database connection
* @param calendarId - Working calendar for date calculations
* @param plannedFinish - Activity planned finish date (YYYY-MM-DD)
* @param escalationDaysAfter - Working days of grace AFTER the activity becomes overdue
* @returns The calculated trigger date (YYYY-MM-DD)
*/
async function calculateEscalationDate(db, calendarId, plannedFinish, escalationDaysAfter) {
	const result = await addWorkingDays(db, calendarId, plannedFinish, escalationDaysAfter + 1);
	if (!result.success) return {
		success: false,
		error: result.error
	};
	return {
		success: true,
		data: result.data.end_date
	};
}
/**
* Record a communication event (manual or automatic).
*
* This function:
*   - Creates the activity_communications record
*   - Creates activity_communication_recipients records for each TO and CC
*   - For automatic events: checks idempotency first (if already sent → error)
*   - For manual events: always allowed (no idempotency check)
*   - Records timeline event via project-timeline-service
*   - Does NOT send notifications/emails directly (Phase 8.2+ cron integration)
*
* @param db - D1 database connection
* @param companyId - Company isolation scope
* @param input - Communication details and recipients
* @returns The created communication record
*/
async function recordCommunication(db, companyId, input) {
	try {
		if (!input.recipients || input.recipients.length === 0) return {
			success: false,
			error: "At least one recipient is required."
		};
		let idempotencyKey = null;
		if (input.communication_source === "automatic") {
			if (!input.effective_due_date) return {
				success: false,
				error: "Automatic events require an effective_due_date for idempotency."
			};
			idempotencyKey = generateIdempotencyKey(input.project_id, input.task_id, input.communication_type, input.effective_due_date);
			if (await isAutomaticEventSent(db, idempotencyKey)) return {
				success: false,
				error: `Automatic ${input.communication_type} already sent for this task and due date.`
			};
		} else if (input.idempotency_key) idempotencyKey = input.idempotency_key;
		const communicationId = generateId();
		const now = nowISO();
		const sendInApp = input.send_in_app !== false ? 1 : 0;
		const sendEmail = input.send_email === true ? 1 : 0;
		await db.prepare(`INSERT INTO activity_communications
         (id, company_id, project_id, task_id, communication_type, communication_source,
          subject, message, send_in_app, send_email, delivery_status, idempotency_key,
          effective_due_date, sent_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(communicationId, companyId, input.project_id, input.task_id, input.communication_type, input.communication_source, input.subject, input.message, sendInApp, sendEmail, "pending", idempotencyKey, input.effective_due_date || null, input.sent_by, now).run();
		for (const recipient of input.recipients) {
			const recipientId = generateId();
			const channel = recipient.delivery_channel || (sendEmail ? "both" : "in_app");
			const emailStatus = channel === "email" || channel === "both" ? "queued" : null;
			await db.prepare(`INSERT INTO activity_communication_recipients
           (id, communication_id, recipient_user_id, recipient_type, delivery_channel,
            in_app_status, email_status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).bind(recipientId, communicationId, recipient.user_id, recipient.recipient_type, channel, "pending", emailStatus, now).run();
		}
		const eventType = input.communication_type === "reminder" ? "task_status_changed" : input.communication_type === "escalation" ? "task_status_changed" : "task_status_changed";
		await recordTimelineEvent(db, companyId, {
			project_id: input.project_id,
			task_id: input.task_id,
			event_type: eventType,
			event_title: `${input.communication_source === "automatic" ? "Automatic" : "Manual"} ${input.communication_type} sent`,
			event_description: input.subject,
			event_data: {
				communication_id: communicationId,
				communication_type: input.communication_type,
				communication_source: input.communication_source,
				recipient_count: input.recipients.length
			},
			performed_by: input.sent_by
		});
		return {
			success: true,
			data: {
				id: communicationId,
				company_id: companyId,
				project_id: input.project_id,
				task_id: input.task_id,
				communication_type: input.communication_type,
				communication_source: input.communication_source,
				subject: input.subject,
				message: input.message,
				send_in_app: sendInApp,
				send_email: sendEmail,
				delivery_status: "pending",
				idempotency_key: idempotencyKey,
				effective_due_date: input.effective_due_date || null,
				sent_by: input.sent_by,
				created_at: now
			}
		};
	} catch (err) {
		if (err.message?.includes("UNIQUE constraint failed") || err.message?.includes("idempotency_key")) return {
			success: false,
			error: `Duplicate communication detected (idempotency conflict).`
		};
		return {
			success: false,
			error: `Failed to record communication: ${err.message}`
		};
	}
}
/**
* Check if a user can perform a communication action.
*
* Permission rules:
*   - Send Reminder: requires projects.edit or projects.approve
*     (admin, management, business_development, product_development)
*   - Send Update: requires projects.view
*     (any activity participant can send updates)
*   - Escalate: requires projects.edit or projects.approve
*     (operational project users: admin, management, business_development, product_development)
*     Manual escalation is an operational action for proactive risk management.
*     It does NOT require approve-only permission because manual escalation
*     can occur before an activity is overdue (supplier risk, resource shortage, etc.).
*     Automatic escalation rules remain controlled by Phase 8.3.
*
* @param accessType - User's access type from RBAC
* @param communicationType - The type of communication being attempted
* @returns true if the user has permission for this communication type
*/
function canSendCommunication(accessType, communicationType) {
	switch (communicationType) {
		case "reminder": return can(accessType, "projects", "edit") || can(accessType, "projects", "approve");
		case "update": return can(accessType, "projects", "view");
		case "escalation": return can(accessType, "projects", "edit") || can(accessType, "projects", "approve");
		default: return false;
	}
}
//#endregion
export { isAutomaticEventSent as a, generateIdempotencyKey as i, calculateReminderDate as n, recordCommunication as o, canSendCommunication as r, calculateEscalationDate as t };
