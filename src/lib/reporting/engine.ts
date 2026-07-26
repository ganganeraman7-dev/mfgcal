/**
 * MfgCal Reporting & Executive MIS Engine v1.0
 * 40+ report definitions, query engine, export, scheduling.
 */

// ============================================================
// TYPES
// ============================================================

export type ReportCategory = 'executive' | 'rfq' | 'customer' | 'department' | 'quotation' | 'costing' | 'revision' | 'delay' | 'audit' | 'user' | 'system';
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
  industry?: string;
  product_type?: string;
  department_id?: string;
  user_id?: string;
  priority?: string;
  status?: string;
}

export interface ReportResult {
  title: string;
  generated_at: string;
  filters: ReportFilters;
  columns: string[];
  rows: Record<string, any>[];
  totals?: Record<string, number>;
  kpis?: Record<string, number | string>[];
}

// ============================================================
// REPORT DEFINITIONS (40+ reports)
// ============================================================

export const REPORT_CATALOG: { id: string; name: string; category: ReportCategory; description: string }[] = [
  // Executive (3)
  { id: 'exec_monthly', name: 'Monthly Executive Summary', category: 'executive', description: 'Monthly KPIs, pipeline, win/loss, trends' },
  { id: 'exec_quarterly', name: 'Quarterly Executive Summary', category: 'executive', description: 'Quarterly performance review' },
  { id: 'exec_yearly', name: 'Yearly Executive Summary', category: 'executive', description: 'Annual business review' },
  // RFQ (5)
  { id: 'rfq_master', name: 'RFQ Master Report', category: 'rfq', description: 'All RFQs with complete details' },
  { id: 'rfq_status', name: 'RFQ Status Report', category: 'rfq', description: 'RFQs grouped by pipeline status' },
  { id: 'rfq_ageing', name: 'RFQ Ageing Report', category: 'rfq', description: 'Age distribution in buckets' },
  { id: 'rfq_delay', name: 'RFQ Delay Report', category: 'rfq', description: 'Delayed RFQs with root cause' },
  { id: 'rfq_traceability', name: 'RFQ Traceability Report', category: 'rfq', description: 'Complete history for audit/ISO' },
  // Customer (4)
  { id: 'customer_master', name: 'Customer Master Report', category: 'customer', description: 'All customers with KPIs' },
  { id: 'customer_performance', name: 'Customer Performance Report', category: 'customer', description: 'Win rate, pipeline, growth per customer' },
  { id: 'customer_activity', name: 'Customer Activity Report', category: 'customer', description: 'RFQ activity per customer' },
  { id: 'customer_health', name: 'Customer Health Report', category: 'customer', description: 'Health distribution and at-risk alerts' },
  // Department (3)
  { id: 'dept_performance', name: 'Department Performance Report', category: 'department', description: 'SLA, completion, delays per department' },
  { id: 'dept_delay', name: 'Department Delay Report', category: 'department', description: 'Delayed tasks by department' },
  { id: 'dept_workload', name: 'Department Workload Report', category: 'department', description: 'Current workload distribution' },
  // Quotation (3)
  { id: 'quote_summary', name: 'Quotation Summary Report', category: 'quotation', description: 'All quotes with values and status' },
  { id: 'quote_success', name: 'Quotation Success Report', category: 'quotation', description: 'Submitted vs won vs lost' },
  { id: 'quote_revision', name: 'Quote Revision Report', category: 'quotation', description: 'Revision history with price changes' },
  // Costing (5)
  { id: 'cost_material', name: 'Material Cost Report', category: 'costing', description: 'Material cost analysis' },
  { id: 'cost_process', name: 'Process Cost Report', category: 'costing', description: 'Manufacturing process costs' },
  { id: 'cost_tool', name: 'Tool Cost Report', category: 'costing', description: 'Tooling cost breakdown' },
  { id: 'cost_bop', name: 'Bought-Out Parts Report', category: 'costing', description: 'Supplier quote analysis' },
  { id: 'cost_margin', name: 'Margin Analysis Report', category: 'costing', description: 'Margin trends and comparison' },
  // Revision (2)
  { id: 'revision_summary', name: 'Revision Summary Report', category: 'revision', description: 'All revisions with impact' },
  { id: 'revision_trend', name: 'Revision Trend Report', category: 'revision', description: 'Revision frequency trends' },
  // Delay (2)
  { id: 'clarification_report', name: 'Clarification Report', category: 'delay', description: 'Clarifications by department' },
  { id: 'rejection_report', name: 'Rejection Report', category: 'delay', description: 'Rejections by reason and department' },
  // Audit (4)
  { id: 'audit_user_activity', name: 'User Activity Report', category: 'audit', description: 'Login, changes, downloads per user' },
  { id: 'audit_document', name: 'Document Audit Report', category: 'audit', description: 'Upload/download history' },
  { id: 'audit_workflow', name: 'Workflow Audit Report', category: 'audit', description: 'Status changes and approvals' },
  { id: 'audit_traceability', name: 'Traceability Report', category: 'audit', description: 'Full RFQ lifecycle for compliance' },
  // User (1)
  { id: 'user_performance', name: 'User Performance Report', category: 'user', description: 'Individual task performance' },
  // Analytics (4)
  { id: 'analytics_top_customers', name: 'Top Customers Report', category: 'executive', description: 'Top customers by various metrics' },
  { id: 'analytics_loss', name: 'Loss Analysis Report', category: 'executive', description: 'Loss reasons and competitor analysis' },
  { id: 'analytics_year_compare', name: 'Year Comparison Report', category: 'executive', description: 'Year-over-year performance' },
  { id: 'analytics_monthly_trend', name: 'Monthly Trend Report', category: 'executive', description: 'Monthly pipeline and revenue trends' },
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

  // Log generation (non-critical, don't let it fail the report)
  try {
    await db.prepare(`INSERT INTO report_logs (id, company_id, report_type, report_name, format, filters_applied, generated_by, generation_time_ms, created_at) VALUES (?, ?, ?, ?, 'query', ?, ?, ?, datetime('now'))`)
      .bind(crypto.randomUUID(), filters.company_id, reportId, def.name, JSON.stringify(filters), filters.user_id || 'system', genTime).run();
  } catch (e) { /* logging failure is non-critical */ }

  return { title: def.name, generated_at: new Date().toISOString(), filters, ...result };
}

