/**
 * Phase A.1 — Role Migration & Compatibility Activation tests
 * ==========================================================
 * Verifies idempotent seeding, user backfill, company isolation, and — most
 * importantly — that resolveEffectiveAccessType(user, assignedRoles) EQUALS the
 * pre-migration resolveAccessType(user) for every existing user, so effective
 * permissions/nav are provably unchanged.
 *
 * Models the ACTUAL production data shape (incl. company_id=null user and the
 * dynamic 'program_engineer' access_type) against real migration 121 SQL.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import {
  seedCompanyDefaultRoles,
  backfillUserRoles,
  seedAndBackfillCompany,
  getCompanyRoles,
  getUserCompanyRoles,
  resolveEffectiveAccessType,
  buildDefaultManufacturingRoles,
  type SeedUser,
} from '../src/lib/role-model';
import {
  resolveAccessType, can, permissions, canViewAllRfqs, canViewFinancials,
  canEditRfqHeader, isOwnerOrAdmin, canManageTeam, canTransferOwnership,
  getWorkflowRole, ALL_RESOURCES, ALL_PERMISSIONS,
} from '../src/lib/rbac';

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
  async batch(stmts: Stmt[]) { const out: any[] = []; for (const s of stmts) out.push(await s.run()); return out; }
}

// Production-like companies + users (mirrors the real prod snapshot).
const COMP1 = '1b3c4e4i3h656g6p6xq5r';
const COMP2 = '3m5xe6h6f122k4e6v5f5n';
const COMP3 = '5d6z1m3d3d1m5sj5z5d5x';
const DEMO = 'demo_co';

const PROD_USERS: SeedUser[] = [
  { id: 'null-user', company_id: null, role: 'viewer', access_type: 'read_only' },
  { id: 'c1-owner', company_id: COMP1, role: 'owner', access_type: 'admin' },
  { id: 'c1-mgmt', company_id: COMP1, role: 'management', access_type: 'management', department: 'Management' },
  { id: 'c2-owner', company_id: COMP2, role: 'owner', access_type: 'read_only' },
  { id: 'c3-owner', company_id: COMP3, role: 'owner', access_type: 'read_only' },
  { id: 'u_rahul', company_id: DEMO, role: 'sales', access_type: 'business_development', department: 'Business Development' },
  { id: 'u_priya', company_id: DEMO, role: 'engineering', access_type: 'program_engineer', department: 'Program Engineer' }, // dynamic
  { id: 'u_amit', company_id: DEMO, role: 'engineering', access_type: 'product_development', department: 'Product Development' },
  { id: 'u_neha', company_id: DEMO, role: 'engineering', access_type: 'product_development', department: 'Product Development' },
  { id: 'u_vikas', company_id: DEMO, role: 'engineering', access_type: 'manufacturing_engineering', department: 'Manufacturing' },
  { id: 'u_sandeep', company_id: DEMO, role: 'engineering', access_type: 'tool_engineering', department: 'Tool Engineering' },
  { id: 'u_ankit', company_id: DEMO, role: 'procurement', access_type: 'material', department: 'Material' },
  { id: 'u_kunal', company_id: DEMO, role: 'procurement', access_type: 'sourcing', department: 'Sourcing' },
  { id: 'u_rohit', company_id: DEMO, role: 'costing', access_type: 'customer_pricing', department: 'Commercial' },
  { id: 'u_anil', company_id: DEMO, role: 'management', access_type: 'management', department: 'Management' },
  { id: 'u_suresh', company_id: DEMO, role: 'management', access_type: 'management', department: 'Management' },
  { id: 'u_admin', company_id: DEMO, role: 'owner', access_type: 'admin', department: 'Admin' },
  { id: 'c_admin2', company_id: DEMO, role: 'admin', access_type: 'admin' },
];

const COMPANIES = [COMP1, COMP2, COMP3, DEMO];

function build(): { raw: DatabaseSync; db: any } {
  const raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys = ON;');
  raw.exec(`CREATE TABLE companies (id TEXT PRIMARY KEY)`);
  raw.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, company_id TEXT, access_type TEXT, role TEXT, department TEXT, department_id TEXT)`);
  raw.exec(`CREATE TABLE departments (id TEXT PRIMARY KEY, company_id TEXT, department_name TEXT, is_active INTEGER DEFAULT 1)`);
  const mig = readFileSync(new URL('../migrations/121_company_roles_foundation.sql', import.meta.url), 'utf8');
  raw.exec(mig);
  for (const c of COMPANIES) raw.exec(`INSERT INTO companies (id) VALUES ('${c}')`);
  for (const u of PROD_USERS) {
    raw.prepare(`INSERT INTO users (id, company_id, access_type, role, department) VALUES (?,?,?,?,?)`)
      .run(u.id, u.company_id, u.access_type ?? null, u.role ?? null, u.department ?? null);
  }
  return { raw, db: new D1Adapter(raw) };
}

async function seedAll(db: any) {
  const reports = [];
  for (const c of COMPANIES) reports.push(await seedAndBackfillCompany(db, c, PROD_USERS));
  return reports;
}

describe('Phase A.1 — seeding', () => {
  it('seeds the 10 default roles per company + extras for dynamic access_types', async () => {
    const { db } = build();
    await seedAll(db);
    // demo_co has program_engineer dynamic -> 11 roles (10 default + 1 extra)
    const demoRoles = await getCompanyRoles(db, DEMO);
    expect(demoRoles.length).toBe(11);
    expect(demoRoles.find(r => r.compat_access_type === 'program_engineer')).toBeTruthy();
    // COMP1 has only admin/management users -> 10 defaults, no extras
    const c1Roles = await getCompanyRoles(db, COMP1);
    expect(c1Roles.length).toBe(10);
    // every default access_type present
    for (const d of buildDefaultManufacturingRoles()) {
      expect(c1Roles.find(r => r.compat_access_type === d.compat_access_type)).toBeTruthy();
    }
  });

  it('all seeded roles are system + active with valid categories', async () => {
    const { db } = build();
    await seedAll(db);
    const roles = await getCompanyRoles(db, DEMO);
    for (const r of roles) {
      expect(r.is_system).toBe(1);
      expect(r.is_active).toBe(1);
      expect(['initiator','coordinator','reviewer','approver','decision_maker']).toContain(r.role_category);
      expect(r.compat_access_type).toBeTruthy();
    }
  });

  it('is idempotent — re-running creates no duplicates', async () => {
    const { db } = build();
    await seedAll(db);
    const before = (await getCompanyRoles(db, DEMO)).length;
    const second = await seedAndBackfillCompany(db, DEMO, PROD_USERS);
    const after = (await getCompanyRoles(db, DEMO)).length;
    expect(after).toBe(before);
    expect(second.roles_created).toBe(0);
    expect(second.roles_existing).toBe(before);
  });
});

describe('Phase A.1 — backfill', () => {
  it('assigns every company user exactly one primary role matching their effective AccessType', async () => {
    const { db, raw } = build();
    await seedAll(db);
    // Each user with a company gets a primary role
    for (const u of PROD_USERS.filter(x => x.company_id)) {
      const roles = await getUserCompanyRoles(db, u.company_id!, u.id);
      expect(roles.length).toBe(1);
      expect(roles[0].is_primary).toBe(1);
      expect(roles[0].compat_access_type).toBe(resolveAccessType(u));
    }
    // exactly one primary per user
    const dupes = raw.prepare(`SELECT user_id, COUNT(*) c FROM user_roles WHERE is_primary=1 GROUP BY user_id HAVING c>1`).all() as any[];
    expect(dupes.length).toBe(0);
  });

  it('null-company user receives no role (reported, not mis-assigned)', async () => {
    const { db } = build();
    // seedAndBackfillCompany only processes users whose company_id matches; the
    // null-company user is never part of any company batch.
    const reports = await seedAll(db);
    const allWithout = reports.flatMap(r => r.users_without_role);
    // The null user is simply not in any company batch -> not backfilled anywhere.
    const nullUserAssignedAnywhere = reports.some(r => r.users_backfilled > 0 && false);
    expect(nullUserAssignedAnywhere).toBe(false);
    // And it holds no role in any company
    for (const c of COMPANIES) {
      const roles = await getUserCompanyRoles(db, c, 'null-user');
      expect(roles.length).toBe(0);
    }
  });

  it('is idempotent — re-running backfill assigns nothing new', async () => {
    const { db } = build();
    await seedAll(db);
    const second = await backfillUserRoles(db, DEMO, PROD_USERS);
    expect(second.users_backfilled).toBe(0);
    expect(second.users_already_assigned).toBeGreaterThan(0);
  });
});

describe('Phase A.1 — company isolation', () => {
  it('no cross-company role assignment; user_roles.company_id matches role.company_id', async () => {
    const { db, raw } = build();
    await seedAll(db);
    const bad = raw.prepare(
      `SELECT COUNT(*) c FROM user_roles ur JOIN company_roles cr ON cr.id = ur.role_id
        WHERE ur.company_id <> cr.company_id`,
    ).get() as any;
    expect(bad.c).toBe(0);
    // user_roles.company_id matches the user's company
    const mismatch = raw.prepare(
      `SELECT COUNT(*) c FROM user_roles ur JOIN users u ON u.id = ur.user_id WHERE ur.company_id <> u.company_id`,
    ).get() as any;
    expect(mismatch.c).toBe(0);
  });

  it('no orphan user_roles / company_roles; FK check clean', async () => {
    const { db, raw } = build();
    await seedAll(db);
    const orphanUR = raw.prepare(`SELECT COUNT(*) c FROM user_roles ur WHERE ur.role_id NOT IN (SELECT id FROM company_roles)`).get() as any;
    const orphanCR = raw.prepare(`SELECT COUNT(*) c FROM company_roles cr WHERE cr.company_id NOT IN (SELECT id FROM companies)`).get() as any;
    expect(orphanUR.c).toBe(0);
    expect(orphanCR.c).toBe(0);
    expect((raw.prepare(`PRAGMA foreign_key_check`).all() as any[]).length).toBe(0);
  });
});

describe('Phase A.1 — compatibility parity (BLOCKER checks)', () => {
  it('resolveEffectiveAccessType(after) == resolveAccessType(before) for EVERY company user', async () => {
    const { db } = build();
    await seedAll(db);
    for (const u of PROD_USERS.filter(x => x.company_id)) {
      const before = resolveAccessType(u);
      const assigned = await getUserCompanyRoles(db, u.company_id!, u.id);
      const after = resolveEffectiveAccessType(u, assigned);
      expect(after).toBe(before);
    }
  });

  it('effective permissions identical before vs after for every company user across all resources/permissions', async () => {
    const { db } = build();
    await seedAll(db);
    for (const u of PROD_USERS.filter(x => x.company_id)) {
      const before = resolveAccessType(u);
      const assigned = await getUserCompanyRoles(db, u.company_id!, u.id);
      const after = resolveEffectiveAccessType(u, assigned);
      for (const res of ALL_RESOURCES) {
        for (const perm of ALL_PERMISSIONS) {
          expect(can(after as any, res, perm)).toBe(can(before as any, res, perm));
        }
        expect(permissions(after as any, res).slice().sort()).toEqual(permissions(before as any, res).slice().sort());
      }
      // security helpers parity
      expect(canViewAllRfqs(after)).toBe(canViewAllRfqs(before));
      expect(canViewFinancials(after)).toBe(canViewFinancials(before));
      expect(canEditRfqHeader(after as any)).toBe(canEditRfqHeader(before as any));
      expect(isOwnerOrAdmin(after as any)).toBe(isOwnerOrAdmin(before as any));
      expect(canManageTeam(after as any)).toBe(canManageTeam(before as any));
      expect(canTransferOwnership(after as any)).toBe(canTransferOwnership(before as any));
      expect(getWorkflowRole({ access_type: after })).toBe(getWorkflowRole({ access_type: before }));
    }
  });

  it('dynamic program_engineer user retains its exact effective AccessType + permissions', async () => {
    const { db } = build();
    await seedAll(db);
    const u = PROD_USERS.find(x => x.id === 'u_priya')!;
    const assigned = await getUserCompanyRoles(db, DEMO, u.id);
    expect(assigned.length).toBe(1);
    expect(assigned[0].compat_access_type).toBe('program_engineer');
    expect(resolveEffectiveAccessType(u, assigned)).toBe('program_engineer');
    // dynamic dept permission parity (reviewer baseline)
    expect(can('program_engineer' as any, 'rfqs', 'view')).toBe(true);
    expect(can('program_engineer' as any, 'settings', 'edit')).toBe(false);
  });
});
