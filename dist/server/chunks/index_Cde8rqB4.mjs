globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, d as renderTemplate, h as maybeRenderHead, i as renderComponent, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { t as renderScript } from "./script_DzCPLj4K.mjs";
import { _ as toAccessType, d as getTemplateSteps, o as getDepartmentLabelsMap, s as getKpiProfile } from "./template-service_BnaU4rYa.mjs";
import { d as resolveAccessType, s as getWorkflowRole } from "./rbac_DWywGumT.mjs";
import { n as getUserTier } from "./workspaces_m_0X52JV.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_0OIamtv0.mjs";
import { n as formatCompactCurrency } from "./currency_CizZX6rH.mjs";
import { c as ownerGroupInClause, i as WORKFLOW_OWNER_GROUPS, l as todayIST, n as REMINDER_SQL, r as SQL, s as ownerGroupCsv, t as DATE_NOW_IST } from "./rfq-filters_D9WueRMs.mjs";
import { n as rfqProvider, r as WorkQueueEngine, t as projectProvider } from "./project-provider_gGfbzPJS.mjs";
import { i as loadWorkQueue } from "./work-queue_unlxXv_R.mjs";
import { r as getStageLabel } from "./rfq-pipeline_CGcsoR_6.mjs";
import { i as waitingOn } from "./pd-monitor_CIEXlntC.mjs";
import { env } from "cloudflare:workers";
//#region src/lib/kpi/profile-queries.ts
/**
* profile-queries.ts
*
* Template-driven KPI query service.
* Generates KPI data dynamically from the workflow template configuration,
* replacing hardcoded department-specific queries in each dashboard component.
*/
/**
* Get parallel department KPI data.
* Replaces hardcoded LIKE '%Manufacturing%' patterns in PdDashboard.
* Returns an array of {label, count} for each parallel department with pending tasks.
*/
async function getParallelDeptKpis(db, companyId, steps) {
	const parallelDepts = (steps ?? await getTemplateSteps(db, companyId)).filter((s) => s.is_parallel === 1);
	if (!parallelDepts || parallelDepts.length === 0) return [];
	const deptNames = parallelDepts.map((d) => d.department_name);
	const placeholders = deptNames.map(() => "?").join(", ");
	const rows = await db.prepare(`SELECT d.department_name, COUNT(*) as c
       FROM rfq_department_tasks dt
       JOIN departments d ON dt.department_id = d.id
       WHERE dt.company_id = ? AND dt.status = 'assigned'
         AND d.department_name IN (${placeholders})
       GROUP BY d.department_name`).bind(companyId, ...deptNames).all();
	const countMap = /* @__PURE__ */ new Map();
	for (const row of rows.results) countMap.set(row.department_name, row.c);
	return parallelDepts.map((dept) => ({
		label: dept.department_name,
		code: toAccessType(dept.department_name),
		count: countMap.get(dept.department_name) ?? 0
	}));
}
/**
* Build department bottleneck data dynamically from template.
* Replaces hardcoded bottleneck labels in MgmtDashboard.
* Returns stage groups with their RFQ counts.
*/
async function getDepartmentBottlenecks(db, companyId, steps) {
	const resolvedSteps = steps ?? await getTemplateSteps(db, companyId);
	const sequential = resolvedSteps.filter((s) => s.is_parallel === 0);
	const parallel = resolvedSteps.filter((s) => s.is_parallel === 1);
	const stageGroups = [];
	if (sequential.length >= 1) stageGroups.push({
		label: sequential[0].department_name,
		code: toAccessType(sequential[0].department_name),
		statuses: ["new", "rfq_received"]
	});
	if (sequential.length >= 2) stageGroups.push({
		label: sequential[1].department_name,
		code: toAccessType(sequential[1].department_name),
		statuses: [
			"reviewing",
			"rfq_preparation",
			"consolidation",
			"development_consolidation"
		]
	});
	if (parallel.length > 0) stageGroups.push({
		label: "Parallel Reviews",
		code: "parallel_review",
		statuses: ["parallel_review", "department_reviews"]
	});
	const parallelSeqs = parallel.map((s) => s.sequence);
	const maxParallelSeq = parallelSeqs.length > 0 ? Math.max(...parallelSeqs) : 1;
	const postParallel = sequential.find((s) => s.screen_key === "cost_entry") || sequential.find((s) => s.sequence > maxParallelSeq && s.screen_key !== "management_approval" && s.screen_key !== "submission");
	if (postParallel) stageGroups.push({
		label: postParallel.department_name,
		code: toAccessType(postParallel.department_name),
		statuses: [
			"costing",
			"pricing_review",
			"quote_ready",
			"quote_preparation"
		]
	});
	const mgmtStep = sequential.find((s) => s.screen_key === "management_approval") || sequential.filter((s) => s.screen_key !== "submission" && s.id !== postParallel?.id).pop();
	if (mgmtStep && (!postParallel || mgmtStep.id !== postParallel.id)) stageGroups.push({
		label: mgmtStep.department_name,
		code: toAccessType(mgmtStep.department_name),
		statuses: ["management_review"]
	});
	stageGroups.push({
		label: "Quote Submitted",
		code: "quote_sent",
		statuses: ["quote_sent", "quote_submitted"]
	});
	const allStatuses = stageGroups.flatMap((g) => g.statuses);
	const placeholders = allStatuses.map(() => "?").join(", ");
	const rows = await db.prepare(`SELECT status, COUNT(*) as c FROM rfqs WHERE company_id = ? AND status IN (${placeholders}) GROUP BY status`).bind(companyId, ...allStatuses).all();
	const countMap = /* @__PURE__ */ new Map();
	for (const row of rows.results) countMap.set(row.status, row.c);
	return stageGroups.map((group) => ({
		label: group.label,
		code: group.code,
		count: group.statuses.reduce((sum, s) => sum + (countMap.get(s) ?? 0), 0),
		statuses: group.statuses
	}));
}
/**
* Get workflow status group counts for the intake (BD) dashboard.
* Replaces the hardcoded WORKFLOW_OWNER_GROUPS usage in BdDashboard.
*/
async function getWorkflowStatusCounts(db, companyId, steps) {
	const resolvedSteps = steps ?? await getTemplateSteps(db, companyId);
	const sequential = resolvedSteps.filter((s) => s.is_parallel === 0);
	const parallel = resolvedSteps.filter((s) => s.is_parallel === 1);
	const workflowGroups = [];
	if (sequential.length >= 1) workflowGroups.push({
		label: sequential[0].department_name,
		code: toAccessType(sequential[0].department_name),
		statuses: ["new", "rfq_received"],
		color: "text-blue-400"
	});
	if (sequential.length >= 2) workflowGroups.push({
		label: sequential[1].department_name,
		code: toAccessType(sequential[1].department_name),
		statuses: [
			"reviewing",
			"rfq_preparation",
			"consolidation",
			"development_consolidation"
		],
		color: "text-indigo-400"
	});
	if (parallel.length > 0) workflowGroups.push({
		label: "Parallel Reviews",
		code: "parallel_review",
		statuses: ["parallel_review", "department_reviews"],
		color: "text-purple-400"
	});
	const parallelSeqs = parallel.map((s) => s.sequence);
	const maxParallelSeq = parallelSeqs.length > 0 ? Math.max(...parallelSeqs) : 1;
	const postParallel = sequential.find((s) => s.screen_key === "cost_entry") || sequential.find((s) => s.sequence > maxParallelSeq && s.screen_key !== "management_approval" && s.screen_key !== "submission");
	if (postParallel) workflowGroups.push({
		label: postParallel.department_name,
		code: toAccessType(postParallel.department_name),
		statuses: [
			"costing",
			"pricing_review",
			"quote_ready",
			"quote_preparation"
		],
		color: "text-amber-400"
	});
	const mgmtStep = sequential.find((s) => s.screen_key === "management_approval") || sequential.filter((s) => s.screen_key !== "submission" && s.id !== postParallel?.id).pop();
	if (mgmtStep && (!postParallel || mgmtStep.id !== postParallel.id)) workflowGroups.push({
		label: mgmtStep.department_name,
		code: toAccessType(mgmtStep.department_name),
		statuses: ["management_review"],
		color: "text-orange-400"
	});
	if (sequential.length >= 1) workflowGroups.push({
		label: "Awaiting Customer Decision",
		code: "customer_decision",
		statuses: ["quote_sent", "quote_submitted"],
		color: "text-teal-400"
	});
	const allStatuses = workflowGroups.flatMap((g) => g.statuses);
	const placeholders = allStatuses.map(() => "?").join(", ");
	const rows = await db.prepare(`SELECT status, COUNT(*) as c FROM rfqs WHERE company_id = ? AND status IN (${placeholders}) GROUP BY status`).bind(companyId, ...allStatuses).all();
	const countMap = /* @__PURE__ */ new Map();
	for (const row of rows.results) countMap.set(row.status, row.c);
	return workflowGroups.map((group) => ({
		label: group.label,
		code: group.code,
		count: group.statuses.reduce((sum, s) => sum + (countMap.get(s) ?? 0), 0),
		statuses: group.statuses,
		color: group.color
	}));
}
//#endregion
//#region src/components/WorkQueue.astro
createAstro("https://mfgcal.com");
var $$WorkQueue = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$WorkQueue;
	const { items, role, today, waitingItems = [] } = Astro.props;
	const topItems = items.slice(0, 5);
	const hasMore = items.length > 5;
	function getDueStatus(targetDate) {
		if (!targetDate) return {
			label: "No Due Date",
			color: "text-gray-400",
			icon: "⚪"
		};
		const diff = Math.round(((/* @__PURE__ */ new Date(targetDate + "T00:00:00Z")).getTime() - (/* @__PURE__ */ new Date(today + "T00:00:00Z")).getTime()) / 864e5);
		if (diff < -1) return {
			label: `Overdue by ${Math.abs(diff)} Days`,
			color: "text-red-400",
			icon: "🔴"
		};
		if (diff === -1) return {
			label: "Overdue by 1 Day",
			color: "text-red-400",
			icon: "🔴"
		};
		if (diff === 0) return {
			label: "Due Today",
			color: "text-orange-400",
			icon: "🟠"
		};
		if (diff === 1) return {
			label: "Due Tomorrow",
			color: "text-amber-400",
			icon: "🟡"
		};
		return {
			label: `${diff} Days Left`,
			color: "text-green-400",
			icon: "🟢"
		};
	}
	const priorityConfig = {
		critical: {
			label: "Critical",
			color: "bg-red-500/15 text-red-400 border-red-500/30"
		},
		high: {
			label: "High",
			color: "bg-red-500/10 text-red-400 border-red-500/20"
		},
		medium: {
			label: "Medium",
			color: "bg-orange-500/10 text-orange-400 border-orange-500/20"
		},
		low: {
			label: "Low",
			color: "bg-green-500/10 text-green-400 border-green-500/20"
		}
	};
	function getPartName(r) {
		if (r.part_name && r.part_name.trim()) return r.part_name.trim();
		if (r.project_name && r.project_name.trim()) return r.project_name.trim();
		return "";
	}
	return renderTemplate`${maybeRenderHead($$result)}<div class="bg-surface-card border border-border rounded-xl overflow-hidden"><div class="px-4 py-2.5 border-b border-border flex items-center justify-between"><h2 class="text-sm font-semibold flex items-center gap-2"><svg class="w-4 h-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"></path></svg>My Work Queue${items.length > 0 && renderTemplate`<span class="text-[10px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary font-medium">${items.length}</span>`}</h2>${items.length > 0 && renderTemplate`<a href="/workspace/queue/" class="text-xs text-primary hover:underline font-medium">View All →</a>`}</div>${topItems.length === 0 ? renderTemplate`<div class="px-6 py-10 text-center"><div class="w-12 h-12 mx-auto mb-3 rounded-full bg-success/10 flex items-center justify-center"><svg class="w-6 h-6 text-success" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"></path></svg></div><p class="text-sm font-semibold text-text-primary">You're all caught up!</p><p class="text-xs text-text-muted mt-1">No RFQs currently require your attention.</p></div>` : renderTemplate`<div class="divide-y divide-border/40">${topItems.map((r, idx) => {
		const due = getDueStatus(r.target_date || r.quote_submission_due_date || null);
		const pri = priorityConfig[r.priority] || priorityConfig.medium;
		const isFirst = idx === 0;
		const partName = getPartName(r);
		return renderTemplate`<a${addAttribute(`/workspace/rfqs/${r.id}/`, "href")}${addAttribute([
			"flex items-center gap-3 px-4 py-2.5 cursor-pointer transition-all duration-150 hover:bg-surface-elevated/60 group relative",
			isFirst && "bg-primary/[0.04] border-l-[3px] border-l-primary",
			!isFirst && "border-l-[3px] border-l-transparent"
		], "class:list")}><div class="shrink-0 w-5 flex items-center justify-center"><span class="text-sm leading-none">${due.icon}</span></div><div class="flex-1 min-w-0"><div class="flex items-center gap-2"><span class="text-xs font-bold text-primary">${r.rfq_number}</span>${isFirst && renderTemplate`<span class="px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/25 uppercase tracking-wide leading-none">⭐ Next</span>`}<span${addAttribute(["px-1.5 py-0.5 rounded text-[9px] font-medium border leading-none", pri.color], "class:list")}>${pri.label}</span></div><div class="flex items-baseline gap-1.5 mt-0.5">${partName && renderTemplate`<span class="text-[11px] text-text-primary font-medium truncate">${partName}</span>`}${partName && r.customer_name && renderTemplate`<span class="text-[10px] text-text-muted">·</span>`}<span class="text-[10px] text-text-muted truncate">${r.customer_name || ""}</span></div></div><div class="shrink-0 hidden sm:block text-right"><span${addAttribute(["text-[10px] font-semibold whitespace-nowrap", due.color], "class:list")}>${due.label}</span></div><span class="shrink-0 w-[52px] py-1.5 rounded-lg bg-primary/10 text-primary text-[11px] font-semibold text-center group-hover:bg-primary/20 transition-colors">Open</span></a>`;
	})}</div>`}${hasMore && renderTemplate`<div class="px-4 py-2 border-t border-border bg-surface-elevated/30 text-center"><a href="/workspace/queue/" class="text-xs text-primary font-medium hover:underline">View All ${items.length} Items →</a></div>`}</div>`;
}, "C:/Sheet Metal Calculator/src/components/WorkQueue.astro", void 0);
//#endregion
//#region src/components/PersonalNotifications.astro
createAstro("https://mfgcal.com");
var $$PersonalNotifications = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$PersonalNotifications;
	const { notifications } = Astro.props;
	const typeIcons = {
		overdue: "🚨",
		due_today: "⚠️",
		due_tomorrow: "📅",
		due_3days: "🔔"
	};
	function timeAgo(date) {
		const d = Date.now() - new Date(date).getTime();
		const m = Math.floor(d / 6e4);
		if (m < 60) return `${m}m ago`;
		const h = Math.floor(m / 60);
		if (h < 24) return `${h}h ago`;
		return `${Math.floor(h / 24)}d ago`;
	}
	return renderTemplate`${maybeRenderHead($$result)}<div class="bg-surface-card border border-border rounded-xl"><div class="p-3 border-b border-border flex items-center justify-between"><h3 class="text-xs font-semibold flex items-center gap-1.5"><svg class="w-3.5 h-3.5 text-warning" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0"></path></svg>Notifications${notifications.length > 0 && renderTemplate`<span class="px-1.5 py-0.5 rounded-full bg-danger/10 text-danger text-[10px] font-medium">${notifications.length}</span>`}</h3></div><div class="max-h-[220px] overflow-y-auto">${notifications.length === 0 ? renderTemplate`<div class="p-4 text-center"><p class="text-xs text-text-muted">✅ No new notifications</p></div>` : renderTemplate`<div class="divide-y divide-border">${notifications.map((n) => renderTemplate`<a${addAttribute(n.link || "#", "href")} class="block px-3 py-2 hover:bg-surface-elevated transition-colors"><div class="flex items-start gap-2"><span class="text-sm shrink-0">${typeIcons[n.type] || "🔔"}</span><div class="flex-1 min-w-0"><p class="text-xs font-medium truncate">${n.title}</p><p class="text-[10px] text-text-muted truncate">${n.message}</p><p class="text-[10px] text-text-muted mt-0.5">${timeAgo(n.created_at)}</p></div></div></a>`)}</div>`}</div></div>`;
}, "C:/Sheet Metal Calculator/src/components/PersonalNotifications.astro", void 0);
//#endregion
//#region src/components/MyWorkWidget.astro
createAstro("https://mfgcal.com");
var $$MyWorkWidget = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$MyWorkWidget;
	const { items = [], summary } = Astro.props;
	const topItems = items.slice(0, 5);
	const hasMore = summary ? summary.total > 5 : items.length > 5;
	const sourceIcons = {
		rfq: {
			icon: "📋",
			label: "RFQ"
		},
		project_activity: {
			icon: "🔧",
			label: "Activity"
		},
		approval: {
			icon: "✅",
			label: "Approval"
		}
	};
	const priorityConfig = {
		critical: { color: "bg-red-500/15 text-red-400 border-red-500/30" },
		high: { color: "bg-red-500/10 text-red-400 border-red-500/20" },
		medium: { color: "bg-orange-500/10 text-orange-400 border-orange-500/20" },
		low: { color: "bg-green-500/10 text-green-400 border-green-500/20" }
	};
	function getDueLabel(item) {
		if (item.sla === "Overdue" || item.sla === "Critical") {
			const days = item.remaining_days != null ? Math.abs(item.remaining_days) : 0;
			return {
				label: days > 0 ? `${days}d overdue` : "Overdue",
				color: "text-red-400",
				icon: "🔴"
			};
		}
		if (item.sla === "Due Today") return {
			label: "Due Today",
			color: "text-orange-400",
			icon: "🟠"
		};
		if (item.sla === "Due Tomorrow") return {
			label: "Due Tomorrow",
			color: "text-amber-400",
			icon: "🟡"
		};
		if (item.sla === "At Risk") return {
			label: `${item.remaining_days || 0}d left`,
			color: "text-amber-400",
			icon: "🟡"
		};
		if (item.remaining_days != null && item.remaining_days >= 0) return {
			label: `${item.remaining_days}d left`,
			color: "text-green-400",
			icon: "🟢"
		};
		if (item.source === "approval") return {
			label: `${item.age_days}d pending`,
			color: "text-amber-400",
			icon: "🟡"
		};
		return {
			label: "On Track",
			color: "text-green-400",
			icon: "🟢"
		};
	}
	return renderTemplate`${maybeRenderHead($$result)}<div class="bg-surface-card border border-border rounded-xl overflow-hidden" data-widget="my-work"><!-- Header --><div class="px-4 py-2.5 border-b border-border flex items-center justify-between"><h2 class="text-sm font-semibold flex items-center gap-2"><svg class="w-4 h-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"></path></svg>My Work${summary && summary.total > 0 && renderTemplate`<span class="text-[10px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary font-medium">${summary.total}</span>`}</h2><a href="/workspace/my-work/" class="text-xs text-primary hover:underline font-medium">Open My Work →</a></div><!-- Items -->${topItems.length === 0 ? renderTemplate`<div class="px-6 py-10 text-center"><div class="w-12 h-12 mx-auto mb-3 rounded-full bg-success/10 flex items-center justify-center"><svg class="w-6 h-6 text-success" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"></path></svg></div><p class="text-sm font-semibold text-text-primary">You're all caught up!</p><p class="text-xs text-text-muted mt-1">No items require your attention right now.</p></div>` : renderTemplate`<div class="divide-y divide-border/40">${topItems.map((item, idx) => {
		const due = getDueLabel(item);
		priorityConfig[item.priority] || priorityConfig.medium;
		const src = sourceIcons[item.source] || sourceIcons.project_activity;
		const isFirst = idx === 0;
		return renderTemplate`<a${addAttribute(item.action_href, "href")}${addAttribute([
			"flex items-center gap-3 px-4 py-2.5 cursor-pointer transition-all duration-150 hover:bg-surface-elevated/60 group relative",
			isFirst && "bg-primary/[0.04] border-l-[3px] border-l-primary",
			!isFirst && "border-l-[3px] border-l-transparent"
		], "class:list")}><!-- Due icon --><div class="shrink-0 w-5 flex items-center justify-center"><span class="text-sm leading-none">${due.icon}</span></div><!-- Content --><div class="flex-1 min-w-0"><div class="flex items-center gap-2"><span class="text-[10px] leading-none"${addAttribute(src.label, "title")}>${src.icon}</span><span class="text-xs font-bold text-text truncate">${item.title}</span>${isFirst && renderTemplate`<span class="px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/25 uppercase tracking-wide leading-none shrink-0">⭐ Next</span>`}</div><div class="flex items-baseline gap-1.5 mt-0.5">${item.subtitle && renderTemplate`<span class="text-[10px] text-text-muted truncate">${item.subtitle}</span>`}</div></div><!-- Due status --><div class="shrink-0 hidden sm:block text-right"><span${addAttribute(["text-[10px] font-semibold whitespace-nowrap", due.color], "class:list")}>${due.label}</span></div><!-- Action button --><span class="shrink-0 w-[52px] py-1.5 rounded-lg bg-primary/10 text-primary text-[11px] font-semibold text-center group-hover:bg-primary/20 transition-colors truncate">${item.action_label || "Open"}</span></a>`;
	})}</div>`}<!-- Footer with summary -->${summary && (summary.overdue > 0 || summary.pending_approvals > 0 || summary.submitted_awaiting > 0) && renderTemplate`<div class="px-4 py-2 border-t border-border bg-surface-elevated/30 flex items-center justify-between"><div class="flex items-center gap-3 text-[10px] text-text-muted">${summary.overdue > 0 && renderTemplate`<span class="text-red-400 font-medium">${summary.overdue} overdue</span>`}${summary.due_today > 0 && renderTemplate`<span class="text-orange-400 font-medium">${summary.due_today} due today</span>`}${summary.pending_approvals > 0 && renderTemplate`<span class="text-amber-400 font-medium">${summary.pending_approvals} approvals</span>`}${summary.submitted_awaiting > 0 && renderTemplate`<span class="text-blue-400 font-medium">${summary.submitted_awaiting} waiting</span>`}</div>${hasMore && renderTemplate`<a href="/workspace/my-work/" class="text-[10px] text-primary font-medium hover:underline">View All →</a>`}</div>`}${!summary && hasMore && renderTemplate`<div class="px-4 py-2 border-t border-border bg-surface-elevated/30 text-center"><a href="/workspace/my-work/" class="text-xs text-primary font-medium hover:underline">View All Items →</a></div>`}</div>`;
}, "C:/Sheet Metal Calculator/src/components/MyWorkWidget.astro", void 0);
//#endregion
//#region src/components/BdDashboard.astro
createAstro("https://mfgcal.com");
var $$BdDashboard = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$BdDashboard;
	const { user, db, templateSteps } = Astro.props;
	const today = todayIST();
	const WF = WORKFLOW_OWNER_GROUPS;
	const [companyOpen, myActive, createdMonth, dueToday, dueWeek, overdue, wfBD, wfPD, wfParallel, wfPricing, wfMgmt, wfDecision, pipelineVal] = await Promise.all([
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND ${SQL.active}`).bind(user.company_id).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND user_id = ? AND COALESCE(is_draft,0) = 0 AND ${SQL.active}`).bind(user.company_id, user.id).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND strftime('%Y-%m', created_at) = strftime('%Y-%m', ${DATE_NOW_IST})`).bind(user.company_id).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND quote_submission_due_date = ${DATE_NOW_IST} AND ${SQL.active}`).bind(user.company_id).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND ${SQL.dueThisWeek}`).bind(user.company_id).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND ${SQL.overdue}`).bind(user.company_id).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND ${ownerGroupInClause(WF.business_development)}`).bind(user.company_id).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND ${ownerGroupInClause(WF.product_development)}`).bind(user.company_id).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND ${ownerGroupInClause(WF.parallel_review)}`).bind(user.company_id).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND ${ownerGroupInClause(WF.customer_pricing)}`).bind(user.company_id).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND ${ownerGroupInClause(WF.management)}`).bind(user.company_id).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND ${ownerGroupInClause(WF.customer_decision)}`).bind(user.company_id).first(),
		db.prepare(`SELECT COALESCE(SUM(COALESCE(total_quote_value, estimated_value)),0) as v FROM rfqs WHERE company_id = ? AND ${SQL.pipeline}`).bind(user.company_id).first()
	]);
	const kpi1 = {
		myActive: myActive?.c || 0,
		companyOpen: companyOpen?.c || 0,
		createdMonth: createdMonth?.c || 0,
		dueToday: dueToday?.c || 0,
		dueWeek: dueWeek?.c || 0,
		overdue: overdue?.c || 0,
		wfBD: wfBD?.c || 0,
		wfPD: wfPD?.c || 0,
		wfParallel: wfParallel?.c || 0,
		wfPricing: wfPricing?.c || 0,
		wfMgmt: wfMgmt?.c || 0,
		wfDecision: wfDecision?.c || 0,
		pipelineVal: pipelineVal?.v || 0
	};
	const dynamicWfCounts = await getWorkflowStatusCounts(db, user.company_id, templateSteps);
	const [wonMonth, lostMonth, wonAll, lostAll, avgVal, avgAgeRow, cycleTimeRow, revenueWon] = await Promise.all([
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE user_id = ? AND status = 'won' AND strftime('%Y-%m', updated_at) = strftime('%Y-%m', ${DATE_NOW_IST})`).bind(user.id).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE user_id = ? AND status = 'lost' AND strftime('%Y-%m', updated_at) = strftime('%Y-%m', ${DATE_NOW_IST})`).bind(user.id).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE user_id = ? AND status = 'won'`).bind(user.id).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE user_id = ? AND status = 'lost'`).bind(user.id).first(),
		db.prepare(`SELECT AVG(estimated_value) as v FROM rfqs WHERE company_id = ? AND estimated_value > 0`).bind(user.company_id).first(),
		db.prepare(`SELECT AVG(CASE WHEN julianday(${DATE_NOW_IST}) - julianday(created_at) > 0 THEN julianday(${DATE_NOW_IST}) - julianday(created_at) ELSE NULL END) as d, COUNT(*) as c FROM rfqs WHERE company_id = ? AND ${SQL.active} AND created_at <= ${DATE_NOW_IST}`).bind(user.company_id).first(),
		db.prepare(`SELECT AVG(julianday(COALESCE(won_at, updated_at)) - julianday(created_at)) as d, COUNT(*) as c FROM rfqs WHERE user_id = ? AND status IN ('quote_sent','won','lost') AND julianday(COALESCE(won_at, updated_at)) > julianday(created_at)`).bind(user.id).first(),
		db.prepare(`SELECT COALESCE(SUM(COALESCE(total_quote_value, estimated_value)),0) as v FROM rfqs WHERE user_id = ? AND status = 'won'`).bind(user.id).first()
	]);
	const wonAllN = wonAll?.c || 0;
	const lostAllN = lostAll?.c || 0;
	const avgAgeDays = avgAgeRow?.d != null && avgAgeRow.d >= 0 ? Math.round(avgAgeRow.d) : null;
	const cycleTimeDays = cycleTimeRow?.d != null && cycleTimeRow.c > 0 ? Math.round(cycleTimeRow.d) : null;
	const kpi2 = {
		wonMonth: wonMonth?.c || 0,
		lostMonth: lostMonth?.c || 0,
		winRate: wonAllN + lostAllN > 0 ? Math.round(wonAllN / (wonAllN + lostAllN) * 100) : null,
		avgVal: Math.round(avgVal?.v || 0),
		revenueWon: revenueWon?.v || 0,
		pipelineVal: kpi1.pipelineVal
	};
	const workQueue = await db.prepare(`
  SELECT r.id, r.rfq_number, r.part_name, r.status, r.priority, r.quote_submission_due_date, r.estimated_value, r.created_at, r.updated_at, c.company_name as customer_name
  FROM rfqs r LEFT JOIN customers c ON r.customer_id = c.id
  WHERE r.company_id = ? AND COALESCE(r.is_draft,0) = 0 AND r.user_id = ?
    AND (
      r.status IN ('quote_sent')
      OR EXISTS (
        SELECT 1 FROM workflow_instances wi
        JOIN workflow_template_steps wts ON wi.current_step_id = wts.id
        WHERE wi.rfq_id = r.id AND wi.company_id = r.company_id
          AND wi.status = 'active' AND wts.screen_key = 'submission'
      )
    )
  ORDER BY
    CASE WHEN r.quote_submission_due_date < ${DATE_NOW_IST} THEN 0
         WHEN r.quote_submission_due_date = ${DATE_NOW_IST} THEN 1
         WHEN r.priority = 'critical' THEN 2
         WHEN r.priority = 'high' THEN 3
         WHEN r.quote_submission_due_date <= date('now','+5 hours','+30 minutes','+1 day') THEN 4
         ELSE 5 END,
    r.quote_submission_due_date ASC NULLS LAST
  LIMIT 20
`).bind(user.company_id, user.id).all();
	const OWNER_LABELS = {
		reviewing: "Product Development",
		parallel_review: "Dept Review",
		consolidation: "PD Consolidation",
		costing: "Customer Pricing",
		management_review: "Management",
		quote_ready: "Customer Pricing"
	};
	const waitingWithLabels = ((await db.prepare(`
  SELECT r.id, r.rfq_number, r.status, r.updated_at, r.quote_submission_due_date, c.company_name as customer_name
  FROM rfqs r LEFT JOIN customers c ON r.customer_id = c.id
  WHERE r.company_id = ? AND r.status IN ('reviewing','parallel_review','consolidation','costing','management_review','quote_ready')
  ORDER BY r.updated_at ASC LIMIT 15
`).bind(user.company_id).all()).results || []).map((r) => ({
		...r,
		owner_label: OWNER_LABELS[r.status] || r.status
	}));
	const recentActivity = await db.prepare("SELECT type, entity_type, description, created_at FROM activity WHERE user_id = ? ORDER BY created_at DESC LIMIT 20").bind(user.id).all();
	const [overdueList, dueTodayList] = await Promise.all([db.prepare(`SELECT r.id, r.rfq_number, r.quote_submission_due_date, c.company_name FROM rfqs r LEFT JOIN customers c ON r.customer_id = c.id WHERE r.company_id = ? AND ${REMINDER_SQL.overdue} ORDER BY r.quote_submission_due_date ASC LIMIT 10`).bind(user.company_id).all(), db.prepare(`SELECT r.id, r.rfq_number, r.quote_submission_due_date, c.company_name FROM rfqs r LEFT JOIN customers c ON r.customer_id = c.id WHERE r.company_id = ? AND ${REMINDER_SQL.dueToday} ORDER BY r.rfq_number LIMIT 10`).bind(user.company_id).all()]);
	const personalNotifs = await db.prepare("SELECT id, type, title, message, link, created_at FROM notifications WHERE user_id = ? AND is_read = 0 ORDER BY created_at DESC LIMIT 10").bind(user.id).all().catch(() => ({ results: [] }));
	const cc = (v) => formatCompactCurrency(v, "INR");
	const STAGE_LABELS = {
		new: "BD",
		reviewing: "Product Dev",
		parallel_review: "Dept Review",
		consolidation: "Consolidation",
		costing: "Pricing",
		management_review: "Mgmt Review",
		quote_ready: "Quote Ready",
		quote_sent: "Quote Sent"
	};
	function timeAgo(date) {
		const diff = Date.now() - new Date(date).getTime();
		const mins = Math.floor(diff / 6e4);
		if (mins < 60) return `${mins}m ago`;
		const hrs = Math.floor(mins / 60);
		if (hrs < 24) return `${hrs}h ago`;
		return `${Math.floor(hrs / 24)}d ago`;
	}
	function humanize(desc) {
		const m = desc.match(/Status changed:\s*(\w+)\s*→\s*(\w+)/i);
		if (m) return `${STAGE_LABELS[m[1]] || m[1].replace(/_/g, " ")} → ${STAGE_LABELS[m[2]] || m[2].replace(/_/g, " ")}`;
		return desc.replace(/\b([a-z]+_[a-z_]+)\b/g, (x) => STAGE_LABELS[x] || x.replace(/_/g, " "));
	}
	function formatKpiDays(val) {
		if (val == null) return "—";
		return `${val}d`;
	}
	let myWorkItems = [];
	let myWorkSummary = null;
	try {
		const engine = new WorkQueueEngine();
		engine.registerProvider(rfqProvider);
		engine.registerProvider(projectProvider);
		const accessType = resolveAccessType(user);
		const result = await engine.execute({
			scope: "user",
			company_id: user.company_id,
			user_id: user.id,
			department_id: user.department || void 0,
			access_type: accessType,
			db
		}, {
			per_page: 5,
			sort: "urgency"
		});
		myWorkItems = result.items;
		myWorkSummary = result.summary;
	} catch (e) {}
	return renderTemplate`${maybeRenderHead($$result)}<!-- SECTION 1 — Primary KPI Cards --><div class="space-y-6"><div><h2 class="text-xs font-semibold uppercase tracking-wider text-text-muted mb-3">Today's Priorities</h2><div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3"><a href="/workspace/rfqs/?mine=1&status=open" class="bg-surface-card border border-border rounded-lg p-3 hover:border-primary/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">My RFQs</p><p class="text-2xl font-bold mt-1 text-primary">${kpi1.myActive}</p></a><a href="/workspace/rfqs/?status=open" class="bg-surface-card border border-border rounded-lg p-3 hover:border-primary/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">Total Open RFQs (Company)</p><p class="text-2xl font-bold mt-1">${kpi1.companyOpen}</p></a><a href="/workspace/rfqs/?rfq_date=this_month" class="bg-surface-card border border-border rounded-lg p-3 hover:border-primary/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">New This Month</p><p class="text-2xl font-bold mt-1">${kpi1.createdMonth}</p></a><a href="/workspace/rfqs/?due_date=due_today"${addAttribute(["bg-surface-card border rounded-lg p-3 hover:bg-surface-elevated transition-colors", kpi1.dueToday === 0 ? "border-success/30" : kpi1.dueToday <= 5 ? "border-warning/50" : "border-danger/50"], "class:list")}><p class="text-text-muted text-xs">Due Today</p><p${addAttribute(["text-2xl font-bold mt-1", kpi1.dueToday === 0 ? "text-success" : kpi1.dueToday <= 5 ? "text-warning" : "text-danger"], "class:list")}>${kpi1.dueToday}</p></a><a href="/workspace/rfqs/?due_date=due_this_week&status=open" class="bg-surface-card border border-warning/30 rounded-lg p-3 hover:border-warning/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">Due This Week</p><p class="text-2xl font-bold mt-1 text-warning">${kpi1.dueWeek}</p></a><a href="/workspace/rfqs/?due_date=overdue&status=open"${addAttribute(["bg-surface-card border rounded-lg p-3 hover:bg-surface-elevated transition-colors", kpi1.overdue > 0 ? "border-danger/50 bg-danger/5" : "border-border"], "class:list")}><p class="text-text-muted text-xs">Overdue</p><p${addAttribute(["text-2xl font-bold mt-1", kpi1.overdue > 0 ? "text-danger animate-pulse" : ""], "class:list")}>${kpi1.overdue}</p></a></div></div><div><div class="flex items-center justify-between mb-3"><h2 class="text-xs font-semibold uppercase tracking-wider text-text-muted">Workflow Status</h2><span class="text-[10px] text-text-muted">Totals to ${kpi1.companyOpen} Open RFQ${kpi1.companyOpen !== 1 ? "s" : ""}</span></div><div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">${dynamicWfCounts.map((wf) => renderTemplate`<a${addAttribute(`/workspace/rfqs/?status_in=${wf.statuses.join(",")}`, "href")}${addAttribute(`bg-surface-card border border-border rounded-lg p-3 hover:border-primary/50 hover:bg-surface-elevated transition-colors`, "class")}><p class="text-text-muted text-xs">With ${wf.label}</p><p${addAttribute(`text-2xl font-bold mt-1 ${wf.color}`, "class")}>${wf.count}</p></a>`)}</div></div><!-- SECTION 2 — Performance KPIs --><div><h2 class="text-xs font-semibold uppercase tracking-wider text-text-muted mb-3">Performance</h2><div class="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 gap-2"><a href="/workspace/rfqs/?status=won&rfq_date=this_month" class="bg-surface-card border border-border rounded-lg p-2.5 text-center hover:border-success/50 transition-colors"><p class="text-lg font-bold text-success">${kpi2.wonMonth}</p><p class="text-[10px] text-text-muted">Won (Mine)</p></a><a href="/workspace/rfqs/?status=lost&rfq_date=this_month" class="bg-surface-card border border-border rounded-lg p-2.5 text-center hover:border-danger/50 transition-colors"><p class="text-lg font-bold text-danger">${kpi2.lostMonth}</p><p class="text-[10px] text-text-muted">Lost (Mine)</p></a><div class="bg-surface-card border border-border rounded-lg p-2.5 text-center"><p class="text-lg font-bold"${addAttribute(cc(kpi2.avgVal).full, "title")}>${kpi2.avgVal > 0 ? cc(kpi2.avgVal).compact : "—"}</p><p class="text-[10px] text-text-muted">Avg Value</p></div><a href="/workspace/rfqs/?status=open" class="bg-surface-card border border-border rounded-lg p-2.5 text-center hover:border-primary/50 transition-colors"><p class="text-lg font-bold">${formatKpiDays(avgAgeDays)}</p><p class="text-[10px] text-text-muted">Avg Age</p></a><div class="bg-surface-card border border-border rounded-lg p-2.5 text-center"><p class="text-lg font-bold">${formatKpiDays(cycleTimeDays)}</p><p class="text-[10px] text-text-muted">Cycle Time</p></div></div></div><!-- SECTION 3 — My Work Queue --><!-- My Work Widget — Phase 10.5 -->${renderComponent($$result, "MyWorkWidget", $$MyWorkWidget, {
		"items": myWorkItems,
		"summary": myWorkSummary
	})}${renderComponent($$result, "WorkQueue", $$WorkQueue, {
		"items": workQueue.results || [],
		"role": "business_development",
		"today": today,
		"waitingItems": waitingWithLabels
	})}<!-- Upcoming Deadlines --><div class="bg-surface-card border border-border rounded-xl"><div class="p-4 border-b border-border"><h2 class="text-sm font-semibold flex items-center gap-2"><svg class="w-4 h-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"></rect><path d="M16 2v4M8 2v4M3 10h18"></path></svg>Upcoming Deadlines</h2></div><div class="p-4 space-y-2"><a href="/workspace/rfqs/?due_date=overdue&status=open" class="flex items-center justify-between p-2 bg-danger/5 border border-danger/20 rounded-lg hover:bg-danger/10 transition-colors"><span class="text-xs font-medium text-danger">Overdue</span><span class="text-xs font-bold text-danger">${kpi1.overdue}</span></a><a href="/workspace/rfqs/?due_date=due_today" class="flex items-center justify-between p-2 bg-warning/5 border border-warning/20 rounded-lg hover:bg-warning/10 transition-colors"><span class="text-xs font-medium text-warning">Due Today</span><span class="text-xs font-bold text-warning">${kpi1.dueToday}</span></a><a href="/workspace/rfqs/?due_date=due_this_week&status=open" class="flex items-center justify-between p-2 bg-orange-500/5 border border-orange-500/20 rounded-lg hover:bg-orange-500/10 transition-colors"><span class="text-xs font-medium text-orange-400">Due This Week</span><span class="text-xs font-bold text-orange-400">${kpi1.dueWeek}</span></a><a${addAttribute(`/workspace/rfqs/?status_in=${ownerGroupCsv(WF.customer_pricing)}`, "href")} class="flex items-center justify-between p-2 bg-surface-elevated rounded-lg hover:bg-surface-card transition-colors"><span class="text-xs font-medium">With Customer Pricing</span><span class="text-xs font-bold text-amber-400">${kpi1.wfPricing}</span></a><a${addAttribute(`/workspace/rfqs/?status_in=${ownerGroupCsv(WF.customer_decision)}`, "href")} class="flex items-center justify-between p-2 bg-surface-elevated rounded-lg hover:bg-surface-card transition-colors"><span class="text-xs font-medium">Awaiting Customer Response</span><span class="text-xs font-bold text-teal-400">${kpi1.wfDecision}</span></a></div></div><!-- SECTION 8 — Recent Activity --><div class="bg-surface-card border border-border rounded-xl"><div class="p-4 border-b border-border flex items-center justify-between"><h2 class="text-sm font-semibold">Recent Activity</h2><span class="text-[10px] text-text-muted">Last 20 actions</span></div><div class="p-4 max-h-[280px] overflow-y-auto">${recentActivity.results.length === 0 ? renderTemplate`<p class="text-sm text-text-muted text-center py-4">No activity yet.</p>` : renderTemplate`<div class="space-y-2">${recentActivity.results.map((item) => renderTemplate`<div class="flex items-start gap-2"><div${addAttribute(["w-1.5 h-1.5 rounded-full mt-1.5 shrink-0", item.type === "won" ? "bg-success" : item.type === "lost" ? "bg-danger" : "bg-primary"], "class:list")}></div><div class="flex-1 min-w-0"><p class="text-xs truncate">${humanize(item.description)}</p><p class="text-[10px] text-text-muted">${timeAgo(item.created_at)}</p></div></div>`)}</div>`}</div></div><!-- SECTION 9 — Alerts & Reminders --><div class="bg-surface-card border border-border rounded-xl"><div class="p-4 border-b border-border"><h2 class="text-sm font-semibold flex items-center gap-2"><svg class="w-4 h-4 text-danger" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0"></path></svg>Alerts & Reminders</h2></div><div class="p-4">${overdueList.results.length === 0 && dueTodayList.results.length === 0 ? renderTemplate`<div class="text-center py-4"><p class="text-xl mb-1">✅</p><p class="text-sm text-text-muted">All caught up! No urgent alerts.</p></div>` : renderTemplate`<div${addAttribute(["grid gap-4", overdueList.results.length > 0 && dueTodayList.results.length > 0 ? "sm:grid-cols-2" : "grid-cols-1"], "class:list")}>${overdueList.results.length > 0 && renderTemplate`<div><h4 class="text-xs font-medium text-danger mb-2">🚨 Overdue (${overdueList.results.length})</h4><div class="space-y-1.5 max-h-[160px] overflow-y-auto">${overdueList.results.map((r) => renderTemplate`<a${addAttribute(`/workspace/rfqs/${r.id}/`, "href")} class="block p-2 bg-danger/5 border border-danger/20 rounded hover:bg-danger/10 transition-colors"><p class="text-xs font-medium">${r.rfq_number}</p><p class="text-[10px] text-text-muted">${r.company_name || "No customer"}</p></a>`)}</div></div>`}${dueTodayList.results.length > 0 && renderTemplate`<div><h4 class="text-xs font-medium text-warning mb-2">⚠️ Due Today (${dueTodayList.results.length})</h4><div class="space-y-1.5 max-h-[160px] overflow-y-auto">${dueTodayList.results.map((r) => renderTemplate`<a${addAttribute(`/workspace/rfqs/${r.id}/`, "href")} class="block p-2 bg-warning/5 border border-warning/20 rounded hover:bg-warning/10 transition-colors"><p class="text-xs font-medium">${r.rfq_number}</p><p class="text-[10px] text-text-muted">${r.company_name || "No customer"}</p></a>`)}</div></div>`}</div>`}</div></div><!-- Personal Notifications -->${renderComponent($$result, "PersonalNotifications", $$PersonalNotifications, { "notifications": personalNotifs.results || [] })}<!-- Quick Actions --><div><h2 class="text-xs font-semibold uppercase tracking-wider text-text-muted mb-3">Quick Actions</h2><div class="grid grid-cols-2 sm:grid-cols-4 gap-3"><a href="/workspace/rfqs/new/" class="flex items-center gap-2 p-3 bg-surface-card border border-border rounded-lg hover:border-primary/50 transition-colors"><div class="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center shrink-0"><svg class="w-4 h-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"></path></svg></div><span class="text-xs font-medium">Create RFQ</span></a><a href="/workspace/customers/" class="flex items-center gap-2 p-3 bg-surface-card border border-border rounded-lg hover:border-primary/50 transition-colors"><div class="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center shrink-0"><svg class="w-4 h-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"></path><circle cx="9" cy="7" r="4"></circle></svg></div><span class="text-xs font-medium">Customers</span></a><a href="/workspace/projects/new/" class="flex items-center gap-2 p-3 bg-surface-card border border-border rounded-lg hover:border-primary/50 transition-colors"><div class="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center shrink-0"><svg class="w-4 h-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"></path></svg></div><span class="text-xs font-medium">New Project</span></a><a href="/workspace/search/" class="flex items-center gap-2 p-3 bg-surface-card border border-border rounded-lg hover:border-primary/50 transition-colors"><div class="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center shrink-0"><svg class="w-4 h-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"></circle><path d="M21 21l-4.35-4.35"></path></svg></div><span class="text-xs font-medium">Search RFQ</span></a></div></div></div>`;
}, "C:/Sheet Metal Calculator/src/components/BdDashboard.astro", void 0);
//#endregion
//#region src/components/PdDashboard.astro
createAstro("https://mfgcal.com");
var $$PdDashboard = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$PdDashboard;
	const { user, db, templateSteps: parentSteps } = Astro.props;
	const today = todayIST();
	const companyId = user.company_id;
	const templateSteps = parentSteps ?? await getTemplateSteps(db, companyId);
	const deptLabelsMap = await getDepartmentLabelsMap(db, companyId, templateSteps);
	const [assigned, inPrep, parallelReview, consolidation, dueToday, overdue, completedToday] = await Promise.all([
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id=? AND status IN ('reviewing','parallel_review','consolidation')`).bind(companyId).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id=? AND status='reviewing'`).bind(companyId).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id=? AND status='parallel_review'`).bind(companyId).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id=? AND status='consolidation'`).bind(companyId).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id=? AND status IN ('reviewing','parallel_review','consolidation') AND quote_submission_due_date=?`).bind(companyId, today).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id=? AND status IN ('reviewing','parallel_review','consolidation') AND quote_submission_due_date<?`).bind(companyId, today).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id=? AND DATE(updated_at)=? AND status NOT IN ('reviewing','parallel_review','consolidation')`).bind(companyId, today).first()
	]);
	const workQueue = await db.prepare(`SELECT r.id, r.rfq_number, r.part_name, r.status, r.priority, r.quote_submission_due_date, r.estimated_value, r.updated_at, c.company_name as customer_name FROM rfqs r LEFT JOIN customers c ON r.customer_id=c.id WHERE r.company_id=? AND r.status IN ('reviewing','parallel_review','consolidation') ORDER BY CASE WHEN r.quote_submission_due_date<? THEN 0 WHEN r.quote_submission_due_date=? THEN 1 WHEN r.priority='high' THEN 2 ELSE 3 END, r.quote_submission_due_date ASC LIMIT 15`).bind(companyId, today, today).all();
	const waitingRows = (await db.prepare(`SELECT r.id, r.rfq_number, r.status, r.updated_at, r.quote_submission_due_date, c.company_name as customer_name FROM rfqs r LEFT JOIN customers c ON r.customer_id=c.id WHERE r.company_id=? AND r.status='parallel_review' ORDER BY r.updated_at ASC LIMIT 8`).bind(companyId).all())?.results || [];
	const waitingIds = waitingRows.map((r) => r.id);
	const waitingTasksByRfq = {};
	if (waitingIds.length > 0) try {
		const t = await db.prepare(`SELECT dt.rfq_id, dt.status, dt.assigned_date, d.department_name FROM rfq_department_tasks dt JOIN departments d ON dt.department_id=d.id WHERE dt.rfq_id IN (${waitingIds.map(() => "?").join(",")}) AND dt.company_id=?`).bind(...waitingIds, companyId).all();
		for (const row of t?.results || []) (waitingTasksByRfq[row.rfq_id] ||= []).push(row);
	} catch {}
	const waitingWithLabels = waitingRows.map((r) => ({
		...r,
		owner_label: waitingOn(r.status, waitingTasksByRfq[r.id] || [], [], deptLabelsMap)
	}));
	const parallelDeptKpis = await getParallelDeptKpis(db, companyId, templateSteps);
	const dueThisWeek = await db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id=? AND status IN ('reviewing','parallel_review','consolidation') AND quote_submission_due_date>? AND quote_submission_due_date<=DATE(?,'+7 days')`).bind(companyId, today, today).first();
	const activities = await db.prepare(`SELECT * FROM activity WHERE user_id=? ORDER BY created_at DESC LIMIT 15`).bind(user.id).all().catch(() => ({ results: [] }));
	const personalNotifs = await db.prepare("SELECT id, type, title, message, link, created_at FROM notifications WHERE user_id=? AND is_read=0 ORDER BY created_at DESC LIMIT 10").bind(user.id).all().catch(() => ({ results: [] }));
	const kpis = [
		{
			label: "My Assigned RFQs",
			value: assigned?.c ?? 0,
			href: "/workspace/rfqs/?status_in=reviewing,parallel_review,consolidation",
			color: "text-primary"
		},
		{
			label: "In Preparation",
			value: inPrep?.c ?? 0,
			href: "/workspace/rfqs/?status=reviewing",
			color: "text-primary"
		},
		{
			label: "Parallel Review",
			value: parallelReview?.c ?? 0,
			href: "/workspace/rfqs/?status=parallel_review",
			color: "text-primary"
		},
		{
			label: "Consolidation",
			value: consolidation?.c ?? 0,
			href: "/workspace/rfqs/?status=consolidation",
			color: "text-primary"
		},
		{
			label: "Due Today",
			value: dueToday?.c ?? 0,
			href: "/workspace/rfqs/?status_in=reviewing,parallel_review,consolidation&due_date=due_today",
			color: "text-warning"
		},
		{
			label: "Overdue",
			value: overdue?.c ?? 0,
			href: "/workspace/rfqs/?status_in=reviewing,parallel_review,consolidation&due_date=overdue",
			color: "text-danger"
		},
		{
			label: "Completed Today",
			value: completedToday?.c ?? 0,
			href: "/workspace/rfqs/?status_in=reviewing,parallel_review,consolidation",
			color: "text-success"
		}
	];
	const quickActions = [
		{
			label: "Approve RFQ",
			href: "/workspace/rfqs/",
			icon: "✅"
		},
		{
			label: "Upload Documents",
			href: "/workspace/documents/",
			icon: "📄"
		},
		{
			label: "View Queue",
			href: "/workspace/queue/",
			icon: "📋"
		},
		{
			label: "Search",
			href: "/workspace/search/",
			icon: "🔍"
		}
	];
	let myWorkItems = [];
	let myWorkSummary = null;
	try {
		const engine = new WorkQueueEngine();
		engine.registerProvider(rfqProvider);
		engine.registerProvider(projectProvider);
		const accessType = resolveAccessType(user);
		const result = await engine.execute({
			scope: "user",
			company_id: user.company_id,
			user_id: user.id,
			department_id: user.department || void 0,
			access_type: accessType,
			db
		}, {
			per_page: 5,
			sort: "urgency"
		});
		myWorkItems = result.items;
		myWorkSummary = result.summary;
	} catch (e) {}
	return renderTemplate`${maybeRenderHead($$result)}<div class="space-y-6"><!-- Section 1: KPIs --><div class="grid grid-cols-2 md:grid-cols-4 gap-4">${kpis.map((kpi) => renderTemplate`<a${addAttribute(kpi.href, "href")} class="bg-surface-card border border-border rounded-lg p-4 hover:border-primary/50 hover:bg-surface-elevated transition-colors block"><p class="text-text-muted text-sm">${kpi.label}</p><p${addAttribute(`text-2xl font-bold ${kpi.color}`, "class")}>${kpi.value}</p></a>`)}</div><!-- Section 2: Work Queue --><!-- My Work Widget — Phase 10.5 -->${renderComponent($$result, "MyWorkWidget", $$MyWorkWidget, {
		"items": myWorkItems,
		"summary": myWorkSummary
	})}${renderComponent($$result, "WorkQueue", $$WorkQueue, {
		"items": workQueue?.results || [],
		"role": "product_development",
		"today": today,
		"waitingItems": waitingWithLabels,
		"showValue": false
	})}<!-- Section 3: Two-column grid --><div class="grid grid-cols-1 md:grid-cols-2 gap-4"><!-- Department Review Status --><div class="bg-surface-card border border-border rounded-lg p-4"><h3 class="font-semibold mb-4">Department Review Status</h3><div class="space-y-3">${parallelDeptKpis.map((dept) => renderTemplate`<div class="flex justify-between"><span class="text-text-muted">${dept.label}</span><span class="font-medium">${dept.count} pending</span></div>`)}</div></div><!-- Upcoming Deadlines --><div class="bg-surface-card border border-border rounded-lg p-4"><h3 class="font-semibold mb-4">Upcoming Deadlines</h3><div class="space-y-3"><a href="/workspace/rfqs/?status_in=reviewing,parallel_review,consolidation&due_date=overdue" class="flex justify-between hover:bg-surface-elevated transition-colors rounded p-1"><span class="text-danger">Overdue</span><span class="font-medium text-danger">${overdue?.c ?? 0}</span></a><a href="/workspace/rfqs/?status_in=reviewing,parallel_review,consolidation&due_date=due_today" class="flex justify-between hover:bg-surface-elevated transition-colors rounded p-1"><span class="text-warning">Due Today</span><span class="font-medium text-warning">${dueToday?.c ?? 0}</span></a><a href="/workspace/rfqs/?status_in=reviewing,parallel_review,consolidation&due_date=due_this_week" class="flex justify-between hover:bg-surface-elevated transition-colors rounded p-1"><span class="text-text-muted">Due This Week</span><span class="font-medium">${dueThisWeek?.c ?? 0}</span></a></div></div></div><!-- Section 4: Recent Activity --><div class="bg-surface-card border border-border rounded-lg p-4"><h3 class="font-semibold mb-4">Recent Activity</h3><div class="space-y-2">${(activities?.results ?? []).map((a) => renderTemplate`<div class="flex justify-between items-center py-1 border-b border-border last:border-0"><span class="text-sm">${a.description ?? a.action}</span><span class="text-xs text-text-muted">${a.created_at}</span></div>`)}${(activities?.results ?? []).length === 0 && renderTemplate`<p class="text-text-muted text-sm">No recent activity</p>`}</div></div><!-- Personal Notifications -->${renderComponent($$result, "PersonalNotifications", $$PersonalNotifications, { "notifications": personalNotifs.results || [] })}<!-- Section 5: Quick Actions --><div class="grid grid-cols-2 md:grid-cols-4 gap-4">${quickActions.map((action) => renderTemplate`<a${addAttribute(action.href, "href")} class="bg-surface-card border border-border rounded-lg p-4 text-center hover:border-primary/50 hover:bg-surface-elevated transition-colors block"><span class="text-2xl">${action.icon}</span><p class="mt-2 text-sm font-medium">${action.label}</p></a>`)}</div></div>`;
}, "C:/Sheet Metal Calculator/src/components/PdDashboard.astro", void 0);
//#endregion
//#region src/components/DeptReviewerDashboard.astro
createAstro("https://mfgcal.com");
var $$DeptReviewerDashboard = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$DeptReviewerDashboard;
	const { user, db, deptType } = Astro.props;
	const today = todayIST();
	({
		manufacturing_engineering: "Manufacturing Engineering",
		tool_engineering: "Tool Engineering",
		material: "Material",
		sourcing: "Sourcing"
	})[deptType] || deptType.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
	const queueItems = await loadWorkQueue(db, {
		...user,
		access_type: deptType
	});
	const [assigned, inProgress, completed, overdue] = await Promise.all([
		db.prepare(`SELECT COUNT(*) as c FROM rfq_department_tasks WHERE assigned_to=? AND status='assigned'`).bind(user.id).first().catch(() => ({ c: 0 })),
		db.prepare(`SELECT COUNT(*) as c FROM rfq_department_tasks WHERE assigned_to=? AND status='in_progress'`).bind(user.id).first().catch(() => ({ c: 0 })),
		db.prepare(`SELECT COUNT(*) as c FROM rfq_department_tasks WHERE assigned_to=? AND status='completed'`).bind(user.id).first().catch(() => ({ c: 0 })),
		db.prepare(`SELECT COUNT(*) as c FROM rfq_department_tasks WHERE assigned_to=? AND target_date < ${DATE_NOW_IST} AND status NOT IN ('completed','rejected')`).bind(user.id).first().catch(() => ({ c: 0 }))
	]);
	console.info("[DeptReviewerDashboard] Tasks loaded", JSON.stringify({
		userId: user.id,
		deptType,
		assigned: assigned?.c || 0,
		inProgress: inProgress?.c || 0,
		completed: completed?.c || 0,
		overdue: overdue?.c || 0,
		queueItems: queueItems.length
	}));
	const recentActivity = await db.prepare(`SELECT type, description, created_at FROM activity WHERE user_id=? ORDER BY created_at DESC LIMIT 10`).bind(user.id).all().catch(() => ({ results: [] }));
	const personalNotifs = await db.prepare("SELECT id, type, title, message, link, created_at FROM notifications WHERE user_id=? AND is_read=0 ORDER BY created_at DESC LIMIT 10").bind(user.id).all().catch(() => ({ results: [] }));
	function timeAgo(date) {
		const diff = Date.now() - new Date(date).getTime();
		const mins = Math.floor(diff / 6e4);
		if (mins < 60) return `${mins}m ago`;
		const hrs = Math.floor(mins / 60);
		if (hrs < 24) return `${hrs}h ago`;
		return `${Math.floor(hrs / 24)}d ago`;
	}
	let myWorkItems = [];
	let myWorkSummary = null;
	try {
		const engine = new WorkQueueEngine();
		engine.registerProvider(rfqProvider);
		engine.registerProvider(projectProvider);
		const accessType = resolveAccessType(user);
		const result = await engine.execute({
			scope: "user",
			company_id: user.company_id,
			user_id: user.id,
			department_id: user.department || void 0,
			access_type: accessType,
			db
		}, {
			per_page: 5,
			sort: "urgency"
		});
		myWorkItems = result.items;
		myWorkSummary = result.summary;
	} catch (e) {}
	return renderTemplate`${maybeRenderHead($$result)}<div class="space-y-6"><!-- KPIs --><div class="grid grid-cols-2 sm:grid-cols-4 gap-3"><a href="/workspace/tasks/?status=assigned" class="bg-surface-card border border-border rounded-lg p-3 hover:border-primary/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">Assigned</p><p class="text-2xl font-bold mt-1 text-primary">${assigned?.c || 0}</p></a><a href="/workspace/tasks/?status=in_progress" class="bg-surface-card border border-primary/30 rounded-lg p-3 hover:border-primary/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">In Progress</p><p class="text-2xl font-bold mt-1 text-warning">${inProgress?.c || 0}</p></a><a href="/workspace/tasks/?status=completed" class="bg-surface-card border border-success/30 rounded-lg p-3 hover:border-success/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">Completed</p><p class="text-2xl font-bold mt-1 text-success">${completed?.c || 0}</p></a><a href="/workspace/tasks/?status=overdue" class="bg-surface-card border border-danger/30 rounded-lg p-3 hover:border-danger/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">Overdue</p><p class="text-2xl font-bold mt-1 text-danger">${overdue?.c || 0}</p></a></div><!-- Work Queue --><!-- My Work Widget — Phase 10.5 -->${renderComponent($$result, "MyWorkWidget", $$MyWorkWidget, {
		"items": myWorkItems,
		"summary": myWorkSummary
	})}${renderComponent($$result, "WorkQueue", $$WorkQueue, {
		"items": queueItems,
		"role": deptType,
		"today": today
	})}<!-- Recent Activity --><div class="bg-surface-card border border-border rounded-xl"><div class="p-3 border-b border-border"><h3 class="text-xs font-semibold text-text-muted">Recent Activity</h3></div><div class="p-3 max-h-[200px] overflow-y-auto">${(recentActivity.results || []).length === 0 ? renderTemplate`<p class="text-xs text-text-muted text-center py-4">No recent activity.</p>` : renderTemplate`<div class="space-y-2">${(recentActivity.results || []).map((a) => renderTemplate`<div class="flex items-start gap-2"><div class="w-1.5 h-1.5 rounded-full bg-primary mt-1.5 shrink-0"></div><div class="flex-1"><p class="text-xs">${a.description}</p><p class="text-[10px] text-text-muted">${timeAgo(a.created_at)}</p></div></div>`)}</div>`}</div></div><!-- Personal Notifications -->${renderComponent($$result, "PersonalNotifications", $$PersonalNotifications, { "notifications": personalNotifs.results || [] })}<!-- Quick Actions --><div class="grid grid-cols-2 gap-3"><a href="/workspace/queue/" class="flex items-center gap-2 p-3 bg-surface-card border border-border rounded-lg hover:border-primary/50 transition-colors"><div class="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center shrink-0"><svg class="w-4 h-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"></path></svg></div><span class="text-xs font-medium">My Queue</span></a><a href="/workspace/search/" class="flex items-center gap-2 p-3 bg-surface-card border border-border rounded-lg hover:border-primary/50 transition-colors"><div class="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center shrink-0"><svg class="w-4 h-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"></circle><path d="M21 21l-4.35-4.35"></path></svg></div><span class="text-xs font-medium">Search RFQ</span></a></div></div>`;
}, "C:/Sheet Metal Calculator/src/components/DeptReviewerDashboard.astro", void 0);
//#endregion
//#region src/components/PricingDashboard.astro
createAstro("https://mfgcal.com");
var $$PricingDashboard = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$PricingDashboard;
	const { user, db } = Astro.props;
	const today = todayIST();
	const cc = (v) => formatCompactCurrency(v, "INR");
	const STAGE_LABELS = {
		costing: "Costing",
		quote_ready: "Quote Ready",
		quote_sent: "Submitted"
	};
	function timeAgo(date) {
		const diff = Date.now() - new Date(date).getTime();
		const mins = Math.floor(diff / 6e4);
		if (mins < 60) return `${mins}m ago`;
		const hrs = Math.floor(mins / 60);
		if (hrs < 24) return `${hrs}h ago`;
		return `${Math.floor(hrs / 24)}d ago`;
	}
	const [costing, quoteReady, quoteSent, dueToday, overdue, pipelineVal] = await Promise.all([
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status = 'costing'`).bind(user.company_id).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status = 'quote_ready'`).bind(user.company_id).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND (status = 'quote_sent' OR EXISTS (SELECT 1 FROM workflow_instances wi JOIN workflow_template_steps wts ON wi.current_step_id = wts.id WHERE wi.rfq_id = rfqs.id AND wi.company_id = rfqs.company_id AND wi.status = 'active' AND wts.screen_key = 'submission'))`).bind(user.company_id).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND quote_submission_due_date = ${DATE_NOW_IST} AND status IN ('costing','quote_ready')`).bind(user.company_id).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND quote_submission_due_date < ${DATE_NOW_IST} AND status IN ('costing','quote_ready')`).bind(user.company_id).first(),
		db.prepare(`SELECT COALESCE(SUM(COALESCE(total_quote_value, estimated_value)),0) as v FROM rfqs WHERE company_id = ? AND (status IN ('quote_sent','quote_submitted') OR (quote_submitted_at IS NOT NULL AND status NOT IN ('won','lost','archived','cancelled')))`).bind(user.company_id).first()
	]);
	const kpis = {
		costing: costing?.c || 0,
		quoteReady: quoteReady?.c || 0,
		quoteSent: quoteSent?.c || 0,
		dueToday: dueToday?.c || 0,
		overdue: overdue?.c || 0,
		pipelineVal: pipelineVal?.v || 0
	};
	const workQueue = await db.prepare(`
  SELECT r.id, r.rfq_number, r.part_name, r.status, r.priority, r.quote_submission_due_date, r.estimated_value, r.updated_at, c.company_name as customer_name
  FROM rfqs r LEFT JOIN customers c ON r.customer_id = c.id
  WHERE r.company_id = ? AND r.status IN ('costing','quote_ready')
  ORDER BY
    CASE WHEN r.quote_submission_due_date < ${DATE_NOW_IST} THEN 0
         WHEN r.quote_submission_due_date = ${DATE_NOW_IST} THEN 1
         WHEN r.priority = 'critical' THEN 2
         WHEN r.priority = 'high' THEN 3
         ELSE 4 END,
    r.quote_submission_due_date ASC NULLS LAST
  LIMIT 15
