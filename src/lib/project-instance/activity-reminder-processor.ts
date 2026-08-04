/**
 * Activity Reminder Processor — Phase 8.2
 *
 * Automatic reminder engine for project activities.
 * Extends the existing notification cron (processNotificationCron) to process
 * project activity reminders using the Phase 8.1 communication foundation.
 *
 * Architecture:
 *   1. Query eligible activities (SQL-level filtering, no N+1)
 *   2. Calculate effective reminder dates via Working Calendar Engine
 *   3. Check eligibility + current date >= reminder date
 *   4. Resolve CURRENT assignee (not template owner)
 *   5. Idempotency check via Phase 8.1 deterministic key
 *   6. Create Activity Communication record
 *   7. Create in-app notification (existing notifications table)
 *   8. Queue email (existing email_queue table)
 *   9. Update delivery status on communication + recipients
 *   10. Record timeline/audit event (via recordCommunication)
 *
 * Does NOT:
 *   - Process escalations (Phase 8.3)
 *   - Send emails directly (uses existing email_queue → Brevo processor)
 *   - Create a new cron/queue/notification system
 *   - Implement manual communication UI (Phase 8.6)
 *
 * Late Reminder Policy:
 *   Reminders are eligible when current_date >= effective_reminder_date.
 *   A bounded staleness policy of 14 calendar days prevents ancient reminders
 *   from firing after extended outages. This aligns with the maximum practical
 *   activity reminder window (reminder_before_due_days is typically 0-7).
 *
 * Completion Race Handling:
 *   Activity status is re-verified at communication creation time.
 *   The recordCommunication query validates status inline.
 *   Residual race: if activity is completed between re-check and insert
 *   (milliseconds), one extra reminder may be sent. This is acceptable
 *   and consistent with RFQ reminder behavior.
 *
 * Reassignment Race Handling:
 *   assigned_user_id is re-read immediately before communication creation (step 4h).
 *   The batch query in step 1 provides initial filtering; the definitive assignee
 *   is determined by a fresh SELECT at step 4h. If reassignment occurs between
 *   the batch query and step 4h, the CURRENT assignee receives the reminder.
 *   If the current assignee is NULL, the event is NOT consumed (remains retryable).
 *   If the current assignee belongs to a different company, the reminder is blocked.
 */

import {
  recordCommunication,
  calculateReminderDate,
  generateIdempotencyKey,
  isAutomaticEventSent,
} from './activity-communication-service';
import type { SendCommunicationInput } from './activity-communication-service';

// ─── Delivery State Machine (Phase 8.2 Correctness) ───────────────────────────
//
// TERMINOLOGY:
//   queued   = inserted into email_queue (Brevo has NOT received it)
//   sent     = Brevo API accepted the email (delivery to mailbox unconfirmed)
//   delivered = RESERVED for future provider-confirmed delivery (NOT used today)
//
// COMMUNICATION-LEVEL (activity_communications.delivery_status):
//
//   pending  → All enabled channels initiated but at least one unconfirmed.
//              This is the state when email is queued but not yet sent.
//   partial  → At least one channel succeeded AND at least one failed outright.
//   sent     → ALL enabled channels confirmed. For in-app-only, this means
//              notification created. For email, requires Brevo acceptance.
//   failed   → ALL enabled channels failed.
//
// STATE TRANSITIONS AT REMINDER-PROCESSING TIME:
//
//   ┌───────────────────────────────────────┬────────────────────────┐
//   │ Scenario                              │ delivery_status        │
//   ├───────────────────────────────────────┼────────────────────────┤
//   │ in_app=true, email=true               │                        │
//   │   in-app created + email queued       │ pending                │
//   │   in-app created + email queue failed │ partial                │
//   │   in-app failed  + email queued       │ partial                │
//   │   both failed                         │ failed                 │
//   ├───────────────────────────────────────┼────────────────────────┤
//   │ in_app=true, email=false              │                        │
//   │   in-app created                      │ sent                   │
//   │   in-app failed                       │ failed                 │
//   ├───────────────────────────────────────┼────────────────────────┤
//   │ in_app=false, email=true              │                        │
//   │   email queued                        │ pending                │
//   │   email queue failed                  │ failed                 │
//   └───────────────────────────────────────┴────────────────────────┘
//
// DEFERRED TRANSITION (Phase 8.4 — Brevo Delivery Integration):
//   When processEmailQueue sends successfully:
//     pending → sent  (if all other channels already confirmed)
//     partial stays partial (if another channel failed)
//   When processEmailQueue exhausts retries:
//     pending → failed or partial (depending on other channel state)
//
// PHASE 8.4 INTEGRATION POINT:
//   email_queue currently has NO reference to activity_communications.id.
//   To enable the deferred transition, Phase 8.4 must either:
//   (a) Add a communication_id column to email_queue, OR
//   (b) Use (company_id, email_type, recipient_email, created_at) correlation.
//   Option (a) is recommended as the smallest safe schema change.
//
// RECIPIENT-LEVEL (activity_communication_recipients):
//   in_app_status: pending → created | failed
//   email_status:  queued → sent | failed  (transition happens in Phase 8.4)
//
// ──────────────────────────────────────────────────────────────────────────────

