globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, d as renderComponent, r as renderTemplate, m as maybeRenderHead, b as addAttribute } from '../../../../../chunks/astro/server_BaikB3hC.mjs';
import { $ as $$WorkspaceLayout } from '../../../../../chunks/WorkspaceLayout_BOv69cEc.mjs';
export { renderers } from '../../../../../renderers.mjs';

const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$Edit = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Edit;
  const user = Astro2.locals.user;
  const db = Astro2.locals.runtime.env.DB;
  const companyId = user.company_id;
  const projectId = Astro2.params.id;
  const project = await db.prepare(
    `SELECT * FROM ftg_projects WHERE id = ? AND company_id = ? AND deleted_at IS NULL`
  ).bind(projectId, companyId).first();
  if (!project) return Astro2.redirect("/workspace/ftg/projects/");
  let error = "";
  if (Astro2.request.method === "POST") {
    const form = await Astro2.request.formData();
    const name = (form.get("name") || "").trim();
    const description = (form.get("description") || "").trim();
    const status = (form.get("status") || "active").trim();
    const program = (form.get("program") || "").trim();
    const sop_date = (form.get("sop_date") || "").trim();
    const project_code = (form.get("project_code") || "").trim();
    if (!name) {
      error = "Project name is required.";
    } else {
      await db.prepare(
        `UPDATE ftg_projects SET name = ?, description = ?, status = ?, program = ?, sop_date = ?, project_code = ?, updated_at = datetime('now') WHERE id = ? AND company_id = ?`
      ).bind(name, description || null, status, program || null, sop_date || null, project_code || null, projectId, companyId).run();
      return Astro2.redirect(`/workspace/ftg/projects/${projectId}/`);
    }
  }
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": `Edit ${project.name}`, "user": user }, { "default": async ($$result2) => renderTemplate` ${maybeRenderHead()}<div class="max-w-2xl mx-auto space-y-6"> <div class="flex items-center gap-2 text-sm text-text-muted mb-1"> <a href="/workspace/ftg/projects/" class="hover:text-text">Projects</a> <span>/</span> <a${addAttribute(`/workspace/ftg/projects/${projectId}/`, "href")} class="hover:text-text">${project.project_code || project.name}</a> <span>/</span> <span>Edit</span> </div> <h1 class="text-2xl font-bold">Edit Project</h1> ${error && renderTemplate`<div class="bg-danger/10 border border-danger/20 text-danger rounded-lg px-4 py-3 text-sm">${error}</div>`} <form method="POST" class="bg-surface-card border border-border rounded-xl p-6 space-y-5"> <div> <label for="name" class="block text-sm font-medium mb-1">Name <span class="text-danger">*</span></label> <input type="text" id="name" name="name"${addAttribute(project.name, "value")} required class="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"> </div> <div> <label for="project_code" class="block text-sm font-medium mb-1">Project Code</label> <input type="text" id="project_code" name="project_code"${addAttribute(project.project_code || "", "value")} class="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"> </div> <div> <label for="description" class="block text-sm font-medium mb-1">Description</label> <textarea id="description" name="description" rows="3" class="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50">${project.description || ""}</textarea> </div> <div> <label for="program" class="block text-sm font-medium mb-1">Program</label> <input type="text" id="program" name="program"${addAttribute(project.program || "", "value")} class="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"> </div> <div class="grid sm:grid-cols-2 gap-5"> <div> <label for="status" class="block text-sm font-medium mb-1">Status</label> <select id="status" name="status" class="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"> ${["active", "in_progress", "completed", "on_hold", "cancelled"].map((s) => renderTemplate`<option${addAttribute(s, "value")}${addAttribute(project.status === s, "selected")}>${s.replace(/_/g, " ")}</option>`)} </select> </div> <div> <label for="sop_date" class="block text-sm font-medium mb-1">SOP Date</label> <input type="date" id="sop_date" name="sop_date"${addAttribute(project.sop_date || "", "value")} class="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"> </div> </div> <div class="flex items-center gap-3 pt-2"> <button type="submit" class="px-5 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors">Save Changes</button> <a${addAttribute(`/workspace/ftg/projects/${projectId}/`, "href")} class="px-5 py-2 border border-border rounded-lg text-sm hover:bg-surface-card transition-colors">Cancel</a> </div> </form> </div> ` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/ftg/projects/[id]/edit.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/ftg/projects/[id]/edit.astro";
const $$url = "/workspace/ftg/projects/[id]/edit/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Edit,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
