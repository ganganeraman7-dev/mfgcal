/**
 * MfgCal Analytics Engine — Types & KPI Definitions v1.0
 */

// ============================================================
// DASHBOARD ROLES
// ============================================================

export type DashboardRole = 'business_development' | 'product_development' | 'manufacturing_engineering' | 'tool_engineering' | 'material' | 'sourcing' | 'customer_pricing' | 'management' | 'admin';

// ============================================================
// TIME FILTERS
// ============================================================

export interface AnalyticsFilters {
  company_id: string;
  date_from?: string;
  date_to?: string;
  year?: number;
  month?: number;
  quarter?: number;
  customer_id?: string;
  industry?: string;
  product_type?: string;
  department_id?: string;
  user_id?: string;
  status?: string;
  priority?: string;
}

// ============================================================
// MANAGEMENT KPI STRIP (12 KPIs)
// ============================================================

export interface ManagementKpis {
  total_rfqs: number;
  open_rfqs: number;
  won_this_year: number;
  lost_this_year: number;
  win_rate_pct: number;
  pipeline_value: number;
  revenue_potential: number;
  avg_rfq_age: number;
  avg_cycle_time: number;
  overdue_rfqs: number;
  revision_pending: number;
  critical_rfqs: number;
}

// ============================================================
// AGEING BUCKETS
// ============================================================

export interface AgeingBucket {
  label: string;
  min_days: number;
  max_days: number | null;
  count: number;
  value: number;
  percentage: number;
}

export const AGEING_BUCKETS = [
  { label: '0-7 Days', min: 0, max: 7 },
  { label: '8-14 Days', min: 8, max: 14 },
  { label: '15-30 Days', min: 15, max: 30 },
  { label: '31-60 Days', min: 31, max: 60 },
  { label: '60+ Days', min: 61, max: null },
] as const;

// ============================================================
// CUSTOMER HEALTH
// ============================================================

export type CustomerHealth = 'active' | 'cooling' | 'dormant' | 'at_risk';

export interface CustomerIntelligence {
  customer_id: string;
  customer_name: string;
  total_rfqs: number;
  open_rfqs: number;
  won_rfqs: number;
  lost_rfqs: number;
  win_rate: number;
  pipeline_value: number;
  revenue_potential: number;
  avg_rfq_value: number;
  avg_rfq_age: number;
  last_rfq_date: string | null;
  days_since_last_rfq: number;
  health_status: CustomerHealth;
  current_year_rfqs: number;
  previous_year_rfqs: number;
  growth_pct: number;
}

// ============================================================
// DEPARTMENT PERFORMANCE
// ============================================================

export interface DeptPerformance {
  department_id: string;
  department_name: string;
  department_code: string;
  assigned_rfqs: number;
  completed_rfqs: number;
  pending_rfqs: number;
  overdue_rfqs: number;
  avg_completion_days: number;
  avg_delay_days: number;
  clarifications_raised: number;
  rejections_raised: number;
  revisions_handled: number;
  sla_met_pct: number;
  sla_breached_pct: number;
}

// ============================================================
// USER PERFORMANCE
// ============================================================

export interface UserPerformance {
  user_id: string;
  user_name: string;
  department: string;
  assigned_rfqs: number;
  completed_rfqs: number;
  overdue_rfqs: number;
  avg_completion_days: number;
  avg_delay_days: number;
  win_contribution: number;
}

// ============================================================
// WIN/LOSS ANALYSIS
// ============================================================

export interface WinLossAnalysis {
  won_count: number;
  lost_count: number;
  win_pct: number;
  loss_pct: number;
  by_customer: { name: string; won: number; lost: number; rate: number }[];
  by_industry: { name: string; won: number; lost: number; rate: number }[];
  by_product_type: { name: string; won: number; lost: number; rate: number }[];
  by_owner: { name: string; won: number; lost: number; rate: number }[];
  loss_reasons: { reason: string; count: number; pct: number }[];
}

// ============================================================
// PIPELINE BREAKDOWN
// ============================================================

export interface PipelineBreakdown {
  by_status: { status: string; count: number; value: number }[];
  by_department: { department: string; count: number }[];
  by_industry: { industry: string; count: number; value: number }[];
  by_product_type: { product_type: string; count: number; value: number }[];
  by_customer: { customer: string; count: number; value: number }[];
  by_priority: { priority: string; count: number }[];
}

// ============================================================
// CYCLE TIME
// ============================================================

export interface CycleTimeAnalytics {
  avg_days: number;
  fastest_days: number;
  slowest_days: number;
  by_industry: { industry: string; avg_days: number }[];
  by_product_type: { product_type: string; avg_days: number }[];
  by_customer: { customer: string; avg_days: number }[];
}

// ============================================================
// MONTHLY TRENDS
// ============================================================

export interface MonthlyTrend {
  month: string;
  rfqs_received: number;
  rfqs_won: number;
  rfqs_lost: number;
  pipeline_value: number;
  revenue: number;
}

// ============================================================
// YEAR COMPARISON
// ============================================================

export interface YearComparison {
  year_a: number;
  year_b: number;
  metrics: {
    label: string;
    year_a_value: number;
    year_b_value: number;
    growth_pct: number;
  }[];
}

// ============================================================
// REVISION / CLARIFICATION / REJECTION ANALYTICS
// ============================================================

export interface RevisionAnalytics {
  total_revisions: number;
  avg_per_rfq: number;
  by_customer: { name: string; count: number }[];
  by_industry: { name: string; count: number }[];
  most_revised: { rfq_number: string; count: number }[];
}

export interface ClarificationAnalytics {
  total: number;
  by_department: { name: string; count: number }[];
  avg_resolution_days: number;
  most_requests: { rfq_number: string; count: number }[];
}

export interface RejectionAnalytics {
  total: number;
  by_department: { name: string; count: number }[];
  by_reason: { reason: string; count: number; pct: number }[];
  by_customer: { name: string; count: number }[];
}

// ============================================================
// PRICING ANALYTICS
// ============================================================

export interface PricingAnalytics {
  pipeline_value: number;
  won_value: number;
  lost_value: number;
  avg_rfq_value: number;
  avg_customer_value: number;
  potential_revenue: number;
}

// ============================================================
// WORKLOAD
// ============================================================

export interface WorkloadItem {
  id: string;
  name: string;
  department: string;
  open_tasks: number;
  pending_tasks: number;
  overdue_tasks: number;
}

// ============================================================
// CRITICAL MONITOR
// ============================================================

export interface CriticalRfq {
  rfq_id: string;
  rfq_number: string;
  customer: string;
  priority: string;
  overdue_days: number;
  status: string;
  owner: string;
}

// ============================================================
// LOSS REASONS
// ============================================================

export const LOSS_REASONS = [
  'price_too_high',
  'technical_limitation',
  'capacity_constraint',
  'supplier_issue',
  'customer_cancellation',
  'competition',
  'unknown',
  'other',
] as const;

export type LossReason = typeof LOSS_REASONS[number];
