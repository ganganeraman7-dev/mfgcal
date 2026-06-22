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
  const ftgId = Astro2.params.id;
  const ftg = await db.prepare(
    `SELECT * FROM ftgs WHERE id = ? AND company_id = ? AND deleted_at IS NULL`
  ).bind(ftgId, companyId).first();
  if (!ftg) return Astro2.redirect("/workspace/ftg/ftgs/");
  const [projects, vendors] = await Promise.all([
    db.prepare("SELECT id, name FROM ftg_projects WHERE company_id = ? AND deleted_at IS NULL ORDER BY name").bind(companyId).all(),
    db.prepare("SELECT id, name FROM vendors WHERE company_id = ? AND deleted_at IS NULL ORDER BY name").bind(companyId).all()
  ]);
  let error = "";
  if (Astro2.request.method === "POST") {
    const form = await Astro2.request.formData();
    const title = form.get("title")?.toString().trim() || "";
    const description = form.get("description")?.toString().trim() || "";
    const project_id = form.get("project_id")?.toString() || "";
    const vendor_id = form.get("vendor_id")?.toString() || "";
    const status = form.get("status")?.toString() || "draft";
    const priority = form.get("priority")?.toString() || "normal";
    const due_date = form.get("due_date")?.toString() || null;
    if (!title) {
      error = "Title is required.";
    } else {
      await db.prepare(
        `UPDATE ftgs SET title=?, description=?, project_id=?, vendor_id=?, status=?, priority=?, due_date=?, updated_at=datetime('now') WHERE id=? AND company_id=?`
      ).bind(title, description || null, project_id || null, vendor_id || null, status, priority, due_date, ftgId, companyId).run();
      return Astro2.redirect(`/workspace/ftg/ftgs/${ftgId}/`);
    }
  }
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": `Edit ${ftg.ftg_number}`, "user": user }, { "default": async ($$result2) => renderTemplate` ${maybeRenderHead()}<div class="max-w-2xl mx-auto space-y-6"> <div class="flex items-center gap-2 text-sm text-text-muted mb-1"> <a href="/workspace/ftg/ftgs/" class="hover:text-text">FTG Register</a> <span>/</span> <a${addAttribute(`/workspace/ftg/ftgs/${ftgId}/`, "href")} class="hover:text-text">${ftg.ftg_number}</a> <span>/</span> <span>Edit</span> </div> <h1 class="text-2xl font-bold">Edit FTG</h1> ${error && renderTemplate`<p class="text-sm text-danger bg-danger/10 border border-danger/20 rounded-lg px-4 py-2">${error}</p>`} <form method="POST" class="bg-surface-card border border-border rounded-xl p-6 space-y-4"> <div> <label class="block text-sm font-medium mb-1" for="title">Title *</label> <input id="title" name="title" type="text" required${addAttribute(ftg.title, "value")} class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"> </div> <div> <label class="block text-sm font-medium mb-1" for="description">Description</label> <textarea id="description" name="description" rows="3" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50">${ftg.description || ""}</textarea> </div> <div class="grid sm:grid-cols-2 gap-4"> <div> <label class="block text-sm font-medium mb-1" for="project_id">Project</label> <select id="project_id" name="project_id" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"> <option value="">— None —</option> ${projects.results.map((p) => renderTemplate`<option${addAttribute(p.id, "value")}${addAttribute(p.id === ftg.project_id, "selected")}>${p.name}</option>`)} </select> </div> <div> <label class="block text-sm font-medium mb-1" for="vendor_id">Vendor</label> <select id="vendor_id" name="vendor_id" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"> <option value="">— None —</option> ${vendors.results.map((v) => renderTemplate`<option${addAttribute(v.id, "value")}${addAttribute(v.id === ftg.vendor_id, "selected")}>${v.name}</option>`)} </select> </div> </div> <div class="grid sm:grid-cols-3 gap-4"> <div> <label class="block text-sm font-medium mb-1" for="status">Status</label> <select id="status" name="status" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"> ${["draft", "in_progress", "completed", "delayed", "ready_for_dispatch"].map((s) => renderTemplate`<option${addAttribute(s, "value")}${addAttribute(s === ftg.status, "selected")}>${s.replace(/_/g, " ")}</option>`)} </select> </div> <div> <label class="block text-sm font-medium mb-1" for="priority">Priority</label> <select id="priority" name="priority" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"> ${["low", "normal", "high", "critical"].map((p) => renderTemplate`<option${addAttribute(p, "value")}${addAttribute(p === ftg.priority, "selected")}>${p}</option>`)} </select> </div> <div> <label class="block text-sm font-medium mb-1" for="due_date">Target Date</label> <input id="due_date" name="due_date" type="date"${addAttribute(ftg.due_date || "", "value")} class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"> </div> </div> <div class="flex items-center gap-3 pt-2"> <button type="submit" class="px-5 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors">Save Changes</button> <a${addAttribute(`/workspace/ftg/ftgs/${ftgId}/`, "href")} class="px-4 py-2 border border-border rounded-lg text-sm hover:bg-surface-card transition-colors">Cancel</a> </div> </form> </div> ` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/ftg/ftgs/[id]/edit.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/ftg/ftgs/[id]/edit.astro";
const $$url = "/workspace/ftg/ftgs/[id]/edit/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Edit,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
