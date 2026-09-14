globalThis.process ??= {};
globalThis.process.env ??= {};
//#region src/lib/project-driver-handoff-service.ts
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
/** Only PLANNING projects can be awaiting execution activation. */
var HANDOFF_PROJECT_STATUS = "planning";
/** Cap the number of pending handoffs returned to keep the query bounded. */
var MAX_PENDING_HANDOFFS = 100;
/**
* The `users` table shape varies across deployments (production `name`/`status`
* vs legacy `first_name`/`last_name`/`is_active`). Resolve portable name/active
* expressions once per call so this READ-ONLY service never hits a
* "no such column: first_name" error on production. Mirrors
* project-driver-service.resolveUserColumns (kept local to preserve this
* module's self-contained, import-free design).
*/
async function resolveUserColumns(db) {
	let cols = [];
	try {
		cols = ((await db.prepare(`PRAGMA table_info(users)`).all()).results || []).map((c) => c.name);
	} catch {
		cols = [];
	}
	const has = (c) => cols.includes(c);
	return {
		name: has("name") ? `name` : has("first_name") || has("last_name") ? `trim(coalesce(first_name,'') || ' ' || coalesce(last_name,''))` : `''`,
		active: has("is_active") ? `is_active` : has("status") ? `CASE WHEN status IS NULL OR status = 'active' THEN 1 ELSE 0 END` : `1`
	};
}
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
async function resolveActivationHandoff(db, companyId, projectId) {
	const notEligible = (reason, rfqId = null, rfqNumber = null) => ({
		project_id: projectId,
		eligible: false,
		ineligible_reason: reason,
		rfq_id: rfqId,
		rfq_number: rfqNumber,
		lead_role_id: null,
		lead_user_id: null
	});
	if (!companyId || !projectId) return notEligible("PROJECT_NOT_PLANNING");
	const project = await db.prepare(`SELECT id, company_id, status,
            project_driver_role_id AS lead_role_id,
            project_driver_user_id AS lead_user_id
       FROM projects WHERE id = ? AND company_id = ?`).bind(projectId, companyId).first();
	if (!project) return notEligible("PROJECT_NOT_PLANNING");
	if (project.status !== "planning") return notEligible("PROJECT_NOT_PLANNING");
	const wonRfq = await db.prepare(`SELECT id, rfq_number FROM rfqs
      WHERE project_id = ? AND company_id = ? AND status = ?
      ORDER BY created_at ASC, id ASC
      LIMIT 1`).bind(projectId, companyId, "won").first();
	if (!wonRfq) return notEligible("NO_WON_RFQ");
	if (!project.lead_role_id || !project.lead_user_id) return notEligible("NO_PROJECT_LEAD", wonRfq.id, wonRfq.rfq_number);
	return {
		project_id: projectId,
		eligible: true,
		rfq_id: wonRfq.id,
		rfq_number: wonRfq.rfq_number,
		lead_role_id: project.lead_role_id,
		lead_user_id: project.lead_user_id
	};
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
async function authorizeIntendedDriverActivation(db, companyId, projectId, userId) {
	const handoff = await resolveActivationHandoff(db, companyId, projectId);
	if (!handoff.eligible) return {
		authorized: false,
		reason: handoff.ineligible_reason,
		handoff
	};
	if (handoff.lead_user_id !== userId) return {
		authorized: false,
		reason: "NOT_PROJECT_LEAD",
		handoff
	};
	const uc = await resolveUserColumns(db);
	const userRow = await db.prepare(`SELECT id, ${uc.active} AS is_active FROM users WHERE id = ? AND company_id = ?`).bind(userId, companyId).first();
	if (!userRow) return {
		authorized: false,
		reason: "NOT_PROJECT_LEAD",
		handoff
	};
	if (userRow.is_active !== 1) return {
		authorized: false,
		reason: "USER_INACTIVE",
		handoff
	};
	const roleId = handoff.lead_role_id;
	const roleRow = await db.prepare(`SELECT id, is_active FROM company_roles WHERE id = ? AND company_id = ?`).bind(roleId, companyId).first();
	if (!roleRow) return {
		authorized: false,
		reason: "ROLE_INACTIVE",
		handoff
	};
	if (roleRow.is_active !== 1) return {
		authorized: false,
		reason: "ROLE_INACTIVE",
		handoff
	};
	if (!await db.prepare(`SELECT 1 AS held FROM user_roles
      WHERE company_id = ? AND user_id = ? AND role_id = ?
      LIMIT 1`).bind(companyId, userId, roleId).first()) return {
		authorized: false,
		reason: "ROLE_NOT_HELD",
		handoff
	};
	return {
		authorized: true,
		handoff
	};
}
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
async function getPendingExecutionHandoffs(db, companyId, userId) {
	if (!companyId || !userId) return [];
	const { results: rows = [] } = await db.prepare(`SELECT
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
      LIMIT ${MAX_PENDING_HANDOFFS}`).bind("won", companyId, HANDOFF_PROJECT_STATUS, userId).all();
	if (rows.length === 0) return [];
	const out = [];
	const seen = /* @__PURE__ */ new Set();
	for (const row of rows) {
		if (seen.has(row.project_id)) continue;
		seen.add(row.project_id);
		if (!row.lead_role_id || !row.lead_user_id) continue;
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
			proposed_start_date: row.proposed_start_date ?? null
		});
	}
	const ucOut = await resolveUserColumns(db);
	for (const h of out) {
		const [roleRow, userRow] = await Promise.all([db.prepare(`SELECT name FROM company_roles WHERE id = ? AND company_id = ?`).bind(h.lead_role_id, companyId).first(), db.prepare(`SELECT ${ucOut.name} AS name FROM users WHERE id = ? AND company_id = ?`).bind(h.lead_user_id, companyId).first()]);
		h.lead_role_name = roleRow?.name ?? null;
		h.lead_user_name = userRow?.name && userRow.name.trim() ? userRow.name : null;
	}
	return out;
}
//#endregion
export { getPendingExecutionHandoffs as n, authorizeIntendedDriverActivation as t };
