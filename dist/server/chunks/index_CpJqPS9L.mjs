globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, d as renderTemplate, h as maybeRenderHead, i as renderComponent, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { u as getWorkflowRole } from "./rbac_CovylN5n.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_vltqn-pJ.mjs";
import { n as getCriticalRfqs, o as getManagementKpis, t as getAgeingAnalytics } from "./service_D2BNPhTw.mjs";
import { l as todayIST } from "./rfq-filters_D9WueRMs.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/analytics/index.astro
var analytics_exports = /* @__PURE__ */ __exportAll({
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
	if (!user.company_id) return Astro.redirect("/workspace");
	const role = getWorkflowRole(user);
	if (!(user.role === "owner" || user.role === "admin" || user.role === "super_admin" || user.role === "sales" || role === "admin" || role === "business_development") && ![
		"management",
		"business_development",
		"customer_pricing"
	].includes(role)) return Astro.redirect("/workspace");
	const tab = Astro.url.searchParams.get("tab") || "overview";
	let kpis = null, ageing = [], critical = [];
	let analyticsError = "";
	if (tab === "overview") {
		const f = { company_id: user.company_id };
		try {
			[kpis, ageing, critical] = await Promise.all([
				getManagementKpis(db, f),
				getAgeingAnalytics(db, f),
				getCriticalRfqs(db, f)
			]);
		} catch (e) {
			console.error("[Analytics Error]", e);
			analyticsError = "Report data unavailable. Please contact administrator.";
			kpis = {
				total_rfqs: 0,
				open_rfqs: 0,
				pipeline_value: 0,
				win_rate_pct: 0,
				overdue_rfqs: 0,
				avg_cycle_time: 0
			};
			ageing = [];
			critical = [];
		}
	}
	const today = todayIST();
	const stageOwner = {
		new: "Business Development",
		reviewing: "Product Development",
		parallel_review: "Product Development",
		consolidation: "Product Development",
		costing: "Customer Pricing",
		quote_preparation: "Customer Pricing",
		management_review: "Management",
		quote_ready: "Customer Pricing",
		quote_sent: "Business Development"
	};
	const completedStages = /* @__PURE__ */ new Set(["quote_ready", "quote_sent"]);
	let deptQueue = [];
	let mostLoaded = null;
	let mostDelayed = null;
	let bestPerforming = null;
	let largestBottleneck = null;
	let reviewRfqDetails = [];
	let filteredRfqs = [];
	let totalFiltered = 0;
	let totalPages = 0;
	const deptFilter = Astro.url.searchParams.get("dept") || "";
	const page = Math.max(1, parseInt(Astro.url.searchParams.get("page") || "1"));
	const perPage = [
		5,
		10,
		20,
		50
	].includes(Number(Astro.url.searchParams.get("per_page"))) ? Number(Astro.url.searchParams.get("per_page")) : 10;
	if (tab === "queue") {
		const rfqStatusAgg = await db.prepare(`SELECT status, COUNT(*) as cnt, SUM(CASE WHEN quote_submission_due_date < date('now','+5 hours','+30 minutes') THEN 1 ELSE 0 END) as overdue_cnt FROM rfqs WHERE company_id = ? AND status NOT IN ('won','lost','cancelled','archived') GROUP BY status`).bind(user.company_id).all();
		let allDepts = [];
		try {
			allDepts = ((await db.prepare(`SELECT department_name FROM departments WHERE company_id = ? AND is_active = 1 AND department_code NOT IN ('ADMIN') ORDER BY department_name`).bind(user.company_id).all()).results || []).map((d) => d.department_name);
		} catch {}
		let hasDeptTargets = false;
		try {
			hasDeptTargets = ((await db.prepare(`SELECT COUNT(*) as cnt FROM rfq_department_targets WHERE company_id = ? LIMIT 1`).bind(user.company_id).first())?.cnt || 0) > 0;
		} catch {}
		let reviewAgg = [];
		if (hasDeptTargets) try {
			reviewAgg = (await db.prepare(`SELECT department_name, SUM(CASE WHEN status = 'completed' OR actual_completion_date IS NOT NULL THEN 1 ELSE 0 END) as processed, SUM(CASE WHEN status != 'completed' AND actual_completion_date IS NULL THEN 1 ELSE 0 END) as pending, SUM(CASE WHEN status != 'completed' AND actual_completion_date IS NULL AND target_date < date('now','+5 hours','+30 minutes') THEN 1 ELSE 0 END) as overdue, SUM(CASE WHEN (status = 'completed' OR actual_completion_date IS NOT NULL) AND target_date IS NOT NULL AND actual_completion_date <= target_date THEN 1 ELSE 0 END) as on_time FROM rfq_department_targets WHERE company_id = ? GROUP BY department_name`).bind(user.company_id).all()).results || [];
		} catch {}
		else try {
			reviewAgg = (await db.prepare(`SELECT d.department_name, SUM(CASE WHEN dt.status = 'completed' OR dt.actual_completion_date IS NOT NULL THEN 1 ELSE 0 END) as processed, SUM(CASE WHEN dt.status != 'completed' AND dt.actual_completion_date IS NULL THEN 1 ELSE 0 END) as pending, SUM(CASE WHEN dt.status != 'completed' AND dt.actual_completion_date IS NULL AND dt.target_date < date('now','+5 hours','+30 minutes') THEN 1 ELSE 0 END) as overdue, SUM(CASE WHEN (dt.status = 'completed' OR dt.actual_completion_date IS NOT NULL) AND dt.target_date IS NOT NULL AND dt.actual_completion_date <= dt.target_date THEN 1 ELSE 0 END) as on_time FROM rfq_department_tasks dt JOIN departments d ON dt.department_id = d.id WHERE dt.company_id = ? GROUP BY d.department_name`).bind(user.company_id).all()).results || [];
		} catch {}
		let stageAgg = [];
		try {
			stageAgg = (await db.prepare(`SELECT owner_department, SUM(CASE WHEN actual_completion_date IS NOT NULL THEN 1 ELSE 0 END) as processed, SUM(CASE WHEN actual_completion_date IS NOT NULL AND actual_completion_date <= target_date THEN 1 ELSE 0 END) as on_time FROM rfq_stage_targets WHERE company_id = ? GROUP BY owner_department`).bind(user.company_id).all()).results || [];
		} catch {}
		const deptMap = {};
		function ensure(dept) {
			if (!deptMap[dept]) deptMap[dept] = {
				dept,
				pending: 0,
				overdue: 0,
				processed: 0,
				onTime: 0
			};
		}
		for (const d of allDepts) ensure(d);
		(rfqStatusAgg.results || []).some((r) => r.status === "parallel_review");
		for (const r of rfqStatusAgg.results || []) {
			if (r.status === "parallel_review" && (hasDeptTargets || reviewAgg.length > 0)) continue;
			const dept = stageOwner[r.status] || "Other";
			ensure(dept);
			if (completedStages.has(r.status)) deptMap[dept].processed += r.cnt;
			else {
				deptMap[dept].pending += r.cnt;
				deptMap[dept].overdue += r.overdue_cnt || 0;
			}
		}
		let completedRfqCount = 0;
		try {
			completedRfqCount = (await db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status IN ('won','lost')`).bind(user.company_id).first())?.c || 0;
		} catch {}
		for (const ra of reviewAgg) {
			ensure(ra.department_name);
			deptMap[ra.department_name].processed += ra.processed || 0;
			deptMap[ra.department_name].pending += ra.pending || 0;
			deptMap[ra.department_name].overdue += ra.overdue || 0;
			deptMap[ra.department_name].onTime += ra.on_time || 0;
		}
		for (const st of stageAgg) {
			if (!st.owner_department) continue;
			ensure(st.owner_department);
			deptMap[st.owner_department].processed += st.processed || 0;
			deptMap[st.owner_department].onTime += st.on_time || 0;
		}
		if (completedRfqCount > 0) for (const dept of [
			"Business Development",
			"Product Development",
			"Customer Pricing",
			"Management"
		]) {
			ensure(dept);
			deptMap[dept].processed += completedRfqCount;
			deptMap[dept].onTime += completedRfqCount;
		}
		deptQueue = Object.values(deptMap).sort((a, b) => b.pending - a.pending);
		mostLoaded = deptQueue.find((d) => d.pending > 0) || null;
		mostDelayed = [...deptQueue].filter((d) => d.overdue > 0).sort((a, b) => b.overdue - a.overdue)[0] || null;
		const withSla = deptQueue.filter((d) => d.processed > 0).map((d) => ({
			...d,
			sla: Math.round(d.onTime / d.processed * 100)
		})).sort((a, b) => b.sla - a.sla);
		bestPerforming = withSla.length > 0 ? withSla[0] : null;
		const bottleneckDepts = deptQueue.filter((d) => d.overdue > 0).sort((a, b) => b.overdue - a.overdue);
		largestBottleneck = bottleneckDepts.length > 0 ? bottleneckDepts[0] : null;
		let reviewData = [];
		if (hasDeptTargets) try {
			reviewData = ((await db.prepare(`SELECT rfq_id, department_name, target_date, actual_completion_date, status FROM rfq_department_targets WHERE company_id = ? AND actual_completion_date IS NULL AND status != 'completed' LIMIT 200`).bind(user.company_id).all()).results || []).map((t) => ({
				rfq_id: t.rfq_id,
				department_name: t.department_name,
				target_date: t.target_date,
				actual_completion_date: t.actual_completion_date,
				status: t.status
			}));
		} catch {}
		else try {
			reviewData = ((await db.prepare(`SELECT dt.rfq_id, d.department_name, dt.target_date, dt.actual_completion_date, dt.status FROM rfq_department_tasks dt JOIN departments d ON dt.department_id = d.id WHERE dt.company_id = ? AND dt.actual_completion_date IS NULL AND dt.status != 'completed' LIMIT 200`).bind(user.company_id).all()).results || []).map((t) => ({
				rfq_id: t.rfq_id,
				department_name: t.department_name,
				target_date: t.target_date,
				actual_completion_date: t.actual_completion_date,
				status: t.status
			}));
		} catch {}
		const reviewRfqIds = [...new Set(reviewData.map((t) => t.rfq_id))];
		if (reviewRfqIds.length > 0) {
			let completedForReview = [];
			if (hasDeptTargets) try {
				completedForReview = ((await db.prepare(`SELECT rfq_id, department_name, target_date, actual_completion_date, status FROM rfq_department_targets WHERE company_id = ? AND (actual_completion_date IS NOT NULL OR status = 'completed') AND rfq_id IN (${reviewRfqIds.map(() => "?").join(",")})`).bind(user.company_id, ...reviewRfqIds).all()).results || []).map((t) => ({
					rfq_id: t.rfq_id,
					department_name: t.department_name,
					target_date: t.target_date,
					actual_completion_date: t.actual_completion_date,
					status: t.status
				}));
			} catch {}
			else try {
				completedForReview = ((await db.prepare(`SELECT dt.rfq_id, d.department_name, dt.target_date, dt.actual_completion_date, dt.status FROM rfq_department_tasks dt JOIN departments d ON dt.department_id = d.id WHERE dt.company_id = ? AND (dt.actual_completion_date IS NOT NULL OR dt.status = 'completed') AND dt.rfq_id IN (${reviewRfqIds.map(() => "?").join(",")})`).bind(user.company_id, ...reviewRfqIds).all()).results || []).map((t) => ({
					rfq_id: t.rfq_id,
					department_name: t.department_name,
					target_date: t.target_date,
					actual_completion_date: t.actual_completion_date,
					status: t.status
				}));
			} catch {}
			const allReviewData = [...reviewData, ...completedForReview];
			try {
				reviewRfqDetails = ((await db.prepare(`SELECT r.id, r.rfq_number, r.part_name, c.company_name FROM rfqs r LEFT JOIN customers c ON r.customer_id = c.id WHERE r.id IN (${reviewRfqIds.map(() => "?").join(",")})`).bind(...reviewRfqIds).all()).results || []).map((r) => {
					const tasks = allReviewData.filter((t) => t.rfq_id === r.id);
					const completed = tasks.filter((t) => t.actual_completion_date || t.status === "completed").map((t) => t.department_name);
					const pending = tasks.filter((t) => !t.actual_completion_date && t.status !== "completed").map((t) => t.department_name);
					let bottleneck = "", delay = 0;
					for (const t of tasks) if (!t.actual_completion_date && t.status !== "completed" && t.target_date && t.target_date.slice(0, 10) < today) {
						const d = Math.floor((new Date(today).getTime() - new Date(t.target_date.slice(0, 10)).getTime()) / 864e5);
						if (d > delay) {
							delay = d;
							bottleneck = t.department_name;
						}
					}
					const total = tasks.length;
					const progress = total > 0 ? Math.round(completed.length / total * 100) : 0;
					return {
						...r,
						completed,
						pending,
						bottleneck,
						delay,
						progress,
						total
					};
				});
			} catch {}
		}
		if (deptFilter) {
			const rfqIdsForDept = reviewData.filter((t) => t.department_name === deptFilter).map((t) => t.rfq_id);
			const stageStatuses = Object.entries(stageOwner).filter(([_, dept]) => dept === deptFilter).map(([status]) => status).filter((s) => s !== "parallel_review");
			let stageRfqIds = [];
			if (stageStatuses.length > 0) try {
				stageRfqIds = ((await db.prepare(`SELECT id FROM rfqs WHERE company_id = ? AND status IN (${stageStatuses.map(() => "?").join(",")}) LIMIT 200`).bind(user.company_id, ...stageStatuses).all()).results || []).map((r) => r.id);
			} catch {}
			const allIds = [.../* @__PURE__ */ new Set([...rfqIdsForDept, ...stageRfqIds])];
			totalFiltered = allIds.length;
			if (allIds.length > 0) {
				const offset = (page - 1) * perPage;
				const pageIds = allIds.slice(offset, offset + perPage);
				if (pageIds.length > 0) try {
					filteredRfqs = (await db.prepare(`SELECT r.id, r.rfq_number, r.part_name, r.due_date, r.priority, c.company_name FROM rfqs r LEFT JOIN customers c ON r.customer_id = c.id WHERE r.id IN (${pageIds.map(() => "?").join(",")})`).bind(...pageIds).all()).results || [];
				} catch {}
			}
			totalPages = Math.ceil(totalFiltered / perPage);
		}
	}
	function formatINR(val) {
		if (val >= 1e7) return "₹" + (val / 1e7).toFixed(1) + " Cr";
		if (val >= 1e5) return "₹" + (val / 1e5).toFixed(1) + " L";
		return "₹" + val.toLocaleString("en-IN");
	}
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": "Analytics",
		"user": user
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="max-w-7xl mx-auto px-4 py-6 space-y-6"><h1 class="text-2xl font-bold text-text">Management Analytics</h1><!-- Tabs --><div class="flex gap-1 border-b border-border pb-0"><a href="/workspace/analytics/"${addAttribute(["px-4 py-2 text-sm font-medium border-b-2 -mb-px", tab === "overview" ? "border-primary text-primary" : "border-transparent text-text-muted hover:text-text"], "class:list")}>Overview</a><a href="/workspace/analytics/?tab=queue"${addAttribute(["px-4 py-2 text-sm font-medium border-b-2 -mb-px", tab === "queue" ? "border-primary text-primary" : "border-transparent text-text-muted hover:text-text"], "class:list")}>Department Queue</a></div>${analyticsError && renderTemplate`<div class="bg-danger/10 border border-danger/30 rounded-lg p-3 text-sm text-danger">${analyticsError}</div>`}${tab === "overview" && renderTemplate`<div class="space-y-6"><div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3"><div class="bg-surface-card border border-border rounded-lg p-3"><p class="text-text-muted text-xs">Total RFQs</p><p class="text-xl font-semibold mt-1">${kpis.total_rfqs}</p></div><div class="bg-surface-card border border-border rounded-lg p-3"><p class="text-text-muted text-xs">Open RFQs</p><p class="text-xl font-semibold mt-1">${kpis.open_rfqs}</p></div><div class="bg-surface-card border border-border rounded-lg p-3"><p class="text-text-muted text-xs">Pipeline</p><p class="text-xl font-semibold mt-1">${formatINR(kpis.pipeline_value)}</p></div><div class="bg-surface-card border border-border rounded-lg p-3"><p class="text-text-muted text-xs">Win Rate</p><p class="text-xl font-semibold mt-1 text-success">${kpis.win_rate_pct}%</p></div><div${addAttribute(["bg-surface-card border rounded-lg p-3", kpis.overdue_rfqs > 0 ? "border-danger/50" : "border-border"], "class:list")}><p class="text-text-muted text-xs">Overdue</p><p${addAttribute(["text-xl font-semibold mt-1", kpis.overdue_rfqs > 0 ? "text-danger" : ""], "class:list")}>${kpis.overdue_rfqs}</p></div><div class="bg-surface-card border border-border rounded-lg p-3"><p class="text-text-muted text-xs">Avg Cycle</p><p class="text-xl font-semibold mt-1">${kpis.avg_cycle_time}d</p></div></div><div class="grid lg:grid-cols-1 gap-6"><div class="bg-surface-card border border-border rounded-xl p-4"><h2 class="text-sm font-semibold mb-4">RFQ Ageing Distribution</h2><div class="space-y-3">${ageing.map((b) => renderTemplate`<div class="flex items-center gap-3"><span class="text-xs text-text-muted w-20">${b.label}</span><div class="flex-1 bg-border/30 rounded-full h-5 overflow-hidden"><div class="h-full bg-primary rounded-full flex items-center pl-2"${addAttribute(`width:${Math.max(b.percentage, 5)}%`, "style")}><span class="text-[10px] text-white font-medium">${b.count}</span></div></div><span class="text-xs text-text-muted w-16 text-right">${formatINR(b.value)}</span></div>`)}</div></div></div>${critical.length > 0 && renderTemplate`<div class="bg-surface-card border border-danger/30 rounded-xl p-4"><h2 class="text-sm font-semibold mb-3 text-danger">Critical RFQs Requiring Attention</h2><div class="overflow-x-auto"><table class="w-full text-xs"><thead><tr class="text-text-muted border-b border-border"><th class="text-left py-2">RFQ</th><th class="text-left py-2">Customer</th><th class="text-left py-2">Priority</th><th class="text-right py-2 pr-3">Overdue</th><th class="text-left py-2 pl-3">Status</th></tr></thead><tbody>${critical.slice(0, 10).map((r) => renderTemplate`<tr class="border-b border-border/50 hover:bg-white/5"><td class="py-2"><a${addAttribute(`/workspace/rfqs/${r.rfq_id}/`, "href")} class="text-primary hover:underline">${r.rfq_number}</a></td><td class="py-2">${r.customer}</td><td class="py-2 capitalize">${r.priority}</td><td class="py-2 text-right text-danger pr-3">${r.overdue_days}d</td><td class="py-2 pl-3 capitalize">${r.status.replace(/_/g, " ")}</td></tr>`)}</tbody></table></div></div>`}</div>`}${tab === "queue" && renderTemplate`<div class="space-y-6"><div class="grid grid-cols-2 lg:grid-cols-4 gap-3"><div class="bg-surface-card border border-border rounded-lg p-4"><p class="text-[11px] text-text-muted uppercase">Most Loaded</p>${mostLoaded ? renderTemplate`<div><p class="text-sm font-bold mt-1">${mostLoaded.dept}</p><p class="text-xs text-text-muted">${mostLoaded.pending} Pending</p></div>` : renderTemplate`<p class="text-sm text-text-muted mt-1">No data</p>`}</div><div class="bg-surface-card border border-red-500/30 rounded-lg p-4"><p class="text-[11px] text-text-muted uppercase">Most Delayed</p>${mostDelayed ? renderTemplate`<div><p class="text-sm font-bold mt-1 text-danger">${mostDelayed.dept}</p><p class="text-xs text-danger">${mostDelayed.overdue} Overdue</p></div>` : renderTemplate`<p class="text-sm text-green-400 mt-1">None</p>`}</div><div class="bg-surface-card border border-green-500/30 rounded-lg p-4"><p class="text-[11px] text-text-muted uppercase">Best Performing</p>${bestPerforming ? renderTemplate`<div><p class="text-sm font-bold mt-1 text-green-400">${bestPerforming.dept}</p><p class="text-xs text-green-400">${bestPerforming.sla}% SLA</p></div>` : renderTemplate`<p class="text-sm text-text-muted mt-1">No data</p>`}</div><div class="bg-surface-card border border-border rounded-lg p-4"><p class="text-[11px] text-text-muted uppercase">Largest Bottleneck</p>${largestBottleneck ? renderTemplate`<div><p class="text-sm font-bold mt-1 text-warning">${largestBottleneck.dept}</p><p class="text-xs text-text-muted">${largestBottleneck.overdue} Overdue RFQs</p></div>` : renderTemplate`<p class="text-sm text-green-400 mt-1">None</p>`}</div></div><div class="bg-surface-card border border-border rounded-xl overflow-x-auto"><div class="p-4 border-b border-border"><h2 class="text-sm font-semibold">Department Summary</h2></div><table class="w-full text-sm"><thead><tr class="border-b border-border text-left"><th class="px-4 py-2 font-medium text-text-muted text-xs">Department</th><th class="px-4 py-2 font-medium text-text-muted text-xs text-right">Pending</th><th class="px-4 py-2 font-medium text-text-muted text-xs text-right">Overdue</th><th class="px-4 py-2 font-medium text-text-muted text-xs text-right">Processed</th><th class="px-4 py-2 font-medium text-text-muted text-xs text-right">SLA %</th><th class="px-4 py-2 font-medium text-text-muted text-xs text-center">Health</th></tr></thead><tbody class="divide-y divide-border">${deptQueue.map((d) => {
		const sla = d.processed > 0 ? Math.round(d.onTime / d.processed * 100) : null;
		const health = sla === null ? d.pending > 0 ? d.overdue > 0 ? "warning" : "healthy" : "unknown" : sla > 90 ? "healthy" : sla >= 75 ? "warning" : "critical";
		return renderTemplate`<tr class="hover:bg-surface/50"><td class="px-4 py-2.5"><a${addAttribute(`?tab=queue&dept=${encodeURIComponent(d.dept)}`, "href")} class="font-medium text-primary hover:underline">${d.dept}</a></td><td class="px-4 py-2.5 text-right">${d.pending}</td><td${addAttribute(["px-4 py-2.5 text-right font-medium", d.overdue > 0 ? "text-danger" : ""], "class:list")}>${d.overdue}</td><td class="px-4 py-2.5 text-right text-text-muted">${d.processed}</td><td${addAttribute(["px-4 py-2.5 text-right font-medium", sla !== null && sla > 90 ? "text-green-400" : sla !== null && sla >= 75 ? "text-warning" : sla !== null ? "text-danger" : "text-text-muted"], "class:list")}>${sla !== null ? `${sla}%` : "—"}</td><td class="px-4 py-2.5 text-center"><span${addAttribute(["text-[11px] font-medium px-2 py-0.5 rounded-full", health === "healthy" ? "bg-green-500/15 text-green-400" : health === "warning" ? "bg-yellow-500/15 text-yellow-400" : health === "critical" ? "bg-red-500/15 text-red-400" : "bg-gray-500/15 text-text-muted"], "class:list")}>${health}</span></td></tr>`;
	})}</tbody></table>${deptQueue.length === 0 && renderTemplate`<div class="p-6 text-center text-text-muted text-sm">No department data available.</div>`}</div>${deptFilter && renderTemplate`<div class="bg-surface-card border border-primary/30 rounded-xl overflow-x-auto"><div class="p-4 border-b border-border flex items-center justify-between"><h2 class="text-sm font-semibold">RFQs pending with: ${deptFilter}</h2><a href="/workspace/analytics/?tab=queue" class="text-xs text-text-muted hover:text-primary">✕ Clear</a></div>${filteredRfqs.length > 0 ? renderTemplate`<table class="w-full text-xs"><thead><tr class="border-b border-border text-left"><th class="px-4 py-2 font-medium text-text-muted">RFQ #</th><th class="px-4 py-2 font-medium text-text-muted">Part</th><th class="px-4 py-2 font-medium text-text-muted">Customer</th><th class="px-4 py-2 font-medium text-text-muted">Target Date</th><th class="px-4 py-2 font-medium text-text-muted">Priority</th></tr></thead><tbody class="divide-y divide-border">${filteredRfqs.map((r) => renderTemplate`<tr class="hover:bg-surface/50"><td class="px-4 py-2"><a${addAttribute(`/workspace/rfqs/${r.id}/`, "href")} class="text-primary hover:underline font-medium">${r.rfq_number}</a></td><td class="px-4 py-2 truncate max-w-[120px]">${r.part_name || "—"}</td><td class="px-4 py-2 text-text-muted">${r.company_name || "—"}</td><td class="px-4 py-2 text-text-muted">${r.due_date ? (/* @__PURE__ */ new Date(r.due_date + "T00:00:00Z")).toLocaleDateString("en-IN", {
		day: "2-digit",
		month: "short"
	}) : "—"}</td><td${addAttribute(["px-4 py-2 capitalize font-medium", r.priority === "critical" ? "text-danger" : r.priority === "high" ? "text-orange-400" : "text-text-muted"], "class:list")}>${r.priority || "normal"}</td></tr>`)}</tbody></table>` : renderTemplate`<div class="p-6 text-center text-text-muted text-sm">No RFQs pending with this department</div>`}${totalPages > 1 && renderTemplate`<div class="p-4 border-t border-border flex items-center justify-between"><span class="text-xs text-text-muted">Showing ${(page - 1) * perPage + 1}–${Math.min(page * perPage, totalFiltered)} of ${totalFiltered}</span><div class="flex gap-1">${page > 1 && renderTemplate`<a${addAttribute(`?tab=queue&dept=${encodeURIComponent(deptFilter)}&page=${page - 1}&per_page=${perPage}`, "href")} class="px-2.5 py-1 text-xs border border-border rounded hover:bg-surface-card">Prev</a>`}${page < totalPages && renderTemplate`<a${addAttribute(`?tab=queue&dept=${encodeURIComponent(deptFilter)}&page=${page + 1}&per_page=${perPage}`, "href")} class="px-2.5 py-1 text-xs border border-border rounded hover:bg-surface-card">Next</a>`}</div></div>`}</div>`}${reviewRfqDetails.length > 0 && renderTemplate`<div class="bg-surface-card border border-border rounded-xl"><div class="p-4 border-b border-border"><h2 class="text-sm font-semibold">Parallel Department Review Monitor</h2></div><div class="divide-y divide-border">${reviewRfqDetails.map((r) => renderTemplate`<div class="p-4 hover:bg-surface/50"><div class="flex items-center justify-between mb-2"><div><a${addAttribute(`/workspace/rfqs/${r.id}/`, "href")} class="text-sm font-medium text-primary hover:underline">${r.rfq_number}</a><span class="text-xs text-text-muted ml-2">${r.part_name} · ${r.company_name}</span></div><span class="text-xs font-medium">${r.progress}%</span></div><div class="grid sm:grid-cols-4 gap-3 text-xs"><div><span class="text-text-muted block mb-1">Completed (${r.completed.length}/${r.total})</span>${r.completed.length > 0 ? r.completed.map((d) => renderTemplate`<div class="text-green-400">✓ ${d}</div>`) : renderTemplate`<span class="text-text-muted">—</span>`}</div><div><span class="text-text-muted block mb-1">Pending (${r.pending.length}/${r.total})</span>${r.pending.length > 0 ? r.pending.map((d) => renderTemplate`<div class="text-yellow-400">⏳ ${d}</div>`) : renderTemplate`<span class="text-text-muted">—</span>`}</div><div><span class="text-text-muted block mb-1">Bottleneck</span>${r.bottleneck ? renderTemplate`<span class="text-danger font-medium">${r.bottleneck}</span>` : renderTemplate`<span class="text-green-400">None</span>`}</div><div><span class="text-text-muted block mb-1">Delay</span>${r.delay > 0 ? renderTemplate`<span class="text-danger font-medium">${r.delay} Days</span>` : renderTemplate`<span class="text-green-400">On Time</span>`}</div></div></div>`)}</div></div>`}</div>`}</div>` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/analytics/index.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/analytics/index.astro";
var $$url = "/workspace/analytics/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/analytics/index@_@astro
var page = () => analytics_exports;
//#endregion
export { page };
