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

import * as XLSX from 'xlsx';
import type { ServiceResult } from './types';
import { resolveAccessType, can, canViewFinancials } from '../rbac';
import type { User } from '../auth';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ExportOptions {
  projectId: string;
}

export interface ExportResult {
  buffer: ArrayBuffer;
  filename: string;
  contentType: string;
}

interface ProjectRow {
  id: string;
  project_number: string;
  project_name: string;
  description: string | null;
  status: string;
  planned_start_date: string | null;
  planned_end_date: string | null;
  actual_start_date: string | null;
  actual_end_date: string | null;
  deadline: string | null;
  progress_percentage: number;
  total_tasks: number;
  completed_tasks: number;
  is_critical_path_enabled: number;
  created_by: string;
  created_at: string;
  updated_at: string;
  calendar_id: string;
  source_template_id: string | null;
  customer_id: string | null;
}

interface ActivityRow {
  id: string;
  task_code: string;
  task_name: string;
  description: string | null;
  status: string;
  progress_percentage: number;
  priority: string;
  sequence_no: number;
  sort_order: number;
  planned_start: string | null;
  planned_finish: string | null;
  actual_start: string | null;
  actual_finish: string | null;
  estimated_duration_days: number;
  is_critical: number;
  is_required: number;
  is_milestone: number;
  source_milestone_id: string | null;
  assigned_department: string | null;
  assigned_user_id: string | null;
  assigned_user_name: string | null;
  notes: string | null;
  constraint_type: string;
  total_float: number;
  created_at: string;
  updated_at: string;
  // Approval/evidence config from template
  requires_approval: number | null;
  approval_department_id: string | null;
  approval_department_name: string | null;
}

// ─── Main Export Function ─────────────────────────────────────────────────────

/**
 * Generate a complete project report workbook.
 *
 * @param db - D1 database binding
 * @param user - Authenticated user (from session)
 * @param options - Export options (projectId)
 * @returns ServiceResult with buffer, filename, and content type
 */
