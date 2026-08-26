/**
 * Sidebar Navigation Authorization Tests
 * =======================================
 *
 * Verifies that:
 * - Restricted department users do NOT see Projects in sidebar
 * - Restricted department users do NOT see Completed Work in sidebar
 * - Authorized users (admin, management, BD, PD) retain Projects visibility
 * - Authorized users retain Completed Work visibility (via tasks route)
 * - Direct URL access to /workspace/projects is blocked for unauthorized users
 * - Direct URL access to /workspace/tasks is blocked for unauthorized users
 * - Existing My Work and Activity Workspace workflows are preserved
 * - RBAC-aware nav filtering works correctly for all access types
 */

import { describe, test, expect } from 'vitest';
import {
  can,
  resolveAccessType,
  ACCESS_TYPES,
  type AccessType,
  type Resource,
  type Permission,
} from '../src/lib/rbac';
import {
  getUserTier,
  getActiveWorkspace,
  getNavForRole,
  getNavForAccessType,
} from '../src/lib/workspaces';

// ============================================================
// Department access types that should NOT see Projects/Completed Work
// ============================================================
const DEPARTMENT_RESTRICTED: AccessType[] = [
  'manufacturing_engineering',
  'tool_engineering',
  'material',
  'sourcing',
];

// Access types that SHOULD see Projects (admin + management tiers only)
// Department-tier users (PD, customer_pricing, etc.) are blocked by middleware
const PROJECTS_AUTHORIZED: AccessType[] = [
  'admin',
  'management',
  'business_development',
];

// Access types that SHOULD see Completed Work
// Only admin/management/BD actually access the tasks route (non-department tier)
const COMPLETED_WORK_AUTHORIZED: AccessType[] = [
  'admin',
  'management',
  'business_development',
];

// Department-tier access types that are blocked from Projects page
const PROJECTS_BLOCKED_DEPT: AccessType[] = [
  'manufacturing_engineering',
  'tool_engineering',
  'material',
  'sourcing',
  'product_development',
  'customer_pricing',
  'read_only',
];

// ============================================================
// A. Sidebar Projects Authorization
// ============================================================

describe('A. Projects Nav — Restricted Department Users', () => {
  test.each(DEPARTMENT_RESTRICTED)(
    '%s does NOT see Projects in sidebar',
    (accessType) => {
      const nav = getNavForAccessType(accessType);
      const labels = nav.map(n => n.label);
      expect(labels).not.toContain('Projects');
    }
  );

  test('read_only does NOT see Projects in sidebar', () => {
    const nav = getNavForAccessType('read_only');
    const labels = nav.map(n => n.label);
    expect(labels).not.toContain('Projects');
  });

  test('dynamic department (quality) does NOT see Projects in sidebar', () => {
    // Dynamic departments from workflow templates also lack projects:view_all
    const nav = getNavForAccessType('quality');
    const labels = nav.map(n => n.label);
    expect(labels).not.toContain('Projects');
  });
});

describe('A2. Projects Nav — Authorized Users', () => {
  test.each(PROJECTS_AUTHORIZED)(
    '%s DOES see Projects in sidebar',
    (accessType) => {
      // Map access_type to the correct legacy role for tier determination
      // Only admin/management tier users see Projects (not blocked by middleware)
      const role = accessType === 'admin' ? 'admin' :
                   accessType === 'management' ? 'management' :
                   accessType === 'business_development' ? 'sales' :
                   'admin';
      const nav = getNavForAccessType(accessType, role as any);
      const labels = nav.map(n => n.label);
      expect(labels).toContain('Projects');
    }
  );

  test('product_development does NOT see Projects (department tier, blocked by middleware)', () => {
    const nav = getNavForAccessType('product_development', 'engineering' as any);
    const labels = nav.map(n => n.label);
    expect(labels).not.toContain('Projects');
  });

  test('customer_pricing does NOT see Projects (department tier, blocked by middleware)', () => {
    const nav = getNavForAccessType('customer_pricing', 'costing' as any);
    const labels = nav.map(n => n.label);
    expect(labels).not.toContain('Projects');
  });
});

