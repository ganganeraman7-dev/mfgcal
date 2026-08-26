globalThis.process ??= {};
globalThis.process.env ??= {};
//#region src/lib/project-instance/activity-approval-notification-service.ts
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
/**
* Generate idempotency key for approval communications.
* Uses approval_id + communication_type as the event identity.
* This ensures each real approval event is independently communicable,
* and duplicate API calls do NOT produce duplicate notifications.
*/
function generateApprovalIdempotencyKey(projectId, taskId, communicationType, approvalId) {
	return `auto:${projectId}:${taskId}:${communicationType}:${approvalId}`;
}
/**
* Notify the approver that an activity requires their approval.
*
* Called after createApprovalRequest or requestManualApproval succeeds.
* Sends: In-App + Email to the resolved approver.
*
* Context provided to approver:
*   - Project name/number
*   - Activity name/code
*   - Responsible department
*   - Assigned user
*   - Planned dates
*   - Evidence count
*   - Requested by (who submitted)
*   - Direct link to Approval Inbox
*/
async function notifyApprovalRequested(db, input) {
	const result = {
		success: false,
		communication_id: null,
		recipients_notified: 0,
		email_queued: false
	};
	try {
		const approver = await loadAndValidateUser(db, input.approver_user_id, input.company_id);
		if (!approver) {
			result.error = "Approver not found, inactive, or cross-company";
			console.error(`[ApprovalNotification] ${result.error}: user=${input.approver_user_id} company=${input.company_id}`);
			return result;
		}
		const idempotencyKey = generateApprovalIdempotencyKey(input.project_id, input.task_id, "approval_requested", input.approval_id);
		if (await db.prepare(`SELECT 1 FROM activity_communications WHERE idempotency_key = ? LIMIT 1`).bind(idempotencyKey).first()) {
			result.success = true;
			result.error = "Already sent (idempotency)";
			return result;
		}
		const communicationId = generateId();
		const now = nowISO();
		const subject = `Approval Required: ${input.task_name} — ${input.project_name}`;
		const message = buildApprovalRequestedMessage(input);
		await db.prepare(`INSERT INTO activity_communications
         (id, company_id, project_id, task_id, communication_type, communication_source,
          subject, message, send_in_app, send_email, delivery_status, idempotency_key,
          effective_due_date, sent_by, created_at)
       VALUES (?, ?, ?, ?, 'approval_requested', 'automatic', ?, ?, 1, 1, 'pending', ?, ?, 'system', ?)`).bind(communicationId, input.company_id, input.project_id, input.task_id, subject, message, idempotencyKey, input.planned_finish || null, now).run();
		result.communication_id = communicationId;
		const recipientId = generateId();
		await db.prepare(`INSERT INTO activity_communication_recipients
         (id, communication_id, recipient_user_id, recipient_type, delivery_channel,
          in_app_status, email_status, created_at)
       VALUES (?, ?, ?, 'to', 'both', 'pending', 'queued', ?)`).bind(recipientId, communicationId, input.approver_user_id, now).run();
		const notifSuccess = await createInAppNotification(db, {
			company_id: input.company_id,
			project_id: input.project_id,
			user_id: input.approver_user_id,
			title: "Approval Required",
			message: `${input.task_name} in ${input.project_name} requires your approval. ${input.evidence_count} evidence document(s) submitted.`,
			link: `/workspace/approvals/?approval_id=${input.approval_id}`,
			type: "approval_requested"
		});
		if (notifSuccess) {
			result.recipients_notified = 1;
			await db.prepare(`UPDATE activity_communication_recipients SET in_app_status = 'created' WHERE id = ?`).bind(recipientId).run();
		} else await db.prepare(`UPDATE activity_communication_recipients SET in_app_status = 'failed' WHERE id = ?`).bind(recipientId).run();
		const emailSuccess = await queueApprovalEmail(db, {
			company_id: input.company_id,
			project_id: input.project_id,
			recipient_email: approver.email,
			subject,
			body_html: buildApprovalRequestedEmailHtml(input, approver.name),
			communication_id: communicationId,
			recipient_id: recipientId,
			email_type: "approval_requested"
		});
		if (emailSuccess) result.email_queued = true;
		else await db.prepare(`UPDATE activity_communication_recipients SET email_status = 'failed' WHERE id = ?`).bind(recipientId).run();
		const deliveryStatus = calculateDeliveryStatus(notifSuccess, emailSuccess);
		await db.prepare(`UPDATE activity_communications SET delivery_status = ? WHERE id = ?`).bind(deliveryStatus, communicationId).run();
		result.success = true;
	} catch (err) {
		result.error = err.message || "Unknown error";
		console.error(`[ApprovalNotification] notifyApprovalRequested failed: ${result.error}`);
	}
	return result;
}
/**
* Notify the approver that a previously rejected activity has been resubmitted.
*
* Called after requestManualApproval succeeds when a previous rejection exists.
* Sends: In-App + Email to approver.
* Includes previous rejection context.
*/
async function notifyApprovalResubmitted(db, input) {
	const result = {
		success: false,
		communication_id: null,
		recipients_notified: 0,
		email_queued: false
	};
	try {
		const approver = await loadAndValidateUser(db, input.approver_user_id, input.company_id);
		if (!approver) {
			result.error = "Approver not found, inactive, or cross-company";
			console.error(`[ApprovalNotification] ${result.error}: user=${input.approver_user_id}`);
			return result;
		}
		const idempotencyKey = generateApprovalIdempotencyKey(input.project_id, input.task_id, "approval_resubmitted", input.approval_id);
		if (await db.prepare(`SELECT 1 FROM activity_communications WHERE idempotency_key = ? LIMIT 1`).bind(idempotencyKey).first()) {
			result.success = true;
			result.error = "Already sent (idempotency)";
			return result;
		}
		const communicationId = generateId();
		const now = nowISO();
		const subject = `Activity Resubmitted for Approval: ${input.task_name} — ${input.project_name}`;
		const message = buildResubmittedMessage(input);
		await db.prepare(`INSERT INTO activity_communications
         (id, company_id, project_id, task_id, communication_type, communication_source,
          subject, message, send_in_app, send_email, delivery_status, idempotency_key,
          effective_due_date, sent_by, created_at)
       VALUES (?, ?, ?, ?, 'approval_resubmitted', 'automatic', ?, ?, 1, 1, 'pending', ?, ?, 'system', ?)`).bind(communicationId, input.company_id, input.project_id, input.task_id, subject, message, idempotencyKey, input.planned_finish || null, now).run();
		result.communication_id = communicationId;
		const recipientId = generateId();
		await db.prepare(`INSERT INTO activity_communication_recipients
         (id, communication_id, recipient_user_id, recipient_type, delivery_channel,
          in_app_status, email_status, created_at)
       VALUES (?, ?, ?, 'to', 'both', 'pending', 'queued', ?)`).bind(recipientId, communicationId, input.approver_user_id, now).run();
		const notifSuccess = await createInAppNotification(db, {
			company_id: input.company_id,
			project_id: input.project_id,
			user_id: input.approver_user_id,
			title: "Activity Resubmitted for Approval",
			message: `${input.task_name} in ${input.project_name} has been corrected and resubmitted. ${input.evidence_count} evidence document(s).`,
			link: `/workspace/approvals/?approval_id=${input.approval_id}`,
			type: "approval_resubmitted"
		});
		if (notifSuccess) {
			result.recipients_notified = 1;
			await db.prepare(`UPDATE activity_communication_recipients SET in_app_status = 'created' WHERE id = ?`).bind(recipientId).run();
		} else await db.prepare(`UPDATE activity_communication_recipients SET in_app_status = 'failed' WHERE id = ?`).bind(recipientId).run();
		const emailSuccess = await queueApprovalEmail(db, {
			company_id: input.company_id,
			project_id: input.project_id,
			recipient_email: approver.email,
			subject,
			body_html: buildResubmittedEmailHtml(input, approver.name),
			communication_id: communicationId,
			recipient_id: recipientId,
			email_type: "approval_resubmitted"
		});
		if (emailSuccess) result.email_queued = true;
		else await db.prepare(`UPDATE activity_communication_recipients SET email_status = 'failed' WHERE id = ?`).bind(recipientId).run();
		const deliveryStatus = calculateDeliveryStatus(notifSuccess, emailSuccess);
		await db.prepare(`UPDATE activity_communications SET delivery_status = ? WHERE id = ?`).bind(deliveryStatus, communicationId).run();
		result.success = true;
	} catch (err) {
		result.error = err.message || "Unknown error";
		console.error(`[ApprovalNotification] notifyApprovalResubmitted failed: ${result.error}`);
	}
	return result;
}
/**
* Internal: Notify requester (and optionally assignee) of an approval decision.
*
* De-duplication: if requester === assigned_user, only one notification is sent.
*/
async function notifyApprovalDecision(db, input, communicationType) {
	const result = {
		success: false,
		communication_id: null,
		recipients_notified: 0,
		email_queued: false
	};
	try {
		const isApproved = communicationType === "approval_approved";
		const requester = await loadAndValidateUser(db, input.requester_user_id, input.company_id);
		if (!requester) {
			result.error = "Requester not found, inactive, or cross-company";
			console.error(`[ApprovalNotification] ${result.error}: user=${input.requester_user_id}`);
			return result;
		}
		const idempotencyKey = generateApprovalIdempotencyKey(input.project_id, input.task_id, communicationType, input.approval_id);
		if (await db.prepare(`SELECT 1 FROM activity_communications WHERE idempotency_key = ? LIMIT 1`).bind(idempotencyKey).first()) {
			result.success = true;
			result.error = "Already sent (idempotency)";
			return result;
		}
		const communicationId = generateId();
		const now = nowISO();
		const subject = isApproved ? `Activity Approved: ${input.task_name} — ${input.project_name}` : `Activity Rejected: ${input.task_name} — ${input.project_name}`;
		const message = buildDecisionMessage(input, isApproved);
		await db.prepare(`INSERT INTO activity_communications
         (id, company_id, project_id, task_id, communication_type, communication_source,
          subject, message, send_in_app, send_email, delivery_status, idempotency_key,
          effective_due_date, sent_by, created_at)
       VALUES (?, ?, ?, ?, ?, 'automatic', ?, ?, 1, 1, 'pending', ?, NULL, 'system', ?)`).bind(communicationId, input.company_id, input.project_id, input.task_id, communicationType, subject, message, idempotencyKey, now).run();
		result.communication_id = communicationId;
		const requesterRecipientId = generateId();
		await db.prepare(`INSERT INTO activity_communication_recipients
         (id, communication_id, recipient_user_id, recipient_type, delivery_channel,
          in_app_status, email_status, created_at)
       VALUES (?, ?, ?, 'to', 'both', 'pending', 'queued', ?)`).bind(requesterRecipientId, communicationId, input.requester_user_id, now).run();
		const requesterNotifSuccess = await createInAppNotification(db, {
			company_id: input.company_id,
			project_id: input.project_id,
			user_id: input.requester_user_id,
			title: isApproved ? "Activity Approved" : "Activity Rejected",
			message: isApproved ? `${input.task_name} in ${input.project_name} has been approved by ${input.approver_name}. Activity is now complete.` : `${input.task_name} in ${input.project_name} has been rejected by ${input.approver_name}. Reason: ${input.remarks || "No reason provided"}`,
			link: `/workspace/projects/${input.project_id}/activities/${input.task_id}/`,
			type: communicationType
		});
		if (requesterNotifSuccess) {
			result.recipients_notified++;
			await db.prepare(`UPDATE activity_communication_recipients SET in_app_status = 'created' WHERE id = ?`).bind(requesterRecipientId).run();
		} else await db.prepare(`UPDATE activity_communication_recipients SET in_app_status = 'failed' WHERE id = ?`).bind(requesterRecipientId).run();
		const emailSuccess = await queueApprovalEmail(db, {
			company_id: input.company_id,
			project_id: input.project_id,
			recipient_email: requester.email,
			subject,
			body_html: buildDecisionEmailHtml(input, requester.name, isApproved),
			communication_id: communicationId,
			recipient_id: requesterRecipientId,
			email_type: communicationType
		});
		if (emailSuccess) result.email_queued = true;
		else await db.prepare(`UPDATE activity_communication_recipients SET email_status = 'failed' WHERE id = ?`).bind(requesterRecipientId).run();
		if (input.assigned_user_id && input.assigned_user_id !== input.requester_user_id) {
			if (await loadAndValidateUser(db, input.assigned_user_id, input.company_id)) {
				const assigneeRecipientId = generateId();
				await db.prepare(`INSERT INTO activity_communication_recipients
             (id, communication_id, recipient_user_id, recipient_type, delivery_channel,
              in_app_status, email_status, created_at)
           VALUES (?, ?, ?, 'cc', 'in_app', 'pending', NULL, ?)`).bind(assigneeRecipientId, communicationId, input.assigned_user_id, now).run();
				if (await createInAppNotification(db, {
					company_id: input.company_id,
					project_id: input.project_id,
					user_id: input.assigned_user_id,
					title: isApproved ? "Activity Approved" : "Activity Rejected",
					message: isApproved ? `${input.task_name} in ${input.project_name} has been approved. Activity is now complete.` : `${input.task_name} in ${input.project_name} has been rejected. Reason: ${input.remarks || "No reason provided"}. Please rework and resubmit.`,
					link: `/workspace/projects/${input.project_id}/activities/${input.task_id}/`,
					type: communicationType
				})) {
					result.recipients_notified++;
					await db.prepare(`UPDATE activity_communication_recipients SET in_app_status = 'created' WHERE id = ?`).bind(assigneeRecipientId).run();
				} else await db.prepare(`UPDATE activity_communication_recipients SET in_app_status = 'failed' WHERE id = ?`).bind(assigneeRecipientId).run();
			}
		}
		const deliveryStatus = calculateDeliveryStatus(requesterNotifSuccess, emailSuccess);
		await db.prepare(`UPDATE activity_communications SET delivery_status = ? WHERE id = ?`).bind(deliveryStatus, communicationId).run();
		result.success = true;
	} catch (err) {
		result.error = err.message || "Unknown error";
		console.error(`[ApprovalNotification] ${communicationType} notification failed: ${result.error}`);
	}
	return result;
}
/**
* Dispatch approval notification in the background using waitUntil().
*
* This is the primary integration point. Called from approval-service after
* a successful approval operation. Uses waitUntil() to avoid blocking the
* API response, with fire-and-forget fallback for test environments.
*
* Notification failure NEVER blocks or rolls back the approval operation.
*/
async function dispatchApprovalNotification(db, companyId, approvalId, taskId, projectId, eventType) {
	try {
		const context = await loadApprovalNotificationContext(db, companyId, approvalId, taskId, projectId);
		if (!context) {
			console.error(`[ApprovalNotification] Cannot load context for approval=${approvalId}`);
			return;
		}
		switch (eventType) {
			case "approval_requested":
				if (!context.approver_user_id) {
					console.warn(`[ApprovalNotification] No approver resolved for approval=${approvalId}`);
					return;
				}
				await notifyApprovalRequested(db, {
					company_id: companyId,
					project_id: projectId,
					project_name: context.project_name,
					project_number: context.project_number,
					task_id: taskId,
					task_name: context.task_name,
					task_code: context.task_code,
					approval_id: approvalId,
					approver_user_id: context.approver_user_id,
					requested_by: context.requested_by,
					requested_by_name: context.requested_by_name,
					responsible_department_name: context.responsible_department_name,
					assigned_user_name: context.assigned_user_name,
					planned_start: context.planned_start,
					planned_finish: context.planned_finish,
					evidence_count: context.evidence_count
				});
				break;
			case "approval_approved":
			case "approval_rejected":
				await notifyApprovalDecision(db, {
					company_id: companyId,
					project_id: projectId,
					project_name: context.project_name,
					project_number: context.project_number,
					task_id: taskId,
					task_name: context.task_name,
					task_code: context.task_code,
					approval_id: approvalId,
					decision: eventType === "approval_approved" ? "approved" : "rejected",
					approver_user_id: context.approver_user_id || "",
					approver_name: context.approver_name || "Unknown",
					remarks: context.decision_remarks,
					requester_user_id: context.requested_by,
					assigned_user_id: context.assigned_user_id
				}, eventType);
				break;
			case "approval_resubmitted":
				if (!context.approver_user_id) {
					console.warn(`[ApprovalNotification] No approver for resubmission notification`);
					return;
				}
				await notifyApprovalResubmitted(db, {
					company_id: companyId,
					project_id: projectId,
					project_name: context.project_name,
					project_number: context.project_number,
					task_id: taskId,
					task_name: context.task_name,
					task_code: context.task_code,
					approval_id: approvalId,
					approver_user_id: context.approver_user_id,
					resubmitted_by: context.requested_by,
					resubmitted_by_name: context.requested_by_name,
					responsible_department_name: context.responsible_department_name,
					assigned_user_name: context.assigned_user_name,
					evidence_count: context.evidence_count,
					previous_rejection_remarks: context.previous_rejection_remarks
				});
				break;
		}
	} catch (err) {
		console.error(`[ApprovalNotification] dispatch failed for ${eventType}: ${err.message}`);
	}
}
/**
* Load all context needed for an approval notification in a single pass.
* Runs parallel queries for efficiency.
*/
async function loadApprovalNotificationContext(db, companyId, approvalId, taskId, projectId) {
	const [approval, task, project] = await Promise.all([
		db.prepare(`SELECT requested_by, approver_user_id, approver_department_id, decision_remarks, status
       FROM activity_approval_requests WHERE id = ? AND company_id = ?`).bind(approvalId, companyId).first(),
		db.prepare(`SELECT task_name, task_code, assigned_user_id, assigned_department_id, planned_start, planned_finish
       FROM project_tasks WHERE id = ? AND company_id = ?`).bind(taskId, companyId).first(),
		db.prepare(`SELECT project_name, project_number FROM projects WHERE id = ? AND company_id = ?`).bind(projectId, companyId).first()
	]);
	if (!approval || !task || !project) return null;
	const [requesterName, approverName, assigneeName, deptName, evidenceCount, previousRejection] = await Promise.all([
		db.prepare(`SELECT name FROM users WHERE id = ?`).bind(approval.requested_by).first(),
		approval.approver_user_id ? db.prepare(`SELECT name FROM users WHERE id = ?`).bind(approval.approver_user_id).first() : Promise.resolve(null),
		task.assigned_user_id ? db.prepare(`SELECT name FROM users WHERE id = ?`).bind(task.assigned_user_id).first() : Promise.resolve(null),
		task.assigned_department_id ? db.prepare(`SELECT department_name as name FROM departments WHERE id = ?`).bind(task.assigned_department_id).first() : Promise.resolve(null),
		db.prepare(`SELECT COUNT(*) as count FROM activity_evidence_requirements WHERE task_id = ? AND company_id = ? AND is_satisfied = 1`).bind(taskId, companyId).first(),
		db.prepare(`SELECT decision_remarks FROM activity_approval_requests
       WHERE task_id = ? AND company_id = ? AND status = 'rejected'
       ORDER BY decided_at DESC LIMIT 1`).bind(taskId, companyId).first()
	]);
	return {
		task_name: task.task_name,
		task_code: task.task_code || "",
		project_name: project.project_name,
		project_number: project.project_number || "",
		approver_user_id: approval.approver_user_id,
		approver_name: approverName?.name || null,
		requested_by: approval.requested_by,
		requested_by_name: requesterName?.name || "Unknown",
		assigned_user_id: task.assigned_user_id,
		assigned_user_name: assigneeName?.name || null,
		responsible_department_name: deptName?.name || null,
		planned_start: task.planned_start,
		planned_finish: task.planned_finish,
		evidence_count: evidenceCount?.count || 0,
		decision_remarks: approval.decision_remarks,
		previous_rejection_remarks: previousRejection?.decision_remarks || null
	};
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
		console.error(`[ApprovalNotification] Cross-company recipient blocked: user=${userId} userCompany=${user.company_id} expected=${companyId}`);
		return null;
	}
	if (!user.email || !user.email.includes("@")) return null;
	return user;
}
/**
* Create an in-app notification in the existing notifications table.
* Same pattern as activity-assignment-notification-service.ts.
*/
async function createInAppNotification(db, input) {
	try {
		const notifId = generateId();
		await db.prepare(`INSERT INTO notifications (id, company_id, user_id, project_id, type, title, message, link, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`).bind(notifId, input.company_id, input.user_id, input.project_id, input.type, input.title, input.message, input.link || null, nowISO()).run();
		return true;
	} catch (err) {
		console.error(`[ApprovalNotification] In-app notification failed: ${err.message}`);
		return false;
	}
}
/**
* Queue an approval email using the existing email_queue table.
* Same pattern as activity-assignment-notification-service.ts.
*/
async function queueApprovalEmail(db, input) {
	try {
		const emailId = generateId();
		await db.prepare(`INSERT INTO email_queue
         (id, company_id, rfq_id, recipient_email, email_type, subject, body_html,
          status, retry_count, created_at,
          activity_communication_id, activity_communication_recipient_id)
       VALUES (?, ?, NULL, ?, ?, ?, ?, 'pending', 0, ?, ?, ?)`).bind(emailId, input.company_id, input.recipient_email, input.email_type, input.subject, input.body_html, nowISO(), input.communication_id, input.recipient_id).run();
		return true;
	} catch (err) {
		console.error(`[ApprovalNotification] Email queue failed: ${err.message}`);
		return false;
	}
}
/**
* Calculate delivery status based on channel results.
* Reuses Phase 8.2/8.4 semantics.
*/
function calculateDeliveryStatus(inAppSuccess, emailSuccess) {
	if (!inAppSuccess && !emailSuccess) return "failed";
	if (inAppSuccess && emailSuccess) return "pending";
	return "partial";
}
function buildApprovalRequestedMessage(input) {
	const parts = [`Approval required for activity "${input.task_name}".`, `Project: ${input.project_name} (${input.project_number})`];
	if (input.responsible_department_name) parts.push(`Department: ${input.responsible_department_name}`);
	if (input.assigned_user_name) parts.push(`Assigned to: ${input.assigned_user_name}`);
	if (input.requested_by_name) parts.push(`Requested by: ${input.requested_by_name}`);
	if (input.planned_start) parts.push(`Planned Start: ${input.planned_start}`);
	if (input.planned_finish) parts.push(`Due: ${input.planned_finish}`);
	parts.push(`Evidence: ${input.evidence_count} document(s)`);
	parts.push(`Review and approve this activity.`);
	return parts.join("\n");
}
function buildResubmittedMessage(input) {
	const parts = [`Activity "${input.task_name}" has been corrected and resubmitted for approval.`, `Project: ${input.project_name} (${input.project_number})`];
	if (input.responsible_department_name) parts.push(`Department: ${input.responsible_department_name}`);
	if (input.assigned_user_name) parts.push(`Assigned to: ${input.assigned_user_name}`);
	if (input.resubmitted_by_name) parts.push(`Resubmitted by: ${input.resubmitted_by_name}`);
	parts.push(`Evidence: ${input.evidence_count} document(s)`);
	if (input.previous_rejection_remarks) parts.push(`Previous rejection: ${input.previous_rejection_remarks}`);
	parts.push(`Please review and approve.`);
	return parts.join("\n");
}
function buildDecisionMessage(input, isApproved) {
	const parts = [
		isApproved ? `Activity "${input.task_name}" has been APPROVED.` : `Activity "${input.task_name}" has been REJECTED.`,
		`Project: ${input.project_name} (${input.project_number})`,
		`Approver: ${input.approver_name}`
	];
	if (!isApproved && input.remarks) parts.push(`Reason: ${input.remarks}`);
	if (isApproved) parts.push(`Activity is now complete. Dependent activities may now be eligible.`);
	if (!isApproved) parts.push(`Please correct the issues and resubmit for approval.`);
	return parts.join("\n");
}
function buildApprovalRequestedEmailHtml(input, recipientName) {
	const approvalUrl = `${BASE_URL}/workspace/approvals/?approval_id=${input.approval_id}`;
	return `
<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;padding:0;background:#f4f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f5f7;padding:32px 0;">
<tr><td align="center">
<table role="presentation" width="600" cellspacing="0" cellpadding="0" style="background:#ffffff;border-radius:8px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,0.1);">
  <tr><td style="background:#4f46e5;padding:24px 32px;"><h1 style="margin:0;color:#ffffff;font-size:18px;font-weight:600;">⚡ Approval Required</h1></td></tr>
  <tr><td style="padding:32px;">
    <p style="margin:0 0 16px;color:#374151;font-size:15px;">Hi ${escHtml(recipientName)},</p>
    <p style="margin:0 0 24px;color:#374151;font-size:15px;">An activity requires your approval:</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f9fafb;border-radius:6px;padding:16px;margin:0 0 24px;">
      <tr><td style="padding:8px 16px;">
        <p style="margin:0 0 8px;color:#6b7280;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;">Project</p>
        <p style="margin:0 0 16px;color:#111827;font-size:14px;font-weight:600;">${escHtml(input.project_name)} (${escHtml(input.project_number)})</p>
        <p style="margin:0 0 8px;color:#6b7280;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;">Activity</p>
        <p style="margin:0 0 16px;color:#111827;font-size:14px;font-weight:600;">${escHtml(input.task_name)}${input.task_code ? ` (${escHtml(input.task_code)})` : ""}</p>
        ${input.responsible_department_name ? `<p style="margin:0 0 8px;color:#6b7280;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;">Department</p><p style="margin:0 0 16px;color:#111827;font-size:14px;">${escHtml(input.responsible_department_name)}</p>` : ""}
        ${input.assigned_user_name ? `<p style="margin:0 0 8px;color:#6b7280;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;">Assigned To</p><p style="margin:0 0 16px;color:#111827;font-size:14px;">${escHtml(input.assigned_user_name)}</p>` : ""}
        <p style="margin:0 0 8px;color:#6b7280;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;">Requested By</p>
        <p style="margin:0 0 16px;color:#111827;font-size:14px;">${escHtml(input.requested_by_name)}</p>
        ${input.planned_finish ? `<p style="margin:0 0 8px;color:#6b7280;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;">Due Date</p><p style="margin:0 0 16px;color:#111827;font-size:14px;">${formatDisplayDate(input.planned_finish)}</p>` : ""}
        <p style="margin:0 0 8px;color:#6b7280;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;">Evidence Documents</p>
        <p style="margin:0;color:#111827;font-size:14px;font-weight:600;">${input.evidence_count} document(s) submitted</p>
      </td></tr>
    </table>
    <p style="margin:0 0 24px;color:#374151;font-size:15px;">Please review the evidence and approve or reject this activity.</p>
    <table role="presentation" cellspacing="0" cellpadding="0"><tr><td style="background:#4f46e5;border-radius:6px;">
      <a href="${approvalUrl}" style="display:inline-block;padding:12px 24px;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;">Review &amp; Approve</a>
    </td></tr></table>
  </td></tr>
  <tr><td style="padding:16px 32px;background:#f9fafb;border-top:1px solid #e5e7eb;">
    <p style="margin:0;color:#9ca3af;font-size:12px;">MfgCal — Manufacturing Calendar &amp; Project Management</p>
  </td></tr>
</table>
</td></tr></table>
</body></html>`;
}
function buildResubmittedEmailHtml(input, recipientName) {
	const approvalUrl = `${BASE_URL}/workspace/approvals/?approval_id=${input.approval_id}`;
	return `
<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;padding:0;background:#f4f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f5f7;padding:32px 0;">
<tr><td align="center">
<table role="presentation" width="600" cellspacing="0" cellpadding="0" style="background:#ffffff;border-radius:8px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,0.1);">
  <tr><td style="background:#f59e0b;padding:24px 32px;"><h1 style="margin:0;color:#ffffff;font-size:18px;font-weight:600;">🔄 Activity Resubmitted for Approval</h1></td></tr>
  <tr><td style="padding:32px;">
    <p style="margin:0 0 16px;color:#374151;font-size:15px;">Hi ${escHtml(recipientName)},</p>
    <p style="margin:0 0 24px;color:#374151;font-size:15px;">A previously rejected activity has been corrected and resubmitted for your approval:</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f9fafb;border-radius:6px;padding:16px;margin:0 0 24px;">
      <tr><td style="padding:8px 16px;">
        <p style="margin:0 0 8px;color:#6b7280;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;">Project</p>
        <p style="margin:0 0 16px;color:#111827;font-size:14px;font-weight:600;">${escHtml(input.project_name)} (${escHtml(input.project_number)})</p>
        <p style="margin:0 0 8px;color:#6b7280;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;">Activity</p>
        <p style="margin:0 0 16px;color:#111827;font-size:14px;font-weight:600;">${escHtml(input.task_name)}${input.task_code ? ` (${escHtml(input.task_code)})` : ""}</p>
        ${input.responsible_department_name ? `<p style="margin:0 0 8px;color:#6b7280;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;">Department</p><p style="margin:0 0 16px;color:#111827;font-size:14px;">${escHtml(input.responsible_department_name)}</p>` : ""}
        ${input.assigned_user_name ? `<p style="margin:0 0 8px;color:#6b7280;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;">Assigned To</p><p style="margin:0 0 16px;color:#111827;font-size:14px;">${escHtml(input.assigned_user_name)}</p>` : ""}
        <p style="margin:0 0 8px;color:#6b7280;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;">Resubmitted By</p>
        <p style="margin:0 0 16px;color:#111827;font-size:14px;">${escHtml(input.resubmitted_by_name)}</p>
        <p style="margin:0 0 8px;color:#6b7280;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;">Evidence Documents</p>
        <p style="margin:0 0 16px;color:#111827;font-size:14px;font-weight:600;">${input.evidence_count} document(s)</p>
        ${input.previous_rejection_remarks ? `<p style="margin:0 0 8px;color:#6b7280;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;">Previous Rejection Reason</p><p style="margin:0;color:#dc2626;font-size:14px;font-style:italic;">${escHtml(input.previous_rejection_remarks)}</p>` : ""}
      </td></tr>
    </table>
    <table role="presentation" cellspacing="0" cellpadding="0"><tr><td style="background:#f59e0b;border-radius:6px;">
      <a href="${approvalUrl}" style="display:inline-block;padding:12px 24px;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;">Review Resubmission</a>
    </td></tr></table>
  </td></tr>
  <tr><td style="padding:16px 32px;background:#f9fafb;border-top:1px solid #e5e7eb;">
    <p style="margin:0;color:#9ca3af;font-size:12px;">MfgCal — Manufacturing Calendar &amp; Project Management</p>
  </td></tr>
</table>
</td></tr></table>
</body></html>`;
}
function buildDecisionEmailHtml(input, recipientName, isApproved) {
	const activityUrl = `${BASE_URL}/workspace/projects/${input.project_id}/activities/${input.task_id}/`;
	const headerBg = isApproved ? "#059669" : "#dc2626";
	return `
<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;padding:0;background:#f4f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f5f7;padding:32px 0;">
<tr><td align="center">
<table role="presentation" width="600" cellspacing="0" cellpadding="0" style="background:#ffffff;border-radius:8px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,0.1);">
  <tr><td style="background:${headerBg};padding:24px 32px;"><h1 style="margin:0;color:#ffffff;font-size:18px;font-weight:600;">${isApproved ? "✅" : "❌"} ${isApproved ? "Activity Approved" : "Activity Rejected"}</h1></td></tr>
  <tr><td style="padding:32px;">
    <p style="margin:0 0 16px;color:#374151;font-size:15px;">Hi ${escHtml(recipientName)},</p>
    <p style="margin:0 0 24px;color:#374151;font-size:15px;">${isApproved ? "Your activity has been approved and is now complete." : "Your activity has been rejected and requires rework."}</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f9fafb;border-radius:6px;padding:16px;margin:0 0 24px;">
      <tr><td style="padding:8px 16px;">
        <p style="margin:0 0 8px;color:#6b7280;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;">Project</p>
        <p style="margin:0 0 16px;color:#111827;font-size:14px;font-weight:600;">${escHtml(input.project_name)} (${escHtml(input.project_number)})</p>
        <p style="margin:0 0 8px;color:#6b7280;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;">Activity</p>
        <p style="margin:0 0 16px;color:#111827;font-size:14px;font-weight:600;">${escHtml(input.task_name)}${input.task_code ? ` (${escHtml(input.task_code)})` : ""}</p>
        <p style="margin:0 0 8px;color:#6b7280;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;">Approver</p>
        <p style="margin:0 0 16px;color:#111827;font-size:14px;">${escHtml(input.approver_name)}</p>
        ${!isApproved && input.remarks ? `<p style="margin:0 0 8px;color:#6b7280;font-size:12px;text-transform:uppercase;letter-spacing:0.05em;">Rejection Reason</p><p style="margin:0 0 16px;color:#dc2626;font-size:14px;font-weight:500;">${escHtml(input.remarks)}</p>` : ""}
      </td></tr>
    </table>
    ${isApproved ? `<p style="margin:0 0 24px;color:#374151;font-size:15px;">The activity is now marked as complete. Dependent activities may now become eligible for execution.</p>` : `<p style="margin:0 0 24px;color:#374151;font-size:15px;">Please review the rejection reason, correct the identified issues, and resubmit the activity for approval.</p>`}
    <table role="presentation" cellspacing="0" cellpadding="0"><tr><td style="background:${headerBg};border-radius:6px;">
      <a href="${activityUrl}" style="display:inline-block;padding:12px 24px;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;">${isApproved ? "View Activity" : "Rework Activity"}</a>
    </td></tr></table>
  </td></tr>
  <tr><td style="padding:16px 32px;background:#f9fafb;border-top:1px solid #e5e7eb;">
    <p style="margin:0;color:#9ca3af;font-size:12px;">MfgCal — Manufacturing Calendar &amp; Project Management</p>
  </td></tr>
</table>
</td></tr></table>
</body></html>`;
}
//#endregion
export { dispatchApprovalNotification };
