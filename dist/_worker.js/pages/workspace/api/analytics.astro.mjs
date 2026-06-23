globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as getYearComparison, d as getWorkload, e as getUserPerformance, f as getPricingAnalytics, b as getCriticalRfqs, h as getMonthlyTrends, i as getCycleTimeAnalytics, j as getPipelineBreakdown, k as getWinLossAnalysis, l as getDeptPerformance, m as getCustomerIntelligence, a as getAgeingAnalytics, g as getManagementKpis } from '../../../chunks/service_D-e1J6Td.mjs';
export { renderers } from '../../../renderers.mjs';

const prerender = false;
const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { "Content-Type": "application/json" } });
const GET = async ({ locals, url }) => {
  const user = locals.user;
  if (!user) return json({ error: "Unauthorized" }, 401);
  if (!user.company_id) return json({ error: "No workspace" }, 403);
  const db = locals.runtime.env.DB;
  const report = url.searchParams.get("report") || "kpis";
  const f = { company_id: user.company_id, year: parseInt(url.searchParams.get("year") || "") || void 0 };
  try {
    const handlers = {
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
    };
    const handler = handlers[report];
    if (!handler) return json({ error: "Unknown report" }, 400);
    return json(await handler());
  } catch (e) {
    return json({ error: e.message }, 500);
  }
};

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  GET,
  prerender
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
