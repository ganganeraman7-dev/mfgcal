// Role-Based Access Control — Simplified Access Type Model
// Single access_type field replaces old role + department combo

export type AccessType = 'admin' | 'management' | 'business_development' | 'product_development' | 'manufacturing_engineering' | 'tool_engineering' | 'material' | 'sourcing' | 'customer_pricing' | 'read_only';

// Legacy aliases for backward compat
export type Role = 'super_admin' | 'owner' | 'admin' | 'management' | 'sales' | 'engineering' | 'costing' | 'procurement' | 'quality' | 'viewer';
export type Permission = 'view' | 'view_all' | 'view_assigned' | 'create' | 'edit' | 'delete' | 'approve' | 'export' | 'download';
export type Resource = 'rfqs' | 'customers' | 'projects' | 'reports' | 'exports' | 'attachments' | 'audit_logs' | 'team' | 'settings' | 'timeplan_import' | 'approvals' | 'analytics' | 'costing' | 'completed_work';

const ALL_PERMS: Permission[] = ['view','view_all','view_assigned','create','edit','delete','approve','export','download'];

const MATRIX: Record<Resource, Partial<Record<AccessType, Permission[]>>> = {
  rfqs: {
    admin: ['view','view_all','edit','delete','approve','export','download'],
    management: ['view','view_all','approve','export','download'],
    business_development: ALL_PERMS,
    product_development: ['view','view_all','edit','download'],
    manufacturing_engineering: ['view','view_assigned','download'],
    tool_engineering: ['view','view_assigned','download'],
    material: ['view','view_assigned','download'],
    sourcing: ['view','view_assigned','download'],
    customer_pricing: ['view','view_all','edit','download'],
    read_only: ['view','view_assigned'],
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
    management: ['view','create','edit','export'],
    business_development: ['view','create','edit'],
    product_development: ['view','create','edit'],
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
  timeplan_import: {
    admin: ['view','create','edit','delete'],
    management: ['view','create','delete'],
    business_development: [],
    product_development: ['view','create'],
    manufacturing_engineering: [],
    tool_engineering: [],
    material: [],
    sourcing: [],
    customer_pricing: [],
    read_only: [],
  },
  approvals: {
    admin: ['view','approve','edit'],
    management: ['view','approve'],
    business_development: ['view','approve','edit'],
    product_development: ['view','approve'],
    manufacturing_engineering: ['view','approve'],
    tool_engineering: ['view','approve'],
    material: ['view','approve'],
    sourcing: ['view','approve'],
    customer_pricing: ['view','approve'],
    read_only: ['view'],
  },
  analytics: {
    admin: ['view','export'],
    management: ['view','export'],
    business_development: ['view','export'],
    product_development: [],
    manufacturing_engineering: [],
    tool_engineering: [],
    material: [],
    sourcing: [],
    customer_pricing: ['view'],
    read_only: [],
  },
  costing: {
    admin: ['view','create','edit','approve','export','download'],
    management: ['view','approve','export','download'],
    business_development: ['view','create','edit','approve','export','download'],
    product_development: [],
    manufacturing_engineering: [],
    tool_engineering: [],
    material: [],
    sourcing: [],
    customer_pricing: ['view','create','edit','export','download'],
    read_only: [],
  },
  completed_work: {
    admin: ['view','view_all'],
    management: ['view','view_all'],
    business_development: ['view','view_all'],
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

/**
 * Baseline permissions for dynamic departments (from workflow templates) that
 * are NOT in the hardcoded ACCESS_TYPES list. These departments function as
 * department reviewers: they can view RFQs, download attachments, and upload
 * their review documents, but cannot create RFQs, manage team, or access settings.
 *
 * This eliminates the requirement that every department must exist in the legacy
 * AccessType enum while preserving RBAC enforcement for system resources.
 */
const DYNAMIC_DEPT_PERMISSIONS: Record<Resource, Permission[]> = {
  rfqs: ['view', 'view_assigned', 'edit', 'download'],
  customers: ['view'],
  projects: ['view', 'edit'],
  reports: ['view'],
  exports: ['download'],
  attachments: ['view', 'create', 'download'],
  audit_logs: [],
  team: [],
  settings: [],
  timeplan_import: ['view'],
  approvals: ['view', 'approve'],
  analytics: [],
  costing: [],
  completed_work: [],
};

/**
 * Canonical access_type mapping — imported from the single source of truth.
 *
 * When the dynamic workflow flag is ON, template-service.getAssignableRoles() uses
 * resolveCanonicalAccessType() to produce correct codes for the Team Settings dropdown.
 * However, users who were ALREADY assigned incorrect codes before this fix need to be
 * handled at read time. This map normalizes those codes.
 *
 * Only codes that differ from their canonical form need entries. For example,
 * 'manufacturing_engineering' derived from "Manufacturing Engineering" is already correct.
 */
import { CANONICAL_ACCESS_TYPE_MAP } from './workflow/template-service';

/** Resolve access_type from user object — prefers access_type, falls back to legacy role mapping */
export function resolveAccessType(user: { access_type?: string | null; role?: string | null; department?: string | null }): string {
  // If user has an access_type set, use it directly (supports dynamic departments from template)
  if (user.access_type) {
    if (ACCESS_TYPES.includes(user.access_type as AccessType)) return user.access_type as AccessType;
    // Normalize department-derived codes that should map to canonical legacy access_types.
    // This handles the case where a user was assigned an access_type like 'costing'
    // (derived from a template department named "Costing") via Team Settings,
    // which should actually resolve to 'customer_pricing' for backward compatibility.
    const normalized = CANONICAL_ACCESS_TYPE_MAP[user.access_type];
    if (normalized) return normalized;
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
  // If it's already a known AccessType, use the matrix directly
  if (ACCESS_TYPES.includes(roleOrAccess as AccessType)) {
    return MATRIX[resource]?.[roleOrAccess as AccessType]?.includes(permission) ?? false;
  }
  // If it's a known legacy Role, resolve through role mapping.
  // But only use the legacy path if the resolved value is a DIFFERENT known AccessType.
  // This prevents dynamic departments that happen to share a name with a legacy role
  // (e.g., 'quality') from being incorrectly mapped to 'read_only'.
  if (ALL_ROLES.includes(roleOrAccess as Role)) {
    const at = resolveAccessType({ role: roleOrAccess });
    // If legacy resolution produces a meaningful mapping (not just the default fallthrough),
    // use it. Otherwise fall through to dynamic department handling.
    if (at !== 'read_only' || roleOrAccess === 'viewer') {
      return MATRIX[resource]?.[at as AccessType]?.includes(permission) ?? false;
    }
  }
  // Dynamic department fallback: departments from workflow templates that aren't in
  // the legacy ACCESS_TYPES list get baseline permissions equivalent to a department reviewer.
  // This handles dynamic access_type strings (e.g., 'quality', 'compound_development')
  // that come from template-driven department assignments.
  return DYNAMIC_DEPT_PERMISSIONS[resource]?.includes(permission) ?? false;
}

export function permissions(roleOrAccess: Role | AccessType | undefined | null, resource: Resource): Permission[] {
  if (!roleOrAccess) return [];
  if (ACCESS_TYPES.includes(roleOrAccess as AccessType)) {
    return MATRIX[resource]?.[roleOrAccess as AccessType] ?? [];
  }
  if (ALL_ROLES.includes(roleOrAccess as Role)) {
    const at = resolveAccessType({ role: roleOrAccess });
    if (at !== 'read_only' || roleOrAccess === 'viewer') {
      return MATRIX[resource]?.[at as AccessType] ?? [];
    }
  }
  // Dynamic department fallback
  return DYNAMIC_DEPT_PERMISSIONS[resource] ?? [];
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
export const ALL_PERMISSIONS: Permission[] = ['view','view_all','view_assigned','create','edit','delete','approve','export','download'];
export const ALL_RESOURCES: Resource[] = ['rfqs','customers','projects','reports','exports','attachments','audit_logs','team','settings','timeplan_import','approvals','analytics','costing','completed_work'];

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

/**
 * @deprecated
 * Legacy helper — RFQ creation gating. Not currently called by any runtime code.
 * The actual creation check is inline in the RFQ creation endpoint.
 * Scheduled for removal during Task #11 (Cleanup).
 */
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

// ============================================================
// SECURITY AUTHORIZATION HELPERS
// ============================================================

/**
 * Roles authorized to view ALL company RFQs (full listing/pipeline).
 * Department reviewers only see assigned RFQs via view_assigned.
 */
export function canViewAllRfqs(roleOrAccess: Role | AccessType | string | undefined | null): boolean {
  return can(roleOrAccess as any, 'rfqs', 'view_all');
}

/**
 * Roles authorized to view financial data (estimated_value, total_quote_value,
 * pipeline aggregates, won aggregates, margins, costing data).
 */
export const FINANCIAL_AUTHORIZED_ACCESS_TYPES: readonly string[] = [
  'admin', 'management', 'business_development', 'customer_pricing',
] as const;

export function canViewFinancials(roleOrAccess: Role | AccessType | string | undefined | null): boolean {
  if (!roleOrAccess) return false;
  const resolved = ACCESS_TYPES.includes(roleOrAccess as AccessType)
    ? roleOrAccess
    : resolveAccessType({ role: roleOrAccess as string });
  return FINANCIAL_AUTHORIZED_ACCESS_TYPES.includes(resolved);
}

/**
 * Roles authorized to see the COMPANY-WIDE RFQ portfolio / totals in the
 * consolidated "My Work" dashboard compositions — i.e. any card that reveals
 * how many RFQs the company has, company-wide status/overview counts, the
 * company technical/parallel-department overview, or a company RFQ portfolio.
 *
 * BUSINESS RULE (single source of truth): ONLY Business Development, Admin, and
 * Management may see company-wide RFQ portfolio/totals. Product Development and
 * Customer Pricing retain full OPERATIONAL access to the RFQs routed to them
 * (open/work RFQ detail, costing, consolidation — unchanged: they still have
 * rfqs:view_all for authorization), but their My Work compositions MUST NOT
 * surface company-wide RFQ counts/overviews. Restricted departments and
 * read-only never qualify.
 *
 * This is DELIBERATELY narrower than canViewAllRfqs(): view_all governs which
 * RFQ *records* a user may open/act on (operational authorization), whereas this
 * governs which users may see aggregate company-wide RFQ *portfolio metrics*
 * (dashboard visibility). PD/Pricing keep the former and lose the latter.
 *
 * Centralized here so composition services never scatter hardcoded role checks.
 */
export const RFQ_PORTFOLIO_ACCESS_TYPES: readonly string[] = [
  'admin', 'management', 'business_development',
] as const;

export function canViewCompanyRfqPortfolio(roleOrAccess: Role | AccessType | string | undefined | null): boolean {
  if (!roleOrAccess) return false;
  const resolved = ACCESS_TYPES.includes(roleOrAccess as AccessType)
    ? roleOrAccess
    : resolveAccessType({ role: roleOrAccess as string });
  return RFQ_PORTFOLIO_ACCESS_TYPES.includes(resolved);
}
