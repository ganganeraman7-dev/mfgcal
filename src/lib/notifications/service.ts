/**
 * Notification Dispatch Service
 * Handles in-app + email for every notification event.
 * Channel-agnostic dispatch pattern (future: Teams, Slack, WhatsApp, Push).
 */

import type { NotificationType, NotificationPayload, Recipient, TemplateVars, NotificationChannel } from './types';
import { ACTIVE_CHANNELS, TYPE_CATEGORY } from './types';
import { renderTemplate } from './templates';
import { sendEmail } from '../email';

function id() { return crypto.randomUUID(); }
function now() { return new Date().toISOString().replace('T', ' ').slice(0, 19); }

// ============================================================
// MAIN DISPATCH (called by workflow service)
// ============================================================

export async function dispatch(db: D1Database, env: { BREVO_API_KEY: string }, payload: NotificationPayload): Promise<void> {
  const ts = now();
  const template = renderTemplate(payload.type, payload.vars as Partial<TemplateVars>);
  const title = template?.subject || payload.type.replace(/_/g, ' ');
  const message = buildMessage(payload);

  for (const recipient of payload.recipients) {
    // In-app notification (always)
    await db.prepare(
      `INSERT INTO notifications (id, company_id, user_id, rfq_id, notification_type, title, message, is_read, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`
    ).bind(id(), payload.company_id, recipient.user_id, payload.rfq_id, payload.type, title, message, ts).run();

    // Email (if active channel)
    if (ACTIVE_CHANNELS.includes('email') && template) {
      await db.prepare(
        `INSERT INTO email_queue (id, company_id, rfq_id, recipient_email, email_type, subject, status, created_at, retry_count, body_html) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, 0, ?)`
      ).bind(id(), payload.company_id, payload.rfq_id, recipient.email, payload.type, template.subject, ts, template.html).run();
    }

    // Audit log
    await db.prepare(
      `INSERT INTO rfq_activity_logs (id, company_id, rfq_id, action_type, new_value, performed_by, performed_at) VALUES (?, ?, ?, 'notification.created', ?, ?, ?)`
    ).bind(id(), payload.company_id, payload.rfq_id, JSON.stringify({ type: payload.type, recipient: recipient.user_id }), payload.triggered_by, ts).run();
  }
}

function buildMessage(p: NotificationPayload): string {
  const v = p.vars;
  const parts: string[] = [];
  if (v.rfq_number) parts.push(`RFQ: ${v.rfq_number}`);
  if (v.customer_name) parts.push(`Customer: ${v.customer_name}`);
  if (v.department) parts.push(`Dept: ${v.department}`);
  if (v.remarks) parts.push(v.remarks);
  return parts.join(' | ') || p.type.replace(/_/g, ' ');
}

// ============================================================
// RECIPIENT RESOLVERS
// ============================================================

export async function getRecipientsByDept(db: D1Database, companyId: string, deptCode: string): Promise<Recipient[]> {
  try {
    const { results } = await db.prepare(
      `SELECT u.id as user_id, u.email, u.name FROM users u WHERE u.access_type = ? AND u.company_id = ?`
    ).bind(deptCode === 'BD' ? 'business_development' : deptCode === 'PD' ? 'product_development' : deptCode === 'PRICING' ? 'customer_pricing' : deptCode === 'MGMT' ? 'management' : deptCode, companyId).all<Recipient>();
    return results || [];
  } catch { return []; }
}

export async function getRecipientById(db: D1Database, userId: string): Promise<Recipient | null> {
  try {
    return db.prepare(
      `SELECT id as user_id, email, name FROM users WHERE id = ?`
    ).bind(userId).first<Recipient>();
  } catch { return null; }
}

export async function getDeptHead(db: D1Database, companyId: string, deptCode: string): Promise<Recipient | null> {
  try {
    const accessType = deptCode === 'BD' ? 'business_development' : deptCode === 'PD' ? 'product_development' : deptCode === 'PRICING' ? 'customer_pricing' : deptCode === 'MGMT' ? 'management' : deptCode;
    return db.prepare(
      `SELECT id as user_id, email, name FROM users WHERE access_type = ? AND company_id = ? ORDER BY created_at LIMIT 1`
    ).bind(accessType, companyId).first<Recipient>();
  } catch { return null; }
}

