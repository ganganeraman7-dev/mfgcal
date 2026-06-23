/**
 * MfgCal Notification Engine — Types & Channel Abstraction v1.0
 */

// ============================================================
// 25 NOTIFICATION TYPES
// ============================================================

export const NOTIFICATION_TYPES = [
  'rfq_created',
  'rfq_assigned',
  'rfq_accepted',
  'rfq_started',
  'rfq_completed',
  'clarification_requested',
  'clarification_resolved',
  'rejected',
  'rejection_resolved',
  'revision_created',
  'revision_assigned',
  'revision_completed',
  'overdue_warning',
  'escalation_notice',
  'pricing_completed',
  'management_approval_required',
  'management_approved',
  'management_rejected',
  'quote_ready',
  'quote_submitted',
  'rfq_won',
  'rfq_lost',
  'rfq_hold',
  'rfq_cancelled',
  'system_announcement',
] as const;

export type NotificationType = typeof NOTIFICATION_TYPES[number];

// ============================================================
// NOTIFICATION CATEGORIES (for filtering)
// ============================================================

export type NotificationCategory = 'rfq' | 'revision' | 'approval' | 'rejection' | 'clarification' | 'escalation' | 'system';

export const TYPE_CATEGORY: Record<NotificationType, NotificationCategory> = {
  rfq_created: 'rfq', rfq_assigned: 'rfq', rfq_accepted: 'rfq', rfq_started: 'rfq', rfq_completed: 'rfq',
  clarification_requested: 'clarification', clarification_resolved: 'clarification',
  rejected: 'rejection', rejection_resolved: 'rejection',
  revision_created: 'revision', revision_assigned: 'revision', revision_completed: 'revision',
  overdue_warning: 'escalation', escalation_notice: 'escalation',
  pricing_completed: 'approval', management_approval_required: 'approval', management_approved: 'approval', management_rejected: 'approval',
  quote_ready: 'rfq', quote_submitted: 'rfq',
  rfq_won: 'rfq', rfq_lost: 'rfq', rfq_hold: 'rfq', rfq_cancelled: 'rfq',
  system_announcement: 'system',
};

// ============================================================
// CHANNELS (extensible)
// ============================================================

export type NotificationChannel = 'in_app' | 'email' | 'teams' | 'slack' | 'whatsapp' | 'push';

export const ACTIVE_CHANNELS: NotificationChannel[] = ['in_app', 'email'];

// ============================================================
// TEMPLATE VARIABLES
// ============================================================

export interface TemplateVars {
  rfq_number: string;
  customer_name: string;
  customer_rfq_number: string;
  department: string;
  assigned_user: string;
  due_date: string;
  target_date: string;
  status: string;
  priority: string;
  remarks: string;
  revision_number: string;
  rejection_reason: string;
  clarification_reason: string;
  rfq_link: string;
  completion_date?: string;
  actual_days?: string;
  target_days?: string;
  delay_days?: string;
  overdue_days?: string;
  escalation_level?: string;
}

// ============================================================
// NOTIFICATION PAYLOAD
// ============================================================

export interface NotificationPayload {
  type: NotificationType;
  company_id: string;
  rfq_id: string;
  recipients: Recipient[];
  vars: Partial<TemplateVars>;
  triggered_by: string;
}

export interface Recipient {
  user_id: string;
  email: string;
  name: string;
}

// ============================================================
// EMAIL STATUSES
// ============================================================

export type EmailStatus = 'pending' | 'sent' | 'failed' | 'retrying';

// ============================================================
// REMINDER SCHEDULE
// ============================================================

export const REMINDER_SCHEDULE = [
  { days_before: 7, label: '7 days before due' },
  { days_before: 3, label: '3 days before due' },
  { days_before: 1, label: '1 day before due' },
  { days_before: 0, label: 'Due today' },
] as const;

// ============================================================
// ESCALATION MATRIX (5 levels)
// ============================================================

export const ESCALATION_MATRIX = [
  { overdue_days: 1, level: 1, targets: ['assigned_user'] },
  { overdue_days: 3, level: 2, targets: ['assigned_user', 'department_head'] },
  { overdue_days: 5, level: 3, targets: ['assigned_user', 'department_head', 'product_development'] },
  { overdue_days: 7, level: 4, targets: ['assigned_user', 'department_head', 'product_development', 'business_development'] },
  { overdue_days: 10, level: 5, targets: ['assigned_user', 'department_head', 'product_development', 'business_development', 'management'] },
] as const;

export type EscalationLevel = 1 | 2 | 3 | 4 | 5;
