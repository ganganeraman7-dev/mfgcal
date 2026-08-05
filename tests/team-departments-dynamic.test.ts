/**
 * Regression Test: Dynamic Departments in Team Management
 *
 * Proves that departments created via Settings → Departments automatically
 * become assignable in Team Management (Access Type dropdown) WITHOUT needing
 * to be present in an RFQ workflow template.
 *
 * Root cause fixed: getAssignableRoles() and isValidAccessType() now use the
 * `departments` table as the canonical source instead of workflow_template_steps.
 *
 * REGRESSION SCENARIO:
 *   1. Company has standard workflow template (BD, PD, MFG, Tool, Material, Sourcing, Pricing, Mgmt)
 *   2. Admin creates "Program Engineer" department in Settings → Departments
 *   3. "Program Engineer" does NOT exist in any workflow template step
 *   4. BEFORE FIX: Program Engineer would NOT appear in Team Management dropdown
 *   5. AFTER FIX: Program Engineer appears automatically
 */
import { describe, it, expect, beforeEach } from 'vitest';
import {
  getAssignableRoles,
  isValidAccessType,
} from '../src/lib/workflow/template-service';

// ─── D1 Mock with departments table support ──────────────────────────────────

class Stmt {
  private sql: string;
  private params: any[] = [];
  private db: MockDB;
  constructor(db: MockDB, sql: string) { this.db = db; this.sql = sql; }
  bind(...args: any[]) { this.params = args; return this; }
  async first<T>(): Promise<T | null> { return this.db._exec(this.sql, this.params, 'first') as any; }
  async all<T>(): Promise<{ results: T[] }> { return { results: this.db._exec(this.sql, this.params, 'all') as any }; }
  async run() { this.db._exec(this.sql, this.params, 'run'); return { success: true }; }
}

class MockDB {
  private data: Record<string, any[]> = {};

  seed(table: string, rows: any[]) { this.data[table] = rows; }

  prepare(sql: string) { return new Stmt(this, sql); }
  batch(stmts: any[]) { return Promise.all(stmts.map((s: any) => s.run())); }

  _exec(sql: string, params: any[], mode: string): any {
    // departments table queries
    if (sql.includes('FROM departments') && sql.includes('is_active')) {
      const companyId = params[0];
      const rows = (this.data['departments'] || []).filter(
        (d: any) => d.company_id === companyId && d.is_active === 1
      );
      rows.sort((a: any, b: any) => (a.sort_order || 99) - (b.sort_order || 99));
      return mode === 'first' ? rows[0] || null : rows;
    }

    // workflow_templates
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

    // companies
    if (sql.includes('use_dynamic_workflow') && sql.includes('companies')) {
      const id = params[0];
      const row = (this.data['companies'] || []).find((c: any) => c.id === id);
      return mode === 'first' ? row || null : [row].filter(Boolean);
    }

    return mode === 'first' ? null : [];
  }
}

// ─── Test Setup ───────────────────────────────────────────────────────────────

const COMPANY_ID = 'company-dynamic-test';
const TEMPLATE_ID = 'template-sheet-metal';

// Standard sheet metal workflow template steps (the RFQ pipeline departments)
const TEMPLATE_STEPS = [
  { id: 's1', template_id: TEMPLATE_ID, department_id: 'bd', department_name: 'Business Development', sequence: 1, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1 },
  { id: 's2', template_id: TEMPLATE_ID, department_id: 'pd', department_name: 'Product Development', sequence: 2, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1 },
  { id: 's3', template_id: TEMPLATE_ID, department_id: 'mfg', department_name: 'Manufacturing Engineering', sequence: 3, duration_days: 0, is_parallel: 1, parallel_group: 1, is_mandatory: 1 },
  { id: 's4', template_id: TEMPLATE_ID, department_id: 'tool', department_name: 'Tool Engineering', sequence: 3, duration_days: 0, is_parallel: 1, parallel_group: 1, is_mandatory: 1 },
  { id: 's5', template_id: TEMPLATE_ID, department_id: 'mat', department_name: 'Material', sequence: 3, duration_days: 0, is_parallel: 1, parallel_group: 1, is_mandatory: 1 },
  { id: 's6', template_id: TEMPLATE_ID, department_id: 'src', department_name: 'Sourcing', sequence: 3, duration_days: 0, is_parallel: 1, parallel_group: 1, is_mandatory: 1 },
  { id: 's7', template_id: TEMPLATE_ID, department_id: 'cp', department_name: 'Customer Pricing', sequence: 4, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1 },
  { id: 's8', template_id: TEMPLATE_ID, department_id: 'mgmt', department_name: 'Management', sequence: 5, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1 },
];

