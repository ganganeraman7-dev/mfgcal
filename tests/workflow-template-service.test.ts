/**
 * Test: Workflow Template Service
 *
 * Verifies that the template service correctly maps template steps
 * to the same outputs as the hardcoded ownership matrix for the
 * default sheet metal workflow.
 */
import { describe, it, expect, beforeEach } from 'vitest';

// Mock D1 adapter (same pattern as other tests in this project)
class Stmt {
  private sql: string;
  private params: any[] = [];
  private db: D1Adapter;
  constructor(db: D1Adapter, sql: string) { this.db = db; this.sql = sql; }
  bind(...args: any[]) { this.params = args; return this; }
  async first<T>(): Promise<T | null> { return this.db._exec(this.sql, this.params, 'first') as any; }
  async all<T>(): Promise<{ results: T[] }> { return { results: this.db._exec(this.sql, this.params, 'all') as any }; }
  async run() { this.db._exec(this.sql, this.params, 'run'); return { success: true }; }
}

class D1Adapter {
  private data: Record<string, any[]> = {};

  seed(table: string, rows: any[]) { this.data[table] = rows; }

  prepare(sql: string) { return new Stmt(this, sql); }
  batch(stmts: any[]) { return Promise.all(stmts.map((s: any) => s.run())); }

  _exec(sql: string, params: any[], mode: string): any {
    // Simple SQL pattern matching for our test queries
    if (sql.includes('use_dynamic_workflow') && sql.includes('companies')) {
      const id = params[0];
      const row = (this.data['companies'] || []).find(c => c.id === id);
      return mode === 'first' ? row || null : [row].filter(Boolean);
    }

    if (sql.includes('workflow_templates') && !sql.includes('workflow_template_steps')) {
      const companyId = params[0];
      const rows = (this.data['workflow_templates'] || []).filter(t => t.company_id === companyId && t.is_active === 1);
      rows.sort((a: any, b: any) => b.is_default - a.is_default);
      return mode === 'first' ? rows[0] || null : rows;
    }

    if (sql.includes('workflow_template_steps')) {
      const templateId = params[0];
      const rows = (this.data['workflow_template_steps'] || []).filter((s: any) => s.template_id === templateId);
      rows.sort((a: any, b: any) => a.sequence - b.sequence || a.department_name.localeCompare(b.department_name));
      return mode === 'first' ? rows[0] || null : rows;
    }

    return mode === 'first' ? null : [];
  }
}

// Import the service (must be imported after mocks for type compat)
import {
  useDynamicWorkflow,
  getActiveTemplate,
  getTemplateSteps,
  getParallelDepartments,
  getSequentialDepartments,
  isReviewDepartment,
  getStageOwnerFromTemplate,
  getDepartmentLabel,
  getAssignableRoles,
  getKpiProfile,
  isValidAccessType,
  toAccessType,
} from '../src/lib/workflow/template-service';

// ─── Test Setup ───────────────────────────────────────────────────────────────

const COMPANY_ID = 'test-company-1';
const TEMPLATE_ID = 'template-1';

// Default sheet metal template (mirrors the actual Bajaj template from screenshot)
const SHEET_METAL_STEPS = [
  { id: 's1', template_id: TEMPLATE_ID, department_id: 'bd', department_name: 'Business Development', sequence: 1, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1 },
  { id: 's2', template_id: TEMPLATE_ID, department_id: 'pd', department_name: 'Product Development', sequence: 2, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1 },
  { id: 's3', template_id: TEMPLATE_ID, department_id: 'mfg', department_name: 'Manufacturing Engineering', sequence: 3, duration_days: 0, is_parallel: 1, parallel_group: 1, is_mandatory: 1 },
  { id: 's4', template_id: TEMPLATE_ID, department_id: 'tool', department_name: 'Tool Engineering', sequence: 3, duration_days: 0, is_parallel: 1, parallel_group: 1, is_mandatory: 1 },
  { id: 's5', template_id: TEMPLATE_ID, department_id: 'mat', department_name: 'Material', sequence: 3, duration_days: 0, is_parallel: 1, parallel_group: 1, is_mandatory: 1 },
  { id: 's6', template_id: TEMPLATE_ID, department_id: 'src', department_name: 'Sourcing', sequence: 3, duration_days: 0, is_parallel: 1, parallel_group: 1, is_mandatory: 1 },
  { id: 's7', template_id: TEMPLATE_ID, department_id: 'cp', department_name: 'Customer Pricing', sequence: 4, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1 },
  { id: 's8', template_id: TEMPLATE_ID, department_id: 'mgmt', department_name: 'Management', sequence: 5, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1 },
];

