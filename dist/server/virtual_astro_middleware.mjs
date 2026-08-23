globalThis.process ??= {};
globalThis.process.env ??= {};
import { E as defineMiddleware, v as sequence } from "./chunks/render_gQtLnPpY.mjs";
import { d as getSessionIdFromCookie, g as validateSession } from "./chunks/auth_n6bpWlei.mjs";
import { i as can } from "./chunks/rbac_CgUbvr9g.mjs";
import { n as getUserTier } from "./chunks/workspaces_m_0X52JV.mjs";
//#region src/middleware.ts
var DEPT_BLOCKED_ROUTES = [
	"/workspace/customers",
	"/workspace/analytics",
	"/workspace/reports",
	"/workspace/settings",
	"/workspace/projects"
];
/**
* Activity Workspace path pattern.
* Matches: /workspace/projects/{projectId}/activities/{activityId}/
* Used to exempt assigned activity users from the /workspace/projects block.
*/
var ACTIVITY_WORKSPACE_PATTERN = /^\/workspace\/projects\/([^/]+)\/activities\/([^/]+)\/?$/;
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
	const row = await db.prepare(`SELECT pt.assigned_user_id, p.created_by as project_owner
       FROM project_tasks pt
       JOIN projects p ON p.id = pt.project_id
       WHERE pt.id = ? AND pt.company_id = ?`).bind(activityId, companyId).first();
	if (!row) return false;
	return row.assigned_user_id === userId || row.project_owner === userId;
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
		const sessionId = getSessionIdFromCookie(context.request.headers.get("cookie"));
		if (!sessionId) return context.redirect("/workspace/login/");
		const result = await validateSession(db, sessionId);
		if (!result) return context.redirect("/workspace/login/");
		context.locals.user = result.user;
		context.locals.session = result.session;
		context.locals.can = (resource, permission) => can(result.user.access_type || result.user.role, resource, permission);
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
				return context.redirect("/workspace/403/");
			}
		}
		return next();
	} catch (e) {
		console.error("Middleware error:", e?.message || e);
		return context.redirect("/workspace/login/");
	}
}));
//#endregion
export { onRequest };
