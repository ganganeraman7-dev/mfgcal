/**
 * WORKFLOW OWNERSHIP MATRIX — SINGLE SOURCE OF TRUTH
 * ==================================================
 *
 * Every workflow stage is defined here exactly once: its human label, the
 * department that OWNS it (access_type), the display label of that owner, the
 * actions the owner may perform, and the stage(s) it may transition to.
 *
 * Dashboards, the permission engine, the work-queue scoper and the pipeline
 * transition engine ALL derive from this matrix. Defining ownership in one
 * place prevents the class of bug where a stage was labelled e.g.
 * "BD - Quote Send" in one surface while another surface treated it as
 * Customer Pricing work.
 *
 * Canonical pipeline statuses are the keys. Legacy/alias statuses are mapped
 * onto their canonical stage via STAGE_ALIASES so older rows resolve correctly.
 */

import type { AccessType } from '../rbac';

export interface MatrixAction {
  /** Stable action id (used by the transition handler). */
  id: string;
  /** Button label shown to the owning department. */
  label: string;
  /** Pipeline status this action transitions the RFQ into. */
  targetStatus: string;
  style: 'primary' | 'success' | 'danger' | 'warning';
}

export interface WorkflowStage {
  /** Canonical pipeline status. */
  stage: string;
  /** Human-readable stage name (shown in lists, timelines, badges). */
  label: string;
  /** The department (access_type) that owns this stage and may act on it. */
  ownerAccessType: AccessType;
  /** Display name of the owning department. */
  ownerLabel: string;
  /** Actions the owning department may perform at this stage. */
  actions: MatrixAction[];
  /** Legal next stage(s). Drives transition validation (may include paths with no button). */
  next: string[];
}

/**
 * THE MATRIX. One entry per canonical stage.
 *
 * Ownership notes that encode the approved workflow:
 *  - `quote_ready` (Submit Quote → customer) is owned by CUSTOMER PRICING, not
 *    Business Development. Sending the quotation is a Customer Pricing duty.
 *  - `quote_sent` (record customer decision: won/lost) is owned by Business
 *    Development, who owns the customer relationship.
 */
export const WORKFLOW_MATRIX: Record<string, WorkflowStage> = {
  new: {
    stage: 'new',
    label: 'Business Development',
    ownerAccessType: 'business_development',
    ownerLabel: 'Business Development',
    actions: [{ id: 'advance_reviewing', label: 'Assign to Product Development', targetStatus: 'reviewing', style: 'primary' }],
    next: ['reviewing'],
  },
  reviewing: {
    stage: 'reviewing',
    label: 'Product Development',
    ownerAccessType: 'product_development',
    ownerLabel: 'Product Development',
    actions: [{ id: 'advance_parallel', label: 'Send to Department Review', targetStatus: 'parallel_review', style: 'primary' }],
    next: ['parallel_review', 'management_review'],
  },
  parallel_review: {
    stage: 'parallel_review',
    label: 'Parallel Department Review',
    // PD owns/coordinates the RFQ while reviewer departments execute their tasks.
    ownerAccessType: 'product_development',
    ownerLabel: 'Parallel Department Review',
    // No manual button: advancement to consolidation is gated on all dept tasks
    // completing (see advanceWorkflow / autoAdvanceIfParallelComplete).
    actions: [],
    next: ['consolidation'],
  },
  consolidation: {
    stage: 'consolidation',
    label: 'PD Consolidation',
    ownerAccessType: 'product_development',
    ownerLabel: 'Product Development',
    actions: [{ id: 'advance_costing', label: 'Send to Customer Pricing', targetStatus: 'costing', style: 'primary' }],
    next: ['costing'],
  },
  costing: {
    stage: 'costing',
    label: 'Customer Pricing',
    ownerAccessType: 'customer_pricing',
    ownerLabel: 'Customer Pricing',
    actions: [{ id: 'advance_mgmt', label: 'Send for Management Review', targetStatus: 'management_review', style: 'primary' }],
    next: ['management_review'],
  },
  management_review: {
    stage: 'management_review',
    label: 'Management Review',
    ownerAccessType: 'management',
    ownerLabel: 'Management',
    actions: [
      { id: 'approve', label: '✓ Approve', targetStatus: 'quote_ready', style: 'success' },
      { id: 'reject', label: '↩ Send Back to Pricing', targetStatus: 'costing', style: 'warning' },
      { id: 'send_back_pd', label: '↩ Send Back to Product Dev', targetStatus: 'reviewing', style: 'warning' },
    ],
    next: ['quote_ready', 'costing', 'reviewing'],
  },
  quote_ready: {
    stage: 'quote_ready',
    label: 'Quote Ready',
    // Quote SENDING is a Customer Pricing responsibility (not BD).
    ownerAccessType: 'customer_pricing',
    ownerLabel: 'Customer Pricing',
    actions: [{ id: 'submit_quote', label: '📤 Submit Quote', targetStatus: 'quote_sent', style: 'primary' }],
    next: ['quote_sent'],
  },
  quote_sent: {
    stage: 'quote_sent',
    label: 'Quote Submitted',
    // Recording the customer's decision is owned by Business Development.
    ownerAccessType: 'business_development',
    ownerLabel: 'Business Development',
    actions: [
      { id: 'mark_won', label: '🏆 Mark Won', targetStatus: 'won', style: 'success' },
      { id: 'mark_lost', label: '✕ Mark Lost', targetStatus: 'lost', style: 'danger' },
    ],
    next: ['won', 'lost', 'cancelled'],
  },
  won: {
    stage: 'won', label: 'Won',
    ownerAccessType: 'business_development', ownerLabel: 'Business Development',
    actions: [], next: ['archived'],
  },
  lost: {
    stage: 'lost', label: 'Lost',
    ownerAccessType: 'business_development', ownerLabel: 'Business Development',
    actions: [], next: ['archived'],
  },
  cancelled: {
    stage: 'cancelled', label: 'Cancelled',
    ownerAccessType: 'business_development', ownerLabel: 'Business Development',
    actions: [], next: ['archived'],
  },
  archived: {
    stage: 'archived', label: 'Archived',
    ownerAccessType: 'business_development', ownerLabel: 'Business Development',
    actions: [], next: [],
  },
};

