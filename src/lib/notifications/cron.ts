/**
 * Reminder & Escalation Cron Worker
 * Runs every 5 minutes: processes reminders, overdue checks, escalations, email queue.
 *
 * Phase 8.2: Added processProjectActivityReminders with isolated error handling.
 * Phase 8.3: Added processProjectActivityEscalations with isolated error handling.
 * Phase 8.4: Added activity email delivery status sync and recovery.
 * Each job runs in its own try/catch — failure in one job does NOT prevent others.
 */

import { REMINDER_SCHEDULE, ESCALATION_MATRIX } from './types';
import type { Recipient } from './types';
import { dispatch } from './service';
import { sendEmail } from '../email';
import { processProjectActivityReminders } from '../project-instance/activity-reminder-processor';
import type { ActivityReminderProcessingResult } from '../project-instance/activity-reminder-processor';
import { processProjectActivityEscalations } from '../project-instance/activity-escalation-processor';
import type { ActivityEscalationProcessingResult } from '../project-instance/activity-escalation-processor';
import { updateEmailDeliveryStatus, recoverMissingEmailQueueItems } from '../project-instance/activity-email-delivery-service';

// ============================================================
// LEGACY WORKFLOW-STEP SAFETY
//
// When workflow_step_id IS NULL (legacy task), we must determine
// whether the workflow occurrence can be resolved UNAMBIGUOUSLY.
//
// Safe: department appears EXACTLY ONCE in the template → unique mapping
// Ambiguous: department appears MULTIPLE TIMES → SKIP automatic communication
//
// task.id is NOT proof of which repeated workflow-template occurrence
// the task belongs to. It may be used only as runtime record identity/logging.
// ============================================================

interface LegacyStepResolution {
  safe: boolean;
  workflow_step_id?: string;  // resolved step if safe and unique
  reason?: 'ambiguous_workflow_step' | 'no_template';
}

/**
 * Resolve whether a legacy task (workflow_step_id=NULL) can be safely
 * mapped to a unique workflow template step.
 *
 * A legacy NULL workflow_step_id is safe ONLY when there is exactly ONE
 * compatible workflow-template step for that department in the company's
 * active template.
 *
 * If ambiguous (department appears 2+ times in template), returns safe=false
 * with reason 'ambiguous_workflow_step'. Automatic communication must be SKIPPED.
 */
async function resolveLegacyWorkflowStep(
  db: D1Database,
  companyId: string,
  departmentId: string
): Promise<LegacyStepResolution> {
  try {
    // Get the active template for this company
    const template = await db.prepare(
      `SELECT id FROM workflow_templates WHERE company_id = ? AND is_default = 1 LIMIT 1`
    ).bind(companyId).first<{ id: string }>();

    if (!template) {
      // No template configured — cannot verify safety
      return { safe: false, reason: 'no_template' };
    }

    // Count how many times this department appears in the template
    const steps = await db.prepare(
      `SELECT id FROM workflow_template_steps WHERE template_id = ? AND department_id = ?`
    ).bind(template.id, departmentId).all<{ id: string }>();

    const matchCount = steps.results?.length || 0;

    if (matchCount === 1) {
      // SAFE: exactly one occurrence — unambiguous mapping
      return { safe: true, workflow_step_id: steps.results![0].id };
    }

    if (matchCount === 0) {
      // Department not in template — legacy department, cannot resolve
      // Still allow (it may be an older configuration), but no step to map to
      return { safe: true };
    }

    // AMBIGUOUS: department appears 2+ times — cannot determine which occurrence
    return { safe: false, reason: 'ambiguous_workflow_step' };
  } catch {
    // On error, fail safe — do not send
    return { safe: false, reason: 'ambiguous_workflow_step' };
  }
}

interface Env { DB: D1Database; BREVO_API_KEY: string }

// ============================================================
// MAIN CRON HANDLER
// ============================================================

