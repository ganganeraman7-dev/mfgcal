/**
 * Test: Milestone Template Engine
 *
 * Phase 2.2 — Unit tests for milestone template CRUD, validation,
 * ordering, duplicate detection, bulk operations, reorder, duplicate,
 * copy between templates, company isolation, and audit integration.
 *
 * Uses a D1 mock that handles the SQL patterns issued by the milestone service.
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
  public milestones: any[] = [];
  public templates: any[] = [];
  public auditLogs: any[] = [];

  seed(templates: any[], milestones: any[]) {
    this.templates = [...templates];
    this.milestones = [...milestones];
  }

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

    // ── INSERT into project_template_milestones ────────────────────────
    if (s.includes('insert into project_template_milestones')) {
      const row = {
        id: params[0], company_id: params[1], project_template_id: params[2],
        sequence_no: params[3], milestone_code: params[4], milestone_name: params[5],
        description: params[6], category: params[7], is_required: params[8],
        estimated_duration_days: params[9], sort_order: params[10],
        is_active: 1, created_by: params[11], updated_by: params[12],
        created_at: '2026-07-28T00:00:00', updated_at: '2026-07-28T00:00:00',
      };
      this.milestones.push(row);
      return null;
    }

    // ── DELETE from project_template_milestones ────────────────────────
    if (s.includes('delete from project_template_milestones')) {
      const id = params[0];
      this.milestones = this.milestones.filter(r => r.id !== id);
      return null;
    }

    // ── UPDATE: set is_active = 0 ─────────────────────────────────────
    if (s.includes('project_template_milestones') && s.includes('set is_active = 0')) {
      const updatedBy = params[0];
      const id = params[1];
      const row = this.milestones.find(r => r.id === id);
      if (row) { row.is_active = 0; row.updated_by = updatedBy; row.updated_at = '2026-07-28T01:00:00'; }
      return null;
    }

    // ── UPDATE: set is_active = 1 ─────────────────────────────────────
    if (s.includes('project_template_milestones') && s.includes('set is_active = 1')) {
      const updatedBy = params[0];
      const id = params[1];
      const row = this.milestones.find(r => r.id === id);
      if (row) { row.is_active = 1; row.updated_by = updatedBy; row.updated_at = '2026-07-28T01:00:00'; }
      return null;
    }

    // ── UPDATE: set sort_order (reorder) ──────────────────────────────
    if (s.includes('project_template_milestones') && s.includes('set sort_order = ?') && !s.includes('milestone_code')) {
      const sortOrder = params[0];
      const updatedBy = params[1];
      const id = params[2];
      const row = this.milestones.find(r => r.id === id);
      if (row) { row.sort_order = sortOrder; row.updated_by = updatedBy; row.updated_at = '2026-07-28T01:00:00'; }
      return null;
    }

    // ── UPDATE: generic SET for updateMilestone ───────────────────────
    if (s.includes('update project_template_milestones set') && !s.includes('is_active =') && !s.includes('sort_order = ?')) {
      const id = params[params.length - 2];
      const row = this.milestones.find(r => r.id === id);
      if (row) {
        const setClause = sql.substring(sql.toLowerCase().indexOf('set ') + 4, sql.toLowerCase().indexOf(' where'));
        const assignments = setClause.split(',').map(a => a.trim());
        let pIdx = 0;
        for (const a of assignments) {
          if (a.includes("datetime('now')")) continue;
          const field = a.split('=')[0].trim();
          if (['updated_by', 'milestone_code', 'milestone_name', 'description', 'category',
               'is_required', 'estimated_duration_days', 'sequence_no', 'sort_order'].includes(field)) {
            row[field] = params[pIdx];
          }
          pIdx++;
        }
        row.updated_at = '2026-07-28T01:00:00';
      }
      return null;
    }

    // ── SELECT: verify template ownership (project_templates) ─────────
    if (s.includes('from project_templates') && s.includes('where id = ?') && s.includes('company_id = ?')) {
      const id = params[0];
      const companyId = params[1];
      const row = this.templates.find(r => r.id === id && r.company_id === companyId);
      return mode === 'first' ? (row || null) : (row ? [row] : []);
    }

    // ── SELECT: MAX(sequence_no) ──────────────────────────────────────
    if (s.includes('max(sequence_no)')) {
      const templateId = params[0];
      const rows = this.milestones.filter(r => r.project_template_id === templateId);
      const max = rows.length > 0 ? Math.max(...rows.map(r => r.sequence_no)) : null;
      return mode === 'first' ? { max_seq: max } : [{ max_seq: max }];
    }

    // ── SELECT: MAX(sort_order) ───────────────────────────────────────
    if (s.includes('max(sort_order)')) {
      const templateId = params[0];
      const rows = this.milestones.filter(r => r.project_template_id === templateId);
      const max = rows.length > 0 ? Math.max(...rows.map(r => r.sort_order)) : null;
      return mode === 'first' ? { max_sort: max } : [{ max_sort: max }];
    }

    // ── SELECT: duplicate check by UPPER(milestone_code) ──────────────
    if (s.includes('upper(milestone_code)')) {
      const templateId = params[0];
      const code = params[1];
      let rows = this.milestones.filter(r => r.project_template_id === templateId && r.milestone_code.toUpperCase() === code);
      if (s.includes('id != ?')) rows = rows.filter(r => r.id !== params[2]);
      return mode === 'first' ? (rows[0] || null) : rows;
    }

    // ── SELECT: duplicate check by sequence_no ────────────────────────
    if (s.includes('sequence_no = ?') && s.includes('project_template_id = ?') && !s.includes('order by')) {
      const templateId = params[0];
      const seqNo = params[1];
      let rows = this.milestones.filter(r => r.project_template_id === templateId && r.sequence_no === seqNo);
      if (s.includes('id != ?')) rows = rows.filter(r => r.id !== params[2]);
      return mode === 'first' ? (rows[0] || null) : rows;
    }

    // ── SELECT: milestone by id only (after INSERT) ───────────────────
    if (s.includes('from project_template_milestones') && s.includes('where id = ?') && !s.includes('company_id')) {
      const id = params[0];
      const row = this.milestones.find(r => r.id === id);
      return mode === 'first' ? (row || null) : (row ? [row] : []);
    }

    // ── SELECT: milestone by id + company_id ──────────────────────────
    if (s.includes('from project_template_milestones') && s.includes('where id = ?') && s.includes('company_id = ?')) {
      const id = params[0];
      const companyId = params[1];
      const row = this.milestones.find(r => r.id === id && r.company_id === companyId);
      return mode === 'first' ? (row || null) : (row ? [row] : []);
    }

    // ── SELECT: COUNT for list ────────────────────────────────────────
    if (s.includes('count(*)') && s.includes('project_template_milestones')) {
      const filtered = this._filterMilestones(s, params);
      return mode === 'first' ? { cnt: filtered.length } : [{ cnt: filtered.length }];
    }

    // ── SELECT: list with ORDER BY ────────────────────────────────────
    if (s.includes('from project_template_milestones') && s.includes('order by')) {
      const filtered = this._filterMilestones(s, params);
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

  /** Filter milestone rows based on WHERE clause */
  _filterMilestones(sql: string, params: any[]): any[] {
    const s = sql.toLowerCase().replace(/\s+/g, ' ').trim();
    let rows = [...this.milestones];
    let pIdx = 0;

    // project_template_id = ?
    if (s.includes('project_template_id = ?')) {
      rows = rows.filter(r => r.project_template_id === params[pIdx]);
      pIdx++;
    }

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

    // is_required = ?
    if (s.includes('is_required = ?')) {
      rows = rows.filter(r => r.is_required === params[pIdx]);
      pIdx++;
    }

    // category = ?
    if (s.includes('category = ?') && !s.includes('like')) {
      rows = rows.filter(r => r.category === params[pIdx]);
      pIdx++;
    }

    // LIKE search (3 params)
    if (s.includes('like ?')) {
      const term = params[pIdx];
      const searchStr = term.replace(/%/g, '').toLowerCase();
      rows = rows.filter(r =>
        (r.milestone_name && r.milestone_name.toLowerCase().includes(searchStr)) ||
        (r.milestone_code && r.milestone_code.toLowerCase().includes(searchStr)) ||
        (r.description && r.description.toLowerCase().includes(searchStr))
      );
      pIdx += 3;
    }

    return rows;
  }
}

