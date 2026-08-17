/**
 * Project Activity Work Source Provider — Real Implementation
 * =============================================================
 *
 * Phase 10.2: Queries project_tasks with scope-aware WHERE clauses,
 *             joins required project/customer/department info,
 *             joins approval status and evidence summary if required,
 *             and normalizes results into UnifiedWorkItem[].
 *
 * Responsibilities:
 *   - Query project_tasks for activities with active statuses
 *   - JOIN projects for project context (name, number, customer)
 *   - JOIN departments for department display name
 *   - Apply company isolation (mandatory WHERE company_id = ?)
 *   - Apply scope filtering (user/team/department/company/external)
 *   - Apply permission enforcement (only items assigned to authorized scope)
 *   - Compute remaining days from planned_finish
 *   - Compute SLA from remaining days + priority
 *   - Compute evidence indicators (batch query)
 *   - Build action_href (project detail with activity anchor)
 *   - Normalize to UnifiedWorkItem
 *
 * Performance:
 *   - Single query with JOINs (no N+1)
 *   - Evidence enrichment via batch query (1 additional query for all items)
 *   - LIMIT 200 per scope (caps memory)
 *   - Uses partial indexes on active statuses
 *
 * Scopes supported:
 *   - user: Activities assigned to current user
 *   - team: Activities assigned to user's department members
 *   - department: Activities assigned to a specific department
 *   - company: All active activities in the company
 *   - external: Activities assigned to external user (restricted fields)
 *
 * Scopes NOT supported:
 *   - approver: Approval items are handled by a separate approval provider
 */

import type {
  UnifiedWorkItem,
  WorkItemIndicators,
  WorkQueryContext,
  WorkScope,
  WorkSourceProvider,
} from '../unified-work-item';
import type { SlaBadge } from '../../work-queue';
import { computeSla } from '../../work-queue';

// ─── Constants ────────────────────────────────────────────────────────────────

/** Active statuses that represent actionable work */
const ACTIVE_STATUSES = ['not_started', 'in_progress', 'submitted', 'blocked'];

/** Statuses placeholder string for SQL IN clause */
const ACTIVE_STATUS_PLACEHOLDERS = ACTIVE_STATUSES.map(() => '?').join(',');

/** Maximum items per query to cap memory usage */
const QUERY_LIMIT = 200;

/** Valid priorities for type narrowing */
const VALID_PRIORITIES = new Set(['critical', 'high', 'medium', 'low']);

/** Priority for items without explicit priority */
const DEFAULT_PRIORITY: 'medium' = 'medium';

// ─── Raw Row Type (from SQL query) ───────────────────────────────────────────

interface ActivityRow {
  id: string;
  company_id: string;
  project_id: string;
  task_code: string;
  task_name: string;
  description: string | null;
  status: string;
  priority: string;
  planned_start: string | null;
  planned_finish: string | null;
  actual_start: string | null;
  progress_percentage: number;
  assigned_user_id: string | null;
  assigned_department_id: string | null;
  requires_approval: number;
  category: string | null;
  updated_at: string;
  created_at: string;
  // Joined from projects
  proj_id: string;
  project_name: string;
  project_number: string;
  project_status: string;
  customer_id: string | null;
  // Joined from customers
  customer_name: string | null;
  // Joined from departments
  department_name: string | null;
}

// ─── Evidence Status Type ─────────────────────────────────────────────────────

interface EvidenceSummary {
  task_id: string;
  total: number;
  required_total: number;
  required_satisfied: number;
}

// ─── Date & SLA Helpers ───────────────────────────────────────────────────────

/**
 * Get today's date in IST timezone as YYYY-MM-DD string.
 */
function todayIST(): string {
  const now = new Date();
  // IST offset: UTC+5:30
  const istOffset = 5.5 * 60 * 60 * 1000;
  const istDate = new Date(now.getTime() + istOffset);
  return istDate.toISOString().slice(0, 10);
}

