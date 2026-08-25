import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { getManagementKpis, getAgeingAnalytics, getCustomerIntelligence, getDeptPerformance, getWinLossAnalysis, getPipelineBreakdown, getCycleTimeAnalytics, getMonthlyTrends, getYearComparison, getCriticalRfqs, getPricingAnalytics, getUserPerformance, getWorkload } from '../../../lib/analytics/service';
import { can, resolveAccessType } from '../../../lib/rbac';

const json = (d: any, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'Content-Type': 'application/json' } });

export const GET: APIRoute = async ({ locals, url }) => {
  const user = locals.user;
  if (!user) return json({error:'Unauthorized'}, 401);
  if (!user.company_id) return json({error:'No workspace'}, 403);

  // Authorization: analytics resource requires view permission
  const accessType = resolveAccessType(user);
  if (!can(accessType, 'analytics', 'view')) {
    return json({error:'Forbidden. Insufficient permissions for analytics data.'}, 403);
  }

  const db = env.DB;
  const report = url.searchParams.get('report') || 'kpis';
  const f = { company_id: user.company_id, year: parseInt(url.searchParams.get('year') || '') || undefined };
  try {
    const handlers: Record<string, () => Promise<any>> = {
      kpis: () => getManagementKpis(db, f),
      ageing: () => getAgeingAnalytics(db, f),
      customers: () => getCustomerIntelligence(db, f),
      departments: () => getDeptPerformance(db, f),
      'win-loss': () => getWinLossAnalysis(db, f),
      pipeline: () => getPipelineBreakdown(db, f),
      'cycle-time': () => getCycleTimeAnalytics(db, f),
      trends: () => getMonthlyTrends(db, f),
      critical: () => getCriticalRfqs(db, f),
      pricing: () => getPricingAnalytics(db, f),
      users: () => getUserPerformance(db, f),
      workload: () => getWorkload(db, f),
      compare: () => getYearComparison(db, f, parseInt(url.searchParams.get('a') || '2025'), parseInt(url.searchParams.get('b') || '2026')),
    };
    const handler = handlers[report];
    if (!handler) return json({error:'Unknown report'}, 400);
    return json(await handler());
  } catch (e: any) { return json({error: e.message}, 500); }
};
