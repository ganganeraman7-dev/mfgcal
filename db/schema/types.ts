/**
 * MfgCal RFQ Tracker — Database TypeScript Interfaces v1.0
 * Production schema types for Cloudflare D1 (SQLite)
 */

// ============================================================
// ENUMS
// ============================================================

export type SubscriptionPlan = 'free' | 'starter' | 'professional' | 'enterprise';
export type WorkspaceStatus = 'active' | 'suspended' | 'deactivated';

export type CustomerType = 'oem' | 'tier1' | 'tier2' | 'other';
export type CustomerStatus = 'active' | 'inactive';

export type RfqPriority = 'low' | 'normal' | 'high' | 'critical';

export type RfqStatus =
  | 'new'
  | 'development'
  | 'parallel_review'
  | 'consolidation'
  | 'customer_pricing'
  | 'management_review'
  | 'quote_ready'
  | 'quote_sent'
  | 'won'
  | 'lost'
  | 'hold'
  | 'cancelled';

export type ManufacturingProcess =
  | 'press_parts'
  | 'injection_molding'
  | 'machining'
  | 'fabrication'
  | 'casting'
  | 'tool_manufacturing'
  | 'assembly'
  | 'other';

export type DepartmentCode =
  | 'BD'
  | 'DEV'
  | 'MFG_ENG'
  | 'TOOL_ENG'
  | 'MATERIAL'
  | 'SOURCING'
  | 'PRICING'
  | 'MGMT'
  | 'ADMIN';

export type TaskStatus =
  | 'assigned'
  | 'in_progress'
  | 'completed'
  | 'clarification_requested'
  | 'rejected'
  | 'overdue'
  | 'revision_pending';

export type RevisionStatus = 'pending' | 'completed';

export type AttachmentCategory =
  | 'customer_rfq'
  | '2d_drawing'
  | '3d_model'
  | 'step_file'
  | 'process_feasibility'
  | 'tool_feasibility'
  | 'material_feasibility'
  | 'supplier_quote'
  | 'cost_sheet'
  | 'management_approval'
  | 'quotation'
  | 'general';

export type RfqOutcome = 'won' | 'lost' | 'hold' | 'cancelled';

export type EmailStatus = 'pending' | 'sent' | 'failed';

export type NotificationType =
  | 'rfq_created'
  | 'task_assigned'
  | 'task_completed'
  | 'task_rejected'
  | 'clarification_requested'
  | 'revision_created'
  | 'stage_advanced'
  | 'rfq_overdue'
  | 'management_approved'
  | 'management_rejected'
  | 'quotation_submitted'
  | 'rfq_won'
  | 'rfq_lost';

export type ActivityAction =
  | 'rfq.created'
  | 'rfq.updated'
  | 'rfq.status_changed'
  | 'rfq.archived'
  | 'rfq.revision_created'
  | 'task.assigned'
  | 'task.status_changed'
  | 'task.completed'
  | 'task.rejected'
  | 'task.clarification_requested'
  | 'attachment.uploaded'
  | 'attachment.downloaded'
  | 'comment.added'
  | 'outcome.recorded';

// ============================================================
// TABLE INTERFACES
// ============================================================

export interface Company {
  id: string;
  company_code: string;
  company_name: string;
  industry: string | null;
  company_type: string | null;
  gst_number: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  country: string;
  contact_person: string;
  contact_email: string;
  contact_phone: string | null;
  subscription_plan: SubscriptionPlan;
  workspace_status: WorkspaceStatus;
  created_at: string;
  updated_at: string;
}

export interface Department {
  id: string;
  company_id: string;
  department_code: DepartmentCode;
  department_name: string;
  is_active: number;
  created_at: string;
}

export interface Role {
  id: string;
  company_id: string;
  role_name: string;
  role_description: string | null;
  created_at: string;
}

export interface User {
  id: string;
  company_id: string;
  department_id: string | null;
  role_id: string | null;
  employee_code: string | null;
  first_name: string;
  last_name: string;
  email: string;
  phone: string | null;
  password_hash: string;
  is_active: number;
  last_login: string | null;
  created_at: string;
  updated_at: string;
}

export interface Customer {
  id: string;
  company_id: string;
  customer_code: string;
  customer_name: string;
  customer_type: CustomerType;
  gst_number: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  country: string;
  website: string | null;
  primary_contact_name: string | null;
  primary_contact_email: string | null;
  primary_contact_phone: string | null;
  status: CustomerStatus;
  created_at: string;
  updated_at: string;
}

