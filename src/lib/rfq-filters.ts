/**
 * Shared RFQ filter and metrics logic.
 * All date comparisons use IST (UTC+5:30) date-only strings (YYYY-MM-DD).
 *
 * STATUS filters (new, reviewing, costing, etc.) and DATE filters (overdue, due this week)
 * are independent axes. An RFQ can match both a status filter AND a date filter simultaneously.
 *
 * NOTE: Uses quote_submission_due_date as the primary deadline field.
 */

export interface RfqRow {
  status: string;
  quote_submission_due_date: string | null;
  estimated_value: number | null;
  currency_code: string | null;
}

const CLOSED_STATUSES = ['won', 'lost', 'archived'] as const;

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

  const endOfWeek = addDays(today, 7);

  for (const r of rfqs) {
    const active = isActive(r);
    if (active) activeCount++;
    if (r.status === 'won') wonCount++;
    if (r.status === 'lost') lostCount++;
    if (r.quote_submission_due_date && r.quote_submission_due_date < today) {
      if (active) overdueCount++;
      else closedOverdueCount++;
    }
    if (active && r.quote_submission_due_date && r.quote_submission_due_date >= today && r.quote_submission_due_date <= endOfWeek) dueThisWeekCount++;
    if (active) pipelineValue += Number(r.estimated_value) || 0;
  }

  const allOverdueCount = overdueCount + closedOverdueCount;
  return { totalRfqs, activeCount, overdueCount, closedOverdueCount, allOverdueCount, dueThisWeekCount, wonCount, lostCount, pipelineValue };
}

/** SQLite expression for current IST date */
export const DATE_NOW_IST = "date('now','+5 hours','+30 minutes')";

/** SQL WHERE clauses — uses quote_submission_due_date as deadline */
export const SQL = {
  active: "status NOT IN ('won','lost','archived')",
  overdue: `quote_submission_due_date < ${DATE_NOW_IST} AND status NOT IN ('won','lost','archived')`,
  closedOverdue: `quote_submission_due_date < ${DATE_NOW_IST} AND status IN ('won','lost','archived')`,
  allOverdue: `quote_submission_due_date < ${DATE_NOW_IST}`,
  dueThisWeek: `quote_submission_due_date BETWEEN ${DATE_NOW_IST} AND date('now','+5 hours','+30 minutes','+7 days') AND status NOT IN ('won','lost','archived')`,
  won: "status = 'won'",
  lost: "status = 'lost'",
} as const;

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
  overdue: `quote_submission_due_date < ${DATE_NOW_IST} AND status NOT IN ('won','lost','archived')`,
  dueToday: `quote_submission_due_date = ${DATE_NOW_IST} AND status NOT IN ('won','lost','archived')`,
  dueTomorrow: `quote_submission_due_date = date('now','+5 hours','+30 minutes','+1 day') AND status NOT IN ('won','lost','archived')`,
  upcoming: `quote_submission_due_date > date('now','+5 hours','+30 minutes','+1 day') AND status NOT IN ('won','lost','archived')`,
} as const;
