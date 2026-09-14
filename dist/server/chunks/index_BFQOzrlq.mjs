globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { S as unescapeHTML, _ as addAttribute, a as Fragment, d as renderTemplate, h as maybeRenderHead, i as renderComponent, v as defineScriptVars, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { d as isOwnerOrAdmin } from "./rbac_CovylN5n.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_vltqn-pJ.mjs";
import { a as getApprovalStatusBatch } from "./activity-approval-service_CP80k-9G.mjs";
import { r as getEvidenceStatusBatch } from "./activity-evidence-service_BR0_XEhL.mjs";
import { i as getActivityDocumentCounts, s as getProjectDocumentCount } from "./service_CFg3C3hT.mjs";
import { a as getProjectDriver } from "./project-driver-service_BA0nMf-S.mjs";
import { i as listActivities, t as getActivitiesSummary } from "./activity-execution-service_Ct4EjF-V.mjs";
import { a as getProjectDetail } from "./project-execution-service_BOSRqWxY.mjs";
import { env } from "cloudflare:workers";
//#region src/lib/project-instance/project-dashboard-service.ts
/**
* Get historical completion trend for a project.
*
* Queries task_completed events from the timeline, groups by date,
* and builds a cumulative running total. The total_tasks value is the
* current project total (constant in our model).
*
* @param db - D1 database binding
* @param companyId - Company scope
* @param projectId - Target project
* @returns Array of progress trend data points
*/
async function getProgressTrend(db, companyId, projectId) {
	try {
		const totalTasks = (await db.prepare(`SELECT COUNT(*) AS total FROM project_tasks WHERE project_id = ? AND company_id = ?`).bind(projectId, companyId).first())?.total || 0;
		const dailyResult = await db.prepare(`
      SELECT
        DATE(performed_at) AS date,
        COUNT(*) AS completed_that_day
      FROM project_timeline_events
      WHERE project_id = ? AND company_id = ? AND event_type = 'task_completed'
      GROUP BY DATE(performed_at)
      ORDER BY date ASC
    `).bind(projectId, companyId).all();
		let cumulativeCount = 0;
		return {
			success: true,
			data: (dailyResult.results ?? []).map((row) => {
				cumulativeCount += row.completed_that_day;
				return {
					date: row.date,
					completed_count: cumulativeCount,
					total_tasks: totalTasks
				};
			})
		};
	} catch (error) {
		return {
			success: false,
			error: error instanceof Error ? error.message : "Unknown error fetching progress trend"
		};
	}
}
/**
* Get execution velocity metrics for a project.
*
* Calculates completion rates over 7, 14, and 30 day windows,
* average weekly throughput since first completion, and estimated
* weeks remaining at current velocity.
*
* @param db - D1 database binding
* @param companyId - Company scope
* @param projectId - Target project
* @returns Velocity metrics or error
*/
async function getVelocityMetrics(db, companyId, projectId) {
	try {
		const now = /* @__PURE__ */ new Date();
		const today = now.toISOString().slice(0, 10);
		const sevenDaysAgo = (/* @__PURE__ */ new Date(now.getTime() - 7 * 864e5)).toISOString().slice(0, 10);
		const fourteenDaysAgo = (/* @__PURE__ */ new Date(now.getTime() - 14 * 864e5)).toISOString().slice(0, 10);
		const thirtyDaysAgo = (/* @__PURE__ */ new Date(now.getTime() - 30 * 864e5)).toISOString().slice(0, 10);
		const velocityResult = await db.prepare(`
      SELECT
        COUNT(*) AS total_completed,
        MIN(DATE(performed_at)) AS first_completion_date,
        SUM(CASE WHEN DATE(performed_at) >= ? THEN 1 ELSE 0 END) AS last_7,
        SUM(CASE WHEN DATE(performed_at) >= ? THEN 1 ELSE 0 END) AS last_14,
        SUM(CASE WHEN DATE(performed_at) >= ? THEN 1 ELSE 0 END) AS last_30
      FROM project_timeline_events
      WHERE project_id = ? AND company_id = ? AND event_type = 'task_completed'
    `).bind(sevenDaysAgo, fourteenDaysAgo, thirtyDaysAgo, projectId, companyId).first();
		const taskCountResult = await db.prepare(`
      SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status NOT IN ('completed', 'skipped') THEN 1 ELSE 0 END) AS remaining
      FROM project_tasks
      WHERE project_id = ? AND company_id = ?
    `).bind(projectId, companyId).first();
		const totalCompleted = velocityResult?.total_completed || 0;
		const firstCompletionDate = velocityResult?.first_completion_date;
		const completedLast7 = velocityResult?.last_7 || 0;
		const completedLast14 = velocityResult?.last_14 || 0;
		const completedLast30 = velocityResult?.last_30 || 0;
		const tasksRemaining = taskCountResult?.remaining || 0;
		let averagePerWeek = 0;
		let estimatedWeeksRemaining = null;
		if (firstCompletionDate && totalCompleted > 0) {
			const firstDate = new Date(firstCompletionDate);
			const msElapsed = new Date(today).getTime() - firstDate.getTime();
			const weeksElapsed = Math.max(msElapsed / (7 * 864e5), 1);
			averagePerWeek = Math.round(totalCompleted / weeksElapsed * 100) / 100;
			if (averagePerWeek > 0 && tasksRemaining > 0) estimatedWeeksRemaining = Math.round(tasksRemaining / averagePerWeek * 100) / 100;
			else if (tasksRemaining === 0) estimatedWeeksRemaining = 0;
		}
		return {
			success: true,
			data: {
				completed_last_7_days: completedLast7,
				completed_last_14_days: completedLast14,
				completed_last_30_days: completedLast30,
				average_per_week: averagePerWeek,
				estimated_weeks_remaining: estimatedWeeksRemaining,
				tasks_remaining: tasksRemaining
			}
		};
	} catch (error) {
		return {
			success: false,
			error: error instanceof Error ? error.message : "Unknown error fetching velocity metrics"
		};
	}
}
//#endregion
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
	const { project, kpi, schedule_variance, progress, milestones, template_name, calendar_name, customer, rfqs, risk_summary, readiness_summary } = result.data;
	const isPlanning = project.status === "planning";
	const hasWonRfq = rfqs.some((r) => r.status === "won");
	const hasTemplate = !!project.source_template_id;
	const canStartExecution = isPlanning && hasWonRfq;
	const isActive = project.status === "active";
	let execTemplates = [];
	if (canStartExecution) try {
		execTemplates = (await db.prepare("SELECT id, template_name FROM project_templates WHERE company_id = ? AND is_active = 1 ORDER BY template_name").bind(user.company_id).all()).results || [];
	} catch {}
	let driverRoles = [];
	let driverPeople = [];
	if (canStartExecution || isActive) {
		try {
			driverRoles = (await db.prepare("SELECT id, name FROM company_roles WHERE company_id = ? AND is_active = 1 ORDER BY name").bind(user.company_id).all()).results || [];
		} catch {}
		try {
			driverPeople = (await db.prepare(`SELECT ur.role_id AS role_id, u.id AS user_id, u.name AS user_name
         FROM user_roles ur
         JOIN users u ON u.id = ur.user_id AND u.company_id = ur.company_id
         JOIN company_roles cr ON cr.id = ur.role_id AND cr.company_id = ur.company_id
        WHERE ur.company_id = ?
          AND cr.is_active = 1
          AND (u.status IS NULL OR u.status = 'active')
        ORDER BY u.name`).bind(user.company_id).all()).results || [];
		} catch {}
	}
	let projectDriver = null;
	let driverAssignedAt = null;
	if (isActive) try {
		const d = await getProjectDriver(db, user.company_id, projectId);
		projectDriver = {
			is_assigned: d.is_assigned,
			role_id: d.role_id,
			role_name: d.role_name,
			user_id: d.user_id,
			user_name: d.user_name
		};
		driverAssignedAt = (await db.prepare(`SELECT performed_at FROM project_driver_history
        WHERE company_id = ? AND project_id = ?
        ORDER BY performed_at DESC, rowid DESC LIMIT 1`).bind(user.company_id, projectId).first())?.performed_at || null;
	} catch {}
	const [activitiesResult, summaryResult, projectDocCount, progressTrendResult, velocityResult, depsResult] = await Promise.all([
		listActivities(db, user.company_id, {
			project_id: projectId,
			per_page: 50
		}),
		getActivitiesSummary(db, user.company_id, projectId),
		getProjectDocumentCount(db, user.company_id, projectId),
		!isPlanning ? getProgressTrend(db, user.company_id, projectId) : Promise.resolve({
			success: true,
			data: []
		}),
		!isPlanning ? getVelocityMetrics(db, user.company_id, projectId) : Promise.resolve({
			success: true,
			data: {
				completed_last_7_days: 0,
				completed_last_14_days: 0,
				completed_last_30_days: 0,
				average_per_week: 0,
				estimated_weeks_remaining: null,
				tasks_remaining: 0
			}
		}),
		db.prepare(`SELECT predecessor_task_id, successor_task_id, dependency_type FROM project_task_dependencies WHERE project_id = ? AND company_id = ?`).bind(projectId, user.company_id).all()
	]);
	const activities = activitiesResult.success ? activitiesResult.data.items : [];
	const activitiesPagination = activitiesResult.success ? activitiesResult.data : {
		total: 0,
		page: 1,
		per_page: 50,
		total_pages: 0
	};
	const activitySummary = summaryResult.success ? summaryResult.data : null;
	const progressTrend = progressTrendResult.success && progressTrendResult.data ? progressTrendResult.data : [];
	const velocity = velocityResult.success && velocityResult.data ? velocityResult.data : {
		completed_last_7_days: 0,
		completed_last_14_days: 0,
		completed_last_30_days: 0,
		average_per_week: 0,
		estimated_weeks_remaining: null,
		tasks_remaining: 0
	};
	const ganttDeps = depsResult?.results || [];
	const activityIds = activities.map((a) => a.id);
	const [activityDocCounts, evidenceStatusMap, approvalStatusMap] = await Promise.all([
		activityIds.length > 0 ? getActivityDocumentCounts(db, user.company_id, activityIds) : Promise.resolve({}),
		activityIds.length > 0 ? getEvidenceStatusBatch(db, user.company_id, activityIds) : Promise.resolve(/* @__PURE__ */ new Map()),
		activityIds.length > 0 ? getApprovalStatusBatch(db, user.company_id, activityIds) : Promise.resolve(/* @__PURE__ */ new Map())
	]);
	const evidenceStatus = {};
	evidenceStatusMap.forEach((v, k) => {
		evidenceStatus[k] = v;
	});
	const approvalStatus = {};
	approvalStatusMap.forEach((v, k) => {
		approvalStatus[k] = v;
	});
	const canEdit = can("projects", "edit");
	const canDelete = can("projects", "delete");
	const canImportTimeplan = can("timeplan_import", "create");
	const todayStr = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
	const canReassignDriver = isActive && canEdit && isOwnerOrAdmin(user.access_type || user.role) && !!projectDriver?.is_assigned;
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
		"user": user,
		"fullWidth": true
	}, { "default": async ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="space-y-6"><!-- ─── Navigation & Breadcrumbs ─────────────────────────────────────── --><nav class="flex items-center gap-2 text-sm text-text-muted"><a href="/workspace/projects/" class="hover:text-primary transition-colors">Projects</a><span>›</span><span class="text-text font-medium truncate max-w-[200px] sm:max-w-none">${project.project_name}</span></nav><!-- ─── Project Header ───────────────────────────────────────────────── --><div class="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4"><div class="min-w-0"><div class="flex items-center gap-3 flex-wrap"><h1 class="heading-1-workspace truncate">${project.project_name}</h1><span${addAttribute(["text-xs px-2.5 py-1 rounded-full font-medium", statusColor(project.status)], "class:list")}>${statusLabel(project.status)}</span><span${addAttribute(["text-xs px-2.5 py-1 rounded-full font-medium", healthColor(kpi.health)], "class:list")}>${healthIcon(kpi.health)} ${healthLabel(kpi.health)}</span></div><div class="flex items-center gap-4 mt-2 text-sm text-text-muted flex-wrap"><span class="font-mono text-xs bg-surface-elevated px-2 py-0.5 rounded">${project.project_number}</span>${customer && renderTemplate`<span>Customer: <strong class="text-text">${customer.company_name}</strong></span>`}${template_name && renderTemplate`<span>Template: ${template_name}</span>`}${calendar_name && renderTemplate`<span>Calendar: ${calendar_name}</span>`}</div>${project.description && renderTemplate`<p class="text-sm text-text-muted mt-2 max-w-2xl">${project.description}</p>`}</div><div class="flex items-center gap-2 flex-shrink-0">${can("exports", "download") && renderTemplate`<button id="download-project-report-btn"${addAttribute(project.id, "data-project-id")} class="px-3 py-2 border border-border text-sm rounded-lg hover:bg-surface-card transition-colors inline-flex items-center gap-1.5 text-text"><svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg><span id="download-report-label">Download Project Report</span></button>`}${canEdit && renderTemplate`<a${addAttribute(`/workspace/rfqs/new/?project_id=${project.id}`, "href")} class="px-3 py-2 border border-border text-sm rounded-lg hover:bg-surface-card transition-colors inline-flex items-center gap-1.5"><svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"></path></svg>New RFQ</a>`}</div></div><!-- ─── Planning Workspace Info Panel (when status=planning) ──────────── -->${isPlanning && renderTemplate`<div class="bg-blue-500/5 border border-blue-500/20 rounded-xl p-5"><div class="flex items-start gap-3"><div class="w-8 h-8 flex items-center justify-center rounded-full bg-blue-500/10 text-blue-400 flex-shrink-0 mt-0.5"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg></div><div class="flex-1"><h3 class="text-sm font-semibold text-blue-300">Project Execution has not started.</h3>${canStartExecution ? renderTemplate`<p class="text-sm text-text-muted mt-1">The linked RFQ is Won. Select a project template, confirm the Project Lead, and start execution to generate activities and activate the timeline.</p>` : renderTemplate`<p class="text-sm text-text-muted mt-1">Execution will become available after the linked RFQ is Won and you confirm project start.</p>`}${canStartExecution && renderTemplate`<div class="mt-3"><button id="start-execution-btn" class="px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors inline-flex items-center gap-2"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M5 3l14 9-14 9V3z"></path></svg>Start Project Execution</button><p class="text-xs text-text-muted mt-2">This will instantiate the project template, generate activities with scheduling, and transition the project to Active.</p></div>`}<!-- Start Execution Dialog (Modal) -->${canStartExecution && renderTemplate`<div id="start-execution-modal" class="fixed inset-0 z-50 hidden" role="dialog" aria-modal="true" aria-labelledby="exec-modal-title"><div id="exec-modal-backdrop" class="absolute inset-0 bg-black/60 backdrop-blur-sm"></div><div class="absolute inset-0 flex items-center justify-center p-4"><div class="bg-surface-card border border-border rounded-2xl shadow-xl w-full max-w-md p-6 relative max-h-[90vh] overflow-y-auto"><h3 id="exec-modal-title" class="text-lg font-semibold mb-1">Start Project Execution</h3><p class="text-sm text-text-muted mb-5">Enter the scheduling parameters before generating activities.</p><div class="space-y-4"><div><label for="exec-start-date" class="block text-sm font-medium mb-1.5">Planned Start Date *</label><input type="date" id="exec-start-date" required class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"><p class="text-xs text-text-muted mt-1">When project execution should begin. Used as the scheduling anchor.</p></div><div><label for="exec-deadline" class="block text-sm font-medium mb-1.5">Customer Deadline</label><input type="date" id="exec-deadline" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"><p class="text-xs text-text-muted mt-1">Optional. Enables backward scheduling and deadline compliance tracking.</p></div><!-- ─── Project Template (selected at activation) ───────── --><div><label for="exec-template" class="block text-sm font-medium mb-1.5">Project Template *</label><select id="exec-template" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"><option value="">Select a template…</option>${execTemplates.map((t) => renderTemplate`<option${addAttribute(t.id, "value")}${addAttribute(hasTemplate && project.source_template_id === t.id, "selected")}>${t.template_name}</option>`)}</select>${execTemplates.length === 0 ? renderTemplate`<p class="text-xs text-warning mt-1">No project templates are configured. Create one in <a href="/workspace/settings/project-templates/" class="text-primary hover:underline">Settings → Project Templates</a> before starting execution.</p>` : renderTemplate`<p class="text-xs text-text-muted mt-1">The template defines the activities and milestones generated when execution starts. Chosen now, after the RFQ is Won.</p>`}</div><!-- ─── Project Lead Confirmation ─────────────────────── --><div class="border-t border-border pt-4"><div class="flex items-center justify-between mb-1.5"><h4 class="text-sm font-semibold">Project Lead</h4><span id="exec-driver-source" class="hidden text-[11px] px-2 py-0.5 rounded-full bg-primary/15 text-primary font-medium"></span></div><p class="text-xs text-text-muted mb-3">The single person accountable for driving this project. This is the <span class="font-medium">authoritative</span> Project Lead and must be confirmed before execution can start.</p><div class="space-y-3"><div><label for="exec-driver-role" class="block text-sm font-medium mb-1.5">Role *</label><select id="exec-driver-role" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"><option value="">Not Assigned</option>${driverRoles.map((r) => renderTemplate`<option${addAttribute(r.id, "value")}>${r.name}</option>`)}</select></div><div><label for="exec-driver-user" class="block text-sm font-medium mb-1.5">Person *</label><select id="exec-driver-user" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"><option value="">Not Assigned</option></select><p id="exec-driver-hint" class="text-xs text-text-muted mt-1">Select a role first, then the accountable person.</p></div></div><label class="flex items-start gap-2 mt-3 cursor-pointer select-none"><input type="checkbox" id="exec-driver-confirm" class="mt-0.5 rounded border-border"><span class="text-sm">Confirm Project Lead</span></label><!-- Client-side JSON of the (role_id → people) map for filtering --><script type="application/json" id="exec-driver-people">${unescapeHTML(JSON.stringify(driverPeople))}<\/script></div></div><div id="exec-modal-error" class="hidden mt-4 p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger"></div><div class="bg-surface-elevated/50 border border-border rounded-lg p-3 mt-5"><p class="text-xs font-medium text-text-muted mb-1.5">This action will:</p><ul class="text-xs text-text-muted space-y-1 list-disc list-inside"><li>Generate Activities from the project template</li><li>Generate Milestones</li><li>Run the Scheduling Engine</li><li>Calculate the Critical Path</li><li>Activate the Timeline</li><li>Assign the confirmed Project Lead</li></ul></div><div class="flex gap-3 mt-5"><button id="exec-modal-confirm" class="flex-1 px-4 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors inline-flex items-center justify-center gap-2"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M5 3l14 9-14 9V3z"></path></svg>Confirm Lead &amp; Start Execution</button><button id="exec-modal-cancel" class="px-4 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-elevated transition-colors">Cancel</button></div></div></div></div>`}${!hasWonRfq && rfqs.length > 0 && renderTemplate`<p class="text-xs text-text-muted mt-2">Waiting for an RFQ to reach Won status. Current RFQs: ${rfqs.length}</p>`}${rfqs.length === 0 && renderTemplate`<p class="text-xs text-text-muted mt-2">No RFQs created yet. <a${addAttribute(`/workspace/rfqs/new/?project_id=${project.id}`, "href")} class="text-primary hover:underline">Create an RFQ</a> to begin the quoting process.</p>`}</div></div></div>`}<!-- ─── Schedule Calculation Modal ─────────────────────────────────────── --><div id="schedule-calc-modal" class="fixed inset-0 z-50 hidden" role="dialog" aria-modal="true"><div class="absolute inset-0 bg-black/60 backdrop-blur-sm" id="sched-modal-backdrop"></div><div class="absolute inset-0 flex items-center justify-center p-4"><div class="bg-surface-card border border-border rounded-2xl shadow-xl w-full max-w-sm p-6 relative"><h3 class="text-lg font-semibold mb-1">Calculate Project Schedule</h3><p class="text-sm text-text-muted mb-4">A start date is required for schedule calculation.</p><div><label for="sched-start-date" class="block text-sm font-medium mb-1.5">Project Start Date *</label><input type="date" id="sched-start-date" required class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"></div><div id="sched-modal-error" class="hidden mt-3 p-2.5 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger"></div><div class="flex gap-3 mt-5"><button id="sched-modal-confirm" class="flex-1 px-4 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Calculate</button><button id="sched-modal-cancel" class="px-4 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-elevated transition-colors">Cancel</button></div></div></div></div><!-- ─── Change Project Driver Modal (Phase 3) ──────────────────────────── -->${canReassignDriver && renderTemplate`<div id="change-driver-modal" class="fixed inset-0 z-50 hidden" role="dialog" aria-modal="true" aria-labelledby="cd-modal-title"><div id="cd-modal-backdrop" class="absolute inset-0 bg-black/60 backdrop-blur-sm"></div><div class="absolute inset-0 flex items-center justify-center p-4"><div class="bg-surface-card border border-border rounded-2xl shadow-xl w-full max-w-md p-6 relative"><h3 id="cd-modal-title" class="text-lg font-semibold mb-1">Change Project Lead</h3><p class="text-sm text-text-muted mb-5">Reassigning the Project Lead moves accountability to another person. Project team ownership and activity assignments are not affected.</p><div class="mb-4 p-3 rounded-lg bg-surface-elevated/50 border border-border"><p class="text-[11px] text-text-muted uppercase tracking-wide mb-1">Current Lead</p><p class="text-sm font-semibold text-text">${projectDriver?.user_name || "—"}</p><p class="text-xs text-text-muted">${projectDriver?.role_name || "—"}</p></div><div class="space-y-4"><div><label for="cd-role" class="block text-sm font-medium mb-1.5">New Lead Role *</label><select id="cd-role" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"><option value="">Select role…</option>${driverRoles.map((r) => renderTemplate`<option${addAttribute(r.id, "value")}>${r.name}</option>`)}</select></div><div><label for="cd-user" class="block text-sm font-medium mb-1.5">New Lead *</label><select id="cd-user" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"><option value="">Select role first…</option></select><p id="cd-user-hint" class="text-xs text-text-muted mt-1">Only people who hold the selected role are shown.</p></div><div><label for="cd-reason" class="block text-sm font-medium mb-1.5">Reason *</label><textarea id="cd-reason" rows="3" placeholder="Why is the Project Lead changing? (required)" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors resize-none"></textarea><p class="text-xs text-text-muted mt-1">A reason is mandatory and recorded in the Project Lead history/audit.</p></div></div><div id="cd-modal-error" class="hidden mt-4 p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger"></div><div class="flex gap-3 mt-5"><button id="cd-modal-confirm" class="flex-1 px-4 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors inline-flex items-center justify-center gap-2"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"></path></svg>Change Project Lead</button><button id="cd-modal-cancel" class="px-4 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-elevated transition-colors">Cancel</button></div><!-- Client-side JSON: role_id → people map (reused pattern) --><script type="application/json" id="cd-driver-people">${unescapeHTML(JSON.stringify(driverPeople))}<\/script></div></div></div>`}<!-- ─── Tab Navigation Bar ─────────────────────────────────────────────── --><div class="sticky top-0 z-30 bg-surface-card border border-border rounded-xl -mx-1 px-1" id="project-tab-bar"><nav class="flex overflow-x-auto scrollbar-none" role="tablist" aria-label="Project sections"><button role="tab" aria-selected="true" aria-controls="tab-panel-overview" id="tab-overview" data-tab="overview" class="project-tab flex items-center gap-1.5 px-4 py-3 text-sm font-medium whitespace-nowrap border-b-2 border-primary text-primary transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 rounded-t"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"></path></svg>Overview</button><button role="tab" aria-selected="false" aria-controls="tab-panel-rfqs" id="tab-rfqs" data-tab="rfqs" class="project-tab flex items-center gap-1.5 px-4 py-3 text-sm font-medium whitespace-nowrap border-b-2 border-transparent text-text-muted hover:text-text transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 rounded-t"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg>RFQs</button><button role="tab" aria-selected="false" aria-controls="tab-panel-activities" id="tab-activities" data-tab="activities" class="project-tab flex items-center gap-1.5 px-4 py-3 text-sm font-medium whitespace-nowrap border-b-2 border-transparent text-text-muted hover:text-text transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 rounded-t"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"></path></svg>Activities</button><button role="tab" aria-selected="false" aria-controls="tab-panel-timeline" id="tab-timeline" data-tab="timeline" class="project-tab flex items-center gap-1.5 px-4 py-3 text-sm font-medium whitespace-nowrap border-b-2 border-transparent text-text-muted hover:text-text transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 rounded-t"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"></path></svg>Timeline</button><button role="tab" aria-selected="false" aria-controls="tab-panel-documents" id="tab-documents" data-tab="documents" class="project-tab flex items-center gap-1.5 px-4 py-3 text-sm font-medium whitespace-nowrap border-b-2 border-transparent text-text-muted hover:text-text transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 rounded-t"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"></path></svg>Documents</button><button role="tab" aria-selected="false" aria-controls="tab-panel-team" id="tab-team" data-tab="team" class="project-tab flex items-center gap-1.5 px-4 py-3 text-sm font-medium whitespace-nowrap border-b-2 border-transparent text-text-muted hover:text-text transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 rounded-t"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"></path></svg>Team</button><button role="tab" aria-selected="false" aria-controls="tab-panel-readiness" id="tab-readiness" data-tab="readiness" class="project-tab flex items-center gap-1.5 px-4 py-3 text-sm font-medium whitespace-nowrap border-b-2 border-transparent text-text-muted hover:text-text transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 rounded-t"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>Readiness</button><button role="tab" aria-selected="false" aria-controls="tab-panel-chat" id="tab-chat" data-tab="chat" class="project-tab flex items-center gap-1.5 px-4 py-3 text-sm font-medium whitespace-nowrap border-b-2 border-transparent text-text-muted hover:text-text transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 rounded-t"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"></path></svg>Chat<span id="chat-unread-badge" class="hidden ml-1 px-1.5 py-0.5 text-xs rounded-full bg-primary text-white font-bold">0</span></button></nav></div><!-- ═══════════════════════════════════════════════════════════════════════ --><!-- TAB PANEL: Overview                                                     --><!-- ═══════════════════════════════════════════════════════════════════════ --><div id="tab-panel-overview" role="tabpanel" aria-labelledby="tab-overview" data-tab-panel="overview" class="space-y-6">${!isPlanning ? renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`<!-- ─── KPI Summary Cards ────────────────────────────────────────────── --><div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3"><div class="bg-surface-card border border-border rounded-xl p-4"><p class="text-xs text-text-muted">Progress</p><p class="text-2xl font-bold mt-1">${kpi.progress_percentage}%</p><div class="mt-2 h-1.5 bg-surface-elevated rounded-full overflow-hidden"><div class="h-full bg-primary rounded-full transition-all"${addAttribute(`width: ${kpi.progress_percentage}%`, "style")}></div></div></div><div${addAttribute(["bg-surface-card border border-border rounded-xl p-4", healthColor(kpi.health).split(" ")[0]], "class:list")}><p class="text-xs text-text-muted">Project Health</p><p${addAttribute(["text-lg font-bold mt-1", healthColor(kpi.health).split(" ")[1] || healthColor(kpi.health)], "class:list")}>${healthIcon(kpi.health)} ${healthLabel(kpi.health)}</p><p class="text-xs text-text-muted mt-1">${kpi.completed_tasks}/${kpi.total_tasks} activities</p></div><div class="bg-surface-card border border-border rounded-xl p-4"><p class="text-xs text-text-muted">On-Time</p><p${addAttribute(["text-2xl font-bold mt-1", kpi.on_time_percentage >= 80 ? "text-success" : kpi.on_time_percentage >= 60 ? "text-warning" : "text-danger"], "class:list")}>${kpi.on_time_percentage}%</p><p class="text-xs text-text-muted mt-1">${kpi.completed_tasks} of ${kpi.total_tasks} done</p></div><div class="bg-surface-card border border-border rounded-xl p-4"><p class="text-xs text-text-muted">In Progress</p><p class="text-2xl font-bold text-blue-400 mt-1">${kpi.in_progress_tasks}</p><p class="text-xs text-text-muted mt-1">tasks active</p></div><div class="bg-surface-card border border-border rounded-xl p-4"><p class="text-xs text-text-muted">Overdue</p><p${addAttribute(["text-2xl font-bold mt-1", kpi.overdue_tasks > 0 ? "text-danger" : "text-success"], "class:list")}>${kpi.overdue_tasks}</p><p class="text-xs text-text-muted mt-1">tasks late</p></div><div class="bg-surface-card border border-border rounded-xl p-4"><p class="text-xs text-text-muted">Critical Path</p><p class="text-2xl font-bold text-warning mt-1">${kpi.critical_path_tasks}</p><p class="text-xs text-text-muted mt-1">critical tasks</p></div><div class="bg-surface-card border border-border rounded-xl p-4"><p class="text-xs text-text-muted">Deadline</p>${kpi.days_to_deadline !== null ? renderTemplate`<p${addAttribute(["text-2xl font-bold mt-1", kpi.days_to_deadline >= 7 ? "text-success" : kpi.days_to_deadline >= 0 ? "text-warning" : "text-danger"], "class:list")}>${kpi.days_to_deadline >= 0 ? kpi.days_to_deadline : Math.abs(kpi.days_to_deadline)}</p>` : renderTemplate`<p class="text-2xl font-bold text-text-muted mt-1">—</p>`}<p class="text-xs text-text-muted mt-1">${kpi.days_to_deadline !== null ? kpi.days_to_deadline >= 0 ? "days left" : "days overdue" : "no deadline"}</p></div></div>${(risk_summary?.is_at_risk || readiness_summary && readiness_summary.not_ready_milestones > 0) && renderTemplate`<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">${risk_summary?.is_at_risk && renderTemplate`<div${addAttribute(["border rounded-xl p-4", risk_summary.overall_risk_level === "critical" ? "bg-red-500/5 border-red-500/30" : risk_summary.overall_risk_level === "high" ? "bg-orange-500/5 border-orange-500/30" : "bg-yellow-500/5 border-yellow-500/30"], "class:list")}><div class="flex items-center gap-2 mb-2"><svg${addAttribute(["w-4 h-4", risk_summary.overall_risk_level === "critical" ? "text-red-400" : risk_summary.overall_risk_level === "high" ? "text-orange-400" : "text-yellow-400"], "class:list")} fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path></svg><span class="text-xs font-semibold uppercase tracking-wider">Risk: ${risk_summary.overall_risk_level}</span></div><p class="text-sm text-text-muted">${risk_summary.total_active_risks} active risk${risk_summary.total_active_risks !== 1 ? "s" : ""}</p><div class="mt-2 flex flex-wrap gap-2 text-xs">${risk_summary.task_risk_count > 0 && renderTemplate`<span class="px-2 py-0.5 rounded-full bg-surface-elevated">${risk_summary.task_risk_count} task</span>`}${risk_summary.dependency_risk_count > 0 && renderTemplate`<span class="px-2 py-0.5 rounded-full bg-surface-elevated">${risk_summary.dependency_risk_count} dependency</span>`}${risk_summary.milestone_risk_count > 0 && renderTemplate`<span class="px-2 py-0.5 rounded-full bg-surface-elevated">${risk_summary.milestone_risk_count} milestone</span>`}</div>${risk_summary.primary_risk_drivers.length > 0 && renderTemplate`<p class="text-xs text-text-muted mt-2 truncate"${addAttribute(risk_summary.primary_risk_drivers[0].reason, "title")}>Top risk: ${risk_summary.primary_risk_drivers[0].reason}</p>`}</div>`}${readiness_summary && readiness_summary.not_ready_milestones > 0 && renderTemplate`<div class="bg-amber-500/5 border border-amber-500/20 rounded-xl p-4"><div class="flex items-center gap-2 mb-2"><svg class="w-4 h-4 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg><span class="text-xs font-semibold uppercase tracking-wider">Readiness: ${readiness_summary.overall_readiness_percent}%</span></div><p class="text-sm text-text-muted">${readiness_summary.not_ready_milestones} milestone${readiness_summary.not_ready_milestones !== 1 ? "s" : ""} not ready</p><div class="mt-2 flex flex-wrap gap-2 text-xs"><span class="px-2 py-0.5 rounded-full bg-surface-elevated">${readiness_summary.ready_milestones}/${readiness_summary.total_milestones} ready</span>${readiness_summary.milestones.filter((m) => !m.is_ready).slice(0, 2).map((m) => renderTemplate`<span class="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-300">${m.milestone_name}: ${m.readiness_percent}%</span>`)}</div></div>`}</div>`}<!-- ─── Main Content: Two columns on desktop ─────────────────────────── --><div class="grid grid-cols-1 lg:grid-cols-3 gap-6"><!-- Left Column: Schedule Variance + Progress --><div class="lg:col-span-2 space-y-6"><!-- Planned vs Actual Summary --><div class="bg-surface-card border border-border rounded-xl p-5"><h2 class="text-sm font-semibold text-text mb-4">Planned vs Actual</h2><div class="grid grid-cols-1 sm:grid-cols-2 gap-4"><div class="space-y-3"><div class="flex items-center justify-between"><span class="text-xs text-text-muted">Planned Start</span><span class="text-sm font-medium">${formatDate(schedule_variance.planned_start)}</span></div><div class="flex items-center justify-between"><span class="text-xs text-text-muted">Actual Start</span><span class="text-sm font-medium">${formatDate(schedule_variance.actual_start)}</span></div><div class="flex items-center justify-between"><span class="text-xs text-text-muted">Start Variance</span><span${addAttribute(["text-sm font-medium", varianceColor(schedule_variance.start_variance_days)], "class:list")}>${formatVariance(schedule_variance.start_variance_days)}</span></div></div><div class="space-y-3"><div class="flex items-center justify-between"><span class="text-xs text-text-muted">Planned End</span><span class="text-sm font-medium">${formatDate(schedule_variance.planned_end)}</span></div><div class="flex items-center justify-between"><span class="text-xs text-text-muted">Estimated End</span><span class="text-sm font-medium">${formatDate(schedule_variance.estimated_end)}</span></div><div class="flex items-center justify-between"><span class="text-xs text-text-muted">End Variance</span><span${addAttribute(["text-sm font-medium", varianceColor(schedule_variance.end_variance_days)], "class:list")}>${formatVariance(schedule_variance.end_variance_days)}</span></div></div></div>${schedule_variance.tasks_early + schedule_variance.tasks_on_time + schedule_variance.tasks_late > 0 && renderTemplate`<div class="mt-4 pt-4 border-t border-border/50"><div class="flex items-center gap-6 text-xs"><div class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-success"></span><span class="text-text-muted">Early</span><span class="font-medium">${schedule_variance.tasks_early}</span></div><div class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-primary"></span><span class="text-text-muted">On Time</span><span class="font-medium">${schedule_variance.tasks_on_time}</span></div><div class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-danger"></span><span class="text-text-muted">Late</span><span class="font-medium">${schedule_variance.tasks_late}</span></div>${schedule_variance.average_task_delay_days !== 0 && renderTemplate`<div class="ml-auto"><span class="text-text-muted">Avg delay:</span><span${addAttribute(["font-medium ml-1", schedule_variance.average_task_delay_days > 0 ? "text-danger" : "text-success"], "class:list")}>${schedule_variance.average_task_delay_days > 0 ? "+" : ""}${schedule_variance.average_task_delay_days}d</span></div>`}</div></div>`}${schedule_variance.deadline && renderTemplate`<div class="mt-4 pt-4 border-t border-border/50 flex items-center justify-between"><span class="text-xs text-text-muted">Customer Deadline</span><span class="text-sm font-medium">${formatDate(schedule_variance.deadline)}</span></div>`}</div><!-- Progress Summary --><div class="bg-surface-card border border-border rounded-xl p-5"><div class="flex items-center justify-between mb-4"><h2 class="text-sm font-semibold text-text">Progress Summary</h2>${progress.last_completion && renderTemplate`<span class="text-xs text-text-muted">Last completed: ${formatDate(progress.last_completion)}</span>`}</div><div class="mb-4"><div class="flex items-center justify-between mb-1.5"><span class="text-xs text-text-muted">Overall Completion</span><span class="text-sm font-bold">${progress.overall_percentage}%</span></div><div class="h-3 bg-surface-elevated rounded-full overflow-hidden"><div class="h-full bg-primary rounded-full transition-all"${addAttribute(`width: ${progress.overall_percentage}%`, "style")}></div></div></div><div class="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-4"><div class="text-center p-2 rounded-lg bg-surface-elevated/50"><p class="text-lg font-bold text-success">${progress.status_breakdown.completed}</p><p class="text-xs text-text-muted">Done</p></div><div class="text-center p-2 rounded-lg bg-surface-elevated/50"><p class="text-lg font-bold text-blue-400">${progress.status_breakdown.in_progress}</p><p class="text-xs text-text-muted">Active</p></div><div class="text-center p-2 rounded-lg bg-surface-elevated/50"><p class="text-lg font-bold text-text-muted">${progress.status_breakdown.not_started}</p><p class="text-xs text-text-muted">Pending</p></div><div class="text-center p-2 rounded-lg bg-surface-elevated/50"><p class="text-lg font-bold text-danger">${progress.status_breakdown.blocked}</p><p class="text-xs text-text-muted">Blocked</p></div><div class="text-center p-2 rounded-lg bg-surface-elevated/50"><p class="text-lg font-bold text-text-muted">${progress.status_breakdown.skipped}</p><p class="text-xs text-text-muted">Skipped</p></div></div>${progress.department_progress.length > 0 ? renderTemplate`<div class="space-y-2"><p class="text-xs text-text-muted font-medium uppercase tracking-wide">Department Progress</p>${progress.department_progress.map((dept) => renderTemplate`<div class="flex items-center gap-3"><span class="text-xs text-text-muted w-36 truncate"${addAttribute(dept.department_name, "title")}>${dept.department_name}</span><div class="flex-1 h-2 bg-surface-elevated rounded-full overflow-hidden"><div${addAttribute(["h-full rounded-full", dept.percentage === 100 ? "bg-success" : "bg-primary/70"], "class:list")}${addAttribute(`width: ${dept.percentage}%`, "style")}></div></div><span class="text-xs font-medium w-12 text-right">${dept.completed}/${dept.total}</span><span class="text-xs text-text-muted w-10 text-right">${dept.percentage}%</span></div>`)}</div>` : renderTemplate`<div class="text-center py-3"><p class="text-xs text-text-muted">No activities generated yet.</p></div>`}${progress.completed_last_7_days > 0 && renderTemplate`<div class="mt-4 pt-3 border-t border-border/50"><span class="text-xs text-text-muted">Velocity: <span class="font-medium text-text">${progress.completed_last_7_days} tasks completed in last 7 days</span></span></div>`}</div></div><!-- Right Column: Milestones + Project Info --><div class="space-y-6"><!-- Milestone Overview --><div class="bg-surface-card border border-border rounded-xl p-5"><h2 class="text-sm font-semibold text-text mb-4">Milestones</h2>${milestones.total === 0 ? renderTemplate`<p class="text-sm text-text-muted text-center py-4">No milestones defined.</p>` : renderTemplate`<div><div class="grid grid-cols-2 gap-3 mb-4"><div class="text-center p-2 rounded-lg bg-surface-elevated/50"><p class="text-lg font-bold text-success">${milestones.reached}</p><p class="text-xs text-text-muted">Reached</p></div><div class="text-center p-2 rounded-lg bg-surface-elevated/50"><p class="text-lg font-bold text-blue-400">${milestones.pending}</p><p class="text-xs text-text-muted">Pending</p></div></div>${milestones.missed > 0 && renderTemplate`<div class="mb-4 p-2.5 rounded-lg bg-danger/5 border border-danger/20"><p class="text-xs text-danger font-medium">${milestones.missed} milestone${milestones.missed > 1 ? "s" : ""} missed</p></div>`}${milestones.next_milestone && renderTemplate`<div class="mb-4 p-3 rounded-lg bg-primary/5 border border-primary/20"><p class="text-xs text-text-muted mb-0.5">Next Milestone</p><p class="text-sm font-medium">${milestones.next_milestone.milestone_name}</p><p class="text-xs text-text-muted mt-1">${formatDate(milestones.next_milestone.planned_date)}${milestones.next_milestone.is_critical && renderTemplate`<span class="ml-1.5 text-warning">● Critical</span>`}</p></div>`}<div class="space-y-2 max-h-80 overflow-y-auto">${milestones.milestones.map((m) => renderTemplate`<div${addAttribute(["flex items-start gap-2.5 p-2 rounded-lg", m.is_overdue ? "bg-danger/5" : ""], "class:list")}><span${addAttribute([
		"text-sm mt-0.5 flex-shrink-0",
		milestoneStatusColor(m.status),
		m.is_overdue && m.status === "pending" ? "text-danger" : ""
	], "class:list")}>${milestoneStatusIcon(m.status, m.is_overdue)}</span><div class="min-w-0 flex-1"><p class="text-sm truncate">${m.milestone_name}</p><div class="flex items-center gap-2 mt-0.5"><span class="text-xs text-text-muted">${formatDate(m.planned_date)}</span>${m.days_variance !== null && m.days_variance !== 0 && renderTemplate`<span${addAttribute(["text-xs font-medium", m.days_variance > 0 ? "text-danger" : "text-success"], "class:list")}>${m.days_variance > 0 ? `+${m.days_variance}d` : `${m.days_variance}d`}</span>`}${m.is_critical && renderTemplate`<span class="text-xs text-warning">● Critical</span>`}</div></div></div>`)}</div></div>`}</div><!-- ─── Phase 3: Project Driver Card (authoritative) ──────────────── -->${projectDriver && projectDriver.is_assigned && renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-5" id="project-driver-card"><div class="flex items-center justify-between mb-3"><h2 class="text-sm font-semibold text-text uppercase tracking-wide">Project Lead</h2><span class="text-[11px] px-2 py-0.5 rounded-full bg-primary/15 text-primary font-medium">Authoritative</span></div><div class="flex items-start gap-3"><div class="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center flex-shrink-0 font-semibold">${(projectDriver.user_name || "?").slice(0, 1).toUpperCase()}</div><div class="min-w-0 flex-1"><p class="text-sm font-semibold text-text truncate" id="pd-user-name">${projectDriver.user_name || "Unassigned"}</p><p class="text-xs text-text-muted truncate" id="pd-role-name">${projectDriver.role_name || "—"}</p>${driverAssignedAt && renderTemplate`<p class="text-[11px] text-text-muted mt-1">Assigned: ${formatDate(driverAssignedAt.slice(0, 10))}</p>`}</div></div><div class="mt-3 flex items-center gap-2">${canReassignDriver && renderTemplate`<button id="change-driver-btn" class="px-3 py-1.5 text-xs font-medium bg-primary/10 text-primary rounded-lg hover:bg-primary/20 transition-colors inline-flex items-center gap-1.5"><svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"></path></svg>Change Project Lead</button>`}<button id="driver-history-btn" class="px-3 py-1.5 text-xs font-medium border border-border rounded-lg hover:bg-surface-elevated transition-colors inline-flex items-center gap-1.5"><svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>History</button></div><!-- Driver History (inline, lazy-loaded) --><div id="driver-history-panel" class="hidden mt-4 pt-4 border-t border-border/50"><p class="text-xs text-text-muted font-medium uppercase tracking-wide mb-2">Project Lead History</p><div id="driver-history-list" class="space-y-2 max-h-72 overflow-y-auto"><p class="text-xs text-text-muted text-center py-2">Loading history…</p></div></div></div>`}<!-- Project Info Card --><div class="bg-surface-card border border-border rounded-xl p-5"><h2 class="text-sm font-semibold text-text mb-3">Project Info</h2><div class="space-y-2.5 text-sm"><div class="flex items-center justify-between"><span class="text-text-muted">Status</span><span${addAttribute(["text-xs px-2 py-0.5 rounded-full font-medium", statusColor(project.status)], "class:list")}>${statusLabel(project.status)}</span></div><div class="flex items-center justify-between"><span class="text-text-muted">Total Tasks</span><span class="font-medium">${project.total_tasks}</span></div><div class="flex items-center justify-between"><span class="text-text-muted">Completed</span><span class="font-medium">${project.completed_tasks}</span></div>${schedule_variance.planned_duration_days !== null && renderTemplate`<div class="flex items-center justify-between"><span class="text-text-muted">Duration</span><span class="font-medium">${schedule_variance.planned_duration_days} days</span></div>`}${template_name && renderTemplate`<div class="flex items-center justify-between"><span class="text-text-muted">Template</span><span class="font-medium truncate max-w-[140px]">${template_name}</span></div>`}<div class="flex items-center justify-between"><span class="text-text-muted">Created</span><span class="font-medium">${formatDate(project.created_at)}</span></div></div></div></div></div><!-- ─── Execution Analytics (Progress Trend + Schedule Variance) ─────── --><div class="grid grid-cols-1 lg:grid-cols-2 gap-4"><!-- Progress Trend Chart --><div class="bg-surface-card border border-border rounded-xl p-5"><div class="flex items-center justify-between mb-4"><h2 class="text-sm font-semibold text-text">Progress Trend</h2><div class="flex items-center gap-2 text-xs text-text-muted">${velocity.average_per_week > 0 ? renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`<span class="px-2 py-0.5 rounded-full bg-primary/10 text-primary">${velocity.average_per_week}/wk avg</span><span>${velocity.completed_last_7_days} this week</span>` })}` : renderTemplate`<span>No velocity data yet</span>`}</div></div>${progressTrend.length > 0 ? renderTemplate`<div class="relative h-48" id="overview-progress-chart-container"><canvas id="overview-progress-chart" class="w-full h-full"></canvas></div>` : renderTemplate`<div class="flex items-center justify-center h-32 text-sm text-text-muted"><p>Progress trend will appear as activities are completed.</p></div>`}${progressTrend.length > 0 && renderTemplate`<div class="mt-3 flex items-center gap-4 text-xs text-text-muted"><span class="flex items-center gap-1"><span class="w-3 h-0.5 bg-primary inline-block rounded"></span> Completed</span><span class="flex items-center gap-1"><span class="w-3 h-0.5 bg-text-muted/30 inline-block rounded"></span> Total</span></div>`}</div><!-- Schedule Variance Chart --><div class="bg-surface-card border border-border rounded-xl p-5"><div class="flex items-center justify-between mb-4"><h2 class="text-sm font-semibold text-text">Schedule Variance</h2>${schedule_variance.tasks_early + schedule_variance.tasks_on_time + schedule_variance.tasks_late > 0 && renderTemplate`<span${addAttribute(["text-xs px-2 py-0.5 rounded-full", schedule_variance.average_task_delay_days > 0 ? "bg-danger/10 text-danger" : schedule_variance.average_task_delay_days < 0 ? "bg-success/10 text-success" : "bg-success/10 text-success"], "class:list")}>${schedule_variance.average_task_delay_days > 0 ? `Avg ${schedule_variance.average_task_delay_days}d late` : schedule_variance.average_task_delay_days < 0 ? `Avg ${Math.abs(schedule_variance.average_task_delay_days)}d early` : "On Time"}</span>`}</div>${schedule_variance.tasks_early + schedule_variance.tasks_on_time + schedule_variance.tasks_late > 0 ? renderTemplate`<div><div class="relative h-48" id="overview-variance-chart-container"><canvas id="overview-variance-chart" class="w-full h-full"></canvas></div><div class="mt-3 grid grid-cols-3 gap-2 text-center text-xs"><div><span class="block text-lg font-bold text-success">${schedule_variance.tasks_early}</span><span class="text-text-muted">Early</span></div><div><span class="block text-lg font-bold text-primary">${schedule_variance.tasks_on_time}</span><span class="text-text-muted">On Time</span></div><div><span class="block text-lg font-bold text-danger">${schedule_variance.tasks_late}</span><span class="text-text-muted">Late</span></div></div></div>` : renderTemplate`<div class="flex items-center justify-center h-32 text-sm text-text-muted"><p>Schedule variance will appear when actual execution dates are recorded.</p></div>`}</div></div>` })}` : renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-5"><h2 class="text-sm font-semibold text-text mb-3">Project Info</h2><div class="space-y-2.5 text-sm"><div class="flex items-center justify-between"><span class="text-text-muted">Status</span><span${addAttribute(["text-xs px-2 py-0.5 rounded-full font-medium", statusColor(project.status)], "class:list")}>${statusLabel(project.status)}</span></div>${customer && renderTemplate`<div class="flex items-center justify-between"><span class="text-text-muted">Customer</span><span class="font-medium">${customer.company_name}</span></div>`}${template_name && renderTemplate`<div class="flex items-center justify-between"><span class="text-text-muted">Template</span><span class="font-medium truncate max-w-[140px]">${template_name}</span></div>`}<div class="flex items-center justify-between"><span class="text-text-muted">Created</span><span class="font-medium">${formatDate(project.created_at)}</span></div></div></div>`}</div><!-- ═══════════════════════════════════════════════════════════════════════ --><!-- TAB PANEL: RFQs                                                         --><!-- ═══════════════════════════════════════════════════════════════════════ --><div id="tab-panel-rfqs" role="tabpanel" aria-labelledby="tab-rfqs" data-tab-panel="rfqs" class="hidden"><div class="bg-surface-card border border-border rounded-xl overflow-hidden"><div class="px-5 py-4 border-b border-border flex items-center justify-between"><div class="flex items-center gap-2"><h2 class="text-sm font-semibold">RFQs</h2><span class="text-xs bg-surface-elevated px-2 py-0.5 rounded-full text-text-muted">${rfqs.length}</span></div>${canEdit && renderTemplate`<a${addAttribute(`/workspace/rfqs/new/?project_id=${project.id}`, "href")} class="text-xs text-primary hover:underline inline-flex items-center gap-1"><svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"></path></svg>New RFQ</a>`}</div>${rfqs.length === 0 ? renderTemplate`<div class="px-5 py-8 text-center"><p class="text-sm text-text-muted">No RFQs linked to this project yet.</p>${canEdit && renderTemplate`<a${addAttribute(`/workspace/rfqs/new/?project_id=${project.id}`, "href")} class="inline-flex items-center gap-1.5 mt-3 px-4 py-2 bg-primary/10 text-primary text-sm rounded-lg hover:bg-primary/20 transition-colors"><svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"></path></svg>Create First RFQ</a>`}</div>` : renderTemplate`<div class="overflow-x-auto"><table class="w-full text-sm"><thead><tr class="bg-surface-elevated/50 text-text-muted"><th class="text-left px-4 py-2.5 text-xs font-medium">RFQ #</th><th class="text-left px-4 py-2.5 text-xs font-medium">Part</th><th class="text-left px-4 py-2.5 text-xs font-medium">Status</th><th class="text-left px-4 py-2.5 text-xs font-medium">Priority</th><th class="text-right px-4 py-2.5 text-xs font-medium">Value</th><th class="text-left px-4 py-2.5 text-xs font-medium">Created</th></tr></thead><tbody class="divide-y divide-border/50">${rfqs.map((rfq) => renderTemplate`<tr class="hover:bg-surface-elevated/30 transition-colors"><td class="px-4 py-3"><a${addAttribute(`/workspace/rfqs/${rfq.id}/`, "href")} class="text-primary hover:underline font-mono text-xs">${rfq.rfq_number}</a></td><td class="px-4 py-3 text-text max-w-[200px] truncate">${rfq.part_name || "—"}</td><td class="px-4 py-3"><span${addAttribute(["text-xs px-2 py-0.5 rounded-full font-medium", rfq.status === "won" ? "bg-success/10 text-success" : rfq.status === "lost" ? "bg-danger/10 text-danger" : rfq.status === "cancelled" ? "bg-text-muted/10 text-text-muted" : "bg-blue-500/10 text-blue-400"], "class:list")}>${statusLabel(rfq.status)}</span></td><td class="px-4 py-3 text-xs">${statusLabel(rfq.priority)}</td><td class="px-4 py-3 text-right text-xs">${rfq.estimated_value ? `${rfq.currency_code} ${rfq.estimated_value.toLocaleString()}` : "—"}</td><td class="px-4 py-3 text-xs text-text-muted">${formatDate(rfq.created_at)}</td></tr>`)}</tbody></table></div>`}</div></div><!-- ═══════════════════════════════════════════════════════════════════════ --><!-- TAB PANEL: Activities                                                   --><!-- ═══════════════════════════════════════════════════════════════════════ --><div id="tab-panel-activities" role="tabpanel" aria-labelledby="tab-activities" data-tab-panel="activities" class="hidden">${!isPlanning ? renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-5" id="activities-section"><div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4"><div><h2 class="text-sm font-semibold text-text">Activities</h2>${activitySummary && renderTemplate`<div class="flex items-center gap-3 mt-1 text-xs text-text-muted flex-wrap"><span>${activitySummary.total} total</span><span class="text-success">${activitySummary.by_status.completed} done</span><span class="text-blue-400">${activitySummary.by_status.in_progress} active</span>${activitySummary.by_status.submitted > 0 && renderTemplate`<span class="text-amber-400">${activitySummary.by_status.submitted} submitted</span>`}${activitySummary.overdue > 0 && renderTemplate`<span class="text-danger">${activitySummary.overdue} overdue</span>`}${activitySummary.critical > 0 && renderTemplate`<span class="text-warning">${activitySummary.critical} critical</span>`}</div>`}</div><div class="flex items-center gap-2">${canEdit && !isPlanning && renderTemplate`<button id="add-activity-btn" class="px-3 py-1.5 text-xs font-medium bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors inline-flex items-center gap-1"><svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 4v16m8-8H4"></path></svg>Add Activity</button>`}${canEdit && !isPlanning && renderTemplate`<button id="activity-config-btn" class="px-3 py-1.5 text-xs font-medium bg-surface-elevated border border-border text-text-muted rounded-lg hover:bg-surface-elevated/80 hover:text-text transition-colors inline-flex items-center gap-1.5" title="Configure evidence &amp; approval requirements for activities"><svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"></path><circle cx="12" cy="12" r="3"></circle></svg>Activity Configuration</button>`}${canEdit && renderTemplate`<button id="calculate-schedule-btn" class="px-3 py-1.5 text-xs bg-primary/10 text-primary border border-primary/30 rounded-lg hover:bg-primary/20 transition-colors inline-flex items-center gap-1.5" title="Calculate or recalculate project schedule based on dependencies, durations, and calendar"><svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z"></path></svg>Calculate Schedule</button>`}<input type="text" id="activity-search" placeholder="Search activities..." class="px-3 py-1.5 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary w-48"><select id="activity-status-filter" class="px-2 py-1.5 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary"><option value="">All Statuses</option><option value="not_started">Not Started</option><option value="in_progress">In Progress</option><option value="submitted">Submitted</option><option value="completed">Completed</option><option value="blocked">Blocked</option><option value="skipped">Skipped</option></select><select id="activity-priority-filter" class="hidden sm:block px-2 py-1.5 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary"><option value="">All Priorities</option><option value="critical">Critical</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select></div></div>${activities.length === 0 ? renderTemplate`<p class="text-sm text-text-muted text-center py-8">No activities in this project.</p>` : renderTemplate`<div class="activities-table-wrapper"><table class="w-full text-sm activities-table"><thead><tr class="border-b border-border text-left text-xs text-text-muted uppercase tracking-wide"><th class="px-2 py-3 font-medium w-8">☰</th><th class="px-3 py-3 font-medium" style="min-width:180px">Activity</th><th class="px-3 py-3 font-medium w-[90px]">Status</th><th class="px-2 py-3 font-medium w-[72px] text-center">Progress</th><th class="px-2 py-3 font-medium w-[60px] text-center col-evidence">Evidence</th><th class="px-2 py-3 font-medium w-[60px] text-center col-approval">Approval</th><th class="px-3 py-3 font-medium w-[150px] col-department">Department</th><th class="px-3 py-3 font-medium w-[130px] col-assigned">Assigned To</th><th class="px-3 py-3 font-medium w-[90px] col-date">Start</th><th class="px-3 py-3 font-medium w-[90px] col-date">Finish</th><th class="px-2 py-3 font-medium w-[50px] text-center">Indicators</th></tr></thead><tbody id="activities-tbody">${activities.map((activity) => {
		const isOverdue = !!(activity.planned_finish && activity.planned_finish < todayStr && activity.status !== "completed" && activity.status !== "skipped");
		const isCritical = activity.is_critical === 1;
		const indentLevel = activity.parent_task_id ? 1 : 0;
		return renderTemplate`<tr${addAttribute(["border-b border-border/50 hover:bg-surface-elevated/30 transition-colors cursor-pointer activity-row", isOverdue && "bg-danger/5"], "class:list")}${addAttribute(activity.id, "data-task-id")}${addAttribute(activity.status, "data-status")}${addAttribute(activity.priority, "data-priority")}${addAttribute(activity.assigned_department || "", "data-department")}${addAttribute(activity.parent_task_id || "", "data-parent-id")}${addAttribute(activity.sort_order, "data-sort-order")}><td class="px-2 py-2.5 text-text-muted font-mono text-xs cursor-grab active:cursor-grabbing drag-handle" draggable="true"${addAttribute(activity.sort_order, "data-sort-order")}>☰</td><td class="px-3 py-2.5"><div class="flex items-center gap-2 min-w-0"${addAttribute(indentLevel > 0 ? `padding-left: ${indentLevel * 1.25}rem` : "", "style")}><span class="truncate font-medium text-text activity-name">${activity.task_name}</span>${activity.is_milestone === 1 && renderTemplate`<span class="text-xs text-primary flex-shrink-0" title="Milestone">◆</span>`}${activityDocCounts[activity.id] > 0 && renderTemplate`<button class="text-xs text-text-muted hover:text-primary transition-colors activity-docs-btn flex-shrink-0"${addAttribute(activity.id, "data-task-id")}${addAttribute(activity.task_name, "data-task-name")} title="View activity documents">📎${activityDocCounts[activity.id]}</button>`}</div><span class="text-[11px] text-text-muted font-mono"${addAttribute(indentLevel > 0 ? `padding-left: ${indentLevel * 1.25}rem` : "", "style")}>${activity.task_code}</span></td><td class="px-3 py-2.5"><span${addAttribute([
			"text-xs px-2 py-0.5 rounded-full font-medium whitespace-nowrap",
			activity.status === "completed" && "bg-success/10 text-success",
			activity.status === "in_progress" && "bg-blue-500/10 text-blue-400",
			activity.status === "submitted" && "bg-amber-500/10 text-amber-400",
			activity.status === "not_started" && "bg-surface-elevated text-text-muted",
			activity.status === "blocked" && "bg-danger/10 text-danger",
			activity.status === "skipped" && "bg-surface-elevated text-text-muted"
		], "class:list")}>${activity.status === "not_started" ? "Not Started" : activity.status === "in_progress" ? "In Progress" : activity.status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}</span></td><td class="px-3 py-2.5 text-center"><div class="flex items-center gap-1"><div class="flex-1 h-1.5 bg-surface-elevated rounded-full overflow-hidden"><div class="h-full bg-primary rounded-full"${addAttribute(`width: ${activity.progress_percentage}%`, "style")}></div></div><span class="text-[11px] text-text-muted w-7 text-right">${activity.progress_percentage}%</span></div></td><td class="px-2 py-2.5 text-center col-evidence">${(() => {
			const ev = evidenceStatus[activity.id];
			if (ev && ev.is_complete && ev.required_total > 0) return renderTemplate`<button class="evidence-cell-btn text-xs text-success hover:bg-success/10 px-2 py-1 rounded transition-colors font-medium"${addAttribute(activity.id, "data-task-id")}${addAttribute(activity.task_name, "data-task-name")} title="Evidence complete — click to view">✓ ${ev.required_satisfied}/${ev.required_total}</button>`;
			if (ev && !ev.is_complete) return renderTemplate`<button class="evidence-cell-btn text-xs text-warning hover:bg-warning/10 px-2 py-1 rounded transition-colors"${addAttribute(activity.id, "data-task-id")}${addAttribute(activity.task_name, "data-task-name")} title="Evidence incomplete — click to view">${ev.required_satisfied}/${ev.required_total}</button>`;
			return renderTemplate`<span class="text-xs text-text-muted">—</span>`;
		})()}</td><td class="px-2 py-2.5 text-center col-approval">${(() => {
			const task = activity;
			const ap = approvalStatus[activity.id];
			if (ap && ap.current_status === "approved") return renderTemplate`<button class="approval-cell-btn text-xs text-success hover:bg-success/10 px-2 py-1 rounded transition-colors font-medium"${addAttribute(activity.id, "data-task-id")}${addAttribute(activity.task_name, "data-task-name")} title="Approved — click for details">✓ Approved</button>`;
			if (ap && ap.current_status === "rejected") return renderTemplate`<button class="approval-cell-btn text-xs text-danger hover:bg-danger/10 px-2 py-1 rounded transition-colors font-medium"${addAttribute(activity.id, "data-task-id")}${addAttribute(activity.task_name, "data-task-name")} title="Rejected — click for details">✗ Rejected</button>`;
			if (ap && ap.current_status === "pending") return renderTemplate`<button class="approval-cell-btn text-xs text-amber-400 hover:bg-amber-400/10 px-2 py-1 rounded transition-colors font-medium"${addAttribute(activity.id, "data-task-id")}${addAttribute(activity.task_name, "data-task-name")} title="Pending approval — click for details">⏳ Pending</button>`;
			if (task.requires_approval) {
				const approverName = ap?.configured_approver_name;
				return renderTemplate`<span class="text-xs text-text-muted"${addAttribute(approverName ? `Approver: ${approverName}` : "Approval required — awaiting submission", "title")}><span class="block">✓ Required</span>${approverName && renderTemplate`<span class="block text-[10px] text-primary/80 truncate max-w-[80px]"${addAttribute(approverName, "title")}>${approverName}</span>`}</span>`;
			}
			return renderTemplate`<span class="text-xs text-text-muted">—</span>`;
		})()}</td><td class="px-3 py-2.5 text-xs text-text-muted col-department"><span class="truncate block"${addAttribute(activity.assigned_department ? activity.assigned_department.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "", "title")}>${activity.assigned_department ? activity.assigned_department.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "—"}</span></td><td class="px-3 py-2.5 text-xs text-text-muted col-assigned"><span class="truncate block max-w-[120px]"${addAttribute(activity.assigned_user_name || "", "title")}>${activity.assigned_user_id ? renderTemplate`<span class="flex items-center gap-1"><span class="w-1.5 h-1.5 rounded-full bg-success inline-block flex-shrink-0"></span><span class="truncate">${activity.assigned_user_name || "Assigned"}</span></span>` : renderTemplate`<span class="text-warning/70">Unassigned</span>`}</span></td><td class="px-3 py-2.5 text-xs text-text-muted whitespace-nowrap col-date">${formatDate(activity.planned_start)}</td><td class="px-3 py-2.5 text-xs text-text-muted whitespace-nowrap col-date">${formatDate(activity.planned_finish)}</td><td class="px-3 py-2.5 text-center"><div class="flex items-center justify-center gap-1">${isOverdue && renderTemplate`<span class="text-danger text-xs" title="Overdue">⚠</span>`}${isCritical && renderTemplate`<span class="text-warning text-xs" title="Critical Path">★</span>`}${!isOverdue && !isCritical && renderTemplate`<span class="text-text-muted text-xs">—</span>`}</div></td></tr>`;
	})}</tbody></table></div>`}${activitiesPagination.total_pages > 1 && renderTemplate`<div class="flex items-center justify-between mt-4 pt-4 border-t border-border/50"><span class="text-xs text-text-muted">Showing ${(activitiesPagination.page - 1) * activitiesPagination.per_page + 1}–${Math.min(activitiesPagination.page * activitiesPagination.per_page, activitiesPagination.total)} of ${activitiesPagination.total}</span><div class="flex items-center gap-1">${activitiesPagination.page > 1 && renderTemplate`<a${addAttribute(`?page=${activitiesPagination.page - 1}#activities`, "href")} class="px-2.5 py-1 text-xs border border-border rounded hover:bg-surface-elevated">← Prev</a>`}${activitiesPagination.page < activitiesPagination.total_pages && renderTemplate`<a${addAttribute(`?page=${activitiesPagination.page + 1}#activities`, "href")} class="px-2.5 py-1 text-xs border border-border rounded hover:bg-surface-elevated">Next →</a>`}</div></div>`}</div>` : renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-8 text-center"><p class="text-sm text-text-muted">Start project execution to access this section.</p></div>`}</div><!-- ═══════════════════════════════════════════════════════════════════════ --><!-- TAB PANEL: Timeline                                                     --><!-- ═══════════════════════════════════════════════════════════════════════ --><div id="tab-panel-timeline" role="tabpanel" aria-labelledby="tab-timeline" data-tab-panel="timeline" class="hidden space-y-6">${!isPlanning ? renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`<!-- ─── Timeline & Gantt Chart (Phase 7.4) ────────────────────────────── --><div class="bg-surface-card border border-border rounded-xl overflow-hidden" id="timeline-section"><div class="px-5 py-4 border-b border-border flex items-center justify-between"><div class="flex items-center gap-2"><h2 class="text-sm font-semibold text-text">Timeline</h2><span class="text-xs bg-surface-elevated px-2 py-0.5 rounded-full text-text-muted" id="timeline-task-count">${activities.length} activities</span></div><div class="flex items-center gap-2"><div class="flex items-center gap-1 border border-border rounded-lg overflow-hidden"><button id="gantt-zoom-out" class="px-2 py-1 text-xs hover:bg-surface-elevated transition-colors" title="Zoom Out">−</button><span id="gantt-zoom-label" class="px-2 py-1 text-xs text-text-muted border-x border-border">Week</span><button id="gantt-zoom-in" class="px-2 py-1 text-xs hover:bg-surface-elevated transition-colors" title="Zoom In">+</button></div><button id="gantt-toggle-critical" class="px-2.5 py-1 text-xs border border-border rounded-lg hover:bg-surface-elevated transition-colors inline-flex items-center gap-1" title="Highlight Critical Path"><span class="text-warning">★</span> Critical</button><button id="gantt-goto-today" class="px-2.5 py-1 text-xs border border-border rounded-lg hover:bg-surface-elevated transition-colors" title="Scroll to Today">Today</button><button id="gantt-toggle-baseline" class="px-2.5 py-1 text-xs border border-border rounded-lg hover:bg-surface-elevated transition-colors inline-flex items-center gap-1" title="Toggle Baseline Display"${addAttribute(project.has_baseline !== 1 ? "display:none" : "", "style")}><span class="w-3 h-0.5 bg-text-muted/60 inline-block rounded-full"></span> Baseline</button>${canEdit && renderTemplate`<button id="gantt-recalculate" class="px-2.5 py-1 text-xs bg-primary/10 text-primary border border-primary/30 rounded-lg hover:bg-primary/20 transition-colors inline-flex items-center gap-1" title="Recalculate Schedule"><svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"></path></svg>Recalculate</button>`}</div></div><!-- Gantt Chart Container — Unified Scroll Architecture --><!-- ONE vertical scroll for both activity labels and Gantt bars.
             Horizontal scroll only affects the timeline area.
             Activity column is sticky-left during horizontal scroll.
             Each row contains BOTH the label and bar from the same activity record. --><script type="application/json" id="gantt-deps-data">${unescapeHTML(JSON.stringify(ganttDeps))}<\/script><div id="gantt-container" class="relative overflow-x-auto overflow-y-auto" style="min-height: 300px; max-height: 500px;"><!-- Sticky header row: Activity label header + Timescale --><div class="flex sticky top-0 z-20 bg-surface-card" id="gantt-header-row"><div class="w-[200px] min-w-[200px] h-8 border-b border-r border-border bg-surface-elevated/50 flex items-center px-3 sticky left-0 z-30"><span class="text-xs text-text-muted font-medium">Activity</span></div><div class="h-8 bg-surface-elevated/50 border-b border-border flex-shrink-0" id="gantt-timescale"></div></div><!-- Body: unified rows — each row = label (sticky left) + bar area --><div class="relative" id="gantt-body"><!-- Today marker spans the full body height in the timeline area --><div id="gantt-today-marker" class="absolute top-0 bottom-0 w-px bg-primary/60 z-[5] hidden" style="left: 0;"><div class="absolute -top-0 -left-2.5 text-[9px] text-primary font-medium bg-primary/10 px-1 rounded">Today</div></div><!-- Dependency arrows SVG overlay — size set by JS --><svg id="gantt-dependencies-svg" class="absolute top-0 left-0 pointer-events-none z-[3]" style="overflow:visible;"></svg>${activities.filter((a) => a.planned_start && a.planned_finish).map((activity) => {
		const isCrit = activity.is_critical === 1;
		const isMilestone = activity.is_milestone === 1;
		const progress = activity.progress_percentage || 0;
		return renderTemplate`<div class="flex h-7 border-b border-border/30 gantt-row"${addAttribute(activity.id, "data-task-id")}${addAttribute(activity.planned_start, "data-start")}${addAttribute(activity.planned_finish, "data-finish")}${addAttribute(activity.actual_start || "", "data-actual-start")}${addAttribute(activity.actual_finish || "", "data-actual-finish")}${addAttribute(progress, "data-progress")}${addAttribute(isCrit ? "1" : "0", "data-critical")}${addAttribute(isMilestone ? "1" : "0", "data-milestone")}${addAttribute(activity.status, "data-status")}${addAttribute(activity.total_float, "data-float")}${addAttribute(activity.constraint_type || "none", "data-constraint-type")}${addAttribute(activity.constraint_date || "", "data-constraint-date")}${addAttribute(activity.schedule_mode || "auto", "data-schedule-mode")}${addAttribute(activity.constraint_conflict_status || "none", "data-conflict-status")}${addAttribute(activity.constraint_conflict_details || "", "data-conflict-details")}${addAttribute(activity.baseline_start || "", "data-baseline-start")}${addAttribute(activity.baseline_finish || "", "data-baseline-finish")}${addAttribute(activity.baseline_duration || "", "data-baseline-duration")}><div${addAttribute(["w-[200px] min-w-[200px] flex items-center px-3 border-r border-border/30 bg-surface-card text-xs sticky left-0 z-10", isCrit ? "font-medium" : "text-text-muted"], "class:list")}${addAttribute(activity.task_name, "title")}>${isMilestone && renderTemplate`<span class="text-primary mr-1" aria-label="Milestone">◆</span>`}${activity.schedule_mode === "manual" && renderTemplate`<span class="text-amber-400 mr-1 flex-shrink-0" title="Manual schedule" aria-label="Manual schedule">⊙</span>`}${activity.constraint_conflict_status === "conflict" && renderTemplate`<span class="text-danger mr-1 flex-shrink-0" title="Scheduling conflict" aria-label="Scheduling conflict">▲</span>`}${activity.constraint_conflict_status === "warning" && renderTemplate`<span class="text-warning mr-1 flex-shrink-0" title="Scheduling warning" aria-label="Scheduling warning">△</span>`}<span class="truncate">${activity.task_name}</span>${activity.constraint_type && activity.constraint_type !== "none" && renderTemplate`<span class="text-purple-400 ml-1 flex-shrink-0 text-[10px]"${addAttribute(`${activity.constraint_type} constraint`, "title")}${addAttribute(`${activity.constraint_type} constraint`, "aria-label")}>⧫</span>`}</div><div class="flex-shrink-0 relative flex items-center gantt-bar-cell"></div></div>`;
	})}</div>${activities.filter((a) => a.planned_start && a.planned_finish).length === 0 && renderTemplate`<div class="absolute inset-0 flex items-center justify-center"><div class="text-center"><p class="text-sm text-text-muted">No scheduled activities to display.</p><p class="text-xs text-text-muted mt-1">Run the scheduling engine to generate timeline dates.</p></div></div>`}</div><!-- Legend --><div class="px-5 py-3 border-t border-border flex items-center gap-4 text-xs text-text-muted flex-wrap" id="gantt-legend"><div class="flex items-center gap-1.5"><span class="w-4 h-2.5 rounded-sm bg-primary/70 inline-block"></span> Normal</div><div class="flex items-center gap-1.5"><span class="w-4 h-2.5 rounded-sm bg-danger/70 inline-block"></span> Critical Path</div><div class="flex items-center gap-1.5"><span class="w-4 h-2.5 rounded-sm bg-success/70 inline-block"></span> Completed</div><div class="flex items-center gap-1.5"><span class="text-primary">◆</span> Milestone</div><div class="flex items-center gap-1.5"><span class="w-px h-4 bg-primary/60 inline-block"></span> Today</div><div class="flex items-center gap-1.5"><span class="w-4 h-0.5 border-t border-dashed border-text-muted inline-block"></span> Dependency</div><div class="flex items-center gap-1.5"><span class="text-purple-400">⧫</span> Constraint</div><div class="flex items-center gap-1.5"><span class="text-amber-400">⊙</span> Manual Schedule</div><div class="flex items-center gap-1.5"><span class="text-warning">△</span> Warning</div><div class="flex items-center gap-1.5"><span class="text-danger">▲</span> Conflict</div><div class="flex items-center gap-1.5" id="gantt-baseline-legend"${addAttribute(project.has_baseline !== 1 ? "display:none" : "", "style")}><span class="w-4 h-1 bg-text-muted/40 inline-block rounded-full"></span> Baseline</div></div></div><!-- ─── Baseline Controls (Phase 11.3C-3) ─────────────────────────────── --><div class="bg-surface-card border border-border rounded-xl overflow-hidden" id="baseline-controls-section"><div class="px-5 py-4 flex items-center justify-between"><div class="flex items-center gap-3"><h3 class="text-sm font-semibold text-text">Schedule Baseline</h3>${project.has_baseline === 1 ? renderTemplate`<span class="inline-flex items-center gap-1.5 px-2 py-0.5 text-xs rounded-full bg-success/10 text-success border border-success/20"><span class="w-1.5 h-1.5 bg-success rounded-full"></span> Active</span>` : renderTemplate`<span class="inline-flex items-center gap-1.5 px-2 py-0.5 text-xs rounded-full bg-surface-elevated text-text-muted">No baseline</span>`}</div><div class="flex items-center gap-2" id="baseline-actions">${project.has_baseline !== 1 && canEdit && renderTemplate`<button id="btn-set-baseline" class="px-3 py-1.5 text-xs bg-primary/10 text-primary border border-primary/30 rounded-lg hover:bg-primary/20 transition-colors inline-flex items-center gap-1.5" title="Capture current schedule as baseline"><svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>Set Baseline</button>`}${project.has_baseline === 1 && renderTemplate`<div class="flex items-center gap-3 text-xs text-text-muted"><span>Set: <span id="baseline-set-date" class="text-text">${project.baseline_set_at ? (/* @__PURE__ */ new Date(project.baseline_set_at.replace(" ", "T") + "Z")).toLocaleDateString("en-IN", {
		day: "2-digit",
		month: "short",
		year: "numeric"
	}) : ""}</span></span></div>`}${project.has_baseline === 1 && isOwnerOrAdmin(user.access_type || user.role) && renderTemplate`<button id="btn-clear-baseline" class="px-3 py-1.5 text-xs text-danger border border-danger/30 rounded-lg hover:bg-danger/10 transition-colors inline-flex items-center gap-1.5" title="Clear baseline (Admin only)"><svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>Clear Baseline</button>`}</div></div><div id="baseline-feedback" class="hidden px-5 py-2 text-xs border-t border-border"></div></div><!-- ─── Project Timeline Events (Phase 7.4) ───────────────────────────── --><div class="bg-surface-card border border-border rounded-xl overflow-hidden" id="timeline-events-section"><div class="px-5 py-4 border-b border-border flex items-center justify-between"><div class="flex items-center gap-2"><h2 class="text-sm font-semibold text-text">Activity History</h2></div><div class="flex items-center gap-2"><select id="timeline-event-filter" class="px-2 py-1.5 text-xs bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary"><option value="">All Events</option><option value="schedule_generated,schedule_recalculated">Schedule</option><option value="task_started,task_completed,task_status_changed">Task Status</option><option value="dependency_added,dependency_removed,dependency_updated">Dependencies</option><option value="milestone_reached,milestone_missed,milestone_date_changed">Milestones</option><option value="task_assigned,task_reassigned">Assignments</option></select></div></div><div id="timeline-events-list" class="divide-y divide-border/50 max-h-96 overflow-y-auto"><div class="px-5 py-6 text-center text-sm text-text-muted">Loading timeline events...</div></div><div id="timeline-events-pagination" class="px-5 py-3 border-t border-border flex items-center justify-between hidden"><span id="timeline-events-info" class="text-xs text-text-muted"></span><div class="flex items-center gap-1"><button id="timeline-prev-btn" class="px-2.5 py-1 text-xs border border-border rounded hover:bg-surface-elevated disabled:opacity-50" disabled>← Prev</button><button id="timeline-next-btn" class="px-2.5 py-1 text-xs border border-border rounded hover:bg-surface-elevated disabled:opacity-50" disabled>Next →</button></div></div></div>` })}` : renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-8 text-center"><p class="text-sm text-text-muted">Start project execution to access this section.</p></div>`}<!-- ─── Import Timeplan (TPI-4) — Always visible regardless of project status ── -->${canImportTimeplan && renderTemplate`<div class="bg-surface-card border border-border rounded-xl overflow-hidden" id="timeplan-import-section"><div class="px-5 py-4 border-b border-border flex items-center justify-between"><div class="flex items-center gap-2"><h2 class="text-sm font-semibold text-text">Timeplan Import</h2><span class="text-xs bg-surface-elevated px-2 py-0.5 rounded-full text-text-muted" id="import-history-count"></span></div><button id="btn-import-timeplan" class="px-3 py-2 text-xs font-medium bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors inline-flex items-center gap-1.5"><svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"></path></svg>Import Timeplan</button></div><div id="import-history-list" class="divide-y divide-border/50"><div class="px-5 py-4 text-center text-sm text-text-muted">No imports yet.</div></div></div>`}<!-- ─── Import Timeplan Modal (TPI-4) ─────────────────────────────────── --><div id="timeplan-import-modal" class="hidden fixed inset-0 z-50 flex items-center justify-center" role="dialog" aria-modal="true" aria-labelledby="import-modal-title"><div class="absolute inset-0 bg-black/60 backdrop-blur-sm" id="import-modal-backdrop"></div><div class="relative w-full max-w-2xl mx-4 bg-surface-card border border-border rounded-2xl shadow-2xl max-h-[90vh] flex flex-col"><div class="px-6 py-4 border-b border-border flex items-center justify-between flex-shrink-0"><h2 id="import-modal-title" class="text-base font-semibold text-text">Import Timeplan</h2><button id="import-modal-close" class="p-1.5 rounded-lg hover:bg-surface-elevated transition-colors" aria-label="Close"><svg class="w-5 h-5 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M6 18L18 6M6 6l12 12"></path></svg></button></div><div class="flex-1 overflow-y-auto px-6 py-5"><div id="import-step-upload" class="space-y-4"><p class="text-sm text-text-muted">Upload your project schedule to import tasks, milestones, and dependencies.</p><div id="import-profile-section" class="space-y-2"><label class="text-xs font-medium text-text-muted">Import Profile (optional)</label><select id="import-profile-select" class="w-full px-3 py-2 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary"><option value="">Auto-detect mapping</option></select></div><div id="import-drop-zone" class="border-2 border-dashed border-border rounded-xl p-8 text-center cursor-pointer hover:border-primary/50 hover:bg-primary/5 transition-colors" role="button" tabindex="0" aria-label="Drop file here or click to browse"><svg class="w-10 h-10 mx-auto text-text-muted/50 mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"></path></svg><p class="text-sm font-medium text-text">Drag & drop file here</p><p class="text-xs text-text-muted mt-1">or click to browse</p><div class="mt-3 flex items-center justify-center gap-2"><span class="text-xs bg-surface-elevated px-2 py-0.5 rounded">.xlsx</span><span class="text-xs bg-surface-elevated px-2 py-0.5 rounded">.xls</span><span class="text-xs bg-surface-elevated px-2 py-0.5 rounded">.xml</span><span class="text-xs bg-surface-elevated px-2 py-0.5 rounded">.mpp</span></div><p class="text-xs text-text-muted mt-2">Maximum file size: 50 MB</p></div><input type="file" id="import-file-input" class="hidden" accept=".xlsx,.xls,.xml,.mpp"><div id="import-file-selected" class="hidden p-3 bg-surface-elevated border border-border rounded-lg flex items-center justify-between"><div class="flex items-center gap-2"><svg class="w-4 h-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg><span id="import-file-name" class="text-sm text-text truncate max-w-[300px]"></span><span id="import-file-size" class="text-xs text-text-muted"></span></div><button id="import-file-remove" class="p-1 rounded hover:bg-surface-card transition-colors" aria-label="Remove file"><svg class="w-4 h-4 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M6 18L18 6M6 6l12 12"></path></svg></button></div></div><div id="import-step-progress" class="hidden space-y-4"><div class="space-y-3"><div class="flex items-center gap-2" id="progress-uploading"><div class="w-4 h-4 rounded-full border-2 border-primary border-t-transparent animate-spin"></div><span class="text-sm text-text">Uploading file...</span></div><div class="flex items-center gap-2 opacity-40" id="progress-detecting"><div class="w-4 h-4 rounded-full border-2 border-border"></div><span class="text-sm text-text-muted">Detecting format...</span></div><div class="flex items-center gap-2 opacity-40" id="progress-parsing"><div class="w-4 h-4 rounded-full border-2 border-border"></div><span class="text-sm text-text-muted">Reading timeplan...</span></div><div class="flex items-center gap-2 opacity-40" id="progress-building"><div class="w-4 h-4 rounded-full border-2 border-border"></div><span class="text-sm text-text-muted">Building canonical model...</span></div></div><div class="h-2 bg-surface-elevated rounded-full overflow-hidden mt-4"><div id="import-progress-bar" class="h-full bg-primary rounded-full transition-all duration-500" style="width: 10%"></div></div></div><div id="import-step-success" class="hidden space-y-4"><div class="space-y-2"><div class="flex items-center gap-2 text-success"><svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M5 13l4 4L19 7"></path></svg><span class="text-sm font-medium">File uploaded</span></div><div class="flex items-center gap-2 text-success"><svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M5 13l4 4L19 7"></path></svg><span class="text-sm font-medium">Format detected: <span id="import-format-name" class="text-text"></span></span></div><div class="flex items-center gap-2 text-success"><svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M5 13l4 4L19 7"></path></svg><span class="text-sm font-medium">Timeplan parsed</span></div></div><div class="grid grid-cols-3 gap-3 mt-4"><div class="bg-surface-elevated rounded-lg p-3 text-center"><p class="text-xl font-bold text-text" id="import-stat-tasks">0</p><p class="text-xs text-text-muted">Tasks</p></div><div class="bg-surface-elevated rounded-lg p-3 text-center"><p class="text-xl font-bold text-text" id="import-stat-milestones">0</p><p class="text-xs text-text-muted">Milestones</p></div><div class="bg-surface-elevated rounded-lg p-3 text-center"><p class="text-xl font-bold text-text" id="import-stat-deps">0</p><p class="text-xs text-text-muted">Dependencies</p></div></div><div class="mt-3 flex items-center gap-2"><span class="text-xs font-medium text-text-muted">Status:</span><span id="import-status-badge" class="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full bg-success/10 text-success">Ready for validation</span></div></div><div id="import-step-mapping" class="hidden space-y-4"><div class="flex items-center gap-2 p-3 bg-warning/10 border border-warning/30 rounded-lg"><svg class="w-4 h-4 text-warning flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg><p class="text-xs text-warning">Column mapping required. Please map your spreadsheet columns to timeplan fields.</p></div><div class="border border-border rounded-lg overflow-hidden"><div class="grid grid-cols-3 gap-0 bg-surface-elevated px-3 py-2 border-b border-border"><span class="text-xs font-medium text-text-muted">Source Column</span><span class="text-xs font-medium text-text-muted">MfgCal Field</span><span class="text-xs font-medium text-text-muted">Status</span></div><div id="mapping-table-body" class="divide-y divide-border/50 max-h-72 overflow-y-auto"></div></div><div class="flex items-center gap-2 mt-3"><input type="checkbox" id="mapping-save-profile" class="w-4 h-4 rounded border-border text-primary focus:ring-primary"><label for="mapping-save-profile" class="text-xs text-text-muted">Save this mapping as a reusable profile</label></div><div id="mapping-profile-name-row" class="hidden flex items-center gap-2"><input type="text" id="mapping-profile-name" class="flex-1 px-3 py-2 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary" placeholder="Profile name..."></div></div><div id="import-step-error" class="hidden space-y-4"><div class="flex items-start gap-3 p-4 bg-danger/10 border border-danger/30 rounded-lg"><svg class="w-5 h-5 text-danger flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg><div><p class="text-sm font-medium text-danger">Import Failed</p><p id="import-error-message" class="text-xs text-text-muted mt-1"></p></div></div></div></div><div class="px-6 py-4 border-t border-border flex items-center justify-between flex-shrink-0"><button id="import-btn-cancel" class="px-4 py-2 text-sm font-medium text-text-muted border border-border rounded-lg hover:bg-surface-elevated transition-colors">Cancel</button><div class="flex items-center gap-2"><button id="import-btn-upload" class="hidden px-4 py-2 text-sm font-medium bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed" disabled>Upload</button><button id="import-btn-submit-mapping" class="hidden px-4 py-2 text-sm font-medium bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors">Apply Mapping</button><button id="import-btn-continue" class="hidden px-4 py-2 text-sm font-medium bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors">Continue</button><button id="import-btn-retry" class="hidden px-4 py-2 text-sm font-medium border border-border rounded-lg hover:bg-surface-elevated transition-colors">Try Again</button></div></div></div></div></div><!-- ═══════════════════════════════════════════════════════════════════════ --><!-- TAB PANEL: Documents                                                    --><!-- ═══════════════════════════════════════════════════════════════════════ --><div id="tab-panel-documents" role="tabpanel" aria-labelledby="tab-documents" data-tab-panel="documents" class="hidden space-y-6">${!isPlanning ? renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`<!-- Project Documents Management --><div class="bg-surface-card border border-border rounded-xl p-5"><div class="flex items-center justify-between mb-4"><div class="flex items-center gap-2"><h2 class="text-sm font-semibold text-text">Project Documents</h2><span class="text-xs bg-surface-elevated px-2 py-0.5 rounded-full text-text-muted">📎 ${projectDocCount}</span></div><div class="flex items-center gap-2"><button id="view-project-docs-btn" class="px-3 py-2 text-xs font-medium border border-border rounded-lg hover:bg-surface-elevated transition-colors">Browse All Documents</button>${canEdit && renderTemplate`<button id="upload-project-doc-btn" class="px-3 py-2 text-xs font-medium bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors">Upload Document</button>`}</div></div><p class="text-sm text-text-muted">Manage project documents, drawings, specifications, and other files. Click "Browse All Documents" to open the full document drawer with search, filtering, and version history.</p></div>` })}` : renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-8 text-center"><p class="text-sm text-text-muted">Start project execution to access this section.</p></div>`}</div><!-- ═══════════════════════════════════════════════════════════════════════ --><!-- TAB PANEL: Team                                                         --><!-- ═══════════════════════════════════════════════════════════════════════ --><div id="tab-panel-team" role="tabpanel" aria-labelledby="tab-team" data-tab-panel="team" class="hidden"><div class="bg-surface-card border border-border rounded-xl overflow-hidden" id="team-section"><div class="px-5 py-4 border-b border-border flex items-center justify-between"><div class="flex items-center gap-2"><h2 class="text-sm font-semibold text-text">Project Team</h2><span class="text-xs bg-surface-elevated px-2 py-0.5 rounded-full text-text-muted" id="team-member-count">—</span></div>${canEdit && renderTemplate`<div class="flex items-center gap-2"><button id="repair-ownership-btn" class="text-xs px-3 py-1.5 border border-warning/50 text-warning rounded-lg hover:bg-warning/10 transition-colors inline-flex items-center gap-1.5" title="Re-sync unassigned activities from team mappings"><svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"></path></svg>Repair Ownership</button><button id="add-team-member-btn" class="text-xs px-3 py-1.5 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors inline-flex items-center gap-1.5"><svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"></path></svg>Add Team Member</button></div>`}</div><!-- Add Team Member Form (hidden by default) --><div id="team-add-form" class="px-5 py-4 border-b border-border bg-surface-elevated/30 hidden"><div class="grid grid-cols-1 sm:grid-cols-3 gap-3"><div><label class="block text-xs font-medium text-text-muted mb-1">Department *</label><select id="team-dept-select" class="w-full px-3 py-2 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary"><option value="">Select department...</option></select></div><div><label class="block text-xs font-medium text-text-muted mb-1">Primary Owner *</label><select id="team-primary-select" class="w-full px-3 py-2 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary"><option value="">Select user...</option></select></div><div><label class="block text-xs font-medium text-text-muted mb-1">Backup Owner</label><select id="team-backup-select" class="w-full px-3 py-2 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary"><option value="">None</option></select></div></div><div id="team-form-error" class="hidden mt-3 p-2.5 bg-danger/10 border border-danger/30 rounded-lg text-xs text-danger"></div><div class="flex items-center gap-2 mt-3"><button id="team-save-btn" class="px-4 py-2 text-xs font-medium bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors">Save</button><button id="team-cancel-btn" class="px-4 py-2 text-xs font-medium border border-border rounded-lg hover:bg-surface-elevated transition-colors">Cancel</button></div></div><!-- Team Table --><div id="team-loading" class="px-5 py-8 text-center"><p class="text-sm text-text-muted">Loading team members...</p></div><div id="team-empty" class="px-5 py-8 text-center hidden"><div class="flex flex-col items-center gap-2"><svg class="w-10 h-10 text-text-muted/30" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"></path></svg><p class="text-sm text-text-muted">No team members assigned yet.</p><p class="text-xs text-text-muted">Add departments and owners to manage project responsibilities.</p></div></div><div id="team-table-container" class="hidden overflow-x-auto"><table class="w-full text-sm"><thead><tr class="bg-surface-elevated/50 text-text-muted border-b border-border"><th class="text-left px-4 py-2.5 text-xs font-medium">Department</th><th class="text-left px-4 py-2.5 text-xs font-medium">Primary Owner</th><th class="text-left px-4 py-2.5 text-xs font-medium">Backup Owner</th><th class="text-left px-4 py-2.5 text-xs font-medium">Email</th><th class="text-left px-4 py-2.5 text-xs font-medium">Role</th><th class="text-left px-4 py-2.5 text-xs font-medium">Status</th><th class="text-center px-4 py-2.5 text-xs font-medium">Actions</th></tr></thead><tbody id="team-tbody" class="divide-y divide-border/50"></tbody></table></div></div></div></div>${canEdit && !isPlanning && renderTemplate`<div id="activity-config-sidebar" class="fixed inset-y-0 right-0 w-full sm:w-[520px] bg-surface-card border-l border-border shadow-2xl transform translate-x-full transition-transform duration-300 ease-in-out z-50 overflow-hidden" aria-hidden="true"><div class="h-full flex flex-col"><div class="flex items-center justify-between px-5 py-4 border-b border-border flex-shrink-0"><div class="flex items-center gap-2"><svg class="w-4 h-4 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"></path><circle cx="12" cy="12" r="3"></circle></svg><h3 class="text-sm font-semibold text-text">Activity Configuration</h3></div><button id="config-sidebar-close" class="text-text-muted hover:text-text p-1 rounded-lg hover:bg-surface-elevated transition-colors"><svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg></button></div><div class="flex-1 overflow-y-auto"><!-- Activity Selector --><div class="px-5 py-4 border-b border-border/50"><label class="block text-xs font-medium text-text-muted mb-1.5">Select Activity</label><select id="config-activity-select" class="w-full px-3 py-2 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary"><option value="">— Choose an activity —</option></select></div><!-- Configuration Content (loads after selection) --><div id="config-sidebar-body" class="px-5 py-4"><div class="text-center py-12"><svg class="w-8 h-8 text-text-muted/50 mx-auto mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"></path><circle cx="12" cy="12" r="3"></circle></svg><p class="text-sm text-text-muted">Select an activity above to configure evidence and approval requirements.</p><p class="text-xs text-text-muted mt-2">Only Project Engineers, PMs, and Administrators can modify configuration.</p></div></div></div></div></div><div id="config-sidebar-backdrop" class="fixed inset-0 bg-black/40 z-40 hidden" aria-hidden="true"></div>`}<div id="activity-drawer" class="fixed inset-y-0 right-0 w-full sm:w-[600px] bg-surface-card border-l border-border shadow-2xl transform translate-x-full transition-transform duration-300 ease-in-out z-50 overflow-hidden" aria-hidden="true"><div class="h-full flex flex-col"><div class="flex items-center justify-between px-5 py-4 border-b border-border flex-shrink-0"><h3 class="text-sm font-semibold text-text truncate flex-1 mr-3" id="drawer-title">Activity Details</h3><div class="flex items-center gap-2 flex-shrink-0"><button id="drawer-add-subactivity-btn" class="hidden px-3 py-1.5 text-xs font-medium bg-primary/10 text-primary rounded-lg hover:bg-primary/20 transition-colors inline-flex items-center gap-1"><svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 4v16m8-8H4"></path></svg>Subactivity</button><button id="drawer-close-btn" class="text-text-muted hover:text-text p-1 rounded-lg hover:bg-surface-elevated transition-colors"><svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg></button></div></div><div class="flex-1 overflow-y-auto px-5 py-4" id="drawer-body"><div class="text-center py-8 text-text-muted text-sm">Loading...</div></div></div></div><div id="drawer-backdrop" class="fixed inset-0 bg-black/40 z-40 hidden" aria-hidden="true"></div><div id="document-drawer" class="fixed inset-y-0 right-0 w-full sm:w-[520px] bg-surface-card border-l border-border shadow-2xl transform translate-x-full transition-transform duration-300 ease-in-out z-50 overflow-hidden" aria-hidden="true"><div class="h-full flex flex-col"><div class="flex items-center justify-between px-5 py-4 border-b border-border flex-shrink-0"><div><h3 class="text-sm font-semibold text-text" id="doc-drawer-title">Documents</h3><p class="text-xs text-text-muted" id="doc-drawer-subtitle"></p></div><div class="flex items-center gap-2"><button id="doc-upload-btn" class="text-xs px-3 py-1.5 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors hidden">Upload</button><button id="doc-drawer-close-btn" class="text-text-muted hover:text-text p-1 rounded-lg hover:bg-surface-elevated transition-colors"><svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg></button></div></div><div class="px-5 py-3 border-b border-border/50 flex items-center gap-2 flex-shrink-0"><input type="text" id="doc-search-input" placeholder="Search documents..." class="flex-1 px-3 py-1.5 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary"><select id="doc-category-filter" class="px-2 py-1.5 text-xs bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary"><option value="">All Categories</option><option value="2d_drawing">2D Drawing</option><option value="3d_model">3D Model</option><option value="step_file">STEP File</option><option value="pdf_drawing">PDF Drawing</option><option value="customer_specification">Specification</option><option value="technical_requirement">Technical</option><option value="other">Other</option></select></div><div class="flex-1 overflow-y-auto px-5 py-4" id="doc-drawer-body"><div class="text-center py-8 text-text-muted text-sm">Loading...</div></div><div id="doc-upload-form" class="px-5 py-4 border-t border-border hidden flex-shrink-0"><form id="doc-upload-form-element" enctype="multipart/form-data"><div class="flex items-center gap-2"><input type="file" id="doc-file-input" class="flex-1 text-xs file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-medium file:bg-primary/10 file:text-primary hover:file:bg-primary/20"><select id="doc-upload-category" class="px-2 py-1.5 text-xs bg-surface-elevated border border-border rounded-lg"><option value="other">Other</option><option value="2d_drawing">2D Drawing</option><option value="3d_model">3D Model</option><option value="step_file">STEP File</option><option value="pdf_drawing">PDF Drawing</option><option value="customer_specification">Specification</option><option value="technical_requirement">Technical</option></select><button type="submit" class="px-3 py-1.5 text-xs font-medium bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors">Upload</button></div><input type="text" id="doc-upload-reason" placeholder="Reason (optional)" class="mt-2 w-full px-3 py-1.5 text-xs bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary"></form></div></div></div><div id="doc-drawer-backdrop" class="fixed inset-0 bg-black/40 z-40 hidden" aria-hidden="true"></div>${canEdit && !isPlanning && renderTemplate`<div id="add-activity-modal" class="fixed inset-0 z-50 hidden" aria-hidden="true"><div class="fixed inset-0 bg-black/50" id="add-activity-modal-backdrop"></div><div class="fixed inset-0 flex items-center justify-center p-4"><div class="bg-surface-card rounded-xl shadow-2xl border border-border w-full max-w-lg max-h-[90vh] overflow-y-auto"><div class="flex items-center justify-between px-5 py-4 border-b border-border"><h3 class="text-sm font-semibold text-text" id="add-activity-modal-title">Add Activity</h3><button id="add-activity-modal-close" class="text-text-muted hover:text-text p-1 rounded-lg hover:bg-surface-elevated transition-colors"><svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg></button></div><form id="add-activity-form" class="px-5 py-4 space-y-4"><input type="hidden" id="add-activity-parent-id" value=""><div><label class="block text-xs font-medium text-text-muted mb-1">Activity Name <span class="text-danger">*</span></label><input type="text" id="add-activity-name" required placeholder="e.g., Material Preparation" class="w-full px-3 py-2 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary"></div><div class="grid grid-cols-2 gap-3"><div><label class="block text-xs font-medium text-text-muted mb-1">Activity Code</label><input type="text" id="add-activity-code" placeholder="Auto-generated if empty" class="w-full px-3 py-2 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary"></div><div><label class="block text-xs font-medium text-text-muted mb-1">Priority</label><select id="add-activity-priority" class="w-full px-3 py-2 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary"><option value="medium">Medium</option><option value="low">Low</option><option value="high">High</option><option value="critical">Critical</option></select></div></div><div><label class="block text-xs font-medium text-text-muted mb-1">Description</label><textarea id="add-activity-description" rows="2" placeholder="Optional description" class="w-full px-3 py-2 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary resize-none"></textarea></div><div class="grid grid-cols-2 gap-3"><div><label class="block text-xs font-medium text-text-muted mb-1">Responsible Department</label><select id="add-activity-dept" class="w-full px-3 py-2 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary"><option value="">None</option></select></div><div><label class="block text-xs font-medium text-text-muted mb-1">Assigned User</label><select id="add-activity-user" class="w-full px-3 py-2 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary"><option value="">Auto-assign</option></select></div></div><div class="grid grid-cols-3 gap-3"><div><label class="block text-xs font-medium text-text-muted mb-1">Planned Start</label><input type="date" id="add-activity-start" class="w-full px-3 py-2 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary"></div><div><label class="block text-xs font-medium text-text-muted mb-1">Planned Finish</label><input type="date" id="add-activity-finish" class="w-full px-3 py-2 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary"></div><div><label class="block text-xs font-medium text-text-muted mb-1">Duration (days)</label><input type="number" id="add-activity-duration" min="0" placeholder="Working days" class="w-full px-3 py-2 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary"></div></div><div class="grid grid-cols-2 gap-3"><div><label class="block text-xs font-medium text-text-muted mb-1">Parent Activity</label><select id="add-activity-parent-select" class="w-full px-3 py-2 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary"><option value="">Root (no parent)</option></select></div><div><label class="block text-xs font-medium text-text-muted mb-1">Predecessor (FS dependency)</label><select id="add-activity-predecessor" class="w-full px-3 py-2 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary"><option value="">None</option></select></div></div><div class="flex items-center gap-3"><label class="flex items-center gap-2 text-xs text-text-muted cursor-pointer"><input type="checkbox" id="add-activity-required" checked class="rounded border-border text-primary focus:ring-primary">Required</label><label class="flex items-center gap-2 text-xs text-text-muted cursor-pointer"><input type="checkbox" id="add-activity-milestone" class="rounded border-border text-primary focus:ring-primary">Milestone</label></div><div id="add-activity-error" class="hidden text-xs text-danger p-2 rounded-lg bg-danger/5 border border-danger/20"></div><div class="flex items-center justify-end gap-3 pt-2 border-t border-border/50"><button type="button" id="add-activity-cancel-btn" class="px-4 py-2 text-sm font-medium border border-border rounded-lg hover:bg-surface-elevated transition-colors">Cancel</button><button type="submit" id="add-activity-submit-btn" class="px-4 py-2 text-sm font-medium bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors">Create Activity</button></div></form></div></div></div>`}<div id="tab-panel-readiness" role="tabpanel" aria-labelledby="tab-readiness" data-tab-panel="readiness" class="hidden space-y-4"><div id="readiness-summary-container"></div><div id="readiness-detail-container"></div></div><div id="tab-panel-chat" role="tabpanel" aria-labelledby="tab-chat" data-tab-panel="chat" class="hidden"><div class="bg-surface-card border border-border rounded-xl overflow-hidden flex flex-row" style="height: calc(100vh - 260px); min-height: 400px;"><!-- Left: Chat Conversation Column --><div class="flex-1 flex flex-col min-w-0"><!-- Chat Header --><div class="flex items-center justify-between px-4 py-3 border-b border-border bg-surface-alt/30"><div class="flex items-center gap-2"><svg class="w-5 h-5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"></path></svg><h3 class="font-semibold text-sm text-text">Project Chat</h3></div><!-- Attachments button: only functional on mobile (<1024px) --><button id="chat-attachments-btn" class="lg:hidden text-xs text-primary hover:text-primary/80 flex items-center gap-1 transition-colors" title="View Chat Attachments"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13"></path></svg>Attachments</button></div><!-- Error Banner --><div id="chat-error" class="hidden px-4 py-2 bg-danger/10 text-danger text-sm border-b border-danger/20"></div><!-- Messages Container --><div id="chat-messages-container" class="flex-1 overflow-y-auto px-2 py-4 space-y-1"><div class="flex items-center justify-center h-full text-text-muted"><p class="text-sm">Loading messages...</p></div></div><!-- Mention Dropdown --><div id="chat-mention-dropdown" class="hidden absolute bottom-24 left-4 right-4 max-h-48 overflow-y-auto bg-surface-card border border-border rounded-lg shadow-lg z-50"></div><!-- Task Reference Selector --><div class="border-t border-border px-4 py-2 bg-surface-alt/20" id="chat-task-row"><select id="chat-task-select" class="w-full text-xs bg-transparent text-text-muted border-0 outline-none cursor-pointer p-0"><option value="">Link to task (optional)</option></select></div><!-- Message Composer --><div class="border-t border-border px-4 py-3 bg-surface-card"><div class="flex items-end gap-2"><button id="chat-attach-btn" type="button" class="shrink-0 p-2 text-text-muted hover:text-primary transition-colors rounded-lg hover:bg-primary/10" title="Attach file"><svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13"></path></svg></button><input type="file" id="chat-file-input" class="hidden" accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt,.csv,.zip"><textarea id="chat-message-input" rows="1" placeholder="Type a message... (@mention to notify)" class="flex-1 resize-none border border-border rounded-lg px-3 py-2 text-sm bg-surface-elevated text-text placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-all max-h-24 overflow-y-auto" style="field-sizing: content;"></textarea><button id="chat-send-btn" type="button" class="shrink-0 p-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50" title="Send message"><svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"></path></svg></button></div></div></div><!-- Right: Attachments Sidebar (visible on desktop, drawer on mobile) --><!-- Mobile overlay backdrop --><div id="chat-sidebar-overlay" class="hidden fixed inset-0 bg-black/50 z-40 lg:hidden"></div><aside id="chat-sidebar" class="hidden lg:flex flex-col w-[280px] border-l border-border bg-surface-card shrink-0 fixed lg:relative right-0 top-0 h-full lg:h-auto z-50 lg:z-auto"><!-- Sidebar Header --><div class="flex items-center justify-between px-4 py-3 border-b border-border bg-surface-alt/30"><div class="flex items-center gap-2"><svg class="w-4 h-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13"></path></svg><span class="text-sm font-semibold text-text">Chat Attachments</span><span id="chat-sidebar-count" class="hidden text-[10px] font-bold bg-primary/20 text-primary px-1.5 py-0.5 rounded-full">0</span></div><!-- Close button: only visible on mobile --><button id="chat-sidebar-close" class="lg:hidden text-text-muted hover:text-text p-1 rounded transition-colors" title="Close"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"></path></svg></button></div><!-- Search --><div class="px-3 py-2 border-b border-border"><div class="relative"><svg class="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"></circle><path stroke-linecap="round" d="m21 21-4.35-4.35"></path></svg><input id="chat-sidebar-search" type="text" placeholder="Search attachments..." class="w-full pl-8 pr-3 py-1.5 text-xs bg-surface-elevated border border-border rounded-lg text-text placeholder:text-text-muted focus:outline-none focus:ring-1 focus:ring-primary/50 focus:border-primary transition-all"></div></div><!-- Attachment List (independently scrollable) --><div id="chat-sidebar-list" class="flex-1 overflow-y-auto px-3 py-2 space-y-2"><p class="text-xs text-text-muted text-center py-4">Loading attachments...</p></div></aside></div></div><script src="/js/project-chat.js"><\/script><script src="/js/milestone-readiness-ui.js"><\/script><script src="/js/timeplan-import-ui.js"><\/script><script>(function(){${defineScriptVars({
		projectId,
		canEdit,
		canDelete,
		canImportTimeplan,
		isPlanning,
		canReassignDriver,
		progressTrend,
		velocity,
		schedule_variance,
		evidenceStatus,
		approvalStatus,
		userId: user.id,
		projectPlannedStartDate: project.planned_start_date || "",
		readinessMilestones: milestones.milestones.map((m) => ({
			id: m.task_id,
			task_name: m.milestone_name,
			status: m.status
		})),
		readinessActivities: activities.map((a) => ({
			id: a.id,
			task_name: a.task_name,
			status: a.status,
			is_milestone: a.is_milestone === 1
		})),
		isAdmin: isOwnerOrAdmin(user.access_type || user.role),
		configActivities: activities.map((a) => ({
			id: a.id,
			task_name: a.task_name,
			task_code: a.task_code,
			source_milestone_id: a.source_milestone_id || null,
			activity_source: a.activity_source || null
		}))
	})}
    // ─── Inject drag-and-drop styles ─────────────────────────────────────────
    (function injectDragStyles() {
      const style = document.createElement('style');
      style.textContent = \`
        .drop-invalid { opacity: 0.3; cursor: not-allowed !important; }
        .drag-subtree-indicator { background: rgba(99, 102, 241, 0.05) !important; }

        /* Activities table responsive layout */
        .activities-table-wrapper {
          overflow-x: auto;
        }
        .activities-table {
          table-layout: auto;
          width: 100%;
        }
        .activities-table .activity-name {
          max-width: 100%;
        }

        /* Tablet: hide Department and Assigned columns */
        @media (max-width: 1100px) {
          .activities-table .col-department,
          .activities-table .col-assigned {
            display: none;
          }
        }

        /* Small tablet / large phone: also hide date and evidence/approval columns */
        @media (max-width: 900px) {
          .activities-table .col-date,
          .activities-table .col-evidence,
          .activities-table .col-approval {
            display: none;
          }
        }

        /* Mobile: switch to card-like compact rows */
        @media (max-width: 640px) {
          .activities-table-wrapper {
            overflow-x: auto;
            -webkit-overflow-scrolling: touch;
          }
          .activities-table {
            table-layout: auto;
            min-width: 480px;
          }
        }
      \`;
      document.head.appendChild(style);
    })();

    // ═══════════════════════════════════════════════════════════════════════════
    // UTILITY: Date normalization
    // ═══════════════════════════════════════════════════════════════════════════
    function normalizeDate(val) {
      if (!val) return null;
      if (/^\\d{4}-\\d{2}-\\d{2}$/.test(val)) return val;
      // DD-MM-YYYY or DD/MM/YYYY → YYYY-MM-DD
      const parts = val.match(/^(\\d{2})[-\\/](\\d{2})[-\\/](\\d{4})$/);
      if (parts) return \`\${parts[3]}-\${parts[2]}-\${parts[1]}\`;
      // Try Date parse as last resort
      const d = new Date(val);
      if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
      return val;
    }

    function getDateFromInput(input) {
      if (!input) return null;
      if (input.valueAsDate) {
        const d = input.valueAsDate;
        return d.toISOString().slice(0, 10);
      }
      if (input.value) return normalizeDate(input.value);
      return null;
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // TAB NAVIGATION
    // ═══════════════════════════════════════════════════════════════════════════
    (function initTabs() {
      const tabs = document.querySelectorAll('.project-tab');
      const panels = document.querySelectorAll('[data-tab-panel]');
      const validTabs = ['overview', 'rfqs', 'activities', 'timeline', 'documents', 'team', 'readiness', 'chat'];
      let teamLoaded = false;
      let readinessLoaded = false;
      let chatLoaded = false;

      function activateTab(tabName, pushHistory = true) {
        // Redirect old #dashboard URLs to #overview
        if (tabName === 'dashboard') tabName = 'overview';
        if (!validTabs.includes(tabName)) tabName = 'overview';

        // Update tab buttons
        tabs.forEach(tab => {
          const isActive = tab.dataset.tab === tabName;
          tab.setAttribute('aria-selected', isActive ? 'true' : 'false');
          if (isActive) {
            tab.classList.add('border-primary', 'text-primary');
            tab.classList.remove('border-transparent', 'text-text-muted');
          } else {
            tab.classList.remove('border-primary', 'text-primary');
            tab.classList.add('border-transparent', 'text-text-muted');
          }
        });

        // Show/hide panels
        panels.forEach(panel => {
          if (panel.dataset.tabPanel === tabName) {
            panel.classList.remove('hidden');
          } else {
            panel.classList.add('hidden');
          }
        });

        // Push history
        if (pushHistory) {
          history.pushState({ tab: tabName }, '', \`#\${tabName}\`);
        }

        // Lazy load team data
        if (tabName === 'team' && !teamLoaded) {
          teamLoaded = true;
          loadTeamMembers();
        }

        // Lazy load readiness data
        if (tabName === 'readiness' && !readinessLoaded) {
          readinessLoaded = true;
          if (window.__readinessUI) {
            window.__readinessUI.init({
              projectId: projectId,
              milestones: readinessMilestones,
              activities: readinessActivities,
              isAdmin: isAdmin,
            });
          }
        }

        // Lazy load chat
        if (tabName === 'chat' && !chatLoaded) {
          chatLoaded = true;
          window._chatCurrentUserId = userId;
          if (window._chatInit) {
            window._chatInit(projectId);
          }
          // Load task options for task reference selector
          loadChatTaskOptions();
          // Setup attachments sidebar
          setupChatSidebar();
        }
        // Mark chat as read when switching to chat tab
        if (tabName === 'chat' && chatLoaded && window._chatSend) {
          // Re-mark as read on re-visit
          fetch('/workspace/api/project-chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'mark_read', project_id: projectId }),
          });
        }
      }

      // Tab click handlers
      tabs.forEach(tab => {
        tab.addEventListener('click', () => activateTab(tab.dataset.tab));
      });

      // Keyboard navigation (arrow keys)
      tabs.forEach((tab, index) => {
        tab.addEventListener('keydown', (e) => {
          let newIndex = index;
          if (e.key === 'ArrowRight') { newIndex = (index + 1) % tabs.length; e.preventDefault(); }
          else if (e.key === 'ArrowLeft') { newIndex = (index - 1 + tabs.length) % tabs.length; e.preventDefault(); }
          else if (e.key === 'Home') { newIndex = 0; e.preventDefault(); }
          else if (e.key === 'End') { newIndex = tabs.length - 1; e.preventDefault(); }
          else return;

          tabs[newIndex].focus();
          activateTab(tabs[newIndex].dataset.tab);
        });
      });

      // Hash change listener
      window.addEventListener('hashchange', () => {
        const hash = window.location.hash.slice(1);
        if (hash) activateTab(hash, false);
      });

      // Popstate (back/forward)
      window.addEventListener('popstate', (e) => {
        const tab = e.state?.tab || window.location.hash.slice(1) || 'overview';
        activateTab(tab, false);
      });

      // Initialize from hash on page load
      const initialHash = window.location.hash.slice(1);
      activateTab(initialHash || 'overview', false);

      // Also handle ?tab=chat URL parameter (from notification links)
      const urlParams = new URLSearchParams(window.location.search);
      const tabParam = urlParams.get('tab');
      if (tabParam && validTabs.includes(tabParam)) {
        activateTab(tabParam, false);
      }
    })();

    // ═══════════════════════════════════════════════════════════════════════════
    // CHAT: Helper functions for task selector and attachments panel
    // ═══════════════════════════════════════════════════════════════════════════
    function loadChatTaskOptions() {
      const select = document.getElementById('chat-task-select');
      if (!select) return;
      // Use the already-loaded activities data
      const tasks = configActivities || [];
      tasks.forEach(function(t) {
        const opt = document.createElement('option');
        opt.value = t.id;
        opt.textContent = (t.task_code ? t.task_code + ' — ' : '') + t.task_name;
        select.appendChild(opt);
      });
    }

    // ─── Chat Sidebar (Attachments) ─────────────────────────────────────────
    var _chatSidebarAttachments = [];

    function setupChatSidebar() {
      const btn = document.getElementById('chat-attachments-btn');
      const sidebar = document.getElementById('chat-sidebar');
      const overlay = document.getElementById('chat-sidebar-overlay');
      const closeBtn = document.getElementById('chat-sidebar-close');
      const searchInput = document.getElementById('chat-sidebar-search');

      // Mobile toggle: open sidebar as drawer
      if (btn && sidebar && overlay) {
        btn.addEventListener('click', function() {
          sidebar.classList.remove('hidden');
          sidebar.classList.add('flex');
          overlay.classList.remove('hidden');
          document.body.style.overflow = 'hidden';
        });
      }

      // Close sidebar on mobile
      function closeMobileSidebar() {
        if (sidebar && overlay) {
          sidebar.classList.add('hidden');
          sidebar.classList.remove('flex');
          overlay.classList.add('hidden');
          document.body.style.overflow = '';
        }
      }

      if (closeBtn) closeBtn.addEventListener('click', closeMobileSidebar);
      if (overlay) overlay.addEventListener('click', closeMobileSidebar);

      // Search filter
      if (searchInput) {
        searchInput.addEventListener('input', function() {
          filterChatAttachments(searchInput.value.trim().toLowerCase());
        });
      }

      // Load attachments into sidebar on init
      loadChatSidebarAttachments();
      // Expose refresh for after upload
      window._refreshChatSidebarAttachments = loadChatSidebarAttachments;
    }

    async function loadChatSidebarAttachments() {
      const list = document.getElementById('chat-sidebar-list');
      const countBadge = document.getElementById('chat-sidebar-count');
      if (!list) return;
      list.innerHTML = '<p class="text-xs text-text-muted text-center py-4">Loading attachments...</p>';

      try {
        const res = await fetch('/workspace/api/project-chat?project_id=' + encodeURIComponent(projectId) + '&attachments=true');
        const data = await res.json();
        if (data.success && data.data.attachments && data.data.attachments.length > 0) {
          _chatSidebarAttachments = data.data.attachments;
          // Update count badge
          if (countBadge) {
            countBadge.textContent = _chatSidebarAttachments.length;
            countBadge.classList.remove('hidden');
          }
          renderChatSidebarCards(_chatSidebarAttachments);
        } else {
          _chatSidebarAttachments = [];
          if (countBadge) countBadge.classList.add('hidden');
          list.innerHTML = '<p class="text-xs text-text-muted text-center py-4">No chat attachments yet.</p>';
        }
      } catch (e) {
        list.innerHTML = '<p class="text-xs text-danger text-center py-4">Failed to load attachments.</p>';
      }
    }

    function renderChatSidebarCards(attachments) {
      const list = document.getElementById('chat-sidebar-list');
      if (!list) return;

      if (attachments.length === 0) {
        list.innerHTML = '<p class="text-xs text-text-muted text-center py-4">No matching attachments.</p>';
        return;
      }

      list.innerHTML = attachments.map(function(att) {
        const downloadUrl = '/workspace/api/project-documents?action=download&document_id=' + att.id;
        const sizeKb = att.file_size < 1048576
          ? (att.file_size / 1024).toFixed(1) + ' KB'
          : (att.file_size / 1048576).toFixed(1) + ' MB';
        const date = new Date(att.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
        const fileName = escapeHtmlChat(att.original_name || att.file_name);
        const mime = (att.mime_type || '').toLowerCase();
        const isImage = mime.startsWith('image/');

        var iconHtml = '';
        if (isImage) {
          iconHtml = '<img src="' + downloadUrl + '" alt="" class="w-10 h-10 rounded object-cover border border-border shrink-0" loading="lazy" />';
        } else {
          var iconColor = 'text-text-muted';
          var iconPath = 'M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z';
          if (mime.includes('pdf')) {
            iconColor = 'text-red-400';
          } else if (mime.includes('sheet') || mime.includes('excel') || mime.includes('csv')) {
            iconColor = 'text-green-400';
          } else if (mime.includes('word') || mime.includes('document')) {
            iconColor = 'text-blue-400';
          } else if (mime.includes('zip') || mime.includes('archive') || mime.includes('compressed')) {
            iconColor = 'text-yellow-400';
          } else if (mime.includes('text')) {
            iconColor = 'text-gray-400';
          }
          iconHtml = '<div class="w-10 h-10 rounded bg-surface-elevated border border-border flex items-center justify-center shrink-0">' +
            '<svg class="w-5 h-5 ' + iconColor + '" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="' + iconPath + '"/></svg>' +
          '</div>';
        }

        return '<a href="' + downloadUrl + '" download class="block p-2.5 border border-border rounded-lg hover:bg-surface-alt/50 hover:border-primary/30 transition-all group">' +
          '<div class="flex items-start gap-2.5">' +
            iconHtml +
            '<div class="flex-1 min-w-0">' +
              '<p class="text-xs font-medium text-text truncate group-hover:text-primary transition-colors">' + fileName + '</p>' +
              '<p class="text-[10px] text-text-muted mt-0.5">' + sizeKb + '</p>' +
              '<div class="flex items-center gap-2 mt-1">' +
                (att.uploaded_by_name ? '<span class="text-[10px] text-text-muted truncate">' + escapeHtmlChat(att.uploaded_by_name) + '</span>' : '') +
                '<span class="text-[10px] text-text-muted">' + date + '</span>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</a>';
      }).join('');
    }

    function filterChatAttachments(query) {
      if (!query) {
        renderChatSidebarCards(_chatSidebarAttachments);
        return;
      }
      var filtered = _chatSidebarAttachments.filter(function(att) {
        var name = (att.original_name || att.file_name || '').toLowerCase();
        var uploader = (att.uploaded_by_name || '').toLowerCase();
        return name.indexOf(query) !== -1 || uploader.indexOf(query) !== -1;
      });
      renderChatSidebarCards(filtered);
    }

    function escapeHtmlChat(str) {
      if (!str) return '';
      return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    // Load unread count on page load for the chat badge
    (async function loadChatUnread() {
      try {
        const res = await fetch('/workspace/api/project-chat?project_id=' + encodeURIComponent(projectId) + '&unread=true');
        const data = await res.json();
        if (data.success && data.data.unread_count > 0) {
          const badge = document.getElementById('chat-unread-badge');
          if (badge) {
            badge.textContent = data.data.unread_count > 99 ? '99+' : data.data.unread_count;
            badge.classList.remove('hidden');
          }
        }
      } catch (e) { /* silent */ }
    })();

    // ═══════════════════════════════════════════════════════════════════════════
    // OVERVIEW: Progress Trend + Schedule Variance Charts (server-rendered data)
    // ═══════════════════════════════════════════════════════════════════════════
    (function initOverviewCharts() {
      if (isPlanning) return;

      // ─── Progress Trend Chart ────────────────────────────────────────────────
      function renderOverviewProgressChart() {
        const canvas = document.getElementById('overview-progress-chart');
        if (!canvas || !canvas.getContext) return;

        const ctx = canvas.getContext('2d');
        const rect = canvas.parentElement.getBoundingClientRect();
        canvas.width = rect.width * (window.devicePixelRatio || 1);
        canvas.height = rect.height * (window.devicePixelRatio || 1);
        canvas.style.width = rect.width + 'px';
        canvas.style.height = rect.height + 'px';
        ctx.scale(window.devicePixelRatio || 1, window.devicePixelRatio || 1);

        const w = rect.width;
        const h = rect.height;
        const pad = { top: 10, right: 10, bottom: 25, left: 35 };
        const chartW = w - pad.left - pad.right;
        const chartH = h - pad.top - pad.bottom;

        ctx.clearRect(0, 0, w, h);

        const trend = progressTrend;
        if (!trend || trend.length === 0) return;

        const totalTasks = trend[0]?.total_tasks || 1;
        const maxY = Math.max(totalTasks, Math.max(...trend.map(p => p.completed_count)));
        const textMuted = getComputedStyle(document.body).getPropertyValue('--text-muted') || '#888';
        const primaryColor = getComputedStyle(document.body).getPropertyValue('--primary') || '#3b82f6';

        // Y-axis labels
        ctx.fillStyle = textMuted;
        ctx.font = '10px system-ui';
        ctx.textAlign = 'right';
        for (let i = 0; i <= 4; i++) {
          const y = pad.top + chartH - (i / 4) * chartH;
          const val = Math.round((i / 4) * maxY);
          ctx.fillText(val.toString(), pad.left - 5, y + 3);
          ctx.strokeStyle = textMuted + '20';
          ctx.lineWidth = 0.5;
          ctx.beginPath();
          ctx.moveTo(pad.left, y);
          ctx.lineTo(pad.left + chartW, y);
          ctx.stroke();
        }

        // Total tasks line (dashed)
        const totalY = pad.top + chartH - (totalTasks / maxY) * chartH;
        ctx.strokeStyle = textMuted + '40';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(pad.left, totalY);
        ctx.lineTo(pad.left + chartW, totalY);
        ctx.stroke();
        ctx.setLineDash([]);

        // Progress line
        ctx.strokeStyle = primaryColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        trend.forEach((point, i) => {
          const x = pad.left + (i / Math.max(trend.length - 1, 1)) * chartW;
          const y = pad.top + chartH - (point.completed_count / maxY) * chartH;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();

        // Fill area under line
        ctx.globalAlpha = 0.1;
        ctx.fillStyle = primaryColor;
        ctx.lineTo(pad.left + chartW, pad.top + chartH);
        ctx.lineTo(pad.left, pad.top + chartH);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 1;

        // X-axis labels (first, middle, last)
        ctx.fillStyle = textMuted;
        ctx.font = '9px system-ui';
        ctx.textAlign = 'center';
        if (trend.length > 0) {
          ctx.fillText(trend[0].date.slice(5), pad.left, h - 5);
          if (trend.length > 2) {
            const mid = Math.floor(trend.length / 2);
            ctx.fillText(trend[mid].date.slice(5), pad.left + chartW / 2, h - 5);
          }
          ctx.fillText(trend[trend.length - 1].date.slice(5), pad.left + chartW, h - 5);
        }
      }

      // ─── Schedule Variance Chart ─────────────────────────────────────────────
      function renderOverviewVarianceChart() {
        const canvas = document.getElementById('overview-variance-chart');
        if (!canvas || !canvas.getContext) return;

        const ctx = canvas.getContext('2d');
        const rect = canvas.parentElement.getBoundingClientRect();
        canvas.width = rect.width * (window.devicePixelRatio || 1);
        canvas.height = rect.height * (window.devicePixelRatio || 1);
        canvas.style.width = rect.width + 'px';
        canvas.style.height = rect.height + 'px';
        ctx.scale(window.devicePixelRatio || 1, window.devicePixelRatio || 1);

        const w = rect.width;
        const h = rect.height;
        const pad = { top: 20, right: 20, bottom: 30, left: 20 };
        const chartW = w - pad.left - pad.right;
        const chartH = h - pad.top - pad.bottom;

        ctx.clearRect(0, 0, w, h);

        const { tasks_early, tasks_on_time, tasks_late } = schedule_variance;
        const total = tasks_early + tasks_on_time + tasks_late;
        if (total === 0) return;

        // Horizontal stacked bar chart
        const barH = 40;
        const barY = pad.top + (chartH - barH) / 2;
        const segments = [
          { value: tasks_early, color: '#22c55e', label: \`Early (\${tasks_early})\` },
          { value: tasks_on_time, color: '#3b82f6', label: \`On Time (\${tasks_on_time})\` },
          { value: tasks_late, color: '#ef4444', label: \`Late (\${tasks_late})\` },
        ];

        let x = pad.left;
        segments.forEach(seg => {
          const segW = (seg.value / total) * chartW;
          if (segW > 0) {
            ctx.fillStyle = seg.color;
            ctx.beginPath();
            ctx.roundRect(x, barY, Math.max(segW - 1, 2), barH, 4);
            ctx.fill();

            if (segW > 50) {
              ctx.fillStyle = '#fff';
              ctx.font = 'bold 11px system-ui';
              ctx.textAlign = 'center';
              ctx.fillText(seg.value.toString(), x + segW / 2, barY + barH / 2 + 4);
            }
            x += segW;
          }
        });

        // Legend below
        ctx.font = '10px system-ui';
        ctx.textAlign = 'center';
        const legendY = barY + barH + 20;
        const legendSpacing = chartW / 3;
        segments.forEach((seg, i) => {
          const lx = pad.left + legendSpacing * i + legendSpacing / 2;
          ctx.fillStyle = seg.color;
          ctx.fillRect(lx - 30, legendY - 4, 8, 8);
          ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--text-muted') || '#888';
          ctx.textAlign = 'left';
          ctx.fillText(seg.label, lx - 18, legendY + 3);
        });
      }

      // Render charts after DOM is ready
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
          renderOverviewProgressChart();
          renderOverviewVarianceChart();
        });
      } else {
        // Use requestAnimationFrame to ensure canvas dimensions are settled
        requestAnimationFrame(() => {
          renderOverviewProgressChart();
          renderOverviewVarianceChart();
        });
      }

      // Re-render on resize for responsiveness
      let resizeTimer;
      window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
          renderOverviewProgressChart();
          renderOverviewVarianceChart();
        }, 200);
      });
    })();

    // ═══════════════════════════════════════════════════════════════════════════
    // START PROJECT EXECUTION HANDLER
    // ═══════════════════════════════════════════════════════════════════════════
    const startExecBtn = document.getElementById('start-execution-btn');
    const execModal = document.getElementById('start-execution-modal');
    const execBackdrop = document.getElementById('exec-modal-backdrop');
    const execStartDate = document.getElementById('exec-start-date');
    const execDeadline = document.getElementById('exec-deadline');
    const execTemplate = document.getElementById('exec-template');
    const execConfirmBtn = document.getElementById('exec-modal-confirm');
    const execCancelBtn = document.getElementById('exec-modal-cancel');
    const execModalError = document.getElementById('exec-modal-error');
    // Phase 2: Project Driver confirmation elements
    const execDriverRole = document.getElementById('exec-driver-role');
    const execDriverUser = document.getElementById('exec-driver-user');
    const execDriverConfirm = document.getElementById('exec-driver-confirm');
    const execDriverSource = document.getElementById('exec-driver-source');
    const execDriverHint = document.getElementById('exec-driver-hint');
    const confirmBtnHtml = '<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M5 3l14 9-14 9V3z"/></svg> Confirm Lead & Start Execution';

    // People list (role_id → user) for filtering the Person dropdown by Role.
    let execDriverPeople = [];
    try {
      const peopleEl = document.getElementById('exec-driver-people');
      if (peopleEl) execDriverPeople = JSON.parse(peopleEl.textContent || '[]');
    } catch { execDriverPeople = []; }

    // The RFQ suggestion + any pre-existing authoritative driver (from the API).
    let execDriverSuggestion = null; // { role_id, user_id, ... , rfq_number }
    let execDriverLocked = false;    // true when the project already has a driver

    // Rebuild the Person dropdown to only people who actually hold the chosen
    // role (never a hardcoded fallback). Preserves selection when still valid.
    function populateDriverPeople(preferUserId) {
      if (!execDriverUser) return;
      const roleId = execDriverRole ? execDriverRole.value : '';
      const prev = preferUserId || execDriverUser.value;
      execDriverUser.innerHTML = '<option value="">Not Assigned</option>';
      if (!roleId) {
        if (execDriverHint) execDriverHint.textContent = 'Select a role first, then the accountable person.';
        return;
      }
      const matches = execDriverPeople.filter((p) => p.role_id === roleId);
      for (const p of matches) {
        const opt = document.createElement('option');
        opt.value = p.user_id;
        opt.textContent = p.user_name;
        if (p.user_id === prev) opt.selected = true;
        execDriverUser.appendChild(opt);
      }
      if (execDriverHint) {
        execDriverHint.textContent = matches.length
          ? 'Only people who hold the selected role are shown.'
          : 'No active people hold this role. Assign the role first, or pick another role.';
      }
    }

    // Reflect whether the current selection matches the RFQ suggestion.
    function updateDriverSourceLabel() {
      if (!execDriverSource) return;
      if (execDriverLocked) {
        execDriverSource.textContent = 'Already assigned';
        execDriverSource.classList.remove('hidden');
        return;
      }
      if (!execDriverSuggestion) { execDriverSource.classList.add('hidden'); return; }
      const roleId = execDriverRole ? execDriverRole.value : '';
      const userId = execDriverUser ? execDriverUser.value : '';
      const matches = roleId === execDriverSuggestion.role_id && userId === execDriverSuggestion.user_id;
      execDriverSource.textContent = matches
        ? ('Suggested from RFQ ' + (execDriverSuggestion.rfq_number || ''))
        : 'Changed from RFQ suggestion';
      execDriverSource.classList.remove('hidden');
    }

    function setDriverControlsDisabled(disabled) {
      if (execDriverRole) execDriverRole.disabled = disabled;
      if (execDriverUser) execDriverUser.disabled = disabled;
      if (execDriverConfirm) execDriverConfirm.disabled = disabled;
    }

    if (execDriverRole) execDriverRole.addEventListener('change', () => { populateDriverPeople(); updateDriverSourceLabel(); });
    if (execDriverUser) execDriverUser.addEventListener('change', updateDriverSourceLabel);

    // Fetch the activation context (current driver + RFQ suggestion) for prefill.
    async function loadDriverContext() {
      try {
        const res = await fetch('/workspace/api/project-instances', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'get_activation_context', project_id: projectId }),
        });
        const data = await res.json();
        if (!data.success || !data.data) return;
        const current = data.data.current_driver;
        execDriverSuggestion = data.data.suggestion || null;

        if (current && current.is_assigned) {
          // Re-activation: preserve the existing authoritative driver, lock it.
          execDriverLocked = true;
          if (execDriverRole) { execDriverRole.value = current.role_id || ''; }
          populateDriverPeople(current.user_id);
          if (execDriverUser) execDriverUser.value = current.user_id || '';
          if (execDriverConfirm) execDriverConfirm.checked = true;
          setDriverControlsDisabled(true);
        } else if (execDriverSuggestion) {
          // Prefill from the RFQ intended driver — a SUGGESTION the user confirms.
          execDriverLocked = false;
          setDriverControlsDisabled(false);
          if (execDriverRole) execDriverRole.value = execDriverSuggestion.role_id || '';
          populateDriverPeople(execDriverSuggestion.user_id);
          if (execDriverUser) execDriverUser.value = execDriverSuggestion.user_id || '';
        } else {
          // No suggestion — user must select the driver. No silent fallback.
          execDriverLocked = false;
          setDriverControlsDisabled(false);
          if (execDriverRole) execDriverRole.value = '';
          populateDriverPeople();
        }
        updateDriverSourceLabel();
      } catch { /* non-fatal: dropdowns remain empty for manual selection */ }
    }

    function openExecModal() {
      if (!execModal) return;
      if (execStartDate) execStartDate.value = new Date().toISOString().slice(0, 10);
      if (execDeadline) execDeadline.value = '';
      if (execModalError) { execModalError.classList.add('hidden'); execModalError.textContent = ''; }
      // Reset driver controls, then prefill from server.
      if (execDriverRole) execDriverRole.value = '';
      if (execDriverConfirm) execDriverConfirm.checked = false;
      if (execDriverSource) execDriverSource.classList.add('hidden');
      execDriverLocked = false;
      setDriverControlsDisabled(false);
      populateDriverPeople();
      execModal.classList.remove('hidden');
      loadDriverContext();
    }

    function closeExecModal() {
      if (!execModal) return;
      execModal.classList.add('hidden');
    }

    if (startExecBtn) startExecBtn.addEventListener('click', openExecModal);
    if (execCancelBtn) execCancelBtn.addEventListener('click', closeExecModal);
    if (execBackdrop) execBackdrop.addEventListener('click', closeExecModal);

    if (execConfirmBtn) {
      execConfirmBtn.addEventListener('click', async () => {
        const startDate = execStartDate?.value;
        const deadline = execDeadline?.value || null;
        const templateId = execTemplate?.value || '';
        const driverRoleId = execDriverRole?.value || '';
        const driverUserId = execDriverUser?.value || '';
        const driverConfirmed = !!(execDriverConfirm && execDriverConfirm.checked);

        if (!startDate) {
          if (execModalError) { execModalError.textContent = 'Planned Start Date is required.'; execModalError.classList.remove('hidden'); }
          execStartDate?.focus();
          return;
        }

        if (deadline && deadline < startDate) {
          if (execModalError) { execModalError.textContent = 'Customer Deadline cannot be before the Planned Start Date.'; execModalError.classList.remove('hidden'); }
          execDeadline?.focus();
          return;
        }

        // Template is selected AT activation and is mandatory (no template → no
        // activities can be generated). Enforced here and again server-side.
        if (!templateId) {
          if (execModalError) { execModalError.textContent = 'Select a Project Template before starting execution.'; execModalError.classList.remove('hidden'); }
          execTemplate?.focus();
          return;
        }

        // Phase 2: Project Driver must be selected + confirmed (unless the project
        // already has an authoritative driver, in which case it is preserved).
        if (!execDriverLocked) {
          if (!driverRoleId || !driverUserId) {
            if (execModalError) { execModalError.textContent = 'Select a Project Lead role and person before starting execution.'; execModalError.classList.remove('hidden'); }
            return;
          }
          if (!driverConfirmed) {
            if (execModalError) { execModalError.textContent = 'Please tick "Confirm Project Lead" before starting execution.'; execModalError.classList.remove('hidden'); }
            return;
          }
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
              template_id: templateId,
              start_date: startDate,
              deadline: deadline,
              driver_role_id: driverRoleId || null,
              driver_user_id: driverUserId || null,
              confirm_driver: execDriverLocked ? true : driverConfirmed,
            }),
          });

          let data;
          try {
            data = await res.json();
          } catch {
            // Non-JSON response (e.g. HTML error page from server crash)
            const errorMsg = res.status >= 500
              ? 'Server error. Please try again or contact support.'
              : res.status >= 400
              ? \`Request failed (\${res.status}). Please check your inputs.\`
              : 'Unexpected response from server. Please try again.';
            if (execModalError) { execModalError.textContent = errorMsg; execModalError.classList.remove('hidden'); }
            execConfirmBtn.disabled = false;
            execConfirmBtn.innerHTML = confirmBtnHtml;
            return;
          }

          if (data.success) {
            // Immediately hide modal and show success state before page reload
            if (execModalError) execModalError.classList.add('hidden');
            execConfirmBtn.textContent = '✓ Execution Started';
            execConfirmBtn.classList.remove('bg-primary', 'hover:bg-primary-hover');
            execConfirmBtn.classList.add('bg-success');
            closeExecModal();
            window.location.reload();
          } else {
            if (execModalError) { execModalError.textContent = data.error || 'Failed to start execution.'; execModalError.classList.remove('hidden'); }
            execConfirmBtn.disabled = false;
            execConfirmBtn.innerHTML = confirmBtnHtml;
          }
        } catch (err) {
          if (execModalError) { execModalError.textContent = 'Network error. Please check your connection and try again.'; execModalError.classList.remove('hidden'); }
          execConfirmBtn.disabled = false;
          execConfirmBtn.innerHTML = confirmBtnHtml;
        }
      });
    }


    // ═══════════════════════════════════════════════════════════════════════════
    // PHASE 3: CHANGE PROJECT DRIVER + DRIVER HISTORY
    // ═══════════════════════════════════════════════════════════════════════════
    (function initProjectDriverReassignment() {
      const historyBtn = document.getElementById('driver-history-btn');
      const historyPanel = document.getElementById('driver-history-panel');
      const historyList = document.getElementById('driver-history-list');
      let historyLoaded = false;

      function fmtDriverDate(ts) {
        if (!ts) return '—';
        try {
          const d = new Date(String(ts).replace(' ', 'T') + 'Z');
          if (isNaN(d.getTime())) return String(ts).slice(0, 10);
          return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
        } catch { return String(ts).slice(0, 10); }
      }
      function escDrv(s) {
        return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      }

      async function loadDriverHistory() {
        if (!historyList) return;
        historyList.innerHTML = '<p class="text-xs text-text-muted text-center py-2">Loading history…</p>';
        try {
          const res = await fetch('/workspace/api/project-instances', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'driver_history', project_id: projectId }),
          });
          const data = await res.json();
          if (!data.success || !data.data || !data.data.history || data.data.history.length === 0) {
            historyList.innerHTML = '<p class="text-xs text-text-muted text-center py-2">No Project Lead history.</p>';
            return;
          }
          historyList.innerHTML = data.data.history.map(function (h) {
            const actionLabel = h.action === 'assigned' ? 'Assigned' : h.action === 'reassigned' ? 'Reassigned' : 'Unassigned';
            const toLine = h.to_user_name ? (escDrv(h.to_user_name) + ' — ' + escDrv(h.to_role_name || '')) : 'Unassigned';
            const fromLine = h.from_user_name ? (escDrv(h.from_user_name) + ' — ' + escDrv(h.from_role_name || '')) : null;
            return '<div class="p-2.5 rounded-lg bg-surface-elevated/40 border border-border/40">' +
              '<div class="flex items-center justify-between mb-1">' +
                '<span class="text-[11px] font-medium text-primary">' + actionLabel + '</span>' +
                '<span class="text-[11px] text-text-muted">' + fmtDriverDate(h.performed_at) + '</span>' +
              '</div>' +
              (fromLine ? '<p class="text-xs text-text-muted line-through">' + fromLine + '</p>' : '') +
              '<p class="text-sm text-text font-medium">' + toLine + '</p>' +
              (h.reason ? '<p class="text-xs text-text-muted mt-1">Reason: ' + escDrv(h.reason) + '</p>' : '') +
            '</div>';
          }).join('');
        } catch {
          historyList.innerHTML = '<p class="text-xs text-danger text-center py-2">Failed to load history.</p>';
        }
      }

      if (historyBtn && historyPanel) {
        historyBtn.addEventListener('click', function () {
          historyPanel.classList.toggle('hidden');
          if (!historyPanel.classList.contains('hidden') && !historyLoaded) {
            historyLoaded = true;
            loadDriverHistory();
          }
        });
      }

      // Change Project Driver modal (only present when canReassignDriver).
      if (!canReassignDriver) return;
      const changeBtn = document.getElementById('change-driver-btn');
      const modal = document.getElementById('change-driver-modal');
      const backdrop = document.getElementById('cd-modal-backdrop');
      const roleSel = document.getElementById('cd-role');
      const userSel = document.getElementById('cd-user');
      const userHint = document.getElementById('cd-user-hint');
      const reasonInput = document.getElementById('cd-reason');
      const confirmBtn = document.getElementById('cd-modal-confirm');
      const cancelBtn = document.getElementById('cd-modal-cancel');
      const errBox = document.getElementById('cd-modal-error');

      let cdPeople = [];
      try {
        const el = document.getElementById('cd-driver-people');
        if (el) cdPeople = JSON.parse(el.textContent || '[]');
      } catch { cdPeople = []; }

      function populateUsers() {
        if (!userSel) return;
        const roleId = roleSel ? roleSel.value : '';
        userSel.innerHTML = '<option value="">Select person…</option>';
        if (!roleId) {
          if (userHint) userHint.textContent = 'Select a role first, then the accountable person.';
          return;
        }
        const matches = cdPeople.filter(function (p) { return p.role_id === roleId; });
        matches.forEach(function (p) {
          const opt = document.createElement('option');
          opt.value = p.user_id;
          opt.textContent = p.user_name;
          userSel.appendChild(opt);
        });
        if (userHint) userHint.textContent = matches.length
          ? 'Only people who hold the selected role are shown.'
          : 'No active people hold this role. Pick another role.';
      }

      if (roleSel) roleSel.addEventListener('change', populateUsers);

      function openModal() {
        if (!modal) return;
        if (roleSel) roleSel.value = '';
        populateUsers();
        if (reasonInput) reasonInput.value = '';
        if (errBox) { errBox.classList.add('hidden'); errBox.textContent = ''; }
        modal.classList.remove('hidden');
      }
      function closeModal() { if (modal) modal.classList.add('hidden'); }

      if (changeBtn) changeBtn.addEventListener('click', openModal);
      if (cancelBtn) cancelBtn.addEventListener('click', closeModal);
      if (backdrop) backdrop.addEventListener('click', closeModal);

      if (confirmBtn) {
        confirmBtn.addEventListener('click', async function () {
          const roleId = roleSel ? roleSel.value : '';
          const newUserId = userSel ? userSel.value : '';
          const reason = reasonInput ? reasonInput.value.trim() : '';

          if (!roleId || !newUserId) {
            if (errBox) { errBox.textContent = 'Select a new Project Lead role and person.'; errBox.classList.remove('hidden'); }
            return;
          }
          if (!reason) {
            if (errBox) { errBox.textContent = 'A reason is required to change the Project Lead.'; errBox.classList.remove('hidden'); }
            return;
          }

          confirmBtn.disabled = true;
          const originalHtml = confirmBtn.innerHTML;
          confirmBtn.textContent = 'Changing…';
          if (errBox) errBox.classList.add('hidden');

          try {
            const res = await fetch('/workspace/api/project-instances', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                action: 'reassign_driver',
                project_id: projectId,
                driver_role_id: roleId,
                driver_user_id: newUserId,
                reason: reason,
              }),
            });
            let data;
            try { data = await res.json(); } catch { data = null; }
            if (data && data.success) {
              if (data.data && data.data.changed === false) {
                // Same-driver no-op — show the clear message, no reload.
                if (errBox) { errBox.textContent = data.data.message || 'This user is already the Project Lead.'; errBox.classList.remove('hidden'); }
                confirmBtn.disabled = false;
                confirmBtn.innerHTML = originalHtml;
                return;
              }
              closeModal();
              window.location.reload();
            } else {
              if (errBox) { errBox.textContent = (data && data.error) || 'Failed to change the Project Lead.'; errBox.classList.remove('hidden'); }
              confirmBtn.disabled = false;
              confirmBtn.innerHTML = originalHtml;
            }
          } catch {
            if (errBox) { errBox.textContent = 'Network error. Please try again.'; errBox.classList.remove('hidden'); }
            confirmBtn.disabled = false;
            confirmBtn.innerHTML = originalHtml;
          }
        });
      }
    })();


    // ═══════════════════════════════════════════════════════════════════════════
    // ACTIVITY FILTERING
    // ═══════════════════════════════════════════════════════════════════════════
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

    // ═══════════════════════════════════════════════════════════════════════════
    // ACTIVITY DETAIL DRAWER
    // ═══════════════════════════════════════════════════════════════════════════
    const drawer = document.getElementById('activity-drawer');
    const backdrop = document.getElementById('drawer-backdrop');
    const drawerBody = document.getElementById('drawer-body');
    const drawerTitle = document.getElementById('drawer-title');
    const closeBtn = document.getElementById('drawer-close-btn');
    const drawerAddSubBtn = document.getElementById('drawer-add-subactivity-btn');

    function openDrawer(taskId) {
      if (!drawer || !backdrop || !drawerBody) return;

      drawer.classList.remove('translate-x-full');
      drawer.setAttribute('aria-hidden', 'false');
      backdrop.classList.remove('hidden');
      drawerBody.innerHTML = '<div class="text-center py-8 text-text-muted text-sm">Loading...</div>';
      if (drawerAddSubBtn) drawerAddSubBtn.classList.add('hidden');

      // Fetch activity detail, evidence, and approval data in parallel
      // Phase 10.6: Merged approval history + can_approve into a single API call (was 4, now 3)
      Promise.all([
        fetch(\`/workspace/api/project-activities?task_id=\${taskId}\`).then(r => r.json()),
        fetch(\`/workspace/api/activity-evidence?task_id=\${taskId}\`).then(r => r.json()),
        fetch(\`/workspace/api/activity-approvals?task_id=\${taskId}&include_can_approve=true\`).then(r => r.json()),
      ])
        .then(([activityRes, evidenceRes, approvalRes]) => {
          if (!activityRes.success) { drawerBody.innerHTML = \`<p class="text-danger text-sm">\${activityRes.error || 'Failed to load'}</p>\`; return; }
          const detail = activityRes.data;
          // Attach evidence and approval data to detail for drawer rendering
          detail._evidenceData = evidenceRes.success ? evidenceRes.data : null;
          detail._approvalData = approvalRes.success ? approvalRes.data : null;
          detail._canApprove = approvalRes.success ? approvalRes.data.can_approve : false;
          // Also attach to task for execution controls
          detail.task._evidenceData = detail._evidenceData;
          try {
            renderDrawerContent(detail);
          } catch (renderErr) {
            drawerBody.innerHTML = \`<p class="text-danger text-sm">Render error: \${renderErr.message || renderErr}</p>\`;
            console.error('[Drawer] Render error:', renderErr);
          }
        })
        .catch((err) => { drawerBody.innerHTML = \`<p class="text-danger text-sm">Network error: \${err.message || err}</p>\`; console.error('[Drawer] Fetch error:', err); });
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

    document.querySelectorAll('.activity-detail-btn').forEach(btn => {
      btn.addEventListener('click', e => { e.stopPropagation(); openDrawer(btn.dataset.taskId); });
    });

    rows.forEach(row => {
      row.addEventListener('click', () => openDrawer(row.dataset.taskId));
    });


    // ─── Shared UI Helpers (Phase 9.5) ────────────────────────────────────────
    function getStatusLabel(status) {
      switch (status) {
        case 'not_started': return 'Not Started';
        case 'in_progress': return 'In Progress';
        case 'submitted': return 'Submitted';
        case 'completed': return 'Completed';
        case 'blocked': return 'Blocked';
        case 'skipped': return 'Skipped';
        default: return status ? status.replace(/_/g, ' ').replace(/\\b\\w/g, c => c.toUpperCase()) : '—';
      }
    }
    function getStatusColor(status) {
      switch (status) {
        case 'completed': return 'text-success';
        case 'in_progress': return 'text-blue-400';
        case 'submitted': return 'text-amber-400';
        case 'not_started': return 'text-text-muted';
        case 'blocked': return 'text-danger';
        case 'skipped': return 'text-text-muted';
        default: return 'text-text-muted';
      }
    }
    function getStatusIcon(status) {
      switch (status) {
        case 'completed': return '✓';
        case 'in_progress': return '▶';
        case 'submitted': return '⏳';
        case 'not_started': return '○';
        case 'blocked': return '✕';
        case 'skipped': return '–';
        default: return '○';
      }
    }

    // ─── Evidence Section Renderer (Phase 9.5) ────────────────────────────
    function renderEvidenceSection(task, evidenceData) {
      // evidenceData: { requirements: [], validation: { is_complete, total_required, satisfied_required, missing } }
      if (!evidenceData || !evidenceData.requirements || evidenceData.requirements.length === 0) {
        return ''; // No evidence section if no requirements
      }

      const reqs = evidenceData.requirements;
      const validation = evidenceData.validation;
      const satisfiedCount = reqs.filter(r => r.is_satisfied).length;
      const totalCount = reqs.length;
      const requiredSatisfied = validation ? validation.satisfied_required : 0;
      const totalRequired = validation ? validation.total_required : 0;
      const isComplete = validation ? validation.is_complete : true;

      let html = \`<div>
        <div class="flex items-center justify-between mb-2">
          <p class="text-xs text-text-muted font-medium uppercase tracking-wide">📋 Evidence Requirements</p>
          <span class="text-xs font-medium \${isComplete ? 'text-success' : 'text-warning'}">\${requiredSatisfied}/\${totalRequired} Required</span>
        </div>
        <div class="space-y-1.5">\`;

      for (const req of reqs) {
        const isSatisfied = req.is_satisfied;
        const isRequired = req.is_required;
        const icon = isSatisfied ? '✓' : (isRequired ? '●' : '○');
        const iconColor = isSatisfied ? 'text-success' : (isRequired ? 'text-danger' : 'text-text-muted');
        const docName = req.satisfied_document_id ? (req.satisfied_document_name || 'Linked') : '—';

        html += \`<div class="flex items-center gap-2 text-xs p-2 rounded-lg bg-surface-elevated/50 evidence-req-row" data-req-id="\${req.id}" data-satisfied="\${isSatisfied ? '1' : '0'}">
          <span class="\${iconColor} flex-shrink-0">\${icon}</span>
          <span class="flex-1 truncate \${isSatisfied ? 'text-text' : 'text-text-muted'}">\${req.requirement_label}\${!isRequired ? ' <span class="text-text-muted">(optional)</span>' : ''}</span>
          <span class="text-text-muted text-[11px] truncate max-w-[120px]">\${docName}</span>
          \${!isSatisfied && canEdit ? \`<button class="evidence-link-btn text-primary hover:text-primary-hover text-[11px] flex-shrink-0" data-req-id="\${req.id}" data-category="\${req.document_category}" title="Link document">Link</button>\` : ''}
          \${isSatisfied && canEdit ? \`<button class="evidence-unlink-btn text-danger/70 hover:text-danger text-[11px] flex-shrink-0" data-req-id="\${req.id}" title="Unlink document">Unlink</button>\` : ''}
        </div>\`;
      }

      html += \`</div>\`;

      // Upload shortcut using existing document workflow
      if (canEdit && !isComplete) {
        html += \`<div class="mt-2">
          <button id="drawer-evidence-upload-btn" class="text-xs px-3 py-1.5 bg-primary/10 text-primary rounded-lg hover:bg-primary/20 transition-colors inline-flex items-center gap-1.5" data-task-id="\${task.id}">
            <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"/></svg>
            Upload Document
          </button>
        </div>\`;
      }

      html += \`</div>\`;
      return html;
    }

    // ─── Approval Section Renderer (Phase 9.5) ────────────────────────────
    function renderApprovalSection(task, approvalData, canApprove) {
      // approvalData: { approvals: ApprovalRequest[] }
      // Only show if activity requires approval
      if (!task.requires_approval) {
        return ''; // No approval section
      }

      const approvals = approvalData ? (approvalData.approvals || []) : [];
      const latestApproval = approvals.length > 0 ? approvals[approvals.length - 1] : null;
      const fmtDate = d => d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

      let statusBadge = '';
      let statusDetail = '';

      if (task.status === 'submitted' && latestApproval && latestApproval.status === 'pending') {
        statusBadge = '<span class="text-xs px-2.5 py-1 rounded-full font-medium bg-amber-500/10 text-amber-400">⏳ Pending</span>';
        statusDetail = \`<p class="text-xs text-text-muted mt-2">Awaiting approval\${latestApproval.approver_department_id ? '' : ' from project admin'}</p>\`;
      } else if (latestApproval && latestApproval.status === 'approved') {
        statusBadge = '<span class="text-xs px-2.5 py-1 rounded-full font-medium bg-success/10 text-success">✅ Approved</span>';
        statusDetail = \`<div class="space-y-1 mt-2 text-xs text-text-muted">
          <p>Approved: \${fmtDate(latestApproval.decided_at)}</p>
          \${latestApproval.decision_remarks ? \`<p>Remarks: "\${latestApproval.decision_remarks}"</p>\` : ''}
        </div>\`;
      } else if (latestApproval && latestApproval.status === 'rejected') {
        statusBadge = '<span class="text-xs px-2.5 py-1 rounded-full font-medium bg-danger/10 text-danger">✗ Rejected</span>';
        statusDetail = \`<div class="space-y-1 mt-2 text-xs">
          <p class="text-danger">Rejected: \${fmtDate(latestApproval.decided_at)}</p>
          \${latestApproval.decision_remarks ? \`<p class="text-text-muted">Reason: "\${latestApproval.decision_remarks}"</p>\` : ''}
          <p class="text-text-muted">Activity returned to In Progress for rework.</p>
        </div>\`;
      } else if (task.status !== 'submitted' && task.status !== 'completed') {
        statusBadge = '<span class="text-xs text-text-muted">Submit activity to trigger approval</span>';
      } else {
        statusBadge = '<span class="text-xs text-text-muted">No approval required yet</span>';
      }

      let html = \`<div>
        <div class="flex items-center justify-between mb-2">
          <p class="text-xs text-text-muted font-medium uppercase tracking-wide">Approval</p>
          \${statusBadge}
        </div>
        \${statusDetail}\`;

      // Link to Approval Inbox for approvers (no approve/reject actions in execution drawer)
      if (latestApproval && latestApproval.status === 'pending') {
        html += \`<div class="mt-3">
          <a href="/workspace/approvals/" class="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-surface-elevated border border-border rounded-lg hover:bg-surface-elevated/80 hover:text-primary transition-colors">
            <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"/></svg>
            View in Approval Inbox
          </a>
        </div>\`;
      }

      // Approval history
      if (approvals.length > 1) {
        html += \`<div class="mt-3">
          <p class="text-xs text-text-muted mb-1">History</p>
          <div class="space-y-1">\`;
        for (const a of approvals) {
          const icon = a.status === 'approved' ? '✓' : a.status === 'rejected' ? '✗' : '⏳';
          const color = a.status === 'approved' ? 'text-success' : a.status === 'rejected' ? 'text-danger' : 'text-amber-400';
          html += \`<div class="flex items-center gap-2 text-[11px]">
            <span class="\${color}">\${icon}</span>
            <span class="text-text-muted">\${fmtDate(a.status === 'pending' ? a.requested_at : a.decided_at)}</span>
            <span class="text-text">\${a.status === 'pending' ? 'Submitted' : a.status.charAt(0).toUpperCase() + a.status.slice(1)}</span>
            \${a.decision_remarks ? \`<span class="text-text-muted truncate max-w-[150px]">"\${a.decision_remarks}"</span>\` : ''}
          </div>\`;
        }
        html += \`</div></div>\`;
      }

      html += \`</div>\`;
      return html;
    }

    // ─── Render Drawer Content ────────────────────────────────────────────
    // ─── Current drawer task reference for execution actions ──────────────
    let currentDrawerDetail = null;

    function renderDrawerContent(detail) {
      currentDrawerDetail = detail;
      const { task, project_name, project_number, predecessors, successors, is_overdue, delay_days, schedule_variance_days, can_start, can_complete, blocking_predecessors, blocking_for_completion, allowed_transitions } = detail;
      if (drawerTitle) drawerTitle.textContent = task.task_name;

      const statusLbl = task.status.replace(/_/g, ' ').replace(/\\b\\w/g, c => c.toUpperCase());
      const priorityLabel = task.priority.charAt(0).toUpperCase() + task.priority.slice(1);
      const dept = task.assigned_department ? task.assigned_department.replace(/_/g, ' ').replace(/\\b\\w/g, c => c.toUpperCase()) : 'Unassigned';
      const fmtDate = d => d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
      const transitions = allowed_transitions || [];

      let html = \`
        <div class="space-y-5">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="text-xs px-2.5 py-1 rounded-full font-medium \${statusColorClass(task.status)}">\${statusLbl}</span>
            <span class="text-xs px-2 py-0.5 rounded font-medium \${priorityColorClass(task.priority)}">\${priorityLabel}</span>
            \${is_overdue ? '<span class="text-xs px-2 py-0.5 rounded bg-danger/10 text-danger font-medium">⚠ Overdue</span>' : ''}
            \${task.is_critical === 1 ? '<span class="text-xs px-2 py-0.5 rounded bg-warning/10 text-warning font-medium">★ Critical Path</span>' : ''}
            \${task.is_milestone === 1 ? '<span class="text-xs px-2 py-0.5 rounded bg-primary/10 text-primary font-medium">◆ Milestone</span>' : ''}
          </div>

          \${task.description ? \`<div><p class="text-xs text-text-muted font-medium uppercase tracking-wide mb-1">Description</p><p class="text-sm text-text">\${task.description}</p></div>\` : ''}


          <div>
            <p class="text-xs text-text-muted font-medium uppercase tracking-wide mb-2">Progress</p>
            <div class="flex items-center gap-3">
              <div class="flex-1 h-2.5 bg-surface-elevated rounded-full overflow-hidden">
                <div class="h-full bg-primary rounded-full transition-all" style="width: \${task.progress_percentage}%"></div>
              </div>
              <span class="text-sm font-bold">\${task.progress_percentage}%</span>
            </div>
            \${canEdit && task.status !== 'completed' && task.status !== 'skipped' && task.status !== 'blocked' ? \`
            <div class="mt-2 flex items-center gap-2">
              <input type="range" min="0" max="100" step="5" value="\${task.progress_percentage}" id="drawer-progress-slider" class="flex-1 h-1.5 accent-primary cursor-pointer" />
              <span id="drawer-progress-val" class="text-xs text-text-muted w-8 text-right">\${task.progress_percentage}%</span>
              <button id="drawer-progress-save" class="px-2.5 py-1 text-xs bg-primary/10 text-primary rounded-lg hover:bg-primary/20 transition-colors font-medium hidden">Update</button>
            </div>\` : ''}
          </div>\`;

          html += \`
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
                <p class="text-sm font-medium mt-0.5 \${task.actual_start ? 'text-text' : 'text-text-muted'}">\${fmtDate(task.actual_start)}</p>
              </div>
              <div class="p-2.5 rounded-lg bg-surface-elevated/50">
                <p class="text-xs text-text-muted">Actual Finish</p>
                <p class="text-sm font-medium mt-0.5 \${task.actual_finish ? 'text-text' : 'text-text-muted'}">\${fmtDate(task.actual_finish)}</p>
              </div>
            </div>
            <div class="flex items-center gap-4 mt-2 text-xs">
              <span class="text-text-muted">Duration: <span class="font-medium text-text">\${task.estimated_duration_days} days</span></span>
              \${delay_days !== null ? \`<span class="\${delay_days > 0 ? 'text-danger' : 'text-success'}">Delay: \${delay_days > 0 ? '+' : ''}\${delay_days}d</span>\` : ''}
              \${schedule_variance_days !== null ? \`<span class="\${schedule_variance_days > 0 ? 'text-danger' : 'text-success'}">Start variance: \${schedule_variance_days > 0 ? '+' : ''}\${schedule_variance_days}d</span>\` : ''}
            </div>
            \${canEdit && task.status !== 'completed' && task.status !== 'skipped' ? \`
            <div class="mt-3">
              <button id="drawer-edit-schedule-toggle" class="text-xs px-3 py-1.5 border border-border rounded-lg hover:bg-surface-elevated transition-colors inline-flex items-center gap-1.5">
                <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>
                Edit Schedule
              </button>
              <div id="drawer-edit-schedule-form" class="hidden mt-3 p-3 rounded-lg border border-border bg-surface-elevated/30 space-y-3">
                <p class="text-xs text-text-muted">Change planned dates/duration. Working calendar is applied automatically.</p>
                <div class="grid grid-cols-2 gap-3">
                  <div>
                    <label class="block text-xs font-medium text-text-muted mb-1">Planned Start</label>
                    <input type="date" id="drawer-sched-start" value="\${task.planned_start || ''}" class="w-full px-2.5 py-1.5 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary" />
                  </div>
                  <div>
                    <label class="block text-xs font-medium text-text-muted mb-1">Planned Finish</label>
                    <input type="date" id="drawer-sched-finish" value="\${task.planned_finish || ''}" class="w-full px-2.5 py-1.5 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary" />
                  </div>
                </div>
                <div>
                  <label class="block text-xs font-medium text-text-muted mb-1">Duration (Working Days)</label>
                  <input type="number" id="drawer-sched-duration" min="0" value="\${task.estimated_duration_days}" class="w-full px-2.5 py-1.5 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary" />
                </div>
                <p class="text-xs text-text-muted">Provide Start+Duration, Start+Finish, Duration only, or Finish only.</p>
                <div id="drawer-sched-error" class="hidden text-xs text-danger"></div>
                <div id="drawer-sched-success" class="hidden text-xs text-success"></div>
                <div class="flex items-center gap-2">
                  <button id="drawer-sched-save" class="px-3 py-1.5 text-xs font-medium bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors">Save Schedule</button>
                  <button id="drawer-sched-cancel" class="px-3 py-1.5 text-xs font-medium border border-border rounded-lg hover:bg-surface-elevated transition-colors">Cancel</button>
                </div>
              </div>
            </div>\` : ''}
          </div>


          \${canEdit ? renderExecutionControls(task, transitions, can_start, can_complete, blocking_predecessors, blocking_for_completion) : ''}

          <div class="mb-4">
            <p class="text-xs text-text-muted font-medium uppercase tracking-wide mb-2">Format / Sample</p>
            <div id="drawer-format-section" class="p-3 rounded-lg border border-border bg-surface-elevated/20" data-task-id="\${task.id}" data-can-manage="\${canEdit ? '1' : '0'}">
              <span class="text-xs text-text-muted">Loading format…</span>
            </div>
            \${canEdit ? \`<input type="file" id="drawer-format-file-input" class="hidden" />\` : ''}
          </div>

          <div>
            <p class="text-xs text-text-muted font-medium uppercase tracking-wide mb-2">Documents</p>
            <div class="flex items-center gap-2">
              <button class="activity-drawer-docs-btn px-3 py-1.5 text-xs font-medium bg-surface-elevated border border-border rounded-lg hover:bg-surface-elevated/80 transition-colors inline-flex items-center gap-1.5" data-task-id="\${task.id}" data-task-name="\${task.task_name}">
                <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
                View Documents <span id="drawer-doc-count" class="text-text-muted">(…)</span>
              </button>
              \${canEdit ? \`<button id="drawer-upload-doc-btn" class="px-3 py-1.5 text-xs font-medium bg-primary/10 text-primary rounded-lg hover:bg-primary/20 transition-colors inline-flex items-center gap-1.5" data-task-id="\${task.id}" data-task-name="\${task.task_name}">
                <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"/></svg>
                Upload Document
              </button>
              <input type="file" id="drawer-inline-file-input" class="hidden" />\` : ''}
            </div>
            \${canEdit ? \`<div id="drawer-inline-upload-panel" class="hidden mt-3 p-3 rounded-lg border border-border bg-surface-elevated/30 space-y-2">
              <div class="flex items-center gap-2 text-xs">
                <svg class="w-3.5 h-3.5 text-primary flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
                <span id="drawer-inline-file-name" class="truncate text-text font-medium"></span>
                <button id="drawer-inline-upload-cancel" class="ml-auto text-text-muted hover:text-danger text-xs">✕</button>
              </div>
              <div class="flex items-center gap-2">
                <select id="drawer-inline-upload-category" class="flex-1 px-2 py-1.5 text-xs bg-surface-elevated border border-border rounded-lg">
                  <option value="other">Other</option>
                  <option value="2d_drawing">2D Drawing</option>
                  <option value="3d_model">3D Model</option>
                  <option value="step_file">STEP File</option>
                  <option value="pdf_drawing">PDF Drawing</option>
                  <option value="customer_specification">Specification</option>
                  <option value="technical_requirement">Technical</option>
                </select>
                <button id="drawer-inline-upload-submit" class="px-3 py-1.5 text-xs font-medium bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors">Upload</button>
              </div>
              <div id="drawer-inline-upload-status" class="hidden text-xs"></div>
            </div>\` : ''}
          </div>

          \${renderEvidenceSection(task, detail._evidenceData)}

          \${renderApprovalSection(task, detail._approvalData, detail._canApprove)}

          <div>
            <p class="text-xs text-text-muted font-medium uppercase tracking-wide mb-2">Assignment</p>
            <div class="space-y-2">
              <div class="flex items-center justify-between"><span class="text-xs text-text-muted">Department</span><span class="text-sm font-medium">\${dept}</span></div>
              <div class="flex items-center justify-between"><span class="text-xs text-text-muted">Assigned User</span><span class="text-sm font-medium">\${task.assigned_user_id || '<span class="text-warning">Unassigned</span>'}</span></div>
              <div class="flex items-center justify-between"><span class="text-xs text-text-muted">Assignment Source</span><span class="text-xs px-2 py-0.5 rounded-full \${task.assignment_source === 'auto' ? 'bg-blue-500/10 text-blue-400' : task.assignment_source === 'manual' ? 'bg-primary/10 text-primary' : 'bg-surface-elevated text-text-muted'}">\${task.assignment_source === 'auto' ? 'Automatically Assigned' : task.assignment_source === 'manual' ? 'Manual Assignment' : 'Not Assigned'}</span></div>
              <div class="flex items-center justify-between"><span class="text-xs text-text-muted">Assignment Status</span><span class="text-xs px-2 py-0.5 rounded-full \${task.assignment_status === 'assigned' ? 'bg-success/10 text-success' : task.assignment_status === 'reassigned' ? 'bg-warning/10 text-warning' : 'bg-danger/10 text-danger'}">\${(task.assignment_status || 'unassigned').replace(/_/g, ' ').replace(/\\\\b\\\\w/g, c => c.toUpperCase())}</span></div>
            </div>
            \${canEdit ? \`
            <div class="mt-3">
              <button id="drawer-reassign-toggle" class="text-xs px-3 py-1.5 border border-border rounded-lg hover:bg-surface-elevated transition-colors inline-flex items-center gap-1.5">
                <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/></svg>
                \${task.assignment_status === 'unassigned' || !task.assigned_user_id ? 'Assign Owner' : 'Reassign'}
              </button>
              <div id="drawer-reassign-form" class="hidden mt-3 p-3 rounded-lg border border-border bg-surface-elevated/30 space-y-3">
                <div>
                  <label class="block text-xs font-medium text-text-muted mb-1">Department</label>
                  <select id="drawer-reassign-dept" class="w-full px-3 py-2 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary">
                    <option value="">Select department...</option>
                  </select>
                </div>
                <div>
                  <label class="block text-xs font-medium text-text-muted mb-1">Assign To</label>
                  <select id="drawer-reassign-user" class="w-full px-3 py-2 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary">
                    <option value="">Select user...</option>
                  </select>
                </div>
                <div>
                  <label class="block text-xs font-medium text-text-muted mb-1">Reason (optional)</label>
                  <input type="text" id="drawer-reassign-reason" placeholder="e.g. No Quality team member, assigning to PD" class="w-full px-3 py-2 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary" />
                </div>
                <div id="drawer-reassign-error" class="hidden text-xs text-danger"></div>
                <div class="flex items-center gap-2">
                  <button id="drawer-reassign-save" class="px-3 py-1.5 text-xs font-medium bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors">Save Assignment</button>
                  <button id="drawer-reassign-cancel" class="px-3 py-1.5 text-xs font-medium border border-border rounded-lg hover:bg-surface-elevated transition-colors">Cancel</button>
                </div>
              </div>
            </div>\` : ''}
          </div>

          \${renderCommunicationSection(task, canEdit)}

          \${predecessors.length > 0 || successors.length > 0 ? \`
          <div>
            <p class="text-xs text-text-muted font-medium uppercase tracking-wide mb-2">Dependencies</p>
            \${predecessors.length > 0 ? \`<p class="text-xs text-text-muted mb-1">Predecessors (\${predecessors.length})</p><div class="space-y-1 mb-3">\${predecessors.map(p => \`<div class="flex items-center gap-2 text-xs p-1.5 rounded bg-surface-elevated/50"><span class="font-mono text-text-muted">\${p.task_code}</span><span class="truncate text-text">\${p.task_name}</span><span class="ml-auto text-text-muted">\${p.dependency_type}\${p.lag_days ? '+' + p.lag_days + 'd' : ''}</span><span class="\${p.status === 'completed' || p.status === 'skipped' ? 'text-success' : 'text-text-muted'}">\${p.status === 'completed' ? '✓' : p.status === 'skipped' ? '–' : '○'}</span></div>\`).join('')}</div>\` : ''}
            \${successors.length > 0 ? \`<p class="text-xs text-text-muted mb-1">Successors (\${successors.length})</p><div class="space-y-1">\${successors.map(s => \`<div class="flex items-center gap-2 text-xs p-1.5 rounded bg-surface-elevated/50"><span class="font-mono text-text-muted">\${s.task_code}</span><span class="truncate text-text">\${s.task_name}</span><span class="ml-auto text-text-muted">\${s.dependency_type}\${s.lag_days ? '+' + s.lag_days + 'd' : ''}</span></div>\`).join('')}</div>\` : ''}
            \${!can_start && blocking_predecessors && blocking_predecessors.length > 0 ? \`<div class="mt-2 p-2.5 rounded-lg bg-danger/5 border border-danger/20"><p class="text-xs text-danger font-medium">⚠ Cannot start activity</p><p class="text-xs text-text-muted mt-1">Blocking predecessor\${blocking_predecessors.length > 1 ? 's' : ''}: <strong>\${blocking_predecessors.join(', ')}</strong></p></div>\` : ''}
            \${!can_complete && blocking_for_completion && blocking_for_completion.length > 0 && task.status === 'in_progress' ? \`<div class="mt-2 p-2.5 rounded-lg bg-warning/5 border border-warning/20"><p class="text-xs text-warning font-medium">⚠ Cannot complete activity</p><p class="text-xs text-text-muted mt-1">Blocking: <strong>\${blocking_for_completion.join(', ')}</strong></p></div>\` : ''}
          </div>
          \` : ''}

          <div>
            <p class="text-xs text-text-muted font-medium uppercase tracking-wide mb-2">Project</p>
            <div class="space-y-1.5 text-xs">
              <div class="flex items-center justify-between"><span class="text-text-muted">Project</span><span class="font-medium">\${project_name}</span></div>
              <div class="flex items-center justify-between"><span class="text-text-muted">Project Number</span><span class="font-mono">\${project_number}</span></div>
              <div class="flex items-center justify-between"><span class="text-text-muted">Task Code</span><span class="font-mono">\${task.task_code}</span></div>
              <div class="flex items-center justify-between"><span class="text-text-muted">Sequence</span><span class="font-medium">#\${task.sequence_no}</span></div>
              <div class="flex items-center justify-between"><span class="text-text-muted">Category</span><span class="font-medium">\${task.category || '—'}</span></div>
            </div>
          </div>

          \${task.notes ? \`<div><p class="text-xs text-text-muted font-medium uppercase tracking-wide mb-1">Notes</p><p class="text-sm text-text bg-surface-elevated/50 p-2.5 rounded-lg">\${task.notes}</p></div>\` : ''}


          <div id="drawer-exec-error" class="hidden p-3 rounded-lg bg-danger/5 border border-danger/20 text-sm text-danger"></div>

          <div class="pt-3 border-t border-border/50">
            <div class="flex items-center justify-between text-xs text-text-muted">
              <span>Created: \${fmtDate(task.created_at)}</span>
              <span>Updated: \${fmtDate(task.updated_at)}</span>
            </div>
          </div>

          <div class="pt-3 border-t border-border/50 space-y-2">
            \${canEdit ? \`
            <div class="pt-2">
              <p class="text-xs text-text-muted font-medium uppercase tracking-wide mb-2">Hierarchy</p>
              <div class="flex items-center gap-2 text-xs text-text-muted mb-1">
                <span>Parent:</span><span class="font-medium text-text">\${task.parent_task_id ? task.parent_task_id.slice(0,8) + '...' : 'Root'}</span>
              </div>
              <button class="text-xs px-3 py-1.5 border border-border rounded-lg hover:bg-surface-elevated transition-colors" id="drawer-change-parent-btn">Change Parent / Move</button>
              <div id="drawer-change-parent-form" class="hidden mt-2 p-3 rounded-lg border border-border bg-surface-elevated/30 space-y-2">
                <select id="drawer-new-parent-select" class="w-full px-2.5 py-1.5 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary">
                  <option value="">Root (no parent)</option>
                </select>
                <div id="drawer-parent-error" class="hidden text-xs text-danger"></div>
                <div class="flex items-center gap-2">
                  <button id="drawer-parent-save" class="px-3 py-1.5 text-xs font-medium bg-primary text-white rounded-lg hover:bg-primary/90">Save</button>
                  <button id="drawer-parent-cancel" class="px-3 py-1.5 text-xs font-medium border border-border rounded-lg hover:bg-surface-elevated">Cancel</button>
                </div>
              </div>
            </div>
            <div class="pt-2">
              <p class="text-xs text-text-muted font-medium uppercase tracking-wide mb-2">Manage Dependencies</p>
              <button class="text-xs px-3 py-1.5 border border-border rounded-lg hover:bg-surface-elevated transition-colors" id="drawer-add-dep-btn">+ Add Dependency</button>
              <div id="drawer-add-dep-form" class="hidden mt-2 p-3 rounded-lg border border-border bg-surface-elevated/30 space-y-2">
                <div>
                  <label class="block text-xs text-text-muted mb-1">Predecessor Activity</label>
                  <select id="drawer-dep-predecessor" class="w-full px-2.5 py-1.5 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary">
                    <option value="">Select...</option>
                  </select>
                </div>
                <div>
                  <label class="block text-xs text-text-muted mb-1">Type</label>
                  <select id="drawer-dep-type" class="w-full px-2.5 py-1.5 text-sm bg-surface-elevated border border-border rounded-lg">
                    <option value="FS">FS (Finish-to-Start)</option>
                    <option value="SS">SS (Start-to-Start)</option>
                    <option value="FF">FF (Finish-to-Finish)</option>
                    <option value="SF">SF (Start-to-Finish)</option>
                  </select>
                </div>
                <div id="drawer-dep-error" class="hidden text-xs text-danger"></div>
                <div class="flex items-center gap-2">
                  <button id="drawer-dep-save" class="px-3 py-1.5 text-xs font-medium bg-primary text-white rounded-lg hover:bg-primary/90">Add</button>
                  <button id="drawer-dep-cancel" class="px-3 py-1.5 text-xs font-medium border border-border rounded-lg hover:bg-surface-elevated">Cancel</button>
                </div>
              </div>
              \${predecessors.length > 0 ? \`<div class="mt-2 space-y-1">\${predecessors.map(p => \`<div class="flex items-center gap-2 text-xs p-1.5 rounded bg-surface-elevated/50"><span class="truncate flex-1">\${p.task_name}</span><span class="text-text-muted">\${p.dependency_type}</span><button class="text-danger hover:text-danger/80 remove-dep-btn" data-dep-predecessor="\${p.task_id}" data-dep-successor="\${task.id}" title="Remove">✕</button></div>\`).join('')}</div>\` : ''}
            </div>\` : ''}
          </div>
        </div>
      \`;
      drawerBody.innerHTML = html;
      bindDrawerExecutionEvents(task);

      // Show "+ Subactivity" button in drawer header (only if user can edit)
      if (drawerAddSubBtn && canEdit) {
        drawerAddSubBtn.classList.remove('hidden');
        drawerAddSubBtn.onclick = () => {
          window.__openAddActivityModal && window.__openAddActivityModal(task.id, task.task_name);
        };
      } else if (drawerAddSubBtn) {
        drawerAddSubBtn.classList.add('hidden');
      }

      // Lazy-load document count (non-blocking)
      loadDrawerDocCount(task.id);

      // Lazy-load Activity Format / Sample (non-blocking)
      loadDrawerFormat(task.id, canEdit);

      // Bind inline upload flow (Upload Document → file picker → confirm → upload)
      bindInlineUpload(task.id);

      // Bind evidence/approval interactions (Phase 9.5)
      bindEvidenceApprovalEvents(task);
    }

    // ─── Inline Upload Logic ────────────────────────────────────────────────
    function bindInlineUpload(taskId) {
      const fileInput = document.getElementById('drawer-inline-file-input');
      const panel = document.getElementById('drawer-inline-upload-panel');
      const fileName = document.getElementById('drawer-inline-file-name');
      const cancelBtn = document.getElementById('drawer-inline-upload-cancel');
      const submitBtn = document.getElementById('drawer-inline-upload-submit');
      const categorySelect = document.getElementById('drawer-inline-upload-category');
      const statusEl = document.getElementById('drawer-inline-upload-status');

      if (!fileInput || !panel) return;

      fileInput.addEventListener('change', () => {
        const file = fileInput.files?.[0];
        if (!file) return;
        if (fileName) fileName.textContent = file.name;
        panel.classList.remove('hidden');
        if (statusEl) { statusEl.classList.add('hidden'); statusEl.textContent = ''; }
      });

      cancelBtn?.addEventListener('click', () => {
        panel.classList.add('hidden');
        fileInput.value = '';
      });

      submitBtn?.addEventListener('click', async () => {
        const file = fileInput.files?.[0];
        if (!file) { alert('Select a file'); return; }

        submitBtn.disabled = true;
        submitBtn.textContent = 'Uploading…';
        if (statusEl) { statusEl.classList.add('hidden'); }

        const formData = new FormData();
        formData.append('file', file);
        formData.append('project_id', projectId);
        formData.append('activity_id', taskId);
        formData.append('category', categorySelect?.value || 'other');

        try {
          const res = await fetch('/workspace/api/project-documents', { method: 'POST', body: formData });
          let data = {};
          try { data = await res.json(); } catch { data = {}; }
          if (res.ok && data.success) {
            panel.classList.add('hidden');
            fileInput.value = '';
            // Refresh document count
            loadDrawerDocCount(taskId);
            if (statusEl) { statusEl.textContent = '✓ Uploaded'; statusEl.className = 'text-xs text-success mt-1'; statusEl.classList.remove('hidden'); setTimeout(() => statusEl.classList.add('hidden'), 2000); }
          } else {
            if (statusEl) { statusEl.textContent = data.error || 'Upload failed. Please try again.'; statusEl.className = 'text-xs text-danger mt-1'; statusEl.classList.remove('hidden'); }
          }
        } catch {
          if (statusEl) { statusEl.textContent = 'Could not reach the server. Check your connection and try again.'; statusEl.className = 'text-xs text-danger mt-1'; statusEl.classList.remove('hidden'); }
        } finally {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Upload';
        }
      });
    }

    // ─── Evidence & Approval Interaction Events (Phase 9.5) ──────────────────
    function bindEvidenceApprovalEvents(task) {
      // Evidence link/unlink buttons
      drawerBody.querySelectorAll('.evidence-link-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
          const reqId = btn.dataset.reqId;
          const category = btn.dataset.category;
          // Open document drawer filtered by category for linking
          const entityName = \`Link document for: \${btn.closest('.evidence-req-row')?.querySelector('.flex-1')?.textContent || 'requirement'}\`;
          openDocDrawer('activity', task.id, entityName);
          // Store linking context for the document drawer to use
          window.__evidenceLinkContext = { requirement_id: reqId, category };
        });
      });

      drawerBody.querySelectorAll('.evidence-unlink-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
          const reqId = btn.dataset.reqId;
          if (!confirm('Unlink this document from the evidence requirement?')) return;
          btn.disabled = true;
          btn.textContent = '...';
          try {
            const res = await fetch('/workspace/api/activity-evidence', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'unlink_document', requirement_id: reqId }),
            });
            const data = await res.json();
            if (data.success) {
              await refreshDrawerAndRow(task.id);
            } else {
              alert(data.error || 'Unlink failed');
              btn.disabled = false;
              btn.textContent = 'Unlink';
            }
          } catch {
            alert('Network error');
            btn.disabled = false;
            btn.textContent = 'Unlink';
          }
        });
      });

      // Evidence upload shortcut
      const evidenceUploadBtn = document.getElementById('drawer-evidence-upload-btn');
      if (evidenceUploadBtn) {
        evidenceUploadBtn.addEventListener('click', () => {
          // Trigger the existing inline upload panel via the upload doc button
          const uploadDocBtn = document.getElementById('drawer-upload-doc-btn');
          if (uploadDocBtn) uploadDocBtn.click();
        });
      }

    }

    // ─── Lazy Document Count Loader ─────────────────────────────────────────
    async function loadDrawerDocCount(taskId) {
      const countEl = document.getElementById('drawer-doc-count');
      if (!countEl) return;
      try {
        const res = await fetch(\`/workspace/api/project-documents?project_id=\${projectId}&activity_counts=true&activity_ids=\${taskId}\`);
        const data = await res.json();
        if (data.success && data.data) {
          const count = data.data[taskId] || 0;
          countEl.textContent = \`(\${count})\`;
        } else {
          countEl.textContent = '(0)';
        }
      } catch {
        countEl.textContent = '(0)';
      }
    }

    // ─── Activity Format / Sample (reference/sample — NOT evidence) ──────────
    async function loadDrawerFormat(taskId, canManage) {
      const section = document.getElementById('drawer-format-section');
      if (!section) return;
      try {
        const res = await fetch(\`/workspace/api/activity-formats?action=effective&task_id=\${encodeURIComponent(taskId)}\`);
        const data = await res.json();
        const fmt = (data && data.data) || { source: 'none' };
        renderDrawerFormat(taskId, fmt, canManage);
      } catch {
        section.innerHTML = '<span class="text-xs text-danger">Failed to load format.</span>';
      }
    }

    function renderDrawerFormat(taskId, fmt, canManage) {
      const section = document.getElementById('drawer-format-section');
      if (!section) return;
      const hasFormat = fmt && fmt.source && fmt.source !== 'none' && fmt.document_id;
      const isOverride = fmt && fmt.source === 'project_override';
      let html = '';

      if (hasFormat) {
        const badge = isOverride
          ? '<span class="text-[10px] px-2 py-0.5 bg-warning/10 text-warning rounded-full">Project-specific override</span>'
          : \`<span class="text-[10px] px-2 py-0.5 bg-primary/10 text-primary rounded-full">From Project Template\${fmt.template_version ? ' (v' + fmt.template_version + ')' : ''}</span>\`;
        html += \`<div class="flex items-center justify-between gap-2">
          <span class="text-sm font-medium truncate">📄 \${escDrawerHtml(fmt.file_name || 'Format')}</span>
          \${badge}
        </div>
        <div class="flex items-center gap-2 mt-2 flex-wrap">
          <button id="drawer-format-download" class="px-3 py-1.5 text-xs font-medium bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors">Download Format</button>\`;
        if (canManage) {
          html += \`<button id="drawer-format-replace" class="px-2 py-1 text-xs border border-border rounded hover:bg-surface-elevated">Replace for this Project</button>\`;
          if (isOverride) {
            html += \`<button id="drawer-format-remove" class="px-2 py-1 text-xs border border-danger/30 text-danger rounded hover:bg-danger/10">Remove Override</button>\`;
          }
        }
        html += \`</div>\`;
      } else {
        html += \`<span class="text-xs text-text-muted">No format/sample provided.</span>\`;
        if (canManage) {
          html += \`<div class="mt-2"><button id="drawer-format-attach" class="px-3 py-1.5 text-xs font-medium bg-primary/10 text-primary rounded-lg hover:bg-primary/20 transition-colors">Attach Format</button></div>\`;
        }
      }
      html += \`<div id="drawer-format-msg" class="text-xs mt-2"></div>\`;
      section.innerHTML = html;

      const msgEl = document.getElementById('drawer-format-msg');
      const setMsg = (t, err) => { if (msgEl) { msgEl.textContent = t; msgEl.className = 'text-xs mt-2 ' + (err ? 'text-danger' : 'text-success'); } };

      const dl = document.getElementById('drawer-format-download');
      if (dl) dl.addEventListener('click', () => {
        window.open(\`/workspace/api/activity-formats?action=download&task_id=\${encodeURIComponent(taskId)}\`, '_blank');
      });

      const fileInput = document.getElementById('drawer-format-file-input');
      const triggerUpload = (action) => {
        if (!fileInput) return;
        fileInput.value = '';
        fileInput.onchange = async () => {
          const file = fileInput.files && fileInput.files[0];
          if (!file) return;
          const fd = new FormData();
          fd.append('action', action);
          fd.append('task_id', taskId);
          fd.append('file', file);
          setMsg('Uploading…', false);
          try {
            const res = await fetch('/workspace/api/activity-formats', { method: 'POST', body: fd });
            const data = await res.json();
            if (res.ok && data.success) { setMsg('Format saved.', false); loadDrawerFormat(taskId, canManage); }
            else setMsg(data.error || 'Upload failed.', true);
          } catch { setMsg('Upload failed.', true); }
        };
        fileInput.click();
      };

      const attachBtn = document.getElementById('drawer-format-attach');
      if (attachBtn) attachBtn.addEventListener('click', () => triggerUpload('attach_project'));
      const replaceBtn = document.getElementById('drawer-format-replace');
      if (replaceBtn) replaceBtn.addEventListener('click', () => triggerUpload('replace_project'));

      const removeBtn = document.getElementById('drawer-format-remove');
      if (removeBtn) removeBtn.addEventListener('click', async () => {
        if (!confirm('Remove the project-specific format override? The template format (if any) will apply again.')) return;
        setMsg('Removing…', false);
        try {
          const res = await fetch('/workspace/api/activity-formats', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'remove_project', task_id: taskId }),
          });
          const data = await res.json();
          if (res.ok && data.success) { setMsg('Override removed.', false); loadDrawerFormat(taskId, canManage); }
          else setMsg(data.error || 'Remove failed.', true);
        } catch { setMsg('Remove failed.', true); }
      });
    }
    function renderExecutionControls(task, transitions, canStartActivity, canCompleteActivity, blockingPreds, blockingForCompl) {
      let btns = '';
      const status = task.status;

      if (status === 'not_started') {
        const startDisabled = !canStartActivity;
        btns += \`<button class="exec-btn px-3 py-2 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 transition-colors \${startDisabled ? 'bg-surface-elevated text-text-muted cursor-not-allowed opacity-60' : 'bg-primary text-white hover:bg-primary-hover'}" data-action="start" \${startDisabled ? 'disabled title="Blocked by dependencies"' : ''}>▶ Start Activity</button>\`;
        if (transitions.includes('blocked')) btns += \`<button class="exec-btn px-3 py-2 text-xs font-medium border border-border rounded-lg hover:bg-surface-elevated transition-colors" data-action="block">Block</button>\`;
        if (transitions.includes('skipped')) btns += \`<button class="exec-btn px-3 py-2 text-xs font-medium border border-border rounded-lg hover:bg-surface-elevated transition-colors text-text-muted" data-action="skip">Skip</button>\`;
      } else if (status === 'in_progress') {
        // Determine completion path: submission vs direct
        const hasEvidence = task._evidenceData && task._evidenceData.requirements && task._evidenceData.requirements.length > 0;
        const requiresApproval = task.requires_approval;
        const useSubmissionPath = hasEvidence || requiresApproval;

        if (useSubmissionPath) {
          // Submission path: evidence validation → submit → approval → complete
          const evidenceComplete = !hasEvidence || (task._evidenceData && task._evidenceData.validation && task._evidenceData.validation.is_complete);
          const submitLabel = requiresApproval ? 'Submit for Approval' : 'Submit for Completion';
          const submitDisabled = !evidenceComplete;
          const submitTitle = submitDisabled ? 'Complete all required evidence before submitting' : '';

          btns += \`<button class="exec-btn px-3 py-2 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 transition-colors \${submitDisabled ? 'bg-surface-elevated text-text-muted cursor-not-allowed opacity-60' : 'bg-amber-500/90 text-white hover:bg-amber-500'}" data-action="submit" \${submitDisabled ? \`disabled title="\${submitTitle}"\` : ''}>\${submitLabel}</button>\`;
        } else {
          // Direct completion path (existing behavior)
          const completeDisabled = !canCompleteActivity;
          btns += \`<button class="exec-btn px-3 py-2 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 transition-colors \${completeDisabled ? 'bg-surface-elevated text-text-muted cursor-not-allowed opacity-60' : 'bg-success/90 text-white hover:bg-success'}" data-action="complete" \${completeDisabled ? 'disabled title="Blocked by dependencies"' : ''}>✓ Complete Activity</button>\`;
        }
        if (transitions.includes('blocked')) btns += \`<button class="exec-btn px-3 py-2 text-xs font-medium border border-danger/30 text-danger rounded-lg hover:bg-danger/5 transition-colors" data-action="block">Mark Blocked</button>\`;
      } else if (status === 'submitted') {
        // Submitted state: waiting for approval or auto-completion
        btns += \`<div class="flex items-center gap-2 text-amber-400"><span>⏳</span><span class="text-sm font-medium">Submitted — Awaiting \${task.requires_approval ? 'Approval' : 'Completion'}</span></div>\`;
        if (transitions.includes('in_progress')) btns += \`<button class="exec-btn px-3 py-2 text-xs font-medium border border-warning/30 text-warning rounded-lg hover:bg-warning/5 transition-colors mt-2" data-action="withdraw">Withdraw Submission</button>\`;
      } else if (status === 'blocked') {
        if (transitions.includes('in_progress')) {
          const resumeDisabled = !canStartActivity;
          btns += \`<button class="exec-btn px-3 py-2 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 transition-colors \${resumeDisabled ? 'bg-surface-elevated text-text-muted cursor-not-allowed opacity-60' : 'bg-primary text-white hover:bg-primary-hover'}" data-action="resume" \${resumeDisabled ? 'disabled' : ''}>Resume Activity</button>\`;
        }
        if (transitions.includes('not_started')) btns += \`<button class="exec-btn px-3 py-2 text-xs font-medium border border-border rounded-lg hover:bg-surface-elevated transition-colors" data-action="reset">Reset to Not Started</button>\`;
      } else if (status === 'completed') {
        btns += \`<div class="flex items-center gap-2 text-success"><span>✓</span><span class="text-sm font-medium">Completed</span></div>\`;
        if (task.actual_finish) btns += \`<span class="text-xs text-text-muted">Actual Finish: \${new Date(task.actual_finish).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</span>\`;
        if (transitions.includes('in_progress')) btns += \`<button class="exec-btn px-3 py-2 text-xs font-medium border border-warning/30 text-warning rounded-lg hover:bg-warning/5 transition-colors mt-2" data-action="reopen">Reopen Activity</button>\`;
      } else if (status === 'skipped') {
        if (transitions.includes('not_started')) btns += \`<button class="exec-btn px-3 py-2 text-xs font-medium border border-border rounded-lg hover:bg-surface-elevated transition-colors" data-action="unskip">Restore to Not Started</button>\`;
      }

      if (!btns) return '';
      return \`<div><p class="text-xs text-text-muted font-medium uppercase tracking-wide mb-2">Execution</p><div class="flex flex-wrap items-center gap-2">\${btns}</div></div>\`;
    }

    // ─── Communication Section Renderer (Phase 8.6) ────────────────────────
    function renderCommunicationSection(task, canEditProject) {
      const isTerminal = task.status === 'completed' || task.status === 'skipped';

      let html = \`<div>
        <p class="text-xs text-text-muted font-medium uppercase tracking-wide mb-2">Communication</p>\`;

      if (!isTerminal && canEditProject) {
        html += \`<div class="flex items-center gap-2 mb-3">
          <button id="drawer-send-reminder-btn" class="px-3 py-1.5 text-xs font-medium bg-primary/10 text-primary rounded-lg hover:bg-primary/20 transition-colors inline-flex items-center gap-1.5">
            <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"/></svg>
            Send Reminder
          </button>
          <button id="drawer-escalate-btn" class="px-3 py-1.5 text-xs font-medium bg-danger/10 text-danger rounded-lg hover:bg-danger/20 transition-colors inline-flex items-center gap-1.5">
            <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z"/></svg>
            Escalate
          </button>
        </div>\`;
      } else if (isTerminal) {
        html += \`<p class="text-xs text-text-muted mb-3">Communication actions disabled for \${task.status} activities.</p>\`;
      }

      // Communication history placeholder
      html += \`<div id="drawer-comm-history" class="space-y-2">
        <div class="text-center py-3 text-text-muted text-xs">Loading history...</div>
      </div>
      <button id="drawer-comm-load-more" class="hidden w-full mt-2 px-3 py-1.5 text-xs text-text-muted border border-border rounded-lg hover:bg-surface-elevated transition-colors">Load More</button>
      </div>\`;

      return html;
    }


    // ─── Bind Drawer Execution Event Handlers ───────────────────────────────
    function bindDrawerExecutionEvents(task) {
      // Progress slider
      const slider = document.getElementById('drawer-progress-slider');
      const valSpan = document.getElementById('drawer-progress-val');
      const saveBtn = document.getElementById('drawer-progress-save');
      if (slider && valSpan && saveBtn) {
        slider.addEventListener('input', () => {
          valSpan.textContent = slider.value + '%';
          saveBtn.classList.toggle('hidden', parseInt(slider.value) === task.progress_percentage);
        });
        saveBtn.addEventListener('click', () => executeProgressUpdate(task.id, parseInt(slider.value)));
      }

      // Execution action buttons
      drawerBody.querySelectorAll('.exec-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          const action = btn.dataset.action;
          if (!action) return;
          handleExecutionAction(task, action);
        });
      });

      // ─── Reassignment Form Logic ───────────────────────────────────────
      const reassignToggle = document.getElementById('drawer-reassign-toggle');
      const reassignForm = document.getElementById('drawer-reassign-form');
      const reassignCancel = document.getElementById('drawer-reassign-cancel');
      const reassignSave = document.getElementById('drawer-reassign-save');
      const reassignDept = document.getElementById('drawer-reassign-dept');
      const reassignUser = document.getElementById('drawer-reassign-user');
      const reassignReason = document.getElementById('drawer-reassign-reason');
      const reassignError = document.getElementById('drawer-reassign-error');

      if (reassignToggle && reassignForm) {
        reassignToggle.addEventListener('click', async () => {
          reassignForm.classList.toggle('hidden');
          if (!reassignForm.classList.contains('hidden')) {
            // Load available departments and users
            const available = await loadAvailableData();
            if (reassignDept) {
              reassignDept.innerHTML = '<option value="">Select department...</option>' +
                available.departments.map(d => \`<option value="\${d.id}" \${d.id === task.assigned_department_id ? 'selected' : ''}>\${d.department_name}</option>\`).join('');
            }
            if (reassignUser) {
              reassignUser.innerHTML = '<option value="">Select user...</option>' +
                available.users.map(u => \`<option value="\${u.id}" \${u.id === task.assigned_user_id ? 'selected' : ''}>\${u.name} (\${u.email})</option>\`).join('');
            }
          }
        });
        reassignCancel?.addEventListener('click', () => reassignForm.classList.add('hidden'));

        reassignSave?.addEventListener('click', async () => {
          const deptId = reassignDept?.value;
          const userId = reassignUser?.value;
          if (!deptId && !userId) {
            if (reassignError) { reassignError.textContent = 'Select at least a department or user.'; reassignError.classList.remove('hidden'); }
            return;
          }
          if (reassignError) reassignError.classList.add('hidden');
          reassignSave.disabled = true;
          reassignSave.textContent = 'Saving...';

          try {
            const res = await fetch('/workspace/api/project-activities', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                action: 'reassign_activity',
                task_id: task.id,
                new_department_id: deptId || undefined,
                new_user_id: userId || undefined,
                reason: reassignReason?.value || undefined,
              }),
            });
            const data = await res.json();
            if (data.success) {
              // Refresh drawer and activities
              openDrawer(task.id);
              if (typeof applyFilters === 'function') setTimeout(applyFilters, 500);
            } else {
              if (reassignError) { reassignError.textContent = data.error || 'Assignment failed.'; reassignError.classList.remove('hidden'); }
            }
          } catch {
            if (reassignError) { reassignError.textContent = 'Network error.'; reassignError.classList.remove('hidden'); }
          } finally {
            reassignSave.disabled = false;
            reassignSave.textContent = 'Save Assignment';
          }
        });
      }

      // ─── Edit Schedule Form Logic ──────────────────────────────────────
      const schedToggle = document.getElementById('drawer-edit-schedule-toggle');
      const schedForm = document.getElementById('drawer-edit-schedule-form');
      const schedCancel = document.getElementById('drawer-sched-cancel');
      const schedSave = document.getElementById('drawer-sched-save');
      const schedStart = document.getElementById('drawer-sched-start');
      const schedFinish = document.getElementById('drawer-sched-finish');
      const schedDuration = document.getElementById('drawer-sched-duration');
      const schedError = document.getElementById('drawer-sched-error');
      const schedSuccess = document.getElementById('drawer-sched-success');

      if (schedToggle && schedForm) {
        schedToggle.addEventListener('click', () => schedForm.classList.toggle('hidden'));
        schedCancel?.addEventListener('click', () => schedForm.classList.add('hidden'));

        schedSave?.addEventListener('click', async () => {
          if (schedError) schedError.classList.add('hidden');
          if (schedSuccess) schedSuccess.classList.add('hidden');

          const startVal = getDateFromInput(schedStart) || null;
          const finishVal = getDateFromInput(schedFinish) || null;
          const durationVal = schedDuration?.value ? parseInt(schedDuration.value) : null;

          // Determine what changed vs original (fix: compare null===null correctly)
          const startChanged = startVal !== (task.planned_start || null);
          const finishChanged = finishVal !== (task.planned_finish || null);
          const durationChanged = durationVal !== task.estimated_duration_days;

          if (!startChanged && !finishChanged && !durationChanged) {
            if (schedError) { schedError.textContent = 'No changes detected.'; schedError.classList.remove('hidden'); }
            return;
          }

          schedSave.disabled = true;
          schedSave.textContent = 'Saving...';

          try {
            // Build payload with valid backend combinations:
            //   CASE A: Start + Duration (no Finish) → backend calculates Finish
            //   CASE B: Start + Finish (no Duration) → backend calculates Duration
            //   CASE C: Duration only → backend keeps Start, calculates Finish
            //   CASE D: Finish only → backend keeps Start, calculates Duration
            //   CASE E: Finish + Duration (no Start) → backend keeps Start, uses new Finish+Duration
            const payload = {
              action: 'edit_schedule',
              project_id: projectId,
              task_id: task.id,
            };

            if (startChanged && finishChanged) {
              // Both start and finish changed → CASE B: send Start + Finish, backend calcs Duration
              payload.planned_start = startVal;
              payload.planned_finish = finishVal;
            } else if (startChanged && durationChanged) {
              // Start and duration changed → CASE A: send Start + Duration, backend calcs Finish
              payload.planned_start = startVal;
              payload.estimated_duration_days = durationVal;
            } else if (startChanged) {
              // Only start changed → send Start + current Duration → CASE A
              payload.planned_start = startVal;
              payload.estimated_duration_days = durationVal;
            } else if (finishChanged && durationChanged) {
              // Finish and duration both changed → CASE E: send Finish + Duration
              payload.planned_finish = finishVal;
              payload.estimated_duration_days = durationVal;
            } else if (finishChanged) {
              // Only finish changed → CASE D
              payload.planned_finish = finishVal;
            } else if (durationChanged) {
              // Only duration changed → CASE C
              payload.estimated_duration_days = durationVal;
            }

            const res = await fetch('/workspace/api/activity-planning/', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
            });
            const data = await res.json();
            if (data.success) {
              if (schedSuccess) {
                schedSuccess.textContent = 'Schedule updated. ' + (data.data.propagation_triggered ? data.data.tasks_affected + ' tasks recalculated.' : '');
                schedSuccess.classList.remove('hidden');
              }
              // Refresh drawer after short delay
              setTimeout(() => { openDrawer(task.id); dispatchActivityMutated(); }, 800);
            } else {
              if (schedError) { schedError.textContent = data.error || 'Save failed.'; schedError.classList.remove('hidden'); }
            }
          } catch {
            if (schedError) { schedError.textContent = 'Network error.'; schedError.classList.remove('hidden'); }
          } finally {
            schedSave.disabled = false;
            schedSave.textContent = 'Save Schedule';
          }
        });
      }

      // ─── Communication Section Bindings (Phase 8.6) ────────────────────
      const sendReminderBtn = document.getElementById('drawer-send-reminder-btn');
      const escalateBtn = document.getElementById('drawer-escalate-btn');

      if (sendReminderBtn) {
        sendReminderBtn.addEventListener('click', () => openCommComposer(task, 'reminder'));
      }
      if (escalateBtn) {
        escalateBtn.addEventListener('click', () => openCommComposer(task, 'escalation'));
      }

      // Load communication history
      commHistoryOffset = 0;
      loadCommHistory(task.id);

      // Delegated click for expand message buttons in history
      const commHistoryEl = document.getElementById('drawer-comm-history');
      if (commHistoryEl) {
        commHistoryEl.addEventListener('click', (e) => {
          const expandBtn = e.target.closest('.comm-expand-msg');
          if (expandBtn) {
            const fullMsg = expandBtn.dataset.fullMsg;
            const preview = expandBtn.previousElementSibling;
            if (preview && fullMsg) {
              preview.textContent = fullMsg;
              preview.classList.remove('line-clamp-2');
              expandBtn.remove();
            }
          }
        });
      }

      // ─── Change Parent Form Logic ──────────────────────────────────────
      const parentBtn = document.getElementById('drawer-change-parent-btn');
      const parentForm = document.getElementById('drawer-change-parent-form');
      const parentCancel = document.getElementById('drawer-parent-cancel');
      const parentSave = document.getElementById('drawer-parent-save');
      const parentSelect = document.getElementById('drawer-new-parent-select');
      const parentError = document.getElementById('drawer-parent-error');

      if (parentBtn && parentForm) {
        parentBtn.addEventListener('click', () => {
          parentForm.classList.toggle('hidden');
          if (!parentForm.classList.contains('hidden')) {
            // Populate parent select with all activities except self
            const actRows = document.querySelectorAll('#activities-tbody tr[data-task-id]');
            const opts = Array.from(actRows)
              .filter(r => r.dataset.taskId !== task.id)
              .map(r => \`<option value="\${r.dataset.taskId}" \${r.dataset.taskId === task.parent_task_id ? 'selected' : ''}>\${r.querySelector('td:nth-child(2) .truncate')?.textContent || r.dataset.taskId}</option>\`).join('');
            if (parentSelect) parentSelect.innerHTML = '<option value="">Root (no parent)</option>' + opts;
          }
        });
        parentCancel?.addEventListener('click', () => parentForm.classList.add('hidden'));
        parentSave?.addEventListener('click', async () => {
          if (parentError) parentError.classList.add('hidden');
          const newParentId = parentSelect?.value || null;
          try {
            const res = await fetch('/workspace/api/activity-planning/', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                action: 'reorder',
                project_id: projectId,
                task_id: task.id,
                new_sort_order: task.sort_order || 10,
                new_parent_task_id: newParentId,
              }),
            });
            const data = await res.json();
            if (data.success) {
              openDrawer(task.id);
              dispatchActivityMutated();
              setTimeout(() => window.location.reload(), 500);
            } else {
              if (parentError) { parentError.textContent = data.error || 'Failed.'; parentError.classList.remove('hidden'); }
            }
          } catch {
            if (parentError) { parentError.textContent = 'Network error.'; parentError.classList.remove('hidden'); }
          }
        });
      }

      // ─── Add Dependency Form Logic ─────────────────────────────────────
      const depBtn = document.getElementById('drawer-add-dep-btn');
      const depForm = document.getElementById('drawer-add-dep-form');
      const depCancel = document.getElementById('drawer-dep-cancel');
      const depSave = document.getElementById('drawer-dep-save');
      const depPredecessor = document.getElementById('drawer-dep-predecessor');
      const depType = document.getElementById('drawer-dep-type');
      const depError = document.getElementById('drawer-dep-error');

      if (depBtn && depForm) {
        depBtn.addEventListener('click', () => {
          depForm.classList.toggle('hidden');
          if (!depForm.classList.contains('hidden')) {
            const actRows = document.querySelectorAll('#activities-tbody tr[data-task-id]');
            const opts = Array.from(actRows)
              .filter(r => r.dataset.taskId !== task.id)
              .map(r => \`<option value="\${r.dataset.taskId}">\${r.querySelector('td:nth-child(2) .truncate')?.textContent || r.dataset.taskId}</option>\`).join('');
            if (depPredecessor) depPredecessor.innerHTML = '<option value="">Select...</option>' + opts;
          }
        });
        depCancel?.addEventListener('click', () => depForm.classList.add('hidden'));
        depSave?.addEventListener('click', async () => {
          if (depError) depError.classList.add('hidden');
          const predId = depPredecessor?.value;
          if (!predId) {
            if (depError) { depError.textContent = 'Select a predecessor.'; depError.classList.remove('hidden'); }
            return;
          }
          try {
            const res = await fetch('/workspace/api/project-scheduling', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                action: 'add_dependency',
                project_id: projectId,
                predecessor_task_id: predId,
                successor_task_id: task.id,
                dependency_type: depType?.value || 'FS',
              }),
            });
            const data = await res.json();
            if (data.success) {
              openDrawer(task.id);
              dispatchActivityMutated();
            } else {
              if (depError) { depError.textContent = data.error || 'Failed.'; depError.classList.remove('hidden'); }
            }
          } catch {
            if (depError) { depError.textContent = 'Network error.'; depError.classList.remove('hidden'); }
          }
        });
      }

      // ─── Remove Dependency Buttons ─────────────────────────────────────
      drawerBody.querySelectorAll('.remove-dep-btn').forEach(btn => {
        btn.addEventListener('click', async (e) => {
          e.stopPropagation();
          const predId = btn.dataset.depPredecessor;
          const succId = btn.dataset.depSuccessor;
          if (!confirm('Remove this dependency?')) return;
          try {
            const res = await fetch('/workspace/api/project-scheduling', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                action: 'remove_dependency',
                project_id: projectId,
                predecessor_task_id: predId,
                successor_task_id: succId,
              }),
            });
            const data = await res.json();
            if (data.success) {
              openDrawer(task.id);
              dispatchActivityMutated();
            }
          } catch {}
        });
      });
    }

    // ─── Communication Functions (Phase 8.6) ──────────────────────────────

    let commComposerOpen = false;
    let commHistoryOffset = 0;
    let commHistoryTotal = 0;

    async function loadCommHistory(taskId) {
      const container = document.getElementById('drawer-comm-history');
      const loadMoreBtn = document.getElementById('drawer-comm-load-more');
      if (!container) return;

      try {
        const res = await fetch(\`/workspace/api/activity-communications?task_id=\${taskId}&project_id=\${projectId}&limit=5&offset=\${commHistoryOffset}\`);
        const data = await res.json();
        if (!data.success) { container.innerHTML = \`<p class="text-xs text-danger">\${data.error}</p>\`; return; }

        commHistoryTotal = data.data.total;
        const items = data.data.items;

        if (items.length === 0 && commHistoryOffset === 0) {
          container.innerHTML = '<p class="text-xs text-text-muted text-center py-2">No communications yet.</p>';
          return;
        }

        if (commHistoryOffset === 0) container.innerHTML = '';

        for (const item of items) {
          container.insertAdjacentHTML('beforeend', renderCommHistoryCard(item));
        }

        commHistoryOffset += items.length;
        if (loadMoreBtn) {
          loadMoreBtn.classList.toggle('hidden', commHistoryOffset >= commHistoryTotal);
          loadMoreBtn.onclick = () => loadCommHistory(taskId);
        }
      } catch {
        container.innerHTML = '<p class="text-xs text-danger">Failed to load history.</p>';
      }
    }

    function renderCommHistoryCard(item) {
      const typeColors = {
        reminder: 'text-primary', escalation: 'text-danger',
        assignment: 'text-success', reassignment: 'text-warning',
        unassignment: 'text-text-muted', update: 'text-blue-400',
      };
      const statusColors = {
        pending: 'bg-warning/10 text-warning', sent: 'bg-success/10 text-success',
        partial: 'bg-warning/10 text-warning', failed: 'bg-danger/10 text-danger',
      };
      const typeColor = typeColors[item.communication_type] || 'text-text';
      const statusColor = statusColors[item.delivery_status] || 'bg-surface-elevated text-text-muted';
      const typeLabel = item.communication_type.charAt(0).toUpperCase() + item.communication_type.slice(1);
      const sourceLabel = item.communication_source === 'automatic' ? 'AUTO' : 'MANUAL';
      const senderDisplay = item.communication_source === 'automatic' ? 'System' : (item.sent_by_name || 'User');
      const dateDisplay = formatCommDate(item.created_at);
      const msgPreview = item.message.length > 100 ? item.message.slice(0, 100) + '...' : item.message;

      // Recipient summary
      const toRecipients = item.recipients.filter(r => r.recipient_type === 'to').map(r => r.user_name || 'Unknown');
      const ccRecipients = item.recipients.filter(r => r.recipient_type === 'cc').map(r => r.user_name || 'Unknown');
      let recipientHtml = '';
      if (toRecipients.length) recipientHtml += \`<span class="text-text-muted">TO:</span> \${escDrawerHtml(toRecipients.join(', '))}\`;
      if (ccRecipients.length) recipientHtml += \`\${toRecipients.length ? ' · ' : ''}<span class="text-text-muted">CC:</span> \${escDrawerHtml(ccRecipients.join(', '))}\`;

      return \`<div class="p-3 rounded-lg border border-border/50 bg-surface-elevated/30 comm-history-card" data-comm-id="\${item.id}">
        <div class="flex items-center justify-between mb-1">
          <div class="flex items-center gap-2">
            <span class="text-xs font-medium \${typeColor}">\${typeLabel}</span>
            <span class="text-[10px] px-1.5 py-0.5 rounded font-medium bg-surface-elevated text-text-muted">\${sourceLabel}</span>
          </div>
          <span class="text-[10px] px-1.5 py-0.5 rounded font-medium \${statusColor}">\${item.delivery_status.charAt(0).toUpperCase() + item.delivery_status.slice(1)}</span>
        </div>
        <p class="text-xs text-text-muted">Sent by \${escDrawerHtml(senderDisplay)} · \${dateDisplay}</p>
        \${recipientHtml ? \`<p class="text-xs mt-1">\${recipientHtml}</p>\` : ''}
        <p class="text-xs text-text-muted mt-1.5 line-clamp-2 comm-msg-preview">\${escDrawerHtml(msgPreview)}</p>
        \${item.message.length > 100 ? \`<button class="text-[10px] text-primary hover:underline mt-1 comm-expand-msg" data-full-msg="\${escAttr(item.message)}">View full message</button>\` : ''}
      </div>\`;
    }

    function formatCommDate(isoStr) {
      try {
        const d = new Date(isoStr.replace(' ', 'T') + 'Z');
        return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) +
          ' · ' + d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
      } catch { return isoStr; }
    }

    function escDrawerHtml(str) {
      return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    }

    function escAttr(str) {
      return String(str).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    }

    // ─── Communication Composer (Phase 8.6) ─────────────────────────────────

    async function openCommComposer(task, commType) {
      if (commComposerOpen) return;
      commComposerOpen = true;

      // Fetch defaults and recipients in parallel
      let defaultsRes, recipientsRes;
      try {
        [defaultsRes, recipientsRes] = await Promise.all([
          fetch(\`/workspace/api/activity-communications?task_id=\${task.id}&project_id=\${projectId}&defaults=\${commType}\`).then(r => r.json()),
          fetch(\`/workspace/api/activity-communications?task_id=\${task.id}&project_id=\${projectId}&recipients=true\`).then(r => r.json()),
        ]);
      } catch (fetchErr) {
        commComposerOpen = false;
        showDrawerToast('Network error loading composer.', 'error');
        console.error('[CommComposer] Fetch error:', fetchErr);
        return;
      }

      if (!defaultsRes.success || !recipientsRes.success) {
        commComposerOpen = false;
        const errMsg = defaultsRes.error || recipientsRes.error || 'Unknown error';
        showDrawerToast(\`Failed: \${errMsg}\`, 'error');
        console.error('[CommComposer] API error:', { defaults: defaultsRes, recipients: recipientsRes });
        return;
      }

      const defaults = defaultsRes.data;
      const availableRecipients = recipientsRes.data;

      // Check permission
      if (!defaults.can_send) {
        commComposerOpen = false;
        showDrawerToast(\`Insufficient permissions to send \${commType}.\`, 'error');
        return;
      }

      renderComposerModal(task, commType, defaults, availableRecipients);
    }

    function renderComposerModal(task, commType, defaults, availableRecipients) {
      const isEscalation = commType === 'escalation';
      const titleText = isEscalation ? 'Escalate Activity' : 'Send Reminder';
      const btnText = isEscalation ? 'Send Escalation' : 'Send Reminder';
      const btnColor = isEscalation ? 'bg-danger hover:bg-danger/90' : 'bg-primary hover:bg-primary-hover';

      // Resolve default recipient names
      const getRecipientName = (userId) => {
        const r = availableRecipients.find(a => a.user_id === userId);
        return r ? r.name : userId.slice(0, 8);
      };

      const toChips = defaults.default_to.map(id => ({ id, name: getRecipientName(id) }));
      const ccChips = defaults.default_cc.map(id => ({ id, name: getRecipientName(id) }));

      const modal = document.createElement('div');
      modal.id = 'comm-composer-modal';
      modal.className = 'fixed inset-0 z-[60] flex items-center justify-center p-4';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-label', titleText);

      modal.innerHTML = \`
        <div class="fixed inset-0 bg-black/60 backdrop-blur-sm" id="comm-composer-backdrop"></div>
        <div class="relative bg-surface-card border border-border rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
          <div class="px-5 py-4 border-b border-border flex items-center justify-between">
            <h3 class="text-sm font-semibold">\${titleText}</h3>
            <button id="comm-composer-close" class="text-text-muted hover:text-text p-1 rounded-lg hover:bg-surface-elevated transition-colors" aria-label="Close">
              <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M6 18L18 6M6 6l12 12"/></svg>
            </button>
          </div>
          <div class="px-5 py-4 space-y-4">
            <div>
              <label class="block text-xs font-medium text-text-muted mb-1.5">TO <span class="text-danger">*</span></label>
              <div id="comm-to-chips" class="flex flex-wrap gap-1.5 p-2 min-h-[36px] border border-border rounded-lg bg-surface-elevated/50">
                \${toChips.map(c => chipHtml(c.id, c.name, 'to')).join('')}
              </div>
              <button id="comm-to-add" class="text-xs text-primary hover:underline mt-1.5 inline-flex items-center gap-1">+ Add More</button>
            </div>
            <div>
              <label class="block text-xs font-medium text-text-muted mb-1.5">CC</label>
              <div id="comm-cc-chips" class="flex flex-wrap gap-1.5 p-2 min-h-[36px] border border-border rounded-lg bg-surface-elevated/50">
                \${ccChips.map(c => chipHtml(c.id, c.name, 'cc')).join('')}
              </div>
              <button id="comm-cc-add" class="text-xs text-primary hover:underline mt-1.5 inline-flex items-center gap-1">+ Add More</button>
            </div>
            <div>
              <label for="comm-subject" class="block text-xs font-medium text-text-muted mb-1.5">Subject <span class="text-danger">*</span></label>
              <input type="text" id="comm-subject" value="\${escAttr(defaults.subject)}" maxlength="200" class="w-full px-3 py-2 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary" />
            </div>
            <div>
              <label for="comm-message" class="block text-xs font-medium text-text-muted mb-1.5">Message <span class="text-danger">*</span></label>
              <textarea id="comm-message" rows="6" maxlength="5000" class="w-full px-3 py-2 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary resize-none">\${escDrawerHtml(defaults.message)}</textarea>
              <p class="text-xs text-text-muted mt-1"><span id="comm-msg-count">0</span>/5000</p>
            </div>
            <div>
              <label class="block text-xs font-medium text-text-muted mb-1.5">Send via</label>
              <div class="flex items-center gap-4">
                <label class="flex items-center gap-2 text-xs cursor-pointer">
                  <input type="checkbox" id="comm-ch-inapp" checked class="rounded border-border text-primary focus:ring-primary" />
                  In-App
                </label>
                <label class="flex items-center gap-2 text-xs cursor-pointer">
                  <input type="checkbox" id="comm-ch-email" checked class="rounded border-border text-primary focus:ring-primary" />
                  Email
                </label>
              </div>
            </div>
            <div id="comm-error" class="hidden text-xs text-danger p-2 rounded-lg bg-danger/5 border border-danger/20"></div>
          </div>
          <div class="px-5 py-4 border-t border-border flex items-center justify-end gap-3">
            <button id="comm-composer-cancel" class="px-4 py-2 text-sm font-medium border border-border rounded-lg hover:bg-surface-elevated transition-colors">Cancel</button>
            <button id="comm-composer-send" class="px-4 py-2 text-sm font-medium text-white rounded-lg transition-colors \${btnColor}">\${btnText}</button>
          </div>
        </div>\`;

      document.body.appendChild(modal);

      // Store state
      const state = {
        taskId: task.id,
        commType,
        toRecipients: new Set(defaults.default_to),
        ccRecipients: new Set(defaults.default_cc.filter(id => !defaults.default_to.includes(id))),
        availableRecipients,
        sending: false,
      };

      // Bind events
      bindComposerEvents(modal, state);
    }

    function chipHtml(userId, name, type) {
      return \`<span class="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium \${type === 'to' ? 'bg-primary/10 text-primary' : 'bg-surface-elevated text-text'} comm-chip" data-user-id="\${userId}" data-chip-type="\${type}">
        \${escDrawerHtml(name)}
        <button class="ml-0.5 text-current opacity-60 hover:opacity-100 comm-chip-remove" aria-label="Remove \${escAttr(name)}">&times;</button>
      </span>\`;
    }

    function bindComposerEvents(modal, state) {
      const closeBtn = modal.querySelector('#comm-composer-close');
      const cancelBtn = modal.querySelector('#comm-composer-cancel');
      const backdrop = modal.querySelector('#comm-composer-backdrop');
      const sendBtn = modal.querySelector('#comm-composer-send');
      const msgField = modal.querySelector('#comm-message');
      const msgCount = modal.querySelector('#comm-msg-count');

      const closeComposer = () => { modal.remove(); commComposerOpen = false; };

      closeBtn?.addEventListener('click', closeComposer);
      cancelBtn?.addEventListener('click', closeComposer);
      backdrop?.addEventListener('click', closeComposer);
      document.addEventListener('keydown', function escHandler(e) {
        if (e.key === 'Escape' && commComposerOpen) { closeComposer(); document.removeEventListener('keydown', escHandler); }
      });

      // Message char count
      if (msgField && msgCount) {
        msgCount.textContent = msgField.value.length;
        msgField.addEventListener('input', () => { msgCount.textContent = msgField.value.length; });
      }

      // Chip removal
      modal.addEventListener('click', (e) => {
        const removeBtn = e.target.closest('.comm-chip-remove');
        if (!removeBtn) return;
        const chip = removeBtn.closest('.comm-chip');
        if (!chip) return;
        const userId = chip.dataset.userId;
        const chipType = chip.dataset.chipType;
        if (chipType === 'to') state.toRecipients.delete(userId);
        else state.ccRecipients.delete(userId);
        chip.remove();
      });

      // Add More buttons
      modal.querySelector('#comm-to-add')?.addEventListener('click', () => showRecipientPicker(modal, state, 'to'));
      modal.querySelector('#comm-cc-add')?.addEventListener('click', () => showRecipientPicker(modal, state, 'cc'));

      // Send button
      sendBtn?.addEventListener('click', () => handleComposerSend(modal, state));
    }

    function showRecipientPicker(modal, state, targetType) {
      // Remove existing picker if open
      modal.querySelector('#comm-recipient-picker')?.remove();

      const usedIds = new Set([...state.toRecipients, ...state.ccRecipients]);
      const available = state.availableRecipients.filter(r => !usedIds.has(r.user_id));

      if (available.length === 0) {
        showDrawerToast('No more recipients available.', 'info');
        return;
      }

      const picker = document.createElement('div');
      picker.id = 'comm-recipient-picker';
      picker.className = 'absolute inset-x-5 bg-surface-card border border-border rounded-lg shadow-xl z-10 max-h-48 overflow-y-auto p-2';

      picker.innerHTML = \`
        <input type="text" placeholder="Search..." class="w-full px-2.5 py-1.5 text-xs bg-surface-elevated border border-border rounded-lg mb-2 focus:outline-none focus:ring-1 focus:ring-primary" id="comm-picker-search" />
        <div id="comm-picker-list">
          \${available.map(r => \`
            <button class="w-full text-left px-3 py-2 text-xs rounded-lg hover:bg-surface-elevated transition-colors comm-picker-item flex items-center justify-between" data-user-id="\${r.user_id}">
              <div>
                <p class="font-medium text-text">\${escDrawerHtml(r.name)}</p>
                <p class="text-text-muted">\${escDrawerHtml(r.role || '')}\${r.email ? ' · ' + escDrawerHtml(r.email) : ''}\${!r.has_valid_email ? ' <span class="text-warning">(No email)</span>' : ''}</p>
              </div>
            </button>
          \`).join('')}
        </div>\`;

      // Insert relative to the target field
      const targetContainer = modal.querySelector(targetType === 'to' ? '#comm-to-chips' : '#comm-cc-chips');
      targetContainer?.parentNode?.style && (targetContainer.parentNode.style.position = 'relative');
      targetContainer?.parentNode?.appendChild(picker);

      // Search filter
      const searchInput = picker.querySelector('#comm-picker-search');
      searchInput?.focus();
      searchInput?.addEventListener('input', () => {
        const q = searchInput.value.toLowerCase();
        picker.querySelectorAll('.comm-picker-item').forEach(item => {
          const text = item.textContent.toLowerCase();
          item.style.display = text.includes(q) ? '' : 'none';
        });
      });

      // Item click
      picker.querySelectorAll('.comm-picker-item').forEach(item => {
        item.addEventListener('click', () => {
          const userId = item.dataset.userId;
          const recipient = state.availableRecipients.find(r => r.user_id === userId);
          if (!recipient) return;

          // Add to state
          if (targetType === 'to') state.toRecipients.add(userId);
          else state.ccRecipients.add(userId);

          // Add chip
          const chipsContainer = modal.querySelector(targetType === 'to' ? '#comm-to-chips' : '#comm-cc-chips');
          chipsContainer?.insertAdjacentHTML('beforeend', chipHtml(userId, recipient.name, targetType));

          picker.remove();
        });
      });

      // Close picker on outside click
      setTimeout(() => {
        document.addEventListener('click', function pickerClose(e) {
          if (!picker.contains(e.target) && e.target !== modal.querySelector(targetType === 'to' ? '#comm-to-add' : '#comm-cc-add')) {
            picker.remove();
            document.removeEventListener('click', pickerClose);
          }
        });
      }, 100);
    }

    async function handleComposerSend(modal, state) {
      if (state.sending) return;
      const errorDiv = modal.querySelector('#comm-error');
      const sendBtn = modal.querySelector('#comm-composer-send');

      // Validate
      if (state.toRecipients.size === 0) {
        errorDiv.textContent = 'At least one TO recipient is required.';
        errorDiv.classList.remove('hidden');
        return;
      }

      const subject = modal.querySelector('#comm-subject')?.value?.trim();
      const message = modal.querySelector('#comm-message')?.value?.trim();
      const sendInApp = modal.querySelector('#comm-ch-inapp')?.checked;
      const sendEmail = modal.querySelector('#comm-ch-email')?.checked;

      if (!subject) { errorDiv.textContent = 'Subject is required.'; errorDiv.classList.remove('hidden'); return; }
      if (!message) { errorDiv.textContent = 'Message is required.'; errorDiv.classList.remove('hidden'); return; }
      if (!sendInApp && !sendEmail) { errorDiv.textContent = 'At least one delivery channel must be selected.'; errorDiv.classList.remove('hidden'); return; }

      errorDiv?.classList.add('hidden');
      state.sending = true;
      sendBtn.disabled = true;
      sendBtn.textContent = 'Sending...';

      // Generate request_id once per send attempt. Reused on network retry.
      // After success, discarded (next intentional send gets a new UUID).
      if (!state.pendingRequestId) {
        state.pendingRequestId = crypto.randomUUID();
      }

      try {
        const res = await fetch('/workspace/api/activity-communications', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'send_communication',
            project_id: projectId,
            task_id: state.taskId,
            communication_type: state.commType,
            to_recipients: [...state.toRecipients],
            cc_recipients: [...state.ccRecipients],
            subject,
            message,
            send_in_app: sendInApp,
            send_email: sendEmail,
            request_id: state.pendingRequestId,
          }),
        });

        const data = await res.json();
        if (data.success) {
          state.pendingRequestId = null; // Discard after success
          modal.remove();
          commComposerOpen = false;
          showDrawerToast(\`\${state.commType === 'escalation' ? 'Escalation' : 'Reminder'} sent successfully.\`, 'success');
          // Refresh communication history
          commHistoryOffset = 0;
          loadCommHistory(state.taskId);
        } else {
          state.pendingRequestId = null; // Discard on server rejection (validation error)
          errorDiv.textContent = data.error || 'Failed to send.';
          errorDiv.classList.remove('hidden');
        }
      } catch {
        errorDiv.textContent = 'Network error. Your message has been preserved.';
        errorDiv.classList.remove('hidden');
      } finally {
        state.sending = false;
        sendBtn.disabled = false;
        sendBtn.textContent = state.commType === 'escalation' ? 'Send Escalation' : 'Send Reminder';
      }
    }

    function showDrawerToast(message, type) {
      const toast = document.createElement('div');
      toast.className = \`fixed bottom-4 right-4 z-[70] px-4 py-3 rounded-lg shadow-lg text-sm font-medium transition-all \${type === 'success' ? 'bg-success text-white' : type === 'error' ? 'bg-danger text-white' : 'bg-surface-card border border-border text-text'}\`;
      toast.textContent = message;
      document.body.appendChild(toast);
      setTimeout(() => { toast.style.opacity = '0'; setTimeout(() => toast.remove(), 300); }, 3000);
    }

    // ─── Expose openActivityDrawer for external use ─────────────────────────
    window.openActivityDrawer = openDrawer;

    // ─── Execution Action Handler with Confirmations ────────────────────────
    async function handleExecutionAction(task, action) {
      const statusMap = { start: 'in_progress', complete: 'completed', block: 'blocked', skip: 'skipped', resume: 'in_progress', reopen: 'in_progress', reset: 'not_started', unskip: 'not_started', submit: 'submitted', withdraw: 'in_progress' };
      const newStatus = statusMap[action];
      if (!newStatus) return;

      // Confirmation for destructive/significant transitions
      const confirmActions = ['complete', 'reopen', 'skip', 'submit', 'withdraw'];
      if (confirmActions.includes(action)) {
        const msgs = {
          complete: \`Mark "\${task.task_name}" as completed?\`,
          reopen: \`Reopen "\${task.task_name}"? This will clear the actual finish date.\`,
          skip: \`Skip "\${task.task_name}"? This activity will not be executed.\`,
          submit: \`Submit "\${task.task_name}"\${task.requires_approval ? ' for approval' : ' for completion'}?\`,
          withdraw: \`Withdraw submission for "\${task.task_name}"? This will return it to In Progress.\`,
        };
        if (!confirm(msgs[action])) return;
      }

      await executeStatusChange(task.id, newStatus);
    }

    // ─── Execute Status Change API Call ─────────────────────────────────────
    async function executeStatusChange(taskId, newStatus) {
      const errDiv = document.getElementById('drawer-exec-error');
      if (errDiv) errDiv.classList.add('hidden');

      // Disable buttons during request
      drawerBody.querySelectorAll('.exec-btn').forEach(b => { b.disabled = true; b.classList.add('opacity-60'); });

      try {
        const res = await fetch('/workspace/api/project-activities', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'update_status', task_id: taskId, new_status: newStatus }),
        });
        const data = await res.json();

        if (!data.success) {
          // Structured dependency error
          if (data.code === 'DEPENDENCY_BLOCKED' && data.blocking_predecessors) {
            const predList = data.blocking_predecessors.map(p => \`<div class="flex items-center gap-2 mt-1"><span class="font-mono text-xs">\${p.task_code}</span><span class="text-xs">\${p.task_name}</span><span class="text-xs text-text-muted ml-auto">\${p.status.replace(/_/g,' ')}</span></div>\`).join('');
            if (errDiv) { errDiv.innerHTML = \`<p class="font-medium">\${data.error}</p><div class="mt-2 space-y-0.5">\${predList}</div>\`; errDiv.classList.remove('hidden'); }
          } else {
            if (errDiv) { errDiv.textContent = data.error || 'Operation failed'; errDiv.classList.remove('hidden'); }
          }
          drawerBody.querySelectorAll('.exec-btn').forEach(b => { b.disabled = false; b.classList.remove('opacity-60'); });
          return;
        }

        // Success: re-fetch detail and refresh drawer + row
        await refreshDrawerAndRow(taskId);
      } catch (e) {
        if (errDiv) { errDiv.textContent = 'Network error. Please try again.'; errDiv.classList.remove('hidden'); }
        drawerBody.querySelectorAll('.exec-btn').forEach(b => { b.disabled = false; b.classList.remove('opacity-60'); });
      }
    }

    // ─── Execute Progress Update API Call ────────────────────────────────────
    async function executeProgressUpdate(taskId, progress) {
      const errDiv = document.getElementById('drawer-exec-error');
      if (errDiv) errDiv.classList.add('hidden');

      const saveBtn = document.getElementById('drawer-progress-save');
      if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = '...'; }

      try {
        const res = await fetch('/workspace/api/project-activities', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'update_progress', task_id: taskId, progress_percentage: progress }),
        });
        const data = await res.json();

        if (!data.success) {
          if (data.code === 'DEPENDENCY_BLOCKED' && data.blocking_predecessors) {
            const predList = data.blocking_predecessors.map(p => \`\${p.task_name} (\${p.status.replace(/_/g,' ')})\`).join(', ');
            if (errDiv) { errDiv.textContent = \`\${data.error}\`; errDiv.classList.remove('hidden'); }
          } else {
            if (errDiv) { errDiv.textContent = data.error || 'Progress update failed'; errDiv.classList.remove('hidden'); }
          }
          if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = 'Update'; }
          return;
        }

        await refreshDrawerAndRow(taskId);
      } catch (e) {
        if (errDiv) { errDiv.textContent = 'Network error.'; errDiv.classList.remove('hidden'); }
        if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = 'Update'; }
      }
    }

    // ─── Refresh Drawer Content + Activity Row after mutation ────────────────
    async function refreshDrawerAndRow(taskId) {
      // Re-fetch activity detail + evidence/approval data
      // Phase 10.6: Merged approval calls (3 API calls instead of 4)
      try {
        const [activityRes, evidenceRes, approvalRes] = await Promise.all([
          fetch(\`/workspace/api/project-activities?task_id=\${taskId}\`).then(r => r.json()),
          fetch(\`/workspace/api/activity-evidence?task_id=\${taskId}\`).then(r => r.json()),
          fetch(\`/workspace/api/activity-approvals?task_id=\${taskId}&include_can_approve=true\`).then(r => r.json()),
        ]);
        if (activityRes.success) {
          const detail = activityRes.data;
          detail._evidenceData = evidenceRes.success ? evidenceRes.data : null;
          detail._approvalData = approvalRes.success ? approvalRes.data : null;
          detail._canApprove = approvalRes.success ? approvalRes.data.can_approve : false;
          detail.task._evidenceData = detail._evidenceData;
          renderDrawerContent(detail);
        }
      } catch {}

      // Refresh the corresponding row in the grid (lightweight)
      refreshActivityRow(taskId);

      // Refresh project-level progress KPIs
      refreshProjectKPIs();
    }

    function refreshActivityRow(taskId) {
      const row = document.querySelector(\`.activity-row[data-task-id="\${taskId}"]\`);
      if (!row || !currentDrawerDetail) return;
      const task = currentDrawerDetail.task;
      // Update status badge in the row
      row.dataset.status = task.status;
      row.dataset.priority = task.priority;
      const statusCell = row.querySelector('td:nth-child(3) span');
      if (statusCell) {
        statusCell.textContent = task.status.replace(/_/g, ' ').replace(/\\b\\w/g, c => c.toUpperCase());
        statusCell.className = \`text-xs px-2 py-0.5 rounded-full font-medium whitespace-nowrap \${statusColorClass(task.status)}\`;
      }
      // Update progress
      const progressBar = row.querySelector('td:nth-child(4) .bg-primary');
      const progressText = row.querySelector('td:nth-child(4) span');
      if (progressBar) progressBar.style.width = task.progress_percentage + '%';
      if (progressText) progressText.textContent = task.progress_percentage + '%';
    }

    function refreshProjectKPIs() {
      // Lightweight: fetch summary and update KPI cards on overview tab
      fetch(\`/workspace/api/project-activities?project_id=\${projectId}&summary=true\`)
        .then(r => r.json())
        .then(res => {
          if (!res.success) return;
          // Could update KPI cards here; for now rely on full drawer refresh
        }).catch(() => {});
    }

    function statusColorClass(status) {
      switch(status) {
        case 'completed': return 'bg-success/10 text-success';
        case 'in_progress': return 'bg-blue-500/10 text-blue-400';
        case 'submitted': return 'bg-amber-500/10 text-amber-400';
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


    // ═══════════════════════════════════════════════════════════════════════════
    // DOCUMENT DRAWER
    // ═══════════════════════════════════════════════════════════════════════════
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

    docUploadBtn?.addEventListener('click', () => {
      if (docUploadForm) docUploadForm.classList.toggle('hidden');
    });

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

      docDrawerBody.querySelectorAll('.doc-action-btn').forEach(btn => {
        btn.addEventListener('click', (e) => { e.stopPropagation(); handleDocAction(btn.dataset.action, btn.dataset.docId, btn.dataset.docName); });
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
      } else if (action === 'download') {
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

    // Document drawer triggers
    document.getElementById('view-project-docs-btn')?.addEventListener('click', () => { openDocDrawer('project', projectId, ''); });
    document.getElementById('upload-project-doc-btn')?.addEventListener('click', () => {
      openDocDrawer('project', projectId, '');
      setTimeout(() => { if (docUploadForm) docUploadForm.classList.remove('hidden'); }, 100);
    });

    document.querySelectorAll('.activity-docs-btn').forEach(btn => {
      btn.addEventListener('click', (e) => { e.stopPropagation(); openDocDrawer('activity', btn.dataset.taskId, btn.dataset.taskName || ''); });
    });

    // Handle document button clicks inside activity drawer (delegated)
    drawerBody?.addEventListener('click', (e) => {
      const btn = e.target.closest('.activity-drawer-docs-btn');
      if (btn) { closeDrawer(); setTimeout(() => openDocDrawer('activity', btn.dataset.taskId, btn.dataset.taskName || ''), 200); }
      const uploadBtn = e.target.closest('#drawer-upload-doc-btn');
      if (uploadBtn) {
        const fileInput = document.getElementById('drawer-inline-file-input');
        if (fileInput) fileInput.click();
      }
    });


    // ═══════════════════════════════════════════════════════════════════════════
    // GANTT CHART — Unified scroll architecture
    // ONE vertical scroll (the container), ONE horizontal scroll (the container).
    // Activity labels are sticky-left, timescale is sticky-top.
    // Each row contains both the label and bar from the same activity record.
    // ═══════════════════════════════════════════════════════════════════════════
    (function initGanttChart() {
      const ganttRows = document.querySelectorAll('.gantt-row');
      const timescale = document.getElementById('gantt-timescale');
      const todayMarker = document.getElementById('gantt-today-marker');
      const ganttBody = document.getElementById('gantt-body');
      const ganttContainer = document.getElementById('gantt-container');

      if (!ganttRows.length || !timescale || !ganttBody || !ganttContainer) return;

      let minDate = null, maxDate = null;
      ganttRows.forEach(row => {
        const start = row.dataset.start;
        const finish = row.dataset.finish;
        if (start && (!minDate || start < minDate)) minDate = start;
        if (finish && (!maxDate || finish > maxDate)) maxDate = finish;
      });

      if (!minDate || !maxDate) return;

      const msStart = new Date(minDate).getTime() - 7 * 86400000;
      const msEnd = new Date(maxDate).getTime() + 7 * 86400000;
      const totalMs = msEnd - msStart;

      const zoomLevels = ['Day', 'Week', 'Month'];
      let zoomIndex = 1;
      const dayWidths = [32, 12, 4];

      function render() {
        const dayWidth = dayWidths[zoomIndex];
        const totalDays = Math.ceil(totalMs / 86400000);
        const totalWidth = totalDays * dayWidth;

        // ─── Timescale header ──────────────────────────────────────────────
        let tsHtml = '';
        if (zoomIndex === 0) {
          for (let i = 0; i < totalDays && i < 365; i++) {
            const d = new Date(msStart + i * 86400000);
            const isWeekend = d.getDay() === 0 || d.getDay() === 6;
            const label = d.getDate() === 1 || i === 0 ? d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : d.getDate();
            tsHtml += \`<div class="inline-flex items-center justify-center text-[9px] \${isWeekend ? 'text-text-muted/50 bg-surface-elevated/30' : 'text-text-muted'} border-r border-border/20" style="width:\${dayWidth}px;height:32px;">\${label}</div>\`;
          }
        } else if (zoomIndex === 1) {
          for (let i = 0; i < totalDays; i += 7) {
            const d = new Date(msStart + i * 86400000);
            const w = Math.min(7, totalDays - i) * dayWidth;
            const label = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
            tsHtml += \`<div class="inline-flex items-center justify-center text-[9px] text-text-muted border-r border-border/30" style="width:\${w}px;height:32px;">\${label}</div>\`;
          }
        } else {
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
        timescale.style.width = \`\${totalWidth}px\`;

        // ─── Render bars inside each row's .gantt-bar-cell ─────────────────
        ganttRows.forEach(row => {
          const barCell = row.querySelector('.gantt-bar-cell');
          if (!barCell) return;

          // Set the bar cell width to match the timescale
          barCell.style.width = \`\${totalWidth}px\`;

          const start = new Date(row.dataset.start).getTime();
          const finish = new Date(row.dataset.finish).getTime();
          const isCrit = row.dataset.critical === '1';
          const isMilestone = row.dataset.milestone === '1';
          const status = row.dataset.status;
          const progress = parseInt(row.dataset.progress || '0', 10);
          const float = parseInt(row.dataset.float || '0', 10);
          const constraintType = row.dataset.constraintType || 'none';
          const constraintDate = row.dataset.constraintDate || '';
          const scheduleMode = row.dataset.scheduleMode || 'auto';
          const conflictStatus = row.dataset.conflictStatus || 'none';
          const conflictDetails = row.dataset.conflictDetails || '';

          const leftPx = Math.round(((start - msStart) / 86400000) * dayWidth);
          const widthPx = Math.max(isMilestone ? 8 : 6, Math.round(((finish - start) / 86400000) * dayWidth));

          let barColor = 'bg-primary/70';
          if (status === 'completed') barColor = 'bg-success/70';
          else if (isCrit) barColor = 'bg-danger/70';
          else if (status === 'blocked') barColor = 'bg-text-muted/50';

          // Manual mode: add dashed border to distinguish from auto
          const manualStyle = scheduleMode === 'manual' ? 'border border-dashed border-amber-400/60' : '';

          let rowHtml = '';

          if (isMilestone) {
            rowHtml = \`<div class="absolute top-1/2 -translate-y-1/2" style="left:\${leftPx}px;"><span class="text-xs \${isCrit ? 'text-danger' : 'text-primary'}">◆</span></div>\`;
          } else {
            const progressWidth = Math.round(widthPx * progress / 100);
            // Build title with baseline variance info
            let barTitle = \`\${row.dataset.start} → \${row.dataset.finish} | Float: \${float}d\${scheduleMode === 'manual' ? ' | Manual' : ''}\${constraintType !== 'none' ? ' | ' + constraintType : ''}\`;
            if (row.dataset.baselineStart && row.dataset.baselineFinish) {
              const bsMs = new Date(row.dataset.baselineStart).getTime();
              const bfMs = new Date(row.dataset.baselineFinish).getTime();
              const sv = Math.round((start - bsMs) / 86400000);
              const fv = Math.round((finish - bfMs) / 86400000);
              if (sv === 0 && fv === 0) barTitle += ' | On baseline';
              else barTitle += \` | Variance: Start \${sv > 0 ? '+' : ''}\${sv}d, Finish \${fv > 0 ? '+' : ''}\${fv}d\`;
            }
            rowHtml = \`
              <div class="absolute top-1/2 -translate-y-1/2 h-4 rounded-sm \${barColor} \${manualStyle} opacity-90 gantt-bar" style="left:\${leftPx}px;width:\${widthPx}px;" title="\${barTitle}">
                \${progress > 0 ? \`<div class="absolute left-0 top-0 bottom-0 bg-white/20 rounded-l-sm" style="width:\${progressWidth}px;"></div>\` : ''}
              </div>
            \`;
          }

          // ─── Constraint Marker ───────────────────────────────────────────
          if (constraintType !== 'none' && constraintDate) {
            const cDateMs = new Date(constraintDate).getTime();
            if (cDateMs >= msStart && cDateMs <= msEnd) {
              const cLeftPx = Math.round(((cDateMs - msStart) / 86400000) * dayWidth);
              // Constraint type determines marker symbol and color
              let markerSymbol = '◇';
              let markerColor = 'text-purple-400';
              let markerLabel = constraintType + ' constraint';
              switch (constraintType) {
                case 'MSO': markerSymbol = '▸'; markerLabel = 'Must Start On'; break;
                case 'MFO': markerSymbol = '◂'; markerLabel = 'Must Finish On'; break;
                case 'SNET': markerSymbol = '▹'; markerLabel = 'Start No Earlier Than'; break;
                case 'FNLT': markerSymbol = '◃'; markerLabel = 'Finish No Later Than'; break;
              }
              rowHtml += \`<div class="absolute top-0 bottom-0 flex items-center gantt-constraint-marker" style="left:\${cLeftPx}px;" role="img" aria-label="\${markerLabel}: \${constraintDate}" tabindex="0" data-constraint-type="\${constraintType}" data-constraint-date="\${constraintDate}" data-task-id="\${row.dataset.taskId}"><span class="\${markerColor} text-[10px] cursor-pointer drop-shadow-sm" title="\${markerLabel}: \${constraintDate}">\${markerSymbol}</span></div>\`;
            }
          }

          // ─── Conflict Indicator (on the bar) ─────────────────────────────
          if (conflictStatus === 'conflict') {
            rowHtml += \`<div class="absolute top-0 right-0 gantt-conflict-indicator" style="left:\${leftPx + widthPx + 2}px; top: 50%; transform: translateY(-50%);" role="img" aria-label="Scheduling conflict" tabindex="0" data-task-id="\${row.dataset.taskId}"><span class="text-danger text-[10px] cursor-pointer" title="Scheduling conflict">▲</span></div>\`;
          } else if (conflictStatus === 'warning') {
            rowHtml += \`<div class="absolute top-0 right-0 gantt-conflict-indicator" style="left:\${leftPx + widthPx + 2}px; top: 50%; transform: translateY(-50%);" role="img" aria-label="Scheduling warning" tabindex="0" data-task-id="\${row.dataset.taskId}"><span class="text-warning text-[10px] cursor-pointer" title="Scheduling warning">△</span></div>\`;
          }

          // ─── Manual Mode Indicator (small icon after bar) ────────────────
          if (scheduleMode === 'manual') {
            const mLeftPx = conflictStatus !== 'none' ? leftPx + widthPx + 14 : leftPx + widthPx + 2;
            rowHtml += \`<div class="absolute" style="left:\${mLeftPx}px; top: 50%; transform: translateY(-50%);" role="img" aria-label="Manual schedule"><span class="text-amber-400 text-[9px]" title="Manual schedule">⊙</span></div>\`;
          }

          // ─── Baseline Bar (Phase 11.3C-3) ────────────────────────────────
          if (showBaseline && row.dataset.baselineStart && row.dataset.baselineFinish) {
            const bStart = new Date(row.dataset.baselineStart).getTime();
            const bFinish = new Date(row.dataset.baselineFinish).getTime();
            if (!isNaN(bStart) && !isNaN(bFinish)) {
              const bLeftPx = Math.round(((bStart - msStart) / 86400000) * dayWidth);
              const bWidthPx = Math.max(4, Math.round(((bFinish - bStart) / 86400000) * dayWidth));
              const startVar = Math.round((start - bStart) / 86400000);
              const finishVar = Math.round((finish - bFinish) / 86400000);
              let varTitle = 'On baseline';
              if (startVar !== 0 || finishVar !== 0) {
                varTitle = \`Start: \${startVar > 0 ? '+' : ''}\${startVar}d | Finish: \${finishVar > 0 ? '+' : ''}\${finishVar}d\`;
              }
              rowHtml += \`<div class="absolute h-1.5 rounded-full bg-text-muted/30 gantt-baseline-bar" style="left:\${bLeftPx}px;width:\${bWidthPx}px;top:80%;" role="img" aria-label="Baseline: \${row.dataset.baselineStart} → \${row.dataset.baselineFinish}. Variance: \${varTitle}" title="Baseline: \${row.dataset.baselineStart} → \${row.dataset.baselineFinish} | \${varTitle}" tabindex="0"></div>\`;
            }
          } else if (showBaseline && !row.dataset.baselineStart && !isMilestone) {
            // Activity not in baseline — show indicator
            const nibLeftPx = leftPx + widthPx + 2;
            rowHtml += \`<div class="absolute text-[8px] text-text-muted/60 italic" style="left:\${nibLeftPx}px; top: 80%;" title="Not in baseline">⊘</div>\`;
          }

          barCell.innerHTML = rowHtml;
        });

        // ─── Today marker (offset by label column width) ───────────────────
        const today = new Date().getTime();
        if (today >= msStart && today <= msEnd) {
          const todayLeft = Math.round(((today - msStart) / 86400000) * dayWidth) + 200; // offset by label column
          todayMarker.style.left = \`\${todayLeft}px\`;
          todayMarker.classList.remove('hidden');
        } else {
          todayMarker.classList.add('hidden');
        }

        // Set the body min-width so horizontal scroll covers the full timeline
        ganttBody.style.minWidth = \`\${totalWidth + 200}px\`;
        // Also set the header row to match
        const headerRow = document.getElementById('gantt-header-row');
        if (headerRow) headerRow.style.minWidth = \`\${totalWidth + 200}px\`;

        const zoomLabel = document.getElementById('gantt-zoom-label');
        if (zoomLabel) zoomLabel.textContent = zoomLevels[zoomIndex];
      }

      let criticalHighlight = false;
      let showBaseline = true; // Default: show baseline if available

      // ─── Dependency data (server-injected) ─────────────────────────────────
      const ganttDependencies = JSON.parse(document.getElementById('gantt-deps-data')?.textContent || '[]');

      function renderDependencies() {
        const svg = document.getElementById('gantt-dependencies-svg');
        if (!svg || !ganttDependencies.length) return;
        svg.innerHTML = '';

        const dayWidth = dayWidths[zoomIndex];
        const rowHeight = 28; // h-7 = 28px
        const labelOffset = 200; // width of the sticky label column
        const totalDays = Math.ceil(totalMs / 86400000);
        const totalWidth = totalDays * dayWidth;

        // Set explicit SVG dimensions so it covers the full gantt area
        const svgWidth = totalWidth + labelOffset;
        const svgHeight = ganttRows.length * rowHeight;
        svg.setAttribute('width', svgWidth);
        svg.setAttribute('height', svgHeight);
        svg.style.width = svgWidth + 'px';
        svg.style.height = svgHeight + 'px';

        // Build a map of task_id → row index and bar positions (offset by label column)
        const rowMap = {};
        ganttRows.forEach((row, idx) => {
          const taskId = row.dataset.taskId;
          const start = new Date(row.dataset.start).getTime();
          const finish = new Date(row.dataset.finish).getTime();
          const leftPx = labelOffset + Math.round(((start - msStart) / 86400000) * dayWidth);
          const widthPx = Math.max(4, Math.round(((finish - start) / 86400000) * dayWidth));
          rowMap[taskId] = { idx, left: leftPx, right: leftPx + widthPx, midY: idx * rowHeight + rowHeight / 2 };
        });

        // Draw dependency arrows (FS = Finish-to-Start)
        ganttDependencies.forEach(dep => {
          const pred = rowMap[dep.predecessor_task_id];
          const succ = rowMap[dep.successor_task_id];
          if (!pred || !succ) return;

          const startX = pred.right + 2;
          const startY = pred.midY;
          const endX = succ.left - 2;
          const endY = succ.midY;

          // Create path: horizontal from predecessor end, vertical to successor row, horizontal to successor start
          const midX = startX + 8;
          let pathD;
          if (endX > startX + 16) {
            // Simple right-angle connector
            pathD = \`M \${startX} \${startY} H \${midX} V \${endY} H \${endX}\`;
          } else {
            // Predecessor ends after successor starts — route around
            const detourX = Math.max(startX + 12, endX + 12);
            const detourY = Math.max(startY, endY) + rowHeight * 0.4;
            pathD = \`M \${startX} \${startY} H \${detourX} V \${detourY} H \${endX - 8} V \${endY} H \${endX}\`;
          }

          const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          path.setAttribute('d', pathD);
          path.setAttribute('fill', 'none');
          path.setAttribute('stroke', 'rgba(148, 163, 184, 0.6)');
          path.setAttribute('stroke-width', '1.5');
          path.setAttribute('stroke-dasharray', '4 2');
          path.setAttribute('marker-end', 'url(#arrow)');
          svg.appendChild(path);
        });

        // Add arrowhead marker definition if not already present
        if (!svg.querySelector('defs')) {
          const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
          defs.innerHTML = \`<marker id="arrow" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M 0 0 L 6 3 L 0 6 z" fill="rgba(148, 163, 184, 0.8)"/></marker>\`;
          svg.insertBefore(defs, svg.firstChild);
        }
      }

      try { render(); } catch(e) { console.error('Gantt render error:', e); }
      try { renderDependencies(); } catch(e) { console.error('Gantt deps render error:', e); }

      document.getElementById('gantt-zoom-in')?.addEventListener('click', () => { if (zoomIndex > 0) { zoomIndex--; render(); renderDependencies(); } });
      document.getElementById('gantt-zoom-out')?.addEventListener('click', () => { if (zoomIndex < zoomLevels.length - 1) { zoomIndex++; render(); renderDependencies(); } });

      document.getElementById('gantt-goto-today')?.addEventListener('click', () => {
        const today = new Date().getTime();
        const dayWidth = dayWidths[zoomIndex];
        const todayLeft = Math.round(((today - msStart) / 86400000) * dayWidth);
        if (ganttContainer) ganttContainer.scrollLeft = Math.max(0, todayLeft - 200);
      });
      document.getElementById('gantt-toggle-critical')?.addEventListener('click', () => {
        criticalHighlight = !criticalHighlight;
        ganttRows.forEach(row => {
          if (criticalHighlight && row.dataset.critical !== '1') { row.classList.add('opacity-30'); }
          else { row.classList.remove('opacity-30'); }
        });
      });

      // Baseline toggle
      document.getElementById('gantt-toggle-baseline')?.addEventListener('click', () => {
        showBaseline = !showBaseline;
        const btn = document.getElementById('gantt-toggle-baseline');
        if (btn) btn.classList.toggle('bg-primary/10', showBaseline);
        render();
      });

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
          if (data.success) { window.location.reload(); }
          else { alert(data.error || 'Recalculation failed'); }
        } catch (e) { alert('Request failed'); }
        finally {
          if (btn) { btn.disabled = false; btn.innerHTML = '<svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg> Recalculate'; }
        }
      });

      // ═══════════════════════════════════════════════════════════════════════
      // GANTT CONSTRAINT TOOLTIP / POPOVER (Phase 11.3C-2)
      // ═══════════════════════════════════════════════════════════════════════
      (function initGanttConstraintTooltips() {
        let activeTooltip = null;

        function removeTooltip() {
          if (activeTooltip) { activeTooltip.remove(); activeTooltip = null; }
        }

        function formatTooltipDate(d) {
          if (!d) return '—';
          return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
        }

        function getConstraintLabel(type) {
          switch (type) {
            case 'MSO': return 'Must Start On';
            case 'MFO': return 'Must Finish On';
            case 'SNET': return 'Start No Earlier Than';
            case 'FNLT': return 'Finish No Later Than';
            default: return type;
          }
        }

        function showConstraintTooltip(el, row) {
          removeTooltip();
          const constraintType = row.dataset.constraintType || 'none';
          const constraintDate = row.dataset.constraintDate || '';
          const scheduleMode = row.dataset.scheduleMode || 'auto';
          const conflictStatus = row.dataset.conflictStatus || 'none';
          const plannedStart = row.dataset.start || '';
          const plannedFinish = row.dataset.finish || '';

          let html = \`<div class="gantt-tooltip bg-surface-card border border-border rounded-lg shadow-xl p-3 text-xs max-w-[260px] z-50" role="tooltip">\`;
          html += \`<p class="font-semibold text-text mb-1.5">\${getConstraintLabel(constraintType)}</p>\`;
          html += \`<div class="space-y-1 text-text-muted">\`;
          html += \`<div class="flex justify-between gap-4"><span>Requested:</span><span class="text-text font-medium">\${formatTooltipDate(constraintDate)}</span></div>\`;
          html += \`<div class="flex justify-between gap-4"><span>Planned Start:</span><span class="text-text">\${formatTooltipDate(plannedStart)}</span></div>\`;
          html += \`<div class="flex justify-between gap-4"><span>Planned Finish:</span><span class="text-text">\${formatTooltipDate(plannedFinish)}</span></div>\`;
          html += \`<div class="flex justify-between gap-4"><span>Schedule Mode:</span><span class="text-text">\${scheduleMode === 'manual' ? 'Manual' : 'Auto'}</span></div>\`;
          if (conflictStatus !== 'none') {
            const conflictColor = conflictStatus === 'conflict' ? 'text-danger' : 'text-warning';
            html += \`<div class="flex justify-between gap-4"><span>Status:</span><span class="\${conflictColor} font-medium">\${conflictStatus === 'conflict' ? 'Conflict' : 'Warning'}</span></div>\`;
          } else {
            html += \`<div class="flex justify-between gap-4"><span>Status:</span><span class="text-success">Satisfied</span></div>\`;
          }
          if (scheduleMode === 'manual' && constraintType !== 'none') {
            html += \`<p class="mt-2 text-[11px] text-amber-400 border-t border-border/50 pt-1.5">Manual scheduling is active. The stored constraint does not control the activity while Manual mode is active.</p>\`;
          }
          html += \`</div></div>\`;

          const tooltip = document.createElement('div');
          tooltip.className = 'fixed z-[60] pointer-events-none';
          tooltip.innerHTML = html;
          document.body.appendChild(tooltip);
          activeTooltip = tooltip;
          positionTooltip(tooltip, el);
        }

        function showConflictTooltip(el, row) {
          removeTooltip();
          const constraintType = row.dataset.constraintType || 'none';
          const constraintDate = row.dataset.constraintDate || '';
          const conflictStatus = row.dataset.conflictStatus || 'none';
          const plannedStart = row.dataset.start || '';
          const plannedFinish = row.dataset.finish || '';
          const taskName = row.closest('.gantt-row')?.dataset?.taskId || '';
          let detailsObj = null;
          try {
            const raw = row.dataset.conflictDetails;
            if (raw) detailsObj = JSON.parse(raw);
          } catch {}

          const titleColor = conflictStatus === 'conflict' ? 'text-danger' : 'text-warning';
          const titleLabel = conflictStatus === 'conflict' ? 'Scheduling Conflict' : 'Scheduling Warning';

          let html = \`<div class="gantt-tooltip bg-surface-card border border-border rounded-lg shadow-xl p-3 text-xs max-w-[280px] z-50" role="tooltip">\`;
          html += \`<p class="font-semibold \${titleColor} mb-1.5">\${titleLabel}</p>\`;
          html += \`<div class="space-y-1 text-text-muted">\`;
          if (constraintType !== 'none') {
            html += \`<div class="flex justify-between gap-4"><span>Constraint:</span><span class="text-text">\${getConstraintLabel(constraintType)}</span></div>\`;
            html += \`<div class="flex justify-between gap-4"><span>Requested:</span><span class="text-text font-medium">\${formatTooltipDate(constraintDate)}</span></div>\`;
          }
          html += \`<div class="flex justify-between gap-4"><span>Planned Start:</span><span class="text-text">\${formatTooltipDate(plannedStart)}</span></div>\`;
          html += \`<div class="flex justify-between gap-4"><span>Planned Finish:</span><span class="text-text">\${formatTooltipDate(plannedFinish)}</span></div>\`;
          if (detailsObj) {
            if (detailsObj.violation_days) {
              html += \`<div class="flex justify-between gap-4"><span>Violation:</span><span class="text-danger font-medium">\${detailsObj.violation_days} working days</span></div>\`;
            }
            if (detailsObj.reason || detailsObj.explanation) {
              html += \`<p class="mt-1.5 text-[11px] border-t border-border/50 pt-1.5">\${detailsObj.reason || detailsObj.explanation}</p>\`;
            }
          }
          html += \`</div></div>\`;

          const tooltip = document.createElement('div');
          tooltip.className = 'fixed z-[60] pointer-events-none';
          tooltip.innerHTML = html;
          document.body.appendChild(tooltip);
          activeTooltip = tooltip;
          positionTooltip(tooltip, el);
        }

        function positionTooltip(tooltip, el) {
          const rect = el.getBoundingClientRect();
          const tipRect = tooltip.firstElementChild.getBoundingClientRect();
          let top = rect.bottom + 4;
          let left = rect.left;
          // Prevent overflow right
          if (left + tipRect.width > window.innerWidth - 8) {
            left = window.innerWidth - tipRect.width - 8;
          }
          // Prevent overflow bottom - show above if needed
          if (top + tipRect.height > window.innerHeight - 8) {
            top = rect.top - tipRect.height - 4;
          }
          tooltip.style.top = top + 'px';
          tooltip.style.left = Math.max(4, left) + 'px';
        }

        // Delegated event handlers on the gantt-body (unified container)
        if (ganttBody) {
          ganttBody.addEventListener('mouseenter', (e) => {
            const marker = e.target.closest('.gantt-constraint-marker');
            if (marker) {
              const row = marker.closest('.gantt-row');
              if (row) showConstraintTooltip(marker, row);
              return;
            }
            const conflict = e.target.closest('.gantt-conflict-indicator');
            if (conflict) {
              const row = conflict.closest('.gantt-row');
              if (row) showConflictTooltip(conflict, row);
            }
          }, true);

          ganttBody.addEventListener('mouseleave', (e) => {
            const marker = e.target.closest('.gantt-constraint-marker');
            const conflict = e.target.closest('.gantt-conflict-indicator');
            if (marker || conflict) removeTooltip();
          }, true);

          // Keyboard focus support
          ganttBody.addEventListener('focusin', (e) => {
            const marker = e.target.closest('.gantt-constraint-marker');
            if (marker) {
              const row = marker.closest('.gantt-row');
              if (row) showConstraintTooltip(marker, row);
              return;
            }
            const conflict = e.target.closest('.gantt-conflict-indicator');
            if (conflict) {
              const row = conflict.closest('.gantt-row');
              if (row) showConflictTooltip(conflict, row);
            }
          });

          ganttBody.addEventListener('focusout', (e) => {
            removeTooltip();
          });

          // Click on constraint marker opens activity drawer
          ganttBody.addEventListener('click', (e) => {
            const marker = e.target.closest('.gantt-constraint-marker');
            if (marker) {
              const taskId = marker.dataset.taskId;
              if (taskId && typeof openDrawer === 'function') openDrawer(taskId);
              removeTooltip();
              return;
            }
            const conflict = e.target.closest('.gantt-conflict-indicator');
            if (conflict) {
              const taskId = conflict.dataset.taskId;
              if (taskId && typeof openDrawer === 'function') openDrawer(taskId);
              removeTooltip();
            }
          });
        }

        // Close tooltip on scroll
        ganttContainer?.addEventListener('scroll', removeTooltip);
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape') removeTooltip(); });
      })();
    })();

    // ═══════════════════════════════════════════════════════════════════════════
    // BASELINE CONTROLS (Phase 11.3C-3)
    // ═══════════════════════════════════════════════════════════════════════════
    (function initBaselineControls() {
      const setBtn = document.getElementById('btn-set-baseline');
      const clearBtn = document.getElementById('btn-clear-baseline');
      const feedback = document.getElementById('baseline-feedback');

      function showFeedback(msg, type) {
        if (!feedback) return;
        feedback.textContent = msg;
        feedback.className = \`px-5 py-2 text-xs border-t border-border \${type === 'error' ? 'text-danger bg-danger/5' : type === 'success' ? 'text-success bg-success/5' : 'text-text-muted bg-surface-elevated/50'}\`;
        feedback.style.display = '';
      }

      function hideFeedback() {
        if (feedback) { feedback.style.display = 'none'; feedback.textContent = ''; }
      }

      if (setBtn) {
        setBtn.addEventListener('click', async () => {
          if (!confirm('Set the project schedule baseline? This captures the current planned dates as the approved plan.')) return;
          setBtn.disabled = true;
          setBtn.textContent = 'Setting...';
          hideFeedback();
          try {
            const res = await fetch('/workspace/api/project-scheduling', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'set_baseline', project_id: projectId }),
            });
            const data = await res.json();
            if (data.success) {
              showFeedback(\`Baseline set successfully (\${data.data.activities_baselined} activities).\`, 'success');
              setTimeout(() => window.location.reload(), 1200);
            } else {
              showFeedback(data.error || 'Failed to set baseline.', 'error');
              setBtn.disabled = false;
              setBtn.innerHTML = '<svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg> Set Baseline';
            }
          } catch (e) {
            showFeedback('Request failed. Please try again.', 'error');
            setBtn.disabled = false;
            setBtn.innerHTML = '<svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg> Set Baseline';
          }
        });
      }

      if (clearBtn) {
        clearBtn.addEventListener('click', async () => {
          if (!confirm('Are you sure you want to CLEAR the project baseline? This action is destructive and cannot be undone.')) return;
          if (!confirm('This will permanently remove all baseline data. Confirm again to proceed.')) return;
          clearBtn.disabled = true;
          clearBtn.textContent = 'Clearing...';
          hideFeedback();
          try {
            const res = await fetch('/workspace/api/project-scheduling', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'clear_baseline', project_id: projectId }),
            });
            const data = await res.json();
            if (data.success) {
              showFeedback(\`Baseline cleared (\${data.data.activities_cleared} activities).\`, 'success');
              setTimeout(() => window.location.reload(), 1200);
            } else {
              showFeedback(data.error || 'Failed to clear baseline.', 'error');
              clearBtn.disabled = false;
              clearBtn.innerHTML = '<svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg> Clear Baseline';
            }
          } catch (e) {
            showFeedback('Request failed. Please try again.', 'error');
            clearBtn.disabled = false;
            clearBtn.innerHTML = '<svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg> Clear Baseline';
          }
        });
      }
    })();


    // ═══════════════════════════════════════════════════════════════════════════
    // TIMELINE EVENTS
    // ═══════════════════════════════════════════════════════════════════════════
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

      loadEvents();
    })();


    // ═══════════════════════════════════════════════════════════════════════════
    // TEAM MANAGEMENT (Lazy loaded)
    // ═══════════════════════════════════════════════════════════════════════════
    let teamAvailableData = null; // cached available users/departments

    function loadTeamMembers() {
      const loading = document.getElementById('team-loading');
      const empty = document.getElementById('team-empty');
      const tableContainer = document.getElementById('team-table-container');
      const tbody = document.getElementById('team-tbody');
      const countSpan = document.getElementById('team-member-count');

      if (loading) loading.classList.remove('hidden');
      if (empty) empty.classList.add('hidden');
      if (tableContainer) tableContainer.classList.add('hidden');

      fetch(\`/workspace/api/project-team?project_id=\${projectId}\`)
        .then(r => r.json())
        .then(res => {
          if (loading) loading.classList.add('hidden');
          if (!res.success) { if (empty) { empty.classList.remove('hidden'); } return; }

          const { members, total } = res.data;
          if (countSpan) countSpan.textContent = \`\${total} member\${total !== 1 ? 's' : ''}\`;

          if (members.length === 0) {
            if (empty) empty.classList.remove('hidden');
            return;
          }

          if (tableContainer) tableContainer.classList.remove('hidden');
          if (!tbody) return;

          let html = '';
          for (const m of members) {
            const statusBadge = m.primary_owner_status === 'active'
              ? '<span class="text-xs px-2 py-0.5 rounded-full bg-success/10 text-success">Active</span>'
              : '<span class="text-xs px-2 py-0.5 rounded-full bg-text-muted/10 text-text-muted">Inactive</span>';

            html += \`
              <tr class="hover:bg-surface-elevated/30 transition-colors" data-mapping-id="\${m.id}">
                <td class="px-4 py-3">
                  <div class="font-medium text-text">\${m.department_name}</div>
                  <span class="text-xs text-text-muted font-mono">\${m.department_code || ''}</span>
                </td>
                <td class="px-4 py-3 text-text">\${m.primary_owner_name}</td>
                <td class="px-4 py-3 text-text-muted">\${m.backup_owner_name || '—'}</td>
                <td class="px-4 py-3 text-xs text-text-muted">\${m.primary_owner_email || '—'}</td>
                <td class="px-4 py-3 text-xs text-text-muted">\${m.primary_owner_role || '—'}</td>
                <td class="px-4 py-3">\${statusBadge}</td>
                <td class="px-4 py-3 text-center">
                  <div class="flex items-center justify-center gap-1">
                    \${canEdit ? \`
                      <button class="team-edit-btn text-xs px-2 py-1 rounded hover:bg-surface-elevated text-text-muted hover:text-primary" data-id="\${m.id}" data-dept="\${m.department_id}" data-primary="\${m.primary_owner_id}" data-backup="\${m.backup_owner_id || ''}" title="Edit">✏️</button>
                      <button class="team-remove-btn text-xs px-2 py-1 rounded hover:bg-danger/10 text-text-muted hover:text-danger" data-id="\${m.id}" data-dept-name="\${m.department_name}" title="Remove">🗑</button>
                    \` : ''}
                  </div>
                </td>
              </tr>
            \`;
          }
          tbody.innerHTML = html;

          // Attach handlers
          tbody.querySelectorAll('.team-remove-btn').forEach(btn => {
            btn.addEventListener('click', () => removeTeamMember(btn.dataset.id, btn.dataset.deptName));
          });
          tbody.querySelectorAll('.team-edit-btn').forEach(btn => {
            btn.addEventListener('click', () => editTeamMember(btn.dataset.id, btn.dataset.dept, btn.dataset.primary, btn.dataset.backup));
          });
        })
        .catch(() => {
          if (loading) loading.classList.add('hidden');
          if (empty) { empty.classList.remove('hidden'); empty.querySelector('p').textContent = 'Failed to load team.'; }
        });
    }

    async function loadAvailableData() {
      if (teamAvailableData) return teamAvailableData;
      const res = await fetch(\`/workspace/api/project-team?project_id=\${projectId}&available=true\`);
      const data = await res.json();
      if (data.success) { teamAvailableData = data.data; return data.data; }
      return { users: [], departments: [] };
    }

    function populateTeamSelects(available, currentDept, currentPrimary, currentBackup) {
      const deptSelect = document.getElementById('team-dept-select');
      const primarySelect = document.getElementById('team-primary-select');
      const backupSelect = document.getElementById('team-backup-select');

      if (deptSelect) {
        deptSelect.innerHTML = '<option value="">Select department...</option>' +
          available.departments.map(d => \`<option value="\${d.id}" \${d.id === currentDept ? 'selected' : ''}>\${d.department_name}</option>\`).join('');
      }
      if (primarySelect) {
        primarySelect.innerHTML = '<option value="">Select user...</option>' +
          available.users.map(u => \`<option value="\${u.id}" \${u.id === currentPrimary ? 'selected' : ''}>\${u.name} (\${u.email})</option>\`).join('');
      }
      if (backupSelect) {
        backupSelect.innerHTML = '<option value="">None</option>' +
          available.users.map(u => \`<option value="\${u.id}" \${u.id === currentBackup ? 'selected' : ''}>\${u.name} (\${u.email})</option>\`).join('');
      }
    }

    // Add Team Member
    let editingMemberId = null;

    document.getElementById('add-team-member-btn')?.addEventListener('click', async () => {
      editingMemberId = null;
      const form = document.getElementById('team-add-form');
      const errDiv = document.getElementById('team-form-error');
      if (form) form.classList.remove('hidden');
      if (errDiv) errDiv.classList.add('hidden');

      const available = await loadAvailableData();
      populateTeamSelects(available, '', '', '');
    });

    document.getElementById('team-cancel-btn')?.addEventListener('click', () => {
      const form = document.getElementById('team-add-form');
      if (form) form.classList.add('hidden');
      editingMemberId = null;
    });

    document.getElementById('team-save-btn')?.addEventListener('click', async () => {
      const deptId = document.getElementById('team-dept-select')?.value;
      const primaryId = document.getElementById('team-primary-select')?.value;
      const backupId = document.getElementById('team-backup-select')?.value || null;
      const errDiv = document.getElementById('team-form-error');

      if (!deptId || !primaryId) {
        if (errDiv) { errDiv.textContent = 'Department and Primary Owner are required.'; errDiv.classList.remove('hidden'); }
        return;
      }

      const body = editingMemberId
        ? { action: 'update_member', id: editingMemberId, department_id: deptId, primary_owner_id: primaryId, backup_owner_id: backupId }
        : { action: 'add_member', project_id: projectId, department_id: deptId, primary_owner_id: primaryId, backup_owner_id: backupId };

      try {
        const res = await fetch('/workspace/api/project-team', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const data = await res.json();
        if (data.success) {
          document.getElementById('team-add-form')?.classList.add('hidden');
          editingMemberId = null;
          loadTeamMembers();
        } else {
          if (errDiv) { errDiv.textContent = data.error || 'Operation failed.'; errDiv.classList.remove('hidden'); }
        }
      } catch {
        if (errDiv) { errDiv.textContent = 'Network error.'; errDiv.classList.remove('hidden'); }
      }
    });

    async function editTeamMember(id, deptId, primaryId, backupId) {
      editingMemberId = id;
      const form = document.getElementById('team-add-form');
      const errDiv = document.getElementById('team-form-error');
      if (form) form.classList.remove('hidden');
      if (errDiv) errDiv.classList.add('hidden');

      const available = await loadAvailableData();
      populateTeamSelects(available, deptId, primaryId, backupId);
    }

    async function removeTeamMember(id, deptName) {
      if (!confirm(\`Remove \${deptName} from project team? This cannot be undone.\`)) return;

      try {
        const res = await fetch('/workspace/api/project-team', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'remove_member', id }),
        });
        const data = await res.json();
        if (data.success) { loadTeamMembers(); }
        else { alert(data.error || 'Remove failed'); }
      } catch { alert('Network error'); }
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // REPAIR OWNERSHIP (Re-sync unassigned activities from team mappings)
    // ═══════════════════════════════════════════════════════════════════════════
    document.getElementById('repair-ownership-btn')?.addEventListener('click', async () => {
      const btn = document.getElementById('repair-ownership-btn');
      if (!confirm('Repair Ownership will auto-assign all unassigned activities based on current team mappings.\\n\\nManually reassigned activities will NOT be overwritten.\\n\\nProceed?')) return;

      btn.disabled = true;
      btn.textContent = 'Repairing...';

      try {
        const res = await fetch('/workspace/api/project-instances', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'repair_ownership', project_id: projectId }),
        });
        const data = await res.json();

        if (data.success) {
          const r = data.data;
          alert(\`Ownership Repair Complete!\\n\\n✓ Repaired: \${r.repaired}\\n✓ Already assigned: \${r.already_assigned}\\n⚠ Still unassigned: \${r.still_unassigned}\\n⊘ Skipped (manual): \${r.skipped_manual}\`);
          // Reload the page to refresh activities
          window.location.reload();
        } else {
          alert('Repair failed: ' + (data.error || 'Unknown error'));
        }
      } catch {
        alert('Network error during repair.');
      } finally {
        btn.disabled = false;
        btn.innerHTML = '<svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg> Repair Ownership';
      }
    });
    // ─── Add Activity Modal ──────────────────────────────────────────────────
    (function initAddActivity() {
      const addBtn = document.getElementById('add-activity-btn');
      const modal = document.getElementById('add-activity-modal');
      const modalBackdrop = document.getElementById('add-activity-modal-backdrop');
      const modalClose = document.getElementById('add-activity-modal-close');
      const modalCancel = document.getElementById('add-activity-cancel-btn');
      const modalForm = document.getElementById('add-activity-form');
      const modalTitle = document.getElementById('add-activity-modal-title');
      const parentIdInput = document.getElementById('add-activity-parent-id');
      const errorDiv = document.getElementById('add-activity-error');
      if (!addBtn || !modal) return;

      function openAddModal(parentTaskId, parentName) {
        if (parentIdInput) parentIdInput.value = parentTaskId || '';
        if (modalTitle) modalTitle.textContent = parentTaskId ? \`Add Subactivity under: \${parentName}\` : 'Add Activity';
        if (errorDiv) errorDiv.classList.add('hidden');
        modal.classList.remove('hidden');
        modal.setAttribute('aria-hidden', 'false');
        document.getElementById('add-activity-name')?.focus();
        // Populate selects
        loadAvailableData().then(available => {
          const deptSelect = document.getElementById('add-activity-dept');
          const userSelect = document.getElementById('add-activity-user');
          if (deptSelect) {
            deptSelect.innerHTML = '<option value="">None</option>' +
              available.departments.map(d => \`<option value="\${d.id}">\${d.department_name}</option>\`).join('');
          }
          if (userSelect) {
            userSelect.innerHTML = '<option value="">Auto-assign</option>' +
              available.users.map(u => \`<option value="\${u.id}">\${u.name} (\${u.email})</option>\`).join('');
          }
        });
        // Populate parent/predecessor from current activities
        const actRows = document.querySelectorAll('#activities-tbody tr[data-task-id]');
        const parentSelect = document.getElementById('add-activity-parent-select');
        const predSelect = document.getElementById('add-activity-predecessor');
        const opts = Array.from(actRows).map(r => \`<option value="\${r.dataset.taskId}">\${r.querySelector('td:nth-child(2) .truncate')?.textContent || r.dataset.taskId}</option>\`).join('');
        if (parentSelect) {
          parentSelect.innerHTML = '<option value="">Root (no parent)</option>' + opts;
          if (parentTaskId) parentSelect.value = parentTaskId;
        }
        if (predSelect) predSelect.innerHTML = '<option value="">None</option>' + opts;
      }

      function closeAddModal() {
        modal.classList.add('hidden');
        modal.setAttribute('aria-hidden', 'true');
        modalForm?.reset();
      }

      addBtn.addEventListener('click', () => openAddModal(null, null));
      modalBackdrop?.addEventListener('click', closeAddModal);
      modalClose?.addEventListener('click', closeAddModal);
      modalCancel?.addEventListener('click', closeAddModal);

      // Expose for subactivity creation from drawer
      window.__openAddActivityModal = openAddModal;

      modalForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (errorDiv) errorDiv.classList.add('hidden');

        const nameInput = document.getElementById('add-activity-name');
        const name = nameInput?.value?.trim();
        if (!name) {
          if (errorDiv) { errorDiv.textContent = 'Activity name is required.'; errorDiv.classList.remove('hidden'); }
          return;
        }

        const submitBtn = document.getElementById('add-activity-submit-btn');
        if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Creating...'; }

        const parentId = parentIdInput?.value || document.getElementById('add-activity-parent-select')?.value || null;
        const payload = {
          action: parentId ? 'create_subactivity' : 'create_activity',
          project_id: projectId,
          task_name: name,
          task_code: document.getElementById('add-activity-code')?.value || undefined,
          description: document.getElementById('add-activity-description')?.value || undefined,
          assigned_department_id: document.getElementById('add-activity-dept')?.value || undefined,
          assigned_user_id: document.getElementById('add-activity-user')?.value || undefined,
          priority: document.getElementById('add-activity-priority')?.value || 'medium',
          planned_start: getDateFromInput(document.getElementById('add-activity-start')) || undefined,
          planned_finish: getDateFromInput(document.getElementById('add-activity-finish')) || undefined,
          estimated_duration_days: document.getElementById('add-activity-duration')?.value ? parseInt(document.getElementById('add-activity-duration').value) : undefined,
          parent_task_id: parentId || undefined,
          predecessor_task_id: document.getElementById('add-activity-predecessor')?.value || undefined,
          is_required: document.getElementById('add-activity-required')?.checked !== false,
          is_milestone: document.getElementById('add-activity-milestone')?.checked === true,
        };

        try {
          const res = await fetch('/workspace/api/activity-planning/', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          const data = await res.json();
          if (data.success) {
            closeAddModal();
            window.location.reload();
          } else {
            if (errorDiv) { errorDiv.textContent = data.error || 'Failed to create activity.'; errorDiv.classList.remove('hidden'); }
          }
        } catch {
          if (errorDiv) { errorDiv.textContent = 'Network error.'; errorDiv.classList.remove('hidden'); }
        } finally {
          if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = 'Create Activity'; }
        }
      });
    })();

    // ─── Hierarchical Display ──────────────────────────────────────────────────
    (function initHierarchy() {
      const tbody = document.getElementById('activities-tbody');
      if (!tbody) return;

      const rows = Array.from(tbody.querySelectorAll('tr[data-task-id]'));
      if (rows.length === 0) return;

      // Build parent-children map
      const childMap = new Map(); // parentId -> [rows]
      const rootRows = [];

      rows.forEach(row => {
        const parentId = row.dataset.parentId;
        if (parentId) {
          if (!childMap.has(parentId)) childMap.set(parentId, []);
          childMap.get(parentId).push(row);
        } else {
          rootRows.push(row);
        }
      });

      // Sort roots by sort_order, children by sort_order
      const sortBySortOrder = (a, b) => (parseInt(a.dataset.sortOrder) || 0) - (parseInt(b.dataset.sortOrder) || 0);
      rootRows.sort(sortBySortOrder);
      childMap.forEach(children => children.sort(sortBySortOrder));

      // Rebuild tbody in hierarchy order with indentation
      tbody.innerHTML = '';

      function renderRow(row, depth) {
        const taskId = row.dataset.taskId;
        const hasChildren = childMap.has(taskId);
        const nameCell = row.querySelector('td:nth-child(2)');

        if (nameCell) {
          const nameDiv = nameCell.querySelector('.flex.items-center');
          if (nameDiv && depth > 0) {
            nameDiv.style.paddingLeft = (depth * 24) + 'px';
          }
          // Add expand/collapse toggle for parents
          if (hasChildren && nameDiv) {
            const toggle = document.createElement('button');
            toggle.className = 'hierarchy-toggle text-text-muted hover:text-text mr-1 text-xs';
            toggle.textContent = '▼';
            toggle.dataset.taskId = taskId;
            toggle.addEventListener('click', (e) => {
              e.stopPropagation();
              const expanded = toggle.textContent === '▼';
              toggle.textContent = expanded ? '▶' : '▼';
              // Toggle visibility of all descendants
              toggleChildren(taskId, !expanded);
            });
            nameDiv.insertBefore(toggle, nameDiv.firstChild);
          }
        }

        row.dataset.depth = depth;
        tbody.appendChild(row);

        // Render children
        if (hasChildren) {
          childMap.get(taskId).forEach(child => renderRow(child, depth + 1));
        }
      }

      function toggleChildren(parentId, show) {
        const children = childMap.get(parentId) || [];
        children.forEach(child => {
          child.style.display = show ? '' : 'none';
          // Recursively hide/show grandchildren
          const childId = child.dataset.taskId;
          if (childMap.has(childId)) {
            const childToggle = child.querySelector('.hierarchy-toggle');
            if (!show) {
              toggleChildren(childId, false);
            } else if (childToggle && childToggle.textContent === '▼') {
              toggleChildren(childId, true);
            }
          }
        });
      }

      rootRows.forEach(row => renderRow(row, 0));
    })();

    // ─── Drag & Drop Reorder (Subtree-Aware) ─────────────────────────────────
    function dispatchActivityMutated() {
      // Notify other page components that activities changed (e.g., refresh counts, sync Gantt)
      document.dispatchEvent(new CustomEvent('activity-mutated'));
    }

    (function initDragReorder() {
      if (!canEdit) return;

      const tbody = document.getElementById('activities-tbody');
      if (!tbody) return;

      let draggedRow = null;
      let draggedSubtreeRows = []; // All rows in the dragged subtree (parent + descendants)
      let draggedParentId = null; // Parent of the dragged row (for child constraint)

      // ─── Helper: Get all descendant rows for a given task ID ───────────────
      function getSubtreeRows(taskId) {
        const descendants = [];
        const queue = [taskId];
        while (queue.length > 0) {
          const current = queue.shift();
          const childRows = Array.from(tbody.querySelectorAll(\`tr[data-parent-id="\${current}"]\`));
          for (const child of childRows) {
            descendants.push(child);
            queue.push(child.dataset.taskId);
          }
        }
        return descendants;
      }

      // ─── Helper: Check if a row is a descendant of a given task ───────────
      function isDescendantRow(row, ancestorTaskId) {
        let current = row;
        while (current) {
          const parentId = current.dataset.parentId;
          if (!parentId) return false;
          if (parentId === ancestorTaskId) return true;
          current = tbody.querySelector(\`tr[data-task-id="\${parentId}"]\`);
        }
        return false;
      }

      tbody.addEventListener('dragstart', (e) => {
        const handle = e.target.closest('.drag-handle');
        if (!handle) { e.preventDefault(); return; }
        draggedRow = handle.closest('tr');
        if (!draggedRow) { e.preventDefault(); return; }

        const taskId = draggedRow.dataset.taskId;
        draggedParentId = draggedRow.dataset.parentId || null;

        // Collect the entire subtree (parent + all descendants)
        draggedSubtreeRows = [draggedRow, ...getSubtreeRows(taskId)];

        // Visual feedback: highlight entire subtree being dragged
        draggedSubtreeRows.forEach(row => {
          row.classList.add('opacity-50');
          row.style.outline = '1px dashed rgba(99, 102, 241, 0.5)';
        });

        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', taskId);
      });

      tbody.addEventListener('dragend', () => {
        // Remove visual feedback from all subtree rows
        draggedSubtreeRows.forEach(row => {
          row.classList.remove('opacity-50');
          row.style.outline = '';
        });
        // Remove any drop-invalid indicators
        tbody.querySelectorAll('.drop-invalid').forEach(el => el.classList.remove('drop-invalid'));
        draggedRow = null;
        draggedSubtreeRows = [];
        draggedParentId = null;
      });

      tbody.addEventListener('dragover', (e) => {
        e.preventDefault();
        const targetRow = e.target.closest('tr');
        if (!targetRow || !draggedRow) return;

        const targetTaskId = targetRow.dataset.taskId;
        const draggedTaskId = draggedRow.dataset.taskId;

        // ─── DROP TARGET VALIDATION ─────────────────────────────────────────
        // 1. Cannot drop on itself or its own subtree (circular protection)
        if (targetTaskId === draggedTaskId || isDescendantRow(targetRow, draggedTaskId)) {
          e.dataTransfer.dropEffect = 'none';
          targetRow.classList.add('drop-invalid');
          return;
        }
        targetRow.classList.remove('drop-invalid');

        // 2. Child drag constraint: a child can only reorder within its parent
        if (draggedParentId) {
          const targetParentId = targetRow.dataset.parentId || null;
          // Child must stay within same parent group — cannot be dropped among root or other parent's children
          if (targetParentId !== draggedParentId && targetTaskId !== draggedParentId) {
            // Allow dropping next to siblings of same parent only
            e.dataTransfer.dropEffect = 'none';
            targetRow.classList.add('drop-invalid');
            return;
          }
          targetRow.classList.remove('drop-invalid');
        }

        e.dataTransfer.dropEffect = 'move';

        // Move the entire block (parent + subtree) in the DOM
        const rect = targetRow.getBoundingClientRect();
        const midY = rect.top + rect.height / 2;

        // Don't move if target is part of the dragged subtree
        if (draggedSubtreeRows.includes(targetRow)) return;

        if (e.clientY < midY) {
          // Insert entire subtree block before target
          for (let i = 0; i < draggedSubtreeRows.length; i++) {
            tbody.insertBefore(draggedSubtreeRows[i], targetRow);
          }
        } else {
          // Insert entire subtree block after target (and its subtree)
          const targetSubtree = [targetRow, ...getSubtreeRows(targetTaskId)];
          const insertAfter = targetSubtree[targetSubtree.length - 1];
          for (let i = draggedSubtreeRows.length - 1; i >= 0; i--) {
            if (insertAfter.nextSibling) {
              tbody.insertBefore(draggedSubtreeRows[i], insertAfter.nextSibling);
            } else {
              tbody.appendChild(draggedSubtreeRows[i]);
            }
          }
        }
      });

      tbody.addEventListener('drop', (e) => {
        e.preventDefault();
        if (!draggedRow) return;

        const taskId = draggedRow.dataset.taskId;

        // Calculate new sort_order based on position among siblings at same level
        // For root items: position among other root items
        // For children: position among siblings of same parent
        let siblingRows;
        if (draggedParentId) {
          // Child: count position among siblings of same parent
          siblingRows = Array.from(tbody.querySelectorAll(\`tr[data-parent-id="\${draggedParentId}"]\`));
        } else {
          // Root: count position among root rows
          siblingRows = Array.from(tbody.querySelectorAll('tr[data-task-id]')).filter(r => !r.dataset.parentId);
        }
        const index = siblingRows.indexOf(draggedRow);
        const newSortOrder = (index + 1) * 10;

        fetch('/workspace/api/activity-planning/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'reorder',
            project_id: projectId,
            task_id: taskId,
            new_sort_order: newSortOrder,
          }),
        })
        .then(r => r.json())
        .then(data => {
          if (!data.success) {
            console.error('Reorder failed:', data.error);
            window.location.reload(); // Revert on failure
          }
          // Update data-sort-order attributes to reflect new order
          siblingRows.forEach((row, i) => {
            row.dataset.sortOrder = String((i + 1) * 10);
            const handle = row.querySelector('.drag-handle');
            if (handle) handle.dataset.sortOrder = String((i + 1) * 10);
          });
          dispatchActivityMutated();
        })
        .catch((err) => { console.error('Reorder request error:', err); window.location.reload(); });
      });
    })();

    // ═══════════════════════════════════════════════════════════════════════════
    // EVIDENCE & APPROVAL CELL CLICK HANDLERS (Status → Drawer)
    // ═══════════════════════════════════════════════════════════════════════════
    // Evidence cells open the Activity Detail Drawer (execution view)
    document.querySelectorAll(".evidence-cell-btn").forEach(btn => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        openDrawer(btn.dataset.taskId);
      });
    });

    // Approval cells open the Activity Detail Drawer (execution/approval view)
    document.querySelectorAll(".approval-cell-btn").forEach(btn => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        openDrawer(btn.dataset.taskId);
      });
    });

    // Helper: Dispatch custom event when activities are mutated (for refresh hints)
    // (Uses existing dispatchActivityMutated defined above)

    // ═══════════════════════════════════════════════════════════════════════════
    // ACTIVITY CONFIGURATION SIDEBAR
    // ═══════════════════════════════════════════════════════════════════════════
    (function initActivityConfigSidebar() {
      const sidebar = document.getElementById('activity-config-sidebar');
      const sidebarBackdrop = document.getElementById('config-sidebar-backdrop');
      const sidebarBody = document.getElementById('config-sidebar-body');
      const activitySelect = document.getElementById('config-activity-select');
      const closeBtn = document.getElementById('config-sidebar-close');
      const openBtn = document.getElementById('activity-config-btn');

      if (!sidebar || !canEdit || isPlanning) return;

      let cachedDepartments = null;
      let cachedUsers = null;
      let currentActivityId = null;

      // ─── Populate activity selector ─────────────────────────────────────
      if (activitySelect && typeof configActivities !== 'undefined') {
        configActivities.forEach(a => {
          const opt = document.createElement('option');
          opt.value = a.id;
          opt.textContent = \`\${a.task_code ? a.task_code + ' — ' : ''}\${a.task_name}\`;
          activitySelect.appendChild(opt);
        });
      }

      // ─── Open / Close ───────────────────────────────────────────────────
      function openConfigSidebar(preselectedTaskId) {
        if (!sidebar || !sidebarBackdrop) return;
        sidebar.classList.remove('translate-x-full');
        sidebar.setAttribute('aria-hidden', 'false');
        sidebarBackdrop.classList.remove('hidden');
        if (preselectedTaskId && activitySelect) {
          activitySelect.value = preselectedTaskId;
          loadActivityConfig(preselectedTaskId);
        }
      }

      function closeConfigSidebar() {
        if (!sidebar || !sidebarBackdrop) return;
        sidebar.classList.add('translate-x-full');
        sidebar.setAttribute('aria-hidden', 'true');
        sidebarBackdrop.classList.add('hidden');
        currentActivityId = null;
      }

      // ─── Event Listeners ────────────────────────────────────────────────
      openBtn?.addEventListener('click', () => openConfigSidebar(null));
      closeBtn?.addEventListener('click', closeConfigSidebar);
      sidebarBackdrop?.addEventListener('click', closeConfigSidebar);
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && sidebar && !sidebar.classList.contains('translate-x-full')) closeConfigSidebar();
      });

      activitySelect?.addEventListener('change', () => {
        const taskId = activitySelect.value;
        if (taskId) {
          loadActivityConfig(taskId);
        } else {
          renderEmptyState();
        }
      });

      // ─── Load Activity Configuration ────────────────────────────────────
      async function loadActivityConfig(taskId) {
        currentActivityId = taskId;
        sidebarBody.innerHTML = '<div class="text-center py-8 text-text-muted text-sm">Loading configuration...</div>';

        try {
          const [evidenceRes, approvalRes, teamRes] = await Promise.all([
            fetch(\`/workspace/api/activity-evidence?task_id=\${taskId}\`).then(r => r.json()),
            fetch(\`/workspace/api/activity-approvals?task_id=\${taskId}&include_can_approve=true\`).then(r => r.json()),
            cachedDepartments ? Promise.resolve({ success: true, data: { departments: cachedDepartments, users: cachedUsers } })
              : fetch(\`/workspace/api/project-team?project_id=\${projectId}&available=true\`).then(r => r.json()),
          ]);

          // Cache team data
          if (teamRes.success && teamRes.data) {
            cachedDepartments = teamRes.data.departments || [];
            cachedUsers = teamRes.data.users || [];
          }

          const requirements = evidenceRes.success ? (evidenceRes.data?.requirements || []) : [];
          const taskInfo = approvalRes.success ? (approvalRes.data?.task || {}) : {};
          const approvals = approvalRes.success ? (approvalRes.data?.approvals || []) : [];

          // Determine template inheritance
          const activityMeta = configActivities.find(a => a.id === taskId);
          const isFromTemplate = activityMeta && (activityMeta.source_milestone_id || activityMeta.activity_source === 'template');

          renderConfigContent(taskId, requirements, taskInfo, isFromTemplate);
        } catch (e) {
          sidebarBody.innerHTML = '<p class="text-danger text-sm p-4">Failed to load configuration.</p>';
        }
      }

      // ─── Render Empty State ─────────────────────────────────────────────
      function renderEmptyState() {
        sidebarBody.innerHTML = \`<div class="text-center py-12">
          <svg class="w-8 h-8 text-text-muted/50 mx-auto mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"/><circle cx="12" cy="12" r="3"/></svg>
          <p class="text-sm text-text-muted">Select an activity above to configure evidence and approval requirements.</p>
          <p class="text-xs text-text-muted mt-2">Only Project Engineers, PMs, and Administrators can modify configuration.</p>
        </div>\`;
      }

      // ─── Render Configuration Content ───────────────────────────────────
      function renderConfigContent(taskId, requirements, taskInfo, isFromTemplate) {
        const hasEvidence = requirements.length > 0;
        const requiresApproval = taskInfo.requires_approval === 1 || taskInfo.requires_approval === true;
        const departments = cachedDepartments || [];
        const users = cachedUsers || [];

        let html = '';

        // ─── Template Inheritance Banner ──────────────────────────────────
        if (isFromTemplate) {
          html += \`<div class="mb-5 p-3 rounded-lg bg-blue-500/5 border border-blue-500/20">
            <div class="flex items-center gap-2 mb-1">
              <svg class="w-3.5 h-3.5 text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>
              <span class="text-xs font-medium text-blue-400">Configured from Project Template</span>
            </div>
            <p class="text-[11px] text-text-muted">This activity was inherited from the project template. Configuration values below reflect the template defaults.</p>
            <div class="mt-2" id="config-override-container">
              <button id="config-override-btn" class="text-xs px-3 py-1.5 border border-blue-500/30 text-blue-400 rounded-lg hover:bg-blue-500/10 transition-colors">Override at Project Level</button>
              <span id="config-override-active" class="hidden text-xs text-amber-400 inline-flex items-center gap-1"><svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M13 10V3L4 14h7v7l9-11h-7z"/></svg> Override Active — Editable</span>
            </div>
          </div>\`;
        }

        // ─── Evidence Configuration ───────────────────────────────────────
        html += \`<div class="mb-6">
          <div class="flex items-center gap-2 mb-3 pb-2 border-b border-border/50">
            <span class="text-xs font-semibold text-text uppercase tracking-wide">📋 Evidence</span>
          </div>
          <div id="config-evidence-section" class="\${isFromTemplate ? 'opacity-60 pointer-events-none' : ''}">
            <p class="text-xs text-text-muted font-medium mb-2">Evidence Required?</p>
            <div class="flex items-center gap-6 mb-3">
              <label class="flex items-center gap-2 cursor-pointer">
                <input type="radio" name="config-evidence-required" value="0" \${!hasEvidence ? 'checked' : ''} class="text-primary focus:ring-primary" />
                <span class="text-sm">No</span>
              </label>
              <label class="flex items-center gap-2 cursor-pointer">
                <input type="radio" name="config-evidence-required" value="1" \${hasEvidence ? 'checked' : ''} class="text-primary focus:ring-primary" />
                <span class="text-sm">Yes</span>
              </label>
            </div>
            <div id="config-evidence-details" class="\${hasEvidence ? '' : 'hidden'}">
              <p class="text-xs text-text-muted mb-2">Define documents the assigned user must upload before submission:</p>
              <div id="config-evidence-reqs-list" class="space-y-2 mb-3">
                \${requirements.map((r, i) => \`<div class="flex items-center gap-2 p-2 bg-surface-elevated/50 border border-border/50 rounded-lg config-evidence-row" data-index="\${i}">
                  <span class="text-xs text-text-muted font-mono w-5 shrink-0">\${i + 1}.</span>
                  <input type="text" value="\${(r.requirement_label || '').replace(/"/g, '&quot;')}" placeholder="Label *" class="flex-1 px-2 py-1.5 text-xs bg-surface-elevated border border-border rounded focus:outline-none focus:border-primary config-ev-label" />
                  <input type="text" value="\${(r.document_category || '').replace(/"/g, '&quot;')}" placeholder="Category *" class="w-28 px-2 py-1.5 text-xs bg-surface-elevated border border-border rounded focus:outline-none focus:border-primary config-ev-category" />
                  <label class="flex items-center gap-1 shrink-0 cursor-pointer"><input type="checkbox" \${r.is_required ? 'checked' : ''} class="rounded border-border text-primary focus:ring-primary config-ev-required" /><span class="text-[11px]">Req</span></label>
                  <button type="button" class="config-ev-remove text-danger/70 hover:text-danger text-xs px-1" title="Remove">✕</button>
                </div>\`).join('')}
              </div>
              <button type="button" id="config-add-evidence-req" class="text-xs px-3 py-1.5 border border-primary/30 text-primary rounded hover:bg-primary/10 transition-colors">+ Add Requirement</button>
            </div>
          </div>
        </div>\`;

        // ─── Approval Configuration ───────────────────────────────────────
        html += \`<div class="mb-6">
          <div class="flex items-center gap-2 mb-3 pb-2 border-b border-border/50">
            <span class="text-xs font-semibold text-text uppercase tracking-wide">✓ Approval</span>
          </div>\`;

        // ─── Current Approver Summary (read-only) ───────────────────────
        if (requiresApproval) {
          const approverDeptDisplay = taskInfo.approval_department_name || (taskInfo.approval_department_id ? 'Department ' + taskInfo.approval_department_id.slice(0,8) : 'Not configured');
          const approverPersonDisplay = taskInfo.approval_user_name || (taskInfo.approval_user_id ? taskInfo.approval_user_id.slice(0,8) : 'Department Primary Owner (default)');
          html += \`<div class="mb-4 p-3 rounded-lg bg-success/5 border border-success/20">
            <p class="text-[11px] font-semibold text-success uppercase tracking-wide mb-2">Current Approver</p>
            <div class="space-y-1.5">
              <div class="flex items-center justify-between">
                <span class="text-xs text-text-muted">Approval Required</span>
                <span class="text-xs font-medium text-success">Yes</span>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-xs text-text-muted">Department</span>
                <span class="text-xs font-medium text-text">\${approverDeptDisplay}</span>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-xs text-text-muted">Person</span>
                <span class="text-xs font-medium text-text">\${approverPersonDisplay}</span>
              </div>
            </div>
          </div>\`;
        }

        html += \`<div id="config-approval-section" class="\${isFromTemplate ? 'opacity-60 pointer-events-none' : ''}">
            <p class="text-xs text-text-muted font-medium mb-2">Approval Required?</p>
            <div class="flex items-center gap-6 mb-3">
              <label class="flex items-center gap-2 cursor-pointer">
                <input type="radio" name="config-approval-required" value="0" \${!requiresApproval ? 'checked' : ''} class="text-primary focus:ring-primary" />
                <span class="text-sm">No</span>
              </label>
              <label class="flex items-center gap-2 cursor-pointer">
                <input type="radio" name="config-approval-required" value="1" \${requiresApproval ? 'checked' : ''} class="text-primary focus:ring-primary" />
                <span class="text-sm">Yes</span>
              </label>
            </div>
            <div id="config-approval-details" class="\${requiresApproval ? '' : 'hidden'} space-y-3">
              <div>
                <label class="block text-xs font-medium text-text-muted mb-1">Approval Department</label>
                <select id="config-approval-dept" class="w-full px-3 py-2 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary">
                  <option value="">— Select Department —</option>
                  \${departments.map(d => \`<option value="\${d.id}" \${taskInfo.approval_department_id === d.id ? 'selected' : ''}>\${d.department_name}</option>\`).join('')}
                </select>
              </div>
              <div>
                <label class="block text-xs font-medium text-text-muted mb-1">Approval Person</label>
                <select id="config-approval-user" class="w-full px-3 py-2 text-sm bg-surface-elevated border border-border rounded-lg focus:outline-none focus:ring-1 focus:ring-primary">
                  <option value="">— Department Primary Owner (default) —</option>
                  \${users.filter(u => !taskInfo.approval_department_id || u.department_id === taskInfo.approval_department_id).map(u => \`<option value="\${u.id}" \${taskInfo.approval_user_id === u.id ? 'selected' : ''}>\${u.name} (\${u.email})</option>\`).join('')}
                </select>
                <p class="text-[11px] text-text-muted mt-1">If blank, uses department primary owner.</p>
              </div>
            </div>
          </div>
        </div>\`;

        // ─── Save / Status ────────────────────────────────────────────────
        html += \`<div class="pt-4 border-t border-border">
          <div class="flex items-center gap-3">
            <button id="config-save-btn" class="px-4 py-2 text-xs font-medium bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors \${isFromTemplate ? 'opacity-50 pointer-events-none' : ''}">Save Changes</button>
            <span id="config-save-status" class="text-xs text-success hidden">✓ Saved</span>
            <span id="config-save-error" class="text-xs text-danger hidden"></span>
          </div>
        </div>\`;

        sidebarBody.innerHTML = html;
        bindConfigActions(taskId, isFromTemplate);
      }

      // ─── Bind Configuration Actions ─────────────────────────────────────
      function bindConfigActions(taskId, isFromTemplate) {
        // Override button for template-inherited activities
        const overrideBtn = document.getElementById('config-override-btn');
        const overrideActive = document.getElementById('config-override-active');
        const evidenceSection = document.getElementById('config-evidence-section');
        const approvalSection = document.getElementById('config-approval-section');
        const saveBtn = document.getElementById('config-save-btn');

        overrideBtn?.addEventListener('click', () => {
          // Enable editing
          overrideBtn.classList.add('hidden');
          overrideActive?.classList.remove('hidden');
          evidenceSection?.classList.remove('opacity-60', 'pointer-events-none');
          approvalSection?.classList.remove('opacity-60', 'pointer-events-none');
          saveBtn?.classList.remove('opacity-50', 'pointer-events-none');
        });

        // Evidence toggle
        const evidenceRadios = document.querySelectorAll('[name="config-evidence-required"]');
        const evidenceDetails = document.getElementById('config-evidence-details');
        evidenceRadios.forEach(r => r.addEventListener('change', () => {
          const yes = document.querySelector('[name="config-evidence-required"][value="1"]');
          if (evidenceDetails) evidenceDetails.classList.toggle('hidden', !yes?.checked);
        }));

        // Add evidence requirement row
        const addReqBtn = document.getElementById('config-add-evidence-req');
        const reqsList = document.getElementById('config-evidence-reqs-list');
        addReqBtn?.addEventListener('click', () => {
          const rows = reqsList?.querySelectorAll('.config-evidence-row') || [];
          if (rows.length >= 20) { alert('Maximum 20 evidence requirements.'); return; }
          const idx = rows.length;
          const row = document.createElement('div');
          row.className = 'flex items-center gap-2 p-2 bg-surface-elevated/50 border border-border/50 rounded-lg config-evidence-row';
          row.dataset.index = idx;
          row.innerHTML = \`
            <span class="text-xs text-text-muted font-mono w-5 shrink-0">\${idx + 1}.</span>
            <input type="text" value="" placeholder="Label *" class="flex-1 px-2 py-1.5 text-xs bg-surface-elevated border border-border rounded focus:outline-none focus:border-primary config-ev-label" />
            <input type="text" value="" placeholder="Category *" class="w-28 px-2 py-1.5 text-xs bg-surface-elevated border border-border rounded focus:outline-none focus:border-primary config-ev-category" />
            <label class="flex items-center gap-1 shrink-0 cursor-pointer"><input type="checkbox" checked class="rounded border-border text-primary focus:ring-primary config-ev-required" /><span class="text-[11px]">Req</span></label>
            <button type="button" class="config-ev-remove text-danger/70 hover:text-danger text-xs px-1" title="Remove">✕</button>\`;
          reqsList?.appendChild(row);
        });

        // Remove evidence requirement rows
        reqsList?.addEventListener('click', (e) => {
          if (e.target.classList.contains('config-ev-remove')) {
            e.target.closest('.config-evidence-row')?.remove();
            reqsList.querySelectorAll('.config-evidence-row').forEach((r, i) => {
              const seq = r.querySelector('.font-mono');
              if (seq) seq.textContent = \`\${i + 1}.\`;
            });
          }
        });

        // Approval toggle
        const approvalRadios = document.querySelectorAll('[name="config-approval-required"]');
        const approvalDetails = document.getElementById('config-approval-details');
        approvalRadios.forEach(r => r.addEventListener('change', () => {
          const yes = document.querySelector('[name="config-approval-required"][value="1"]');
          if (approvalDetails) approvalDetails.classList.toggle('hidden', !yes?.checked);
        }));

        // Filter users by department
        const deptSelect = document.getElementById('config-approval-dept');
        const userSelect = document.getElementById('config-approval-user');
        deptSelect?.addEventListener('change', () => {
          const selectedDeptId = deptSelect.value;
          if (!userSelect) return;
          const allUsers = cachedUsers || [];
          const filtered = selectedDeptId ? allUsers.filter(u => u.department_id === selectedDeptId) : allUsers;
          userSelect.innerHTML = '<option value="">— Department Primary Owner (default) —</option>' +
            filtered.map(u => \`<option value="\${u.id}">\${u.name} (\${u.email})</option>\`).join('');
        });

        // Save all configuration
        saveBtn?.addEventListener('click', async () => {
          const saveStatus = document.getElementById('config-save-status');
          const saveError = document.getElementById('config-save-error');
          saveStatus?.classList.add('hidden');
          saveError?.classList.add('hidden');
          saveBtn.disabled = true;
          saveBtn.textContent = 'Saving...';

          try {
            // ─── Save Evidence Configuration ────────────────────────────
            const evidenceYes = document.querySelector('[name="config-evidence-required"][value="1"]');
            const evidenceRequired = evidenceYes?.checked || false;
            let evidenceRequirements = [];

            if (evidenceRequired && reqsList) {
              const rows = reqsList.querySelectorAll('.config-evidence-row');
              for (const row of rows) {
                const label = row.querySelector('.config-ev-label')?.value?.trim() || '';
                const category = row.querySelector('.config-ev-category')?.value?.trim() || '';
                const required = row.querySelector('.config-ev-required')?.checked || false;
                if (label || category) evidenceRequirements.push({ label, category, required });
              }
              if (evidenceRequirements.length === 0) {
                saveError.textContent = 'Add at least one evidence requirement when Evidence Required is Yes.';
                saveError?.classList.remove('hidden');
                saveBtn.disabled = false;
                saveBtn.textContent = 'Save Changes';
                return;
              }
            }

            const evidenceRes = await fetch('/workspace/api/activity-evidence', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                action: 'configure_evidence',
                task_id: taskId,
                evidence_required: evidenceRequired,
                requirements: evidenceRequirements,
              }),
            }).then(r => r.json());

            if (!evidenceRes.success) {
              saveError.textContent = evidenceRes.error || 'Failed to save evidence config';
              saveError?.classList.remove('hidden');
              saveBtn.disabled = false;
              saveBtn.textContent = 'Save Changes';
              return;
            }

            // ─── Save Approval Configuration ────────────────────────────
            const approvalYes = document.querySelector('[name="config-approval-required"][value="1"]');
            const requiresApproval = approvalYes?.checked || false;
            const approvalDeptId = deptSelect?.value || null;
            const approvalUserId = userSelect?.value || null;

            const approvalRes = await fetch('/workspace/api/activity-approvals', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                action: 'configure_approval',
                task_id: taskId,
                requires_approval: requiresApproval,
                approval_department_id: approvalDeptId,
                approval_user_id: approvalUserId,
              }),
            }).then(r => r.json());

            if (!approvalRes.success) {
              saveError.textContent = approvalRes.error || 'Failed to save approval config';
              saveError?.classList.remove('hidden');
              saveBtn.disabled = false;
              saveBtn.textContent = 'Save Changes';
              return;
            }

            // Success
            saveStatus?.classList.remove('hidden');
            saveBtn.textContent = '✓ Saved';
            dispatchActivityMutated();
            setTimeout(() => { closeConfigSidebar(); location.reload(); }, 800);
          } catch (e) {
            saveError.textContent = 'Network error';
            saveError?.classList.remove('hidden');
          } finally {
            saveBtn.disabled = false;
            if (saveBtn.textContent === 'Saving...') saveBtn.textContent = 'Save Changes';
          }
        });
      }

      // Expose for external access (e.g., from grid row context menu)
      window.__openConfigSidebar = openConfigSidebar;
    })();

    // ─── Calculate Schedule Button ────────────────────────────────────────────
    document.getElementById('calculate-schedule-btn')?.addEventListener('click', async () => {
      const projectStartDate = projectPlannedStartDate;
      if (!projectStartDate) {
        // No start date — show modal to collect it
        document.getElementById('schedule-calc-modal')?.classList.remove('hidden');
        return;
      }
      // Has start date — recalculate directly
      await runScheduleCalculation(null);
    });

    async function runScheduleCalculation(newStartDate) {
      const btn = document.getElementById('calculate-schedule-btn');
      if (btn) { btn.disabled = true; btn.textContent = 'Calculating...'; }
      try {
        const payload = { action: 'recalculate', project_id: projectId };
        if (newStartDate) payload.action = 'update_start_date';
        if (newStartDate) payload.planned_start_date = newStartDate;
        const res = await fetch('/workspace/api/project-scheduling', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (data.success) {
          window.location.reload();
        } else {
          alert(data.error || 'Schedule calculation failed.');
        }
      } catch (e) {
        alert('Request failed. Please try again.');
      } finally {
        if (btn) { btn.disabled = false; btn.innerHTML = '<svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z"/></svg> Calculate Schedule'; }
      }
    }

    // Schedule modal handlers
    document.getElementById('sched-modal-backdrop')?.addEventListener('click', () => {
      document.getElementById('schedule-calc-modal')?.classList.add('hidden');
    });
    document.getElementById('sched-modal-cancel')?.addEventListener('click', () => {
      document.getElementById('schedule-calc-modal')?.classList.add('hidden');
    });
    document.getElementById('sched-modal-confirm')?.addEventListener('click', async () => {
      const dateInput = document.getElementById('sched-start-date');
      const startDate = dateInput?.value;
      if (!startDate) {
        const errEl = document.getElementById('sched-modal-error');
        if (errEl) { errEl.textContent = 'Start date is required.'; errEl.classList.remove('hidden'); }
        return;
      }
      document.getElementById('schedule-calc-modal')?.classList.add('hidden');
      await runScheduleCalculation(startDate);
    });

  })();<\/script><script>
    (function() {
      // ─── Download Project Report button ─────────────────────
      const btn = document.getElementById('download-project-report-btn');
      if (btn) {
        const label = document.getElementById('download-report-label');
        let downloading = false;

        btn.addEventListener('click', async function() {
          if (downloading) return;
          downloading = true;
          const originalText = label.textContent;
          label.textContent = 'Downloading...';
          btn.disabled = true;
          btn.classList.add('opacity-60', 'cursor-wait');

          try {
            const projectId = btn.getAttribute('data-project-id');
            const response = await fetch('/workspace/api/project-report-export?project_id=' + encodeURIComponent(projectId));

            if (!response.ok) {
              const err = await response.json().catch(() => ({ error: 'Export failed' }));
              throw new Error(err.error || 'Export failed');
            }

            const blob = await response.blob();
            const disposition = response.headers.get('Content-Disposition') || '';
            const filenameMatch = disposition.match(/filename="([^"]+)"/);
            const filename = filenameMatch ? filenameMatch[1] : 'project-report.xlsx';

            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
          } catch (e) {
            alert('Export failed: ' + (e.message || 'Unknown error'));
          } finally {
            downloading = false;
            label.textContent = originalText;
            btn.disabled = false;
            btn.classList.remove('opacity-60', 'cursor-wait');
          }
        });
      }


    })();
  <\/script>` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/projects/[id]/index.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/projects/[id]/index.astro";
var $$url = "/workspace/projects/[id]/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/projects/[id]/index@_@astro
var page = () => _id__exports;
//#endregion
export { page };
