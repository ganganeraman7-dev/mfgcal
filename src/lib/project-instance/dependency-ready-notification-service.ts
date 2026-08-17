/**
 * Dependency-Ready Notification Service — Phase 10.8
 *
 * Event-driven notifications for activities that become ready (all predecessors completed).
 * Integrates with existing Activity Communication architecture (Phase 8.x).
 *
 * Responsibilities:
 *   - Identify successor activities after a predecessor completes
 *   - Evaluate ALL-predecessor-readiness (not single-predecessor)
 *   - Notify the CURRENT assigned user (respects reassignment)
 *   - Create activity_communications record with idempotency
 *   - Queue email via existing email_queue pipeline
 *   - Create in-app notification
 *   - Enforce tenant isolation
 *
 * Architectural constraints:
 *   - Communication failure NEVER blocks the completion operation
 *   - Notification fires ONLY when ALL predecessors are completed
 *   - Uses existing email_queue → Brevo → delivery status pipeline
 *   - No N+1 queries — batch-loads successor data
 *   - Does NOT implement scheduling logic (Phase 11)
 *   - Does NOT modify activity status or dates
 *   - Phase 9 services remain frozen
 *
 * Trigger points:
 *   - updateActivityStatus() after new_status === 'completed'
 *   - approveActivity() after task set to 'completed'
 */

// ─── Types ────────────────────────────────────────────────────────────────────

/** Result of successor evaluation for a single successor */
export interface SuccessorEvaluationResult {
  task_id: string;
  task_name: string;
  is_ready: boolean;
  reason?: string;
  assigned_user_id: string | null;
  notified: boolean;
  error?: string;
}

/** Overall result of notifyEligibleSuccessors */
export interface DependencyReadyResult {
  predecessor_task_id: string;
  successors_evaluated: number;
  notifications_sent: number;
  notifications_skipped: number;
  notifications_failed: number;
  details: SuccessorEvaluationResult[];
}

/** Predecessor info for notification content */
interface CompletedPredecessorInfo {
  task_id: string;
  task_name: string;
  task_code: string | null;
}

/** Successor task with full context for notification */
interface SuccessorTaskContext {
  task_id: string;
  task_name: string;
  task_code: string | null;
  status: string;
  assigned_user_id: string | null;
  assigned_department_id: string | null;
  planned_start: string | null;
  planned_finish: string | null;
  priority: string | null;
  project_id: string;
  dependency_type: string;
}

/** Project context for notification */
interface ProjectContext {
  project_name: string;
  project_number: string;
  deadline: string | null;
}

/** Validated user for notification */
interface RecipientUser {
  id: string;
  email: string;
  name: string;
  company_id: string;
  is_active: number;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const BASE_URL = 'https://mfgcal.com';

// Terminal statuses — successors in these states should NOT receive notifications
const TERMINAL_STATUSES = ['completed', 'skipped', 'cancelled'];

// ─── Utility Functions ────────────────────────────────────────────────────────

function generateId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(21));
  return Array.from(bytes).map(b => b.toString(36)).join('').slice(0, 21);
}

