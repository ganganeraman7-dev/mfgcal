import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { getSubscriptionInfo, upgradePlan } from '../../../lib/subscription/engine';

const json = (d: any, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'Content-Type': 'application/json' } });

export const GET: APIRoute = async ({ locals }) => {
  const user = locals.user;
  if (!user) return json({error:'Unauthorized'}, 401);
  if (!user.company_id) return json({error:'No workspace'}, 403);
  try {
    const info = await getSubscriptionInfo(env.DB, user.company_id);
    return json(info || {error:'No subscription'});
  } catch (e: any) { return json({error: e.message}, 500); }
};

export const POST: APIRoute = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return json({error:'Unauthorized'}, 401);
  if (!user.company_id) return json({error:'No workspace'}, 403);
  if (user.role !== 'admin' && user.role !== 'owner') return json({error:'Admin only'}, 403);
  const body = await request.json() as any;
  try {
    const result = await upgradePlan(env.DB, user.company_id, body.plan_id, body.billing_cycle);
    return json(result, result.success ? 200 : 400);
  } catch (e: any) { return json({error: e.message}, 500); }
};