// ─── Import Service Under Test ────────────────────────────────────────────────

import {
  createMilestone,
  getMilestone,
  listMilestones,
  updateMilestone,
  archiveMilestone,
  activateMilestone,
  restoreMilestone,
  deleteMilestone,
  reorderMilestones,
  duplicateMilestone,
  copyMilestones,
  bulkArchiveMilestones,
  bulkActivateMilestones,
  bulkDeleteMilestones,
  validateCreateMilestone,
  validateUpdateMilestone,
} from '../src/lib/project/milestone-engine';

// ─── Constants ────────────────────────────────────────────────────────────────

const COMPANY_ID = 'company-001';
const COMPANY_ID_2 = 'company-002';
const TEMPLATE_ID = 'template-001';
const TEMPLATE_ID_2 = 'template-002';
const USER_ID = 'user-001';
const USER_EMAIL = 'admin@test.com';
const IP = '127.0.0.1';

function makeTemplate(id: string, companyId: string) {
  return { id, company_id: companyId, template_code: 'T-' + id, template_name: 'Template ' + id, is_active: 1, is_default: 0 };
}

function makeMilestone(id: string, templateId: string, companyId: string, seq: number, code: string) {
  return {
    id, company_id: companyId, project_template_id: templateId,
    sequence_no: seq, milestone_code: code, milestone_name: 'Milestone ' + code,
    description: null, category: null, is_required: 1,
    estimated_duration_days: null, sort_order: seq, is_active: 1,
    created_by: USER_ID, updated_by: USER_ID,
    created_at: '2026-07-28T00:00:00', updated_at: '2026-07-28T00:00:00',
  };
}