export async function processNotificationCron(env: Env): Promise<{
  reminders: number;
  escalations: number;
  emails_sent: number;
  emails_failed: number;
  activity_status_updates: number;
  activity_email_recovery: { recovered: number; skipped: number; failed: number } | null;
  project_activity_reminders: ActivityReminderProcessingResult | null;
  project_activity_escalations: ActivityEscalationProcessingResult | null;
}> {
  const db = env.DB;
  let reminders = 0;
  let escalations = 0;
  let projectActivityReminders: ActivityReminderProcessingResult | null = null;
  let projectActivityEscalations: ActivityEscalationProcessingResult | null = null;

  // 1. RFQ Reminders (upcoming due dates) — isolated
  try {
    reminders = await processReminders(db, env);
  } catch (err: any) {
    console.error(`[Cron] RFQ reminders failed: ${err.message}`);
  }

  // 2. RFQ Escalations (overdue tasks) — isolated
  try {
    escalations = await processEscalations(db, env);
  } catch (err: any) {
    console.error(`[Cron] RFQ escalations failed: ${err.message}`);
  }

  // 3. RFQ-level overdue check — isolated
  try {
    await processRfqOverdue(db, env);
  } catch (err: any) {
    console.error(`[Cron] RFQ overdue check failed: ${err.message}`);
  }

  // 4. Project Activity Reminders (Phase 8.2) — isolated
  try {
    projectActivityReminders = await processProjectActivityReminders(db);
    console.log(`[Cron] Project activity reminders: scanned=${projectActivityReminders.scanned} eligible=${projectActivityReminders.eligible} created=${projectActivityReminders.created} deduplicated=${projectActivityReminders.deduplicated} missing_assignee=${projectActivityReminders.missing_assignee} failed=${projectActivityReminders.communication_failed}`);
  } catch (err: any) {
    console.error(`[Cron] Project activity reminders failed: ${err.message}`);
  }

  // 5. Project Activity Escalations (Phase 8.3) — isolated
  try {
    projectActivityEscalations = await processProjectActivityEscalations(db);
    console.log(`[Cron] Project activity escalations: scanned=${projectActivityEscalations.scanned} eligible=${projectActivityEscalations.eligible} created=${projectActivityEscalations.created} deduplicated=${projectActivityEscalations.deduplicated} no_valid_recipients=${projectActivityEscalations.no_valid_recipients} failed=${projectActivityEscalations.communication_failed}`);
  } catch (err: any) {
    console.error(`[Cron] Project activity escalations failed: ${err.message}`);
  }

  // 6. Recover missing Project Activity email queue entries (Phase 8.4) — isolated
  let activityEmailRecovery: { recovered: number; skipped: number; failed: number } | null = null;
  try {
    activityEmailRecovery = await recoverMissingEmailQueueItems(db);
    if (activityEmailRecovery.recovered > 0) {
      console.log(`[Cron] Activity email recovery: recovered=${activityEmailRecovery.recovered} skipped=${activityEmailRecovery.skipped} failed=${activityEmailRecovery.failed}`);
    }
  } catch (err: any) {
    console.error(`[Cron] Activity email recovery failed: ${err.message}`);
  }

  // 7. Process email queue — isolated (must run even if other jobs fail)
  let emailResult = { emails_sent: 0, emails_failed: 0, activity_status_updates: 0 };
  try {
    emailResult = await processEmailQueue(db, env.BREVO_API_KEY);
  } catch (err: any) {
    console.error(`[Cron] Email queue processing failed: ${err.message}`);
  }

  // 8. Update RFQ age
  // rfq_age_days is now calculated dynamically - no column update needed

  return { reminders, escalations, ...emailResult, activity_email_recovery: activityEmailRecovery, project_activity_reminders: projectActivityReminders, project_activity_escalations: projectActivityEscalations };
}

// ============================================================
// REMINDERS (7, 3, 1, 0 days before due) — with idempotency
// Uses >= threshold so missed cron runs still send the reminder once.
// Deduplicates via rfq_communications.auto_event_key.
// ============================================================

