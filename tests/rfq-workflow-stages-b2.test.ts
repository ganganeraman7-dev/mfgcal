/**
 * Phase B2 — Freeze workflow snapshot for NEW RFQs only
 * =====================================================
 * Covers the ADDITIVE snapshot orchestration `snapshotRfqWorkflowStages`, which
 * runs at NEW RFQ creation and freezes an immutable copy of the resolved
 * workflow template's steps into `rfq_workflow_stages` (migration 122).
 *
 * The orchestration reuses the B1 pure builder + idempotent persist. These tests
 * exercise it against a real node:sqlite database wired with the actual
 * workflow_templates / workflow_template_steps tables and migration 122 SQL —
 * mirroring how new.astro calls it (companyId, rfqId, resolved template_id).
 *
 * Verified scenarios (spec §5–§11):
 *  - snapshot created for a NEW RFQ from the resolved template
 *  - correct template resolved + correct number of stages
 *  - stage sequence, parallel groups, department ownership preserved
 *  - editing the template does NOT mutate a previously-created snapshot
 *  - a SECOND RFQ created after the edit gets the NEW workflow snapshot
 *  - deleting/deactivating the template does NOT destroy snapshot data
 *  - existing RFQs remain untouched (only the passed rfqId is written)
 *  - company isolation (Company A template cannot seed a Company B RFQ)
 *  - idempotency / duplicate protection (no duplicate stages on retry)
 *  - PRAGMA foreign_key_check remains clean
 *  - WORKFLOW_MATRIX untouched
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import {
  snapshotRfqWorkflowStages,
  getRfqWorkflowStages,
} from '../src/lib/workflow/rfq-workflow-stages';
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
const RFQ1 = 'rfq-1', RFQ2 = 'rfq-2';
const RFQ_B = 'rfq-b';
const TMPL_A = 'tmpl-a', TMPL_B = 'tmpl-b';

// deterministic id generator for reproducible snapshots
const detGen = (s: { rfq_id: string; sequence: number; departmentId: string; index: number }) =>
  `${s.rfq_id}:${s.sequence}:${s.departmentId}`;

interface StepRow {
  id: string; template_id: string; department_id: string; department_name: string;
  sequence: number; duration_days: number; is_parallel: number; parallel_group: number | null;
  is_mandatory: number; screen_key: string;
}

function stepRow(over: Partial<StepRow>): StepRow {
  return {
    id: over.id ?? 'step-x', template_id: over.template_id ?? TMPL_A,
    department_id: over.department_id ?? 'dept-1', department_name: over.department_name ?? 'Product Development',
    sequence: over.sequence ?? 1, duration_days: over.duration_days ?? 1,
    is_parallel: over.is_parallel ?? 0, parallel_group: over.parallel_group ?? null,
    is_mandatory: over.is_mandatory ?? 1, screen_key: over.screen_key ?? 'document_review',
  };
}

// Representative template (matches B1): seq1 PD (mandatory, dur 2),
// seq2 two parallel reviewers (group 1, dur 3), seq3 optional pricing (dur 1).
const TEMPLATE_A_STEPS: StepRow[] = [
  stepRow({ id: 's1', department_id: 'dept-pd',   department_name: 'Product Development', sequence: 1, duration_days: 2, is_mandatory: 1 }),
  stepRow({ id: 's2', department_id: 'dept-mfg',  department_name: 'Manufacturing',       sequence: 2, is_parallel: 1, parallel_group: 1, duration_days: 3 }),
  stepRow({ id: 's3', department_id: 'dept-tool', department_name: 'Tool Engineering',    sequence: 2, is_parallel: 1, parallel_group: 1, duration_days: 3 }),
  stepRow({ id: 's4', department_id: 'dept-cp',   department_name: 'Customer Pricing',    sequence: 3, is_mandatory: 0, duration_days: 1 }),
];

function insertSteps(raw: DatabaseSync, steps: StepRow[]) {
  for (const s of steps) {
    raw.prepare(
      `INSERT INTO workflow_template_steps
         (id, template_id, department_id, department_name, sequence, duration_days, is_parallel, parallel_group, is_mandatory, screen_key)
       VALUES (?,?,?,?,?,?,?,?,?,?)`
    ).run(s.id, s.template_id, s.department_id, s.department_name, s.sequence, s.duration_days, s.is_parallel, s.parallel_group, s.is_mandatory, s.screen_key);
  }
}

function buildDb() {
  const raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys = ON;');
  raw.exec(`CREATE TABLE companies (id TEXT PRIMARY KEY)`);
  raw.exec(`CREATE TABLE users (id TEXT PRIMARY KEY)`);
  raw.exec(`CREATE TABLE departments (id TEXT PRIMARY KEY, company_id TEXT)`);
  raw.exec(`CREATE TABLE company_roles (id TEXT PRIMARY KEY, company_id TEXT)`);
  raw.exec(`CREATE TABLE workflow_templates (id TEXT PRIMARY KEY, company_id TEXT, name TEXT, is_default INTEGER DEFAULT 0, is_active INTEGER DEFAULT 1)`);
  raw.exec(`CREATE TABLE workflow_template_steps (
    id TEXT PRIMARY KEY, template_id TEXT, department_id TEXT, department_name TEXT,
    sequence INTEGER, duration_days INTEGER, is_parallel INTEGER, parallel_group INTEGER,
    is_mandatory INTEGER, screen_key TEXT
  )`);
  raw.exec(`CREATE TABLE rfqs (id TEXT PRIMARY KEY, company_id TEXT)`);
  raw.exec(readFileSync(new URL('../migrations/122_rfq_workflow_stages.sql', import.meta.url), 'utf8'));
  raw.exec(readFileSync(new URL('../migrations/126_rfq_workflow_stages_field_requirements.sql', import.meta.url), 'utf8'));

  raw.exec(`INSERT INTO companies (id) VALUES ('${COMP_A}'), ('${COMP_B}')`);
  raw.exec(`INSERT INTO workflow_templates (id, company_id, name, is_default, is_active) VALUES ('${TMPL_A}','${COMP_A}','Manufacturing',1,1)`);
  raw.exec(`INSERT INTO workflow_templates (id, company_id, name, is_default, is_active) VALUES ('${TMPL_B}','${COMP_B}','B Template',1,1)`);
  for (const d of ['dept-pd','dept-mfg','dept-tool','dept-cp','dept-new']) raw.exec(`INSERT INTO departments (id, company_id) VALUES ('${d}','${COMP_A}')`);
  raw.exec(`INSERT INTO rfqs (id, company_id) VALUES ('${RFQ1}','${COMP_A}'), ('${RFQ2}','${COMP_A}'), ('${RFQ_B}','${COMP_B}')`);
  insertSteps(raw, TEMPLATE_A_STEPS);
  return { raw, db: new D1Adapter(raw) as any };
}

// ─── 1. Snapshot created for a NEW RFQ from the resolved template ───────────
describe('B2 snapshot — creation at RFQ creation', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { const b = buildDb(); raw = b.raw; db = b.db; });

  it('creates a snapshot for a new RFQ and reports what it wrote', async () => {
    const res = await snapshotRfqWorkflowStages(db, COMP_A, RFQ1, TMPL_A, { generateId: detGen });
    expect(res.written).toBe(4);
    expect(res.templateId).toBe(TMPL_A);
    expect(res.alreadyExisted).toBe(false);
  });

  it('resolves the correct template and correct number of stages', async () => {
    await snapshotRfqWorkflowStages(db, COMP_A, RFQ1, TMPL_A, { generateId: detGen });
    const rows = await getRfqWorkflowStages(db, COMP_A, RFQ1);
    expect(rows.length).toBe(4);
    for (const r of rows) expect(r.workflow_template_id).toBe(TMPL_A);
  });

  it('preserves stage sequence, department ownership, parallel groups, duration, mandatory', async () => {
    await snapshotRfqWorkflowStages(db, COMP_A, RFQ1, TMPL_A, { generateId: detGen });
    const rows = await getRfqWorkflowStages(db, COMP_A, RFQ1);
    // sequence order preserved
    expect(rows.map(r => r.stage_sequence)).toEqual([1, 2, 2, 3]);
    // department ownership by id, ordered (dept-mfg before dept-tool at seq 2)
    expect(rows.map(r => r.owning_department_id)).toEqual(['dept-pd','dept-mfg','dept-tool','dept-cp']);
    // parallel group preserved for the two seq-2 reviewers
    const seq2 = rows.filter(r => r.stage_sequence === 2);
    expect(seq2.every(r => r.is_parallel === 1 && r.parallel_group === 1)).toBe(true);
    // duration + mandatory copied
    expect(rows[0].duration_days).toBe(2);
    expect(rows[0].is_mandatory).toBe(1);
    expect(rows[3].is_mandatory).toBe(0);
    // slug + name snapshotted
    expect(rows[0].stage_name).toBe('Product Development');
    expect(rows[0].stage_slug).toBe('product_development');
    // ownership role/user deferred (nullable in B1/B2)
    expect(rows[0].owning_role_id).toBeNull();
    expect(rows[0].assigned_user_id).toBeNull();
    // all start not_started
    for (const r of rows) expect(r.status).toBe('not_started');
  });

  it('null / missing template id is a safe no-op (legacy / template-less RFQ)', async () => {
    const res = await snapshotRfqWorkflowStages(db, COMP_A, RFQ1, null, { generateId: detGen });
    expect(res.written).toBe(0);
    expect(res.templateId).toBeNull();
    expect((await getRfqWorkflowStages(db, COMP_A, RFQ1)).length).toBe(0);
  });

  it('a template with no steps yields no snapshot rows (no throw)', async () => {
    raw.exec(`INSERT INTO workflow_templates (id, company_id, name, is_default, is_active) VALUES ('tmpl-empty','${COMP_A}','Empty',0,1)`);
    const res = await snapshotRfqWorkflowStages(db, COMP_A, RFQ1, 'tmpl-empty', { generateId: detGen });
    expect(res.written).toBe(0);
    expect((await getRfqWorkflowStages(db, COMP_A, RFQ1)).length).toBe(0);
  });

  it('PRAGMA foreign_key_check is clean after snapshot', async () => {
    await snapshotRfqWorkflowStages(db, COMP_A, RFQ1, TMPL_A, { generateId: detGen });
    expect((raw.prepare(`PRAGMA foreign_key_check`).all() as any[]).length).toBe(0);
  });
});

// ─── 2. Template edit test (spec §5, CRITICAL) ──────────────────────────────
describe('B2 template edit boundary — existing RFQ snapshot is frozen', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { const b = buildDb(); raw = b.raw; db = b.db; });

  it('editing Template A after RFQ1 snapshot does NOT change RFQ1; RFQ2 gets the new workflow', async () => {
    // RFQ1 snapshot from the ORIGINAL template.
    await snapshotRfqWorkflowStages(db, COMP_A, RFQ1, TMPL_A, { generateId: detGen });
    const rfq1Before = await getRfqWorkflowStages(db, COMP_A, RFQ1);

    // Admin edits Template A: change department, sequence, duration, parallel config.
    raw.exec(`UPDATE workflow_template_steps SET department_id='dept-new', department_name='New Dept', sequence=5, duration_days=99, is_parallel=0, parallel_group=NULL WHERE id='s1'`);
    raw.exec(`UPDATE workflow_template_steps SET duration_days=42 WHERE id='s2'`);
    raw.exec(`DELETE FROM workflow_template_steps WHERE id='s4'`);

    // The EXISTING RFQ1 snapshot is unchanged.
    const rfq1After = await getRfqWorkflowStages(db, COMP_A, RFQ1);
    expect(JSON.stringify(rfq1After)).toBe(JSON.stringify(rfq1Before));
    // Original values retained (not the edited 99 / renamed dept / dropped step).
    expect(rfq1After.length).toBe(4);
    expect(rfq1After[0].owning_department_id).toBe('dept-pd');
    expect(rfq1After[0].stage_name).toBe('Product Development');
    expect(rfq1After[0].duration_days).toBe(2);

    // RFQ2 created AFTER the edit gets the NEW workflow snapshot.
    await snapshotRfqWorkflowStages(db, COMP_A, RFQ2, TMPL_A, { generateId: detGen });
    const rfq2 = await getRfqWorkflowStages(db, COMP_A, RFQ2);
    // 3 steps remain (s4 deleted); edited s1 now seq 5 with new dept + duration 99.
    expect(rfq2.length).toBe(3);
    const newDeptStage = rfq2.find(r => r.owning_department_id === 'dept-new');
    expect(newDeptStage).toBeTruthy();
    expect(newDeptStage!.stage_sequence).toBe(5);
    expect(newDeptStage!.duration_days).toBe(99);
    expect(newDeptStage!.stage_name).toBe('New Dept');
    const mfgStage = rfq2.find(r => r.owning_department_id === 'dept-mfg');
    expect(mfgStage!.duration_days).toBe(42);
    // RFQ1 ≠ RFQ2 — the snapshot boundary holds.
    expect(JSON.stringify(rfq2)).not.toBe(JSON.stringify(rfq1After));
  });
});

// ─── 3. Template delete/deactivate test (spec §6) ───────────────────────────
describe('B2 template delete/deactivate — snapshot survives', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { const b = buildDb(); raw = b.raw; db = b.db; });

  it('deleting Template A after snapshot keeps the RFQ stage data (template ref → NULL)', async () => {
    await snapshotRfqWorkflowStages(db, COMP_A, RFQ1, TMPL_A, { generateId: detGen });
    raw.exec(`DELETE FROM workflow_templates WHERE id='${TMPL_A}'`);
    const rows = await getRfqWorkflowStages(db, COMP_A, RFQ1);
    expect(rows.length).toBe(4);                      // snapshot rows survive
    expect(rows[0].workflow_template_id).toBeNull();  // FK SET NULL
    expect(rows[0].stage_name).toBe('Product Development'); // snapshot values retained
    expect(rows[0].owning_department_id).toBe('dept-pd');
  });

  it('deactivating Template A does not touch existing snapshot rows', async () => {
    await snapshotRfqWorkflowStages(db, COMP_A, RFQ1, TMPL_A, { generateId: detGen });
    const before = await getRfqWorkflowStages(db, COMP_A, RFQ1);
    raw.exec(`UPDATE workflow_templates SET is_active=0 WHERE id='${TMPL_A}'`);
    const after = await getRfqWorkflowStages(db, COMP_A, RFQ1);
    expect(JSON.stringify(after)).toBe(JSON.stringify(before));
  });
});

// ─── 4. Existing RFQs untouched (spec §3, §7) ───────────────────────────────
describe('B2 existing RFQs remain untouched', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { const b = buildDb(); raw = b.raw; db = b.db; });

  it('snapshotting RFQ2 never writes rows for a pre-existing RFQ1', async () => {
    // RFQ1 already has its snapshot.
    await snapshotRfqWorkflowStages(db, COMP_A, RFQ1, TMPL_A, { generateId: detGen });
    const rfq1Before = await getRfqWorkflowStages(db, COMP_A, RFQ1);
    // Creating RFQ2's snapshot must not alter RFQ1.
    await snapshotRfqWorkflowStages(db, COMP_A, RFQ2, TMPL_A, { generateId: detGen });
    const rfq1After = await getRfqWorkflowStages(db, COMP_A, RFQ1);
    expect(JSON.stringify(rfq1After)).toBe(JSON.stringify(rfq1Before));
  });

  it('an RFQ with no snapshot (legacy) stays empty when other RFQs are snapshotted', async () => {
    await snapshotRfqWorkflowStages(db, COMP_A, RFQ1, TMPL_A, { generateId: detGen });
    // RFQ2 was never snapshotted → remains empty (legacy behavior unchanged).
    expect((await getRfqWorkflowStages(db, COMP_A, RFQ2)).length).toBe(0);
  });
});

// ─── 5. Company isolation (spec §9) ─────────────────────────────────────────
describe('B2 company isolation', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { const b = buildDb(); raw = b.raw; db = b.db; });

  it('a Company A template can never seed a Company B RFQ snapshot', async () => {
    await expect(
      snapshotRfqWorkflowStages(db, COMP_B, RFQ_B, TMPL_A, { generateId: detGen })
    ).rejects.toThrow(/company isolation/i);
    // No rows written for RFQ_B.
    expect((await getRfqWorkflowStages(db, COMP_B, RFQ_B)).length).toBe(0);
  });

  it('snapshot rows are readable only within the owning company', async () => {
    await snapshotRfqWorkflowStages(db, COMP_A, RFQ1, TMPL_A, { generateId: detGen });
    expect((await getRfqWorkflowStages(db, COMP_B, RFQ1)).length).toBe(0);
    expect((await getRfqWorkflowStages(db, COMP_A, RFQ1)).length).toBe(4);
  });
});

// ─── 6. Idempotency / duplicate protection (spec §10) ───────────────────────
describe('B2 idempotency — no duplicate snapshots', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { const b = buildDb(); raw = b.raw; db = b.db; });

  it('calling snapshot twice for the same RFQ does not duplicate stages', async () => {
    const first = await snapshotRfqWorkflowStages(db, COMP_A, RFQ1, TMPL_A, { generateId: detGen });
    expect(first.written).toBe(4);
    expect(first.alreadyExisted).toBe(false);

    const second = await snapshotRfqWorkflowStages(db, COMP_A, RFQ1, TMPL_A, { generateId: detGen });
    expect(second.written).toBe(0);
    expect(second.alreadyExisted).toBe(true);

    // Still exactly 4 rows.
    expect((await getRfqWorkflowStages(db, COMP_A, RFQ1)).length).toBe(4);
    // No UNIQUE-constraint violation was thrown and count is stable.
    const c = raw.prepare(`SELECT COUNT(*) c FROM rfq_workflow_stages WHERE rfq_id='${RFQ1}'`).get() as any;
    expect(c.c).toBe(4);
  });

  it('a retry after a partial re-run remains idempotent (guard short-circuits)', async () => {
    await snapshotRfqWorkflowStages(db, COMP_A, RFQ1, TMPL_A, { generateId: detGen });
    // Simulate a creation retry (same inputs) multiple times.
    await snapshotRfqWorkflowStages(db, COMP_A, RFQ1, TMPL_A, { generateId: detGen });
    await snapshotRfqWorkflowStages(db, COMP_A, RFQ1, TMPL_A, { generateId: detGen });
    expect((await getRfqWorkflowStages(db, COMP_A, RFQ1)).length).toBe(4);
  });
});

// ─── 7. WORKFLOW_MATRIX untouched (spec IMPORTANT) ──────────────────────────
describe('B2 does not alter WORKFLOW_MATRIX', () => {
  it('WORKFLOW_MATRIX still has its canonical stages and ownership', () => {
    expect(MATRIX_STAGES).toContain('new');
    expect(MATRIX_STAGES).toContain('management_review');
    expect(WORKFLOW_MATRIX['new'].ownerAccessType).toBe('business_development');
    expect(WORKFLOW_MATRIX['management_review'].ownerAccessType).toBe('management');
    expect(WORKFLOW_MATRIX['quote_ready'].ownerAccessType).toBe('customer_pricing');
  });
});
