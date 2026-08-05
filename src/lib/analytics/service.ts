/**
 * MfgCal Analytics Service — KPI Calculations & SQL Queries
 * All queries scoped by company_id. Production-ready.
 */

import type { AnalyticsFilters, ManagementKpis, AgeingBucket, CustomerIntelligence, CustomerHealth, DeptPerformance, WinLossAnalysis, PipelineBreakdown, CycleTimeAnalytics, MonthlyTrend, YearComparison, CriticalRfq, PricingAnalytics, UserPerformance, WorkloadItem, RevisionAnalytics, ClarificationAnalytics, RejectionAnalytics } from './types';
import { AGEING_BUCKETS } from './types';
import { getStatusFromDays } from '../customers/status';

// ============================================================
// MANAGEMENT KPIs (12 metrics)
// ============================================================

export async function getManagementKpis(db: D1Database, f: AnalyticsFilters): Promise<ManagementKpis> {
  const yr = f.year || new Date().getFullYear();
  const [total, open, won, lost, overdue, revPending, critical, pipeline, avgAge, avgCycle] = await Promise.all([
    db.prepare(`SELECT COUNT(*) as v FROM rfqs WHERE company_id = ?`).bind(f.company_id).first<{v:number}>(),
    db.prepare(`SELECT COUNT(*) as v FROM rfqs WHERE company_id = ? AND status NOT IN ('won','lost','cancelled','hold')`).bind(f.company_id).first<{v:number}>(),
    db.prepare(`SELECT COUNT(*) as v FROM rfq_outcomes WHERE company_id = ? AND outcome = 'won' AND strftime('%Y', outcome_date) = ?`).bind(f.company_id, String(yr)).first<{v:number}>().catch(()=>({v:0})),
    db.prepare(`SELECT COUNT(*) as v FROM rfq_outcomes WHERE company_id = ? AND outcome = 'lost' AND strftime('%Y', outcome_date) = ?`).bind(f.company_id, String(yr)).first<{v:number}>().catch(()=>({v:0})),
    db.prepare(`SELECT COUNT(*) as v FROM rfqs WHERE company_id = ? AND quote_submission_due_date < date('now','+5 hours','+30 minutes') AND status NOT IN ('won','lost','cancelled','hold','quote_sent') AND quote_submitted_at IS NULL`).bind(f.company_id).first<{v:number}>(),
    db.prepare(`SELECT 0 as v`).first<{v:number}>(),
    db.prepare(`SELECT COUNT(*) as v FROM rfqs WHERE company_id = ? AND priority = 'critical' AND status NOT IN ('won','lost','cancelled')`).bind(f.company_id).first<{v:number}>(),
    db.prepare(`SELECT COALESCE(SUM(COALESCE(total_quote_value, estimated_value, annual_business_potential)),0) as v FROM rfqs WHERE company_id = ? AND (status IN ('quote_sent','quote_submitted') OR (quote_submitted_at IS NOT NULL AND status NOT IN ('won','lost','archived','cancelled')))`).bind(f.company_id).first<{v:number}>(),
    db.prepare(`SELECT COALESCE(AVG(ROUND(julianday('now','+5 hours','+30 minutes') - julianday(created_at))),0) as v FROM rfqs WHERE company_id = ? AND status NOT IN ('won','lost','cancelled')`).bind(f.company_id).first<{v:number}>(),
    db.prepare(`SELECT COALESCE(AVG(julianday(o.outcome_date) - julianday(r.created_at)),0) as v FROM rfq_outcomes o JOIN rfqs r ON o.rfq_id = r.id WHERE o.company_id = ? AND o.outcome IN ('won','lost')`).bind(f.company_id).first<{v:number}>().catch(()=>({v:0})),
  ]);

  const wonN = won?.v || 0;
  const lostN = lost?.v || 0;
  const closedN = wonN + lostN;

  return {
    total_rfqs: total?.v || 0,
    open_rfqs: open?.v || 0,
    won_this_year: wonN,
    lost_this_year: lostN,
    win_rate_pct: closedN > 0 ? Math.round((wonN / closedN) * 100) : 0,
    pipeline_value: pipeline?.v || 0,
    revenue_potential: pipeline?.v || 0,
    avg_rfq_age: Math.round(avgAge?.v || 0),
    avg_cycle_time: Math.round(avgCycle?.v || 0),
    overdue_rfqs: overdue?.v || 0,
    revision_pending: revPending?.v || 0,
    critical_rfqs: critical?.v || 0,
  };
}

// ============================================================
// AGEING ANALYTICS
// ============================================================

