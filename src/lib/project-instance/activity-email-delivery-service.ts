/**
 * Activity Email Delivery Service — Phase 8.4
 *
 * Email delivery status synchronization between email_queue and
 * activity_communications. Called by cron processEmailQueue after
 * each email send attempt to propagate delivery status into the
 * communication tracking system.
 *
 * Responsibilities:
 *   - Propagate email_queue status changes to activity_communication_recipients
 *   - Recalculate aggregate delivery_status on activity_communications
 *   - Recover orphaned recipients that lack an active email_queue item
 *   - Build HTML email content from stored communication data
 *
 * Architectural constraints:
 *   - All operations scoped by company_id (tenant isolation)
 *   - No circular imports from activity-reminder-processor or activity-escalation-processor
 *   - Internal engine functions — no ServiceResult wrapper
 *   - email_status semantics:
 *       'queued'  = inserted into email_queue, Brevo has NOT received it
 *       'sent'    = Brevo API accepted it (NOT mailbox delivery proof)
 *       'failed'  = terminal failure after exhausting retries (retry_count >= 3)
 *
 * Prerequisites (migration 096):
 *   - email_queue.activity_communication_id (TEXT, nullable, FK)
 *   - email_queue.activity_communication_recipient_id (TEXT, nullable, FK)
 *   - email_queue.email_error (TEXT, nullable)
 */

// ─── Constants ────────────────────────────────────────────────────────────────

const BASE_URL = 'https://mfgcal.com';

// ─── Utility Functions ────────────────────────────────────────────────────────

/** Generate a unique ID. */
function generateId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(21));
  return Array.from(bytes).map(b => b.toString(36)).join('').slice(0, 21);
}

