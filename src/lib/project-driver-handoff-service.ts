/**
 * Project Lead Execution Handoff Service — Phase 2.5 (revised)
 * ===========================================================
 *
 * Closes the operational gap between an RFQ being WON and a Project being taken
 * into execution by its Project Lead:
 *
 *     Project Lead set (at creation)  →  RFQ WON  →  Start Project Execution  →  ACTIVE
 *
 * SOURCE OF TRUTH (revised design)
 * --------------------------------
 * The "Project Lead" is the single accountable person for a project. It is the
 * SAME authoritative record as the Phase 0 Project Driver — it lives on the
 * PROJECT (`projects.project_driver_role_id` / `projects.project_driver_user_id`)
 * and is captured at PROJECT CREATION (optional) or confirmed at Start Execution.
 *
 * RFQs are purely commercial and no longer carry any driver/lead field. So the
 * pre-execution handoff and the scoped `start_execution` authorization now derive
 * from the PROJECT LEAD on the project — NOT from any RFQ field. The linked WON
 * RFQ only signals commercial eligibility (the project may now be executed); it
 * does not decide WHO leads.
 *
 * A project is a pending execution handoff for a user when ALL hold:
 *     Project.status = planning
 *     AND Project has at least one linked RFQ with status = won
 *     AND Project.project_driver_user_id = the current user (the Project Lead)
 * plus the lead relationship is still valid (user active, role active, user still
 * holds the role) for the scoped activation authorization.
 *
 * This removes the previous multi-RFQ "ambiguous intended drivers" problem
 * entirely: the lead is singular on the project, so there is exactly one eligible
 * person by construction.
 *
 * This module is READ-ONLY. It never writes the project lead, never changes
 * RFQ/Project status. Assignment happens at project creation or during the
 * existing Phase 2 activation. It does not touch access_type, workflow templates,
 * project_team_mappings, or activity ownership.
 *
 * Every query is company-scoped; identity always comes from the authenticated
 * caller, never the browser.
 */

// ─── Constants ────────────────────────────────────────────────────────────────

/** Only PLANNING projects can be awaiting execution activation. */
export const HANDOFF_PROJECT_STATUS = 'planning';
/** The RFQ commercial outcome that makes a Project eligible for activation. */
export const HANDOFF_RFQ_STATUS = 'won';
/** Cap the number of pending handoffs returned to keep the query bounded. */
const MAX_PENDING_HANDOFFS = 100;

/**
 * The `users` table shape varies across deployments (production `name`/`status`
 * vs legacy `first_name`/`last_name`/`is_active`). Resolve portable name/active
 * expressions once per call so this READ-ONLY service never hits a
 * "no such column: first_name" error on production. Mirrors
 * project-driver-service.resolveUserColumns (kept local to preserve this
 * module's self-contained, import-free design).
 */
async function resolveUserColumns(db: D1Database): Promise<{ name: string; active: string }> {
  let cols: string[] = [];
  try {
    const res = await db.prepare(`PRAGMA table_info(users)`).all<{ name: string }>();
    cols = (res.results || []).map((c) => c.name);
  } catch { cols = []; }
  const has = (c: string) => cols.includes(c);
  const name = has('name')
    ? `name`
    : (has('first_name') || has('last_name'))
      ? `trim(coalesce(first_name,'') || ' ' || coalesce(last_name,''))`
      : `''`;
  const active = has('is_active')
    ? `is_active`
    : has('status')
      ? `CASE WHEN status IS NULL OR status = 'active' THEN 1 ELSE 0 END`
      : `1`;
  return { name, active };
}

// ─── Types ────────────────────────────────────────────────────────────────────

/**
 * The outcome of resolving the activation handoff for a single Project. Exactly
 * one of the following applies:
 *   - eligible=false, reason describes why (not planning / no won rfq / no lead).
 *   - eligible=true with the project lead (role + user) and the WON RFQ that
 *     signalled commercial eligibility (for display context).
 */
