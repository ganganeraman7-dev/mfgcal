import { env } from 'cloudflare:workers';
/**
 * Reminder & Escalation Cron Worker
 * Runs daily: processes reminders, overdue checks, escalations, email queue.
 */

import { REMINDER_SCHEDULE, ESCALATION_MATRIX } from './types';
import type { Recipient } from './types';
import { dispatch } from './service';
import { sendEmail } from '../email';

interface Env { DB: D1Database; BREVO_API_KEY: string }

// ============================================================
// MAIN CRON HANDLER
// ============================================================

export async function processNotificationCron(env: Env): Promise<{ reminders: number; escalations: number; emails_sent: number; emails_failed: number }> {
  const db = env.DB;
  let reminders = 0;
  let escalations = 0;

  // 1. Reminders (upcoming due dates)
  reminders = await processReminders(db, env);

  // 2. Escalations (overdue tasks)
  escalations = await processEscalations(db, env);

  // 3. RFQ-level overdue check
  await processRfqOverdue(db, env);

  // 4. Process email queue
  const emailResult = await processEmailQueue(db, env.BREVO_API_KEY);

  // 5. Update RFQ age
  // rfq_age_days is now calculated dynamically - no column update needed

  return { reminders, escalations, ...emailResult };
}

// ============================================================
// REMINDERS (7, 3, 1, 0 days before due)
// ============================================================

async function processReminders(db: D1Database, env: Env): Promise<number> {
  let count = 0;
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);

  for (const schedule of REMINDER_SCHEDULE) {
    const dateExpr = schedule.days_before === 0
      ? `date('now','+5 hours','+30 minutes')`
      : `date('now','+5 hours','+30 minutes', '+${schedule.days_before} days')`;

    const tasks = await db.prepare(`
      SELECT dt.id, dt.company_id, dt.rfq_id, dt.assigned_to, dt.target_date, dt.department_id,
             u.email, u.first_name || ' ' || u.last_name as name,
             r.internal_rfq_number, c.customer_name, d.department_name
      FROM rfq_department_tasks dt
      JOIN users u ON dt.assigned_to = u.id
      JOIN rfqs r ON dt.rfq_id = r.id
      JOIN customers cu ON r.customer_id = cu.id
      JOIN departments d ON dt.department_id = d.id
      LEFT JOIN customers c ON r.customer_id = c.id
      WHERE dt.status NOT IN ('completed', 'rejected', 'revision_pending')
      AND dt.target_date = ${dateExpr}
    `).all<any>();

    for (const task of tasks.results || []) {
      await dispatch(db, env, {
        type: 'overdue_warning',
        company_id: task.company_id,
        rfq_id: task.rfq_id,
        recipients: [{ user_id: task.assigned_to, email: task.email, name: task.name }],
        vars: {
          rfq_number: task.internal_rfq_number,
          customer_name: task.customer_name || '',
          department: task.department_name,
          target_date: task.target_date,
          overdue_days: String(schedule.days_before === 0 ? 'Due Today' : `${schedule.days_before} days remaining`),
          rfq_link: `https://mfgcal.com/workspace/rfqs/${task.rfq_id}/`,
        },
        triggered_by: 'system',
      });
      count++;
    }
  }
  return count;
}

// ============================================================
// ESCALATIONS (1, 3, 5, 7, 10 days overdue)
// ============================================================