async function processReminders(db: D1Database, env: Env): Promise<number> {
  let count = 0;

  // Get all non-completed department tasks with target dates
  const tasks = await db.prepare(`
    SELECT dt.id, dt.company_id, dt.rfq_id, dt.assigned_to, dt.target_date, dt.department_id,
           dt.workflow_step_id,
           u.email, u.name,
           r.internal_rfq_number, r.status as rfq_status,
           c.company_name as customer_name, d.department_name
    FROM rfq_department_tasks dt
    JOIN users u ON dt.assigned_to = u.id
    JOIN rfqs r ON dt.rfq_id = r.id
    JOIN departments d ON dt.department_id = d.id
    LEFT JOIN customers c ON r.customer_id = c.id
    WHERE dt.status NOT IN ('completed', 'rejected', 'revision_pending')
    AND dt.target_date IS NOT NULL
    AND r.status NOT IN ('won', 'lost', 'cancelled', 'archived')
  `).all<any>();

  for (const task of tasks.results || []) {
    try {
      // Calculate days until due (IST)
      const istNow = new Date(Date.now() + 5.5 * 3600_000);
      const targetDate = new Date(task.target_date + 'T00:00:00+05:30');
      const daysUntilDue = Math.floor((targetDate.getTime() - istNow.getTime()) / 86400000);

      // Check each reminder threshold (7, 3, 1, 0)
      for (const schedule of REMINDER_SCHEDULE) {
        // Use <= for "days remaining" (e.g., if 2 days remaining and threshold is 3, send)
        if (daysUntilDue <= schedule.days_before && daysUntilDue >= 0) {
          // ─── LEGACY WORKFLOW-STEP SAFETY ───────────────────────────────────
          // If workflow_step_id is NULL, verify that this task can be
          // unambiguously mapped to a single template step.
          // Do NOT use task.id as proof of workflow occurrence identity.
          let stepIdentity = task.workflow_step_id;
          if (!stepIdentity) {
            const resolution = await resolveLegacyWorkflowStep(db, task.company_id, task.department_id);
            if (!resolution.safe) {
              console.log(`[Cron] Reminder skipped for task ${task.id}: ${resolution.reason} (dept=${task.department_name})`);
              break; // Skip this task entirely
            }
            // Use resolved step if available, otherwise task.id for idempotency only
            // (safe because department is unique in template)
            stepIdentity = resolution.workflow_step_id || task.id;
          }
          const autoKey = `${task.company_id}:${task.rfq_id}:${stepIdentity}:reminder:${schedule.days_before}`;

          // Check if already sent
          const existing = await db.prepare(
            `SELECT id FROM rfq_communications WHERE auto_event_key = ?`
          ).bind(autoKey).first<{ id: string }>();

          if (existing) continue; // Already sent — idempotent skip

          // Send via new communication system
          const { sendAutomaticCommunication } = await import('../reminders/communication-send');
          const { buildDefaultSubject, buildDefaultMessage } = await import('../reminders/communication-defaults');

          const ctx = {
            rfq_number: task.internal_rfq_number,
            customer_name: task.customer_name || undefined,
            department_name: task.department_name,
            target_date: task.target_date,
            assigned_user_name: task.name,
          };

          await sendAutomaticCommunication(db, {
            company_id: task.company_id,
            rfq_id: task.rfq_id,
            communication_type: 'reminder',
            recipients: [{ type: 'to', user_id: task.assigned_to, email: task.email, name: task.name }],
            subject: buildDefaultSubject('reminder', ctx),
            message: buildDefaultMessage('reminder', ctx),
            workflow_step_id: task.workflow_step_id || undefined,
            department_task_id: task.id,
            auto_event_key: autoKey,
          });
          count++;
          break; // Only send the most relevant reminder per task per cron run
        }
      }
    } catch (err: any) {
      // Failure isolation: log and continue with next task
      console.error(`[Cron] Reminder failed for task ${task.id}: ${err.message}`);
    }
  }
  return count;
}

// ============================================================
// ESCALATIONS (1, 3, 5, 7, 10 days overdue) — with idempotency
// Uses >= threshold (not ===) so missed cron days still fire.
// Level 1-2 = Manager Escalation, Level 3-5 = Management Escalation.
// Deduplicates via rfq_communications.auto_event_key.
// Uses departments.manager_id (not arbitrary access_type lookup).
// ============================================================

