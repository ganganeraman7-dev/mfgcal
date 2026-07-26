globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, d as renderTemplate, h as maybeRenderHead, i as renderComponent, v as defineScriptVars, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_D9Op8shL.mjs";
import { n as getStatusFromDays } from "./status_AwrOq4Ou.mjs";
import { n as formatCompactCurrency, r as formatCurrency } from "./currency_CizZX6rH.mjs";
import { u as todayIST } from "./rfq-filters_CULXFipV.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/customers/compare.astro
var compare_exports = /* @__PURE__ */ __exportAll({
	default: () => $$Compare,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
createAstro("https://mfgcal.com");
var $$Compare = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Compare;
	const user = Astro.locals.user;
	const can = Astro.locals.can;
	if (!can("customers", "export")) return Astro.redirect("/workspace/403/");
	const db = env.DB;
	const defaultCurrency = (await db.prepare("SELECT default_currency FROM user_settings WHERE user_id = ?").bind(user.id).first())?.default_currency || "INR";
	const today = todayIST();
	const idsParam = Astro.url.searchParams.get("ids") || "";
	const customerIds = idsParam.split(",").filter(Boolean).slice(0, 10);
	if (customerIds.length < 2) return Astro.redirect("/workspace/customers/");
	const datePreset = Astro.url.searchParams.get("preset") || "";
	const dateFrom = Astro.url.searchParams.get("from") || "";
	const dateTo = Astro.url.searchParams.get("to") || "";
	const statusFilter = Astro.url.searchParams.get("status") || "";
	const categoryFilter = Astro.url.searchParams.get("category") || "";
	const viewBy = Astro.url.searchParams.get("view") || "monthly";
	function resolvePreset(preset) {
		const d = new Date(Date.now() + 5.5 * 36e5);
		const iso = (dt) => dt.toISOString().slice(0, 10);
		const startOfMonth = (dt) => new Date(dt.getFullYear(), dt.getMonth(), 1);
		const endOfMonth = (dt) => new Date(dt.getFullYear(), dt.getMonth() + 1, 0);
		const startOfQuarter = (dt) => {
			const q = Math.floor(dt.getMonth() / 3) * 3;
			return new Date(dt.getFullYear(), q, 1);
		};
		const endOfQuarter = (dt) => {
			const q = Math.floor(dt.getMonth() / 3) * 3 + 2;
			return new Date(dt.getFullYear(), q + 1, 0);
		};
		switch (preset) {
			case "today": return [iso(d), iso(d)];
			case "yesterday": {
				const y = new Date(d);
				y.setDate(y.getDate() - 1);
				return [iso(y), iso(y)];
			}
			case "7d": {
				const s = new Date(d);
				s.setDate(s.getDate() - 6);
				return [iso(s), iso(d)];
			}
			case "30d": {
				const s = new Date(d);
				s.setDate(s.getDate() - 29);
				return [iso(s), iso(d)];
			}
			case "90d": {
				const s = new Date(d);
				s.setDate(s.getDate() - 89);
				return [iso(s), iso(d)];
			}
			case "this_month": return [iso(startOfMonth(d)), iso(d)];
			case "last_month": {
				const lm = new Date(d.getFullYear(), d.getMonth() - 1, 1);
				return [iso(lm), iso(endOfMonth(lm))];
			}
			case "this_quarter": return [iso(startOfQuarter(d)), iso(d)];
			case "last_quarter": {
				const lq = new Date(d.getFullYear(), d.getMonth() - 3, 1);
				return [iso(startOfQuarter(lq)), iso(endOfQuarter(lq))];
			}
			case "this_year": return [`${d.getFullYear()}-01-01`, iso(d)];
			case "last_year": return [`${d.getFullYear() - 1}-01-01`, `${d.getFullYear() - 1}-12-31`];
			case "2025": return ["2025-01-01", "2025-12-31"];
			case "2026": return ["2026-01-01", "2026-12-31"];
			default: return ["", ""];
		}
	}
	let filterFrom = dateFrom;
	let filterTo = dateTo;
	if (datePreset && !dateFrom) [filterFrom, filterTo] = resolvePreset(datePreset);
	const hasDateFilter = !!(filterFrom && filterTo);
	const filterLabel = hasDateFilter ? `${filterFrom} to ${filterTo}` : "All Time";
	const placeholders = customerIds.map(() => "?").join(",");
	const customers = (await db.prepare(`SELECT * FROM customers WHERE id IN (${placeholders}) AND company_id = ?`).bind(...customerIds, user.company_id).all()).results || [];
	if (customers.length < 2) return Astro.redirect("/workspace/customers/");
	let rfqSql = `SELECT * FROM rfqs WHERE customer_id IN (${placeholders}) AND company_id = ?`;
	const rfqParams = [...customerIds, user.company_id];
	if (hasDateFilter) {
		rfqSql += ` AND created_at >= ? AND created_at <= ?`;
		rfqParams.push(filterFrom + " 00:00:00", filterTo + " 23:59:59");
	}
	if (categoryFilter) {
		rfqSql += ` AND product_category = ?`;
		rfqParams.push(categoryFilter);
	}
	rfqSql += " ORDER BY created_at ASC";
	const allRfqs = (await db.prepare(rfqSql).bind(...rfqParams).all()).results || [];
	const allRfqsUnfiltered = (await db.prepare(`SELECT * FROM rfqs WHERE customer_id IN (${placeholders}) AND company_id = ? ORDER BY created_at ASC`).bind(...customerIds, user.company_id).all()).results || [];
	const availableCategories = ((await db.prepare(`SELECT DISTINCT product_category FROM rfqs WHERE customer_id IN (${placeholders}) AND company_id = ? AND product_category IS NOT NULL ORDER BY product_category`).bind(...customerIds, user.company_id).all()).results || []).map((r) => r.product_category);
	function computeStats(rfqs, customerId) {
		let totalRfqs = 0, openRfqs = 0, wonRfqs = 0, lostRfqs = 0, quotedRfqs = 0, overdueRfqs = 0;
		let wonRevenue = 0, lostRevenue = 0, pipelineRevenue = 0, totalValue = 0, highestRfqValue = 0;
		let lastRfqDate = null, lastWonDate = null;
		const categories = {};
		for (const r of rfqs) {
			if (r.customer_id !== customerId) continue;
			totalRfqs++;
			const val = Number(r.total_quote_value) || Number(r.estimated_value) || 0;
			totalValue += val;
			if (val > highestRfqValue) highestRfqValue = val;
			if (r.status === "won") {
				wonRfqs++;
				wonRevenue += val;
				if (!lastWonDate || r.created_at > lastWonDate) lastWonDate = r.created_at;
			} else if (r.status === "lost") {
				lostRfqs++;
				lostRevenue += val;
			} else {
				openRfqs++;
				pipelineRevenue += val;
				if (r.quote_submission_due_date && r.quote_submission_due_date < today) overdueRfqs++;
			}
			if ([
				"quote_sent",
				"quote_ready",
				"won",
				"lost"
			].includes(r.status)) quotedRfqs++;
			if (!lastRfqDate || r.created_at > lastRfqDate) lastRfqDate = r.created_at;
			const cat = r.product_category || "Other";
			if (!categories[cat]) categories[cat] = {
				count: 0,
				revenue: 0,
				won: 0
			};
			categories[cat].count++;
			categories[cat].revenue += val;
			if (r.status === "won") categories[cat].won++;
		}
		const winRate = wonRfqs + lostRfqs > 0 ? Math.round(wonRfqs / (wonRfqs + lostRfqs) * 100) : 0;
		const lossRate = wonRfqs + lostRfqs > 0 ? Math.round(lostRfqs / (wonRfqs + lostRfqs) * 100) : 0;
		const quoteConversionRate = quotedRfqs > 0 ? Math.round(wonRfqs / quotedRfqs * 100) : 0;
		const avgRfqValue = totalRfqs > 0 ? Math.round(totalValue / totalRfqs) : 0;
		const avgWonValue = wonRfqs > 0 ? Math.round(wonRevenue / wonRfqs) : 0;
		const firstRfq = rfqs.find((r) => r.customer_id === customerId);
		const firstDate = firstRfq?.created_at ? new Date(firstRfq.created_at) : null;
		const months = firstDate ? Math.max(1, Math.ceil((Date.now() - firstDate.getTime()) / (30 * 864e5))) : 1;
		const avgRfqsPerMonth = Math.round(totalRfqs / months * 10) / 10;
		return {
			totalRfqs,
			openRfqs,
			wonRfqs,
			lostRfqs,
			quotedRfqs,
			overdueRfqs,
			wonRevenue,
			lostRevenue,
			pipelineRevenue,
			totalValue,
			avgRfqValue,
			avgWonValue,
			highestRfqValue,
			winRate,
			lossRate,
			quoteConversionRate,
			lastRfqDate,
			lastWonDate,
			avgRfqsPerMonth,
			categories
		};
	}
	function computeCurrentState(rfqs, customerId) {
		let lastRfqDate = null;
		let totalRfqs = 0, wonRevenue = 0, totalValue = 0;
		for (const r of rfqs) {
			if (r.customer_id !== customerId) continue;
			totalRfqs++;
			const val = Number(r.total_quote_value) || Number(r.estimated_value) || 0;
			totalValue += val;
			if (r.status === "won") wonRevenue += val;
			if (!lastRfqDate || r.created_at > lastRfqDate) lastRfqDate = r.created_at;
		}
		const lastDateStr = lastRfqDate?.slice(0, 10) || null;
		const daysSince = lastDateStr ? Math.floor(((/* @__PURE__ */ new Date(today + "T00:00:00Z")).getTime() - (/* @__PURE__ */ new Date(lastDateStr + "T00:00:00Z")).getTime()) / 864e5) : 999;
		const currentStatus = getStatusFromDays(daysSince).label;
		const activityScore = Math.max(0, Math.min(25, 25 - Math.floor(daysSince / 4)));
		const revenueScore = Math.min(25, Math.floor(wonRevenue / (totalValue || 1) * 25));
		const engagementScore = Math.min(25, Math.floor(totalRfqs / 2));
		return {
			currentStatus,
			currentHealthScore: activityScore + revenueScore + engagementScore + (totalRfqs > 0 ? 15 : 0),
			currentLastRfqDate: lastRfqDate
		};
	}
	function generateTrendBuckets(view, from, to) {
		const buckets = [];
		const startD = from ? /* @__PURE__ */ new Date(from + "T00:00:00Z") : /* @__PURE__ */ new Date(Date.now() + 5.5 * 36e5 - 510 * 864e5);
		const endD = to ? /* @__PURE__ */ new Date(to + "T00:00:00Z") : new Date(Date.now() + 5.5 * 36e5);
		if (view === "yearly") for (let y = startD.getUTCFullYear(); y <= endD.getUTCFullYear(); y++) buckets.push({
			label: String(y),
			key: String(y),
			start: `${y}-01-01`,
			end: `${y}-12-31`
		});
		else if (view === "quarterly") {
			const cur = new Date(startD);
			cur.setUTCDate(1);
			cur.setUTCMonth(Math.floor(cur.getUTCMonth() / 3) * 3);
			while (cur <= endD) {
				const qStart = cur.toISOString().slice(0, 10);
				const qEnd = new Date(cur.getUTCFullYear(), cur.getUTCMonth() + 3, 0).toISOString().slice(0, 10);
				const qLabel = `Q${Math.floor(cur.getUTCMonth() / 3) + 1} ${cur.getUTCFullYear()}`;
				buckets.push({
					label: qLabel,
					key: qStart.slice(0, 7),
					start: qStart,
					end: qEnd
				});
				cur.setUTCMonth(cur.getUTCMonth() + 3);
			}
		} else {
			const cur = new Date(startD);
			cur.setUTCDate(1);
			while (cur <= endD) {
				const mStart = cur.toISOString().slice(0, 10);
				const mEnd = new Date(cur.getUTCFullYear(), cur.getUTCMonth() + 1, 0).toISOString().slice(0, 10);
				const mLabel = [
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
				][cur.getUTCMonth()] + " " + String(cur.getUTCFullYear()).slice(2);
				buckets.push({
					label: mLabel,
					key: mStart.slice(0, 7),
					start: mStart,
					end: mEnd
				});
				cur.setUTCMonth(cur.getUTCMonth() + 1);
			}
		}
		return buckets.slice(-18);
	}
	const trendBuckets = generateTrendBuckets(viewBy, filterFrom, filterTo);
	const customerData = [];
	let maxRevenue = 0, maxWinRate = 0, maxRfqCount = 0;
	for (const c of customers) {
		const currentState = computeCurrentState(allRfqsUnfiltered, c.id);
		if (statusFilter && currentState.currentStatus.toLowerCase() !== statusFilter.toLowerCase()) continue;
		const stats = computeStats(allRfqs, c.id);
		const monthly = [];
		for (const b of trendBuckets) {
			let count = 0, wonCount = 0, lostCount = 0, wonRev = 0, value = 0;
			for (const r of allRfqs) {
				if (r.customer_id !== c.id) continue;
				const d = r.created_at?.slice(0, 10) || "";
				if (d >= b.start && d <= b.end) {
					count++;
					value += Number(r.total_quote_value) || Number(r.estimated_value) || 0;
					if (r.status === "won") {
						wonCount++;
						wonRev += Number(r.total_quote_value) || Number(r.estimated_value) || 0;
					}
					if (r.status === "lost") lostCount++;
				}
			}
			monthly.push({
				label: b.label,
				key: b.key,
				count,
				wonCount,
				lostCount,
				wonRevenue: wonRev,
				value
			});
		}
		if (stats.wonRevenue > maxRevenue) maxRevenue = stats.wonRevenue;
		if (stats.winRate > maxWinRate) maxWinRate = stats.winRate;
		if (stats.totalRfqs > maxRfqCount) maxRfqCount = stats.totalRfqs;
		customerData.push({
			customer: c,
			...currentState,
			...stats,
			monthly
		});
	}
	if (customerData.length < 2 && statusFilter) {}
	const totalAllRevenue = customerData.reduce((s, d) => s + d.wonRevenue, 0);
	const revLeaderCount = maxRevenue > 0 ? customerData.filter((d) => d.wonRevenue === maxRevenue).length : 0;
	const winLeaderCount = maxWinRate > 0 ? customerData.filter((d) => d.winRate === maxWinRate).length : 0;
	const volLeaderCount = maxRfqCount > 0 ? customerData.filter((d) => d.totalRfqs === maxRfqCount).length : 0;
	const revIsTied = revLeaderCount > 1;
	const winIsTied = winLeaderCount > 1;
	const revAllEqual = revLeaderCount === customerData.length;
	const winAllEqual = winLeaderCount === customerData.length;
	const byRevenue = [...customerData].sort((a, b) => b.wonRevenue - a.wonRevenue);
	const byWinRate = [...customerData].sort((a, b) => b.winRate - a.winRate);
	const byVolume = [...customerData].sort((a, b) => b.totalRfqs - a.totalRfqs);
	const byHealth = [...customerData].sort((a, b) => b.currentHealthScore - a.currentHealthScore);
	function generateInsights(d) {
		const ins = [];
		const periodRef = hasDateFilter ? ` (${filterLabel})` : "";
		if (d.currentStatus === "Active") ins.push("Currently Active — consistent recent engagement.");
		else if (d.currentStatus === "Cooling") ins.push("Currently Cooling — consider re-engagement outreach.");
		else if (d.currentStatus === "Dormant") ins.push("Currently Dormant — immediate outreach recommended.");
		if (d.overdueRfqs > 0) ins.push(`${d.overdueRfqs} overdue RFQ${d.overdueRfqs > 1 ? "s" : ""} need attention${periodRef}.`);
		const pct = totalAllRevenue > 0 ? Math.round(d.wonRevenue / totalAllRevenue * 100) : 0;
		if (pct >= 30) ins.push(`Revenue concentration risk: ${pct}% of total revenue${periodRef}.`);
		if (d.wonRevenue === maxRevenue && maxRevenue > 0 && revLeaderCount === 1) ins.push(`Revenue Leader${periodRef}.`);
		if (d.winRate === maxWinRate && maxWinRate > 0 && winLeaderCount === 1) ins.push(`Win Rate Leader${periodRef}.`);
		if (d.pipelineRevenue > 0) ins.push(`Pipeline: ${formatCurrency(d.pipelineRevenue, defaultCurrency)} in active opportunities${periodRef}.`);
		if (hasDateFilter) ins.push(`Filtered metrics shown for ${filterLabel}.`);
		return ins.slice(0, 8);
	}
	const chartColors = [
		"#6366f1",
		"#06b6d4",
		"#f59e0b",
		"#10b981",
		"#ef4444",
		"#8b5cf6",
		"#ec4899",
		"#14b8a6",
		"#f97316",
		"#84cc16"
	];
	const chartData = JSON.stringify(customerData.map((d, i) => ({
		name: d.customer.company_name,
		color: chartColors[i % chartColors.length],
		currentStatus: d.currentStatus,
		currentHealthScore: d.currentHealthScore,
		monthly: d.monthly,
		wonRfqs: d.wonRfqs,
		lostRfqs: d.lostRfqs,
		openRfqs: d.openRfqs,
		wonRevenue: d.wonRevenue,
		lostRevenue: d.lostRevenue,
		pipelineRevenue: d.pipelineRevenue,
		winRate: d.winRate
	})));
	const exportMeta = JSON.stringify({
		filters: {
			dateRange: filterLabel,
			preset: datePreset,
			from: filterFrom,
			to: filterTo,
			status: statusFilter,
			category: categoryFilter,
			view: viewBy
		},
		generated: today
	});
	const baseUrl = "/workspace/customers/compare";
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": "Compare Customers",
		"user": user,
		"data-astro-cid-gpkpguqm": true
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="space-y-6 overflow-x-hidden" data-astro-cid-gpkpguqm><!-- Header --><div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4" data-astro-cid-gpkpguqm><div data-astro-cid-gpkpguqm><a href="/workspace/customers/" class="inline-flex items-center gap-1.5 text-sm text-text-muted hover:text-primary transition-colors mb-2" data-astro-cid-gpkpguqm><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-gpkpguqm><path d="M15 19l-7-7 7-7" data-astro-cid-gpkpguqm></path></svg>Back to Customers</a><h1 class="heading-1-workspace" data-astro-cid-gpkpguqm>Customer Comparison</h1><p class="text-text-muted text-sm mt-1" data-astro-cid-gpkpguqm>Comparing ${customerData.length} customers · <span class="font-medium text-text" data-astro-cid-gpkpguqm>${filterLabel}</span></p></div></div><!-- ═══ GLOBAL FILTER BAR (sticky) ═══ --><form method="GET"${addAttribute(baseUrl, "action")} id="filterForm" class="sticky top-0 z-30 bg-surface-card border border-border rounded-xl p-3 sm:p-4 shadow-sm space-y-3" data-astro-cid-gpkpguqm><input type="hidden" name="ids"${addAttribute(idsParam, "value")} data-astro-cid-gpkpguqm><div class="grid grid-cols-2 sm:flex sm:flex-wrap items-end gap-2 sm:gap-3" data-astro-cid-gpkpguqm><!-- Date Preset --><div class="col-span-2 sm:col-span-1 sm:min-w-[140px]" data-astro-cid-gpkpguqm><label class="block text-xs text-text-muted mb-1" data-astro-cid-gpkpguqm>Date Range</label><select name="preset" class="w-full px-2.5 py-2.5 sm:py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary" onchange="this.form.submit()" data-astro-cid-gpkpguqm><option value="" data-astro-cid-gpkpguqm>All Time</option><option value="today"${addAttribute(datePreset === "today", "selected")} data-astro-cid-gpkpguqm>Today</option><option value="yesterday"${addAttribute(datePreset === "yesterday", "selected")} data-astro-cid-gpkpguqm>Yesterday</option><option value="7d"${addAttribute(datePreset === "7d", "selected")} data-astro-cid-gpkpguqm>Last 7 Days</option><option value="30d"${addAttribute(datePreset === "30d", "selected")} data-astro-cid-gpkpguqm>Last 30 Days</option><option value="90d"${addAttribute(datePreset === "90d", "selected")} data-astro-cid-gpkpguqm>Last 90 Days</option><option value="this_month"${addAttribute(datePreset === "this_month", "selected")} data-astro-cid-gpkpguqm>This Month</option><option value="last_month"${addAttribute(datePreset === "last_month", "selected")} data-astro-cid-gpkpguqm>Last Month</option><option value="this_quarter"${addAttribute(datePreset === "this_quarter", "selected")} data-astro-cid-gpkpguqm>This Quarter</option><option value="last_quarter"${addAttribute(datePreset === "last_quarter", "selected")} data-astro-cid-gpkpguqm>Last Quarter</option><option value="this_year"${addAttribute(datePreset === "this_year", "selected")} data-astro-cid-gpkpguqm>This Year</option><option value="last_year"${addAttribute(datePreset === "last_year", "selected")} data-astro-cid-gpkpguqm>Last Year</option><option value="2025"${addAttribute(datePreset === "2025", "selected")} data-astro-cid-gpkpguqm>Year 2025</option><option value="2026"${addAttribute(datePreset === "2026", "selected")} data-astro-cid-gpkpguqm>Year 2026</option><option value="custom"${addAttribute(datePreset === "custom", "selected")} data-astro-cid-gpkpguqm>Custom Range</option></select></div><!-- Custom date inputs (shown when custom) --><div class="col-span-2 flex items-end gap-2" id="customDateFields"${addAttribute(datePreset === "custom" || dateFrom && !datePreset ? "" : "display:none", "style")} data-astro-cid-gpkpguqm><div class="flex-1" data-astro-cid-gpkpguqm><label class="block text-xs text-text-muted mb-1" data-astro-cid-gpkpguqm>From</label><input type="date" name="from"${addAttribute(dateFrom || filterFrom, "value")} class="w-full px-2.5 py-2.5 sm:py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary" data-astro-cid-gpkpguqm></div><div class="flex-1" data-astro-cid-gpkpguqm><label class="block text-xs text-text-muted mb-1" data-astro-cid-gpkpguqm>To</label><input type="date" name="to"${addAttribute(dateTo || filterTo, "value")} class="w-full px-2.5 py-2.5 sm:py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary" data-astro-cid-gpkpguqm></div></div><!-- Status Filter --><div class="sm:min-w-[120px]" data-astro-cid-gpkpguqm><label class="block text-xs text-text-muted mb-1" data-astro-cid-gpkpguqm>Status</label><select name="status" class="w-full px-2.5 py-2.5 sm:py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary" onchange="this.form.submit()" data-astro-cid-gpkpguqm><option value="" data-astro-cid-gpkpguqm>All</option><option value="active"${addAttribute(statusFilter === "active", "selected")} data-astro-cid-gpkpguqm>Active</option><option value="cooling"${addAttribute(statusFilter === "cooling", "selected")} data-astro-cid-gpkpguqm>Cooling</option><option value="dormant"${addAttribute(statusFilter === "dormant", "selected")} data-astro-cid-gpkpguqm>Dormant</option></select></div><!-- Category Filter --><div class="sm:min-w-[140px]" data-astro-cid-gpkpguqm><label class="block text-xs text-text-muted mb-1" data-astro-cid-gpkpguqm>Category</label><select name="category" class="w-full px-2.5 py-2.5 sm:py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary" onchange="this.form.submit()" data-astro-cid-gpkpguqm><option value="" data-astro-cid-gpkpguqm>All Categories</option>${availableCategories.map((cat) => renderTemplate`<option${addAttribute(cat, "value")}${addAttribute(categoryFilter === cat, "selected")} data-astro-cid-gpkpguqm>${cat}</option>`)}</select></div><!-- View By --><div class="sm:min-w-[110px]" data-astro-cid-gpkpguqm><label class="block text-xs text-text-muted mb-1" data-astro-cid-gpkpguqm>View By</label><select name="view" class="w-full px-2.5 py-2.5 sm:py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary" onchange="this.form.submit()" data-astro-cid-gpkpguqm><option value="monthly"${addAttribute(viewBy === "monthly", "selected")} data-astro-cid-gpkpguqm>Monthly</option><option value="quarterly"${addAttribute(viewBy === "quarterly", "selected")} data-astro-cid-gpkpguqm>Quarterly</option><option value="yearly"${addAttribute(viewBy === "yearly", "selected")} data-astro-cid-gpkpguqm>Yearly</option></select></div><!-- Apply / Reset --><div class="col-span-2 sm:col-span-1 flex gap-2" data-astro-cid-gpkpguqm><button type="submit" class="flex-1 sm:flex-none px-4 py-2.5 sm:py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors" data-astro-cid-gpkpguqm>Apply</button><a${addAttribute(`${baseUrl}?ids=${idsParam}`, "href")} class="flex-1 sm:flex-none px-4 py-2.5 sm:py-2 border border-border hover:bg-surface-elevated rounded-lg text-sm transition-colors text-center" data-astro-cid-gpkpguqm>Reset</a></div></div></form><!-- Empty state if filters too restrictive -->${customerData.length === 0 ? renderTemplate`<div class="text-center py-16 bg-surface-card border border-border rounded-xl" data-astro-cid-gpkpguqm><p class="text-text-muted" data-astro-cid-gpkpguqm>No customers match current filters. Try adjusting date range or status filter.</p></div>` : renderTemplate`<div class="space-y-8" data-astro-cid-gpkpguqm><!-- Filter Summary Banner --><div class="bg-primary/5 border border-primary/20 rounded-xl p-4" data-astro-cid-gpkpguqm><div class="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm" data-astro-cid-gpkpguqm><span class="font-semibold text-text" data-astro-cid-gpkpguqm>Comparing ${customerData.length} Customers</span><span class="text-text-muted" data-astro-cid-gpkpguqm>Date Range: <span class="font-medium text-text" data-astro-cid-gpkpguqm>${filterLabel}</span></span><span class="text-text-muted" data-astro-cid-gpkpguqm>Status: <span class="font-medium text-text" data-astro-cid-gpkpguqm>${statusFilter || "All"}</span></span>${categoryFilter && renderTemplate`<span class="text-text-muted" data-astro-cid-gpkpguqm>Category: <span class="font-medium text-text" data-astro-cid-gpkpguqm>${categoryFilter}</span></span>`}<span class="text-text-muted" data-astro-cid-gpkpguqm>View: <span class="font-medium text-text capitalize" data-astro-cid-gpkpguqm>${viewBy}</span></span></div>${hasDateFilter && renderTemplate`<p class="text-xs text-text-muted mt-2" data-astro-cid-gpkpguqm>Metrics below reflect the filtered period. Customer Status and Health Score always show current state.</p>`}</div><!-- Section 1: KPI Overview Cards --><section data-astro-cid-gpkpguqm><h2 class="heading-2-workspace mb-4" data-astro-cid-gpkpguqm>KPI Overview</h2><div class="compare-grid grid grid-cols-1 sm:grid-cols-2 gap-4"${addAttribute(Math.min(customerData.length, 5), "data-cols")} data-astro-cid-gpkpguqm>${customerData.map((d, i) => {
		const isRevLeader = d.wonRevenue === maxRevenue && maxRevenue > 0;
		const isWinLeader = d.winRate === maxWinRate && maxWinRate > 0;
		return renderTemplate`<div${addAttribute(`bg-surface-card border ${isRevLeader && !revIsTied ? "border-success/60" : "border-border"} rounded-xl p-4 space-y-3 min-w-0`, "class")} data-astro-cid-gpkpguqm><div class="flex items-center gap-2 mb-2" data-astro-cid-gpkpguqm><div class="w-3 h-3 rounded-full shrink-0"${addAttribute(`background: ${chartColors[i % chartColors.length]}`, "style")} data-astro-cid-gpkpguqm></div><h3 class="text-sm font-semibold truncate" data-astro-cid-gpkpguqm>${d.customer.company_name}</h3></div><div class="flex items-center gap-2 flex-wrap" data-astro-cid-gpkpguqm><span${addAttribute(`px-2 py-0.5 rounded text-xs font-medium ${d.currentStatus === "Active" ? "bg-success/10 text-success" : d.currentStatus === "Cooling" ? "bg-warning/10 text-warning" : "bg-danger/10 text-danger"}`, "class")} data-astro-cid-gpkpguqm>${d.currentStatus}</span>${isRevLeader && !revAllEqual && (revIsTied ? renderTemplate`<span class="px-1.5 py-0.5 bg-amber-500/10 text-amber-500 text-xs rounded"${addAttribute(`Tied Revenue Leader: ${formatCompactCurrency(d.wonRevenue, defaultCurrency).full}`, "title")} data-astro-cid-gpkpguqm>💰 Tied</span>` : renderTemplate`<span class="px-1.5 py-0.5 bg-amber-500/10 text-amber-500 text-xs rounded"${addAttribute(`Highest Won Revenue: ${formatCompactCurrency(d.wonRevenue, defaultCurrency).full}`, "title")} data-astro-cid-gpkpguqm>💰 Revenue Leader</span>`)}${isWinLeader && !winAllEqual && !isRevLeader && (winIsTied ? renderTemplate`<span class="px-1.5 py-0.5 bg-blue-500/10 text-blue-400 text-xs rounded"${addAttribute(`Tied Win Rate Leader: ${d.winRate}%`, "title")} data-astro-cid-gpkpguqm>🏆 Tied</span>` : renderTemplate`<span class="px-1.5 py-0.5 bg-blue-500/10 text-blue-400 text-xs rounded"${addAttribute(`Highest Win Rate: ${d.winRate}%`, "title")} data-astro-cid-gpkpguqm>🏆 Win Rate Leader</span>`)}</div><div class="grid grid-cols-2 gap-2 text-xs" data-astro-cid-gpkpguqm><div data-astro-cid-gpkpguqm><span class="text-text-muted" data-astro-cid-gpkpguqm>Total RFQs</span><p class="font-bold text-sm" data-astro-cid-gpkpguqm>${d.totalRfqs}</p></div><div data-astro-cid-gpkpguqm><span class="text-text-muted" data-astro-cid-gpkpguqm>Won</span><p class="font-bold text-sm text-success" data-astro-cid-gpkpguqm>${d.wonRfqs}</p></div><div data-astro-cid-gpkpguqm><span class="text-text-muted" data-astro-cid-gpkpguqm>Lost</span><p class="font-bold text-sm text-danger" data-astro-cid-gpkpguqm>${d.lostRfqs}</p></div><div data-astro-cid-gpkpguqm><span class="text-text-muted" data-astro-cid-gpkpguqm>Win Rate</span><p class="font-bold text-sm" data-astro-cid-gpkpguqm>${d.winRate}%</p></div><div class="col-span-2 pt-2 border-t border-border" data-astro-cid-gpkpguqm><span class="text-text-muted" data-astro-cid-gpkpguqm>Won Revenue</span><p class="font-bold text-sm whitespace-nowrap"${addAttribute(formatCompactCurrency(d.wonRevenue, defaultCurrency).full, "title")} data-astro-cid-gpkpguqm>${formatCompactCurrency(d.wonRevenue, defaultCurrency).compact}</p></div><div data-astro-cid-gpkpguqm><span class="text-text-muted" data-astro-cid-gpkpguqm>Avg Value</span><p class="font-bold text-sm whitespace-nowrap"${addAttribute(formatCompactCurrency(d.avgRfqValue, defaultCurrency).full, "title")} data-astro-cid-gpkpguqm>${formatCompactCurrency(d.avgRfqValue, defaultCurrency).compact}</p></div><div data-astro-cid-gpkpguqm><span class="text-text-muted" data-astro-cid-gpkpguqm>Pipeline</span><p class="font-bold text-sm whitespace-nowrap"${addAttribute(formatCompactCurrency(d.pipelineRevenue, defaultCurrency).full, "title")} data-astro-cid-gpkpguqm>${formatCompactCurrency(d.pipelineRevenue, defaultCurrency).compact}</p></div></div></div>`;
	})}</div></section><!-- Section 2: Comparison Table --><section data-astro-cid-gpkpguqm><h2 class="heading-2-workspace mb-4" data-astro-cid-gpkpguqm>Comparison Table</h2><div class="overflow-x-auto bg-surface-card border border-border rounded-xl" data-astro-cid-gpkpguqm><table class="w-full text-sm" data-astro-cid-gpkpguqm><thead data-astro-cid-gpkpguqm><tr class="border-b border-border" data-astro-cid-gpkpguqm><th class="text-left p-3 sm:p-4 font-medium text-text-muted sm:sticky sm:left-0 sm:z-10 bg-surface-card min-w-[140px] sm:min-w-[160px]" data-astro-cid-gpkpguqm>Metric</th>${customerData.map((d, i) => renderTemplate`<th class="p-3 sm:p-4 text-center font-medium min-w-[120px] sm:min-w-[130px]" data-astro-cid-gpkpguqm><span class="inline-flex items-center gap-1.5" data-astro-cid-gpkpguqm><span class="w-2 h-2 rounded-full shrink-0"${addAttribute(`background: ${chartColors[i % chartColors.length]}`, "style")} data-astro-cid-gpkpguqm></span><span class="whitespace-nowrap" data-astro-cid-gpkpguqm>${d.customer.company_name}</span></span></th>`)}</tr></thead><tbody class="divide-y divide-border" data-astro-cid-gpkpguqm><tr class="bg-surface-elevated/50" data-astro-cid-gpkpguqm><td${addAttribute(customerData.length + 1, "colspan")} class="p-2 px-3 font-semibold text-xs uppercase tracking-wide text-text-muted" data-astro-cid-gpkpguqm>RFQ Metrics</td></tr><tr data-astro-cid-gpkpguqm><td class="p-3 sm:p-4 sm:sticky sm:left-0 sm:z-10 bg-surface-card" data-astro-cid-gpkpguqm>RFQs Received</td>${customerData.map((d) => renderTemplate`<td${addAttribute(`p-3 sm:p-4 text-center font-medium ${d.totalRfqs === maxRfqCount && volLeaderCount === 1 ? "text-success" : ""}`, "class")} data-astro-cid-gpkpguqm>${d.totalRfqs}</td>`)}</tr><tr data-astro-cid-gpkpguqm><td class="p-3 sm:p-4 sm:sticky sm:left-0 sm:z-10 bg-surface-card" data-astro-cid-gpkpguqm>RFQs Won</td>${customerData.map((d) => renderTemplate`<td class="p-3 sm:p-4 text-center text-success font-medium" data-astro-cid-gpkpguqm>${d.wonRfqs}</td>`)}</tr><tr data-astro-cid-gpkpguqm><td class="p-3 sm:p-4 sm:sticky sm:left-0 sm:z-10 bg-surface-card" data-astro-cid-gpkpguqm>RFQs Lost</td>${customerData.map((d) => renderTemplate`<td class="p-3 sm:p-4 text-center text-danger" data-astro-cid-gpkpguqm>${d.lostRfqs}</td>`)}</tr><tr data-astro-cid-gpkpguqm><td class="p-3 sm:p-4 sm:sticky sm:left-0 sm:z-10 bg-surface-card" data-astro-cid-gpkpguqm>Open / Overdue</td>${customerData.map((d) => renderTemplate`<td class="p-3 sm:p-4 text-center whitespace-nowrap" data-astro-cid-gpkpguqm>${d.openRfqs} / <span${addAttribute(d.overdueRfqs > 0 ? "text-danger" : "", "class")} data-astro-cid-gpkpguqm>${d.overdueRfqs}</span></td>`)}</tr><tr class="bg-surface-elevated/50" data-astro-cid-gpkpguqm><td${addAttribute(customerData.length + 1, "colspan")} class="p-2 px-3 font-semibold text-xs uppercase tracking-wide text-text-muted" data-astro-cid-gpkpguqm>Revenue</td></tr><tr data-astro-cid-gpkpguqm><td class="p-3 sm:p-4 sm:sticky sm:left-0 sm:z-10 bg-surface-card" data-astro-cid-gpkpguqm>Won Revenue</td>${customerData.map((d) => renderTemplate`<td${addAttribute(`p-3 sm:p-4 text-center font-medium whitespace-nowrap ${d.wonRevenue === maxRevenue && revLeaderCount === 1 ? "text-success" : ""}`, "class")} data-astro-cid-gpkpguqm>${formatCurrency(d.wonRevenue, defaultCurrency)}</td>`)}</tr><tr data-astro-cid-gpkpguqm><td class="p-3 sm:p-4 sm:sticky sm:left-0 sm:z-10 bg-surface-card" data-astro-cid-gpkpguqm>Lost Revenue</td>${customerData.map((d) => renderTemplate`<td class="p-3 sm:p-4 text-center text-danger whitespace-nowrap" data-astro-cid-gpkpguqm>${formatCurrency(d.lostRevenue, defaultCurrency)}</td>`)}</tr><tr data-astro-cid-gpkpguqm><td class="p-3 sm:p-4 sm:sticky sm:left-0 sm:z-10 bg-surface-card" data-astro-cid-gpkpguqm>Pipeline</td>${customerData.map((d) => renderTemplate`<td class="p-3 sm:p-4 text-center whitespace-nowrap" data-astro-cid-gpkpguqm>${formatCurrency(d.pipelineRevenue, defaultCurrency)}</td>`)}</tr><tr data-astro-cid-gpkpguqm><td class="p-3 sm:p-4 sm:sticky sm:left-0 sm:z-10 bg-surface-card" data-astro-cid-gpkpguqm>Avg RFQ Value</td>${customerData.map((d) => renderTemplate`<td class="p-3 sm:p-4 text-center whitespace-nowrap" data-astro-cid-gpkpguqm>${formatCurrency(d.avgRfqValue, defaultCurrency)}</td>`)}</tr><tr data-astro-cid-gpkpguqm><td class="p-3 sm:p-4 sm:sticky sm:left-0 sm:z-10 bg-surface-card" data-astro-cid-gpkpguqm>Highest Value</td>${customerData.map((d) => renderTemplate`<td class="p-3 sm:p-4 text-center whitespace-nowrap" data-astro-cid-gpkpguqm>${formatCurrency(d.highestRfqValue, defaultCurrency)}</td>`)}</tr><tr class="bg-surface-elevated/50" data-astro-cid-gpkpguqm><td${addAttribute(customerData.length + 1, "colspan")} class="p-2 px-3 font-semibold text-xs uppercase tracking-wide text-text-muted" data-astro-cid-gpkpguqm>Performance</td></tr><tr data-astro-cid-gpkpguqm><td class="p-3 sm:p-4 sm:sticky sm:left-0 sm:z-10 bg-surface-card" data-astro-cid-gpkpguqm>Win Rate</td>${customerData.map((d) => renderTemplate`<td${addAttribute(`p-3 sm:p-4 text-center font-medium ${d.winRate === maxWinRate && winLeaderCount === 1 ? "text-success" : ""}`, "class")} data-astro-cid-gpkpguqm>${d.winRate}%</td>`)}</tr><tr data-astro-cid-gpkpguqm><td class="p-3 sm:p-4 sm:sticky sm:left-0 sm:z-10 bg-surface-card" data-astro-cid-gpkpguqm>Loss Rate</td>${customerData.map((d) => renderTemplate`<td class="p-3 sm:p-4 text-center" data-astro-cid-gpkpguqm>${d.lossRate}%</td>`)}</tr><tr data-astro-cid-gpkpguqm><td class="p-3 sm:p-4 sm:sticky sm:left-0 sm:z-10 bg-surface-card" data-astro-cid-gpkpguqm>Conversion</td>${customerData.map((d) => renderTemplate`<td class="p-3 sm:p-4 text-center" data-astro-cid-gpkpguqm>${d.quoteConversionRate}%</td>`)}</tr><tr data-astro-cid-gpkpguqm><td class="p-3 sm:p-4 sm:sticky sm:left-0 sm:z-10 bg-surface-card" data-astro-cid-gpkpguqm>RFQs/Month</td>${customerData.map((d) => renderTemplate`<td class="p-3 sm:p-4 text-center" data-astro-cid-gpkpguqm>${d.avgRfqsPerMonth}</td>`)}</tr><tr data-astro-cid-gpkpguqm><td class="p-3 sm:p-4 sm:sticky sm:left-0 sm:z-10 bg-surface-card" data-astro-cid-gpkpguqm>Health Score</td>${customerData.map((d) => renderTemplate`<td class="p-3 sm:p-4 text-center font-medium" data-astro-cid-gpkpguqm>${d.currentHealthScore}/100</td>`)}</tr></tbody></table></div></section><!-- Trend Charts --><section data-astro-cid-gpkpguqm><h2 class="heading-2-workspace mb-4" data-astro-cid-gpkpguqm>${viewBy === "yearly" ? "Yearly" : viewBy === "quarterly" ? "Quarterly" : "Monthly"} Trend</h2><div class="grid grid-cols-1 lg:grid-cols-2 gap-6" data-astro-cid-gpkpguqm><div class="bg-surface-card border border-border rounded-xl p-4 sm:p-5" data-astro-cid-gpkpguqm><h3 class="text-sm font-semibold mb-4" data-astro-cid-gpkpguqm>RFQ Count</h3><div class="min-h-[18rem] sm:min-h-[16rem] relative" id="rfqTrendChart" data-astro-cid-gpkpguqm></div></div><div class="bg-surface-card border border-border rounded-xl p-4 sm:p-5" data-astro-cid-gpkpguqm><h3 class="text-sm font-semibold mb-4" data-astro-cid-gpkpguqm>Won Revenue</h3><div class="min-h-[18rem] sm:min-h-[16rem] relative" id="revenueTrendChart" data-astro-cid-gpkpguqm></div></div></div></section><!-- Win/Loss --><section data-astro-cid-gpkpguqm><h2 class="heading-2-workspace mb-4" data-astro-cid-gpkpguqm>Win/Loss Analysis</h2><div class="grid grid-cols-1 lg:grid-cols-2 gap-6" data-astro-cid-gpkpguqm><div class="bg-surface-card border border-border rounded-xl p-4 sm:p-5" data-astro-cid-gpkpguqm><h3 class="text-sm font-semibold mb-4" data-astro-cid-gpkpguqm>Won vs Lost vs Open</h3><div class="space-y-4" data-astro-cid-gpkpguqm>${customerData.map((d) => {
		const total = d.wonRfqs + d.lostRfqs + d.openRfqs || 1;
		const wonPct = Math.round(d.wonRfqs / total * 100);
		const lostPct = Math.round(d.lostRfqs / total * 100);
		const openPct = 100 - wonPct - lostPct;
		return renderTemplate`<div data-astro-cid-gpkpguqm><div class="flex items-center justify-between mb-1" data-astro-cid-gpkpguqm><span class="text-xs font-medium truncate max-w-[150px]" data-astro-cid-gpkpguqm>${d.customer.company_name}</span><span class="text-xs text-text-muted whitespace-nowrap ml-2" data-astro-cid-gpkpguqm>W:${d.wonRfqs} L:${d.lostRfqs} O:${d.openRfqs}</span></div><div class="flex h-5 rounded-full overflow-hidden bg-surface-elevated" data-astro-cid-gpkpguqm><div class="bg-success"${addAttribute(`width:${wonPct}%`, "style")} data-astro-cid-gpkpguqm></div><div class="bg-danger"${addAttribute(`width:${lostPct}%`, "style")} data-astro-cid-gpkpguqm></div><div class="bg-blue-500"${addAttribute(`width:${openPct}%`, "style")} data-astro-cid-gpkpguqm></div></div></div>`;
	})}</div><div class="flex items-center gap-4 mt-4 text-xs text-text-muted" data-astro-cid-gpkpguqm><span class="flex items-center gap-1" data-astro-cid-gpkpguqm><span class="w-3 h-3 rounded bg-success" data-astro-cid-gpkpguqm></span>Won</span><span class="flex items-center gap-1" data-astro-cid-gpkpguqm><span class="w-3 h-3 rounded bg-danger" data-astro-cid-gpkpguqm></span>Lost</span><span class="flex items-center gap-1" data-astro-cid-gpkpguqm><span class="w-3 h-3 rounded bg-blue-500" data-astro-cid-gpkpguqm></span>Open</span></div></div><div class="bg-surface-card border border-border rounded-xl p-4 sm:p-5" data-astro-cid-gpkpguqm><h3 class="text-sm font-semibold mb-4" data-astro-cid-gpkpguqm>Win Rate</h3><div class="space-y-3" data-astro-cid-gpkpguqm>${customerData.map((d, i) => renderTemplate`<div data-astro-cid-gpkpguqm><div class="flex items-center justify-between mb-1" data-astro-cid-gpkpguqm><span class="text-xs font-medium truncate max-w-[150px]" data-astro-cid-gpkpguqm>${d.customer.company_name}</span><span class="text-xs font-bold ml-2" data-astro-cid-gpkpguqm>${d.winRate}%</span></div><div class="h-4 rounded-full bg-surface-elevated overflow-hidden" data-astro-cid-gpkpguqm><div class="h-full rounded-full"${addAttribute(`width:${d.winRate}%; background: ${chartColors[i % chartColors.length]}`, "style")} data-astro-cid-gpkpguqm></div></div></div>`)}</div></div></div></section><!-- Health --><section data-astro-cid-gpkpguqm><h2 class="heading-2-workspace mb-4" data-astro-cid-gpkpguqm>Customer Health</h2><div class="compare-grid grid grid-cols-1 sm:grid-cols-2 gap-4"${addAttribute(Math.min(customerData.length, 5), "data-cols")} data-astro-cid-gpkpguqm>${customerData.map((d, i) => {
		const scoreColor = d.currentHealthScore >= 70 ? "text-success" : d.currentHealthScore >= 40 ? "text-warning" : "text-danger";
		return renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-4 text-center min-w-0" data-astro-cid-gpkpguqm><div class="flex items-center gap-2 mb-3 justify-center" data-astro-cid-gpkpguqm><div class="w-2.5 h-2.5 rounded-full shrink-0"${addAttribute(`background: ${chartColors[i % chartColors.length]}`, "style")} data-astro-cid-gpkpguqm></div><span class="text-xs font-semibold truncate" data-astro-cid-gpkpguqm>${d.customer.company_name}</span></div><p${addAttribute(`text-3xl font-bold ${scoreColor}`, "class")} data-astro-cid-gpkpguqm>${d.currentHealthScore}</p><p class="text-xs text-text-muted" data-astro-cid-gpkpguqm>/ 100</p><span${addAttribute(`inline-block mt-2 px-2 py-0.5 rounded text-xs font-medium ${d.currentStatus === "Active" ? "bg-success/10 text-success" : d.currentStatus === "Cooling" ? "bg-warning/10 text-warning" : "bg-danger/10 text-danger"}`, "class")} data-astro-cid-gpkpguqm>${d.currentStatus}</span></div>`;
	})}</div></section><!-- Rankings --><section data-astro-cid-gpkpguqm><h2 class="heading-2-workspace mb-1" data-astro-cid-gpkpguqm>Rankings</h2><p class="text-xs text-text-muted mb-4" data-astro-cid-gpkpguqm>Based on filtered data (${filterLabel})</p><div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" data-astro-cid-gpkpguqm><div class="bg-surface-card border border-border rounded-xl p-4 sm:p-5" data-astro-cid-gpkpguqm><h3 class="text-xs font-semibold text-text-muted uppercase mb-3" data-astro-cid-gpkpguqm>💰 Revenue</h3><ol class="space-y-2.5" data-astro-cid-gpkpguqm>${byRevenue.map((d, i) => renderTemplate`<li class="flex justify-between items-center text-sm" data-astro-cid-gpkpguqm><span${addAttribute(`truncate mr-2 ${i === 0 ? "font-bold" : ""}`, "class")} data-astro-cid-gpkpguqm><span class="text-text-muted text-xs mr-1.5" data-astro-cid-gpkpguqm>#${i + 1}</span>${d.customer.company_name.slice(0, 15)}</span><span class="text-xs whitespace-nowrap" data-astro-cid-gpkpguqm>${formatCurrency(d.wonRevenue, defaultCurrency)}</span></li>`)}</ol></div><div class="bg-surface-card border border-border rounded-xl p-4 sm:p-5" data-astro-cid-gpkpguqm><h3 class="text-xs font-semibold text-text-muted uppercase mb-3" data-astro-cid-gpkpguqm>🏆 Win Rate</h3><ol class="space-y-2.5" data-astro-cid-gpkpguqm>${byWinRate.map((d, i) => renderTemplate`<li class="flex justify-between items-center text-sm" data-astro-cid-gpkpguqm><span${addAttribute(`truncate mr-2 ${i === 0 ? "font-bold" : ""}`, "class")} data-astro-cid-gpkpguqm><span class="text-text-muted text-xs mr-1.5" data-astro-cid-gpkpguqm>#${i + 1}</span>${d.customer.company_name.slice(0, 15)}</span><span class="text-xs whitespace-nowrap" data-astro-cid-gpkpguqm>${d.winRate}%</span></li>`)}</ol></div><div class="bg-surface-card border border-border rounded-xl p-4 sm:p-5" data-astro-cid-gpkpguqm><h3 class="text-xs font-semibold text-text-muted uppercase mb-3" data-astro-cid-gpkpguqm>📊 Volume</h3><ol class="space-y-2.5" data-astro-cid-gpkpguqm>${byVolume.map((d, i) => renderTemplate`<li class="flex justify-between items-center text-sm" data-astro-cid-gpkpguqm><span${addAttribute(`truncate mr-2 ${i === 0 ? "font-bold" : ""}`, "class")} data-astro-cid-gpkpguqm><span class="text-text-muted text-xs mr-1.5" data-astro-cid-gpkpguqm>#${i + 1}</span>${d.customer.company_name.slice(0, 15)}</span><span class="text-xs whitespace-nowrap" data-astro-cid-gpkpguqm>${d.totalRfqs}</span></li>`)}</ol></div><div class="bg-surface-card border border-border rounded-xl p-4 sm:p-5" data-astro-cid-gpkpguqm><h3 class="text-xs font-semibold text-text-muted uppercase mb-3" data-astro-cid-gpkpguqm>❤️ Health</h3><ol class="space-y-2.5" data-astro-cid-gpkpguqm>${byHealth.map((d, i) => renderTemplate`<li class="flex justify-between items-center text-sm" data-astro-cid-gpkpguqm><span${addAttribute(`truncate mr-2 ${i === 0 ? "font-bold" : ""}`, "class")} data-astro-cid-gpkpguqm><span class="text-text-muted text-xs mr-1.5" data-astro-cid-gpkpguqm>#${i + 1}</span>${d.customer.company_name.slice(0, 15)}</span><span class="text-xs whitespace-nowrap" data-astro-cid-gpkpguqm>${d.currentHealthScore}</span></li>`)}</ol></div></div></section><!-- Revenue Concentration --><section data-astro-cid-gpkpguqm><h2 class="heading-2-workspace mb-4" data-astro-cid-gpkpguqm>Revenue Concentration</h2><div class="bg-surface-card border border-border rounded-xl p-4 sm:p-5" data-astro-cid-gpkpguqm>${totalAllRevenue > 0 ? renderTemplate`<div class="space-y-3" data-astro-cid-gpkpguqm>${customerData.map((d) => {
		const pct = Math.round(d.wonRevenue / totalAllRevenue * 100);
		const riskBg = pct >= 50 ? "bg-danger" : pct >= 30 ? "bg-warning" : "bg-success";
		const riskColor = pct >= 50 ? "text-danger" : pct >= 30 ? "text-warning" : "text-success";
		return renderTemplate`<div data-astro-cid-gpkpguqm><div class="flex items-center justify-between mb-1" data-astro-cid-gpkpguqm><span class="text-sm font-medium truncate max-w-[200px]" data-astro-cid-gpkpguqm>${d.customer.company_name}</span><span${addAttribute(`text-sm font-bold whitespace-nowrap ml-2 ${riskColor}`, "class")} data-astro-cid-gpkpguqm>${pct}%</span></div><div class="h-3 rounded-full bg-surface-elevated overflow-hidden" data-astro-cid-gpkpguqm><div${addAttribute(`h-full rounded-full ${riskBg}`, "class")}${addAttribute(`width:${pct}%`, "style")} data-astro-cid-gpkpguqm></div></div></div>`;
	})}<p class="text-xs text-text-muted pt-2 border-t border-border" data-astro-cid-gpkpguqm>Total: ${formatCurrency(totalAllRevenue, defaultCurrency)} (filtered)</p></div>` : renderTemplate`<p class="text-text-muted text-sm text-center py-4" data-astro-cid-gpkpguqm>No revenue in selected period.</p>`}</div></section><!-- Category Analysis --><section data-astro-cid-gpkpguqm><h2 class="heading-2-workspace mb-4" data-astro-cid-gpkpguqm>Category Analysis</h2><div class="overflow-x-auto bg-surface-card border border-border rounded-xl" data-astro-cid-gpkpguqm><table class="w-full text-sm" data-astro-cid-gpkpguqm><thead data-astro-cid-gpkpguqm><tr class="border-b border-border" data-astro-cid-gpkpguqm><th class="text-left p-3 sm:p-4 font-medium text-text-muted sm:sticky sm:left-0 sm:z-10 bg-surface-card min-w-[120px]" data-astro-cid-gpkpguqm>Category</th>${customerData.map((d, i) => renderTemplate`<th class="p-3 sm:p-4 text-center text-xs font-medium min-w-[120px] whitespace-nowrap" data-astro-cid-gpkpguqm>${d.customer.company_name}</th>`)}</tr></thead><tbody class="divide-y divide-border" data-astro-cid-gpkpguqm>${(() => {
		const allCats = /* @__PURE__ */ new Set();
		customerData.forEach((d) => Object.keys(d.categories).forEach((c) => allCats.add(c)));
		return [...allCats].sort().map((cat) => renderTemplate`<tr data-astro-cid-gpkpguqm><td class="p-3 sm:p-4 sm:sticky sm:left-0 sm:z-10 bg-surface-card font-medium text-xs" data-astro-cid-gpkpguqm>${cat}</td>${customerData.map((d) => {
			const c = d.categories[cat];
			return renderTemplate`<td class="p-3 sm:p-4 text-center text-xs whitespace-nowrap" data-astro-cid-gpkpguqm>${c ? `${c.count} · ${formatCurrency(c.revenue, defaultCurrency)}` : "—"}</td>`;
		})}</tr>`);
	})()}</tbody></table></div></section><!-- AI Insights --><section data-astro-cid-gpkpguqm><h2 class="heading-2-workspace mb-4" data-astro-cid-gpkpguqm>AI Insights</h2><div class="compare-grid grid grid-cols-1 md:grid-cols-2 gap-4"${addAttribute(Math.min(customerData.length, 3), "data-cols")} data-astro-cid-gpkpguqm>${customerData.map((d, i) => {
		const insights = generateInsights(d);
		return renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-4 sm:p-5" data-astro-cid-gpkpguqm><div class="flex items-center gap-2 mb-3" data-astro-cid-gpkpguqm><div class="w-2.5 h-2.5 rounded-full shrink-0"${addAttribute(`background: ${chartColors[i % chartColors.length]}`, "style")} data-astro-cid-gpkpguqm></div><h3 class="text-sm font-semibold truncate" data-astro-cid-gpkpguqm>${d.customer.company_name}</h3></div><ul class="space-y-2.5" data-astro-cid-gpkpguqm>${insights.map((ins) => renderTemplate`<li class="flex items-start gap-2 text-xs sm:text-sm leading-relaxed" data-astro-cid-gpkpguqm><span class="shrink-0 mt-0.5" data-astro-cid-gpkpguqm>${ins.includes("risk") || ins.includes("declined") || ins.includes("Dormant") || ins.includes("cooling") || ins.includes("overdue") ? "⚠️" : "✅"}</span><span data-astro-cid-gpkpguqm>${ins}</span></li>`)}</ul></div>`;
	})}</div></section><!-- Export --><section data-astro-cid-gpkpguqm><div class="bg-surface-card border border-border rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row flex-wrap gap-3" data-astro-cid-gpkpguqm><button type="button" id="exportCSV" class="inline-flex items-center justify-center gap-2 px-4 py-3 sm:py-2.5 bg-success/10 border border-success/30 hover:bg-success/20 text-success rounded-lg text-sm font-medium transition-colors" data-astro-cid-gpkpguqm><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-gpkpguqm><path d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" data-astro-cid-gpkpguqm></path></svg>Export CSV</button><button type="button" id="exportJSON" class="inline-flex items-center justify-center gap-2 px-4 py-3 sm:py-2.5 bg-blue-500/10 border border-blue-500/30 hover:bg-blue-500/20 text-blue-400 rounded-lg text-sm font-medium transition-colors" data-astro-cid-gpkpguqm><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-gpkpguqm><path d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" data-astro-cid-gpkpguqm></path></svg>Export JSON</button><button type="button" id="printReport" class="inline-flex items-center justify-center gap-2 px-4 py-3 sm:py-2.5 bg-purple-500/10 border border-purple-500/30 hover:bg-purple-500/20 text-purple-400 rounded-lg text-sm font-medium transition-colors" data-astro-cid-gpkpguqm><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-gpkpguqm><path d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2z" data-astro-cid-gpkpguqm></path></svg>Print / PDF</button></div></section></div>`}</div><script>(function(){${defineScriptVars({
		chartData,
		exportMeta
	})}
    const data = JSON.parse(chartData);
    const meta = JSON.parse(exportMeta);

    // Show/hide custom date fields
    const presetEl = document.querySelector('select[name="preset"]');
    const customFields = document.getElementById('customDateFields');
    if (presetEl && customFields) {
      presetEl.addEventListener('change', () => {
        customFields.style.display = presetEl.value === 'custom' ? '' : 'none';
        if (presetEl.value !== 'custom') presetEl.form?.submit();
      });
    }

    // SVG chart renderer
    function renderLineChart(id, key) {
      const el = document.getElementById(id);
      if (!el || !data[0]?.monthly?.length) return;
      const months = data[0].monthly;
      const w = el.offsetWidth || 600, h = el.offsetHeight || 256;
      const pad = { top: 20, right: 20, bottom: 40, left: 50 };
      const pW = w - pad.left - pad.right, pH = h - pad.top - pad.bottom;
      let max = 0;
      data.forEach(d => d.monthly.forEach(m => { if ((m[key]||0) > max) max = m[key]; }));
      if (!max) max = 1;
      let svg = \`<svg width="\${w}" height="\${h}" class="w-full h-full">\`;
      for (let i = 0; i <= 4; i++) {
        const y = pad.top + (pH/4)*i;
        svg += \`<line x1="\${pad.left}" y1="\${y}" x2="\${w-pad.right}" y2="\${y}" stroke="currentColor" stroke-opacity="0.1"/>\`;
        const v = Math.round(max - (max/4)*i);
        svg += \`<text x="\${pad.left-8}" y="\${y+4}" text-anchor="end" class="fill-current opacity-40" font-size="10">\${key.includes('Revenue') ? '₹'+(v/100000).toFixed(0)+'L' : v}</text>\`;
      }
      months.forEach((m,i) => { if (i % Math.max(1,Math.floor(months.length/6)) === 0) { const x = pad.left + (pW/(months.length-1))*i; svg += \`<text x="\${x}" y="\${h-8}" text-anchor="middle" class="fill-current opacity-40" font-size="9">\${m.label}</text>\`; }});
      data.forEach(d => { let pts = ''; d.monthly.forEach((m,i) => { const x = pad.left+(pW/(months.length-1))*i; const y = pad.top+pH-(pH*((m[key]||0)/max)); pts += \`\${x},\${y} \`; }); svg += \`<polyline points="\${pts.trim()}" fill="none" stroke="\${d.color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>\`; });
      svg += '</svg>';
      let legend = '<div class="flex flex-wrap justify-center gap-x-3 gap-y-1.5 mt-3 pt-3 border-t border-border/50 text-xs">';
      data.forEach(d => { legend += \`<span class="flex items-center gap-1"><span class="w-3 h-0.5 rounded shrink-0" style="background:\${d.color}"></span>\${d.name}</span>\`; });
      el.innerHTML = svg + legend + '</div>';
    }
    setTimeout(() => { renderLineChart('rfqTrendChart', 'count'); renderLineChart('revenueTrendChart', 'wonRevenue'); }, 100);
    window.addEventListener('resize', () => { renderLineChart('rfqTrendChart', 'count'); renderLineChart('revenueTrendChart', 'wonRevenue'); });

    // Export CSV with filter metadata
    document.getElementById('exportCSV')?.addEventListener('click', () => {
      let csv = \`# Customer Comparison Report\\n\`;
      csv += \`# Filters: Date Range: \${meta.filters.dateRange} | Status: \${meta.filters.status || 'All'} | Category: \${meta.filters.category || 'All'} | View: \${meta.filters.view} | Generated: \${meta.generated}\\n\`;
      csv += \`# Note: Status and Health Score represent current customer state (unfiltered)\\n\`;
      csv += 'Customer,Status,Health Score,Total RFQs,Won,Lost,Open,Win Rate %,Won Revenue,Lost Revenue,Pipeline,Avg RFQ Value\\n';
      data.forEach(d => { csv += \`"\${d.name}","\${d.currentStatus}",\${d.currentHealthScore},\${d.wonRfqs+d.lostRfqs+d.openRfqs},\${d.wonRfqs},\${d.lostRfqs},\${d.openRfqs},\${d.winRate},\${d.wonRevenue},\${d.lostRevenue},\${d.pipelineRevenue},\${Math.round(d.wonRevenue/(d.wonRfqs||1))}\\n\`; });
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv],{type:'text/csv'})); a.download = 'customer-comparison.csv'; a.click();
    });
    document.getElementById('exportJSON')?.addEventListener('click', () => {
      const out = { filters: meta.filters, generated: meta.generated, note: 'Status and Health Score are current state (unfiltered). All other metrics respect active filters.', customers: data };
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(out,null,2)],{type:'application/json'})); a.download = 'customer-comparison.json'; a.click();
    });
    document.getElementById('printReport')?.addEventListener('click', () => window.print());
  })();<\/script>` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/customers/compare.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/customers/compare.astro";
var $$url = "/workspace/customers/compare/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/customers/compare@_@astro
var page = () => compare_exports;
//#endregion
export { page };
