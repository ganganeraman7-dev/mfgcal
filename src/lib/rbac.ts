// Role-Based Access Control — Simplified Access Type Model
// Single access_type field replaces old role + department combo

export type AccessType = 'admin' | 'management' | 'business_development' | 'product_development' | 'manufacturing_engineering' | 'tool_engineering' | 'material' | 'sourcing' | 'customer_pricing' | 'read_only';

// Legacy aliases for backward compat
export type Role = 'super_admin' | 'owner' | 'admin' | 'management' | 'sales' | 'engineering' | 'costing' | 'procurement' | 'quality' | 'viewer';
export type Permission = 'view' | 'create' | 'edit' | 'delete' | 'approve' | 'export' | 'download';
export type Resource = 'rfqs' | 'customers' | 'projects' | 'reports' | 'exports' | 'attachments' | 'audit_logs' | 'team' | 'settings';

const ALL_PERMS: Permission[] = ['view','create','edit','delete','approve','export','download'];

const MATRIX: Record<Resource, Partial<Record<AccessType, Permission[]>>> = {
  rfqs: {
    admin: ['view','edit','delete','approve','export','download'],
    management: ['view','approve','export','download'],
    business_development: ALL_PERMS,
    product_development: ['view','edit','download'],
    manufacturing_engineering: ['view','download'],
    tool_engineering: ['view','download'],
    material: ['view','download'],
    sourcing: ['view','download'],
    customer_pricing: ['view','edit','download'],
    read_only: ['view'],
  },
  customers: {
    admin: ALL_PERMS,
    management: ['view','export'],
    business_development: ['view','create','edit','export'],
    product_development: ['view'],
    manufacturing_engineering: ['view'],
    tool_engineering: ['view'],
    material: ['view'],
    sourcing: ['view'],
    customer_pricing: ['view'],
    read_only: ['view'],
  },
  projects: {
    admin: ALL_PERMS,
    management: ['view','export'],
    business_development: ['view','create','edit'],
    product_development: ['view','edit'],
    manufacturing_engineering: ['view'],
    tool_engineering: ['view'],
    material: ['view'],
    sourcing: ['view'],
    customer_pricing: ['view'],
    read_only: ['view'],
  },
  reports: {
    admin: ['view','export','download'],
    management: ['view','export','download'],
    business_development: ['view','export'],
    product_development: ['view'],
    manufacturing_engineering: ['view'],
    tool_engineering: ['view'],
    material: ['view'],
    sourcing: ['view'],
    customer_pricing: ['view','export'],
    read_only: ['view'],
  },
  exports: {
    admin: ['view','create','export','download'],
    management: ['view','export','download'],
    business_development: ['create','export','download'],
    product_development: ['download'],
    manufacturing_engineering: ['download'],
    tool_engineering: ['download'],
    material: ['download'],
    sourcing: ['download'],
    customer_pricing: ['download'],
    read_only: [],
  },
  attachments: {
    admin: ['view','create','delete','download'],
    management: ['view','download'],
    business_development: ['view','create','download'],
    product_development: ['view','create','download'],
    manufacturing_engineering: ['view','create','download'],
    tool_engineering: ['view','create','download'],
    material: ['view','create','download'],
    sourcing: ['view','create','download'],
    customer_pricing: ['view','create','download'],
    read_only: ['view','download'],
  },
  audit_logs: {
    admin: ['view','export'],
    management: ['view'],
    business_development: [],
    product_development: [],
    manufacturing_engineering: [],
    tool_engineering: [],
    material: [],
    sourcing: [],
    customer_pricing: [],
    read_only: [],
  },
  team: {
    admin: ALL_PERMS,
    management: ['view'],
    business_development: [],
    product_development: [],
    manufacturing_engineering: [],
    tool_engineering: [],
    material: [],
    sourcing: [],
    customer_pricing: [],
    read_only: [],
  },
  settings: {
    admin: ['view','edit','create','delete'],
    management: [],
    business_development: [],
    product_development: [],
    manufacturing_engineering: [],
    tool_engineering: [],
    material: [],
    sourcing: [],
    customer_pricing: [],
    read_only: [],
  },
};