/**
 * Calculate remaining days from today to a target date.
 * Returns negative for overdue, 0 for today, positive for future.
 */
function calculateRemainingDays(targetDate: string | null, today: string): number | null {
  if (!targetDate) return null;
  const target = targetDate.slice(0, 10);
  const diff = new Date(target + 'T00:00:00Z').getTime() - new Date(today + 'T00:00:00Z').getTime();
  return Math.floor(diff / 86400000);
}

/**
 * Calculate age in days since a given date.
 */
function calculateAgeDays(sinceDate: string | null, today: string): number {
  if (!sinceDate) return 0;
  const since = sinceDate.slice(0, 10);
  const diff = new Date(today + 'T00:00:00Z').getTime() - new Date(since + 'T00:00:00Z').getTime();
  return Math.max(0, Math.floor(diff / 86400000));
}

// ─── Normalization ────────────────────────────────────────────────────────────

/**
 * Normalize a raw ActivityRow into UnifiedWorkItem.
 * Evidence status is injected separately after batch enrichment.
 */
function normalizeActivityItem(
  row: ActivityRow,
  today: string,
  evidenceMap: Map<string, EvidenceSummary>
): UnifiedWorkItem {
  const priority = VALID_PRIORITIES.has(row.priority)
    ? row.priority as 'critical' | 'high' | 'medium' | 'low'
    : DEFAULT_PRIORITY;

  const remainingDays = calculateRemainingDays(row.planned_finish, today);
  const sla = computeSla(remainingDays, priority);
  const ageDays = calculateAgeDays(row.actual_start || row.updated_at, today);

  // Evidence status from batch enrichment
  const evidence = evidenceMap.get(row.id);
  let evidenceStatus: 'complete' | 'incomplete' | null = null;
  if (evidence && evidence.required_total > 0) {
    evidenceStatus = evidence.required_satisfied >= evidence.required_total ? 'complete' : 'incomplete';
  }

  // Approval status
  let approvalStatus: 'pending' | 'approved' | 'rejected' | null = null;
  if (row.requires_approval === 1 && row.status === 'submitted') {
    approvalStatus = 'pending';
  }

  const indicators: WorkItemIndicators = {
    has_attachments: false, // Could be enriched in future
    has_comments: false, // Could be enriched in future
    evidence_status: evidenceStatus,
    approval_status: approvalStatus,
  };

  // Determine action label and requires_action based on status
  const { actionLabel, requiresAction } = getActivityAction(row.status);

  return {
    id: `work_activity_${row.id}`,
    source: 'project_activity',
    source_id: row.id,
    title: row.task_name,
    subtitle: `${row.project_number} · ${row.project_name}`,
    description: row.description || getActivityDescription(row.status, row.task_name),
    project_name: row.project_name,
    project_number: row.project_number,
    project_id: row.proj_id,
    customer_name: row.customer_name || null,
    department: row.department_name || null,
    priority,
    status: row.status,
    status_label: getStatusLabel(row.status),
    due_date: row.planned_finish ? row.planned_finish.slice(0, 10) : null,
    remaining_days: remainingDays,
    sla,
    age_days: ageDays,
    requires_action: requiresAction,
    action_label: actionLabel,
    action_href: `/workspace/projects/${row.proj_id}/activities/${row.id}/`,
    indicators,
    metadata: {
      task_code: row.task_code,
      progress_percentage: row.progress_percentage,
      category: row.category,
      evidence_progress: evidence
        ? `${evidence.required_satisfied}/${evidence.required_total}`
        : null,
      requires_approval: row.requires_approval === 1,
    },
  };
}

/**
 * Determine action label and whether action is required based on activity status.
 */