`).bind(user.company_id).all();
	const pipeline = await db.prepare(`
  SELECT
    CASE
      WHEN status = 'quote_sent' THEN 'quote_sent'
      WHEN EXISTS (SELECT 1 FROM workflow_instances wi JOIN workflow_template_steps wts ON wi.current_step_id = wts.id WHERE wi.rfq_id = rfqs.id AND wi.company_id = rfqs.company_id AND wi.status = 'active' AND wts.screen_key = 'submission') THEN 'quote_sent'
      ELSE status
    END as status,
    COUNT(*) as c,
    COALESCE(SUM(COALESCE(total_quote_value, estimated_value)),0) as v
  FROM rfqs WHERE company_id = ? AND (
    status IN ('costing','quote_ready','quote_sent')
    OR EXISTS (SELECT 1 FROM workflow_instances wi JOIN workflow_template_steps wts ON wi.current_step_id = wts.id WHERE wi.rfq_id = rfqs.id AND wi.company_id = rfqs.company_id AND wi.status = 'active' AND wts.screen_key = 'submission')
  )
  GROUP BY 1
`).bind(user.company_id).all();
	const pipelineMap = {
		costing: {
			c: 0,
			v: 0
		},
		quote_ready: {
			c: 0,
			v: 0
		},
		quote_sent: {
			c: 0,
			v: 0
		}
	};
	(pipeline.results || []).forEach((r) => {
		pipelineMap[r.status] = {
			c: r.c,
			v: r.v
		};
	});
	const recentActivity = await db.prepare(`SELECT type, entity_type, description, created_at FROM activity WHERE user_id = ? ORDER BY created_at DESC LIMIT 10`).bind(user.id).all();
	const avgPricingTime = await db.prepare(`
  SELECT AVG(julianday(${DATE_NOW_IST}) - julianday(COALESCE(sl.created_at, r.created_at))) as d
  FROM rfqs r
  LEFT JOIN rfq_status_log sl ON sl.rfq_id = r.id AND sl.new_status = 'costing'
  WHERE r.company_id = ? AND r.status = 'costing'
    AND COALESCE(sl.created_at, r.created_at) <= ${DATE_NOW_IST}
