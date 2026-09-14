globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, a as Fragment, d as renderTemplate, h as maybeRenderHead, i as renderComponent, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_vltqn-pJ.mjs";
import { a as getProjectStatusExportData, n as getCustomersForSelector, r as getManagementAttentionItems, s as getProjectsForCustomer, t as getCustomerSummary } from "./project-status-service_Dtx9w9mJ.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/reports/index.astro
var reports_exports = /* @__PURE__ */ __exportAll({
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
	if (!user.company_id) return Astro.redirect("/workspace");
	if (!can("reports", "view")) return Astro.redirect("/workspace/403/");
	const db = env.DB;
	const companyId = user.company_id;
	const selectedCustomerId = Astro.url.searchParams.get("customer") || null;
	const projectStatus = Astro.url.searchParams.get("status") || "";
	const projectHealth = Astro.url.searchParams.get("health") || "";
	const searchQuery = Astro.url.searchParams.get("q") || "";
	const sortBy = Astro.url.searchParams.get("sort") || "";
	const sortDir = Astro.url.searchParams.get("dir") || "desc";
	const currentPage = parseInt(Astro.url.searchParams.get("page") || "1", 10) || 1;
	if ((Astro.url.searchParams.get("export") || "") === "csv") {
		const exportData = await getProjectStatusExportData(db, companyId, {
			customer_id: selectedCustomerId,
			project_status: projectStatus || void 0,
			project_health: projectHealth || void 0,
			search: searchQuery || void 0
		});
		const csvLines = [[
			"Customer",
			"Project Number",
			"Project Name",
			"Project Status",
			"Project Health",
			"Created By",
			"Project Progress",
			"Current Phase",
			"Current Task",
			"Project Start Date",
			"Project Target Date",
			"Project Estimated End",
			"Task",
			"Department",
			"Task Owner",
			"Task Status",
			"Task Target Date",
			"Task Completion Date",
			"Days Overdue",
			"Block Reason"
		].join(",")];
		for (const row of exportData) csvLines.push([
			`"${row.customer}"`,
			`"${row.project_number}"`,
			`"${row.project_name}"`,
			`"${row.project_status}"`,
			`"${row.project_health}"`,
			`"${row.project_manager}"`,
			`"${row.project_progress}"`,
			`"${row.current_phase}"`,
			`"${row.current_task}"`,
			`"${row.project_start_date}"`,
			`"${row.project_target_date}"`,
			`"${row.project_estimated_end}"`,
			`"${row.task}"`,
			`"${row.department}"`,
			`"${row.task_owner}"`,
			`"${row.task_status}"`,
			`"${row.task_target_date}"`,
			`"${row.task_completion_date}"`,
			`"${row.days_overdue}"`,
			`"${row.block_reason}"`
		].join(","));
		const csv = csvLines.join("\n");
		return new Response(csv, { headers: {
			"Content-Type": "text/csv; charset=utf-8",
			"Content-Disposition": `attachment; filename="customer-project-status_${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}.csv"`
		} });
	}
	const filters = {
		customer_id: selectedCustomerId,
		project_status: projectStatus || void 0,
		project_health: projectHealth || void 0,
		search: searchQuery || void 0,
		sort_by: sortBy || void 0,
		sort_dir: sortDir,
		page: currentPage,
		page_size: 25
	};
	let customers = [];
	let summary = null;
	let projectsResult = {
		projects: [],
		total: 0,
		page: 1,
		page_size: 25,
		total_pages: 0
	};
	let projects = [];
	let attention = null;
	let dataError = "";
	try {
		[customers, summary, projectsResult, attention] = await Promise.all([
			getCustomersForSelector(db, companyId),
			getCustomerSummary(db, companyId, selectedCustomerId),
			getProjectsForCustomer(db, companyId, filters),
			getManagementAttentionItems(db, companyId, selectedCustomerId)
		]);
		projects = projectsResult.projects;
	} catch (e) {
		console.error("[Customer Project Status Error]", e);
		dataError = e.message || "Unable to load project status. Please try again.";
	}
	const statusOptions = [
		{
			id: "",
			label: "All Statuses"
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
		},
		{
			id: "cancelled",
			label: "Cancelled"
		},
		{
			id: "archived",
			label: "Archived"
		}
	];
	const healthOptions = [
		{
			id: "",
			label: "All Health"
		},
		{
			id: "on_track",
			label: "On Track"
		},
		{
			id: "at_risk",
			label: "At Risk"
		},
		{
			id: "delayed",
			label: "Delayed"
		}
	];
	const sortOptions = [
		{
			id: "",
			label: "Last Updated"
		},
		{
			id: "project_name",
			label: "Project Name"
		},
		{
			id: "project_number",
			label: "Project Number"
		},
		{
			id: "progress",
			label: "Progress"
		},
		{
			id: "deadline",
			label: "Target Date"
		}
	];
	function statusLabel(s) {
		return s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
	}
	function healthColor(h) {
		switch (h) {
			case "on_track": return {
				bg: "bg-emerald-500/10",
				text: "text-emerald-400",
				dot: "bg-emerald-400"
			};
			case "at_risk": return {
				bg: "bg-amber-500/10",
				text: "text-amber-400",
				dot: "bg-amber-400"
			};
			case "delayed": return {
				bg: "bg-red-500/10",
				text: "text-red-400",
				dot: "bg-red-400"
			};
			case "completed": return {
				bg: "bg-blue-500/10",
				text: "text-blue-400",
				dot: "bg-blue-400"
			};
			case "on_hold": return {
				bg: "bg-gray-500/10",
				text: "text-gray-400",
				dot: "bg-gray-400"
			};
			default: return {
				bg: "bg-gray-500/10",
				text: "text-gray-400",
				dot: "bg-gray-400"
			};
		}
	}
	function statusColor(s) {
		switch (s) {
			case "active": return "bg-emerald-500/10 text-emerald-400";
			case "planning": return "bg-blue-500/10 text-blue-400";
			case "on_hold":
			case "cancelled": return "bg-amber-500/10 text-amber-400";
			case "completed":
			case "archived": return "bg-primary/10 text-primary";
			default: return "bg-gray-500/10 text-gray-400";
		}
	}
	function buildUrl(params) {
		const url = new URL(Astro.url);
		for (const [k, v] of Object.entries(params)) if (v) url.searchParams.set(k, v);
		else url.searchParams.delete(k);
		return url.pathname + url.search;
	}
	function healthSortWeight(h) {
		switch (h) {
			case "delayed": return 0;
			case "at_risk": return 1;
			case "on_track": return 2;
			case "on_hold": return 3;
			case "completed": return 4;
			default: return 5;
		}
	}
	if (!sortBy) projects.sort((a, b) => {
		const wa = healthSortWeight(a.health);
		const wb = healthSortWeight(b.health);
		if (wa !== wb) return wa - wb;
		if (a.blocked_status && !b.blocked_status) return -1;
		if (!a.blocked_status && b.blocked_status) return 1;
		return 0;
	});
	const hasAttention = attention && (attention.overdue_tasks.length > 0 || attention.at_risk_tasks.length > 0 || attention.blocked_tasks.length > 0 || attention.projects_at_risk.length > 0);
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": "Customer Project Status",
		"user": user
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="space-y-6"><!-- Header --><div class="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4"><div><h1 class="heading-1-workspace">Customer Project Status</h1><p class="text-text-muted text-sm mt-1">Complete customer-wise project execution status, task progress, ownership, dates, delays and bottlenecks.</p></div><a${addAttribute(buildUrl({ export: "csv" }), "href")} class="inline-flex items-center gap-2 px-4 py-2.5 bg-surface-card hover:bg-surface-elevated border border-border rounded-lg text-sm font-medium transition-colors text-text-muted hover:text-text"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"></path><path d="M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 11l5 5 5-5"></path></svg>Export CSV</a></div><!-- Filters --><form method="GET" class="flex flex-col lg:flex-row gap-3 p-4 bg-surface-card border border-border rounded-xl"><!-- Customer Selector --><div class="flex-1 min-w-[200px]"><select name="customer" onchange="this.form.submit()" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"><option value="">All Customers</option>${customers.map((c) => renderTemplate`<option${addAttribute(c.id, "value")}${addAttribute(selectedCustomerId === c.id, "selected")}>${c.customer_name}</option>`)}</select></div><!-- Status --><select name="status" onchange="this.form.submit()" class="px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary">${statusOptions.map((o) => renderTemplate`<option${addAttribute(o.id, "value")}${addAttribute(projectStatus === o.id, "selected")}>${o.label}</option>`)}</select><!-- Health --><select name="health" onchange="this.form.submit()" class="px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary">${healthOptions.map((o) => renderTemplate`<option${addAttribute(o.id, "value")}${addAttribute(projectHealth === o.id, "selected")}>${o.label}</option>`)}</select><!-- Sort --><select name="sort" onchange="this.form.submit()" class="px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary">${sortOptions.map((o) => renderTemplate`<option${addAttribute(o.id, "value")}${addAttribute(sortBy === o.id, "selected")}>${o.label}</option>`)}</select><!-- Search --><div class="relative flex-1 min-w-[200px]"><svg class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"></circle><path d="M21 21l-4.35-4.35"></path></svg><input type="text" name="q"${addAttribute(searchQuery, "value")} placeholder="Search projects..." class="w-full pl-10 pr-4 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"></div>${(selectedCustomerId || projectStatus || projectHealth || searchQuery || sortBy) && renderTemplate`<a href="/workspace/reports/" class="px-3 py-2.5 text-sm text-text-muted hover:text-text border border-border rounded-lg hover:bg-surface-elevated transition-colors text-center">Clear</a>`}</form><!-- Error State -->${dataError && renderTemplate`<div class="p-4 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400 text-sm"><p class="font-medium">Error</p><p>${dataError}</p></div>`}${!dataError && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`<!-- Customer Summary Metrics -->${summary && (selectedCustomerId || projects.length > 0) && renderTemplate`<div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-3">${selectedCustomerId && summary.customer_name && renderTemplate`<div class="col-span-2 sm:col-span-3 md:col-span-4 lg:col-span-7 pb-1"><p class="text-xs text-text-muted uppercase tracking-wide">Customer</p><p class="text-lg font-semibold text-text">${summary.customer_name}</p></div>`}<div class="p-3 bg-surface-card border border-border rounded-lg"><p class="text-xs text-text-muted">Total Projects</p><p class="text-xl font-bold text-text">${summary.total_projects}</p></div><div class="p-3 bg-surface-card border border-border rounded-lg"><p class="text-xs text-text-muted">Active</p><p class="text-xl font-bold text-emerald-400">${summary.active_projects}</p></div><div class="p-3 bg-surface-card border border-border rounded-lg"><p class="text-xs text-text-muted">Completed</p><p class="text-xl font-bold text-blue-400">${summary.completed_projects}</p></div><div class="p-3 bg-surface-card border border-border rounded-lg"><p class="text-xs text-text-muted">At Risk</p><p class="text-xl font-bold text-amber-400">${summary.at_risk_projects}</p></div><div class="p-3 bg-surface-card border border-border rounded-lg"><p class="text-xs text-text-muted">Delayed</p><p class="text-xl font-bold text-red-400">${summary.delayed_projects}</p></div><div class="p-3 bg-surface-card border border-border rounded-lg"><p class="text-xs text-text-muted">Blocked</p><p class="text-xl font-bold text-red-400">${summary.blocked_projects}</p></div><div class="p-3 bg-surface-card border border-border rounded-lg"><p class="text-xs text-text-muted">Completion</p><p class="text-xl font-bold text-primary">${summary.overall_completion}%</p></div></div>`}<!-- Management Attention -->${hasAttention && renderTemplate`<div class="bg-surface-card border border-border rounded-xl overflow-hidden"><div class="px-5 py-4 border-b border-border"><h2 class="text-base font-semibold text-text flex items-center gap-2"><svg class="w-5 h-5 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 9v2m0 4h.01M5.07 19h13.86c1.54 0 2.5-1.67 1.73-2.99L13.73 4.01c-.77-1.33-2.69-1.33-3.46 0L3.34 16.01C2.57 17.33 3.53 19 5.07 19z"></path></svg>Management Attention</h2></div><div class="p-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4"><!-- Overdue Tasks -->${attention.overdue_tasks.length > 0 && renderTemplate`<div class="space-y-2"><h3 class="text-xs font-semibold text-red-400 uppercase tracking-wide">Overdue Tasks (${attention.overdue_tasks.length})</h3><div class="space-y-2 max-h-48 overflow-y-auto">${attention.overdue_tasks.slice(0, 10).map((t) => renderTemplate`<div class="p-2.5 bg-red-500/5 border border-red-500/20 rounded-lg text-xs"><p class="font-medium text-text truncate">${t.project_number}</p><p class="text-text-muted truncate">${t.task_name}</p><p class="text-red-400 font-medium mt-1">${t.days_overdue} days overdue</p>${t.owner && renderTemplate`<p class="text-text-muted">Owner: ${t.owner}</p>`}</div>`)}</div></div>`}<!-- At-Risk Tasks -->${attention.at_risk_tasks.length > 0 && renderTemplate`<div class="space-y-2"><h3 class="text-xs font-semibold text-amber-400 uppercase tracking-wide">At-Risk Tasks (${attention.at_risk_tasks.length})</h3><div class="space-y-2 max-h-48 overflow-y-auto">${attention.at_risk_tasks.slice(0, 10).map((t) => renderTemplate`<div class="p-2.5 bg-amber-500/5 border border-amber-500/20 rounded-lg text-xs"><p class="font-medium text-text truncate">${t.project_number}</p><p class="text-text-muted truncate">${t.task_name}</p><p class="text-amber-400 font-medium mt-1">Due in ${t.days_remaining} day${t.days_remaining !== 1 ? "s" : ""}</p>${t.owner && renderTemplate`<p class="text-text-muted">Owner: ${t.owner}</p>`}</div>`)}</div></div>`}<!-- Blocked Tasks -->${attention.blocked_tasks.length > 0 && renderTemplate`<div class="space-y-2"><h3 class="text-xs font-semibold text-red-400 uppercase tracking-wide">Blocked Tasks (${attention.blocked_tasks.length})</h3><div class="space-y-2 max-h-48 overflow-y-auto">${attention.blocked_tasks.slice(0, 10).map((t) => renderTemplate`<div class="p-2.5 bg-red-500/5 border border-red-500/20 rounded-lg text-xs"><p class="font-medium text-text truncate">${t.project_number}</p><p class="text-text-muted truncate">${t.task_name}</p>${t.reason && renderTemplate`<p class="text-red-300 mt-1">Reason: ${t.reason}</p>`}${t.owner && renderTemplate`<p class="text-text-muted">Owner: ${t.owner}</p>`}</div>`)}</div></div>`}<!-- Projects At Risk -->${attention.projects_at_risk.length > 0 && renderTemplate`<div class="space-y-2"><h3 class="text-xs font-semibold text-amber-400 uppercase tracking-wide">Projects At Risk (${attention.projects_at_risk.length})</h3><div class="space-y-2 max-h-48 overflow-y-auto">${attention.projects_at_risk.slice(0, 10).map((p) => renderTemplate`<div class="p-2.5 bg-amber-500/5 border border-amber-500/20 rounded-lg text-xs"><p class="font-medium text-text truncate">${p.project_number}</p><p class="text-text-muted truncate">${p.project_name}</p><div class="flex items-center gap-2 mt-1"><span${addAttribute(`inline-flex items-center gap-1 ${healthColor(p.health).text}`, "class")}><span${addAttribute(`w-1.5 h-1.5 rounded-full ${healthColor(p.health).dot}`, "class")}></span>${statusLabel(p.health)}</span><span class="text-text-muted">${p.progress_percentage}%</span></div>${p.current_phase && renderTemplate`<p class="text-text-muted mt-0.5">Phase: ${p.current_phase}</p>`}</div>`)}</div></div>`}</div></div>`}<!-- Projects --><div class="space-y-2"><div class="flex items-center justify-between"><h2 class="text-base font-semibold text-text">Projects (${projectsResult.total})</h2><div class="flex gap-2"><button id="expand-all-btn" class="px-3 py-1.5 text-xs text-text-muted hover:text-text border border-border rounded-lg hover:bg-surface-elevated transition-colors">Expand All</button><button id="collapse-all-btn" class="px-3 py-1.5 text-xs text-text-muted hover:text-text border border-border rounded-lg hover:bg-surface-elevated transition-colors">Collapse All</button></div></div>${projects.length === 0 && !dataError && renderTemplate`<div class="p-8 text-center bg-surface-card border border-border rounded-xl"><p class="text-text-muted">${selectedCustomerId ? "No projects found for this customer." : searchQuery ? "No projects match the selected filters." : "Select a customer to view project status."}</p></div>`}${projects.map((p) => renderTemplate`<div class="project-card bg-surface-card border border-border rounded-xl overflow-hidden"${addAttribute(p.id, "data-project-id")}><!-- Project Summary Row (Always Visible) --><button class="project-toggle w-full text-left px-5 py-4 hover:bg-surface-elevated/50 transition-colors"${addAttribute(`detail-${p.id}`, "data-target")}><div class="flex flex-col lg:flex-row lg:items-center gap-3"><!-- Expand icon + Project info --><div class="flex items-start gap-3 flex-1 min-w-0"><svg class="toggle-icon w-4 h-4 mt-1 text-text-muted transition-transform flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 5l7 7-7 7"></path></svg><div class="min-w-0 flex-1"><div class="flex items-center gap-2 flex-wrap"><span class="text-xs text-text-muted font-mono">${p.project_number}</span><span${addAttribute(`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium ${healthColor(p.health).bg} ${healthColor(p.health).text}`, "class")}><span${addAttribute(`w-1.5 h-1.5 rounded-full ${healthColor(p.health).dot}`, "class")}></span>${statusLabel(p.health)}</span><span${addAttribute(`px-2 py-0.5 rounded text-xs font-medium ${statusColor(p.status)}`, "class")}>${statusLabel(p.status)}</span>${p.blocked_status && renderTemplate`<span class="px-2 py-0.5 rounded text-xs font-medium bg-red-500/15 text-red-400">Blocked</span>`}</div><p class="font-medium text-text mt-1 truncate">${p.project_name}</p>${p.customer_name && !selectedCustomerId && renderTemplate`<p class="text-xs text-text-muted mt-0.5">${p.customer_name}</p>`}</div></div><!-- Key metrics --><div class="flex items-center gap-4 lg:gap-6 flex-wrap text-xs"><div class="text-center"><p class="text-text-muted">Progress</p><p class="font-semibold text-text">${p.progress_percentage}%</p></div><div class="text-center"><p class="text-text-muted">Tasks</p><p class="font-semibold text-text">${p.completed_tasks}/${p.total_tasks}</p></div>${p.overdue_tasks > 0 && renderTemplate`<div class="text-center"><p class="text-text-muted">Overdue</p><p class="font-semibold text-red-400">${p.overdue_tasks}</p></div>`}${p.blocked_tasks > 0 && renderTemplate`<div class="text-center"><p class="text-text-muted">Blocked</p><p class="font-semibold text-red-400">${p.blocked_tasks}</p></div>`}${p.days_overdue && p.days_overdue > 0 && renderTemplate`<div class="text-center"><p class="text-text-muted">Project</p><p class="font-semibold text-red-400">${p.days_overdue}d late</p></div>`}${p.days_remaining !== null && p.days_remaining >= 0 && !p.days_overdue && renderTemplate`<div class="text-center"><p class="text-text-muted">Remaining</p><p class="font-semibold text-text">${p.days_remaining}d</p></div>`}<div class="text-center hidden sm:block"><p class="text-text-muted">Created By</p><p class="font-semibold text-text truncate max-w-[100px]">${p.project_manager || "—"}</p></div></div></div><!-- Progress bar --><div class="mt-3 ml-7 h-1.5 bg-surface-elevated rounded-full overflow-hidden"><div${addAttribute(`h-full rounded-full transition-all ${p.health === "delayed" ? "bg-red-400" : p.health === "at_risk" ? "bg-amber-400" : "bg-emerald-400"}`, "class")}${addAttribute(`width: ${p.progress_percentage}%`, "style")}></div></div></button><!-- Expanded Detail (Hidden by default) --><div${addAttribute(`detail-${p.id}`, "id")} class="project-detail hidden border-t border-border"><div class="p-5 space-y-5"${addAttribute(p.id, "data-project-id")} data-lazy="true"><!-- Loading indicator (replaced by JS) --><div class="detail-loading flex items-center justify-center py-8"><div class="flex items-center gap-2 text-text-muted text-sm"><svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path></svg>Loading project details...</div></div><!-- Detail content container --><div class="detail-content hidden"></div></div><!-- View Full Project Link --><div class="px-5 py-3 border-t border-border bg-surface-elevated/30"><a${addAttribute(`/workspace/projects/${p.id}/`, "href")} class="inline-flex items-center gap-2 text-sm text-primary hover:text-primary-hover font-medium transition-colors"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"></path></svg>View Full Project</a></div></div></div>`)}<!-- Pagination Controls -->${projectsResult.total_pages > 1 && renderTemplate`<div class="flex items-center justify-between pt-4 border-t border-border"><p class="text-xs text-text-muted">Showing ${(currentPage - 1) * 25 + 1}–${Math.min(currentPage * 25, projectsResult.total)} of ${projectsResult.total} projects</p><div class="flex items-center gap-1">${currentPage > 1 && renderTemplate`<a${addAttribute(buildUrl({ page: String(currentPage - 1) }), "href")} class="px-3 py-1.5 text-xs border border-border rounded-lg hover:bg-surface-elevated transition-colors text-text-muted hover:text-text">← Previous</a>`}${Array.from({ length: Math.min(projectsResult.total_pages, 7) }, (_, i) => {
		let pageNum;
		if (projectsResult.total_pages <= 7) pageNum = i + 1;
		else if (currentPage <= 4) pageNum = i + 1;
		else if (currentPage >= projectsResult.total_pages - 3) pageNum = projectsResult.total_pages - 6 + i;
		else pageNum = currentPage - 3 + i;
		return pageNum;
	}).map((pageNum) => renderTemplate`<a${addAttribute(buildUrl({ page: String(pageNum) }), "href")}${addAttribute(["px-3 py-1.5 text-xs rounded-lg border transition-colors", pageNum === currentPage ? "bg-primary text-white border-primary" : "border-border text-text-muted hover:bg-surface-elevated hover:text-text"], "class:list")}>${pageNum}</a>`)}${currentPage < projectsResult.total_pages && renderTemplate`<a${addAttribute(buildUrl({ page: String(currentPage + 1) }), "href")} class="px-3 py-1.5 text-xs border border-border rounded-lg hover:bg-surface-elevated transition-colors text-text-muted hover:text-text">Next →</a>`}</div></div>`}</div>` })}`}</div>` })}<script>
