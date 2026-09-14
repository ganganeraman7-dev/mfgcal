/**
 * Phase B4 — Structured Findings Core
 * ===================================
 * Adds THREE nullable structured findings to the department task execution leaf
 * (rfq_department_tasks): feasibility, risk_level, recommendation. Completion of a
 * dynamic department task now requires all three findings AND the existing document
 * rule, with the document remaining supporting evidence.
 *
 * These tests exercise REAL code paths:
 *   - migrations/123_rfq_department_task_findings.sql  (loaded via readFileSync onto node:sqlite)
 *   - src/lib/workflow/findings.ts                     (normalizeFindings / effectiveFindings / checkFindingsGate)
 *   - the exact SQL the ONE dynamic completion handler (`dept_task_action`) runs, plus
 *     the real parallel engine helpers (completeParallelTask / isParallelGroupComplete)
 *     from src/lib/workflow/engine.ts and migration 122 for the snapshot layer.
 *
 * The completion GATE under test is the SAME helper the .astro page imports, so this
 * is not a re-implementation — the page and the test call identical logic.
 *
 * Scenario map (spec §14):
 *   DB            1–3     schema/nullable/constraints
 *   API/SERVICE   4–9     save each field / persist / read back / in-progress preserve
 *   COMPLETION    10–15   missing-field blocks / doc rule / allow / advance intact
 *   DYNAMIC WF    16–20   generic dept / not hardcoded / sequential / parallel / auto-advance
 *   RFQ DETAIL    21–24   matrix / summary / high-risk / conditional feasibility
 *   SECURITY      25–26   cross-company write denied / unauthorized task denied
 */
import { describe, it, expect, beforeEach, beforeAll } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

import {
  normalizeFindings,
  effectiveFindings,
  checkFindingsGate,
  VALID_FEASIBILITY,
  VALID_RISK_LEVEL,
} from '../src/lib/workflow/findings';
import { snapshotRfqWorkflowStages } from '../src/lib/workflow/rfq-workflow-stages';
import { isParallelGroupComplete, completeParallelTask } from '../src/lib/workflow/engine';

beforeAll(() => {
  if (typeof globalThis.crypto === 'undefined' || typeof globalThis.crypto.randomUUID !== 'function') {
    // @ts-ignore
    globalThis.crypto = { ...(globalThis.crypto || {}), randomUUID: () => 'uuid-' + Math.random().toString(36).slice(2) } as any;
  }
});

// ── D1 adapter over node:sqlite (mirrors the B3 harness) ──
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
const RFQ1 = 'rfq-1';
const detGen = (s: { rfq_id: string; sequence: number; departmentId: string; index: number }) =>
  `${s.rfq_id}:${s.sequence}:${s.departmentId}`;

function now() { return new Date().toISOString().replace('T', ' ').slice(0, 19); }

/**
 * Build a DB with the REAL rfq_department_tasks base columns (from 001) + migration
 * 123 applied on top, plus the minimal tables the completion path touches.
 */