function getActivityAction(status: string): { actionLabel: string; requiresAction: boolean } {
  switch (status) {
    case 'not_started':
      return { actionLabel: 'Start', requiresAction: true };
    case 'in_progress':
      return { actionLabel: 'Continue', requiresAction: true };
    case 'submitted':
      return { actionLabel: 'View', requiresAction: false }; // Waiting for approval
    case 'blocked':
      return { actionLabel: 'Resolve', requiresAction: true };
    default:
      return { actionLabel: 'Open', requiresAction: true };
  }
}

/**
 * Get human-readable status label.
 */
function getStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    not_started: 'Not Started',
    in_progress: 'In Progress',
    submitted: 'Submitted for Approval',
    blocked: 'Blocked',
    completed: 'Completed',
    skipped: 'Skipped',
  };
  return labels[status] || status.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

/**
 * Generate a description when none exists on the activity.
 */
function getActivityDescription(status: string, taskName: string): string {
  switch (status) {
    case 'not_started':
      return `Start working on ${taskName}`;
    case 'in_progress':
      return `Continue working on ${taskName}`;
    case 'submitted':
      return `${taskName} submitted, awaiting approval`;
    case 'blocked':
      return `${taskName} is blocked and needs attention`;
    default:
      return `Complete ${taskName}`;
  }
}

// ─── SQL Query Builder ────────────────────────────────────────────────────────

/**
 * Build the scope-aware WHERE clause and binds for the project_tasks query.
 *
 * Company isolation is ALWAYS enforced (mandatory).
 * Scope determines additional filtering:
 *   - user: pt.assigned_user_id = ?
 *   - team: pt.assigned_department_id = ? (user's department)
 *   - department: pt.assigned_department_id = ?
 *   - company: (no additional user/dept filter)
 *   - external: pt.assigned_user_id = ? (same as user, restricted output)
 */
function buildScopeClause(context: WorkQueryContext): { whereClause: string; binds: any[] } {
  // Base: company isolation + active statuses
  const conditions: string[] = [
    'pt.company_id = ?',
    `pt.status IN (${ACTIVE_STATUS_PLACEHOLDERS})`,
  ];
  const binds: any[] = [context.company_id, ...ACTIVE_STATUSES];

  switch (context.scope) {
    case 'user':
    case 'external':
      // Only activities assigned to this specific user
      if (!context.user_id) throw new Error('user_id required for user/external scope');
      conditions.push('pt.assigned_user_id = ?');
      binds.push(context.user_id);
      break;

    case 'team':
    case 'department':
      // Activities assigned to the department
      if (!context.department_id) throw new Error('department_id required for team/department scope');
      conditions.push('pt.assigned_department_id = ?');
      binds.push(context.department_id);
      break;

    case 'company':
      // No additional filter — all active items in the company
      break;

    default:
      throw new Error(`Unsupported scope: ${context.scope}`);
  }

  return {
    whereClause: conditions.join(' AND '),
    binds,
  };
}

// ─── Evidence Enrichment ──────────────────────────────────────────────────────

/**
 * Batch-load evidence status for all activity task IDs.
 * Single query, no N+1.
 */
async function loadEvidenceBatch(
  db: D1Database,
  taskIds: string[]
): Promise<Map<string, EvidenceSummary>> {
  const map = new Map<string, EvidenceSummary>();
  if (taskIds.length === 0) return map;

  // SQLite supports up to 999 bind params — batch if needed
  const BATCH_SIZE = 400;
  for (let i = 0; i < taskIds.length; i += BATCH_SIZE) {
    const batch = taskIds.slice(i, i + BATCH_SIZE);
    const placeholders = batch.map(() => '?').join(',');
    const sql = `
      SELECT task_id,
             COUNT(*) as total,
             SUM(CASE WHEN is_required = 1 THEN 1 ELSE 0 END) as required_total,
             SUM(CASE WHEN is_required = 1 AND is_satisfied = 1 THEN 1 ELSE 0 END) as required_satisfied
      FROM activity_evidence_requirements
      WHERE task_id IN (${placeholders})
      GROUP BY task_id
    `;

    try {
      const { results } = await db.prepare(sql).bind(...batch).all<EvidenceSummary>();
      if (results) {
        for (const row of results) {
          map.set(row.task_id, row);
        }
      }
    } catch {
      // Evidence table may not exist (pre-migration) — graceful degradation
    }
  }

  return map;
}