`).bind(user.company_id).first().catch(() => ({ d: 0 }));
	const avgPricingDays = Math.max(0, Math.round(avgPricingTime?.d || 0));
	const personalNotifs = await db.prepare("SELECT id, type, title, message, link, created_at FROM notifications WHERE user_id=? AND is_read=0 ORDER BY created_at DESC LIMIT 10").bind(user.id).all().catch(() => ({ results: [] }));
	let myWorkItems = [];
	let myWorkSummary = null;
	try {
		const engine = new WorkQueueEngine();
		engine.registerProvider(rfqProvider);
		engine.registerProvider(projectProvider);
		const accessType = resolveAccessType(user);
		const result = await engine.execute({
			scope: "user",
			company_id: user.company_id,
			user_id: user.id,
			department_id: user.department || void 0,
			access_type: accessType,
			db
		}, {
			per_page: 5,
			sort: "urgency"
		});
		myWorkItems = result.items;
		myWorkSummary = result.summary;
	} catch (e) {}
	return renderTemplate`${maybeRenderHead($$result)}<div class="space-y-6"><!-- Section 1 — KPI Cards --><div><h2 class="text-xs font-semibold uppercase tracking-wider text-text-muted mb-3">Pricing Overview</h2><div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3"><a href="/workspace/rfqs/?status=costing" class="bg-surface-card border border-amber-500/30 rounded-lg p-3 hover:border-amber-500/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">Awaiting Costing</p><p class="text-2xl font-bold mt-1 text-amber-400">${kpis.costing}</p></a><a href="/workspace/rfqs/?status=quote_ready" class="bg-surface-card border border-cyan-500/30 rounded-lg p-3 hover:border-cyan-500/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">Quotes Ready</p><p class="text-2xl font-bold mt-1 text-cyan-400">${kpis.quoteReady}</p></a><a href="/workspace/rfqs/?status=quote_sent" class="bg-surface-card border border-teal-500/30 rounded-lg p-3 hover:border-teal-500/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">Quotes Submitted</p><p class="text-2xl font-bold mt-1 text-teal-400">${kpis.quoteSent}</p></a><a href="/workspace/rfqs/?status_in=costing,quote_ready&due_date=due_today"${addAttribute(["bg-surface-card border rounded-lg p-3 hover:bg-surface-elevated transition-colors", kpis.dueToday > 0 ? "border-warning/50" : "border-border"], "class:list")}><p class="text-text-muted text-xs">Due Today</p><p${addAttribute(["text-2xl font-bold mt-1", kpis.dueToday > 0 ? "text-warning" : ""], "class:list")}>${kpis.dueToday}</p></a><a href="/workspace/rfqs/?status_in=costing,quote_ready&due_date=overdue"${addAttribute(["bg-surface-card border rounded-lg p-3 hover:bg-surface-elevated transition-colors", kpis.overdue > 0 ? "border-danger/50 bg-danger/5" : "border-border"], "class:list")}><p class="text-text-muted text-xs">Overdue</p><p${addAttribute(["text-2xl font-bold mt-1", kpis.overdue > 0 ? "text-danger animate-pulse" : ""], "class:list")}>${kpis.overdue}</p></a><a href="/workspace/rfqs/?status_in=costing,quote_ready,quote_sent" class="bg-surface-card border border-blue-500/30 rounded-lg p-3 hover:border-blue-500/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">Pipeline Value</p><p class="text-2xl font-bold mt-1 text-blue-400"${addAttribute(cc(kpis.pipelineVal).full, "title")}>${cc(kpis.pipelineVal).compact}</p></a><div class="bg-surface-card border border-border rounded-lg p-3"><p class="text-text-muted text-xs">Avg Pricing Time</p><p class="text-2xl font-bold mt-1">${avgPricingDays}d</p></div></div></div><!-- Section 2 — Work Queue --><!-- My Work Widget — Phase 10.5 -->${renderComponent($$result, "MyWorkWidget", $$MyWorkWidget, {
		"items": myWorkItems,
		"summary": myWorkSummary
	})}${renderComponent($$result, "WorkQueue", $$WorkQueue, {
		"items": workQueue.results || [],
		"role": "customer_pricing",
		"today": today
	})}<!-- Section 3 — Pipeline + Recent Activity --><div class="grid lg:grid-cols-2 gap-4"><!-- Left: Quote Pipeline Summary --><div class="bg-surface-card border border-border rounded-xl"><div class="p-4 border-b border-border"><h2 class="text-sm font-semibold">Quote Pipeline</h2></div><div class="p-4 space-y-3">${[
		"costing",
		"quote_ready",
		"quote_sent"
	].map((stage) => renderTemplate`<div class="flex items-center justify-between p-3 bg-surface-elevated rounded-lg"><div><p class="text-xs font-medium">${STAGE_LABELS[stage]}</p><p class="text-[10px] text-text-muted">${pipelineMap[stage].c} RFQs</p></div><p class="text-sm font-bold"${addAttribute(cc(pipelineMap[stage].v).full, "title")}>${cc(pipelineMap[stage].v).compact}</p></div>`)}</div></div><!-- Right: Recent Activity --><div class="bg-surface-card border border-border rounded-xl"><div class="p-4 border-b border-border"><h2 class="text-sm font-semibold">Recent Activity</h2></div><div class="p-4 max-h-[280px] overflow-y-auto">${recentActivity.results.length === 0 ? renderTemplate`<p class="text-sm text-text-muted text-center py-4">No activity yet.</p>` : renderTemplate`<div class="space-y-2">${recentActivity.results.map((item) => renderTemplate`<div class="flex items-start gap-2"><div${addAttribute(["w-1.5 h-1.5 rounded-full mt-1.5 shrink-0", item.type === "won" ? "bg-success" : item.type === "lost" ? "bg-danger" : "bg-primary"], "class:list")}></div><div class="flex-1 min-w-0"><p class="text-xs truncate">${item.description}</p><p class="text-[10px] text-text-muted">${timeAgo(item.created_at)}</p></div></div>`)}</div>`}</div></div></div><!-- Personal Notifications -->${renderComponent($$result, "PersonalNotifications", $$PersonalNotifications, { "notifications": personalNotifs.results || [] })}<!-- Section 4 — Quick Actions --><div><h2 class="text-xs font-semibold uppercase tracking-wider text-text-muted mb-3">Quick Actions</h2><div class="grid grid-cols-2 sm:grid-cols-3 gap-3"><a href="/workspace/rfqs/?status=costing" class="flex items-center gap-2 p-3 bg-surface-card border border-border rounded-lg hover:border-primary/50 transition-colors"><div class="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center shrink-0"><svg class="w-4 h-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"></path></svg></div><span class="text-xs font-medium">View RFQs</span></a><a href="/workspace/search/" class="flex items-center gap-2 p-3 bg-surface-card border border-border rounded-lg hover:border-primary/50 transition-colors"><div class="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center shrink-0"><svg class="w-4 h-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"></circle><path d="M21 21l-4.35-4.35"></path></svg></div><span class="text-xs font-medium">Search</span></a><a href="/workspace/customers/" class="flex items-center gap-2 p-3 bg-surface-card border border-border rounded-lg hover:border-primary/50 transition-colors"><div class="w-8 h-8 bg-primary/10 rounded-lg flex items-center justify-center shrink-0"><svg class="w-4 h-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"></path><circle cx="9" cy="7" r="4"></circle></svg></div><span class="text-xs font-medium">Customers</span></a></div></div></div>`;
}, "C:/Sheet Metal Calculator/src/components/PricingDashboard.astro", void 0);
//#endregion
//#region src/components/MgmtDashboard.astro
createAstro("https://mfgcal.com");
var $$MgmtDashboard = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$MgmtDashboard;
	const { user, db, templateSteps } = Astro.props;
	const today = todayIST();
	const cc = (v) => formatCompactCurrency(v, "INR");
	const cid = user.company_id;
	const [total, active, overdueCount, won, lost, pipelineVal, revenueWon, revenueLost] = await Promise.all([
		db.prepare("SELECT COUNT(*) as c FROM rfqs WHERE company_id=?").bind(cid).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id=? AND ${SQL.active}`).bind(cid).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id=? AND ${SQL.overdue}`).bind(cid).first(),
		db.prepare("SELECT COUNT(*) as c FROM rfqs WHERE company_id=? AND status='won'").bind(cid).first(),
		db.prepare("SELECT COUNT(*) as c FROM rfqs WHERE company_id=? AND status='lost'").bind(cid).first(),
		db.prepare(`SELECT COALESCE(SUM(COALESCE(total_quote_value, estimated_value)),0) as v FROM rfqs WHERE company_id=? AND ${SQL.pipeline}`).bind(cid).first(),
		db.prepare("SELECT COALESCE(SUM(COALESCE(total_quote_value, estimated_value)),0) as v FROM rfqs WHERE company_id=? AND status='won'").bind(cid).first(),
		db.prepare("SELECT COALESCE(SUM(COALESCE(total_quote_value, estimated_value)),0) as v FROM rfqs WHERE company_id=? AND status='lost'").bind(cid).first()
	]);
	const wonN = won?.c || 0;
	const lostN = lost?.c || 0;
	const winRate = wonN + lostN > 0 ? Math.round(wonN / (wonN + lostN) * 100) : 0;
	const workQueue = await db.prepare(`
  SELECT r.id, r.rfq_number, r.part_name, r.status, r.priority, r.quote_submission_due_date, r.estimated_value, r.updated_at, c.company_name as customer_name
  FROM rfqs r LEFT JOIN customers c ON r.customer_id=c.id
  WHERE r.company_id=? AND r.status='management_review'
  ORDER BY CASE WHEN r.quote_submission_due_date<${DATE_NOW_IST} THEN 0 WHEN r.quote_submission_due_date=${DATE_NOW_IST} THEN 1 WHEN r.priority='critical' THEN 2 ELSE 3 END, r.quote_submission_due_date ASC NULLS LAST LIMIT 15
