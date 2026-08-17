globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, d as renderTemplate, h as maybeRenderHead, i as renderComponent, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { c as isOwnerOrAdmin } from "./rbac_DWywGumT.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_0OIamtv0.mjs";
import { n as getClientIp } from "./audit_BpYC0cKo.mjs";
import { n as PAGINATION_DEFAULTS } from "./types_CdmKnifx.mjs";
import { i as getMapping, l as updateMapping, n as deleteMapping, o as listMappings, s as setDefaultMapping, t as createMapping } from "./mapping-engine_DJcMn4gx.mjs";
import { c as listProjectTemplates } from "./template-engine_BqdSoELS.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/settings/rfq-project-mapping.astro
var rfq_project_mapping_exports = /* @__PURE__ */ __exportAll({
	default: () => $$RfqProjectMapping,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
createAstro("https://mfgcal.com");
var $$RfqProjectMapping = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$RfqProjectMapping;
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
			const result = await createMapping(db, companyId, {
				workflow_template_id: form.get("workflow_template_id")?.toString() || "",
				project_template_id: form.get("project_template_id")?.toString() || "",
				is_default: form.get("is_default") === "1"
			}, user.id, user.email, ip);
			if (result.success) success = "Mapping created successfully.";
			else error = result.errors?.map((e) => e.message).join(" ") || result.error || "Failed to create mapping.";
		}
		if (action === "update") {
			const mappingId = form.get("mapping_id")?.toString();
			if (mappingId) {
				const input = {};
				const wfId = form.get("workflow_template_id")?.toString();
				const ptId = form.get("project_template_id")?.toString();
				const isDefault = form.get("is_default");
				if (wfId) input.workflow_template_id = wfId;
				if (ptId) input.project_template_id = ptId;
				if (isDefault !== void 0 && isDefault !== null) input.is_default = isDefault === "1";
				const result = await updateMapping(db, companyId, mappingId, input, user.id, user.email, ip);
				if (result.success) success = "Mapping updated successfully.";
				else error = result.errors?.map((e) => e.message).join(" ") || result.error || "Failed to update mapping.";
			}
		}
		if (action === "delete") {
			const mappingId = form.get("mapping_id")?.toString();
			if (mappingId) {
				const result = await deleteMapping(db, companyId, mappingId, user.id, user.email, ip);
				if (result.success) success = "Mapping deleted.";
				else error = result.error || "Failed to delete mapping.";
			}
		}
		if (action === "set_default") {
			const mappingId = form.get("mapping_id")?.toString();
			if (mappingId) {
				const result = await setDefaultMapping(db, companyId, mappingId, user.id, user.email, ip);
				if (result.success) success = "Default mapping updated.";
				else error = result.error || "Failed to set default mapping.";
			}
		}
		if (success || error) {
			const params = new URLSearchParams(Astro.url.searchParams);
			if (success) params.set("msg", success);
			if (error) params.set("err", error);
			return Astro.redirect(`/workspace/settings/rfq-project-mapping/?${params.toString()}`);
		}
	}
	const url = Astro.url;
	success = url.searchParams.get("msg") || "";
	error = url.searchParams.get("err") || "";
	const search = url.searchParams.get("q") || "";
	const filterWorkflow = url.searchParams.get("workflow") || "";
	const sortBy = url.searchParams.get("sort") || "created_at";
	const sortDir = url.searchParams.get("dir") || "desc";
	const page = Math.max(1, parseInt(url.searchParams.get("page") || "1"));
	const perPage = PAGINATION_DEFAULTS.PER_PAGE;
	const listResult = await listMappings(db, companyId, {
		search: search || void 0,
		workflow_template_id: filterWorkflow || void 0,
		sort_by: sortBy,
		sort_dir: sortDir,
		page,
		per_page: perPage
	});
	const mappings = listResult.items;
	const total = listResult.total;
	const totalPages = listResult.total_pages;
	const workflowTemplates = (await db.prepare(`SELECT id, name, manufacturing_process FROM workflow_templates WHERE company_id = ? AND is_active = 1 ORDER BY name ASC`).bind(companyId).all()).results || [];
	const projectTemplates = (await listProjectTemplates(db, companyId, {
		is_active: true,
		sort_by: "template_name",
		sort_dir: "asc",
		per_page: 100
	})).items;
	const editId = url.searchParams.get("edit") || "";
	let editMapping = null;
	if (editId) editMapping = await getMapping(db, companyId, editId);
	function sortUrl(field) {
		const params = new URLSearchParams();
		if (search) params.set("q", search);
		if (filterWorkflow) params.set("workflow", filterWorkflow);
		params.set("sort", field);
		params.set("dir", sortBy === field && sortDir === "asc" ? "desc" : "asc");
		return `/workspace/settings/rfq-project-mapping/?${params.toString()}`;
	}
	function sortIndicator(field) {
		if (sortBy !== field) return "";
		return sortDir === "asc" ? " ↑" : " ↓";
	}
	const selectClass = "w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary";
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": "RFQ → Project Template Mapping",
		"user": user
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="max-w-5xl space-y-6"><!-- Header --><div><a href="/workspace/settings/" class="text-sm text-text-muted hover:text-primary transition-colors">← Back to Settings</a><h1 class="heading-1-workspace mt-2">RFQ → Project Template Mapping</h1><p class="text-text-muted text-sm mt-1">Map RFQ Workflow Templates to Project Templates. When a project transitions to execution, the workflow template determines the execution structure.</p></div><!-- Flash Messages -->${success && renderTemplate`<div class="p-3 bg-success/10 border border-success/30 rounded-lg text-sm text-success">${success}</div>`}${error && renderTemplate`<div class="p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger">${error}</div>`}<!-- Create / Edit Form --><div class="bg-surface-card border border-border rounded-xl p-5"><h2 class="text-base font-semibold mb-4">${editMapping ? "Edit Mapping" : "Create New Mapping"}</h2><form method="POST" class="space-y-4"><input type="hidden" name="action"${addAttribute(editMapping ? "update" : "create", "value")}>${editMapping && renderTemplate`<input type="hidden" name="mapping_id"${addAttribute(editMapping.id, "value")}>`}<div class="grid grid-cols-1 sm:grid-cols-2 gap-4"><!-- Workflow Template Selector --><div><label class="block text-xs font-medium text-text-muted mb-1.5">RFQ Workflow Template <span class="text-danger">*</span></label><select name="workflow_template_id" required${addAttribute(selectClass, "class")}><option value="">— Select Workflow Template —</option>${workflowTemplates.map((wt) => renderTemplate`<option${addAttribute(wt.id, "value")}${addAttribute(editMapping?.workflow_template_id === wt.id, "selected")}>${wt.name}${wt.manufacturing_process ? ` (${wt.manufacturing_process})` : ""}</option>`)}</select><p class="text-xs text-text-muted mt-1">The RFQ workflow template used during quoting</p></div><!-- Project Template Selector --><div><label class="block text-xs font-medium text-text-muted mb-1.5">Project Template <span class="text-danger">*</span></label><select name="project_template_id" required${addAttribute(selectClass, "class")}><option value="">— Select Project Template —</option>${projectTemplates.map((pt) => renderTemplate`<option${addAttribute(pt.id, "value")}${addAttribute(editMapping?.project_template_id === pt.id, "selected")}>${pt.template_name} (${pt.template_code})</option>`)}</select><p class="text-xs text-text-muted mt-1">The project template to suggest when the RFQ is won</p></div></div><!-- Default checkbox --><div class="flex items-center gap-2"><input type="checkbox" name="is_default" value="1" id="is_default_check"${addAttribute(editMapping ? editMapping.is_default === 1 : true, "checked")} class="w-4 h-4 rounded border-border text-primary focus:ring-primary"><label for="is_default_check" class="text-sm text-text">Set as default mapping for this workflow template</label></div><!-- Actions --><div class="flex gap-3"><button type="submit" class="px-4 py-2 bg-primary text-white rounded-lg text-sm hover:bg-primary/90 transition-colors">${editMapping ? "Update Mapping" : "Create Mapping"}</button>${editMapping && renderTemplate`<a href="/workspace/settings/rfq-project-mapping/" class="px-4 py-2 border border-border rounded-lg text-sm hover:bg-surface-elevated transition-colors">Cancel</a>`}</div></form></div><!-- Search & Filter --><div class="flex flex-col sm:flex-row gap-3"><form method="GET" class="flex-1 relative"><svg class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"></circle><path d="M21 21l-4.35-4.35"></path></svg><input type="text" name="q"${addAttribute(search, "value")} placeholder="Search by template name..." class="w-full pl-10 pr-4 py-2.5 bg-surface-card border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors">${filterWorkflow && renderTemplate`<input type="hidden" name="workflow"${addAttribute(filterWorkflow, "value")}>`}</form><!-- Workflow filter dropdown --><form method="GET" class="flex gap-2">${search && renderTemplate`<input type="hidden" name="q"${addAttribute(search, "value")}>`}<select name="workflow" onchange="this.form.submit()" class="px-3 py-2 bg-surface-card border border-border rounded-lg text-sm focus:outline-none focus:border-primary"><option value="">All Workflows</option>${workflowTemplates.map((wt) => renderTemplate`<option${addAttribute(wt.id, "value")}${addAttribute(filterWorkflow === wt.id, "selected")}>${wt.name}</option>`)}</select><noscript><button type="submit" class="px-3 py-2 border border-border rounded-lg text-sm">Filter</button></noscript></form></div><!-- Mapping List -->${mappings.length > 0 ? renderTemplate`<div class="bg-surface-card border border-border rounded-xl overflow-hidden"><div class="overflow-x-auto"><table class="w-full text-sm"><thead class="bg-surface text-text-muted text-xs uppercase"><tr><th class="px-4 py-3 text-left"><a${addAttribute(sortUrl("workflow_template_name"), "href")} class="hover:text-text">Workflow Template${sortIndicator("workflow_template_name")}</a></th><th class="px-4 py-3 text-left"><a${addAttribute(sortUrl("project_template_name"), "href")} class="hover:text-text">Project Template${sortIndicator("project_template_name")}</a></th><th class="px-4 py-3 text-center">Default</th><th class="px-4 py-3 text-left"><a${addAttribute(sortUrl("updated_at"), "href")} class="hover:text-text">Updated${sortIndicator("updated_at")}</a></th><th class="px-4 py-3 text-right">Actions</th></tr></thead><tbody class="divide-y divide-border">${mappings.map((m) => renderTemplate`<tr class="hover:bg-surface group"><td class="px-4 py-3"><div class="font-medium">${m.workflow_template_name || renderTemplate`<span class="text-text-muted italic">Unknown</span>`}</div></td><td class="px-4 py-3"><div class="font-medium">${m.project_template_name || renderTemplate`<span class="text-text-muted italic">Unknown</span>`}</div>${m.project_template_code && renderTemplate`<div class="text-xs text-text-muted font-mono">${m.project_template_code}</div>`}</td><td class="px-4 py-3 text-center">${m.is_default === 1 ? renderTemplate`<span class="text-xs px-2 py-0.5 bg-primary/10 text-primary rounded-full">Default</span>` : renderTemplate`<span class="text-xs text-text-muted">—</span>`}</td><td class="px-4 py-3 text-text-muted text-xs whitespace-nowrap">${(/* @__PURE__ */ new Date(m.updated_at + "Z")).toLocaleDateString("en-IN", {
		day: "2-digit",
		month: "short",
		year: "numeric"
	})}</td><td class="px-4 py-3"><div class="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity"><a${addAttribute(`/workspace/settings/rfq-project-mapping/?edit=${m.id}${search ? "&q=" + encodeURIComponent(search) : ""}${filterWorkflow ? "&workflow=" + filterWorkflow : ""}`, "href")} class="px-2 py-1 text-xs border border-border rounded hover:bg-surface-elevated" title="Edit">Edit</a>${m.is_default !== 1 && renderTemplate`<form method="POST" class="inline"><input type="hidden" name="action" value="set_default"><input type="hidden" name="mapping_id"${addAttribute(m.id, "value")}><button type="submit" class="px-2 py-1 text-xs border border-border rounded hover:bg-primary/10 hover:border-primary/30 hover:text-primary" title="Set as Default">★</button></form>`}<form method="POST" class="inline" onsubmit="return confirm('Delete this mapping? This cannot be undone.')"><input type="hidden" name="action" value="delete"><input type="hidden" name="mapping_id"${addAttribute(m.id, "value")}><button type="submit" class="px-2 py-1 text-xs border border-border rounded hover:bg-danger/10 hover:border-danger/30 hover:text-danger" title="Delete">Delete</button></form></div></td></tr>`)}</tbody></table></div><!-- Pagination -->${totalPages > 1 && renderTemplate`<div class="px-4 py-3 border-t border-border flex items-center justify-between text-xs text-text-muted"><span>Showing ${(page - 1) * perPage + 1}–${Math.min(page * perPage, total)} of ${total}</span><div class="flex gap-1">${page > 1 && renderTemplate`<a${addAttribute(`/workspace/settings/rfq-project-mapping/?page=${page - 1}${search ? "&q=" + encodeURIComponent(search) : ""}${filterWorkflow ? "&workflow=" + filterWorkflow : ""}&sort=${sortBy}&dir=${sortDir}`, "href")} class="px-2 py-1 border border-border rounded hover:bg-surface-elevated">← Prev</a>`}${page < totalPages && renderTemplate`<a${addAttribute(`/workspace/settings/rfq-project-mapping/?page=${page + 1}${search ? "&q=" + encodeURIComponent(search) : ""}${filterWorkflow ? "&workflow=" + filterWorkflow : ""}&sort=${sortBy}&dir=${sortDir}`, "href")} class="px-2 py-1 border border-border rounded hover:bg-surface-elevated">Next →</a>`}</div></div>`}</div>` : renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-8 text-center"><div class="text-4xl mb-3">🔗</div><h3 class="text-base font-medium mb-1">No mappings found</h3><p class="text-sm text-text-muted">${search || filterWorkflow ? "No mappings match your search criteria. Try adjusting your filters." : "Create a mapping above to link an RFQ Workflow Template to a Project Template. This allows the system to suggest the right project structure when an RFQ is won."}</p></div>`}<!-- Info Panel --><div class="bg-surface border border-border rounded-xl p-5 text-sm text-text-muted space-y-2"><h3 class="font-medium text-text">How Mapping Works</h3><ul class="list-disc list-inside space-y-1"><li><strong>Auto-Suggestion:</strong> When starting project execution, the system suggests the default Project Template mapped to the RFQ's Workflow Template.</li><li><strong>Override:</strong> Users can always choose a different Project Template before creating the project.</li><li><strong>Default:</strong> Only one default mapping per Workflow Template. The ★ icon indicates the default suggestion.</li><li><strong>Multiple Mappings:</strong> You can map multiple Project Templates to one Workflow Template. Only the default is auto-suggested.</li><li><strong>No Retroactive Effect:</strong> Changing mappings does not affect existing projects — only future project executions.</li></ul></div></div>` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/settings/rfq-project-mapping.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/settings/rfq-project-mapping.astro";
var $$url = "/workspace/settings/rfq-project-mapping/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/settings/rfq-project-mapping@_@astro
var page = () => rfq_project_mapping_exports;
//#endregion
export { page };
