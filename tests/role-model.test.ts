/**
 * Company Role Model — Phase A foundation tests
 * =============================================
 * Verifies:
 *   - migration 121 applies and creates company_roles + user_roles correctly
 *   - AccessType → role_category mapping (all 10 + dynamic fallback)
 *   - compatibility resolution (company_roles → effective AccessType) preserves
 *     existing behavior when no roles are assigned
 *   - company-scoped DB helpers enforce cross-company isolation
 *   - default manufacturing role builder anchors every AccessType
 *
 * Uses a real node:sqlite DB (D1 adapter) so migration 121 SQL is executed for real.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import {
  ROLE_CATEGORIES,
  isRoleCategory,
  accessTypeToRoleCategory,
  ACCESS_TYPE_TO_ROLE_CATEGORY,
  resolveEffectiveAccessType,
  getCompanyRoles,
  getUserCompanyRoles,
  createCompanyRole,
  assignUserRole,
  buildDefaultManufacturingRoles,
  type RoleCategory,
} from '../src/lib/role-model';
import { ACCESS_TYPES, resolveAccessType, can } from '../src/lib/rbac';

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
  async batch(stmts: Stmt[]) { const out: any[] = []; for (const s of stmts) out.push(await s.run()); return out; }
}

const COMP_A = 'company-a', COMP_B = 'company-b';
const USER_A = 'user-a', USER_B = 'user-b';

function buildSchema(raw: DatabaseSync) {
  raw.exec('PRAGMA foreign_keys = ON;');
  raw.exec(`CREATE TABLE companies (id TEXT PRIMARY KEY)`);
  raw.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, company_id TEXT, access_type TEXT)`);
  raw.exec(`CREATE TABLE departments (id TEXT PRIMARY KEY, company_id TEXT, department_name TEXT)`);
  // Apply migration 121 verbatim.
  const mig = readFileSync(new URL('../migrations/121_company_roles_foundation.sql', import.meta.url), 'utf8');
  raw.exec(mig);
  raw.exec(`INSERT INTO companies (id) VALUES ('${COMP_A}'), ('${COMP_B}')`);
  raw.exec(`INSERT INTO users (id, company_id, access_type) VALUES ('${USER_A}','${COMP_A}','read_only'), ('${USER_B}','${COMP_B}','read_only')`);
  raw.exec(`INSERT INTO departments (id, company_id, department_name) VALUES ('dept-a','${COMP_A}','Quality')`);
}

// ─── 1. Migration / schema ──────────────────────────────────────────────────
describe('role-model — migration 121 schema', () => {
  it('creates company_roles and user_roles tables', () => {
    const raw = new DatabaseSync(':memory:'); buildSchema(raw);
    const tables = raw.prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name IN ('company_roles','user_roles') ORDER BY name`).all() as any[];
    expect(tables.map(t => t.name)).toEqual(['company_roles','user_roles']);
    raw.close();
  });

  it('company_roles enforces role_category CHECK constraint', () => {
    const raw = new DatabaseSync(':memory:'); buildSchema(raw);
    expect(() => raw.exec(`INSERT INTO company_roles (id, company_id, name, role_category) VALUES ('r1','${COMP_A}','Bad','not_a_category')`)).toThrow();
    raw.close();
  });

  it('company_roles enforces UNIQUE(company_id, name) but allows same name across companies', () => {
    const raw = new DatabaseSync(':memory:'); buildSchema(raw);
    raw.exec(`INSERT INTO company_roles (id, company_id, name, role_category) VALUES ('r1','${COMP_A}','Reviewer','reviewer')`);
    // duplicate within same company -> fails
    expect(() => raw.exec(`INSERT INTO company_roles (id, company_id, name, role_category) VALUES ('r2','${COMP_A}','Reviewer','reviewer')`)).toThrow();
    // same name, different company -> ok
    expect(() => raw.exec(`INSERT INTO company_roles (id, company_id, name, role_category) VALUES ('r3','${COMP_B}','Reviewer','reviewer')`)).not.toThrow();
    raw.close();
  });

  it('user_roles FK cascades on company_role delete; UNIQUE(user_id, role_id)', () => {
    const raw = new DatabaseSync(':memory:'); buildSchema(raw);
    raw.exec(`INSERT INTO company_roles (id, company_id, name, role_category) VALUES ('r1','${COMP_A}','Reviewer','reviewer')`);
    raw.exec(`INSERT INTO user_roles (id, company_id, user_id, role_id, is_primary) VALUES ('ur1','${COMP_A}','${USER_A}','r1',1)`);
    // duplicate assignment fails
    expect(() => raw.exec(`INSERT INTO user_roles (id, company_id, user_id, role_id) VALUES ('ur2','${COMP_A}','${USER_A}','r1')`)).toThrow();
    // deleting role cascades to user_roles
    raw.exec(`DELETE FROM company_roles WHERE id='r1'`);
    const rows = raw.prepare(`SELECT COUNT(*) c FROM user_roles`).get() as any;
    expect(rows.c).toBe(0);
    raw.close();
  });
});

// ─── 2. Category mapping ────────────────────────────────────────────────────
describe('role-model — AccessType → role_category', () => {
  it('has exactly 5 categories', () => {
    expect(ROLE_CATEGORIES).toEqual(['initiator','coordinator','reviewer','approver','decision_maker']);
  });
  it('maps every AccessType to a valid category', () => {
    for (const at of ACCESS_TYPES) {
      const cat = ACCESS_TYPE_TO_ROLE_CATEGORY[at];
      expect(isRoleCategory(cat)).toBe(true);
    }
  });
  it('mapping matches the documented workflow semantics', () => {
    expect(accessTypeToRoleCategory('business_development')).toBe('initiator');
    expect(accessTypeToRoleCategory('product_development')).toBe('coordinator');
    expect(accessTypeToRoleCategory('admin')).toBe('coordinator');
    expect(accessTypeToRoleCategory('management')).toBe('approver');
    for (const r of ['manufacturing_engineering','tool_engineering','material','sourcing','customer_pricing','read_only']) {
      expect(accessTypeToRoleCategory(r)).toBe('reviewer');
    }
  });
  it('dynamic department + null default to reviewer', () => {
    expect(accessTypeToRoleCategory('quality')).toBe('reviewer');
    expect(accessTypeToRoleCategory('compound_development')).toBe('reviewer');
    expect(accessTypeToRoleCategory(null)).toBe('reviewer');
    expect(accessTypeToRoleCategory(undefined)).toBe('reviewer');
  });
});

// ─── 3. Compatibility resolution preserves existing behavior ─────────────────
describe('role-model — resolveEffectiveAccessType (compat)', () => {
  it('with NO company_roles, equals resolveAccessType (unchanged behavior)', () => {
    const users = [
      { access_type: 'admin' },
      { access_type: 'management' },
      { access_type: 'manufacturing_engineering' },
      { access_type: 'costing' }, // normalized to customer_pricing by resolveAccessType
      { role: 'sales' },
      { role: 'engineering', department: 'Tooling' },
      {},
    ];
    for (const u of users) {
      expect(resolveEffectiveAccessType(u, [])).toBe(resolveAccessType(u));
    }
  });

  it('with a company_role carrying compat_access_type, resolves to that AccessType', () => {
    const user = { access_type: 'read_only' };
    const eff = resolveEffectiveAccessType(user, [{ compat_access_type: 'management', is_primary: 1 }]);
    expect(eff).toBe('management');
    // and existing can() enforcement applies unchanged to the resolved type
    expect(can(eff as any, 'rfqs', 'approve')).toBe(true);
  });

  it('prefers the primary role among multiple', () => {
    const eff = resolveEffectiveAccessType({ access_type: 'read_only' }, [
      { compat_access_type: 'manufacturing_engineering', is_primary: 0 },
      { compat_access_type: 'management', is_primary: 1 },
    ]);
    expect(eff).toBe('management');
  });

  it('roles without compat_access_type fall back to resolveAccessType', () => {
    const user = { access_type: 'customer_pricing' };
    expect(resolveEffectiveAccessType(user, [{ compat_access_type: null }])).toBe('customer_pricing');
  });
});

// ─── 4. DB helpers + cross-company isolation ─────────────────────────────────
describe('role-model — DB helpers & isolation', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw); });

  it('createCompanyRole + getCompanyRoles are company-scoped', async () => {
    await createCompanyRole(db, COMP_A, { name: 'Pricing Reviewer', role_category: 'reviewer', compat_access_type: 'customer_pricing', department_id: 'dept-a' });
    await createCompanyRole(db, COMP_B, { name: 'Approver', role_category: 'approver', compat_access_type: 'management' });
    const aRoles = await getCompanyRoles(db, COMP_A);
    const bRoles = await getCompanyRoles(db, COMP_B);
    expect(aRoles.map(r => r.name)).toEqual(['Pricing Reviewer']);
    expect(bRoles.map(r => r.name)).toEqual(['Approver']);
    // Company A cannot see Company B's role
    expect(aRoles.find(r => r.name === 'Approver')).toBeUndefined();
  });

  it('assignUserRole + getUserCompanyRoles are company-scoped and isolate across companies', async () => {
    const roleAId = await createCompanyRole(db, COMP_A, { name: 'Coordinator', role_category: 'coordinator', compat_access_type: 'product_development' });
    await assignUserRole(db, COMP_A, USER_A, roleAId, true);
    const aUserRoles = await getUserCompanyRoles(db, COMP_A, USER_A);
    expect(aUserRoles.length).toBe(1);
    expect(aUserRoles[0].compat_access_type).toBe('product_development');
    expect(aUserRoles[0].is_primary).toBe(1);
    // Querying the same user under Company B returns nothing (isolation)
    const crossCompany = await getUserCompanyRoles(db, COMP_B, USER_A);
    expect(crossCompany.length).toBe(0);
  });

  it('effective AccessType from assigned roles drives existing can() correctly', async () => {
    const roleId = await createCompanyRole(db, COMP_A, { name: 'Mgmt', role_category: 'approver', compat_access_type: 'management' });
    await assignUserRole(db, COMP_A, USER_A, roleId, true);
    const roles = await getUserCompanyRoles(db, COMP_A, USER_A);
    const eff = resolveEffectiveAccessType({ access_type: 'read_only' }, roles);
    expect(eff).toBe('management');
    expect(can(eff as any, 'rfqs', 'view_all')).toBe(true);   // management can
    expect(can(eff as any, 'settings', 'edit')).toBe(false);  // management cannot
  });

  it('createCompanyRole rejects invalid category', async () => {
    await expect(createCompanyRole(db, COMP_A, { name: 'X', role_category: 'nope' as RoleCategory })).rejects.toThrow();
  });
});

// ─── 5. Default manufacturing role builder ───────────────────────────────────
describe('role-model — default manufacturing roles', () => {
  it('anchors every AccessType with a matching category', () => {
    const roles = buildDefaultManufacturingRoles();
    expect(roles.length).toBe(ACCESS_TYPES.length);
    for (const r of roles) {
      expect(ACCESS_TYPES).toContain(r.compat_access_type);
      expect(r.role_category).toBe(ACCESS_TYPE_TO_ROLE_CATEGORY[r.compat_access_type]);
      expect(r.is_system).toBe(true);
    }
  });
});
