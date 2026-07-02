/**
 * My Work Queue — Server-side query engine
 * Returns only RFQs actionable by the logged-in user's department.
 */

import type { AccessType } from './rbac';
import { resolveAccessType } from './rbac';
import { todayIST } from './rfq-filters';

// ============================================================
// SLA BADGES (single source of truth for entire app)
// ============================================================

export type SlaBadge = 'On Track' | 'Due Tomorrow' | 'Due Today' | 'At Risk' | 'Overdue' | 'Critical' | 'Blocked' | 'Waiting Customer' | 'Waiting Another Department';

export const SLA_COLORS: Record<SlaBadge, string> = {
  'On Track': 'bg-green-500/15 text-green-400',
  'Due Tomorrow': 'bg-blue-500/15 text-blue-400',
  'Due Today': 'bg-yellow-500/15 text-yellow-400',
  'At Risk': 'bg-orange-500/15 text-orange-400',
  'Overdue': 'bg-red-500/15 text-red-400',
  'Critical': 'bg-red-600/20 text-red-300 font-bold',
  'Blocked': 'bg-purple-500/15 text-purple-400',
  'Waiting Customer': 'bg-gray-500/15 text-gray-400',
  'Waiting Another Department': 'bg-gray-500/15 text-gray-400',
};

export function computeSla(remainingDays: number | null, priority: string): SlaBadge {
  if (remainingDays === null) return 'On Track';
  if (remainingDays < -7 && priority === 'critical') return 'Critical';
  if (remainingDays < 0) return 'Overdue';
  if (remainingDays === 0) return 'Due Today';
  if (remainingDays === 1) return 'Due Tomorrow';
  if (remainingDays <= 3) return 'At Risk';
  return 'On Track';
}

// ============================================================
// ROLE-AWARE QUICK ACTIONS
// ============================================================

export interface QuickAction {
  label: string;
  href: string;
}

const ACCESS_ACTIONS: Record<AccessType, (rfqId: string) => QuickAction[]> = {
  business_development: (id) => [
    { label: 'Open', href: `/workspace/rfqs/${id}/` },
    { label: 'Record Decision', href: `/workspace/rfqs/${id}/` },
  ],
  product_development: (id) => [
    { label: 'Open', href: `/workspace/rfqs/${id}/` },
    { label: 'Review', href: `/workspace/rfqs/${id}/#costing-dashboard` },
    { label: 'Approve', href: `/workspace/rfqs/${id}/` },
  ],
  manufacturing_engineering: (id) => [
    { label: 'Open', href: `/workspace/rfqs/${id}/` },
    { label: 'Approve Feasibility', href: `/workspace/rfqs/${id}/` },
  ],
  tool_engineering: (id) => [
    { label: 'Open', href: `/workspace/rfqs/${id}/` },
    { label: 'Approve Tool Cost', href: `/workspace/rfqs/${id}/` },
  ],
  material: (id) => [
    { label: 'Open', href: `/workspace/rfqs/${id}/` },
    { label: 'Estimate Material', href: `/workspace/rfqs/${id}/` },
  ],
  sourcing: (id) => [
    { label: 'Open', href: `/workspace/rfqs/${id}/` },
    { label: 'Supplier Quotes', href: `/workspace/rfqs/${id}/` },
  ],
  customer_pricing: (id) => [
    { label: 'Open', href: `/workspace/rfqs/${id}/` },
    { label: 'Prepare Quote', href: `/workspace/rfqs/${id}/#costing-dashboard` },
  ],
  management: (id) => [
    { label: 'Open', href: `/workspace/rfqs/${id}/` },
    { label: 'Approve', href: `/workspace/rfqs/${id}/` },
    { label: 'Reject', href: `/workspace/rfqs/${id}/` },
  ],
  admin: (id) => [{ label: 'Open', href: `/workspace/rfqs/${id}/` }],
  read_only: (id) => [{ label: 'View', href: `/workspace/rfqs/${id}/` }],
};

export function getQuickActions(accessType: AccessType, rfqId: string): QuickAction[] {
  return (ACCESS_ACTIONS[accessType] || ACCESS_ACTIONS.read_only)(rfqId);
}

// ============================================================
// QUEUE ITEM TYPE
// ============================================================

export interface QueueItem {
  id: string;
  rfq_number: string;
  customer_name: string | null;
  project_name: string | null;
  part_name: string | null;
  priority: string;
  status: string;
  action_required: string;
  days_in_department: number;
  remaining_days: number | null;
  target_date: string | null;
  sla: SlaBadge;
  estimated_value: number | null;
  currency_code: string;
  has_unread_comments: boolean;
  has_attachments: boolean;
  revision_pending: boolean;
  waiting_customer: boolean;
  escalated: boolean;
}

