/**
 * RFQ Communication Service — Reminder & Escalation System
 *
 * Handles manual and automatic reminders/escalations with:
 * - Proper workflow-step identity (supports repeated departments)
 * - Idempotency (request_id for manual, auto_event_key for automatic)
 * - Multiple TO/CC recipients with manual email entry
 * - Email delivery through existing email_queue (NOT direct Brevo)
 * - In-app notifications for internal users
 * - Timeline integration
 * - Tenant isolation
 */

import { can, type AccessType } from '../rbac';

// ============================================================
// TYPES
// ============================================================

export type CommunicationType = 'reminder' | 'manager_escalation' | 'management_escalation';
export type CommunicationSource = 'manual' | 'automatic';

export interface RecipientInput {
  type: 'to' | 'cc';
  email: string;
  user_id?: string;
  name?: string;
  is_external?: boolean;
}

export interface ManualCommunicationRequest {
  company_id: string;
  rfq_id: string;
  communication_type: CommunicationType;
  sent_by_user_id: string;
  sent_by_name: string;
  request_id: string;
  recipients: RecipientInput[];
  subject: string;
  message: string;
  workflow_step_id?: string;
  department_task_id?: string;
}

export interface AutomaticCommunicationRequest {
  company_id: string;
  rfq_id: string;
  communication_type: CommunicationType;
  escalation_level?: number;
  recipients: RecipientInput[];
  subject: string;
  message: string;
  workflow_step_id?: string;
  department_task_id?: string;
  auto_event_key: string;
}

export interface CommunicationHistoryEntry {
  id: string;
  communication_type: CommunicationType;
  source: CommunicationSource;
  escalation_level: number | null;
  subject: string;
  message: string;
  sent_by_name: string | null;
  status: string;
  created_at: string;
  recipients: { type: string; email: string; name: string | null; is_external: number }[];
  workflow_step_id: string | null;
}

export interface ManagerResolution {
  user_id: string | null;
  email: string | null;
  name: string | null;
  configured: boolean;
}

export interface CommunicationResult {
  success: boolean;
  communication_id?: string;
  error?: string;
  duplicate?: boolean;
}

// ============================================================
// PERMISSIONS — uses canonical RBAC (resource-permission model)
//
// Authorization is permission-based, NOT access-type-based.
// This ensures the feature survives:
// - new departments
// - renamed departments
// - different industries
// - different workflow templates
//
// Send Reminder & Escalate to Manager: requires rfqs.edit
//   (any operational user who can legitimately manage/action the RFQ)
//
// Escalate to Management: requires rfqs.approve
//   (intentionally stronger — management/admin/BD level)
// ============================================================

/**
 * Can this user send reminders?
 * Requires rfqs.edit OR rfqs.approve — any operational user who can manage/action RFQs.
 * rfqs.edit covers: admin, BD, PD, customer_pricing, and ALL dynamic departments.
 * rfqs.approve covers: management (who can approve but not edit).
 * Excludes: read_only users.
 */
export function canSendReminderV2(accessType: string): boolean {
  return can(accessType, 'rfqs', 'edit') || can(accessType, 'rfqs', 'approve');
}

/**
 * Can this user escalate to the department manager?
 * Requires rfqs.edit OR rfqs.approve — same as Send Reminder.
 * Any operational user who can manage the RFQ should be able to escalate.
 */
export function canEscalateToManager(accessType: string): boolean {
  return can(accessType, 'rfqs', 'edit') || can(accessType, 'rfqs', 'approve');
}

/**
 * Can this user escalate to Management?
 * Requires rfqs.approve — intentionally stronger permission.
 * Currently: admin, management, BD.
 * NOT available to department reviewers (PD, engineering, pricing, etc.)
 */
export function canEscalateToManagement(accessType: string): boolean {
  return can(accessType, 'rfqs', 'approve');
}

// ============================================================
// TERMINAL STATE CHECK
// ============================================================

const TERMINAL_STATUSES = ['won', 'lost', 'cancelled', 'archived'];

export function isTerminalRfq(status: string): boolean {
  return TERMINAL_STATUSES.includes(status);
}

// ============================================================
// VALIDATION
// ============================================================

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_RECIPIENTS = 20;
const MAX_SUBJECT_LENGTH = 500;
const MAX_MESSAGE_LENGTH = 5000;

export interface ValidationError {
  field: string;
  message: string;
}

export function validateCommunicationRequest(req: ManualCommunicationRequest): ValidationError[] {
  const errors: ValidationError[] = [];

  if (!req.request_id || req.request_id.length < 10) {
    errors.push({ field: 'request_id', message: 'Valid request_id required for idempotency' });
  }
  if (!req.rfq_id) {
    errors.push({ field: 'rfq_id', message: 'RFQ ID is required' });
  }
  if (!req.company_id) {
    errors.push({ field: 'company_id', message: 'Company ID is required' });
  }
  if (!req.subject || req.subject.trim().length === 0) {
    errors.push({ field: 'subject', message: 'Subject is required' });
  }
  if (req.subject && req.subject.length > MAX_SUBJECT_LENGTH) {
    errors.push({ field: 'subject', message: `Subject must be under ${MAX_SUBJECT_LENGTH} characters` });
  }
  if (!req.message || req.message.trim().length === 0) {
    errors.push({ field: 'message', message: 'Message is required' });
  }
  if (req.message && req.message.length > MAX_MESSAGE_LENGTH) {
    errors.push({ field: 'message', message: `Message must be under ${MAX_MESSAGE_LENGTH} characters` });
  }
  if (!req.recipients || req.recipients.length === 0) {
    errors.push({ field: 'recipients', message: 'At least one recipient is required' });
  }
  if (req.recipients && req.recipients.length > MAX_RECIPIENTS) {
    errors.push({ field: 'recipients', message: `Maximum ${MAX_RECIPIENTS} recipients allowed` });
  }

  // Validate each recipient email
  if (req.recipients) {
    for (let i = 0; i < req.recipients.length; i++) {
      const r = req.recipients[i];
      if (!r.email || !EMAIL_RE.test(r.email)) {
        errors.push({ field: `recipients[${i}].email`, message: `Invalid email: ${r.email || '(empty)'}` });
      }
    }
  }

  return errors;
}

// ============================================================
// HELPERS
// ============================================================

function uuid(): string { return crypto.randomUUID(); }
function now(): string { return new Date().toISOString().replace('T', ' ').slice(0, 19); }

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function deduplicateRecipients(recipients: RecipientInput[]): RecipientInput[] {
  const seen = new Set<string>();
  return recipients.filter(r => {
    const key = r.email.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Build auto_event_key for idempotency of automatic communications.
 * Format: company:rfq:step_or_dept_task:type:level
 */
export function buildAutoEventKey(
  companyId: string,
  rfqId: string,
  stepIdentity: string,
  type: CommunicationType,
  level?: number
): string {
  return `${companyId}:${rfqId}:${stepIdentity}:${type}:${level || 0}`;
}
