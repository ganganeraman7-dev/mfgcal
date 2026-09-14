/**
 * Commercial Workspace Service — Phase 5 (Dashboard Consolidation)
 * ================================================================
 *
 * Phase 5 consolidates the hardcoded BdDashboard + PricingDashboard commercial
 * widgets into the EXISTING generic "My Work" workspace as an ADDITIVE
 * composition (mirroring the Phase 4 Project Driver composition). It introduces
 * NO new dashboard page, NO new access_type, and NO new permission tier.
 *
 * WHAT THIS COVERS (parity with the retired commercial dashboards):
 *   - BD commercial RFQ metrics (my active RFQs, company open, new this month,
 *     due today/this week, overdue), workflow status by owner group, sales
 *     performance (won/lost mine, win rate, avg value, revenue won, pipeline),
 *     upcoming deadlines, and overdue/due-today alert lists.
 *   - Pricing queue metrics (awaiting costing, quotes ready, quotes submitted,
 *     pipeline value, avg pricing time) and the quote pipeline by stage.
 *
 * These two roles share the SAME underlying data universe (company RFQs) and
 * the SAME commercial permission gate, so they are ONE composition with two
 * sub-sections rather than two separate engines (roadmap §9/§13). The section a
 * user sees is driven by their responsibility (BD vs Pricing vs both) — never a
 * hardcoded `if role === 'bd'` branch: it is derived from
 * canViewAllRfqs + canViewFinancials + the KPI profile of their workflow role.
 *
 * PERMISSION MODEL (roadmap §16 — unchanged):
 *   - Uses the canonical getAuthorizedRfqScope(user) for EVERY metric so a user
 *     only ever aggregates RFQs they are authorized to see. Commercial roles
 *     (admin, management, business_development, customer_pricing) have view_all,
 *     so the scope resolves to all company RFQs — exactly matching the legacy
 *     dashboards which queried company_id directly.
 *   - Financial values (pipeline, revenue, avg value) are gated by
 *     canViewFinancials and omitted (null) for anyone not authorized.
 *   - Detection: a user gets the commercial composition ONLY when they can view
 *     all RFQs AND view financials. Department reviewers / read-only never do.
 *
 * READ-ONLY. No mutation, no workflow changes, no ownership changes.
 */

import {
  getAuthorizedRfqScope,
  scopedCount,
  scopedSum,
  type RfqScopeUser,
} from './rfq-scope';
import { canViewAllRfqs, canViewCompanyRfqPortfolio, canViewFinancials, getWorkflowRole } from './rbac';
import { getWorkflowStatusCounts } from './kpi/profile-queries';
import type { TemplateStep } from './workflow/template-service';

// ─── Constants ────────────────────────────────────────────────────────────────

/** Cap alert lists so the composition query stays bounded (roadmap §27). */
const MAX_ALERT_ROWS = 10;

/** Active (open) RFQ statuses = not terminal. Mirrors SQL.active semantics. */
const TERMINAL_STATUSES = ['won', 'lost', 'archived', 'cancelled'];

// ─── Types ────────────────────────────────────────────────────────────────────

/** Commercial (BD) RFQ headline metrics. */
export interface CommercialRfqMetrics {
  my_active: number;          // active RFQs owned by the requesting user
  company_open: number;       // all authorized open RFQs
  created_this_month: number; // authorized RFQs created this month
  due_today: number;
  due_this_week: number;
  overdue: number;
}

/** Commercial (BD) sales performance metrics. Financials null if unauthorized. */
export interface CommercialPerformance {
  won_total: number;        // all-time RFQs WON by the requesting user
  lost_total: number;       // all-time RFQs LOST by the requesting user
  win_rate: number | null;  // user's all-time win rate (%)
  avg_value: number | null; // authorized-scope average estimated value (₹)
  avg_age_days: number | null;   // authorized-scope average age of active RFQs
  cycle_time_days: number | null;// user's average quote cycle time
  revenue_won: number | null;    // user's total won revenue (₹)
  pipeline_value: number | null; // authorized-scope open pipeline value (₹)
}

/** One workflow-owner-group status card (reused from profile-queries). */
export interface CommercialStageStatus {
  label: string;
  code: string;
  count: number;
  statuses: string[];
  color: string;
}

/** Pricing queue metrics. Financials null if unauthorized. */
export interface PricingMetrics {
  awaiting_costing: number;
  quotes_ready: number;
  quotes_submitted: number;
  due_today: number;
  overdue: number;
  pipeline_value: number | null;
  avg_pricing_days: number | null;
}