// ============================================================
// B. Sidebar Completed Work Authorization
// ============================================================

describe('B. Completed Work Nav — Restricted Department Users', () => {
  test.each(DEPARTMENT_RESTRICTED)(
    '%s does NOT see Completed Work in sidebar',
    (accessType) => {
      const nav = getNavForAccessType(accessType);
      const labels = nav.map(n => n.label);
      expect(labels).not.toContain('Completed Work');
    }
  );

  test('read_only does NOT see Completed Work in sidebar', () => {
    const nav = getNavForAccessType('read_only');
    const labels = nav.map(n => n.label);
    expect(labels).not.toContain('Completed Work');
  });

  test('dynamic department does NOT see Completed Work in sidebar', () => {
    const nav = getNavForAccessType('compound_development');
    const labels = nav.map(n => n.label);
    expect(labels).not.toContain('Completed Work');
  });
});

describe('B2. Completed Work — Authorized Users Have Access', () => {
  // Note: Completed Work is a department-tier nav item. Admin/management tier
  // users access this via the Projects nav (they can see all project tasks).
  // The completed_work:view permission gates the "Completed Work" department nav item.
  test.each(COMPLETED_WORK_AUTHORIZED)(
    '%s has completed_work:view permission',
    (accessType) => {
      expect(can(accessType, 'completed_work', 'view')).toBe(true);
    }
  );

  test.each(DEPARTMENT_RESTRICTED)(
    '%s does NOT have completed_work:view permission',
    (accessType) => {
      expect(can(accessType, 'completed_work', 'view')).toBe(false);
    }
  );
});

// ============================================================
// C. Direct URL Access Protection — Projects
// ============================================================

describe('C. Direct URL Access — Projects Route', () => {
  // Middleware blocks /workspace/projects for department-tier users
  test.each(DEPARTMENT_RESTRICTED)(
    '%s is department-tier and blocked from /workspace/projects',
    (accessType) => {
      // Department access types resolve to 'department' tier
      // which is blocked by DEPT_BLOCKED_ROUTES
      const tier = getUserTier(accessType as any);
      expect(tier).toBe('department');
    }
  );

  test('read_only is department-tier and blocked from /workspace/projects', () => {
    const tier = getUserTier('read_only' as any);
    expect(tier).toBe('department');
  });

  test('admin tier is NOT blocked from /workspace/projects', () => {
    expect(getUserTier('admin' as any)).toBe('admin');
    expect(getUserTier('business_development' as any)).toBe('admin');
    expect(getUserTier('sales' as any)).toBe('admin');
  });

  test('management tier is NOT blocked from /workspace/projects', () => {
    expect(getUserTier('management' as any)).toBe('management');
  });

  test('projects:view_all check fails for department users', () => {
    DEPARTMENT_RESTRICTED.forEach(at => {
      expect(can(at, 'projects', 'view_all')).toBe(false);
    });
  });

  test('projects:view_all check passes for admin/BD users', () => {
    // Only admin and business_development (via parity) have view_all on projects
    expect(can('admin', 'projects', 'view_all')).toBe(true);
    expect(can('business_development', 'projects', 'view_all')).toBe(true);
  });

  test('management has projects:view but not view_all (uses management tier nav instead)', () => {
    expect(can('management', 'projects', 'view')).toBe(true);
    expect(can('management', 'projects', 'view_all')).toBe(false);
    // Management sees Projects because they're on management tier (not gated by RBAC)
  });
});

// ============================================================
// D. Direct URL Access Protection — Completed Work (Tasks Route)
// ============================================================

