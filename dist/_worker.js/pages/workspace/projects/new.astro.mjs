globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, f as renderComponent, r as renderTemplate, m as maybeRenderHead, b as addAttribute } from '../../../chunks/astro/server_mi8S-P_H.mjs';
import { $ as $$WorkspaceLayout } from '../../../chunks/WorkspaceLayout_Bt10In9T.mjs';
export { renderers } from '../../../renderers.mjs';

const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$New = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$New;
  const user = Astro2.locals.user;
  const can = Astro2.locals.can;
  if (!can("projects", "create")) return Astro2.redirect("/workspace/403");
  const db = Astro2.locals.runtime?.env?.DB;
  let error = "";
  if (!db) {
    error = "Database connection unavailable";
  }
  const customers = db ? await db.prepare("SELECT id, company_name FROM customers WHERE user_id = ? ORDER BY company_name").bind(user.id).all() : { results: [] };
  if (Astro2.request.method === "POST") {
    const form = await Astro2.request.formData();
    const name = form.get("name")?.toString().trim() || "";
    const description = form.get("description")?.toString().trim() || "";
    const customer_id = form.get("customer_id")?.toString() || null;
    const status = form.get("status")?.toString() || "active";
    if (!name) {
      error = "Project name is required.";
    } else {
      const id = crypto.randomUUID();
      await db.prepare("INSERT INTO projects (id, user_id, customer_id, name, description, status) VALUES (?, ?, ?, ?, ?, ?)").bind(id, user.id, customer_id, name, description || null, status).run();
      await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'created', 'project', ?, ?)").bind(crypto.randomUUID(), user.id, id, `Created project "${name}"`).run();
      return Astro2.redirect(`/workspace/projects/${id}`);
    }
  }
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": "New Project", "user": user }, { "default": async ($$result2) => renderTemplate` ${maybeRenderHead()}<div class="max-w-2xl"> <div class="mb-6"> <a href="/workspace/projects" class="text-sm text-text-muted hover:text-primary transition-colors">← Back to Projects</a> <h1 class="heading-1-workspace mt-2">New Project</h1> </div> <div class="bg-surface-card border border-border rounded-xl p-6"> ${error && renderTemplate`<div class="mb-4 p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger">${error}</div>`} <form method="POST" class="space-y-4"> <div> <label for="name" class="block text-sm font-medium mb-1.5">Project Name *</label> <input type="text" id="name" name="name" required class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors" placeholder="e.g., Brake Housing Assembly"> </div> <div> <label for="customer_id" class="block text-sm font-medium mb-1.5">Customer</label> <select id="customer_id" name="customer_id" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"> <option value="">No customer</option> ${customers.results.map((c) => renderTemplate`<option${addAttribute(c.id, "value")}>${c.company_name}</option>`)} </select> </div> <div> <label for="description" class="block text-sm font-medium mb-1.5">Description</label> <textarea id="description" name="description" rows="3" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors resize-none" placeholder="Project details..."></textarea> </div> <div> <label for="status" class="block text-sm font-medium mb-1.5">Status</label> <select id="status" name="status" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"> <option value="active">Active</option> <option value="on_hold">On Hold</option> <option value="completed">Completed</option> </select> </div> <div class="flex gap-3 pt-2"> <button type="submit" class="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Create Project</button> <a href="/workspace/projects" class="px-5 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-elevated transition-colors">Cancel</a> </div> </form> </div> </div> ` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/projects/new.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/projects/new.astro";
const $$url = "/workspace/projects/new/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$New,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