/** Current timestamp in ISO-like format for D1 storage. */
function nowISO(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

/** Escape HTML characters for safe email rendering. */
export function escHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Format a YYYY-MM-DD date for display. */
export function formatDisplayDate(dateStr: string): string {
  try {
    const [year, month, day] = dateStr.split('-').map(Number);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${day} ${months[month - 1]} ${year}`;
  } catch {
    return dateStr;
  }
}

/** Format a status code for display (snake_case → Title Case). */
export function formatStatus(status: string): string {
  return status.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

// ─── Types (internal) ─────────────────────────────────────────────────────────

interface EmailQueueItem {
  id: string;
  company_id: string;
  status: string;
  activity_communication_id: string | null;
  activity_communication_recipient_id: string | null;
  email_error: string | null;
}

interface CommunicationRecord {
  id: string;
  company_id: string;
  project_id: string;
  task_id: string;
  communication_type: string;
  subject: string;
  message: string;
  send_in_app: number;
  send_email: number;
  delivery_status: string;
}

interface RecipientRecord {
  id: string;
  communication_id: string;
  recipient_user_id: string;
  recipient_type: string;
  delivery_channel: string;
  in_app_status: string | null;
  email_status: string | null;
}

interface TaskDetails {
  task_name: string;
  task_code: string;
  status: string;
  planned_finish: string | null;
  progress_percentage: number;
  is_milestone: number;
}

interface ProjectDetails {
  project_name: string;
  project_number: string;
}

// ─── 1. updateEmailDeliveryStatus ─────────────────────────────────────────────

/**
 * Propagate email delivery result from email_queue into the activity
 * communication tracking system.
 *
 * Called AFTER processEmailQueue updates the queue item status in cron.ts.
 *
 * @param db - D1 database connection
 * @param emailQueueId - The email_queue row that was just processed
 * @param success - Whether Brevo accepted the email
 * @param error - Error message on failure (optional)
 */
export async function updateEmailDeliveryStatus(
  db: D1Database,
  emailQueueId: string,
  success: boolean,
  error?: string,
): Promise<void> {
  // 1. Fetch the queue item with communication references
  const queueItem = await db.prepare(
    `SELECT id, company_id, status, activity_communication_id,
            activity_communication_recipient_id, email_error
     FROM email_queue WHERE id = ?`
  ).bind(emailQueueId).first<EmailQueueItem>();

  if (!queueItem) {
    return; // Queue item not found — nothing to sync
  }

  // 2. If no activity communication references, return silently (RFQ emails, etc.)
  if (!queueItem.activity_communication_id || !queueItem.activity_communication_recipient_id) {
    return;
  }

  // 3. Store error on the queue item if provided
  if (error) {
    await db.prepare(
      `UPDATE email_queue SET email_error = ? WHERE id = ?`
    ).bind(error, emailQueueId).run();
  }

  // 4. Fetch the communication to validate tenant isolation
  const communication = await db.prepare(
    `SELECT id, company_id FROM activity_communications WHERE id = ?`
  ).bind(queueItem.activity_communication_id).first<{ id: string; company_id: string }>();

  if (!communication) {
    return; // Communication record missing — cannot proceed
  }

  // Tenant isolation: company_id must match
  if (communication.company_id !== queueItem.company_id) {
    console.error(
      `[EmailDeliveryService] Company mismatch: queue=${queueItem.company_id}, ` +
      `communication=${communication.company_id}, queueId=${emailQueueId}`
    );
    return;
  }

  // 5. Determine the recipient status update based on queue item state
  if (success) {
    // Brevo accepted — mark recipient email as sent
    await db.prepare(
      `UPDATE activity_communication_recipients SET email_status = 'sent'
       WHERE id = ?`
    ).bind(queueItem.activity_communication_recipient_id).run();
  } else {
    // Check if this is a terminal failure or retryable
    // Re-read the current queue status (processEmailQueue already updated it)
    const currentStatus = await db.prepare(
      `SELECT status FROM email_queue WHERE id = ?`
    ).bind(emailQueueId).first<{ status: string }>();

    if (currentStatus && currentStatus.status === 'failed') {
      // Terminal failure — mark recipient email as failed
      await db.prepare(
        `UPDATE activity_communication_recipients SET email_status = 'failed'
         WHERE id = ?`
      ).bind(queueItem.activity_communication_recipient_id).run();
    } else {
      // Retryable ('retrying') — do NOT change recipient email_status
      // It stays 'queued' until terminal resolution
      return;
    }
  }

  // 6. Recalculate the aggregate delivery status
  await recalculateDeliveryStatus(db, queueItem.activity_communication_id);
}

// ─── 2. recalculateDeliveryStatus ─────────────────────────────────────────────

/**
 * Deterministically recalculate the aggregate delivery_status for a
 * communication based on all its recipients' channel statuses.
 *
 * @param db - D1 database connection
 * @param communicationId - The activity_communications.id to recalculate
 */
export async function recalculateDeliveryStatus(
  db: D1Database,
  communicationId: string,
): Promise<void> {
  // 1. Read the communication record
  const communication = await db.prepare(
    `SELECT id, send_in_app, send_email, delivery_status
     FROM activity_communications WHERE id = ?`
  ).bind(communicationId).first<{ id: string; send_in_app: number; send_email: number; delivery_status: string }>();

  if (!communication) {
    return;
  }

  // 2. Read ALL recipients for this communication
  const recipients = await db.prepare(
    `SELECT id, delivery_channel, in_app_status, email_status
     FROM activity_communication_recipients WHERE communication_id = ?`
  ).bind(communicationId).all<{
    id: string;
    delivery_channel: string;
    in_app_status: string | null;
    email_status: string | null;
  }>();

  const recipientRows = recipients.results || [];

  if (recipientRows.length === 0) {
    return; // No recipients — cannot determine status
  }

  // 3. Collect all relevant channel statuses across all recipients
  const allStatuses: Array<'pending' | 'success' | 'failed'> = [];

  for (const r of recipientRows) {
    // Determine which channels matter for this recipient
    const includeInApp = r.delivery_channel === 'both' || r.delivery_channel === 'in_app';
    const includeEmail = r.delivery_channel === 'both' || r.delivery_channel === 'email';

    if (includeInApp) {
      const inAppState = normalizeChannelStatus('in_app', r.in_app_status);
      allStatuses.push(inAppState);
    }

    if (includeEmail) {
      const emailState = normalizeChannelStatus('email', r.email_status);
      allStatuses.push(emailState);
    }
  }

  if (allStatuses.length === 0) {
    return; // No relevant channels to evaluate
  }

  // 4. Apply deterministic aggregation rules
  let newStatus: 'pending' | 'partial' | 'sent' | 'failed';

  const hasPending = allStatuses.some(s => s === 'pending');
  const allSuccess = allStatuses.every(s => s === 'success');
  const allFailed = allStatuses.every(s => s === 'failed');

  if (hasPending) {
    newStatus = 'pending';
  } else if (allSuccess) {
    newStatus = 'sent';
  } else if (allFailed) {
    newStatus = 'failed';
  } else {
    newStatus = 'partial';
  }

  // 5. Update only if changed (avoid unnecessary writes)
  if (newStatus !== communication.delivery_status) {
    await db.prepare(
      `UPDATE activity_communications SET delivery_status = ? WHERE id = ?`
    ).bind(newStatus, communicationId).run();
  }
}

/**
 * Normalize channel-specific status into a tri-state for aggregation.
 *
 * in_app: 'pending' → pending, 'created' → success, 'failed' → failed
 * email:  'queued' → pending, 'sent' → success, 'failed' → failed, null → pending (if channel enabled)
 */
function normalizeChannelStatus(
  channel: 'in_app' | 'email',
  status: string | null,
): 'pending' | 'success' | 'failed' {
  if (channel === 'in_app') {
    if (status === 'created') return 'success';
    if (status === 'failed') return 'failed';
    return 'pending'; // 'pending' or null
  } else {
    // email
    if (status === 'sent') return 'success';
    if (status === 'failed') return 'failed';
    return 'pending'; // 'queued' or null
  }
}

// ─── 3. recoverMissingEmailQueueItems ─────────────────────────────────────────

/**
 * Find activity_communication_recipients that should have an active email_queue
 * item but do not, and re-queue them.
 *
 * This handles edge cases where the email_queue insert failed during processing
 * but the recipient was already recorded with email_status='queued'.
 *
 * @param db - D1 database connection
 * @returns Counts of recovered, skipped, and failed items
 */
export async function recoverMissingEmailQueueItems(
  db: D1Database,
): Promise<{ recovered: number; skipped: number; failed: number }> {
  const counts = { recovered: 0, skipped: 0, failed: 0 };

  // 1. Find recipients where:
  //    - delivery_channel requires email ('email' or 'both')
  //    - email_status = 'queued' (expected to have active queue item)
  //    - No corresponding email_queue row exists (ANY status blocks recovery)
  const orphanedRecipients = await db.prepare(`
    SELECT acr.id AS recipient_id,
           acr.communication_id,
           acr.recipient_user_id,
           acr.delivery_channel,
           ac.company_id,
           ac.project_id,
           ac.task_id,
           ac.communication_type,
           ac.subject,
           ac.message
    FROM activity_communication_recipients acr
    JOIN activity_communications ac ON acr.communication_id = ac.id
    WHERE acr.delivery_channel IN ('email', 'both')
      AND acr.email_status = 'queued'
      AND NOT EXISTS (
        SELECT 1 FROM email_queue eq
        WHERE eq.activity_communication_recipient_id = acr.id
      )
    LIMIT 200
  `).all<{
    recipient_id: string;
    communication_id: string;
    recipient_user_id: string;
    delivery_channel: string;
    company_id: string;
    project_id: string;
    task_id: string;
    communication_type: string;
    subject: string;
    message: string;
  }>();

  const rows = orphanedRecipients.results || [];

  if (rows.length === 0) {
    return counts;
  }

  for (const row of rows) {
    try {
      // 2. IDEMPOTENCY: Double-check no queue row exists AT ALL for this recipient
      //    (race condition protection between query above and insert below)
      //    ANY existing queue row means transport already accepted responsibility.
      const existingQueue = await db.prepare(
        `SELECT 1 FROM email_queue
         WHERE activity_communication_recipient_id = ?
         LIMIT 1`
      ).bind(row.recipient_id).first();

      if (existingQueue) {
        counts.skipped++;
        continue;
      }

      // 3. Look up the recipient user's email
      const user = await db.prepare(
        `SELECT id, email, first_name || ' ' || last_name AS name, company_id
         FROM users WHERE id = ? AND is_active = 1`
      ).bind(row.recipient_user_id).first<{ id: string; email: string; name: string; company_id: string }>();

      if (!user || !user.email || !user.email.includes('@')) {
        // No valid email — mark recipient as failed
        await db.prepare(
          `UPDATE activity_communication_recipients SET email_status = 'failed'
           WHERE id = ?`
        ).bind(row.recipient_id).run();
        await recalculateDeliveryStatus(db, row.communication_id);
        counts.failed++;
        continue;
      }

      // 4. Validate tenant isolation
      if (user.company_id !== row.company_id) {
        counts.skipped++;
        continue;
      }

      // 5. Build email HTML content
      const bodyHtml = await buildActivityEmailHtml(db, row.communication_id, row.recipient_user_id);

      if (!bodyHtml) {
        // Cannot build email — mark as failed
        await db.prepare(
          `UPDATE activity_communication_recipients SET email_status = 'failed'
           WHERE id = ?`
        ).bind(row.recipient_id).run();
        await recalculateDeliveryStatus(db, row.communication_id);
        counts.failed++;
        continue;
      }

      // 6. Determine email_type based on communication_type
      const emailType = row.communication_type === 'escalation'
        ? 'project_activity_escalated'
        : row.communication_type === 'reminder'
          ? 'project_activity_due_reminder'
          : row.communication_type === 'assignment'
            ? 'project_activity_assigned'
            : row.communication_type === 'reassignment'
              ? 'project_activity_reassigned'
              : 'project_activity_update';

      // 7. Insert new email_queue row
      const emailId = generateId();
      await db.prepare(
        `INSERT INTO email_queue
           (id, company_id, rfq_id, recipient_email, email_type, subject, body_html,
            status, retry_count, created_at,
            activity_communication_id, activity_communication_recipient_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?, ?)`
      ).bind(
        emailId,
        row.company_id,
        null,
        user.email,
        emailType,
        row.subject,
        bodyHtml,
        nowISO(),
        row.communication_id,
        row.recipient_id,
      ).run();

      counts.recovered++;
    } catch (err: any) {
      console.error(
        `[EmailDeliveryService] Recovery failed for recipient ${row.recipient_id}: ${err.message}`
      );
      counts.failed++;
    }
  }

  return counts;
}

// ─── 4. buildActivityEmailHtml ────────────────────────────────────────────────

/**
 * Build HTML email from stored communication data.
 *
 * Uses the same MfgCal branding as existing reminder/escalation templates.
 * Determines template style (reminder vs escalation) based on communication_type.
 *
 * @param db - D1 database connection
 * @param communicationId - The activity_communications.id
 * @param recipientUserId - The user to address the email to
 * @returns HTML string or null if data is insufficient
 */
export async function buildActivityEmailHtml(
  db: D1Database,
  communicationId: string,
  recipientUserId: string,
): Promise<string | null> {
  // 1. Fetch communication record
  const communication = await db.prepare(
    `SELECT id, company_id, project_id, task_id, communication_type,
            subject, message, send_in_app, send_email
     FROM activity_communications WHERE id = ?`
  ).bind(communicationId).first<CommunicationRecord>();

  if (!communication) {
    return null;
  }

  // 2. Fetch recipient user details
  const user = await db.prepare(
    `SELECT id, first_name || ' ' || last_name AS name, email, company_id
     FROM users WHERE id = ? AND is_active = 1`
  ).bind(recipientUserId).first<{ id: string; name: string; email: string; company_id: string }>();

  if (!user) {
    return null;
  }

  // Tenant isolation check
  if (user.company_id !== communication.company_id) {
    return null;
  }

  // 3. Fetch task details
  const task = await db.prepare(
    `SELECT task_name, task_code, status, planned_finish, progress_percentage, is_milestone
     FROM project_tasks WHERE id = ? AND company_id = ?`
  ).bind(communication.task_id, communication.company_id).first<TaskDetails>();

  if (!task) {
    return null;
  }

  // 4. Fetch project details
  const project = await db.prepare(
    `SELECT project_name, project_number
     FROM projects WHERE id = ? AND company_id = ?`
  ).bind(communication.project_id, communication.company_id).first<ProjectDetails>();

  if (!project) {
    return null;
  }

  // 5. Build the email based on communication_type
  const isEscalation = communication.communication_type === 'escalation';

  return buildEmailTemplate({
    recipientName: user.name,
    isEscalation,
    subject: communication.subject,
    message: communication.message,
    taskName: task.task_name,
    taskCode: task.task_code,
    taskStatus: task.status,
    plannedFinish: task.planned_finish,
    progressPercentage: task.progress_percentage,
    projectName: project.project_name,
    projectNumber: project.project_number,
    projectId: communication.project_id,
  });
}

// ─── Email Template Builder ───────────────────────────────────────────────────

interface EmailTemplateParams {
  recipientName: string;
  isEscalation: boolean;
  subject: string;
  message: string;
  taskName: string;
  taskCode: string;
  taskStatus: string;
  plannedFinish: string | null;
  progressPercentage: number;
  projectName: string;
  projectNumber: string;
  projectId: string;
}

/**
 * Build the HTML email using MfgCal branding consistent with existing templates.
 */
function buildEmailTemplate(params: EmailTemplateParams): string {
  const {
    recipientName,
    isEscalation,
    message,
    taskName,
    taskStatus,
    plannedFinish,
    progressPercentage,
    projectName,
    projectNumber,
    projectId,
  } = params;

  // Style differences between reminder and escalation
  const headerColor = isEscalation ? '#dc2626' : '#18181b';
  const borderColor = isEscalation ? '#fecaca' : '#e4e4e7';
  const buttonBg = isEscalation ? '#dc2626' : '#6366f1';
  const title = isEscalation ? 'Activity Escalation' : 'Activity Reminder';

  const finishRow = plannedFinish
    ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Planned Finish</td><td style="padding:10px 0">${formatDisplayDate(plannedFinish)}</td></tr>`
    : '';

  const activityLink = `${BASE_URL}/workspace/projects/${projectId}#activities`;

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f4f4f5;color:#18181b">
<div style="max-width:600px;margin:0 auto;padding:32px 16px">
  <div style="background:#fff;border-radius:12px;border:1px solid ${borderColor};padding:32px">
    <h1 style="font-size:20px;margin:0 0 8px;color:${headerColor}">${title}</h1>
    <p style="color:#71717a;font-size:14px;margin:0 0 24px">Hi ${escHtml(recipientName)},</p>
    <p style="font-size:14px;line-height:1.6;margin:0 0 20px">${escHtml(message.split('\n')[0])}</p>
    <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:24px">
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Project</td><td style="padding:10px 0;font-weight:500">${escHtml(projectName)} (${escHtml(projectNumber)})</td></tr>
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Activity</td><td style="padding:10px 0">${escHtml(taskName)}</td></tr>
      ${finishRow}
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Status</td><td style="padding:10px 0">${formatStatus(taskStatus)}</td></tr>
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Progress</td><td style="padding:10px 0">${progressPercentage}%</td></tr>
    </table>
    <a href="${activityLink}" style="display:inline-block;padding:12px 24px;background:${buttonBg};color:#fff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:500">View Activity</a>
  </div>
  <p style="text-align:center;font-size:12px;color:#a1a1aa;margin:16px 0 0">Sent by <a href="${BASE_URL}" style="color:#6366f1;text-decoration:none">MfgCal</a></p>
</div></body></html>`;
}