describe('Template Service — Feature Flag', () => {
  let db: D1Adapter;

  beforeEach(() => {
    db = new D1Adapter();
  });

  it('returns false when flag is OFF', async () => {
    db.seed('companies', [{ id: COMPANY_ID, use_dynamic_workflow: 0 }]);
    expect(await useDynamicWorkflow(db as any, COMPANY_ID)).toBe(false);
  });

  it('returns true when flag is ON', async () => {
    db.seed('companies', [{ id: COMPANY_ID, use_dynamic_workflow: 1 }]);
    expect(await useDynamicWorkflow(db as any, COMPANY_ID)).toBe(true);
  });

  it('returns false when company not found', async () => {
    db.seed('companies', []);
    expect(await useDynamicWorkflow(db as any, 'nonexistent')).toBe(false);
  });
});

describe('Template Service — Sheet Metal Template', () => {
  let db: D1Adapter;

  beforeEach(() => {
    db = new D1Adapter();
    db.seed('companies', [{ id: COMPANY_ID, use_dynamic_workflow: 1 }]);
    db.seed('workflow_templates', [{
      id: TEMPLATE_ID, company_id: COMPANY_ID, name: 'Sheet Metal',
      description: null, manufacturing_process: 'sheet_metal',
      is_default: 1, is_active: 1, created_at: '2026-01-01 00:00:00'
    }]);
    db.seed('workflow_template_steps', SHEET_METAL_STEPS);
  });

  it('getActiveTemplate returns the default template', async () => {
    const t = await getActiveTemplate(db as any, COMPANY_ID);
    expect(t?.name).toBe('Sheet Metal');
    expect(t?.is_default).toBe(1);
  });

  it('getTemplateSteps returns all 8 steps in order', async () => {
    const steps = await getTemplateSteps(db as any, COMPANY_ID);
    expect(steps.length).toBe(8);
    expect(steps[0].department_name).toBe('Business Development');
    expect(steps[7].department_name).toBe('Management');
  });

  it('getParallelDepartments returns the 4 review departments', async () => {
    const parallel = await getParallelDepartments(db as any, COMPANY_ID);
    expect(parallel.length).toBe(4);
    const names = parallel.map(p => p.department_name);
    expect(names).toContain('Manufacturing Engineering');
    expect(names).toContain('Tool Engineering');
    expect(names).toContain('Material');
    expect(names).toContain('Sourcing');
  });

  it('getSequentialDepartments returns the 4 sequential departments', async () => {
    const seq = await getSequentialDepartments(db as any, COMPANY_ID);
    expect(seq.length).toBe(4);
    expect(seq[0].department_name).toBe('Business Development');
    expect(seq[1].department_name).toBe('Product Development');
    expect(seq[2].department_name).toBe('Customer Pricing');
    expect(seq[3].department_name).toBe('Management');
  });

  it('isReviewDepartment correctly identifies parallel depts', async () => {
    expect(await isReviewDepartment(db as any, COMPANY_ID, 'manufacturing_engineering')).toBe(true);
    expect(await isReviewDepartment(db as any, COMPANY_ID, 'tool_engineering')).toBe(true);
    expect(await isReviewDepartment(db as any, COMPANY_ID, 'material')).toBe(true);
    expect(await isReviewDepartment(db as any, COMPANY_ID, 'sourcing')).toBe(true);
    // Sequential departments should NOT be review departments
    expect(await isReviewDepartment(db as any, COMPANY_ID, 'business_development')).toBe(false);
    expect(await isReviewDepartment(db as any, COMPANY_ID, 'customer_pricing')).toBe(false);
  });

  describe('getStageOwnerFromTemplate — matches hardcoded STAGE_OWNER_ACCESS_TYPE_MAP', () => {
    it('new → business_development', async () => {
      expect(await getStageOwnerFromTemplate(db as any, COMPANY_ID, 'new')).toBe('business_development');
    });

    it('reviewing → product_development', async () => {
      expect(await getStageOwnerFromTemplate(db as any, COMPANY_ID, 'reviewing')).toBe('product_development');
    });

    it('parallel_review → product_development (coordinator)', async () => {
      expect(await getStageOwnerFromTemplate(db as any, COMPANY_ID, 'parallel_review')).toBe('product_development');
    });

    it('consolidation → product_development', async () => {
      expect(await getStageOwnerFromTemplate(db as any, COMPANY_ID, 'consolidation')).toBe('product_development');
    });

    it('costing → customer_pricing', async () => {
      expect(await getStageOwnerFromTemplate(db as any, COMPANY_ID, 'costing')).toBe('customer_pricing');
    });

    it('management_review → management', async () => {
      expect(await getStageOwnerFromTemplate(db as any, COMPANY_ID, 'management_review')).toBe('management');
    });

    it('quote_ready → customer_pricing', async () => {
      expect(await getStageOwnerFromTemplate(db as any, COMPANY_ID, 'quote_ready')).toBe('customer_pricing');
    });

    it('quote_sent → business_development', async () => {
      expect(await getStageOwnerFromTemplate(db as any, COMPANY_ID, 'quote_sent')).toBe('business_development');
    });
  });

  it('getDepartmentLabel returns human-readable name', async () => {
    expect(await getDepartmentLabel(db as any, COMPANY_ID, 'manufacturing_engineering')).toBe('Manufacturing Engineering');
    expect(await getDepartmentLabel(db as any, COMPANY_ID, 'customer_pricing')).toBe('Customer Pricing');
    // Unknown code gets title-cased
    expect(await getDepartmentLabel(db as any, COMPANY_ID, 'unknown_dept')).toBe('Unknown Dept');
  });

  it('getAssignableRoles returns system roles + template departments', async () => {
    const roles = await getAssignableRoles(db as any, COMPANY_ID);
    // System roles
    expect(roles.find(r => r.code === 'admin')).toBeTruthy();
    expect(roles.find(r => r.code === 'read_only')).toBeTruthy();
    // Template departments
    expect(roles.find(r => r.code === 'business_development')).toBeTruthy();
    expect(roles.find(r => r.code === 'manufacturing_engineering')).toBeTruthy();
    expect(roles.find(r => r.code === 'customer_pricing')).toBeTruthy();
    expect(roles.find(r => r.code === 'management')).toBeTruthy();
  });

  describe('getKpiProfile assigns correct profiles', () => {
    it('business_development → intake', async () => {
      expect(await getKpiProfile(db as any, COMPANY_ID, 'business_development')).toBe('intake');
    });

    it('product_development → technical', async () => {
      expect(await getKpiProfile(db as any, COMPANY_ID, 'product_development')).toBe('technical');
    });

    it('manufacturing_engineering → reviewer', async () => {
      expect(await getKpiProfile(db as any, COMPANY_ID, 'manufacturing_engineering')).toBe('reviewer');
    });

    it('tool_engineering → reviewer', async () => {
      expect(await getKpiProfile(db as any, COMPANY_ID, 'tool_engineering')).toBe('reviewer');
    });

    it('customer_pricing → pricing', async () => {
      expect(await getKpiProfile(db as any, COMPANY_ID, 'customer_pricing')).toBe('pricing');
    });

    it('management → approval', async () => {
      expect(await getKpiProfile(db as any, COMPANY_ID, 'management')).toBe('approval');
    });

    it('unknown role → generic', async () => {
      expect(await getKpiProfile(db as any, COMPANY_ID, 'random_role')).toBe('generic');
    });
  });

  it('isValidAccessType validates against template + system roles', async () => {
    expect(await isValidAccessType(db as any, COMPANY_ID, 'admin')).toBe(true);
    expect(await isValidAccessType(db as any, COMPANY_ID, 'read_only')).toBe(true);
    expect(await isValidAccessType(db as any, COMPANY_ID, 'manufacturing_engineering')).toBe(true);
    expect(await isValidAccessType(db as any, COMPANY_ID, 'totally_fake')).toBe(false);
  });
});

