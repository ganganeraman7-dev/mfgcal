/**
 * Test: Generic Department Endpoint (department-handler.ts)
 *
 * Verifies that the consolidated reviewer document handler correctly:
 * - Resolves all 4 department slugs via DEPARTMENT_MAP
 * - Enforces access control per department
 * - Handles GET/POST/PUT/DELETE identically to the original endpoints
 * - Rejects unknown department slugs when feature flag is OFF
 * - Maintains cross-department data isolation
 */
import { describe, it, expect, beforeEach } from 'vitest';

import {
  DEPARTMENT_MAP,
  resolveDepartmentConfig,
  handleGET,
  handlePOST,
  handlePUT,
  handleDELETE,
} from '../src/lib/documents/department-handler';

// ─── DEPARTMENT_MAP Configuration Tests ───────────────────────────────────────

describe('DEPARTMENT_MAP — Static Configuration', () => {
  it('contains exactly 4 reviewer departments', () => {
    expect(Object.keys(DEPARTMENT_MAP)).toHaveLength(4);
  });

  it('maps mfg-review correctly', () => {
    const cfg = DEPARTMENT_MAP['mfg-review'];
    expect(cfg).toBeDefined();
    expect(cfg.access_type).toBe('manufacturing_engineering');
    expect(cfg.source_type).toBe('mfg_review');
    expect(cfg.dept_code).toBe('MFG_ENG');
    expect(cfg.storage_folder).toBe('mfg-review');
    expect(cfg.display_name).toBe('Manufacturing Engineering');
  });

  it('maps tool-eng-review correctly', () => {
    const cfg = DEPARTMENT_MAP['tool-eng-review'];
    expect(cfg).toBeDefined();
    expect(cfg.access_type).toBe('tool_engineering');
    expect(cfg.source_type).toBe('tool_eng_review');
    expect(cfg.dept_code).toBe('TOOL_ENG');
    expect(cfg.storage_folder).toBe('tool-eng-review');
    expect(cfg.display_name).toBe('Tool Engineering');
  });

  it('maps material-review correctly', () => {
    const cfg = DEPARTMENT_MAP['material-review'];
    expect(cfg).toBeDefined();
    expect(cfg.access_type).toBe('material');
    expect(cfg.source_type).toBe('material_review');
    expect(cfg.dept_code).toBe('MATERIAL');
    expect(cfg.storage_folder).toBe('material-review');
    expect(cfg.display_name).toBe('Material');
  });

  it('maps sourcing-review correctly', () => {
    const cfg = DEPARTMENT_MAP['sourcing-review'];
    expect(cfg).toBeDefined();
    expect(cfg.access_type).toBe('sourcing');
    expect(cfg.source_type).toBe('sourcing_review');
    expect(cfg.dept_code).toBe('SOURCING');
    expect(cfg.storage_folder).toBe('sourcing-review');
    expect(cfg.display_name).toBe('Sourcing');
  });

  it('does NOT contain non-reviewer slugs', () => {
    expect(DEPARTMENT_MAP['customer-pricing']).toBeUndefined();
    expect(DEPARTMENT_MAP['management-review']).toBeUndefined();
    expect(DEPARTMENT_MAP['pd-consolidation']).toBeUndefined();
    expect(DEPARTMENT_MAP['unknown']).toBeUndefined();
  });
});

// ─── Config Consistency Tests ─────────────────────────────────────────────────

