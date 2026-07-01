import { env } from 'cloudflare:workers';
export const prerender = false;

import type { APIRoute } from 'astro';

export const GET: APIRoute = async ({ locals, url }) => {
  const user = locals.user;
  if (!user) return new Response('Unauthorized', { status: 401 });

  const db: D1Database = (locals as any).runtime.env.DB;
  const unread = await db.prepare("SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND is_read = 0").bind(user.id).first<{c:number}>();
  const notifications = await db.prepare("SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 20").bind(user.id).all<any>();

  console.info('[Notifications GET]', JSON.stringify({
    userId: user.id,
    unreadCount: unread?.c || 0,
    totalFetched: (notifications.results || []).length,
  }));

  return new Response(JSON.stringify({ unread_count: unread?.c || 0, notifications: notifications.results }), {
    headers: { 'Content-Type': 'application/json' },
  });
};

export const POST: APIRoute = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return new Response('Unauthorized', { status: 401 });

  const db = (locals as any).runtime.env.DB;
  const body = await request.json() as { action: string; id?: string };

  if (body.action === 'mark_read' && body.id) {
    await db.prepare("UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?").bind(body.id, user.id).run();
  } else if (body.action === 'mark_all_read') {
    await db.prepare("UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0").bind(user.id).run();
  }

  return new Response(JSON.stringify({ ok: true }), { headers: { 'Content-Type': 'application/json' } });
};
