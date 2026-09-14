globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, d as renderTemplate, h as maybeRenderHead, i as renderComponent, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { n as getUserTier } from "./workspaces_0ebDVh-8.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_vltqn-pJ.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/search/index.astro
var search_exports = /* @__PURE__ */ __exportAll({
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
	const db = env.DB;
	const q = Astro.url.searchParams.get("q") || "";
	const userTier = getUserTier(user.role);
	let results = [];
	if (q) {
		const like = `%${q}%`;
		const [projects, rfqs, customers, calcs] = await Promise.all([
			userTier === "department" ? db.prepare(`SELECT DISTINCT p.id, p.project_name, p.status FROM projects p
          LEFT JOIN project_team_mappings ptm ON ptm.project_id = p.id AND (ptm.primary_owner_id = ? OR ptm.backup_owner_id = ?)
          LEFT JOIN project_tasks pt ON pt.project_id = p.id AND pt.assigned_user_id = ?
          WHERE p.company_id = ? AND (ptm.id IS NOT NULL OR pt.id IS NOT NULL OR p.created_by = ?)
            AND (p.project_name LIKE ? OR p.description LIKE ?) LIMIT 5`).bind(user.id, user.id, user.id, user.company_id, user.id, like, like).all() : db.prepare("SELECT id, project_name, status FROM projects WHERE company_id = ? AND (project_name LIKE ? OR description LIKE ?) LIMIT 5").bind(user.company_id, like, like).all(),
			db.prepare("SELECT id, rfq_number, part_name, status FROM rfqs WHERE user_id = ? AND (rfq_number LIKE ? OR part_name LIKE ?) LIMIT 5").bind(user.id, like, like).all(),
			db.prepare("SELECT id, company_name, contact_person FROM customers WHERE user_id = ? AND (company_name LIKE ? OR contact_person LIKE ?) LIMIT 5").bind(user.id, like, like).all(),
			db.prepare("SELECT id, name, calculator_type FROM saved_calculations WHERE user_id = ? AND (name LIKE ? OR calculator_type LIKE ?) LIMIT 5").bind(user.id, like, like).all()
		]);
		projects.results.forEach((p) => results.push({
			type: "Project",
			id: p.id,
			title: p.project_name,
			subtitle: p.status,
			href: `/workspace/projects/${p.id}`
		}));
		rfqs.results.forEach((r) => results.push({
			type: "RFQ",
			id: r.id,
			title: r.rfq_number,
			subtitle: r.part_name || r.status,
			href: `/workspace/rfqs/${r.id}/`
		}));
		customers.results.forEach((c) => results.push({
			type: "Customer",
			id: c.id,
			title: c.company_name,
			subtitle: c.contact_person || "",
			href: "/workspace/customers"
		}));
		calcs.results.forEach((c) => results.push({
			type: "Calculation",
			id: c.id,
			title: c.name || c.calculator_type,
			subtitle: c.calculator_type,
			href: "/workspace/calculations"
		}));
	}
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": "Search",
		"user": user
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="max-w-2xl mx-auto space-y-6"><h1 class="heading-1-workspace">Search</h1><form method="GET" class="relative"><svg class="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"></circle><path d="M21 21l-4.35-4.35"></path></svg><input type="text" name="q"${addAttribute(q, "value")} autofocus placeholder="Search projects, RFQs, customers, calculations..." class="w-full pl-12 pr-4 py-3.5 bg-surface-card border border-border rounded-xl text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"></form>${q && renderTemplate`<div><p class="text-sm text-text-muted mb-4">${results.length} result${results.length !== 1 ? "s" : ""} for "${q}"</p>${results.length === 0 ? renderTemplate`<div class="text-center py-12 bg-surface-card border border-border rounded-xl"><p class="text-text-muted">No results found.</p></div>` : renderTemplate`<div class="space-y-2">${results.map((r) => renderTemplate`<a${addAttribute(r.href, "href")} class="flex items-center gap-4 p-4 bg-surface-card border border-border rounded-xl hover:border-border-hover transition-colors"><span class="text-xs px-2 py-0.5 rounded bg-surface-elevated text-text-muted shrink-0">${r.type}</span><div class="min-w-0 flex-1"><p class="text-sm font-medium truncate">${r.title}</p>${r.subtitle && renderTemplate`<p class="text-xs text-text-muted truncate">${r.subtitle}</p>`}</div><svg class="w-4 h-4 text-text-muted shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 5l7 7-7 7"></path></svg></a>`)}</div>`}</div>`}</div>` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/search/index.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/search/index.astro";
var $$url = "/workspace/search/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/search/index@_@astro
var page = () => search_exports;
//#endregion
export { page };
