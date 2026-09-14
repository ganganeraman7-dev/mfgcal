/**
 * Management Portfolio Oversight Service — Phase 6 (Portfolio & Oversight Polish)
 * ==============================================================================
 *
 * Phase 6 gives MANAGEMENT a company-wide PROJECT portfolio oversight view — the
 * execution-side counterpart to the Phase 5 management workspace (which covers
 * the company-wide RFQ portfolio). This service answers: across the WHOLE
 * company (all Project Leads, all customers), how is project execution doing?
 *
 *   - Company-wide project KPIs (active / on-track / at-risk / delayed /
 *     completed / overdue / blocked / open risks / upcoming & overdue
 *     milestones).
 *   - Project health distribution.
 *   - Department/workstream performance aggregated across ALL company projects.
 *   - At-risk / delayed and overdue project alert lists (with their Project
 *     Lead) for drill-down.
 *
 * MANAGEMENT vs PROJECT LEAD (roadmap §7 — CRITICAL):
 *   This composition is COMPANY-WIDE and is gated to the EXISTING management/
 *   admin authorization (isManagementUser, reused from the Phase 5 management
 *   workspace service). It is DISTINCT from the Project Lead PORTFOLIO
 *   composition, which is scoped to the projects the caller personally leads
 *   (projects.project_driver_user_id = caller). A Project Lead who is NOT
 *   management does NOT get this company-wide view — leading a project never
 *   elevates a user to Management (roadmap §7). Detection is by isManagementUser
 *   only, never by "leads a project".
 *
 * PERMISSION MODEL (roadmap §7 — unchanged, never weakened):
 *   No new access_type, no new permission tier. Reuses isManagementUser (which
 *   requires the existing management/admin authorization). If a legitimate need
 *   for a permission change were discovered, the rule is to STOP and report it —
 *   this service does NOT change RBAC.
 *
 * REUSE (roadmap §2/§5 — no duplicate business logic):
 *   - calculateProjectHealth (canonical health engine).
 *   - getMultiProjectRiskSummary (canonical risk engine batch summary).
 *   - userNameExpr (portable users-schema name expression).
 *   The health/overdue/blocked task aggregation SQL mirrors the Phase 4 driver
 *   workspace service, differing only in scope (company-wide, not lead-scoped).
 *
 * SECURITY (roadmap §12):
 *   Company-scoped (WHERE company_id = ?) + authorization-gated inside the
 *   service. Identity resolved by the caller from the authenticated session.
 *   Read-only. No mutation, no workflow/ownership change.
 */

import { calculateProjectHealth, type ProjectHealth } from './health';
import { getMultiProjectRiskSummary } from './project-instance/risk-engine';
import type { RiskLevel } from './project-instance/risk-types';
import { userNameExpr } from './project-driver-service';
import { isManagementUser } from './management-workspace-service';
import { canViewFinancials, getWorkflowRole } from './rbac';
import type { RfqScopeUser } from './rfq-scope';

// ─── Constants ────────────────────────────────────────────────────────────────

const ACTIVE_PROJECT_STATUS = 'active';
const PLANNING_PROJECT_STATUS = 'planning';

const OPEN_TASK_STATUSES = ['not_started', 'in_progress', 'submitted', 'blocked'];
const DONE_TASK_STATUSES = ['completed', 'skipped'];
const OPEN_PLACEHOLDERS = OPEN_TASK_STATUSES.map(() => '?').join(',');
const DONE_PLACEHOLDERS = DONE_TASK_STATUSES.map(() => '?').join(',');

/** Cap the company-wide project scan (roadmap §13 — bounded queries). */
const MAX_COMPANY_PROJECTS = 500;
/** Cap alert/rollup list rows. */
const MAX_ALERT_ROWS = 25;

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ManagementPortfolioKpis {
  total_projects: number;
  active_projects: number;
  planning_projects: number;
  completed_projects: number;
  on_track_projects: number;
  at_risk_projects: number;
  delayed_projects: number;
  overall_progress: number;
  overdue_activities: number;
  blocked_activities: number;
  open_risks: number;
  critical_risks: number;
  high_risks: number;
  upcoming_milestones: number;
  overdue_milestones: number;
  /** Distinct customers with at least one active project. */
  customers: number;
  /** Distinct Project Leads across active projects. */
  project_leads: number;
}

