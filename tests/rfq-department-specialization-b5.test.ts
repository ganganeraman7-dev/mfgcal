/**
 * Phase B5 — Department Specialization + Management Roll-up
 * ========================================================
 * Exercises REAL code paths:
 *   - migrations 123 (core findings) + 124 (specialized) + 125 (step config) + 126 (snapshot config)
 *   - src/lib/workflow/findings.ts  : normalizeSpecializedFindings, parseRequiredFields,
 *                                     serializeRequiredFields, checkCompletionGate, computeQuoteReady
 *   - src/lib/workflow/rfq-workflow-stages.ts : buildRfqWorkflowStages / persistRfqWorkflowStages /
 *                                     getRfqWorkflowStages (freeze + edit-immunity of required_fields)
 *   - the exact SQL + real checkCompletionGate the ONE dynamic completion handler runs.
 *
 * The completion GATE + config parsing under test are the SAME helpers the .astro
 * page and the snapshot builder import — not a re-implementation.
 *
 * Scenario map (spec §15):
 *   SCHEMA        1–4    specialized fields exist / nullable / valid / invalid
 *   CONFIG        5–9    core config / tooling / lead-time / sourcing / unsupported rejected
 *   DYNAMIC UI    10–14  tooling/material/sourcing/quality resolution, no hardcoding
 *   COMPLETION    15–17  missing configured blocks / configured+doc allows / B4 default
 *   SNAPSHOT      18–21  freeze / edit-immune / new gets new / delete-safe
 *   MANAGEMENT    22–27  ready / incomplete / feasibility=no / missing finding / risk surfaced / reasons
 *   SECURITY      28–29  cross-company / unauthorized
 */
import { describe, it, expect, beforeEach, beforeAll } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

import {
  normalizeSpecializedFindings,
  parseRequiredFields,
  serializeRequiredFields,
  checkCompletionGate,
  computeQuoteReady,
  normalizeFindings,
  effectiveFindings,
} from '../src/lib/workflow/findings';
import {
  buildRfqWorkflowStages,
  persistRfqWorkflowStages,
  getRfqWorkflowStages,
} from '../src/lib/workflow/rfq-workflow-stages';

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
const RFQ1 = 'rfq-1', RFQ2 = 'rfq-2';
const TMPL_A = 'tmpl-a';
const detGen = (s: { rfq_id: string; sequence: number; departmentId: string; index: number }) =>
  `${s.rfq_id}:${s.sequence}:${s.departmentId}`;
function now() { return new Date().toISOString().replace('T', ' ').slice(0, 19); }

