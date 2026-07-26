/**
 * Shared RFQ filter and metrics logic.
 * All date comparisons use IST (UTC+5:30) date-only strings (YYYY-MM-DD).
 *
 * STATUS filters (new, reviewing, costing, etc.) and DATE filters (overdue, due this week)
 * are independent axes. An RFQ can match both a status filter AND a date filter simultaneously.
 *
 * NOTE: Uses quote_submission_due_date as the primary deadline field.
 */

import { formatCompactCurrency } from './currency';

export interface RfqRow {
  status: string;
  quote_submission_due_date: string | null;
  estimated_value: number | null;
  currency_code: string | null;
}

const CLOSED_STATUSES = ['won', 'lost', 'archived', 'cancelled'] as const;

/**
 * Statuses that count toward commercial Pipeline Value.
 * An RFQ is a commercial opportunity ONLY after the quotation has been
 * submitted to the customer. Internal stages (engineering review, costing,
 * quotation preparation) contribute ₹0 to the pipeline.
 *
 * 'quote_sent' is the deployed DB status; 'quote_submitted' is the
 * workflow-engine alias — both are accepted for safety.
 */
export const QUOTED_STATUSES = ['quote_sent', 'quote_submitted'] as const;

/** True when the RFQ has been quoted to the customer and is awaiting a decision. */
export function isQuoted(r: { status: string }): boolean {
  return (QUOTED_STATUSES as readonly string[]).includes(r.status);
}

/**
 * Stages BEFORE a quotation has been issued to the customer. While an RFQ is in
 * any of these stages it has no official commercial value yet, so the Value
 * column in lists/queues must display "—" instead of an estimate.
 */
export const PRE_QUOTE_STATUSES = [
  'new', 'rfq_received',
  'reviewing', 'rfq_preparation',
  'parallel_review', 'department_reviews',
  'consolidation', 'development_consolidation',
  'costing', 'pricing_review',
  'management_review',
  'quote_ready',
] as const;

/**
 * True once a quotation has officially been issued (status is quote_sent or
 * later, including won/lost/cancelled/archived). Used to decide whether the
 * Value column shows a commercial figure.
 */
export function isQuoteIssued(status: string): boolean {
  return !(PRE_QUOTE_STATUSES as readonly string[]).includes(status);
}

// ============================================================
// GLOBAL BUSINESS RULE — RFQ VALUE VISIBILITY (single source of truth)
// ============================================================
//
// RFQ Value (estimated_value) must remain HIDDEN — every surface shows the
// placeholder "—" — until Customer Pricing has finalized the quotation and the
// RFQ has reached the "Quote Ready" stage (or any later stage). Before Quote
// Ready the quotation is not finalized, so NO user may see the value on ANY
// surface: dashboards, My Queue, Workflow Monitor, Pipeline, RFQ Detail, search
// results, reports, analytics, customer history — including future pages.
//
// This is the ONE place the rule is defined. Components MUST call
// isRfqValueVisible() / formatRfqValue() instead of re-implementing the check,
// so the whole application follows the same rule automatically.
//
// NOTE: This is intentionally distinct from isQuoted()/isQuoteIssued(), which
// govern the COMMERCIAL PIPELINE aggregate (quote_sent and later). Value
// *display* becomes visible one stage earlier — the moment the quote is Ready.

/**
 * Pipeline stages (canonical + legacy aliases) at or after "Quote Ready" — the
 * point at which Customer Pricing has finalized the quotation. Only RFQs in one
 * of these stages may reveal their value.
 */
export const VALUE_VISIBLE_STATUSES = [
  'quote_ready', 'quote_preparation',   // Quote Ready (canonical + legacy alias)
  'quote_sent', 'quote_submitted',      // Quote submitted to the customer
  'won',                                 // Order won (quote was issued)
  'lost',                                // Order lost (quote was issued)
  'cancelled',                           // Cancelled after quote submission
  'archived',                            // Archived history (quote was issued)
] as const;