describe('Template Service — Rubber Industry Template', () => {
  let db: D1Adapter;
  const RUBBER_TEMPLATE_ID = 'rubber-template-1';

  beforeEach(() => {
    db = new D1Adapter();
    db.seed('companies', [{ id: COMPANY_ID, use_dynamic_workflow: 1 }]);
    db.seed('workflow_templates', [{
      id: RUBBER_TEMPLATE_ID, company_id: COMPANY_ID, name: 'Rubber Compound',
      description: null, manufacturing_process: 'rubber',
      is_default: 1, is_active: 1, created_at: '2026-01-01 00:00:00'
    }]);
    db.seed('workflow_template_steps', [
      { id: 'r1', template_id: RUBBER_TEMPLATE_ID, department_id: 'sales', department_name: 'Sales', sequence: 1, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1 },
      { id: 'r2', template_id: RUBBER_TEMPLATE_ID, department_id: 'rd', department_name: 'R&D', sequence: 2, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1 },
      { id: 'r3', template_id: RUBBER_TEMPLATE_ID, department_id: 'compound', department_name: 'Compound Development', sequence: 3, duration_days: 0, is_parallel: 1, parallel_group: 1, is_mandatory: 1 },
      { id: 'r4', template_id: RUBBER_TEMPLATE_ID, department_id: 'mold', department_name: 'Mold Design', sequence: 3, duration_days: 0, is_parallel: 1, parallel_group: 1, is_mandatory: 1 },
      { id: 'r5', template_id: RUBBER_TEMPLATE_ID, department_id: 'testing', department_name: 'Testing', sequence: 3, duration_days: 0, is_parallel: 1, parallel_group: 1, is_mandatory: 1 },
      { id: 'r6', template_id: RUBBER_TEMPLATE_ID, department_id: 'commercial', department_name: 'Commercial', sequence: 4, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1 },
      { id: 'r7', template_id: RUBBER_TEMPLATE_ID, department_id: 'director', department_name: 'Director Approval', sequence: 5, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1 },
    ]);
  });

  it('has 3 parallel departments (not 4)', async () => {
    const parallel = await getParallelDepartments(db as any, COMPANY_ID);
    expect(parallel.length).toBe(3);
    expect(parallel.map(p => p.department_name)).toEqual(['Compound Development', 'Mold Design', 'Testing']);
  });

  it('maps stage ownership correctly for rubber workflow', async () => {
    expect(await getStageOwnerFromTemplate(db as any, COMPANY_ID, 'new')).toBe('sales');
    expect(await getStageOwnerFromTemplate(db as any, COMPANY_ID, 'reviewing')).toBe('r&d');
    expect(await getStageOwnerFromTemplate(db as any, COMPANY_ID, 'costing')).toBe('commercial');
    expect(await getStageOwnerFromTemplate(db as any, COMPANY_ID, 'management_review')).toBe('director_approval');
    expect(await getStageOwnerFromTemplate(db as any, COMPANY_ID, 'quote_sent')).toBe('sales');
  });

  it('assigns KPI profiles based on position, not name', async () => {
    expect(await getKpiProfile(db as any, COMPANY_ID, 'sales')).toBe('intake');
    expect(await getKpiProfile(db as any, COMPANY_ID, 'r&d')).toBe('technical');
    expect(await getKpiProfile(db as any, COMPANY_ID, 'compound_development')).toBe('reviewer');
    expect(await getKpiProfile(db as any, COMPANY_ID, 'mold_design')).toBe('reviewer');
    expect(await getKpiProfile(db as any, COMPANY_ID, 'testing')).toBe('reviewer');
    expect(await getKpiProfile(db as any, COMPANY_ID, 'commercial')).toBe('pricing');
    expect(await getKpiProfile(db as any, COMPANY_ID, 'director_approval')).toBe('approval');
  });

  it('isReviewDepartment works for rubber departments', async () => {
    expect(await isReviewDepartment(db as any, COMPANY_ID, 'compound_development')).toBe(true);
    expect(await isReviewDepartment(db as any, COMPANY_ID, 'mold_design')).toBe(true);
    expect(await isReviewDepartment(db as any, COMPANY_ID, 'testing')).toBe(true);
    expect(await isReviewDepartment(db as any, COMPANY_ID, 'sales')).toBe(false);
    expect(await isReviewDepartment(db as any, COMPANY_ID, 'commercial')).toBe(false);
  });

  it('getAssignableRoles includes rubber-specific departments', async () => {
    const roles = await getAssignableRoles(db as any, COMPANY_ID);
    expect(roles.find(r => r.code === 'compound_development')).toBeTruthy();
    expect(roles.find(r => r.code === 'mold_design')).toBeTruthy();
    expect(roles.find(r => r.code === 'testing')).toBeTruthy();
    // Should NOT contain sheet metal departments
    expect(roles.find(r => r.code === 'manufacturing_engineering')).toBeFalsy();
  });
});

