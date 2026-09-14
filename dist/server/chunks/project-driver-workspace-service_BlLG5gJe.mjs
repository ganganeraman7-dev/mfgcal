globalThis.process ??= {};
globalThis.process.env ??= {};
import { t as calculateProjectHealth } from "./health_Dqh8sElR.mjs";
import { i as getMultiProjectRiskSummary } from "./risk-engine_B9mGawsl.mjs";
import { d as userNameExpr } from "./project-driver-service_BA0nMf-S.mjs";
//#region src/lib/project-driver-workspace-service.ts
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
/** The project status that represents an executing project (roadmap §15). */
var ACTIVE_PROJECT_STATUS = "active";
/** Planning-stage status — surfaced separately, never as an active project. */
var PLANNING_PROJECT_STATUS = "planning";
/** Task statuses that count as "open" (not done). */
var OPEN_TASK_STATUSES = [
	"not_started",
	"in_progress",
	"submitted",
	"blocked"
];
/** Task statuses that are terminal (excluded from overdue). */
var DONE_TASK_STATUSES = ["completed", "skipped"];
/** Cap portfolio size to keep the workspace query bounded (roadmap §24). */
var MAX_DRIVER_PROJECTS = 100;
/** Cap the number of upcoming/overdue milestone / work rows returned. */
var MAX_LIST_ROWS = 50;
/** Today (UTC) as YYYY-MM-DD — matches project-status-service conventions. */
function today() {
	return (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
}
function daysDiff(from, to) {
	return Math.round(((/* @__PURE__ */ new Date(to + "T00:00:00Z")).getTime() - (/* @__PURE__ */ new Date(from + "T00:00:00Z")).getTime()) / 864e5);
}
var OPEN_PLACEHOLDERS = OPEN_TASK_STATUSES.map(() => "?").join(",");
var DONE_PLACEHOLDERS = DONE_TASK_STATUSES.map(() => "?").join(",");
/**
* Load the raw project rows for every project the user DRIVES in the given
* status, with per-project task aggregates computed in a single query (no N+1).
* Company-scoped AND driver-scoped.
*/
async function loadDrivenProjectRows(db, companyId, userId, status, todayStr) {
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
	const orderedBinds = [
		...OPEN_TASK_STATUSES,
		todayStr,
		...DONE_TASK_STATUSES,
		companyId,
		userId,
		status
	];
	return (await db.prepare(sql).bind(...orderedBinds).all()).results || [];
}
/**
* Resolve the risk level for a set of projects using the CANONICAL risk engine
* batch summary (no duplicate risk calculation, roadmap §9). Falls back to
* 'none' on any failure so risk enrichment never breaks the workspace.
*/
async function loadRiskLevels(db, companyId, projectIds) {
	const map = /* @__PURE__ */ new Map();
	if (projectIds.length === 0) return map;
	try {
		const summary = await getMultiProjectRiskSummary(db, companyId, projectIds);
		if (summary.success && summary.data) for (const [pid, s] of Object.entries(summary.data)) map.set(pid, s.overall_risk_level);
	} catch {}
	return map;
}
/** Transform a raw row + risk level into a DriverProject (reused health). */
function toDriverProject(row, riskLevel, todayStr) {
	const onTimePercentage = row.total_completed > 0 ? Math.round(row.on_time_completed / row.total_completed * 100) : 100;
	const daysToDeadline = row.deadline ? daysDiff(todayStr, row.deadline) : null;
	const health = calculateProjectHealth(row.status, row.progress_percentage, row.total_tasks, row.overdue_tasks, onTimePercentage, daysToDeadline, riskLevel);
	const daysRemaining = row.deadline && row.deadline >= todayStr ? daysDiff(todayStr, row.deadline) : null;
	const daysOverdue = row.deadline && row.deadline < todayStr && row.status !== "completed" && row.status !== "archived" ? daysDiff(row.deadline, todayStr) : null;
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
		blocked_tasks: row.blocked_tasks
	};
}
/**
* The ACTIVE projects the user drives, each enriched with the REUSED project
* health, progress, overdue/blocked counts and canonical risk level.
*/
async function getDriverProjects(db, companyId, userId) {
	const todayStr = today();
	const rows = await loadDrivenProjectRows(db, companyId, userId, ACTIVE_PROJECT_STATUS, todayStr);
	if (rows.length === 0) return [];
	const riskMap = await loadRiskLevels(db, companyId, rows.map((r) => r.id));
	return rows.map((r) => toDriverProject(r, riskMap.get(r.id) || "none", todayStr));
}
/**
* Planning-stage projects the user drives — surfaced SEPARATELY from active
* execution (roadmap §15). Never mixed into the active portfolio.
*/
async function getDriverPlanningProjects(db, companyId, userId) {
	const todayStr = today();
	const rows = await loadDrivenProjectRows(db, companyId, userId, PLANNING_PROJECT_STATUS, todayStr);
	if (rows.length === 0) return [];
	const riskMap = await loadRiskLevels(db, companyId, rows.map((r) => r.id));
	return rows.map((r) => toDriverProject(r, riskMap.get(r.id) || "none", todayStr));
}
/**
* Overdue activities across the ACTIVE projects the user drives. The activity
* OWNER remains the responsible person — this is oversight only (roadmap §7).
*/
async function getDriverOverdueWork(db, companyId, userId) {
	const todayStr = today();
	const ownerNameExpr = await userNameExpr(db, "u");
	return ((await db.prepare(`SELECT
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
      LIMIT ${MAX_LIST_ROWS}`).bind("active", companyId, userId, todayStr, ...DONE_TASK_STATUSES).all()).results || []).map((r) => ({
		...r,
		owner_name: r.owner_name && r.owner_name.trim() ? r.owner_name : null,
		days_overdue: r.due_date ? Math.max(0, daysDiff(r.due_date.slice(0, 10), todayStr)) : 0
	}));
}
/**
* Blocked activities across the ACTIVE projects the user drives. Ownership is
* NOT changed — the responsible dept/user is surfaced for visibility only.
*/
async function getDriverBlockedWork(db, companyId, userId) {
	return ((await db.prepare(`SELECT
        p.id AS project_id, p.project_number, p.project_name,
        pt.id AS task_id, pt.task_name, pt.status,
        pt.assigned_user_id AS owner_user_id,
        ${await userNameExpr(db, "u")} AS owner_name,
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
      LIMIT ${MAX_LIST_ROWS}`).bind("active", companyId, userId).all()).results || []).map((r) => ({
		...r,
		owner_name: r.owner_name && String(r.owner_name).trim() ? r.owner_name : null
	}));
}
/**
* Upcoming + overdue milestones for the ACTIVE projects the user drives.
* Milestones are project_tasks with is_milestone = 1 (no duplicate milestone
* records, roadmap §6). Done milestones are excluded.
*/
async function getDriverMilestones(db, companyId, userId) {
	const todayStr = today();
	return ((await db.prepare(`SELECT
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
      LIMIT ${MAX_LIST_ROWS}`).bind("active", companyId, userId, ...DONE_TASK_STATUSES).all()).results || []).map((r) => {
		const due = r.due_date ? r.due_date.slice(0, 10) : null;
		const daysRemaining = due ? daysDiff(todayStr, due) : null;
		return {
			...r,
			due_date: due,
			days_remaining: daysRemaining,
			is_overdue: due !== null && due < todayStr
		};
	});
}
/**
* Open risks/issues for the ACTIVE projects the user drives, sourced from the
* canonical risk engine batch summary (no new risk engine, roadmap §9). The
* per-project active_risks are already ordered by severity by the engine.
*/
async function getDriverRisks(db, companyId, userId) {
	const rows = await loadDrivenProjectRows(db, companyId, userId, ACTIVE_PROJECT_STATUS, today());
	if (rows.length === 0) return [];
	const projectMeta = new Map(rows.map((r) => [r.id, {
		number: r.project_number,
		name: r.project_name
	}]));
	let summary;
	try {
		summary = await getMultiProjectRiskSummary(db, companyId, rows.map((r) => r.id));
	} catch {
		return [];
	}
	if (!summary.success || !summary.data) return [];
	const out = [];
	for (const [projectId, s] of Object.entries(summary.data)) {
		const meta = projectMeta.get(projectId);
		if (!meta) continue;
		for (const risk of s.primary_risk_drivers || []) {
			if (risk.level === "none") continue;
			out.push({
				project_id: projectId,
				project_number: meta.number,
				project_name: meta.name,
				entity_type: risk.entity_type,
				entity_id: risk.entity_id,
				risk_level: risk.level,
				risk_source: risk.source,
				risk_reason: risk.reason,
				impact_description: risk.impact_description ?? null
			});
		}
	}
	const order = {
		critical: 5,
		high: 4,
		medium: 3,
		low: 2,
		none: 1
	};
	out.sort((a, b) => (order[b.risk_level] || 0) - (order[a.risk_level] || 0));
	return out.slice(0, MAX_LIST_ROWS);
}
/**
* Department/workstream status for the ACTIVE projects the user drives, using
* the EXISTING project_team_mappings ownership plus per-department task
* aggregates. Does NOT replace or change department ownership; departments are
* dynamic (roadmap §11). This is Driver-scoped execution visibility only — full
* department analytics are Phase 6 (roadmap §21).
*/
async function getDriverDepartmentStatus(db, companyId, userId) {
	const todayStr = today();
	return ((await db.prepare(`SELECT
        p.id AS project_id, p.project_number, p.project_name,
        ptm.department_id,
        d.department_name,
        ptm.primary_owner_id,
        ${await userNameExpr(db, "u")} AS primary_owner_name,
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
      LIMIT ${MAX_LIST_ROWS}`).bind("active", ...OPEN_TASK_STATUSES, todayStr, ...DONE_TASK_STATUSES, companyId, userId).all()).results || []).map((r) => {
		let status = "on_track";
		if (r.blocked_tasks > 0) status = "blocked";
		else if (r.overdue_tasks > 0) status = "at_risk";
		return {
			...r,
			primary_owner_name: r.primary_owner_name && r.primary_owner_name.trim() ? r.primary_owner_name : null,
			status
		};
	});
}
/**
* Build the full Project Driver workspace composition for the requesting user.
* Read-only, company-scoped, driver-scoped. Returns is_project_driver=false with
* empty widgets when the user drives no active projects (so the caller can hide
* the whole composition — the workspace stays DYNAMIC, roadmap §3/§17).
*/
async function getDriverWorkspace(db, companyId, userId) {
	const empty = {
		is_project_driver: false,
		summary: {
			active_projects: 0,
			at_risk_projects: 0,
			overdue_projects: 0,
			blocked_projects: 0,
			upcoming_milestones: 0,
			overdue_milestones: 0,
			open_risks: 0,
			planning_projects: 0
		},
		projects: [],
		planning_projects: [],
		milestones: [],
		overdue_work: [],
		blocked_work: [],
		risks: [],
		department_status: []
	};
	if (!companyId || !userId) return empty;
	const projects = await getDriverProjects(db, companyId, userId);
	const planningProjects = await getDriverPlanningProjects(db, companyId, userId);
	if (projects.length === 0) return {
		...empty,
		planning_projects: planningProjects,
		summary: {
			...empty.summary,
			planning_projects: planningProjects.length
		}
	};
	const [milestones, overdueWork, blockedWork, risks, departmentStatus] = await Promise.all([
		getDriverMilestones(db, companyId, userId),
		getDriverOverdueWork(db, companyId, userId),
		getDriverBlockedWork(db, companyId, userId),
		getDriverRisks(db, companyId, userId),
		getDriverDepartmentStatus(db, companyId, userId)
	]);
	const atRisk = projects.filter((p) => p.health === "at_risk" || p.health === "delayed").length;
	const overdueProjects = projects.filter((p) => p.overdue_tasks > 0).length;
	const blockedProjects = projects.filter((p) => p.blocked_tasks > 0).length;
	const upcomingMilestones = milestones.filter((m) => !m.is_overdue).length;
	const overdueMilestones = milestones.filter((m) => m.is_overdue).length;
	return {
		is_project_driver: true,
		summary: {
			active_projects: projects.length,
			at_risk_projects: atRisk,
			overdue_projects: overdueProjects,
			blocked_projects: blockedProjects,
			upcoming_milestones: upcomingMilestones,
			overdue_milestones: overdueMilestones,
			open_risks: risks.length,
			planning_projects: planningProjects.length
		},
		projects,
		planning_projects: planningProjects,
		milestones,
		overdue_work: overdueWork,
		blocked_work: blockedWork,
		risks,
		department_status: departmentStatus
	};
}
//#endregion
export { getDriverOverdueWork as a, getDriverRisks as c, getDriverMilestones as i, getDriverWorkspace as l, getDriverBlockedWork as n, getDriverPlanningProjects as o, getDriverDepartmentStatus as r, getDriverProjects as s, ACTIVE_PROJECT_STATUS as t };
