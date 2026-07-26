/**
 * MfgCal Customer Intelligence Engine v1.0
 * Health scoring, trend analysis, rankings, opportunities, alerts.
 */

import { getStatusFromDays } from './status';

// ============================================================
// TYPES
// ============================================================

export type CustomerHealth = 'active' | 'cooling' | 'dormant' | 'at_risk';
export type ContactType = 'primary' | 'secondary' | 'commercial' | 'technical' | 'quality' | 'management';
export type DocumentType = 'agreement' | 'nda' | 'contract' | 'quality_requirement' | 'commercial' | 'other';

export interface CustomerKpis {
  total_customers: number;
  active_customers: number;
  cooling_customers: number;
  dormant_customers: number;
  at_risk_customers: number;
  total_rfqs: number;
  won_rfqs: number;
  lost_rfqs: number;
  pipeline_value: number;
  potential_revenue: number;
}

export interface CustomerDetail {
  id: string;
  customer_name: string;
  customer_code: string;
  customer_type: string;
  industry: string | null;
  health_status: CustomerHealth;
  health_score: number;
  total_rfqs: number;
  open_rfqs: number;
  won_rfqs: number;
  lost_rfqs: number;
  win_rate: number;
  pipeline_value: number;
  revenue_potential: number;
  avg_rfq_value: number;
  avg_cycle_time: number;
  avg_rfq_age: number;
  last_rfq_date: string | null;
  days_since_last_rfq: number;
  current_year_rfqs: number;
  prev_year_rfqs: number;
  rfq_growth_pct: number;
  pipeline_growth_pct: number;
  win_rate_trend: number;
}

export interface CustomerAlert {
  customer_id: string;
  customer_name: string;
  alert_type: string;
  message: string;
  severity: 'warning' | 'critical';
}

export interface CustomerRanking {
  customer_id: string;
  customer_name: string;
  value: number;
}

// ============================================================
// HEALTH ENGINE
// ============================================================

export function calculateHealthStatus(daysSinceLastRfq: number): CustomerHealth {
  const result = getStatusFromDays(daysSinceLastRfq);
  return result.status as CustomerHealth;
}

export function calculateHealthScore(params: {
  daysSinceLastRfq: number;
  rfqFrequency: number;  // RFQs per year
  winRate: number;        // 0-100
  pipelineValue: number;
  businessGrowth: number; // year-over-year %
}): number {
  let score = 50; // base

  // Recency (0-30 points)
  if (params.daysSinceLastRfq <= 7) score += 30;
  else if (params.daysSinceLastRfq <= 30) score += 20;
  else if (params.daysSinceLastRfq <= 60) score += 10;
  else if (params.daysSinceLastRfq <= 90) score += 0;
  else if (params.daysSinceLastRfq <= 180) score -= 15;
  else score -= 30;

  // Frequency (0-20 points)
  if (params.rfqFrequency >= 12) score += 20;
  else if (params.rfqFrequency >= 6) score += 15;
  else if (params.rfqFrequency >= 3) score += 10;
  else if (params.rfqFrequency >= 1) score += 5;

  // Win Rate (0-20 points)
  score += Math.min(20, Math.floor(params.winRate / 5));

  // Growth (0-15 points)
  if (params.businessGrowth > 50) score += 15;
  else if (params.businessGrowth > 20) score += 10;
  else if (params.businessGrowth > 0) score += 5;
  else if (params.businessGrowth < -20) score -= 10;

  // Pipeline bonus (0-15 points)
  if (params.pipelineValue > 10000000) score += 15;
  else if (params.pipelineValue > 5000000) score += 10;
  else if (params.pipelineValue > 1000000) score += 5;

  return Math.max(0, Math.min(100, score));
}

// ============================================================
// SERVICE FUNCTIONS
// ============================================================

