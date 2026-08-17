globalThis.process ??= {};
globalThis.process.env ??= {};
//#region src/lib/project-instance/activity-assignment-notification-service.ts
var BASE_URL = "https://mfgcal.com";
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
* Generate idempotency key for assignment communications.
* Uses assignment_history_id as the event identity (not due date).
* This ensures each real ownership event is independently communicable.
*/
function generateAssignmentIdempotencyKey(projectId, taskId, communicationType, assignmentHistoryId) {
	return `auto:${projectId}:${taskId}:${communicationType}:${assignmentHistoryId}`;
}
/**
* Create an ASSIGNMENT notification for initial assignment (NULL → User).
*
* New assignee receives: In-App + Email
* Communication failure does NOT affect ownership.
*/
async function createAssignmentNotification(db, input) {
	const result = {
		success: false,
		communication_id: null,
		new_assignee_notified: false,
		old_assignee_notified: false,
		email_queued: false
	};
	try {
		const newUser = await loadAndValidateUser(db, input.new_user_id, input.company_id);
		if (!newUser) {
			result.error = "New assignee not found, inactive, or cross-company";
			console.error(`[AssignmentNotification] ${result.error}: user=${input.new_user_id} company=${input.company_id}`);
			return result;
		}
		const idempotencyKey = generateAssignmentIdempotencyKey(input.project_id, input.task_id, "assignment", input.assignment_history_id);
		if (await db.prepare(`SELECT 1 FROM activity_communications WHERE idempotency_key = ? LIMIT 1`).bind(idempotencyKey).first()) {
			result.success = true;
			result.error = "Already sent (idempotency)";
			return result;
		}
		const communicationId = generateId();
		const now = nowISO();
		const subject = `Activity Assigned: ${input.task_name} — ${input.project_name}`;
		const message = buildAssignmentMessage(input);
		await db.prepare(`INSERT INTO activity_communications
         (id, company_id, project_id, task_id, communication_type, communication_source,
          subject, message, send_in_app, send_email, delivery_status, idempotency_key,
          effective_due_date, sent_by, created_at)
       VALUES (?, ?, ?, ?, 'assignment', 'automatic', ?, ?, 1, 1, 'pending', ?, ?, 'system', ?)`).bind(communicationId, input.company_id, input.project_id, input.task_id, subject, message, idempotencyKey, input.planned_finish || null, now).run();
		result.communication_id = communicationId;
		const recipientId = generateId();
		await db.prepare(`INSERT INTO activity_communication_recipients
         (id, communication_id, recipient_user_id, recipient_type, delivery_channel,
          in_app_status, email_status, created_at)
       VALUES (?, ?, ?, 'to', 'both', 'pending', 'queued', ?)`).bind(recipientId, communicationId, input.new_user_id, now).run();
		const notifSuccess = await createInAppNotification(db, {
			company_id: input.company_id,
			project_id: input.project_id,
			user_id: input.new_user_id,
			title: "Activity Assigned",
			message: `You are now responsible for ${input.task_name} in ${input.project_name}.`,
			link: `/workspace/projects/${input.project_id}/activities/${input.task_id}/`,
			type: "project_activity_assigned"
		});
		if (notifSuccess) {
			result.new_assignee_notified = true;
			await db.prepare(`UPDATE activity_communication_recipients SET in_app_status = 'created' WHERE id = ?`).bind(recipientId).run();
		} else await db.prepare(`UPDATE activity_communication_recipients SET in_app_status = 'failed' WHERE id = ?`).bind(recipientId).run();
		const emailSuccess = await queueAssignmentEmail(db, {
			company_id: input.company_id,
			project_id: input.project_id,
			recipient_email: newUser.email,
			subject,
			body_html: buildAssignmentEmailHtml(input, newUser.name),
			communication_id: communicationId,
			recipient_id: recipientId
		});
		if (emailSuccess) result.email_queued = true;
		else await db.prepare(`UPDATE activity_communication_recipients SET email_status = 'failed' WHERE id = ?`).bind(recipientId).run();
		const deliveryStatus = calculateDeliveryStatus(notifSuccess, emailSuccess, true, true);
		await db.prepare(`UPDATE activity_communications SET delivery_status = ? WHERE id = ?`).bind(deliveryStatus, communicationId).run();
		result.success = true;
	} catch (err) {
		result.error = err.message || "Unknown error";
		console.error(`[AssignmentNotification] Failed for task=${input.task_id}: ${result.error}`);
	}
	return result;
}
/**
* Create a REASSIGNMENT notification (User A → User B).
*
* New assignee receives: In-App + Email
* Old assignee receives: In-App ONLY (no email)
* Same-user reassignment (A → A): NO notification.
*/
async function createReassignmentNotification(db, input) {
	const result = {
		success: false,
		communication_id: null,
		new_assignee_notified: false,
		old_assignee_notified: false,
		email_queued: false
	};
	try {
		if (input.old_user_id === input.new_user_id) {
			result.success = true;
			result.error = "Same user — no reassignment notification needed";
			return result;
		}
		const newUser = await loadAndValidateUser(db, input.new_user_id, input.company_id);
		if (!newUser) {
			result.error = "New assignee not found, inactive, or cross-company";
			console.error(`[ReassignmentNotification] ${result.error}: user=${input.new_user_id}`);
			return result;
		}
		const idempotencyKey = generateAssignmentIdempotencyKey(input.project_id, input.task_id, "reassignment", input.assignment_history_id);
		if (await db.prepare(`SELECT 1 FROM activity_communications WHERE idempotency_key = ? LIMIT 1`).bind(idempotencyKey).first()) {
			result.success = true;
			result.error = "Already sent (idempotency)";
			return result;
		}
		const communicationId = generateId();
		const now = nowISO();
		const subject = `Activity Reassigned to You: ${input.task_name} — ${input.project_name}`;
		const message = buildReassignmentMessage(input);
		await db.prepare(`INSERT INTO activity_communications
         (id, company_id, project_id, task_id, communication_type, communication_source,
          subject, message, send_in_app, send_email, delivery_status, idempotency_key,
          effective_due_date, sent_by, created_at)
       VALUES (?, ?, ?, ?, 'reassignment', 'automatic', ?, ?, 1, 1, 'pending', ?, ?, 'system', ?)`).bind(communicationId, input.company_id, input.project_id, input.task_id, subject, message, idempotencyKey, input.planned_finish || null, now).run();
		result.communication_id = communicationId;
		const newRecipientId = generateId();
		await db.prepare(`INSERT INTO activity_communication_recipients
         (id, communication_id, recipient_user_id, recipient_type, delivery_channel,
          in_app_status, email_status, created_at)
       VALUES (?, ?, ?, 'to', 'both', 'pending', 'queued', ?)`).bind(newRecipientId, communicationId, input.new_user_id, now).run();
		const oldUser = await loadAndValidateUser(db, input.old_user_id, input.company_id);
		let oldRecipientId = null;
		if (oldUser) {
			oldRecipientId = generateId();
			await db.prepare(`INSERT INTO activity_communication_recipients
           (id, communication_id, recipient_user_id, recipient_type, delivery_channel,
            in_app_status, email_status, created_at)
         VALUES (?, ?, ?, 'cc', 'in_app', 'pending', NULL, ?)`).bind(oldRecipientId, communicationId, input.old_user_id, now).run();
		}
		const newNotifSuccess = await createInAppNotification(db, {
			company_id: input.company_id,
			project_id: input.project_id,
			user_id: input.new_user_id,
			title: "Activity Reassigned to You",
			message: `You are now responsible for ${input.task_name} in ${input.project_name}.`,
			link: `/workspace/projects/${input.project_id}/activities/${input.task_id}/`,
			type: "project_activity_reassigned"
		});
		if (newNotifSuccess) {
			result.new_assignee_notified = true;
			await db.prepare(`UPDATE activity_communication_recipients SET in_app_status = 'created' WHERE id = ?`).bind(newRecipientId).run();
		} else await db.prepare(`UPDATE activity_communication_recipients SET in_app_status = 'failed' WHERE id = ?`).bind(newRecipientId).run();
		if (oldUser && oldRecipientId) if (await createInAppNotification(db, {
			company_id: input.company_id,
			project_id: input.project_id,
			user_id: input.old_user_id,
			title: "Activity Reassigned",
			message: `${input.task_name} has been reassigned from you to ${newUser.name}.`,
			link: `/workspace/projects/${input.project_id}/activities/${input.task_id}/`,
			type: "project_activity_reassigned_from"
		})) {
			result.old_assignee_notified = true;
			await db.prepare(`UPDATE activity_communication_recipients SET in_app_status = 'created' WHERE id = ?`).bind(oldRecipientId).run();
		} else await db.prepare(`UPDATE activity_communication_recipients SET in_app_status = 'failed' WHERE id = ?`).bind(oldRecipientId).run();
		const emailSuccess = await queueAssignmentEmail(db, {
			company_id: input.company_id,
			project_id: input.project_id,
			recipient_email: newUser.email,
			subject,
			body_html: buildReassignmentEmailHtml(input, newUser.name),
			communication_id: communicationId,
			recipient_id: newRecipientId
		});
		if (emailSuccess) result.email_queued = true;
		else await db.prepare(`UPDATE activity_communication_recipients SET email_status = 'failed' WHERE id = ?`).bind(newRecipientId).run();
		const deliveryStatus = calculateDeliveryStatus(newNotifSuccess, emailSuccess, true, true);
		await db.prepare(`UPDATE activity_communications SET delivery_status = ? WHERE id = ?`).bind(deliveryStatus, communicationId).run();
		result.success = true;
	} catch (err) {
		result.error = err.message || "Unknown error";
		console.error(`[ReassignmentNotification] Failed for task=${input.task_id}: ${result.error}`);
	}
	return result;
}
/**
* Create an UNASSIGNMENT notification (User → NULL).
*
* Old assignee receives: In-App ONLY (no email, no NULL-recipient email)
*/
async function createUnassignmentNotification(db, input) {
	const result = {
		success: false,
		communication_id: null,
		new_assignee_notified: false,
		old_assignee_notified: false,
		email_queued: false
	};
	try {
		if (!await loadAndValidateUser(db, input.old_user_id, input.company_id)) {
			result.error = "Old assignee not found, inactive, or cross-company";
			console.error(`[UnassignmentNotification] ${result.error}: user=${input.old_user_id}`);
			return result;
		}
		const idempotencyKey = generateAssignmentIdempotencyKey(input.project_id, input.task_id, "unassignment", input.assignment_history_id);
		if (await db.prepare(`SELECT 1 FROM activity_communications WHERE idempotency_key = ? LIMIT 1`).bind(idempotencyKey).first()) {
			result.success = true;
			result.error = "Already sent (idempotency)";
			return result;
		}
		const communicationId = generateId();
		const now = nowISO();
		const subject = `Activity Unassigned: ${input.task_name} — ${input.project_name}`;
		const message = `${input.task_name} is no longer assigned to you.`;
		await db.prepare(`INSERT INTO activity_communications
         (id, company_id, project_id, task_id, communication_type, communication_source,
          subject, message, send_in_app, send_email, delivery_status, idempotency_key,
          effective_due_date, sent_by, created_at)
       VALUES (?, ?, ?, ?, 'unassignment', 'automatic', ?, ?, 1, 0, 'pending', ?, ?, 'system', ?)`).bind(communicationId, input.company_id, input.project_id, input.task_id, subject, message, idempotencyKey, input.planned_finish || null, now).run();
		result.communication_id = communicationId;
		const recipientId = generateId();
		await db.prepare(`INSERT INTO activity_communication_recipients
         (id, communication_id, recipient_user_id, recipient_type, delivery_channel,
          in_app_status, email_status, created_at)
       VALUES (?, ?, ?, 'to', 'in_app', 'pending', NULL, ?)`).bind(recipientId, communicationId, input.old_user_id, now).run();
		const notifSuccess = await createInAppNotification(db, {
			company_id: input.company_id,
			project_id: input.project_id,
			user_id: input.old_user_id,
			title: "Activity Unassigned",
			message: `${input.task_name} is no longer assigned to you.`,
			link: `/workspace/projects/${input.project_id}/activities/${input.task_id}/`,
			type: "project_activity_unassigned"
		});
		if (notifSuccess) {
			result.old_assignee_notified = true;
			await db.prepare(`UPDATE activity_communication_recipients SET in_app_status = 'created' WHERE id = ?`).bind(recipientId).run();
		} else await db.prepare(`UPDATE activity_communication_recipients SET in_app_status = 'failed' WHERE id = ?`).bind(recipientId).run();
		const deliveryStatus = notifSuccess ? "sent" : "failed";
		await db.prepare(`UPDATE activity_communications SET delivery_status = ? WHERE id = ?`).bind(deliveryStatus, communicationId).run();
		result.success = true;
	} catch (err) {
		result.error = err.message || "Unknown error";
		console.error(`[UnassignmentNotification] Failed for task=${input.task_id}: ${result.error}`);
	}
	return result;
}
/**
* Process assignment notifications for bulk operations (execution start, repair).
*
* Creates one communication per activity (preserves activity-level audit history).
* Each activity gets its own email (architecture correctness over premature digest).
*
* NOTE: Future Phase 8.7 may consolidate emails per user for bulk operations.
* The current architecture does not cleanly support one email representing
* multiple activity_communications records.
*/
async function createBulkAssignmentNotifications(db, input) {
	const { company_id, project_id, project_name, project_number, performed_by, entries } = input;
	const result = {
		total: entries.length,
		notified: 0,
		failed: 0,
		skipped: 0,
		details: []
	};
	if (entries.length === 0) return result;
	const projectDeadline = (await db.prepare(`SELECT deadline FROM projects WHERE id = ? AND company_id = ?`).bind(project_id, company_id).first())?.deadline || null;
	const taskDetailsMap = await batchLoadTaskDetails(db, company_id, entries.map((a) => a.task_id));
	for (const entry of entries) {
		if (!entry.assigned_user_id) {
			result.skipped++;
			result.details.push({
				task_id: entry.task_id,
				result: {
					success: true,
					communication_id: null,
					new_assignee_notified: false,
					old_assignee_notified: false,
					email_queued: false,
					error: "No user assigned"
				}
			});
			continue;
		}
		const taskDetail = taskDetailsMap.get(entry.task_id);
		const notifResult = await createAssignmentNotification(db, {
			company_id,
			project_id,
			task_id: entry.task_id,
			task_name: entry.task_name,
			project_name,
			project_number,
			assignment_history_id: entry.assignment_history_id,
			department_name: entry.department_name,
			planned_start: taskDetail?.planned_start || null,
			planned_finish: taskDetail?.planned_finish || null,
			priority: taskDetail?.priority || null,
			status: taskDetail?.status || null,
			project_deadline: projectDeadline,
			performed_by,
			performed_by_name: null,
			new_user_id: entry.assigned_user_id
		});
		result.details.push({
			task_id: entry.task_id,
			result: notifResult
		});
		if (notifResult.success && !notifResult.error?.includes("idempotency")) result.notified++;
		else if (notifResult.error?.includes("idempotency")) result.skipped++;
		else result.failed++;
	}
	return result;
}
/**
* Dispatch the correct assignment notification based on old/new user state.
* Called by reassignActivity() after successful ownership mutation.
*
* Determines notification type automatically:
*   - NULL → User: createAssignmentNotification
*   - User → NULL: createUnassignmentNotification
*   - User A → User B: createReassignmentNotification
*   - Same user or department-only: no notification
*/
async function dispatchAssignmentNotification(db, input) {
	const notifType = determineNotificationType(input.old_user_id, input.new_user_id);
	if (!notifType) return {
		success: true,
		communication_id: null,
		new_assignee_notified: false,
		old_assignee_notified: false,
		email_queued: false,
		error: "No user change — notification not needed"
	};
	const taskDetail = await db.prepare(`SELECT planned_start, planned_finish, priority, status
     FROM project_tasks WHERE id = ? AND company_id = ?`).bind(input.task_id, input.company_id).first();
	let performedByName = null;
	if (input.performed_by && input.performed_by !== "system") performedByName = (await db.prepare(`SELECT name FROM users WHERE id = ?`).bind(input.performed_by).first())?.name || null;
	const projectRow = await db.prepare(`SELECT deadline FROM projects WHERE id = ? AND company_id = ?`).bind(input.project_id, input.company_id).first();
	const baseInput = {
		company_id: input.company_id,
		project_id: input.project_id,
		task_id: input.task_id,
		task_name: input.task_name,
		project_name: input.project_name,
		project_number: input.project_number,
		assignment_history_id: input.assignment_history_id,
		department_name: input.department_name,
		planned_start: taskDetail?.planned_start || null,
		planned_finish: taskDetail?.planned_finish || null,
		priority: taskDetail?.priority || null,
		status: taskDetail?.status || null,
		project_deadline: projectRow?.deadline || null,
		performed_by: input.performed_by,
		performed_by_name: performedByName
	};
	switch (notifType) {
		case "assignment": return createAssignmentNotification(db, {
			...baseInput,
			new_user_id: input.new_user_id
		});
		case "reassignment": return createReassignmentNotification(db, {
			...baseInput,
			old_user_id: input.old_user_id,
			new_user_id: input.new_user_id
		});
		case "unassignment": return createUnassignmentNotification(db, {
			...baseInput,
			old_user_id: input.old_user_id
		});
		default: return {
			success: true,
			communication_id: null,
			new_assignee_notified: false,
			old_assignee_notified: false,
			email_queued: false
		};
	}
}
/**
* Determine the correct notification action based on old/new user state.
* Called by ownership service after mutation succeeds.
*
* Returns null if no notification is needed (e.g., same user, department-only change).
*/
function determineNotificationType(oldUserId, newUserId) {
	if (oldUserId === newUserId) return null;
	if (!oldUserId && newUserId) return "assignment";
	if (oldUserId && !newUserId) return "unassignment";
	if (oldUserId && newUserId && oldUserId !== newUserId) return "reassignment";
	return null;
}
/**
* Load and validate a user for notification.
* Returns null if user doesn't exist, is inactive, or belongs to different company.
*/
async function loadAndValidateUser(db, userId, companyId) {
	const user = await db.prepare(`SELECT id, email, name, company_id, status
     FROM users WHERE id = ?`).bind(userId).first();
	if (!user) return null;
	if (user.status && user.status !== "active") return null;
	if (user.company_id !== companyId) {
		console.error(`[AssignmentNotification] Cross-company recipient blocked: user=${userId} userCompany=${user.company_id} expected=${companyId}`);
		return null;
	}
	if (!user.email || !user.email.includes("@")) return null;
	return user;
}
/**
* Batch load task details for bulk operations.
*/
async function batchLoadTaskDetails(db, companyId, taskIds) {
	const map = /* @__PURE__ */ new Map();
	if (taskIds.length === 0) return map;
	const BATCH_SIZE = 50;
	for (let i = 0; i < taskIds.length; i += BATCH_SIZE) {
		const batch = taskIds.slice(i, i + BATCH_SIZE);
		const placeholders = batch.map(() => "?").join(",");
		const rows = await db.prepare(`SELECT id, planned_start, planned_finish, priority, status
       FROM project_tasks WHERE id IN (${placeholders}) AND company_id = ?`).bind(...batch, companyId).all();
		for (const row of rows.results || []) map.set(row.id, {
			planned_start: row.planned_start,
			planned_finish: row.planned_finish,
			priority: row.priority,
			status: row.status
		});
	}
	return map;
}
/**
* Create an in-app notification in the existing notifications table.
* Same pattern as activity-reminder-processor.ts.
*/
async function createInAppNotification(db, input) {
	try {
		const notifId = generateId();
		await db.prepare(`INSERT INTO notifications (id, company_id, user_id, project_id, type, title, message, link, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`).bind(notifId, input.company_id, input.user_id, input.project_id, input.type, input.title, input.message, input.link || null, nowISO()).run();
		return true;
	} catch (err) {
		console.error(`[AssignmentNotification] In-app notification failed: ${err.message}`);
		return false;
	}
}
/**
* Queue an assignment email using the existing email_queue table.
* Same pattern as activity-reminder-processor.ts.
*/
async function queueAssignmentEmail(db, input) {
	try {
		const emailId = generateId();
		await db.prepare(`INSERT INTO email_queue
         (id, company_id, rfq_id, recipient_email, email_type, subject, body_html,
          status, retry_count, created_at,
          activity_communication_id, activity_communication_recipient_id)
       VALUES (?, ?, NULL, ?, ?, ?, ?, 'pending', 0, ?, ?, ?)`).bind(emailId, input.company_id, input.recipient_email, "project_activity_assigned", input.subject, input.body_html, nowISO(), input.communication_id, input.recipient_id).run();
		return true;
	} catch (err) {
		console.error(`[AssignmentNotification] Email queue failed: ${err.message}`);
		return false;
	}
}
/**
* Calculate delivery status based on channel results.
* Reuses Phase 8.2/8.4 semantics exactly.
*/
function calculateDeliveryStatus(inAppSuccess, emailSuccess, sendInApp, sendEmail) {
	if (!inAppSuccess && !emailSuccess) return "failed";
	if (sendInApp && sendEmail) {
		if (inAppSuccess && emailSuccess) return "pending";
		return "partial";
	}
	if (sendInApp && !sendEmail) return inAppSuccess ? "sent" : "failed";
	return emailSuccess ? "pending" : "failed";
}
function buildAssignmentMessage(input) {
	const parts = [`You have been assigned responsibility for activity "${input.task_name}".`];
	parts.push(`Project: ${input.project_name} (${input.project_number})`);
	if (input.department_name) parts.push(`Department: ${input.department_name}`);
	if (input.planned_start) parts.push(`Planned Start: ${input.planned_start}`);
	if (input.planned_finish) parts.push(`Planned Finish: ${input.planned_finish}`);
	if (input.priority) parts.push(`Priority: ${input.priority}`);
	if (input.status) parts.push(`Status: ${input.status}`);
	return parts.join("\n");
}
function buildReassignmentMessage(input) {
	const parts = [`Activity "${input.task_name}" has been reassigned to you.`];
	parts.push(`Project: ${input.project_name} (${input.project_number})`);
	if (input.department_name) parts.push(`Department: ${input.department_name}`);
	if (input.planned_start) parts.push(`Planned Start: ${input.planned_start}`);
	if (input.planned_finish) parts.push(`Planned Finish: ${input.planned_finish}`);
	if (input.priority) parts.push(`Priority: ${input.priority}`);
	if (input.status) parts.push(`Status: ${input.status}`);
	if (input.performed_by_name) parts.push(`Reassigned by: ${input.performed_by_name}`);
	return parts.join("\n");
}
/**
* Build HTML email for ASSIGNMENT notification.
* Uses MfgCal branding consistent with Phase 8.4 templates.
*/
function buildAssignmentEmailHtml(input, recipientName) {
	const activityLink = `${BASE_URL}/workspace/projects/${input.project_id}/activities/${input.task_id}/`;
	const deptRow = input.department_name ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Department</td><td style="padding:10px 0">${escHtml(input.department_name)}</td></tr>` : "";
	const startRow = input.planned_start ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Planned Start</td><td style="padding:10px 0">${formatDisplayDate(input.planned_start)}</td></tr>` : "";
	const finishRow = input.planned_finish ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Planned Finish</td><td style="padding:10px 0">${formatDisplayDate(input.planned_finish)}</td></tr>` : "";
	const deadlineRow = input.project_deadline ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Project Deadline</td><td style="padding:10px 0;color:#dc2626;font-weight:500">${formatDisplayDate(input.project_deadline)}</td></tr>` : "";
	const priorityRow = input.priority ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Priority</td><td style="padding:10px 0">${escHtml(formatStatus(input.priority))}</td></tr>` : "";
	const statusRow = input.status ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Status</td><td style="padding:10px 0">${escHtml(formatStatus(input.status))}</td></tr>` : "";
	return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f4f4f5;color:#18181b">
<div style="max-width:600px;margin:0 auto;padding:32px 16px">
  <div style="background:#fff;border-radius:12px;border:1px solid #e4e4e7;padding:32px">
    <h1 style="font-size:20px;margin:0 0 8px;color:#18181b">Activity Assigned</h1>
    <p style="color:#71717a;font-size:14px;margin:0 0 24px">Hi ${escHtml(recipientName)},</p>
    <p style="font-size:14px;line-height:1.6;margin:0 0 20px">You have been assigned responsibility for this project activity.</p>
    <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:24px">
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Project</td><td style="padding:10px 0;font-weight:500">${escHtml(input.project_name)} (${escHtml(input.project_number)})</td></tr>
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Activity</td><td style="padding:10px 0">${escHtml(input.task_name)}</td></tr>
      ${deptRow}${startRow}${finishRow}${deadlineRow}${priorityRow}${statusRow}
    </table>
    <a href="${activityLink}" style="display:inline-block;padding:12px 24px;background:#6366f1;color:#fff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:500">View Activity</a>
  </div>
  <p style="text-align:center;font-size:12px;color:#a1a1aa;margin:16px 0 0">Sent by <a href="${BASE_URL}" style="color:#6366f1;text-decoration:none">MfgCal</a></p>
</div></body></html>`;
}
/**
* Build HTML email for REASSIGNMENT notification.
* Sent only to the NEW assignee.
*/
function buildReassignmentEmailHtml(input, recipientName) {
	const activityLink = `${BASE_URL}/workspace/projects/${input.project_id}/activities/${input.task_id}/`;
	const deptRow = input.department_name ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Department</td><td style="padding:10px 0">${escHtml(input.department_name)}</td></tr>` : "";
	const startRow = input.planned_start ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Planned Start</td><td style="padding:10px 0">${formatDisplayDate(input.planned_start)}</td></tr>` : "";
	const finishRow = input.planned_finish ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Planned Finish</td><td style="padding:10px 0">${formatDisplayDate(input.planned_finish)}</td></tr>` : "";
	const deadlineRow = input.project_deadline ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Project Deadline</td><td style="padding:10px 0;color:#dc2626;font-weight:500">${formatDisplayDate(input.project_deadline)}</td></tr>` : "";
	const priorityRow = input.priority ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Priority</td><td style="padding:10px 0">${escHtml(formatStatus(input.priority))}</td></tr>` : "";
	const statusRow = input.status ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Status</td><td style="padding:10px 0">${escHtml(formatStatus(input.status))}</td></tr>` : "";
	const performerRow = input.performed_by_name ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Reassigned by</td><td style="padding:10px 0">${escHtml(input.performed_by_name)}</td></tr>` : "";
	return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f4f4f5;color:#18181b">
<div style="max-width:600px;margin:0 auto;padding:32px 16px">
  <div style="background:#fff;border-radius:12px;border:1px solid #e4e4e7;padding:32px">
    <h1 style="font-size:20px;margin:0 0 8px;color:#18181b">Activity Reassigned to You</h1>
    <p style="color:#71717a;font-size:14px;margin:0 0 24px">Hi ${escHtml(recipientName)},</p>
    <p style="font-size:14px;line-height:1.6;margin:0 0 20px">This activity has been reassigned to you.</p>
    <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:24px">
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Project</td><td style="padding:10px 0;font-weight:500">${escHtml(input.project_name)} (${escHtml(input.project_number)})</td></tr>
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Activity</td><td style="padding:10px 0">${escHtml(input.task_name)}</td></tr>
      ${deptRow}${startRow}${finishRow}${deadlineRow}${priorityRow}${statusRow}${performerRow}
    </table>
    <a href="${activityLink}" style="display:inline-block;padding:12px 24px;background:#6366f1;color:#fff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:500">View Activity</a>
  </div>
  <p style="text-align:center;font-size:12px;color:#a1a1aa;margin:16px 0 0">Sent by <a href="${BASE_URL}" style="color:#6366f1;text-decoration:none">MfgCal</a></p>
</div></body></html>`;
}
//#endregion
export { createBulkAssignmentNotifications as n, dispatchAssignmentNotification as r, createAssignmentNotification as t };
