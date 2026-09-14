/**
 * Phase B3 — Snapshot-authoritative workflow runtime (per-RFQ strangler-fig)
 * ==========================================================================
 * These tests exercise the REAL service paths (not isolated mocks) against a
 * node:sqlite database wired with the actual workflow schema + migration 122:
 *
 *   - rfq-workflow-stages.ts  : snapshotRfqWorkflowStages / getRfqWorkflowStageSteps
 *                               / projectSnapshotToWorkflowSteps
 *   - engine.ts               : getWorkflowState (now snapshot-aware), resolveNextSteps,
 *                               resolvePreviousStep, getStepOwner, isParallelGroupComplete,
 *                               completeParallelTask, getWorkflowProgress
 *   - rfq-pipeline.ts         : advanceWorkflow (dynamic engine)
 *   - permissions.ts          : isWorkflowOwnerDynamic, getVisibleActionsDynamic
 *
 * CORE GUARANTEE UNDER TEST (spec §9):
 *   Editing a Workflow Template AFTER an RFQ is created must NOT change that RFQ's
 *   workflow behavior — the snapshot is authoritative. A NEW RFQ created after the
 *   edit uses the NEW template. RFQs with NO snapshot keep the existing live-template
 *   behavior unchanged.
 *
 * Scenarios (spec §16.1–§16.17):
 *   1  snapshot RFQ resolves stage from snapshot
 *   2  snapshot RFQ ignores later template edits (rename/dept/duration)
 *   3  snapshot RFQ ignores deleted template steps
 *   4  next stage uses snapshot
 *   5  previous stage uses snapshot
 *   6  parallel groups use snapshot
 *   7  ownership department uses snapshot
 *   8  actions continue working
 *   9  RFQ status remains correct
 *   10 RFQ Detail (projection) remains correct
 *   11 work queue projection (department resolution) uses snapshot
 *   12 existing non-snapshot RFQ follows old (live template) path
 *   13 terminal RFQ remains terminal
 *   14 company isolation
 *   15 RBAC regression (ownership gating unchanged)
 *   16 document regression (advance does not touch document infra)
 *   17 template modification boundary: RFQ1 old snapshot, RFQ2 new template snapshot
 */
import { describe, it, expect, beforeEach, beforeAll } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

import {
  snapshotRfqWorkflowStages,
  getRfqWorkflowStages,
  getRfqWorkflowStageSteps,
  projectSnapshotToWorkflowSteps,
} from '../src/lib/workflow/rfq-workflow-stages';
import {
  getWorkflowState,
  getStepOwner,
  resolveNextSteps,
  resolvePreviousStep,
  isParallelGroupComplete,
  completeParallelTask,
  getWorkflowProgress,
} from '../src/lib/workflow/engine';
import { advanceWorkflow } from '../src/lib/rfq-pipeline';
import { isWorkflowOwnerDynamic, getVisibleActionsDynamic } from '../src/lib/workflow/permissions';

beforeAll(() => {
  if (typeof globalThis.crypto === 'undefined' || typeof globalThis.crypto.randomUUID !== 'function') {
    // @ts-ignore
    globalThis.crypto = { ...(globalThis.crypto || {}), randomUUID: () => 'uuid-' + Math.random().toString(36).slice(2) } as any;
  }
});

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
const RFQ1 = 'rfq-1', RFQ2 = 'rfq-2', RFQ_LEGACY = 'rfq-legacy', RFQ_B = 'rfq-b';
const TMPL_A = 'tmpl-a', TMPL_B = 'tmpl-b';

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