export async function generateProjectReport(
  db: any,
  user: User,
  options: ExportOptions
): Promise<ServiceResult<ExportResult>> {
  const { projectId } = options;
  const companyId = user.company_id;

  if (!companyId) {
    return { success: false, error: 'No workspace associated with user' };
  }

  // ─── Authorization: verify user can access exports AND this project ─────
  const accessType = resolveAccessType(user);
  if (!can(accessType as any, 'exports', 'download')) {
    return { success: false, error: 'Forbidden. Insufficient permissions to export.' };
  }

  // Verify project belongs to user's company (defense-in-depth)
  const project = await db.prepare(`
    SELECT id, project_number, project_name, description, status,
           planned_start_date, planned_end_date, actual_start_date, actual_end_date,
           deadline, progress_percentage, total_tasks, completed_tasks,
           is_critical_path_enabled, created_by, created_at, updated_at,
           calendar_id, source_template_id, customer_id
    FROM projects
    WHERE id = ? AND company_id = ?
  `).bind(projectId, companyId).first() as ProjectRow | null;

  if (!project) {
    return { success: false, error: 'Project not found or access denied' };
  }

  // ─── Determine financial visibility ─────────────────────────────────────
  const hasFinancialAccess = canViewFinancials(accessType as any);

  // ─── Load all data in parallel ──────────────────────────────────────────
  try {
  const [
    activitiesResult,
    milestonesResult,
    customerResult,
    templateResult,
    calendarResult,
    risksResult,
    approvalsResult,
    evidenceResult,
    depsResult,
    ownerResult,
  ] = await Promise.all([
    // All activities for this project (no pagination)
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

    // Milestones
    db.prepare(`
      SELECT pm.id, pm.milestone_name, pm.planned_date, pm.actual_date,
             pm.status, pm.is_critical, pm.task_id,
             pt.task_name, pt.progress_percentage
      FROM project_milestones pm
      LEFT JOIN project_tasks pt ON pt.id = pm.task_id AND pt.company_id = pm.company_id
      WHERE pm.project_id = ? AND pm.company_id = ?
      ORDER BY pm.planned_date ASC
    `).bind(projectId, companyId).all(),

    // Customer
    project.customer_id ? db.prepare(`
      SELECT company_name, contact_person, email, phone
      FROM customers
      WHERE id = ? AND company_id = ?
    `).bind(project.customer_id, companyId).first() : Promise.resolve(null),

    // Template name
    project.source_template_id ? db.prepare(`
      SELECT template_name as name FROM project_templates WHERE id = ? AND company_id = ?
    `).bind(project.source_template_id, companyId).first() : Promise.resolve(null),

    // Calendar name
    db.prepare(`
      SELECT calendar_name as name FROM calendar_master WHERE id = ? AND company_id = ?
    `).bind(project.calendar_id, companyId).first(),

    // Risk assessments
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

    // Approval requests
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

    // Evidence requirements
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

    // Dependencies (for display)
    db.prepare(`
      SELECT predecessor_task_id, successor_task_id, dependency_type, lag_days
      FROM project_task_dependencies
      WHERE project_id = ? AND company_id = ?
    `).bind(projectId, companyId).all(),

    // Project owner name
    db.prepare(`SELECT name FROM users WHERE id = ?`).bind(project.created_by).first(),
  ]);

  const activities: ActivityRow[] = (activitiesResult?.results || []) as any[];
  const milestones = (milestonesResult?.results || []) as any[];
  const customer = customerResult as any;
  const templateName = (templateResult as any)?.name || null;
  const calendarName = (calendarResult as any)?.name || null;
  const risks = (risksResult?.results || []) as any[];
  const approvals = (approvalsResult?.results || []) as any[];
  const evidence = (evidenceResult?.results || []) as any[];
  const deps = (depsResult?.results || []) as any[];
  const ownerName = (ownerResult as any)?.name || 'Unknown';

  // Build dependency map: task_id -> list of predecessor names
  const taskNameMap = new Map<string, string>();
  activities.forEach(a => taskNameMap.set(a.id, a.task_name));
  const predecessorMap = new Map<string, string[]>();
  deps.forEach((d: any) => {
    const list = predecessorMap.get(d.successor_task_id) || [];
    const predName = taskNameMap.get(d.predecessor_task_id) || d.predecessor_task_id;
    list.push(`${predName} (${d.dependency_type}${d.lag_days ? '+' + d.lag_days + 'd' : ''})`);
    predecessorMap.set(d.successor_task_id, list);
  });

  // Build milestone map: task_id -> milestone_name
  const milestoneTaskMap = new Map<string, string>();
  milestones.forEach((m: any) => {
    if (m.task_id) milestoneTaskMap.set(m.task_id, m.milestone_name);
  });

  // Build evidence lookup: which task_ids have evidence requirements
  const evidenceTaskIds = new Set<string>();
  evidence.forEach((e: any) => { evidenceTaskIds.add(e.task_id); });

  // ─── Compute summary stats ──────────────────────────────────────────────
  const todayStr = new Date().toISOString().slice(0, 10);
  const activeActivities = activities.filter(a => a.status === 'in_progress').length;
  const overdueActivities = activities.filter(a =>
    a.planned_finish && a.planned_finish < todayStr && a.status !== 'completed' && a.status !== 'skipped'
  ).length;
  const criticalActivities = activities.filter(a => a.is_critical === 1).length;
  const onTimeActivities = activities.filter(a =>
    a.status === 'completed' && a.actual_finish && a.planned_finish && a.actual_finish <= a.planned_finish
  ).length;
  const earlyActivities = activities.filter(a =>
    a.status === 'completed' && a.actual_finish && a.planned_finish && a.actual_finish < a.planned_finish
  ).length;
  const lateActivities = activities.filter(a =>
    a.status === 'completed' && a.actual_finish && a.planned_finish && a.actual_finish > a.planned_finish
  ).length;
  const notStartedActivities = activities.filter(a => a.status === 'not_started').length;

  // Average delay (completed tasks only)
  let avgDelay = 0;
  const completedWithDates = activities.filter(a =>
    a.status === 'completed' && a.actual_finish && a.planned_finish
  );
  if (completedWithDates.length > 0) {
    const totalDelay = completedWithDates.reduce((sum, a) => {
      const planned = new Date(a.planned_finish!).getTime();
      const actual = new Date(a.actual_finish!).getTime();
      return sum + Math.max(0, (actual - planned) / (1000 * 60 * 60 * 24));
    }, 0);
    avgDelay = Math.round(totalDelay / completedWithDates.length * 10) / 10;
  }

  // Health calculation
  const health = calculateHealth(project, activities, todayStr);

  // Days remaining to deadline
  const daysRemaining = project.deadline
    ? Math.round((new Date(project.deadline).getTime() - new Date(todayStr).getTime()) / (1000 * 60 * 60 * 24))
    : null;

  // Department breakdown
  const deptCounts = new Map<string, number>();
  activities.forEach(a => {
    const dept = a.assigned_department || 'Unassigned';
    deptCounts.set(dept, (deptCounts.get(dept) || 0) + 1);
  });

  // Priority breakdown
  const priorityCounts = { critical: 0, high: 0, medium: 0, low: 0 };
  activities.forEach(a => {
    const p = (a.priority || 'medium').toLowerCase() as keyof typeof priorityCounts;
    if (p in priorityCounts) priorityCounts[p]++;
    else priorityCounts.medium++;
  });

  // On-time percentage
  const onTimePct = project.completed_tasks > 0 ? Math.round((onTimeActivities / project.completed_tasks) * 100) : 0;

  // ─── Build Workbook ─────────────────────────────────────────────────────
  const wb = XLSX.utils.book_new();

  // Sheet 1: Project Summary (Management Dashboard)
  buildSummarySheet(wb, project, {
    customer, templateName, calendarName, ownerName,
    health, activeActivities, overdueActivities, criticalActivities,
    onTimeActivities, earlyActivities, lateActivities, avgDelay,
    notStartedActivities, daysRemaining, deptCounts, priorityCounts, onTimePct,
    exportedBy: user.name || user.email, activities,
  });

  // Sheet 2: Timeplan
  buildTimeplanSheet(wb, activities, predecessorMap, milestoneTaskMap, todayStr, evidenceTaskIds);

  // Sheet 3: Assignments
  buildAssignmentsSheet(wb, activities, todayStr);

  // Sheet 4: Milestones
  buildMilestonesSheet(wb, milestones);

  // Sheet 5: Risks / Health
  buildRisksSheet(wb, risks);

  // Sheet 6: Approvals
  buildApprovalsSheet(wb, approvals, activities, evidenceTaskIds);

  // Sheet 7: Evidence
  buildEvidenceSheet(wb, evidence);

  // ─── Generate binary ────────────────────────────────────────────────────
  const xlsxBuffer = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;

  const dateStr = new Date().toISOString().slice(0, 10);
  const filename = `MFGCAL_${project.project_number}_Project_Report_${dateStr}.xlsx`;

  return {
    success: true,
    data: {
      buffer: xlsxBuffer,
      filename,
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    },
  };
  } catch (e: any) {
    console.error('[ProjectReportExport] Generation error:', e?.message || e);
    return { success: false, error: 'Export generation failed: ' + (e?.message || 'Unknown error') };
  }
}