// ─── Provider Implementation ──────────────────────────────────────────────────

export const projectProvider: WorkSourceProvider = {
  id: 'project_activity',
  label: 'Project Activities',
  priority: 20,

  supportsScope(scope: WorkScope): boolean {
    // Project activities are visible in all scopes except 'approver'
    // (approvals are handled by a dedicated provider)
    return scope !== 'approver';
  },

  async getWork(context: WorkQueryContext): Promise<UnifiedWorkItem[]> {
    // Validate: must have db in context (injected by consumer)
    const db = context.db;
    if (!db) return [];
    if (!context.company_id) return [];

    try {
      const today = todayIST();

      // Build scope-aware WHERE clause
      const { whereClause, binds } = buildScopeClause(context);

      // Main query: project_tasks + projects + customers + departments
      // Single query with JOINs — no N+1
      const sql = `
        SELECT pt.id, pt.company_id, pt.project_id, pt.task_code, pt.task_name,
               pt.description, pt.status, pt.priority, pt.planned_start,
               pt.planned_finish, pt.actual_start, pt.progress_percentage,
               pt.assigned_user_id, pt.assigned_department_id,
               pt.requires_approval, pt.category, pt.updated_at, pt.created_at,
               p.id as proj_id, p.project_name, p.project_number,
               p.status as project_status, p.customer_id,
               c.company_name as customer_name,
               d.department_name
        FROM project_tasks pt
        JOIN projects p ON p.id = pt.project_id AND p.status = 'active'
        LEFT JOIN customers c ON p.customer_id = c.id
        LEFT JOIN departments d ON pt.assigned_department_id = d.id
        WHERE ${whereClause}
        ORDER BY
          CASE pt.status
            WHEN 'blocked' THEN 1
            WHEN 'in_progress' THEN 2
            WHEN 'not_started' THEN 3
            WHEN 'submitted' THEN 4
          END,
          pt.planned_finish ASC
        LIMIT ${QUERY_LIMIT}
      `;

      const { results } = await db.prepare(sql).bind(...binds).all<ActivityRow>();
      if (!results || results.length === 0) return [];

      // Batch-load evidence status for all tasks (1 additional query)
      const taskIds = results.map(r => r.id);
      const evidenceMap = await loadEvidenceBatch(db, taskIds);

      // Batch-load risk context for all tasks (Phase 12F: 1 additional query)
      let riskContextMap = new Map<string, { risk_level: string; risk_count: number; is_blocking_milestone: boolean; primary_source: string | null }>();
      try {
        const { batchGetTaskRiskContext } = await import('../../project-instance/risk-platform-integration');
        riskContextMap = await batchGetTaskRiskContext(db, context.company_id, taskIds);
      } catch {
        // Risk enrichment failure is non-blocking — graceful degradation
      }

      // Normalize all rows to UnifiedWorkItem (with risk enrichment in metadata)
      return results.map(row => {
        const item = normalizeActivityItem(row, today, evidenceMap);
        const riskCtx = riskContextMap.get(row.id);
        if (riskCtx && riskCtx.risk_level !== 'none') {
          item.metadata.risk_level = riskCtx.risk_level;
          item.metadata.risk_count = riskCtx.risk_count;
          item.metadata.is_blocking_milestone = riskCtx.is_blocking_milestone;
          item.metadata.risk_source = riskCtx.primary_source;
        }
        return item;
      });
    } catch (error) {
      // Graceful degradation: log error, return empty array
      console.error('[Project Provider] Failed to load work items:', error);
      return [];
    }
  },
};
