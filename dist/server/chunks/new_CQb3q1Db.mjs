globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { C as renderTemplate, E as maybeRenderHead, N as createAstro, O as addAttribute, P as createComponent, b as renderComponent } from "./render_DgW7WSxU.mjs";
import "./compiler_-hQVi-IC.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_B6k62f2a.mjs";
//#region src/pages/workspace/projects/new.astro
var new_exports = /* @__PURE__ */ __exportAll({
	default: () => $$New,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
createAstro("https://mfgcal.com");
var $$New = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$New;
	const user = Astro.locals.user;
	const can = Astro.locals.can;
	if (!can("projects", "create")) return Astro.redirect("/workspace/403/");
	const db = Astro.locals.runtime?.env?.DB;
	let error = "";
	if (!db) error = "Database connection unavailable";
	const customers = db ? await db.prepare("SELECT id, company_name FROM customers WHERE company_id = ? ORDER BY company_name").bind(user.company_id).all() : { results: [] };
	if (Astro.request.method === "POST") {
		const form = await Astro.request.formData();
		const name = form.get("name")?.toString().trim() || "";
		const description = form.get("description")?.toString().trim() || "";
		const customer_id = form.get("customer_id")?.toString() || null;
		const status = form.get("status")?.toString() || "active";
		if (!name) error = "Project name is required.";
		else {
			const id = crypto.randomUUID();
			await db.prepare("INSERT INTO projects (id, user_id, company_id, customer_id, name, description, status) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(id, user.id, user.company_id, customer_id, name, description || null, status).run();
			await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'created', 'project', ?, ?)").bind(crypto.randomUUID(), user.id, id, `Created project "${name}"`).run();
			return Astro.redirect(`/workspace/projects/${id}`);
		}
	}
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": "New Project",
		"user": user
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="max-w-2xl"><div class="mb-6"><a href="/workspace/projects/" class="text-sm text-text-muted hover:text-primary transition-colors">← Back to Projects</a><h1 class="heading-1-workspace mt-2">New Project</h1></div><div class="bg-surface-card border border-border rounded-xl p-6">${error && renderTemplate`<div class="mb-4 p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger">${error}</div>`}<form method="POST" class="space-y-4"><div><label for="name" class="block text-sm font-medium mb-1.5">Project Name *</label><input type="text" id="name" name="name" required class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors" placeholder="e.g., Brake Housing Assembly"></div><div><label for="customer_id" class="block text-sm font-medium mb-1.5">Customer</label><select id="customer_id" name="customer_id" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"><option value="">No customer</option>${customers.results.map((c) => renderTemplate`<option${addAttribute(c.id, "value")}>${c.company_name}</option>`)}</select></div><div><label for="description" class="block text-sm font-medium mb-1.5">Description</label><textarea id="description" name="description" rows="3" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors resize-none" placeholder="Project details..."></textarea></div><div><label for="status" class="block text-sm font-medium mb-1.5">Status</label><select id="status" name="status" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"><option value="active">Active</option><option value="on_hold">On Hold</option><option value="completed">Completed</option></select></div><div class="flex gap-3 pt-2"><button type="submit" class="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Create Project</button><a href="/workspace/projects/" class="px-5 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-elevated transition-colors">Cancel</a></div></form></div></div>` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/projects/new.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/projects/new.astro";
var $$url = "/workspace/projects/new/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/projects/new@_@astro
var page = () => new_exports;
//#endregion
export { page };
