/**
 * Customer Intelligence Dashboard Engine v2.0
 * Complete analytics: year-wise performance, revenue trends, RFQ funnel,
 * product mix, part performance, win/loss, pipeline, dormancy, relationship.
 */

import { getStatusFromDays } from './status';

// ============================================================
// TYPES
// ============================================================

export type DatePreset = 'this_month' | 'last_month' | 'qtd' | 'ytd' | 'current_year' | 'previous_year' | 'last_3_years' | 'last_5_years' | 'lifetime' | 'custom';
export type StrategicClass = 'strategic' | 'preferred' | 'standard' | 'at_risk' | 'dormant';
export type DormancyStatus = 'healthy' | 'cooling' | 'dormant' | 'at_risk';
export type HealthGrade = 'excellent' | 'good' | 'fair' | 'poor' | 'critical';
export type TrendDirection = 'increasing' | 'stable' | 'declining';

export interface DateRange { from: string; to: string; }

export interface CustomerHeader {
  id: string; customer_name: string; customer_code: string; customer_type: string;
  status: string; industry: string | null; created_at: string;
  primary_contact_name: string | null; primary_contact_email: string | null;
  last_rfq_date: string | null; health_score: number; health_grade: HealthGrade;
  strategic_class: StrategicClass;
}

export interface ExecutiveSummary {
  health_grade: HealthGrade; revenue_growth_pct: number; rfq_trend: TrendDirection;
  win_rate_trend: TrendDirection; pipeline_health: string; risk_level: string;
  recommendation: string;
}

export interface DashboardKpis {
  lifetime_revenue: number; period_revenue: number; pipeline_value: number;
  total_rfqs: number; active_rfqs: number; won_rfqs: number; lost_rfqs: number;
  win_rate: number; avg_rfq_value: number; avg_annual_revenue: number;
  largest_rfq: number; largest_won_rfq: number; total_parts_quoted: number;
  total_quantity_quoted: number; total_quantity_won: number; total_programs_awarded: number;
}

export interface YearPerformance {
  year: number; rfqs_received: number; rfqs_won: number; rfqs_lost: number;
  win_rate: number; revenue: number; pipeline: number; avg_rfq_value: number; growth_pct: number;
}

export interface MonthlyRevenue { month: string; revenue: number; rfq_count: number; }
export interface QuarterlyRevenue { quarter: string; revenue: number; rfq_count: number; }

export interface RfqFunnel {
  received: number; quoted: number; submitted: number; won: number; lost: number;
  cancelled: number; expired: number;
}

export interface ProductMixItem {
  product_type: string; revenue: number; rfq_count: number; win_rate: number; pct: number;
}

export interface PartPerformance {
  part_name: string; rfq_count: number; revenue: number; pipeline: number;
  win_rate: number; last_rfq_date: string | null; growth_trend: string;
}

export interface WinLossData {
  won: number; lost: number; overall_win_rate: number;
  year_wise: { year: number; won: number; lost: number; rate: number }[];
  loss_reasons: { reason: string; count: number; pct: number }[];
}

export interface RelationshipData {
  total_rfqs: number; avg_rfqs_per_month: number; avg_rfq_value: number;
  last_rfq_date: string | null; avg_response_days: number;
  revision_count: number; engagement_score: number;
}

export interface DormancyData {
  days_since_last_rfq: number; days_since_last_award: number;
  status: DormancyStatus; risk_level: string;
}

export interface PipelineData {
  open_pipeline: number; weighted_pipeline: number; expected_revenue: number;
  expected_awards: number; forecast_win_rate: number;
  items: { rfq_id: string; part_name: string; value: number; status: string; probability: number }[];
}

export interface CustomerDashboardData {
  header: CustomerHeader; summary: ExecutiveSummary; kpis: DashboardKpis;
  year_performance: YearPerformance[]; monthly_revenue: MonthlyRevenue[];
  quarterly_revenue: QuarterlyRevenue[]; rfq_funnel: RfqFunnel;
  product_mix: ProductMixItem[]; top_parts: PartPerformance[];
  win_loss: WinLossData; relationship: RelationshipData;
  dormancy: DormancyData; pipeline: PipelineData;
}

// ============================================================
// DATE RANGE RESOLVER
// ============================================================