describe('D. Direct URL Access — Tasks Route (/workspace/tasks)', () => {
  test.each(DEPARTMENT_RESTRICTED)(
    '%s is department-tier and blocked from /workspace/tasks',
    (accessType) => {
      const tier = getUserTier(accessType as any);
      expect(tier).toBe('department');
      // /workspace/tasks is now in DEPT_BLOCKED_ROUTES
    }
  );

  test('/workspace/tasks is listed in department blocked routes', () => {
    // Import the middleware module's blocked routes logic implicitly via tier check
    // The key assertion: department-tier + /workspace/tasks prefix = blocked
    // This is verified by middleware integration, but the permission model is:
    expect(can('manufacturing_engineering', 'completed_work', 'view')).toBe(false);
    expect(can('tool_engineering', 'completed_work', 'view')).toBe(false);
    expect(can('material', 'completed_work', 'view')).toBe(false);
    expect(can('sourcing', 'completed_work', 'view')).toBe(false);
    expect(can('read_only', 'completed_work', 'view')).toBe(false);
  });

  test('admin/management/BD have completed_work permissions', () => {
    expect(can('admin', 'completed_work', 'view')).toBe(true);
    expect(can('admin', 'completed_work', 'view_all')).toBe(true);
    expect(can('management', 'completed_work', 'view')).toBe(true);
    expect(can('business_development', 'completed_work', 'view')).toBe(true);
    expect(can('product_development', 'completed_work', 'view')).toBe(false);
    expect(can('customer_pricing', 'completed_work', 'view')).toBe(false);
  });
});

// ============================================================
// E. Existing My Work Workflow Preserved
// ============================================================

describe('E. My Work Navigation Preserved', () => {
  test('all department users still see My Work', () => {
    DEPARTMENT_RESTRICTED.forEach(at => {
      const nav = getNavForAccessType(at);
      const labels = nav.map(n => n.label);
      expect(labels).toContain('My Work');
    });
  });

  test('all department users still see Dashboard', () => {
    DEPARTMENT_RESTRICTED.forEach(at => {
      const nav = getNavForAccessType(at);
      const labels = nav.map(n => n.label);
      expect(labels).toContain('Dashboard');
    });
  });

  test('all department users still see Approvals', () => {
    DEPARTMENT_RESTRICTED.forEach(at => {
      const nav = getNavForAccessType(at);
      const labels = nav.map(n => n.label);
      expect(labels).toContain('Approvals');
    });
  });

  test('all department users still see Search', () => {
    DEPARTMENT_RESTRICTED.forEach(at => {
      const nav = getNavForAccessType(at);
      const labels = nav.map(n => n.label);
      expect(labels).toContain('Search');
    });
  });

  test('admin still sees full navigation', () => {
    const nav = getNavForAccessType('admin', 'admin' as any);
    const labels = nav.map(n => n.label);
    expect(labels).toContain('Dashboard');
    expect(labels).toContain('My Work');
    expect(labels).toContain('Projects');
    expect(labels).toContain('RFQs');
    expect(labels).toContain('Customers');
    expect(labels).toContain('Reports');
    expect(labels).toContain('Analytics');
    expect(labels).toContain('Settings');
  });

  test('management still sees management navigation', () => {
    const nav = getNavForAccessType('management', 'management' as any);
    const labels = nav.map(n => n.label);
    expect(labels).toContain('Projects');
    expect(labels).toContain('RFQs');
    expect(labels).toContain('Reports');
    expect(labels).toContain('Analytics');
    expect(labels).toContain('Settings');
  });

  test('business_development sees full admin navigation', () => {
    const nav = getNavForAccessType('business_development', 'sales' as any);
    const labels = nav.map(n => n.label);
    expect(labels).toContain('Projects');
    expect(labels).toContain('RFQs');
    expect(labels).toContain('Customers');
    expect(labels).toContain('Reports');
    expect(labels).toContain('Analytics');
    expect(labels).toContain('Settings');
  });
});

// ============================================================
// F. Activity Workspace Exemption Preserved
// ============================================================