// ─── Validation Tests ─────────────────────────────────────────────────────────

describe('Milestone Engine — Validation', () => {
  it('rejects empty milestone_code', () => {
    const errors = validateCreateMilestone({ milestone_code: '', milestone_name: 'Test' });
    expect(errors.some(e => e.field === 'milestone_code' && e.code === 'required')).toBe(true);
  });

  it('rejects empty milestone_name', () => {
    const errors = validateCreateMilestone({ milestone_code: 'TEST', milestone_name: '' });
    expect(errors.some(e => e.field === 'milestone_name' && e.code === 'required')).toBe(true);
  });

  it('rejects invalid milestone_code format', () => {
    const errors = validateCreateMilestone({ milestone_code: '123-bad', milestone_name: 'Test' });
    expect(errors.some(e => e.field === 'milestone_code' && e.code === 'format')).toBe(true);
  });

  it('accepts valid milestone_code with hyphens and underscores', () => {
    const errors = validateCreateMilestone({ milestone_code: 'QC-Final_v2', milestone_name: 'Test' });
    expect(errors.filter(e => e.field === 'milestone_code')).toHaveLength(0);
  });

  it('rejects milestone_code exceeding max length', () => {
    const errors = validateCreateMilestone({ milestone_code: 'A'.repeat(51), milestone_name: 'Test' });
    expect(errors.some(e => e.field === 'milestone_code' && e.code === 'max_length')).toBe(true);
  });

  it('rejects milestone_name exceeding max length', () => {
    const errors = validateCreateMilestone({ milestone_code: 'TEST', milestone_name: 'A'.repeat(201) });
    expect(errors.some(e => e.field === 'milestone_name' && e.code === 'max_length')).toBe(true);
  });

  it('rejects description exceeding max length', () => {
    const errors = validateCreateMilestone({ milestone_code: 'TEST', milestone_name: 'Test', description: 'A'.repeat(2001) });
    expect(errors.some(e => e.field === 'description' && e.code === 'max_length')).toBe(true);
  });

  it('rejects category exceeding max length', () => {
    const errors = validateCreateMilestone({ milestone_code: 'TEST', milestone_name: 'Test', category: 'A'.repeat(101) });
    expect(errors.some(e => e.field === 'category' && e.code === 'max_length')).toBe(true);
  });

  it('rejects non-integer duration', () => {
    const errors = validateCreateMilestone({ milestone_code: 'TEST', milestone_name: 'Test', estimated_duration_days: 1.5 });
    expect(errors.some(e => e.field === 'estimated_duration_days' && e.code === 'integer')).toBe(true);
  });

  it('rejects duration below minimum', () => {
    const errors = validateCreateMilestone({ milestone_code: 'TEST', milestone_name: 'Test', estimated_duration_days: 0 });
    expect(errors.some(e => e.field === 'estimated_duration_days' && e.code === 'min_value')).toBe(true);
  });

  it('rejects duration above maximum', () => {
    const errors = validateCreateMilestone({ milestone_code: 'TEST', milestone_name: 'Test', estimated_duration_days: 366 });
    expect(errors.some(e => e.field === 'estimated_duration_days' && e.code === 'max_value')).toBe(true);
  });

  it('rejects invalid sequence_no', () => {
    const errors = validateCreateMilestone({ milestone_code: 'TEST', milestone_name: 'Test', sequence_no: 0 });
    expect(errors.some(e => e.field === 'sequence_no' && e.code === 'min_value')).toBe(true);
  });

  it('accepts valid input with all optional fields', () => {
    const errors = validateCreateMilestone({
      milestone_code: 'QC-FINAL',
      milestone_name: 'Quality Check Final',
      description: 'Final quality inspection',
      category: 'QC',
      estimated_duration_days: 5,
      sequence_no: 10,
    });
    expect(errors).toHaveLength(0);
  });

  it('validates update with partial fields', () => {
    const errors = validateUpdateMilestone({ milestone_name: '' });
    expect(errors.some(e => e.field === 'milestone_name' && e.code === 'required')).toBe(true);
  });

  it('accepts update with only valid fields', () => {
    const errors = validateUpdateMilestone({ estimated_duration_days: 10 });
    expect(errors).toHaveLength(0);
  });
});