export function resolveDateRange(preset: DatePreset, customFrom?: string, customTo?: string): DateRange {
  const now = new Date();
  const y = now.getFullYear(), m = now.getMonth();
  const fmt = (d: Date) => d.toISOString().slice(0, 10);

  switch (preset) {
    case 'this_month': return { from: `${y}-${String(m+1).padStart(2,'0')}-01`, to: fmt(now) };
    case 'last_month': {
      const lm = m === 0 ? 11 : m - 1;
      const ly = m === 0 ? y - 1 : y;
      const last = new Date(ly, lm + 1, 0);
      return { from: `${ly}-${String(lm+1).padStart(2,'0')}-01`, to: fmt(last) };
    }
    case 'qtd': {
      const qStart = new Date(y, Math.floor(m / 3) * 3, 1);
      return { from: fmt(qStart), to: fmt(now) };
    }
    case 'ytd': return { from: `${y}-01-01`, to: fmt(now) };
    case 'current_year': return { from: `${y}-01-01`, to: `${y}-12-31` };
    case 'previous_year': return { from: `${y-1}-01-01`, to: `${y-1}-12-31` };
    case 'last_3_years': return { from: `${y-2}-01-01`, to: fmt(now) };
    case 'last_5_years': return { from: `${y-4}-01-01`, to: fmt(now) };
    case 'lifetime': return { from: '2000-01-01', to: fmt(now) };
    case 'custom': return { from: customFrom || `${y}-01-01`, to: customTo || fmt(now) };
    default: return { from: `${y}-01-01`, to: fmt(now) };
  }
}


// ============================================================
// QUERY: HEADER
// ============================================================

export async function getCustomerHeader(db: D1Database, companyId: string, customerId: string): Promise<CustomerHeader | null> {
  const row = await db.prepare(`
    SELECT c.id, c.company_name as customer_name, c.id as customer_code, 'other' as customer_type, 'active' as status,
      c.created_at, c.contact_person as primary_contact_name, c.email as primary_contact_email,
      MAX(r.rfq_received_date) as computed_last_rfq,
      COUNT(r.id) as total_rfqs,
      SUM(CASE WHEN o.outcome='won' THEN 1 ELSE 0 END) as won,
      SUM(CASE WHEN o.outcome='lost' THEN 1 ELSE 0 END) as lost,
      COALESCE(SUM(CASE WHEN (r.status IN ('quote_sent','quote_submitted') OR (r.quote_submitted_at IS NOT NULL AND r.status NOT IN ('won','lost','archived','cancelled'))) THEN COALESCE(r.annual_business_potential, r.total_quote_value, r.estimated_value) ELSE 0 END),0) as pipeline
    FROM customers c
    LEFT JOIN rfqs r ON r.customer_id = c.id
    LEFT JOIN rfq_outcomes o ON o.rfq_id = r.id
    WHERE c.id = ? AND c.company_id = ?
    GROUP BY c.id
  `).bind(customerId, companyId).first<any>();
  if (!row) return null;

  // industry may not exist if migration 032 hasn't run
  let industry: string | null = null;
  try { const ci = await db.prepare(`SELECT industry FROM customers WHERE id = ?`).bind(customerId).first<any>(); industry = ci?.industry || null; } catch (_) {}

  const lastRfq = row.computed_last_rfq || null;
  const daysSince = lastRfq ? Math.floor((Date.now() - new Date(lastRfq).getTime()) / 86400000) : 999;
  const closed = (row.won || 0) + (row.lost || 0);
  const winRate = closed > 0 ? (row.won / closed) * 100 : 0;
  const score = computeHealthScore(daysSince, row.total_rfqs || 0, winRate, row.pipeline || 0);

  return {
    id: row.id, customer_name: row.customer_name, customer_code: row.customer_code,
    customer_type: row.customer_type, status: row.status, industry,
    created_at: row.created_at, primary_contact_name: row.primary_contact_name,
    primary_contact_email: row.primary_contact_email, last_rfq_date: lastRfq,
    health_score: score, health_grade: scoreToGrade(score),
    strategic_class: classifyCustomer(score, row.pipeline || 0, daysSince),
  };
}

function computeHealthScore(daysSince: number, rfqCount: number, winRate: number, pipeline: number): number {
  let s = 50;
  if (daysSince <= 7) s += 30; else if (daysSince <= 30) s += 20; else if (daysSince <= 60) s += 10;
  else if (daysSince <= 90) s += 0; else if (daysSince <= 180) s -= 15; else s -= 30;
  if (rfqCount >= 20) s += 15; else if (rfqCount >= 10) s += 10; else if (rfqCount >= 5) s += 5;
  s += Math.min(20, Math.floor(winRate / 5));
  if (pipeline > 10000000) s += 15; else if (pipeline > 5000000) s += 10; else if (pipeline > 1000000) s += 5;
  return Math.max(0, Math.min(100, s));
}