// ============================================================
// STAGE → OWNER ACCESS TYPE  (derived from the Workflow Ownership Matrix)
// ============================================================

import { STAGE_OWNER_ACCESS_TYPE_MAP } from './workflow/ownership-matrix';

const STAGE_TO_ACCESS: Record<string, AccessType> = STAGE_OWNER_ACCESS_TYPE_MAP;

// Stages that are NOT actionable work-queue items:
//  - Entry stages (`new` / `rfq_received`): creating an RFQ is an instant action,
//    not a pending task. A saved RFQ is handed straight to Product Development,
//    so it must never surface as a "Create RFQ" queue task for Business Dev.
//  - Terminal stages: closed RFQs are history, not work.
const NON_QUEUE_STAGES = new Set(['new', 'rfq_received', 'won', 'lost', 'cancelled', 'archived']);

const STAGE_ACTION_LABEL: Record<string, string> = {
  reviewing: 'Start Product Development Review', rfq_preparation: 'Start Product Development Review',
  parallel_review: 'Manage Reviews', department_reviews: 'Manage Reviews',
  consolidation: 'Consolidation', development_consolidation: 'Consolidation',
  costing: 'Prepare Pricing', pricing_review: 'Prepare Pricing',
  management_review: 'Management Approval',
  quote_ready: 'Generate Quotation', quote_sent: 'Record Customer Decision',
  quote_submitted: 'Record Customer Decision',
};

// ============================================================
// PARALLEL REVIEW DEPARTMENTS
// These access types have their work tracked in rfq_department_tasks, not rfqs.status.
// ============================================================

const PARALLEL_REVIEW_ACCESS_TYPES = new Set([
  'manufacturing_engineering', 'tool_engineering', 'material', 'sourcing',
]);

// ============================================================
// QUERY + SORT
// ============================================================

