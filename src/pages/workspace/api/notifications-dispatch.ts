export const prerender = false;
import type { APIRoute } from 'astro';
import { dispatch } from '../../../lib/notifications/service';
import { processNotificationCron } from '../../../lib/notifications/cron';

export const POST: APIRoute = async ({ locals, request }) => {
  const user = (locals as any).user;
  if (!user) return new Response('Unauthorized', { status: 401 });
  const db = (locals as any).runtime.env.DB;
  const body = await request.json();
  const { action } = body;

  try {
    let result;
    if (action === 'dispatch') {
      const { type, rfq_id, recipient_id, message } = body;
      result = await dispatch(db, { type, rfq_id, recipient_id, message, sender_id: user.id, company_id: user.company_id });
    } else if (action === 'process_cron') {
      result = await processNotificationCron(db, user.company_id);
    } else {
      return new Response(JSON.stringify({ ok: false, error: 'Unknown action' }), { headers: { 'Content-Type': 'application/json' } });
    }
    return new Response(JSON.stringify({ ok: true, ...result }), { headers: { 'Content-Type': 'application/json' } });
  } catch (e: any) {
    return new Response(JSON.stringify({ ok: false, error: e.message }), { headers: { 'Content-Type': 'application/json' } });
  }
};