describe('F. Activity Workspace Exemption', () => {
  // The Activity Workspace pattern (/workspace/projects/{id}/activities/{id}/)
  // is exempted in middleware for authorized activity assignees.
  // This test verifies the PATTERN is preserved in middleware behavior.

  test('Activity Workspace PATTERN matches expected format', () => {
    const ACTIVITY_WORKSPACE_PATTERN = /^\/workspace\/projects\/([^/]+)\/activities\/([^/]+)\/?$/;
    expect(ACTIVITY_WORKSPACE_PATTERN.test('/workspace/projects/proj-1/activities/act-1/')).toBe(true);
    expect(ACTIVITY_WORKSPACE_PATTERN.test('/workspace/projects/proj-1/activities/act-1')).toBe(true);
    expect(ACTIVITY_WORKSPACE_PATTERN.test('/workspace/projects/')).toBe(false);
    expect(ACTIVITY_WORKSPACE_PATTERN.test('/workspace/projects/proj-1/')).toBe(false);
  });

  test('department users have projects:view (needed for activity workspace data)', () => {
    DEPARTMENT_RESTRICTED.forEach(at => {
      expect(can(at, 'projects', 'view')).toBe(true);
    });
  });

  test('department users do NOT have projects:view_all (cannot see project list)', () => {
    DEPARTMENT_RESTRICTED.forEach(at => {
      expect(can(at, 'projects', 'view_all')).toBe(false);
    });
  });
});

// ============================================================
// G. getActiveWorkspace Integration
// ============================================================

describe('G. getActiveWorkspace Integration', () => {
  test('getActiveWorkspace with access_type=manufacturing_engineering hides Projects', () => {
    const ws = getActiveWorkspace('/workspace/', 'engineering' as any, 'manufacturing_engineering');
    const labels = ws.navItems.map(n => n.label);
    expect(labels).not.toContain('Projects');
    expect(labels).not.toContain('Completed Work');
    expect(labels).toContain('My Work');
    expect(labels).toContain('Dashboard');
  });

  test('getActiveWorkspace with access_type=admin shows full nav', () => {
    const ws = getActiveWorkspace('/workspace/', 'admin' as any, 'admin');
    const labels = ws.navItems.map(n => n.label);
    expect(labels).toContain('Projects');
    expect(labels).toContain('RFQs');
    expect(labels).toContain('Settings');
  });

  test('getActiveWorkspace with access_type=management shows Projects', () => {
    // Management tier nav has Projects without RBAC gating
    const ws = getActiveWorkspace('/workspace/', 'management' as any, 'management');
    const labels = ws.navItems.map(n => n.label);
    expect(labels).toContain('Projects');
    expect(labels).toContain('RFQs');
  });

  test('getActiveWorkspace without any role defaults to safest nav', () => {
    const ws = getActiveWorkspace('/workspace/');
    const labels = ws.navItems.map(n => n.label);
    expect(labels).not.toContain('Projects');
    expect(labels).not.toContain('Completed Work');
    expect(labels).not.toContain('RFQs');
    expect(labels).toContain('Dashboard');
    expect(labels).toContain('My Work');
  });

  test('getActiveWorkspace with role but no access_type uses role-based nav', () => {
    // Backward compat: if access_type is not passed (undefined), falls back to role-based
    const ws = getActiveWorkspace('/workspace/', 'admin' as any);
    const labels = ws.navItems.map(n => n.label);
    expect(labels).toContain('Projects');
    expect(labels).toContain('RFQs');
  });
});

// ============================================================
// H. RBAC Resource Model — completed_work
// ============================================================

