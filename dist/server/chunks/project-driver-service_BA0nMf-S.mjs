globalThis.process ??= {};
globalThis.process.env ??= {};
import "./rbac_CovylN5n.mjs";
//#region src/lib/role-model.ts
/**
* Get the company_roles assigned to a user (company-scoped). Joins user_roles →
* company_roles and returns each role plus the assignment's is_primary flag.
*/
async function getUserCompanyRoles(db, companyId, userId) {
	const { results } = await db.prepare(`SELECT cr.id, cr.company_id, cr.name, cr.role_category, cr.description,
            cr.department_id, cr.compat_access_type, cr.is_system, cr.is_active,
            cr.created_at, cr.updated_at, ur.is_primary
       FROM user_roles ur
       JOIN company_roles cr ON cr.id = ur.role_id AND cr.company_id = ur.company_id
      WHERE ur.company_id = ? AND ur.user_id = ? AND cr.is_active = 1
      ORDER BY ur.is_primary DESC, cr.name ASC`).bind(companyId, userId).all();
	return results || [];
}
//#endregion
//#region src/lib/project-driver-service.ts
/**
* Project Driver Service — Foundation (Phase 0)
* =============================================
*
* The Project Driver is the SINGLE person accountable for driving an overall
* Project. MfgCal is Project-First (one Project may contain many RFQs), so the
* authoritative Driver lives on the PROJECT — never on an RFQ. It is composed of
* a configurable Driver ROLE (sourced from the existing `company_roles`
* foundation, migration 121 — never a hardcoded title) plus a Driver USER (the
* accountable person).
*
* The Project Driver is DISTINCT from RFQ Owner, Department/Team Owner (see
* `project_team_mappings`) and Activity Owner. It sits ABOVE those layers as an
* accountability/oversight concept and does NOT auto-own departments or
* activities. It is NOT a permission tier — it does not touch `access_type` or
* RBAC.
*
* This module provides the clean service boundary that later phases build on:
*   - getProjectDriver
*   - assignProjectDriver   (unassigned -> assigned)
*   - changeProjectDriver   (assigned -> different driver, i.e. reassignment)
*   - unassignProjectDriver (assigned -> unassigned)
*   - getProjectDriverHistory
*
* Every mutation is fully audited into `project_driver_history` (migration 127),
* preserving Project / previous driver / new driver / changed_by / changed_at /
* reason — reusing the existing `activity_assignment_history` audit shape.
*
* Conventions match src/lib/role-model.ts: async fns taking (db, companyId, …);
* crypto.randomUUID() ids; space-separated timestamp; every query company-scoped
* so a caller can never read/write another company's data.
*/
/** Structured validation error so callers can map to HTTP 400/403 as needed. */
var DriverValidationError = class extends Error {
	code;
	constructor(code, message) {
		super(message);
		this.name = "DriverValidationError";
		this.code = code;
	}
};
function nowTs() {
	return (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
}
/** Fetch a company-scoped project row (driver columns only). */
async function getProjectRow(db, companyId, projectId) {
	return db.prepare(`SELECT id, company_id, status, project_driver_role_id, project_driver_user_id
       FROM projects
      WHERE id = ? AND company_id = ?`).bind(projectId, companyId).first();
}
async function getRoleRow(db, roleId) {
	return db.prepare(`SELECT id, company_id, name, is_active FROM company_roles WHERE id = ?`).bind(roleId).first();
}
/**
* The `users` table shape differs across MfgCal deployments:
*   - production runtime: `name` (single column) + `status` ('active' | …)
*   - some seed/test fixtures: `first_name` + `last_name` + `is_active` (0/1)
* SQLite errors at prepare time if a SELECT references a column that does not
* exist, so we cannot blindly COALESCE across both sets. Instead we introspect
* the columns ONCE and build a portable name/active expression. This keeps the
* Phase 0 driver validation working on production (fixes the "no such column:
* first_name" project-creation error) WITHOUT breaking fixtures that use the
* legacy first_name/last_name/is_active shape.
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
* Resolve a single user's display name portably across the two `users` schemas
* (production `name` vs legacy `first_name`/`last_name`). Shared by the RFQ
* intended-driver and workspace services so they all read names the same way and
* never hit a "no such column: first_name" error on production.
*/
async function getUserDisplayName(db, userId, companyId) {
	const { name } = await resolveUserColumns(db);
	const sql = companyId ? `SELECT ${name} AS name FROM users WHERE id = ? AND company_id = ?` : `SELECT ${name} AS name FROM users WHERE id = ?`;
	return (await (companyId ? db.prepare(sql).bind(userId, companyId) : db.prepare(sql).bind(userId)).first())?.name ?? null;
}
/**
* Portable SQL expression yielding a user's display name for a given table
* alias (e.g. `u`), usable inside JOIN queries. Works on both users schemas.
*/
async function userNameExpr(db, alias) {
	const { name } = await resolveUserColumns(db);
	if (name === `name`) return `${alias}.name`;
	if (name === `''`) return `''`;
	return `trim(coalesce(${alias}.first_name,'') || ' ' || coalesce(${alias}.last_name,''))`;
}
async function getUserRow(db, userId) {
	const { name, active } = await resolveUserColumns(db);
	return db.prepare(`SELECT id, company_id,
            ${name} AS name,
            ${active} AS is_active
       FROM users WHERE id = ?`).bind(userId).first();
}
/**
* Validate a (role, user) driver pairing for a company — the tenant-isolation +
* role-model checks that are IDENTICAL whether the driver is being captured on a
* Project (authoritative) or an RFQ (intended). Enforces:
*   - role + user ids present
*   - role exists, belongs to the company, is active
*   - user exists, belongs to the company, is active
*   - the user actually holds the given company_role (user/role relationship is
*     valid per the existing role model, via user_roles)
*   - no assignment can cross tenants (company mismatch throws)
*
* Does NOT check any parent entity (project/rfq) — the caller is responsible for
* verifying the parent belongs to the company first. Returns the resolved
* role/user display names on success; throws DriverValidationError otherwise.
*
* Shared so the RFQ intended-driver service reuses the EXACT same role/user
* validation as the Phase 0 Project Driver service (no duplicated logic).
*/
async function validateRoleUserForCompany(db, companyId, roleId, userId) {
	if (!companyId || !roleId || !userId) throw new DriverValidationError("MISSING_FIELDS", "companyId, roleId and userId are all required");
	const role = await getRoleRow(db, roleId);
	if (!role) throw new DriverValidationError("ROLE_NOT_FOUND", `Driver role ${roleId} does not exist`);
	if (role.company_id !== companyId) throw new DriverValidationError("ROLE_WRONG_COMPANY", `Driver role ${roleId} belongs to a different company`);
	if (role.is_active !== 1) throw new DriverValidationError("ROLE_INACTIVE", `Driver role ${roleId} is inactive`);
	const user = await getUserRow(db, userId);
	if (!user) throw new DriverValidationError("USER_NOT_FOUND", `Driver user ${userId} does not exist`);
	if (user.company_id !== companyId) throw new DriverValidationError("USER_WRONG_COMPANY", `Driver user ${userId} belongs to a different company`);
	if (user.is_active !== 1) throw new DriverValidationError("USER_INACTIVE", `Driver user ${userId} is inactive`);
	if (!(await getUserCompanyRoles(db, companyId, userId)).some((r) => r.id === roleId)) throw new DriverValidationError("USER_ROLE_MISMATCH", `User ${userId} does not hold role ${roleId}; assign the role first (user_roles)`);
	return {
		roleName: role.name,
		userName: user.name
	};
}
/**
* Validate a (project, role, user) driver assignment for a company. Enforces:
*   - all ids present
*   - project exists AND belongs to the company
*   - role exists, belongs to the company, is active
*   - user exists, belongs to the company, is active
*   - the user actually holds the given company_role (user/role relationship is
*     valid per the existing role model, via user_roles)
*   - no assignment can cross tenants (company mismatch throws)
*
* Returns the resolved role/user display names on success. Throws
* DriverValidationError otherwise.
*/
async function validateDriverAssignment(db, companyId, projectId, roleId, userId) {
	if (!companyId || !projectId || !roleId || !userId) throw new DriverValidationError("MISSING_FIELDS", "companyId, projectId, roleId and userId are all required");
	if (!await getProjectRow(db, companyId, projectId)) throw new DriverValidationError("PROJECT_NOT_FOUND", `Project ${projectId} not found for company ${companyId}`);
	return validateRoleUserForCompany(db, companyId, roleId, userId);
}
async function insertHistory(db, companyId, projectId, action, from, to, performedBy, reason) {
	await db.prepare(`INSERT INTO project_driver_history
       (id, company_id, project_id, action,
        from_role_id, from_role_name, from_user_id, from_user_name,
        to_role_id, to_role_name, to_user_id, to_user_name,
        reason, performed_by, performed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(crypto.randomUUID(), companyId, projectId, action, from.roleId, from.roleName, from.userId, from.userName, to.roleId, to.roleName, to.userId, to.userName, reason ?? null, performedBy, nowTs()).run();
}
/**
* Return the full driver change history for a project (newest first),
* company-scoped. Preserves every state transition (assigned → reassigned →
* reassigned → unassigned) so prior ownership is never lost.
*/
async function getProjectDriverHistory(db, companyId, projectId) {
	const { results } = await db.prepare(`SELECT id, company_id, project_id, action,
            from_role_id, from_role_name, from_user_id, from_user_name,
            to_role_id, to_role_name, to_user_id, to_user_name,
            reason, performed_by, performed_at
       FROM project_driver_history
      WHERE company_id = ? AND project_id = ?
      ORDER BY performed_at DESC, rowid DESC`).bind(companyId, projectId).all();
	return results || [];
}
/**
* Get the current authoritative Project Driver (role + user, resolved with
* display names). Returns an unassigned driver (nulls, is_assigned=false) for
* existing/planning projects that were backfilled to NULL. Throws
* DriverValidationError('PROJECT_NOT_FOUND') if the project is not in the
* company (cross-tenant reads are blocked).
*/
async function getProjectDriver(db, companyId, projectId) {
	const project = await getProjectRow(db, companyId, projectId);
	if (!project) throw new DriverValidationError("PROJECT_NOT_FOUND", `Project ${projectId} not found for company ${companyId}`);
	let roleName = null;
	let userName = null;
	if (project.project_driver_role_id) roleName = (await getRoleRow(db, project.project_driver_role_id))?.name ?? null;
	if (project.project_driver_user_id) userName = (await getUserRow(db, project.project_driver_user_id))?.name ?? null;
	const isAssigned = !!(project.project_driver_role_id && project.project_driver_user_id);
	return {
		project_id: project.id,
		company_id: project.company_id,
		role_id: project.project_driver_role_id,
		role_name: roleName,
		user_id: project.project_driver_user_id,
		user_name: userName,
		is_assigned: isAssigned
	};
}
/**
* Core setter: validates, updates the project's driver columns and records a
* history row. Used by both assign and change. The `action` is derived from the
* prior state so callers get accurate audit semantics regardless of entry point.
*/
async function setProjectDriver(db, companyId, projectId, input) {
	const { roleName, userName } = await validateDriverAssignment(db, companyId, projectId, input.roleId, input.userId);
	const before = await getProjectDriver(db, companyId, projectId);
	const action = before.is_assigned ? "reassigned" : "assigned";
	await db.prepare(`UPDATE projects
        SET project_driver_role_id = ?, project_driver_user_id = ?,
            updated_by = ?, updated_at = ?
      WHERE id = ? AND company_id = ?`).bind(input.roleId, input.userId, input.performedBy, nowTs(), projectId, companyId).run();
	await insertHistory(db, companyId, projectId, action, {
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
	return getProjectDriver(db, companyId, projectId);
}
/**
* Assign a Project Driver (role + user). Intended for the first assignment on a
* currently-unassigned project, but is idempotent-safe: if a driver already
* exists this behaves like a reassignment (history action = 'reassigned').
*/
async function assignProjectDriver(db, companyId, projectId, input) {
	return setProjectDriver(db, companyId, projectId, input);
}
/**
* Unassign the Project Driver (set back to NULL) with an audit record. No-op (no
* history) if the project already has no driver. Throws PROJECT_NOT_FOUND for a
* cross-tenant/unknown project.
*/
async function unassignProjectDriver(db, companyId, projectId, performedBy, reason) {
	const before = await getProjectDriver(db, companyId, projectId);
	if (!before.role_id && !before.user_id) return before;
	await db.prepare(`UPDATE projects
        SET project_driver_role_id = NULL, project_driver_user_id = NULL,
            updated_by = ?, updated_at = ?
      WHERE id = ? AND company_id = ?`).bind(performedBy, nowTs(), projectId, companyId).run();
	await insertHistory(db, companyId, projectId, "unassigned", {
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
	return getProjectDriver(db, companyId, projectId);
}
/** The canonical audit reason recorded for the activation-time driver assignment. */
var ACTIVATION_DRIVER_REASON = "Project Execution Activated";
/**
* VALIDATE-ONLY driver check for activation. Runs the exact same tenant-isolation
* + role/user relationship validation as an assignment (validateDriverAssignment)
* but performs NO write. Call this FIRST, before any activation side effects, so
* an invalid/cross-tenant/missing driver aborts activation cleanly (roadmap §6).
*
* Throws DriverValidationError (MISSING_FIELDS / PROJECT_NOT_FOUND /
* ROLE_* / USER_* / USER_ROLE_MISMATCH) on any problem; resolves the display
* names on success.
*/
async function validateDriverForActivation(db, companyId, projectId, roleId, userId) {
	return validateDriverAssignment(db, companyId, projectId, roleId, userId);
}
/**
* Assign the confirmed authoritative Project Driver as part of execution
* activation. This is a thin, intention-revealing wrapper over the Phase 0
* setProjectDriver path (same projects columns + same project_driver_history),
* stamping the fixed activation reason so the audit clearly reads
* "Project Execution Activated".
*
* Idempotency / re-activation safety (roadmap §19): if the project ALREADY has a
* fully-assigned driver, this is a no-op that returns the existing driver and
* writes NO new history row — Start Project Execution must never silently
* reassign or duplicate driver-history on an already-driven project. Driver
* changes are a Phase 3 concern.
*
* MUST be called INSIDE the activation transaction boundary so a later failure
* rolls it back via the caller's cleanup (see the API's start_execution catch).
*/
async function assignDriverForActivation(db, companyId, projectId, input) {
	const before = await getProjectDriver(db, companyId, projectId);
	if (before.is_assigned) return {
		driver: before,
		assigned: false
	};
	return {
		driver: await setProjectDriver(db, companyId, projectId, {
			roleId: input.roleId,
			userId: input.userId,
			performedBy: input.performedBy,
			reason: input.reason ?? "Project Execution Activated"
		}),
		assigned: true
	};
}
/** The action recorded in history for an intentional post-activation change. */
var REASSIGNMENT_ACTION = "reassigned";
/** Project statuses in which a Project Driver reassignment is permitted. */
var REASSIGNABLE_PROJECT_STATUSES = ["active"];
/**
* Return whether a project status is eligible for a Phase 3 driver reassignment.
* Uses the real project status model (active/executing) — does not invent a new
* status (roadmap §5).
*/
function isProjectStatusReassignable(status) {
	return REASSIGNABLE_PROJECT_STATUSES.includes(status);
}
/**
* Reassign the authoritative Project Driver of an ACTIVE project to a new
* (role + user), with a MANDATORY reason and full audit — the Phase 3 operation.
*
* Ordering (roadmap §21): VALIDATE everything first (project eligibility,
* mandatory reason, tenant isolation + role/user relationship) BEFORE any write;
* then the driver column UPDATE and the history INSERT happen together via the
* shared setProjectDriver path, so a failure of either leaves the project in its
* previous state (the caller runs inside the app's manual-rollback boundary and
* only sends notifications AFTER this resolves successfully).
*
* Throws DriverValidationError:
*   - PROJECT_NOT_FOUND       — unknown/cross-tenant project
*   - PROJECT_NOT_ELIGIBLE    — project is not active/executing
*   - NO_EXISTING_DRIVER      — project has no authoritative driver to change
*   - REASON_REQUIRED         — blank/whitespace reason
*   - ROLE_x / USER_x / USER_ROLE_MISMATCH / MISSING_FIELDS — invalid new driver
*
* On the SAME-driver case returns { changed:false, noopReason:'SAME_DRIVER' }
* WITHOUT writing history (roadmap §20).
*/
async function reassignProjectDriver(db, companyId, projectId, input) {
	if (!companyId || !projectId || !input?.roleId || !input?.userId || !input?.performedBy) throw new DriverValidationError("MISSING_FIELDS", "companyId, projectId, roleId, userId and performedBy are all required");
	const reason = (input.reason ?? "").trim();
	if (!reason) throw new DriverValidationError("REASON_REQUIRED", "A reason is required to reassign the Project Driver");
	const project = await getProjectRow(db, companyId, projectId);
	if (!project) throw new DriverValidationError("PROJECT_NOT_FOUND", `Project ${projectId} not found for company ${companyId}`);
	if (!isProjectStatusReassignable(project.status)) throw new DriverValidationError("PROJECT_NOT_ELIGIBLE", `Project ${projectId} is '${project.status}'; driver reassignment is only available for active projects`);
	const previous = await getProjectDriver(db, companyId, projectId);
	if (!previous.is_assigned) throw new DriverValidationError("NO_EXISTING_DRIVER", `Project ${projectId} has no Project Driver to reassign`);
	const { roleName, userName } = await validateDriverAssignment(db, companyId, projectId, input.roleId, input.userId);
	if (previous.role_id === input.roleId && previous.user_id === input.userId) return {
		changed: false,
		driver: previous,
		previous,
		noopReason: "SAME_DRIVER"
	};
	await db.prepare(`UPDATE projects
        SET project_driver_role_id = ?, project_driver_user_id = ?,
            updated_by = ?, updated_at = ?
      WHERE id = ? AND company_id = ?`).bind(input.roleId, input.userId, input.performedBy, nowTs(), projectId, companyId).run();
	await insertHistory(db, companyId, projectId, REASSIGNMENT_ACTION, {
		roleId: previous.role_id,
		roleName: previous.role_name,
		userId: previous.user_id,
		userName: previous.user_name
	}, {
		roleId: input.roleId,
		roleName,
		userId: input.userId,
		userName
	}, input.performedBy, reason);
	return {
		changed: true,
		driver: await getProjectDriver(db, companyId, projectId),
		previous
	};
}
//#endregion
export { getProjectDriver as a, isProjectStatusReassignable as c, userNameExpr as d, validateDriverForActivation as f, assignProjectDriver as i, reassignProjectDriver as l, DriverValidationError as n, getProjectDriverHistory as o, validateRoleUserForCompany as p, assignDriverForActivation as r, getUserDisplayName as s, ACTIVATION_DRIVER_REASON as t, unassignProjectDriver as u };