export async function getAgeingAnalytics(db: D1Database, f: AnalyticsFilters): Promise<AgeingBucket[]> {
  // Single query with CASE WHEN instead of N sequential queries (one per bucket)
  const caseClauses = AGEING_BUCKETS.map((bucket, i) => {
    const maxClause = bucket.max !== null ? `AND age <= ${bucket.max}` : '';
    return `SUM(CASE WHEN age >= ${bucket.min} ${maxClause} THEN 1 ELSE 0 END) as cnt_${i}, SUM(CASE WHEN age >= ${bucket.min} ${maxClause} THEN COALESCE(total_quote_value, estimated_value, annual_business_potential, 0) ELSE 0 END) as val_${i}`;
  }).join(', ');

  const row = await db.prepare(`
    SELECT COUNT(*) as total, ${caseClauses}
    FROM (SELECT ROUND(julianday('now','+5 hours','+30 minutes') - julianday(created_at)) as age, total_quote_value, estimated_value, annual_business_potential FROM rfqs WHERE company_id = ? AND status NOT IN ('won','lost','cancelled'))
  `).bind(f.company_id).first<any>();

  const totalCount = row?.total || 1;
  return AGEING_BUCKETS.map((bucket, i) => ({
    label: bucket.label, min_days: bucket.min, max_days: bucket.max ?? null,
    count: row?.[`cnt_${i}`] || 0, value: row?.[`val_${i}`] || 0,
    percentage: Math.round(((row?.[`cnt_${i}`] || 0) / totalCount) * 100),
  }));
}

// ============================================================
// CUSTOMER INTELLIGENCE
// ============================================================

export async function getCustomerIntelligence(db: D1Database, f: AnalyticsFilters): Promise<CustomerIntelligence[]> {
  const yr = new Date().getFullYear();
  const customers = await db.prepare(`
    SELECT c.id, c.customer_name,
      COUNT(r.id) as total_rfqs,
      SUM(CASE WHEN r.status NOT IN ('won','lost','cancelled','hold') THEN 1 ELSE 0 END) as open_rfqs,
      SUM(CASE WHEN o.outcome = 'won' THEN 1 ELSE 0 END) as won_rfqs,
      SUM(CASE WHEN o.outcome = 'lost' THEN 1 ELSE 0 END) as lost_rfqs,
      COALESCE(SUM(CASE WHEN r.status IN ('quote_sent','quote_submitted') OR (r.quote_submitted_at IS NOT NULL AND r.status NOT IN ('won','lost','archived','cancelled')) THEN COALESCE(r.total_quote_value, r.estimated_value) ELSE 0 END),0) as pipeline_value,
      COALESCE(SUM(CASE WHEN r.status = 'won' THEN COALESCE(r.total_quote_value, r.estimated_value) ELSE 0 END),0) as revenue_potential,
      COALESCE(AVG(COALESCE(r.total_quote_value, r.estimated_value)),0) as avg_rfq_value,
      COALESCE(AVG(CASE WHEN r.status NOT IN ('won','lost','cancelled') THEN ROUND(julianday('now','+5 hours','+30 minutes') - julianday(r.created_at)) END),0) as avg_rfq_age,
      MAX(r.created_at) as last_rfq_date,
      SUM(CASE WHEN strftime('%Y', r.created_at) = ? THEN 1 ELSE 0 END) as current_year_rfqs,
      SUM(CASE WHEN strftime('%Y', r.created_at) = ? THEN 1 ELSE 0 END) as previous_year_rfqs
    FROM customers c
    LEFT JOIN rfqs r ON r.customer_id = c.id AND r.company_id = c.company_id
    LEFT JOIN rfq_outcomes o ON o.rfq_id = r.id
    WHERE c.company_id = ? AND c.status = 'active'
    GROUP BY c.id ORDER BY total_rfqs DESC LIMIT 50
  `).bind(String(yr), String(yr - 1), f.company_id).all<any>();

  return (customers.results || []).map((c: any) => {
    const daysSince = c.last_rfq_date ? Math.floor((Date.now() - new Date(c.last_rfq_date).getTime()) / 86400000) : 999;
    const health: CustomerHealth = getStatusFromDays(daysSince).status as CustomerHealth;
    const closed = (c.won_rfqs || 0) + (c.lost_rfqs || 0);
    const prevYr = c.previous_year_rfqs || 0;
    return {
      customer_id: c.id, customer_name: c.customer_name,
      total_rfqs: c.total_rfqs || 0, open_rfqs: c.open_rfqs || 0,
      won_rfqs: c.won_rfqs || 0, lost_rfqs: c.lost_rfqs || 0,
      win_rate: closed > 0 ? Math.round((c.won_rfqs / closed) * 100) : 0,
      pipeline_value: c.pipeline_value, revenue_potential: c.revenue_potential,
      avg_rfq_value: Math.round(c.avg_rfq_value), avg_rfq_age: Math.round(c.avg_rfq_age),
      last_rfq_date: c.last_rfq_date, days_since_last_rfq: daysSince, health_status: health,
      current_year_rfqs: c.current_year_rfqs || 0, previous_year_rfqs: prevYr,
      growth_pct: prevYr > 0 ? Math.round(((c.current_year_rfqs - prevYr) / prevYr) * 100) : 0,
    };
  });
}

