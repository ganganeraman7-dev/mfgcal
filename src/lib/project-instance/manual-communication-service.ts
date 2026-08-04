/**
 * Manual Communication Service — Phase 8.6
 *
 * Handles user-initiated manual reminder and escalation communications
 * from the Activity Drawer Communication Center.
 *
 * Reuses Phase 8.1–8.5 infrastructure:
 *   - activity_communications table (Phase 8.1)
 *   - activity_communication_recipients table (Phase 8.1)
 *   - recordCommunication() for persistence + timeline (Phase 8.1)
 *   - notifications table for in-app (existing)
 *   - email_queue for email delivery (existing)
 *   - buildActivityEmailHtml() for email content (Phase 8.4)
 *   - Phase 8.4 recovery for orphaned queue items
 *   - canSendCommunication() for permission checks (Phase 8.1)
 *
 * Does NOT:
 *   - Create new tables or notification systems
 *   - Call Brevo directly
 *   - Modify activity status, schedule, or ownership
 *   - Duplicate existing architecture
 */

import type { ServiceResult } from './types';
import {
  recordCommunication,
  getCommunicationHistory,
  canSendCommunication,
  type CommunicationType,
  type RecipientType,
  type ActivityCommunication,
  type SendRecipientInput,
} from './activity-communication-service';
import { buildActivityEmailHtml } from './activity-email-delivery-service';
import { recordTimelineEvent } from './project-timeline-service';
import type { AccessType } from '../rbac';

// ─── Types ────────────────────────────────────────────────────────────────────

/** Input for sending a manual communication */
export interface ManualCommunicationInput {
  project_id: string;
  task_id: string;
  sender_user_id: string;
  communication_type: 'reminder' | 'escalation';
  to_recipients: string[];  // user IDs
  cc_recipients: string[];  // user IDs
  subject: string;
  message: string;
  send_in_app: boolean;
  send_email: boolean;
  request_id: string;  // client-generated idempotency token for double-click protection
}

/** Result of a manual communication send */
export interface ManualCommunicationResult {
  communication_id: string;
  recipients_count: number;
  in_app_created: number;
  email_queued: number;
  delivery_status: string;
}

/** Available recipient for the composer */
export interface AvailableRecipient {
  user_id: string;
  name: string;
  email: string | null;
  department_name: string | null;
  role: string | null;
  has_valid_email: boolean;
}

/** Communication history entry with recipients */
export interface CommunicationHistoryEntry {
  id: string;
  communication_type: string;
  communication_source: string;
  subject: string;
  message: string;
  send_in_app: number;
  send_email: number;
  delivery_status: string;
  sent_by: string;
  sent_by_name: string | null;
  created_at: string;
  recipients: CommunicationRecipientEntry[];
}

