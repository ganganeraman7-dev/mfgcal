/**
 * Test: Template-Aware Department Seeding (Task #9)
 *
 * Verifies that ensureDefaultDepartments:
 * 1. Seeds from DEFAULT_DEPARTMENTS when flag is OFF (backward compat).
 * 2. Seeds from the active workflow template when flag is ON.
 * 3. Falls back to DEFAULT_DEPARTMENTS when no template/steps exist.
 * 4. Never overwrites existing departments (idempotent).
 * 5. Deduplicates template steps that share a department name.
 * 6. Generates correct department codes from names.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import {
  ensureDefaultDepartments,
  DEFAULT_DEPARTMENTS,
  toDepartmentCode,
} from '../src/lib/departments';

// ─── Mock D1 Database ─────────────────────────────────────────────────────────

interface DeptRow {
  id: string;
  company_id: string;
  department_code: string;
  department_name: string;
  default_sla_days: number;
  is_active: number;
  sort_order: number;
}

class MockStmt {
  private sql: string;
  private params: any[] = [];
  private db: MockD1;
  constructor(db: MockD1, sql: string) { this.db = db; this.sql = sql; }
  bind(...args: any[]) { this.params = args; return this; }
  async first<T>(): Promise<T | null> { return this.db._exec(this.sql, this.params, 'first') as any; }
  async all<T>(): Promise<{ results: T[] }> { return { results: this.db._exec(this.sql, this.params, 'all') as any }; }
  async run() { this.db._exec(this.sql, this.params, 'run'); return { success: true }; }
}

class MockD1 {
  private data: Record<string, any[]> = {};
  public insertedDepts: DeptRow[] = [];

  seed(table: string, rows: any[]) { this.data[table] = rows; }

  prepare(sql: string) { return new MockStmt(this, sql); }
  batch(stmts: any[]) { return Promise.all(stmts.map((s: any) => s.run())); }

  _exec(sql: string, params: any[], mode: string): any {
    // CREATE TABLE — no-op
    if (sql.includes('CREATE TABLE')) return null;

    // COUNT departments
    if (sql.includes('COUNT(*)') && sql.includes('departments')) {
      const companyId = params[0];
      const rows = (this.data['departments'] || []).filter(
        (d: any) => d.company_id === companyId && d.is_active === 1
      );
      const total = rows.length + this.insertedDepts.filter(d => d.company_id === companyId && d.is_active === 1).length;
      return mode === 'first' ? { c: total } : [{ c: total }];
    }

    // INSERT INTO departments
    if (sql.includes('INSERT') && sql.includes('departments')) {
      // Parse: INSERT OR IGNORE INTO departments (id, company_id, department_code, department_name, default_sla_days, is_active, sort_order)
      const row: DeptRow = {
        id: params[0],
        company_id: params[1],
        department_code: params[2],
        department_name: params[3],
        default_sla_days: params[4] ?? 5,
        is_active: 1,
        sort_order: params[params.length - 1] ?? 99,
      };
      // INSERT OR IGNORE: check if code already exists
      const existing = this.insertedDepts.find(
        d => d.company_id === row.company_id && d.department_code === row.department_code
      );
      if (!existing) {
        this.insertedDepts.push(row);
      }
      return null;
    }

    // Feature flag: use_dynamic_workflow
    if (sql.includes('use_dynamic_workflow') && sql.includes('companies')) {
      const id = params[0];
      const row = (this.data['companies'] || []).find((c: any) => c.id === id);
      return mode === 'first' ? row || null : [row].filter(Boolean);
    }

    // workflow_templates (not steps)
    if (sql.includes('workflow_templates') && !sql.includes('workflow_template_steps')) {
      const companyId = params[0];
      const rows = (this.data['workflow_templates'] || []).filter(
        (t: any) => t.company_id === companyId && t.is_active === 1
      );
      rows.sort((a: any, b: any) => b.is_default - a.is_default);
      return mode === 'first' ? rows[0] || null : rows;
    }

    // workflow_template_steps
    if (sql.includes('workflow_template_steps')) {
      const templateId = params[0];
      const rows = (this.data['workflow_template_steps'] || []).filter(
        (s: any) => s.template_id === templateId
      );
      rows.sort((a: any, b: any) => a.sequence - b.sequence || a.department_name.localeCompare(b.department_name));
      return mode === 'first' ? rows[0] || null : rows;
    }

    return mode === 'first' ? null : [];
  }
}

// ─── Test Data ────────────────────────────────────────────────────────────────

const COMPANY_ID = 'company-legacy';
const COMPANY_ID_DYNAMIC = 'company-dynamic';
const TEMPLATE_ID = 'template-rubber';

const RUBBER_STEPS = [
  { id: 'r1', template_id: TEMPLATE_ID, department_id: 'sales', department_name: 'Sales', sequence: 1, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1 },
  { id: 'r2', template_id: TEMPLATE_ID, department_id: 'rd', department_name: 'R&D', sequence: 2, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1 },
  { id: 'r3', template_id: TEMPLATE_ID, department_id: 'compound', department_name: 'Compound Development', sequence: 3, duration_days: 0, is_parallel: 1, parallel_group: 1, is_mandatory: 1 },
  { id: 'r4', template_id: TEMPLATE_ID, department_id: 'mold', department_name: 'Mold Design', sequence: 3, duration_days: 0, is_parallel: 1, parallel_group: 1, is_mandatory: 1 },
  { id: 'r5', template_id: TEMPLATE_ID, department_id: 'testing', department_name: 'Testing', sequence: 3, duration_days: 0, is_parallel: 1, parallel_group: 1, is_mandatory: 1 },
  { id: 'r6', template_id: TEMPLATE_ID, department_id: 'commercial', department_name: 'Commercial', sequence: 4, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1 },
  { id: 'r7', template_id: TEMPLATE_ID, department_id: 'director', department_name: 'Director Approval', sequence: 5, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1 },
];

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('toDepartmentCode', () => {
  it('maps known manufacturing names to legacy codes', () => {
    expect(toDepartmentCode('Business Development')).toBe('BD');
    expect(toDepartmentCode('Product Development')).toBe('PD');
    expect(toDepartmentCode('Manufacturing Engineering')).toBe('MFG_ENG');
    expect(toDepartmentCode('Tool Engineering')).toBe('TOOL_ENG');
    expect(toDepartmentCode('Material')).toBe('MATERIAL');
    expect(toDepartmentCode('Sourcing')).toBe('SOURCING');
    expect(toDepartmentCode('Customer Pricing')).toBe('PRICING');
    expect(toDepartmentCode('Management')).toBe('MGMT');
  });

  it('generates uppercase codes for new department names', () => {
    expect(toDepartmentCode('Compound Development')).toBe('COMPOUND_DEVELOPMENT');
    expect(toDepartmentCode('Mold Design')).toBe('MOLD_DESIGN');
    expect(toDepartmentCode('R&D')).toBe('RD');
    expect(toDepartmentCode('Sales')).toBe('SALES');
    expect(toDepartmentCode('Testing')).toBe('TESTING');
    expect(toDepartmentCode('Commercial')).toBe('COMMERCIAL');
    expect(toDepartmentCode('Director Approval')).toBe('DIRECTOR_APPROVAL');
  });

  it('handles extra whitespace and casing', () => {
    expect(toDepartmentCode('  Business Development  ')).toBe('BD');
    expect(toDepartmentCode('BUSINESS DEVELOPMENT')).toBe('BD');
    expect(toDepartmentCode('business development')).toBe('BD');
    expect(toDepartmentCode('  Quality  Assurance  ')).toBe('QUALITY_ASSURANCE');
  });
});

describe('ensureDefaultDepartments — Flag OFF (Legacy)', () => {
  let db: MockD1;

  beforeEach(() => {
    db = new MockD1();
    // Flag OFF
    db.seed('companies', [{ id: COMPANY_ID, use_dynamic_workflow: 0 }]);
    db.seed('departments', []);
  });

  it('seeds the 8 default manufacturing departments', async () => {
    const count = await ensureDefaultDepartments(db as any, COMPANY_ID);
    expect(count).toBe(8);
    expect(db.insertedDepts.length).toBe(8);

    const codes = db.insertedDepts.map(d => d.department_code);
    expect(codes).toContain('BD');
    expect(codes).toContain('PD');
    expect(codes).toContain('MFG_ENG');
    expect(codes).toContain('TOOL_ENG');
    expect(codes).toContain('MATERIAL');
    expect(codes).toContain('SOURCING');
    expect(codes).toContain('PRICING');
    expect(codes).toContain('MGMT');
  });

  it('preserves exact department names', async () => {
    await ensureDefaultDepartments(db as any, COMPANY_ID);
    const names = db.insertedDepts.map(d => d.department_name);
    expect(names).toContain('Business Development');
    expect(names).toContain('Manufacturing Engineering');
    expect(names).toContain('Customer Pricing');
    expect(names).toContain('Management');
  });

  it('preserves sort order', async () => {
    await ensureDefaultDepartments(db as any, COMPANY_ID);
    const sorted = [...db.insertedDepts].sort((a, b) => a.sort_order - b.sort_order);
    expect(sorted[0].department_code).toBe('BD');
    expect(sorted[7].department_code).toBe('MGMT');
  });
});

describe('ensureDefaultDepartments — Flag ON (Template-Driven)', () => {
  let db: MockD1;

  beforeEach(() => {
    db = new MockD1();
    db.seed('companies', [{ id: COMPANY_ID_DYNAMIC, use_dynamic_workflow: 1 }]);
    db.seed('departments', []);
    db.seed('workflow_templates', [{
      id: TEMPLATE_ID, company_id: COMPANY_ID_DYNAMIC, name: 'Rubber Compound',
      description: null, manufacturing_process: 'rubber',
      is_default: 1, is_active: 1, created_at: '2026-01-01 00:00:00'
    }]);
    db.seed('workflow_template_steps', RUBBER_STEPS);
  });

  it('seeds departments from template instead of defaults', async () => {
    const count = await ensureDefaultDepartments(db as any, COMPANY_ID_DYNAMIC);
    expect(count).toBe(7);
    expect(db.insertedDepts.length).toBe(7);
  });

  it('creates correct department codes from template names', async () => {
    await ensureDefaultDepartments(db as any, COMPANY_ID_DYNAMIC);
    const codes = db.insertedDepts.map(d => d.department_code);
    expect(codes).toContain('SALES');
    expect(codes).toContain('RD');
    expect(codes).toContain('COMPOUND_DEVELOPMENT');
    expect(codes).toContain('MOLD_DESIGN');
    expect(codes).toContain('TESTING');
    expect(codes).toContain('COMMERCIAL');
    expect(codes).toContain('DIRECTOR_APPROVAL');
  });

  it('preserves department names from template', async () => {
    await ensureDefaultDepartments(db as any, COMPANY_ID_DYNAMIC);
    const names = db.insertedDepts.map(d => d.department_name);
    expect(names).toContain('Sales');
    expect(names).toContain('R&D');
    expect(names).toContain('Compound Development');
    expect(names).toContain('Mold Design');
    expect(names).toContain('Testing');
    expect(names).toContain('Commercial');
    expect(names).toContain('Director Approval');
  });

  it('does NOT contain manufacturing-specific departments', async () => {
    await ensureDefaultDepartments(db as any, COMPANY_ID_DYNAMIC);
    const codes = db.insertedDepts.map(d => d.department_code);
    expect(codes).not.toContain('MFG_ENG');
    expect(codes).not.toContain('TOOL_ENG');
    expect(codes).not.toContain('MATERIAL');
    expect(codes).not.toContain('SOURCING');
    expect(codes).not.toContain('PRICING');
  });

  it('uses template step sequence as sort_order', async () => {
    await ensureDefaultDepartments(db as any, COMPANY_ID_DYNAMIC);
    const sales = db.insertedDepts.find(d => d.department_code === 'SALES');
    const director = db.insertedDepts.find(d => d.department_code === 'DIRECTOR_APPROVAL');
    expect(sales?.sort_order).toBe(1);
    expect(director?.sort_order).toBe(5);
  });
});

describe('ensureDefaultDepartments — Deduplication', () => {
  let db: MockD1;

  beforeEach(() => {
    db = new MockD1();
    db.seed('companies', [{ id: COMPANY_ID_DYNAMIC, use_dynamic_workflow: 1 }]);
    db.seed('departments', []);
    db.seed('workflow_templates', [{
      id: TEMPLATE_ID, company_id: COMPANY_ID_DYNAMIC, name: 'Dedup Test',
      description: null, manufacturing_process: 'test',
      is_default: 1, is_active: 1, created_at: '2026-01-01 00:00:00'
    }]);
    // Template with duplicate department names (same dept in two groups)
    db.seed('workflow_template_steps', [
      { id: 'd1', template_id: TEMPLATE_ID, department_id: 'sales', department_name: 'Sales', sequence: 1, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1 },
      { id: 'd2', template_id: TEMPLATE_ID, department_id: 'qa1', department_name: 'Quality', sequence: 2, duration_days: 0, is_parallel: 1, parallel_group: 1, is_mandatory: 1 },
      { id: 'd3', template_id: TEMPLATE_ID, department_id: 'qa2', department_name: 'Quality', sequence: 2, duration_days: 0, is_parallel: 1, parallel_group: 2, is_mandatory: 1 },
      { id: 'd4', template_id: TEMPLATE_ID, department_id: 'mgmt', department_name: 'Management', sequence: 3, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1 },
    ]);
  });

  it('deduplicates by department code — only one Quality row', async () => {
    await ensureDefaultDepartments(db as any, COMPANY_ID_DYNAMIC);
    const qualityRows = db.insertedDepts.filter(d => d.department_code === 'QUALITY');
    expect(qualityRows.length).toBe(1);
  });

  it('creates correct total (3 not 4)', async () => {
    const count = await ensureDefaultDepartments(db as any, COMPANY_ID_DYNAMIC);
    expect(count).toBe(3);
    expect(db.insertedDepts.length).toBe(3);
  });
});

describe('ensureDefaultDepartments — Idempotency', () => {
  let db: MockD1;

  beforeEach(() => {
    db = new MockD1();
    db.seed('companies', [{ id: COMPANY_ID, use_dynamic_workflow: 0 }]);
    // Company already has departments
    db.seed('departments', [
      { id: 'existing-1', company_id: COMPANY_ID, department_code: 'BD', department_name: 'Business Development', is_active: 1 },
      { id: 'existing-2', company_id: COMPANY_ID, department_code: 'PD', department_name: 'Product Development', is_active: 1 },
    ]);
  });

  it('does NOT insert anything when departments already exist', async () => {
    const count = await ensureDefaultDepartments(db as any, COMPANY_ID);
    expect(count).toBe(2); // existing count
    expect(db.insertedDepts.length).toBe(0); // nothing inserted
  });

  it('existing company with flag ON still not re-seeded', async () => {
    // Simulate: company turns on flag but already has departments
    db.seed('companies', [{ id: COMPANY_ID, use_dynamic_workflow: 1 }]);
    db.seed('workflow_templates', [{
      id: 'wt-1', company_id: COMPANY_ID, name: 'New Template',
      description: null, manufacturing_process: null,
      is_default: 1, is_active: 1, created_at: '2026-01-01'
    }]);
    db.seed('workflow_template_steps', [
      { id: 'ws-1', template_id: 'wt-1', department_id: 's', department_name: 'Sales', sequence: 1, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1 },
    ]);

    const count = await ensureDefaultDepartments(db as any, COMPANY_ID);
    expect(count).toBe(2); // existing, untouched
    expect(db.insertedDepts.length).toBe(0);
  });
});

describe('ensureDefaultDepartments — Fallback Scenarios', () => {
  let db: MockD1;

  beforeEach(() => {
    db = new MockD1();
    db.seed('companies', [{ id: COMPANY_ID_DYNAMIC, use_dynamic_workflow: 1 }]);
    db.seed('departments', []);
  });

  it('falls back to DEFAULT_DEPARTMENTS when no template exists', async () => {
    db.seed('workflow_templates', []); // no templates
    db.seed('workflow_template_steps', []);

    const count = await ensureDefaultDepartments(db as any, COMPANY_ID_DYNAMIC);
    expect(count).toBe(8); // DEFAULT_DEPARTMENTS has 8
    const codes = db.insertedDepts.map(d => d.department_code);
    expect(codes).toContain('MFG_ENG');
  });

  it('falls back to DEFAULT_DEPARTMENTS when template has no steps', async () => {
    db.seed('workflow_templates', [{
      id: 'empty-template', company_id: COMPANY_ID_DYNAMIC, name: 'Empty',
      description: null, manufacturing_process: null,
      is_default: 1, is_active: 1, created_at: '2026-01-01'
    }]);
    db.seed('workflow_template_steps', []); // no steps for this template

    const count = await ensureDefaultDepartments(db as any, COMPANY_ID_DYNAMIC);
    expect(count).toBe(8);
  });

  it('returns 0 for empty companyId', async () => {
    const count = await ensureDefaultDepartments(db as any, '');
    expect(count).toBe(0);
    expect(db.insertedDepts.length).toBe(0);
  });
});

describe('ensureDefaultDepartments — Manufacturing Template with Flag ON', () => {
  let db: MockD1;
  const MFG_TEMPLATE_ID = 'mfg-template';

  beforeEach(() => {
    db = new MockD1();
    db.seed('companies', [{ id: COMPANY_ID_DYNAMIC, use_dynamic_workflow: 1 }]);
    db.seed('departments', []);
    db.seed('workflow_templates', [{
      id: MFG_TEMPLATE_ID, company_id: COMPANY_ID_DYNAMIC, name: 'Sheet Metal',
      description: null, manufacturing_process: 'press_parts',
      is_default: 1, is_active: 1, created_at: '2026-01-01'
    }]);
    // Same departments as DEFAULT_DEPARTMENTS but read from template
    db.seed('workflow_template_steps', [
      { id: 'm1', template_id: MFG_TEMPLATE_ID, department_id: 'bd', department_name: 'Business Development', sequence: 1, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1 },
      { id: 'm2', template_id: MFG_TEMPLATE_ID, department_id: 'pd', department_name: 'Product Development', sequence: 2, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1 },
      { id: 'm3', template_id: MFG_TEMPLATE_ID, department_id: 'mfg', department_name: 'Manufacturing Engineering', sequence: 3, duration_days: 0, is_parallel: 1, parallel_group: 1, is_mandatory: 1 },
      { id: 'm4', template_id: MFG_TEMPLATE_ID, department_id: 'tool', department_name: 'Tool Engineering', sequence: 3, duration_days: 0, is_parallel: 1, parallel_group: 1, is_mandatory: 1 },
      { id: 'm5', template_id: MFG_TEMPLATE_ID, department_id: 'mat', department_name: 'Material', sequence: 3, duration_days: 0, is_parallel: 1, parallel_group: 1, is_mandatory: 1 },
      { id: 'm6', template_id: MFG_TEMPLATE_ID, department_id: 'src', department_name: 'Sourcing', sequence: 3, duration_days: 0, is_parallel: 1, parallel_group: 1, is_mandatory: 1 },
      { id: 'm7', template_id: MFG_TEMPLATE_ID, department_id: 'cp', department_name: 'Customer Pricing', sequence: 4, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1 },
      { id: 'm8', template_id: MFG_TEMPLATE_ID, department_id: 'mgmt', department_name: 'Management', sequence: 5, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1 },
    ]);
  });

  it('produces the SAME department codes as the legacy path', async () => {
    const count = await ensureDefaultDepartments(db as any, COMPANY_ID_DYNAMIC);
    expect(count).toBe(8);

    // Verify backward-compatible codes via KNOWN_CODE_MAP
    const codes = db.insertedDepts.map(d => d.department_code).sort();
    const legacyCodes = DEFAULT_DEPARTMENTS.map(d => d.code).sort();
    expect(codes).toEqual(legacyCodes);
  });

  it('preserves legacy department names exactly', async () => {
    await ensureDefaultDepartments(db as any, COMPANY_ID_DYNAMIC);
    const nameMap = Object.fromEntries(db.insertedDepts.map(d => [d.department_code, d.department_name]));
    expect(nameMap['BD']).toBe('Business Development');
    expect(nameMap['PD']).toBe('Product Development');
    expect(nameMap['MFG_ENG']).toBe('Manufacturing Engineering');
    expect(nameMap['TOOL_ENG']).toBe('Tool Engineering');
    expect(nameMap['MATERIAL']).toBe('Material');
    expect(nameMap['SOURCING']).toBe('Sourcing');
    expect(nameMap['PRICING']).toBe('Customer Pricing');
    expect(nameMap['MGMT']).toBe('Management');
  });
});
