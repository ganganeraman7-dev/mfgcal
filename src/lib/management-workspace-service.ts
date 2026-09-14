/**
 * Management Workspace Service — Phase 5 (Dashboard Consolidation)
 * ================================================================
 *
 * Consolidates the hardcoded MgmtDashboard into the generic "My Work" workspace
 * as an ADDITIVE composition (like the Phase 4 Project Driver composition). No
 * new dashboard page, no new access_type, no new permission tier.
 *
 * WHAT THIS COVERS (parity with the retired MgmtDashboard):
 *   - Company-wide RFQ KPIs (total, active, overdue, won, lost, win rate).
 *   - Financial KPIs (pipeline value, revenue won, revenue lost).
 *   - Department bottlenecks (reused getDepartmentBottlenecks — template-driven).
 *   - Overdue + Due-Today RFQ alert lists.
 *
 * MANAGEMENT vs PROJECT DRIVER (roadmap §7/§18 — CRITICAL):
 *   Management scope is the COMPANY-WIDE authorized RFQ portfolio, gated to the
 *   existing management/admin authorization. It is DISTINCT from the Project
 *   Driver composition (which is scoped to projects the user personally drives).
 *   A Project Driver who is NOT management does NOT get this composition — it is
 *   gated by isManagementUser(), never by "drives a project". This preserves the
 *   invariant that a Project Driver is never elevated to Management (roadmap §18).
 *
 * PERMISSION MODEL (roadmap §7/§16 — unchanged, never weakened):
 *   - Detection requires management-level authorization: the user must be able to
 *     view ALL company RFQs AND view financials AND be a management/admin role.
 *     This is the existing {admin, management} set. business_development and
 *     customer_pricing get the COMMERCIAL composition instead (they are not
 *     management), so management-only company oversight is not leaked to them
 *     beyond what their own commercial composition already showed.
 *   - Every metric is company-scoped via getAuthorizedRfqScope (which resolves to
 *     all company RFQs for these roles) — identical universe to the legacy
 *     MgmtDashboard which queried company_id directly.
 *
 * READ-ONLY. No mutation, no workflow changes, no ownership changes.
 */

import {
  getAuthorizedRfqScope,
  scopedCount,
  scopedSum,
  type RfqScopeUser,
} from './rfq-scope';
import { canViewAllRfqs, canViewFinancials, getWorkflowRole } from './rbac';
import { getDepartmentBottlenecks } from './kpi/profile-queries';
import type { TemplateStep } from './workflow/template-service';

// ─── Constants ────────────────────────────────────────────────────────────────

const MAX_ALERT_ROWS = 8;
const TERMINAL_STATUSES = ['won', 'lost', 'archived', 'cancelled'];
const TERMINAL_PLACEHOLDERS = TERMINAL_STATUSES.map(() => '?').join(',');

/** Management-level workflow roles (existing authorization; NOT a new tier). */
const MANAGEMENT_ROLES = ['admin', 'management'];

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ManagementKpis {
  total: number;
  active: number;
  overdue: number;
  won: number;
  lost: number;
  win_rate: number;
  pipeline_value: number | null;
  revenue_won: number | null;
  revenue_lost: number | null;
}

export interface ManagementBottleneck {
  label: string;
  code: string;
  count: number;
  statuses: string[];
}

export interface ManagementAlert {
  id: string;
  rfq_number: string;
  customer_name: string | null;
  due_date: string | null;
  days_overdue: number;
}

