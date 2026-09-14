/**
 * Company Role Model — Compatibility Foundation (Phase A)
 * ======================================================
 *
 * Introduces the FOUNDATION for company-scoped, configurable roles WITHOUT
 * changing the existing enforcement path. Nothing here mutates or replaces
 * resolveAccessType(), can(), the permission MATRIX, the navigation, the
 * middleware, or the WORKFLOW_MATRIX. Existing users continue to authorize via
 * users.access_type exactly as today.
 *
 * What this module provides:
 *   1. RoleCategory — the five workflow role concepts.
 *   2. A stable, documented mapping from each legacy AccessType to its PRIMARY
 *      role_category (grounded in the WORKFLOW_MATRIX ownership semantics, which
 *      remain the single source of truth for stage ownership).
 *   3. A compatibility resolver: given a user's assigned company_roles, derive
 *      the effective legacy AccessType (via each role's compat_access_type),
 *      falling back to the existing resolveAccessType() so behavior is preserved
 *      when no company_roles are assigned.
 *   4. Company-scoped DB helpers with cross-company isolation.
 *
 * Design note — a department is NOT a role. A department may have MULTIPLE
 * company_roles; a role may be department-less. The mapping below is
 * AccessType → category, independent of departments.
 */

import {
  ACCESS_TYPES,
  resolveAccessType,
  type AccessType,
} from './rbac';

// ─── Role categories ────────────────────────────────────────────────────────
export const ROLE_CATEGORIES = [
  'initiator',
  'coordinator',
  'reviewer',
  'approver',
  'decision_maker',
] as const;

export type RoleCategory = (typeof ROLE_CATEGORIES)[number];

export function isRoleCategory(value: string): value is RoleCategory {
  return (ROLE_CATEGORIES as readonly string[]).includes(value);
}

// ─── AccessType → primary RoleCategory ──────────────────────────────────────
/**
 * PRIMARY role category for each legacy AccessType.
 *
 * Grounded in WORKFLOW_MATRIX ownership (unchanged here):
 *  - business_development OWNS `new` (initiates the RFQ) → initiator. (BD also
 *    records the won/lost decision at `quote_sent`, but its defining pipeline
 *    role is initiating; category is a role-level primary, not per-stage.)
 *  - product_development OWNS reviewing/parallel_review/consolidation and
 *    coordinates the parallel department reviews → coordinator.
 *  - manufacturing_engineering / tool_engineering / material / sourcing execute
 *    their department reviews → reviewer.
 *  - customer_pricing executes costing and prepares/sends the quote → reviewer
 *    (pricing reviewer). It does not approve the quote (management does).
 *  - management OWNS `management_review` (approve / send back) → approver.
 *  - admin is the system administrator / coordinator of configuration → coordinator.
 *  - read_only observes only → reviewer (lowest-privilege observer).
 */
export const ACCESS_TYPE_TO_ROLE_CATEGORY: Record<AccessType, RoleCategory> = {
  business_development: 'initiator',
  product_development: 'coordinator',
  manufacturing_engineering: 'reviewer',
  tool_engineering: 'reviewer',
  material: 'reviewer',
  sourcing: 'reviewer',
  customer_pricing: 'reviewer',
  management: 'approver',
  admin: 'coordinator',
  read_only: 'reviewer',
};

/**
 * Resolve a role_category for any access_type string. Known legacy AccessTypes
 * use the table above; dynamic department access_types (e.g. 'quality') default
 * to 'reviewer', matching how DYNAMIC_DEPT_PERMISSIONS treats them (department
 * reviewers).
 */
export function accessTypeToRoleCategory(accessType: string | null | undefined): RoleCategory {
  if (!accessType) return 'reviewer';
  if (ACCESS_TYPES.includes(accessType as AccessType)) {
    return ACCESS_TYPE_TO_ROLE_CATEGORY[accessType as AccessType];
  }
  return 'reviewer';
}

