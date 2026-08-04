/**
 * Activity Escalation Processor — Phase 8.3
 *
 * Automatic escalation engine for overdue project activities.
 * Extends the existing notification cron (processNotificationCron) to process
 * project activity escalations using the Phase 8.1 communication foundation.
 *
 * Architecture:
 *   1. Query eligible activities (SQL-level filtering, no N+1)
 *   2. Calculate effective escalation dates via Working Calendar Engine
 *   3. Check eligibility + current date >= escalation date
 *   4. Verify activity is ACTUALLY OVERDUE (defensive invariant)
 *   5. Re-read CURRENT activity state/ownership (fresh-state race protection)
 *   6. Resolve recipients: Current Assignee + Department Primary Owner
 *   7. Deduplicate recipients by canonical user identity
 *   8. Idempotency check via Phase 8.1 deterministic key
 *   9. Create Activity Communication record
 *   10. Create in-app notification per unique recipient
 *   11. Queue email per unique recipient (existing email_queue)
 *   12. Update delivery status on communication + recipients
 *   13. Record timeline/audit event (via recordCommunication)
 *
 * Does NOT:
 *   - Process reminders (Phase 8.2)
 *   - Implement management escalation ladders
 *   - Implement manual escalation UI (Phase 8.6)
 *   - Send emails directly (uses existing email_queue → Brevo processor)
 *   - Create a new cron/queue/notification system
 *   - Use a stale escalation cutoff (unlike reminders)
 *
 * Late Escalation Policy:
 *   Unlike reminders (14-day stale cutoff), escalations have NO stale cutoff.
 *   An overdue activity remains escalation-eligible until completed/skipped.
 *   Historical activities are safe because they have NULL notify_assignee configs
 *   (never eligible). Idempotency ensures at most ONE escalation per schedule event.
 *
 * Recipient Policy:
 *   - Current Activity Assignee (TO)
 *   - Responsible Department's Project Team Primary Owner (CC)
 *   - Deduplicated when same user holds both roles
 *   - Partial availability handled (one missing does not block the other)
 *   - Both missing → event NOT consumed (retryable)
 *
 * Overdue Invariant:
 *   AUTOMATIC ESCALATION MUST NEVER BE SENT BEFORE THE ACTIVITY IS ACTUALLY OVERDUE.
 *   Defensive check: currentBusinessDate > planned_finish (strictly after).
 */

import {
  recordCommunication,
  calculateEscalationDate,
  generateIdempotencyKey,
  isAutomaticEventSent,
} from './activity-communication-service';
import type { SendCommunicationInput } from './activity-communication-service';
import { countWorkingDays } from '../calendar/calendar-calculation-engine';

// ─── Types ────────────────────────────────────────────────────────────────────

/** Processing summary returned to cron for observability */
export interface ActivityEscalationProcessingResult {
  scanned: number;
  eligible: number;
  created: number;
  deduplicated: number;
  skipped: number;
  missing_assignee: number;
  missing_department: number;
  missing_team_mapping: number;
  missing_primary_owner: number;
  no_valid_recipients: number;
  created_with_partial_recipients: number;
  calendar_failed: number;
  communication_failed: number;
  notification_failed: number;
  email_queue_failed: number;
}

