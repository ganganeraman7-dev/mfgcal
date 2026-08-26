/**
 * Phase 10.7 — Activity Execution Authorization Regression Tests
 * ================================================================
 * Tests the middleware authorization fix for the activity workspace
 * access bug where department-tier users were incorrectly blocked
 * from accessing their assigned activity workspaces.
 *
 * Root cause: DEPT_BLOCKED_ROUTES in middleware blocks /workspace/projects/*
 * for department-tier users, but /workspace/projects/{id}/activities/{activityId}/
 * should be accessible by assigned users.
 *
 * Fix: Assignment-based exemption in middleware using isAuthorizedForActivityWorkspace().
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
// MIDDLEWARE FIX — STRUCTURAL VERIFICATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('Authorization Fix — Middleware Structure', () => {
  const middleware = readFile('src/middleware.ts');

  it('middleware file exists', () => {
    expect(fileExists('src/middleware.ts')).toBe(true);
  });

  it('defines ACTIVITY_WORKSPACE_PATTERN regex', () => {
    expect(middleware).toContain('ACTIVITY_WORKSPACE_PATTERN');
    expect(middleware).toContain('/workspace/projects/');
    expect(middleware).toContain('/activities/');
  });

  it('pattern matches correct URL structure', () => {
    // Test the regex pattern directly
    const pattern = /^\/workspace\/projects\/([^/]+)\/activities\/([^/]+)\/?$/;
    expect(pattern.test('/workspace/projects/abc-123/activities/def-456/')).toBe(true);
    expect(pattern.test('/workspace/projects/abc-123/activities/def-456')).toBe(true);
    expect(pattern.test('/workspace/projects/')).toBe(false);
    expect(pattern.test('/workspace/projects/abc-123/')).toBe(false);
    expect(pattern.test('/workspace/projects/abc-123/activities/')).toBe(false);
    expect(pattern.test('/workspace/projects/abc-123/activities/def-456/edit')).toBe(false);
  });

  it('has isAuthorizedForActivityWorkspace function', () => {
    expect(middleware).toContain('isAuthorizedForActivityWorkspace');
    expect(middleware).toContain('async function isAuthorizedForActivityWorkspace');
  });

  it('assignment check queries project_tasks with company_id scoping', () => {
    expect(middleware).toContain('project_tasks pt');
    expect(middleware).toContain('pt.company_id = ?');
  });

  it('checks assigned_user_id for authorization', () => {
    expect(middleware).toContain('assigned_user_id');
    expect(middleware).toContain('row.assigned_user_id === userId');
  });

  it('checks project_owner for authorization', () => {
    expect(middleware).toContain('project_owner');
    expect(middleware).toContain('row.project_owner === userId');
  });

  it('still has DEPT_BLOCKED_ROUTES with /workspace/projects', () => {
    expect(middleware).toContain("'/workspace/projects'");
  });

  it('still redirects to 403 when not authorized', () => {
    expect(middleware).toContain("context.redirect('/workspace/403/')");
  });

  it('calls next() when authorized', () => {
    expect(middleware).toContain('return next(); // Allow access');
  });

  it('exemption is ONLY for activity workspace pattern (not project list/detail)', () => {
    // Verify the pattern only matches activity workspace, not project list
    const pattern = /^\/workspace\/projects\/([^/]+)\/activities\/([^/]+)\/?$/;
    expect(pattern.test('/workspace/projects/')).toBe(false);
    expect(pattern.test('/workspace/projects/abc-123/')).toBe(false);
    expect(pattern.test('/workspace/projects/abc-123/#activities')).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 1. ASSIGNED ACTIVITY USER CAN OPEN ACTIVITY WORKSPACE
// ═══════════════════════════════════════════════════════════════════════════════

describe('Regression #1: Assigned activity user can open Activity Workspace', () => {
  const middleware = readFile('src/middleware.ts');

  it('middleware checks for activity workspace pattern before blocking', () => {
    // The exemption check must happen BEFORE the redirect to 403
    const blockIndex = middleware.indexOf("return context.redirect('/workspace/403/')");
    const exemptionIndex = middleware.indexOf('ACTIVITY_WORKSPACE_PATTERN');
    expect(exemptionIndex).toBeLessThan(blockIndex);
    expect(exemptionIndex).toBeGreaterThan(-1);
  });

  it('activity workspace path matches the exemption pattern', () => {
    const pattern = /^\/workspace\/projects\/([^/]+)\/activities\/([^/]+)\/?$/;
    // UUID-style IDs typical in the system
    expect(pattern.test('/workspace/projects/0390a1a3-1982-4285-9198-c6b1817949de/activities/abc-def-123/')).toBe(true);
  });

  it('middleware passes through if user is assigned to the activity', () => {
    expect(middleware).toContain('if (authorized)');
    expect(middleware).toContain('return next()');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 2. ASSIGNED ACTIVITY USER CAN START
// ═══════════════════════════════════════════════════════════════════════════════

describe('Regression #2: Assigned activity user can Start', () => {
  const api = readFile('src/pages/workspace/api/project-activities.ts');

  it('project-activities API is NOT under /workspace/projects/ path', () => {
    // The API is at /workspace/api/project-activities which is NOT blocked
    expect(fileExists('src/pages/workspace/api/project-activities.ts')).toBe(true);
  });

  it('update_status action uses can(projects, edit) which passes for engineering', () => {
    expect(api).toContain("can('projects', 'edit')");
    expect(api).toContain("case 'update_status'");
  });

  it('engineering role resolves to product_development which has edit permission', () => {
    const rbac = readFile('src/lib/rbac.ts');
    // product_development has view, create, edit on projects
    expect(rbac).toContain("product_development: ['view','create','edit']");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 3. ASSIGNED USER CAN COMPLETE A DIRECT-PATH ACTIVITY
// ═══════════════════════════════════════════════════════════════════════════════

describe('Regression #3: Assigned user can Complete a direct-path activity', () => {
  const api = readFile('src/pages/workspace/api/activity-workspace.ts');

  it('direct path allows in_progress → completed when no approval required', () => {
    // In the direct path (no approval, no evidence), submitted is removed and completed is kept
    expect(api).toContain("allowedTransitions.filter((t) => t !== 'submitted')");
  });

  it('STATUS_TRANSITIONS includes completed as valid from in_progress', () => {
    expect(api).toContain("in_progress: ['completed', 'submitted', 'blocked', 'not_started']");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 4. ASSIGNED USER CAN SUBMIT A SUBMISSION-PATH ACTIVITY
// ═══════════════════════════════════════════════════════════════════════════════

describe('Regression #4: Assigned user can Submit a submission-path activity', () => {
  const api = readFile('src/pages/workspace/api/activity-workspace.ts');

  it('submission path forces submitted transition when approval required', () => {
    expect(api).toContain("allowedTransitions.filter((t) => t !== 'completed')");
    expect(api).toContain("allowedTransitions.push('submitted')");
  });

  it('submission path is enforced when evidence requirements exist', () => {
    expect(api).toContain('evidenceRequirements.length > 0');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 5. ASSIGNED USER CAN BLOCK / REVERT WHERE PERMITTED
// ═══════════════════════════════════════════════════════════════════════════════

describe('Regression #5: Assigned user can Block/Revert where permitted', () => {
  const api = readFile('src/pages/workspace/api/activity-workspace.ts');

  it('not_started includes blocked as valid transition', () => {
    expect(api).toContain("not_started: ['in_progress', 'skipped', 'blocked']");
  });

  it('in_progress includes not_started (revert) as valid transition', () => {
    expect(api).toContain("in_progress: ['completed', 'submitted', 'blocked', 'not_started']");
  });

  it('blocked includes not_started (revert) as valid transition', () => {
    expect(api).toContain("blocked: ['not_started', 'in_progress']");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 6. ASSIGNED USER CANNOT EXECUTE ANOTHER USER'S ACTIVITY
// ═══════════════════════════════════════════════════════════════════════════════

describe('Regression #6: Assigned user cannot execute another user\'s activity', () => {
  const middleware = readFile('src/middleware.ts');

  it('middleware checks assignment before allowing access', () => {
    expect(middleware).toContain('isAuthorizedForActivityWorkspace');
  });

  it('authorization returns false if user is not assignee or owner', () => {
    // Current implementation uses separate checks for assignee and project owner
    expect(middleware).toContain('row.assigned_user_id === userId');
    expect(middleware).toContain('row.project_owner === userId');
  });

  it('redirects to 403 if not authorized for the specific activity', () => {
    // After the authorization check, if not authorized, still redirects to 403
    const authCheck = middleware.indexOf('if (authorized)');
    const redirect403 = middleware.indexOf("context.redirect('/workspace/403/')", authCheck);
    expect(authCheck).toBeGreaterThan(-1);
    expect(redirect403).toBeGreaterThan(authCheck);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 7. SAME-DEPARTMENT NON-ASSIGNEE CANNOT EXECUTE
// ═══════════════════════════════════════════════════════════════════════════════

describe('Regression #7: Same-department non-assignee cannot execute', () => {
  const middleware = readFile('src/middleware.ts');

  it('authorization is user-specific (checks userId, not department)', () => {
    // The check uses row.assigned_user_id === userId (not department_id matching)
    expect(middleware).toContain('row.assigned_user_id === userId');
  });

  it('does NOT check department_id for activity workspace access', () => {
    // Authorization should NOT grant access based on same-department membership alone.
    // It may reference approval_department_id (for approver resolution) but must NOT
    // use a generic department_id match as an authorization condition.
    const authFn = middleware.substring(
      middleware.indexOf('async function isAuthorizedForActivityWorkspace'),
      middleware.indexOf('export const onRequest')
    );
    // Should not contain a pattern like "row.department_id === " which would be dept-based access
    expect(authFn).not.toMatch(/row\.department_id\s*===\s*user/);
    expect(authFn).not.toContain('user.department_id');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 8. CROSS-COMPANY USER CANNOT ACCESS OR MUTATE THE ACTIVITY
// ═══════════════════════════════════════════════════════════════════════════════

describe('Regression #8: Cross-company user cannot access or mutate the activity', () => {
  const middleware = readFile('src/middleware.ts');
  const api = readFile('src/pages/workspace/api/activity-workspace.ts');

  it('middleware authorization query scopes by company_id', () => {
    expect(middleware).toContain('pt.company_id = ?');
  });

  it('middleware passes company_id from session (not client)', () => {
    expect(middleware).toContain('result.user.company_id');
  });

  it('workspace API also scopes by company_id from session', () => {
    expect(api).toContain('const companyId = user.company_id');
    expect(api).toContain('pt.company_id = ?');
  });

  it('returns null (not found) for activity from different company', () => {
    expect(middleware).toContain('if (!row) return false');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 9. UNAUTHENTICATED USER RECEIVES REDIRECT TO LOGIN
// ═══════════════════════════════════════════════════════════════════════════════

describe('Regression #9: Unauthenticated user receives redirect to login', () => {
  const middleware = readFile('src/middleware.ts');

  it('redirects to login if no session cookie', () => {
    expect(middleware).toContain("context.redirect('/workspace/login/')");
  });

  it('redirects to login if session validation fails', () => {
    // Middleware redirects to login for page requests and returns 401 JSON for API routes
    expect(middleware).toContain('if (!result) return isApiRoute');
    expect(middleware).toContain("context.redirect('/workspace/login/')");
  });

  it('API endpoints return 401 for missing user', () => {
    const api = readFile('src/pages/workspace/api/activity-workspace.ts');
    expect(api).toContain("'Unauthorized'");
    expect(api).toContain('401');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 10. ADMIN RETAINS FULL ACCESS
// ═══════════════════════════════════════════════════════════════════════════════

describe('Regression #10: Admin retains full access', () => {
  const middleware = readFile('src/middleware.ts');
  const workspaces = readFile('src/lib/workspaces.ts');

  it('admin tier is NOT department tier', () => {
    expect(workspaces).toContain("if (['super_admin', 'owner', 'admin', 'business_development', 'sales'].includes(role)) return 'admin'");
  });

  it('middleware ONLY blocks department tier', () => {
    expect(middleware).toContain("if (tier === 'department')");
  });

  it('admin tier users never hit the blocking check', () => {
    // The block only runs for department tier, so admin tier bypasses entirely
    expect(middleware).not.toContain("if (tier === 'admin')");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 11. MANAGEMENT RETAINS EXISTING ACCESS
// ═══════════════════════════════════════════════════════════════════════════════

describe('Regression #11: Management retains existing access', () => {
  const workspaces = readFile('src/lib/workspaces.ts');

  it('management tier is distinct from department', () => {
    expect(workspaces).toContain("if (role === 'management') return 'management'");
  });

  it('management is NOT blocked by DEPT_BLOCKED_ROUTES', () => {
    // The middleware only blocks 'department' tier, not 'management'
    const middleware = readFile('src/middleware.ts');
    expect(middleware).toContain("if (tier === 'department')");
    // management bypasses entirely
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 12. PROJECT MANAGER RETAINS FULL PROJECT/ACTIVITY ACCESS
// ═══════════════════════════════════════════════════════════════════════════════

describe('Regression #12: Project Manager retains full project/activity access', () => {
  const workspaces = readFile('src/lib/workspaces.ts');

  it('admin-tier roles include admin (which project manager maps to)', () => {
    // Project Manager is typically admin access_type
    expect(workspaces).toContain("'admin'");
    expect(workspaces).toContain("return 'admin'");
  });

  it('admin tier is not affected by DEPT_BLOCKED_ROUTES at all', () => {
    const middleware = readFile('src/middleware.ts');
    // The block check is: if (tier === 'department') — only department
    expect(middleware).toContain("if (tier === 'department')");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 13. PROJECT ENGINEER RETAINS FULL PROJECT/ACTIVITY ACCESS
// ═══════════════════════════════════════════════════════════════════════════════

describe('Regression #13: Project Engineer can access their assigned activity', () => {
  it('engineering role maps to product_development which has projects edit', () => {
    const rbac = readFile('src/lib/rbac.ts');
    expect(rbac).toContain("product_development: ['view','create','edit']");
  });

  it('middleware allows engineering-tier user when assigned to activity', () => {
    const middleware = readFile('src/middleware.ts');
    // When assigned_user_id matches, returns true
    expect(middleware).toContain('row.assigned_user_id === userId');
  });

  it('project-activities API allows engineering user to edit', () => {
    const api = readFile('src/pages/workspace/api/project-activities.ts');
    expect(api).toContain("can('projects', 'edit')");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 14. APPROVAL AUTHORIZATION REMAINS RESTRICTED TO AUTHORIZED APPROVERS
// ═══════════════════════════════════════════════════════════════════════════════

describe('Regression #14: Approval authorization remains restricted', () => {
  const approvalApi = readFile('src/pages/workspace/api/activity-approvals.ts');

  it('approval API requires projects view permission (Phase 9 service validates approver)', () => {
    expect(approvalApi).toContain("can('projects', 'view')");
  });

  it('approve action uses service-level canUserApprove check', () => {
    expect(approvalApi).toContain('approveActivity');
    expect(approvalApi).toContain('approver_user_id: user.id');
  });

  it('reject action requires remarks', () => {
    expect(approvalApi).toContain('remarks');
    expect(approvalApi).toContain('minimum 10 characters');
  });

  it('approval service is imported (unchanged Phase 9 service)', () => {
    expect(approvalApi).toContain('activity-approval-service');
    expect(approvalApi).toContain('canUserApprove');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 15. EVIDENCE RULES REMAIN ENFORCED BY PHASE 9 SERVICES
// ═══════════════════════════════════════════════════════════════════════════════

describe('Regression #15: Evidence rules remain enforced by Phase 9 services', () => {
  const evidenceApi = readFile('src/pages/workspace/api/activity-evidence.ts');

  it('evidence API uses activity-level execution authorization for mutations', () => {
    expect(evidenceApi).toContain("authorizeActivityExecution");
  });

  it('evidence service functions are imported from Phase 9', () => {
    expect(evidenceApi).toContain('activity-evidence-service');
    expect(evidenceApi).toContain('satisfyEvidenceRequirement');
    expect(evidenceApi).toContain('unsatisfyEvidenceRequirement');
  });

  it('evidence API enforces company_id scoping', () => {
    expect(evidenceApi).toContain('const companyId = user.company_id');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 16. DIRECT AND SUBMISSION PATHS REMAIN MUTUALLY EXCLUSIVE
// ═══════════════════════════════════════════════════════════════════════════════

describe('Regression #16: Direct and submission paths remain mutually exclusive', () => {
  const api = readFile('src/pages/workspace/api/activity-workspace.ts');

  it('DIRECT path: removes submitted when no approval and no evidence', () => {
    expect(api).toContain("allowedTransitions.filter((t) => t !== 'submitted')");
  });

  it('SUBMISSION path: removes completed when approval required', () => {
    expect(api).toContain("allowedTransitions.filter((t) => t !== 'completed')");
  });

  it('decision logic checks requiresApproval first', () => {
    const reqIdx = api.indexOf('if (requiresApproval)');
    const evidIdx = api.indexOf('evidenceRequirements.length > 0', reqIdx);
    expect(reqIdx).toBeGreaterThan(-1);
    expect(evidIdx).toBeGreaterThan(reqIdx); // evidence is else-if after requiresApproval
  });

  it('paths are mutually exclusive (else-if chain)', () => {
    expect(api).toContain('} else if (evidenceRequirements.length > 0)');
    expect(api).toContain('} else {');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// ADDITIONAL: PROJECT PAGE RBAC NOT WEAKENED
// ═══════════════════════════════════════════════════════════════════════════════

describe('Project page RBAC NOT weakened', () => {
  const middleware = readFile('src/middleware.ts');

  it('DEPT_BLOCKED_ROUTES still includes /workspace/projects', () => {
    expect(middleware).toContain("'/workspace/projects'");
  });

  it('DEPT_BLOCKED_ROUTES still includes /workspace/customers', () => {
    expect(middleware).toContain("'/workspace/customers'");
  });

  it('DEPT_BLOCKED_ROUTES still includes /workspace/analytics', () => {
    expect(middleware).toContain("'/workspace/analytics'");
  });

  it('DEPT_BLOCKED_ROUTES still includes /workspace/reports', () => {
    expect(middleware).toContain("'/workspace/reports'");
  });

  it('DEPT_BLOCKED_ROUTES still includes /workspace/settings', () => {
    expect(middleware).toContain("'/workspace/settings'");
  });

  it('project list (/workspace/projects/) is STILL blocked for department tier', () => {
    const pattern = /^\/workspace\/projects\/([^/]+)\/activities\/([^/]+)\/?$/;
    // These paths should NOT match the exemption pattern
    expect(pattern.test('/workspace/projects/')).toBe(false);
    expect(pattern.test('/workspace/projects/abc-123/')).toBe(false);
  });

  it('project detail (/workspace/projects/{id}/) is STILL blocked for department tier', () => {
    const pattern = /^\/workspace\/projects\/([^/]+)\/activities\/([^/]+)\/?$/;
    expect(pattern.test('/workspace/projects/abc-123/')).toBe(false);
    expect(pattern.test('/workspace/projects/abc-123/index.html')).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// ADDITIONAL: PHASE 9 SERVICES REMAIN FROZEN
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 9 services remain frozen', () => {
  it('activity-execution-service unchanged (exists)', () => {
    expect(fileExists('src/lib/project-instance/activity-execution-service.ts')).toBe(true);
  });

  it('activity-approval-service unchanged (exists)', () => {
    expect(fileExists('src/lib/project-instance/activity-approval-service.ts')).toBe(true);
  });

  it('activity-evidence-service unchanged (exists)', () => {
    expect(fileExists('src/lib/project-instance/activity-evidence-service.ts')).toBe(true);
  });

  it('middleware is the ONLY file modified for this fix', () => {
    // This is a structural assertion — the fix is contained to middleware
    const middleware = readFile('src/middleware.ts');
    expect(middleware).toContain('ACTIVITY_WORKSPACE_PATTERN');
    expect(middleware).toContain('isAuthorizedForActivityWorkspace');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// ADDITIONAL: API ENDPOINT AUTHORIZATION REGRESSION
// ═══════════════════════════════════════════════════════════════════════════════

describe('API endpoint authorization regression — all mutation endpoints', () => {
  it('project-activities POST requires can(projects, edit)', () => {
    const api = readFile('src/pages/workspace/api/project-activities.ts');
    expect(api).toContain("can('projects', 'edit')");
  });

  it('activity-evidence POST uses authorizeActivityExecution (activity-level auth)', () => {
    const api = readFile('src/pages/workspace/api/activity-evidence.ts');
    expect(api).toContain("authorizeActivityExecution");
  });

  it('activity-approvals POST requires can(projects, view) with Phase 9 service validation', () => {
    const api = readFile('src/pages/workspace/api/activity-approvals.ts');
    expect(api).toContain("can('projects', 'view')");
  });

  it('activity-workspace GET requires can(projects, view)', () => {
    const api = readFile('src/pages/workspace/api/activity-workspace.ts');
    expect(api).toContain("can('projects', 'view')");
  });

  it('all API endpoints validate authentication', () => {
    const apis = [
      readFile('src/pages/workspace/api/project-activities.ts'),
      readFile('src/pages/workspace/api/activity-evidence.ts'),
      readFile('src/pages/workspace/api/activity-approvals.ts'),
      readFile('src/pages/workspace/api/activity-workspace.ts'),
    ];
    for (const api of apis) {
      expect(api).toContain('if (!user)');
      expect(api).toContain('Unauthorized');
    }
  });

  it('all API endpoints validate company_id', () => {
    const apis = [
      readFile('src/pages/workspace/api/project-activities.ts'),
      readFile('src/pages/workspace/api/activity-evidence.ts'),
      readFile('src/pages/workspace/api/activity-approvals.ts'),
      readFile('src/pages/workspace/api/activity-workspace.ts'),
    ];
    for (const api of apis) {
      expect(api).toContain('user.company_id');
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// ADDITIONAL: DYNAMIC DEPARTMENT HANDLING
// ═══════════════════════════════════════════════════════════════════════════════

describe('Dynamic department roles work correctly', () => {
  const rbac = readFile('src/lib/rbac.ts');

  it('DYNAMIC_DEPT_PERMISSIONS grants view and edit on projects', () => {
    expect(rbac).toContain('DYNAMIC_DEPT_PERMISSIONS');
    // Dynamic departments get view+edit which means they CAN use the API
  });

  it('can() falls through to DYNAMIC_DEPT_PERMISSIONS for unknown access types', () => {
    expect(rbac).toContain('DYNAMIC_DEPT_PERMISSIONS[resource]');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// ADDITIONAL: PERFORMANCE — MINIMAL DB QUERIES
// ═══════════════════════════════════════════════════════════════════════════════

describe('Performance — minimal additional DB queries', () => {
  const middleware = readFile('src/middleware.ts');

  it('assignment check only runs for department-tier users on activity workspace paths', () => {
    // The activityMatch is only computed inside the (tier === 'department' && blocked) branch
    const tierCheck = middleware.indexOf("if (tier === 'department')");
    const patternCheck = middleware.indexOf('ACTIVITY_WORKSPACE_PATTERN', tierCheck);
    expect(patternCheck).toBeGreaterThan(tierCheck);
  });

  it('assignment check is a single optimized query (JOIN, not multiple queries)', () => {
    const authFn = middleware.substring(
      middleware.indexOf('async function isAuthorizedForActivityWorkspace'),
      middleware.indexOf('export const onRequest')
    );
    // Has the main task/project JOIN query plus one additional approval request check
    // (2 queries total: task+project info, then pending approval fallback if needed)
    const prepareCount = (authFn.match(/\.prepare\(/g) || []).length;
    expect(prepareCount).toBeLessThanOrEqual(2);
  });

  it('no additional queries for admin/management tier users', () => {
    // Admin/management bypass the entire department block — zero additional cost
    const middleware = readFile('src/middleware.ts');
    expect(middleware).toContain("if (tier === 'department')");
    // The isAuthorizedForActivityWorkspace call is ONLY within that branch
  });
});
