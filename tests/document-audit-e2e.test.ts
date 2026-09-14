/**
 * FINAL AUDIT — E2E (RFQ + Project), security regression, and error handling.
 *
 * Uses the REAL shipped code:
 *   - src/lib/documents/service.ts (uploadDocument, downloadDocument, searchDocuments,
 *     getDocumentDetail, logPreview, canDownload)
 *   - src/lib/documents/api-errors.ts (handleApiError, htmlErrorResponse, isInternalError)
 * against a node:sqlite DB whose schema is the POST-migration-120 production shape,
 * plus an in-memory R2 mock. Every lifecycle step's artifact is asserted.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import {
  uploadDocument, downloadDocument, searchDocuments,
  getDocumentDetail, logPreview, canDownload,
} from '../src/lib/documents/service';
import { handleApiError, htmlErrorResponse, isInternalError } from '../src/lib/documents/api-errors';

// D1 adapter over node:sqlite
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
class R2Mock {
  store = new Map<string, ArrayBuffer>();
  puts: string[] = [];
  async put(key: string, value: ArrayBuffer) { this.store.set(key, value); this.puts.push(key); return {} as any; }
  async get(key: string) { if (!this.store.has(key)) return null; return { body: new ReadableStream(), size: this.store.get(key)!.byteLength } as any; }
  async delete(key: string) { this.store.delete(key); }
}

const COMP_A = 'company-a', COMP_B = 'company-b';
const USER_A = 'user-a', USER_B = 'user-b';
const RFQ_1 = 'rfq-1', PROJECT_1 = 'project-1', ACTIVITY_1 = 'activity-1';

// POST-120 production-shape schema (exact CREATE TABLE captured from remote sqlite_master)
function buildProdSchema(raw: DatabaseSync) {
  raw.exec('PRAGMA foreign_keys = OFF;');
  raw.exec(`CREATE TABLE companies (id TEXT PRIMARY KEY)`);
  raw.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT)`);
  raw.exec(`CREATE TABLE rfqs (id TEXT PRIMARY KEY, company_id TEXT, customer_id TEXT)`);
  raw.exec(`CREATE TABLE rfq_revisions (id TEXT PRIMARY KEY)`);
  raw.exec(`CREATE TABLE departments (id TEXT PRIMARY KEY)`);
  raw.exec(`CREATE TABLE projects (id TEXT PRIMARY KEY)`);
  raw.exec(`CREATE TABLE project_tasks (id TEXT PRIMARY KEY)`);
  raw.exec(`CREATE TABLE documents (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    rfq_id TEXT REFERENCES rfqs(id) ON DELETE SET NULL, revision_id TEXT REFERENCES rfq_revisions(id) ON DELETE SET NULL,
    department_id TEXT REFERENCES departments(id) ON DELETE SET NULL, category TEXT NOT NULL, file_name TEXT NOT NULL,
    original_name TEXT NOT NULL, file_extension TEXT NOT NULL, mime_type TEXT NOT NULL, file_size INTEGER NOT NULL,
    checksum TEXT NOT NULL, storage_path TEXT NOT NULL, current_version INTEGER NOT NULL DEFAULT 1,
    approval_status TEXT NOT NULL DEFAULT 'none', is_locked INTEGER NOT NULL DEFAULT 0,
    uploaded_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT, created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')), source_type TEXT NOT NULL DEFAULT 'customer', child_part_id TEXT,
    document_name TEXT, remarks TEXT, project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
    activity_id TEXT REFERENCES project_tasks(id) ON DELETE SET NULL, message_id TEXT)`);
  raw.exec(`CREATE TABLE document_versions (id TEXT PRIMARY KEY, document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE, company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE, version_number INTEGER NOT NULL, file_size INTEGER NOT NULL, checksum TEXT NOT NULL, storage_path TEXT NOT NULL, uploaded_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT, upload_reason TEXT, linked_rfq_revision_id TEXT REFERENCES rfq_revisions(id) ON DELETE SET NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')), UNIQUE(document_id, version_number))`);
  raw.exec(`CREATE TABLE document_downloads (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE, version_number INTEGER, downloaded_by TEXT NOT NULL, ip_address TEXT, downloaded_at TEXT NOT NULL DEFAULT (datetime('now')))`);
  raw.exec(`CREATE TABLE document_activity_logs (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE, action TEXT NOT NULL, details TEXT, performed_by TEXT NOT NULL, ip_address TEXT, performed_at TEXT NOT NULL DEFAULT (datetime('now')))`);
  raw.exec('PRAGMA foreign_keys = ON;');
  raw.exec(`INSERT INTO companies (id) VALUES ('${COMP_A}'), ('${COMP_B}')`);
  raw.exec(`INSERT INTO users (id, name) VALUES ('${USER_A}','User A'), ('${USER_B}','User B')`);
  raw.exec(`INSERT INTO rfqs (id, company_id, customer_id) VALUES ('${RFQ_1}','${COMP_A}','cust-1')`);
  raw.exec(`INSERT INTO projects (id) VALUES ('${PROJECT_1}')`);
  raw.exec(`INSERT INTO project_tasks (id) VALUES ('${ACTIVITY_1}')`);
}
const file = (name: string, type: string, body = 'bytes') => new File([body], name, { type });

describe('AUDIT E2E — RFQ document lifecycle (real service, prod-shape schema)', () => {
  let raw: DatabaseSync, db: any, storage: R2Mock;
  beforeEach(() => { raw = new DatabaseSync(':memory:'); buildProdSchema(raw); db = new D1Adapter(raw); storage = new R2Mock(); });

  it('upload → metadata → R2 object → list → preview → download → download-audit', async () => {
    // upload
    const up = await uploadDocument(db, storage as any, file('rfq.pdf','application/pdf'), { rfq_id: RFQ_1, category: 'pdf_drawing' }, USER_A, COMP_A, '1.1.1.1');
    expect(up.document_id).toBeTruthy();
    // metadata row created
    const meta = await getDocumentDetail(db, up.document_id, COMP_A);
    expect(meta?.rfq_id).toBe(RFQ_1);
    expect(meta?.original_name).toBe('rfq.pdf');
    // R2 object created
    expect(storage.store.has(up.storage_path)).toBe(true);
    expect(storage.puts.length).toBe(1);
    // list (search by rfq)
    const list = await searchDocuments(db, { company_id: COMP_A, rfq_id: RFQ_1 });
    expect(list.total).toBe(1);
    expect(list.documents[0].id).toBe(up.document_id);
    // preview -> logs a 'previewed' activity entry
    await logPreview(db, up.document_id, USER_A, COMP_A, '1.1.1.1');
    const previewLog = raw.prepare(`SELECT COUNT(*) c FROM document_activity_logs WHERE document_id=? AND action='previewed'`).get(up.document_id) as any;
    expect(previewLog.c).toBe(1);
    // download
    const dl = await downloadDocument(db, storage as any, up.document_id, USER_A, 'admin', COMP_A, '1.1.1.1');
    expect('error' in dl).toBe(false);
    // download audit entry
    const dlAudit = raw.prepare(`SELECT COUNT(*) c FROM document_downloads WHERE document_id=?`).get(up.document_id) as any;
    const dlLog = raw.prepare(`SELECT COUNT(*) c FROM document_activity_logs WHERE document_id=? AND action='downloaded'`).get(up.document_id) as any;
    expect(dlAudit.c).toBe(1);
    expect(dlLog.c).toBe(1);
  });
});

describe('AUDIT E2E — Project document lifecycle (independent)', () => {
  let raw: DatabaseSync, db: any, storage: R2Mock;
  beforeEach(() => { raw = new DatabaseSync(':memory:'); buildProdSchema(raw); db = new D1Adapter(raw); storage = new R2Mock(); });

  it('upload → metadata → R2 object → list → preview → download → download-audit', async () => {
    const up = await uploadDocument(db, storage as any, file('plan.png','image/png'), { project_id: PROJECT_1, activity_id: ACTIVITY_1, category: 'other' }, USER_A, COMP_A, '2.2.2.2');
    const meta = await getDocumentDetail(db, up.document_id, COMP_A);
    expect(meta?.project_id).toBe(PROJECT_1);
    expect(meta?.activity_id).toBe(ACTIVITY_1);
    expect(storage.store.has(up.storage_path)).toBe(true);
    // list by activity
    const list = await searchDocuments(db, { company_id: COMP_A, activity_id: ACTIVITY_1 });
    expect(list.total).toBe(1);
    await logPreview(db, up.document_id, USER_A, COMP_A, '2.2.2.2');
    expect((raw.prepare(`SELECT COUNT(*) c FROM document_activity_logs WHERE document_id=? AND action='previewed'`).get(up.document_id) as any).c).toBe(1);
    const dl = await downloadDocument(db, storage as any, up.document_id, USER_A, 'management', COMP_A, '2.2.2.2');
    expect('error' in dl).toBe(false);
    expect((raw.prepare(`SELECT COUNT(*) c FROM document_downloads WHERE document_id=?`).get(up.document_id) as any).c).toBe(1);
    expect((raw.prepare(`SELECT COUNT(*) c FROM document_activity_logs WHERE document_id=? AND action='downloaded'`).get(up.document_id) as any).c).toBe(1);
  });
});

describe('AUDIT — Security regression', () => {
  let raw: DatabaseSync, db: any, storage: R2Mock;
  beforeEach(() => { raw = new DatabaseSync(':memory:'); buildProdSchema(raw); db = new D1Adapter(raw); storage = new R2Mock(); });

  it('Company A doc is NOT accessible to Company B (IDOR by document_id)', async () => {
    const up = await uploadDocument(db, storage as any, file('confidential.pdf','application/pdf'), { rfq_id: RFQ_1, category: 'contract' }, USER_A, COMP_A, '1.1.1.1');
    const dl = await downloadDocument(db, storage as any, up.document_id, USER_B, 'admin', COMP_B, '9.9.9.9');
    expect('error' in dl).toBe(true);
    if ('error' in dl) expect(dl.error).toMatch(/not found/i);
    expect(await getDocumentDetail(db, up.document_id, COMP_B)).toBeNull();
    // and no download-audit row was written for the denied attempt
    expect((raw.prepare(`SELECT COUNT(*) c FROM document_downloads`).get() as any).c).toBe(0);
  });

  it('viewer role cannot download (RBAC), authorized roles can', async () => {
    expect(canDownload('viewer')).toBe(false);
    const up = await uploadDocument(db, storage as any, file('x.pdf','application/pdf'), { rfq_id: RFQ_1, category: 'pdf_drawing' }, USER_A, COMP_A, '1.1.1.1');
    const denied = await downloadDocument(db, storage as any, up.document_id, USER_A, 'viewer', COMP_A, '1.1.1.1');
    expect('error' in denied).toBe(true);
    for (const role of ['admin','management','business_development','manufacturing_engineering']) {
      const ok = await downloadDocument(db, storage as any, up.document_id, USER_A, role, COMP_A, '1.1.1.1');
      expect('error' in ok).toBe(false);
    }
  });
});

describe('AUDIT — Error handling (sanitized, no SQL/schema leak)', () => {
  let raw: DatabaseSync, db: any, storage: R2Mock;
  beforeEach(() => { raw = new DatabaseSync(':memory:'); buildProdSchema(raw); db = new D1Adapter(raw); storage = new R2Mock(); });

  it('missing document → not-found (no crash, no SQL)', async () => {
    const dl = await downloadDocument(db, storage as any, 'nope', USER_A, 'admin', COMP_A, '1.1.1.1');
    expect('error' in dl).toBe(true);
    if ('error' in dl) { expect(dl.error).toMatch(/not found/i); expect(dl.error).not.toMatch(/SQL|documents_broken/i); }
  });

  it('invalid document id (empty) → not-found', async () => {
    const dl = await downloadDocument(db, storage as any, '', USER_A, 'admin', COMP_A, '1.1.1.1');
    expect('error' in dl).toBe(true);
  });

  it('missing R2 object → storage error (no crash)', async () => {
    const up = await uploadDocument(db, storage as any, file('gone.pdf','application/pdf'), { rfq_id: RFQ_1, category: 'pdf_drawing' }, USER_A, COMP_A, '1.1.1.1');
    storage.store.clear();
    const dl = await downloadDocument(db, storage as any, up.document_id, USER_A, 'admin', COMP_A, '1.1.1.1');
    expect('error' in dl).toBe(true);
    if ('error' in dl) expect(dl.error).toMatch(/storage/i);
  });

  it('unauthorized (viewer) → restricted message, not SQL', async () => {
    const up = await uploadDocument(db, storage as any, file('y.pdf','application/pdf'), { rfq_id: RFQ_1, category: 'pdf_drawing' }, USER_A, COMP_A, '1.1.1.1');
    const dl = await downloadDocument(db, storage as any, up.document_id, USER_A, 'viewer', COMP_A, '1.1.1.1');
    if ('error' in dl) { expect(dl.error).toMatch(/restrict/i); expect(dl.error).not.toMatch(/SQL|SQLITE|documents_broken/i); }
  });

  it('D1 failure (simulated) → handleApiError sanitizes the leaked SQL error', async () => {
    // Simulate the endpoint catch path: a raw D1 error thrown by the DB layer
    const resp = handleApiError('documents.download', new Error('D1_ERROR: no such table: main.documents_broken: SQLITE_ERROR'), 'This document could not be downloaded right now. Please try again later.');
    const body = await resp.json() as any;
    expect(body.error).toBe('This document could not be downloaded right now. Please try again later.');
    expect(JSON.stringify(body)).not.toMatch(/documents_broken|SQLITE_ERROR|no such table/i);
  });

  it('htmlErrorResponse (download-link path) returns HTML with no SQL', async () => {
    const resp = htmlErrorResponse('This document could not be downloaded right now. Please try again later.', 500);
    expect(resp.headers.get('Content-Type')).toMatch(/text\/html/);
    const t = await resp.text();
    expect(t).not.toMatch(/documents_broken|SQLITE|D1_ERROR/i);
  });

  it('isInternalError classifies leak vs safe', () => {
    expect(isInternalError('D1_ERROR ... documents_broken')).toBe(true);
    expect(isInternalError('FOREIGN KEY constraint failed')).toBe(true);
    expect(isInternalError('File required')).toBe(false);
  });
});