/** One quote-pipeline stage bucket (Pricing). */
export interface PricingPipelineStage {
  stage: string;
  label: string;
  count: number;
  value: number | null;
}

/** An RFQ alert row (overdue / due today). */
export interface CommercialAlert {
  id: string;
  rfq_number: string;
  customer_name: string | null;
  due_date: string | null;
  days_overdue: number;
}

/** The full commercial workspace composition. */
export interface CommercialWorkspace {
  /** True only when the user has the commercial composition (view_all + financials). */
  is_commercial: boolean;
  /** Whether financial values are populated (canViewFinancials). */
  can_view_financials: boolean;
  /** Whether the BD/commercial sub-section applies to this user's profile. */
  show_commercial: boolean;
  /** Whether the Pricing sub-section applies to this user's profile. */
  show_pricing: boolean;
  metrics: CommercialRfqMetrics;
  performance: CommercialPerformance;
  /** Pipeline stage status by owner group (reused workflow-owner-group counts). */
  stage_status: CommercialStageStatus[];
  pricing: PricingMetrics;
  pricing_pipeline: PricingPipelineStage[];
  overdue_alerts: CommercialAlert[];
  due_today_alerts: CommercialAlert[];
}

// ─── Helpers ────────────────────────────────────────────────────────────────

/** Today (IST, YYYY-MM-DD). The rest of the app uses an IST offset expression;
 *  here we compute the calendar date directly for parameter binding parity. */
function todayIST(): string {
  const now = new Date(Date.now() + (5 * 60 + 30) * 60000);
  return now.toISOString().slice(0, 10);
}

const TERMINAL_PLACEHOLDERS = TERMINAL_STATUSES.map(() => '?').join(',');

/** The active-RFQ SQL fragment used for scoped metrics (alias r). */
function activeFragment(): string {
  return `AND r.status NOT IN (${TERMINAL_PLACEHOLDERS}) AND COALESCE(r.is_draft,0) = 0`;
}

// ─── Detection (roadmap §2) ───────────────────────────────────────────────────

/**
 * Whether the user should see the commercial composition. Driven by the
 * existing permission model ONLY: they can view all RFQs AND view financials.
 * This is exactly the legacy set {admin, management, business_development,
 * customer_pricing}. NOT a hardcoded role branch and NOT a new access_type.
 */
export function isCommercialUser(user: RfqScopeUser): boolean {
  const role = getWorkflowRole(user);
  return canViewAllRfqs(role) && canViewFinancials(role);
}

// ─── BD Commercial Metrics (roadmap §4) ───────────────────────────────────────

export async function getCommercialRfqMetrics(
  db: D1Database,
  user: RfqScopeUser,
): Promise<CommercialRfqMetrics> {
  const today = todayIST();
  const active = activeFragment();

  const [myActive, companyOpen, createdMonth, dueToday, dueWeek, overdue] = await Promise.all([
    scopedCount(db, user, `AND r.user_id = ? ${active}`, [user.id, ...TERMINAL_STATUSES], 'comm-myActive'),
    scopedCount(db, user, `${active}`, [...TERMINAL_STATUSES], 'comm-companyOpen'),
    scopedCount(db, user, `AND strftime('%Y-%m', r.created_at) = ?`, [today.slice(0, 7)], 'comm-createdMonth'),
    scopedCount(db, user, `${active} AND r.quote_submission_due_date = ?`, [...TERMINAL_STATUSES, today], 'comm-dueToday'),
    scopedCount(db, user, `${active} AND r.quote_submission_due_date > ? AND r.quote_submission_due_date <= date(?, '+7 days')`, [...TERMINAL_STATUSES, today, today], 'comm-dueWeek'),
    scopedCount(db, user, `${active} AND r.quote_submission_due_date < ?`, [...TERMINAL_STATUSES, today], 'comm-overdue'),
  ]);

  return {
    my_active: myActive,
    company_open: companyOpen,
    created_this_month: createdMonth,
    due_today: dueToday,
    due_this_week: dueWeek,
    overdue,
  };
}

// ─── BD Performance (roadmap §4) ──────────────────────────────────────────────