// ─── CRUD Tests ───────────────────────────────────────────────────────────────

describe('Milestone Engine — Create', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    db.seed([makeTemplate(TEMPLATE_ID, COMPANY_ID), makeTemplate(TEMPLATE_ID_2, COMPANY_ID)], []);
  });

  it('creates a milestone with auto-assigned sequence and sort_order', async () => {
    const r = await createMilestone(db as any, COMPANY_ID, TEMPLATE_ID, {
      milestone_code: 'DESIGN',
      milestone_name: 'Design Review',
    }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(true);
    expect(r.data!.milestone_code).toBe('DESIGN');
    expect(r.data!.milestone_name).toBe('Design Review');
    expect(r.data!.sequence_no).toBe(1);
    expect(r.data!.sort_order).toBe(1);
    expect(r.data!.is_active).toBe(1);
    expect(r.data!.is_required).toBe(1);
  });

  it('creates a milestone with explicit sequence_no', async () => {
    const r = await createMilestone(db as any, COMPANY_ID, TEMPLATE_ID, {
      milestone_code: 'QC',
      milestone_name: 'Quality Check',
      sequence_no: 5,
    }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(true);
    expect(r.data!.sequence_no).toBe(5);
  });

  it('creates a milestone with all optional fields', async () => {
    const r = await createMilestone(db as any, COMPANY_ID, TEMPLATE_ID, {
      milestone_code: 'PROCURE',
      milestone_name: 'Material Procurement',
      description: 'Order raw materials',
      category: 'Procurement',
      is_required: false,
      estimated_duration_days: 14,
      sequence_no: 3,
      sort_order: 3,
    }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(true);
    expect(r.data!.description).toBe('Order raw materials');
    expect(r.data!.category).toBe('Procurement');
    expect(r.data!.is_required).toBe(0);
    expect(r.data!.estimated_duration_days).toBe(14);
  });

  it('rejects duplicate milestone_code within same template', async () => {
    await createMilestone(db as any, COMPANY_ID, TEMPLATE_ID, {
      milestone_code: 'DESIGN', milestone_name: 'Design 1',
    }, USER_ID, USER_EMAIL, IP);

    const r = await createMilestone(db as any, COMPANY_ID, TEMPLATE_ID, {
      milestone_code: 'DESIGN', milestone_name: 'Design 2',
    }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(false);
    expect(r.errors!.some(e => e.code === 'duplicate' && e.field === 'milestone_code')).toBe(true);
  });

  it('allows same milestone_code in different templates', async () => {
    await createMilestone(db as any, COMPANY_ID, TEMPLATE_ID, {
      milestone_code: 'QC', milestone_name: 'QC Template 1',
    }, USER_ID, USER_EMAIL, IP);

    const r = await createMilestone(db as any, COMPANY_ID, TEMPLATE_ID_2, {
      milestone_code: 'QC', milestone_name: 'QC Template 2',
    }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(true);
  });

  it('rejects duplicate sequence_no within same template', async () => {
    await createMilestone(db as any, COMPANY_ID, TEMPLATE_ID, {
      milestone_code: 'STEP-A', milestone_name: 'Step A', sequence_no: 1,
    }, USER_ID, USER_EMAIL, IP);

    const r = await createMilestone(db as any, COMPANY_ID, TEMPLATE_ID, {
      milestone_code: 'STEP-B', milestone_name: 'Step B', sequence_no: 1,
    }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(false);
    expect(r.errors!.some(e => e.field === 'sequence_no')).toBe(true);
  });

  it('rejects create if template does not belong to company', async () => {
    const r = await createMilestone(db as any, COMPANY_ID_2, TEMPLATE_ID, {
      milestone_code: 'TEST', milestone_name: 'Test',
    }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(false);
    expect(r.error).toBe('Project template not found.');
  });

  it('records audit log on create', async () => {
    await createMilestone(db as any, COMPANY_ID, TEMPLATE_ID, {
      milestone_code: 'AUDIT-TEST', milestone_name: 'Audit Test',
    }, USER_ID, USER_EMAIL, IP);

    expect(db.auditLogs.length).toBeGreaterThanOrEqual(1);
    const log = db.auditLogs.find(l => l.action === 'milestone_template.created');
    expect(log).toBeDefined();
    expect(log.entity_type).toBe('milestone_template');
  });
});

describe('Milestone Engine — Read', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    db.seed(
      [makeTemplate(TEMPLATE_ID, COMPANY_ID)],
      [
        makeMilestone('m1', TEMPLATE_ID, COMPANY_ID, 1, 'DESIGN'),
        makeMilestone('m2', TEMPLATE_ID, COMPANY_ID, 2, 'PROCURE'),
        makeMilestone('m3', TEMPLATE_ID, COMPANY_ID, 3, 'BUILD'),
      ]
    );
  });

  it('gets a milestone by ID', async () => {
    const m = await getMilestone(db as any, COMPANY_ID, 'm1');
    expect(m).not.toBeNull();
    expect(m!.milestone_code).toBe('DESIGN');
  });

  it('returns null for milestone in wrong company', async () => {
    const m = await getMilestone(db as any, COMPANY_ID_2, 'm1');
    expect(m).toBeNull();
  });

  it('lists milestones for a template', async () => {
    const result = await listMilestones(db as any, COMPANY_ID, TEMPLATE_ID);
    expect(result.items).toHaveLength(3);
    expect(result.total).toBe(3);
  });

  it('lists milestones with search filter', async () => {
    const result = await listMilestones(db as any, COMPANY_ID, TEMPLATE_ID, { search: 'DESIGN' });
    expect(result.items).toHaveLength(1);
    expect(result.items[0].milestone_code).toBe('DESIGN');
  });

  it('lists milestones with active filter', async () => {
    db.milestones[0].is_active = 0;
    const result = await listMilestones(db as any, COMPANY_ID, TEMPLATE_ID, { is_active: true });
    expect(result.items).toHaveLength(2);
  });

  it('returns empty for template in wrong company', async () => {
    const result = await listMilestones(db as any, COMPANY_ID_2, TEMPLATE_ID);
    expect(result.items).toHaveLength(0);
    expect(result.total).toBe(0);
  });
});

describe('Milestone Engine — Update', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    db.seed(
      [makeTemplate(TEMPLATE_ID, COMPANY_ID)],
      [makeMilestone('m1', TEMPLATE_ID, COMPANY_ID, 1, 'DESIGN')]
    );
  });

  it('updates milestone_name', async () => {
    const r = await updateMilestone(db as any, COMPANY_ID, 'm1', { milestone_name: 'New Name' }, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(true);
    expect(r.data!.milestone_name).toBe('New Name');
  });

  it('updates multiple fields', async () => {
    const r = await updateMilestone(db as any, COMPANY_ID, 'm1', {
      description: 'Updated desc',
      category: 'Engineering',
      estimated_duration_days: 7,
    }, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(true);
    expect(r.data!.description).toBe('Updated desc');
    expect(r.data!.category).toBe('Engineering');
    expect(r.data!.estimated_duration_days).toBe(7);
  });

  it('rejects update with duplicate code', async () => {
    db.milestones.push(makeMilestone('m2', TEMPLATE_ID, COMPANY_ID, 2, 'QC'));
    const r = await updateMilestone(db as any, COMPANY_ID, 'm1', { milestone_code: 'QC' }, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
    expect(r.errors!.some(e => e.code === 'duplicate')).toBe(true);
  });

  it('rejects update for non-existent milestone', async () => {
    const r = await updateMilestone(db as any, COMPANY_ID, 'nonexistent', { milestone_name: 'X' }, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
    expect(r.error).toBe('Milestone not found.');
  });

  it('returns existing data when nothing to update', async () => {
    const r = await updateMilestone(db as any, COMPANY_ID, 'm1', {}, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(true);
    expect(r.data!.milestone_code).toBe('DESIGN');
  });
});



// ─── Lifecycle Tests ──────────────────────────────────────────────────────────

describe('Milestone Engine — Archive / Activate / Restore / Delete', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    db.seed(
      [makeTemplate(TEMPLATE_ID, COMPANY_ID)],
      [makeMilestone('m1', TEMPLATE_ID, COMPANY_ID, 1, 'DESIGN')]
    );
  });

  it('archives an active milestone', async () => {
    const r = await archiveMilestone(db as any, COMPANY_ID, 'm1', USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(true);
    expect(r.data!.is_active).toBe(0);
  });

  it('rejects archiving an already archived milestone', async () => {
    db.milestones[0].is_active = 0;
    const r = await archiveMilestone(db as any, COMPANY_ID, 'm1', USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
    expect(r.error).toContain('already archived');
  });

  it('activates an archived milestone', async () => {
    db.milestones[0].is_active = 0;
    const r = await activateMilestone(db as any, COMPANY_ID, 'm1', USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(true);
    expect(r.data!.is_active).toBe(1);
  });

  it('rejects activating an already active milestone', async () => {
    const r = await activateMilestone(db as any, COMPANY_ID, 'm1', USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
    expect(r.error).toContain('already active');
  });

  it('restores an archived milestone', async () => {
    db.milestones[0].is_active = 0;
    const r = await restoreMilestone(db as any, COMPANY_ID, 'm1', USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(true);
    expect(r.data!.is_active).toBe(1);
  });

  it('hard-deletes an archived milestone', async () => {
    db.milestones[0].is_active = 0;
    const r = await deleteMilestone(db as any, COMPANY_ID, 'm1', USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(true);
    expect(db.milestones).toHaveLength(0);
  });

  it('rejects hard-delete of an active milestone', async () => {
    const r = await deleteMilestone(db as any, COMPANY_ID, 'm1', USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
    expect(r.error).toContain('Archive it first');
  });

  it('rejects operations on non-existent milestone', async () => {
    const r = await archiveMilestone(db as any, COMPANY_ID, 'nope', USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
    expect(r.error).toBe('Milestone not found.');
  });
});

// ─── Reorder Tests ────────────────────────────────────────────────────────────

describe('Milestone Engine — Reorder', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    db.seed(
      [makeTemplate(TEMPLATE_ID, COMPANY_ID)],
      [
        makeMilestone('m1', TEMPLATE_ID, COMPANY_ID, 1, 'A'),
        makeMilestone('m2', TEMPLATE_ID, COMPANY_ID, 2, 'B'),
        makeMilestone('m3', TEMPLATE_ID, COMPANY_ID, 3, 'C'),
      ]
    );
  });

  it('reorders milestones successfully', async () => {
    const r = await reorderMilestones(db as any, COMPANY_ID, TEMPLATE_ID, [
      { id: 'm3', sort_order: 1 },
      { id: 'm1', sort_order: 2 },
      { id: 'm2', sort_order: 3 },
    ], USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(true);
    expect(db.milestones.find(m => m.id === 'm3')!.sort_order).toBe(1);
    expect(db.milestones.find(m => m.id === 'm1')!.sort_order).toBe(2);
    expect(db.milestones.find(m => m.id === 'm2')!.sort_order).toBe(3);
  });

  it('rejects reorder with empty items', async () => {
    const r = await reorderMilestones(db as any, COMPANY_ID, TEMPLATE_ID, [], USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
  });

  it('rejects reorder if milestone belongs to different template', async () => {
    db.templates.push(makeTemplate(TEMPLATE_ID_2, COMPANY_ID));
    db.milestones.push(makeMilestone('m4', TEMPLATE_ID_2, COMPANY_ID, 1, 'X'));

    const r = await reorderMilestones(db as any, COMPANY_ID, TEMPLATE_ID, [
      { id: 'm4', sort_order: 1 },
    ], USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(false);
    expect(r.error).toContain('does not belong');
  });

  it('rejects reorder for wrong company template', async () => {
    const r = await reorderMilestones(db as any, COMPANY_ID_2, TEMPLATE_ID, [
      { id: 'm1', sort_order: 1 },
    ], USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(false);
    expect(r.error).toBe('Project template not found.');
  });
});

// ─── Duplicate Tests ──────────────────────────────────────────────────────────

describe('Milestone Engine — Duplicate', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    db.seed(
      [makeTemplate(TEMPLATE_ID, COMPANY_ID)],
      [{ ...makeMilestone('m1', TEMPLATE_ID, COMPANY_ID, 1, 'DESIGN'), description: 'Original desc', category: 'Engineering', estimated_duration_days: 5 }]
    );
  });

  it('duplicates a milestone with new code', async () => {
    const r = await duplicateMilestone(db as any, COMPANY_ID, TEMPLATE_ID, {
      source_id: 'm1',
      new_milestone_code: 'DESIGN-COPY',
    }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(true);
    expect(r.data!.milestone_code).toBe('DESIGN-COPY');
    expect(r.data!.milestone_name).toBe('Milestone DESIGN (Copy)');
    expect(r.data!.description).toBe('Original desc');
    expect(r.data!.category).toBe('Engineering');
    expect(r.data!.estimated_duration_days).toBe(5);
  });

  it('duplicates with custom name', async () => {
    const r = await duplicateMilestone(db as any, COMPANY_ID, TEMPLATE_ID, {
      source_id: 'm1',
      new_milestone_code: 'DESIGN-V2',
      new_milestone_name: 'Design Review v2',
    }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(true);
    expect(r.data!.milestone_name).toBe('Design Review v2');
  });

  it('rejects duplicate with existing code', async () => {
    const r = await duplicateMilestone(db as any, COMPANY_ID, TEMPLATE_ID, {
      source_id: 'm1',
      new_milestone_code: 'DESIGN', // same as source
    }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(false);
  });

  it('rejects duplicate for non-existent source', async () => {
    const r = await duplicateMilestone(db as any, COMPANY_ID, TEMPLATE_ID, {
      source_id: 'nonexistent',
      new_milestone_code: 'NEW',
    }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(false);
    expect(r.error).toContain('Source milestone not found');
  });
});

// ─── Copy Between Templates Tests ─────────────────────────────────────────────

describe('Milestone Engine — Copy Between Templates', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    db.seed(
      [makeTemplate(TEMPLATE_ID, COMPANY_ID), makeTemplate(TEMPLATE_ID_2, COMPANY_ID)],
      [
        makeMilestone('m1', TEMPLATE_ID, COMPANY_ID, 1, 'DESIGN'),
        makeMilestone('m2', TEMPLATE_ID, COMPANY_ID, 2, 'BUILD'),
      ]
    );
  });

  it('copies milestones to another template', async () => {
    const r = await copyMilestones(db as any, COMPANY_ID, TEMPLATE_ID_2, {
      source_template_id: TEMPLATE_ID,
      milestone_ids: ['m1', 'm2'],
    }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(true);
    expect(r.data!).toHaveLength(2);
    // Verify copies exist in target template
    const targetMilestones = db.milestones.filter(m => m.project_template_id === TEMPLATE_ID_2);
    expect(targetMilestones).toHaveLength(2);
  });

  it('auto-renames code on conflict', async () => {
    // Add a milestone with 'DESIGN' in the target template
    db.milestones.push(makeMilestone('existing', TEMPLATE_ID_2, COMPANY_ID, 1, 'DESIGN'));

    const r = await copyMilestones(db as any, COMPANY_ID, TEMPLATE_ID_2, {
      source_template_id: TEMPLATE_ID,
      milestone_ids: ['m1'],
    }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(true);
    expect(r.data![0].milestone_code).toBe('DESIGN-1');
  });

  it('rejects copy to template in different company', async () => {
    const r = await copyMilestones(db as any, COMPANY_ID_2, TEMPLATE_ID_2, {
      source_template_id: TEMPLATE_ID,
      milestone_ids: ['m1'],
    }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(false);
    expect(r.error).toContain('Target project template not found');
  });

  it('rejects copy with empty milestone_ids', async () => {
    const r = await copyMilestones(db as any, COMPANY_ID, TEMPLATE_ID_2, {
      source_template_id: TEMPLATE_ID,
      milestone_ids: [],
    }, USER_ID, USER_EMAIL, IP);

    expect(r.success).toBe(false);
  });
});

// ─── Bulk Operations Tests ────────────────────────────────────────────────────

describe('Milestone Engine — Bulk Operations', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    db.seed(
      [makeTemplate(TEMPLATE_ID, COMPANY_ID)],
      [
        makeMilestone('m1', TEMPLATE_ID, COMPANY_ID, 1, 'A'),
        makeMilestone('m2', TEMPLATE_ID, COMPANY_ID, 2, 'B'),
        makeMilestone('m3', TEMPLATE_ID, COMPANY_ID, 3, 'C'),
      ]
    );
  });

  it('bulk archives active milestones', async () => {
    const r = await bulkArchiveMilestones(db as any, COMPANY_ID, { milestone_ids: ['m1', 'm2'] }, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(true);
    expect(r.data!.archived).toBe(2);
    expect(r.data!.skipped).toBe(0);
    expect(db.milestones.find(m => m.id === 'm1')!.is_active).toBe(0);
    expect(db.milestones.find(m => m.id === 'm2')!.is_active).toBe(0);
  });

  it('bulk archive skips already archived milestones', async () => {
    db.milestones[0].is_active = 0;
    const r = await bulkArchiveMilestones(db as any, COMPANY_ID, { milestone_ids: ['m1', 'm2'] }, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(true);
    expect(r.data!.archived).toBe(1);
    expect(r.data!.skipped).toBe(1);
  });

  it('bulk activates archived milestones', async () => {
    db.milestones[0].is_active = 0;
    db.milestones[1].is_active = 0;
    const r = await bulkActivateMilestones(db as any, COMPANY_ID, { milestone_ids: ['m1', 'm2'] }, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(true);
    expect(r.data!.activated).toBe(2);
  });

  it('bulk activate skips already active milestones', async () => {
    const r = await bulkActivateMilestones(db as any, COMPANY_ID, { milestone_ids: ['m1', 'm2'] }, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(true);
    expect(r.data!.activated).toBe(0);
    expect(r.data!.skipped).toBe(2);
  });

  it('bulk deletes archived milestones', async () => {
    db.milestones[0].is_active = 0;
    db.milestones[1].is_active = 0;
    const r = await bulkDeleteMilestones(db as any, COMPANY_ID, { milestone_ids: ['m1', 'm2', 'm3'] }, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(true);
    expect(r.data!.deleted).toBe(2); // m1, m2 (archived)
    expect(r.data!.skipped).toBe(1); // m3 (active, cannot delete)
    expect(db.milestones).toHaveLength(1);
  });

  it('bulk delete skips active milestones', async () => {
    const r = await bulkDeleteMilestones(db as any, COMPANY_ID, { milestone_ids: ['m1', 'm2'] }, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(true);
    expect(r.data!.deleted).toBe(0);
    expect(r.data!.skipped).toBe(2);
  });

  it('rejects bulk operations with empty IDs', async () => {
    const r = await bulkArchiveMilestones(db as any, COMPANY_ID, { milestone_ids: [] }, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
  });
});

// ─── Company Isolation Tests ──────────────────────────────────────────────────

describe('Milestone Engine — Company Isolation', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    db.seed(
      [makeTemplate(TEMPLATE_ID, COMPANY_ID), makeTemplate('t-other', COMPANY_ID_2)],
      [makeMilestone('m1', TEMPLATE_ID, COMPANY_ID, 1, 'DESIGN')]
    );
  });

  it('cannot read milestone from different company', async () => {
    const m = await getMilestone(db as any, COMPANY_ID_2, 'm1');
    expect(m).toBeNull();
  });

  it('cannot archive milestone from different company', async () => {
    const r = await archiveMilestone(db as any, COMPANY_ID_2, 'm1', USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
    expect(r.error).toBe('Milestone not found.');
  });

  it('cannot update milestone from different company', async () => {
    const r = await updateMilestone(db as any, COMPANY_ID_2, 'm1', { milestone_name: 'Hack' }, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
  });

  it('cannot create milestone in template belonging to different company', async () => {
    const r = await createMilestone(db as any, COMPANY_ID_2, TEMPLATE_ID, {
      milestone_code: 'HACK', milestone_name: 'Hack',
    }, USER_ID, USER_EMAIL, IP);
    expect(r.success).toBe(false);
    expect(r.error).toBe('Project template not found.');
  });
});

// ─── Audit Integration Tests ──────────────────────────────────────────────────

describe('Milestone Engine — Audit', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    db.seed(
      [makeTemplate(TEMPLATE_ID, COMPANY_ID)],
      [makeMilestone('m1', TEMPLATE_ID, COMPANY_ID, 1, 'DESIGN')]
    );
  });

  it('logs audit on archive', async () => {
    await archiveMilestone(db as any, COMPANY_ID, 'm1', USER_ID, USER_EMAIL, IP);
    expect(db.auditLogs.some(l => l.action === 'milestone_template.archived')).toBe(true);
  });

  it('logs audit on activate', async () => {
    db.milestones[0].is_active = 0;
    await activateMilestone(db as any, COMPANY_ID, 'm1', USER_ID, USER_EMAIL, IP);
    expect(db.auditLogs.some(l => l.action === 'milestone_template.activated')).toBe(true);
  });

  it('logs audit on restore', async () => {
    db.milestones[0].is_active = 0;
    await restoreMilestone(db as any, COMPANY_ID, 'm1', USER_ID, USER_EMAIL, IP);
    expect(db.auditLogs.some(l => l.action === 'milestone_template.restored')).toBe(true);
  });

  it('logs audit on update', async () => {
    await updateMilestone(db as any, COMPANY_ID, 'm1', { milestone_name: 'New' }, USER_ID, USER_EMAIL, IP);
    expect(db.auditLogs.some(l => l.action === 'milestone_template.updated')).toBe(true);
  });

  it('logs audit on delete', async () => {
    db.milestones[0].is_active = 0;
    await deleteMilestone(db as any, COMPANY_ID, 'm1', USER_ID, USER_EMAIL, IP);
    expect(db.auditLogs.some(l => l.action === 'milestone_template.deleted')).toBe(true);
  });

  it('logs audit on reorder', async () => {
    await reorderMilestones(db as any, COMPANY_ID, TEMPLATE_ID, [{ id: 'm1', sort_order: 5 }], USER_ID, USER_EMAIL, IP);
    expect(db.auditLogs.some(l => l.action === 'milestone_template.reordered')).toBe(true);
  });

  it('logs audit on bulk archive', async () => {
    await bulkArchiveMilestones(db as any, COMPANY_ID, { milestone_ids: ['m1'] }, USER_ID, USER_EMAIL, IP);
    expect(db.auditLogs.some(l => l.action === 'milestone_template.bulk_archived')).toBe(true);
  });
});
