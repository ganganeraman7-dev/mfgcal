globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, a as Fragment, d as renderTemplate, h as maybeRenderHead, i as renderComponent, v as defineScriptVars, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_P4n7uLxt.mjs";
import { i as getActivityDocumentCounts, s as getProjectDocumentCount } from "./service_D2XCH9K8.mjs";
import { i as listActivities, t as getActivitiesSummary } from "./activity-execution-service_CPO6Wkxi.mjs";
import { a as getProjectDetail } from "./project-execution-service_DyvaVQ2J.mjs";
import { i as getProjectCommentCount } from "./comments-service_C4echXcj.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/projects/[id]/index.astro
var _id__exports = /* @__PURE__ */ __exportAll({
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
	const projectId = Astro.params.id;
	const result = await getProjectDetail(db, user.company_id, projectId);
	if (!result.success || !result.data) return Astro.redirect("/workspace/projects/");
	const { project, kpi, schedule_variance, progress, milestones, template_name, calendar_name, customer, rfqs } = result.data;
	const isPlanning = project.status === "planning";
	const hasWonRfq = rfqs.some((r) => r.status === "won");
	const canStartExecution = isPlanning && hasWonRfq && project.source_template_id;
	const activitiesResult = await listActivities(db, user.company_id, {
		project_id: projectId,
		per_page: 50
	});
	const activities = activitiesResult.success ? activitiesResult.data.items : [];
	const activitiesPagination = activitiesResult.success ? activitiesResult.data : {
		total: 0,
		page: 1,
		per_page: 50,
		total_pages: 0
	};
	const summaryResult = await getActivitiesSummary(db, user.company_id, projectId);
	const activitySummary = summaryResult.success ? summaryResult.data : null;
	const projectDocCount = await getProjectDocumentCount(db, user.company_id, projectId);
	const projectCommentCount = await getProjectCommentCount(db, user.company_id, projectId);
	const activityIds = activities.map((a) => a.id);
	const activityDocCounts = activityIds.length > 0 ? await getActivityDocumentCounts(db, user.company_id, activityIds) : {};
	const canEdit = can("projects", "edit");
	const canDelete = can("projects", "delete");
	const todayStr = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
	function healthColor(health) {
		switch (health) {
			case "on_track": return "bg-success/10 text-success";
			case "at_risk": return "bg-warning/10 text-warning";
			case "delayed": return "bg-danger/10 text-danger";
			case "completed": return "bg-primary/10 text-primary";
			case "on_hold": return "bg-text-muted/10 text-text-muted";
		}
	}
	function healthLabel(health) {
		switch (health) {
			case "on_track": return "On Track";
			case "at_risk": return "At Risk";
			case "delayed": return "Delayed";
			case "completed": return "Completed";
			case "on_hold": return "On Hold";
		}
	}
	function healthIcon(health) {
		switch (health) {
			case "on_track": return "✓";
			case "at_risk": return "⚠";
			case "delayed": return "✕";
			case "completed": return "✓";
			case "on_hold": return "⏸";
		}
	}
	function statusColor(status) {
		switch (status) {
			case "planning": return "bg-blue-500/10 text-blue-400";
			case "active": return "bg-success/10 text-success";
			case "on_hold": return "bg-warning/10 text-warning";
			case "completed": return "bg-primary/10 text-primary";
			case "cancelled": return "bg-danger/10 text-danger";
			case "archived": return "bg-text-muted/10 text-text-muted";
			default: return "bg-primary/10 text-primary";
		}
	}
	function milestoneStatusColor(status) {
		switch (status) {
			case "reached": return "text-success";
			case "pending": return "text-blue-400";
			case "missed": return "text-danger";
			case "skipped": return "text-text-muted";
			default: return "text-text-muted";
		}
	}
	function milestoneStatusIcon(status, isOverdue) {
		if (status === "reached") return "✓";
		if (status === "missed") return "✕";
		if (status === "skipped") return "–";
		if (isOverdue) return "⚠";
		return "○";
	}
	function formatDate(d) {
		if (!d) return "—";
		return new Date(d).toLocaleDateString("en-IN", {
			day: "2-digit",
			month: "short",
			year: "numeric",
			timeZone: "Asia/Kolkata"
		});
	}
	function formatVariance(days) {
		if (days === null) return "—";
		if (days === 0) return "On time";
		if (days > 0) return `${days}d ahead`;
		return `${Math.abs(days)}d late`;
	}
	function varianceColor(days) {
		if (days === null) return "text-text-muted";
		if (days > 0) return "text-success";
		if (days < 0) return "text-danger";
		return "text-text";
	}
	function statusLabel(s) {
		return s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
	}
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": project.project_name,
		"user": user
	}, { "default": async ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="space-y-6 max-w-7xl mx-auto"><!-- ─── Navigation & Breadcrumbs ─────────────────────────────────────── --><nav class="flex items-center gap-2 text-sm text-text-muted"><a href="/workspace/projects/" class="hover:text-primary transition-colors">Projects</a><span>›</span><span class="text-text font-medium truncate max-w-[200px] sm:max-w-none">${project.project_name}</span></nav><!-- ─── Project Header ───────────────────────────────────────────────── --><div class="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4"><div class="min-w-0"><div class="flex items-center gap-3 flex-wrap"><h1 class="heading-1-workspace truncate">${project.project_name}</h1><span${addAttribute(["text-xs px-2.5 py-1 rounded-full font-medium", statusColor(project.status)], "class:list")}>${statusLabel(project.status)}</span><span${addAttribute(["text-xs px-2.5 py-1 rounded-full font-medium", healthColor(kpi.health)], "class:list")}>${healthIcon(kpi.health)} ${healthLabel(kpi.health)}</span></div><div class="flex items-center gap-4 mt-2 text-sm text-text-muted flex-wrap"><span class="font-mono text-xs bg-surface-elevated px-2 py-0.5 rounded">${project.project_number}</span>${customer && renderTemplate`<span>Customer: <strong class="text-text">${customer.company_name}</strong></span>`}${template_name && renderTemplate`<span>Template: ${template_name}</span>`}${calendar_name && renderTemplate`<span>Calendar: ${calendar_name}</span>`}</div>${project.description && renderTemplate`<p class="text-sm text-text-muted mt-2 max-w-2xl">${project.description}</p>`}</div><div class="flex items-center gap-2 flex-shrink-0">${canEdit && renderTemplate`<a${addAttribute(`/workspace/rfqs/new/?project_id=${project.id}`, "href")} class="px-3 py-2 border border-border text-sm rounded-lg hover:bg-surface-card transition-colors inline-flex items-center gap-1.5"><svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"></path></svg>New RFQ</a>`}</div></div><!-- ─── Planning Workspace Info Panel (when status=planning) ──────────── -->${isPlanning && renderTemplate`<div class="bg-blue-500/5 border border-blue-500/20 rounded-xl p-5"><div class="flex items-start gap-3"><div class="w-8 h-8 flex items-center justify-center rounded-full bg-blue-500/10 text-blue-400 flex-shrink-0 mt-0.5"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg></div><div class="flex-1"><h3 class="text-sm font-semibold text-blue-300">Project Execution has not started.</h3><p class="text-sm text-text-muted mt-1">Execution will become available after the linked RFQ is Won and you confirm project start.</p>${canStartExecution && renderTemplate`<div class="mt-3"><button id="start-execution-btn" class="px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors inline-flex items-center gap-2"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M5 3l14 9-14 9V3z"></path></svg>Start Project Execution</button><p class="text-xs text-text-muted mt-2">This will instantiate the project template, generate activities with scheduling, and transition the project to Active.</p></div>`}<!-- Start Execution Dialog (Modal) -->${canStartExecution && renderTemplate`<div id="start-execution-modal" class="fixed inset-0 z-50 hidden" role="dialog" aria-modal="true" aria-labelledby="exec-modal-title"><div id="exec-modal-backdrop" class="absolute inset-0 bg-black/60 backdrop-blur-sm"></div><div class="absolute inset-0 flex items-center justify-center p-4"><div class="bg-surface-card border border-border rounded-2xl shadow-xl w-full max-w-md p-6 relative"><h3 id="exec-modal-title" class="text-lg font-semibold mb-1">Start Project Execution</h3><p class="text-sm text-text-muted mb-5">Enter the scheduling parameters before generating activities.</p><div class="space-y-4"><div><label for="exec-start-date" class="block text-sm font-medium mb-1.5">Planned Start Date *</label><input type="date" id="exec-start-date" required class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"><p class="text-xs text-text-muted mt-1">When project execution should begin. Used as the scheduling anchor.</p></div><div><label for="exec-deadline" class="block text-sm font-medium mb-1.5">Customer Deadline</label><input type="date" id="exec-deadline" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"><p class="text-xs text-text-muted mt-1">Optional. Enables backward scheduling and deadline compliance tracking.</p></div></div><div id="exec-modal-error" class="hidden mt-4 p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger"></div><div class="bg-surface-elevated/50 border border-border rounded-lg p-3 mt-5"><p class="text-xs font-medium text-text-muted mb-1.5">This action will:</p><ul class="text-xs text-text-muted space-y-1 list-disc list-inside"><li>Generate Activities from the project template</li><li>Generate Milestones</li><li>Run the Scheduling Engine</li><li>Calculate the Critical Path</li><li>Activate the Timeline</li></ul></div><div class="flex gap-3 mt-5"><button id="exec-modal-confirm" class="flex-1 px-4 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors inline-flex items-center justify-center gap-2"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M5 3l14 9-14 9V3z"></path></svg>Confirm &amp; Start Execution</button><button id="exec-modal-cancel" class="px-4 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-elevated transition-colors">Cancel</button></div></div></div></div>`}${!hasWonRfq && rfqs.length > 0 && renderTemplate`<p class="text-xs text-text-muted mt-2">Waiting for an RFQ to reach Won status. Current RFQs: ${rfqs.length}</p>`}${rfqs.length === 0 && renderTemplate`<p class="text-xs text-text-muted mt-2">No RFQs created yet. <a${addAttribute(`/workspace/rfqs/new/?project_id=${project.id}`, "href")} class="text-primary hover:underline">Create an RFQ</a> to begin the quoting process.</p>`}</div></div></div>`}<!-- ─── RFQs Tab ─────────────────────────────────────────────────────── --><div class="bg-surface-card border border-border rounded-xl overflow-hidden"><div class="px-5 py-4 border-b border-border flex items-center justify-between"><div class="flex items-center gap-2"><h2 class="text-sm font-semibold">RFQs</h2><span class="text-xs bg-surface-elevated px-2 py-0.5 rounded-full text-text-muted">${rfqs.length}</span></div>${canEdit && renderTemplate`<a${addAttribute(`/workspace/rfqs/new/?project_id=${project.id}`, "href")} class="text-xs text-primary hover:underline inline-flex items-center gap-1"><svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"></path></svg>New RFQ</a>`}</div>${rfqs.length === 0 ? renderTemplate`<div class="px-5 py-8 text-center"><p class="text-sm text-text-muted">No RFQs linked to this project yet.</p>${canEdit && renderTemplate`<a${addAttribute(`/workspace/rfqs/new/?project_id=${project.id}`, "href")} class="inline-flex items-center gap-1.5 mt-3 px-4 py-2 bg-primary/10 text-primary text-sm rounded-lg hover:bg-primary/20 transition-colors"><svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"></path></svg>Create First RFQ</a>`}</div>` : renderTemplate`<div class="overflow-x-auto"><table class="w-full text-sm"><thead><tr class="bg-surface-elevated/50 text-text-muted"><th class="text-left px-4 py-2.5 text-xs font-medium">RFQ #</th><th class="text-left px-4 py-2.5 text-xs font-medium">Part</th><th class="text-left px-4 py-2.5 text-xs font-medium">Status</th><th class="text-left px-4 py-2.5 text-xs font-medium">Priority</th><th class="text-right px-4 py-2.5 text-xs font-medium">Value</th><th class="text-left px-4 py-2.5 text-xs font-medium">Created</th></tr></thead><tbody class="divide-y divide-border/50">${rfqs.map((rfq) => renderTemplate`<tr class="hover:bg-surface-elevated/30 transition-colors"><td class="px-4 py-3"><a${addAttribute(`/workspace/rfqs/${rfq.id}/`, "href")} class="text-primary hover:underline font-mono text-xs">${rfq.rfq_number}</a></td><td class="px-4 py-3 text-text max-w-[200px] truncate">${rfq.part_name || "—"}</td><td class="px-4 py-3"><span${addAttribute(["text-xs px-2 py-0.5 rounded-full font-medium", rfq.status === "won" ? "bg-success/10 text-success" : rfq.status === "lost" ? "bg-danger/10 text-danger" : rfq.status === "cancelled" ? "bg-text-muted/10 text-text-muted" : "bg-blue-500/10 text-blue-400"], "class:list")}>${statusLabel(rfq.status)}</span></td><td class="px-4 py-3 text-xs">${statusLabel(rfq.priority)}</td><td class="px-4 py-3 text-right text-xs">${rfq.estimated_value ? `${rfq.currency_code} ${rfq.estimated_value.toLocaleString()}` : "—"}</td><td class="px-4 py-3 text-xs text-text-muted">${formatDate(rfq.created_at)}</td></tr>`)}</tbody></table></div>`}</div><!-- ─── Execution Content (hidden when planning) ─────────────────────── -->${!isPlanning && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`<!-- ─── KPI Summary Cards ────────────────────────────────────────────── --><div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3"><div class="bg-surface-card border border-border rounded-xl p-4"><p class="text-xs text-text-muted">Progress</p><p class="text-2xl font-bold mt-1">${kpi.progress_percentage}%</p><div class="mt-2 h-1.5 bg-surface-elevated rounded-full overflow-hidden"><div class="h-full bg-primary rounded-full transition-all"${addAttribute(`width: ${kpi.progress_percentage}%`, "style")}></div></div></div><div class="bg-surface-card border border-border rounded-xl p-4"><p class="text-xs text-text-muted">On-Time</p><p${addAttribute(["text-2xl font-bold mt-1", kpi.on_time_percentage >= 80 ? "text-success" : kpi.on_time_percentage >= 60 ? "text-warning" : "text-danger"], "class:list")}>${kpi.on_time_percentage}%</p><p class="text-xs text-text-muted mt-1">${kpi.completed_tasks} of ${kpi.total_tasks} done</p></div><div class="bg-surface-card border border-border rounded-xl p-4"><p class="text-xs text-text-muted">In Progress</p><p class="text-2xl font-bold text-blue-400 mt-1">${kpi.in_progress_tasks}</p><p class="text-xs text-text-muted mt-1">tasks active</p></div><div class="bg-surface-card border border-border rounded-xl p-4"><p class="text-xs text-text-muted">Overdue</p><p${addAttribute(["text-2xl font-bold mt-1", kpi.overdue_tasks > 0 ? "text-danger" : "text-success"], "class:list")}>${kpi.overdue_tasks}</p><p class="text-xs text-text-muted mt-1">tasks late</p></div><div class="bg-surface-card border border-border rounded-xl p-4"><p class="text-xs text-text-muted">Critical Path</p><p class="text-2xl font-bold text-warning mt-1">${kpi.critical_path_tasks}</p><p class="text-xs text-text-muted mt-1">critical tasks</p></div><div class="bg-surface-card border border-border rounded-xl p-4"><p class="text-xs text-text-muted">Deadline</p>${kpi.days_to_deadline !== null ? renderTemplate`<p${addAttribute(["text-2xl font-bold mt-1", kpi.days_to_deadline >= 7 ? "text-success" : kpi.days_to_deadline >= 0 ? "text-warning" : "text-danger"], "class:list")}>${kpi.days_to_deadline >= 0 ? kpi.days_to_deadline : Math.abs(kpi.days_to_deadline)}</p>` : renderTemplate`<p class="text-2xl font-bold text-text-muted mt-1">—</p>`}<p class="text-xs text-text-muted mt-1">${kpi.days_to_deadline !== null ? kpi.days_to_deadline >= 0 ? "days left" : "days overdue" : "no deadline"}</p></div></div><!-- ─── Main Content: Two columns on desktop ─────────────────────────── --><div class="grid grid-cols-1 lg:grid-cols-3 gap-6"><!-- Left Column: Schedule Variance + Progress --><div class="lg:col-span-2 space-y-6"><!-- Planned vs Actual Summary --><div class="bg-surface-card border border-border rounded-xl p-5"><h2 class="text-sm font-semibold text-text mb-4">Planned vs Actual</h2><div class="grid grid-cols-1 sm:grid-cols-2 gap-4"><div class="space-y-3"><div class="flex items-center justify-between"><span class="text-xs text-text-muted">Planned Start</span><span class="text-sm font-medium">${formatDate(schedule_variance.planned_start)}</span></div><div class="flex items-center justify-between"><span class="text-xs text-text-muted">Actual Start</span><span class="text-sm font-medium">${formatDate(schedule_variance.actual_start)}</span></div><div class="flex items-center justify-between"><span class="text-xs text-text-muted">Start Variance</span><span${addAttribute(["text-sm font-medium", varianceColor(schedule_variance.start_variance_days)], "class:list")}>${formatVariance(schedule_variance.start_variance_days)}</span></div></div><div class="space-y-3"><div class="flex items-center justify-between"><span class="text-xs text-text-muted">Planned End</span><span class="text-sm font-medium">${formatDate(schedule_variance.planned_end)}</span></div><div class="flex items-center justify-between"><span class="text-xs text-text-muted">Estimated End</span><span class="text-sm font-medium">${formatDate(schedule_variance.estimated_end)}</span></div><div class="flex items-center justify-between"><span class="text-xs text-text-muted">End Variance</span><span${addAttribute(["text-sm font-medium", varianceColor(schedule_variance.end_variance_days)], "class:list")}>${formatVariance(schedule_variance.end_variance_days)}</span></div></div></div>${schedule_variance.tasks_early + schedule_variance.tasks_on_time + schedule_variance.tasks_late > 0 && renderTemplate`<div class="mt-4 pt-4 border-t border-border/50"><div class="flex items-center gap-6 text-xs"><div class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-success"></span><span class="text-text-muted">Early</span><span class="font-medium">${schedule_variance.tasks_early}</span></div><div class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-primary"></span><span class="text-text-muted">On Time</span><span class="font-medium">${schedule_variance.tasks_on_time}</span></div><div class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-danger"></span><span class="text-text-muted">Late</span><span class="font-medium">${schedule_variance.tasks_late}</span></div>${schedule_variance.average_task_delay_days !== 0 && renderTemplate`<div class="ml-auto"><span class="text-text-muted">Avg delay:</span><span${addAttribute(["font-medium ml-1", schedule_variance.average_task_delay_days > 0 ? "text-danger" : "text-success"], "class:list")}>${schedule_variance.average_task_delay_days > 0 ? "+" : ""}${schedule_variance.average_task_delay_days}d</span></div>`}</div></div>`}${schedule_variance.deadline && renderTemplate`<div class="mt-4 pt-4 border-t border-border/50 flex items-center justify-between"><span class="text-xs text-text-muted">Customer Deadline</span><span class="text-sm font-medium">${formatDate(schedule_variance.deadline)}</span></div>`}</div><!-- Progress Summary --><div class="bg-surface-card border border-border rounded-xl p-5"><div class="flex items-center justify-between mb-4"><h2 class="text-sm font-semibold text-text">Progress Summary</h2>${progress.last_completion && renderTemplate`<span class="text-xs text-text-muted">Last completed: ${formatDate(progress.last_completion)}</span>`}</div><div class="mb-4"><div class="flex items-center justify-between mb-1.5"><span class="text-xs text-text-muted">Overall Completion</span><span class="text-sm font-bold">${progress.overall_percentage}%</span></div><div class="h-3 bg-surface-elevated rounded-full overflow-hidden"><div class="h-full bg-primary rounded-full transition-all"${addAttribute(`width: ${progress.overall_percentage}%`, "style")}></div></div></div><div class="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-4"><div class="text-center p-2 rounded-lg bg-surface-elevated/50"><p class="text-lg font-bold text-success">${progress.status_breakdown.completed}</p><p class="text-xs text-text-muted">Done</p></div><div class="text-center p-2 rounded-lg bg-surface-elevated/50"><p class="text-lg font-bold text-blue-400">${progress.status_breakdown.in_progress}</p><p class="text-xs text-text-muted">Active</p></div><div class="text-center p-2 rounded-lg bg-surface-elevated/50"><p class="text-lg font-bold text-text-muted">${progress.status_breakdown.not_started}</p><p class="text-xs text-text-muted">Pending</p></div><div class="text-center p-2 rounded-lg bg-surface-elevated/50"><p class="text-lg font-bold text-danger">${progress.status_breakdown.blocked}</p><p class="text-xs text-text-muted">Blocked</p></div><div class="text-center p-2 rounded-lg bg-surface-elevated/50"><p class="text-lg font-bold text-text-muted">${progress.status_breakdown.skipped}</p><p class="text-xs text-text-muted">Skipped</p></div></div>${progress.category_breakdown.length > 1 && renderTemplate`<div class="space-y-2"><p class="text-xs text-text-muted font-medium uppercase tracking-wide">By Category</p>${progress.category_breakdown.map((cat) => renderTemplate`<div class="flex items-center gap-3"><span class="text-xs text-text-muted w-28 truncate">${cat.category}</span><div class="flex-1 h-2 bg-surface-elevated rounded-full overflow-hidden"><div class="h-full bg-primary/70 rounded-full"${addAttribute(`width: ${cat.percentage}%`, "style")}></div></div><span class="text-xs font-medium w-16 text-right">${cat.completed}/${cat.total}</span></div>`)}</div>`}${progress.completed_last_7_days > 0 && renderTemplate`<div class="mt-4 pt-3 border-t border-border/50"><span class="text-xs text-text-muted">Velocity: <span class="font-medium text-text">${progress.completed_last_7_days} tasks completed in last 7 days</span></span></div>`}</div></div><!-- Right Column: Milestones --><div class="space-y-6"><!-- Milestone Overview --><div class="bg-surface-card border border-border rounded-xl p-5"><h2 class="text-sm font-semibold text-text mb-4">Milestones</h2>${milestones.total === 0 ? renderTemplate`<p class="text-sm text-text-muted text-center py-4">No milestones defined.</p>` : renderTemplate`<div><div class="grid grid-cols-2 gap-3 mb-4"><div class="text-center p-2 rounded-lg bg-surface-elevated/50"><p class="text-lg font-bold text-success">${milestones.reached}</p><p class="text-xs text-text-muted">Reached</p></div><div class="text-center p-2 rounded-lg bg-surface-elevated/50"><p class="text-lg font-bold text-blue-400">${milestones.pending}</p><p class="text-xs text-text-muted">Pending</p></div></div>${milestones.missed > 0 && renderTemplate`<div class="mb-4 p-2.5 rounded-lg bg-danger/5 border border-danger/20"><p class="text-xs text-danger font-medium">${milestones.missed} milestone${milestones.missed > 1 ? "s" : ""} missed</p></div>`}${milestones.next_milestone && renderTemplate`<div class="mb-4 p-3 rounded-lg bg-primary/5 border border-primary/20"><p class="text-xs text-text-muted mb-0.5">Next Milestone</p><p class="text-sm font-medium">${milestones.next_milestone.milestone_name}</p><p class="text-xs text-text-muted mt-1">${formatDate(milestones.next_milestone.planned_date)}${milestones.next_milestone.is_critical && renderTemplate`<span class="ml-1.5 text-warning">● Critical</span>`}</p></div>`}<div class="space-y-2 max-h-80 overflow-y-auto">${milestones.milestones.map((m) => renderTemplate`<div${addAttribute(["flex items-start gap-2.5 p-2 rounded-lg", m.is_overdue ? "bg-danger/5" : ""], "class:list")}><span${addAttribute([
		"text-sm mt-0.5 flex-shrink-0",
		milestoneStatusColor(m.status),
		m.is_overdue && m.status === "pending" ? "text-danger" : ""
	], "class:list")}>${milestoneStatusIcon(m.status, m.is_overdue)}</span><div class="min-w-0 flex-1"><p class="text-sm truncate">${m.milestone_name}</p><div class="flex items-center gap-2 mt-0.5"><span class="text-xs text-text-muted">${formatDate(m.planned_date)}</span>${m.days_variance !== null && m.days_variance !== 0 && renderTemplate`<span${addAttribute(["text-xs font-medium", m.days_variance > 0 ? "text-danger" : "text-success"], "class:list")}>${m.days_variance > 0 ? `+${m.days_variance}d` : `${m.days_variance}d`}</span>`}${m.is_critical && renderTemplate`<span class="text-xs text-warning">● Critical</span>`}</div></div></div>`)}</div></div>`}</div><!-- Project Info Card --><div class="bg-surface-card border border-border rounded-xl p-5"><h2 class="text-sm font-semibold text-text mb-3">Project Info</h2><div class="space-y-2.5 text-sm"><div class="flex items-center justify-between"><span class="text-text-muted">Status</span><span${addAttribute(["text-xs px-2 py-0.5 rounded-full font-medium", statusColor(project.status)], "class:list")}>${statusLabel(project.status)}</span></div><div class="flex items-center justify-between"><span class="text-text-muted">Total Tasks</span><span class="font-medium">${project.total_tasks}</span></div><div class="flex items-center justify-between"><span class="text-text-muted">Completed</span><span class="font-medium">${project.completed_tasks}</span></div>${schedule_variance.planned_duration_days !== null && renderTemplate`<div class="flex items-center justify-between"><span class="text-text-muted">Duration</span><span class="font-medium">${schedule_variance.planned_duration_days} days</span></div>`}${template_name && renderTemplate`<div class="flex items-center justify-between"><span class="text-text-muted">Template</span><span class="font-medium truncate max-w-[140px]">${template_name}</span></div>`}<div class="flex items-center justify-between"><span class="text-text-muted">Created</span><span class="font-medium">${formatDate(project.created_at)}</span></div></div></div><!-- Project Documents Card (Phase 7.3) --><div class="bg-surface-card border border-border rounded-xl p-5"><div class="flex items-center justify-between mb-3"><h2 class="text-sm font-semibold text-text">Documents</h2><span class="text-xs text-text-muted">📎 ${projectDocCount}</span></div><div class="flex items-center gap-2"><button id="view-project-docs-btn" class="flex-1 px-3 py-2 text-xs font-medium border border-border rounded-lg hover:bg-surface-elevated transition-colors text-center">View Documents</button>${canEdit && renderTemplate`<button id="upload-project-doc-btn" class="flex-1 px-3 py-2 text-xs font-medium bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors text-center">Upload Document</button>`}</div></div><!-- Comments Card (Phase 7.3) --><div class="bg-surface-card border border-border rounded-xl p-5"><div class="flex items-center justify-between mb-3"><h2 class="text-sm font-semibold text-text">Comments</h2><span class="text-xs text-text-muted">💬 ${projectCommentCount}</span></div><div id="comments-section"><div id="comments-list" class="space-y-3 max-h-64 overflow-y-auto mb-3"><p class="text-xs text-text-muted text-center py-2">Loading comments...</p></div><div class="border-t border-border/50 pt-3"><div class="flex gap-2"><input type="text" id="comment-input" placeholder="Add a comment..." class="flex-1 px-3 py-2 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary"><button id="add-comment-btn" class="px-3 py-2 text-xs font-medium bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors">Post</button></div></div></div></div></div></div><!-- ─── Activities Grid ────────────────────────────────────────────────── --><div class="bg-surface-card border border-border rounded-xl p-5" id="activities-section"><div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4"><div><h2 class="text-sm font-semibold text-text">Activities</h2>${activitySummary && renderTemplate`<div class="flex items-center gap-3 mt-1 text-xs text-text-muted flex-wrap"><span>${activitySummary.total} total</span><span class="text-success">${activitySummary.by_status.completed} done</span><span class="text-blue-400">${activitySummary.by_status.in_progress} active</span>${activitySummary.overdue > 0 && renderTemplate`<span class="text-danger">${activitySummary.overdue} overdue</span>`}${activitySummary.critical > 0 && renderTemplate`<span class="text-warning">${activitySummary.critical} critical</span>`}</div>`}</div><div class="flex items-center gap-2"><input type="text" id="activity-search" placeholder="Search activities..." class="px-3 py-1.5 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary w-48"><select id="activity-status-filter" class="px-2 py-1.5 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary"><option value="">All Statuses</option><option value="not_started">Not Started</option><option value="in_progress">In Progress</option><option value="completed">Completed</option><option value="blocked">Blocked</option><option value="skipped">Skipped</option></select><select id="activity-priority-filter" class="hidden sm:block px-2 py-1.5 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary"><option value="">All Priorities</option><option value="critical">Critical</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select></div></div>${activities.length === 0 ? renderTemplate`<p class="text-sm text-text-muted text-center py-8">No activities in this project.</p>` : renderTemplate`<div class="overflow-x-auto -mx-5"><table class="w-full text-sm min-w-[1000px]"><thead><tr class="border-b border-border text-left text-xs text-text-muted uppercase tracking-wide"><th class="px-5 py-3 font-medium w-10">#</th><th class="px-3 py-3 font-medium">Activity</th><th class="px-3 py-3 font-medium w-24">Status</th><th class="px-3 py-3 font-medium w-16 text-center">Progress</th><th class="px-3 py-3 font-medium w-20">Priority</th><th class="px-3 py-3 font-medium w-28">Department</th><th class="px-3 py-3 font-medium w-28">Assigned To</th><th class="px-3 py-3 font-medium w-16 text-center">Docs</th><th class="px-3 py-3 font-medium w-24">Planned Start</th><th class="px-3 py-3 font-medium w-24">Planned End</th><th class="px-3 py-3 font-medium w-20 text-center">Duration</th><th class="px-3 py-3 font-medium w-16 text-center">Deps</th><th class="px-3 py-3 font-medium w-20 text-center">Indicators</th><th class="px-5 py-3 font-medium w-16 text-center">Actions</th></tr></thead><tbody id="activities-tbody">${activities.map((activity) => {
		const isOverdue = !!(activity.planned_finish && activity.planned_finish < todayStr && activity.status !== "completed" && activity.status !== "skipped");
		const isCritical = activity.is_critical === 1;
		return renderTemplate`<tr${addAttribute(["border-b border-border/50 hover:bg-surface-elevated/30 transition-colors cursor-pointer activity-row", isOverdue && "bg-danger/5"], "class:list")}${addAttribute(activity.id, "data-task-id")}${addAttribute(activity.status, "data-status")}${addAttribute(activity.priority, "data-priority")}${addAttribute(activity.assigned_department || "", "data-department")}><td class="px-5 py-3 text-text-muted font-mono text-xs">${activity.sequence_no}</td><td class="px-3 py-3"><div class="flex items-center gap-2 min-w-0"><span class="truncate font-medium text-text">${activity.task_name}</span>${activity.is_milestone === 1 && renderTemplate`<span class="text-xs text-primary" title="Milestone">◆</span>`}</div><span class="text-xs text-text-muted font-mono">${activity.task_code}</span></td><td class="px-3 py-3"><span${addAttribute([
			"text-xs px-2 py-0.5 rounded-full font-medium whitespace-nowrap",
			activity.status === "completed" && "bg-success/10 text-success",
			activity.status === "in_progress" && "bg-blue-500/10 text-blue-400",
			activity.status === "not_started" && "bg-surface-elevated text-text-muted",
			activity.status === "blocked" && "bg-danger/10 text-danger",
			activity.status === "skipped" && "bg-surface-elevated text-text-muted"
		], "class:list")}>${activity.status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}</span></td><td class="px-3 py-3 text-center"><div class="flex items-center gap-1.5"><div class="flex-1 h-1.5 bg-surface-elevated rounded-full overflow-hidden"><div class="h-full bg-primary rounded-full"${addAttribute(`width: ${activity.progress_percentage}%`, "style")}></div></div><span class="text-xs text-text-muted w-8 text-right">${activity.progress_percentage}%</span></div></td><td class="px-3 py-3"><span${addAttribute([
			"text-xs px-1.5 py-0.5 rounded font-medium",
			activity.priority === "critical" && "bg-danger/10 text-danger",
			activity.priority === "high" && "bg-warning/10 text-warning",
			activity.priority === "medium" && "bg-surface-elevated text-text-muted",
			activity.priority === "low" && "bg-surface-elevated text-text-muted"
		], "class:list")}>${activity.priority.charAt(0).toUpperCase() + activity.priority.slice(1)}</span></td><td class="px-3 py-3 text-xs text-text-muted truncate max-w-[120px]"><div class="flex items-center gap-1">${activity.assigned_department ? activity.assigned_department.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "—"}${activity.assignment_status === "unassigned" && renderTemplate`<span class="text-warning" title="Needs Assignment">⚠</span>`}</div></td><td class="px-3 py-3 text-xs text-text-muted truncate max-w-[120px]">${activity.assigned_user_id ? renderTemplate`<span class="flex items-center gap-1"><span class="w-1.5 h-1.5 rounded-full bg-success inline-block"></span><span>${activity.assignment_source === "auto" ? "Auto" : "Manual"}</span></span>` : renderTemplate`<span class="text-warning/70">Unassigned</span>`}</td><td class="px-3 py-3 text-center"><button class="text-xs text-text-muted hover:text-primary transition-colors activity-docs-btn"${addAttribute(activity.id, "data-task-id")}${addAttribute(activity.task_name, "data-task-name")} title="View activity documents">📎 ${activityDocCounts[activity.id] || 0}</button></td><td class="px-3 py-3 text-xs text-text-muted whitespace-nowrap">${formatDate(activity.planned_start)}</td><td class="px-3 py-3 text-xs text-text-muted whitespace-nowrap">${formatDate(activity.planned_finish)}</td><td class="px-3 py-3 text-xs text-text-muted text-center">${activity.estimated_duration_days}d</td><td class="px-3 py-3 text-center"><span class="text-xs text-text-muted">—</span></td><td class="px-3 py-3 text-center"><div class="flex items-center justify-center gap-1">${isOverdue && renderTemplate`<span class="text-danger text-xs" title="Overdue">⚠</span>`}${isCritical && renderTemplate`<span class="text-warning text-xs" title="Critical Path">★</span>`}</div></td><td class="px-5 py-3 text-center"><button class="text-xs text-primary hover:text-primary/80 font-medium activity-detail-btn"${addAttribute(activity.id, "data-task-id")} title="View Details">View</button></td></tr>`;
	})}</tbody></table></div>`}${activitiesPagination.total_pages > 1 && renderTemplate`<div class="flex items-center justify-between mt-4 pt-4 border-t border-border/50"><span class="text-xs text-text-muted">Showing ${(activitiesPagination.page - 1) * activitiesPagination.per_page + 1}–${Math.min(activitiesPagination.page * activitiesPagination.per_page, activitiesPagination.total)} of ${activitiesPagination.total}</span><div class="flex items-center gap-1">${activitiesPagination.page > 1 && renderTemplate`<a${addAttribute(`?page=${activitiesPagination.page - 1}#activities-section`, "href")} class="px-2.5 py-1 text-xs border border-border rounded hover:bg-surface-elevated">← Prev</a>`}${activitiesPagination.page < activitiesPagination.total_pages && renderTemplate`<a${addAttribute(`?page=${activitiesPagination.page + 1}#activities-section`, "href")} class="px-2.5 py-1 text-xs border border-border rounded hover:bg-surface-elevated">Next →</a>`}</div></div>`}</div><!-- ─── Timeline & Gantt Chart (Phase 7.4) ────────────────────────────── --><div class="bg-surface-card border border-border rounded-xl overflow-hidden" id="timeline-section"><div class="px-5 py-4 border-b border-border flex items-center justify-between"><div class="flex items-center gap-2"><h2 class="text-sm font-semibold text-text">Timeline</h2><span class="text-xs bg-surface-elevated px-2 py-0.5 rounded-full text-text-muted" id="timeline-task-count">${activities.length} activities</span></div><div class="flex items-center gap-2"><!-- Zoom controls --><div class="flex items-center gap-1 border border-border rounded-lg overflow-hidden"><button id="gantt-zoom-out" class="px-2 py-1 text-xs hover:bg-surface-elevated transition-colors" title="Zoom Out">−</button><span id="gantt-zoom-label" class="px-2 py-1 text-xs text-text-muted border-x border-border">Week</span><button id="gantt-zoom-in" class="px-2 py-1 text-xs hover:bg-surface-elevated transition-colors" title="Zoom In">+</button></div><!-- Toggle critical path highlight --><button id="gantt-toggle-critical" class="px-2.5 py-1 text-xs border border-border rounded-lg hover:bg-surface-elevated transition-colors inline-flex items-center gap-1" title="Highlight Critical Path"><span class="text-warning">★</span> Critical</button><!-- Today button --><button id="gantt-goto-today" class="px-2.5 py-1 text-xs border border-border rounded-lg hover:bg-surface-elevated transition-colors" title="Scroll to Today">Today</button>${canEdit && renderTemplate`<button id="gantt-recalculate" class="px-2.5 py-1 text-xs bg-primary/10 text-primary border border-primary/30 rounded-lg hover:bg-primary/20 transition-colors inline-flex items-center gap-1" title="Recalculate Schedule"><svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"></path></svg>Recalculate</button>`}</div></div><!-- Gantt Chart Container --><div class="relative overflow-hidden" id="gantt-container" style="min-height: 300px;"><!-- Left panel: Activity labels (fixed) --><div class="absolute left-0 top-0 bottom-0 w-[200px] bg-surface-card border-r border-border z-10 overflow-y-auto" id="gantt-labels"><div class="h-8 border-b border-border bg-surface-elevated/50 flex items-center px-3"><span class="text-xs text-text-muted font-medium">Activity</span></div><div id="gantt-label-rows">${activities.filter((a) => a.planned_start && a.planned_finish).map((activity) => renderTemplate`<div${addAttribute(["h-7 flex items-center px-3 border-b border-border/30 text-xs truncate", activity.is_critical === 1 ? "font-medium" : "text-text-muted"], "class:list")}${addAttribute(activity.task_name, "title")}>${activity.is_milestone === 1 && renderTemplate`<span class="text-primary mr-1">◆</span>`}<span class="truncate">${activity.task_name}</span></div>`)}</div></div><!-- Right panel: Gantt timeline (scrollable) --><div class="ml-[200px] overflow-x-auto overflow-y-auto" id="gantt-timeline-scroll" style="max-height: 500px;"><!-- Time scale header --><div class="h-8 bg-surface-elevated/50 border-b border-border sticky top-0 z-5" id="gantt-timescale"><!-- Populated via JS --></div><!-- Activity bars --><div class="relative" id="gantt-bars-container"><!-- Today marker (positioned via JS) --><div id="gantt-today-marker" class="absolute top-0 bottom-0 w-px bg-primary/60 z-5 hidden" style="left: 0;"><div class="absolute -top-0 -left-2.5 text-[9px] text-primary font-medium bg-primary/10 px-1 rounded">Today</div></div><!-- Activity bar rows -->${activities.filter((a) => a.planned_start && a.planned_finish).map((activity) => {
		const isCrit = activity.is_critical === 1;
		const isMilestone = activity.is_milestone === 1;
		const progress = activity.progress_percentage || 0;
		return renderTemplate`<div class="h-7 flex items-center border-b border-border/30 relative gantt-row"${addAttribute(activity.id, "data-task-id")}${addAttribute(activity.planned_start, "data-start")}${addAttribute(activity.planned_finish, "data-finish")}${addAttribute(activity.actual_start || "", "data-actual-start")}${addAttribute(activity.actual_finish || "", "data-actual-finish")}${addAttribute(progress, "data-progress")}${addAttribute(isCrit ? "1" : "0", "data-critical")}${addAttribute(isMilestone ? "1" : "0", "data-milestone")}${addAttribute(activity.status, "data-status")}${addAttribute(activity.total_float, "data-float")}></div>`;
	})}</div></div><!-- Empty state (if no scheduled activities) -->${activities.filter((a) => a.planned_start && a.planned_finish).length === 0 && renderTemplate`<div class="absolute inset-0 flex items-center justify-center"><div class="text-center"><p class="text-sm text-text-muted">No scheduled activities to display.</p><p class="text-xs text-text-muted mt-1">Run the scheduling engine to generate timeline dates.</p></div></div>`}</div><!-- Legend --><div class="px-5 py-3 border-t border-border flex items-center gap-4 text-xs text-text-muted flex-wrap"><div class="flex items-center gap-1.5"><span class="w-4 h-2.5 rounded-sm bg-primary/70 inline-block"></span> Normal</div><div class="flex items-center gap-1.5"><span class="w-4 h-2.5 rounded-sm bg-danger/70 inline-block"></span> Critical Path</div><div class="flex items-center gap-1.5"><span class="w-4 h-2.5 rounded-sm bg-success/70 inline-block"></span> Completed</div><div class="flex items-center gap-1.5"><span class="text-primary">◆</span> Milestone</div><div class="flex items-center gap-1.5"><span class="w-px h-4 bg-primary/60 inline-block"></span> Today</div><div class="flex items-center gap-1.5"><span class="w-4 h-0.5 border-t border-dashed border-text-muted inline-block"></span> Dependency</div></div></div><!-- ─── Project Timeline Events (Phase 7.4) ───────────────────────────── --><div class="bg-surface-card border border-border rounded-xl overflow-hidden" id="timeline-events-section"><div class="px-5 py-4 border-b border-border flex items-center justify-between"><div class="flex items-center gap-2"><h2 class="text-sm font-semibold text-text">Activity History</h2></div><div class="flex items-center gap-2"><select id="timeline-event-filter" class="px-2 py-1.5 text-xs bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary"><option value="">All Events</option><option value="schedule_generated,schedule_recalculated">Schedule</option><option value="task_started,task_completed,task_status_changed">Task Status</option><option value="dependency_added,dependency_removed,dependency_updated">Dependencies</option><option value="milestone_reached,milestone_missed,milestone_date_changed">Milestones</option><option value="task_assigned,task_reassigned">Assignments</option></select></div></div><div id="timeline-events-list" class="divide-y divide-border/50 max-h-96 overflow-y-auto"><div class="px-5 py-6 text-center text-sm text-text-muted">Loading timeline events...</div></div><div id="timeline-events-pagination" class="px-5 py-3 border-t border-border flex items-center justify-between hidden"><span id="timeline-events-info" class="text-xs text-text-muted"></span><div class="flex items-center gap-1"><button id="timeline-prev-btn" class="px-2.5 py-1 text-xs border border-border rounded hover:bg-surface-elevated disabled:opacity-50" disabled>← Prev</button><button id="timeline-next-btn" class="px-2.5 py-1 text-xs border border-border rounded hover:bg-surface-elevated disabled:opacity-50" disabled>Next →</button></div></div></div><!-- ─── Activity Detail Drawer ─────────────────────────────────────────── --><div id="activity-drawer" class="fixed inset-y-0 right-0 w-full sm:w-[480px] bg-surface-card border-l border-border shadow-2xl transform translate-x-full transition-transform duration-300 ease-in-out z-50 overflow-hidden" aria-hidden="true"><div class="h-full flex flex-col"><!-- Drawer header --><div class="flex items-center justify-between px-5 py-4 border-b border-border flex-shrink-0"><h3 class="text-sm font-semibold text-text" id="drawer-title">Activity Details</h3><button id="drawer-close-btn" class="text-text-muted hover:text-text p-1 rounded-lg hover:bg-surface-elevated transition-colors"><svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg></button></div><!-- Drawer body (populated via JS) --><div class="flex-1 overflow-y-auto px-5 py-4" id="drawer-body"><div class="text-center py-8 text-text-muted text-sm">Loading...</div></div></div></div><!-- Drawer backdrop --><div id="drawer-backdrop" class="fixed inset-0 bg-black/40 z-40 hidden" aria-hidden="true"></div><!-- ─── Reusable Document Drawer (Phase 7.3) ─────────────────────────── --><div id="document-drawer" class="fixed inset-y-0 right-0 w-full sm:w-[520px] bg-surface-card border-l border-border shadow-2xl transform translate-x-full transition-transform duration-300 ease-in-out z-50 overflow-hidden" aria-hidden="true"><div class="h-full flex flex-col"><!-- Drawer header --><div class="flex items-center justify-between px-5 py-4 border-b border-border flex-shrink-0"><div><h3 class="text-sm font-semibold text-text" id="doc-drawer-title">Documents</h3><p class="text-xs text-text-muted" id="doc-drawer-subtitle"></p></div><div class="flex items-center gap-2"><button id="doc-upload-btn" class="text-xs px-3 py-1.5 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors hidden">Upload</button><button id="doc-drawer-close-btn" class="text-text-muted hover:text-text p-1 rounded-lg hover:bg-surface-elevated transition-colors"><svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg></button></div></div><!-- Search & filter bar --><div class="px-5 py-3 border-b border-border/50 flex items-center gap-2 flex-shrink-0"><input type="text" id="doc-search-input" placeholder="Search documents..." class="flex-1 px-3 py-1.5 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary"><select id="doc-category-filter" class="px-2 py-1.5 text-xs bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary"><option value="">All Categories</option><option value="2d_drawing">2D Drawing</option><option value="3d_model">3D Model</option><option value="step_file">STEP File</option><option value="pdf_drawing">PDF Drawing</option><option value="customer_specification">Specification</option><option value="technical_requirement">Technical</option><option value="other">Other</option></select></div><!-- Document list --><div class="flex-1 overflow-y-auto px-5 py-4" id="doc-drawer-body"><div class="text-center py-8 text-text-muted text-sm">Loading...</div></div><!-- Upload form (hidden by default) --><div id="doc-upload-form" class="px-5 py-4 border-t border-border hidden flex-shrink-0"><form id="doc-upload-form-element" enctype="multipart/form-data"><div class="flex items-center gap-2"><input type="file" id="doc-file-input" class="flex-1 text-xs file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-medium file:bg-primary/10 file:text-primary hover:file:bg-primary/20"><select id="doc-upload-category" class="px-2 py-1.5 text-xs bg-surface-elevated border border-border rounded-lg"><option value="other">Other</option><option value="2d_drawing">2D Drawing</option><option value="3d_model">3D Model</option><option value="step_file">STEP File</option><option value="pdf_drawing">PDF Drawing</option><option value="customer_specification">Specification</option><option value="technical_requirement">Technical</option></select><button type="submit" class="px-3 py-1.5 text-xs font-medium bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors">Upload</button></div><input type="text" id="doc-upload-reason" placeholder="Reason (optional)" class="mt-2 w-full px-3 py-1.5 text-xs bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary"></form></div></div></div><!-- Document drawer backdrop --><div id="doc-drawer-backdrop" class="fixed inset-0 bg-black/40 z-40 hidden" aria-hidden="true"></div>` })}`}</div><script>(function(){${defineScriptVars({
		projectId,
		canEdit,
		canDelete
	})}
    // ─── Start Project Execution Handler ──────────────────────────────────
    const startExecBtn = document.getElementById('start-execution-btn');
    const execModal = document.getElementById('start-execution-modal');
    const execBackdrop = document.getElementById('exec-modal-backdrop');
    const execStartDate = document.getElementById('exec-start-date');
    const execDeadline = document.getElementById('exec-deadline');
    const execConfirmBtn = document.getElementById('exec-modal-confirm');
    const execCancelBtn = document.getElementById('exec-modal-cancel');
    const execModalError = document.getElementById('exec-modal-error');

    function openExecModal() {
      if (!execModal) return;
      // Default start date to today
      if (execStartDate) execStartDate.value = new Date().toISOString().slice(0, 10);
      if (execDeadline) execDeadline.value = '';
      if (execModalError) { execModalError.classList.add('hidden'); execModalError.textContent = ''; }
      execModal.classList.remove('hidden');
    }

    function closeExecModal() {
      if (!execModal) return;
      execModal.classList.add('hidden');
    }

    if (startExecBtn) {
      startExecBtn.addEventListener('click', openExecModal);
    }
    if (execCancelBtn) {
      execCancelBtn.addEventListener('click', closeExecModal);
    }
    if (execBackdrop) {
      execBackdrop.addEventListener('click', closeExecModal);
    }

    if (execConfirmBtn) {
      execConfirmBtn.addEventListener('click', async () => {
        const startDate = execStartDate?.value;
        const deadline = execDeadline?.value || null;

        // Validate start date
        if (!startDate) {
          if (execModalError) {
            execModalError.textContent = 'Planned Start Date is required.';
            execModalError.classList.remove('hidden');
          }
          execStartDate?.focus();
          return;
        }

        // Validate deadline is after start date
        if (deadline && deadline < startDate) {
          if (execModalError) {
            execModalError.textContent = 'Customer Deadline cannot be before the Planned Start Date.';
            execModalError.classList.remove('hidden');
          }
          execDeadline?.focus();
          return;
        }

        execConfirmBtn.disabled = true;
        execConfirmBtn.textContent = 'Starting...';
        if (execModalError) execModalError.classList.add('hidden');

        try {
          const res = await fetch('/workspace/api/project-instances', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'start_execution',
              project_id: projectId,
              start_date: startDate,
              deadline: deadline,
            }),
          });
          const data = await res.json();
          if (data.success) {
            window.location.reload();
          } else {
            if (execModalError) {
              execModalError.textContent = data.error || 'Failed to start execution.';
              execModalError.classList.remove('hidden');
            }
            execConfirmBtn.disabled = false;
            execConfirmBtn.innerHTML = '<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M5 3l14 9-14 9V3z"/></svg> Confirm & Start Execution';
          }
        } catch (err) {
          if (execModalError) {
            execModalError.textContent = 'Network error. Please try again.';
            execModalError.classList.remove('hidden');
          }
          execConfirmBtn.disabled = false;
          execConfirmBtn.innerHTML = '<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M5 3l14 9-14 9V3z"/></svg> Confirm & Start Execution';
        }
      });
    }

    // ─── Filtering ────────────────────────────────────────────────────────
    const searchInput = document.getElementById('activity-search');
    const statusFilter = document.getElementById('activity-status-filter');
    const priorityFilter = document.getElementById('activity-priority-filter');
    const rows = document.querySelectorAll('.activity-row');

    function applyFilters() {
      const search = searchInput?.value?.toLowerCase() || '';
      const status = statusFilter?.value || '';
      const priority = priorityFilter?.value || '';

      rows.forEach(row => {
        const taskName = row.querySelector('td:nth-child(2)')?.textContent?.toLowerCase() || '';
        const rowStatus = row.dataset.status || '';
        const rowPriority = row.dataset.priority || '';

        let show = true;
        if (search && !taskName.includes(search)) show = false;
        if (status && rowStatus !== status) show = false;
        if (priority && rowPriority !== priority) show = false;

        row.style.display = show ? '' : 'none';
      });
    }

    searchInput?.addEventListener('input', applyFilters);
    statusFilter?.addEventListener('change', applyFilters);
    priorityFilter?.addEventListener('change', applyFilters);

    // ─── Activity Detail Drawer ───────────────────────────────────────────
    const drawer = document.getElementById('activity-drawer');
    const backdrop = document.getElementById('drawer-backdrop');
    const drawerBody = document.getElementById('drawer-body');
    const drawerTitle = document.getElementById('drawer-title');
    const closeBtn = document.getElementById('drawer-close-btn');

    function openDrawer(taskId) {
      if (!drawer || !backdrop || !drawerBody) return;

      drawer.classList.remove('translate-x-full');
      drawer.setAttribute('aria-hidden', 'false');
      backdrop.classList.remove('hidden');
      drawerBody.innerHTML = '<div class="text-center py-8 text-text-muted text-sm">Loading...</div>';

      fetch(\`/workspace/api/project-activities?task_id=\${taskId}\`)
        .then(r => r.json())
        .then(res => {
          if (!res.success) {
            drawerBody.innerHTML = \`<p class="text-danger text-sm">\${res.error || 'Failed to load'}</p>\`;
            return;
          }
          renderDrawerContent(res.data);
        })
        .catch(() => {
          drawerBody.innerHTML = '<p class="text-danger text-sm">Network error</p>';
        });
    }

    function closeDrawer() {
      if (!drawer || !backdrop) return;
      drawer.classList.add('translate-x-full');
      drawer.setAttribute('aria-hidden', 'true');
      backdrop.classList.add('hidden');
    }

    closeBtn?.addEventListener('click', closeDrawer);
    backdrop?.addEventListener('click', closeDrawer);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeDrawer(); closeDocDrawer(); } });

    // Click on row or view button to open drawer
    document.querySelectorAll('.activity-detail-btn').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        openDrawer(btn.dataset.taskId);
      });
    });

    rows.forEach(row => {
      row.addEventListener('click', () => openDrawer(row.dataset.taskId));
    });

    // ─── Render Drawer Content ────────────────────────────────────────────
    function renderDrawerContent(detail) {
      const { task, project_name, project_number, predecessors, successors, is_overdue, delay_days, schedule_variance_days, can_start, blocking_predecessors } = detail;
      if (drawerTitle) drawerTitle.textContent = task.task_name;

      const statusLabel = task.status.replace(/_/g, ' ').replace(/\\b\\w/g, c => c.toUpperCase());
      const priorityLabel = task.priority.charAt(0).toUpperCase() + task.priority.slice(1);
      const dept = task.assigned_department ? task.assigned_department.replace(/_/g, ' ').replace(/\\b\\w/g, c => c.toUpperCase()) : 'Unassigned';

      const fmtDate = d => d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

      let html = \`
        <div class="space-y-5">
          <!-- Status & Health Badges -->
          <div class="flex items-center gap-2 flex-wrap">
            <span class="text-xs px-2.5 py-1 rounded-full font-medium \${statusColorClass(task.status)}">\${statusLabel}</span>
            <span class="text-xs px-2 py-0.5 rounded font-medium \${priorityColorClass(task.priority)}">\${priorityLabel}</span>
            \${is_overdue ? '<span class="text-xs px-2 py-0.5 rounded bg-danger/10 text-danger font-medium">⚠ Overdue</span>' : ''}
            \${task.is_critical === 1 ? '<span class="text-xs px-2 py-0.5 rounded bg-warning/10 text-warning font-medium">★ Critical Path</span>' : ''}
            \${task.is_milestone === 1 ? '<span class="text-xs px-2 py-0.5 rounded bg-primary/10 text-primary font-medium">◆ Milestone</span>' : ''}
          </div>

          <!-- Description -->
          \${task.description ? \`<div><p class="text-xs text-text-muted font-medium uppercase tracking-wide mb-1">Description</p><p class="text-sm text-text">\${task.description}</p></div>\` : ''}

          <!-- Progress -->
          <div>
            <p class="text-xs text-text-muted font-medium uppercase tracking-wide mb-2">Progress</p>
            <div class="flex items-center gap-3">
              <div class="flex-1 h-2.5 bg-surface-elevated rounded-full overflow-hidden">
                <div class="h-full bg-primary rounded-full" style="width: \${task.progress_percentage}%"></div>
              </div>
              <span class="text-sm font-bold">\${task.progress_percentage}%</span>
            </div>
          </div>

          <!-- Dates -->
          <div>
            <p class="text-xs text-text-muted font-medium uppercase tracking-wide mb-2">Schedule</p>
            <div class="grid grid-cols-2 gap-3">
              <div class="p-2.5 rounded-lg bg-surface-elevated/50">
                <p class="text-xs text-text-muted">Planned Start</p>
                <p class="text-sm font-medium mt-0.5">\${fmtDate(task.planned_start)}</p>
              </div>
              <div class="p-2.5 rounded-lg bg-surface-elevated/50">
                <p class="text-xs text-text-muted">Planned Finish</p>
                <p class="text-sm font-medium mt-0.5">\${fmtDate(task.planned_finish)}</p>
              </div>
              <div class="p-2.5 rounded-lg bg-surface-elevated/50">
                <p class="text-xs text-text-muted">Actual Start</p>
                <p class="text-sm font-medium mt-0.5">\${fmtDate(task.actual_start)}</p>
              </div>
              <div class="p-2.5 rounded-lg bg-surface-elevated/50">
                <p class="text-xs text-text-muted">Actual Finish</p>
                <p class="text-sm font-medium mt-0.5">\${fmtDate(task.actual_finish)}</p>
              </div>
            </div>
            <div class="flex items-center gap-4 mt-2 text-xs">
              <span class="text-text-muted">Duration: <span class="font-medium text-text">\${task.estimated_duration_days} days</span></span>
              \${delay_days !== null ? \`<span class="\${delay_days > 0 ? 'text-danger' : 'text-success'}">Delay: \${delay_days > 0 ? '+' : ''}\${delay_days}d</span>\` : ''}
              \${schedule_variance_days !== null ? \`<span class="\${schedule_variance_days > 0 ? 'text-danger' : 'text-success'}">Start variance: \${schedule_variance_days > 0 ? '+' : ''}\${schedule_variance_days}d</span>\` : ''}
            </div>
          </div>

          <!-- Assignment -->
          <div>
            <p class="text-xs text-text-muted font-medium uppercase tracking-wide mb-2">Assignment</p>
            <div class="space-y-2">
              <div class="flex items-center justify-between">
                <span class="text-xs text-text-muted">Department</span>
                <span class="text-sm font-medium">\${dept}</span>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-xs text-text-muted">Assigned User</span>
                <span class="text-sm font-medium">\${task.assigned_user_id || '<span class=&quot;text-warning&quot;>Unassigned</span>'}</span>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-xs text-text-muted">Assignment Source</span>
                <span class="text-xs px-2 py-0.5 rounded-full \${task.assignment_source === 'auto' ? 'bg-blue-500/10 text-blue-400' : task.assignment_source === 'manual' ? 'bg-primary/10 text-primary' : 'bg-surface-elevated text-text-muted'}">\${task.assignment_source === 'auto' ? 'Automatically Assigned' : task.assignment_source === 'manual' ? 'Manual Assignment' : 'Not Assigned'}</span>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-xs text-text-muted">Assignment Status</span>
                <span class="text-xs px-2 py-0.5 rounded-full \${task.assignment_status === 'assigned' ? 'bg-success/10 text-success' : task.assignment_status === 'reassigned' ? 'bg-warning/10 text-warning' : 'bg-danger/10 text-danger'}">\${(task.assignment_status || 'unassigned').replace(/_/g, ' ').replace(/\\\\b\\\\w/g, c => c.toUpperCase())}</span>
              </div>
            </div>
          </div>

          <!-- Dependencies -->
          \${predecessors.length > 0 || successors.length > 0 ? \`
          <div>
            <p class="text-xs text-text-muted font-medium uppercase tracking-wide mb-2">Dependencies</p>
            \${predecessors.length > 0 ? \`
              <p class="text-xs text-text-muted mb-1">Predecessors (\${predecessors.length})</p>
              <div class="space-y-1 mb-3">
                \${predecessors.map(p => \`
                  <div class="flex items-center gap-2 text-xs p-1.5 rounded bg-surface-elevated/50">
                    <span class="font-mono text-text-muted">\${p.task_code}</span>
                    <span class="truncate text-text">\${p.task_name}</span>
                    <span class="ml-auto text-text-muted">\${p.dependency_type}\${p.lag_days ? '+' + p.lag_days + 'd' : ''}</span>
                    <span class="\${p.status === 'completed' ? 'text-success' : 'text-text-muted'}">\${p.status === 'completed' ? '✓' : '○'}</span>
                  </div>
                \`).join('')}
              </div>
            \` : ''}
            \${successors.length > 0 ? \`
              <p class="text-xs text-text-muted mb-1">Successors (\${successors.length})</p>
              <div class="space-y-1">
                \${successors.map(s => \`
                  <div class="flex items-center gap-2 text-xs p-1.5 rounded bg-surface-elevated/50">
                    <span class="font-mono text-text-muted">\${s.task_code}</span>
                    <span class="truncate text-text">\${s.task_name}</span>
                    <span class="ml-auto text-text-muted">\${s.dependency_type}\${s.lag_days ? '+' + s.lag_days + 'd' : ''}</span>
                  </div>
                \`).join('')}
              </div>
            \` : ''}
            \${!can_start && blocking_predecessors.length > 0 ? \`
              <div class="mt-2 p-2 rounded bg-warning/5 border border-warning/20">
                <p class="text-xs text-warning font-medium">⚠ Blocked by: \${blocking_predecessors.join(', ')}</p>
              </div>
            \` : ''}
          </div>
          \` : ''}

          <!-- Project Context -->
          <div>
            <p class="text-xs text-text-muted font-medium uppercase tracking-wide mb-2">Project</p>
            <div class="space-y-1.5 text-xs">
              <div class="flex items-center justify-between">
                <span class="text-text-muted">Project</span>
                <span class="font-medium">\${project_name}</span>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-text-muted">Project Number</span>
                <span class="font-mono">\${project_number}</span>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-text-muted">Task Code</span>
                <span class="font-mono">\${task.task_code}</span>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-text-muted">Sequence</span>
                <span class="font-medium">#\${task.sequence_no}</span>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-text-muted">Category</span>
                <span class="font-medium">\${task.category || '—'}</span>
              </div>
            </div>
          </div>

          <!-- Notes -->
          \${task.notes ? \`
          <div>
            <p class="text-xs text-text-muted font-medium uppercase tracking-wide mb-1">Notes</p>
            <p class="text-sm text-text bg-surface-elevated/50 p-2.5 rounded-lg">\${task.notes}</p>
          </div>
          \` : ''}

          <!-- Metadata -->
          <div class="pt-3 border-t border-border/50">
            <div class="flex items-center justify-between text-xs text-text-muted">
              <span>Created: \${fmtDate(task.created_at)}</span>
              <span>Updated: \${fmtDate(task.updated_at)}</span>
            </div>
          </div>

          <!-- Documents & Comments (Phase 7.3) -->
          <div class="pt-3 border-t border-border/50 space-y-2">
            <button class="text-xs text-primary hover:underline activity-drawer-docs-btn" data-task-id="\${task.id}" data-task-name="\${task.task_name}">📎 View Activity Documents</button>
            <p class="text-xs text-text-muted italic">📅 Timeline — Coming in Phase 7.4</p>
          </div>
        </div>
      \`;
      drawerBody.innerHTML = html;
    }

    function statusColorClass(status) {
      switch(status) {
        case 'completed': return 'bg-success/10 text-success';
        case 'in_progress': return 'bg-blue-500/10 text-blue-400';
        case 'not_started': return 'bg-surface-elevated text-text-muted';
        case 'blocked': return 'bg-danger/10 text-danger';
        case 'skipped': return 'bg-surface-elevated text-text-muted';
        default: return 'bg-surface-elevated text-text-muted';
      }
    }

    function priorityColorClass(priority) {
      switch(priority) {
        case 'critical': return 'bg-danger/10 text-danger';
        case 'high': return 'bg-warning/10 text-warning';
        case 'medium': return 'bg-surface-elevated text-text-muted';
        case 'low': return 'bg-surface-elevated text-text-muted';
        default: return 'bg-surface-elevated text-text-muted';
      }
    }

    // ─── REUSABLE DOCUMENT DRAWER (Phase 7.3) ─────────────────────────────
    const docDrawer = document.getElementById('document-drawer');
    const docBackdrop = document.getElementById('doc-drawer-backdrop');
    const docDrawerBody = document.getElementById('doc-drawer-body');
    const docDrawerTitle = document.getElementById('doc-drawer-title');
    const docDrawerSubtitle = document.getElementById('doc-drawer-subtitle');
    const docUploadBtn = document.getElementById('doc-upload-btn');
    const docUploadForm = document.getElementById('doc-upload-form');
    const docCloseBtn = document.getElementById('doc-drawer-close-btn');
    const docSearchInput = document.getElementById('doc-search-input');
    const docCategoryFilter = document.getElementById('doc-category-filter');
    const docFileInput = document.getElementById('doc-file-input');
    const docUploadFormElement = document.getElementById('doc-upload-form-element');

    let docDrawerState = { entityType: '', entityId: '', entityName: '' };

    function openDocDrawer(entityType, entityId, entityName) {
      docDrawerState = { entityType, entityId, entityName };
      if (docDrawerTitle) docDrawerTitle.textContent = entityType === 'project' ? 'Project Documents' : 'Activity Documents';
      if (docDrawerSubtitle) docDrawerSubtitle.textContent = entityName || '';
      if (docUploadBtn && canEdit) docUploadBtn.classList.remove('hidden');
      if (docDrawer) { docDrawer.classList.remove('translate-x-full'); docDrawer.setAttribute('aria-hidden', 'false'); }
      if (docBackdrop) docBackdrop.classList.remove('hidden');
      if (docUploadForm) docUploadForm.classList.add('hidden');
      loadDocuments();
    }

    function closeDocDrawer() {
      if (docDrawer) { docDrawer.classList.add('translate-x-full'); docDrawer.setAttribute('aria-hidden', 'true'); }
      if (docBackdrop) docBackdrop.classList.add('hidden');
    }

    docCloseBtn?.addEventListener('click', closeDocDrawer);
    docBackdrop?.addEventListener('click', closeDocDrawer);

    // Toggle upload form
    docUploadBtn?.addEventListener('click', () => {
      if (docUploadForm) docUploadForm.classList.toggle('hidden');
    });

    // Search and filter
    let docSearchTimeout;
    docSearchInput?.addEventListener('input', () => { clearTimeout(docSearchTimeout); docSearchTimeout = setTimeout(loadDocuments, 300); });
    docCategoryFilter?.addEventListener('change', loadDocuments);

    function loadDocuments() {
      const search = docSearchInput?.value || '';
      const category = docCategoryFilter?.value || '';
      let url = \`/workspace/api/project-documents?project_id=\${projectId}\`;
      if (docDrawerState.entityType === 'activity') url += \`&activity_id=\${docDrawerState.entityId}\`;
      if (search) url += \`&search=\${encodeURIComponent(search)}\`;
      if (category) url += \`&category=\${encodeURIComponent(category)}\`;

      if (docDrawerBody) docDrawerBody.innerHTML = '<div class="text-center py-8 text-text-muted text-sm">Loading...</div>';

      fetch(url)
        .then(r => r.json())
        .then(res => {
          if (!res.success) { docDrawerBody.innerHTML = \`<p class="text-danger text-sm">\${res.error || 'Failed to load'}</p>\`; return; }
          renderDocumentList(res.data);
        })
        .catch(() => { if (docDrawerBody) docDrawerBody.innerHTML = '<p class="text-danger text-sm">Network error</p>'; });
    }

    function renderDocumentList(data) {
      const docs = data.documents || [];
      if (docs.length === 0) {
        docDrawerBody.innerHTML = '<div class="text-center py-8"><p class="text-text-muted text-sm">No documents yet.</p><p class="text-xs text-text-muted mt-1">Upload a document to get started.</p></div>';
        return;
      }

      const fmtDate = d => d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
      const fmtSize = bytes => {
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / 1048576).toFixed(1) + ' MB';
      };

      let html = \`<div class="space-y-2">\`;
      for (const doc of docs) {
        const ext = doc.file_extension || '';
        const icon = ext === 'pdf' ? '📄' : ['png','jpg','jpeg'].includes(ext) ? '🖼' : ['stp','step','iges'].includes(ext) ? '📐' : '📁';
        html += \`
          <div class="p-3 rounded-lg border border-border/50 hover:bg-surface-elevated/30 transition-colors">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-2">
                  <span>\${icon}</span>
                  <span class="text-sm font-medium truncate">\${doc.original_name}</span>
                  <span class="text-xs px-1.5 py-0.5 rounded bg-surface-elevated text-text-muted">v\${doc.current_version}</span>
                </div>
                <div class="flex items-center gap-3 mt-1 text-xs text-text-muted">
                  <span>\${doc.category?.replace(/_/g, ' ')}</span>
                  <span>\${fmtSize(doc.file_size)}</span>
                  <span>\${fmtDate(doc.created_at)}</span>
                  \${doc.uploader_name ? \`<span>by \${doc.uploader_name}</span>\` : ''}
                </div>
              </div>
              <div class="flex items-center gap-1 flex-shrink-0">
                <button class="doc-action-btn text-xs px-2 py-1 rounded hover:bg-surface-elevated text-text-muted hover:text-text" data-action="versions" data-doc-id="\${doc.id}" title="Version History">📋</button>
                <button class="doc-action-btn text-xs px-2 py-1 rounded hover:bg-surface-elevated text-text-muted hover:text-text" data-action="preview" data-doc-id="\${doc.id}" title="Preview">👁</button>
                <button class="doc-action-btn text-xs px-2 py-1 rounded hover:bg-surface-elevated text-text-muted hover:text-text" data-action="download" data-doc-id="\${doc.id}" title="Download">⬇</button>
                \${canDelete ? \`<button class="doc-action-btn text-xs px-2 py-1 rounded hover:bg-danger/10 text-text-muted hover:text-danger" data-action="delete" data-doc-id="\${doc.id}" data-doc-name="\${doc.original_name}" title="Delete">🗑</button>\` : ''}
              </div>
            </div>
          </div>
        \`;
      }
      html += \`</div>\`;
      if (data.total > docs.length) {
        html += \`<p class="text-xs text-text-muted text-center mt-3">Showing \${docs.length} of \${data.total}</p>\`;
      }
      docDrawerBody.innerHTML = html;

      // Attach action handlers
      docDrawerBody.querySelectorAll('.doc-action-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          handleDocAction(btn.dataset.action, btn.dataset.docId, btn.dataset.docName);
        });
      });
    }

    function handleDocAction(action, docId, docName) {
      if (action === 'versions') {
        fetch(\`/workspace/api/project-documents?document_id=\${docId}&versions=true\`)
          .then(r => r.json())
          .then(res => {
            if (res.success && res.data) {
              const fmtDate = d => d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : '—';
              let vhtml = '<div class="p-3"><h4 class="text-sm font-semibold mb-3">Version History</h4><div class="space-y-2">';
              for (const v of res.data) {
                vhtml += \`<div class="flex items-center justify-between text-xs p-2 rounded bg-surface-elevated/50"><span class="font-medium">v\${v.version_number}</span><span class="text-text-muted">\${fmtDate(v.created_at)}</span><span class="text-text-muted">\${v.upload_reason || '—'}</span></div>\`;
              }
              vhtml += '</div><button class="mt-3 text-xs text-primary hover:underline" onclick="loadDocuments()">← Back</button></div>';
              docDrawerBody.innerHTML = vhtml;
            }
          });
      } else if (action === 'preview') {
        fetch('/workspace/api/project-documents', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'preview', document_id: docId }) });
      } else if (action === 'download') {
        // Redirect to download endpoint
        window.open(\`/workspace/api/documents?action=download&id=\${docId}\`, '_blank');
      } else if (action === 'delete') {
        if (!confirm(\`Delete "\${docName}"? This cannot be undone.\`)) return;
        fetch('/workspace/api/project-documents', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'delete', document_id: docId }) })
          .then(r => r.json())
          .then(res => { if (res.success) loadDocuments(); else alert(res.error || 'Delete failed'); });
      }
    }

    // Upload handler
    docUploadFormElement?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const file = docFileInput?.files?.[0];
      if (!file) { alert('Select a file'); return; }

      const formData = new FormData();
      formData.append('file', file);
      formData.append('project_id', projectId);
      if (docDrawerState.entityType === 'activity') formData.append('activity_id', docDrawerState.entityId);
      formData.append('category', document.getElementById('doc-upload-category')?.value || 'other');
      const reason = document.getElementById('doc-upload-reason')?.value;
      if (reason) formData.append('reason', reason);

      const res = await fetch('/workspace/api/project-documents', { method: 'POST', body: formData });
      const data = await res.json();
      if (data.success) {
        docFileInput.value = '';
        if (document.getElementById('doc-upload-reason')) document.getElementById('doc-upload-reason').value = '';
        docUploadForm.classList.add('hidden');
        loadDocuments();
      } else {
        alert(data.error || 'Upload failed');
      }
    });

    // Open Document Drawer from project buttons
    document.getElementById('view-project-docs-btn')?.addEventListener('click', () => {
      openDocDrawer('project', projectId, '');
    });
    document.getElementById('upload-project-doc-btn')?.addEventListener('click', () => {
      openDocDrawer('project', projectId, '');
      setTimeout(() => { if (docUploadForm) docUploadForm.classList.remove('hidden'); }, 100);
    });

    // Open Document Drawer from activity rows (📎 count)
    document.querySelectorAll('.activity-docs-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        openDocDrawer('activity', btn.dataset.taskId, btn.dataset.taskName || '');
      });
    });

    // ─── COMMENTS (Phase 7.3) ─────────────────────────────────────────────
    const commentsList = document.getElementById('comments-list');
    const commentInput = document.getElementById('comment-input');
    const addCommentBtn = document.getElementById('add-comment-btn');

    function loadComments() {
      fetch(\`/workspace/api/project-documents?project_id=\${projectId}&comments=true&include_replies=true\`)
        .then(r => r.json())
        .then(res => {
          if (!res.success) return;
          renderComments(res.data.comments || []);
        })
        .catch(() => { if (commentsList) commentsList.innerHTML = '<p class="text-xs text-text-muted">Failed to load comments.</p>'; });
    }

    function renderComments(comments) {
      if (!commentsList) return;
      if (comments.length === 0) {
        commentsList.innerHTML = '<p class="text-xs text-text-muted text-center py-2">No comments yet. Be the first to add one.</p>';
        return;
      }

      const fmtTime = d => {
        if (!d) return '';
        const date = new Date(d);
        const now = new Date();
        const diff = Math.floor((now - date) / 60000);
        if (diff < 1) return 'just now';
        if (diff < 60) return diff + 'm ago';
        if (diff < 1440) return Math.floor(diff/60) + 'h ago';
        return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      };

      let html = '';
      for (const c of comments) {
        html += \`
          <div class="p-2.5 rounded-lg bg-surface-elevated/30 border border-border/30">
            <div class="flex items-center justify-between mb-1">
              <span class="text-xs font-medium text-text">\${c.author_name || 'User'}</span>
              <span class="text-xs text-text-muted">\${fmtTime(c.created_at)}\${c.is_edited ? ' (edited)' : ''}</span>
            </div>
            <p class="text-sm text-text">\${c.content}</p>
            \${c.replies && c.replies.length > 0 ? \`
              <div class="mt-2 pl-3 border-l-2 border-border/50 space-y-2">
                \${c.replies.map(r => \`
                  <div class="text-xs">
                    <span class="font-medium">\${r.author_name || 'User'}</span>
                    <span class="text-text-muted ml-1">\${fmtTime(r.created_at)}</span>
                    <p class="text-text mt-0.5">\${r.content}</p>
                  </div>
                \`).join('')}
              </div>
            \` : ''}
          </div>
        \`;
      }
      commentsList.innerHTML = html;
    }

    // Add comment
    addCommentBtn?.addEventListener('click', async () => {
      const content = commentInput?.value?.trim();
      if (!content) return;

      const res = await fetch('/workspace/api/project-documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'add_comment', project_id: projectId, content }),
      });
      const data = await res.json();
      if (data.success) {
        commentInput.value = '';
        loadComments();
      }
    });

    // Enter key to post comment
    commentInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); addCommentBtn?.click(); }
    });

    // Load comments on page load
    loadComments();

    // Handle document button clicks inside activity drawer (delegated)
    drawerBody?.addEventListener('click', (e) => {
      const btn = e.target.closest('.activity-drawer-docs-btn');
      if (btn) {
        closeDrawer();
        setTimeout(() => openDocDrawer('activity', btn.dataset.taskId, btn.dataset.taskName || ''), 200);
      }
    });

    // ─── GANTT CHART (Phase 7.4) ──────────────────────────────────────────
    (function initGanttChart() {
      const ganttRows = document.querySelectorAll('.gantt-row');
      const timescale = document.getElementById('gantt-timescale');
      const todayMarker = document.getElementById('gantt-today-marker');
      const container = document.getElementById('gantt-bars-container');
      const scrollPane = document.getElementById('gantt-timeline-scroll');

      if (!ganttRows.length || !timescale || !container) return;

      // Gather date range from all scheduled activities
      let minDate = null, maxDate = null;
      ganttRows.forEach(row => {
        const start = row.dataset.start;
        const finish = row.dataset.finish;
        if (start && (!minDate || start < minDate)) minDate = start;
        if (finish && (!maxDate || finish > maxDate)) maxDate = finish;
      });

      if (!minDate || !maxDate) return;

      // Add padding to date range (1 week each side)
      const msStart = new Date(minDate).getTime() - 7 * 86400000;
      const msEnd = new Date(maxDate).getTime() + 7 * 86400000;
      const totalMs = msEnd - msStart;

      // Zoom levels
      const zoomLevels = ['Day', 'Week', 'Month'];
      let zoomIndex = 1; // Default: Week
      const dayWidths = [32, 12, 4]; // pixels per day at each zoom level

      function render() {
        const dayWidth = dayWidths[zoomIndex];
        const totalDays = Math.ceil(totalMs / 86400000);
        const totalWidth = totalDays * dayWidth;

        // Render timescale header
        let tsHtml = '';
        const startD = new Date(msStart);
        if (zoomIndex === 0) {
          // Day view: show each day
          for (let i = 0; i < totalDays && i < 365; i++) {
            const d = new Date(msStart + i * 86400000);
            const isWeekend = d.getDay() === 0 || d.getDay() === 6;
            const label = d.getDate() === 1 || i === 0 ? d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : d.getDate();
            tsHtml += \`<div class="inline-flex items-center justify-center text-[9px] \${isWeekend ? 'text-text-muted/50 bg-surface-elevated/30' : 'text-text-muted'} border-r border-border/20" style="width:\${dayWidth}px;height:32px;">\${label}</div>\`;
          }
        } else if (zoomIndex === 1) {
          // Week view: show week start dates
          for (let i = 0; i < totalDays; i += 7) {
            const d = new Date(msStart + i * 86400000);
            const w = Math.min(7, totalDays - i) * dayWidth;
            const label = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
            tsHtml += \`<div class="inline-flex items-center justify-center text-[9px] text-text-muted border-r border-border/30" style="width:\${w}px;height:32px;">\${label}</div>\`;
          }
        } else {
          // Month view: show months
          let curMonth = new Date(msStart);
          curMonth.setDate(1);
          while (curMonth.getTime() < msEnd) {
            const nextMonth = new Date(curMonth.getFullYear(), curMonth.getMonth() + 1, 1);
            const daysInView = Math.min(Math.ceil((nextMonth.getTime() - Math.max(msStart, curMonth.getTime())) / 86400000), totalDays);
            const w = daysInView * dayWidth;
            const label = curMonth.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
            tsHtml += \`<div class="inline-flex items-center justify-center text-[9px] text-text-muted border-r border-border/30" style="width:\${w}px;height:32px;">\${label}</div>\`;
            curMonth = nextMonth;
          }
        }
        timescale.innerHTML = \`<div class="flex whitespace-nowrap" style="width:\${totalWidth}px;">\${tsHtml}</div>\`;

        // Render activity bars
        ganttRows.forEach(row => {
          const start = new Date(row.dataset.start).getTime();
          const finish = new Date(row.dataset.finish).getTime();
          const isCrit = row.dataset.critical === '1';
          const isMilestone = row.dataset.milestone === '1';
          const status = row.dataset.status;
          const progress = parseInt(row.dataset.progress || '0', 10);
          const float = parseInt(row.dataset.float || '0', 10);

          const leftPx = Math.round(((start - msStart) / 86400000) * dayWidth);
          const widthPx = Math.max(isMilestone ? 8 : 6, Math.round(((finish - start) / 86400000) * dayWidth));

          let barColor = 'bg-primary/70';
          if (status === 'completed') barColor = 'bg-success/70';
          else if (isCrit) barColor = 'bg-danger/70';
          else if (status === 'blocked') barColor = 'bg-text-muted/50';

          if (isMilestone) {
            row.innerHTML = \`<div class="absolute top-1/2 -translate-y-1/2" style="left:\${leftPx}px;"><span class="text-xs \${isCrit ? 'text-danger' : 'text-primary'}">◆</span></div>\`;
          } else {
            const progressWidth = Math.round(widthPx * progress / 100);
            row.innerHTML = \`
              <div class="absolute top-1/2 -translate-y-1/2 h-4 rounded-sm \${barColor} opacity-90 gantt-bar" style="left:\${leftPx}px;width:\${widthPx}px;" title="\${row.dataset.start} → \${row.dataset.finish} | Float: \${float}d">
                \${progress > 0 ? \`<div class="absolute left-0 top-0 bottom-0 bg-white/20 rounded-l-sm" style="width:\${progressWidth}px;"></div>\` : ''}
              </div>
            \`;
          }
        });

        // Position today marker
        const today = new Date().getTime();
        if (today >= msStart && today <= msEnd) {
          const todayLeft = Math.round(((today - msStart) / 86400000) * dayWidth);
          todayMarker.style.left = \`\${todayLeft}px\`;
          todayMarker.classList.remove('hidden');
          container.style.width = \`\${totalWidth}px\`;
        } else {
          todayMarker.classList.add('hidden');
        }

        container.style.width = \`\${totalWidth}px\`;

        // Update zoom label
        const zoomLabel = document.getElementById('gantt-zoom-label');
        if (zoomLabel) zoomLabel.textContent = zoomLevels[zoomIndex];
      }

      render();

      // Zoom controls
      document.getElementById('gantt-zoom-in')?.addEventListener('click', () => {
        if (zoomIndex > 0) { zoomIndex--; render(); }
      });
      document.getElementById('gantt-zoom-out')?.addEventListener('click', () => {
        if (zoomIndex < zoomLevels.length - 1) { zoomIndex++; render(); }
      });

      // Today button
      document.getElementById('gantt-goto-today')?.addEventListener('click', () => {
        const today = new Date().getTime();
        const dayWidth = dayWidths[zoomIndex];
        const todayLeft = Math.round(((today - msStart) / 86400000) * dayWidth);
        if (scrollPane) scrollPane.scrollLeft = Math.max(0, todayLeft - 200);
      });

      // Critical path toggle
      let criticalHighlight = false;
      document.getElementById('gantt-toggle-critical')?.addEventListener('click', () => {
        criticalHighlight = !criticalHighlight;
        ganttRows.forEach(row => {
          if (criticalHighlight && row.dataset.critical !== '1') {
            row.classList.add('opacity-30');
          } else {
            row.classList.remove('opacity-30');
          }
        });
      });

      // Recalculate button
      document.getElementById('gantt-recalculate')?.addEventListener('click', async () => {
        const btn = document.getElementById('gantt-recalculate');
        if (btn) { btn.disabled = true; btn.textContent = 'Recalculating...'; }
        try {
          const res = await fetch('/workspace/api/project-scheduling', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'recalculate', project_id: projectId }),
          });
          const data = await res.json();
          if (data.success) {
            window.location.reload();
          } else {
            alert(data.error || 'Recalculation failed');
          }
        } catch (e) {
          alert('Request failed');
        } finally {
          if (btn) { btn.disabled = false; btn.innerHTML = '<svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg> Recalculate'; }
        }
      });
    })();

    // ─── TIMELINE EVENTS (Phase 7.4) ──────────────────────────────────────
    (function initTimelineEvents() {
      const eventsList = document.getElementById('timeline-events-list');
      const paginationDiv = document.getElementById('timeline-events-pagination');
      const prevBtn = document.getElementById('timeline-prev-btn');
      const nextBtn = document.getElementById('timeline-next-btn');
      const infoSpan = document.getElementById('timeline-events-info');
      const filterSelect = document.getElementById('timeline-event-filter');

      let currentPage = 1;
      const perPage = 15;

      function loadEvents() {
        let url = \`/workspace/api/project-scheduling?project_id=\${projectId}&timeline_events=true&page=\${currentPage}&per_page=\${perPage}\`;
        const filterVal = filterSelect?.value;
        if (filterVal) url += \`&event_type=\${filterVal}\`;

        fetch(url)
          .then(r => r.json())
          .then(res => {
            if (!res.success || !res.data) {
              if (eventsList) eventsList.innerHTML = '<div class="px-5 py-6 text-center text-sm text-text-muted">No events recorded yet.</div>';
              return;
            }

            const { items, total, page, total_pages } = res.data;
            if (!items || items.length === 0) {
              eventsList.innerHTML = '<div class="px-5 py-6 text-center text-sm text-text-muted">No events match the current filter.</div>';
              if (paginationDiv) paginationDiv.classList.add('hidden');
              return;
            }

            const fmtTime = d => {
              if (!d) return '';
              const date = new Date(d);
              const now = new Date();
              const diff = Math.floor((now - date) / 60000);
              if (diff < 1) return 'just now';
              if (diff < 60) return diff + 'm ago';
              if (diff < 1440) return Math.floor(diff / 60) + 'h ago';
              if (diff < 10080) return Math.floor(diff / 1440) + 'd ago';
              return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
            };

            const typeIcon = t => {
              if (t.startsWith('task_completed') || t === 'milestone_reached') return '✓';
              if (t.startsWith('task_started') || t === 'project_started') return '▶';
              if (t.includes('dependency')) return '🔗';
              if (t.includes('schedule')) return '📅';
              if (t.includes('milestone')) return '◆';
              if (t.includes('assign')) return '👤';
              if (t.includes('document')) return '📎';
              if (t.includes('comment')) return '💬';
              if (t.includes('blocked')) return '🚫';
              return '○';
            };

            const typeColor = t => {
              if (t.includes('completed') || t === 'milestone_reached') return 'text-success';
              if (t.includes('started')) return 'text-blue-400';
              if (t === 'milestone_missed' || t.includes('blocked')) return 'text-danger';
              if (t.includes('schedule')) return 'text-primary';
              return 'text-text-muted';
            };

            let html = '';
            for (const ev of items) {
              html += \`
                <div class="px-5 py-3 flex items-start gap-3">
                  <span class="mt-0.5 flex-shrink-0 \${typeColor(ev.event_type)}">\${typeIcon(ev.event_type)}</span>
                  <div class="flex-1 min-w-0">
                    <p class="text-sm text-text">\${ev.event_title}</p>
                    \${ev.event_description ? \`<p class="text-xs text-text-muted mt-0.5">\${ev.event_description}</p>\` : ''}
                  </div>
                  <div class="flex-shrink-0 text-right">
                    <span class="text-xs text-text-muted">\${fmtTime(ev.performed_at)}</span>
                    \${ev.performed_by_name ? \`<p class="text-[10px] text-text-muted/70">\${ev.performed_by_name}</p>\` : ''}
                  </div>
                </div>
              \`;
            }
            eventsList.innerHTML = html;

            // Pagination
            if (total_pages > 1) {
              paginationDiv?.classList.remove('hidden');
              if (infoSpan) infoSpan.textContent = \`\${(page - 1) * perPage + 1}–\${Math.min(page * perPage, total)} of \${total}\`;
              if (prevBtn) { prevBtn.disabled = page <= 1; }
              if (nextBtn) { nextBtn.disabled = page >= total_pages; }
            } else {
              paginationDiv?.classList.add('hidden');
            }
          })
          .catch(() => {
            if (eventsList) eventsList.innerHTML = '<div class="px-5 py-6 text-center text-sm text-text-muted">Failed to load timeline events.</div>';
          });
      }

      prevBtn?.addEventListener('click', () => { if (currentPage > 1) { currentPage--; loadEvents(); } });
      nextBtn?.addEventListener('click', () => { currentPage++; loadEvents(); });
      filterSelect?.addEventListener('change', () => { currentPage = 1; loadEvents(); });

      // Load on page init
      loadEvents();
    })();
  })();<\/script>` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/projects/[id]/index.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/projects/[id]/index.astro";
var $$url = "/workspace/projects/[id]/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/projects/[id]/index@_@astro
var page = () => _id__exports;
//#endregion
export { page };