describe('DEPARTMENT_MAP — Backward Compatibility Guarantees', () => {
  const EXPECTED_SOURCE_TYPES = ['mfg_review', 'tool_eng_review', 'material_review', 'sourcing_review'];
  const EXPECTED_ACCESS_TYPES = ['manufacturing_engineering', 'tool_engineering', 'material', 'sourcing'];
  const EXPECTED_DEPT_CODES = ['MFG_ENG', 'TOOL_ENG', 'MATERIAL', 'SOURCING'];

  it('all source_types match existing DB conventions', () => {
    const sourceTypes = Object.values(DEPARTMENT_MAP).map(c => c.source_type);
    expect(sourceTypes.sort()).toEqual(EXPECTED_SOURCE_TYPES.sort());
  });

  it('all access_types match existing rbac.ts values', () => {
    const accessTypes = Object.values(DEPARTMENT_MAP).map(c => c.access_type);
    expect(accessTypes.sort()).toEqual(EXPECTED_ACCESS_TYPES.sort());
  });

  it('all dept_codes match existing department_code column values', () => {
    const codes = Object.values(DEPARTMENT_MAP).map(c => c.dept_code);
    expect(codes.sort()).toEqual(EXPECTED_DEPT_CODES.sort());
  });

  it('storage_folder matches the URL slug (for R2 path consistency)', () => {
    for (const [slug, cfg] of Object.entries(DEPARTMENT_MAP)) {
      expect(cfg.storage_folder).toBe(slug);
    }
  });

  it('each config has all required fields', () => {
    for (const [slug, cfg] of Object.entries(DEPARTMENT_MAP)) {
      expect(cfg.access_type, `${slug}.access_type`).toBeTruthy();
      expect(cfg.source_type, `${slug}.source_type`).toBeTruthy();
      expect(cfg.dept_code, `${slug}.dept_code`).toBeTruthy();
      expect(cfg.storage_folder, `${slug}.storage_folder`).toBeTruthy();
      expect(cfg.display_name, `${slug}.display_name`).toBeTruthy();
    }
  });
});

// ─── Mock D1 Adapter ──────────────────────────────────────────────────────────

class Stmt {
  private sql: string;
  private params: any[] = [];
  private db: MockDB;
  constructor(db: MockDB, sql: string) { this.db = db; this.sql = sql; }
  bind(...args: any[]) { this.params = args; return this; }
  async first<T>(): Promise<T | null> { return this.db._exec(this.sql, this.params, 'first') as any; }
  async all<T>(): Promise<{ results: T[] }> { return { results: this.db._exec(this.sql, this.params, 'all') as any }; }
  async run() { this.db._exec(this.sql, this.params, 'run'); return { success: true, meta: { changes: 1 } }; }
}

class MockDB {
  documents: any[] = [];
  rfqs: any[] = [];
  departments: any[] = [];
  companies: any[] = [];
  users: any[] = [];
  document_versions: any[] = [];
  department_tasks: any[] = [];
  batched: any[] = [];

  prepare(sql: string) { return new Stmt(this, sql); }
  async batch(stmts: any[]) {
    for (const s of stmts) { await s.run(); }
    return stmts.map(() => ({ success: true }));
  }

  _exec(sql: string, params: any[], mode: string): any {
    // Feature flag check
    if (sql.includes('use_dynamic_workflow') && sql.includes('companies')) {
      const id = params[0];
      const row = this.companies.find(c => c.id === id);
      return mode === 'first' ? row || null : [row].filter(Boolean);
    }

    // Template lookup (not used when flag is OFF, but needed for resolveDepartmentConfig)
    if (sql.includes('workflow_templates') && !sql.includes('workflow_template_steps')) {
      return mode === 'first' ? null : [];
    }
    if (sql.includes('workflow_template_steps')) {
      return mode === 'first' ? null : [];
    }

    // Department tasks lookup (permission check for dynamic workflow)
    if (sql.includes('rfq_department_tasks') && sql.includes('assigned_to')) {
      const rfqId = params[0];
      const companyId = params[1];
      const userId = params[2];
      // If there's a 4th param, it's the department access_type match (JOIN query)
      const deptAccessType = params[3] || null;
      const task = this.department_tasks.find(t =>
        t.rfq_id === rfqId && t.company_id === companyId && t.assigned_to === userId &&
        (!deptAccessType || t.dept_access_type === deptAccessType) &&
        t.status !== 'completed' && t.status !== 'rejected'
      );
      return mode === 'first' ? task || null : [task].filter(Boolean);
    }

    // RFQ lookup
    if (sql.includes('FROM rfqs') && sql.includes('id = ?') && sql.includes('company_id = ?')) {
      const [rfqId, companyId] = params;
      const rfq = this.rfqs.find(r => r.id === rfqId && r.company_id === companyId);
      return mode === 'first' ? rfq || null : [rfq].filter(Boolean);
    }

    // Document locked check
    if (sql.includes('FROM documents') && sql.includes('is_locked = 1') && sql.includes('source_type')) {
      const [rfqId, companyId, sourceType] = params;
      const locked = this.documents.find(d => d.rfq_id === rfqId && d.company_id === companyId && d.source_type === sourceType && d.is_locked === 1);
      return mode === 'first' ? locked || null : [locked].filter(Boolean);
    }

    // Document list (LEFT JOIN users — multiple docs)
    if (sql.includes('FROM documents d') && sql.includes('LEFT JOIN users') && sql.includes('source_type') && sql.includes('ORDER BY')) {
      const [rfqId, companyId, sourceType] = params;
      const docs = this.documents.filter(d => d.rfq_id === rfqId && d.company_id === companyId && d.source_type === sourceType);
      docs.forEach(d => { d.uploader_name = 'Test User'; });
      return mode === 'first' ? docs[0] || null : docs;
    }

    // Single document by ID (with LEFT JOIN users)
    if (sql.includes('FROM documents d') && sql.includes('LEFT JOIN users') && params.length === 1) {
      const doc = this.documents.find(d => d.id === params[0]);
      if (doc) doc.uploader_name = 'Test User';
      return mode === 'first' ? doc || null : [doc].filter(Boolean);
    }

    // Document fetch by id + rfq + company + source_type (SELECT *)
    if (sql.includes('FROM documents') && sql.includes('source_type') && params.length === 4) {
      const [docId, rfqId, companyId, sourceType] = params;
      const doc = this.documents.find(d => d.id === docId && d.rfq_id === rfqId && d.company_id === companyId && d.source_type === sourceType);
      return mode === 'first' ? doc || null : [doc].filter(Boolean);
    }

    // Department lookup
    if (sql.includes('FROM departments') && sql.includes('department_code')) {
      const [companyId, deptCode] = params;
      const dept = this.departments.find(d => d.company_id === companyId && d.department_code === deptCode);
      return mode === 'first' ? dept || null : [dept].filter(Boolean);
    }

    // Document versions lookup
    if (sql.includes('FROM document_versions') && sql.includes('document_id')) {
      const docId = params[0];
      const versions = this.document_versions.filter(v => v.document_id === docId);
      return mode === 'first' ? versions[0] || null : versions;
    }

    // INSERT/UPDATE/DELETE - track
    if (sql.startsWith('INSERT') || sql.startsWith('UPDATE') || sql.startsWith('DELETE')) {
      this.batched.push({ sql, params });
      return mode === 'first' ? null : [];
    }

    return mode === 'first' ? null : [];
  }
}

