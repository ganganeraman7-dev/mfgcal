import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { getProjectExpandedDetail, getProjectTasksPaginated } from '../../../lib/reporting/project-status-service';
import { can, resolveAccessType } from '../../../lib/rbac';

const json = (d: any, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'Content-Type': 'application/json' } });

export const GET: APIRoute = async ({ locals, url }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);

  const accessType = resolveAccessType(user) as any;
  if (!can(accessType, 'reports', 'view')) {
    return json({ error: 'Forbidden' }, 403);
  }

  const projectId = url.searchParams.get('id');
  if (!projectId) return json({ error: 'Missing project id' }, 400);

  const db = env.DB;

  // Task pagination endpoint: ?id=xxx&tasks_page=2&tasks_page_size=50
  const tasksPage = parseInt(url.searchParams.get('tasks_page') || '0', 10);
  if (tasksPage > 0) {
    const tasksPageSize = parseInt(url.searchParams.get('tasks_page_size') || '50', 10);
    try {
      const result = await getProjectTasksPaginated(db, user.company_id, projectId, tasksPage, tasksPageSize);
      return json(result);
    } catch (e: any) {
      return json({ error: e.message || 'Failed to load tasks' }, 500);
    }
  }

  // Full project detail (initial load with first page of tasks)
  try {
    const detail = await getProjectExpandedDetail(db, user.company_id, projectId);
    // Include task pagination metadata
    const taskTotal = detail.tasks.length;
    return json({
      ...detail,
      tasks_pagination: {
        total: taskTotal,
        page: 1,
        page_size: taskTotal, // Initial load returns all tasks from getProjectExpandedDetail
        total_pages: 1,
        has_more: false,
      },
    });
  } catch (e: any) {
    console.error('[Project Status Detail API Error]', e);
    return json({ error: e.message || 'Failed to load project details' }, 500);
  }
};