function scoreToGrade(s: number): HealthGrade {
  if (s >= 80) return 'excellent'; if (s >= 65) return 'good'; if (s >= 45) return 'fair';
  if (s >= 25) return 'poor'; return 'critical';
}

function classifyCustomer(score: number, pipeline: number, daysSince: number): StrategicClass {
  if (getStatusFromDays(daysSince).status === 'dormant') return 'dormant';
  if (score < 30) return 'at_risk';
  if (score >= 75 && pipeline > 5000000) return 'strategic';
  if (score >= 55) return 'preferred';
  return 'standard';
}

// ============================================================
// QUERY: KPIs
// ============================================================

export async function getDashboardKpis(db: D1Database, companyId: string, customerId: string, range: DateRange): Promise<DashboardKpis> {
  const [lifetime, period, parts] = await Promise.all([
    db.prepare(`
      SELECT COUNT(r.id) as total, 
        SUM(CASE WHEN r.status NOT IN ('won','lost','cancelled','hold') THEN 1 ELSE 0 END) as active,
        SUM(CASE WHEN o.outcome='won' THEN 1 ELSE 0 END) as won,
        SUM(CASE WHEN o.outcome='lost' THEN 1 ELSE 0 END) as lost,
        COALESCE(SUM(CASE WHEN (r.status IN ('quote_sent','quote_submitted') OR (r.quote_submitted_at IS NOT NULL AND r.status NOT IN ('won','lost','archived','cancelled'))) THEN COALESCE(r.annual_business_potential, r.total_quote_value, r.estimated_value) ELSE 0 END),0) as pipeline,
        COALESCE(SUM(CASE WHEN o.outcome='won' THEN o.business_value ELSE 0 END),0) as lifetime_rev,
        COALESCE(AVG(COALESCE(r.annual_business_potential, r.total_quote_value, r.estimated_value)),0) as avg_val,
        COALESCE(MAX(COALESCE(r.annual_business_potential, r.total_quote_value, r.estimated_value)),0) as largest,
        COALESCE(MAX(CASE WHEN o.outcome='won' THEN o.business_value ELSE 0 END),0) as largest_won,
        SUM(CASE WHEN o.outcome='won' THEN 1 ELSE 0 END) as programs
      FROM rfqs r LEFT JOIN rfq_outcomes o ON o.rfq_id = r.id
      WHERE r.customer_id = ?
    `).bind(customerId).first<any>(),
    db.prepare(`
      SELECT COALESCE(SUM(CASE WHEN o.outcome='won' THEN o.business_value ELSE 0 END),0) as rev
      FROM rfqs r LEFT JOIN rfq_outcomes o ON o.rfq_id = r.id
      WHERE r.customer_id = ? AND r.rfq_received_date BETWEEN ? AND ?
    `).bind(customerId, range.from, range.to).first<any>(),
    db.prepare(`
      SELECT COUNT(DISTINCT r.part_name) as parts_quoted,
        COALESCE(SUM(r.quantity),0) as qty_quoted,
        COALESCE(SUM(CASE WHEN o.outcome='won' THEN r.quantity ELSE 0 END),0) as qty_won
      FROM rfqs r LEFT JOIN rfq_outcomes o ON o.rfq_id = r.id
      WHERE r.customer_id = ?
    `).bind(customerId).first<any>(),
  ]);

  const won = lifetime?.won || 0, lost = lifetime?.lost || 0;
  const closed = won + lost;
  const total = lifetime?.total || 0;
  const lifetimeRev = lifetime?.lifetime_rev || 0;
  const createdYear = 2020; // approximate
  const yearsActive = Math.max(1, new Date().getFullYear() - createdYear);

  return {
    lifetime_revenue: lifetimeRev, period_revenue: period?.rev || 0,
    pipeline_value: lifetime?.pipeline || 0, total_rfqs: total,
    active_rfqs: lifetime?.active || 0, won_rfqs: won, lost_rfqs: lost,
    win_rate: closed > 0 ? Math.round((won / closed) * 100) : 0,
    avg_rfq_value: Math.round(lifetime?.avg_val || 0),
    avg_annual_revenue: Math.round(lifetimeRev / yearsActive),
    largest_rfq: lifetime?.largest || 0, largest_won_rfq: lifetime?.largest_won || 0,
    total_parts_quoted: parts?.parts_quoted || 0,
    total_quantity_quoted: parts?.qty_quoted || 0,
    total_quantity_won: parts?.qty_won || 0,
    total_programs_awarded: lifetime?.programs || 0,
  };
}

