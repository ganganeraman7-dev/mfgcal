globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, d as renderTemplate, h as maybeRenderHead, i as renderComponent, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { c as isOwnerOrAdmin } from "./rbac_DWywGumT.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_mA29_NsY.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/settings/departments.astro
var departments_exports = /* @__PURE__ */ __exportAll({
	default: () => $$Departments,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
createAstro("https://mfgcal.com");
var $$Departments = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Departments;
	const user = Astro.locals.user;
	if (!isOwnerOrAdmin(user.role)) return Astro.redirect("/workspace/403/");
	const db = env.DB;
	let success = "";
	let error = "";
	const RESPONSIBILITIES = [
		{
			code: "intake",
			label: "Intake",
			description: "Creates RFQs, owns customer relationship (e.g., Business Development, Sales)"
		},
		{
			code: "technical",
			label: "Technical Coordination",
			description: "Coordinates reviews, checks feasibility (e.g., Product Development, Design)"
		},
		{
			code: "reviewer",
			label: "Department Reviewer",
			description: "Parallel review — provides input on their specialty (e.g., Manufacturing Eng, Material, Quality)"
		},
		{
			code: "pricing",
			label: "Pricing / Costing",
			description: "Prepares quotation and cost estimates (e.g., Customer Pricing, Commercial)"
		},
		{
			code: "approval",
			label: "Approval",
			description: "Final management sign-off (e.g., Management, Director)"
		}
	];
	if (Astro.request.method === "POST") {
		const form = await Astro.request.formData();
		const action = form.get("action")?.toString();
		if (action === "create_department") {
			const name = form.get("department_name")?.toString().trim();
			const code = form.get("department_code")?.toString().trim().toUpperCase().replace(/\s+/g, "_");
			const responsibility = form.get("responsibility")?.toString() || "reviewer";
			const sortOrder = parseInt(form.get("sort_order")?.toString() || "99");
			const slaDays = parseInt(form.get("default_sla_days")?.toString() || "5");
			const managerId = form.get("manager_id")?.toString().trim() || null;
			if (!name || !code) error = "Department name and code are required.";
			else {
				if (managerId) {
					if (!await db.prepare("SELECT id FROM users WHERE id = ? AND company_id = ? AND status = 'active'").bind(managerId, user.company_id).first()) error = "Selected manager is not a valid active user in your company.";
				}
				if (!error) if (await db.prepare("SELECT id FROM departments WHERE company_id = ? AND department_code = ?").bind(user.company_id, code).first()) error = `Department code "${code}" already exists.`;
				else {
					await db.prepare("INSERT INTO departments (id, company_id, department_code, department_name, responsibility, default_sla_days, sort_order, manager_id, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)").bind(crypto.randomUUID(), user.company_id, code, name, responsibility, slaDays, sortOrder, managerId).run();
					success = `Department "${name}" created.`;
				}
			}
		}
		if (action === "update_department") {
			const deptId = form.get("department_id")?.toString();
			const name = form.get("department_name")?.toString().trim();
			const responsibility = form.get("responsibility")?.toString();
			const sortOrder = parseInt(form.get("sort_order")?.toString() || "99");
			const slaDays = parseInt(form.get("default_sla_days")?.toString() || "5");
			const managerRaw = form.get("manager_id")?.toString().trim();
			const managerId = managerRaw === "" ? null : managerRaw || void 0;
			if (deptId && name) {
				if (managerId) {
					if (!await db.prepare("SELECT id FROM users WHERE id = ? AND company_id = ? AND status = 'active'").bind(managerId, user.company_id).first()) error = "Selected manager is not a valid active user in your company.";
				}
				if (!error) {
					if (managerId !== void 0) await db.prepare("UPDATE departments SET department_name = ?, responsibility = ?, default_sla_days = ?, sort_order = ?, manager_id = ? WHERE id = ? AND company_id = ?").bind(name, responsibility, slaDays, sortOrder, managerId, deptId, user.company_id).run();
					else await db.prepare("UPDATE departments SET department_name = ?, responsibility = ?, default_sla_days = ?, sort_order = ? WHERE id = ? AND company_id = ?").bind(name, responsibility, slaDays, sortOrder, deptId, user.company_id).run();
					success = `Department "${name}" updated.`;
				}
			}
		}
		if (action === "archive_department") {
			const deptId = form.get("department_id")?.toString();
			if (deptId) {
				await db.prepare("UPDATE departments SET is_active = 0 WHERE id = ? AND company_id = ?").bind(deptId, user.company_id).run();
				success = "Department archived.";
			}
		}
		if (action === "restore_department") {
			const deptId = form.get("department_id")?.toString();
			if (deptId) {
				await db.prepare("UPDATE departments SET is_active = 1 WHERE id = ? AND company_id = ?").bind(deptId, user.company_id).run();
				success = "Department restored.";
			}
		}
		if (success) return Astro.redirect("/workspace/settings/departments?success=" + encodeURIComponent(success));
		if (error) return Astro.redirect("/workspace/settings/departments?error=" + encodeURIComponent(error));
	}
	const successMsg = Astro.url.searchParams.get("success") || "";
	const errorMsg = Astro.url.searchParams.get("error") || "";
	const activeDepts = (await db.prepare("SELECT * FROM departments WHERE company_id = ? AND is_active = 1 ORDER BY sort_order, department_name").bind(user.company_id).all()).results || [];
	const archivedDepts = (await db.prepare("SELECT * FROM departments WHERE company_id = ? AND is_active = 0 ORDER BY department_name").bind(user.company_id).all()).results || [];
	let companyUsers = [];
	try {
		companyUsers = (await db.prepare("SELECT id, name, email FROM users WHERE company_id = ? AND (status IS NULL OR status = 'active') ORDER BY name").bind(user.company_id).all()).results || [];
	} catch {}
	const userNameById = {};
	for (const u of companyUsers) userNameById[u.id] = u.name || u.email;
	const inputClass = "w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary";
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": "Departments",
		"user": user
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="max-w-3xl space-y-6"><div><a href="/workspace/settings/" class="text-sm text-text-muted hover:text-primary transition-colors">← Back to Settings</a><h1 class="heading-1-workspace mt-2">Departments</h1><p class="text-text-muted text-sm mt-1">Define your company's departments and their workflow responsibilities. These are used in Workflow Templates, Team Management, and Project Team Mapping.</p></div>${successMsg && renderTemplate`<div class="p-3 bg-success/10 border border-success/30 rounded-lg text-sm text-success">${successMsg}</div>`}${errorMsg && renderTemplate`<div class="p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger">${errorMsg}</div>`}<!-- Responsibility Guide --><div class="bg-surface-card border border-border rounded-xl p-5"><h3 class="text-sm font-semibold mb-3">Workflow Responsibilities</h3><p class="text-xs text-text-muted mb-3">Each department has a responsibility that determines its role in the RFQ workflow pipeline:</p><div class="grid gap-2">${RESPONSIBILITIES.map((r) => renderTemplate`<div class="flex items-start gap-3 text-xs"><span${addAttribute(`shrink-0 px-2 py-0.5 rounded font-medium ${r.code === "intake" ? "bg-blue-500/10 text-blue-400" : r.code === "technical" ? "bg-purple-500/10 text-purple-400" : r.code === "reviewer" ? "bg-amber-500/10 text-amber-400" : r.code === "pricing" ? "bg-emerald-500/10 text-emerald-400" : "bg-red-500/10 text-red-400"}`, "class")}>${r.label}</span><span class="text-text-muted">${r.description}</span></div>`)}</div></div><!-- Active Departments --><div class="bg-surface-card border border-border rounded-xl overflow-hidden"><div class="px-5 py-4 border-b border-border flex items-center justify-between"><h3 class="text-sm font-semibold">Active Departments (${activeDepts.length})</h3></div>${activeDepts.length > 0 ? renderTemplate`<div class="overflow-x-auto"><table class="w-full text-sm"><thead class="bg-surface-elevated border-b border-border"><tr><th class="text-left px-4 py-2 font-medium text-text-muted text-xs">Order</th><th class="text-left px-4 py-2 font-medium text-text-muted text-xs">Department</th><th class="text-left px-4 py-2 font-medium text-text-muted text-xs">Code</th><th class="text-left px-4 py-2 font-medium text-text-muted text-xs">Manager</th><th class="text-left px-4 py-2 font-medium text-text-muted text-xs">Responsibility</th><th class="text-left px-4 py-2 font-medium text-text-muted text-xs">SLA</th><th class="text-right px-4 py-2 font-medium text-text-muted text-xs">Actions</th></tr></thead><tbody class="divide-y divide-border">${activeDepts.map((d) => renderTemplate`<tr class="hover:bg-surface-elevated/50 group"><td class="px-4 py-2.5 text-xs text-text-muted">${d.sort_order}</td><td class="px-4 py-2.5 font-medium">${d.department_name}</td><td class="px-4 py-2.5 text-xs font-mono text-text-muted">${d.department_code}</td><td class="px-4 py-2.5 text-xs">${d.manager_id ? renderTemplate`<span class="text-text-primary">${userNameById[d.manager_id] || "—"}</span>` : renderTemplate`<span class="text-text-muted italic">Not set</span>`}</td><td class="px-4 py-2.5"><span${addAttribute(`text-xs px-2 py-0.5 rounded ${d.responsibility === "intake" ? "bg-blue-500/10 text-blue-400" : d.responsibility === "technical" ? "bg-purple-500/10 text-purple-400" : d.responsibility === "reviewer" ? "bg-amber-500/10 text-amber-400" : d.responsibility === "pricing" ? "bg-emerald-500/10 text-emerald-400" : d.responsibility === "approval" ? "bg-red-500/10 text-red-400" : "bg-surface-elevated text-text-muted"}`, "class")}>${d.responsibility || "reviewer"}</span></td><td class="px-4 py-2.5 text-xs text-text-muted">${d.default_sla_days}d</td><td class="px-4 py-2.5 text-right"><div class="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity"><button type="button"${addAttribute(JSON.stringify(d), "data-edit-dept")} class="edit-dept-btn px-2 py-1 text-xs border border-border rounded hover:bg-surface-elevated">Edit</button><form method="POST" onsubmit="return confirm('Archive this department?')"><input type="hidden" name="action" value="archive_department"><input type="hidden" name="department_id"${addAttribute(d.id, "value")}><button class="px-2 py-1 text-xs border border-danger/40 text-danger rounded hover:bg-danger/10">Archive</button></form></div></td></tr>`)}</tbody></table></div>` : renderTemplate`<div class="px-5 py-8 text-center text-text-muted text-sm">No departments configured. Add your first department below.</div>`}</div><!-- Add / Edit Department --><div class="bg-surface-card border border-border rounded-xl p-5" id="dept-form-section"><h3 class="text-sm font-semibold mb-4" id="form-title">Add New Department</h3><form method="POST" id="dept-form" class="space-y-4"><input type="hidden" name="action" value="create_department" id="form-action"><input type="hidden" name="department_id" value="" id="form-dept-id"><div class="grid sm:grid-cols-2 gap-4"><div><label class="block text-xs font-medium text-text-muted mb-1">Department Name *</label><input type="text" name="department_name" id="input-name" required placeholder="e.g., Quality, Design, Commercial"${addAttribute(inputClass, "class")}></div><div><label class="block text-xs font-medium text-text-muted mb-1">Code * <span class="text-text-muted">(auto-generated, uppercase)</span></label><input type="text" name="department_code" id="input-code" required placeholder="e.g., QUALITY"${addAttribute("w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary uppercase font-mono", "class")}></div></div><div class="grid sm:grid-cols-3 gap-4"><div><label class="block text-xs font-medium text-text-muted mb-1">Responsibility *</label><select name="responsibility" id="input-responsibility"${addAttribute(inputClass, "class")}>${RESPONSIBILITIES.map((r) => renderTemplate`<option${addAttribute(r.code, "value")}>${r.label}</option>`)}</select></div><div><label class="block text-xs font-medium text-text-muted mb-1">Default SLA (days)</label><input type="number" name="default_sla_days" id="input-sla" value="5" min="1" max="90"${addAttribute(inputClass, "class")}></div><div><label class="block text-xs font-medium text-text-muted mb-1">Sort Order</label><input type="number" name="sort_order" id="input-sort"${addAttribute(String(activeDepts.length + 1), "value")} min="1"${addAttribute(inputClass, "class")}></div></div><div><label class="block text-xs font-medium text-text-muted mb-1">Department Manager</label><select name="manager_id" id="input-manager"${addAttribute(inputClass, "class")}><option value="">— No Manager —</option>${companyUsers.map((u) => renderTemplate`<option${addAttribute(u.id, "value")}>${u.name || u.email}</option>`)}</select><p class="text-xs text-text-muted mt-1">Escalation target for this department's overdue tasks. One user can manage multiple departments.</p></div><div class="flex items-center gap-3"><button type="submit" class="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium" id="form-submit-btn">Add Department</button><button type="button" id="cancel-edit-btn" class="hidden px-4 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-elevated">Cancel</button></div></form></div><!-- Archived Departments -->${archivedDepts.length > 0 && renderTemplate`<details class="bg-surface-card border border-border rounded-xl"><summary class="px-5 py-4 cursor-pointer select-none text-sm font-semibold text-text-muted">Archived Departments (${archivedDepts.length})</summary><div class="px-5 pb-4 space-y-2">${archivedDepts.map((d) => renderTemplate`<div class="flex items-center justify-between py-2 border-b border-border/50 last:border-0"><div><span class="text-sm">${d.department_name}</span><span class="text-xs text-text-muted ml-2 font-mono">${d.department_code}</span></div><form method="POST"><input type="hidden" name="action" value="restore_department"><input type="hidden" name="department_id"${addAttribute(d.id, "value")}><button class="px-3 py-1 text-xs border border-border rounded hover:bg-surface-elevated">Restore</button></form></div>`)}</div></details>`}</div><script>
  (function() {
    // Auto-generate code from name
    const nameInput = document.getElementById('input-name');
    const codeInput = document.getElementById('input-code');
    let codeManuallyEdited = false;

    codeInput.addEventListener('input', () => { codeManuallyEdited = true; });

    nameInput.addEventListener('input', () => {
      if (!codeManuallyEdited) {
        codeInput.value = nameInput.value.trim().toUpperCase().replace(/\\s+/g, '_').replace(/[^A-Z0-9_]/g, '');
      }
    });

    // Edit mode
    document.querySelectorAll('.edit-dept-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const dept = JSON.parse(btn.getAttribute('data-edit-dept'));
        document.getElementById('form-title').textContent = 'Edit Department';
        document.getElementById('form-action').value = 'update_department';
        document.getElementById('form-dept-id').value = dept.id;
        document.getElementById('input-name').value = dept.department_name;
        document.getElementById('input-code').value = dept.department_code;
        document.getElementById('input-code').disabled = true;
        document.getElementById('input-responsibility').value = dept.responsibility || 'reviewer';
        document.getElementById('input-sla').value = dept.default_sla_days || 5;
        document.getElementById('input-sort').value = dept.sort_order || 99;
        document.getElementById('input-manager').value = dept.manager_id || '';
        document.getElementById('form-submit-btn').textContent = 'Update Department';
        document.getElementById('cancel-edit-btn').classList.remove('hidden');
        document.getElementById('dept-form-section').scrollIntoView({ behavior: 'smooth' });
        codeManuallyEdited = true;
      });
    });

    // Cancel edit
    document.getElementById('cancel-edit-btn').addEventListener('click', () => {
      document.getElementById('form-title').textContent = 'Add New Department';
      document.getElementById('form-action').value = 'create_department';
      document.getElementById('form-dept-id').value = '';
      document.getElementById('input-name').value = '';
      document.getElementById('input-code').value = '';
      document.getElementById('input-code').disabled = false;
      document.getElementById('input-responsibility').value = 'reviewer';
      document.getElementById('input-sla').value = '5';
      document.getElementById('input-sort').value = '';
      document.getElementById('input-manager').value = '';
      document.getElementById('form-submit-btn').textContent = 'Add Department';
      document.getElementById('cancel-edit-btn').classList.add('hidden');
      codeManuallyEdited = false;
    });
  })();
  <\/script>` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/settings/departments.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/settings/departments.astro";
var $$url = "/workspace/settings/departments/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/settings/departments@_@astro
var page = () => departments_exports;
//#endregion
export { page };