// ─── Mock R2 Storage ──────────────────────────────────────────────────────────

class MockStorage {
  objects: Map<string, ArrayBuffer> = new Map();
  async put(key: string, value: ArrayBuffer, _opts?: any) { this.objects.set(key, value); }
  async get(key: string) { const v = this.objects.get(key); return v ? { body: v } : null; }
  async delete(key: string) { this.objects.delete(key); }
}

// ─── Test Helpers ─────────────────────────────────────────────────────────────

const COMPANY_ID = 'company-test-1';
const RFQ_ID = 'rfq-test-1';

function makeUser(accessType: string) {
  // Map access_type to the user-id that has the matching department task
  const userIdMap: Record<string, string> = {
    manufacturing_engineering: 'user-mfg',
    tool_engineering: 'user-tool',
    material: 'user-mat',
    sourcing: 'user-src',
    admin: 'user-admin',
    business_development: 'user-bd',
  };
  return {
    id: userIdMap[accessType] || 'user-1',
    email: 'test@example.com',
    name: 'Test User',
    company_id: COMPANY_ID,
    access_type: accessType,
  };
}

function makeRequest(opts: { method?: string; body?: any; formData?: FormData }) {
  return {
    method: opts.method || 'GET',
    headers: new Map([['x-forwarded-for', '127.0.0.1']]),
    json: async () => opts.body,
    formData: async () => opts.formData,
  };
}

// ─── resolveDepartmentConfig Tests ────────────────────────────────────────────

describe('resolveDepartmentConfig — Resolution Logic', () => {
  let db: MockDB;

  beforeEach(() => {
    db = new MockDB();
    db.companies = [{ id: COMPANY_ID, use_dynamic_workflow: 1 }];
  });

  it('resolves all 4 known slugs regardless of feature flag', async () => {
    for (const slug of ['mfg-review', 'tool-eng-review', 'material-review', 'sourcing-review']) {
      const config = await resolveDepartmentConfig(db as any, COMPANY_ID, slug);
      expect(config, `${slug} should resolve`).not.toBeNull();
      expect(config!.access_type).toBeTruthy();
    }
  });

  it('returns null for unknown slug when flag is OFF', async () => {
    const config = await resolveDepartmentConfig(db as any, COMPANY_ID, 'unknown-dept');
    expect(config).toBeNull();
  });

  it('returns null for empty slug', async () => {
    const config = await resolveDepartmentConfig(db as any, COMPANY_ID, '');
    expect(config).toBeNull();
  });
});


