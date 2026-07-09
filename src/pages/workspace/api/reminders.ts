import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { resolveAccessType } from '../../../lib/rbac';
import { sendReminder, sendEscalation, checkCooldown, canSendReminder, canEscalate, getReminderHistory, resolveEscalationEmails } from '../../../lib/reminders/service';

const json = (d: any, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'Content-Type': 'application/json' } });

export const POST: APIRoute = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);

  const accessType = resolveAccessType(user);
  const db = env.DB;
  const body = await request.json() as any;
  const { action } = body;

  try {
    if (action === 'send_reminder') {
      if (!canSendReminder(accessType)) {
        return json({ error: 'You do not have permission to send reminders.' }, 403);
      }
      const result = await sendReminder(db, env, {
        rfq_id: body.rfq_id,
        company_id: user.company_id,
        sent_by_user_id: user.id,
        recipient_email: body.recipient_email,
        recipient_user_id: body.recipient_user_id || undefined,
        subject: body.subject || 'RFQ Reminder',
        message: body.message,
      });
      return json(result, result.success ? 200 : 429);
    }

    if (action === 'send_escalation') {
      if (!canEscalate(accessType)) {
        return json({ error: 'You do not have permission to escalate RFQs.' }, 403);
      }
      const result = await sendEscalation(db, env, {
        rfq_id: body.rfq_id,
        company_id: user.company_id,
        sent_by_user_id: user.id,
        targets: body.targets || [],
        reason: body.reason || undefined,
        department_code: body.department_code,
        rfq_number: body.rfq_number,
        manual_email: body.manual_email || undefined,
      });
      return json(result, result.success ? 200 : 429);
    }

    if (action === 'check_cooldown') {
      const result = await checkCooldown(db, body.rfq_id, body.reminder_type || 'reminder');
      return json(result);
    }

    if (action === 'get_history') {
      if (!canSendReminder(accessType)) {
        return json({ error: 'Forbidden' }, 403);
      }
      const history = await getReminderHistory(db, body.rfq_id, user.company_id);
      return json({ history });
    }

    if (action === 'resolve_escalation_emails') {
      if (!canEscalate(accessType)) {
        return json({ error: 'Forbidden' }, 403);
      }
      const emails = await resolveEscalationEmails(db, {
        rfq_id: body.rfq_id,
        company_id: user.company_id,
        department_code: body.department_code,
      });
      return json({ emails });
    }

    return json({ error: 'Invalid action' }, 400);
  } catch (e: any) {
    console.error('[Reminders API]', e?.message || e);
    return json({ error: e.message || 'Internal error' }, 500);
  }
};