// ============================================================
// QUERY: YEAR-WISE PERFORMANCE
// ============================================================

export async function getYearPerformance(db: D1Database, companyId: string, customerId: string): Promise<YearPerformance[]> {
  const rows = await db.prepare(`
    SELECT strftime('%Y', r.rfq_received_date) as yr,
      COUNT(r.id) as received,
      SUM(CASE WHEN o.outcome='won' THEN 1 ELSE 0 END) as won,
      SUM(CASE WHEN o.outcome='lost' THEN 1 ELSE 0 END) as lost,
      COALESCE(SUM(CASE WHEN o.outcome='won' THEN o.business_value ELSE 0 END),0) as revenue,
      COALESCE(SUM(CASE WHEN r.status IN ('quote_sent','quote_submitted') THEN COALESCE(r.annual_business_potential, r.total_quote_value, r.estimated_value) ELSE 0 END),0) as pipeline,
      COALESCE(AVG(COALESCE(r.annual_business_potential, r.total_quote_value, r.estimated_value)),0) as avg_val
    FROM rfqs r LEFT JOIN rfq_outcomes o ON o.rfq_id = r.id
    WHERE r.customer_id = ?
    GROUP BY yr ORDER BY yr
  `).bind(customerId).all<any>();

  const results: YearPerformance[] = [];
  let prevRev = 0;
  for (const r of rows.results || []) {
    const won = r.won || 0, lost = r.lost || 0, closed = won + lost;
    const rev = r.revenue || 0;
    const growth = prevRev > 0 ? Math.round(((rev - prevRev) / prevRev) * 100) : 0;
    results.push({
      year: parseInt(r.yr), rfqs_received: r.received, rfqs_won: won, rfqs_lost: lost,
      win_rate: closed > 0 ? Math.round((won / closed) * 100) : 0,
      revenue: rev, pipeline: r.pipeline || 0,
      avg_rfq_value: Math.round(r.avg_val || 0), growth_pct: growth,
    });
    prevRev = rev;
  }
  return results;
}


// ============================================================
// QUERY: MONTHLY & QUARTERLY REVENUE
// ============================================================

export async function getMonthlyRevenue(db: D1Database, companyId: string, customerId: string, range: DateRange): Promise<MonthlyRevenue[]> {
  const rows = await db.prepare(`
    SELECT strftime('%Y-%m', r.rfq_received_date) as month,
      COALESCE(SUM(CASE WHEN o.outcome='won' THEN o.business_value ELSE 0 END),0) as revenue,
      COUNT(r.id) as rfq_count
    FROM rfqs r LEFT JOIN rfq_outcomes o ON o.rfq_id = r.id
    WHERE r.customer_id = ? AND r.rfq_received_date BETWEEN ? AND ?
    GROUP BY month ORDER BY month
  `).bind(customerId, range.from, range.to).all<any>();
  return (rows.results || []).map((r: any) => ({ month: r.month, revenue: r.revenue || 0, rfq_count: r.rfq_count }));
}

export async function getQuarterlyRevenue(db: D1Database, companyId: string, customerId: string, range: DateRange): Promise<QuarterlyRevenue[]> {
  const rows = await db.prepare(`
    SELECT strftime('%Y', r.rfq_received_date) || '-Q' || ((CAST(strftime('%m', r.rfq_received_date) AS INTEGER) - 1) / 3 + 1) as quarter,
      COALESCE(SUM(CASE WHEN o.outcome='won' THEN o.business_value ELSE 0 END),0) as revenue,
      COUNT(r.id) as rfq_count
    FROM rfqs r LEFT JOIN rfq_outcomes o ON o.rfq_id = r.id
    WHERE r.customer_id = ? AND r.rfq_received_date BETWEEN ? AND ?
    GROUP BY quarter ORDER BY quarter
  `).bind(customerId, range.from, range.to).all<any>();
  return (rows.results || []).map((r: any) => ({ quarter: r.quarter, revenue: r.revenue || 0, rfq_count: r.rfq_count }));
}