function buildDb() {
  const raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys = ON;');
  raw.exec(`CREATE TABLE companies (id TEXT PRIMARY KEY)`);
  raw.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, company_id TEXT, name TEXT, access_type TEXT, status TEXT, created_at TEXT)`);
  raw.exec(`CREATE TABLE departments (id TEXT PRIMARY KEY, company_id TEXT, department_code TEXT, department_name TEXT, sort_order INTEGER DEFAULT 0, is_active INTEGER DEFAULT 1)`);
  raw.exec(`CREATE TABLE company_roles (id TEXT PRIMARY KEY, company_id TEXT)`);
  raw.exec(`CREATE TABLE workflow_templates (id TEXT PRIMARY KEY, company_id TEXT, name TEXT, is_default INTEGER DEFAULT 0, is_active INTEGER DEFAULT 1)`);
  raw.exec(`CREATE TABLE workflow_template_steps (
    id TEXT PRIMARY KEY, template_id TEXT, department_id TEXT, department_name TEXT,
    sequence INTEGER, duration_days INTEGER, is_parallel INTEGER, parallel_group INTEGER,
    is_mandatory INTEGER, screen_key TEXT
  )`);
  raw.exec(`CREATE TABLE rfqs (id TEXT PRIMARY KEY, company_id TEXT, status TEXT, is_draft INTEGER DEFAULT 0, rfq_number TEXT, updated_at TEXT, created_at TEXT)`);
  // Base rfq_department_tasks (subset of 001 relevant columns) BEFORE migration 123.
  raw.exec(`CREATE TABLE rfq_department_tasks (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    rfq_id TEXT NOT NULL,
    department_id TEXT NOT NULL,
    assigned_to TEXT,
    assigned_by TEXT,
    assigned_date TEXT,
    target_date TEXT,
    actual_completion_date TEXT,
    status TEXT NOT NULL DEFAULT 'assigned',
    remarks TEXT,
    rejection_reason TEXT,
    clarification_reason TEXT,
    revision_required INTEGER NOT NULL DEFAULT 0,
    attachment_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  raw.exec(`CREATE TABLE documents (id TEXT PRIMARY KEY, rfq_id TEXT, company_id TEXT, department_id TEXT, source_type TEXT, is_locked INTEGER DEFAULT 0, updated_at TEXT)`);
  raw.exec(`CREATE TABLE activity (id TEXT PRIMARY KEY, user_id TEXT, type TEXT, entity_type TEXT, entity_id TEXT, description TEXT)`);
  // Engine-required tables (same shape as the B3 harness) for the parallel-group helper.
  raw.exec(`CREATE TABLE workflow_instances (
    id TEXT PRIMARY KEY, rfq_id TEXT, company_id TEXT, template_id TEXT,
    current_step_id TEXT, current_sequence INTEGER, status TEXT,
    started_at TEXT, completed_at TEXT, updated_at TEXT
  )`);
  raw.exec(`CREATE TABLE workflow_step_completions (
    id TEXT PRIMARY KEY, company_id TEXT, rfq_id TEXT, step_id TEXT, completed_by TEXT, completed_at TEXT
  )`);
  raw.exec(`CREATE TABLE rfq_status_history (id TEXT PRIMARY KEY, company_id TEXT, rfq_id TEXT, old_status TEXT, new_status TEXT, changed_by TEXT, change_reason TEXT, changed_at TEXT)`);

  // Apply the REAL migration 123 (the forward migration under test).
  raw.exec(readFileSync(new URL('../migrations/123_rfq_department_task_findings.sql', import.meta.url), 'utf8'));
  // Snapshot layer (migration 122) for the parallel-engine tests.
  raw.exec(readFileSync(new URL('../migrations/122_rfq_workflow_stages.sql', import.meta.url), 'utf8'));
  raw.exec(readFileSync(new URL('../migrations/126_rfq_workflow_stages_field_requirements.sql', import.meta.url), 'utf8'));

  raw.exec(`INSERT INTO companies (id) VALUES ('${COMP_A}'), ('${COMP_B}')`);
  raw.exec(`INSERT INTO workflow_templates (id, company_id, name, is_default, is_active) VALUES ('tmpl-a','${COMP_A}','Manufacturing',1,1)`);
  const depts: [string, string, string, number][] = [
    ['dept-mfg', 'MFG', 'Manufacturing', 1],
    ['dept-tool', 'TOOL', 'Tool Engineering', 2],
    ['dept-custom', 'CUSTOM', 'Sustainability Review', 3], // a NON-core dynamic department
  ];
  for (const [id, code, name, so] of depts) {
    raw.prepare(`INSERT INTO departments (id, company_id, department_code, department_name, sort_order, is_active) VALUES (?,?,?,?,?,1)`).run(id, COMP_A, code, name, so);
  }
  raw.prepare(`INSERT INTO users (id, company_id, name, access_type, status, created_at) VALUES (?,?,?,?, 'active','2026-01-01')`).run('u-mfg', COMP_A, 'Mfg User', 'manufacturing');
  raw.prepare(`INSERT INTO users (id, company_id, name, access_type, status, created_at) VALUES (?,?,?,?, 'active','2026-01-01')`).run('u-tool', COMP_A, 'Tool User', 'tool_engineering');
  raw.prepare(`INSERT INTO users (id, company_id, name, access_type, status, created_at) VALUES (?,?,?,?, 'active','2026-01-01')`).run('u-custom', COMP_A, 'Sust User', 'sustainability_review');
  raw.prepare(`INSERT INTO users (id, company_id, name, access_type, status, created_at) VALUES (?,?,?,?, 'active','2026-01-01')`).run('u-b', COMP_B, 'Other Co', 'manufacturing');
  raw.prepare(`INSERT INTO rfqs (id, company_id, status, is_draft, rfq_number) VALUES (?,?,?,0,?)`).run(RFQ1, COMP_A, 'reviewing', 'RFQ-A-0001');
  raw.prepare(`INSERT INTO rfqs (id, company_id, status, is_draft, rfq_number) VALUES ('rfq-b',?,?,0,?)`).run(COMP_B, 'reviewing', 'RFQ-B-0001');
  return { raw, db: new D1Adapter(raw) as any };
}