export async function loadWorkQueue(db: D1Database, user: { id: string; company_id: string | null; access_type?: string | null; role?: string | null; department?: string | null }): Promise<QueueItem[]> {
  if (!user.company_id) return [];
  const accessType = resolveAccessType(user);
  const today = todayIST();

  // ──────────────────────────────────────────────────────────────────────────
  // PARALLEL REVIEW DEPARTMENTS: query rfq_department_tasks directly.
  // This is the SAME table the Dashboard KPIs and Work Queue widget query,
  // ensuring Dashboard and My Queue can never disagree.
  // ──────────────────────────────────────────────────────────────────────────
  if (PARALLEL_REVIEW_ACCESS_TYPES.has(accessType)) {
    return loadParallelReviewQueue(db, user, accessType, today);
  }

  // Determine which statuses this user's department owns (excluding entry &
  // terminal stages — those are never actionable work-queue items).
  const ownedStatuses = Object.entries(STAGE_TO_ACCESS)
    .filter(([stage, at]) => at === accessType && !NON_QUEUE_STAGES.has(stage))
    .map(([stage]) => stage);

  if (ownedStatuses.length === 0 && accessType !== 'admin') return [];

  // Build query — admin sees all active, others see only their owned statuses
  let sql: string;
  let binds: any[];
  if (accessType === 'admin') {
    sql = `SELECT r.id, r.rfq_number, r.part_name, r.priority, r.status, r.estimated_value, r.currency_code,
              r.quote_submission_due_date, r.updated_at, r.created_at,
              c.company_name as customer_name, p.name as project_name
            FROM rfqs r
            LEFT JOIN customers c ON r.customer_id = c.id
            LEFT JOIN projects p ON r.project_id = p.id
            WHERE r.company_id = ? AND COALESCE(r.is_draft,0) = 0 AND r.status NOT IN ('won','lost','cancelled','archived')
            ORDER BY r.updated_at DESC LIMIT 100`;
    binds = [user.company_id];
  } else {
    const placeholders = ownedStatuses.map(() => '?').join(',');
    sql = `SELECT r.id, r.rfq_number, r.part_name, r.priority, r.status, r.estimated_value, r.currency_code,
              r.quote_submission_due_date, r.updated_at, r.created_at,
              c.company_name as customer_name, p.name as project_name
            FROM rfqs r
            LEFT JOIN customers c ON r.customer_id = c.id
            LEFT JOIN projects p ON r.project_id = p.id
            WHERE r.company_id = ? AND COALESCE(r.is_draft,0) = 0 AND r.status IN (${placeholders})
            ORDER BY r.updated_at DESC LIMIT 100`;
    binds = [user.company_id, ...ownedStatuses];
  }

  const { results } = await db.prepare(sql).bind(...binds).all<any>();
  if (!results || results.length === 0) return [];

  // Fetch stage targets for computing days_in_department
  let stageEntryMap: Record<string, string> = {};
  try {
    const rfqIds = results.map((r: any) => r.id);
    if (rfqIds.length > 0) {
      const histRes = await db.prepare(
        `SELECT rfq_id, MAX(changed_at) as entered_at FROM rfq_status_history
         WHERE company_id = ? AND rfq_id IN (${rfqIds.map(() => '?').join(',')})
         GROUP BY rfq_id`
      ).bind(user.company_id, ...rfqIds).all<any>();
      for (const h of histRes.results || []) stageEntryMap[h.rfq_id] = h.entered_at;
    }
  } catch {}

  // Build queue items
  const items: QueueItem[] = results.map((r: any) => {
    const targetDate = r.quote_submission_due_date || null;
    const enteredAt = stageEntryMap[r.id] || r.updated_at || r.created_at;
    const enteredDate = enteredAt ? enteredAt.slice(0, 10) : today;
    const daysInDept = Math.max(0, Math.floor((new Date(today + 'T00:00:00Z').getTime() - new Date(enteredDate + 'T00:00:00Z').getTime()) / 86400000));

    let remainingDays: number | null = null;
    if (targetDate) {
      const td = targetDate.slice(0, 10);
      remainingDays = Math.floor((new Date(td + 'T00:00:00Z').getTime() - new Date(today + 'T00:00:00Z').getTime()) / 86400000);
    }

    const sla = computeSla(remainingDays, r.priority || 'medium');

    return {
      id: r.id,
      rfq_number: r.rfq_number,
      customer_name: r.customer_name,
      project_name: r.project_name,
      part_name: r.part_name,
      priority: r.priority || 'medium',
      status: r.status,
      action_required: STAGE_ACTION_LABEL[r.status] || 'Review',
      days_in_department: daysInDept,
      remaining_days: remainingDays,
      target_date: targetDate ? targetDate.slice(0, 10) : null,
      sla,
      estimated_value: r.estimated_value ? Number(r.estimated_value) : null,
      currency_code: r.currency_code || 'INR',
      has_unread_comments: false,
      has_attachments: false,
      revision_pending: false,
      waiting_customer: false,
      escalated: false,
    };
  });

  // Sort: Critical Overdue → Overdue → Due Today → Due Tomorrow → High Priority → Highest Value → Oldest
  const PRIORITY_WEIGHT: Record<string, number> = { critical: 4, high: 3, medium: 2, low: 1 };
  const SLA_WEIGHT: Record<SlaBadge, number> = {
    'Critical': 7, 'Overdue': 6, 'Due Today': 5, 'Due Tomorrow': 4,
    'At Risk': 3, 'Blocked': 2, 'Waiting Customer': 1, 'Waiting Another Department': 1, 'On Track': 0,
  };

  items.sort((a, b) => {
    // 1. SLA urgency
    const slaD = (SLA_WEIGHT[b.sla] || 0) - (SLA_WEIGHT[a.sla] || 0);
    if (slaD !== 0) return slaD;
    // 2. Priority
    const pD = (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0);
    if (pD !== 0) return pD;
    // 3. Value (highest first)
    const vD = (b.estimated_value || 0) - (a.estimated_value || 0);
    if (vD !== 0) return vD;
    // 4. Oldest waiting first
    return b.days_in_department - a.days_in_department;
  });

  return items;
}

// ============================================================
// PARALLEL REVIEW QUEUE — queries rfq_department_tasks directly
// This is the SAME table + filters that DeptReviewerDashboard uses for its
// KPIs and Work Queue widget. By using one function for both surfaces, the
// Dashboard "My Assigned" count and My Queue "actionable items" are guaranteed
// to agree.
// ============================================================

/** Action labels for department task statuses */
const DEPT_TASK_ACTION_LABEL: Record<string, Record<string, string>> = {
  manufacturing_engineering: { assigned: 'Manufacturing Feasibility Review', in_progress: 'Complete Mfg Review' },
  tool_engineering: { assigned: 'Tool Feasibility Review', in_progress: 'Complete Tool Review' },
  material: { assigned: 'Material Availability Review', in_progress: 'Complete Material Review' },
  sourcing: { assigned: 'Collect Supplier Quotes', in_progress: 'Complete Sourcing Review' },
};

