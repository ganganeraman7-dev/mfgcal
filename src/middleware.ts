import { defineMiddleware } from 'astro:middleware';
import { validateSession, getSessionIdFromCookie } from './lib/auth';
import { can, type Resource, type Permission } from './lib/rbac';
import { getUserTier } from './lib/workspaces';

// Routes blocked for department-tier users
const DEPT_BLOCKED_ROUTES = [
  '/workspace/customers',
  '/workspace/analytics',
  '/workspace/reports',
  '/workspace/settings',
  '/workspace/projects',
];

export const onRequest = defineMiddleware(async (context, next) => {
  try {
  const { pathname } = context.url;

  // Only protect workspace routes
  if (!pathname.startsWith('/workspace')) return next();

  // Auth pages and demo tour don't need protection
  if (pathname.startsWith('/workspace/login') || pathname.startsWith('/workspace/signup') || pathname.startsWith('/workspace/forgot-password') || pathname.startsWith('/workspace/reset-password') || pathname.startsWith('/workspace/demo-tour') || pathname.startsWith('/workspace/invite/accept') || pathname.startsWith('/workspace/access-request') || pathname.startsWith('/workspace/auth')) {
    return next();
  }

  const { env } = await import('cloudflare:workers');
  const db = env.DB;
  if (!db) return next();

  const sessionId = getSessionIdFromCookie(context.request.headers.get('cookie'));
  if (!sessionId) return context.redirect('/workspace/login/');

  const result = await validateSession(db, sessionId);
  if (!result) return context.redirect('/workspace/login/');

  context.locals.user = result.user;
  context.locals.session = result.session;
  context.locals.can = (resource: Resource, permission: Permission) => can(result.user.access_type || result.user.role, resource, permission);

  // Redirect to onboarding if not completed (allow onboarding pages themselves)
  if (!pathname.startsWith('/workspace/onboarding') && !pathname.startsWith('/workspace/logout')) {
    const onboarded = await db.prepare("SELECT onboarding_completed FROM users WHERE id = ?").bind(result.user.id).first<any>();
    if (onboarded && !onboarded.onboarding_completed) {
      return context.redirect('/workspace/onboarding/');
    }
  }

  // Data visibility enforcement: block department users from restricted routes
  const tier = getUserTier(result.user.role);
  if (tier === 'department') {
    const blocked = DEPT_BLOCKED_ROUTES.some(route => pathname.startsWith(route));
    if (blocked) return context.redirect('/workspace/403/');
  }

  return next();
  } catch (e: any) {
    console.error('Middleware error:', e?.message || e);
    return context.redirect('/workspace/login/');
  }
});
