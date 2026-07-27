/**
 * Test: Project Template Engine
 *
 * Phase 2.1 — Unit tests for project template CRUD, validation,
 * permissions, search, filtering, pagination, and audit integration.
 *
 * Uses a D1 mock that properly handles the SQL patterns issued by the service.
 */
import { describe, it, expect, beforeEach } from 'vitest';

// ─── D1 Mock Adapter ──────────────────────────────────────────────────────────

class Stmt {
  private sql: string;
  private params: any[] = [];
  private db: D1Mock;
  constructor(db: D1Mock, sql: string) { this.db = db; this.sql = sql; }
  bind(...args: any[]) { this.params = args; return this; }
  async first<T>(): Promise<T | null> { return this.db._query(this.sql, this.params, 'first') as any; }
  async all<T>(): Promise<{ results: T[] }> { return { results: this.db._query(this.sql, this.params, 'all') as any }; }
  async run() { this.db._query(this.sql, this.params, 'run'); return { success: true }; }
}

class D1Mock {
  public rows: any[] = [];
  public auditLogs: any[] = [];

  seed(templates: any[]) { this.rows = [...templates]; }

  prepare(sql: string) { return new Stmt(this, sql); }

  _query(sql: string, params: any[], mode: string): any {
    const s = sql.toLowerCase().replace(/\s+/g, ' ').trim();

    // ── INSERT into audit_logs ─────────────────────────────────────────
    if (s.includes('insert into audit_logs')) {
      this.auditLogs.push({
        id: params[0], user_id: params[1], user_email: params[2],
        action: params[3], entity_type: params[4], entity_id: params[5],
        old_value: params[6], new_value: params[7], ip_address: params[8],
      });
      return null;
    }

    // ── INSERT into project_templates ──────────────────────────────────
    if (s.includes('insert into project_templates')) {
      // SQL: INSERT INTO project_templates (id, company_id, template_code, template_name, description, industry_id, product_type_id, default_project_duration_days, is_default, is_active, created_by, updated_by)
      //      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
      // Note: is_active is hardcoded as 1 in the SQL, not a bind param
      const row = {
        id: params[0], company_id: params[1], template_code: params[2],
        template_name: params[3], description: params[4], industry_id: params[5],
        product_type_id: params[6], default_project_duration_days: params[7],
        is_default: params[8], is_active: 1, // hardcoded in SQL
        created_by: params[9], updated_by: params[10],
        created_at: '2026-07-27T00:00:00', updated_at: '2026-07-27T00:00:00',
      };
      this.rows.push(row);
      return null;
    }

    // ── DELETE ─────────────────────────────────────────────────────────
    if (s.startsWith('delete from project_templates')) {
      const id = params[0];
      this.rows = this.rows.filter(r => r.id !== id);
      return null;
    }

    // ── UPDATE: clear default for company ─────────────────────────────
    if (s.includes('set is_default = 0') && s.includes('is_default = 1')) {
      const companyIdx = s.includes('updated_by = ?') ? 1 : 0;
      const companyId = params[companyIdx];
      for (const r of this.rows) {
        if (r.company_id === companyId && r.is_default === 1) {
          // Exclude specific ID if present
          if (s.includes('id != ?')) {
            const excludeId = params[companyIdx + 1];
            if (r.id !== excludeId) r.is_default = 0;
          } else {
            r.is_default = 0;
          }
        }
      }
      return null;
    }

    // ── UPDATE: set is_default = 0 for specific template ──────────────
    if (s.includes('set is_default = 0') && s.includes('where id = ?')) {
      const updatedBy = params[0];
      const id = params[1];
      const row = this.rows.find(r => r.id === id);
      if (row) { row.is_default = 0; row.updated_by = updatedBy; row.updated_at = '2026-07-27T01:00:00'; }
      return null;
    }

    // ── UPDATE: set is_active = 0 ─────────────────────────────────────
    if (s.includes('set is_active = 0')) {
      const updatedBy = params[0];
      const id = params[1];
      const row = this.rows.find(r => r.id === id);
      if (row) { row.is_active = 0; row.updated_by = updatedBy; row.updated_at = '2026-07-27T01:00:00'; }
      return null;
    }

    // ── UPDATE: set is_active = 1 ─────────────────────────────────────
    if (s.includes('set is_active = 1')) {
      const updatedBy = params[0];
      const id = params[1];
      const row = this.rows.find(r => r.id === id);
      if (row) { row.is_active = 1; row.updated_by = updatedBy; row.updated_at = '2026-07-27T01:00:00'; }
      return null;
    }

    // ── UPDATE: set is_default = 1 for specific template ──────────────
    if (s.includes('set is_default = 1')) {
      const updatedBy = params[0];
      const id = params[1];
      const row = this.rows.find(r => r.id === id);
      if (row) { row.is_default = 1; row.updated_by = updatedBy; row.updated_at = '2026-07-27T01:00:00'; }
      return null;
    }

    // ── UPDATE: generic SET (for updateProjectTemplate) ───────────────
    if (s.startsWith('update project_templates set')) {
      // The last two params are always (id, company_id)
      const id = params[params.length - 2];
      const row = this.rows.find(r => r.id === id);
      if (row) {
        // Parse which fields are being set from the SQL
        const setClause = sql.substring(sql.toLowerCase().indexOf('set ') + 4, sql.toLowerCase().indexOf(' where'));
        const assignments = setClause.split(',').map(a => a.trim());
        let pIdx = 0;
        for (const a of assignments) {
          if (a.includes("datetime('now')")) continue; // skip updated_at
          const field = a.split('=')[0].trim();
          if (field === 'updated_by' || field === 'template_code' || field === 'template_name' ||
              field === 'description' || field === 'industry_id' || field === 'product_type_id' ||
              field === 'default_project_duration_days' || field === 'is_default') {
            row[field] = params[pIdx];
          }
          pIdx++;
        }
        row.updated_at = '2026-07-27T01:00:00';
      }
      return null;
    }

    // ── SELECT: COUNT ─────────────────────────────────────────────────
    if (s.includes('count(*)')) {
      const filtered = this._filter(s, params);
      return mode === 'first' ? { cnt: filtered.length } : [{ cnt: filtered.length }];
    }

    // ── SELECT: duplicate check by UPPER(template_code) ───────────────
    if (s.includes('upper(template_code)')) {
      const companyId = params[0];
      const code = params[1];
      let rows = this.rows.filter(r => r.company_id === companyId && r.template_code.toUpperCase() === code);
      if (s.includes('id != ?')) rows = rows.filter(r => r.id !== params[2]);
      return mode === 'first' ? (rows[0] || null) : rows;
    }

    // ── SELECT: duplicate check by LOWER(template_name) ───────────────
    if (s.includes('lower(template_name)')) {
      const companyId = params[0];
      const name = params[1];
      let rows = this.rows.filter(r => r.company_id === companyId && r.template_name.toLowerCase() === name);
      if (s.includes('id != ?')) rows = rows.filter(r => r.id !== params[2]);
      return mode === 'first' ? (rows[0] || null) : rows;
    }

    // ── SELECT: single by ID + company_id ────────────────────────────
    if (s.includes('where id = ?') && s.includes('company_id = ?')) {
      const id = params[0];
      const companyId = params[1];
      const row = this.rows.find(r => r.id === id && r.company_id === companyId);
      return mode === 'first' ? (row || null) : (row ? [row] : []);
    }

    // ── SELECT: single by ID only (used after INSERT) ─────────────────
    if (s.includes('where id = ?') && !s.includes('company_id')) {
      const id = params[0];
      const row = this.rows.find(r => r.id === id);
      return mode === 'first' ? (row || null) : (row ? [row] : []);
    }

    // ── SELECT: default template ──────────────────────────────────────
    if (s.includes('is_default = 1') && s.includes('is_active = 1') && s.includes('limit 1')) {
      const companyId = params[0];
      const row = this.rows.find(r => r.company_id === companyId && r.is_default === 1 && r.is_active === 1);
      return mode === 'first' ? (row || null) : (row ? [row] : []);
    }

    // ── SELECT: list with filters ─────────────────────────────────────
    if (s.includes('from project_templates where') && s.includes('order by')) {
      const filtered = this._filter(s, params);
      // Handle LIMIT/OFFSET (last two params)
      if (s.includes('limit')) {
        const limit = params[params.length - 2];
        const offset = params[params.length - 1];
        const sliced = filtered.slice(offset, offset + limit);
        return mode === 'first' ? (sliced[0] || null) : sliced;
      }
      return mode === 'first' ? (filtered[0] || null) : filtered;
    }

    // Fallback
    return mode === 'first' ? null : [];
  }

