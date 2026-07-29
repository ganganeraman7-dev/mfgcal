globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, d as renderTemplate, h as maybeRenderHead, i as renderComponent, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { c as isOwnerOrAdmin } from "./rbac_3zVccNoL.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_P4n7uLxt.mjs";
import { n as getClientIp } from "./audit_BpYC0cKo.mjs";
import { d as publishVersion, f as restoreVersion, i as deprecateVersion, l as getVersionHistory, n as compareVersions, o as getLatestPublishedVersion, r as createNewVersion, t as archiveVersion, u as getVersionStatusCounts } from "./versioning-engine_CTHG4k6m.mjs";
import { s as getProjectTemplate } from "./template-engine_BqdSoELS.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/settings/project-template-versions.astro
var project_template_versions_exports = /* @__PURE__ */ __exportAll({
	default: () => $$ProjectTemplateVersions,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
createAstro("https://mfgcal.com");
var $$ProjectTemplateVersions = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$ProjectTemplateVersions;
	const user = Astro.locals.user;
	if (!isOwnerOrAdmin(user.access_type || user.role)) return Astro.redirect("/workspace/403/");
	const db = env.DB;
	const companyId = user.company_id;
	let success = "";
	let error = "";
	const templateId = Astro.url.searchParams.get("template_id") || "";
	if (!templateId) return Astro.redirect("/workspace/settings/project-templates/");
	const template = await getProjectTemplate(db, companyId, templateId);
	if (!template) return Astro.redirect("/workspace/settings/project-templates/");
	let compareResult = null;
	if (Astro.request.method === "POST") {
		const form = await Astro.request.formData();
		const action = form.get("action")?.toString();
		const ip = getClientIp(Astro.request);
		if (action === "create_version") {
			const result = await createNewVersion(db, companyId, {
				source_template_id: form.get("source_template_id")?.toString() || templateId,
				version_notes: form.get("version_notes")?.toString().trim() || null
			}, user.id, user.email, ip);
			if (result.success) success = `Version ${result.data.version_number} created as draft.`;
			else error = result.errors?.map((e) => e.message).join(" ") || result.error || "Failed to create version.";
		}
		if (action === "publish") {
			const versionId = form.get("version_id")?.toString();
			const notes = form.get("version_notes")?.toString().trim() || void 0;
			if (versionId) {
				const result = await publishVersion(db, companyId, {
					template_id: versionId,
					version_notes: notes
				}, user.id, user.email, ip);
				if (result.success) success = `Version ${result.data.version_number} published.`;
				else error = result.error || "Failed to publish.";
			}
		}
		if (action === "archive") {
			const versionId = form.get("version_id")?.toString();
			if (versionId) {
				const result = await archiveVersion(db, companyId, { template_id: versionId }, user.id, user.email, ip);
				if (result.success) success = `Version ${result.data.version_number} archived.`;
				else error = result.error || "Failed to archive.";
			}
		}
		if (action === "deprecate") {
			const versionId = form.get("version_id")?.toString();
			const notes = form.get("version_notes")?.toString().trim() || void 0;
			if (versionId) {
				const result = await deprecateVersion(db, companyId, {
					template_id: versionId,
					version_notes: notes
				}, user.id, user.email, ip);
				if (result.success) success = `Version ${result.data.version_number} deprecated.`;
				else error = result.error || "Failed to deprecate.";
			}
		}
		if (action === "restore") {
			const versionId = form.get("version_id")?.toString();
			if (versionId) {
				const result = await restoreVersion(db, companyId, { template_id: versionId }, user.id, user.email, ip);
				if (result.success) success = `Version ${result.data.version_number} restored to draft.`;
				else error = result.error || "Failed to restore.";
			}
		}
		if (action === "compare") {
			const versionAId = form.get("version_a_id")?.toString();
			const versionBId = form.get("version_b_id")?.toString();
			if (versionAId && versionBId) if (versionAId === versionBId) error = "Please select two different versions to compare.";
			else {
				const result = await compareVersions(db, companyId, versionAId, versionBId, user.id, user.email, ip);
				if (result.success) compareResult = result.data;
				else error = result.error || "Failed to compare versions.";
			}
			else error = "Please select two versions to compare.";
		}
		if ((success || error) && action !== "compare") {
			const params = new URLSearchParams();
			params.set("template_id", templateId);
			if (success) params.set("msg", success);
			if (error) params.set("err", error);
			return Astro.redirect(`/workspace/settings/project-template-versions/?${params.toString()}`);
		}
	}
	const url = Astro.url;
	if (!success) success = url.searchParams.get("msg") || "";
	if (!error) error = url.searchParams.get("err") || "";
	const historyResult = await getVersionHistory(db, companyId, templateId);
	const versions = historyResult.success ? historyResult.data : [];
	const countsResult = await getVersionStatusCounts(db, companyId, templateId);
	const counts = countsResult.success ? countsResult.data : {
		total: 0,
		draft: 0,
		published: 0,
		archived: 0,
		deprecated: 0
	};
	const latestResult = await getLatestPublishedVersion(db, companyId, templateId);
	const latestPublished = latestResult.success ? latestResult.data : null;
	function statusBadge(status) {
		switch (status) {
			case "published": return "bg-success/10 text-success border-success/30";
			case "draft": return "bg-primary/10 text-primary border-primary/30";
			case "archived": return "bg-warning/10 text-warning border-warning/30";
			case "deprecated": return "bg-danger/10 text-danger border-danger/30";
			default: return "bg-surface-elevated text-text-muted border-border";
		}
	}
	function statusLabel(status) {
		return status.charAt(0).toUpperCase() + status.slice(1);
	}
	function formatDate(dateStr) {
		if (!dateStr) return "—";
		try {
			return new Date(dateStr).toLocaleDateString("en-IN", {
				day: "numeric",
				month: "short",
				year: "numeric",
				hour: "2-digit",
				minute: "2-digit"
			});
		} catch {
			return dateStr;
		}
	}
	const inputClass = "w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary";
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": `Versions — ${template.template_name}`,
		"user": user
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="max-w-5xl space-y-6"><!-- Header --><div><a href="/workspace/settings/project-templates/" class="text-sm text-text-muted hover:text-primary transition-colors">← Back to Project Templates</a><h1 class="heading-1-workspace mt-2">Template Versions</h1><p class="text-text-muted text-sm mt-1">Template: <span class="font-medium text-text">${template.template_name}</span><span class="text-text-muted ml-2">(${template.template_code})</span></p></div><!-- Flash Messages -->${success && renderTemplate`<div class="p-3 bg-success/10 border border-success/30 rounded-lg text-sm text-success">${success}</div>`}${error && renderTemplate`<div class="p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger">${error}</div>`}<!-- Status Summary Cards --><div class="grid grid-cols-2 sm:grid-cols-5 gap-3"><div class="bg-surface-card border border-border rounded-lg p-3 text-center"><div class="text-lg font-semibold text-text">${counts.total}</div><div class="text-xs text-text-muted">Total</div></div><div class="bg-surface-card border border-primary/30 rounded-lg p-3 text-center"><div class="text-lg font-semibold text-primary">${counts.draft}</div><div class="text-xs text-text-muted">Draft</div></div><div class="bg-surface-card border border-success/30 rounded-lg p-3 text-center"><div class="text-lg font-semibold text-success">${counts.published}</div><div class="text-xs text-text-muted">Published</div></div><div class="bg-surface-card border border-warning/30 rounded-lg p-3 text-center"><div class="text-lg font-semibold text-warning">${counts.archived}</div><div class="text-xs text-text-muted">Archived</div></div><div class="bg-surface-card border border-danger/30 rounded-lg p-3 text-center"><div class="text-lg font-semibold text-danger">${counts.deprecated}</div><div class="text-xs text-text-muted">Deprecated</div></div></div><!-- Latest Published Indicator -->${latestPublished && renderTemplate`<div class="bg-success/5 border border-success/20 rounded-lg p-4 flex items-center justify-between"><div><span class="text-sm font-medium text-success">Current Published Version:</span><span class="text-sm text-text ml-2">v${latestPublished.version_number}</span>${latestPublished.published_at && renderTemplate`<span class="text-xs text-text-muted ml-2">published ${formatDate(latestPublished.published_at)}</span>`}</div><span${addAttribute(`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border ${statusBadge("published")}`, "class")}>Published</span></div>`}<!-- Create New Version Form --><details class="bg-surface-card border border-border rounded-xl overflow-hidden"><summary class="px-4 py-3 cursor-pointer text-sm font-medium text-text hover:bg-surface-elevated transition-colors">+ Create New Version</summary><div class="px-4 pb-4 border-t border-border pt-3"><form method="POST" class="space-y-3"><input type="hidden" name="action" value="create_version"><input type="hidden" name="source_template_id"${addAttribute(templateId, "value")}><div><label class="block text-xs text-text-muted mb-1">Source Version</label><select name="source_template_id"${addAttribute(inputClass, "class")}>${versions.map((v) => renderTemplate`<option${addAttribute(v.id, "value")}${addAttribute(v.id === templateId, "selected")}>v${v.version_number} — ${statusLabel(v.version_status)} ${v.id === latestPublished?.id ? "(current)" : ""}</option>`)}</select><p class="text-xs text-text-muted mt-1">Select which version to copy from.</p></div><div><label class="block text-xs text-text-muted mb-1">Version Notes (optional)</label><textarea name="version_notes" rows="2"${addAttribute(inputClass, "class")} placeholder="What changes are planned for this version?"></textarea></div><button type="submit" class="px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary-hover transition-colors">Create Draft Version</button></form></div></details><!-- Compare Versions Form --><details class="bg-surface-card border border-border rounded-xl overflow-hidden"${addAttribute(!!compareResult, "open")}><summary class="px-4 py-3 cursor-pointer text-sm font-medium text-text hover:bg-surface-elevated transition-colors">🔍 Compare Versions</summary><div class="px-4 pb-4 border-t border-border pt-3"><form method="POST" class="flex flex-col sm:flex-row gap-3 items-end"><input type="hidden" name="action" value="compare"><div class="flex-1"><label class="block text-xs text-text-muted mb-1">Version A</label><select name="version_a_id"${addAttribute(inputClass, "class")}><option value="">Select version...</option>${versions.map((v) => renderTemplate`<option${addAttribute(v.id, "value")}>v${v.version_number} — ${statusLabel(v.version_status)}</option>`)}</select></div><div class="flex-1"><label class="block text-xs text-text-muted mb-1">Version B</label><select name="version_b_id"${addAttribute(inputClass, "class")}><option value="">Select version...</option>${versions.map((v) => renderTemplate`<option${addAttribute(v.id, "value")}>v${v.version_number} — ${statusLabel(v.version_status)}</option>`)}</select></div><button type="submit" class="px-4 py-2 bg-surface-elevated border border-border rounded-lg text-sm font-medium hover:bg-surface transition-colors">Compare</button></form><!-- Comparison Results -->${compareResult && renderTemplate`<div class="mt-4 space-y-3"><h3 class="text-sm font-medium text-text">Comparison: v${compareResult.version_a.version_number} vs v${compareResult.version_b.version_number}</h3>${compareResult.differences.length === 0 ? renderTemplate`<p class="text-sm text-text-muted">No differences found between these versions.</p>` : renderTemplate`<div class="border border-border rounded-lg overflow-hidden"><table class="w-full text-sm"><thead class="bg-surface text-text-muted text-xs uppercase"><tr><th class="px-4 py-2 text-left">Field</th><th class="px-4 py-2 text-left">Change</th><th class="px-4 py-2 text-left">v${compareResult.version_a.version_number}</th><th class="px-4 py-2 text-left">v${compareResult.version_b.version_number}</th></tr></thead><tbody class="divide-y divide-border">${compareResult.differences.map((diff) => renderTemplate`<tr class="hover:bg-surface"><td class="px-4 py-2 font-mono text-xs">${diff.field}</td><td class="px-4 py-2"><span${addAttribute(["inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium", diff.type === "added" ? "bg-success/10 text-success" : diff.type === "removed" ? "bg-danger/10 text-danger" : "bg-warning/10 text-warning"], "class:list")}>${diff.type}</span></td><td class="px-4 py-2 text-xs text-text-muted max-w-[200px] truncate">${diff.old_value !== void 0 ? typeof diff.old_value === "object" ? JSON.stringify(diff.old_value) : String(diff.old_value ?? "—") : "—"}</td><td class="px-4 py-2 text-xs text-text-muted max-w-[200px] truncate">${diff.new_value !== void 0 ? typeof diff.new_value === "object" ? JSON.stringify(diff.new_value) : String(diff.new_value ?? "—") : "—"}</td></tr>`)}</tbody></table></div>`}</div>`}</div></details><!-- Version History Table --><div class="bg-surface-card border border-border rounded-xl overflow-hidden"><div class="px-4 py-3 border-b border-border"><h2 class="text-sm font-medium text-text">Version History</h2></div>${versions.length === 0 ? renderTemplate`<div class="p-8 text-center text-text-muted text-sm">No versions found.</div>` : renderTemplate`<div class="overflow-x-auto"><table class="w-full text-sm"><thead class="bg-surface text-text-muted text-xs uppercase"><tr><th class="px-4 py-3 text-left">Version</th><th class="px-4 py-3 text-left">Status</th><th class="px-4 py-3 text-left">Notes</th><th class="px-4 py-3 text-left">Created</th><th class="px-4 py-3 text-left">Published</th><th class="px-4 py-3 text-right">Actions</th></tr></thead><tbody class="divide-y divide-border">${versions.map((v) => renderTemplate`<tr class="hover:bg-surface group"><td class="px-4 py-3"><span class="font-medium text-text">v${v.version_number}</span>${v.id === latestPublished?.id && renderTemplate`<span class="ml-2 text-xs text-success font-medium">● current</span>`}</td><td class="px-4 py-3"><span${addAttribute(`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border ${statusBadge(v.version_status)}`, "class")}>${statusLabel(v.version_status)}</span></td><td class="px-4 py-3 max-w-[200px]"><span class="text-text-muted text-xs truncate block">${v.version_notes || "—"}</span></td><td class="px-4 py-3 text-xs text-text-muted">${formatDate(v.created_at)}</td><td class="px-4 py-3 text-xs text-text-muted">${formatDate(v.published_at)}</td><td class="px-4 py-3 text-right"><div class="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">${v.version_status === "draft" && renderTemplate`<form method="POST" class="inline"><input type="hidden" name="action" value="publish"><input type="hidden" name="version_id"${addAttribute(v.id, "value")}><button type="submit" class="px-2 py-1 text-xs bg-success/10 text-success border border-success/30 rounded hover:bg-success/20 transition-colors" title="Publish this version">Publish</button></form>`}${(v.version_status === "draft" || v.version_status === "published") && renderTemplate`<form method="POST" class="inline"><input type="hidden" name="action" value="archive"><input type="hidden" name="version_id"${addAttribute(v.id, "value")}><button type="submit" class="px-2 py-1 text-xs bg-warning/10 text-warning border border-warning/30 rounded hover:bg-warning/20 transition-colors" title="Archive this version">Archive</button></form>`}${v.version_status === "published" && renderTemplate`<form method="POST" class="inline"><input type="hidden" name="action" value="deprecate"><input type="hidden" name="version_id"${addAttribute(v.id, "value")}><button type="submit" class="px-2 py-1 text-xs bg-danger/10 text-danger border border-danger/30 rounded hover:bg-danger/20 transition-colors" title="Deprecate this version">Deprecate</button></form>`}${v.version_status === "archived" && renderTemplate`<form method="POST" class="inline"><input type="hidden" name="action" value="restore"><input type="hidden" name="version_id"${addAttribute(v.id, "value")}><button type="submit" class="px-2 py-1 text-xs bg-primary/10 text-primary border border-primary/30 rounded hover:bg-primary/20 transition-colors" title="Restore to draft">Restore</button></form>`}<a${addAttribute(`/workspace/settings/project-template-milestones/?template_id=${v.id}`, "href")} class="px-2 py-1 text-xs bg-surface-elevated text-text-muted border border-border rounded hover:text-text hover:bg-surface transition-colors" title="View milestones">Milestones</a></div></td></tr>`)}</tbody></table></div>`}</div><!-- Help Text --><div class="text-xs text-text-muted bg-surface-card border border-border rounded-lg p-4 space-y-1"><p><strong>Versioning Rules:</strong></p><ul class="list-disc list-inside space-y-0.5"><li>Only one <span class="text-success font-medium">Published</span> version per template family at a time.</li><li>Publishing a new version automatically archives the previous published version.</li><li><span class="text-success font-medium">Published</span> versions are immutable — they cannot be edited.</li><li>Projects always reference the exact version they were created from.</li><li><span class="text-warning font-medium">Archived</span> versions can be restored to <span class="text-primary font-medium">Draft</span>.</li><li><span class="text-danger font-medium">Deprecated</span> versions are permanent — they cannot be restored.</li><li>Future projects use the newest Published version. Existing projects are never affected.</li></ul></div></div>` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/settings/project-template-versions.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/settings/project-template-versions.astro";
var $$url = "/workspace/settings/project-template-versions/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/settings/project-template-versions@_@astro
var page = () => project_template_versions_exports;
//#endregion
export { page };