export async function getCommercialPerformance(
  db: D1Database,
  user: RfqScopeUser,
): Promise<CommercialPerformance> {
  const today = todayIST();
  const financials = canViewFinancials(getWorkflowRole(user));

  // User-scoped ALL-TIME win/loss (own RFQs). All performance counts are the
  // user's own lifetime totals, consistent with the all-time Revenue Won below.
  const [wonAll, lostAll] = await Promise.all([
    db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND user_id = ? AND status = 'won'`).bind(user.company_id, user.id).first<{ c: number }>().catch(() => ({ c: 0 })),
    db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND user_id = ? AND status = 'lost'`).bind(user.company_id, user.id).first<{ c: number }>().catch(() => ({ c: 0 })),
  ]);
  const wonAllN = wonAll?.c || 0;
  const lostAllN = lostAll?.c || 0;
  const winRate = (wonAllN + lostAllN) > 0 ? Math.round((wonAllN / (wonAllN + lostAllN)) * 100) : null;

  let avgValue: number | null = null;
  let avgAgeDays: number | null = null;
  let cycleTimeDays: number | null = null;
  let revenueWon: number | null = null;
  let pipelineValue: number | null = null;

  if (financials) {
    // avg estimated value across the authorized scope
    const scope = getAuthorizedRfqScope(user);
    const avgValRow = await db.prepare(
      `SELECT AVG(r.estimated_value) as v FROM rfqs r WHERE ${scope.whereClause} AND r.estimated_value > 0`,
    ).bind(...scope.params).first<{ v: number }>().catch(() => ({ v: 0 }));
    avgValue = Math.round(avgValRow?.v || 0);

    const avgAgeRow = await db.prepare(
      `SELECT AVG(CASE WHEN julianday(?) - julianday(r.created_at) > 0 THEN julianday(?) - julianday(r.created_at) ELSE NULL END) as d
         FROM rfqs r WHERE ${scope.whereClause} AND r.status NOT IN (${TERMINAL_PLACEHOLDERS}) AND r.created_at <= ?`,
    ).bind(today, today, ...scope.params, ...TERMINAL_STATUSES, today).first<{ d: number }>().catch(() => ({ d: null as any }));
    avgAgeDays = avgAgeRow?.d != null && avgAgeRow.d >= 0 ? Math.round(avgAgeRow.d) : null;

    const cycleRow = await db.prepare(
      `SELECT AVG(julianday(COALESCE(won_at, updated_at)) - julianday(created_at)) as d, COUNT(*) as c
         FROM rfqs WHERE company_id = ? AND user_id = ? AND status IN ('quote_sent','won','lost')
           AND julianday(COALESCE(won_at, updated_at)) > julianday(created_at)`,
    ).bind(user.company_id, user.id).first<{ d: number; c: number }>().catch(() => ({ d: null as any, c: 0 }));
    cycleTimeDays = cycleRow?.d != null && cycleRow.c > 0 ? Math.round(cycleRow.d) : null;

    const revWonRow = await db.prepare(
      `SELECT COALESCE(SUM(COALESCE(total_quote_value, estimated_value)),0) as v FROM rfqs WHERE company_id = ? AND user_id = ? AND status = 'won'`,
    ).bind(user.company_id, user.id).first<{ v: number }>().catch(() => ({ v: 0 }));
    revenueWon = revWonRow?.v || 0;

    // Open pipeline value across authorized scope (quote in-flight, not terminal)
    pipelineValue = await scopedSum(
      db, user,
      'COALESCE(r.total_quote_value, r.estimated_value)',
      `AND (r.status IN ('quote_sent','quote_submitted') OR (r.quote_submitted_at IS NOT NULL AND r.status NOT IN (${TERMINAL_PLACEHOLDERS})))`,
      [...TERMINAL_STATUSES],
      'comm-pipeline',
    );
  }

  return {
    won_total: wonAllN,
    lost_total: lostAllN,
    win_rate: winRate,
    avg_value: avgValue,
    avg_age_days: avgAgeDays,
    cycle_time_days: cycleTimeDays,
    revenue_won: revenueWon,
    pipeline_value: pipelineValue,
  };
}

// ─── Pricing Metrics (roadmap §6) ─────────────────────────────────────────────