// ============================================================
// DEPARTMENT PERFORMANCE
// ============================================================

export async function getDeptPerformance(db: D1Database, f: AnalyticsFilters): Promise<DeptPerformance[]> {
  try {
    const depts = await db.prepare(`
      SELECT d.id, d.department_name,
        COUNT(dt.id) as assigned_rfqs,
        SUM(CASE WHEN dt.status = 'completed' THEN 1 ELSE 0 END) as completed_rfqs,
        SUM(CASE WHEN dt.status IN ('assigned','in_progress','not_started') THEN 1 ELSE 0 END) as pending_rfqs,
        SUM(CASE WHEN dt.target_date < date('now','+5 hours','+30 minutes') AND dt.status NOT IN ('completed') THEN 1 ELSE 0 END) as overdue_rfqs
      FROM workflow_template_steps d
      LEFT JOIN rfq_department_targets dt ON dt.department_name = d.department_name AND dt.company_id = ?
      WHERE d.template_id IN (SELECT id FROM workflow_templates WHERE company_id = ?)
      GROUP BY d.department_name ORDER BY d.sequence
    `).bind(f.company_id, f.company_id).all<any>();

    return (depts.results || []).map((d: any) => {
      const completed = d.completed_rfqs || 0;
      const total = d.assigned_rfqs || 0;
      const slaMet = total > 0 ? Math.round(((total - (d.overdue_rfqs || 0)) / total) * 100) : 0;
      return {
        department_id: d.id, department_name: d.department_name, department_code: '',
        assigned_rfqs: total, completed_rfqs: completed, pending_rfqs: d.pending_rfqs || 0, overdue_rfqs: d.overdue_rfqs || 0,
        avg_completion_days: 0, avg_delay_days: 0, clarifications_raised: 0, rejections_raised: 0, revisions_handled: 0,
        sla_met_pct: Math.max(0, slaMet), sla_breached_pct: Math.max(0, 100 - slaMet),
      };
    });
  } catch { return []; }
}

// ============================================================
// WIN/LOSS ANALYSIS
// ============================================================

