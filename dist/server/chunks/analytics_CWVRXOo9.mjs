globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { i as can, p as resolveAccessType } from "./rbac_CXsJaLWw.mjs";
import { a as getDeptPerformance, c as getPipelineBreakdown, d as getWinLossAnalysis, f as getWorkload, i as getCycleTimeAnalytics, l as getPricingAnalytics, n as getCriticalRfqs, o as getManagementKpis, p as getYearComparison, r as getCustomerIntelligence, s as getMonthlyTrends, t as getAgeingAnalytics, u as getUserPerformance } from "./service_D2BNPhTw.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/api/analytics.ts
var analytics_exports = /* @__PURE__ */ __exportAll({
	GET: () => GET,
	prerender: () => false
});
var json = (d, s = 200) => new Response(JSON.stringify(d), {
	status: s,
	headers: { "Content-Type": "application/json" }
});
var GET = async ({ locals, url }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	if (!can(resolveAccessType(user), "analytics", "view")) return json({ error: "Forbidden. Insufficient permissions for analytics data." }, 403);
	const db = env.DB;
	const report = url.searchParams.get("report") || "kpis";
	const f = {
		company_id: user.company_id,
		year: parseInt(url.searchParams.get("year") || "") || void 0
	};
	try {
		const handler = {
			kpis: () => getManagementKpis(db, f),
			ageing: () => getAgeingAnalytics(db, f),
			customers: () => getCustomerIntelligence(db, f),
			departments: () => getDeptPerformance(db, f),
			"win-loss": () => getWinLossAnalysis(db, f),
			pipeline: () => getPipelineBreakdown(db, f),
			"cycle-time": () => getCycleTimeAnalytics(db, f),
			trends: () => getMonthlyTrends(db, f),
			critical: () => getCriticalRfqs(db, f),
			pricing: () => getPricingAnalytics(db, f),
			users: () => getUserPerformance(db, f),
			workload: () => getWorkload(db, f),
			compare: () => getYearComparison(db, f, parseInt(url.searchParams.get("a") || "2025"), parseInt(url.searchParams.get("b") || "2026"))
		}[report];
		if (!handler) return json({ error: "Unknown report" }, 400);
		return json(await handler());
	} catch (e) {
		return json({ error: e.message }, 500);
	}
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/analytics@_@ts
var page = () => analytics_exports;
//#endregion
export { page };
