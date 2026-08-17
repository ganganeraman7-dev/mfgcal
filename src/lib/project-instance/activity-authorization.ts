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

import { isOwnerOrAdmin } from '../rbac';
import type { User } from '../auth';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ActivityAuthContext {
  /** The activity's assigned_user_id from the database */
  assigned_user_id: string | null;
  /** The activity's company_id from the database */
  company_id: string;
  /** The activity's project's created_by (project owner) */
  project_owner_id: string | null;
}

export type ActivityAuthResult =
  | { authorized: true; reason: string }
  | { authorized: false; reason: string };

// ─── Core Authorization Function ──────────────────────────────────────────────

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
export function canExecuteActivity(
  user: Pick<User, 'id' | 'company_id' | 'role' | 'access_type'>,
  activity: ActivityAuthContext
): ActivityAuthResult {
  // Rule 1: User must be authenticated
  if (!user || !user.id) {
    return { authorized: false, reason: 'User not authenticated.' };
  }

  // Rule 2: User must belong to a company
  if (!user.company_id) {
    return { authorized: false, reason: 'User has no workspace.' };
  }

  // Rule 3: Activity must belong to user's company (cross-company isolation)
  if (activity.company_id !== user.company_id) {
    return { authorized: false, reason: 'Activity does not belong to user company.' };
  }

  // Rule 4: Admin / Owner / BD / PM have full project-level access
  // These roles can execute ANY activity in their company's projects.
  const accessType = user.access_type || user.role;
  if (isOwnerOrAdmin(accessType)) {
    return { authorized: true, reason: 'User has project-level edit authority (admin/owner/BD).' };
  }

  // Rule 4b: product_development (Project Engineer) has full project edit access
  if (accessType === 'product_development') {
    return { authorized: true, reason: 'User has project-level edit authority (project engineer).' };
  }

  // Rule 5: Project owner can execute any activity in their project
  if (activity.project_owner_id && activity.project_owner_id === user.id) {
    return { authorized: true, reason: 'User is the project owner.' };
  }

  // Rule 6: Assigned user can execute their own activity
  if (activity.assigned_user_id && activity.assigned_user_id === user.id) {
    return { authorized: true, reason: 'User is the activity assignee.' };
  }

  // Rule 7: Deny all others
  return { authorized: false, reason: 'User is not authorized to execute this activity.' };
}

// ─── Database Query Helper ────────────────────────────────────────────────────

/**
 * Fetches the minimal activity authorization context from the database.
 *
 * Single indexed query — uses project_tasks PK + company_id.
 * Returns null if activity not found or not in the specified company.
 */
export async function getActivityAuthContext(
  db: any,
  companyId: string,
  taskId: string
): Promise<ActivityAuthContext | null> {
  const row = await db
    .prepare(
      `SELECT pt.assigned_user_id, pt.company_id, p.created_by as project_owner_id
       FROM project_tasks pt
       JOIN projects p ON p.id = pt.project_id
       WHERE pt.id = ? AND pt.company_id = ?`
    )
    .bind(taskId, companyId)
    .first();

  if (!row) return null;

  return {
    assigned_user_id: row.assigned_user_id,
    company_id: row.company_id,
    project_owner_id: row.project_owner_id,
  };
}

// ─── Convenience: Full Authorization Check (query + decision) ─────────────────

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
export async function authorizeActivityExecution(
  db: any,
  user: Pick<User, 'id' | 'company_id' | 'role' | 'access_type'>,
  taskId: string
): Promise<ActivityAuthResult | null> {
  if (!user.company_id) {
    return { authorized: false, reason: 'User has no workspace.' };
  }

  const context = await getActivityAuthContext(db, user.company_id, taskId);
  if (!context) return null; // Activity not found

  return canExecuteActivity(user, context);
}

// ─── Approval-Specific Authorization ──────────────────────────────────────────

/**
 * Approval actions (approve/reject) have DIFFERENT authorization requirements.
 * An activity assignee should NOT be able to approve their own activity.
 *
 * Approval authorization:
 * - Admin / Owner / BD → can approve (system override)
 * - Project owner → can approve
 * - Designated approver (checked by Phase 9 service) → can approve
 * - Activity assignee → CANNOT approve their own activity
 *
 * This function gates API access; the Phase 9 approval service performs the
 * fine-grained approver validation.
 */
export function canPerformApprovalAction(
  user: Pick<User, 'id' | 'company_id' | 'role' | 'access_type'>,
  activity: ActivityAuthContext
): ActivityAuthResult {
  // Same base checks
  if (!user || !user.id) {
    return { authorized: false, reason: 'User not authenticated.' };
  }
  if (!user.company_id) {
    return { authorized: false, reason: 'User has no workspace.' };
  }
  if (activity.company_id !== user.company_id) {
    return { authorized: false, reason: 'Activity does not belong to user company.' };
  }

  // Admin / Owner / BD can approve anything
  const accessType = user.access_type || user.role;
  if (isOwnerOrAdmin(accessType)) {
    return { authorized: true, reason: 'User has approval authority (admin/owner/BD).' };
  }

  // Product Development (Project Engineer) can approve
  if (accessType === 'product_development') {
    return { authorized: true, reason: 'User has approval authority (project engineer).' };
  }

  // Project owner can approve
  if (activity.project_owner_id && activity.project_owner_id === user.id) {
    return { authorized: true, reason: 'User is the project owner.' };
  }

  // For non-admin users, we allow the API call to proceed and let the
  // Phase 9 approval service (canUserApprove) determine if this specific
  // user is a designated approver. The key restriction is that we DON'T
  // grant approval access solely based on being the assignee.
  // However, we also can't blanket-deny here because the user might be
  // a designated approver from another department.
  // Let the Phase 9 service handle the fine-grained check.
  return { authorized: true, reason: 'Approval eligibility will be validated by approval service.' };
}