export interface ActivationHandoff {
  project_id: string;
  /** True only when the project is planning, has a WON RFQ, and names a lead. */
  eligible: boolean;
  /** Why the project is not eligible via the lead path. Undefined when eligible. */
  ineligible_reason?:
    | 'PROJECT_NOT_PLANNING'
    | 'NO_WON_RFQ'
    | 'NO_PROJECT_LEAD';
  /** A WON RFQ under the project (for display context: number/value). */
  rfq_id: string | null;
  rfq_number: string | null;
  /** The Project Lead named on the project (role + user). */
  lead_role_id: string | null;
  lead_user_id: string | null;
}

/** A pending execution handoff card for the My Work "Project Execution Pending". */
export interface PendingExecutionHandoff {
  project_id: string;
  project_number: string;
  project_name: string;
  project_status: string;
  customer_id: string | null;
  customer_name: string | null;
  rfq_id: string;
  rfq_number: string;
  rfq_value: number | null;
  rfq_currency: string | null;
  lead_role_id: string;
  lead_role_name: string | null;
  lead_user_id: string;
  lead_user_name: string | null;
  template_id: string | null;
  template_name: string | null;
  calendar_id: string | null;
  calendar_name: string | null;
  proposed_start_date: string | null;
}

// ─── Internal row types ───────────────────────────────────────────────────────

interface ProjectLeadRow {
  id: string;
  company_id: string;
  status: string;
  lead_role_id: string | null;
  lead_user_id: string | null;
}

// ─── Core resolver (SINGLE source of truth) ───────────────────────────────────

/**
 * Resolve the activation handoff for one Project. Company-scoped.
 *
 * Steps:
 *   1. Project must exist in this company and be PLANNING.
 *   2. The project must have at least one linked WON RFQ (commercial eligibility).
 *   3. The project must name a Project Lead (role AND user) — that person is the
 *      eligible activator.
 *
 * Returns an ActivationHandoff. Never throws for a missing project — returns
 * eligible=false. (Cross-tenant projects simply don't match.)
 */
export async function resolveActivationHandoff(
  db: D1Database,
  companyId: string,
  projectId: string,
): Promise<ActivationHandoff> {
  const notEligible = (
    reason: ActivationHandoff['ineligible_reason'],
    rfqId: string | null = null,
    rfqNumber: string | null = null,
  ): ActivationHandoff => ({
    project_id: projectId,
    eligible: false,
    ineligible_reason: reason,
    rfq_id: rfqId,
    rfq_number: rfqNumber,
    lead_role_id: null,
    lead_user_id: null,
  });

  if (!companyId || !projectId) return notEligible('PROJECT_NOT_PLANNING');

  const project = await db.prepare(
    `SELECT id, company_id, status,
            project_driver_role_id AS lead_role_id,
            project_driver_user_id AS lead_user_id
       FROM projects WHERE id = ? AND company_id = ?`,
  ).bind(projectId, companyId).first<ProjectLeadRow>();

  if (!project) return notEligible('PROJECT_NOT_PLANNING');
  if (project.status !== HANDOFF_PROJECT_STATUS) return notEligible('PROJECT_NOT_PLANNING');

  // Commercial eligibility: at least one WON RFQ under the project. Pick the
  // oldest WON RFQ deterministically for display context (value/number).
  const wonRfq = await db.prepare(
    `SELECT id, rfq_number FROM rfqs
      WHERE project_id = ? AND company_id = ? AND status = ?
      ORDER BY created_at ASC, id ASC
      LIMIT 1`,
  ).bind(projectId, companyId, HANDOFF_RFQ_STATUS).first<{ id: string; rfq_number: string }>();

  if (!wonRfq) return notEligible('NO_WON_RFQ');

  // The Project Lead must be fully named (role AND user).
  if (!project.lead_role_id || !project.lead_user_id) {
    return notEligible('NO_PROJECT_LEAD', wonRfq.id, wonRfq.rfq_number);
  }

  return {
    project_id: projectId,
    eligible: true,
    rfq_id: wonRfq.id,
    rfq_number: wonRfq.rfq_number,
    lead_role_id: project.lead_role_id,
    lead_user_id: project.lead_user_id,
  };
}

