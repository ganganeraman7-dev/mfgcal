/**
 * MfgCal RFQ Tracker — Workflow Engine v2.0 (SaaS-Ready)
 * Only 4 core stage-owning roles are hardcoded: BD, PD, PRICING, MGMT.
 * All review departments are dynamically configurable per company.
 */

// ============================================================
// RFQ STATUS (Master Pipeline)
// ============================================================

export const RFQ_STATUSES = [
  'rfq_received',
  'rfq_preparation',
  'department_reviews',
  'development_consolidation',
  'pricing_review',
  'management_review',
  'quote_ready',
  'quote_submitted',
  'won',
  'lost',
  'hold',
  'cancelled',
] as const;

export type RfqStatus = typeof RFQ_STATUSES[number];

// ============================================================
// TASK STATUS (Department Tasks)
// ============================================================

export const TASK_STATUSES = [
  'assigned',
  'in_progress',
  'completed',
  'clarification_requested',
  'rejected',
  'overdue',
  'revision_pending',
] as const;

export type TaskStatus = typeof TASK_STATUSES[number];

// ============================================================
// CORE ROLES (only stage-owning roles are constants)
// ============================================================

export const CORE_ROLES = ['BD', 'PD', 'PRICING', 'MGMT', 'ADMIN'] as const;
export type CoreRole = typeof CORE_ROLES[number];

/** DepartmentCode is now a string — dynamically resolved from DB */
export type DepartmentCode = string;

// ============================================================
// STAGE OWNERS (only core roles own stages)
// ============================================================

export const STAGE_OWNER: Record<RfqStatus, CoreRole> = {
  rfq_received: 'BD',
  rfq_preparation: 'PD',
  department_reviews: 'PD',
  development_consolidation: 'PD',
  pricing_review: 'PRICING',
  management_review: 'MGMT',
  quote_ready: 'PRICING',
  quote_submitted: 'PRICING',
  won: 'BD',
  lost: 'BD',
  hold: 'MGMT',
  cancelled: 'MGMT',
};

// ============================================================
// VALID TRANSITIONS (strict — no skipping)
// ============================================================

export const VALID_TRANSITIONS: Record<RfqStatus, RfqStatus[]> = {
  rfq_received: ['rfq_preparation'],
  rfq_preparation: ['department_reviews'],
  department_reviews: ['development_consolidation'],
  development_consolidation: ['pricing_review'],
  pricing_review: ['management_review'],
  management_review: ['quote_ready', 'pricing_review'],
  quote_ready: ['quote_submitted'],
  quote_submitted: ['won', 'lost', 'hold', 'cancelled'],
  won: [],
  lost: [],
  hold: ['quote_submitted'],
  cancelled: [],
};

// ============================================================
// MANAGEMENT ACTIONS
// ============================================================

export type ManagementAction = 'approve' | 'reject' | 'rework';

// ============================================================
// REJECTION CATEGORIES
// ============================================================

export const REJECTION_CATEGORIES = [
  'technical_not_feasible',
  'capacity_not_available',
  'material_not_available',
  'supplier_not_available',
  'customer_information_missing',
  'commercially_not_viable',
  'other',
] as const;

export type RejectionCategory = typeof REJECTION_CATEGORIES[number];

// ============================================================
// TASK TRANSITIONS
// ============================================================

export const VALID_TASK_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  assigned: ['in_progress'],
  in_progress: ['completed', 'clarification_requested', 'rejected'],
  completed: [],
  clarification_requested: ['in_progress'],
  rejected: [],
  overdue: ['in_progress', 'completed'],
  revision_pending: ['assigned'],
};