async function processEscalations(db: D1Database, env: Env): Promise<number> {
  let count = 0;

  const overdueTasks = await db.prepare(`
    SELECT dt.id, dt.company_id, dt.rfq_id, dt.assigned_to, dt.target_date, dt.department_id,
           dt.workflow_step_id,
           u.email as user_email, u.name as user_name,
           r.internal_rfq_number, r.status as rfq_status,
           d.department_code, d.department_name, d.manager_id,
           c.company_name as customer_name
    FROM rfq_department_tasks dt
    JOIN users u ON dt.assigned_to = u.id
    JOIN rfqs r ON dt.rfq_id = r.id
    JOIN departments d ON dt.department_id = d.id
    LEFT JOIN customers c ON r.customer_id = c.id
    WHERE dt.status NOT IN ('completed', 'rejected', 'revision_pending')
    AND dt.target_date < date('now','+5 hours','+30 minutes')
    AND r.status NOT IN ('won', 'lost', 'cancelled', 'archived')
  `).all<any>();

  for (const task of overdueTasks.results || []) {
    try {
      const istNow = new Date(Date.now() + 5.5 * 3600_000);
      const overdueDays = Math.floor((istNow.getTime() - new Date(task.target_date + 'T00:00:00+05:30').getTime()) / 86400000);
      if (overdueDays < 1) continue;

      // ─── LEGACY WORKFLOW-STEP SAFETY ───────────────────────────────────
      // If workflow_step_id is NULL, verify that this task can be
      // unambiguously mapped to a single template step.
      // Do NOT use task.id as proof of workflow occurrence identity.
      let stepIdentity = task.workflow_step_id;
      if (!stepIdentity) {
        const resolution = await resolveLegacyWorkflowStep(db, task.company_id, task.department_id);
        if (!resolution.safe) {
          console.log(`[Cron] Escalation skipped for task ${task.id}: ${resolution.reason} (dept=${task.department_name})`);
          continue; // Skip this task entirely — ambiguous workflow occurrence
        }
        // Use resolved step if available, otherwise task.id for idempotency only
        // (safe because department is unique in template)
        stepIdentity = resolution.workflow_step_id || task.id;
      }

      // Process each escalation level that applies (>= threshold, not ===)
      for (const level of ESCALATION_MATRIX) {
        if (overdueDays < level.overdue_days) continue; // Not yet eligible

        // Determine communication type: levels 1-2 = manager, levels 3-5 = management
        const commType = level.level <= 2 ? 'manager_escalation' : 'management_escalation';
        const autoKey = `${task.company_id}:${task.rfq_id}:${stepIdentity}:${commType}:${level.level}`;

        // Idempotency check
        const existing = await db.prepare(
          `SELECT id FROM rfq_communications WHERE auto_event_key = ?`
        ).bind(autoKey).first<{ id: string }>();

        if (existing) continue; // Already sent

        // Resolve recipients based on level
        const { sendAutomaticCommunication } = await import('../reminders/communication-send');
        const { buildDefaultSubject, buildDefaultMessage } = await import('../reminders/communication-defaults');
        const recipients: { type: 'to' | 'cc'; user_id?: string; email: string; name?: string }[] = [];

        if (commType === 'manager_escalation') {
          // TO: Department Manager (from departments.manager_id)
          if (task.manager_id) {
            const mgr = await db.prepare(
              `SELECT id, email, name FROM users WHERE id = ? AND company_id = ? AND is_active = 1`
            ).bind(task.manager_id, task.company_id).first<any>();
            if (mgr && mgr.email !== task.user_email) {
              recipients.push({ type: 'to', user_id: mgr.id, email: mgr.email, name: mgr.name });
            } else if (mgr && mgr.email === task.user_email) {
              // Self-escalation: manager IS the assignee — skip duplicate, log
              console.log(`[Cron] Escalation L${level.level} skipped: manager === assignee for task ${task.id}`);
              continue;
            }
          } else {
            // Manager not configured — log and skip
            console.log(`[Cron] Escalation L${level.level}: manager_not_configured for dept ${task.department_id} (task ${task.id})`);
            continue;
          }
          // CC: assigned user
          recipients.push({ type: 'cc', user_id: task.assigned_to, email: task.user_email, name: task.user_name });
        } else {
          // Management escalation
          // TO: Management dept manager (departments.manager_id for MGMT dept)
          // NO FALLBACK to first active access_type='management' user.
          const mgmtDept = await db.prepare(
            `SELECT d.manager_id, u.email, u.name, u.id as uid
             FROM departments d LEFT JOIN users u ON d.manager_id = u.id AND u.is_active = 1 AND u.company_id = ?
             WHERE d.department_code = 'MGMT' AND d.company_id = ?`
          ).bind(task.company_id, task.company_id).first<any>();

          if (mgmtDept?.manager_id && mgmtDept.email) {
            recipients.push({ type: 'to', user_id: mgmtDept.uid, email: mgmtDept.email, name: mgmtDept.name });
          } else {
            // Management recipient not configured — skip, do NOT fall back to:
            // - first management user
            // - first Admin
            // - all MGMT users
            console.log(`[Cron] Escalation L${level.level}: management_recipient_not_configured for company ${task.company_id} (task ${task.id})`);
            continue;
          }
          // CC: dept manager + assigned user
          if (task.manager_id) {
            const mgr = await db.prepare(
              `SELECT id, email, name FROM users WHERE id = ? AND company_id = ?`
            ).bind(task.manager_id, task.company_id).first<any>();
            if (mgr && !recipients.some(r => r.email === mgr.email)) {
              recipients.push({ type: 'cc', user_id: mgr.id, email: mgr.email, name: mgr.name });
            }
          }
          if (!recipients.some(r => r.email === task.user_email)) {
            recipients.push({ type: 'cc', user_id: task.assigned_to, email: task.user_email, name: task.user_name });
          }
        }

        if (recipients.length === 0) continue;

        // Mark task as overdue
        await db.prepare(
          `UPDATE rfq_department_tasks SET status = 'overdue', updated_at = datetime('now') WHERE id = ? AND status NOT IN ('completed','rejected','revision_pending')`
        ).bind(task.id).run();

        const ctx = {
          rfq_number: task.internal_rfq_number,
          customer_name: task.customer_name || undefined,
          department_name: task.department_name,
          target_date: task.target_date,
          assigned_user_name: task.user_name,
          overdue_days: overdueDays,
        };

        await sendAutomaticCommunication(db, {
          company_id: task.company_id,
          rfq_id: task.rfq_id,
          communication_type: commType,
          escalation_level: level.level,
          recipients,
          subject: buildDefaultSubject(commType, ctx),
          message: buildDefaultMessage(commType, ctx),
          workflow_step_id: task.workflow_step_id || undefined,
          department_task_id: task.id,
          auto_event_key: autoKey,
        });
        count++;
      }
    } catch (err: any) {
      // Failure isolation: one task failure must NOT abort others
      console.error(`[Cron] Escalation failed for task ${task.id}: ${err.message}`);
    }
  }
  return count;
}

