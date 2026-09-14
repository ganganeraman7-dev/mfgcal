/**
 * RFQ Intended Project Driver Service — Phase 1
 * =============================================
 *
 * Captures, on an RFQ, an OPTIONAL "intended Project Driver" — the person
 * Business Development EXPECTS to drive the eventual Project. This is a
 * SUGGESTION only and is explicitly NOT authoritative.
 *
 *     RFQ.intended_project_driver  →  suggestion only  →  Project.project_driver
 *                                                          (authoritative, Phase 0)
 *
 * The authoritative Project Driver continues to live on the PROJECT
 * (src/lib/project-driver-service.ts, migration 127). MfgCal is Project-First:
 * one Project may contain many RFQs, so different RFQs may name different
 * intended drivers and some may name none. This service NEVER writes to the
 * Project, NEVER copies intent onto the Project, and NEVER reconciles differing
 * RFQ intents — that is deferred to Phase 2 ("Start Project Execution").
 *
 * The intended driver is composed of a configurable Driver ROLE (from the
 * existing `company_roles` foundation, migration 121 — never a hardcoded title)
 * plus a Driver USER (the expected person). Both are nullable; the default state
 * is "Not Assigned".
 *
 * Tenant isolation + the role/user relationship are validated by REUSING the
 * Phase 0 `validateRoleUserForCompany` helper (no duplicated validation logic).
 * The only difference from Phase 0 is the parent-entity existence check: this
 * service verifies the RFQ (not a Project) belongs to the company.
 *
 * Every mutation is audited into `rfq_intended_driver_history` (migration 128) —
 * a SEPARATE, RFQ-scoped table so RFQ intent is never conflated with the
 * authoritative Project Driver history. It records WHO changed it, the PREVIOUS
 * and NEW intended driver, and WHEN.
 *
 * This service does NOT touch access_type / RBAC, workflow templates (RFQ or
 * Project), project_team_mappings, activity ownership, WON behavior, or Project
 * status. It is data attached to the RFQ.
 */

import {
  DriverValidationError,
  validateRoleUserForCompany,
  getUserDisplayName,
  type DriverAction,
} from './project-driver-service';

// ─── Types ──────────────────────────────────────────────────────────────────

/** The intended (suggested) driver on an RFQ (role + user), resolved with names. */
export interface RfqIntendedDriver {
  rfq_id: string;
  company_id: string;
  role_id: string | null;
  role_name: string | null;
  user_id: string | null;
  user_name: string | null;
  /** True when both role and user are set. */
  is_assigned: boolean;
}