describe('getKpiProfile — Repeated Departments with screen_key (Phase 1 bug fix)', () => {
  let db: D1Adapter;
  const MULTI_TEMPLATE_ID = 'multi-dept-template';

  beforeEach(() => {
    db = new D1Adapter();
    db.seed('companies', [{ id: COMPANY_ID, use_dynamic_workflow: 1 }]);
    db.seed('workflow_templates', [{
      id: MULTI_TEMPLATE_ID, company_id: COMPANY_ID, name: 'Manufacturing (Repeated Depts)',
      description: null, manufacturing_process: 'press_parts',
      is_default: 1, is_active: 1, created_at: '2026-01-01 00:00:00'
    }]);
    // Template with repeated departments (same dept at multiple positions):
    // BD → PD → [MFG, Mold Engineer] → PD (consolidation) → Commercial (cost_entry)
    //   → Management (approval) → Commercial (quote_preparation) → BD (submission)
    db.seed('workflow_template_steps', [
      { id: 'm1', template_id: MULTI_TEMPLATE_ID, department_id: 'bd', department_name: 'Business Development', sequence: 1, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1, screen_key: 'intake_form' },
      { id: 'm2', template_id: MULTI_TEMPLATE_ID, department_id: 'pd', department_name: 'Product Development', sequence: 2, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1, screen_key: 'document_review' },
      { id: 'm3', template_id: MULTI_TEMPLATE_ID, department_id: 'mfg', department_name: 'Manufacturing Engineering', sequence: 3, duration_days: 0, is_parallel: 1, parallel_group: 1, is_mandatory: 1, screen_key: 'document_review' },
      { id: 'm4', template_id: MULTI_TEMPLATE_ID, department_id: 'mold', department_name: 'Mold Engineer', sequence: 3, duration_days: 0, is_parallel: 1, parallel_group: 1, is_mandatory: 1, screen_key: 'document_review' },
      { id: 'm5', template_id: MULTI_TEMPLATE_ID, department_id: 'pd2', department_name: 'Product Development', sequence: 4, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1, screen_key: 'consolidation' },
      { id: 'm6', template_id: MULTI_TEMPLATE_ID, department_id: 'commercial1', department_name: 'Commercial', sequence: 5, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1, screen_key: 'cost_entry' },
      { id: 'm7', template_id: MULTI_TEMPLATE_ID, department_id: 'mgmt', department_name: 'Management', sequence: 6, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1, screen_key: 'management_approval' },
      { id: 'm8', template_id: MULTI_TEMPLATE_ID, department_id: 'commercial2', department_name: 'Commercial', sequence: 7, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1, screen_key: 'quote_preparation' },
      { id: 'm9', template_id: MULTI_TEMPLATE_ID, department_id: 'bd2', department_name: 'Business Development', sequence: 8, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1, screen_key: 'submission' },
    ]);
  });

  it('product_development → technical (via document_review screen_key fallback to position)', async () => {
    // PD's first occurrence has screen_key='document_review' which is the default,
    // so positional fallback is used: idx=1 → technical
    expect(await getKpiProfile(db as any, COMPANY_ID, 'product_development')).toBe('technical');
  });

  it('customer_pricing → pricing (via reverse canonical match to Commercial with cost_entry)', async () => {
    // 'customer_pricing' maps via CANONICAL_ACCESS_TYPE_MAP to match 'Commercial'
    // The first Commercial match (seq 5) has screen_key='cost_entry' → pricing
    expect(await getKpiProfile(db as any, COMPANY_ID, 'customer_pricing')).toBe('pricing');
  });

  it('commercial → pricing (direct match, first occurrence has cost_entry)', async () => {
    // Direct name match for 'commercial' finds first "Commercial" step (seq 5)
    // screen_key='cost_entry' → pricing
    expect(await getKpiProfile(db as any, COMPANY_ID, 'commercial')).toBe('pricing');
  });

  it('management → approval (via management_approval screen_key)', async () => {
    expect(await getKpiProfile(db as any, COMPANY_ID, 'management')).toBe('approval');
  });

  it('business_development → intake (via intake_form screen_key)', async () => {
    // BD's first occurrence (seq 1) has screen_key='intake_form' → intake
    expect(await getKpiProfile(db as any, COMPANY_ID, 'business_development')).toBe('intake');
  });

  it('manufacturing_engineering → reviewer (parallel step)', async () => {
    expect(await getKpiProfile(db as any, COMPANY_ID, 'manufacturing_engineering')).toBe('reviewer');
  });

  it('mold_engineer → reviewer (parallel step)', async () => {
    expect(await getKpiProfile(db as any, COMPANY_ID, 'mold_engineer')).toBe('reviewer');
  });

  it('CRITICAL: customer_pricing NEVER resolves to technical (the original bug)', async () => {
    // This is the specific regression test for the bug where positional inference
    // broke when sequential array had 7 elements (due to repeated depts)
    // and idx=3 no longer matched length-2=5
    const profile = await getKpiProfile(db as any, COMPANY_ID, 'customer_pricing');
    expect(profile).not.toBe('technical');
    expect(profile).toBe('pricing');
  });
});

