// FTG Development Portal — Role-Based Access Control
// Roles: super_admin, admin, project_engineer, tooling_engineer, management, vendor_admin, vendor_user

export type FtgRole = 'super_admin' | 'admin' | 'project_engineer' | 'tooling_engineer' | 'management' | 'vendor_admin' | 'vendor_user';
export type FtgPermission = 'view' | 'create' | 'edit' | 'delete' | 'approve' | 'export' | 'download' | 'upload';
export type FtgResource = 'ftg_projects' | 'ftgs' | 'activities' | 'vendors' | 'documents' | 'reports' | 'audit_logs' | 'team';

const ALL: FtgPermission[] = ['view','create','edit','delete','approve','export','download','upload'];

const FTG_MATRIX: Record<FtgResource, Record<FtgRole, FtgPermission[]>> = {
  ftg_projects: {
    super_admin:      ALL,
    admin:            ['view','create','edit','delete','approve','export','download'],
    project_engineer: ['view','create','edit','export','download'],
    tooling_engineer: ['view','download'],
    management:       ['view','approve','export','download'],
    vendor_admin:     ['view','download'],  // only assigned projects
    vendor_user:      ['view'],             // only assigned projects
  },
  ftgs: {
    super_admin:      ALL,
    admin:            ['view','create','edit','delete','approve','export','download'],
    project_engineer: ['view','create','edit','export','download'],
    tooling_engineer: ['view','edit','download','upload'],
    management:       ['view','approve','export','download'],
    vendor_admin:     ['view','edit','upload','download'],  // only assigned FTGs
    vendor_user:      ['view','upload','download'],         // only assigned FTGs
  },
  activities: {
    super_admin:      ALL,
    admin:            ['view','create','edit','delete','approve'],
    project_engineer: ['view','create','edit'],
    tooling_engineer: ['view','edit','upload'],
    management:       ['view','approve'],
    vendor_admin:     ['view','edit','upload'],
    vendor_user:      ['view','upload'],
  },
  vendors: {
    super_admin:      ALL,
    admin:            ['view','create','edit','delete','export'],
    project_engineer: ['view'],
    tooling_engineer: ['view'],
    management:       ['view','export'],
    vendor_admin:     ['view'],  // own vendor only
    vendor_user:      [],
  },
  documents: {
    super_admin:      ['view','create','delete','download','upload'],
    admin:            ['view','create','delete','download','upload'],
    project_engineer: ['view','create','download','upload'],
    tooling_engineer: ['view','create','download','upload'],
    management:       ['view','download'],
    vendor_admin:     ['view','upload','download'],  // own documents only
    vendor_user:      ['view','upload','download'],  // own documents only
  },
  reports: {
    super_admin:      ['view','export','download'],
    admin:            ['view','export','download'],
    project_engineer: ['view','export'],
    tooling_engineer: ['view'],
    management:       ['view','export','download'],
    vendor_admin:     [],
    vendor_user:      [],
  },
  audit_logs: {
    super_admin:      ['view','export'],
    admin:            ['view','export'],
    project_engineer: [],
    tooling_engineer: [],
    management:       ['view'],
    vendor_admin:     [],
    vendor_user:      [],
  },
  team: {
    super_admin:      ALL,
    admin:            ['view','create','edit','delete'],
    project_engineer: ['view'],
    tooling_engineer: [],
    management:       ['view'],
    vendor_admin:     ['view'],  // own vendor users only
    vendor_user:      [],
  },
};

export function ftgCan(role: FtgRole | undefined | null, resource: FtgResource, permission: FtgPermission): boolean {
  if (!role) return false;
  return FTG_MATRIX[resource]?.[role]?.includes(permission) ?? false;
}

export function ftgRequirePermission(role: FtgRole | undefined | null, resource: FtgResource, permission: FtgPermission): Response | null {
  if (!ftgCan(role, resource, permission)) {
    return new Response(JSON.stringify({ error: 'Forbidden', message: `Requires ${permission} on ${resource}` }), {
      status: 403, headers: { 'Content-Type': 'application/json' },
    });
  }
  return null;
}

export function isVendorRole(role: FtgRole | undefined | null): boolean {
  return role === 'vendor_admin' || role === 'vendor_user';
}

export function isInternalRole(role: FtgRole | undefined | null): boolean {
  return !!role && !isVendorRole(role);
}

export const FTG_ROLE_LABELS: Record<FtgRole, string> = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  project_engineer: 'Project Engineer',
  tooling_engineer: 'Tooling Engineer',
  management: 'Management',
  vendor_admin: 'Vendor Admin',
  vendor_user: 'Vendor User',
};

export const FTG_ROLES: FtgRole[] = ['super_admin','admin','project_engineer','tooling_engineer','management','vendor_admin','vendor_user'];
export const FTG_INTERNAL_ROLES: FtgRole[] = ['super_admin','admin','project_engineer','tooling_engineer','management'];
export const FTG_VENDOR_ROLES: FtgRole[] = ['vendor_admin','vendor_user'];
