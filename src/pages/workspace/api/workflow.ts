import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { transitionRfqStatus, transitionTaskStatus, managementAction, createRevision, recordOutcome } from '../../../lib/workflow/service';
import { getWorkflowRole } from '../../../lib/rbac';

const json = (d: any, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'Content-Type': 'application/json' } });

export const POST: APIRoute = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return json({error:'Unauthorized'}, 401);
  if (!user.company_id) return json({error:'No workspace'}, 403);
  const db = locals.runtime.env.DB;
  const env = { BREVO_API_KEY: locals.runtime.env.BREVO_API_KEY || '' };
  const body = await request.json() as any;
  const { action } = body;
  try {
    const dept = getWorkflowRole(user).toUpperCase() as any;
    if (action === 'transition') {
      const result = await transitionRfqStatus(db, env, body.rfq_id, body.to_status, user.id, dept, user.company_id, body.reason);
      return json(result, result.success ? 200 : 400);
    }
    if (action === 'task_transition') {
      const result = await transitionTaskStatus(db, env, body.task_id, body.to_status, user.id, user.company_id, body);
      return json(result, result.success ? 200 : 400);
    }
    if (action === 'management_action') {
      const result = await managementAction(db, env, body.rfq_id, body.mgmt_action, user.id, user.company_id, body.reason);
      return json(result, result.success ? 200 : 400);
    }
    if (action === 'revision') {
      const result = await createRevision(db, env, body.rfq_id, user.id, dept, user.company_id, body);
      return json(result, result.success ? 200 : 400);
    }
    if (action === 'outcome') {
      const result = await recordOutcome(db, env, body.rfq_id, body.outcome, user.id, user.company_id, body);
      return json(result, result.success ? 200 : 400);
    }
    return json({error:'Invalid action'}, 400);
  } catch (e: any) { return json({error: e.message}, 500); }
};