export async function getWinLossAnalysis(db: D1Database, f: AnalyticsFilters): Promise<WinLossAnalysis> {
  const yr = f.year || new Date().getFullYear();
  const base = `FROM rfq_outcomes o JOIN rfqs r ON o.rfq_id = r.id LEFT JOIN customers c ON r.customer_id = c.id LEFT JOIN users u ON r.rfq_owner_id = u.id WHERE o.company_id = ? AND strftime('%Y', o.outcome_date) = ?`;

  const [totals, byCust, byInd, byProd, byOwner, lossReasons] = await Promise.all([
    db.prepare(`SELECT SUM(CASE WHEN o.outcome='won' THEN 1 ELSE 0 END) as won, SUM(CASE WHEN o.outcome='lost' THEN 1 ELSE 0 END) as lost ${base}`).bind(f.company_id, String(yr)).first<any>(),
    db.prepare(`SELECT c.customer_name as name, SUM(CASE WHEN o.outcome='won' THEN 1 ELSE 0 END) as won, SUM(CASE WHEN o.outcome='lost' THEN 1 ELSE 0 END) as lost ${base} GROUP BY c.id ORDER BY won DESC LIMIT 10`).bind(f.company_id, String(yr)).all<any>(),
    db.prepare(`SELECT r.industry as name, SUM(CASE WHEN o.outcome='won' THEN 1 ELSE 0 END) as won, SUM(CASE WHEN o.outcome='lost' THEN 1 ELSE 0 END) as lost ${base} GROUP BY r.industry ORDER BY won DESC LIMIT 25`).bind(f.company_id, String(yr)).all<any>(),
    db.prepare(`SELECT r.product_type as name, SUM(CASE WHEN o.outcome='won' THEN 1 ELSE 0 END) as won, SUM(CASE WHEN o.outcome='lost' THEN 1 ELSE 0 END) as lost ${base} GROUP BY r.product_type ORDER BY won DESC LIMIT 25`).bind(f.company_id, String(yr)).all<any>(),
    db.prepare(`SELECT u.first_name || ' ' || u.last_name as name, SUM(CASE WHEN o.outcome='won' THEN 1 ELSE 0 END) as won, SUM(CASE WHEN o.outcome='lost' THEN 1 ELSE 0 END) as lost ${base} GROUP BY u.id ORDER BY won DESC LIMIT 25`).bind(f.company_id, String(yr)).all<any>(),
    db.prepare(`SELECT o.loss_reason as reason, COUNT(*) as cnt FROM rfq_outcomes o WHERE o.company_id = ? AND o.outcome = 'lost' AND strftime('%Y', o.outcome_date) = ? AND o.loss_reason IS NOT NULL GROUP BY o.loss_reason ORDER BY cnt DESC LIMIT 25`).bind(f.company_id, String(yr)).all<any>(),
  ]);

  const wonN = totals?.won || 0;
  const lostN = totals?.lost || 0;
  const closedN = wonN + lostN;
  const mapRate = (rows: any[]) => rows.map((r: any) => ({ name: r.name || 'Unknown', won: r.won || 0, lost: r.lost || 0, rate: (r.won + r.lost) > 0 ? Math.round((r.won / (r.won + r.lost)) * 100) : 0 }));
  const totalLost = lossReasons.results?.reduce((s: number, r: any) => s + r.cnt, 0) || 1;

  return {
    won_count: wonN, lost_count: lostN,
    win_pct: closedN > 0 ? Math.round((wonN / closedN) * 100) : 0,
    loss_pct: closedN > 0 ? Math.round((lostN / closedN) * 100) : 0,
    by_customer: mapRate(byCust.results || []),
    by_industry: mapRate(byInd.results || []),
    by_product_type: mapRate(byProd.results || []),
    by_owner: mapRate(byOwner.results || []),
    loss_reasons: (lossReasons.results || []).map((r: any) => ({ reason: r.reason, count: r.cnt, pct: Math.round((r.cnt / totalLost) * 100) })),
  };
}


// ============================================================
// PIPELINE BREAKDOWN
// ============================================================

export async function getPipelineBreakdown(db: D1Database, f: AnalyticsFilters): Promise<PipelineBreakdown> {
  const active = `AND r.status NOT IN ('won','lost','cancelled')`;
  const [byStatus, byIndustry, byProduct, byCustomer, byPriority] = await Promise.all([
    db.prepare(`SELECT r.status, COUNT(*) as count, COALESCE(SUM(COALESCE(r.total_quote_value, r.estimated_value)),0) as value FROM rfqs r WHERE company_id = ? GROUP BY r.status`).bind(f.company_id).all<any>(),
    db.prepare(`SELECT industry, COUNT(*) as count, COALESCE(SUM(COALESCE(r.total_quote_value, r.estimated_value)),0) as value FROM rfqs r WHERE company_id = ? ${active} GROUP BY industry`).bind(f.company_id).all<any>(),
    db.prepare(`SELECT product_type, COUNT(*) as count, COALESCE(SUM(COALESCE(r.total_quote_value, r.estimated_value)),0) as value FROM rfqs r WHERE company_id = ? ${active} GROUP BY product_type`).bind(f.company_id).all<any>(),
    db.prepare(`SELECT c.customer_name as customer, COUNT(*) as count, COALESCE(SUM(COALESCE(r.total_quote_value, r.estimated_value)),0) as value FROM rfqs r JOIN customers c ON r.customer_id = c.id WHERE r.company_id = ? ${active} GROUP BY c.id ORDER BY count DESC LIMIT 10`).bind(f.company_id).all<any>(),
    db.prepare(`SELECT priority, COUNT(*) as count FROM rfqs r WHERE company_id = ? ${active} GROUP BY priority`).bind(f.company_id).all<any>(),
  ]);

  // Department breakdown from tasks
  const byDept = await db.prepare(`SELECT d.department_name as department, COUNT(dt.id) as count FROM rfq_department_tasks dt JOIN departments d ON dt.department_id = d.id WHERE dt.company_id = ? AND dt.status NOT IN ('completed','rejected') GROUP BY d.id`).bind(f.company_id).all<any>();

  return {
    by_status: (byStatus.results || []).map((r: any) => ({ status: r.status, count: r.count, value: r.value })),
    by_department: (byDept.results || []).map((r: any) => ({ department: r.department, count: r.count })),
    by_industry: (byIndustry.results || []).map((r: any) => ({ industry: r.industry || 'Unknown', count: r.count, value: r.value })),
    by_product_type: (byProduct.results || []).map((r: any) => ({ product_type: r.product_type || 'Unknown', count: r.count, value: r.value })),
    by_customer: (byCustomer.results || []).map((r: any) => ({ customer: r.customer, count: r.count, value: r.value })),
    by_priority: (byPriority.results || []).map((r: any) => ({ priority: r.priority, count: r.count })),
  };
}