// All active departments including those NOT in the workflow template
const ALL_DEPARTMENTS = [
  { id: 'dept-bd', company_id: COMPANY_ID, department_code: 'BD', department_name: 'Business Development', responsibility: 'intake', sort_order: 1, is_active: 1 },
  { id: 'dept-pd', company_id: COMPANY_ID, department_code: 'PD', department_name: 'Product Development', responsibility: 'technical', sort_order: 2, is_active: 1 },
  { id: 'dept-mfg', company_id: COMPANY_ID, department_code: 'MFG_ENG', department_name: 'Manufacturing Engineering', responsibility: 'reviewer', sort_order: 3, is_active: 1 },
  { id: 'dept-tool', company_id: COMPANY_ID, department_code: 'TOOL_ENG', department_name: 'Tool Engineering', responsibility: 'reviewer', sort_order: 4, is_active: 1 },
  { id: 'dept-mat', company_id: COMPANY_ID, department_code: 'MATERIAL', department_name: 'Material', responsibility: 'reviewer', sort_order: 5, is_active: 1 },
  { id: 'dept-src', company_id: COMPANY_ID, department_code: 'SOURCING', department_name: 'Sourcing', responsibility: 'reviewer', sort_order: 6, is_active: 1 },
  { id: 'dept-cp', company_id: COMPANY_ID, department_code: 'PRICING', department_name: 'Customer Pricing', responsibility: 'pricing', sort_order: 7, is_active: 1 },
  { id: 'dept-mgmt', company_id: COMPANY_ID, department_code: 'MGMT', department_name: 'Management', responsibility: 'approval', sort_order: 8, is_active: 1 },
  // ─── NEW DEPARTMENT: Program Engineer (NOT in any workflow template) ───
  { id: 'dept-pe', company_id: COMPANY_ID, department_code: 'PROGRAM_ENGINEER', department_name: 'Program Engineer', responsibility: 'technical', sort_order: 9, is_active: 1 },
];

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('Dynamic Departments — Team Management Dropdown (Regression)', () => {
  let db: MockDB;

  beforeEach(() => {
    db = new MockDB();
    db.seed('companies', [{ id: COMPANY_ID, use_dynamic_workflow: 1 }]);
    db.seed('workflow_templates', [{
      id: TEMPLATE_ID, company_id: COMPANY_ID, name: 'Sheet Metal',
      description: null, manufacturing_process: 'sheet_metal',
      is_default: 1, is_active: 1, created_at: '2026-01-01'
    }]);
    db.seed('workflow_template_steps', TEMPLATE_STEPS);
    db.seed('departments', ALL_DEPARTMENTS);
  });

  describe('getAssignableRoles — departments table as canonical source', () => {
    it('REGRESSION: new department "Program Engineer" appears WITHOUT being in workflow template', async () => {
      const roles = await getAssignableRoles(db as any, COMPANY_ID);
      const programEngineer = roles.find(r => r.code === 'program_engineer');
      expect(programEngineer).toBeTruthy();
      expect(programEngineer!.label).toBe('Program Engineer');
    });

    it('system roles always present: Admin, Management, Read Only', async () => {
      const roles = await getAssignableRoles(db as any, COMPANY_ID);
      expect(roles[0]).toEqual({ code: 'admin', label: 'Admin' });
      expect(roles[1]).toEqual({ code: 'management', label: 'Management' });
      expect(roles[2]).toEqual({ code: 'read_only', label: 'Read Only' });
    });

    it('existing workflow template departments still appear', async () => {
      const roles = await getAssignableRoles(db as any, COMPANY_ID);
      const codes = roles.map(r => r.code);
      expect(codes).toContain('business_development');
      expect(codes).toContain('product_development');
      expect(codes).toContain('manufacturing_engineering');
      expect(codes).toContain('tool_engineering');
      expect(codes).toContain('material');
      expect(codes).toContain('sourcing');
      expect(codes).toContain('customer_pricing');
    });

    it('deduplicates — "Management" dept does not create separate entry from system role', async () => {
      const roles = await getAssignableRoles(db as any, COMPANY_ID);
      const managementEntries = roles.filter(r => r.code === 'management');
      // One from system roles — the department "Management" resolves to code 'management'
      // which is already in system roles, so it gets deduped
      expect(managementEntries.length).toBe(1);
    });

    it('total count: 3 system + 8 unique departments (Management deduped)', async () => {
      const roles = await getAssignableRoles(db as any, COMPANY_ID);
      // 3 system + BD, PD, MFG, Tool, Material, Sourcing, Customer Pricing, Program Engineer = 11
      // Management is deduped (exists as system role AND department)
      expect(roles.length).toBe(11);
    });

    it('order: system roles first, then departments by sort_order', async () => {
      const roles = await getAssignableRoles(db as any, COMPANY_ID);
      // First 3 are system roles
      expect(roles[0].code).toBe('admin');
      expect(roles[1].code).toBe('management');
      expect(roles[2].code).toBe('read_only');
      // Then departments in sort_order
      expect(roles[3].code).toBe('business_development');
    });
  });

  describe('isValidAccessType — departments table as canonical source', () => {
    it('REGRESSION: "program_engineer" is valid for assignment', async () => {
      expect(await isValidAccessType(db as any, COMPANY_ID, 'program_engineer')).toBe(true);
    });

    it('system roles always valid', async () => {
      expect(await isValidAccessType(db as any, COMPANY_ID, 'admin')).toBe(true);
      expect(await isValidAccessType(db as any, COMPANY_ID, 'management')).toBe(true);
      expect(await isValidAccessType(db as any, COMPANY_ID, 'read_only')).toBe(true);
    });

    it('existing departments valid by name normalization', async () => {
      expect(await isValidAccessType(db as any, COMPANY_ID, 'manufacturing_engineering')).toBe(true);
      expect(await isValidAccessType(db as any, COMPANY_ID, 'tool_engineering')).toBe(true);
      expect(await isValidAccessType(db as any, COMPANY_ID, 'material')).toBe(true);
      expect(await isValidAccessType(db as any, COMPANY_ID, 'sourcing')).toBe(true);
      expect(await isValidAccessType(db as any, COMPANY_ID, 'customer_pricing')).toBe(true);
    });

    it('canonical codes still valid (e.g. customer_pricing for "Customer Pricing" dept)', async () => {
      expect(await isValidAccessType(db as any, COMPANY_ID, 'customer_pricing')).toBe(true);
    });

    it('invalid/nonexistent departments rejected', async () => {
      expect(await isValidAccessType(db as any, COMPANY_ID, 'totally_fake_department')).toBe(false);
      expect(await isValidAccessType(db as any, COMPANY_ID, '')).toBe(false);
      expect(await isValidAccessType(db as any, COMPANY_ID, 'hacker_role')).toBe(false);
    });

    it('archived (inactive) departments are NOT valid', async () => {
      // Add an archived department
      const depts = [...ALL_DEPARTMENTS, {
        id: 'dept-archived', company_id: COMPANY_ID, department_code: 'QUALITY',
        department_name: 'Quality', responsibility: 'reviewer', sort_order: 10, is_active: 0
      }];
      db.seed('departments', depts);
      expect(await isValidAccessType(db as any, COMPANY_ID, 'quality')).toBe(false);
    });
  });

  describe('Backward compatibility — template-only departments', () => {
    it('departments only in template (not in departments table) still appear via fallback', async () => {
      // Simulate: departments table is empty (pre-migration), only template exists
      db.seed('departments', []);
      const roles = await getAssignableRoles(db as any, COMPANY_ID);
      const codes = roles.map(r => r.code);
      // Should still get template departments via fallback
      expect(codes).toContain('business_development');
      expect(codes).toContain('manufacturing_engineering');
    });

    it('isValidAccessType falls back to template when departments table is empty', async () => {
      db.seed('departments', []);
      expect(await isValidAccessType(db as any, COMPANY_ID, 'manufacturing_engineering')).toBe(true);
      expect(await isValidAccessType(db as any, COMPANY_ID, 'totally_fake')).toBe(false);
    });
  });

  describe('Multiple new departments without workflow template presence', () => {
    it('multiple new departments all appear in dropdown', async () => {
      const extraDepts = [
        ...ALL_DEPARTMENTS,
        { id: 'dept-quality', company_id: COMPANY_ID, department_code: 'QUALITY', department_name: 'Quality', responsibility: 'reviewer', sort_order: 10, is_active: 1 },
        { id: 'dept-design', company_id: COMPANY_ID, department_code: 'DESIGN', department_name: 'Design', responsibility: 'technical', sort_order: 11, is_active: 1 },
        { id: 'dept-safety', company_id: COMPANY_ID, department_code: 'SAFETY', department_name: 'Safety', responsibility: 'reviewer', sort_order: 12, is_active: 1 },
      ];
      db.seed('departments', extraDepts);

      const roles = await getAssignableRoles(db as any, COMPANY_ID);
      const codes = roles.map(r => r.code);
      expect(codes).toContain('program_engineer');
      expect(codes).toContain('quality');
      expect(codes).toContain('design');
      expect(codes).toContain('safety');
    });

    it('new departments are valid for assignment', async () => {
      const extraDepts = [
        ...ALL_DEPARTMENTS,
        { id: 'dept-quality', company_id: COMPANY_ID, department_code: 'QUALITY', department_name: 'Quality', responsibility: 'reviewer', sort_order: 10, is_active: 1 },
      ];
      db.seed('departments', extraDepts);

      expect(await isValidAccessType(db as any, COMPANY_ID, 'quality')).toBe(true);
      expect(await isValidAccessType(db as any, COMPANY_ID, 'program_engineer')).toBe(true);
    });
  });

  describe('Department code matching', () => {
    it('validates by lowercase department_code', async () => {
      // department_code 'PROGRAM_ENGINEER' should match access_type 'program_engineer'
      expect(await isValidAccessType(db as any, COMPANY_ID, 'program_engineer')).toBe(true);
    });

    it('validates by normalized department_name', async () => {
      // department_name 'Program Engineer' normalizes to 'program_engineer'
      expect(await isValidAccessType(db as any, COMPANY_ID, 'program_engineer')).toBe(true);
    });
  });

  describe('Cross-company isolation', () => {
    it('departments from other companies do not appear', async () => {
      const otherCompanyDept = [
        { id: 'other-dept', company_id: 'OTHER_COMPANY', department_code: 'HACKING', department_name: 'Hacking', responsibility: 'reviewer', sort_order: 1, is_active: 1 },
      ];
      db.seed('departments', [...ALL_DEPARTMENTS, ...otherCompanyDept]);

      const roles = await getAssignableRoles(db as any, COMPANY_ID);
      expect(roles.find(r => r.code === 'hacking')).toBeFalsy();
      expect(await isValidAccessType(db as any, COMPANY_ID, 'hacking')).toBe(false);
    });
  });

  describe('department_id sync — Team Management assignment (team.astro logic)', () => {
    /**
     * This test verifies the SAME department_id resolution logic used by team.astro
     * when an admin assigns a user to a department via the Access Type dropdown.
     *
     * The logic (from team.astro lines 36-96):
     *   1. Query all active departments for the company
     *   2. For each department, check if department_code (lowercase) or
     *      department_name (normalized) matches the selected access_type
     *   3. If match found → set users.department_id = department.id
     *
     * This proves that assigning 'program_engineer' correctly resolves to
     * the 'Program Engineer' department's UUID.
     */

    function resolveDepartmentId(
      departments: typeof ALL_DEPARTMENTS,
      accessType: string
    ): { id: string; name: string } | null {
      // Mirrors team.astro resolution logic exactly
      for (const d of departments) {
        const deptCode = d.department_code.toLowerCase();
        const deptNameNorm = d.department_name.toLowerCase().replace(/\s+/g, '_');

        if (deptCode === accessType || deptNameNorm === accessType) {
          return { id: d.id, name: d.department_name };
        }
      }
      return null;
    }

    it('assigning "program_engineer" resolves to Program Engineer department_id', () => {
      const result = resolveDepartmentId(ALL_DEPARTMENTS, 'program_engineer');
      expect(result).not.toBeNull();
      expect(result!.id).toBe('dept-pe');
      expect(result!.name).toBe('Program Engineer');
    });

    it('assigning "manufacturing_engineering" resolves to correct department_id', () => {
      const result = resolveDepartmentId(ALL_DEPARTMENTS, 'manufacturing_engineering');
      expect(result).not.toBeNull();
      expect(result!.id).toBe('dept-mfg');
      expect(result!.name).toBe('Manufacturing Engineering');
    });

    it('assigning "material" resolves to correct department_id', () => {
      const result = resolveDepartmentId(ALL_DEPARTMENTS, 'material');
      expect(result).not.toBeNull();
      expect(result!.id).toBe('dept-mat');
      expect(result!.name).toBe('Material');
    });

    it('assigning "sourcing" resolves to correct department_id', () => {
      const result = resolveDepartmentId(ALL_DEPARTMENTS, 'sourcing');
      expect(result).not.toBeNull();
      expect(result!.id).toBe('dept-src');
      expect(result!.name).toBe('Sourcing');
    });

    it('system role "admin" does NOT resolve to a department_id (correct — no department)', () => {
      const result = resolveDepartmentId(ALL_DEPARTMENTS, 'admin');
      expect(result).toBeNull();
    });

    it('system role "read_only" does NOT resolve to a department_id', () => {
      const result = resolveDepartmentId(ALL_DEPARTMENTS, 'read_only');
      expect(result).toBeNull();
    });

    it('customer_pricing resolves via department_code PRICING', () => {
      // department_code 'PRICING' lowercase = 'pricing', NOT 'customer_pricing'
      // So direct code match fails, but department_name 'Customer Pricing' → 'customer_pricing' matches
      const result = resolveDepartmentId(ALL_DEPARTMENTS, 'customer_pricing');
      expect(result).not.toBeNull();
      expect(result!.id).toBe('dept-cp');
      expect(result!.name).toBe('Customer Pricing');
    });

    it('multiple new departments each resolve to their own department_id', () => {
      const extraDepts = [
        ...ALL_DEPARTMENTS,
        { id: 'dept-quality', company_id: COMPANY_ID, department_code: 'QUALITY', department_name: 'Quality', responsibility: 'reviewer', sort_order: 10, is_active: 1 },
        { id: 'dept-design', company_id: COMPANY_ID, department_code: 'DESIGN', department_name: 'Design', responsibility: 'technical', sort_order: 11, is_active: 1 },
      ];

      const quality = resolveDepartmentId(extraDepts, 'quality');
      expect(quality).not.toBeNull();
      expect(quality!.id).toBe('dept-quality');

      const design = resolveDepartmentId(extraDepts, 'design');
      expect(design).not.toBeNull();
      expect(design!.id).toBe('dept-design');
    });
  });

  describe('Architecture invariant: responsibility is metadata only', () => {
    it('getAssignableRoles does NOT use responsibility to determine permissions', async () => {
      // Two departments with different responsibilities should both appear identically
      // in the dropdown — responsibility does NOT gate assignability
      const depts = [
        { id: 'dept-1', company_id: COMPANY_ID, department_code: 'INTAKE_DEPT', department_name: 'Intake Dept', responsibility: 'intake', sort_order: 1, is_active: 1 },
        { id: 'dept-2', company_id: COMPANY_ID, department_code: 'REVIEWER_DEPT', department_name: 'Reviewer Dept', responsibility: 'reviewer', sort_order: 2, is_active: 1 },
        { id: 'dept-3', company_id: COMPANY_ID, department_code: 'APPROVAL_DEPT', department_name: 'Approval Dept', responsibility: 'approval', sort_order: 3, is_active: 1 },
      ];
      db.seed('departments', depts);
      db.seed('workflow_template_steps', []); // No template steps
      db.seed('workflow_templates', [{
        id: TEMPLATE_ID, company_id: COMPANY_ID, name: 'Empty',
        description: null, manufacturing_process: null,
        is_default: 1, is_active: 1, created_at: '2026-01-01'
      }]);

      const roles = await getAssignableRoles(db as any, COMPANY_ID);
      // All three departments appear regardless of responsibility
      expect(roles.find(r => r.code === 'intake_dept')).toBeTruthy();
      expect(roles.find(r => r.code === 'reviewer_dept')).toBeTruthy();
      expect(roles.find(r => r.code === 'approval_dept')).toBeTruthy();
    });

    it('isValidAccessType does NOT check responsibility field', async () => {
      const depts = [
        { id: 'dept-1', company_id: COMPANY_ID, department_code: 'ANY_ROLE', department_name: 'Any Role', responsibility: 'pricing', sort_order: 1, is_active: 1 },
      ];
      db.seed('departments', depts);

      // Valid regardless of what responsibility says
      expect(await isValidAccessType(db as any, COMPANY_ID, 'any_role')).toBe(true);
    });
  });
});
