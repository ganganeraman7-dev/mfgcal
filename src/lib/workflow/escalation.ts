/**
 * SLA & Escalation Engine
 * Calculates age, overdue status, and triggers escalation notifications.
 * Designed to run as a Cloudflare Cron Worker.
 */

import type { TaskStatus } from './types';

// ============================================================
// SLA CALCULATION
// ============================================================

export interface SlaMetrics {
  task_age_days: number;
  rfq_age_days: number;
  overdue_days: number;
  completion_time_days: number | null;
  department_delay_days: number;
  is_overdue: boolean;
}

export function calculateSla(assigned_date: string, target_date: string, actual_completion_date: string | null): SlaMetrics {
  const now = new Date();
  const assigned = new Date(assigned_date);
  const target = new Date(target_date);
  const completed = actual_completion_date ? new Date(actual_completion_date) : null;

  const task_age_days = Math.floor((now.getTime() - assigned.getTime()) / 86400000);
  const rfq_age_days = task_age_days; // caller provides rfq-level age separately
  const is_overdue = !completed && now > target;
  const overdue_days = is_overdue ? Math.floor((now.getTime() - target.getTime()) / 86400000) : 0;
  const completion_time_days = completed ? Math.floor((completed.getTime() - assigned.getTime()) / 86400000) : null;
  const department_delay_days = completed && completed > target ? Math.floor((completed.getTime() - target.getTime()) / 86400000) : 0;

  return { task_age_days, rfq_age_days, overdue_days, completion_time_days, department_delay_days, is_overdue };
}

// ============================================================
// ESCALATION LEVELS
// ============================================================

export const ESCALATION_RULES = [
  { overdue_days: 1, action: 'email_assigned_user', label: 'Day 1: Notify assigned user' },
  { overdue_days: 3, action: 'email_department_head', label: 'Day 3: Notify department head' },
  { overdue_days: 5, action: 'email_management', label: 'Day 5: Notify management' },
  { overdue_days: 7, action: 'critical_escalation', label: 'Day 7: Critical escalation' },
] as const;

export type EscalationAction = typeof ESCALATION_RULES[number]['action'];

export function getEscalationLevel(overdue_days: number): typeof ESCALATION_RULES[number] | null {
  // Return the highest matching escalation level
  let matched: typeof ESCALATION_RULES[number] | null = null;
  for (const rule of ESCALATION_RULES) {
    if (overdue_days >= rule.overdue_days) matched = rule;
  }
  return matched;
}

// ============================================================
// CRON: OVERDUE CHECK & ESCALATION
// ============================================================