export interface Rfq {
  id: string;
  company_id: string;
  internal_rfq_number: string;
  customer_id: string;
  customer_rfq_number: string | null;
  customer_part_number: string | null;
  customer_drawing_number: string | null;
  customer_revision: string | null;
  industry: string | null;
  product_type: string | null;
  manufacturing_process: ManufacturingProcess;
  part_name: string | null;
  part_description: string | null;
  annual_volume: number | null;
  sop_date: string | null;
  rfq_received_date: string;
  quote_due_date: string;
  business_potential: number | null;
  target_price: number | null;
  priority: RfqPriority;
  current_status: RfqStatus;
  rfq_age_days: number;
  revision_count: number;
  rfq_owner_id: string;
  assigned_development_user_id: string | null;
  is_archived: number;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface RfqRevision {
  id: string;
  company_id: string;
  rfq_id: string;
  revision_number: number;
  revision_reference: string | null;
  revision_reason: string;
  created_by: string;
  revision_date: string;
  affected_departments: string | null;
  revision_status: RevisionStatus;
  created_at: string;
}

export interface RfqDepartmentTarget {
  id: string;
  company_id: string;
  rfq_id: string;
  department_id: string;
  assigned_by: string;
  target_date: string;
  sla_days: number;
  created_at: string;
}

export interface RfqDepartmentTask {
  id: string;
  company_id: string;
  rfq_id: string;
  department_id: string;
  assigned_to: string;
  assigned_by: string;
  assigned_date: string;
  target_date: string;
  actual_completion_date: string | null;
  status: TaskStatus;
  remarks: string | null;
  rejection_reason: string | null;
  clarification_reason: string | null;
  revision_required: number;
  attachment_count: number;
  created_at: string;
  updated_at: string;
}

export interface RfqAttachment {
  id: string;
  company_id: string;
  rfq_id: string;
  revision_id: string | null;
  department_id: string | null;
  attachment_category: AttachmentCategory;
  file_name: string;
  storage_path: string;
  file_size: number;
  uploaded_by: string;
  uploaded_at: string;
  download_count: number;
}

export interface RfqComment {
  id: string;
  company_id: string;
  rfq_id: string;
  department_id: string | null;
  comment_text: string;
  created_by: string;
  created_at: string;
}

export interface RfqActivityLog {
  id: string;
  company_id: string;
  rfq_id: string;
  action_type: ActivityAction;
  old_value: string | null;
  new_value: string | null;
  performed_by: string;
  performed_at: string;
}

export interface Notification {
  id: string;
  company_id: string;
  user_id: string;
  rfq_id: string | null;
  notification_type: NotificationType;
  title: string;
  message: string;
  is_read: number;
  created_at: string;
}

export interface EmailQueue {
  id: string;
  company_id: string;
  rfq_id: string | null;
  recipient_email: string;
  email_type: string;
  subject: string;
  status: EmailStatus;
  created_at: string;
  sent_at: string | null;
}

export interface RfqStatusHistory {
  id: string;
  company_id: string;
  rfq_id: string;
  old_status: RfqStatus;
  new_status: RfqStatus;
  changed_by: string;
  change_reason: string | null;
  changed_at: string;
}

export interface RfqOutcomeRecord {
  id: string;
  company_id: string;
  rfq_id: string;
  outcome: RfqOutcome;
  outcome_date: string;
  loss_reason: string | null;
  business_value: number | null;
  created_by: string;
}

export interface RfqNumberSequence {
  company_id: string;
  year_month: string;
  last_seq: number;
}

// ============================================================
// COMPOSITE / VIEW TYPES
// ============================================================

export interface RfqWithRelations extends Rfq {
  customer_name: string;
  owner_name: string;
  development_user_name: string | null;
}

export interface TaskWithRelations extends RfqDepartmentTask {
  rfq_number: string;
  department_name: string;
  assigned_to_name: string;
  assigned_by_name: string;
}

export interface DashboardMetrics {
  total_rfqs: number;
  active_rfqs: number;
  overdue_rfqs: number;
  won_count: number;
  lost_count: number;
  win_rate: number;
  pipeline_value: number;
  avg_cycle_days: number;
  rfqs_by_status: Record<RfqStatus, number>;
  rfqs_by_priority: Record<RfqPriority, number>;
  rfqs_by_department_status: Record<string, Record<TaskStatus, number>>;
}
