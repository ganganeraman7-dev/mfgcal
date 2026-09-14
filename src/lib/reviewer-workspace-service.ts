/**
 * Reviewer / Department Workspace Service — Phase 5 (Dashboard Consolidation)
 * ==========================================================================
 *
 * Consolidates the hardcoded DeptReviewerDashboard AND the technical (PD)
 * department-review widgets of PdDashboard into the generic "My Work" workspace
 * as an ADDITIVE composition. No new dashboard page, no new access_type, no new
 * permission tier.
 *
 * COMPOSITION IS DRIVEN BY RESPONSIBILITY, NOT A HARDCODED DEPARTMENT
 * (roadmap §5/§8/§9):
 *   - The REVIEWER sub-section (assigned/in-progress/completed/overdue review
 *     tasks) is driven purely by ACTUAL ASSIGNMENTS:
 *         rfq_department_tasks.assigned_to = <current user>
 *     It appears for ANY user who has department review task assignments —
 *     manufacturing_engineering, tool_engineering, material, sourcing, a dynamic
 *     department, or even a product_development user who happens to be assigned a
 *     review task. It NEVER hardcodes `department == 'engineering'`.
 *   - The TECHNICAL sub-section (RFQ preparation/parallel/consolidation counts +
 *     the parallel department-review status overview) appears for users whose
 *     KPI profile is technical (product_development) and who can view all RFQs.
 *     A Product Development user may be an executor, a reviewer, a driver, or
 *     none — this composition never assumes PD == Project Driver (roadmap §5).
 *
 * PERMISSION MODEL (roadmap §16 — unchanged):
 *   - Reviewer KPIs count ONLY the user's own assigned tasks (assigned_to = ?),
 *     identical to the legacy DeptReviewerDashboard.
 *   - "Total authorized RFQs" and all technical RFQ counts use the canonical
 *     getAuthorizedRfqScope, so a restricted department user only ever sees
 *     their authorized RFQ universe — never company-wide data.
 *   - The parallel department-status overview is company-scoped and reused from
 *     the existing template-driven getParallelDeptKpis (already company-scoped);
 *     it is only surfaced to technical users who can view all RFQs.
 *
 * READ-ONLY. No mutation, no workflow changes, no ownership changes.
 */

import {
  scopedCount,
  type RfqScopeUser,
} from './rfq-scope';
import { canViewAllRfqs, canViewCompanyRfqPortfolio, getWorkflowRole } from './rbac';
import { getParallelDeptKpis } from './kpi/profile-queries';
import type { TemplateStep } from './workflow/template-service';

// ─── Constants ────────────────────────────────────────────────────────────────

/** Technical (PD) KPI profile — surfaces the RFQ preparation/parallel overview. */
const TECHNICAL_ROLES = ['product_development'];

// ─── Types ────────────────────────────────────────────────────────────────────

/** Personal department-review task KPIs (assignment-driven). */
export interface ReviewerTaskKpis {
  assigned: number;
  in_progress: number;
  completed: number;
  overdue: number;
  /**
   * The RFQ count the user is authorized to see. For RESTRICTED reviewers
   * (view_assigned) this is their own assigned/created RFQs — a legitimate
   * personal figure. For view_all roles it would resolve to the COMPANY-WIDE
   * total, which is portfolio data: it is therefore SUPPRESSED (null) unless the
   * user is authorized for the company RFQ portfolio (BD/Admin/Management). This
   * prevents PD/Pricing from seeing a company-wide RFQ total under a personal
   * "My RFQs" label. null ⇒ the UI must not render the card.
   */
  total_authorized_rfqs: number | null;
}

/** Technical (PD) RFQ status KPIs across the authorized scope. */
export interface TechnicalRfqKpis {
  assigned: number;       // reviewing + parallel_review + consolidation
  in_preparation: number; // reviewing
  parallel_review: number;
  consolidation: number;
  due_today: number;
  overdue: number;
  due_this_week: number;
  completed_year: number;
}

/** One parallel department-review status row (reused, template-driven). */
export interface ReviewerDeptStatus {
  label: string;
  code: string;
  count: number;
}

