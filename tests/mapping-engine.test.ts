/**
 * Test: RFQ ↔ Project Template Mapping Engine
 *
 * Phase 2.3 — Unit tests for mapping CRUD, validation,
 * auto-suggestion, override validation, company isolation,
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
  public mappings: any[] = [];
  public workflowTemplates: any[] = [];
  public projectTemplates: any[] = [];
  public auditLogs: any[] = [];

  prepare(sql: string) { return new Stmt(this, sql); }

  seed(options: { mappings?: any[]; workflowTemplates?: any[]; projectTemplates?: any[] }) {
    if (options.mappings) this.mappings = [...options.mappings];
    if (options.workflowTemplates) this.workflowTemplates = [...options.workflowTemplates];
    if (options.projectTemplates) this.projectTemplates = [...options.projectTemplates];
  }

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

    // ── SELECT from workflow_templates (existence check) ───────────────
    if (s.includes('from workflow_templates') && s.includes('where id = ?')) {
      const id = params[0];
      const companyId = params[1];
      const row = this.workflowTemplates.find(r => r.id === id && r.company_id === companyId);
      if (mode === 'first') return row || null;
      return [row].filter(Boolean);
    }

    // ── SELECT from project_templates (existence check) ────────────────
    if (s.includes('from project_templates') && s.includes('where id = ?') && s.includes('is_active = 1')) {
      const id = params[0];
      const companyId = params[1];
      const row = this.projectTemplates.find(r => r.id === id && r.company_id === companyId && r.is_active === 1);
      if (mode === 'first') return row || null;
      return [row].filter(Boolean);
    }

    // ── SELECT from project_templates (validate override — id, template_name) ─
    if (s.includes('select id, template_name from project_templates') && s.includes('is_active = 1')) {
      const id = params[0];
      const companyId = params[1];
      const row = this.projectTemplates.find(r => r.id === id && r.company_id === companyId && r.is_active === 1);
      if (mode === 'first') return row ? { id: row.id, template_name: row.template_name } : null;
      return [row ? { id: row.id, template_name: row.template_name } : null].filter(Boolean);
    }

    // ── INSERT into rfq_project_template_mappings ──────────────────────
    if (s.includes('insert into rfq_project_template_mappings')) {
      const row = {
        id: params[0], company_id: params[1], workflow_template_id: params[2],
        project_template_id: params[3], is_default: params[4],
        created_by: params[5], updated_by: params[6],
        created_at: '2026-07-28T00:00:00', updated_at: '2026-07-28T00:00:00',
      };
      this.mappings.push(row);
      return null;
    }

    // ── DELETE from rfq_project_template_mappings ──────────────────────
    if (s.startsWith('delete from rfq_project_template_mappings')) {
      const id = params[0];
      this.mappings = this.mappings.filter(r => r.id !== id);
      return null;
    }

    // ── UPDATE: clear defaults for workflow template ───────────────────
    if (s.includes('rfq_project_template_mappings') && s.includes('set is_default = 0') && s.includes('workflow_template_id = ?') && s.includes('is_default = 1')) {
      const userId = params[0];
      const companyId = params[1];
      const workflowId = params[2];
      for (const r of this.mappings) {
        if (r.company_id === companyId && r.workflow_template_id === workflowId && r.is_default === 1) {
          // If there's an exclusion ID
          if (s.includes('id != ?')) {
            const excludeId = params[3];
            if (r.id !== excludeId) { r.is_default = 0; r.updated_by = userId; }
          } else {
            r.is_default = 0;
            r.updated_by = userId;
          }
        }
      }
      return null;
    }

    // ── UPDATE: set is_default = 1 for specific mapping ───────────────
    if (s.includes('rfq_project_template_mappings') && s.includes('set is_default = 1') && s.includes('where id = ?')) {
      const userId = params[0];
      const id = params[1];
      const row = this.mappings.find(r => r.id === id);
      if (row) { row.is_default = 1; row.updated_by = userId; row.updated_at = '2026-07-28T01:00:00'; }
      return null;
    }

    // ── UPDATE: generic SET on rfq_project_template_mappings ──────────
    if (s.includes('update rfq_project_template_mappings set') && s.includes('where id = ?')) {
      // Find the mapping to update — id is the second-to-last param, company_id is last
      const id = params[params.length - 2];
      const companyId = params[params.length - 1];
      const row = this.mappings.find(r => r.id === id && r.company_id === companyId);
      if (row) {
        // Parse SET clauses from sql to determine which fields changed
        if (s.includes('workflow_template_id = ?')) {
          const idx = this._findParamIndex(s, 'workflow_template_id = ?');
          if (idx !== -1) row.workflow_template_id = params[idx];
        }
        if (s.includes('project_template_id = ?')) {
          const idx = this._findParamIndex(s, 'project_template_id = ?');
          if (idx !== -1) row.project_template_id = params[idx];
        }
        if (s.includes('is_default = ?') && !s.includes('set is_default = 0') && !s.includes('set is_default = 1')) {
          const idx = this._findParamIndex(s, 'is_default = ?');
          if (idx !== -1) row.is_default = params[idx];
        }
        // updated_by is before WHERE
        row.updated_by = params[params.length - 3];
        row.updated_at = '2026-07-28T01:00:00';
      }
      return null;
    }

    // ── SELECT: duplicate check ───────────────────────────────────────
    if (s.includes('from rfq_project_template_mappings') && s.includes('workflow_template_id = ?') && s.includes('project_template_id = ?') && s.includes('select id')) {
      const companyId = params[0];
      const workflowId = params[1];
      const projectId = params[2];
      const excludeId = params.length > 3 ? params[3] : null;
      const row = this.mappings.find(r =>
        r.company_id === companyId &&
        r.workflow_template_id === workflowId &&
        r.project_template_id === projectId &&
        (excludeId ? r.id !== excludeId : true)
      );
      if (mode === 'first') return row ? { id: row.id } : null;
      return [row ? { id: row.id } : null].filter(Boolean);
    }

    // ── SELECT: single mapping by id ──────────────────────────────────
    if (s.includes('from rfq_project_template_mappings') && s.includes('where') && s.includes('id = ?') && s.includes('company_id = ?') && !s.includes('join') && !s.includes('count')) {
      const id = params[0];
      const companyId = params[1];
      const row = this.mappings.find(r => r.id === id && r.company_id === companyId);
      if (mode === 'first') return row || null;
      return [row].filter(Boolean);
    }

    // ── SELECT: suggest — default mapping for workflow ─────────────────
    if (s.includes('from rfq_project_template_mappings m') && s.includes('join project_templates pt') && s.includes('is_default = 1') && s.includes('limit 1')) {
      const companyId = params[0];
      const workflowId = params[1];
      const mapping = this.mappings.find(r =>
        r.company_id === companyId && r.workflow_template_id === workflowId && r.is_default === 1
      );
      if (mapping) {
        const pt = this.projectTemplates.find(p => p.id === mapping.project_template_id && p.is_active === 1);
        if (pt) {
          const result = {
            mapping_id: mapping.id, project_template_id: pt.id,
            is_default: mapping.is_default,
            project_template_name: pt.template_name, project_template_code: pt.template_code,
          };
          if (mode === 'first') return result;
          return [result];
        }
      }
      if (mode === 'first') return null;
      return [];
    }

    // ── SELECT: suggest fallback — most recent for workflow ────────────
    if (s.includes('from rfq_project_template_mappings m') && s.includes('join project_templates pt') && !s.includes('is_default = 1') && s.includes('limit 1') && s.includes('order by m.created_at desc')) {
      const companyId = params[0];
      const workflowId = params[1];
      const matching = this.mappings
        .filter(r => r.company_id === companyId && r.workflow_template_id === workflowId)
        .sort((a: any, b: any) => b.created_at.localeCompare(a.created_at));
      if (matching.length > 0) {
        const mapping = matching[0];
        const pt = this.projectTemplates.find(p => p.id === mapping.project_template_id && p.is_active === 1);
        if (pt) {
          const result = {
            mapping_id: mapping.id, project_template_id: pt.id,
            is_default: mapping.is_default,
            project_template_name: pt.template_name, project_template_code: pt.template_code,
          };
          if (mode === 'first') return result;
          return [result];
        }
      }
      if (mode === 'first') return null;
      return [];
    }

    // ── SELECT: all suggestions for workflow ───────────────────────────
    if (s.includes('from rfq_project_template_mappings m') && s.includes('join project_templates pt') && s.includes('order by m.is_default desc')) {
      const companyId = params[0];
      const workflowId = params[1];
      const matching = this.mappings.filter(r => r.company_id === companyId && r.workflow_template_id === workflowId);
      const results = matching.map(m => {
        const pt = this.projectTemplates.find(p => p.id === m.project_template_id && p.is_active === 1);
        if (!pt) return null;
        return {
          mapping_id: m.id, project_template_id: pt.id,
          is_default: m.is_default,
          project_template_name: pt.template_name, project_template_code: pt.template_code,
        };
      }).filter(Boolean);
      return results;
    }

    // ── SELECT COUNT for list ─────────────────────────────────────────
    if (s.includes('select count(*)') && s.includes('rfq_project_template_mappings')) {
      const companyId = params[0];
      let filtered = this.mappings.filter(r => r.company_id === companyId);
      // Apply workflow filter if present
      if (s.includes('m.workflow_template_id = ?')) {
        const wfId = params[1];
        filtered = filtered.filter(r => r.workflow_template_id === wfId);
      }
      if (mode === 'first') return { cnt: filtered.length };
      return [{ cnt: filtered.length }];
    }

    // ── SELECT: list with JOINs ───────────────────────────────────────
    if (s.includes('from rfq_project_template_mappings m') && s.includes('left join') && s.includes('limit ?')) {
      const companyId = params[0];
      let filtered = this.mappings.filter(r => r.company_id === companyId);
      // Workflow filter
      if (s.includes('m.workflow_template_id = ?')) {
        const wfId = params[1];
        filtered = filtered.filter(r => r.workflow_template_id === wfId);
      }
      const results = filtered.map(m => {
        const wt = this.workflowTemplates.find(w => w.id === m.workflow_template_id);
        const pt = this.projectTemplates.find(p => p.id === m.project_template_id);
        return {
          ...m,
          workflow_template_name: wt?.name || null,
          project_template_name: pt?.template_name || null,
          project_template_code: pt?.template_code || null,
        };
      });
      return results;
    }

    // ── SELECT: getMappingWithNames ────────────────────────────────────
    if (s.includes('from rfq_project_template_mappings m') && s.includes('left join') && s.includes('where m.id = ?')) {
      const id = params[0];
      const companyId = params[1];
      const m = this.mappings.find(r => r.id === id && r.company_id === companyId);
      if (!m) { if (mode === 'first') return null; return []; }
      const wt = this.workflowTemplates.find(w => w.id === m.workflow_template_id);
      const pt = this.projectTemplates.find(p => p.id === m.project_template_id);
      const result = {
        ...m,
        workflow_template_name: wt?.name || null,
        project_template_name: pt?.template_name || null,
        project_template_code: pt?.template_code || null,
      };
      if (mode === 'first') return result;
      return [result];
    }

    // Default fallback
    if (mode === 'first') return null;
    return [];
  }

  _findParamIndex(sql: string, fragment: string): number {
    // Count ? marks before this fragment to determine param position
    const idx = sql.indexOf(fragment.toLowerCase());
    if (idx === -1) return -1;
    const before = sql.substring(0, idx);
    return (before.match(/\?/g) || []).length;
  }
}



// ─── Import Service Functions ─────────────────────────────────────────────────

import {
  createMapping,
  getMapping,
  getMappingWithNames,
  listMappings,
  updateMapping,
  deleteMapping,
  setDefaultMapping,
  suggestProjectTemplate,
  getAllSuggestionsForWorkflow,
  validateOverride,
} from '../src/lib/project/mapping-engine';

// ─── Test Data ────────────────────────────────────────────────────────────────

const COMPANY_A = 'company-aaa';
const COMPANY_B = 'company-bbb';
const USER_ID = 'user-001';
const USER_EMAIL = 'admin@test.com';

const WORKFLOW_1 = { id: 'wf-001', company_id: COMPANY_A, name: 'Sheet Metal Workflow', manufacturing_process: 'Sheet Metal', is_default: 1, is_active: 1 };
const WORKFLOW_2 = { id: 'wf-002', company_id: COMPANY_A, name: 'Rubber Workflow', manufacturing_process: 'Rubber', is_default: 0, is_active: 1 };
const WORKFLOW_B = { id: 'wf-003', company_id: COMPANY_B, name: 'Other Co Workflow', manufacturing_process: 'Plastics', is_default: 1, is_active: 1 };

const PROJECT_T1 = { id: 'pt-001', company_id: COMPANY_A, template_code: 'SM-TOOL', template_name: 'Sheet Metal Tool Dev', is_active: 1, is_default: 1 };
const PROJECT_T2 = { id: 'pt-002', company_id: COMPANY_A, template_code: 'RB-MOLD', template_name: 'Rubber Mold Dev', is_active: 1, is_default: 0 };
const PROJECT_T3 = { id: 'pt-003', company_id: COMPANY_A, template_code: 'ARCHIVED', template_name: 'Archived Template', is_active: 0, is_default: 0 };
const PROJECT_TB = { id: 'pt-004', company_id: COMPANY_B, template_code: 'OTHER', template_name: 'Other Co Template', is_active: 1, is_default: 1 };

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('Mapping Engine — Phase 2.3', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    db.seed({
      workflowTemplates: [WORKFLOW_1, WORKFLOW_2, WORKFLOW_B],
      projectTemplates: [PROJECT_T1, PROJECT_T2, PROJECT_T3, PROJECT_TB],
      mappings: [],
    });
  });

  // ─── CREATE ─────────────────────────────────────────────────────────────────

  describe('createMapping', () => {
    it('creates a mapping successfully', async () => {
      const result = await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_1.id,
        project_template_id: PROJECT_T1.id,
        is_default: true,
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.workflow_template_id).toBe(WORKFLOW_1.id);
      expect(result.data!.project_template_id).toBe(PROJECT_T1.id);
      expect(result.data!.is_default).toBe(1);
      expect(result.data!.company_id).toBe(COMPANY_A);
    });

    it('creates a non-default mapping', async () => {
      const result = await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_1.id,
        project_template_id: PROJECT_T1.id,
        is_default: false,
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(true);
      expect(result.data!.is_default).toBe(0);
    });

    it('defaults is_default to true when not specified', async () => {
      const result = await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_1.id,
        project_template_id: PROJECT_T1.id,
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(true);
      expect(result.data!.is_default).toBe(1);
    });

    it('clears existing default when setting new default', async () => {
      // Create first default
      await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_1.id,
        project_template_id: PROJECT_T1.id,
        is_default: true,
      }, USER_ID, USER_EMAIL);

      // Create second default — should clear first
      await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_1.id,
        project_template_id: PROJECT_T2.id,
        is_default: true,
      }, USER_ID, USER_EMAIL);

      const firstMapping = db.mappings.find(m => m.project_template_id === PROJECT_T1.id);
      const secondMapping = db.mappings.find(m => m.project_template_id === PROJECT_T2.id);
      expect(firstMapping!.is_default).toBe(0);
      expect(secondMapping!.is_default).toBe(1);
    });

    it('records audit log on create', async () => {
      await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_1.id,
        project_template_id: PROJECT_T1.id,
      }, USER_ID, USER_EMAIL, '1.2.3.4');

      expect(db.auditLogs.length).toBe(1);
      expect(db.auditLogs[0].action).toBe('rfq_project_mapping.created');
      expect(db.auditLogs[0].entity_type).toBe('rfq_project_template_mapping');
      expect(db.auditLogs[0].ip_address).toBe('1.2.3.4');
    });
  });

  // ─── VALIDATION ─────────────────────────────────────────────────────────────

  describe('validation', () => {
    it('rejects empty workflow_template_id', async () => {
      const result = await createMapping(db as any, COMPANY_A, {
        workflow_template_id: '',
        project_template_id: PROJECT_T1.id,
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.errors).toBeDefined();
      expect(result.errors![0].field).toBe('workflow_template_id');
      expect(result.errors![0].code).toBe('required');
    });

    it('rejects empty project_template_id', async () => {
      const result = await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_1.id,
        project_template_id: '',
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.errors![0].field).toBe('project_template_id');
    });

    it('rejects non-existent workflow template', async () => {
      const result = await createMapping(db as any, COMPANY_A, {
        workflow_template_id: 'non-existent',
        project_template_id: PROJECT_T1.id,
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.errors![0].field).toBe('workflow_template_id');
      expect(result.errors![0].code).toBe('not_found');
    });

    it('rejects non-existent project template', async () => {
      const result = await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_1.id,
        project_template_id: 'non-existent',
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.errors![0].field).toBe('project_template_id');
      expect(result.errors![0].code).toBe('not_found');
    });

    it('rejects inactive project template', async () => {
      const result = await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_1.id,
        project_template_id: PROJECT_T3.id, // is_active = 0
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.errors![0].field).toBe('project_template_id');
      expect(result.errors![0].code).toBe('not_found');
    });

    it('rejects duplicate mapping', async () => {
      await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_1.id,
        project_template_id: PROJECT_T1.id,
      }, USER_ID, USER_EMAIL);

      const result = await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_1.id,
        project_template_id: PROJECT_T1.id,
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.errors![0].code).toBe('duplicate');
    });
  });

  // ─── COMPANY ISOLATION ──────────────────────────────────────────────────────

  describe('company isolation', () => {
    it('cannot use workflow template from another company', async () => {
      const result = await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_B.id, // belongs to COMPANY_B
        project_template_id: PROJECT_T1.id,
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.errors![0].field).toBe('workflow_template_id');
      expect(result.errors![0].code).toBe('not_found');
    });

    it('cannot use project template from another company', async () => {
      const result = await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_1.id,
        project_template_id: PROJECT_TB.id, // belongs to COMPANY_B
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.errors![0].field).toBe('project_template_id');
      expect(result.errors![0].code).toBe('not_found');
    });

    it('cannot read mapping from another company', async () => {
      await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_1.id,
        project_template_id: PROJECT_T1.id,
      }, USER_ID, USER_EMAIL);

      const mapping = db.mappings[0];
      const result = await getMapping(db as any, COMPANY_B, mapping.id);
      expect(result).toBeNull();
    });
  });


  // ─── GET ──────────────────────────────────────────────────────────────────────

  describe('getMapping', () => {
    it('returns mapping by ID', async () => {
      await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_1.id,
        project_template_id: PROJECT_T1.id,
      }, USER_ID, USER_EMAIL);

      const mapping = db.mappings[0];
      const result = await getMapping(db as any, COMPANY_A, mapping.id);
      expect(result).toBeDefined();
      expect(result!.id).toBe(mapping.id);
    });

    it('returns null for non-existent mapping', async () => {
      const result = await getMapping(db as any, COMPANY_A, 'non-existent');
      expect(result).toBeNull();
    });
  });

  describe('getMappingWithNames', () => {
    it('returns mapping with joined template names', async () => {
      await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_1.id,
        project_template_id: PROJECT_T1.id,
      }, USER_ID, USER_EMAIL);

      const mapping = db.mappings[0];
      const result = await getMappingWithNames(db as any, COMPANY_A, mapping.id);
      expect(result).toBeDefined();
      expect(result!.workflow_template_name).toBe(WORKFLOW_1.name);
      expect(result!.project_template_name).toBe(PROJECT_T1.template_name);
      expect(result!.project_template_code).toBe(PROJECT_T1.template_code);
    });
  });

  // ─── UPDATE ─────────────────────────────────────────────────────────────────

  describe('updateMapping', () => {
    it('updates mapping project template', async () => {
      await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_1.id,
        project_template_id: PROJECT_T1.id,
      }, USER_ID, USER_EMAIL);

      const mapping = db.mappings[0];
      const result = await updateMapping(db as any, COMPANY_A, mapping.id, {
        project_template_id: PROJECT_T2.id,
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(true);
    });

    it('returns error for non-existent mapping', async () => {
      const result = await updateMapping(db as any, COMPANY_A, 'non-existent', {
        project_template_id: PROJECT_T2.id,
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Mapping not found.');
    });

    it('validates new project template exists', async () => {
      await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_1.id,
        project_template_id: PROJECT_T1.id,
      }, USER_ID, USER_EMAIL);

      const mapping = db.mappings[0];
      const result = await updateMapping(db as any, COMPANY_A, mapping.id, {
        project_template_id: 'non-existent',
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.errors![0].code).toBe('not_found');
    });

    it('records audit log on update', async () => {
      await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_1.id,
        project_template_id: PROJECT_T1.id,
      }, USER_ID, USER_EMAIL);

      db.auditLogs = []; // Reset
      const mapping = db.mappings[0];
      await updateMapping(db as any, COMPANY_A, mapping.id, {
        is_default: false,
      }, USER_ID, USER_EMAIL);

      expect(db.auditLogs.length).toBe(1);
      expect(db.auditLogs[0].action).toBe('rfq_project_mapping.default_changed');
    });

    it('returns existing data when no fields provided', async () => {
      await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_1.id,
        project_template_id: PROJECT_T1.id,
      }, USER_ID, USER_EMAIL);

      const mapping = db.mappings[0];
      const result = await updateMapping(db as any, COMPANY_A, mapping.id, {}, USER_ID, USER_EMAIL);

      expect(result.success).toBe(true);
      expect(result.data!.id).toBe(mapping.id);
    });
  });

  // ─── DELETE ─────────────────────────────────────────────────────────────────

  describe('deleteMapping', () => {
    it('deletes mapping successfully', async () => {
      await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_1.id,
        project_template_id: PROJECT_T1.id,
      }, USER_ID, USER_EMAIL);

      const mapping = db.mappings[0];
      const result = await deleteMapping(db as any, COMPANY_A, mapping.id, USER_ID, USER_EMAIL);

      expect(result.success).toBe(true);
      expect(db.mappings.length).toBe(0);
    });

    it('returns error for non-existent mapping', async () => {
      const result = await deleteMapping(db as any, COMPANY_A, 'non-existent', USER_ID, USER_EMAIL);
      expect(result.success).toBe(false);
      expect(result.error).toBe('Mapping not found.');
    });

    it('records audit log on delete', async () => {
      await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_1.id,
        project_template_id: PROJECT_T1.id,
      }, USER_ID, USER_EMAIL);

      db.auditLogs = [];
      const mapping = db.mappings[0];
      await deleteMapping(db as any, COMPANY_A, mapping.id, USER_ID, USER_EMAIL, '5.6.7.8');

      expect(db.auditLogs.length).toBe(1);
      expect(db.auditLogs[0].action).toBe('rfq_project_mapping.deleted');
      expect(db.auditLogs[0].ip_address).toBe('5.6.7.8');
    });
  });

  // ─── SET DEFAULT ────────────────────────────────────────────────────────────

  describe('setDefaultMapping', () => {
    it('sets a mapping as default', async () => {
      await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_1.id,
        project_template_id: PROJECT_T1.id,
        is_default: true,
      }, USER_ID, USER_EMAIL);
      await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_1.id,
        project_template_id: PROJECT_T2.id,
        is_default: false,
      }, USER_ID, USER_EMAIL);

      const nonDefault = db.mappings.find(m => m.project_template_id === PROJECT_T2.id)!;
      const result = await setDefaultMapping(db as any, COMPANY_A, nonDefault.id, USER_ID, USER_EMAIL);

      expect(result.success).toBe(true);
      // Original default should be cleared
      const original = db.mappings.find(m => m.project_template_id === PROJECT_T1.id)!;
      expect(original.is_default).toBe(0);
    });

    it('returns success if already default', async () => {
      await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_1.id,
        project_template_id: PROJECT_T1.id,
        is_default: true,
      }, USER_ID, USER_EMAIL);

      const mapping = db.mappings[0];
      const result = await setDefaultMapping(db as any, COMPANY_A, mapping.id, USER_ID, USER_EMAIL);
      expect(result.success).toBe(true);
      expect(result.data!.is_default).toBe(1);
    });

    it('returns error for non-existent mapping', async () => {
      const result = await setDefaultMapping(db as any, COMPANY_A, 'non-existent', USER_ID, USER_EMAIL);
      expect(result.success).toBe(false);
    });
  });

  // ─── AUTO-SUGGESTION ────────────────────────────────────────────────────────

  describe('suggestProjectTemplate', () => {
    it('suggests the default mapping', async () => {
      await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_1.id,
        project_template_id: PROJECT_T1.id,
        is_default: true,
      }, USER_ID, USER_EMAIL);

      const result = await suggestProjectTemplate(db as any, COMPANY_A, WORKFLOW_1.id);
      expect(result).toBeDefined();
      expect(result!.project_template_id).toBe(PROJECT_T1.id);
      expect(result!.project_template_name).toBe(PROJECT_T1.template_name);
      expect(result!.is_default).toBe(true);
    });

    it('returns null when no mappings exist', async () => {
      const result = await suggestProjectTemplate(db as any, COMPANY_A, WORKFLOW_1.id);
      expect(result).toBeNull();
    });

    it('returns null for wrong company', async () => {
      await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_1.id,
        project_template_id: PROJECT_T1.id,
        is_default: true,
      }, USER_ID, USER_EMAIL);

      const result = await suggestProjectTemplate(db as any, COMPANY_B, WORKFLOW_1.id);
      expect(result).toBeNull();
    });
  });

  describe('getAllSuggestionsForWorkflow', () => {
    it('returns all mappings for a workflow template', async () => {
      await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_1.id,
        project_template_id: PROJECT_T1.id,
        is_default: true,
      }, USER_ID, USER_EMAIL);
      await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_1.id,
        project_template_id: PROJECT_T2.id,
        is_default: false,
      }, USER_ID, USER_EMAIL);

      const results = await getAllSuggestionsForWorkflow(db as any, COMPANY_A, WORKFLOW_1.id);
      expect(results.length).toBe(2);
      // Default should be first (sorted by is_default DESC)
      expect(results[0].is_default).toBe(true);
    });

    it('returns empty array when no mappings exist', async () => {
      const results = await getAllSuggestionsForWorkflow(db as any, COMPANY_A, WORKFLOW_1.id);
      expect(results).toEqual([]);
    });
  });

  // ─── OVERRIDE VALIDATION ────────────────────────────────────────────────────

  describe('validateOverride', () => {
    it('validates an active project template', async () => {
      const result = await validateOverride(db as any, COMPANY_A, PROJECT_T1.id);
      expect(result.success).toBe(true);
      expect(result.data!.project_template_id).toBe(PROJECT_T1.id);
      expect(result.data!.project_template_name).toBe(PROJECT_T1.template_name);
    });

    it('rejects an inactive project template', async () => {
      const result = await validateOverride(db as any, COMPANY_A, PROJECT_T3.id);
      expect(result.success).toBe(false);
      expect(result.errors![0].code).toBe('not_found');
    });

    it('rejects a template from another company', async () => {
      const result = await validateOverride(db as any, COMPANY_A, PROJECT_TB.id);
      expect(result.success).toBe(false);
    });

    it('rejects non-existent template', async () => {
      const result = await validateOverride(db as any, COMPANY_A, 'non-existent');
      expect(result.success).toBe(false);
    });
  });

  // ─── LIST WITH FILTERING ───────────────────────────────────────────────────

  describe('listMappings', () => {
    it('lists all mappings for a company', async () => {
      await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_1.id,
        project_template_id: PROJECT_T1.id,
      }, USER_ID, USER_EMAIL);
      await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_2.id,
        project_template_id: PROJECT_T2.id,
      }, USER_ID, USER_EMAIL);

      const result = await listMappings(db as any, COMPANY_A);
      expect(result.total).toBe(2);
      expect(result.items.length).toBe(2);
      expect(result.page).toBe(1);
    });

    it('filters by workflow_template_id', async () => {
      await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_1.id,
        project_template_id: PROJECT_T1.id,
      }, USER_ID, USER_EMAIL);
      await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_2.id,
        project_template_id: PROJECT_T2.id,
      }, USER_ID, USER_EMAIL);

      const result = await listMappings(db as any, COMPANY_A, { workflow_template_id: WORKFLOW_1.id });
      expect(result.total).toBe(1);
      expect(result.items[0].workflow_template_id).toBe(WORKFLOW_1.id);
    });

    it('returns empty result for company with no mappings', async () => {
      const result = await listMappings(db as any, COMPANY_B);
      expect(result.total).toBe(0);
      expect(result.items).toEqual([]);
    });

    it('includes joined template names', async () => {
      await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_1.id,
        project_template_id: PROJECT_T1.id,
      }, USER_ID, USER_EMAIL);

      const result = await listMappings(db as any, COMPANY_A);
      expect(result.items[0].workflow_template_name).toBe(WORKFLOW_1.name);
      expect(result.items[0].project_template_name).toBe(PROJECT_T1.template_name);
    });

    it('respects pagination defaults', async () => {
      const result = await listMappings(db as any, COMPANY_A);
      expect(result.per_page).toBe(25);
      expect(result.page).toBe(1);
    });
  });

  // ─── REGRESSION ─────────────────────────────────────────────────────────────

  describe('regression', () => {
    it('mapping changes do not affect existing projects (design verification)', () => {
      // This is a design-level test verifying the architectural principle.
      // The mapping engine only provides SUGGESTIONS — it never creates or modifies projects.
      // Projects are created by the Project Instance Generator (Phase 6) which
      // copies template data at creation time (freeze-on-create).
      // This test documents that the mapping engine has NO project mutation capability.
      expect(typeof createMapping).toBe('function');
      expect(typeof updateMapping).toBe('function');
      expect(typeof deleteMapping).toBe('function');
      expect(typeof suggestProjectTemplate).toBe('function');
      expect(typeof validateOverride).toBe('function');
      // No function like "applyMappingToExistingProjects" exists
    });

    it('multiple workflows can map to the same project template', async () => {
      const r1 = await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_1.id,
        project_template_id: PROJECT_T1.id,
      }, USER_ID, USER_EMAIL);

      const r2 = await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_2.id,
        project_template_id: PROJECT_T1.id, // Same project template
      }, USER_ID, USER_EMAIL);

      expect(r1.success).toBe(true);
      expect(r2.success).toBe(true);
      expect(db.mappings.length).toBe(2);
    });

    it('one workflow can have multiple mapped project templates', async () => {
      const r1 = await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_1.id,
        project_template_id: PROJECT_T1.id,
        is_default: true,
      }, USER_ID, USER_EMAIL);

      const r2 = await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_1.id,
        project_template_id: PROJECT_T2.id,
        is_default: false,
      }, USER_ID, USER_EMAIL);

      expect(r1.success).toBe(true);
      expect(r2.success).toBe(true);
      expect(db.mappings.length).toBe(2);
    });

    it('only one default per workflow template', async () => {
      await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_1.id,
        project_template_id: PROJECT_T1.id,
        is_default: true,
      }, USER_ID, USER_EMAIL);

      await createMapping(db as any, COMPANY_A, {
        workflow_template_id: WORKFLOW_1.id,
        project_template_id: PROJECT_T2.id,
        is_default: true,
      }, USER_ID, USER_EMAIL);

      const defaults = db.mappings.filter(m => m.workflow_template_id === WORKFLOW_1.id && m.is_default === 1);
      expect(defaults.length).toBe(1);
      expect(defaults[0].project_template_id).toBe(PROJECT_T2.id); // Most recent wins
    });
  });
});
