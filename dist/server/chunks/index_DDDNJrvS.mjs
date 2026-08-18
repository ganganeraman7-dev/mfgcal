globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, a as Fragment, d as renderTemplate, h as maybeRenderHead, i as renderComponent, v as defineScriptVars, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_mA29_NsY.mjs";
import { n as getStatusFromDays, t as THRESHOLDS } from "./status_AwrOq4Ou.mjs";
import { n as formatCompactCurrency } from "./currency_CizZX6rH.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/customers/[id]/index.astro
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
	if (!can("customers", "view")) return Astro.redirect("/workspace/403/");
	const db = env.DB;
	const customerId = Astro.params.id;
	const companyId = user.company_id || "";
	const cur = (await db.prepare("SELECT default_currency FROM user_settings WHERE user_id = ?").bind(user.id).first().catch(() => null))?.default_currency || "INR";
	function fmtC(v) {
		return formatCompactCurrency(v, cur);
	}
	function fmtDate(d) {
		if (!d) return "—";
		try {
			return (/* @__PURE__ */ new Date(d.slice(0, 10) + "T00:00:00Z")).toLocaleDateString("en-IN", {
				day: "2-digit",
				month: "short",
				year: "numeric"
			});
		} catch (_) {
			return d;
		}
	}
	let customer = null;
	let loadError = "";
	try {
		customer = await db.prepare("SELECT * FROM customers WHERE id = ? AND company_id = ?").bind(customerId, companyId).first();
	} catch (e) {
		loadError = "Customer query failed: " + (e?.message || String(e));
	}
	if (!customer && !loadError) return Astro.redirect("/workspace/customers/");
	let allRfqs = [];
	try {
		allRfqs = (await db.prepare("SELECT * FROM rfqs WHERE customer_id = ? AND company_id = ? ORDER BY created_at DESC").bind(customerId, companyId).all()).results || [];
	} catch (e) {
		loadError += " RFQ query failed: " + (e?.message || String(e));
	}
	const outcomeMap = {};
	try {
		const ores = await db.prepare("SELECT * FROM rfq_outcomes WHERE rfq_id IN (SELECT id FROM rfqs WHERE customer_id = ?)").bind(customerId).all();
		for (const o of ores.results || []) outcomeMap[o.rfq_id] = o;
	} catch (_) {}
	let totalRfqs = allRfqs.length, activeRfqs = 0, wonRfqs = 0, lostRfqs = 0;
	let lifetimeRevenue = 0, pipelineValue = 0, largestRfq = 0, largestWon = 0;
	let totalQtyQuoted = 0, totalQtyWon = 0;
	let lastRfqDate = null;
	const yearMap = {};
	const productMap = {};
	const partMap = {};
	const lossReasons = {};
	const monthlyRev = {};
	for (const r of allRfqs) {
		const val = Number(r.total_quote_value) || Number(r.annual_business_potential) || Number(r.estimated_value) || 0;
		const qty = Number(r.quantity) || 0;
		const yr = r.rfq_received_date ? parseInt(r.rfq_received_date.slice(0, 4)) : r.created_at ? parseInt(r.created_at.slice(0, 4)) : 0;
		const month = r.rfq_received_date ? r.rfq_received_date.slice(0, 7) : "";
		const process = r.manufacturing_process || "other";
		const part = r.part_name || "Unnamed";
		if (val > largestRfq) largestRfq = val;
		totalQtyQuoted += qty;
		if (!lastRfqDate || r.rfq_received_date && r.rfq_received_date > lastRfqDate) lastRfqDate = r.rfq_received_date || r.created_at;
		if (yr > 0) {
			if (!yearMap[yr]) yearMap[yr] = {
				received: 0,
				won: 0,
				lost: 0,
				revenue: 0,
				pipeline: 0,
				totalVal: 0
			};
			yearMap[yr].received++;
			yearMap[yr].totalVal += val;
		}
		if (!productMap[process]) productMap[process] = {
			revenue: 0,
			count: 0,
			won: 0,
			lost: 0
		};
		productMap[process].count++;
		if (!partMap[part]) partMap[part] = {
			count: 0,
			revenue: 0,
			pipeline: 0,
			won: 0,
			lost: 0,
			lastDate: null
		};
		partMap[part].count++;
		if (!partMap[part].lastDate || (r.rfq_received_date || r.created_at) > (partMap[part].lastDate || "")) partMap[part].lastDate = r.rfq_received_date || r.created_at;
		if (r.status === "won" || outcomeMap[r.id]?.outcome === "won") {
			wonRfqs++;
			const oc = outcomeMap[r.id];
			const bv = Number(oc?.business_value) || val;
			lifetimeRevenue += bv;
			if (bv > largestWon) largestWon = bv;
			totalQtyWon += qty;
			if (yr > 0) {
				yearMap[yr].won++;
				yearMap[yr].revenue += bv;
			}
			productMap[process].revenue += bv;
			productMap[process].won++;
			partMap[part].revenue += bv;
			partMap[part].won++;
			if (month) monthlyRev[month] = (monthlyRev[month] || 0) + bv;
		} else if (r.status === "lost" || outcomeMap[r.id]?.outcome === "lost") {
			lostRfqs++;
			if (yr > 0) yearMap[yr].lost++;
			productMap[process].lost++;
			partMap[part].lost++;
			const reason = outcomeMap[r.id]?.loss_reason || "Other";
			lossReasons[reason] = (lossReasons[reason] || 0) + 1;
		} else if (r.status !== "cancelled" && r.status !== "hold") {
			activeRfqs++;
			if (r.status === "quote_sent" || r.status === "quote_submitted" || !!r.quote_submitted_at) {
				pipelineValue += val;
				if (yr > 0) yearMap[yr].pipeline += val;
				partMap[part].pipeline += val;
			}
		}
	}
	const closed = wonRfqs + lostRfqs;
	const winRate = closed > 0 ? Math.round(wonRfqs / closed * 100) : 0;
	const daysSinceLastRfq = lastRfqDate ? Math.max(0, Math.floor((Date.now() - new Date(lastRfqDate).getTime()) / 864e5)) : 999;
	let healthScore = 50;
	if (daysSinceLastRfq <= 7) healthScore += 30;
	else if (daysSinceLastRfq <= 30) healthScore += 20;
	else if (daysSinceLastRfq <= 60) healthScore += 10;
	else if (daysSinceLastRfq > 180) healthScore -= 30;
	else if (daysSinceLastRfq > 90) healthScore -= 15;
	if (totalRfqs >= 20) healthScore += 15;
	else if (totalRfqs >= 10) healthScore += 10;
	else if (totalRfqs >= 5) healthScore += 5;
	healthScore += Math.min(20, Math.floor(winRate / 5));
	if (pipelineValue > 1e7) healthScore += 15;
	else if (pipelineValue > 5e6) healthScore += 10;
	else if (pipelineValue > 1e6) healthScore += 5;
	healthScore = Math.max(0, Math.min(100, healthScore));
	const healthGrade = healthScore >= 80 ? "Excellent" : healthScore >= 65 ? "Good" : healthScore >= 45 ? "Fair" : healthScore >= 25 ? "Poor" : "Critical";
	const custStatus = getStatusFromDays(daysSinceLastRfq);
	const strategicClass = custStatus.status === "dormant" ? "Dormant" : healthScore < 30 ? "At Risk" : healthScore >= 75 && pipelineValue > 5e6 ? "Strategic" : healthScore >= 55 ? "Preferred" : "Standard";
	const dormStatus = custStatus.label;
	const yearPerf = Object.entries(yearMap).map(([y, d]) => ({
		year: parseInt(y),
		...d,
		growth: 0,
		winRate: d.won + d.lost > 0 ? Math.round(d.won / (d.won + d.lost) * 100) : 0,
		avgVal: d.received > 0 ? Math.round(d.totalVal / d.received) : 0
	})).sort((a, b) => a.year - b.year);
	let prevRev = 0;
	for (const y of yearPerf) {
		y.growth = prevRev > 0 ? Math.round((y.revenue - prevRev) / prevRev * 100) : 0;
		prevRev = y.revenue;
	}
	const totalProdRev = Object.values(productMap).reduce((s, p) => s + p.revenue, 0);
	const productMix = Object.entries(productMap).map(([type, d]) => ({
		type,
		...d,
		winRate: d.won + d.lost > 0 ? Math.round(d.won / (d.won + d.lost) * 100) : 0,
		pct: totalProdRev > 0 ? Math.round(d.revenue / totalProdRev * 100) : 0
	})).sort((a, b) => b.revenue - a.revenue);
	const topParts = Object.entries(partMap).map(([name, d]) => ({
		name,
		...d,
		winRate: d.won + d.lost > 0 ? Math.round(d.won / (d.won + d.lost) * 100) : 0
	})).sort((a, b) => b.revenue - a.revenue).slice(0, 20);
	const totalLost = Object.values(lossReasons).reduce((s, v) => s + v, 0);
	const lossReasonsArr = Object.entries(lossReasons).map(([reason, count]) => ({
		reason,
		count,
		pct: totalLost > 0 ? Math.round(count / totalLost * 100) : 0
	})).sort((a, b) => b.count - a.count);
	const monthlyRevArr = Object.entries(monthlyRev).map(([m, rev]) => ({
		month: m,
		revenue: rev
	})).sort((a, b) => a.month.localeCompare(b.month));
	const quoted = allRfqs.filter((r) => r.status !== "new").length;
	const submitted = allRfqs.filter((r) => [
		"quote_sent",
		"won",
		"lost"
	].includes(r.status) || !!r.quote_submitted_at).length;
	const firstRfq = allRfqs.length > 0 ? allRfqs[allRfqs.length - 1].rfq_received_date || allRfqs[allRfqs.length - 1].created_at : null;
	const monthsActive = firstRfq ? Math.max(1, Math.floor((Date.now() - new Date(firstRfq).getTime()) / (30 * 864e5))) : 1;
	const avgPerMonth = Math.round(totalRfqs / monthsActive * 10) / 10;
	const avgRfqValue = totalRfqs > 0 ? Math.round((lifetimeRevenue + pipelineValue) / totalRfqs) : 0;
	const yearsActive = Math.max(1, (/* @__PURE__ */ new Date()).getFullYear() - (firstRfq ? parseInt(firstRfq.slice(0, 4)) : (/* @__PURE__ */ new Date()).getFullYear()));
	const avgAnnualRev = Math.round(lifetimeRevenue / yearsActive);
	const pipelineItems = allRfqs.filter((r) => r.status !== "won" && r.status !== "lost" && r.status !== "cancelled" && r.status !== "hold").slice(0, 10);
	const recentYears = yearPerf.slice(-2);
	const revGrowth = recentYears.length >= 2 && recentYears[0].revenue > 0 ? Math.round((recentYears[1].revenue - recentYears[0].revenue) / recentYears[0].revenue * 100) : 0;
	const rfqTrend = recentYears.length >= 2 ? recentYears[1].received > recentYears[0].received ? "Increasing" : recentYears[1].received < recentYears[0].received ? "Declining" : "Stable" : "Stable";
	const pipelineHealth = pipelineValue > 5e6 ? "Strong" : pipelineValue > 1e6 ? "Moderate" : "Weak";
	const riskLevel = custStatus.riskLevel === "high" ? "High" : custStatus.riskLevel === "medium" ? "Medium" : "Low";
	let recommendation = "";
	if (daysSinceLastRfq >= THRESHOLDS.COOLING) recommendation = `No RFQ received for ${daysSinceLastRfq} days. Immediate engagement required.`;
	else if (revGrowth > 20) recommendation = `Revenue growing ${revGrowth}% YoY. Strengthen relationship and expand product coverage.`;
	else if (winRate < 30 && closed > 3) recommendation = `Win rate at ${winRate}%. Review pricing strategy and loss reasons.`;
	else if (pipelineValue > 5e6) recommendation = `Strong pipeline of ${fmtC(pipelineValue).compact}. Focus on conversion.`;
	else recommendation = "Stable account. Monitor RFQ frequency and maintain engagement.";
	const gradeColors = {
		Excellent: "text-success",
		Good: "text-blue-400",
		Fair: "text-amber-400",
		Poor: "text-orange-400",
		Critical: "text-danger"
	};
	const classColors = {
		Strategic: "bg-purple-500/10 text-purple-400",
		Preferred: "bg-blue-500/10 text-blue-400",
		Standard: "bg-gray-500/10 text-gray-400",
		"At Risk": "bg-danger/10 text-danger",
		Dormant: "bg-amber-500/10 text-amber-400"
	};
	const dormColorMap = {
		Active: "text-success",
		Cooling: "text-warning",
		Dormant: "text-danger"
	};
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": customer ? `${customer.company_name} — Intelligence` : "Customer",
		"user": user
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="space-y-5">${loadError && renderTemplate`<div class="bg-danger/10 border border-danger/20 rounded-xl p-5"><p class="text-danger font-bold">Error</p><p class="text-sm text-text-muted mt-1">${loadError}</p><a href="/workspace/customers/" class="text-sm text-primary mt-2 inline-block">← Back</a></div>`}${customer && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`<!-- Back + Actions --><div class="flex items-center justify-between"><a href="/workspace/customers/" class="inline-flex items-center gap-1.5 text-sm text-text-muted hover:text-primary"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M15 19l-7-7 7-7"></path></svg>Back</a><div class="flex gap-2"><button type="button" id="openCompareModal" class="px-3 py-1.5 text-xs border border-border rounded-lg hover:bg-surface-elevated">Compare</button>${can("rfqs", "create") && renderTemplate`<a${addAttribute(`/workspace/rfqs/new/?customer_id=${customer.id}`, "href")} class="px-3 py-1.5 text-xs bg-primary text-white rounded-lg">+ Create RFQ</a>`}</div></div><!-- PAGE HEADER --><div class="bg-surface-card border border-border rounded-xl p-5"><div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"><div><div class="flex items-center gap-3 mb-1"><h1 class="text-xl font-bold">${customer.company_name}</h1><span${addAttribute(`px-2.5 py-0.5 rounded-full text-xs font-medium ${classColors[strategicClass] || "bg-gray-500/10 text-gray-400"}`, "class")}>${strategicClass}</span></div><div class="flex flex-wrap gap-x-5 gap-y-1 text-sm text-text-muted mt-2">${customer.contact_person && renderTemplate`<span>Contact: ${customer.contact_person}</span>`}<span>Since: ${fmtDate(customer.created_at)}</span><span>Last RFQ: ${fmtDate(lastRfqDate)}</span>${daysSinceLastRfq < 999 && renderTemplate`<span>(${daysSinceLastRfq} days ago)</span>`}</div></div><div class="text-center"><p${addAttribute(`text-2xl font-bold ${gradeColors[healthGrade] || ""}`, "class")}>${healthScore}</p><p class="text-xs text-text-muted">Health Score</p></div></div></div><!-- EXECUTIVE SUMMARY --><div class="bg-gradient-to-r from-surface-card to-surface-elevated border border-border rounded-xl p-5"><h2 class="text-sm font-semibold mb-3">Executive Summary</h2><div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 mb-4"><div><p class="text-xs text-text-muted">Health</p><p${addAttribute(`font-bold ${gradeColors[healthGrade] || ""}`, "class")}>${healthGrade}</p></div><div><p class="text-xs text-text-muted">Revenue Growth</p><p${addAttribute(`font-bold ${revGrowth >= 0 ? "text-success" : "text-danger"}`, "class")}>${revGrowth >= 0 ? "+" : ""}${revGrowth}%</p></div><div><p class="text-xs text-text-muted">RFQ Trend</p><p class="font-bold">${rfqTrend}</p></div><div><p class="text-xs text-text-muted">Win Rate</p><p class="font-bold">${winRate}%</p></div><div><p class="text-xs text-text-muted">Pipeline</p><p class="font-bold">${pipelineHealth}</p></div><div><p class="text-xs text-text-muted">Risk</p><p${addAttribute(`font-bold ${riskLevel === "High" ? "text-danger" : riskLevel === "Medium" ? "text-amber-400" : "text-success"}`, "class")}>${riskLevel}</p></div></div><p class="text-sm text-text-muted italic border-t border-border pt-3">💡 ${recommendation}</p></div>` })}`}${customer && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`<!-- KPIs ROW 1 --><div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3"><div class="bg-surface-card border border-border rounded-lg p-3 text-center"><p class="text-sm font-bold"${addAttribute(fmtC(lifetimeRevenue).full, "title")}>${fmtC(lifetimeRevenue).compact}</p><p class="text-xs text-text-muted">Lifetime Revenue</p></div><div class="bg-surface-card border border-border rounded-lg p-3 text-center"><p class="text-sm font-bold"${addAttribute(fmtC(pipelineValue).full, "title")}>${fmtC(pipelineValue).compact}</p><p class="text-xs text-text-muted">Pipeline</p></div><div class="bg-surface-card border border-border rounded-lg p-3 text-center"><p class="text-lg font-bold">${totalRfqs}</p><p class="text-xs text-text-muted">Total RFQs</p></div><div class="bg-surface-card border border-border rounded-lg p-3 text-center"><p class="text-lg font-bold">${activeRfqs}</p><p class="text-xs text-text-muted">Active</p></div><div class="bg-surface-card border border-border rounded-lg p-3 text-center"><p class="text-lg font-bold text-success">${wonRfqs}</p><p class="text-xs text-text-muted">Won</p></div><div class="bg-surface-card border border-border rounded-lg p-3 text-center"><p class="text-lg font-bold text-danger">${lostRfqs}</p><p class="text-xs text-text-muted">Lost</p></div><div class="bg-surface-card border border-border rounded-lg p-3 text-center"><p class="text-lg font-bold">${winRate}%</p><p class="text-xs text-text-muted">Win Rate</p></div><div class="bg-surface-card border border-border rounded-lg p-3 text-center"><p class="text-sm font-bold"${addAttribute(fmtC(avgRfqValue).full, "title")}>${fmtC(avgRfqValue).compact}</p><p class="text-xs text-text-muted">Avg Value</p></div></div><!-- KPIs ROW 2 --><div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3"><div class="bg-surface-card border border-border rounded-lg p-3 text-center"><p class="text-sm font-bold"${addAttribute(fmtC(avgAnnualRev).full, "title")}>${fmtC(avgAnnualRev).compact}</p><p class="text-xs text-text-muted">Avg Annual Rev</p></div><div class="bg-surface-card border border-border rounded-lg p-3 text-center"><p class="text-sm font-bold"${addAttribute(fmtC(largestRfq).full, "title")}>${fmtC(largestRfq).compact}</p><p class="text-xs text-text-muted">Largest RFQ</p></div><div class="bg-surface-card border border-border rounded-lg p-3 text-center"><p class="text-sm font-bold"${addAttribute(fmtC(largestWon).full, "title")}>${fmtC(largestWon).compact}</p><p class="text-xs text-text-muted">Largest Won</p></div><div class="bg-surface-card border border-border rounded-lg p-3 text-center"><p class="text-lg font-bold text-success">${wonRfqs}</p><p class="text-xs text-text-muted">Programs</p></div><div class="bg-surface-card border border-border rounded-lg p-3 text-center"><p class="text-sm font-bold">${totalQtyQuoted > 1e6 ? (totalQtyQuoted / 1e6).toFixed(1) + "M" : totalQtyQuoted > 1e3 ? Math.round(totalQtyQuoted / 1e3) + "K" : totalQtyQuoted}</p><p class="text-xs text-text-muted">Qty Quoted</p></div><div class="bg-surface-card border border-border rounded-lg p-3 text-center"><p class="text-sm font-bold">${totalQtyWon > 1e6 ? (totalQtyWon / 1e6).toFixed(1) + "M" : totalQtyWon > 1e3 ? Math.round(totalQtyWon / 1e3) + "K" : totalQtyWon}</p><p class="text-xs text-text-muted">Qty Won</p></div><div class="bg-surface-card border border-border rounded-lg p-3 text-center"><p class="text-sm font-bold">${fmtDate(lastRfqDate)}</p><p class="text-xs text-text-muted">Last RFQ</p></div><div class="bg-surface-card border border-border rounded-lg p-3 text-center"><p${addAttribute(`text-sm font-bold ${dormColorMap[dormStatus] || ""}`, "class")}>${dormStatus}</p><p class="text-xs text-text-muted">Status</p></div></div><!-- YEAR-WISE PERFORMANCE -->${yearPerf.length > 0 && renderTemplate`<div class="bg-surface-card border border-border rounded-xl overflow-hidden"><div class="px-5 py-3 border-b border-border"><h2 class="text-sm font-semibold">Year-wise Performance</h2></div><div class="overflow-x-auto"><table class="w-full text-sm"><thead><tr class="border-b border-border text-xs text-text-muted text-left"><th class="px-4 py-2.5">Year</th><th class="px-4 py-2.5 text-right">RFQs</th><th class="px-4 py-2.5 text-right">Won</th><th class="px-4 py-2.5 text-right">Lost</th><th class="px-4 py-2.5 text-right">Win Rate</th><th class="px-4 py-2.5 text-right">Revenue</th><th class="px-4 py-2.5 text-right">Pipeline</th><th class="px-4 py-2.5 text-right">Avg Value</th><th class="px-4 py-2.5 text-right">Growth</th></tr></thead><tbody class="divide-y divide-border">${yearPerf.map((y) => renderTemplate`<tr class="hover:bg-surface-elevated/50"><td class="px-4 py-2.5 font-medium">${y.year}</td><td class="px-4 py-2.5 text-right">${y.received}</td><td class="px-4 py-2.5 text-right text-success">${y.won}</td><td class="px-4 py-2.5 text-right text-danger">${y.lost}</td><td class="px-4 py-2.5 text-right">${y.winRate}%</td><td class="px-4 py-2.5 text-right font-medium">${fmtC(y.revenue).compact}</td><td class="px-4 py-2.5 text-right">${fmtC(y.pipeline).compact}</td><td class="px-4 py-2.5 text-right">${fmtC(y.avgVal).compact}</td><td${addAttribute(`px-4 py-2.5 text-right font-medium ${y.growth > 0 ? "text-success" : y.growth < 0 ? "text-danger" : ""}`, "class")}>${y.growth > 0 ? "+" : ""}${y.growth}%</td></tr>`)}</tbody></table></div></div>`}` })}`}${customer && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`<!-- REVENUE TREND -->${monthlyRevArr.length > 0 && renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-5"><h2 class="text-sm font-semibold mb-4">Monthly Revenue Trend</h2><div class="flex items-end gap-1 h-32 overflow-x-auto">${(() => {
		const maxR = Math.max(...monthlyRevArr.map((m) => m.revenue), 1);
		return monthlyRevArr.map((m) => renderTemplate`<div class="flex flex-col items-center gap-1 min-w-[2.5rem]"><span class="text-[10px] text-text-muted">${fmtC(m.revenue).compact}</span><div class="w-5 bg-primary/80 rounded-t"${addAttribute(`height:${Math.max(4, m.revenue / maxR * 100)}px`, "style")}></div><span class="text-[10px] text-text-muted">${m.month.slice(5)}</span></div>`);
	})()}</div></div>`}<!-- RFQ FUNNEL --><div class="bg-surface-card border border-border rounded-xl p-5"><h2 class="text-sm font-semibold mb-4">RFQ Funnel</h2><div class="space-y-2">${[
		{
			label: "Received",
			value: totalRfqs,
			color: "bg-blue-500"
		},
		{
			label: "Quoted",
			value: quoted,
			color: "bg-indigo-500"
		},
		{
			label: "Submitted",
			value: submitted,
			color: "bg-purple-500"
		},
		{
			label: "Won",
			value: wonRfqs,
			color: "bg-success"
		},
		{
			label: "Lost",
			value: lostRfqs,
			color: "bg-danger"
		}
	].map((stage, i, arr) => {
		const widthPct = totalRfqs > 0 ? Math.max(8, stage.value / totalRfqs * 100) : 0;
		const prev = i > 0 ? arr[i - 1].value : stage.value;
		const conv = prev > 0 ? Math.round(stage.value / prev * 100) : 0;
		return renderTemplate`<div class="flex items-center gap-3"><span class="text-xs text-text-muted w-20 shrink-0">${stage.label}</span><div class="flex-1 h-7 bg-surface-elevated rounded overflow-hidden"><div${addAttribute(`h-full ${stage.color} rounded flex items-center px-2`, "class")}${addAttribute(`width:${widthPct}%`, "style")}><span class="text-xs font-medium text-white">${stage.value}</span></div></div>${i > 0 && renderTemplate`<span class="text-xs text-text-muted w-10 text-right">${conv}%</span>`}</div>`;
	})}</div></div><!-- PRODUCT MIX + WIN/LOSS --><div class="grid lg:grid-cols-2 gap-5">${productMix.length > 0 && renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-5"><h2 class="text-sm font-semibold mb-3">Product Mix</h2><div class="space-y-2">${productMix.map((p) => renderTemplate`<div><div class="flex justify-between text-xs mb-0.5"><span class="capitalize">${p.type.replace(/_/g, " ")}</span><span class="text-text-muted">${fmtC(p.revenue).compact} · ${p.count} RFQs · ${p.winRate}% WR</span></div><div class="h-2.5 bg-surface-elevated rounded-full overflow-hidden"><div class="h-full bg-primary rounded-full"${addAttribute(`width:${p.pct}%`, "style")}></div></div></div>`)}</div></div>`}<div class="bg-surface-card border border-border rounded-xl p-5"><h2 class="text-sm font-semibold mb-3">Win/Loss Analytics</h2><div class="grid grid-cols-3 gap-3 mb-4"><div class="text-center"><p class="text-xl font-bold text-success">${wonRfqs}</p><p class="text-xs text-text-muted">Won</p></div><div class="text-center"><p class="text-xl font-bold text-danger">${lostRfqs}</p><p class="text-xs text-text-muted">Lost</p></div><div class="text-center"><p class="text-xl font-bold">${winRate}%</p><p class="text-xs text-text-muted">Win Rate</p></div></div>${lossReasonsArr.length > 0 && renderTemplate`<div><p class="text-xs text-text-muted mb-2 font-medium">Loss Reasons</p><div class="space-y-1.5">${lossReasonsArr.slice(0, 6).map((r) => renderTemplate`<div class="flex items-center gap-2"><div class="flex-1 h-2 bg-surface-elevated rounded-full overflow-hidden"><div class="h-full bg-danger/70 rounded-full"${addAttribute(`width:${r.pct}%`, "style")}></div></div><span class="text-xs text-text-muted w-28 truncate">${r.reason}</span><span class="text-xs font-medium w-6 text-right">${r.count}</span></div>`)}</div></div>`}</div></div><!-- TOP PARTS -->${topParts.length > 0 && renderTemplate`<div class="bg-surface-card border border-border rounded-xl overflow-hidden"><div class="px-5 py-3 border-b border-border"><h2 class="text-sm font-semibold">Top Parts Performance</h2></div><div class="overflow-x-auto"><table class="w-full text-sm"><thead><tr class="border-b border-border text-xs text-text-muted text-left"><th class="px-4 py-2.5">Part</th><th class="px-4 py-2.5 text-right">RFQs</th><th class="px-4 py-2.5 text-right">Revenue</th><th class="px-4 py-2.5 text-right">Pipeline</th><th class="px-4 py-2.5 text-right">Win Rate</th><th class="px-4 py-2.5">Last RFQ</th></tr></thead><tbody class="divide-y divide-border">${topParts.map((p) => renderTemplate`<tr class="hover:bg-surface-elevated/50"><td class="px-4 py-2.5 font-medium">${p.name}</td><td class="px-4 py-2.5 text-right">${p.count}</td><td class="px-4 py-2.5 text-right">${fmtC(p.revenue).compact}</td><td class="px-4 py-2.5 text-right">${fmtC(p.pipeline).compact}</td><td class="px-4 py-2.5 text-right">${p.winRate}%</td><td class="px-4 py-2.5 text-text-muted">${fmtDate(p.lastDate)}</td></tr>`)}</tbody></table></div></div>`}` })}`}${customer && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`<!-- DORMANCY + RELATIONSHIP + PIPELINE --><div class="grid lg:grid-cols-3 gap-5"><div class="bg-surface-card border border-border rounded-xl p-5"><h2 class="text-sm font-semibold mb-3">Dormancy Analysis</h2><div class="space-y-3"><div class="flex justify-between"><span class="text-xs text-text-muted">Days Since Last RFQ</span><span class="text-sm font-bold">${daysSinceLastRfq === 999 ? "Never" : daysSinceLastRfq}</span></div><div class="flex justify-between"><span class="text-xs text-text-muted">Status</span><span${addAttribute(`text-sm font-bold ${dormColorMap[dormStatus] || ""}`, "class")}>${dormStatus}</span></div><div class="flex justify-between"><span class="text-xs text-text-muted">Risk Level</span><span${addAttribute(`text-sm font-bold ${riskLevel === "High" ? "text-danger" : riskLevel === "Medium" ? "text-amber-400" : "text-success"}`, "class")}>${riskLevel}</span></div></div>${daysSinceLastRfq >= THRESHOLDS.COOLING && daysSinceLastRfq < 999 && renderTemplate`<div class="mt-3 p-2 bg-danger/10 border border-danger/20 rounded-lg"><p class="text-xs text-danger">⚠️ No RFQ for ${daysSinceLastRfq} days</p></div>`}</div><div class="bg-surface-card border border-border rounded-xl p-5"><h2 class="text-sm font-semibold mb-3">Relationship</h2><div class="space-y-3"><div class="flex justify-between"><span class="text-xs text-text-muted">Total RFQs</span><span class="text-sm font-bold">${totalRfqs}</span></div><div class="flex justify-between"><span class="text-xs text-text-muted">Avg RFQs/Month</span><span class="text-sm font-bold">${avgPerMonth}</span></div><div class="flex justify-between"><span class="text-xs text-text-muted">Avg RFQ Value</span><span class="text-sm font-bold">${fmtC(avgRfqValue).compact}</span></div><div class="flex justify-between"><span class="text-xs text-text-muted">Years Active</span><span class="text-sm font-bold">${yearsActive}</span></div></div></div><div class="bg-surface-card border border-border rounded-xl p-5"><h2 class="text-sm font-semibold mb-3">Pipeline Intelligence</h2><div class="space-y-3"><div class="flex justify-between"><span class="text-xs text-text-muted">Open Pipeline</span><span class="text-sm font-bold">${fmtC(pipelineValue).compact}</span></div><div class="flex justify-between"><span class="text-xs text-text-muted">Active RFQs</span><span class="text-sm font-bold">${activeRfqs}</span></div><div class="flex justify-between"><span class="text-xs text-text-muted">Win Rate</span><span class="text-sm font-bold">${winRate}%</span></div></div>${pipelineItems.length > 0 && renderTemplate`<div class="mt-3 pt-3 border-t border-border space-y-1.5"><p class="text-xs text-text-muted font-medium">Active Opportunities</p>${pipelineItems.slice(0, 5).map((r) => renderTemplate`<div class="flex items-center justify-between text-xs"><span class="truncate max-w-[60%]">${r.part_name || "Unnamed"}</span><span class="font-medium">${fmtC(Number(r.annual_business_potential) || Number(r.estimated_value) || 0).compact}</span></div>`)}</div>`}</div></div><!-- YEAR WIN RATE TREND -->${yearPerf.length > 1 && renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-5"><h2 class="text-sm font-semibold mb-3">Year-wise Win Rate</h2><div class="flex items-end gap-3 h-28">${yearPerf.map((y) => renderTemplate`<div class="flex flex-col items-center gap-1 flex-1"><span class="text-xs font-medium">${y.winRate}%</span><div class="w-full max-w-[3rem] flex items-end justify-center" style="height:80px"><div${addAttribute(`w-full rounded-t ${y.winRate >= 50 ? "bg-success/80" : y.winRate >= 30 ? "bg-amber-500/80" : "bg-danger/80"}`, "class")}${addAttribute(`height:${Math.max(4, y.winRate * .8)}px`, "style")}></div></div><span class="text-[10px] text-text-muted">${y.year}</span><span class="text-[10px] text-text-muted">${y.won}W/${y.lost}L</span></div>`)}</div></div>`}` })}`}</div>${customer && renderTemplate`<div id="compareModal" class="fixed inset-0 z-50 hidden"><div id="compareOverlay" class="absolute inset-0 bg-black/50"></div><div id="comparePanel" class="absolute right-0 top-0 h-full w-full max-w-md bg-surface-card border-l border-border shadow-xl flex flex-col translate-x-full transition-transform duration-300"><div class="flex items-center justify-between p-4 border-b border-border"><h2 class="text-base font-semibold">Compare Customers</h2><button type="button" id="closeCompareModal" class="p-1 rounded hover:bg-surface-elevated"><svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M6 18L18 6M6 6l12 12"></path></svg></button></div><div class="p-4 border-b border-border"><p class="text-xs text-text-muted mb-2">Current Customer (locked)</p><div class="flex items-center gap-2 px-3 py-2 bg-primary/10 border border-primary/30 rounded-lg"><svg class="w-4 h-4 text-primary shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M5 13l4 4L19 7"></path></svg><span class="text-sm font-medium truncate">${customer.company_name}</span></div></div><div class="p-4 border-b border-border"><label class="block text-xs text-text-muted mb-1.5">Search customer name</label><input type="text" id="compareSearch" placeholder="Type to search..." class="w-full px-3 py-2 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary" autocomplete="off"></div><div class="flex-1 overflow-y-auto p-4 space-y-1" id="compareResults"><p class="text-xs text-text-muted text-center py-8">Search for customers to compare</p></div><div class="p-4 border-t border-border space-y-2"><div id="compareSelected" class="space-y-1.5"></div><p class="text-xs text-text-muted"><span id="compareCount">0</span>/3 customers selected</p><button type="button" id="compareGo" disabled class="w-full px-4 py-2.5 bg-primary hover:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg text-sm font-medium transition-colors">Generate Comparison</button></div></div></div>`}<script>(function(){${defineScriptVars({
		customerId,
		customerName: customer?.company_name || ""
	})}