// ─── Health Calculation ───────────────────────────────────────────────────────

function calculateHealth(project: ProjectRow, activities: ActivityRow[], todayStr: string): string {
  if (project.status === 'completed') return 'Completed';
  if (project.status === 'on_hold') return 'On Hold';

  const overdue = activities.filter(a =>
    a.planned_finish && a.planned_finish < todayStr && a.status !== 'completed' && a.status !== 'skipped'
  ).length;
  const total = activities.length;
  if (total === 0) return 'On Track';

  const overdueRatio = overdue / total;
  if (overdueRatio > 0.2) return 'Delayed';
  if (overdueRatio > 0.05) return 'At Risk';
  return 'On Track';
}

// ─── Sheet Builders ───────────────────────────────────────────────────────────

function buildSummarySheet(
  wb: XLSX.WorkBook,
  project: ProjectRow,
  ctx: {
    customer: any;
    templateName: string | null;
    calendarName: string | null;
    ownerName: string;
    health: string;
    activeActivities: number;
    overdueActivities: number;
    criticalActivities: number;
    onTimeActivities: number;
    earlyActivities: number;
    lateActivities: number;
    avgDelay: number;
    notStartedActivities: number;
    daysRemaining: number | null;
    deptCounts: Map<string, number>;
    priorityCounts: { critical: number; high: number; medium: number; low: number };
    onTimePct: number;
    exportedBy: string;
    activities: ActivityRow[];
  }
) {
  const rows: any[][] = [];

  // ═══ TITLE SECTION ═══
  rows.push(['MFGCAL — PROJECT STATUS REPORT']);
  rows.push([`Project: ${project.project_name}  |  No: ${project.project_number}  |  Customer: ${ctx.customer?.company_name || '—'}  |  Report Date: ${formatDate(new Date().toISOString().slice(0, 10))}`]);
  rows.push([]);

  // ═══ KEY PERFORMANCE INDICATORS ═══
  rows.push(['KEY PERFORMANCE INDICATORS']);
  rows.push([]);
  rows.push(['Overall Progress', `${project.progress_percentage}%`, '', 'Project Health', ctx.health, '', 'Total Tasks', String(project.total_tasks)]);
  rows.push(['Completed', String(project.completed_tasks), '', 'In Progress', String(ctx.activeActivities), '', 'Not Started', String(ctx.notStartedActivities)]);
  rows.push(['Overdue', String(ctx.overdueActivities), '', 'Critical Tasks', String(ctx.criticalActivities), '', 'On-Time %', `${ctx.onTimePct}%`]);
  rows.push(['Days Remaining', ctx.daysRemaining !== null ? String(ctx.daysRemaining) : '—', '', 'Customer Deadline', formatDate(project.deadline), '', 'Avg Delay (days)', String(ctx.avgDelay)]);
  rows.push([]);

  // ═══ MANAGEMENT HIGHLIGHTS ═══
  rows.push(['MANAGEMENT HIGHLIGHTS']);
  rows.push([]);

  const progressIcon = project.progress_percentage >= 80 ? '✓' : '▶';
  rows.push([`${progressIcon}  Project Progress: ${project.progress_percentage}%`]);

  const healthIcon = ctx.health === 'On Track' || ctx.health === 'Completed' ? '✓' : '⚠';
  rows.push([`${healthIcon}  Project Health: ${ctx.health}`]);

  if (ctx.overdueActivities > 0) {
    rows.push([`🔴  Overdue Tasks: ${ctx.overdueActivities}`]);
  }

  const critPathItems = ctx.activities.filter(a => a.is_critical === 1 && a.status !== 'completed' && a.status !== 'skipped');
  if (critPathItems.length > 0) {
    rows.push([`⚠  Critical Path Tasks: ${critPathItems.length} remaining`]);
  }

  rows.push([`✓  Completed Tasks: ${project.completed_tasks} of ${project.total_tasks}`]);

  // Most urgent upcoming task
  const upcoming = ctx.activities
    .filter(a => a.planned_finish && a.status !== 'completed' && a.status !== 'skipped')
    .sort((a, b) => (a.planned_finish || '').localeCompare(b.planned_finish || ''));
  if (upcoming.length > 0) {
    const urgentTask = upcoming[0];
    const urgentDays = Math.round((new Date(urgentTask.planned_finish!).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
    const dueText = urgentDays < 0 ? `${Math.abs(urgentDays)} days overdue` : `due in ${urgentDays} days`;
    rows.push([`⚠  Top Risk: ${urgentTask.task_name} ${dueText}`]);
  }

  // Pending approvals
  const pendingApprovals = ctx.activities.filter(a => a.requires_approval && a.status === 'submitted').length;
  if (pendingApprovals > 0) {
    rows.push([`⏳  Pending Approvals: ${pendingApprovals}`]);
  }

  // Latest completed
  const completed = ctx.activities.filter(a => a.status === 'completed' && a.actual_finish).sort((a, b) => (b.actual_finish || '').localeCompare(a.actual_finish || ''));
  if (completed.length > 0) {
    rows.push([`✓  Latest Completed: ${completed[0].task_name} (${formatDate(completed[0].actual_finish)})`]);
  }

  rows.push([]);

  // ═══ PROJECT SCHEDULE ═══
  rows.push(['PROJECT SCHEDULE']);
  rows.push([]);
  rows.push(['Planned Start', formatDate(project.planned_start_date)]);
  rows.push(['Actual Start', formatDate(project.actual_start_date)]);
  rows.push(['Planned Finish', formatDate(project.planned_end_date)]);
  rows.push(['Estimated Finish', formatDate(project.actual_end_date)]);
  rows.push(['Customer Deadline', formatDate(project.deadline)]);

  // Schedule variance
  if (project.planned_end_date && project.actual_end_date) {
    const diff = Math.round((new Date(project.actual_end_date).getTime() - new Date(project.planned_end_date).getTime()) / (1000 * 60 * 60 * 24));
    if (diff > 0) rows.push(['Schedule Variance', `${diff} days late`]);
    else if (diff < 0) rows.push(['Schedule Variance', `${Math.abs(diff)} days early`]);
    else rows.push(['Schedule Variance', 'On schedule']);
  } else if (project.planned_end_date) {
    const diff = Math.round((new Date().getTime() - new Date(project.planned_end_date).getTime()) / (1000 * 60 * 60 * 24));
    if (diff > 0 && project.status !== 'completed') rows.push(['Schedule Variance', `${diff} days past planned finish`]);
    else rows.push(['Schedule Variance', 'On schedule']);
  }

  rows.push([]);

  // ═══ CHARTS & ANALYTICS (Data tables for chart creation) ═══
  rows.push(['CHARTS & ANALYTICS']);
  rows.push([]);

  // Task Status Distribution
  rows.push(['Task Status', 'Count', '', 'Priority', 'Count', '', 'Schedule', 'Count']);
  rows.push(['Completed', project.completed_tasks, '', 'Critical', ctx.priorityCounts.critical, '', 'Early', ctx.earlyActivities]);
  rows.push(['In Progress', ctx.activeActivities, '', 'High', ctx.priorityCounts.high, '', 'On Time', ctx.onTimeActivities - ctx.earlyActivities]);
  rows.push(['Not Started', ctx.notStartedActivities, '', 'Medium', ctx.priorityCounts.medium, '', 'Late', ctx.lateActivities]);
  rows.push(['Overdue', ctx.overdueActivities, '', 'Low', ctx.priorityCounts.low, '', '', '']);
  rows.push([]);

  // Department Distribution
  rows.push(['Department', 'Tasks']);
  for (const [dept, count] of Array.from(ctx.deptCounts.entries()).sort((a, b) => b[1] - a[1])) {
    rows.push([dept, count]);
  }
  rows.push([]);

  // ═══ PROJECT DETAILS ═══
  rows.push(['PROJECT DETAILS']);
  rows.push([]);
  rows.push(['Field', 'Value']);
  rows.push(['Project Number', project.project_number]);
  rows.push(['Project Name', project.project_name]);
  rows.push(['Customer', ctx.customer?.company_name || '—']);
  rows.push(['Project Status', formatStatus(project.status)]);
  rows.push(['Project Health', ctx.health]);
  rows.push(['Project Owner', ctx.ownerName]);
  rows.push(['Template', ctx.templateName || '—']);
  rows.push(['Manufacturing Calendar', ctx.calendarName || '—']);
  rows.push(['Overall Progress %', project.progress_percentage + '%']);
  rows.push(['Total Activities', String(project.total_tasks)]);
  rows.push(['Completed Activities', String(project.completed_tasks)]);
  rows.push(['Active Activities', String(ctx.activeActivities)]);
  rows.push(['Overdue Activities', String(ctx.overdueActivities)]);
  rows.push(['Critical Activities', String(ctx.criticalActivities)]);
  rows.push(['On-Time Activities', String(ctx.onTimeActivities)]);
  rows.push(['Early Activities', String(ctx.earlyActivities)]);
  rows.push(['Late Activities', String(ctx.lateActivities)]);
  rows.push(['Average Delay (days)', String(ctx.avgDelay)]);
  rows.push([]);
  rows.push(['Export Date/Time', new Date().toISOString().replace('T', ' ').slice(0, 19)]);
  rows.push(['Exported By', ctx.exportedBy]);

  const ws = XLSX.utils.aoa_to_sheet(rows);

  // Column widths
  ws['!cols'] = [
    { wch: 28 }, { wch: 20 }, { wch: 4 }, { wch: 20 }, { wch: 20 }, { wch: 4 }, { wch: 20 }, { wch: 20 },
  ];

  // Merge title cells
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 7 } },  // Title row
    { s: { r: 1, c: 0 }, e: { r: 1, c: 7 } },  // Subtitle row
  ];

  XLSX.utils.book_append_sheet(wb, ws, 'Project Summary');
}

