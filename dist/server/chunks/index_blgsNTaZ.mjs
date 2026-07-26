globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, d as renderTemplate, h as maybeRenderHead, i as renderComponent, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_D9Op8shL.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/projects/index.astro
var projects_exports = /* @__PURE__ */ __exportAll({
	default: () => $$Index,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
createAstro("https://mfgcal.com");
var $$Index = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Index;
	const user = Astro.locals.user;
	const can = Astro.locals.can;
	if (!can("projects", "view")) return Astro.redirect("/workspace/403/");
	const db = env.DB;
	const search = Astro.url.searchParams.get("q") || "";
	let projects;
	if (search) projects = await db.prepare("SELECT p.*, c.company_name as customer_name FROM projects p LEFT JOIN customers c ON p.customer_id = c.id WHERE p.company_id = ? AND (p.name LIKE ? OR p.description LIKE ?) ORDER BY p.updated_at DESC").bind(user.company_id, `%${search}%`, `%${search}%`).all();
	else projects = await db.prepare("SELECT p.*, c.company_name as customer_name FROM projects p LEFT JOIN customers c ON p.customer_id = c.id WHERE p.company_id = ? ORDER BY p.updated_at DESC").bind(user.company_id).all();
	const statusColors = {
		active: "bg-success/10 text-success",
		completed: "bg-primary/10 text-primary",
		on_hold: "bg-warning/10 text-warning",
		cancelled: "bg-danger/10 text-danger"
	};
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": "Projects",
		"user": user
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="space-y-6"><div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"><div><h1 class="heading-1-workspace">Projects</h1><p class="text-text-muted text-sm mt-1">${projects.results.length} project${projects.results.length !== 1 ? "s" : ""}</p></div><a href="/workspace/projects/new/" class="inline-flex items-center gap-2 px-4 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"></path></svg>New Project</a></div><!-- Search --><form method="GET" class="relative"><svg class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"></circle><path d="M21 21l-4.35-4.35"></path></svg><input type="text" name="q"${addAttribute(search, "value")} placeholder="Search projects..." class="w-full pl-10 pr-4 py-2.5 bg-surface-card border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"></form><!-- Projects Grid -->${projects.results.length === 0 ? renderTemplate`<div class="text-center py-16 bg-surface-card border border-border rounded-xl"><div class="w-16 h-16 bg-surface-elevated rounded-full flex items-center justify-center mx-auto mb-4"><svg class="w-8 h-8 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"></path></svg></div><p class="text-text-muted">${search ? "No projects match your search." : "No projects yet."}</p>${!search && renderTemplate`<a href="/workspace/projects/new/" class="inline-block mt-4 text-sm text-primary hover:underline">Create your first project →</a>`}</div>` : renderTemplate`<div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">${projects.results.map((p) => renderTemplate`<a${addAttribute(`/workspace/projects/${p.id}/`, "href")} class="bg-surface-card border border-border rounded-xl p-4 hover:border-border-hover transition-colors group"><div class="flex items-start justify-between mb-3"><h3 class="card-title group-hover:text-primary transition-colors truncate">${p.name}</h3><span${addAttribute(["text-xs px-2 py-0.5 rounded-full shrink-0 ml-2", statusColors[p.status] || statusColors.active], "class:list")}>${p.status}</span></div>${p.description && renderTemplate`<p class="text-xs text-text-muted line-clamp-2 mb-3">${p.description}</p>`}<div class="flex items-center justify-between text-xs text-text-muted">${p.customer_name && renderTemplate`<span class="truncate">${p.customer_name}</span>`}<span>${(/* @__PURE__ */ new Date(p.created_at + "Z")).toLocaleDateString()}</span></div></a>`)}</div>`}</div>` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/projects/index.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/projects/index.astro";
var $$url = "/workspace/projects/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/projects/index@_@astro
var page = () => projects_exports;
//#endregion
export { page };