// ============================================================
// QUERY: RFQ FUNNEL
// ============================================================

export async function getRfqFunnel(db: D1Database, companyId: string, customerId: string, range: DateRange): Promise<RfqFunnel> {
  const row = await db.prepare(`
    SELECT COUNT(*) as received,
      SUM(CASE WHEN r.status NOT IN ('new') THEN 1 ELSE 0 END) as quoted,
      SUM(CASE WHEN r.status IN ('quote_sent','won','lost') THEN 1 ELSE 0 END) as submitted,
      SUM(CASE WHEN o.outcome='won' THEN 1 ELSE 0 END) as won,
      SUM(CASE WHEN o.outcome='lost' THEN 1 ELSE 0 END) as lost,
      SUM(CASE WHEN r.status='cancelled' THEN 1 ELSE 0 END) as cancelled,
      SUM(CASE WHEN r.status='hold' THEN 1 ELSE 0 END) as expired
    FROM rfqs r LEFT JOIN rfq_outcomes o ON o.rfq_id = r.id
    WHERE r.customer_id = ? AND r.rfq_received_date BETWEEN ? AND ?
  `).bind(customerId, range.from, range.to).first<any>();
  return {
    received: row?.received || 0, quoted: row?.quoted || 0, submitted: row?.submitted || 0,
    won: row?.won || 0, lost: row?.lost || 0, cancelled: row?.cancelled || 0, expired: row?.expired || 0,
  };
}

// ============================================================
// QUERY: PRODUCT MIX
// ============================================================

export async function getProductMix(db: D1Database, companyId: string, customerId: string, range: DateRange): Promise<ProductMixItem[]> {
  const rows = await db.prepare(`
    SELECT COALESCE(r.manufacturing_process, 'other') as product_type,
      COALESCE(SUM(CASE WHEN o.outcome='won' THEN o.business_value ELSE 0 END),0) as revenue,
      COUNT(r.id) as rfq_count,
      SUM(CASE WHEN o.outcome='won' THEN 1 ELSE 0 END) as won,
      SUM(CASE WHEN o.outcome='lost' THEN 1 ELSE 0 END) as lost
    FROM rfqs r LEFT JOIN rfq_outcomes o ON o.rfq_id = r.id
    WHERE r.customer_id = ? AND r.rfq_received_date BETWEEN ? AND ?
    GROUP BY product_type ORDER BY revenue DESC
  `).bind(customerId, range.from, range.to).all<any>();

  const totalRev = (rows.results || []).reduce((s: number, r: any) => s + (r.revenue || 0), 0);
  return (rows.results || []).map((r: any) => {
    const closed = (r.won || 0) + (r.lost || 0);
    return {
      product_type: r.product_type, revenue: r.revenue || 0, rfq_count: r.rfq_count,
      win_rate: closed > 0 ? Math.round((r.won / closed) * 100) : 0,
      pct: totalRev > 0 ? Math.round(((r.revenue || 0) / totalRev) * 100) : 0,
    };
  });
}

// ============================================================
// QUERY: TOP PARTS
// ============================================================

export async function getTopParts(db: D1Database, companyId: string, customerId: string, range: DateRange): Promise<PartPerformance[]> {
  const rows = await db.prepare(`
    SELECT COALESCE(r.part_name, 'Unnamed') as part_name,
      COUNT(r.id) as rfq_count,
      COALESCE(SUM(CASE WHEN o.outcome='won' THEN o.business_value ELSE 0 END),0) as revenue,
      COALESCE(SUM(CASE WHEN r.status IN ('quote_sent','quote_submitted') THEN COALESCE(r.annual_business_potential, r.total_quote_value, r.estimated_value) ELSE 0 END),0) as pipeline,
      SUM(CASE WHEN o.outcome='won' THEN 1 ELSE 0 END) as won,
      SUM(CASE WHEN o.outcome='lost' THEN 1 ELSE 0 END) as lost,
      MAX(r.rfq_received_date) as last_rfq
    FROM rfqs r LEFT JOIN rfq_outcomes o ON o.rfq_id = r.id
    WHERE r.customer_id = ? AND r.rfq_received_date BETWEEN ? AND ?
    GROUP BY r.part_name ORDER BY revenue DESC LIMIT 20
  `).bind(customerId, range.from, range.to).all<any>();

  return (rows.results || []).map((r: any) => {
    const closed = (r.won || 0) + (r.lost || 0);
    return {
      part_name: r.part_name, rfq_count: r.rfq_count, revenue: r.revenue || 0,
      pipeline: r.pipeline || 0, win_rate: closed > 0 ? Math.round((r.won / closed) * 100) : 0,
      last_rfq_date: r.last_rfq, growth_trend: 'stable',
    };
  });
}


