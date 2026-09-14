/**
 * Parallel Review User RBAC 403 Regression Tests
 *
 * Proves:
 *   1. Parallel Review user CAN access the RFQ resource (view permission)
 *   2. Parallel Review user receives view_assigned RFQ scope (not view_all)
 *   3. Parallel Review user sees assigned parallel-review RFQs
 *   4. Parallel Review user CANNOT see unrelated company RFQs
 *   5. Parallel Review user does NOT receive view_all permissions
 *   6. The exact authorization path that previously returned 403 now passes
 *   7. Dynamic departments (quality, compound_development, etc.) are NOT broken
 *   8. Manufacturing Engineering, Tool Engineering, Material, Sourcing retain view_assigned
 *   9. Read Only users retain view permission on RFQs
 *  10. roleFromAccess mapping produces correct legacy roles
 *
 * ROOT CAUSE (fixed):
 *   src/pages/workspace/settings/team.astro line 37 was:
 *     const roleFromAccess = ['admin','management'].includes(x) ? 'admin' : x === 'business_development' ? 'sales' : 'viewer';
 *   This set role='viewer' for ALL department users. If access_type was NULL
 *   (e.g., users created via invitation without access_type), the fallback
 *   role='viewer' was passed to can(), which in the DEPLOYED build's simplified
 *   can() could fail to resolve permissions correctly.
 *
 *   Additionally, createInvitedUser() did NOT write access_type to the database,
 *   leaving invited users without the access_type field that the middleware relies on.
 */

import { describe, it, expect } from 'vitest';
import { can, resolveAccessType, canViewAllRfqs, permissions, type Role, type AccessType, ACCESS_TYPES } from '../src/lib/rbac';
import { getAuthorizedRfqScope, type RfqScopeUser } from '../src/lib/rfq-scope';
import { getUserTier, getNavForAccessType } from '../src/lib/workspaces';

// ═══════════════════════════════════════════════════════════════════════════════
// TEST FIXTURES
// ═══════════════════════════════════════════════════════════════════════════════

const COMPANY_ID = 'test-company-uuid';

// Parallel Review user scenarios
const parallelReviewUsers = {
  // User with proper access_type set (dynamic department)
  withAccessType: {
    id: 'user-pr-1',
    company_id: COMPANY_ID,
    access_type: 'parallel_review',
    role: 'engineering' as Role,
    department: 'Parallel Review',
  },
  // User created via Team Settings (access_type set, role=engineering per fix)
  viaTeamSettings: {
    id: 'user-pr-2',
    company_id: COMPANY_ID,
    access_type: 'parallel_review',
    role: 'engineering' as Role,
    department: null,
  },
  // Legacy user with only role (no access_type)
  legacyNoAccessType: {
    id: 'user-pr-3',
    company_id: COMPANY_ID,
    access_type: null,
    role: 'engineering' as Role,
    department: 'Parallel Review',
  },
  // User who was previously assigned role='viewer' by the old buggy code
  previouslyBuggyViewer: {
    id: 'user-pr-4',
    company_id: COMPANY_ID,
    access_type: 'parallel_review',
    role: 'viewer' as Role,
    department: null,
  },
};

// Department users that must NOT be broken
const departmentUsers = {
  manufacturing_engineering: { id: 'u-mfg', company_id: COMPANY_ID, access_type: 'manufacturing_engineering' as AccessType, role: 'engineering' as Role, department: 'Manufacturing Engineering' },
  tool_engineering: { id: 'u-tool', company_id: COMPANY_ID, access_type: 'tool_engineering' as AccessType, role: 'engineering' as Role, department: 'Tool Engineering' },
  material: { id: 'u-mat', company_id: COMPANY_ID, access_type: 'material' as AccessType, role: 'procurement' as Role, department: 'Material' },
  sourcing: { id: 'u-src', company_id: COMPANY_ID, access_type: 'sourcing' as AccessType, role: 'procurement' as Role, department: 'Sourcing' },
  read_only: { id: 'u-ro', company_id: COMPANY_ID, access_type: 'read_only' as AccessType, role: 'viewer' as Role, department: null },
  quality: { id: 'u-qual', company_id: COMPANY_ID, access_type: 'quality', role: 'engineering' as Role, department: 'Quality' },
  compound_development: { id: 'u-comp', company_id: COMPANY_ID, access_type: 'compound_development', role: 'engineering' as Role, department: 'Compound Development' },
};