export async function getCustomerKpis(db: D1Database, companyId: string): Promise<CustomerKpis> {
  const [counts, rfqStats] = await Promise.all([
    db.prepare(`SELECT health_status, COUNT(*) as cnt FROM customers WHERE company_id = ? AND status = 'active' GROUP BY health_status`).bind(companyId).all<{health_status: string; cnt: number}>(),
    db.prepare(`SELECT COUNT(*) as total, SUM(CASE WHEN r.status='won' THEN 1 ELSE 0 END) as won, SUM(CASE WHEN r.status='lost' THEN 1 ELSE 0 END) as lost, COALESCE(SUM(CASE WHEN r.status IN ('quote_sent','quote_submitted') OR (r.quote_submitted_at IS NOT NULL AND r.status NOT IN ('won','lost','archived','cancelled')) THEN COALESCE(r.total_quote_value, r.estimated_value) ELSE 0 END),0) as pipeline, COALESCE(SUM(CASE WHEN r.status='won' THEN COALESCE(r.total_quote_value, r.estimated_value) ELSE 0 END),0) as revenue FROM rfqs r WHERE r.company_id = ?`).bind(companyId).first<any>(),
  ]);

  const healthMap: Record<string, number> = {};
  let total = 0;
  for (const row of counts.results || []) { healthMap[row.health_status] = row.cnt; total += row.cnt; }

  return {
    total_customers: total,
    active_customers: healthMap['active'] || 0,
    cooling_customers: healthMap['cooling'] || 0,
    dormant_customers: healthMap['dormant'] || 0,
    at_risk_customers: healthMap['at_risk'] || 0,
    total_rfqs: rfqStats?.total || 0,
    won_rfqs: rfqStats?.won || 0,
    lost_rfqs: rfqStats?.lost || 0,
    pipeline_value: rfqStats?.pipeline || 0,
    potential_revenue: rfqStats?.revenue || 0,
  };
}

export async function getCustomerDetail(db: D1Database, companyId: string, customerId: string): Promise<CustomerDetail | null> {
  const yr = new Date().getFullYear();
  const row = await db.prepare(`
    SELECT c.*, 
      COUNT(r.id) as total_rfqs,
      SUM(CASE WHEN r.status NOT IN ('won','lost','cancelled','hold') THEN 1 ELSE 0 END) as open_rfqs,
      SUM(CASE WHEN o.outcome='won' THEN 1 ELSE 0 END) as won_rfqs,
      SUM(CASE WHEN o.outcome='lost' THEN 1 ELSE 0 END) as lost_rfqs,
      COALESCE(SUM(CASE WHEN r.status IN ('quote_sent','quote_submitted') OR (r.quote_submitted_at IS NOT NULL AND r.status NOT IN ('won','lost','archived','cancelled')) THEN COALESCE(r.total_quote_value, r.estimated_value) ELSE 0 END),0) as pipeline_value,
      COALESCE(SUM(CASE WHEN r.status='won' THEN COALESCE(r.total_quote_value, r.estimated_value) ELSE 0 END),0) as revenue_potential,
      COALESCE(AVG(COALESCE(r.total_quote_value, r.estimated_value)),0) as avg_rfq_value,
      COALESCE(AVG(CASE WHEN r.status NOT IN ('won','lost','cancelled') THEN ROUND(julianday('now') - julianday(r.rfq_received_date)) END),0) as avg_rfq_age,
      MAX(r.rfq_received_date) as last_rfq,
      SUM(CASE WHEN strftime('%Y',r.rfq_received_date)=? THEN 1 ELSE 0 END) as cur_yr,
      SUM(CASE WHEN strftime('%Y',r.rfq_received_date)=? THEN 1 ELSE 0 END) as prev_yr,
      COALESCE(AVG(CASE WHEN o.outcome IN ('won','lost') THEN julianday(o.outcome_date)-julianday(r.rfq_received_date) END),0) as avg_cycle
    FROM customers c
    LEFT JOIN rfqs r ON r.customer_id = c.id AND r.company_id = c.company_id
    LEFT JOIN rfq_outcomes o ON o.rfq_id = r.id
    WHERE c.id = ? AND c.company_id = ?
    GROUP BY c.id
  `).bind(String(yr), String(yr - 1), customerId, companyId).first<any>();

  if (!row) return null;

  const won = row.won_rfqs || 0;
  const lost = row.lost_rfqs || 0;
  const closed = won + lost;
  const daysSince = row.last_rfq ? Math.floor((Date.now() - new Date(row.last_rfq).getTime()) / 86400000) : 999;
  const prevYr = row.prev_yr || 0;
  const curYr = row.cur_yr || 0;

  return {
    id: row.id, customer_name: row.customer_name, customer_code: row.customer_code,
    customer_type: row.customer_type, industry: row.industry,
    health_status: row.health_status, health_score: row.health_score,
    total_rfqs: row.total_rfqs || 0, open_rfqs: row.open_rfqs || 0,
    won_rfqs: won, lost_rfqs: lost,
    win_rate: closed > 0 ? Math.round((won / closed) * 100) : 0,
    pipeline_value: row.pipeline_value, revenue_potential: row.revenue_potential,
    avg_rfq_value: Math.round(row.avg_rfq_value), avg_cycle_time: Math.round(row.avg_cycle),
    avg_rfq_age: Math.round(row.avg_rfq_age),
    last_rfq_date: row.last_rfq, days_since_last_rfq: daysSince,
    current_year_rfqs: curYr, prev_year_rfqs: prevYr,
    rfq_growth_pct: prevYr > 0 ? Math.round(((curYr - prevYr) / prevYr) * 100) : 0,
    pipeline_growth_pct: 0, // requires historical snapshot
    win_rate_trend: 0, // requires historical snapshot
  };
}

