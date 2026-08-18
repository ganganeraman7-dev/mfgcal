/**
 * MfgCal Report Center — Rebuilt Engine v2.0
 *
 * 14 reports across 4 categories. Every report consumes existing services.
 * No duplicate calculation engines. No generic fallbacks. No mock data.
 *
 * Categories:
 *   A. EXECUTIVE (2) — Performance Summary, Win/Loss Analysis
 *   B. RFQ (5) — Master, Pipeline/Status, Ageing, Delay, Traceability
 *   C. PROJECT (5) — Master, Progress, Milestone/Readiness, Risk, Timeline
 *   D. CUSTOMER (2) — Master, Performance
 *
 * Architecture rules:
 *   - Reports are READ-ONLY consumers of existing business logic
 *   - No modification of frozen Phase 11/12 engines
 *   - Company isolation enforced on every query
 *   - CSV export uses the same filtered dataset as UI
 */

import { getStatusFromDays } from '../customers/status';

// ============================================================
// TYPES
// ============================================================

export type ReportCategory = 'executive' | 'rfq' | 'project' | 'customer';
export type ReportFormat = 'pdf' | 'excel' | 'csv';
export type ScheduleFrequency = 'daily' | 'weekly' | 'monthly' | 'quarterly';

export interface ReportFilters {
  company_id: string;
  date_from?: string;
  date_to?: string;
  year?: number;
  quarter?: number;
  month?: number;
  customer_id?: string;
  project_id?: string;
  project_status?: string;
  industry?: string;
  product_type?: string;
  department_id?: string;
  user_id?: string;
  priority?: string;
  status?: string;
}

export interface ReportResult {
  title: string;
  description: string;
  generated_at: string;
  filters: ReportFilters;
  columns: string[];
  rows: Record<string, any>[];
  totals?: Record<string, number>;
  kpis?: Record<string, number | string>[];
}

// ============================================================
// REPORT CATALOG (14 reports, 4 categories)
// ============================================================

export const REPORT_CATALOG: { id: string; name: string; category: ReportCategory; description: string }[] = [
  // Executive (2)
  { id: 'exec_summary', name: 'Executive Performance Summary', category: 'executive', description: 'KPIs: RFQs received/quoted/won/lost, quote value, win rate, cycle time, active projects, risk overview.' },
  { id: 'exec_win_loss', name: 'RFQ Win/Loss Analysis', category: 'executive', description: 'Won vs lost breakdown by customer, industry, product type, owner, and loss reasons.' },
  // RFQ (5)
  { id: 'rfq_master', name: 'RFQ Master Report', category: 'rfq', description: 'Complete RFQ dataset with customer, part, status, age, value, and project linkage.' },
  { id: 'rfq_status', name: 'RFQ Pipeline Report', category: 'rfq', description: 'RFQs grouped by workflow status with count and value per status.' },
  { id: 'rfq_ageing', name: 'RFQ Ageing Report', category: 'rfq', description: 'Open RFQ age distribution in buckets (0-7, 8-14, 15-30, 31-60, 60+ days).' },
  { id: 'rfq_delay', name: 'RFQ Delay Report', category: 'rfq', description: 'Overdue open RFQs with delay days, owner, customer, and current status.' },
  { id: 'rfq_traceability', name: 'RFQ Traceability Report', category: 'rfq', description: 'RFQ workflow transitions, status changes, approvals, and revision history for audit compliance.' },
  // Project (5)
  { id: 'project_master', name: 'Project Master Report', category: 'project', description: 'All projects with status, progress, task counts, milestone status, risk level, and customer.' },
  { id: 'project_progress', name: 'Project Progress Report', category: 'project', description: 'Task completion, velocity, overdue tasks, and schedule status per project.' },
  { id: 'project_milestone', name: 'Project Milestone & Readiness Report', category: 'project', description: 'Milestone status, readiness percentage, blocking requirements, and target dates.' },
  { id: 'project_risk', name: 'Project Risk Report', category: 'project', description: 'Active risks per project: risk level, risk sources, highest-risk entities, and risk drivers.' },
  { id: 'project_timeline', name: 'Project Timeline Report', category: 'project', description: 'Project activity log: events, users, dates, and relevant entities.' },
  // Customer (2)
  { id: 'customer_master', name: 'Customer Master Report', category: 'customer', description: 'Customer list with contact information, total RFQs, and active pipeline value.' },
  { id: 'customer_performance', name: 'Customer Performance Report', category: 'customer', description: 'Customer win rate, pipeline value, average RFQ value, growth, and health status.' },
];

// ============================================================
// QUERY ENGINE
// ============================================================

