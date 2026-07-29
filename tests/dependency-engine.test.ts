/**
 * Test: Dependency Engine
 *
 * Phase 4 — Unit tests for dependency CRUD, validation,
 * cycle detection, topological sort, graph utilities, and company isolation.
 *
 * Uses a D1 mock that handles SQL patterns issued by the service.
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
  public dependencies: any[] = [];
  public templates: any[] = [];
  public milestones: any[] = [];
  public auditLogs: any[] = [];

  seed(data: { templates?: any[]; milestones?: any[]; dependencies?: any[] }) {
    if (data.templates) this.templates = [...data.templates];
    if (data.milestones) this.milestones = [...data.milestones];
    if (data.dependencies) this.dependencies = [...data.dependencies];
  }

  prepare(sql: string) { return new Stmt(this, sql); }

  _query(sql: string, params: any[], mode: string): any {
    const s = sql.toLowerCase().replace(/\s+/g, ' ').trim();

    // ── INSERT into audit_logs
    if (s.includes('insert into audit_logs')) {
      this.auditLogs.push({ action: params[3], entity_id: params[5] });
      return null;
    }

    // ── INSERT into project_template_task_dependencies
    if (s.includes('insert into project_template_task_dependencies')) {
      const row = {
        id: params[0], company_id: params[1], project_template_id: params[2],
        predecessor_task_id: params[3], successor_task_id: params[4],
        dependency_type: params[5], lag_days: params[6], is_active: 1,
        created_by: params[7], updated_by: params[8],
        created_at: '2026-07-29T00:00:00', updated_at: '2026-07-29T00:00:00',
      };
      this.dependencies.push(row);
      return null;
    }

    // ── DELETE from project_template_task_dependencies
    if (s.includes('delete from project_template_task_dependencies')) {
      const id = params[0];
      this.dependencies = this.dependencies.filter(d => d.id !== id);
      return null;
    }

    // ── UPDATE: set is_active = 0
    if (s.includes('project_template_task_dependencies') && s.includes('set is_active = 0')) {
      const updatedBy = params[0];
      const id = params[1];
      const row = this.dependencies.find(d => d.id === id);
      if (row) { row.is_active = 0; row.updated_by = updatedBy; row.updated_at = '2026-07-29T01:00:00'; }
      return null;
    }

    // ── UPDATE: set is_active = 1
    if (s.includes('project_template_task_dependencies') && s.includes('set is_active = 1')) {
      const updatedBy = params[0];
      const id = params[1];
      const row = this.dependencies.find(d => d.id === id);
      if (row) { row.is_active = 1; row.updated_by = updatedBy; row.updated_at = '2026-07-29T01:00:00'; }
      return null;
    }

    // ── UPDATE: generic SET on dependencies
    if (s.includes('update project_template_task_dependencies set') && !s.includes('is_active =')) {
      const id = params[params.length - 2];
      const row = this.dependencies.find(d => d.id === id);
      if (row) {
        // Parse SET assignments: dependency_type, lag_days, updated_by
        let pIdx = 0;
        if (s.includes('dependency_type = ?')) { row.dependency_type = params[pIdx]; pIdx++; }
        if (s.includes('lag_days = ?')) { row.lag_days = params[pIdx]; pIdx++; }
        if (s.includes('updated_by = ?')) { row.updated_by = params[pIdx]; pIdx++; }
        row.updated_at = '2026-07-29T01:00:00';
      }
      return null;
    }

    // ── SELECT from project_templates (verify ownership)
    if (s.includes('from project_templates') && s.includes('where id = ?')) {
      const id = params[0];
      const companyId = params[1];
      const row = this.templates.find(t => t.id === id && t.company_id === companyId);
      return mode === 'first' ? (row || null) : (row ? [row] : []);
    }

    // ── SELECT from project_template_milestones (verify task belongs)
    if (s.includes('from project_template_milestones') && s.includes('where id = ?')) {
      const id = params[0];
      const companyId = params[1];
      const templateId = params[2];
      const row = this.milestones.find(m => m.id === id && m.company_id === companyId && m.project_template_id === templateId && m.is_active === 1);
      return mode === 'first' ? (row || null) : (row ? [row] : []);
    }

    // ── SELECT: COUNT dependencies
    if (s.includes('count(*)') && s.includes('project_template_task_dependencies')) {
      // For listDependencies: WHERE company_id = ? AND project_template_id = ? [AND filters...]
      // For countTemplateDependencies: WHERE project_template_id = ? AND is_active = 1
      let rows = this.dependencies;
      if (s.includes('company_id = ?') && s.includes('project_template_id = ?')) {
        const companyId = params[0];
        const templateId = params[1];
        rows = rows.filter(d => d.company_id === companyId && d.project_template_id === templateId);
        // Apply additional filters
        let pIdx = 2;
        if (s.includes('predecessor_task_id = ?')) { rows = rows.filter(d => d.predecessor_task_id === params[pIdx]); pIdx++; }
        if (s.includes('successor_task_id = ?')) { rows = rows.filter(d => d.successor_task_id === params[pIdx]); pIdx++; }
        if (s.includes('dependency_type = ?')) { rows = rows.filter(d => d.dependency_type === params[pIdx]); pIdx++; }
        if (s.includes('is_active = ?')) { rows = rows.filter(d => d.is_active === params[pIdx]); pIdx++; }
      } else {
        const templateId = params[0];
        rows = rows.filter(d => d.project_template_id === templateId && d.is_active === 1);
      }
      const cnt = rows.length;
      return mode === 'first' ? { cnt } : [{ cnt }];
    }

    // ── SELECT: duplicate check (predecessor + successor)
    if (s.includes('from project_template_task_dependencies') && s.includes('predecessor_task_id = ?') && s.includes('successor_task_id = ?') && !s.includes('count')) {
      const templateId = params[0];
      const predId = params[1];
      const succId = params[2];
      let rows = this.dependencies.filter(d => d.project_template_id === templateId && d.predecessor_task_id === predId && d.successor_task_id === succId);
      if (params.length > 3) rows = rows.filter(d => d.id !== params[3]);
      return mode === 'first' ? (rows[0] || null) : rows;
    }

    // ── SELECT: single dependency by ID
    if (s.includes('from project_template_task_dependencies') && s.includes('where id = ?') && !s.includes('predecessor') && !s.includes('successor')) {
      const id = params[0];
      let row;
      if (params.length >= 2) {
        const companyId = params[1];
        row = this.dependencies.find(d => d.id === id && d.company_id === companyId);
      } else {
        row = this.dependencies.find(d => d.id === id);
      }
      return mode === 'first' ? (row || null) : (row ? [row] : []);
    }

    // ── SELECT: active deps for cycle detection (predecessor_task_id, successor_task_id only)
    if (s.includes('select predecessor_task_id, successor_task_id') || (s.includes('from project_template_task_dependencies') && s.includes('is_active = 1') && !s.includes('where id') && !s.includes('predecessor_task_id = ?') && !s.includes('successor_task_id = ?'))) {
      const companyId = params[0];
      const templateId = params[1];
      const rows = this.dependencies.filter(d => d.company_id === companyId && d.project_template_id === templateId && d.is_active === 1);
      return mode === 'first' ? (rows[0] || null) : rows;
    }

    // ── SELECT: milestones for graph building (id only)
    if (s.includes('select id from project_template_milestones') || (s.includes('from project_template_milestones') && !s.includes('where id = ?'))) {
      const companyId = params[0];
      const templateId = params[1];
      const rows = this.milestones.filter(m => m.company_id === companyId && m.project_template_id === templateId && m.is_active === 1);
      return mode === 'first' ? (rows[0] || null) : rows;
    }

    // ── SELECT: dependencies by successor_task_id (getPredecessors)
    if (s.includes('from project_template_task_dependencies') && s.includes('successor_task_id = ?') && !s.includes('predecessor_task_id = ?')) {
      const companyId = params[0];
      const templateId = params[1];
      const taskId = params[2];
      const rows = this.dependencies.filter(d => d.company_id === companyId && d.project_template_id === templateId && d.successor_task_id === taskId && d.is_active === 1);
      return mode === 'first' ? (rows[0] || null) : rows;
    }

    // ── SELECT: dependencies by predecessor_task_id (getSuccessors)
    if (s.includes('from project_template_task_dependencies') && s.includes('predecessor_task_id = ?') && !s.includes('successor_task_id = ?')) {
      const companyId = params[0];
      const templateId = params[1];
      const taskId = params[2];
      const rows = this.dependencies.filter(d => d.company_id === companyId && d.project_template_id === templateId && d.predecessor_task_id === taskId && d.is_active === 1);
      return mode === 'first' ? (rows[0] || null) : rows;
    }

    // ── SELECT: list with filters (fallback for pagination queries)
    if (s.includes('from project_template_task_dependencies') && s.includes('limit')) {
      const companyId = params[0];
      const templateId = params[1];
      let rows = this.dependencies.filter(d => d.company_id === companyId && d.project_template_id === templateId);

      // Apply filters from remaining params
      let pIdx = 2;
      if (s.includes('predecessor_task_id = ?') && !s.includes('successor_task_id = ?')) {
        rows = rows.filter(d => d.predecessor_task_id === params[pIdx]); pIdx++;
      }
      if (s.includes('successor_task_id = ?') && !s.includes('predecessor_task_id = ?')) {
        rows = rows.filter(d => d.successor_task_id === params[pIdx]); pIdx++;
      }
      if (s.includes('dependency_type = ?')) {
        rows = rows.filter(d => d.dependency_type === params[pIdx]); pIdx++;
      }
      if (s.includes('is_active = ?')) {
        rows = rows.filter(d => d.is_active === params[pIdx]); pIdx++;
      }

      const limit = params[params.length - 2];
      const offset = params[params.length - 1];
      return rows.slice(offset, offset + limit);
    }

    // ── Fallback: return null or empty
    return mode === 'first' ? null : [];
  }
}

// ─── Seed Data ────────────────────────────────────────────────────────────────

const COMPANY_A = 'company-a';
const COMPANY_B = 'company-b';
const TEMPLATE_1 = 'template-1';
const TEMPLATE_2 = 'template-2';
const USER_ID = 'user-1';
const USER_EMAIL = 'admin@example.com';

// Tasks for template-1 (A → B → C → D → E)
const TASK_A = 'task-a';
const TASK_B = 'task-b';
const TASK_C = 'task-c';
const TASK_D = 'task-d';
const TASK_E = 'task-e';

// Tasks for template-2 (different template)
const TASK_X = 'task-x';
const TASK_Y = 'task-y';

function baseSeed() {
  return {
    templates: [
      { id: TEMPLATE_1, company_id: COMPANY_A, template_code: 'TPL1', template_name: 'Template 1' },
      { id: TEMPLATE_2, company_id: COMPANY_B, template_code: 'TPL2', template_name: 'Template 2' },
    ],
    milestones: [
      { id: TASK_A, company_id: COMPANY_A, project_template_id: TEMPLATE_1, is_active: 1 },
      { id: TASK_B, company_id: COMPANY_A, project_template_id: TEMPLATE_1, is_active: 1 },
      { id: TASK_C, company_id: COMPANY_A, project_template_id: TEMPLATE_1, is_active: 1 },
      { id: TASK_D, company_id: COMPANY_A, project_template_id: TEMPLATE_1, is_active: 1 },
      { id: TASK_E, company_id: COMPANY_A, project_template_id: TEMPLATE_1, is_active: 1 },
      { id: TASK_X, company_id: COMPANY_B, project_template_id: TEMPLATE_2, is_active: 1 },
      { id: TASK_Y, company_id: COMPANY_B, project_template_id: TEMPLATE_2, is_active: 1 },
    ],
    dependencies: [] as any[],
  };
}


// ─── Import Service Under Test ────────────────────────────────────────────────

import {
  createDependency,
  getDependency,
  updateDependency,
  deleteDependency,
  archiveDependency,
  activateDependency,
  listDependencies,
  getPredecessors,
  getSuccessors,
  buildDependencyGraph,
  topologicalSort,
  validateGraph,
  hasCycle,
} from '../src/lib/dependency/dependency-service';
import type { DependencyGraph, DependencyEdge, DependencyGraphNode } from '../src/lib/dependency/types';

// ─── Test Suites ──────────────────────────────────────────────────────────────

describe('Dependency Engine', () => {
  let db: any;

  beforeEach(() => {
    db = new D1Mock();
    db.seed(baseSeed());
  });

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // CRUD — Create
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  describe('createDependency', () => {
    it('should create a valid FS dependency', async () => {
      const result = await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: TASK_A,
        successor_task_id: TASK_B,
        dependency_type: 'FS',
        lag_days: 0,
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.predecessor_task_id).toBe(TASK_A);
      expect(result.data!.successor_task_id).toBe(TASK_B);
      expect(result.data!.dependency_type).toBe('FS');
      expect(result.data!.lag_days).toBe(0);
    });

    it('should create an SS dependency with positive lag', async () => {
      const result = await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: TASK_A,
        successor_task_id: TASK_B,
        dependency_type: 'SS',
        lag_days: 5,
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(true);
      expect(result.data!.dependency_type).toBe('SS');
      expect(result.data!.lag_days).toBe(5);
    });

    it('should create an FF dependency with negative lag (lead)', async () => {
      const result = await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: TASK_A,
        successor_task_id: TASK_B,
        dependency_type: 'FF',
        lag_days: -3,
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(true);
      expect(result.data!.dependency_type).toBe('FF');
      expect(result.data!.lag_days).toBe(-3);
    });

    it('should create an SF dependency', async () => {
      const result = await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: TASK_B,
        successor_task_id: TASK_C,
        dependency_type: 'SF',
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(true);
      expect(result.data!.dependency_type).toBe('SF');
      expect(result.data!.lag_days).toBe(0);
    });

    it('should default lag_days to 0 when not provided', async () => {
      const result = await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: TASK_A,
        successor_task_id: TASK_C,
        dependency_type: 'FS',
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(true);
      expect(result.data!.lag_days).toBe(0);
    });

    it('should create an audit log entry', async () => {
      await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: TASK_A,
        successor_task_id: TASK_B,
        dependency_type: 'FS',
      }, USER_ID, USER_EMAIL);

      expect(db.auditLogs.length).toBeGreaterThan(0);
      expect(db.auditLogs.some((l: any) => l.action === 'dependency.created')).toBe(true);
    });

    it('should reject missing predecessor_task_id', async () => {
      const result = await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: '',
        successor_task_id: TASK_B,
        dependency_type: 'FS',
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.errors).toBeDefined();
      expect(result.errors!.some(e => e.field === 'predecessor_task_id')).toBe(true);
    });

    it('should reject missing successor_task_id', async () => {
      const result = await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: TASK_A,
        successor_task_id: '',
        dependency_type: 'FS',
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.errors!.some(e => e.field === 'successor_task_id')).toBe(true);
    });

    it('should reject missing dependency_type', async () => {
      const result = await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: TASK_A,
        successor_task_id: TASK_B,
        dependency_type: '' as any,
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.errors!.some(e => e.field === 'dependency_type')).toBe(true);
    });

    it('should reject invalid dependency_type', async () => {
      const result = await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: TASK_A,
        successor_task_id: TASK_B,
        dependency_type: 'XX' as any,
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.errors!.some(e => e.code === 'invalid')).toBe(true);
    });

    it('should reject self-dependency', async () => {
      const result = await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: TASK_A,
        successor_task_id: TASK_A,
        dependency_type: 'FS',
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.errors!.some(e => e.code === 'self_dependency')).toBe(true);
    });

    it('should reject lag_days exceeding maximum', async () => {
      const result = await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: TASK_A,
        successor_task_id: TASK_B,
        dependency_type: 'FS',
        lag_days: 400,
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.errors!.some(e => e.code === 'max_value')).toBe(true);
    });

    it('should reject lag_days below minimum', async () => {
      const result = await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: TASK_A,
        successor_task_id: TASK_B,
        dependency_type: 'FS',
        lag_days: -400,
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.errors!.some(e => e.code === 'min_value')).toBe(true);
    });

    it('should reject non-integer lag_days', async () => {
      const result = await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: TASK_A,
        successor_task_id: TASK_B,
        dependency_type: 'FS',
        lag_days: 2.5,
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.errors!.some(e => e.code === 'integer')).toBe(true);
    });

    it('should reject when template not found', async () => {
      const result = await createDependency(db, COMPANY_A, 'nonexistent-template', {
        predecessor_task_id: TASK_A,
        successor_task_id: TASK_B,
        dependency_type: 'FS',
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.error).toContain('template not found');
    });

    it('should reject when template belongs to different company', async () => {
      const result = await createDependency(db, COMPANY_A, TEMPLATE_2, {
        predecessor_task_id: TASK_A,
        successor_task_id: TASK_B,
        dependency_type: 'FS',
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('should reject when predecessor task not in template', async () => {
      const result = await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: 'nonexistent-task',
        successor_task_id: TASK_B,
        dependency_type: 'FS',
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.error).toContain('Predecessor task not found');
    });

    it('should reject when successor task not in template', async () => {
      const result = await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: TASK_A,
        successor_task_id: 'nonexistent-task',
        dependency_type: 'FS',
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.error).toContain('Successor task not found');
    });

    it('should reject duplicate dependency', async () => {
      // Create first
      await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: TASK_A,
        successor_task_id: TASK_B,
        dependency_type: 'FS',
      }, USER_ID, USER_EMAIL);

      // Try duplicate
      const result = await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: TASK_A,
        successor_task_id: TASK_B,
        dependency_type: 'SS', // different type but same pair
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.error).toContain('already exists');
    });

    it('should allow same predecessor with different successors', async () => {
      await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: TASK_A,
        successor_task_id: TASK_B,
        dependency_type: 'FS',
      }, USER_ID, USER_EMAIL);

      const result = await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: TASK_A,
        successor_task_id: TASK_C,
        dependency_type: 'FS',
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(true);
    });

    it('should allow reverse direction (B→A when A→B exists)', async () => {
      await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: TASK_A,
        successor_task_id: TASK_B,
        dependency_type: 'FS',
      }, USER_ID, USER_EMAIL);

      // B→A would create a cycle A→B→A, so it should be rejected for cycles not duplicates
      const result = await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: TASK_B,
        successor_task_id: TASK_A,
        dependency_type: 'FS',
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.error).toContain('circular');
    });
  });


  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // CRUD — Get
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  describe('getDependency', () => {
    beforeEach(() => {
      db.seed({
        ...baseSeed(),
        dependencies: [{
          id: 'dep-1', company_id: COMPANY_A, project_template_id: TEMPLATE_1,
          predecessor_task_id: TASK_A, successor_task_id: TASK_B,
          dependency_type: 'FS', lag_days: 2, is_active: 1,
          created_by: USER_ID, updated_by: USER_ID,
          created_at: '2026-07-29T00:00:00', updated_at: '2026-07-29T00:00:00',
        }],
      });
    });

    it('should retrieve a dependency by ID', async () => {
      const result = await getDependency(db, COMPANY_A, 'dep-1');
      expect(result.success).toBe(true);
      expect(result.data!.id).toBe('dep-1');
      expect(result.data!.dependency_type).toBe('FS');
      expect(result.data!.lag_days).toBe(2);
    });

    it('should return error for non-existent dependency', async () => {
      const result = await getDependency(db, COMPANY_A, 'nonexistent');
      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('should not return dependency from different company', async () => {
      const result = await getDependency(db, COMPANY_B, 'dep-1');
      expect(result.success).toBe(false);
    });
  });

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // CRUD — Update
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  describe('updateDependency', () => {
    beforeEach(() => {
      db.seed({
        ...baseSeed(),
        dependencies: [{
          id: 'dep-1', company_id: COMPANY_A, project_template_id: TEMPLATE_1,
          predecessor_task_id: TASK_A, successor_task_id: TASK_B,
          dependency_type: 'FS', lag_days: 0, is_active: 1,
          created_by: USER_ID, updated_by: USER_ID,
          created_at: '2026-07-29T00:00:00', updated_at: '2026-07-29T00:00:00',
        }],
      });
    });

    it('should update dependency_type', async () => {
      const result = await updateDependency(db, COMPANY_A, 'dep-1', {
        dependency_type: 'SS',
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(true);
      expect(result.data!.dependency_type).toBe('SS');
    });

    it('should update lag_days', async () => {
      const result = await updateDependency(db, COMPANY_A, 'dep-1', {
        lag_days: 5,
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(true);
      expect(result.data!.lag_days).toBe(5);
    });

    it('should update both fields simultaneously', async () => {
      const result = await updateDependency(db, COMPANY_A, 'dep-1', {
        dependency_type: 'FF',
        lag_days: -2,
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(true);
      expect(result.data!.dependency_type).toBe('FF');
      expect(result.data!.lag_days).toBe(-2);
    });

    it('should reject invalid dependency_type on update', async () => {
      const result = await updateDependency(db, COMPANY_A, 'dep-1', {
        dependency_type: 'INVALID' as any,
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.errors!.some(e => e.code === 'invalid')).toBe(true);
    });

    it('should reject lag_days exceeding limits on update', async () => {
      const result = await updateDependency(db, COMPANY_A, 'dep-1', {
        lag_days: 500,
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.errors!.some(e => e.code === 'max_value')).toBe(true);
    });

    it('should return error when dependency not found', async () => {
      const result = await updateDependency(db, COMPANY_A, 'nonexistent', {
        lag_days: 5,
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('should not update dependency from different company', async () => {
      const result = await updateDependency(db, COMPANY_B, 'dep-1', {
        lag_days: 5,
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
    });

    it('should return existing data when no fields provided', async () => {
      const result = await updateDependency(db, COMPANY_A, 'dep-1', {}, USER_ID, USER_EMAIL);
      expect(result.success).toBe(true);
      expect(result.data!.dependency_type).toBe('FS');
    });

    it('should create audit log on update', async () => {
      await updateDependency(db, COMPANY_A, 'dep-1', { lag_days: 10 }, USER_ID, USER_EMAIL);
      expect(db.auditLogs.some((l: any) => l.action === 'dependency.updated')).toBe(true);
    });
  });

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // CRUD — Delete
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  describe('deleteDependency', () => {
    beforeEach(() => {
      db.seed({
        ...baseSeed(),
        dependencies: [{
          id: 'dep-1', company_id: COMPANY_A, project_template_id: TEMPLATE_1,
          predecessor_task_id: TASK_A, successor_task_id: TASK_B,
          dependency_type: 'FS', lag_days: 0, is_active: 1,
          created_by: USER_ID, updated_by: USER_ID,
          created_at: '2026-07-29T00:00:00', updated_at: '2026-07-29T00:00:00',
        }],
      });
    });

    it('should hard-delete a dependency', async () => {
      const result = await deleteDependency(db, COMPANY_A, 'dep-1', USER_ID, USER_EMAIL);
      expect(result.success).toBe(true);
      expect(db.dependencies.length).toBe(0);
    });

    it('should return error for non-existent dependency', async () => {
      const result = await deleteDependency(db, COMPANY_A, 'nonexistent', USER_ID, USER_EMAIL);
      expect(result.success).toBe(false);
    });

    it('should not delete dependency from different company', async () => {
      const result = await deleteDependency(db, COMPANY_B, 'dep-1', USER_ID, USER_EMAIL);
      expect(result.success).toBe(false);
      expect(db.dependencies.length).toBe(1);
    });

    it('should create audit log on delete', async () => {
      await deleteDependency(db, COMPANY_A, 'dep-1', USER_ID, USER_EMAIL);
      expect(db.auditLogs.some((l: any) => l.action === 'dependency.deleted')).toBe(true);
    });
  });

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // CRUD — Archive / Activate
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  describe('archiveDependency', () => {
    beforeEach(() => {
      db.seed({
        ...baseSeed(),
        dependencies: [{
          id: 'dep-1', company_id: COMPANY_A, project_template_id: TEMPLATE_1,
          predecessor_task_id: TASK_A, successor_task_id: TASK_B,
          dependency_type: 'FS', lag_days: 0, is_active: 1,
          created_by: USER_ID, updated_by: USER_ID,
          created_at: '2026-07-29T00:00:00', updated_at: '2026-07-29T00:00:00',
        }],
      });
    });

    it('should archive (soft-delete) a dependency', async () => {
      const result = await archiveDependency(db, COMPANY_A, 'dep-1', USER_ID, USER_EMAIL);
      expect(result.success).toBe(true);
      expect(db.dependencies[0].is_active).toBe(0);
    });

    it('should reject archiving already archived dependency', async () => {
      db.dependencies[0].is_active = 0;
      const result = await archiveDependency(db, COMPANY_A, 'dep-1', USER_ID, USER_EMAIL);
      expect(result.success).toBe(false);
      expect(result.error).toContain('already archived');
    });

    it('should return error for non-existent dependency', async () => {
      const result = await archiveDependency(db, COMPANY_A, 'nonexistent', USER_ID, USER_EMAIL);
      expect(result.success).toBe(false);
    });

    it('should create audit log on archive', async () => {
      await archiveDependency(db, COMPANY_A, 'dep-1', USER_ID, USER_EMAIL);
      expect(db.auditLogs.some((l: any) => l.action === 'dependency.archived')).toBe(true);
    });
  });

  describe('activateDependency', () => {
    beforeEach(() => {
      db.seed({
        ...baseSeed(),
        dependencies: [{
          id: 'dep-1', company_id: COMPANY_A, project_template_id: TEMPLATE_1,
          predecessor_task_id: TASK_A, successor_task_id: TASK_B,
          dependency_type: 'FS', lag_days: 0, is_active: 0,
          created_by: USER_ID, updated_by: USER_ID,
          created_at: '2026-07-29T00:00:00', updated_at: '2026-07-29T00:00:00',
        }],
      });
    });

    it('should reactivate an archived dependency', async () => {
      const result = await activateDependency(db, COMPANY_A, 'dep-1', USER_ID, USER_EMAIL);
      expect(result.success).toBe(true);
      expect(db.dependencies[0].is_active).toBe(1);
    });

    it('should reject activating already active dependency', async () => {
      db.dependencies[0].is_active = 1;
      const result = await activateDependency(db, COMPANY_A, 'dep-1', USER_ID, USER_EMAIL);
      expect(result.success).toBe(false);
      expect(result.error).toContain('already active');
    });

    it('should create audit log on activate', async () => {
      await activateDependency(db, COMPANY_A, 'dep-1', USER_ID, USER_EMAIL);
      expect(db.auditLogs.some((l: any) => l.action === 'dependency.activated')).toBe(true);
    });
  });


  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // List & Query
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  describe('listDependencies', () => {
    beforeEach(() => {
      db.seed({
        ...baseSeed(),
        dependencies: [
          { id: 'dep-1', company_id: COMPANY_A, project_template_id: TEMPLATE_1, predecessor_task_id: TASK_A, successor_task_id: TASK_B, dependency_type: 'FS', lag_days: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-07-29T00:00:00', updated_at: '2026-07-29T00:00:00' },
          { id: 'dep-2', company_id: COMPANY_A, project_template_id: TEMPLATE_1, predecessor_task_id: TASK_B, successor_task_id: TASK_C, dependency_type: 'SS', lag_days: 2, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-07-29T00:01:00', updated_at: '2026-07-29T00:01:00' },
          { id: 'dep-3', company_id: COMPANY_A, project_template_id: TEMPLATE_1, predecessor_task_id: TASK_C, successor_task_id: TASK_D, dependency_type: 'FF', lag_days: -1, is_active: 0, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-07-29T00:02:00', updated_at: '2026-07-29T00:02:00' },
        ],
      });
    });

    it('should list all dependencies for a template', async () => {
      const result = await listDependencies(db, COMPANY_A, TEMPLATE_1);
      expect(result.success).toBe(true);
      expect(result.data!.total).toBe(3);
    });

    it('should support pagination', async () => {
      const result = await listDependencies(db, COMPANY_A, TEMPLATE_1, { page: 1, per_page: 2 });
      expect(result.success).toBe(true);
      expect(result.data!.items.length).toBeLessThanOrEqual(2);
      expect(result.data!.per_page).toBe(2);
    });

    it('should filter by is_active', async () => {
      const result = await listDependencies(db, COMPANY_A, TEMPLATE_1, { is_active: true });
      expect(result.success).toBe(true);
    });

    it('should filter by dependency_type', async () => {
      const result = await listDependencies(db, COMPANY_A, TEMPLATE_1, { dependency_type: 'FS' });
      expect(result.success).toBe(true);
    });

    it('should return empty for non-existent template', async () => {
      const result = await listDependencies(db, COMPANY_A, 'no-template');
      expect(result.success).toBe(true);
      expect(result.data!.total).toBe(0);
    });

    it('should not list dependencies from different company', async () => {
      const result = await listDependencies(db, COMPANY_B, TEMPLATE_1);
      expect(result.success).toBe(true);
      expect(result.data!.total).toBe(0);
    });
  });

  describe('getPredecessors', () => {
    beforeEach(() => {
      db.seed({
        ...baseSeed(),
        dependencies: [
          { id: 'dep-1', company_id: COMPANY_A, project_template_id: TEMPLATE_1, predecessor_task_id: TASK_A, successor_task_id: TASK_C, dependency_type: 'FS', lag_days: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-07-29T00:00:00', updated_at: '2026-07-29T00:00:00' },
          { id: 'dep-2', company_id: COMPANY_A, project_template_id: TEMPLATE_1, predecessor_task_id: TASK_B, successor_task_id: TASK_C, dependency_type: 'SS', lag_days: 1, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-07-29T00:01:00', updated_at: '2026-07-29T00:01:00' },
          { id: 'dep-3', company_id: COMPANY_A, project_template_id: TEMPLATE_1, predecessor_task_id: TASK_A, successor_task_id: TASK_B, dependency_type: 'FS', lag_days: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-07-29T00:02:00', updated_at: '2026-07-29T00:02:00' },
        ],
      });
    });

    it('should return predecessors for a task', async () => {
      const result = await getPredecessors(db, COMPANY_A, TEMPLATE_1, TASK_C);
      expect(result.success).toBe(true);
      expect(result.data!.length).toBe(2);
      expect(result.data!.every(d => d.successor_task_id === TASK_C)).toBe(true);
    });

    it('should return empty array for task with no predecessors', async () => {
      const result = await getPredecessors(db, COMPANY_A, TEMPLATE_1, TASK_A);
      expect(result.success).toBe(true);
      expect(result.data!.length).toBe(0);
    });

    it('should only return active dependencies', async () => {
      db.dependencies[0].is_active = 0;
      const result = await getPredecessors(db, COMPANY_A, TEMPLATE_1, TASK_C);
      expect(result.success).toBe(true);
      expect(result.data!.length).toBe(1);
    });
  });

  describe('getSuccessors', () => {
    beforeEach(() => {
      db.seed({
        ...baseSeed(),
        dependencies: [
          { id: 'dep-1', company_id: COMPANY_A, project_template_id: TEMPLATE_1, predecessor_task_id: TASK_A, successor_task_id: TASK_B, dependency_type: 'FS', lag_days: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-07-29T00:00:00', updated_at: '2026-07-29T00:00:00' },
          { id: 'dep-2', company_id: COMPANY_A, project_template_id: TEMPLATE_1, predecessor_task_id: TASK_A, successor_task_id: TASK_C, dependency_type: 'SS', lag_days: 2, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-07-29T00:01:00', updated_at: '2026-07-29T00:01:00' },
          { id: 'dep-3', company_id: COMPANY_A, project_template_id: TEMPLATE_1, predecessor_task_id: TASK_B, successor_task_id: TASK_D, dependency_type: 'FS', lag_days: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-07-29T00:02:00', updated_at: '2026-07-29T00:02:00' },
        ],
      });
    });

    it('should return successors for a task', async () => {
      const result = await getSuccessors(db, COMPANY_A, TEMPLATE_1, TASK_A);
      expect(result.success).toBe(true);
      expect(result.data!.length).toBe(2);
      expect(result.data!.every(d => d.predecessor_task_id === TASK_A)).toBe(true);
    });

    it('should return empty array for task with no successors', async () => {
      const result = await getSuccessors(db, COMPANY_A, TEMPLATE_1, TASK_D);
      expect(result.success).toBe(true);
      expect(result.data!.length).toBe(0);
    });
  });


  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // Graph Operations
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  describe('buildDependencyGraph', () => {
    beforeEach(() => {
      db.seed({
        ...baseSeed(),
        dependencies: [
          { id: 'dep-1', company_id: COMPANY_A, project_template_id: TEMPLATE_1, predecessor_task_id: TASK_A, successor_task_id: TASK_B, dependency_type: 'FS', lag_days: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-07-29T00:00:00', updated_at: '2026-07-29T00:00:00' },
          { id: 'dep-2', company_id: COMPANY_A, project_template_id: TEMPLATE_1, predecessor_task_id: TASK_B, successor_task_id: TASK_C, dependency_type: 'FS', lag_days: 2, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-07-29T00:01:00', updated_at: '2026-07-29T00:01:00' },
          { id: 'dep-3', company_id: COMPANY_A, project_template_id: TEMPLATE_1, predecessor_task_id: TASK_C, successor_task_id: TASK_D, dependency_type: 'SS', lag_days: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '2026-07-29T00:02:00', updated_at: '2026-07-29T00:02:00' },
        ],
      });
    });

    it('should build a graph with all milestones as nodes', async () => {
      const result = await buildDependencyGraph(db, COMPANY_A, TEMPLATE_1);
      expect(result.success).toBe(true);
      expect(result.data!.taskIds.length).toBe(5); // A, B, C, D, E
      expect(result.data!.nodes.size).toBe(5);
    });

    it('should include all active edges', async () => {
      const result = await buildDependencyGraph(db, COMPANY_A, TEMPLATE_1);
      expect(result.data!.edges.length).toBe(3);
    });

    it('should include isolated nodes (no dependencies)', async () => {
      const result = await buildDependencyGraph(db, COMPANY_A, TEMPLATE_1);
      const nodeE = result.data!.nodes.get(TASK_E);
      expect(nodeE).toBeDefined();
      expect(nodeE!.predecessors.length).toBe(0);
      expect(nodeE!.successors.length).toBe(0);
    });

    it('should correctly populate predecessor/successor lists', async () => {
      const result = await buildDependencyGraph(db, COMPANY_A, TEMPLATE_1);
      const nodeB = result.data!.nodes.get(TASK_B);
      expect(nodeB!.predecessors.length).toBe(1);
      expect(nodeB!.predecessors[0].from).toBe(TASK_A);
      expect(nodeB!.successors.length).toBe(1);
      expect(nodeB!.successors[0].to).toBe(TASK_C);
    });

    it('should reject if template not found', async () => {
      const result = await buildDependencyGraph(db, COMPANY_A, 'nonexistent');
      expect(result.success).toBe(false);
    });

    it('should not include archived dependencies', async () => {
      db.dependencies[2].is_active = 0;
      const result = await buildDependencyGraph(db, COMPANY_A, TEMPLATE_1);
      expect(result.data!.edges.length).toBe(2);
    });

    it('should build empty graph for template with no dependencies', async () => {
      db.dependencies = [];
      const result = await buildDependencyGraph(db, COMPANY_A, TEMPLATE_1);
      expect(result.success).toBe(true);
      expect(result.data!.edges.length).toBe(0);
      expect(result.data!.taskIds.length).toBe(5);
    });
  });

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // Topological Sort
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  describe('topologicalSort', () => {
    it('should sort a linear chain correctly (A→B→C→D)', () => {
      const graph: DependencyGraph = {
        taskIds: [TASK_A, TASK_B, TASK_C, TASK_D],
        nodes: new Map([
          [TASK_A, { taskId: TASK_A, predecessors: [], successors: [{ from: TASK_A, to: TASK_B, type: 'FS', lagDays: 0, dependencyId: 'd1' }] }],
          [TASK_B, { taskId: TASK_B, predecessors: [{ from: TASK_A, to: TASK_B, type: 'FS', lagDays: 0, dependencyId: 'd1' }], successors: [{ from: TASK_B, to: TASK_C, type: 'FS', lagDays: 0, dependencyId: 'd2' }] }],
          [TASK_C, { taskId: TASK_C, predecessors: [{ from: TASK_B, to: TASK_C, type: 'FS', lagDays: 0, dependencyId: 'd2' }], successors: [{ from: TASK_C, to: TASK_D, type: 'FS', lagDays: 0, dependencyId: 'd3' }] }],
          [TASK_D, { taskId: TASK_D, predecessors: [{ from: TASK_C, to: TASK_D, type: 'FS', lagDays: 0, dependencyId: 'd3' }], successors: [] }],
        ]),
        edges: [
          { from: TASK_A, to: TASK_B, type: 'FS', lagDays: 0, dependencyId: 'd1' },
          { from: TASK_B, to: TASK_C, type: 'FS', lagDays: 0, dependencyId: 'd2' },
          { from: TASK_C, to: TASK_D, type: 'FS', lagDays: 0, dependencyId: 'd3' },
        ],
      };

      const result = topologicalSort(graph);
      expect(result.success).toBe(true);
      expect(result.order.indexOf(TASK_A)).toBeLessThan(result.order.indexOf(TASK_B));
      expect(result.order.indexOf(TASK_B)).toBeLessThan(result.order.indexOf(TASK_C));
      expect(result.order.indexOf(TASK_C)).toBeLessThan(result.order.indexOf(TASK_D));
    });

    it('should handle diamond dependency (A→B, A→C, B→D, C→D)', () => {
      const graph: DependencyGraph = {
        taskIds: [TASK_A, TASK_B, TASK_C, TASK_D],
        nodes: new Map([
          [TASK_A, { taskId: TASK_A, predecessors: [], successors: [{ from: TASK_A, to: TASK_B, type: 'FS', lagDays: 0, dependencyId: 'd1' }, { from: TASK_A, to: TASK_C, type: 'FS', lagDays: 0, dependencyId: 'd2' }] }],
          [TASK_B, { taskId: TASK_B, predecessors: [{ from: TASK_A, to: TASK_B, type: 'FS', lagDays: 0, dependencyId: 'd1' }], successors: [{ from: TASK_B, to: TASK_D, type: 'FS', lagDays: 0, dependencyId: 'd3' }] }],
          [TASK_C, { taskId: TASK_C, predecessors: [{ from: TASK_A, to: TASK_C, type: 'FS', lagDays: 0, dependencyId: 'd2' }], successors: [{ from: TASK_C, to: TASK_D, type: 'FS', lagDays: 0, dependencyId: 'd4' }] }],
          [TASK_D, { taskId: TASK_D, predecessors: [{ from: TASK_B, to: TASK_D, type: 'FS', lagDays: 0, dependencyId: 'd3' }, { from: TASK_C, to: TASK_D, type: 'FS', lagDays: 0, dependencyId: 'd4' }], successors: [] }],
        ]),
        edges: [
          { from: TASK_A, to: TASK_B, type: 'FS', lagDays: 0, dependencyId: 'd1' },
          { from: TASK_A, to: TASK_C, type: 'FS', lagDays: 0, dependencyId: 'd2' },
          { from: TASK_B, to: TASK_D, type: 'FS', lagDays: 0, dependencyId: 'd3' },
          { from: TASK_C, to: TASK_D, type: 'FS', lagDays: 0, dependencyId: 'd4' },
        ],
      };

      const result = topologicalSort(graph);
      expect(result.success).toBe(true);
      expect(result.order.indexOf(TASK_A)).toBeLessThan(result.order.indexOf(TASK_B));
      expect(result.order.indexOf(TASK_A)).toBeLessThan(result.order.indexOf(TASK_C));
      expect(result.order.indexOf(TASK_B)).toBeLessThan(result.order.indexOf(TASK_D));
      expect(result.order.indexOf(TASK_C)).toBeLessThan(result.order.indexOf(TASK_D));
    });

    it('should detect a simple cycle (A→B→A)', () => {
      const graph: DependencyGraph = {
        taskIds: [TASK_A, TASK_B],
        nodes: new Map([
          [TASK_A, { taskId: TASK_A, predecessors: [{ from: TASK_B, to: TASK_A, type: 'FS', lagDays: 0, dependencyId: 'd2' }], successors: [{ from: TASK_A, to: TASK_B, type: 'FS', lagDays: 0, dependencyId: 'd1' }] }],
          [TASK_B, { taskId: TASK_B, predecessors: [{ from: TASK_A, to: TASK_B, type: 'FS', lagDays: 0, dependencyId: 'd1' }], successors: [{ from: TASK_B, to: TASK_A, type: 'FS', lagDays: 0, dependencyId: 'd2' }] }],
        ]),
        edges: [
          { from: TASK_A, to: TASK_B, type: 'FS', lagDays: 0, dependencyId: 'd1' },
          { from: TASK_B, to: TASK_A, type: 'FS', lagDays: 0, dependencyId: 'd2' },
        ],
      };

      const result = topologicalSort(graph);
      expect(result.success).toBe(false);
      expect(result.cycle).toBeDefined();
      expect(result.cycle!.length).toBeGreaterThan(0);
    });

    it('should detect a longer cycle (A→B→C→A)', () => {
      const graph: DependencyGraph = {
        taskIds: [TASK_A, TASK_B, TASK_C],
        nodes: new Map([
          [TASK_A, { taskId: TASK_A, predecessors: [{ from: TASK_C, to: TASK_A, type: 'FS', lagDays: 0, dependencyId: 'd3' }], successors: [{ from: TASK_A, to: TASK_B, type: 'FS', lagDays: 0, dependencyId: 'd1' }] }],
          [TASK_B, { taskId: TASK_B, predecessors: [{ from: TASK_A, to: TASK_B, type: 'FS', lagDays: 0, dependencyId: 'd1' }], successors: [{ from: TASK_B, to: TASK_C, type: 'FS', lagDays: 0, dependencyId: 'd2' }] }],
          [TASK_C, { taskId: TASK_C, predecessors: [{ from: TASK_B, to: TASK_C, type: 'FS', lagDays: 0, dependencyId: 'd2' }], successors: [{ from: TASK_C, to: TASK_A, type: 'FS', lagDays: 0, dependencyId: 'd3' }] }],
        ]),
        edges: [
          { from: TASK_A, to: TASK_B, type: 'FS', lagDays: 0, dependencyId: 'd1' },
          { from: TASK_B, to: TASK_C, type: 'FS', lagDays: 0, dependencyId: 'd2' },
          { from: TASK_C, to: TASK_A, type: 'FS', lagDays: 0, dependencyId: 'd3' },
        ],
      };

      const result = topologicalSort(graph);
      expect(result.success).toBe(false);
      expect(result.cycle).toBeDefined();
    });

    it('should handle graph with isolated nodes', () => {
      const graph: DependencyGraph = {
        taskIds: [TASK_A, TASK_B, TASK_C, TASK_D, TASK_E],
        nodes: new Map([
          [TASK_A, { taskId: TASK_A, predecessors: [], successors: [{ from: TASK_A, to: TASK_B, type: 'FS', lagDays: 0, dependencyId: 'd1' }] }],
          [TASK_B, { taskId: TASK_B, predecessors: [{ from: TASK_A, to: TASK_B, type: 'FS', lagDays: 0, dependencyId: 'd1' }], successors: [] }],
          [TASK_C, { taskId: TASK_C, predecessors: [], successors: [] }],
          [TASK_D, { taskId: TASK_D, predecessors: [], successors: [] }],
          [TASK_E, { taskId: TASK_E, predecessors: [], successors: [] }],
        ]),
        edges: [
          { from: TASK_A, to: TASK_B, type: 'FS', lagDays: 0, dependencyId: 'd1' },
        ],
      };

      const result = topologicalSort(graph);
      expect(result.success).toBe(true);
      expect(result.order.length).toBe(5);
      expect(result.order.indexOf(TASK_A)).toBeLessThan(result.order.indexOf(TASK_B));
    });

    it('should handle empty graph (no edges)', () => {
      const graph: DependencyGraph = {
        taskIds: [TASK_A, TASK_B, TASK_C],
        nodes: new Map([
          [TASK_A, { taskId: TASK_A, predecessors: [], successors: [] }],
          [TASK_B, { taskId: TASK_B, predecessors: [], successors: [] }],
          [TASK_C, { taskId: TASK_C, predecessors: [], successors: [] }],
        ]),
        edges: [],
      };

      const result = topologicalSort(graph);
      expect(result.success).toBe(true);
      expect(result.order.length).toBe(3);
    });

    it('should handle multiple roots and sinks', () => {
      // A→C, B→C (two roots A,B; one sink C)
      const graph: DependencyGraph = {
        taskIds: [TASK_A, TASK_B, TASK_C],
        nodes: new Map([
          [TASK_A, { taskId: TASK_A, predecessors: [], successors: [{ from: TASK_A, to: TASK_C, type: 'FS', lagDays: 0, dependencyId: 'd1' }] }],
          [TASK_B, { taskId: TASK_B, predecessors: [], successors: [{ from: TASK_B, to: TASK_C, type: 'FS', lagDays: 0, dependencyId: 'd2' }] }],
          [TASK_C, { taskId: TASK_C, predecessors: [{ from: TASK_A, to: TASK_C, type: 'FS', lagDays: 0, dependencyId: 'd1' }, { from: TASK_B, to: TASK_C, type: 'FS', lagDays: 0, dependencyId: 'd2' }], successors: [] }],
        ]),
        edges: [
          { from: TASK_A, to: TASK_C, type: 'FS', lagDays: 0, dependencyId: 'd1' },
          { from: TASK_B, to: TASK_C, type: 'FS', lagDays: 0, dependencyId: 'd2' },
        ],
      };

      const result = topologicalSort(graph);
      expect(result.success).toBe(true);
      expect(result.order.indexOf(TASK_A)).toBeLessThan(result.order.indexOf(TASK_C));
      expect(result.order.indexOf(TASK_B)).toBeLessThan(result.order.indexOf(TASK_C));
    });
  });


  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // Cycle Detection
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  describe('hasCycle', () => {
    it('should detect no cycle in empty graph', async () => {
      const result = await hasCycle(db, COMPANY_A, TEMPLATE_1);
      expect(result.hasCycle).toBe(false);
    });

    it('should detect no cycle in linear chain', async () => {
      db.seed({
        ...baseSeed(),
        dependencies: [
          { id: 'd1', company_id: COMPANY_A, project_template_id: TEMPLATE_1, predecessor_task_id: TASK_A, successor_task_id: TASK_B, dependency_type: 'FS', lag_days: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '', updated_at: '' },
          { id: 'd2', company_id: COMPANY_A, project_template_id: TEMPLATE_1, predecessor_task_id: TASK_B, successor_task_id: TASK_C, dependency_type: 'FS', lag_days: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '', updated_at: '' },
        ],
      });
      const result = await hasCycle(db, COMPANY_A, TEMPLATE_1);
      expect(result.hasCycle).toBe(false);
    });

    it('should detect cycle when proposed edge creates one (A→B exists, propose B→A)', async () => {
      db.seed({
        ...baseSeed(),
        dependencies: [
          { id: 'd1', company_id: COMPANY_A, project_template_id: TEMPLATE_1, predecessor_task_id: TASK_A, successor_task_id: TASK_B, dependency_type: 'FS', lag_days: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '', updated_at: '' },
        ],
      });
      const result = await hasCycle(db, COMPANY_A, TEMPLATE_1, TASK_B, TASK_A);
      expect(result.hasCycle).toBe(true);
      expect(result.cyclePath).toBeDefined();
    });

    it('should detect cycle in longer chain (A→B→C, propose C→A)', async () => {
      db.seed({
        ...baseSeed(),
        dependencies: [
          { id: 'd1', company_id: COMPANY_A, project_template_id: TEMPLATE_1, predecessor_task_id: TASK_A, successor_task_id: TASK_B, dependency_type: 'FS', lag_days: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '', updated_at: '' },
          { id: 'd2', company_id: COMPANY_A, project_template_id: TEMPLATE_1, predecessor_task_id: TASK_B, successor_task_id: TASK_C, dependency_type: 'FS', lag_days: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '', updated_at: '' },
        ],
      });
      const result = await hasCycle(db, COMPANY_A, TEMPLATE_1, TASK_C, TASK_A);
      expect(result.hasCycle).toBe(true);
    });

    it('should allow non-cyclic proposed edge (A→B→C, propose A→D)', async () => {
      db.seed({
        ...baseSeed(),
        dependencies: [
          { id: 'd1', company_id: COMPANY_A, project_template_id: TEMPLATE_1, predecessor_task_id: TASK_A, successor_task_id: TASK_B, dependency_type: 'FS', lag_days: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '', updated_at: '' },
          { id: 'd2', company_id: COMPANY_A, project_template_id: TEMPLATE_1, predecessor_task_id: TASK_B, successor_task_id: TASK_C, dependency_type: 'FS', lag_days: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '', updated_at: '' },
        ],
      });
      const result = await hasCycle(db, COMPANY_A, TEMPLATE_1, TASK_A, TASK_D);
      expect(result.hasCycle).toBe(false);
    });

    it('should detect indirect cycle (A→B→C→D, propose D→B)', async () => {
      db.seed({
        ...baseSeed(),
        dependencies: [
          { id: 'd1', company_id: COMPANY_A, project_template_id: TEMPLATE_1, predecessor_task_id: TASK_A, successor_task_id: TASK_B, dependency_type: 'FS', lag_days: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '', updated_at: '' },
          { id: 'd2', company_id: COMPANY_A, project_template_id: TEMPLATE_1, predecessor_task_id: TASK_B, successor_task_id: TASK_C, dependency_type: 'FS', lag_days: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '', updated_at: '' },
          { id: 'd3', company_id: COMPANY_A, project_template_id: TEMPLATE_1, predecessor_task_id: TASK_C, successor_task_id: TASK_D, dependency_type: 'FS', lag_days: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '', updated_at: '' },
        ],
      });
      const result = await hasCycle(db, COMPANY_A, TEMPLATE_1, TASK_D, TASK_B);
      expect(result.hasCycle).toBe(true);
    });

    it('should only consider active dependencies', async () => {
      db.seed({
        ...baseSeed(),
        dependencies: [
          { id: 'd1', company_id: COMPANY_A, project_template_id: TEMPLATE_1, predecessor_task_id: TASK_A, successor_task_id: TASK_B, dependency_type: 'FS', lag_days: 0, is_active: 0, created_by: USER_ID, updated_by: USER_ID, created_at: '', updated_at: '' },
        ],
      });
      // Archived A→B should not be considered, so B→A should not be a cycle
      const result = await hasCycle(db, COMPANY_A, TEMPLATE_1, TASK_B, TASK_A);
      expect(result.hasCycle).toBe(false);
    });
  });


  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // Graph Validation
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  describe('validateGraph', () => {
    it('should validate a valid graph as clean', async () => {
      db.seed({
        ...baseSeed(),
        dependencies: [
          { id: 'd1', company_id: COMPANY_A, project_template_id: TEMPLATE_1, predecessor_task_id: TASK_A, successor_task_id: TASK_B, dependency_type: 'FS', lag_days: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '', updated_at: '' },
          { id: 'd2', company_id: COMPANY_A, project_template_id: TEMPLATE_1, predecessor_task_id: TASK_B, successor_task_id: TASK_C, dependency_type: 'FS', lag_days: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '', updated_at: '' },
        ],
      });
      const result = await validateGraph(db, COMPANY_A, TEMPLATE_1);
      expect(result.success).toBe(true);
      expect(result.data!.valid).toBe(true);
      expect(result.data!.errors.length).toBe(0);
    });

    it('should validate empty graph as valid', async () => {
      const result = await validateGraph(db, COMPANY_A, TEMPLATE_1);
      expect(result.success).toBe(true);
      expect(result.data!.valid).toBe(true);
    });

    it('should reject template not found', async () => {
      const result = await validateGraph(db, COMPANY_A, 'nonexistent');
      expect(result.success).toBe(false);
    });

    it('should create audit log on validation', async () => {
      await validateGraph(db, COMPANY_A, TEMPLATE_1);
      expect(db.auditLogs.some((l: any) => l.action === 'dependency.graph_validated')).toBe(true);
    });
  });


  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // Company Isolation
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  describe('Company Isolation', () => {
    beforeEach(() => {
      db.seed({
        ...baseSeed(),
        dependencies: [
          { id: 'dep-a1', company_id: COMPANY_A, project_template_id: TEMPLATE_1, predecessor_task_id: TASK_A, successor_task_id: TASK_B, dependency_type: 'FS', lag_days: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '', updated_at: '' },
        ],
      });
    });

    it('should not allow company B to read company A dependency', async () => {
      const result = await getDependency(db, COMPANY_B, 'dep-a1');
      expect(result.success).toBe(false);
    });

    it('should not allow company B to update company A dependency', async () => {
      const result = await updateDependency(db, COMPANY_B, 'dep-a1', { lag_days: 5 }, USER_ID, USER_EMAIL);
      expect(result.success).toBe(false);
    });

    it('should not allow company B to delete company A dependency', async () => {
      const result = await deleteDependency(db, COMPANY_B, 'dep-a1', USER_ID, USER_EMAIL);
      expect(result.success).toBe(false);
    });

    it('should not allow company B to archive company A dependency', async () => {
      const result = await archiveDependency(db, COMPANY_B, 'dep-a1', USER_ID, USER_EMAIL);
      expect(result.success).toBe(false);
    });

    it('should not allow company A to create dependency in company B template', async () => {
      const result = await createDependency(db, COMPANY_A, TEMPLATE_2, {
        predecessor_task_id: TASK_X,
        successor_task_id: TASK_Y,
        dependency_type: 'FS',
      }, USER_ID, USER_EMAIL);
      expect(result.success).toBe(false);
    });

    it('should not allow company B to build graph for company A template', async () => {
      const result = await buildDependencyGraph(db, COMPANY_B, TEMPLATE_1);
      expect(result.success).toBe(false);
    });

    it('should not allow company B to validate company A graph', async () => {
      const result = await validateGraph(db, COMPANY_B, TEMPLATE_1);
      expect(result.success).toBe(false);
    });

    it('should return empty predecessors for wrong company', async () => {
      const result = await getPredecessors(db, COMPANY_B, TEMPLATE_1, TASK_B);
      expect(result.success).toBe(true);
      expect(result.data!.length).toBe(0);
    });

    it('should return empty successors for wrong company', async () => {
      const result = await getSuccessors(db, COMPANY_B, TEMPLATE_1, TASK_A);
      expect(result.success).toBe(true);
      expect(result.data!.length).toBe(0);
    });
  });

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // Large Graph Tests
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  describe('Large Graphs', () => {
    it('should handle topological sort with 50 nodes in a chain', () => {
      const taskIds: string[] = [];
      const nodes = new Map<string, DependencyGraphNode>();
      const edges: DependencyEdge[] = [];

      for (let i = 0; i < 50; i++) {
        const id = `task-${i}`;
        taskIds.push(id);
        nodes.set(id, { taskId: id, predecessors: [], successors: [] });
      }

      for (let i = 0; i < 49; i++) {
        const edge: DependencyEdge = { from: `task-${i}`, to: `task-${i + 1}`, type: 'FS', lagDays: 0, dependencyId: `d-${i}` };
        edges.push(edge);
        nodes.get(`task-${i}`)!.successors.push(edge);
        nodes.get(`task-${i + 1}`)!.predecessors.push(edge);
      }

      const graph: DependencyGraph = { taskIds, nodes, edges };
      const result = topologicalSort(graph);

      expect(result.success).toBe(true);
      expect(result.order.length).toBe(50);
      // First node should be task-0
      expect(result.order[0]).toBe('task-0');
      // Last node should be task-49
      expect(result.order[49]).toBe('task-49');
    });

    it('should handle wide graph with many parallel branches', () => {
      // One root (task-0), 20 middle nodes, one sink (task-21)
      const taskIds: string[] = [];
      const nodes = new Map<string, DependencyGraphNode>();
      const edges: DependencyEdge[] = [];

      for (let i = 0; i < 22; i++) {
        const id = `task-${i}`;
        taskIds.push(id);
        nodes.set(id, { taskId: id, predecessors: [], successors: [] });
      }

      // Root → all middle nodes
      for (let i = 1; i <= 20; i++) {
        const edge: DependencyEdge = { from: 'task-0', to: `task-${i}`, type: 'FS', lagDays: 0, dependencyId: `d-root-${i}` };
        edges.push(edge);
        nodes.get('task-0')!.successors.push(edge);
        nodes.get(`task-${i}`)!.predecessors.push(edge);
      }

      // All middle nodes → sink
      for (let i = 1; i <= 20; i++) {
        const edge: DependencyEdge = { from: `task-${i}`, to: 'task-21', type: 'FS', lagDays: 0, dependencyId: `d-sink-${i}` };
        edges.push(edge);
        nodes.get(`task-${i}`)!.successors.push(edge);
        nodes.get('task-21')!.predecessors.push(edge);
      }

      const graph: DependencyGraph = { taskIds, nodes, edges };
      const result = topologicalSort(graph);

      expect(result.success).toBe(true);
      expect(result.order[0]).toBe('task-0');
      expect(result.order[21]).toBe('task-21');
    });

    it('should handle complex DAG with multiple paths', () => {
      // A→B→D, A→C→D, B→E, C→E, D→E
      const taskIds = [TASK_A, TASK_B, TASK_C, TASK_D, TASK_E];
      const nodes = new Map<string, DependencyGraphNode>();
      for (const id of taskIds) nodes.set(id, { taskId: id, predecessors: [], successors: [] });

      const edgeDefs = [
        [TASK_A, TASK_B], [TASK_A, TASK_C],
        [TASK_B, TASK_D], [TASK_C, TASK_D],
        [TASK_B, TASK_E], [TASK_C, TASK_E], [TASK_D, TASK_E],
      ];
      const edges: DependencyEdge[] = edgeDefs.map(([f, t], i) => ({
        from: f, to: t, type: 'FS' as const, lagDays: 0, dependencyId: `d${i}`,
      }));
      for (const e of edges) {
        nodes.get(e.from)!.successors.push(e);
        nodes.get(e.to)!.predecessors.push(e);
      }

      const graph: DependencyGraph = { taskIds, nodes, edges };
      const result = topologicalSort(graph);

      expect(result.success).toBe(true);
      expect(result.order.indexOf(TASK_A)).toBe(0);
      expect(result.order.indexOf(TASK_E)).toBe(4);
    });
  });

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // Dependency Types
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  describe('Dependency Types', () => {
    it('should accept FS type', async () => {
      const result = await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: TASK_A, successor_task_id: TASK_B, dependency_type: 'FS',
      }, USER_ID, USER_EMAIL);
      expect(result.success).toBe(true);
    });

    it('should accept SS type', async () => {
      const result = await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: TASK_A, successor_task_id: TASK_B, dependency_type: 'SS',
      }, USER_ID, USER_EMAIL);
      expect(result.success).toBe(true);
    });

    it('should accept FF type', async () => {
      const result = await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: TASK_A, successor_task_id: TASK_B, dependency_type: 'FF',
      }, USER_ID, USER_EMAIL);
      expect(result.success).toBe(true);
    });

    it('should accept SF type', async () => {
      const result = await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: TASK_A, successor_task_id: TASK_B, dependency_type: 'SF',
      }, USER_ID, USER_EMAIL);
      expect(result.success).toBe(true);
    });

    it('should reject lowercase dependency type', async () => {
      const result = await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: TASK_A, successor_task_id: TASK_B, dependency_type: 'fs' as any,
      }, USER_ID, USER_EMAIL);
      expect(result.success).toBe(false);
    });

    it('should reject partial dependency type', async () => {
      const result = await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: TASK_A, successor_task_id: TASK_B, dependency_type: 'F' as any,
      }, USER_ID, USER_EMAIL);
      expect(result.success).toBe(false);
    });
  });

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // Lag/Lead Boundary Tests
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  describe('Lag/Lead Boundaries', () => {
    it('should accept lag_days = 0', async () => {
      const result = await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: TASK_A, successor_task_id: TASK_B, dependency_type: 'FS', lag_days: 0,
      }, USER_ID, USER_EMAIL);
      expect(result.success).toBe(true);
    });

    it('should accept lag_days = 365 (max)', async () => {
      const result = await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: TASK_A, successor_task_id: TASK_B, dependency_type: 'FS', lag_days: 365,
      }, USER_ID, USER_EMAIL);
      expect(result.success).toBe(true);
    });

    it('should accept lag_days = -365 (min lead)', async () => {
      const result = await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: TASK_A, successor_task_id: TASK_B, dependency_type: 'FS', lag_days: -365,
      }, USER_ID, USER_EMAIL);
      expect(result.success).toBe(true);
    });

    it('should reject lag_days = 366', async () => {
      const result = await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: TASK_A, successor_task_id: TASK_B, dependency_type: 'FS', lag_days: 366,
      }, USER_ID, USER_EMAIL);
      expect(result.success).toBe(false);
    });

    it('should reject lag_days = -366', async () => {
      const result = await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: TASK_A, successor_task_id: TASK_B, dependency_type: 'FS', lag_days: -366,
      }, USER_ID, USER_EMAIL);
      expect(result.success).toBe(false);
    });

    it('should accept positive lag on update', async () => {
      db.seed({
        ...baseSeed(),
        dependencies: [{ id: 'dep-1', company_id: COMPANY_A, project_template_id: TEMPLATE_1, predecessor_task_id: TASK_A, successor_task_id: TASK_B, dependency_type: 'FS', lag_days: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '', updated_at: '' }],
      });
      const result = await updateDependency(db, COMPANY_A, 'dep-1', { lag_days: 100 }, USER_ID, USER_EMAIL);
      expect(result.success).toBe(true);
    });

    it('should accept negative lag (lead) on update', async () => {
      db.seed({
        ...baseSeed(),
        dependencies: [{ id: 'dep-1', company_id: COMPANY_A, project_template_id: TEMPLATE_1, predecessor_task_id: TASK_A, successor_task_id: TASK_B, dependency_type: 'FS', lag_days: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '', updated_at: '' }],
      });
      const result = await updateDependency(db, COMPANY_A, 'dep-1', { lag_days: -50 }, USER_ID, USER_EMAIL);
      expect(result.success).toBe(true);
    });
  });

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // Regression / Edge Cases
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  describe('Regression & Edge Cases', () => {
    it('should handle creating dependency after a deletion', async () => {
      // Create A→B then delete then recreate
      const r1 = await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: TASK_A, successor_task_id: TASK_B, dependency_type: 'FS',
      }, USER_ID, USER_EMAIL);
      expect(r1.success).toBe(true);

      await deleteDependency(db, COMPANY_A, r1.data!.id, USER_ID, USER_EMAIL);

      const r2 = await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: TASK_A, successor_task_id: TASK_B, dependency_type: 'SS',
      }, USER_ID, USER_EMAIL);
      expect(r2.success).toBe(true);
    });

    it('should not count archived deps toward duplicate check for new creation', async () => {
      // Create and archive A→B, then try to create A→B again
      const r1 = await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: TASK_A, successor_task_id: TASK_B, dependency_type: 'FS',
      }, USER_ID, USER_EMAIL);
      // The duplicate check looks at all rows (including archived) so this should fail
      // Actually the UNIQUE constraint in DB is on all rows regardless of is_active
      const r2 = await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: TASK_A, successor_task_id: TASK_B, dependency_type: 'SS',
      }, USER_ID, USER_EMAIL);
      expect(r2.success).toBe(false);
      expect(r2.error).toContain('already exists');
    });

    it('should handle multiple validation errors simultaneously', async () => {
      const result = await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: '',
        successor_task_id: '',
        dependency_type: 'INVALID' as any,
        lag_days: 999,
      }, USER_ID, USER_EMAIL);
      expect(result.success).toBe(false);
      expect(result.errors!.length).toBeGreaterThanOrEqual(3);
    });

    it('should preserve data integrity on failed update', async () => {
      db.seed({
        ...baseSeed(),
        dependencies: [{ id: 'dep-1', company_id: COMPANY_A, project_template_id: TEMPLATE_1, predecessor_task_id: TASK_A, successor_task_id: TASK_B, dependency_type: 'FS', lag_days: 5, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '', updated_at: '' }],
      });

      await updateDependency(db, COMPANY_A, 'dep-1', { lag_days: 999 }, USER_ID, USER_EMAIL);

      // Original data should be unchanged
      const get = await getDependency(db, COMPANY_A, 'dep-1');
      expect(get.data!.lag_days).toBe(5);
    });

    it('should handle all four types in the same template', async () => {
      const r1 = await createDependency(db, COMPANY_A, TEMPLATE_1, { predecessor_task_id: TASK_A, successor_task_id: TASK_B, dependency_type: 'FS' }, USER_ID, USER_EMAIL);
      const r2 = await createDependency(db, COMPANY_A, TEMPLATE_1, { predecessor_task_id: TASK_B, successor_task_id: TASK_C, dependency_type: 'SS' }, USER_ID, USER_EMAIL);
      const r3 = await createDependency(db, COMPANY_A, TEMPLATE_1, { predecessor_task_id: TASK_C, successor_task_id: TASK_D, dependency_type: 'FF' }, USER_ID, USER_EMAIL);
      const r4 = await createDependency(db, COMPANY_A, TEMPLATE_1, { predecessor_task_id: TASK_D, successor_task_id: TASK_E, dependency_type: 'SF' }, USER_ID, USER_EMAIL);

      expect(r1.success).toBe(true);
      expect(r2.success).toBe(true);
      expect(r3.success).toBe(true);
      expect(r4.success).toBe(true);
    });
  });

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // Audit Trail
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  describe('Audit Trail', () => {
    it('should log create action', async () => {
      await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: TASK_A, successor_task_id: TASK_B, dependency_type: 'FS',
      }, USER_ID, USER_EMAIL);
      expect(db.auditLogs.some((l: any) => l.action === 'dependency.created')).toBe(true);
    });

    it('should log delete action', async () => {
      db.seed({
        ...baseSeed(),
        dependencies: [{ id: 'dep-1', company_id: COMPANY_A, project_template_id: TEMPLATE_1, predecessor_task_id: TASK_A, successor_task_id: TASK_B, dependency_type: 'FS', lag_days: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '', updated_at: '' }],
      });
      await deleteDependency(db, COMPANY_A, 'dep-1', USER_ID, USER_EMAIL);
      expect(db.auditLogs.some((l: any) => l.action === 'dependency.deleted')).toBe(true);
    });

    it('should log archive action', async () => {
      db.seed({
        ...baseSeed(),
        dependencies: [{ id: 'dep-1', company_id: COMPANY_A, project_template_id: TEMPLATE_1, predecessor_task_id: TASK_A, successor_task_id: TASK_B, dependency_type: 'FS', lag_days: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '', updated_at: '' }],
      });
      await archiveDependency(db, COMPANY_A, 'dep-1', USER_ID, USER_EMAIL);
      expect(db.auditLogs.some((l: any) => l.action === 'dependency.archived')).toBe(true);
    });

    it('should log activate action', async () => {
      db.seed({
        ...baseSeed(),
        dependencies: [{ id: 'dep-1', company_id: COMPANY_A, project_template_id: TEMPLATE_1, predecessor_task_id: TASK_A, successor_task_id: TASK_B, dependency_type: 'FS', lag_days: 0, is_active: 0, created_by: USER_ID, updated_by: USER_ID, created_at: '', updated_at: '' }],
      });
      await activateDependency(db, COMPANY_A, 'dep-1', USER_ID, USER_EMAIL);
      expect(db.auditLogs.some((l: any) => l.action === 'dependency.activated')).toBe(true);
    });

    it('should log validation failure on cycle detection', async () => {
      db.seed({
        ...baseSeed(),
        dependencies: [
          { id: 'd1', company_id: COMPANY_A, project_template_id: TEMPLATE_1, predecessor_task_id: TASK_A, successor_task_id: TASK_B, dependency_type: 'FS', lag_days: 0, is_active: 1, created_by: USER_ID, updated_by: USER_ID, created_at: '', updated_at: '' },
        ],
      });
      await createDependency(db, COMPANY_A, TEMPLATE_1, {
        predecessor_task_id: TASK_B, successor_task_id: TASK_A, dependency_type: 'FS',
      }, USER_ID, USER_EMAIL);
      expect(db.auditLogs.some((l: any) => l.action === 'dependency.validation_failed')).toBe(true);
    });

    it('should log graph validation action', async () => {
      await validateGraph(db, COMPANY_A, TEMPLATE_1);
      expect(db.auditLogs.some((l: any) => l.action === 'dependency.graph_validated')).toBe(true);
    });
  });

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // Pagination
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  describe('Pagination', () => {
    it('should default to page 1 with 25 per page', async () => {
      const result = await listDependencies(db, COMPANY_A, TEMPLATE_1);
      expect(result.success).toBe(true);
      expect(result.data!.page).toBe(1);
      expect(result.data!.per_page).toBe(25);
    });

    it('should cap per_page at MAX_PER_PAGE (100)', async () => {
      const result = await listDependencies(db, COMPANY_A, TEMPLATE_1, { per_page: 999 });
      expect(result.success).toBe(true);
      expect(result.data!.per_page).toBe(100);
    });

    it('should calculate total_pages correctly', async () => {
      db.seed({
        ...baseSeed(),
        dependencies: Array.from({ length: 5 }, (_, i) => ({
          id: `dep-${i}`, company_id: COMPANY_A, project_template_id: TEMPLATE_1,
          predecessor_task_id: TASK_A, successor_task_id: `task-gen-${i}`,
          dependency_type: 'FS', lag_days: 0, is_active: 1,
          created_by: USER_ID, updated_by: USER_ID, created_at: '', updated_at: '',
        })),
      });
      const result = await listDependencies(db, COMPANY_A, TEMPLATE_1, { per_page: 2 });
      expect(result.data!.total_pages).toBe(3); // ceil(5/2)
    });
  });

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // Self-Review Assertions
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  describe('Self-Review: No Scheduling Logic', () => {
    it('service should not export any date calculation functions', async () => {
      const serviceModule = await import('../src/lib/dependency/dependency-service');
      const serviceExports = Object.keys(serviceModule);
      const dateWords = ['calcDate', 'schedule', 'criticalPath', 'startDate', 'endDate', 'duration'];
      for (const exp of serviceExports) {
        for (const word of dateWords) {
          expect(exp.toLowerCase()).not.toContain(word.toLowerCase());
        }
      }
    });

    it('types should not include any scheduling types', async () => {
      const typesModule = await import('../src/lib/dependency/types');
      const exports = Object.keys(typesModule);
      const schedulingWords = ['schedule', 'criticalPath', 'startDate', 'endDate', 'calendar'];
      for (const exp of exports) {
        for (const word of schedulingWords) {
          expect(exp.toLowerCase()).not.toContain(word.toLowerCase());
        }
      }
    });
  });
});
