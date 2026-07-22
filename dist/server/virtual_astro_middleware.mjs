globalThis.process ??= {};
globalThis.process.env ??= {};
import { J as defineMiddleware, L as sequence } from "./chunks/render_DgW7WSxU.mjs";
import { d as getSessionIdFromCookie, g as validateSession } from "./chunks/auth_CJAwCoPt.mjs";
import { a as can } from "./chunks/rbac_CPxhprCX.mjs";
import { n as getUserTier } from "./chunks/workspaces_C-GxcbG7.mjs";
//#region src/middleware.ts
var DEPT_BLOCKED_ROUTES = [
	"/workspace/customers",
	"/workspace/analytics",
	"/workspace/reports",
	"/workspace/settings",
	"/workspace/projects"
];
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
			const onboarded = await db.prepare("SELECT onboarding_completed FROM users WHERE id = ?").bind(result.user.id).first();
			if (onboarded && !onboarded.onboarding_completed) return context.redirect("/workspace/onboarding/");
		}
		if (getUserTier(result.user.role) === "department") {
			if (DEPT_BLOCKED_ROUTES.some((route) => pathname.startsWith(route))) return context.redirect("/workspace/403/");
		}
		return next();
	} catch (e) {
		console.error("Middleware error:", e?.message || e);
		return context.redirect("/workspace/login/");
	}
}));
//#endregion
export { onRequest };
