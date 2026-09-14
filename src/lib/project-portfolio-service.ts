/**
 * Project Lead Portfolio Service — Phase 6 (Portfolio & Oversight Polish)
 * ======================================================================
 *
 * Phase 6 adds PORTFOLIO-LEVEL rollups on top of the Phase 4 per-project
 * "Project Lead" composition. It answers the question a Project Lead asks about
 * their WHOLE book of active work — not one project at a time:
 *
 *   - How many active projects do I lead, and how are they distributed across
 *     health (on-track / at-risk / delayed)?
 *   - What is my aggregate progress and how much overdue / blocked work sits
 *     across the entire portfolio?
 *   - Which milestones are upcoming / overdue / recently completed?
 *   - Which risks (by severity) need my attention right now?
 *   - How is each department/workstream performing ACROSS my projects
 *     (aggregated), not just within one project?
 *   - How does my portfolio roll up by CUSTOMER (Customer → Project → …)?
 *
 * TERMINOLOGY (roadmap §11 / Phase 6 rule):
 *   "Project Lead" is the USER-FACING name for the existing authoritative
 *   Project Driver record. This service therefore reuses the SAME data model
 *   (projects.project_driver_user_id) and the SAME Phase 4 driver-scope helpers.
 *   No project_lead_* column, no second ownership model, no second health/risk
 *   engine. Internal identifiers stay `driver` to match Phases 0–5.
 *
 * AUTHORITY (unchanged — roadmap §1/§9/§15):
 *   The authoritative Project Lead is, and is ONLY,
 *       projects.project_driver_user_id = <current session user>.
 *   It is NEVER derived from access_type, department, title, RFQ Owner, the RFQ
 *   intended driver, project_team_mappings (dept/team owners) or activity
 *   ownership. Being a Project Lead grants NO new access_type / permission tier.
 *
 * REUSE (roadmap §2/§5 — no duplicate business logic):
 *   - getDriverProjects / getDriverMilestones / getDriverRisks /
 *     getDriverDepartmentStatus / getDrivenActiveProjectIds from the Phase 4
 *     project-driver-workspace-service (which themselves reuse the canonical
 *     health engine `calculateProjectHealth` and the canonical risk engine
 *     `getMultiProjectRiskSummary`).
 *   - userNameExpr from the Phase 0 project-driver-service (portable users
 *     schema handling).
 *
 * SECURITY (roadmap §12):
 *   Every query is COMPANY-SCOPED and driver-scoped (only projects the caller
 *   leads). Identity is resolved by the caller from the authenticated session
 *   and passed in — the browser can never supply another user_id. Read-only.
 *   No mutation, no workflow / ownership change.
 */

import {
  ACTIVE_PROJECT_STATUS,
  getDriverProjects,
  getDriverPlanningProjects,
  getDriverMilestones,
  getDriverRisks,
  getDriverOverdueWork,
  getDriverBlockedWork,
  getDriverDepartmentStatus,
  getDrivenActiveProjectIds,
  type DriverProject,
  type DriverMilestone,
  type DriverRisk,
  type DriverOverdueWork,
  type DriverBlockedWork,
  type DriverDepartmentStatus,
} from './project-driver-workspace-service';
import type { ProjectHealth } from './health';

// ─── Constants ────────────────────────────────────────────────────────────────

/** How many days back counts as a "recently completed" milestone (roadmap §4). */
const RECENT_MILESTONE_DAYS = 30;
/** Cap the number of recently-completed milestone rows returned. */
const MAX_RECENT_MILESTONES = 25;

// ─── Types ────────────────────────────────────────────────────────────────────

/** Portfolio-wide KPI summary (roadmap §2). */
export interface PortfolioKpis {
  active_projects: number;
  on_track_projects: number;
  at_risk_projects: number;
  delayed_projects: number;
  /** Progress-weighted-by-task-count average across the active portfolio, 0–100. */
  overall_progress: number;
  overdue_activities: number;
  blocked_activities: number;
  open_risks: number;
  critical_risks: number;
  high_risks: number;
  upcoming_milestones: number;
  overdue_milestones: number;
  planning_projects: number;
  /** Distinct customers represented in the active portfolio. */
  customers: number;
}

/** Portfolio health distribution — the count of projects in each health band. */
export interface PortfolioHealthDistribution {
  on_track: number;
  at_risk: number;
  delayed: number;
  completed: number;
  on_hold: number;
}

