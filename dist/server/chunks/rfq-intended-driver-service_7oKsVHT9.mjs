globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as DriverValidationError, p as validateRoleUserForCompany, s as getUserDisplayName } from "./project-driver-service_BA0nMf-S.mjs";
//#region src/lib/rfq-intended-driver-service.ts
/**
* RFQ Intended Project Driver Service — Phase 1
* =============================================
*
* Captures, on an RFQ, an OPTIONAL "intended Project Driver" — the person
* Business Development EXPECTS to drive the eventual Project. This is a
* SUGGESTION only and is explicitly NOT authoritative.
*
*     RFQ.intended_project_driver  →  suggestion only  →  Project.project_driver
*                                                          (authoritative, Phase 0)
*
* The authoritative Project Driver continues to live on the PROJECT
* (src/lib/project-driver-service.ts, migration 127). MfgCal is Project-First:
* one Project may contain many RFQs, so different RFQs may name different
* intended drivers and some may name none. This service NEVER writes to the
* Project, NEVER copies intent onto the Project, and NEVER reconciles differing
* RFQ intents — that is deferred to Phase 2 ("Start Project Execution").
*
* The intended driver is composed of a configurable Driver ROLE (from the
* existing `company_roles` foundation, migration 121 — never a hardcoded title)
* plus a Driver USER (the expected person). Both are nullable; the default state
* is "Not Assigned".
*
* Tenant isolation + the role/user relationship are validated by REUSING the
* Phase 0 `validateRoleUserForCompany` helper (no duplicated validation logic).
* The only difference from Phase 0 is the parent-entity existence check: this
* service verifies the RFQ (not a Project) belongs to the company.
*
* Every mutation is audited into `rfq_intended_driver_history` (migration 128) —
* a SEPARATE, RFQ-scoped table so RFQ intent is never conflated with the
* authoritative Project Driver history. It records WHO changed it, the PREVIOUS
* and NEW intended driver, and WHEN.
*
* This service does NOT touch access_type / RBAC, workflow templates (RFQ or
* Project), project_team_mappings, activity ownership, WON behavior, or Project
* status. It is data attached to the RFQ.
*/
function nowTs() {
	return (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
}
/** Fetch a company-scoped RFQ row (intended-driver columns only). */
async function getRfqRow(db, companyId, rfqId) {
	return db.prepare(`SELECT id, company_id,
            intended_project_driver_role_id, intended_project_driver_user_id
       FROM rfqs
      WHERE id = ? AND company_id = ?`).bind(rfqId, companyId).first();
}
async function getRoleName(db, roleId) {
	return (await db.prepare(`SELECT name FROM company_roles WHERE id = ?`).bind(roleId).first())?.name ?? null;
}
async function getUserName(db, userId) {
	return getUserDisplayName(db, userId);
}
async function insertHistory(db, companyId, rfqId, action, from, to, performedBy, reason) {
	await db.prepare(`INSERT INTO rfq_intended_driver_history
       (id, company_id, rfq_id, action,
        from_role_id, from_role_name, from_user_id, from_user_name,
        to_role_id, to_role_name, to_user_id, to_user_name,
        reason, performed_by, performed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(crypto.randomUUID(), companyId, rfqId, action, from.roleId, from.roleName, from.userId, from.userName, to.roleId, to.roleName, to.userId, to.userName, reason ?? null, performedBy, nowTs()).run();
}
/**
* Return the full intended-driver change history for an RFQ (newest first),
* company-scoped. Preserves every transition (assigned → reassigned → …→
* unassigned) so prior intent is never lost.
*/
async function getRfqIntendedDriverHistory(db, companyId, rfqId) {
	const { results } = await db.prepare(`SELECT id, company_id, rfq_id, action,
            from_role_id, from_role_name, from_user_id, from_user_name,
            to_role_id, to_role_name, to_user_id, to_user_name,
            reason, performed_by, performed_at
       FROM rfq_intended_driver_history
      WHERE company_id = ? AND rfq_id = ?
      ORDER BY performed_at DESC, rowid DESC`).bind(companyId, rfqId).all();
	return results || [];
}
/**
* Get the current INTENDED (suggested) Project Driver on an RFQ (role + user,
* resolved with display names). Returns an unassigned driver (nulls,
* is_assigned=false) for RFQs that name no intended driver (the default). Throws
* DriverValidationError('RFQ_NOT_FOUND') if the RFQ is not in the company
* (cross-tenant reads are blocked).
*/
async function getRfqIntendedDriver(db, companyId, rfqId) {
	const rfq = await getRfqRow(db, companyId, rfqId);
	if (!rfq) throw new DriverValidationError("RFQ_NOT_FOUND", `RFQ ${rfqId} not found for company ${companyId}`);
	let roleName = null;
	let userName = null;
	if (rfq.intended_project_driver_role_id) roleName = await getRoleName(db, rfq.intended_project_driver_role_id);
	if (rfq.intended_project_driver_user_id) userName = await getUserName(db, rfq.intended_project_driver_user_id);
	const isAssigned = !!(rfq.intended_project_driver_role_id && rfq.intended_project_driver_user_id);
	return {
		rfq_id: rfq.id,
		company_id: rfq.company_id,
		role_id: rfq.intended_project_driver_role_id,
		role_name: roleName,
		user_id: rfq.intended_project_driver_user_id,
		user_name: userName,
		is_assigned: isAssigned
	};
}
/**
* Core setter: verifies the RFQ belongs to the company, reuses the Phase 0
* role/user + tenant-isolation validation, updates the RFQ's intended-driver
* columns and records a history row. Used by both assign and change; the
* `action` is derived from prior state for accurate audit semantics.
*
* NOTE: this writes ONLY to the `rfqs` row + the RFQ history table. It never
* touches the Project or the authoritative Project Driver.
*/
async function setRfqIntendedDriver(db, companyId, rfqId, input) {
	if (!await getRfqRow(db, companyId, rfqId)) throw new DriverValidationError("RFQ_NOT_FOUND", `RFQ ${rfqId} not found for company ${companyId}`);
	const { roleName, userName } = await validateRoleUserForCompany(db, companyId, input.roleId, input.userId);
	const before = await getRfqIntendedDriver(db, companyId, rfqId);
	const action = before.is_assigned ? "reassigned" : "assigned";
	await db.prepare(`UPDATE rfqs
        SET intended_project_driver_role_id = ?,
            intended_project_driver_user_id = ?,
            updated_at = ?
      WHERE id = ? AND company_id = ?`).bind(input.roleId, input.userId, nowTs(), rfqId, companyId).run();
	await insertHistory(db, companyId, rfqId, action, {
		roleId: before.role_id,
		roleName: before.role_name,
		userId: before.user_id,
		userName: before.user_name
	}, {
		roleId: input.roleId,
		roleName,
		userId: input.userId,
		userName
	}, input.performedBy, input.reason ?? null);
	return getRfqIntendedDriver(db, companyId, rfqId);
}
/**
* Assign an intended Project Driver (role + user) to an RFQ. Intended for the
* first capture on an RFQ with no intended driver, but is idempotent-safe: if an
* intended driver already exists this behaves like a change (history action =
* 'reassigned').
*/
async function assignRfqIntendedDriver(db, companyId, rfqId, input) {
	return setRfqIntendedDriver(db, companyId, rfqId, input);
}
/**
* Remove the RFQ's intended Project Driver (set back to NULL / "Not Assigned")
* with an audit record. No-op (no history) if the RFQ already has no intended
* driver. Throws RFQ_NOT_FOUND for a cross-tenant/unknown RFQ.
*/
async function removeRfqIntendedDriver(db, companyId, rfqId, performedBy, reason) {
	const before = await getRfqIntendedDriver(db, companyId, rfqId);
	if (!before.role_id && !before.user_id) return before;
	await db.prepare(`UPDATE rfqs
        SET intended_project_driver_role_id = NULL,
            intended_project_driver_user_id = NULL,
            updated_at = ?
      WHERE id = ? AND company_id = ?`).bind(nowTs(), rfqId, companyId).run();
	await insertHistory(db, companyId, rfqId, "unassigned", {
		roleId: before.role_id,
		roleName: before.role_name,
		userId: before.user_id,
		userName: before.user_name
	}, {
		roleId: null,
		roleName: null,
		userId: null,
		userName: null
	}, performedBy, reason ?? null);
	return getRfqIntendedDriver(db, companyId, rfqId);
}
//#endregion
export { removeRfqIntendedDriver as i, getRfqIntendedDriver as n, getRfqIntendedDriverHistory as r, assignRfqIntendedDriver as t };
