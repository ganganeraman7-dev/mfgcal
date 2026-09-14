/**
 * Project Driver Service — Foundation (Phase 0)
 * =============================================
 *
 * The Project Driver is the SINGLE person accountable for driving an overall
 * Project. MfgCal is Project-First (one Project may contain many RFQs), so the
 * authoritative Driver lives on the PROJECT — never on an RFQ. It is composed of
 * a configurable Driver ROLE (sourced from the existing `company_roles`
 * foundation, migration 121 — never a hardcoded title) plus a Driver USER (the
 * accountable person).
 *
 * The Project Driver is DISTINCT from RFQ Owner, Department/Team Owner (see
 * `project_team_mappings`) and Activity Owner. It sits ABOVE those layers as an
 * accountability/oversight concept and does NOT auto-own departments or
 * activities. It is NOT a permission tier — it does not touch `access_type` or
 * RBAC.
 *
 * This module provides the clean service boundary that later phases build on:
 *   - getProjectDriver
 *   - assignProjectDriver   (unassigned -> assigned)
 *   - changeProjectDriver   (assigned -> different driver, i.e. reassignment)
 *   - unassignProjectDriver (assigned -> unassigned)
 *   - getProjectDriverHistory
 *
 * Every mutation is fully audited into `project_driver_history` (migration 127),
 * preserving Project / previous driver / new driver / changed_by / changed_at /
 * reason — reusing the existing `activity_assignment_history` audit shape.
 *
 * Conventions match src/lib/role-model.ts: async fns taking (db, companyId, …);
 * crypto.randomUUID() ids; space-separated timestamp; every query company-scoped
 * so a caller can never read/write another company's data.
 */

import { getUserCompanyRoles } from './role-model';

// ─── Types ──────────────────────────────────────────────────────────────────

export type DriverAction = 'assigned' | 'reassigned' | 'unassigned';

/** The authoritative driver on a project (role + user), resolved with names. */
export interface ProjectDriver {
  project_id: string;
  company_id: string;
  role_id: string | null;
  role_name: string | null;
  user_id: string | null;
  user_name: string | null;
  /** True when both role and user are set. */
  is_assigned: boolean;
}

export interface ProjectDriverHistoryEntry {
  id: string;
  company_id: string;
  project_id: string;
  action: DriverAction;
  from_role_id: string | null;
  from_role_name: string | null;
  from_user_id: string | null;
  from_user_name: string | null;
  to_role_id: string | null;
  to_role_name: string | null;
  to_user_id: string | null;
  to_user_name: string | null;
  reason: string | null;
  performed_by: string;
  performed_at: string;
}

export interface AssignDriverInput {
  roleId: string;
  userId: string;
  /** The user performing the assignment (for audit). */
  performedBy: string;
  reason?: string | null;
}

/** Structured validation error so callers can map to HTTP 400/403 as needed. */
export class DriverValidationError extends Error {
  code:
    | 'PROJECT_NOT_FOUND'
    // RFQ_NOT_FOUND is used by the Phase 1 RFQ intended-driver service, which
    // reuses this error type + the shared role/user validation helper.
    | 'RFQ_NOT_FOUND'
    | 'ROLE_NOT_FOUND'
    | 'USER_NOT_FOUND'
    | 'ROLE_WRONG_COMPANY'
    | 'USER_WRONG_COMPANY'
    | 'ROLE_INACTIVE'
    | 'USER_INACTIVE'
    | 'USER_ROLE_MISMATCH'
    | 'MISSING_FIELDS'
    // ─── Phase 3 (reassignment) ──────────────────────────────────────────────
    // The project is not in an eligible (active/executing) state for a driver
    // reassignment — planning-stage driver assignment is a Phase 2 concern.
    | 'PROJECT_NOT_ELIGIBLE'
    // A reassignment reason is mandatory (roadmap §9); blank is rejected.
    | 'REASON_REQUIRED'
    // The project has no authoritative driver yet, so there is nothing to
    // reassign FROM (assignment during activation is a Phase 2 concern).
    | 'NO_EXISTING_DRIVER';
  constructor(code: DriverValidationError['code'], message: string) {
    super(message);
    this.name = 'DriverValidationError';
    this.code = code;
  }
}

// ─── Internal helpers ─────────────────────────────────────────────────────────