// ─── GET Handler Tests ────────────────────────────────────────────────────────

describe('handleGET — All 4 Departments', () => {
  let db: MockDB;

  beforeEach(() => {
    db = new MockDB();
    db.companies = [{ id: COMPANY_ID, use_dynamic_workflow: 1 }];
    db.rfqs = [{ id: RFQ_ID, company_id: COMPANY_ID, status: 'parallel_review' }];
    db.documents = [
      { id: 'doc-1', rfq_id: RFQ_ID, company_id: COMPANY_ID, source_type: 'mfg_review', is_locked: 0, created_at: '2026-01-01' },
      { id: 'doc-2', rfq_id: RFQ_ID, company_id: COMPANY_ID, source_type: 'mfg_review', is_locked: 0, created_at: '2026-01-02' },
      { id: 'doc-3', rfq_id: RFQ_ID, company_id: COMPANY_ID, source_type: 'tool_eng_review', is_locked: 0, created_at: '2026-01-01' },
      { id: 'doc-4', rfq_id: RFQ_ID, company_id: COMPANY_ID, source_type: 'material_review', is_locked: 0, created_at: '2026-01-01' },
      { id: 'doc-5', rfq_id: RFQ_ID, company_id: COMPANY_ID, source_type: 'sourcing_review', is_locked: 0, created_at: '2026-01-01' },
    ];
  });

  const departments = [
    { slug: 'mfg-review', sourceType: 'mfg_review', expectedCount: 2 },
    { slug: 'tool-eng-review', sourceType: 'tool_eng_review', expectedCount: 1 },
    { slug: 'material-review', sourceType: 'material_review', expectedCount: 1 },
    { slug: 'sourcing-review', sourceType: 'sourcing_review', expectedCount: 1 },
  ];

  for (const dept of departments) {
    it(`returns documents for ${dept.slug}`, async () => {
      const response = await handleGET(db as any, {
        params: { id: RFQ_ID, department: dept.slug },
        locals: { user: makeUser('admin') },
      });
      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.documents).toHaveLength(dept.expectedCount);
      expect(data.validation.document_count).toBe(dept.expectedCount);
      expect(data.validation.is_satisfied).toBe(true);
      expect(data.rfq_status).toBe('parallel_review');
    });
  }

  it('returns 401 for unauthenticated user', async () => {
    const response = await handleGET(db as any, {
      params: { id: RFQ_ID, department: 'mfg-review' },
      locals: { user: null },
    });
    expect(response.status).toBe(401);
  });

  it('returns 404 for unknown department slug', async () => {
    const response = await handleGET(db as any, {
      params: { id: RFQ_ID, department: 'unknown-dept' },
      locals: { user: makeUser('admin') },
    });
    expect(response.status).toBe(404);
  });

  it('returns 404 for non-existent RFQ', async () => {
    const response = await handleGET(db as any, {
      params: { id: 'nonexistent-rfq', department: 'mfg-review' },
      locals: { user: makeUser('admin') },
    });
    expect(response.status).toBe(404);
  });

  it('reports is_locked = true when documents are locked', async () => {
    db.documents = [
      { id: 'doc-locked', rfq_id: RFQ_ID, company_id: COMPANY_ID, source_type: 'mfg_review', is_locked: 1, created_at: '2026-01-01' },
    ];
    const response = await handleGET(db as any, {
      params: { id: RFQ_ID, department: 'mfg-review' },
      locals: { user: makeUser('manufacturing_engineering') },
    });
    const data = await response.json();
    expect(data.validation.is_locked).toBe(true);
  });

  it('returns empty array with is_satisfied=false when no docs', async () => {
    db.documents = [];
    const response = await handleGET(db as any, {
      params: { id: RFQ_ID, department: 'mfg-review' },
      locals: { user: makeUser('admin') },
    });
    const data = await response.json();
    expect(data.documents).toHaveLength(0);
    expect(data.validation.is_satisfied).toBe(false);
    expect(data.validation.document_count).toBe(0);
  });
});


// ─── POST Handler Tests ───────────────────────────────────────────────────────

