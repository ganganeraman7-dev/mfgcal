globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { o as recordCommunication, r as canSendCommunication } from "./activity-communication-service_m164bw3C.mjs";
import { t as authorizeActivityExecution } from "./activity-authorization_ueVlfrSZ.mjs";
import { env } from "cloudflare:workers";
//#region src/lib/project-instance/manual-communication-service.ts
var MAX_SUBJECT_LENGTH = 200;
var MAX_MESSAGE_LENGTH = 5e3;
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
/**
* Send a manual reminder or escalation from the Activity Drawer.
*
* Flow:
*   1. Validate all inputs (project, task, sender, recipients, permissions)
*   2. Check request_id idempotency via UNIQUE(idempotency_key) on activity_communications
*   3. Persist communication via recordCommunication() (Phase 8.1)
*   4. Create in-app notifications for each recipient
*   5. Queue emails for each recipient with valid email
*   6. Return result with delivery status
*
* Idempotency semantics:
*   - One request_id = ONE communication (no duplicates)
*   - Idempotency key format: manual:{companyId}:{requestId}
*   - Duplicate request_id returns existing communication (idempotent replay)
*   - Concurrent same request_id protected by DB UNIQUE constraint
*   - Different request_id with same content = new intentional communication (allowed)
*
* Constraints:
*   - Does NOT modify activity state (status, schedule, ownership)
*   - request_id must be valid UUID format
*   - Communication failure does NOT rollback the record
*/
async function sendManualCommunication(db, companyId, accessType, input) {
	if (!canSendCommunication(accessType, input.communication_type)) return {
		success: false,
		error: `Insufficient permissions to send ${input.communication_type}.`
	};
	const validation = validateManualInput(input);
	if (!validation.valid) return {
		success: false,
		error: validation.error
	};
	const project = await db.prepare(`SELECT id, project_name, project_number, status
     FROM projects WHERE id = ? AND company_id = ?`).bind(input.project_id, companyId).first();
	if (!project) return {
		success: false,
		error: "Project not found."
	};
	if (project.status === "completed" || project.status === "cancelled" || project.status === "archived") return {
		success: false,
		error: `Cannot send communications for ${project.status} projects.`
	};
	const task = await db.prepare(`SELECT id, task_name, status, planned_finish, progress_percentage,
            assigned_user_id, assigned_department_id, assigned_department
     FROM project_tasks WHERE id = ? AND project_id = ? AND company_id = ?`).bind(input.task_id, input.project_id, companyId).first();
	if (!task) return {
		success: false,
		error: "Activity not found or does not belong to this project."
	};
	if (task.status === "completed" || task.status === "skipped") return {
		success: false,
		error: `Cannot send communications for ${task.status} activities.`
	};
	const sender = await db.prepare(`SELECT id, name, email, company_id
     FROM users WHERE id = ? AND (status IS NULL OR status = 'active')`).bind(input.sender_user_id).first();
	if (!sender || sender.company_id !== companyId) return {
		success: false,
		error: "Sender not found or does not belong to this company."
	};
	const toSet = new Set(input.to_recipients);
	const ccSet = new Set(input.cc_recipients.filter((id) => !toSet.has(id)));
	const allRecipientIds = [...toSet, ...ccSet];
	if (allRecipientIds.length === 0) return {
		success: false,
		error: "At least one TO recipient is required."
	};
	const recipientPlaceholders = allRecipientIds.map(() => "?").join(",");
	const recipientRows = await db.prepare(`SELECT id, name, email, company_id, status
     FROM users WHERE id IN (${recipientPlaceholders})`).bind(...allRecipientIds).all();
	const validRecipients = /* @__PURE__ */ new Map();
	for (const row of recipientRows.results || []) {
		if (row.company_id !== companyId) return {
			success: false,
			error: `Recipient ${row.name} does not belong to this company.`
		};
		if (row.status && row.status !== "active") return {
			success: false,
			error: `Recipient ${row.name} is inactive.`
		};
		validRecipients.set(row.id, {
			name: row.name,
			email: row.email
		});
	}
	if (validRecipients.size !== allRecipientIds.length) return {
		success: false,
		error: "One or more recipients not found."
	};
	if (input.send_email && !input.send_in_app) {
		for (const [userId] of toSet) {
			const recipient = validRecipients.get(userId);
			if (!recipient?.email || !recipient.email.includes("@")) return {
				success: false,
				error: `Recipient ${recipient?.name || userId} has no valid email. Enable In-App channel or remove recipient.`
			};
		}
		for (const userId of ccSet) {
			const recipient = validRecipients.get(userId);
			if (!recipient?.email || !recipient.email.includes("@")) return {
				success: false,
				error: `CC recipient ${recipient?.name || userId} has no valid email. Enable In-App channel or remove recipient.`
			};
		}
	}
	const manualIdempotencyKey = `manual:${companyId}:${input.request_id}`;
	const existingComm = await db.prepare(`SELECT id, delivery_status FROM activity_communications
     WHERE idempotency_key = ?`).bind(manualIdempotencyKey).first();
	if (existingComm) {
		const existingRecipientCount = await db.prepare(`SELECT COUNT(*) as cnt FROM activity_communication_recipients WHERE communication_id = ?`).bind(existingComm.id).first();
		return {
			success: true,
			data: {
				communication_id: existingComm.id,
				recipients_count: existingRecipientCount?.cnt ?? 0,
				in_app_created: 0,
				email_queued: 0,
				delivery_status: existingComm.delivery_status
			}
		};
	}
	const sendInApp = input.send_in_app;
	const sendEmail = input.send_email;
	const recipients = [];
	for (const userId of toSet) {
		const recipient = validRecipients.get(userId);
		const hasEmail = !!(recipient?.email && recipient.email.includes("@"));
		let channel = "in_app";
		if (sendInApp && sendEmail && hasEmail) channel = "both";
		else if (sendEmail && hasEmail) channel = "email";
		else channel = "in_app";
		recipients.push({
			user_id: userId,
			recipient_type: "to",
			delivery_channel: channel
		});
	}
	for (const userId of ccSet) {
		const recipient = validRecipients.get(userId);
		const hasEmail = !!(recipient?.email && recipient.email.includes("@"));
		let channel = "in_app";
		if (sendInApp && sendEmail && hasEmail) channel = "both";
		else if (sendEmail && hasEmail) channel = "email";
		else channel = "in_app";
		recipients.push({
			user_id: userId,
			recipient_type: "cc",
			delivery_channel: channel
		});
	}
	const commResult = await recordCommunication(db, companyId, {
		project_id: input.project_id,
		task_id: input.task_id,
		communication_type: input.communication_type,
		communication_source: "manual",
		subject: input.subject,
		message: input.message,
		send_in_app: sendInApp,
		send_email: sendEmail,
		recipients,
		effective_due_date: task.planned_finish || null,
		sent_by: input.sender_user_id,
		idempotency_key: manualIdempotencyKey
	});
	if (!commResult.success) {
		if (commResult.error?.includes("idempotency conflict")) {
			const raceExisting = await db.prepare(`SELECT id, delivery_status FROM activity_communications WHERE idempotency_key = ?`).bind(manualIdempotencyKey).first();
			if (raceExisting) {
				const raceRecipientCount = await db.prepare(`SELECT COUNT(*) as cnt FROM activity_communication_recipients WHERE communication_id = ?`).bind(raceExisting.id).first();
				return {
					success: true,
					data: {
						communication_id: raceExisting.id,
						recipients_count: raceRecipientCount?.cnt ?? 0,
						in_app_created: 0,
						email_queued: 0,
						delivery_status: raceExisting.delivery_status
					}
				};
			}
		}
		return {
			success: false,
			error: commResult.error
		};
	}
	const communication = commResult.data;
	let inAppCreated = 0;
	let emailQueued = 0;
	if (sendInApp) {
		const notifTitle = input.communication_type === "escalation" ? `Activity Escalation: ${task.task_name}` : `Activity Reminder: ${task.task_name}`;
		const notifMessage = `${sender.name} sent a ${input.communication_type} for "${task.task_name}" in project ${project.project_name}`;
		for (const userId of allRecipientIds) try {
			await db.prepare(`INSERT INTO notifications (id, company_id, user_id, rfq_id, type, title, message, is_read, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`).bind(generateId(), companyId, userId, null, `project_activity_${input.communication_type}`, notifTitle, notifMessage, nowISO()).run();
			inAppCreated++;
			await db.prepare(`UPDATE activity_communication_recipients
           SET in_app_status = 'created'
           WHERE communication_id = ? AND recipient_user_id = ?`).bind(communication.id, userId).run();
		} catch (err) {
			console.error(`[ManualComm] In-app notification failed for ${userId}: ${err.message}`);
			await db.prepare(`UPDATE activity_communication_recipients
           SET in_app_status = 'failed'
           WHERE communication_id = ? AND recipient_user_id = ?`).bind(communication.id, userId).run();
		}
	}
	if (sendEmail) for (const recipientInput of recipients) {
		if (recipientInput.delivery_channel === "in_app") continue;
		const recipient = validRecipients.get(recipientInput.user_id);
		if (!recipient?.email || !recipient.email.includes("@")) continue;
		try {
			const bodyHtml = await buildManualEmailHtml({
				recipientName: recipient.name,
				senderName: sender.name,
				communicationType: input.communication_type,
				subject: input.subject,
				message: input.message,
				taskName: task.task_name,
				projectName: project.project_name,
				projectNumber: project.project_number,
				projectId: input.project_id,
				plannedFinish: task.planned_finish,
				status: task.status,
				progress: task.progress_percentage
			});
			const recipientRow = await db.prepare(`SELECT id FROM activity_communication_recipients
           WHERE communication_id = ? AND recipient_user_id = ?`).bind(communication.id, recipientInput.user_id).first();
			const emailType = input.communication_type === "escalation" ? "project_activity_escalated" : "project_activity_due_reminder";
			await db.prepare(`INSERT INTO email_queue
             (id, company_id, rfq_id, recipient_email, email_type, subject, body_html,
              status, retry_count, created_at,
              activity_communication_id, activity_communication_recipient_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?, ?)`).bind(generateId(), companyId, null, recipient.email, emailType, input.subject, bodyHtml, nowISO(), communication.id, recipientRow?.id || null).run();
			emailQueued++;
		} catch (err) {
			console.error(`[ManualComm] Email queue failed for ${recipientInput.user_id}: ${err.message}`);
			if (recipientInput.delivery_channel === "email" || recipientInput.delivery_channel === "both") await db.prepare(`UPDATE activity_communication_recipients SET email_status = 'queued'
             WHERE communication_id = ? AND recipient_user_id = ?`).bind(communication.id, recipientInput.user_id).run();
		}
	}
	if (emailQueued > 0) try {
		const { sendEmail: brevoSend } = await import("./email_BN7Bay6O.mjs").then((n) => n.r);
		const { updateEmailDeliveryStatus } = await import("./activity-email-delivery-service_CF2RhDrE.mjs").then((n) => n.t);
		const { env } = await import("cloudflare:workers");
		const apiKey = env.BREVO_API_KEY;
		if (apiKey) {
			const pendingEmails = await db.prepare(`SELECT id, recipient_email, subject, body_html, activity_communication_id, activity_communication_recipient_id
           FROM email_queue
           WHERE activity_communication_id = ? AND status = 'pending'`).bind(communication.id).all();
			for (const email of pendingEmails.results || []) {
				const result = await brevoSend(apiKey, {
					to: email.recipient_email,
					subject: email.subject,
					html: email.body_html
				});
				if (result.success) {
					await db.prepare(`UPDATE email_queue SET status = 'sent', sent_at = datetime('now') WHERE id = ?`).bind(email.id).run();
					await updateEmailDeliveryStatus(db, email.id, true);
				} else await db.prepare(`UPDATE email_queue SET status = ?, retry_count = 1, email_error = ? WHERE id = ?`).bind("retrying", result.error || null, email.id).run();
			}
		}
	} catch (err) {
		console.error(`[ManualComm] Immediate email send failed: ${err.message}`);
	}
	const { recalculateDeliveryStatus } = await import("./activity-email-delivery-service_CF2RhDrE.mjs").then((n) => n.t);
	await recalculateDeliveryStatus(db, communication.id);
	return {
		success: true,
		data: {
			communication_id: communication.id,
			recipients_count: allRecipientIds.length,
			in_app_created: inAppCreated,
			email_queued: emailQueued,
			delivery_status: emailQueued > 0 ? "pending" : inAppCreated > 0 ? "sent" : "pending"
		}
	};
}
function validateManualInput(input) {
	if (!input.project_id) return {
		valid: false,
		error: "Project ID is required."
	};
	if (!input.task_id) return {
		valid: false,
		error: "Task ID is required."
	};
	if (!input.sender_user_id) return {
		valid: false,
		error: "Sender user ID is required."
	};
	if (input.communication_type !== "reminder" && input.communication_type !== "escalation") return {
		valid: false,
		error: "Communication type must be reminder or escalation."
	};
	if (!input.to_recipients || input.to_recipients.length === 0) return {
		valid: false,
		error: "At least one TO recipient is required."
	};
	if (!input.subject || !input.subject.trim()) return {
		valid: false,
		error: "Subject is required."
	};
	if (input.subject.length > MAX_SUBJECT_LENGTH) return {
		valid: false,
		error: `Subject must be ${MAX_SUBJECT_LENGTH} characters or less.`
	};
	if (!input.message || !input.message.trim()) return {
		valid: false,
		error: "Message is required."
	};
	if (input.message.length > MAX_MESSAGE_LENGTH) return {
		valid: false,
		error: `Message must be ${MAX_MESSAGE_LENGTH} characters or less.`
	};
	if (!input.send_in_app && !input.send_email) return {
		valid: false,
		error: "At least one delivery channel must be selected."
	};
	if (!input.request_id || !input.request_id.trim()) return {
		valid: false,
		error: "Request ID is required for idempotency protection."
	};
	if (input.request_id.length > 64) return {
		valid: false,
		error: "Request ID exceeds maximum length (64 characters)."
	};
	if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.request_id)) return {
		valid: false,
		error: "Request ID must be a valid UUID format."
	};
	return { valid: true };
}
/**
* Build HTML email for manual communication.
* Preserves the user's manual message as the primary content.
* Uses MfgCal branding consistent with Phase 8.4 templates.
*/
function buildManualEmailHtml(params) {
	const { recipientName, senderName, communicationType, message, taskName, projectName, projectNumber, projectId, plannedFinish, status, progress } = params;
	const isEscalation = communicationType === "escalation";
	const headerColor = isEscalation ? "#dc2626" : "#18181b";
	const borderColor = isEscalation ? "#fecaca" : "#e4e4e7";
	const buttonBg = isEscalation ? "#dc2626" : "#6366f1";
	const title = isEscalation ? "Activity Escalation" : "Activity Reminder";
	const activityLink = `${BASE_URL}/workspace/projects/${projectId}#activities`;
	const statusDisplay = status.split("_").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
	const finishDisplay = plannedFinish ? formatDisplayDate(plannedFinish) : "Not set";
	const messageHtml = escHtml(message).replace(/\n/g, "<br>");
	return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f4f4f5;color:#18181b">
<div style="max-width:600px;margin:0 auto;padding:32px 16px">
  <div style="background:#fff;border-radius:12px;border:1px solid ${borderColor};padding:32px">
    <h1 style="font-size:20px;margin:0 0 8px;color:${headerColor}">${title}</h1>
    <p style="color:#71717a;font-size:14px;margin:0 0 24px">Hi ${escHtml(recipientName)},</p>
    <div style="font-size:14px;line-height:1.6;margin:0 0 20px;padding:16px;background:#f9fafb;border-radius:8px;border-left:3px solid ${buttonBg}">
      <p style="margin:0 0 8px;font-size:12px;color:#71717a;font-weight:500">Message from ${escHtml(senderName)}:</p>
      <p style="margin:0">${messageHtml}</p>
    </div>
    <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:24px">
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Project</td><td style="padding:10px 0;font-weight:500">${escHtml(projectName)} (${escHtml(projectNumber)})</td></tr>
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Activity</td><td style="padding:10px 0">${escHtml(taskName)}</td></tr>
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Planned Finish</td><td style="padding:10px 0">${finishDisplay}</td></tr>
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Status</td><td style="padding:10px 0">${statusDisplay}</td></tr>
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Progress</td><td style="padding:10px 0">${progress}%</td></tr>
    </table>
    <a href="${activityLink}" style="display:inline-block;padding:12px 24px;background:${buttonBg};color:#fff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:500">View Activity</a>
  </div>
  <p style="text-align:center;font-size:12px;color:#a1a1aa;margin:16px 0 0">Sent by <a href="${BASE_URL}" style="color:#6366f1;text-decoration:none">MfgCal</a></p>
</div></body></html>`;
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
* Get available recipients for the communication composer.
*
* Returns project-contextual recipients:
*   1. Activity assignee
*   2. Department primary owner
*   3. Project team members
*   4. Other users associated with the project
*
* Does NOT return all company employees by default.
*/
async function getAvailableRecipients(db, companyId, projectId, taskId) {
	try {
		const task = await db.prepare(`SELECT assigned_user_id, assigned_department_id
       FROM project_tasks WHERE id = ? AND project_id = ? AND company_id = ?`).bind(taskId, projectId, companyId).first();
		if (!task) return {
			success: false,
			error: "Activity not found."
		};
		const userIds = /* @__PURE__ */ new Set();
		const userRoles = /* @__PURE__ */ new Map();
		if (task.assigned_user_id) {
			userIds.add(task.assigned_user_id);
			userRoles.set(task.assigned_user_id, "Activity Assignee");
		}
		if (task.assigned_department_id) {
			const mapping = await db.prepare(`SELECT primary_owner_id FROM project_team_mappings
         WHERE project_id = ? AND department_id = ? AND company_id = ?`).bind(projectId, task.assigned_department_id, companyId).first();
			if (mapping?.primary_owner_id) {
				userIds.add(mapping.primary_owner_id);
				if (!userRoles.has(mapping.primary_owner_id)) userRoles.set(mapping.primary_owner_id, "Department Primary Owner");
			}
		}
		const teamMappings = await db.prepare(`SELECT ptm.primary_owner_id, d.department_name
       FROM project_team_mappings ptm
       LEFT JOIN departments d ON ptm.department_id = d.id
       WHERE ptm.project_id = ? AND ptm.company_id = ? AND ptm.primary_owner_id IS NOT NULL`).bind(projectId, companyId).all();
		for (const row of teamMappings.results || []) {
			userIds.add(row.primary_owner_id);
			if (!userRoles.has(row.primary_owner_id)) userRoles.set(row.primary_owner_id, `${row.department_name || "Team"} Owner`);
		}
		const projectUsers = await db.prepare(`SELECT DISTINCT assigned_user_id
       FROM project_tasks
       WHERE project_id = ? AND company_id = ? AND assigned_user_id IS NOT NULL
       LIMIT 50`).bind(projectId, companyId).all();
		for (const row of projectUsers.results || []) {
			userIds.add(row.assigned_user_id);
			if (!userRoles.has(row.assigned_user_id)) userRoles.set(row.assigned_user_id, "Project Member");
		}
		if (userIds.size === 0) return {
			success: true,
			data: []
		};
		const placeholders = [...userIds].map(() => "?").join(",");
		const userIdArray = [...userIds];
		const users = await db.prepare(`SELECT u.id, u.name, u.email, u.access_type
       FROM users u
       WHERE u.id IN (${placeholders}) AND u.company_id = ? AND (u.status IS NULL OR u.status = 'active')`).bind(...userIdArray, companyId).all();
		const recipients = [];
		for (const user of users.results || []) recipients.push({
			user_id: user.id,
			name: user.name,
			email: user.email,
			department_name: user.access_type?.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) || null,
			role: userRoles.get(user.id) || "Project Member",
			has_valid_email: !!(user.email && user.email.includes("@"))
		});
		recipients.sort((a, b) => {
			const priority = (r) => {
				if (r.role === "Activity Assignee") return 0;
				if (r.role === "Department Primary Owner") return 1;
				if (r.role?.includes("Owner")) return 2;
				return 3;
			};
			return priority(a) - priority(b);
		});
		return {
			success: true,
			data: recipients
		};
	} catch (err) {
		return {
			success: false,
			error: `Failed to get available recipients: ${err.message}`
		};
	}
}
/**
* Get communication history for an activity with recipient details.
* Returns enriched history entries including recipient names and per-channel status.
*/
async function getActivityCommunicationHistory(db, companyId, taskId, options) {
	try {
		const limit = options?.limit ?? 10;
		const offset = options?.offset ?? 0;
		let countSql = `SELECT COUNT(*) as cnt FROM activity_communications WHERE task_id = ? AND company_id = ?`;
		const countParams = [taskId, companyId];
		if (options?.type) {
			countSql += ` AND communication_type = ?`;
			countParams.push(options.type);
		}
		const total = (await db.prepare(countSql).bind(...countParams).first())?.cnt ?? 0;
		let querySql = `SELECT id, communication_type, communication_source, subject, message,
                           send_in_app, send_email, delivery_status, sent_by, created_at
                    FROM activity_communications
                    WHERE task_id = ? AND company_id = ?`;
		const queryParams = [taskId, companyId];
		if (options?.type) {
			querySql += ` AND communication_type = ?`;
			queryParams.push(options.type);
		}
		querySql += ` ORDER BY created_at DESC LIMIT ? OFFSET ?`;
		queryParams.push(limit, offset);
		const comms = await db.prepare(querySql).bind(...queryParams).all();
		if (!comms.results || comms.results.length === 0) return {
			success: true,
			data: {
				items: [],
				total
			}
		};
		const senderIds = [...new Set(comms.results.map((c) => c.sent_by))];
		const senderPlaceholders = senderIds.map(() => "?").join(",");
		const senderRows = await db.prepare(`SELECT id, name FROM users WHERE id IN (${senderPlaceholders})`).bind(...senderIds).all();
		const senderNames = /* @__PURE__ */ new Map();
		for (const row of senderRows.results || []) senderNames.set(row.id, row.name);
		const commIds = comms.results.map((c) => c.id);
		const commPlaceholders = commIds.map(() => "?").join(",");
		const recipientRows = await db.prepare(`SELECT acr.communication_id, acr.recipient_user_id, acr.recipient_type,
              acr.delivery_channel, acr.in_app_status, acr.email_status,
              u.name AS user_name
       FROM activity_communication_recipients acr
       LEFT JOIN users u ON acr.recipient_user_id = u.id
       WHERE acr.communication_id IN (${commPlaceholders})`).bind(...commIds).all();
		const recipientsByComm = /* @__PURE__ */ new Map();
		for (const row of recipientRows.results || []) {
			const list = recipientsByComm.get(row.communication_id) || [];
			list.push({
				user_id: row.recipient_user_id,
				user_name: row.user_name,
				recipient_type: row.recipient_type,
				delivery_channel: row.delivery_channel,
				in_app_status: row.in_app_status,
				email_status: row.email_status
			});
			recipientsByComm.set(row.communication_id, list);
		}
		return {
			success: true,
			data: {
				items: comms.results.map((c) => ({
					id: c.id,
					communication_type: c.communication_type,
					communication_source: c.communication_source,
					subject: c.subject,
					message: c.message,
					send_in_app: c.send_in_app,
					send_email: c.send_email,
					delivery_status: c.delivery_status,
					sent_by: c.sent_by,
					sent_by_name: senderNames.get(c.sent_by) || null,
					created_at: c.created_at,
					recipients: recipientsByComm.get(c.id) || []
				})),
				total
			}
		};
	} catch (err) {
		return {
			success: false,
			error: `Failed to get communication history: ${err.message}`
		};
	}
}
/**
* Build default reminder message for the composer.
*/
function buildDefaultReminderMessage(taskName, plannedFinish, status) {
	const statusDisplay = status.split("_").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
	return `This is a reminder regarding the following project activity:

Activity:
${taskName}

Planned Finish:
${plannedFinish ? formatDisplayDate(plannedFinish) : "Not set"}

Current Status:
${statusDisplay}

Please review the activity and update the current status/progress as required.`;
}
/**
* Build default escalation message for the composer.
* Includes overdue information if applicable.
*/
function buildDefaultEscalationMessage(taskName, projectName, departmentName, plannedFinish, status, progress, overdueDays) {
	const statusDisplay = status.split("_").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
	const finishDisplay = plannedFinish ? formatDisplayDate(plannedFinish) : "Not set";
	let msg = `This activity requires attention.

Project:
${projectName}

Activity:
${taskName}

Responsible Department:
${departmentName ? departmentName.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "Not assigned"}

Planned Finish:
${finishDisplay}

Current Status:
${statusDisplay}

Progress:
${progress}%`;
	if (overdueDays !== null && overdueDays > 0) msg += `

Overdue:
${overdueDays} working day${overdueDays > 1 ? "s" : ""}`;
	msg += `

Please review the activity and take the necessary action.`;
	return msg;
}
//#endregion
//#region src/pages/workspace/api/activity-communications.ts
/**
* Activity Communications — REST API Endpoint
*
* Phase 8.6: Activity Drawer Communication Center
*
* GET Endpoints:
*   ?task_id=<id>&project_id=<id>                          — Communication history
*   ?task_id=<id>&project_id=<id>&recipients=true          — Available recipients
*   ?task_id=<id>&project_id=<id>&defaults=<type>          — Default composer values
*
* POST Endpoint:
*   { action: "send_communication", ... }                  — Send manual reminder/escalation
*
* All operations scoped by company_id.
* Requires appropriate RBAC permissions per communication type.
*/
var activity_communications_exports = /* @__PURE__ */ __exportAll({
	GET: () => GET,
	POST: () => POST,
	prerender: () => false
});
var json = (data, status = 200) => new Response(JSON.stringify(data), {
	status,
	headers: { "Content-Type": "application/json" }
});
var GET = async ({ locals, url }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	const can = locals.can;
	if (!can || !can("projects", "view")) return json({
		success: false,
		error: "Forbidden. Insufficient permissions."
	}, 403);
	const db = env.DB;
	const companyId = user.company_id;
	const taskId = url.searchParams.get("task_id");
	const projectId = url.searchParams.get("project_id");
	if (!taskId || !projectId) return json({
		success: false,
		error: "Missing required parameters: task_id and project_id"
	}, 400);
	try {
		if (!await db.prepare(`SELECT id FROM projects WHERE id = ? AND company_id = ?`).bind(projectId, companyId).first()) return json({
			success: false,
			error: "Project not found"
		}, 404);
		if (url.searchParams.get("recipients") === "true") {
			const result = await getAvailableRecipients(db, companyId, projectId, taskId);
			if (!result.success) return json({
				success: false,
				error: result.error
			}, 500);
			return json({
				success: true,
				data: result.data
			});
		}
		const defaultsType = url.searchParams.get("defaults");
		if (defaultsType === "reminder" || defaultsType === "escalation") {
			const task = await db.prepare(`SELECT id, task_name, status, planned_finish, progress_percentage,
              assigned_user_id, assigned_department_id, assigned_department
       FROM project_tasks WHERE id = ? AND project_id = ? AND company_id = ?`).bind(taskId, projectId, companyId).first();
			if (!task) return json({
				success: false,
				error: "Activity not found."
			}, 404);
			const project = await db.prepare(`SELECT project_name, project_number FROM projects WHERE id = ? AND company_id = ?`).bind(projectId, companyId).first();
			if (!project) return json({
				success: false,
				error: "Project not found."
			}, 404);
			if (defaultsType === "reminder") return json({
				success: true,
				data: {
					default_to: task.assigned_user_id ? [task.assigned_user_id] : [],
					default_cc: [],
					subject: `Reminder: ${task.task_name} — ${project.project_name}`,
					message: buildDefaultReminderMessage(task.task_name, task.planned_finish, task.status),
					can_send: canSendCommunication(user.access_type || user.role || "read_only", "reminder")
				}
			});
			if (defaultsType === "escalation") {
				let defaultTo = [];
				let defaultCc = [];
				let managerConfigured = true;
				let managerWarning = "";
				if (task.assigned_department_id) {
					const deptMgr = await db.prepare(`SELECT d.manager_id, u.id as uid
           FROM departments d
           LEFT JOIN users u ON d.manager_id = u.id AND u.company_id = ? AND u.is_active = 1
           WHERE d.id = ? AND d.company_id = ?`).bind(companyId, task.assigned_department_id, companyId).first();
					if (deptMgr?.manager_id && deptMgr.uid) defaultTo = [deptMgr.uid];
					else {
						managerConfigured = false;
						managerWarning = `Manager not configured for ${task.assigned_department || "Unknown"}.`;
					}
				} else {
					managerConfigured = false;
					managerWarning = "No department assigned to this activity.";
				}
				if (task.assigned_user_id) if (defaultTo.length > 0 && defaultTo[0] === task.assigned_user_id) {} else if (defaultTo.length === 0) {} else defaultCc = [task.assigned_user_id];
				const subject = `Escalation: ${task.task_name} — ${project.project_name}`;
				let overdueDays = null;
				if (task.planned_finish) {
					const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
					if (today > task.planned_finish) {
						const plannedDate = new Date(task.planned_finish);
						const diffMs = new Date(today).getTime() - plannedDate.getTime();
						overdueDays = Math.floor(diffMs / (1e3 * 60 * 60 * 24));
					}
				}
				const message = buildDefaultEscalationMessage(task.task_name, project.project_name, task.assigned_department, task.planned_finish, task.status, task.progress_percentage, overdueDays);
				return json({
					success: true,
					data: {
						default_to: defaultTo,
						default_cc: defaultCc,
						subject,
						message,
						can_send: canSendCommunication(user.access_type || user.role || "read_only", "escalation"),
						is_overdue: overdueDays !== null && overdueDays > 0,
						overdue_days: overdueDays,
						manager_configured: managerConfigured,
						warnings: managerWarning ? [managerWarning] : []
					}
				});
			}
		}
		const limit = parseInt(url.searchParams.get("limit") || "10");
		const offset = parseInt(url.searchParams.get("offset") || "0");
		const typeFilter = url.searchParams.get("type") || void 0;
		const result = await getActivityCommunicationHistory(db, companyId, taskId, {
			limit: Math.min(limit, 50),
			offset: Math.max(offset, 0),
			type: typeFilter
		});
		if (!result.success) return json({
			success: false,
			error: result.error
		}, 500);
		return json({
			success: true,
			data: result.data
		});
	} catch (err) {
		console.error("[ActivityCommunications GET] Error:", err?.message || err);
		return json({
			success: false,
			error: `Server error: ${err?.message || "Unknown error"}`
		}, 500);
	}
};
var POST = async ({ locals, request }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	const db = env.DB;
	const companyId = user.company_id;
	let body;
	try {
		body = await request.json();
	} catch {
		return json({
			success: false,
			error: "Invalid JSON body"
		}, 400);
	}
	if (body.action !== "send_communication") return json({
		success: false,
		error: "Unknown action"
	}, 400);
	if (!body.task_id) return json({
		success: false,
		error: "Missing required field: task_id"
	}, 400);
	const authResult = await authorizeActivityExecution(db, user, body.task_id);
	if (authResult === null) return json({
		success: false,
		error: "Activity not found"
	}, 404);
	if (!authResult.authorized) return json({
		success: false,
		error: authResult.reason
	}, 403);
	const { project_id, task_id, communication_type, to_recipients, cc_recipients, subject, message, send_in_app, send_email, request_id } = body;
	const result = await sendManualCommunication(db, companyId, user.access_type || user.role || "read_only", {
		project_id,
		task_id,
		sender_user_id: user.id,
		communication_type,
		to_recipients: to_recipients || [],
		cc_recipients: cc_recipients || [],
		subject: subject || "",
		message: message || "",
		send_in_app: send_in_app !== false,
		send_email: send_email === true,
		request_id: request_id || ""
	});
	if (!result.success) return json({
		success: false,
		error: result.error
	}, 400);
	return json({
		success: true,
		data: result.data
	});
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/activity-communications@_@ts
var page = () => activity_communications_exports;
//#endregion
export { page };