function buildDb() {
  const raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys = ON;');
  raw.exec(`CREATE TABLE companies (id TEXT PRIMARY KEY)`);
  raw.exec(`CREATE TABLE rfqs (id TEXT PRIMARY KEY, company_id TEXT, status TEXT)`);
  raw.exec(`CREATE TABLE departments (id TEXT PRIMARY KEY, company_id TEXT, department_code TEXT, department_name TEXT, sort_order INTEGER DEFAULT 0, is_active INTEGER DEFAULT 1)`);
  raw.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, company_id TEXT, name TEXT, access_type TEXT, status TEXT, created_at TEXT)`);
  raw.exec(`CREATE TABLE company_roles (id TEXT PRIMARY KEY, company_id TEXT)`);
  raw.exec(`CREATE TABLE workflow_templates (id TEXT PRIMARY KEY, company_id TEXT, name TEXT, is_default INTEGER DEFAULT 0, is_active INTEGER DEFAULT 1)`);
  raw.exec(`CREATE TABLE workflow_template_steps (
    id TEXT PRIMARY KEY, template_id TEXT, department_id TEXT, department_name TEXT,
    sequence INTEGER, duration_days INTEGER, is_parallel INTEGER, parallel_group INTEGER,
    is_mandatory INTEGER, screen_key TEXT
  )`);
  // Base rfq_department_tasks BEFORE the finding migrations.
  raw.exec(`CREATE TABLE rfq_department_tasks (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL, rfq_id TEXT NOT NULL, department_id TEXT NOT NULL,
    assigned_to TEXT, assigned_by TEXT, assigned_date TEXT, target_date TEXT, actual_completion_date TEXT,
    status TEXT NOT NULL DEFAULT 'assigned', remarks TEXT, rejection_reason TEXT, clarification_reason TEXT,
    revision_required INTEGER NOT NULL DEFAULT 0, attachment_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  raw.exec(`CREATE TABLE documents (id TEXT PRIMARY KEY, rfq_id TEXT, company_id TEXT, department_id TEXT, source_type TEXT, is_locked INTEGER DEFAULT 0, updated_at TEXT)`);

  // Apply migrations under test (in order).
  raw.exec(readFileSync(new URL('../migrations/122_rfq_workflow_stages.sql', import.meta.url), 'utf8'));
  raw.exec(readFileSync(new URL('../migrations/123_rfq_department_task_findings.sql', import.meta.url), 'utf8'));
  raw.exec(readFileSync(new URL('../migrations/124_rfq_department_task_specialized_findings.sql', import.meta.url), 'utf8'));
  raw.exec(readFileSync(new URL('../migrations/125_workflow_step_field_requirements.sql', import.meta.url), 'utf8'));
  raw.exec(readFileSync(new URL('../migrations/126_rfq_workflow_stages_field_requirements.sql', import.meta.url), 'utf8'));

  raw.exec(`INSERT INTO companies (id) VALUES ('${COMP_A}'), ('${COMP_B}')`);
  raw.exec(`INSERT INTO workflow_templates (id, company_id, name, is_default, is_active) VALUES ('${TMPL_A}','${COMP_A}','Manufacturing',1,1)`);
  const depts: [string, string, string][] = [
    ['dept-pd', 'PD', 'Product Development'],
    ['dept-tool', 'TOOL', 'Tool Engineering'],
    ['dept-mat', 'MAT', 'Material'],
    ['dept-src', 'SRC', 'Sourcing'],
    ['dept-qa', 'QA', 'Quality'],
  ];
  for (const [id, code, name] of depts) {
    raw.prepare(`INSERT INTO departments (id, company_id, department_code, department_name, is_active) VALUES (?,?,?,?,1)`).run(id, COMP_A, code, name);
  }
  raw.prepare(`INSERT INTO users (id, company_id, name, access_type, status, created_at) VALUES ('u-tool',?,?,?, 'active','2026-01-01')`).run(COMP_A, 'Tool User', 'tool_engineering');
  raw.prepare(`INSERT INTO users (id, company_id, name, access_type, status, created_at) VALUES ('u-qa',?,?,?, 'active','2026-01-01')`).run(COMP_A, 'QA User', 'quality');
  raw.prepare(`INSERT INTO users (id, company_id, name, access_type, status, created_at) VALUES ('u-b',?,?,?, 'active','2026-01-01')`).run(COMP_B, 'Other', 'manufacturing');
  raw.prepare(`INSERT INTO rfqs (id, company_id, status) VALUES (?,?, 'reviewing')`).run(RFQ1, COMP_A);
  raw.prepare(`INSERT INTO rfqs (id, company_id, status) VALUES (?,?, 'reviewing')`).run(RFQ2, COMP_A);
  raw.prepare(`INSERT INTO rfqs (id, company_id, status) VALUES ('rfq-b',?, 'reviewing')`).run(COMP_B);
  return { raw, db: new D1Adapter(raw) as any };
}

/** Insert a template step with optional B5 config. */
function insertStep(raw: DatabaseSync, over: any) {
  raw.prepare(
    `INSERT INTO workflow_template_steps (id, template_id, department_id, department_name, sequence, duration_days, is_parallel, parallel_group, is_mandatory, screen_key, required_fields, require_document)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`
  ).run(
    over.id, TMPL_A, over.department_id, over.department_name, over.sequence ?? 1,
    over.duration_days ?? 1, over.is_parallel ?? 0, over.parallel_group ?? null,
    over.is_mandatory ?? 1, over.screen_key ?? 'document_review',
    over.required_fields ?? null, over.require_document ?? 1
  );
}

/** Read live template steps as TemplateStep[] (SELECT * picks up B5 cols). */
function liveSteps(raw: DatabaseSync): any[] {
  return raw.prepare(`SELECT * FROM workflow_template_steps WHERE template_id=? ORDER BY sequence`).all(TMPL_A) as any[];
}

async function snapshot(db: any, raw: DatabaseSync, rfqId: string) {
  const steps = liveSteps(raw);
  const stages = buildRfqWorkflowStages(
    { id: TMPL_A, company_id: COMP_A, steps: steps as any },
    { id: rfqId, company_id: COMP_A },
    { generateId: detGen }
  );
  await persistRfqWorkflowStages(db, stages);
}

