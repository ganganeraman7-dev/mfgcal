/**
 * Project Driver Workspace Service — Phase 4 (Dynamic Project-Oriented Workspace)
 * ==============================================================================
 *
 * Phase 4 makes the EXISTING generic "My Work" workspace recognise the
 * authoritative Project Driver relationship established in Phase 0/2/3.
 *
 * The AUTHORITATIVE source of "is this user driving this project" is, and is
 * ONLY, the Project column:
 *
 *     projects.project_driver_user_id = <current user>
 *
 * It is NOT derived from access_type, department, job title, project_team_mappings
 * (department/team owners), activity owners, the RFQ owner, or the RFQ intended
 * driver (rfqs.intended_project_driver_user_id — that is a planning suggestion
 * only, roadmap §27/§28).
 *
 * This service is a THIN COMPOSITION layer. It does NOT:
 *   - introduce a new access_type / permission tier (Driver ≠ authorization)
 *   - create a second health / risk / progress / milestone engine
 *   - change activity ownership, project team ownership, workflow templates, or
 *     the project status model
 *   - mutate any data (read-only composition)
 *
 * It REUSES:
 *   - calculateProjectHealth() from ../lib/health (canonical health heuristic)
 *   - getMultiProjectRiskSummary() from the canonical risk engine (Phase 12)
 *   - the same project_tasks / projects / project_team_mappings tables the rest
 *     of the platform reads.
 *
 * Every query is COMPANY-SCOPED (WHERE company_id = ?) AND driver-scoped (only
 * projects where project_driver_user_id = the requesting user). A driver never
 * sees another company's data, and never sees projects they do not drive unless
 * some OTHER mechanism (e.g. an assigned activity via the Executor providers)
 * independently surfaces it — that is out of scope here.
 *
 * "Active" for the primary Driver composition means projects.status = 'active'
 * (the executing state). Planning-stage projects the user is intended/assigned
 * to drive are surfaced SEPARATELY (getDriverPlanningProjects) and never mixed
 * into the active portfolio (roadmap §15).
 */

import { calculateProjectHealth, type ProjectHealth } from './health';
import { getMultiProjectRiskSummary } from './project-instance/risk-engine';
import type { RiskLevel } from './project-instance/risk-types';
import { userNameExpr } from './project-driver-service';

// ─── Constants ────────────────────────────────────────────────────────────────

/** The project status that represents an executing project (roadmap §15). */
export const ACTIVE_PROJECT_STATUS = 'active';
/** Planning-stage status — surfaced separately, never as an active project. */
export const PLANNING_PROJECT_STATUS = 'planning';

/** Task statuses that count as "open" (not done). */
const OPEN_TASK_STATUSES = ['not_started', 'in_progress', 'submitted', 'blocked'];
/** Task statuses that are terminal (excluded from overdue). */
const DONE_TASK_STATUSES = ['completed', 'skipped'];

/** Cap portfolio size to keep the workspace query bounded (roadmap §24). */
const MAX_DRIVER_PROJECTS = 100;
/** Cap the number of upcoming/overdue milestone / work rows returned. */
const MAX_LIST_ROWS = 50;

// ─── Types ────────────────────────────────────────────────────────────────────

/** One project driven by the requesting user, with reused health/progress. */
export interface DriverProject {
  project_id: string;
  project_number: string;
  project_name: string;
  status: string;
  customer_id: string | null;
  customer_name: string | null;
  current_phase: string | null;
  progress_percentage: number;
  health: ProjectHealth;
  risk_level: RiskLevel;
  deadline: string | null;
  days_remaining: number | null;
  days_overdue: number | null;
  total_tasks: number;
  completed_tasks: number;
  open_tasks: number;
  overdue_tasks: number;
  blocked_tasks: number;
}

/** An overdue activity within a driven project — owner is NOT changed. */
export interface DriverOverdueWork {
  project_id: string;
  project_number: string;
  project_name: string;
  task_id: string;
  task_name: string;
  owner_user_id: string | null;
  owner_name: string | null;
  department: string | null;
  due_date: string | null;
  days_overdue: number;
  status: string;
}