describe('handlePOST — Access Control & Validation', () => {
  let db: MockDB;
  let storage: MockStorage;

  beforeEach(() => {
    db = new MockDB();
    storage = new MockStorage();
    db.companies = [{ id: COMPANY_ID, use_dynamic_workflow: 1 }];
    db.rfqs = [{ id: RFQ_ID, company_id: COMPANY_ID, status: 'parallel_review' }];
    db.departments = [
      { id: 'dept-mfg', company_id: COMPANY_ID, department_code: 'MFG_ENG' },
      { id: 'dept-tool', company_id: COMPANY_ID, department_code: 'TOOL_ENG' },
      { id: 'dept-mat', company_id: COMPANY_ID, department_code: 'MATERIAL' },
      { id: 'dept-src', company_id: COMPANY_ID, department_code: 'SOURCING' },
    ];
    // Dynamic workflow: users must have active department tasks to upload documents.
    // Each task is for a user with a SPECIFIC access_type matching the department.
    // The mock matches by assigned_to + dept_access_type.
    db.department_tasks = [
      { rfq_id: RFQ_ID, company_id: COMPANY_ID, assigned_to: 'user-mfg', dept_access_type: 'manufacturing_engineering', status: 'in_progress' },
      { rfq_id: RFQ_ID, company_id: COMPANY_ID, assigned_to: 'user-tool', dept_access_type: 'tool_engineering', status: 'in_progress' },
      { rfq_id: RFQ_ID, company_id: COMPANY_ID, assigned_to: 'user-mat', dept_access_type: 'material', status: 'in_progress' },
      { rfq_id: RFQ_ID, company_id: COMPANY_ID, assigned_to: 'user-src', dept_access_type: 'sourcing', status: 'in_progress' },
    ];
    db.documents = [];
  });

  const accessTests = [
    { slug: 'mfg-review', allowed: 'manufacturing_engineering', denied: 'tool_engineering' },
    { slug: 'tool-eng-review', allowed: 'tool_engineering', denied: 'manufacturing_engineering' },
    { slug: 'material-review', allowed: 'material', denied: 'sourcing' },
    { slug: 'sourcing-review', allowed: 'sourcing', denied: 'material' },
  ];

  for (const test of accessTests) {
    it(`${test.slug}: allows ${test.allowed}`, async () => {
      const formData = new FormData();
      formData.append('file', new File(['test content'], 'test.pdf', { type: 'application/pdf' }));
      formData.append('document_name', 'Test Document');

      const response = await handlePOST(db as any, storage as any, {
        params: { id: RFQ_ID, department: test.slug },
        locals: { user: makeUser(test.allowed) },
        request: makeRequest({ formData }),
      });
      expect(response.status).toBe(201);
    });

    it(`${test.slug}: denies ${test.denied}`, async () => {
      const formData = new FormData();
      formData.append('file', new File(['test content'], 'test.pdf', { type: 'application/pdf' }));
      formData.append('document_name', 'Test Document');

      const response = await handlePOST(db as any, storage as any, {
        params: { id: RFQ_ID, department: test.slug },
        locals: { user: makeUser(test.denied) },
        request: makeRequest({ formData }),
      });
      expect(response.status).toBe(403);
    });
  }

  it('allows upload when user has active task regardless of RFQ status (dynamic workflow)', async () => {
    // Dynamic workflow: upload permission is tied to task status, not RFQ pipeline status.
    // A user with an active department task can upload even if RFQ status is not parallel_review.
    db.rfqs = [{ id: RFQ_ID, company_id: COMPANY_ID, status: 'new' }];
    const formData = new FormData();
    formData.append('file', new File(['data'], 'file.pdf', { type: 'application/pdf' }));
    formData.append('document_name', 'Doc');

    const response = await handlePOST(db as any, storage as any, {
      params: { id: RFQ_ID, department: 'mfg-review' },
      locals: { user: makeUser('manufacturing_engineering') },
      request: makeRequest({ formData }),
    });
    // Dynamic workflow allows upload if user has an active task
    expect(response.status).toBe(201);
  });

  it('rejects upload when documents are locked', async () => {
    db.documents = [
      { id: 'locked-doc', rfq_id: RFQ_ID, company_id: COMPANY_ID, source_type: 'mfg_review', is_locked: 1 },
    ];
    const formData = new FormData();
    formData.append('file', new File(['data'], 'file.pdf', { type: 'application/pdf' }));
    formData.append('document_name', 'Doc');

    const response = await handlePOST(db as any, storage as any, {
      params: { id: RFQ_ID, department: 'mfg-review' },
      locals: { user: makeUser('manufacturing_engineering') },
      request: makeRequest({ formData }),
    });
    expect(response.status).toBe(403);
    const data = await response.json();
    expect(data.error).toContain('locked');
  });

  it('rejects file with disallowed extension', async () => {
    const formData = new FormData();
    formData.append('file', new File(['data'], 'script.exe', { type: 'application/octet-stream' }));
    formData.append('document_name', 'Malicious');

    const response = await handlePOST(db as any, storage as any, {
      params: { id: RFQ_ID, department: 'mfg-review' },
      locals: { user: makeUser('manufacturing_engineering') },
      request: makeRequest({ formData }),
    });
    expect(response.status).toBe(400);
    const data = await response.json();
    expect(data.error).toContain('.exe');
  });

  it('rejects upload without document_name', async () => {
    const formData = new FormData();
    formData.append('file', new File(['data'], 'file.pdf', { type: 'application/pdf' }));

    const response = await handlePOST(db as any, storage as any, {
      params: { id: RFQ_ID, department: 'mfg-review' },
      locals: { user: makeUser('manufacturing_engineering') },
      request: makeRequest({ formData }),
    });
    expect(response.status).toBe(400);
    const data = await response.json();
    expect(data.error).toContain('document_name');
  });

  it('rejects upload without file', async () => {
    const formData = new FormData();
    formData.append('document_name', 'Doc Name');

    const response = await handlePOST(db as any, storage as any, {
      params: { id: RFQ_ID, department: 'mfg-review' },
      locals: { user: makeUser('manufacturing_engineering') },
      request: makeRequest({ formData }),
    });
    expect(response.status).toBe(400);
    const data = await response.json();
    expect(data.error).toContain('file');
  });
});


