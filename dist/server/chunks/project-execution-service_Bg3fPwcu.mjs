globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as getMilestoneReadinessSummary } from "./milestone-readiness-integration-service_BO81WpWs.mjs";
import { a as getProjectRiskSummary } from "./risk-engine_B9mGawsl.mjs";
//#region src/lib/project-instance/project-execution-service.ts
/**
* Calculate KPI Summary for a project.
* Pure calculation from task data — no hardcoded logic.
*/
async function calculateProjectKpis(db, companyId, projectId) {
	const project = await db.prepare(`SELECT * FROM projects WHERE id = ? AND company_id = ?`).bind(projectId, companyId).first();
	if (!project) return {
		success: false,
		error: "Project not found"
	};
	const tasks = (await db.prepare(`SELECT id, status, planned_start, planned_finish, actual_start, actual_finish, is_critical
     FROM project_tasks WHERE project_id = ? AND company_id = ?`).bind(projectId, companyId).all()).results || [];
	const total = tasks.length;
	const completed = tasks.filter((t) => t.status === "completed").length;
	const inProgress = tasks.filter((t) => t.status === "in_progress").length;
	const notStarted = tasks.filter((t) => t.status === "not_started").length;
	const blocked = tasks.filter((t) => t.status === "blocked").length;
	const skipped = tasks.filter((t) => t.status === "skipped").length;
	const criticalCount = tasks.filter((t) => t.is_critical === 1).length;
	const completedTasks = tasks.filter((t) => t.status === "completed" && t.actual_finish && t.planned_finish);
	const onTimeTasks = completedTasks.filter((t) => t.actual_finish <= t.planned_finish);
	const onTimePercentage = completedTasks.length > 0 ? Math.round(onTimeTasks.length / completedTasks.length * 100) : 100;
	const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
	const overdueTasks = tasks.filter((t) => t.planned_finish && t.planned_finish < today && t.status !== "completed" && t.status !== "skipped").length;
	const progressPercentage = total > 0 ? Math.round(completed / total * 100) : 0;
	let daysToDeadline = null;
	if (project.deadline) {
		const deadlineDate = new Date(project.deadline);
		const todayDate = new Date(today);
		daysToDeadline = Math.round((deadlineDate.getTime() - todayDate.getTime()) / 864e5);
	}
	return {
		success: true,
		data: {
			health: calculateHealth(project, overdueTasks, total, daysToDeadline, onTimePercentage),
			progress_percentage: progressPercentage,
			total_tasks: total,
			completed_tasks: completed,
			in_progress_tasks: inProgress,
			not_started_tasks: notStarted,
			blocked_tasks: blocked,
			skipped_tasks: skipped,
			on_time_percentage: onTimePercentage,
			overdue_tasks: overdueTasks,
			critical_path_tasks: criticalCount,
			days_to_deadline: daysToDeadline
		}
	};
}
/**
* Determine project health from multiple signals.
* No hardcoded thresholds per industry — uses proportional logic.
*
* Phase 12E: Incorporates risk_level from canonical risk engine when available.
* If the risk engine reports 'high' or 'critical' risk but the heuristic says 'on_track',
* the risk engine's assessment takes precedence (escalation only — never downgrades).
*/
function calculateHealth(project, overdueTasks, totalTasks, daysToDeadline, onTimePercentage, riskLevel) {
	if (project.status === "completed" || project.status === "archived") return "completed";
	if (project.status === "on_hold") return "on_hold";
	if (project.status === "cancelled") return "on_hold";
	if (totalTasks === 0) return "on_track";
	const overdueRatio = overdueTasks / totalTasks;
	let health = "on_track";
	if (overdueRatio > .2 || onTimePercentage < 50) health = "delayed";
	else if (overdueTasks > 0) health = "at_risk";
	else if (daysToDeadline !== null && daysToDeadline <= 3 && project.progress_percentage < 100) health = "at_risk";
	else if (onTimePercentage < 75) health = "at_risk";
	if (riskLevel && (riskLevel === "high" || riskLevel === "critical")) {
		if (health === "on_track") health = "at_risk";
		else if (health === "at_risk" && riskLevel === "critical") health = "delayed";
	}
	return health;
}
/**
* Calculate schedule variance for a project.
* Compares planned vs actual dates for tasks.
*/
async function calculateScheduleVariance(db, companyId, projectId) {
	const project = await db.prepare(`SELECT * FROM projects WHERE id = ? AND company_id = ?`).bind(projectId, companyId).first();
	if (!project) return {
		success: false,
		error: "Project not found"
	};
	const tasks = (await db.prepare(`SELECT status, planned_start, planned_finish, actual_start, actual_finish
     FROM project_tasks WHERE project_id = ? AND company_id = ?
     ORDER BY sequence_no ASC`).bind(projectId, companyId).all()).results || [];
	const actualStarts = tasks.map((t) => t.actual_start).filter((d) => !!d).sort();
	const actualStart = actualStarts.length > 0 ? actualStarts[0] : null;
	tasks.filter((t) => t.status === "completed").map((t) => t.actual_finish).filter((d) => !!d).sort().reverse();
	let estimatedEnd;
	if (project.status === "completed" && project.actual_end_date) estimatedEnd = project.actual_end_date;
	else {
		const uncompletedFinishes = tasks.filter((t) => t.status !== "completed" && t.status !== "skipped" && t.planned_finish).map((t) => t.planned_finish).sort().reverse();
		const completedFinishes = tasks.filter((t) => t.status === "completed" && t.actual_finish).map((t) => t.actual_finish).sort().reverse();
		const latestUncompleted = uncompletedFinishes.length > 0 ? uncompletedFinishes[0] : null;
		const latestCompleted = completedFinishes.length > 0 ? completedFinishes[0] : null;
		if (latestUncompleted && latestCompleted) estimatedEnd = latestUncompleted > latestCompleted ? latestUncompleted : latestCompleted;
		else estimatedEnd = latestUncompleted || latestCompleted || project.planned_end_date;
	}
	let startVarianceDays = null;
	if (project.planned_start_date && actualStart) {
		const planned = new Date(project.planned_start_date);
		const actual = new Date(actualStart);
		startVarianceDays = Math.round((planned.getTime() - actual.getTime()) / 864e5);
	}
	let endVarianceDays = null;
	if (project.planned_end_date && estimatedEnd) {
		const planned = new Date(project.planned_end_date);
		const estimated = new Date(estimatedEnd);
		endVarianceDays = Math.round((planned.getTime() - estimated.getTime()) / 864e5);
	}
	let plannedDurationDays = null;
	if (project.planned_start_date && project.planned_end_date) {
		const start = new Date(project.planned_start_date);
		const end = new Date(project.planned_end_date);
		plannedDurationDays = Math.round((end.getTime() - start.getTime()) / 864e5);
	}
	let totalDelay = 0;
	let delayCount = 0;
	let tasksEarly = 0;
	let tasksOnTime = 0;
	let tasksLate = 0;
	for (const task of tasks) if (task.status === "completed" && task.actual_finish && task.planned_finish) {
		const planned = new Date(task.planned_finish);
		const actual = new Date(task.actual_finish);
		const diffDays = Math.round((actual.getTime() - planned.getTime()) / 864e5);
		totalDelay += diffDays;
		delayCount++;
		if (diffDays < 0) tasksEarly++;
		else if (diffDays === 0) tasksOnTime++;
		else tasksLate++;
	}
	const averageTaskDelayDays = delayCount > 0 ? Math.round(totalDelay / delayCount * 10) / 10 : 0;
	return {
		success: true,
		data: {
			planned_start: project.planned_start_date,
			planned_end: project.planned_end_date,
			actual_start: actualStart,
			estimated_end: estimatedEnd,
			deadline: project.deadline,
			start_variance_days: startVarianceDays,
			end_variance_days: endVarianceDays,
			planned_duration_days: plannedDurationDays,
			average_task_delay_days: averageTaskDelayDays,
			tasks_early: tasksEarly,
			tasks_on_time: tasksOnTime,
			tasks_late: tasksLate
		}
	};
}
/**
* Calculate detailed progress summary with department progress breakdown.
* Groups activities by assigned_department_id (FK-based) for accurate grouping.
* Departments are derived dynamically from actual project activities — no hardcoding.
*/
async function calculateProgressSummary(db, companyId, projectId) {
	const tasks = (await db.prepare(`SELECT status, actual_finish, updated_at
     FROM project_tasks WHERE project_id = ? AND company_id = ?
     ORDER BY sequence_no ASC`).bind(projectId, companyId).all()).results || [];
	const total = tasks.length;
	const completed = tasks.filter((t) => t.status === "completed").length;
	const statusBreakdown = {
		not_started: tasks.filter((t) => t.status === "not_started").length,
		in_progress: tasks.filter((t) => t.status === "in_progress").length,
		completed,
		skipped: tasks.filter((t) => t.status === "skipped").length,
		blocked: tasks.filter((t) => t.status === "blocked").length
	};
	const departmentProgress = ((await db.prepare(`
    SELECT
      COALESCE(assigned_department_id, '__unassigned__') AS department_id,
      COALESCE(assigned_department, 'Unassigned') AS department_name,
      COUNT(*) AS total,
      SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed
    FROM project_tasks
    WHERE project_id = ? AND company_id = ?
    GROUP BY assigned_department_id, assigned_department
    ORDER BY total DESC
  `).bind(projectId, companyId).all()).results || []).map((row) => ({
		department_id: row.department_id,
		department_name: row.department_name,
		total: row.total || 0,
		completed: row.completed || 0,
		percentage: row.total > 0 ? Math.round(row.completed / row.total * 100) : 0
	}));
	const sortedByUpdate = [...tasks].sort((a, b) => (b.updated_at || "").localeCompare(a.updated_at || ""));
	const lastActivity = sortedByUpdate.length > 0 ? sortedByUpdate[0].updated_at : null;
	const completedTasks = tasks.filter((t) => t.status === "completed" && t.actual_finish);
	const sortedByCompletion = completedTasks.sort((a, b) => (b.actual_finish || "").localeCompare(a.actual_finish || ""));
	const lastCompletion = sortedByCompletion.length > 0 ? sortedByCompletion[0].actual_finish : null;
	const sevenDaysAgo = /* @__PURE__ */ new Date();
	sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
	const sevenDaysAgoStr = sevenDaysAgo.toISOString().slice(0, 10);
	const completedLast7Days = completedTasks.filter((t) => t.actual_finish && t.actual_finish >= sevenDaysAgoStr).length;
	return {
		success: true,
		data: {
			overall_percentage: total > 0 ? Math.round(completed / total * 100) : 0,
			status_breakdown: statusBreakdown,
			department_progress: departmentProgress,
			last_activity: lastActivity,
			last_completion: lastCompletion,
			completed_last_7_days: completedLast7Days
		}
	};
}
/**
* Get milestone overview for a project.
*/
async function getMilestoneOverview(db, companyId, projectId) {
	const milestones = (await db.prepare(`SELECT pm.id, pm.task_id, pm.milestone_name, pm.planned_date, pm.actual_date, pm.status, pm.is_critical
     FROM project_milestones pm
     WHERE pm.project_id = ? AND pm.company_id = ?
     ORDER BY pm.planned_date ASC, pm.milestone_name ASC`).bind(projectId, companyId).all()).results || [];
	const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
	const items = milestones.map((m) => {
		const isOverdue = m.status === "pending" && m.planned_date !== null && m.planned_date < today;
		let daysVariance = null;
		if (m.planned_date && m.actual_date) {
			const planned = new Date(m.planned_date);
			const actual = new Date(m.actual_date);
			daysVariance = Math.round((actual.getTime() - planned.getTime()) / 864e5);
		} else if (isOverdue && m.planned_date) {
			const planned = new Date(m.planned_date);
			const todayDate = new Date(today);
			daysVariance = Math.round((todayDate.getTime() - planned.getTime()) / 864e5);
		}
		return {
			id: m.id,
			task_id: m.task_id,
			milestone_name: m.milestone_name,
			planned_date: m.planned_date,
			actual_date: m.actual_date,
			status: m.status,
			is_critical: m.is_critical === 1,
			is_overdue: isOverdue,
			days_variance: daysVariance
		};
	});
	const reached = items.filter((m) => m.status === "reached").length;
	const pending = items.filter((m) => m.status === "pending").length;
	const missed = items.filter((m) => m.status === "missed").length;
	const skipped = items.filter((m) => m.status === "skipped").length;
	const nextMilestone = items.find((m) => m.status === "pending" && m.planned_date && m.planned_date >= today) || items.find((m) => m.status === "pending") || null;
	return {
		success: true,
		data: {
			total: items.length,
			reached,
			pending,
			missed,
			skipped,
			next_milestone: nextMilestone,
			milestones: items
		}
	};
}
/**
* Get complete project detail with all Phase 7.1 data.
* This is the primary function consumed by the Project Detail page.
*
* Phase 10.6 OPTIMIZATION: Delegates to getProjectDetailOptimized which
* loads project + tasks ONCE and passes to all calculation functions,
* eliminating redundant queries. Backward-compatible API.
*/
async function getProjectDetail(db, companyId, projectId) {
	return getProjectDetailOptimized(db, companyId, projectId);
}
/**
* Phase 10.6: Optimized Project Detail — Single-Load Architecture.
*
* BEFORE (Phase 7.1): ~12 queries inside getProjectDetail
*   - projects loaded 3x (Q1, Q6, Q8)
*   - project_tasks loaded 4x (Q7, Q9, Q10, Q11)
*   - template/calendar/customer/rfq sequential
*
* AFTER (Phase 10.6): ~5 queries total
*   - projects loaded 1x
*   - project_tasks loaded 1x (all columns needed by all consumers)
*   - template/calendar/customer/rfq batched in parallel
*   - milestones in the same parallel batch
*   - KPIs/variance/progress computed from in-memory task array
*
* Backward compatibility: Returns identical ProjectDetailData.
*/
async function getProjectDetailOptimized(db, companyId, projectId) {
	const project = await db.prepare(`SELECT * FROM projects WHERE id = ? AND company_id = ?`).bind(projectId, companyId).first();
	if (!project) return {
		success: false,
		error: "Project not found"
	};
	const batchStatements = [];
	batchStatements.push(db.prepare(`SELECT id, status, planned_start, planned_finish, actual_start, actual_finish,
              is_critical, assigned_department_id, assigned_department, updated_at, sequence_no
       FROM project_tasks WHERE project_id = ? AND company_id = ?
       ORDER BY sequence_no ASC`).bind(projectId, companyId));
	batchStatements.push(db.prepare(`SELECT id, task_id, milestone_name, planned_date, actual_date, status, is_critical
       FROM project_milestones WHERE project_id = ? AND company_id = ?
       ORDER BY planned_date ASC, milestone_name ASC`).bind(projectId, companyId));
	if (project.source_template_id) batchStatements.push(db.prepare(`SELECT template_name FROM project_templates WHERE id = ?`).bind(project.source_template_id));
	else batchStatements.push(db.prepare(`SELECT NULL as template_name WHERE 0`));
	batchStatements.push(db.prepare(`SELECT calendar_name FROM calendar_master WHERE id = ?`).bind(project.calendar_id));
	if (project.customer_id) batchStatements.push(db.prepare(`SELECT id, company_name FROM customers WHERE id = ?`).bind(project.customer_id));
	else batchStatements.push(db.prepare(`SELECT NULL as id, NULL as company_name WHERE 0`));
	batchStatements.push(db.prepare(`SELECT id, rfq_number, part_name, status, priority, estimated_value, currency_code, created_at, won_at
       FROM rfqs WHERE project_id = ? AND company_id = ?
       ORDER BY created_at DESC`).bind(projectId, companyId));
	batchStatements.push(db.prepare(`
      SELECT
        COALESCE(assigned_department_id, '__unassigned__') AS department_id,
        COALESCE(assigned_department, 'Unassigned') AS department_name,
        COUNT(*) AS total,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed
      FROM project_tasks
      WHERE project_id = ? AND company_id = ?
      GROUP BY assigned_department_id, assigned_department
      ORDER BY total DESC
    `).bind(projectId, companyId));
	const batchResults = await db.batch(batchStatements);
	const tasks = batchResults[0].results || [];
	const milestoneRows = batchResults[1].results || [];
	const templateRow = batchResults[2].results?.[0];
	const calendarRow = batchResults[3].results?.[0];
	const customerRow = batchResults[4].results?.[0];
	const rfqRows = batchResults[5].results || [];
	const deptRows = batchResults[6].results || [];
	const templateName = templateRow?.template_name || null;
	const calendarName = calendarRow?.calendar_name || null;
	const customer = customerRow?.id ? {
		id: customerRow.id,
		company_name: customerRow.company_name
	} : null;
	const rfqs = rfqRows;
	const kpi = calculateProjectKpisFromTasks(project, tasks);
	const scheduleVariance = calculateScheduleVarianceFromTasks(project, tasks);
	const progress = calculateProgressSummaryFromTasks(tasks, deptRows);
	const milestones = computeMilestoneOverview(milestoneRows);
	let riskSummary = null;
	let readinessSummary = null;
	try {
		const [riskResult, readinessResult] = await Promise.all([getProjectRiskSummary(db, companyId, projectId), getMilestoneReadinessSummary(db, companyId, projectId)]);
		if (riskResult.success && riskResult.data) {
			riskSummary = riskResult.data;
			kpi.risk_level = riskSummary.overall_risk_level;
			kpi.active_risk_count = riskSummary.total_active_risks;
			kpi.health = calculateHealth(project, kpi.overdue_tasks, kpi.total_tasks, kpi.days_to_deadline, kpi.on_time_percentage, riskSummary.overall_risk_level);
		}
		if (readinessResult.success && readinessResult.data) readinessSummary = readinessResult.data;
	} catch {}
	return {
		success: true,
		data: {
			project,
			template_name: templateName,
			calendar_name: calendarName,
			customer,
			rfqs,
			kpi,
			schedule_variance: scheduleVariance,
			progress,
			milestones,
			risk_summary: riskSummary,
			readiness_summary: readinessSummary
		}
	};
}
/**
* Calculate KPIs from pre-loaded task array. No database access.
* Produces identical output to calculateProjectKpis().
*/
function calculateProjectKpisFromTasks(project, tasks) {
	const total = tasks.length;
	const completed = tasks.filter((t) => t.status === "completed").length;
	const inProgress = tasks.filter((t) => t.status === "in_progress").length;
	const notStarted = tasks.filter((t) => t.status === "not_started").length;
	const blocked = tasks.filter((t) => t.status === "blocked").length;
	const skipped = tasks.filter((t) => t.status === "skipped").length;
	const criticalCount = tasks.filter((t) => t.is_critical === 1).length;
	const completedTasks = tasks.filter((t) => t.status === "completed" && t.actual_finish && t.planned_finish);
	const onTimeTasks = completedTasks.filter((t) => t.actual_finish <= t.planned_finish);
	const onTimePercentage = completedTasks.length > 0 ? Math.round(onTimeTasks.length / completedTasks.length * 100) : 100;
	const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
	const overdueTasks = tasks.filter((t) => t.planned_finish && t.planned_finish < today && t.status !== "completed" && t.status !== "skipped").length;
	const progressPercentage = total > 0 ? Math.round(completed / total * 100) : 0;
	let daysToDeadline = null;
	if (project.deadline) {
		const deadlineDate = new Date(project.deadline);
		const todayDate = new Date(today);
		daysToDeadline = Math.round((deadlineDate.getTime() - todayDate.getTime()) / 864e5);
	}
	return {
		health: calculateHealth(project, overdueTasks, total, daysToDeadline, onTimePercentage),
		progress_percentage: progressPercentage,
		total_tasks: total,
		completed_tasks: completed,
		in_progress_tasks: inProgress,
		not_started_tasks: notStarted,
		blocked_tasks: blocked,
		skipped_tasks: skipped,
		on_time_percentage: onTimePercentage,
		overdue_tasks: overdueTasks,
		critical_path_tasks: criticalCount,
		days_to_deadline: daysToDeadline
	};
}
/**
* Calculate schedule variance from pre-loaded task array. No database access.
* Produces identical output to calculateScheduleVariance().
*/
function calculateScheduleVarianceFromTasks(project, tasks) {
	const actualStarts = tasks.map((t) => t.actual_start).filter((d) => !!d).sort();
	const actualStart = actualStarts.length > 0 ? actualStarts[0] : null;
	let estimatedEnd;
	if (project.status === "completed" && project.actual_end_date) estimatedEnd = project.actual_end_date;
	else {
		const uncompletedFinishes = tasks.filter((t) => t.status !== "completed" && t.status !== "skipped" && t.planned_finish).map((t) => t.planned_finish).sort().reverse();
		const completedFinishes = tasks.filter((t) => t.status === "completed" && t.actual_finish).map((t) => t.actual_finish).sort().reverse();
		const latestUncompleted = uncompletedFinishes.length > 0 ? uncompletedFinishes[0] : null;
		const latestCompleted = completedFinishes.length > 0 ? completedFinishes[0] : null;
		if (latestUncompleted && latestCompleted) estimatedEnd = latestUncompleted > latestCompleted ? latestUncompleted : latestCompleted;
		else estimatedEnd = latestUncompleted || latestCompleted || project.planned_end_date;
	}
	let startVarianceDays = null;
	if (project.planned_start_date && actualStart) {
		const planned = new Date(project.planned_start_date);
		const actual = new Date(actualStart);
		startVarianceDays = Math.round((planned.getTime() - actual.getTime()) / 864e5);
	}
	let endVarianceDays = null;
	if (project.planned_end_date && estimatedEnd) {
		const planned = new Date(project.planned_end_date);
		const estimated = new Date(estimatedEnd);
		endVarianceDays = Math.round((planned.getTime() - estimated.getTime()) / 864e5);
	}
	let plannedDurationDays = null;
	if (project.planned_start_date && project.planned_end_date) {
		const start = new Date(project.planned_start_date);
		const end = new Date(project.planned_end_date);
		plannedDurationDays = Math.round((end.getTime() - start.getTime()) / 864e5);
	}
	let totalDelay = 0;
	let delayCount = 0;
	let tasksEarly = 0;
	let tasksOnTime = 0;
	let tasksLate = 0;
	for (const task of tasks) if (task.status === "completed" && task.actual_finish && task.planned_finish) {
		const planned = new Date(task.planned_finish);
		const actual = new Date(task.actual_finish);
		const diffDays = Math.round((actual.getTime() - planned.getTime()) / 864e5);
		totalDelay += diffDays;
		delayCount++;
		if (diffDays < 0) tasksEarly++;
		else if (diffDays === 0) tasksOnTime++;
		else tasksLate++;
	}
	const averageTaskDelayDays = delayCount > 0 ? Math.round(totalDelay / delayCount * 10) / 10 : 0;
	return {
		planned_start: project.planned_start_date,
		planned_end: project.planned_end_date,
		actual_start: actualStart,
		estimated_end: estimatedEnd,
		deadline: project.deadline,
		start_variance_days: startVarianceDays,
		end_variance_days: endVarianceDays,
		planned_duration_days: plannedDurationDays,
		average_task_delay_days: averageTaskDelayDays,
		tasks_early: tasksEarly,
		tasks_on_time: tasksOnTime,
		tasks_late: tasksLate
	};
}
/**
* Calculate progress summary from pre-loaded task array + department aggregation.
* No database access. Produces identical output to calculateProgressSummary().
*/
function calculateProgressSummaryFromTasks(tasks, deptRows) {
	const total = tasks.length;
	const completed = tasks.filter((t) => t.status === "completed").length;
	const statusBreakdown = {
		not_started: tasks.filter((t) => t.status === "not_started").length,
		in_progress: tasks.filter((t) => t.status === "in_progress").length,
		submitted: tasks.filter((t) => t.status === "submitted").length,
		completed,
		skipped: tasks.filter((t) => t.status === "skipped").length,
		blocked: tasks.filter((t) => t.status === "blocked").length
	};
	const departmentProgress = (deptRows || []).map((row) => ({
		department_id: row.department_id,
		department_name: row.department_name,
		total: row.total || 0,
		completed: row.completed || 0,
		percentage: row.total > 0 ? Math.round(row.completed / row.total * 100) : 0
	}));
	const sortedByUpdate = [...tasks].sort((a, b) => (b.updated_at || "").localeCompare(a.updated_at || ""));
	const lastActivity = sortedByUpdate.length > 0 ? sortedByUpdate[0].updated_at : null;
	const completedTasks = tasks.filter((t) => t.status === "completed" && t.actual_finish);
	const sortedByCompletion = [...completedTasks].sort((a, b) => (b.actual_finish || "").localeCompare(a.actual_finish || ""));
	const lastCompletion = sortedByCompletion.length > 0 ? sortedByCompletion[0].actual_finish : null;
	const sevenDaysAgo = /* @__PURE__ */ new Date();
	sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
	const sevenDaysAgoStr = sevenDaysAgo.toISOString().slice(0, 10);
	const completedLast7Days = completedTasks.filter((t) => t.actual_finish && t.actual_finish >= sevenDaysAgoStr).length;
	return {
		overall_percentage: total > 0 ? Math.round(completed / total * 100) : 0,
		status_breakdown: statusBreakdown,
		department_progress: departmentProgress,
		last_activity: lastActivity,
		last_completion: lastCompletion,
		completed_last_7_days: completedLast7Days
	};
}
/**
* Compute milestone overview from pre-loaded milestone rows. No database access.
* Produces identical output to getMilestoneOverview().
*/
function computeMilestoneOverview(milestoneRows) {
	const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
	const items = milestoneRows.map((m) => {
		const isOverdue = m.status === "pending" && m.planned_date !== null && m.planned_date < today;
		let daysVariance = null;
		if (m.planned_date && m.actual_date) {
			const planned = new Date(m.planned_date);
			const actual = new Date(m.actual_date);
			daysVariance = Math.round((actual.getTime() - planned.getTime()) / 864e5);
		} else if (isOverdue && m.planned_date) {
			const planned = new Date(m.planned_date);
			const todayDate = new Date(today);
			daysVariance = Math.round((todayDate.getTime() - planned.getTime()) / 864e5);
		}
		return {
			id: m.id,
			task_id: m.task_id,
			milestone_name: m.milestone_name,
			planned_date: m.planned_date,
			actual_date: m.actual_date,
			status: m.status,
			is_critical: m.is_critical === 1,
			is_overdue: isOverdue,
			days_variance: daysVariance
		};
	});
	const reached = items.filter((m) => m.status === "reached").length;
	const pending = items.filter((m) => m.status === "pending").length;
	const missed = items.filter((m) => m.status === "missed").length;
	const skipped = items.filter((m) => m.status === "skipped").length;
	const nextMilestone = items.find((m) => m.status === "pending" && m.planned_date && m.planned_date >= today) || items.find((m) => m.status === "pending") || null;
	return {
		total: items.length,
		reached,
		pending,
		missed,
		skipped,
		next_milestone: nextMilestone,
		milestones: items
	};
}
//#endregion
export { getProjectDetail as a, getMilestoneOverview as i, calculateProjectKpis as n, calculateScheduleVariance as r, calculateProgressSummary as t };