(function() {
  'use strict';

  // Expand/Collapse toggle
  document.querySelectorAll('.project-toggle').forEach(function(btn) {
    btn.addEventListener('click', function() {
      var targetId = btn.getAttribute('data-target');
      var detail = document.getElementById(targetId);
      var icon = btn.querySelector('.toggle-icon');
      if (!detail) return;

      var isHidden = detail.classList.contains('hidden');
      detail.classList.toggle('hidden');
      if (icon) icon.style.transform = isHidden ? 'rotate(90deg)' : '';

      // Lazy load detail content
      if (isHidden) {
        loadProjectDetail(detail);
      }
    });
  });

  // Expand All
  document.getElementById('expand-all-btn')?.addEventListener('click', function() {
    document.querySelectorAll('.project-detail').forEach(function(d) {
      d.classList.remove('hidden');
      var card = d.closest('.project-card');
      if (card) {
        var icon = card.querySelector('.toggle-icon');
        if (icon) icon.style.transform = 'rotate(90deg)';
      }
      loadProjectDetail(d);
    });
  });

  // Collapse All
  document.getElementById('collapse-all-btn')?.addEventListener('click', function() {
    document.querySelectorAll('.project-detail').forEach(function(d) {
      d.classList.add('hidden');
      var card = d.closest('.project-card');
      if (card) {
        var icon = card.querySelector('.toggle-icon');
        if (icon) icon.style.transform = '';
      }
    });
  });

  // Lazy-load project detail via API
  function loadProjectDetail(detailEl) {
    var container = detailEl.querySelector('[data-lazy]');
    if (!container || container.dataset.loaded === 'true') return;
    container.dataset.loaded = 'true';

    var projectId = container.dataset.projectId;
    if (!projectId) return;

    fetch('/workspace/api/project-status-detail?id=' + encodeURIComponent(projectId))
      .then(function(r) { return r.json(); })
      .then(function(data) {
        if (data.error) {
          container.querySelector('.detail-loading').innerHTML = '<p class="text-red-400 text-sm">Failed to load details: ' + data.error + '</p>';
          return;
        }
        renderProjectDetail(container, data);
      })
      .catch(function(err) {
        container.querySelector('.detail-loading').innerHTML = '<p class="text-red-400 text-sm">Failed to load project details.</p>';
      });
  }

  function renderProjectDetail(container, data) {
    var loading = container.querySelector('.detail-loading');
    var content = container.querySelector('.detail-content');
    if (loading) loading.classList.add('hidden');
    if (!content) return;
    content.classList.remove('hidden');

    var p = data.project;
    var tasks = data.tasks || [];
    var ms = data.management_summary;
    var bt = data.bottleneck;
    var pva = data.planned_vs_actual;
    var risks = data.risks || [];

    var html = '';

    // Management Summary + Bottleneck row
    html += '<div class="grid grid-cols-1 lg:grid-cols-2 gap-4">';

    // Management Summary
    html += '<div class="p-4 bg-surface-elevated/50 border border-border rounded-lg space-y-2">';
    html += '<h3 class="text-xs font-semibold text-text-muted uppercase tracking-wide">Management Summary</h3>';
    html += '<div class="grid grid-cols-2 gap-2 text-xs">';
    html += '<div><span class="text-text-muted">Status:</span> <span class="text-text font-medium">' + statusLabel(ms.current_status) + '</span></div>';
    html += '<div><span class="text-text-muted">Health:</span> <span class="font-medium ' + healthTextClass(ms.health) + '">' + statusLabel(ms.health) + '</span></div>';
    html += '<div><span class="text-text-muted">Phase:</span> <span class="text-text">' + (ms.current_phase || '—') + '</span></div>';
    html += '<div><span class="text-text-muted">Current Task:</span> <span class="text-text">' + (ms.current_task || '—') + '</span></div>';
    html += '<div><span class="text-text-muted">Progress:</span> <span class="text-text font-medium">' + ms.overall_progress + '%</span></div>';
    html += '<div><span class="text-text-muted">Open Tasks:</span> <span class="text-text">' + ms.open_tasks + '</span></div>';
    html += '<div><span class="text-text-muted">Overdue:</span> <span class="' + (ms.overdue_tasks > 0 ? 'text-red-400' : 'text-text') + ' font-medium">' + ms.overdue_tasks + '</span></div>';
    html += '<div><span class="text-text-muted">Blocked:</span> <span class="' + (ms.blocked_tasks > 0 ? 'text-red-400' : 'text-text') + ' font-medium">' + ms.blocked_tasks + '</span></div>';
    if (ms.current_owner) html += '<div><span class="text-text-muted">Owner:</span> <span class="text-text">' + ms.current_owner + '</span></div>';
    if (ms.main_issue) html += '<div class="col-span-2"><span class="text-text-muted">Issue:</span> <span class="text-amber-400 font-medium">' + ms.main_issue + '</span></div>';
    html += '</div>';
    html += '</div>';

    // Bottleneck + Planned vs Actual
    html += '<div class="space-y-4">';

    if (bt) {
      html += '<div class="p-4 bg-red-500/5 border border-red-500/20 rounded-lg space-y-1">';
      html += '<h3 class="text-xs font-semibold text-red-400 uppercase tracking-wide">Current Bottleneck</h3>';
      html += '<p class="text-sm font-medium text-text">' + bt.task_name + '</p>';
      html += '<div class="text-xs space-y-0.5">';
      if (bt.owner) html += '<p class="text-text-muted">Owner: <span class="text-text">' + bt.owner + '</span></p>';
      if (bt.target_date) html += '<p class="text-text-muted">Target: <span class="text-text">' + formatDateJS(bt.target_date) + '</span></p>';
      html += '<p class="text-text-muted">Status: <span class="text-red-400 font-medium">' + statusLabel(bt.status) + '</span></p>';
      if (bt.reason) html += '<p class="text-text-muted">Reason: <span class="text-amber-400">' + bt.reason + '</span></p>';
      html += '</div></div>';
    } else {
      html += '<div class="p-4 bg-emerald-500/5 border border-emerald-500/20 rounded-lg">';
      html += '<h3 class="text-xs font-semibold text-emerald-400 uppercase tracking-wide">Bottleneck</h3>';
      html += '<p class="text-sm text-text-muted mt-1">No active bottleneck</p>';
      html += '</div>';
    }

    // Planned vs Actual
    html += '<div class="p-4 bg-surface-elevated/50 border border-border rounded-lg">';
    html += '<h3 class="text-xs font-semibold text-text-muted uppercase tracking-wide mb-2">Planned vs Actual</h3>';
    html += '<div class="grid grid-cols-2 gap-2 text-xs">';
    html += '<div><span class="text-text-muted">Planned Start:</span> <span class="text-text">' + formatDateJS(pva.planned_start) + '</span></div>';
    html += '<div><span class="text-text-muted">Actual Start:</span> <span class="text-text">' + formatDateJS(pva.actual_start) + '</span></div>';
    if (pva.start_variance_days !== null) html += '<div class="col-span-2"><span class="text-text-muted">Start Variance:</span> <span class="' + (pva.start_variance_days > 0 ? 'text-amber-400' : 'text-emerald-400') + '">' + (pva.start_variance_days > 0 ? '+' : '') + pva.start_variance_days + ' days</span></div>';
    html += '<div><span class="text-text-muted">Planned End:</span> <span class="text-text">' + formatDateJS(pva.planned_end) + '</span></div>';
    html += '<div><span class="text-text-muted">Estimated End:</span> <span class="text-text">' + formatDateJS(pva.estimated_end) + '</span></div>';
    if (pva.end_variance_days !== null) html += '<div class="col-span-2"><span class="text-text-muted">End Variance:</span> <span class="' + (pva.end_variance_days > 0 ? 'text-red-400' : 'text-emerald-400') + '">' + (pva.end_variance_days > 0 ? '+' : '') + pva.end_variance_days + ' days</span></div>';
    if (pva.deadline) html += '<div class="col-span-2"><span class="text-text-muted">Customer Deadline:</span> <span class="text-text font-medium">' + formatDateJS(pva.deadline) + '</span></div>';
    html += '</div></div>';

    html += '</div>';
    html += '</div>';

    // Project Progress Summary
    html += '<div class="p-4 bg-surface-elevated/50 border border-border rounded-lg">';
    html += '<h3 class="text-xs font-semibold text-text-muted uppercase tracking-wide mb-2">Progress</h3>';
    html += '<div class="flex items-center gap-4 flex-wrap text-xs">';
    html += '<span class="text-text">Total: <strong>' + p.total_tasks + '</strong></span>';
    html += '<span class="text-emerald-400">Completed: <strong>' + p.completed_tasks + '</strong></span>';
    html += '<span class="text-blue-400">In Progress: <strong>' + p.in_progress_tasks + '</strong></span>';
    html += '<span class="text-text-muted">Pending: <strong>' + (p.total_tasks - p.completed_tasks - p.in_progress_tasks - p.blocked_tasks) + '</strong></span>';
    html += '<span class="text-red-400">Blocked: <strong>' + p.blocked_tasks + '</strong></span>';
    if (p.overdue_tasks > 0) html += '<span class="text-red-400">Overdue: <strong>' + p.overdue_tasks + '</strong></span>';
    html += '</div>';
    html += '<div class="mt-2 h-2 bg-surface-card rounded-full overflow-hidden flex">';
    var compPct = p.total_tasks > 0 ? (p.completed_tasks / p.total_tasks * 100) : 0;
    var ipPct = p.total_tasks > 0 ? (p.in_progress_tasks / p.total_tasks * 100) : 0;
    var blPct = p.total_tasks > 0 ? (p.blocked_tasks / p.total_tasks * 100) : 0;
    html += '<div class="h-full bg-emerald-400" style="width:' + compPct + '%"></div>';
    html += '<div class="h-full bg-blue-400" style="width:' + ipPct + '%"></div>';
    html += '<div class="h-full bg-red-400" style="width:' + blPct + '%"></div>';
    html += '</div>';
    html += '</div>';

    // Task Table
    if (tasks.length > 0) {
      html += '<div class="border border-border rounded-lg overflow-hidden">';
      html += '<div class="px-4 py-3 border-b border-border bg-surface-elevated/30">';
      html += '<h3 class="text-xs font-semibold text-text-muted uppercase tracking-wide">Tasks (' + tasks.length + ')</h3>';
      html += '</div>';
      html += '<div class="overflow-x-auto">';
      html += '<table class="w-full text-xs">';
      html += '<thead><tr class="border-b border-border bg-surface-elevated/20">';
      html += '<th class="px-3 py-2 text-left text-text-muted font-medium">Task</th>';
      html += '<th class="px-3 py-2 text-left text-text-muted font-medium">Phase</th>';
      html += '<th class="px-3 py-2 text-left text-text-muted font-medium">Department</th>';
      html += '<th class="px-3 py-2 text-left text-text-muted font-medium">Owner</th>';
      html += '<th class="px-3 py-2 text-left text-text-muted font-medium">Status</th>';
      html += '<th class="px-3 py-2 text-left text-text-muted font-medium">Start</th>';
      html += '<th class="px-3 py-2 text-left text-text-muted font-medium">Target</th>';
      html += '<th class="px-3 py-2 text-left text-text-muted font-medium">Completed</th>';
      html += '<th class="px-3 py-2 text-right text-text-muted font-medium">Days</th>';
      html += '<th class="px-3 py-2 text-left text-text-muted font-medium">Health</th>';
      html += '<th class="px-3 py-2 text-left text-text-muted font-medium">Block Reason</th>';
      html += '</tr></thead><tbody>';

      for (var i = 0; i < tasks.length; i++) {
        var t = tasks[i];
        var rowBg = t.status === 'blocked' ? 'bg-red-500/5' : t.days_overdue > 0 ? 'bg-amber-500/5' : '';
        html += '<tr class="border-b border-border/50 hover:bg-surface-elevated/30 ' + rowBg + ' cursor-pointer" onclick="window.location=\\'/workspace/projects/' + container.dataset.projectId + '/activities/' + t.id + '/\\'">';
        html += '<td class="px-3 py-2.5"><span class="font-medium text-text">' + taskStatusIconJS(t.status) + ' ' + t.task_name + '</span></td>';
        html += '<td class="px-3 py-2.5 text-text-muted">' + (t.phase || '—') + '</td>';
        html += '<td class="px-3 py-2.5 text-text-muted">' + (t.department || '—') + '</td>';
        html += '<td class="px-3 py-2.5 text-text-muted">' + (t.owner || '—') + '</td>';
        html += '<td class="px-3 py-2.5"><span class="inline-flex items-center px-1.5 py-0.5 rounded text-xs ' + taskStatusClass(t.status) + '">' + statusLabel(t.status) + '</span></td>';
        html += '<td class="px-3 py-2.5 text-text-muted">' + formatDateJS(t.planned_start) + '</td>';
        html += '<td class="px-3 py-2.5 text-text-muted">' + formatDateJS(t.planned_finish) + '</td>';
        html += '<td class="px-3 py-2.5 text-text-muted">' + formatDateJS(t.actual_finish) + '</td>';

        // Days column
        var daysText = '—';
        var daysClass = 'text-text-muted';
        if (t.days_overdue && t.days_overdue > 0) {
          daysText = t.days_overdue + 'd late';
          daysClass = 'text-red-400 font-medium';
        } else if (t.days_remaining !== null && t.days_remaining >= 0 && t.status !== 'completed' && t.status !== 'skipped') {
          daysText = t.days_remaining + 'd';
          daysClass = t.days_remaining <= 2 ? 'text-amber-400' : 'text-text';
        } else if (t.status === 'completed') {
          // Check if completed late
          if (t.actual_finish && t.planned_finish && t.actual_finish > t.planned_finish) {
            var lateDays = Math.round((new Date(t.actual_finish) - new Date(t.planned_finish)) / 86400000);
            daysText = lateDays + 'd late';
            daysClass = 'text-amber-400';
          } else {
            daysText = 'On time';
            daysClass = 'text-emerald-400';
          }
        }
        html += '<td class="px-3 py-2.5 text-right ' + daysClass + '">' + daysText + '</td>';

        html += '<td class="px-3 py-2.5"><span class="' + healthTextClassJS(t.health) + '">' + statusLabel(t.health) + '</span></td>';
        html += '<td class="px-3 py-2.5 text-text-muted max-w-[150px] truncate">' + (t.block_reason || '—') + '</td>';
        html += '</tr>';
      }

      html += '</tbody></table></div></div>';
    }

    // Timeline link
    html += '<div class="flex items-center gap-4 pt-2">';
    html += '<a href="/workspace/projects/' + container.dataset.projectId + '/#timeline" class="inline-flex items-center gap-1.5 text-xs text-primary hover:text-primary-hover font-medium transition-colors">';
    html += '<svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>';
    html += 'View Timeline</a>';
    html += '<a href="/workspace/projects/' + container.dataset.projectId + '/#documents" class="inline-flex items-center gap-1.5 text-xs text-primary hover:text-primary-hover font-medium transition-colors">';
    html += '<svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>';
    html += 'View Documents</a>';
    html += '<a href="/workspace/projects/' + container.dataset.projectId + '/#team" class="inline-flex items-center gap-1.5 text-xs text-primary hover:text-primary-hover font-medium transition-colors">';
    html += '<svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"/></svg>';
    html += 'View Team</a>';
    html += '</div>';

    content.innerHTML = html;
  }

  // Helper functions for JS rendering
  function statusLabel(s) {
    if (!s) return '—';
    return s.replace(/_/g, ' ').replace(/\\b\\w/g, function(c) { return c.toUpperCase(); });
  }

  function formatDateJS(d) {
    if (!d) return '—';
    try {
      return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
    } catch (e) { return d; }
  }

  function healthTextClass(h) {
    switch (h) {
      case 'on_track': return 'text-emerald-400';
      case 'at_risk': return 'text-amber-400';
      case 'delayed': return 'text-red-400';
      case 'completed': return 'text-blue-400';
      default: return 'text-gray-400';
    }
  }
  var healthTextClassJS = healthTextClass;

  function taskStatusIconJS(s) {
    switch (s) {
      case 'completed': return '✓';
      case 'in_progress': return '🔵';
      case 'not_started': case 'submitted': return '○';
      case 'blocked': return '🔴';
      case 'skipped': return '⏭';
      default: return '○';
    }
  }

  function taskStatusClass(s) {
    switch (s) {
      case 'completed': return 'bg-emerald-500/10 text-emerald-400';
      case 'in_progress': return 'bg-blue-500/10 text-blue-400';
      case 'blocked': return 'bg-red-500/10 text-red-400';
      case 'not_started': return 'bg-gray-500/10 text-gray-400';
      case 'submitted': return 'bg-purple-500/10 text-purple-400';
      case 'skipped': return 'bg-gray-500/10 text-gray-400';
      default: return 'bg-gray-500/10 text-gray-400';
    }
  }
})();
<\/script>`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/reports/index.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/reports/index.astro";
var $$url = "/workspace/reports/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/reports/index@_@astro
var page = () => reports_exports;
//#endregion
export { page };