// ============================================================
// RANKINGS
// ============================================================

export async function getCustomerRankings(db: D1Database, companyId: string, by: 'rfq_count' | 'pipeline' | 'revenue' | 'win_rate' | 'growth', limit = 10): Promise<CustomerRanking[]> {
  const queries: Record<string, string> = {
    rfq_count: `SELECT c.id as customer_id, c.customer_name, COUNT(r.id) as value FROM customers c LEFT JOIN rfqs r ON r.customer_id = c.id WHERE c.company_id = ? AND c.status = 'active' GROUP BY c.id ORDER BY value DESC LIMIT ?`,
    pipeline: `SELECT c.id as customer_id, c.customer_name, COALESCE(SUM(CASE WHEN r.status IN ('quote_sent','quote_submitted') OR (r.quote_submitted_at IS NOT NULL AND r.status NOT IN ('won','lost','archived','cancelled')) THEN COALESCE(r.total_quote_value, r.estimated_value) ELSE 0 END),0) as value FROM customers c LEFT JOIN rfqs r ON r.customer_id = c.id WHERE c.company_id = ? AND c.status = 'active' GROUP BY c.id ORDER BY value DESC LIMIT ?`,
    revenue: `SELECT c.id as customer_id, c.customer_name, COALESCE(SUM(CASE WHEN r.status='won' THEN COALESCE(r.total_quote_value, r.estimated_value) ELSE 0 END),0) as value FROM customers c LEFT JOIN rfqs r ON r.customer_id = c.id WHERE c.company_id = ? AND c.status = 'active' GROUP BY c.id ORDER BY value DESC LIMIT ?`,
    win_rate: `SELECT c.id as customer_id, c.customer_name, CASE WHEN (SUM(CASE WHEN o.outcome='won' THEN 1 ELSE 0 END)+SUM(CASE WHEN o.outcome='lost' THEN 1 ELSE 0 END)) > 0 THEN ROUND(CAST(SUM(CASE WHEN o.outcome='won' THEN 1 ELSE 0 END) AS REAL)/(SUM(CASE WHEN o.outcome='won' THEN 1 ELSE 0 END)+SUM(CASE WHEN o.outcome='lost' THEN 1 ELSE 0 END))*100) ELSE 0 END as value FROM customers c LEFT JOIN rfqs r ON r.customer_id = c.id LEFT JOIN rfq_outcomes o ON o.rfq_id = r.id WHERE c.company_id = ? AND c.status = 'active' GROUP BY c.id HAVING COUNT(r.id) >= 3 ORDER BY value DESC LIMIT ?`,
    growth: `SELECT c.id as customer_id, c.customer_name, (SUM(CASE WHEN strftime('%Y',r.rfq_received_date)=? THEN 1 ELSE 0 END) - SUM(CASE WHEN strftime('%Y',r.rfq_received_date)=? THEN 1 ELSE 0 END)) as value FROM customers c LEFT JOIN rfqs r ON r.customer_id = c.id WHERE c.company_id = ? AND c.status = 'active' GROUP BY c.id ORDER BY value DESC LIMIT ?`,
  };

  if (by === 'growth') {
    const yr = new Date().getFullYear();
    const rows = await db.prepare(queries.growth).bind(String(yr), String(yr - 1), companyId, limit).all<CustomerRanking>();
    return rows.results || [];
  }

  const rows = await db.prepare(queries[by]).bind(companyId, limit).all<CustomerRanking>();
  return rows.results || [];
}

