import { defineMiddleware } from 'astro:middleware';
import { validateSession, getSessionIdFromCookie } from './lib/auth';

export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname } = context.url;

  // Only protect workspace routes
  if (!pathname.startsWith('/workspace')) return next();

  // Auth pages and demo tour don't need protection
  if (pathname.startsWith('/workspace/login') || pathname.startsWith('/workspace/signup') || pathname.startsWith('/workspace/forgot-password') || pathname.startsWith('/workspace/reset-password') || pathname.startsWith('/workspace/demo-tour') || pathname.startsWith('/workspace/seed-demo') || pathname.startsWith('/workspace/auth')) {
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
  return next();
});