// ─── Data model types ────────────────────────────────────────────────────────
export interface CompanyRole {
  id: string;
  company_id: string;
  name: string;
  role_category: RoleCategory;
  description: string | null;
  department_id: string | null;
  /** Legacy AccessType this role maps to (compatibility anchor). */
  compat_access_type: string | null;
  is_system: number;
  is_active: number;
  created_at: string;
  updated_at: string;
}

export interface UserRoleAssignment {
  id: string;
  company_id: string;
  user_id: string;
  role_id: string;
  is_primary: number;
  created_at: string;
}

// ─── Compatibility resolution ──────────────────────────────────────────────
/**
 * Derive the effective legacy AccessType for a user from their assigned
 * company_roles, preserving existing behavior.
 *
 * Resolution order:
 *   1. If the user has company_roles assigned AND at least one carries a
 *      compat_access_type, use the PRIMARY role's compat_access_type (or the
 *      first role's if none is marked primary).
 *   2. Otherwise fall back to the existing resolveAccessType(user) — i.e. the
 *      current, unchanged behavior (users.access_type / legacy role mapping).
 *
 * This guarantees: users with NO company_roles behave EXACTLY as today, and
 * users with company_roles resolve to a compatible AccessType so the existing
 * MATRIX / can() enforcement continues to apply unchanged.
 */
export function resolveEffectiveAccessType(
  user: { access_type?: string | null; role?: string | null; department?: string | null },
  assignedRoles?: Pick<CompanyRole, 'compat_access_type'> & { is_primary?: number } | Array<Pick<CompanyRole, 'compat_access_type'> & { is_primary?: number }>,
): string {
  const roles = Array.isArray(assignedRoles) ? assignedRoles : (assignedRoles ? [assignedRoles] : []);
  const withCompat = roles.filter((r) => !!r.compat_access_type);
  if (withCompat.length > 0) {
    const primary = withCompat.find((r) => r.is_primary === 1) || withCompat[0];
    if (primary.compat_access_type) return primary.compat_access_type;
  }
  // Preserve existing behavior when no company_roles apply.
  return resolveAccessType(user);
}

// ─── Company-scoped DB helpers (cross-company isolation) ─────────────────────
/**
 * List active company roles for a company. Always scoped by company_id so a
 * caller can never read another company's roles.
 */
export async function getCompanyRoles(db: D1Database, companyId: string): Promise<CompanyRole[]> {
  const { results } = await db.prepare(
    `SELECT id, company_id, name, role_category, description, department_id,
            compat_access_type, is_system, is_active, created_at, updated_at
       FROM company_roles
      WHERE company_id = ? AND is_active = 1
      ORDER BY is_system DESC, name ASC`,
  ).bind(companyId).all<CompanyRole>();
  return results || [];
}

/**
 * Get the company_roles assigned to a user (company-scoped). Joins user_roles →
 * company_roles and returns each role plus the assignment's is_primary flag.
 */
export async function getUserCompanyRoles(
  db: D1Database, companyId: string, userId: string,
): Promise<Array<CompanyRole & { is_primary: number }>> {
  const { results } = await db.prepare(
    `SELECT cr.id, cr.company_id, cr.name, cr.role_category, cr.description,
            cr.department_id, cr.compat_access_type, cr.is_system, cr.is_active,
            cr.created_at, cr.updated_at, ur.is_primary
       FROM user_roles ur
       JOIN company_roles cr ON cr.id = ur.role_id AND cr.company_id = ur.company_id
      WHERE ur.company_id = ? AND ur.user_id = ? AND cr.is_active = 1
      ORDER BY ur.is_primary DESC, cr.name ASC`,
  ).bind(companyId, userId).all<CompanyRole & { is_primary: number }>();
  return results || [];
}

/**
 * Create a company role. Company-scoped; validates the category. Returns the id.
 * Purely additive — does not touch users or existing permission enforcement.
 */
