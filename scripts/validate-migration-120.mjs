// Standalone validation for migration 120 using node:sqlite.
// Reproduces the EXACT broken production schema (child tables whose FK points to
// "documents_broken"), runs migration 120, and asserts the repair works.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

const db = new DatabaseSync(':memory:');
const run = (sql) => db.exec(sql);

let failures = 0;
const assert = (cond, msg) => {
  if (cond) { console.log('  PASS:', msg); }
  else { console.error('  FAIL:', msg); failures++; }
};

console.log('== Building broken production-like schema ==');
run('PRAGMA foreign_keys = OFF;');

// Parent/reference tables (minimal)
run(`CREATE TABLE companies (id TEXT PRIMARY KEY);`);
run(`CREATE TABLE users (id TEXT PRIMARY KEY);`);
run(`CREATE TABLE rfq_revisions (id TEXT PRIMARY KEY);`);
run(`CREATE TABLE documents (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL,
  original_name TEXT,
  storage_path TEXT,
  mime_type TEXT,
  current_version INTEGER DEFAULT 1
);`);

// The 6 BROKEN child tables — FK references documents_broken (which does NOT exist),
// exactly matching the production DDL captured from sqlite_master.
run(`CREATE TABLE document_versions (id TEXT PRIMARY KEY, document_id TEXT NOT NULL REFERENCES "documents_broken"(id) ON DELETE CASCADE, company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE, version_number INTEGER NOT NULL, file_size INTEGER NOT NULL, checksum TEXT NOT NULL, storage_path TEXT NOT NULL, uploaded_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT, upload_reason TEXT, linked_rfq_revision_id TEXT REFERENCES rfq_revisions(id) ON DELETE SET NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')), UNIQUE(document_id, version_number));`);
run(`CREATE TABLE document_downloads (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, document_id TEXT NOT NULL REFERENCES "documents_broken"(id) ON DELETE CASCADE, version_number INTEGER, downloaded_by TEXT NOT NULL, ip_address TEXT, downloaded_at TEXT NOT NULL DEFAULT (datetime('now')));`);
run(`CREATE TABLE document_approvals (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, document_id TEXT NOT NULL REFERENCES "documents_broken"(id) ON DELETE CASCADE, status TEXT NOT NULL, submitted_by TEXT, reviewed_by TEXT, review_remarks TEXT, submitted_at TEXT, reviewed_at TEXT);`);
run(`CREATE TABLE document_tags (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, document_id TEXT NOT NULL REFERENCES "documents_broken"(id) ON DELETE CASCADE, tag_type TEXT NOT NULL, tag_value TEXT NOT NULL);`);
run(`CREATE TABLE document_activity_logs (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, document_id TEXT NOT NULL REFERENCES "documents_broken"(id) ON DELETE CASCADE, action TEXT NOT NULL, details TEXT, performed_by TEXT NOT NULL, ip_address TEXT, performed_at TEXT NOT NULL DEFAULT (datetime('now')));`);
run(`CREATE TABLE quote_revisions (id TEXT PRIMARY KEY, rfq_id TEXT NOT NULL, company_id TEXT NOT NULL, revision_number INTEGER NOT NULL, quote_value REAL, currency TEXT, previous_value REAL, changes_summary TEXT, reason TEXT, remarks TEXT, document_id TEXT REFERENCES "documents_broken"(id) ON DELETE SET NULL, created_by TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')));`);

// Seed data
run(`INSERT INTO companies (id) VALUES ('c1');`);
run(`INSERT INTO users (id) VALUES ('u1');`);
run(`INSERT INTO documents (id, company_id, original_name, storage_path, mime_type) VALUES ('d1','c1','spec.pdf','docs/c1/d1_v1.pdf','application/pdf');`);
run(`INSERT INTO quote_revisions (id, rfq_id, company_id, revision_number, document_id, created_by) VALUES ('qr1','rfq1','c1',1,'d1','u1');`);
run(`INSERT INTO document_versions (id, document_id, company_id, version_number, file_size, checksum, storage_path, uploaded_by) VALUES ('v1','d1','c1',1,100,'abc','docs/c1/d1_v1.pdf','u1');`);

