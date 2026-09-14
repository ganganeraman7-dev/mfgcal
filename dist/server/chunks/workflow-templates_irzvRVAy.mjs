globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, d as renderTemplate, h as maybeRenderHead, i as renderComponent, v as defineScriptVars, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { d as isOwnerOrAdmin } from "./rbac_CovylN5n.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_vltqn-pJ.mjs";
import { s as serializeRequiredFields } from "./findings_Cg8luPQp.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/settings/workflow-templates.astro
var workflow_templates_exports = /* @__PURE__ */ __exportAll({
	default: () => $$WorkflowTemplates,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
createAstro("https://mfgcal.com");
var $$WorkflowTemplates = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$WorkflowTemplates;
	const user = Astro.locals.user;
	if (!isOwnerOrAdmin(user.role)) return Astro.redirect("/workspace/403/");
	const db = env.DB;
	let success = "";
	let error = "";
	if (Astro.request.method === "POST") {
		const form = await Astro.request.formData();
		const action = form.get("action")?.toString();
		if (action === "create_template") {
			const name = form.get("name")?.toString().trim();
			const description = form.get("description")?.toString().trim() || null;
			const process = form.get("manufacturing_process")?.toString() || null;
			const isDefault = form.get("is_default") ? 1 : 0;
			if (!name) error = "Template name is required.";
			else try {
				const id = crypto.randomUUID();
				if (isDefault) await db.prepare("UPDATE workflow_templates SET is_default = 0 WHERE company_id = ?").bind(user.company_id).run();
				await db.prepare("INSERT INTO workflow_templates (id, company_id, name, description, manufacturing_process, is_default) VALUES (?, ?, ?, ?, ?, ?)").bind(id, user.company_id, name, description, process, isDefault).run();
				const deptNames = form.getAll("step_dept_name[]");
				const sequences = form.getAll("step_sequence[]");
				const parallels = form.getAll("step_parallel[]");
				const pGroups = form.getAll("step_pgroup[]");
				const screenKeys = form.getAll("step_screen_key[]");
				const requiredFieldsRaw = form.getAll("step_required_fields[]");
				const requireDocsRaw = form.getAll("step_require_document[]");
				for (let i = 0; i < deptNames.length; i++) {
					const dName = deptNames[i]?.toString().trim();
					if (!dName) continue;
					const pgVal = pGroups[i]?.toString();
					const screenKey = screenKeys[i]?.toString() || "document_review";
					const requiredFieldsJson = serializeRequiredFields((requiredFieldsRaw[i]?.toString() || "").split(",").map((t) => t.trim()).filter(Boolean));
					const requireDocument = requireDocsRaw[i]?.toString() === "0" ? 0 : 1;
					await db.prepare("INSERT INTO workflow_template_steps (id, template_id, department_id, department_name, sequence, duration_days, is_parallel, parallel_group, screen_key, required_fields, require_document) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(crypto.randomUUID(), id, crypto.randomUUID(), dName, parseInt(sequences[i]?.toString() || String(i + 1)), 0, parallels[i]?.toString() === "1" ? 1 : 0, pgVal && pgVal !== "" && pgVal !== "—" ? parseInt(pgVal) : null, screenKey, requiredFieldsJson, requireDocument).run();
				}
				success = `Template "${name}" created.`;
			} catch (e) {
				error = `Failed to create template: ${e?.message || "Unknown error"}`;
			}
		}
		if (action === "delete_template") {
			const tid = form.get("template_id")?.toString();
			if (tid) {
				await db.prepare("DELETE FROM workflow_template_steps WHERE template_id = ?").bind(tid).run();
				await db.prepare("DELETE FROM workflow_templates WHERE id = ? AND company_id = ?").bind(tid, user.company_id).run();
				success = "Template deleted.";
			}
		}
		if (action === "set_default") {
			const tid = form.get("template_id")?.toString();
			if (tid) {
				await db.prepare("UPDATE workflow_templates SET is_default = 0 WHERE company_id = ?").bind(user.company_id).run();
				await db.prepare("UPDATE workflow_templates SET is_default = 1 WHERE id = ? AND company_id = ?").bind(tid, user.company_id).run();
				success = "Default template updated.";
			}
		}
		if (success) return Astro.redirect("/workspace/settings/workflow-templates/?msg=" + encodeURIComponent(success));
		if (error) return Astro.redirect("/workspace/settings/workflow-templates/?err=" + encodeURIComponent(error));
	}
	const templates = await db.prepare("SELECT * FROM workflow_templates WHERE company_id = ? ORDER BY is_default DESC, name").bind(user.company_id).all();
	const templateSteps = {};
	for (const t of templates.results) {
		const steps = await db.prepare("SELECT * FROM workflow_template_steps WHERE template_id = ? ORDER BY sequence, department_name").bind(t.id).all();
		templateSteps[t.id] = steps.results;
	}
	success = success || Astro.url.searchParams.get("msg") || "";
	error = error || Astro.url.searchParams.get("err") || "";
	let departments = [];
	try {
		departments = ((await db.prepare("SELECT department_name FROM departments WHERE company_id = ? AND is_active = 1 AND department_code NOT IN ('ADMIN') ORDER BY department_name").bind(user.company_id).all()).results || []).map((d) => d.department_name);
	} catch {}
	const inputClass = "w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary";
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": "Workflow Templates",
		"user": user
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="max-w-3xl space-y-6"><div><a href="/workspace/settings/" class="text-sm text-text-muted hover:text-primary transition-colors">← Back to Settings</a><h1 class="heading-1-workspace mt-2">Workflow Templates</h1><p class="text-text-muted text-sm mt-1">Define department sequence and parallel review groups. <a href="/workspace/settings/departments" class="text-primary hover:underline">Manage departments →</a></p></div>${success && renderTemplate`<div class="p-3 bg-success/10 border border-success/30 rounded-lg text-sm text-success">${success}</div>`}${error && renderTemplate`<div class="p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger">${error}</div>`}<!-- Existing Templates -->${templates.results.length > 0 && renderTemplate`<div class="space-y-4">${templates.results.map((t) => renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-5"><div class="flex items-start justify-between gap-4 mb-3"><div><div class="flex items-center gap-2"><h3 class="font-semibold">${t.name}</h3>${t.is_default === 1 && renderTemplate`<span class="text-xs px-2 py-0.5 bg-primary/10 text-primary rounded-full">Default</span>`}</div>${t.description && renderTemplate`<p class="text-text-muted text-sm mt-1">${t.description}</p>`}</div><div class="flex gap-2 shrink-0">${!t.is_default && renderTemplate`<form method="POST"><input type="hidden" name="action" value="set_default"><input type="hidden" name="template_id"${addAttribute(t.id, "value")}><button type="submit" class="text-xs px-3 py-1.5 border border-border rounded-lg hover:bg-surface-elevated">Set Default</button></form>`}<form method="POST" onsubmit="return confirm('Delete this template?')"><input type="hidden" name="action" value="delete_template"><input type="hidden" name="template_id"${addAttribute(t.id, "value")}><button type="submit" class="text-xs px-3 py-1.5 border border-danger/30 text-danger rounded-lg hover:bg-danger/10">Delete</button></form></div></div>${(templateSteps[t.id] || []).length > 0 && renderTemplate`<div class="overflow-x-auto"><table class="w-full text-xs"><thead><tr class="border-b border-border text-text-muted"><th class="py-1.5 text-left font-medium w-12">Seq</th><th class="py-1.5 text-left font-medium">Department</th><th class="py-1.5 text-left font-medium">Screen</th><th class="py-1.5 text-left font-medium w-24">Type</th><th class="py-1.5 text-left font-medium w-16">Group</th><th class="py-1.5 text-left font-medium">Required Findings</th></tr></thead><tbody>${(templateSteps[t.id] || []).map((s) => renderTemplate`<tr class="border-b border-border/50"><td class="py-1.5">${s.sequence}</td><td class="py-1.5 font-medium">${s.department_name}</td><td class="py-1.5"><span class="px-1.5 py-0.5 bg-surface-elevated text-text-muted rounded text-[10px]">${s.screen_key || "document_review"}</span></td><td class="py-1.5">${s.is_parallel ? renderTemplate`<span class="px-1.5 py-0.5 bg-blue-500/10 text-blue-400 rounded text-[10px]">Parallel</span>` : renderTemplate`<span class="text-text-muted">Sequential</span>`}</td><td class="py-1.5">${s.parallel_group || "—"}</td><td class="py-1.5">${(() => {
		let toks = [];
		try {
			const p = JSON.parse(s.required_fields || "[]");
			if (Array.isArray(p)) toks = p;
		} catch {}
		const labels = {
			feasibility: "Feasibility",
			risk_level: "Risk",
			recommendation: "Recommendation",
			tooling_required: "Tooling",
			lead_time_risk: "Lead Time",
			sourcing_cost_risk: "Sourcing Cost"
		};
		const chips = toks.map((t) => labels[t] || t);
		if (chips.length === 0 && (s.require_document ?? 1)) return renderTemplate`<span class="text-text-muted text-[10px]">Default (core + doc)</span>`;
		return renderTemplate`<span class="text-[10px] text-text-muted">${chips.join(", ") || "—"}${s.require_document ?? 1 ? " + doc" : ""}</span>`;
	})()}</td></tr>`)}</tbody></table></div>`}</div>`)}</div>`}<!-- Create New Template --><details class="bg-surface-card border border-border rounded-xl"${addAttribute(templates.results.length === 0, "open")}><summary class="px-6 py-4 cursor-pointer select-none font-semibold">Create New Template</summary><div class="px-6 pb-6 border-t border-border pt-4"><form method="POST" class="space-y-5"><input type="hidden" name="action" value="create_template"><div class="grid sm:grid-cols-2 gap-4"><div><label class="block text-sm font-medium mb-1">Template Name *</label><input type="text" name="name" required placeholder="e.g. Automotive Sheet Metal"${addAttribute(inputClass, "class")}></div><div><label class="block text-sm font-medium mb-1">Manufacturing Process</label><select name="manufacturing_process"${addAttribute(inputClass, "class")}><option value="">Any</option><option value="press_parts">Press Parts / Sheet Metal</option><option value="injection_molding">Injection Molding</option><option value="machining">Machining</option><option value="fabrication">Fabrication</option><option value="tool_manufacturing">Tool Manufacturing</option></select></div></div><div class="grid sm:grid-cols-2 gap-4"><div><label class="block text-sm font-medium mb-1">Description</label><input type="text" name="description" placeholder="Brief description"${addAttribute(inputClass, "class")}></div><label class="flex items-center gap-2 self-end pb-2 cursor-pointer"><input type="checkbox" name="is_default" value="1" class="rounded border-border text-primary focus:ring-primary"><span class="text-sm">Set as default</span></label></div><!-- Department Steps --><div><div class="flex items-center justify-between mb-3"><h3 class="text-sm font-semibold">Department Steps</h3><button type="button" id="add-step-btn" class="text-xs px-3 py-1.5 border border-border rounded-lg hover:bg-surface-elevated">+ Add Step</button></div><div id="steps-container" class="space-y-2"><div class="grid grid-cols-[50px_1fr_1fr_60px_60px_30px] gap-2 text-xs text-text-muted font-medium px-1"><span>Seq</span><span>Department</span><span>Screen</span><span>Parallel</span><span>Group</span><span></span></div></div></div><button type="submit" class="px-6 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium">Create Template</button></form></div></details></div>` })}<script>(function(){${defineScriptVars({ departments })}
  const container = document.getElementById('steps-container');
  const depts = departments;
  const SCREEN_KEYS = [
    { code: 'intake_form', label: 'Intake Form' },
    { code: 'document_review', label: 'Document Review' },
    { code: 'consolidation', label: 'Consolidation' },
    { code: 'cost_entry', label: 'Cost Entry' },
    { code: 'quote_preparation', label: 'Quote Preparation' },
    { code: 'management_approval', label: 'Mgmt Approval' },
    { code: 'submission', label: 'Submission' },
  ];
  let stepCount = 0;

  // B5: controlled vocabulary of configurable step findings (must match findings.ts).
  const FIELD_TOKENS = [
    { token: 'feasibility', label: 'Feasibility' },
    { token: 'risk_level', label: 'Risk' },
    { token: 'recommendation', label: 'Recommendation' },
    { token: 'tooling_required', label: 'Tooling Required' },
    { token: 'lead_time_risk', label: 'Lead Time Risk' },
    { token: 'sourcing_cost_risk', label: 'Sourcing Cost Risk' },
  ];

  // Recompute a row's hidden required_fields[] from its checkboxes.
  window._syncRequiredFields = function(cb) {
    const row = cb.closest('.step-row');
    const hidden = row.querySelector('[name="step_required_fields[]"]');
    const checked = Array.from(row.querySelectorAll('.rf-checkbox:checked')).map(c => c.value);
    hidden.value = checked.join(',');
  };
  window._syncRequireDoc = function(cb) {
    const row = cb.closest('.step-row');
    const hidden = row.querySelector('[name="step_require_document[]"]');
    hidden.value = cb.checked ? '1' : '0';
  };

  function addStep(seq, name, parallel, group, screenKey, requiredFields, requireDocument) {
    stepCount++;
    const s = seq || stepCount;
    const sk = screenKey || 'document_review';
    // Default new steps to the B4 core set so behavior is unchanged unless the designer edits it.
    const rf = Array.isArray(requiredFields) ? requiredFields : ['feasibility', 'risk_level', 'recommendation'];
    const reqDoc = requireDocument === 0 ? false : true;
    const div = document.createElement('div');
    div.className = 'step-row p-2 bg-surface border border-border/60 rounded-lg space-y-2';
    const options = depts.length > 0
      ? \`<option value="">(select department)</option>\` + depts.map(d => \`<option value="\${d}" \${d === (name||'') ? 'selected' : ''}>\${d}</option>\`).join('')
      : '';
    const screenOptions = SCREEN_KEYS.map(k => \`<option value="\${k.code}" \${k.code === sk ? 'selected' : ''}>\${k.label}</option>\`).join('');
    const checkboxes = FIELD_TOKENS.map(f =>
      \`<label class="flex items-center gap-1 text-[11px] cursor-pointer">
        <input type="checkbox" class="rf-checkbox accent-primary" value="\${f.token}" \${rf.includes(f.token) ? 'checked' : ''} onchange="window._syncRequiredFields(this)" />
        <span>\${f.label}</span>
      </label>\`).join('');
    div.innerHTML = \`
      <div class="grid grid-cols-[50px_1fr_1fr_60px_60px_30px] gap-2 items-center">
        <input type="number" name="step_sequence[]" value="\${s}" min="1" class="px-2 py-1.5 bg-surface-elevated border border-border rounded text-xs text-center focus:outline-none focus:border-primary" />
        \${depts.length > 0
          ? \`<select name="step_dept_name[]" required class="px-2 py-1.5 bg-surface-elevated border border-border rounded text-xs focus:outline-none focus:border-primary">\${options}</select>\`
          : \`<input type="text" name="step_dept_name[]" value="\${name || ''}" required placeholder="Department Name" class="px-2 py-1.5 bg-surface-elevated border border-border rounded text-xs focus:outline-none focus:border-primary" />\`
        }
        <select name="step_screen_key[]" class="px-2 py-1.5 bg-surface-elevated border border-border rounded text-xs focus:outline-none focus:border-primary">\${screenOptions}</select>
        <select name="step_parallel[]" class="px-1 py-1.5 bg-surface-elevated border border-border rounded text-xs focus:outline-none focus:border-primary" onchange="window._recalc && window._recalc()">
          <option value="0"\${!parallel ? ' selected' : ''}>No</option>
          <option value="1"\${parallel ? ' selected' : ''}>Yes</option>
        </select>
        <input type="number" name="step_pgroup[]" value="\${group ?? ''}" min="1" placeholder="—" class="px-2 py-1.5 bg-surface-elevated border border-border rounded text-xs text-center focus:outline-none focus:border-primary" />
        <button type="button" onclick="this.closest('.step-row').remove(); window._recalc && window._recalc()" class="remove-step text-danger hover:text-danger/70 text-lg leading-none">×</button>
      </div>
      <div class="pl-1">
        <p class="text-[10px] font-medium text-text-muted mb-1">Required Findings</p>
        <div class="flex flex-wrap gap-x-3 gap-y-1">\${checkboxes}</div>
        <label class="flex items-center gap-1 text-[11px] mt-1.5 cursor-pointer">
          <input type="checkbox" class="accent-primary" \${reqDoc ? 'checked' : ''} onchange="window._syncRequireDoc(this)" />
          <span>Require supporting document</span>
        </label>
        <input type="hidden" name="step_required_fields[]" value="\${rf.join(',')}" />
        <input type="hidden" name="step_require_document[]" value="\${reqDoc ? '1' : '0'}" />
      </div>
    \`;
    container.appendChild(div);
  }

  window._recalc = function() {
    const rows = container.querySelectorAll('.step-row');
    let seq = 1;
    let inParallel = false;
    let pSeq = null;
    rows.forEach(function(row) {
      const p = row.querySelector('[name="step_parallel[]"]');
      const seqI = row.querySelector('[name="step_sequence[]"]');
      const grpI = row.querySelector('[name="step_pgroup[]"]');
      if (p.value === '1') {
        if (!inParallel) { pSeq = seq; inParallel = true; }
        seqI.value = pSeq;
        grpI.value = 1;
      } else {
        if (inParallel) { seq = pSeq + 1; inParallel = false; }
        seqI.value = seq;
        grpI.value = '';
        seq++;
      }
    });
  };

  document.getElementById('add-step-btn').addEventListener('click', function() { addStep(); window._recalc(); });

  // Start with one empty row
  if (container.querySelectorAll('.step-row').length === 0) {
    addStep(1, '', false, null);
  }
})();<\/script>`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/settings/workflow-templates.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/settings/workflow-templates.astro";
var $$url = "/workspace/settings/workflow-templates/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/settings/workflow-templates@_@astro
var page = () => workflow_templates_exports;
//#endregion
export { page };
