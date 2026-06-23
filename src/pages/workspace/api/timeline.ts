export const prerender = false;
import type { APIRoute } from 'astro';
import { calculateTimeline, recalculateFromOverride } from '../../../lib/workflow/timeline';
import type { TemplateStep } from '../../../lib/workflow/timeline';

const json = (d: any, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'Content-Type': 'application/json' } });

export const POST: APIRoute = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  const db = locals.runtime.env.DB;
  const body = await request.json() as any;
  const { action } = body;

  if (action === 'calculate') {
    const { template_id, submission_date } = body;
    if (!template_id || !submission_date) return json({ error: 'template_id and submission_date required' }, 400);
    const rows = await db.prepare(
      `SELECT department_id, department_name, sequence, duration_days, is_parallel, parallel_group FROM workflow_template_steps WHERE template_id = ? ORDER BY sequence`
    ).bind(template_id).all<any>();
    if (!rows.results.length) return json({ error: 'Template has no steps' }, 404);
    const steps: TemplateStep[] = rows.results.map((r: any) => ({
      department_id: r.department_id,
      department_name: r.department_name,
      sequence: r.sequence,
      duration_days: r.duration_days || 0,
      is_parallel: r.is_parallel === 1,
      parallel_group: r.parallel_group,
    }));
    const timeline = calculateTimeline(steps, submission_date);
    return json({ timeline });
  }

  if (action === 'recalculate') {
    const { steps, changed_index, new_date } = body;
    if (!steps || changed_index == null || !new_date) return json({ error: 'steps, changed_index, new_date required' }, 400);
    const result = recalculateFromOverride(steps, changed_index, new_date);
    return json({ timeline: result });
  }

  if (action === 'get_team') {
    const { customer_id } = body;
    if (!customer_id) return json({ error: 'customer_id required' }, 400);
    try {
      const res = await db.prepare(
        `SELECT ctm.department_name, ctm.user_id, u.first_name || ' ' || u.last_name as user_name FROM customer_team_mappings ctm JOIN users u ON ctm.user_id = u.id WHERE ctm.company_id = ? AND ctm.customer_id = ?`
      ).bind(user.company_id, customer_id).all<any>();
      return json({ team: res.results || [] });
    } catch { return json({ team: [] }); }
  }

  if (action === 'get_users') {
    try {
      const res = await db.prepare(
        `SELECT id, first_name || ' ' || last_name as name FROM users WHERE company_id = ? AND is_active = 1 ORDER BY first_name`
      ).bind(user.company_id).all<any>();
      return json({ users: res.results || [] });
    } catch { return json({ users: [] }); }
  }

  return json({ error: 'Invalid action' }, 400);
};