/** Raw candidate from the eligibility query */
interface EscalationCandidate {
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
  escalation_after_due_days: number;
  assigned_user_id: string | null;
  assigned_department_id: string | null;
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

/** Resolved escalation recipient with role context */
interface EscalationRecipient {
  user_id: string;
  role: 'assignee' | 'department_owner';
  user: RecipientUser;
}

// ─── Constants ────────────────────────────────────────────────────────────────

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



// ─── Main Processor ───────────────────────────────────────────────────────────

/**
 * Process project activity escalations.
 *
 * Called by the existing cron handler within isolated error handling.
 * Scans eligible overdue activities, calculates escalation dates using project
 * working calendars, and creates communications for those that are due.
 *
 * @param db - D1 database connection
 * @returns Processing summary for observability
 */
export async function processProjectActivityEscalations(
  db: D1Database,
): Promise<ActivityEscalationProcessingResult> {
  const result: ActivityEscalationProcessingResult = {
    scanned: 0,
    eligible: 0,
    created: 0,
    deduplicated: 0,
    skipped: 0,
    missing_assignee: 0,
    missing_department: 0,
    missing_team_mapping: 0,
    missing_primary_owner: 0,
    no_valid_recipients: 0,
    created_with_partial_recipients: 0,
    calendar_failed: 0,
    communication_failed: 0,
    notification_failed: 0,
    email_queue_failed: 0,
  };

  const currentDate = getCurrentBusinessDate();

  // ─── Step 1: Query eligible candidates ────────────────────────────────────
  const candidates = await queryEscalationCandidates(db);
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

  // ─── Step 3: Cache for calendar results ───────────────────────────────────
  const calendarCache = new Map<string, string | null>();

  // ─── Step 4: Process each candidate ───────────────────────────────────────
  for (const candidate of candidates) {
    try {
      // 4a. Defensive overdue invariant: current date MUST be strictly after planned_finish
      if (currentDate <= candidate.planned_finish) {
        result.skipped++;
        continue;
      }

      // 4b. Check if parent activity (rollup) — pure rollup parents excluded
      if (candidate.is_milestone === 1 || candidate.estimated_duration_days === 0) {
        const childCheck = await db.prepare(
          `SELECT 1 FROM project_tasks WHERE parent_task_id = ? AND company_id = ? LIMIT 1`
        ).bind(candidate.task_id, candidate.company_id).first();

        if (childCheck && (candidate.is_milestone === 1 || candidate.estimated_duration_days === 0)) {
          result.skipped++;
          continue;
        }
      }

      // 4c. Calculate effective escalation date using Working Calendar
      const cacheKey = `${candidate.calendar_id}:${candidate.planned_finish}:${candidate.escalation_after_due_days}`;
      let effectiveEscalationDate: string | null;

      if (calendarCache.has(cacheKey)) {
        effectiveEscalationDate = calendarCache.get(cacheKey)!;
      } else {
        const calcResult = await calculateEscalationDate(
          db,
          candidate.calendar_id,
          candidate.planned_finish,
          candidate.escalation_after_due_days,
        );

        if (!calcResult.success) {
          calendarCache.set(cacheKey, null);
          result.calendar_failed++;
          continue;
        }

        effectiveEscalationDate = calcResult.data!;
        calendarCache.set(cacheKey, effectiveEscalationDate);
      }

      if (!effectiveEscalationDate) {
        result.calendar_failed++;
        continue;
      }

      // 4d. Check if current date >= effective escalation date (eligible to fire)
      if (currentDate < effectiveEscalationDate) {
        result.skipped++;
        continue;
      }

      result.eligible++;

      // 4e. Idempotency check — use effective_due_date (planned_finish) as identity component
      const idempotencyKey = generateIdempotencyKey(
        candidate.project_id,
        candidate.task_id,
        'escalation',
        candidate.planned_finish,
      );

      const alreadySent = await isAutomaticEventSent(db, idempotencyKey);
      if (alreadySent) {
        result.deduplicated++;
        continue;
      }

      // 4f. Fresh state re-check: Re-read CURRENT status, assignee, department, planned_finish
      const freshState = await db.prepare(
        `SELECT status, assigned_user_id, assigned_department_id, planned_finish, progress_percentage
         FROM project_tasks WHERE id = ? AND company_id = ?`
      ).bind(candidate.task_id, candidate.company_id).first<{
        status: string;
        assigned_user_id: string | null;
        assigned_department_id: string | null;
        planned_finish: string | null;
        progress_percentage: number;
      }>();

      if (!freshState) {
        result.skipped++;
        continue;
      }

      // Status re-check: terminal statuses prevent escalation
      if (freshState.status === 'completed' || freshState.status === 'skipped') {
        result.skipped++;
        continue;
      }

      // planned_finish change check: if schedule changed, recalculate eligibility
      if (freshState.planned_finish !== candidate.planned_finish) {
        // Schedule changed between scan and processing
        // The new schedule will be picked up on the next cycle with a fresh idempotency key
        result.skipped++;
        continue;
      }

      // 4g. Resolve recipients: assignee + department primary owner
      const recipients = await resolveEscalationRecipients(
        db,
        candidate.company_id,
        candidate.project_id,
        freshState.assigned_user_id,
        freshState.assigned_department_id,
        userMap,
        result,
      );

      // No valid recipients → do NOT consume event (retryable)
      if (recipients.length === 0) {
        result.no_valid_recipients++;
        continue;
      }

      // 4h. Calculate overdue working days for display
      const overdueWorkingDays = await calculateOverdueWorkingDays(
        db,
        candidate.calendar_id,
        candidate.planned_finish,
        currentDate,
      );

      // 4i. Build communication content
      const subject = `Activity Escalation: ${candidate.task_name} — ${candidate.project_name}`;
      const message = buildEscalationMessage(candidate, freshState, currentDate, overdueWorkingDays);

      // 4j. Build recipient inputs (deduplicated)
      const recipientInputs = recipients.map(r => ({
        user_id: r.user_id,
        recipient_type: r.role === 'assignee' ? 'to' as const : 'cc' as const,
        delivery_channel: 'both' as const,
      }));

      // Track if we have partial recipients
      const hasAssignee = recipients.some(r => r.role === 'assignee');
      const hasDeptOwner = recipients.some(r => r.role === 'department_owner');
      const isPartialRecipients = !hasAssignee || !hasDeptOwner;

      // 4k. Create Activity Communication via Phase 8.1 service
      const commInput: SendCommunicationInput = {
        project_id: candidate.project_id,
        task_id: candidate.task_id,
        communication_type: 'escalation',
        communication_source: 'automatic',
        subject,
        message,
        send_in_app: true,
        send_email: true,
        recipients: recipientInputs,
        effective_due_date: candidate.planned_finish,
        sent_by: 'system',
      };

      const commResult = await recordCommunication(db, candidate.company_id, commInput);

      if (!commResult.success) {
        if (commResult.error?.includes('already sent') || commResult.error?.includes('idempotency')) {
          result.deduplicated++;
        } else {
          result.communication_failed++;
        }
        continue;
      }

      // 4l. Create in-app notifications + queue emails for each recipient
      let allNotifSuccess = true;
      let allEmailSuccess = true;
      let anyNotifSuccess = false;
      let anyEmailSuccess = false;

      for (const recipient of recipients) {
        // In-app notification
        const notifSuccess = await createInAppNotification(
          db,
          candidate.company_id,
          candidate.project_id,
          candidate.task_id,
          recipient.user_id,
          candidate.task_name,
          candidate.planned_finish,
          overdueWorkingDays,
        );

        if (!notifSuccess) {
          allNotifSuccess = false;
          result.notification_failed++;
          await updateRecipientStatus(db, commResult.data!.id, recipient.user_id, 'in_app', 'failed');
        } else {
          anyNotifSuccess = true;
          await updateRecipientStatus(db, commResult.data!.id, recipient.user_id, 'in_app', 'created');
        }

        // Get the recipient record ID for queue linkage (Phase 8.4)
        const recipientRecord = await db.prepare(
          `SELECT id FROM activity_communication_recipients WHERE communication_id = ? AND recipient_user_id = ? LIMIT 1`
        ).bind(commResult.data!.id, recipient.user_id).first<{ id: string }>();

        // Email queue
        const emailSuccess = await queueEscalationEmail(
          db,
          candidate.company_id,
          candidate.project_id,
          recipient.user.email,
          subject,
          buildEscalationEmailHtml(candidate, freshState, recipient.user.name, currentDate, overdueWorkingDays),
          commResult.data!.id,
          recipientRecord?.id || '',
        );

        if (!emailSuccess) {
          allEmailSuccess = false;
          result.email_queue_failed++;
          await updateRecipientStatus(db, commResult.data!.id, recipient.user_id, 'email', 'failed');
        } else {
          anyEmailSuccess = true;
          // email_status stays 'queued' (already set by recordCommunication)
        }
      }

      // 4m. Update communication delivery_status based on aggregate channel results
      let deliveryStatus: 'pending' | 'partial' | 'sent' | 'failed';

      const anyChannelSucceeded = anyNotifSuccess || anyEmailSuccess;
      const allChannelsFailed = !anyNotifSuccess && !anyEmailSuccess;

      if (allChannelsFailed) {
        deliveryStatus = 'failed';
      } else if (anyNotifSuccess && anyEmailSuccess && allNotifSuccess && allEmailSuccess) {
        // All channels initiated: in-app created + emails queued → pending (email not yet accepted by Brevo)
        deliveryStatus = 'pending';
      } else if (anyChannelSucceeded) {
        // At least one channel succeeded/initiated but at least one failed
        deliveryStatus = 'partial';
      } else {
        deliveryStatus = 'failed';
      }

      await db.prepare(
        `UPDATE activity_communications SET delivery_status = ? WHERE id = ?`
      ).bind(deliveryStatus, commResult.data!.id).run();

      result.created++;
      if (isPartialRecipients) {
        result.created_with_partial_recipients++;
      }

    } catch (err: any) {
      // Individual activity failure does not abort the batch
      result.communication_failed++;
      console.error(`[ActivityEscalation] Failed processing task ${candidate.task_id}: ${err.message}`);
    }
  }

  return result;
}



// ─── Eligible Activity Query ──────────────────────────────────────────────────

/**
 * Query all potentially eligible escalation candidates.
 *
 * Aggressive SQL-level filtering:
 *   - notify_assignee = 1 (master toggle for automatic communications)
 *   - escalation_after_due_days IS NOT NULL
 *   - planned_finish IS NOT NULL
 *   - planned_finish < current date (only overdue activities)
 *   - status NOT IN ('completed', 'skipped') — terminal statuses excluded
 *   - Joins projects for calendar_id and project details
 *   - Only active/planning projects (not on_hold, completed, cancelled, archived)
 *   - Limits to MAX_CANDIDATES_PER_CYCLE
 */
async function queryEscalationCandidates(db: D1Database): Promise<EscalationCandidate[]> {
  const currentDate = getCurrentBusinessDate();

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
      pt.escalation_after_due_days,
      pt.assigned_user_id,
      pt.assigned_department_id,
      pt.progress_percentage,
      pt.is_milestone,
      pt.estimated_duration_days
    FROM project_tasks pt
    JOIN projects p ON pt.project_id = p.id AND pt.company_id = p.company_id
    WHERE pt.notify_assignee = 1
      AND pt.escalation_after_due_days IS NOT NULL
      AND pt.planned_finish IS NOT NULL
      AND pt.planned_finish < ?
      AND pt.status NOT IN ('completed', 'skipped')
      AND p.status IN ('planning', 'active')
    ORDER BY pt.planned_finish ASC
    LIMIT ?
  `).bind(currentDate, MAX_CANDIDATES_PER_CYCLE).all<EscalationCandidate>();

  return rows.results || [];
}


// ─── Recipient Resolution ─────────────────────────────────────────────────────

/**
 * Resolve escalation recipients: current assignee + department primary owner.
 *
 * Handles all partial-availability cases:
 *   - Both present: deduplicate if same user
 *   - Assignee only: still valid (send to assignee)
 *   - Primary owner only: still valid (unassigned overdue = important)
 *   - Neither present: return empty (event NOT consumed)
 *
 * Validates:
 *   - User belongs to correct company
 *   - User is active
 *   - Team mapping belongs to correct project and company
 */
async function resolveEscalationRecipients(
  db: D1Database,
  companyId: string,
  projectId: string,
  assignedUserId: string | null,
  assignedDepartmentId: string | null,
  userMap: Map<string, RecipientUser>,
  result: ActivityEscalationProcessingResult,
): Promise<EscalationRecipient[]> {
  const recipients: EscalationRecipient[] = [];
  const seenUserIds = new Set<string>();

  // Resolve assignee
  if (assignedUserId) {
    let user = userMap.get(assignedUserId);
    if (!user) {
      // User not in batch cache — load individually (reassignment after batch)
      const freshUser = await db.prepare(
        `SELECT id, email, first_name || ' ' || last_name AS name, company_id
         FROM users WHERE id = ? AND is_active = 1`
      ).bind(assignedUserId).first<RecipientUser>();

      if (freshUser) {
        user = freshUser;
        userMap.set(assignedUserId, user);
      }
    }

    if (user && user.company_id === companyId) {
      recipients.push({ user_id: user.id, role: 'assignee', user });
      seenUserIds.add(user.id);
    } else {
      result.missing_assignee++;
    }
  } else {
    result.missing_assignee++;
  }

  // Resolve department primary owner
  if (assignedDepartmentId) {
    const mapping = await db.prepare(
      `SELECT primary_owner_id FROM project_team_mappings
       WHERE project_id = ? AND department_id = ? AND company_id = ?`
    ).bind(projectId, assignedDepartmentId, companyId).first<{ primary_owner_id: string | null }>();

    if (!mapping) {
      result.missing_team_mapping++;
    } else if (!mapping.primary_owner_id) {
      result.missing_primary_owner++;
    } else {
      // Deduplication: skip if same as assignee
      if (!seenUserIds.has(mapping.primary_owner_id)) {
        let ownerUser = userMap.get(mapping.primary_owner_id);
        if (!ownerUser) {
          const freshOwner = await db.prepare(
            `SELECT id, email, first_name || ' ' || last_name AS name, company_id
             FROM users WHERE id = ? AND is_active = 1`
          ).bind(mapping.primary_owner_id).first<RecipientUser>();

          if (freshOwner) {
            ownerUser = freshOwner;
            userMap.set(mapping.primary_owner_id, ownerUser);
          }
        }

        if (ownerUser && ownerUser.company_id === companyId) {
          recipients.push({ user_id: ownerUser.id, role: 'department_owner', user: ownerUser });
          seenUserIds.add(ownerUser.id);
        } else {
          result.missing_primary_owner++;
        }
      }
      // If seenUserIds already has the primary_owner_id, it's the same as assignee → deduplicated (not an error)
    }
  } else {
    result.missing_department++;
  }

  return recipients;
}


// ─── Overdue Working Days Calculation ─────────────────────────────────────────

/**
 * Calculate overdue working days between planned_finish and current date.
 * Uses the Project Working Calendar for accuracy.
 *
 * Returns the count of working days the activity is overdue.
 * If calculation fails, returns 0 (non-critical display field).
 */
async function calculateOverdueWorkingDays(
  db: D1Database,
  calendarId: string,
  plannedFinish: string,
  currentDate: string,
): Promise<number> {
  try {
    // countWorkingDays counts working days from start to end (inclusive of start, exclusive logic varies)
    // We want days AFTER planned_finish up to currentDate
    const result = await countWorkingDays(db, calendarId, plannedFinish, currentDate);
    if (!result.success || !result.data) return 0;
    // Subtract 1 because planned_finish itself is not an overdue day
    // (the activity is overdue starting the day AFTER planned_finish)
    return Math.max(0, result.data.working_days - 1);
  } catch {
    return 0;
  }
}


// ─── Batch User Loading ───────────────────────────────────────────────────────

/**
 * Load user details in batch to avoid N+1 queries.
 */
async function batchLoadUsers(db: D1Database, userIds: string[]): Promise<Map<string, RecipientUser>> {
  const map = new Map<string, RecipientUser>();
  if (userIds.length === 0) return map;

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
 * Create an in-app notification for an escalation recipient.
 *
 * Uses the EXISTING notifications table with the same structure as Phase 8.2.
 * Notification type: 'project_activity_escalated'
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
  overdueWorkingDays: number,
): Promise<boolean> {
  try {
    const notifId = generateId();
    const title = 'Activity Escalation';
    const message = `${taskName} is overdue${overdueWorkingDays > 0 ? ` by ${overdueWorkingDays} working day${overdueWorkingDays > 1 ? 's' : ''}` : ''} and requires attention.`;
    const link = `/workspace/projects/${projectId}#activities`;

    await db.prepare(
      `INSERT INTO notifications (id, company_id, user_id, project_id, type, title, message, link, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
    ).bind(
      notifId,
      companyId,
      userId,
      projectId,
      'project_activity_escalated',
      title,
      message,
      link,
      nowISO(),
    ).run();

    return true;
  } catch (err: any) {
    console.error(`[ActivityEscalation] In-app notification failed for task ${taskId}, user ${userId}: ${err.message}`);
    return false;
  }
}


// ─── Email Queue ──────────────────────────────────────────────────────────────

/**
 * Queue an escalation email using the EXISTING email_queue table.
 *
 * Does NOT send directly via Brevo — the existing processEmailQueue() in
 * the cron handles actual delivery. Consistent with Phase 8.2.
 */
async function queueEscalationEmail(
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
      'project_activity_escalated',
      subject,
      bodyHtml,
      nowISO(),
      communicationId,
      recipientId,
    ).run();

    return true;
  } catch (err: any) {
    console.error(`[ActivityEscalation] Email queue failed for ${recipientEmail}: ${err.message}`);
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
 * Build the escalation message body (plain text for communication record).
 */
function buildEscalationMessage(
  candidate: EscalationCandidate,
  freshState: { status: string; progress_percentage: number },
  currentDate: string,
  overdueWorkingDays: number,
): string {
  const lines: string[] = [];
  lines.push(`${candidate.task_name} is overdue and requires attention.`);
  lines.push('');
  lines.push(`Project: ${candidate.project_name} (${candidate.project_number})`);
  lines.push(`Activity: ${candidate.task_name}`);
  lines.push(`Planned Finish: ${formatDisplayDate(candidate.planned_finish)}`);
  lines.push(`Current Status: ${formatStatus(freshState.status)}`);
  lines.push(`Progress: ${freshState.progress_percentage}%`);
  if (overdueWorkingDays > 0) {
    lines.push(`Overdue: ${overdueWorkingDays} working day${overdueWorkingDays > 1 ? 's' : ''}`);
  }
  lines.push('');
  lines.push('This activity requires immediate attention.');

  return lines.join('\n');
}

/**
 * Build a simple HTML email body for the escalation.
 * Phase 8.4 will implement polished Brevo templates.
 * This provides a functional default for 8.3.
 */
function buildEscalationEmailHtml(
  candidate: EscalationCandidate,
  freshState: { status: string; progress_percentage: number },
  recipientName: string,
  currentDate: string,
  overdueWorkingDays: number,
): string {
  const overdueText = overdueWorkingDays > 0
    ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Overdue</td><td style="padding:10px 0;font-weight:500;color:#dc2626">${overdueWorkingDays} working day${overdueWorkingDays > 1 ? 's' : ''}</td></tr>`
    : '';

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f4f4f5;color:#18181b">
<div style="max-width:600px;margin:0 auto;padding:32px 16px">
  <div style="background:#fff;border-radius:12px;border:1px solid #fecaca;padding:32px">
    <h1 style="font-size:20px;margin:0 0 8px;color:#dc2626">Activity Escalation</h1>
    <p style="color:#71717a;font-size:14px;margin:0 0 24px">Hi ${escHtml(recipientName)},</p>
    <p style="font-size:14px;line-height:1.6;margin:0 0 20px"><strong>${escHtml(candidate.task_name)}</strong> is overdue and requires attention.</p>
    <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:24px">
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Project</td><td style="padding:10px 0;font-weight:500">${escHtml(candidate.project_name)} (${escHtml(candidate.project_number)})</td></tr>
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Activity</td><td style="padding:10px 0">${escHtml(candidate.task_name)}</td></tr>
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Planned Finish</td><td style="padding:10px 0">${formatDisplayDate(candidate.planned_finish)}</td></tr>
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Status</td><td style="padding:10px 0">${formatStatus(freshState.status)}</td></tr>
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Progress</td><td style="padding:10px 0">${freshState.progress_percentage}%</td></tr>
      ${overdueText}
    </table>
    <a href="https://mfgcal.com/workspace/projects/${candidate.project_id}#activities" style="display:inline-block;padding:12px 24px;background:#dc2626;color:#fff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:500">View Activity</a>
  </div>
  <p style="text-align:center;font-size:12px;color:#a1a1aa;margin:16px 0 0">Sent by <a href="https://mfgcal.com" style="color:#6366f1;text-decoration:none">MfgCal</a></p>
</div></body></html>`;
}
