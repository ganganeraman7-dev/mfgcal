/**
 * Project Driver Service — production users-schema portability regression
 * =======================================================================
 * Reproduces and locks the fix for the live error:
 *   "Failed to create project: D1_ERROR: no such column: first_name"
 *
 * The Phase 0 Project Driver service resolved a user's display name / active
 * flag with hard-coded `first_name`/`last_name`/`is_active` columns. Production
 * `users` uses `name` + `status`, so assigning a Project Lead at project creation
 * (assignProjectDriver → getUserRow) threw "no such column: first_name" and the
 * whole INSERT failed.
 *
 * These tests build a PRODUCTION-shaped users table (name + status, NO
 * first_name/last_name/is_active) with migrations 121 + 127 and drive the REAL
 * service to prove assignment, retrieval, and validation all work — while the
 * existing project-driver-foundation.test.ts continues to prove the LEGACY
 * (first_name/last_name/is_active) shape still works.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import {
  assignProjectDriver,
  getProjectDriver,
  validateRoleUserForCompany,
  getUserDisplayName,
  DriverValidationError,
} from '../src/lib/project-driver-service';
import { createCompanyRole, assignUserRole } from '../src/lib/role-model';

// ── D1 adapter over node:sqlite ──
class Stmt {
  constructor(private db: DatabaseSync, private sql: string, private binds: any[] = []) {}
  bind(...args: any[]) { return new Stmt(this.db, this.sql, args); }
  async first<T = any>(): Promise<T | null> { return (this.db.prepare(this.sql).get(...this.binds) as T) ?? null; }
  async all<T = any>(): Promise<{ results: T[] }> { return { results: this.db.prepare(this.sql).all(...this.binds) as T[] }; }
  async run() { const r = this.db.prepare(this.sql).run(...this.binds); return { success: true, meta: { changes: r.changes } } as any; }
}
class D1Adapter {
  constructor(public raw: DatabaseSync) {}
  prepare(sql: string) { return new Stmt(this.raw, sql); }
}

const COMP_A = 'comp-a', COMP_B = 'comp-b';
const U1 = 'u1', U2 = 'u2', UB = 'ub';
const PROJ = 'proj-1';

function buildProdSchema(raw: DatabaseSync) {
  raw.exec('PRAGMA foreign_keys = ON;');
  raw.exec(`CREATE TABLE companies (id TEXT PRIMARY KEY)`);
  // PRODUCTION-shaped users: name + status (NO first_name/last_name/is_active).
  raw.exec(`CREATE TABLE users (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL, name TEXT NOT NULL,
    email TEXT, access_type TEXT, status TEXT NOT NULL DEFAULT 'active'
  )`);
  raw.exec(`CREATE TABLE departments (id TEXT PRIMARY KEY, company_id TEXT, department_name TEXT, is_active INTEGER DEFAULT 1)`);
  raw.exec(`CREATE TABLE projects (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL, project_number TEXT NOT NULL,
    project_name TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'planning',
    created_by TEXT NOT NULL, updated_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(company_id, project_number)
  )`);
  raw.exec(readFileSync(new URL('../migrations/121_company_roles_foundation.sql', import.meta.url), 'utf8'));
  raw.exec(readFileSync(new URL('../migrations/127_project_driver_foundation.sql', import.meta.url), 'utf8'));

  raw.exec(`INSERT INTO companies (id) VALUES ('${COMP_A}'), ('${COMP_B}')`);
  raw.exec(`INSERT INTO users (id, company_id, name, email, status) VALUES
    ('${U1}','${COMP_A}','Rahul Sharma','rahul@x.com','active'),
    ('${U2}','${COMP_A}','Priya Rao','priya@x.com','active'),
    ('${UB}','${COMP_B}','Bianca Cross','bianca@x.com','active')`);
  raw.exec(`INSERT INTO projects (id, company_id, project_number, project_name, status, created_by, updated_by)
    VALUES ('${PROJ}','${COMP_A}','PRJ-1','Brake Housing','planning','${U1}','${U1}')`);
}

describe('Project Driver service — works on production users schema (name/status)', () => {
  let raw: DatabaseSync;
  let db: any;
  beforeEach(() => { raw = new DatabaseSync(':memory:'); buildProdSchema(raw); db = new D1Adapter(raw); });

  async function roleFor(userId: string, roleName = 'business_development') {
    const roleId = await createCompanyRole(db, COMP_A, { name: roleName, role_category: 'initiator', compat_access_type: null });
    await assignUserRole(db, COMP_A, userId, roleId, true);
    return roleId;
  }

  it('assignProjectDriver succeeds on a name/status users table (no "first_name" error)', async () => {
    const roleId = await roleFor(U1);
    // This is the exact call new.astro makes on project creation.
    await expect(assignProjectDriver(db, COMP_A, PROJ, {
      roleId, userId: U1, performedBy: U1, reason: 'Set as Project Lead during project creation',
    })).resolves.toBeTruthy();

    const driver = await getProjectDriver(db, COMP_A, PROJ);
    expect(driver.is_assigned).toBe(true);
    expect(driver.user_id).toBe(U1);
    expect(driver.user_name).toBe('Rahul Sharma'); // resolved from users.name
    expect(driver.role_id).toBe(roleId);
  });

  it('getUserDisplayName resolves via users.name on production schema', async () => {
    expect(await getUserDisplayName(db, U1)).toBe('Rahul Sharma');
    expect(await getUserDisplayName(db, U1, COMP_A)).toBe('Rahul Sharma');
  });

  it('validateRoleUserForCompany still enforces the user holds the role', async () => {
    const roleId = await roleFor(U1);
    // U2 does NOT hold the role → mismatch.
    await expect(validateRoleUserForCompany(db, COMP_A, roleId, U2))
      .rejects.toMatchObject({ code: 'USER_ROLE_MISMATCH' });
    // U1 holds it → resolves with the name.
    await expect(validateRoleUserForCompany(db, COMP_A, roleId, U1))
      .resolves.toMatchObject({ userName: 'Rahul Sharma' });
  });

  it('an inactive (status != active) user is rejected as USER_INACTIVE', async () => {
    const roleId = await roleFor(U1);
    raw.exec(`UPDATE users SET status = 'disabled' WHERE id = '${U1}'`);
    await expect(validateRoleUserForCompany(db, COMP_A, roleId, U1))
      .rejects.toMatchObject({ code: 'USER_INACTIVE' });
  });

  it('cross-company assignment is blocked (tenant isolation preserved)', async () => {
    const roleId = await roleFor(U1);
    // Try to assign company B's user under company A's project/role.
    await expect(assignProjectDriver(db, COMP_A, PROJ, {
      roleId, userId: UB, performedBy: U1,
    })).rejects.toBeInstanceOf(DriverValidationError);
  });
});
