globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { f as resolveAccessType } from "./rbac_DRrRTgag.mjs";
import { a as getReminderHistory, c as sendReminder, i as checkCooldown, n as canEscalate, o as resolveEscalationEmails, r as canSendReminder, s as sendEscalation } from "./service_Cm9Cqj9_.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/api/reminders.ts
var reminders_exports = /* @__PURE__ */ __exportAll({
	POST: () => POST,
	prerender: () => false
});
var json = (d, s = 200) => new Response(JSON.stringify(d), {
	status: s,
	headers: { "Content-Type": "application/json" }
});
var POST = async ({ locals, request }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	const accessType = resolveAccessType(user);
	const db = env.DB;
	const body = await request.json();
	const { action } = body;
	try {
		if (action === "send_reminder") {
			if (!canSendReminder(accessType)) return json({ error: "You do not have permission to send reminders." }, 403);
			const result = await sendReminder(db, env, {
				rfq_id: body.rfq_id,
				company_id: user.company_id,
				sent_by_user_id: user.id,
				recipient_email: body.recipient_email,
				recipient_user_id: body.recipient_user_id || void 0,
				subject: body.subject || "RFQ Reminder",
				message: body.message
			});
			return json(result, result.success ? 200 : 429);
		}
		if (action === "send_escalation") {
			if (!canEscalate(accessType)) return json({ error: "You do not have permission to escalate RFQs." }, 403);
			const result = await sendEscalation(db, env, {
				rfq_id: body.rfq_id,
				company_id: user.company_id,
				sent_by_user_id: user.id,
				targets: body.targets || [],
				reason: body.reason || void 0,
				department_code: body.department_code,
				rfq_number: body.rfq_number,
				manual_email: body.manual_email || void 0
			});
			return json(result, result.success ? 200 : 429);
		}
		if (action === "check_cooldown") return json(await checkCooldown(db, body.rfq_id, body.reminder_type || "reminder"));
		if (action === "get_history") {
			if (!canSendReminder(accessType)) return json({ error: "Forbidden" }, 403);
			return json({ history: await getReminderHistory(db, body.rfq_id, user.company_id) });
		}
		if (action === "resolve_escalation_emails") {
			if (!canEscalate(accessType)) return json({ error: "Forbidden" }, 403);
			return json({ emails: await resolveEscalationEmails(db, {
				rfq_id: body.rfq_id,
				company_id: user.company_id,
				department_code: body.department_code
			}) });
		}
		return json({ error: "Invalid action" }, 400);
	} catch (e) {
		console.error("[Reminders API]", e?.message || e);
		return json({ error: e.message || "Internal error" }, 500);
	}
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/reminders@_@ts
var page = () => reminders_exports;
//#endregion
export { page };