// ============================================================
// BUSINESS DEVELOPMENT === ADMIN (permissions parity)
// ============================================================
// Business Development must have EXACTLY the same permissions and access as
// Admin throughout the application — the only difference between the two roles
// is the role NAME (and the BD-specific dashboard / workflow ownership, which
// are deliberately preserved). To guarantee the two can never drift apart, BD's
// permission set for every resource is DERIVED from Admin's here, in one place.
for (const resource of Object.keys(MATRIX) as Resource[]) {
  MATRIX[resource].business_development = [...(MATRIX[resource].admin ?? [])];
}

// ============================================================
// BD-SPECIFIC PERMISSION: RFQ Creation
// ============================================================
// Business Development OWNS the RFQ creation process. Admin is a system
// administrator and should NOT create RFQs via the UI. The parity loop above
// copies Admin's rfqs permissions (which exclude 'create') to BD, so we
// explicitly grant 'create' to BD here.
MATRIX.rfqs.business_development = [...(MATRIX.rfqs.business_development ?? []), 'create'];

/** Resolve access_type from user object — prefers access_type, falls back to legacy role mapping */
export function resolveAccessType(user: { access_type?: string | null; role?: string | null; department?: string | null }): string {
  // If user has an access_type set, use it directly (supports dynamic departments from template)
  if (user.access_type) {
    if (ACCESS_TYPES.includes(user.access_type as AccessType)) return user.access_type as AccessType;
    // Dynamic department access_type (e.g. 'quality', 'compound_development') — pass through
    return user.access_type;
  }
  // Legacy fallback
  const r = (user.role || '').toLowerCase();
  const d = (user.department || '').toLowerCase();
  if (r === 'super_admin' || r === 'owner' || r === 'admin') return 'admin';
  if (r === 'management') return 'management';
  if (r === 'sales') return 'business_development';
  if (r === 'engineering') {
    if (d.includes('manufacturing')) return 'manufacturing_engineering';
    if (d.includes('tool')) return 'tool_engineering';
    if (d.includes('material')) return 'material';
    if (d.includes('sourcing')) return 'sourcing';
    return 'product_development';
  }
  if (r === 'costing') return 'customer_pricing';
  if (r === 'procurement') return d.includes('material') ? 'material' : 'sourcing';
  return 'read_only';
}

export function can(roleOrAccess: Role | AccessType | undefined | null, resource: Resource, permission: Permission): boolean {
  if (!roleOrAccess) return false;
  // Resolve to AccessType
  const at = ACCESS_TYPES.includes(roleOrAccess as AccessType) ? roleOrAccess as AccessType : resolveAccessType({ role: roleOrAccess });
  return MATRIX[resource]?.[at]?.includes(permission) ?? false;
}

export function permissions(roleOrAccess: Role | AccessType | undefined | null, resource: Resource): Permission[] {
  if (!roleOrAccess) return [];
  const at = ACCESS_TYPES.includes(roleOrAccess as AccessType) ? roleOrAccess as AccessType : resolveAccessType({ role: roleOrAccess });
  return MATRIX[resource]?.[at] ?? [];
}

export function requirePermission(roleOrAccess: Role | AccessType | undefined | null, resource: Resource, permission: Permission): Response | null {
  if (!can(roleOrAccess, resource, permission)) {
    return new Response(JSON.stringify({ error: 'Forbidden', message: `Requires ${permission} on ${resource}` }), { status: 403, headers: { 'Content-Type': 'application/json' } });
  }
  return null;
}

export function isSuperAdmin(role: Role | AccessType | undefined | null): boolean {
  return role === 'super_admin' || role === 'owner' || role === 'admin' || role === 'business_development' || role === 'sales';
}

export function isOwnerOrAdmin(role: Role | AccessType | undefined | null): boolean {
  return role === 'super_admin' || role === 'owner' || role === 'admin' || role === 'business_development' || role === 'sales';
}

export function canManageTeam(role: Role | AccessType | undefined | null): boolean {
  return can(role, 'team', 'create');
}

export function canTransferOwnership(role: Role | AccessType | undefined | null): boolean {
  return role === 'owner' || role === 'super_admin';
}

// --- Access Type Constants ---

export const ACCESS_TYPES: AccessType[] = ['admin','management','business_development','product_development','manufacturing_engineering','tool_engineering','material','sourcing','customer_pricing','read_only'];