(function() {
  const modal = document.getElementById('compareModal');
  const panel = document.getElementById('comparePanel');
  if (!modal || !panel) return;

  const overlay = document.getElementById('compareOverlay');
  const search = document.getElementById('compareSearch');
  const results = document.getElementById('compareResults');
  const selectedEl = document.getElementById('compareSelected');
  const countEl = document.getElementById('compareCount');
  const goBtn = document.getElementById('compareGo');
  let selected = [];
  let debounce = null;

  function open() { modal.classList.remove('hidden'); requestAnimationFrame(() => panel.classList.remove('translate-x-full')); }
  function close() { panel.classList.add('translate-x-full'); setTimeout(() => modal.classList.add('hidden'), 300); }

  document.getElementById('openCompareModal')?.addEventListener('click', open);
  document.getElementById('closeCompareModal')?.addEventListener('click', close);
  overlay?.addEventListener('click', close);

  function updateUI() {
    countEl.textContent = selected.length;
    goBtn.disabled = selected.length === 0;
    selectedEl.innerHTML = selected.map(s => \`<div class="flex items-center justify-between px-2 py-1.5 bg-success/10 border border-success/30 rounded text-xs"><span class="truncate">\${s.name}</span><button type="button" data-remove="\${s.id}" class="ml-2 text-danger hover:text-danger/80 shrink-0">✕</button></div>\`).join('');
    selectedEl.querySelectorAll('[data-remove]').forEach(btn => {
      btn.addEventListener('click', () => { selected = selected.filter(x => x.id !== btn.dataset.remove); updateUI(); doSearch(); });
    });
  }

  function doSearch() {
    const q = search.value.trim();
    const exclude = [customerId, ...selected.map(s => s.id)].join(',');
    fetch(\`/workspace/api/customer-search?q=\${encodeURIComponent(q)}&exclude=\${encodeURIComponent(exclude)}\`)
      .then(r => r.json())
      .then(list => {
        if (!list.length) { results.innerHTML = '<p class="text-xs text-text-muted text-center py-8">No customers found</p>'; return; }
        results.innerHTML = list.map(c => \`<button type="button" data-id="\${c.id}" data-name="\${c.company_name}" class="compare-item w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm hover:bg-surface-elevated text-left transition-colors \${selected.length >= 3 ? 'opacity-50 cursor-not-allowed' : ''}"><span class="w-4 h-4 rounded border border-border shrink-0 flex items-center justify-center"></span><span class="truncate">\${c.company_name}</span></button>\`).join('');
        results.querySelectorAll('.compare-item').forEach(btn => {
          btn.addEventListener('click', () => {
            if (selected.length >= 3) return;
            selected.push({ id: btn.dataset.id, name: btn.dataset.name });
            updateUI(); doSearch();
          });
        });
      })
      .catch(() => { results.innerHTML = '<p class="text-xs text-danger text-center py-4">Search failed</p>'; });
  }

  search?.addEventListener('input', () => { clearTimeout(debounce); debounce = setTimeout(doSearch, 300); });
  // Load initial list on open
  document.getElementById('openCompareModal')?.addEventListener('click', () => { setTimeout(doSearch, 350); });

  goBtn?.addEventListener('click', () => {
    if (!selected.length) return;
    const ids = [customerId, ...selected.map(s => s.id)].join(',');
    window.location.href = '/workspace/customers/compare?ids=' + ids;
  });
})();
})();<\/script>` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/customers/[id]/index.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/customers/[id]/index.astro";
var $$url = "/workspace/customers/[id]/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/customers/[id]/index@_@astro
var page = () => _id__exports;
//#endregion
export { page };