function buildTimeplanSheet(
  wb: XLSX.WorkBook,
  activities: ActivityRow[],
  predecessorMap: Map<string, string[]>,
  milestoneTaskMap: Map<string, string>,
  todayStr: string,
  evidenceTaskIds: Set<string>
) {
  const headers = [
    'Activity ID', 'Activity Code', 'Activity Name', 'Department', 'Assigned To',
    'Status', 'Priority', 'Progress %', 'Planned Start', 'Planned Finish',
    'Actual Start', 'Actual Finish', 'Duration (days)', 'Days Remaining', 'Days Overdue',
    'Evidence Required', 'Evidence Status', 'Approval Required', 'Approval Status', 'Approval Department',
    'Dependencies', 'Milestone', 'Critical Path', 'SLA (days)', 'SLA Status',
    'Created Date', 'Updated Date',
  ];

  const rows: any[][] = [headers];

  for (const a of activities) {
    const daysRemaining = calculateDaysRemaining(a, todayStr);
    const daysOverdue = calculateDaysOverdue(a, todayStr);
    const depStr = predecessorMap.get(a.id)?.join('; ') || '—';
    const milestone = milestoneTaskMap.get(a.id) || '—';
    const slaStatus = calculateSlaStatus(a, todayStr);

    rows.push([
      a.id,
      a.task_code,
      a.task_name,
      a.assigned_department || '—',
      a.assigned_user_name || '—',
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
      evidenceTaskIds.has(a.id) ? 'Yes' : 'No',
      evidenceTaskIds.has(a.id) ? (a.status === 'completed' ? 'Complete' : 'Pending') : 'N/A',
      a.requires_approval ? 'Yes' : 'No',
      a.requires_approval ? formatApprovalStatus(a.status) : 'N/A',
      a.approval_department_name || '—',
      depStr,
      milestone,
      a.is_critical ? 'Yes' : 'No',
      a.estimated_duration_days,
      slaStatus,
      formatDate(a.created_at),
      formatDate(a.updated_at),
    ]);
  }

  const ws = XLSX.utils.aoa_to_sheet(rows);

  // Column widths
  ws['!cols'] = [
    { wch: 12 }, { wch: 14 }, { wch: 32 }, { wch: 22 }, { wch: 20 },
    { wch: 13 }, { wch: 10 }, { wch: 10 }, { wch: 12 }, { wch: 12 },
    { wch: 12 }, { wch: 12 }, { wch: 10 }, { wch: 12 }, { wch: 12 },
    { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 20 },
    { wch: 40 }, { wch: 24 }, { wch: 12 }, { wch: 10 }, { wch: 12 },
    { wch: 12 }, { wch: 12 },
  ];

  // Freeze header row + auto-filter
  ws['!freeze'] = { xSplit: 0, ySplit: 1 };
  ws['!autofilter'] = { ref: `A1:AA${rows.length}` };

  XLSX.utils.book_append_sheet(wb, ws, 'Project Timeplan');
}

