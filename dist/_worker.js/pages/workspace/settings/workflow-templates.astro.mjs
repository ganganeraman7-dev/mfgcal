globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, r as renderTemplate, h as defineScriptVars, f as renderComponent, m as maybeRenderHead, b as addAttribute } from '../../../chunks/astro/server_mi8S-P_H.mjs';
import { $ as $$WorkspaceLayout } from '../../../chunks/WorkspaceLayout_Bt10In9T.mjs';
export { renderers } from '../../../renderers.mjs';

var __freeze = Object.freeze;
var __defProp = Object.defineProperty;
var __template = (cooked, raw) => __freeze(__defProp(cooked, "raw", { value: __freeze(raw || cooked.slice()) }));
var _a;
const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$WorkflowTemplates = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$WorkflowTemplates;
  const user = Astro2.locals.user;
  if (!["owner", "admin", "super_admin"].includes(user.role)) return Astro2.redirect("/workspace/403");
  const db = Astro2.locals.runtime.env.DB;
  let success = "";
  let error = "";
  if (Astro2.request.method === "POST") {
    const form = await Astro2.request.formData();
    const action = form.get("action")?.toString();
    if (action === "create_template") {
      const name = form.get("name")?.toString().trim();
      const description = form.get("description")?.toString().trim() || null;
      const process = form.get("manufacturing_process")?.toString() || null;
      const isDefault = form.get("is_default") ? 1 : 0;
      if (!name) {
        error = "Template name is required.";
      } else {
        const id = crypto.randomUUID();
        if (isDefault) await db.prepare("UPDATE workflow_templates SET is_default = 0 WHERE company_id = ?").bind(user.company_id).run();
        await db.prepare("INSERT INTO workflow_templates (id, company_id, name, description, manufacturing_process, is_default) VALUES (?, ?, ?, ?, ?, ?)").bind(id, user.company_id, name, description, process, isDefault).run();
        const deptNames = form.getAll("step_dept_name[]");
        const sequences = form.getAll("step_sequence[]");
        const parallels = form.getAll("step_parallel[]");
        const pGroups = form.getAll("step_pgroup[]");
        for (let i = 0; i < deptNames.length; i++) {
          const dName = deptNames[i]?.toString().trim();
          if (!dName) continue;
          await db.prepare("INSERT INTO workflow_template_steps (id, template_id, department_id, department_name, sequence, duration_days, is_parallel, parallel_group) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(
            crypto.randomUUID(),
            id,
            crypto.randomUUID(),
            dName,
            parseInt(sequences[i]?.toString() || String(i + 1)),
            0,
            // duration_days = 0 (no longer used)
            parallels[i]?.toString() === "1" ? 1 : 0,
            pGroups[i]?.toString() ? parseInt(pGroups[i]?.toString()) : null
          ).run();
        }
        success = `Template "${name}" created.`;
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
  }
  const templates = await db.prepare("SELECT * FROM workflow_templates WHERE company_id = ? ORDER BY is_default DESC, name").bind(user.company_id).all();
  const templateSteps = {};
  for (const t of templates.results) {
    const steps = await db.prepare("SELECT * FROM workflow_template_steps WHERE template_id = ? ORDER BY sequence, department_name").bind(t.id).all();
    templateSteps[t.id] = steps.results;
  }
  let departments = [];
  try {
    const res = await db.prepare("SELECT department_name FROM departments WHERE company_id = ? AND is_active = 1 AND department_code NOT IN ('ADMIN') ORDER BY department_name").bind(user.company_id).all();
    departments = (res.results || []).map((d) => d.department_name);
  } catch {
  }
  const inputClass = "w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary";
  return renderTemplate(_a || (_a = __template(["", " <script>(function(){", `
  const container = document.getElementById('steps-container');
  const depts = departments;
  let stepCount = 0;

  function addStep(seq, name, parallel, group) {
    stepCount++;
    const s = seq || stepCount;
    const div = document.createElement('div');
    div.className = 'step-row grid grid-cols-[50px_1fr_60px_60px_30px] gap-2 items-center';
    const options = depts.length > 0
      ? \`<option value="">(type or select)</option>\` + depts.map(d => \`<option value="\${d}" \${d === (name||'') ? 'selected' : ''}>\${d}</option>\`).join('')
      : '';
    div.innerHTML = \`
      <input type="number" name="step_sequence[]" value="\${s}" min="1" class="px-2 py-1.5 bg-surface-elevated border border-border rounded text-xs text-center focus:outline-none focus:border-primary" />
      \${depts.length > 0
        ? \`<select name="step_dept_name[]" required class="px-2 py-1.5 bg-surface-elevated border border-border rounded text-xs focus:outline-none focus:border-primary">\${options}</select>\`
        : \`<input type="text" name="step_dept_name[]" value="\${name || ''}" required placeholder="Department Name" class="px-2 py-1.5 bg-surface-elevated border border-border rounded text-xs focus:outline-none focus:border-primary" />\`
      }
      <select name="step_parallel[]" class="px-1 py-1.5 bg-surface-elevated border border-border rounded text-xs focus:outline-none focus:border-primary">
        <option value="0"\${!parallel ? ' selected' : ''}>No</option>
        <option value="1"\${parallel ? ' selected' : ''}>Yes</option>
      </select>
      <input type="number" name="step_pgroup[]" value="\${group ?? ''}" min="1" placeholder="\u2014" class="px-2 py-1.5 bg-surface-elevated border border-border rounded text-xs text-center focus:outline-none focus:border-primary" />
      <button type="button" class="remove-step text-danger hover:text-danger/70 text-lg leading-none">\xD7</button>
    \`;
    div.querySelector('.remove-step').addEventListener('click', () => div.remove());
    container.appendChild(div);
  }

  document.getElementById('add-step-btn').addEventListener('click', () => addStep());

  // Pre-populate default template
  if (container.querySelectorAll('.step-row').length === 0) {
    addStep(1, 'Business Development', false, null);
    addStep(2, 'Product Development', false, null);
    addStep(3, 'Manufacturing Engineering', true, 1);
    addStep(3, 'Tool Engineering', true, 1);
    addStep(3, 'Material', true, 1);
    addStep(3, 'Sourcing', true, 1);
    addStep(4, 'Customer Pricing', false, null);
    addStep(5, 'Management', false, null);
  }
})();<\/script>`], ["", " <script>(function(){", `
  const container = document.getElementById('steps-container');
  const depts = departments;
  let stepCount = 0;

  function addStep(seq, name, parallel, group) {
    stepCount++;
    const s = seq || stepCount;
    const div = document.createElement('div');
    div.className = 'step-row grid grid-cols-[50px_1fr_60px_60px_30px] gap-2 items-center';
    const options = depts.length > 0
      ? \\\`<option value="">(type or select)</option>\\\` + depts.map(d => \\\`<option value="\\\${d}" \\\${d === (name||'') ? 'selected' : ''}>\\\${d}</option>\\\`).join('')
      : '';
    div.innerHTML = \\\`
      <input type="number" name="step_sequence[]" value="\\\${s}" min="1" class="px-2 py-1.5 bg-surface-elevated border border-border rounded text-xs text-center focus:outline-none focus:border-primary" />
      \\\${depts.length > 0
        ? \\\`<select name="step_dept_name[]" required class="px-2 py-1.5 bg-surface-elevated border border-border rounded text-xs focus:outline-none focus:border-primary">\\\${options}</select>\\\`
        : \\\`<input type="text" name="step_dept_name[]" value="\\\${name || ''}" required placeholder="Department Name" class="px-2 py-1.5 bg-surface-elevated border border-border rounded text-xs focus:outline-none focus:border-primary" />\\\`
      }
      <select name="step_parallel[]" class="px-1 py-1.5 bg-surface-elevated border border-border rounded text-xs focus:outline-none focus:border-primary">
        <option value="0"\\\${!parallel ? ' selected' : ''}>No</option>
        <option value="1"\\\${parallel ? ' selected' : ''}>Yes</option>
      </select>
      <input type="number" name="step_pgroup[]" value="\\\${group ?? ''}" min="1" placeholder="\u2014" class="px-2 py-1.5 bg-surface-elevated border border-border rounded text-xs text-center focus:outline-none focus:border-primary" />
      <button type="button" class="remove-step text-danger hover:text-danger/70 text-lg leading-none">\xD7</button>
    \\\`;
    div.querySelector('.remove-step').addEventListener('click', () => div.remove());
    container.appendChild(div);
  }

  document.getElementById('add-step-btn').addEventListener('click', () => addStep());

  // Pre-populate default template
  if (container.querySelectorAll('.step-row').length === 0) {
    addStep(1, 'Business Development', false, null);
    addStep(2, 'Product Development', false, null);
    addStep(3, 'Manufacturing Engineering', true, 1);
    addStep(3, 'Tool Engineering', true, 1);
    addStep(3, 'Material', true, 1);
    addStep(3, 'Sourcing', true, 1);
    addStep(4, 'Customer Pricing', false, null);
    addStep(5, 'Management', false, null);
  }
})();<\/script>`])), renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": "Workflow Templates", "user": user }, { "default": async ($$result2) => renderTemplate` ${maybeRenderHead()}<div class="max-w-3xl space-y-6"> <div> <a href="/workspace/settings" class="text-sm text-text-muted hover:text-primary transition-colors">← Back to Settings</a> <h1 class="heading-1-workspace mt-2">Workflow Templates</h1> <p class="text-text-muted text-sm mt-1">Define department sequence and parallel review groups. No dates or durations — those are set per-RFQ during creation.</p> </div> ${success && renderTemplate`<div class="p-3 bg-success/10 border border-success/30 rounded-lg text-sm text-success">${success}</div>`} ${error && renderTemplate`<div class="p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger">${error}</div>`} <!-- Existing Templates --> ${templates.results.length > 0 && renderTemplate`<div class="space-y-4"> ${templates.results.map((t) => renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-5"> <div class="flex items-start justify-between gap-4 mb-3"> <div> <div class="flex items-center gap-2"> <h3 class="font-semibold">${t.name}</h3> ${t.is_default === 1 && renderTemplate`<span class="text-xs px-2 py-0.5 bg-primary/10 text-primary rounded-full">Default</span>`} </div> ${t.description && renderTemplate`<p class="text-text-muted text-sm mt-1">${t.description}</p>`} </div> <div class="flex gap-2 shrink-0"> ${!t.is_default && renderTemplate`<form method="POST"> <input type="hidden" name="action" value="set_default"> <input type="hidden" name="template_id"${addAttribute(t.id, "value")}> <button type="submit" class="text-xs px-3 py-1.5 border border-border rounded-lg hover:bg-surface-elevated">Set Default</button> </form>`} <form method="POST" onsubmit="return confirm('Delete this template?')"> <input type="hidden" name="action" value="delete_template"> <input type="hidden" name="template_id"${addAttribute(t.id, "value")}> <button type="submit" class="text-xs px-3 py-1.5 border border-danger/30 text-danger rounded-lg hover:bg-danger/10">Delete</button> </form> </div> </div> ${(templateSteps[t.id] || []).length > 0 && renderTemplate`<div class="overflow-x-auto"> <table class="w-full text-xs"> <thead><tr class="border-b border-border text-text-muted"> <th class="py-1.5 text-left font-medium w-12">Seq</th> <th class="py-1.5 text-left font-medium">Department</th> <th class="py-1.5 text-left font-medium w-24">Type</th> <th class="py-1.5 text-left font-medium w-16">Group</th> </tr></thead> <tbody> ${(templateSteps[t.id] || []).map((s) => renderTemplate`<tr class="border-b border-border/50"> <td class="py-1.5">${s.sequence}</td> <td class="py-1.5 font-medium">${s.department_name}</td> <td class="py-1.5"> ${s.is_parallel ? renderTemplate`<span class="px-1.5 py-0.5 bg-blue-500/10 text-blue-400 rounded text-[10px]">Parallel</span>` : renderTemplate`<span class="text-text-muted">Sequential</span>`} </td> <td class="py-1.5">${s.parallel_group || "\u2014"}</td> </tr>`)} </tbody> </table> </div>`} </div>`)} </div>`} <!-- Create New Template --> <details class="bg-surface-card border border-border rounded-xl"${addAttribute(templates.results.length === 0, "open")}> <summary class="px-6 py-4 cursor-pointer select-none font-semibold">Create New Template</summary> <div class="px-6 pb-6 border-t border-border pt-4"> <form method="POST" class="space-y-5"> <input type="hidden" name="action" value="create_template"> <div class="grid sm:grid-cols-2 gap-4"> <div> <label class="block text-sm font-medium mb-1">Template Name *</label> <input type="text" name="name" required placeholder="e.g. Automotive Sheet Metal"${addAttribute(inputClass, "class")}> </div> <div> <label class="block text-sm font-medium mb-1">Manufacturing Process</label> <select name="manufacturing_process"${addAttribute(inputClass, "class")}> <option value="">Any</option> <option value="press_parts">Press Parts / Sheet Metal</option> <option value="injection_molding">Injection Molding</option> <option value="machining">Machining</option> <option value="fabrication">Fabrication</option> <option value="tool_manufacturing">Tool Manufacturing</option> </select> </div> </div> <div class="grid sm:grid-cols-2 gap-4"> <div> <label class="block text-sm font-medium mb-1">Description</label> <input type="text" name="description" placeholder="Brief description"${addAttribute(inputClass, "class")}> </div> <label class="flex items-center gap-2 self-end pb-2 cursor-pointer"> <input type="checkbox" name="is_default" value="1" class="rounded border-border text-primary focus:ring-primary"> <span class="text-sm">Set as default</span> </label> </div> <!-- Department Steps --> <div> <div class="flex items-center justify-between mb-3"> <h3 class="text-sm font-semibold">Department Steps</h3> <button type="button" id="add-step-btn" class="text-xs px-3 py-1.5 border border-border rounded-lg hover:bg-surface-elevated">+ Add Step</button> </div> <div id="steps-container" class="space-y-2"> <div class="grid grid-cols-[50px_1fr_60px_60px_30px] gap-2 text-xs text-text-muted font-medium px-1"> <span>Seq</span><span>Department</span><span>Parallel</span><span>Group</span><span></span> </div> </div> </div> <button type="submit" class="px-6 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium">Create Template</button> </form> </div> </details> </div> ` }), defineScriptVars({ departments }));
}, "C:/Sheet Metal Calculator/src/pages/workspace/settings/workflow-templates.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/settings/workflow-templates.astro";
const $$url = "/workspace/settings/workflow-templates/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$WorkflowTemplates,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