// ============================================================
// QUERY: WIN/LOSS ANALYTICS
// ============================================================

export async function getWinLoss(db: D1Database, companyId: string, customerId: string, range: DateRange): Promise<WinLossData> {
  const [totals, yearly, reasons] = await Promise.all([
    db.prepare(`
      SELECT SUM(CASE WHEN o.outcome='won' THEN 1 ELSE 0 END) as won,
        SUM(CASE WHEN o.outcome='lost' THEN 1 ELSE 0 END) as lost
      FROM rfqs r JOIN rfq_outcomes o ON o.rfq_id = r.id
      WHERE r.customer_id = ? AND r.rfq_received_date BETWEEN ? AND ?
    `).bind(customerId, range.from, range.to).first<any>(),
    db.prepare(`
      SELECT strftime('%Y', r.rfq_received_date) as yr,
        SUM(CASE WHEN o.outcome='won' THEN 1 ELSE 0 END) as won,
        SUM(CASE WHEN o.outcome='lost' THEN 1 ELSE 0 END) as lost
      FROM rfqs r JOIN rfq_outcomes o ON o.rfq_id = r.id
      WHERE r.customer_id = ?
      GROUP BY yr ORDER BY yr
    `).bind(customerId).all<any>(),
    db.prepare(`
      SELECT COALESCE(o.loss_reason, 'Other') as reason, COUNT(*) as cnt
      FROM rfqs r JOIN rfq_outcomes o ON o.rfq_id = r.id
      WHERE r.customer_id = ? AND o.outcome = 'lost' AND r.rfq_received_date BETWEEN ? AND ?
      GROUP BY reason ORDER BY cnt DESC
    `).bind(customerId, range.from, range.to).all<any>(),
  ]);

  const won = totals?.won || 0, lost = totals?.lost || 0, closed = won + lost;
  const totalLost = (reasons.results || []).reduce((s: number, r: any) => s + r.cnt, 0);

  return {
    won, lost, overall_win_rate: closed > 0 ? Math.round((won / closed) * 100) : 0,
    year_wise: (yearly.results || []).map((r: any) => {
      const c = (r.won || 0) + (r.lost || 0);
      return { year: parseInt(r.yr), won: r.won || 0, lost: r.lost || 0, rate: c > 0 ? Math.round((r.won / c) * 100) : 0 };
    }),
    loss_reasons: (reasons.results || []).map((r: any) => ({
      reason: r.reason, count: r.cnt, pct: totalLost > 0 ? Math.round((r.cnt / totalLost) * 100) : 0,
    })),
  };
}

// ============================================================
// QUERY: RELATIONSHIP
// ============================================================

export async function getRelationship(db: D1Database, companyId: string, customerId: string): Promise<RelationshipData> {
  const row = await db.prepare(`
    SELECT COUNT(r.id) as total,
      MIN(r.rfq_received_date) as first_rfq, MAX(r.rfq_received_date) as last_rfq,
      COALESCE(AVG(COALESCE(r.annual_business_potential, r.total_quote_value, r.estimated_value)),0) as avg_val,
      COALESCE(AVG(CASE WHEN o.outcome IN ('won','lost') THEN julianday(o.outcome_date)-julianday(r.rfq_received_date) END),0) as avg_resp,
      COALESCE(SUM(r.revision_number),0) as revisions
    FROM rfqs r LEFT JOIN rfq_outcomes o ON o.rfq_id = r.id
    WHERE r.customer_id = ?
  `).bind(customerId).first<any>();

  const total = row?.total || 0;
  const firstRfq = row?.first_rfq;
  const monthsActive = firstRfq ? Math.max(1, Math.floor((Date.now() - new Date(firstRfq).getTime()) / (30 * 86400000))) : 1;
  const avgPerMonth = total / monthsActive;
  const engagement = Math.min(100, Math.round(avgPerMonth * 20 + Math.min(30, total)));

  return {
    total_rfqs: total, avg_rfqs_per_month: Math.round(avgPerMonth * 10) / 10,
    avg_rfq_value: Math.round(row?.avg_val || 0), last_rfq_date: row?.last_rfq || null,
    avg_response_days: Math.round(row?.avg_resp || 0), revision_count: row?.revisions || 0,
    engagement_score: engagement,
  };
}