// ─── Scoped activation authorization ──────────────────────────────────────────

/** Reasons the Project-Lead activation path is denied for a user/project. */
export type HandoffAuthDenyReason =
  | 'PROJECT_NOT_PLANNING'
  | 'NO_WON_RFQ'
  | 'NO_PROJECT_LEAD'
  | 'NOT_PROJECT_LEAD'   // the current user is not the project lead
  | 'ROLE_NOT_HELD'      // the user no longer holds the lead role
  | 'USER_INACTIVE'      // the user is deactivated
  | 'ROLE_INACTIVE';     // the lead role is inactive

export interface HandoffAuthResult {
  /** True only when the current user MAY start execution via the scoped path. */
  authorized: boolean;
  reason?: HandoffAuthDenyReason;
  handoff?: ActivationHandoff;
}

/**
 * Determine whether the CURRENT SESSION USER may start execution of a specific
 * Project through the SCOPED Project-Lead path.
 *
 * Re-validates EVERYTHING server-side at activation time (never trusting the
 * browser / the My Work card): project is planning + in the caller's company,
 * has a WON RFQ, names the current user as its lead, the user is active, the lead
 * role is active, and the user still holds that role. Robust against a lead
 * changed after page load, a deactivated user, a removed role, cross-company
 * manipulation, and a stale handoff. Performs NO writes.
 */
export async function authorizeIntendedDriverActivation(
  db: D1Database,
  companyId: string,
  projectId: string,
  userId: string,
): Promise<HandoffAuthResult> {
  const handoff = await resolveActivationHandoff(db, companyId, projectId);
  if (!handoff.eligible) {
    return { authorized: false, reason: handoff.ineligible_reason as HandoffAuthDenyReason, handoff };
  }

  // The current session user MUST be the project lead.
  if (handoff.lead_user_id !== userId) {
    return { authorized: false, reason: 'NOT_PROJECT_LEAD', handoff };
  }

  // Re-validate the user is active + in this company.
  const uc = await resolveUserColumns(db);
  const userRow = await db.prepare(
    `SELECT id, ${uc.active} AS is_active FROM users WHERE id = ? AND company_id = ?`,
  ).bind(userId, companyId).first<{ id: string; is_active: number }>();
  if (!userRow) return { authorized: false, reason: 'NOT_PROJECT_LEAD', handoff };
  if (userRow.is_active !== 1) return { authorized: false, reason: 'USER_INACTIVE', handoff };

  // Re-validate the lead ROLE is active + in this company.
  const roleId = handoff.lead_role_id!;
  const roleRow = await db.prepare(
    `SELECT id, is_active FROM company_roles WHERE id = ? AND company_id = ?`,
  ).bind(roleId, companyId).first<{ id: string; is_active: number }>();
  if (!roleRow) return { authorized: false, reason: 'ROLE_INACTIVE', handoff };
  if (roleRow.is_active !== 1) return { authorized: false, reason: 'ROLE_INACTIVE', handoff };

  // Re-validate the user STILL holds that role (user_roles).
  const heldRole = await db.prepare(
    `SELECT 1 AS held FROM user_roles
      WHERE company_id = ? AND user_id = ? AND role_id = ?
      LIMIT 1`,
  ).bind(companyId, userId, roleId).first<{ held: number }>();
  if (!heldRole) return { authorized: false, reason: 'ROLE_NOT_HELD', handoff };

  return { authorized: true, handoff };
}

// ─── My Work: Project Execution Pending ───────────────────────────────────────

/**
 * Return the PENDING execution handoffs for the CURRENT SESSION USER — the
 * "Project Execution Pending" surface in the generic My Work workspace.
 *
 * A Project appears when ALL hold:
 *   - Project.status = planning,
 *   - the project has a linked RFQ with status = won,
 *   - Project.project_driver_user_id = the current session user (the lead).
 *
 * Everything is company-scoped. The user identity comes from the authenticated
 * session — NEVER from the browser (the caller passes locals.user).
 *
 * Efficient + company-scoped: a single indexed query finds planning projects led
 * by the user that have a WON RFQ, pulling customer / template / calendar names
 * and the oldest WON RFQ's value in one pass (no N+1). Bounded by
 * MAX_PENDING_HANDOFFS.
 */