async function processEscalations(db: D1Database, env: Env): Promise<number> {
  let count = 0;

  const overdueTasks = await db.prepare(`
    SELECT dt.id, dt.company_id, dt.rfq_id, dt.assigned_to, dt.assigned_by, dt.target_date, dt.department_id,
           u.email as user_email, u.first_name || ' ' || u.last_name as user_name,
           r.internal_rfq_number, d.department_code, d.department_name
    FROM rfq_department_tasks dt
    JOIN users u ON dt.assigned_to = u.id
    JOIN rfqs r ON dt.rfq_id = r.id
    JOIN departments d ON dt.department_id = d.id
    WHERE dt.status NOT IN ('completed', 'rejected', 'revision_pending')
    AND dt.target_date < date('now','+5 hours','+30 minutes')
  `).all<any>();

  for (const task of overdueTasks.results || []) {
    const istNow = new Date(Date.now() + 5.5 * 3600_000);
    const overdueDays = Math.floor((istNow.getTime() - new Date(task.target_date + 'T00:00:00+05:30').getTime()) / 86400000);

    // Find highest matching escalation level
    let matchedLevel: typeof ESCALATION_MATRIX[number] = ESCALATION_MATRIX[0];
    for (const level of ESCALATION_MATRIX) {
      if (overdueDays >= level.overdue_days) matchedLevel = level;
    }

    // Only escalate at exact thresholds (avoid daily spam)
    const isExactMatch = ESCALATION_MATRIX.some(l => l.overdue_days === overdueDays);
    if (!isExactMatch) continue;

    // Mark overdue
    await db.prepare(`UPDATE rfq_department_tasks SET status = 'overdue', updated_at = datetime('now') WHERE id = ? AND status NOT IN ('completed','rejected','revision_pending')`).bind(task.id).run();

    // Resolve recipients based on escalation targets
    const recipients: Recipient[] = [];
    for (const target of matchedLevel.targets) {
      if (target === 'assigned_user') {
        recipients.push({ user_id: task.assigned_to, email: task.user_email, name: task.user_name });
      } else if (target === 'department_head') {
        const head = await db.prepare(`SELECT u.id as user_id, u.email, u.first_name || ' ' || u.last_name as name FROM users u WHERE u.department_id = ? AND u.is_active = 1 ORDER BY u.created_at LIMIT 1`).bind(task.department_id).first<Recipient>();
        if (head) recipients.push(head);
      } else if (target === 'product_development') {
        const devs = await db.prepare(`SELECT u.id as user_id, u.email, u.first_name || ' ' || u.last_name as name FROM users u JOIN departments d ON u.department_id = d.id WHERE d.department_code = 'PD' AND u.company_id = ? AND u.is_active = 1`).bind(task.company_id).all<Recipient>();
        recipients.push(...(devs.results || []));
      } else if (target === 'business_development') {
        const bds = await db.prepare(`SELECT u.id as user_id, u.email, u.first_name || ' ' || u.last_name as name FROM users u JOIN departments d ON u.department_id = d.id WHERE d.department_code = 'BD' AND u.company_id = ? AND u.is_active = 1`).bind(task.company_id).all<Recipient>();
        recipients.push(...(bds.results || []));
      } else if (target === 'management') {
        const mgmt = await db.prepare(`SELECT u.id as user_id, u.email, u.first_name || ' ' || u.last_name as name FROM users u JOIN departments d ON u.department_id = d.id WHERE d.department_code = 'MGMT' AND u.company_id = ? AND u.is_active = 1`).bind(task.company_id).all<Recipient>();
        recipients.push(...(mgmt.results || []));
      }
    }

    // Dedup
    const seen = new Set<string>();
    const uniqueRecipients = recipients.filter(r => { if (seen.has(r.user_id)) return false; seen.add(r.user_id); return true; });

    await dispatch(db, env, {
      type: 'escalation_notice',
      company_id: task.company_id,
      rfq_id: task.rfq_id,
      recipients: uniqueRecipients,
      vars: {
        rfq_number: task.internal_rfq_number,
        department: task.department_name,
        assigned_user: task.user_name,
        target_date: task.target_date,
        overdue_days: String(overdueDays),
        escalation_level: String(matchedLevel.level),
        rfq_link: `https://mfgcal.com/workspace/rfqs/${task.rfq_id}/`,
      },
      triggered_by: 'system',
    });
    count++;
  }
  return count;
}

// ============================================================
// RFQ-LEVEL OVERDUE (quote_due_date passed)
// ============================================================

async function processRfqOverdue(db: D1Database, env: Env): Promise<void> {
  const overdueRfqs = await db.prepare(`
    SELECT r.id, r.company_id, r.internal_rfq_number, r.rfq_owner_id, r.quote_due_date,
           u.email, u.first_name || ' ' || u.last_name as name, c.customer_name
    FROM rfqs r JOIN users u ON r.rfq_owner_id = u.id LEFT JOIN customers c ON r.customer_id = c.id
    WHERE r.quote_due_date = date('now','+5 hours','+30 minutes', '-1 day')
    AND r.status NOT IN ('won','lost','cancelled','quote_submitted')
  `).all<any>();

  for (const rfq of overdueRfqs.results || []) {
    await dispatch(db, env, {
      type: 'overdue_warning',
      company_id: rfq.company_id,
      rfq_id: rfq.id,
      recipients: [{ user_id: rfq.rfq_owner_id, email: rfq.email, name: rfq.name }],
      vars: { rfq_number: rfq.internal_rfq_number, customer_name: rfq.customer_name || '', due_date: rfq.quote_due_date, rfq_link: `https://mfgcal.com/workspace/rfqs/${rfq.id}/` },
      triggered_by: 'system',
    });
  }
}

// ============================================================
// EMAIL QUEUE PROCESSOR (with retry)
// ============================================================

async function processEmailQueue(db: D1Database, apiKey: string): Promise<{ emails_sent: number; emails_failed: number }> {
  let sent = 0, failed = 0;

  const pending = await db.prepare(
    `SELECT id, recipient_email, subject, body_html, retry_count FROM email_queue WHERE status IN ('pending', 'retrying') ORDER BY created_at LIMIT 50`
  ).all<{ id: string; recipient_email: string; subject: string; body_html: string; retry_count: number }>();

  for (const email of pending.results || []) {
    const result = await sendEmail(apiKey, { to: email.recipient_email, subject: email.subject, html: email.body_html });

    if (result.success) {
      await db.prepare(`UPDATE email_queue SET status = 'sent', sent_at = datetime('now') WHERE id = ?`).bind(email.id).run();
      sent++;
    } else {
      const newRetry = email.retry_count + 1;
      const newStatus = newRetry >= 3 ? 'failed' : 'retrying';
      await db.prepare(`UPDATE email_queue SET status = ?, retry_count = ? WHERE id = ?`).bind(newStatus, newRetry, email.id).run();
      failed++;
    }
  }
  return { emails_sent: sent, emails_failed: failed };
}