export interface ReviewerWorkspace {
  /** True when EITHER the reviewer OR technical sub-section applies. */
  is_reviewer: boolean;
  /** Whether the personal review-task sub-section applies (has assignments). */
  show_reviewer: boolean;
  /** Whether the technical RFQ overview sub-section applies (PD, view_all). */
  show_technical: boolean;
  task_kpis: ReviewerTaskKpis;
  technical_kpis: TechnicalRfqKpis;
  dept_status: ReviewerDeptStatus[];
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function todayIST(): string {
  const now = new Date(Date.now() + (5 * 60 + 30) * 60000);
  return now.toISOString().slice(0, 10);
}

// ─── Detection (roadmap §5/§8) ────────────────────────────────────────────────

/**
 * Whether the user has ANY department-review task assignment. Assignment-driven,
 * not role/department based (roadmap §8).
 */
export async function hasReviewAssignments(
  db: D1Database,
  userId: string,
): Promise<boolean> {
  if (!userId) return false;
  const row = await db.prepare(
    `SELECT 1 AS present FROM rfq_department_tasks WHERE assigned_to = ? LIMIT 1`,
  ).bind(userId).first<{ present: number }>().catch(() => null);
  return !!row;
}

/**
 * Whether the user's KPI profile is the technical (PD) profile: technical role
 * with view_all. NOTE: this is ROLE DETECTION only. Whether the company-wide
 * Technical RFQ Overview actually RENDERS is additionally gated by
 * canViewCompanyRfqPortfolio() in getReviewerWorkspace(), because that overview
 * is company-wide portfolio data reserved for BD/Admin/Management. PD keeps its
 * operational RFQ access but no company-wide overview.
 */
export function isTechnicalUser(user: RfqScopeUser): boolean {
  const role = getWorkflowRole(user);
  return TECHNICAL_ROLES.includes(role) && canViewAllRfqs(role);
}

// ─── Reviewer Task KPIs (assignment-driven — DeptReviewer parity) ─────────────

export async function getReviewerTaskKpis(
  db: D1Database,
  user: RfqScopeUser,
): Promise<ReviewerTaskKpis> {
  const today = todayIST();
  const role = getWorkflowRole(user);
  // The authorized-RFQ count is company-wide for view_all roles. Only compute &
  // expose it when it is either (a) a legitimately personal figure — i.e. a
  // restricted view_assigned reviewer whose scope is their own assigned/created
  // RFQs — or (b) the user is authorized for the company RFQ portfolio
  // (BD/Admin/Management). For view_all-but-not-portfolio roles (PD, Pricing) it
  // is a company-wide total and MUST be suppressed (null) so the UI never shows
  // it under a personal "My RFQs" label.
  const showAuthorizedCount = !canViewAllRfqs(role) || canViewCompanyRfqPortfolio(role);

  const [assigned, inProgress, completed, overdue, totalAuthorized] = await Promise.all([
    db.prepare(`SELECT COUNT(*) as c FROM rfq_department_tasks WHERE assigned_to = ? AND status = 'assigned'`).bind(user.id).first<{ c: number }>().catch(() => ({ c: 0 })),
    db.prepare(`SELECT COUNT(*) as c FROM rfq_department_tasks WHERE assigned_to = ? AND status = 'in_progress'`).bind(user.id).first<{ c: number }>().catch(() => ({ c: 0 })),
    db.prepare(`SELECT COUNT(*) as c FROM rfq_department_tasks WHERE assigned_to = ? AND status = 'completed'`).bind(user.id).first<{ c: number }>().catch(() => ({ c: 0 })),
    db.prepare(`SELECT COUNT(*) as c FROM rfq_department_tasks WHERE assigned_to = ? AND target_date < ? AND status NOT IN ('completed','rejected')`).bind(user.id, today).first<{ c: number }>().catch(() => ({ c: 0 })),
    showAuthorizedCount ? scopedCount(db, user, '', [], 'reviewer-total-rfqs') : Promise.resolve(null),
  ]);
  return {
    assigned: assigned?.c || 0,
    in_progress: inProgress?.c || 0,
    completed: completed?.c || 0,
    overdue: overdue?.c || 0,
    total_authorized_rfqs: totalAuthorized,
  };
}

// ─── Technical RFQ KPIs (PD parity, authorized-scope) ─────────────────────────

export async function getTechnicalRfqKpis(
  db: D1Database,
  user: RfqScopeUser,
): Promise<TechnicalRfqKpis> {
  const today = todayIST();
  const inReview = `AND r.status IN ('reviewing','parallel_review','consolidation')`;

  const [assigned, inPrep, parallelReview, consolidation, dueToday, overdue, dueWeek, completedYear] = await Promise.all([
    scopedCount(db, user, inReview, [], 'tech-assigned'),
    scopedCount(db, user, `AND r.status = 'reviewing'`, [], 'tech-inPrep'),
    scopedCount(db, user, `AND r.status = 'parallel_review'`, [], 'tech-parallel'),
    scopedCount(db, user, `AND r.status = 'consolidation'`, [], 'tech-consolidation'),
    scopedCount(db, user, `${inReview} AND r.quote_submission_due_date = ?`, [today], 'tech-dueToday'),
    scopedCount(db, user, `${inReview} AND r.quote_submission_due_date < ?`, [today], 'tech-overdue'),
    scopedCount(db, user, `${inReview} AND r.quote_submission_due_date > ? AND r.quote_submission_due_date <= date(?, '+7 days')`, [today, today], 'tech-dueWeek'),
    scopedCount(db, user, `AND r.status NOT IN ('reviewing','parallel_review','consolidation','new','rfq_received') AND strftime('%Y', r.updated_at) = ? AND r.id IN (SELECT DISTINCT rfq_id FROM rfq_department_tasks WHERE company_id = ?)`, [today.slice(0, 4), user.company_id], 'tech-completedYear'),
  ]);

  return {
    assigned,
    in_preparation: inPrep,
    parallel_review: parallelReview,
    consolidation,
    due_today: dueToday,
    overdue,
    due_this_week: dueWeek,
    completed_year: completedYear,
  };
}

// ─── Full Composition ─────────────────────────────────────────────────────────

/**
 * Build the reviewer/department workspace composition. Returns is_reviewer=false
 * (empty widgets) when neither the reviewer nor technical sub-section applies, so
 * the caller hides the whole composition — keeping the workspace DYNAMIC.
 */
export async function getReviewerWorkspace(
  db: D1Database,
  user: RfqScopeUser,
  templateSteps?: TemplateStep[],
): Promise<ReviewerWorkspace> {
  const empty: ReviewerWorkspace = {
    is_reviewer: false,
    show_reviewer: false,
    show_technical: false,
    task_kpis: { assigned: 0, in_progress: 0, completed: 0, overdue: 0, total_authorized_rfqs: null },
    technical_kpis: { assigned: 0, in_preparation: 0, parallel_review: 0, consolidation: 0, due_today: 0, overdue: 0, due_this_week: 0, completed_year: 0 },
    dept_status: [],
  };

  if (!user.company_id || !user.id) return empty;

  const [hasAssignments, technicalRole] = await Promise.all([
    hasReviewAssignments(db, user.id),
    Promise.resolve(isTechnicalUser(user)),
  ]);

  // The Technical RFQ Overview and the parallel Department Review Status are
  // COMPANY-WIDE aggregate views. Per the business rule, company-wide RFQ
  // portfolio/overview data is visible ONLY to portfolio-authorized roles
  // (BD/Admin/Management). A Product Development user is a technical role and
  // retains full operational access to the RFQs routed to them, but must NOT see
  // company-wide RFQ overview/totals in My Work. So the technical sub-section is
  // gated by BOTH being a technical role AND portfolio authorization.
  const technical = technicalRole && canViewCompanyRfqPortfolio(getWorkflowRole(user));

  if (!hasAssignments && !technical) return empty;

  const [taskKpis, technicalKpis, deptStatus] = await Promise.all([
    hasAssignments ? getReviewerTaskKpis(db, user) : Promise.resolve(empty.task_kpis),
    technical ? getTechnicalRfqKpis(db, user) : Promise.resolve(empty.technical_kpis),
    technical ? getParallelDeptKpis(db, user.company_id, templateSteps).catch(() => []) : Promise.resolve([]),
  ]);

  return {
    is_reviewer: true,
    show_reviewer: hasAssignments,
    show_technical: technical,
    task_kpis: taskKpis,
    technical_kpis: technicalKpis,
    dept_status: deptStatus,
  };
}