export async function getPendingExecutionHandoffs(
  db: D1Database,
  companyId: string,
  userId: string,
): Promise<PendingExecutionHandoff[]> {
  if (!companyId || !userId) return [];

  const { results: rows = [] } = await db.prepare(
    `SELECT
        p.id                       AS project_id,
        p.project_number           AS project_number,
        p.project_name             AS project_name,
        p.status                   AS project_status,
        p.customer_id              AS customer_id,
        cu.company_name            AS customer_name,
        p.source_template_id       AS template_id,
        pt.template_name           AS template_name,
        p.calendar_id              AS calendar_id,
        cal.calendar_name          AS calendar_name,
        p.planned_start_date       AS proposed_start_date,
        p.project_driver_role_id   AS lead_role_id,
        p.project_driver_user_id   AS lead_user_id,
        r.id                       AS rfq_id,
        r.rfq_number               AS rfq_number,
        COALESCE(r.total_quote_value, r.estimated_value) AS rfq_value,
        r.currency_code            AS rfq_currency
      FROM projects p
      JOIN rfqs r
        ON r.project_id = p.id
       AND r.company_id = p.company_id
       AND r.status = ?
      LEFT JOIN customers cu ON cu.id = p.customer_id AND cu.company_id = p.company_id
      LEFT JOIN project_templates pt ON pt.id = p.source_template_id AND pt.company_id = p.company_id
      LEFT JOIN calendar_master cal ON cal.id = p.calendar_id AND cal.company_id = p.company_id
      WHERE p.company_id = ?
        AND p.status = ?
        AND p.project_driver_user_id = ?
      ORDER BY p.project_number ASC, r.created_at ASC
      LIMIT ${MAX_PENDING_HANDOFFS}`,
  ).bind(HANDOFF_RFQ_STATUS, companyId, HANDOFF_PROJECT_STATUS, userId)
    .all<PendingExecutionHandoff & { lead_role_id: string; lead_user_id: string }>();

  if (rows.length === 0) return [];

  // Dedupe to one card per project (a project may have several WON RFQs; the
  // oldest is used for value/number via the ORDER BY above).
  const out: PendingExecutionHandoff[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    if (seen.has(row.project_id)) continue;
    seen.add(row.project_id);
    if (!row.lead_role_id || !row.lead_user_id) continue; // must have a full lead
    out.push({
      project_id: row.project_id,
      project_number: row.project_number,
      project_name: row.project_name,
      project_status: row.project_status,
      customer_id: row.customer_id,
      customer_name: row.customer_name,
      rfq_id: row.rfq_id,
      rfq_number: row.rfq_number,
      rfq_value: row.rfq_value ?? null,
      rfq_currency: row.rfq_currency ?? null,
      lead_role_id: row.lead_role_id,
      lead_role_name: null,
      lead_user_id: row.lead_user_id,
      lead_user_name: null,
      template_id: row.template_id ?? null,
      template_name: row.template_name ?? null,
      calendar_id: row.calendar_id ?? null,
      calendar_name: row.calendar_name ?? null,
      proposed_start_date: row.proposed_start_date ?? null,
    });
  }

  // Enrich the (small, bounded) result set with role/user display names.
  const ucOut = await resolveUserColumns(db);
  for (const h of out) {
    const [roleRow, userRow] = await Promise.all([
      db.prepare(`SELECT name FROM company_roles WHERE id = ? AND company_id = ?`).bind(h.lead_role_id, companyId).first<{ name: string }>(),
      db.prepare(`SELECT ${ucOut.name} AS name FROM users WHERE id = ? AND company_id = ?`).bind(h.lead_user_id, companyId).first<{ name: string }>(),
    ]);
    h.lead_role_name = roleRow?.name ?? null;
    h.lead_user_name = userRow?.name && userRow.name.trim() ? userRow.name : null;
  }

  return out;
}
