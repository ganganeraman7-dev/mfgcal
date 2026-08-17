globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, a as Fragment, d as renderTemplate, h as maybeRenderHead, i as renderComponent, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { c as isOwnerOrAdmin } from "./rbac_DWywGumT.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_0OIamtv0.mjs";
import { n as getClientIp } from "./audit_BpYC0cKo.mjs";
import { a as getCalendar, b as WEEKDAY_LABELS, d as updateWorkingWeek } from "./calendar-service_CrKNFkHO.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/settings/calendars/[id].astro
var _id__exports = /* @__PURE__ */ __exportAll({
	default: () => $$Id,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
createAstro("https://mfgcal.com");
var $$Id = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Id;
	const user = Astro.locals.user;
	if (!isOwnerOrAdmin(user.access_type || user.role)) return Astro.redirect("/workspace/403/");
	const db = env.DB;
	const companyId = user.company_id;
	const calendarId = Astro.params.id;
	let success = "";
	let error = "";
	const calendar = await getCalendar(db, companyId, calendarId);
	if (!calendar) return Astro.redirect("/workspace/settings/calendars/");
	if (Astro.request.method === "POST") {
		const form = await Astro.request.formData();
		const action = form.get("action")?.toString();
		const ip = getClientIp(Astro.request);
		if (action === "update_working_week") {
			const workingDays = [];
			for (let i = 0; i <= 6; i++) workingDays.push({
				weekday: i,
				is_working_day: form.get(`wd_${i}`) === "1"
			});
			const result = await updateWorkingWeek(db, companyId, calendarId, workingDays, user.id, user.email, ip);
			if (result.success) {
				success = "Working week updated successfully.";
				const refreshed = await getCalendar(db, companyId, calendarId);
				if (refreshed) Object.assign(calendar, refreshed);
			} else error = result.errors?.map((e) => e.message).join(" ") || result.error || "Failed to update working week.";
		}
	}
	const url = Astro.url;
	if (!success) success = url.searchParams.get("msg") || "";
	if (!error) error = url.searchParams.get("err") || "";
	const displayOrder = [
		1,
		2,
		3,
		4,
		5,
		6,
		0
	];
	function isWorking(weekday) {
		const day = calendar.working_days.find((d) => d.weekday === weekday);
		return day ? day.is_working_day === 1 : false;
	}
	const workingCount = calendar.working_days.filter((d) => d.is_working_day === 1).length;
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": `${calendar.calendar_name} — Working Week`,
		"user": user
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="max-w-3xl space-y-6"><!-- Header --><div><a href="/workspace/settings/calendars/" class="text-sm text-text-muted hover:text-primary transition-colors">← Back to Calendars</a><h1 class="heading-1-workspace mt-2">${calendar.calendar_name}</h1><p class="text-text-muted text-sm mt-1">Code: <span class="font-mono">${calendar.calendar_code}</span> · Timezone: ${calendar.timezone}${calendar.is_default === 1 && renderTemplate`<span class="ml-2 px-1.5 py-0.5 bg-primary/10 text-primary text-xs rounded">Default</span>`}</p></div><!-- Flash Messages -->${success && renderTemplate`<div class="p-3 bg-success/10 border border-success/30 rounded-lg text-sm text-success">${success}</div>`}${error && renderTemplate`<div class="p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger">${error}</div>`}<!-- Working Week Summary --><div class="bg-surface-card border border-border rounded-lg p-4"><h2 class="text-sm font-medium text-text mb-3">Working Week Pattern</h2><p class="text-xs text-text-muted mb-4">${workingCount} working days per week</p><!-- Visual Pattern --><div class="grid grid-cols-7 gap-2 mb-4">${displayOrder.map((day) => renderTemplate`<div${addAttribute(["text-center p-3 rounded-lg border transition-colors", isWorking(day) ? "bg-success/10 border-success/30" : "bg-surface-elevated border-border"], "class:list")}><div class="text-xs font-medium text-text-muted">${WEEKDAY_LABELS[day]?.slice(0, 3)}</div><div${addAttribute(["text-lg mt-1", isWorking(day) ? "text-success" : "text-text-muted"], "class:list")}>${isWorking(day) ? "✓" : "✗"}</div></div>`)}</div></div><!-- Edit Working Week Form --><div class="bg-surface-card border border-border rounded-lg p-4"><h2 class="text-sm font-medium text-text mb-3">Update Working Week</h2><form method="POST" class="space-y-4"><input type="hidden" name="action" value="update_working_week"><input type="hidden" name="calendar_id"${addAttribute(calendar.id, "value")}><div class="grid grid-cols-7 gap-3">${displayOrder.map((day) => renderTemplate`<label class="flex flex-col items-center gap-2 p-3 border border-border rounded-lg hover:bg-surface-elevated transition-colors cursor-pointer"><span class="text-xs font-medium text-text-muted">${WEEKDAY_LABELS[day]}</span><input type="hidden"${addAttribute(`wd_${day}`, "name")} value="0"><input type="checkbox"${addAttribute(`wd_${day}`, "name")} value="1"${addAttribute(isWorking(day), "checked")} class="w-5 h-5 rounded border-border text-primary focus:ring-primary"></label>`)}</div><p class="text-xs text-text-muted">Select the days that are working days. At least one day must be marked as working.</p><button type="submit" class="px-4 py-2 bg-primary text-white text-sm rounded-lg hover:bg-primary/90 transition-colors">Save Working Week</button></form></div><!-- Calendar Info --><div class="bg-surface-card border border-border rounded-lg p-4"><h2 class="text-sm font-medium text-text mb-3">Calendar Details</h2><dl class="grid grid-cols-2 gap-3 text-sm"><dt class="text-text-muted">Code</dt><dd class="font-mono">${calendar.calendar_code}</dd><dt class="text-text-muted">Name</dt><dd>${calendar.calendar_name}</dd><dt class="text-text-muted">Timezone</dt><dd>${calendar.timezone}</dd><dt class="text-text-muted">Status</dt><dd>${calendar.is_active === 1 ? "Active" : "Archived"}</dd><dt class="text-text-muted">Default</dt><dd>${calendar.is_default === 1 ? "Yes" : "No"}</dd>${calendar.description && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`<dt class="text-text-muted">Description</dt><dd>${calendar.description}</dd>` })}`}<dt class="text-text-muted">Created</dt><dd>${new Date(calendar.created_at).toLocaleDateString()}</dd><dt class="text-text-muted">Updated</dt><dd>${new Date(calendar.updated_at).toLocaleDateString()}</dd></dl></div></div>` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/settings/calendars/[id].astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/settings/calendars/[id].astro";
var $$url = "/workspace/settings/calendars/[id]/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/settings/calendars/[id]@_@astro
var page = () => _id__exports;
//#endregion
export { page };