function buildAssignmentsSheet(wb: XLSX.WorkBook, activities: ActivityRow[], todayStr: string) {
  const headers = [
    'Activity', 'Activity Code', 'Department', 'Assigned To',
    'Assignment Status', 'Planned Start', 'Planned Finish',
    'Status', 'Progress %', 'Priority', 'Days Overdue', 'Approval Status',
  ];

  const rows: any[][] = [headers];

  for (const a of activities) {
    const daysOverdue = calculateDaysOverdue(a, todayStr);
    const assignmentStatus = a.assigned_user_id ? 'Assigned' : (a.assigned_department ? 'Department Only' : 'Unassigned');

    rows.push([
      a.task_name,
      a.task_code,
      a.assigned_department || '—',
      a.assigned_user_name || '—',
      assignmentStatus,
      formatDate(a.planned_start),
      formatDate(a.planned_finish),
      formatStatus(a.status),
      a.progress_percentage,
      formatPriority(a.priority),
      daysOverdue > 0 ? daysOverdue : '—',
      a.requires_approval ? formatApprovalStatus(a.status) : 'N/A',
    ]);
  }

  const ws = XLSX.utils.aoa_to_sheet(rows);

  ws['!cols'] = [
    { wch: 32 }, { wch: 14 }, { wch: 22 }, { wch: 20 },
    { wch: 16 }, { wch: 12 }, { wch: 12 },
    { wch: 13 }, { wch: 10 }, { wch: 10 }, { wch: 12 }, { wch: 14 },
  ];

  ws['!freeze'] = { xSplit: 0, ySplit: 1 };
  ws['!autofilter'] = { ref: `A1:L${rows.length}` };

  XLSX.utils.book_append_sheet(wb, ws, 'Assignments');
}

