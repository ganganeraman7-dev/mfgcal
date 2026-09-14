/**
 * Project Lead — Role → Person Dependency Regression Tests
 * ========================================================
 *
 * Root-cause fix verification for: "New Project → Step 2 → Project Lead: a role
 * (e.g. business_development) can be selected but the Person dropdown stays only
 * 'Not Assigned'."
 *
 * ROOT CAUSE: the server-side `leadPeople` query in new.astro (and the mirrored
 * `driverPeople` query in projects/[id]/index.astro) selected non-existent user
 * columns — `u.first_name`, `u.last_name`, `u.is_active`. The authoritative
 * runtime `users` table uses `name` + `status` (see auth.ts, full-seed.ts,
 * project-team.ts). The bad columns made the query throw at runtime, the catch
 * swallowed it, and `leadPeople` was always []. Additionally the client filter
 * had an invented `role_id=''` "no role" fallback and a "show all users" branch
 * that violated the strict role→person requirement.
 *
 * These tests:
 *   1. Run the ACTUAL SQL extracted from new.astro / [id]/index.astro against a
 *      real node:sqlite DB shaped like PRODUCTION (users.name / users.status)
 *      with migrations 121 (company_roles + user_roles) applied — proving the
 *      queries no longer throw and enforce every eligibility rule.
 *   2. Statically assert the source files use the correct columns/behavior and
 *      preserve architectural independence (Project Lead ≠ Department Owner ≠
 *      Activity Owner; no project_team_mappings / access_type changes).
 *
 * The queries are extracted from source (not copy-pasted) so the tests cannot
 * silently drift from the shipped code.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import * as fs from 'fs';
import * as path from 'path';

// ── D1 adapter over node:sqlite (same shape as project-driver-foundation.test.ts) ──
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

const NEW_ASTRO = path.join(__dirname, '../src/pages/workspace/projects/new.astro');
const DETAIL_ASTRO = path.join(__dirname, '../src/pages/workspace/projects/[id]/index.astro');
const newSource = fs.readFileSync(NEW_ASTRO, 'utf-8');
const detailSource = fs.readFileSync(DETAIL_ASTRO, 'utf-8');

/**
 * Extract a backtick-delimited SQL string that contains a marker substring, from
 * a source file. Guarantees the test runs the EXACT query shipped in the file.
 */
function extractSql(source: string, marker: string): string {
  const idx = source.indexOf(marker);
  if (idx < 0) throw new Error(`marker not found: ${marker}`);
  const open = source.lastIndexOf('`', idx);
  const close = source.indexOf('`', idx);
  if (open < 0 || close < 0) throw new Error(`no backtick SQL around marker: ${marker}`);
  return source.slice(open + 1, close);
}

// The person-eligibility query (identical shape in both files). Extract from the
// canonical marker line that only the fixed query contains.
const LEAD_PEOPLE_SQL = extractSql(newSource, 'JOIN company_roles cr ON cr.id = ur.role_id');
const DRIVER_PEOPLE_SQL = extractSql(detailSource, 'JOIN company_roles cr ON cr.id = ur.role_id');

const COMP_A = 'company-a';
const COMP_B = 'company-b';

function buildSchema(raw: DatabaseSync) {
  raw.exec('PRAGMA foreign_keys = ON;');
  raw.exec(`CREATE TABLE companies (id TEXT PRIMARY KEY)`);
  raw.exec(`CREATE TABLE departments (id TEXT PRIMARY KEY, company_id TEXT, department_name TEXT, is_active INTEGER DEFAULT 1)`);
  // PRODUCTION-shaped users: name + status (NOT first_name/last_name/is_active).
  raw.exec(`CREATE TABLE users (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    name TEXT NOT NULL,
    email TEXT,
    access_type TEXT,
    status TEXT NOT NULL DEFAULT 'active'
  )`);
  // Apply migration 121 verbatim (company_roles + user_roles).
  const mig121 = readFileSync(new URL('../migrations/121_company_roles_foundation.sql', import.meta.url), 'utf8');
  raw.exec(mig121);

  raw.exec(`INSERT INTO companies (id) VALUES ('${COMP_A}'), ('${COMP_B}')`);
}

