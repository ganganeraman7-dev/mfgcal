/**
 * Unified Work Item — Platform Canonical Read Model
 * ==================================================
 *
 * This is the ONLY object type returned by the Work Queue Engine.
 * Every source of work in MfgCal — regardless of origin — is normalized
 * into UnifiedWorkItem before being presented to any consumer.
 *
 * Invariant: ALL work displayed anywhere in MfgCal MUST first be
 * transformed into UnifiedWorkItem by the Work Queue Engine. No consumer
 * ever directly reads project_tasks, rfqs, activity_approval_requests,
 * or any other source table for work display purposes.
 */

import type { SlaBadge } from '../work-queue';

// ─── Scope ────────────────────────────────────────────────────────────────────

export type WorkScope = 'user' | 'team' | 'department' | 'company' | 'approver' | 'external';

// ─── Source Discriminator ─────────────────────────────────────────────────────

export type WorkItemSource = 'rfq' | 'project_activity' | 'approval';
// Future additions: | 'risk' | 'module' | 'external_task'

// ─── Work Item Indicators ─────────────────────────────────────────────────────

export interface WorkItemIndicators {
  has_attachments: boolean;
  has_comments: boolean;
  /** null = N/A, 'complete' | 'incomplete' for activities with evidence */
  evidence_status: 'complete' | 'incomplete' | null;
  /** null = N/A, 'pending' | 'approved' | 'rejected' for activities with approval */
  approval_status: 'pending' | 'approved' | 'rejected' | null;
}

// ─── Canonical Read Model ─────────────────────────────────────────────────────

export interface UnifiedWorkItem {
  /** Globally unique: work_rfq_{id}, work_activity_{id}, work_approval_{id} */
  id: string;
  /** Source type for filtering and display logic */
  source: WorkItemSource;
  /** Original entity ID (rfq.id, project_tasks.id, approval_request.id) */
  source_id: string;
  /** Primary display text (RFQ number, task name, or "Approve: {task_name}") */
  title: string;
  /** Secondary text (part name, project name + number, submitted by) */
  subtitle: string;
  /** Action description (what the user should do) */
  description: string;
  /** Project context (null for standalone RFQs) */
  project_name: string | null;
  project_number: string | null;
  project_id: string | null;
  /** Customer name (from RFQ or project's source RFQ) */
  customer_name: string | null;
  /** Department responsible */
  department: string | null;
  /** Priority level */
  priority: 'critical' | 'high' | 'medium' | 'low';
  /** Raw status from source table */
  status: string;
  /** Human-readable status for display */
  status_label: string;
  /** Target/due date (planned_finish for activities, quote_submission_due_date for RFQs) */
  due_date: string | null;
  /** Days remaining until due (negative = overdue) */
  remaining_days: number | null;
  /** SLA badge (reuses existing SlaBadge type) */
  sla: SlaBadge;
  /** Days since item entered current state */
  age_days: number;
  /** Whether user needs to take action (vs waiting on others) */
  requires_action: boolean;
  /** Button text for primary action */
  action_label: string;
  /** Navigation URL for primary action */
  action_href: string;
  /** Visual indicators */
  indicators: WorkItemIndicators;
  /** Source-specific metadata (for display in expanded view) */
  metadata: Record<string, unknown>;
}

// ─── Query Context (WHO is asking) ───────────────────────────────────────────

export interface WorkQueryContext {
  /** What scope of items to return */
  scope: WorkScope;
  /** Company isolation (always required) */
  company_id: string;
  /** User ID (required for scope=user, scope=approver, scope=external) */
  user_id?: string;
  /** Department ID (required for scope=team, scope=department) */
  department_id?: string;
  /** Access type for RFQ routing (resolved from user) */
  access_type?: string;
  /** Database handle — injected by consumers, used by providers for queries */
  db?: D1Database;
}

// ─── Query Options (WHAT to return) ──────────────────────────────────────────

export type WorkStatusFilter =
  | 'active'       // not_started + in_progress + assigned (all actionable)
  | 'overdue'      // planned_finish < today
  | 'due_today'    // planned_finish = today
  | 'due_this_week'// planned_finish within 7 days
  | 'blocked'      // status = blocked
  | 'waiting'      // submitted/waiting_customer
  | 'submitted'    // status = submitted (awaiting approval)
  | 'all';         // no status filter

export type WorkSortField =
  | 'urgency'      // composite: SLA weight + priority + age
  | 'due_date'     // planned_finish ASC (nulls last)
  | 'priority'     // critical > high > medium > low
  | 'age'          // oldest first
  | 'project';     // group by project name

export interface WorkQueryOptions {
  source?: WorkItemSource | 'all';
  status?: WorkStatusFilter;
  priority?: 'critical' | 'high' | 'medium' | 'low';
  project_id?: string;
  department_id?: string;
  search?: string;
  sort?: WorkSortField;
  sort_dir?: 'asc' | 'desc';
  page?: number;
  per_page?: number;
}

// ─── Output Types ─────────────────────────────────────────────────────────────

export interface WorkQueryResult {
  items: UnifiedWorkItem[];
  pagination: {
    page: number;
    per_page: number;
    total_items: number;
    total_pages: number;
  };
  summary: WorkSummary;
}

export interface WorkSummary {
  total: number;
  overdue: number;
  due_today: number;
  due_this_week: number;
  blocked: number;
  pending_approvals: number;
  rfq_items: number;
  project_activities: number;
  submitted_awaiting: number;
}

// ─── Provider Interface ───────────────────────────────────────────────────────

/**
 * A WorkSourceProvider supplies items from one data source.
 * Any module that produces actionable work implements this interface
 * and registers with the engine.
 */
export interface WorkSourceProvider {
  /** Unique source identifier (e.g., 'rfq', 'project_activity', 'approval') */
  readonly id: WorkItemSource;

  /** Display label for UI grouping (e.g., "RFQ Items", "Project Activities") */
  readonly label: string;

  /** Priority order for execution (lower = higher priority, executed first) */
  readonly priority: number;

  /**
   * Whether this provider supports the given scope.
   * Returns false if the provider should be skipped for this scope.
   */
  supportsScope(scope: WorkScope): boolean;

  /**
   * Load items matching the given context (scope + company + user/dept).
   * The provider is responsible for its own queries and scope handling.
   * Returns normalized UnifiedWorkItem[] — transformation happens HERE.
   *
   * In Phase 10.1, placeholder providers return empty arrays.
   */
  getWork(context: WorkQueryContext): Promise<UnifiedWorkItem[]>;
}

// ─── Provider Counts (for summary badges) ─────────────────────────────────────

export interface WorkSourceCounts {
  total: number;
  overdue: number;
  due_today: number;
  blocked: number;
}
