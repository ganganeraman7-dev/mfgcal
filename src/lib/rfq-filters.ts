/**
 * Shared RFQ filter and metrics logic.
 * All date comparisons use IST (UTC+5:30) date-only strings (YYYY-MM-DD).
 *
 * STATUS filters (new, reviewing, costing, etc.) and DATE filters (overdue, due this week)
 * are independent axes. An RFQ can match both a status filter AND a date filter simultaneously.
 */

export interface RfqRow {
  status: string;
  due_date: string | null;
  estimated_value: number | null;
  currency_code: string | null;
}

const CLOSED_STATUSES = ['won', 'lost', 'expired'] as const;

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

/** Purely date-based: due_date is in the past (IST) */
export function isOverdue(r: RfqRow, today: string): boolean {
  return !!r.due_date && r.due_date < today;
}

/** Purely date-based: due_date is between today and +7 days (IST) */
export function isDueThisWeek(r: RfqRow, today: string): boolean {
  const endOfWeek = addDays(today, 7);
  return !!r.due_date && r.due_date >= today && r.due_date <= endOfWeek;
}

export function hasStatus(r: RfqRow, status: string): boolean {
  return r.status === status;
}

/** Compute all dashboard metrics from a list of RFQs */
export function computeMetrics(rfqs: RfqRow[], today = todayIST()) {
  let totalRfqs = rfqs.length;
  let activeCount = 0;
  let overdueCount = 0;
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
    if (active && r.due_date && r.due_date < today) overdueCount++;
    if (active && r.due_date && r.due_date >= today && r.due_date <= endOfWeek) dueThisWeekCount++;
    if (active) pipelineValue += Number(r.estimated_value) || 0;
  }

  return { totalRfqs, activeCount, overdueCount, dueThisWeekCount, wonCount, lostCount, pipelineValue };
}

/** SQLite expression for current IST date */
export const DATE_NOW_IST = "date('now','+5 hours','+30 minutes')";

/** SQL WHERE clauses — status and date filters are independent axes */
export const SQL = {
  active: "status NOT IN ('won','lost','expired')",
  overdue: `due_date < ${DATE_NOW_IST} AND status NOT IN ('won','lost','expired')`,
  dueThisWeek: `due_date BETWEEN ${DATE_NOW_IST} AND date('now','+5 hours','+30 minutes','+7 days') AND status NOT IN ('won','lost','expired')`,
  won: "status = 'won'",
  lost: "status = 'lost'",
} as const;