/** A blocked activity within a driven project — owner is NOT changed. */
export interface DriverBlockedWork {
  project_id: string;
  project_number: string;
  project_name: string;
  task_id: string;
  task_name: string;
  owner_user_id: string | null;
  owner_name: string | null;
  department: string | null;
  reason: string | null;
  status: string;
}

/** An upcoming or overdue milestone (project_tasks with is_milestone = 1). */
export interface DriverMilestone {
  project_id: string;
  project_number: string;
  project_name: string;
  task_id: string;
  milestone_name: string;
  due_date: string | null;
  days_remaining: number | null;
  status: string;
  is_overdue: boolean;
}

/** An open risk/issue for a driven project (from the canonical risk engine). */
export interface DriverRisk {
  project_id: string;
  project_number: string;
  project_name: string;
  entity_type: string;
  entity_id: string;
  risk_level: RiskLevel;
  risk_source: string;
  risk_reason: string;
  impact_description: string | null;
}

/** Department/workstream status for a driven project (reuses team mappings). */
export interface DriverDepartmentStatus {
  project_id: string;
  project_number: string;
  project_name: string;
  department_id: string;
  department_name: string | null;
  primary_owner_id: string | null;
  primary_owner_name: string | null;
  total_tasks: number;
  open_tasks: number;
  overdue_tasks: number;
  blocked_tasks: number;
  /** Rolled-up traffic-light status for the department on this project. */
  status: 'on_track' | 'at_risk' | 'blocked';
}

/** Portfolio KPI summary card values (roadmap §16). */
export interface DriverPortfolioSummary {
  active_projects: number;
  at_risk_projects: number;
  overdue_projects: number;
  blocked_projects: number;
  upcoming_milestones: number;
  overdue_milestones: number;
  open_risks: number;
  planning_projects: number;
}

/** The full Project Driver workspace composition. */
export interface DriverWorkspace {
  is_project_driver: boolean;
  summary: DriverPortfolioSummary;
  projects: DriverProject[];
  planning_projects: DriverProject[];
  milestones: DriverMilestone[];
  overdue_work: DriverOverdueWork[];
  blocked_work: DriverBlockedWork[];
  risks: DriverRisk[];
  department_status: DriverDepartmentStatus[];
}

// ─── Internal helpers ─────────────────────────────────────────────────────────

/** Today (UTC) as YYYY-MM-DD — matches project-status-service conventions. */
function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function daysDiff(from: string, to: string): number {
  return Math.round(
    (new Date(to + 'T00:00:00Z').getTime() - new Date(from + 'T00:00:00Z').getTime()) / 86400000,
  );
}

const OPEN_PLACEHOLDERS = OPEN_TASK_STATUSES.map(() => '?').join(',');
const DONE_PLACEHOLDERS = DONE_TASK_STATUSES.map(() => '?').join(',');

interface DriverProjectRow {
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
  current_phase: string | null;
}

/**
 * Load the raw project rows for every project the user DRIVES in the given
 * status, with per-project task aggregates computed in a single query (no N+1).
 * Company-scoped AND driver-scoped.
 */
