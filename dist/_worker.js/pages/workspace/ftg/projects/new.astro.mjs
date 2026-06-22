globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, d as renderComponent, r as renderTemplate, m as maybeRenderHead, b as addAttribute } from '../../../../chunks/astro/server_BaikB3hC.mjs';
import { $ as $$WorkspaceLayout } from '../../../../chunks/WorkspaceLayout_BOv69cEc.mjs';
export { renderers } from '../../../../renderers.mjs';

const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$New = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$New;
  const user = Astro2.locals.user;
  const db = Astro2.locals.runtime.env.DB;
  const companyId = user.company_id;
  let error = "";
  if (Astro2.request.method === "POST") {
    const form = await Astro2.request.formData();
    const name = (form.get("name") || "").trim();
    const project_code = (form.get("project_code") || "").trim();
    const description = (form.get("description") || "").trim();
    const program = (form.get("program") || "").trim();
    const status = (form.get("status") || "active").trim();
    const sop_date = (form.get("sop_date") || "").trim();
    if (!name) {
      error = "Project name is required.";
    } else {
      const id = crypto.randomUUID();
      await db.prepare(
        `INSERT INTO ftg_projects (id, company_id, name, project_code, description, program, status, sop_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(id, companyId, name, project_code || null, description || null, program || null, status, sop_date || null).run();
      return Astro2.redirect(`/workspace/ftg/projects/${id}/`);
    }
  }
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": "New Project", "user": user }, { "default": async ($$result2) => renderTemplate` ${maybeRenderHead()}<div class="max-w-2xl mx-auto space-y-6"> <div class="flex items-center gap-2 text-sm text-text-muted mb-1"> <a href="/workspace/ftg/projects/" class="hover:text-text">Projects</a> <span>/</span> <span>New</span> </div> <h1 class="text-2xl font-bold">New Project</h1> ${error && renderTemplate`<div class="bg-danger/10 border border-danger/20 text-danger rounded-lg px-4 py-3 text-sm">${error}</div>`} <form method="POST" class="bg-surface-card border border-border rounded-xl p-6 space-y-5"> <div> <label for="name" class="block text-sm font-medium mb-1">Name <span class="text-danger">*</span></label> <input type="text" id="name" name="name" required class="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"> </div> <div> <label for="project_code" class="block text-sm font-medium mb-1">Project Code</label> <input type="text" id="project_code" name="project_code" class="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"> </div> <div> <label for="description" class="block text-sm font-medium mb-1">Description</label> <textarea id="description" name="description" rows="3" class="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"></textarea> </div> <div> <label for="program" class="block text-sm font-medium mb-1">Program</label> <input type="text" id="program" name="program" class="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"> </div> <div class="grid sm:grid-cols-2 gap-5"> <div> <label for="status" class="block text-sm font-medium mb-1">Status</label> <select id="status" name="status" class="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"> ${["active", "in_progress", "completed", "on_hold", "cancelled"].map((s) => renderTemplate`<option${addAttribute(s, "value")}>${s.replace(/_/g, " ")}</option>`)} </select> </div> <div> <label for="sop_date" class="block text-sm font-medium mb-1">SOP Date</label> <input type="date" id="sop_date" name="sop_date" class="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"> </div> </div> <div class="flex items-center gap-3 pt-2"> <button type="submit" class="px-5 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors">Create Project</button> <a href="/workspace/ftg/projects/" class="px-5 py-2 border border-border rounded-lg text-sm hover:bg-surface-card transition-colors">Cancel</a> </div> </form> </div> ` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/ftg/projects/new.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/ftg/projects/new.astro";
const $$url = "/workspace/ftg/projects/new/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$New,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