function nowISO(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

function escHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDisplayDate(dateStr: string): string {
  try {
    const [year, month, day] = dateStr.split('-').map(Number);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${day} ${months[month - 1]} ${year}`;
  } catch {
    return dateStr;
  }
}

function formatStatus(status: string): string {
  return status.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

// ─── Idempotency Key ─────────────────────────────────────────────────────────

/**
 * Generate idempotency key for dependency-ready notifications.
 *
 * Format: auto:{project_id}:{successor_task_id}:dependency_ready:{predecessor_task_id}
 *
 * This ensures:
 *   - Each unique predecessor completion → successor notification pair is tracked
 *   - A repeated completion event (same predecessor) is deduplicated
 *   - Different predecessors completing generate distinct keys (but notification only
 *     fires when ALL are satisfied, so typically only the LAST one triggers)
 *
 * NOTE: We use the predecessor that triggered the evaluation, not "all predecessors",
 * because the ALL-check is computed at notification time. If the same predecessor's
 * completion is re-processed, the idempotency key prevents a duplicate.
 */
export function generateDependencyReadyIdempotencyKey(
  projectId: string,
  successorTaskId: string,
  predecessorTaskId: string,
): string {
  return `auto:${projectId}:${successorTaskId}:dependency_ready:${predecessorTaskId}`;
}

// ─── Core Function ────────────────────────────────────────────────────────────

/**
 * Evaluate and notify eligible successor activities after a predecessor completes.
 *
 * Called after:
 *   - updateActivityStatus() → new_status === 'completed'
 *   - approveActivity() → task set to 'completed'
 *
 * For each successor:
 *   1. Check if successor is in a non-terminal state
 *   2. Check if ALL required predecessors are now completed
 *   3. Check if successor has an assigned user
 *   4. Check idempotency (not already notified for this event)
 *   5. Create communication + in-app + email queue
 *
 * Errors in notification creation NEVER propagate to the caller.
 * Each successor is processed independently with isolated error handling.
 */
export async function notifyEligibleSuccessors(
  db: D1Database,
  companyId: string,
  completedTaskId: string,
  projectId: string,
): Promise<DependencyReadyResult> {
  const result: DependencyReadyResult = {
    predecessor_task_id: completedTaskId,
    successors_evaluated: 0,
    notifications_sent: 0,
    notifications_skipped: 0,
    notifications_failed: 0,
    details: [],
  };

  try {
    // ── Step 1: Load predecessor info (for notification content) ───────────────
    const predecessorInfo = await db.prepare(
      `SELECT id, task_name, task_code FROM project_tasks
       WHERE id = ? AND company_id = ?`
    ).bind(completedTaskId, companyId).first<CompletedPredecessorInfo>();

    if (!predecessorInfo) {
      return result; // Completed task not found (should not happen)
    }

    // ── Step 2: Find all successor tasks of the completed predecessor ─────────
    const successorsResult = await db.prepare(
      `SELECT ptd.successor_task_id as task_id, ptd.dependency_type,
              pt.task_name, pt.task_code, pt.status, pt.assigned_user_id,
              pt.assigned_department_id, pt.planned_start, pt.planned_finish,
              pt.priority, pt.project_id
       FROM project_task_dependencies ptd
       JOIN project_tasks pt ON pt.id = ptd.successor_task_id
       WHERE ptd.predecessor_task_id = ? AND ptd.company_id = ? AND ptd.is_active = 1
         AND pt.company_id = ?`
    ).bind(completedTaskId, companyId, companyId).all<SuccessorTaskContext>();

    const successors = successorsResult.results || [];
    if (successors.length === 0) {
      return result; // No successors — nothing to notify
    }

    result.successors_evaluated = successors.length;

    // ── Step 3: Load project context (for notification content) ───────────────
    const projectCtx = await db.prepare(
      `SELECT project_name, project_number, deadline
       FROM projects WHERE id = ? AND company_id = ?`
    ).bind(projectId, companyId).first<ProjectContext>();

    if (!projectCtx) {
      return result; // Project not found (should not happen)
    }

    // ── Step 4: Batch-load ALL predecessor statuses for all eligible successors ─
    // Single query replaces N per-successor queries (bounded N+1 optimization).
    const eligibleSuccessorIds = successors
      .filter(s => !TERMINAL_STATUSES.includes(s.status) && s.assigned_user_id)
      .map(s => s.task_id);

    // Build predecessor readiness map: successor_task_id → { all_satisfied: boolean }
    const predecessorReadinessMap = new Map<string, boolean>();

    if (eligibleSuccessorIds.length > 0) {
      const placeholders = eligibleSuccessorIds.map(() => '?').join(',');
      const allPredsResult = await db.prepare(
        `SELECT ptd.successor_task_id, pt.status
         FROM project_task_dependencies ptd
         JOIN project_tasks pt ON pt.id = ptd.predecessor_task_id
         WHERE ptd.successor_task_id IN (${placeholders})
           AND ptd.company_id = ? AND ptd.is_active = 1`
      ).bind(...eligibleSuccessorIds, companyId).all<{ successor_task_id: string; status: string }>();

      // Group by successor and evaluate readiness
      const predsBySuccessor = new Map<string, string[]>();
      for (const row of (allPredsResult.results || [])) {
        const existing = predsBySuccessor.get(row.successor_task_id) || [];
        existing.push(row.status);
        predsBySuccessor.set(row.successor_task_id, existing);
      }

      for (const successorId of eligibleSuccessorIds) {
        const statuses = predsBySuccessor.get(successorId) || [];
        const allSatisfied = statuses.length > 0 && statuses.every(
          s => s === 'completed' || s === 'skipped'
        );
        predecessorReadinessMap.set(successorId, allSatisfied);
      }
    }

    // ── Step 5: For each successor, evaluate readiness and notify ──────────────
    for (const successor of successors) {
      const detail: SuccessorEvaluationResult = {
        task_id: successor.task_id,
        task_name: successor.task_name,
        is_ready: false,
        assigned_user_id: successor.assigned_user_id,
        notified: false,
      };

      try {
        // Skip terminal successors
        if (TERMINAL_STATUSES.includes(successor.status)) {
          detail.reason = `Successor already in terminal state: ${successor.status}`;
          result.notifications_skipped++;
          result.details.push(detail);
          continue;
        }

        // Skip if no assigned user
        if (!successor.assigned_user_id) {
          detail.reason = 'No assigned user';
          result.notifications_skipped++;
          result.details.push(detail);
          continue;
        }

        // Check ALL predecessors of this successor are completed (from batch)
        const allSatisfied = predecessorReadinessMap.get(successor.task_id) || false;

        if (!allSatisfied) {
          detail.reason = 'Not all predecessors completed';
          result.notifications_skipped++;
          result.details.push(detail);
          continue;
        }

        // All predecessors satisfied → successor is READY
        detail.is_ready = true;

        // Check idempotency
        const idempotencyKey = generateDependencyReadyIdempotencyKey(
          projectId, successor.task_id, completedTaskId,
        );
        const existing = await db.prepare(
          `SELECT 1 FROM activity_communications WHERE idempotency_key = ? LIMIT 1`
        ).bind(idempotencyKey).first();

        if (existing) {
          detail.reason = 'Already notified (idempotency)';
          detail.notified = true; // Was notified previously
          result.notifications_skipped++;
          result.details.push(detail);
          continue;
        }

        // Validate recipient user
        const recipientUser = await loadAndValidateUser(db, successor.assigned_user_id, companyId);
        if (!recipientUser) {
          detail.reason = 'Assigned user not found, inactive, or cross-company';
          result.notifications_skipped++;
          result.details.push(detail);
          continue;
        }

        // ── Create notification ─────────────────────────────────────────────
        const notifSuccess = await createDependencyReadyNotification(db, {
          company_id: companyId,
          project_id: projectId,
          project_name: projectCtx.project_name,
          project_number: projectCtx.project_number,
          project_deadline: projectCtx.deadline,
          task_id: successor.task_id,
          task_name: successor.task_name,
          task_code: successor.task_code,
          planned_start: successor.planned_start,
          planned_finish: successor.planned_finish,
          priority: successor.priority,
          status: successor.status,
          department_name: null, // Will be resolved below
          assigned_user_id: successor.assigned_user_id,
          predecessor_task_name: predecessorInfo.task_name,
          predecessor_task_code: predecessorInfo.task_code,
          idempotency_key: idempotencyKey,
          recipient: recipientUser,
        });

        if (notifSuccess) {
          detail.notified = true;
          result.notifications_sent++;
        } else {
          detail.error = 'Notification creation failed';
          result.notifications_failed++;
        }
      } catch (err: any) {
        detail.error = err.message || 'Unknown error';
        result.notifications_failed++;
        console.error(`[DependencyReady] Failed for successor ${successor.task_id}: ${detail.error}`);
      }

      result.details.push(detail);
    }
  } catch (err: any) {
    // Top-level error — notification failure NEVER blocks completion
    console.error(`[DependencyReady] Top-level failure for predecessor ${completedTaskId}: ${err.message}`);
  }

  return result;
}

// ─── Notification Creation ────────────────────────────────────────────────────

interface DependencyReadyNotificationInput {
  company_id: string;
  project_id: string;
  project_name: string;
  project_number: string;
  project_deadline: string | null;
  task_id: string;
  task_name: string;
  task_code: string | null;
  planned_start: string | null;
  planned_finish: string | null;
  priority: string | null;
  status: string;
  department_name: string | null;
  assigned_user_id: string;
  predecessor_task_name: string;
  predecessor_task_code: string | null;
  idempotency_key: string;
  recipient: RecipientUser;
}

/**
 * Create the full dependency-ready notification:
 *   1. activity_communications record
 *   2. activity_communication_recipients record
 *   3. In-app notification
 *   4. Email queued
 */
async function createDependencyReadyNotification(
  db: D1Database,
  input: DependencyReadyNotificationInput,
): Promise<boolean> {
  try {
    const communicationId = generateId();
    const now = nowISO();
    const subject = `Activity Ready: ${input.task_name} — ${input.project_name}`;
    const message = buildDependencyReadyMessage(input);

    // 1. Create activity_communications record
    await db.prepare(
      `INSERT INTO activity_communications
         (id, company_id, project_id, task_id, communication_type, communication_source,
          subject, message, send_in_app, send_email, delivery_status, idempotency_key,
          effective_due_date, sent_by, created_at)
       VALUES (?, ?, ?, ?, 'dependency_ready', 'automatic', ?, ?, 1, 1, 'pending', ?, ?, 'system', ?)`
    ).bind(
      communicationId, input.company_id, input.project_id, input.task_id,
      subject, message, input.idempotency_key, input.planned_finish || null, now,
    ).run();

    // 2. Create recipient record
    const recipientId = generateId();
    await db.prepare(
      `INSERT INTO activity_communication_recipients
         (id, communication_id, recipient_user_id, recipient_type, delivery_channel,
          in_app_status, email_status, created_at)
       VALUES (?, ?, ?, 'to', 'both', 'pending', 'queued', ?)`
    ).bind(recipientId, communicationId, input.assigned_user_id, now).run();

    // 3. Create in-app notification
    const activityLink = `/workspace/projects/${input.project_id}/activities/${input.task_id}/`;
    const inAppSuccess = await createInAppNotification(db, {
      company_id: input.company_id,
      project_id: input.project_id,
      user_id: input.assigned_user_id,
      title: 'Your Activity is Ready to Start',
      message: `${input.task_name} is now ready — all predecessors have been completed.`,
      link: activityLink,
      type: 'project_activity_dependency_ready',
    });

    if (inAppSuccess) {
      await db.prepare(
        `UPDATE activity_communication_recipients SET in_app_status = 'created' WHERE id = ?`
      ).bind(recipientId).run();
    } else {
      await db.prepare(
        `UPDATE activity_communication_recipients SET in_app_status = 'failed' WHERE id = ?`
      ).bind(recipientId).run();
    }

    // 4. Queue email
    const emailHtml = buildDependencyReadyEmailHtml(input);
    const emailSuccess = await queueDependencyReadyEmail(db, {
      company_id: input.company_id,
      recipient_email: input.recipient.email,
      subject,
      body_html: emailHtml,
      communication_id: communicationId,
      recipient_id: recipientId,
    });

    if (!emailSuccess) {
      await db.prepare(
        `UPDATE activity_communication_recipients SET email_status = 'failed' WHERE id = ?`
      ).bind(recipientId).run();
    }

    // 5. Update delivery status
    const deliveryStatus = calculateDeliveryStatus(inAppSuccess, emailSuccess);
    await db.prepare(
      `UPDATE activity_communications SET delivery_status = ? WHERE id = ?`
    ).bind(deliveryStatus, communicationId).run();

    return true;
  } catch (err: any) {
    console.error(`[DependencyReady] createDependencyReadyNotification failed: ${err.message}`);
    return false;
  }
}

// ─── Email Queue ──────────────────────────────────────────────────────────────

async function queueDependencyReadyEmail(
  db: D1Database,
  input: {
    company_id: string;
    recipient_email: string;
    subject: string;
    body_html: string;
    communication_id: string;
    recipient_id: string;
  },
): Promise<boolean> {
  try {
    const emailId = generateId();
    await db.prepare(
      `INSERT INTO email_queue
         (id, company_id, rfq_id, recipient_email, email_type, subject, body_html,
          status, retry_count, created_at,
          activity_communication_id, activity_communication_recipient_id)
       VALUES (?, ?, NULL, ?, ?, ?, ?, 'pending', 0, ?, ?, ?)`
    ).bind(
      emailId, input.company_id, input.recipient_email,
      'project_activity_dependency_ready', input.subject, input.body_html,
      nowISO(), input.communication_id, input.recipient_id,
    ).run();
    return true;
  } catch (err: any) {
    console.error(`[DependencyReady] Email queue failed: ${err.message}`);
    return false;
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function calculateDeliveryStatus(
  inAppSuccess: boolean,
  emailSuccess: boolean,
): 'pending' | 'partial' | 'sent' | 'failed' {
  if (!inAppSuccess && !emailSuccess) return 'failed';
  if (inAppSuccess && emailSuccess) return 'pending'; // email queued, not yet sent
  return 'partial';
}

/**
 * Load and validate user for notification.
 * Returns null if user doesn't exist, is inactive, or belongs to different company.
 */
async function loadAndValidateUser(
  db: D1Database,
  userId: string,
  companyId: string,
): Promise<RecipientUser | null> {
  const user = await db.prepare(
    `SELECT id, email, name, company_id, status
     FROM users WHERE id = ?`
  ).bind(userId).first<RecipientUser>();

  if (!user) return null;
  if (user.status && user.status !== 'active') return null;
  if (user.company_id !== companyId) {
    console.error(`[DependencyReady] Cross-company recipient blocked: user=${userId} userCompany=${user.company_id} expected=${companyId}`);
    return null;
  }
  if (!user.email || !user.email.includes('@')) return null;

  return user;
}

/**
 * Create an in-app notification.
 * Same pattern as activity-assignment-notification-service.ts.
 */
async function createInAppNotification(
  db: D1Database,
  input: {
    company_id: string;
    project_id: string;
    user_id: string;
    title: string;
    message: string;
    link: string;
    type: string;
  },
): Promise<boolean> {
  try {
    const notifId = generateId();
    await db.prepare(
      `INSERT INTO notifications (id, company_id, user_id, project_id, type, title, message, link, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
    ).bind(
      notifId, input.company_id, input.user_id, input.project_id,
      input.type, input.title, input.message, input.link || null, nowISO(),
    ).run();
    return true;
  } catch (err: any) {
    console.error(`[DependencyReady] In-app notification failed: ${err.message}`);
    return false;
  }
}

// ─── Message Builders ─────────────────────────────────────────────────────────

function buildDependencyReadyMessage(input: DependencyReadyNotificationInput): string {
  const parts = [`Your activity "${input.task_name}" is now ready to start.`];
  parts.push(`All required predecessors have been completed.`);
  parts.push(`Project: ${input.project_name} (${input.project_number})`);
  parts.push(`Completed Predecessor: ${input.predecessor_task_name}`);
  if (input.planned_start) parts.push(`Planned Start: ${input.planned_start}`);
  if (input.planned_finish) parts.push(`Target Finish: ${input.planned_finish}`);
  if (input.project_deadline) parts.push(`Project Deadline: ${input.project_deadline}`);
  return parts.join('\n');
}

// ─── Email HTML Template ──────────────────────────────────────────────────────

/**
 * Build HTML email for dependency-ready notification.
 * Uses MfgCal branding consistent with Phase 8.5 templates.
 *
 * Includes:
 *   - Project name/number
 *   - Activity name
 *   - Completed predecessor
 *   - Planned start
 *   - Target finish
 *   - Project deadline
 *   - Direct Activity Workspace link
 */
export function buildDependencyReadyEmailHtml(input: DependencyReadyNotificationInput): string {
  const activityLink = `${BASE_URL}/workspace/projects/${input.project_id}/activities/${input.task_id}/`;

  const predecessorRow = `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Completed Predecessor</td><td style="padding:10px 0">${escHtml(input.predecessor_task_name)}${input.predecessor_task_code ? ` (${escHtml(input.predecessor_task_code)})` : ''}</td></tr>`;

  const startRow = input.planned_start
    ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Planned Start</td><td style="padding:10px 0">${formatDisplayDate(input.planned_start)}</td></tr>`
    : '';
  const finishRow = input.planned_finish
    ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Target Finish</td><td style="padding:10px 0;font-weight:600">${formatDisplayDate(input.planned_finish)}</td></tr>`
    : '';
  const deadlineRow = input.project_deadline
    ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Project Deadline</td><td style="padding:10px 0;color:#dc2626;font-weight:500">${formatDisplayDate(input.project_deadline)}</td></tr>`
    : '';
  const priorityRow = input.priority
    ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Priority</td><td style="padding:10px 0">${escHtml(formatStatus(input.priority))}</td></tr>`
    : '';

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f4f4f5;color:#18181b">
<div style="max-width:600px;margin:0 auto;padding:32px 16px">
  <div style="background:#fff;border-radius:12px;border:1px solid #e4e4e7;padding:32px">
    <div style="background:#ecfdf5;border:1px solid #a7f3d0;border-radius:8px;padding:12px 16px;margin-bottom:24px">
      <p style="margin:0;font-size:14px;color:#065f46;font-weight:500">✅ Your activity is now ready to start</p>
    </div>
    <h1 style="font-size:20px;margin:0 0 8px;color:#18181b">${escHtml(input.task_name)}</h1>
    <p style="color:#71717a;font-size:14px;margin:0 0 24px">Hi ${escHtml(input.recipient.name)},</p>
    <p style="font-size:14px;line-height:1.6;margin:0 0 20px">All required predecessor activities have been completed. Your activity is now ready for execution.</p>
    <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:24px">
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Project</td><td style="padding:10px 0;font-weight:500">${escHtml(input.project_name)} (${escHtml(input.project_number)})</td></tr>
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Activity</td><td style="padding:10px 0">${escHtml(input.task_name)}${input.task_code ? ` (${escHtml(input.task_code)})` : ''}</td></tr>
      ${predecessorRow}${startRow}${finishRow}${deadlineRow}${priorityRow}
    </table>
    <a href="${activityLink}" style="display:inline-block;padding:12px 24px;background:#059669;color:#fff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:500">Start Activity →</a>
  </div>
  <p style="text-align:center;font-size:12px;color:#a1a1aa;margin:16px 0 0">Sent by <a href="${BASE_URL}" style="color:#6366f1;text-decoration:none">MfgCal</a></p>
</div></body></html>`;
}