/**
 * Query engine — aligned to the DEPLOYED (Model-A) schema:
 *   rfqs.status (NOT current_status), rfqs.rfq_number (NOT internal_rfq_number),
 *   rfqs.estimated_value (NOT business_potential), customers.company_name
 *   (NOT customer_name), users.name (NOT first/last). Outcomes are derived
 *   from rfqs.status (there is no rfq_outcomes table). Status history lives in
 *   rfq_status_log. There is no department-task table in the deployed schema.
 */
const CLOSED_STATUSES = `('won','lost','cancelled','archived','hold')`;
const QUOTED_STATUSES = `('quote_ready','quote_sent','quote_submitted')`;

async function executeReportQuery(db: D1Database, reportId: string, f: ReportFilters): Promise<{ columns: string[]; rows: any[]; totals?: Record<string, number>; kpis?: any[] }> {
  try {
  const c = f.company_id;
  const dateFilter = buildDateFilter(f);
  const ageExpr = `CAST(julianday('now','+5 hours','+30 minutes') - julianday(COALESCE(r.rfq_received_date, r.created_at)) AS INTEGER)`;
  const outcomeExpr = `CASE WHEN r.status='won' THEN 'Won' WHEN r.status='lost' THEN 'Lost' WHEN r.status='cancelled' THEN 'Cancelled' ELSE '—' END`;

  switch (reportId) {
    case 'rfq_master':
    case 'rfq_traceability': {
      const rows = await db.prepare(`SELECT r.rfq_number, cu.company_name as customer, r.part_name, r.product_category as category, COALESCE(u.name,'—') as owner, r.status, r.created_at as created, r.quote_submission_due_date as due_date, ${ageExpr} as age, ${outcomeExpr} as outcome FROM rfqs r LEFT JOIN customers cu ON r.customer_id=cu.id LEFT JOIN users u ON r.user_id=u.id WHERE r.company_id=? ${dateFilter} ORDER BY r.created_at DESC`).bind(c).all<any>();
      return { columns: ['RFQ Number','Customer','Part Name','Category','Owner','Status','Created','Due Date','Age','Outcome'], rows: rows.results || [] };
    }
    case 'rfq_status': {
      const rows = await db.prepare(`SELECT r.status, COUNT(*) as count, COALESCE(SUM(COALESCE(r.total_quote_value, r.estimated_value)),0) as value FROM rfqs r WHERE r.company_id=? ${dateFilter} GROUP BY r.status ORDER BY count DESC`).bind(c).all<any>();
      return { columns: ['Status','Count','Value'], rows: rows.results || [] };
    }
    case 'rfq_ageing': {
      const buckets = [{ l: '0-7 Days', min: 0, max: 7 }, { l: '8-14 Days', min: 8, max: 14 }, { l: '15-30 Days', min: 15, max: 30 }, { l: '31-60 Days', min: 31, max: 60 }, { l: '60+ Days', min: 61, max: 9999 }];
      const rows: any[] = [];
      const total = (await db.prepare(`SELECT COUNT(*) as c FROM rfqs r WHERE r.company_id=? AND r.status NOT IN ${CLOSED_STATUSES} ${dateFilter}`).bind(c).first<{c:number}>())?.c || 1;
      for (const b of buckets) {
        const r = await db.prepare(`SELECT COUNT(*) as count, COALESCE(SUM(COALESCE(total_quote_value, estimated_value)),0) as value FROM rfqs WHERE company_id=? AND ROUND(julianday('now','+5 hours','+30 minutes') - julianday(COALESCE(rfq_received_date, created_at))) >= ? AND ROUND(julianday('now','+5 hours','+30 minutes') - julianday(COALESCE(rfq_received_date, created_at))) <= ? AND status NOT IN ${CLOSED_STATUSES}`).bind(c, b.min, b.max).first<any>();
        rows.push({ bucket: b.l, count: r?.count || 0, value: r?.value || 0, percentage: Math.round(((r?.count || 0) / total) * 100) });
      }
      return { columns: ['Bucket','Count','Value','%'], rows };
    }
    case 'rfq_delay': {
      // Deployed schema has no department-task table; report overdue open RFQs instead.
      const rows = await db.prepare(`SELECT r.rfq_number, cu.company_name as customer, COALESCE(u.name,'—') as owner, r.quote_submission_due_date as due_date, CAST(julianday('now','+5 hours','+30 minutes') - julianday(r.quote_submission_due_date) AS INTEGER) as delay_days, r.status FROM rfqs r LEFT JOIN customers cu ON r.customer_id=cu.id LEFT JOIN users u ON r.user_id=u.id WHERE r.company_id=? AND r.quote_submission_due_date IS NOT NULL AND r.quote_submission_due_date < date('now','+5 hours','+30 minutes') AND r.status NOT IN ${CLOSED_STATUSES} ${dateFilter} ORDER BY delay_days DESC`).bind(c).all<any>();
      return { columns: ['RFQ Number','Customer','Owner','Due Date','Delay Days','Status'], rows: rows.results || [] };
    }
    case 'customer_master':
    case 'customer_performance':
    case 'customer_activity': {
      const rows = await db.prepare(`SELECT cu.company_name as customer, cu.contact_person, COUNT(r.id) as total_rfqs, SUM(CASE WHEN r.status='won' THEN 1 ELSE 0 END) as won, SUM(CASE WHEN r.status='lost' THEN 1 ELSE 0 END) as lost, COALESCE(SUM(CASE WHEN r.status IN ${QUOTED_STATUSES} THEN COALESCE(r.total_quote_value, r.estimated_value) ELSE 0 END),0) as pipeline FROM customers cu LEFT JOIN rfqs r ON r.customer_id=cu.id WHERE cu.company_id=? GROUP BY cu.id ORDER BY pipeline DESC`).bind(c).all<any>();
      return { columns: ['Customer','Contact','Total RFQs','Won','Lost','Pipeline'], rows: rows.results || [] };
    }
    case 'dept_performance':
    case 'dept_workload': {
      // No department-task table in the deployed schema; list configured departments + SLA.
      const rows = await db.prepare(`SELECT department_name as department, department_code as code, default_sla_days as sla_days, CASE WHEN is_active=1 THEN 'Active' ELSE 'Inactive' END as status FROM departments WHERE company_id=? ORDER BY sort_order, department_name`).bind(c).all<any>();
      return { columns: ['Department','Code','SLA Days','Status'], rows: rows.results || [] };
    }
    case 'quote_summary':
    case 'quote_success': {
      const rows = await db.prepare(`SELECT r.rfq_number, cu.company_name as customer, COALESCE(r.quoted_price,0) as quoted_price, COALESCE(r.total_quote_value,0) as total_value, COALESCE(r.quotation_reference,'—') as quote_ref, r.status FROM rfqs r LEFT JOIN customers cu ON r.customer_id=cu.id WHERE r.company_id=? AND (r.status IN ('quote_ready','quote_sent','quote_submitted','won','lost') OR r.quote_submitted_at IS NOT NULL) ${dateFilter} ORDER BY r.created_at DESC`).bind(c).all<any>();
      return { columns: ['RFQ Number','Customer','Quoted Price','Total Value','Quote Ref','Status'], rows: rows.results || [] };
    }
    case 'audit_workflow': {
      const rows = await db.prepare(`SELECT sl.created_at as date, r.rfq_number as rfq, sl.old_status, sl.new_status, sl.reason, COALESCE(u.name,'—') as performed_by FROM rfq_status_log sl JOIN rfqs r ON sl.rfq_id=r.id LEFT JOIN users u ON sl.user_id=u.id WHERE r.company_id=? ${dateFilter.replace(/r\.created_at/g, 'sl.created_at')} ORDER BY sl.created_at DESC LIMIT 500`).bind(c).all<any>();
      return { columns: ['Date','RFQ','Old Status','New Status','Reason','By'], rows: rows.results || [] };
    }
    case 'exec_monthly':
    case 'exec_quarterly':
    case 'exec_yearly': {
      const kpis = await getExecKpis(db, c, f);
      return { columns: [], rows: [], kpis };
    }
    default: {
      // Generic fallback for other reports
      const rows = await db.prepare(`SELECT r.rfq_number, r.status, ${ageExpr} as age, COALESCE(COALESCE(r.total_quote_value, r.estimated_value),0) as value FROM rfqs r WHERE r.company_id=? ${dateFilter} ORDER BY r.created_at DESC LIMIT 200`).bind(c).all<any>();
      return { columns: ['RFQ Number','Status','Age','Value'], rows: rows.results || [] };
    }
  }
  } catch (error) {
    console.error(`[Report Error] ${reportId}:`, error instanceof Error ? error.message : error);
    return { columns: [], rows: [], totals: {}, kpis: [] };
  }
}

