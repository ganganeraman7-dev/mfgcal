globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as REMINDER_SCHEDULE, g as ESCALATION_MATRIX, t as dispatch } from "./service_fDMFasG9.mjs";
import { r as sendEmail } from "./email_FUQxCmpw.mjs";
import { env } from "cloudflare:workers";
//#region src/lib/notifications/cron.ts
/**
* Reminder & Escalation Cron Worker
* Runs daily: processes reminders, overdue checks, escalations, email queue.
*/
async function processNotificationCron(env) {
	const db = env.DB;
	let reminders = 0;
	let escalations = 0;
	reminders = await processReminders(db, env);
	escalations = await processEscalations(db, env);
	await processRfqOverdue(db, env);
	const emailResult = await processEmailQueue(db, env.BREVO_API_KEY);
	return {
		reminders,
		escalations,
		...emailResult
	};
}
async function processReminders(db, env) {
	let count = 0;
	(/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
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