/**
 * GLOBAL RULE: true once the RFQ has reached Quote Ready (or later), i.e.
 * pricing is finalized and the value may be displayed. Returns false for every
 * earlier stage so the surface shows "—".
 *
 * Supports BOTH legacy statuses (quote_ready, quote_sent, won, lost) AND
 * dynamic workflow statuses (department slugs like 'business_development' that
 * correspond to post-quote stages). Dynamic statuses are recognized by NOT being
 * in the PRE_QUOTE_STATUSES list — any unknown/dynamic status is considered
 * "possibly post-quote" and the value will display if present (formatRfqValue
 * also checks value > 0 before rendering).
 *
 * @param hasQuoteSubmitted - Optional: if true, forces visibility regardless of status.
 *   This is the definitive signal that a quote has been submitted to the customer.
 *   Pass `!!rfq.quote_submitted_at` when available.
 */
export function isRfqValueVisible(status: string | null | undefined, hasQuoteSubmitted?: boolean): boolean {
  // If quote_submitted_at exists, the quotation is definitively submitted
  if (hasQuoteSubmitted) return true;
  if (!status) return false;
  // Explicitly listed post-quote statuses: always visible
  if ((VALUE_VISIBLE_STATUSES as readonly string[]).includes(status)) return true;
  // Known pre-quote statuses: always hidden
  if ((PRE_QUOTE_STATUSES as readonly string[]).includes(status)) return false;
  // Dynamic/unknown status (e.g. 'business_development' from dynamic workflow engine):
  // We cannot determine from status alone if this is pre or post quote.
  // Return false by default — callers should pass hasQuoteSubmitted=true when available.
  return false;
}

/**
 * Single-source formatter for a per-RFQ value. Returns the placeholder "—"
 * (visible:false) whenever the value must stay hidden by the global rule, or
 * when there is no positive value; otherwise returns the compact + full strings.
 *
 * Usage:
 *   const v = formatRfqValue(r.status, r.total_quote_value || r.estimated_value, r.currency_code, !!r.quote_submitted_at);
 *   <span title={v.full}>{v.compact}</span>
 */
export function formatRfqValue(
  status: string | null | undefined,
  value: number | null | undefined,
  currencyCode: string | null | undefined = 'INR',
  hasQuoteSubmitted?: boolean,
): { visible: boolean; compact: string; full: string } {
  const num = Number(value);
  if (!isRfqValueVisible(status, hasQuoteSubmitted) || !value || !Number.isFinite(num) || num <= 0) {
    return { visible: false, compact: '—', full: '—' };
  }
  const f = formatCompactCurrency(num, currencyCode || 'INR');
  return { visible: true, compact: f.compact, full: f.full };
}

/**
 * WORKFLOW OWNER GROUPS — single source for the BD "Workflow Status" cards.
 *
 * These groups partition EVERY open (active) pipeline status by the department
 * that currently owns the RFQ, so that:
 *   • each card's count matches the filtered RFQ list it links to, and
 *   • the six counts sum exactly to Total Open RFQs (status NOT closed).
 *
 * Both canonical statuses and their legacy aliases are listed so older rows
 * are bucketed correctly. The same arrays drive the card count query AND the
 * ?status_in=... link, guaranteeing count/list parity.
 */
export const WORKFLOW_OWNER_GROUPS = {
  business_development: ['new', 'rfq_received'],
  product_development: ['reviewing', 'rfq_preparation', 'consolidation', 'development_consolidation'],
  parallel_review: ['parallel_review', 'department_reviews'],
  customer_pricing: ['costing', 'pricing_review', 'quote_ready', 'quote_preparation'],
  management: ['management_review'],
  customer_decision: ['quote_sent', 'quote_submitted'],
} as const;

/** Comma-separated list for a ?status_in=... query-string filter. */
export function ownerGroupCsv(group: readonly string[]): string {
  return group.join(',');
}

/** Safe SQL `status IN (...)` clause for a fixed (non-user) status group. */
export function ownerGroupInClause(group: readonly string[], column = 'status'): string {
  return `${column} IN (${group.map((s) => `'${s}'`).join(',')})`;
}