// Representative template: seq1 PD (intake), seq2 two parallel reviewers (group 1),
// seq3 Customer Pricing (cost_entry), seq4 Management (management_approval).
const TEMPLATE_A_STEPS: StepRow[] = [
  stepRow({ id: 's1', department_id: 'dept-pd',   department_name: 'Product Development', sequence: 1, duration_days: 2, is_mandatory: 1, screen_key: 'intake_form' }),
  stepRow({ id: 's2', department_id: 'dept-mfg',  department_name: 'Manufacturing',       sequence: 2, is_parallel: 1, parallel_group: 1, duration_days: 3 }),
  stepRow({ id: 's3', department_id: 'dept-tool', department_name: 'Tool Engineering',    sequence: 2, is_parallel: 1, parallel_group: 1, duration_days: 3 }),
  stepRow({ id: 's4', department_id: 'dept-cp',   department_name: 'Customer Pricing',    sequence: 3, is_mandatory: 1, duration_days: 1, screen_key: 'cost_entry' }),
  stepRow({ id: 's5', department_id: 'dept-mgmt', department_name: 'Management',          sequence: 4, is_mandatory: 1, duration_days: 1, screen_key: 'management_approval' }),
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
  raw.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, company_id TEXT, access_type TEXT, status TEXT, created_at TEXT)`);
  raw.exec(`CREATE TABLE departments (id TEXT PRIMARY KEY, company_id TEXT, department_code TEXT, department_name TEXT, is_active INTEGER DEFAULT 1)`);
  raw.exec(`CREATE TABLE company_roles (id TEXT PRIMARY KEY, company_id TEXT)`);
  raw.exec(`CREATE TABLE workflow_templates (id TEXT PRIMARY KEY, company_id TEXT, name TEXT, is_default INTEGER DEFAULT 0, is_active INTEGER DEFAULT 1)`);
  raw.exec(`CREATE TABLE workflow_template_steps (
    id TEXT PRIMARY KEY, template_id TEXT, department_id TEXT, department_name TEXT,
    sequence INTEGER, duration_days INTEGER, is_parallel INTEGER, parallel_group INTEGER,
    is_mandatory INTEGER, screen_key TEXT
  )`);
  raw.exec(`CREATE TABLE rfqs (
    id TEXT PRIMARY KEY, company_id TEXT, status TEXT, assigned_to TEXT, rfq_owner_id TEXT,
    is_draft INTEGER DEFAULT 0, project_id TEXT, rfq_number TEXT, updated_at TEXT, created_at TEXT
  )`);
  raw.exec(`CREATE TABLE workflow_instances (
    id TEXT PRIMARY KEY, rfq_id TEXT, company_id TEXT, template_id TEXT,
    current_step_id TEXT, current_sequence INTEGER, status TEXT,
    started_at TEXT, completed_at TEXT, updated_at TEXT
  )`);
  raw.exec(`CREATE TABLE workflow_step_completions (
    id TEXT PRIMARY KEY, company_id TEXT, rfq_id TEXT, step_id TEXT, completed_by TEXT, completed_at TEXT
  )`);
  raw.exec(`CREATE TABLE rfq_department_tasks (
    id TEXT PRIMARY KEY, company_id TEXT, rfq_id TEXT, department_id TEXT, assigned_to TEXT,
    assigned_by TEXT, assigned_date TEXT, target_date TEXT, status TEXT, created_at TEXT, updated_at TEXT
  )`);
  raw.exec(`CREATE TABLE rfq_department_targets (
    rfq_id TEXT, company_id TEXT, department_id TEXT, target_date TEXT, assigned_to TEXT
  )`);
  raw.exec(`CREATE TABLE project_team_mappings (
    project_id TEXT, department_id TEXT, company_id TEXT, primary_owner_id TEXT, backup_owner_id TEXT
  )`);
  raw.exec(`CREATE TABLE activity (id TEXT PRIMARY KEY, user_id TEXT, type TEXT, entity_type TEXT, entity_id TEXT, description TEXT, metadata TEXT)`);
  raw.exec(`CREATE TABLE rfq_status_history (id TEXT PRIMARY KEY, company_id TEXT, rfq_id TEXT, old_status TEXT, new_status TEXT, changed_by TEXT, change_reason TEXT, changed_at TEXT)`);
  raw.exec(`CREATE TABLE documents (id TEXT PRIMARY KEY, rfq_id TEXT, company_id TEXT, department_id TEXT, source_type TEXT, is_locked INTEGER DEFAULT 0, updated_at TEXT)`);
  raw.exec(readFileSync(new URL('../migrations/122_rfq_workflow_stages.sql', import.meta.url), 'utf8'));
  raw.exec(readFileSync(new URL('../migrations/126_rfq_workflow_stages_field_requirements.sql', import.meta.url), 'utf8'));

  raw.exec(`INSERT INTO companies (id) VALUES ('${COMP_A}'), ('${COMP_B}')`);
  raw.exec(`INSERT INTO workflow_templates (id, company_id, name, is_default, is_active) VALUES ('${TMPL_A}','${COMP_A}','Manufacturing',1,1)`);
  raw.exec(`INSERT INTO workflow_templates (id, company_id, name, is_default, is_active) VALUES ('${TMPL_B}','${COMP_B}','B Template',1,1)`);
  const depts: [string, string, string][] = [
    ['dept-pd', 'PD', 'Product Development'],
    ['dept-mfg', 'MFG', 'Manufacturing'],
    ['dept-tool', 'TOOL', 'Tool Engineering'],
    ['dept-cp', 'CP', 'Customer Pricing'],
    ['dept-mgmt', 'MGMT', 'Management'],
    ['dept-new', 'NEW', 'New Dept'],
  ];
  for (const [id, code, name] of depts) {
    raw.prepare(`INSERT INTO departments (id, company_id, department_code, department_name, is_active) VALUES (?,?,?,?,1)`).run(id, COMP_A, code, name);
  }
  // Users per department (for parallel task assignment fallback via access_type).
  const users: [string, string][] = [
    ['u-pd', 'product_development'], ['u-mfg', 'manufacturing'], ['u-tool', 'tool_engineering'],
    ['u-cp', 'customer_pricing'], ['u-mgmt', 'management'],
  ];
  for (const [id, at] of users) {
    raw.prepare(`INSERT INTO users (id, company_id, access_type, status, created_at) VALUES (?,?,?, 'active', '2026-01-01')`).run(id, COMP_A, at);
  }
  raw.prepare(`INSERT INTO rfqs (id, company_id, status, is_draft, rfq_number) VALUES (?,?,?,0,?)`).run(RFQ1, COMP_A, 'reviewing', 'RFQ-A-0001');
  raw.prepare(`INSERT INTO rfqs (id, company_id, status, is_draft, rfq_number) VALUES (?,?,?,0,?)`).run(RFQ2, COMP_A, 'reviewing', 'RFQ-A-0002');
  raw.prepare(`INSERT INTO rfqs (id, company_id, status, is_draft, rfq_number) VALUES (?,?,?,0,?)`).run(RFQ_LEGACY, COMP_A, 'reviewing', 'RFQ-A-LEGACY');
  raw.prepare(`INSERT INTO rfqs (id, company_id, status, is_draft, rfq_number) VALUES (?,?,?,0,?)`).run(RFQ_B, COMP_B, 'reviewing', 'RFQ-B-0001');
  insertSteps(raw, TEMPLATE_A_STEPS);
  return { raw, db: new D1Adapter(raw) as any };
}

/**
 * Create a workflow_instances cursor for an RFQ pointing at a given TEMPLATE step id
 * (this is what the live engine records: the cursor references template step ids).
 */
function seedInstance(raw: DatabaseSync, rfqId: string, companyId: string, templateStepId: string, sequence: number, status = 'active') {
  raw.prepare(
    `INSERT INTO workflow_instances (id, rfq_id, company_id, template_id, current_step_id, current_sequence, status, started_at)
     VALUES (?,?,?,?,?,?,?,?)`
  ).run('wi-' + rfqId, rfqId, companyId, TMPL_A, templateStepId, sequence, status, '2026-01-01T00:00:00Z');
}

/** Apply the same substantial template edit used in the B2 boundary proof. */
function editTemplateA(raw: DatabaseSync) {
  raw.exec(`UPDATE workflow_template_steps SET department_id='dept-new', department_name='New Dept', sequence=9, duration_days=99, is_parallel=0, parallel_group=NULL WHERE id='s1'`);
  raw.exec(`UPDATE workflow_template_steps SET duration_days=42, department_name='Renamed Mfg' WHERE id='s2'`);
  raw.exec(`DELETE FROM workflow_template_steps WHERE id='s4'`); // delete Customer Pricing step
}

// ─────────────────────────────────────────────────────────────────────────────
describe('B3.1 — snapshot RFQ resolves stage from snapshot', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { const b = buildDb(); raw = b.raw; db = b.db; });

  it('getWorkflowState returns the snapshot steps, not the live template steps', async () => {
    await snapshotRfqWorkflowStages(db, COMP_A, RFQ1, TMPL_A, { generateId: detGen });
    // cursor at the parallel group (template step s2, sequence 2)
    seedInstance(raw, RFQ1, COMP_A, 's2', 2);

    const state = await getWorkflowState(db, RFQ1, COMP_A);
    expect(state).toBeTruthy();
    // 5 snapshot stages (all template steps frozen)
    expect(state!.allSteps.length).toBe(5);
    // steps carry SNAPSHOT ids (deterministic), not template step ids
    expect(state!.allSteps.every(s => s.id.startsWith(RFQ1 + ':'))).toBe(true);
    // current step resolved via provenance mapping (s2 → seq2 mfg snapshot stage)
    expect(state!.currentStep).toBeTruthy();
    expect(state!.currentStep!.department_name).toBe('Manufacturing');
    expect(state!.isParallelActive).toBe(true);
    expect(state!.activeParallelGroup).toBe(1);
  });
});

describe('B3.2 — snapshot RFQ ignores later template edits', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { const b = buildDb(); raw = b.raw; db = b.db; });

  it('renaming/repointing/reordering template steps does not change the snapshotted state', async () => {
    await snapshotRfqWorkflowStages(db, COMP_A, RFQ1, TMPL_A, { generateId: detGen });
    seedInstance(raw, RFQ1, COMP_A, 's1', 1);

    const before = await getWorkflowState(db, RFQ1, COMP_A);
    editTemplateA(raw);
    const after = await getWorkflowState(db, RFQ1, COMP_A);

    // Same number of stages, same names/sequences/departments/durations as before the edit.
    expect(after!.allSteps.length).toBe(before!.allSteps.length);
    expect(after!.allSteps.map(s => s.department_name)).toEqual(before!.allSteps.map(s => s.department_name));
    expect(after!.allSteps.map(s => s.sequence)).toEqual(before!.allSteps.map(s => s.sequence));
    expect(after!.allSteps.map(s => s.duration_days)).toEqual(before!.allSteps.map(s => s.duration_days));
    // Current step still Product Development at seq 1 (not the renamed/reordered live step 9).
    expect(after!.currentStep!.department_name).toBe('Product Development');
    expect(after!.currentStep!.sequence).toBe(1);
  });
});

describe('B3.3 — snapshot RFQ ignores deleted template steps', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { const b = buildDb(); raw = b.raw; db = b.db; });

  it('deleting the Customer Pricing template step keeps it in the RFQ snapshot', async () => {
    await snapshotRfqWorkflowStages(db, COMP_A, RFQ1, TMPL_A, { generateId: detGen });
    seedInstance(raw, RFQ1, COMP_A, 's1', 1);
    raw.exec(`DELETE FROM workflow_template_steps WHERE id='s4'`); // Customer Pricing gone from template

    const state = await getWorkflowState(db, RFQ1, COMP_A);
    // snapshot still has 5 stages incl. Customer Pricing
    expect(state!.allSteps.length).toBe(5);
    const cp = state!.allSteps.find(s => s.department_name === 'Customer Pricing');
    expect(cp).toBeTruthy();
    expect(cp!.sequence).toBe(3);
  });
});

describe('B3.4 — next stage uses snapshot', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { const b = buildDb(); raw = b.raw; db = b.db; });

  it('resolveNextSteps over snapshot advances to the frozen next stage even after edits', async () => {
    await snapshotRfqWorkflowStages(db, COMP_A, RFQ1, TMPL_A, { generateId: detGen });
    seedInstance(raw, RFQ1, COMP_A, 's3', 3); // at Customer Pricing (seq 3)
    editTemplateA(raw); // deletes s4 (CP) from template, reorders s1

    const state = await getWorkflowState(db, RFQ1, COMP_A);
    const next = resolveNextSteps(state!.allSteps, state!.instance.current_sequence);
    // Frozen: after seq3 (Customer Pricing) comes seq4 Management.
    expect(next.length).toBe(1);
    expect(next[0].department_name).toBe('Management');
    expect(next[0].sequence).toBe(4);
  });
});

describe('B3.5 — previous stage uses snapshot', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { const b = buildDb(); raw = b.raw; db = b.db; });

  it('resolvePreviousStep over snapshot returns the frozen prior stage', async () => {
    await snapshotRfqWorkflowStages(db, COMP_A, RFQ1, TMPL_A, { generateId: detGen });
    seedInstance(raw, RFQ1, COMP_A, 's5', 4); // Management (seq 4)
    editTemplateA(raw);

    const state = await getWorkflowState(db, RFQ1, COMP_A);
    const prev = resolvePreviousStep(state!.allSteps, state!.instance.current_sequence);
    // Frozen: before Management (seq4) is Customer Pricing (seq3).
    expect(prev).toBeTruthy();
    expect(prev!.department_name).toBe('Customer Pricing');
    expect(prev!.sequence).toBe(3);
  });
});

describe('B3.6 — parallel groups use snapshot', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { const b = buildDb(); raw = b.raw; db = b.db; });

  it('parallel group membership & completion gating come from the snapshot', async () => {
    await snapshotRfqWorkflowStages(db, COMP_A, RFQ1, TMPL_A, { generateId: detGen });
    seedInstance(raw, RFQ1, COMP_A, 's2', 2); // in the parallel group
    // Break the live template's parallel config — must not affect the snapshotted RFQ.
    raw.exec(`UPDATE workflow_template_steps SET is_parallel=0, parallel_group=NULL WHERE sequence=2`);

    const state = await getWorkflowState(db, RFQ1, COMP_A);
    const group = state!.allSteps.filter(s => s.parallel_group === 1);
    expect(group.length).toBe(2);
    expect(group.map(s => s.department_name).sort()).toEqual(['Manufacturing', 'Tool Engineering']);

    // Not complete until BOTH snapshot stages are completed.
    expect(await isParallelGroupComplete(db, RFQ1, COMP_A, 1)).toBe(false);
    await completeParallelTask(db, RFQ1, COMP_A, group[0].id, 'u-mfg');
    expect(await isParallelGroupComplete(db, RFQ1, COMP_A, 1)).toBe(false);
    await completeParallelTask(db, RFQ1, COMP_A, group[1].id, 'u-tool');
    expect(await isParallelGroupComplete(db, RFQ1, COMP_A, 1)).toBe(true);
  });
});

describe('B3.7 — ownership department uses snapshot', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { const b = buildDb(); raw = b.raw; db = b.db; });

  it('getStepOwner reports the frozen department even after the template dept is renamed', async () => {
    await snapshotRfqWorkflowStages(db, COMP_A, RFQ1, TMPL_A, { generateId: detGen });
    seedInstance(raw, RFQ1, COMP_A, 's4', 3); // Customer Pricing
    raw.exec(`UPDATE workflow_template_steps SET department_name='Totally Different', department_id='dept-new' WHERE id='s4'`);

    const owner = await getStepOwner(db, RFQ1, COMP_A);
    expect(owner).toBeTruthy();
    expect(owner!.departmentName).toBe('Customer Pricing');
    expect(owner!.departmentId).toBe('dept-cp');
  });
});

describe('B3.8 — actions continue working (snapshot)', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { const b = buildDb(); raw = b.raw; db = b.db; });

  it('getVisibleActionsDynamic yields advance action for the current owner from the snapshot', async () => {
    await snapshotRfqWorkflowStages(db, COMP_A, RFQ1, TMPL_A, { generateId: detGen });
    seedInstance(raw, RFQ1, COMP_A, 's4', 3); // Customer Pricing (cost_entry) — owner is customer_pricing
    raw.prepare(`UPDATE rfqs SET status='costing' WHERE id=?`).run(RFQ1);

    const actions = await getVisibleActionsDynamic(db, {
      rfqId: RFQ1, companyId: COMP_A, userAccessType: 'customer_pricing', userId: 'u-cp',
    });
    expect(actions.length).toBeGreaterThan(0);
    // Next frozen stage is Management → a forward action must target it.
    expect(actions.some(a => a.targetStatus.includes('management') || a.id.includes('management'))).toBe(true);
  });
});

describe('B3.9 — RFQ status remains correct after snapshot-driven advance', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { const b = buildDb(); raw = b.raw; db = b.db; });

  it('advanceWorkflow moves the cursor over snapshot stages and updates rfqs.status', async () => {
    await snapshotRfqWorkflowStages(db, COMP_A, RFQ1, TMPL_A, { generateId: detGen });
    seedInstance(raw, RFQ1, COMP_A, 's4', 3); // Customer Pricing
    raw.prepare(`UPDATE rfqs SET status='costing' WHERE id=?`).run(RFQ1);
    editTemplateA(raw); // template churned; must not affect this RFQ

    const res = await advanceWorkflow(db, RFQ1, 'costing', '__advance_next__', 'u-cp', COMP_A);
    expect(res.success).toBe(true);

    // cursor advanced to the frozen Management stage (snapshot stage id)
    const wi = raw.prepare(`SELECT current_step_id, current_sequence FROM workflow_instances WHERE rfq_id=?`).get(RFQ1) as any;
    expect(wi.current_sequence).toBe(4);
    const rfq = raw.prepare(`SELECT status FROM rfqs WHERE id=?`).get(RFQ1) as any;
    // Management step screen_key = management_approval → canonical status 'management_review'
    expect(rfq.status).toBe('management_review');

    // Re-reading state resolves the new current step from the snapshot (cursor now snapshot id).
    const state = await getWorkflowState(db, RFQ1, COMP_A);
    expect(state!.currentStep!.department_name).toBe('Management');
  });
});

describe('B3.10 — RFQ Detail projection remains correct', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { const b = buildDb(); raw = b.raw; db = b.db; });

  it('getRfqWorkflowStageSteps projection + cursor mapping mirror what the detail page renders', async () => {
    await snapshotRfqWorkflowStages(db, COMP_A, RFQ1, TMPL_A, { generateId: detGen });
    seedInstance(raw, RFQ1, COMP_A, 's5', 4);
    editTemplateA(raw);

    const proj = await getRfqWorkflowStageSteps(db, COMP_A, RFQ1);
    expect(proj).toBeTruthy();
    // Detail page maps its current step via projection.mapCurrentStepId(cursor id, seq)
    const currentId = proj!.mapCurrentStepId('s5', 4);
    const current = proj!.steps.find(s => s.id === currentId);
    expect(current!.department_name).toBe('Management');
    // The rendered step list is the frozen snapshot (5 stages, original names).
    expect(proj!.steps.map(s => s.department_name)).toEqual([
      'Product Development', 'Manufacturing', 'Tool Engineering', 'Customer Pricing', 'Management',
    ]);
  });
});

describe('B3.11 — work queue department resolution uses snapshot', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { const b = buildDb(); raw = b.raw; db = b.db; });

  it('the queue SQL (snapshot LEFT JOIN + COALESCE) resolves the frozen current department', async () => {
    await snapshotRfqWorkflowStages(db, COMP_A, RFQ1, TMPL_A, { generateId: detGen });
    seedInstance(raw, RFQ1, COMP_A, 's4', 3); // Customer Pricing
    // Rename the live template step the cursor points at.
    raw.exec(`UPDATE workflow_template_steps SET department_name='Renamed Live Dept' WHERE id='s4'`);

    // Mirror the exact resolution loadTemplateSequentialQueue() uses.
    const row = raw.prepare(`
      SELECT COALESCE(rs.stage_name, wts.department_name) AS step_department
      FROM workflow_instances wi
      JOIN workflow_template_steps wts ON wi.current_step_id = wts.id
      LEFT JOIN rfq_workflow_stages rs
        ON rs.rfq_id = wi.rfq_id AND rs.company_id = wi.company_id
        AND (rs.workflow_template_step_id = wi.current_step_id OR rs.stage_sequence = wi.current_sequence)
      WHERE wi.rfq_id = ?
      GROUP BY wi.rfq_id
    `).get(RFQ1) as any;
    // Snapshot wins over the renamed live step.
    expect(row.step_department).toBe('Customer Pricing');
  });
});

describe('B3.12 — existing non-snapshot RFQ follows the old live-template path', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { const b = buildDb(); raw = b.raw; db = b.db; });

  it('a legacy RFQ (no snapshot) resolves state from the live template and reflects edits', async () => {
    // No snapshot for RFQ_LEGACY.
    seedInstance(raw, RFQ_LEGACY, COMP_A, 's1', 1);
    const before = await getWorkflowState(db, RFQ_LEGACY, COMP_A);
    // Live template: 5 steps, current is Product Development.
    expect(before!.allSteps.length).toBe(5);
    expect(before!.currentStep!.department_name).toBe('Product Development');
    // steps carry TEMPLATE ids (live path), not snapshot ids.
    expect(before!.allSteps.some(s => s.id === 's1')).toBe(true);

    // Editing the template DOES change a non-snapshot RFQ (old behavior preserved).
    raw.exec(`UPDATE workflow_template_steps SET department_name='Edited PD' WHERE id='s1'`);
    const after = await getWorkflowState(db, RFQ_LEGACY, COMP_A);
    expect(after!.currentStep!.department_name).toBe('Edited PD');
  });
});

describe('B3.13 — terminal RFQ remains terminal', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { const b = buildDb(); raw = b.raw; db = b.db; });

  it('snapshot RFQ in a terminal instance state is terminal and yields no actions', async () => {
    await snapshotRfqWorkflowStages(db, COMP_A, RFQ1, TMPL_A, { generateId: detGen });
    seedInstance(raw, RFQ1, COMP_A, 's5', 4, 'won');
    raw.prepare(`UPDATE rfqs SET status='won' WHERE id=?`).run(RFQ1);

    const state = await getWorkflowState(db, RFQ1, COMP_A);
    expect(state!.isTerminal).toBe(true);

    const owner = await isWorkflowOwnerDynamic(db, {
      rfqId: RFQ1, companyId: COMP_A, userAccessType: 'management', userId: 'u-mgmt',
    });
    expect(owner).toBe(false); // terminal → nobody owns actions
    const actions = await getVisibleActionsDynamic(db, {
      rfqId: RFQ1, companyId: COMP_A, userAccessType: 'management', userId: 'u-mgmt',
    });
    expect(actions).toEqual([]);
  });
});

describe('B3.14 — company isolation', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { const b = buildDb(); raw = b.raw; db = b.db; });

  it('a snapshot read is company-scoped; Company B cannot read Company A snapshot', async () => {
    await snapshotRfqWorkflowStages(db, COMP_A, RFQ1, TMPL_A, { generateId: detGen });
    // Reading RFQ1 under Company B yields nothing.
    expect(await getRfqWorkflowStageSteps(db, COMP_B, RFQ1)).toBeNull();
    expect((await getRfqWorkflowStages(db, COMP_B, RFQ1)).length).toBe(0);
    // Company A can read it.
    expect((await getRfqWorkflowStageSteps(db, COMP_A, RFQ1))!.steps.length).toBe(5);
  });

  it('a Company A template can never seed a Company B RFQ snapshot', async () => {
    await expect(
      snapshotRfqWorkflowStages(db, COMP_B, RFQ_B, TMPL_A, { generateId: detGen })
    ).rejects.toThrow(/company isolation/i);
  });
});

describe('B3.15 — RBAC ownership gating unchanged (snapshot)', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { const b = buildDb(); raw = b.raw; db = b.db; });

  it('only the frozen current-stage department owner sees actions; others do not', async () => {
    await snapshotRfqWorkflowStages(db, COMP_A, RFQ1, TMPL_A, { generateId: detGen });
    seedInstance(raw, RFQ1, COMP_A, 's4', 3); // Customer Pricing
    raw.prepare(`UPDATE rfqs SET status='costing' WHERE id=?`).run(RFQ1);

    // The frozen owner (customer_pricing) IS the owner.
    expect(await isWorkflowOwnerDynamic(db, {
      rfqId: RFQ1, companyId: COMP_A, userAccessType: 'customer_pricing', userId: 'u-cp',
    })).toBe(true);
    // A different department is NOT the owner.
    expect(await isWorkflowOwnerDynamic(db, {
      rfqId: RFQ1, companyId: COMP_A, userAccessType: 'manufacturing', userId: 'u-mfg',
    })).toBe(false);
    // Admin without explicit assignment is NOT an unconditional owner.
    expect(await isWorkflowOwnerDynamic(db, {
      rfqId: RFQ1, companyId: COMP_A, userAccessType: 'admin', userId: 'u-admin',
    })).toBe(false);
  });
});

describe('B3.16 — document infrastructure unaffected', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { const b = buildDb(); raw = b.raw; db = b.db; });

  it('a snapshot-driven advance does not create/delete/lock documents', async () => {
    await snapshotRfqWorkflowStages(db, COMP_A, RFQ1, TMPL_A, { generateId: detGen });
    seedInstance(raw, RFQ1, COMP_A, 's4', 3);
    raw.prepare(`UPDATE rfqs SET status='costing' WHERE id=?`).run(RFQ1);
    // Seed a document; assert it's unchanged by the advance.
    raw.prepare(`INSERT INTO documents (id, rfq_id, company_id, department_id, source_type, is_locked) VALUES ('doc-1',?,?, 'dept-cp','customer_pricing',0)`).run(RFQ1, COMP_A);

    const before = raw.prepare(`SELECT COUNT(*) c FROM documents WHERE rfq_id=?`).get(RFQ1) as any;
    await advanceWorkflow(db, RFQ1, 'costing', '__advance_next__', 'u-cp', COMP_A);
    const after = raw.prepare(`SELECT id, is_locked FROM documents WHERE rfq_id=?`).all(RFQ1) as any[];
    expect(after.length).toBe(before.c);
    expect(after[0].is_locked).toBe(0); // engine advance itself does not lock docs
  });
});

describe('B3.17 — template modification boundary (CORE ACCEPTANCE)', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { const b = buildDb(); raw = b.raw; db = b.db; });

  it('RFQ1 keeps its original snapshot; RFQ2 created after the edit gets the NEW template', async () => {
    // RFQ1 snapshot from ORIGINAL template.
    await snapshotRfqWorkflowStages(db, COMP_A, RFQ1, TMPL_A, { generateId: detGen });
    seedInstance(raw, RFQ1, COMP_A, 's1', 1);
    const rfq1Steps = (await getRfqWorkflowStageSteps(db, COMP_A, RFQ1))!.steps.map(s => s.department_name);

    // Admin edits Template A substantially.
    editTemplateA(raw);

    // RFQ1 is unchanged (frozen).
    const rfq1After = (await getRfqWorkflowStageSteps(db, COMP_A, RFQ1))!.steps.map(s => s.department_name);
    expect(rfq1After).toEqual(rfq1Steps);
    expect(rfq1After).toEqual(['Product Development', 'Manufacturing', 'Tool Engineering', 'Customer Pricing', 'Management']);

    // RFQ2 snapshot AFTER the edit gets the NEW workflow (s1 renamed→New Dept seq9, s4 deleted, s2 renamed).
    await snapshotRfqWorkflowStages(db, COMP_A, RFQ2, TMPL_A, { generateId: detGen });
    const rfq2 = await getRfqWorkflowStages(db, COMP_A, RFQ2);
    const names = rfq2.map(r => r.stage_name).sort();
    expect(names).toEqual(['Management', 'New Dept', 'Renamed Mfg', 'Tool Engineering'].sort()); // 4 stages, s4 gone
    expect(rfq2.find(r => r.stage_name === 'New Dept')!.stage_sequence).toBe(9);
    expect(rfq2.find(r => r.stage_name === 'New Dept')!.duration_days).toBe(99);
    // RFQ1 ≠ RFQ2 — the boundary holds.
    expect(rfq1After).not.toEqual(names);
  });
});

// Pure-projection unit check (no DB) — the mapping contract used everywhere.
describe('B3 projection unit — cursor mapping contract', () => {
  it('maps template step id via provenance, snapshot id directly, and sequence fallback', () => {
    const stages = [
      { id: 'snap-1', company_id: COMP_A, rfq_id: RFQ1, workflow_template_id: TMPL_A, workflow_template_step_id: 's1', stage_sequence: 1, stage_name: 'PD', stage_slug: 'pd', owning_department_id: 'dept-pd', owning_role_id: null, assigned_user_id: null, duration_days: 1, is_parallel: 0, parallel_group: null, is_mandatory: 1, status: 'not_started' as const },
      { id: 'snap-2', company_id: COMP_A, rfq_id: RFQ1, workflow_template_id: TMPL_A, workflow_template_step_id: 's2', stage_sequence: 2, stage_name: 'MFG', stage_slug: 'mfg', owning_department_id: 'dept-mfg', owning_role_id: null, assigned_user_id: null, duration_days: 1, is_parallel: 1, parallel_group: 1, is_mandatory: 1, status: 'not_started' as const },
    ];
    const proj = projectSnapshotToWorkflowSteps(stages);
    expect(proj.mapCurrentStepId('s2', 2)).toBe('snap-2');   // provenance
    expect(proj.mapCurrentStepId('snap-1', 1)).toBe('snap-1'); // already snapshot id
    expect(proj.mapCurrentStepId('deleted-step', 2)).toBe('snap-2'); // sequence fallback
    expect(proj.mapCurrentStepId(null, null)).toBeNull();
  });
});
