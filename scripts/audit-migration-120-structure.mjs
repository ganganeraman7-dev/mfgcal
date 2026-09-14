// FINAL AUDIT — structural comparison of migration 120 output vs the intended
// (pre-118b) production schema for all six rebuilt tables.
//
// "Intended" schema = the EXACT DDL captured from production sqlite_master before
// migration 120 (the broken tables), with the FK target textually restored from
// `documents_broken` to `documents`. That broken DDL is what migration 118b's
// ALTER ... RENAME produced from the real live schema, so restoring the FK target
// yields the authoritative pre-incident structure.
//
// We build two in-memory DBs (INTENDED vs MIG120-applied) and compare, per table:
//   PRAGMA table_info      -> columns, types, NOT NULL, DEFAULT, PK
//   PRAGMA foreign_key_list-> FK table/from/to, on_update, on_delete
//   index_list + UNIQUE/CHECK from sqlite_master
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

const TABLES = ['document_versions','document_downloads','document_approvals','document_tags','document_activity_logs','quote_revisions'];

// ── Broken production DDL, captured verbatim from remote sqlite_master ──────────
const BROKEN_DDL = {
  document_versions: `CREATE TABLE document_versions (id TEXT PRIMARY KEY, document_id TEXT NOT NULL REFERENCES "documents_broken"(id) ON DELETE CASCADE, company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE, version_number INTEGER NOT NULL, file_size INTEGER NOT NULL, checksum TEXT NOT NULL, storage_path TEXT NOT NULL, uploaded_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT, upload_reason TEXT, linked_rfq_revision_id TEXT REFERENCES rfq_revisions(id) ON DELETE SET NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')), UNIQUE(document_id, version_number))`,
  document_downloads: `CREATE TABLE document_downloads (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, document_id TEXT NOT NULL REFERENCES "documents_broken"(id) ON DELETE CASCADE, version_number INTEGER, downloaded_by TEXT NOT NULL, ip_address TEXT, downloaded_at TEXT NOT NULL DEFAULT (datetime('now')))`,
  document_approvals: `CREATE TABLE document_approvals (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, document_id TEXT NOT NULL REFERENCES "documents_broken"(id) ON DELETE CASCADE, status TEXT NOT NULL, submitted_by TEXT, reviewed_by TEXT, review_remarks TEXT, submitted_at TEXT, reviewed_at TEXT)`,
  document_tags: `CREATE TABLE document_tags (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, document_id TEXT NOT NULL REFERENCES "documents_broken"(id) ON DELETE CASCADE, tag_type TEXT NOT NULL, tag_value TEXT NOT NULL)`,
  document_activity_logs: `CREATE TABLE document_activity_logs (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, document_id TEXT NOT NULL REFERENCES "documents_broken"(id) ON DELETE CASCADE, action TEXT NOT NULL, details TEXT, performed_by TEXT NOT NULL, ip_address TEXT, performed_at TEXT NOT NULL DEFAULT (datetime('now')))`,
  quote_revisions: `CREATE TABLE quote_revisions (id TEXT PRIMARY KEY, rfq_id TEXT NOT NULL, company_id TEXT NOT NULL, revision_number INTEGER NOT NULL, quote_value REAL, currency TEXT, previous_value REAL, changes_summary TEXT, reason TEXT, remarks TEXT, document_id TEXT REFERENCES "documents_broken"(id) ON DELETE SET NULL, created_by TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')))`,
};

function baseRefs(raw) {
  raw.exec('PRAGMA foreign_keys = OFF;');
  raw.exec(`CREATE TABLE companies (id TEXT PRIMARY KEY)`);
  raw.exec(`CREATE TABLE users (id TEXT PRIMARY KEY)`);
  raw.exec(`CREATE TABLE rfq_revisions (id TEXT PRIMARY KEY)`);
  raw.exec(`CREATE TABLE rfqs (id TEXT PRIMARY KEY)`);
  raw.exec(`CREATE TABLE documents (id TEXT PRIMARY KEY)`);
}

// INTENDED db: create the pre-incident tables (broken DDL with FK target restored)
const intended = new DatabaseSync(':memory:');
baseRefs(intended);
for (const t of TABLES) {
  intended.exec(BROKEN_DDL[t].replace(/"documents_broken"/g, 'documents'));
}