// ============================================================
// CYCLE TIME ANALYTICS
// ============================================================

export async function getCycleTimeAnalytics(db: D1Database, f: AnalyticsFilters): Promise<CycleTimeAnalytics> {
  const base = `FROM rfq_outcomes o JOIN rfqs r ON o.rfq_id = r.id LEFT JOIN customers c ON r.customer_id = c.id WHERE o.company_id = ? AND o.outcome IN ('won','lost')`;
  const [stats, byInd, byProd, byCust] = await Promise.all([
    db.prepare(`SELECT AVG(julianday(o.outcome_date)-julianday(r.created_at)) as avg_d, MIN(julianday(o.outcome_date)-julianday(r.created_at)) as min_d, MAX(julianday(o.outcome_date)-julianday(r.created_at)) as max_d ${base}`).bind(f.company_id).first<any>(),
    db.prepare(`SELECT r.industry, AVG(julianday(o.outcome_date)-julianday(r.created_at)) as avg_d ${base} GROUP BY r.industry`).bind(f.company_id).all<any>(),
    db.prepare(`SELECT r.product_type, AVG(julianday(o.outcome_date)-julianday(r.created_at)) as avg_d ${base} GROUP BY r.product_type`).bind(f.company_id).all<any>(),
    db.prepare(`SELECT c.customer_name as customer, AVG(julianday(o.outcome_date)-julianday(r.created_at)) as avg_d ${base} GROUP BY c.id ORDER BY avg_d LIMIT 10`).bind(f.company_id).all<any>(),
  ]);

  return {
    avg_days: Math.round(stats?.avg_d || 0), fastest_days: Math.round(stats?.min_d || 0), slowest_days: Math.round(stats?.max_d || 0),
    by_industry: (byInd.results || []).map((r: any) => ({ industry: r.industry || 'Unknown', avg_days: Math.round(r.avg_d) })),
    by_product_type: (byProd.results || []).map((r: any) => ({ product_type: r.product_type || 'Unknown', avg_days: Math.round(r.avg_d) })),
    by_customer: (byCust.results || []).map((r: any) => ({ customer: r.customer, avg_days: Math.round(r.avg_d) })),
  };
}

// ============================================================
// MONTHLY TRENDS
// ============================================================

export async function getMonthlyTrends(db: D1Database, f: AnalyticsFilters): Promise<MonthlyTrend[]> {
  const yr = f.year || new Date().getFullYear();
  const rows = await db.prepare(`
    SELECT strftime('%Y-%m', r.created_at) as month,
      COUNT(*) as received,
      SUM(CASE WHEN o.outcome = 'won' THEN 1 ELSE 0 END) as won,
      SUM(CASE WHEN o.outcome = 'lost' THEN 1 ELSE 0 END) as lost,
      COALESCE(SUM(CASE WHEN r.status IN ('quote_sent','quote_submitted') OR (r.quote_submitted_at IS NOT NULL AND r.status NOT IN ('won','lost','archived','cancelled')) THEN COALESCE(r.total_quote_value, r.estimated_value) ELSE 0 END),0) as pipeline,
      COALESCE(SUM(CASE WHEN r.status = 'won' THEN COALESCE(r.total_quote_value, r.estimated_value) ELSE 0 END),0) as revenue
    FROM rfqs r LEFT JOIN rfq_outcomes o ON o.rfq_id = r.id
    WHERE r.company_id = ? AND strftime('%Y', r.created_at) = ?
    GROUP BY month ORDER BY month
  `).bind(f.company_id, String(yr)).all<any>();

  return (rows.results || []).map((r: any) => ({
    month: r.month, rfqs_received: r.received, rfqs_won: r.won || 0, rfqs_lost: r.lost || 0, pipeline_value: r.pipeline, revenue: r.revenue,
  }));
}

// ============================================================
// YEAR COMPARISON
// ============================================================