`).bind(cid).all();
	const bottlenecks = await getDepartmentBottlenecks(db, cid, templateSteps);
	const [overdueList, dueTodayList] = await Promise.all([db.prepare(`SELECT r.id, r.rfq_number, r.quote_submission_due_date, c.company_name as customer_name FROM rfqs r LEFT JOIN customers c ON r.customer_id=c.id WHERE r.company_id=? AND ${REMINDER_SQL.overdue} ORDER BY r.quote_submission_due_date ASC LIMIT 8`).bind(cid).all(), db.prepare(`SELECT r.id, r.rfq_number, c.company_name as customer_name FROM rfqs r LEFT JOIN customers c ON r.customer_id=c.id WHERE r.company_id=? AND ${REMINDER_SQL.dueToday} LIMIT 8`).bind(cid).all()]);
	const recentActivity = await db.prepare("SELECT type, description, created_at FROM activity WHERE user_id=? ORDER BY created_at DESC LIMIT 15").bind(user.id).all();
	const personalNotifs = await db.prepare("SELECT id, type, title, message, link, created_at FROM notifications WHERE user_id=? AND is_read=0 ORDER BY created_at DESC LIMIT 10").bind(user.id).all().catch(() => ({ results: [] }));
	function timeAgo(date) {
		const d = Date.now() - new Date(date).getTime();
		const m = Math.floor(d / 6e4);
		if (m < 60) return `${m}m ago`;
		const h = Math.floor(m / 60);
		if (h < 24) return `${h}h ago`;
		return `${Math.floor(h / 24)}d ago`;
	}
	function daysOverdue(due) {
		return Math.max(0, Math.round(((/* @__PURE__ */ new Date(today + "T00:00:00Z")).getTime() - (/* @__PURE__ */ new Date(due + "T00:00:00Z")).getTime()) / 864e5));
	}
	let myWorkItems = [];
	let myWorkSummary = null;
	try {
		const engine = new WorkQueueEngine();
		engine.registerProvider(rfqProvider);
		engine.registerProvider(projectProvider);
		const accessType = resolveAccessType(user);
		const result = await engine.execute({
			scope: "user",
			company_id: user.company_id,
			user_id: user.id,
			department_id: user.department || void 0,
			access_type: accessType,
			db
		}, {
			per_page: 5,
			sort: "urgency"
		});
		myWorkItems = result.items;
		myWorkSummary = result.summary;
	} catch (e) {}
	return renderTemplate`${maybeRenderHead($$result)}<div class="space-y-6"><!-- KPI Row 1 --><div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3"><a href="/workspace/rfqs/" class="bg-surface-card border border-border rounded-lg p-3 hover:border-primary/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">Total RFQs</p><p class="text-2xl font-bold mt-1">${total?.c || 0}</p></a><a href="/workspace/rfqs/?status=open" class="bg-surface-card border border-primary/30 rounded-lg p-3 hover:border-primary/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">Active</p><p class="text-2xl font-bold mt-1 text-primary">${active?.c || 0}</p></a><a href="/workspace/rfqs/?due_date=overdue&status=open"${addAttribute(["bg-surface-card border rounded-lg p-3 hover:bg-surface-elevated transition-colors", (overdueCount?.c || 0) > 0 ? "border-danger/50" : "border-border"], "class:list")}><p class="text-text-muted text-xs">Overdue</p><p${addAttribute(["text-2xl font-bold mt-1", (overdueCount?.c || 0) > 0 ? "text-danger" : ""], "class:list")}>${overdueCount?.c || 0}</p></a><a href="/workspace/rfqs/?status=won" class="bg-surface-card border border-success/30 rounded-lg p-3 hover:border-success/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">Won</p><p class="text-2xl font-bold mt-1 text-success">${wonN}</p></a><a href="/workspace/rfqs/?status=lost" class="bg-surface-card border border-danger/30 rounded-lg p-3 hover:border-danger/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">Lost</p><p class="text-2xl font-bold mt-1 text-danger">${lostN}</p></a><a href="/workspace/rfqs/?status_in=won,lost" class="bg-surface-card border border-border rounded-lg p-3 hover:border-primary/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">Win Rate</p><p class="text-2xl font-bold mt-1">${winRate}%</p></a></div><!-- KPI Row 2 - Financial --><div class="grid grid-cols-3 gap-3"><a href="/workspace/rfqs/?filter=pipeline" class="bg-surface-card border border-border rounded-lg p-3 hover:border-blue-500/50 hover:bg-surface-elevated transition-colors text-center"><p class="text-text-muted text-xs">Pipeline Value</p><p class="text-xl font-bold mt-1 text-blue-400"${addAttribute(cc(pipelineVal?.v || 0).full, "title")}>${cc(pipelineVal?.v || 0).compact}</p></a><a href="/workspace/rfqs/?status=won" class="bg-surface-card border border-border rounded-lg p-3 hover:border-success/50 hover:bg-surface-elevated transition-colors text-center"><p class="text-text-muted text-xs">Revenue Won</p><p class="text-xl font-bold mt-1 text-success"${addAttribute(cc(revenueWon?.v || 0).full, "title")}>${cc(revenueWon?.v || 0).compact}</p></a><a href="/workspace/rfqs/?status=lost" class="bg-surface-card border border-border rounded-lg p-3 hover:border-danger/50 hover:bg-surface-elevated transition-colors text-center"><p class="text-text-muted text-xs">Revenue Lost</p><p class="text-xl font-bold mt-1 text-danger"${addAttribute(cc(revenueLost?.v || 0).full, "title")}>${cc(revenueLost?.v || 0).compact}</p></a></div><!-- Work Queue (Management Approvals) --><!-- My Work Widget — Phase 10.5 -->${renderComponent($$result, "MyWorkWidget", $$MyWorkWidget, {
		"items": myWorkItems,
		"summary": myWorkSummary
	})}${renderComponent($$result, "WorkQueue", $$WorkQueue, {
		"items": workQueue.results || [],
		"role": "management",
		"today": today
	})}<!-- Department Bottlenecks --><div class="bg-surface-card border border-border rounded-xl p-4"><h3 class="text-sm font-semibold mb-3">Department Bottlenecks</h3><div class="grid grid-cols-2 sm:grid-cols-5 gap-3">${bottlenecks.map((b) => renderTemplate`<a${addAttribute(`/workspace/rfqs/?status_in=${b.statuses.join(",")}`, "href")} class="p-3 bg-surface-elevated rounded-lg text-center hover:border-primary/30 border border-transparent transition-colors"><p class="text-xl font-bold">${b.count}</p><p class="text-[10px] text-text-muted">${b.label}</p></a>`)}</div></div><!-- Overdue & Due Today --><div class="grid sm:grid-cols-2 gap-4"><div class="bg-surface-card border border-border rounded-xl p-4"><h3 class="text-xs font-semibold text-danger mb-2">🚨 Overdue (${overdueList.results?.length || 0})</h3>${(overdueList.results || []).length === 0 ? renderTemplate`<p class="text-xs text-text-muted">No overdue RFQs</p>` : renderTemplate`<div class="space-y-1.5 max-h-[180px] overflow-y-auto">${(overdueList.results || []).map((r) => renderTemplate`<a${addAttribute(`/workspace/rfqs/${r.id}/`, "href")} class="block p-2 bg-danger/5 border border-danger/20 rounded hover:bg-danger/10 transition-colors"><div class="flex justify-between"><span class="text-xs font-medium">${r.rfq_number}</span><span class="text-[10px] text-danger">${daysOverdue(r.quote_submission_due_date)}d</span></div><p class="text-[10px] text-text-muted truncate">${r.customer_name || ""}</p></a>`)}</div>`}</div><div class="bg-surface-card border border-border rounded-xl p-4"><h3 class="text-xs font-semibold text-warning mb-2">⚠️ Due Today (${dueTodayList.results?.length || 0})</h3>${(dueTodayList.results || []).length === 0 ? renderTemplate`<p class="text-xs text-text-muted">No RFQs due today</p>` : renderTemplate`<div class="space-y-1.5 max-h-[180px] overflow-y-auto">${(dueTodayList.results || []).map((r) => renderTemplate`<a${addAttribute(`/workspace/rfqs/${r.id}/`, "href")} class="block p-2 bg-warning/5 border border-warning/20 rounded hover:bg-warning/10 transition-colors"><p class="text-xs font-medium">${r.rfq_number}</p><p class="text-[10px] text-text-muted truncate">${r.customer_name || ""}</p></a>`)}</div>`}</div></div><!-- Recent Activity --><div class="bg-surface-card border border-border rounded-xl"><div class="p-3 border-b border-border"><h3 class="text-xs font-semibold text-text-muted">Recent Activity</h3></div><div class="p-3 max-h-[200px] overflow-y-auto">${(recentActivity.results || []).length === 0 ? renderTemplate`<p class="text-xs text-text-muted text-center py-4">No activity.</p>` : renderTemplate`<div class="space-y-2">${(recentActivity.results || []).map((a) => renderTemplate`<div class="flex items-start gap-2"><div class="w-1.5 h-1.5 rounded-full bg-primary mt-1.5 shrink-0"></div><div class="flex-1"><p class="text-xs">${a.description}</p><p class="text-[10px] text-text-muted">${timeAgo(a.created_at)}</p></div></div>`)}</div>`}</div></div><!-- Personal Notifications -->${renderComponent($$result, "PersonalNotifications", $$PersonalNotifications, { "notifications": personalNotifs.results || [] })}<!-- Quick Actions --><div class="grid grid-cols-2 sm:grid-cols-5 gap-3"><a href="/workspace/analytics/" class="flex items-center gap-2 p-3 bg-surface-card border border-border rounded-lg hover:border-primary/50 transition-colors"><span class="text-sm">📈</span><span class="text-xs font-medium">View Pipeline</span></a><a href="/workspace/analytics/" class="flex items-center gap-2 p-3 bg-surface-card border border-border rounded-lg hover:border-primary/50 transition-colors"><span class="text-sm">📊</span><span class="text-xs font-medium">Analytics</span></a><a href="/workspace/reports/" class="flex items-center gap-2 p-3 bg-surface-card border border-border rounded-lg hover:border-primary/50 transition-colors"><span class="text-sm">📋</span><span class="text-xs font-medium">Reports</span></a><a href="/workspace/queue/" class="flex items-center gap-2 p-3 bg-surface-card border border-border rounded-lg hover:border-primary/50 transition-colors"><span class="text-sm">📦</span><span class="text-xs font-medium">Queue</span></a><a href="/workspace/settings/" class="flex items-center gap-2 p-3 bg-surface-card border border-border rounded-lg hover:border-primary/50 transition-colors"><span class="text-sm">⚙️</span><span class="text-xs font-medium">Settings</span></a></div></div>`;
}, "C:/Sheet Metal Calculator/src/components/MgmtDashboard.astro", void 0);
//#endregion
//#region src/pages/workspace/index.astro
var workspace_exports = /* @__PURE__ */ __exportAll({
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
	const wfRole = getWorkflowRole(user);
	const isDeptUser = getUserTier(user.role) === "department";
	const templateSteps = await getTemplateSteps(db, user.company_id);
	let kpiProfile = "generic";
	if ([
		"management",
		"admin",
		"read_only"
	].includes(wfRole)) kpiProfile = "approval";
	else kpiProfile = await getKpiProfile(db, user.company_id, wfRole, templateSteps);
	let roleData = {};
	if (wfRole === "business_development") {
		const [created, awaitingPD, awaitingQuote, won, lost, pipeline] = await Promise.all([
			db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND created_at >= date('now','start of month')`).bind(user.company_id).first(),
			db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status = 'reviewing'`).bind(user.company_id).first(),
			db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status = 'quote_ready'`).bind(user.company_id).first(),
			db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status = 'won'`).bind(user.company_id).first(),
			db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status = 'lost'`).bind(user.company_id).first(),
			db.prepare(`SELECT COALESCE(SUM(COALESCE(total_quote_value, estimated_value)),0) as v FROM rfqs WHERE company_id = ? AND (status IN ('quote_sent','quote_submitted') OR (quote_submitted_at IS NOT NULL AND status NOT IN ('won','lost','archived','cancelled')))`).bind(user.company_id).first()
		]);
		const wonN = won?.c || 0;
		const lostN = lost?.c || 0;
		roleData = {
			created: created?.c || 0,
			awaitingPD: awaitingPD?.c || 0,
			awaitingQuote: awaitingQuote?.c || 0,
			won: wonN,
			lost: lostN,
			winRate: wonN + lostN > 0 ? Math.round(wonN / (wonN + lostN) * 100) : 0,
			pipeline: pipeline?.v || 0
		};
	} else if (wfRole === "product_development") {
		const [assigned, preparation, consolidation, clarifications, rejections, overdue] = await Promise.all([
			db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status IN ('reviewing','parallel_review','consolidation')`).bind(user.company_id).first(),
			db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status = 'reviewing'`).bind(user.company_id).first(),
			db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status = 'consolidation'`).bind(user.company_id).first(),
			db.prepare(`SELECT COUNT(*) as c FROM rfq_parallel_reviews WHERE company_id = ? AND status = 'clarification_requested'`).bind(user.company_id).first().catch(() => ({ c: 0 })),
			db.prepare(`SELECT COUNT(*) as c FROM rfq_parallel_reviews WHERE company_id = ? AND status = 'rejected'`).bind(user.company_id).first().catch(() => ({ c: 0 })),
			db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status IN ('reviewing','parallel_review','consolidation') AND quote_submission_due_date < ${DATE_NOW_IST}`).bind(user.company_id).first()
		]);
		roleData = {
			assigned: assigned?.c || 0,
			preparation: preparation?.c || 0,
			consolidation: consolidation?.c || 0,
			clarifications: clarifications?.c || 0,
			rejections: rejections?.c || 0,
			overdue: overdue?.c || 0
		};
	} else if (wfRole === "customer_pricing") {
		const [awaitingCost, awaitingQuote, submitted] = await Promise.all([
			db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status = 'costing'`).bind(user.company_id).first(),
			db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status = 'quote_ready'`).bind(user.company_id).first(),
			db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND (status = 'quote_sent' OR EXISTS (SELECT 1 FROM workflow_instances wi JOIN workflow_template_steps wts ON wi.current_step_id = wts.id WHERE wi.rfq_id = rfqs.id AND wi.company_id = rfqs.company_id AND wi.status = 'active' AND wts.screen_key = 'submission'))`).bind(user.company_id).first()
		]);
		roleData = {
			awaitingCost: awaitingCost?.c || 0,
			awaitingQuote: awaitingQuote?.c || 0,
			submitted: submitted?.c || 0
		};
	}
	let totalRfqs = null, activeRfqs = null, dueThisWeek = null, overdueRfqs = null, wonRfqs = null, lostRfqs = null;
	if (!isDeptUser) [totalRfqs, activeRfqs, dueThisWeek, overdueRfqs, wonRfqs, lostRfqs] = await Promise.all([
		db.prepare("SELECT COUNT(*) as c FROM rfqs WHERE company_id = ?").bind(user.company_id).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND ${SQL.active}`).bind(user.company_id).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND ${SQL.dueThisWeek}`).bind(user.company_id).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND ${SQL.overdue}`).bind(user.company_id).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND ${SQL.won}`).bind(user.company_id).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND ${SQL.lost}`).bind(user.company_id).first()
	]);
	const isManagerRole = !isDeptUser && [
		"management",
		"admin",
		"read_only"
	].includes(wfRole);
	let recentActivity, myPending, myOverdue, myAwaitingAction;
	let pipelineValue = { results: [] }, wonValue = { results: [] }, lostValue = { results: [] };
	let overdueList = { results: [] }, dueTodayList = { results: [] };
	if (isDeptUser) [recentActivity, myPending, myOverdue, myAwaitingAction] = await Promise.all([
		db.prepare("SELECT type, entity_type, description, created_at FROM activity WHERE user_id = ? ORDER BY created_at DESC LIMIT 8").bind(user.id).all(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND assigned_to = ? AND ${SQL.active}`).bind(user.company_id, user.id).first().catch(() => ({ c: 0 })),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND assigned_to = ? AND ${SQL.overdue}`).bind(user.company_id, user.id).first().catch(() => ({ c: 0 })),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND assigned_to = ? AND ${SQL.active} AND quote_submission_due_date <= date('now','+5 hours','+30 minutes')`).bind(user.company_id, user.id).first().catch(() => ({ c: 0 }))
	]);
	else {
		const myWorkFilter = isManagerRole ? `company_id = ?` : `company_id = ? AND assigned_to = ?`;
		const myWorkBinds = isManagerRole ? [user.company_id] : [user.company_id, user.id];
		[recentActivity, myPending, myOverdue, myAwaitingAction, pipelineValue, wonValue, lostValue, overdueList, dueTodayList] = await Promise.all([
			db.prepare("SELECT type, entity_type, description, created_at FROM activity WHERE user_id = ? ORDER BY created_at DESC LIMIT 8").bind(user.id).all(),
			db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE ${myWorkFilter} AND ${SQL.active}`).bind(...myWorkBinds).first().catch(() => ({ c: 0 })),
			db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE ${myWorkFilter} AND ${SQL.overdue}`).bind(...myWorkBinds).first().catch(() => ({ c: 0 })),
			db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE ${myWorkFilter} AND ${SQL.active} AND quote_submission_due_date <= date('now','+5 hours','+30 minutes')`).bind(...myWorkBinds).first().catch(() => ({ c: 0 })),
			db.prepare(`SELECT currency_code, SUM(COALESCE(total_quote_value, estimated_value)) as total FROM rfqs WHERE company_id = ? AND COALESCE(total_quote_value, estimated_value) IS NOT NULL AND ${SQL.pipeline} GROUP BY currency_code ORDER BY total DESC`).bind(user.company_id).all(),
			db.prepare(`SELECT currency_code, SUM(COALESCE(total_quote_value, estimated_value)) as total FROM rfqs WHERE company_id = ? AND COALESCE(total_quote_value, estimated_value) IS NOT NULL AND ${SQL.won} GROUP BY currency_code ORDER BY total DESC`).bind(user.company_id).all(),
			db.prepare(`SELECT currency_code, SUM(COALESCE(total_quote_value, estimated_value)) as total FROM rfqs WHERE company_id = ? AND COALESCE(total_quote_value, estimated_value) IS NOT NULL AND ${SQL.lost} GROUP BY currency_code ORDER BY total DESC`).bind(user.company_id).all(),
			db.prepare(`SELECT r.id, r.rfq_number, r.part_name, r.quote_submission_due_date, r.status, c.company_name as customer_name FROM rfqs r LEFT JOIN customers c ON r.customer_id = c.id WHERE r.company_id = ? AND ${REMINDER_SQL.overdue} ORDER BY r.quote_submission_due_date ASC`).bind(user.company_id).all(),
			db.prepare(`SELECT r.id, r.rfq_number, r.part_name, r.quote_submission_due_date, r.status, c.company_name as customer_name FROM rfqs r LEFT JOIN customers c ON r.customer_id = c.id WHERE r.company_id = ? AND ${REMINDER_SQL.dueToday} ORDER BY r.rfq_number`).bind(user.company_id).all()
		]);
	}
	myPending?.c, myOverdue?.c, myAwaitingAction?.c;
	todayIST();
	!isDeptUser && (totalRfqs?.c, activeRfqs?.c, dueThisWeek?.c, overdueRfqs?.c, wonRfqs?.c, lostRfqs?.c);
	roleData.assigned;
	roleData.preparation;
	roleData.consolidation;
	roleData.clarifications;
	roleData.rejections;
	roleData.overdue;
	roleData.created;
	roleData.awaitingPD;
	roleData.awaitingQuote;
	roleData.won;
	roleData.lost;
	roleData.winRate;
	const rdPipeline = roleData.pipeline ?? 0;
	roleData.inProgress;
	roleData.completed;
	roleData.awaitingCost;
	roleData.submitted;
	rdPipeline >= 1e7 ? "" + (rdPipeline / 1e7).toFixed(1) : rdPipeline >= 1e5 ? "" + (rdPipeline / 1e5).toFixed(1) : "" + rdPipeline.toLocaleString("en-IN");
	new Proxy({}, { get: (_t, key) => getStageLabel(key) });
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": "Dashboard",
		"user": user
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="space-y-6"><!-- Greeting --><div><h1 class="heading-1-workspace">Welcome back, ${user.name.split(" ")[0]}</h1><p class="text-text-muted text-sm mt-1">${wfRole === "business_development" && "Customer & RFQ Acquisition"}${wfRole === "product_development" && "Technical RFQ Management"}${wfRole === "customer_pricing" && "Costing & Quotation"}${wfRole === "management" && "Executive Overview"}${wfRole === "admin" && "System Administration"}${wfRole === "read_only" && "RFQ Status View"}${![
		"business_development",
		"product_development",
		"customer_pricing",
		"management",
		"admin",
		"read_only"
	].includes(wfRole) && wfRole.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) + " Review"}</p></div><!-- ROLE-BASED KPIs -->${kpiProfile === "intake" ? renderTemplate`${renderComponent($$result, "BdDashboard", $$BdDashboard, {
		"user": user,
		"db": db,
		"templateSteps": templateSteps
	})}` : kpiProfile === "technical" ? renderTemplate`${renderComponent($$result, "PdDashboard", $$PdDashboard, {
		"user": user,
		"db": db,
		"templateSteps": templateSteps
	})}` : kpiProfile === "reviewer" ? renderTemplate`${renderComponent($$result, "DeptReviewerDashboard", $$DeptReviewerDashboard, {
		"user": user,
		"db": db,
		"deptType": wfRole
	})}` : kpiProfile === "pricing" ? renderTemplate`${renderComponent($$result, "PricingDashboard", $$PricingDashboard, {
		"user": user,
		"db": db
	})}` : kpiProfile === "approval" ? renderTemplate`${renderComponent($$result, "MgmtDashboard", $$MgmtDashboard, {
		"user": user,
		"db": db,
		"templateSteps": templateSteps
	})}` : renderTemplate`${renderComponent($$result, "DeptReviewerDashboard", $$DeptReviewerDashboard, {
		"user": user,
		"db": db,
		"deptType": wfRole
	})}`}</div>${renderScript($$result, "C:/Sheet Metal Calculator/src/pages/workspace/index.astro?astro&type=script&index=0&lang.ts")}` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/index.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/index.astro";
var $$url = "/workspace/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/index@_@astro
var page = () => workspace_exports;
//#endregion
export { page };