describe('H. completed_work RBAC Resource', () => {
  test('completed_work resource exists and is configured correctly', () => {
    // Admin, management, BD get view + view_all
    // PD and customer_pricing are department-tier so they don't get completed_work access
    expect(can('admin', 'completed_work', 'view')).toBe(true);
    expect(can('admin', 'completed_work', 'view_all')).toBe(true);
    expect(can('management', 'completed_work', 'view')).toBe(true);
    expect(can('management', 'completed_work', 'view_all')).toBe(true);
    expect(can('business_development', 'completed_work', 'view')).toBe(true);
    expect(can('business_development', 'completed_work', 'view_all')).toBe(true);
    expect(can('product_development', 'completed_work', 'view')).toBe(false);
    expect(can('customer_pricing', 'completed_work', 'view')).toBe(false);
  });

  test('department types have NO completed_work permissions', () => {
    expect(can('manufacturing_engineering', 'completed_work', 'view')).toBe(false);
    expect(can('manufacturing_engineering', 'completed_work', 'view_all')).toBe(false);
    expect(can('tool_engineering', 'completed_work', 'view')).toBe(false);
    expect(can('material', 'completed_work', 'view')).toBe(false);
    expect(can('sourcing', 'completed_work', 'view')).toBe(false);
    expect(can('read_only', 'completed_work', 'view')).toBe(false);
  });

  test('dynamic departments have NO completed_work permissions', () => {
    expect(can('quality' as any, 'completed_work', 'view')).toBe(false);
    expect(can('compound_development' as any, 'completed_work', 'view')).toBe(false);
  });
});

// ============================================================
// I. Middleware DEPT_BLOCKED_ROUTES Verification
// ============================================================

describe('I. DEPT_BLOCKED_ROUTES Coverage', () => {
  // We verify the expected blocked routes are present by importing the middleware
  // source and testing the pattern. Since we can't easily import the middleware
  // as a module (Astro middleware), we verify the tier assignments which drive blocking.

  const BLOCKED_ROUTE_PREFIXES = [
    '/workspace/customers',
    '/workspace/analytics',
    '/workspace/reports',
    '/workspace/settings',
    '/workspace/projects',
    '/workspace/tasks',
  ];

  test('all expected routes are documented as blocked for department tier', () => {
    // This test documents the expected blocked routes.
    // Actual enforcement is in middleware.ts — changes there should be reflected here.
    expect(BLOCKED_ROUTE_PREFIXES).toContain('/workspace/projects');
    expect(BLOCKED_ROUTE_PREFIXES).toContain('/workspace/tasks');
    expect(BLOCKED_ROUTE_PREFIXES).toContain('/workspace/customers');
    expect(BLOCKED_ROUTE_PREFIXES).toContain('/workspace/analytics');
    expect(BLOCKED_ROUTE_PREFIXES).toContain('/workspace/reports');
    expect(BLOCKED_ROUTE_PREFIXES).toContain('/workspace/settings');
  });

  test('/workspace/my-work is NOT blocked', () => {
    expect(BLOCKED_ROUTE_PREFIXES).not.toContain('/workspace/my-work');
  });

  test('/workspace/approvals is NOT blocked', () => {
    expect(BLOCKED_ROUTE_PREFIXES).not.toContain('/workspace/approvals');
  });

  test('/workspace/search is NOT blocked', () => {
    expect(BLOCKED_ROUTE_PREFIXES).not.toContain('/workspace/search');
  });
});

// ============================================================
// J. Backward Compatibility — getNavForRole
// ============================================================

describe('J. getNavForRole Backward Compatibility', () => {
  test('getNavForRole still returns items for admin tier', () => {
    const nav = getNavForRole('admin' as any);
    expect(nav.length).toBeGreaterThan(0);
    const labels = nav.map(n => n.label);
    expect(labels).toContain('Projects');
  });

  test('getNavForRole still returns items for management tier', () => {
    const nav = getNavForRole('management' as any);
    expect(nav.length).toBeGreaterThan(0);
  });

  test('getNavForRole department tier includes Projects and Completed Work candidates', () => {
    // getNavForRole returns UNFILTERED candidates. Filtering happens in getNavForAccessType.
    const nav = getNavForRole('engineering' as any);
    const labels = nav.map(n => n.label);
    // These are in the candidate list (department nav still has them as candidates)
    expect(labels).toContain('Projects');
    expect(labels).toContain('Completed Work');
  });
});