export async function generateReport(db: D1Database, reportId: string, filters: ReportFilters): Promise<ReportResult> {
  const def = REPORT_CATALOG.find(r => r.id === reportId);
  if (!def) throw new Error(`Report "${reportId}" not found`);

  const startTime = Date.now();
  const result = await executeReportQuery(db, reportId, filters);
  const genTime = Date.now() - startTime;

  // Log generation (non-critical)
  try {
    await db.prepare(`INSERT INTO report_logs (id, company_id, report_type, report_name, format, filters_applied, generated_by, generation_time_ms, created_at) VALUES (?, ?, ?, ?, 'query', ?, ?, ?, datetime('now'))`)
      .bind(crypto.randomUUID(), filters.company_id, reportId, def.name, JSON.stringify(filters), filters.user_id || 'system', genTime).run();
  } catch (e) { /* logging failure is non-critical */ }

  return { title: def.name, description: def.description, generated_at: new Date().toISOString(), filters, ...result };
}

// ============================================================
// REPORT QUERY IMPLEMENTATIONS
// ============================================================

const CLOSED_STATUSES = `('won','lost','cancelled','archived','hold')`;
const ACTIVE_PROJECT_STATUSES = `('planning','active','on_hold')`;

async function executeReportQuery(db: D1Database, reportId: string, f: ReportFilters): Promise<{ columns: string[]; rows: any[]; totals?: Record<string, number>; kpis?: any[] }> {
  const c = f.company_id;
  const dateFilter = buildDateFilter(f);
  const ageExpr = `CAST(julianday('now','+5 hours','+30 minutes') - julianday(COALESCE(r.rfq_received_date, r.created_at)) AS INTEGER)`;

  switch (reportId) {

    // ─── EXECUTIVE: Performance Summary ─────────────────────────────────
    case 'exec_summary': {
      const kpis = await getExecKpis(db, c, f);
      return { columns: [], rows: [], kpis };
    }

    // ─── EXECUTIVE: Win/Loss Analysis ───────────────────────────────────
    case 'exec_win_loss': {
      const yr = f.year || new Date().getFullYear();
      const yearFilter = f.date_from && f.date_to ? `AND o.outcome_date BETWEEN '${f.date_from}' AND '${f.date_to} 23:59:59'` : `AND strftime('%Y', o.outcome_date) = '${yr}'`;

      // Use rfq_outcomes as canonical source (aligned with analytics service)
      // Field order matches column declaration exactly
      const rows = await db.prepare(`
        SELECT r.rfq_number, cu.company_name as customer,
          COALESCE(r.industry, '—') as industry,
          COALESCE(r.product_category, '—') as product_category,
          COALESCE(u.name, '—') as owner, o.outcome,
          COALESCE(r.total_quote_value, r.estimated_value, 0) as value,
          r.created_at, o.outcome_date,
          COALESCE(o.loss_reason, '—') as loss_reason
        FROM rfq_outcomes o
        JOIN rfqs r ON o.rfq_id = r.id
        LEFT JOIN customers cu ON r.customer_id = cu.id
        LEFT JOIN users u ON r.user_id = u.id
        WHERE o.company_id = ? AND o.outcome IN ('won','lost') ${yearFilter}
        ORDER BY o.outcome_date DESC, r.created_at DESC LIMIT 500
      `).bind(c).all<any>();

      // Calculate summary KPIs
      const results = rows.results || [];
      const won = results.filter(r => r.outcome === 'won');
      const lost = results.filter(r => r.outcome === 'lost');
      const totalClosed = won.length + lost.length;
      const wonValue = won.reduce((s, r) => s + (r.value || 0), 0);
      const lostValue = lost.reduce((s, r) => s + (r.value || 0), 0);
      const kpis = [
        { label: 'Won', value: won.length },
        { label: 'Lost', value: lost.length },
        { label: 'Win Rate', value: totalClosed > 0 ? `${Math.round((won.length / totalClosed) * 100)}%` : '—' },
        { label: 'Won Value', value: wonValue },
        { label: 'Lost Value', value: lostValue },
      ];

      return {
        columns: ['RFQ Number', 'Customer', 'Industry', 'Product Category', 'Owner', 'Outcome', 'Value', 'Created', 'Outcome Date', 'Loss Reason'],
        rows: results,
        kpis,
      };
    }

    // ─── RFQ: Master Report ─────────────────────────────────────────────
    case 'rfq_master': {
      const customerFilter = f.customer_id ? `AND r.customer_id = '${f.customer_id}'` : '';
      const statusFilter = f.status ? `AND r.status = '${f.status}'` : '';
      const rows = await db.prepare(`
        SELECT r.rfq_number, cu.company_name as customer, r.part_name,
          r.product_category as category, COALESCE(u.name,'—') as owner,
          r.status, r.created_at as created, r.quote_submission_due_date as due_date,
          ${ageExpr} as age, COALESCE(r.total_quote_value, r.estimated_value, 0) as value,
          r.priority, p.project_number
        FROM rfqs r
        LEFT JOIN customers cu ON r.customer_id = cu.id
        LEFT JOIN users u ON r.user_id = u.id
        LEFT JOIN projects p ON r.project_id = p.id
        WHERE r.company_id = ? ${dateFilter} ${customerFilter} ${statusFilter}
        ORDER BY r.created_at DESC LIMIT 500
      `).bind(c).all<any>();
      return {
        columns: ['RFQ Number', 'Customer', 'Part Name', 'Category', 'Owner', 'Status', 'Created', 'Due Date', 'Age', 'Value', 'Priority', 'Project'],
        rows: rows.results || [],
      };
    }

    // ─── RFQ: Pipeline/Status Report ────────────────────────────────────
    case 'rfq_status': {
      const rows = await db.prepare(`
        SELECT r.status, COUNT(*) as count,
          COALESCE(SUM(COALESCE(r.total_quote_value, r.estimated_value)), 0) as value
        FROM rfqs r
        WHERE r.company_id = ? ${dateFilter}
        GROUP BY r.status ORDER BY count DESC
      `).bind(c).all<any>();
      return { columns: ['Status', 'Count', 'Value'], rows: rows.results || [] };
    }

    // ─── RFQ: Ageing Report ─────────────────────────────────────────────
    case 'rfq_ageing': {
      const buckets = [
        { l: '0-7 Days', min: 0, max: 7 },
        { l: '8-14 Days', min: 8, max: 14 },
        { l: '15-30 Days', min: 15, max: 30 },
        { l: '31-60 Days', min: 31, max: 60 },
        { l: '60+ Days', min: 61, max: 9999 },
      ];
      const total = (await db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status NOT IN ${CLOSED_STATUSES}`).bind(c).first<{ c: number }>())?.c || 1;
      const rows: any[] = [];
      for (const b of buckets) {
        const r = await db.prepare(`
          SELECT COUNT(*) as count,
            COALESCE(SUM(COALESCE(total_quote_value, estimated_value)), 0) as value
          FROM rfqs
          WHERE company_id = ? AND status NOT IN ${CLOSED_STATUSES}
            AND ROUND(julianday('now','+5 hours','+30 minutes') - julianday(COALESCE(rfq_received_date, created_at))) >= ?
            AND ROUND(julianday('now','+5 hours','+30 minutes') - julianday(COALESCE(rfq_received_date, created_at))) <= ?
        `).bind(c, b.min, b.max).first<any>();
        rows.push({ bucket: b.l, count: r?.count || 0, value: r?.value || 0, percentage: Math.round(((r?.count || 0) / total) * 100) });
      }
      return { columns: ['Bucket', 'Count', 'Value', '%'], rows };
    }

    // ─── RFQ: Delay Report ──────────────────────────────────────────────
    case 'rfq_delay': {
      const rows = await db.prepare(`
        SELECT r.rfq_number, cu.company_name as customer, COALESCE(u.name,'—') as owner,
          r.quote_submission_due_date as due_date,
          CAST(julianday('now','+5 hours','+30 minutes') - julianday(r.quote_submission_due_date) AS INTEGER) as delay_days,
          r.status, r.priority, p.project_number
        FROM rfqs r
        LEFT JOIN customers cu ON r.customer_id = cu.id
        LEFT JOIN users u ON r.user_id = u.id
        LEFT JOIN projects p ON r.project_id = p.id
        WHERE r.company_id = ? AND r.quote_submission_due_date IS NOT NULL
          AND r.quote_submission_due_date < date('now','+5 hours','+30 minutes')
          AND r.status NOT IN ${CLOSED_STATUSES} ${dateFilter}
        ORDER BY delay_days DESC LIMIT 200
      `).bind(c).all<any>();
      return {
        columns: ['RFQ Number', 'Customer', 'Owner', 'Due Date', 'Delay Days', 'Status', 'Priority', 'Project'],
        rows: rows.results || [],
      };
    }

    // ─── RFQ: Traceability Report (FIXED — uses rfq_status_log) ─────────
    case 'rfq_traceability': {
      const rfqFilter = f.status ? `AND r.rfq_number = '${f.status}'` : ''; // Allow filtering by RFQ number via status field
      const rows = await db.prepare(`
        SELECT sl.created_at as event_date, r.rfq_number, cu.company_name as customer,
          sl.old_status, sl.new_status, sl.reason,
          COALESCE(u.name,'—') as performed_by
        FROM rfq_status_log sl
        JOIN rfqs r ON sl.rfq_id = r.id
        LEFT JOIN customers cu ON r.customer_id = cu.id
        LEFT JOIN users u ON sl.user_id = u.id
        WHERE r.company_id = ? ${dateFilter.replace(/r\.created_at/g, 'sl.created_at')} ${rfqFilter}
        ORDER BY sl.created_at DESC LIMIT 500
      `).bind(c).all<any>();
      return {
        columns: ['Event Date', 'RFQ Number', 'Customer', 'Old Status', 'New Status', 'Reason', 'Performed By'],
        rows: rows.results || [],
      };
    }

    // ─── PROJECT: Master Report ─────────────────────────────────────────
    case 'project_master': {
      const statusFilter = f.project_status ? `AND p.status = '${f.project_status}'` : '';
      const customerFilter = f.customer_id ? `AND p.customer_id = '${f.customer_id}'` : '';
      const rows = await db.prepare(`
        SELECT p.id as project_id, p.project_number, p.project_name, cu.company_name as customer,
          p.status, p.progress_percentage as progress,
          p.total_tasks, p.completed_tasks,
          p.planned_start_date as start_date, p.planned_end_date as end_date,
          p.deadline, COALESCE(u.name,'—') as created_by,
          p.created_at
        FROM projects p
        LEFT JOIN customers cu ON p.customer_id = cu.id
        LEFT JOIN users u ON p.created_by = u.id
        WHERE p.company_id = ? ${statusFilter} ${customerFilter}
        ORDER BY p.created_at DESC LIMIT 200
      `).bind(c).all<any>();

      // Enrich with overdue task counts — single batch query, no per-project lookups
      const rawRows = rows.results || [];
      let overdueMap = new Map<string, number>();
      if (rawRows.length > 0) {
        try {
          const overdueCounts = await db.prepare(`
            SELECT project_id, COUNT(*) as overdue_count
            FROM project_tasks
            WHERE company_id = ? AND status NOT IN ('completed','skipped')
              AND planned_finish IS NOT NULL
              AND planned_finish < date('now','+5 hours','+30 minutes')
            GROUP BY project_id
          `).bind(c).all<any>();
          overdueMap = new Map((overdueCounts.results || []).map((r: any) => [r.project_id, r.overdue_count]));
        } catch { /* overdue enrichment is non-critical */ }
      }

      // Reorder fields to match column declaration exactly
      const projectRows = rawRows.map((row: any) => ({
        project_number: row.project_number,
        project_name: row.project_name,
        customer: row.customer,
        status: row.status,
        progress: row.progress ?? 0,
        total_tasks: row.total_tasks ?? 0,
        completed_tasks: row.completed_tasks ?? 0,
        overdue_tasks: overdueMap.get(row.project_id) || 0,
        start_date: row.start_date,
        end_date: row.end_date,
        deadline: row.deadline,
        created_by: row.created_by,
        created_at: row.created_at,
      }));

      return {
        columns: ['Project Number', 'Project Name', 'Customer', 'Status', 'Progress %', 'Total Tasks', 'Completed Tasks', 'Overdue Tasks', 'Start Date', 'End Date', 'Deadline', 'Created By', 'Created'],
        rows: projectRows,
      };
    }

    // ─── PROJECT: Progress Report ───────────────────────────────────────
    case 'project_progress': {
      const statusFilter = f.project_status ? `AND p.status = '${f.project_status}'` : `AND p.status IN ${ACTIVE_PROJECT_STATUSES}`;
      const rows = await db.prepare(`
        SELECT p.id as project_id, p.project_number, p.project_name, cu.company_name as customer,
          p.status, p.progress_percentage as progress,
          p.total_tasks, p.completed_tasks,
          (p.total_tasks - p.completed_tasks) as remaining_tasks,
          p.planned_start_date, p.planned_end_date, p.deadline
        FROM projects p
        LEFT JOIN customers cu ON p.customer_id = cu.id
        WHERE p.company_id = ? ${statusFilter}
        ORDER BY p.progress_percentage ASC, p.deadline ASC LIMIT 200
      `).bind(c).all<any>();

      // Enrich with overdue counts and velocity — batch queries, no per-project lookups
      const rawRows = rows.results || [];
      let overdueMap = new Map<string, number>();
      let velocityMap = new Map<string, number>();
      try {
        const overdueCounts = await db.prepare(`
          SELECT project_id, COUNT(*) as overdue_count
          FROM project_tasks
          WHERE company_id = ? AND status NOT IN ('completed','skipped')
            AND planned_finish IS NOT NULL
            AND planned_finish < date('now','+5 hours','+30 minutes')
          GROUP BY project_id
        `).bind(c).all<any>();
        overdueMap = new Map((overdueCounts.results || []).map((r: any) => [r.project_id, r.overdue_count]));

        // Get recent velocity (tasks completed in last 7 days per project)
        const velocityCounts = await db.prepare(`
          SELECT project_id, COUNT(*) as recent_completions
          FROM project_timeline_events
          WHERE company_id = ? AND event_type = 'task_completed'
            AND performed_at >= datetime('now', '-7 days')
          GROUP BY project_id
        `).bind(c).all<any>();
        velocityMap = new Map((velocityCounts.results || []).map((r: any) => [r.project_id, r.recent_completions]));
      } catch { /* enrichment non-critical */ }

      // Reorder fields to match column declaration exactly
      const projectRows = rawRows.map((row: any) => ({
        project_number: row.project_number,
        project_name: row.project_name,
        customer: row.customer,
        status: row.status,
        progress: row.progress ?? 0,
        total_tasks: row.total_tasks ?? 0,
        completed_tasks: row.completed_tasks ?? 0,
        remaining_tasks: row.remaining_tasks ?? 0,
        overdue_tasks: overdueMap.get(row.project_id) || 0,
        velocity_7d: velocityMap.get(row.project_id) || 0,
        start_date: row.planned_start_date,
        end_date: row.planned_end_date,
        deadline: row.deadline,
      }));

      return {
        columns: ['Project Number', 'Project Name', 'Customer', 'Status', 'Progress %', 'Total Tasks', 'Completed', 'Remaining', 'Overdue Tasks', 'Velocity (7d)', 'Start Date', 'End Date', 'Deadline'],
        rows: projectRows,
      };
    }

    // ─── PROJECT: Milestone & Readiness Report ──────────────────────────
    case 'project_milestone': {
      const statusFilter = f.project_status ? `AND p.status = '${f.project_status}'` : `AND p.status IN ${ACTIVE_PROJECT_STATUSES}`;
      const rows = await db.prepare(`
        SELECT p.project_number, p.project_name, pm.milestone_name,
          pm.status as milestone_status, pm.planned_date, pm.actual_date,
          pm.task_id as milestone_task_id,
          pt.is_critical, pt.total_float
        FROM project_milestones pm
        JOIN projects p ON pm.project_id = p.id
        JOIN project_tasks pt ON pm.task_id = pt.id
        WHERE pm.company_id = ? ${statusFilter}
        ORDER BY p.project_number, pm.planned_date ASC LIMIT 500
      `).bind(c).all<any>();

      // Enrich with readiness data — single batch query, no per-milestone lookups
      const milestoneRows = rows.results || [];
      try {
        const readinessData = await db.prepare(`
          SELECT milestone_task_id, readiness_percent, is_ready, required_total, required_completed
          FROM milestone_readiness_state
          WHERE company_id = ?
        `).bind(c).all<any>();
        const readinessMap = new Map((readinessData.results || []).map((r: any) => [r.milestone_task_id, r]));

        for (const row of milestoneRows) {
          const readiness = readinessMap.get(row.milestone_task_id);
          row.readiness_percent = readiness ? readiness.readiness_percent : null;
          row.is_ready = readiness ? (readiness.is_ready ? 'Yes' : 'No') : '—';
          row.blocking_count = readiness ? (readiness.required_total - readiness.required_completed) : 0;
          // Remove internal milestone_task_id from output
          delete row.milestone_task_id;
        }
      } catch {
        // readiness enrichment non-critical — set defaults
        for (const row of milestoneRows) {
          row.readiness_percent = null;
          row.is_ready = '—';
          row.blocking_count = 0;
          delete row.milestone_task_id;
        }
      }

      return {
        columns: ['Project Number', 'Project Name', 'Milestone', 'Status', 'Planned Date', 'Actual Date', 'Critical Path', 'Float', 'Readiness %', 'Ready', 'Blocking Count'],
        rows: milestoneRows,
      };
    }

    // ─── PROJECT: Risk Report ───────────────────────────────────────────
    case 'project_risk': {
      // Consume existing risk engine persisted data
      const statusFilter = f.project_status ? `AND p.status = '${f.project_status}'` : `AND p.status IN ${ACTIVE_PROJECT_STATUSES}`;
      const rows = await db.prepare(`
        SELECT p.project_number, p.project_name, cu.company_name as customer,
          p.status as project_status,
          COUNT(CASE WHEN ra.is_active = 1 THEN 1 END) as active_risks,
          COUNT(CASE WHEN ra.is_active = 1 AND ra.risk_level = 'critical' THEN 1 END) as critical_risks,
          COUNT(CASE WHEN ra.is_active = 1 AND ra.risk_level = 'high' THEN 1 END) as high_risks,
          COUNT(CASE WHEN ra.is_active = 1 AND ra.risk_level = 'medium' THEN 1 END) as medium_risks,
          COUNT(CASE WHEN ra.is_active = 1 AND ra.risk_level = 'low' THEN 1 END) as low_risks,
          COUNT(CASE WHEN ra.is_active = 1 AND ra.entity_type = 'task' THEN 1 END) as task_risks,
          COUNT(CASE WHEN ra.is_active = 1 AND ra.entity_type = 'milestone' THEN 1 END) as milestone_risks,
          COUNT(CASE WHEN ra.is_active = 1 AND ra.risk_source = 'dependency_delay' THEN 1 END) as dependency_risks,
          MAX(CASE WHEN ra.is_active = 1 THEN ra.risk_level END) as overall_risk
        FROM projects p
        LEFT JOIN customers cu ON p.customer_id = cu.id
        LEFT JOIN project_risk_assessments ra ON ra.project_id = p.id AND ra.company_id = p.company_id
        WHERE p.company_id = ? ${statusFilter}
        GROUP BY p.id
        ORDER BY active_risks DESC, p.project_number LIMIT 200
      `).bind(c).all<any>();

      // Compute totals
      const results = rows.results || [];
      const totals = {
        active_risks: results.reduce((s, r: any) => s + (r.active_risks || 0), 0),
        critical_risks: results.reduce((s, r: any) => s + (r.critical_risks || 0), 0),
        high_risks: results.reduce((s, r: any) => s + (r.high_risks || 0), 0),
      };

      return {
        columns: ['Project Number', 'Project Name', 'Customer', 'Project Status', 'Active Risks', 'Critical', 'High', 'Medium', 'Low', 'Task Risks', 'Milestone Risks', 'Dependency Risks', 'Overall Risk'],
        rows: results,
        totals,
      };
    }

    // ─── PROJECT: Timeline Report ───────────────────────────────────────
    case 'project_timeline': {
      const projectFilter = f.project_id ? `AND pte.project_id = '${f.project_id}'` : '';
      const rows = await db.prepare(`
        SELECT p.project_number, p.project_name, pte.event_type,
          pte.event_title, pte.event_description,
          COALESCE(pte.performed_by_name, '—') as performed_by,
          pte.performed_at, pt.task_name as related_task
        FROM project_timeline_events pte
        JOIN projects p ON pte.project_id = p.id
        LEFT JOIN project_tasks pt ON pte.task_id = pt.id
        WHERE pte.company_id = ? ${projectFilter}
          ${f.date_from ? `AND pte.performed_at >= '${f.date_from}'` : ''}
          ${f.date_to ? `AND pte.performed_at <= '${f.date_to} 23:59:59'` : ''}
        ORDER BY pte.performed_at DESC LIMIT 500
      `).bind(c).all<any>();
      return {
        columns: ['Project Number', 'Project Name', 'Event Type', 'Title', 'Description', 'Performed By', 'Date/Time', 'Related Task'],
        rows: rows.results || [],
      };
    }

    // ─── CUSTOMER: Master Report ────────────────────────────────────────
    case 'customer_master': {
      const rows = await db.prepare(`
        SELECT cu.company_name as customer, cu.contact_person, cu.email, cu.phone,
          COUNT(r.id) as total_rfqs,
          COALESCE(SUM(CASE WHEN r.status NOT IN ${CLOSED_STATUSES} THEN 1 ELSE 0 END), 0) as open_rfqs,
          COALESCE(SUM(COALESCE(r.total_quote_value, r.estimated_value)), 0) as total_value,
          MAX(r.created_at) as last_rfq_date
        FROM customers cu
        LEFT JOIN rfqs r ON r.customer_id = cu.id AND r.company_id = cu.company_id
        WHERE cu.company_id = ?
        GROUP BY cu.id
        ORDER BY total_rfqs DESC LIMIT 200
      `).bind(c).all<any>();
      return {
        columns: ['Customer', 'Contact Person', 'Email', 'Phone', 'Total RFQs', 'Open RFQs', 'Total Value', 'Last RFQ Date'],
        rows: rows.results || [],
      };
    }

    // ─── CUSTOMER: Performance Report ───────────────────────────────────
    case 'customer_performance': {
      const yr = new Date().getFullYear();
      const rows = await db.prepare(`
        SELECT cu.company_name as customer,
          COUNT(r.id) as total_rfqs,
          SUM(CASE WHEN r.status NOT IN ${CLOSED_STATUSES} THEN 1 ELSE 0 END) as open_rfqs,
          SUM(CASE WHEN r.status = 'won' THEN 1 ELSE 0 END) as won,
          SUM(CASE WHEN r.status = 'lost' THEN 1 ELSE 0 END) as lost,
          COALESCE(SUM(CASE WHEN r.status NOT IN ${CLOSED_STATUSES} THEN COALESCE(r.total_quote_value, r.estimated_value) ELSE 0 END), 0) as pipeline_value,
          COALESCE(SUM(CASE WHEN r.status = 'won' THEN COALESCE(r.total_quote_value, r.estimated_value) ELSE 0 END), 0) as won_value,
          COALESCE(AVG(COALESCE(r.total_quote_value, r.estimated_value)), 0) as avg_rfq_value,
          SUM(CASE WHEN strftime('%Y', r.created_at) = '${yr}' THEN 1 ELSE 0 END) as current_year_rfqs,
          SUM(CASE WHEN strftime('%Y', r.created_at) = '${yr - 1}' THEN 1 ELSE 0 END) as previous_year_rfqs,
          MAX(r.created_at) as last_rfq_date
        FROM customers cu
        LEFT JOIN rfqs r ON r.customer_id = cu.id AND r.company_id = cu.company_id
        WHERE cu.company_id = ?
        GROUP BY cu.id
        HAVING total_rfqs > 0
        ORDER BY pipeline_value DESC LIMIT 100
      `).bind(c).all<any>();

      // Reorder fields to match column declaration exactly
      const results = (rows.results || []).map((r: any) => {
        const closed = (r.won || 0) + (r.lost || 0);
        const prevYear = r.previous_year_rfqs || 0;
        const daysSince = r.last_rfq_date ? Math.floor((Date.now() - new Date(r.last_rfq_date).getTime()) / 86400000) : 999;
        return {
          customer: r.customer,
          total_rfqs: r.total_rfqs || 0,
          open_rfqs: r.open_rfqs || 0,
          won: r.won || 0,
          lost: r.lost || 0,
          win_rate: closed > 0 ? `${Math.round((r.won / closed) * 100)}%` : '—',
          pipeline_value: r.pipeline_value || 0,
          won_value: r.won_value || 0,
          avg_rfq_value: Math.round(r.avg_rfq_value || 0),
          current_year_rfqs: r.current_year_rfqs || 0,
          growth: prevYear > 0 ? `${Math.round(((r.current_year_rfqs - prevYear) / prevYear) * 100)}%` : '—',
          health: getStatusFromDays(daysSince).label,
          last_rfq_date: r.last_rfq_date,
        };
      });

      return {
        columns: ['Customer', 'Total RFQs', 'Open', 'Won', 'Lost', 'Win Rate', 'Pipeline Value', 'Won Value', 'Avg RFQ Value', 'Current Year RFQs', 'Growth', 'Health', 'Last RFQ Date'],
        rows: results,
      };
    }

    default:
      throw new Error(`Report "${reportId}" is not implemented`);
  }
}

// ============================================================
// EXECUTIVE KPIs (consumes direct SQL — aligned with analytics/service.ts pattern)
// ============================================================

async function getExecKpis(db: D1Database, c: string, f: ReportFilters) {
  const yr = f.year || new Date().getFullYear();
  const [total, open, won, lost, pipeline, overdue, avgAge, avgCycle, avgMargin, activeProjects, projectsAtRisk] = await Promise.all([
    db.prepare(`SELECT COUNT(*) as v FROM rfqs WHERE company_id = ?`).bind(c).first<{ v: number }>(),
    db.prepare(`SELECT COUNT(*) as v FROM rfqs WHERE company_id = ? AND status NOT IN ('won','lost','cancelled','archived','hold')`).bind(c).first<{ v: number }>(),
    db.prepare(`SELECT COUNT(*) as v FROM rfqs WHERE company_id = ? AND status = 'won' AND strftime('%Y', COALESCE(won_at, created_at)) = ?`).bind(c, String(yr)).first<{ v: number }>(),
    db.prepare(`SELECT COUNT(*) as v FROM rfqs WHERE company_id = ? AND status = 'lost' AND strftime('%Y', created_at) = ?`).bind(c, String(yr)).first<{ v: number }>(),
    db.prepare(`SELECT COALESCE(SUM(COALESCE(total_quote_value, estimated_value)),0) as v FROM rfqs WHERE company_id = ? AND status NOT IN ('won','lost','cancelled','archived','hold')`).bind(c).first<{ v: number }>(),
    db.prepare(`SELECT COUNT(*) as v FROM rfqs WHERE company_id = ? AND quote_submission_due_date < date('now','+5 hours','+30 minutes') AND status NOT IN ('won','lost','cancelled','archived','hold')`).bind(c).first<{ v: number }>(),
    db.prepare(`SELECT COALESCE(AVG(ROUND(julianday('now','+5 hours','+30 minutes') - julianday(COALESCE(rfq_received_date, created_at)))), 0) as v FROM rfqs WHERE company_id = ? AND status NOT IN ('won','lost','cancelled','archived','hold')`).bind(c).first<{ v: number }>(),
    db.prepare(`SELECT COALESCE(AVG(julianday(won_at) - julianday(COALESCE(rfq_received_date, created_at))), 0) as v FROM rfqs WHERE company_id = ? AND status = 'won' AND won_at IS NOT NULL`).bind(c).first<{ v: number }>(),
    db.prepare(`SELECT COALESCE(AVG(final_margin_pct), 0) as v FROM cost_sheets WHERE company_id = ? AND status = 'approved'`).bind(c).first<{ v: number }>(),
    db.prepare(`SELECT COUNT(*) as v FROM projects WHERE company_id = ? AND status IN ('planning','active','on_hold')`).bind(c).first<{ v: number }>(),
    db.prepare(`SELECT COUNT(DISTINCT project_id) as v FROM project_risk_assessments WHERE company_id = ? AND is_active = 1 AND risk_level IN ('high','critical')`).bind(c).first<{ v: number }>(),
  ]);

  const w = won?.v || 0, l = lost?.v || 0;
  return [
    { label: 'Total RFQs', value: total?.v || 0 },
    { label: 'Open RFQs', value: open?.v || 0 },
    { label: 'Won (YTD)', value: w },
    { label: 'Lost (YTD)', value: l },
    { label: 'Win Rate', value: (w + l) > 0 ? `${Math.round((w / (w + l)) * 100)}%` : '—' },
    { label: 'Pipeline Value', value: pipeline?.v || 0 },
    { label: 'Overdue RFQs', value: overdue?.v || 0 },
    { label: 'Avg RFQ Age', value: `${Math.round(avgAge?.v || 0)}d` },
    { label: 'Avg Cycle Time', value: `${Math.round(avgCycle?.v || 0)}d` },
    { label: 'Avg Margin', value: `${Math.round((avgMargin?.v || 0) * 10) / 10}%` },
    { label: 'Active Projects', value: activeProjects?.v || 0 },
    { label: 'Projects at Risk', value: projectsAtRisk?.v || 0 },
  ];
}

// ============================================================
// UTILITY
// ============================================================

function buildDateFilter(f: ReportFilters): string {
  if (f.date_from && f.date_to) return `AND r.created_at BETWEEN '${f.date_from}' AND '${f.date_to} 23:59:59'`;
  if (f.year && f.month) return `AND strftime('%Y-%m', r.created_at) = '${f.year}-${String(f.month).padStart(2, '0')}'`;
  if (f.year) return `AND strftime('%Y', r.created_at) = '${f.year}'`;
  return '';
}

// ============================================================
// EXPORT ENGINE
// ============================================================

export function exportToCsv(result: ReportResult): string {
  if (result.columns.length === 0 && result.kpis && result.kpis.length > 0) {
    // KPI-only report (executive summary)
    const header = 'Metric,Value';
    const rows = result.kpis.map(k => `"${k.label}","${k.value}"`);
    return [header, ...rows].join('\n');
  }

  const header = result.columns.join(',');
  const rows = result.rows.map(row => {
    return result.columns.map(col => {
      const key = col.toLowerCase().replace(/ /g, '_').replace(/%/g, 'pct');
      const val = row[key] ?? row[Object.keys(row)[result.columns.indexOf(col)]] ?? '';
      return `"${String(val).replace(/"/g, '""')}"`;
    }).join(',');
  });
  return [header, ...rows].join('\n');
}

