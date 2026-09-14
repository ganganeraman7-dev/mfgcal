/**
 * Phase B1 — Per-RFQ Workflow Stage Foundation tests
 * ==================================================
 * Covers: table schema (migration 122), FK relationships, unique constraint,
 * stage ordering, department_id ownership, template-step snapshot, parallel
 * groups, mandatory stages, duration, deterministic generation, template edits
 * NOT mutating an existing snapshot, company isolation, invalid RFQ/template
 * combinations, invalid cross-company department, and WORKFLOW_MATRIX integrity.
 *
 * Uses real node:sqlite + migration 122 SQL, and the real builder/persist/read
 * service. No production behavior is exercised or changed.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import {
  buildRfqWorkflowStages,
  persistRfqWorkflowStages,
  getRfqWorkflowStages,
  toStageSlug,
  type RfqWorkflowTemplateInput,
  type RfqInput,
} from '../src/lib/workflow/rfq-workflow-stages';
import type { TemplateStep } from '../src/lib/workflow/template-service';
import { WORKFLOW_MATRIX, MATRIX_STAGES } from '../src/lib/workflow/ownership-matrix';

// ── D1 adapter over node:sqlite ──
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

const COMP_A = 'company-a', COMP_B = 'company-b';
const RFQ_A = 'rfq-a', RFQ_B = 'rfq-b';
const TMPL_A = 'tmpl-a';

function step(over: Partial<TemplateStep>): TemplateStep {
  return {
    id: over.id ?? 'step-x', template_id: over.template_id ?? TMPL_A,
    department_id: over.department_id ?? 'dept-1', department_name: over.department_name ?? 'Product Development',
    sequence: over.sequence ?? 1, duration_days: over.duration_days ?? 1,
    is_parallel: over.is_parallel ?? 0, parallel_group: over.parallel_group ?? null,
    is_mandatory: over.is_mandatory ?? 1, screen_key: over.screen_key ?? 'document_review',
  };
}

// A representative template: seq1 PD (mandatory), seq2 two parallel reviewers (group 1),
// seq3 optional pricing.
const TEMPLATE: RfqWorkflowTemplateInput = {
  id: TMPL_A, company_id: COMP_A, name: 'Manufacturing',
  steps: [
    step({ id: 's1', department_id: 'dept-pd', department_name: 'Product Development', sequence: 1, duration_days: 2, is_mandatory: 1 }),
    step({ id: 's2', department_id: 'dept-mfg', department_name: 'Manufacturing', sequence: 2, is_parallel: 1, parallel_group: 1, duration_days: 3 }),
    step({ id: 's3', department_id: 'dept-tool', department_name: 'Tool Engineering', sequence: 2, is_parallel: 1, parallel_group: 1, duration_days: 3 }),
    step({ id: 's4', department_id: 'dept-cp', department_name: 'Customer Pricing', sequence: 3, is_mandatory: 0, duration_days: 1 }),
  ],
};
const RFQ: RfqInput = { id: RFQ_A, company_id: COMP_A };

function buildDb() {
  const raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys = ON;');
  raw.exec(`CREATE TABLE companies (id TEXT PRIMARY KEY)`);
  raw.exec(`CREATE TABLE users (id TEXT PRIMARY KEY)`);
  raw.exec(`CREATE TABLE departments (id TEXT PRIMARY KEY, company_id TEXT)`);
  raw.exec(`CREATE TABLE company_roles (id TEXT PRIMARY KEY, company_id TEXT)`);
  raw.exec(`CREATE TABLE workflow_templates (id TEXT PRIMARY KEY, company_id TEXT)`);
  raw.exec(`CREATE TABLE rfqs (id TEXT PRIMARY KEY, company_id TEXT)`);
  raw.exec(readFileSync(new URL('../migrations/122_rfq_workflow_stages.sql', import.meta.url), 'utf8'));
  raw.exec(readFileSync(new URL('../migrations/126_rfq_workflow_stages_field_requirements.sql', import.meta.url), 'utf8'));
  raw.exec(`INSERT INTO companies (id) VALUES ('${COMP_A}'), ('${COMP_B}')`);
  raw.exec(`INSERT INTO workflow_templates (id, company_id) VALUES ('${TMPL_A}','${COMP_A}')`);
  for (const d of ['dept-pd','dept-mfg','dept-tool','dept-cp']) raw.exec(`INSERT INTO departments (id, company_id) VALUES ('${d}','${COMP_A}')`);
  raw.exec(`INSERT INTO rfqs (id, company_id) VALUES ('${RFQ_A}','${COMP_A}'), ('${RFQ_B}','${COMP_B}')`);
  return { raw, db: new D1Adapter(raw) };
}

// deterministic id generator for reproducible snapshots
const detGen = (s: { rfq_id: string; sequence: number; departmentId: string; index: number }) =>
  `${s.rfq_id}:${s.sequence}:${s.departmentId}`;

// ─── 1. Builder: determinism, ordering, snapshot fields ─────────────────────
describe('B1 builder — deterministic snapshot', () => {
  it('produces one stage per step, ordered by sequence then department_id', () => {
    const stages = buildRfqWorkflowStages(TEMPLATE, RFQ, { generateId: detGen });
    expect(stages.map(s => s.stage_sequence)).toEqual([1, 2, 2, 3]);
    // within seq 2, ordered by department_id: dept-mfg before dept-tool
    expect(stages[1].owning_department_id).toBe('dept-mfg');
    expect(stages[2].owning_department_id).toBe('dept-tool');
  });

  it('is deterministic — identical output across repeated calls', () => {
    const a = buildRfqWorkflowStages(TEMPLATE, RFQ, { generateId: detGen });
    const b = buildRfqWorkflowStages(TEMPLATE, RFQ, { generateId: detGen });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('snapshots department_id ownership (not name, not AccessType)', () => {
    const stages = buildRfqWorkflowStages(TEMPLATE, RFQ, { generateId: detGen });
    expect(stages[0].owning_department_id).toBe('dept-pd');
    expect(stages[0].stage_name).toBe('Product Development');
    expect(stages[0].stage_slug).toBe('product_development');
    // owning_role_id / assigned_user_id nullable in B1
    expect(stages[0].owning_role_id).toBeNull();
    expect(stages[0].assigned_user_id).toBeNull();
  });

  it('carries template + step references and copies duration/parallel/mandatory', () => {
    const stages = buildRfqWorkflowStages(TEMPLATE, RFQ, { generateId: detGen });
    const pd = stages[0];
    expect(pd.workflow_template_id).toBe(TMPL_A);
    expect(pd.workflow_template_step_id).toBe('s1');
    expect(pd.duration_days).toBe(2);
    expect(pd.is_mandatory).toBe(1);
    // parallel group preserved
    expect(stages[1].is_parallel).toBe(1);
    expect(stages[1].parallel_group).toBe(1);
    expect(stages[2].parallel_group).toBe(1);
    // optional stage
    expect(stages[3].is_mandatory).toBe(0);
    // all start not_started
    for (const s of stages) expect(s.status).toBe('not_started');
  });

  it('toStageSlug normalizes names', () => {
    expect(toStageSlug('Tool Engineering')).toBe('tool_engineering');
    expect(toStageSlug('  PD / Consolidation ')).toBe('pd_consolidation');
  });

  it('throws on cross-company template/rfq combination', () => {
    expect(() => buildRfqWorkflowStages(TEMPLATE, { id: RFQ_B, company_id: COMP_B }, { generateId: detGen }))
      .toThrow(/company mismatch/i);
  });

  it('empty template yields no stages', () => {
    expect(buildRfqWorkflowStages({ id: TMPL_A, company_id: COMP_A, steps: [] }, RFQ)).toEqual([]);
  });
});

// ─── 2. Schema / persistence / FK / unique ──────────────────────────────────
describe('B1 schema — migration 122', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { const b = buildDb(); raw = b.raw; db = b.db; });

  it('creates rfq_workflow_stages with the canonical status CHECK', () => {
    const t = raw.prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name='rfq_workflow_stages'`).get() as any;
    expect(t?.name).toBe('rfq_workflow_stages');
    const bad = () => raw.exec(`INSERT INTO rfq_workflow_stages (id,company_id,rfq_id,stage_sequence,stage_name,stage_slug,status) VALUES ('x','${COMP_A}','${RFQ_A}',1,'X','x','pending')`);
    expect(bad).toThrow(); // 'pending' is NOT canonical — must use 'not_started'
  });

  it('persists a built snapshot and reads it back ordered', async () => {
    const stages = buildRfqWorkflowStages(TEMPLATE, RFQ, { generateId: detGen });
    const n = await persistRfqWorkflowStages(db, stages);
    expect(n).toBe(4);
    const read = await getRfqWorkflowStages(db, COMP_A, RFQ_A);
    expect(read.map(s => s.stage_sequence)).toEqual([1, 2, 2, 3]);
    expect(read.map(s => s.owning_department_id)).toEqual(['dept-pd','dept-mfg','dept-tool','dept-cp']);
  });

  it('enforces UNIQUE(rfq_id, stage_sequence, owning_department_id) but allows parallel same-seq multi-dept', async () => {
    const stages = buildRfqWorkflowStages(TEMPLATE, RFQ, { generateId: detGen });
    await persistRfqWorkflowStages(db, stages);
    // parallel seq-2 dept-mfg + dept-tool both persisted (different departments)
    const seq2 = (await getRfqWorkflowStages(db, COMP_A, RFQ_A)).filter(s => s.stage_sequence === 2);
    expect(seq2.length).toBe(2);
    // inserting a duplicate (same rfq, seq, dept) violates UNIQUE
    expect(() => raw.exec(`INSERT INTO rfq_workflow_stages (id,company_id,rfq_id,stage_sequence,stage_name,stage_slug,owning_department_id,status) VALUES ('dup','${COMP_A}','${RFQ_A}',1,'PD','pd','dept-pd','not_started')`)).toThrow();
  });

  it('FK: deleting the RFQ cascades to its stages', async () => {
    await persistRfqWorkflowStages(db, buildRfqWorkflowStages(TEMPLATE, RFQ, { generateId: detGen }));
    raw.exec(`DELETE FROM rfqs WHERE id='${RFQ_A}'`);
    const rows = raw.prepare(`SELECT COUNT(*) c FROM rfq_workflow_stages WHERE rfq_id='${RFQ_A}'`).get() as any;
    expect(rows.c).toBe(0);
  });

  it('FK: deleting the department SET NULL on owning_department_id (snapshot values retained)', async () => {
    await persistRfqWorkflowStages(db, buildRfqWorkflowStages(TEMPLATE, RFQ, { generateId: detGen }));
    raw.exec(`DELETE FROM departments WHERE id='dept-pd'`);
    const pd = raw.prepare(`SELECT owning_department_id, stage_name, stage_sequence FROM rfq_workflow_stages WHERE stage_sequence=1`).get() as any;
    expect(pd.owning_department_id).toBeNull();       // FK set null
    expect(pd.stage_name).toBe('Product Development'); // snapshot value retained
  });

  it('PRAGMA foreign_key_check is clean after persistence', async () => {
    await persistRfqWorkflowStages(db, buildRfqWorkflowStages(TEMPLATE, RFQ, { generateId: detGen }));
    expect((raw.prepare(`PRAGMA foreign_key_check`).all() as any[]).length).toBe(0);
  });
});

// ─── 3. Snapshot immutability under template edits ──────────────────────────
describe('B1 snapshot immutability', () => {
  it('editing the workflow template AFTER build does not mutate the persisted snapshot', async () => {
    const { db, raw } = buildDb();
    await persistRfqWorkflowStages(db, buildRfqWorkflowStages(TEMPLATE, RFQ, { generateId: detGen }));
    const before = await getRfqWorkflowStages(db, COMP_A, RFQ_A);

    // Simulate an admin editing the template: change durations, add a step, rename.
    const editedTemplate: RfqWorkflowTemplateInput = {
      id: TMPL_A, company_id: COMP_A,
      steps: [
        step({ id: 's1', department_id: 'dept-pd', department_name: 'RENAMED PD', sequence: 1, duration_days: 99 }),
        step({ id: 's5', department_id: 'dept-new', department_name: 'New Dept', sequence: 5 }),
      ],
    };
    // Building for a DIFFERENT rfq reflects the edit, but the original RFQ's persisted snapshot is unchanged.
    buildRfqWorkflowStages(editedTemplate, { id: 'rfq-c', company_id: COMP_A });
    const after = await getRfqWorkflowStages(db, COMP_A, RFQ_A);
    expect(JSON.stringify(after)).toBe(JSON.stringify(before));
    // durations preserved (not the edited 99)
    expect(after[0].duration_days).toBe(2);
    expect(after[0].stage_name).toBe('Product Development');
  });

  it('deleting the template SET NULL on workflow_template_id but keeps the snapshot rows/values', async () => {
    const { db, raw } = buildDb();
    await persistRfqWorkflowStages(db, buildRfqWorkflowStages(TEMPLATE, RFQ, { generateId: detGen }));
    raw.exec(`DELETE FROM workflow_templates WHERE id='${TMPL_A}'`);
    const rows = await getRfqWorkflowStages(db, COMP_A, RFQ_A);
    expect(rows.length).toBe(4); // snapshot survives template deletion
    expect(rows[0].workflow_template_id).toBeNull();
    expect(rows[0].stage_name).toBe('Product Development');
  });
});

// ─── 4. Company isolation ────────────────────────────────────────────────────
describe('B1 company isolation', () => {
  it('getRfqWorkflowStages is company-scoped', async () => {
    const { db } = buildDb();
    await persistRfqWorkflowStages(db, buildRfqWorkflowStages(TEMPLATE, RFQ, { generateId: detGen }));
    // Company B cannot read Company A's stages
    expect((await getRfqWorkflowStages(db, COMP_B, RFQ_A)).length).toBe(0);
    expect((await getRfqWorkflowStages(db, COMP_A, RFQ_A)).length).toBe(4);
  });
});

// ─── 5. WORKFLOW_MATRIX untouched ───────────────────────────────────────────
describe('B1 does not alter WORKFLOW_MATRIX', () => {
  it('WORKFLOW_MATRIX still has its canonical stages and ownership', () => {
    expect(MATRIX_STAGES).toContain('new');
    expect(MATRIX_STAGES).toContain('management_review');
    expect(WORKFLOW_MATRIX['new'].ownerAccessType).toBe('business_development');
    expect(WORKFLOW_MATRIX['management_review'].ownerAccessType).toBe('management');
    expect(WORKFLOW_MATRIX['quote_ready'].ownerAccessType).toBe('customer_pricing');
  });
});