export async function getYearComparison(db: D1Database, f: AnalyticsFilters, yearA: number, yearB: number): Promise<YearComparison> {
  const [a, b] = await Promise.all([getYearMetrics(db, f.company_id, yearA), getYearMetrics(db, f.company_id, yearB)]);
  const labels = ['RFQs Received', 'Won', 'Lost', 'Pipeline Value', 'Win Rate %', 'Revenue'];
  const aVals = [a.received, a.won, a.lost, a.pipeline, a.win_rate, a.revenue];
  const bVals = [b.received, b.won, b.lost, b.pipeline, b.win_rate, b.revenue];

  return {
    year_a: yearA, year_b: yearB,
    metrics: labels.map((label, i) => ({
      label, year_a_value: aVals[i], year_b_value: bVals[i],
      growth_pct: aVals[i] > 0 ? Math.round(((bVals[i] - aVals[i]) / aVals[i]) * 100) : 0,
    })),
  };
}

async function getYearMetrics(db: D1Database, companyId: string, year: number) {
  const row = await db.prepare(`
    SELECT COUNT(*) as received,
      SUM(CASE WHEN o.outcome = 'won' THEN 1 ELSE 0 END) as won,
      SUM(CASE WHEN o.outcome = 'lost' THEN 1 ELSE 0 END) as lost,
      COALESCE(SUM(CASE WHEN r.status IN ('quote_sent','quote_submitted') OR (r.quote_submitted_at IS NOT NULL AND r.status NOT IN ('won','lost','archived','cancelled')) THEN COALESCE(r.total_quote_value, r.estimated_value) ELSE 0 END),0) as pipeline,
      COALESCE(SUM(CASE WHEN r.status = 'won' THEN COALESCE(r.total_quote_value, r.estimated_value) ELSE 0 END),0) as revenue
    FROM rfqs r LEFT JOIN rfq_outcomes o ON o.rfq_id = r.id
    WHERE r.company_id = ? AND strftime('%Y', r.created_at) = ?
  `).bind(companyId, String(year)).first<any>();
  const won = row?.won || 0;
  const lost = row?.lost || 0;
  return { received: row?.received || 0, won, lost, pipeline: row?.pipeline || 0, revenue: row?.revenue || 0, win_rate: (won + lost) > 0 ? Math.round((won / (won + lost)) * 100) : 0 };
}

// ============================================================
// CRITICAL RFQ MONITOR
// ============================================================

export async function getCriticalRfqs(db: D1Database, f: AnalyticsFilters): Promise<CriticalRfq[]> {
  try {
    const rows = await db.prepare(`
      SELECT r.id as rfq_id, r.rfq_number, c.company_name as customer,
        r.priority, r.status as status, CAST(julianday('now','+5 hours','+30 minutes') - julianday(r.created_at) AS INTEGER) as rfq_age_days,
        CAST(julianday('now','+5 hours','+30 minutes') - julianday(r.quote_submission_due_date) AS INTEGER) as overdue_days,
        u.name as owner
      FROM rfqs r
      LEFT JOIN customers c ON r.customer_id = c.id
      LEFT JOIN users u ON r.user_id = u.id
      WHERE r.company_id = ? AND r.status NOT IN ('won','lost','cancelled','hold')
      AND (r.priority IN ('high','critical') OR r.quote_submission_due_date < date('now','+5 hours','+30 minutes') OR ROUND(julianday('now','+5 hours','+30 minutes') - julianday(r.created_at)) > 15)
      ORDER BY overdue_days DESC, r.priority DESC LIMIT 20
    `).bind(f.company_id).all<any>();
    return (rows.results || []).map((r: any) => ({ ...r, overdue_days: Math.max(0, r.overdue_days || 0) }));
  } catch { return []; }
}

// ============================================================
// PRICING ANALYTICS
// ============================================================

export async function getPricingAnalytics(db: D1Database, f: AnalyticsFilters): Promise<PricingAnalytics> {
  const row = await db.prepare(`
    SELECT
      COALESCE(SUM(CASE WHEN r.status IN ('quote_sent','quote_submitted') THEN r.annual_business_potential ELSE 0 END),0) as pipeline,
      COALESCE(SUM(CASE WHEN r.status = 'won' THEN COALESCE(r.total_quote_value, r.estimated_value) ELSE 0 END),0) as won_val,
      COALESCE(SUM(CASE WHEN o.outcome = 'lost' THEN r.annual_business_potential ELSE 0 END),0) as lost_val,
      COALESCE(AVG(r.annual_business_potential),0) as avg_val,
      COUNT(DISTINCT r.customer_id) as cust_count,
      COALESCE(SUM(r.annual_business_potential),0) as total_pot
    FROM rfqs r LEFT JOIN rfq_outcomes o ON o.rfq_id = r.id
    WHERE r.company_id = ?
  `).bind(f.company_id).first<any>();

  return {
    pipeline_value: row?.pipeline || 0, won_value: row?.won_val || 0, lost_value: row?.lost_val || 0,
    avg_rfq_value: Math.round(row?.avg_val || 0),
    avg_customer_value: (row?.cust_count || 1) > 0 ? Math.round((row?.total_pot || 0) / row.cust_count) : 0,
    potential_revenue: row?.pipeline || 0,
  };
}