/** IST date-only string for "today" (UTC+5:30) */
export function todayIST(): string {
  const now = new Date(Date.now() + 5.5 * 3600_000);
  return now.toISOString().slice(0, 10);
}

/** @deprecated Use todayIST() */
export const todayUTC = todayIST;

/** Add days to a YYYY-MM-DD string, returns YYYY-MM-DD */
export function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function isActive(r: RfqRow): boolean {
  return !CLOSED_STATUSES.includes(r.status as any);
}

/** Purely date-based: quote_submission_due_date is in the past (IST) */
export function isOverdue(r: RfqRow, today: string): boolean {
  return !!r.quote_submission_due_date && r.quote_submission_due_date < today;
}

/** Purely date-based: quote_submission_due_date is between today and +7 days (IST) */
export function isDueThisWeek(r: RfqRow, today: string): boolean {
  const endOfWeek = addDays(today, 7);
  return !!r.quote_submission_due_date && r.quote_submission_due_date >= today && r.quote_submission_due_date <= endOfWeek;
}

/** Critical due: quote_submission_due_date <= today + 2 days (not overdue) */
export function isCriticalDue(r: RfqRow, today: string): boolean {
  if (!r.quote_submission_due_date || !isActive(r)) return false;
  const cutoff = addDays(today, 2);
  return r.quote_submission_due_date >= today && r.quote_submission_due_date <= cutoff;
}

export function hasStatus(r: RfqRow, status: string): boolean {
  return r.status === status;
}

/** Compute all dashboard metrics from a list of RFQs. */
export function computeMetrics(rfqs: RfqRow[], today = todayIST()) {
  let totalRfqs = rfqs.length;
  let activeCount = 0;
  let overdueCount = 0;
  let closedOverdueCount = 0;
  let dueThisWeekCount = 0;
  let wonCount = 0;
  let lostCount = 0;
  let pipelineValue = 0;
  let wonValue = 0;

  const endOfWeek = addDays(today, 7);

  for (const r of rfqs) {
    const active = isActive(r);
    if (active) activeCount++;
    if (r.status === 'won') { wonCount++; wonValue += resolveQuoteValue(r as any); }
    if (r.status === 'lost') lostCount++;
    if (r.quote_submission_due_date && r.quote_submission_due_date < today) {
      if (active) overdueCount++;
      else closedOverdueCount++;
    }
    if (active && r.quote_submission_due_date && r.quote_submission_due_date >= today && r.quote_submission_due_date <= endOfWeek) dueThisWeekCount++;
    // Pipeline Value = ONLY quotations already submitted to the customer.
    if (isQuoted(r)) pipelineValue += resolveQuoteValue(r as any);
  }

  const allOverdueCount = overdueCount + closedOverdueCount;
  return { totalRfqs, activeCount, overdueCount, closedOverdueCount, allOverdueCount, dueThisWeekCount, wonCount, lostCount, pipelineValue, wonValue };
}

/** SQLite expression for current IST date */
export const DATE_NOW_IST = "date('now','+5 hours','+30 minutes')";

/** SQL WHERE clauses — uses quote_submission_due_date as deadline */
export const SQL = {
  active: "status NOT IN ('won','lost','archived','cancelled')",
  overdue: `quote_submission_due_date < ${DATE_NOW_IST} AND status NOT IN ('won','lost','archived','cancelled')`,
  closedOverdue: `quote_submission_due_date < ${DATE_NOW_IST} AND status IN ('won','lost','archived','cancelled')`,
  allOverdue: `quote_submission_due_date < ${DATE_NOW_IST}`,
  dueThisWeek: `quote_submission_due_date BETWEEN ${DATE_NOW_IST} AND date('now','+5 hours','+30 minutes','+7 days') AND status NOT IN ('won','lost','archived','cancelled')`,
  won: "status = 'won'",
  lost: "status = 'lost'",
  /** Commercial pipeline = quotations already submitted to the customer.
   * In dynamic workflow mode, rfq.status may be a department slug (e.g. 'business_development')
   * rather than the legacy 'quote_sent'. Use quote_submitted_at IS NOT NULL as the
   * universal indicator that a quote has been submitted, regardless of the stored status code. */
  pipeline: "(status IN ('quote_sent','quote_submitted') OR (quote_submitted_at IS NOT NULL AND status NOT IN ('won','lost','archived','cancelled')))",
} as const;

