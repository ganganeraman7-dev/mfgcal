// Phase A.1 runner — generate idempotent seed + backfill SQL from LIVE prod users.
//
// Reads users from production D1 (via `wrangler d1 execute --json`), applies the
// SAME logic as src/lib/role-model.ts (seedAndBackfillCompany) in-memory using
// node:sqlite loaded with migration 121, then emits the exact INSERT OR IGNORE
// statements needed. Idempotent by construction (UNIQUE constraints + IGNORE).
//
// Usage:
//   node scripts/seed-roles-phase-a1.mjs            # dry-run: prints report + SQL
//   node scripts/seed-roles-phase-a1.mjs --emit     # writes migrations/tmp SQL file
//
// It does NOT write to production directly; the emitted SQL is applied via wrangler
// so the operation is reviewable.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

const DB = 'mfgcal-workspace';

function q(sql) {
  const out = execSync(`npx wrangler d1 execute ${DB} --remote --json --command "${sql.replace(/"/g, '\\"')}"`, { encoding: 'utf8' });
  const parsed = JSON.parse(out);
  return parsed[0].results;
}

// 1. Pull live users + companies.
const users = q(`SELECT id, company_id, access_type, role, department, department_id FROM users`);
const companies = q(`SELECT id FROM companies`).map(c => c.id);

// 2. Rebuild an in-memory DB with migration 121 + companies/users/departments,
//    then run the real seed+backfill logic by importing role-model via a tiny shim.
//    (We inline the logic here to avoid TS transpilation in a plain .mjs script,
//     mirroring src/lib/role-model.ts exactly.)
const ACCESS_TYPES = ['admin','management','business_development','product_development','manufacturing_engineering','tool_engineering','material','sourcing','customer_pricing','read_only'];
const CAT = {
  business_development:'initiator', product_development:'coordinator', admin:'coordinator',
  management:'approver', manufacturing_engineering:'reviewer', tool_engineering:'reviewer',
  material:'reviewer', sourcing:'reviewer', customer_pricing:'reviewer', read_only:'reviewer',
};
const CANON = { costing:'customer_pricing', pricing:'customer_pricing', customer_pricing:'customer_pricing', commercial:'customer_pricing', quotation:'customer_pricing', quotations:'customer_pricing' };
function catOf(at){ return ACCESS_TYPES.includes(at) ? CAT[at] : 'reviewer'; }
function resolveAccessType(u){
  if (u.access_type){
    if (ACCESS_TYPES.includes(u.access_type)) return u.access_type;
    if (CANON[u.access_type]) return CANON[u.access_type];
    return u.access_type;
  }
  const r=(u.role||'').toLowerCase(), d=(u.department||'').toLowerCase();
  if (['super_admin','owner','admin'].includes(r)) return 'admin';
  if (r==='management') return 'management';
  if (r==='sales') return 'business_development';
  if (r==='engineering'){ if(d.includes('manufacturing'))return'manufacturing_engineering'; if(d.includes('tool'))return'tool_engineering'; if(d.includes('material'))return'material'; if(d.includes('sourcing'))return'sourcing'; return'product_development'; }
  if (r==='costing') return 'customer_pricing';
  if (r==='procurement') return d.includes('material')?'material':'sourcing';
  return 'read_only';
}

// Simulate against an in-memory DB to compute what needs inserting (idempotent).
const raw = new DatabaseSync(':memory:');
raw.exec('PRAGMA foreign_keys = ON;');
raw.exec(`CREATE TABLE companies (id TEXT PRIMARY KEY)`);
raw.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, company_id TEXT, access_type TEXT, role TEXT, department TEXT, department_id TEXT)`);
raw.exec(`CREATE TABLE departments (id TEXT PRIMARY KEY, company_id TEXT, department_name TEXT, is_active INTEGER DEFAULT 1)`);
raw.exec(readFileSync(new URL('../migrations/121_company_roles_foundation.sql', import.meta.url), 'utf8'));
for (const c of companies) raw.prepare(`INSERT INTO companies (id) VALUES (?)`).run(c);
for (const u of users) raw.prepare(`INSERT INTO users (id,company_id,access_type,role,department,department_id) VALUES (?,?,?,?,?,?)`).run(u.id,u.company_id,u.access_type,u.role,u.department,u.department_id);

const sqlLines = [];
const report = { companies: 0, roles: 0, users: 0, without: [] };
let uuidN = 0;
const uuid = (p) => `a1_${p}_${(uuidN++).toString().padStart(4,'0')}`; // deterministic ids for reproducible SQL

for (const companyId of companies) {
  const cUsers = users.filter(u => u.company_id === companyId);
  if (cUsers.length === 0) continue;
  report.companies++;
  const extras = [...new Set(cUsers.map(resolveAccessType).filter(at => !ACCESS_TYPES.includes(at)))];
  const specs = [...ACCESS_TYPES.map(at => ({name:at, cat:CAT[at], compat:at})), ...extras.map(at => ({name:at, cat:catOf(at), compat:at}))];
  const roleIdByCompat = {};
  for (const s of specs) {
    const rid = uuid('role');
    roleIdByCompat[s.compat] = rid;
    sqlLines.push(`INSERT OR IGNORE INTO company_roles (id,company_id,name,role_category,description,department_id,compat_access_type,is_system,is_active,created_at,updated_at) VALUES ('${rid}','${companyId}','${s.name}','${s.cat}','System role (compat: ${s.compat})',NULL,'${s.compat}',1,1,datetime('now'),datetime('now'));`);
    report.roles++;
  }
  for (const u of cUsers) {
    report.users++;
    const eff = resolveAccessType(u);
    const rid = roleIdByCompat[eff];
    if (!rid) { report.without.push(u.id); continue; }
    const urid = uuid('ur');
    sqlLines.push(`INSERT OR IGNORE INTO user_roles (id,company_id,user_id,role_id,is_primary,created_at) SELECT '${urid}','${companyId}','${u.id}',cr.id,1,datetime('now') FROM company_roles cr WHERE cr.company_id='${companyId}' AND cr.compat_access_type='${eff}' AND NOT EXISTS (SELECT 1 FROM user_roles x WHERE x.user_id='${u.id}' AND x.is_primary=1);`);
  }
}

console.log('── Phase A.1 seed+backfill plan ──');
console.log(JSON.stringify(report, null, 2));

if (process.argv.includes('--emit')) {
  const path = new URL('../.a1-seed-backfill.sql', import.meta.url);
  writeFileSync(path, sqlLines.join('\n') + '\n');
  console.log('Wrote SQL to .a1-seed-backfill.sql (' + sqlLines.length + ' statements)');
} else {
  console.log('\n-- SQL preview (' + sqlLines.length + ' statements) --');
  console.log(sqlLines.slice(0, 6).join('\n'));
}
