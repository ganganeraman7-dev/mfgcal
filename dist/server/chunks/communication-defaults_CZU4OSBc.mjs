globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
//#region src/lib/reminders/communication-defaults.ts
var communication_defaults_exports = /* @__PURE__ */ __exportAll({
	buildDefaultMessage: () => buildDefaultMessage,
	buildDefaultSubject: () => buildDefaultSubject
});
function buildDefaultSubject(type, ctx) {
	const stepLabel = ctx.step_name || ctx.department_name || "Current Step";
	switch (type) {
		case "reminder": return `Reminder: RFQ ${ctx.rfq_number} — ${stepLabel}`;
		case "manager_escalation": return `Escalation: RFQ ${ctx.rfq_number} — ${stepLabel} (Manager)`;
		case "management_escalation": return `Escalation: RFQ ${ctx.rfq_number} — ${stepLabel} (Management)`;
	}
}
function buildDefaultMessage(type, ctx) {
	const stepLabel = ctx.step_name || ctx.department_name || "the current workflow step";
	const dueLine = ctx.target_date ? `Target date: ${formatDate(ctx.target_date)}` : "";
	const overdueLine = ctx.overdue_days && ctx.overdue_days > 0 ? `This step is ${ctx.overdue_days} day${ctx.overdue_days > 1 ? "s" : ""} overdue.` : "";
	const customerLine = ctx.customer_name ? `Customer: ${ctx.customer_name}` : "";
	switch (type) {
		case "reminder": return [
			`This is a reminder that RFQ ${ctx.rfq_number} is awaiting action for ${stepLabel}.`,
			"",
			customerLine,
			ctx.pending_departments && ctx.pending_departments.length > 1 ? `Pending departments: ${ctx.pending_departments.join(", ")}` : "",
			dueLine,
			overdueLine,
			"",
			"Please complete your review at the earliest.",
			"",
			"Regards,",
			"MfgCal RFQ Tracker"
		].filter((l) => l !== void 0 && l !== "").join("\n").trim();
		case "manager_escalation": return [
			`RFQ ${ctx.rfq_number} requires manager attention.`,
			"",
			ctx.pending_departments && ctx.pending_departments.length > 1 ? `The following departments are pending: ${ctx.pending_departments.join(", ")}.` : `The step "${stepLabel}" is pending${ctx.assigned_user_name ? ` with ${ctx.assigned_user_name}` : ""}.`,
			customerLine,
			dueLine,
			overdueLine,
			"",
			"Please review and take appropriate action.",
			"",
			"Regards,",
			"MfgCal RFQ Tracker"
		].filter((l) => l !== void 0 && l !== "").join("\n").trim();
		case "management_escalation": return [
			`RFQ ${ctx.rfq_number} has been escalated to management.`,
			"",
			ctx.pending_departments && ctx.pending_departments.length > 1 ? `The following departments remain incomplete and require immediate attention: ${ctx.pending_departments.join(", ")}.` : `The step "${stepLabel}" remains incomplete and requires immediate attention.`,
			customerLine,
			dueLine,
			overdueLine,
			"",
			"Please intervene or assign appropriate resources.",
			"",
			"Regards,",
			"MfgCal RFQ Tracker"
		].filter((l) => l !== void 0 && l !== "").join("\n").trim();
	}
}
function formatDate(dateStr) {
	try {
		return (/* @__PURE__ */ new Date(dateStr + "T00:00:00")).toLocaleDateString("en-IN", {
			day: "2-digit",
			month: "short",
			year: "numeric"
		});
	} catch {
		return dateStr;
	}
}
//#endregion
export { buildDefaultSubject as n, communication_defaults_exports as r, buildDefaultMessage as t };
