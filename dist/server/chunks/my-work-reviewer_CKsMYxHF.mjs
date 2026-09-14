globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { c as canViewCompanyRfqPortfolio, s as canViewAllRfqs, u as getWorkflowRole } from "./rbac_CovylN5n.mjs";
import { n as scopedCount } from "./rfq-scope_DXu-VxRT.mjs";
import { n as getParallelDeptKpis } from "./profile-queries_DEy61it4.mjs";
import { env } from "cloudflare:workers";
//#region src/lib/reviewer-workspace-service.ts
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
/** Technical (PD) KPI profile — surfaces the RFQ preparation/parallel overview. */
var TECHNICAL_ROLES = ["product_development"];
function todayIST() {
	return new Date(Date.now() + 330 * 6e4).toISOString().slice(0, 10);
}
/**
* Whether the user has ANY department-review task assignment. Assignment-driven,
* not role/department based (roadmap §8).
*/
async function hasReviewAssignments(db, userId) {
	if (!userId) return false;
	return !!await db.prepare(`SELECT 1 AS present FROM rfq_department_tasks WHERE assigned_to = ? LIMIT 1`).bind(userId).first().catch(() => null);
}
/**
* Whether the user's KPI profile is the technical (PD) profile: technical role
* with view_all. NOTE: this is ROLE DETECTION only. Whether the company-wide
* Technical RFQ Overview actually RENDERS is additionally gated by
* canViewCompanyRfqPortfolio() in getReviewerWorkspace(), because that overview
* is company-wide portfolio data reserved for BD/Admin/Management. PD keeps its
* operational RFQ access but no company-wide overview.
*/
function isTechnicalUser(user) {
	const role = getWorkflowRole(user);
	return TECHNICAL_ROLES.includes(role) && canViewAllRfqs(role);
}
async function getReviewerTaskKpis(db, user) {
	const today = todayIST();
	const role = getWorkflowRole(user);
	const showAuthorizedCount = !canViewAllRfqs(role) || canViewCompanyRfqPortfolio(role);
	const [assigned, inProgress, completed, overdue, totalAuthorized] = await Promise.all([
		db.prepare(`SELECT COUNT(*) as c FROM rfq_department_tasks WHERE assigned_to = ? AND status = 'assigned'`).bind(user.id).first().catch(() => ({ c: 0 })),
		db.prepare(`SELECT COUNT(*) as c FROM rfq_department_tasks WHERE assigned_to = ? AND status = 'in_progress'`).bind(user.id).first().catch(() => ({ c: 0 })),
		db.prepare(`SELECT COUNT(*) as c FROM rfq_department_tasks WHERE assigned_to = ? AND status = 'completed'`).bind(user.id).first().catch(() => ({ c: 0 })),
		db.prepare(`SELECT COUNT(*) as c FROM rfq_department_tasks WHERE assigned_to = ? AND target_date < ? AND status NOT IN ('completed','rejected')`).bind(user.id, today).first().catch(() => ({ c: 0 })),
		showAuthorizedCount ? scopedCount(db, user, "", [], "reviewer-total-rfqs") : Promise.resolve(null)
	]);
	return {
		assigned: assigned?.c || 0,
		in_progress: inProgress?.c || 0,
		completed: completed?.c || 0,
		overdue: overdue?.c || 0,
		total_authorized_rfqs: totalAuthorized
	};
}
async function getTechnicalRfqKpis(db, user) {
	const today = todayIST();
	const inReview = `AND r.status IN ('reviewing','parallel_review','consolidation')`;
	const [assigned, inPrep, parallelReview, consolidation, dueToday, overdue, dueWeek, completedYear] = await Promise.all([
		scopedCount(db, user, inReview, [], "tech-assigned"),
		scopedCount(db, user, `AND r.status = 'reviewing'`, [], "tech-inPrep"),
		scopedCount(db, user, `AND r.status = 'parallel_review'`, [], "tech-parallel"),
		scopedCount(db, user, `AND r.status = 'consolidation'`, [], "tech-consolidation"),
		scopedCount(db, user, `${inReview} AND r.quote_submission_due_date = ?`, [today], "tech-dueToday"),
		scopedCount(db, user, `${inReview} AND r.quote_submission_due_date < ?`, [today], "tech-overdue"),
		scopedCount(db, user, `${inReview} AND r.quote_submission_due_date > ? AND r.quote_submission_due_date <= date(?, '+7 days')`, [today, today], "tech-dueWeek"),
		scopedCount(db, user, `AND r.status NOT IN ('reviewing','parallel_review','consolidation','new','rfq_received') AND strftime('%Y', r.updated_at) = ? AND r.id IN (SELECT DISTINCT rfq_id FROM rfq_department_tasks WHERE company_id = ?)`, [today.slice(0, 4), user.company_id], "tech-completedYear")
	]);
	return {
		assigned,
		in_preparation: inPrep,
		parallel_review: parallelReview,
		consolidation,
		due_today: dueToday,
		overdue,
		due_this_week: dueWeek,
		completed_year: completedYear
	};
}
/**
* Build the reviewer/department workspace composition. Returns is_reviewer=false
* (empty widgets) when neither the reviewer nor technical sub-section applies, so
* the caller hides the whole composition — keeping the workspace DYNAMIC.
*/
async function getReviewerWorkspace(db, user, templateSteps) {
	const empty = {
		is_reviewer: false,
		show_reviewer: false,
		show_technical: false,
		task_kpis: {
			assigned: 0,
			in_progress: 0,
			completed: 0,
			overdue: 0,
			total_authorized_rfqs: null
		},
		technical_kpis: {
			assigned: 0,
			in_preparation: 0,
			parallel_review: 0,
			consolidation: 0,
			due_today: 0,
			overdue: 0,
			due_this_week: 0,
			completed_year: 0
		},
		dept_status: []
	};
	if (!user.company_id || !user.id) return empty;
	const [hasAssignments, technicalRole] = await Promise.all([hasReviewAssignments(db, user.id), Promise.resolve(isTechnicalUser(user))]);
	const technical = technicalRole && canViewCompanyRfqPortfolio(getWorkflowRole(user));
	if (!hasAssignments && !technical) return empty;
	const [taskKpis, technicalKpis, deptStatus] = await Promise.all([
		hasAssignments ? getReviewerTaskKpis(db, user) : Promise.resolve(empty.task_kpis),
		technical ? getTechnicalRfqKpis(db, user) : Promise.resolve(empty.technical_kpis),
		technical ? getParallelDeptKpis(db, user.company_id, templateSteps).catch(() => []) : Promise.resolve([])
	]);
	return {
		is_reviewer: true,
		show_reviewer: hasAssignments,
		show_technical: technical,
		task_kpis: taskKpis,
		technical_kpis: technicalKpis,
		dept_status: deptStatus
	};
}
//#endregion
//#region src/pages/workspace/api/my-work-reviewer.ts
var my_work_reviewer_exports = /* @__PURE__ */ __exportAll({ GET: () => GET });
var GET = async ({ locals }) => {
	const user = locals.user;
	if (!user) return new Response(JSON.stringify({
		success: false,
		error: {
			code: "UNAUTHORIZED",
			message: "Authentication required. Please log in."
		}
	}), {
		status: 401,
		headers: { "Content-Type": "application/json" }
	});
	if (!user.company_id) return new Response(JSON.stringify({
		success: false,
		error: {
			code: "FORBIDDEN",
			message: "You must belong to a workspace to access this composition."
		}
	}), {
		status: 403,
		headers: { "Content-Type": "application/json" }
	});
	try {
		const workspace = await getReviewerWorkspace(env.DB, user);
		return new Response(JSON.stringify({
			success: true,
			data: workspace,
			generated_at: (/* @__PURE__ */ new Date()).toISOString()
		}), {
			status: 200,
			headers: {
				"Content-Type": "application/json",
				"Cache-Control": "no-store, no-cache, must-revalidate, private"
			}
		});
	} catch (error) {
		const message = error instanceof Error ? error.message : "Unknown failure";
		console.error("[My Work Reviewer API] Composition failure:", message);
		return new Response(JSON.stringify({
			success: false,
			error: {
				code: "COMPOSITION_FAILURE",
				message: "Failed to load your reviewer workspace. Please try again."
			}
		}), {
			status: 500,
			headers: {
				"Content-Type": "application/json",
				"Cache-Control": "no-store"
			}
		});
	}
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/my-work-reviewer@_@ts
var page = () => my_work_reviewer_exports;
//#endregion
export { page };