describe('toAccessType helper', () => {
  it('converts display names to access_type format', () => {
    expect(toAccessType('Manufacturing Engineering')).toBe('manufacturing_engineering');
    expect(toAccessType('Compound Development')).toBe('compound_development');
    expect(toAccessType('R&D')).toBe('r&d');
    expect(toAccessType('Customer Pricing')).toBe('customer_pricing');
    expect(toAccessType('Business Development')).toBe('business_development');
  });

  it('handles empty/undefined', () => {
    expect(toAccessType('')).toBe('');
    expect(toAccessType(undefined)).toBe('');
  });
});


// ─── Tests for resolveEffectiveStatus and resolveEffectiveAccessType ──────────
import { resolveEffectiveStatus, resolveEffectiveAccessType } from '../src/lib/workflow/template-service';

describe('resolveEffectiveStatus — dynamic department slug → legacy status', () => {
  let db: D1Adapter;
  const RUBBER_TEMPLATE_ID = 'rubber-template-2';

  beforeEach(() => {
    db = new D1Adapter();
    db.seed('companies', [{ id: COMPANY_ID, use_dynamic_workflow: 1 }]);
    db.seed('workflow_templates', [{
      id: RUBBER_TEMPLATE_ID, company_id: COMPANY_ID, name: 'Custom Workflow B',
      description: null, manufacturing_process: 'custom',
      is_default: 1, is_active: 1, created_at: '2026-01-01 00:00:00'
    }]);
    // Template: BD → PD → [MFG_ENG, Mold Engineer] → Commercial → Management
    db.seed('workflow_template_steps', [
      { id: 'b1', template_id: RUBBER_TEMPLATE_ID, department_id: 'bd', department_name: 'Business Development', sequence: 1, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1 },
      { id: 'b2', template_id: RUBBER_TEMPLATE_ID, department_id: 'pd', department_name: 'Product Development', sequence: 2, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1 },
      { id: 'b3', template_id: RUBBER_TEMPLATE_ID, department_id: 'mfg', department_name: 'Manufacturing Engineering', sequence: 3, duration_days: 0, is_parallel: 1, parallel_group: 1, is_mandatory: 1 },
      { id: 'b4', template_id: RUBBER_TEMPLATE_ID, department_id: 'mold', department_name: 'Mold Engineer', sequence: 3, duration_days: 0, is_parallel: 1, parallel_group: 1, is_mandatory: 1 },
      { id: 'b5', template_id: RUBBER_TEMPLATE_ID, department_id: 'commercial', department_name: 'Commercial', sequence: 4, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1 },
      { id: 'b6', template_id: RUBBER_TEMPLATE_ID, department_id: 'mgmt', department_name: 'Management', sequence: 5, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1 },
    ]);
  });

  it('maps "commercial" to "costing" (second-to-last sequential = pricing stage)', async () => {
    const result = await resolveEffectiveStatus(db as any, COMPANY_ID, 'commercial');
    expect(result).toBe('costing');
  });

  it('maps "management" to "management_review" (last sequential = approval stage)', async () => {
    const result = await resolveEffectiveStatus(db as any, COMPANY_ID, 'management');
    expect(result).toBe('management_review');
  });

  it('maps "business_development" to "new" (first sequential = intake)', async () => {
    const result = await resolveEffectiveStatus(db as any, COMPANY_ID, 'business_development');
    expect(result).toBe('new');
  });

  it('maps "product_development" to "reviewing" (second sequential = technical)', async () => {
    const result = await resolveEffectiveStatus(db as any, COMPANY_ID, 'product_development');
    expect(result).toBe('reviewing');
  });

  it('maps parallel department slugs to "parallel_review"', async () => {
    const result = await resolveEffectiveStatus(db as any, COMPANY_ID, 'manufacturing_engineering');
    expect(result).toBe('parallel_review');
  });

  it('passes through legacy statuses unchanged', async () => {
    expect(await resolveEffectiveStatus(db as any, COMPANY_ID, 'costing')).toBe('costing');
    expect(await resolveEffectiveStatus(db as any, COMPANY_ID, 'management_review')).toBe('management_review');
    expect(await resolveEffectiveStatus(db as any, COMPANY_ID, 'won')).toBe('won');
    expect(await resolveEffectiveStatus(db as any, COMPANY_ID, 'parallel_review')).toBe('parallel_review');
    expect(await resolveEffectiveStatus(db as any, COMPANY_ID, 'quote_ready')).toBe('quote_ready');
  });

  it('passes through unknown statuses unchanged', async () => {
    const result = await resolveEffectiveStatus(db as any, COMPANY_ID, 'some_unknown_dept');
    expect(result).toBe('some_unknown_dept');
  });
});

