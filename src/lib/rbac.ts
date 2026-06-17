// Role-Based Access Control — Company Workspace Model
// Roles: super_admin, owner, admin, management, sales, engineering, costing, procurement, quality, viewer
// Permissions: view, create, edit, delete, approve, export, download
// Resources: rfqs, customers, projects, reports, exports, attachments, audit_logs, team

export type Role = 'super_admin' | 'owner' | 'admin' | 'management' | 'sales' | 'engineering' | 'costing' | 'procurement' | 'quality' | 'viewer';
export type Permission = 'view' | 'create' | 'edit' | 'delete' | 'approve' | 'export' | 'download';
export type Resource = 'rfqs' | 'customers' | 'projects' | 'reports' | 'exports' | 'attachments' | 'audit_logs' | 'team';

const ALL_PERMS: Permission[] = ['view','create','edit','delete','approve','export','download'];

const MATRIX: Record<Resource, Record<Role, Permission[]>> = {
  rfqs: {
    super_admin: ALL_PERMS,
    owner:       ALL_PERMS,
    admin:       ['view','create','edit','delete','approve','export','download'],
    management:  ['view','approve','export','download'],
    sales:       ['view','create','edit','approve','export','download'],
    engineering: ['view','edit','download'],
    costing:     ['view','edit','download'],
    procurement: ['view','edit','download'],
    quality:     ['view','edit','download'],
    viewer:      ['view'],
  },
  customers: {
    super_admin: ALL_PERMS,
    owner:       ['view','create','edit','delete','export'],
    admin:       ['view','create','edit','delete','export'],
    management:  ['view','export'],
    sales:       ['view','create','edit','export'],
    engineering: ['view'],
    costing:     ['view'],
    procurement: ['view'],
    quality:     ['view'],
    viewer:      ['view'],
  },
  projects: {
    super_admin: ALL_PERMS,
    owner:       ['view','create','edit','delete','export'],
    admin:       ['view','create','edit','delete','export'],
    management:  ['view','export'],
    sales:       ['view','create','edit'],
    engineering: ['view','edit'],
    costing:     ['view','edit'],
    procurement: ['view'],
    quality:     ['view'],
    viewer:      ['view'],
  },
  reports: {
    super_admin: ['view','export','download'],
    owner:       ['view','export','download'],
    admin:       ['view','export','download'],
    management:  ['view','export','download'],
    sales:       ['view','export'],
    engineering: ['view'],
    costing:     ['view','export'],
    procurement: ['view'],
    quality:     ['view','export'],
    viewer:      ['view'],
  },
  exports: {
    super_admin: ['view','create','export','download'],
    owner:       ['view','create','export','download'],
    admin:       ['view','create','export','download'],
    management:  ['view','export','download'],
    sales:       ['create','export','download'],
    engineering: ['download'],
    costing:     ['download'],
    procurement: ['download'],
    quality:     ['download'],
    viewer:      [],
  },
  attachments: {
    super_admin: ['view','create','delete','download'],
    owner:       ['view','create','delete','download'],
    admin:       ['view','create','delete','download'],
    management:  ['view','download'],
    sales:       ['view','create','download'],
    engineering: ['view','create','download'],
    costing:     ['view','create','download'],
    procurement: ['view','create','download'],
    quality:     ['view','create','download'],
    viewer:      ['view','download'],
  },
  audit_logs: {
    super_admin: ['view','export'],
    owner:       ['view','export'],
    admin:       ['view','export'],
    management:  ['view'],
    sales:       [],
    engineering: [],
    costing:     [],
    procurement: [],
    quality:     [],
    viewer:      [],
  },
  team: {
    super_admin: ALL_PERMS,
    owner:       ['view','create','edit','delete'], // invite, remove, assign roles, transfer ownership
    admin:       ['view','create','edit'],          // invite, assign roles (not remove owner, not billing)
    management:  ['view'],
    sales:       [],
    engineering: [],
    costing:     [],
    procurement: [],
    quality:     [],
    viewer:      [],
  },
};

export function can(role: Role | undefined | null, resource: Resource, permission: Permission): boolean {
  if (!role) return false;
  return MATRIX[resource]?.[role]?.includes(permission) ?? false;
}

export function permissions(role: Role | undefined | null, resource: Resource): Permission[] {
  if (!role) return [];
  return MATRIX[resource]?.[role] ?? [];
}

export function requirePermission(role: Role | undefined | null, resource: Resource, permission: Permission): Response | null {
  if (!can(role, resource, permission)) {
    return new Response(JSON.stringify({ error: 'Forbidden', message: `Requires ${permission} on ${resource}` }), {
      status: 403, headers: { 'Content-Type': 'application/json' },
    });
  }
  return null;
}

export function isSuperAdmin(role: Role | undefined | null): boolean {
  return role === 'super_admin';
}

export function isOwnerOrAdmin(role: Role | undefined | null): boolean {
  return role === 'super_admin' || role === 'owner' || role === 'admin';
}

export function canManageTeam(role: Role | undefined | null): boolean {
  return can(role, 'team', 'create');
}

export function canTransferOwnership(role: Role | undefined | null): boolean {
  return role === 'owner' || role === 'super_admin';
}

export const ROLE_LABELS: Record<Role, string> = {
  super_admin: 'Super Admin',
  owner:       'Company Owner',
  admin:       'Admin',
  management:  'Management',
  sales:       'Sales',
  engineering: 'Engineering',
  costing:     'Costing',
  procurement: 'Procurement',
  quality:     'Quality',
  viewer:      'Viewer',
};

export const ALL_ROLES: Role[] = ['super_admin','owner','admin','management','sales','engineering','costing','procurement','quality','viewer'];
export const ASSIGNABLE_ROLES: Role[] = ['admin','management','sales','engineering','costing','procurement','quality','viewer'];
export const ALL_PERMISSIONS: Permission[] = ['view','create','edit','delete','approve','export','download'];
export const ALL_RESOURCES: Resource[] = ['rfqs','customers','projects','reports','exports','attachments','audit_logs','team'];

export const DEPARTMENTS = ['Engineering','Sales','Procurement','Quality','Costing','Management','Operations','Finance'] as const;
export type Department = typeof DEPARTMENTS[number];