function insUser(raw: DatabaseSync, id: string, company: string, name: string, status = 'active') {
  raw.exec(`INSERT INTO users (id, company_id, name, email, access_type, status)
            VALUES ('${id}','${company}','${name}','${id}@x.com','read_only','${status}')`);
}
function insRole(raw: DatabaseSync, id: string, company: string, name: string, active = 1, deptId: string | null = null) {
  const dept = deptId ? `'${deptId}'` : 'NULL';
  raw.exec(`INSERT INTO company_roles (id, company_id, name, role_category, is_active, department_id)
            VALUES ('${id}','${company}','${name}','coordinator',${active},${dept})`);
}
function assignRole(raw: DatabaseSync, id: string, company: string, userId: string, roleId: string) {
  raw.exec(`INSERT INTO user_roles (id, company_id, user_id, role_id, is_primary)
            VALUES ('${id}','${company}','${userId}','${roleId}',0)`);
}

/** Run the shipped person-eligibility SQL for a company and return rows. */
async function runLeadPeople(raw: DatabaseSync, company: string) {
  const db = new D1Adapter(raw);
  const res = await db.prepare(LEAD_PEOPLE_SQL).bind(company).all<any>();
  return res.results;
}

/** Client-side strict role→person filter (mirrors new.astro refilter()). */
function filterByRole(people: any[], roleId: string): any[] {
  if (!roleId) return []; // no role selected → no candidates (must pick a role)
  const seen = new Set<string>();
  return people
    .filter((p) => p.role_id === roleId)
    .filter((p) => (seen.has(p.user_id) ? false : (seen.add(p.user_id), true)));
}

