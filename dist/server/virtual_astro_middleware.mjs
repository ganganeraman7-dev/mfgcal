globalThis.process ??= {};
globalThis.process.env ??= {};
import { E as defineMiddleware, v as sequence } from "./chunks/render_gQtLnPpY.mjs";
import { d as getSessionIdFromCookie, g as validateSession } from "./chunks/auth_BwYlULH-.mjs";
import { i as can, m as resolveAccessType } from "./chunks/rbac_CovylN5n.mjs";
import { n as getUserTier } from "./chunks/workspaces_0ebDVh-8.mjs";
//#region src/middleware.ts
var DEPT_BLOCKED_ROUTES = [
	"/workspace/customers",
	"/workspace/analytics",
	"/workspace/reports",
	"/workspace/settings",
	"/workspace/projects",
	"/workspace/tasks"
];
/**
* Activity Workspace path pattern.
* Matches: /workspace/projects/{projectId}/activities/{activityId}/
* Used to exempt assigned activity users from the /workspace/projects block.
*/
var ACTIVITY_WORKSPACE_PATTERN = /^\/workspace\/projects\/([^/]+)\/activities\/([^/]+)\/?$/;
/**
* Project Chat API pattern.
* Matches: /workspace/api/project-chat
* Used to exempt project chat participants from the /workspace/projects block.
* Authorization is enforced by the API endpoint itself (canAccessProjectChat).
*/
var PROJECT_CHAT_API_PATTERN = /^\/workspace\/api\/project-chat\/?$/;
/**
* Project Chat page pattern.
* Matches: /workspace/projects/{projectId}/chat/
* Used to exempt project chat participants from the /workspace/projects block.
*/
var PROJECT_CHAT_PAGE_PATTERN = /^\/workspace\/projects\/([^/]+)\/chat\/?$/;
/**
* Verify that a user is authorized to access an activity workspace.
* Returns true if the user is:
*   - The activity assignee (assigned_user_id matches)
*   - An admin/owner/BD user (already bypasses via tier check, but defense-in-depth)
*   - A management user (has project oversight, already bypasses via tier)
*   - The project owner (created_by matches)
*
* This is a server-side authorization check — NOT a UI visibility check.
* company_id scoping ensures cross-company isolation.
*/
async function isAuthorizedForActivityWorkspace(db, companyId, userId, activityId) {
	const row = await db.prepare(`SELECT pt.assigned_user_id, p.created_by as project_owner,
              pt.approval_department_id, pt.approval_user_id
       FROM project_tasks pt
       JOIN projects p ON p.id = pt.project_id
       WHERE pt.id = ? AND pt.company_id = ?`).bind(activityId, companyId).first();
	if (!row) return false;
	if (row.assigned_user_id === userId) return true;
	if (row.project_owner === userId) return true;
	if (row.approval_user_id === userId) return true;
	return !!await db.prepare(`SELECT 1 FROM activity_approval_requests
       WHERE task_id = ? AND company_id = ? AND approver_user_id = ? AND status = 'pending'
       LIMIT 1`).bind(activityId, companyId, userId).first();
}
//#endregion
//#region \0virtual:astro:middleware
var onRequest = sequence(defineMiddleware(async (context, next) => {
	try {
		const { pathname } = context.url;
		if (!pathname.startsWith("/workspace")) return next();
		if (pathname.startsWith("/workspace/login") || pathname.startsWith("/workspace/signup") || pathname.startsWith("/workspace/forgot-password") || pathname.startsWith("/workspace/reset-password") || pathname.startsWith("/workspace/demo-tour") || pathname.startsWith("/workspace/invite/accept") || pathname.startsWith("/workspace/access-request") || pathname.startsWith("/workspace/auth")) return next();
		const { env } = await import("cloudflare:workers");
		const db = env.DB;
		if (!db) return next();
		const isApiRoute = pathname.startsWith("/workspace/api/");
		const jsonUnauthorized = () => new Response(JSON.stringify({
			success: false,
			error: "Session expired. Please log in again."
		}), {
			status: 401,
			headers: { "Content-Type": "application/json" }
		});
		const sessionId = getSessionIdFromCookie(context.request.headers.get("cookie"));
		if (!sessionId) return isApiRoute ? jsonUnauthorized() : context.redirect("/workspace/login/");
		const result = await validateSession(db, sessionId);
		if (!result) return isApiRoute ? jsonUnauthorized() : context.redirect("/workspace/login/");
		context.locals.user = result.user;
		context.locals.session = result.session;
		const rbacIdentity = resolveAccessType(result.user);
		context.locals.can = (resource, permission) => can(rbacIdentity, resource, permission);
		if (!pathname.startsWith("/workspace/onboarding") && !pathname.startsWith("/workspace/logout")) {
			if (!result.user.onboarding_completed) return context.redirect("/workspace/onboarding/");
		}
		if (getUserTier(result.user.role) === "department") {
			if (DEPT_BLOCKED_ROUTES.some((route) => pathname.startsWith(route))) {
				const activityMatch = pathname.match(ACTIVITY_WORKSPACE_PATTERN);
				if (activityMatch) {
					const activityId = activityMatch[2];
					const companyId = result.user.company_id;
					if (companyId && activityId) {
						if (await isAuthorizedForActivityWorkspace(db, companyId, result.user.id, activityId)) return next();
					}
				}
				if (pathname.match(PROJECT_CHAT_API_PATTERN)) return next();
				if (pathname === "/workspace/api/project-documents") return next();
				const chatPageMatch = pathname.match(PROJECT_CHAT_PAGE_PATTERN);
				if (chatPageMatch) {
					const chatProjectId = chatPageMatch[1];
					const companyId = result.user.company_id;
					if (companyId && chatProjectId) {
						if (await db.prepare(`SELECT 1 FROM project_tasks WHERE project_id = ? AND company_id = ? AND assigned_user_id = ? LIMIT 1`).bind(chatProjectId, companyId, result.user.id).first()) return next();
						if (await db.prepare(`SELECT 1 FROM project_team_mappings WHERE project_id = ? AND company_id = ? AND (primary_owner_id = ? OR backup_owner_id = ?) LIMIT 1`).bind(chatProjectId, companyId, result.user.id, result.user.id).first()) return next();
					}
				}
				return context.redirect("/workspace/403/");
			}
		}
		return next();
	} catch (e) {
		console.error("Middleware error:", e?.message || e);
		const { pathname } = context.url;
		if (pathname.startsWith("/workspace/api/")) return new Response(JSON.stringify({
			success: false,
			error: "Internal server error"
		}), {
			status: 500,
			headers: { "Content-Type": "application/json" }
		});
		return context.redirect("/workspace/login/");
	}
}));
//#endregion
export { onRequest };
