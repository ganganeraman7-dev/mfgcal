globalThis.process ??= {};
globalThis.process.env ??= {};
import { d as isOwnerOrAdmin } from "./rbac_CovylN5n.mjs";
//#region src/lib/project-instance/activity-authorization.ts
/**
* Activity Execution Authorization
* =================================
* Phase 10.7: Activity-level execution authorization.
*
* Separates PROJECT ACCESS from ACTIVITY EXECUTION ACCESS.
*
* Previously, all activity mutation endpoints required `can('projects', 'edit')`.
* This broke assigned department-tier users who only have `['view']` on projects.
*
* This module implements activity-level execution authorization:
* - Admin / PM / PE / BD → can execute ANY activity in their company
* - Assigned department user → can execute ONLY their own assigned activity
* - Same-department non-assignee → DENIED
* - Management → VIEW ONLY (no execution)
*
* IMPORTANT:
* - Identity comes from `locals.user` (server session), NEVER from request body.
* - Activity assignment comes from the DATABASE, NEVER from request body.
* - Company isolation comes from session's company_id.
* - Phase 9 transition validation is NOT bypassed — this module only determines
*   WHETHER the user may REQUEST the action. Phase 9 determines WHETHER the
*   transition itself is valid.
*
* Performance:
* - Single indexed query (project_tasks.id + company_id).
* - Only runs when `can('projects', 'edit')` fails (no overhead for PM/admin).
*/
/**
* Determines whether a user may execute (mutate) an activity.
*
* Authorization rules (evaluated in order):
* 1. User must be authenticated (non-null)
* 2. User must belong to a company
* 3. Activity must belong to the user's company (company isolation)
* 4. User is admin/owner/BD (full project access) → ALLOW
* 5. User is the project owner → ALLOW
* 6. User is the activity assignee (assigned_user_id === user.id) → ALLOW
* 7. Otherwise → DENY
*
* This function does NOT validate the requested transition.
* Phase 9 services handle transition validation separately.
*/
function canExecuteActivity(user, activity) {
	if (!user || !user.id) return {
		authorized: false,
		reason: "User not authenticated."
	};
	if (!user.company_id) return {
		authorized: false,
		reason: "User has no workspace."
	};
	if (activity.company_id !== user.company_id) return {
		authorized: false,
		reason: "Activity does not belong to user company."
	};
	const accessType = user.access_type || user.role;
	if (isOwnerOrAdmin(accessType)) return {
		authorized: true,
		reason: "User has project-level edit authority (admin/owner/BD)."
	};
	if (accessType === "product_development") return {
		authorized: true,
		reason: "User has project-level edit authority (project engineer)."
	};
	if (activity.project_owner_id && activity.project_owner_id === user.id) return {
		authorized: true,
		reason: "User is the project owner."
	};
	if (activity.assigned_user_id && activity.assigned_user_id === user.id) return {
		authorized: true,
		reason: "User is the activity assignee."
	};
	return {
		authorized: false,
		reason: "User is not authorized to execute this activity."
	};
}
/**
* Fetches the minimal activity authorization context from the database.
*
* Single indexed query — uses project_tasks PK + company_id.
* Returns null if activity not found or not in the specified company.
*/
async function getActivityAuthContext(db, companyId, taskId) {
	const row = await db.prepare(`SELECT pt.assigned_user_id, pt.company_id, p.created_by as project_owner_id
       FROM project_tasks pt
       JOIN projects p ON p.id = pt.project_id
       WHERE pt.id = ? AND pt.company_id = ?`).bind(taskId, companyId).first();
	if (!row) return null;
	return {
		assigned_user_id: row.assigned_user_id,
		company_id: row.company_id,
		project_owner_id: row.project_owner_id
	};
}
/**
* Complete activity execution authorization: queries the database and evaluates
* the authorization decision in one call.
*
* Returns:
*   - { authorized: true, reason } — user may proceed
*   - { authorized: false, reason } — user is denied
*   - null — activity not found (caller should return 404)
*
* Usage in API endpoints:
* ```typescript
* const authResult = await authorizeActivityExecution(db, user, taskId);
* if (authResult === null) return json({ error: 'Activity not found' }, 404);
* if (!authResult.authorized) return json({ error: authResult.reason }, 403);
* // proceed with mutation...
* ```
*/
async function authorizeActivityExecution(db, user, taskId) {
	if (!user.company_id) return {
		authorized: false,
		reason: "User has no workspace."
	};
	const context = await getActivityAuthContext(db, user.company_id, taskId);
	if (!context) return null;
	return canExecuteActivity(user, context);
}
//#endregion
export { getActivityAuthContext as n, authorizeActivityExecution as t };