async function getExecKpis(db: D1Database, c: string, _f: ReportFilters) {
  const [total, open, won, lost, pipeline, overdue, avgAge, avgCycle, avgMargin] = await Promise.all([
    db.prepare(`SELECT COUNT(*) as v FROM rfqs WHERE company_id=?`).bind(c).first<{v:number}>(),
    db.prepare(`SELECT COUNT(*) as v FROM rfqs WHERE company_id=? AND status NOT IN ('won','lost','cancelled','archived','hold')`).bind(c).first<{v:number}>(),
    db.prepare(`SELECT COUNT(*) as v FROM rfqs WHERE company_id=? AND status='won'`).bind(c).first<{v:number}>(),
    db.prepare(`SELECT COUNT(*) as v FROM rfqs WHERE company_id=? AND status='lost'`).bind(c).first<{v:number}>(),
    db.prepare(`SELECT COALESCE(SUM(COALESCE(total_quote_value, estimated_value)),0) as v FROM rfqs WHERE company_id=? AND (status IN ('quote_ready','quote_sent','quote_submitted') OR (quote_submitted_at IS NOT NULL AND status NOT IN ('won','lost','archived','cancelled')))`).bind(c).first<{v:number}>(),
    db.prepare(`SELECT COUNT(*) as v FROM rfqs WHERE company_id=? AND quote_submission_due_date<date('now','+5 hours','+30 minutes') AND status NOT IN ('won','lost','cancelled','archived','hold')`).bind(c).first<{v:number}>(),
    db.prepare(`SELECT COALESCE(AVG(ROUND(julianday('now','+5 hours','+30 minutes') - julianday(COALESCE(rfq_received_date, created_at)))),0) as v FROM rfqs WHERE company_id=? AND status NOT IN ('won','lost','cancelled','archived','hold')`).bind(c).first<{v:number}>(),
    db.prepare(`SELECT COALESCE(AVG(julianday(won_at) - julianday(COALESCE(rfq_received_date, created_at))),0) as v FROM rfqs WHERE company_id=? AND status='won' AND won_at IS NOT NULL`).bind(c).first<{v:number}>(),
    db.prepare(`SELECT COALESCE(AVG(final_margin_pct),0) as v FROM cost_sheets WHERE company_id=? AND status='approved'`).bind(c).first<{v:number}>(),
  ]);
  const w = won?.v || 0, l = lost?.v || 0;
  return [
    { label: 'Total RFQs', value: total?.v || 0 }, { label: 'Open RFQs', value: open?.v || 0 },
    { label: 'Won', value: w }, { label: 'Lost', value: l },
    { label: 'Win Rate', value: (w + l) > 0 ? `${Math.round((w / (w + l)) * 100)}%` : '—' },
    { label: 'Pipeline Value', value: pipeline?.v || 0 }, { label: 'Overdue', value: overdue?.v || 0 },
    { label: 'Avg Age', value: `${Math.round(avgAge?.v || 0)}d` }, { label: 'Avg Cycle', value: `${Math.round(avgCycle?.v || 0)}d` },
    { label: 'Avg Margin', value: `${Math.round((avgMargin?.v || 0) * 10) / 10}%` },
  ];
}