// ============================================================
// RFQ-LEVEL OVERDUE (quote_due_date passed)
// ============================================================

async function processRfqOverdue(db: D1Database, env: Env): Promise<void> {
  const overdueRfqs = await db.prepare(`
    SELECT r.id, r.company_id, r.internal_rfq_number, r.rfq_owner_id, r.quote_due_date,
           u.email, u.name, c.company_name as customer_name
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
// EMAIL QUEUE PROCESSOR (with retry + Phase 8.4 delivery status sync)
// ============================================================

async function processEmailQueue(db: D1Database, apiKey: string): Promise<{ emails_sent: number; emails_failed: number; activity_status_updates: number }> {
  let sent = 0, failed = 0, activityStatusUpdates = 0;

  const pending = await db.prepare(
    `SELECT id, recipient_email, subject, body_html, retry_count, activity_communication_id, activity_communication_recipient_id FROM email_queue WHERE status IN ('pending', 'retrying') ORDER BY created_at LIMIT 50`
  ).all<{ id: string; recipient_email: string; subject: string; body_html: string; retry_count: number; activity_communication_id: string | null; activity_communication_recipient_id: string | null }>();

  for (const email of pending.results || []) {
    const result = await sendEmail(apiKey, { to: email.recipient_email, subject: email.subject, html: email.body_html });

    if (result.success) {
      await db.prepare(`UPDATE email_queue SET status = 'sent', sent_at = datetime('now') WHERE id = ?`).bind(email.id).run();
      sent++;
      // Phase 8.4: Sync delivery status to activity communication
      if (email.activity_communication_id) {
        try {
          await updateEmailDeliveryStatus(db, email.id, true);
          activityStatusUpdates++;
        } catch (err: any) {
          console.error(`[Cron] Activity email status sync failed for ${email.id}: ${err.message}`);
        }
      }
    } else {
      const newRetry = email.retry_count + 1;
      const newStatus = newRetry >= 3 ? 'failed' : 'retrying';
      await db.prepare(`UPDATE email_queue SET status = ?, retry_count = ?, email_error = ? WHERE id = ?`).bind(newStatus, newRetry, result.error || null, email.id).run();
      failed++;
      // Phase 8.4: Only sync on terminal failure (not retryable)
      if (newStatus === 'failed' && email.activity_communication_id) {
        try {
          await updateEmailDeliveryStatus(db, email.id, false, result.error);
          activityStatusUpdates++;
        } catch (err: any) {
          console.error(`[Cron] Activity email status sync failed for ${email.id}: ${err.message}`);
        }
      }
    }
  }
  return { emails_sent: sent, emails_failed: failed, activity_status_updates: activityStatusUpdates };
}