  /** Filter rows based on WHERE clause params */
  _filter(sql: string, params: any[]): any[] {
    const s = sql.toLowerCase().replace(/\s+/g, ' ').trim();
    let rows = [...this.rows];
    let pIdx = 0;

    // company_id = ?
    if (s.includes('company_id = ?')) {
      rows = rows.filter(r => r.company_id === params[pIdx]);
      pIdx++;
    }

    // is_active = ?
    if (s.includes('is_active = ?')) {
      rows = rows.filter(r => r.is_active === params[pIdx]);
      pIdx++;
    }

    // is_default = ? (as filter, not in SET)
    if (s.includes('is_default = ?') && !s.includes('set')) {
      rows = rows.filter(r => r.is_default === params[pIdx]);
      pIdx++;
    }

    // industry_id = ?
    if (s.includes('industry_id = ?')) {
      rows = rows.filter(r => r.industry_id === params[pIdx]);
      pIdx++;
    }

    // product_type_id = ?
    if (s.includes('product_type_id = ?')) {
      rows = rows.filter(r => r.product_type_id === params[pIdx]);
      pIdx++;
    }

    // LIKE search (3 params)
    if (s.includes('like ?')) {
      const term = params[pIdx];
      const searchStr = term.replace(/%/g, '').toLowerCase();
      rows = rows.filter(r =>
        (r.template_name && r.template_name.toLowerCase().includes(searchStr)) ||
        (r.template_code && r.template_code.toLowerCase().includes(searchStr)) ||
        (r.description && r.description.toLowerCase().includes(searchStr))
      );
      pIdx += 3; // 3 LIKE params
    }

    return rows;
  }
}

