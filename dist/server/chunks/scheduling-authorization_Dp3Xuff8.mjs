globalThis.process ??= {};
globalThis.process.env ??= {};
import { d as isOwnerOrAdmin } from "./rbac_CovylN5n.mjs";
//#region src/lib/project-instance/scheduling-authorization.ts
/**
* Scheduling Authorization — Phase 11.3B
*
* Determines whether a user may modify scheduling constraints or schedule mode
* for a project activity. This is SEPARATE from activity execution authorization.
*
* Activity Execution (Phase 10.7):
*   "Can this user execute this activity?" → canExecuteActivity()
*   - Assignees CAN execute their own activities
*
* Schedule Constraint (Phase 11.3B):
*   "Can this user modify scheduling of this project activity?" → canModifyScheduleConstraint()
*   - Assignees CANNOT modify scheduling constraints (scheduling is a project-level concern)
*
* Authorization matrix (from TDD Section 17):
*   Admin                → ALLOW (full project control)
*   Business Development → ALLOW (parity with Admin)
*   Product Development  → ALLOW (Project Engineer role)
*   Project Manager (PM) → ALLOW (project-level scheduling authority)
*   Management           → DENY (view only)
*   Department users     → DENY (execute activities only, not schedule)
*   Assigned dept user   → DENY (can execute activity, NOT modify constraints)
*   Cross-company        → DENY (company isolation)
*
* Performance:
*   - Single indexed query (project_tasks.id + company_id + projects join)
*   - No overhead for Admin/BD/PE — resolved from access_type alone
*/
/**
* Determines whether a user may modify scheduling constraints or schedule mode
* for a project activity.
*
* This function does NOT validate the constraint values themselves.
* It only determines if the user has AUTHORITY to make scheduling changes.
*
* Authorization rules (evaluated in order):
* 1. User must be authenticated
* 2. User must belong to a company
* 3. Task must belong to the user's company (cross-company isolation)
* 4. Task must not be archived/deleted
* 5. Admin / Owner / BD → ALLOW (full project control)
* 6. Product Development (Project Engineer) → ALLOW
* 7. Project owner (PM who created the project) → ALLOW
* 8. Management → DENY (view only, no scheduling control)
* 9. All others (department users, assignees) → DENY
*/
function canModifyScheduleConstraint(user, context) {
	if (!user || !user.id) return {
		authorized: false,
		reason: "User not authenticated."
	};
	if (!user.company_id) return {
		authorized: false,
		reason: "User has no workspace."
	};
	if (context.company_id !== user.company_id) return {
		authorized: false,
		reason: "Task does not belong to user company."
	};
	if (context.is_archived) return {
		authorized: false,
		reason: "Cannot modify constraints on archived tasks."
	};
	const accessType = user.access_type || user.role;
	if (isOwnerOrAdmin(accessType)) return {
		authorized: true,
		reason: "User has project scheduling authority (admin/owner/BD)."
	};
	if (accessType === "product_development") return {
		authorized: true,
		reason: "User has project scheduling authority (project engineer)."
	};
	if (context.project_owner_id && context.project_owner_id === user.id) return {
		authorized: true,
		reason: "User is the project owner/manager."
	};
	if (accessType === "management") return {
		authorized: false,
		reason: "Management role has view-only access to scheduling."
	};
	return {
		authorized: false,
		reason: "User does not have scheduling authority for this project."
	};
}
/**
* Fetches the scheduling authorization context from the database.
*
* Single indexed query — uses project_tasks PK + company_id with a projects JOIN.
* Returns null if task not found or not in the specified company.
*
* Also validates that the task belongs to the specified project (prevents
* forged project_id / task_id combinations).
*/
async function getScheduleAuthContext(db, companyId, taskId, projectId) {
	let query;
	let params;
	if (projectId) {
		query = `SELECT pt.project_id, pt.company_id, pt.status, pt.is_archived,
                    p.created_by as project_owner_id
             FROM project_tasks pt
             JOIN projects p ON p.id = pt.project_id AND p.company_id = pt.company_id
             WHERE pt.id = ? AND pt.company_id = ? AND pt.project_id = ?`;
		params = [
			taskId,
			companyId,
			projectId
		];
	} else {
		query = `SELECT pt.project_id, pt.company_id, pt.status, pt.is_archived,
                    p.created_by as project_owner_id
             FROM project_tasks pt
             JOIN projects p ON p.id = pt.project_id AND p.company_id = pt.company_id
             WHERE pt.id = ? AND pt.company_id = ?`;
		params = [taskId, companyId];
	}
	const row = await db.prepare(query).bind(...params).first();
	if (!row) return null;
	return {
		project_id: row.project_id,
		company_id: row.company_id,
		project_owner_id: row.project_owner_id,
		task_status: row.status || "not_started",
		is_archived: row.is_archived === 1
	};
}
/**
* Complete scheduling authorization: queries the database and evaluates
* the authorization decision in one call.
*
* Returns:
*   - { authorized: true, reason } — user may proceed
*   - { authorized: false, reason } — user is denied
*   - null — task not found (caller should return 404)
*
* Usage in API endpoints:
* ```typescript
* const authResult = await authorizeScheduleModification(db, user, taskId, projectId);
* if (authResult === null) return json({ error: 'Task not found' }, 404);
* if (!authResult.authorized) return json({ error: authResult.reason }, 403);
* // proceed with constraint mutation...
* ```
*/
async function authorizeScheduleModification(db, user, taskId, projectId) {
	if (!user.company_id) return {
		authorized: false,
		reason: "User has no workspace."
	};
	const context = await getScheduleAuthContext(db, user.company_id, taskId, projectId);
	if (!context) return null;
	return {
		...canModifyScheduleConstraint(user, context),
		context
	};
}
//#endregion
export { canModifyScheduleConstraint as n, authorizeScheduleModification as t };
