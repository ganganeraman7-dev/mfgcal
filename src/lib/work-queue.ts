/**
 * My Work Queue — Server-side query engine
 * Returns only RFQs actionable by the logged-in user's department.
 */

import type { AccessType } from './rbac';
import { resolveAccessType, ACCESS_TYPE_LABELS } from './rbac';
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

/**
 * Quick actions for system/sequential roles that have role-specific behaviour.
 * Parallel review departments get dynamic actions generated from their
 * department name (see getQuickActionsForDepartment below).
 */
const SYSTEM_ROLE_ACTIONS: Record<string, (rfqId: string) => QuickAction[]> = {
  business_development: (id) => [
    { label: 'Open', href: `/workspace/rfqs/${id}/` },
    { label: 'Record Decision', href: `/workspace/rfqs/${id}/` },
  ],
  product_development: (id) => [
    { label: 'Open', href: `/workspace/rfqs/${id}/` },
    { label: 'Review', href: `/workspace/rfqs/${id}/#costing-dashboard` },
    { label: 'Approve', href: `/workspace/rfqs/${id}/` },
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

/**
 * Generate quick actions for a parallel review department dynamically.
 * Uses the department's display name to create a "Review {Department}" action.
 * Works for any department configured in the workflow template.
 */
function getQuickActionsForDepartment(rfqId: string, departmentLabel: string): QuickAction[] {
  return [
    { label: 'Open', href: `/workspace/rfqs/${rfqId}/` },
    { label: `Review ${departmentLabel}`, href: `/workspace/rfqs/${rfqId}/` },
  ];
}

/**
 * Get quick actions for a given access type and RFQ.
 *
 * Accepts any string access_type (not just the fixed AccessType union) to
 * support dynamically configured departments from the workflow template.
 *
 * @param accessType - User's access_type (may be a dynamic department code)
 * @param rfqId - RFQ ID for building hrefs
 * @param departmentLabel - Optional display name for dynamic departments
 */
export function getQuickActions(accessType: string, rfqId: string, departmentLabel?: string): QuickAction[] {
  // Check system/sequential roles first
  const systemAction = SYSTEM_ROLE_ACTIONS[accessType];
  if (systemAction) return systemAction(rfqId);

  // Dynamic department: generate actions from department label
  const label = departmentLabel || accessType.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  return getQuickActionsForDepartment(rfqId, label);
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
// Dynamic: any department that has tasks tracked in rfq_department_tasks is a
// parallel reviewer. We check by querying whether the user's access_type matches
// a department_name (lowercased, underscored) that exists in the departments table
// with is_parallel workflow template steps.
// Legacy fallback set retained for companies without the dynamic workflow flag.
// ============================================================

const LEGACY_PARALLEL_REVIEW_ACCESS_TYPES = new Set([
  'manufacturing_engineering', 'tool_engineering', 'material', 'sourcing',
]);

/**
 * Check if a given access_type corresponds to a parallel review department.
 * Queries the workflow template to determine this dynamically.
 * Falls back to legacy set if template query fails.
 * P1-06: Accepts optional pre-fetched template steps to avoid redundant DB query.
 */
async function isParallelReviewAccessType(db: D1Database, companyId: string, accessType: string, steps?: any[]): Promise<boolean> {
  try {
    // If pre-fetched steps are available, check in-memory (zero DB queries)
    if (steps && steps.length > 0) {
      const match = steps.some((s: any) =>
        s.is_parallel === 1 &&
        s.department_name.toLowerCase().replace(/\s+/g, '_') === accessType
      );
      if (match) return true;
      return LEGACY_PARALLEL_REVIEW_ACCESS_TYPES.has(accessType);
    }

    // Check if this access_type matches any department that is configured as parallel in the template
    const result = await db.prepare(
      `SELECT COUNT(*) as cnt FROM workflow_template_steps wts
       JOIN workflow_templates wt ON wts.template_id = wt.id
       WHERE wt.company_id = ? AND wt.is_active = 1 AND wts.is_parallel = 1
         AND LOWER(REPLACE(wts.department_name, ' ', '_')) = ?`
    ).bind(companyId, accessType).first<{ cnt: number }>();
    if (result && result.cnt > 0) return true;
    // Also check legacy set in case template is not fully configured
    return LEGACY_PARALLEL_REVIEW_ACCESS_TYPES.has(accessType);
  } catch {
    return LEGACY_PARALLEL_REVIEW_ACCESS_TYPES.has(accessType);
  }
}

// ============================================================
// QUERY + SORT
// ============================================================

export async function loadWorkQueue(db: D1Database, user: { id: string; company_id: string | null; access_type?: string | null; role?: string | null; department?: string | null }, steps?: any[]): Promise<QueueItem[]> {
  if (!user.company_id) return [];
  const accessType = resolveAccessType(user);
  const today = todayIST();

  // ──────────────────────────────────────────────────────────────────────────
  // PARALLEL REVIEW DEPARTMENTS: query rfq_department_tasks directly.
  // This is the SAME table the Dashboard KPIs and Work Queue widget query,
  // ensuring Dashboard and My Queue can never disagree.
  // ──────────────────────────────────────────────────────────────────────────
  if (await isParallelReviewAccessType(db, user.company_id, accessType, steps)) {
    return loadParallelReviewQueue(db, user, accessType, today, steps);
  }

  // Determine which statuses this user's department owns (excluding entry &
  // terminal stages — those are never actionable work-queue items).
  const ownedStatuses = Object.entries(STAGE_TO_ACCESS)
    .filter(([stage, at]) => at === accessType && !NON_QUEUE_STAGES.has(stage))
    .map(([stage]) => stage);

  if (ownedStatuses.length === 0 && accessType !== 'admin') {
    // ──────────────────────────────────────────────────────────────────────────
    // TEMPLATE-DRIVEN FALLBACK: Sequential departments not in the legacy
    // STAGE_TO_ACCESS map (e.g., "Design", "QA", "Sales" from new industry
    // templates) won't match any hardcoded stage. Instead, query workflow_instances
    // to find RFQs where the current step is owned by this user's department.
    // This path is ONLY reached for access_types that are:
    //   1. NOT admin
    //   2. NOT a parallel reviewer (already handled above)
    //   3. NOT in STAGE_TO_ACCESS (existing legacy roles like BD, PD, pricing, mgmt)
    // i.e., exclusively NEW sequential departments from workflow templates.
    // ──────────────────────────────────────────────────────────────────────────
    return loadTemplateSequentialQueue(db, user, accessType, today);
  }

  // Build query — admin sees all active, others see only their owned statuses
  let sql: string;
  let binds: any[];
  if (accessType === 'admin') {
    sql = `SELECT r.id, r.rfq_number, r.part_name, r.priority, r.status, COALESCE(r.total_quote_value, r.estimated_value) as estimated_value, r.currency_code,
              r.quote_submission_due_date, r.updated_at, r.created_at,
              c.company_name as customer_name, p.project_name as project_name
            FROM rfqs r
            LEFT JOIN customers c ON r.customer_id = c.id
            LEFT JOIN projects p ON r.project_id = p.id
            WHERE r.company_id = ? AND COALESCE(r.is_draft,0) = 0 AND r.status NOT IN ('won','lost','cancelled','archived')
            ORDER BY r.updated_at DESC LIMIT 100`;
    binds = [user.company_id];
  } else {
    const placeholders = ownedStatuses.map(() => '?').join(',');
    sql = `SELECT r.id, r.rfq_number, r.part_name, r.priority, r.status, COALESCE(r.total_quote_value, r.estimated_value) as estimated_value, r.currency_code,
              r.quote_submission_due_date, r.updated_at, r.created_at,
              c.company_name as customer_name, p.project_name as project_name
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
// TEMPLATE-DRIVEN SEQUENTIAL QUEUE — for departments not in STAGE_TO_ACCESS
// Queries workflow_instances to find RFQs where the current step is owned by
// this user's department. Only reached for NEW sequential departments from
// workflow templates that don't exist in the legacy ownership matrix.
// ============================================================

async function loadTemplateSequentialQueue(
  db: D1Database,
  user: { id: string; company_id: string | null },
  accessType: string,
  today: string
): Promise<QueueItem[]> {
  if (!user.company_id) return [];

  // Find RFQs where workflow_instances.current_step matches this department.
  // Resolution: JOIN workflow_template_steps and match by department_name.
  //
  // B3 SNAPSHOT-AUTHORITATIVE OWNERSHIP (per-RFQ strangler-fig):
  // When an RFQ has a frozen rfq_workflow_stages snapshot, the CURRENT stage's
  // owning department must come from the snapshot — NOT from the (mutable) live
  // template step the cursor references. Otherwise renaming a template department
  // after RFQ creation would move a snapshotted RFQ into the wrong sequential
  // queue. We resolve the current snapshot stage by mapping the cursor's
  // current_step_id → snapshot row via workflow_template_step_id provenance,
  // falling back to the cursor's current_sequence. The department NAME comparison
  // uses the frozen snapshot stage_name. RFQs WITHOUT a snapshot keep using the
  // live template step exactly as before (rs.rfq_id IS NULL branch).
  const sql = `
    SELECT r.id, r.rfq_number, r.part_name, r.priority, r.status,
           COALESCE(r.total_quote_value, r.estimated_value) as estimated_value, r.currency_code,
           r.quote_submission_due_date, r.updated_at, r.created_at,
           c.company_name as customer_name, p.project_name as project_name,
           COALESCE(rs.stage_name, wts.department_name) as step_department
    FROM workflow_instances wi
    JOIN workflow_template_steps wts ON wi.current_step_id = wts.id
    JOIN rfqs r ON wi.rfq_id = r.id
    LEFT JOIN customers c ON r.customer_id = c.id
    LEFT JOIN projects p ON r.project_id = p.id
    LEFT JOIN rfq_workflow_stages rs
      ON rs.rfq_id = wi.rfq_id AND rs.company_id = wi.company_id
      AND (rs.workflow_template_step_id = wi.current_step_id OR rs.stage_sequence = wi.current_sequence)
    WHERE wi.company_id = ? AND wi.status = 'active'
      AND LOWER(REPLACE(COALESCE(rs.stage_name, wts.department_name), ' ', '_')) = ?
      AND r.status NOT IN ('won','lost','cancelled','archived','completed')
      AND COALESCE(r.is_draft, 0) = 0
    GROUP BY r.id
    ORDER BY r.updated_at DESC
    LIMIT 100`;

  let results: any[];
  try {
    const res = await db.prepare(sql).bind(user.company_id, accessType).all<any>();
    results = res.results || [];
  } catch {
    // workflow_instances table may not exist (pre-migration) — return empty queue
    return [];
  }

  if (results.length === 0) return [];

  // Build queue items (same structure as the legacy path)
  const items: QueueItem[] = results.map((r: any) => {
    const targetDate = r.quote_submission_due_date || null;
    const enteredDate = (r.updated_at || r.created_at || today).slice(0, 10);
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
    const deptLabel = (r.step_department || accessType).replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase());

    return {
      id: r.id,
      rfq_number: r.rfq_number,
      customer_name: r.customer_name,
      project_name: r.project_name,
      part_name: r.part_name,
      priority: r.priority || 'medium',
      status: r.status,
      action_required: `Review ${deptLabel}`,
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

/**
 * Generate action labels dynamically from department name and task status.
 * Works for ANY department configured in the workflow template.
 *
 * The legacy DEPT_TASK_ACTION_LABEL above is kept for backward compatibility
 * (manufacturing companies see identical labels). For any department NOT in
 * the legacy map, labels are generated dynamically.
 */
function getDeptTaskActionLabel(accessType: string, taskStatus: string, departmentLabel?: string): string {
  // Legacy departments get their existing labels (backward compatibility)
  const legacyLabels = DEPT_TASK_ACTION_LABEL[accessType];
  if (legacyLabels && legacyLabels[taskStatus]) {
    return legacyLabels[taskStatus];
  }

  // Dynamic label generation from department name
  const deptName = departmentLabel || accessType.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

  switch (taskStatus) {
    case 'assigned':
      return `Review ${deptName}`;
    case 'in_progress':
      return `Complete ${deptName} Review`;
    default:
      return `Review ${deptName}`;
  }
}

async function loadParallelReviewQueue(
  db: D1Database,
  user: { id: string; company_id: string | null },
  accessType: string,
  today: string,
  steps?: any[]
): Promise<QueueItem[]> {
  // Resolve the department display name for dynamic label generation
  let departmentLabel: string | undefined;
  try {
    if (user.company_id) {
      const { getDepartmentLabel } = await import('./workflow/template-service');
      departmentLabel = await getDepartmentLabel(db, user.company_id, accessType, steps);
    }
  } catch {
    // Template service unavailable — labels will be generated from accessType
  }

  // Query rfq_department_tasks assigned to this user with active statuses.
  // This matches EXACTLY what the Dashboard KPIs count:
  //   SELECT COUNT(*) FROM rfq_department_tasks WHERE assigned_to=? AND status IN ('assigned','in_progress')
  const sql = `
    SELECT dt.id as task_id, dt.rfq_id, dt.status as task_status, dt.target_date,
           dt.assigned_date, dt.created_at as task_created_at, dt.updated_at as task_updated_at,
           r.id, r.rfq_number, r.part_name, r.priority, r.status as rfq_status,
           r.estimated_value, r.currency_code, r.quote_submission_due_date,
           r.updated_at, r.created_at,
           c.company_name as customer_name, p.project_name as project_name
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
      action_required: getDeptTaskActionLabel(accessType, r.task_status, departmentLabel),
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

// ============================================================
// DEPARTMENT LABEL RESOLUTION
// ============================================================

/**
 * Resolve the display label for a user's department.
 * Queries the workflow template first; falls back to ACCESS_TYPE_LABELS
 * for system roles, and finally formats the raw code as title case.
 *
 * This replaces the queue page's direct ACCESS_TYPE_LABELS[accessType] lookup
 * with a template-aware resolution that works for dynamic departments.
 */
export async function getDepartmentDisplayLabel(db: D1Database, companyId: string, accessType: string, steps?: any[]): Promise<string> {
  // System roles from the static map
  const staticLabel = ACCESS_TYPE_LABELS[accessType as keyof typeof ACCESS_TYPE_LABELS];
  if (staticLabel) return staticLabel;

  // Dynamic department: query template (use pre-fetched steps if available)
  try {
    const { getDepartmentLabel } = await import('./workflow/template-service');
    return await getDepartmentLabel(db, companyId, accessType, steps);
  } catch {
    // Fallback: format code as title case
    return accessType.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  }
}
