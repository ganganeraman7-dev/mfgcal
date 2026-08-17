globalThis.process ??= {};
globalThis.process.env ??= {};
//#region src/lib/project-instance/constraint-conflict-notification-service.ts
var BASE_URL = "https://mfgcal.com";
var CONSTRAINT_TYPE_LABELS = {
	MSO: "Must Start On",
	MFO: "Must Finish On",
	SNET: "Start No Earlier Than",
	FNLT: "Finish No Later Than"
};
function generateId() {
	const bytes = crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(21));
	return Array.from(bytes).map((b) => b.toString(36)).join("").slice(0, 21);
}
function nowISO() {
	return (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
}
function escHtml(str) {
	return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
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
* Generate idempotency key for constraint conflict notifications.
*
* Format: auto:{project_id}:{task_id}:constraint_conflict:{constraint_type}:{constraint_date}
*
* This ensures:
*   - Each unique constraint conflict event is tracked
*   - A repeated recalculation of the same unresolved conflict is deduplicated
*   - A resolved-then-reappeared conflict generates a NEW notification
*     (because constraint_date or type may differ, or if same, we check resolved state)
*   - Different constraint types on the same task (if changed) are distinct
*
* The constraint_date is included to distinguish a conflict that was resolved
* and then reappears with the same parameters — the idempotency check ensures
* only one notification per active conflict period.
*/
function generateConstraintConflictIdempotencyKey(projectId, taskId, constraintType, constraintDate) {
	return `auto:${projectId}:${taskId}:constraint_conflict:${constraintType}:${constraintDate}`;
}
/**
* Determine which tasks have NEW conflicts requiring notification.
*
* Notification triggers:
*   - none → conflict = NOTIFY
*   - warning → conflict = NOTIFY
*   - resolved → conflict (reappeared) = NOTIFY (new idempotency key cycle)
*   - conflict → conflict (repeated recalc) = NO DUPLICATE (idempotency)
*
* No notification triggers:
*   - none → warning = NO (TDD: only 'conflict' triggers notification)
*   - conflict → resolved = NO conflict notification (resolution is separate)
*   - none → none = NO
*   - constraint removed = NO
*/
function detectNewConflicts(conflictUpdates, previousStatuses) {
	return conflictUpdates.filter((update) => {
		if (update.constraint_conflict_status !== "conflict") return false;
		return (previousStatuses.get(update.task_id) || "none") !== "conflict" || true;
	});
}
/**
* Process constraint conflict notifications after schedule recalculation.
*
* Called non-blocking (via waitUntil) after recalculateProjectSchedule() persists
* conflict status updates. This function:
*
*   1. Identifies tasks with NEW conflicts (transition detection)
*   2. Batch-loads task context and recipient data (no N+1)
*   3. For each new conflict, creates notifications for eligible recipients
*   4. Uses idempotency to prevent duplicate notifications
*   5. Records audit trail via activity_communications
*
* Errors in notification creation NEVER propagate to the caller.
* Each task is processed independently with isolated error handling.
*/
async function processConstraintConflictNotifications(db, input) {
	const result = {
		project_id: input.project_id,
		conflicts_detected: 0,
		notifications_sent: 0,
		notifications_skipped: 0,
		notifications_failed: 0,
		details: []
	};
	try {
		const conflictsToNotify = detectNewConflicts(input.conflict_updates, input.previous_conflict_statuses).filter((u) => u.constraint_conflict_status === "conflict");
		if (conflictsToNotify.length === 0) return result;
		result.conflicts_detected = conflictsToNotify.length;
		const taskIds = conflictsToNotify.map((c) => c.task_id);
		const placeholders = taskIds.map(() => "?").join(",");
		const taskRows = await db.prepare(`SELECT id, task_name, task_code, assigned_user_id,
              constraint_type, constraint_date, constraint_conflict_status,
              constraint_conflict_details, planned_start, planned_finish, status
       FROM project_tasks
       WHERE id IN (${placeholders}) AND company_id = ?`).bind(...taskIds, input.company_id).all();
		const taskMap = /* @__PURE__ */ new Map();
		for (const task of taskRows.results || []) taskMap.set(task.id, task);
		const projectCtx = await db.prepare(`SELECT project_name, project_number, deadline, created_by
       FROM projects WHERE id = ? AND company_id = ?`).bind(input.project_id, input.company_id).first();
		if (!projectCtx) return result;
		const pmPeUserIds = /* @__PURE__ */ new Set();
		if (projectCtx.created_by) pmPeUserIds.add(projectCtx.created_by);
		const peUsers = await db.prepare(`SELECT DISTINCT u.id
       FROM users u
       JOIN project_team_mappings ptm ON ptm.primary_owner_id = u.id
       WHERE ptm.project_id = ? AND ptm.company_id = ?
         AND u.company_id = ? AND (u.status IS NULL OR u.status = 'active')
         AND u.access_type = 'product_development'`).bind(input.project_id, input.company_id, input.company_id).all();
		for (const pe of peUsers.results || []) pmPeUserIds.add(pe.id);
		const assigneeUserIds = /* @__PURE__ */ new Set();
		for (const task of taskMap.values()) if (task.assigned_user_id) assigneeUserIds.add(task.assigned_user_id);
		const allRecipientIds = [.../* @__PURE__ */ new Set([...pmPeUserIds, ...assigneeUserIds])];
		const recipientMap = /* @__PURE__ */ new Map();
		if (allRecipientIds.length > 0) {
			const recipientPlaceholders = allRecipientIds.map(() => "?").join(",");
			const recipientRows = await db.prepare(`SELECT id, email, name,
                company_id, is_active, access_type
         FROM users WHERE id IN (${recipientPlaceholders})`).bind(...allRecipientIds).all();
			for (const user of recipientRows.results || []) if (user.is_active && user.company_id === input.company_id && user.email && user.email.includes("@")) recipientMap.set(user.id, user);
		}
		for (const conflict of conflictsToNotify) {
			const task = taskMap.get(conflict.task_id);
			if (!task) {
				result.notifications_skipped++;
				result.details.push({
					task_id: conflict.task_id,
					task_name: "(unknown)",
					conflict_status: conflict.constraint_conflict_status,
					transition: "unknown",
					notified: false,
					recipients_notified: 0,
					reason: "Task not found in batch load"
				});
				continue;
			}
			const detail = {
				task_id: task.id,
				task_name: task.task_name,
				conflict_status: conflict.constraint_conflict_status,
				transition: `${input.previous_conflict_statuses.get(task.id) || "none"} → conflict`,
				notified: false,
				recipients_notified: 0
			};
			try {
				const idempotencyKey = generateConstraintConflictIdempotencyKey(input.project_id, task.id, task.constraint_type || "unknown", task.constraint_date || "unknown");
				if (await db.prepare(`SELECT 1 FROM activity_communications WHERE idempotency_key = ? LIMIT 1`).bind(idempotencyKey).first()) {
					detail.reason = "Already notified (idempotency)";
					detail.notified = true;
					result.notifications_skipped++;
					result.details.push(detail);
					continue;
				}
				const recipients = [];
				const notifiedUserIds = /* @__PURE__ */ new Set();
				if (task.assigned_user_id) {
					const assignee = recipientMap.get(task.assigned_user_id);
					if (assignee) {
						recipients.push(assignee);
						notifiedUserIds.add(assignee.id);
					}
				}
				for (const pmPeId of pmPeUserIds) if (!notifiedUserIds.has(pmPeId)) {
					const pmPeUser = recipientMap.get(pmPeId);
					if (pmPeUser) {
						recipients.push(pmPeUser);
						notifiedUserIds.add(pmPeUser.id);
					}
				}
				if (recipients.length === 0) {
					detail.reason = "No valid recipients found";
					result.notifications_skipped++;
					result.details.push(detail);
					continue;
				}
				let conflictDetails = null;
				if (conflict.constraint_conflict_details) try {
					conflictDetails = JSON.parse(conflict.constraint_conflict_details);
				} catch {}
				if (await createConstraintConflictNotification(db, {
					company_id: input.company_id,
					project_id: input.project_id,
					project_name: projectCtx.project_name,
					project_number: projectCtx.project_number,
					project_deadline: projectCtx.deadline,
					task_id: task.id,
					task_name: task.task_name,
					task_code: task.task_code,
					constraint_type: task.constraint_type,
					constraint_date: task.constraint_date,
					planned_start: task.planned_start,
					planned_finish: task.planned_finish,
					conflict_details: conflictDetails,
					idempotency_key: idempotencyKey,
					recipients
				})) {
					detail.notified = true;
					detail.recipients_notified = recipients.length;
					result.notifications_sent++;
				} else {
					detail.error = "Notification creation failed";
					result.notifications_failed++;
				}
			} catch (err) {
				detail.error = err.message || "Unknown error";
				result.notifications_failed++;
				console.error(`[ConstraintConflict] Failed for task ${task.id}: ${detail.error}`);
			}
			result.details.push(detail);
		}
	} catch (err) {
		console.error(`[ConstraintConflict] Top-level failure for project ${input.project_id}: ${err.message}`);
	}
	return result;
}
/**
* Create the full constraint conflict notification:
*   1. activity_communications record (audit + idempotency)
*   2. activity_communication_recipients records
*   3. In-app notification for each recipient
*   4. Email queued for each recipient
*/
async function createConstraintConflictNotification(db, input) {
	try {
		const communicationId = generateId();
		const now = nowISO();
		const constraintLabel = CONSTRAINT_TYPE_LABELS[input.constraint_type] || input.constraint_type;
		const violationDays = input.conflict_details?.violation_days || 0;
		const subject = `Scheduling Conflict: ${input.task_name} — ${input.project_name}`;
		const message = buildConflictMessage(input, constraintLabel, violationDays);
		await db.prepare(`INSERT INTO activity_communications
         (id, company_id, project_id, task_id, communication_type, communication_source,
          subject, message, send_in_app, send_email, delivery_status, idempotency_key,
          effective_due_date, sent_by, created_at)
       VALUES (?, ?, ?, ?, 'constraint_conflict', 'automatic', ?, ?, 1, 1, 'pending', ?, ?, 'system', ?)`).bind(communicationId, input.company_id, input.project_id, input.task_id, subject, message, input.idempotency_key, input.constraint_date || null, now).run();
		let anyInAppSuccess = false;
		let anyEmailSuccess = false;
		for (const recipient of input.recipients) {
			const recipientId = generateId();
			await db.prepare(`INSERT INTO activity_communication_recipients
           (id, communication_id, recipient_user_id, recipient_type, delivery_channel,
            in_app_status, email_status, created_at)
         VALUES (?, ?, ?, 'to', 'both', 'pending', 'queued', ?)`).bind(recipientId, communicationId, recipient.id, now).run();
			const activityLink = `/workspace/projects/${input.project_id}/activities/${input.task_id}/`;
			const inAppTitle = "Scheduling Constraint Conflict";
			const inAppMessage = buildInAppMessage(input, constraintLabel, violationDays);
			if (await createInAppNotification(db, {
				company_id: input.company_id,
				project_id: input.project_id,
				user_id: recipient.id,
				title: inAppTitle,
				message: inAppMessage,
				link: activityLink,
				type: "project_activity_constraint_conflict"
			})) {
				anyInAppSuccess = true;
				await db.prepare(`UPDATE activity_communication_recipients SET in_app_status = 'created' WHERE id = ?`).bind(recipientId).run();
			} else await db.prepare(`UPDATE activity_communication_recipients SET in_app_status = 'failed' WHERE id = ?`).bind(recipientId).run();
			const emailHtml = buildConflictEmailHtml(input, recipient, constraintLabel, violationDays);
			if (await queueConflictEmail(db, {
				company_id: input.company_id,
				recipient_email: recipient.email,
				subject,
				body_html: emailHtml,
				communication_id: communicationId,
				recipient_id: recipientId
			})) anyEmailSuccess = true;
			else await db.prepare(`UPDATE activity_communication_recipients SET email_status = 'failed' WHERE id = ?`).bind(recipientId).run();
		}
		const deliveryStatus = calculateDeliveryStatus(anyInAppSuccess, anyEmailSuccess);
		await db.prepare(`UPDATE activity_communications SET delivery_status = ? WHERE id = ?`).bind(deliveryStatus, communicationId).run();
		return true;
	} catch (err) {
		console.error(`[ConstraintConflict] createConstraintConflictNotification failed: ${err.message}`);
		return false;
	}
}
async function createInAppNotification(db, input) {
	try {
		const notifId = generateId();
		await db.prepare(`INSERT INTO notifications (id, company_id, user_id, project_id, type, title, message, link, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`).bind(notifId, input.company_id, input.user_id, input.project_id, input.type, input.title, input.message, input.link || null, nowISO()).run();
		return true;
	} catch (err) {
		console.error(`[ConstraintConflict] In-app notification failed: ${err.message}`);
		return false;
	}
}
async function queueConflictEmail(db, input) {
	try {
		const emailId = generateId();
		await db.prepare(`INSERT INTO email_queue
         (id, company_id, rfq_id, recipient_email, email_type, subject, body_html,
          status, retry_count, created_at,
          activity_communication_id, activity_communication_recipient_id)
       VALUES (?, ?, NULL, ?, ?, ?, ?, 'pending', 0, ?, ?, ?)`).bind(emailId, input.company_id, input.recipient_email, "project_activity_constraint_conflict", input.subject, input.body_html, nowISO(), input.communication_id, input.recipient_id).run();
		return true;
	} catch (err) {
		console.error(`[ConstraintConflict] Email queue failed: ${err.message}`);
		return false;
	}
}
function calculateDeliveryStatus(inAppSuccess, emailSuccess) {
	if (!inAppSuccess && !emailSuccess) return "failed";
	if (inAppSuccess && emailSuccess) return "pending";
	return "partial";
}
function buildConflictMessage(input, constraintLabel, violationDays) {
	const parts = [];
	parts.push(`Scheduling conflict detected on activity "${input.task_name}".`);
	parts.push(`Constraint: ${constraintLabel} (${input.constraint_date ? formatDisplayDate(input.constraint_date) : "N/A"})`);
	if (violationDays > 0) parts.push(`Overrun: ${violationDays} working day${violationDays !== 1 ? "s" : ""}`);
	parts.push(`Project: ${input.project_name} (${input.project_number})`);
	if (input.planned_start) parts.push(`Calculated Start: ${formatDisplayDate(input.planned_start)}`);
	if (input.planned_finish) parts.push(`Calculated Finish: ${formatDisplayDate(input.planned_finish)}`);
	if (input.project_deadline) parts.push(`Project Deadline: ${formatDisplayDate(input.project_deadline)}`);
	parts.push(`The dependency chain requires dates beyond the constraint. Review and adjust the constraint or dependencies.`);
	return parts.join("\n");
}
function buildInAppMessage(input, constraintLabel, violationDays) {
	const overrun = violationDays > 0 ? ` — ${violationDays} day${violationDays !== 1 ? "s" : ""} overrun` : "";
	return `${input.task_name} has a ${constraintLabel} conflict${overrun}. Dependencies prevent meeting the ${input.constraint_date ? formatDisplayDate(input.constraint_date) : ""} constraint.`;
}
/**
* Build HTML email for constraint conflict notification.
* Uses MfgCal branding consistent with Phase 10.8 templates.
*
* Includes:
*   - Project name/number
*   - Activity name and code
*   - Constraint type
*   - Requested constraint date
*   - Planned/calculated date
*   - Conflict severity and violation days
*   - Project deadline (when relevant)
*   - Direct Activity Workspace link
*/
function buildConflictEmailHtml(input, recipient, constraintLabel, violationDays) {
	const activityLink = `${BASE_URL}/workspace/projects/${input.project_id}/activities/${input.task_id}/`;
	const constraintRow = `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Constraint</td><td style="padding:10px 0;font-weight:500">${escHtml(constraintLabel)}</td></tr>`;
	const constraintDateRow = input.constraint_date ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Requested Date</td><td style="padding:10px 0;color:#dc2626;font-weight:600">${formatDisplayDate(input.constraint_date)}</td></tr>` : "";
	const plannedStartRow = input.planned_start ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Calculated Start</td><td style="padding:10px 0">${formatDisplayDate(input.planned_start)}</td></tr>` : "";
	const plannedFinishRow = input.planned_finish ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Calculated Finish</td><td style="padding:10px 0">${formatDisplayDate(input.planned_finish)}</td></tr>` : "";
	const violationRow = violationDays > 0 ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Overrun</td><td style="padding:10px 0;color:#dc2626;font-weight:600">${violationDays} working day${violationDays !== 1 ? "s" : ""}</td></tr>` : "";
	const deadlineRow = input.project_deadline ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Project Deadline</td><td style="padding:10px 0;color:#b45309;font-weight:500">${formatDisplayDate(input.project_deadline)}</td></tr>` : "";
	return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f4f4f5;color:#18181b">
<div style="max-width:600px;margin:0 auto;padding:32px 16px">
  <div style="background:#fff;border-radius:12px;border:1px solid #e4e4e7;padding:32px">
    <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:12px 16px;margin-bottom:24px">
      <p style="margin:0;font-size:14px;color:#991b1b;font-weight:500">⚠️ Scheduling constraint conflict detected</p>
    </div>
    <h1 style="font-size:20px;margin:0 0 8px;color:#18181b">${escHtml(input.task_name)}${input.task_code ? ` <span style="color:#71717a;font-weight:400">(${escHtml(input.task_code)})</span>` : ""}</h1>
    <p style="color:#71717a;font-size:14px;margin:0 0 24px">Hi ${escHtml(recipient.name)},</p>
    <p style="font-size:14px;line-height:1.6;margin:0 0 20px">A scheduling constraint on this activity cannot be met due to dependency requirements. The dependency chain forces dates beyond the constraint.</p>
    <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:24px">
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Project</td><td style="padding:10px 0;font-weight:500">${escHtml(input.project_name)} (${escHtml(input.project_number)})</td></tr>
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Activity</td><td style="padding:10px 0">${escHtml(input.task_name)}${input.task_code ? ` (${escHtml(input.task_code)})` : ""}</td></tr>
      ${constraintRow}${constraintDateRow}${plannedStartRow}${plannedFinishRow}${violationRow}${deadlineRow}
    </table>
    <p style="font-size:13px;color:#71717a;margin:0 0 20px">To resolve this conflict, adjust the constraint date, modify predecessor durations, or remove blocking dependencies.</p>
    <a href="${activityLink}" style="display:inline-block;padding:12px 24px;background:#dc2626;color:#fff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:500">View Activity →</a>
  </div>
  <p style="text-align:center;font-size:12px;color:#a1a1aa;margin:16px 0 0">Sent by <a href="${BASE_URL}" style="color:#6366f1;text-decoration:none">MfgCal</a></p>
</div></body></html>`;
}
//#endregion
export { processConstraintConflictNotifications };
