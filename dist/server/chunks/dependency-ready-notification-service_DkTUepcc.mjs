globalThis.process ??= {};
globalThis.process.env ??= {};
//#region src/lib/project-instance/dependency-ready-notification-service.ts
var BASE_URL = "https://mfgcal.com";
var TERMINAL_STATUSES = [
	"completed",
	"skipped",
	"cancelled"
];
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
function formatStatus(status) {
	return status.split("_").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}
/**
* Generate idempotency key for dependency-ready notifications.
*
* Format: auto:{project_id}:{successor_task_id}:dependency_ready:{predecessor_task_id}
*
* This ensures:
*   - Each unique predecessor completion → successor notification pair is tracked
*   - A repeated completion event (same predecessor) is deduplicated
*   - Different predecessors completing generate distinct keys (but notification only
*     fires when ALL are satisfied, so typically only the LAST one triggers)
*
* NOTE: We use the predecessor that triggered the evaluation, not "all predecessors",
* because the ALL-check is computed at notification time. If the same predecessor's
* completion is re-processed, the idempotency key prevents a duplicate.
*/
function generateDependencyReadyIdempotencyKey(projectId, successorTaskId, predecessorTaskId) {
	return `auto:${projectId}:${successorTaskId}:dependency_ready:${predecessorTaskId}`;
}
/**
* Evaluate and notify eligible successor activities after a predecessor completes.
*
* Called after:
*   - updateActivityStatus() → new_status === 'completed'
*   - approveActivity() → task set to 'completed'
*
* For each successor:
*   1. Check if successor is in a non-terminal state
*   2. Check if ALL required predecessors are now completed
*   3. Check if successor has an assigned user
*   4. Check idempotency (not already notified for this event)
*   5. Create communication + in-app + email queue
*
* Errors in notification creation NEVER propagate to the caller.
* Each successor is processed independently with isolated error handling.
*/
async function notifyEligibleSuccessors(db, companyId, completedTaskId, projectId) {
	const result = {
		predecessor_task_id: completedTaskId,
		successors_evaluated: 0,
		notifications_sent: 0,
		notifications_skipped: 0,
		notifications_failed: 0,
		details: []
	};
	try {
		const predecessorInfo = await db.prepare(`SELECT id, task_name, task_code FROM project_tasks
       WHERE id = ? AND company_id = ?`).bind(completedTaskId, companyId).first();
		if (!predecessorInfo) return result;
		const successors = (await db.prepare(`SELECT ptd.successor_task_id as task_id, ptd.dependency_type,
              pt.task_name, pt.task_code, pt.status, pt.assigned_user_id,
              pt.assigned_department_id, pt.planned_start, pt.planned_finish,
              pt.priority, pt.project_id
       FROM project_task_dependencies ptd
       JOIN project_tasks pt ON pt.id = ptd.successor_task_id
       WHERE ptd.predecessor_task_id = ? AND ptd.company_id = ? AND ptd.is_active = 1
         AND pt.company_id = ?`).bind(completedTaskId, companyId, companyId).all()).results || [];
		if (successors.length === 0) return result;
		result.successors_evaluated = successors.length;
		const projectCtx = await db.prepare(`SELECT project_name, project_number, deadline
       FROM projects WHERE id = ? AND company_id = ?`).bind(projectId, companyId).first();
		if (!projectCtx) return result;
		const eligibleSuccessorIds = successors.filter((s) => !TERMINAL_STATUSES.includes(s.status) && s.assigned_user_id).map((s) => s.task_id);
		const predecessorReadinessMap = /* @__PURE__ */ new Map();
		if (eligibleSuccessorIds.length > 0) {
			const placeholders = eligibleSuccessorIds.map(() => "?").join(",");
			const allPredsResult = await db.prepare(`SELECT ptd.successor_task_id, pt.status
         FROM project_task_dependencies ptd
         JOIN project_tasks pt ON pt.id = ptd.predecessor_task_id
         WHERE ptd.successor_task_id IN (${placeholders})
           AND ptd.company_id = ? AND ptd.is_active = 1`).bind(...eligibleSuccessorIds, companyId).all();
			const predsBySuccessor = /* @__PURE__ */ new Map();
			for (const row of allPredsResult.results || []) {
				const existing = predsBySuccessor.get(row.successor_task_id) || [];
				existing.push(row.status);
				predsBySuccessor.set(row.successor_task_id, existing);
			}
			for (const successorId of eligibleSuccessorIds) {
				const statuses = predsBySuccessor.get(successorId) || [];
				const allSatisfied = statuses.length > 0 && statuses.every((s) => s === "completed" || s === "skipped");
				predecessorReadinessMap.set(successorId, allSatisfied);
			}
		}
		for (const successor of successors) {
			const detail = {
				task_id: successor.task_id,
				task_name: successor.task_name,
				is_ready: false,
				assigned_user_id: successor.assigned_user_id,
				notified: false
			};
			try {
				if (TERMINAL_STATUSES.includes(successor.status)) {
					detail.reason = `Successor already in terminal state: ${successor.status}`;
					result.notifications_skipped++;
					result.details.push(detail);
					continue;
				}
				if (!successor.assigned_user_id) {
					detail.reason = "No assigned user";
					result.notifications_skipped++;
					result.details.push(detail);
					continue;
				}
				if (!(predecessorReadinessMap.get(successor.task_id) || false)) {
					detail.reason = "Not all predecessors completed";
					result.notifications_skipped++;
					result.details.push(detail);
					continue;
				}
				detail.is_ready = true;
				const idempotencyKey = generateDependencyReadyIdempotencyKey(projectId, successor.task_id, completedTaskId);
				if (await db.prepare(`SELECT 1 FROM activity_communications WHERE idempotency_key = ? LIMIT 1`).bind(idempotencyKey).first()) {
					detail.reason = "Already notified (idempotency)";
					detail.notified = true;
					result.notifications_skipped++;
					result.details.push(detail);
					continue;
				}
				const recipientUser = await loadAndValidateUser(db, successor.assigned_user_id, companyId);
				if (!recipientUser) {
					detail.reason = "Assigned user not found, inactive, or cross-company";
					result.notifications_skipped++;
					result.details.push(detail);
					continue;
				}
				if (await createDependencyReadyNotification(db, {
					company_id: companyId,
					project_id: projectId,
					project_name: projectCtx.project_name,
					project_number: projectCtx.project_number,
					project_deadline: projectCtx.deadline,
					task_id: successor.task_id,
					task_name: successor.task_name,
					task_code: successor.task_code,
					planned_start: successor.planned_start,
					planned_finish: successor.planned_finish,
					priority: successor.priority,
					status: successor.status,
					department_name: null,
					assigned_user_id: successor.assigned_user_id,
					predecessor_task_name: predecessorInfo.task_name,
					predecessor_task_code: predecessorInfo.task_code,
					idempotency_key: idempotencyKey,
					recipient: recipientUser
				})) {
					detail.notified = true;
					result.notifications_sent++;
				} else {
					detail.error = "Notification creation failed";
					result.notifications_failed++;
				}
			} catch (err) {
				detail.error = err.message || "Unknown error";
				result.notifications_failed++;
				console.error(`[DependencyReady] Failed for successor ${successor.task_id}: ${detail.error}`);
			}
			result.details.push(detail);
		}
	} catch (err) {
		console.error(`[DependencyReady] Top-level failure for predecessor ${completedTaskId}: ${err.message}`);
	}
	return result;
}
/**
* Create the full dependency-ready notification:
*   1. activity_communications record
*   2. activity_communication_recipients record
*   3. In-app notification
*   4. Email queued
*/
async function createDependencyReadyNotification(db, input) {
	try {
		const communicationId = generateId();
		const now = nowISO();
		const subject = `Activity Ready: ${input.task_name} — ${input.project_name}`;
		const message = buildDependencyReadyMessage(input);
		await db.prepare(`INSERT INTO activity_communications
         (id, company_id, project_id, task_id, communication_type, communication_source,
          subject, message, send_in_app, send_email, delivery_status, idempotency_key,
          effective_due_date, sent_by, created_at)
       VALUES (?, ?, ?, ?, 'dependency_ready', 'automatic', ?, ?, 1, 1, 'pending', ?, ?, 'system', ?)`).bind(communicationId, input.company_id, input.project_id, input.task_id, subject, message, input.idempotency_key, input.planned_finish || null, now).run();
		const recipientId = generateId();
		await db.prepare(`INSERT INTO activity_communication_recipients
         (id, communication_id, recipient_user_id, recipient_type, delivery_channel,
          in_app_status, email_status, created_at)
       VALUES (?, ?, ?, 'to', 'both', 'pending', 'queued', ?)`).bind(recipientId, communicationId, input.assigned_user_id, now).run();
		const activityLink = `/workspace/projects/${input.project_id}/activities/${input.task_id}/`;
		const inAppSuccess = await createInAppNotification(db, {
			company_id: input.company_id,
			project_id: input.project_id,
			user_id: input.assigned_user_id,
			title: "Your Activity is Ready to Start",
			message: `${input.task_name} is now ready — all predecessors have been completed.`,
			link: activityLink,
			type: "project_activity_dependency_ready"
		});
		if (inAppSuccess) await db.prepare(`UPDATE activity_communication_recipients SET in_app_status = 'created' WHERE id = ?`).bind(recipientId).run();
		else await db.prepare(`UPDATE activity_communication_recipients SET in_app_status = 'failed' WHERE id = ?`).bind(recipientId).run();
		const emailHtml = buildDependencyReadyEmailHtml(input);
		const emailSuccess = await queueDependencyReadyEmail(db, {
			company_id: input.company_id,
			recipient_email: input.recipient.email,
			subject,
			body_html: emailHtml,
			communication_id: communicationId,
			recipient_id: recipientId
		});
		if (!emailSuccess) await db.prepare(`UPDATE activity_communication_recipients SET email_status = 'failed' WHERE id = ?`).bind(recipientId).run();
		const deliveryStatus = calculateDeliveryStatus(inAppSuccess, emailSuccess);
		await db.prepare(`UPDATE activity_communications SET delivery_status = ? WHERE id = ?`).bind(deliveryStatus, communicationId).run();
		return true;
	} catch (err) {
		console.error(`[DependencyReady] createDependencyReadyNotification failed: ${err.message}`);
		return false;
	}
}
async function queueDependencyReadyEmail(db, input) {
	try {
		const emailId = generateId();
		await db.prepare(`INSERT INTO email_queue
         (id, company_id, rfq_id, recipient_email, email_type, subject, body_html,
          status, retry_count, created_at,
          activity_communication_id, activity_communication_recipient_id)
       VALUES (?, ?, NULL, ?, ?, ?, ?, 'pending', 0, ?, ?, ?)`).bind(emailId, input.company_id, input.recipient_email, "project_activity_dependency_ready", input.subject, input.body_html, nowISO(), input.communication_id, input.recipient_id).run();
		return true;
	} catch (err) {
		console.error(`[DependencyReady] Email queue failed: ${err.message}`);
		return false;
	}
}
function calculateDeliveryStatus(inAppSuccess, emailSuccess) {
	if (!inAppSuccess && !emailSuccess) return "failed";
	if (inAppSuccess && emailSuccess) return "pending";
	return "partial";
}
/**
* Load and validate user for notification.
* Returns null if user doesn't exist, is inactive, or belongs to different company.
*/
async function loadAndValidateUser(db, userId, companyId) {
	const user = await db.prepare(`SELECT id, email, name, company_id, status
     FROM users WHERE id = ?`).bind(userId).first();
	if (!user) return null;
	if (user.status && user.status !== "active") return null;
	if (user.company_id !== companyId) {
		console.error(`[DependencyReady] Cross-company recipient blocked: user=${userId} userCompany=${user.company_id} expected=${companyId}`);
		return null;
	}
	if (!user.email || !user.email.includes("@")) return null;
	return user;
}
/**
* Create an in-app notification.
* Same pattern as activity-assignment-notification-service.ts.
*/
async function createInAppNotification(db, input) {
	try {
		const notifId = generateId();
		await db.prepare(`INSERT INTO notifications (id, company_id, user_id, project_id, type, title, message, link, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`).bind(notifId, input.company_id, input.user_id, input.project_id, input.type, input.title, input.message, input.link || null, nowISO()).run();
		return true;
	} catch (err) {
		console.error(`[DependencyReady] In-app notification failed: ${err.message}`);
		return false;
	}
}
function buildDependencyReadyMessage(input) {
	const parts = [`Your activity "${input.task_name}" is now ready to start.`];
	parts.push(`All required predecessors have been completed.`);
	parts.push(`Project: ${input.project_name} (${input.project_number})`);
	parts.push(`Completed Predecessor: ${input.predecessor_task_name}`);
	if (input.planned_start) parts.push(`Planned Start: ${input.planned_start}`);
	if (input.planned_finish) parts.push(`Target Finish: ${input.planned_finish}`);
	if (input.project_deadline) parts.push(`Project Deadline: ${input.project_deadline}`);
	return parts.join("\n");
}
/**
* Build HTML email for dependency-ready notification.
* Uses MfgCal branding consistent with Phase 8.5 templates.
*
* Includes:
*   - Project name/number
*   - Activity name
*   - Completed predecessor
*   - Planned start
*   - Target finish
*   - Project deadline
*   - Direct Activity Workspace link
*/
function buildDependencyReadyEmailHtml(input) {
	const activityLink = `${BASE_URL}/workspace/projects/${input.project_id}/activities/${input.task_id}/`;
	const predecessorRow = `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Completed Predecessor</td><td style="padding:10px 0">${escHtml(input.predecessor_task_name)}${input.predecessor_task_code ? ` (${escHtml(input.predecessor_task_code)})` : ""}</td></tr>`;
	const startRow = input.planned_start ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Planned Start</td><td style="padding:10px 0">${formatDisplayDate(input.planned_start)}</td></tr>` : "";
	const finishRow = input.planned_finish ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Target Finish</td><td style="padding:10px 0;font-weight:600">${formatDisplayDate(input.planned_finish)}</td></tr>` : "";
	const deadlineRow = input.project_deadline ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Project Deadline</td><td style="padding:10px 0;color:#dc2626;font-weight:500">${formatDisplayDate(input.project_deadline)}</td></tr>` : "";
	const priorityRow = input.priority ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Priority</td><td style="padding:10px 0">${escHtml(formatStatus(input.priority))}</td></tr>` : "";
	return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f4f4f5;color:#18181b">
<div style="max-width:600px;margin:0 auto;padding:32px 16px">
  <div style="background:#fff;border-radius:12px;border:1px solid #e4e4e7;padding:32px">
    <div style="background:#ecfdf5;border:1px solid #a7f3d0;border-radius:8px;padding:12px 16px;margin-bottom:24px">
      <p style="margin:0;font-size:14px;color:#065f46;font-weight:500">✅ Your activity is now ready to start</p>
    </div>
    <h1 style="font-size:20px;margin:0 0 8px;color:#18181b">${escHtml(input.task_name)}</h1>
    <p style="color:#71717a;font-size:14px;margin:0 0 24px">Hi ${escHtml(input.recipient.name)},</p>
    <p style="font-size:14px;line-height:1.6;margin:0 0 20px">All required predecessor activities have been completed. Your activity is now ready for execution.</p>
    <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:24px">
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Project</td><td style="padding:10px 0;font-weight:500">${escHtml(input.project_name)} (${escHtml(input.project_number)})</td></tr>
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Activity</td><td style="padding:10px 0">${escHtml(input.task_name)}${input.task_code ? ` (${escHtml(input.task_code)})` : ""}</td></tr>
      ${predecessorRow}${startRow}${finishRow}${deadlineRow}${priorityRow}
    </table>
    <a href="${activityLink}" style="display:inline-block;padding:12px 24px;background:#059669;color:#fff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:500">Start Activity →</a>
  </div>
  <p style="text-align:center;font-size:12px;color:#a1a1aa;margin:16px 0 0">Sent by <a href="${BASE_URL}" style="color:#6366f1;text-decoration:none">MfgCal</a></p>
</div></body></html>`;
}
//#endregion
export { notifyEligibleSuccessors };