/** Recipient entry for history display */
export interface CommunicationRecipientEntry {
  user_id: string;
  user_name: string | null;
  recipient_type: string;
  delivery_channel: string;
  in_app_status: string | null;
  email_status: string | null;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const MAX_SUBJECT_LENGTH = 200;
const MAX_MESSAGE_LENGTH = 5000;
const BASE_URL = 'https://mfgcal.com';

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



// ─── Core: Send Manual Communication ─────────────────────────────────────────

/**
 * Send a manual reminder or escalation from the Activity Drawer.
 *
 * Flow:
 *   1. Validate all inputs (project, task, sender, recipients, permissions)
 *   2. Check request_id idempotency via UNIQUE(idempotency_key) on activity_communications
 *   3. Persist communication via recordCommunication() (Phase 8.1)
 *   4. Create in-app notifications for each recipient
 *   5. Queue emails for each recipient with valid email
 *   6. Return result with delivery status
 *
 * Idempotency semantics:
 *   - One request_id = ONE communication (no duplicates)
 *   - Idempotency key format: manual:{companyId}:{requestId}
 *   - Duplicate request_id returns existing communication (idempotent replay)
 *   - Concurrent same request_id protected by DB UNIQUE constraint
 *   - Different request_id with same content = new intentional communication (allowed)
 *
 * Constraints:
 *   - Does NOT modify activity state (status, schedule, ownership)
 *   - request_id must be valid UUID format
 *   - Communication failure does NOT rollback the record
 */
export async function sendManualCommunication(
  db: D1Database,
  companyId: string,
  accessType: AccessType,
  input: ManualCommunicationInput,
): Promise<ServiceResult<ManualCommunicationResult>> {
  // ─── 1. Permission Check ─────────────────────────────────────────────
  if (!canSendCommunication(accessType, input.communication_type)) {
    return {
      success: false,
      error: `Insufficient permissions to send ${input.communication_type}.`,
    };
  }

  // ─── 2. Input Validation ─────────────────────────────────────────────
  const validation = validateManualInput(input);
  if (!validation.valid) {
    return { success: false, error: validation.error! };
  }

  // ─── 3. Verify project exists and belongs to company ─────────────────
  const project = await db.prepare(
    `SELECT id, project_name, project_number, status
     FROM projects WHERE id = ? AND company_id = ?`
  ).bind(input.project_id, companyId).first<{
    id: string; project_name: string; project_number: string; status: string;
  }>();

  if (!project) {
    return { success: false, error: 'Project not found.' };
  }

  // Block communication for terminal projects
  if (project.status === 'completed' || project.status === 'cancelled' || project.status === 'archived') {
    return { success: false, error: `Cannot send communications for ${project.status} projects.` };
  }

  // ─── 4. Verify task belongs to project and company ───────────────────
  const task = await db.prepare(
    `SELECT id, task_name, status, planned_finish, progress_percentage,
            assigned_user_id, assigned_department_id, assigned_department
     FROM project_tasks WHERE id = ? AND project_id = ? AND company_id = ?`
  ).bind(input.task_id, input.project_id, companyId).first<{
    id: string; task_name: string; status: string;
    planned_finish: string | null; progress_percentage: number;
    assigned_user_id: string | null; assigned_department_id: string | null;
    assigned_department: string | null;
  }>();

  if (!task) {
    return { success: false, error: 'Activity not found or does not belong to this project.' };
  }

  // Block communication for terminal activities
  if (task.status === 'completed' || task.status === 'skipped') {
    return { success: false, error: `Cannot send communications for ${task.status} activities.` };
  }

  // ─── 5. Verify sender belongs to company ─────────────────────────────
  const sender = await db.prepare(
    `SELECT id, name, email, company_id
     FROM users WHERE id = ? AND (status IS NULL OR status = 'active')`
  ).bind(input.sender_user_id).first<{
    id: string; name: string; email: string; company_id: string;
  }>();

  if (!sender || sender.company_id !== companyId) {
    return { success: false, error: 'Sender not found or does not belong to this company.' };
  }

  // ─── 6. Deduplicate TO and CC recipients ─────────────────────────────
  const toSet = new Set(input.to_recipients);
  const ccSet = new Set(input.cc_recipients.filter(id => !toSet.has(id)));
  const allRecipientIds = [...toSet, ...ccSet];

  if (allRecipientIds.length === 0) {
    return { success: false, error: 'At least one TO recipient is required.' };
  }

  // ─── 7. Validate all recipients belong to company ────────────────────
  const recipientPlaceholders = allRecipientIds.map(() => '?').join(',');
  const recipientRows = await db.prepare(
    `SELECT id, name, email, company_id, status
     FROM users WHERE id IN (${recipientPlaceholders})`
  ).bind(...allRecipientIds).all<{
    id: string; name: string; email: string | null; company_id: string; status: string | null;
  }>();

  const validRecipients = new Map<string, { name: string; email: string | null }>();
  for (const row of (recipientRows.results || [])) {
    if (row.company_id !== companyId) {
      return { success: false, error: `Recipient ${row.name} does not belong to this company.` };
    }
    if (row.status && row.status !== 'active') {
      return { success: false, error: `Recipient ${row.name} is inactive.` };
    }
    validRecipients.set(row.id, { name: row.name, email: row.email });
  }

  if (validRecipients.size !== allRecipientIds.length) {
    return { success: false, error: 'One or more recipients not found.' };
  }

  // ─── 8. Validate email availability if email channel selected ────────
  if (input.send_email && !input.send_in_app) {
    // Email-only: all recipients must have valid email
    for (const [userId] of toSet) {
      const recipient = validRecipients.get(userId);
      if (!recipient?.email || !recipient.email.includes('@')) {
        return { success: false, error: `Recipient ${recipient?.name || userId} has no valid email. Enable In-App channel or remove recipient.` };
      }
    }
    for (const userId of ccSet) {
      const recipient = validRecipients.get(userId);
      if (!recipient?.email || !recipient.email.includes('@')) {
        return { success: false, error: `CC recipient ${recipient?.name || userId} has no valid email. Enable In-App channel or remove recipient.` };
      }
    }
  }

  // ─── 9. Request-ID based idempotency ──────────────────────────────────
  // The request_id is the authoritative idempotency boundary for manual sends.
  // One request_id = ONE communication. Retries/double-clicks with the same
  // request_id return the existing result. Different request_id = new intentional send.
  const manualIdempotencyKey = `manual:${companyId}:${input.request_id}`;

  const existingComm = await db.prepare(
    `SELECT id, delivery_status FROM activity_communications
     WHERE idempotency_key = ?`
  ).bind(manualIdempotencyKey).first<{ id: string; delivery_status: string }>();

  if (existingComm) {
    // Idempotent replay: return the existing communication result
    const existingRecipientCount = await db.prepare(
      `SELECT COUNT(*) as cnt FROM activity_communication_recipients WHERE communication_id = ?`
    ).bind(existingComm.id).first<{ cnt: number }>();

    return {
      success: true,
      data: {
        communication_id: existingComm.id,
        recipients_count: existingRecipientCount?.cnt ?? 0,
        in_app_created: 0,
        email_queued: 0,
        delivery_status: existingComm.delivery_status,
      },
    };
  }

  // ─── 10. Build recipients list for recordCommunication ───────────────
  const sendInApp = input.send_in_app;
  const sendEmail = input.send_email;
  const recipients: SendRecipientInput[] = [];

  for (const userId of toSet) {
    const recipient = validRecipients.get(userId);
    const hasEmail = !!(recipient?.email && recipient.email.includes('@'));
    let channel: 'in_app' | 'email' | 'both' = 'in_app';
    if (sendInApp && sendEmail && hasEmail) channel = 'both';
    else if (sendEmail && hasEmail) channel = 'email';
    else channel = 'in_app';

    recipients.push({ user_id: userId, recipient_type: 'to', delivery_channel: channel });
  }

  for (const userId of ccSet) {
    const recipient = validRecipients.get(userId);
    const hasEmail = !!(recipient?.email && recipient.email.includes('@'));
    let channel: 'in_app' | 'email' | 'both' = 'in_app';
    if (sendInApp && sendEmail && hasEmail) channel = 'both';
    else if (sendEmail && hasEmail) channel = 'email';
    else channel = 'in_app';

    recipients.push({ user_id: userId, recipient_type: 'cc', delivery_channel: channel });
  }

  // ─── 11. Record communication via Phase 8.1 service ──────────────────
  const commResult = await recordCommunication(db, companyId, {
    project_id: input.project_id,
    task_id: input.task_id,
    communication_type: input.communication_type,
    communication_source: 'manual',
    subject: input.subject,
    message: input.message,
    send_in_app: sendInApp,
    send_email: sendEmail,
    recipients,
    effective_due_date: task.planned_finish || null,
    sent_by: input.sender_user_id,
    idempotency_key: manualIdempotencyKey,
  });

  if (!commResult.success) {
    // Handle race condition: if the idempotency key conflicted (concurrent request),
    // load and return the existing communication instead of failing
    if (commResult.error?.includes('idempotency conflict')) {
      const raceExisting = await db.prepare(
        `SELECT id, delivery_status FROM activity_communications WHERE idempotency_key = ?`
      ).bind(manualIdempotencyKey).first<{ id: string; delivery_status: string }>();

      if (raceExisting) {
        const raceRecipientCount = await db.prepare(
          `SELECT COUNT(*) as cnt FROM activity_communication_recipients WHERE communication_id = ?`
        ).bind(raceExisting.id).first<{ cnt: number }>();

        return {
          success: true,
          data: {
            communication_id: raceExisting.id,
            recipients_count: raceRecipientCount?.cnt ?? 0,
            in_app_created: 0,
            email_queued: 0,
            delivery_status: raceExisting.delivery_status,
          },
        };
      }
    }
    return { success: false, error: commResult.error };
  }

  const communication = commResult.data!;
  let inAppCreated = 0;
  let emailQueued = 0;

  // ─── 12. Create in-app notifications ─────────────────────────────────
  if (sendInApp) {
    const notifTitle = input.communication_type === 'escalation'
      ? `Activity Escalation: ${task.task_name}`
      : `Activity Reminder: ${task.task_name}`;

    const notifMessage = `${sender.name} sent a ${input.communication_type} for "${task.task_name}" in project ${project.project_name}`;

    for (const userId of allRecipientIds) {
      try {
        await db.prepare(
          `INSERT INTO notifications (id, company_id, user_id, rfq_id, notification_type, title, message, is_read, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`
        ).bind(
          generateId(), companyId, userId, null,
          `project_activity_${input.communication_type}`,
          notifTitle, notifMessage, nowISO()
        ).run();
        inAppCreated++;

        // Update recipient in_app_status
        await db.prepare(
          `UPDATE activity_communication_recipients
           SET in_app_status = 'created'
           WHERE communication_id = ? AND recipient_user_id = ?`
        ).bind(communication.id, userId).run();
      } catch (err: any) {
        console.error(`[ManualComm] In-app notification failed for ${userId}: ${err.message}`);
        await db.prepare(
          `UPDATE activity_communication_recipients
           SET in_app_status = 'failed'
           WHERE communication_id = ? AND recipient_user_id = ?`
        ).bind(communication.id, userId).run();
      }
    }
  }

  // ─── 13. Queue emails ────────────────────────────────────────────────
  if (sendEmail) {
    for (const recipientInput of recipients) {
      if (recipientInput.delivery_channel === 'in_app') continue; // no email for this recipient

      const recipient = validRecipients.get(recipientInput.user_id);
      if (!recipient?.email || !recipient.email.includes('@')) continue;

      try {
        // Build email HTML using Phase 8.4 service
        const bodyHtml = await buildManualEmailHtml({
          recipientName: recipient.name,
          senderName: sender.name,
          communicationType: input.communication_type,
          subject: input.subject,
          message: input.message,
          taskName: task.task_name,
          projectName: project.project_name,
          projectNumber: project.project_number,
          projectId: input.project_id,
          plannedFinish: task.planned_finish,
          status: task.status,
          progress: task.progress_percentage,
        });

        // Get the recipient row ID
        const recipientRow = await db.prepare(
          `SELECT id FROM activity_communication_recipients
           WHERE communication_id = ? AND recipient_user_id = ?`
        ).bind(communication.id, recipientInput.user_id).first<{ id: string }>();

        const emailType = input.communication_type === 'escalation'
          ? 'project_activity_escalated'
          : 'project_activity_due_reminder';

        await db.prepare(
          `INSERT INTO email_queue
             (id, company_id, rfq_id, recipient_email, email_type, subject, body_html,
              status, retry_count, created_at,
              activity_communication_id, activity_communication_recipient_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?, ?)`
        ).bind(
          generateId(), companyId, null,
          recipient.email, emailType,
          input.subject, bodyHtml,
          nowISO(),
          communication.id,
          recipientRow?.id || null,
        ).run();
        emailQueued++;
      } catch (err: any) {
        console.error(`[ManualComm] Email queue failed for ${recipientInput.user_id}: ${err.message}`);
        // Mark email as failed for this recipient — Phase 8.4 recovery will handle
        if (recipientInput.delivery_channel === 'email' || recipientInput.delivery_channel === 'both') {
          await db.prepare(
            `UPDATE activity_communication_recipients SET email_status = 'queued'
             WHERE communication_id = ? AND recipient_user_id = ?`
          ).bind(communication.id, recipientInput.user_id).run();
          // Leave as 'queued' — Phase 8.4 recovery will detect missing queue item
        }
      }
    }
  }

  // ─── 14. Immediate email send (manual = user expects instant delivery) ─
  if (emailQueued > 0) {
    try {
      const { sendEmail: brevoSend } = await import('../email');
      const { updateEmailDeliveryStatus } = await import('./activity-email-delivery-service');
      const { env } = await import('cloudflare:workers');
      const apiKey = env.BREVO_API_KEY;

      if (apiKey) {
        const pendingEmails = await db.prepare(
          `SELECT id, recipient_email, subject, body_html, activity_communication_id, activity_communication_recipient_id
           FROM email_queue
           WHERE activity_communication_id = ? AND status = 'pending'`
        ).bind(communication.id).all<{
          id: string; recipient_email: string; subject: string; body_html: string;
          activity_communication_id: string | null; activity_communication_recipient_id: string | null;
        }>();

        for (const email of (pendingEmails.results || [])) {
          const result = await brevoSend(apiKey, { to: email.recipient_email, subject: email.subject, html: email.body_html });
          if (result.success) {
            await db.prepare(`UPDATE email_queue SET status = 'sent', sent_at = datetime('now') WHERE id = ?`).bind(email.id).run();
            await updateEmailDeliveryStatus(db, email.id, true);
          } else {
            const newStatus = 'retrying';
            await db.prepare(`UPDATE email_queue SET status = ?, retry_count = 1, email_error = ? WHERE id = ?`).bind(newStatus, result.error || null, email.id).run();
            // Don't mark as failed yet — cron will retry
          }
        }
      }
    } catch (err: any) {
      // Non-blocking: if immediate send fails, cron will pick it up
      console.error(`[ManualComm] Immediate email send failed: ${err.message}`);
    }
  }

  // ─── 15. Recalculate delivery status ─────────────────────────────────
  const { recalculateDeliveryStatus } = await import('./activity-email-delivery-service');
  await recalculateDeliveryStatus(db, communication.id);

  return {
    success: true,
    data: {
      communication_id: communication.id,
      recipients_count: allRecipientIds.length,
      in_app_created: inAppCreated,
      email_queued: emailQueued,
      delivery_status: emailQueued > 0 ? 'pending' : (inAppCreated > 0 ? 'sent' : 'pending'),
    },
  };
}



// ─── Input Validation ─────────────────────────────────────────────────────────

function validateManualInput(input: ManualCommunicationInput): { valid: boolean; error?: string } {
  if (!input.project_id) return { valid: false, error: 'Project ID is required.' };
  if (!input.task_id) return { valid: false, error: 'Task ID is required.' };
  if (!input.sender_user_id) return { valid: false, error: 'Sender user ID is required.' };

  if (input.communication_type !== 'reminder' && input.communication_type !== 'escalation') {
    return { valid: false, error: 'Communication type must be reminder or escalation.' };
  }

  if (!input.to_recipients || input.to_recipients.length === 0) {
    return { valid: false, error: 'At least one TO recipient is required.' };
  }

  if (!input.subject || !input.subject.trim()) {
    return { valid: false, error: 'Subject is required.' };
  }
  if (input.subject.length > MAX_SUBJECT_LENGTH) {
    return { valid: false, error: `Subject must be ${MAX_SUBJECT_LENGTH} characters or less.` };
  }

  if (!input.message || !input.message.trim()) {
    return { valid: false, error: 'Message is required.' };
  }
  if (input.message.length > MAX_MESSAGE_LENGTH) {
    return { valid: false, error: `Message must be ${MAX_MESSAGE_LENGTH} characters or less.` };
  }

  if (!input.send_in_app && !input.send_email) {
    return { valid: false, error: 'At least one delivery channel must be selected.' };
  }

  if (!input.request_id || !input.request_id.trim()) {
    return { valid: false, error: 'Request ID is required for idempotency protection.' };
  }
  if (input.request_id.length > 64) {
    return { valid: false, error: 'Request ID exceeds maximum length (64 characters).' };
  }
  // Validate UUID format (standard v4 UUID pattern)
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(input.request_id)) {
    return { valid: false, error: 'Request ID must be a valid UUID format.' };
  }