// ============================================================
// CANONICAL QUOTE VALUE — Single Source of Truth
// ============================================================
//
// Every surface that needs "the quote value" for an RFQ MUST use these
// constants/functions. The canonical column priority is:
//   total_quote_value  → set by Commercial form (update_commercial action)
//   estimated_value    → fallback set during RFQ creation or costing stage
//
// SQL consumers use SQL_QUOTE_VALUE. TypeScript consumers use resolveQuoteValue().

/**
 * SQL expression for the canonical per-RFQ quote value.
 * Use inside SELECT or SUM() expressions. Alias the table as `r` or adjust prefix.
 * Examples:
 *   SELECT ${SQL_QUOTE_VALUE} as value FROM rfqs r ...
 *   SUM(CASE WHEN r.status='won' THEN ${SQL_QUOTE_VALUE} ELSE 0 END)
 */
export const SQL_QUOTE_VALUE = `COALESCE(r.total_quote_value, r.estimated_value)`;

/** Same as SQL_QUOTE_VALUE but without table prefix (for use when table alias not needed). */
export const SQL_QUOTE_VALUE_NO_PREFIX = `COALESCE(total_quote_value, estimated_value)`;

/**
 * TypeScript resolver for canonical quote value from an RFQ row object.
 * Use this in all in-memory calculations instead of accessing estimated_value directly.
 */
export function resolveQuoteValue(rfq: { total_quote_value?: number | null; estimated_value?: number | null }): number {
  return Number(rfq.total_quote_value) || Number(rfq.estimated_value) || 0;
}

/** SQL fragment that sums Pipeline Value (only quoted RFQs contribute).
 * Includes dynamic workflow compatibility via quote_submitted_at fallback. */
export const SQL_PIPELINE_VALUE = `COALESCE(SUM(CASE WHEN (status IN ('quote_sent','quote_submitted') OR (quote_submitted_at IS NOT NULL AND status NOT IN ('won','lost','archived','cancelled'))) THEN COALESCE(total_quote_value, estimated_value) ELSE 0 END), 0)`;

/** SQL fragment that sums Revenue Won (only won RFQs contribute).
 * Uses canonical COALESCE(total_quote_value, estimated_value). */
export const SQL_WON_VALUE = `COALESCE(SUM(CASE WHEN status = 'won' THEN COALESCE(total_quote_value, estimated_value) ELSE 0 END), 0)`;

/** Reminder Center classification — mutually exclusive categories for active RFQs */
export function classifyForReminder(r: RfqRow, today: string): 'overdue' | 'due_today' | 'due_tomorrow' | 'upcoming' | null {
  if (!r.quote_submission_due_date || !isActive(r)) return null;
  const tomorrow = addDays(today, 1);
  if (r.quote_submission_due_date < today) return 'overdue';
  if (r.quote_submission_due_date === today) return 'due_today';
  if (r.quote_submission_due_date === tomorrow) return 'due_tomorrow';
  return 'upcoming';
}

/** Reminder Center SQL — mutually exclusive date categories */
export const REMINDER_SQL = {
  overdue: `quote_submission_due_date < ${DATE_NOW_IST} AND status NOT IN ('won','lost','archived','cancelled')`,
  dueToday: `quote_submission_due_date = ${DATE_NOW_IST} AND status NOT IN ('won','lost','archived','cancelled')`,
  dueTomorrow: `quote_submission_due_date = date('now','+5 hours','+30 minutes','+1 day') AND status NOT IN ('won','lost','archived','cancelled')`,
  upcoming: `quote_submission_due_date > date('now','+5 hours','+30 minutes','+1 day') AND status NOT IN ('won','lost','archived','cancelled')`,
} as const;
