import { defineMiddleware } from 'astro:middleware';
import { validateSession, getSessionIdFromCookie } from './lib/auth';
import { can, resolveAccessType, type Resource, type Permission } from './lib/rbac';
import { getUserTier } from './lib/workspaces';

// Routes blocked for department-tier users
const DEPT_BLOCKED_ROUTES = [
  '/workspace/customers',
  '/workspace/analytics',
  '/workspace/reports',
  '/workspace/settings',
  '/workspace/projects',
  '/workspace/tasks',
];

/**
 * Activity Workspace path pattern.
 * Matches: /workspace/projects/{projectId}/activities/{activityId}/
 * Used to exempt assigned activity users from the /workspace/projects block.
 */
const ACTIVITY_WORKSPACE_PATTERN = /^\/workspace\/projects\/([^/]+)\/activities\/([^/]+)\/?$/;

/**
 * Project Chat API pattern.
 * Matches: /workspace/api/project-chat
 * Used to exempt project chat participants from the /workspace/projects block.
 * Authorization is enforced by the API endpoint itself (canAccessProjectChat).
 */
const PROJECT_CHAT_API_PATTERN = /^\/workspace\/api\/project-chat\/?$/;

/**
 * Project Chat page pattern.
 * Matches: /workspace/projects/{projectId}/chat/
 * Used to exempt project chat participants from the /workspace/projects block.
 */
const PROJECT_CHAT_PAGE_PATTERN = /^\/workspace\/projects\/([^/]+)\/chat\/?$/;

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
      `SELECT pt.assigned_user_id, p.created_by as project_owner,
              pt.approval_department_id, pt.approval_user_id
       FROM project_tasks pt
       JOIN projects p ON p.id = pt.project_id
       WHERE pt.id = ? AND pt.company_id = ?`
    )
    .bind(activityId, companyId)
    .first();

  if (!row) return false;

  // Authorized if user is the assignee, project owner, or configured approver
  if (row.assigned_user_id === userId) return true;
  if (row.project_owner === userId) return true;
  if (row.approval_user_id === userId) return true;

  // Also check if user is the approver on a pending approval request
  const pendingApproval = await db
    .prepare(
      `SELECT 1 FROM activity_approval_requests
       WHERE task_id = ? AND company_id = ? AND approver_user_id = ? AND status = 'pending'
       LIMIT 1`
    )
    .bind(activityId, companyId, userId)
    .first();

  return !!pendingApproval;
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

  // Helper: API routes should return JSON errors, not HTML redirects
  const isApiRoute = pathname.startsWith('/workspace/api/');
  const jsonUnauthorized = () => new Response(JSON.stringify({ success: false, error: 'Session expired. Please log in again.' }), { status: 401, headers: { 'Content-Type': 'application/json' } });

  const sessionId = getSessionIdFromCookie(context.request.headers.get('cookie'));
  if (!sessionId) return isApiRoute ? jsonUnauthorized() : context.redirect('/workspace/login/');

  const result = await validateSession(db, sessionId);
  if (!result) return isApiRoute ? jsonUnauthorized() : context.redirect('/workspace/login/');

  context.locals.user = result.user;
  context.locals.session = result.session;
  // RBAC identity: prefer access_type (canonical), fall back to role resolution.
  // resolveAccessType handles both access_type passthrough and legacy role mapping.
  const rbacIdentity = resolveAccessType(result.user);
  context.locals.can = (resource: Resource, permission: Permission) => can(rbacIdentity, resource, permission);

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

      // EXEMPTION: Project Chat API — department-tier users who are project chat
      // participants may access the chat API. Authorization is enforced by the
      // API endpoint itself (canAccessProjectChat checks task assignment, team
      // membership, etc.)
      if (pathname.match(PROJECT_CHAT_API_PATTERN)) {
        return next(); // Allow — API enforces its own authorization
      }

      // EXEMPTION: Project Documents API — needed for chat attachment downloads.
      // The API enforces its own company_id + permission checks.
      if (pathname === '/workspace/api/project-documents') {
        return next(); // Allow — API enforces its own authorization
      }

      // EXEMPTION: Project Chat Page — department-tier users who are assigned to
      // a task in a project may access the Project Chat page for that project.
      const chatPageMatch = pathname.match(PROJECT_CHAT_PAGE_PATTERN);
      if (chatPageMatch) {
        const chatProjectId = chatPageMatch[1];
        const companyId = result.user.company_id;
        if (companyId && chatProjectId) {
          // Check if user has any task assignment in this project
          const hasAccess = await db
            .prepare(
              `SELECT 1 FROM project_tasks WHERE project_id = ? AND company_id = ? AND assigned_user_id = ? LIMIT 1`
            )
            .bind(chatProjectId, companyId, result.user.id)
            .first();
          if (hasAccess) {
            return next(); // Allow — user is a project participant
          }
          // Also check project_team_mappings
          const isTeamMember = await db
            .prepare(
              `SELECT 1 FROM project_team_mappings WHERE project_id = ? AND company_id = ? AND (primary_owner_id = ? OR backup_owner_id = ?) LIMIT 1`
            )
            .bind(chatProjectId, companyId, result.user.id, result.user.id)
            .first();
          if (isTeamMember) {
            return next(); // Allow — user is a team member
          }
        }
      }

      return context.redirect('/workspace/403/');
    }
  }

  return next();
  } catch (e: any) {
    console.error('Middleware error:', e?.message || e);
    const { pathname } = context.url;
    if (pathname.startsWith('/workspace/api/')) {
      return new Response(JSON.stringify({ success: false, error: 'Internal server error' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
    }
    return context.redirect('/workspace/login/');
  }
});
