import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { seedDemoWorkspace, resetDemoWorkspace } from '../../../lib/demo/generator';

const json = (d: any, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'Content-Type': 'application/json' } });

export const POST: APIRoute = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return json({error:'Unauthorized'}, 401);
  if (user.role !== 'admin' && user.role !== 'owner' && user.role !== 'super_admin') return json({error:'Admin only'}, 403);
  const db = env.DB;
  const body = await request.json().catch(() => ({})) as any;
  try {
    const result = body.reset ? await resetDemoWorkspace(db) : await seedDemoWorkspace(db);
    return json({ success: true, ...result });
  } catch (e: any) { return json({error: e.message}, 500); }
};