export const ACCESS_TYPE_LABELS: Record<AccessType, string> = {
  admin: 'Admin',
  management: 'Management',
  business_development: 'Business Development',
  product_development: 'Product Development',
  manufacturing_engineering: 'Manufacturing Engineering',
  tool_engineering: 'Tool Engineering',
  material: 'Material',
  sourcing: 'Sourcing',
  customer_pricing: 'Customer Pricing',
  read_only: 'Read Only',
};

export const ASSIGNABLE_ACCESS_TYPES: AccessType[] = ['admin','management','business_development','product_development','manufacturing_engineering','tool_engineering','material','sourcing','customer_pricing','read_only'];

// --- Legacy Exports (backward compat) ---

export const ROLE_LABELS: Record<string, string> = {
  super_admin: 'Super Admin', owner: 'Company Owner',
  sales: 'Sales', engineering: 'Engineering', costing: 'Costing', procurement: 'Procurement',
  quality: 'Quality', viewer: 'Viewer', ...ACCESS_TYPE_LABELS,
};

export const ALL_ROLES: Role[] = ['super_admin','owner','admin','management','sales','engineering','costing','procurement','quality','viewer'];
export const ASSIGNABLE_ROLES: Role[] = ['admin','management','sales','engineering','costing','procurement','quality','viewer'];
export const ALL_PERMISSIONS: Permission[] = ['view','create','edit','delete','approve','export','download'];
export const ALL_RESOURCES: Resource[] = ['rfqs','customers','projects','reports','exports','attachments','audit_logs','team','settings'];

export const DEPARTMENTS = [
  'Business Development','Product Development','Manufacturing Engineering',
  'Tool Engineering','Material','Sourcing','Customer Pricing','Management',
] as const;
export type Department = typeof DEPARTMENTS[number];

// --- Workflow Role (simplified - access_type IS the workflow role) ---

export type WorkflowRole = string;

export function getWorkflowRole(user: { access_type?: string | null; role?: string | null; department?: string | null }): WorkflowRole {
  return resolveAccessType(user);
}

export function canCreateRfqWorkflow(at: AccessType): boolean {
  return at === 'business_development';
}

/**
 * Admin system override for RFQ creation — intended only for:
 * - Demo data generation
 * - Data migration
 * - System testing
 * - Support operations
 *
 * This override must be explicitly invoked with a source parameter
 * and creates an audit trail. It should NOT be exposed in the normal UI.
 */
export function canCreateRfqSystemOverride(at: AccessType, source: 'demo_seed' | 'migration' | 'system_test' | 'support'): boolean {
  return at === 'admin' && !!source;
}

export function canAdvanceStage(at: AccessType, currentStage: string, targetStage: string): boolean {
  // Business Development has Admin-equivalent control over the workflow.
  if (at === 'admin' || at === 'business_development') return true;
  const allowed: [string, string, AccessType[]][] = [
    ['new', 'reviewing', ['product_development', 'business_development']],
    ['reviewing', 'parallel_review', ['product_development']],
    ['reviewing', 'costing', ['product_development']],
    ['parallel_review', 'consolidation', ['product_development']],
    ['consolidation', 'costing', ['product_development']],
    ['costing', 'management_review', ['customer_pricing']],
    ['costing', 'quote_ready', ['customer_pricing']],
    ['management_review', 'quote_ready', ['management']],
    ['management_review', 'costing', ['management']],
    ['quote_ready', 'quote_sent', ['business_development']],
    ['quote_sent', 'won', ['business_development']],
    ['quote_sent', 'lost', ['business_development']],
  ];
  return allowed.some(([from, to, roles]) => from === currentStage && to === targetStage && roles.includes(at));
}

export function canCompleteParallelReview(at: AccessType, reviewType: string): boolean {
  if (at === 'admin' || at === 'business_development') return true;
  return at === reviewType;
}

/**
 * RFQ Header Edit Permission.
 *
 * Only Business Development and Admin may edit the RFQ master record:
 * header fields, customer, project, dates, priority, commercial fields,
 * and workflow configuration. Department reviewers, Management, and other
 * roles may NOT edit the RFQ header — they can only interact with their
 * own department tasks (complete review, request clarification, etc.).
 */
export function canEditRfqHeader(at: AccessType): boolean {
  return at === 'business_development' || at === 'admin';
}

export const WORKFLOW_ROLE_LABELS = ACCESS_TYPE_LABELS;
