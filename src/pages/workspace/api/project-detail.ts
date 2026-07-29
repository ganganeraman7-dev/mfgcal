/**
 * Project Detail — REST API Endpoint
 *
 * Phase 7.1: Project Detail Workspace Foundation
 *
 * Endpoints:
 *   GET ?id=<projectId>                — Full project detail (KPI, progress, milestones, schedule variance)
 *   GET ?id=<projectId>&section=kpi    — KPI summary only
 *   GET ?id=<projectId>&section=progress — Progress summary only
 *   GET ?id=<projectId>&section=variance — Schedule variance only
 *   GET ?id=<projectId>&section=milestones — Milestone overview only
 *
 * All operations scoped by company_id.
 * Requires 'projects' view permission.
 */
import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import {
  getProjectDetail,
  calculateProjectKpis,
  calculateScheduleVariance,
  calculateProgressSummary,
  getMilestoneOverview,
} from '../../../lib/project-instance/project-execution-service';

const json = (data: any, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

// ─── GET: Project detail with all Phase 7.1 data ──────────────────────────────

export const GET: APIRoute = async ({ locals, url }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);

  // Permission check: any user with 'projects' view access
  const can = locals.can;
  if (!can('projects', 'view')) {
    return json({ error: 'Forbidden. Insufficient permissions.' }, 403);
  }

  const db = env.DB;
  const companyId = user.company_id;

  const projectId = url.searchParams.get('id');
  if (!projectId) {
    return json({ success: false, error: 'Missing required parameter: id' }, 400);
  }

  const section = url.searchParams.get('section');

  // Section-specific requests (for partial refreshes)
  if (section === 'kpi') {
    const result = await calculateProjectKpis(db, companyId, projectId);
    if (!result.success) return json({ success: false, error: result.error }, 404);
    return json({ success: true, data: result.data });
  }

  if (section === 'progress') {
    const result = await calculateProgressSummary(db, companyId, projectId);
    if (!result.success) return json({ success: false, error: result.error }, 404);
    return json({ success: true, data: result.data });
  }

  if (section === 'variance') {
    const result = await calculateScheduleVariance(db, companyId, projectId);
    if (!result.success) return json({ success: false, error: result.error }, 404);
    return json({ success: true, data: result.data });
  }

  if (section === 'milestones') {
    const result = await getMilestoneOverview(db, companyId, projectId);
    if (!result.success) return json({ success: false, error: result.error }, 404);
    return json({ success: true, data: result.data });
  }

  // Full project detail (default)
  const result = await getProjectDetail(db, companyId, projectId);
  if (!result.success) {
    return json({ success: false, error: result.error }, 404);
  }

  return json({ success: true, data: result.data });
};