// ============================================================
// QUERY: DORMANCY
// ============================================================

export async function getDormancy(db: D1Database, companyId: string, customerId: string): Promise<DormancyData> {
  const row = await db.prepare(`
    SELECT MAX(r.rfq_received_date) as last_rfq,
      MAX(CASE WHEN o.outcome='won' THEN o.outcome_date END) as last_award
    FROM rfqs r LEFT JOIN rfq_outcomes o ON o.rfq_id = r.id
    WHERE r.customer_id = ?
  `).bind(customerId).first<any>();

  const daysSinceRfq = row?.last_rfq ? Math.floor((Date.now() - new Date(row.last_rfq).getTime()) / 86400000) : 999;
  const daysSinceAward = row?.last_award ? Math.floor((Date.now() - new Date(row.last_award).getTime()) / 86400000) : 999;

  const custStatus = getStatusFromDays(daysSinceRfq);
  const status: DormancyStatus = custStatus.status === 'active' ? 'healthy' : custStatus.status;

  return {
    days_since_last_rfq: daysSinceRfq, days_since_last_award: daysSinceAward,
    status, risk_level: custStatus.riskLevel === 'high' ? 'High' : custStatus.riskLevel === 'medium' ? 'Medium' : 'Low',
  };
}

// ============================================================
// QUERY: PIPELINE
// ============================================================

export async function getPipeline(db: D1Database, companyId: string, customerId: string): Promise<PipelineData> {
  const rows = await db.prepare(`
    SELECT r.id as rfq_id, r.part_name, COALESCE(r.annual_business_potential, r.total_quote_value, r.estimated_value) as value, r.status
    FROM rfqs r
    WHERE r.customer_id = ? AND r.status NOT IN ('won','lost','cancelled','hold')
    ORDER BY value DESC
  `).bind(customerId).all<any>();

  const items: { rfq_id: string; part_name: string; value: number; status: string; probability: number }[] = (rows.results || []).map((r: any) => {
    const prob = statusProbability(r.status);
    return { rfq_id: r.rfq_id as string, part_name: (r.part_name || 'Unnamed') as string, value: (r.value || 0) as number, status: r.status as string, probability: prob };
  });

  const open = items.reduce((s: number, i) => s + i.value, 0);
  const weighted = items.reduce((s: number, i) => s + i.value * i.probability / 100, 0);
  const expectedAwards = items.filter((i) => i.probability >= 50).length;
  const avgWinRate = items.length > 0 ? Math.round(items.reduce((s: number, i) => s + i.probability, 0) / items.length) : 0;

  return {
    open_pipeline: open, weighted_pipeline: Math.round(weighted),
    expected_revenue: Math.round(weighted), expected_awards: expectedAwards,
    forecast_win_rate: avgWinRate, items,
  };
}

function statusProbability(status: string): number {
  const map: Record<string, number> = {
    new: 10, development: 20, parallel_review: 30, consolidation: 40,
    customer_pricing: 50, management_review: 60, quote_ready: 70, quote_sent: 80,
  };
  return map[status] || 15;
}

// ============================================================
// EXECUTIVE SUMMARY GENERATOR
// ============================================================