export async function processOverdueTasksAndEscalate(db: D1Database, env: { BREVO_API_KEY: string }): Promise<{ processed: number; escalated: number }> {
  // 1. Mark overdue tasks
  const overdueTasks = await db.prepare(`
    SELECT dt.id, dt.company_id, dt.rfq_id, dt.assigned_to, dt.assigned_by, dt.target_date, dt.status, dt.department_id,
           u.email as assigned_email, u.first_name as assigned_name,
           r.internal_rfq_number
    FROM rfq_department_tasks dt
    JOIN users u ON dt.assigned_to = u.id
    JOIN rfqs r ON dt.rfq_id = r.id
    WHERE dt.status NOT IN ('completed', 'rejected', 'revision_pending')
    AND dt.target_date < datetime('now')
  `).all<any>();

  let processed = 0;
  let escalated = 0;

  for (const task of overdueTasks.results || []) {
    const overdueDays = Math.floor((Date.now() - new Date(task.target_date).getTime()) / 86400000);
    const level = getEscalationLevel(overdueDays);
    if (!level) continue;

    processed++;

    // Update status to overdue if not already
    if (task.status !== 'overdue') {
      await db.prepare(`UPDATE rfq_department_tasks SET status = 'overdue', updated_at = datetime('now') WHERE id = ?`).bind(task.id).run();
    }

    // Create escalation notification based on level
    const notifId = crypto.randomUUID();
    const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);

    if (level.action === 'email_assigned_user') {
      await db.prepare(
        `INSERT INTO notifications (id, company_id, user_id, rfq_id, notification_type, title, message, created_at) VALUES (?, ?, ?, ?, 'task_overdue', ?, ?, ?)`
      ).bind(notifId, task.company_id, task.assigned_to, task.rfq_id, `Task Overdue (Day ${overdueDays})`, `Your task for ${task.internal_rfq_number} is ${overdueDays} day(s) overdue.`, ts).run();
      await queueEscalationEmail(db, task.company_id, task.rfq_id, task.assigned_email, `Overdue: ${task.internal_rfq_number}`, ts);
      escalated++;
    }

    if (level.action === 'email_department_head' || level.action === 'email_management' || level.action === 'critical_escalation') {
      // Notify the assigner (department head proxy)
      await db.prepare(
        `INSERT INTO notifications (id, company_id, user_id, rfq_id, notification_type, title, message, created_at) VALUES (?, ?, ?, ?, 'task_overdue', ?, ?, ?)`
      ).bind(crypto.randomUUID(), task.company_id, task.assigned_by, task.rfq_id, `Escalation: Task Overdue (Day ${overdueDays})`, `Task for ${task.internal_rfq_number} is ${overdueDays} days overdue. Assigned to: ${task.assigned_name}.`, ts).run();
      escalated++;

      // Notify backup owner from project_team_mappings
      try {
        const rfqProject = await db.prepare(`SELECT project_id FROM rfqs WHERE id = ?`).bind(task.rfq_id).first<{ project_id: string | null }>();
        if (rfqProject?.project_id) {
          const backup = await db.prepare(
            `SELECT ptm.backup_owner_id, u.email FROM project_team_mappings ptm JOIN users u ON ptm.backup_owner_id = u.id WHERE ptm.project_id = ? AND ptm.department_id = ? AND ptm.backup_owner_id IS NOT NULL`
          ).bind(rfqProject.project_id, task.department_id).first<{ backup_owner_id: string; email: string }>();
          if (backup && backup.backup_owner_id !== task.assigned_to) {
            await db.prepare(
              `INSERT INTO notifications (id, company_id, user_id, rfq_id, notification_type, title, message, created_at) VALUES (?, ?, ?, ?, 'task_overdue', ?, ?, ?)`
            ).bind(crypto.randomUUID(), task.company_id, backup.backup_owner_id, task.rfq_id, `Backup Escalation: Task Overdue (Day ${overdueDays})`, `Task for ${task.internal_rfq_number} is ${overdueDays} days overdue. You are the backup owner.`, ts).run();
            await queueEscalationEmail(db, task.company_id, task.rfq_id, backup.email, `Backup: ${task.internal_rfq_number} overdue ${overdueDays} days`, ts);
            escalated++;
          }
        }
      } catch {}
    }

    if (level.action === 'email_management' || level.action === 'critical_escalation') {
      // Notify management users
      const mgmtUsers = await db.prepare(
        `SELECT u.id, u.email FROM users u JOIN departments d ON u.department_id = d.id WHERE d.department_code = 'MGMT' AND u.company_id = ? AND u.is_active = 1`
      ).bind(task.company_id).all<{ id: string; email: string }>();
      for (const mu of mgmtUsers.results || []) {
        await db.prepare(
          `INSERT INTO notifications (id, company_id, user_id, rfq_id, notification_type, title, message, created_at) VALUES (?, ?, ?, ?, 'task_overdue', ?, ?, ?)`
        ).bind(crypto.randomUUID(), task.company_id, mu.id, task.rfq_id, `Critical: Task Overdue ${overdueDays} Days`, `RFQ ${task.internal_rfq_number} task overdue by ${overdueDays} days. Immediate attention required.`, ts).run();
        await queueEscalationEmail(db, task.company_id, task.rfq_id, mu.email, `CRITICAL: ${task.internal_rfq_number} overdue ${overdueDays} days`, ts);
        escalated++;
      }
    }
  }

  // rfq_age_days is now calculated dynamically - no column update needed

  return { processed, escalated };
}

async function queueEscalationEmail(db: D1Database, companyId: string, rfqId: string, email: string, subject: string, ts: string) {
  await db.prepare(
    `INSERT INTO email_queue (id, company_id, rfq_id, recipient_email, email_type, subject, status, created_at) VALUES (?, ?, ?, ?, 'escalation', ?, 'pending', ?)`
  ).bind(crypto.randomUUID(), companyId, rfqId, email, subject, ts).run();
}

// ============================================================
// CRON: RFQ OVERDUE CHECK (quote_due_date passed)
// ============================================================

export async function processOverdueRfqs(db: D1Database): Promise<number> {
  const overdueRfqs = await db.prepare(`
    SELECT r.id, r.company_id, r.internal_rfq_number, r.rfq_owner_id, r.assigned_development_user_id,
           u.email as owner_email
    FROM rfqs r
    JOIN users u ON r.rfq_owner_id = u.id
    WHERE r.quote_due_date < datetime('now')
    AND r.current_status NOT IN ('won', 'lost', 'hold', 'cancelled', 'quote_submitted')
  `).all<any>();

  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
  let count = 0;

  for (const rfq of overdueRfqs.results || []) {
    await db.prepare(
      `INSERT INTO notifications (id, company_id, user_id, rfq_id, notification_type, title, message, created_at) VALUES (?, ?, ?, ?, 'rfq_overdue', 'RFQ Overdue', ?, ?)`
    ).bind(crypto.randomUUID(), rfq.company_id, rfq.rfq_owner_id, rfq.id, `RFQ ${rfq.internal_rfq_number} has passed its quote due date.`, ts).run();
    await queueEscalationEmail(db, rfq.company_id, rfq.id, rfq.owner_email, `RFQ Overdue: ${rfq.internal_rfq_number}`, ts);
    count++;
  }

  return count;
}
