globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, d as renderTemplate, h as maybeRenderHead, i as renderComponent, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_Kj04XMan.mjs";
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
	const statusFilter = Astro.url.searchParams.get("status") || "all";
	let projects;
	const baseQuery = `SELECT p.id, p.project_number, p.project_name, p.description, p.status, p.progress_percentage, 
  p.total_tasks, p.completed_tasks, p.planned_start_date, p.planned_end_date, p.deadline, p.created_at, p.updated_at,
  p.customer_id, c.company_name as customer_name,
  (SELECT COUNT(*) FROM rfqs r WHERE r.project_id = p.id) as rfq_count
  FROM projects p
  LEFT JOIN customers c ON p.customer_id = c.id
  WHERE p.company_id = ?`;
	if (search) {
		const searchTerm = `%${search}%`;
		if (statusFilter !== "all") projects = await db.prepare(`${baseQuery} AND (p.project_name LIKE ? OR p.project_number LIKE ? OR p.description LIKE ? OR c.company_name LIKE ?) AND p.status = ? ORDER BY p.updated_at DESC`).bind(user.company_id, searchTerm, searchTerm, searchTerm, searchTerm, statusFilter).all();
		else projects = await db.prepare(`${baseQuery} AND (p.project_name LIKE ? OR p.project_number LIKE ? OR p.description LIKE ? OR c.company_name LIKE ?) ORDER BY p.updated_at DESC`).bind(user.company_id, searchTerm, searchTerm, searchTerm, searchTerm).all();
	} else if (statusFilter !== "all") projects = await db.prepare(`${baseQuery} AND p.status = ? ORDER BY p.updated_at DESC`).bind(user.company_id, statusFilter).all();
	else projects = await db.prepare(`${baseQuery} ORDER BY p.updated_at DESC`).bind(user.company_id).all();
	const statusColors = {
		planning: "bg-blue-500/10 text-blue-400",
		active: "bg-success/10 text-success",
		completed: "bg-primary/10 text-primary",
		on_hold: "bg-warning/10 text-warning",
		cancelled: "bg-danger/10 text-danger",
		archived: "bg-text-muted/10 text-text-muted"
	};
	const statusFilters = [
		{
			id: "all",
			label: "All"
		},
		{
			id: "planning",
			label: "Planning"
		},
		{
			id: "active",
			label: "Active"
		},
		{
			id: "on_hold",
			label: "On Hold"
		},
		{
			id: "completed",
			label: "Completed"
		}
	];
	function statusLabel(s) {
		return s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
	}
	function formatDate(d) {
		if (!d) return "";
		return new Date(d).toLocaleDateString("en-IN", {
			day: "2-digit",
			month: "short",
			year: "numeric",
			timeZone: "Asia/Kolkata"
		});
	}
	let portfolioRisk = null;
	try {
		const { getPortfolioRiskOverview } = await import("./risk-platform-integration_CqGzsbYf.mjs").then((n) => n.i);
		const riskResult = await getPortfolioRiskOverview(db, user.company_id);
		if (riskResult.success) portfolioRisk = riskResult.data;
	} catch {}
	const projectRiskMap = {};
	if (portfolioRisk?.project_summaries) for (const [pid, summary] of Object.entries(portfolioRisk.project_summaries)) {
		const s = summary;
		if (s.is_at_risk) projectRiskMap[pid] = {
			level: s.overall_risk_level,
			count: s.total_active_risks
		};
	}
	const riskBadgeColors = {
		critical: "bg-red-500/15 text-red-400 border-red-500/30",
		high: "bg-orange-500/15 text-orange-400 border-orange-500/30",
		medium: "bg-yellow-500/15 text-yellow-400 border-yellow-500/30",
		low: "bg-blue-500/10 text-blue-400 border-blue-500/20"
	};
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": "Projects",
		"user": user
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="space-y-6"><div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"><div><h1 class="heading-1-workspace">Projects</h1><p class="text-text-muted text-sm mt-1">${projects.results.length} project${projects.results.length !== 1 ? "s" : ""}</p></div>${can("projects", "create") && renderTemplate`<a href="/workspace/projects/new/" class="inline-flex items-center gap-2 px-4 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"></path></svg>New Project</a>`}</div><!-- Search + Filters --><div class="flex flex-col sm:flex-row gap-3"><form method="GET" class="relative flex-1">${statusFilter !== "all" && renderTemplate`<input type="hidden" name="status"${addAttribute(statusFilter, "value")}>`}<svg class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"></circle><path d="M21 21l-4.35-4.35"></path></svg><input type="text" name="q"${addAttribute(search, "value")} placeholder="Search projects..." class="w-full pl-10 pr-4 py-2.5 bg-surface-card border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"></form><div class="flex gap-2 flex-wrap">${statusFilters.map((f) => renderTemplate`<a${addAttribute(`/workspace/projects/${search ? `?q=${encodeURIComponent(search)}&` : "?"}status=${f.id}`, "href")}${addAttribute(["px-3 py-2 rounded-lg text-xs font-medium border transition-colors", statusFilter === f.id ? "bg-primary/10 text-primary border-primary/30" : "bg-surface-card text-text-muted border-border hover:border-border-hover"], "class:list")}>${f.label}</a>`)}</div></div><!-- Portfolio Risk Overview (Phase 12F) -->${portfolioRisk && portfolioRisk.projects_at_risk > 0 && renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-4 flex flex-wrap items-center gap-4"><div class="flex items-center gap-2"><svg class="w-5 h-5 text-warning" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path></svg><span class="text-sm font-medium">${portfolioRisk.projects_at_risk} project${portfolioRisk.projects_at_risk !== 1 ? "s" : ""} at risk</span></div>${portfolioRisk.projects_critical > 0 && renderTemplate`<span class="text-xs px-2 py-0.5 rounded-full bg-red-500/15 text-red-400">${portfolioRisk.projects_critical} critical</span>`}${portfolioRisk.projects_high > 0 && renderTemplate`<span class="text-xs px-2 py-0.5 rounded-full bg-orange-500/15 text-orange-400">${portfolioRisk.projects_high} high</span>`}${portfolioRisk.projects_medium > 0 && renderTemplate`<span class="text-xs px-2 py-0.5 rounded-full bg-yellow-500/15 text-yellow-400">${portfolioRisk.projects_medium} medium</span>`}<span class="text-xs text-text-muted ml-auto">${portfolioRisk.total_active_risks} active risk${portfolioRisk.total_active_risks !== 1 ? "s" : ""} total</span></div>`}<!-- Projects Grid -->${projects.results.length === 0 ? renderTemplate`<div class="text-center py-16 bg-surface-card border border-border rounded-xl"><div class="w-16 h-16 bg-surface-elevated rounded-full flex items-center justify-center mx-auto mb-4"><svg class="w-8 h-8 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"></path></svg></div><p class="text-text-muted">${search ? "No projects match your search." : "No projects yet."}</p>${!search && can("projects", "create") && renderTemplate`<a href="/workspace/projects/new/" class="inline-block mt-4 text-sm text-primary hover:underline">Create your first project →</a>`}</div>` : renderTemplate`<div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">${projects.results.map((p) => renderTemplate`<a${addAttribute(`/workspace/projects/${p.id}/`, "href")} class="bg-surface-card border border-border rounded-xl p-4 hover:border-border-hover transition-colors group"><div class="flex items-start justify-between mb-2"><div class="min-w-0 flex-1"><h3 class="text-sm font-semibold group-hover:text-primary transition-colors truncate">${p.project_name}</h3><p class="text-xs text-text-muted font-mono mt-0.5">${p.project_number}</p></div><span${addAttribute(["text-xs px-2 py-0.5 rounded-full shrink-0 ml-2 font-medium", statusColors[p.status] || statusColors.active], "class:list")}>${statusLabel(p.status)}</span></div>${p.customer_name && renderTemplate`<p class="text-xs text-text-muted mb-1">🏢 ${p.customer_name}</p>`}${p.description && renderTemplate`<p class="text-xs text-text-muted line-clamp-2 mb-3">${p.description}</p>`}<div class="mb-3"><div class="flex items-center justify-between mb-1"><span class="text-xs text-text-muted">${p.completed_tasks}/${p.total_tasks} tasks</span><span class="text-xs font-medium">${p.progress_percentage}%</span></div><div class="h-1.5 bg-surface-elevated rounded-full overflow-hidden"><div class="h-full bg-primary rounded-full transition-all"${addAttribute(`width: ${p.progress_percentage}%`, "style")}></div></div></div><div class="flex items-center justify-between text-xs text-text-muted">${p.planned_start_date ? renderTemplate`<span>${formatDate(p.planned_start_date)} → ${formatDate(p.planned_end_date)}</span>` : renderTemplate`<span>${formatDate(p.created_at)}</span>`}<div class="flex items-center gap-2">${projectRiskMap[p.id] && renderTemplate`<span${addAttribute(["inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border", riskBadgeColors[projectRiskMap[p.id].level] || riskBadgeColors.low], "class:list")}>⚠ ${projectRiskMap[p.id].level}</span>`}${p.rfq_count > 0 && renderTemplate`<span class="inline-flex items-center gap-1 bg-blue-500/10 text-blue-400 px-2 py-0.5 rounded-full text-xs">${p.rfq_count} RFQ${p.rfq_count !== 1 ? "s" : ""}</span>`}</div></div></a>`)}</div>`}</div>` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/projects/index.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/projects/index.astro";
var $$url = "/workspace/projects/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/projects/index@_@astro
var page = () => projects_exports;
//#endregion
export { page };