// ─── PUT Handler Tests ────────────────────────────────────────────────────────

describe('handlePUT — Replace Document', () => {
  let db: MockDB;
  let storage: MockStorage;

  beforeEach(() => {
    db = new MockDB();
    storage = new MockStorage();
    db.companies = [{ id: COMPANY_ID, use_dynamic_workflow: 1 }];
    db.rfqs = [{ id: RFQ_ID, company_id: COMPANY_ID, status: 'parallel_review' }];
    db.department_tasks = [
      { rfq_id: RFQ_ID, company_id: COMPANY_ID, assigned_to: 'user-mfg', dept_access_type: 'manufacturing_engineering', status: 'in_progress' },
      { rfq_id: RFQ_ID, company_id: COMPANY_ID, assigned_to: 'user-tool', dept_access_type: 'tool_engineering', status: 'in_progress' },
      { rfq_id: RFQ_ID, company_id: COMPANY_ID, assigned_to: 'user-mat', dept_access_type: 'material', status: 'in_progress' },
      { rfq_id: RFQ_ID, company_id: COMPANY_ID, assigned_to: 'user-src', dept_access_type: 'sourcing', status: 'in_progress' },
    ];
    db.documents = [
      { id: 'doc-1', rfq_id: RFQ_ID, company_id: COMPANY_ID, source_type: 'mfg_review', is_locked: 0, current_version: 1, document_name: 'Original', remarks: null },
      { id: 'doc-locked', rfq_id: RFQ_ID, company_id: COMPANY_ID, source_type: 'tool_eng_review', is_locked: 1, current_version: 1, document_name: 'Locked', remarks: null },
    ];
  });

  it('allows owner to replace with new file', async () => {
    const formData = new FormData();
    formData.append('document_id', 'doc-1');
    formData.append('file', new File(['new content'], 'updated.pdf', { type: 'application/pdf' }));
    formData.append('document_name', 'Updated Name');

    const response = await handlePUT(db as any, storage as any, {
      params: { id: RFQ_ID, department: 'mfg-review' },
      locals: { user: makeUser('manufacturing_engineering') },
      request: makeRequest({ formData }),
    });
    expect(response.status).toBe(200);
  });

  it('allows metadata-only update (no file)', async () => {
    const formData = new FormData();
    formData.append('document_id', 'doc-1');
    formData.append('document_name', 'New Title');
    formData.append('remarks', 'Updated remarks');

    const response = await handlePUT(db as any, storage as any, {
      params: { id: RFQ_ID, department: 'mfg-review' },
      locals: { user: makeUser('manufacturing_engineering') },
      request: makeRequest({ formData }),
    });
    expect(response.status).toBe(200);
  });

  it('denies non-owner department', async () => {
    const formData = new FormData();
    formData.append('document_id', 'doc-1');
    formData.append('document_name', 'Hacked');

    const response = await handlePUT(db as any, storage as any, {
      params: { id: RFQ_ID, department: 'mfg-review' },
      locals: { user: makeUser('sourcing') },
      request: makeRequest({ formData }),
    });
    expect(response.status).toBe(403);
  });

  it('rejects replace on locked document', async () => {
    const formData = new FormData();
    formData.append('document_id', 'doc-locked');
    formData.append('file', new File(['data'], 'new.pdf', { type: 'application/pdf' }));

    const response = await handlePUT(db as any, storage as any, {
      params: { id: RFQ_ID, department: 'tool-eng-review' },
      locals: { user: makeUser('tool_engineering') },
      request: makeRequest({ formData }),
    });
    expect(response.status).toBe(403);
    const data = await response.json();
    expect(data.error).toContain('locked');
  });

  it('requires document_id', async () => {
    const formData = new FormData();
    formData.append('document_name', 'Missing ID');

    const response = await handlePUT(db as any, storage as any, {
      params: { id: RFQ_ID, department: 'mfg-review' },
      locals: { user: makeUser('manufacturing_engineering') },
      request: makeRequest({ formData }),
    });
    expect(response.status).toBe(400);
  });

  it('returns 404 for non-existent document', async () => {
    const formData = new FormData();
    formData.append('document_id', 'nonexistent');

    const response = await handlePUT(db as any, storage as any, {
      params: { id: RFQ_ID, department: 'mfg-review' },
      locals: { user: makeUser('manufacturing_engineering') },
      request: makeRequest({ formData }),
    });
    expect(response.status).toBe(404);
  });
});