/** A recently completed milestone (project_tasks with is_milestone=1, done). */
export interface RecentMilestone {
  project_id: string;
  project_number: string;
  project_name: string;
  task_id: string;
  milestone_name: string;
  completed_date: string | null;
  planned_date: string | null;
  /** True when the milestone completed on or before its planned date. */
  on_time: boolean;
}

/** Milestone performance rollup (roadmap §4). */
export interface MilestonePerformance {
  upcoming: DriverMilestone[];
  overdue: DriverMilestone[];
  recently_completed: RecentMilestone[];
  upcoming_count: number;
  overdue_count: number;
  recently_completed_count: number;
  /** % of recently-completed milestones that finished on time (0–100 or null). */
  on_time_rate: number | null;
}

/** Department/workstream performance AGGREGATED across the whole portfolio. */
export interface DepartmentPerformance {
  department_id: string;
  department_name: string | null;
  /** Number of the lead's active projects that involve this department. */
  project_count: number;
  total_tasks: number;
  open_tasks: number;
  overdue_tasks: number;
  blocked_tasks: number;
  /** Rolled-up traffic-light status across the portfolio for this department. */
  status: 'on_track' | 'at_risk' | 'blocked';
}

/** One project inside a customer rollup (compact — full detail is in projects). */
export interface CustomerRollupProject {
  project_id: string;
  project_number: string;
  project_name: string;
  status: string;
  health: ProjectHealth;
  progress_percentage: number;
  open_risks: number;
  overdue_tasks: number;
  blocked_tasks: number;
  rfq_count: number;
}

/** Customer → Project(s) rollup (roadmap §8). Project-First: Customer→Project→RFQ. */
export interface CustomerRollup {
  customer_id: string | null;
  customer_name: string | null;
  project_count: number;
  rfq_count: number;
  /** Aggregate progress across this customer's projects, task-weighted, 0–100. */
  overall_progress: number;
  at_risk_projects: number;
  delayed_projects: number;
  open_risks: number;
  projects: CustomerRollupProject[];
}

