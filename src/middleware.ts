import { defineMiddleware } from 'astro:middleware';
import { validateSession, getSessionIdFromCookie } from './lib/auth';
import { can, type Resource, type Permission } from './lib/rbac';

export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname } = context.url;

  // Only protect workspace routes
  if (!pathname.startsWith('/workspace')) return next();

  // Auth pages and demo tour don't need protection
  if (pathname.startsWith('/workspace/login') || pathname.startsWith('/workspace/signup') || pathname.startsWith('/workspace/forgot-password') || pathname.startsWith('/workspace/reset-password') || pathname.startsWith('/workspace/demo-tour') || pathname.startsWith('/workspace/invite/accept') || pathname.startsWith('/workspace/access-request') || pathname.startsWith('/workspace/auth')) {
    return next();
  }

  const db = context.locals.runtime?.env?.DB;
  if (!db) return next();

  const sessionId = getSessionIdFromCookie(context.request.headers.get('cookie'));
  if (!sessionId) return context.redirect('/workspace/login');

  const result = await validateSession(db, sessionId);
  if (!result) return context.redirect('/workspace/login');

  context.locals.user = result.user;
  context.locals.session = result.session;
  context.locals.can = (resource: Resource, permission: Permission) => can(result.user.role, resource, permission);

  // Redirect to onboarding if not completed (allow onboarding pages themselves)
  if (!pathname.startsWith('/workspace/onboarding') && !pathname.startsWith('/workspace/logout')) {
    const onboarded = await db.prepare("SELECT onboarding_completed FROM users WHERE id = ?").bind(result.user.id).first<any>();
    if (onboarded && !onboarded.onboarding_completed) {
      return context.redirect('/workspace/onboarding');
    }
  }

  // Auto-route vendor users to vendor portal
  if (result.user.vendor_id && pathname === '/workspace/ftg/' || pathname === '/workspace/ftg') {
    return context.redirect('/workspace/ftg/vendor/');
  }

  return next();
});