export async function getParticipatingDepts(db: D1Database, companyId: string, rfqId: string): Promise<Recipient[]> {
  try {
    const { results } = await db.prepare(
      `SELECT DISTINCT u.id as user_id, u.email, u.name FROM rfq_department_tasks dt JOIN users u ON dt.assigned_to = u.id WHERE dt.rfq_id = ? AND dt.company_id = ?`
    ).bind(rfqId, companyId).all<Recipient>();
    return results || [];
  } catch { return []; }
}

// ============================================================
// TYPED DISPATCH FUNCTIONS (one per event)
// ============================================================

export async function notifyRfqCreated(db: D1Database, env: { BREVO_API_KEY: string }, companyId: string, rfqId: string, vars: Partial<TemplateVars>, triggeredBy: string) {
  const recipients = [
    ...await getRecipientsByDept(db, companyId, 'PD'),
    ...(vars.assigned_user ? [await getRecipientById(db, vars.assigned_user)].filter(Boolean) as Recipient[] : []),
  ];
  await dispatch(db, env, { type: 'rfq_created', company_id: companyId, rfq_id: rfqId, recipients, vars, triggered_by: triggeredBy });
}

export async function notifyRfqAssigned(db: D1Database, env: { BREVO_API_KEY: string }, companyId: string, rfqId: string, assignedUserId: string, vars: Partial<TemplateVars>, triggeredBy: string) {
  const recipients: Recipient[] = [];
  const user = await getRecipientById(db, assignedUserId);
  if (user) recipients.push(user);
  const head = await getDeptHead(db, companyId, vars.department || '');
  if (head && head.user_id !== assignedUserId) recipients.push(head);
  await dispatch(db, env, { type: 'rfq_assigned', company_id: companyId, rfq_id: rfqId, recipients, vars, triggered_by: triggeredBy });
}

export async function notifyRfqStarted(db: D1Database, env: { BREVO_API_KEY: string }, companyId: string, rfqId: string, vars: Partial<TemplateVars>, triggeredBy: string) {
  const recipients = [...await getRecipientsByDept(db, companyId, 'BD'), ...await getRecipientsByDept(db, companyId, 'PD')];
  await dispatch(db, env, { type: 'rfq_started', company_id: companyId, rfq_id: rfqId, recipients, vars, triggered_by: triggeredBy });
}

export async function notifyRfqCompleted(db: D1Database, env: { BREVO_API_KEY: string }, companyId: string, rfqId: string, vars: Partial<TemplateVars>, triggeredBy: string) {
  const recipients = [...await getRecipientsByDept(db, companyId, 'PD'), ...await getRecipientsByDept(db, companyId, 'BD')];
  await dispatch(db, env, { type: 'rfq_completed', company_id: companyId, rfq_id: rfqId, recipients, vars, triggered_by: triggeredBy });
}

export async function notifyClarificationRequested(db: D1Database, env: { BREVO_API_KEY: string }, companyId: string, rfqId: string, previousOwnerId: string, vars: Partial<TemplateVars>, triggeredBy: string) {
  const recipients: Recipient[] = [];
  const prev = await getRecipientById(db, previousOwnerId);
  if (prev) recipients.push(prev);
  recipients.push(...await getRecipientsByDept(db, companyId, 'BD'), ...await getRecipientsByDept(db, companyId, 'PD'));
  await dispatch(db, env, { type: 'clarification_requested', company_id: companyId, rfq_id: rfqId, recipients, vars, triggered_by: triggeredBy });
}

export async function notifyClarificationResolved(db: D1Database, env: { BREVO_API_KEY: string }, companyId: string, rfqId: string, requestingUserId: string, vars: Partial<TemplateVars>, triggeredBy: string) {
  const user = await getRecipientById(db, requestingUserId);
  await dispatch(db, env, { type: 'clarification_resolved', company_id: companyId, rfq_id: rfqId, recipients: user ? [user] : [], vars, triggered_by: triggeredBy });
}

export async function notifyRejected(db: D1Database, env: { BREVO_API_KEY: string }, companyId: string, rfqId: string, assigningUserId: string, vars: Partial<TemplateVars>, triggeredBy: string) {
  const recipients: Recipient[] = [];
  const assigner = await getRecipientById(db, assigningUserId);
  if (assigner) recipients.push(assigner);
  recipients.push(...await getRecipientsByDept(db, companyId, 'BD'), ...await getRecipientsByDept(db, companyId, 'PD'));
  await dispatch(db, env, { type: 'rejected', company_id: companyId, rfq_id: rfqId, recipients, vars, triggered_by: triggeredBy });
}