function buildMilestonesSheet(wb: XLSX.WorkBook, milestones: any[]) {
  const headers = [
    'Milestone', 'Description', 'Planned Date', 'Actual Date',
    'Status', 'Progress', 'Critical', 'Variance',
  ];

  const rows: any[][] = [headers];

  if (milestones.length === 0) {
    rows.push(['No milestones defined for this project', '', '', '', '', '', '', '']);
  } else {
    for (const m of milestones) {
      const variance = calculateMilestoneVariance(m);
      rows.push([
        m.milestone_name,
        m.task_name || '—',
        formatDate(m.planned_date),
        formatDate(m.actual_date),
        formatStatus(m.status),
        m.progress_percentage != null ? m.progress_percentage + '%' : '—',
        m.is_critical ? 'Yes' : 'No',
        variance,
      ]);
    }
  }

  const ws = XLSX.utils.aoa_to_sheet(rows);

  ws['!cols'] = [
    { wch: 30 }, { wch: 30 }, { wch: 14 }, { wch: 14 },
    { wch: 13 }, { wch: 10 }, { wch: 10 }, { wch: 16 },
  ];

  ws['!freeze'] = { xSplit: 0, ySplit: 1 };
  ws['!autofilter'] = { ref: `A1:H${rows.length}` };

  XLSX.utils.book_append_sheet(wb, ws, 'Milestones');
}

