globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { c as canViewCompanyRfqPortfolio, l as canViewFinancials, s as canViewAllRfqs, u as getWorkflowRole } from "./rbac_CovylN5n.mjs";
import { n as scopedCount, r as scopedSum, t as getAuthorizedRfqScope } from "./rfq-scope_DXu-VxRT.mjs";
import { r as getWorkflowStatusCounts } from "./profile-queries_DEy61it4.mjs";
import { env } from "cloudflare:workers";
//#region src/lib/commercial-workspace-service.ts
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
/** Cap alert lists so the composition query stays bounded (roadmap §27). */
var MAX_ALERT_ROWS = 10;
/** Active (open) RFQ statuses = not terminal. Mirrors SQL.active semantics. */
var TERMINAL_STATUSES = [
	"won",
	"lost",
	"archived",
	"cancelled"
];
/** Today (IST, YYYY-MM-DD). The rest of the app uses an IST offset expression;
*  here we compute the calendar date directly for parameter binding parity. */
function todayIST() {
	return new Date(Date.now() + 330 * 6e4).toISOString().slice(0, 10);
}
var TERMINAL_PLACEHOLDERS = TERMINAL_STATUSES.map(() => "?").join(",");
/** The active-RFQ SQL fragment used for scoped metrics (alias r). */
function activeFragment() {
	return `AND r.status NOT IN (${TERMINAL_PLACEHOLDERS}) AND COALESCE(r.is_draft,0) = 0`;
}
/**
* Whether the user should see the commercial composition. Driven by the
* existing permission model ONLY: they can view all RFQs AND view financials.
* This is exactly the legacy set {admin, management, business_development,
* customer_pricing}. NOT a hardcoded role branch and NOT a new access_type.
*/
function isCommercialUser(user) {
	const role = getWorkflowRole(user);
	return canViewAllRfqs(role) && canViewFinancials(role);
}
async function getCommercialRfqMetrics(db, user) {
	const today = todayIST();
	const active = activeFragment();
	const [myActive, companyOpen, createdMonth, dueToday, dueWeek, overdue] = await Promise.all([
		scopedCount(db, user, `AND r.user_id = ? ${active}`, [user.id, ...TERMINAL_STATUSES], "comm-myActive"),
		scopedCount(db, user, `${active}`, [...TERMINAL_STATUSES], "comm-companyOpen"),
		scopedCount(db, user, `AND strftime('%Y-%m', r.created_at) = ?`, [today.slice(0, 7)], "comm-createdMonth"),
		scopedCount(db, user, `${active} AND r.quote_submission_due_date = ?`, [...TERMINAL_STATUSES, today], "comm-dueToday"),
		scopedCount(db, user, `${active} AND r.quote_submission_due_date > ? AND r.quote_submission_due_date <= date(?, '+7 days')`, [
			...TERMINAL_STATUSES,
			today,
			today
		], "comm-dueWeek"),
		scopedCount(db, user, `${active} AND r.quote_submission_due_date < ?`, [...TERMINAL_STATUSES, today], "comm-overdue")
	]);
	return {
		my_active: myActive,
		company_open: companyOpen,
		created_this_month: createdMonth,
		due_today: dueToday,
		due_this_week: dueWeek,
		overdue
	};
}
async function getCommercialPerformance(db, user) {
	const today = todayIST();
	const financials = canViewFinancials(getWorkflowRole(user));
	const [wonAll, lostAll] = await Promise.all([db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND user_id = ? AND status = 'won'`).bind(user.company_id, user.id).first().catch(() => ({ c: 0 })), db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND user_id = ? AND status = 'lost'`).bind(user.company_id, user.id).first().catch(() => ({ c: 0 }))]);
	const wonAllN = wonAll?.c || 0;
	const lostAllN = lostAll?.c || 0;
	const winRate = wonAllN + lostAllN > 0 ? Math.round(wonAllN / (wonAllN + lostAllN) * 100) : null;
	let avgValue = null;
	let avgAgeDays = null;
	let cycleTimeDays = null;
	let revenueWon = null;
	let pipelineValue = null;
	if (financials) {
		const scope = getAuthorizedRfqScope(user);
		const avgValRow = await db.prepare(`SELECT AVG(r.estimated_value) as v FROM rfqs r WHERE ${scope.whereClause} AND r.estimated_value > 0`).bind(...scope.params).first().catch(() => ({ v: 0 }));
		avgValue = Math.round(avgValRow?.v || 0);
		const avgAgeRow = await db.prepare(`SELECT AVG(CASE WHEN julianday(?) - julianday(r.created_at) > 0 THEN julianday(?) - julianday(r.created_at) ELSE NULL END) as d
         FROM rfqs r WHERE ${scope.whereClause} AND r.status NOT IN (${TERMINAL_PLACEHOLDERS}) AND r.created_at <= ?`).bind(today, today, ...scope.params, ...TERMINAL_STATUSES, today).first().catch(() => ({ d: null }));
		avgAgeDays = avgAgeRow?.d != null && avgAgeRow.d >= 0 ? Math.round(avgAgeRow.d) : null;
		const cycleRow = await db.prepare(`SELECT AVG(julianday(COALESCE(won_at, updated_at)) - julianday(created_at)) as d, COUNT(*) as c
         FROM rfqs WHERE company_id = ? AND user_id = ? AND status IN ('quote_sent','won','lost')
           AND julianday(COALESCE(won_at, updated_at)) > julianday(created_at)`).bind(user.company_id, user.id).first().catch(() => ({
			d: null,
			c: 0
		}));
		cycleTimeDays = cycleRow?.d != null && cycleRow.c > 0 ? Math.round(cycleRow.d) : null;
		revenueWon = (await db.prepare(`SELECT COALESCE(SUM(COALESCE(total_quote_value, estimated_value)),0) as v FROM rfqs WHERE company_id = ? AND user_id = ? AND status = 'won'`).bind(user.company_id, user.id).first().catch(() => ({ v: 0 })))?.v || 0;
		pipelineValue = await scopedSum(db, user, "COALESCE(r.total_quote_value, r.estimated_value)", `AND (r.status IN ('quote_sent','quote_submitted') OR (r.quote_submitted_at IS NOT NULL AND r.status NOT IN (${TERMINAL_PLACEHOLDERS})))`, [...TERMINAL_STATUSES], "comm-pipeline");
	}
	return {
		won_total: wonAllN,
		lost_total: lostAllN,
		win_rate: winRate,
		avg_value: avgValue,
		avg_age_days: avgAgeDays,
		cycle_time_days: cycleTimeDays,
		revenue_won: revenueWon,
		pipeline_value: pipelineValue
	};
}
async function getPricingMetrics(db, user) {
	const today = todayIST();
	const financials = canViewFinancials(getWorkflowRole(user));
	const scope = getAuthorizedRfqScope(user);
	const [costing, quoteReady, quoteSent, dueToday, overdue] = await Promise.all([
		scopedCount(db, user, `AND r.status = 'costing'`, [], "price-costing"),
		scopedCount(db, user, `AND r.status = 'quote_ready'`, [], "price-quoteReady"),
		scopedCount(db, user, `AND (r.status = 'quote_sent' OR EXISTS (SELECT 1 FROM workflow_instances wi JOIN workflow_template_steps wts ON wi.current_step_id = wts.id WHERE wi.rfq_id = r.id AND wi.company_id = r.company_id AND wi.status = 'active' AND wts.screen_key = 'submission'))`, [], "price-quoteSent"),
		scopedCount(db, user, `AND r.quote_submission_due_date = ? AND r.status IN ('costing','quote_ready')`, [today], "price-dueToday"),
		scopedCount(db, user, `AND r.quote_submission_due_date < ? AND r.status IN ('costing','quote_ready')`, [today], "price-overdue")
	]);
	let pipelineValue = null;
	let avgPricingDays = null;
	if (financials) {
		pipelineValue = await scopedSum(db, user, "COALESCE(r.total_quote_value, r.estimated_value)", `AND (r.status IN ('quote_sent','quote_submitted') OR (r.quote_submitted_at IS NOT NULL AND r.status NOT IN (${TERMINAL_PLACEHOLDERS})))`, [...TERMINAL_STATUSES], "price-pipeline");
		const avgRow = await db.prepare(`SELECT AVG(julianday(?) - julianday(COALESCE(sl.created_at, r.created_at))) as d
         FROM rfqs r
         LEFT JOIN rfq_status_log sl ON sl.rfq_id = r.id AND sl.new_status = 'costing'
        WHERE ${scope.whereClause} AND r.status = 'costing'
          AND COALESCE(sl.created_at, r.created_at) <= ?`).bind(today, ...scope.params, today).first().catch(() => ({ d: 0 }));
		avgPricingDays = Math.max(0, Math.round(avgRow?.d || 0));
	}
	return {
		awaiting_costing: costing,
		quotes_ready: quoteReady,
		quotes_submitted: quoteSent,
		due_today: dueToday,
		overdue,
		pipeline_value: pipelineValue,
		avg_pricing_days: avgPricingDays
	};
}
async function getPricingPipeline(db, user) {
	const financials = canViewFinancials(getWorkflowRole(user));
	const scope = getAuthorizedRfqScope(user);
	const STAGE_LABELS = {
		costing: "Costing",
		quote_ready: "Quote Ready",
		quote_sent: "Submitted"
	};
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
  `).bind(...scope.params).all().catch(() => ({ results: [] }));
	const map = {
		costing: {
			c: 0,
			v: 0
		},
		quote_ready: {
			c: 0,
			v: 0
		},
		quote_sent: {
			c: 0,
			v: 0
		}
	};
	for (const r of rows.results || []) if (map[r.stage]) map[r.stage] = {
		c: r.c,
		v: r.v
	};
	return [
		"costing",
		"quote_ready",
		"quote_sent"
	].map((stage) => ({
		stage,
		label: STAGE_LABELS[stage],
		count: map[stage].c,
		value: financials ? map[stage].v : null
	}));
}
async function getAlertList(db, user, kind) {
	const today = todayIST();
	const scope = getAuthorizedRfqScope(user);
	const cond = kind === "overdue" ? `AND r.quote_submission_due_date < ? AND r.status NOT IN (${TERMINAL_PLACEHOLDERS})` : `AND r.quote_submission_due_date = ? AND r.status NOT IN (${TERMINAL_PLACEHOLDERS})`;
	return ((await db.prepare(`SELECT r.id, r.rfq_number, r.quote_submission_due_date, c.company_name AS customer_name
       FROM rfqs r LEFT JOIN customers c ON r.customer_id = c.id
      WHERE ${scope.whereClause} ${cond}
      ORDER BY r.quote_submission_due_date ASC
      LIMIT ${MAX_ALERT_ROWS}`).bind(...scope.params, today, ...TERMINAL_STATUSES).all().catch(() => ({ results: [] }))).results || []).map((r) => ({
		id: r.id,
		rfq_number: r.rfq_number,
		customer_name: r.customer_name,
		due_date: r.quote_submission_due_date,
		days_overdue: r.quote_submission_due_date && r.quote_submission_due_date < today ? Math.max(0, Math.round(((/* @__PURE__ */ new Date(today + "T00:00:00Z")).getTime() - (/* @__PURE__ */ new Date(r.quote_submission_due_date + "T00:00:00Z")).getTime()) / 864e5)) : 0
	}));
}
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
async function getCommercialWorkspace(db, user, templateSteps) {
	const empty = {
		is_commercial: false,
		can_view_financials: false,
		show_commercial: false,
		show_pricing: false,
		metrics: {
			my_active: 0,
			company_open: 0,
			created_this_month: 0,
			due_today: 0,
			due_this_week: 0,
			overdue: 0
		},
		performance: {
			won_total: 0,
			lost_total: 0,
			win_rate: null,
			avg_value: null,
			avg_age_days: null,
			cycle_time_days: null,
			revenue_won: null,
			pipeline_value: null
		},
		stage_status: [],
		pricing: {
			awaiting_costing: 0,
			quotes_ready: 0,
			quotes_submitted: 0,
			due_today: 0,
			overdue: 0,
			pipeline_value: null,
			avg_pricing_days: null
		},
		pricing_pipeline: [],
		overdue_alerts: [],
		due_today_alerts: []
	};
	if (!user.company_id || !user.id) return empty;
	if (!isCommercialUser(user)) return empty;
	const role = getWorkflowRole(user);
	const financials = canViewFinancials(role);
	const showPricing = role === "customer_pricing" || role === "admin" || role === "management";
	const showCommercial = canViewCompanyRfqPortfolio(role) && (role === "business_development" || role === "admin" || role === "management");
	const [metrics, performance, workflowStatus, pricing, pricingPipeline, overdueAlerts, dueTodayAlerts] = await Promise.all([
		getCommercialRfqMetrics(db, user),
		getCommercialPerformance(db, user),
		getWorkflowStatusCounts(db, user.company_id, templateSteps).catch(() => []),
		getPricingMetrics(db, user),
		getPricingPipeline(db, user),
		getAlertList(db, user, "overdue"),
		getAlertList(db, user, "due_today")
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
		due_today_alerts: dueTodayAlerts
	};
}
//#endregion
//#region src/pages/workspace/api/my-work-commercial.ts
var my_work_commercial_exports = /* @__PURE__ */ __exportAll({ GET: () => GET });
var GET = async ({ locals }) => {
	const user = locals.user;
	if (!user) return new Response(JSON.stringify({
		success: false,
		error: {
			code: "UNAUTHORIZED",
			message: "Authentication required. Please log in."
		}
	}), {
		status: 401,
		headers: { "Content-Type": "application/json" }
	});
	if (!user.company_id) return new Response(JSON.stringify({
		success: false,
		error: {
			code: "FORBIDDEN",
			message: "You must belong to a workspace to access this composition."
		}
	}), {
		status: 403,
		headers: { "Content-Type": "application/json" }
	});
	try {
		const workspace = await getCommercialWorkspace(env.DB, user);
		return new Response(JSON.stringify({
			success: true,
			data: workspace,
			generated_at: (/* @__PURE__ */ new Date()).toISOString()
		}), {
			status: 200,
			headers: {
				"Content-Type": "application/json",
				"Cache-Control": "no-store, no-cache, must-revalidate, private"
			}
		});
	} catch (error) {
		const message = error instanceof Error ? error.message : "Unknown failure";
		console.error("[My Work Commercial API] Composition failure:", message);
		return new Response(JSON.stringify({
			success: false,
			error: {
				code: "COMPOSITION_FAILURE",
				message: "Failed to load your commercial workspace. Please try again."
			}
		}), {
			status: 500,
			headers: {
				"Content-Type": "application/json",
				"Cache-Control": "no-store"
			}
		});
	}
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/my-work-commercial@_@ts
var page = () => my_work_commercial_exports;
//#endregion
export { page };
