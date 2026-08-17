globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import "./rbac_3zVccNoL.mjs";
import { n as countWorkingDays, s as subtractWorkingDays, t as addWorkingDays } from "./calendar-calculation-engine_C1Qa-qCq.mjs";
import { s as recordTimelineEvent } from "./project-timeline-service_CdJDxVMQ.mjs";
import { _ as REMINDER_SCHEDULE, g as ESCALATION_MATRIX, t as dispatch } from "./service_fDMFasG9.mjs";
import { r as sendEmail } from "./email_FUQxCmpw.mjs";
import { env } from "cloudflare:workers";
//#region src/lib/project-instance/activity-communication-service.ts
function generateId$2() {
	const bytes = crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(21));
	return Array.from(bytes).map((b) => b.toString(36)).join("").slice(0, 21);
}
function nowISO$2() {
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
		}
		const communicationId = generateId$2();
		const now = nowISO$2();
		const sendInApp = input.send_in_app !== false ? 1 : 0;
		const sendEmail = input.send_email === true ? 1 : 0;
		await db.prepare(`INSERT INTO activity_communications
         (id, company_id, project_id, task_id, communication_type, communication_source,
          subject, message, send_in_app, send_email, delivery_status, idempotency_key,
          effective_due_date, sent_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(communicationId, companyId, input.project_id, input.task_id, input.communication_type, input.communication_source, input.subject, input.message, sendInApp, sendEmail, "pending", idempotencyKey, input.effective_due_date || null, input.sent_by, now).run();
		for (const recipient of input.recipients) {
			const recipientId = generateId$2();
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
			error: `Duplicate automatic event detected (idempotency conflict).`
		};
		return {
			success: false,
			error: `Failed to record communication: ${err.message}`
		};
	}
}
//#endregion
//#region src/lib/project-instance/activity-reminder-processor.ts
/**
* Activity Reminder Processor — Phase 8.2
*
* Automatic reminder engine for project activities.
* Extends the existing notification cron (processNotificationCron) to process
* project activity reminders using the Phase 8.1 communication foundation.
*
* Architecture:
*   1. Query eligible activities (SQL-level filtering, no N+1)
*   2. Calculate effective reminder dates via Working Calendar Engine
*   3. Check eligibility + current date >= reminder date
*   4. Resolve CURRENT assignee (not template owner)
*   5. Idempotency check via Phase 8.1 deterministic key
*   6. Create Activity Communication record
*   7. Create in-app notification (existing notifications table)
*   8. Queue email (existing email_queue table)
*   9. Update delivery status on communication + recipients
*   10. Record timeline/audit event (via recordCommunication)
*
* Does NOT:
*   - Process escalations (Phase 8.3)
*   - Send emails directly (uses existing email_queue → Brevo processor)
*   - Create a new cron/queue/notification system
*   - Implement manual communication UI (Phase 8.6)
*
* Late Reminder Policy:
*   Reminders are eligible when current_date >= effective_reminder_date.
*   A bounded staleness policy of 14 calendar days prevents ancient reminders
*   from firing after extended outages. This aligns with the maximum practical
*   activity reminder window (reminder_before_due_days is typically 0-7).
*
* Completion Race Handling:
*   Activity status is re-verified at communication creation time.
*   The recordCommunication query validates status inline.
*   Residual race: if activity is completed between re-check and insert
*   (milliseconds), one extra reminder may be sent. This is acceptable
*   and consistent with RFQ reminder behavior.
*
* Reassignment Race Handling:
*   assigned_user_id is re-read immediately before communication creation (step 4h).
*   The batch query in step 1 provides initial filtering; the definitive assignee
*   is determined by a fresh SELECT at step 4h. If reassignment occurs between
*   the batch query and step 4h, the CURRENT assignee receives the reminder.
*   If the current assignee is NULL, the event is NOT consumed (remains retryable).
*   If the current assignee belongs to a different company, the reminder is blocked.
*/
/**
* Maximum calendar days after the effective reminder date that a late reminder
* is still eligible to be sent. Beyond this, the reminder is considered stale.
*
* Rationale: Prevents reminders from firing months later after extended outages.
* 14 days covers reasonable cron outages while avoiding obviously stale alerts.
*
* This does NOT affect the ACTIVITY COMPLETION check — a completed activity
* is never reminded regardless of staleness.
*/
var STALE_REMINDER_CUTOFF_DAYS = 14;
/**
* Maximum candidates processed per cron cycle.
* Prevents runaway processing in very large deployments.
* With 5-minute intervals, remaining candidates will be picked up next cycle.
*/
var MAX_CANDIDATES_PER_CYCLE$1 = 500;
function generateId$1() {
	const bytes = crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(21));
	return Array.from(bytes).map((b) => b.toString(36)).join("").slice(0, 21);
}
function nowISO$1() {
	return (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
}
/**
* Get current IST date as YYYY-MM-DD.
* The cron worker runs on UTC; business dates are IST (UTC+5:30).
*/
function getCurrentBusinessDate$1() {
	return new Date((/* @__PURE__ */ new Date()).getTime() + 5.5 * 60 * 60 * 1e3).toISOString().slice(0, 10);
}
/**
* Calculate the difference in calendar days between two YYYY-MM-DD strings.
* Returns (dateA - dateB) in days.
*/
function daysDifference(dateA, dateB) {
	const a = /* @__PURE__ */ new Date(dateA + "T00:00:00Z");
	const b = /* @__PURE__ */ new Date(dateB + "T00:00:00Z");
	return Math.floor((a.getTime() - b.getTime()) / 864e5);
}
/**
* Process project activity reminders.
*
* Called by the existing cron handler within isolated error handling.
* Scans eligible activities, calculates reminder dates using project working
* calendars, and creates communications for those that are due.
*
* @param db - D1 database connection
* @returns Processing summary for observability
*/
async function processProjectActivityReminders(db) {
	const result = {
		scanned: 0,
		eligible: 0,
		created: 0,
		deduplicated: 0,
		skipped: 0,
		missing_assignee: 0,
		calendar_failed: 0,
		communication_failed: 0,
		notification_failed: 0,
		email_queue_failed: 0
	};
	const currentDate = getCurrentBusinessDate$1();
	const candidates = await queryReminderCandidates(db);
	result.scanned = candidates.length;
	if (candidates.length === 0) return result;
	const userMap = await batchLoadUsers$1(db, [...new Set(candidates.filter((c) => c.assigned_user_id !== null).map((c) => c.assigned_user_id))]);
	const calendarCache = /* @__PURE__ */ new Map();
	for (const candidate of candidates) try {
		if (!candidate.assigned_user_id) {
			result.missing_assignee++;
			continue;
		}
		const user = userMap.get(candidate.assigned_user_id);
		if (!user) {
			result.missing_assignee++;
			continue;
		}
		if (user.company_id !== candidate.company_id) {
			result.skipped++;
			continue;
		}
		if (candidate.is_milestone === 1 || candidate.estimated_duration_days === 0) {
			if (await db.prepare(`SELECT 1 FROM project_tasks WHERE parent_task_id = ? AND company_id = ? LIMIT 1`).bind(candidate.task_id, candidate.company_id).first() && (candidate.is_milestone === 1 || candidate.estimated_duration_days === 0)) {
				result.skipped++;
				continue;
			}
		}
		const cacheKey = `${candidate.calendar_id}:${candidate.planned_finish}:${candidate.reminder_before_due_days}`;
		let effectiveReminderDate;
		if (calendarCache.has(cacheKey)) effectiveReminderDate = calendarCache.get(cacheKey);
		else {
			const calcResult = await calculateReminderDate(db, candidate.calendar_id, candidate.planned_finish, candidate.reminder_before_due_days);
			if (!calcResult.success) {
				calendarCache.set(cacheKey, null);
				result.calendar_failed++;
				continue;
			}
			effectiveReminderDate = calcResult.data;
			calendarCache.set(cacheKey, effectiveReminderDate);
		}
		if (!effectiveReminderDate) {
			result.calendar_failed++;
			continue;
		}
		if (currentDate < effectiveReminderDate) {
			result.skipped++;
			continue;
		}
		if (daysDifference(currentDate, effectiveReminderDate) > STALE_REMINDER_CUTOFF_DAYS) {
			result.skipped++;
			continue;
		}
		result.eligible++;
		if (await isAutomaticEventSent(db, generateIdempotencyKey(candidate.project_id, candidate.task_id, "reminder", candidate.planned_finish))) {
			result.deduplicated++;
			continue;
		}
		const freshState = await db.prepare(`SELECT status, assigned_user_id FROM project_tasks WHERE id = ? AND company_id = ?`).bind(candidate.task_id, candidate.company_id).first();
		if (!freshState || freshState.status === "completed" || freshState.status === "skipped") {
			result.skipped++;
			continue;
		}
		const currentAssignedUserId = freshState.assigned_user_id;
		if (!currentAssignedUserId) {
			result.missing_assignee++;
			continue;
		}
		let currentUser = userMap.get(currentAssignedUserId);
		if (!currentUser) {
			const freshUserRow = await db.prepare(`SELECT id, email, first_name || ' ' || last_name AS name, company_id
           FROM users WHERE id = ? AND is_active = 1`).bind(currentAssignedUserId).first();
			if (!freshUserRow) {
				result.missing_assignee++;
				continue;
			}
			currentUser = freshUserRow;
			userMap.set(currentAssignedUserId, currentUser);
		}
		if (currentUser.company_id !== candidate.company_id) {
			result.skipped++;
			continue;
		}
		const subject = `Activity Reminder: ${candidate.task_name} — ${candidate.project_name}`;
		const message = buildReminderMessage(candidate, currentDate);
		const commInput = {
			project_id: candidate.project_id,
			task_id: candidate.task_id,
			communication_type: "reminder",
			communication_source: "automatic",
			subject,
			message,
			send_in_app: true,
			send_email: true,
			recipients: [{
				user_id: currentAssignedUserId,
				recipient_type: "to",
				delivery_channel: "both"
			}],
			effective_due_date: candidate.planned_finish,
			sent_by: "system"
		};
		const commResult = await recordCommunication(db, candidate.company_id, commInput);
		if (!commResult.success) {
			if (commResult.error?.includes("already sent") || commResult.error?.includes("idempotency")) result.deduplicated++;
			else result.communication_failed++;
			continue;
		}
		const notifSuccess = await createInAppNotification$1(db, candidate.company_id, candidate.project_id, candidate.task_id, currentAssignedUserId, candidate.task_name, candidate.planned_finish);
		if (!notifSuccess) {
			result.notification_failed++;
			await updateRecipientStatus$1(db, commResult.data.id, currentAssignedUserId, "in_app", "failed");
		} else await updateRecipientStatus$1(db, commResult.data.id, currentAssignedUserId, "in_app", "created");
		const emailSuccess = await queueReminderEmail(db, candidate.company_id, candidate.project_id, currentUser.email, subject, buildReminderEmailHtml(candidate, currentUser.name, currentDate));
		if (!emailSuccess) {
			result.email_queue_failed++;
			await updateRecipientStatus$1(db, commResult.data.id, currentAssignedUserId, "email", "failed");
		}
		const sendInApp = commInput.send_in_app;
		const sendEmailChannel = commInput.send_email;
		let deliveryStatus;
		if (!notifSuccess && !emailSuccess) deliveryStatus = "failed";
		else if (sendInApp && sendEmailChannel) if (notifSuccess && emailSuccess) deliveryStatus = "pending";
		else deliveryStatus = "partial";
		else if (sendInApp && !sendEmailChannel) deliveryStatus = notifSuccess ? "delivered" : "failed";
		else deliveryStatus = emailSuccess ? "pending" : "failed";
		await db.prepare(`UPDATE activity_communications SET delivery_status = ? WHERE id = ?`).bind(deliveryStatus, commResult.data.id).run();
		result.created++;
	} catch (err) {
		result.communication_failed++;
		console.error(`[ActivityReminder] Failed processing task ${candidate.task_id}: ${err.message}`);
	}
	return result;
}
/**
* Query all potentially eligible reminder candidates.
*
* Aggressive SQL-level filtering:
*   - notify_assignee = 1
*   - reminder_before_due_days IS NOT NULL
*   - planned_finish IS NOT NULL
*   - status NOT IN ('completed', 'skipped')
*   - Joins projects for calendar_id
*   - Limits to MAX_CANDIDATES_PER_CYCLE
*
* Uses the partial index idx_project_tasks_reminder for efficient scan.
*/
async function queryReminderCandidates(db) {
	return (await db.prepare(`
    SELECT
      pt.id AS task_id,
      pt.task_name,
      pt.task_code,
      pt.project_id,
      p.project_name,
      p.project_number,
      pt.company_id,
      p.calendar_id,
      pt.status,
      pt.planned_finish,
      pt.reminder_before_due_days,
      pt.assigned_user_id,
      pt.progress_percentage,
      pt.is_milestone,
      pt.estimated_duration_days
    FROM project_tasks pt
    JOIN projects p ON pt.project_id = p.id AND pt.company_id = p.company_id
    WHERE pt.notify_assignee = 1
      AND pt.reminder_before_due_days IS NOT NULL
      AND pt.planned_finish IS NOT NULL
      AND pt.status NOT IN ('completed', 'skipped')
      AND p.status IN ('planning', 'active')
    ORDER BY pt.planned_finish ASC
    LIMIT ?
  `).bind(MAX_CANDIDATES_PER_CYCLE$1).all()).results || [];
}
/**
* Load user details in batch to avoid N+1 queries.
* SQLite/D1 does not support IN with binding arrays, so we build a safe query.
*/
async function batchLoadUsers$1(db, userIds) {
	const map = /* @__PURE__ */ new Map();
	if (userIds.length === 0) return map;
	const BATCH_SIZE = 50;
	for (let i = 0; i < userIds.length; i += BATCH_SIZE) {
		const batch = userIds.slice(i, i + BATCH_SIZE);
		const placeholders = batch.map(() => "?").join(",");
		const rows = await db.prepare(`SELECT id, email, first_name || ' ' || last_name AS name, company_id
       FROM users WHERE id IN (${placeholders}) AND is_active = 1`).bind(...batch).all();
		for (const row of rows.results || []) map.set(row.id, row);
	}
	return map;
}
/**
* Create an in-app notification using the EXISTING notifications table.
*
* Uses the same table structure as the RFQ notification system.
* Notification type: 'project_activity_due_reminder'
* Links to the project activities workspace.
*/
async function createInAppNotification$1(db, companyId, projectId, taskId, userId, taskName, plannedFinish) {
	try {
		const notifId = generateId$1();
		const title = "Activity Reminder";
		const message = `${taskName} is due on ${formatDisplayDate$1(plannedFinish)}.`;
		const link = `/workspace/projects/${projectId}#activities`;
		await db.prepare(`INSERT INTO notifications (id, company_id, user_id, project_id, type, title, message, link, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`).bind(notifId, companyId, userId, projectId, "project_activity_due_reminder", title, message, link, nowISO$1()).run();
		return true;
	} catch (err) {
		console.error(`[ActivityReminder] In-app notification failed for task ${taskId}: ${err.message}`);
		return false;
	}
}
/**
* Queue a reminder email using the EXISTING email_queue table.
*
* Does NOT send directly via Brevo — the existing processEmailQueue() in
* the cron handles actual delivery. This is consistent with RFQ notifications.
*/
async function queueReminderEmail(db, companyId, projectId, recipientEmail, subject, bodyHtml) {
	try {
		const emailId = generateId$1();
		await db.prepare(`INSERT INTO email_queue (id, company_id, rfq_id, recipient_email, email_type, subject, body_html, status, retry_count, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?)`).bind(emailId, companyId, null, recipientEmail, "project_activity_due_reminder", subject, bodyHtml, nowISO$1()).run();
		return true;
	} catch (err) {
		console.error(`[ActivityReminder] Email queue failed for ${recipientEmail}: ${err.message}`);
		return false;
	}
}
/**
* Update per-recipient delivery status for a specific channel.
*/
async function updateRecipientStatus$1(db, communicationId, userId, channel, status) {
	try {
		const column = channel === "in_app" ? "in_app_status" : "email_status";
		await db.prepare(`UPDATE activity_communication_recipients SET ${column} = ?
       WHERE communication_id = ? AND recipient_user_id = ?`).bind(status, communicationId, userId).run();
	} catch {}
}
/**
* Build the reminder message body (plain text for communication record).
*/
function buildReminderMessage(candidate, currentDate) {
	const lines = [];
	lines.push(`${candidate.task_name} is planned to finish on ${formatDisplayDate$1(candidate.planned_finish)}.`);
	lines.push("");
	lines.push("Please review the activity and update its status/progress.");
	lines.push("");
	lines.push(`Project: ${candidate.project_name} (${candidate.project_number})`);
	lines.push(`Activity: ${candidate.task_name}`);
	lines.push(`Planned Finish: ${formatDisplayDate$1(candidate.planned_finish)}`);
	lines.push(`Current Status: ${formatStatus$1(candidate.status)}`);
	lines.push(`Progress: ${candidate.progress_percentage}%`);
	return lines.join("\n");
}
/**
* Build a simple HTML email body for the reminder.
* Phase 8.4 will implement polished Brevo templates.
* This provides a functional default for 8.2.
*/
function buildReminderEmailHtml(candidate, recipientName, currentDate) {
	return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f4f4f5;color:#18181b">
<div style="max-width:600px;margin:0 auto;padding:32px 16px">
  <div style="background:#fff;border-radius:12px;border:1px solid #e4e4e7;padding:32px">
    <h1 style="font-size:20px;margin:0 0 8px;color:#18181b">Activity Reminder</h1>
    <p style="color:#71717a;font-size:14px;margin:0 0 24px">Hi ${escHtml$1(recipientName)},</p>
    <p style="font-size:14px;line-height:1.6;margin:0 0 20px"><strong>${escHtml$1(candidate.task_name)}</strong> is planned to finish on <strong>${formatDisplayDate$1(candidate.planned_finish)}</strong>.</p>
    <p style="font-size:14px;line-height:1.6;margin:0 0 24px">Please review the activity and update its status or progress.</p>
    <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:24px">
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Project</td><td style="padding:10px 0;font-weight:500">${escHtml$1(candidate.project_name)} (${escHtml$1(candidate.project_number)})</td></tr>
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Activity</td><td style="padding:10px 0">${escHtml$1(candidate.task_name)}</td></tr>
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Planned Finish</td><td style="padding:10px 0">${formatDisplayDate$1(candidate.planned_finish)}</td></tr>
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Status</td><td style="padding:10px 0">${formatStatus$1(candidate.status)}</td></tr>
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Progress</td><td style="padding:10px 0">${candidate.progress_percentage}%</td></tr>
    </table>
    <a href="https://mfgcal.com/workspace/projects/${candidate.project_id}#activities" style="display:inline-block;padding:12px 24px;background:#6366f1;color:#fff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:500">View Activity</a>
  </div>
  <p style="text-align:center;font-size:12px;color:#a1a1aa;margin:16px 0 0">Sent by <a href="https://mfgcal.com" style="color:#6366f1;text-decoration:none">MfgCal</a></p>
</div></body></html>`;
}
/**
* Format a YYYY-MM-DD date for display.
*/
function formatDisplayDate$1(dateStr) {
	try {
		const [year, month, day] = dateStr.split("-").map(Number);
		return `${day} ${[
			"Jan",
			"Feb",
			"Mar",
			"Apr",
			"May",
			"Jun",
			"Jul",
			"Aug",
			"Sep",
			"Oct",
			"Nov",
			"Dec"
		][month - 1]} ${year}`;
	} catch {
		return dateStr;
	}
}
/**
* Format status code for display.
*/
function formatStatus$1(status) {
	return status.split("_").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}
/**
* Escape HTML characters for safe email rendering.
*/
function escHtml$1(str) {
	return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
//#endregion
//#region src/lib/project-instance/activity-escalation-processor.ts
/**
* Activity Escalation Processor — Phase 8.3
*
* Automatic escalation engine for overdue project activities.
* Extends the existing notification cron (processNotificationCron) to process
* project activity escalations using the Phase 8.1 communication foundation.
*
* Architecture:
*   1. Query eligible activities (SQL-level filtering, no N+1)
*   2. Calculate effective escalation dates via Working Calendar Engine
*   3. Check eligibility + current date >= escalation date
*   4. Verify activity is ACTUALLY OVERDUE (defensive invariant)
*   5. Re-read CURRENT activity state/ownership (fresh-state race protection)
*   6. Resolve recipients: Current Assignee + Department Primary Owner
*   7. Deduplicate recipients by canonical user identity
*   8. Idempotency check via Phase 8.1 deterministic key
*   9. Create Activity Communication record
*   10. Create in-app notification per unique recipient
*   11. Queue email per unique recipient (existing email_queue)
*   12. Update delivery status on communication + recipients
*   13. Record timeline/audit event (via recordCommunication)
*
* Does NOT:
*   - Process reminders (Phase 8.2)
*   - Implement management escalation ladders
*   - Implement manual escalation UI (Phase 8.6)
*   - Send emails directly (uses existing email_queue → Brevo processor)
*   - Create a new cron/queue/notification system
*   - Use a stale escalation cutoff (unlike reminders)
*
* Late Escalation Policy:
*   Unlike reminders (14-day stale cutoff), escalations have NO stale cutoff.
*   An overdue activity remains escalation-eligible until completed/skipped.
*   Historical activities are safe because they have NULL notify_assignee configs
*   (never eligible). Idempotency ensures at most ONE escalation per schedule event.
*
* Recipient Policy:
*   - Current Activity Assignee (TO)
*   - Responsible Department's Project Team Primary Owner (CC)
*   - Deduplicated when same user holds both roles
*   - Partial availability handled (one missing does not block the other)
*   - Both missing → event NOT consumed (retryable)
*
* Overdue Invariant:
*   AUTOMATIC ESCALATION MUST NEVER BE SENT BEFORE THE ACTIVITY IS ACTUALLY OVERDUE.
*   Defensive check: currentBusinessDate > planned_finish (strictly after).
*/
/**
* Maximum candidates processed per cron cycle.
* Prevents runaway processing in very large deployments.
* With 5-minute intervals, remaining candidates will be picked up next cycle.
*/
var MAX_CANDIDATES_PER_CYCLE = 500;
function generateId() {
	const bytes = crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(21));
	return Array.from(bytes).map((b) => b.toString(36)).join("").slice(0, 21);
}
function nowISO() {
	return (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
}
/**
* Get current IST date as YYYY-MM-DD.
* The cron worker runs on UTC; business dates are IST (UTC+5:30).
*/
function getCurrentBusinessDate() {
	return new Date((/* @__PURE__ */ new Date()).getTime() + 5.5 * 60 * 60 * 1e3).toISOString().slice(0, 10);
}
/**
* Format a YYYY-MM-DD date for display.
*/
function formatDisplayDate(dateStr) {
	try {
		const [year, month, day] = dateStr.split("-").map(Number);
		return `${day} ${[
			"Jan",
			"Feb",
			"Mar",
			"Apr",
			"May",
			"Jun",
			"Jul",
			"Aug",
			"Sep",
			"Oct",
			"Nov",
			"Dec"
		][month - 1]} ${year}`;
	} catch {
		return dateStr;
	}
}
/**
* Format status code for display.
*/
function formatStatus(status) {
	return status.split("_").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}
/**
* Escape HTML characters for safe email rendering.
*/
function escHtml(str) {
	return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
/**
* Process project activity escalations.
*
* Called by the existing cron handler within isolated error handling.
* Scans eligible overdue activities, calculates escalation dates using project
* working calendars, and creates communications for those that are due.
*
* @param db - D1 database connection
* @returns Processing summary for observability
*/
async function processProjectActivityEscalations(db) {
	const result = {
		scanned: 0,
		eligible: 0,
		created: 0,
		deduplicated: 0,
		skipped: 0,
		missing_assignee: 0,
		missing_department: 0,
		missing_team_mapping: 0,
		missing_primary_owner: 0,
		no_valid_recipients: 0,
		created_with_partial_recipients: 0,
		calendar_failed: 0,
		communication_failed: 0,
		notification_failed: 0,
		email_queue_failed: 0
	};
	const currentDate = getCurrentBusinessDate();
	const candidates = await queryEscalationCandidates(db);
	result.scanned = candidates.length;
	if (candidates.length === 0) return result;
	const userMap = await batchLoadUsers(db, [...new Set(candidates.filter((c) => c.assigned_user_id !== null).map((c) => c.assigned_user_id))]);
	const calendarCache = /* @__PURE__ */ new Map();
	for (const candidate of candidates) try {
		if (currentDate <= candidate.planned_finish) {
			result.skipped++;
			continue;
		}
		if (candidate.is_milestone === 1 || candidate.estimated_duration_days === 0) {
			if (await db.prepare(`SELECT 1 FROM project_tasks WHERE parent_task_id = ? AND company_id = ? LIMIT 1`).bind(candidate.task_id, candidate.company_id).first() && (candidate.is_milestone === 1 || candidate.estimated_duration_days === 0)) {
				result.skipped++;
				continue;
			}
		}
		const cacheKey = `${candidate.calendar_id}:${candidate.planned_finish}:${candidate.escalation_after_due_days}`;
		let effectiveEscalationDate;
		if (calendarCache.has(cacheKey)) effectiveEscalationDate = calendarCache.get(cacheKey);
		else {
			const calcResult = await calculateEscalationDate(db, candidate.calendar_id, candidate.planned_finish, candidate.escalation_after_due_days);
			if (!calcResult.success) {
				calendarCache.set(cacheKey, null);
				result.calendar_failed++;
				continue;
			}
			effectiveEscalationDate = calcResult.data;
			calendarCache.set(cacheKey, effectiveEscalationDate);
		}
		if (!effectiveEscalationDate) {
			result.calendar_failed++;
			continue;
		}
		if (currentDate < effectiveEscalationDate) {
			result.skipped++;
			continue;
		}
		result.eligible++;
		if (await isAutomaticEventSent(db, generateIdempotencyKey(candidate.project_id, candidate.task_id, "escalation", candidate.planned_finish))) {
			result.deduplicated++;
			continue;
		}
		const freshState = await db.prepare(`SELECT status, assigned_user_id, assigned_department_id, planned_finish, progress_percentage
         FROM project_tasks WHERE id = ? AND company_id = ?`).bind(candidate.task_id, candidate.company_id).first();
		if (!freshState) {
			result.skipped++;
			continue;
		}
		if (freshState.status === "completed" || freshState.status === "skipped") {
			result.skipped++;
			continue;
		}
		if (freshState.planned_finish !== candidate.planned_finish) {
			result.skipped++;
			continue;
		}
		const recipients = await resolveEscalationRecipients(db, candidate.company_id, candidate.project_id, freshState.assigned_user_id, freshState.assigned_department_id, userMap, result);
		if (recipients.length === 0) {
			result.no_valid_recipients++;
			continue;
		}
		const overdueWorkingDays = await calculateOverdueWorkingDays(db, candidate.calendar_id, candidate.planned_finish, currentDate);
		const subject = `Activity Escalation: ${candidate.task_name} — ${candidate.project_name}`;
		const message = buildEscalationMessage(candidate, freshState, currentDate, overdueWorkingDays);
		const recipientInputs = recipients.map((r) => ({
			user_id: r.user_id,
			recipient_type: r.role === "assignee" ? "to" : "cc",
			delivery_channel: "both"
		}));
		const hasAssignee = recipients.some((r) => r.role === "assignee");
		const hasDeptOwner = recipients.some((r) => r.role === "department_owner");
		const isPartialRecipients = !hasAssignee || !hasDeptOwner;
		const commInput = {
			project_id: candidate.project_id,
			task_id: candidate.task_id,
			communication_type: "escalation",
			communication_source: "automatic",
			subject,
			message,
			send_in_app: true,
			send_email: true,
			recipients: recipientInputs,
			effective_due_date: candidate.planned_finish,
			sent_by: "system"
		};
		const commResult = await recordCommunication(db, candidate.company_id, commInput);
		if (!commResult.success) {
			if (commResult.error?.includes("already sent") || commResult.error?.includes("idempotency")) result.deduplicated++;
			else result.communication_failed++;
			continue;
		}
		let allNotifSuccess = true;
		let allEmailSuccess = true;
		let anyNotifSuccess = false;
		let anyEmailSuccess = false;
		for (const recipient of recipients) {
			if (!await createInAppNotification(db, candidate.company_id, candidate.project_id, candidate.task_id, recipient.user_id, candidate.task_name, candidate.planned_finish, overdueWorkingDays)) {
				allNotifSuccess = false;
				result.notification_failed++;
				await updateRecipientStatus(db, commResult.data.id, recipient.user_id, "in_app", "failed");
			} else {
				anyNotifSuccess = true;
				await updateRecipientStatus(db, commResult.data.id, recipient.user_id, "in_app", "created");
			}
			if (!await queueEscalationEmail(db, candidate.company_id, candidate.project_id, recipient.user.email, subject, buildEscalationEmailHtml(candidate, freshState, recipient.user.name, currentDate, overdueWorkingDays))) {
				allEmailSuccess = false;
				result.email_queue_failed++;
				await updateRecipientStatus(db, commResult.data.id, recipient.user_id, "email", "failed");
			} else anyEmailSuccess = true;
		}
		let deliveryStatus;
		const anyChannelSucceeded = anyNotifSuccess || anyEmailSuccess;
		if (!anyNotifSuccess && !anyEmailSuccess) deliveryStatus = "failed";
		else if (anyNotifSuccess && anyEmailSuccess && allNotifSuccess && allEmailSuccess) deliveryStatus = "pending";
		else if (anyChannelSucceeded) deliveryStatus = "partial";
		else deliveryStatus = "failed";
		await db.prepare(`UPDATE activity_communications SET delivery_status = ? WHERE id = ?`).bind(deliveryStatus, commResult.data.id).run();
		result.created++;
		if (isPartialRecipients) result.created_with_partial_recipients++;
	} catch (err) {
		result.communication_failed++;
		console.error(`[ActivityEscalation] Failed processing task ${candidate.task_id}: ${err.message}`);
	}
	return result;
}
/**
* Query all potentially eligible escalation candidates.
*
* Aggressive SQL-level filtering:
*   - notify_assignee = 1 (master toggle for automatic communications)
*   - escalation_after_due_days IS NOT NULL
*   - planned_finish IS NOT NULL
*   - planned_finish < current date (only overdue activities)
*   - status NOT IN ('completed', 'skipped') — terminal statuses excluded
*   - Joins projects for calendar_id and project details
*   - Only active/planning projects (not on_hold, completed, cancelled, archived)
*   - Limits to MAX_CANDIDATES_PER_CYCLE
*/
async function queryEscalationCandidates(db) {
	const currentDate = getCurrentBusinessDate();
	return (await db.prepare(`
    SELECT
      pt.id AS task_id,
      pt.task_name,
      pt.task_code,
      pt.project_id,
      p.project_name,
      p.project_number,
      pt.company_id,
      p.calendar_id,
      pt.status,
      pt.planned_finish,
      pt.escalation_after_due_days,
      pt.assigned_user_id,
      pt.assigned_department_id,
      pt.progress_percentage,
      pt.is_milestone,
      pt.estimated_duration_days
    FROM project_tasks pt
    JOIN projects p ON pt.project_id = p.id AND pt.company_id = p.company_id
    WHERE pt.notify_assignee = 1
      AND pt.escalation_after_due_days IS NOT NULL
      AND pt.planned_finish IS NOT NULL
      AND pt.planned_finish < ?
      AND pt.status NOT IN ('completed', 'skipped')
      AND p.status IN ('planning', 'active')
    ORDER BY pt.planned_finish ASC
    LIMIT ?
  `).bind(currentDate, MAX_CANDIDATES_PER_CYCLE).all()).results || [];
}
/**
* Resolve escalation recipients: current assignee + department primary owner.
*
* Handles all partial-availability cases:
*   - Both present: deduplicate if same user
*   - Assignee only: still valid (send to assignee)
*   - Primary owner only: still valid (unassigned overdue = important)
*   - Neither present: return empty (event NOT consumed)
*
* Validates:
*   - User belongs to correct company
*   - User is active
*   - Team mapping belongs to correct project and company
*/
async function resolveEscalationRecipients(db, companyId, projectId, assignedUserId, assignedDepartmentId, userMap, result) {
	const recipients = [];
	const seenUserIds = /* @__PURE__ */ new Set();
	if (assignedUserId) {
		let user = userMap.get(assignedUserId);
		if (!user) {
			const freshUser = await db.prepare(`SELECT id, email, first_name || ' ' || last_name AS name, company_id
         FROM users WHERE id = ? AND is_active = 1`).bind(assignedUserId).first();
			if (freshUser) {
				user = freshUser;
				userMap.set(assignedUserId, user);
			}
		}
		if (user && user.company_id === companyId) {
			recipients.push({
				user_id: user.id,
				role: "assignee",
				user
			});
			seenUserIds.add(user.id);
		} else result.missing_assignee++;
	} else result.missing_assignee++;
	if (assignedDepartmentId) {
		const mapping = await db.prepare(`SELECT primary_owner_id FROM project_team_mappings
       WHERE project_id = ? AND department_id = ? AND company_id = ?`).bind(projectId, assignedDepartmentId, companyId).first();
		if (!mapping) result.missing_team_mapping++;
		else if (!mapping.primary_owner_id) result.missing_primary_owner++;
		else if (!seenUserIds.has(mapping.primary_owner_id)) {
			let ownerUser = userMap.get(mapping.primary_owner_id);
			if (!ownerUser) {
				const freshOwner = await db.prepare(`SELECT id, email, first_name || ' ' || last_name AS name, company_id
             FROM users WHERE id = ? AND is_active = 1`).bind(mapping.primary_owner_id).first();
				if (freshOwner) {
					ownerUser = freshOwner;
					userMap.set(mapping.primary_owner_id, ownerUser);
				}
			}
			if (ownerUser && ownerUser.company_id === companyId) {
				recipients.push({
					user_id: ownerUser.id,
					role: "department_owner",
					user: ownerUser
				});
				seenUserIds.add(ownerUser.id);
			} else result.missing_primary_owner++;
		}
	} else result.missing_department++;
	return recipients;
}
/**
* Calculate overdue working days between planned_finish and current date.
* Uses the Project Working Calendar for accuracy.
*
* Returns the count of working days the activity is overdue.
* If calculation fails, returns 0 (non-critical display field).
*/
async function calculateOverdueWorkingDays(db, calendarId, plannedFinish, currentDate) {
	try {
		const result = await countWorkingDays(db, calendarId, plannedFinish, currentDate);
		if (!result.success || !result.data) return 0;
		return Math.max(0, result.data.working_days - 1);
	} catch {
		return 0;
	}
}
/**
* Load user details in batch to avoid N+1 queries.
*/
async function batchLoadUsers(db, userIds) {
	const map = /* @__PURE__ */ new Map();
	if (userIds.length === 0) return map;
	const BATCH_SIZE = 50;
	for (let i = 0; i < userIds.length; i += BATCH_SIZE) {
		const batch = userIds.slice(i, i + BATCH_SIZE);
		const placeholders = batch.map(() => "?").join(",");
		const rows = await db.prepare(`SELECT id, email, first_name || ' ' || last_name AS name, company_id
       FROM users WHERE id IN (${placeholders}) AND is_active = 1`).bind(...batch).all();
		for (const row of rows.results || []) map.set(row.id, row);
	}
	return map;
}
/**
* Create an in-app notification for an escalation recipient.
*
* Uses the EXISTING notifications table with the same structure as Phase 8.2.
* Notification type: 'project_activity_escalated'
* Links to the project activities workspace.
*/
async function createInAppNotification(db, companyId, projectId, taskId, userId, taskName, plannedFinish, overdueWorkingDays) {
	try {
		const notifId = generateId();
		const title = "Activity Escalation";
		const message = `${taskName} is overdue${overdueWorkingDays > 0 ? ` by ${overdueWorkingDays} working day${overdueWorkingDays > 1 ? "s" : ""}` : ""} and requires attention.`;
		const link = `/workspace/projects/${projectId}#activities`;
		await db.prepare(`INSERT INTO notifications (id, company_id, user_id, project_id, type, title, message, link, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`).bind(notifId, companyId, userId, projectId, "project_activity_escalated", title, message, link, nowISO()).run();
		return true;
	} catch (err) {
		console.error(`[ActivityEscalation] In-app notification failed for task ${taskId}, user ${userId}: ${err.message}`);
		return false;
	}
}
/**
* Queue an escalation email using the EXISTING email_queue table.
*
* Does NOT send directly via Brevo — the existing processEmailQueue() in
* the cron handles actual delivery. Consistent with Phase 8.2.
*/
async function queueEscalationEmail(db, companyId, projectId, recipientEmail, subject, bodyHtml) {
	try {
		const emailId = generateId();
		await db.prepare(`INSERT INTO email_queue (id, company_id, rfq_id, recipient_email, email_type, subject, body_html, status, retry_count, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?)`).bind(emailId, companyId, null, recipientEmail, "project_activity_escalated", subject, bodyHtml, nowISO()).run();
		return true;
	} catch (err) {
		console.error(`[ActivityEscalation] Email queue failed for ${recipientEmail}: ${err.message}`);
		return false;
	}
}
/**
* Update per-recipient delivery status for a specific channel.
*/
async function updateRecipientStatus(db, communicationId, userId, channel, status) {
	try {
		const column = channel === "in_app" ? "in_app_status" : "email_status";
		await db.prepare(`UPDATE activity_communication_recipients SET ${column} = ?
       WHERE communication_id = ? AND recipient_user_id = ?`).bind(status, communicationId, userId).run();
	} catch {}
}
/**
* Build the escalation message body (plain text for communication record).
*/
function buildEscalationMessage(candidate, freshState, currentDate, overdueWorkingDays) {
	const lines = [];
	lines.push(`${candidate.task_name} is overdue and requires attention.`);
	lines.push("");
	lines.push(`Project: ${candidate.project_name} (${candidate.project_number})`);
	lines.push(`Activity: ${candidate.task_name}`);
	lines.push(`Planned Finish: ${formatDisplayDate(candidate.planned_finish)}`);
	lines.push(`Current Status: ${formatStatus(freshState.status)}`);
	lines.push(`Progress: ${freshState.progress_percentage}%`);
	if (overdueWorkingDays > 0) lines.push(`Overdue: ${overdueWorkingDays} working day${overdueWorkingDays > 1 ? "s" : ""}`);
	lines.push("");
	lines.push("This activity requires immediate attention.");
	return lines.join("\n");
}
/**
* Build a simple HTML email body for the escalation.
* Phase 8.4 will implement polished Brevo templates.
* This provides a functional default for 8.3.
*/
function buildEscalationEmailHtml(candidate, freshState, recipientName, currentDate, overdueWorkingDays) {
	const overdueText = overdueWorkingDays > 0 ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Overdue</td><td style="padding:10px 0;font-weight:500;color:#dc2626">${overdueWorkingDays} working day${overdueWorkingDays > 1 ? "s" : ""}</td></tr>` : "";
	return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f4f4f5;color:#18181b">
<div style="max-width:600px;margin:0 auto;padding:32px 16px">
  <div style="background:#fff;border-radius:12px;border:1px solid #fecaca;padding:32px">
    <h1 style="font-size:20px;margin:0 0 8px;color:#dc2626">Activity Escalation</h1>
    <p style="color:#71717a;font-size:14px;margin:0 0 24px">Hi ${escHtml(recipientName)},</p>
    <p style="font-size:14px;line-height:1.6;margin:0 0 20px"><strong>${escHtml(candidate.task_name)}</strong> is overdue and requires attention.</p>
    <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:24px">
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Project</td><td style="padding:10px 0;font-weight:500">${escHtml(candidate.project_name)} (${escHtml(candidate.project_number)})</td></tr>
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Activity</td><td style="padding:10px 0">${escHtml(candidate.task_name)}</td></tr>
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Planned Finish</td><td style="padding:10px 0">${formatDisplayDate(candidate.planned_finish)}</td></tr>
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Status</td><td style="padding:10px 0">${formatStatus(freshState.status)}</td></tr>
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Progress</td><td style="padding:10px 0">${freshState.progress_percentage}%</td></tr>
      ${overdueText}
    </table>
    <a href="https://mfgcal.com/workspace/projects/${candidate.project_id}#activities" style="display:inline-block;padding:12px 24px;background:#dc2626;color:#fff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:500">View Activity</a>
  </div>
  <p style="text-align:center;font-size:12px;color:#a1a1aa;margin:16px 0 0">Sent by <a href="https://mfgcal.com" style="color:#6366f1;text-decoration:none">MfgCal</a></p>
</div></body></html>`;
}
//#endregion
//#region src/lib/notifications/cron.ts
/**
* Reminder & Escalation Cron Worker
* Runs every 5 minutes: processes reminders, overdue checks, escalations, email queue.
*
* Phase 8.2: Added processProjectActivityReminders with isolated error handling.
* Phase 8.3: Added processProjectActivityEscalations with isolated error handling.
* Each job runs in its own try/catch — failure in one job does NOT prevent others.
*/
async function processNotificationCron(env) {
	const db = env.DB;
	let reminders = 0;
	let escalations = 0;
	let projectActivityReminders = null;
	let projectActivityEscalations = null;
	try {
		reminders = await processReminders(db, env);
	} catch (err) {
		console.error(`[Cron] RFQ reminders failed: ${err.message}`);
	}
	try {
		escalations = await processEscalations(db, env);
	} catch (err) {
		console.error(`[Cron] RFQ escalations failed: ${err.message}`);
	}
	try {
		await processRfqOverdue(db, env);
	} catch (err) {
		console.error(`[Cron] RFQ overdue check failed: ${err.message}`);
	}
	try {
		projectActivityReminders = await processProjectActivityReminders(db);
		console.log(`[Cron] Project activity reminders: scanned=${projectActivityReminders.scanned} eligible=${projectActivityReminders.eligible} created=${projectActivityReminders.created} deduplicated=${projectActivityReminders.deduplicated} missing_assignee=${projectActivityReminders.missing_assignee} failed=${projectActivityReminders.communication_failed}`);
	} catch (err) {
		console.error(`[Cron] Project activity reminders failed: ${err.message}`);
	}
	try {
		projectActivityEscalations = await processProjectActivityEscalations(db);
		console.log(`[Cron] Project activity escalations: scanned=${projectActivityEscalations.scanned} eligible=${projectActivityEscalations.eligible} created=${projectActivityEscalations.created} deduplicated=${projectActivityEscalations.deduplicated} no_valid_recipients=${projectActivityEscalations.no_valid_recipients} failed=${projectActivityEscalations.communication_failed}`);
	} catch (err) {
		console.error(`[Cron] Project activity escalations failed: ${err.message}`);
	}
	let emailResult = {
		emails_sent: 0,
		emails_failed: 0
	};
	try {
		emailResult = await processEmailQueue(db, env.BREVO_API_KEY);
	} catch (err) {
		console.error(`[Cron] Email queue processing failed: ${err.message}`);
	}
	return {
		reminders,
		escalations,
		...emailResult,
		project_activity_reminders: projectActivityReminders,
		project_activity_escalations: projectActivityEscalations
	};
}
async function processReminders(db, env) {
	let count = 0;
	for (const schedule of REMINDER_SCHEDULE) {
		const dateExpr = schedule.days_before === 0 ? `date('now','+5 hours','+30 minutes')` : `date('now','+5 hours','+30 minutes', '+${schedule.days_before} days')`;
		const tasks = await db.prepare(`
      SELECT dt.id, dt.company_id, dt.rfq_id, dt.assigned_to, dt.target_date, dt.department_id,
             u.email, u.first_name || ' ' || u.last_name as name,
             r.internal_rfq_number, c.customer_name, d.department_name
      FROM rfq_department_tasks dt
      JOIN users u ON dt.assigned_to = u.id
      JOIN rfqs r ON dt.rfq_id = r.id
      JOIN customers cu ON r.customer_id = cu.id
      JOIN departments d ON dt.department_id = d.id
      LEFT JOIN customers c ON r.customer_id = c.id
      WHERE dt.status NOT IN ('completed', 'rejected', 'revision_pending')
      AND dt.target_date = ${dateExpr}
    `).all();
		for (const task of tasks.results || []) {
			await dispatch(db, env, {
				type: "overdue_warning",
				company_id: task.company_id,
				rfq_id: task.rfq_id,
				recipients: [{
					user_id: task.assigned_to,
					email: task.email,
					name: task.name
				}],
				vars: {
					rfq_number: task.internal_rfq_number,
					customer_name: task.customer_name || "",
					department: task.department_name,
					target_date: task.target_date,
					overdue_days: String(schedule.days_before === 0 ? "Due Today" : `${schedule.days_before} days remaining`),
					rfq_link: `https://mfgcal.com/workspace/rfqs/${task.rfq_id}/`
				},
				triggered_by: "system"
			});
			count++;
		}
	}
	return count;
}
async function processEscalations(db, env) {
	let count = 0;
	const overdueTasks = await db.prepare(`
    SELECT dt.id, dt.company_id, dt.rfq_id, dt.assigned_to, dt.assigned_by, dt.target_date, dt.department_id,
           u.email as user_email, u.first_name || ' ' || u.last_name as user_name,
           r.internal_rfq_number, d.department_code, d.department_name
    FROM rfq_department_tasks dt
    JOIN users u ON dt.assigned_to = u.id
    JOIN rfqs r ON dt.rfq_id = r.id
    JOIN departments d ON dt.department_id = d.id
    WHERE dt.status NOT IN ('completed', 'rejected', 'revision_pending')
    AND dt.target_date < date('now','+5 hours','+30 minutes')
  `).all();
	for (const task of overdueTasks.results || []) {
		const istNow = new Date(Date.now() + 5.5 * 36e5);
		const overdueDays = Math.floor((istNow.getTime() - (/* @__PURE__ */ new Date(task.target_date + "T00:00:00+05:30")).getTime()) / 864e5);
		let matchedLevel = ESCALATION_MATRIX[0];
		for (const level of ESCALATION_MATRIX) if (overdueDays >= level.overdue_days) matchedLevel = level;
		if (!ESCALATION_MATRIX.some((l) => l.overdue_days === overdueDays)) continue;
		await db.prepare(`UPDATE rfq_department_tasks SET status = 'overdue', updated_at = datetime('now') WHERE id = ? AND status NOT IN ('completed','rejected','revision_pending')`).bind(task.id).run();
		const recipients = [];
		for (const target of matchedLevel.targets) if (target === "assigned_user") recipients.push({
			user_id: task.assigned_to,
			email: task.user_email,
			name: task.user_name
		});
		else if (target === "department_head") {
			const head = await db.prepare(`SELECT u.id as user_id, u.email, u.first_name || ' ' || u.last_name as name FROM users u WHERE u.department_id = ? AND u.is_active = 1 ORDER BY u.created_at LIMIT 1`).bind(task.department_id).first();
			if (head) recipients.push(head);
		} else if (target === "product_development") {
			const devs = await db.prepare(`SELECT u.id as user_id, u.email, u.first_name || ' ' || u.last_name as name FROM users u JOIN departments d ON u.department_id = d.id WHERE d.department_code = 'PD' AND u.company_id = ? AND u.is_active = 1`).bind(task.company_id).all();
			recipients.push(...devs.results || []);
		} else if (target === "business_development") {
			const bds = await db.prepare(`SELECT u.id as user_id, u.email, u.first_name || ' ' || u.last_name as name FROM users u JOIN departments d ON u.department_id = d.id WHERE d.department_code = 'BD' AND u.company_id = ? AND u.is_active = 1`).bind(task.company_id).all();
			recipients.push(...bds.results || []);
		} else if (target === "management") {
			const mgmt = await db.prepare(`SELECT u.id as user_id, u.email, u.first_name || ' ' || u.last_name as name FROM users u JOIN departments d ON u.department_id = d.id WHERE d.department_code = 'MGMT' AND u.company_id = ? AND u.is_active = 1`).bind(task.company_id).all();
			recipients.push(...mgmt.results || []);
		}
		const seen = /* @__PURE__ */ new Set();
		const uniqueRecipients = recipients.filter((r) => {
			if (seen.has(r.user_id)) return false;
			seen.add(r.user_id);
			return true;
		});
		await dispatch(db, env, {
			type: "escalation_notice",
			company_id: task.company_id,
			rfq_id: task.rfq_id,
			recipients: uniqueRecipients,
			vars: {
				rfq_number: task.internal_rfq_number,
				department: task.department_name,
				assigned_user: task.user_name,
				target_date: task.target_date,
				overdue_days: String(overdueDays),
				escalation_level: String(matchedLevel.level),
				rfq_link: `https://mfgcal.com/workspace/rfqs/${task.rfq_id}/`
			},
			triggered_by: "system"
		});
		count++;
	}
	return count;
}
async function processRfqOverdue(db, env) {
	const overdueRfqs = await db.prepare(`
    SELECT r.id, r.company_id, r.internal_rfq_number, r.rfq_owner_id, r.quote_due_date,
           u.email, u.first_name || ' ' || u.last_name as name, c.customer_name
    FROM rfqs r JOIN users u ON r.rfq_owner_id = u.id LEFT JOIN customers c ON r.customer_id = c.id
    WHERE r.quote_due_date = date('now','+5 hours','+30 minutes', '-1 day')
    AND r.status NOT IN ('won','lost','cancelled','quote_submitted')
  `).all();
	for (const rfq of overdueRfqs.results || []) await dispatch(db, env, {
		type: "overdue_warning",
		company_id: rfq.company_id,
		rfq_id: rfq.id,
		recipients: [{
			user_id: rfq.rfq_owner_id,
			email: rfq.email,
			name: rfq.name
		}],
		vars: {
			rfq_number: rfq.internal_rfq_number,
			customer_name: rfq.customer_name || "",
			due_date: rfq.quote_due_date,
			rfq_link: `https://mfgcal.com/workspace/rfqs/${rfq.id}/`
		},
		triggered_by: "system"
	});
}
async function processEmailQueue(db, apiKey) {
	let sent = 0, failed = 0;
	const pending = await db.prepare(`SELECT id, recipient_email, subject, body_html, retry_count FROM email_queue WHERE status IN ('pending', 'retrying') ORDER BY created_at LIMIT 50`).all();
	for (const email of pending.results || []) if ((await sendEmail(apiKey, {
		to: email.recipient_email,
		subject: email.subject,
		html: email.body_html
	})).success) {
		await db.prepare(`UPDATE email_queue SET status = 'sent', sent_at = datetime('now') WHERE id = ?`).bind(email.id).run();
		sent++;
	} else {
		const newRetry = email.retry_count + 1;
		const newStatus = newRetry >= 3 ? "failed" : "retrying";
		await db.prepare(`UPDATE email_queue SET status = ?, retry_count = ? WHERE id = ?`).bind(newStatus, newRetry, email.id).run();
		failed++;
	}
	return {
		emails_sent: sent,
		emails_failed: failed
	};
}
//#endregion
//#region src/pages/workspace/api/notifications-dispatch.ts
var notifications_dispatch_exports = /* @__PURE__ */ __exportAll({
	POST: () => POST,
	prerender: () => false
});
var POST = async ({ locals, request }) => {
	const user = locals.user;
	if (!user) return new Response("Unauthorized", { status: 401 });
	const db = env.DB;
	const body = await request.json();
	const { action } = body;
	try {
		let result;
		if (action === "dispatch") {
			const { type, rfq_id, recipient_id, recipient_email, recipient_name } = body;
			await dispatch(db, { BREVO_API_KEY: env.BREVO_API_KEY }, {
				type,
				company_id: user.company_id,
				rfq_id,
				recipients: [{
					user_id: recipient_id,
					email: recipient_email || "",
					name: recipient_name || ""
				}],
				vars: {},
				triggered_by: user.id
			});
			result = { dispatched: true };
		} else if (action === "process_cron") result = await processNotificationCron(env);
		else return new Response(JSON.stringify({
			ok: false,
			error: "Unknown action"
		}), { headers: { "Content-Type": "application/json" } });
		return new Response(JSON.stringify({
			ok: true,
			...result
		}), { headers: { "Content-Type": "application/json" } });
	} catch (e) {
		return new Response(JSON.stringify({
			ok: false,
			error: e.message
		}), { headers: { "Content-Type": "application/json" } });
	}
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/notifications-dispatch@_@ts
var page = () => notifications_dispatch_exports;
//#endregion
export { page };
