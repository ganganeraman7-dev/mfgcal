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
 *   3. They have a parallel review assignment (rfq_parallel_reviews.assigned_user_id = ?)
 */

import { canViewAllRfqs, getWorkflowRole } from './rbac';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface RfqScopeUser {
  id: string;
  company_id: string;
  access_type?: string | null;
  role?: string | null;
  department?: string | null;
}

export interface RfqScope {
  /** WHERE clause fragment (starts with "r.company_id = ?", includes auth restriction) */
  whereClause: string;
  /** Bind parameters for the WHERE clause */
  params: any[];
  /** Whether this user has full (unscoped) access to all company RFQs */
  hasFullAccess: boolean;
}

// ---------------------------------------------------------------------------
// Core function
// ---------------------------------------------------------------------------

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
export function getAuthorizedRfqScope(user: RfqScopeUser): RfqScope {
  const accessType = getWorkflowRole(user);
  const hasFullAccess = canViewAllRfqs(accessType);

  if (hasFullAccess) {
    // Full access: admin, management, business_development, product_development, customer_pricing
    // See ALL company RFQs (company isolation still enforced)
    return {
      whereClause: 'r.company_id = ?',
      params: [user.company_id],
      hasFullAccess: true,
    };
  }

  // Restricted access: department reviewers, read_only, dynamic departments
  // Can only see RFQs where they have a legitimate work assignment
  return {
    whereClause: `r.company_id = ? AND (
      r.user_id = ?
      OR r.id IN (SELECT rfq_id FROM rfq_department_tasks WHERE assigned_to = ? AND company_id = ?)
      OR r.id IN (SELECT rfq_id FROM rfq_parallel_reviews WHERE assigned_user_id = ? AND company_id = ?)
    )`,
    params: [user.company_id, user.id, user.id, user.company_id, user.id, user.company_id],
    hasFullAccess: false,
  };
}

// ---------------------------------------------------------------------------
// Query Builder Helpers
// ---------------------------------------------------------------------------

/**
 * Build a complete COUNT query for the user's authorized RFQ scope.
 * Optionally applies an additional WHERE condition.
 *
 * @param user - The current user
 * @param additionalWhere - Extra WHERE conditions (e.g. "AND r.status IN (?,?)")
 * @param additionalParams - Params for the additional WHERE conditions
 * @returns { sql, params } ready for db.prepare(sql).bind(...params)
 */
export function buildScopedCountQuery(
  user: RfqScopeUser,
  additionalWhere: string = '',
  additionalParams: any[] = []
): { sql: string; params: any[] } {
  const scope = getAuthorizedRfqScope(user);
  const sql = `SELECT COUNT(*) as c FROM rfqs r WHERE ${scope.whereClause}${additionalWhere ? ' ' + additionalWhere : ''}`;
  return { sql, params: [...scope.params, ...additionalParams] };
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
export function buildScopedSumQuery(
  user: RfqScopeUser,
  sumExpr: string,
  additionalWhere: string = '',
  additionalParams: any[] = []
): { sql: string; params: any[] } {
  const scope = getAuthorizedRfqScope(user);
  const sql = `SELECT COALESCE(SUM(${sumExpr}), 0) as v FROM rfqs r WHERE ${scope.whereClause}${additionalWhere ? ' ' + additionalWhere : ''}`;
  return { sql, params: [...scope.params, ...additionalParams] };
}

/**
 * Build a scoped SELECT query with explicit column selection.
 * The query uses the user's authorized scope as the base WHERE clause.
 *
 * @param user - The current user
 * @param columns - Column selection (e.g. "r.id, r.rfq_number, r.status")
 * @param joins - JOIN clauses (e.g. "LEFT JOIN customers c ON r.customer_id = c.id")
 * @param additionalWhere - Extra WHERE conditions
 * @param additionalParams - Params for the additional WHERE conditions
 * @param orderBy - ORDER BY clause (without ORDER BY keyword)
 * @param limit - Optional LIMIT
 * @param offset - Optional OFFSET
 */
export function buildScopedSelectQuery(
  user: RfqScopeUser,
  columns: string,
  joins: string = '',
  additionalWhere: string = '',
  additionalParams: any[] = [],
  orderBy: string = 'r.created_at DESC',
  limit?: number,
  offset?: number
): { sql: string; params: any[] } {
  const scope = getAuthorizedRfqScope(user);
  let sql = `SELECT ${columns} FROM rfqs r ${joins} WHERE ${scope.whereClause}`;
  const params = [...scope.params, ...additionalParams];

  if (additionalWhere) {
    sql += ' ' + additionalWhere;
  }

  if (orderBy) {
    sql += ` ORDER BY ${orderBy}`;
  }

  if (limit !== undefined) {
    sql += ' LIMIT ?';
    params.push(limit);
    if (offset !== undefined) {
      sql += ' OFFSET ?';
      params.push(offset);
    }
  }

  return { sql, params };
}

/**
 * Build a scoped AVG query for the user's authorized RFQ scope.
 */
export function buildScopedAvgQuery(
  user: RfqScopeUser,
  avgExpr: string,
  additionalWhere: string = '',
  additionalParams: any[] = []
): { sql: string; params: any[] } {
  const scope = getAuthorizedRfqScope(user);
  const sql = `SELECT AVG(${avgExpr}) as v FROM rfqs r WHERE ${scope.whereClause}${additionalWhere ? ' ' + additionalWhere : ''}`;
  return { sql, params: [...scope.params, ...additionalParams] };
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
export async function scopedCount(
  db: D1Database,
  user: RfqScopeUser,
  additionalWhere: string = '',
  additionalParams: any[] = [],
  label?: string
): Promise<number> {
  try {
    const { sql, params } = buildScopedCountQuery(user, additionalWhere, additionalParams);
    const result = await db.prepare(sql).bind(...params).first<{ c: number }>();
    return result?.c ?? 0;
  } catch (e: any) {
    console.error(`[rfq-scope] scopedCount failed${label ? ` (${label})` : ''}:`, e?.message || e);
    return 0;
  }
}

/**
 * Execute a scoped SUM query with error resilience.
 * Returns 0 if the query fails for any reason.
 */
export async function scopedSum(
  db: D1Database,
  user: RfqScopeUser,
  sumExpr: string,
  additionalWhere: string = '',
  additionalParams: any[] = [],
  label?: string
): Promise<number> {
  try {
    const { sql, params } = buildScopedSumQuery(user, sumExpr, additionalWhere, additionalParams);
    const result = await db.prepare(sql).bind(...params).first<{ v: number }>();
    return Number(result?.v) || 0;
  } catch (e: any) {
    console.error(`[rfq-scope] scopedSum failed${label ? ` (${label})` : ''}:`, e?.message || e);
    return 0;
  }
}
