globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as formatCompactCurrency } from "./currency_CizZX6rH.mjs";
//#region src/lib/rfq-filters.ts
/**
* Shared RFQ filter and metrics logic.
* All date comparisons use IST (UTC+5:30) date-only strings (YYYY-MM-DD).
*
* STATUS filters (new, reviewing, costing, etc.) and DATE filters (overdue, due this week)
* are independent axes. An RFQ can match both a status filter AND a date filter simultaneously.
*
* NOTE: Uses quote_submission_due_date as the primary deadline field.
*/
/**
* Stages BEFORE a quotation has been issued to the customer. While an RFQ is in
* any of these stages it has no official commercial value yet, so the Value
* column in lists/queues must display "—" instead of an estimate.
*/
var PRE_QUOTE_STATUSES = [
	"new",
	"rfq_received",
	"reviewing",
	"rfq_preparation",
	"parallel_review",
	"department_reviews",
	"consolidation",
	"development_consolidation",
	"costing",
	"pricing_review",
	"management_review",
	"quote_ready"
];
/**
* Pipeline stages (canonical + legacy aliases) at or after "Quote Ready" — the
* point at which Customer Pricing has finalized the quotation. Only RFQs in one
* of these stages may reveal their value.
*/
var VALUE_VISIBLE_STATUSES = [
	"quote_ready",
	"quote_preparation",
	"quote_sent",
	"quote_submitted",
	"won",
	"lost",
	"cancelled",
	"archived"
];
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
function isRfqValueVisible(status, hasQuoteSubmitted) {
	if (hasQuoteSubmitted) return true;
	if (!status) return false;
	if (VALUE_VISIBLE_STATUSES.includes(status)) return true;
	if (PRE_QUOTE_STATUSES.includes(status)) return false;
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
function formatRfqValue(status, value, currencyCode = "INR", hasQuoteSubmitted) {
	const num = Number(value);
	if (!isRfqValueVisible(status, hasQuoteSubmitted) || !value || !Number.isFinite(num) || num <= 0) return {
		visible: false,
		compact: "—",
		full: "—"
	};
	const f = formatCompactCurrency(num, currencyCode || "INR");
	return {
		visible: true,
		compact: f.compact,
		full: f.full
	};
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
var WORKFLOW_OWNER_GROUPS = {
	business_development: ["new", "rfq_received"],
	product_development: [
		"reviewing",
		"rfq_preparation",
		"consolidation",
		"development_consolidation"
	],
	parallel_review: ["parallel_review", "department_reviews"],
	customer_pricing: [
		"costing",
		"pricing_review",
		"quote_ready",
		"quote_preparation"
	],
	management: ["management_review"],
	customer_decision: ["quote_sent", "quote_submitted"]
};
/** Comma-separated list for a ?status_in=... query-string filter. */
function ownerGroupCsv(group) {
	return group.join(",");
}
/** Safe SQL `status IN (...)` clause for a fixed (non-user) status group. */
function ownerGroupInClause(group, column = "status") {
	return `${column} IN (${group.map((s) => `'${s}'`).join(",")})`;
}
/** IST date-only string for "today" (UTC+5:30) */
function todayIST() {
	return new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10);
}
/** SQLite expression for current IST date */
var DATE_NOW_IST = "date('now','+5 hours','+30 minutes')";
/** SQL WHERE clauses — uses quote_submission_due_date as deadline */
var SQL = {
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
	pipeline: "(status IN ('quote_sent','quote_submitted') OR (quote_submitted_at IS NOT NULL AND status NOT IN ('won','lost','archived','cancelled')))"
};
/**
* TypeScript resolver for canonical quote value from an RFQ row object.
* Use this in all in-memory calculations instead of accessing estimated_value directly.
*/
function resolveQuoteValue(rfq) {
	return Number(rfq.total_quote_value) || Number(rfq.estimated_value) || 0;
}
/** Reminder Center SQL — mutually exclusive date categories */
var REMINDER_SQL = {
	overdue: `quote_submission_due_date < ${DATE_NOW_IST} AND status NOT IN ('won','lost','archived','cancelled')`,
	dueToday: `quote_submission_due_date = ${DATE_NOW_IST} AND status NOT IN ('won','lost','archived','cancelled')`,
	dueTomorrow: `quote_submission_due_date = date('now','+5 hours','+30 minutes','+1 day') AND status NOT IN ('won','lost','archived','cancelled')`,
	upcoming: `quote_submission_due_date > date('now','+5 hours','+30 minutes','+1 day') AND status NOT IN ('won','lost','archived','cancelled')`
};
//#endregion
export { formatRfqValue as a, ownerGroupInClause as c, WORKFLOW_OWNER_GROUPS as i, resolveQuoteValue as l, REMINDER_SQL as n, isRfqValueVisible as o, SQL as r, ownerGroupCsv as s, DATE_NOW_IST as t, todayIST as u };