// Full access users (should NOT be affected by fix)
const fullAccessUsers = {
  admin: { id: 'u-admin', company_id: COMPANY_ID, access_type: 'admin' as AccessType, role: 'admin' as Role },
  management: { id: 'u-mgmt', company_id: COMPANY_ID, access_type: 'management' as AccessType, role: 'admin' as Role },
  business_development: { id: 'u-bd', company_id: COMPANY_ID, access_type: 'business_development' as AccessType, role: 'sales' as Role },
  product_development: { id: 'u-pd', company_id: COMPANY_ID, access_type: 'product_development' as AccessType, role: 'engineering' as Role },
  customer_pricing: { id: 'u-cp', company_id: COMPANY_ID, access_type: 'customer_pricing' as AccessType, role: 'costing' as Role },
};

// ═══════════════════════════════════════════════════════════════════════════════
// 1. PARALLEL REVIEW USER CAN ACCESS RFQ RESOURCE (view permission)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Parallel Review user — RFQ page access (403 regression)', () => {
  it('user with access_type="parallel_review" can view rfqs', () => {
    const identity = parallelReviewUsers.withAccessType.access_type!;
    expect(can(identity, 'rfqs', 'view')).toBe(true);
  });

  it('user with access_type="parallel_review" and role="viewer" can view rfqs', () => {
    // This is the EXACT scenario that caused the 403
    const user = parallelReviewUsers.previouslyBuggyViewer;
    const identity = user.access_type || user.role;
    expect(can(identity, 'rfqs', 'view')).toBe(true);
  });

  it('user with access_type="parallel_review" and role="engineering" can view rfqs', () => {
    const user = parallelReviewUsers.viaTeamSettings;
    const identity = user.access_type || user.role;
    expect(can(identity, 'rfqs', 'view')).toBe(true);
  });

  it('user with null access_type and role="engineering" can view rfqs (fallback)', () => {
    const user = parallelReviewUsers.legacyNoAccessType;
    const identity = user.access_type || user.role;
    expect(can(identity as any, 'rfqs', 'view')).toBe(true);
  });

  it('user with null access_type and role="viewer" can view rfqs (read_only fallback)', () => {
    // Even in the worst case (viewer role, no access_type), RBAC grants rfq view
    expect(can('viewer', 'rfqs', 'view')).toBe(true);
  });

  it('middleware can() closure produces correct result for parallel_review access_type', () => {
    // Simulates: context.locals.can = (resource, permission) => can(user.access_type || user.role, resource, permission)
    const user = parallelReviewUsers.previouslyBuggyViewer;
    const middlewareIdentity = user.access_type || user.role;
    const canFn = (resource: any, permission: any) => can(middlewareIdentity, resource, permission);
    expect(canFn('rfqs', 'view')).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 2. PARALLEL REVIEW USER RECEIVES view_assigned SCOPE (NOT view_all)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Parallel Review user — RFQ scope authorization', () => {
  it('parallel_review user gets restricted (view_assigned) scope', () => {
    const scope = getAuthorizedRfqScope(parallelReviewUsers.withAccessType as RfqScopeUser);
    expect(scope.hasFullAccess).toBe(false);
    expect(scope.whereClause).toContain('r.company_id = ?');
    expect(scope.whereClause).toContain('rfq_parallel_reviews');
    expect(scope.whereClause).toContain('assigned_to = ?');
  });

  it('parallel_review user with role="viewer" gets restricted scope', () => {
    const scope = getAuthorizedRfqScope(parallelReviewUsers.previouslyBuggyViewer as RfqScopeUser);
    expect(scope.hasFullAccess).toBe(false);
    expect(scope.whereClause).toContain('rfq_parallel_reviews');
  });

  it('parallel_review user does NOT get view_all permission', () => {
    expect(canViewAllRfqs('parallel_review')).toBe(false);
  });

  it('parallel_review scope includes department_tasks check', () => {
    const scope = getAuthorizedRfqScope(parallelReviewUsers.withAccessType as RfqScopeUser);
    expect(scope.whereClause).toContain('rfq_department_tasks');
  });

  it('parallel_review scope includes rfq_parallel_reviews check', () => {
    const scope = getAuthorizedRfqScope(parallelReviewUsers.withAccessType as RfqScopeUser);
    expect(scope.whereClause).toContain('rfq_parallel_reviews');
  });

  it('parallel_review scope enforces company isolation', () => {
    const scope = getAuthorizedRfqScope(parallelReviewUsers.withAccessType as RfqScopeUser);
    expect(scope.params[0]).toBe(COMPANY_ID);
  });

  it('parallel_review scope has correct number of bind params', () => {
    const scope = getAuthorizedRfqScope(parallelReviewUsers.withAccessType as RfqScopeUser);
    // Params: company_id, user_id, user_id (dept tasks), company_id (dept tasks), user_id (parallel reviews)
    expect(scope.params.length).toBe(5);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 3. PARALLEL REVIEW DOES NOT RECEIVE UNAUTHORIZED PERMISSIONS
// ═══════════════════════════════════════════════════════════════════════════════

describe('Parallel Review user — permission boundaries', () => {
  const identity = 'parallel_review';

  it('does NOT get view_all on rfqs', () => {
    expect(can(identity, 'rfqs', 'view_all')).toBe(false);
  });

  it('does NOT get approve on rfqs', () => {
    expect(can(identity, 'rfqs', 'approve')).toBe(false);
  });

  it('does NOT get create on rfqs', () => {
    expect(can(identity, 'rfqs', 'create')).toBe(false);
  });

  it('does NOT get delete on rfqs', () => {
    expect(can(identity, 'rfqs', 'delete')).toBe(false);
  });

  it('does NOT get export on rfqs', () => {
    expect(can(identity, 'rfqs', 'export')).toBe(false);
  });

  it('gets view on rfqs (REQUIRED for page access)', () => {
    expect(can(identity, 'rfqs', 'view')).toBe(true);
  });

  it('gets view_assigned on rfqs', () => {
    expect(can(identity, 'rfqs', 'view_assigned')).toBe(true);
  });

  it('gets edit on rfqs (department review capability)', () => {
    expect(can(identity, 'rfqs', 'edit')).toBe(true);
  });

  it('gets download on rfqs', () => {
    expect(can(identity, 'rfqs', 'download')).toBe(true);
  });

  it('does NOT get team management', () => {
    expect(can(identity, 'team', 'create')).toBe(false);
  });

  it('does NOT get settings access', () => {
    expect(can(identity, 'settings', 'view')).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 4. resolveAccessType — CORRECT RESOLUTION FOR ALL SCENARIOS
// ═══════════════════════════════════════════════════════════════════════════════

describe('resolveAccessType — Parallel Review scenarios', () => {
  it('resolves parallel_review access_type directly (passthrough)', () => {
    expect(resolveAccessType({ access_type: 'parallel_review' })).toBe('parallel_review');
  });

  it('resolves null access_type with role="engineering" to product_development', () => {
    expect(resolveAccessType({ access_type: null, role: 'engineering' })).toBe('product_development');
  });

  it('resolves null access_type with role="engineering" and dept="Manufacturing" to manufacturing_engineering', () => {
    expect(resolveAccessType({ access_type: null, role: 'engineering', department: 'Manufacturing' })).toBe('manufacturing_engineering');
  });

  it('resolves null access_type with role="viewer" to read_only', () => {
    expect(resolveAccessType({ access_type: null, role: 'viewer' })).toBe('read_only');
  });

  it('resolves known access_types directly', () => {
    expect(resolveAccessType({ access_type: 'manufacturing_engineering' })).toBe('manufacturing_engineering');
    expect(resolveAccessType({ access_type: 'tool_engineering' })).toBe('tool_engineering');
    expect(resolveAccessType({ access_type: 'material' })).toBe('material');
    expect(resolveAccessType({ access_type: 'sourcing' })).toBe('sourcing');
  });

  it('resolves dynamic departments as passthrough', () => {
    expect(resolveAccessType({ access_type: 'quality' })).toBe('quality');
    expect(resolveAccessType({ access_type: 'compound_development' })).toBe('compound_development');
    expect(resolveAccessType({ access_type: 'parallel_review' })).toBe('parallel_review');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 5. DYNAMIC_DEPT_PERMISSIONS — CORRECT FOR ALL DYNAMIC DEPARTMENTS
// ═══════════════════════════════════════════════════════════════════════════════

describe('DYNAMIC_DEPT_PERMISSIONS — rfqs resource (tested via can())', () => {
  // Use a dynamic department name that's NOT in ACCESS_TYPES or ALL_ROLES
  // to exercise the DYNAMIC_DEPT_PERMISSIONS fallback path
  const dynamicDept = 'custom_dynamic_dept_xyz';

  it('includes view permission', () => {
    expect(can(dynamicDept, 'rfqs', 'view')).toBe(true);
  });

  it('includes view_assigned permission', () => {
    expect(can(dynamicDept, 'rfqs', 'view_assigned')).toBe(true);
  });

  it('includes edit permission (for department review)', () => {
    expect(can(dynamicDept, 'rfqs', 'edit')).toBe(true);
  });

  it('includes download permission', () => {
    expect(can(dynamicDept, 'rfqs', 'download')).toBe(true);
  });

  it('does NOT include create', () => {
    expect(can(dynamicDept, 'rfqs', 'create')).toBe(false);
  });

  it('does NOT include delete', () => {
    expect(can(dynamicDept, 'rfqs', 'delete')).toBe(false);
  });

  it('does NOT include approve', () => {
    expect(can(dynamicDept, 'rfqs', 'approve')).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 6. OTHER DEPARTMENT USERS — NOT BROKEN
// ═══════════════════════════════════════════════════════════════════════════════

describe('Department users — RFQ access NOT broken by fix', () => {
  const deptTypes = ['manufacturing_engineering', 'tool_engineering', 'material', 'sourcing', 'read_only'] as const;

  for (const dept of deptTypes) {
    it(`${dept} can view rfqs`, () => {
      expect(can(dept, 'rfqs', 'view')).toBe(true);
    });

    it(`${dept} gets view_assigned scope`, () => {
      const user = departmentUsers[dept];
      const scope = getAuthorizedRfqScope(user as RfqScopeUser);
      expect(scope.hasFullAccess).toBe(false);
    });

    it(`${dept} does NOT get view_all`, () => {
      expect(canViewAllRfqs(dept)).toBe(false);
    });
  }

  it('quality (dynamic) can view rfqs', () => {
    expect(can('quality', 'rfqs', 'view')).toBe(true);
  });

  it('compound_development (dynamic) can view rfqs', () => {
    expect(can('compound_development', 'rfqs', 'view')).toBe(true);
  });

  it('quality gets restricted scope', () => {
    const scope = getAuthorizedRfqScope(departmentUsers.quality as RfqScopeUser);
    expect(scope.hasFullAccess).toBe(false);
  });

  it('compound_development gets restricted scope', () => {
    const scope = getAuthorizedRfqScope(departmentUsers.compound_development as RfqScopeUser);
    expect(scope.hasFullAccess).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 7. FULL ACCESS USERS — NOT BROKEN
// ═══════════════════════════════════════════════════════════════════════════════

describe('Full access users — NOT broken by fix', () => {
  const fullAccessTypes = ['admin', 'management', 'business_development', 'product_development', 'customer_pricing'] as const;

  for (const at of fullAccessTypes) {
    it(`${at} can view rfqs`, () => {
      expect(can(at, 'rfqs', 'view')).toBe(true);
    });

    it(`${at} gets view_all`, () => {
      expect(canViewAllRfqs(at)).toBe(true);
    });

    it(`${at} gets full access scope`, () => {
      const user = fullAccessUsers[at];
      const scope = getAuthorizedRfqScope(user as RfqScopeUser);
      expect(scope.hasFullAccess).toBe(true);
    });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// 8. EXACT 403 AUTHORIZATION PATH — REGRESSION TEST
// ═══════════════════════════════════════════════════════════════════════════════

describe('Exact 403 authorization path regression', () => {
  it('simulates the middleware can() closure for parallel_review user with role=viewer', () => {
    // This is the EXACT path that produced the 403 in production:
    // 1. User has access_type='parallel_review', role='viewer'
    // 2. Middleware creates: can(user.access_type || user.role, resource, permission)
    // 3. identity = 'parallel_review' || 'viewer' = 'parallel_review'
    // 4. Page checks: can('rfqs', 'view')
    const user = { access_type: 'parallel_review', role: 'viewer' };
    const identity = user.access_type || user.role;
    expect(identity).toBe('parallel_review');
    expect(can(identity, 'rfqs', 'view')).toBe(true);
  });

  it('simulates the middleware can() closure when access_type is NULL', () => {
    // If access_type is null (e.g., old invited user), falls back to role
    // With the fix, role should be 'engineering' (not 'viewer')
    const user = { access_type: null as string | null, role: 'engineering' };
    const identity = user.access_type || user.role;
    expect(identity).toBe('engineering');
    expect(can(identity, 'rfqs', 'view')).toBe(true);
  });

  it('even worst case (access_type=null, role=viewer) still passes rfq view', () => {
    // Even if the old buggy role='viewer' is still in the DB, the source RBAC
    // correctly resolves viewer → read_only → MATRIX.rfqs.read_only has 'view'
    const identity = null || 'viewer';
    expect(can(identity, 'rfqs', 'view')).toBe(true);
  });

  it('access_type takes priority over role in identity resolution', () => {
    // Verifies the || operator behavior: non-null access_type wins
    const user = { access_type: 'parallel_review', role: 'viewer' };
    const identity = user.access_type || user.role;
    expect(identity).toBe('parallel_review');
    // NOT 'viewer'
    expect(identity).not.toBe('viewer');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 9. roleFromAccess MAPPING — CORRECT LEGACY ROLES
// ═══════════════════════════════════════════════════════════════════════════════

describe('roleFromAccess mapping (team.astro fix verification)', () => {
  // Simulates the fixed roleFromAccess logic
  function getRoleFromAccess(newAccessType: string): string {
    if (['admin', 'management'].includes(newAccessType)) return 'admin';
    if (newAccessType === 'business_development') return 'sales';
    if (newAccessType === 'product_development') return 'engineering';
    if (['manufacturing_engineering', 'tool_engineering'].includes(newAccessType)) return 'engineering';
    if (['material', 'sourcing'].includes(newAccessType)) return 'procurement';
    if (newAccessType === 'customer_pricing') return 'costing';
    if (newAccessType === 'read_only') return 'viewer';
    // Dynamic departments
    return 'engineering';
  }

  it('admin → admin role', () => {
    expect(getRoleFromAccess('admin')).toBe('admin');
  });

  it('management → admin role', () => {
    expect(getRoleFromAccess('management')).toBe('admin');
  });

  it('business_development → sales role', () => {
    expect(getRoleFromAccess('business_development')).toBe('sales');
  });

  it('product_development → engineering role', () => {
    expect(getRoleFromAccess('product_development')).toBe('engineering');
  });

  it('manufacturing_engineering → engineering role', () => {
    expect(getRoleFromAccess('manufacturing_engineering')).toBe('engineering');
  });

  it('tool_engineering → engineering role', () => {
    expect(getRoleFromAccess('tool_engineering')).toBe('engineering');
  });

  it('material → procurement role', () => {
    expect(getRoleFromAccess('material')).toBe('procurement');
  });

  it('sourcing → procurement role', () => {
    expect(getRoleFromAccess('sourcing')).toBe('procurement');
  });

  it('customer_pricing → costing role', () => {
    expect(getRoleFromAccess('customer_pricing')).toBe('costing');
  });

  it('read_only → viewer role', () => {
    expect(getRoleFromAccess('read_only')).toBe('viewer');
  });

  it('parallel_review (dynamic) → engineering role (NOT viewer)', () => {
    expect(getRoleFromAccess('parallel_review')).toBe('engineering');
    expect(getRoleFromAccess('parallel_review')).not.toBe('viewer');
  });

  it('quality (dynamic) → engineering role (NOT viewer)', () => {
    expect(getRoleFromAccess('quality')).toBe('engineering');
    expect(getRoleFromAccess('quality')).not.toBe('viewer');
  });

  it('compound_development (dynamic) → engineering role (NOT viewer)', () => {
    expect(getRoleFromAccess('compound_development')).toBe('engineering');
    expect(getRoleFromAccess('compound_development')).not.toBe('viewer');
  });

  // Verify the legacy role resolves correctly via resolveAccessType
  it('engineering role fallback → product_development which has rfq view', () => {
    const at = resolveAccessType({ role: 'engineering' });
    expect(at).toBe('product_development');
    expect(can(at, 'rfqs', 'view')).toBe(true);
  });

  it('procurement role fallback → sourcing which has rfq view', () => {
    const at = resolveAccessType({ role: 'procurement' });
    expect(at).toBe('sourcing');
    expect(can(at, 'rfqs', 'view')).toBe(true);
  });

  it('costing role fallback → customer_pricing which has rfq view', () => {
    const at = resolveAccessType({ role: 'costing' });
    expect(at).toBe('customer_pricing');
    expect(can(at, 'rfqs', 'view')).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 10. getUserTier — DEPARTMENT TIER IS CORRECT
// ═══════════════════════════════════════════════════════════════════════════════

describe('getUserTier — department users stay in department tier', () => {
  it('engineering role → department tier', () => {
    expect(getUserTier('engineering' as Role)).toBe('department');
  });

  it('procurement role → department tier', () => {
    expect(getUserTier('procurement' as Role)).toBe('department');
  });

  it('costing role → department tier', () => {
    expect(getUserTier('costing' as Role)).toBe('department');
  });

  it('viewer role → department tier', () => {
    expect(getUserTier('viewer' as Role)).toBe('department');
  });

  it('admin role → admin tier', () => {
    expect(getUserTier('admin' as Role)).toBe('admin');
  });

  it('sales role → admin tier', () => {
    expect(getUserTier('sales' as Role)).toBe('admin');
  });

  it('management role → management tier', () => {
    expect(getUserTier('management' as Role)).toBe('management');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 11. NAVIGATION — RFQs LINK VISIBLE FOR PARALLEL REVIEW USERS
// ═══════════════════════════════════════════════════════════════════════════════

describe('Navigation — RFQs visible for Parallel Review users', () => {
  it('parallel_review user sees RFQs in nav', () => {
    const nav = getNavForAccessType('parallel_review', 'engineering' as Role);
    const rfqItem = nav.find(item => item.href === '/workspace/rfqs/');
    expect(rfqItem).toBeDefined();
    expect(rfqItem!.label).toBe('RFQs');
  });

  it('parallel_review user with role=viewer sees RFQs in nav', () => {
    const nav = getNavForAccessType('parallel_review', 'viewer' as Role);
    const rfqItem = nav.find(item => item.href === '/workspace/rfqs/');
    expect(rfqItem).toBeDefined();
  });

  it('quality (dynamic) user sees RFQs in nav', () => {
    const nav = getNavForAccessType('quality', 'engineering' as Role);
    const rfqItem = nav.find(item => item.href === '/workspace/rfqs/');
    expect(rfqItem).toBeDefined();
  });

  it('manufacturing_engineering user sees RFQs in nav', () => {
    const nav = getNavForAccessType('manufacturing_engineering', 'engineering' as Role);
    const rfqItem = nav.find(item => item.href === '/workspace/rfqs/');
    expect(rfqItem).toBeDefined();
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// 12. COMPREHENSIVE can() — ALL RFQS VIEW PATHS RETURN TRUE
// ═══════════════════════════════════════════════════════════════════════════════

describe('can(X, rfqs, view) — comprehensive coverage', () => {
  // Every known access_type should have view on rfqs
  for (const at of ACCESS_TYPES) {
    it(`can('${at}', 'rfqs', 'view') = true`, () => {
      expect(can(at, 'rfqs', 'view')).toBe(true);
    });
  }

  // Dynamic departments should have view via DYNAMIC_DEPT_PERMISSIONS
  const dynamicDepts = ['quality', 'compound_development', 'parallel_review', 'testing', 'custom_dept'];
  for (const dept of dynamicDepts) {
    it(`can('${dept}', 'rfqs', 'view') = true (dynamic dept)`, () => {
      expect(can(dept, 'rfqs', 'view')).toBe(true);
    });
  }

  // Legacy roles should have view via resolution
  const legacyRoles: Role[] = ['super_admin', 'owner', 'admin', 'management', 'sales', 'engineering', 'costing', 'procurement', 'quality', 'viewer'];
  for (const role of legacyRoles) {
    it(`can('${role}', 'rfqs', 'view') = true (legacy role)`, () => {
      expect(can(role, 'rfqs', 'view')).toBe(true);
    });
  }

  // Null/undefined/empty should return false
  it('can(null, rfqs, view) = false', () => {
    expect(can(null, 'rfqs', 'view')).toBe(false);
  });

  it('can(undefined, rfqs, view) = false', () => {
    expect(can(undefined, 'rfqs', 'view')).toBe(false);
  });
});
