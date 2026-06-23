globalThis.process ??= {}; globalThis.process.env ??= {};
import { d as defineMiddleware, s as sequence } from './chunks/render-context_D-sC3lzs.mjs';
import { getSessionIdFromCookie, validateSession } from './chunks/auth_BRL72NZS.mjs';
import { d as can } from './chunks/rbac_kD9lRziG.mjs';
import { a as getUserTier } from './chunks/workspaces_Deo4MOX5.mjs';
import './chunks/astro-designed-error-pages_CvrMOPCr.mjs';
import './chunks/astro/server_mi8S-P_H.mjs';

const DEPT_BLOCKED_ROUTES = [
  "/workspace/customers",
  "/workspace/analytics",
  "/workspace/reports",
  "/workspace/settings",
  "/workspace/projects"
];
const onRequest$2 = defineMiddleware(async (context, next) => {
  const { pathname } = context.url;
  if (!pathname.startsWith("/workspace")) return next();
  if (pathname.startsWith("/workspace/login") || pathname.startsWith("/workspace/signup") || pathname.startsWith("/workspace/forgot-password") || pathname.startsWith("/workspace/reset-password") || pathname.startsWith("/workspace/demo-tour") || pathname.startsWith("/workspace/invite/accept") || pathname.startsWith("/workspace/access-request") || pathname.startsWith("/workspace/auth")) {
    return next();
  }
  const db = context.locals.runtime?.env?.DB;
  if (!db) return next();
  const sessionId = getSessionIdFromCookie(context.request.headers.get("cookie"));
  if (!sessionId) return context.redirect("/workspace/login");
  const result = await validateSession(db, sessionId);
  if (!result) return context.redirect("/workspace/login");
  context.locals.user = result.user;
  context.locals.session = result.session;
  context.locals.can = (resource, permission) => can(result.user.access_type || result.user.role, resource, permission);
  if (!pathname.startsWith("/workspace/onboarding") && !pathname.startsWith("/workspace/logout")) {
    const onboarded = await db.prepare("SELECT onboarding_completed FROM users WHERE id = ?").bind(result.user.id).first();
    if (onboarded && !onboarded.onboarding_completed) {
      return context.redirect("/workspace/onboarding");
    }
  }
  const tier = getUserTier(result.user.role);
  if (tier === "department") {
    const blocked = DEPT_BLOCKED_ROUTES.some((route) => pathname.startsWith(route));
    if (blocked) return context.redirect("/workspace/403");
  }
  return next();
});

const onRequest$1 = (context, next) => {
  if (context.isPrerendered) {
    context.locals.runtime ??= {
      env: process.env
    };
  }
  return next();
};

const onRequest = sequence(
	onRequest$1,
	onRequest$2
	
);

export { onRequest };
