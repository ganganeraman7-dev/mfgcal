/**
 * API endpoint for My Work Queue data.
 * Returns JSON queue items for incremental refresh (avoiding full page reload).
 */
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { resolveAccessType } from '../../../lib/rbac';
import { loadWorkQueue, getDepartmentDisplayLabel, type QueueItem } from '../../../lib/work-queue';
import { getTemplateSteps } from '../../../lib/workflow/template-service';

export const GET: APIRoute = async ({ locals }) => {
  const user = locals.user;
  if (!user || !user.company_id) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { 'Content-Type': 'application/json' } });
  }

  const db = env.DB;
  const accessType = resolveAccessType(user);
  const templateSteps = await getTemplateSteps(db, user.company_id);
  const deptLabel = await getDepartmentDisplayLabel(db, user.company_id, accessType, templateSteps);
  const items = await loadWorkQueue(db, user, templateSteps);
  const overdueCount = items.filter(i => i.sla === 'Overdue' || i.sla === 'Critical').length;

  return new Response(JSON.stringify({
    items,
    overdueCount,
    deptLabel,
    totalCount: items.length,
  }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store, no-cache, must-revalidate, private',
    },
  });
};