// ─── Types ────────────────────────────────────────────────────────────────────

/** Processing summary returned to cron for observability */
export interface ActivityReminderProcessingResult {
  scanned: number;
  eligible: number;
  created: number;
  deduplicated: number;
  skipped: number;
  missing_assignee: number;
  calendar_failed: number;
  communication_failed: number;
  notification_failed: number;
  email_queue_failed: number;
}

/** Raw candidate from the eligibility query */
interface ReminderCandidate {
  task_id: string;
  task_name: string;
  task_code: string;
  project_id: string;
  project_name: string;
  project_number: string;
  company_id: string;
  calendar_id: string;
  status: string;
  planned_finish: string;
  reminder_before_due_days: number;
  assigned_user_id: string | null;
  progress_percentage: number;
  is_milestone: number;
  estimated_duration_days: number;
}

/** User details for notification/email */
interface RecipientUser {
  id: string;
  email: string;
  name: string;
  company_id: string;
}

// ─── Constants ────────────────────────────────────────────────────────────────

/**
 * Maximum calendar days after the effective reminder date that a late reminder
 * is still eligible to be sent. Beyond this, the reminder is considered stale.
 *
 * Rationale: Prevents reminders from firing months later after extended outages.
 * 14 days covers reasonable cron outages while avoiding obviously stale alerts.
 *
 * This does NOT affect the ACTIVITY COMPLETION check — a completed activity
 * is never reminded regardless of staleness.
 */
const STALE_REMINDER_CUTOFF_DAYS = 14;

/**
 * Maximum candidates processed per cron cycle.
 * Prevents runaway processing in very large deployments.
 * With 5-minute intervals, remaining candidates will be picked up next cycle.
 */
const MAX_CANDIDATES_PER_CYCLE = 500;

// ─── Utility ──────────────────────────────────────────────────────────────────

function generateId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(21));
  return Array.from(bytes).map(b => b.toString(36)).join('').slice(0, 21);
}

