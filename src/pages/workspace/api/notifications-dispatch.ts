import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { dispatch } from '../../../lib/notifications/service';
import { processNotificationCron } from '../../../lib/notifications/cron';

export const POST: APIRoute = async ({ locals, request }) => {
  const user = (locals as any).user;
  if (!user) return new Response('Unauthorized', { status: 401 });
  const env = (locals as any).runtime.env;
  const db = env.DB;
  const body = await request.json();
  const { action } = body;

  try {
    let result;
    if (action === 'dispatch') {
      const { type, rfq_id, recipient_id, recipient_email, recipient_name } = body;
      await dispatch(db, { BREVO_API_KEY: env.BREVO_API_KEY }, {
        type,
        company_id: user.company_id,
        rfq_id,
        recipients: [{ user_id: recipient_id, email: recipient_email || '', name: recipient_name || '' }],
        vars: {},
        triggered_by: user.id,
      });
      result = { dispatched: true };
    } else if (action === 'process_cron') {
      result = await processNotificationCron(env);
    } else {
      return new Response(JSON.stringify({ ok: false, error: 'Unknown action' }), { headers: { 'Content-Type': 'application/json' } });
    }
    return new Response(JSON.stringify({ ok: true, ...result }), { headers: { 'Content-Type': 'application/json' } });
  } catch (e: any) {
    return new Response(JSON.stringify({ ok: false, error: e.message }), { headers: { 'Content-Type': 'application/json' } });
  }
};
