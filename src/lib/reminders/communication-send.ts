/**
 * RFQ Communication Service — Part 2: Send Operations
 *
 * Core functions for sending manual and automatic communications.
 * Routes all emails through email_queue (never direct Brevo).
 * Creates in-app notifications for internal users.
 * Records timeline events.
 */

import {
  type ManualCommunicationRequest,
  type AutomaticCommunicationRequest,
  type CommunicationResult,
  type CommunicationHistoryEntry,
  type ManagerResolution,
  type RecipientInput,
  type CommunicationType,
  validateCommunicationRequest,
  deduplicateRecipients,
  escapeHtml,
} from './communication-service';

function uuid(): string { return crypto.randomUUID(); }
function now(): string { return new Date().toISOString().replace('T', ' ').slice(0, 19); }

// ============================================================
// SEND MANUAL COMMUNICATION
// ============================================================

export async function sendManualCommunication(
  db: D1Database,
  req: ManualCommunicationRequest
): Promise<CommunicationResult> {
  // 1. Validate
  const errors = validateCommunicationRequest(req);
  if (errors.length > 0) {
    return { success: false, error: errors.map(e => e.message).join('; ') };
  }

  // 2. Idempotency check — same request_id returns existing
  const existing = await db.prepare(
    `SELECT id FROM rfq_communications WHERE request_id = ?`
  ).bind(req.request_id).first<{ id: string }>();

  if (existing) {
    return { success: true, communication_id: existing.id, duplicate: true };
  }

  // 3. Deduplicate recipients
  const recipients = deduplicateRecipients(req.recipients);
  if (recipients.length === 0) {
    return { success: false, error: 'No valid recipients after deduplication' };
  }

  // 4. Insert communication record
  const commId = uuid();
  const ts = now();

  await db.prepare(`
    INSERT INTO rfq_communications (id, company_id, rfq_id, workflow_step_id, department_task_id,
      communication_type, source, subject, message, sent_by, sent_by_name, request_id, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 'manual', ?, ?, ?, ?, ?, 'sent', ?)
  `).bind(
    commId, req.company_id, req.rfq_id, req.workflow_step_id || null, req.department_task_id || null,
    req.communication_type, req.subject, req.message, req.sent_by_user_id, req.sent_by_name,
    req.request_id, ts
  ).run();

  // 5. Insert recipients and queue emails/notifications
  for (const r of recipients) {
    const recipId = uuid();
    const isInternal = !!r.user_id && !r.is_external;
    const channel = isInternal ? 'both' : 'email';

    await db.prepare(`
      INSERT INTO rfq_communication_recipients (id, communication_id, recipient_type, user_id, email, name, is_external, channel, delivery_status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
    `).bind(recipId, commId, r.type, r.user_id || null, r.email, r.name || null, r.is_external ? 1 : 0, channel, ts).run();

    // Queue email through existing email_queue
    const emailHtml = buildCommunicationEmailHtml(req.communication_type, req.subject, req.message, req.sent_by_name);
    await db.prepare(`
      INSERT INTO email_queue (id, company_id, rfq_id, recipient_email, email_type, subject, status, created_at, retry_count, body_html)
      VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, 0, ?)
    `).bind(uuid(), req.company_id, req.rfq_id, r.email, `rfq_${req.communication_type}`, req.subject, ts, emailHtml).run();

    // In-app notification for internal users
    if (isInternal && r.user_id) {
      const notifType = req.communication_type === 'reminder' ? 'overdue_warning' : 'escalation_notice';
      await db.prepare(`
        INSERT INTO notifications (id, company_id, user_id, rfq_id, notification_type, title, message, is_read, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
      `).bind(uuid(), req.company_id, r.user_id, req.rfq_id, notifType, req.subject, req.message.slice(0, 200), ts).run();
    }
  }

  // 6. Timeline event (one per communication, not per recipient)
  const actionType = req.communication_type === 'reminder' ? 'reminder.sent'
    : req.communication_type === 'manager_escalation' ? 'escalation.manager'
    : 'escalation.management';

  await db.prepare(`
    INSERT INTO rfq_activity_logs (id, company_id, rfq_id, action_type, new_value, performed_by, performed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).bind(
    uuid(), req.company_id, req.rfq_id, actionType,
    JSON.stringify({
      type: req.communication_type,
      source: 'manual',
      recipients: recipients.map(r => r.email),
      subject: req.subject,
    }),
    req.sent_by_user_id, ts
  ).run();

  return { success: true, communication_id: commId };
}

// ============================================================
// SEND AUTOMATIC COMMUNICATION (for cron processor)
// ============================================================

export async function sendAutomaticCommunication(
  db: D1Database,
  req: AutomaticCommunicationRequest
): Promise<CommunicationResult> {
  // 1. Idempotency check — auto_event_key must be unique
  const existing = await db.prepare(
    `SELECT id FROM rfq_communications WHERE auto_event_key = ?`
  ).bind(req.auto_event_key).first<{ id: string }>();

  if (existing) {
    return { success: true, communication_id: existing.id, duplicate: true };
  }

  // 2. Deduplicate
  const recipients = deduplicateRecipients(req.recipients);
  if (recipients.length === 0) {
    return { success: false, error: 'no_valid_recipients' };
  }

  // 3. Insert communication
  const commId = uuid();
  const ts = now();

  await db.prepare(`
    INSERT INTO rfq_communications (id, company_id, rfq_id, workflow_step_id, department_task_id,
      communication_type, source, escalation_level, subject, message, sent_by, sent_by_name,
      auto_event_key, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 'automatic', ?, ?, ?, NULL, 'System', ?, 'sent', ?)
  `).bind(
    commId, req.company_id, req.rfq_id, req.workflow_step_id || null, req.department_task_id || null,
    req.communication_type, req.escalation_level || null, req.subject, req.message,
    req.auto_event_key, ts
  ).run();

  // 4. Insert recipients + queue emails + in-app notifications
  for (const r of recipients) {
    const recipId = uuid();
    const isInternal = !!r.user_id;
    const channel = isInternal ? 'both' : 'email';

    await db.prepare(`
      INSERT INTO rfq_communication_recipients (id, communication_id, recipient_type, user_id, email, name, is_external, channel, delivery_status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
    `).bind(recipId, commId, r.type, r.user_id || null, r.email, r.name || null, r.is_external ? 1 : 0, channel, ts).run();

    // Email via email_queue
    const emailHtml = buildCommunicationEmailHtml(req.communication_type, req.subject, req.message, 'System');
    await db.prepare(`
      INSERT INTO email_queue (id, company_id, rfq_id, recipient_email, email_type, subject, status, created_at, retry_count, body_html)
      VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, 0, ?)
    `).bind(uuid(), req.company_id, req.rfq_id, r.email, `rfq_${req.communication_type}`, req.subject, ts, emailHtml).run();

    // In-app for internal users
    if (isInternal && r.user_id) {
      const notifType = req.communication_type === 'reminder' ? 'overdue_warning' : 'escalation_notice';
      await db.prepare(`
        INSERT INTO notifications (id, company_id, user_id, rfq_id, notification_type, title, message, is_read, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
      `).bind(uuid(), req.company_id, r.user_id, req.rfq_id, notifType, req.subject, req.message.slice(0, 200), ts).run();
    }
  }

  // 5. Timeline
  const actionType = req.communication_type === 'reminder' ? 'reminder.sent'
    : req.communication_type === 'manager_escalation' ? 'escalation.manager'
    : 'escalation.management';

  await db.prepare(`
    INSERT INTO rfq_activity_logs (id, company_id, rfq_id, action_type, new_value, performed_by, performed_at)
    VALUES (?, ?, ?, ?, ?, 'system', ?)
  `).bind(
    uuid(), req.company_id, req.rfq_id, actionType,
    JSON.stringify({
      type: req.communication_type,
      source: 'automatic',
      level: req.escalation_level,
      recipients: recipients.map(r => r.email),
    }), ts
  ).run();

  return { success: true, communication_id: commId };
}

// ============================================================
// RESOLVE DEPARTMENT MANAGER
// ============================================================

export async function resolveDepartmentManager(
  db: D1Database,
  companyId: string,
  departmentId: string
): Promise<ManagerResolution> {
  try {
    const dept = await db.prepare(
      `SELECT d.manager_id, u.email, u.name
       FROM departments d
       LEFT JOIN users u ON d.manager_id = u.id AND u.company_id = ?
       WHERE d.id = ? AND d.company_id = ?`
    ).bind(companyId, departmentId, companyId).first<{ manager_id: string | null; email: string | null; name: string | null }>();

    if (dept?.manager_id && dept.email) {
      return { user_id: dept.manager_id, email: dept.email, name: dept.name, configured: true };
    }
    return { user_id: null, email: null, name: null, configured: false };
  } catch {
    return { user_id: null, email: null, name: null, configured: false };
  }
}

// ============================================================
// RESOLVE MANAGEMENT RECIPIENT
// Uses departments.manager_id where department_code = 'MGMT'
//
// NO FALLBACK to first active access_type='management' user.
// If MGMT department manager is not configured:
//   - Returns configured: false
//   - Automatic escalation: skips with 'management_recipient_not_configured'
//   - Manual escalation: opens composer normally with warning
// ============================================================

export async function resolveManagementRecipient(
  db: D1Database,
  companyId: string
): Promise<ManagerResolution> {
  try {
    // ONLY source: departments.manager_id for MGMT department + active same-company user
    const mgmtDept = await db.prepare(
      `SELECT d.manager_id, u.email, u.name
       FROM departments d
       LEFT JOIN users u ON d.manager_id = u.id AND u.company_id = ? AND u.status = 'active'
       WHERE d.department_code = 'MGMT' AND d.company_id = ? AND d.is_active = 1`
    ).bind(companyId, companyId).first<{ manager_id: string | null; email: string | null; name: string | null }>();

    if (mgmtDept?.manager_id && mgmtDept.email) {
      return { user_id: mgmtDept.manager_id, email: mgmtDept.email, name: mgmtDept.name, configured: true };
    }

    // NOT CONFIGURED — no fallback. Do NOT use:
    // - first management user
    // - first Admin
    // - all MGMT users
    // - random matching access_type user
    return { user_id: null, email: null, name: null, configured: false };
  } catch {
    return { user_id: null, email: null, name: null, configured: false };
  }
}

// ============================================================
// GET COMMUNICATION HISTORY
// ============================================================

export async function getCommunicationHistory(
  db: D1Database,
  rfqId: string,
  companyId: string,
  limit = 50
): Promise<CommunicationHistoryEntry[]> {
  const comms = await db.prepare(`
    SELECT id, communication_type, source, escalation_level, subject, message,
           sent_by_name, status, created_at, workflow_step_id
    FROM rfq_communications
    WHERE rfq_id = ? AND company_id = ?
    ORDER BY created_at DESC
    LIMIT ?
  `).bind(rfqId, companyId, limit).all<any>();

  const entries: CommunicationHistoryEntry[] = [];

  for (const c of comms.results || []) {
    const recipients = await db.prepare(`
      SELECT recipient_type as type, email, name, is_external
      FROM rfq_communication_recipients
      WHERE communication_id = ?
    `).bind(c.id).all<any>();

    entries.push({
      ...c,
      recipients: recipients.results || [],
    });
  }

  return entries;
}

// ============================================================
// EMAIL HTML BUILDER
// ============================================================

function buildCommunicationEmailHtml(
  type: CommunicationType,
  subject: string,
  message: string,
  senderName: string
): string {
  const isEscalation = type !== 'reminder';
  const headerColor = isEscalation ? '#dc2626' : '#6366f1';
  const headerIcon = isEscalation ? '🚨' : '📧';
  const headerLabel = type === 'reminder' ? 'Reminder'
    : type === 'manager_escalation' ? 'Manager Escalation'
    : 'Management Escalation';

  return `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="font-family:Inter,-apple-system,sans-serif;color:#1a1a2e;max-width:600px;margin:0 auto;padding:24px;background:#f8fafc;">
<div style="border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;background:#ffffff;">
  <div style="background:${headerColor};padding:16px 24px;">
    <h2 style="margin:0;font-size:16px;color:#ffffff;">${headerIcon} ${escapeHtml(headerLabel)}</h2>
  </div>
  <div style="padding:24px;">
    <h3 style="margin:0 0 16px;font-size:15px;color:#1a1a2e;">${escapeHtml(subject)}</h3>
    <div style="font-size:14px;line-height:1.6;white-space:pre-wrap;color:#374151;">${escapeHtml(message)}</div>
    <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0 12px;">
    <p style="margin:0;font-size:11px;color:#94a3b8;">Sent by ${escapeHtml(senderName)} via MfgCal RFQ Tracker</p>
  </div>
</div></body></html>`;
}
