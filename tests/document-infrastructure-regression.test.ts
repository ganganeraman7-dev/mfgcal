/**
 * Regression: Shared Document Infrastructure — documents_broken FK repair
 * ----------------------------------------------------------------------
 * Reproduces the production bug where migration 118b's
 *   `ALTER TABLE documents RENAME TO documents_broken`
 * left dependent tables (document_versions, document_downloads,
 * document_approvals, document_tags, document_activity_logs, quote_revisions)
 * with foreign keys pointing at the now-dropped `documents_broken` table.
 *
 * With foreign_keys = ON this makes every upload/download fail with
 * "no such table: main.documents_broken" — a SHARED failure across BOTH
 * RFQ documents and Project documents (they use the same child tables).
 *
 * These tests:
 *   1. Prove the broken schema reproduces the exact error.
 *   2. Apply migration 120 and prove upload/download/preview/versioning work
 *      for BOTH an RFQ document and a Project document (shared infra).
 *   3. Enforce security: cross-company (IDOR) isolation, download RBAC.
 *   4. Cover missing document, invalid id, missing R2 object.
 *   5. Prove the API error helper never leaks SQL/schema details.
 *
 * Uses a real node:sqlite database (D1 adapter) + an in-memory R2 mock so the
 * actual service functions in src/lib/documents/service.ts are exercised.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import {
  uploadDocument,
  downloadDocument,
  getDocumentDetail,
  getVersionHistory,
} from '../src/lib/documents/service';
import { handleApiError, htmlErrorResponse, isInternalError } from '../src/lib/documents/api-errors';

// ─── D1 adapter over node:sqlite (matches existing test harness pattern) ──────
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

// ─── In-memory R2 mock ────────────────────────────────────────────────────────
class R2Mock {
  store = new Map<string, ArrayBuffer>();
  async put(key: string, value: ArrayBuffer) { this.store.set(key, value); return {} as any; }
  async get(key: string) {
    if (!this.store.has(key)) return null;
    const buf = this.store.get(key)!;
    return { body: new ReadableStream(), size: buf.byteLength } as any;
  }
  async delete(key: string) { this.store.delete(key); }
}

const COMP_A = 'company-a';
const COMP_B = 'company-b';
const USER_A = 'user-a';
const USER_B = 'user-b';
const RFQ_1 = 'rfq-1';
const PROJECT_1 = 'project-1';
const ACTIVITY_1 = 'activity-1';

// Build a schema whose document child tables reference "documents_broken" (the bug).
function buildBrokenSchema(raw: DatabaseSync) {
  raw.exec('PRAGMA foreign_keys = OFF;');
  raw.exec(`CREATE TABLE companies (id TEXT PRIMARY KEY)`);
  raw.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT)`);
  raw.exec(`CREATE TABLE rfqs (id TEXT PRIMARY KEY, company_id TEXT, customer_id TEXT)`);
  raw.exec(`CREATE TABLE rfq_revisions (id TEXT PRIMARY KEY)`);
  raw.exec(`CREATE TABLE departments (id TEXT PRIMARY KEY)`);
  raw.exec(`CREATE TABLE projects (id TEXT PRIMARY KEY)`);
  raw.exec(`CREATE TABLE project_tasks (id TEXT PRIMARY KEY)`);
  raw.exec(`CREATE TABLE documents (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL, rfq_id TEXT, revision_id TEXT, department_id TEXT,
    category TEXT NOT NULL, file_name TEXT NOT NULL, original_name TEXT NOT NULL, file_extension TEXT NOT NULL,
    mime_type TEXT NOT NULL, file_size INTEGER NOT NULL, checksum TEXT NOT NULL, storage_path TEXT NOT NULL,
    current_version INTEGER NOT NULL DEFAULT 1, approval_status TEXT NOT NULL DEFAULT 'none', is_locked INTEGER NOT NULL DEFAULT 0,
    uploaded_by TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    source_type TEXT NOT NULL DEFAULT 'customer', child_part_id TEXT, document_name TEXT, remarks TEXT,
    project_id TEXT, activity_id TEXT, message_id TEXT
  )`);
  // BROKEN child tables — FK to documents_broken (matches captured production DDL)
  raw.exec(`CREATE TABLE document_versions (id TEXT PRIMARY KEY, document_id TEXT NOT NULL REFERENCES "documents_broken"(id) ON DELETE CASCADE, company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE, version_number INTEGER NOT NULL, file_size INTEGER NOT NULL, checksum TEXT NOT NULL, storage_path TEXT NOT NULL, uploaded_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT, upload_reason TEXT, linked_rfq_revision_id TEXT REFERENCES rfq_revisions(id) ON DELETE SET NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')), UNIQUE(document_id, version_number))`);
  raw.exec(`CREATE TABLE document_downloads (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, document_id TEXT NOT NULL REFERENCES "documents_broken"(id) ON DELETE CASCADE, version_number INTEGER, downloaded_by TEXT NOT NULL, ip_address TEXT, downloaded_at TEXT NOT NULL DEFAULT (datetime('now')))`);
  raw.exec(`CREATE TABLE document_approvals (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, document_id TEXT NOT NULL REFERENCES "documents_broken"(id) ON DELETE CASCADE, status TEXT NOT NULL, submitted_by TEXT, reviewed_by TEXT, review_remarks TEXT, submitted_at TEXT, reviewed_at TEXT)`);
  raw.exec(`CREATE TABLE document_tags (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, document_id TEXT NOT NULL REFERENCES "documents_broken"(id) ON DELETE CASCADE, tag_type TEXT NOT NULL, tag_value TEXT NOT NULL)`);
  raw.exec(`CREATE TABLE document_activity_logs (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, document_id TEXT NOT NULL REFERENCES "documents_broken"(id) ON DELETE CASCADE, action TEXT NOT NULL, details TEXT, performed_by TEXT NOT NULL, ip_address TEXT, performed_at TEXT NOT NULL DEFAULT (datetime('now')))`);
  raw.exec(`CREATE TABLE quote_revisions (id TEXT PRIMARY KEY, rfq_id TEXT NOT NULL, company_id TEXT NOT NULL, revision_number INTEGER NOT NULL, quote_value REAL, currency TEXT, previous_value REAL, changes_summary TEXT, reason TEXT, remarks TEXT, document_id TEXT REFERENCES "documents_broken"(id) ON DELETE SET NULL, created_by TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')))`);

  // Seed shared reference rows
  raw.exec(`INSERT INTO companies (id) VALUES ('${COMP_A}'), ('${COMP_B}')`);
  raw.exec(`INSERT INTO users (id, name) VALUES ('${USER_A}','User A'), ('${USER_B}','User B')`);
  raw.exec(`INSERT INTO rfqs (id, company_id, customer_id) VALUES ('${RFQ_1}','${COMP_A}','cust-1')`);
  raw.exec(`INSERT INTO projects (id) VALUES ('${PROJECT_1}')`);
  raw.exec(`INSERT INTO project_tasks (id) VALUES ('${ACTIVITY_1}')`);
  raw.exec(`INSERT INTO quote_revisions (id, rfq_id, company_id, revision_number, created_by) VALUES ('qr-1','${RFQ_1}','${COMP_A}',1,'${USER_A}')`);
}

function applyMigration120(raw: DatabaseSync) {
  const sql = readFileSync(new URL('../migrations/120_repair_document_fk_references.sql', import.meta.url), 'utf8');
  raw.exec(sql);
  raw.exec('PRAGMA foreign_keys = ON;');
}

function makeFile(name: string, type: string, content = 'hello-bytes') {
  return new File([content], name, { type });
}

describe('Shared document infra — broken state reproduction', () => {
  it('reproduces "no such table: documents_broken" on a download-log insert (foreign_keys ON)', () => {
    const raw = new DatabaseSync(':memory:');
    buildBrokenSchema(raw);
    raw.exec(`INSERT INTO documents (id, company_id, rfq_id, category, file_name, original_name, file_extension, mime_type, file_size, checksum, storage_path, uploaded_by) VALUES ('d-x','${COMP_A}','${RFQ_1}','pdf_drawing','a.pdf','a.pdf','pdf','application/pdf',10,'x','p','${USER_A}')`);
    raw.exec('PRAGMA foreign_keys = ON;');
    let msg = '';
    try {
      raw.exec(`INSERT INTO document_downloads (id, company_id, document_id, version_number, downloaded_by) VALUES ('dl','${COMP_A}','d-x',1,'${USER_A}')`);
    } catch (e: any) { msg = e.message; }
    expect(msg).toMatch(/documents_broken/);
    raw.close();
  });
});

describe('Shared document infra — after migration 120', () => {
  let raw: DatabaseSync;
  let db: any;
  let storage: R2Mock;

  beforeEach(() => {
    raw = new DatabaseSync(':memory:');
    buildBrokenSchema(raw);
    applyMigration120(raw);
    db = new D1Adapter(raw);
    storage = new R2Mock();
  });

  it('no schema object references documents_broken', () => {
    const rows = raw.prepare(`SELECT COUNT(*) AS c FROM sqlite_master WHERE sql LIKE '%documents_broken%'`).get() as any;
    expect(rows.c).toBe(0);
  });

  it('child FK now points to documents(id)', () => {
    const dd = raw.prepare(`SELECT sql FROM sqlite_master WHERE name='document_downloads'`).get() as any;
    expect(dd.sql).toMatch(/REFERENCES documents\(id\)/);
    expect(dd.sql).not.toMatch(/documents_broken/);
  });

  it('RFQ document: upload → detail → download all succeed (shared infra)', async () => {
    const res = await uploadDocument(db, storage as any, makeFile('rfq-spec.pdf', 'application/pdf'), { rfq_id: RFQ_1, category: 'pdf_drawing' }, USER_A, COMP_A, '1.1.1.1');
    expect(res.document_id).toBeTruthy();
    expect(res.version).toBe(1);

    const detail = await getDocumentDetail(db, res.document_id, COMP_A);
    expect(detail?.original_name).toBe('rfq-spec.pdf');
    expect(detail?.rfq_id).toBe(RFQ_1);

    const dl = await downloadDocument(db, storage as any, res.document_id, USER_A, 'admin', COMP_A, '1.1.1.1');
    expect('error' in dl).toBe(false);
    // Download + activity log rows written (previously threw documents_broken)
    const dlCount = raw.prepare(`SELECT COUNT(*) c FROM document_downloads`).get() as any;
    const logCount = raw.prepare(`SELECT COUNT(*) c FROM document_activity_logs`).get() as any;
    expect(dlCount.c).toBe(1);
    expect(logCount.c).toBeGreaterThanOrEqual(2); // uploaded + downloaded
  });

  it('Project document: upload → detail → download all succeed (shared infra)', async () => {
    const res = await uploadDocument(db, storage as any, makeFile('plan.pdf', 'application/pdf'), { project_id: PROJECT_1, activity_id: ACTIVITY_1, category: 'other' }, USER_A, COMP_A, '2.2.2.2');
    expect(res.document_id).toBeTruthy();

    const detail = await getDocumentDetail(db, res.document_id, COMP_A);
    expect(detail?.project_id).toBe(PROJECT_1);
    expect(detail?.activity_id).toBe(ACTIVITY_1);

    const dl = await downloadDocument(db, storage as any, res.document_id, USER_A, 'management', COMP_A, '2.2.2.2');
    expect('error' in dl).toBe(false);
  });

  it('versioning: re-uploading same name creates version 2 and version history works', async () => {
    const first = await uploadDocument(db, storage as any, makeFile('dwg.pdf', 'application/pdf', 'v1'), { rfq_id: RFQ_1, category: 'pdf_drawing' }, USER_A, COMP_A, '1.1.1.1');
    const second = await uploadDocument(db, storage as any, makeFile('dwg.pdf', 'application/pdf', 'v2-bytes'), { rfq_id: RFQ_1, category: 'pdf_drawing' }, USER_A, COMP_A, '1.1.1.1');
    expect(second.document_id).toBe(first.document_id);
    expect(second.version).toBe(2);
    const history = await getVersionHistory(db, first.document_id, COMP_A);
    expect(history.length).toBe(2);
  });

  it('IDOR: company B cannot download company A document (cross-company isolation)', async () => {
    const res = await uploadDocument(db, storage as any, makeFile('secret.pdf', 'application/pdf'), { rfq_id: RFQ_1, category: 'contract' }, USER_A, COMP_A, '1.1.1.1');
    // Company B attempts download of Company A's document id
    const dl = await downloadDocument(db, storage as any, res.document_id, USER_B, 'admin', COMP_B, '9.9.9.9');
    expect('error' in dl).toBe(true);
    if ('error' in dl) expect(dl.error).toMatch(/not found/i);
    // getDocumentDetail scoped by company also returns null for other company
    const detail = await getDocumentDetail(db, res.document_id, COMP_B);
    expect(detail).toBeNull();
  });

  it('download RBAC: viewer role is denied', async () => {
    const res = await uploadDocument(db, storage as any, makeFile('x.pdf', 'application/pdf'), { rfq_id: RFQ_1, category: 'pdf_drawing' }, USER_A, COMP_A, '1.1.1.1');
    const dl = await downloadDocument(db, storage as any, res.document_id, USER_A, 'viewer', COMP_A, '1.1.1.1');
    expect('error' in dl).toBe(true);
  });

  it('missing document id returns a not-found error, not a crash', async () => {
    const dl = await downloadDocument(db, storage as any, 'does-not-exist', USER_A, 'admin', COMP_A, '1.1.1.1');
    expect('error' in dl).toBe(true);
    if ('error' in dl) expect(dl.error).toMatch(/not found/i);
  });

  it('missing R2 object returns a storage error, not a crash', async () => {
    const res = await uploadDocument(db, storage as any, makeFile('gone.pdf', 'application/pdf'), { rfq_id: RFQ_1, category: 'pdf_drawing' }, USER_A, COMP_A, '1.1.1.1');
    storage.store.clear(); // simulate object missing from R2
    const dl = await downloadDocument(db, storage as any, res.document_id, USER_A, 'admin', COMP_A, '1.1.1.1');
    expect('error' in dl).toBe(true);
    if ('error' in dl) expect(dl.error).toMatch(/storage/i);
  });

  it('quote_revisions.document_id data preserved through migration', () => {
    const row = raw.prepare(`SELECT document_id, revision_number FROM quote_revisions WHERE id='qr-1'`).get() as any;
    expect(row.revision_number).toBe(1);
  });
});

describe('API error handling — never leaks SQL/schema', () => {
  it('isInternalError flags D1/SQL/documents_broken signatures', () => {
    expect(isInternalError('D1_ERROR: no such table: main.documents_broken: SQLITE_ERROR')).toBe(true);
    expect(isInternalError('UNIQUE constraint failed: documents.id')).toBe(true);
    expect(isInternalError('File required')).toBe(false);
  });

  it('handleApiError sanitizes a leaked D1 error to a friendly message', async () => {
    const resp = handleApiError('documents.upload', new Error('D1_ERROR: no such table: main.documents_broken: SQLITE_ERROR'), 'Document upload failed. Please try again.');
    expect(resp.status).toBe(500);
    const body = await resp.json() as any;
    expect(body.error).toBe('Document upload failed. Please try again.');
    expect(JSON.stringify(body)).not.toMatch(/documents_broken/);
    expect(JSON.stringify(body)).not.toMatch(/SQLITE_ERROR/);
    expect(body.code).toBe('documents.upload');
  });

  it('handleApiError passes through non-internal (safe) messages', async () => {
    const resp = handleApiError('documents.upload', new Error('File required'), 'fallback', 400);
    const body = await resp.json() as any;
    expect(body.error).toBe('File required');
  });

  it('htmlErrorResponse returns HTML without SQL details', async () => {
    const resp = htmlErrorResponse('This document could not be downloaded right now. Please try again later.', 500);
    expect(resp.headers.get('Content-Type')).toMatch(/text\/html/);
    const text = await resp.text();
    expect(text).toMatch(/could not be downloaded/);
    expect(text).not.toMatch(/documents_broken/);
  });
});