export function exportToExcelXml(result: ReportResult): string {
  if (result.columns.length === 0 && result.kpis && result.kpis.length > 0) {
    const rows = result.kpis.map(k => `<tr><td>${k.label}</td><td>${k.value}</td></tr>`).join('');
    return `<?xml version="1.0"?><html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"></head><body><table><thead><tr><th>Metric</th><th>Value</th></tr></thead><tbody>${rows}</tbody></table></body></html>`;
  }

  const header = result.columns.map(c => `<th>${c}</th>`).join('');
  const rows = result.rows.map(row => {
    const cells = Object.values(row).map(v => `<td>${v ?? ''}</td>`).join('');
    return `<tr>${cells}</tr>`;
  }).join('');
  return `<?xml version="1.0"?><html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"></head><body><table><thead><tr>${header}</tr></thead><tbody>${rows}</tbody></table></body></html>`;
}

// ============================================================
// SCHEDULED REPORTS
// ============================================================

export async function processScheduledReports(db: D1Database, env: { BREVO_API_KEY: string }): Promise<number> {
  const due = await db.prepare(`SELECT sr.*, s.name as report_name, s.report_type, s.filters, s.columns FROM scheduled_reports sr JOIN saved_reports s ON sr.report_id = s.id WHERE sr.is_active = 1 AND sr.next_run_at <= datetime('now')`).all<any>();

  let processed = 0;
  for (const schedule of due.results || []) {
    const filters = JSON.parse(schedule.filters || '{}');
    filters.company_id = schedule.company_id;
    try {
      const result = await generateReport(db, schedule.report_type, filters);
      const csv = exportToCsv(result);

      // Queue email to recipients
      const recipients = JSON.parse(schedule.recipients || '[]');
      for (const email of recipients) {
        await db.prepare(`INSERT INTO email_queue (id, company_id, rfq_id, recipient_email, email_type, subject, status, body_html, created_at) VALUES (?, ?, NULL, ?, 'scheduled_report', ?, 'pending', ?, datetime('now'))`)
          .bind(crypto.randomUUID(), schedule.company_id, email, `Scheduled Report: ${schedule.report_name}`, `<p>Please find attached report: ${schedule.report_name}</p><pre>${csv.slice(0, 5000)}</pre>`).run();
      }
    } catch (e) {
      console.error(`[Scheduled Report Error] ${schedule.report_name}:`, e instanceof Error ? e.message : e);
    }

    // Update next run
    const nextRun = calculateNextRun(schedule.schedule);
    await db.prepare(`UPDATE scheduled_reports SET last_run_at = datetime('now'), next_run_at = ? WHERE id = ?`).bind(nextRun, schedule.id).run();
    processed++;
  }
  return processed;
}