export interface RfqIntendedDriverHistoryEntry {
  id: string;
  company_id: string;
  rfq_id: string;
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

export interface AssignRfqIntendedDriverInput {
  roleId: string;
  userId: string;
  /** The user performing the assignment (for audit). */
  performedBy: string;
  reason?: string | null;
}

// ─── Internal helpers ─────────────────────────────────────────────────────────

function nowTs(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

interface RfqRow {
  id: string;
  company_id: string;
  intended_project_driver_role_id: string | null;
  intended_project_driver_user_id: string | null;
}

/** Fetch a company-scoped RFQ row (intended-driver columns only). */
async function getRfqRow(
  db: D1Database, companyId: string, rfqId: string,
): Promise<RfqRow | null> {
  return db.prepare(
    `SELECT id, company_id,
            intended_project_driver_role_id, intended_project_driver_user_id
       FROM rfqs
      WHERE id = ? AND company_id = ?`,
  ).bind(rfqId, companyId).first<RfqRow>();
}

async function getRoleName(db: D1Database, roleId: string): Promise<string | null> {
  const row = await db.prepare(
    `SELECT name FROM company_roles WHERE id = ?`,
  ).bind(roleId).first<{ name: string }>();
  return row?.name ?? null;
}

async function getUserName(db: D1Database, userId: string): Promise<string | null> {
  // Portable across the production (`name`) and legacy (`first_name`/`last_name`)
  // users schemas — see project-driver-service.getUserDisplayName.
  return getUserDisplayName(db, userId);
}

// ─── History ──────────────────────────────────────────────────────────────────

async function insertHistory(
  db: D1Database,
  companyId: string,
  rfqId: string,
  action: DriverAction,
  from: { roleId: string | null; roleName: string | null; userId: string | null; userName: string | null },
  to: { roleId: string | null; roleName: string | null; userId: string | null; userName: string | null },
  performedBy: string,
  reason: string | null,
): Promise<void> {
  await db.prepare(
    `INSERT INTO rfq_intended_driver_history
       (id, company_id, rfq_id, action,
        from_role_id, from_role_name, from_user_id, from_user_name,
        to_role_id, to_role_name, to_user_id, to_user_name,
        reason, performed_by, performed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(
    crypto.randomUUID(), companyId, rfqId, action,
    from.roleId, from.roleName, from.userId, from.userName,
    to.roleId, to.roleName, to.userId, to.userName,
    reason ?? null, performedBy, nowTs(),
  ).run();
}

/**
 * Return the full intended-driver change history for an RFQ (newest first),
 * company-scoped. Preserves every transition (assigned → reassigned → …→
 * unassigned) so prior intent is never lost.
 */
export async function getRfqIntendedDriverHistory(
  db: D1Database, companyId: string, rfqId: string,
): Promise<RfqIntendedDriverHistoryEntry[]> {
  const { results } = await db.prepare(
    `SELECT id, company_id, rfq_id, action,
            from_role_id, from_role_name, from_user_id, from_user_name,
            to_role_id, to_role_name, to_user_id, to_user_name,
            reason, performed_by, performed_at
       FROM rfq_intended_driver_history
      WHERE company_id = ? AND rfq_id = ?
      ORDER BY performed_at DESC, rowid DESC`,
  ).bind(companyId, rfqId).all<RfqIntendedDriverHistoryEntry>();
  return results || [];
}

// ─── Read ─────────────────────────────────────────────────────────────────────

/**
 * Get the current INTENDED (suggested) Project Driver on an RFQ (role + user,
 * resolved with display names). Returns an unassigned driver (nulls,
 * is_assigned=false) for RFQs that name no intended driver (the default). Throws
 * DriverValidationError('RFQ_NOT_FOUND') if the RFQ is not in the company
 * (cross-tenant reads are blocked).
 */
export async function getRfqIntendedDriver(
  db: D1Database, companyId: string, rfqId: string,
): Promise<RfqIntendedDriver> {
  const rfq = await getRfqRow(db, companyId, rfqId);
  if (!rfq) {
    throw new DriverValidationError('RFQ_NOT_FOUND', `RFQ ${rfqId} not found for company ${companyId}`);
  }

  let roleName: string | null = null;
  let userName: string | null = null;
  if (rfq.intended_project_driver_role_id) {
    roleName = await getRoleName(db, rfq.intended_project_driver_role_id);
  }
  if (rfq.intended_project_driver_user_id) {
    userName = await getUserName(db, rfq.intended_project_driver_user_id);
  }

  const isAssigned = !!(rfq.intended_project_driver_role_id && rfq.intended_project_driver_user_id);
  return {
    rfq_id: rfq.id,
    company_id: rfq.company_id,
    role_id: rfq.intended_project_driver_role_id,
    role_name: roleName,
    user_id: rfq.intended_project_driver_user_id,
    user_name: userName,
    is_assigned: isAssigned,
  };
}

// ─── Write ──────────────────────────────────────────────────────────────────

/**
 * Core setter: verifies the RFQ belongs to the company, reuses the Phase 0
 * role/user + tenant-isolation validation, updates the RFQ's intended-driver
 * columns and records a history row. Used by both assign and change; the
 * `action` is derived from prior state for accurate audit semantics.
 *
 * NOTE: this writes ONLY to the `rfqs` row + the RFQ history table. It never
 * touches the Project or the authoritative Project Driver.
 */
async function setRfqIntendedDriver(
  db: D1Database, companyId: string, rfqId: string, input: AssignRfqIntendedDriverInput,
): Promise<RfqIntendedDriver> {
  // RFQ must exist and belong to this company (blocks cross-tenant RFQ) BEFORE
  // any role/user validation, mirroring the Phase 0 project-first check.
  const rfq = await getRfqRow(db, companyId, rfqId);
  if (!rfq) {
    throw new DriverValidationError('RFQ_NOT_FOUND', `RFQ ${rfqId} not found for company ${companyId}`);
  }

  // Reuse the exact Phase 0 role/user + tenant-isolation validation.
  const { roleName, userName } = await validateRoleUserForCompany(
    db, companyId, input.roleId, input.userId,
  );

  // Capture previous state for history + action derivation.
  const before = await getRfqIntendedDriver(db, companyId, rfqId);
  const action: DriverAction = before.is_assigned ? 'reassigned' : 'assigned';

  await db.prepare(
    `UPDATE rfqs
        SET intended_project_driver_role_id = ?,
            intended_project_driver_user_id = ?,
            updated_at = ?
      WHERE id = ? AND company_id = ?`,
  ).bind(input.roleId, input.userId, nowTs(), rfqId, companyId).run();

  await insertHistory(
    db, companyId, rfqId, action,
    { roleId: before.role_id, roleName: before.role_name, userId: before.user_id, userName: before.user_name },
    { roleId: input.roleId, roleName, userId: input.userId, userName },
    input.performedBy, input.reason ?? null,
  );

  return getRfqIntendedDriver(db, companyId, rfqId);
}

/**
 * Assign an intended Project Driver (role + user) to an RFQ. Intended for the
 * first capture on an RFQ with no intended driver, but is idempotent-safe: if an
 * intended driver already exists this behaves like a change (history action =
 * 'reassigned').
 */
export async function assignRfqIntendedDriver(
  db: D1Database, companyId: string, rfqId: string, input: AssignRfqIntendedDriverInput,
): Promise<RfqIntendedDriver> {
  return setRfqIntendedDriver(db, companyId, rfqId, input);
}

/**
 * Change (reassign) the RFQ's intended Project Driver to a different role/user.
 * Same validation + audit path as assign; the history action is derived from
 * prior state.
 */
export async function changeRfqIntendedDriver(
  db: D1Database, companyId: string, rfqId: string, input: AssignRfqIntendedDriverInput,
): Promise<RfqIntendedDriver> {
  return setRfqIntendedDriver(db, companyId, rfqId, input);
}

/**
 * Remove the RFQ's intended Project Driver (set back to NULL / "Not Assigned")
 * with an audit record. No-op (no history) if the RFQ already has no intended
 * driver. Throws RFQ_NOT_FOUND for a cross-tenant/unknown RFQ.
 */
export async function removeRfqIntendedDriver(
  db: D1Database,
  companyId: string,
  rfqId: string,
  performedBy: string,
  reason?: string | null,
): Promise<RfqIntendedDriver> {
  const before = await getRfqIntendedDriver(db, companyId, rfqId);
  if (!before.role_id && !before.user_id) {
    // Already unassigned — nothing to change, no history noise.
    return before;
  }

  await db.prepare(
    `UPDATE rfqs
        SET intended_project_driver_role_id = NULL,
            intended_project_driver_user_id = NULL,
            updated_at = ?
      WHERE id = ? AND company_id = ?`,
  ).bind(nowTs(), rfqId, companyId).run();

  await insertHistory(
    db, companyId, rfqId, 'unassigned',
    { roleId: before.role_id, roleName: before.role_name, userId: before.user_id, userName: before.user_name },
    { roleId: null, roleName: null, userId: null, userName: null },
    performedBy, reason ?? null,
  );

  return getRfqIntendedDriver(db, companyId, rfqId);
}

export { DriverValidationError };
