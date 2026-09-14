globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { S as unescapeHTML, _ as addAttribute, d as renderTemplate, h as maybeRenderHead, i as renderComponent, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { t as renderScript } from "./script_DzCPLj4K.mjs";
import { d as isOwnerOrAdmin } from "./rbac_CovylN5n.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_vltqn-pJ.mjs";
import { n as getClientIp } from "./audit_BpYC0cKo.mjs";
import { n as PAGINATION_DEFAULTS } from "./types_CdmKnifx.mjs";
import { a as bulkDeleteMilestones, c as deleteMilestone, d as listMilestones, i as bulkArchiveMilestones, l as duplicateMilestone, m as updateMilestone, n as archiveMilestone, p as restoreMilestone, r as bulkActivateMilestones, s as createMilestone, t as activateMilestone, u as getMilestone } from "./milestone-engine_DsxaR03p.mjs";
import { s as getProjectTemplate } from "./template-engine_BqdSoELS.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/settings/project-template-milestones.astro
var project_template_milestones_exports = /* @__PURE__ */ __exportAll({
	default: () => $$ProjectTemplateMilestones,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
createAstro("https://mfgcal.com");
var $$ProjectTemplateMilestones = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$ProjectTemplateMilestones;
	const user = Astro.locals.user;
	if (!isOwnerOrAdmin(user.access_type || user.role)) return Astro.redirect("/workspace/403/");
	const db = env.DB;
	const companyId = user.company_id;
	let success = "";
	let error = "";
	const departments = (await db.prepare(`SELECT id, department_name FROM departments WHERE company_id = ? ORDER BY department_name ASC`).bind(companyId).all()).results || [];
	const teamMembers = (await db.prepare(`SELECT id, name, email, department_id FROM users WHERE company_id = ? AND status = 'active' ORDER BY name ASC`).bind(companyId).all()).results || [];
	const templateId = Astro.url.searchParams.get("template_id") || "";
	if (!templateId) return Astro.redirect("/workspace/settings/project-templates/");
	const template = await getProjectTemplate(db, companyId, templateId);
	if (!template) return Astro.redirect("/workspace/settings/project-templates/");
	if (Astro.request.method === "POST") {
		const form = await Astro.request.formData();
		const action = form.get("action")?.toString();
		const ip = getClientIp(Astro.request);
		if (action === "create") {
			const durationStr = form.get("estimated_duration_days")?.toString();
			const seqStr = form.get("sequence_no")?.toString();
			const reminderStr = form.get("reminder_before_due_days")?.toString();
			const escalationStr = form.get("escalation_after_due_days")?.toString();
			const requiresApproval = form.get("requires_approval") === "1";
			const approvalDeptId = form.get("approval_department_id")?.toString() || null;
			const approvalUserId = form.get("approval_user_id")?.toString() || null;
			const evidenceConfigRaw = form.get("evidence_config")?.toString() || null;
			const result = await createMilestone(db, companyId, templateId, {
				milestone_code: form.get("milestone_code")?.toString().trim() || "",
				milestone_name: form.get("milestone_name")?.toString().trim() || "",
				description: form.get("description")?.toString().trim() || null,
				category: form.get("category")?.toString().trim() || null,
				is_required: form.get("is_required") !== "0",
				estimated_duration_days: durationStr ? parseInt(durationStr) : null,
				sequence_no: seqStr ? parseInt(seqStr) : void 0,
				responsible_department_id: form.get("responsible_department_id")?.toString() || null,
				responsible_role: form.get("responsible_role")?.toString().trim() || null,
				auto_assign: form.get("auto_assign") !== "0",
				notify_assignee: form.get("notify_assignee") === "1",
				reminder_before_due_days: reminderStr ? parseInt(reminderStr) : null,
				escalation_after_due_days: escalationStr ? parseInt(escalationStr) : null,
				requires_approval: requiresApproval,
				approval_department_id: requiresApproval ? approvalDeptId : null,
				approval_user_id: requiresApproval ? approvalUserId : null,
				evidence_config: evidenceConfigRaw || null
			}, user.id, user.email, ip);
			if (result.success) success = `Milestone "${result.data.milestone_name}" created.`;
			else error = result.errors?.map((e) => e.message).join(" ") || result.error || "Failed to create milestone.";
		}
		if (action === "update") {
			const milestoneId = form.get("milestone_id")?.toString();
			if (milestoneId) {
				const input = {};
				const code = form.get("milestone_code")?.toString().trim();
				const name = form.get("milestone_name")?.toString().trim();
				const desc = form.get("description")?.toString().trim();
				const cat = form.get("category")?.toString().trim();
				const dur = form.get("estimated_duration_days")?.toString();
				const seq = form.get("sequence_no")?.toString();
				const req = form.get("is_required");
				const deptId = form.get("responsible_department_id")?.toString();
				const role = form.get("responsible_role")?.toString().trim();
				const autoAssign = form.get("auto_assign");
				const notify = form.get("notify_assignee");
				const reminder = form.get("reminder_before_due_days")?.toString();
				const escalation = form.get("escalation_after_due_days")?.toString();
				if (code !== void 0 && code !== "") input.milestone_code = code;
				if (name !== void 0 && name !== "") input.milestone_name = name;
				if (desc !== void 0) input.description = desc || null;
				if (cat !== void 0) input.category = cat || null;
				if (dur !== void 0 && dur !== "") input.estimated_duration_days = parseInt(dur);
				else if (dur === "") input.estimated_duration_days = null;
				if (seq !== void 0 && seq !== "") input.sequence_no = parseInt(seq);
				if (req !== void 0) input.is_required = req !== "0";
				if (deptId !== void 0) input.responsible_department_id = deptId || null;
				if (role !== void 0) input.responsible_role = role || null;
				if (autoAssign !== void 0) input.auto_assign = autoAssign !== "0";
				if (notify !== void 0) input.notify_assignee = notify === "1";
				if (reminder !== void 0 && reminder !== "") input.reminder_before_due_days = parseInt(reminder);
				else if (reminder === "") input.reminder_before_due_days = null;
				if (escalation !== void 0 && escalation !== "") input.escalation_after_due_days = parseInt(escalation);
				else if (escalation === "") input.escalation_after_due_days = null;
				const reqApproval = form.get("requires_approval");
				if (reqApproval !== null) input.requires_approval = reqApproval === "1";
				const approvalDeptId = form.get("approval_department_id");
				if (approvalDeptId !== null) input.approval_department_id = input.requires_approval ? approvalDeptId?.toString() || null : null;
				const approvalUserId = form.get("approval_user_id");
				if (approvalUserId !== null) input.approval_user_id = input.requires_approval ? approvalUserId?.toString() || null : null;
				const evidenceConfigVal = form.get("evidence_config");
				if (evidenceConfigVal !== null) input.evidence_config = evidenceConfigVal?.toString() || null;
				const result = await updateMilestone(db, companyId, milestoneId, input, user.id, user.email, ip);
				if (result.success) success = "Milestone updated.";
				else error = result.errors?.map((e) => e.message).join(" ") || result.error || "Failed to update.";
			}
		}
		if (action === "archive") {
			const milestoneId = form.get("milestone_id")?.toString();
			if (milestoneId) {
				const result = await archiveMilestone(db, companyId, milestoneId, user.id, user.email, ip);
				if (result.success) success = "Milestone archived.";
				else error = result.error || "Failed to archive.";
			}
		}
		if (action === "activate") {
			const milestoneId = form.get("milestone_id")?.toString();
			if (milestoneId) {
				const result = await activateMilestone(db, companyId, milestoneId, user.id, user.email, ip);
				if (result.success) success = "Milestone activated.";
				else error = result.error || "Failed to activate.";
			}
		}
		if (action === "restore") {
			const milestoneId = form.get("milestone_id")?.toString();
			if (milestoneId) {
				const result = await restoreMilestone(db, companyId, milestoneId, user.id, user.email, ip);
				if (result.success) success = "Milestone restored.";
				else error = result.error || "Failed to restore.";
			}
		}
		if (action === "delete") {
			const milestoneId = form.get("milestone_id")?.toString();
			if (milestoneId) {
				const result = await deleteMilestone(db, companyId, milestoneId, user.id, user.email, ip);
				if (result.success) success = "Milestone permanently deleted.";
				else error = result.error || "Failed to delete.";
			}
		}
		if (action === "duplicate") {
			const sourceId = form.get("milestone_id")?.toString();
			const newCode = form.get("new_milestone_code")?.toString().trim();
			if (sourceId && newCode) {
				const result = await duplicateMilestone(db, companyId, templateId, {
					source_id: sourceId,
					new_milestone_code: newCode,
					new_milestone_name: form.get("new_milestone_name")?.toString().trim() || void 0
				}, user.id, user.email, ip);
				if (result.success) success = `Milestone duplicated as "${result.data.milestone_name}".`;
				else error = result.errors?.map((e) => e.message).join(" ") || result.error || "Failed to duplicate.";
			}
		}
		if (action === "bulk_archive") {
			const ids = form.get("milestone_ids")?.toString().split(",").filter(Boolean);
			if (ids && ids.length > 0) {
				const result = await bulkArchiveMilestones(db, companyId, { milestone_ids: ids }, user.id, user.email, ip);
				if (result.success) success = `${result.data.archived} milestone(s) archived.`;
				else error = result.error || "Bulk archive failed.";
			}
		}
		if (action === "bulk_activate") {
			const ids = form.get("milestone_ids")?.toString().split(",").filter(Boolean);
			if (ids && ids.length > 0) {
				const result = await bulkActivateMilestones(db, companyId, { milestone_ids: ids }, user.id, user.email, ip);
				if (result.success) success = `${result.data.activated} milestone(s) activated.`;
				else error = result.error || "Bulk activate failed.";
			}
		}
		if (action === "bulk_delete") {
			const ids = form.get("milestone_ids")?.toString().split(",").filter(Boolean);
			if (ids && ids.length > 0) {
				const result = await bulkDeleteMilestones(db, companyId, { milestone_ids: ids }, user.id, user.email, ip);
				if (result.success) success = `${result.data.deleted} milestone(s) deleted.`;
				else error = result.error || "Bulk delete failed.";
			}
		}
		if (success || error) {
			const params = new URLSearchParams(Astro.url.searchParams);
			if (success) {
				params.set("msg", success);
				params.delete("edit");
			}
			if (error) params.set("err", error);
			params.set("template_id", templateId);
			return Astro.redirect(`/workspace/settings/project-template-milestones/?${params.toString()}`);
		}
	}
	const url = Astro.url;
	success = url.searchParams.get("msg") || "";
	error = url.searchParams.get("err") || "";
	const search = url.searchParams.get("q") || "";
	const filterActive = url.searchParams.get("status") || "active";
	const filterCategory = url.searchParams.get("category") || "";
	const sortBy = url.searchParams.get("sort") || "sort_order";
	const sortDir = url.searchParams.get("dir") || "asc";
	const page = Math.max(1, parseInt(url.searchParams.get("page") || "1"));
	const perPage = PAGINATION_DEFAULTS.PER_PAGE;
	const listResult = await listMilestones(db, companyId, templateId, {
		search: search || void 0,
		is_active: filterActive === "active" ? true : filterActive === "archived" ? false : void 0,
		category: filterCategory || void 0,
		sort_by: sortBy,
		sort_dir: sortDir,
		page,
		per_page: perPage
	});
	const milestones = listResult.items;
	const total = listResult.total;
	const totalPages = listResult.total_pages;
	const editId = url.searchParams.get("edit") || "";
	let editMilestone = null;
	if (editId) editMilestone = await getMilestone(db, companyId, editId);
	`${templateId}`;
	function sortUrl(field) {
		const params = new URLSearchParams();
		params.set("template_id", templateId);
		if (search) params.set("q", search);
		if (filterActive !== "active") params.set("status", filterActive);
		if (filterCategory) params.set("category", filterCategory);
		params.set("sort", field);
		params.set("dir", sortBy === field && sortDir === "asc" ? "desc" : "asc");
		return `/workspace/settings/project-template-milestones/?${params.toString()}`;
	}
	function sortIndicator(field) {
		if (sortBy !== field) return "";
		return sortDir === "asc" ? " ↑" : " ↓";
	}
	const inputClass = "w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary";
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": `Milestones — ${template.template_name}`,
		"user": user
	}, { "default": async ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="max-w-5xl space-y-6"><!-- Header --><div><a href="/workspace/settings/project-templates/" class="text-sm text-text-muted hover:text-primary transition-colors">← Back to Project Templates</a><h1 class="heading-1-workspace mt-2">Milestones</h1><p class="text-text-muted text-sm mt-1">Template: <span class="font-medium text-text">${template.template_name}</span><span class="text-text-muted ml-2">(${template.template_code})</span></p></div><!-- Flash Messages -->${success && renderTemplate`<div class="p-3 bg-success/10 border border-success/30 rounded-lg text-sm text-success">${success}</div>`}${error && renderTemplate`<div class="p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger">${error}</div>`}<!-- Search & Filters --><div class="flex flex-col sm:flex-row gap-3"><form method="GET" class="flex-1 relative"><input type="hidden" name="template_id"${addAttribute(templateId, "value")}><svg class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"></circle><path d="M21 21l-4.35-4.35"></path></svg><input type="text" name="q"${addAttribute(search, "value")} placeholder="Search milestones..." class="w-full pl-10 pr-4 py-2.5 bg-surface-card border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors">${filterActive !== "active" && renderTemplate`<input type="hidden" name="status"${addAttribute(filterActive, "value")}>`}${filterCategory && renderTemplate`<input type="hidden" name="category"${addAttribute(filterCategory, "value")}>`}</form><div class="flex gap-2"><a${addAttribute(`/workspace/settings/project-template-milestones/?template_id=${templateId}&status=active${search ? "&q=" + encodeURIComponent(search) : ""}`, "href")}${addAttribute(["px-3 py-2 rounded-lg text-sm border transition-colors", filterActive === "active" ? "bg-primary/10 border-primary/30 text-primary" : "border-border text-text-muted hover:text-text hover:bg-surface-elevated"], "class:list")}>Active</a><a${addAttribute(`/workspace/settings/project-template-milestones/?template_id=${templateId}&status=archived${search ? "&q=" + encodeURIComponent(search) : ""}`, "href")}${addAttribute(["px-3 py-2 rounded-lg text-sm border transition-colors", filterActive === "archived" ? "bg-warning/10 border-warning/30 text-warning" : "border-border text-text-muted hover:text-text hover:bg-surface-elevated"], "class:list")}>Archived</a><a${addAttribute(`/workspace/settings/project-template-milestones/?template_id=${templateId}&status=all${search ? "&q=" + encodeURIComponent(search) : ""}`, "href")}${addAttribute(["px-3 py-2 rounded-lg text-sm border transition-colors", filterActive === "all" ? "bg-surface-elevated border-border text-text" : "border-border text-text-muted hover:text-text hover:bg-surface-elevated"], "class:list")}>All</a></div></div><!-- Milestone List -->${milestones.length > 0 ? renderTemplate`<div class="bg-surface-card border border-border rounded-xl overflow-hidden"><div class="overflow-x-auto"><table class="w-full text-sm"><thead class="bg-surface text-text-muted text-xs uppercase"><tr><th class="px-4 py-3 text-left w-10"><input type="checkbox" id="select-all" class="rounded border-border text-primary focus:ring-primary" aria-label="Select all milestones"></th><th class="px-4 py-3 text-left"><a${addAttribute(sortUrl("sequence_no"), "href")} class="hover:text-text">Seq${sortIndicator("sequence_no")}</a></th><th class="px-4 py-3 text-left"><a${addAttribute(sortUrl("milestone_code"), "href")} class="hover:text-text">Code${sortIndicator("milestone_code")}</a></th><th class="px-4 py-3 text-left"><a${addAttribute(sortUrl("milestone_name"), "href")} class="hover:text-text">Name${sortIndicator("milestone_name")}</a></th><th class="px-4 py-3 text-left">Category</th><th class="px-4 py-3 text-left">Duration</th><th class="px-4 py-3 text-left">Department</th><th class="px-4 py-3 text-left">Required</th><th class="px-4 py-3 text-left">Status</th><th class="px-4 py-3 text-right">Actions</th></tr></thead><tbody class="divide-y divide-border">${milestones.map((m) => renderTemplate`<tr class="hover:bg-surface group"${addAttribute(m.id, "data-id")}><td class="px-4 py-3"><input type="checkbox" name="selected"${addAttribute(m.id, "value")} class="milestone-checkbox rounded border-border text-primary focus:ring-primary"${addAttribute(`Select ${m.milestone_name}`, "aria-label")}></td><td class="px-4 py-3 text-text-muted text-xs font-mono">${m.sequence_no}</td><td class="px-4 py-3 font-mono text-xs text-text-muted">${m.milestone_code}</td><td class="px-4 py-3"><div class="font-medium">${m.milestone_name}</div>${m.description && renderTemplate`<div class="text-xs text-text-muted mt-0.5 line-clamp-1">${m.description}</div>`}</td><td class="px-4 py-3 text-xs text-text-muted">${m.category || "—"}</td><td class="px-4 py-3 text-xs text-text-muted">${m.estimated_duration_days ? `${m.estimated_duration_days}d` : "—"}</td><td class="px-4 py-3 text-xs">${m.responsible_department_id ? renderTemplate`<span class="px-2 py-0.5 bg-blue-500/10 text-blue-400 rounded-full">${departments.find((d) => d.id === m.responsible_department_id)?.department_name || "Unknown"}</span>` : renderTemplate`<span class="text-text-muted">—</span>`}</td><td class="px-4 py-3">${m.is_required === 1 ? renderTemplate`<span class="text-xs px-2 py-0.5 bg-primary/10 text-primary rounded-full">Required</span>` : renderTemplate`<span class="text-xs text-text-muted">Optional</span>`}</td><td class="px-4 py-3">${m.is_active === 1 ? renderTemplate`<span class="text-xs px-2 py-0.5 bg-success/10 text-success rounded-full">Active</span>` : renderTemplate`<span class="text-xs px-2 py-0.5 bg-warning/10 text-warning rounded-full">Archived</span>`}</td><td class="px-4 py-3"><div class="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity"><button type="button" class="format-btn px-2 py-1 text-xs border border-border rounded hover:bg-primary/10 hover:border-primary/30 hover:text-primary"${addAttribute(m.id, "data-milestone-id")}${addAttribute(m.milestone_name, "data-milestone-name")} title="Manage Standard Activity Format">Format</button><a${addAttribute(`/workspace/settings/project-template-milestones/?template_id=${templateId}&edit=${m.id}&status=${filterActive}${search ? "&q=" + encodeURIComponent(search) : ""}`, "href")} class="px-2 py-1 text-xs border border-border rounded hover:bg-surface-elevated" title="Edit">Edit</a>${m.is_active === 1 ? renderTemplate`<form method="POST" class="inline"><input type="hidden" name="action" value="archive"><input type="hidden" name="milestone_id"${addAttribute(m.id, "value")}><button type="submit" class="px-2 py-1 text-xs border border-border rounded hover:bg-warning/10 hover:border-warning/30 hover:text-warning" title="Archive">Archive</button></form>` : renderTemplate`<form method="POST" class="inline"><input type="hidden" name="action" value="restore"><input type="hidden" name="milestone_id"${addAttribute(m.id, "value")}><button type="submit" class="px-2 py-1 text-xs border border-border rounded hover:bg-success/10 hover:border-success/30 hover:text-success" title="Restore">Restore</button></form>`}${m.is_active === 0 && renderTemplate`<form method="POST" onsubmit="return confirm('Permanently delete this milestone?')"><input type="hidden" name="action" value="delete"><input type="hidden" name="milestone_id"${addAttribute(m.id, "value")}><button type="submit" class="px-2 py-1 text-xs border border-danger/30 text-danger rounded hover:bg-danger/10" title="Delete">Delete</button></form>`}</div></td></tr>`)}</tbody></table></div><!-- Bulk Actions Bar --><div id="bulk-bar" class="hidden px-4 py-3 bg-surface border-t border-border flex items-center gap-3"><span class="text-sm text-text-muted"><span id="selected-count">0</span> selected</span><form method="POST" class="inline" id="bulk-archive-form"><input type="hidden" name="action" value="bulk_archive"><input type="hidden" name="milestone_ids" id="bulk-archive-ids" value=""><button type="submit" class="px-3 py-1.5 text-xs border border-warning/30 text-warning rounded hover:bg-warning/10">Archive Selected</button></form><form method="POST" class="inline" id="bulk-activate-form"><input type="hidden" name="action" value="bulk_activate"><input type="hidden" name="milestone_ids" id="bulk-activate-ids" value=""><button type="submit" class="px-3 py-1.5 text-xs border border-success/30 text-success rounded hover:bg-success/10">Activate Selected</button></form><form method="POST" class="inline" id="bulk-delete-form" onsubmit="return confirm('Permanently delete selected milestones? Only archived milestones will be deleted.')"><input type="hidden" name="action" value="bulk_delete"><input type="hidden" name="milestone_ids" id="bulk-delete-ids" value=""><button type="submit" class="px-3 py-1.5 text-xs border border-danger/30 text-danger rounded hover:bg-danger/10">Delete Selected</button></form></div></div>` : renderTemplate`<div class="text-center py-12 bg-surface-card border border-border rounded-xl"><div class="w-14 h-14 bg-surface-elevated rounded-full flex items-center justify-center mx-auto mb-3"><svg class="w-7 h-7 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg></div><p class="text-text-muted text-sm">${search ? "No milestones match your search." : filterActive === "archived" ? "No archived milestones." : "No milestones yet."}</p>${!search && filterActive !== "archived" && renderTemplate`<p class="text-xs text-text-muted mt-1">Create your first milestone below.</p>`}</div>`}<!-- Pagination -->${totalPages > 1 && renderTemplate`<div class="flex items-center justify-between"><p class="text-sm text-text-muted">Page ${page} of ${totalPages} (${total} milestone${total !== 1 ? "s" : ""})</p><div class="flex gap-2">${page > 1 && renderTemplate`<a${addAttribute(`/workspace/settings/project-template-milestones/?${new URLSearchParams({
		template_id: templateId,
		...search ? { q: search } : {},
		status: filterActive,
		sort: sortBy,
		dir: sortDir,
		page: String(page - 1)
	}).toString()}`, "href")} class="px-3 py-1.5 border border-border rounded-lg text-sm hover:bg-surface-card transition-colors">← Prev</a>`}${page < totalPages && renderTemplate`<a${addAttribute(`/workspace/settings/project-template-milestones/?${new URLSearchParams({
		template_id: templateId,
		...search ? { q: search } : {},
		status: filterActive,
		sort: sortBy,
		dir: sortDir,
		page: String(page + 1)
	}).toString()}`, "href")} class="px-3 py-1.5 border border-border rounded-lg text-sm hover:bg-surface-card transition-colors">Next →</a>`}</div></div>`}<!-- Edit Milestone Form -->${editMilestone && renderTemplate`<div class="bg-surface-card border border-primary/30 rounded-xl p-6" id="edit-form"><h2 class="text-lg font-semibold mb-4">Edit Milestone: ${editMilestone.milestone_name}</h2><form method="POST" class="space-y-4"><input type="hidden" name="action" value="update"><input type="hidden" name="milestone_id"${addAttribute(editMilestone.id, "value")}><div class="grid sm:grid-cols-2 gap-4"><div><label class="block text-sm font-medium mb-1">Milestone Code *</label><input type="text" name="milestone_code"${addAttribute(editMilestone.milestone_code, "value")} required maxlength="50"${addAttribute(inputClass, "class")}></div><div><label class="block text-sm font-medium mb-1">Milestone Name *</label><input type="text" name="milestone_name"${addAttribute(editMilestone.milestone_name, "value")} required maxlength="200"${addAttribute(inputClass, "class")}></div></div><div><label class="block text-sm font-medium mb-1">Description</label><textarea name="description" rows="2" maxlength="2000"${addAttribute(inputClass, "class")}>${editMilestone.description || ""}</textarea></div><div class="grid sm:grid-cols-3 gap-4"><div><label class="block text-sm font-medium mb-1">Category</label><input type="text" name="category"${addAttribute(editMilestone.category || "", "value")} maxlength="100" placeholder="Optional grouping"${addAttribute(inputClass, "class")}></div><div><label class="block text-sm font-medium mb-1">Duration (days)</label><input type="number" name="estimated_duration_days"${addAttribute(editMilestone.estimated_duration_days || "", "value")} min="1" max="365" placeholder="Working days"${addAttribute(inputClass, "class")}></div><div><label class="block text-sm font-medium mb-1">Sequence No</label><input type="number" name="sequence_no"${addAttribute(editMilestone.sequence_no, "value")} min="1" max="9999"${addAttribute(inputClass, "class")}></div></div><label class="flex items-center gap-2 cursor-pointer"><input type="hidden" name="is_required" value="0"><input type="checkbox" name="is_required" value="1"${addAttribute(editMilestone.is_required === 1, "checked")} class="rounded border-border text-primary focus:ring-primary"><span class="text-sm">Required milestone</span></label><!-- Activity Ownership Section --><div class="border-t border-border pt-4 mt-4"><h3 class="text-sm font-semibold mb-3 text-text">Activity Ownership</h3><div class="grid sm:grid-cols-2 gap-4"><div><label class="block text-sm font-medium mb-1">Responsible Department *</label><select name="responsible_department_id"${addAttribute(inputClass, "class")}><option value="">— Select Department —</option>${departments.map((d) => renderTemplate`<option${addAttribute(d.id, "value")}${addAttribute(editMilestone.responsible_department_id === d.id, "selected")}>${d.department_name}</option>`)}</select><p class="text-xs text-text-muted mt-1">Which department owns this activity</p></div><div><label class="block text-sm font-medium mb-1">Responsible Role</label><input type="text" name="responsible_role"${addAttribute(editMilestone.responsible_role || "", "value")} maxlength="100" placeholder="e.g. Lead Engineer, QC Inspector"${addAttribute(inputClass, "class")}></div></div><div class="grid sm:grid-cols-2 gap-4 mt-3"><label class="flex items-center gap-2 cursor-pointer"><input type="hidden" name="auto_assign" value="0"><input type="checkbox" name="auto_assign" value="1"${addAttribute(editMilestone.auto_assign !== 0, "checked")} class="rounded border-border text-primary focus:ring-primary"><span class="text-sm">Auto-assign to team member</span></label><label class="flex items-center gap-2 cursor-pointer"><input type="hidden" name="notify_assignee" value="0"><input type="checkbox" name="notify_assignee" value="1"${addAttribute(editMilestone.notify_assignee === 1, "checked")} class="rounded border-border text-primary focus:ring-primary"><span class="text-sm">Notify assignee (future)</span></label></div><div class="grid sm:grid-cols-2 gap-4 mt-3"><div><label class="block text-sm font-medium mb-1">Reminder (days before due)</label><input type="number" name="reminder_before_due_days"${addAttribute(editMilestone.reminder_before_due_days ?? "", "value")} min="0" max="365" placeholder="e.g. 2"${addAttribute(inputClass, "class")}></div><div><label class="block text-sm font-medium mb-1">Escalation (days after due)</label><input type="number" name="escalation_after_due_days"${addAttribute(editMilestone.escalation_after_due_days ?? "", "value")} min="0" max="365" placeholder="e.g. 3"${addAttribute(inputClass, "class")}></div></div></div><!-- Phase 9.4: Approval Configuration --><div class="border-t border-border pt-4 mt-4"><h3 class="text-sm font-semibold mb-3 text-text">Approval</h3><div class="mb-3"><span class="block text-sm font-medium mb-2">Approval Required?</span><div class="flex items-center gap-6"><label class="flex items-center gap-2 cursor-pointer"><input type="radio" name="requires_approval" value="0"${addAttribute(editMilestone.requires_approval !== 1, "checked")} class="text-primary focus:ring-primary edit-requires-approval-radio"><span class="text-sm">No</span></label><label class="flex items-center gap-2 cursor-pointer"><input type="radio" name="requires_approval" value="1"${addAttribute(editMilestone.requires_approval === 1, "checked")} class="text-primary focus:ring-primary edit-requires-approval-radio"><span class="text-sm">Yes</span></label></div></div><div class="edit-approval-dept-row"${addAttribute(editMilestone.requires_approval === 1 ? "" : "display:none", "style")}><label class="block text-sm font-medium mb-1">Approval Department *</label><select name="approval_department_id"${addAttribute("w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary edit-approval-dept-select", "class")}><option value="">— Select Approval Department —</option>${departments.map((d) => renderTemplate`<option${addAttribute(d.id, "value")}${addAttribute(editMilestone.approval_department_id === d.id, "selected")}>${d.department_name}</option>`)}</select><p class="text-xs text-text-muted mt-1">Which department approves completed work for this activity</p><div class="mt-3"><label class="block text-sm font-medium mb-1">Approval Person</label><select name="approval_user_id"${addAttribute("w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary edit-approval-user-select", "class")}><option value="">— Department Primary Owner (default) —</option>${teamMembers.filter((m) => !editMilestone.approval_department_id || m.department_id === editMilestone.approval_department_id).map((m) => renderTemplate`<option${addAttribute(m.id, "value")}${addAttribute(editMilestone.approval_user_id === m.id, "selected")}${addAttribute(m.department_id || "", "data-dept")}>${m.name} (${m.email})</option>`)}</select><p class="text-xs text-text-muted mt-1">Specific person who approves. If blank, uses department owner.</p></div></div></div><!-- Phase 9.4: Evidence Requirements Configuration --><div class="border-t border-border pt-4 mt-4"><h3 class="text-sm font-semibold mb-3 text-text">Evidence</h3><div class="mb-3"><span class="block text-sm font-medium mb-2">Evidence Required?</span><div class="flex items-center gap-6"><label class="flex items-center gap-2 cursor-pointer"><input type="radio" name="evidence_required" value="0"${addAttribute(!editMilestone.evidence_config, "checked")} class="text-primary focus:ring-primary edit-evidence-required-radio"><span class="text-sm">No</span></label><label class="flex items-center gap-2 cursor-pointer"><input type="radio" name="evidence_required" value="1"${addAttribute(!!editMilestone.evidence_config, "checked")} class="text-primary focus:ring-primary edit-evidence-required-radio"><span class="text-sm">Yes</span></label></div></div><div class="edit-evidence-detail-row"${addAttribute(editMilestone.evidence_config ? "" : "display:none", "style")}><p class="text-xs text-text-muted mb-3">Define documents that must be uploaded before this activity can be submitted.</p><input type="hidden" name="evidence_config" id="edit-evidence-config-input"${addAttribute(editMilestone.evidence_config || "", "value")}><div id="edit-evidence-list" class="space-y-2 mb-3"><!-- Evidence rows injected by JS --></div><button type="button" id="edit-add-evidence-btn" class="px-3 py-1.5 text-xs border border-primary/30 text-primary rounded hover:bg-primary/10 transition-colors">+ Add Evidence Requirement</button></div></div><div class="flex gap-3"><button type="submit" class="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Save Changes</button><a${addAttribute(`/workspace/settings/project-template-milestones/?template_id=${templateId}&status=${filterActive}${search ? "&q=" + encodeURIComponent(search) : ""}`, "href")} class="px-5 py-2.5 border border-border rounded-lg text-sm text-text-muted hover:text-text hover:bg-surface-elevated transition-colors">Cancel</a></div></form><!-- Duplicate from Edit --><details class="mt-4 border-t border-border pt-4"><summary class="text-sm cursor-pointer text-text-muted hover:text-primary">Duplicate this milestone...</summary><form method="POST" class="mt-3 flex items-end gap-3"><input type="hidden" name="action" value="duplicate"><input type="hidden" name="milestone_id"${addAttribute(editMilestone.id, "value")}><div class="flex-1"><label class="block text-xs font-medium mb-1">New Code *</label><input type="text" name="new_milestone_code" required maxlength="50" placeholder="e.g. QC-FINAL"${addAttribute(inputClass, "class")}></div><div class="flex-1"><label class="block text-xs font-medium mb-1">New Name (optional)</label><input type="text" name="new_milestone_name" maxlength="200" placeholder="Leave blank for auto"${addAttribute(inputClass, "class")}></div><button type="submit" class="px-4 py-2 border border-primary/30 text-primary rounded-lg text-sm hover:bg-primary/10 transition-colors">Duplicate</button></form></details></div>`}<!-- Create New Milestone -->${!editMilestone && renderTemplate`<details class="bg-surface-card border border-border rounded-xl"${addAttribute(milestones.length === 0, "open")}><summary class="px-6 py-4 cursor-pointer select-none font-semibold hover:text-primary transition-colors">+ Add Milestone</summary><div class="px-6 pb-6 border-t border-border pt-4"><form method="POST" class="space-y-4"><input type="hidden" name="action" value="create"><div class="grid sm:grid-cols-2 gap-4"><div><label class="block text-sm font-medium mb-1">Milestone Code *</label><input type="text" name="milestone_code" id="create-milestone-code" required maxlength="50" placeholder="Auto-generated from name" readonly${addAttribute("w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary bg-surface-alt cursor-not-allowed", "class")}><p class="text-xs text-text-muted mt-1">Unique within this template. Letters, numbers, hyphens.</p></div><div><label class="block text-sm font-medium mb-1">Milestone Name *</label><input type="text" name="milestone_name" id="create-milestone-name" required maxlength="200" placeholder="e.g. Design Review"${addAttribute(inputClass, "class")}></div></div><div><label class="block text-sm font-medium mb-1">Description</label><textarea name="description" rows="2" maxlength="2000" placeholder="What does this milestone involve?"${addAttribute(inputClass, "class")}></textarea></div><div class="grid sm:grid-cols-3 gap-4"><div><label class="block text-sm font-medium mb-1">Category</label><input type="text" name="category" maxlength="100" placeholder="e.g. Engineering, QC, Procurement"${addAttribute(inputClass, "class")}></div><div><label class="block text-sm font-medium mb-1">Duration (working days)</label><input type="number" name="estimated_duration_days" min="1" max="365" placeholder="Optional"${addAttribute(inputClass, "class")}></div><div><label class="block text-sm font-medium mb-1">Sequence No</label><input type="number" name="sequence_no" min="1" max="9999" placeholder="Auto if blank"${addAttribute(inputClass, "class")}></div></div><label class="flex items-center gap-2 cursor-pointer"><input type="hidden" name="is_required" value="0"><input type="checkbox" name="is_required" value="1" checked class="rounded border-border text-primary focus:ring-primary"><span class="text-sm">Required milestone (must be completed before project completion)</span></label><!-- Activity Ownership Section --><div class="border-t border-border pt-4 mt-2"><h3 class="text-sm font-semibold mb-3 text-text">Activity Ownership</h3><div class="grid sm:grid-cols-2 gap-4"><div><label class="block text-sm font-medium mb-1">Responsible Department</label><select name="responsible_department_id"${addAttribute(inputClass, "class")}><option value="">— Select Department —</option>${departments.map((d) => renderTemplate`<option${addAttribute(d.id, "value")}>${d.department_name}</option>`)}</select><p class="text-xs text-text-muted mt-1">Which department owns this activity</p></div><div><label class="block text-sm font-medium mb-1">Responsible Role</label><input type="text" name="responsible_role" maxlength="100" placeholder="e.g. Lead Engineer"${addAttribute(inputClass, "class")}></div></div><div class="grid sm:grid-cols-2 gap-4 mt-3"><label class="flex items-center gap-2 cursor-pointer"><input type="hidden" name="auto_assign" value="0"><input type="checkbox" name="auto_assign" value="1" checked class="rounded border-border text-primary focus:ring-primary"><span class="text-sm">Auto-assign to team member</span></label><label class="flex items-center gap-2 cursor-pointer"><input type="hidden" name="notify_assignee" value="0"><input type="checkbox" name="notify_assignee" value="1" class="rounded border-border text-primary focus:ring-primary"><span class="text-sm">Notify assignee (future)</span></label></div><div class="grid sm:grid-cols-2 gap-4 mt-3"><div><label class="block text-sm font-medium mb-1">Reminder (days before due)</label><input type="number" name="reminder_before_due_days" min="0" max="365" placeholder="Optional"${addAttribute(inputClass, "class")}></div><div><label class="block text-sm font-medium mb-1">Escalation (days after due)</label><input type="number" name="escalation_after_due_days" min="0" max="365" placeholder="Optional"${addAttribute(inputClass, "class")}></div></div></div><!-- Phase 9.4: Approval Configuration --><div class="border-t border-border pt-4 mt-4"><h3 class="text-sm font-semibold mb-3 text-text">Approval</h3><div class="mb-3"><span class="block text-sm font-medium mb-2">Approval Required?</span><div class="flex items-center gap-6"><label class="flex items-center gap-2 cursor-pointer"><input type="radio" name="requires_approval" value="0" checked class="text-primary focus:ring-primary create-requires-approval-radio"><span class="text-sm">No</span></label><label class="flex items-center gap-2 cursor-pointer"><input type="radio" name="requires_approval" value="1" class="text-primary focus:ring-primary create-requires-approval-radio"><span class="text-sm">Yes</span></label></div></div><div class="create-approval-dept-row" style="display:none"><label class="block text-sm font-medium mb-1">Approval Department *</label><select name="approval_department_id"${addAttribute("w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary create-approval-dept-select", "class")}><option value="">— Select Approval Department —</option>${departments.map((d) => renderTemplate`<option${addAttribute(d.id, "value")}>${d.department_name}</option>`)}</select><p class="text-xs text-text-muted mt-1">Which department approves completed work for this activity</p><div class="mt-3"><label class="block text-sm font-medium mb-1">Approval Person</label><select name="approval_user_id"${addAttribute("w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary create-approval-user-select", "class")}><option value="">— Department Primary Owner (default) —</option></select><p class="text-xs text-text-muted mt-1">Specific person who approves. If blank, uses department owner.</p></div></div></div><!-- Phase 9.4: Evidence Requirements Configuration --><div class="border-t border-border pt-4 mt-4"><h3 class="text-sm font-semibold mb-3 text-text">Evidence</h3><div class="mb-3"><span class="block text-sm font-medium mb-2">Evidence Required?</span><div class="flex items-center gap-6"><label class="flex items-center gap-2 cursor-pointer"><input type="radio" name="evidence_required" value="0" checked class="text-primary focus:ring-primary create-evidence-required-radio"><span class="text-sm">No</span></label><label class="flex items-center gap-2 cursor-pointer"><input type="radio" name="evidence_required" value="1" class="text-primary focus:ring-primary create-evidence-required-radio"><span class="text-sm">Yes</span></label></div></div><div class="create-evidence-detail-row" style="display:none"><p class="text-xs text-text-muted mb-3">Define documents that must be uploaded before this activity can be submitted.</p><input type="hidden" name="evidence_config" id="create-evidence-config-input" value=""><div id="create-evidence-list" class="space-y-2 mb-3"><!-- Evidence rows injected by JS --></div><button type="button" id="create-add-evidence-btn" class="px-3 py-1.5 text-xs border border-primary/30 text-primary rounded hover:bg-primary/10 transition-colors">+ Add Evidence Requirement</button></div></div><button type="submit" class="px-6 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Add Milestone</button></form></div></details>`}<!-- Info Card --><div class="bg-surface-card border border-border rounded-xl p-5 text-xs text-text-muted space-y-2"><p class="font-medium text-text text-sm">About Milestone Templates</p><p>Milestones define the structure of work within a project template. When a project is created from this template, these milestones become the project's work breakdown.</p><ul class="list-disc list-inside space-y-1 mt-2"><li><strong>Sequence No</strong> — Logical order of the milestone (auto-assigned if not specified)</li><li><strong>Code</strong> — Unique short identifier within this template</li><li><strong>Duration</strong> — Estimated working days (used by scheduling engine later)</li><li><strong>Required</strong> — Must be completed before project can be marked complete</li><li><strong>Category</strong> — Optional grouping (e.g., Engineering, Procurement, QC)</li><li><strong>Responsible Department</strong> — Owner department. Activities auto-assign to team member from this department</li><li><strong>Auto Assign</strong> — When enabled, activity is automatically assigned to the department's team member at execution start</li><li><strong>Reminder / Escalation</strong> — Future notification settings (days before/after due date)</li><li><strong>Requires Approval</strong> — When set to Yes, activity must be approved by the specified department before completion</li><li><strong>Evidence Requirements</strong> — When Evidence Required is Yes, documents must be uploaded before the activity can be submitted (Label, Category, Required)</li><li><strong>Archive</strong> — Soft-deletes a milestone (can be restored later)</li></ul></div></div><script type="application/json" id="team-members-data">${unescapeHTML(JSON.stringify(teamMembers.map((m) => ({
		id: m.id,
		name: m.name,
		email: m.email,
		department_id: m.department_id
	}))))}<\/script><div id="format-modal" class="hidden fixed inset-0 z-50 flex items-center justify-center p-4"><div id="format-modal-backdrop" class="absolute inset-0 bg-black/50"></div><div class="relative bg-surface-card border border-border rounded-xl shadow-xl w-full max-w-md p-5"><div class="flex items-start justify-between mb-3"><h3 id="format-modal-title" class="text-sm font-semibold">Standard Activity Format</h3><button type="button" id="format-close-btn" class="text-text-muted hover:text-text" aria-label="Close">✕</button></div><p class="text-xs text-text-muted mb-3">Attach a standard reference/sample/checklist (e.g. PFMEA_Format.xlsx) for this template activity. This is a reference only — not activity evidence.</p><div id="format-current" class="p-3 bg-surface border border-border rounded-lg mb-3"></div><div class="flex items-center gap-2"><input type="file" id="format-file" class="flex-1 text-xs"><button type="button" id="format-upload-btn" class="px-3 py-1.5 text-xs bg-primary text-white rounded hover:bg-primary/90">Attach Format</button></div><div class="flex items-center justify-between mt-2"><button type="button" id="format-remove-btn" class="hidden px-2 py-1 text-xs border border-danger/30 text-danger rounded hover:bg-danger/10">Remove</button><span id="format-msg" class="text-xs"></span></div></div></div>${renderScript($$result, "C:/Sheet Metal Calculator/src/pages/workspace/settings/project-template-milestones.astro?astro&type=script&index=0&lang.ts")}` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/settings/project-template-milestones.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/settings/project-template-milestones.astro";
var $$url = "/workspace/settings/project-template-milestones/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/settings/project-template-milestones@_@astro
var page = () => project_template_milestones_exports;
//#endregion
export { page };