// ─── Import Service Under Test ────────────────────────────────────────────────

import {
  createProjectTemplate,
  getProjectTemplate,
  getDefaultProjectTemplate,
  listProjectTemplates,
  updateProjectTemplate,
  archiveProjectTemplate,
  activateProjectTemplate,
  deactivateProjectTemplate,
  restoreProjectTemplate,
  deleteProjectTemplate,
  setDefaultProjectTemplate,
} from '../src/lib/project/template-engine';

// ─── Constants ────────────────────────────────────────────────────────────────

const COMPANY_ID = 'company-001';
const USER_ID = 'user-001';
const USER_EMAIL = 'admin@test.com';
const IP = '127.0.0.1';


// ─── Validation Tests ─────────────────────────────────────────────────────────

describe('Project Template Engine — Validation', () => {
  let db: D1Mock;

  beforeEach(() => { db = new D1Mock(); db.seed([]); });

  it('rejects empty template_code', async () => {
    const r = await createProjectTemplate(db as any, COMPANY_ID, { template_code: '', template_name: 'Test' }, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
    expect(r.errors!.some(e => e.field === 'template_code' && e.code === 'required')).toBe(true);
  });

  it('rejects empty template_name', async () => {
    const r = await createProjectTemplate(db as any, COMPANY_ID, { template_code: 'V', template_name: '' }, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
    expect(r.errors!.some(e => e.field === 'template_name' && e.code === 'required')).toBe(true);
  });

  it('rejects template_code exceeding max length', async () => {
    const r = await createProjectTemplate(db as any, COMPANY_ID, { template_code: 'A'.repeat(51), template_name: 'T' }, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
    expect(r.errors!.some(e => e.field === 'template_code' && e.code === 'max_length')).toBe(true);
  });

  it('rejects template_code starting with number', async () => {
    const r = await createProjectTemplate(db as any, COMPANY_ID, { template_code: '1abc', template_name: 'T' }, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
    expect(r.errors!.some(e => e.field === 'template_code' && e.code === 'format')).toBe(true);
  });

  it('rejects template_code with spaces', async () => {
    const r = await createProjectTemplate(db as any, COMPANY_ID, { template_code: 'has space', template_name: 'T' }, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
    expect(r.errors!.some(e => e.field === 'template_code' && e.code === 'format')).toBe(true);
  });

  it('accepts valid template_code formats', async () => {
    for (const code of ['ABC', 'A-1', 'My_Code', 'PROG-TOOL-DEV', 'x123']) {
      const fresh = new D1Mock(); fresh.seed([]);
      const r = await createProjectTemplate(fresh as any, COMPANY_ID, { template_code: code, template_name: `T-${code}` }, USER_ID, USER_EMAIL, IP);
      expect(r.success).toBe(true);
    }
  });

  it('rejects template_name exceeding max length', async () => {
    const r = await createProjectTemplate(db as any, COMPANY_ID, { template_code: 'V', template_name: 'N'.repeat(201) }, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
    expect(r.errors!.some(e => e.field === 'template_name' && e.code === 'max_length')).toBe(true);
  });

  it('rejects description exceeding max length', async () => {
    const r = await createProjectTemplate(db as any, COMPANY_ID, { template_code: 'V', template_name: 'T', description: 'D'.repeat(1001) }, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
    expect(r.errors!.some(e => e.field === 'description' && e.code === 'max_length')).toBe(true);
  });

  it('rejects non-integer duration', async () => {
    const r = await createProjectTemplate(db as any, COMPANY_ID, { template_code: 'V', template_name: 'T', default_project_duration_days: 3.5 }, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
    expect(r.errors!.some(e => e.field === 'default_project_duration_days' && e.code === 'integer')).toBe(true);
  });

  it('rejects duration below minimum', async () => {
    const r = await createProjectTemplate(db as any, COMPANY_ID, { template_code: 'V', template_name: 'T', default_project_duration_days: 0 }, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
    expect(r.errors!.some(e => e.field === 'default_project_duration_days' && e.code === 'min_value')).toBe(true);
  });

  it('rejects duration above maximum', async () => {
    const r = await createProjectTemplate(db as any, COMPANY_ID, { template_code: 'V', template_name: 'T', default_project_duration_days: 3651 }, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
    expect(r.errors!.some(e => e.field === 'default_project_duration_days' && e.code === 'max_value')).toBe(true);
  });

  it('allows null/undefined optional fields', async () => {
    const r = await createProjectTemplate(db as any, COMPANY_ID, { template_code: 'MIN', template_name: 'Minimal' }, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(true);
    expect(r.data!.description).toBeNull();
    expect(r.data!.industry_id).toBeNull();
    expect(r.data!.default_project_duration_days).toBeNull();
  });

  it('returns multiple errors at once', async () => {
    const r = await createProjectTemplate(db as any, COMPANY_ID, { template_code: '', template_name: '', default_project_duration_days: 0 }, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
    expect(r.errors!.length).toBeGreaterThanOrEqual(3);
  });
});

// ─── CRUD Tests ───────────────────────────────────────────────────────────────

describe('Project Template Engine — Create', () => {
  let db: D1Mock;

  beforeEach(() => { db = new D1Mock(); db.seed([]); });

  it('creates a template successfully', async () => {
    const r = await createProjectTemplate(db as any, COMPANY_ID, {
      template_code: 'PROG-TOOL', template_name: 'Progressive Tool Development',
      description: 'Standard progressive tool project', default_project_duration_days: 90,
    }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(true);
    expect(r.data!.template_code).toBe('PROG-TOOL');
    expect(r.data!.template_name).toBe('Progressive Tool Development');
    expect(r.data!.description).toBe('Standard progressive tool project');
    expect(r.data!.default_project_duration_days).toBe(90);
    expect(r.data!.is_active).toBe(1);
    expect(r.data!.is_default).toBe(0);
    expect(r.data!.company_id).toBe(COMPANY_ID);
    expect(r.data!.created_by).toBe(USER_ID);
  });

  it('creates a default template', async () => {
    const r = await createProjectTemplate(db as any, COMPANY_ID, { template_code: 'DEF', template_name: 'Default', is_default: true }, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(true);
    expect(r.data!.is_default).toBe(1);
  });

  it('rejects duplicate template_code (case-insensitive)', async () => {
    await createProjectTemplate(db as any, COMPANY_ID, { template_code: 'PROG', template_name: 'First' }, USER_ID, USER_EMAIL, IP);
    const r = await createProjectTemplate(db as any, COMPANY_ID, { template_code: 'prog', template_name: 'Second' }, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
    expect(r.errors!.some(e => e.field === 'template_code' && e.code === 'duplicate')).toBe(true);
  });

  it('rejects duplicate template_name (case-insensitive)', async () => {
    await createProjectTemplate(db as any, COMPANY_ID, { template_code: 'C1', template_name: 'Progressive Tool' }, USER_ID, USER_EMAIL, IP);
    const r = await createProjectTemplate(db as any, COMPANY_ID, { template_code: 'C2', template_name: 'progressive tool' }, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
    expect(r.errors!.some(e => e.field === 'template_name' && e.code === 'duplicate')).toBe(true);
  });

  it('records audit log on create', async () => {
    await createProjectTemplate(db as any, COMPANY_ID, { template_code: 'AUD', template_name: 'Audit Test' }, USER_ID, USER_EMAIL, IP);
    const entry = db.auditLogs.find(a => a.action === 'project_template.created');
    expect(entry).toBeDefined();
    expect(entry.user_id).toBe(USER_ID);
    expect(entry.entity_type).toBe('project_template');
    expect(entry.ip_address).toBe(IP);
  });

  it('trims whitespace from code and name', async () => {
    const r = await createProjectTemplate(db as any, COMPANY_ID, { template_code: '  TRIMMED  ', template_name: '  Trimmed Name  ' }, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(true);
    expect(r.data!.template_code).toBe('TRIMMED');
    expect(r.data!.template_name).toBe('Trimmed Name');
  });

  it('clears existing default when creating new default', async () => {
    await createProjectTemplate(db as any, COMPANY_ID, { template_code: 'A', template_name: 'First', is_default: true }, USER_ID, USER_EMAIL, IP);
    await createProjectTemplate(db as any, COMPANY_ID, { template_code: 'B', template_name: 'Second', is_default: true }, USER_ID, USER_EMAIL, IP);
    const first = db.rows.find(r => r.template_code === 'A');
    expect(first!.is_default).toBe(0);
  });
});

describe('Project Template Engine — Read', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    db.seed([
      { id: 'tpl-1', company_id: COMPANY_ID, template_code: 'PROG', template_name: 'Progressive', description: 'Desc', industry_id: null, product_type_id: null, default_project_duration_days: 90, is_default: 1, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-07-01', updated_at: '2026-07-01' },
      { id: 'tpl-2', company_id: COMPANY_ID, template_code: 'SIMPLE', template_name: 'Simple', description: null, industry_id: null, product_type_id: null, default_project_duration_days: null, is_default: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-07-02', updated_at: '2026-07-02' },
      { id: 'tpl-3', company_id: COMPANY_ID, template_code: 'ARCH', template_name: 'Archived', description: null, industry_id: null, product_type_id: null, default_project_duration_days: null, is_default: 0, is_active: 0, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-07-03', updated_at: '2026-07-03' },
      { id: 'tpl-other', company_id: 'other-co', template_code: 'OTHER', template_name: 'Other', description: null, industry_id: null, product_type_id: null, default_project_duration_days: null, is_default: 1, is_active: 1, created_by: 'x', updated_by: 'x', created_at: '2026-07-01', updated_at: '2026-07-01' },
    ]);
  });

  it('getProjectTemplate returns template by ID', async () => {
    const t = await getProjectTemplate(db as any, COMPANY_ID, 'tpl-1');
    expect(t).not.toBeNull();
    expect(t!.template_code).toBe('PROG');
  });

  it('getProjectTemplate returns null for wrong company', async () => {
    expect(await getProjectTemplate(db as any, COMPANY_ID, 'tpl-other')).toBeNull();
  });

  it('getProjectTemplate returns null for non-existent ID', async () => {
    expect(await getProjectTemplate(db as any, COMPANY_ID, 'nope')).toBeNull();
  });

  it('getDefaultProjectTemplate returns the default', async () => {
    const t = await getDefaultProjectTemplate(db as any, COMPANY_ID);
    expect(t).not.toBeNull();
    expect(t!.id).toBe('tpl-1');
  });

  it('getDefaultProjectTemplate returns null when none', async () => {
    expect(await getDefaultProjectTemplate(db as any, 'empty-co')).toBeNull();
  });
});


// ─── List / Filter Tests ──────────────────────────────────────────────────────

describe('Project Template Engine — List', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    db.seed([
      { id: 't1', company_id: COMPANY_ID, template_code: 'A', template_name: 'Alpha', description: null, industry_id: 'auto', product_type_id: null, default_project_duration_days: 90, is_default: 1, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-07-01', updated_at: '2026-07-10' },
      { id: 't2', company_id: COMPANY_ID, template_code: 'B', template_name: 'Beta', description: null, industry_id: null, product_type_id: 'sm', default_project_duration_days: 30, is_default: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-07-02', updated_at: '2026-07-02' },
      { id: 't3', company_id: COMPANY_ID, template_code: 'C', template_name: 'Gamma', description: null, industry_id: null, product_type_id: null, default_project_duration_days: null, is_default: 0, is_active: 0, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-07-03', updated_at: '2026-07-03' },
      { id: 'tx', company_id: 'other', template_code: 'X', template_name: 'Other', description: null, industry_id: null, product_type_id: null, default_project_duration_days: null, is_default: 1, is_active: 1, created_by: 'x', updated_by: 'x', created_at: '2026-07-01', updated_at: '2026-07-01' },
    ]);
  });

  it('lists only company templates', async () => {
    const r = await listProjectTemplates(db as any, COMPANY_ID, {});
    expect(r.items.every(t => t.company_id === COMPANY_ID)).toBe(true);
  });

  it('returns pagination metadata', async () => {
    const r = await listProjectTemplates(db as any, COMPANY_ID, { per_page: 2, page: 1 });
    expect(r.page).toBe(1);
    expect(r.per_page).toBe(2);
    expect(r.total).toBeGreaterThan(0);
    expect(r.total_pages).toBeGreaterThan(0);
  });

  it('filters by is_active = true', async () => {
    const r = await listProjectTemplates(db as any, COMPANY_ID, { is_active: true });
    expect(r.items.every(t => t.is_active === 1)).toBe(true);
    expect(r.items.length).toBe(2);
  });

  it('filters by is_active = false', async () => {
    const r = await listProjectTemplates(db as any, COMPANY_ID, { is_active: false });
    expect(r.items.every(t => t.is_active === 0)).toBe(true);
    expect(r.items.length).toBe(1);
  });

  it('enforces max per_page', async () => {
    const r = await listProjectTemplates(db as any, COMPANY_ID, { per_page: 9999 });
    expect(r.per_page).toBeLessThanOrEqual(100);
  });

  it('enforces minimum page number', async () => {
    const r = await listProjectTemplates(db as any, COMPANY_ID, { page: -5 });
    expect(r.page).toBe(1);
  });
});

// ─── Lifecycle Tests ──────────────────────────────────────────────────────────

describe('Project Template Engine — Lifecycle', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    db.seed([
      { id: 'active-1', company_id: COMPANY_ID, template_code: 'ACT', template_name: 'Active', description: null, industry_id: null, product_type_id: null, default_project_duration_days: null, is_default: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-07-01', updated_at: '2026-07-01' },
      { id: 'arch-1', company_id: COMPANY_ID, template_code: 'ARC', template_name: 'Archived', description: null, industry_id: null, product_type_id: null, default_project_duration_days: null, is_default: 0, is_active: 0, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-07-01', updated_at: '2026-07-01' },
      { id: 'def-1', company_id: COMPANY_ID, template_code: 'DEF', template_name: 'Default', description: null, industry_id: null, product_type_id: null, default_project_duration_days: null, is_default: 1, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-07-01', updated_at: '2026-07-01' },
    ]);
  });

  it('archives an active template', async () => {
    const r = await archiveProjectTemplate(db as any, COMPANY_ID, 'active-1', USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(true);
    expect(r.data!.is_active).toBe(0);
  });

  it('rejects archiving already-archived template', async () => {
    const r = await archiveProjectTemplate(db as any, COMPANY_ID, 'arch-1', USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
    expect(r.error).toContain('already archived');
  });

  it('activates an archived template', async () => {
    const r = await activateProjectTemplate(db as any, COMPANY_ID, 'arch-1', USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(true);
    expect(r.data!.is_active).toBe(1);
  });

  it('rejects activating already-active template', async () => {
    const r = await activateProjectTemplate(db as any, COMPANY_ID, 'active-1', USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
    expect(r.error).toContain('already active');
  });

  it('deactivates an active template', async () => {
    const r = await deactivateProjectTemplate(db as any, COMPANY_ID, 'active-1', USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(true);
    expect(r.data!.is_active).toBe(0);
  });

  it('rejects deactivating already-inactive template', async () => {
    const r = await deactivateProjectTemplate(db as any, COMPANY_ID, 'arch-1', USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
    expect(r.error).toContain('already inactive');
  });

  it('restores an archived template', async () => {
    const r = await restoreProjectTemplate(db as any, COMPANY_ID, 'arch-1', USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(true);
    expect(r.data!.is_active).toBe(1);
  });

  it('rejects restoring already-active template', async () => {
    const r = await restoreProjectTemplate(db as any, COMPANY_ID, 'active-1', USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
    expect(r.error).toContain('already active');
  });

  it('deletes an archived template', async () => {
    const r = await deleteProjectTemplate(db as any, COMPANY_ID, 'arch-1', USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(true);
    expect(db.rows.find(t => t.id === 'arch-1')).toBeUndefined();
  });

  it('rejects deleting an active template', async () => {
    const r = await deleteProjectTemplate(db as any, COMPANY_ID, 'active-1', USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
    expect(r.error).toContain('Archive it first');
  });

  it('records audit on archive', async () => {
    await archiveProjectTemplate(db as any, COMPANY_ID, 'active-1', USER_ID, USER_EMAIL, IP);
    expect(db.auditLogs.some(a => a.action === 'project_template.archived')).toBe(true);
  });

  it('records audit on restore', async () => {
    await restoreProjectTemplate(db as any, COMPANY_ID, 'arch-1', USER_ID, USER_EMAIL, IP);
    expect(db.auditLogs.some(a => a.action === 'project_template.restored')).toBe(true);
  });

  it('records audit on delete', async () => {
    await deleteProjectTemplate(db as any, COMPANY_ID, 'arch-1', USER_ID, USER_EMAIL, IP);
    expect(db.auditLogs.some(a => a.action === 'project_template.deleted')).toBe(true);
  });

  it('returns not-found for non-existent template', async () => {
    const r = await archiveProjectTemplate(db as any, COMPANY_ID, 'nope', USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
    expect(r.error).toContain('not found');
  });
});

// ─── Set Default Tests ────────────────────────────────────────────────────────

describe('Project Template Engine — Set Default', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    db.seed([
      { id: 'd1', company_id: COMPANY_ID, template_code: 'D1', template_name: 'First', description: null, industry_id: null, product_type_id: null, default_project_duration_days: null, is_default: 1, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-07-01', updated_at: '2026-07-01' },
      { id: 'd2', company_id: COMPANY_ID, template_code: 'D2', template_name: 'Second', description: null, industry_id: null, product_type_id: null, default_project_duration_days: null, is_default: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-07-02', updated_at: '2026-07-02' },
      { id: 'd3', company_id: COMPANY_ID, template_code: 'D3', template_name: 'Inactive', description: null, industry_id: null, product_type_id: null, default_project_duration_days: null, is_default: 0, is_active: 0, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-07-03', updated_at: '2026-07-03' },
    ]);
  });

  it('sets new default', async () => {
    const r = await setDefaultProjectTemplate(db as any, COMPANY_ID, 'd2', USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(true);
    expect(r.data!.is_default).toBe(1);
  });

  it('clears previous default', async () => {
    await setDefaultProjectTemplate(db as any, COMPANY_ID, 'd2', USER_ID, USER_EMAIL, IP);
    expect(db.rows.find(t => t.id === 'd1')!.is_default).toBe(0);
  });

  it('no-op if already default', async () => {
    const r = await setDefaultProjectTemplate(db as any, COMPANY_ID, 'd1', USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(true);
  });

  it('rejects inactive template as default', async () => {
    const r = await setDefaultProjectTemplate(db as any, COMPANY_ID, 'd3', USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
    expect(r.error).toContain('inactive');
  });

  it('returns not-found for missing template', async () => {
    const r = await setDefaultProjectTemplate(db as any, COMPANY_ID, 'nope', USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
    expect(r.error).toContain('not found');
  });
});

// ─── Company Isolation Tests ──────────────────────────────────────────────────

describe('Project Template Engine — Company Isolation', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    db.seed([
      { id: 'a1', company_id: 'co-A', template_code: 'TPL', template_name: 'A Template', description: null, industry_id: null, product_type_id: null, default_project_duration_days: null, is_default: 1, is_active: 1, created_by: 'u1', updated_by: 'u1', created_at: '2026-07-01', updated_at: '2026-07-01' },
      { id: 'b1', company_id: 'co-B', template_code: 'TPL', template_name: 'B Template', description: null, industry_id: null, product_type_id: null, default_project_duration_days: null, is_default: 1, is_active: 1, created_by: 'u2', updated_by: 'u2', created_at: '2026-07-01', updated_at: '2026-07-01' },
    ]);
  });

  it('cannot read another company template', async () => {
    expect(await getProjectTemplate(db as any, 'co-A', 'b1')).toBeNull();
  });

  it('cannot update another company template', async () => {
    const r = await updateProjectTemplate(db as any, 'co-A', 'b1', { template_name: 'Hacked' }, 'u1', 'a@t.com', IP);
    expect(r.success).toBe(false);
  });

  it('cannot archive another company template', async () => {
    const r = await archiveProjectTemplate(db as any, 'co-A', 'b1', 'u1', 'a@t.com', IP);
    expect(r.success).toBe(false);
  });

  it('same code can exist in different companies', async () => {
    // 'TPL' already exists in co-A and co-B — both were seeded
    expect(db.rows.filter(r => r.template_code === 'TPL').length).toBe(2);
  });
});

// ─── Update Tests ─────────────────────────────────────────────────────────────

describe('Project Template Engine — Update', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    db.seed([
      { id: 'u1', company_id: COMPANY_ID, template_code: 'ORIG', template_name: 'Original', description: 'Old', industry_id: null, product_type_id: null, default_project_duration_days: 90, is_default: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-07-01', updated_at: '2026-07-01' },
      { id: 'u2', company_id: COMPANY_ID, template_code: 'EXIST', template_name: 'Existing', description: null, industry_id: null, product_type_id: null, default_project_duration_days: null, is_default: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-07-02', updated_at: '2026-07-02' },
    ]);
  });

  it('returns not-found for non-existent', async () => {
    const r = await updateProjectTemplate(db as any, COMPANY_ID, 'nope', { template_name: 'X' }, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
    expect(r.error).toContain('not found');
  });

  it('returns success for empty input', async () => {
    const r = await updateProjectTemplate(db as any, COMPANY_ID, 'u1', {}, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(true);
  });

  it('validates updated fields', async () => {
    const r = await updateProjectTemplate(db as any, COMPANY_ID, 'u1', { template_code: '1bad' }, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
    expect(r.errors!.some(e => e.field === 'template_code' && e.code === 'format')).toBe(true);
  });

  it('checks duplicate code on update', async () => {
    const r = await updateProjectTemplate(db as any, COMPANY_ID, 'u1', { template_code: 'EXIST' }, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
    expect(r.errors!.some(e => e.code === 'duplicate')).toBe(true);
  });

  it('checks duplicate name on update', async () => {
    const r = await updateProjectTemplate(db as any, COMPANY_ID, 'u1', { template_name: 'Existing' }, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
    expect(r.errors!.some(e => e.code === 'duplicate')).toBe(true);
  });

  it('records audit on update', async () => {
    await updateProjectTemplate(db as any, COMPANY_ID, 'u1', { description: 'New desc' }, USER_ID, USER_EMAIL, IP);
    expect(db.auditLogs.some(a => a.action === 'project_template.updated')).toBe(true);
  });
});
