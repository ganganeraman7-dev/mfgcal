import type { Role } from './rbac';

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

const NAV_ADMIN: NavItem[] = [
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

const NAV_MANAGEMENT: NavItem[] = [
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

const NAV_DEPARTMENT: NavItem[] = [
  { label: 'Dashboard', href: '/workspace/', icon: 'dashboard' },
  { label: 'My Work', href: '/workspace/my-work/', icon: 'my-work' },
  { label: 'Approvals', href: '/workspace/approvals/', icon: 'approvals' },
  { label: 'Projects', href: '/workspace/projects/', icon: 'projects' },
  { label: 'Completed Work', href: '/workspace/tasks/?status=completed', icon: 'calculations' },
  { label: 'Search', href: '/workspace/search/', icon: 'search' },
  { label: 'Settings', href: '/workspace/settings/', icon: 'settings' },
];

const NAV_BY_TIER: Record<UserTier, NavItem[]> = {
  admin: NAV_ADMIN,
  management: NAV_MANAGEMENT,
  department: NAV_DEPARTMENT,
};

export function getNavForRole(role: Role): NavItem[] {
  return NAV_BY_TIER[getUserTier(role)];
}

export function getActiveWorkspace(pathname: string, role?: Role): Workspace {
  // SECURITY: Never default to admin navigation when role is unknown.
  // Use the most restrictive nav (department) if role cannot be resolved.
  const navItems = role ? getNavForRole(role) : NAV_DEPARTMENT;
  return { id: 'rfq-tracker', name: 'RFQ Tracker', shortName: 'RFQ', basePath: '/workspace', navItems };
}

// Kept for backward compat
export const workspaces: Workspace[] = [{
  id: 'rfq-tracker', name: 'RFQ Tracker', shortName: 'RFQ', basePath: '/workspace', navItems: NAV_ADMIN,
}];