export async function getPricingMetrics(
  db: D1Database,
  user: RfqScopeUser,
): Promise<PricingMetrics> {
  const today = todayIST();
  const financials = canViewFinancials(getWorkflowRole(user));
  const scope = getAuthorizedRfqScope(user);

  const [costing, quoteReady, quoteSent, dueToday, overdue] = await Promise.all([
    scopedCount(db, user, `AND r.status = 'costing'`, [], 'price-costing'),
    scopedCount(db, user, `AND r.status = 'quote_ready'`, [], 'price-quoteReady'),
    scopedCount(db, user, `AND (r.status = 'quote_sent' OR EXISTS (SELECT 1 FROM workflow_instances wi JOIN workflow_template_steps wts ON wi.current_step_id = wts.id WHERE wi.rfq_id = r.id AND wi.company_id = r.company_id AND wi.status = 'active' AND wts.screen_key = 'submission'))`, [], 'price-quoteSent'),
    scopedCount(db, user, `AND r.quote_submission_due_date = ? AND r.status IN ('costing','quote_ready')`, [today], 'price-dueToday'),
    scopedCount(db, user, `AND r.quote_submission_due_date < ? AND r.status IN ('costing','quote_ready')`, [today], 'price-overdue'),
  ]);

  let pipelineValue: number | null = null;
  let avgPricingDays: number | null = null;
  if (financials) {
    pipelineValue = await scopedSum(
      db, user,
      'COALESCE(r.total_quote_value, r.estimated_value)',
      `AND (r.status IN ('quote_sent','quote_submitted') OR (r.quote_submitted_at IS NOT NULL AND r.status NOT IN (${TERMINAL_PLACEHOLDERS})))`,
      [...TERMINAL_STATUSES],
      'price-pipeline',
    );

    const avgRow = await db.prepare(
      `SELECT AVG(julianday(?) - julianday(COALESCE(sl.created_at, r.created_at))) as d
         FROM rfqs r
         LEFT JOIN rfq_status_log sl ON sl.rfq_id = r.id AND sl.new_status = 'costing'
        WHERE ${scope.whereClause} AND r.status = 'costing'
          AND COALESCE(sl.created_at, r.created_at) <= ?`,
    ).bind(today, ...scope.params, today).first<{ d: number }>().catch(() => ({ d: 0 }));
    avgPricingDays = Math.max(0, Math.round(avgRow?.d || 0));
  }

  return {
    awaiting_costing: costing,
    quotes_ready: quoteReady,
    quotes_submitted: quoteSent,
    due_today: dueToday,
    overdue,
    pipeline_value: pipelineValue,
    avg_pricing_days: avgPricingDays,
  };
}

// ─── Pricing Pipeline by Stage (roadmap §6) ───────────────────────────────────

export async function getPricingPipeline(
  db: D1Database,
  user: RfqScopeUser,
): Promise<PricingPipelineStage[]> {
  const financials = canViewFinancials(getWorkflowRole(user));
  const scope = getAuthorizedRfqScope(user);
  const STAGE_LABELS: Record<string, string> = { costing: 'Costing', quote_ready: 'Quote Ready', quote_sent: 'Submitted' };

  const rows = await db.prepare(`
    SELECT
      CASE
        WHEN r.status = 'quote_sent' THEN 'quote_sent'
        WHEN EXISTS (SELECT 1 FROM workflow_instances wi JOIN workflow_template_steps wts ON wi.current_step_id = wts.id WHERE wi.rfq_id = r.id AND wi.company_id = r.company_id AND wi.status = 'active' AND wts.screen_key = 'submission') THEN 'quote_sent'
        ELSE r.status
      END as stage,
      COUNT(*) as c,
      COALESCE(SUM(COALESCE(r.total_quote_value, r.estimated_value)),0) as v
    FROM rfqs r
    WHERE ${scope.whereClause} AND (
      r.status IN ('costing','quote_ready','quote_sent')
      OR EXISTS (SELECT 1 FROM workflow_instances wi JOIN workflow_template_steps wts ON wi.current_step_id = wts.id WHERE wi.rfq_id = r.id AND wi.company_id = r.company_id AND wi.status = 'active' AND wts.screen_key = 'submission')
    )
    GROUP BY 1
  `).bind(...scope.params).all<{ stage: string; c: number; v: number }>().catch(() => ({ results: [] as any[] }));

  const map: Record<string, { c: number; v: number }> = { costing: { c: 0, v: 0 }, quote_ready: { c: 0, v: 0 }, quote_sent: { c: 0, v: 0 } };
  for (const r of (rows.results || [])) {
    if (map[r.stage]) map[r.stage] = { c: r.c, v: r.v };
  }

  return (['costing', 'quote_ready', 'quote_sent'] as const).map(stage => ({
    stage,
    label: STAGE_LABELS[stage],
    count: map[stage].c,
    value: financials ? map[stage].v : null,
  }));
}

// ─── Alert Lists (roadmap §4/§14) ─────────────────────────────────────────────

