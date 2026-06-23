/**
 * Workflow Validation Rules (SaaS-Ready)
 * No hardcoded review department names. Only core roles checked for stage ownership.
 */

import type { RfqStatus, TaskStatus, DepartmentCode, RejectionCategory, CoreRole } from './types';
import { VALID_TRANSITIONS, VALID_TASK_TRANSITIONS, STAGE_OWNER, CORE_ROLES } from './types';

// ============================================================
// TRANSITION VALIDATION
// ============================================================

export interface TransitionRequest {
  rfq_id: string;
  from_status: RfqStatus;
  to_status: RfqStatus;
  user_department: DepartmentCode;
  user_id: string;
}

export interface ValidationResult {
  allowed: boolean;
  errors: string[];
}

/** Validate RFQ status transition is legal */
export function validateTransition(req: TransitionRequest): ValidationResult {
  const errors: string[] = [];

  const allowed = VALID_TRANSITIONS[req.from_status];
  if (!allowed || !allowed.includes(req.to_status)) {
    errors.push(`Transition from "${req.from_status}" to "${req.to_status}" is not permitted.`);
    return { allowed: false, errors };
  }

  // Check department ownership — compare uppercase code against stage owner
  const owner = STAGE_OWNER[req.from_status];
  const userCode = req.user_department.toUpperCase();
  if (userCode !== owner && userCode !== 'ADMIN') {
    errors.push(`Only ${owner} department can advance from "${req.from_status}". Your department: ${req.user_department}.`);
  }

  return { allowed: errors.length === 0, errors };
}

// ============================================================
// ENTRY CONDITIONS (per stage)
// ============================================================

export interface RfqContext {
  has_customer: boolean;
  has_rfq_number: boolean;
  has_received_date: boolean;
  has_due_date: boolean;
  has_development_assignee: boolean;
  has_department_targets: boolean;
  development_remarks_complete: boolean;
  mandatory_fields_complete: boolean;
  attachments_verified: boolean;
  all_dept_tasks_complete: boolean;
  pending_dept_tasks: string[];
  consolidation_complete: boolean;
  pricing_complete: boolean;
  management_decision: 'approved' | 'rejected' | 'rework' | null;
  quotation_uploaded: boolean;
}

/** Check if entry conditions for target status are met */
export function validateEntryConditions(to_status: RfqStatus, ctx: RfqContext): ValidationResult {
  const errors: string[] = [];

  switch (to_status) {
    case 'rfq_preparation':
      if (!ctx.has_customer) errors.push('Customer is required.');
      if (!ctx.has_rfq_number) errors.push('Internal RFQ number is required.');
      if (!ctx.has_received_date) errors.push('RFQ received date is required.');
      if (!ctx.has_due_date) errors.push('Quote due date is required.');
      if (!ctx.has_development_assignee) errors.push('Development engineer must be assigned.');
      break;

    case 'department_reviews':
      if (!ctx.development_remarks_complete) errors.push('Development remarks must be completed.');
      if (!ctx.mandatory_fields_complete) errors.push('All mandatory fields must be filled.');
      if (!ctx.attachments_verified) errors.push('Attachments must be verified.');
      if (!ctx.has_department_targets) errors.push('Department target dates must be set.');
      break;

    case 'development_consolidation':
      if (!ctx.all_dept_tasks_complete) {
        errors.push('All mandatory department tasks must be completed.');
        for (const dept of ctx.pending_dept_tasks) {
          errors.push(`  - ${dept}: task not completed`);
        }
      }
      break;

    case 'pricing_review':
      if (!ctx.consolidation_complete) errors.push('Development consolidation must be complete.');
      break;

    case 'management_review':
      if (!ctx.pricing_complete) errors.push('All pricing sections must be completed.');
      break;

    case 'quote_ready':
      if (ctx.management_decision !== 'approved') errors.push('Management approval is required.');
      break;

    case 'quote_submitted':
      if (!ctx.quotation_uploaded) errors.push('Quotation document must be uploaded.');
      break;
  }

  return { allowed: errors.length === 0, errors };
}

// ============================================================
// TASK TRANSITION VALIDATION
// ============================================================

export interface TaskTransitionRequest {
  task_id: string;
  from_status: TaskStatus;
  to_status: TaskStatus;
  user_id: string;
  remarks?: string;
  rejection_category?: RejectionCategory;
  rejection_reason?: string;
  clarification_reason?: string;
}

export function validateTaskTransition(req: TaskTransitionRequest): ValidationResult {
  const errors: string[] = [];

  const allowed = VALID_TASK_TRANSITIONS[req.from_status];
  if (!allowed || !allowed.includes(req.to_status)) {
    errors.push(`Task cannot move from "${req.from_status}" to "${req.to_status}".`);
    return { allowed: false, errors };
  }

  if (req.to_status === 'completed') {
    if (!req.remarks || req.remarks.trim().length === 0) {
      errors.push('Remarks are mandatory when completing a task.');
    }
  }

  if (req.to_status === 'rejected') {
    if (!req.rejection_category) errors.push('Rejection category is required.');
    if (!req.rejection_reason || req.rejection_reason.trim().length === 0) errors.push('Rejection reason is required.');
    if (!req.remarks || req.remarks.trim().length === 0) errors.push('Remarks are mandatory for rejection.');
  }

  if (req.to_status === 'clarification_requested') {
    if (!req.clarification_reason || req.clarification_reason.trim().length === 0) {
      errors.push('Clarification description is required.');
    }
  }

  return { allowed: errors.length === 0, errors };
}

// ============================================================
// REVISION VALIDATION (no hardcoded department codes)
// ============================================================

export interface RevisionRequest {
  rfq_id: string;
  user_department: DepartmentCode;
  customer_revision: string;
  revision_reason: string;
  affected_department_ids: string[]; // DB department IDs, not codes
  has_documents: boolean;
}

export function validateRevision(req: RevisionRequest): ValidationResult {
  const errors: string[] = [];

  const userCode = req.user_department.toUpperCase();
  if (userCode !== 'BD' && userCode !== 'ADMIN') {
    errors.push('Only Business Development can create revisions.');
  }
  if (!req.customer_revision || req.customer_revision.trim().length === 0) {
    errors.push('Customer revision reference is required.');
  }
  if (!req.revision_reason || req.revision_reason.trim().length === 0) {
    errors.push('Revision reason is required.');
  }
  if (!req.affected_department_ids || req.affected_department_ids.length === 0) {
    errors.push('At least one affected department must be selected.');
  }
  if (!req.has_documents) {
    errors.push('Revision documents must be attached.');
  }

  return { allowed: errors.length === 0, errors };
}
