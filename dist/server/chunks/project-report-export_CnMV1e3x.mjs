globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { c as canViewFinancials, i as can, p as resolveAccessType } from "./rbac_CXsJaLWw.mjs";
import { n as utils, r as writeSync } from "./xlsx_DynDGmc_.mjs";
import { env } from "cloudflare:workers";
//#region src/lib/project-instance/project-report-export-service.ts
/**
* Project Report Export Service — Professional Management-Grade Excel Workbook
*
* Single reusable service for generating complete project status reports.
* Called by both Overview "Download Project Report" and Activities "Export Timeplan".
*
* Architecture:
*   - Server-side authorization (never trust client)
*   - Full project data export (not limited by UI pagination/filters)
*   - 7 sheets: Summary, Timeplan, Assignments, Milestones, Risks/Health, Approvals, Evidence
*   - Professional management dashboard with KPIs, highlights, schedule, charts
*   - Financial data gated by canViewFinancials()
*   - company_id isolation on every query
*   - No SELECT * — explicit field selection
*
* Platform Service compliance:
*   - All operations scoped by company_id
*   - Read-only (no mutations)
*   - Reuses existing RBAC helpers
*/
/**
* Generate a complete project report workbook.
*
* @param db - D1 database binding
* @param user - Authenticated user (from session)
* @param options - Export options (projectId)
* @returns ServiceResult with buffer, filename, and content type
*/
async function generateProjectReport(db, user, options) {
	const { projectId } = options;
	const companyId = user.company_id;
	if (!companyId) return {
		success: false,
		error: "No workspace associated with user"
	};
	const accessType = resolveAccessType(user);
	if (!can(accessType, "exports", "download")) return {
		success: false,
		error: "Forbidden. Insufficient permissions to export."
	};
	const project = await db.prepare(`
    SELECT id, project_number, project_name, description, status,
           planned_start_date, planned_end_date, actual_start_date, actual_end_date,
           deadline, progress_percentage, total_tasks, completed_tasks,
           is_critical_path_enabled, created_by, created_at, updated_at,
           calendar_id, source_template_id, customer_id
    FROM projects
    WHERE id = ? AND company_id = ?
  `).bind(projectId, companyId).first();
	if (!project) return {
		success: false,
		error: "Project not found or access denied"
	};
	canViewFinancials(accessType);
	try {
		const [activitiesResult, milestonesResult, customerResult, templateResult, calendarResult, risksResult, approvalsResult, evidenceResult, depsResult, ownerResult] = await Promise.all([
			db.prepare(`
      SELECT pt.id, pt.task_code, pt.task_name, pt.description, pt.status,
             pt.progress_percentage, pt.priority, pt.sequence_no, pt.sort_order,
             pt.planned_start, pt.planned_finish, pt.actual_start, pt.actual_finish,
             pt.estimated_duration_days, pt.is_critical, pt.is_required, pt.is_milestone,
             pt.source_milestone_id, pt.assigned_department, pt.assigned_user_id,
             pt.notes, pt.constraint_type, pt.total_float, pt.created_at, pt.updated_at,
             pt.requires_approval, pt.approval_department_id,
             u.name as assigned_user_name,
             d.department_name as approval_department_name
      FROM project_tasks pt
      LEFT JOIN users u ON u.id = pt.assigned_user_id
      LEFT JOIN departments d ON d.id = pt.approval_department_id
      WHERE pt.project_id = ? AND pt.company_id = ?
      ORDER BY pt.sort_order ASC, pt.sequence_no ASC
    `).bind(projectId, companyId).all(),
			db.prepare(`
      SELECT pm.id, pm.milestone_name, pm.planned_date, pm.actual_date,
             pm.status, pm.is_critical, pm.task_id,
             pt.task_name, pt.progress_percentage
      FROM project_milestones pm
      LEFT JOIN project_tasks pt ON pt.id = pm.task_id AND pt.company_id = pm.company_id
      WHERE pm.project_id = ? AND pm.company_id = ?
      ORDER BY pm.planned_date ASC
    `).bind(projectId, companyId).all(),
			project.customer_id ? db.prepare(`
      SELECT company_name, contact_person, email, phone
      FROM customers
      WHERE id = ? AND company_id = ?
    `).bind(project.customer_id, companyId).first() : Promise.resolve(null),
			project.source_template_id ? db.prepare(`
      SELECT template_name as name FROM project_templates WHERE id = ? AND company_id = ?
    `).bind(project.source_template_id, companyId).first() : Promise.resolve(null),
			db.prepare(`
      SELECT calendar_name as name FROM calendar_master WHERE id = ? AND company_id = ?
    `).bind(project.calendar_id, companyId).first(),
			db.prepare(`
      SELECT ra.id, ra.entity_type, ra.entity_id, ra.risk_level, ra.risk_source,
             ra.risk_reason, ra.impact_description, ra.forecast_impact_days,
             ra.detected_at, ra.resolved_at, ra.is_active, ra.created_at, ra.updated_at,
             pt.task_name as related_task_name
      FROM project_risk_assessments ra
      LEFT JOIN project_tasks pt ON pt.id = ra.entity_id AND pt.company_id = ra.company_id
      WHERE ra.project_id = ? AND ra.company_id = ?
      ORDER BY ra.is_active DESC, ra.risk_level DESC, ra.detected_at DESC
    `).bind(projectId, companyId).all(),
			db.prepare(`
      SELECT ar.id, ar.task_id, ar.requested_by, ar.approver_user_id,
             ar.approver_department_id, ar.status, ar.requested_at,
             ar.decided_at, ar.decision_remarks, ar.created_at,
             pt.task_name, pt.task_code,
             req_user.name as requested_by_name,
             app_user.name as approver_name,
             d.department_name as approver_dept_name
      FROM activity_approval_requests ar
      JOIN project_tasks pt ON pt.id = ar.task_id AND pt.company_id = ar.company_id
      LEFT JOIN users req_user ON req_user.id = ar.requested_by
      LEFT JOIN users app_user ON app_user.id = ar.approver_user_id
      LEFT JOIN departments d ON d.id = ar.approver_department_id
      WHERE ar.project_id = ? AND ar.company_id = ?
      ORDER BY ar.requested_at DESC
    `).bind(projectId, companyId).all(),
			db.prepare(`
      SELECT er.id, er.task_id, er.requirement_label, er.document_category,
             er.is_required, er.is_satisfied, er.satisfied_document_id,
             er.sort_order, er.created_at, er.updated_at,
             pt.task_name, pt.task_code
      FROM activity_evidence_requirements er
      JOIN project_tasks pt ON pt.id = er.task_id AND pt.company_id = er.company_id
      WHERE er.project_id = ? AND er.company_id = ?
      ORDER BY pt.sort_order ASC, er.sort_order ASC
    `).bind(projectId, companyId).all(),
			db.prepare(`
      SELECT predecessor_task_id, successor_task_id, dependency_type, lag_days
      FROM project_task_dependencies
      WHERE project_id = ? AND company_id = ?
    `).bind(projectId, companyId).all(),
			db.prepare(`SELECT name FROM users WHERE id = ?`).bind(project.created_by).first()
		]);
		const activities = activitiesResult?.results || [];
		const milestones = milestonesResult?.results || [];
		const customer = customerResult;
		const templateName = templateResult?.name || null;
		const calendarName = calendarResult?.name || null;
		const risks = risksResult?.results || [];
		const approvals = approvalsResult?.results || [];
		const evidence = evidenceResult?.results || [];
		const deps = depsResult?.results || [];
		const ownerName = ownerResult?.name || "Unknown";
		const taskNameMap = /* @__PURE__ */ new Map();
		activities.forEach((a) => taskNameMap.set(a.id, a.task_name));
		const predecessorMap = /* @__PURE__ */ new Map();
		deps.forEach((d) => {
			const list = predecessorMap.get(d.successor_task_id) || [];
			const predName = taskNameMap.get(d.predecessor_task_id) || d.predecessor_task_id;
			list.push(`${predName} (${d.dependency_type}${d.lag_days ? "+" + d.lag_days + "d" : ""})`);
			predecessorMap.set(d.successor_task_id, list);
		});
		const milestoneTaskMap = /* @__PURE__ */ new Map();
		milestones.forEach((m) => {
			if (m.task_id) milestoneTaskMap.set(m.task_id, m.milestone_name);
		});
		const evidenceTaskIds = /* @__PURE__ */ new Set();
		evidence.forEach((e) => {
			evidenceTaskIds.add(e.task_id);
		});
		const todayStr = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
		const activeActivities = activities.filter((a) => a.status === "in_progress").length;
		const overdueActivities = activities.filter((a) => a.planned_finish && a.planned_finish < todayStr && a.status !== "completed" && a.status !== "skipped").length;
		const criticalActivities = activities.filter((a) => a.is_critical === 1).length;
		const onTimeActivities = activities.filter((a) => a.status === "completed" && a.actual_finish && a.planned_finish && a.actual_finish <= a.planned_finish).length;
		const earlyActivities = activities.filter((a) => a.status === "completed" && a.actual_finish && a.planned_finish && a.actual_finish < a.planned_finish).length;
		const lateActivities = activities.filter((a) => a.status === "completed" && a.actual_finish && a.planned_finish && a.actual_finish > a.planned_finish).length;
		const notStartedActivities = activities.filter((a) => a.status === "not_started").length;
		let avgDelay = 0;
		const completedWithDates = activities.filter((a) => a.status === "completed" && a.actual_finish && a.planned_finish);
		if (completedWithDates.length > 0) {
			const totalDelay = completedWithDates.reduce((sum, a) => {
				const planned = new Date(a.planned_finish).getTime();
				const actual = new Date(a.actual_finish).getTime();
				return sum + Math.max(0, (actual - planned) / (1e3 * 60 * 60 * 24));
			}, 0);
			avgDelay = Math.round(totalDelay / completedWithDates.length * 10) / 10;
		}
		const health = calculateHealth(project, activities, todayStr);
		const daysRemaining = project.deadline ? Math.round((new Date(project.deadline).getTime() - new Date(todayStr).getTime()) / (1e3 * 60 * 60 * 24)) : null;
		const deptCounts = /* @__PURE__ */ new Map();
		activities.forEach((a) => {
			const dept = a.assigned_department || "Unassigned";
			deptCounts.set(dept, (deptCounts.get(dept) || 0) + 1);
		});
		const priorityCounts = {
			critical: 0,
			high: 0,
			medium: 0,
			low: 0
		};
		activities.forEach((a) => {
			const p = (a.priority || "medium").toLowerCase();
			if (p in priorityCounts) priorityCounts[p]++;
			else priorityCounts.medium++;
		});
		const onTimePct = project.completed_tasks > 0 ? Math.round(onTimeActivities / project.completed_tasks * 100) : 0;
		const wb = utils.book_new();
		buildSummarySheet(wb, project, {
			customer,
			templateName,
			calendarName,
			ownerName,
			health,
			activeActivities,
			overdueActivities,
			criticalActivities,
			onTimeActivities,
			earlyActivities,
			lateActivities,
			avgDelay,
			notStartedActivities,
			daysRemaining,
			deptCounts,
			priorityCounts,
			onTimePct,
			exportedBy: user.name || user.email,
			activities
		});
		buildTimeplanSheet(wb, activities, predecessorMap, milestoneTaskMap, todayStr, evidenceTaskIds);
		buildAssignmentsSheet(wb, activities, todayStr);
		buildMilestonesSheet(wb, milestones);
		buildRisksSheet(wb, risks);
		buildApprovalsSheet(wb, approvals, activities, evidenceTaskIds);
		buildEvidenceSheet(wb, evidence);
		const xlsxBuffer = writeSync(wb, {
			type: "array",
			bookType: "xlsx"
		});
		const dateStr = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
		return {
			success: true,
			data: {
				buffer: xlsxBuffer,
				filename: `MFGCAL_${project.project_number}_Project_Report_${dateStr}.xlsx`,
				contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
			}
		};
	} catch (e) {
		console.error("[ProjectReportExport] Generation error:", e?.message || e);
		return {
			success: false,
			error: "Export generation failed: " + (e?.message || "Unknown error")
		};
	}
}
function calculateHealth(project, activities, todayStr) {
	if (project.status === "completed") return "Completed";
	if (project.status === "on_hold") return "On Hold";
	const overdue = activities.filter((a) => a.planned_finish && a.planned_finish < todayStr && a.status !== "completed" && a.status !== "skipped").length;
	const total = activities.length;
	if (total === 0) return "On Track";
	const overdueRatio = overdue / total;
	if (overdueRatio > .2) return "Delayed";
	if (overdueRatio > .05) return "At Risk";
	return "On Track";
}
function buildSummarySheet(wb, project, ctx) {
	const rows = [];
	rows.push(["MFGCAL — PROJECT STATUS REPORT"]);
	rows.push([`Project: ${project.project_name}  |  No: ${project.project_number}  |  Customer: ${ctx.customer?.company_name || "—"}  |  Report Date: ${formatDate((/* @__PURE__ */ new Date()).toISOString().slice(0, 10))}`]);
	rows.push([]);
	rows.push(["KEY PERFORMANCE INDICATORS"]);
	rows.push([]);
	rows.push([
		"Overall Progress",
		`${project.progress_percentage}%`,
		"",
		"Project Health",
		ctx.health,
		"",
		"Total Tasks",
		String(project.total_tasks)
	]);
	rows.push([
		"Completed",
		String(project.completed_tasks),
		"",
		"In Progress",
		String(ctx.activeActivities),
		"",
		"Not Started",
		String(ctx.notStartedActivities)
	]);
	rows.push([
		"Overdue",
		String(ctx.overdueActivities),
		"",
		"Critical Tasks",
		String(ctx.criticalActivities),
		"",
		"On-Time %",
		`${ctx.onTimePct}%`
	]);
	rows.push([
		"Days Remaining",
		ctx.daysRemaining !== null ? String(ctx.daysRemaining) : "—",
		"",
		"Customer Deadline",
		formatDate(project.deadline),
		"",
		"Avg Delay (days)",
		String(ctx.avgDelay)
	]);
	rows.push([]);
	rows.push(["MANAGEMENT HIGHLIGHTS"]);
	rows.push([]);
	const progressIcon = project.progress_percentage >= 80 ? "✓" : "▶";
	rows.push([`${progressIcon}  Project Progress: ${project.progress_percentage}%`]);
	const healthIcon = ctx.health === "On Track" || ctx.health === "Completed" ? "✓" : "⚠";
	rows.push([`${healthIcon}  Project Health: ${ctx.health}`]);
	if (ctx.overdueActivities > 0) rows.push([`🔴  Overdue Tasks: ${ctx.overdueActivities}`]);
	const critPathItems = ctx.activities.filter((a) => a.is_critical === 1 && a.status !== "completed" && a.status !== "skipped");
	if (critPathItems.length > 0) rows.push([`⚠  Critical Path Tasks: ${critPathItems.length} remaining`]);
	rows.push([`✓  Completed Tasks: ${project.completed_tasks} of ${project.total_tasks}`]);
	const upcoming = ctx.activities.filter((a) => a.planned_finish && a.status !== "completed" && a.status !== "skipped").sort((a, b) => (a.planned_finish || "").localeCompare(b.planned_finish || ""));
	if (upcoming.length > 0) {
		const urgentTask = upcoming[0];
		const urgentDays = Math.round((new Date(urgentTask.planned_finish).getTime() - (/* @__PURE__ */ new Date()).getTime()) / (1e3 * 60 * 60 * 24));
		const dueText = urgentDays < 0 ? `${Math.abs(urgentDays)} days overdue` : `due in ${urgentDays} days`;
		rows.push([`⚠  Top Risk: ${urgentTask.task_name} ${dueText}`]);
	}
	const pendingApprovals = ctx.activities.filter((a) => a.requires_approval && a.status === "submitted").length;
	if (pendingApprovals > 0) rows.push([`⏳  Pending Approvals: ${pendingApprovals}`]);
	const completed = ctx.activities.filter((a) => a.status === "completed" && a.actual_finish).sort((a, b) => (b.actual_finish || "").localeCompare(a.actual_finish || ""));
	if (completed.length > 0) rows.push([`✓  Latest Completed: ${completed[0].task_name} (${formatDate(completed[0].actual_finish)})`]);
	rows.push([]);
	rows.push(["PROJECT SCHEDULE"]);
	rows.push([]);
	rows.push(["Planned Start", formatDate(project.planned_start_date)]);
	rows.push(["Actual Start", formatDate(project.actual_start_date)]);
	rows.push(["Planned Finish", formatDate(project.planned_end_date)]);
	rows.push(["Estimated Finish", formatDate(project.actual_end_date)]);
	rows.push(["Customer Deadline", formatDate(project.deadline)]);
	if (project.planned_end_date && project.actual_end_date) {
		const diff = Math.round((new Date(project.actual_end_date).getTime() - new Date(project.planned_end_date).getTime()) / (1e3 * 60 * 60 * 24));
		if (diff > 0) rows.push(["Schedule Variance", `${diff} days late`]);
		else if (diff < 0) rows.push(["Schedule Variance", `${Math.abs(diff)} days early`]);
		else rows.push(["Schedule Variance", "On schedule"]);
	} else if (project.planned_end_date) {
		const diff = Math.round(((/* @__PURE__ */ new Date()).getTime() - new Date(project.planned_end_date).getTime()) / (1e3 * 60 * 60 * 24));
		if (diff > 0 && project.status !== "completed") rows.push(["Schedule Variance", `${diff} days past planned finish`]);
		else rows.push(["Schedule Variance", "On schedule"]);
	}
	rows.push([]);
	rows.push(["CHARTS & ANALYTICS"]);
	rows.push([]);
	rows.push([
		"Task Status",
		"Count",
		"",
		"Priority",
		"Count",
		"",
		"Schedule",
		"Count"
	]);
	rows.push([
		"Completed",
		project.completed_tasks,
		"",
		"Critical",
		ctx.priorityCounts.critical,
		"",
		"Early",
		ctx.earlyActivities
	]);
	rows.push([
		"In Progress",
		ctx.activeActivities,
		"",
		"High",
		ctx.priorityCounts.high,
		"",
		"On Time",
		ctx.onTimeActivities - ctx.earlyActivities
	]);
	rows.push([
		"Not Started",
		ctx.notStartedActivities,
		"",
		"Medium",
		ctx.priorityCounts.medium,
		"",
		"Late",
		ctx.lateActivities
	]);
	rows.push([
		"Overdue",
		ctx.overdueActivities,
		"",
		"Low",
		ctx.priorityCounts.low,
		"",
		"",
		""
	]);
	rows.push([]);
	rows.push(["Department", "Tasks"]);
	for (const [dept, count] of Array.from(ctx.deptCounts.entries()).sort((a, b) => b[1] - a[1])) rows.push([dept, count]);
	rows.push([]);
	rows.push(["PROJECT DETAILS"]);
	rows.push([]);
	rows.push(["Field", "Value"]);
	rows.push(["Project Number", project.project_number]);
	rows.push(["Project Name", project.project_name]);
	rows.push(["Customer", ctx.customer?.company_name || "—"]);
	rows.push(["Project Status", formatStatus(project.status)]);
	rows.push(["Project Health", ctx.health]);
	rows.push(["Project Owner", ctx.ownerName]);
	rows.push(["Template", ctx.templateName || "—"]);
	rows.push(["Manufacturing Calendar", ctx.calendarName || "—"]);
	rows.push(["Overall Progress %", project.progress_percentage + "%"]);
	rows.push(["Total Activities", String(project.total_tasks)]);
	rows.push(["Completed Activities", String(project.completed_tasks)]);
	rows.push(["Active Activities", String(ctx.activeActivities)]);
	rows.push(["Overdue Activities", String(ctx.overdueActivities)]);
	rows.push(["Critical Activities", String(ctx.criticalActivities)]);
	rows.push(["On-Time Activities", String(ctx.onTimeActivities)]);
	rows.push(["Early Activities", String(ctx.earlyActivities)]);
	rows.push(["Late Activities", String(ctx.lateActivities)]);
	rows.push(["Average Delay (days)", String(ctx.avgDelay)]);
	rows.push([]);
	rows.push(["Export Date/Time", (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19)]);
	rows.push(["Exported By", ctx.exportedBy]);
	const ws = utils.aoa_to_sheet(rows);
	ws["!cols"] = [
		{ wch: 28 },
		{ wch: 20 },
		{ wch: 4 },
		{ wch: 20 },
		{ wch: 20 },
		{ wch: 4 },
		{ wch: 20 },
		{ wch: 20 }
	];
	ws["!merges"] = [{
		s: {
			r: 0,
			c: 0
		},
		e: {
			r: 0,
			c: 7
		}
	}, {
		s: {
			r: 1,
			c: 0
		},
		e: {
			r: 1,
			c: 7
		}
	}];
	utils.book_append_sheet(wb, ws, "Project Summary");
}
function buildTimeplanSheet(wb, activities, predecessorMap, milestoneTaskMap, todayStr, evidenceTaskIds) {
	const rows = [[
		"Activity ID",
		"Activity Code",
		"Activity Name",
		"Department",
		"Assigned To",
		"Status",
		"Priority",
		"Progress %",
		"Planned Start",
		"Planned Finish",
		"Actual Start",
		"Actual Finish",
		"Duration (days)",
		"Days Remaining",
		"Days Overdue",
		"Evidence Required",
		"Evidence Status",
		"Approval Required",
		"Approval Status",
		"Approval Department",
		"Dependencies",
		"Milestone",
		"Critical Path",
		"SLA (days)",
		"SLA Status",
		"Created Date",
		"Updated Date"
	]];
	for (const a of activities) {
		const daysRemaining = calculateDaysRemaining(a, todayStr);
		const daysOverdue = calculateDaysOverdue(a, todayStr);
		const depStr = predecessorMap.get(a.id)?.join("; ") || "—";
		const milestone = milestoneTaskMap.get(a.id) || "—";
		const slaStatus = calculateSlaStatus(a, todayStr);
		rows.push([
			a.id,
			a.task_code,
			a.task_name,
			a.assigned_department || "—",
			a.assigned_user_name || "—",
			formatStatus(a.status),
			formatPriority(a.priority),
			a.progress_percentage,
			formatDate(a.planned_start),
			formatDate(a.planned_finish),
			formatDate(a.actual_start),
			formatDate(a.actual_finish),
			a.estimated_duration_days,
			daysRemaining,
			daysOverdue,
			evidenceTaskIds.has(a.id) ? "Yes" : "No",
			evidenceTaskIds.has(a.id) ? a.status === "completed" ? "Complete" : "Pending" : "N/A",
			a.requires_approval ? "Yes" : "No",
			a.requires_approval ? formatApprovalStatus(a.status) : "N/A",
			a.approval_department_name || "—",
			depStr,
			milestone,
			a.is_critical ? "Yes" : "No",
			a.estimated_duration_days,
			slaStatus,
			formatDate(a.created_at),
			formatDate(a.updated_at)
		]);
	}
	const ws = utils.aoa_to_sheet(rows);
	ws["!cols"] = [
		{ wch: 12 },
		{ wch: 14 },
		{ wch: 32 },
		{ wch: 22 },
		{ wch: 20 },
		{ wch: 13 },
		{ wch: 10 },
		{ wch: 10 },
		{ wch: 12 },
		{ wch: 12 },
		{ wch: 12 },
		{ wch: 12 },
		{ wch: 10 },
		{ wch: 12 },
		{ wch: 12 },
		{ wch: 14 },
		{ wch: 14 },
		{ wch: 14 },
		{ wch: 14 },
		{ wch: 20 },
		{ wch: 40 },
		{ wch: 24 },
		{ wch: 12 },
		{ wch: 10 },
		{ wch: 12 },
		{ wch: 12 },
		{ wch: 12 }
	];
	ws["!freeze"] = {
		xSplit: 0,
		ySplit: 1
	};
	ws["!autofilter"] = { ref: `A1:AA${rows.length}` };
	utils.book_append_sheet(wb, ws, "Project Timeplan");
}
function buildAssignmentsSheet(wb, activities, todayStr) {
	const rows = [[
		"Activity",
		"Activity Code",
		"Department",
		"Assigned To",
		"Assignment Status",
		"Planned Start",
		"Planned Finish",
		"Status",
		"Progress %",
		"Priority",
		"Days Overdue",
		"Approval Status"
	]];
	for (const a of activities) {
		const daysOverdue = calculateDaysOverdue(a, todayStr);
		const assignmentStatus = a.assigned_user_id ? "Assigned" : a.assigned_department ? "Department Only" : "Unassigned";
		rows.push([
			a.task_name,
			a.task_code,
			a.assigned_department || "—",
			a.assigned_user_name || "—",
			assignmentStatus,
			formatDate(a.planned_start),
			formatDate(a.planned_finish),
			formatStatus(a.status),
			a.progress_percentage,
			formatPriority(a.priority),
			daysOverdue > 0 ? daysOverdue : "—",
			a.requires_approval ? formatApprovalStatus(a.status) : "N/A"
		]);
	}
	const ws = utils.aoa_to_sheet(rows);
	ws["!cols"] = [
		{ wch: 32 },
		{ wch: 14 },
		{ wch: 22 },
		{ wch: 20 },
		{ wch: 16 },
		{ wch: 12 },
		{ wch: 12 },
		{ wch: 13 },
		{ wch: 10 },
		{ wch: 10 },
		{ wch: 12 },
		{ wch: 14 }
	];
	ws["!freeze"] = {
		xSplit: 0,
		ySplit: 1
	};
	ws["!autofilter"] = { ref: `A1:L${rows.length}` };
	utils.book_append_sheet(wb, ws, "Assignments");
}
function buildMilestonesSheet(wb, milestones) {
	const rows = [[
		"Milestone",
		"Description",
		"Planned Date",
		"Actual Date",
		"Status",
		"Progress",
		"Critical",
		"Variance"
	]];
	if (milestones.length === 0) rows.push([
		"No milestones defined for this project",
		"",
		"",
		"",
		"",
		"",
		"",
		""
	]);
	else for (const m of milestones) {
		const variance = calculateMilestoneVariance(m);
		rows.push([
			m.milestone_name,
			m.task_name || "—",
			formatDate(m.planned_date),
			formatDate(m.actual_date),
			formatStatus(m.status),
			m.progress_percentage != null ? m.progress_percentage + "%" : "—",
			m.is_critical ? "Yes" : "No",
			variance
		]);
	}
	const ws = utils.aoa_to_sheet(rows);
	ws["!cols"] = [
		{ wch: 30 },
		{ wch: 30 },
		{ wch: 14 },
		{ wch: 14 },
		{ wch: 13 },
		{ wch: 10 },
		{ wch: 10 },
		{ wch: 16 }
	];
	ws["!freeze"] = {
		xSplit: 0,
		ySplit: 1
	};
	ws["!autofilter"] = { ref: `A1:H${rows.length}` };
	utils.book_append_sheet(wb, ws, "Milestones");
}
function buildRisksSheet(wb, risks) {
	const rows = [[
		"Risk",
		"Severity",
		"Status",
		"Related Activity",
		"Due Date",
		"Owner",
		"Description",
		"Mitigation",
		"Created Date",
		"Updated Date"
	]];
	if (risks.length === 0) rows.push([
		"No risks identified",
		"",
		"",
		"",
		"",
		"",
		"",
		"",
		"",
		""
	]);
	else for (const r of risks) rows.push([
		formatRiskSource(r.risk_source),
		formatStatus(r.risk_level),
		r.is_active ? "Active" : "Resolved",
		r.related_task_name || "—",
		formatDate(r.detected_at),
		"—",
		r.risk_reason || "—",
		r.impact_description || "—",
		formatDate(r.created_at),
		formatDate(r.updated_at)
	]);
	const ws = utils.aoa_to_sheet(rows);
	ws["!cols"] = [
		{ wch: 24 },
		{ wch: 10 },
		{ wch: 10 },
		{ wch: 30 },
		{ wch: 12 },
		{ wch: 16 },
		{ wch: 40 },
		{ wch: 40 },
		{ wch: 12 },
		{ wch: 12 }
	];
	ws["!freeze"] = {
		xSplit: 0,
		ySplit: 1
	};
	ws["!autofilter"] = { ref: `A1:J${rows.length}` };
	utils.book_append_sheet(wb, ws, "Risks & Health");
}
function buildApprovalsSheet(wb, approvals, activities, evidenceTaskIds) {
	const rows = [[
		"Activity",
		"Activity Code",
		"Approval Required",
		"Approval Department",
		"Approval Status",
		"Requested By",
		"Requested Date",
		"Decision By",
		"Decision Date",
		"Remarks",
		"Evidence Status"
	]];
	if (approvals.length === 0) {
		const approvalActivities = activities.filter((a) => a.requires_approval);
		if (approvalActivities.length === 0) rows.push([
			"No approval requirements defined",
			"",
			"",
			"",
			"",
			"",
			"",
			"",
			"",
			"",
			""
		]);
		else for (const a of approvalActivities) rows.push([
			a.task_name,
			a.task_code,
			"Yes",
			a.approval_department_name || "—",
			"Not Yet Requested",
			"—",
			"—",
			"—",
			"—",
			"—",
			evidenceTaskIds.has(a.id) ? "Required" : "N/A"
		]);
	} else for (const ar of approvals) {
		const activity = activities.find((a) => a.id === ar.task_id);
		rows.push([
			ar.task_name,
			ar.task_code,
			"Yes",
			ar.approver_dept_name || "—",
			formatStatus(ar.status),
			ar.requested_by_name || "—",
			formatDate(ar.requested_at),
			ar.approver_name || "—",
			formatDate(ar.decided_at),
			ar.decision_remarks || "—",
			activity && evidenceTaskIds.has(activity.id) ? activity.status === "completed" ? "Complete" : "Pending" : "N/A"
		]);
	}
	const ws = utils.aoa_to_sheet(rows);
	ws["!cols"] = [
		{ wch: 30 },
		{ wch: 14 },
		{ wch: 14 },
		{ wch: 22 },
		{ wch: 13 },
		{ wch: 18 },
		{ wch: 12 },
		{ wch: 18 },
		{ wch: 12 },
		{ wch: 30 },
		{ wch: 14 }
	];
	ws["!freeze"] = {
		xSplit: 0,
		ySplit: 1
	};
	ws["!autofilter"] = { ref: `A1:K${rows.length}` };
	utils.book_append_sheet(wb, ws, "Approvals");
}
function buildEvidenceSheet(wb, evidence) {
	const rows = [[
		"Activity",
		"Activity Code",
		"Evidence Name",
		"Evidence Type",
		"Submission Status",
		"Submitted By",
		"Submitted Date",
		"Verification Status",
		"Verified By",
		"Verified Date"
	]];
	if (evidence.length === 0) rows.push([
		"No evidence requirements defined",
		"",
		"",
		"",
		"",
		"",
		"",
		"",
		"",
		""
	]);
	else for (const e of evidence) rows.push([
		e.task_name,
		e.task_code,
		e.requirement_label,
		e.document_category || "—",
		e.is_satisfied ? "Submitted" : e.is_required ? "Pending (Required)" : "Pending (Optional)",
		"—",
		"—",
		e.is_satisfied ? "Verified" : "Not Submitted",
		"—",
		"—"
	]);
	const ws = utils.aoa_to_sheet(rows);
	ws["!cols"] = [
		{ wch: 30 },
		{ wch: 14 },
		{ wch: 28 },
		{ wch: 18 },
		{ wch: 18 },
		{ wch: 18 },
		{ wch: 12 },
		{ wch: 16 },
		{ wch: 18 },
		{ wch: 12 }
	];
	ws["!freeze"] = {
		xSplit: 0,
		ySplit: 1
	};
	ws["!autofilter"] = { ref: `A1:J${rows.length}` };
	utils.book_append_sheet(wb, ws, "Evidence");
}
function formatDate(d) {
	if (!d) return "—";
	try {
		const date = new Date(d);
		if (isNaN(date.getTime())) return "—";
		return date.toLocaleDateString("en-IN", {
			day: "2-digit",
			month: "short",
			year: "numeric"
		});
	} catch {
		return "—";
	}
}
function formatStatus(status) {
	if (!status) return "—";
	return status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}