function seedTask(raw: DatabaseSync, over: any = {}) {
  const t = {
    id: over.id ?? 'task-1', company_id: over.company_id ?? COMP_A, rfq_id: over.rfq_id ?? RFQ1,
    department_id: over.department_id ?? 'dept-tool', assigned_to: over.assigned_to ?? 'u-tool',
    status: over.status ?? 'in_progress',
    feasibility: over.feasibility ?? null, risk_level: over.risk_level ?? null, recommendation: over.recommendation ?? null,
    tooling_required: over.tooling_required ?? null, lead_time_risk: over.lead_time_risk ?? null, sourcing_cost_risk: over.sourcing_cost_risk ?? null,
  };
  raw.prepare(`INSERT INTO rfq_department_tasks (id, company_id, rfq_id, department_id, assigned_to, assigned_by, assigned_date, target_date, status, feasibility, risk_level, recommendation, tooling_required, lead_time_risk, sourcing_cost_risk, created_at, updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    t.id, t.company_id, t.rfq_id, t.department_id, t.assigned_to, 'u-pd', '2026-01-01', '2026-12-31', t.status,
    t.feasibility, t.risk_level, t.recommendation, t.tooling_required, t.lead_time_risk, t.sourcing_cost_risk, '2026-01-01', '2026-01-01'
  );
  return t.id;
}

/** Faithful executor of the dept_task_action complete path using the REAL config-driven gate. */
async function completeTask(
  db: any, raw: DatabaseSync,
  args: { taskId: string; userId: string; companyId: string; rfqId: string; departmentId: string;
          form: any; deptSourceType?: string | null }
): Promise<{ ok: boolean; error?: string }> {
  const { taskId, userId, companyId, rfqId, departmentId, form } = args;
  const ts = now();
  const submitted = normalizeFindings({ feasibility: form.feasibility, risk_level: form.risk_level, recommendation: form.recommendation });
  const spec = normalizeSpecializedFindings({ tooling_required: form.tooling_required, lead_time_risk: form.lead_time_risk, sourcing_cost_risk: form.sourcing_cost_risk });

  // Ownership + company scope (identical predicate to the handler).
  const task = await db.prepare(
    "SELECT dt.id, dt.status FROM rfq_department_tasks dt WHERE dt.id=? AND dt.assigned_to=? AND dt.company_id=?"
  ).bind(taskId, userId, companyId).first();
  if (!task) return { ok: false, error: 'Task not found or not assigned to you' };
  if (!['assigned', 'in_progress'].includes(task.status)) return { ok: false, error: 'bad status' };

  const existing = await db.prepare("SELECT feasibility, risk_level, recommendation, tooling_required, lead_time_risk, sourcing_cost_risk FROM rfq_department_tasks WHERE id=? AND company_id=?").bind(taskId, companyId).first();
  const eff = effectiveFindings(submitted, existing);
  const effTooling = spec.tooling_required ?? existing?.tooling_required ?? null;
  const effLead = spec.lead_time_risk ?? existing?.lead_time_risk ?? null;
  const effSrc = spec.sourcing_cost_risk ?? existing?.sourcing_cost_risk ?? null;

  // Resolve FROZEN snapshot config (B3 immutability boundary).
  let requiredFields: string | null = null;
  let requireDoc = 1;
  const cfg = await db.prepare("SELECT required_fields, require_document FROM rfq_workflow_stages WHERE company_id=? AND rfq_id=? AND owning_department_id=? ORDER BY stage_sequence LIMIT 1").bind(companyId, rfqId, departmentId).first();
  if (cfg) { requiredFields = cfg.required_fields ?? null; requireDoc = (cfg.require_document ?? 1) === 0 ? 0 : 1; }

  const gate = checkCompletionGate(requiredFields, {
    feasibility: eff.feasibility, risk_level: eff.risk_level, recommendation: eff.recommendation,
    tooling_required: effTooling as any, lead_time_risk: effLead as any, sourcing_cost_risk: effSrc as any,
  });
  if (!gate.ok) return { ok: false, error: `missing: ${gate.missing.join(', ')}` };

  if (args.deptSourceType && requireDoc === 1) {
    const c = await db.prepare("SELECT COUNT(*) as cnt FROM documents WHERE rfq_id=? AND company_id=? AND source_type=?").bind(rfqId, companyId, args.deptSourceType).first();
    if (!c || c.cnt < 1) return { ok: false, error: 'document required' };
  }
  await db.prepare("UPDATE rfq_department_tasks SET status='completed', feasibility=?, risk_level=?, recommendation=?, tooling_required=?, lead_time_risk=?, sourcing_cost_risk=?, actual_completion_date=?, updated_at=? WHERE id=?")
    .bind(eff.feasibility, eff.risk_level, eff.recommendation, effTooling, effLead, effSrc, ts.slice(0, 10), ts, taskId).run();
  return { ok: true };
}

// ═══════════════════════════ SCHEMA (1–4) ═══════════════════════════
describe('B5 SCHEMA — specialized fields', () => {
  let raw: DatabaseSync;
  beforeEach(() => { raw = buildDb().raw; });

  it('1. specialized fields exist on rfq_department_tasks', () => {
    const cols = (raw.prepare(`PRAGMA table_info(rfq_department_tasks)`).all() as any[]).map(c => c.name);
    expect(cols).toEqual(expect.arrayContaining(['tooling_required', 'lead_time_risk', 'sourcing_cost_risk']));
  });

  it('2. specialized fields are nullable / backward-compatible', () => {
    const byName = Object.fromEntries((raw.prepare(`PRAGMA table_info(rfq_department_tasks)`).all() as any[]).map(c => [c.name, c]));
    expect(byName.tooling_required.notnull).toBe(0);
    expect(byName.lead_time_risk.notnull).toBe(0);
    expect(byName.sourcing_cost_risk.notnull).toBe(0);
    // legacy row with NULLs is valid
    seedTask(raw, { id: 'legacy', status: 'completed' });
    const fk = raw.prepare(`PRAGMA foreign_key_check`).all() as any[];
    expect(fk.length).toBe(0);
  });

  it('3. valid specialized values accepted', () => {
    expect(() => seedTask(raw, { id: 'ok', tooling_required: 'yes', lead_time_risk: 'high', sourcing_cost_risk: 'medium' })).not.toThrow();
  });

  it('4. invalid specialized values rejected by CHECK', () => {
    expect(() => raw.prepare(`INSERT INTO rfq_department_tasks (id, company_id, rfq_id, department_id, target_date, status, tooling_required) VALUES ('b1',?,?, 'dept-tool','2026-12-31','in_progress','maybe')`).run(COMP_A, RFQ1)).toThrow();
    expect(() => raw.prepare(`INSERT INTO rfq_department_tasks (id, company_id, rfq_id, department_id, target_date, status, lead_time_risk) VALUES ('b2',?,?, 'dept-mat','2026-12-31','in_progress','extreme')`).run(COMP_A, RFQ1)).toThrow();
  });
});

// ═══════════════════════════ CONFIGURATION (5–9) ═══════════════════════════
describe('B5 CONFIG — step required_fields vocabulary', () => {
  it('5. a step can configure core required fields', () => {
    const json = serializeRequiredFields(['feasibility', 'risk_level', 'recommendation']);
    const parsed = parseRequiredFields(json);
    expect(parsed.configured).toBe(true);
    expect(parsed.fields).toEqual(['feasibility', 'risk_level', 'recommendation']);
    expect(parsed.invalid).toEqual([]);
  });
  it('6. a step can configure tooling_required', () => {
    const parsed = parseRequiredFields(serializeRequiredFields(['feasibility', 'tooling_required']));
    expect(parsed.fields).toContain('tooling_required');
  });
  it('7. a step can configure lead_time_risk', () => {
    const parsed = parseRequiredFields(serializeRequiredFields(['risk_level', 'lead_time_risk']));
    expect(parsed.fields).toContain('lead_time_risk');
  });
  it('8. a step can configure sourcing_cost_risk', () => {
    const parsed = parseRequiredFields(serializeRequiredFields(['sourcing_cost_risk']));
    expect(parsed.fields).toEqual(['sourcing_cost_risk']);
  });
  it('9. unsupported fields are rejected (collected in invalid, never kept)', () => {
    const parsed = parseRequiredFields(JSON.stringify(['feasibility', 'made_up_field', 'another_bad']));
    expect(parsed.fields).toEqual(['feasibility']);
    expect(parsed.invalid).toEqual(expect.arrayContaining(['made_up_field', 'another_bad']));
    // serialize drops unsupported entirely
    expect(serializeRequiredFields(['feasibility', 'made_up_field'])).toBe(JSON.stringify(['feasibility']));
  });
});

// ═══════════════════════════ DYNAMIC UI RESOLUTION (10–14) ═══════════════════════════
// The active-step UI resolves which fields to render from the FROZEN snapshot step
// config (by owning department), never from department-name hardcoding.
describe('B5 DYNAMIC UI — step-driven field resolution', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(async () => {
    const b = buildDb(); raw = b.raw; db = b.db;
    insertStep(raw, { id: 's-pd', department_id: 'dept-pd', department_name: 'Product Development', sequence: 1, required_fields: JSON.stringify(['feasibility', 'risk_level', 'recommendation']) });
    insertStep(raw, { id: 's-tool', department_id: 'dept-tool', department_name: 'Tool Engineering', sequence: 2, required_fields: JSON.stringify(['feasibility', 'risk_level', 'recommendation', 'tooling_required']) });
    insertStep(raw, { id: 's-mat', department_id: 'dept-mat', department_name: 'Material', sequence: 3, required_fields: JSON.stringify(['feasibility', 'risk_level', 'recommendation', 'lead_time_risk']) });
    insertStep(raw, { id: 's-src', department_id: 'dept-src', department_name: 'Sourcing', sequence: 4, required_fields: JSON.stringify(['feasibility', 'risk_level', 'recommendation', 'sourcing_cost_risk']) });
    insertStep(raw, { id: 's-qa', department_id: 'dept-qa', department_name: 'Quality', sequence: 5, required_fields: JSON.stringify(['feasibility', 'risk_level', 'recommendation']) });
    await snapshot(db, raw, RFQ1);
  });

  const resolve = async (deptId: string) => {
    const cfg = await db.prepare("SELECT required_fields FROM rfq_workflow_stages WHERE company_id=? AND rfq_id=? AND owning_department_id=?").bind(COMP_A, RFQ1, deptId).first();
    return parseRequiredFields(cfg?.required_fields).fields;
  };

  it('10. Tool Engineering step resolves tooling_required field', async () => {
    expect(await resolve('dept-tool')).toContain('tooling_required');
  });
  it('11. Material step resolves lead_time_risk field', async () => {
    expect(await resolve('dept-mat')).toContain('lead_time_risk');
  });
  it('12. Sourcing step resolves sourcing_cost_risk field', async () => {
    expect(await resolve('dept-src')).toContain('sourcing_cost_risk');
  });
  it('13. Quality step resolves ONLY its configured fields (no specialized)', async () => {
    const fields = await resolve('dept-qa');
    expect(fields).toEqual(['feasibility', 'risk_level', 'recommendation']);
    expect(fields).not.toContain('tooling_required');
    expect(fields).not.toContain('lead_time_risk');
    expect(fields).not.toContain('sourcing_cost_risk');
  });
  it('14. no hardcoding: a Tool Engineering step withOUT tooling config resolves no tooling field', async () => {
    // Re-snapshot a second RFQ where Tool Eng is configured with only core fields.
    raw.prepare(`UPDATE workflow_template_steps SET required_fields=? WHERE id='s-tool'`).run(JSON.stringify(['feasibility', 'risk_level', 'recommendation']));
    await snapshot(db, raw, RFQ2);
    const cfg = await db.prepare("SELECT required_fields FROM rfq_workflow_stages WHERE company_id=? AND rfq_id=? AND owning_department_id=?").bind(COMP_A, RFQ2, 'dept-tool').first();
    expect(parseRequiredFields(cfg?.required_fields).fields).not.toContain('tooling_required');
  });
});

// ═══════════════════════════ COMPLETION (15–17) ═══════════════════════════
describe('B5 COMPLETION — config-driven gate', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { const b = buildDb(); raw = b.raw; db = b.db; });

  it('15. missing configured specialized field blocks completion', async () => {
    insertStep(raw, { id: 's-tool', department_id: 'dept-tool', department_name: 'Tool Engineering', sequence: 1, required_fields: JSON.stringify(['feasibility', 'risk_level', 'recommendation', 'tooling_required']) });
    await snapshot(db, raw, RFQ1);
    // Core present, tooling_required MISSING.
    const id = seedTask(raw, { department_id: 'dept-tool', assigned_to: 'u-tool', feasibility: 'yes', risk_level: 'low', recommendation: 'ok' });
    raw.prepare(`INSERT INTO documents (id, rfq_id, company_id, department_id, source_type) VALUES ('d1',?,?, 'dept-tool','tool_eng_review')`).run(RFQ1, COMP_A);
    const r = await completeTask(db, raw, { taskId: id, userId: 'u-tool', companyId: COMP_A, rfqId: RFQ1, departmentId: 'dept-tool', form: {}, deptSourceType: 'tool_eng_review' });
    expect(r.ok).toBe(false);
    expect(r.error).toContain('Tooling Required');
  });

  it('16. configured fields + document allow completion', async () => {
    insertStep(raw, { id: 's-tool', department_id: 'dept-tool', department_name: 'Tool Engineering', sequence: 1, required_fields: JSON.stringify(['feasibility', 'risk_level', 'recommendation', 'tooling_required']) });
    await snapshot(db, raw, RFQ1);
    const id = seedTask(raw, { department_id: 'dept-tool', assigned_to: 'u-tool' });
    raw.prepare(`INSERT INTO documents (id, rfq_id, company_id, department_id, source_type) VALUES ('d1',?,?, 'dept-tool','tool_eng_review')`).run(RFQ1, COMP_A);
    const r = await completeTask(db, raw, { taskId: id, userId: 'u-tool', companyId: COMP_A, rfqId: RFQ1, departmentId: 'dept-tool', form: { feasibility: 'yes', risk_level: 'low', recommendation: 'go', tooling_required: 'yes' }, deptSourceType: 'tool_eng_review' });
    expect(r.ok).toBe(true);
    const row = raw.prepare(`SELECT status, tooling_required FROM rfq_department_tasks WHERE id=?`).get(id) as any;
    expect(row.status).toBe('completed');
    expect(row.tooling_required).toBe('yes');
  });

  it('17. B4 default still applies when a step has no B5 config (NULL required_fields)', async () => {
    insertStep(raw, { id: 's-qa', department_id: 'dept-qa', department_name: 'Quality', sequence: 1, required_fields: null });
    await snapshot(db, raw, RFQ1);
    const id = seedTask(raw, { department_id: 'dept-qa', assigned_to: 'u-qa' });
    raw.prepare(`INSERT INTO documents (id, rfq_id, company_id, department_id, source_type) VALUES ('d1',?,?, 'dept-qa','quality_review')`).run(RFQ1, COMP_A);
    // Missing recommendation → B4 default gate blocks.
    const blocked = await completeTask(db, raw, { taskId: id, userId: 'u-qa', companyId: COMP_A, rfqId: RFQ1, departmentId: 'dept-qa', form: { feasibility: 'yes', risk_level: 'low' }, deptSourceType: 'quality_review' });
    expect(blocked.ok).toBe(false);
    expect(blocked.error).toContain('Recommendation');
    // With all 3 core → allowed (no specialized required).
    const ok = await completeTask(db, raw, { taskId: id, userId: 'u-qa', companyId: COMP_A, rfqId: RFQ1, departmentId: 'dept-qa', form: { feasibility: 'yes', risk_level: 'low', recommendation: 'ok' }, deptSourceType: 'quality_review' });
    expect(ok.ok).toBe(true);
  });
});

// ═══════════════════════════ SNAPSHOT (18–21) ═══════════════════════════
describe('B5 SNAPSHOT — freeze + immutability (B3 boundary)', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(() => { const b = buildDb(); raw = b.raw; db = b.db; });

  it('18. new RFQ freezes required_fields into the snapshot', async () => {
    insertStep(raw, { id: 's-tool', department_id: 'dept-tool', department_name: 'Tool Engineering', sequence: 1, required_fields: JSON.stringify(['feasibility', 'tooling_required']), require_document: 1 });
    await snapshot(db, raw, RFQ1);
    const stages = await getRfqWorkflowStages(db, COMP_A, RFQ1);
    const tool = stages.find(s => s.owning_department_id === 'dept-tool')!;
    expect(parseRequiredFields(tool.required_fields).fields).toEqual(['feasibility', 'tooling_required']);
    expect(tool.require_document).toBe(1);
  });

  it('19 & 20. template edit does NOT change existing RFQ; new RFQ gets the NEW config', async () => {
    // RFQ1 snapshot from config A.
    insertStep(raw, { id: 's-tool', department_id: 'dept-tool', department_name: 'Tool Engineering', sequence: 1, required_fields: JSON.stringify(['feasibility', 'risk_level', 'recommendation', 'tooling_required']) });
    await snapshot(db, raw, RFQ1);
    const rfq1Before = parseRequiredFields((await getRfqWorkflowStages(db, COMP_A, RFQ1)).find(s => s.owning_department_id === 'dept-tool')!.required_fields).fields;
    expect(rfq1Before).toContain('tooling_required');

    // Edit the template to config B (drop tooling_required, add nothing).
    raw.prepare(`UPDATE workflow_template_steps SET required_fields=? WHERE id='s-tool'`).run(JSON.stringify(['feasibility', 'risk_level', 'recommendation']));

    // RFQ1 STILL requires config A (frozen).
    const rfq1After = parseRequiredFields((await getRfqWorkflowStages(db, COMP_A, RFQ1)).find(s => s.owning_department_id === 'dept-tool')!.required_fields).fields;
    expect(rfq1After).toEqual(rfq1Before);
    expect(rfq1After).toContain('tooling_required');

    // RFQ2 created AFTER the edit gets config B (no tooling_required).
    await snapshot(db, raw, RFQ2);
    const rfq2 = parseRequiredFields((await getRfqWorkflowStages(db, COMP_A, RFQ2)).find(s => s.owning_department_id === 'dept-tool')!.required_fields).fields;
    expect(rfq2).not.toContain('tooling_required');
    expect(rfq2).toEqual(['feasibility', 'risk_level', 'recommendation']);
  });

  it('21. deleting the template step does NOT destroy the existing RFQ requirements', async () => {
    insertStep(raw, { id: 's-tool', department_id: 'dept-tool', department_name: 'Tool Engineering', sequence: 1, required_fields: JSON.stringify(['feasibility', 'tooling_required']) });
    await snapshot(db, raw, RFQ1);
    raw.prepare(`DELETE FROM workflow_template_steps WHERE id='s-tool'`).run();
    const stages = await getRfqWorkflowStages(db, COMP_A, RFQ1);
    const tool = stages.find(s => s.owning_department_id === 'dept-tool')!;
    expect(tool).toBeTruthy();
    expect(parseRequiredFields(tool.required_fields).fields).toContain('tooling_required');
  });
});

// ═══════════════════════════ MANAGEMENT ROLL-UP (22–27) ═══════════════════════════
describe('B5 MANAGEMENT — deterministic quote-ready', () => {
  const stage = (over: any) => ({
    stage_name: over.stage_name, is_mandatory: over.is_mandatory ?? 1,
    required_fields: over.required_fields ?? null, require_document: over.require_document ?? 1,
    task_status: over.task_status ?? 'completed',
    findings: over.findings ?? { feasibility: 'yes', risk_level: 'low', recommendation: 'ok' },
    document_satisfied: over.document_satisfied,
  });

  it('22. quote-ready when all criteria satisfied', () => {
    const r = computeQuoteReady([
      stage({ stage_name: 'Manufacturing' }),
      stage({ stage_name: 'Tool Engineering', required_fields: JSON.stringify(['feasibility', 'risk_level', 'recommendation', 'tooling_required']), findings: { feasibility: 'yes', risk_level: 'low', recommendation: 'ok', tooling_required: 'no' } }),
    ]);
    expect(r.ready).toBe(true);
    expect(r.reasons).toEqual([]);
    expect(r.confirmations.length).toBeGreaterThan(0);
  });

  it('23. NOT ready when a review is incomplete', () => {
    const r = computeQuoteReady([
      stage({ stage_name: 'Manufacturing', task_status: 'in_progress' }),
    ]);
    expect(r.ready).toBe(false);
    expect(r.reasons.join(' ')).toContain('Manufacturing review incomplete');
  });

  it('24. NOT ready when feasibility = no', () => {
    const r = computeQuoteReady([
      stage({ stage_name: 'Tool Engineering', findings: { feasibility: 'no', risk_level: 'low', recommendation: 'blocked' } }),
    ]);
    expect(r.ready).toBe(false);
    expect(r.reasons.join(' ')).toContain('feasibility is "No"');
  });

  it('25. NOT ready when a required finding is missing', () => {
    const r = computeQuoteReady([
      stage({ stage_name: 'Material', required_fields: JSON.stringify(['feasibility', 'risk_level', 'recommendation', 'lead_time_risk']), findings: { feasibility: 'yes', risk_level: 'low', recommendation: 'ok' /* lead_time_risk missing */ } }),
    ]);
    expect(r.ready).toBe(false);
    expect(r.reasons.join(' ')).toContain('Lead Time Risk');
  });

  it('26. high / conditional risk is surfaced and does not silently pass as a blocker only when relevant', () => {
    // High risk alone does NOT block quote-ready (informational), but a missing required
    // finding or a "no" feasibility does. Verify a fully-populated high-risk stage is ready.
    const r = computeQuoteReady([
      stage({ stage_name: 'Sourcing', findings: { feasibility: 'conditional', risk_level: 'high', recommendation: 'watch' } }),
    ]);
    expect(r.ready).toBe(true); // conditional feasibility + high risk are not hard blockers
  });

  it('27. management can see explicit reasons for NOT ready (multiple)', () => {
    const r = computeQuoteReady([
      stage({ stage_name: 'Manufacturing', task_status: 'in_progress' }),
      stage({ stage_name: 'Tool Engineering', findings: { feasibility: 'no', risk_level: 'low', recommendation: 'x' } }),
      stage({ stage_name: 'Material', required_fields: JSON.stringify(['feasibility', 'risk_level', 'recommendation', 'lead_time_risk']), findings: { feasibility: 'yes', risk_level: 'low', recommendation: 'ok' } }),
    ]);
    expect(r.ready).toBe(false);
    expect(r.reasons.length).toBeGreaterThanOrEqual(3);
    expect(r.reasons.join(' ')).toContain('Manufacturing review incomplete');
    expect(r.reasons.join(' ')).toContain('Tool Engineering feasibility is "No"');
    expect(r.reasons.join(' ')).toContain('Material missing required finding: Lead Time Risk');
  });
});

// ═══════════════════════════ SECURITY (28–29) ═══════════════════════════
describe('B5 SECURITY', () => {
  let raw: DatabaseSync, db: any;
  beforeEach(async () => {
    const b = buildDb(); raw = b.raw; db = b.db;
    insertStep(raw, { id: 's-tool', department_id: 'dept-tool', department_name: 'Tool Engineering', sequence: 1, required_fields: JSON.stringify(['feasibility', 'risk_level', 'recommendation']) });
    await snapshot(db, raw, RFQ1);
  });

  it('28. cross-company modification denied', async () => {
    const id = seedTask(raw, { department_id: 'dept-tool', assigned_to: 'u-tool', company_id: COMP_A });
    const r = await completeTask(db, raw, { taskId: id, userId: 'u-b', companyId: COMP_B, rfqId: RFQ1, departmentId: 'dept-tool', form: { feasibility: 'yes', risk_level: 'low', recommendation: 'x' } });
    expect(r.ok).toBe(false);
    expect(raw.prepare(`SELECT status FROM rfq_department_tasks WHERE id=?`).get(id).status).toBe('in_progress');
  });

  it('29. unauthorized (non-assignee) modification denied', async () => {
    const id = seedTask(raw, { department_id: 'dept-tool', assigned_to: 'u-tool' });
    const r = await completeTask(db, raw, { taskId: id, userId: 'u-qa', companyId: COMP_A, rfqId: RFQ1, departmentId: 'dept-tool', form: { feasibility: 'yes', risk_level: 'low', recommendation: 'x' } });
    expect(r.ok).toBe(false);
    expect(raw.prepare(`SELECT status FROM rfq_department_tasks WHERE id=?`).get(id).status).toBe('in_progress');
  });
});

// ═══════════════════════════ HELPER UNITS (pure) ═══════════════════════════
describe('B5 helper — specialized normalization + gate composition', () => {
  it('normalizeSpecializedFindings validates enums', () => {
    expect(normalizeSpecializedFindings({ tooling_required: ' YES ', lead_time_risk: 'HIGH', sourcing_cost_risk: 'bad' }))
      .toEqual({ tooling_required: 'yes', lead_time_risk: 'high', sourcing_cost_risk: null });
  });
  it('checkCompletionGate configured requires exactly configured tokens', () => {
    const cfg = serializeRequiredFields(['feasibility', 'tooling_required']);
    expect(checkCompletionGate(cfg, { feasibility: 'yes' }).missing).toEqual(['Tooling Required']);
    expect(checkCompletionGate(cfg, { feasibility: 'yes', tooling_required: 'no' as any }).ok).toBe(true);
  });
  it('checkCompletionGate unconfigured falls back to B4 core', () => {
    const g = checkCompletionGate(null, { feasibility: 'yes', risk_level: 'low' });
    expect(g.ok).toBe(false);
    expect(g.missing).toEqual(['Recommendation']);
    expect(g.requiredFields).toEqual(['feasibility', 'risk_level', 'recommendation']);
  });
});
