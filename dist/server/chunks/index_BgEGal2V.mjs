globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { C as renderTemplate, E as maybeRenderHead, N as createAstro, O as addAttribute, P as createComponent, b as renderComponent, v as renderScript } from "./render_DgW7WSxU.mjs";
import { l as getWorkflowRole } from "./rbac_CQSs_r3b.mjs";
import { n as getUserTier } from "./workspaces_C-GxcbG7.mjs";
import "./compiler_-hQVi-IC.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_B6k62f2a.mjs";
import { n as formatCompactCurrency } from "./currency_CizZX6rH.mjs";
import { c as ownerGroupInClause, i as WORKFLOW_OWNER_GROUPS, l as todayIST, n as REMINDER_SQL, o as isRfqValueVisible, r as SQL, s as ownerGroupCsv, t as DATE_NOW_IST } from "./rfq-filters_VqvKHtna.mjs";
import { i as waitingOn } from "./pd-monitor_B15Vw6Wf.mjs";
import { n as loadWorkQueue } from "./work-queue_CWPuCQor.mjs";
import { n as getStageLabel } from "./rfq-pipeline_C3Vp8gI_.mjs";
import { env } from "cloudflare:workers";
//#region src/components/WorkQueue.astro
createAstro("https://mfgcal.com");
var $$WorkQueue = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$WorkQueue;
	const { items, role, today, waitingItems = [], showValue = true } = Astro.props;
	const cc = (v) => formatCompactCurrency(v, "INR");
	const actions = {
		business_development: {
			quote_sent: "Record Customer Decision",
			hold: "Review Hold Status"
		},
		product_development: {
			reviewing: "Start Product Development Review",
			rfq_preparation: "Start Product Development Review",
			parallel_review: "Coordinate Dept Reviews",
			consolidation: "Consolidate & Approve"
		},
		manufacturing_engineering: {
			pending: "Manufacturing Feasibility Review",
			in_progress: "Complete Mfg Review"
		},
		tool_engineering: {
			pending: "Tool Feasibility Review",
			in_progress: "Complete Tool Review"
		},
		material: {
			pending: "Material Availability Review",
			in_progress: "Complete Material Review"
		},
		sourcing: {
			pending: "Collect Supplier Quotes",
			in_progress: "Complete Sourcing Review"
		},
		customer_pricing: {
			costing: "Prepare Cost Sheet",
			quote_ready: "Send Quote to Customer",
			pricing_review: "Review Pricing"
		},
		management: { management_review: "Executive Approval Required" }
	}[role] || {};
	function getAction(status) {
		return actions[status] || status.replace(/_/g, " ");
	}
	function getSla(due, _status) {
		if (!due) return {
			label: "No Date",
			color: "bg-gray-500/10 text-gray-400 border-gray-500/20"
		};
		const diff = Math.round(((/* @__PURE__ */ new Date(due + "T00:00:00Z")).getTime() - (/* @__PURE__ */ new Date(today + "T00:00:00Z")).getTime()) / 864e5);
		if (diff < -3) return {
			label: "Critical",
			color: "bg-red-500/20 text-red-400 border-red-500/30 animate-pulse"
		};
		if (diff < 0) return {
			label: "Overdue",
			color: "bg-red-500/15 text-red-400 border-red-500/30"
		};
		if (diff === 0) return {
			label: "Due Today",
			color: "bg-orange-500/15 text-orange-400 border-orange-500/30"
		};
		if (diff === 1) return {
			label: "Due Tomorrow",
			color: "bg-amber-500/15 text-amber-400 border-amber-500/30"
		};
		if (diff <= 3) return {
			label: "At Risk",
			color: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20"
		};
		return {
			label: "On Track",
			color: "bg-green-500/10 text-green-400 border-green-500/20"
		};
	}
	function daysInDept(dateStr) {
		if (!dateStr) return 0;
		const d = (dateStr.includes("T") ? dateStr.split("T")[0] : dateStr.split(" ")[0]) || "";
		if (!d || d.length !== 10) return 0;
		const ms = (/* @__PURE__ */ new Date(today + "T00:00:00Z")).getTime() - (/* @__PURE__ */ new Date(d + "T00:00:00Z")).getTime();
		if (isNaN(ms)) return 0;
		return Math.max(0, Math.round(ms / 864e5));
	}
	function fmtDate(dateStr) {
		if (!dateStr) return "—";
		const d = (dateStr.includes("T") ? dateStr.split("T")[0] : dateStr.split(" ")[0]) || "";
		if (!d || d.length !== 10) return "—";
		const months = [
			"Jan",
			"Feb",
			"Mar",
			"Apr",
			"May",
			"Jun",
			"Jul",
			"Aug",
			"Sep",
			"Oct",
			"Nov",
			"Dec"
		];
		const [y, m, day] = d.split("-");
		return `${day}-${months[parseInt(m) - 1]}-${y}`;
	}
	const priorityIcons = {
		critical: "🔴",
		high: "🟠",
		medium: "🟡",
		low: "⚪"
	};
	return renderTemplate`${maybeRenderHead($$result)}<!-- My Work Queue --><div class="bg-surface-card border border-border rounded-xl overflow-hidden"><div class="p-4 border-b border-border flex items-center justify-between"><h2 class="text-sm font-semibold flex items-center gap-2"><svg class="w-4 h-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"></path></svg>My Work Queue${items.length > 0 && renderTemplate`<span class="text-[10px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary font-medium">${items.length}</span>`}</h2><a href="/workspace/rfqs/?stage=quote_sent" class="text-xs text-primary hover:underline">View All →</a></div>${items.length === 0 ? renderTemplate`<div class="p-8 text-center"><p class="text-2xl mb-2">🎉</p><p class="text-sm font-medium">Excellent! No pending tasks assigned.</p><p class="text-xs text-text-muted mt-1">All caught up — check back later.</p></div>` : renderTemplate`<div class="overflow-x-auto"><table class="w-full text-xs"><thead class="bg-surface-elevated"><tr class="text-text-muted"><th class="text-center px-2 py-2 font-medium w-8"></th><th class="text-left px-2 py-2 font-medium">RFQ</th><th class="text-left px-2 py-2 font-medium hidden sm:table-cell">Customer</th><th class="text-left px-2 py-2 font-medium">My Next Action</th><th class="text-center px-2 py-2 font-medium hidden md:table-cell">Days</th><th class="text-left px-2 py-2 font-medium hidden lg:table-cell">Target Date</th><th class="text-center px-2 py-2 font-medium">SLA</th>${showValue && renderTemplate`<th class="text-right px-2 py-2 font-medium hidden lg:table-cell">Value</th>`}<th class="text-center px-2 py-2 font-medium">Action</th></tr></thead><tbody class="divide-y divide-border">${items.map((r) => {
		const sla = getSla(r.quote_submission_due_date, r.status);
		const days = daysInDept(r.stage_entered_at || r.updated_at || r.created_at);
		return renderTemplate`<tr${addAttribute([
			"hover:bg-surface-elevated/50 transition-colors",
			sla.label === "Critical" && "bg-danger/5",
			sla.label === "Overdue" && "bg-danger/5"
		], "class:list")}><td class="px-2 py-2.5 text-center">${priorityIcons[r.priority] || "⚪"}</td><td class="px-2 py-2.5"><a${addAttribute(`/workspace/rfqs/${r.id}/`, "href")} class="text-primary hover:underline font-medium">${r.rfq_number}</a><p class="text-[10px] text-text-muted truncate max-w-[100px] hidden lg:block">${r.part_name || ""}</p></td><td class="px-2 py-2.5 text-text-muted truncate max-w-[120px] hidden sm:table-cell">${r.customer_name || "—"}</td><td class="px-2 py-2.5"><span class="font-medium">${getAction(r.status)}</span></td><td class="px-2 py-2.5 text-center hidden md:table-cell">${days}d</td><td class="px-2 py-2.5 hidden lg:table-cell">${r.quote_submission_due_date || "—"}</td><td class="px-2 py-2.5 text-center"><span${addAttribute(["px-1.5 py-0.5 rounded-full text-[10px] font-medium border", sla.color], "class:list")}>${sla.label}</span></td>${showValue && renderTemplate`<td class="px-2 py-2.5 text-right hidden lg:table-cell">${r.estimated_value && isRfqValueVisible(r.status) ? cc(Number(r.estimated_value)).compact : "—"}</td>`}<td class="px-2 py-2.5 text-center"><a${addAttribute(`/workspace/rfqs/${r.id}/`, "href")} class="px-2 py-1 rounded bg-primary/10 text-primary text-[10px] font-medium hover:bg-primary/20 transition-colors">Open</a></td></tr>`;
	})}</tbody></table></div>`}</div><!-- Waiting on Other Departments (enhanced) -->${waitingItems.length > 0 && renderTemplate`<div class="bg-surface-card border border-border rounded-xl overflow-hidden mt-4"><div class="p-3 border-b border-border"><h3 class="text-xs font-semibold text-text-muted flex items-center gap-2"><svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>Waiting on Other Departments<span class="px-1.5 py-0.5 rounded-full bg-surface-elevated text-[10px]">${waitingItems.length}</span></h3></div><div class="overflow-x-auto"><table class="w-full text-xs"><thead class="bg-surface-elevated"><tr class="text-text-muted"><th class="text-left px-3 py-2 font-medium">RFQ</th><th class="text-left px-3 py-2 font-medium hidden sm:table-cell">Customer</th><th class="text-left px-3 py-2 font-medium">Current Owner</th><th class="text-left px-3 py-2 font-medium hidden md:table-cell">Waiting Since</th><th class="text-center px-3 py-2 font-medium">Days</th><th class="text-left px-3 py-2 font-medium hidden lg:table-cell">Expected</th><th class="text-center px-3 py-2 font-medium">SLA</th></tr></thead><tbody class="divide-y divide-border">${waitingItems.map((r) => {
		const days = daysInDept(r.stage_entered_at || r.updated_at);
		const sla = getSla(r.quote_submission_due_date, r.status);
		return renderTemplate`<tr class="hover:bg-surface-elevated/50 transition-colors"><td class="px-3 py-2"><a${addAttribute(`/workspace/rfqs/${r.id}/`, "href")} class="text-primary/70 hover:underline">${r.rfq_number}</a></td><td class="px-3 py-2 hidden sm:table-cell truncate max-w-[120px]">${r.customer_name || "—"}</td><td class="px-3 py-2"><span class="px-1.5 py-0.5 rounded bg-surface-elevated text-[10px]">${r.owner_label || r.status}</span></td><td class="px-3 py-2 hidden md:table-cell text-text-muted">${fmtDate(r.stage_entered_at || r.updated_at)}</td><td class="px-3 py-2 text-center font-medium">${days}d</td><td class="px-3 py-2 hidden lg:table-cell text-text-muted">${r.quote_submission_due_date || "—"}</td><td class="px-3 py-2 text-center"><span${addAttribute(["px-1.5 py-0.5 rounded-full text-[10px] font-medium border", sla.color], "class:list")}>${sla.label}</span></td></tr>`;
	})}</tbody></table></div></div>`}`;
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
//#region src/components/BdDashboard.astro
createAstro("https://mfgcal.com");
var $$BdDashboard = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$BdDashboard;
	const { user, db } = Astro.props;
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
		db.prepare(`SELECT COALESCE(SUM(estimated_value),0) as v FROM rfqs WHERE company_id = ? AND ${SQL.pipeline}`).bind(user.company_id).first()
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
	const [wonMonth, lostMonth, wonAll, lostAll, avgVal, avgAgeRow, cycleTimeRow, revenueWon] = await Promise.all([
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE user_id = ? AND status = 'won' AND strftime('%Y-%m', updated_at) = strftime('%Y-%m', ${DATE_NOW_IST})`).bind(user.id).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE user_id = ? AND status = 'lost' AND strftime('%Y-%m', updated_at) = strftime('%Y-%m', ${DATE_NOW_IST})`).bind(user.id).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE user_id = ? AND status = 'won'`).bind(user.id).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE user_id = ? AND status = 'lost'`).bind(user.id).first(),
		db.prepare(`SELECT AVG(estimated_value) as v FROM rfqs WHERE company_id = ? AND estimated_value > 0`).bind(user.company_id).first(),
		db.prepare(`SELECT AVG(CASE WHEN julianday(${DATE_NOW_IST}) - julianday(created_at) > 0 THEN julianday(${DATE_NOW_IST}) - julianday(created_at) ELSE NULL END) as d, COUNT(*) as c FROM rfqs WHERE company_id = ? AND ${SQL.active} AND created_at <= ${DATE_NOW_IST}`).bind(user.company_id).first(),
		db.prepare(`SELECT AVG(julianday(COALESCE(won_at, updated_at)) - julianday(created_at)) as d, COUNT(*) as c FROM rfqs WHERE user_id = ? AND status IN ('quote_sent','won','lost') AND julianday(COALESCE(won_at, updated_at)) > julianday(created_at)`).bind(user.id).first(),
		db.prepare(`SELECT COALESCE(SUM(estimated_value),0) as v FROM rfqs WHERE user_id = ? AND status = 'won'`).bind(user.id).first()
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
  WHERE r.company_id = ? AND COALESCE(r.is_draft,0) = 0 AND r.user_id = ? AND r.status IN ('quote_sent')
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
	return renderTemplate`${maybeRenderHead($$result)}<!-- SECTION 1 — Primary KPI Cards --><div class="space-y-6"><div><h2 class="text-xs font-semibold uppercase tracking-wider text-text-muted mb-3">Today's Priorities</h2><div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3"><a href="/workspace/rfqs/?mine=1&status=open" class="bg-surface-card border border-border rounded-lg p-3 hover:border-primary/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">My RFQs</p><p class="text-2xl font-bold mt-1 text-primary">${kpi1.myActive}</p></a><a href="/workspace/rfqs/?status=open" class="bg-surface-card border border-border rounded-lg p-3 hover:border-primary/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">Total Open RFQs (Company)</p><p class="text-2xl font-bold mt-1">${kpi1.companyOpen}</p></a><a href="/workspace/rfqs/?rfq_date=this_month" class="bg-surface-card border border-border rounded-lg p-3 hover:border-primary/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">New This Month</p><p class="text-2xl font-bold mt-1">${kpi1.createdMonth}</p></a><a href="/workspace/rfqs/?due_date=due_today"${addAttribute(["bg-surface-card border rounded-lg p-3 hover:bg-surface-elevated transition-colors", kpi1.dueToday === 0 ? "border-success/30" : kpi1.dueToday <= 5 ? "border-warning/50" : "border-danger/50"], "class:list")}><p class="text-text-muted text-xs">Due Today</p><p${addAttribute(["text-2xl font-bold mt-1", kpi1.dueToday === 0 ? "text-success" : kpi1.dueToday <= 5 ? "text-warning" : "text-danger"], "class:list")}>${kpi1.dueToday}</p></a><a href="/workspace/rfqs/?due_date=due_this_week&status=open" class="bg-surface-card border border-warning/30 rounded-lg p-3 hover:border-warning/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">Due This Week</p><p class="text-2xl font-bold mt-1 text-warning">${kpi1.dueWeek}</p></a><a href="/workspace/rfqs/?due_date=overdue&status=open"${addAttribute(["bg-surface-card border rounded-lg p-3 hover:bg-surface-elevated transition-colors", kpi1.overdue > 0 ? "border-danger/50 bg-danger/5" : "border-border"], "class:list")}><p class="text-text-muted text-xs">Overdue</p><p${addAttribute(["text-2xl font-bold mt-1", kpi1.overdue > 0 ? "text-danger animate-pulse" : ""], "class:list")}>${kpi1.overdue}</p></a></div></div><div><div class="flex items-center justify-between mb-3"><h2 class="text-xs font-semibold uppercase tracking-wider text-text-muted">Workflow Status</h2><span class="text-[10px] text-text-muted">Totals to ${kpi1.companyOpen} Open RFQ${kpi1.companyOpen !== 1 ? "s" : ""}</span></div><div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3"><a${addAttribute(`/workspace/rfqs/?status_in=${ownerGroupCsv(WF.business_development)}`, "href")} class="bg-surface-card border border-blue-500/30 rounded-lg p-3 hover:border-blue-500/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">With Business Development</p><p class="text-2xl font-bold mt-1 text-blue-400">${kpi1.wfBD}</p></a><a${addAttribute(`/workspace/rfqs/?status_in=${ownerGroupCsv(WF.product_development)}`, "href")} class="bg-surface-card border border-indigo-500/30 rounded-lg p-3 hover:border-indigo-500/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">With Product Development</p><p class="text-2xl font-bold mt-1 text-indigo-400">${kpi1.wfPD}</p></a><a href="/workspace/rfqs/reviews/" class="bg-surface-card border border-purple-500/30 rounded-lg p-3 hover:border-purple-500/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">With Parallel Reviews</p><p class="text-2xl font-bold mt-1 text-purple-400">${kpi1.wfParallel}</p></a><a${addAttribute(`/workspace/rfqs/?status_in=${ownerGroupCsv(WF.customer_pricing)}`, "href")} class="bg-surface-card border border-amber-500/30 rounded-lg p-3 hover:border-amber-500/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">With Customer Pricing</p><p class="text-2xl font-bold mt-1 text-amber-400">${kpi1.wfPricing}</p></a><a${addAttribute(`/workspace/rfqs/?status_in=${ownerGroupCsv(WF.management)}`, "href")} class="bg-surface-card border border-orange-500/30 rounded-lg p-3 hover:border-orange-500/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">With Management</p><p class="text-2xl font-bold mt-1 text-orange-400">${kpi1.wfMgmt}</p></a><a${addAttribute(`/workspace/rfqs/?status_in=${ownerGroupCsv(WF.customer_decision)}`, "href")} class="bg-surface-card border border-teal-500/30 rounded-lg p-3 hover:border-teal-500/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">Awaiting Customer Decision</p><p class="text-2xl font-bold mt-1 text-teal-400">${kpi1.wfDecision}</p></a></div></div><!-- SECTION 2 — Performance KPIs --><div><h2 class="text-xs font-semibold uppercase tracking-wider text-text-muted mb-3">Performance</h2><div class="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 gap-2"><a href="/workspace/rfqs/?status=won&rfq_date=this_month" class="bg-surface-card border border-border rounded-lg p-2.5 text-center hover:border-success/50 transition-colors"><p class="text-lg font-bold text-success">${kpi2.wonMonth}</p><p class="text-[10px] text-text-muted">Won (Mine)</p></a><a href="/workspace/rfqs/?status=lost&rfq_date=this_month" class="bg-surface-card border border-border rounded-lg p-2.5 text-center hover:border-danger/50 transition-colors"><p class="text-lg font-bold text-danger">${kpi2.lostMonth}</p><p class="text-[10px] text-text-muted">Lost (Mine)</p></a><div class="bg-surface-card border border-border rounded-lg p-2.5 text-center"><p class="text-lg font-bold"${addAttribute(cc(kpi2.avgVal).full, "title")}>${kpi2.avgVal > 0 ? cc(kpi2.avgVal).compact : "—"}</p><p class="text-[10px] text-text-muted">Avg Value</p></div><a href="/workspace/rfqs/?status=open" class="bg-surface-card border border-border rounded-lg p-2.5 text-center hover:border-primary/50 transition-colors"><p class="text-lg font-bold">${formatKpiDays(avgAgeDays)}</p><p class="text-[10px] text-text-muted">Avg Age</p></a><div class="bg-surface-card border border-border rounded-lg p-2.5 text-center"><p class="text-lg font-bold">${formatKpiDays(cycleTimeDays)}</p><p class="text-[10px] text-text-muted">Cycle Time</p></div></div></div><!-- SECTION 3 — My Work Queue -->${renderComponent($$result, "WorkQueue", $$WorkQueue, {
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
	const { user, db } = Astro.props;
	const today = todayIST();
	const companyId = user.company_id;
	const assigned = await db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id=? AND status IN ('reviewing','parallel_review','consolidation')`).bind(companyId).first();
	const inPrep = await db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id=? AND status='reviewing'`).bind(companyId).first();
	const parallelReview = await db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id=? AND status='parallel_review'`).bind(companyId).first();
	const consolidation = await db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id=? AND status='consolidation'`).bind(companyId).first();
	const dueToday = await db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id=? AND status IN ('reviewing','parallel_review','consolidation') AND quote_submission_due_date=?`).bind(companyId, today).first();
	const overdue = await db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id=? AND status IN ('reviewing','parallel_review','consolidation') AND quote_submission_due_date<?`).bind(companyId, today).first();
	const completedToday = await db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id=? AND DATE(updated_at)=? AND status NOT IN ('reviewing','parallel_review','consolidation')`).bind(companyId, today).first();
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
		owner_label: waitingOn(r.status, waitingTasksByRfq[r.id] || [])
	}));
	const mfgEng = await db.prepare(`SELECT COUNT(*) as c FROM rfq_department_tasks dt JOIN departments d ON dt.department_id=d.id WHERE dt.company_id=? AND d.department_name LIKE '%Manufacturing%' AND dt.status='assigned'`).bind(companyId).first().catch(() => ({ c: 0 }));
	const toolEng = await db.prepare(`SELECT COUNT(*) as c FROM rfq_department_tasks dt JOIN departments d ON dt.department_id=d.id WHERE dt.company_id=? AND d.department_name LIKE '%Tool%' AND dt.status='assigned'`).bind(companyId).first().catch(() => ({ c: 0 }));
	const material = await db.prepare(`SELECT COUNT(*) as c FROM rfq_department_tasks dt JOIN departments d ON dt.department_id=d.id WHERE dt.company_id=? AND d.department_name LIKE '%Material%' AND dt.status='assigned'`).bind(companyId).first().catch(() => ({ c: 0 }));
	const sourcing = await db.prepare(`SELECT COUNT(*) as c FROM rfq_department_tasks dt JOIN departments d ON dt.department_id=d.id WHERE dt.company_id=? AND d.department_name LIKE '%Sourcing%' AND dt.status='assigned'`).bind(companyId).first().catch(() => ({ c: 0 }));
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
	return renderTemplate`${maybeRenderHead($$result)}<div class="space-y-6"><!-- Section 1: KPIs --><div class="grid grid-cols-2 md:grid-cols-4 gap-4">${kpis.map((kpi) => renderTemplate`<a${addAttribute(kpi.href, "href")} class="bg-surface-card border border-border rounded-lg p-4 hover:border-primary/50 hover:bg-surface-elevated transition-colors block"><p class="text-text-muted text-sm">${kpi.label}</p><p${addAttribute(`text-2xl font-bold ${kpi.color}`, "class")}>${kpi.value}</p></a>`)}</div><!-- Section 2: Work Queue -->${renderComponent($$result, "WorkQueue", $$WorkQueue, {
		"items": workQueue?.results || [],
		"role": "product_development",
		"today": today,
		"waitingItems": waitingWithLabels,
		"showValue": false
	})}<!-- Section 3: Two-column grid --><div class="grid grid-cols-1 md:grid-cols-2 gap-4"><!-- Department Review Status --><div class="bg-surface-card border border-border rounded-lg p-4"><h3 class="font-semibold mb-4">Department Review Status</h3><div class="space-y-3"><div class="flex justify-between"><span class="text-text-muted">Manufacturing Engineering</span><span class="font-medium">${mfgEng?.c ?? 0} pending</span></div><div class="flex justify-between"><span class="text-text-muted">Tool Engineering</span><span class="font-medium">${toolEng?.c ?? 0} pending</span></div><div class="flex justify-between"><span class="text-text-muted">Material</span><span class="font-medium">${material?.c ?? 0} pending</span></div><div class="flex justify-between"><span class="text-text-muted">Sourcing</span><span class="font-medium">${sourcing?.c ?? 0} pending</span></div></div></div><!-- Upcoming Deadlines --><div class="bg-surface-card border border-border rounded-lg p-4"><h3 class="font-semibold mb-4">Upcoming Deadlines</h3><div class="space-y-3"><a href="/workspace/rfqs/?status_in=reviewing,parallel_review,consolidation&due_date=overdue" class="flex justify-between hover:bg-surface-elevated transition-colors rounded p-1"><span class="text-danger">Overdue</span><span class="font-medium text-danger">${overdue?.c ?? 0}</span></a><a href="/workspace/rfqs/?status_in=reviewing,parallel_review,consolidation&due_date=due_today" class="flex justify-between hover:bg-surface-elevated transition-colors rounded p-1"><span class="text-warning">Due Today</span><span class="font-medium text-warning">${dueToday?.c ?? 0}</span></a><a href="/workspace/rfqs/?status_in=reviewing,parallel_review,consolidation&due_date=due_this_week" class="flex justify-between hover:bg-surface-elevated transition-colors rounded p-1"><span class="text-text-muted">Due This Week</span><span class="font-medium">${dueThisWeek?.c ?? 0}</span></a></div></div></div><!-- Section 4: Recent Activity --><div class="bg-surface-card border border-border rounded-lg p-4"><h3 class="font-semibold mb-4">Recent Activity</h3><div class="space-y-2">${(activities?.results ?? []).map((a) => renderTemplate`<div class="flex justify-between items-center py-1 border-b border-border last:border-0"><span class="text-sm">${a.description ?? a.action}</span><span class="text-xs text-text-muted">${a.created_at}</span></div>`)}${(activities?.results ?? []).length === 0 && renderTemplate`<p class="text-text-muted text-sm">No recent activity</p>`}</div></div><!-- Personal Notifications -->${renderComponent($$result, "PersonalNotifications", $$PersonalNotifications, { "notifications": personalNotifs.results || [] })}<!-- Section 5: Quick Actions --><div class="grid grid-cols-2 md:grid-cols-4 gap-4">${[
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
	].map((action) => renderTemplate`<a${addAttribute(action.href, "href")} class="bg-surface-card border border-border rounded-lg p-4 text-center hover:border-primary/50 hover:bg-surface-elevated transition-colors block"><span class="text-2xl">${action.icon}</span><p class="mt-2 text-sm font-medium">${action.label}</p></a>`)}</div></div>`;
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
	})[deptType];
	const queueItems = await loadWorkQueue(db, {
		...user,
		access_type: deptType
	});
	const [assigned, inProgress, completed, overdue] = await Promise.all([
		db.prepare(`SELECT COUNT(*) as c FROM rfq_department_tasks WHERE assigned_to=? AND status IN ('assigned','in_progress')`).bind(user.id).first().catch(() => ({ c: 0 })),
		db.prepare(`SELECT COUNT(*) as c FROM rfq_department_tasks WHERE assigned_to=? AND status='in_progress'`).bind(user.id).first().catch(() => ({ c: 0 })),
		db.prepare(`SELECT COUNT(*) as c FROM rfq_department_tasks WHERE assigned_to=? AND status='completed'`).bind(user.id).first().catch(() => ({ c: 0 })),
		db.prepare(`SELECT COUNT(*) as c FROM rfq_department_tasks WHERE assigned_to=? AND status='assigned' AND created_at < date('now','-7 days')`).bind(user.id).first().catch(() => ({ c: 0 }))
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
	return renderTemplate`${maybeRenderHead($$result)}<div class="space-y-6"><!-- KPIs --><div class="grid grid-cols-2 sm:grid-cols-4 gap-3"><a href="/workspace/tasks/?status=assigned" class="bg-surface-card border border-border rounded-lg p-3 hover:border-primary/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">My Assigned</p><p class="text-2xl font-bold mt-1 text-primary">${assigned?.c || 0}</p></a><a href="/workspace/tasks/?status=in_progress" class="bg-surface-card border border-primary/30 rounded-lg p-3 hover:border-primary/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">In Progress</p><p class="text-2xl font-bold mt-1 text-warning">${inProgress?.c || 0}</p></a><a href="/workspace/tasks/?status=completed" class="bg-surface-card border border-success/30 rounded-lg p-3 hover:border-success/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">Completed</p><p class="text-2xl font-bold mt-1 text-success">${completed?.c || 0}</p></a><div class="bg-surface-card border border-danger/30 rounded-lg p-3"><p class="text-text-muted text-xs">Overdue</p><p class="text-2xl font-bold mt-1 text-danger">${overdue?.c || 0}</p></div></div><!-- Work Queue -->${renderComponent($$result, "WorkQueue", $$WorkQueue, {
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
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status = 'quote_sent'`).bind(user.company_id).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND quote_submission_due_date = ${DATE_NOW_IST} AND status IN ('costing','quote_ready')`).bind(user.company_id).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND quote_submission_due_date < ${DATE_NOW_IST} AND status IN ('costing','quote_ready')`).bind(user.company_id).first(),
		db.prepare(`SELECT COALESCE(SUM(estimated_value),0) as v FROM rfqs WHERE company_id = ? AND status IN ('quote_sent','quote_submitted')`).bind(user.company_id).first()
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
  SELECT status, COUNT(*) as c, COALESCE(SUM(estimated_value),0) as v
  FROM rfqs WHERE company_id = ? AND status IN ('costing','quote_ready','quote_sent')
  GROUP BY status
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
	const avgPricingTime = await db.prepare(`SELECT AVG(julianday(${DATE_NOW_IST}) - julianday(updated_at)) as d FROM rfqs WHERE company_id=? AND status='costing'`).bind(user.company_id).first().catch(() => ({ d: 0 }));
	const avgPricingDays = Math.round(avgPricingTime?.d || 0);
	const personalNotifs = await db.prepare("SELECT id, type, title, message, link, created_at FROM notifications WHERE user_id=? AND is_read=0 ORDER BY created_at DESC LIMIT 10").bind(user.id).all().catch(() => ({ results: [] }));
	return renderTemplate`${maybeRenderHead($$result)}<div class="space-y-6"><!-- Section 1 — KPI Cards --><div><h2 class="text-xs font-semibold uppercase tracking-wider text-text-muted mb-3">Pricing Overview</h2><div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3"><a href="/workspace/rfqs/?status=costing" class="bg-surface-card border border-amber-500/30 rounded-lg p-3 hover:border-amber-500/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">Awaiting Costing</p><p class="text-2xl font-bold mt-1 text-amber-400">${kpis.costing}</p></a><a href="/workspace/rfqs/?status=quote_ready" class="bg-surface-card border border-cyan-500/30 rounded-lg p-3 hover:border-cyan-500/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">Quotes Ready</p><p class="text-2xl font-bold mt-1 text-cyan-400">${kpis.quoteReady}</p></a><a href="/workspace/rfqs/?status=quote_sent" class="bg-surface-card border border-teal-500/30 rounded-lg p-3 hover:border-teal-500/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">Quotes Submitted</p><p class="text-2xl font-bold mt-1 text-teal-400">${kpis.quoteSent}</p></a><a href="/workspace/rfqs/?status_in=costing,quote_ready&due_date=due_today"${addAttribute(["bg-surface-card border rounded-lg p-3 hover:bg-surface-elevated transition-colors", kpis.dueToday > 0 ? "border-warning/50" : "border-border"], "class:list")}><p class="text-text-muted text-xs">Due Today</p><p${addAttribute(["text-2xl font-bold mt-1", kpis.dueToday > 0 ? "text-warning" : ""], "class:list")}>${kpis.dueToday}</p></a><a href="/workspace/rfqs/?status_in=costing,quote_ready&due_date=overdue"${addAttribute(["bg-surface-card border rounded-lg p-3 hover:bg-surface-elevated transition-colors", kpis.overdue > 0 ? "border-danger/50 bg-danger/5" : "border-border"], "class:list")}><p class="text-text-muted text-xs">Overdue</p><p${addAttribute(["text-2xl font-bold mt-1", kpis.overdue > 0 ? "text-danger animate-pulse" : ""], "class:list")}>${kpis.overdue}</p></a><a href="/workspace/rfqs/?status_in=costing,quote_ready,quote_sent" class="bg-surface-card border border-blue-500/30 rounded-lg p-3 hover:border-blue-500/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">Pipeline Value</p><p class="text-2xl font-bold mt-1 text-blue-400"${addAttribute(cc(kpis.pipelineVal).full, "title")}>${cc(kpis.pipelineVal).compact}</p></a><div class="bg-surface-card border border-border rounded-lg p-3"><p class="text-text-muted text-xs">Avg Pricing Time</p><p class="text-2xl font-bold mt-1">${avgPricingDays}d</p></div></div></div><!-- Section 2 — Work Queue -->${renderComponent($$result, "WorkQueue", $$WorkQueue, {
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
	const { user, db } = Astro.props;
	const today = todayIST();
	const cc = (v) => formatCompactCurrency(v, "INR");
	const cid = user.company_id;
	const [total, active, overdueCount, won, lost, pipelineVal, revenueWon, revenueLost] = await Promise.all([
		db.prepare("SELECT COUNT(*) as c FROM rfqs WHERE company_id=?").bind(cid).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id=? AND ${SQL.active}`).bind(cid).first(),
		db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id=? AND ${SQL.overdue}`).bind(cid).first(),
		db.prepare("SELECT COUNT(*) as c FROM rfqs WHERE company_id=? AND status='won'").bind(cid).first(),
		db.prepare("SELECT COUNT(*) as c FROM rfqs WHERE company_id=? AND status='lost'").bind(cid).first(),
		db.prepare(`SELECT COALESCE(SUM(estimated_value),0) as v FROM rfqs WHERE company_id=? AND ${SQL.pipeline}`).bind(cid).first(),
		db.prepare("SELECT COALESCE(SUM(estimated_value),0) as v FROM rfqs WHERE company_id=? AND status='won'").bind(cid).first(),
		db.prepare("SELECT COALESCE(SUM(estimated_value),0) as v FROM rfqs WHERE company_id=? AND status='lost'").bind(cid).first()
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
	const [bizDev, productDev, custPricing, mgmtReview, quoteSent] = await Promise.all([
		db.prepare("SELECT COUNT(*) as c FROM rfqs WHERE company_id=? AND status IN ('new','rfq_received')").bind(cid).first(),
		db.prepare("SELECT COUNT(*) as c FROM rfqs WHERE company_id=? AND status IN ('reviewing','parallel_review','consolidation')").bind(cid).first(),
		db.prepare("SELECT COUNT(*) as c FROM rfqs WHERE company_id=? AND status IN ('costing','quote_ready')").bind(cid).first(),
		db.prepare("SELECT COUNT(*) as c FROM rfqs WHERE company_id=? AND status='management_review'").bind(cid).first(),
		db.prepare("SELECT COUNT(*) as c FROM rfqs WHERE company_id=? AND status='quote_sent'").bind(cid).first()
	]);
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
	return renderTemplate`${maybeRenderHead($$result)}<div class="space-y-6"><!-- KPI Row 1 --><div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3"><a href="/workspace/rfqs/" class="bg-surface-card border border-border rounded-lg p-3 hover:border-primary/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">Total RFQs</p><p class="text-2xl font-bold mt-1">${total?.c || 0}</p></a><a href="/workspace/rfqs/?status=open" class="bg-surface-card border border-primary/30 rounded-lg p-3 hover:border-primary/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">Active</p><p class="text-2xl font-bold mt-1 text-primary">${active?.c || 0}</p></a><a href="/workspace/rfqs/?due_date=overdue&status=open"${addAttribute(["bg-surface-card border rounded-lg p-3 hover:bg-surface-elevated transition-colors", (overdueCount?.c || 0) > 0 ? "border-danger/50" : "border-border"], "class:list")}><p class="text-text-muted text-xs">Overdue</p><p${addAttribute(["text-2xl font-bold mt-1", (overdueCount?.c || 0) > 0 ? "text-danger" : ""], "class:list")}>${overdueCount?.c || 0}</p></a><a href="/workspace/rfqs/?status=won" class="bg-surface-card border border-success/30 rounded-lg p-3 hover:border-success/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">Won</p><p class="text-2xl font-bold mt-1 text-success">${wonN}</p></a><a href="/workspace/rfqs/?status=lost" class="bg-surface-card border border-danger/30 rounded-lg p-3 hover:border-danger/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">Lost</p><p class="text-2xl font-bold mt-1 text-danger">${lostN}</p></a><a href="/workspace/rfqs/?status_in=won,lost" class="bg-surface-card border border-border rounded-lg p-3 hover:border-primary/50 hover:bg-surface-elevated transition-colors"><p class="text-text-muted text-xs">Win Rate</p><p class="text-2xl font-bold mt-1">${winRate}%</p></a></div><!-- KPI Row 2 - Financial --><div class="grid grid-cols-3 gap-3"><a href="/workspace/rfqs/?status=open" class="bg-surface-card border border-border rounded-lg p-3 hover:border-blue-500/50 hover:bg-surface-elevated transition-colors text-center"><p class="text-text-muted text-xs">Pipeline Value</p><p class="text-xl font-bold mt-1 text-blue-400"${addAttribute(cc(pipelineVal?.v || 0).full, "title")}>${cc(pipelineVal?.v || 0).compact}</p></a><a href="/workspace/rfqs/?status=won" class="bg-surface-card border border-border rounded-lg p-3 hover:border-success/50 hover:bg-surface-elevated transition-colors text-center"><p class="text-text-muted text-xs">Revenue Won</p><p class="text-xl font-bold mt-1 text-success"${addAttribute(cc(revenueWon?.v || 0).full, "title")}>${cc(revenueWon?.v || 0).compact}</p></a><a href="/workspace/rfqs/?status=lost" class="bg-surface-card border border-border rounded-lg p-3 hover:border-danger/50 hover:bg-surface-elevated transition-colors text-center"><p class="text-text-muted text-xs">Revenue Lost</p><p class="text-xl font-bold mt-1 text-danger"${addAttribute(cc(revenueLost?.v || 0).full, "title")}>${cc(revenueLost?.v || 0).compact}</p></a></div><!-- Work Queue (Management Approvals) -->${renderComponent($$result, "WorkQueue", $$WorkQueue, {
		"items": workQueue.results || [],
		"role": "management",
		"today": today
	})}<!-- Department Bottlenecks --><div class="bg-surface-card border border-border rounded-xl p-4"><h3 class="text-sm font-semibold mb-3">Department Bottlenecks</h3><div class="grid grid-cols-2 sm:grid-cols-5 gap-3"><a href="/workspace/rfqs/?status_in=new,rfq_received" class="p-3 bg-surface-elevated rounded-lg text-center hover:border-primary/30 border border-transparent transition-colors"><p class="text-xl font-bold">${bizDev?.c || 0}</p><p class="text-[10px] text-text-muted">Business Dev</p></a><a href="/workspace/rfqs/?status_in=reviewing,parallel_review,consolidation" class="p-3 bg-surface-elevated rounded-lg text-center hover:border-primary/30 border border-transparent transition-colors"><p class="text-xl font-bold">${productDev?.c || 0}</p><p class="text-[10px] text-text-muted">Product Dev</p></a><a href="/workspace/rfqs/?status_in=costing,quote_ready" class="p-3 bg-surface-elevated rounded-lg text-center hover:border-primary/30 border border-transparent transition-colors"><p class="text-xl font-bold">${custPricing?.c || 0}</p><p class="text-[10px] text-text-muted">Pricing</p></a><a href="/workspace/rfqs/?status=management_review" class="p-3 bg-surface-elevated rounded-lg text-center hover:border-primary/30 border border-transparent transition-colors"><p class="text-xl font-bold">${mgmtReview?.c || 0}</p><p class="text-[10px] text-text-muted">Mgmt Review</p></a><a href="/workspace/rfqs/?status=quote_sent" class="p-3 bg-surface-elevated rounded-lg text-center hover:border-primary/30 border border-transparent transition-colors"><p class="text-xl font-bold">${quoteSent?.c || 0}</p><p class="text-[10px] text-text-muted">Quote Sent</p></a></div></div><!-- Overdue & Due Today --><div class="grid sm:grid-cols-2 gap-4"><div class="bg-surface-card border border-border rounded-xl p-4"><h3 class="text-xs font-semibold text-danger mb-2">🚨 Overdue (${overdueList.results?.length || 0})</h3>${(overdueList.results || []).length === 0 ? renderTemplate`<p class="text-xs text-text-muted">No overdue RFQs</p>` : renderTemplate`<div class="space-y-1.5 max-h-[180px] overflow-y-auto">${(overdueList.results || []).map((r) => renderTemplate`<a${addAttribute(`/workspace/rfqs/${r.id}/`, "href")} class="block p-2 bg-danger/5 border border-danger/20 rounded hover:bg-danger/10 transition-colors"><div class="flex justify-between"><span class="text-xs font-medium">${r.rfq_number}</span><span class="text-[10px] text-danger">${daysOverdue(r.quote_submission_due_date)}d</span></div><p class="text-[10px] text-text-muted truncate">${r.customer_name || ""}</p></a>`)}</div>`}</div><div class="bg-surface-card border border-border rounded-xl p-4"><h3 class="text-xs font-semibold text-warning mb-2">⚠️ Due Today (${dueTodayList.results?.length || 0})</h3>${(dueTodayList.results || []).length === 0 ? renderTemplate`<p class="text-xs text-text-muted">No RFQs due today</p>` : renderTemplate`<div class="space-y-1.5 max-h-[180px] overflow-y-auto">${(dueTodayList.results || []).map((r) => renderTemplate`<a${addAttribute(`/workspace/rfqs/${r.id}/`, "href")} class="block p-2 bg-warning/5 border border-warning/20 rounded hover:bg-warning/10 transition-colors"><p class="text-xs font-medium">${r.rfq_number}</p><p class="text-[10px] text-text-muted truncate">${r.customer_name || ""}</p></a>`)}</div>`}</div></div><!-- Recent Activity --><div class="bg-surface-card border border-border rounded-xl"><div class="p-3 border-b border-border"><h3 class="text-xs font-semibold text-text-muted">Recent Activity</h3></div><div class="p-3 max-h-[200px] overflow-y-auto">${(recentActivity.results || []).length === 0 ? renderTemplate`<p class="text-xs text-text-muted text-center py-4">No activity.</p>` : renderTemplate`<div class="space-y-2">${(recentActivity.results || []).map((a) => renderTemplate`<div class="flex items-start gap-2"><div class="w-1.5 h-1.5 rounded-full bg-primary mt-1.5 shrink-0"></div><div class="flex-1"><p class="text-xs">${a.description}</p><p class="text-[10px] text-text-muted">${timeAgo(a.created_at)}</p></div></div>`)}</div>`}</div></div><!-- Personal Notifications -->${renderComponent($$result, "PersonalNotifications", $$PersonalNotifications, { "notifications": personalNotifs.results || [] })}<!-- Quick Actions --><div class="grid grid-cols-2 sm:grid-cols-5 gap-3"><a href="/workspace/analytics/" class="flex items-center gap-2 p-3 bg-surface-card border border-border rounded-lg hover:border-primary/50 transition-colors"><span class="text-sm">📈</span><span class="text-xs font-medium">View Pipeline</span></a><a href="/workspace/analytics/" class="flex items-center gap-2 p-3 bg-surface-card border border-border rounded-lg hover:border-primary/50 transition-colors"><span class="text-sm">📊</span><span class="text-xs font-medium">Analytics</span></a><a href="/workspace/reports/" class="flex items-center gap-2 p-3 bg-surface-card border border-border rounded-lg hover:border-primary/50 transition-colors"><span class="text-sm">📋</span><span class="text-xs font-medium">Reports</span></a><a href="/workspace/queue/" class="flex items-center gap-2 p-3 bg-surface-card border border-border rounded-lg hover:border-primary/50 transition-colors"><span class="text-sm">📦</span><span class="text-xs font-medium">Queue</span></a><a href="/workspace/settings/" class="flex items-center gap-2 p-3 bg-surface-card border border-border rounded-lg hover:border-primary/50 transition-colors"><span class="text-sm">⚙️</span><span class="text-xs font-medium">Settings</span></a></div></div>`;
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
	let roleData = {};
	if (wfRole === "business_development") {
		const [created, awaitingPD, awaitingQuote, won, lost, pipeline] = await Promise.all([
			db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND created_at >= date('now','start of month')`).bind(user.company_id).first(),
			db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status = 'reviewing'`).bind(user.company_id).first(),
			db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status = 'quote_ready'`).bind(user.company_id).first(),
			db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status = 'won'`).bind(user.company_id).first(),
			db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status = 'lost'`).bind(user.company_id).first(),
			db.prepare(`SELECT COALESCE(SUM(estimated_value),0) as v FROM rfqs WHERE company_id = ? AND status IN ('quote_sent','quote_submitted')`).bind(user.company_id).first()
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
			db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status IN ('reviewing','parallel_review','consolidation') AND quote_submission_due_date < date('now')`).bind(user.company_id).first()
		]);
		roleData = {
			assigned: assigned?.c || 0,
			preparation: preparation?.c || 0,
			consolidation: consolidation?.c || 0,
			clarifications: clarifications?.c || 0,
			rejections: rejections?.c || 0,
			overdue: overdue?.c || 0
		};
	} else if ([
		"manufacturing_engineering",
		"tool_engineering",
		"material",
		"sourcing"
	].includes(wfRole)) {
		const [myAssigned, myProgress, myCompleted, myOverdue] = await Promise.all([
			db.prepare(`SELECT COUNT(*) as c FROM rfq_parallel_reviews WHERE assigned_to = ? AND status = 'pending'`).bind(user.id).first().catch(() => ({ c: 0 })),
			db.prepare(`SELECT COUNT(*) as c FROM rfq_parallel_reviews WHERE assigned_to = ? AND status = 'in_progress'`).bind(user.id).first().catch(() => ({ c: 0 })),
			db.prepare(`SELECT COUNT(*) as c FROM rfq_parallel_reviews WHERE assigned_to = ? AND status = 'completed'`).bind(user.id).first().catch(() => ({ c: 0 })),
			db.prepare(`SELECT COUNT(*) as c FROM rfq_parallel_reviews WHERE assigned_to = ? AND status = 'pending' AND created_at < date('now','-7 days')`).bind(user.id).first().catch(() => ({ c: 0 }))
		]);
		roleData = {
			assigned: myAssigned?.c || 0,
			inProgress: myProgress?.c || 0,
			completed: myCompleted?.c || 0,
			overdue: myOverdue?.c || 0
		};
	} else if (wfRole === "customer_pricing") {
		const [awaitingCost, awaitingQuote, submitted] = await Promise.all([
			db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status = 'costing'`).bind(user.company_id).first(),
			db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status = 'quote_ready'`).bind(user.company_id).first(),
			db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status = 'quote_sent'`).bind(user.company_id).first()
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
			db.prepare(`SELECT currency_code, SUM(estimated_value) as total FROM rfqs WHERE company_id = ? AND estimated_value IS NOT NULL AND ${SQL.pipeline} GROUP BY currency_code ORDER BY total DESC`).bind(user.company_id).all(),
			db.prepare(`SELECT currency_code, SUM(estimated_value) as total FROM rfqs WHERE company_id = ? AND estimated_value IS NOT NULL AND ${SQL.won} GROUP BY currency_code ORDER BY total DESC`).bind(user.company_id).all(),
			db.prepare(`SELECT currency_code, SUM(estimated_value) as total FROM rfqs WHERE company_id = ? AND estimated_value IS NOT NULL AND ${SQL.lost} GROUP BY currency_code ORDER BY total DESC`).bind(user.company_id).all(),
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
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="space-y-6"><!-- Greeting --><div><h1 class="heading-1-workspace">Welcome back, ${user.name.split(" ")[0]}</h1><p class="text-text-muted text-sm mt-1">${wfRole === "business_development" && "Customer & RFQ Acquisition"}${wfRole === "product_development" && "Technical RFQ Management"}${wfRole === "manufacturing_engineering" && "Manufacturing Feasibility"}${wfRole === "tool_engineering" && "Tooling Feasibility"}${wfRole === "material" && "Raw Material Feasibility"}${wfRole === "sourcing" && "Supplier & Bought-Out Part Reviews"}${wfRole === "customer_pricing" && "Costing & Quotation"}${wfRole === "management" && "Executive Overview"}${wfRole === "admin" && "System Administration"}${wfRole === "read_only" && "RFQ Status View"}</p></div><!-- ROLE-BASED KPIs -->${wfRole === "business_development" && renderTemplate`${renderComponent($$result, "BdDashboard", $$BdDashboard, {
		"user": user,
		"db": db
	})}`}${wfRole === "product_development" && renderTemplate`${renderComponent($$result, "PdDashboard", $$PdDashboard, {
		"user": user,
		"db": db
	})}`}${[
		"manufacturing_engineering",
		"tool_engineering",
		"material",
		"sourcing"
	].includes(wfRole) && renderTemplate`${renderComponent($$result, "DeptReviewerDashboard", $$DeptReviewerDashboard, {
		"user": user,
		"db": db,
		"deptType": wfRole
	})}`}${wfRole === "customer_pricing" && renderTemplate`${renderComponent($$result, "PricingDashboard", $$PricingDashboard, {
		"user": user,
		"db": db
	})}`}${(wfRole === "management" || wfRole === "admin" || wfRole === "read_only") && renderTemplate`${renderComponent($$result, "MgmtDashboard", $$MgmtDashboard, {
		"user": user,
		"db": db
	})}`}</div>${renderScript($$result, "C:/Sheet Metal Calculator/src/pages/workspace/index.astro?astro&type=script&index=0&lang.ts")}` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/index.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/index.astro";
var $$url = "/workspace/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/index@_@astro
var page = () => workspace_exports;
//#endregion
export { page };