function formatPriority(p) {
	if (!p) return "Medium";
	return p.charAt(0).toUpperCase() + p.slice(1);
}
function formatRiskSource(source) {
	if (!source) return "—";
	return source.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}
function formatApprovalStatus(activityStatus) {
	switch (activityStatus) {
		case "submitted": return "Pending";
		case "completed": return "Approved";
		default: return "Not Requested";
	}
}
function calculateDaysRemaining(a, todayStr) {
	if (a.status === "completed" || a.status === "skipped") return "—";
	if (!a.planned_finish) return "—";
	const diff = (new Date(a.planned_finish).getTime() - new Date(todayStr).getTime()) / (1e3 * 60 * 60 * 24);
	return Math.max(0, Math.round(diff));
}
function calculateDaysOverdue(a, todayStr) {
	if (a.status === "completed" || a.status === "skipped") return 0;
	if (!a.planned_finish) return 0;
	const diff = (new Date(todayStr).getTime() - new Date(a.planned_finish).getTime()) / (1e3 * 60 * 60 * 24);
	return Math.max(0, Math.round(diff));
}
function calculateSlaStatus(a, todayStr) {
	if (a.status === "completed" || a.status === "skipped") return "Complete";
	if (!a.planned_finish) return "—";
	const diff = (new Date(a.planned_finish).getTime() - new Date(todayStr).getTime()) / (1e3 * 60 * 60 * 24);
	if (diff < 0) return "Breached";
	if (diff <= 2) return "At Risk";
	return "On Track";
}
function calculateMilestoneVariance(m) {
	if (!m.planned_date) return "—";
	if (m.status === "reached" && m.actual_date) {
		const diff = (new Date(m.actual_date).getTime() - new Date(m.planned_date).getTime()) / (1e3 * 60 * 60 * 24);
		if (diff === 0) return "On time";
		if (diff < 0) return `${Math.abs(Math.round(diff))}d early`;
		return `${Math.round(diff)}d late`;
	}
	if (m.status === "missed") return "Missed";
	if (m.status === "skipped") return "Skipped";
	const today = /* @__PURE__ */ new Date();
	const diff = (new Date(m.planned_date).getTime() - today.getTime()) / (1e3 * 60 * 60 * 24);
	if (diff < 0) return `${Math.abs(Math.round(diff))}d overdue`;
	return `${Math.round(diff)}d remaining`;
}
//#endregion
//#region src/pages/workspace/api/project-report-export.ts
/**
* Project Report Export — REST API Endpoint
*
* Single endpoint for generating and downloading project Excel reports.
* Called by both the Overview "Download Project Report" and Activities "Export Timeplan" buttons.
*
* Endpoints:
*   GET ?project_id=<id>  — Generate and download .xlsx workbook
*
* Security:
*   - Session authentication required
*   - User must have 'exports' 'download' permission
*   - Project must belong to user's company_id
*   - Financial data gated by canViewFinancials()
*   - No SELECT * — explicit field selection in service layer
*   - Never trusts browser-supplied projectId without server verification
*/
var project_report_export_exports = /* @__PURE__ */ __exportAll({
	GET: () => GET,
	prerender: () => false
});
var GET = async ({ locals, url }) => {
	const user = locals.user;
	if (!user) return new Response(JSON.stringify({ error: "Unauthorized" }), {
		status: 401,
		headers: { "Content-Type": "application/json" }
	});
	if (!user.company_id) return new Response(JSON.stringify({ error: "No workspace" }), {
		status: 403,
		headers: { "Content-Type": "application/json" }
	});
	const projectId = url.searchParams.get("project_id");
	if (!projectId) return new Response(JSON.stringify({ error: "Missing required parameter: project_id" }), {
		status: 400,
		headers: { "Content-Type": "application/json" }
	});
	const db = env.DB;
	try {
		const result = await generateProjectReport(db, user, { projectId });
		if (!result.success) {
			const status = result.error?.includes("Forbidden") ? 403 : result.error?.includes("not found") ? 404 : 500;
			return new Response(JSON.stringify({ error: result.error }), {
				status,
				headers: { "Content-Type": "application/json" }
			});
		}
		const { buffer, filename, contentType } = result.data;
		return new Response(buffer, {
			status: 200,
			headers: {
				"Content-Type": contentType,
				"Content-Disposition": `attachment; filename="${filename}"`,
				"Cache-Control": "no-store, no-cache, must-revalidate",
				"X-Content-Type-Options": "nosniff"
			}
		});
	} catch (e) {
		console.error("[ProjectReportExport] Error:", e?.message || e);
		return new Response(JSON.stringify({ error: "Export failed: " + (e?.message || "Internal error") }), {
			status: 500,
			headers: { "Content-Type": "application/json" }
		});
	}
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/project-report-export@_@ts
var page = () => project_report_export_exports;
//#endregion
export { page };
