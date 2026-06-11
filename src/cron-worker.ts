// MfgCal Reminder & Notification Cron Worker
// Runs daily: sends email reminders + creates in-app notifications for RFQ due dates

interface Env {
  DB: D1Database;
  BREVO_API_KEY: string;
}

const BREVO_API = 'https://api.brevo.com/v3/smtp/email';
const FROM_EMAIL = 'notifications@mfgcal.com';
const FROM_NAME = 'MfgCal';
const APP_URL = 'https://mfgcal.com';

export default {
  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    // Get all active RFQs with due dates, joined with user settings
    const rfqs = await env.DB.prepare(`
      SELECT r.id, r.rfq_number, r.part_name, r.due_date, r.status, r.customer_id,
             r.user_id, u.name as user_name, u.email as user_email,
             c.company_name as customer_name,
             s.email_rfq_due, s.email_rfq_overdue, s.due_date_reminders, s.overdue_reminders
      FROM rfqs r
      JOIN users u ON r.user_id = u.id
      LEFT JOIN customers c ON r.customer_id = c.id
      LEFT JOIN user_settings s ON r.user_id = s.user_id
      WHERE r.due_date IS NOT NULL AND r.status NOT IN ('won','lost','expired')
    `).all<any>();

    const nowIST = new Date(Date.now() + 5.5 * 3600000);
    const today = nowIST.toISOString().split('T')[0];
    const tomorrow = new Date(nowIST.getTime() + 86400000).toISOString().split('T')[0];
    const in3days = new Date(nowIST.getTime() + 3 * 86400000).toISOString().split('T')[0];

    for (const rfq of rfqs.results) {
      const dueDate = rfq.due_date;
      let type: string | null = null;
      let title = '';
      let message = '';

      if (dueDate === in3days) {
        type = 'due_3days';
        title = 'RFQ Due in 3 Days';
        message = `${rfq.rfq_number}${rfq.part_name ? ` — ${rfq.part_name}` : ''} is due in 3 days.`;
      } else if (dueDate === tomorrow) {
        type = 'due_tomorrow';
        title = 'RFQ Due Tomorrow';
        message = `${rfq.rfq_number}${rfq.part_name ? ` — ${rfq.part_name}` : ''} is due tomorrow.`;
      } else if (dueDate === today) {
        type = 'due_today';
        title = 'RFQ Due Today';
        message = `${rfq.rfq_number}${rfq.part_name ? ` — ${rfq.part_name}` : ''} is due today.`;
      } else if (dueDate < today) {
        const overdueDays = Math.floor((Date.now() - new Date(dueDate).getTime()) / 86400000);
        type = 'overdue';
        title = 'RFQ Overdue';
        message = `${rfq.rfq_number}${rfq.part_name ? ` — ${rfq.part_name}` : ''} is overdue by ${overdueDays} day${overdueDays !== 1 ? 's' : ''}.`;
      }

      if (!type) continue;

      // Check if we already sent this notification today (avoid duplicates)
      const existing = await env.DB.prepare(
        "SELECT id FROM notifications WHERE user_id = ? AND rfq_id = ? AND type = ? AND created_at >= date('now')"
      ).bind(rfq.user_id, rfq.id, type).first();
      if (existing) continue;

      const link = `/workspace/rfqs/${rfq.id}`;
      const notifId = crypto.randomUUID();

      // Create in-app notification (respect due_date_reminders / overdue_reminders settings)
      const shouldNotify = type === 'overdue'
        ? (rfq.overdue_reminders ?? 1)
        : (rfq.due_date_reminders ?? 1);

      if (shouldNotify) {
        await env.DB.prepare(
          "INSERT INTO notifications (id, user_id, rfq_id, type, title, message, link) VALUES (?, ?, ?, ?, ?, ?, ?)"
        ).bind(notifId, rfq.user_id, rfq.id, type, title, message, link).run();
      }

      // Send email (respect email settings)
      const shouldEmail = type === 'overdue'
        ? (rfq.email_rfq_overdue ?? 1)
        : (rfq.email_rfq_due ?? 1);

      if (shouldEmail && env.BREVO_API_KEY) {
        const html = buildReminderEmail({
          userName: rfq.user_name,
          title,
          rfqNumber: rfq.rfq_number,
          customerName: rfq.customer_name || '—',
          partName: rfq.part_name || '—',
          dueDate: rfq.due_date,
          status: rfq.status,
          link: `${APP_URL}${link}`,
        });

        const emailRes = await fetch(BREVO_API, {
          method: 'POST',
          headers: { 'api-key': env.BREVO_API_KEY.trim(), 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sender: { name: FROM_NAME, email: FROM_EMAIL },
            to: [{ email: rfq.user_email }],
            subject: `${title}: ${rfq.rfq_number}`,
            htmlContent: html,
          }),
        });
        const emailData = await emailRes.json() as { messageId?: string; message?: string };

        const emailStatus = emailRes.ok ? 'reminder_sent' : 'reminder_failed';
        const desc = emailRes.ok
          ? `Reminder Sent: ${title}`
          : `Reminder Failed: ${title} — ${emailData.message || emailRes.status}`;
        await env.DB.prepare(
          "INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, ?, 'rfq', ?, ?)"
        ).bind(crypto.randomUUID(), rfq.user_id, emailStatus, rfq.id, desc).run();
      }
    }
  },
} satisfies ExportedHandler<Env>;

function buildReminderEmail(d: { userName: string; title: string; rfqNumber: string; customerName: string; partName: string; dueDate: string; status: string; link: string }) {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const isOverdue = d.title.includes('Overdue');
  const color = isOverdue ? '#ef4444' : d.title.includes('Today') ? '#eab308' : '#6366f1';
  return `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f4f4f5;color:#18181b">
<div style="max-width:600px;margin:0 auto;padding:32px 16px">
  <div style="background:#fff;border-radius:12px;border:1px solid #e4e4e7;padding:32px">
    <div style="background:${color}10;border:1px solid ${color}30;border-radius:8px;padding:12px 16px;margin-bottom:24px">
      <p style="margin:0;font-size:14px;font-weight:600;color:${color}">${esc(d.title)}</p>
    </div>
    <p style="font-size:14px;color:#71717a;margin:0 0 20px">Hi ${esc(d.userName)},</p>
    <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:24px">
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:35%">RFQ Number</td><td style="padding:10px 0;font-weight:500">${esc(d.rfqNumber)}</td></tr>
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Customer</td><td style="padding:10px 0">${esc(d.customerName)}</td></tr>
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Part / Assembly</td><td style="padding:10px 0">${esc(d.partName)}</td></tr>
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Due Date</td><td style="padding:10px 0;font-weight:500;color:${color}">${new Date(d.dueDate).toLocaleDateString('en-IN')}</td></tr>
      <tr><td style="padding:10px 0;color:#71717a">Status</td><td style="padding:10px 0;text-transform:capitalize">${esc(d.status.replace('_', ' '))}</td></tr>
    </table>
    <a href="${esc(d.link)}" style="display:inline-block;padding:12px 24px;background:#6366f1;color:#fff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:500">View RFQ →</a>
  </div>
  <p style="text-align:center;font-size:12px;color:#a1a1aa;margin:16px 0 0">Sent by <a href="https://mfgcal.com" style="color:#6366f1;text-decoration:none">MfgCal</a></p>
</div></body></html>`;
}