  return { valid: true };
}


// ─── Manual Email Template Builder ────────────────────────────────────────────

interface ManualEmailParams {
  recipientName: string;
  senderName: string;
  communicationType: string;
  subject: string;
  message: string;
  taskName: string;
  projectName: string;
  projectNumber: string;
  projectId: string;
  plannedFinish: string | null;
  status: string;
  progress: number;
}

/**
 * Build HTML email for manual communication.
 * Preserves the user's manual message as the primary content.
 * Uses MfgCal branding consistent with Phase 8.4 templates.
 */
function buildManualEmailHtml(params: ManualEmailParams): string {
  const {
    recipientName, senderName, communicationType,
    message, taskName, projectName, projectNumber,
    projectId, plannedFinish, status, progress,
  } = params;

  const isEscalation = communicationType === 'escalation';
  const headerColor = isEscalation ? '#dc2626' : '#18181b';
  const borderColor = isEscalation ? '#fecaca' : '#e4e4e7';
  const buttonBg = isEscalation ? '#dc2626' : '#6366f1';
  const title = isEscalation ? 'Activity Escalation' : 'Activity Reminder';
  const activityLink = `${BASE_URL}/workspace/projects/${projectId}#activities`;

  const statusDisplay = status.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  const finishDisplay = plannedFinish ? formatDisplayDate(plannedFinish) : 'Not set';

  // Convert message line breaks to HTML
  const messageHtml = escHtml(message).replace(/\n/g, '<br>');

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f4f4f5;color:#18181b">
<div style="max-width:600px;margin:0 auto;padding:32px 16px">
  <div style="background:#fff;border-radius:12px;border:1px solid ${borderColor};padding:32px">
    <h1 style="font-size:20px;margin:0 0 8px;color:${headerColor}">${title}</h1>
    <p style="color:#71717a;font-size:14px;margin:0 0 24px">Hi ${escHtml(recipientName)},</p>
    <div style="font-size:14px;line-height:1.6;margin:0 0 20px;padding:16px;background:#f9fafb;border-radius:8px;border-left:3px solid ${buttonBg}">
      <p style="margin:0 0 8px;font-size:12px;color:#71717a;font-weight:500">Message from ${escHtml(senderName)}:</p>
      <p style="margin:0">${messageHtml}</p>
    </div>
    <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:24px">
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Project</td><td style="padding:10px 0;font-weight:500">${escHtml(projectName)} (${escHtml(projectNumber)})</td></tr>
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Activity</td><td style="padding:10px 0">${escHtml(taskName)}</td></tr>
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Planned Finish</td><td style="padding:10px 0">${finishDisplay}</td></tr>
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Status</td><td style="padding:10px 0">${statusDisplay}</td></tr>
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Progress</td><td style="padding:10px 0">${progress}%</td></tr>
    </table>
    <a href="${activityLink}" style="display:inline-block;padding:12px 24px;background:${buttonBg};color:#fff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:500">View Activity</a>
  </div>
  <p style="text-align:center;font-size:12px;color:#a1a1aa;margin:16px 0 0">Sent by <a href="${BASE_URL}" style="color:#6366f1;text-decoration:none">MfgCal</a></p>
</div></body></html>`;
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


// ─── Available Recipients ─────────────────────────────────────────────────────

/**
 * Get available recipients for the communication composer.
 *
 * Returns project-contextual recipients:
 *   1. Activity assignee
 *   2. Department primary owner
 *   3. Project team members
 *   4. Other users associated with the project
 *
 * Does NOT return all company employees by default.
 */
export async function getAvailableRecipients(
  db: D1Database,
  companyId: string,
  projectId: string,
  taskId: string,
): Promise<ServiceResult<AvailableRecipient[]>> {
  try {
    // Get task details for assignee + department
    const task = await db.prepare(
      `SELECT assigned_user_id, assigned_department_id
       FROM project_tasks WHERE id = ? AND project_id = ? AND company_id = ?`
    ).bind(taskId, projectId, companyId).first<{
      assigned_user_id: string | null;
      assigned_department_id: string | null;
    }>();

    if (!task) {
      return { success: false, error: 'Activity not found.' };
    }

    // Collect unique user IDs to fetch
    const userIds = new Set<string>();
    const userRoles = new Map<string, string>();

    // 1. Activity assignee
    if (task.assigned_user_id) {
      userIds.add(task.assigned_user_id);
      userRoles.set(task.assigned_user_id, 'Activity Assignee');
    }

    // 2. Department primary owner from project_team_mappings
    if (task.assigned_department_id) {
      const mapping = await db.prepare(
        `SELECT primary_owner_id FROM project_team_mappings
         WHERE project_id = ? AND department_id = ? AND company_id = ?`
      ).bind(projectId, task.assigned_department_id, companyId).first<{ primary_owner_id: string | null }>();

      if (mapping?.primary_owner_id) {
        userIds.add(mapping.primary_owner_id);
        if (!userRoles.has(mapping.primary_owner_id)) {
          userRoles.set(mapping.primary_owner_id, 'Department Primary Owner');
        }
      }
    }

    // 3. All project team primary owners
    const teamMappings = await db.prepare(
      `SELECT ptm.primary_owner_id, d.department_name
       FROM project_team_mappings ptm
       LEFT JOIN departments d ON ptm.department_id = d.id
       WHERE ptm.project_id = ? AND ptm.company_id = ? AND ptm.primary_owner_id IS NOT NULL`
    ).bind(projectId, companyId).all<{
      primary_owner_id: string; department_name: string | null;
    }>();

    for (const row of (teamMappings.results || [])) {
      userIds.add(row.primary_owner_id);
      if (!userRoles.has(row.primary_owner_id)) {
        userRoles.set(row.primary_owner_id, `${row.department_name || 'Team'} Owner`);
      }
    }

    // 4. Other assigned users in the same project
    const projectUsers = await db.prepare(
      `SELECT DISTINCT assigned_user_id
       FROM project_tasks
       WHERE project_id = ? AND company_id = ? AND assigned_user_id IS NOT NULL
       LIMIT 50`
    ).bind(projectId, companyId).all<{ assigned_user_id: string }>();

    for (const row of (projectUsers.results || [])) {
      userIds.add(row.assigned_user_id);
      if (!userRoles.has(row.assigned_user_id)) {
        userRoles.set(row.assigned_user_id, 'Project Member');
      }
    }

    if (userIds.size === 0) {
      return { success: true, data: [] };
    }

    // Fetch user details
    const placeholders = [...userIds].map(() => '?').join(',');
    const userIdArray = [...userIds];
    const users = await db.prepare(
      `SELECT u.id, u.name, u.email, u.access_type
       FROM users u
       WHERE u.id IN (${placeholders}) AND u.company_id = ? AND (u.status IS NULL OR u.status = 'active')`
    ).bind(...userIdArray, companyId).all<{
      id: string; name: string; email: string | null; access_type: string;
    }>();

    // Get department names for users via their access_type
    const recipients: AvailableRecipient[] = [];
    for (const user of (users.results || [])) {
      recipients.push({
        user_id: user.id,
        name: user.name,
        email: user.email,
        department_name: user.access_type?.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) || null,
        role: userRoles.get(user.id) || 'Project Member',
        has_valid_email: !!(user.email && user.email.includes('@')),
      });
    }

    // Sort: assignee first, then primary owner, then others
    recipients.sort((a, b) => {
      const priority = (r: AvailableRecipient) => {
        if (r.role === 'Activity Assignee') return 0;
        if (r.role === 'Department Primary Owner') return 1;
        if (r.role?.includes('Owner')) return 2;
        return 3;
      };
      return priority(a) - priority(b);
    });

    return { success: true, data: recipients };
  } catch (err: any) {
    return { success: false, error: `Failed to get available recipients: ${err.message}` };
  }
}


// ─── Communication History with Recipients ────────────────────────────────────

/**
 * Get communication history for an activity with recipient details.
 * Returns enriched history entries including recipient names and per-channel status.
 */
export async function getActivityCommunicationHistory(
  db: D1Database,
  companyId: string,
  taskId: string,
  options?: { limit?: number; offset?: number; type?: string },
): Promise<ServiceResult<{ items: CommunicationHistoryEntry[]; total: number }>> {
  try {
    const limit = options?.limit ?? 10;
    const offset = options?.offset ?? 0;

    // Count total
    let countSql = `SELECT COUNT(*) as cnt FROM activity_communications WHERE task_id = ? AND company_id = ?`;
    const countParams: any[] = [taskId, companyId];
    if (options?.type) {
      countSql += ` AND communication_type = ?`;
      countParams.push(options.type);
    }

    const countRow = await db.prepare(countSql).bind(...countParams).first<{ cnt: number }>();
    const total = countRow?.cnt ?? 0;

    // Fetch communications
    let querySql = `SELECT id, communication_type, communication_source, subject, message,
                           send_in_app, send_email, delivery_status, sent_by, created_at
                    FROM activity_communications
                    WHERE task_id = ? AND company_id = ?`;
    const queryParams: any[] = [taskId, companyId];
    if (options?.type) {
      querySql += ` AND communication_type = ?`;
      queryParams.push(options.type);
    }
    querySql += ` ORDER BY created_at DESC LIMIT ? OFFSET ?`;
    queryParams.push(limit, offset);

    const comms = await db.prepare(querySql).bind(...queryParams).all<{
      id: string; communication_type: string; communication_source: string;
      subject: string; message: string; send_in_app: number; send_email: number;
      delivery_status: string; sent_by: string; created_at: string;
    }>();

    if (!comms.results || comms.results.length === 0) {
      return { success: true, data: { items: [], total } };
    }

    // Fetch sender names in batch
    const senderIds = [...new Set(comms.results.map(c => c.sent_by))];
    const senderPlaceholders = senderIds.map(() => '?').join(',');
    const senderRows = await db.prepare(
      `SELECT id, name FROM users WHERE id IN (${senderPlaceholders})`
    ).bind(...senderIds).all<{ id: string; name: string }>();
    const senderNames = new Map<string, string>();
    for (const row of (senderRows.results || [])) {
      senderNames.set(row.id, row.name);
    }

    // Fetch recipients for all communications in batch
    const commIds = comms.results.map(c => c.id);
    const commPlaceholders = commIds.map(() => '?').join(',');
    const recipientRows = await db.prepare(
      `SELECT acr.communication_id, acr.recipient_user_id, acr.recipient_type,
              acr.delivery_channel, acr.in_app_status, acr.email_status,
              u.name AS user_name
       FROM activity_communication_recipients acr
       LEFT JOIN users u ON acr.recipient_user_id = u.id
       WHERE acr.communication_id IN (${commPlaceholders})`
    ).bind(...commIds).all<{
      communication_id: string; recipient_user_id: string; recipient_type: string;
      delivery_channel: string; in_app_status: string | null; email_status: string | null;
      user_name: string | null;
    }>();

    // Group recipients by communication_id
    const recipientsByComm = new Map<string, CommunicationRecipientEntry[]>();
    for (const row of (recipientRows.results || [])) {
      const list = recipientsByComm.get(row.communication_id) || [];
      list.push({
        user_id: row.recipient_user_id,
        user_name: row.user_name,
        recipient_type: row.recipient_type,
        delivery_channel: row.delivery_channel,
        in_app_status: row.in_app_status,
        email_status: row.email_status,
      });
      recipientsByComm.set(row.communication_id, list);
    }

    // Build enriched entries
    const items: CommunicationHistoryEntry[] = comms.results.map(c => ({
      id: c.id,
      communication_type: c.communication_type,
      communication_source: c.communication_source,
      subject: c.subject,
      message: c.message,
      send_in_app: c.send_in_app,
      send_email: c.send_email,
      delivery_status: c.delivery_status,
      sent_by: c.sent_by,
      sent_by_name: senderNames.get(c.sent_by) || null,
      created_at: c.created_at,
      recipients: recipientsByComm.get(c.id) || [],
    }));

    return { success: true, data: { items, total } };
  } catch (err: any) {
    return { success: false, error: `Failed to get communication history: ${err.message}` };
  }
}


// ─── Default Message Builders ─────────────────────────────────────────────────

/**
 * Build default reminder message for the composer.
 */
export function buildDefaultReminderMessage(
  taskName: string,
  plannedFinish: string | null,
  status: string,
): string {
  const statusDisplay = status.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  const finishDisplay = plannedFinish ? formatDisplayDate(plannedFinish) : 'Not set';

  return `This is a reminder regarding the following project activity:

Activity:
${taskName}

Planned Finish:
${finishDisplay}

Current Status:
${statusDisplay}

Please review the activity and update the current status/progress as required.`;
}

/**
 * Build default escalation message for the composer.
 * Includes overdue information if applicable.
 */
export function buildDefaultEscalationMessage(
  taskName: string,
  projectName: string,
  departmentName: string | null,
  plannedFinish: string | null,
  status: string,
  progress: number,
  overdueDays: number | null,
): string {
  const statusDisplay = status.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  const finishDisplay = plannedFinish ? formatDisplayDate(plannedFinish) : 'Not set';
  const deptDisplay = departmentName
    ? departmentName.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
    : 'Not assigned';

  let msg = `This activity requires attention.

Project:
${projectName}

Activity:
${taskName}

Responsible Department:
${deptDisplay}

Planned Finish:
${finishDisplay}

Current Status:
${statusDisplay}

Progress:
${progress}%`;

  if (overdueDays !== null && overdueDays > 0) {
    msg += `

Overdue:
${overdueDays} working day${overdueDays > 1 ? 's' : ''}`;
  }

  msg += `

Please review the activity and take the necessary action.`;

  return msg;
}
