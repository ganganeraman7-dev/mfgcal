globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, a as Fragment, d as renderTemplate, h as maybeRenderHead, i as renderComponent, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { c as isOwnerOrAdmin } from "./rbac_3zVccNoL.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_ByB2aCmk.mjs";
import { n as getClientIp } from "./audit_BpYC0cKo.mjs";
import { a as validateTemplate, i as getValidationSummary, t as generateTemplatePreview } from "./preview-engine_QXAb02Ao.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/settings/project-template-validation.astro
var project_template_validation_exports = /* @__PURE__ */ __exportAll({
	default: () => $$ProjectTemplateValidation,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
createAstro("https://mfgcal.com");
var $$ProjectTemplateValidation = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$ProjectTemplateValidation;
	const user = Astro.locals.user;
	if (!isOwnerOrAdmin(user.access_type || user.role)) return Astro.redirect("/workspace/403/");
	const db = env.DB;
	const companyId = user.company_id;
	const templateId = Astro.url.searchParams.get("template_id") || "";
	let validationResult = null;
	let previewResult = null;
	let error = "";
	let activeTab = "validation";
	let templateName = "";
	let templateCode = "";
	if (templateId) {
		const t = await db.prepare(`SELECT template_name, template_code FROM project_templates WHERE id = ? AND company_id = ?`).bind(templateId, companyId).first();
		if (t) {
			templateName = t.template_name;
			templateCode = t.template_code;
		} else error = "Template not found.";
	}
	if (Astro.request.method === "POST" && templateId && !error) {
		const action = (await Astro.request.formData()).get("action")?.toString();
		const ip = getClientIp(Astro.request);
		if (action === "validate") {
			activeTab = "validation";
			const result = await validateTemplate(db, companyId, templateId, user.id, user.email, ip);
			if (result.success && result.data) validationResult = result.data;
			else error = result.error || "Validation failed.";
		}
		if (action === "preview") {
			activeTab = "preview";
			const result = await generateTemplatePreview(db, companyId, templateId, user.id, user.email, ip);
			if (result.success && result.data) {
				previewResult = result.data;
				validationResult = result.data.validation;
			} else error = result.error || "Preview generation failed.";
		}
	}
	if (!validationResult && !previewResult && templateId && !error) {
		const result = await getValidationSummary(db, companyId, templateId);
		if (result.success && result.data) validationResult = result.data;
	}
	function scoreColor(score) {
		if (score >= 80) return "text-success";
		if (score >= 50) return "text-warning";
		return "text-danger";
	}
	function scoreBgColor(score) {
		if (score >= 80) return "bg-success/10 border-success/30";
		if (score >= 50) return "bg-warning/10 border-warning/30";
		return "bg-danger/10 border-danger/30";
	}
	function statusIcon(status) {
		if (status === "ready") return "🟢";
		if (status === "ready_with_warnings") return "🟡";
		return "🔴";
	}
	function statusLabel(status) {
		if (status === "ready") return "Ready";
		if (status === "ready_with_warnings") return "Ready with warnings";
		return "Cannot publish";
	}
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": "Template Validation & Preview",
		"user": user
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="max-w-5xl space-y-6"><!-- Header --><div><div class="flex items-center gap-2 text-sm text-text-muted"><a href="/workspace/settings/" class="hover:text-primary transition-colors">Settings</a><span>→</span><a href="/workspace/settings/project-templates/" class="hover:text-primary transition-colors">Project Templates</a><span>→</span><span>Validation & Preview</span></div><h1 class="heading-1-workspace mt-2">Template Validation & Preview</h1>${templateId && templateName && renderTemplate`<p class="text-text-muted text-sm mt-1">Validating: <span class="font-mono text-xs bg-surface-elevated px-1.5 py-0.5 rounded">${templateCode}</span><span class="font-medium text-text ml-1">${templateName}</span></p>`}</div><!-- Error Message -->${error && renderTemplate`<div class="p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger">${error}</div>`}<!-- No template selected -->${!templateId && renderTemplate`<div class="p-6 bg-surface-card border border-border rounded-xl text-center"><p class="text-text-muted">No template selected. Please select a template from the<a href="/workspace/settings/project-templates/" class="text-primary hover:underline">Project Templates</a> page.</p></div>`}${templateId && !error && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`<!-- Action Buttons --><div class="flex gap-3"><form method="POST"><input type="hidden" name="action" value="validate"><button type="submit" class="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors flex items-center gap-2"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>Validate Template</button></form><form method="POST"><input type="hidden" name="action" value="preview"><button type="submit" class="px-5 py-2.5 border border-primary text-primary hover:bg-primary/10 rounded-lg text-sm font-medium transition-colors flex items-center gap-2"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path><path d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path></svg>Preview Template</button></form></div><!-- Validation Score Card -->${validationResult && renderTemplate`<div${addAttribute(`p-4 border rounded-xl flex items-center justify-between ${scoreBgColor(validationResult.validation_score)}`, "class")}><div class="flex items-center gap-4"><div${addAttribute(`text-3xl font-bold ${scoreColor(validationResult.validation_score)}`, "class")}>${validationResult.validation_score}</div><div><div class="text-sm font-medium">Validation Score</div><div class="text-xs text-text-muted">${validationResult.total_errors} error${validationResult.total_errors !== 1 ? "s" : ""} · ${validationResult.total_warnings} warning${validationResult.total_warnings !== 1 ? "s" : ""} · ${validationResult.total_info} info</div></div></div><div class="flex items-center gap-4"><div class="text-right"><div class="text-xs text-text-muted">Ready for Publish</div><div${addAttribute(`text-sm font-medium ${validationResult.ready_for_publish ? "text-success" : "text-text-muted"}`, "class")}>${validationResult.ready_for_publish ? "✓ Yes" : "✗ No"}</div></div><div class="text-right"><div class="text-xs text-text-muted">Ready for Projects</div><div${addAttribute(`text-sm font-medium ${validationResult.ready_for_project_generation ? "text-success" : "text-text-muted"}`, "class")}>${validationResult.ready_for_project_generation ? "✓ Yes" : "✗ No"}</div></div></div></div>`}<!-- Tab Navigation --><div class="flex gap-1 border-b border-border"><button${addAttribute(["px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors", activeTab === "validation" ? "border-primary text-primary" : "border-transparent text-text-muted hover:text-text"], "class:list")} onclick="document.getElementById('tab-validation').classList.remove('hidden'); document.getElementById('tab-preview').classList.add('hidden');">Validation</button><button${addAttribute(["px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors", activeTab === "preview" ? "border-primary text-primary" : "border-transparent text-text-muted hover:text-text"], "class:list")} onclick="document.getElementById('tab-preview').classList.remove('hidden'); document.getElementById('tab-validation').classList.add('hidden');">Preview</button></div><!-- Validation Panel --><div id="tab-validation"${addAttribute([activeTab === "validation" ? "" : "hidden"], "class:list")}>${validationResult && validationResult.items.length > 0 ? renderTemplate`<div class="space-y-3"><!-- Errors -->${validationResult.items.filter((i) => i.level === "error").length > 0 && renderTemplate`<div class="bg-surface-card border border-border rounded-xl overflow-hidden"><div class="px-4 py-3 bg-danger/5 border-b border-danger/20"><h3 class="text-sm font-semibold text-danger">❌ Errors (${validationResult.items.filter((i) => i.level === "error").length})</h3></div><div class="divide-y divide-border">${validationResult.items.filter((i) => i.level === "error").map((item) => renderTemplate`<div class="px-4 py-3 flex items-start gap-3"><span class="text-danger text-xs font-mono mt-0.5 shrink-0 bg-danger/10 px-1.5 py-0.5 rounded">${item.category}</span><div class="flex-1 min-w-0"><div class="text-sm">${item.message}</div>${item.field && renderTemplate`<div class="text-xs text-text-muted mt-0.5">Field: ${item.field}</div>`}</div><span class="text-xs text-text-muted font-mono shrink-0">${item.code}</span></div>`)}</div></div>`}<!-- Warnings -->${validationResult.items.filter((i) => i.level === "warning").length > 0 && renderTemplate`<div class="bg-surface-card border border-border rounded-xl overflow-hidden"><div class="px-4 py-3 bg-warning/5 border-b border-warning/20"><h3 class="text-sm font-semibold text-warning">⚠️ Warnings (${validationResult.items.filter((i) => i.level === "warning").length})</h3></div><div class="divide-y divide-border">${validationResult.items.filter((i) => i.level === "warning").map((item) => renderTemplate`<div class="px-4 py-3 flex items-start gap-3"><span class="text-warning text-xs font-mono mt-0.5 shrink-0 bg-warning/10 px-1.5 py-0.5 rounded">${item.category}</span><div class="flex-1 min-w-0"><div class="text-sm">${item.message}</div>${item.field && renderTemplate`<div class="text-xs text-text-muted mt-0.5">Field: ${item.field}</div>`}</div><span class="text-xs text-text-muted font-mono shrink-0">${item.code}</span></div>`)}</div></div>`}<!-- Info -->${validationResult.items.filter((i) => i.level === "info").length > 0 && renderTemplate`<div class="bg-surface-card border border-border rounded-xl overflow-hidden"><div class="px-4 py-3 bg-info/5 border-b border-info/20"><h3 class="text-sm font-semibold text-info">ℹ️ Information (${validationResult.items.filter((i) => i.level === "info").length})</h3></div><div class="divide-y divide-border">${validationResult.items.filter((i) => i.level === "info").map((item) => renderTemplate`<div class="px-4 py-3 flex items-start gap-3"><span class="text-info text-xs font-mono mt-0.5 shrink-0 bg-info/10 px-1.5 py-0.5 rounded">${item.category}</span><div class="flex-1 min-w-0"><div class="text-sm">${item.message}</div>${item.field && renderTemplate`<div class="text-xs text-text-muted mt-0.5">Field: ${item.field}</div>`}</div><span class="text-xs text-text-muted font-mono shrink-0">${item.code}</span></div>`)}</div></div>`}</div>` : validationResult ? renderTemplate`<div class="p-6 bg-surface-card border border-border rounded-xl text-center"><div class="text-3xl mb-2">✅</div><p class="text-sm text-text-muted">No validation issues found. Template is configured correctly.</p></div>` : renderTemplate`<div class="p-6 bg-surface-card border border-border rounded-xl text-center"><p class="text-sm text-text-muted">Click "Validate Template" to check for issues.</p></div>`}</div><!-- Preview Panel --><div id="tab-preview"${addAttribute([activeTab === "preview" ? "" : "hidden"], "class:list")}>${previewResult ? renderTemplate`<div class="space-y-4"><!-- Preview Status --><div class="p-4 bg-surface-card border border-border rounded-xl flex items-center justify-between"><div class="flex items-center gap-3"><span class="text-2xl">${statusIcon(previewResult.preview_status)}</span><div><div class="text-sm font-semibold">${statusLabel(previewResult.preview_status)}</div><div class="text-xs text-text-muted">Version ${previewResult.version_number || "—"} · ${previewResult.version_status || "unknown"}${previewResult.is_default && renderTemplate`<span class="ml-2 text-primary">★ Default</span>`}</div></div></div><div class="text-right text-xs text-text-muted">Generated: ${new Date(previewResult.generated_at).toLocaleString("en-IN")}</div></div><!-- Summary Statistics --><div class="grid grid-cols-2 sm:grid-cols-4 gap-3"><div class="p-3 bg-surface-card border border-border rounded-xl text-center"><div class="text-2xl font-bold text-primary">${previewResult.summary.total_milestones}</div><div class="text-xs text-text-muted mt-1">Total Milestones</div></div><div class="p-3 bg-surface-card border border-border rounded-xl text-center"><div class="text-2xl font-bold text-text">${previewResult.summary.total_estimated_duration_days}</div><div class="text-xs text-text-muted mt-1">Total Duration (days)</div></div><div class="p-3 bg-surface-card border border-border rounded-xl text-center"><div class="text-2xl font-bold text-success">${previewResult.summary.required_milestones}</div><div class="text-xs text-text-muted mt-1">Required</div></div><div class="p-3 bg-surface-card border border-border rounded-xl text-center"><div class="text-2xl font-bold text-text-muted">${previewResult.summary.optional_milestones}</div><div class="text-xs text-text-muted mt-1">Optional</div></div></div><!-- Additional Info --><div class="grid sm:grid-cols-3 gap-3"><div class="p-3 bg-surface-card border border-border rounded-xl"><div class="text-xs text-text-muted uppercase tracking-wide mb-1">RFQ Mapping</div><div class="text-sm font-medium">${previewResult.summary.has_rfq_mapping ? `${previewResult.summary.rfq_mapping_count} mapping(s)` : "Not mapped"}</div></div><div class="p-3 bg-surface-card border border-border rounded-xl"><div class="text-xs text-text-muted uppercase tracking-wide mb-1">Published Version</div><div class="text-sm font-medium">${previewResult.summary.current_published_version ? `v${previewResult.summary.current_published_version}` : "None"}</div></div><div class="p-3 bg-surface-card border border-border rounded-xl"><div class="text-xs text-text-muted uppercase tracking-wide mb-1">Categories</div><div class="text-sm font-medium">${previewResult.summary.categories.length > 0 ? previewResult.summary.categories.join(", ") : "None defined"}</div></div></div><!-- Milestone List --><div class="bg-surface-card border border-border rounded-xl overflow-hidden"><div class="px-4 py-3 bg-surface border-b border-border"><h3 class="text-sm font-semibold">Milestones (Execution Order)</h3></div>${previewResult.milestones.length > 0 ? renderTemplate`<div class="overflow-x-auto"><table class="w-full text-sm"><thead class="bg-surface text-text-muted text-xs uppercase"><tr><th class="px-4 py-2 text-left">#</th><th class="px-4 py-2 text-left">Code</th><th class="px-4 py-2 text-left">Name</th><th class="px-4 py-2 text-left">Category</th><th class="px-4 py-2 text-left">Duration</th><th class="px-4 py-2 text-left">Required</th></tr></thead><tbody class="divide-y divide-border">${previewResult.milestones.map((m, idx) => renderTemplate`<tr class="hover:bg-surface"><td class="px-4 py-2 text-text-muted font-mono text-xs">${m.sequence_no}</td><td class="px-4 py-2 font-mono text-xs text-text-muted">${m.milestone_code}</td><td class="px-4 py-2 font-medium">${m.milestone_name}</td><td class="px-4 py-2 text-text-muted text-xs">${m.category || "—"}</td><td class="px-4 py-2 text-text-muted text-xs">${m.estimated_duration_days ? `${m.estimated_duration_days} day${m.estimated_duration_days !== 1 ? "s" : ""}` : "—"}</td><td class="px-4 py-2">${m.is_required ? renderTemplate`<span class="text-xs px-2 py-0.5 bg-success/10 text-success rounded-full">Required</span>` : renderTemplate`<span class="text-xs text-text-muted">Optional</span>`}</td></tr>`)}</tbody></table></div>` : renderTemplate`<div class="p-6 text-center text-sm text-text-muted">No active milestones found. Add milestones to the template.</div>`}</div></div>` : renderTemplate`<div class="p-6 bg-surface-card border border-border rounded-xl text-center"><p class="text-sm text-text-muted">Click "Preview Template" to generate a project preview.</p></div>`}</div><!-- Quick Links --><div class="flex gap-3 pt-2"><a${addAttribute(`/workspace/settings/project-template-milestones/?template_id=${templateId}`, "href")} class="text-sm text-text-muted hover:text-primary transition-colors">→ Manage Milestones</a><a${addAttribute(`/workspace/settings/project-template-versions/?template_id=${templateId}`, "href")} class="text-sm text-text-muted hover:text-primary transition-colors">→ Version History</a><a href="/workspace/settings/rfq-project-mapping/" class="text-sm text-text-muted hover:text-primary transition-colors">→ RFQ Mappings</a></div>` })}`}</div>` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/settings/project-template-validation.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/settings/project-template-validation.astro";
var $$url = "/workspace/settings/project-template-validation/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/settings/project-template-validation@_@astro
var page = () => project_template_validation_exports;
//#endregion
export { page };
