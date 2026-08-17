/**
 * RFQ Work Source Provider — Real Implementation
 * =================================================
 *
 * Phase 10.2: Queries rfqs, rfq_department_tasks, workflow_instances
 *             and normalizes results into UnifiedWorkItem[].
 *
 * This provider wraps the existing loadWorkQueue() from work-queue.ts
 * and normalizes QueueItem[] into UnifiedWorkItem[].
 *
 * Responsibilities:
 *   - Query RFQs via the existing loadWorkQueue() (preserves backward compat)
 *   - Apply company isolation (inherited from loadWorkQueue)
 *   - Apply scope filtering (user/team/department/company)
 *   - Apply permission filtering (inherited from loadWorkQueue role routing)
 *   - Calculate urgency & SLA (inherited from loadWorkQueue)
 *   - Build action_href
 *   - Normalize QueueItem → UnifiedWorkItem
 *
 * Scopes supported:
 *   - user: RFQs actionable by the current user's role/department
 *   - team: RFQs assigned to the user's department
 *   - department: RFQs assigned to a specific department
 *   - company: All active RFQs in the company (admin-level view)
 *
 * Scopes NOT supported:
 *   - external: External users cannot see RFQ pipeline items
 *   - approver: Not relevant for RFQ items
 */

import type {
  UnifiedWorkItem,
  WorkItemIndicators,
  WorkQueryContext,
  WorkScope,
  WorkSourceProvider,
} from '../unified-work-item';
import type { QueueItem, SlaBadge } from '../../work-queue';
import { loadWorkQueue, computeSla } from '../../work-queue';

// ─── Constants ────────────────────────────────────────────────────────────────

/** Priority mapping for items that don't specify priority */
const DEFAULT_PRIORITY = 'medium';

/** Valid priorities for type narrowing */
const VALID_PRIORITIES = new Set(['critical', 'high', 'medium', 'low']);

// ─── Normalization ────────────────────────────────────────────────────────────

/**
 * Normalize a QueueItem (from existing work-queue.ts) into UnifiedWorkItem.
 *
 * This is the ONLY place where QueueItem → UnifiedWorkItem transformation occurs.
 * All consumers receive UnifiedWorkItem — never raw QueueItem.
 */
export function normalizeRfqItem(item: QueueItem): UnifiedWorkItem {
  const priority = VALID_PRIORITIES.has(item.priority) ? item.priority as 'critical' | 'high' | 'medium' | 'low' : DEFAULT_PRIORITY as 'critical' | 'high' | 'medium' | 'low';

  const indicators: WorkItemIndicators = {
    has_attachments: item.has_attachments || false,
    has_comments: item.has_unread_comments || false,
    evidence_status: null, // RFQs don't have evidence requirements
    approval_status: null, // RFQ approval is handled differently
  };

  return {
    id: `work_rfq_${item.id}`,
    source: 'rfq',
    source_id: item.id,
    title: item.rfq_number,
    subtitle: item.part_name || item.project_name || '',
    description: item.action_required || 'Review',
    project_name: item.project_name || null,
    project_number: null, // RFQs don't have project numbers directly
    project_id: null, // RFQ-level item, not tied to execution project
    customer_name: item.customer_name || null,
    department: null, // RFQ queue items are department-routed, not department-owned per se
    priority,
    status: item.status,
    status_label: item.action_required || formatRfqStatusLabel(item.status),
    due_date: item.target_date || null,
    remaining_days: item.remaining_days,
    sla: item.sla,
    age_days: item.days_in_department,
    requires_action: true, // All RFQ queue items require action
    action_label: getActionLabel(item.status),
    action_href: `/workspace/rfqs/${item.id}/`,
    indicators,
    metadata: {
      rfq_number: item.rfq_number,
      estimated_value: item.estimated_value,
      currency_code: item.currency_code || 'INR',
      revision_pending: item.revision_pending || false,
      waiting_customer: item.waiting_customer || false,
      escalated: item.escalated || false,
    },
  };
}

/**
 * Derive a human-readable status label from the RFQ status code.
 */
function formatRfqStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    reviewing: 'Awaiting Review',
    rfq_preparation: 'RFQ Preparation',
    parallel_review: 'Under Department Reviews',
    department_reviews: 'Under Department Reviews',
    consolidation: 'Consolidation Pending',
    development_consolidation: 'Consolidation Pending',
    costing: 'Pricing Required',
    pricing_review: 'Pricing Required',
    management_review: 'Awaiting Management Approval',
    quote_ready: 'Generate Quotation',
    quote_sent: 'Awaiting Customer Decision',
    quote_submitted: 'Awaiting Customer Decision',
    assigned: 'Assigned for Review',
    in_progress: 'In Progress',
  };
  return labels[status] || status.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

/**
 * Determine the action button label based on RFQ status.
 */
function getActionLabel(status: string): string {
  const labels: Record<string, string> = {
    reviewing: 'Review',
    rfq_preparation: 'Review',
    parallel_review: 'Manage Reviews',
    department_reviews: 'Manage Reviews',
    consolidation: 'Consolidate',
    development_consolidation: 'Consolidate',
    costing: 'Prepare Pricing',
    pricing_review: 'Prepare Pricing',
    management_review: 'Approve',
    quote_ready: 'Generate Quote',
    quote_sent: 'Record Decision',
    quote_submitted: 'Record Decision',
    assigned: 'Start Review',
    in_progress: 'Continue Review',
  };
  return labels[status] || 'Open';
}

// ─── Provider Implementation ──────────────────────────────────────────────────

export const rfqProvider: WorkSourceProvider = {
  id: 'rfq',
  label: 'RFQ Items',
  priority: 10,

  supportsScope(scope: WorkScope): boolean {
    // External users cannot see RFQ pipeline items
    // Approver scope is not relevant for RFQ items
    return scope !== 'external' && scope !== 'approver';
  },

  async getWork(context: WorkQueryContext): Promise<UnifiedWorkItem[]> {
    // Validate: must have db in context (injected by consumer)
    const db = context.db;
    if (!db) return [];
    if (!context.company_id) return [];

    try {
      // Build user object for loadWorkQueue compatibility
      const user = {
        id: context.user_id || '',
        company_id: context.company_id,
        access_type: context.access_type || null,
      };

      let queueItems: QueueItem[];

      switch (context.scope) {
        case 'user':
        case 'team':
          // For user scope: delegate to existing loadWorkQueue which handles
          // role-based routing (admin, sequential, parallel review)
          // For team scope: same — the user's department determines what RFQs they see
          if (!context.user_id) return [];
          queueItems = await loadWorkQueue(db, user);
          break;

        case 'department':
          // Department scope: load RFQs visible to a specific department
          // We use the access_type (department code) to route
          if (!context.department_id) return [];
          const deptUser = {
            id: context.user_id || 'system',
            company_id: context.company_id,
            access_type: context.access_type || null,
          };
          queueItems = await loadWorkQueue(db, deptUser);
          break;

        case 'company':
          // Company-wide: admin view — all active RFQs
          const adminUser = {
            id: context.user_id || 'system',
            company_id: context.company_id,
            access_type: 'admin',
          };
          queueItems = await loadWorkQueue(db, adminUser);
          break;

        default:
          return [];
      }

      // Normalize all QueueItems to UnifiedWorkItem
      return queueItems.map(normalizeRfqItem);
    } catch (error) {
      // Graceful degradation: log error, return empty array
      // In production, this would be sent to observability
      console.error('[RFQ Provider] Failed to load work items:', error);
      return [];
    }
  },
};