export async function createCompanyRole(
  db: D1Database,
  companyId: string,
  input: {
    name: string;
    role_category: RoleCategory;
    description?: string | null;
    department_id?: string | null;
    compat_access_type?: string | null;
    is_system?: boolean;
  },
): Promise<string> {
  if (!isRoleCategory(input.role_category)) {
    throw new Error(`Invalid role_category: ${input.role_category}`);
  }
  const id = crypto.randomUUID();
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
  await db.prepare(
    `INSERT INTO company_roles
       (id, company_id, name, role_category, description, department_id,
        compat_access_type, is_system, is_active, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
  ).bind(
    id, companyId, input.name, input.role_category, input.description ?? null,
    input.department_id ?? null, input.compat_access_type ?? null,
    input.is_system ? 1 : 0, ts, ts,
  ).run();
  return id;
}

/**
 * Assign a company role to a user (company-scoped, idempotent via UNIQUE).
 * Additive mapping only; does not alter users.access_type.
 */
export async function assignUserRole(
  db: D1Database,
  companyId: string,
  userId: string,
  roleId: string,
  isPrimary = false,
): Promise<void> {
  const id = crypto.randomUUID();
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
  await db.prepare(
    `INSERT OR IGNORE INTO user_roles (id, company_id, user_id, role_id, is_primary, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).bind(id, companyId, userId, roleId, isPrimary ? 1 : 0, ts).run();
}

/**
 * Build the set of default (system) company roles that mirror the existing
 * manufacturing AccessType model, so a company can be seeded to the new model
 * without changing behavior. This is a PURE builder (no DB writes) — seeding is
 * deferred to a later phase. compat_access_type anchors each role to its legacy
 * AccessType so resolveEffectiveAccessType() reproduces current permissions.
 */
export function buildDefaultManufacturingRoles(): Array<{
  name: string;
  role_category: RoleCategory;
  compat_access_type: AccessType;
  is_system: boolean;
}> {
  return ACCESS_TYPES.map((at) => ({
    name: at,
    role_category: ACCESS_TYPE_TO_ROLE_CATEGORY[at],
    compat_access_type: at,
    is_system: true,
  }));
}

// ─── Phase A.1: idempotent seeding + backfill ────────────────────────────────

/** Minimal user shape needed to resolve an effective AccessType. */
export interface SeedUser {
  id: string;
  company_id: string | null;
  access_type?: string | null;
  role?: string | null;
  department?: string | null;
  department_id?: string | null;
}

export interface SeedResult {
  company_id: string;
  roles_created: number;
  roles_existing: number;
}

export interface BackfillResult {
  company_id: string;
  users_backfilled: number;
  users_already_assigned: number;
  users_without_role: string[];
}

/**
 * Idempotently seed default (system) company_roles for a company.
 *
 * Seeds:
 *   - the 10 default manufacturing roles (buildDefaultManufacturingRoles), plus
 *   - one extra system role for each additional effective access_type present
 *     among the company's users (e.g. a dynamic department code like
 *     'program_engineer'), so every existing user can map to a role whose
 *     compat_access_type reproduces their exact effective AccessType.
 *
 * Role name == compat_access_type (stable, UNIQUE(company_id,name) makes this
 * idempotent). department_id is linked best-effort when a department name maps
 * to the access_type; a missing link is non-fatal (nullable).
 *
 * INSERT OR IGNORE + the UNIQUE(company_id,name) constraint guarantee no
 * duplicates on re-run. Returns counts.
 */
export async function seedCompanyDefaultRoles(
  db: D1Database,
  companyId: string,
  extraAccessTypes: string[] = [],
): Promise<SeedResult> {
  const defaults = buildDefaultManufacturingRoles();
  const roleSpecs: Array<{ name: string; role_category: RoleCategory; compat_access_type: string }> = [
    ...defaults.map((d) => ({ name: d.name, role_category: d.role_category, compat_access_type: d.compat_access_type })),
  ];
  // De-dup extras against defaults + each other.
  const seen = new Set(roleSpecs.map((r) => r.compat_access_type));
  for (const at of extraAccessTypes) {
    if (!at || seen.has(at)) continue;
    seen.add(at);
    roleSpecs.push({ name: at, role_category: accessTypeToRoleCategory(at), compat_access_type: at });
  }

  let created = 0;
  let existing = 0;
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);

  for (const spec of roleSpecs) {
    // Pre-check existence for accurate counting (idempotent).
    const found = await db.prepare(
      `SELECT id FROM company_roles WHERE company_id = ? AND name = ?`,
    ).bind(companyId, spec.name).first<{ id: string }>();
    if (found) { existing++; continue; }

    // Best-effort department link: match an active department whose canonical
    // access_type equals this role's compat_access_type. Non-fatal if none.
    let departmentId: string | null = null;
    try {
      const dept = await db.prepare(
        `SELECT id FROM departments WHERE company_id = ? AND is_active = 1
           AND lower(replace(department_name,' ','_')) = ? LIMIT 1`,
      ).bind(companyId, spec.compat_access_type).first<{ id: string }>();
      departmentId = dept?.id ?? null;
    } catch { departmentId = null; }

    await db.prepare(
      `INSERT OR IGNORE INTO company_roles
         (id, company_id, name, role_category, description, department_id,
          compat_access_type, is_system, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?)`,
    ).bind(
      crypto.randomUUID(), companyId, spec.name, spec.role_category,
      `System role (compat: ${spec.compat_access_type})`, departmentId,
      spec.compat_access_type, ts, ts,
    ).run();
    created++;
  }

  return { company_id: companyId, roles_created: created, roles_existing: existing };
}