// ─── DELETE Handler Tests ─────────────────────────────────────────────────────

describe('handleDELETE — Remove Document', () => {
  let db: MockDB;
  let storage: MockStorage;

  beforeEach(() => {
    db = new MockDB();
    storage = new MockStorage();
    db.companies = [{ id: COMPANY_ID, use_dynamic_workflow: 1 }];
    db.rfqs = [{ id: RFQ_ID, company_id: COMPANY_ID, status: 'parallel_review' }];
    db.department_tasks = [
      { rfq_id: RFQ_ID, company_id: COMPANY_ID, assigned_to: 'user-mfg', dept_access_type: 'manufacturing_engineering', status: 'in_progress' },
      { rfq_id: RFQ_ID, company_id: COMPANY_ID, assigned_to: 'user-tool', dept_access_type: 'tool_engineering', status: 'in_progress' },
      { rfq_id: RFQ_ID, company_id: COMPANY_ID, assigned_to: 'user-mat', dept_access_type: 'material', status: 'in_progress' },
      { rfq_id: RFQ_ID, company_id: COMPANY_ID, assigned_to: 'user-src', dept_access_type: 'sourcing', status: 'in_progress' },
    ];
    db.documents = [
      { id: 'doc-del', rfq_id: RFQ_ID, company_id: COMPANY_ID, source_type: 'sourcing_review', is_locked: 0, original_name: 'quote.pdf', document_name: 'Supplier Quote' },
    ];
    db.document_versions = [
      { id: 'v1', document_id: 'doc-del', storage_path: 'docs/co/rfq/sourcing-review/doc-del_v1.pdf' },
    ];
  });

  it('allows owner to delete unlocked document', async () => {
    const response = await handleDELETE(db as any, storage as any, {
      params: { id: RFQ_ID, department: 'sourcing-review' },
      locals: { user: makeUser('sourcing') },
      request: makeRequest({ body: { document_id: 'doc-del' } }),
    });
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.success).toBe(true);
    expect(data.deleted_id).toBe('doc-del');
  });

  it('denies non-owner department', async () => {
    const response = await handleDELETE(db as any, storage as any, {
      params: { id: RFQ_ID, department: 'sourcing-review' },
      locals: { user: makeUser('manufacturing_engineering') },
      request: makeRequest({ body: { document_id: 'doc-del' } }),
    });
    expect(response.status).toBe(403);
  });

  it('rejects delete on locked document', async () => {
    // Add a locked document to trigger the batch lock check
    db.documents.push(
      { id: 'doc-locked', rfq_id: RFQ_ID, company_id: COMPANY_ID, source_type: 'sourcing_review', is_locked: 1, original_name: 'locked.pdf', document_name: 'Locked Doc' },
    );
    const response = await handleDELETE(db as any, storage as any, {
      params: { id: RFQ_ID, department: 'sourcing-review' },
      locals: { user: makeUser('sourcing') },
      request: makeRequest({ body: { document_id: 'doc-locked' } }),
    });
    expect(response.status).toBe(403);
    const data = await response.json();
    expect(data.error).toContain('locked');
  });

  it('requires document_id in body', async () => {
    const response = await handleDELETE(db as any, storage as any, {
      params: { id: RFQ_ID, department: 'sourcing-review' },
      locals: { user: makeUser('sourcing') },
      request: makeRequest({ body: {} }),
    });
    expect(response.status).toBe(400);
  });

  it('returns 404 for non-existent document', async () => {
    const response = await handleDELETE(db as any, storage as any, {
      params: { id: RFQ_ID, department: 'sourcing-review' },
      locals: { user: makeUser('sourcing') },
      request: makeRequest({ body: { document_id: 'ghost-doc' } }),
    });
    expect(response.status).toBe(404);
  });
});