/** The full Project Lead portfolio composition. */
export interface ProjectLeadPortfolio {
  /** True only when the user leads at least one ACTIVE project. */
  is_project_lead: boolean;
  kpis: PortfolioKpis;
  health_distribution: PortfolioHealthDistribution;
  projects: DriverProject[];
  planning_projects: DriverProject[];
  milestone_performance: MilestonePerformance;
  risks: DriverRisk[];
  overdue_work: DriverOverdueWork[];
  blocked_work: DriverBlockedWork[];
  department_performance: DepartmentPerformance[];
  customer_rollups: CustomerRollup[];
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Task-count-weighted average progress across projects (avoids skew from tiny
 * projects dominating a plain mean). Falls back to a simple mean when no project
 * has tasks yet. Bounded 0–100. */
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

// ─── Recently completed milestones (roadmap §4) ───────────────────────────────

/**
 * Recently completed milestones across the ACTIVE projects the user leads.
 * Milestones are project_tasks with is_milestone=1 and a terminal status — the
 * SAME model Phase 4 uses (no separate milestone record, roadmap §4). Bounded to
 * the last RECENT_MILESTONE_DAYS days and MAX_RECENT_MILESTONES rows.
 */
export async function getRecentlyCompletedMilestones(
  db: D1Database,
  companyId: string,
  userId: string,
): Promise<RecentMilestone[]> {
  if (!companyId || !userId) return [];
  const todayStr = today();
  const cutoff = new Date(Date.now() - RECENT_MILESTONE_DAYS * 86400000).toISOString().slice(0, 10);

  const result = await db.prepare(
    `SELECT
        p.id AS project_id, p.project_number, p.project_name,
        pt.id AS task_id, pt.task_name AS milestone_name,
        pt.actual_finish AS completed_date, pt.planned_finish AS planned_date
      FROM project_tasks pt
      JOIN projects p ON p.id = pt.project_id AND p.company_id = pt.company_id AND p.status = ?
      WHERE pt.company_id = ?
        AND p.project_driver_user_id = ?
        AND pt.is_milestone = 1
        AND pt.status = 'completed'
        AND pt.actual_finish IS NOT NULL
        AND substr(pt.actual_finish, 1, 10) >= ?
      ORDER BY pt.actual_finish DESC
      LIMIT ${MAX_RECENT_MILESTONES}`,
  ).bind(ACTIVE_PROJECT_STATUS, companyId, userId, cutoff)
    .all<{ project_id: string; project_number: string; project_name: string; task_id: string; milestone_name: string; completed_date: string | null; planned_date: string | null }>();

  return (result.results || []).map((r) => {
    const done = r.completed_date ? r.completed_date.slice(0, 10) : null;
    const planned = r.planned_date ? r.planned_date.slice(0, 10) : null;
    return {
      project_id: r.project_id,
      project_number: r.project_number,
      project_name: r.project_name,
      task_id: r.task_id,
      milestone_name: r.milestone_name,
      completed_date: done,
      planned_date: planned,
      // On time when there is no planned date (nothing to miss) or completed
      // on/before the planned date.
      on_time: planned === null || (done !== null && done <= planned),
    };
  });
}

// ─── Department / workstream performance (roadmap §6) ─────────────────────────

/**
 * Department/workstream performance AGGREGATED across ALL the active projects
 * the user leads. Reuses the Phase 4 per-project department status (which itself
 * reuses project_team_mappings + per-department task aggregates) and rolls it up
 * to one row per department across the portfolio. The department remains the
 * workstream/grouping; the department Primary/Backup owner is unchanged and the
 * Project Lead is NOT made the owner of any departmental activity (roadmap §6/§9).
 */
export async function getDepartmentPerformance(
  db: D1Database,
  companyId: string,
  userId: string,
): Promise<DepartmentPerformance[]> {
  const perProject = await getDriverDepartmentStatus(db, companyId, userId);
  if (perProject.length === 0) return [];

  const byDept = new Map<string, DepartmentPerformance>();
  for (const row of perProject) {
    const key = row.department_id;
    const existing = byDept.get(key);
    if (existing) {
      existing.project_count += 1;
      existing.total_tasks += row.total_tasks;
      existing.open_tasks += row.open_tasks;
      existing.overdue_tasks += row.overdue_tasks;
      existing.blocked_tasks += row.blocked_tasks;
    } else {
      byDept.set(key, {
        department_id: row.department_id,
        department_name: row.department_name,
        project_count: 1,
        total_tasks: row.total_tasks,
        open_tasks: row.open_tasks,
        overdue_tasks: row.overdue_tasks,
        blocked_tasks: row.blocked_tasks,
        status: 'on_track',
      });
    }
  }

  const out = [...byDept.values()].map((d) => {
    let status: DepartmentPerformance['status'] = 'on_track';
    if (d.blocked_tasks > 0) status = 'blocked';
    else if (d.overdue_tasks > 0) status = 'at_risk';
    return { ...d, status };
  });

  // Worst-first: blocked, then at_risk, then on_track; break ties by overdue.
  const rank: Record<DepartmentPerformance['status'], number> = { blocked: 3, at_risk: 2, on_track: 1 };
  out.sort((a, b) => (rank[b.status] - rank[a.status]) || (b.overdue_tasks - a.overdue_tasks) || (b.total_tasks - a.total_tasks));
  return out;
}

// ─── Customer → Project rollups (roadmap §8) ──────────────────────────────────

/**
 * RFQ counts per project for the given projects (single bounded IN query, no
 * N+1). Company-scoped. Projects with no RFQs simply return 0. The rfqs table
 * links to a project via rfqs.project_id (Project-First; a project can have
 * many RFQs). This is READ-ONLY and does NOT create or infer any RFQ→Project
 * relationship (roadmap §8).
 */
async function getRfqCountsByProject(
  db: D1Database,
  companyId: string,
  projectIds: string[],
): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  if (projectIds.length === 0) return map;
  const placeholders = projectIds.map(() => '?').join(',');
  try {
    const result = await db.prepare(
      `SELECT project_id, COUNT(*) AS rfq_count
         FROM rfqs
        WHERE company_id = ? AND project_id IN (${placeholders})
        GROUP BY project_id`,
    ).bind(companyId, ...projectIds).all<{ project_id: string; rfq_count: number }>();
    for (const r of result.results || []) map.set(r.project_id, r.rfq_count);
  } catch {
    /* rfq rollup is non-fatal — customers still render without RFQ counts */
  }
  return map;
}

