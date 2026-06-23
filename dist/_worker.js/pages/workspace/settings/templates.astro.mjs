globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, f as renderComponent, r as renderTemplate, m as maybeRenderHead, b as addAttribute } from '../../../chunks/astro/server_mi8S-P_H.mjs';
import { $ as $$WorkspaceLayout } from '../../../chunks/WorkspaceLayout_Bf7zAoo6.mjs';
import { REVIEW_CATEGORIES, getCategoryLabel, DEFAULT_SUB_ACTIVITIES } from '../../../chunks/costing-workflow_D5RpOwL_.mjs';
export { renderers } from '../../../renderers.mjs';

const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$Templates = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Templates;
  const user = Astro2.locals.user;
  const db = Astro2.locals.runtime.env.DB;
  let success = "";
  let error = "";
  if (Astro2.request.method === "POST") {
    const form = await Astro2.request.formData();
    const action = form.get("action")?.toString();
    if (action === "create_template") {
      const name = form.get("name")?.toString().trim();
      const description = form.get("description")?.toString().trim() || null;
      if (!name) {
        error = "Template name is required.";
      } else {
        const id = crypto.randomUUID();
        await db.prepare("INSERT INTO costing_templates (id, user_id, name, description) VALUES (?, ?, ?, ?)").bind(id, user.id, name, description).run();
        for (const cat of REVIEW_CATEGORIES) {
          const enabled = form.get(`cat_${cat.key}`);
          if (enabled) {
            const catId = crypto.randomUUID();
            const isRequired = form.get(`cat_${cat.key}_required`) ? 1 : 0;
            const dept = form.get(`cat_${cat.key}_dept`)?.toString().trim() || null;
            await db.prepare("INSERT INTO costing_template_categories (id, template_id, category_key, is_required, sort_order, responsible_department) VALUES (?, ?, ?, ?, ?, ?)").bind(catId, id, cat.key, isRequired, cat.sort, dept).run();
            const activitiesRaw = form.get(`cat_${cat.key}_activities`)?.toString().trim() || "";
            const activities = activitiesRaw.split("\n").map((a) => a.trim()).filter(Boolean);
            for (let i = 0; i < activities.length; i++) {
              await db.prepare("INSERT INTO costing_template_activities (id, template_category_id, name, sort_order) VALUES (?, ?, ?, ?)").bind(crypto.randomUUID(), catId, activities[i], i).run();
            }
          }
        }
        success = `Template "${name}" created successfully.`;
      }
    }
    if (action === "delete_template") {
      const templateId = form.get("template_id")?.toString();
      if (templateId) {
        await db.prepare("DELETE FROM costing_templates WHERE id = ? AND user_id = ?").bind(templateId, user.id).run();
        success = "Template deleted.";
      }
    }
    if (action === "set_default") {
      const templateId = form.get("template_id")?.toString();
      if (templateId) {
        await db.prepare("UPDATE costing_templates SET is_default = 0 WHERE user_id = ?").bind(user.id).run();
        await db.prepare("UPDATE costing_templates SET is_default = 1 WHERE id = ? AND user_id = ?").bind(templateId, user.id).run();
        success = "Default template updated.";
      }
    }
  }
  const templates = await db.prepare("SELECT * FROM costing_templates WHERE user_id = ? ORDER BY is_default DESC, name ASC").bind(user.id).all();
  const templateDetails = {};
  for (const t of templates.results) {
    const cats = await db.prepare("SELECT * FROM costing_template_categories WHERE template_id = ? ORDER BY sort_order").bind(t.id).all();
    templateDetails[t.id] = cats.results;
  }
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": "Costing Templates", "user": user }, { "default": async ($$result2) => renderTemplate` ${maybeRenderHead()}<div class="space-y-6"> <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"> <div> <h1 class="heading-1-workspace">Costing Templates</h1> <p class="text-text-muted text-sm mt-1">Configure review workflows for different manufacturing processes.</p> </div> </div> ${success && renderTemplate`<div class="bg-success/10 border border-success/30 text-success rounded-lg px-4 py-3 text-sm">${success}</div>`} ${error && renderTemplate`<div class="bg-danger/10 border border-danger/30 text-danger rounded-lg px-4 py-3 text-sm">${error}</div>`} <!-- Existing Templates --> ${templates.results.length > 0 && renderTemplate`<div class="space-y-4"> <h2 class="text-lg font-semibold">Your Templates</h2> <div class="grid gap-4"> ${templates.results.map((t) => renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-5"> <div class="flex items-start justify-between gap-4"> <div> <div class="flex items-center gap-2"> <h3 class="font-semibold">${t.name}</h3> ${t.is_default === 1 && renderTemplate`<span class="text-xs px-2 py-0.5 bg-primary/10 text-primary rounded-full">Default</span>`} </div> ${t.description && renderTemplate`<p class="text-text-muted text-sm mt-1">${t.description}</p>`} <div class="flex flex-wrap gap-2 mt-3"> ${(templateDetails[t.id] || []).map((cat) => renderTemplate`<span${addAttribute(["text-xs px-2 py-1 rounded-full", cat.is_required ? "bg-blue-500/10 text-blue-400" : "bg-gray-500/10 text-gray-400"], "class:list")}> ${getCategoryLabel(cat.category_key)} ${cat.is_required ? "" : "(optional)"} </span>`)} </div> </div> <div class="flex gap-2 shrink-0"> ${!t.is_default && renderTemplate`<form method="POST"> <input type="hidden" name="action" value="set_default"> <input type="hidden" name="template_id"${addAttribute(t.id, "value")}> <button type="submit" class="text-xs px-3 py-1.5 border border-border rounded-lg hover:bg-surface-elevated transition-colors">Set Default</button> </form>`} <form method="POST" onsubmit="return confirm('Delete this template?')"> <input type="hidden" name="action" value="delete_template"> <input type="hidden" name="template_id"${addAttribute(t.id, "value")}> <button type="submit" class="text-xs px-3 py-1.5 border border-danger/30 text-danger rounded-lg hover:bg-danger/10 transition-colors">Delete</button> </form> </div> </div> </div>`)} </div> </div>`} <!-- Create New Template --> <div class="bg-surface-card border border-border rounded-xl p-6"> <h2 class="text-lg font-semibold mb-4">Create New Template</h2> <form method="POST" class="space-y-6"> <input type="hidden" name="action" value="create_template"> <div class="grid sm:grid-cols-2 gap-4"> <div> <label class="block text-sm font-medium mb-1">Template Name *</label> <input type="text" name="name" required placeholder="e.g. Automotive Press Parts" class="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"> </div> <div> <label class="block text-sm font-medium mb-1">Description</label> <input type="text" name="description" placeholder="Brief description" class="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"> </div> </div> <div> <h3 class="text-sm font-semibold mb-3">Review Categories</h3> <div class="space-y-4"> ${REVIEW_CATEGORIES.map((cat) => renderTemplate`<div class="border border-border rounded-lg p-4"> <div class="flex items-center gap-4 mb-3"> <label class="flex items-center gap-2 cursor-pointer"> <input type="checkbox"${addAttribute(`cat_${cat.key}`, "name")} value="1" checked class="rounded border-border text-primary focus:ring-primary"> <span class="text-sm font-medium">${cat.label}</span> </label> <label class="flex items-center gap-2 cursor-pointer ml-auto"> <input type="checkbox"${addAttribute(`cat_${cat.key}_required`, "name")} value="1" checked class="rounded border-border text-primary focus:ring-primary"> <span class="text-xs text-text-muted">Required</span> </label> </div> <div class="grid sm:grid-cols-2 gap-3"> <div> <label class="block text-xs text-text-muted mb-1">Responsible Department</label> <input type="text"${addAttribute(`cat_${cat.key}_dept`, "name")} placeholder="e.g. Engineering" class="w-full px-2 py-1.5 bg-surface border border-border rounded text-xs focus:outline-none focus:border-primary"> </div> <div> <label class="block text-xs text-text-muted mb-1">Sub-Activities (one per line)</label> <textarea${addAttribute(`cat_${cat.key}_activities`, "name")} rows="3" placeholder="Enter sub-activities..." class="w-full px-2 py-1.5 bg-surface border border-border rounded text-xs focus:outline-none focus:border-primary resize-y">${(DEFAULT_SUB_ACTIVITIES[cat.key] || []).join("\n")}</textarea> </div> </div> </div>`)} </div> </div> <div class="flex justify-end"> <button type="submit" class="px-6 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">
Create Template
</button> </div> </form> </div> </div> ` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/settings/templates.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/settings/templates.astro";
const $$url = "/workspace/settings/templates/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Templates,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