async function loadDrivenProjectRows(
  db: D1Database,
  companyId: string,
  userId: string,
  status: string,
  todayStr: string,
): Promise<DriverProjectRow[]> {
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
      COALESCE(ta.open_tasks, 0) AS open_tasks,
      COALESCE(ta.overdue_tasks, 0) AS overdue_tasks,
      COALESCE(ta.blocked_tasks, 0) AS blocked_tasks,
      COALESCE(ta.on_time_completed, 0) AS on_time_completed,
      COALESCE(ta.total_completed, 0) AS total_completed,
      ta.current_phase
    FROM projects p
    LEFT JOIN customers c ON c.id = p.customer_id AND c.company_id = p.company_id
    LEFT JOIN (
      SELECT
        t.project_id,
        SUM(CASE WHEN t.status IN (${OPEN_PLACEHOLDERS}) THEN 1 ELSE 0 END) AS open_tasks,
        SUM(CASE WHEN t.planned_finish < ? AND t.status NOT IN (${DONE_PLACEHOLDERS}) THEN 1 ELSE 0 END) AS overdue_tasks,
        SUM(CASE WHEN t.status = 'blocked' THEN 1 ELSE 0 END) AS blocked_tasks,
        SUM(CASE WHEN t.status = 'completed' AND t.actual_finish IS NOT NULL AND t.planned_finish IS NOT NULL AND t.actual_finish <= t.planned_finish THEN 1 ELSE 0 END) AS on_time_completed,
        SUM(CASE WHEN t.status = 'completed' AND t.actual_finish IS NOT NULL AND t.planned_finish IS NOT NULL THEN 1 ELSE 0 END) AS total_completed,
        (SELECT category FROM project_tasks WHERE project_id = t.project_id AND status = 'in_progress' ORDER BY sort_order ASC LIMIT 1) AS current_phase
      FROM project_tasks t
      GROUP BY t.project_id
    ) ta ON ta.project_id = p.id
    WHERE p.company_id = ? AND p.project_driver_user_id = ? AND p.status = ?
    ORDER BY p.deadline IS NULL, p.deadline ASC, p.updated_at DESC
    LIMIT ${MAX_DRIVER_PROJECTS}
  `;

  // Bind order MUST match the ? placeholders as they appear in the SQL: the
  // task-aggregate subquery placeholders come BEFORE the outer WHERE clause.
  // Subquery order: OPEN (open_tasks), today (overdue planned_finish),
  // DONE (overdue exclusion). Then the outer WHERE: company, user, status.
  const orderedBinds: unknown[] = [
    ...OPEN_TASK_STATUSES, // open_tasks IN (...)
    todayStr,              // overdue planned_finish < ?
    ...DONE_TASK_STATUSES, // overdue NOT IN (...)
    companyId,
    userId,
    status,
  ];

  const result = await db.prepare(sql).bind(...orderedBinds).all<DriverProjectRow>();
  return result.results || [];
}

/**
 * Resolve the risk level for a set of projects using the CANONICAL risk engine
 * batch summary (no duplicate risk calculation, roadmap §9). Falls back to
 * 'none' on any failure so risk enrichment never breaks the workspace.
 */
async function loadRiskLevels(
  db: D1Database,
  companyId: string,
  projectIds: string[],
): Promise<Map<string, RiskLevel>> {
  const map = new Map<string, RiskLevel>();
  if (projectIds.length === 0) return map;
  try {
    const summary = await getMultiProjectRiskSummary(db, companyId, projectIds);
    if (summary.success && summary.data) {
      for (const [pid, s] of Object.entries(summary.data)) {
        map.set(pid, s.overall_risk_level);
      }
    }
  } catch {
    /* risk enrichment is non-fatal */
  }
  return map;
}

/** Transform a raw row + risk level into a DriverProject (reused health). */
function toDriverProject(row: DriverProjectRow, riskLevel: RiskLevel, todayStr: string): DriverProject {
  const onTimePercentage = row.total_completed > 0
    ? Math.round((row.on_time_completed / row.total_completed) * 100)
    : 100;
  const daysToDeadline = row.deadline ? daysDiff(todayStr, row.deadline) : null;

  const health = calculateProjectHealth(
    row.status,
    row.progress_percentage,
    row.total_tasks,
    row.overdue_tasks,
    onTimePercentage,
    daysToDeadline,
    riskLevel,
  );

  const daysRemaining = row.deadline && row.deadline >= todayStr ? daysDiff(todayStr, row.deadline) : null;
  const daysOverdue = row.deadline && row.deadline < todayStr && row.status !== 'completed' && row.status !== 'archived'
    ? daysDiff(row.deadline, todayStr)
    : null;

  return {
    project_id: row.id,
    project_number: row.project_number,
    project_name: row.project_name,
    status: row.status,
    customer_id: row.customer_id,
    customer_name: row.customer_name,
    current_phase: row.current_phase,
    progress_percentage: row.progress_percentage,
    health,
    risk_level: riskLevel,
    deadline: row.deadline,
    days_remaining: daysRemaining,
    days_overdue: daysOverdue,
    total_tasks: row.total_tasks,
    completed_tasks: row.completed_tasks,
    open_tasks: row.open_tasks,
    overdue_tasks: row.overdue_tasks,
    blocked_tasks: row.blocked_tasks,
  };
}

// ─── Detection (roadmap §2) ───────────────────────────────────────────────────

/**
 * Return whether the user is the AUTHORITATIVE Project Driver of at least one
 * ACTIVE project in their company. Uses ONLY projects.project_driver_user_id —
 * never access_type/department/title/team/activity/RFQ.
 */
export async function isProjectDriver(
  db: D1Database,
  companyId: string,
  userId: string,
): Promise<boolean> {
  if (!companyId || !userId) return false;
  const row = await db.prepare(
    `SELECT 1 AS present
       FROM projects
      WHERE company_id = ? AND project_driver_user_id = ? AND status = ?
      LIMIT 1`,
  ).bind(companyId, userId, ACTIVE_PROJECT_STATUS).first<{ present: number }>();
  return !!row;
}

/**
 * Return the IDs of ACTIVE projects the user drives (company + driver scoped).
 * Small helper reused by tests and by the composition functions.
 */
export async function getDrivenActiveProjectIds(
  db: D1Database,
  companyId: string,
  userId: string,
): Promise<string[]> {
  if (!companyId || !userId) return [];
  const result = await db.prepare(
    `SELECT id FROM projects
      WHERE company_id = ? AND project_driver_user_id = ? AND status = ?
      ORDER BY updated_at DESC
      LIMIT ${MAX_DRIVER_PROJECTS}`,
  ).bind(companyId, userId, ACTIVE_PROJECT_STATUS).all<{ id: string }>();
  return (result.results || []).map((r: { id: string }) => r.id);
}

// ─── My Projects + Health + Progress (roadmap §4, §5, §10) ────────────────────

/**
 * The ACTIVE projects the user drives, each enriched with the REUSED project
 * health, progress, overdue/blocked counts and canonical risk level.
 */
export async function getDriverProjects(
  db: D1Database,
  companyId: string,
  userId: string,
): Promise<DriverProject[]> {
  const todayStr = today();
  const rows = await loadDrivenProjectRows(db, companyId, userId, ACTIVE_PROJECT_STATUS, todayStr);
  if (rows.length === 0) return [];
  const riskMap = await loadRiskLevels(db, companyId, rows.map(r => r.id));
  return rows.map(r => toDriverProject(r, riskMap.get(r.id) || 'none', todayStr));
}

/**
 * Planning-stage projects the user drives — surfaced SEPARATELY from active
 * execution (roadmap §15). Never mixed into the active portfolio.
 */
export async function getDriverPlanningProjects(
  db: D1Database,
  companyId: string,
  userId: string,
): Promise<DriverProject[]> {
  const todayStr = today();
  const rows = await loadDrivenProjectRows(db, companyId, userId, PLANNING_PROJECT_STATUS, todayStr);
  if (rows.length === 0) return [];
  const riskMap = await loadRiskLevels(db, companyId, rows.map(r => r.id));
  return rows.map(r => toDriverProject(r, riskMap.get(r.id) || 'none', todayStr));
}

// ─── Overdue Work (roadmap §7) ────────────────────────────────────────────────

/**
 * Overdue activities across the ACTIVE projects the user drives. The activity
 * OWNER remains the responsible person — this is oversight only (roadmap §7).
 */
export async function getDriverOverdueWork(
  db: D1Database,
  companyId: string,
  userId: string,
): Promise<DriverOverdueWork[]> {
  const todayStr = today();
  const ownerNameExpr = await userNameExpr(db, 'u');
  const result = await db.prepare(
    `SELECT
        p.id AS project_id, p.project_number, p.project_name,
        pt.id AS task_id, pt.task_name, pt.status, pt.planned_finish AS due_date,
        pt.assigned_user_id AS owner_user_id,
        ${ownerNameExpr} AS owner_name,
        d.department_name AS department
      FROM project_tasks pt
      JOIN projects p ON p.id = pt.project_id AND p.company_id = pt.company_id AND p.status = ?
      LEFT JOIN users u ON u.id = pt.assigned_user_id
      LEFT JOIN departments d ON d.id = pt.assigned_department_id
      WHERE pt.company_id = ?
        AND p.project_driver_user_id = ?
        AND pt.is_milestone = 0
        AND pt.planned_finish IS NOT NULL
        AND pt.planned_finish < ?
        AND pt.status NOT IN (${DONE_PLACEHOLDERS})
      ORDER BY pt.planned_finish ASC
      LIMIT ${MAX_LIST_ROWS}`,
  ).bind(ACTIVE_PROJECT_STATUS, companyId, userId, todayStr, ...DONE_TASK_STATUSES)
    .all<Omit<DriverOverdueWork, 'days_overdue'>>();

  return (result.results || []).map((r: Omit<DriverOverdueWork, 'days_overdue'>) => ({
    ...r,
    owner_name: r.owner_name && r.owner_name.trim() ? r.owner_name : null,
    days_overdue: r.due_date ? Math.max(0, daysDiff(r.due_date.slice(0, 10), todayStr)) : 0,
  }));
}

// ─── Blocked Work (roadmap §8) ────────────────────────────────────────────────

/**
 * Blocked activities across the ACTIVE projects the user drives. Ownership is
 * NOT changed — the responsible dept/user is surfaced for visibility only.
 */
export async function getDriverBlockedWork(
  db: D1Database,
  companyId: string,
  userId: string,
): Promise<DriverBlockedWork[]> {
  const result = await db.prepare(
    `SELECT
        p.id AS project_id, p.project_number, p.project_name,
        pt.id AS task_id, pt.task_name, pt.status,
        pt.assigned_user_id AS owner_user_id,
        ${await userNameExpr(db, 'u')} AS owner_name,
        d.department_name AS department,
        pt.description AS reason
      FROM project_tasks pt
      JOIN projects p ON p.id = pt.project_id AND p.company_id = pt.company_id AND p.status = ?
      LEFT JOIN users u ON u.id = pt.assigned_user_id
      LEFT JOIN departments d ON d.id = pt.assigned_department_id
      WHERE pt.company_id = ?
        AND p.project_driver_user_id = ?
        AND pt.is_milestone = 0
        AND pt.status = 'blocked'
      ORDER BY p.project_number ASC
      LIMIT ${MAX_LIST_ROWS}`,
  ).bind(ACTIVE_PROJECT_STATUS, companyId, userId)
    .all<DriverBlockedWork>();

  return (result.results || []).map((r: DriverBlockedWork) => ({
    ...r,
    owner_name: r.owner_name && String(r.owner_name).trim() ? r.owner_name : null,
  }));
}

// ─── Milestones (roadmap §6) ──────────────────────────────────────────────────

/**
 * Upcoming + overdue milestones for the ACTIVE projects the user drives.
 * Milestones are project_tasks with is_milestone = 1 (no duplicate milestone
 * records, roadmap §6). Done milestones are excluded.
 */
export async function getDriverMilestones(
  db: D1Database,
  companyId: string,
  userId: string,
): Promise<DriverMilestone[]> {
  const todayStr = today();
  const result = await db.prepare(
    `SELECT
        p.id AS project_id, p.project_number, p.project_name,
        pt.id AS task_id, pt.task_name AS milestone_name,
        pt.planned_finish AS due_date, pt.status
      FROM project_tasks pt
      JOIN projects p ON p.id = pt.project_id AND p.company_id = pt.company_id AND p.status = ?
      WHERE pt.company_id = ?
        AND p.project_driver_user_id = ?
        AND pt.is_milestone = 1
        AND pt.status NOT IN (${DONE_PLACEHOLDERS})
      ORDER BY pt.planned_finish IS NULL, pt.planned_finish ASC
      LIMIT ${MAX_LIST_ROWS}`,
  ).bind(ACTIVE_PROJECT_STATUS, companyId, userId, ...DONE_TASK_STATUSES)
    .all<Omit<DriverMilestone, 'days_remaining' | 'is_overdue'>>();

  return (result.results || []).map((r: Omit<DriverMilestone, 'days_remaining' | 'is_overdue'>) => {
    const due = r.due_date ? r.due_date.slice(0, 10) : null;
    const daysRemaining = due ? daysDiff(todayStr, due) : null;
    return {
      ...r,
      due_date: due,
      days_remaining: daysRemaining,
      is_overdue: due !== null && due < todayStr,
    };
  });
}

// ─── Risks / Issues (roadmap §9) ──────────────────────────────────────────────

/**
 * Open risks/issues for the ACTIVE projects the user drives, sourced from the
 * canonical risk engine batch summary (no new risk engine, roadmap §9). The
 * per-project active_risks are already ordered by severity by the engine.
 */
export async function getDriverRisks(
  db: D1Database,
  companyId: string,
  userId: string,
): Promise<DriverRisk[]> {
  const rows = await loadDrivenProjectRows(db, companyId, userId, ACTIVE_PROJECT_STATUS, today());
  if (rows.length === 0) return [];
  const projectMeta = new Map(rows.map(r => [r.id, { number: r.project_number, name: r.project_name }]));

  let summary;
  try {
    summary = await getMultiProjectRiskSummary(db, companyId, rows.map(r => r.id));
  } catch {
    return [];
  }
  if (!summary.success || !summary.data) return [];

  const out: DriverRisk[] = [];
  for (const [projectId, s] of Object.entries(summary.data)) {
    const meta = projectMeta.get(projectId);
    if (!meta) continue;
    // primary_risk_drivers carries entity context (id/type/name) + level/source
    // already sorted by severity by the canonical engine (Phase 12D). We do NOT
    // re-derive risk here — this is pure re-presentation (roadmap §9).
    for (const risk of s.primary_risk_drivers || []) {
      if (risk.level === 'none') continue;
      out.push({
        project_id: projectId,
        project_number: meta.number,
        project_name: meta.name,
        entity_type: risk.entity_type,
        entity_id: risk.entity_id,
        risk_level: risk.level,
        risk_source: risk.source,
        risk_reason: risk.reason,
        impact_description: risk.impact_description ?? null,
      });
    }
  }
  // Highest severity first.
  const order: Record<string, number> = { critical: 5, high: 4, medium: 3, low: 2, none: 1 };
  out.sort((a, b) => (order[b.risk_level] || 0) - (order[a.risk_level] || 0));
  return out.slice(0, MAX_LIST_ROWS);
}

// ─── Department / Workstream Visibility (roadmap §11, §21) ────────────────────

/**
 * Department/workstream status for the ACTIVE projects the user drives, using
 * the EXISTING project_team_mappings ownership plus per-department task
 * aggregates. Does NOT replace or change department ownership; departments are
 * dynamic (roadmap §11). This is Driver-scoped execution visibility only — full
 * department analytics are Phase 6 (roadmap §21).
 */
export async function getDriverDepartmentStatus(
  db: D1Database,
  companyId: string,
  userId: string,
): Promise<DriverDepartmentStatus[]> {
  const todayStr = today();
  const result = await db.prepare(
    `SELECT
        p.id AS project_id, p.project_number, p.project_name,
        ptm.department_id,
        d.department_name,
        ptm.primary_owner_id,
        ${await userNameExpr(db, 'u')} AS primary_owner_name,
        COALESCE(ta.total_tasks, 0) AS total_tasks,
        COALESCE(ta.open_tasks, 0) AS open_tasks,
        COALESCE(ta.overdue_tasks, 0) AS overdue_tasks,
        COALESCE(ta.blocked_tasks, 0) AS blocked_tasks
      FROM project_team_mappings ptm
      JOIN projects p ON p.id = ptm.project_id AND p.company_id = ptm.company_id AND p.status = ?
      LEFT JOIN departments d ON d.id = ptm.department_id
      LEFT JOIN users u ON u.id = ptm.primary_owner_id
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
      WHERE ptm.company_id = ? AND p.project_driver_user_id = ?
      ORDER BY p.project_number ASC, d.department_name ASC
      LIMIT ${MAX_LIST_ROWS}`,
  ).bind(
    ACTIVE_PROJECT_STATUS,
    ...OPEN_TASK_STATUSES,
    todayStr,
    ...DONE_TASK_STATUSES,
    companyId,
    userId,
  ).all<Omit<DriverDepartmentStatus, 'status' | 'primary_owner_name'> & { primary_owner_name: string | null }>();

  return (result.results || []).map((r: Omit<DriverDepartmentStatus, 'status' | 'primary_owner_name'> & { primary_owner_name: string | null }) => {
    let status: DriverDepartmentStatus['status'] = 'on_track';
    if (r.blocked_tasks > 0) status = 'blocked';
    else if (r.overdue_tasks > 0) status = 'at_risk';
    return {
      ...r,
      primary_owner_name: r.primary_owner_name && r.primary_owner_name.trim() ? r.primary_owner_name : null,
      status,
    };
  });
}

// ─── Full Composition + Portfolio KPIs (roadmap §16) ──────────────────────────

/**
 * Build the full Project Driver workspace composition for the requesting user.
 * Read-only, company-scoped, driver-scoped. Returns is_project_driver=false with
 * empty widgets when the user drives no active projects (so the caller can hide
 * the whole composition — the workspace stays DYNAMIC, roadmap §3/§17).
 */
export async function getDriverWorkspace(
  db: D1Database,
  companyId: string,
  userId: string,
): Promise<DriverWorkspace> {
  const empty: DriverWorkspace = {
    is_project_driver: false,
    summary: {
      active_projects: 0, at_risk_projects: 0, overdue_projects: 0, blocked_projects: 0,
      upcoming_milestones: 0, overdue_milestones: 0, open_risks: 0, planning_projects: 0,
    },
    projects: [], planning_projects: [], milestones: [],
    overdue_work: [], blocked_work: [], risks: [], department_status: [],
  };

  if (!companyId || !userId) return empty;

  const projects = await getDriverProjects(db, companyId, userId);
  const planningProjects = await getDriverPlanningProjects(db, companyId, userId);

  // No active driver relationship → not a Project Driver. Planning-only presence
  // does NOT flip detection to true (detection is active-scoped, roadmap §2/§15).
  if (projects.length === 0) {
    return { ...empty, planning_projects: planningProjects, summary: { ...empty.summary, planning_projects: planningProjects.length } };
  }

  const [milestones, overdueWork, blockedWork, risks, departmentStatus] = await Promise.all([
    getDriverMilestones(db, companyId, userId),
    getDriverOverdueWork(db, companyId, userId),
    getDriverBlockedWork(db, companyId, userId),
    getDriverRisks(db, companyId, userId),
    getDriverDepartmentStatus(db, companyId, userId),
  ]);

  const atRisk = projects.filter(p => p.health === 'at_risk' || p.health === 'delayed').length;
  const overdueProjects = projects.filter(p => p.overdue_tasks > 0).length;
  const blockedProjects = projects.filter(p => p.blocked_tasks > 0).length;
  const upcomingMilestones = milestones.filter(m => !m.is_overdue).length;
  const overdueMilestones = milestones.filter(m => m.is_overdue).length;

  const summary: DriverPortfolioSummary = {
    active_projects: projects.length,
    at_risk_projects: atRisk,
    overdue_projects: overdueProjects,
    blocked_projects: blockedProjects,
    upcoming_milestones: upcomingMilestones,
    overdue_milestones: overdueMilestones,
    open_risks: risks.length,
    planning_projects: planningProjects.length,
  };

  return {
    is_project_driver: true,
    summary,
    projects,
    planning_projects: planningProjects,
    milestones,
    overdue_work: overdueWork,
    blocked_work: blockedWork,
    risks,
    department_status: departmentStatus,
  };
}
