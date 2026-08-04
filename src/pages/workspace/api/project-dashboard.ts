/**
 * Project Dashboard — REST API Endpoint
 *
 * Phase 7.5: Dashboard & Reporting
 *
 * Endpoints:
 *   GET ?id=<projectId>                       — Full dashboard data
 *   GET ?id=<projectId>&section=department_metrics — Department metrics only
 *   GET ?id=<projectId>&section=attention      — Attention items only
 *   GET ?id=<projectId>&section=progress_trend — Progress trend only
 *   GET ?id=<projectId>&section=velocity       — Velocity metrics only
 *
 * All operations scoped by company_id.
 * Requires 'projects' view permission.
 */
import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import {
  getProjectDashboard,
  getDepartmentMetrics,
  getAttentionItems,
  getProgressTrend,
  getVelocityMetrics,
} from '../../../lib/project-instance/project-dashboard-service';

const json = (data: any, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

export const GET: APIRoute = async ({ locals, url }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);
  const can = locals.can;
  if (!can('projects', 'view')) return json({ error: 'Forbidden' }, 403);

  const db = env.DB;
  const companyId = user.company_id;
  const projectId = url.searchParams.get('id');
  if (!projectId) return json({ success: false, error: 'Missing required parameter: id' }, 400);

  const section = url.searchParams.get('section');

  // Section-specific for partial refresh
  if (section === 'department_metrics') {
    const result = await getDepartmentMetrics(db, companyId, projectId);
    if (!result.success) return json({ success: false, error: result.error }, 404);
    return json({ success: true, data: result.data });
  }
  if (section === 'attention') {
    const result = await getAttentionItems(db, companyId, projectId);
    if (!result.success) return json({ success: false, error: result.error }, 404);
    return json({ success: true, data: result.data });
  }
  if (section === 'progress_trend') {
    const result = await getProgressTrend(db, companyId, projectId);
    if (!result.success) return json({ success: false, error: result.error }, 404);
    return json({ success: true, data: result.data });
  }
  if (section === 'velocity') {
    const result = await getVelocityMetrics(db, companyId, projectId);
    if (!result.success) return json({ success: false, error: result.error }, 404);
    return json({ success: true, data: result.data });
  }

  // Full dashboard
  const result = await getProjectDashboard(db, companyId, projectId);
  if (!result.success) return json({ success: false, error: result.error }, 404);
  return json({ success: true, data: result.data });
};