/**
 * Build Customer → Project rollups from the (already health/risk-enriched)
 * driver projects. Reuses the DriverProject data (health, progress, risk counts)
 * so there is NO duplicate health/risk calculation (roadmap §2/§5). Projects
 * with no customer are grouped under a single null-customer bucket so nothing is
 * silently dropped. Ordered by risk exposure (delayed+at-risk) then progress.
 */
export async function getCustomerRollups(
  db: D1Database,
  companyId: string,
  userId: string,
  projects: DriverProject[],
  risks: DriverRisk[],
): Promise<CustomerRollup[]> {
  if (projects.length === 0) return [];

  const rfqCounts = await getRfqCountsByProject(db, companyId, projects.map(p => p.project_id));

  // Open-risk counts per project from the already-loaded canonical risks.
  const openRisksByProject = new Map<string, number>();
  for (const r of risks) {
    openRisksByProject.set(r.project_id, (openRisksByProject.get(r.project_id) || 0) + 1);
  }

  const byCustomer = new Map<string, CustomerRollup>();
  for (const p of projects) {
    const key = p.customer_id ?? '__none__';
    const rfqCount = rfqCounts.get(p.project_id) || 0;
    const openRisks = openRisksByProject.get(p.project_id) || 0;

    const proj: CustomerRollupProject = {
      project_id: p.project_id,
      project_number: p.project_number,
      project_name: p.project_name,
      status: p.status,
      health: p.health,
      progress_percentage: p.progress_percentage,
      open_risks: openRisks,
      overdue_tasks: p.overdue_tasks,
      blocked_tasks: p.blocked_tasks,
      rfq_count: rfqCount,
    };

    const existing = byCustomer.get(key);
    if (existing) {
      existing.project_count += 1;
      existing.rfq_count += rfqCount;
      existing.open_risks += openRisks;
      if (p.health === 'at_risk') existing.at_risk_projects += 1;
      if (p.health === 'delayed') existing.delayed_projects += 1;
      existing.projects.push(proj);
    } else {
      byCustomer.set(key, {
        customer_id: p.customer_id,
        customer_name: p.customer_name,
        project_count: 1,
        rfq_count: rfqCount,
        overall_progress: 0, // computed after grouping
        at_risk_projects: p.health === 'at_risk' ? 1 : 0,
        delayed_projects: p.health === 'delayed' ? 1 : 0,
        open_risks: openRisks,
        projects: [proj],
      });
    }
  }

  const out = [...byCustomer.values()].map((c) => ({
    ...c,
    overall_progress: weightedProgress(
      c.projects.map(pr => ({ progress_percentage: pr.progress_percentage, total_tasks: 0 })),
    ),
  }));

  // Re-weight progress using real task counts from the driver projects.
  const taskCountByProject = new Map(projects.map(p => [p.project_id, p.total_tasks]));
  for (const c of out) {
    c.overall_progress = weightedProgress(
      c.projects.map(pr => ({
        progress_percentage: pr.progress_percentage,
        total_tasks: taskCountByProject.get(pr.project_id) || 0,
      })),
    );
  }

  // Highest exposure first: delayed, then at-risk, then open risks, then lower progress.
  out.sort((a, b) =>
    (b.delayed_projects - a.delayed_projects) ||
    (b.at_risk_projects - a.at_risk_projects) ||
    (b.open_risks - a.open_risks) ||
    (a.overall_progress - b.overall_progress),
  );
  return out;
}

// ─── Full portfolio composition ───────────────────────────────────────────────

/**
 * Build the full Project Lead PORTFOLIO composition for the requesting user.
 * Read-only, company-scoped, lead-scoped. Returns is_project_lead=false with
 * empty widgets when the user leads no active projects, so the caller can hide
 * the whole composition (the workspace stays DYNAMIC, roadmap §10).
 *
 * Planning-only presence does NOT flip detection to true (detection is
 * active-scoped, matching Phase 4 §2/§15) — planning projects are surfaced
 * separately for context but never counted as an active portfolio.
 */