export async function notifyRevisionCreated(db: D1Database, env: { BREVO_API_KEY: string }, companyId: string, rfqId: string, affectedDepts: string[], vars: Partial<TemplateVars>, triggeredBy: string) {
  const recipients: Recipient[] = [];
  for (const dept of affectedDepts) recipients.push(...await getRecipientsByDept(db, companyId, dept));
  recipients.push(...await getRecipientsByDept(db, companyId, 'PD'), ...await getRecipientsByDept(db, companyId, 'PRICING'), ...await getRecipientsByDept(db, companyId, 'MGMT'));
  await dispatch(db, env, { type: 'revision_created', company_id: companyId, rfq_id: rfqId, recipients: dedup(recipients), vars, triggered_by: triggeredBy });
}

export async function notifyPricingCompleted(db: D1Database, env: { BREVO_API_KEY: string }, companyId: string, rfqId: string, vars: Partial<TemplateVars>, triggeredBy: string) {
  await dispatch(db, env, { type: 'pricing_completed', company_id: companyId, rfq_id: rfqId, recipients: await getRecipientsByDept(db, companyId, 'MGMT'), vars, triggered_by: triggeredBy });
}

export async function notifyManagementApprovalRequired(db: D1Database, env: { BREVO_API_KEY: string }, companyId: string, rfqId: string, vars: Partial<TemplateVars>, triggeredBy: string) {
  await dispatch(db, env, { type: 'management_approval_required', company_id: companyId, rfq_id: rfqId, recipients: await getRecipientsByDept(db, companyId, 'MGMT'), vars, triggered_by: triggeredBy });
}

export async function notifyManagementApproved(db: D1Database, env: { BREVO_API_KEY: string }, companyId: string, rfqId: string, vars: Partial<TemplateVars>, triggeredBy: string) {
  const recipients = [...await getRecipientsByDept(db, companyId, 'PRICING'), ...await getRecipientsByDept(db, companyId, 'BD')];
  await dispatch(db, env, { type: 'management_approved', company_id: companyId, rfq_id: rfqId, recipients, vars, triggered_by: triggeredBy });
}

export async function notifyManagementRejected(db: D1Database, env: { BREVO_API_KEY: string }, companyId: string, rfqId: string, vars: Partial<TemplateVars>, triggeredBy: string) {
  const recipients = [...await getRecipientsByDept(db, companyId, 'PRICING'), ...await getRecipientsByDept(db, companyId, 'BD')];
  await dispatch(db, env, { type: 'management_rejected', company_id: companyId, rfq_id: rfqId, recipients, vars, triggered_by: triggeredBy });
}

export async function notifyQuoteSubmitted(db: D1Database, env: { BREVO_API_KEY: string }, companyId: string, rfqId: string, vars: Partial<TemplateVars>, triggeredBy: string) {
  const recipients = [...await getRecipientsByDept(db, companyId, 'BD'), ...await getRecipientsByDept(db, companyId, 'MGMT')];
  await dispatch(db, env, { type: 'quote_submitted', company_id: companyId, rfq_id: rfqId, recipients, vars, triggered_by: triggeredBy });
}

export async function notifyRfqOutcome(db: D1Database, env: { BREVO_API_KEY: string }, companyId: string, rfqId: string, outcome: 'won' | 'lost' | 'hold' | 'cancelled', vars: Partial<TemplateVars>, triggeredBy: string) {
  const type = outcome === 'won' ? 'rfq_won' : outcome === 'lost' ? 'rfq_lost' : outcome === 'hold' ? 'rfq_hold' : 'rfq_cancelled';
  const recipients = dedup([
    ...await getRecipientsByDept(db, companyId, 'MGMT'),
    ...await getRecipientsByDept(db, companyId, 'PRICING'),
    ...await getRecipientsByDept(db, companyId, 'PD'),
    ...await getParticipatingDepts(db, companyId, rfqId),
  ]);
  await dispatch(db, env, { type, company_id: companyId, rfq_id: rfqId, recipients, vars, triggered_by: triggeredBy });
}

function dedup(recipients: Recipient[]): Recipient[] {
  const seen = new Set<string>();
  return recipients.filter(r => { if (seen.has(r.user_id)) return false; seen.add(r.user_id); return true; });
}
