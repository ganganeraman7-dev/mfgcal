globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, d as renderTemplate, h as maybeRenderHead, i as renderComponent, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { t as renderScript } from "./script_DzCPLj4K.mjs";
import { d as isOwnerOrAdmin } from "./rbac_CovylN5n.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_vltqn-pJ.mjs";
import { n as getClientIp } from "./audit_BpYC0cKo.mjs";
import { n as PAGINATION_DEFAULTS } from "./types_CdmKnifx.mjs";
import { a as deleteProjectTemplate, c as listProjectTemplates, d as updateProjectTemplate, i as deactivateProjectTemplate, l as restoreProjectTemplate, n as archiveProjectTemplate, r as createProjectTemplate, s as getProjectTemplate, t as activateProjectTemplate, u as setDefaultProjectTemplate } from "./template-engine_BqdSoELS.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/settings/project-templates.astro
var project_templates_exports = /* @__PURE__ */ __exportAll({
	default: () => $$ProjectTemplates,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
createAstro("https://mfgcal.com");
var $$ProjectTemplates = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$ProjectTemplates;
	const user = Astro.locals.user;
	if (!isOwnerOrAdmin(user.access_type || user.role)) return Astro.redirect("/workspace/403/");
	const db = env.DB;
	const companyId = user.company_id;
	let success = "";
	let error = "";
	if (Astro.request.method === "POST") {
		const form = await Astro.request.formData();
		const action = form.get("action")?.toString();
		const ip = getClientIp(Astro.request);
		if (action === "create") {
			const result = await createProjectTemplate(db, companyId, {
				template_code: form.get("template_code")?.toString().trim() || "",
				template_name: form.get("template_name")?.toString().trim() || "",
				description: form.get("description")?.toString().trim() || null,
				industry_id: form.get("industry_id")?.toString() || null,
				product_type_id: form.get("product_type_id")?.toString() || null,
				default_project_duration_days: form.get("default_project_duration_days")?.toString() ? parseInt(form.get("default_project_duration_days").toString()) : null,
				is_default: form.get("is_default") === "1"
			}, user.id, user.email, ip);
			if (result.success) success = `Template "${result.data.template_name}" created successfully.`;
			else error = result.errors?.map((e) => e.message).join(" ") || result.error || "Failed to create template.";
		}
		if (action === "update") {
			const templateId = form.get("template_id")?.toString();
			if (templateId) {
				const input = {};
				const code = form.get("template_code")?.toString().trim();
				const name = form.get("template_name")?.toString().trim();
				const desc = form.get("description")?.toString().trim();
				const industryId = form.get("industry_id")?.toString();
				const productTypeId = form.get("product_type_id")?.toString();
				const duration = form.get("default_project_duration_days")?.toString();
				const isDefault = form.get("is_default");
				if (code !== void 0 && code !== "") input.template_code = code;
				if (name !== void 0 && name !== "") input.template_name = name;
				if (desc !== void 0) input.description = desc || null;
				if (industryId !== void 0) input.industry_id = industryId || null;
				if (productTypeId !== void 0) input.product_type_id = productTypeId || null;
				if (duration !== void 0 && duration !== "") input.default_project_duration_days = parseInt(duration);
				else if (duration === "") input.default_project_duration_days = null;
				if (isDefault !== void 0) input.is_default = isDefault === "1";
				const result = await updateProjectTemplate(db, companyId, templateId, input, user.id, user.email, ip);
				if (result.success) success = "Template updated successfully.";
				else error = result.errors?.map((e) => e.message).join(" ") || result.error || "Failed to update template.";
			}
		}
		if (action === "archive") {
			const templateId = form.get("template_id")?.toString();
			if (templateId) {
				const result = await archiveProjectTemplate(db, companyId, templateId, user.id, user.email, ip);
				if (result.success) success = "Template archived.";
				else error = result.error || "Failed to archive template.";
			}
		}
		if (action === "activate") {
			const templateId = form.get("template_id")?.toString();
			if (templateId) {
				const result = await activateProjectTemplate(db, companyId, templateId, user.id, user.email, ip);
				if (result.success) success = "Template activated.";
				else error = result.error || "Failed to activate template.";
			}
		}
		if (action === "deactivate") {
			const templateId = form.get("template_id")?.toString();
			if (templateId) {
				const result = await deactivateProjectTemplate(db, companyId, templateId, user.id, user.email, ip);
				if (result.success) success = "Template deactivated.";
				else error = result.error || "Failed to deactivate template.";
			}
		}
		if (action === "restore") {
			const templateId = form.get("template_id")?.toString();
			if (templateId) {
				const result = await restoreProjectTemplate(db, companyId, templateId, user.id, user.email, ip);
				if (result.success) success = "Template restored.";
				else error = result.error || "Failed to restore template.";
			}
		}
		if (action === "delete") {
			const templateId = form.get("template_id")?.toString();
			if (templateId) {
				const result = await deleteProjectTemplate(db, companyId, templateId, user.id, user.email, ip);
				if (result.success) success = "Template permanently deleted.";
				else error = result.error || "Failed to delete template.";
			}
		}
		if (action === "set_default") {
			const templateId = form.get("template_id")?.toString();
			if (templateId) {
				const result = await setDefaultProjectTemplate(db, companyId, templateId, user.id, user.email, ip);
				if (result.success) success = "Default template updated.";
				else error = result.error || "Failed to set default template.";
			}
		}
		if (success || error) {
			const params = new URLSearchParams(Astro.url.searchParams);
			if (success) params.set("msg", success);
			if (error) params.set("err", error);
			return Astro.redirect(`/workspace/settings/project-templates/?${params.toString()}`);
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
	const listResult = await listProjectTemplates(db, companyId, {
		search: search || void 0,
		is_active: filterActive === "active" ? true : filterActive === "archived" ? false : void 0,
		sort_by: sortBy,
		sort_dir: sortDir,
		page,
		per_page: perPage
	});
	const templates = listResult.items;
	const total = listResult.total;
	const totalPages = listResult.total_pages;
	const editId = url.searchParams.get("edit") || "";
	let editTemplate = null;
	if (editId) editTemplate = await getProjectTemplate(db, companyId, editId);
	function sortUrl(field) {
		const params = new URLSearchParams();
		if (search) params.set("q", search);
		if (filterActive !== "active") params.set("status", filterActive);
		params.set("sort", field);
		params.set("dir", sortBy === field && sortDir === "asc" ? "desc" : "asc");
		return `/workspace/settings/project-templates/?${params.toString()}`;
	}
	function sortIndicator(field) {
		if (sortBy !== field) return "";
		return sortDir === "asc" ? " ↑" : " ↓";
	}
	const inputClass = "w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary";
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": "Project Templates",
		"user": user
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="max-w-5xl space-y-6"><!-- Header --><div><a href="/workspace/settings/" class="text-sm text-text-muted hover:text-primary transition-colors">← Back to Settings</a><h1 class="heading-1-workspace mt-2">Project Templates</h1><p class="text-text-muted text-sm mt-1">Define reusable project structures. Templates define the execution structure when a project transitions to active.</p></div><!-- Flash Messages -->${success && renderTemplate`<div class="p-3 bg-success/10 border border-success/30 rounded-lg text-sm text-success">${success}</div>`}${error && renderTemplate`<div class="p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger">${error}</div>`}<!-- Search & Filters --><div class="flex flex-col sm:flex-row gap-3"><form method="GET" class="flex-1 relative"><svg class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"></circle><path d="M21 21l-4.35-4.35"></path></svg><input type="text" name="q"${addAttribute(search, "value")} placeholder="Search templates..." class="w-full pl-10 pr-4 py-2.5 bg-surface-card border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors">${filterActive !== "active" && renderTemplate`<input type="hidden" name="status"${addAttribute(filterActive, "value")}>`}</form><div class="flex gap-2"><a${addAttribute(`/workspace/settings/project-templates/?status=active${search ? "&q=" + encodeURIComponent(search) : ""}`, "href")}${addAttribute(["px-3 py-2 rounded-lg text-sm border transition-colors", filterActive === "active" ? "bg-primary/10 border-primary/30 text-primary" : "border-border text-text-muted hover:text-text hover:bg-surface-elevated"], "class:list")}>Active</a><a${addAttribute(`/workspace/settings/project-templates/?status=archived${search ? "&q=" + encodeURIComponent(search) : ""}`, "href")}${addAttribute(["px-3 py-2 rounded-lg text-sm border transition-colors", filterActive === "archived" ? "bg-warning/10 border-warning/30 text-warning" : "border-border text-text-muted hover:text-text hover:bg-surface-elevated"], "class:list")}>Archived</a><a${addAttribute(`/workspace/settings/project-templates/?status=all${search ? "&q=" + encodeURIComponent(search) : ""}`, "href")}${addAttribute(["px-3 py-2 rounded-lg text-sm border transition-colors", filterActive === "all" ? "bg-surface-elevated border-border text-text" : "border-border text-text-muted hover:text-text hover:bg-surface-elevated"], "class:list")}>All</a></div></div><!-- Template List -->${templates.length > 0 ? renderTemplate`<div class="bg-surface-card border border-border rounded-xl overflow-hidden"><div class="overflow-x-auto"><table class="w-full text-sm"><thead class="bg-surface text-text-muted text-xs uppercase"><tr><th class="px-4 py-3 text-left"><a${addAttribute(sortUrl("template_code"), "href")} class="hover:text-text">Code${sortIndicator("template_code")}</a></th><th class="px-4 py-3 text-left"><a${addAttribute(sortUrl("template_name"), "href")} class="hover:text-text">Name${sortIndicator("template_name")}</a></th><th class="px-4 py-3 text-left">Duration</th><th class="px-4 py-3 text-left"><a${addAttribute(sortUrl("is_default"), "href")} class="hover:text-text">Default${sortIndicator("is_default")}</a></th><th class="px-4 py-3 text-left">Status</th><th class="px-4 py-3 text-left"><a${addAttribute(sortUrl("updated_at"), "href")} class="hover:text-text">Updated${sortIndicator("updated_at")}</a></th><th class="px-4 py-3 text-right">Actions</th></tr></thead><tbody class="divide-y divide-border">${templates.map((t) => renderTemplate`<tr class="hover:bg-surface group"><td class="px-4 py-3 font-mono text-xs text-text-muted">${t.template_code}</td><td class="px-4 py-3"><div class="font-medium">${t.template_name}</div>${t.description && renderTemplate`<div class="text-xs text-text-muted mt-0.5 line-clamp-1">${t.description}</div>`}</td><td class="px-4 py-3 text-text-muted text-xs">${t.default_project_duration_days ? `${t.default_project_duration_days} days` : "—"}</td><td class="px-4 py-3">${t.is_default === 1 ? renderTemplate`<span class="text-xs px-2 py-0.5 bg-primary/10 text-primary rounded-full">Default</span>` : renderTemplate`<span class="text-xs text-text-muted">—</span>`}</td><td class="px-4 py-3">${t.is_active === 1 ? renderTemplate`<span class="text-xs px-2 py-0.5 bg-success/10 text-success rounded-full">Active</span>` : renderTemplate`<span class="text-xs px-2 py-0.5 bg-warning/10 text-warning rounded-full">Archived</span>`}</td><td class="px-4 py-3 text-text-muted text-xs whitespace-nowrap">${(/* @__PURE__ */ new Date(t.updated_at + "Z")).toLocaleDateString("en-IN", {
		day: "2-digit",
		month: "short",
		year: "numeric"
	})}</td><td class="px-4 py-3"><div class="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity"><a${addAttribute(`/workspace/settings/project-template-validation/?template_id=${t.id}`, "href")} class="px-2 py-1 text-xs border border-border rounded hover:bg-success/10 hover:border-success/30 hover:text-success" title="Validate &amp; Preview">Validate</a><a${addAttribute(`/workspace/settings/project-template-milestones/?template_id=${t.id}`, "href")} class="px-2 py-1 text-xs border border-border rounded hover:bg-primary/10 hover:border-primary/30 hover:text-primary" title="Manage Milestones">Milestones</a><a${addAttribute(`/workspace/settings/project-templates/?edit=${t.id}${search ? "&q=" + encodeURIComponent(search) : ""}&status=${filterActive}`, "href")} class="px-2 py-1 text-xs border border-border rounded hover:bg-surface-elevated" title="Edit">Edit</a>${t.is_active === 1 && t.is_default !== 1 && renderTemplate`<form method="POST" class="inline"><input type="hidden" name="action" value="set_default"><input type="hidden" name="template_id"${addAttribute(t.id, "value")}><button type="submit" class="px-2 py-1 text-xs border border-border rounded hover:bg-primary/10 hover:border-primary/30 hover:text-primary" title="Set as Default">★</button></form>`}${t.is_active === 1 ? renderTemplate`<form method="POST" class="inline"><input type="hidden" name="action" value="archive"><input type="hidden" name="template_id"${addAttribute(t.id, "value")}><button type="submit" class="px-2 py-1 text-xs border border-border rounded hover:bg-warning/10 hover:border-warning/30 hover:text-warning" title="Archive">Archive</button></form>` : renderTemplate`<form method="POST" class="inline"><input type="hidden" name="action" value="restore"><input type="hidden" name="template_id"${addAttribute(t.id, "value")}><button type="submit" class="px-2 py-1 text-xs border border-border rounded hover:bg-success/10 hover:border-success/30 hover:text-success" title="Restore">Restore</button></form>`}${t.is_active === 0 && renderTemplate`<form method="POST" onsubmit="return confirm('Permanently delete this template? This cannot be undone.')"><input type="hidden" name="action" value="delete"><input type="hidden" name="template_id"${addAttribute(t.id, "value")}><button type="submit" class="px-2 py-1 text-xs border border-danger/30 text-danger rounded hover:bg-danger/10" title="Delete Permanently">Delete</button></form>`}</div></td></tr>`)}</tbody></table></div></div>` : renderTemplate`<div class="text-center py-12 bg-surface-card border border-border rounded-xl"><div class="w-14 h-14 bg-surface-elevated rounded-full flex items-center justify-center mx-auto mb-3"><svg class="w-7 h-7 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg></div><p class="text-text-muted text-sm">${search ? "No templates match your search." : filterActive === "archived" ? "No archived templates." : "No project templates yet."}</p>${!search && filterActive !== "archived" && renderTemplate`<p class="text-xs text-text-muted mt-1">Create your first template below.</p>`}</div>`}<!-- Pagination -->${totalPages > 1 && renderTemplate`<div class="flex items-center justify-between"><p class="text-sm text-text-muted">Page ${page} of ${totalPages} (${total} template${total !== 1 ? "s" : ""})</p><div class="flex gap-2">${page > 1 && renderTemplate`<a${addAttribute(`/workspace/settings/project-templates/?${new URLSearchParams({
		...search ? { q: search } : {},
		status: filterActive,
		sort: sortBy,
		dir: sortDir,
		page: String(page - 1)
	}).toString()}`, "href")} class="px-3 py-1.5 border border-border rounded-lg text-sm hover:bg-surface-card transition-colors">← Prev</a>`}${page < totalPages && renderTemplate`<a${addAttribute(`/workspace/settings/project-templates/?${new URLSearchParams({
		...search ? { q: search } : {},
		status: filterActive,
		sort: sortBy,
		dir: sortDir,
		page: String(page + 1)
	}).toString()}`, "href")} class="px-3 py-1.5 border border-border rounded-lg text-sm hover:bg-surface-card transition-colors">Next →</a>`}</div></div>`}<!-- Edit Template Form -->${editTemplate && renderTemplate`<div class="bg-surface-card border border-primary/30 rounded-xl p-6" id="edit-form"><h2 class="text-lg font-semibold mb-4">Edit Template: ${editTemplate.template_name}</h2><form method="POST" class="space-y-4"><input type="hidden" name="action" value="update"><input type="hidden" name="template_id"${addAttribute(editTemplate.id, "value")}><div class="grid sm:grid-cols-2 gap-4"><div><label class="block text-sm font-medium mb-1">Template Code *</label><input type="text" name="template_code"${addAttribute(editTemplate.template_code, "value")} required maxlength="50"${addAttribute(inputClass, "class")}><p class="text-xs text-text-muted mt-1">Alphanumeric, hyphens, underscores. Start with a letter.</p></div><div><label class="block text-sm font-medium mb-1">Template Name *</label><input type="text" name="template_name"${addAttribute(editTemplate.template_name, "value")} required maxlength="200"${addAttribute(inputClass, "class")}></div></div><div><label class="block text-sm font-medium mb-1">Description</label><textarea name="description" rows="2" maxlength="1000"${addAttribute(inputClass, "class")}>${editTemplate.description || ""}</textarea></div><div class="grid sm:grid-cols-3 gap-4"><div><label class="block text-sm font-medium mb-1">Industry</label><input type="text" name="industry_id"${addAttribute(editTemplate.industry_id || "", "value")} placeholder="Optional"${addAttribute(inputClass, "class")}></div><div><label class="block text-sm font-medium mb-1">Product Type</label><input type="text" name="product_type_id"${addAttribute(editTemplate.product_type_id || "", "value")} placeholder="Optional"${addAttribute(inputClass, "class")}></div><div><label class="block text-sm font-medium mb-1">Default Duration (days)</label><input type="number" name="default_project_duration_days"${addAttribute(editTemplate.default_project_duration_days || "", "value")} min="1" max="3650" placeholder="Optional"${addAttribute(inputClass, "class")}></div></div><label class="flex items-center gap-2 cursor-pointer"><input type="checkbox" name="is_default" value="1"${addAttribute(editTemplate.is_default === 1, "checked")} class="rounded border-border text-primary focus:ring-primary"><span class="text-sm">Set as default template</span></label><div class="flex gap-3"><button type="submit" class="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Save Changes</button><a${addAttribute(`/workspace/settings/project-templates/?status=${filterActive}${search ? "&q=" + encodeURIComponent(search) : ""}`, "href")} class="px-5 py-2.5 border border-border rounded-lg text-sm text-text-muted hover:text-text hover:bg-surface-elevated transition-colors">Cancel</a></div></form></div>`}<!-- Create New Template -->${!editTemplate && renderTemplate`<details class="bg-surface-card border border-border rounded-xl"${addAttribute(templates.length === 0, "open")}><summary class="px-6 py-4 cursor-pointer select-none font-semibold hover:text-primary transition-colors">+ Create New Project Template</summary><div class="px-6 pb-6 border-t border-border pt-4"><form method="POST" class="space-y-4"><input type="hidden" name="action" value="create"><div class="grid sm:grid-cols-2 gap-4"><div><label class="block text-sm font-medium mb-1">Template Code *</label><input type="text" name="template_code" id="create-template-code" required maxlength="50" placeholder="Auto-generated from name" readonly${addAttribute("w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary bg-surface-alt cursor-not-allowed", "class")}><p class="text-xs text-text-muted mt-1">Unique identifier. Alphanumeric, hyphens, underscores.</p></div><div><label class="block text-sm font-medium mb-1">Template Name *</label><input type="text" name="template_name" id="create-template-name" required maxlength="200" placeholder="e.g. Progressive Tool Development"${addAttribute(inputClass, "class")}></div></div><div><label class="block text-sm font-medium mb-1">Description</label><textarea name="description" rows="2" maxlength="1000" placeholder="Brief description of when to use this template..."${addAttribute(inputClass, "class")}></textarea></div><div class="grid sm:grid-cols-3 gap-4"><div><label class="block text-sm font-medium mb-1">Industry</label><input type="text" name="industry_id" placeholder="Optional"${addAttribute(inputClass, "class")}></div><div><label class="block text-sm font-medium mb-1">Product Type</label><input type="text" name="product_type_id" placeholder="Optional"${addAttribute(inputClass, "class")}></div><div><label class="block text-sm font-medium mb-1">Default Duration (days)</label><input type="number" name="default_project_duration_days" min="1" max="3650" placeholder="Optional"${addAttribute(inputClass, "class")}></div></div><label class="flex items-center gap-2 cursor-pointer"><input type="checkbox" name="is_default" value="1" class="rounded border-border text-primary focus:ring-primary"><span class="text-sm">Set as default template</span></label><button type="submit" class="px-6 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Create Template</button></form></div></details>`}<!-- Info Card --><div class="bg-surface-card border border-border rounded-xl p-5 text-xs text-text-muted space-y-2"><p class="font-medium text-text text-sm">About Project Templates</p><p>Project Templates define the blueprint for how projects are structured. When a project transitions to execution, the assigned template determines the activities, schedule, and milestones.</p><p>Templates store project-level metadata only. Milestones, dependencies, and scheduling will be added in future phases.</p><ul class="list-disc list-inside space-y-1 mt-2"><li><strong>Template Code</strong> — Unique short identifier (e.g., PROG-TOOL-DEV)</li><li><strong>Template Name</strong> — Descriptive name (e.g., Progressive Tool Development)</li><li><strong>Default</strong> — One template can be marked as the company default</li><li><strong>Archive</strong> — Soft-deletes a template (can be restored later)</li></ul></div></div>` })}${renderScript($$result, "C:/Sheet Metal Calculator/src/pages/workspace/settings/project-templates.astro?astro&type=script&index=0&lang.ts")}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/settings/project-templates.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/settings/project-templates.astro";
var $$url = "/workspace/settings/project-templates/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/settings/project-templates@_@astro
var page = () => project_templates_exports;
//#endregion
export { page };