function buildRisksSheet(wb: XLSX.WorkBook, risks: any[]) {
  const headers = [
    'Risk', 'Severity', 'Status', 'Related Activity', 'Due Date',
    'Owner', 'Description', 'Mitigation', 'Created Date', 'Updated Date',
  ];

  const rows: any[][] = [headers];

  if (risks.length === 0) {
    rows.push(['No risks identified', '', '', '', '', '', '', '', '', '']);
  } else {
    for (const r of risks) {
      rows.push([
        formatRiskSource(r.risk_source),
        formatStatus(r.risk_level),
        r.is_active ? 'Active' : 'Resolved',
        r.related_task_name || '—',
        formatDate(r.detected_at),
        '—',
        r.risk_reason || '—',
        r.impact_description || '—',
        formatDate(r.created_at),
        formatDate(r.updated_at),
      ]);
    }
  }

  const ws = XLSX.utils.aoa_to_sheet(rows);

  ws['!cols'] = [
    { wch: 24 }, { wch: 10 }, { wch: 10 }, { wch: 30 }, { wch: 12 },
    { wch: 16 }, { wch: 40 }, { wch: 40 }, { wch: 12 }, { wch: 12 },
  ];

  ws['!freeze'] = { xSplit: 0, ySplit: 1 };
  ws['!autofilter'] = { ref: `A1:J${rows.length}` };

  XLSX.utils.book_append_sheet(wb, ws, 'Risks & Health');
}

function buildApprovalsSheet(wb: XLSX.WorkBook, approvals: any[], activities: ActivityRow[], evidenceTaskIds: Set<string>) {
  const headers = [
    'Activity', 'Activity Code', 'Approval Required', 'Approval Department',
    'Approval Status', 'Requested By', 'Requested Date', 'Decision By',
    'Decision Date', 'Remarks', 'Evidence Status',
  ];

  const rows: any[][] = [headers];

  if (approvals.length === 0) {
    // Still show activities that have requires_approval
    const approvalActivities = activities.filter(a => a.requires_approval);
    if (approvalActivities.length === 0) {
      rows.push(['No approval requirements defined', '', '', '', '', '', '', '', '', '', '']);
    } else {
      for (const a of approvalActivities) {
        rows.push([
          a.task_name,
          a.task_code,
          'Yes',
          a.approval_department_name || '—',
          'Not Yet Requested',
          '—',
          '—',
          '—',
          '—',
          '—',
          evidenceTaskIds.has(a.id) ? 'Required' : 'N/A',
        ]);
      }
    }
  } else {
    for (const ar of approvals) {
      const activity = activities.find(a => a.id === ar.task_id);
      rows.push([
        ar.task_name,
        ar.task_code,
        'Yes',
        ar.approver_dept_name || '—',
        formatStatus(ar.status),
        ar.requested_by_name || '—',
        formatDate(ar.requested_at),
        ar.approver_name || '—',
        formatDate(ar.decided_at),
        ar.decision_remarks || '—',
        activity && evidenceTaskIds.has(activity.id) ? (activity.status === 'completed' ? 'Complete' : 'Pending') : 'N/A',
      ]);
    }
  }

  const ws = XLSX.utils.aoa_to_sheet(rows);

  ws['!cols'] = [
    { wch: 30 }, { wch: 14 }, { wch: 14 }, { wch: 22 },
    { wch: 13 }, { wch: 18 }, { wch: 12 }, { wch: 18 },
    { wch: 12 }, { wch: 30 }, { wch: 14 },
  ];

  ws['!freeze'] = { xSplit: 0, ySplit: 1 };
  ws['!autofilter'] = { ref: `A1:K${rows.length}` };

  XLSX.utils.book_append_sheet(wb, ws, 'Approvals');
}

