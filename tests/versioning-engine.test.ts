/**
 * Test: Project Template Versioning Engine
 *
 * Phase 2.4 — Unit tests for version lifecycle, history, publishing,
 * comparison, duplication, restore, and audit integration.
 *
 * Uses a D1 mock that handles the SQL patterns issued by versioning-engine.ts.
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
  public templates: any[] = [];
  public milestones: any[] = [];
  public auditLogs: any[] = [];
  private uuidCounter = 0;

  constructor() {
    // Mock crypto.randomUUID
    const self = this;
    if (typeof globalThis.crypto === 'undefined') {
      (globalThis as any).crypto = { randomUUID: () => `uuid-${++self.uuidCounter}` };
    } else if (!globalThis.crypto.randomUUID) {
      (globalThis.crypto as any).randomUUID = () => `uuid-${++self.uuidCounter}`;
    }
  }

  seed(templates: any[], milestones: any[] = []) {
    this.templates = [...templates];
    this.milestones = [...milestones];
    this.auditLogs = [];
    this.uuidCounter = 0;
  }

  prepare(sql: string) { return new Stmt(this, sql); }

  _query(sql: string, params: any[], mode: string): any {
    const s = sql.toLowerCase().replace(/\s+/g, ' ').trim();

    // ── INSERT into audit_logs
    if (s.includes('insert into audit_logs')) {
      this.auditLogs.push({ action: params[3], entity_type: params[4], entity_id: params[5] });
      return null;
    }

    // ── INSERT into project_templates
    if (s.includes('insert into project_templates')) {
      const row = {
        id: params[0], company_id: params[1], template_code: params[2],
        template_name: params[3], description: params[4], industry_id: params[5],
        product_type_id: params[6], default_project_duration_days: params[7],
        is_default: 0, is_active: 1,
        created_by: params[8], updated_by: params[9],
        version_number: params[10], version_status: 'draft',
        parent_template_id: params[11], previous_version_id: params[12],
        published_at: null, published_by: null, version_notes: params[13],
        created_at: '2026-07-28T00:00:00', updated_at: '2026-07-28T00:00:00',
      };
      this.templates.push(row);
      return null;
    }

    // ── INSERT into project_template_milestones
    if (s.includes('insert into project_template_milestones')) {
      const row = {
        id: params[0], company_id: params[1], project_template_id: params[2],
        sequence_no: params[3], milestone_code: params[4], milestone_name: params[5],
        description: params[6], category: params[7], is_required: params[8],
        estimated_duration_days: params[9], sort_order: params[10],
        is_active: 1, created_by: params[11], updated_by: params[12],
      };
      this.milestones.push(row);
      return null;
    }

    // ── SELECT MAX(version_number)
    if (s.includes('max(version_number)')) {
      const parentId = params[0];
      const family = this.templates.filter(t => t.parent_template_id === parentId);
      const maxVer = family.length > 0 ? Math.max(...family.map(t => t.version_number)) : null;
      return mode === 'first' ? { max_ver: maxVer } : [{ max_ver: maxVer }];
    }

    // ── SELECT: version_status GROUP BY (counts)
    if (s.includes('group by version_status')) {
      const parentId = params[0];
      const companyId = params[1];
      const family = this.templates.filter(t => t.parent_template_id === parentId && t.company_id === companyId);
      const counts: Record<string, number> = {};
      for (const t of family) {
        counts[t.version_status] = (counts[t.version_status] || 0) + 1;
      }
      const results = Object.entries(counts).map(([version_status, cnt]) => ({ version_status, cnt }));
      return mode === 'first' ? (results[0] || null) : results;
    }

    // ── SELECT: published version check (has published)
    if (s.includes('select') && s.includes("version_status = 'published'") && s.includes('parent_template_id = ?') && !s.includes('order by')) {
      const parentId = params[0];
      let rows = this.templates.filter(t => t.parent_template_id === parentId && t.version_status === 'published');
      if (s.includes('id != ?')) rows = rows.filter(t => t.id !== params[1]);
      return mode === 'first' ? (rows[0] || null) : rows;
    }

    // ── SELECT: latest published (with ORDER BY version_number DESC LIMIT 1)
    if (s.includes("version_status = 'published'") && s.includes('order by version_number desc') && s.includes('limit 1')) {
      const parentId = params[0];
      const companyId = params[1];
      const rows = this.templates
        .filter(t => t.parent_template_id === parentId && t.company_id === companyId && t.version_status === 'published')
        .sort((a, b) => b.version_number - a.version_number);
      return mode === 'first' ? (rows[0] || null) : rows;
    }

    // ── SELECT: version history (ORDER BY version_number DESC, parent + company)
    if (s.includes('parent_template_id = ?') && s.includes('company_id = ?') && s.includes('order by version_number desc') && !s.includes("version_status = 'published'")) {
      const parentId = params[0];
      const companyId = params[1];
      const rows = this.templates
        .filter(t => t.parent_template_id === parentId && t.company_id === companyId)
        .sort((a, b) => b.version_number - a.version_number);
      return mode === 'first' ? (rows[0] || null) : rows;
    }

    // ── SELECT: version by parent + company + version_number
    if (s.includes('parent_template_id = ?') && s.includes('company_id = ?') && s.includes('version_number = ?')) {
      const parentId = params[0];
      const companyId = params[1];
      const vNum = params[2];
      const row = this.templates.find(t => t.parent_template_id === parentId && t.company_id === companyId && t.version_number === vNum);
      return mode === 'first' ? (row || null) : (row ? [row] : []);
    }

    // ── SELECT: milestones for template (comparison/copy)
    if (s.includes('from project_template_milestones') && s.includes('project_template_id = ?')) {
      const templateId = params[0];
      const rows = this.milestones.filter(m => m.project_template_id === templateId && m.is_active === 1)
        .sort((a, b) => a.sort_order - b.sort_order);
      return mode === 'first' ? (rows[0] || null) : rows;
    }

    // ── UPDATE: archive existing published versions
    if (s.includes("set version_status = 'archived'") && s.includes("version_status = 'published'") && s.includes('parent_template_id = ?')) {
      const userId = params[0];
      const parentId = params[1];
      const excludeId = params[2];
      for (const t of this.templates) {
        if (t.parent_template_id === parentId && t.version_status === 'published' && t.id !== excludeId) {
          t.version_status = 'archived';
          t.updated_by = userId;
          t.updated_at = '2026-07-28T01:00:00';
        }
      }
      return null;
    }

    // ── UPDATE: publish version
    if (s.includes("set version_status = 'published'")) {
      const userId = params[0];
      const versionNotes = params[1];
      const updatedBy = params[2];
      const id = params[3];
      const row = this.templates.find(t => t.id === id);
      if (row) {
        row.version_status = 'published';
        row.published_at = '2026-07-28T01:00:00';
        row.published_by = userId;
        row.version_notes = versionNotes;
        row.updated_by = updatedBy;
        row.updated_at = '2026-07-28T01:00:00';
      }
      return null;
    }

    // ── UPDATE: archive single version
    if (s.includes("set version_status = 'archived'") && s.includes('where id = ?') && !s.includes('parent_template_id')) {
      const userId = params[0];
      const id = params[1];
      const row = this.templates.find(t => t.id === id);
      if (row) { row.version_status = 'archived'; row.updated_by = userId; row.updated_at = '2026-07-28T01:00:00'; }
      return null;
    }

    // ── UPDATE: deprecate version
    if (s.includes("set version_status = 'deprecated'")) {
      const versionNotes = params[0];
      const userId = params[1];
      const id = params[2];
      const row = this.templates.find(t => t.id === id);
      if (row) { row.version_status = 'deprecated'; row.version_notes = versionNotes; row.updated_by = userId; row.updated_at = '2026-07-28T01:00:00'; }
      return null;
    }

    // ── UPDATE: restore version to draft
    if (s.includes("set version_status = 'draft'")) {
      const userId = params[0];
      const id = params[1];
      const row = this.templates.find(t => t.id === id);
      if (row) { row.version_status = 'draft'; row.updated_by = userId; row.updated_at = '2026-07-28T01:00:00'; }
      return null;
    }

    // ── SELECT: by id + company_id (get single versioned template)
    if (s.includes('where id = ?') && s.includes('company_id = ?')) {
      const id = params[0];
      const companyId = params[1];
      const row = this.templates.find(t => t.id === id && t.company_id === companyId);
      return mode === 'first' ? (row || null) : (row ? [row] : []);
    }

    // ── SELECT: by id only
    if (s.includes('where id = ?')) {
      const id = params[0];
      const row = this.templates.find(t => t.id === id);
      return mode === 'first' ? (row || null) : (row ? [row] : []);
    }

    // Fallback
    return mode === 'first' ? null : [];
  }
}

// ─── Import Service Under Test ────────────────────────────────────────────────

import {
  createNewVersion,
  publishVersion,
  archiveVersion,
  deprecateVersion,
  restoreVersion,
  getVersionHistory,
  getVersionStatusCounts,
  compareVersions,
  getLatestPublishedVersion,
  duplicateVersion,
  getVersion,
  getVersionByNumber,
} from '../src/lib/project/versioning-engine';

// ─── Constants ────────────────────────────────────────────────────────────────

const COMPANY_ID = 'company-001';
const USER_ID = 'user-001';
const USER_EMAIL = 'admin@test.com';
const IP = '127.0.0.1';

function makeTemplate(overrides: any = {}): any {
  return {
    id: 'tpl-v1',
    company_id: COMPANY_ID,
    template_code: 'TPL-001',
    template_name: 'Test Template',
    description: 'A test template',
    industry_id: null,
    product_type_id: null,
    default_project_duration_days: 30,
    is_default: 1,
    is_active: 1,
    created_by: USER_ID,
    updated_by: USER_ID,
    created_at: '2026-07-27T00:00:00',
    updated_at: '2026-07-27T00:00:00',
    version_number: 1,
    version_status: 'published',
    parent_template_id: 'tpl-v1',
    previous_version_id: null,
    published_at: '2026-07-27T00:00:00',
    published_by: USER_ID,
    version_notes: null,
    ...overrides,
  };
}

function makeMilestone(overrides: any = {}): any {
  return {
    id: 'ms-001',
    company_id: COMPANY_ID,
    project_template_id: 'tpl-v1',
    sequence_no: 1,
    milestone_code: 'MS-001',
    milestone_name: 'First Milestone',
    description: null,
    category: null,
    is_required: 1,
    estimated_duration_days: 5,
    sort_order: 1,
    is_active: 1,
    created_by: USER_ID,
    updated_by: USER_ID,
    ...overrides,
  };
}



// ─── Create New Version Tests ─────────────────────────────────────────────────

describe('Versioning Engine — Create New Version', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    db.seed([makeTemplate()], [makeMilestone()]);
  });

  it('creates a new draft version from existing template', async () => {
    const r = await createNewVersion(db as any, COMPANY_ID, {
      source_template_id: 'tpl-v1',
    }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(true);
    expect(r.data!.version_number).toBe(2);
    expect(r.data!.version_status).toBe('draft');
    expect(r.data!.parent_template_id).toBe('tpl-v1');
    expect(r.data!.previous_version_id).toBe('tpl-v1');
  });

  it('copies milestones from source template', async () => {
    await createNewVersion(db as any, COMPANY_ID, {
      source_template_id: 'tpl-v1',
    }, USER_ID, USER_EMAIL, IP);

    // New milestone should be created for the new template
    const newTemplateId = db.templates[1].id;
    const copiedMilestones = db.milestones.filter(m => m.project_template_id === newTemplateId);
    expect(copiedMilestones.length).toBe(1);
    expect(copiedMilestones[0].milestone_code).toBe('MS-001');
    expect(copiedMilestones[0].milestone_name).toBe('First Milestone');
  });

  it('accepts version notes', async () => {
    const r = await createNewVersion(db as any, COMPANY_ID, {
      source_template_id: 'tpl-v1',
      version_notes: 'Adding new milestone for QC',
    }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(true);
    expect(r.data!.version_notes).toBe('Adding new milestone for QC');
  });

  it('rejects empty source_template_id', async () => {
    const r = await createNewVersion(db as any, COMPANY_ID, {
      source_template_id: '',
    }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(false);
    expect(r.errors![0].field).toBe('source_template_id');
  });

  it('rejects non-existent source template', async () => {
    const r = await createNewVersion(db as any, COMPANY_ID, {
      source_template_id: 'non-existent',
    }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(false);
    expect(r.error).toContain('not found');
  });

  it('rejects version notes exceeding max length', async () => {
    const r = await createNewVersion(db as any, COMPANY_ID, {
      source_template_id: 'tpl-v1',
      version_notes: 'x'.repeat(2001),
    }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(false);
    expect(r.errors![0].field).toBe('version_notes');
  });

  it('increments version number sequentially', async () => {
    // Create v2
    await createNewVersion(db as any, COMPANY_ID, { source_template_id: 'tpl-v1' }, USER_ID, USER_EMAIL, IP);
    // Create v3
    const r = await createNewVersion(db as any, COMPANY_ID, { source_template_id: 'tpl-v1' }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(true);
    expect(r.data!.version_number).toBe(3);
  });

  it('logs audit event on version creation', async () => {
    await createNewVersion(db as any, COMPANY_ID, { source_template_id: 'tpl-v1' }, USER_ID, USER_EMAIL, IP);

    expect(db.auditLogs.length).toBe(1);
    expect(db.auditLogs[0].action).toBe('template_version.created');
  });

  it('creates version from non-v1 source', async () => {
    // Add a v2
    db.templates.push(makeTemplate({ id: 'tpl-v2', version_number: 2, version_status: 'draft', previous_version_id: 'tpl-v1' }));

    const r = await createNewVersion(db as any, COMPANY_ID, { source_template_id: 'tpl-v2' }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(true);
    expect(r.data!.version_number).toBe(3);
    expect(r.data!.previous_version_id).toBe('tpl-v2');
    expect(r.data!.parent_template_id).toBe('tpl-v1');
  });
});



// ─── Publish Version Tests ────────────────────────────────────────────────────

describe('Versioning Engine — Publish Version', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    db.seed([
      makeTemplate(),
      makeTemplate({ id: 'tpl-v2', version_number: 2, version_status: 'draft', previous_version_id: 'tpl-v1', published_at: null, published_by: null }),
    ]);
  });

  it('publishes a draft version', async () => {
    const r = await publishVersion(db as any, COMPANY_ID, { template_id: 'tpl-v2' }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(true);
    expect(r.data!.version_status).toBe('published');
    expect(r.data!.published_at).toBeTruthy();
    expect(r.data!.published_by).toBe(USER_ID);
  });

  it('archives previously published version on publish', async () => {
    await publishVersion(db as any, COMPANY_ID, { template_id: 'tpl-v2' }, USER_ID, USER_EMAIL, IP);

    const v1 = db.templates.find(t => t.id === 'tpl-v1');
    expect(v1.version_status).toBe('archived');
  });

  it('rejects publishing an already published version', async () => {
    const r = await publishVersion(db as any, COMPANY_ID, { template_id: 'tpl-v1' }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(false);
    expect(r.error).toContain('published');
  });

  it('rejects publishing an archived version', async () => {
    db.templates[1].version_status = 'archived';
    const r = await publishVersion(db as any, COMPANY_ID, { template_id: 'tpl-v2' }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(false);
    expect(r.error).toContain('Only drafts');
  });

  it('rejects publishing a deprecated version', async () => {
    db.templates[1].version_status = 'deprecated';
    const r = await publishVersion(db as any, COMPANY_ID, { template_id: 'tpl-v2' }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(false);
  });

  it('rejects empty template_id', async () => {
    const r = await publishVersion(db as any, COMPANY_ID, { template_id: '' }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(false);
    expect(r.errors![0].field).toBe('template_id');
  });

  it('rejects non-existent template_id', async () => {
    const r = await publishVersion(db as any, COMPANY_ID, { template_id: 'xyz' }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(false);
    expect(r.error).toContain('not found');
  });

  it('accepts version notes on publish', async () => {
    const r = await publishVersion(db as any, COMPANY_ID, { template_id: 'tpl-v2', version_notes: 'Release notes' }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(true);
    expect(r.data!.version_notes).toBe('Release notes');
  });

  it('logs audit event on publish', async () => {
    await publishVersion(db as any, COMPANY_ID, { template_id: 'tpl-v2' }, USER_ID, USER_EMAIL, IP);

    const publishLog = db.auditLogs.find(l => l.action === 'template_version.published');
    expect(publishLog).toBeTruthy();
  });
});



// ─── Archive Version Tests ────────────────────────────────────────────────────

describe('Versioning Engine — Archive Version', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    db.seed([makeTemplate()]);
  });

  it('archives a published version', async () => {
    const r = await archiveVersion(db as any, COMPANY_ID, { template_id: 'tpl-v1' }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(true);
    expect(r.data!.version_status).toBe('archived');
  });

  it('archives a draft version', async () => {
    db.templates[0].version_status = 'draft';
    const r = await archiveVersion(db as any, COMPANY_ID, { template_id: 'tpl-v1' }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(true);
    expect(r.data!.version_status).toBe('archived');
  });

  it('rejects archiving a deprecated version', async () => {
    db.templates[0].version_status = 'deprecated';
    const r = await archiveVersion(db as any, COMPANY_ID, { template_id: 'tpl-v1' }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(false);
  });

  it('rejects archiving an already archived version', async () => {
    db.templates[0].version_status = 'archived';
    const r = await archiveVersion(db as any, COMPANY_ID, { template_id: 'tpl-v1' }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(false);
  });

  it('logs audit event on archive', async () => {
    await archiveVersion(db as any, COMPANY_ID, { template_id: 'tpl-v1' }, USER_ID, USER_EMAIL, IP);

    expect(db.auditLogs[0].action).toBe('template_version.archived');
  });
});

// ─── Deprecate Version Tests ──────────────────────────────────────────────────

describe('Versioning Engine — Deprecate Version', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    db.seed([makeTemplate()]);
  });

  it('deprecates a published version', async () => {
    const r = await deprecateVersion(db as any, COMPANY_ID, { template_id: 'tpl-v1' }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(true);
    expect(r.data!.version_status).toBe('deprecated');
  });

  it('rejects deprecating a draft version', async () => {
    db.templates[0].version_status = 'draft';
    const r = await deprecateVersion(db as any, COMPANY_ID, { template_id: 'tpl-v1' }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(false);
    expect(r.error).toContain('Only published');
  });

  it('rejects deprecating an archived version', async () => {
    db.templates[0].version_status = 'archived';
    const r = await deprecateVersion(db as any, COMPANY_ID, { template_id: 'tpl-v1' }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(false);
  });

  it('accepts deprecation notes', async () => {
    const r = await deprecateVersion(db as any, COMPANY_ID, {
      template_id: 'tpl-v1',
      version_notes: 'Replaced by v2',
    }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(true);
    expect(r.data!.version_notes).toBe('Replaced by v2');
  });

  it('logs audit event on deprecate', async () => {
    await deprecateVersion(db as any, COMPANY_ID, { template_id: 'tpl-v1' }, USER_ID, USER_EMAIL, IP);

    expect(db.auditLogs[0].action).toBe('template_version.deprecated');
  });
});

// ─── Restore Version Tests ────────────────────────────────────────────────────

describe('Versioning Engine — Restore Version', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    db.seed([makeTemplate({ version_status: 'archived' })]);
  });

  it('restores an archived version to draft', async () => {
    const r = await restoreVersion(db as any, COMPANY_ID, { template_id: 'tpl-v1' }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(true);
    expect(r.data!.version_status).toBe('draft');
  });

  it('rejects restoring a published version', async () => {
    db.templates[0].version_status = 'published';
    const r = await restoreVersion(db as any, COMPANY_ID, { template_id: 'tpl-v1' }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(false);
  });

  it('rejects restoring a deprecated version (terminal state)', async () => {
    db.templates[0].version_status = 'deprecated';
    const r = await restoreVersion(db as any, COMPANY_ID, { template_id: 'tpl-v1' }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(false);
  });

  it('rejects restoring a draft version', async () => {
    db.templates[0].version_status = 'draft';
    const r = await restoreVersion(db as any, COMPANY_ID, { template_id: 'tpl-v1' }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(false);
  });

  it('logs audit event on restore', async () => {
    await restoreVersion(db as any, COMPANY_ID, { template_id: 'tpl-v1' }, USER_ID, USER_EMAIL, IP);

    expect(db.auditLogs[0].action).toBe('template_version.restored');
  });
});



// ─── Version History Tests ────────────────────────────────────────────────────

describe('Versioning Engine — Version History', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    db.seed([
      makeTemplate(),
      makeTemplate({ id: 'tpl-v2', version_number: 2, version_status: 'draft', previous_version_id: 'tpl-v1' }),
      makeTemplate({ id: 'tpl-v3', version_number: 3, version_status: 'archived', previous_version_id: 'tpl-v2' }),
    ]);
  });

  it('returns all versions for a template family', async () => {
    const r = await getVersionHistory(db as any, COMPANY_ID, 'tpl-v1');

    expect(r.success).toBe(true);
    expect(r.data!.length).toBe(3);
  });

  it('returns versions in descending order (newest first)', async () => {
    const r = await getVersionHistory(db as any, COMPANY_ID, 'tpl-v1');

    expect(r.data![0].version_number).toBe(3);
    expect(r.data![1].version_number).toBe(2);
    expect(r.data![2].version_number).toBe(1);
  });

  it('returns history when queried from any version in family', async () => {
    const r = await getVersionHistory(db as any, COMPANY_ID, 'tpl-v2');

    expect(r.success).toBe(true);
    expect(r.data!.length).toBe(3);
  });

  it('returns error for non-existent template', async () => {
    const r = await getVersionHistory(db as any, COMPANY_ID, 'non-existent');

    expect(r.success).toBe(false);
    expect(r.error).toContain('not found');
  });
});

// ─── Version Status Counts Tests ──────────────────────────────────────────────

describe('Versioning Engine — Version Status Counts', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    db.seed([
      makeTemplate(),
      makeTemplate({ id: 'tpl-v2', version_number: 2, version_status: 'draft', previous_version_id: 'tpl-v1' }),
      makeTemplate({ id: 'tpl-v3', version_number: 3, version_status: 'archived', previous_version_id: 'tpl-v2' }),
      makeTemplate({ id: 'tpl-v4', version_number: 4, version_status: 'deprecated', previous_version_id: 'tpl-v3' }),
    ]);
  });

  it('returns correct counts per status', async () => {
    const r = await getVersionStatusCounts(db as any, COMPANY_ID, 'tpl-v1');

    expect(r.success).toBe(true);
    expect(r.data!.total).toBe(4);
    expect(r.data!.published).toBe(1);
    expect(r.data!.draft).toBe(1);
    expect(r.data!.archived).toBe(1);
    expect(r.data!.deprecated).toBe(1);
  });

  it('returns error for non-existent template', async () => {
    const r = await getVersionStatusCounts(db as any, COMPANY_ID, 'non-existent');

    expect(r.success).toBe(false);
  });
});

// ─── Compare Versions Tests ───────────────────────────────────────────────────

describe('Versioning Engine — Compare Versions', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    db.seed(
      [
        makeTemplate(),
        makeTemplate({ id: 'tpl-v2', version_number: 2, version_status: 'draft', template_name: 'Updated Template', description: 'New description', previous_version_id: 'tpl-v1' }),
      ],
      [
        makeMilestone({ id: 'ms-001', project_template_id: 'tpl-v1' }),
        makeMilestone({ id: 'ms-002', project_template_id: 'tpl-v2', milestone_name: 'Updated Milestone' }),
        makeMilestone({ id: 'ms-003', project_template_id: 'tpl-v2', milestone_code: 'MS-NEW', milestone_name: 'New Milestone', sequence_no: 2, sort_order: 2 }),
      ],
    );
  });

  it('compares two versions and identifies template-level changes', async () => {
    const r = await compareVersions(db as any, COMPANY_ID, 'tpl-v1', 'tpl-v2', USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(true);
    const diff = r.data!.differences;
    const nameChange = diff.find(d => d.field === 'template_name');
    expect(nameChange).toBeTruthy();
    expect(nameChange!.type).toBe('changed');
    expect(nameChange!.old_value).toBe('Test Template');
    expect(nameChange!.new_value).toBe('Updated Template');
  });

  it('identifies added milestones', async () => {
    const r = await compareVersions(db as any, COMPANY_ID, 'tpl-v1', 'tpl-v2', USER_ID, USER_EMAIL, IP);

    const addedMs = r.data!.differences.find(d => d.field === 'milestone.MS-NEW' && d.type === 'added');
    expect(addedMs).toBeTruthy();
  });

  it('identifies changed milestones', async () => {
    const r = await compareVersions(db as any, COMPANY_ID, 'tpl-v1', 'tpl-v2', USER_ID, USER_EMAIL, IP);

    const changedMs = r.data!.differences.find(d => d.field === 'milestone.MS-001' && d.type === 'changed');
    expect(changedMs).toBeTruthy();
  });

  it('rejects comparing versions from different families', async () => {
    db.templates.push(makeTemplate({ id: 'other-tpl', parent_template_id: 'other-tpl' }));
    const r = await compareVersions(db as any, COMPANY_ID, 'tpl-v1', 'other-tpl', USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(false);
    expect(r.error).toContain('different template families');
  });

  it('rejects comparing non-existent versions', async () => {
    const r = await compareVersions(db as any, COMPANY_ID, 'tpl-v1', 'non-existent', USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(false);
    expect(r.error).toContain('not found');
  });

  it('returns empty differences for identical versions', async () => {
    const r = await compareVersions(db as any, COMPANY_ID, 'tpl-v1', 'tpl-v1', USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(true);
    expect(r.data!.differences.length).toBe(0);
  });

  it('logs audit event on comparison', async () => {
    await compareVersions(db as any, COMPANY_ID, 'tpl-v1', 'tpl-v2', USER_ID, USER_EMAIL, IP);

    const compareLog = db.auditLogs.find(l => l.action === 'template_version.compared');
    expect(compareLog).toBeTruthy();
  });
});

// ─── Latest Published Version Tests ───────────────────────────────────────────

describe('Versioning Engine — Latest Published Version', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    db.seed([
      makeTemplate(),
      makeTemplate({ id: 'tpl-v2', version_number: 2, version_status: 'draft', previous_version_id: 'tpl-v1' }),
    ]);
  });

  it('returns the published version', async () => {
    const r = await getLatestPublishedVersion(db as any, COMPANY_ID, 'tpl-v1');

    expect(r.success).toBe(true);
    expect(r.data).toBeTruthy();
    expect(r.data!.version_number).toBe(1);
    expect(r.data!.version_status).toBe('published');
  });

  it('returns null when no published version exists', async () => {
    db.templates[0].version_status = 'archived';
    const r = await getLatestPublishedVersion(db as any, COMPANY_ID, 'tpl-v1');

    expect(r.success).toBe(true);
    expect(r.data).toBeNull();
  });

  it('returns error for non-existent template', async () => {
    const r = await getLatestPublishedVersion(db as any, COMPANY_ID, 'non-existent');

    expect(r.success).toBe(false);
  });
});

// ─── Duplicate Version Tests ──────────────────────────────────────────────────

describe('Versioning Engine — Duplicate Version', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    db.seed([makeTemplate()], [makeMilestone()]);
  });

  it('creates a new draft from any version', async () => {
    const r = await duplicateVersion(db as any, COMPANY_ID, 'tpl-v1', 'Duplicated for testing', USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(true);
    expect(r.data!.version_status).toBe('draft');
    expect(r.data!.version_notes).toBe('Duplicated for testing');
  });

  it('copies milestones when duplicating', async () => {
    await duplicateVersion(db as any, COMPANY_ID, 'tpl-v1', null, USER_ID, USER_EMAIL, IP);

    const newId = db.templates[1].id;
    const copied = db.milestones.filter(m => m.project_template_id === newId);
    expect(copied.length).toBe(1);
  });
});

// ─── Get Version / Get Version By Number Tests ────────────────────────────────

describe('Versioning Engine — Get Version', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    db.seed([
      makeTemplate(),
      makeTemplate({ id: 'tpl-v2', version_number: 2, version_status: 'draft', previous_version_id: 'tpl-v1' }),
    ]);
  });

  it('returns version by ID', async () => {
    const r = await getVersion(db as any, COMPANY_ID, 'tpl-v1');

    expect(r).toBeTruthy();
    expect(r!.version_number).toBe(1);
  });

  it('returns null for non-existent ID', async () => {
    const r = await getVersion(db as any, COMPANY_ID, 'xyz');

    expect(r).toBeNull();
  });

  it('returns version by family + version number', async () => {
    const r = await getVersionByNumber(db as any, COMPANY_ID, 'tpl-v1', 2);

    expect(r).toBeTruthy();
    expect(r!.id).toBe('tpl-v2');
  });

  it('returns null for non-existent version number', async () => {
    const r = await getVersionByNumber(db as any, COMPANY_ID, 'tpl-v1', 99);

    expect(r).toBeNull();
  });
});

// ─── Company Isolation Tests ──────────────────────────────────────────────────

describe('Versioning Engine — Company Isolation', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    db.seed([makeTemplate()]);
  });

  it('cannot access templates from another company', async () => {
    const r = await getVersion(db as any, 'other-company', 'tpl-v1');
    expect(r).toBeNull();
  });

  it('cannot create version from another company template', async () => {
    const r = await createNewVersion(db as any, 'other-company', { source_template_id: 'tpl-v1' }, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
  });

  it('cannot publish template from another company', async () => {
    db.templates[0].version_status = 'draft';
    const r = await publishVersion(db as any, 'other-company', { template_id: 'tpl-v1' }, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
  });
});

// ─── Lifecycle Transition Regression Tests ────────────────────────────────────

describe('Versioning Engine — Lifecycle Transitions', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    db.seed([makeTemplate()]);
  });

  it('full lifecycle: v1 published → create v2 draft → publish v2 → archives v1', async () => {
    // Create v2 draft
    const createResult = await createNewVersion(db as any, COMPANY_ID, { source_template_id: 'tpl-v1' }, USER_ID, USER_EMAIL, IP);
    expect(createResult.success).toBe(true);
    const v2Id = createResult.data!.id;

    // Publish v2
    const publishResult = await publishVersion(db as any, COMPANY_ID, { template_id: v2Id }, USER_ID, USER_EMAIL, IP);
    expect(publishResult.success).toBe(true);

    // v1 should be archived
    const v1 = db.templates.find(t => t.id === 'tpl-v1');
    expect(v1.version_status).toBe('archived');

    // v2 should be published
    const v2 = db.templates.find(t => t.id === v2Id);
    expect(v2.version_status).toBe('published');
  });

  it('archived → restore → draft → publish cycle', async () => {
    // Archive v1
    await archiveVersion(db as any, COMPANY_ID, { template_id: 'tpl-v1' }, USER_ID, USER_EMAIL, IP);
    expect(db.templates[0].version_status).toBe('archived');

    // Restore to draft
    await restoreVersion(db as any, COMPANY_ID, { template_id: 'tpl-v1' }, USER_ID, USER_EMAIL, IP);
    expect(db.templates[0].version_status).toBe('draft');

    // Re-publish
    const r = await publishVersion(db as any, COMPANY_ID, { template_id: 'tpl-v1' }, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(true);
    expect(r.data!.version_status).toBe('published');
  });

  it('deprecated is terminal — cannot transition out', async () => {
    db.templates[0].version_status = 'deprecated';

    const r1 = await restoreVersion(db as any, COMPANY_ID, { template_id: 'tpl-v1' }, USER_ID, USER_EMAIL, IP);
    expect(r1.success).toBe(false);

    const r2 = await archiveVersion(db as any, COMPANY_ID, { template_id: 'tpl-v1' }, USER_ID, USER_EMAIL, IP);
    expect(r2.success).toBe(false);

    const r3 = await publishVersion(db as any, COMPANY_ID, { template_id: 'tpl-v1' }, USER_ID, USER_EMAIL, IP);
    expect(r3.success).toBe(false);
  });
});
