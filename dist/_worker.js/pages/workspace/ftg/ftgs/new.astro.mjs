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
    const status = form.get("status")?.toString() || "pending";
    const priority = form.get("priority")?.toString() || "normal";
    const due_date = form.get("due_date")?.toString() || null;
    let ftg_number = form.get("ftg_number")?.toString().trim() || "";
    if (!title) {
      error = "Title is required.";
    } else {
      if (!ftg_number) {
        const count = await db.prepare("SELECT COUNT(*) as c FROM ftgs WHERE company_id = ?").bind(companyId).first();
        ftg_number = `FTG-${String((count?.c || 0) + 1).padStart(4, "0")}`;
      }
      const id = crypto.randomUUID();
      await db.prepare(
        `INSERT INTO ftgs (id, company_id, ftg_number, title, description, project_id, vendor_id, status, priority, due_date) VALUES (?,?,?,?,?,?,?,?,?,?)`
      ).bind(id, companyId, ftg_number, title, description || null, project_id || null, vendor_id || null, status, priority, due_date).run();
      return Astro2.redirect(`/workspace/ftg/ftgs/${id}/`);
    }
  }
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": "Create New FTG", "user": user }, { "default": async ($$result2) => renderTemplate` ${maybeRenderHead()}<div class="max-w-2xl mx-auto space-y-6"> <div class="flex items-center gap-2 text-sm text-text-muted mb-1"> <a href="/workspace/ftg/ftgs/" class="hover:text-text">FTG Register</a> <span>/</span> <span>New</span> </div> <h1 class="text-2xl font-bold">Create New FTG</h1> ${error && renderTemplate`<p class="text-sm text-danger bg-danger/10 border border-danger/20 rounded-lg px-4 py-2">${error}</p>`} <form method="POST" class="bg-surface-card border border-border rounded-xl p-6 space-y-4"> <div> <label class="block text-sm font-medium mb-1" for="ftg_number">FTG Number</label> <input id="ftg_number" name="ftg_number" type="text" placeholder="Auto-generated if blank" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"> </div> <div> <label class="block text-sm font-medium mb-1" for="title">Title *</label> <input id="title" name="title" type="text" required class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"> </div> <div> <label class="block text-sm font-medium mb-1" for="description">Description</label> <textarea id="description" name="description" rows="3" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"></textarea> </div> <div class="grid sm:grid-cols-2 gap-4"> <div> <label class="block text-sm font-medium mb-1" for="project_id">Project</label> <select id="project_id" name="project_id" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"> <option value="">— None —</option> ${projects.results.map((p) => renderTemplate`<option${addAttribute(p.id, "value")}>${p.name}</option>`)} </select> </div> <div> <label class="block text-sm font-medium mb-1" for="vendor_id">Vendor</label> <select id="vendor_id" name="vendor_id" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"> <option value="">— None —</option> ${vendors.results.map((v) => renderTemplate`<option${addAttribute(v.id, "value")}>${v.name}</option>`)} </select> </div> </div> <div class="grid sm:grid-cols-3 gap-4"> <div> <label class="block text-sm font-medium mb-1" for="status">Status</label> <select id="status" name="status" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"> <option value="pending" selected>pending</option> <option value="draft">draft</option> <option value="in_progress">in progress</option> <option value="completed">completed</option> </select> </div> <div> <label class="block text-sm font-medium mb-1" for="priority">Priority</label> <select id="priority" name="priority" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"> <option value="low">low</option> <option value="normal" selected>normal</option> <option value="high">high</option> <option value="critical">critical</option> </select> </div> <div> <label class="block text-sm font-medium mb-1" for="due_date">Due Date</label> <input id="due_date" name="due_date" type="date" class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50"> </div> </div> <div class="flex items-center gap-3 pt-2"> <button type="submit" class="px-5 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors">Create FTG</button> <a href="/workspace/ftg/ftgs/" class="px-4 py-2 border border-border rounded-lg text-sm hover:bg-surface-card transition-colors">Cancel</a> </div> </form> </div> ` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/ftg/ftgs/new.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/ftg/ftgs/new.astro";
const $$url = "/workspace/ftg/ftgs/new/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$New,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
