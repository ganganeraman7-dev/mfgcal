import { can, type Role, type Resource, type Permission } from './rbac';

export interface NavItem {
  label: string;
  href: string;
  icon: string;
}

export interface Workspace {
  id: string;
  name: string;
  shortName: string;
  basePath: string;
  navItems: NavItem[];
}

export type UserTier = 'admin' | 'management' | 'department';

export function getUserTier(role: Role): UserTier {
  // Business Development has Admin-equivalent access throughout the app, so it
  // shares the Admin tier (full navigation + unrestricted routes). Only the
  // role NAME differs. 'sales' is the legacy alias for business_development.
  if (['super_admin', 'owner', 'admin', 'business_development', 'sales'].includes(role)) return 'admin';
  if (role === 'management') return 'management';
  return 'department';
}

/**
 * RBAC-gated nav item: maps a nav item to the RBAC resource + permission
 * required to view it. If no requiredPermission is set, the item is always visible.
 */
interface GatedNavItem extends NavItem {
  requiredResource?: Resource;
  requiredPermission?: Permission;
}

const NAV_ADMIN: GatedNavItem[] = [
  // Phase 5 (Dashboard Consolidation): dashboard FUNCTIONALITY was consolidated
  // into the generic "My Work" workspace (/workspace/my-work/) as dynamic,
  // permission-gated compositions (Commercial / Management / Reviewer / Project
  // Driver / Executor). The legacy "Dashboard" (/workspace/) remains a DISTINCT,
  // fully-functional page — it carries Recent Activity, alerts, and the familiar
  // role view — so both destinations are preserved and nothing was removed.
  { label: 'Dashboard', href: '/workspace/', icon: 'dashboard' },
  { label: 'My Work', href: '/workspace/my-work/', icon: 'my-work' },
  { label: 'Approvals', href: '/workspace/approvals/', icon: 'approvals' },
  { label: 'Projects', href: '/workspace/projects/', icon: 'projects' },
  { label: 'RFQs', href: '/workspace/rfqs/', icon: 'rfqs' },
  { label: 'Customers', href: '/workspace/customers/', icon: 'customers' },
  { label: 'Reports', href: '/workspace/reports/', icon: 'reports' },
  { label: 'Analytics', href: '/workspace/analytics/', icon: 'analytics' },
  { label: 'Calculations', href: '/workspace/calculations/', icon: 'calculations' },
  { label: 'Search', href: '/workspace/search/', icon: 'search' },
  { label: 'Settings', href: '/workspace/settings/', icon: 'settings' },
];

const NAV_MANAGEMENT: GatedNavItem[] = [
  { label: 'Dashboard', href: '/workspace/', icon: 'dashboard' },
  { label: 'My Work', href: '/workspace/my-work/', icon: 'my-work' },
  { label: 'Approvals', href: '/workspace/approvals/', icon: 'approvals' },
  { label: 'Projects', href: '/workspace/projects/', icon: 'projects' },
  { label: 'RFQs', href: '/workspace/rfqs/', icon: 'rfqs' },
  { label: 'Customers', href: '/workspace/customers/', icon: 'customers' },
  { label: 'Reports', href: '/workspace/reports/', icon: 'reports' },
  { label: 'Analytics', href: '/workspace/analytics/', icon: 'analytics' },
  { label: 'Search', href: '/workspace/search/', icon: 'search' },
  { label: 'Settings', href: '/workspace/settings/', icon: 'settings' },
];

const NAV_DEPARTMENT: GatedNavItem[] = [
  { label: 'Dashboard', href: '/workspace/', icon: 'dashboard' },
  { label: 'My Work', href: '/workspace/my-work/', icon: 'my-work' },
  { label: 'Approvals', href: '/workspace/approvals/', icon: 'approvals', requiredResource: 'approvals', requiredPermission: 'view' },
  { label: 'Projects', href: '/workspace/projects/', icon: 'projects', requiredResource: 'projects', requiredPermission: 'view_all' },
  { label: 'Completed Work', href: '/workspace/tasks/?status=completed', icon: 'calculations', requiredResource: 'completed_work', requiredPermission: 'view' },
  { label: 'Search', href: '/workspace/search/', icon: 'search' },
  { label: 'Settings', href: '/workspace/settings/', icon: 'settings', requiredResource: 'settings', requiredPermission: 'view' },
];

const NAV_BY_TIER: Record<UserTier, GatedNavItem[]> = {
  admin: NAV_ADMIN,
  management: NAV_MANAGEMENT,
  department: NAV_DEPARTMENT,
};

/**
 * Get the candidate nav items for a given role/tier.
 * Does NOT apply RBAC filtering — use getNavForAccessType() for permission-aware nav.
 */
export function getNavForRole(role: Role): NavItem[] {
  return NAV_BY_TIER[getUserTier(role)];
}

/**
 * Get nav items filtered by the user's actual access_type permissions.
 * Each item with a requiredResource/requiredPermission is checked via can().
 * Items without RBAC gating are always included.
 */
export function getNavForAccessType(accessType: string | null | undefined, role?: Role): NavItem[] {
  // Determine tier from role (or default to department for safety)
  const tier = role ? getUserTier(role) : 'department';
  const candidates = NAV_BY_TIER[tier];

  // The effective identity for can() checks: prefer access_type, fallback to role
  const identity = accessType || role || undefined;

  // Department-tier candidates intentionally omit RFQs from the raw list
  // (getNavForRole must stay RFQ-free). Surface an RBAC-gated RFQs item here for
  // department users who can view RFQs (e.g. parallel_review, quality,
  // manufacturing_engineering). Admin/management tiers already include RFQs.
  let gated: GatedNavItem[] = candidates;
  if (tier === 'department' && can(identity as any, 'rfqs', 'view')) {
    gated = [];
    for (const item of candidates) {
      gated.push(item);
      // Insert RFQs immediately after Projects to match admin/management ordering.
      if (item.href === '/workspace/projects/') {
        gated.push({ label: 'RFQs', href: '/workspace/rfqs/', icon: 'rfqs', requiredResource: 'rfqs', requiredPermission: 'view' });
      }
    }
  }

  return gated.filter(item => {
    if (!item.requiredResource || !item.requiredPermission) return true;
    return can(identity as any, item.requiredResource, item.requiredPermission);
  });
}

export function getActiveWorkspace(pathname: string, role?: Role, accessType?: string | null): Workspace {
  // SECURITY: Never default to admin navigation when role is unknown.
  // Use the most restrictive nav (department) if role cannot be resolved.
  // When access_type is available, use RBAC-aware filtering for precise authorization.
  const navItems = accessType !== undefined
    ? getNavForAccessType(accessType, role)
    : (role ? getNavForRole(role) : getNavForAccessType(null));
  return { id: 'rfq-tracker', name: 'RFQ Tracker', shortName: 'RFQ', basePath: '/workspace', navItems };
}

// Kept for backward compat
export const workspaces: Workspace[] = [{
  id: 'rfq-tracker', name: 'RFQ Tracker', shortName: 'RFQ', basePath: '/workspace', navItems: NAV_ADMIN,
}];
