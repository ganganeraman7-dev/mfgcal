globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, d as renderTemplate, h as maybeRenderHead, i as renderComponent, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { c as isOwnerOrAdmin } from "./rbac_3zVccNoL.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_ByB2aCmk.mjs";
import { n as getClientIp } from "./audit_BpYC0cKo.mjs";
import { _ as VALID_EXCEPTION_CATEGORIES, a as getCalendar, g as PAGINATION_DEFAULTS, h as EXCEPTION_TYPE_LABELS, m as EXCEPTION_CATEGORY_LABELS, v as VALID_EXCEPTION_TYPES } from "./calendar-service_CrKNFkHO.mjs";
import { a as getException, c as updateException, n as createException, r as deleteException, s as listExceptions, t as bulkCreateExceptions } from "./calendar-exception-service_ogekr1Me.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/settings/calendars/[id]/exceptions/index.astro
var exceptions_exports = /* @__PURE__ */ __exportAll({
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
	const { id: calendarId } = Astro.params;
	if (!calendarId) return Astro.redirect("/workspace/settings/calendars/");
	const calendar = await getCalendar(db, companyId, calendarId);
	if (!calendar) return Astro.redirect("/workspace/settings/calendars/");
	if (Astro.request.method === "POST") {
		const form = await Astro.request.formData();
		const action = form.get("action")?.toString();
		const ip = getClientIp(Astro.request);
		if (action === "create") {
			const result = await createException(db, companyId, {
				calendar_id: calendarId,
				exception_date: form.get("exception_date")?.toString().trim() || "",
				exception_type: form.get("exception_type")?.toString().trim() || "",
				exception_category: form.get("exception_category")?.toString().trim() || "",
				name: form.get("name")?.toString().trim() || "",
				description: form.get("description")?.toString().trim() || null,
				is_recurring: form.get("is_recurring") === "1"
			}, user.id, user.email, ip);
			if (result.success) success = `Exception "${result.data.name}" created for ${result.data.exception_date}.`;
			else error = result.errors?.map((e) => e.message).join(" ") || result.error || "Failed to create exception.";
		}
		if (action === "update") {
			const excId = form.get("exception_id")?.toString();
			if (excId) {
				const input = {};
				const excDate = form.get("exception_date")?.toString().trim();
				const excType = form.get("exception_type")?.toString().trim();
				const excCategory = form.get("exception_category")?.toString().trim();
				const excName = form.get("name")?.toString().trim();
				const excDesc = form.get("description")?.toString().trim();
				const excRecurring = form.get("is_recurring");
				if (excDate) input.exception_date = excDate;
				if (excType) input.exception_type = excType;
				if (excCategory) input.exception_category = excCategory;
				if (excName) input.name = excName;
				if (excDesc !== void 0) input.description = excDesc || null;
				if (excRecurring !== null) input.is_recurring = excRecurring === "1";
				const result = await updateException(db, companyId, excId, input, user.id, user.email, ip);
				if (result.success) success = "Exception updated successfully.";
				else error = result.errors?.map((e) => e.message).join(" ") || result.error || "Failed to update exception.";
			}
		}
		if (action === "delete") {
			const excId = form.get("exception_id")?.toString();
			if (excId) {
				const result = await deleteException(db, companyId, excId, user.id, user.email, ip);
				if (result.success) success = "Exception deleted.";
				else error = result.error || "Failed to delete exception.";
			}
		}
		if (action === "bulk_create") {
			const lines = (form.get("bulk_data")?.toString().trim() || "").split("\n").filter((l) => l.trim());
			if (lines.length > 0) {
				const result = await bulkCreateExceptions(db, companyId, {
					calendar_id: calendarId,
					exceptions: lines.map((line) => {
						const parts = line.split("|").map((p) => p.trim());
						return {
							calendar_id: calendarId,
							exception_date: parts[0] || "",
							exception_type: parts[1] || "holiday",
							exception_category: parts[2] || "company_holiday",
							name: parts[3] || parts[0] || "",
							is_recurring: parts[4] === "recurring"
						};
					})
				}, user.id, user.email, ip);
				if (result.success) {
					success = `Bulk import: ${result.data.created} created, ${result.data.skipped} skipped (duplicates).`;
					if (result.data.errors.length > 0) error = `${result.data.errors.length} entries had errors.`;
				} else error = result.error || "Bulk import failed.";
			} else error = "No data provided for bulk import.";
		}
		if (success || error) {
			const params = new URLSearchParams(Astro.url.searchParams);
			if (success) params.set("msg", success);
			if (error) params.set("err", error);
			return Astro.redirect(`/workspace/settings/calendars/${calendarId}/exceptions/?${params.toString()}`);
		}
	}
	const url = Astro.url;
	success = url.searchParams.get("msg") || "";
	error = url.searchParams.get("err") || "";
	const search = url.searchParams.get("q") || "";
	const filterType = url.searchParams.get("type") || "";
	const filterCategory = url.searchParams.get("category") || "";
	const filterRecurring = url.searchParams.get("recurring") || "";
	const dateFrom = url.searchParams.get("from") || "";
	const dateTo = url.searchParams.get("to") || "";
	const sortBy = url.searchParams.get("sort") || "exception_date";
	const sortDir = url.searchParams.get("dir") || "asc";
	const page = Math.max(1, parseInt(url.searchParams.get("page") || "1"));
	const perPage = PAGINATION_DEFAULTS.PER_PAGE;
	const listResult = await listExceptions(db, companyId, {
		calendar_id: calendarId,
		search: search || void 0,
		exception_type: filterType ? filterType : void 0,
		exception_category: filterCategory ? filterCategory : void 0,
		is_recurring: filterRecurring === "yes" ? true : filterRecurring === "no" ? false : void 0,
		date_from: dateFrom || void 0,
		date_to: dateTo || void 0,
		sort_by: sortBy,
		sort_dir: sortDir,
		page,
		per_page: perPage
	});
	const exceptions = listResult.items;
	const total = listResult.total;
	const totalPages = listResult.total_pages;
	const editId = url.searchParams.get("edit") || "";
	let editException = null;
	if (editId) editException = await getException(db, companyId, editId);
	function buildFilterUrl(overrides = {}) {
		const params = new URLSearchParams();
		const values = {
			q: search,
			type: filterType,
			category: filterCategory,
			recurring: filterRecurring,
			from: dateFrom,
			to: dateTo,
			sort: sortBy,
			dir: sortDir,
			...overrides
		};
		for (const [k, v] of Object.entries(values)) if (v && v !== "" && !(k === "sort" && v === "exception_date") && !(k === "dir" && v === "asc")) params.set(k, v);
		const str = params.toString();
		return `/workspace/settings/calendars/${calendarId}/exceptions/${str ? "?" + str : ""}`;
	}
	function sortUrl(field) {
		return buildFilterUrl({
			sort: field,
			dir: sortBy === field && sortDir === "asc" ? "desc" : "asc"
		});
	}
	function sortIndicator(field) {
		if (sortBy !== field) return "";
		return sortDir === "asc" ? " ↑" : " ↓";
	}
	const inputClass = "w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary";
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": `Exceptions — ${calendar.calendar_name}`,
		"user": user
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="max-w-6xl space-y-6"><!-- Header --><div><div class="flex items-center gap-2 text-sm text-text-muted"><a href="/workspace/settings/" class="hover:text-primary transition-colors">Settings</a><span>›</span><a href="/workspace/settings/calendars/" class="hover:text-primary transition-colors">Calendars</a><span>›</span><span>${calendar.calendar_name}</span></div><h1 class="heading-1-workspace mt-2">Holiday & Exception Management</h1><p class="text-text-muted text-sm mt-1">Manage exceptions for <strong>${calendar.calendar_name}</strong> (${calendar.calendar_code}). Exceptions override the weekly working pattern for specific dates.</p></div><!-- Flash Messages -->${success && renderTemplate`<div class="p-3 bg-success/10 border border-success/30 rounded-lg text-sm text-success">${success}</div>`}${error && renderTemplate`<div class="p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger">${error}</div>`}<!-- Filters --><div class="flex flex-col lg:flex-row gap-3"><form method="GET"${addAttribute(`/workspace/settings/calendars/${calendarId}/exceptions/`, "action")} class="flex-1 flex flex-wrap gap-2"><div class="relative flex-1 min-w-[180px]"><svg class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"></circle><path d="M21 21l-4.35-4.35"></path></svg><input type="text" name="q"${addAttribute(search, "value")} placeholder="Search exceptions..." class="w-full pl-10 pr-4 py-2 bg-surface-card border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"></div><select name="type" class="px-3 py-2 bg-surface-card border border-border rounded-lg text-sm"><option value="">All Types</option>${VALID_EXCEPTION_TYPES.map((t) => renderTemplate`<option${addAttribute(t, "value")}${addAttribute(filterType === t, "selected")}>${EXCEPTION_TYPE_LABELS[t]}</option>`)}</select><select name="category" class="px-3 py-2 bg-surface-card border border-border rounded-lg text-sm"><option value="">All Categories</option>${VALID_EXCEPTION_CATEGORIES.map((c) => renderTemplate`<option${addAttribute(c, "value")}${addAttribute(filterCategory === c, "selected")}>${EXCEPTION_CATEGORY_LABELS[c]}</option>`)}</select><input type="date" name="from"${addAttribute(dateFrom, "value")} placeholder="From" class="px-3 py-2 bg-surface-card border border-border rounded-lg text-sm" title="Date from"><input type="date" name="to"${addAttribute(dateTo, "value")} placeholder="To" class="px-3 py-2 bg-surface-card border border-border rounded-lg text-sm" title="Date to"><select name="recurring" class="px-3 py-2 bg-surface-card border border-border rounded-lg text-sm"><option value="">All</option><option value="yes"${addAttribute(filterRecurring === "yes", "selected")}>Recurring</option><option value="no"${addAttribute(filterRecurring === "no", "selected")}>One-time</option></select><button type="submit" class="px-4 py-2 bg-primary text-white text-sm rounded-lg hover:bg-primary/90 transition-colors">Filter</button><a${addAttribute(`/workspace/settings/calendars/${calendarId}/exceptions/`, "href")} class="px-4 py-2 border border-border text-sm rounded-lg hover:bg-surface-elevated transition-colors">Clear</a></form></div><!-- Create / Edit Exception Form --><details class="bg-surface-card border border-border rounded-lg"${addAttribute(!!editException, "open")}><summary class="px-4 py-3 cursor-pointer text-sm font-medium text-text hover:bg-surface-elevated rounded-lg transition-colors">${editException ? `Edit: ${editException.name}` : "+ Add Exception"}</summary><form method="POST" class="p-4 pt-0 space-y-4 border-t border-border"><input type="hidden" name="action"${addAttribute(editException ? "update" : "create", "value")}>${editException && renderTemplate`<input type="hidden" name="exception_id"${addAttribute(editException.id, "value")}>`}<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"><div><label class="block text-xs font-medium text-text-muted mb-1">Date *</label><input type="date" name="exception_date"${addAttribute(editException?.exception_date || "", "value")} required${addAttribute(inputClass, "class")}></div><div><label class="block text-xs font-medium text-text-muted mb-1">Name *</label><input type="text" name="name"${addAttribute(editException?.name || "", "value")} required placeholder="e.g. Independence Day"${addAttribute(inputClass, "class")}></div><div><label class="block text-xs font-medium text-text-muted mb-1">Type *</label><select name="exception_type" required${addAttribute(inputClass, "class")}>${VALID_EXCEPTION_TYPES.map((t) => renderTemplate`<option${addAttribute(t, "value")}${addAttribute(editException?.exception_type === t, "selected")}>${EXCEPTION_TYPE_LABELS[t]}</option>`)}</select></div></div><div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"><div><label class="block text-xs font-medium text-text-muted mb-1">Category *</label><select name="exception_category" required${addAttribute(inputClass, "class")}>${VALID_EXCEPTION_CATEGORIES.map((c) => renderTemplate`<option${addAttribute(c, "value")}${addAttribute(editException?.exception_category === c, "selected")}>${EXCEPTION_CATEGORY_LABELS[c]}</option>`)}</select></div><div><label class="block text-xs font-medium text-text-muted mb-1">Description</label><input type="text" name="description"${addAttribute(editException?.description || "", "value")} placeholder="Optional description"${addAttribute(inputClass, "class")}></div><div class="flex items-end"><label class="flex items-center gap-2 text-sm pb-2"><input type="hidden" name="is_recurring" value="0"><input type="checkbox" name="is_recurring" value="1"${addAttribute(editException?.is_recurring === 1, "checked")} class="w-4 h-4 rounded border-border text-primary focus:ring-primary"><span>Recurring annually</span></label></div></div><div class="flex gap-2"><button type="submit" class="px-4 py-2 bg-primary text-white text-sm rounded-lg hover:bg-primary/90 transition-colors">${editException ? "Update Exception" : "Add Exception"}</button>${editException && renderTemplate`<a${addAttribute(`/workspace/settings/calendars/${calendarId}/exceptions/`, "href")} class="px-4 py-2 border border-border text-sm rounded-lg hover:bg-surface-elevated transition-colors">Cancel</a>`}</div></form></details><!-- Bulk Import --><details class="bg-surface-card border border-border rounded-lg"><summary class="px-4 py-3 cursor-pointer text-sm font-medium text-text hover:bg-surface-elevated rounded-lg transition-colors">📥 Bulk Import Exceptions</summary><form method="POST" class="p-4 pt-0 space-y-3 border-t border-border"><input type="hidden" name="action" value="bulk_create"><p class="text-xs text-text-muted">Enter one exception per line in format: <code class="bg-surface-elevated px-1 py-0.5 rounded">YYYY-MM-DD|type|category|name|recurring</code></p><p class="text-xs text-text-muted">Types: holiday, working_day, half_day. Categories: national_holiday, company_holiday, plant_shutdown, etc. Last field optional: "recurring"</p><textarea name="bulk_data" rows="6"${addAttribute(inputClass, "class")} placeholder="2026-01-26|holiday|national_holiday|Republic Day|recurring
2026-08-15|holiday|national_holiday|Independence Day|recurring
2026-10-02|holiday|national_holiday|Gandhi Jayanti|recurring
2026-12-25|holiday|festival_holiday|Christmas|recurring"></textarea><button type="submit" class="px-4 py-2 bg-primary text-white text-sm rounded-lg hover:bg-primary/90 transition-colors">Import Exceptions</button></form></details><!-- Exception List -->${exceptions.length === 0 ? renderTemplate`<div class="text-center py-12 text-text-muted"><p class="text-lg">No exceptions found.</p><p class="text-sm mt-1">Add holidays and exceptions to override the weekly working pattern.</p></div>` : renderTemplate`<div class="bg-surface-card border border-border rounded-lg overflow-hidden"><div class="overflow-x-auto"><table class="w-full text-sm"><thead class="bg-surface-elevated border-b border-border"><tr><th class="text-left px-4 py-3 font-medium text-text-muted"><a${addAttribute(sortUrl("exception_date"), "href")} class="hover:text-text">Date${sortIndicator("exception_date")}</a></th><th class="text-left px-4 py-3 font-medium text-text-muted"><a${addAttribute(sortUrl("name"), "href")} class="hover:text-text">Name${sortIndicator("name")}</a></th><th class="text-left px-4 py-3 font-medium text-text-muted"><a${addAttribute(sortUrl("exception_type"), "href")} class="hover:text-text">Type${sortIndicator("exception_type")}</a></th><th class="text-left px-4 py-3 font-medium text-text-muted"><a${addAttribute(sortUrl("exception_category"), "href")} class="hover:text-text">Category${sortIndicator("exception_category")}</a></th><th class="text-left px-4 py-3 font-medium text-text-muted">Recurring</th><th class="text-right px-4 py-3 font-medium text-text-muted">Actions</th></tr></thead><tbody class="divide-y divide-border">${exceptions.map((exc) => renderTemplate`<tr class="hover:bg-surface-elevated/50 transition-colors"><td class="px-4 py-3 font-mono text-xs">${exc.exception_date}</td><td class="px-4 py-3"><span class="font-medium text-text">${exc.name}</span>${exc.description && renderTemplate`<p class="text-xs text-text-muted mt-0.5">${exc.description}</p>`}</td><td class="px-4 py-3"><span${addAttribute(["px-2 py-0.5 text-xs rounded-full", exc.exception_type === "holiday" ? "bg-danger/10 text-danger" : exc.exception_type === "working_day" ? "bg-success/10 text-success" : "bg-warning/10 text-warning"], "class:list")}>${EXCEPTION_TYPE_LABELS[exc.exception_type]}</span></td><td class="px-4 py-3 text-xs text-text-muted">${EXCEPTION_CATEGORY_LABELS[exc.exception_category]}</td><td class="px-4 py-3">${exc.is_recurring === 1 ? renderTemplate`<span class="px-2 py-0.5 bg-primary/10 text-primary text-xs rounded-full">Yearly</span>` : renderTemplate`<span class="text-xs text-text-muted">One-time</span>`}</td><td class="px-4 py-3"><div class="flex items-center justify-end gap-1"><a${addAttribute(`/workspace/settings/calendars/${calendarId}/exceptions/?edit=${exc.id}`, "href")} class="px-2 py-1 text-xs border border-border rounded hover:bg-surface-elevated transition-colors">Edit</a><form method="POST" class="inline"><input type="hidden" name="action" value="delete"><input type="hidden" name="exception_id"${addAttribute(exc.id, "value")}><button type="submit" class="px-2 py-1 text-xs border border-border rounded hover:bg-danger/10 hover:text-danger hover:border-danger/30 transition-colors" onclick="return confirm('Delete this exception?')">Delete</button></form></div></td></tr>`)}</tbody></table></div><!-- Pagination -->${totalPages > 1 && renderTemplate`<div class="px-4 py-3 border-t border-border flex items-center justify-between text-sm"><span class="text-text-muted">Showing ${(page - 1) * perPage + 1}–${Math.min(page * perPage, total)} of ${total}</span><div class="flex gap-1">${page > 1 && renderTemplate`<a${addAttribute(buildFilterUrl({ page: String(page - 1) }), "href")} class="px-3 py-1 border border-border rounded hover:bg-surface-elevated transition-colors">← Prev</a>`}${page < totalPages && renderTemplate`<a${addAttribute(buildFilterUrl({ page: String(page + 1) }), "href")} class="px-3 py-1 border border-border rounded hover:bg-surface-elevated transition-colors">Next →</a>`}</div></div>`}</div>`}<!-- Summary --><div class="bg-surface-card border border-border rounded-lg p-4"><h3 class="text-sm font-medium text-text mb-2">Exception Summary</h3><div class="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center"><div><div class="text-2xl font-bold text-text">${total}</div><div class="text-xs text-text-muted">Total Exceptions</div></div><div><div class="text-2xl font-bold text-danger">${exceptions.filter((e) => e.exception_type === "holiday").length}</div><div class="text-xs text-text-muted">Holidays (this page)</div></div><div><div class="text-2xl font-bold text-success">${exceptions.filter((e) => e.exception_type === "working_day").length}</div><div class="text-xs text-text-muted">Working Days (this page)</div></div><div><div class="text-2xl font-bold text-primary">${exceptions.filter((e) => e.is_recurring === 1).length}</div><div class="text-xs text-text-muted">Recurring (this page)</div></div></div></div><!-- Back link --><div class="pt-2"><a href="/workspace/settings/calendars/" class="text-sm text-text-muted hover:text-primary transition-colors">← Back to Calendars</a></div></div>` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/settings/calendars/[id]/exceptions/index.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/settings/calendars/[id]/exceptions/index.astro";
var $$url = "/workspace/settings/calendars/[id]/exceptions/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/settings/calendars/[id]/exceptions/index@_@astro
var page = () => exceptions_exports;
//#endregion
export { page };