// Confirm the broken state actually reproduces the production error
run('PRAGMA foreign_keys = ON;');
console.log('\n== Confirm broken state reproduces production error ==');
let reproduced = false;
try {
  run(`INSERT INTO document_downloads (id, company_id, document_id, version_number, downloaded_by, ip_address, downloaded_at) VALUES ('dl_x','c1','d1',1,'u1','1.2.3.4','2026-01-01 00:00:00');`);
} catch (e) {
  reproduced = /documents_broken/.test(e.message);
  console.log('  Reproduced error:', e.message);
}
assert(reproduced, 'Broken schema reproduces "no such table: documents_broken" on download insert');

// ── Run migration 120 ──
console.log('\n== Applying migration 120 ==');
const migration = readFileSync(new URL('../migrations/120_repair_document_fk_references.sql', import.meta.url), 'utf8');
run(migration);
console.log('  Migration executed without error');

// ── Assertions ──
console.log('\n== Post-migration assertions ==');
run('PRAGMA foreign_keys = ON;');

// 1. No object references documents_broken
const stray = db.prepare(`SELECT COUNT(*) AS c FROM sqlite_master WHERE sql LIKE '%documents_broken%'`).get();
assert(stray.c === 0, 'No schema object references documents_broken (found ' + stray.c + ')');

// 2. Data preserved
assert(db.prepare(`SELECT COUNT(*) c FROM document_versions`).get().c === 1, 'document_versions data preserved (1 row)');
assert(db.prepare(`SELECT COUNT(*) c FROM quote_revisions`).get().c === 1, 'quote_revisions data preserved (1 row)');
assert(db.prepare(`SELECT document_id FROM quote_revisions WHERE id='qr1'`).get().document_id === 'd1', 'quote_revisions.document_id value preserved');
assert(db.prepare(`SELECT COUNT(*) c FROM documents`).get().c === 1, 'documents untouched (1 row)');

// 3. Download insert now succeeds with FKs ON (the exact failing operation)
let downloadOk = false;
try {
  run(`INSERT INTO document_downloads (id, company_id, document_id, version_number, downloaded_by, ip_address, downloaded_at) VALUES ('dl1','c1','d1',1,'u1','1.2.3.4','2026-01-01 00:00:00');`);
  run(`INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at) VALUES ('al1','c1','d1','downloaded','{}','u1','1.2.3.4','2026-01-01 00:00:00');`);
  downloadOk = true;
} catch (e) { console.log('  download insert error:', e.message); }
assert(downloadOk, 'Download inserts (document_downloads + document_activity_logs) succeed with FKs ON');

// 4. Upload insert (new version) now succeeds
let uploadOk = false;
try {
  run(`INSERT INTO document_versions (id, document_id, company_id, version_number, file_size, checksum, storage_path, uploaded_by) VALUES ('v2','d1','c1',2,200,'def','docs/c1/d1_v2.pdf','u1');`);
  uploadOk = true;
} catch (e) { console.log('  upload insert error:', e.message); }
assert(uploadOk, 'Upload insert (document_versions new row) succeeds with FKs ON');

// 5. FK now points to documents(id) — deleting a document cascades to child rows
run(`DELETE FROM documents WHERE id='d1';`);
assert(db.prepare(`SELECT COUNT(*) c FROM document_versions`).get().c === 0, 'ON DELETE CASCADE to documents works (versions removed)');

// 6. Integrity check clean
const fkErrors = db.prepare(`PRAGMA foreign_key_check`).all();
assert(fkErrors.length === 0, 'PRAGMA foreign_key_check reports no violations');

console.log('\n== RESULT ==');
if (failures === 0) { console.log('ALL CHECKS PASSED'); }
else { console.error(failures + ' CHECK(S) FAILED'); process.exit(1); }