export function buildExecutiveSummary(header: CustomerHeader, kpis: DashboardKpis, yearPerf: YearPerformance[], dormancy: DormancyData, pipeline: PipelineData): ExecutiveSummary {
  const recentYears = yearPerf.slice(-2);
  const revGrowth = recentYears.length >= 2 && recentYears[0].revenue > 0
    ? Math.round(((recentYears[1].revenue - recentYears[0].revenue) / recentYears[0].revenue) * 100) : 0;

  const rfqTrend: TrendDirection = recentYears.length >= 2
    ? (recentYears[1].rfqs_received > recentYears[0].rfqs_received ? 'increasing' : recentYears[1].rfqs_received < recentYears[0].rfqs_received ? 'declining' : 'stable')
    : 'stable';

  const winTrend: TrendDirection = recentYears.length >= 2
    ? (recentYears[1].win_rate > recentYears[0].win_rate ? 'increasing' : recentYears[1].win_rate < recentYears[0].win_rate ? 'declining' : 'stable')
    : 'stable';

  const pipelineHealth = pipeline.open_pipeline > 5000000 ? 'Strong' : pipeline.open_pipeline > 1000000 ? 'Moderate' : 'Weak';
  const risk = dormancy.status === 'at_risk' ? 'High' : dormancy.status === 'dormant' ? 'Medium' : dormancy.status === 'cooling' ? 'Low' : 'None';

  let rec = '';
  if (dormancy.days_since_last_rfq > 90) rec = `No RFQ received for ${dormancy.days_since_last_rfq} days. Immediate engagement required.`;
  else if (revGrowth > 20) rec = `Revenue growing ${revGrowth}% YoY. Strengthen relationship and expand product coverage.`;
  else if (kpis.win_rate < 30) rec = `Win rate at ${kpis.win_rate}%. Review pricing strategy and loss reasons.`;
  else if (pipeline.open_pipeline > 5000000) rec = `Strong pipeline of ${(pipeline.open_pipeline / 100000).toFixed(1)}L. Focus on conversion.`;
  else rec = `Stable account. Monitor RFQ frequency and maintain engagement.`;

  return { health_grade: header.health_grade, revenue_growth_pct: revGrowth, rfq_trend: rfqTrend, win_rate_trend: winTrend, pipeline_health: pipelineHealth, risk_level: risk, recommendation: rec };
}

// ============================================================
// MAIN LOADER
// ============================================================

export async function loadCustomerDashboard(db: D1Database, companyId: string, customerId: string, preset: DatePreset, customFrom?: string, customTo?: string): Promise<CustomerDashboardData | null> {
  const header = await getCustomerHeader(db, companyId, customerId).catch(() => null);
  if (!header) return null;

  const range = resolveDateRange(preset, customFrom, customTo);

  const defaultKpis: DashboardKpis = { lifetime_revenue:0, period_revenue:0, pipeline_value:0, total_rfqs:0, active_rfqs:0, won_rfqs:0, lost_rfqs:0, win_rate:0, avg_rfq_value:0, avg_annual_revenue:0, largest_rfq:0, largest_won_rfq:0, total_parts_quoted:0, total_quantity_quoted:0, total_quantity_won:0, total_programs_awarded:0 };
  const defaultFunnel: RfqFunnel = { received:0, quoted:0, submitted:0, won:0, lost:0, cancelled:0, expired:0 };
  const defaultWinLoss: WinLossData = { won:0, lost:0, overall_win_rate:0, year_wise:[], loss_reasons:[] };
  const defaultRel: RelationshipData = { total_rfqs:0, avg_rfqs_per_month:0, avg_rfq_value:0, last_rfq_date:null, avg_response_days:0, revision_count:0, engagement_score:0 };
  const defaultDorm: DormancyData = { days_since_last_rfq:999, days_since_last_award:999, status:'at_risk', risk_level:'High' };
  const defaultPipe: PipelineData = { open_pipeline:0, weighted_pipeline:0, expected_revenue:0, expected_awards:0, forecast_win_rate:0, items:[] };

  const [kpis, yearPerf, monthly, quarterly, funnel, mix, parts, winLoss, rel, dorm, pipe] = await Promise.all([
    getDashboardKpis(db, companyId, customerId, range).catch(() => defaultKpis),
    getYearPerformance(db, companyId, customerId).catch(() => [] as YearPerformance[]),
    getMonthlyRevenue(db, companyId, customerId, range).catch(() => [] as MonthlyRevenue[]),
    getQuarterlyRevenue(db, companyId, customerId, range).catch(() => [] as QuarterlyRevenue[]),
    getRfqFunnel(db, companyId, customerId, range).catch(() => defaultFunnel),
    getProductMix(db, companyId, customerId, range).catch(() => [] as ProductMixItem[]),
    getTopParts(db, companyId, customerId, range).catch(() => [] as PartPerformance[]),
    getWinLoss(db, companyId, customerId, range).catch(() => defaultWinLoss),
    getRelationship(db, companyId, customerId).catch(() => defaultRel),
    getDormancy(db, companyId, customerId).catch(() => defaultDorm),
    getPipeline(db, companyId, customerId).catch(() => defaultPipe),
  ]);

  const summary = buildExecutiveSummary(header, kpis, yearPerf, dorm, pipe);

  return {
    header, summary, kpis, year_performance: yearPerf, monthly_revenue: monthly,
    quarterly_revenue: quarterly, rfq_funnel: funnel, product_mix: mix,
    top_parts: parts, win_loss: winLoss, relationship: rel, dormancy: dorm, pipeline: pipe,
  };
}