export interface ManagementWorkspace {
  /** True only for management/admin authorization. */
  is_management: boolean;
  can_view_financials: boolean;
  kpis: ManagementKpis;
  bottlenecks: ManagementBottleneck[];
  overdue_alerts: ManagementAlert[];
  due_today_alerts: ManagementAlert[];
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function todayIST(): string {
  const now = new Date(Date.now() + (5 * 60 + 30) * 60000);
  return now.toISOString().slice(0, 10);
}

// ─── Detection (roadmap §7/§18) ───────────────────────────────────────────────

/**
 * Whether the user gets the management composition. Requires the EXISTING
 * management/admin authorization AND view_all AND financials. Being a Project
 * Driver has NO effect here (roadmap §18).
 */
export function isManagementUser(user: RfqScopeUser): boolean {
  const role = getWorkflowRole(user);
  return MANAGEMENT_ROLES.includes(role) && canViewAllRfqs(role) && canViewFinancials(role);
}

// ─── KPIs ─────────────────────────────────────────────────────────────────────

export async function getManagementKpis(
  db: D1Database,
  user: RfqScopeUser,
): Promise<ManagementKpis> {
  const today = todayIST();
  const financials = canViewFinancials(getWorkflowRole(user));

  const [total, active, overdue, won, lost] = await Promise.all([
    scopedCount(db, user, '', [], 'mgmt-total'),
    scopedCount(db, user, `AND r.status NOT IN (${TERMINAL_PLACEHOLDERS})`, [...TERMINAL_STATUSES], 'mgmt-active'),
    scopedCount(db, user, `AND r.quote_submission_due_date < ? AND r.status NOT IN (${TERMINAL_PLACEHOLDERS})`, [today, ...TERMINAL_STATUSES], 'mgmt-overdue'),
    scopedCount(db, user, `AND r.status = 'won'`, [], 'mgmt-won'),
    scopedCount(db, user, `AND r.status = 'lost'`, [], 'mgmt-lost'),
  ]);
  const winRate = (won + lost) > 0 ? Math.round((won / (won + lost)) * 100) : 0;

  let pipelineValue: number | null = null;
  let revenueWon: number | null = null;
  let revenueLost: number | null = null;
  if (financials) {
    [pipelineValue, revenueWon, revenueLost] = await Promise.all([
      scopedSum(db, user, 'COALESCE(r.total_quote_value, r.estimated_value)', `AND (r.status IN ('quote_sent','quote_submitted') OR (r.quote_submitted_at IS NOT NULL AND r.status NOT IN (${TERMINAL_PLACEHOLDERS})))`, [...TERMINAL_STATUSES], 'mgmt-pipeline'),
      scopedSum(db, user, 'COALESCE(r.total_quote_value, r.estimated_value)', `AND r.status = 'won'`, [], 'mgmt-revWon'),
      scopedSum(db, user, 'COALESCE(r.total_quote_value, r.estimated_value)', `AND r.status = 'lost'`, [], 'mgmt-revLost'),
    ]);
  }

  return {
    total, active, overdue, won, lost, win_rate: winRate,
    pipeline_value: pipelineValue, revenue_won: revenueWon, revenue_lost: revenueLost,
  };
}

// ─── Alert Lists ──────────────────────────────────────────────────────────────

async function getAlertList(
  db: D1Database,
  user: RfqScopeUser,
  kind: 'overdue' | 'due_today',
): Promise<ManagementAlert[]> {
  const today = todayIST();
  const scope = getAuthorizedRfqScope(user);
  const cond = kind === 'overdue'
    ? `AND r.quote_submission_due_date < ? AND r.status NOT IN (${TERMINAL_PLACEHOLDERS})`
    : `AND r.quote_submission_due_date = ? AND r.status NOT IN (${TERMINAL_PLACEHOLDERS})`;

  const rows = await db.prepare(
    `SELECT r.id, r.rfq_number, r.quote_submission_due_date, c.company_name AS customer_name
       FROM rfqs r LEFT JOIN customers c ON r.customer_id = c.id
      WHERE ${scope.whereClause} ${cond}
      ORDER BY r.quote_submission_due_date ASC
      LIMIT ${MAX_ALERT_ROWS}`,
  ).bind(...scope.params, today, ...TERMINAL_STATUSES)
    .all<{ id: string; rfq_number: string; quote_submission_due_date: string | null; customer_name: string | null }>()
    .catch(() => ({ results: [] as any[] }));

  return (rows.results || []).map((r: { id: string; rfq_number: string; quote_submission_due_date: string | null; customer_name: string | null }) => ({
    id: r.id,
    rfq_number: r.rfq_number,
    customer_name: r.customer_name,
    due_date: r.quote_submission_due_date,
    days_overdue: r.quote_submission_due_date && r.quote_submission_due_date < today
      ? Math.max(0, Math.round((new Date(today + 'T00:00:00Z').getTime() - new Date(r.quote_submission_due_date + 'T00:00:00Z').getTime()) / 86400000))
      : 0,
  }));
}

// ─── Full Composition ─────────────────────────────────────────────────────────

/**
 * Build the management workspace composition. Returns is_management=false (empty
 * widgets) for non-management users so the caller hides the composition and no
 * management-only company oversight leaks to a non-management user or a mere
 * Project Driver (roadmap §18).
 */
export async function getManagementWorkspace(
  db: D1Database,
  user: RfqScopeUser,
  templateSteps?: TemplateStep[],
): Promise<ManagementWorkspace> {
  const empty: ManagementWorkspace = {
    is_management: false,
    can_view_financials: false,
    kpis: { total: 0, active: 0, overdue: 0, won: 0, lost: 0, win_rate: 0, pipeline_value: null, revenue_won: null, revenue_lost: null },
    bottlenecks: [],
    overdue_alerts: [],
    due_today_alerts: [],
  };

  if (!user.company_id || !user.id) return empty;
  if (!isManagementUser(user)) return empty;

  const [kpis, bottlenecks, overdueAlerts, dueTodayAlerts] = await Promise.all([
    getManagementKpis(db, user),
    getDepartmentBottlenecks(db, user.company_id, templateSteps).catch(() => []),
    getAlertList(db, user, 'overdue'),
    getAlertList(db, user, 'due_today'),
  ]);

  return {
    is_management: true,
    can_view_financials: canViewFinancials(getWorkflowRole(user)),
    kpis,
    bottlenecks,
    overdue_alerts: overdueAlerts,
    due_today_alerts: dueTodayAlerts,
  };
}