/** Canonical stage order. */
export const MATRIX_STAGES = Object.keys(WORKFLOW_MATRIX);

/**
 * Legacy / refactor-era status values mapped onto their canonical stage so that
 * older rows and alternate naming resolve to the same ownership rules.
 */
export const STAGE_ALIASES: Record<string, string> = {
  rfq_received: 'new',
  rfq_preparation: 'reviewing',
  department_reviews: 'parallel_review',
  development_consolidation: 'consolidation',
  pricing_review: 'costing',
  quote_preparation: 'quote_ready',
  quote_submitted: 'quote_sent',
};

/** Resolve any status (canonical or legacy alias) to its canonical stage key. */
export function resolveStage(status: string | null | undefined): string {
  if (!status) return '';
  return STAGE_ALIASES[status] || status;
}

/** Look up the matrix entry for any status (resolves aliases). */
export function getStage(status: string | null | undefined): WorkflowStage | undefined {
  return WORKFLOW_MATRIX[resolveStage(status)];
}

/** Owning department access_type for a status, or undefined if unknown. */
export function ownerAccessTypeFor(status: string): AccessType | undefined {
  return getStage(status)?.ownerAccessType;
}

/** Owning department display label for a status. */
export function ownerLabelFor(status: string): string {
  return getStage(status)?.ownerLabel ?? status;
}

/** Actions available at a status for the owning department. */
export function actionsFor(status: string): MatrixAction[] {
  return getStage(status)?.actions ?? [];
}

/** Legal next stages for a status. */
export function nextStagesFor(status: string): string[] {
  return getStage(status)?.next ?? [];
}

/** Human-readable stage label for a status. */
export function stageLabelFor(status: string): string {
  return getStage(status)?.label ?? status;
}

/**
 * Build a record keyed by BOTH canonical stages and their legacy aliases,
 * picking a value from each stage definition. Used to derive the lookup maps
 * consumed by the permission engine, work-queue scoper and pipeline engine.
 */
function expand<T>(pick: (s: WorkflowStage) => T): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [key, def] of Object.entries(WORKFLOW_MATRIX)) out[key] = pick(def);
  for (const [alias, canonical] of Object.entries(STAGE_ALIASES)) {
    const def = WORKFLOW_MATRIX[canonical];
    if (def) out[alias] = pick(def);
  }
  return out;
}

/** status (canonical + alias) → owning access_type. */
export const STAGE_OWNER_ACCESS_TYPE_MAP: Record<string, AccessType> = expand((s) => s.ownerAccessType);
/** status (canonical + alias) → owning department label. */
export const STAGE_OWNER_LABEL_MAP: Record<string, string> = expand((s) => s.ownerLabel);
/** status (canonical + alias) → available actions. */
export const STAGE_ACTIONS_MAP: Record<string, MatrixAction[]> = expand((s) => s.actions);
