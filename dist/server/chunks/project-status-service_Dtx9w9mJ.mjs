globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as calculateTaskHealth, t as calculateProjectHealth } from "./health_Dqh8sElR.mjs";
//#region src/lib/reporting/project-status-service.ts
/**
* Project Status Report — Data Layer Service
*
* Provides data queries for the Customer Project Status report.
* Queries existing tables only (projects, project_tasks, customers,
* project_risk_assessments, project_timeline_events, departments, users).
*
* All queries are scoped by company_id. Health calculation uses the shared
* calculateProjectHealth() from src/lib/health.ts (dependency-free).
*/
function daysDiff(from, to) {
	return Math.round((new Date(to).getTime() - new Date(from).getTime()) / 864e5);
}
async function getCustomersForSelector(db, companyId) {
	return (await db.prepare(`SELECT id, company_name as customer_name
     FROM customers
     WHERE company_id = ?
     ORDER BY company_name ASC`).bind(companyId).all()).results || [];
}
async function getCustomerSummary(db, companyId, customerId) {
	const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
	let customerName = null;
	if (customerId) customerName = (await db.prepare(`SELECT company_name as customer_name FROM customers WHERE id = ? AND company_id = ?`).bind(customerId, companyId).first())?.customer_name || null;
	const projectWhere = customerId ? `WHERE p.company_id = ? AND p.customer_id = ?` : `WHERE p.company_id = ?`;
	const projectBinds = customerId ? [companyId, customerId] : [companyId];
	const projectStats = await db.prepare(`
    SELECT
      COUNT(*) as total_projects,
      SUM(CASE WHEN p.status = 'active' THEN 1 ELSE 0 END) as active_projects,
      SUM(CASE WHEN p.status IN ('completed', 'archived') THEN 1 ELSE 0 END) as completed_projects,
      SUM(CASE WHEN p.status IN ('on_hold', 'cancelled') THEN 1 ELSE 0 END) as on_hold_projects
    FROM projects p
    ${projectWhere}
  `).bind(...projectBinds).first();
	const taskWhere = customerId ? `WHERE t.company_id = ? AND p.customer_id = ?` : `WHERE t.company_id = ?`;
	const taskBinds = customerId ? [
		today,
		companyId,
		customerId
	] : [today, companyId];
	const taskStats = await db.prepare(`
    SELECT
      COUNT(*) as total_tasks,
      SUM(CASE WHEN t.status = 'completed' THEN 1 ELSE 0 END) as completed_tasks,
      SUM(CASE WHEN t.status = 'in_progress' THEN 1 ELSE 0 END) as in_progress_tasks,
      SUM(CASE WHEN t.status IN ('not_started', 'submitted') THEN 1 ELSE 0 END) as pending_tasks,
      SUM(CASE WHEN t.status = 'blocked' THEN 1 ELSE 0 END) as blocked_tasks,
      SUM(CASE WHEN t.planned_finish < ? AND t.status NOT IN ('completed', 'skipped') THEN 1 ELSE 0 END) as overdue_tasks
    FROM project_tasks t
    INNER JOIN projects p ON p.id = t.project_id AND p.company_id = t.company_id
    ${taskWhere}
  `).bind(...taskBinds).first();
	const healthQuery = customerId ? `WHERE p.company_id = ? AND p.customer_id = ?` : `WHERE p.company_id = ?`;
	const healthBinds = customerId ? [
		today,
		today,
		companyId,
		customerId
	] : [
		today,
		today,
		companyId
	];
	const healthStats = await db.prepare(`
    SELECT
      SUM(CASE WHEN health = 'at_risk' THEN 1 ELSE 0 END) as at_risk_projects,
      SUM(CASE WHEN health = 'delayed' THEN 1 ELSE 0 END) as delayed_projects
    FROM (
      SELECT
        p.id,
        p.status,
        p.total_tasks,
        p.progress_percentage,
        p.deadline,
        CASE
          WHEN p.status IN ('completed', 'archived') THEN 'completed'
          WHEN p.status IN ('on_hold', 'cancelled') THEN 'on_hold'
          WHEN p.total_tasks = 0 THEN 'on_track'
          WHEN (
            CAST(SUM(CASE WHEN t.planned_finish < ? AND t.status NOT IN ('completed', 'skipped') THEN 1 ELSE 0 END) AS REAL) / MAX(p.total_tasks, 1)
          ) > 0.2 THEN 'delayed'
          WHEN SUM(CASE WHEN t.planned_finish < ? AND t.status NOT IN ('completed', 'skipped') THEN 1 ELSE 0 END) > 0 THEN 'at_risk'
          WHEN p.deadline IS NOT NULL AND CAST(julianday(p.deadline) - julianday('now') AS INTEGER) <= 3 AND p.progress_percentage < 100 THEN 'at_risk'
          ELSE 'on_track'
        END as health
      FROM projects p
      LEFT JOIN project_tasks t ON t.project_id = p.id AND t.company_id = p.company_id
      ${healthQuery}
      GROUP BY p.id
    )
  `).bind(...healthBinds).first();
	const blockedBinds = customerId ? [companyId, customerId] : [companyId];
	const blockedStats = await db.prepare(`
    SELECT COUNT(DISTINCT p.id) as blocked_projects
    FROM projects p
    INNER JOIN project_tasks t ON t.project_id = p.id AND t.company_id = p.company_id
    ${customerId ? `WHERE p.company_id = ? AND p.customer_id = ? AND t.status = 'blocked'` : `WHERE p.company_id = ? AND t.status = 'blocked'`}
  `).bind(...blockedBinds).first();
	const totalTasks = taskStats?.total_tasks || 0;
	const completedTasks = taskStats?.completed_tasks || 0;
	return {
		customer_name: customerName,
		total_projects: projectStats?.total_projects || 0,
		active_projects: projectStats?.active_projects || 0,
		completed_projects: projectStats?.completed_projects || 0,
		on_hold_projects: projectStats?.on_hold_projects || 0,
		at_risk_projects: healthStats?.at_risk_projects || 0,
		delayed_projects: healthStats?.delayed_projects || 0,
		blocked_projects: blockedStats?.blocked_projects || 0,
		total_tasks: totalTasks,
		completed_tasks: completedTasks,
		in_progress_tasks: taskStats?.in_progress_tasks || 0,
		pending_tasks: taskStats?.pending_tasks || 0,
		blocked_tasks: taskStats?.blocked_tasks || 0,
		overdue_tasks: taskStats?.overdue_tasks || 0,
		overall_completion: totalTasks > 0 ? Math.round(completedTasks / totalTasks * 100) : 0
	};
}
async function getProjectsForCustomer(db, companyId, options) {
	const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
	const page = Math.max(1, options.page || 1);
	const pageSize = Math.min(100, Math.max(1, options.page_size || 25));
	const offset = (page - 1) * pageSize;
	const conditions = ["p.company_id = ?"];
	const whereBinds = [companyId];
	if (options.customer_id) {
		conditions.push("p.customer_id = ?");
		whereBinds.push(options.customer_id);
	}
	if (options.project_status) {
		conditions.push("p.status = ?");
		whereBinds.push(options.project_status);
	}
	if (options.search) {
		conditions.push("(p.project_name LIKE ? OR p.project_number LIKE ?)");
		const searchTerm = `%${options.search}%`;
		whereBinds.push(searchTerm, searchTerm);
	}
	const binds = [today, ...whereBinds];
	const query = `
    SELECT
      p.id,
      p.project_number,
      p.project_name,
      p.customer_id,
      c.company_name as customer_name,
      p.status,
      p.progress_percentage,
      p.total_tasks,
      p.completed_tasks,
      p.planned_start_date,
      p.planned_end_date,
      p.actual_start_date,
      p.actual_end_date,
      p.deadline,
      p.created_at,
      p.updated_at as last_updated,
      p.created_by,
      u.name as project_manager,
      -- Task aggregates via subquery
      COALESCE(ta.in_progress_tasks, 0) as in_progress_tasks,
      COALESCE(ta.blocked_tasks, 0) as blocked_tasks,
      COALESCE(ta.overdue_tasks, 0) as overdue_tasks,
      COALESCE(ta.on_time_completed, 0) as on_time_completed,
      COALESCE(ta.total_completed, 0) as total_completed,
      -- Current phase: first in_progress task category
      ta.current_phase,
      -- Current task: first blocked or in_progress task name
      ta.current_task_name,
      -- Block reason from first blocked task
      ta.first_block_notes
    FROM projects p
    LEFT JOIN customers c ON c.id = p.customer_id AND c.company_id = p.company_id
    LEFT JOIN users u ON u.id = p.created_by AND u.company_id = p.company_id
    LEFT JOIN (
      SELECT
        t.project_id,
        SUM(CASE WHEN t.status = 'in_progress' THEN 1 ELSE 0 END) as in_progress_tasks,
        SUM(CASE WHEN t.status = 'blocked' THEN 1 ELSE 0 END) as blocked_tasks,
        SUM(CASE WHEN t.planned_finish < ? AND t.status NOT IN ('completed', 'skipped') THEN 1 ELSE 0 END) as overdue_tasks,
        SUM(CASE WHEN t.status = 'completed' AND t.actual_finish IS NOT NULL AND t.planned_finish IS NOT NULL AND t.actual_finish <= t.planned_finish THEN 1 ELSE 0 END) as on_time_completed,
        SUM(CASE WHEN t.status = 'completed' AND t.actual_finish IS NOT NULL AND t.planned_finish IS NOT NULL THEN 1 ELSE 0 END) as total_completed,
        (SELECT category FROM project_tasks WHERE project_id = t.project_id AND status = 'in_progress' ORDER BY sort_order ASC LIMIT 1) as current_phase,
        (SELECT task_name FROM project_tasks WHERE project_id = t.project_id AND status IN ('blocked', 'in_progress') ORDER BY CASE WHEN status = 'blocked' THEN 0 ELSE 1 END, sort_order ASC LIMIT 1) as current_task_name,
        (SELECT notes FROM project_tasks WHERE project_id = t.project_id AND status = 'blocked' ORDER BY sort_order ASC LIMIT 1) as first_block_notes
      FROM project_tasks t
      GROUP BY t.project_id
    ) ta ON ta.project_id = p.id
    WHERE ${conditions.join(" AND ")}
    ORDER BY ${{
		project_name: "p.project_name",
		project_number: "p.project_number",
		status: "p.status",
		progress: "p.progress_percentage",
		deadline: "p.deadline",
		created_at: "p.created_at",
		updated_at: "p.updated_at"
	}[options.sort_by || ""] || "p.updated_at"} ${options.sort_dir === "asc" ? "ASC" : "DESC"}
    LIMIT ${pageSize} OFFSET ${offset}
  `;
	const countQuery = `
    SELECT COUNT(*) as total
    FROM projects p
    LEFT JOIN customers c ON c.id = p.customer_id AND c.company_id = p.company_id
    WHERE ${conditions.join(" AND ")}
  `;
	const countBinds = [...whereBinds];
	const total = (await db.prepare(countQuery).bind(...countBinds).first())?.total || 0;
	const rows = (await db.prepare(query).bind(...binds).all()).results || [];
	const projectIds = rows.map((r) => r.id);
	let riskMap = {};
	if (projectIds.length > 0) try {
		const placeholders = projectIds.map(() => "?").join(",");
		const riskRows = await db.prepare(`SELECT project_id,
                MAX(CASE risk_level WHEN 'critical' THEN 4 WHEN 'high' THEN 3 WHEN 'medium' THEN 2 WHEN 'low' THEN 1 ELSE 0 END) as max_level
         FROM project_risk_assessments
         WHERE project_id IN (${placeholders}) AND company_id = ? AND is_active = 1
         GROUP BY project_id`).bind(...projectIds, companyId).all();
		const levelNames = [
			"none",
			"low",
			"medium",
			"high",
			"critical"
		];
		for (const r of riskRows.results || []) riskMap[r.project_id] = { overall_risk_level: levelNames[r.max_level] || "none" };
	} catch {}
	const projectRows = rows.map((row) => {
		const onTimePercentage = row.total_completed > 0 ? Math.round(row.on_time_completed / row.total_completed * 100) : 100;
		const daysToDeadline = row.deadline ? daysDiff(today, row.deadline) : null;
		const health = calculateProjectHealth(row.status, row.progress_percentage, row.total_tasks, row.overdue_tasks, onTimePercentage, daysToDeadline, riskMap[row.id]?.overall_risk_level);
		const daysRemaining = row.deadline && row.deadline >= today ? daysDiff(today, row.deadline) : null;
		const daysOverdue = row.deadline && row.deadline < today && row.status !== "completed" && row.status !== "archived" ? daysDiff(row.deadline, today) : null;
		return {
			id: row.id,
			project_number: row.project_number,
			project_name: row.project_name,
			customer_id: row.customer_id,
			customer_name: row.customer_name,
			status: row.status,
			health,
			progress_percentage: row.progress_percentage,
			total_tasks: row.total_tasks,
			completed_tasks: row.completed_tasks,
			in_progress_tasks: row.in_progress_tasks,
			blocked_tasks: row.blocked_tasks,
			overdue_tasks: row.overdue_tasks,
			project_manager: row.project_manager,
			planned_start_date: row.planned_start_date,
			planned_end_date: row.planned_end_date,
			actual_start_date: row.actual_start_date,
			actual_end_date: row.actual_end_date,
			deadline: row.deadline,
			days_remaining: daysRemaining,
			days_overdue: daysOverdue,
			current_phase: row.current_phase,
			current_task: row.current_task_name,
			last_updated: row.last_updated,
			blocked_status: row.blocked_tasks > 0,
			block_reason: row.blocked_tasks > 0 ? row.first_block_notes || "Block reason not specified" : null,
			created_at: row.created_at
		};
	});
	if (options.project_health) {
		const filtered = projectRows.filter((r) => r.health === options.project_health);
		return {
			projects: filtered,
			total: filtered.length,
			page,
			page_size: pageSize,
			total_pages: Math.ceil(filtered.length / pageSize)
		};
	}
	return {
		projects: projectRows,
		total,
		page,
		page_size: pageSize,
		total_pages: Math.ceil(total / pageSize)
	};
}
async function getProjectExpandedDetail(db, companyId, projectId) {
	const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
	const project = await db.prepare(`
    SELECT
      p.*,
      c.company_name as customer_name,
      u.name as project_manager
    FROM projects p
    LEFT JOIN customers c ON c.id = p.customer_id AND c.company_id = p.company_id
    LEFT JOIN users u ON u.id = p.created_by AND u.company_id = p.company_id
    WHERE p.id = ? AND p.company_id = ?
  `).bind(projectId, companyId).first();
	if (!project) return buildEmptyExpandedDetail();
	const tasks = (await db.prepare(`
    SELECT
      t.id,
      t.task_code,
      t.task_name,
      t.status,
      t.category as phase,
      t.planned_start,
      t.planned_finish,
      t.actual_start,
      t.actual_finish,
      t.progress_percentage,
      t.priority,
      t.notes,
      t.sequence_no,
      t.sort_order,
      t.updated_at as last_update,
      d.department_name as department,
      u.name as owner,
      ud.department_name as owner_department
    FROM project_tasks t
    LEFT JOIN departments d ON d.id = t.assigned_department_id AND d.company_id = t.company_id
    LEFT JOIN users u ON u.id = t.assigned_user_id AND u.company_id = t.company_id
    LEFT JOIN departments ud ON ud.id = t.assigned_department_id AND ud.company_id = t.company_id
    WHERE t.project_id = ? AND t.company_id = ?
    ORDER BY t.sort_order ASC
  `).bind(projectId, companyId).all()).results || [];
	const risks = (await db.prepare(`
    SELECT risk_level, risk_source, risk_reason, entity_type
    FROM project_risk_assessments
    WHERE project_id = ? AND company_id = ? AND is_active = 1
    ORDER BY
      CASE risk_level WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 WHEN 'low' THEN 3 ELSE 4 END ASC
  `).bind(projectId, companyId).all()).results || [];
	const taskRows = tasks.map((t) => {
		const daysRemaining = t.planned_finish && t.planned_finish >= today && t.status !== "completed" && t.status !== "skipped" ? daysDiff(today, t.planned_finish) : null;
		const daysOverdue = t.planned_finish && t.planned_finish < today && t.status !== "completed" && t.status !== "skipped" ? daysDiff(t.planned_finish, today) : null;
		return {
			id: t.id,
			task_code: t.task_code,
			task_name: t.task_name,
			status: t.status,
			phase: t.phase,
			department: t.department,
			owner: t.owner,
			owner_department: t.owner_department,
			planned_start: t.planned_start,
			planned_finish: t.planned_finish,
			actual_start: t.actual_start,
			actual_finish: t.actual_finish,
			progress_percentage: t.progress_percentage,
			priority: t.priority,
			days_remaining: daysRemaining,
			days_overdue: daysOverdue,
			health: calculateTaskHealth(t.status, t.planned_finish, today),
			last_update: t.last_update,
			block_reason: t.status === "blocked" ? t.notes || "Block reason not specified" : null,
			notes: t.notes,
			sequence_no: t.sequence_no,
			sort_order: t.sort_order
		};
	});
	const overdueTasks = taskRows.filter((t) => t.days_overdue !== null && t.days_overdue > 0).length;
	const blockedTasks = taskRows.filter((t) => t.status === "blocked").length;
	const inProgressTasks = taskRows.filter((t) => t.status === "in_progress").length;
	const openTasks = taskRows.filter((t) => !["completed", "skipped"].includes(t.status)).length;
	const completedWithDates = taskRows.filter((t) => t.status === "completed" && t.actual_finish && t.planned_finish);
	const onTimeTasks = completedWithDates.filter((t) => t.actual_finish <= t.planned_finish);
	const onTimePercentage = completedWithDates.length > 0 ? Math.round(onTimeTasks.length / completedWithDates.length * 100) : 100;
	const daysToDeadline = project.deadline ? daysDiff(today, project.deadline) : null;
	const health = calculateProjectHealth(project.status, project.progress_percentage, project.total_tasks, overdueTasks, onTimePercentage, daysToDeadline);
	const currentPhaseTask = taskRows.find((t) => t.status === "in_progress");
	const currentPhase = currentPhaseTask?.phase || currentPhaseTask?.task_name || null;
	const currentTaskRow = taskRows.find((t) => t.status === "blocked") || taskRows.find((t) => t.status === "in_progress");
	const currentTask = currentTaskRow?.task_name || null;
	const currentOwner = currentTaskRow?.owner || null;
	const blockedTask = taskRows.find((t) => t.status === "blocked");
	const overdueTask = taskRows.find((t) => t.days_overdue !== null && t.days_overdue > 0);
	const bottleneckTask = blockedTask || overdueTask;
	const bottleneck = bottleneckTask ? {
		task_name: bottleneckTask.task_name,
		owner: bottleneckTask.owner,
		target_date: bottleneckTask.planned_finish,
		status: bottleneckTask.status,
		reason: bottleneckTask.block_reason || (bottleneckTask.days_overdue ? `Overdue by ${bottleneckTask.days_overdue} days` : null)
	} : null;
	let mainIssue = null;
	if (blockedTasks > 0) mainIssue = `${blockedTasks} task(s) blocked`;
	else if (overdueTasks > 0) mainIssue = `${overdueTasks} task(s) overdue`;
	const estimatedEnd = project.actual_end_date || project.planned_end_date;
	const startVarianceDays = project.planned_start_date && project.actual_start_date ? daysDiff(project.planned_start_date, project.actual_start_date) : null;
	const endVarianceDays = project.planned_end_date && estimatedEnd ? daysDiff(project.planned_end_date, estimatedEnd) : null;
	const projectDaysRemaining = project.deadline && project.deadline >= today ? daysDiff(today, project.deadline) : null;
	const projectDaysOverdue = project.deadline && project.deadline < today && project.status !== "completed" && project.status !== "archived" ? daysDiff(project.deadline, today) : null;
	return {
		project: {
			id: project.id,
			project_number: project.project_number,
			project_name: project.project_name,
			customer_id: project.customer_id,
			customer_name: project.customer_name,
			status: project.status,
			health,
			progress_percentage: project.progress_percentage,
			total_tasks: project.total_tasks,
			completed_tasks: project.completed_tasks,
			in_progress_tasks: inProgressTasks,
			blocked_tasks: blockedTasks,
			overdue_tasks: overdueTasks,
			project_manager: project.project_manager,
			planned_start_date: project.planned_start_date,
			planned_end_date: project.planned_end_date,
			actual_start_date: project.actual_start_date,
			actual_end_date: project.actual_end_date,
			deadline: project.deadline,
			days_remaining: projectDaysRemaining,
			days_overdue: projectDaysOverdue,
			current_phase: currentPhase,
			current_task: currentTask,
			last_updated: project.updated_at,
			blocked_status: blockedTasks > 0,
			block_reason: blockedTask?.notes || null,
			created_at: project.created_at
		},
		tasks: taskRows,
		management_summary: {
			current_status: project.status,
			health,
			current_phase: currentPhase,
			current_task: currentTask,
			overall_progress: project.progress_percentage,
			open_tasks: openTasks,
			overdue_tasks: overdueTasks,
			blocked_tasks: blockedTasks,
			current_owner: currentOwner,
			main_issue: mainIssue
		},
		bottleneck,
		planned_vs_actual: {
			planned_start: project.planned_start_date,
			actual_start: project.actual_start_date,
			start_variance_days: startVarianceDays,
			planned_end: project.planned_end_date,
			estimated_end: estimatedEnd,
			end_variance_days: endVarianceDays,
			deadline: project.deadline
		},
		risks
	};
}
async function getManagementAttentionItems(db, companyId, customerId) {
	const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
	const customerJoin = customerId ? `INNER JOIN projects p ON p.id = t.project_id AND p.company_id = t.company_id AND p.customer_id = ?` : `INNER JOIN projects p ON p.id = t.project_id AND p.company_id = t.company_id`;
	const projectCustomerWhere = customerId ? `AND p.customer_id = ?` : "";
	const overdueResult = await db.prepare(`
    SELECT
      p.project_number,
      p.project_name,
      p.id as project_id,
      t.task_name,
      t.id as task_id,
      CAST(julianday(?) - julianday(t.planned_finish) AS INTEGER) as days_overdue,
      u.name as owner,
      t.planned_finish as target_date
    FROM project_tasks t
    ${customerJoin}
    LEFT JOIN users u ON u.id = t.assigned_user_id AND u.company_id = t.company_id
    WHERE t.company_id = ?
      AND t.planned_finish < ?
      AND t.status NOT IN ('completed', 'skipped')
      AND p.status IN ('planning', 'active')
    ORDER BY days_overdue DESC
    LIMIT 50
  `).bind(today, ...customerId ? [
		customerId,
		companyId,
		today
	] : [companyId, today]).all();
	const atRiskResult = await db.prepare(`
    SELECT
      p.project_number,
      p.project_name,
      p.id as project_id,
      t.task_name,
      t.id as task_id,
      CAST(julianday(t.planned_finish) - julianday(?) AS INTEGER) as days_remaining,
      u.name as owner,
      t.planned_finish as target_date
    FROM project_tasks t
    ${customerJoin}
    LEFT JOIN users u ON u.id = t.assigned_user_id AND u.company_id = t.company_id
    WHERE t.company_id = ?
      AND t.planned_finish >= ?
      AND CAST(julianday(t.planned_finish) - julianday(?) AS INTEGER) <= 3
      AND t.status NOT IN ('completed', 'skipped')
      AND p.status IN ('planning', 'active')
    ORDER BY days_remaining ASC
    LIMIT 50
  `).bind(today, ...customerId ? [
		customerId,
		companyId,
		today,
		today
	] : [
		companyId,
		today,
		today
	]).all();
	const blockedResult = await db.prepare(`
    SELECT
      p.project_number,
      p.project_name,
      p.id as project_id,
      t.task_name,
      t.id as task_id,
      t.notes as reason,
      u.name as owner
    FROM project_tasks t
    ${customerJoin}
    LEFT JOIN users u ON u.id = t.assigned_user_id AND u.company_id = t.company_id
    WHERE t.company_id = ?
      AND t.status = 'blocked'
      AND p.status IN ('planning', 'active')
    ORDER BY t.sort_order ASC
    LIMIT 50
  `).bind(...customerId ? [customerId, companyId] : [companyId]).all();
	const projectsAtRisk = ((await db.prepare(`
    SELECT
      p.project_number,
      p.project_name,
      p.id as project_id,
      p.progress_percentage,
      (SELECT category FROM project_tasks WHERE project_id = p.id AND status = 'in_progress' ORDER BY sort_order ASC LIMIT 1) as current_phase,
      p.status,
      p.total_tasks,
      p.deadline,
      COALESCE(SUM(CASE WHEN t.planned_finish < ? AND t.status NOT IN ('completed', 'skipped') THEN 1 ELSE 0 END), 0) as overdue_count
    FROM projects p
    LEFT JOIN project_tasks t ON t.project_id = p.id AND t.company_id = p.company_id
    WHERE p.company_id = ?
      AND p.status IN ('planning', 'active')
      ${projectCustomerWhere}
    GROUP BY p.id
    HAVING overdue_count > 0
      OR (p.deadline IS NOT NULL AND CAST(julianday(p.deadline) - julianday(?) AS INTEGER) <= 3 AND p.progress_percentage < 100)
    ORDER BY overdue_count DESC
    LIMIT 30
  `).bind(today, companyId, ...customerId ? [customerId, today] : [today]).all()).results || []).map((row) => {
		const daysToDeadline = row.deadline ? daysDiff(today, row.deadline) : null;
		const health = calculateProjectHealth(row.status, row.progress_percentage, row.total_tasks, row.overdue_count, 100, daysToDeadline);
		return {
			project_number: row.project_number,
			project_name: row.project_name,
			project_id: row.project_id,
			progress_percentage: row.progress_percentage,
			current_phase: row.current_phase,
			health
		};
	}).filter((p) => p.health === "at_risk" || p.health === "delayed");
	return {
		overdue_tasks: overdueResult.results || [],
		at_risk_tasks: atRiskResult.results || [],
		blocked_tasks: (blockedResult.results || []).map((t) => ({
			...t,
			reason: t.reason || "Block reason not specified"
		})),
		projects_at_risk: projectsAtRisk
	};
}
async function getProjectStatusExportData(db, companyId, options) {
	const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
	const conditions = ["p.company_id = ?"];
	const whereBinds = [companyId];
	if (options.customer_id) {
		conditions.push("p.customer_id = ?");
		whereBinds.push(options.customer_id);
	}
	if (options.project_status) {
		conditions.push("p.status = ?");
		whereBinds.push(options.project_status);
	}
	if (options.search) {
		conditions.push("(p.project_name LIKE ? OR p.project_number LIKE ?)");
		const searchTerm = `%${options.search}%`;
		whereBinds.push(searchTerm, searchTerm);
	}
	const whereClause = conditions.join(" AND ");
	const CHUNK_SIZE = 5e3;
	const MAX_ROWS = 5e4;
	const exportRows = [];
	let offset = 0;
	let totalFetched = 0;
	while (totalFetched < MAX_ROWS) {
		const binds = [
			today,
			today,
			today,
			...whereBinds
		];
		const query = `
      SELECT
        COALESCE(c.company_name, '') as customer,
        p.project_number,
        p.project_name,
        p.status as project_status,
        p.progress_percentage,
        p.total_tasks,
        p.planned_start_date,
        p.planned_end_date,
        p.actual_end_date,
        p.deadline,
        COALESCE(um.name, '') as project_manager,
        t.task_name,
        t.task_code,
        t.status as task_status,
        t.planned_finish as task_target_date,
        t.actual_finish as task_completion_date,
        t.notes,
        t.category as task_phase,
        COALESCE(d.department_name, '') as department,
        COALESCE(u.name, '') as task_owner,
        CASE
          WHEN t.planned_finish < ? AND t.status NOT IN ('completed', 'skipped')
          THEN CAST(julianday(?) - julianday(t.planned_finish) AS INTEGER)
          ELSE 0
        END as days_overdue_val,
        COALESCE(pa.overdue_count, 0) as project_overdue_count,
        pa.current_phase,
        pa.current_task
      FROM projects p
      LEFT JOIN customers c ON c.id = p.customer_id AND c.company_id = p.company_id
      LEFT JOIN users um ON um.id = p.created_by AND um.company_id = p.company_id
      LEFT JOIN project_tasks t ON t.project_id = p.id AND t.company_id = p.company_id
      LEFT JOIN departments d ON d.id = t.assigned_department_id AND d.company_id = t.company_id
      LEFT JOIN users u ON u.id = t.assigned_user_id AND u.company_id = t.company_id
      LEFT JOIN (
        SELECT
          pt.project_id,
          SUM(CASE WHEN pt.planned_finish < ? AND pt.status NOT IN ('completed', 'skipped') THEN 1 ELSE 0 END) as overdue_count,
          (SELECT category FROM project_tasks x WHERE x.project_id = pt.project_id AND x.status = 'in_progress' ORDER BY x.sort_order ASC LIMIT 1) as current_phase,
          (SELECT task_name FROM project_tasks y WHERE y.project_id = pt.project_id AND y.status IN ('blocked', 'in_progress') ORDER BY CASE WHEN y.status = 'blocked' THEN 0 ELSE 1 END, y.sort_order ASC LIMIT 1) as current_task
        FROM project_tasks pt
        GROUP BY pt.project_id
      ) pa ON pa.project_id = p.id
      WHERE ${whereClause}
      ORDER BY p.project_number ASC, t.sort_order ASC
      LIMIT ${CHUNK_SIZE} OFFSET ${offset}
    `;
		const rows = (await db.prepare(query).bind(...binds).all()).results || [];
		if (rows.length === 0) break;
		for (const row of rows) {
			const daysToDeadline = row.deadline ? daysDiff(today, row.deadline) : null;
			const health = calculateProjectHealth(row.project_status, row.progress_percentage, row.total_tasks, row.project_overdue_count, 100, daysToDeadline);
			if (options.project_health && health !== options.project_health) continue;
			exportRows.push({
				customer: row.customer,
				project_number: row.project_number,
				project_name: row.project_name,
				project_status: row.project_status,
				project_health: health,
				project_manager: row.project_manager,
				project_progress: `${row.progress_percentage}%`,
				current_phase: row.current_phase || "",
				current_task: row.current_task || "",
				project_start_date: row.planned_start_date || "",
				project_target_date: row.deadline || row.planned_end_date || "",
				project_estimated_end: row.actual_end_date || row.planned_end_date || "",
				task: row.task_name || "",
				department: row.department,
				task_owner: row.task_owner,
				task_status: row.task_status || "",
				task_target_date: row.task_target_date || "",
				task_completion_date: row.task_completion_date || "",
				days_overdue: row.days_overdue_val > 0 ? String(row.days_overdue_val) : "",
				block_reason: row.task_status === "blocked" ? row.notes || "Block reason not specified" : ""
			});
		}
		totalFetched += rows.length;
		if (rows.length < CHUNK_SIZE) break;
		offset += CHUNK_SIZE;
	}
	return exportRows;
}
function buildEmptyExpandedDetail() {
	return {
		project: {
			id: "",
			project_number: "",
			project_name: "",
			customer_id: null,
			customer_name: null,
			status: "planning",
			health: "on_track",
			progress_percentage: 0,
			total_tasks: 0,
			completed_tasks: 0,
			in_progress_tasks: 0,
			blocked_tasks: 0,
			overdue_tasks: 0,
			project_manager: null,
			planned_start_date: null,
			planned_end_date: null,
			actual_start_date: null,
			actual_end_date: null,
			deadline: null,
			days_remaining: null,
			days_overdue: null,
			current_phase: null,
			current_task: null,
			last_updated: null,
			blocked_status: false,
			block_reason: null,
			created_at: ""
		},
		tasks: [],
		management_summary: {
			current_status: "planning",
			health: "on_track",
			current_phase: null,
			current_task: null,
			overall_progress: 0,
			open_tasks: 0,
			overdue_tasks: 0,
			blocked_tasks: 0,
			current_owner: null,
			main_issue: null
		},
		bottleneck: null,
		planned_vs_actual: {
			planned_start: null,
			actual_start: null,
			start_variance_days: null,
			planned_end: null,
			estimated_end: null,
			end_variance_days: null,
			deadline: null
		},
		risks: []
	};
}
async function getProjectTasksPaginated(db, companyId, projectId, page = 1, pageSize = 50) {
	const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
	const safePage = Math.max(1, page);
	const safePageSize = Math.min(200, Math.max(1, pageSize));
	const offset = (safePage - 1) * safePageSize;
	const total = (await db.prepare(`SELECT COUNT(*) as total FROM project_tasks WHERE project_id = ? AND company_id = ?`).bind(projectId, companyId).first())?.total || 0;
	return {
		tasks: ((await db.prepare(`
    SELECT
      t.id,
      t.task_code,
      t.task_name,
      t.status,
      t.category as phase,
      t.planned_start,
      t.planned_finish,
      t.actual_start,
      t.actual_finish,
      t.progress_percentage,
      t.priority,
      t.notes,
      t.sequence_no,
      t.sort_order,
      t.updated_at as last_update,
      d.department_name as department,
      u.name as owner,
      ud.department_name as owner_department
    FROM project_tasks t
    LEFT JOIN departments d ON d.id = t.assigned_department_id AND d.company_id = t.company_id
    LEFT JOIN users u ON u.id = t.assigned_user_id AND u.company_id = t.company_id
    LEFT JOIN departments ud ON ud.id = t.assigned_department_id AND ud.company_id = t.company_id
    WHERE t.project_id = ? AND t.company_id = ?
    ORDER BY t.sort_order ASC
    LIMIT ? OFFSET ?
  `).bind(projectId, companyId, safePageSize, offset).all()).results || []).map((t) => {
			const daysRemaining = t.planned_finish && t.planned_finish >= today && t.status !== "completed" && t.status !== "skipped" ? daysDiff(today, t.planned_finish) : null;
			const daysOverdue = t.planned_finish && t.planned_finish < today && t.status !== "completed" && t.status !== "skipped" ? daysDiff(t.planned_finish, today) : null;
			return {
				id: t.id,
				task_code: t.task_code,
				task_name: t.task_name,
				status: t.status,
				phase: t.phase,
				department: t.department,
				owner: t.owner,
				owner_department: t.owner_department,
				planned_start: t.planned_start,
				planned_finish: t.planned_finish,
				actual_start: t.actual_start,
				actual_finish: t.actual_finish,
				progress_percentage: t.progress_percentage,
				priority: t.priority,
				days_remaining: daysRemaining,
				days_overdue: daysOverdue,
				health: calculateTaskHealth(t.status, t.planned_finish, today),
				last_update: t.last_update,
				block_reason: t.status === "blocked" ? t.notes || "Block reason not specified" : null,
				notes: t.notes,
				sequence_no: t.sequence_no,
				sort_order: t.sort_order
			};
		}),
		total,
		page: safePage,
		page_size: safePageSize,
		total_pages: Math.ceil(total / safePageSize)
	};
}
//#endregion
export { getProjectStatusExportData as a, getProjectExpandedDetail as i, getCustomersForSelector as n, getProjectTasksPaginated as o, getManagementAttentionItems as r, getProjectsForCustomer as s, getCustomerSummary as t };