// ─── Cross-Department Isolation ───────────────────────────────────────────────

describe('Cross-Department Isolation — No Data Leakage', () => {
  let db: MockDB;

  beforeEach(() => {
    db = new MockDB();
    db.companies = [{ id: COMPANY_ID, use_dynamic_workflow: 1 }];
    db.rfqs = [{ id: RFQ_ID, company_id: COMPANY_ID, status: 'parallel_review' }];
    db.documents = [
      { id: 'doc-mfg', rfq_id: RFQ_ID, company_id: COMPANY_ID, source_type: 'mfg_review', is_locked: 0, created_at: '2026-01-01' },
      { id: 'doc-tool', rfq_id: RFQ_ID, company_id: COMPANY_ID, source_type: 'tool_eng_review', is_locked: 0, created_at: '2026-01-01' },
      { id: 'doc-mat', rfq_id: RFQ_ID, company_id: COMPANY_ID, source_type: 'material_review', is_locked: 0, created_at: '2026-01-01' },
      { id: 'doc-src', rfq_id: RFQ_ID, company_id: COMPANY_ID, source_type: 'sourcing_review', is_locked: 0, created_at: '2026-01-01' },
    ];
  });

  it('mfg-review only returns mfg_review documents', async () => {
    const response = await handleGET(db as any, {
      params: { id: RFQ_ID, department: 'mfg-review' },
      locals: { user: makeUser('admin') },
    });
    const data = await response.json();
    expect(data.documents).toHaveLength(1);
    expect(data.documents[0].id).toBe('doc-mfg');
  });

  it('tool-eng-review only returns tool_eng_review documents', async () => {
    const response = await handleGET(db as any, {
      params: { id: RFQ_ID, department: 'tool-eng-review' },
      locals: { user: makeUser('admin') },
    });
    const data = await response.json();
    expect(data.documents).toHaveLength(1);
    expect(data.documents[0].id).toBe('doc-tool');
  });

  it('material-review only returns material_review documents', async () => {
    const response = await handleGET(db as any, {
      params: { id: RFQ_ID, department: 'material-review' },
      locals: { user: makeUser('admin') },
    });
    const data = await response.json();
    expect(data.documents).toHaveLength(1);
    expect(data.documents[0].id).toBe('doc-mat');
  });

  it('sourcing-review only returns sourcing_review documents', async () => {
    const response = await handleGET(db as any, {
      params: { id: RFQ_ID, department: 'sourcing-review' },
      locals: { user: makeUser('admin') },
    });
    const data = await response.json();
    expect(data.documents).toHaveLength(1);
    expect(data.documents[0].id).toBe('doc-src');
  });

  it('manufacturing_engineering cannot delete sourcing documents', async () => {
    const response = await handleDELETE(db as any, new MockStorage() as any, {
      params: { id: RFQ_ID, department: 'sourcing-review' },
      locals: { user: makeUser('manufacturing_engineering') },
      request: makeRequest({ body: { document_id: 'doc-src' } }),
    });
    expect(response.status).toBe(403);
  });
});