// ─────────────────────────────────────────────────────────────────────────────
describe('Project Lead — server person-eligibility query (real production schema)', () => {
  let raw: DatabaseSync;
  beforeEach(() => { raw = new DatabaseSync(':memory:'); buildSchema(raw); });

  it('the fixed query executes without throwing on a name/status users table', async () => {
    insUser(raw, 'u1', COMP_A, 'Alice');
    insRole(raw, 'r1', COMP_A, 'business_development');
    assignRole(raw, 'ur1', COMP_A, 'u1', 'r1');
    await expect(runLeadPeople(raw, COMP_A)).resolves.toBeDefined();
  });

  it('role selected → eligible users (who hold that role) appear', async () => {
    insUser(raw, 'u1', COMP_A, 'Alice');
    insUser(raw, 'u2', COMP_A, 'Bob');
    insRole(raw, 'bd', COMP_A, 'business_development');
    assignRole(raw, 'a1', COMP_A, 'u1', 'bd');
    assignRole(raw, 'a2', COMP_A, 'u2', 'bd');
    const people = await runLeadPeople(raw, COMP_A);
    const eligible = filterByRole(people, 'bd');
    expect(eligible.map((p) => p.user_id).sort()).toEqual(['u1', 'u2']);
    expect(eligible.every((p) => p.user_name)).toBe(true); // names resolved via users.name
  });

  it('role changed → the eligible set refreshes to the new role holders', async () => {
    insUser(raw, 'u1', COMP_A, 'Alice');
    insUser(raw, 'u2', COMP_A, 'Bob');
    insRole(raw, 'bd', COMP_A, 'business_development');
    insRole(raw, 'pd', COMP_A, 'product_development');
    assignRole(raw, 'a1', COMP_A, 'u1', 'bd');
    assignRole(raw, 'a2', COMP_A, 'u2', 'pd');
    const people = await runLeadPeople(raw, COMP_A);
    expect(filterByRole(people, 'bd').map((p) => p.user_id)).toEqual(['u1']);
    expect(filterByRole(people, 'pd').map((p) => p.user_id)).toEqual(['u2']);
  });

  it('a user WITHOUT the role is excluded from that role', async () => {
    insUser(raw, 'u1', COMP_A, 'Alice');
    insUser(raw, 'u2', COMP_A, 'Bob'); // no role at all
    insRole(raw, 'bd', COMP_A, 'business_development');
    assignRole(raw, 'a1', COMP_A, 'u1', 'bd');
    const eligible = filterByRole(await runLeadPeople(raw, COMP_A), 'bd');
    expect(eligible.map((p) => p.user_id)).toEqual(['u1']);
  });

  it('an INACTIVE user (status != active) is excluded', async () => {
    insUser(raw, 'u1', COMP_A, 'Alice', 'active');
    insUser(raw, 'u2', COMP_A, 'Bob', 'disabled');
    insRole(raw, 'bd', COMP_A, 'business_development');
    assignRole(raw, 'a1', COMP_A, 'u1', 'bd');
    assignRole(raw, 'a2', COMP_A, 'u2', 'bd');
    const eligible = filterByRole(await runLeadPeople(raw, COMP_A), 'bd');
    expect(eligible.map((p) => p.user_id)).toEqual(['u1']);
  });

  it('an INACTIVE role (is_active = 0) yields no eligible users', async () => {
    insUser(raw, 'u1', COMP_A, 'Alice');
    insRole(raw, 'bd', COMP_A, 'business_development', 0); // inactive role
    assignRole(raw, 'a1', COMP_A, 'u1', 'bd');
    const people = await runLeadPeople(raw, COMP_A);
    expect(filterByRole(people, 'bd')).toEqual([]);
  });

  it('cross-company users are NEVER shown (tenant isolation)', async () => {
    // Same role NAME in both companies, distinct ids; company B user must not leak.
    insUser(raw, 'a1', COMP_A, 'Alice');
    insUser(raw, 'b1', COMP_B, 'Bianca');
    insRole(raw, 'bd_a', COMP_A, 'business_development');
    insRole(raw, 'bd_b', COMP_B, 'business_development');
    assignRole(raw, 'ua', COMP_A, 'a1', 'bd_a');
    assignRole(raw, 'ub', COMP_B, 'b1', 'bd_b');
    const peopleA = await runLeadPeople(raw, COMP_A);
    expect(peopleA.every((p) => p.user_id !== 'b1')).toBe(true);
    expect(filterByRole(peopleA, 'bd_a').map((p) => p.user_id)).toEqual(['a1']);
  });

  it('no eligible users → clear empty state (empty filtered list, Not Assigned still valid)', async () => {
    insUser(raw, 'u1', COMP_A, 'Alice');
    insRole(raw, 'bd', COMP_A, 'business_development');
    insRole(raw, 'qa', COMP_A, 'quality'); // role with NO holders
    assignRole(raw, 'a1', COMP_A, 'u1', 'bd');
    const people = await runLeadPeople(raw, COMP_A);
    expect(filterByRole(people, 'qa')).toEqual([]); // → "No users available for this role"
  });

  it('the detail-page driverPeople query is the SAME shape as new.astro leadPeople', () => {
    const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
    expect(norm(DRIVER_PEOPLE_SQL)).toBe(norm(LEAD_PEOPLE_SQL));
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('Project Lead — source correctness (no broken columns, no invented mappings)', () => {
  it('new.astro leadPeople query uses users.name (authoritative), not first_name/last_name', () => {
    expect(LEAD_PEOPLE_SQL).toContain('u.name AS user_name');
    expect(LEAD_PEOPLE_SQL).not.toContain('first_name');
    expect(LEAD_PEOPLE_SQL).not.toContain('last_name');
  });

  it('new.astro leadPeople query uses users.status, not the non-existent is_active', () => {
    expect(LEAD_PEOPLE_SQL).toContain("u.status");
    expect(LEAD_PEOPLE_SQL).not.toContain('u.is_active');
  });

  it('new.astro leadPeople INNER JOINs user_roles + company_roles (only real role-holders)', () => {
    expect(LEAD_PEOPLE_SQL).toContain('FROM user_roles ur');
    expect(LEAD_PEOPLE_SQL).toContain('JOIN users u ON u.id = ur.user_id');
    expect(LEAD_PEOPLE_SQL).toContain('JOIN company_roles cr ON cr.id = ur.role_id');
    expect(LEAD_PEOPLE_SQL).toContain('cr.is_active = 1');
  });

  it('detail-page driverPeople query no longer uses first_name/last_name/is_active', () => {
    expect(DRIVER_PEOPLE_SQL).not.toContain('first_name');
    expect(DRIVER_PEOPLE_SQL).not.toContain('last_name');
    expect(DRIVER_PEOPLE_SQL).not.toContain('u.is_active');
    expect(DRIVER_PEOPLE_SQL).toContain('u.name AS user_name');
  });

  it('client refilter() has NO invented "no role" (role_id=\'\') fallback and NO show-all branch', () => {
    // The old buggy code fell back to allPeople.filter(p => p.roleId === '') and
    // showed ALL people when no role was selected. Both are removed.
    expect(newSource).not.toContain("p.roleId === ''");
    expect(newSource).not.toContain('show ALL people');
  });

  it('client refilter() keeps "Not Assigned" as a valid optional state', () => {
    expect(newSource).toContain('<option value="">Not Assigned</option>');
  });

  it('client refilter() shows a clear empty state for a role with no holders', () => {
    expect(newSource).toContain('No users available for this role');
  });

  it('client refilter() requires a role first (no candidates when role unset)', () => {
    // When no role is selected the Person select is disabled with the "select a
    // role first" hint — it does not auto-populate every user.
    expect(newSource).toContain('Select a role first');
  });

  it('does NOT auto-select the current logged-in user as the Project Lead person', () => {
    // No assignment of user.id into the person select default anywhere.
    expect(newSource).not.toMatch(/project_lead_user_id[^]*selected=\{[^}]*user\.id/);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('Department Owner — Role column resolved from configurable company_roles (no hardcoding)', () => {
  let raw: DatabaseSync;
  beforeEach(() => { raw = new DatabaseSync(':memory:'); buildSchema(raw); });

  const DEPT_ROLES_SQL = extractSql(newSource, 'AND department_id IS NOT NULL');

  it('resolves department → role names via company_roles.department_id (dynamic)', async () => {
    raw.exec(`INSERT INTO departments (id, company_id, department_name, is_active) VALUES ('d1','${COMP_A}','Product Development',1)`);
    insRole(raw, 'r1', COMP_A, 'Product Development Reviewer', 1, 'd1');
    const db = new D1Adapter(raw);
    const res = await db.prepare(DEPT_ROLES_SQL).bind(COMP_A).all<any>();
    expect(res.results.map((r) => r.name)).toContain('Product Development Reviewer');
    expect(res.results[0].department_id).toBe('d1');
  });

  it('a department with no configured role resolves to none (no hardcoded fallback)', async () => {
    raw.exec(`INSERT INTO departments (id, company_id, department_name, is_active) VALUES ('d2','${COMP_A}','Quality',1)`);
    const db = new D1Adapter(raw);
    const res = await db.prepare(DEPT_ROLES_SQL).bind(COMP_A).all<any>();
    expect(res.results.length).toBe(0);
  });

  it('the Step 2 team table renders a Role column header', () => {
    expect(newSource).toContain('>Role<');
  });

  it('the Role column comes from company_roles, not from hardcoded department-as-role titles', () => {
    expect(newSource).toContain('rolesForDepartment');
    expect(newSource).toContain('company_roles');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('Architectural independence — Project Lead is separate from owners & does not mutate other systems', () => {
  it('Project Lead is committed via the Phase 0 Project Driver service (assignProjectDriver), not a new system', () => {
    expect(newSource).toContain('assignProjectDriver');
    expect(newSource).toContain('project-driver-service');
  });

  it('new.astro does NOT alter access_type, RFQ workflow templates, or activity ownership', () => {
    expect(newSource).not.toMatch(/UPDATE\s+users\s+SET[^;]*access_type/i);
    expect(newSource).not.toMatch(/UPDATE\s+.*workflow_templates/i);
    expect(newSource).not.toMatch(/UPDATE\s+project_tasks\s+SET[^;]*assigned/i);
  });

  it('project_team_mappings is still written per-department (owners preserved, not replaced by the Lead)', () => {
    expect(newSource).toContain('INSERT INTO project_team_mappings');
    expect(newSource).toContain('primary_owner_id');
    // The Lead does not become every department's owner: team insert is keyed by
    // per-department primary_/backup_ form fields, independent of the lead ids.
    expect(newSource).toContain('primary_${dept.id}');
  });

  it('the Project Lead person select is independent from department primary/backup selects', () => {
    expect(newSource).toContain('id="project_lead_user_id"');
    expect(newSource).toContain('name={`primary_${dept.id}`}');
    expect(newSource).toContain('name={`backup_${dept.id}`}');
  });
});