function nowTs(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

interface ProjectRow {
  id: string;
  company_id: string;
  status: string;
  project_driver_role_id: string | null;
  project_driver_user_id: string | null;
}

/** Fetch a company-scoped project row (driver columns only). */
async function getProjectRow(
  db: D1Database, companyId: string, projectId: string,
): Promise<ProjectRow | null> {
  return db.prepare(
    `SELECT id, company_id, status, project_driver_role_id, project_driver_user_id
       FROM projects
      WHERE id = ? AND company_id = ?`,
  ).bind(projectId, companyId).first<ProjectRow>();
}

interface RoleRow { id: string; company_id: string; name: string; is_active: number }
interface UserRow { id: string; company_id: string; name: string; is_active: number }

async function getRoleRow(db: D1Database, roleId: string): Promise<RoleRow | null> {
  return db.prepare(
    `SELECT id, company_id, name, is_active FROM company_roles WHERE id = ?`,
  ).bind(roleId).first<RoleRow>();
}

/**
 * The `users` table shape differs across MfgCal deployments:
 *   - production runtime: `name` (single column) + `status` ('active' | …)
 *   - some seed/test fixtures: `first_name` + `last_name` + `is_active` (0/1)
 * SQLite errors at prepare time if a SELECT references a column that does not
 * exist, so we cannot blindly COALESCE across both sets. Instead we introspect
 * the columns ONCE and build a portable name/active expression. This keeps the
 * Phase 0 driver validation working on production (fixes the "no such column:
 * first_name" project-creation error) WITHOUT breaking fixtures that use the
 * legacy first_name/last_name/is_active shape.
 */
export async function resolveUserColumns(db: D1Database): Promise<{ name: string; active: string }> {
  let cols: string[] = [];
  try {
    const res = await db.prepare(`PRAGMA table_info(users)`).all<{ name: string }>();
    cols = (res.results || []).map((c) => c.name);
  } catch {
    cols = [];
  }
  const has = (c: string) => cols.includes(c);
  // Name expression: prefer the single `name` column; fall back to first/last.
  const nameExpr = has('name')
    ? `name`
    : (has('first_name') || has('last_name'))
      ? `trim(coalesce(first_name,'') || ' ' || coalesce(last_name,''))`
      : `''`;
  // Active flag → normalise to 1 (active) / 0 (inactive). Prefer explicit
  // is_active; else derive from status ('active' ⇒ 1). If neither exists, treat
  // as active (1) so a minimal users table never spuriously blocks assignment.
  const activeExpr = has('is_active')
    ? `is_active`
    : has('status')
      ? `CASE WHEN status IS NULL OR status = 'active' THEN 1 ELSE 0 END`
      : `1`;
  return { name: nameExpr, active: activeExpr };
}

/**
 * Resolve a single user's display name portably across the two `users` schemas
 * (production `name` vs legacy `first_name`/`last_name`). Shared by the RFQ
 * intended-driver and workspace services so they all read names the same way and
 * never hit a "no such column: first_name" error on production.
 */
export async function getUserDisplayName(
  db: D1Database, userId: string, companyId?: string,
): Promise<string | null> {
  const { name } = await resolveUserColumns(db);
  const sql = companyId
    ? `SELECT ${name} AS name FROM users WHERE id = ? AND company_id = ?`
    : `SELECT ${name} AS name FROM users WHERE id = ?`;
  const stmt = companyId ? db.prepare(sql).bind(userId, companyId) : db.prepare(sql).bind(userId);
  const row = await stmt.first<{ name: string }>();
  return row?.name ?? null;
}

/**
 * Portable SQL expression yielding a user's display name for a given table
 * alias (e.g. `u`), usable inside JOIN queries. Works on both users schemas.
 */
export async function userNameExpr(db: D1Database, alias: string): Promise<string> {
  const { name } = await resolveUserColumns(db);
  // resolveUserColumns returns an unqualified expression; qualify each bare
  // column reference with the requested alias.
  if (name === `name`) return `${alias}.name`;
  if (name === `''`) return `''`;
  return `trim(coalesce(${alias}.first_name,'') || ' ' || coalesce(${alias}.last_name,''))`;
}

async function getUserRow(db: D1Database, userId: string): Promise<UserRow | null> {
  const { name, active } = await resolveUserColumns(db);
  return db.prepare(
    `SELECT id, company_id,
            ${name} AS name,
            ${active} AS is_active
       FROM users WHERE id = ?`,
  ).bind(userId).first<UserRow>();
}

/**
 * Validate a (role, user) driver pairing for a company — the tenant-isolation +
 * role-model checks that are IDENTICAL whether the driver is being captured on a
 * Project (authoritative) or an RFQ (intended). Enforces:
 *   - role + user ids present
 *   - role exists, belongs to the company, is active
 *   - user exists, belongs to the company, is active
 *   - the user actually holds the given company_role (user/role relationship is
 *     valid per the existing role model, via user_roles)
 *   - no assignment can cross tenants (company mismatch throws)
 *
 * Does NOT check any parent entity (project/rfq) — the caller is responsible for
 * verifying the parent belongs to the company first. Returns the resolved
 * role/user display names on success; throws DriverValidationError otherwise.
 *
 * Shared so the RFQ intended-driver service reuses the EXACT same role/user
 * validation as the Phase 0 Project Driver service (no duplicated logic).
 */
export async function validateRoleUserForCompany(
  db: D1Database,
  companyId: string,
  roleId: string,
  userId: string,
): Promise<{ roleName: string; userName: string }> {
  if (!companyId || !roleId || !userId) {
    throw new DriverValidationError('MISSING_FIELDS', 'companyId, roleId and userId are all required');
  }

  // Role must exist.
  const role = await getRoleRow(db, roleId);
  if (!role) {
    throw new DriverValidationError('ROLE_NOT_FOUND', `Driver role ${roleId} does not exist`);
  }
  if (role.company_id !== companyId) {
    throw new DriverValidationError('ROLE_WRONG_COMPANY', `Driver role ${roleId} belongs to a different company`);
  }
  if (role.is_active !== 1) {
    throw new DriverValidationError('ROLE_INACTIVE', `Driver role ${roleId} is inactive`);
  }

  // User must exist.
  const user = await getUserRow(db, userId);
  if (!user) {
    throw new DriverValidationError('USER_NOT_FOUND', `Driver user ${userId} does not exist`);
  }
  if (user.company_id !== companyId) {
    throw new DriverValidationError('USER_WRONG_COMPANY', `Driver user ${userId} belongs to a different company`);
  }
  if (user.is_active !== 1) {
    throw new DriverValidationError('USER_INACTIVE', `Driver user ${userId} is inactive`);
  }

  // The user/role relationship must be valid per the existing role model:
  // the user must actually hold this company_role (via user_roles). This reuses
  // getUserCompanyRoles which is itself company-scoped (defence in depth).
  const userRoles = await getUserCompanyRoles(db, companyId, userId);
  const holdsRole = userRoles.some((r) => r.id === roleId);
  if (!holdsRole) {
    throw new DriverValidationError(
      'USER_ROLE_MISMATCH',
      `User ${userId} does not hold role ${roleId}; assign the role first (user_roles)`,
    );
  }

  return { roleName: role.name, userName: user.name };
}

/**
 * Validate a (project, role, user) driver assignment for a company. Enforces:
 *   - all ids present
 *   - project exists AND belongs to the company
 *   - role exists, belongs to the company, is active
 *   - user exists, belongs to the company, is active
 *   - the user actually holds the given company_role (user/role relationship is
 *     valid per the existing role model, via user_roles)
 *   - no assignment can cross tenants (company mismatch throws)
 *
 * Returns the resolved role/user display names on success. Throws
 * DriverValidationError otherwise.
 */
export async function validateDriverAssignment(
  db: D1Database,
  companyId: string,
  projectId: string,
  roleId: string,
  userId: string,
): Promise<{ roleName: string; userName: string }> {
  if (!companyId || !projectId || !roleId || !userId) {
    throw new DriverValidationError('MISSING_FIELDS', 'companyId, projectId, roleId and userId are all required');
  }

  // Project must exist and belong to this company (blocks cross-tenant project).
  const project = await getProjectRow(db, companyId, projectId);
  if (!project) {
    throw new DriverValidationError('PROJECT_NOT_FOUND', `Project ${projectId} not found for company ${companyId}`);
  }

  // Reuse the shared role/user + tenant-isolation validation.
  return validateRoleUserForCompany(db, companyId, roleId, userId);
}

// ─── History ──────────────────────────────────────────────────────────────────

async function insertHistory(
  db: D1Database,
  companyId: string,
  projectId: string,
  action: DriverAction,
  from: { roleId: string | null; roleName: string | null; userId: string | null; userName: string | null },
  to: { roleId: string | null; roleName: string | null; userId: string | null; userName: string | null },
  performedBy: string,
  reason: string | null,
): Promise<void> {
  await db.prepare(
    `INSERT INTO project_driver_history
       (id, company_id, project_id, action,
        from_role_id, from_role_name, from_user_id, from_user_name,
        to_role_id, to_role_name, to_user_id, to_user_name,
        reason, performed_by, performed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(
    crypto.randomUUID(), companyId, projectId, action,
    from.roleId, from.roleName, from.userId, from.userName,
    to.roleId, to.roleName, to.userId, to.userName,
    reason ?? null, performedBy, nowTs(),
  ).run();
}

/**
 * Return the full driver change history for a project (newest first),
 * company-scoped. Preserves every state transition (assigned → reassigned →
 * reassigned → unassigned) so prior ownership is never lost.
 */
export async function getProjectDriverHistory(
  db: D1Database, companyId: string, projectId: string,
): Promise<ProjectDriverHistoryEntry[]> {
  const { results } = await db.prepare(
    `SELECT id, company_id, project_id, action,
            from_role_id, from_role_name, from_user_id, from_user_name,
            to_role_id, to_role_name, to_user_id, to_user_name,
            reason, performed_by, performed_at
       FROM project_driver_history
      WHERE company_id = ? AND project_id = ?
      ORDER BY performed_at DESC, rowid DESC`,
  ).bind(companyId, projectId).all<ProjectDriverHistoryEntry>();
  return results || [];
}

// ─── Read ─────────────────────────────────────────────────────────────────────

/**
 * Get the current authoritative Project Driver (role + user, resolved with
 * display names). Returns an unassigned driver (nulls, is_assigned=false) for
 * existing/planning projects that were backfilled to NULL. Throws
 * DriverValidationError('PROJECT_NOT_FOUND') if the project is not in the
 * company (cross-tenant reads are blocked).
 */
export async function getProjectDriver(
  db: D1Database, companyId: string, projectId: string,
): Promise<ProjectDriver> {
  const project = await getProjectRow(db, companyId, projectId);
  if (!project) {
    throw new DriverValidationError('PROJECT_NOT_FOUND', `Project ${projectId} not found for company ${companyId}`);
  }

  let roleName: string | null = null;
  let userName: string | null = null;
  if (project.project_driver_role_id) {
    const role = await getRoleRow(db, project.project_driver_role_id);
    roleName = role?.name ?? null;
  }
  if (project.project_driver_user_id) {
    const user = await getUserRow(db, project.project_driver_user_id);
    userName = user?.name ?? null;
  }

  const isAssigned = !!(project.project_driver_role_id && project.project_driver_user_id);
  return {
    project_id: project.id,
    company_id: project.company_id,
    role_id: project.project_driver_role_id,
    role_name: roleName,
    user_id: project.project_driver_user_id,
    user_name: userName,
    is_assigned: isAssigned,
  };
}

// ─── Write ──────────────────────────────────────────────────────────────────

/**
 * Core setter: validates, updates the project's driver columns and records a
 * history row. Used by both assign and change. The `action` is derived from the
 * prior state so callers get accurate audit semantics regardless of entry point.
 */
async function setProjectDriver(
  db: D1Database, companyId: string, projectId: string, input: AssignDriverInput,
): Promise<ProjectDriver> {
  const { roleName, userName } = await validateDriverAssignment(
    db, companyId, projectId, input.roleId, input.userId,
  );

  // Capture previous state for history + action derivation.
  const before = await getProjectDriver(db, companyId, projectId);
  const action: DriverAction = before.is_assigned ? 'reassigned' : 'assigned';

  await db.prepare(
    `UPDATE projects
        SET project_driver_role_id = ?, project_driver_user_id = ?,
            updated_by = ?, updated_at = ?
      WHERE id = ? AND company_id = ?`,
  ).bind(input.roleId, input.userId, input.performedBy, nowTs(), projectId, companyId).run();

  await insertHistory(
    db, companyId, projectId, action,
    { roleId: before.role_id, roleName: before.role_name, userId: before.user_id, userName: before.user_name },
    { roleId: input.roleId, roleName, userId: input.userId, userName },
    input.performedBy, input.reason ?? null,
  );

  return getProjectDriver(db, companyId, projectId);
}

/**
 * Assign a Project Driver (role + user). Intended for the first assignment on a
 * currently-unassigned project, but is idempotent-safe: if a driver already
 * exists this behaves like a reassignment (history action = 'reassigned').
 */
export async function assignProjectDriver(
  db: D1Database, companyId: string, projectId: string, input: AssignDriverInput,
): Promise<ProjectDriver> {
  return setProjectDriver(db, companyId, projectId, input);
}

/**
 * Change (reassign) the Project Driver to a different role/user. Same validation
 * + audit path as assign; the history action is derived from prior state.
 */
export async function changeProjectDriver(
  db: D1Database, companyId: string, projectId: string, input: AssignDriverInput,
): Promise<ProjectDriver> {
  return setProjectDriver(db, companyId, projectId, input);
}

/**
 * Unassign the Project Driver (set back to NULL) with an audit record. No-op (no
 * history) if the project already has no driver. Throws PROJECT_NOT_FOUND for a
 * cross-tenant/unknown project.
 */
export async function unassignProjectDriver(
  db: D1Database,
  companyId: string,
  projectId: string,
  performedBy: string,
  reason?: string | null,
): Promise<ProjectDriver> {
  const before = await getProjectDriver(db, companyId, projectId);
  if (!before.role_id && !before.user_id) {
    // Already unassigned — nothing to change, no history noise.
    return before;
  }

  await db.prepare(
    `UPDATE projects
        SET project_driver_role_id = NULL, project_driver_user_id = NULL,
            updated_by = ?, updated_at = ?
      WHERE id = ? AND company_id = ?`,
  ).bind(performedBy, nowTs(), projectId, companyId).run();

  await insertHistory(
    db, companyId, projectId, 'unassigned',
    { roleId: before.role_id, roleName: before.role_name, userId: before.user_id, userName: before.user_name },
    { roleId: null, roleName: null, userId: null, userName: null },
    performedBy, reason ?? null,
  );

  return getProjectDriver(db, companyId, projectId);
}


// ─── Phase 2: Execution-activation integration ───────────────────────────────
//
// The following helpers exist purely to let the EXISTING "Start Project
// Execution" activation flow gate on an explicitly confirmed authoritative
// Project Driver. They do NOT introduce a second persistence or history
// mechanism — the write path is the SAME setProjectDriver used by Phase 0
// assign/change, so the driver lands on projects.project_driver_* and every
// assignment is audited into project_driver_history exactly as before.
//
// Activation ordering requirement (roadmap §6, §20): the full driver input must
// be VALIDATED up-front, BEFORE any project template expansion / scheduling /
// status write, so we never partially activate and then discover an invalid
// driver. The actual driver WRITE must then happen INSIDE the activation
// transaction boundary so that if a later activation step fails, the manual
// rollback can undo the driver assignment too (either the whole activation
// succeeds, or the project stays in its previous state).

/** The canonical audit reason recorded for the activation-time driver assignment. */
export const ACTIVATION_DRIVER_REASON = 'Project Execution Activated';

/**
 * VALIDATE-ONLY driver check for activation. Runs the exact same tenant-isolation
 * + role/user relationship validation as an assignment (validateDriverAssignment)
 * but performs NO write. Call this FIRST, before any activation side effects, so
 * an invalid/cross-tenant/missing driver aborts activation cleanly (roadmap §6).
 *
 * Throws DriverValidationError (MISSING_FIELDS / PROJECT_NOT_FOUND /
 * ROLE_* / USER_* / USER_ROLE_MISMATCH) on any problem; resolves the display
 * names on success.
 */
export async function validateDriverForActivation(
  db: D1Database,
  companyId: string,
  projectId: string,
  roleId: string,
  userId: string,
): Promise<{ roleName: string; userName: string }> {
  return validateDriverAssignment(db, companyId, projectId, roleId, userId);
}

/**
 * Assign the confirmed authoritative Project Driver as part of execution
 * activation. This is a thin, intention-revealing wrapper over the Phase 0
 * setProjectDriver path (same projects columns + same project_driver_history),
 * stamping the fixed activation reason so the audit clearly reads
 * "Project Execution Activated".
 *
 * Idempotency / re-activation safety (roadmap §19): if the project ALREADY has a
 * fully-assigned driver, this is a no-op that returns the existing driver and
 * writes NO new history row — Start Project Execution must never silently
 * reassign or duplicate driver-history on an already-driven project. Driver
 * changes are a Phase 3 concern.
 *
 * MUST be called INSIDE the activation transaction boundary so a later failure
 * rolls it back via the caller's cleanup (see the API's start_execution catch).
 */
export async function assignDriverForActivation(
  db: D1Database,
  companyId: string,
  projectId: string,
  input: AssignDriverInput,
): Promise<{ driver: ProjectDriver; assigned: boolean }> {
  const before = await getProjectDriver(db, companyId, projectId);
  if (before.is_assigned) {
    // Preserve the existing driver — do not reassign or duplicate history.
    return { driver: before, assigned: false };
  }

  const driver = await setProjectDriver(db, companyId, projectId, {
    roleId: input.roleId,
    userId: input.userId,
    performedBy: input.performedBy,
    reason: input.reason ?? ACTIVATION_DRIVER_REASON,
  });
  return { driver, assigned: true };
}


// ─── Phase 3: Post-activation Project Driver reassignment ────────────────────
//
// Phase 3 allows the authoritative Project Driver of an ALREADY-ACTIVE project
// to be moved to another accountable person. It is deliberately a SEPARATE,
// explicit operation from the Phase 2 activation-time assignment:
//
//   - It applies ONLY to eligible (active/executing) projects. Planning-stage
//     driver assignment remains a Phase 2 concern (roadmap §5).
//   - A reassignment REASON is MANDATORY (roadmap §9) — blank is rejected.
//   - If the selected driver is EXACTLY the current driver, it is a no-op that
//     writes NO history and returns changed=false (roadmap §20).
//   - It reuses the SAME persistence (projects.project_driver_*), the SAME
//     shared validation (validateDriverAssignment → validateRoleUserForCompany)
//     and the SAME history table + deterministic ordering (project_driver_
//     history, performed_at DESC, rowid DESC) as Phase 0. No second driver
//     system, no second history table, no UUID-based ordering (roadmap §3,
//     §10, §11).
//   - It does NOT touch project_team_mappings, activity ownership, the RFQ
//     intended driver, the RFQ owner, access_type or workflow templates. Those
//     invariants are enforced by simply not writing to them here, and are
//     covered by the Phase 3 regression tests.

/** The action recorded in history for an intentional post-activation change. */
export const REASSIGNMENT_ACTION: DriverAction = 'reassigned';

/** Project statuses in which a Project Driver reassignment is permitted. */
export const REASSIGNABLE_PROJECT_STATUSES = ['active'] as const;

export interface ReassignDriverInput {
  roleId: string;
  userId: string;
  /** The user performing the reassignment (recorded as changed_by / performed_by). */
  performedBy: string;
  /** MANDATORY human reason for the change (roadmap §9). */
  reason: string;
}

export interface ReassignDriverResult {
  /** True when the authoritative driver actually changed. */
  changed: boolean;
  /** The driver AFTER the operation (current driver when unchanged). */
  driver: ProjectDriver;
  /** The driver BEFORE the operation (for caller notifications / audit). */
  previous: ProjectDriver;
  /**
   * When changed=false because the requested driver already IS the current
   * driver, this is 'SAME_DRIVER'. Otherwise undefined.
   */
  noopReason?: 'SAME_DRIVER';
}

/**
 * Return whether a project status is eligible for a Phase 3 driver reassignment.
 * Uses the real project status model (active/executing) — does not invent a new
 * status (roadmap §5).
 */
export function isProjectStatusReassignable(status: string): boolean {
  return (REASSIGNABLE_PROJECT_STATUSES as readonly string[]).includes(status);
}

/**
 * Reassign the authoritative Project Driver of an ACTIVE project to a new
 * (role + user), with a MANDATORY reason and full audit — the Phase 3 operation.
 *
 * Ordering (roadmap §21): VALIDATE everything first (project eligibility,
 * mandatory reason, tenant isolation + role/user relationship) BEFORE any write;
 * then the driver column UPDATE and the history INSERT happen together via the
 * shared setProjectDriver path, so a failure of either leaves the project in its
 * previous state (the caller runs inside the app's manual-rollback boundary and
 * only sends notifications AFTER this resolves successfully).
 *
 * Throws DriverValidationError:
 *   - PROJECT_NOT_FOUND       — unknown/cross-tenant project
 *   - PROJECT_NOT_ELIGIBLE    — project is not active/executing
 *   - NO_EXISTING_DRIVER      — project has no authoritative driver to change
 *   - REASON_REQUIRED         — blank/whitespace reason
 *   - ROLE_x / USER_x / USER_ROLE_MISMATCH / MISSING_FIELDS — invalid new driver
 *
 * On the SAME-driver case returns { changed:false, noopReason:'SAME_DRIVER' }
 * WITHOUT writing history (roadmap §20).
 */
export async function reassignProjectDriver(
  db: D1Database,
  companyId: string,
  projectId: string,
  input: ReassignDriverInput,
): Promise<ReassignDriverResult> {
  // Basic field presence (mirrors the other write paths).
  if (!companyId || !projectId || !input?.roleId || !input?.userId || !input?.performedBy) {
    throw new DriverValidationError('MISSING_FIELDS', 'companyId, projectId, roleId, userId and performedBy are all required');
  }

  // Mandatory reason (roadmap §9) — reject blank/whitespace-only.
  const reason = (input.reason ?? '').trim();
  if (!reason) {
    throw new DriverValidationError('REASON_REQUIRED', 'A reason is required to reassign the Project Driver');
  }

  // Project must exist and belong to this company (blocks cross-tenant project).
  const project = await getProjectRow(db, companyId, projectId);
  if (!project) {
    throw new DriverValidationError('PROJECT_NOT_FOUND', `Project ${projectId} not found for company ${companyId}`);
  }

  // Eligibility: only active/executing projects (roadmap §5).
  if (!isProjectStatusReassignable(project.status)) {
    throw new DriverValidationError(
      'PROJECT_NOT_ELIGIBLE',
      `Project ${projectId} is '${project.status}'; driver reassignment is only available for active projects`,
    );
  }

  // There must be an existing authoritative driver to change (roadmap §23/§26
  // "active project already has a driver before reassignment").
  const previous = await getProjectDriver(db, companyId, projectId);
  if (!previous.is_assigned) {
    throw new DriverValidationError(
      'NO_EXISTING_DRIVER',
      `Project ${projectId} has no Project Driver to reassign`,
    );
  }

  // Validate the NEW driver (tenant isolation + role/user relationship). Reuses
  // the shared Phase 0 validation — no duplicated logic (roadmap §8).
  const { roleName, userName } = await validateDriverAssignment(
    db, companyId, projectId, input.roleId, input.userId,
  );

  // Same-driver no-op (roadmap §20): identical role AND user → no history, no
  // change, no notification. Compared AFTER validation so an invalid same-user
  // request still surfaces the validation error rather than silently succeeding.
  if (previous.role_id === input.roleId && previous.user_id === input.userId) {
    return { changed: false, driver: previous, previous, noopReason: 'SAME_DRIVER' };
  }

  // Commit: update the driver columns and write ONE 'reassigned' history row
  // (previous → new, changed_by, changed_at, reason) via the shared path.
  await db.prepare(
    `UPDATE projects
        SET project_driver_role_id = ?, project_driver_user_id = ?,
            updated_by = ?, updated_at = ?
      WHERE id = ? AND company_id = ?`,
  ).bind(input.roleId, input.userId, input.performedBy, nowTs(), projectId, companyId).run();

  await insertHistory(
    db, companyId, projectId, REASSIGNMENT_ACTION,
    { roleId: previous.role_id, roleName: previous.role_name, userId: previous.user_id, userName: previous.user_name },
    { roleId: input.roleId, roleName, userId: input.userId, userName },
    input.performedBy, reason,
  );

  const driver = await getProjectDriver(db, companyId, projectId);
  return { changed: true, driver, previous };
}