/**
 * Backfill user_roles for every user in a company, mapping each user's CURRENT
 * effective AccessType (resolveAccessType) to the seeded company_role whose
 * compat_access_type matches, assigned as the user's PRIMARY role.
 *
 * Idempotent: INSERT OR IGNORE on UNIQUE(user_id,role_id); users already mapped
 * are counted separately. Company-scoped — only touches this company's users.
 * Users whose effective AccessType has no matching role are reported (not
 * assigned) rather than mis-assigned.
 */
export async function backfillUserRoles(
  db: D1Database,
  companyId: string,
  users: SeedUser[],
): Promise<BackfillResult> {
  const roles = await getCompanyRoles(db, companyId);
  const byCompat = new Map<string, string>(); // compat_access_type -> role_id
  for (const r of roles) {
    if (r.compat_access_type) byCompat.set(r.compat_access_type, r.id);
  }

  let backfilled = 0;
  let already = 0;
  const without: string[] = [];

  for (const u of users) {
    if (u.company_id !== companyId) continue; // isolation guard
    const eff = resolveAccessType(u);
    const roleId = byCompat.get(eff);
    if (!roleId) { without.push(u.id); continue; }

    // Already assigned this exact role?
    const existing = await db.prepare(
      `SELECT id FROM user_roles WHERE user_id = ? AND role_id = ?`,
    ).bind(u.id, roleId).first<{ id: string }>();
    if (existing) { already++; continue; }

    // Determine primary: primary if the user currently has no primary role.
    const hasPrimary = await db.prepare(
      `SELECT 1 FROM user_roles WHERE user_id = ? AND company_id = ? AND is_primary = 1 LIMIT 1`,
    ).bind(u.id, companyId).first();
    await assignUserRole(db, companyId, u.id, roleId, !hasPrimary);
    backfilled++;
  }

  return { company_id: companyId, users_backfilled: backfilled, users_already_assigned: already, users_without_role: without };
}

/**
 * Orchestrate seed + backfill for a single company from its user list.
 * Discovers extra (non-default) effective access_types from the users so every
 * user gets an exact-compat role. Returns a combined report.
 */
export async function seedAndBackfillCompany(
  db: D1Database,
  companyId: string,
  users: SeedUser[],
): Promise<SeedResult & BackfillResult> {
  const companyUsers = users.filter((u) => u.company_id === companyId);
  const extras = Array.from(new Set(
    companyUsers
      .map((u) => resolveAccessType(u))
      .filter((at) => !ACCESS_TYPES.includes(at as AccessType)),
  ));
  const seed = await seedCompanyDefaultRoles(db, companyId, extras);
  const back = await backfillUserRoles(db, companyId, companyUsers);
  return { ...seed, ...back };
}
