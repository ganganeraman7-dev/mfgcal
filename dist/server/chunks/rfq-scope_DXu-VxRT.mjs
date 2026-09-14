globalThis.process ??= {};
globalThis.process.env ??= {};
import { s as canViewAllRfqs, u as getWorkflowRole } from "./rbac_CovylN5n.mjs";
//#region src/lib/rfq-scope.ts
/**
* rfq-scope.ts — Canonical RFQ Authorization Scope
*
* Single source of truth for determining which RFQs a user is authorized to see.
* This module MUST be used by:
*   - /workspace/rfqs/ listing page
*   - /workspace/rfqs/ KPI calculations
*   - Workspace dashboard KPIs
*   - Any API that returns RFQ data
*
* DESIGN PRINCIPLES:
*   1. One function determines the RFQ universe for any user
*   2. User-controlled filters (status_in, search, etc.) narrow this universe — never expand it
*   3. No regex-based query rewriting — queries are built structurally
*   4. Generic for all access types including dynamic departments
*   5. Company isolation is always enforced
*
* AUTHORIZATION MODEL (from existing RBAC):
*   - admin, management, business_development, product_development, customer_pricing:
*     → view_all: can see ALL company RFQs
*   - manufacturing_engineering, tool_engineering, material, sourcing, read_only:
*     → view_assigned: can see only RFQs where they have a legitimate work assignment
*   - Dynamic departments (from workflow templates):
*     → view_assigned: same restricted scope as department reviewers
*
* ASSIGNMENT MODEL (what constitutes "assigned"):
*   A user with view_assigned sees an RFQ if ANY of these are true:
*   1. They created the RFQ (r.user_id = ?)
*   2. They have a department task assignment (rfq_department_tasks.assigned_to = ?)
*   3. They have a parallel review assignment (rfq_parallel_reviews.assigned_to = ?)
*/
/**
* Get the canonical authorization scope for a user's RFQ access.
*
* Returns a WHERE clause and params that restrict RFQ visibility to only
* what the user is legitimately authorized to see.
*
* The returned whereClause assumes the RFQ table is aliased as `r`.
*
* USAGE:
*   const scope = getAuthorizedRfqScope(user);
*   const query = `SELECT ... FROM rfqs r WHERE ${scope.whereClause} AND ...additional filters...`;
*   const results = await db.prepare(query).bind(...scope.params, ...filterParams).all();
*/
function getAuthorizedRfqScope(user) {
	if (canViewAllRfqs(getWorkflowRole(user))) return {
		whereClause: "r.company_id = ?",
		params: [user.company_id],
		hasFullAccess: true
	};
	return {
		whereClause: `r.company_id = ? AND (
      r.user_id = ?
      OR r.id IN (SELECT rfq_id FROM rfq_department_tasks WHERE assigned_to = ? AND company_id = ?)
      OR r.id IN (SELECT rfq_id FROM rfq_parallel_reviews WHERE assigned_to = ?)
    )`,
		params: [
			user.company_id,
			user.id,
			user.id,
			user.company_id,
			user.id
		],
		hasFullAccess: false
	};
}
/**
* Build a complete COUNT query for the user's authorized RFQ scope.
* Optionally applies an additional WHERE condition.
*
* @param user - The current user
* @param additionalWhere - Extra WHERE conditions (e.g. "AND r.status IN (?,?)")
* @param additionalParams - Params for the additional WHERE conditions
* @returns { sql, params } ready for db.prepare(sql).bind(...params)
*/
function buildScopedCountQuery(user, additionalWhere = "", additionalParams = []) {
	const scope = getAuthorizedRfqScope(user);
	return {
		sql: `SELECT COUNT(*) as c FROM rfqs r WHERE ${scope.whereClause}${additionalWhere ? " " + additionalWhere : ""}`,
		params: [...scope.params, ...additionalParams]
	};
}
/**
* Build a complete SUM query for the user's authorized RFQ scope.
*
* @param user - The current user
* @param sumExpr - The expression to SUM (e.g. "COALESCE(r.total_quote_value, r.estimated_value)")
* @param additionalWhere - Extra WHERE conditions
* @param additionalParams - Params for the additional WHERE conditions
* @returns { sql, params } ready for db.prepare(sql).bind(...params)
*/
function buildScopedSumQuery(user, sumExpr, additionalWhere = "", additionalParams = []) {
	const scope = getAuthorizedRfqScope(user);
	return {
		sql: `SELECT COALESCE(SUM(${sumExpr}), 0) as v FROM rfqs r WHERE ${scope.whereClause}${additionalWhere ? " " + additionalWhere : ""}`,
		params: [...scope.params, ...additionalParams]
	};
}
/**
* Execute a scoped KPI query with error resilience.
* Returns 0 if the query fails for any reason (prevents dashboard crashes).
*
* @param db - D1 database instance
* @param user - Current user
* @param additionalWhere - Extra WHERE (e.g. "AND r.status = ?")
* @param additionalParams - Params for additional WHERE
* @param label - Optional label for error logging
*/
async function scopedCount(db, user, additionalWhere = "", additionalParams = [], label) {
	try {
		const { sql, params } = buildScopedCountQuery(user, additionalWhere, additionalParams);
		return (await db.prepare(sql).bind(...params).first())?.c ?? 0;
	} catch (e) {
		console.error(`[rfq-scope] scopedCount failed${label ? ` (${label})` : ""}:`, e?.message || e);
		return 0;
	}
}
/**
* Execute a scoped SUM query with error resilience.
* Returns 0 if the query fails for any reason.
*/
async function scopedSum(db, user, sumExpr, additionalWhere = "", additionalParams = [], label) {
	try {
		const { sql, params } = buildScopedSumQuery(user, sumExpr, additionalWhere, additionalParams);
		const result = await db.prepare(sql).bind(...params).first();
		return Number(result?.v) || 0;
	} catch (e) {
		console.error(`[rfq-scope] scopedSum failed${label ? ` (${label})` : ""}:`, e?.message || e);
		return 0;
	}
}
//#endregion
export { scopedCount as n, scopedSum as r, getAuthorizedRfqScope as t };