describe('resolveEffectiveAccessType — dynamic department access → legacy access_type', () => {
  let db: D1Adapter;
  const RUBBER_TEMPLATE_ID = 'rubber-template-3';

  beforeEach(() => {
    db = new D1Adapter();
    db.seed('companies', [{ id: COMPANY_ID, use_dynamic_workflow: 1 }]);
    db.seed('workflow_templates', [{
      id: RUBBER_TEMPLATE_ID, company_id: COMPANY_ID, name: 'Custom Workflow B',
      description: null, manufacturing_process: 'custom',
      is_default: 1, is_active: 1, created_at: '2026-01-01 00:00:00'
    }]);
    db.seed('workflow_template_steps', [
      { id: 'b1', template_id: RUBBER_TEMPLATE_ID, department_id: 'bd', department_name: 'Business Development', sequence: 1, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1 },
      { id: 'b2', template_id: RUBBER_TEMPLATE_ID, department_id: 'pd', department_name: 'Product Development', sequence: 2, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1 },
      { id: 'b3', template_id: RUBBER_TEMPLATE_ID, department_id: 'mfg', department_name: 'Manufacturing Engineering', sequence: 3, duration_days: 0, is_parallel: 1, parallel_group: 1, is_mandatory: 1 },
      { id: 'b4', template_id: RUBBER_TEMPLATE_ID, department_id: 'mold', department_name: 'Mold Engineer', sequence: 3, duration_days: 0, is_parallel: 1, parallel_group: 1, is_mandatory: 1 },
      { id: 'b5', template_id: RUBBER_TEMPLATE_ID, department_id: 'commercial', department_name: 'Commercial', sequence: 4, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1 },
      { id: 'b6', template_id: RUBBER_TEMPLATE_ID, department_id: 'mgmt', department_name: 'Management', sequence: 5, duration_days: 0, is_parallel: 0, parallel_group: null, is_mandatory: 1 },
    ]);
  });

  it('maps "commercial" access to "customer_pricing" (second-to-last sequential = pricing)', async () => {
    const result = await resolveEffectiveAccessType(db as any, COMPANY_ID, 'commercial');
    expect(result).toBe('customer_pricing');
  });

  it('passes through already-recognized system types', async () => {
    expect(await resolveEffectiveAccessType(db as any, COMPANY_ID, 'customer_pricing')).toBe('customer_pricing');
    expect(await resolveEffectiveAccessType(db as any, COMPANY_ID, 'admin')).toBe('admin');
    expect(await resolveEffectiveAccessType(db as any, COMPANY_ID, 'business_development')).toBe('business_development');
    expect(await resolveEffectiveAccessType(db as any, COMPANY_ID, 'management')).toBe('management');
    expect(await resolveEffectiveAccessType(db as any, COMPANY_ID, 'product_development')).toBe('product_development');
  });

  it('keeps parallel department access types unchanged (used for dept review matching)', async () => {
    // Parallel departments keep their original access_type for matching dept review sections
    const result = await resolveEffectiveAccessType(db as any, COMPANY_ID, 'mold_engineer');
    expect(result).toBe('mold_engineer');
  });

  it('maps unknown access types that are not in template unchanged', async () => {
    const result = await resolveEffectiveAccessType(db as any, COMPANY_ID, 'some_random_dept');
    expect(result).toBe('some_random_dept');
  });
});