export async function getProjectLeadPortfolio(
  db: D1Database,
  companyId: string,
  userId: string,
): Promise<ProjectLeadPortfolio> {
  const empty: ProjectLeadPortfolio = {
    is_project_lead: false,
    kpis: {
      active_projects: 0, on_track_projects: 0, at_risk_projects: 0, delayed_projects: 0,
      overall_progress: 0, overdue_activities: 0, blocked_activities: 0,
      open_risks: 0, critical_risks: 0, high_risks: 0,
      upcoming_milestones: 0, overdue_milestones: 0, planning_projects: 0, customers: 0,
    },
    health_distribution: { on_track: 0, at_risk: 0, delayed: 0, completed: 0, on_hold: 0 },
    projects: [], planning_projects: [],
    milestone_performance: {
      upcoming: [], overdue: [], recently_completed: [],
      upcoming_count: 0, overdue_count: 0, recently_completed_count: 0, on_time_rate: null,
    },
    risks: [], overdue_work: [], blocked_work: [], department_performance: [], customer_rollups: [],
  };

  if (!companyId || !userId) return empty;

  const projects = await getDriverProjects(db, companyId, userId);
  const planningProjects = await getDriverPlanningProjects(db, companyId, userId);

  if (projects.length === 0) {
    return {
      ...empty,
      planning_projects: planningProjects,
      kpis: { ...empty.kpis, planning_projects: planningProjects.length },
    };
  }

  const [
    milestones,
    recentMilestones,
    risks,
    overdueWork,
    blockedWork,
    departmentPerformance,
  ] = await Promise.all([
    getDriverMilestones(db, companyId, userId),
    getRecentlyCompletedMilestones(db, companyId, userId),
    getDriverRisks(db, companyId, userId),
    getDriverOverdueWork(db, companyId, userId),
    getDriverBlockedWork(db, companyId, userId),
    getDepartmentPerformance(db, companyId, userId),
  ]);

  // Customer rollups depend on projects + risks (already loaded) — no extra
  // health/risk computation, only one bounded RFQ-count query inside.
  const customerRollups = await getCustomerRollups(db, companyId, userId, projects, risks);

  // ─── Health distribution (reuses DriverProject.health from the canonical
  //     health engine — no second health model, roadmap §3) ─────────────────
  const health_distribution: PortfolioHealthDistribution = {
    on_track: 0, at_risk: 0, delayed: 0, completed: 0, on_hold: 0,
  };
  for (const p of projects) health_distribution[p.health] += 1;

  // ─── Milestone performance ────────────────────────────────────────────────
  const upcoming = milestones.filter(m => !m.is_overdue);
  const overdue = milestones.filter(m => m.is_overdue);
  const onTimeRecent = recentMilestones.filter(m => m.on_time).length;
  const on_time_rate = recentMilestones.length > 0
    ? Math.round((onTimeRecent / recentMilestones.length) * 100)
    : null;
  const milestone_performance: MilestonePerformance = {
    upcoming, overdue, recently_completed: recentMilestones,
    upcoming_count: upcoming.length,
    overdue_count: overdue.length,
    recently_completed_count: recentMilestones.length,
    on_time_rate,
  };

  // ─── Risk severity counts (from canonical risk levels) ─────────────────────
  const criticalRisks = risks.filter(r => r.risk_level === 'critical').length;
  const highRisks = risks.filter(r => r.risk_level === 'high').length;

  const overdueActivities = projects.reduce((s, p) => s + p.overdue_tasks, 0);
  const blockedActivities = projects.reduce((s, p) => s + p.blocked_tasks, 0);
  const distinctCustomers = new Set(projects.filter(p => p.customer_id).map(p => p.customer_id)).size;

  const kpis: PortfolioKpis = {
    active_projects: projects.length,
    on_track_projects: health_distribution.on_track,
    at_risk_projects: health_distribution.at_risk,
    delayed_projects: health_distribution.delayed,
    overall_progress: weightedProgress(projects),
    overdue_activities: overdueActivities,
    blocked_activities: blockedActivities,
    open_risks: risks.length,
    critical_risks: criticalRisks,
    high_risks: highRisks,
    upcoming_milestones: upcoming.length,
    overdue_milestones: overdue.length,
    planning_projects: planningProjects.length,
    customers: distinctCustomers,
  };

  return {
    is_project_lead: true,
    kpis,
    health_distribution,
    projects,
    planning_projects: planningProjects,
    milestone_performance,
    risks,
    overdue_work: overdueWork,
    blocked_work: blockedWork,
    department_performance: departmentPerformance,
    customer_rollups: customerRollups,
  };
}