export interface ManagementPortfolioHealthDistribution {
  on_track: number;
  at_risk: number;
  delayed: number;
  completed: number;
  on_hold: number;
}

/** One at-risk / delayed / overdue project alert with its Project Lead. */
export interface ManagementProjectAlert {
  project_id: string;
  project_number: string;
  project_name: string;
  customer_name: string | null;
  status: string;
  health: ProjectHealth;
  risk_level: RiskLevel;
  progress_percentage: number;
  overdue_tasks: number;
  blocked_tasks: number;
  deadline: string | null;
  days_overdue: number | null;
  /** The authoritative Project Lead (user-facing) = project_driver_user_id. */
  project_lead_user_id: string | null;
  project_lead_name: string | null;
}

/** Company-wide department/workstream performance (aggregated across projects). */
export interface ManagementDepartmentPerformance {
  department_id: string;
  department_name: string | null;
  project_count: number;
  total_tasks: number;
  open_tasks: number;
  overdue_tasks: number;
  blocked_tasks: number;
  status: 'on_track' | 'at_risk' | 'blocked';
}

export interface ManagementPortfolioWorkspace {
  /** True only for management/admin authorization. */
  is_management: boolean;
  can_view_financials: boolean;
  kpis: ManagementPortfolioKpis;
  health_distribution: ManagementPortfolioHealthDistribution;
  at_risk_projects: ManagementProjectAlert[];
  overdue_projects: ManagementProjectAlert[];
  department_performance: ManagementDepartmentPerformance[];
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function daysDiff(from: string, to: string): number {
  return Math.round(
    (new Date(to + 'T00:00:00Z').getTime() - new Date(from + 'T00:00:00Z').getTime()) / 86400000,
  );
}

function weightedProgress(projects: { progress_percentage: number; total_tasks: number }[]): number {
  if (projects.length === 0) return 0;
  const totalWeight = projects.reduce((s, p) => s + (p.total_tasks || 0), 0);
  if (totalWeight === 0) {
    const mean = projects.reduce((s, p) => s + (p.progress_percentage || 0), 0) / projects.length;
    return Math.round(Math.max(0, Math.min(100, mean)));
  }
  const acc = projects.reduce((s, p) => s + (p.progress_percentage || 0) * (p.total_tasks || 0), 0);
  return Math.round(Math.max(0, Math.min(100, acc / totalWeight)));
}

interface CompanyProjectRow {
  id: string;
  project_number: string;
  project_name: string;
  status: string;
  customer_id: string | null;
  customer_name: string | null;
  progress_percentage: number;
  total_tasks: number;
  completed_tasks: number;
  deadline: string | null;
  open_tasks: number;
  overdue_tasks: number;
  blocked_tasks: number;
  on_time_completed: number;
  total_completed: number;
  project_lead_user_id: string | null;
  project_lead_name: string | null;
}

/**
 * Load EVERY project in the company (bounded), with per-project task aggregates
 * computed in one query (no N+1). Company-scoped only — this is the management
 * universe, deliberately NOT lead-scoped. Includes the authoritative Project
 * Lead (project_driver_user_id) resolved to a display name for drill-down.
 */
async function loadCompanyProjectRows(
  db: D1Database,
  companyId: string,
  todayStr: string,
): Promise<CompanyProjectRow[]> {
  const leadNameExpr = await userNameExpr(db, 'ld');
  const sql = `
    SELECT
      p.id,
      p.project_number,
      p.project_name,
      p.status,
      p.customer_id,
      c.company_name AS customer_name,
      p.progress_percentage,
      p.total_tasks,
      p.completed_tasks,
      p.deadline,
      p.project_driver_user_id AS project_lead_user_id,
      ${leadNameExpr} AS project_lead_name,
      COALESCE(ta.open_tasks, 0) AS open_tasks,
      COALESCE(ta.overdue_tasks, 0) AS overdue_tasks,
      COALESCE(ta.blocked_tasks, 0) AS blocked_tasks,
      COALESCE(ta.on_time_completed, 0) AS on_time_completed,
      COALESCE(ta.total_completed, 0) AS total_completed
    FROM projects p
    LEFT JOIN customers c ON c.id = p.customer_id AND c.company_id = p.company_id
    LEFT JOIN users ld ON ld.id = p.project_driver_user_id
    LEFT JOIN (
      SELECT
        t.project_id,
        SUM(CASE WHEN t.status IN (${OPEN_PLACEHOLDERS}) THEN 1 ELSE 0 END) AS open_tasks,
        SUM(CASE WHEN t.planned_finish < ? AND t.status NOT IN (${DONE_PLACEHOLDERS}) THEN 1 ELSE 0 END) AS overdue_tasks,
        SUM(CASE WHEN t.status = 'blocked' THEN 1 ELSE 0 END) AS blocked_tasks,
        SUM(CASE WHEN t.status = 'completed' AND t.actual_finish IS NOT NULL AND t.planned_finish IS NOT NULL AND t.actual_finish <= t.planned_finish THEN 1 ELSE 0 END) AS on_time_completed,
        SUM(CASE WHEN t.status = 'completed' AND t.actual_finish IS NOT NULL AND t.planned_finish IS NOT NULL THEN 1 ELSE 0 END) AS total_completed
      FROM project_tasks t
      GROUP BY t.project_id
    ) ta ON ta.project_id = p.id
    WHERE p.company_id = ?
    ORDER BY p.deadline IS NULL, p.deadline ASC, p.updated_at DESC
    LIMIT ${MAX_COMPANY_PROJECTS}
  `;

  const binds: unknown[] = [
    ...OPEN_TASK_STATUSES,
    todayStr,
    ...DONE_TASK_STATUSES,
    companyId,
  ];
  const result = await db.prepare(sql).bind(...binds).all<CompanyProjectRow>();
  return result.results || [];
}

/**
 * Company-wide department/workstream performance aggregated across ALL company
 * projects. Reuses project_team_mappings + per-department task aggregates. The
 * department Primary/Backup owner is unchanged; management just gets the rolled
 * up execution status per department across the company.
 */
async function loadCompanyDepartmentPerformance(
  db: D1Database,
  companyId: string,
  todayStr: string,
): Promise<ManagementDepartmentPerformance[]> {
  const result = await db.prepare(
    `SELECT
        ptm.department_id,
        d.department_name,
        COUNT(DISTINCT ptm.project_id) AS project_count,
        COALESCE(SUM(ta.total_tasks), 0) AS total_tasks,
        COALESCE(SUM(ta.open_tasks), 0) AS open_tasks,
        COALESCE(SUM(ta.overdue_tasks), 0) AS overdue_tasks,
        COALESCE(SUM(ta.blocked_tasks), 0) AS blocked_tasks
      FROM project_team_mappings ptm
      JOIN projects p ON p.id = ptm.project_id AND p.company_id = ptm.company_id
      LEFT JOIN departments d ON d.id = ptm.department_id
      LEFT JOIN (
        SELECT
          t.project_id, t.assigned_department_id,
          COUNT(*) AS total_tasks,
          SUM(CASE WHEN t.status IN (${OPEN_PLACEHOLDERS}) THEN 1 ELSE 0 END) AS open_tasks,
          SUM(CASE WHEN t.planned_finish < ? AND t.status NOT IN (${DONE_PLACEHOLDERS}) THEN 1 ELSE 0 END) AS overdue_tasks,
          SUM(CASE WHEN t.status = 'blocked' THEN 1 ELSE 0 END) AS blocked_tasks
        FROM project_tasks t
        GROUP BY t.project_id, t.assigned_department_id
      ) ta ON ta.project_id = ptm.project_id AND ta.assigned_department_id = ptm.department_id
      WHERE ptm.company_id = ?
      GROUP BY ptm.department_id, d.department_name
      ORDER BY overdue_tasks DESC, blocked_tasks DESC`,
  ).bind(
    ...OPEN_TASK_STATUSES,
    todayStr,
    ...DONE_TASK_STATUSES,
    companyId,
  ).all<Omit<ManagementDepartmentPerformance, 'status'>>();

  return (result.results || []).map((d) => {
    let status: ManagementDepartmentPerformance['status'] = 'on_track';
    if (d.blocked_tasks > 0) status = 'blocked';
    else if (d.overdue_tasks > 0) status = 'at_risk';
    return { ...d, status };
  });
}

// ─── Full composition ─────────────────────────────────────────────────────────

/**
 * Build the management PROJECT portfolio oversight composition. Returns
 * is_management=false (empty widgets) for non-management users so the caller
 * hides the composition and no company-wide oversight leaks to a non-management
 * user or a mere Project Lead (roadmap §7). Company-scoped, read-only.
 */
export async function getManagementPortfolio(
  db: D1Database,
  user: RfqScopeUser,
): Promise<ManagementPortfolioWorkspace> {
  const empty: ManagementPortfolioWorkspace = {
    is_management: false,
    can_view_financials: false,
    kpis: {
      total_projects: 0, active_projects: 0, planning_projects: 0, completed_projects: 0,
      on_track_projects: 0, at_risk_projects: 0, delayed_projects: 0, overall_progress: 0,
      overdue_activities: 0, blocked_activities: 0, open_risks: 0, critical_risks: 0, high_risks: 0,
      upcoming_milestones: 0, overdue_milestones: 0, customers: 0, project_leads: 0,
    },
    health_distribution: { on_track: 0, at_risk: 0, delayed: 0, completed: 0, on_hold: 0 },
    at_risk_projects: [],
    overdue_projects: [],
    department_performance: [],
  };

  if (!user.company_id || !user.id) return empty;
  if (!isManagementUser(user)) return empty;

  const companyId = user.company_id;
  const todayStr = today();

  const rows = await loadCompanyProjectRows(db, companyId, todayStr);
  if (rows.length === 0) {
    return { ...empty, is_management: true, can_view_financials: canViewFinancials(getWorkflowRole(user)) };
  }

  // Risk levels + severity totals for ALL projects (single batch call —
  // canonical engine, no N+1). Reused for health enrichment AND KPI severity.
  const riskMap = new Map<string, RiskLevel>();
  let openRisks = 0, criticalRisks = 0, highRisks = 0;
  try {
    const summary = await getMultiProjectRiskSummary(db, companyId, rows.map(r => r.id));
    if (summary.success && summary.data) {
      for (const [pid, s] of Object.entries(summary.data)) {
        riskMap.set(pid, s.overall_risk_level);
        openRisks += s.total_active_risks || 0;
        criticalRisks += s.critical_risks || 0;
        highRisks += s.high_risks || 0;
      }
    }
  } catch {
    /* risk enrichment is non-fatal */
  }

  // Health per project (reuse canonical health engine) — only meaningful for
  // active/executing; planning/completed handled by the engine's own rules.
  const health_distribution: ManagementPortfolioHealthDistribution = {
    on_track: 0, at_risk: 0, delayed: 0, completed: 0, on_hold: 0,
  };

  const activeRows = rows.filter(r => r.status === ACTIVE_PROJECT_STATUS);
  const planningRows = rows.filter(r => r.status === PLANNING_PROJECT_STATUS);
  const completedRows = rows.filter(r => r.status === 'completed' || r.status === 'archived');

  const atRiskAlerts: ManagementProjectAlert[] = [];
  const overdueAlerts: ManagementProjectAlert[] = [];

  let overdueActivities = 0;
  let blockedActivities = 0;

  for (const row of activeRows) {
    const riskLevel = riskMap.get(row.id) || 'none';
    const onTimePercentage = row.total_completed > 0
      ? Math.round((row.on_time_completed / row.total_completed) * 100)
      : 100;
    const daysToDeadline = row.deadline ? daysDiff(todayStr, row.deadline) : null;
    const health = calculateProjectHealth(
      row.status, row.progress_percentage, row.total_tasks,
      row.overdue_tasks, onTimePercentage, daysToDeadline, riskLevel,
    );
    health_distribution[health] += 1;

    overdueActivities += row.overdue_tasks;
    blockedActivities += row.blocked_tasks;

    const daysOverdue = row.deadline && row.deadline < todayStr
      ? daysDiff(row.deadline, todayStr)
      : null;

    const alert: ManagementProjectAlert = {
      project_id: row.id,
      project_number: row.project_number,
      project_name: row.project_name,
      customer_name: row.customer_name,
      status: row.status,
      health,
      risk_level: riskLevel,
      progress_percentage: row.progress_percentage,
      overdue_tasks: row.overdue_tasks,
      blocked_tasks: row.blocked_tasks,
      deadline: row.deadline,
      days_overdue: daysOverdue,
      project_lead_user_id: row.project_lead_user_id,
      project_lead_name: row.project_lead_name && String(row.project_lead_name).trim()
        ? row.project_lead_name : null,
    };

    if (health === 'at_risk' || health === 'delayed') atRiskAlerts.push(alert);
    if (row.overdue_tasks > 0 || (daysOverdue !== null && daysOverdue > 0)) overdueAlerts.push(alert);
  }

  // Completed / archived roll into the completed band; planning is on_track by
  // the health engine's planning rule but we count them separately in KPIs.
  for (const _row of completedRows) health_distribution.completed += 1;

  // ─── Milestones company-wide (project_tasks with is_milestone=1) ──────────
  const milestoneCounts = await db.prepare(
    `SELECT
        SUM(CASE WHEN (pt.planned_finish IS NULL OR substr(pt.planned_finish,1,10) >= ?) THEN 1 ELSE 0 END) AS upcoming,
        SUM(CASE WHEN pt.planned_finish IS NOT NULL AND substr(pt.planned_finish,1,10) < ? THEN 1 ELSE 0 END) AS overdue
      FROM project_tasks pt
      JOIN projects p ON p.id = pt.project_id AND p.company_id = pt.company_id AND p.status = ?
      WHERE pt.company_id = ?
        AND pt.is_milestone = 1
        AND pt.status NOT IN (${DONE_PLACEHOLDERS})`,
  ).bind(todayStr, todayStr, ACTIVE_PROJECT_STATUS, companyId, ...DONE_TASK_STATUSES)
    .first<{ upcoming: number | null; overdue: number | null }>()
    .catch(() => ({ upcoming: 0, overdue: 0 }));

  const departmentPerformance = await loadCompanyDepartmentPerformance(db, companyId, todayStr);

  // Sort alert lists worst-first, then bound.
  const healthRank: Record<ProjectHealth, number> = { delayed: 5, at_risk: 4, on_hold: 3, on_track: 2, completed: 1 };
  atRiskAlerts.sort((a, b) => (healthRank[b.health] - healthRank[a.health]) || (b.overdue_tasks - a.overdue_tasks));
  overdueAlerts.sort((a, b) => (b.overdue_tasks - a.overdue_tasks) || ((b.days_overdue || 0) - (a.days_overdue || 0)));

  const distinctCustomers = new Set(activeRows.filter(r => r.customer_id).map(r => r.customer_id)).size;
  const distinctLeads = new Set(activeRows.filter(r => r.project_lead_user_id).map(r => r.project_lead_user_id)).size;

  const kpis: ManagementPortfolioKpis = {
    total_projects: rows.length,
    active_projects: activeRows.length,
    planning_projects: planningRows.length,
    completed_projects: completedRows.length,
    on_track_projects: health_distribution.on_track,
    at_risk_projects: health_distribution.at_risk,
    delayed_projects: health_distribution.delayed,
    overall_progress: weightedProgress(activeRows),
    overdue_activities: overdueActivities,
    blocked_activities: blockedActivities,
    open_risks: openRisks,
    critical_risks: criticalRisks,
    high_risks: highRisks,
    upcoming_milestones: milestoneCounts?.upcoming || 0,
    overdue_milestones: milestoneCounts?.overdue || 0,
    customers: distinctCustomers,
    project_leads: distinctLeads,
  };

  return {
    is_management: true,
    can_view_financials: canViewFinancials(getWorkflowRole(user)),
    kpis,
    health_distribution,
    at_risk_projects: atRiskAlerts.slice(0, MAX_ALERT_ROWS),
    overdue_projects: overdueAlerts.slice(0, MAX_ALERT_ROWS),
    department_performance: departmentPerformance,
  };
}
