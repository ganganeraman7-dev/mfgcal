/**
 * Project Report Export Service — Professional Management-Grade Excel Report
 *
 * Single reusable service for generating complete project status reports.
 * Called by the "Download Project Report" button in the project header.
 *
 * Output: SpreadsheetML (.xls) with full professional styling — bold headers,
 * dark header fills, borders, alternating row shading, RAG status colours,
 * professional typography, and management-grade layout.
 *
 * Architecture:
 *   - Server-side authorization (never trust client)
 *   - Full project data export (not limited by UI pagination/filters)
 *   - Multi-sheet workbook: Executive Summary, Department Progress,
 *     Management Attention, Activity Details, Milestones, Risks, Approvals, Evidence
 *   - Financial data gated by canViewFinancials()
 *   - company_id isolation on every query
 *   - No SELECT * — explicit field selection
 *
 * Platform Service compliance:
 *   - All operations scoped by company_id
 *   - Read-only (no mutations)
 *   - Reuses existing RBAC helpers
 *   - Zero additional dependencies (pure string XML)
 */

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
  requires_approval: number | null;
  approval_department_id: string | null;
  approval_department_name: string | null;
}

// ─── Main Export Function ─────────────────────────────────────────────────────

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

  // ─── Authorization ──────────────────────────────────────────────────────
  const accessType = resolveAccessType(user);
  if (!can(accessType as any, 'exports', 'download')) {
    return { success: false, error: 'Forbidden. Insufficient permissions to export.' };
  }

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

  const hasFinancialAccess = canViewFinancials(accessType as any);

  // ─── Load all data in parallel (unchanged from original) ────────────────
  try {
  const [
    activitiesResult, milestonesResult, customerResult, templateResult,
    calendarResult, risksResult, approvalsResult, evidenceResult,
    depsResult, ownerResult,
  ] = await Promise.all([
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
      FROM customers WHERE id = ? AND company_id = ?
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

  // Build dependency map
  const taskNameMap = new Map<string, string>();
  activities.forEach(a => taskNameMap.set(a.id, a.task_name));
  const predecessorMap = new Map<string, string[]>();
  deps.forEach((d: any) => {
    const list = predecessorMap.get(d.successor_task_id) || [];
    const predName = taskNameMap.get(d.predecessor_task_id) || d.predecessor_task_id;
    list.push(`${predName} (${d.dependency_type}${d.lag_days ? '+' + d.lag_days + 'd' : ''})`);
    predecessorMap.set(d.successor_task_id, list);
  });

  const milestoneTaskMap = new Map<string, string>();
  milestones.forEach((m: any) => { if (m.task_id) milestoneTaskMap.set(m.task_id, m.milestone_name); });

  const evidenceTaskIds = new Set<string>();
  evidence.forEach((e: any) => { evidenceTaskIds.add(e.task_id); });

  // ─── Compute summary stats (unchanged) ──────────────────────────────────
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
  const blockedActivities = activities.filter(a => a.status === 'blocked').length;
  const skippedActivities = activities.filter(a => a.status === 'skipped').length;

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

  const health = calculateHealth(project, activities, todayStr);

  const daysRemaining = project.deadline
    ? Math.round((new Date(project.deadline).getTime() - new Date(todayStr).getTime()) / (1000 * 60 * 60 * 24))
    : null;

  const deptCounts = new Map<string, number>();
  activities.forEach(a => {
    const dept = a.assigned_department || 'Unassigned';
    deptCounts.set(dept, (deptCounts.get(dept) || 0) + 1);
  });

  const priorityCounts = { critical: 0, high: 0, medium: 0, low: 0 };
  activities.forEach(a => {
    const p = (a.priority || 'medium').toLowerCase() as keyof typeof priorityCounts;
    if (p in priorityCounts) priorityCounts[p]++;
    else priorityCounts.medium++;
  });

  const onTimePct = project.completed_tasks > 0 ? Math.round((onTimeActivities / project.completed_tasks) * 100) : 0;

  // ─── Management-grade derived metrics (from already-retrieved data only) ──
  const forecastFinish = deriveForecastFinish(project, activities);          // Current Schedule Forecast
  const baselineFinish = project.planned_end_date;                           // Baseline / Planned finish
  const customerDeadline = project.deadline;                                 // Customer commitment date
  const customerFloat = deriveCustomerFloat(customerDeadline, forecastFinish);
  const commitmentStatus = deriveCommitmentStatus(customerFloat);
  const forecastVariance = (baselineFinish && forecastFinish)
    ? daysBetween(baselineFinish, forecastFinish) // + = late, - = early
    : null;

  // Task execution health (RED/AMBER/GREEN) — distinct from project/customer views.
  const taskHealthLevel = overdueActivities === 0 ? 'GREEN'
    : (overdueActivities / Math.max(1, activities.length)) > 0.2 ? 'RED' : 'AMBER';
  // Project schedule health — forecast vs planned finish.
  const projectScheduleLevel = (forecastVariance === null) ? 'UNKNOWN'
    : forecastVariance <= 0 ? 'GREEN' : forecastVariance <= 5 ? 'AMBER' : 'RED';
  // Customer commitment health — derived from customer float.
  const customerCommitmentLevel = (customerFloat === null) ? 'UNKNOWN'
    : customerFloat < 0 ? 'RED' : customerFloat <= 3 ? 'RED' : customerFloat <= 10 ? 'AMBER' : 'GREEN';

  // ─── Build SpreadsheetML XML Workbook ───────────────────────────────────
  const ctx = {
    customer, templateName, calendarName, ownerName, health,
    activeActivities, overdueActivities, criticalActivities,
    onTimeActivities, earlyActivities, lateActivities, avgDelay,
    notStartedActivities, blockedActivities, skippedActivities,
    daysRemaining, deptCounts, priorityCounts, onTimePct,
    exportedBy: user.name || user.email, activities,
    milestones, risks, approvals, evidence,
    predecessorMap, milestoneTaskMap, evidenceTaskIds, todayStr,
    // Management-grade derived metrics
    forecastFinish, baselineFinish, customerDeadline, customerFloat,
    commitmentStatus, forecastVariance,
    taskHealthLevel, projectScheduleLevel, customerCommitmentLevel,
    hasDependencies: deps.length > 0,
  };

  const xml = buildSpreadsheetML(project, ctx);
  const encoder = new TextEncoder();
  const buffer = encoder.encode(xml).buffer;

  const dateStr = new Date().toISOString().slice(0, 10);
  // SpreadsheetML 2003 content. The correct extension for this format is .xml —
  // Excel opens it natively and, because the extension matches the actual content
  // format (xlXMLSpreadsheet), it does NOT raise the "file format and extension
  // don't match" warning that a .xls extension would trigger for XML content.
  const filename = `MFGCAL_${project.project_number}_Project_Report_${dateStr}.xml`;

  return {
    success: true,
    data: {
      buffer,
      filename,
      contentType: 'application/vnd.ms-excel',
    },
  };
  } catch (e: any) {
    console.error('[ProjectReportExport] Generation error:', e?.message || e);
    return { success: false, error: 'Export generation failed: ' + (e?.message || 'Unknown error') };
  }
}

// ─── Health Calculation (unchanged) ───────────────────────────────────────────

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

// ═══════════════════════════════════════════════════════════════════════════════
// SpreadsheetML XML Generation Engine — Professional Management Report
// ═══════════════════════════════════════════════════════════════════════════════

function buildSpreadsheetML(project: ProjectRow, ctx: any): string {
  const sheets: string[] = [];

  sheets.push(buildExecutiveSummarySheet(project, ctx));
  sheets.push(buildDepartmentProgressSheet(project, ctx));
  sheets.push(buildManagementAttentionSheet(project, ctx));
  sheets.push(buildPlannedVsActualSheet(project, ctx));
  sheets.push(buildActivityDetailsSheet(project, ctx));
  sheets.push(buildMilestonesSheetXml(ctx));
  sheets.push(buildRisksSheetXml(ctx));
  sheets.push(buildApprovalsSheetXml(ctx));
  sheets.push(buildEvidenceSheetXml(ctx));

  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:html="http://www.w3.org/TR/REC-html40">
 <DocumentProperties xmlns="urn:schemas-microsoft-com:office:office">
  <Title>MFGCAL Project Report — ${esc(project.project_name)}</Title>
  <Subject>Project Status Report</Subject>
  <Author>${esc(ctx.exportedBy)}</Author>
  <Created>${new Date().toISOString()}</Created>
 </DocumentProperties>
 <ExcelWorkbook xmlns="urn:schemas-microsoft-com:office:excel">
  <WindowHeight>12000</WindowHeight>
  <WindowWidth>18000</WindowWidth>
  <ProtectStructure>False</ProtectStructure>
  <ProtectWindows>False</ProtectWindows>
 </ExcelWorkbook>
 <Styles>
  ${STYLES}
 </Styles>
 ${sheets.join('\n')}
</Workbook>`;
}

// ─── Style Definitions ────────────────────────────────────────────────────────
// Professional management-report styles with consistent colours

const STYLES = `
  <!-- Base -->
  <Style ss:ID="Default" ss:Name="Normal">
   <Alignment ss:Vertical="Center" ss:WrapText="1"/>
   <Font ss:FontName="Calibri" ss:Size="10" ss:Color="#333333"/>
   <Interior/>
   <NumberFormat/>
   <Protection/>
  </Style>

  <!-- Report Title (large, bold, dark blue) -->
  <Style ss:ID="sTitle">
   <Alignment ss:Horizontal="Left" ss:Vertical="Center"/>
   <Font ss:FontName="Calibri" ss:Size="18" ss:Color="#1B3A5C" ss:Bold="1"/>
   <Interior ss:Color="#FFFFFF" ss:Pattern="Solid"/>
  </Style>

  <!-- Report Subtitle -->
  <Style ss:ID="sSubtitle">
   <Alignment ss:Horizontal="Left" ss:Vertical="Center"/>
   <Font ss:FontName="Calibri" ss:Size="11" ss:Color="#666666"/>
   <Interior ss:Color="#FFFFFF" ss:Pattern="Solid"/>
  </Style>

  <!-- Section Header (dark navy background, white bold text) -->
  <Style ss:ID="sSection">
   <Alignment ss:Horizontal="Left" ss:Vertical="Center"/>
   <Font ss:FontName="Calibri" ss:Size="12" ss:Color="#FFFFFF" ss:Bold="1"/>
   <Interior ss:Color="#1B3A5C" ss:Pattern="Solid"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#1B3A5C"/>
   </Borders>
  </Style>

  <!-- Table Header (dark slate, white bold) -->
  <Style ss:ID="sHeader">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/>
   <Font ss:FontName="Calibri" ss:Size="10" ss:Color="#FFFFFF" ss:Bold="1"/>
   <Interior ss:Color="#2D3748" ss:Pattern="Solid"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#1A202C"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#4A5568"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#4A5568"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#1A202C"/>
   </Borders>
  </Style>

  <!-- Table Header Left-aligned -->
  <Style ss:ID="sHeaderL">
   <Alignment ss:Horizontal="Left" ss:Vertical="Center" ss:WrapText="1"/>
   <Font ss:FontName="Calibri" ss:Size="10" ss:Color="#FFFFFF" ss:Bold="1"/>
   <Interior ss:Color="#2D3748" ss:Pattern="Solid"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#1A202C"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#4A5568"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#4A5568"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#1A202C"/>
   </Borders>
  </Style>

  <!-- Data Row (white background) -->
  <Style ss:ID="sRow">
   <Alignment ss:Vertical="Center" ss:WrapText="1"/>
   <Font ss:FontName="Calibri" ss:Size="10" ss:Color="#333333"/>
   <Interior ss:Color="#FFFFFF" ss:Pattern="Solid"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
   </Borders>
  </Style>

  <!-- Data Row Center-aligned -->
  <Style ss:ID="sRowC">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/>
   <Font ss:FontName="Calibri" ss:Size="10" ss:Color="#333333"/>
   <Interior ss:Color="#FFFFFF" ss:Pattern="Solid"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
   </Borders>
  </Style>

  <!-- Alternating Row (light grey) -->
  <Style ss:ID="sRowAlt">
   <Alignment ss:Vertical="Center" ss:WrapText="1"/>
   <Font ss:FontName="Calibri" ss:Size="10" ss:Color="#333333"/>
   <Interior ss:Color="#F7FAFC" ss:Pattern="Solid"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
   </Borders>
  </Style>

  <!-- Alternating Row Center -->
  <Style ss:ID="sRowAltC">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/>
   <Font ss:FontName="Calibri" ss:Size="10" ss:Color="#333333"/>
   <Interior ss:Color="#F7FAFC" ss:Pattern="Solid"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
   </Borders>
  </Style>

  <!-- KPI Label -->
  <Style ss:ID="sKpiLabel">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Font ss:FontName="Calibri" ss:Size="9" ss:Color="#718096"/>
   <Interior ss:Color="#F7FAFC" ss:Pattern="Solid"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E0"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E0"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E0"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E0"/>
   </Borders>
  </Style>

  <!-- KPI Value (large bold) -->
  <Style ss:ID="sKpiValue">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Font ss:FontName="Calibri" ss:Size="16" ss:Color="#1B3A5C" ss:Bold="1"/>
   <Interior ss:Color="#FFFFFF" ss:Pattern="Solid"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E0"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E0"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E0"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E0"/>
   </Borders>
  </Style>

  <!-- Info Label (left-aligned, bold) -->
  <Style ss:ID="sInfoLabel">
   <Alignment ss:Horizontal="Left" ss:Vertical="Center"/>
   <Font ss:FontName="Calibri" ss:Size="10" ss:Color="#4A5568" ss:Bold="1"/>
   <Interior ss:Color="#F7FAFC" ss:Pattern="Solid"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
   </Borders>
  </Style>

  <!-- Info Value -->
  <Style ss:ID="sInfoValue">
   <Alignment ss:Horizontal="Left" ss:Vertical="Center"/>
   <Font ss:FontName="Calibri" ss:Size="10" ss:Color="#1A202C"/>
   <Interior ss:Color="#FFFFFF" ss:Pattern="Solid"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
   </Borders>
  </Style>

  <!-- STATUS: Green (Completed, On Track) -->
  <Style ss:ID="sGreen">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Font ss:FontName="Calibri" ss:Size="10" ss:Color="#276749" ss:Bold="1"/>
   <Interior ss:Color="#F0FFF4" ss:Pattern="Solid"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#C6F6D5"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#C6F6D5"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#C6F6D5"/>
   </Borders>
  </Style>

  <Style ss:ID="sGreenAlt">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Font ss:FontName="Calibri" ss:Size="10" ss:Color="#276749" ss:Bold="1"/>
   <Interior ss:Color="#E6FFED" ss:Pattern="Solid"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#C6F6D5"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#C6F6D5"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#C6F6D5"/>
   </Borders>
  </Style>

  <!-- STATUS: Amber (At Risk, In Progress) -->
  <Style ss:ID="sAmber">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Font ss:FontName="Calibri" ss:Size="10" ss:Color="#975A16" ss:Bold="1"/>
   <Interior ss:Color="#FFFFF0" ss:Pattern="Solid"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#FEFCBF"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#FEFCBF"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#FEFCBF"/>
   </Borders>
  </Style>

  <Style ss:ID="sAmberAlt">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Font ss:FontName="Calibri" ss:Size="10" ss:Color="#975A16" ss:Bold="1"/>
   <Interior ss:Color="#FEFCE8" ss:Pattern="Solid"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#FEFCBF"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#FEFCBF"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#FEFCBF"/>
   </Borders>
  </Style>

  <!-- STATUS: Red (Delayed, Overdue, Critical) -->
  <Style ss:ID="sRed">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Font ss:FontName="Calibri" ss:Size="10" ss:Color="#9B2C2C" ss:Bold="1"/>
   <Interior ss:Color="#FFF5F5" ss:Pattern="Solid"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#FED7D7"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#FED7D7"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#FED7D7"/>
   </Borders>
  </Style>

  <Style ss:ID="sRedAlt">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Font ss:FontName="Calibri" ss:Size="10" ss:Color="#9B2C2C" ss:Bold="1"/>
   <Interior ss:Color="#FEE2E2" ss:Pattern="Solid"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#FED7D7"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#FED7D7"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#FED7D7"/>
   </Borders>
  </Style>

  <!-- STATUS: Blue (Informational) -->
  <Style ss:ID="sBlue">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Font ss:FontName="Calibri" ss:Size="10" ss:Color="#2B6CB0" ss:Bold="1"/>
   <Interior ss:Color="#EBF8FF" ss:Pattern="Solid"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#BEE3F8"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#BEE3F8"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#BEE3F8"/>
   </Borders>
  </Style>

  <!-- STATUS: Grey (Not Started, Pending, N/A) -->
  <Style ss:ID="sGrey">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Font ss:FontName="Calibri" ss:Size="10" ss:Color="#718096"/>
   <Interior ss:Color="#F7FAFC" ss:Pattern="Solid"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
   </Borders>
  </Style>

  <!-- Large KPI status-coloured -->
  <Style ss:ID="sKpiGreen">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Font ss:FontName="Calibri" ss:Size="16" ss:Color="#276749" ss:Bold="1"/>
   <Interior ss:Color="#F0FFF4" ss:Pattern="Solid"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#C6F6D5"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#C6F6D5"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#C6F6D5"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#C6F6D5"/>
   </Borders>
  </Style>

  <Style ss:ID="sKpiAmber">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Font ss:FontName="Calibri" ss:Size="16" ss:Color="#975A16" ss:Bold="1"/>
   <Interior ss:Color="#FFFFF0" ss:Pattern="Solid"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#FEFCBF"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#FEFCBF"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#FEFCBF"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#FEFCBF"/>
   </Borders>
  </Style>

  <Style ss:ID="sKpiRed">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Font ss:FontName="Calibri" ss:Size="16" ss:Color="#9B2C2C" ss:Bold="1"/>
   <Interior ss:Color="#FFF5F5" ss:Pattern="Solid"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#FED7D7"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#FED7D7"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#FED7D7"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#FED7D7"/>
   </Borders>
  </Style>

  <!-- Progress bar cell (bold, dark) -->
  <Style ss:ID="sBold">
   <Alignment ss:Horizontal="Left" ss:Vertical="Center"/>
   <Font ss:FontName="Calibri" ss:Size="10" ss:Color="#1A202C" ss:Bold="1"/>
   <Interior ss:Color="#FFFFFF" ss:Pattern="Solid"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
   </Borders>
  </Style>

  <Style ss:ID="sBoldAlt">
   <Alignment ss:Horizontal="Left" ss:Vertical="Center"/>
   <Font ss:FontName="Calibri" ss:Size="10" ss:Color="#1A202C" ss:Bold="1"/>
   <Interior ss:Color="#F7FAFC" ss:Pattern="Solid"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
   </Borders>
  </Style>

  <!-- Spacer row -->
  <Style ss:ID="sSpacer">
   <Interior ss:Color="#FFFFFF" ss:Pattern="Solid"/>
  </Style>

  <!-- Percentage format -->
  <Style ss:ID="sPct">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Font ss:FontName="Calibri" ss:Size="10" ss:Color="#333333"/>
   <Interior ss:Color="#FFFFFF" ss:Pattern="Solid"/>
   <NumberFormat ss:Format="0%"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
   </Borders>
  </Style>

  <Style ss:ID="sPctAlt">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Font ss:FontName="Calibri" ss:Size="10" ss:Color="#333333"/>
   <Interior ss:Color="#F7FAFC" ss:Pattern="Solid"/>
   <NumberFormat ss:Format="0%"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
   </Borders>
  </Style>

  <!-- Footer / metadata -->
  <Style ss:ID="sFooter">
   <Alignment ss:Horizontal="Left" ss:Vertical="Center"/>
   <Font ss:FontName="Calibri" ss:Size="8" ss:Color="#A0AEC0" ss:Italic="1"/>
   <Interior ss:Color="#FFFFFF" ss:Pattern="Solid"/>
  </Style>
`;

// ─── Helper Functions ─────────────────────────────────────────────────────────

function esc(v: any): string {
  if (v == null) return '';
  return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function cell(value: any, style: string = 'sRow', type: string = 'String'): string {
  const v = value == null ? '—' : String(value);
  if (type === 'Number') {
    const num = parseFloat(v);
    if (isNaN(num)) return `<Cell ss:StyleID="${style}"><Data ss:Type="String">${esc(v)}</Data></Cell>`;
    return `<Cell ss:StyleID="${style}"><Data ss:Type="Number">${num}</Data></Cell>`;
  }
  return `<Cell ss:StyleID="${style}"><Data ss:Type="String">${esc(v)}</Data></Cell>`;
}

function mergedCell(value: any, style: string, mergeAcross: number): string {
  return `<Cell ss:StyleID="${style}" ss:MergeAcross="${mergeAcross}"><Data ss:Type="String">${esc(value)}</Data></Cell>`;
}

function spacerRow(cols: number): string {
  return `<Row ss:Height="8"><Cell ss:StyleID="sSpacer" ss:MergeAcross="${cols - 1}"><Data ss:Type="String"></Data></Cell></Row>`;
}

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
  const today = new Date();
  const planned = new Date(m.planned_date);
  const diff = (planned.getTime() - today.getTime()) / (1000 * 60 * 60 * 24);
  if (diff < 0) return `${Math.abs(Math.round(diff))}d overdue`;
  return `${Math.round(diff)}d remaining`;
}

// ─── Management-Metric Derivation (from already-retrieved data only) ───────────
//
// These helpers derive management-grade metrics WITHOUT any new database query and
// WITHOUT fabricating data. When the underlying data is insufficient, they return
// null / 'Not available' so the report can present the gap honestly.

const MS_PER_DAY = 1000 * 60 * 60 * 24;

function daysBetween(fromStr: string, toStr: string): number {
  return Math.round((new Date(toStr).getTime() - new Date(fromStr).getTime()) / MS_PER_DAY);
}

/**
 * Derive the project's CURRENT SCHEDULE FORECAST finish date.
 *
 * This is NOT a predictive model. It is the latest known finish across activities:
 *   - completed/skipped tasks contribute their actual_finish (or planned_finish)
 *   - open tasks contribute their planned_finish
 * Falls back to the project's actual/planned end date when task dates are absent.
 * Returns null when nothing reliable is available.
 */
function deriveForecastFinish(project: ProjectRow, activities: ActivityRow[]): string | null {
  let latest: string | null = null;
  for (const a of activities) {
    const candidate = (a.status === 'completed' || a.status === 'skipped')
      ? (a.actual_finish || a.planned_finish)
      : a.planned_finish;
    if (candidate && (!latest || candidate > latest)) latest = candidate;
  }
  if (latest) return latest;
  return project.actual_end_date || project.planned_end_date || null;
}

/**
 * Customer float = Customer Deadline − Forecast Finish (in days).
 * Returns null when either date is unavailable (never fabricated).
 */
function deriveCustomerFloat(deadline: string | null, forecastFinish: string | null): number | null {
  if (!deadline || !forecastFinish) return null;
  return daysBetween(forecastFinish, deadline);
}

/** Commitment status derived purely from customer float. */
function deriveCommitmentStatus(customerFloat: number | null): string {
  if (customerFloat === null) return 'Not available';
  if (customerFloat < 0) return 'Missed';
  if (customerFloat <= 3) return 'At Risk of Miss';
  if (customerFloat <= 10) return 'At Risk';
  return 'On Track';
}

/**
 * Per-task Project Impact, derived from schedule float (total_float) and delay.
 * total_float is real CPM data on project_tasks.
 */
function deriveProjectImpact(a: ActivityRow, todayStr: string, customerFloat: number | null): string {
  if (a.status === 'completed' || a.status === 'skipped') return 'No current impact';
  const overdue = calculateDaysOverdue(a, todayStr);
  if (overdue <= 0) return 'No current impact';
  const float = typeof a.total_float === 'number' ? a.total_float : 0;
  // Delay fully absorbed by this task's own float.
  if (overdue < float) return 'Buffer being consumed';
  if (overdue === float) return 'Potential project impact';
  // Delay exceeds task float — it pushes the schedule.
  if (a.is_critical === 1 || float === 0) return 'Project forecast affected';
  return 'Potential project impact';
}

/**
 * Per-task Customer Impact. Only escalates to customer level when the project-level
 * customer float is itself consumed. Never fabricated.
 */
function deriveCustomerImpact(a: ActivityRow, todayStr: string, customerFloat: number | null): string {
  if (a.status === 'completed' || a.status === 'skipped') return 'No current impact';
  const overdue = calculateDaysOverdue(a, todayStr);
  if (overdue <= 0) return 'No current impact';
  if (customerFloat === null) return 'Not available';
  if (customerFloat < 0) return 'Customer deadline missed';
  if (customerFloat <= 3) return 'Customer deadline at risk';
  return 'No current impact';
}

/**
 * Float consumption % = delay / original float. Only when original float is known (>0)
 * and the task is delayed. Returns null otherwise (metric intentionally omitted).
 */
function deriveFloatConsumptionPct(a: ActivityRow, todayStr: string): number | null {
  const float = typeof a.total_float === 'number' ? a.total_float : null;
  if (float === null || float <= 0) return null;
  const overdue = calculateDaysOverdue(a, todayStr);
  if (overdue <= 0) return 0;
  return Math.round((overdue / float) * 100);
}

/** Remaining float display for a task ("Xd" or "Not available"). */
function remainingFloatDisplay(a: ActivityRow): string {
  if (typeof a.total_float !== 'number') return 'Not available';
  return `${a.total_float}d`;
}

/**
 * Accountability status for an owner group, derived from their task portfolio.
 * Special rule: any overdue task with no owner => UNASSIGNED — ACTION REQUIRED.
 */
function deriveAccountabilityStatus(isUnassigned: boolean, overdue: number, inProgress: number, total: number, completed: number): string {
  if (isUnassigned && overdue > 0) return 'UNASSIGNED — ACTION REQUIRED';
  if (isUnassigned) return 'Unassigned';
  if (overdue > 1) return 'Action Required';
  if (overdue === 1) return 'Watch';
  return 'On Track';
}

/** Pick RAG style based on status text */
function statusStyle(status: string, isAlt: boolean = false): string {
  const s = (status || '').toLowerCase();
  if (['completed', 'on track', 'on time', 'approved', 'reached', 'complete', 'resolved', 'on schedule', 'early'].some(k => s.includes(k))) return isAlt ? 'sGreenAlt' : 'sGreen';
  if (['delayed', 'overdue', 'critical', 'blocked', 'breached', 'missed', 'late', 'rejected'].some(k => s.includes(k))) return isAlt ? 'sRedAlt' : 'sRed';
  if (['at risk', 'in progress', 'submitted', 'pending', 'due soon', 'attention'].some(k => s.includes(k))) return isAlt ? 'sAmberAlt' : 'sAmber';
  if (['not started', 'planning', 'skipped', 'n/a', 'not defined', 'not requested', 'not yet'].some(k => s.includes(k))) return 'sGrey';
  return isAlt ? 'sRowAltC' : 'sRowC';
}

/** Pick KPI style based on health */
function healthKpiStyle(health: string): string {
  const h = health.toLowerCase();
  if (h === 'on track' || h === 'completed') return 'sKpiGreen';
  if (h === 'delayed') return 'sKpiRed';
  if (h === 'at risk') return 'sKpiAmber';
  return 'sKpiValue';
}

/** Map a RAG level token (GREEN/AMBER/RED/UNKNOWN) to a status cell style. */
function ragStyle(level: string): string {
  switch (level) {
    case 'GREEN': return 'sGreen';
    case 'AMBER': return 'sAmber';
    case 'RED': return 'sRed';
    default: return 'sGrey';
  }
}

/** Map commitment status text to a status cell style. */
function commitmentStyle(status: string): string {
  switch (status) {
    case 'On Track': return 'sGreen';
    case 'At Risk': return 'sAmber';
    case 'At Risk of Miss':
    case 'Missed': return 'sRed';
    default: return 'sGrey';
  }
}

/** Compute float-based remaining float for a task, numeric or null. */
function taskFloat(a: ActivityRow): number | null {
  return typeof a.total_float === 'number' ? a.total_float : null;
}

/**
 * Build the dynamic, data-derived Management Decision narrative lines.
 * Every sentence is traceable to actual report data; nothing is fabricated.
 */
function buildManagementDecisionLines(project: ProjectRow, ctx: any): string[] {
  const lines: string[] = [];

  // Current condition
  if (ctx.overdueActivities > 0) {
    const unassignedOverdue = ctx.activities.filter((a: ActivityRow) =>
      a.status !== 'completed' && a.status !== 'skipped' &&
      a.planned_finish && a.planned_finish < ctx.todayStr && !a.assigned_user_name
    ).length;
    lines.push(`Current condition: ${ctx.overdueActivities} ${ctx.overdueActivities === 1 ? 'activity is' : 'activities are'} overdue`
      + (unassignedOverdue > 0 ? `; ${unassignedOverdue} ${unassignedOverdue === 1 ? 'is' : 'are'} unassigned.` : '.'));
  } else {
    lines.push('Current condition: No activities are currently overdue.');
  }

  // Primary concern — the worst overdue task by days overdue
  const worst = [...ctx.activities]
    .filter((a: ActivityRow) => a.status !== 'completed' && a.status !== 'skipped' && a.planned_finish && a.planned_finish < ctx.todayStr)
    .sort((a: ActivityRow, b: ActivityRow) => calculateDaysOverdue(b, ctx.todayStr) - calculateDaysOverdue(a, ctx.todayStr))[0];
  if (worst) {
    const d = calculateDaysOverdue(worst, ctx.todayStr);
    lines.push(`Primary concern: ${worst.task_name} is ${d} ${d === 1 ? 'day' : 'days'} overdue`
      + (worst.assigned_user_name ? ` (owner: ${worst.assigned_user_name}).` : ' and has no assigned owner.'));
  }

  // Project forecast
  if (ctx.forecastFinish) {
    lines.push(`Project forecast: Current schedule forecast finish is ${formatDate(ctx.forecastFinish)}.`);
  } else {
    lines.push('Project forecast: Not available (insufficient schedule data).');
  }

  // Customer commitment
  if (ctx.customerDeadline && ctx.customerFloat !== null) {
    if (ctx.customerFloat >= 0) {
      lines.push(`Customer commitment: Customer deadline of ${formatDate(ctx.customerDeadline)} is currently protected with ${ctx.customerFloat} ${ctx.customerFloat === 1 ? 'day' : 'days'} of float.`);
    } else {
      lines.push(`Customer commitment: Customer deadline of ${formatDate(ctx.customerDeadline)} is forecast to be missed by ${Math.abs(ctx.customerFloat)} ${Math.abs(ctx.customerFloat) === 1 ? 'day' : 'days'}.`);
    }
  } else if (ctx.customerDeadline) {
    lines.push(`Customer commitment: Customer deadline is ${formatDate(ctx.customerDeadline)}; float not available (forecast could not be calculated).`);
  } else {
    lines.push('Customer commitment: No customer deadline configured.');
  }

  // Required management action — derived, action-oriented
  const actionBits: string[] = [];
  const unassignedOverdue = ctx.activities.filter((a: ActivityRow) =>
    a.status !== 'completed' && a.status !== 'skipped' &&
    a.planned_finish && a.planned_finish < ctx.todayStr && !a.assigned_user_name);
  if (unassignedOverdue.length > 0) {
    actionBits.push(`assign an owner to ${unassignedOverdue.map((a: ActivityRow) => a.task_name).slice(0, 2).join(', ')}`);
  }
  if (ctx.overdueActivities > 0) {
    actionBits.push('establish recovery dates for the overdue activities');
  }
  const pendingApprovals = ctx.approvals.filter((ar: any) => ar.status === 'pending');
  if (pendingApprovals.length > 0) {
    actionBits.push(`progress ${pendingApprovals.length} pending ${pendingApprovals.length === 1 ? 'approval' : 'approvals'}`);
  }
  lines.push(actionBits.length > 0
    ? `Required management action: ${capitalizeFirst(actionBits.join('; '))}.`
    : 'Required management action: None outstanding — maintain current schedule monitoring.');

  return lines;
}

function capitalizeFirst(s: string): string {
  return s.length ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

// ═══════════════════════════════════════════════════════════════════════════════
// SHEET 1: EXECUTIVE SUMMARY (First Page — Most Important)
// ═══════════════════════════════════════════════════════════════════════════════

function buildExecutiveSummarySheet(project: ProjectRow, ctx: any): string {
  const totalCols = 8;
  const rows: string[] = [];

  // ─── A. REPORT HEADER ────────────────────────────────────────────────────
  rows.push(`<Row ss:Height="36">${mergedCell('MFGCAL — PROJECT CONTROL REPORT', 'sTitle', totalCols - 1)}</Row>`);
  rows.push(`<Row ss:Height="20">${mergedCell(`${project.project_name}  ·  ${project.project_number}  ·  ${ctx.customer?.company_name || '—'}  ·  Owner: ${ctx.ownerName}  ·  Report Date: ${formatDate(new Date().toISOString().slice(0, 10))}`, 'sSubtitle', totalCols - 1)}</Row>`);
  rows.push(spacerRow(totalCols));

  // ─── B. MANAGEMENT KPI STRIP ──────────────────────────────────────────────
  rows.push(`<Row ss:Height="24">${mergedCell('MANAGEMENT KPI STRIP', 'sSection', totalCols - 1)}</Row>`);

  rows.push(`<Row ss:Height="16">`
    + cell('PROJECT HEALTH', 'sKpiLabel') + cell('COMPLETION', 'sKpiLabel')
    + cell('FORECAST FINISH', 'sKpiLabel') + cell('CUSTOMER DEADLINE', 'sKpiLabel')
    + cell('OVERDUE TASKS', 'sKpiLabel') + cell('CUSTOMER FLOAT', 'sKpiLabel')
    + cell('TOTAL TASKS', 'sKpiLabel') + cell('DAYS REMAINING', 'sKpiLabel')
    + `</Row>`);

  const overdueKpi = ctx.overdueActivities > 0 ? 'sKpiRed' : 'sKpiGreen';
  const healthKpi = healthKpiStyle(ctx.health);
  const floatKpi = ctx.customerFloat === null ? 'sKpiValue'
    : ctx.customerFloat < 0 ? 'sKpiRed' : ctx.customerFloat <= 10 ? 'sKpiAmber' : 'sKpiGreen';
  const floatDisplay = ctx.customerFloat === null ? 'Not available'
    : `${ctx.customerFloat}d`;

  rows.push(`<Row ss:Height="34">`
    + cell(ctx.health, healthKpi)
    + cell(`${project.progress_percentage}%`, 'sKpiValue', 'String')
    + cell(ctx.forecastFinish ? formatDate(ctx.forecastFinish) : 'Not available', 'sKpiValue')
    + cell(ctx.customerDeadline ? formatDate(ctx.customerDeadline) : 'Not configured', 'sKpiValue')
    + cell(String(ctx.overdueActivities), overdueKpi)
    + cell(floatDisplay, floatKpi)
    + cell(String(project.total_tasks), 'sKpiValue')
    + cell(ctx.daysRemaining !== null ? String(ctx.daysRemaining) : '—', 'sKpiValue')
    + `</Row>`);
  rows.push(spacerRow(totalCols));

  // ─── C. HEALTH — TASK vs PROJECT vs CUSTOMER (three distinct views) ───────
  rows.push(`<Row ss:Height="24">${mergedCell('PROJECT STATUS — TASK / PROJECT / CUSTOMER', 'sSection', totalCols - 1)}</Row>`);
  rows.push(`<Row ss:Height="18">`
    + cell('View', 'sHeaderL') + cell('Status', 'sHeader')
    + mergedCell('Assessment', 'sHeaderL', totalCols - 3)
    + `</Row>`);

  const taskAssessment = ctx.overdueActivities === 0
    ? 'No activities are currently overdue.'
    : `${ctx.overdueActivities} ${ctx.overdueActivities === 1 ? 'activity is' : 'activities are'} overdue.`;
  const projectAssessment = ctx.forecastVariance === null
    ? 'Forecast variance not available (baseline or forecast missing).'
    : ctx.forecastVariance <= 0
      ? 'Current forecast remains within the planned project finish.'
      : `Current forecast is ${ctx.forecastVariance} ${ctx.forecastVariance === 1 ? 'day' : 'days'} beyond the planned finish.`;
  const customerAssessment = ctx.customerFloat === null
    ? (ctx.customerDeadline ? 'Customer float not available.' : 'No customer deadline configured.')
    : ctx.customerFloat < 0
      ? `Customer deadline forecast to be missed by ${Math.abs(ctx.customerFloat)} ${Math.abs(ctx.customerFloat) === 1 ? 'day' : 'days'}.`
      : `Customer deadline currently protected by ${ctx.customerFloat} ${ctx.customerFloat === 1 ? 'day' : 'days'} of float.`;

  const threeViews: [string, string, string][] = [
    ['Task Execution', ctx.taskHealthLevel, taskAssessment],
    ['Project Schedule', ctx.projectScheduleLevel, projectAssessment],
    ['Customer Commitment', ctx.customerCommitmentLevel, customerAssessment],
  ];
  threeViews.forEach(([label, level, assessment], i) => {
    const alt = i % 2 === 1;
    rows.push(`<Row ss:Height="20">`
      + cell(label, alt ? 'sBoldAlt' : 'sBold')
      + cell(level === 'UNKNOWN' ? 'N/A' : level, ragStyle(level))
      + mergedCell(assessment, alt ? 'sRowAlt' : 'sRow', totalCols - 3)
      + `</Row>`);
  });
  rows.push(spacerRow(totalCols));

  // ─── D. MANAGEMENT DECISION / ACTION BOX ──────────────────────────────────
  rows.push(`<Row ss:Height="24">${mergedCell('MANAGEMENT DECISION REQUIRED', 'sSection', totalCols - 1)}</Row>`);
  const decisionLines = buildManagementDecisionLines(project, ctx);
  decisionLines.forEach((line, i) => {
    rows.push(`<Row ss:Height="20">${mergedCell(line, i % 2 === 1 ? 'sRowAlt' : 'sRow', totalCols - 1)}</Row>`);
  });
  rows.push(spacerRow(totalCols));

  // ─── E. MANAGEMENT EXCEPTIONS (executive shortlist, top 5) ────────────────
  rows.push(`<Row ss:Height="24">${mergedCell('MANAGEMENT EXCEPTIONS', 'sSection', totalCols - 1)}</Row>`);
  const exceptions = buildExceptionShortlist(ctx).slice(0, 5);
  if (exceptions.length === 0) {
    rows.push(`<Row ss:Height="22">${mergedCell('No exceptions identified. All activities are on track.', 'sGreen', totalCols - 1)}</Row>`);
  } else {
    rows.push(`<Row ss:Height="18">`
      + cell('Issue', 'sHeaderL') + cell('Activity', 'sHeaderL')
      + cell('Owner', 'sHeader') + cell('Delay', 'sHeader')
      + cell('Float', 'sHeader') + cell('Impact', 'sHeaderL')
      + mergedCell('Recommended Action', 'sHeaderL', totalCols - 7)
      + `</Row>`);
    exceptions.forEach((x, i) => {
      const alt = i % 2 === 1;
      rows.push(`<Row ss:Height="20">`
        + cell(x.issue, statusStyle(x.issue, alt))
        + cell(x.activity, alt ? 'sBoldAlt' : 'sBold')
        + cell(x.owner, alt ? 'sRowAlt' : 'sRow')
        + cell(x.delay, alt ? 'sRowAltC' : 'sRowC')
        + cell(x.float, alt ? 'sRowAltC' : 'sRowC')
        + cell(x.impact, alt ? 'sRowAlt' : 'sRow')
        + mergedCell(x.action, alt ? 'sRowAlt' : 'sRow', totalCols - 7)
        + `</Row>`);
    });
  }
  rows.push(spacerRow(totalCols));

  // ─── F. PROJECT FORECAST ──────────────────────────────────────────────────
  rows.push(`<Row ss:Height="24">${mergedCell('PROJECT FORECAST', 'sSection', totalCols - 1)}</Row>`);
  rows.push(`<Row ss:Height="18">`
    + mergedCell('Metric', 'sHeaderL', 1) + mergedCell('Value', 'sHeaderL', totalCols - 3)
    + `</Row>`);
  const varianceText = ctx.forecastVariance === null ? 'Not available'
    : ctx.forecastVariance === 0 ? 'On time'
    : ctx.forecastVariance < 0 ? `${Math.abs(ctx.forecastVariance)}d early`
    : `${ctx.forecastVariance}d late`;
  const forecastRows: [string, string, string][] = [
    ['Baseline / Planned Finish', ctx.baselineFinish ? formatDate(ctx.baselineFinish) : 'Not available', 'sRow'],
    ['Current Schedule Forecast', ctx.forecastFinish ? formatDate(ctx.forecastFinish) : 'Not available', 'sRow'],
    ['Variance', varianceText, ctx.forecastVariance !== null && ctx.forecastVariance > 0 ? 'sAmber' : 'sRow'],
    ['Customer Deadline', ctx.customerDeadline ? formatDate(ctx.customerDeadline) : 'Not configured', 'sRow'],
    ['Customer Float', floatDisplay, floatKpi === 'sKpiRed' ? 'sRed' : floatKpi === 'sKpiAmber' ? 'sAmber' : 'sRow'],
    ['Commitment Status', ctx.commitmentStatus, commitmentStyle(ctx.commitmentStatus)],
  ];
  forecastRows.forEach(([label, value, vstyle], i) => {
    const alt = i % 2 === 1;
    rows.push(`<Row ss:Height="18">`
      + mergedCell(label, alt ? 'sInfoLabel' : 'sInfoLabel', 1)
      + mergedCell(value, vstyle === 'sRow' ? (alt ? 'sInfoValue' : 'sInfoValue') : vstyle, totalCols - 3)
      + `</Row>`);
  });
  rows.push(`<Row ss:Height="14">${mergedCell('Forecast is a Current Schedule Forecast derived from the latest known activity finish dates — not a predictive model.', 'sFooter', totalCols - 1)}</Row>`);
  rows.push(spacerRow(totalCols));

  // ─── G. TASK DELAY vs PROJECT IMPACT ──────────────────────────────────────
  rows.push(`<Row ss:Height="24">${mergedCell('TASK DELAY vs PROJECT IMPACT', 'sSection', totalCols - 1)}</Row>`);
  const overdueTasks = ctx.activities
    .filter((a: ActivityRow) => a.status !== 'completed' && a.status !== 'skipped' && a.planned_finish && a.planned_finish < ctx.todayStr)
    .sort((a: ActivityRow, b: ActivityRow) => calculateDaysOverdue(b, ctx.todayStr) - calculateDaysOverdue(a, ctx.todayStr));
  if (overdueTasks.length === 0) {
    rows.push(`<Row ss:Height="22">${mergedCell('No overdue activities. No task-level delay to assess.', 'sGreen', totalCols - 1)}</Row>`);
  } else {
    rows.push(`<Row ss:Height="18">`
      + cell('Activity', 'sHeaderL') + cell('Days Overdue', 'sHeader')
      + cell('Owner', 'sHeader') + cell('Department', 'sHeader')
      + cell('Remaining Float', 'sHeader') + mergedCell('Project Impact', 'sHeaderL', 1)
      + cell('Customer Impact', 'sHeader')
      + `</Row>`);
    let i = 0;
    for (const a of overdueTasks) {
      const alt = i % 2 === 1;
      const overdue = calculateDaysOverdue(a, ctx.todayStr);
      const projImpact = deriveProjectImpact(a, ctx.todayStr, ctx.customerFloat);
      const custImpact = deriveCustomerImpact(a, ctx.todayStr, ctx.customerFloat);
      rows.push(`<Row ss:Height="18">`
        + cell(a.task_name, alt ? 'sBoldAlt' : 'sBold')
        + cell(`${overdue}d`, alt ? 'sRedAlt' : 'sRed')
        + cell(a.assigned_user_name || 'Unassigned', a.assigned_user_name ? (alt ? 'sRowAltC' : 'sRowC') : (alt ? 'sAmberAlt' : 'sAmber'))
        + cell(a.assigned_department || '—', alt ? 'sRowAltC' : 'sRowC')
        + cell(remainingFloatDisplay(a), alt ? 'sRowAltC' : 'sRowC')
        + mergedCell(projImpact, statusStyle(projImpact, alt), 1)
        + cell(custImpact, statusStyle(custImpact, alt))
        + `</Row>`);
      i++;
    }
  }
  rows.push(spacerRow(totalCols));

  // ─── PROJECT IDENTIFICATION (preserved) ──────────────────────────────────
  rows.push(`<Row ss:Height="24">${mergedCell('PROJECT IDENTIFICATION', 'sSection', totalCols - 1)}</Row>`);
  const infoRows: [string, string][] = [
    ['Project Name', project.project_name],
    ['Project Number', project.project_number],
    ['Customer', ctx.customer?.company_name || '—'],
    ['Contact Person', ctx.customer?.contact_person || '—'],
    ['Project Owner', ctx.ownerName],
    ['Project Status', formatStatus(project.status)],
    ['Project Health', ctx.health],
    ['Description', project.description || '—'],
    ['Template', ctx.templateName || '—'],
    ['Manufacturing Calendar', ctx.calendarName || '—'],
  ];
  for (const [label, value] of infoRows) {
    rows.push(`<Row ss:Height="18">`
      + `<Cell ss:StyleID="sInfoLabel" ss:MergeAcross="1"><Data ss:Type="String">${esc(label)}</Data></Cell>`
      + `<Cell ss:StyleID="sInfoValue" ss:MergeAcross="${totalCols - 3}"><Data ss:Type="String">${esc(value)}</Data></Cell>`
      + `</Row>`);
  }
  rows.push(spacerRow(totalCols));

  // ─── EXECUTION KPI DETAIL (preserved secondary KPIs) ──────────────────────
  rows.push(`<Row ss:Height="24">${mergedCell('EXECUTION KPI DETAIL', 'sSection', totalCols - 1)}</Row>`);
  rows.push(`<Row ss:Height="16">`
    + cell('COMPLETED', 'sKpiLabel') + cell('NOT STARTED', 'sKpiLabel')
    + cell('IN PROGRESS', 'sKpiLabel') + cell('BLOCKED', 'sKpiLabel')
    + cell('SKIPPED', 'sKpiLabel') + cell('CRITICAL PATH', 'sKpiLabel')
    + cell('ON-TIME %', 'sKpiLabel') + cell('AVG DELAY', 'sKpiLabel')
    + `</Row>`);
  const onTimeKpi = ctx.onTimePct >= 70 ? 'sKpiGreen' : ctx.onTimePct >= 40 ? 'sKpiAmber' : 'sKpiRed';
  rows.push(`<Row ss:Height="34">`
    + cell(String(project.completed_tasks), 'sKpiGreen')
    + cell(String(ctx.notStartedActivities), 'sKpiValue')
    + cell(String(ctx.activeActivities), 'sKpiValue')
    + cell(String(ctx.blockedActivities), ctx.blockedActivities > 0 ? 'sKpiRed' : 'sKpiValue')
    + cell(String(ctx.skippedActivities), 'sKpiValue')
    + cell(String(ctx.criticalActivities), 'sKpiValue')
    + cell(`${ctx.onTimePct}%`, onTimeKpi)
    + cell(`${ctx.avgDelay}d`, ctx.avgDelay > 0 ? 'sKpiAmber' : 'sKpiGreen')
    + `</Row>`);
  rows.push(spacerRow(totalCols));

  // ─── PROJECT SCHEDULE (preserved) ─────────────────────────────────────────
  rows.push(`<Row ss:Height="24">${mergedCell('PROJECT SCHEDULE', 'sSection', totalCols - 1)}</Row>`);
  rows.push(`<Row ss:Height="18">`
    + cell('Schedule Item', 'sHeaderL') + cell('Planned', 'sHeader')
    + cell('Actual / Current', 'sHeader') + cell('Variance', 'sHeader')
    + cell('', 'sHeader') + cell('', 'sHeader') + cell('', 'sHeader') + cell('', 'sHeader')
    + `</Row>`);

  const startVariance = (() => {
    if (project.planned_start_date && project.actual_start_date) {
      const diff = daysBetween(project.planned_start_date, project.actual_start_date);
      if (diff === 0) return 'On time';
      if (diff < 0) return `${Math.abs(diff)}d early`;
      return `${diff}d late`;
    }
    return '—';
  })();

  const endVariance = (() => {
    const estimatedEnd = project.actual_end_date || project.planned_end_date;
    if (project.planned_end_date && estimatedEnd) {
      const diff = daysBetween(project.planned_end_date, estimatedEnd);
      if (diff === 0) return 'On time';
      if (diff < 0) return `${Math.abs(diff)}d early`;
      return `${diff}d late`;
    }
    return '—';
  })();

  rows.push(`<Row ss:Height="18">`
    + cell('Project Start', 'sRow') + cell(formatDate(project.planned_start_date), 'sRowC')
    + cell(formatDate(project.actual_start_date), 'sRowC') + cell(startVariance, statusStyle(startVariance))
    + cell('', 'sRow') + cell('', 'sRow') + cell('', 'sRow') + cell('', 'sRow')
    + `</Row>`);
  rows.push(`<Row ss:Height="18">`
    + cell('Project End', 'sRowAlt') + cell(formatDate(project.planned_end_date), 'sRowAltC')
    + cell(formatDate(project.actual_end_date || project.planned_end_date), 'sRowAltC') + cell(endVariance, statusStyle(endVariance, true))
    + cell('', 'sRowAlt') + cell('', 'sRowAlt') + cell('', 'sRowAlt') + cell('', 'sRowAlt')
    + `</Row>`);
  if (project.deadline) {
    rows.push(`<Row ss:Height="18">`
      + cell('Customer Deadline', 'sRow') + cell(formatDate(project.deadline), 'sRowC')
      + cell(ctx.daysRemaining !== null ? `${ctx.daysRemaining}d remaining` : '—', 'sRowC')
      + cell(ctx.daysRemaining !== null && ctx.daysRemaining < 0 ? 'OVERDUE' : 'On Track', statusStyle(ctx.daysRemaining !== null && ctx.daysRemaining < 0 ? 'Overdue' : 'On Track'))
      + cell('', 'sRow') + cell('', 'sRow') + cell('', 'sRow') + cell('', 'sRow')
      + `</Row>`);
  }

  rows.push(spacerRow(totalCols));
  rows.push(`<Row ss:Height="18">`
    + cell('Schedule Performance', 'sHeaderL') + cell('Early', 'sHeader')
    + cell('On Time', 'sHeader') + cell('Late', 'sHeader')
    + cell('Avg Delay', 'sHeader') + cell('', 'sHeader') + cell('', 'sHeader') + cell('', 'sHeader')
    + `</Row>`);
  rows.push(`<Row ss:Height="18">`
    + cell('Completed Activities', 'sRow')
    + cell(String(ctx.earlyActivities), 'sGreen')
    + cell(String(ctx.onTimeActivities - ctx.earlyActivities), 'sBlue')
    + cell(String(ctx.lateActivities), ctx.lateActivities > 0 ? 'sRed' : 'sGreen')
    + cell(`${ctx.avgDelay}d`, ctx.avgDelay > 0 ? 'sAmber' : 'sGreen')
    + cell('', 'sRow') + cell('', 'sRow') + cell('', 'sRow')
    + `</Row>`);
  rows.push(spacerRow(totalCols));

  // ─── TASK PRIORITY BREAKDOWN (preserved) ──────────────────────────────────
  rows.push(`<Row ss:Height="24">${mergedCell('TASK PRIORITY BREAKDOWN', 'sSection', totalCols - 1)}</Row>`);
  rows.push(`<Row ss:Height="18">`
    + cell('Priority', 'sHeaderL') + cell('Count', 'sHeader')
    + cell('', 'sHeader') + cell('', 'sHeader')
    + cell('', 'sHeader') + cell('', 'sHeader') + cell('', 'sHeader') + cell('', 'sHeader')
    + `</Row>`);
  const prioEntries: [string, number][] = [
    ['Critical', ctx.priorityCounts.critical],
    ['High', ctx.priorityCounts.high],
    ['Medium', ctx.priorityCounts.medium],
    ['Low', ctx.priorityCounts.low],
  ];
  prioEntries.forEach(([label, count], i) => {
    const alt = i % 2 === 1;
    const prioStyle = label === 'Critical' ? (alt ? 'sRedAlt' : 'sRed') : label === 'High' ? (alt ? 'sAmberAlt' : 'sAmber') : (alt ? 'sRowAltC' : 'sRowC');
    rows.push(`<Row ss:Height="18">`
      + cell(label, alt ? 'sRowAlt' : 'sRow') + cell(String(count), prioStyle)
      + cell('', alt ? 'sRowAlt' : 'sRow') + cell('', alt ? 'sRowAlt' : 'sRow')
      + cell('', alt ? 'sRowAlt' : 'sRow') + cell('', alt ? 'sRowAlt' : 'sRow')
      + cell('', alt ? 'sRowAlt' : 'sRow') + cell('', alt ? 'sRowAlt' : 'sRow')
      + `</Row>`);
  });
  rows.push(spacerRow(totalCols));

  // ─── Footer ────────────────────────────────────────────────────────────
  rows.push(`<Row ss:Height="14">${mergedCell(`Generated by MFGCAL  ·  ${new Date().toISOString().replace('T', ' ').slice(0, 19)}  ·  Exported by: ${ctx.exportedBy}`, 'sFooter', totalCols - 1)}</Row>`);

  return `<Worksheet ss:Name="Executive Summary">
  <Table ss:DefaultRowHeight="16">
   <Column ss:Width="160"/>
   <Column ss:Width="120"/>
   <Column ss:Width="120"/>
   <Column ss:Width="120"/>
   <Column ss:Width="120"/>
   <Column ss:Width="120"/>
   <Column ss:Width="120"/>
   <Column ss:Width="120"/>
   ${rows.join('\n   ')}
  </Table>
  <WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel">
   <Print><FitWidth>1</FitWidth><ValidPrinterInfo/></Print>
   <PageSetup><Layout x:Orientation="Landscape"/><Header x:Margin="0.3"/><Footer x:Margin="0.3"/></PageSetup>
  </WorksheetOptions>
 </Worksheet>`;
}

/**
 * Build a prioritized executive exception shortlist from actual data.
 * Priority order: critical risks → unassigned overdue → overdue (by days) →
 * float-consuming → blocking approvals → missing required evidence.
 * Every field is derived; no fabrication.
 */
function buildExceptionShortlist(ctx: any): Array<{ issue: string; activity: string; owner: string; delay: string; float: string; impact: string; action: string; rank: number; }> {
  const items: Array<{ issue: string; activity: string; owner: string; delay: string; float: string; impact: string; action: string; rank: number; }> = [];

  // Critical active risks
  for (const r of ctx.risks) {
    if (r.is_active && (r.risk_level === 'critical' || r.risk_level === 'high')) {
      items.push({
        issue: r.risk_level === 'critical' ? 'Critical Risk' : 'High Risk',
        activity: r.related_task_name || formatRiskSource(r.risk_source),
        owner: '—',
        delay: r.forecast_impact_days != null ? `${r.forecast_impact_days}d` : '—',
        float: '—',
        impact: r.impact_description || formatRiskSource(r.risk_source),
        action: r.risk_reason || 'Review risk and mitigate',
        rank: r.risk_level === 'critical' ? 0 : 3,
      });
    }
  }

  // Overdue activities
  const overdue = ctx.activities
    .filter((a: ActivityRow) => a.status !== 'completed' && a.status !== 'skipped' && a.planned_finish && a.planned_finish < ctx.todayStr)
    .sort((a: ActivityRow, b: ActivityRow) => calculateDaysOverdue(b, ctx.todayStr) - calculateDaysOverdue(a, ctx.todayStr));
  for (const a of overdue) {
    const d = calculateDaysOverdue(a, ctx.todayStr);
    const unassigned = !a.assigned_user_name;
    const projImpact = deriveProjectImpact(a, ctx.todayStr, ctx.customerFloat);
    items.push({
      issue: unassigned ? 'Unassigned Overdue' : 'Overdue',
      activity: a.task_name,
      owner: a.assigned_user_name || 'Unassigned',
      delay: `${d}d`,
      float: remainingFloatDisplay(a),
      impact: projImpact,
      action: unassigned ? 'Assign an owner and set a recovery date' : 'Set a recovery date',
      rank: unassigned ? 1 : 2,
    });
  }

  // Blocking pending approvals
  for (const ar of ctx.approvals) {
    if (ar.status === 'pending') {
      items.push({
        issue: 'Approval Pending',
        activity: ar.task_name || ar.task_code || '—',
        owner: ar.approver_name || ar.approver_dept_name || '—',
        delay: '—',
        float: '—',
        impact: 'Blocking progress',
        action: 'Progress approval decision',
        rank: 4,
      });
    }
  }

  // Missing required evidence
  for (const e of ctx.evidence) {
    if (e.is_required && !e.is_satisfied) {
      items.push({
        issue: 'Missing Evidence',
        activity: e.task_name || e.task_code || '—',
        owner: '—',
        delay: '—',
        float: '—',
        impact: 'Completion confidence reduced',
        action: `Submit required evidence: ${e.requirement_label}`,
        rank: 5,
      });
    }
  }

  return items.sort((a, b) => a.rank - b.rank);
}


// ═══════════════════════════════════════════════════════════════════════════════
// SHEET 2: DEPARTMENT / WORKSTREAM PROGRESS
// ═══════════════════════════════════════════════════════════════════════════════

function buildDepartmentProgressSheet(project: ProjectRow, ctx: any): string {
  const totalCols = 10;
  const rows: string[] = [];

  rows.push(`<Row ss:Height="28">${mergedCell('DEPARTMENT / WORKSTREAM PROGRESS', 'sTitle', totalCols - 1)}</Row>`);
  rows.push(`<Row ss:Height="18">${mergedCell(`${project.project_name}  ·  ${project.project_number}  ·  Overall: ${project.progress_percentage}%`, 'sSubtitle', totalCols - 1)}</Row>`);
  rows.push(spacerRow(totalCols));

  rows.push(`<Row ss:Height="20">`
    + cell('Department', 'sHeaderL') + cell('Total Tasks', 'sHeader')
    + cell('Completed', 'sHeader') + cell('In Progress', 'sHeader')
    + cell('Not Started', 'sHeader') + cell('Overdue', 'sHeader')
    + cell('Progress %', 'sHeader') + cell('Oldest Overdue', 'sHeader')
    + cell('Status', 'sHeader') + cell('', 'sHeader')
    + `</Row>`);

  // Build per-department stats from activities
  const deptStats = new Map<string, { total: number; completed: number; inProgress: number; overdue: number; notStarted: number; oldestOverdue: string | null; }>();
  ctx.activities.forEach((a: ActivityRow) => {
    const dept = a.assigned_department || 'Unassigned';
    const stats = deptStats.get(dept) || { total: 0, completed: 0, inProgress: 0, overdue: 0, notStarted: 0, oldestOverdue: null };
    stats.total++;
    if (a.status === 'completed') stats.completed++;
    if (a.status === 'in_progress') stats.inProgress++;
    if (a.status === 'not_started') stats.notStarted++;
    if (a.planned_finish && a.planned_finish < ctx.todayStr && a.status !== 'completed' && a.status !== 'skipped') {
      stats.overdue++;
      if (!stats.oldestOverdue || a.planned_finish < stats.oldestOverdue) stats.oldestOverdue = a.planned_finish;
    }
    deptStats.set(dept, stats);
  });

  let i = 0;
  for (const [dept, stats] of Array.from(deptStats.entries()).sort((a, b) => b[1].overdue - a[1].overdue || b[1].total - a[1].total)) {
    const alt = i % 2 === 1;
    const pct = stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0;
    const deptStatus = pct === 100 ? 'Completed' : stats.overdue > 0 ? 'Delayed' : stats.inProgress > 0 ? 'In Progress' : 'Pending';

    rows.push(`<Row ss:Height="18">`
      + cell(dept, alt ? 'sBoldAlt' : 'sBold')
      + cell(String(stats.total), alt ? 'sRowAltC' : 'sRowC', 'Number')
      + cell(String(stats.completed), alt ? 'sRowAltC' : 'sRowC', 'Number')
      + cell(String(stats.inProgress), alt ? 'sRowAltC' : 'sRowC', 'Number')
      + cell(String(stats.notStarted), alt ? 'sRowAltC' : 'sRowC', 'Number')
      + cell(String(stats.overdue), stats.overdue > 0 ? (alt ? 'sRedAlt' : 'sRed') : (alt ? 'sRowAltC' : 'sRowC'), 'Number')
      + cell(`${pct}%`, alt ? 'sRowAltC' : 'sRowC')
      + cell(stats.oldestOverdue ? formatDate(stats.oldestOverdue) : '—', stats.oldestOverdue ? (alt ? 'sRedAlt' : 'sRed') : (alt ? 'sRowAltC' : 'sRowC'))
      + cell(deptStatus, statusStyle(deptStatus, alt))
      + cell('', alt ? 'sRowAlt' : 'sRow')
      + `</Row>`);
    i++;
  }

  if (deptStats.size === 0) {
    rows.push(`<Row ss:Height="18">${mergedCell('No department data available', 'sGrey', totalCols - 1)}</Row>`);
  }

  rows.push(spacerRow(totalCols));

  // ─── Owner Accountability ───────────────────────────────────────────────
  rows.push(`<Row ss:Height="24">${mergedCell('OWNER ACCOUNTABILITY', 'sSection', totalCols - 1)}</Row>`);
  rows.push(`<Row ss:Height="20">`
    + cell('Owner', 'sHeaderL') + cell('Department', 'sHeader')
    + cell('Total Tasks', 'sHeader') + cell('Completed', 'sHeader')
    + cell('In Progress', 'sHeader') + cell('Overdue', 'sHeader')
    + cell('Progress %', 'sHeader') + cell('Oldest Overdue', 'sHeader')
    + cell('Max Delay', 'sHeader') + cell('Accountability', 'sHeader')
    + `</Row>`);

  const ownerStats = new Map<string, { dept: string; total: number; completed: number; inProgress: number; overdue: number; oldestOverdue: string | null; maxDelay: number; }>();
  ctx.activities.forEach((a: ActivityRow) => {
    const owner = a.assigned_user_name || 'Unassigned';
    const stats = ownerStats.get(owner) || { dept: a.assigned_department || '—', total: 0, completed: 0, inProgress: 0, overdue: 0, oldestOverdue: null, maxDelay: 0 };
    stats.total++;
    if (a.status === 'completed') stats.completed++;
    if (a.status === 'in_progress') stats.inProgress++;
    if (a.planned_finish && a.planned_finish < ctx.todayStr && a.status !== 'completed' && a.status !== 'skipped') {
      stats.overdue++;
      if (!stats.oldestOverdue || a.planned_finish < stats.oldestOverdue) stats.oldestOverdue = a.planned_finish;
      const d = calculateDaysOverdue(a, ctx.todayStr);
      if (d > stats.maxDelay) stats.maxDelay = d;
    }
    ownerStats.set(owner, stats);
  });

  i = 0;
  for (const [owner, stats] of Array.from(ownerStats.entries()).sort((a, b) => b[1].overdue - a[1].overdue || b[1].total - a[1].total)) {
    const alt = i % 2 === 1;
    const pct = stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0;
    const isUnassigned = owner === 'Unassigned';
    const accountability = deriveAccountabilityStatus(isUnassigned, stats.overdue, stats.inProgress, stats.total, stats.completed);
    const acctStyle = accountability.startsWith('UNASSIGNED') ? (alt ? 'sRedAlt' : 'sRed')
      : accountability === 'Action Required' ? (alt ? 'sRedAlt' : 'sRed')
      : accountability === 'Watch' ? (alt ? 'sAmberAlt' : 'sAmber')
      : accountability === 'Unassigned' ? 'sGrey'
      : (alt ? 'sGreenAlt' : 'sGreen');

    rows.push(`<Row ss:Height="18">`
      + cell(owner, isUnassigned ? (alt ? 'sAmberAlt' : 'sAmber') : (alt ? 'sBoldAlt' : 'sBold'))
      + cell(stats.dept, alt ? 'sRowAlt' : 'sRow')
      + cell(String(stats.total), alt ? 'sRowAltC' : 'sRowC', 'Number')
      + cell(String(stats.completed), alt ? 'sRowAltC' : 'sRowC', 'Number')
      + cell(String(stats.inProgress), alt ? 'sRowAltC' : 'sRowC', 'Number')
      + cell(String(stats.overdue), stats.overdue > 0 ? (alt ? 'sRedAlt' : 'sRed') : (alt ? 'sRowAltC' : 'sRowC'), 'Number')
      + cell(`${pct}%`, alt ? 'sRowAltC' : 'sRowC')
      + cell(stats.oldestOverdue ? formatDate(stats.oldestOverdue) : '—', stats.oldestOverdue ? (alt ? 'sRedAlt' : 'sRed') : (alt ? 'sRowAltC' : 'sRowC'))
      + cell(stats.maxDelay > 0 ? `${stats.maxDelay}d` : '—', stats.maxDelay > 0 ? (alt ? 'sRedAlt' : 'sRed') : (alt ? 'sRowAltC' : 'sRowC'))
      + cell(accountability, acctStyle)
      + `</Row>`);
    i++;
  }

  rows.push(spacerRow(totalCols));
  rows.push(`<Row ss:Height="14">${mergedCell(`Generated by MFGCAL  ·  ${formatDate(new Date().toISOString().slice(0, 10))}`, 'sFooter', totalCols - 1)}</Row>`);

  return `<Worksheet ss:Name="Department Progress">
  <Table ss:DefaultRowHeight="16">
   <Column ss:Width="170"/>
   <Column ss:Width="90"/>
   <Column ss:Width="90"/>
   <Column ss:Width="90"/>
   <Column ss:Width="90"/>
   <Column ss:Width="80"/>
   <Column ss:Width="90"/>
   <Column ss:Width="110"/>
   <Column ss:Width="90"/>
   <Column ss:Width="150"/>
   ${rows.join('\n   ')}
  </Table>
  <WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel">
   <Print><FitWidth>1</FitWidth></Print>
   <PageSetup><Layout x:Orientation="Landscape"/></PageSetup>
   <FreezePanes/><FrozenNoSplit/><SplitHorizontal>4</SplitHorizontal><TopRowBottomPane>4</TopRowBottomPane>
  </WorksheetOptions>
 </Worksheet>`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// SHEET 3: MANAGEMENT ATTENTION (Overdue / Delayed / Critical)
// ═══════════════════════════════════════════════════════════════════════════════

function buildManagementAttentionSheet(project: ProjectRow, ctx: any): string {
  const totalCols = 12;
  const rows: string[] = [];

  rows.push(`<Row ss:Height="28">${mergedCell('MANAGEMENT ATTENTION — EXCEPTION REPORT', 'sTitle', totalCols - 1)}</Row>`);
  rows.push(`<Row ss:Height="18">${mergedCell(`${project.project_name}  ·  Items requiring management review, prioritized by severity and impact`, 'sSubtitle', totalCols - 1)}</Row>`);
  rows.push(spacerRow(totalCols));

  // Build attention items: overdue, blocked, or critical-path not-completed.
  type Attn = { a: ActivityRow; severity: string; sevRank: number; overdue: number; projImpact: string; custImpact: string; };
  const attnRaw: Attn[] = ctx.activities
    .filter((a: ActivityRow) => {
      if (a.status === 'completed' || a.status === 'skipped') return false;
      const isOverdue = a.planned_finish && a.planned_finish < ctx.todayStr;
      const isBlocked = a.status === 'blocked';
      const isCritical = a.is_critical === 1;
      return isOverdue || isBlocked || isCritical;
    })
    .map((a: ActivityRow): Attn => {
      const overdue = calculateDaysOverdue(a, ctx.todayStr);
      const projImpact = deriveProjectImpact(a, ctx.todayStr, ctx.customerFloat);
      const custImpact = deriveCustomerImpact(a, ctx.todayStr, ctx.customerFloat);
      // Derived severity (no explicit exception priority column exists).
      let severity: string; let sevRank: number;
      if (custImpact.includes('missed') || custImpact.includes('at risk')) { severity = 'CRITICAL'; sevRank = 0; }
      else if (a.status === 'blocked') { severity = 'CRITICAL'; sevRank = 0; }
      else if (overdue > 0 && (a.is_critical === 1 || projImpact === 'Project forecast affected')) { severity = 'HIGH'; sevRank = 1; }
      else if (overdue > 0) { severity = 'MEDIUM'; sevRank = 2; }
      else if (a.is_critical === 1) { severity = 'MEDIUM'; sevRank = 2; }
      else { severity = formatPriority(a.priority).toUpperCase(); sevRank = 3; }
      return { a, severity, sevRank, overdue, projImpact, custImpact };
    })
    .sort((x: Attn, y: Attn) => {
      // 1 severity, 2 customer impact, 3 project impact, 4 days overdue desc, 5 float asc
      if (x.sevRank !== y.sevRank) return x.sevRank - y.sevRank;
      const custScore = (c: string) => c.includes('missed') ? 0 : c.includes('at risk') ? 1 : 2;
      const cx = custScore(x.custImpact), cy = custScore(y.custImpact);
      if (cx !== cy) return cx - cy;
      const projScore = (p: string) => p === 'Project forecast affected' ? 0 : p === 'Potential project impact' ? 1 : p === 'Buffer being consumed' ? 2 : 3;
      const px = projScore(x.projImpact), py = projScore(y.projImpact);
      if (px !== py) return px - py;
      if (y.overdue !== x.overdue) return y.overdue - x.overdue;
      const fx = taskFloat(x.a) ?? Infinity, fy = taskFloat(y.a) ?? Infinity;
      return fx - fy;
    });

  rows.push(`<Row ss:Height="20">`
    + cell('Priority', 'sHeader') + cell('Activity', 'sHeaderL')
    + cell('Department', 'sHeader') + cell('Owner', 'sHeader')
    + cell('Status', 'sHeader') + cell('Target Date', 'sHeader')
    + cell('Days Overdue', 'sHeader') + cell('Remaining Float', 'sHeader')
    + cell('Project Impact', 'sHeaderL') + cell('Customer Impact', 'sHeader')
    + cell('Critical Path', 'sHeader') + cell('Reason / Remarks', 'sHeaderL')
    + `</Row>`);

  if (attnRaw.length === 0) {
    rows.push(`<Row ss:Height="22">${mergedCell('No items requiring management attention. All activities are on track.', 'sGreen', totalCols - 1)}</Row>`);
  } else {
    let i = 0;
    for (const it of attnRaw) {
      const a = it.a;
      const alt = i % 2 === 1;
      const rStyle = alt ? 'sRowAlt' : 'sRow';
      const rcStyle = alt ? 'sRowAltC' : 'sRowC';
      rows.push(`<Row ss:Height="20">`
        + cell(it.severity, statusStyle(it.severity, alt))
        + cell(a.task_name, alt ? 'sBoldAlt' : 'sBold')
        + cell(a.assigned_department || '—', rStyle)
        + cell(a.assigned_user_name || 'Unassigned', a.assigned_user_name ? rStyle : (alt ? 'sAmberAlt' : 'sAmber'))
        + cell(formatStatus(a.status), statusStyle(formatStatus(a.status), alt))
        + cell(formatDate(a.planned_finish), rcStyle)
        + cell(it.overdue > 0 ? String(it.overdue) : '—', it.overdue > 0 ? (alt ? 'sRedAlt' : 'sRed') : rcStyle)
        + cell(remainingFloatDisplay(a), rcStyle)
        + cell(it.projImpact, statusStyle(it.projImpact, alt))
        + cell(it.custImpact, statusStyle(it.custImpact, alt))
        + cell(a.is_critical ? 'Yes' : 'No', a.is_critical ? (alt ? 'sRedAlt' : 'sRed') : rcStyle)
        + cell(a.notes || '—', rStyle)
        + `</Row>`);
      i++;
    }
  }
  rows.push(spacerRow(totalCols));

  // ─── RECOVERY / CORRECTIVE ACTION REQUIRED ────────────────────────────────
  // Only activities that actually require action (overdue or blocked).
  const recoveryItems = ctx.activities.filter((a: ActivityRow) =>
    a.status !== 'completed' && a.status !== 'skipped' &&
    ((a.planned_finish && a.planned_finish < ctx.todayStr) || a.status === 'blocked')
  ).sort((a: ActivityRow, b: ActivityRow) => calculateDaysOverdue(b, ctx.todayStr) - calculateDaysOverdue(a, ctx.todayStr));

  rows.push(`<Row ss:Height="24">${mergedCell('RECOVERY / CORRECTIVE ACTION REQUIRED', 'sSection', totalCols - 1)}</Row>`);
  if (recoveryItems.length === 0) {
    rows.push(`<Row ss:Height="22">${mergedCell('No activities currently require recovery action.', 'sGreen', totalCols - 1)}</Row>`);
  } else {
    rows.push(`<Row ss:Height="20">`
      + cell('Activity', 'sHeaderL') + cell('Owner', 'sHeader')
      + cell('Department', 'sHeader') + cell('Current Status', 'sHeader')
      + cell('Days Overdue', 'sHeader') + cell('Current Target', 'sHeader')
      + cell('Required Recovery Date', 'sHeader') + mergedCell('Recovery Action', 'sHeaderL', 1)
      + cell('Escalation', 'sHeader') + cell('', 'sHeader') + cell('', 'sHeader')
      + `</Row>`);
    let i = 0;
    for (const a of recoveryItems) {
      const alt = i % 2 === 1;
      const rStyle = alt ? 'sRowAlt' : 'sRow';
      const rcStyle = alt ? 'sRowAltC' : 'sRowC';
      const overdue = calculateDaysOverdue(a, ctx.todayStr);
      // Recovery date and action are NOT stored anywhere — expose the gap, never fabricate.
      const recoveryAction = a.notes && a.notes.trim() ? a.notes : 'Action not recorded';
      const escalation = (!a.assigned_user_name) ? 'Owner assignment' : (a.is_critical ? 'Critical path' : '—');
      rows.push(`<Row ss:Height="20">`
        + cell(a.task_name, alt ? 'sBoldAlt' : 'sBold')
        + cell(a.assigned_user_name || 'Unassigned', a.assigned_user_name ? rStyle : (alt ? 'sAmberAlt' : 'sAmber'))
        + cell(a.assigned_department || '—', rStyle)
        + cell(formatStatus(a.status), statusStyle(formatStatus(a.status), alt))
        + cell(overdue > 0 ? String(overdue) : '—', overdue > 0 ? (alt ? 'sRedAlt' : 'sRed') : rcStyle)
        + cell(formatDate(a.planned_finish), rcStyle)
        + cell('Not Set', alt ? 'sGrey' : 'sGrey')
        + mergedCell(recoveryAction, rStyle, 1)
        + cell(escalation, rcStyle)
        + cell('', rStyle) + cell('', rStyle)
        + `</Row>`);
      i++;
    }
    rows.push(`<Row ss:Height="14">${mergedCell('Required Recovery Date shows "Not Set" and Recovery Action shows "Action not recorded" where the application holds no such data — these gaps are surfaced deliberately, not fabricated.', 'sFooter', totalCols - 1)}</Row>`);
  }
  rows.push(spacerRow(totalCols));

  // ─── UPCOMING COMMITMENTS (forward-looking, future-dated tasks only) ──────
  rows.push(`<Row ss:Height="24">${mergedCell('UPCOMING COMMITMENTS', 'sSection', totalCols - 1)}</Row>`);
  const upcoming = ctx.activities
    .filter((a: ActivityRow) => {
      if (a.status === 'completed' || a.status === 'skipped') return false;
      if (!a.planned_finish) return false;
      const days = daysBetween(ctx.todayStr, a.planned_finish);
      return days >= 0 && days <= 30; // only future/known dates; overdue stays in exceptions above
    })
    .sort((a: ActivityRow, b: ActivityRow) => (a.planned_finish! < b.planned_finish! ? -1 : 1));

  if (upcoming.length === 0) {
    rows.push(`<Row ss:Height="22">${mergedCell('No upcoming commitments with known dates in the next 30 days.', 'sGrey', totalCols - 1)}</Row>`);
  } else {
    const groups: [string, number, number][] = [['NEXT 7 DAYS', 0, 7], ['NEXT 14 DAYS', 8, 14], ['NEXT 30 DAYS', 15, 30]];
    for (const [label, lo, hi] of groups) {
      const inGroup = upcoming.filter((a: ActivityRow) => {
        const d = daysBetween(ctx.todayStr, a.planned_finish!);
        return d >= lo && d <= hi;
      });
      if (inGroup.length === 0) continue;
      rows.push(`<Row ss:Height="18">${mergedCell(label, 'sHeaderL', totalCols - 1)}</Row>`);
      rows.push(`<Row ss:Height="18">`
        + cell('Activity', 'sHeaderL') + cell('Department', 'sHeader')
        + cell('Owner', 'sHeader') + cell('Target Date', 'sHeader')
        + cell('Status', 'sHeader') + cell('Progress', 'sHeader')
        + cell('Priority', 'sHeader') + cell('Days Remaining', 'sHeader')
        + mergedCell('Risk / Exception', 'sHeaderL', totalCols - 9)
        + `</Row>`);
      let i = 0;
      for (const a of inGroup) {
        const alt = i % 2 === 1;
        const rStyle = alt ? 'sRowAlt' : 'sRow';
        const rcStyle = alt ? 'sRowAltC' : 'sRowC';
        const daysRem = daysBetween(ctx.todayStr, a.planned_finish!);
        const risk = a.status === 'not_started' && daysRem <= 7 ? 'Not started, due soon'
          : !a.assigned_user_name ? 'No owner assigned'
          : '—';
        rows.push(`<Row ss:Height="18">`
          + cell(a.task_name, alt ? 'sBoldAlt' : 'sBold')
          + cell(a.assigned_department || '—', rStyle)
          + cell(a.assigned_user_name || 'Unassigned', a.assigned_user_name ? rStyle : (alt ? 'sAmberAlt' : 'sAmber'))
          + cell(formatDate(a.planned_finish), rcStyle)
          + cell(formatStatus(a.status), statusStyle(formatStatus(a.status), alt))
          + cell(`${a.progress_percentage}%`, rcStyle)
          + cell(formatPriority(a.priority), statusStyle(formatPriority(a.priority), alt))
          + cell(String(daysRem), rcStyle)
          + mergedCell(risk, risk === '—' ? rStyle : (alt ? 'sAmberAlt' : 'sAmber'), totalCols - 9)
          + `</Row>`);
        i++;
      }
    }
  }
  rows.push(spacerRow(totalCols));

  rows.push(`<Row ss:Height="14">${mergedCell(`Generated by MFGCAL  ·  ${formatDate(new Date().toISOString().slice(0, 10))}`, 'sFooter', totalCols - 1)}</Row>`);

  return `<Worksheet ss:Name="Management Attention">
  <Table ss:DefaultRowHeight="16">
   <Column ss:Width="90"/>
   <Column ss:Width="190"/>
   <Column ss:Width="120"/>
   <Column ss:Width="120"/>
   <Column ss:Width="100"/>
   <Column ss:Width="100"/>
   <Column ss:Width="90"/>
   <Column ss:Width="100"/>
   <Column ss:Width="150"/>
   <Column ss:Width="150"/>
   <Column ss:Width="90"/>
   <Column ss:Width="220"/>
   ${rows.join('\n   ')}
  </Table>
  <WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel">
   <Print><FitWidth>1</FitWidth></Print>
   <PageSetup><Layout x:Orientation="Landscape"/></PageSetup>
   <FreezePanes/><FrozenNoSplit/><SplitHorizontal>4</SplitHorizontal><TopRowBottomPane>4</TopRowBottomPane>
  </WorksheetOptions>
 </Worksheet>`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// SHEET 4: PLANNED VS ACTUAL
// ═══════════════════════════════════════════════════════════════════════════════

function buildPlannedVsActualSheet(project: ProjectRow, ctx: any): string {
  const totalCols = 10;
  const rows: string[] = [];

  rows.push(`<Row ss:Height="28">${mergedCell('PLANNED vs ACTUAL — SCHEDULE COMPARISON', 'sTitle', totalCols - 1)}</Row>`);
  rows.push(`<Row ss:Height="18">${mergedCell(`${project.project_name}  ·  ${project.project_number}`, 'sSubtitle', totalCols - 1)}</Row>`);
  rows.push(spacerRow(totalCols));

  rows.push(`<Row ss:Height="20">`
    + cell('Activity', 'sHeaderL') + cell('Code', 'sHeader')
    + cell('Department', 'sHeader') + cell('Owner', 'sHeader')
    + cell('Planned Start', 'sHeader') + cell('Planned Finish', 'sHeader')
    + cell('Actual Start', 'sHeader') + cell('Actual Finish', 'sHeader')
    + cell('Variance', 'sHeader') + cell('Status', 'sHeader')
    + `</Row>`);

  let i = 0;
  for (const a of ctx.activities) {
    const alt = i % 2 === 1;
    const rStyle = alt ? 'sRowAlt' : 'sRow';
    const rcStyle = alt ? 'sRowAltC' : 'sRowC';

    // Calculate variance
    let variance = '—';
    if (a.status === 'completed' && a.actual_finish && a.planned_finish) {
      const diff = Math.round((new Date(a.actual_finish).getTime() - new Date(a.planned_finish).getTime()) / (1000 * 60 * 60 * 24));
      if (diff === 0) variance = 'On time';
      else if (diff < 0) variance = `${Math.abs(diff)}d early`;
      else variance = `${diff}d late`;
    } else if (a.planned_finish && a.status !== 'completed' && a.status !== 'skipped') {
      const diff = Math.round((new Date(ctx.todayStr).getTime() - new Date(a.planned_finish).getTime()) / (1000 * 60 * 60 * 24));
      if (diff > 0) variance = `${diff}d overdue`;
      else variance = `${Math.abs(diff)}d remaining`;
    }

    rows.push(`<Row ss:Height="18">`
      + cell(a.task_name, alt ? 'sBoldAlt' : 'sBold')
      + cell(a.task_code, rcStyle)
      + cell(a.assigned_department || '—', rStyle)
      + cell(a.assigned_user_name || '—', rStyle)
      + cell(formatDate(a.planned_start), rcStyle)
      + cell(formatDate(a.planned_finish), rcStyle)
      + cell(formatDate(a.actual_start), rcStyle)
      + cell(formatDate(a.actual_finish), rcStyle)
      + cell(variance, statusStyle(variance, alt))
      + cell(formatStatus(a.status), statusStyle(formatStatus(a.status), alt))
      + `</Row>`);
    i++;
  }

  if (ctx.activities.length === 0) {
    rows.push(`<Row ss:Height="18">${mergedCell('No activities defined', 'sGrey', totalCols - 1)}</Row>`);
  }

  rows.push(spacerRow(totalCols));
  rows.push(`<Row ss:Height="14">${mergedCell(`Generated by MFGCAL  ·  ${formatDate(new Date().toISOString().slice(0, 10))}`, 'sFooter', totalCols - 1)}</Row>`);

  return `<Worksheet ss:Name="Planned vs Actual">
  <Table ss:DefaultRowHeight="16">
   <Column ss:Width="200"/>
   <Column ss:Width="100"/>
   <Column ss:Width="130"/>
   <Column ss:Width="130"/>
   <Column ss:Width="110"/>
   <Column ss:Width="110"/>
   <Column ss:Width="110"/>
   <Column ss:Width="110"/>
   <Column ss:Width="110"/>
   <Column ss:Width="110"/>
   ${rows.join('\n   ')}
  </Table>
  <WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel">
   <Print><FitWidth>1</FitWidth></Print>
   <PageSetup><Layout x:Orientation="Landscape"/></PageSetup>
   <FreezePanes/><FrozenNoSplit/><SplitHorizontal>4</SplitHorizontal><TopRowBottomPane>4</TopRowBottomPane>
  </WorksheetOptions>
 </Worksheet>`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// SHEET 5: ACTIVITY DETAILS (Full detailed table)
// ═══════════════════════════════════════════════════════════════════════════════

function buildActivityDetailsSheet(project: ProjectRow, ctx: any): string {
  const totalCols = 14;
  const rows: string[] = [];

  rows.push(`<Row ss:Height="28">${mergedCell('ACTIVITY / TASK DETAILS', 'sTitle', totalCols - 1)}</Row>`);
  rows.push(`<Row ss:Height="18">${mergedCell(`${project.project_name}  ·  ${project.project_number}  ·  ${project.total_tasks} activities`, 'sSubtitle', totalCols - 1)}</Row>`);
  rows.push(spacerRow(totalCols));

  rows.push(`<Row ss:Height="22">`
    + cell('Code', 'sHeader') + cell('Activity Name', 'sHeaderL')
    + cell('Department', 'sHeader') + cell('Assigned To', 'sHeader')
    + cell('Status', 'sHeader') + cell('Priority', 'sHeader')
    + cell('Progress', 'sHeader') + cell('Planned Start', 'sHeader')
    + cell('Planned Finish', 'sHeader') + cell('Actual Start', 'sHeader')
    + cell('Actual Finish', 'sHeader') + cell('Days Overdue', 'sHeader')
    + cell('Critical Path', 'sHeader') + cell('Remarks', 'sHeaderL')
    + `</Row>`);

  let i = 0;
  for (const a of ctx.activities) {
    const alt = i % 2 === 1;
    const rStyle = alt ? 'sRowAlt' : 'sRow';
    const rcStyle = alt ? 'sRowAltC' : 'sRowC';
    const overdue = calculateDaysOverdue(a, ctx.todayStr);
    const statusText = formatStatus(a.status);
    const prioText = formatPriority(a.priority);

    rows.push(`<Row ss:Height="18">`
      + cell(a.task_code, rcStyle)
      + cell(a.task_name, alt ? 'sBoldAlt' : 'sBold')
      + cell(a.assigned_department || '—', rStyle)
      + cell(a.assigned_user_name || '—', rStyle)
      + cell(statusText, statusStyle(statusText, alt))
      + cell(prioText, statusStyle(prioText, alt))
      + cell(`${a.progress_percentage}%`, rcStyle)
      + cell(formatDate(a.planned_start), rcStyle)
      + cell(formatDate(a.planned_finish), rcStyle)
      + cell(formatDate(a.actual_start), rcStyle)
      + cell(formatDate(a.actual_finish), rcStyle)
      + cell(overdue > 0 ? String(overdue) : '—', overdue > 0 ? (alt ? 'sRedAlt' : 'sRed') : rcStyle)
      + cell(a.is_critical ? 'Yes' : 'No', a.is_critical ? (alt ? 'sRedAlt' : 'sRed') : rcStyle)
      + cell(a.notes || '—', rStyle)
      + `</Row>`);
    i++;
  }

  if (ctx.activities.length === 0) {
    rows.push(`<Row ss:Height="18">${mergedCell('No activities defined', 'sGrey', totalCols - 1)}</Row>`);
  }

  rows.push(spacerRow(totalCols));
  rows.push(`<Row ss:Height="14">${mergedCell(`Generated by MFGCAL  ·  ${formatDate(new Date().toISOString().slice(0, 10))}`, 'sFooter', totalCols - 1)}</Row>`);

  return `<Worksheet ss:Name="Activity Details">
  <Table ss:DefaultRowHeight="16">
   <Column ss:Width="90"/>
   <Column ss:Width="220"/>
   <Column ss:Width="130"/>
   <Column ss:Width="130"/>
   <Column ss:Width="100"/>
   <Column ss:Width="80"/>
   <Column ss:Width="80"/>
   <Column ss:Width="100"/>
   <Column ss:Width="100"/>
   <Column ss:Width="100"/>
   <Column ss:Width="100"/>
   <Column ss:Width="90"/>
   <Column ss:Width="90"/>
   <Column ss:Width="250"/>
   ${rows.join('\n   ')}
  </Table>
  <WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel">
   <Print><FitWidth>1</FitWidth></Print>
   <PageSetup><Layout x:Orientation="Landscape"/></PageSetup>
   <FreezePanes/><FrozenNoSplit/><SplitHorizontal>4</SplitHorizontal><TopRowBottomPane>4</TopRowBottomPane>
  </WorksheetOptions>
 </Worksheet>`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// SHEET 6: MILESTONES
// ═══════════════════════════════════════════════════════════════════════════════

function buildMilestonesSheetXml(ctx: any): string {
  const totalCols = 8;
  const rows: string[] = [];

  rows.push(`<Row ss:Height="28">${mergedCell('PROJECT MILESTONES', 'sTitle', totalCols - 1)}</Row>`);
  rows.push(spacerRow(totalCols));

  if (ctx.milestones.length === 0) {
    rows.push(`<Row ss:Height="24">${mergedCell('MILESTONE TRACKING NOT CONFIGURED', 'sSection', totalCols - 1)}</Row>`);
    rows.push(`<Row ss:Height="20">${mergedCell('No project milestones are currently defined.', 'sGrey', totalCols - 1)}</Row>`);
    rows.push(`<Row ss:Height="20">${mergedCell('Milestone-based management tracking is therefore unavailable for this project.', 'sGrey', totalCols - 1)}</Row>`);
  } else {
    rows.push(`<Row ss:Height="20">`
      + cell('Milestone', 'sHeaderL') + cell('Linked Activity', 'sHeaderL')
      + cell('Planned Date', 'sHeader') + cell('Actual Date', 'sHeader')
      + cell('Status', 'sHeader') + cell('Progress', 'sHeader')
      + cell('Critical', 'sHeader') + cell('Variance', 'sHeader')
      + `</Row>`);

    let i = 0;
    for (const m of ctx.milestones) {
      const alt = i % 2 === 1;
      const rStyle = alt ? 'sRowAlt' : 'sRow';
      const rcStyle = alt ? 'sRowAltC' : 'sRowC';
      const variance = calculateMilestoneVariance(m);
      const statusText = formatStatus(m.status);

      rows.push(`<Row ss:Height="18">`
        + cell(m.milestone_name, alt ? 'sBoldAlt' : 'sBold')
        + cell(m.task_name || '—', rStyle)
        + cell(formatDate(m.planned_date), rcStyle)
        + cell(formatDate(m.actual_date), rcStyle)
        + cell(statusText, statusStyle(statusText, alt))
        + cell(m.progress_percentage != null ? `${m.progress_percentage}%` : '—', rcStyle)
        + cell(m.is_critical ? 'Yes' : 'No', m.is_critical ? (alt ? 'sRedAlt' : 'sRed') : rcStyle)
        + cell(variance, statusStyle(variance, alt))
        + `</Row>`);
      i++;
    }
  }

  rows.push(spacerRow(totalCols));
  rows.push(`<Row ss:Height="14">${mergedCell(`Generated by MFGCAL  ·  ${formatDate(new Date().toISOString().slice(0, 10))}`, 'sFooter', totalCols - 1)}</Row>`);

  return `<Worksheet ss:Name="Milestones">
  <Table ss:DefaultRowHeight="16">
   <Column ss:Width="200"/>
   <Column ss:Width="200"/>
   <Column ss:Width="110"/>
   <Column ss:Width="110"/>
   <Column ss:Width="110"/>
   <Column ss:Width="90"/>
   <Column ss:Width="90"/>
   <Column ss:Width="120"/>
   ${rows.join('\n   ')}
  </Table>
  <WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel">
   <Print><FitWidth>1</FitWidth></Print>
   <PageSetup><Layout x:Orientation="Landscape"/></PageSetup>
   <FreezePanes/><FrozenNoSplit/><SplitHorizontal>3</SplitHorizontal><TopRowBottomPane>3</TopRowBottomPane>
  </WorksheetOptions>
 </Worksheet>`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// SHEET 7: RISKS / HEALTH
// ═══════════════════════════════════════════════════════════════════════════════

function buildRisksSheetXml(ctx: any): string {
  const totalCols = 11;
  const rows: string[] = [];

  rows.push(`<Row ss:Height="28">${mergedCell('RISK ASSESSMENT & SCHEDULE HEALTH', 'sTitle', totalCols - 1)}</Row>`);
  rows.push(spacerRow(totalCols));

  const activeRisks = ctx.risks.filter((r: any) => r.is_active);
  const resolvedRisks = ctx.risks.filter((r: any) => !r.is_active);

  const riskHeader = () => `<Row ss:Height="20">`
    + cell('Risk Source', 'sHeaderL') + cell('Severity', 'sHeader')
    + cell('Status', 'sHeader') + cell('Related Activity', 'sHeaderL')
    + cell('Reason', 'sHeaderL') + cell('Impact', 'sHeaderL')
    + cell('Impact Days', 'sHeader') + cell('Customer Impact', 'sHeader')
    + cell('Detected', 'sHeader') + cell('Resolved', 'sHeader')
    + cell('', 'sHeader')
    + `</Row>`;

  const renderRisk = (r: any, alt: boolean) => {
    const rStyle = alt ? 'sRowAlt' : 'sRow';
    const rcStyle = alt ? 'sRowAltC' : 'sRowC';
    const severity = formatStatus(r.risk_level);
    const riskStatus = r.is_active ? 'Active' : 'Resolved';
    // Customer impact only when active AND forecast impact would exceed available customer float.
    let custImpact = 'No current impact';
    if (!r.is_active) custImpact = 'Historical';
    else if (ctx.customerFloat === null) custImpact = 'Not available';
    else if (r.forecast_impact_days != null && r.forecast_impact_days > ctx.customerFloat) custImpact = 'Customer deadline at risk';
    return `<Row ss:Height="18">`
      + cell(formatRiskSource(r.risk_source), alt ? 'sBoldAlt' : 'sBold')
      + cell(severity, statusStyle(severity, alt))
      + cell(riskStatus, r.is_active ? statusStyle('active attention', alt) : (alt ? 'sGreenAlt' : 'sGreen'))
      + cell(r.related_task_name || '—', rStyle)
      + cell(r.risk_reason || '—', rStyle)
      + cell(r.impact_description || '—', rStyle)
      + cell(r.forecast_impact_days != null ? String(r.forecast_impact_days) : '—', rcStyle)
      + cell(custImpact, statusStyle(custImpact, alt))
      + cell(formatDate(r.detected_at), rcStyle)
      + cell(formatDate(r.resolved_at), rcStyle)
      + cell('', rStyle)
      + `</Row>`;
  };

  // ─── ACTIVE RISKS ─────────────────────────────────────────────────────────
  rows.push(`<Row ss:Height="24">${mergedCell('ACTIVE RISKS', 'sSection', totalCols - 1)}</Row>`);
  if (activeRisks.length === 0) {
    rows.push(`<Row ss:Height="22">${mergedCell('No active risks identified.', 'sGreen', totalCols - 1)}</Row>`);
  } else {
    rows.push(riskHeader());
    // Sort active risks by severity (critical→low)
    const sevOrder: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3, none: 4 };
    const sorted = [...activeRisks].sort((a, b) => (sevOrder[a.risk_level] ?? 5) - (sevOrder[b.risk_level] ?? 5));
    sorted.forEach((r, i) => rows.push(renderRisk(r, i % 2 === 1)));
  }
  rows.push(spacerRow(totalCols));

  // ─── RESOLVED RISKS (historical) ──────────────────────────────────────────
  rows.push(`<Row ss:Height="24">${mergedCell('RESOLVED RISKS (HISTORICAL)', 'sSection', totalCols - 1)}</Row>`);
  if (resolvedRisks.length === 0) {
    rows.push(`<Row ss:Height="22">${mergedCell('No resolved risks on record.', 'sGrey', totalCols - 1)}</Row>`);
  } else {
    rows.push(riskHeader());
    resolvedRisks.forEach((r: any, i: number) => rows.push(renderRisk(r, i % 2 === 1)));
  }
  rows.push(spacerRow(totalCols));

  // ─── SCHEDULE BUFFER / FLOAT ──────────────────────────────────────────────
  rows.push(`<Row ss:Height="24">${mergedCell('SCHEDULE BUFFER / FLOAT', 'sSection', totalCols - 1)}</Row>`);
  const floatItems = ctx.activities.filter((a: ActivityRow) => a.status !== 'completed' && a.status !== 'skipped');
  if (floatItems.length === 0) {
    rows.push(`<Row ss:Height="22">${mergedCell('No open activities with schedule buffer to report.', 'sGrey', totalCols - 1)}</Row>`);
  } else {
    rows.push(`<Row ss:Height="20">`
      + cell('Activity', 'sHeaderL') + cell('Target Finish', 'sHeader')
      + cell('Current Status', 'sHeader') + cell('Days Overdue', 'sHeader')
      + cell('Remaining Float', 'sHeader') + cell('Float Consumption %', 'sHeader')
      + cell('Project Impact', 'sHeaderL') + cell('Customer Impact', 'sHeader')
      + cell('', 'sHeader') + cell('', 'sHeader') + cell('', 'sHeader')
      + `</Row>`);
    // Sort by remaining float ascending (least buffer first), then by days overdue.
    const sorted = [...floatItems].sort((a: ActivityRow, b: ActivityRow) => {
      const fa = taskFloat(a) ?? Infinity, fb = taskFloat(b) ?? Infinity;
      if (fa !== fb) return fa - fb;
      return calculateDaysOverdue(b, ctx.todayStr) - calculateDaysOverdue(a, ctx.todayStr);
    });
    let i = 0;
    for (const a of sorted) {
      const alt = i % 2 === 1;
      const rStyle = alt ? 'sRowAlt' : 'sRow';
      const rcStyle = alt ? 'sRowAltC' : 'sRowC';
      const overdue = calculateDaysOverdue(a, ctx.todayStr);
      const consumption = deriveFloatConsumptionPct(a, ctx.todayStr);
      const projImpact = deriveProjectImpact(a, ctx.todayStr, ctx.customerFloat);
      const custImpact = deriveCustomerImpact(a, ctx.todayStr, ctx.customerFloat);
      rows.push(`<Row ss:Height="18">`
        + cell(a.task_name, alt ? 'sBoldAlt' : 'sBold')
        + cell(formatDate(a.planned_finish), rcStyle)
        + cell(formatStatus(a.status), statusStyle(formatStatus(a.status), alt))
        + cell(overdue > 0 ? String(overdue) : '—', overdue > 0 ? (alt ? 'sRedAlt' : 'sRed') : rcStyle)
        + cell(remainingFloatDisplay(a), rcStyle)
        + cell(consumption === null ? 'Not available' : `${consumption}%`, consumption !== null && consumption >= 100 ? (alt ? 'sRedAlt' : 'sRed') : rcStyle)
        + cell(projImpact, statusStyle(projImpact, alt))
        + cell(custImpact, statusStyle(custImpact, alt))
        + cell('', rStyle) + cell('', rStyle) + cell('', rStyle)
        + `</Row>`);
      i++;
    }
    rows.push(`<Row ss:Height="14">${mergedCell('Float Consumption % is shown only where the original schedule float is known (> 0). "Not available" indicates the metric cannot be reliably derived.', 'sFooter', totalCols - 1)}</Row>`);
  }
  rows.push(spacerRow(totalCols));

  // ─── DEPENDENCIES ─────────────────────────────────────────────────────────
  rows.push(`<Row ss:Height="24">${mergedCell('ACTIVITY DEPENDENCIES', 'sSection', totalCols - 1)}</Row>`);
  if (!ctx.hasDependencies) {
    rows.push(`<Row ss:Height="22">${mergedCell('Dependency data not configured.', 'sGrey', totalCols - 1)}</Row>`);
  } else {
    rows.push(`<Row ss:Height="20">`
      + cell('Activity', 'sHeaderL') + mergedCell('Depends On (Predecessors)', 'sHeaderL', totalCols - 2)
      + `</Row>`);
    let i = 0;
    for (const a of ctx.activities) {
      const preds = ctx.predecessorMap.get(a.id);
      if (!preds || preds.length === 0) continue;
      const alt = i % 2 === 1;
      rows.push(`<Row ss:Height="18">`
        + cell(a.task_name, alt ? 'sBoldAlt' : 'sBold')
        + mergedCell(preds.join(', '), alt ? 'sRowAlt' : 'sRow', totalCols - 2)
        + `</Row>`);
      i++;
    }
  }
  rows.push(spacerRow(totalCols));

  // ─── HISTORICAL TREND ─────────────────────────────────────────────────────
  // No historical snapshot store exists in the application — never fabricate a trend.
  rows.push(`<Row ss:Height="24">${mergedCell('HISTORICAL TREND', 'sSection', totalCols - 1)}</Row>`);
  rows.push(`<Row ss:Height="22">${mergedCell('Historical trend data not available.', 'sGrey', totalCols - 1)}</Row>`);
  rows.push(spacerRow(totalCols));

  rows.push(`<Row ss:Height="14">${mergedCell(`Generated by MFGCAL  ·  ${formatDate(new Date().toISOString().slice(0, 10))}`, 'sFooter', totalCols - 1)}</Row>`);

  return `<Worksheet ss:Name="Risks">
  <Table ss:DefaultRowHeight="16">
   <Column ss:Width="150"/>
   <Column ss:Width="90"/>
   <Column ss:Width="90"/>
   <Column ss:Width="160"/>
   <Column ss:Width="180"/>
   <Column ss:Width="180"/>
   <Column ss:Width="90"/>
   <Column ss:Width="140"/>
   <Column ss:Width="110"/>
   <Column ss:Width="110"/>
   <Column ss:Width="90"/>
   ${rows.join('\n   ')}
  </Table>
  <WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel">
   <Print><FitWidth>1</FitWidth></Print>
   <PageSetup><Layout x:Orientation="Landscape"/></PageSetup>
   <FreezePanes/><FrozenNoSplit/><SplitHorizontal>3</SplitHorizontal><TopRowBottomPane>3</TopRowBottomPane>
  </WorksheetOptions>
 </Worksheet>`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// SHEET 8: APPROVALS
// ═══════════════════════════════════════════════════════════════════════════════

function buildApprovalsSheetXml(ctx: any): string {
  const totalCols = 11;
  const rows: string[] = [];

  rows.push(`<Row ss:Height="28">${mergedCell('APPROVAL STATUS', 'sTitle', totalCols - 1)}</Row>`);
  rows.push(spacerRow(totalCols));

  // Approval age (days) from requested_at to decided_at (or today for pending).
  const approvalAge = (requestedAt: string | null, decidedAt: string | null): string => {
    if (!requestedAt) return 'Not available';
    const end = decidedAt || ctx.todayStr;
    const d = daysBetween(requestedAt.slice(0, 10), end.slice(0, 10));
    return d >= 0 ? `${d}d` : 'Not available';
  };

  rows.push(`<Row ss:Height="20">`
    + cell('Activity', 'sHeaderL') + cell('Code', 'sHeader')
    + cell('Approval Dept', 'sHeader') + cell('Approval Status', 'sHeader')
    + cell('Requested By', 'sHeader') + cell('Requested Date', 'sHeader')
    + cell('Decision By', 'sHeader') + cell('Decision Date', 'sHeader')
    + cell('Approval Age', 'sHeader') + cell('Evidence Status', 'sHeader')
    + cell('Management Impact', 'sHeaderL')
    + `</Row>`);

  if (ctx.approvals.length === 0) {
    // Show activities that have requires_approval
    const approvalActivities = ctx.activities.filter((a: ActivityRow) => a.requires_approval);
    if (approvalActivities.length === 0) {
      rows.push(`<Row ss:Height="18">${mergedCell('No approval records available.', 'sGrey', totalCols - 1)}</Row>`);
    } else {
      let i = 0;
      for (const a of approvalActivities) {
        const alt = i % 2 === 1;
        const rStyle = alt ? 'sRowAlt' : 'sRow';
        const rcStyle = alt ? 'sRowAltC' : 'sRowC';
        rows.push(`<Row ss:Height="18">`
          + cell(a.task_name, alt ? 'sBoldAlt' : 'sBold') + cell(a.task_code, rcStyle)
          + cell(a.approval_department_name || '—', rStyle) + cell('Not Yet Requested', 'sGrey')
          + cell('—', rStyle) + cell('—', rcStyle)
          + cell('—', rStyle) + cell('—', rcStyle)
          + cell('—', rcStyle) + cell(ctx.evidenceTaskIds.has(a.id) ? 'Required' : 'N/A', rcStyle)
          + cell('Approval not yet requested', rStyle)
          + `</Row>`);
        i++;
      }
    }
  } else {
    let i = 0;
    for (const ar of ctx.approvals) {
      const alt = i % 2 === 1;
      const rStyle = alt ? 'sRowAlt' : 'sRow';
      const rcStyle = alt ? 'sRowAltC' : 'sRowC';
      const statusText = formatStatus(ar.status);
      const activity = ctx.activities.find((a: ActivityRow) => a.id === ar.task_id);
      const evidenceStatus = activity && ctx.evidenceTaskIds.has(activity.id)
        ? (activity.status === 'completed' ? 'Complete' : 'Pending') : 'N/A';
      const mgmtImpact = ar.status === 'pending' ? 'Blocking progress'
        : ar.status === 'rejected' ? 'Rework required'
        : evidenceStatus === 'Pending' ? 'Awaiting evidence'
        : 'None';

      rows.push(`<Row ss:Height="18">`
        + cell(ar.task_name, alt ? 'sBoldAlt' : 'sBold') + cell(ar.task_code, rcStyle)
        + cell(ar.approver_dept_name || '—', rStyle) + cell(statusText, statusStyle(statusText, alt))
        + cell(ar.requested_by_name || '—', rStyle) + cell(formatDate(ar.requested_at), rcStyle)
        + cell(ar.approver_name || '—', rStyle) + cell(formatDate(ar.decided_at), rcStyle)
        + cell(approvalAge(ar.requested_at, ar.decided_at), ar.status === 'pending' ? (alt ? 'sAmberAlt' : 'sAmber') : rcStyle)
        + cell(evidenceStatus, statusStyle(evidenceStatus, alt))
        + cell(mgmtImpact, statusStyle(mgmtImpact === 'None' ? 'on track' : mgmtImpact, alt))
        + `</Row>`);
      i++;
    }
  }

  rows.push(spacerRow(totalCols));
  rows.push(`<Row ss:Height="14">${mergedCell(`Generated by MFGCAL  ·  ${formatDate(new Date().toISOString().slice(0, 10))}`, 'sFooter', totalCols - 1)}</Row>`);

  return `<Worksheet ss:Name="Approvals">
  <Table ss:DefaultRowHeight="16">
   <Column ss:Width="190"/>
   <Column ss:Width="90"/>
   <Column ss:Width="130"/>
   <Column ss:Width="120"/>
   <Column ss:Width="120"/>
   <Column ss:Width="110"/>
   <Column ss:Width="120"/>
   <Column ss:Width="110"/>
   <Column ss:Width="100"/>
   <Column ss:Width="110"/>
   <Column ss:Width="160"/>
   ${rows.join('\n   ')}
  </Table>
  <WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel">
   <Print><FitWidth>1</FitWidth></Print>
   <PageSetup><Layout x:Orientation="Landscape"/></PageSetup>
   <FreezePanes/><FrozenNoSplit/><SplitHorizontal>3</SplitHorizontal><TopRowBottomPane>3</TopRowBottomPane>
  </WorksheetOptions>
 </Worksheet>`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// SHEET 9: EVIDENCE
// ═══════════════════════════════════════════════════════════════════════════════

function buildEvidenceSheetXml(ctx: any): string {
  const totalCols = 8;
  const rows: string[] = [];

  rows.push(`<Row ss:Height="28">${mergedCell('EVIDENCE REQUIREMENTS', 'sTitle', totalCols - 1)}</Row>`);
  rows.push(spacerRow(totalCols));

  if (ctx.evidence.length === 0) {
    rows.push(`<Row ss:Height="22">${mergedCell('No evidence records available.', 'sGrey', totalCols - 1)}</Row>`);
  } else {
    // ─── Evidence readiness summary ──────────────────────────────────────
    const required = ctx.evidence.filter((e: any) => e.is_required);
    const requiredCount = required.length;
    const submittedCount = ctx.evidence.filter((e: any) => e.is_satisfied).length;
    const verifiedCount = required.filter((e: any) => e.is_satisfied).length;
    const missingCount = required.filter((e: any) => !e.is_satisfied).length;

    rows.push(`<Row ss:Height="24">${mergedCell('EVIDENCE READINESS', 'sSection', totalCols - 1)}</Row>`);
    rows.push(`<Row ss:Height="18">`
      + cell('Required Evidence', 'sHeader') + cell('Submitted Evidence', 'sHeader')
      + cell('Verified Evidence', 'sHeader') + cell('Missing Evidence', 'sHeader')
      + cell('Readiness', 'sHeaderL') + cell('', 'sHeader') + cell('', 'sHeader') + cell('', 'sHeader')
      + `</Row>`);
    const readiness = requiredCount > 0 ? `${verifiedCount} / ${requiredCount} verified` : 'No required evidence';
    rows.push(`<Row ss:Height="18">`
      + cell(String(requiredCount), 'sRowC', 'Number')
      + cell(String(submittedCount), 'sRowC', 'Number')
      + cell(String(verifiedCount), verifiedCount === requiredCount && requiredCount > 0 ? 'sGreen' : 'sRowC', 'Number')
      + cell(String(missingCount), missingCount > 0 ? 'sRed' : 'sGreen', 'Number')
      + cell(readiness, missingCount > 0 ? 'sAmber' : (requiredCount > 0 ? 'sGreen' : 'sGrey'))
      + cell('', 'sRow') + cell('', 'sRow') + cell('', 'sRow')
      + `</Row>`);
    rows.push(spacerRow(totalCols));

    rows.push(`<Row ss:Height="20">`
      + cell('Activity', 'sHeaderL') + cell('Code', 'sHeader')
      + cell('Evidence Name', 'sHeaderL') + cell('Document Type', 'sHeader')
      + cell('Required', 'sHeader') + cell('Status', 'sHeader')
      + cell('Verified', 'sHeader') + cell('Verification Date', 'sHeader')
      + `</Row>`);

    let i = 0;
    for (const e of ctx.evidence) {
      const alt = i % 2 === 1;
      const rStyle = alt ? 'sRowAlt' : 'sRow';
      const rcStyle = alt ? 'sRowAltC' : 'sRowC';
      const statusText = e.is_satisfied ? 'Submitted' : (e.is_required ? 'Pending (Required)' : 'Pending (Optional)');

      rows.push(`<Row ss:Height="18">`
        + cell(e.task_name, alt ? 'sBoldAlt' : 'sBold')
        + cell(e.task_code, rcStyle)
        + cell(e.requirement_label, rStyle)
        + cell(e.document_category || '—', rcStyle)
        + cell(e.is_required ? 'Yes' : 'No', rcStyle)
        + cell(statusText, statusStyle(statusText, alt))
        + cell(e.is_satisfied ? 'Verified' : 'Not Submitted', statusStyle(e.is_satisfied ? 'Verified' : 'Not Submitted', alt))
        + cell('Not available', rcStyle)
        + `</Row>`);
      i++;
    }
    rows.push(`<Row ss:Height="14">${mergedCell('Verification Date is shown as "Not available" — the application does not currently record an evidence verification date.', 'sFooter', totalCols - 1)}</Row>`);
  }

  rows.push(spacerRow(totalCols));
  rows.push(`<Row ss:Height="14">${mergedCell(`Generated by MFGCAL  ·  ${formatDate(new Date().toISOString().slice(0, 10))}`, 'sFooter', totalCols - 1)}</Row>`);

  return `<Worksheet ss:Name="Evidence">
  <Table ss:DefaultRowHeight="16">
   <Column ss:Width="200"/>
   <Column ss:Width="100"/>
   <Column ss:Width="200"/>
   <Column ss:Width="140"/>
   <Column ss:Width="90"/>
   <Column ss:Width="140"/>
   <Column ss:Width="110"/>
   <Column ss:Width="120"/>
   ${rows.join('\n   ')}
  </Table>
  <WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel">
   <Print><FitWidth>1</FitWidth></Print>
   <PageSetup><Layout x:Orientation="Landscape"/></PageSetup>
   <FreezePanes/><FrozenNoSplit/><SplitHorizontal>3</SplitHorizontal><TopRowBottomPane>3</TopRowBottomPane>
  </WorksheetOptions>
 </Worksheet>`;
}
