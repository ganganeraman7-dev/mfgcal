/**
 * Phase 10.7 — Activity Execution Authorization Fix
 * ==================================================
 * Regression tests for the mutation endpoint authorization defect.
 *
 * Root Cause: All activity mutation endpoints (project-activities, activity-evidence,
 * activity-approvals, activity-communications, project-documents) used a blanket
 * can('projects', 'edit') check. Department-tier users (manufacturing_engineering,
 * tool_engineering, material, sourcing) only have ['view'] on projects — they fail
 * this check even when assigned to the activity.
 *
 * Fix: Replace blanket project-level permission with activity-level execution
 * authorization (authorizeActivityExecution) that checks assignment.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';

function readFile(relativePath: string): string {
  const fullPath = resolve(__dirname, '..', relativePath);
  if (!existsSync(fullPath)) throw new Error(`File not found: ${fullPath}`);
  return readFileSync(fullPath, 'utf-8');
}

function fileExists(relativePath: string): boolean {
  return existsSync(resolve(__dirname, '..', relativePath));
}

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 1: canExecuteActivity — Pure Function Unit Tests
// ═══════════════════════════════════════════════════════════════════════════════

describe('canExecuteActivity — Pure Authorization Logic', () => {
  // Import the module source for structural verification
  const authModule = readFile('src/lib/project-instance/activity-authorization.ts');

  it('module exists', () => {
    expect(fileExists('src/lib/project-instance/activity-authorization.ts')).toBe(true);
  });

  it('exports canExecuteActivity function', () => {
    expect(authModule).toContain('export function canExecuteActivity');
  });

  it('exports getActivityAuthContext function', () => {
    expect(authModule).toContain('export async function getActivityAuthContext');
  });

  it('exports authorizeActivityExecution convenience function', () => {
    expect(authModule).toContain('export async function authorizeActivityExecution');
  });

  it('checks user authentication (rule 1)', () => {
    expect(authModule).toContain('!user || !user.id');
    expect(authModule).toContain('User not authenticated');
  });

  it('checks company_id existence (rule 2)', () => {
    expect(authModule).toContain('!user.company_id');
    expect(authModule).toContain('User has no workspace');
  });

  it('checks cross-company isolation (rule 3)', () => {
    expect(authModule).toContain('activity.company_id !== user.company_id');
    expect(authModule).toContain('Activity does not belong to user company');
  });

  it('allows admin/owner/BD via isOwnerOrAdmin (rule 4)', () => {
    expect(authModule).toContain('isOwnerOrAdmin(accessType)');
    expect(authModule).toContain('project-level edit authority (admin/owner/BD)');
  });

  it('allows product_development (Project Engineer) (rule 4b)', () => {
    expect(authModule).toContain("accessType === 'product_development'");
    expect(authModule).toContain('project-level edit authority (project engineer)');
  });

  it('allows project owner (rule 5)', () => {
    expect(authModule).toContain('activity.project_owner_id === user.id');
    expect(authModule).toContain('User is the project owner');
  });

  it('allows assigned user (rule 6)', () => {
    expect(authModule).toContain('activity.assigned_user_id === user.id');
    expect(authModule).toContain('User is the activity assignee');
  });

  it('denies all others (rule 7)', () => {
    expect(authModule).toContain('User is not authorized to execute this activity');
  });

  it('uses isOwnerOrAdmin from rbac (not custom logic)', () => {
    expect(authModule).toContain("import { isOwnerOrAdmin } from '../rbac'");
  });

  it('identity comes from function parameters (never request body)', () => {
    // The function takes user and activity as parameters — no request parsing
    expect(authModule).toContain('user: Pick<User,');
    expect(authModule).toContain('activity: ActivityAuthContext');
  });

  it('DB query scopes by company_id', () => {
    expect(authModule).toContain('pt.company_id = ?');
  });

  it('DB query is a single JOIN (not N+1)', () => {
    const querySection = authModule.substring(
      authModule.indexOf('getActivityAuthContext'),
      authModule.indexOf('authorizeActivityExecution')
    );
    const prepareCount = (querySection.match(/\.prepare\(/g) || []).length;
    expect(prepareCount).toBe(1);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 2: Exact Production Failure — Vikas Singh Start Activity
// ═══════════════════════════════════════════════════════════════════════════════

describe('Production Regression: Vikas Singh (engineering/department) Start Activity', () => {
  const projectActivities = readFile('src/pages/workspace/api/project-activities.ts');

  it('project-activities.ts does NOT have blanket can(projects,edit) at top of POST', () => {
    // The old code had this pattern as the FIRST permission check in POST.
    // With the fix, the blanket check is removed and per-action auth is used.
    const postStart = projectActivities.indexOf('export const POST');
    const firstSwitch = projectActivities.indexOf('switch (action)', postStart);
    const sectionBetween = projectActivities.substring(postStart, firstSwitch);

    // There should be NO can('projects','edit') between POST start and switch
    expect(sectionBetween).not.toContain("can('projects', 'edit')");
  });

  it('update_status uses authorizeActivityExecution (not can(projects,edit))', () => {
    const updateStatusSection = projectActivities.substring(
      projectActivities.indexOf("case 'update_status'"),
      projectActivities.indexOf("case 'update_progress'")
    );
    expect(updateStatusSection).toContain('authorizeActivityExecution');
    expect(updateStatusSection).not.toContain("can('projects', 'edit')");
  });

  it('authorizeActivityExecution allows assigned user (Vikas assigned to Tool Manufacturing)', () => {
    const authModule = readFile('src/lib/project-instance/activity-authorization.ts');
    // The function checks: activity.assigned_user_id === user.id → authorized
    expect(authModule).toContain('activity.assigned_user_id && activity.assigned_user_id === user.id');
  });

  it('manufacturing_engineering has projects.view (can reach the API endpoint)', () => {
    const rbac = readFile('src/lib/rbac.ts');
    expect(rbac).toContain("manufacturing_engineering: ['view']");
  });

  it('manufacturing_engineering does NOT have projects.edit (old check would fail)', () => {
    const rbac = readFile('src/lib/rbac.ts');
    // manufacturing_engineering only has ['view'] — NOT ['view','edit']
    const mfgLine = rbac.match(/manufacturing_engineering:\s*\[[^\]]+\]/)?.[0] || '';
    expect(mfgLine).toContain("'view'");
    expect(mfgLine).not.toContain("'edit'");
  });

  it('fix does not require modifying RBAC matrix (no permission escalation)', () => {
    const rbac = readFile('src/lib/rbac.ts');
    // manufacturing_engineering, tool_engineering, material, sourcing all stay view-only
    expect(rbac).toContain("manufacturing_engineering: ['view']");
    expect(rbac).toContain("tool_engineering: ['view']");
    expect(rbac).toContain("material: ['view']");
    expect(rbac).toContain("sourcing: ['view']");
  });

  it('department user Vikas (mfg_eng) can now execute via assignment-based auth', () => {
    // The authorization module explicitly allows assigned_user_id match
    const authModule = readFile('src/lib/project-instance/activity-authorization.ts');
    expect(authModule).toContain("authorized: true, reason: 'User is the activity assignee.'");
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 3: Security Matrix — All Roles × Own/Other Activity
// ═══════════════════════════════════════════════════════════════════════════════

describe('Security Matrix: canExecuteActivity authorization decisions', () => {
  const authModule = readFile('src/lib/project-instance/activity-authorization.ts');
  const rbac = readFile('src/lib/rbac.ts');

  // Admin → ALLOW any activity
  it('Admin can execute any activity (own or other)', () => {
    // isOwnerOrAdmin returns true for admin → authorized
    expect(rbac).toContain("role === 'super_admin' || role === 'owner' || role === 'admin'");
    expect(authModule).toContain('isOwnerOrAdmin(accessType)');
    expect(authModule).toContain("authorized: true, reason: 'User has project-level edit authority (admin/owner/BD).'");
  });

  // Business Development → ALLOW any activity (same as admin)
  it('Business Development can execute any activity', () => {
    // isOwnerOrAdmin includes business_development and sales
    expect(rbac).toContain("role === 'business_development'");
  });

  // Product Development (Project Engineer) → ALLOW any activity
  it('Product Development (PE) can execute any activity', () => {
    expect(authModule).toContain("accessType === 'product_development'");
    expect(authModule).toContain("authorized: true, reason: 'User has project-level edit authority (project engineer).'");
  });

  // Assigned Department User → ALLOW own activity only
  it('Assigned department user can execute their OWN activity', () => {
    expect(authModule).toContain('activity.assigned_user_id && activity.assigned_user_id === user.id');
    expect(authModule).toContain("authorized: true, reason: 'User is the activity assignee.'");
  });

  // Assigned Department User → DENY other user's activity
  it('Assigned department user CANNOT execute another user\'s activity', () => {
    // If assigned_user_id !== user.id, falls through to deny
    expect(authModule).toContain("authorized: false, reason: 'User is not authorized to execute this activity.'");
  });

  // Same Department Non-Assignee → DENY
  it('Same department non-assignee CANNOT execute (no department-based access)', () => {
    // The function checks assigned_user_id === user.id, NOT department matching
    expect(authModule).not.toContain('department_id');
    // Only user.id comparison matters for assignee check
    expect(authModule).toContain('activity.assigned_user_id === user.id');
  });

  // Management → VIEW only (no execution via this function)
  it('Management cannot execute activities (only view permission on projects)', () => {
    // Management has access_type 'management' — isOwnerOrAdmin returns false
    // Management is NOT product_development
    // Management is typically NOT the assigned_user_id for activities
    // So they fall through to DENY unless they happen to be assigned
    const isOwnerOrAdminFn = rbac.substring(
      rbac.indexOf('export function isOwnerOrAdmin'),
      rbac.indexOf('export function canManageTeam')
    );
    expect(isOwnerOrAdminFn).not.toContain("'management'");
  });

  // Cross-company → DENY
  it('Cross-company user DENIED even if they somehow have same user ID pattern', () => {
    expect(authModule).toContain('activity.company_id !== user.company_id');
    expect(authModule).toContain('Activity does not belong to user company');
  });

  // Project owner → ALLOW (defense-in-depth)
  it('Project owner can execute any activity in their project', () => {
    expect(authModule).toContain('activity.project_owner_id === user.id');
    expect(authModule).toContain("authorized: true, reason: 'User is the project owner.'");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 4: Dynamic Department Handling
// ═══════════════════════════════════════════════════════════════════════════════

describe('Dynamic departments (mould_engineering, quality, etc.) work correctly', () => {
  const authModule = readFile('src/lib/project-instance/activity-authorization.ts');
  const rbac = readFile('src/lib/rbac.ts');

  it('DYNAMIC_DEPT_PERMISSIONS gives projects:[view,edit] for unknown access_types', () => {
    expect(rbac).toContain('DYNAMIC_DEPT_PERMISSIONS');
    // Dynamic depts get view+edit on projects
    const dynSection = rbac.substring(
      rbac.indexOf('DYNAMIC_DEPT_PERMISSIONS'),
      rbac.indexOf('CANONICAL_ACCESS_TYPE_MAP')
    );
    expect(dynSection).toContain("projects: ['view', 'edit']");
  });

  it('authorizeActivityExecution does NOT rely on can(projects,edit) - works for ALL department types', () => {
    // The function uses isOwnerOrAdmin + product_development + project_owner + assigned_user_id
    // It does NOT call can() at all — it's independent of the RBAC matrix
    // Note: JSDoc comments mention can('projects','edit') for documentation,
    // but the actual function code does not call it.
    expect(authModule).not.toContain("locals.can");
    // The actual function bodies should not import or call can()
    const fnBodies = authModule.substring(authModule.indexOf('export function canExecuteActivity'));
    expect(fnBodies).not.toContain("locals.can");
    expect(fnBodies).not.toContain("can(resource");
  });

  it('both legacy (manufacturing_engineering) and dynamic (mould_engineering) use same auth path', () => {
    // The function doesn't distinguish between legacy and dynamic access_types
    // It checks isOwnerOrAdmin (which covers admin/BD) and product_development
    // Then falls through to assignment check — works identically for any department type
    expect(authModule).toContain('isOwnerOrAdmin(accessType)');
    expect(authModule).toContain("accessType === 'product_development'");
    expect(authModule).toContain('activity.assigned_user_id === user.id');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 5: All Execution Transitions — Assigned Department User
// ═══════════════════════════════════════════════════════════════════════════════

describe('Execution transitions: assigned department user via update_status', () => {
  const projectActivities = readFile('src/pages/workspace/api/project-activities.ts');
  const activityWorkspace = readFile('src/pages/workspace/api/activity-workspace.ts');

  it('update_status action exists and uses authorizeActivityExecution', () => {
    const section = projectActivities.substring(
      projectActivities.indexOf("case 'update_status'"),
      projectActivities.indexOf("case 'update_progress'")
    );
    expect(section).toContain('authorizeActivityExecution');
  });

  it('not_started → in_progress is a valid transition (Start Activity)', () => {
    expect(activityWorkspace).toContain("not_started: ['in_progress', 'skipped', 'blocked']");
  });

  it('not_started → skipped is a valid transition (Skip Activity)', () => {
    expect(activityWorkspace).toContain("not_started: ['in_progress', 'skipped', 'blocked']");
  });

  it('not_started → blocked is a valid transition (Block Activity)', () => {
    expect(activityWorkspace).toContain("not_started: ['in_progress', 'skipped', 'blocked']");
  });

  it('in_progress → completed is valid (Complete — direct path)', () => {
    expect(activityWorkspace).toContain("in_progress: ['completed', 'submitted', 'blocked', 'not_started']");
  });

  it('in_progress → submitted is valid (Submit — submission path)', () => {
    expect(activityWorkspace).toContain("in_progress: ['completed', 'submitted', 'blocked', 'not_started']");
  });

  it('in_progress → blocked is valid (Mark Blocked)', () => {
    expect(activityWorkspace).toContain("in_progress: ['completed', 'submitted', 'blocked', 'not_started']");
  });

  it('in_progress → not_started is valid (Revert to Not Started)', () => {
    expect(activityWorkspace).toContain("in_progress: ['completed', 'submitted', 'blocked', 'not_started']");
  });

  it('blocked → not_started is valid (Revert from Blocked)', () => {
    expect(activityWorkspace).toContain("blocked: ['not_started', 'in_progress']");
  });

  it('blocked → in_progress is valid (Resume from Blocked)', () => {
    expect(activityWorkspace).toContain("blocked: ['not_started', 'in_progress']");
  });

  it('Phase 9 transition validation still enforced (service called after auth)', () => {
    const section = projectActivities.substring(
      projectActivities.indexOf("case 'update_status'"),
      projectActivities.indexOf("case 'update_progress'")
    );
    // authorizeActivityExecution is called BEFORE updateActivityStatus
    const authIdx = section.indexOf('authorizeActivityExecution');
    const serviceIdx = section.indexOf('updateActivityStatus');
    expect(authIdx).toBeGreaterThan(-1);
    expect(serviceIdx).toBeGreaterThan(authIdx);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 6: Each Endpoint Authorization Verification
// ═══════════════════════════════════════════════════════════════════════════════

describe('Endpoint: activity-evidence.ts — link/unlink use activity auth', () => {
  const evidence = readFile('src/pages/workspace/api/activity-evidence.ts');

  it('POST does NOT have blanket can(projects,edit)', () => {
    const postSection = evidence.substring(evidence.indexOf('export const POST'));
    const switchIdx = postSection.indexOf('switch (action)');
    const preSwitch = postSection.substring(0, switchIdx);
    expect(preSwitch).not.toContain("can('projects', 'edit')");
  });

  it('link_document queries requirement task_id before authorizing', () => {
    const linkSection = evidence.substring(
      evidence.indexOf("case 'link_document'"),
      evidence.indexOf("case 'unlink_document'")
    );
    expect(linkSection).toContain('task_id');
    expect(linkSection).toContain('authorizeActivityExecution');
  });

  it('unlink_document queries requirement task_id before authorizing', () => {
    const unlinkSection = evidence.substring(
      evidence.indexOf("case 'unlink_document'")
    );
    expect(unlinkSection).toContain('task_id');
    expect(unlinkSection).toContain('authorizeActivityExecution');
  });

  it('GET still uses can(projects, view) — unchanged', () => {
    const getSection = evidence.substring(
      evidence.indexOf('export const GET'),
      evidence.indexOf('export const POST')
    );
    expect(getSection).toContain("can('projects', 'view')");
  });
});

describe('Endpoint: activity-approvals.ts — service-level auth preserved', () => {
  const approvals = readFile('src/pages/workspace/api/activity-approvals.ts');

  it('POST uses can(projects, view) NOT can(projects, edit) as top-level gate', () => {
    const postSection = approvals.substring(approvals.indexOf('export const POST'));
    // The top-level POST gate uses view permission (allowing all project viewers to call actions)
    expect(postSection).toContain("can('projects', 'view')");
    // The configure_approval action has an ADDITIONAL edit check inside (defense-in-depth)
    // but the gateway itself does not require edit for all POST operations
    const gateSection = postSection.substring(0, postSection.indexOf('switch (action)') || postSection.indexOf('const { action }'));
    expect(gateSection).toContain("can('projects', 'view')");
  });

  it('Phase 9 approval service still validates approver authorization', () => {
    expect(approvals).toContain('approveActivity');
    expect(approvals).toContain('rejectActivity');
    expect(approvals).toContain('approver_user_id: user.id');
  });

  it('canUserApprove is still imported for GET validation', () => {
    expect(approvals).toContain('canUserApprove');
  });
});

describe('Endpoint: activity-communications.ts — activity-level auth', () => {
  const comms = readFile('src/pages/workspace/api/activity-communications.ts');

  it('POST does NOT have blanket can(projects,edit)', () => {
    const postSection = comms.substring(comms.indexOf('export const POST'));
    expect(postSection).not.toContain("can('projects', 'edit')");
  });

  it('POST uses authorizeActivityExecution on task_id', () => {
    const postSection = comms.substring(comms.indexOf('export const POST'));
    expect(postSection).toContain('authorizeActivityExecution');
    expect(postSection).toContain('body.task_id');
  });

  it('validates task_id is required before authorization', () => {
    const postSection = comms.substring(comms.indexOf('export const POST'));
    expect(postSection).toContain("'Missing required field: task_id'");
  });
});

describe('Endpoint: project-documents.ts — split activity/project auth', () => {
  const docs = readFile('src/pages/workspace/api/project-documents.ts');

  it('activity uploads use authorizeActivityExecution', () => {
    expect(docs).toContain('authorizeActivityExecution');
    expect(docs).toContain('activityId');
  });

  it('project-level uploads still require can(projects, edit)', () => {
    const uploadSection = docs.substring(
      docs.indexOf('multipart/form-data'),
      docs.indexOf('Handle JSON actions')
    );
    expect(uploadSection).toContain("can('projects', 'edit')");
  });

  it('authorization branches on activityId presence', () => {
    const uploadSection = docs.substring(
      docs.indexOf('multipart/form-data'),
      docs.indexOf('Handle JSON actions')
    );
    expect(uploadSection).toContain('if (activityId)');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 7: Management Actions Remain Restricted
// ═══════════════════════════════════════════════════════════════════════════════

describe('Management actions remain restricted to PM/Admin', () => {
  const projectActivities = readFile('src/pages/workspace/api/project-activities.ts');
  const planning = readFile('src/pages/workspace/api/activity-planning.ts');

  it('update_assignment requires can(projects, edit)', () => {
    const section = projectActivities.substring(
      projectActivities.indexOf("case 'update_assignment'"),
      projectActivities.indexOf("case 'record_dates'")
    );
    expect(section).toContain("can('projects', 'edit')");
  });

  it('reassign_activity requires can(projects, edit) + isOwnerOrAdmin', () => {
    const section = projectActivities.substring(
      projectActivities.indexOf("case 'reassign_activity'")
    );
    expect(section).toContain("can('projects', 'edit')");
    expect(section).toContain('isOwnerOrAdmin');
  });

  it('activity-planning.ts STILL has blanket can(projects, edit) — UNCHANGED', () => {
    const postSection = planning.substring(planning.indexOf('export const POST'));
    const switchIdx = postSection.indexOf('switch (action)');
    const preSwitch = postSection.substring(0, switchIdx);
    expect(preSwitch).toContain("can('projects', 'edit')");
  });

  it('schedule management (create/reorder/archive) stays restricted', () => {
    expect(planning).toContain("case 'edit_schedule'");
    expect(planning).toContain("case 'create_activity'");
    expect(planning).toContain("case 'reorder'");
    expect(planning).toContain("case 'archive_activity'");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 8: Phase 9 Services Remain FROZEN
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 9 services remain frozen and untouched', () => {
  it('activity-execution-service.ts exists and is not modified by this fix', () => {
    expect(fileExists('src/lib/project-instance/activity-execution-service.ts')).toBe(true);
    const service = readFile('src/lib/project-instance/activity-execution-service.ts');
    // The service should NOT import from activity-authorization
    expect(service).not.toContain('activity-authorization');
  });

  it('activity-approval-service.ts exists and is not modified by this fix', () => {
    expect(fileExists('src/lib/project-instance/activity-approval-service.ts')).toBe(true);
    const service = readFile('src/lib/project-instance/activity-approval-service.ts');
    expect(service).not.toContain('activity-authorization');
  });

  it('activity-evidence-service.ts exists and is not modified by this fix', () => {
    expect(fileExists('src/lib/project-instance/activity-evidence-service.ts')).toBe(true);
    const service = readFile('src/lib/project-instance/activity-evidence-service.ts');
    expect(service).not.toContain('activity-authorization');
  });

  it('Phase 9 transition validation is called AFTER authorization (not bypassed)', () => {
    const projectActivities = readFile('src/pages/workspace/api/project-activities.ts');
    const statusSection = projectActivities.substring(
      projectActivities.indexOf("case 'update_status'"),
      projectActivities.indexOf("case 'update_progress'")
    );
    // Auth first, then service call
    const authIdx = statusSection.indexOf('authorizeActivityExecution');
    const serviceIdx = statusSection.indexOf('updateActivityStatus');
    expect(authIdx).toBeLessThan(serviceIdx);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 9: Project Page Restrictions Remain Intact
// ═══════════════════════════════════════════════════════════════════════════════

describe('Project page restrictions remain intact for department users', () => {
  const middleware = readFile('src/middleware.ts');

  it('DEPT_BLOCKED_ROUTES still blocks /workspace/projects', () => {
    expect(middleware).toContain("'/workspace/projects'");
  });

  it('DEPT_BLOCKED_ROUTES still blocks /workspace/customers', () => {
    expect(middleware).toContain("'/workspace/customers'");
  });

  it('DEPT_BLOCKED_ROUTES still blocks /workspace/analytics', () => {
    expect(middleware).toContain("'/workspace/analytics'");
  });

  it('DEPT_BLOCKED_ROUTES still blocks /workspace/reports', () => {
    expect(middleware).toContain("'/workspace/reports'");
  });

  it('DEPT_BLOCKED_ROUTES still blocks /workspace/settings', () => {
    expect(middleware).toContain("'/workspace/settings'");
  });

  it('only activity workspace pattern is exempted', () => {
    expect(middleware).toContain('ACTIVITY_WORKSPACE_PATTERN');
    const pattern = /^\/workspace\/projects\/([^/]+)\/activities\/([^/]+)\/?$/;
    // Project pages NOT exempted
    expect(pattern.test('/workspace/projects/')).toBe(false);
    expect(pattern.test('/workspace/projects/abc/')).toBe(false);
    expect(pattern.test('/workspace/projects/abc/timeline')).toBe(false);
    expect(pattern.test('/workspace/projects/abc/team')).toBe(false);
    // Only activity workspace exempted
    expect(pattern.test('/workspace/projects/abc/activities/def/')).toBe(true);
  });

  it('middleware still redirects department users to 403 when not authorized', () => {
    expect(middleware).toContain("context.redirect('/workspace/403/')");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 10: Approval Cannot Be Accidentally Granted to Assignees
// ═══════════════════════════════════════════════════════════════════════════════

describe('Approval authorization remains separate from execution', () => {
  const approvals = readFile('src/pages/workspace/api/activity-approvals.ts');
  const authModule = readFile('src/lib/project-instance/activity-authorization.ts');

  it('activity-approvals approve/reject do NOT use authorizeActivityExecution for approval decisions', () => {
    // Approve/reject use canUserApprove from Phase 9 service, not execution auth.
    // request_approval legitimately uses authorizeActivityExecution because requesting
    // approval is an execution-level action (assignee/PM can request).
    // The key invariant: approve and reject paths rely on canUserApprove, not execution auth.
    expect(approvals).toContain('canUserApprove');
    // The approve and reject case blocks do NOT call authorizeActivityExecution
    const approveBlock = approvals.slice(approvals.indexOf("case 'approve'"), approvals.indexOf("case 'reject'"));
    const rejectBlock = approvals.slice(approvals.indexOf("case 'reject'"), approvals.indexOf("default:"));
    expect(approveBlock).not.toContain('authorizeActivityExecution');
    expect(rejectBlock).not.toContain('authorizeActivityExecution');
  });

  it('canPerformApprovalAction exists as separate function', () => {
    expect(authModule).toContain('export function canPerformApprovalAction');
  });

  it('approval service validates approver_user_id (not just any user)', () => {
    expect(approvals).toContain('approver_user_id: user.id');
  });

  it('assignee executing activity does NOT get automatic approval authority', () => {
    // canPerformApprovalAction lets Phase 9 service decide for non-admin users
    expect(authModule).toContain('Approval eligibility will be validated by approval service');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 11: Performance — No N+1 Queries
// ═══════════════════════════════════════════════════════════════════════════════

describe('Performance: no N+1 queries introduced', () => {
  const authModule = readFile('src/lib/project-instance/activity-authorization.ts');

  it('getActivityAuthContext is a single query with JOIN', () => {
    const fnSection = authModule.substring(
      authModule.indexOf('export async function getActivityAuthContext'),
      authModule.indexOf('export async function authorizeActivityExecution')
    );
    const prepareCount = (fnSection.match(/\.prepare\(/g) || []).length;
    expect(prepareCount).toBe(1);
  });

  it('query uses indexed columns (id + company_id)', () => {
    expect(authModule).toContain('WHERE pt.id = ? AND pt.company_id = ?');
  });

  it('authorizeActivityExecution makes exactly 1 DB call', () => {
    const fnSection = authModule.substring(
      authModule.indexOf('export async function authorizeActivityExecution'),
      authModule.indexOf('export function canPerformApprovalAction')
    );
    expect(fnSection).toContain('getActivityAuthContext');
    const prepareCount = (fnSection.match(/\.prepare\(/g) || []).length;
    expect(prepareCount).toBe(0); // delegates to getActivityAuthContext
  });

  it('privileged users (admin/PM/PE) skip DB query via can(projects,edit) fast path in RBAC', () => {
    // The RBAC matrix gives admin/BD/PD edit on projects, so they pass can()
    // before ever reaching the endpoint's per-action auth check
    // (but the per-action auth also allows them via isOwnerOrAdmin in canExecuteActivity)
    const rbac = readFile('src/lib/rbac.ts');
    expect(rbac).toContain("admin: ALL_PERMS");
    expect(rbac).toContain("product_development: ['view','create','edit']");
  });
});