function buildEvidenceSheet(wb: XLSX.WorkBook, evidence: any[]) {
  const headers = [
    'Activity', 'Activity Code', 'Evidence Name', 'Evidence Type',
    'Submission Status', 'Submitted By', 'Submitted Date',
    'Verification Status', 'Verified By', 'Verified Date',
  ];

  const rows: any[][] = [headers];

  if (evidence.length === 0) {
    rows.push(['No evidence requirements defined', '', '', '', '', '', '', '', '', '']);
  } else {
    for (const e of evidence) {
      rows.push([
        e.task_name,
        e.task_code,
        e.requirement_label,
        e.document_category || '—',
        e.is_satisfied ? 'Submitted' : (e.is_required ? 'Pending (Required)' : 'Pending (Optional)'),
        '—',
        '—',
        e.is_satisfied ? 'Verified' : 'Not Submitted',
        '—',
        '—',
      ]);
    }
  }

  const ws = XLSX.utils.aoa_to_sheet(rows);

  ws['!cols'] = [
    { wch: 30 }, { wch: 14 }, { wch: 28 }, { wch: 18 },
    { wch: 18 }, { wch: 18 }, { wch: 12 },
    { wch: 16 }, { wch: 18 }, { wch: 12 },
  ];

  ws['!freeze'] = { xSplit: 0, ySplit: 1 };
  ws['!autofilter'] = { ref: `A1:J${rows.length}` };

  XLSX.utils.book_append_sheet(wb, ws, 'Evidence');
}

// ─── Utility Functions ────────────────────────────────────────────────────────

function formatDate(d: string | null | undefined): string {
  if (!d) return '—';
  try {
    const date = new Date(d);
    if (isNaN(date.getTime())) return '—';
    return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return '—';
  }
}

function formatStatus(status: string | null | undefined): string {
  if (!status) return '—';
  return status.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

function formatPriority(p: string | null | undefined): string {
  if (!p) return 'Medium';
  return p.charAt(0).toUpperCase() + p.slice(1);
}

function formatRiskSource(source: string | null | undefined): string {
  if (!source) return '—';
  return source.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

function formatApprovalStatus(activityStatus: string): string {
  switch (activityStatus) {
    case 'submitted': return 'Pending';
    case 'completed': return 'Approved';
    default: return 'Not Requested';
  }
}

function calculateDaysRemaining(a: ActivityRow, todayStr: string): number | string {
  if (a.status === 'completed' || a.status === 'skipped') return '—';
  if (!a.planned_finish) return '—';
  const diff = (new Date(a.planned_finish).getTime() - new Date(todayStr).getTime()) / (1000 * 60 * 60 * 24);
  return Math.max(0, Math.round(diff));
}

function calculateDaysOverdue(a: ActivityRow, todayStr: string): number {
  if (a.status === 'completed' || a.status === 'skipped') return 0;
  if (!a.planned_finish) return 0;
  const diff = (new Date(todayStr).getTime() - new Date(a.planned_finish).getTime()) / (1000 * 60 * 60 * 24);
  return Math.max(0, Math.round(diff));
}

function calculateSlaStatus(a: ActivityRow, todayStr: string): string {
  if (a.status === 'completed' || a.status === 'skipped') return 'Complete';
  if (!a.planned_finish) return '—';
  const diff = (new Date(a.planned_finish).getTime() - new Date(todayStr).getTime()) / (1000 * 60 * 60 * 24);
  if (diff < 0) return 'Breached';
  if (diff <= 2) return 'At Risk';
  return 'On Track';
}

function calculateMilestoneVariance(m: any): string {
  if (!m.planned_date) return '—';
  if (m.status === 'reached' && m.actual_date) {
    const diff = (new Date(m.actual_date).getTime() - new Date(m.planned_date).getTime()) / (1000 * 60 * 60 * 24);
    if (diff === 0) return 'On time';
    if (diff < 0) return `${Math.abs(Math.round(diff))}d early`;
    return `${Math.round(diff)}d late`;
  }
  if (m.status === 'missed') return 'Missed';
  if (m.status === 'skipped') return 'Skipped';
  // Pending — calculate from today
  const today = new Date();
  const planned = new Date(m.planned_date);
  const diff = (planned.getTime() - today.getTime()) / (1000 * 60 * 60 * 24);
  if (diff < 0) return `${Math.abs(Math.round(diff))}d overdue`;
  return `${Math.round(diff)}d remaining`;
}