function calculateNextRun(frequency: string): string {
  const now = new Date();
  switch (frequency) {
    case 'daily': now.setDate(now.getDate() + 1); break;
    case 'weekly': now.setDate(now.getDate() + 7); break;
    case 'monthly': now.setMonth(now.getMonth() + 1); break;
    case 'quarterly': now.setMonth(now.getMonth() + 3); break;
  }
  return now.toISOString().replace('T', ' ').slice(0, 19);
}

// ============================================================
// SECURITY
// ============================================================

export function canAccessReport(accessType: string, reportCategory: ReportCategory): boolean {
  if (accessType === 'admin' || accessType === 'super_admin' || accessType === 'owner') return true;
  if (accessType === 'management') return true;
  if (accessType === 'business_development' && ['rfq', 'customer', 'executive', 'project'].includes(reportCategory)) return true;
  if (['product_development', 'manufacturing_engineering', 'tool_engineering', 'material', 'sourcing', 'customer_pricing'].includes(accessType)) {
    return ['rfq', 'project'].includes(reportCategory);
  }
  // Legacy role fallback
  if (accessType === 'sales' && ['rfq', 'customer'].includes(reportCategory)) return true;
  if (['engineering', 'procurement', 'costing'].includes(accessType) && ['rfq', 'project'].includes(reportCategory)) return true;
  return false;
}