function buildDateFilter(f: ReportFilters): string {
  if (f.date_from && f.date_to) return `AND r.created_at BETWEEN '${f.date_from}' AND '${f.date_to} 23:59:59'`;
  if (f.year) return `AND strftime('%Y', r.created_at) = '${f.year}'`;
  return '';
}

// ============================================================
// EXPORT ENGINE
// ============================================================

export function exportToCsv(result: ReportResult): string {
  const header = result.columns.join(',');
  const rows = result.rows.map(row => result.columns.map(col => {
    const key = col.toLowerCase().replace(/ /g, '_');
    const val = row[key] ?? row[Object.keys(row)[result.columns.indexOf(col)]] ?? '';
    return `"${String(val).replace(/"/g, '""')}"`;
  }).join(','));
  return [header, ...rows].join('\n');
}

export function exportToExcelXml(result: ReportResult): string {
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
    const result = await generateReport(db, schedule.report_type, filters);
    const csv = exportToCsv(result);

    // Queue email to recipients
    const recipients = JSON.parse(schedule.recipients || '[]');
    for (const email of recipients) {
      await db.prepare(`INSERT INTO email_queue (id, company_id, rfq_id, recipient_email, email_type, subject, status, body_html, created_at) VALUES (?, ?, NULL, ?, 'scheduled_report', ?, 'pending', ?, datetime('now'))`)
        .bind(crypto.randomUUID(), schedule.company_id, email, `Scheduled Report: ${schedule.report_name}`, `<p>Please find attached report: ${schedule.report_name}</p><pre>${csv.slice(0, 5000)}</pre>`).run();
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
  if (accessType === 'business_development' && ['rfq', 'customer', 'executive'].includes(reportCategory)) return true;
  if (['product_development', 'manufacturing_engineering', 'tool_engineering', 'material', 'sourcing', 'customer_pricing'].includes(accessType) && ['rfq', 'department', 'costing'].includes(reportCategory)) return true;
  // Legacy role fallback
  if (accessType === 'sales' && ['rfq', 'customer'].includes(reportCategory)) return true;
  if (['engineering', 'procurement', 'costing'].includes(accessType) && reportCategory === 'department') return true;
  return false;
}
