import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';

export const POST: APIRoute = async ({ locals }) => {
  const user = (locals as any).user;
  const db = (locals as any).runtime.env.DB;
  if (!user) return new Response('', { status: 401 });
  await db.prepare("UPDATE users SET onboarding_completed = 1 WHERE id = ?").bind(user.id).run();
  return new Response(JSON.stringify({ ok: true }), { headers: { 'Content-Type': 'application/json' } });
};
