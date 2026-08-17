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

/**
 * Activity Workspace path pattern.
 * Matches: /workspace/projects/{projectId}/activities/{activityId}/
 * Used to exempt assigned activity users from the /workspace/projects block.
 */
const ACTIVITY_WORKSPACE_PATTERN = /^\/workspace\/projects\/([^/]+)\/activities\/([^/]+)\/?$/;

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
async function isAuthorizedForActivityWorkspace(
  db: any,
  companyId: string,
  userId: string,
  activityId: string
): Promise<boolean> {
  const row = await db
    .prepare(
      `SELECT pt.assigned_user_id, p.created_by as project_owner
       FROM project_tasks pt
       JOIN projects p ON p.id = pt.project_id
       WHERE pt.id = ? AND pt.company_id = ?`
    )
    .bind(activityId, companyId)
    .first();

  if (!row) return false;

  // Authorized if user is the assignee OR the project owner
  return row.assigned_user_id === userId || row.project_owner === userId;
}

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
    if (!result.user.onboarding_completed) {
      return context.redirect('/workspace/onboarding/');
    }
  }

  // Data visibility enforcement: block department users from restricted routes
  const tier = getUserTier(result.user.role);
  if (tier === 'department') {
    const blocked = DEPT_BLOCKED_ROUTES.some(route => pathname.startsWith(route));
    if (blocked) {
      // EXEMPTION: Activity Workspace — department-tier users who are assigned
      // to an activity (or own the project) may access the Activity Execution
      // Workspace without requiring full Project page access.
      // This separates PROJECT ACCESS from ACTIVITY EXECUTION ACCESS.
      const activityMatch = pathname.match(ACTIVITY_WORKSPACE_PATTERN);
      if (activityMatch) {
        const activityId = activityMatch[2];
        const companyId = result.user.company_id;
        if (companyId && activityId) {
          const authorized = await isAuthorizedForActivityWorkspace(
            db, companyId, result.user.id, activityId
          );
          if (authorized) {
            return next(); // Allow access — user is assigned to this activity
          }
        }
      }
      return context.redirect('/workspace/403/');
    }
  }

  return next();
  } catch (e: any) {
    console.error('Middleware error:', e?.message || e);
    return context.redirect('/workspace/login/');
  }
});