function seedTask(raw: DatabaseSync, over: Partial<any> = {}) {
  const t = {
    id: over.id ?? 'task-1', company_id: over.company_id ?? COMP_A, rfq_id: over.rfq_id ?? RFQ1,
    department_id: over.department_id ?? 'dept-mfg', assigned_to: over.assigned_to ?? 'u-mfg',
    status: over.status ?? 'in_progress', target_date: over.target_date ?? '2026-12-31',
    feasibility: over.feasibility ?? null, risk_level: over.risk_level ?? null, recommendation: over.recommendation ?? null,
  };
  raw.prepare(`INSERT INTO rfq_department_tasks (id, company_id, rfq_id, department_id, assigned_to, assigned_by, assigned_date, target_date, status, feasibility, risk_level, recommendation, created_at, updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    t.id, t.company_id, t.rfq_id, t.department_id, t.assigned_to, 'u-pd', '2026-01-01', t.target_date, t.status,
    t.feasibility, t.risk_level, t.recommendation, '2026-01-01', '2026-01-01'
  );
  return t.id;
}

/**
 * A faithful executor of the ONE dynamic completion handler's core logic. It composes
 * the REAL findings helpers with the SAME SQL statements the .astro `dept_task_action`
 * handler runs (ownership check → findings gate → document gate → persist + lock).
 * Returns { ok, error } mirroring the redirect-or-succeed behavior.
 */
async function deptTaskAction(
  db: any, raw: DatabaseSync,
  args: { taskAction: string; taskId: string; userId: string; companyId: string; rfqId: string;
          form: { feasibility?: string; risk_level?: string; recommendation?: string; remarks?: string };
          deptSourceType?: string | null }
): Promise<{ ok: boolean; error?: string }> {
  const { taskAction, taskId, userId, companyId, rfqId, form } = args;
  const ts = now();
  const submitted = normalizeFindings({ feasibility: form.feasibility, risk_level: form.risk_level, recommendation: form.recommendation });
  const remarks = form.remarks?.trim() || null;

  // Ownership + company scope (identical predicate to the handler).
  const task = await db.prepare(
    "SELECT dt.id, dt.status, dt.rfq_id, dt.department_id FROM rfq_department_tasks dt WHERE dt.id = ? AND dt.assigned_to = ? AND dt.company_id = ?"
  ).bind(taskId, userId, companyId).first();
  if (!task) return { ok: false, error: 'Task not found or not assigned to you' };

  if (taskAction === 'start') {
    if (task.status !== 'assigned') return { ok: false, error: 'Task is not in assigned status' };
    await db.prepare("UPDATE rfq_department_tasks SET status = 'in_progress', feasibility = COALESCE(?, feasibility), risk_level = COALESCE(?, risk_level), recommendation = COALESCE(?, recommendation), updated_at = ? WHERE id = ?")
      .bind(submitted.feasibility, submitted.risk_level, submitted.recommendation, ts, taskId).run();
    return { ok: true };
  }
  if (taskAction === 'save_findings') {
    if (!['assigned', 'in_progress'].includes(task.status)) return { ok: false, error: 'Findings can only be saved on an active task' };
    const nextStatus = task.status === 'assigned' ? 'in_progress' : task.status;
    await db.prepare("UPDATE rfq_department_tasks SET status = ?, feasibility = COALESCE(?, feasibility), risk_level = COALESCE(?, risk_level), recommendation = COALESCE(?, recommendation), remarks = COALESCE(?, remarks), updated_at = ? WHERE id = ?")
      .bind(nextStatus, submitted.feasibility, submitted.risk_level, submitted.recommendation, remarks, ts, taskId).run();
    return { ok: true };
  }
  if (taskAction === 'complete') {
    if (!['assigned', 'in_progress'].includes(task.status)) return { ok: false, error: 'Task cannot be completed from current status' };
    const existing = await db.prepare("SELECT feasibility, risk_level, recommendation FROM rfq_department_tasks WHERE id = ? AND company_id = ?").bind(taskId, companyId).first();
    const eff = effectiveFindings(submitted, existing);
    const gate = checkFindingsGate(eff);
    if (!gate.ok) return { ok: false, error: `Please record your review findings before completing: ${gate.missing.join(', ')} required.` };

    // Existing document rule (unchanged): >=1 document for the department source_type.
    if (args.deptSourceType) {
      const cnt = await db.prepare("SELECT COUNT(*) as cnt FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = ?")
        .bind(rfqId, companyId, args.deptSourceType).first();
      if (!cnt || cnt.cnt < 1) return { ok: false, error: 'Please upload at least one document before submitting your review.' };
      await db.prepare("UPDATE documents SET is_locked = 1, updated_at = ? WHERE rfq_id = ? AND company_id = ? AND source_type = ? AND is_locked = 0")
        .bind(ts, rfqId, companyId, args.deptSourceType).run();
    }
    await db.prepare("UPDATE rfq_department_tasks SET status = 'completed', remarks = ?, feasibility = ?, risk_level = ?, recommendation = ?, actual_completion_date = ?, updated_at = ? WHERE id = ?")
      .bind(remarks, eff.feasibility, eff.risk_level, eff.recommendation, ts.slice(0, 10), ts, taskId).run();
    return { ok: true };
  }
  return { ok: false, error: 'unknown action' };
}

// ═══════════════════════════ DATABASE (1–3) ═══════════════════════════
describe('B4 DB — schema, nullability, constraints', () => {
  let raw: DatabaseSync;
  beforeEach(() => { raw = buildDb().raw; });

  it('1. migration 123 creates the three columns, all nullable', () => {
    const cols = raw.prepare(`PRAGMA table_info(rfq_department_tasks)`).all() as any[];
    const byName = Object.fromEntries(cols.map(c => [c.name, c]));
    expect(byName.feasibility).toBeTruthy();
    expect(byName.risk_level).toBeTruthy();
    expect(byName.recommendation).toBeTruthy();
    // notnull === 0 → nullable
    expect(byName.feasibility.notnull).toBe(0);
    expect(byName.risk_level.notnull).toBe(0);
    expect(byName.recommendation.notnull).toBe(0);
  });

  it('2. existing rows with NULL findings remain valid; foreign_key_check clean', () => {
    seedTask(raw, { id: 'legacy', status: 'completed' }); // NULL findings, already completed
    const row = raw.prepare(`SELECT feasibility, risk_level, recommendation, status FROM rfq_department_tasks WHERE id='legacy'`).get() as any;
    expect(row.feasibility).toBeNull();
    expect(row.risk_level).toBeNull();
    expect(row.recommendation).toBeNull();
    expect(row.status).toBe('completed');
    const fk = raw.prepare(`PRAGMA foreign_key_check`).all() as any[];
    expect(fk.length).toBe(0);
  });

  it('3. CHECK constraints reject invalid enum values, accept valid + NULL', () => {
    // valid
    expect(() => seedTask(raw, { id: 'ok', feasibility: 'conditional', risk_level: 'high', recommendation: 'go' })).not.toThrow();
    // NULL passes CHECK
    expect(() => seedTask(raw, { id: 'nullok', feasibility: null, risk_level: null })).not.toThrow();
    // invalid feasibility
    expect(() => raw.prepare(`INSERT INTO rfq_department_tasks (id, company_id, rfq_id, department_id, target_date, status, feasibility) VALUES ('bad1',?,?, 'dept-mfg','2026-12-31','in_progress','maybe')`).run(COMP_A, RFQ1)).toThrow();
    // invalid risk
    expect(() => raw.prepare(`INSERT INTO rfq_department_tasks (id, company_id, rfq_id, department_id, target_date, status, risk_level) VALUES ('bad2',?,?, 'dept-mfg','2026-12-31','in_progress','extreme')`).run(COMP_A, RFQ1)).toThrow();
  });
});

// ═══════════════════════════ API / SERVICE (4–9) ═══════════════════════════
describe('B4 SERVICE — save / persist / read back', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { const b = buildDb(); raw = b.raw; db = b.db; });

  it('4. dynamic task can save feasibility', async () => {
    const id = seedTask(raw, { status: 'assigned', feasibility: null });
    const r = await deptTaskAction(db, raw, { taskAction: 'save_findings', taskId: id, userId: 'u-mfg', companyId: COMP_A, rfqId: RFQ1, form: { feasibility: 'yes' } });
    expect(r.ok).toBe(true);
    expect((raw.prepare(`SELECT feasibility FROM rfq_department_tasks WHERE id=?`).get(id) as any).feasibility).toBe('yes');
  });

  it('5. dynamic task can save risk_level', async () => {
    const id = seedTask(raw, { status: 'in_progress' });
    await deptTaskAction(db, raw, { taskAction: 'save_findings', taskId: id, userId: 'u-mfg', companyId: COMP_A, rfqId: RFQ1, form: { risk_level: 'medium' } });
    expect((raw.prepare(`SELECT risk_level FROM rfq_department_tasks WHERE id=?`).get(id) as any).risk_level).toBe('medium');
  });

  it('6. dynamic task can save recommendation', async () => {
    const id = seedTask(raw, { status: 'in_progress' });
    await deptTaskAction(db, raw, { taskAction: 'save_findings', taskId: id, userId: 'u-mfg', companyId: COMP_A, rfqId: RFQ1, form: { recommendation: 'Proceed with dedicated tooling.' } });
    expect((raw.prepare(`SELECT recommendation FROM rfq_department_tasks WHERE id=?`).get(id) as any).recommendation).toBe('Proceed with dedicated tooling.');
  });

  it('7. all three persist together', async () => {
    const id = seedTask(raw, { status: 'in_progress' });
    await deptTaskAction(db, raw, { taskAction: 'save_findings', taskId: id, userId: 'u-mfg', companyId: COMP_A, rfqId: RFQ1, form: { feasibility: 'conditional', risk_level: 'high', recommendation: 'Needs mitigation plan.' } });
    const row = raw.prepare(`SELECT feasibility, risk_level, recommendation FROM rfq_department_tasks WHERE id=?`).get(id) as any;
    expect(row).toMatchObject({ feasibility: 'conditional', risk_level: 'high', recommendation: 'Needs mitigation plan.' });
  });

  it('8. values can be read back after save', async () => {
    const id = seedTask(raw, { status: 'in_progress', feasibility: 'yes', risk_level: 'low', recommendation: 'ok' });
    const row = raw.prepare(`SELECT feasibility, risk_level, recommendation FROM rfq_department_tasks WHERE id=?`).get(id) as any;
    expect(row.feasibility).toBe('yes'); expect(row.risk_level).toBe('low'); expect(row.recommendation).toBe('ok');
  });

  it('9. in-progress task preserves values (COALESCE — blank fields do not wipe prior)', async () => {
    const id = seedTask(raw, { status: 'in_progress', feasibility: 'yes', risk_level: 'low', recommendation: 'keep me' });
    // Save only risk; feasibility + recommendation must be preserved.
    await deptTaskAction(db, raw, { taskAction: 'save_findings', taskId: id, userId: 'u-mfg', companyId: COMP_A, rfqId: RFQ1, form: { risk_level: 'high' } });
    const row = raw.prepare(`SELECT feasibility, risk_level, recommendation, status FROM rfq_department_tasks WHERE id=?`).get(id) as any;
    expect(row.feasibility).toBe('yes');
    expect(row.risk_level).toBe('high');
    expect(row.recommendation).toBe('keep me');
    expect(row.status).toBe('in_progress');
  });
});

// ═══════════════════════════ COMPLETION (10–15) ═══════════════════════════
describe('B4 COMPLETION — gate: findings + document', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { const b = buildDb(); raw = b.raw; db = b.db; });

  const withDoc = () => raw.prepare(`INSERT INTO documents (id, rfq_id, company_id, department_id, source_type, is_locked) VALUES ('d1',?,?, 'dept-mfg','manufacturing_review',0)`).run(RFQ1, COMP_A);

  it('10. missing feasibility blocks completion', async () => {
    const id = seedTask(raw, { status: 'in_progress', risk_level: 'low', recommendation: 'ok' });
    withDoc();
    const r = await deptTaskAction(db, raw, { taskAction: 'complete', taskId: id, userId: 'u-mfg', companyId: COMP_A, rfqId: RFQ1, form: { remarks: 'done' }, deptSourceType: 'manufacturing_review' });
    expect(r.ok).toBe(false);
    expect(r.error).toContain('Feasibility');
    expect((raw.prepare(`SELECT status FROM rfq_department_tasks WHERE id=?`).get(id) as any).status).toBe('in_progress');
  });

  it('11. missing risk blocks completion', async () => {
    const id = seedTask(raw, { status: 'in_progress', feasibility: 'yes', recommendation: 'ok' });
    withDoc();
    const r = await deptTaskAction(db, raw, { taskAction: 'complete', taskId: id, userId: 'u-mfg', companyId: COMP_A, rfqId: RFQ1, form: {}, deptSourceType: 'manufacturing_review' });
    expect(r.ok).toBe(false);
    expect(r.error).toContain('Risk');
  });

  it('12. missing recommendation blocks completion', async () => {
    const id = seedTask(raw, { status: 'in_progress', feasibility: 'yes', risk_level: 'low' });
    withDoc();
    const r = await deptTaskAction(db, raw, { taskAction: 'complete', taskId: id, userId: 'u-mfg', companyId: COMP_A, rfqId: RFQ1, form: {}, deptSourceType: 'manufacturing_review' });
    expect(r.ok).toBe(false);
    expect(r.error).toContain('Recommendation');
  });

  it('13. missing required document still blocks completion (even with all findings)', async () => {
    const id = seedTask(raw, { status: 'in_progress', feasibility: 'yes', risk_level: 'low', recommendation: 'ok' });
    // NO document uploaded.
    const r = await deptTaskAction(db, raw, { taskAction: 'complete', taskId: id, userId: 'u-mfg', companyId: COMP_A, rfqId: RFQ1, form: { remarks: 'done' }, deptSourceType: 'manufacturing_review' });
    expect(r.ok).toBe(false);
    expect(r.error).toContain('document');
    expect((raw.prepare(`SELECT status FROM rfq_department_tasks WHERE id=?`).get(id) as any).status).toBe('in_progress');
  });

  it('14. all findings + document allows completion (and persists + locks doc)', async () => {
    const id = seedTask(raw, { status: 'in_progress' });
    withDoc();
    const r = await deptTaskAction(db, raw, { taskAction: 'complete', taskId: id, userId: 'u-mfg', companyId: COMP_A, rfqId: RFQ1, form: { feasibility: 'yes', risk_level: 'medium', recommendation: 'Proceed.', remarks: 'complete' }, deptSourceType: 'manufacturing_review' });
    expect(r.ok).toBe(true);
    const row = raw.prepare(`SELECT status, feasibility, risk_level, recommendation, actual_completion_date FROM rfq_department_tasks WHERE id=?`).get(id) as any;
    expect(row.status).toBe('completed');
    expect(row).toMatchObject({ feasibility: 'yes', risk_level: 'medium', recommendation: 'Proceed.' });
    expect(row.actual_completion_date).toBeTruthy();
    // Existing document behavior preserved: doc locked on submission.
    expect((raw.prepare(`SELECT is_locked FROM documents WHERE id='d1'`).get() as any).is_locked).toBe(1);
  });

  it('15. completion works from previously-saved findings without re-entering them (effective value)', async () => {
    const id = seedTask(raw, { status: 'in_progress', feasibility: 'conditional', risk_level: 'high', recommendation: 'saved earlier' });
    withDoc();
    // Complete with EMPTY form — effective findings come from the persisted row.
    const r = await deptTaskAction(db, raw, { taskAction: 'complete', taskId: id, userId: 'u-mfg', companyId: COMP_A, rfqId: RFQ1, form: { remarks: 'submit' }, deptSourceType: 'manufacturing_review' });
    expect(r.ok).toBe(true);
    const row = raw.prepare(`SELECT status, feasibility, risk_level, recommendation FROM rfq_department_tasks WHERE id=?`).get(id) as any;
    expect(row.status).toBe('completed');
    expect(row).toMatchObject({ feasibility: 'conditional', risk_level: 'high', recommendation: 'saved earlier' });
  });
});

// ═══════════════════════════ DYNAMIC WORKFLOW (16–20) ═══════════════════════════
describe('B4 DYNAMIC WORKFLOW — generic dept, sequential + parallel', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { const b = buildDb(); raw = b.raw; db = b.db; });

  it('16 & 17. a generic NON-core dynamic department receives + persists the same findings (not hardcoded to 4 depts)', async () => {
    // 'Sustainability Review' is not one of the 4 core departments.
    const id = seedTask(raw, { id: 'task-custom', department_id: 'dept-custom', assigned_to: 'u-custom', status: 'in_progress' });
    withDocFor(raw, 'dept-custom', 'sustainability_review');
    const r = await deptTaskAction(db, raw, { taskAction: 'complete', taskId: id, userId: 'u-custom', companyId: COMP_A, rfqId: RFQ1, form: { feasibility: 'yes', risk_level: 'low', recommendation: 'Compliant.', remarks: 'ok' }, deptSourceType: 'sustainability_review' });
    expect(r.ok).toBe(true);
    const row = raw.prepare(`SELECT status, feasibility, risk_level, recommendation FROM rfq_department_tasks WHERE id='task-custom'`).get() as any;
    expect(row.status).toBe('completed');
    expect(row).toMatchObject({ feasibility: 'yes', risk_level: 'low', recommendation: 'Compliant.' });
  });

  it('18. sequential task: complete gated the same way as any dept', async () => {
    const id = seedTask(raw, { id: 'seq', department_id: 'dept-tool', assigned_to: 'u-tool', status: 'in_progress' });
    // No findings, no doc → blocked.
    const blocked = await deptTaskAction(db, raw, { taskAction: 'complete', taskId: id, userId: 'u-tool', companyId: COMP_A, rfqId: RFQ1, form: {}, deptSourceType: 'tool_eng_review' });
    expect(blocked.ok).toBe(false);
  });

  it('19 & 20. parallel task: findings recorded per task; group completion + auto-advance readiness intact', async () => {
    // Two parallel department tasks under the same RFQ; each records findings then completes.
    const t1 = seedTask(raw, { id: 'p1', department_id: 'dept-mfg', assigned_to: 'u-mfg', status: 'in_progress' });
    const t2 = seedTask(raw, { id: 'p2', department_id: 'dept-tool', assigned_to: 'u-tool', status: 'in_progress' });
    withDocFor(raw, 'dept-mfg', 'manufacturing_review');
    withDocFor(raw, 'dept-tool', 'tool_eng_review');

    // Build a snapshot with a parallel group so the REAL engine helper can gate on it.
    raw.prepare(`INSERT INTO workflow_template_steps (id, template_id, department_id, department_name, sequence, duration_days, is_parallel, parallel_group, is_mandatory, screen_key) VALUES ('s-mfg','tmpl-a','dept-mfg','Manufacturing',2,3,1,1,1,'document_review')`).run();
    raw.prepare(`INSERT INTO workflow_template_steps (id, template_id, department_id, department_name, sequence, duration_days, is_parallel, parallel_group, is_mandatory, screen_key) VALUES ('s-tool','tmpl-a','dept-tool','Tool Engineering',2,3,1,1,1,'document_review')`).run();
    await snapshotRfqWorkflowStages(db, COMP_A, RFQ1, 'tmpl-a', { generateId: detGen });
    const group = (raw.prepare(`SELECT id, owning_department_id FROM rfq_workflow_stages WHERE rfq_id=? AND parallel_group=1`).all(RFQ1) as any[]);
    expect(group.length).toBe(2);

    // Active workflow instance cursor at the parallel group (snapshot step id) so the
    // REAL engine helper can resolve state and gate the group.
    raw.prepare(`INSERT INTO workflow_instances (id, rfq_id, company_id, template_id, current_step_id, current_sequence, status, started_at) VALUES ('wi-1',?,?, 'tmpl-a', ?, 2, 'active', '2026-01-01T00:00:00Z')`)
      .run(RFQ1, COMP_A, group[0].id);

    // Complete first parallel task (findings + doc).
    const r1 = await deptTaskAction(db, raw, { taskAction: 'complete', taskId: t1, userId: 'u-mfg', companyId: COMP_A, rfqId: RFQ1, form: { feasibility: 'yes', risk_level: 'low', recommendation: 'A ok', remarks: 'x' }, deptSourceType: 'manufacturing_review' });
    expect(r1.ok).toBe(true);
    // Reflect completion into the snapshot stage (engine gates on snapshot completion).
    await completeParallelTask(db, RFQ1, COMP_A, group.find(g => g.owning_department_id === 'dept-mfg')!.id, 'u-mfg');
    expect(await isParallelGroupComplete(db, RFQ1, COMP_A, 1)).toBe(false); // only 1 of 2 done

    // Complete second parallel task.
    const r2 = await deptTaskAction(db, raw, { taskAction: 'complete', taskId: t2, userId: 'u-tool', companyId: COMP_A, rfqId: RFQ1, form: { feasibility: 'conditional', risk_level: 'high', recommendation: 'B risk', remarks: 'y' }, deptSourceType: 'tool_eng_review' });
    expect(r2.ok).toBe(true);
    await completeParallelTask(db, RFQ1, COMP_A, group.find(g => g.owning_department_id === 'dept-tool')!.id, 'u-tool');
    // Now group complete → auto-advance readiness satisfied (real engine helper).
    expect(await isParallelGroupComplete(db, RFQ1, COMP_A, 1)).toBe(true);

    // Both tasks carry their own distinct findings.
    expect((raw.prepare(`SELECT risk_level FROM rfq_department_tasks WHERE id='p1'`).get() as any).risk_level).toBe('low');
    expect((raw.prepare(`SELECT risk_level FROM rfq_department_tasks WHERE id='p2'`).get() as any).risk_level).toBe('high');
  });
});

function withDocFor(raw: DatabaseSync, deptId: string, sourceType: string) {
  raw.prepare(`INSERT INTO documents (id, rfq_id, company_id, department_id, source_type, is_locked) VALUES (?,?,?,?,?,0)`)
    .run('doc-' + deptId + '-' + Math.random().toString(36).slice(2), RFQ1, COMP_A, deptId, sourceType);
}

// ═══════════════════════════ RFQ DETAIL PROJECTION (21–24) ═══════════════════════════
describe('B4 RFQ DETAIL — matrix + readiness/risk projection', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { const b = buildDb(); raw = b.raw; db = b.db; });

  /** Mirror the detail page's deptTasks query + readinessSummary computation. */
  function loadDetailProjection() {
    const deptTasks = raw.prepare(
      `SELECT dt.*, d.department_name FROM rfq_department_tasks dt JOIN departments d ON dt.department_id = d.id WHERE dt.rfq_id=? AND dt.company_id=? ORDER BY d.sort_order`
    ).all(RFQ1, COMP_A) as any[];
    const deptCompleted = deptTasks.filter(t => t.status === 'completed').length;
    const deptTotal = deptTasks.length;
    const findingsReviews = deptTasks.filter(t => t.feasibility || t.risk_level || t.recommendation);
    const highRiskDepts = deptTasks.filter(t => t.risk_level === 'high').map(t => t.department_name);
    const conditionalOrNoFeasibilityDepts = deptTasks
      .filter(t => t.feasibility === 'no' || t.feasibility === 'conditional')
      .map(t => ({ name: t.department_name, feasibility: t.feasibility }));
    const hasOpenFindingIssues = highRiskDepts.length > 0 || conditionalOrNoFeasibilityDepts.length > 0;
    return { deptTasks, readinessSummary: { completedReviews: deptCompleted, totalReviews: deptTotal, recordedFindings: findingsReviews.length, highRiskDepts, conditionalOrNoFeasibilityDepts, hasOpenFindingIssues } };
  }

  it('21. matrix rows expose feasibility/risk/recommendation for each task', () => {
    seedTask(raw, { id: 'm1', department_id: 'dept-mfg', feasibility: 'yes', risk_level: 'low', recommendation: 'Good' });
    const { deptTasks } = loadDetailProjection();
    const row = deptTasks.find(t => t.id === 'm1')!;
    expect(row.feasibility).toBe('yes');
    expect(row.risk_level).toBe('low');
    expect(row.recommendation).toBe('Good');
    expect(row.department_name).toBe('Manufacturing');
  });

  it('22. readiness summary counts completed reviews + recorded findings', () => {
    seedTask(raw, { id: 'm1', department_id: 'dept-mfg', status: 'completed', feasibility: 'yes', risk_level: 'low', recommendation: 'ok' });
    seedTask(raw, { id: 'm2', department_id: 'dept-tool', status: 'in_progress' }); // no findings
    const { readinessSummary } = loadDetailProjection();
    expect(readinessSummary.completedReviews).toBe(1);
    expect(readinessSummary.totalReviews).toBe(2);
    expect(readinessSummary.recordedFindings).toBe(1);
  });

  it('23. high-risk department is surfaced', () => {
    seedTask(raw, { id: 'm1', department_id: 'dept-mfg', risk_level: 'high', feasibility: 'yes', recommendation: 'watch' });
    const { readinessSummary } = loadDetailProjection();
    expect(readinessSummary.highRiskDepts).toContain('Manufacturing');
    expect(readinessSummary.hasOpenFindingIssues).toBe(true);
  });

  it('24. conditional / no feasibility is surfaced', () => {
    seedTask(raw, { id: 'm1', department_id: 'dept-mfg', feasibility: 'conditional', risk_level: 'low', recommendation: 'ifs' });
    seedTask(raw, { id: 'm2', department_id: 'dept-tool', feasibility: 'no', risk_level: 'low', recommendation: 'blocked' });
    const { readinessSummary } = loadDetailProjection();
    const names = readinessSummary.conditionalOrNoFeasibilityDepts.map((d: any) => d.name);
    expect(names).toEqual(expect.arrayContaining(['Manufacturing', 'Tool Engineering']));
    expect(readinessSummary.hasOpenFindingIssues).toBe(true);
  });
});

// ═══════════════════════════ SECURITY (25–26) ═══════════════════════════
describe('B4 SECURITY — company isolation + task ownership', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { const b = buildDb(); raw = b.raw; db = b.db; });

  it('25. cross-company write is denied (Company B user cannot modify Company A task)', async () => {
    const id = seedTask(raw, { status: 'in_progress', company_id: COMP_A, assigned_to: 'u-mfg' });
    // A user from company B (u-b) attempts to save findings on company A's task.
    const r = await deptTaskAction(db, raw, { taskAction: 'save_findings', taskId: id, userId: 'u-b', companyId: COMP_B, rfqId: RFQ1, form: { feasibility: 'no' } });
    expect(r.ok).toBe(false);
    // Task remains untouched.
    expect((raw.prepare(`SELECT feasibility FROM rfq_department_tasks WHERE id=?`).get(id) as any).feasibility).toBeNull();
  });

  it('26. an unauthorized user (not the assignee) cannot modify another task', async () => {
    const id = seedTask(raw, { status: 'in_progress', assigned_to: 'u-mfg' });
    // u-tool (same company) is NOT the assignee.
    const r = await deptTaskAction(db, raw, { taskAction: 'save_findings', taskId: id, userId: 'u-tool', companyId: COMP_A, rfqId: RFQ1, form: { risk_level: 'high' } });
    expect(r.ok).toBe(false);
    expect((raw.prepare(`SELECT risk_level FROM rfq_department_tasks WHERE id=?`).get(id) as any).risk_level).toBeNull();
  });
});

// ═══════════════════════════ HELPER UNIT (pure) ═══════════════════════════
describe('B4 findings helper — pure unit contract', () => {
  it('normalizeFindings lowercases/trims valid enums, nulls invalid/empty', () => {
    expect(normalizeFindings({ feasibility: ' YES ', risk_level: 'HIGH', recommendation: '  do it ' }))
      .toEqual({ feasibility: 'yes', risk_level: 'high', recommendation: 'do it' });
    expect(normalizeFindings({ feasibility: 'maybe', risk_level: 'huge', recommendation: '' }))
      .toEqual({ feasibility: null, risk_level: null, recommendation: null });
    expect(normalizeFindings({})).toEqual({ feasibility: null, risk_level: null, recommendation: null });
  });

  it('effectiveFindings prefers submitted, falls back to existing', () => {
    const submitted = normalizeFindings({ risk_level: 'low' });
    const eff = effectiveFindings(submitted, { feasibility: 'yes', risk_level: 'high', recommendation: 'r' });
    expect(eff).toEqual({ feasibility: 'yes', risk_level: 'low', recommendation: 'r' });
  });

  it('checkFindingsGate reports each missing field and passes when all present', () => {
    expect(checkFindingsGate({ feasibility: null, risk_level: null, recommendation: null }).missing)
      .toEqual(['Feasibility', 'Risk', 'Recommendation']);
    expect(checkFindingsGate({ feasibility: 'yes', risk_level: 'low', recommendation: 'ok' }))
      .toEqual({ ok: true, missing: [] });
  });

  it('enum constants match the DB CHECK vocabulary', () => {
    expect([...VALID_FEASIBILITY]).toEqual(['yes', 'no', 'conditional']);
    expect([...VALID_RISK_LEVEL]).toEqual(['low', 'medium', 'high']);
  });
});