// MIG120 db: start from the BROKEN tables, then apply migration 120 verbatim
const mig = new DatabaseSync(':memory:');
baseRefs(mig);
for (const t of TABLES) mig.exec(BROKEN_DDL[t]);
const migSql = readFileSync(new URL('../migrations/120_repair_document_fk_references.sql', import.meta.url), 'utf8');
mig.exec(migSql);
mig.exec('PRAGMA foreign_keys = ON;');

function tableInfo(db, t) {
  return db.prepare(`PRAGMA table_info(${t})`).all().map(r => ({ name: r.name, type: r.type, notnull: r.notnull, dflt: r.dflt_value, pk: r.pk }));
}
function fkList(db, t) {
  return db.prepare(`PRAGMA foreign_key_list(${t})`).all()
    .map(r => ({ table: r.table, from: r.from, to: r.to, on_update: r.on_update, on_delete: r.on_delete }))
    .sort((a,b) => (a.from+a.table).localeCompare(b.from+b.table));
}
function idxList(db, t) {
  // include uniqueness; ignore auto indexes' names but keep their column sets + unique flag
  const idx = db.prepare(`PRAGMA index_list(${t})`).all();
  return idx.map(i => {
    const cols = db.prepare(`PRAGMA index_info(${i.name})`).all().map(c => c.name).join(',');
    return { unique: i.unique, origin: i.origin, cols };
  }).sort((a,b) => (a.cols+a.origin).localeCompare(b.cols+b.origin));
}
function normDefault(d) {
  // SQLite may store the same default with/without surrounding parens; normalize.
  if (d == null) return null;
  return String(d).replace(/\s+/g, '').toLowerCase();
}

let diffs = 0;
for (const t of TABLES) {
  const aCols = tableInfo(intended, t), bCols = tableInfo(mig, t);
  // Compare columns
  if (aCols.length !== bCols.length) { console.error(`DIFF ${t}: column count ${aCols.length} vs ${bCols.length}`); diffs++; }
  const n = Math.max(aCols.length, bCols.length);
  for (let i = 0; i < n; i++) {
    const a = aCols[i] || {}, b = bCols[i] || {};
    if (a.name !== b.name || a.type !== b.type || a.notnull !== b.notnull || a.pk !== b.pk || normDefault(a.dflt) !== normDefault(b.dflt)) {
      console.error(`DIFF ${t} col#${i}: intended=${JSON.stringify(a)} mig120=${JSON.stringify(b)}`); diffs++;
    }
  }
  // Compare FKs
  const aFk = JSON.stringify(fkList(intended, t)), bFk = JSON.stringify(fkList(mig, t));
  if (aFk !== bFk) { console.error(`DIFF ${t} FK:\n  intended=${aFk}\n  mig120  =${bFk}`); diffs++; }
  // Compare indexes / uniqueness (origin: 'u'=UNIQUE constraint, 'c'=CREATE INDEX, 'pk')
  const aIx = JSON.stringify(idxList(intended, t).filter(x=>x.origin!=='c')); // structural (unique/pk) only for intended (no CREATE INDEX in broken DDL)
  const bIxStruct = JSON.stringify(idxList(mig, t).filter(x=>x.origin!=='c'));
  if (aIx !== bIxStruct) { console.error(`DIFF ${t} UNIQUE/PK idx:\n  intended=${aIx}\n  mig120  =${bIxStruct}`); diffs++; }
  // Report migration-120-added CREATE INDEXes (additive, acceptable)
  const added = idxList(mig, t).filter(x=>x.origin==='c').map(x=>x.cols);
  console.log(`OK  ${t}: cols=${bCols.length}, fk=${fkList(mig,t).map(f=>f.table+'.'+f.to+'/'+f.on_delete).join('|')}, +indexes[${added.join(' ; ')}]`);
}

// Assert FK target is documents (not documents_broken) for all 6
for (const t of TABLES) {
  const fks = fkList(mig, t);
  const docFk = fks.find(f => f.from === 'document_id');
  if (!docFk || docFk.table !== 'documents') { console.error(`DIFF ${t}: document_id FK target = ${docFk?.table}`); diffs++; }
}

console.log('\n== RESULT ==');
if (diffs === 0) console.log('STRUCTURE MATCHES INTENDED (only additive CREATE INDEXes differ, which is safe)');
else { console.error(diffs + ' STRUCTURAL DIFFERENCE(S) FOUND'); process.exit(1); }