async function loadParallelReviewQueue(
  db: D1Database,
  user: { id: string; company_id: string | null },
  accessType: string,
  today: string
): Promise<QueueItem[]> {
  // Query rfq_department_tasks assigned to this user with active statuses.
  // This matches EXACTLY what the Dashboard KPIs count:
  //   SELECT COUNT(*) FROM rfq_department_tasks WHERE assigned_to=? AND status IN ('assigned','in_progress')
  const sql = `
    SELECT dt.id as task_id, dt.rfq_id, dt.status as task_status, dt.target_date,
           dt.assigned_date, dt.created_at as task_created_at, dt.updated_at as task_updated_at,
           r.id, r.rfq_number, r.part_name, r.priority, r.status as rfq_status,
           r.estimated_value, r.currency_code, r.quote_submission_due_date,
           r.updated_at, r.created_at,
           c.company_name as customer_name, p.name as project_name
    FROM rfq_department_tasks dt
    JOIN rfqs r ON dt.rfq_id = r.id
    LEFT JOIN customers c ON r.customer_id = c.id
    LEFT JOIN projects p ON r.project_id = p.id
    WHERE dt.assigned_to = ? AND dt.status IN ('assigned','in_progress')
    ORDER BY
      CASE WHEN dt.target_date < ? THEN 0
           WHEN dt.target_date = ? THEN 1
           WHEN r.priority = 'critical' THEN 2
           WHEN r.priority = 'high' THEN 3
           ELSE 4 END,
      dt.created_at ASC
    LIMIT 100`;

  const { results } = await db.prepare(sql).bind(user.id, today, today).all<any>();
  if (!results || results.length === 0) return [];

  const actionLabels = DEPT_TASK_ACTION_LABEL[accessType] || {};

  const items: QueueItem[] = results.map((r: any) => {
    const targetDate = r.target_date || r.quote_submission_due_date || null;
    const enteredAt = r.assigned_date || r.task_created_at || r.created_at;
    const enteredDate = enteredAt ? enteredAt.slice(0, 10) : today;
    const daysInDept = Math.max(0, Math.floor(
      (new Date(today + 'T00:00:00Z').getTime() - new Date(enteredDate + 'T00:00:00Z').getTime()) / 86400000
    ));

    let remainingDays: number | null = null;
    if (targetDate) {
      const td = targetDate.slice(0, 10);
      remainingDays = Math.floor(
        (new Date(td + 'T00:00:00Z').getTime() - new Date(today + 'T00:00:00Z').getTime()) / 86400000
      );
    }

    const sla = computeSla(remainingDays, r.priority || 'medium');

    return {
      id: r.rfq_id,
      rfq_number: r.rfq_number,
      customer_name: r.customer_name,
      project_name: r.project_name,
      part_name: r.part_name,
      priority: r.priority || 'medium',
      status: r.task_status,
      action_required: actionLabels[r.task_status] || 'Review',
      days_in_department: daysInDept,
      remaining_days: remainingDays,
      target_date: targetDate ? targetDate.slice(0, 10) : null,
      sla,
      estimated_value: r.estimated_value ? Number(r.estimated_value) : null,
      currency_code: r.currency_code || 'INR',
      has_unread_comments: false,
      has_attachments: false,
      revision_pending: false,
      waiting_customer: false,
      escalated: false,
    };
  });

  // Sort: Critical Overdue → Overdue → Due Today → Due Tomorrow → High Priority → Highest Value → Oldest
  const PRIORITY_WEIGHT: Record<string, number> = { critical: 4, high: 3, medium: 2, low: 1 };
  const SLA_WEIGHT: Record<SlaBadge, number> = {
    'Critical': 7, 'Overdue': 6, 'Due Today': 5, 'Due Tomorrow': 4,
    'At Risk': 3, 'Blocked': 2, 'Waiting Customer': 1, 'Waiting Another Department': 1, 'On Track': 0,
  };

  items.sort((a, b) => {
    const slaD = (SLA_WEIGHT[b.sla] || 0) - (SLA_WEIGHT[a.sla] || 0);
    if (slaD !== 0) return slaD;
    const pD = (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0);
    if (pD !== 0) return pD;
    const vD = (b.estimated_value || 0) - (a.estimated_value || 0);
    if (vD !== 0) return vD;
    return b.days_in_department - a.days_in_department;
  });

  return items;
}

// ============================================================
// FORMATTING HELPERS
// ============================================================

export function formatTargetDate(dateStr: string | null): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr + 'T00:00:00Z');
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export function formatRemainingDays(days: number | null): { text: string; color: string } {
  if (days === null) return { text: '—', color: 'text-text-muted' };
  if (days < -1) return { text: `${Math.abs(days)} Days Overdue`, color: 'text-red-400' };
  if (days === -1) return { text: '1 Day Overdue', color: 'text-red-400' };
  if (days === 0) return { text: 'Today', color: 'text-yellow-400' };
  if (days === 1) return { text: '1 Day Left', color: 'text-orange-400' };
  if (days <= 3) return { text: `${days} Days Left`, color: 'text-orange-400' };
  if (days <= 7) return { text: `${days} Days Left`, color: 'text-green-400' };
  return { text: `${days} Days Left`, color: 'text-green-400' };
}

export const PRIORITY_BADGES: Record<string, string> = {
  critical: 'bg-red-600/20 text-red-300',
  high: 'bg-orange-500/15 text-orange-400',
  medium: 'bg-yellow-500/15 text-yellow-400',
  low: 'bg-gray-500/15 text-gray-400',
};