// ============================================================
// USER PERFORMANCE
// ============================================================

export async function getUserPerformance(db: D1Database, f: AnalyticsFilters): Promise<UserPerformance[]> {
  const rows = await db.prepare(`
    SELECT u.id as user_id, u.first_name || ' ' || u.last_name as user_name, d.department_name as department,
      COUNT(dt.id) as assigned_rfqs,
      SUM(CASE WHEN dt.status = 'completed' THEN 1 ELSE 0 END) as completed_rfqs,
      SUM(CASE WHEN dt.status = 'overdue' THEN 1 ELSE 0 END) as overdue_rfqs,
      AVG(CASE WHEN dt.actual_completion_date IS NOT NULL THEN julianday(dt.actual_completion_date) - julianday(dt.assigned_date) END) as avg_completion,
      AVG(CASE WHEN dt.actual_completion_date > dt.target_date THEN julianday(dt.actual_completion_date) - julianday(dt.target_date) ELSE 0 END) as avg_delay
    FROM users u
    JOIN departments d ON u.department_id = d.id
    LEFT JOIN rfq_department_tasks dt ON dt.assigned_to = u.id
    WHERE u.company_id = ? AND u.is_active = 1 AND d.department_code NOT IN ('BD','ADMIN','MGMT')
    GROUP BY u.id ORDER BY completed_rfqs DESC LIMIT 50
  `).bind(f.company_id).all<any>();

  return (rows.results || []).map((r: any) => ({
    user_id: r.user_id, user_name: r.user_name, department: r.department,
    assigned_rfqs: r.assigned_rfqs || 0, completed_rfqs: r.completed_rfqs || 0, overdue_rfqs: r.overdue_rfqs || 0,
    avg_completion_days: Math.round(r.avg_completion || 0), avg_delay_days: Math.round(r.avg_delay || 0),
    win_contribution: r.completed_rfqs || 0,
  }));
}

// ============================================================
// WORKLOAD
// ============================================================

export async function getWorkload(db: D1Database, f: AnalyticsFilters): Promise<WorkloadItem[]> {
  const rows = await db.prepare(`
    SELECT u.id, u.first_name || ' ' || u.last_name as name, d.department_name as department,
      SUM(CASE WHEN dt.status IN ('assigned','in_progress') THEN 1 ELSE 0 END) as open_tasks,
      SUM(CASE WHEN dt.status = 'assigned' THEN 1 ELSE 0 END) as pending_tasks,
      SUM(CASE WHEN dt.status = 'overdue' THEN 1 ELSE 0 END) as overdue_tasks
    FROM users u
    JOIN departments d ON u.department_id = d.id
    LEFT JOIN rfq_department_tasks dt ON dt.assigned_to = u.id AND dt.status NOT IN ('completed','rejected')
    WHERE u.company_id = ? AND u.is_active = 1
    GROUP BY u.id HAVING open_tasks > 0 OR overdue_tasks > 0
    ORDER BY overdue_tasks DESC, open_tasks DESC LIMIT 50
  `).bind(f.company_id).all<any>();

  return (rows.results || []).map((r: any) => ({ id: r.id, name: r.name, department: r.department, open_tasks: r.open_tasks || 0, pending_tasks: r.pending_tasks || 0, overdue_tasks: r.overdue_tasks || 0 }));
}

// ============================================================
// REVISION / CLARIFICATION / REJECTION ANALYTICS
// ============================================================