function nowISO(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

/**
 * Get current IST date as YYYY-MM-DD.
 * The cron worker runs on UTC; business dates are IST (UTC+5:30).
 */
function getCurrentBusinessDate(): string {
  const now = new Date();
  const istOffset = 5.5 * 60 * 60 * 1000;
  const istDate = new Date(now.getTime() + istOffset);
  return istDate.toISOString().slice(0, 10);
}

/**
 * Calculate the difference in calendar days between two YYYY-MM-DD strings.
 * Returns (dateA - dateB) in days.
 */
function daysDifference(dateA: string, dateB: string): number {
  const a = new Date(dateA + 'T00:00:00Z');
  const b = new Date(dateB + 'T00:00:00Z');
  return Math.floor((a.getTime() - b.getTime()) / 86400000);
}

// ─── Main Processor ───────────────────────────────────────────────────────────

/**
 * Process project activity reminders.
 *
 * Called by the existing cron handler within isolated error handling.
 * Scans eligible activities, calculates reminder dates using project working
 * calendars, and creates communications for those that are due.
 *
 * @param db - D1 database connection
 * @returns Processing summary for observability
 */
export async function processProjectActivityReminders(
  db: D1Database,
): Promise<ActivityReminderProcessingResult> {
  const result: ActivityReminderProcessingResult = {
    scanned: 0,
    eligible: 0,
    created: 0,
    deduplicated: 0,
    skipped: 0,
    missing_assignee: 0,
    calendar_failed: 0,
    communication_failed: 0,
    notification_failed: 0,
    email_queue_failed: 0,
  };

  const currentDate = getCurrentBusinessDate();

  // ─── Step 1: Query eligible candidates ────────────────────────────────────
  const candidates = await queryReminderCandidates(db);
  result.scanned = candidates.length;

  if (candidates.length === 0) {
    return result;
  }

  // ─── Step 2: Batch-load user details for all assigned users ───────────────
  const assignedUserIds = [...new Set(
    candidates
      .filter(c => c.assigned_user_id !== null)
      .map(c => c.assigned_user_id as string)
  )];
  const userMap = await batchLoadUsers(db, assignedUserIds);

  // ─── Step 3: Group candidates by calendar for batch calendar resolution ───
  // Cache calendar results per (calendar_id, planned_finish, reminder_days) tuple
  const calendarCache = new Map<string, string | null>();

  // ─── Step 4: Process each candidate ───────────────────────────────────────
  for (const candidate of candidates) {
    try {
      // 4a. Check assignee
      if (!candidate.assigned_user_id) {
        result.missing_assignee++;
        continue;
      }

      const user = userMap.get(candidate.assigned_user_id);
      if (!user) {
        // User not found in database — treat as missing assignee
        result.missing_assignee++;
        continue;
      }

      // 4b. Verify company isolation — user must belong to same company
      if (user.company_id !== candidate.company_id) {
        result.skipped++;
        continue;
      }

      // 4c. Check if parent activity (rollup) — pure rollup parents excluded
      if (candidate.is_milestone === 1 || (candidate.estimated_duration_days === 0)) {
        // Check if it has children (makes it a rollup parent)
        // Already filtered in SQL for most cases, but double-check duration=0 parent scenario
        const childCheck = await db.prepare(
          `SELECT 1 FROM project_tasks WHERE parent_task_id = ? AND company_id = ? LIMIT 1`
        ).bind(candidate.task_id, candidate.company_id).first();

        if (childCheck && (candidate.is_milestone === 1 || candidate.estimated_duration_days === 0)) {
          result.skipped++;
          continue;
        }
      }

      // 4d. Calculate effective reminder date using Working Calendar
      const cacheKey = `${candidate.calendar_id}:${candidate.planned_finish}:${candidate.reminder_before_due_days}`;
      let effectiveReminderDate: string | null;

      if (calendarCache.has(cacheKey)) {
        effectiveReminderDate = calendarCache.get(cacheKey)!;
      } else {
        const calcResult = await calculateReminderDate(
          db,
          candidate.calendar_id,
          candidate.planned_finish,
          candidate.reminder_before_due_days,
        );

        if (!calcResult.success) {
          calendarCache.set(cacheKey, null);
          result.calendar_failed++;
          continue;
        }

        effectiveReminderDate = calcResult.data!;
        calendarCache.set(cacheKey, effectiveReminderDate);
      }

      if (!effectiveReminderDate) {
        result.calendar_failed++;
        continue;
      }

      // 4e. Check if current date >= effective reminder date (eligible to fire)
      if (currentDate < effectiveReminderDate) {
        result.skipped++;
        continue;
      }

      // 4f. Late reminder staleness check
      const daysLate = daysDifference(currentDate, effectiveReminderDate);
      if (daysLate > STALE_REMINDER_CUTOFF_DAYS) {
        result.skipped++;
        continue;
      }

      result.eligible++;

      // 4g. Idempotency check — use effective_due_date (planned_finish) as identity component
      const idempotencyKey = generateIdempotencyKey(
        candidate.project_id,
        candidate.task_id,
        'reminder',
        candidate.planned_finish,
      );

      const alreadySent = await isAutomaticEventSent(db, idempotencyKey);
      if (alreadySent) {
        result.deduplicated++;
        continue;
      }

      // 4h. Re-verify status AND current assignee (completion + reassignment race protection)
      //
      // Reassignment Race Fix (Phase 8.2 Correctness):
      //   The batch query in step 1 loads candidates with their assigned_user_id.
      //   Between step 1 and here, the activity could be reassigned. We must
      //   re-read the CURRENT assigned_user_id to prevent notifying a stale assignee.
      //   This is the definitive assignee check — if different from the batch-loaded
      //   candidate, we use the fresh value.
      const freshState = await db.prepare(
        `SELECT status, assigned_user_id FROM project_tasks WHERE id = ? AND company_id = ?`
      ).bind(candidate.task_id, candidate.company_id).first<{ status: string; assigned_user_id: string | null }>();

      if (!freshState || freshState.status === 'completed' || freshState.status === 'skipped') {
        result.skipped++;
        continue;
      }

      // Reassignment race: use the CURRENT assigned_user_id, not the batch-loaded one
      const currentAssignedUserId = freshState.assigned_user_id;

      // If assignee is now NULL, do NOT consume the event — remains retryable on next cycle
      if (!currentAssignedUserId) {
        result.missing_assignee++;
        continue;
      }

      // Resolve the current user (may differ from batch-loaded user)
      let currentUser = userMap.get(currentAssignedUserId);
      if (!currentUser) {
        // User not in batch cache — load individually (reassignment happened after batch)
        const freshUserRow = await db.prepare(
          `SELECT id, email, first_name || ' ' || last_name AS name, company_id
           FROM users WHERE id = ? AND is_active = 1`
        ).bind(currentAssignedUserId).first<RecipientUser>();

        if (!freshUserRow) {
          result.missing_assignee++;
          continue;
        }
        currentUser = freshUserRow;
        // Cache for potential reuse within this cycle
        userMap.set(currentAssignedUserId, currentUser);
      }

      // Verify company isolation — current user must belong to same company
      if (currentUser.company_id !== candidate.company_id) {
        result.skipped++;
        continue;
      }

      // 4i. Build communication content
      const subject = `Activity Reminder: ${candidate.task_name} — ${candidate.project_name}`;
      const message = buildReminderMessage(candidate, currentDate);

      // 4j. Create Activity Communication via Phase 8.1 service
      const commInput: SendCommunicationInput = {
        project_id: candidate.project_id,
        task_id: candidate.task_id,
        communication_type: 'reminder',
        communication_source: 'automatic',
        subject,
        message,
        send_in_app: true,
        send_email: true,
        recipients: [{
          user_id: currentAssignedUserId,
          recipient_type: 'to',
          delivery_channel: 'both',
        }],
        effective_due_date: candidate.planned_finish,
        sent_by: 'system',
      };

      const commResult = await recordCommunication(db, candidate.company_id, commInput);

      if (!commResult.success) {
        // Idempotency conflict = dedup
        if (commResult.error?.includes('already sent') || commResult.error?.includes('idempotency')) {
          result.deduplicated++;
        } else {
          result.communication_failed++;
        }
        continue;
      }

      // 4k. Create in-app notification
      const notifSuccess = await createInAppNotification(
        db,
        candidate.company_id,
        candidate.project_id,
        candidate.task_id,
        currentAssignedUserId,
        candidate.task_name,
        candidate.planned_finish,
      );

      if (!notifSuccess) {
        result.notification_failed++;
        // Update recipient in_app_status to 'failed'
        await updateRecipientStatus(db, commResult.data!.id, currentAssignedUserId, 'in_app', 'failed');
      } else {
        // Update recipient in_app_status to 'created'
        await updateRecipientStatus(db, commResult.data!.id, currentAssignedUserId, 'in_app', 'created');
      }

      // 4l. Get the recipient record ID for queue linkage
      const recipientRecord = await db.prepare(
        `SELECT id FROM activity_communication_recipients WHERE communication_id = ? AND recipient_user_id = ? LIMIT 1`
      ).bind(commResult.data!.id, currentAssignedUserId).first<{ id: string }>();

      const emailSuccess = await queueReminderEmail(
        db,
        candidate.company_id,
        candidate.project_id,
        currentUser.email,
        subject,
        buildReminderEmailHtml(candidate, currentUser.name, currentDate),
        commResult.data!.id,
        recipientRecord?.id || '',
      );

      if (!emailSuccess) {
        result.email_queue_failed++;
        // Update recipient email_status to 'failed'
        await updateRecipientStatus(db, commResult.data!.id, currentAssignedUserId, 'email', 'failed');
      } else {
        // email_status stays 'queued' (already set by recordCommunication)
      }

      // 4m. Update communication delivery_status based on channel results
      //
      // Delivery Status Semantics (Phase 8.2 Correctness):
      //   - 'pending': All enabled channels initiated but not yet confirmed sent.
      //                Email queued (not yet sent via Brevo) counts as pending.
      //   - 'partial': At least one channel succeeded/initiated AND at least one failed.
      //   - 'sent': ALL enabled channels confirmed. For email this requires
      //             actual Brevo acceptance (Phase 8.4 integration point).
      //   - 'failed': ALL enabled channels failed.
      //
      // At reminder-processing time, email is only QUEUED (inserted into email_queue
      // with status='pending'). Brevo has NOT accepted it yet. Therefore:
      //   - in-app created + email queued → 'pending' (not sent yet)
      //   - in-app created + email queue FAILED → 'partial' (in-app succeeded, email failed)
      //   - in-app failed + email queued → 'partial' (email initiated, in-app failed)
      //   - both failed → 'failed'
      //   - in-app only (no email channel) + created → 'sent' (all enabled channels done)
      //   - email only (no in-app channel) + queued → 'pending' (email not yet confirmed)
      //
      // Phase 8.4 Integration Point:
      //   When processEmailQueue successfully sends via Brevo, it should update
      //   activity_communications.delivery_status from 'pending' to 'sent'
      //   (requires email_queue → communication_id relationship, deferred to Phase 8.4).

      const sendInApp = commInput.send_in_app;
      const sendEmailChannel = commInput.send_email;

      let deliveryStatus: 'pending' | 'partial' | 'sent' | 'failed';

      if (!notifSuccess && !emailSuccess) {
        // All channels failed
        deliveryStatus = 'failed';
      } else if (sendInApp && sendEmailChannel) {
        // Both channels enabled
        if (notifSuccess && emailSuccess) {
          // In-app created + email queued: pending (email not yet accepted by Brevo)
          deliveryStatus = 'pending';
        } else {
          // One succeeded/initiated, one failed outright
          deliveryStatus = 'partial';
        }
      } else if (sendInApp && !sendEmailChannel) {
        // In-app only
        deliveryStatus = notifSuccess ? 'sent' : 'failed';
      } else {
        // Email only (no in-app)
        deliveryStatus = emailSuccess ? 'pending' : 'failed';
      }

      await db.prepare(
        `UPDATE activity_communications SET delivery_status = ? WHERE id = ?`
      ).bind(deliveryStatus, commResult.data!.id).run();

      result.created++;

    } catch (err: any) {
      // Individual activity failure does not abort the batch
      result.communication_failed++;
      console.error(`[ActivityReminder] Failed processing task ${candidate.task_id}: ${err.message}`);
    }
  }

  return result;
}


// ─── Eligible Activity Query ──────────────────────────────────────────────────

/**
 * Query all potentially eligible reminder candidates.
 *
 * Aggressive SQL-level filtering:
 *   - notify_assignee = 1
 *   - reminder_before_due_days IS NOT NULL
 *   - planned_finish IS NOT NULL
 *   - status NOT IN ('completed', 'skipped')
 *   - Joins projects for calendar_id
 *   - Limits to MAX_CANDIDATES_PER_CYCLE
 *
 * Uses the partial index idx_project_tasks_reminder for efficient scan.
 */
async function queryReminderCandidates(db: D1Database): Promise<ReminderCandidate[]> {
  const rows = await db.prepare(`
    SELECT
      pt.id AS task_id,
      pt.task_name,
      pt.task_code,
      pt.project_id,
      p.project_name,
      p.project_number,
      pt.company_id,
      p.calendar_id,
      pt.status,
      pt.planned_finish,
      pt.reminder_before_due_days,
      pt.assigned_user_id,
      pt.progress_percentage,
      pt.is_milestone,
      pt.estimated_duration_days
    FROM project_tasks pt
    JOIN projects p ON pt.project_id = p.id AND pt.company_id = p.company_id
    WHERE pt.notify_assignee = 1
      AND pt.reminder_before_due_days IS NOT NULL
      AND pt.planned_finish IS NOT NULL
      AND pt.status NOT IN ('completed', 'skipped')
      AND p.status IN ('planning', 'active')
    ORDER BY pt.planned_finish ASC
    LIMIT ?
  `).bind(MAX_CANDIDATES_PER_CYCLE).all<ReminderCandidate>();

  return rows.results || [];
}


// ─── Batch User Loading ───────────────────────────────────────────────────────

/**
 * Load user details in batch to avoid N+1 queries.
 * SQLite/D1 does not support IN with binding arrays, so we build a safe query.
 */
async function batchLoadUsers(db: D1Database, userIds: string[]): Promise<Map<string, RecipientUser>> {
  const map = new Map<string, RecipientUser>();
  if (userIds.length === 0) return map;

  // Process in batches of 50 to avoid query size limits
  const BATCH_SIZE = 50;
  for (let i = 0; i < userIds.length; i += BATCH_SIZE) {
    const batch = userIds.slice(i, i + BATCH_SIZE);
    const placeholders = batch.map(() => '?').join(',');

    const rows = await db.prepare(
      `SELECT id, email, first_name || ' ' || last_name AS name, company_id
       FROM users WHERE id IN (${placeholders}) AND is_active = 1`
    ).bind(...batch).all<RecipientUser>();

    for (const row of (rows.results || [])) {
      map.set(row.id, row);
    }
  }

  return map;
}


// ─── In-App Notification ──────────────────────────────────────────────────────

/**
 * Create an in-app notification using the EXISTING notifications table.
 *
 * Uses the same table structure as the RFQ notification system.
 * Notification type: 'project_activity_due_reminder'
 * Links to the project activities workspace.
 */
async function createInAppNotification(
  db: D1Database,
  companyId: string,
  projectId: string,
  taskId: string,
  userId: string,
  taskName: string,
  plannedFinish: string,
): Promise<boolean> {
  try {
    const notifId = generateId();
    const title = 'Activity Reminder';
    const message = `${taskName} is due on ${formatDisplayDate(plannedFinish)}.`;
    const link = `/workspace/projects/${projectId}#activities`;

    await db.prepare(
      `INSERT INTO notifications (id, company_id, user_id, project_id, type, title, message, link, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
    ).bind(
      notifId,
      companyId,
      userId,
      projectId,
      'project_activity_due_reminder',
      title,
      message,
      link,
      nowISO(),
    ).run();

    return true;
  } catch (err: any) {
    console.error(`[ActivityReminder] In-app notification failed for task ${taskId}: ${err.message}`);
    return false;
  }
}


// ─── Email Queue ──────────────────────────────────────────────────────────────

/**
 * Queue a reminder email using the EXISTING email_queue table.
 *
 * Does NOT send directly via Brevo — the existing processEmailQueue() in
 * the cron handles actual delivery. This is consistent with RFQ notifications.
 */
async function queueReminderEmail(
  db: D1Database,
  companyId: string,
  projectId: string,
  recipientEmail: string,
  subject: string,
  bodyHtml: string,
  communicationId: string,
  recipientId: string,
): Promise<boolean> {
  try {
    const emailId = generateId();

    await db.prepare(
      `INSERT INTO email_queue (id, company_id, rfq_id, recipient_email, email_type, subject, body_html, status, retry_count, created_at, activity_communication_id, activity_communication_recipient_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?, ?)`
    ).bind(
      emailId,
      companyId,
      null,
      recipientEmail,
      'project_activity_due_reminder',
      subject,
      bodyHtml,
      nowISO(),
      communicationId,
      recipientId,
    ).run();

    return true;
  } catch (err: any) {
    console.error(`[ActivityReminder] Email queue failed for ${recipientEmail}: ${err.message}`);
    return false;
  }
}


// ─── Delivery Status Updates ──────────────────────────────────────────────────

/**
 * Update per-recipient delivery status for a specific channel.
 */
async function updateRecipientStatus(
  db: D1Database,
  communicationId: string,
  userId: string,
  channel: 'in_app' | 'email',
  status: string,
): Promise<void> {
  try {
    const column = channel === 'in_app' ? 'in_app_status' : 'email_status';
    await db.prepare(
      `UPDATE activity_communication_recipients SET ${column} = ?
       WHERE communication_id = ? AND recipient_user_id = ?`
    ).bind(status, communicationId, userId).run();
  } catch {
    // Non-critical — observability only
  }
}


// ─── Content Generation ───────────────────────────────────────────────────────

/**
 * Build the reminder message body (plain text for communication record).
 */
function buildReminderMessage(candidate: ReminderCandidate, currentDate: string): string {
  const lines: string[] = [];
  lines.push(`${candidate.task_name} is planned to finish on ${formatDisplayDate(candidate.planned_finish)}.`);
  lines.push('');
  lines.push('Please review the activity and update its status/progress.');
  lines.push('');
  lines.push(`Project: ${candidate.project_name} (${candidate.project_number})`);
  lines.push(`Activity: ${candidate.task_name}`);
  lines.push(`Planned Finish: ${formatDisplayDate(candidate.planned_finish)}`);
  lines.push(`Current Status: ${formatStatus(candidate.status)}`);
  lines.push(`Progress: ${candidate.progress_percentage}%`);

  return lines.join('\n');
}

/**
 * Build a simple HTML email body for the reminder.
 * Phase 8.4 will implement polished Brevo templates.
 * This provides a functional default for 8.2.
 */
function buildReminderEmailHtml(candidate: ReminderCandidate, recipientName: string, currentDate: string): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f4f4f5;color:#18181b">
<div style="max-width:600px;margin:0 auto;padding:32px 16px">
  <div style="background:#fff;border-radius:12px;border:1px solid #e4e4e7;padding:32px">
    <h1 style="font-size:20px;margin:0 0 8px;color:#18181b">Activity Reminder</h1>
    <p style="color:#71717a;font-size:14px;margin:0 0 24px">Hi ${escHtml(recipientName)},</p>
    <p style="font-size:14px;line-height:1.6;margin:0 0 20px"><strong>${escHtml(candidate.task_name)}</strong> is planned to finish on <strong>${formatDisplayDate(candidate.planned_finish)}</strong>.</p>
    <p style="font-size:14px;line-height:1.6;margin:0 0 24px">Please review the activity and update its status or progress.</p>
    <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:24px">
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Project</td><td style="padding:10px 0;font-weight:500">${escHtml(candidate.project_name)} (${escHtml(candidate.project_number)})</td></tr>
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Activity</td><td style="padding:10px 0">${escHtml(candidate.task_name)}</td></tr>
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Planned Finish</td><td style="padding:10px 0">${formatDisplayDate(candidate.planned_finish)}</td></tr>
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Status</td><td style="padding:10px 0">${formatStatus(candidate.status)}</td></tr>
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Progress</td><td style="padding:10px 0">${candidate.progress_percentage}%</td></tr>
    </table>
    <a href="https://mfgcal.com/workspace/projects/${candidate.project_id}#activities" style="display:inline-block;padding:12px 24px;background:#6366f1;color:#fff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:500">View Activity</a>
  </div>
  <p style="text-align:center;font-size:12px;color:#a1a1aa;margin:16px 0 0">Sent by <a href="https://mfgcal.com" style="color:#6366f1;text-decoration:none">MfgCal</a></p>
</div></body></html>`;
}

/**
 * Format a YYYY-MM-DD date for display.
 */
function formatDisplayDate(dateStr: string): string {
  try {
    const [year, month, day] = dateStr.split('-').map(Number);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${day} ${months[month - 1]} ${year}`;
  } catch {
    return dateStr;
  }
}

/**
 * Format status code for display.
 */
function formatStatus(status: string): string {
  return status.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

/**
 * Escape HTML characters for safe email rendering.
 */
function escHtml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