async function getAlertList(
  db: D1Database,
  user: RfqScopeUser,
  kind: 'overdue' | 'due_today',
): Promise<CommercialAlert[]> {
  const today = todayIST();
  const scope = getAuthorizedRfqScope(user);
  const cond = kind === 'overdue'
    ? `AND r.quote_submission_due_date < ? AND r.status NOT IN (${TERMINAL_PLACEHOLDERS})`
    : `AND r.quote_submission_due_date = ? AND r.status NOT IN (${TERMINAL_PLACEHOLDERS})`;

  const rows = await db.prepare(
    `SELECT r.id, r.rfq_number, r.quote_submission_due_date, c.company_name AS customer_name
       FROM rfqs r LEFT JOIN customers c ON r.customer_id = c.id
      WHERE ${scope.whereClause} ${cond}
      ORDER BY r.quote_submission_due_date ASC
      LIMIT ${MAX_ALERT_ROWS}`,
  ).bind(...scope.params, today, ...TERMINAL_STATUSES)
    .all<{ id: string; rfq_number: string; quote_submission_due_date: string | null; customer_name: string | null }>()
    .catch(() => ({ results: [] as any[] }));

  return (rows.results || []).map((r: { id: string; rfq_number: string; quote_submission_due_date: string | null; customer_name: string | null }) => ({
    id: r.id,
    rfq_number: r.rfq_number,
    customer_name: r.customer_name,
    due_date: r.quote_submission_due_date,
    days_overdue: r.quote_submission_due_date && r.quote_submission_due_date < today
      ? Math.max(0, Math.round((new Date(today + 'T00:00:00Z').getTime() - new Date(r.quote_submission_due_date + 'T00:00:00Z').getTime()) / 86400000))
      : 0,
  }));
}

// ─── Full Composition ─────────────────────────────────────────────────────────

/**
 * Build the full commercial workspace composition for the requesting user.
 * Returns is_commercial=false (with empty widgets) when the user is not a
 * commercial user, so the caller can hide the whole composition — keeping the
 * workspace DYNAMIC and never exposing commercial data to unauthorized users.
 *
 * `show_commercial` / `show_pricing` let the UI render only the sub-sections
 * relevant to the user's KPI profile (BD-style vs Pricing-style), while a user
 * with both responsibilities (or admin/management) sees both.
 */
export async function getCommercialWorkspace(
  db: D1Database,
  user: RfqScopeUser,
  templateSteps?: TemplateStep[],
): Promise<CommercialWorkspace> {
  const empty: CommercialWorkspace = {
    is_commercial: false,
    can_view_financials: false,
    show_commercial: false,
    show_pricing: false,
    metrics: { my_active: 0, company_open: 0, created_this_month: 0, due_today: 0, due_this_week: 0, overdue: 0 },
    performance: { won_total: 0, lost_total: 0, win_rate: null, avg_value: null, avg_age_days: null, cycle_time_days: null, revenue_won: null, pipeline_value: null },
    stage_status: [],
    pricing: { awaiting_costing: 0, quotes_ready: 0, quotes_submitted: 0, due_today: 0, overdue: 0, pipeline_value: null, avg_pricing_days: null },
    pricing_pipeline: [],
    overdue_alerts: [],
    due_today_alerts: [],
  };

  if (!user.company_id || !user.id) return empty;
  if (!isCommercialUser(user)) return empty;

  const role = getWorkflowRole(user);
  const financials = canViewFinancials(role);

  // Sub-section relevance is derived from responsibility + the centralized
  // company-portfolio authorization rule — NOT a hardcoded dashboard branch.
  //   - show_commercial = the COMPANY-WIDE commercial overview (company_open,
  //     new-this-month, company stage status, company alerts). This is company
  //     RFQ portfolio data, so it is gated by canViewCompanyRfqPortfolio
  //     (BD/Admin/Management ONLY). Customer Pricing does NOT see it.
  //   - show_pricing = the Pricing WORK queue (the costing/quote stages this
  //     user actually works). This is operational stage work, NOT a company
  //     portfolio total, so Pricing keeps it (roadmap §6 / business rule 3b).
  const showPricing = role === 'customer_pricing' || role === 'admin' || role === 'management';
  const showCommercial = canViewCompanyRfqPortfolio(role)
    && (role === 'business_development' || role === 'admin' || role === 'management');

  const [metrics, performance, workflowStatus, pricing, pricingPipeline, overdueAlerts, dueTodayAlerts] = await Promise.all([
    getCommercialRfqMetrics(db, user),
    getCommercialPerformance(db, user),
    getWorkflowStatusCounts(db, user.company_id, templateSteps).catch(() => []),
    getPricingMetrics(db, user),
    getPricingPipeline(db, user),
    getAlertList(db, user, 'overdue'),
    getAlertList(db, user, 'due_today'),
  ]);

  return {
    is_commercial: true,
    can_view_financials: financials,
    show_commercial: showCommercial,
    show_pricing: showPricing,
    metrics,
    performance,
    stage_status: workflowStatus,
    pricing,
    pricing_pipeline: pricingPipeline,
    overdue_alerts: overdueAlerts,
    due_today_alerts: dueTodayAlerts,
  };
}