export async function getRevisionAnalytics(db: D1Database, f: AnalyticsFilters): Promise<RevisionAnalytics> {
  const [total, byCust, byInd, mostRevised] = await Promise.all([
    db.prepare(`SELECT COUNT(*) as v, COALESCE(AVG(r.revision_count),0) as avg FROM rfq_revisions rv JOIN rfqs r ON rv.rfq_id = r.id WHERE rv.company_id = ?`).bind(f.company_id).first<any>(),
    db.prepare(`SELECT c.customer_name as name, COUNT(*) as count FROM rfq_revisions rv JOIN rfqs r ON rv.rfq_id = r.id JOIN customers c ON r.customer_id = c.id WHERE rv.company_id = ? GROUP BY c.id ORDER BY count DESC LIMIT 5`).bind(f.company_id).all<any>(),
    db.prepare(`SELECT r.industry as name, COUNT(*) as count FROM rfq_revisions rv JOIN rfqs r ON rv.rfq_id = r.id WHERE rv.company_id = ? GROUP BY r.industry ORDER BY count DESC LIMIT 25`).bind(f.company_id).all<any>(),
    db.prepare(`SELECT r.internal_rfq_number as rfq_number, r.revision_count as count FROM rfqs r WHERE r.company_id = ? AND r.revision_count > 0 ORDER BY r.revision_count DESC LIMIT 5`).bind(f.company_id).all<any>(),
  ]);
  return { total_revisions: total?.v || 0, avg_per_rfq: Math.round((total?.avg || 0) * 10) / 10, by_customer: byCust.results || [], by_industry: byInd.results || [], most_revised: mostRevised.results || [] };
}

export async function getClarificationAnalytics(db: D1Database, f: AnalyticsFilters): Promise<ClarificationAnalytics> {
  const [total, byDept, avgRes, most] = await Promise.all([
    db.prepare(`SELECT COUNT(*) as v FROM rfq_activity_logs WHERE company_id = ? AND action_type = 'task.clarification_requested'`).bind(f.company_id).first<{v:number}>(),
    db.prepare(`SELECT d.department_name as name, COUNT(*) as count FROM rfq_department_tasks dt JOIN departments d ON dt.department_id = d.id WHERE dt.company_id = ? AND dt.clarification_reason IS NOT NULL GROUP BY d.id ORDER BY count DESC LIMIT 25`).bind(f.company_id).all<any>(),
    db.prepare(`SELECT AVG(julianday(dt.updated_at) - julianday(al.performed_at)) as v FROM rfq_department_tasks dt JOIN rfq_activity_logs al ON al.rfq_id = dt.rfq_id AND al.action_type = 'task.clarification_requested' WHERE dt.company_id = ? AND dt.status != 'clarification_requested'`).bind(f.company_id).first<{v:number}>(),
    db.prepare(`SELECT r.internal_rfq_number as rfq_number, COUNT(*) as count FROM rfq_activity_logs al JOIN rfqs r ON al.rfq_id = r.id WHERE al.company_id = ? AND al.action_type = 'task.clarification_requested' GROUP BY r.id ORDER BY count DESC LIMIT 5`).bind(f.company_id).all<any>(),
  ]);
  return { total: total?.v || 0, by_department: byDept.results || [], avg_resolution_days: Math.round(avgRes?.v || 0), most_requests: most.results || [] };
}

export async function getRejectionAnalytics(db: D1Database, f: AnalyticsFilters): Promise<RejectionAnalytics> {
  const [total, byDept, byReason, byCust] = await Promise.all([
    db.prepare(`SELECT COUNT(*) as v FROM rfq_department_tasks WHERE company_id = ? AND status = 'rejected'`).bind(f.company_id).first<{v:number}>(),
    db.prepare(`SELECT d.department_name as name, COUNT(*) as count FROM rfq_department_tasks dt JOIN departments d ON dt.department_id = d.id WHERE dt.company_id = ? AND dt.status = 'rejected' GROUP BY d.id ORDER BY count DESC LIMIT 25`).bind(f.company_id).all<any>(),
    db.prepare(`SELECT dt.rejection_reason as reason, COUNT(*) as count FROM rfq_department_tasks dt WHERE dt.company_id = ? AND dt.status = 'rejected' AND dt.rejection_reason IS NOT NULL GROUP BY dt.rejection_reason ORDER BY count DESC LIMIT 25`).bind(f.company_id).all<any>(),
    db.prepare(`SELECT c.customer_name as name, COUNT(*) as count FROM rfq_department_tasks dt JOIN rfqs r ON dt.rfq_id = r.id JOIN customers c ON r.customer_id = c.id WHERE dt.company_id = ? AND dt.status = 'rejected' GROUP BY c.id ORDER BY count DESC LIMIT 5`).bind(f.company_id).all<any>(),
  ]);
  const totalN = total?.v || 1;
  return { total: total?.v || 0, by_department: byDept.results || [], by_reason: (byReason.results || []).map((r: any) => ({ ...r, pct: Math.round((r.count / totalN) * 100) })), by_customer: byCust.results || [] };
}
