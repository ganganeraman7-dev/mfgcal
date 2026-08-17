globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, d as renderTemplate, h as maybeRenderHead, i as renderComponent, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { c as isOwnerOrAdmin } from "./rbac_DWywGumT.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_0OIamtv0.mjs";
import { n as getClientIp } from "./audit_BpYC0cKo.mjs";
import { a as getCalendar, b as WEEKDAY_LABELS, c as restoreCalendar, d as updateWorkingWeek, g as PAGINATION_DEFAULTS, i as deactivateCalendar, l as setDefaultCalendar, n as archiveCalendar, r as createCalendar, s as listCalendars, t as activateCalendar, u as updateCalendar } from "./calendar-service_CrKNFkHO.mjs";
import { t as ensureDefaultCalendar } from "./seed_Bu9Qqni5.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/settings/calendars/index.astro
var calendars_exports = /* @__PURE__ */ __exportAll({
	default: () => $$Index,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
createAstro("https://mfgcal.com");
var $$Index = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Index;
	const user = Astro.locals.user;
	if (!isOwnerOrAdmin(user.access_type || user.role)) return Astro.redirect("/workspace/403/");
	const db = env.DB;
	const companyId = user.company_id;
	let success = "";
	let error = "";
	try {
		await ensureDefaultCalendar(db, companyId, user.id, user.email);
	} catch {}
	if (Astro.request.method === "POST") {
		const form = await Astro.request.formData();
		const action = form.get("action")?.toString();
		const ip = getClientIp(Astro.request);
		if (action === "create") {
			const workingDays = [];
			for (let i = 0; i <= 6; i++) workingDays.push({
				weekday: i,
				is_working_day: form.get(`wd_${i}`) === "1"
			});
			const result = await createCalendar(db, companyId, {
				calendar_code: form.get("calendar_code")?.toString().trim() || "",
				calendar_name: form.get("calendar_name")?.toString().trim() || "",
				description: form.get("description")?.toString().trim() || null,
				timezone: form.get("timezone")?.toString().trim() || "Asia/Kolkata",
				is_default: form.get("is_default") === "1",
				working_days: workingDays
			}, user.id, user.email, ip);
			if (result.success) success = `Calendar "${result.data.calendar_name}" created successfully.`;
			else error = result.errors?.map((e) => e.message).join(" ") || result.error || "Failed to create calendar.";
		}
		if (action === "update") {
			const calendarId = form.get("calendar_id")?.toString();
			if (calendarId) {
				const input = {};
				const code = form.get("calendar_code")?.toString().trim();
				const name = form.get("calendar_name")?.toString().trim();
				const desc = form.get("description")?.toString().trim();
				const tz = form.get("timezone")?.toString().trim();
				const isDefault = form.get("is_default");
				if (code !== void 0 && code !== "") input.calendar_code = code;
				if (name !== void 0 && name !== "") input.calendar_name = name;
				if (desc !== void 0) input.description = desc || null;
				if (tz !== void 0 && tz !== "") input.timezone = tz;
				if (isDefault !== void 0) input.is_default = isDefault === "1";
				const result = await updateCalendar(db, companyId, calendarId, input, user.id, user.email, ip);
				if (result.success) success = "Calendar updated successfully.";
				else error = result.errors?.map((e) => e.message).join(" ") || result.error || "Failed to update calendar.";
			}
		}
		if (action === "update_working_week") {
			const calendarId = form.get("calendar_id")?.toString();
			if (calendarId) {
				const workingDays = [];
				for (let i = 0; i <= 6; i++) workingDays.push({
					weekday: i,
					is_working_day: form.get(`wd_${i}`) === "1"
				});
				const result = await updateWorkingWeek(db, companyId, calendarId, workingDays, user.id, user.email, ip);
				if (result.success) success = "Working week updated.";
				else error = result.errors?.map((e) => e.message).join(" ") || result.error || "Failed to update working week.";
			}
		}
		if (action === "archive") {
			const calendarId = form.get("calendar_id")?.toString();
			if (calendarId) {
				const result = await archiveCalendar(db, companyId, calendarId, user.id, user.email, ip);
				if (result.success) success = "Calendar archived.";
				else error = result.error || "Failed to archive calendar.";
			}
		}
		if (action === "activate") {
			const calendarId = form.get("calendar_id")?.toString();
			if (calendarId) {
				const result = await activateCalendar(db, companyId, calendarId, user.id, user.email, ip);
				if (result.success) success = "Calendar activated.";
				else error = result.error || "Failed to activate calendar.";
			}
		}
		if (action === "deactivate") {
			const calendarId = form.get("calendar_id")?.toString();
			if (calendarId) {
				const result = await deactivateCalendar(db, companyId, calendarId, user.id, user.email, ip);
				if (result.success) success = "Calendar deactivated.";
				else error = result.error || "Failed to deactivate calendar.";
			}
		}
		if (action === "restore") {
			const calendarId = form.get("calendar_id")?.toString();
			if (calendarId) {
				const result = await restoreCalendar(db, companyId, calendarId, user.id, user.email, ip);
				if (result.success) success = "Calendar restored.";
				else error = result.error || "Failed to restore calendar.";
			}
		}
		if (action === "set_default") {
			const calendarId = form.get("calendar_id")?.toString();
			if (calendarId) {
				const result = await setDefaultCalendar(db, companyId, calendarId, user.id, user.email, ip);
				if (result.success) success = "Default calendar updated.";
				else error = result.error || "Failed to set default calendar.";
			}
		}
		if (success || error) {
			const params = new URLSearchParams(Astro.url.searchParams);
			if (success) params.set("msg", success);
			if (error) params.set("err", error);
			return Astro.redirect(`/workspace/settings/calendars/?${params.toString()}`);
		}
	}
	const url = Astro.url;
	success = url.searchParams.get("msg") || "";
	error = url.searchParams.get("err") || "";
	const search = url.searchParams.get("q") || "";
	const filterActive = url.searchParams.get("status") || "active";
	const sortBy = url.searchParams.get("sort") || "created_at";
	const sortDir = url.searchParams.get("dir") || "desc";
	const page = Math.max(1, parseInt(url.searchParams.get("page") || "1"));
	const perPage = PAGINATION_DEFAULTS.PER_PAGE;
	const listResult = await listCalendars(db, companyId, {
		search: search || void 0,
		is_active: filterActive === "active" ? true : filterActive === "archived" ? false : void 0,
		sort_by: sortBy,
		sort_dir: sortDir,
		page,
		per_page: perPage
	});
	const calendars = listResult.items;
	const total = listResult.total;
	const totalPages = listResult.total_pages;
	const calendarsWithDays = [];
	for (const cal of calendars) {
		const full = await getCalendar(db, companyId, cal.id);
		calendarsWithDays.push(full || cal);
	}
	const editId = url.searchParams.get("edit") || "";
	let editCalendar = null;
	if (editId) editCalendar = await getCalendar(db, companyId, editId);
	function sortUrl(field) {
		const params = new URLSearchParams();
		if (search) params.set("q", search);
		if (filterActive !== "active") params.set("status", filterActive);
		params.set("sort", field);
		params.set("dir", sortBy === field && sortDir === "asc" ? "desc" : "asc");
		return `/workspace/settings/calendars/?${params.toString()}`;
	}
	function sortIndicator(field) {
		if (sortBy !== field) return "";
		return sortDir === "asc" ? " ↑" : " ↓";
	}
	function getWorkingDaysSummary(cal) {
		if (!cal.working_days || cal.working_days.length === 0) return {
			working: 0,
			nonWorking: 7
		};
		const working = cal.working_days.filter((d) => d.is_working_day).length;
		return {
			working,
			nonWorking: 7 - working
		};
	}
	function isCalDayWorking(cal, weekday) {
		if (!cal.working_days) return false;
		const day = cal.working_days.find((d) => d.weekday === weekday);
		return day ? !!day.is_working_day : false;
	}
	const weekdayOrder = [
		1,
		2,
		3,
		4,
		5,
		6,
		0
	];
	const weekdayShort = [
		"Su",
		"Mo",
		"Tu",
		"We",
		"Th",
		"Fr",
		"Sa"
	];
	const inputClass = "w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary";
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": "Working Calendars",
		"user": user
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="max-w-5xl space-y-6"><!-- Header --><div><a href="/workspace/settings/" class="text-sm text-text-muted hover:text-primary transition-colors">← Back to Settings</a><h1 class="heading-1-workspace mt-2">Working Calendars</h1><p class="text-text-muted text-sm mt-1">Define company working day patterns. Calendars determine which days are working days for scheduling.</p></div><!-- Flash Messages -->${success && renderTemplate`<div class="p-3 bg-success/10 border border-success/30 rounded-lg text-sm text-success">${success}</div>`}${error && renderTemplate`<div class="p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger">${error}</div>`}<!-- Search & Filters --><div class="flex flex-col sm:flex-row gap-3"><form method="GET" class="flex-1 relative"><svg class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"></circle><path d="M21 21l-4.35-4.35"></path></svg><input type="text" name="q"${addAttribute(search, "value")} placeholder="Search calendars..." class="w-full pl-10 pr-4 py-2.5 bg-surface-card border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors">${filterActive !== "active" && renderTemplate`<input type="hidden" name="status"${addAttribute(filterActive, "value")}>`}</form><div class="flex gap-2"><a${addAttribute(`/workspace/settings/calendars/?status=active${search ? "&q=" + encodeURIComponent(search) : ""}`, "href")}${addAttribute(["px-3 py-2 rounded-lg text-sm border transition-colors", filterActive === "active" ? "bg-primary/10 border-primary/30 text-primary" : "border-border text-text-muted hover:text-text hover:bg-surface-elevated"], "class:list")}>Active</a><a${addAttribute(`/workspace/settings/calendars/?status=archived${search ? "&q=" + encodeURIComponent(search) : ""}`, "href")}${addAttribute(["px-3 py-2 rounded-lg text-sm border transition-colors", filterActive === "archived" ? "bg-warning/10 border-warning/30 text-warning" : "border-border text-text-muted hover:text-text hover:bg-surface-elevated"], "class:list")}>Archived</a><a${addAttribute(`/workspace/settings/calendars/?status=all${search ? "&q=" + encodeURIComponent(search) : ""}`, "href")}${addAttribute(["px-3 py-2 rounded-lg text-sm border transition-colors", filterActive === "all" ? "bg-surface-elevated border-border text-text" : "border-border text-text-muted hover:text-text hover:bg-surface-elevated"], "class:list")}>All</a></div></div><!-- Create / Edit Form --><details class="bg-surface-card border border-border rounded-lg"${addAttribute(!!editCalendar, "open")}><summary class="px-4 py-3 cursor-pointer text-sm font-medium text-text hover:bg-surface-elevated rounded-lg transition-colors">${editCalendar ? `Edit: ${editCalendar.calendar_name}` : "+ Create New Calendar"}</summary><form method="POST" class="p-4 pt-0 space-y-4 border-t border-border"><input type="hidden" name="action"${addAttribute(editCalendar ? "update" : "create", "value")}>${editCalendar && renderTemplate`<input type="hidden" name="calendar_id"${addAttribute(editCalendar.id, "value")}>`}<div class="grid grid-cols-1 sm:grid-cols-2 gap-4"><div><label class="block text-xs font-medium text-text-muted mb-1">Calendar Code *</label><input type="text" name="calendar_code"${addAttribute(editCalendar?.calendar_code || "", "value")} required placeholder="e.g. MFG-6DAY"${addAttribute(inputClass, "class")}></div><div><label class="block text-xs font-medium text-text-muted mb-1">Calendar Name *</label><input type="text" name="calendar_name"${addAttribute(editCalendar?.calendar_name || "", "value")} required placeholder="e.g. Manufacturing 6-Day Calendar"${addAttribute(inputClass, "class")}></div></div><div class="grid grid-cols-1 sm:grid-cols-2 gap-4"><div><label class="block text-xs font-medium text-text-muted mb-1">Timezone</label><select name="timezone"${addAttribute(inputClass, "class")}><option value="Asia/Kolkata"${addAttribute(!editCalendar?.timezone || editCalendar?.timezone === "Asia/Kolkata", "selected")}>Asia/Kolkata (IST)</option><option value="America/New_York"${addAttribute(editCalendar?.timezone === "America/New_York", "selected")}>America/New_York (EST)</option><option value="Europe/London"${addAttribute(editCalendar?.timezone === "Europe/London", "selected")}>Europe/London (GMT)</option><option value="Europe/Berlin"${addAttribute(editCalendar?.timezone === "Europe/Berlin", "selected")}>Europe/Berlin (CET)</option><option value="Asia/Tokyo"${addAttribute(editCalendar?.timezone === "Asia/Tokyo", "selected")}>Asia/Tokyo (JST)</option><option value="America/Los_Angeles"${addAttribute(editCalendar?.timezone === "America/Los_Angeles", "selected")}>America/Los_Angeles (PST)</option><option value="Asia/Dubai"${addAttribute(editCalendar?.timezone === "Asia/Dubai", "selected")}>Asia/Dubai (GST)</option><option value="UTC"${addAttribute(editCalendar?.timezone === "UTC", "selected")}>UTC</option></select></div><div><label class="block text-xs font-medium text-text-muted mb-1">Description</label><input type="text" name="description"${addAttribute(editCalendar?.description || "", "value")} placeholder="Optional description"${addAttribute(inputClass, "class")}></div></div><!-- Working Days Pattern -->${!editCalendar && renderTemplate`<div><label class="block text-xs font-medium text-text-muted mb-2">Working Days</label><div class="flex flex-wrap gap-3">${[
		1,
		2,
		3,
		4,
		5,
		6,
		0
	].map((day) => renderTemplate`<label class="flex items-center gap-1.5 text-sm"><input type="hidden"${addAttribute(`wd_${day}`, "name")} value="0"><input type="checkbox"${addAttribute(`wd_${day}`, "name")} value="1"${addAttribute(day !== 0, "checked")} class="w-4 h-4 rounded border-border text-primary focus:ring-primary"><span>${WEEKDAY_LABELS[day]?.slice(0, 3)}</span></label>`)}</div><p class="text-xs text-text-muted mt-1">Default: Monday–Saturday working, Sunday off.</p></div>`}<div class="flex items-center gap-3"><label class="flex items-center gap-1.5 text-sm"><input type="hidden" name="is_default" value="0"><input type="checkbox" name="is_default" value="1"${addAttribute(editCalendar?.is_default === 1, "checked")} class="w-4 h-4 rounded border-border text-primary focus:ring-primary"><span>Set as company default</span></label></div><div class="flex gap-2"><button type="submit" class="px-4 py-2 bg-primary text-white text-sm rounded-lg hover:bg-primary/90 transition-colors">${editCalendar ? "Update Calendar" : "Create Calendar"}</button>${editCalendar && renderTemplate`<a href="/workspace/settings/calendars/" class="px-4 py-2 border border-border text-sm rounded-lg hover:bg-surface-elevated transition-colors">Cancel</a>`}</div></form></details><!-- Calendar List -->${calendars.length === 0 ? renderTemplate`<div class="text-center py-12 text-text-muted"><p class="text-lg">No calendars found.</p><p class="text-sm mt-1">Create your first working calendar to define company working days.</p></div>` : renderTemplate`<div class="bg-surface-card border border-border rounded-lg overflow-hidden"><div class="overflow-x-auto"><table class="w-full text-sm"><thead class="bg-surface-elevated border-b border-border"><tr><th class="text-left px-4 py-3 font-medium text-text-muted"><a${addAttribute(sortUrl("calendar_name"), "href")} class="hover:text-text">Name${sortIndicator("calendar_name")}</a></th><th class="text-left px-4 py-3 font-medium text-text-muted"><a${addAttribute(sortUrl("calendar_code"), "href")} class="hover:text-text">Code${sortIndicator("calendar_code")}</a></th><th class="text-left px-4 py-3 font-medium text-text-muted">Working Days</th><th class="text-left px-4 py-3 font-medium text-text-muted">Timezone</th><th class="text-left px-4 py-3 font-medium text-text-muted">Status</th><th class="text-right px-4 py-3 font-medium text-text-muted">Actions</th></tr></thead><tbody class="divide-y divide-border">${calendarsWithDays.map((cal) => {
		const summary = getWorkingDaysSummary(cal);
		return renderTemplate`<tr class="hover:bg-surface-elevated/50 transition-colors"><td class="px-4 py-3"><div class="flex items-center gap-2"><span class="font-medium text-text">${cal.calendar_name}</span>${cal.is_default === 1 && renderTemplate`<span class="px-1.5 py-0.5 bg-primary/10 text-primary text-xs rounded">Default</span>`}</div>${cal.description && renderTemplate`<p class="text-xs text-text-muted mt-0.5">${cal.description}</p>`}</td><td class="px-4 py-3 text-text-muted font-mono text-xs">${cal.calendar_code}</td><td class="px-4 py-3"><div class="flex items-center gap-0.5">${weekdayOrder.map((day) => renderTemplate`<span${addAttribute(["inline-flex items-center justify-center w-5 h-5 rounded text-[10px] font-medium", isCalDayWorking(cal, day) ? "bg-success/15 text-success" : "bg-surface-elevated text-text-muted"], "class:list")}>${weekdayShort[day]}</span>`)}</div><p class="text-[10px] text-text-muted mt-0.5">${summary.working} working · ${summary.nonWorking} off</p></td><td class="px-4 py-3 text-text-muted text-xs">${cal.timezone}</td><td class="px-4 py-3">${cal.is_active === 1 ? renderTemplate`<span class="px-2 py-0.5 bg-success/10 text-success text-xs rounded-full">Active</span>` : renderTemplate`<span class="px-2 py-0.5 bg-warning/10 text-warning text-xs rounded-full">Archived</span>`}</td><td class="px-4 py-3"><div class="flex items-center justify-end gap-1"><a${addAttribute(`/workspace/settings/calendars/?edit=${cal.id}`, "href")} class="px-2 py-1 text-xs border border-border rounded hover:bg-surface-elevated transition-colors">Edit</a><a${addAttribute(`/workspace/settings/calendars/${cal.id}/`, "href")} class="px-2 py-1 text-xs border border-border rounded hover:bg-surface-elevated transition-colors">Working Week</a><a${addAttribute(`/workspace/settings/calendars/${cal.id}/exceptions/`, "href")} class="px-2 py-1 text-xs border border-border rounded hover:bg-surface-elevated transition-colors">Exceptions</a>${cal.is_active === 1 && cal.is_default !== 1 && renderTemplate`<form method="POST" class="inline"><input type="hidden" name="action" value="archive"><input type="hidden" name="calendar_id"${addAttribute(cal.id, "value")}><button type="submit" class="px-2 py-1 text-xs border border-border rounded hover:bg-danger/10 hover:text-danger hover:border-danger/30 transition-colors">Archive</button></form>`}${cal.is_active !== 1 && renderTemplate`<form method="POST" class="inline"><input type="hidden" name="action" value="restore"><input type="hidden" name="calendar_id"${addAttribute(cal.id, "value")}><button type="submit" class="px-2 py-1 text-xs border border-border rounded hover:bg-success/10 hover:text-success hover:border-success/30 transition-colors">Restore</button></form>`}${cal.is_active === 1 && cal.is_default !== 1 && renderTemplate`<form method="POST" class="inline"><input type="hidden" name="action" value="set_default"><input type="hidden" name="calendar_id"${addAttribute(cal.id, "value")}><button type="submit" class="px-2 py-1 text-xs border border-border rounded hover:bg-primary/10 hover:text-primary hover:border-primary/30 transition-colors">Set Default</button></form>`}</div></td></tr>`;
	})}</tbody></table></div><!-- Pagination -->${totalPages > 1 && renderTemplate`<div class="px-4 py-3 border-t border-border flex items-center justify-between text-sm"><span class="text-text-muted">Showing ${(page - 1) * perPage + 1}–${Math.min(page * perPage, total)} of ${total}</span><div class="flex gap-1">${page > 1 && renderTemplate`<a${addAttribute(`/workspace/settings/calendars/?page=${page - 1}${search ? "&q=" + encodeURIComponent(search) : ""}${filterActive !== "active" ? "&status=" + filterActive : ""}`, "href")} class="px-3 py-1 border border-border rounded hover:bg-surface-elevated transition-colors">← Prev</a>`}${page < totalPages && renderTemplate`<a${addAttribute(`/workspace/settings/calendars/?page=${page + 1}${search ? "&q=" + encodeURIComponent(search) : ""}${filterActive !== "active" ? "&status=" + filterActive : ""}`, "href")} class="px-3 py-1 border border-border rounded hover:bg-surface-elevated transition-colors">Next →</a>`}</div></div>`}</div>`}</div>` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/settings/calendars/index.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/settings/calendars/index.astro";
var $$url = "/workspace/settings/calendars/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/settings/calendars/index@_@astro
var page = () => calendars_exports;
//#endregion
export { page };