// ============================================================
// ALERTS
// ============================================================

export async function getCustomerAlerts(db: D1Database, companyId: string): Promise<CustomerAlert[]> {
  const alerts: CustomerAlert[] = [];

  const atRisk = await db.prepare(`SELECT id as customer_id, customer_name, days_since_last_rfq FROM customers WHERE company_id = ? AND status = 'active' AND days_since_last_rfq > 30 ORDER BY days_since_last_rfq DESC`).bind(companyId).all<any>();

  for (const c of atRisk.results || []) {
    if (c.days_since_last_rfq > 180) {
      alerts.push({ customer_id: c.customer_id, customer_name: c.customer_name, alert_type: 'at_risk', message: `No RFQ for ${c.days_since_last_rfq} days`, severity: 'critical' });
    } else if (c.days_since_last_rfq > 90) {
      alerts.push({ customer_id: c.customer_id, customer_name: c.customer_name, alert_type: 'dormant', message: `No RFQ for ${c.days_since_last_rfq} days`, severity: 'critical' });
    } else if (c.days_since_last_rfq > 60) {
      alerts.push({ customer_id: c.customer_id, customer_name: c.customer_name, alert_type: 'cooling', message: `No RFQ for ${c.days_since_last_rfq} days`, severity: 'warning' });
    } else if (c.days_since_last_rfq > 30) {
      alerts.push({ customer_id: c.customer_id, customer_name: c.customer_name, alert_type: 'no_rfq_30', message: `No RFQ for ${c.days_since_last_rfq} days`, severity: 'warning' });
    }
  }

  return alerts;
}

// ============================================================
// HEALTH CRON (update all customer health statuses)
// ============================================================

export async function updateCustomerHealth(db: D1Database, companyId: string): Promise<number> {
  const customers = await db.prepare(`
    SELECT c.id, MAX(r.rfq_received_date) as last_rfq,
      COUNT(r.id) as total_rfqs,
      SUM(CASE WHEN o.outcome='won' THEN 1 ELSE 0 END) as won,
      SUM(CASE WHEN o.outcome='lost' THEN 1 ELSE 0 END) as lost,
      COALESCE(SUM(CASE WHEN r.status IN ('quote_sent','quote_submitted') OR (r.quote_submitted_at IS NOT NULL AND r.status NOT IN ('won','lost','archived','cancelled')) THEN COALESCE(r.total_quote_value, r.estimated_value) ELSE 0 END),0) as pipeline,
      SUM(CASE WHEN strftime('%Y',r.rfq_received_date)=? THEN 1 ELSE 0 END) as cur_yr,
      SUM(CASE WHEN strftime('%Y',r.rfq_received_date)=? THEN 1 ELSE 0 END) as prev_yr
    FROM customers c
    LEFT JOIN rfqs r ON r.customer_id = c.id
    LEFT JOIN rfq_outcomes o ON o.rfq_id = r.id
    WHERE c.company_id = ? AND c.status = 'active'
    GROUP BY c.id
  `).bind(String(new Date().getFullYear()), String(new Date().getFullYear() - 1), companyId).all<any>();

  let updated = 0;
  for (const c of customers.results || []) {
    const daysSince = c.last_rfq ? Math.floor((Date.now() - new Date(c.last_rfq).getTime()) / 86400000) : 999;
    const health = calculateHealthStatus(daysSince);
    const closed = (c.won || 0) + (c.lost || 0);
    const winRate = closed > 0 ? (c.won / closed) * 100 : 0;
    const prevYr = c.prev_yr || 0;
    const growth = prevYr > 0 ? ((c.cur_yr - prevYr) / prevYr) * 100 : 0;
    const rfqsPerYear = c.total_rfqs || 0; // simplified

    const score = calculateHealthScore({
      daysSinceLastRfq: daysSince, rfqFrequency: rfqsPerYear, winRate, pipelineValue: c.pipeline, businessGrowth: growth,
    });

    await db.prepare(`UPDATE customers SET health_status = ?, health_score = ?, last_rfq_date = ?, days_since_last_rfq = ?, updated_at = datetime('now') WHERE id = ?`)
      .bind(health, score, c.last_rfq || null, daysSince, c.id).run();
    updated++;
  }
  return updated;
}
