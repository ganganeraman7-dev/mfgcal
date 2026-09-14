/**
 * Activity Format / Sample Documents — comprehensive tests.
 *
 * Uses the REAL shipped service code
 *   (src/lib/project-instance/activity-format-service.ts)
 * and the REAL versioning engine
 *   (src/lib/project/versioning-engine.ts)
 * and the REAL document engine
 *   (src/lib/documents/service.ts: getActivityDocumentCounts, searchDocuments)
 * against a node:sqlite DB with the post-migration-129 production-shape schema,
 * plus an in-memory R2 mock.
 *
 * Covers the 24 required scenarios (see labels below).
 *
 * SINGLE-EFFECTIVE-FORMAT NOTE: the mapping tables physically permit multiple
 * format documents per activity, but the resolver + shipped UI operate on exactly
 * ONE EFFECTIVE format (most recently attached at the effective level). These
 * tests assert that single-effective-format behavior.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import {
  resolveEffectiveActivityFormat,
  resolveActivityFormatForDownload,
  streamActivityFormat,
  streamTemplateMilestoneFormat,
  getTemplateMilestoneFormat,
  attachTemplateActivityFormat,
  replaceTemplateActivityFormat,
  removeTemplateActivityFormat,
  attachProjectActivityFormat,
  replaceProjectActivityFormat,
  removeProjectActivityFormat,
  carryForwardTemplateFormats,
} from '../src/lib/project-instance/activity-format-service';
import { getActivityDocumentCounts, searchDocuments } from '../src/lib/documents/service';
import { satisfyEvidenceRequirement } from '../src/lib/project-instance/activity-evidence-service';
import { createNewVersion } from '../src/lib/project/versioning-engine';

// ─── D1 adapter over node:sqlite ────────────────────────────────────────────────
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
class R2Mock {
  store = new Map<string, ArrayBuffer>();
  async put(key: string, value: ArrayBuffer) { this.store.set(key, value); return {} as any; }
  async get(key: string) { if (!this.store.has(key)) return null; return { body: new ReadableStream(), size: this.store.get(key)!.byteLength } as any; }
  async delete(key: string) { this.store.delete(key); }
}

// ─── IDs ─────────────────────────────────────────────────────────────────────
const COMP_A = 'company-a', COMP_B = 'company-b';
const ADMIN_A = 'admin-a';                 // admin (template + project authority)
const OWNER_A = 'owner-a';                 // project owner (created_by)
const ASSIGNEE_A = 'assignee-a';           // activity assignee (download only)
const OUTSIDER_A = 'outsider-a';           // same company, unrelated read_only
const ADMIN_B = 'admin-b';                 // admin of company B

const asUser = (id: string, companyId: string, access_type: string) =>
  ({ id, company_id: companyId, access_type, role: access_type } as any);

// ─── Schema (post-129 production shape, minimal columns the code touches) ───────
function buildSchema(raw: DatabaseSync) {
  raw.exec('PRAGMA foreign_keys = OFF;');
  raw.exec(`CREATE TABLE companies (id TEXT PRIMARY KEY)`);
  raw.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT)`);
  raw.exec(`CREATE TABLE project_templates (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL, template_code TEXT, template_name TEXT,
    description TEXT, industry_id TEXT, product_type_id TEXT, default_project_duration_days INTEGER,
    is_default INTEGER DEFAULT 0, is_active INTEGER DEFAULT 1, created_by TEXT, updated_by TEXT,
    created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')),
    version_number INTEGER DEFAULT 1, version_status TEXT DEFAULT 'published',
    parent_template_id TEXT, previous_version_id TEXT, published_at TEXT, published_by TEXT, version_notes TEXT)`);
  raw.exec(`CREATE TABLE project_template_milestones (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL, project_template_id TEXT NOT NULL,
    sequence_no INTEGER, milestone_code TEXT, milestone_name TEXT, description TEXT, category TEXT,
    is_required INTEGER DEFAULT 1, estimated_duration_days INTEGER, sort_order INTEGER,
    is_active INTEGER DEFAULT 1, created_by TEXT, updated_by TEXT,
    created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')))`);
  raw.exec(`CREATE TABLE projects (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL, source_template_id TEXT,
    source_template_version INTEGER, created_by TEXT)`);
  raw.exec(`CREATE TABLE project_tasks (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL, project_id TEXT NOT NULL,
    source_milestone_id TEXT, assigned_user_id TEXT)`);
  raw.exec(`CREATE TABLE documents (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL, rfq_id TEXT, revision_id TEXT, department_id TEXT,
    project_id TEXT, activity_id TEXT, category TEXT NOT NULL, file_name TEXT NOT NULL,
    original_name TEXT NOT NULL, file_extension TEXT NOT NULL, mime_type TEXT NOT NULL,
    file_size INTEGER NOT NULL, checksum TEXT NOT NULL, storage_path TEXT NOT NULL,
    current_version INTEGER NOT NULL DEFAULT 1, approval_status TEXT NOT NULL DEFAULT 'none',
    is_locked INTEGER NOT NULL DEFAULT 0, uploaded_by TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')))`);
  raw.exec(`CREATE TABLE document_versions (id TEXT PRIMARY KEY, document_id TEXT NOT NULL, company_id TEXT NOT NULL, version_number INTEGER NOT NULL, file_size INTEGER, checksum TEXT, storage_path TEXT, uploaded_by TEXT, upload_reason TEXT, linked_rfq_revision_id TEXT, created_at TEXT DEFAULT (datetime('now')), UNIQUE(document_id, version_number))`);
  raw.exec(`CREATE TABLE document_downloads (id TEXT PRIMARY KEY, company_id TEXT, document_id TEXT, version_number INTEGER, downloaded_by TEXT, ip_address TEXT, downloaded_at TEXT DEFAULT (datetime('now')))`);
  raw.exec(`CREATE TABLE document_activity_logs (id TEXT PRIMARY KEY, company_id TEXT, document_id TEXT, action TEXT, details TEXT, performed_by TEXT, ip_address TEXT, performed_at TEXT DEFAULT (datetime('now')))`);
  raw.exec(`CREATE TABLE audit_logs (id TEXT PRIMARY KEY, user_id TEXT, user_email TEXT, action TEXT, entity_type TEXT, entity_id TEXT, old_value TEXT, new_value TEXT, ip_address TEXT, created_at TEXT DEFAULT (datetime('now')))`);
  // Migration 129 tables
  raw.exec(`CREATE TABLE project_template_milestone_formats (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL, project_template_id TEXT NOT NULL,
    milestone_id TEXT NOT NULL, document_id TEXT NOT NULL, label TEXT, created_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')), UNIQUE(milestone_id, document_id))`);
  raw.exec(`CREATE TABLE project_task_formats (
    id TEXT PRIMARY KEY, company_id TEXT NOT NULL, project_id TEXT NOT NULL, task_id TEXT NOT NULL,
    document_id TEXT NOT NULL, label TEXT, created_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')), UNIQUE(task_id, document_id))`);
  // Migration 130 — ONE effective format invariant (one row per milestone / per task)
  raw.exec(`CREATE UNIQUE INDEX IF NOT EXISTS uq_ptmf_one_per_milestone ON project_template_milestone_formats(milestone_id)`);
  raw.exec(`CREATE UNIQUE INDEX IF NOT EXISTS uq_ptf_one_per_task ON project_task_formats(task_id)`);
  raw.exec('PRAGMA foreign_keys = ON;');

  raw.exec(`INSERT INTO companies (id) VALUES ('${COMP_A}'), ('${COMP_B}')`);
  raw.exec(`INSERT INTO users (id, name) VALUES
    ('${ADMIN_A}','Admin A'), ('${OWNER_A}','Owner A'), ('${ASSIGNEE_A}','Assignee A'),
    ('${OUTSIDER_A}','Outsider A'), ('${ADMIN_B}','Admin B')`);
}

const file = (name: string, type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', body = 'bytes') =>
  new File([body], name, { type });

/**
 * Create a template (v1) with a single milestone, and a project frozen to it,
 * plus one project task assigned to ASSIGNEE_A. Returns the ids.
 */
function seedTemplateAndProject(raw: DatabaseSync, opts: { companyId?: string } = {}) {
  const companyId = opts.companyId || COMP_A;
  const tmplV1 = `tmpl-v1-${crypto.randomUUID()}`;
  const milestoneV1 = `ms-v1-${crypto.randomUUID()}`;
  const projectId = `proj-${crypto.randomUUID()}`;
  const taskId = `task-${crypto.randomUUID()}`;

  raw.prepare(`INSERT INTO project_templates (id, company_id, template_code, template_name, version_number, version_status, parent_template_id, created_by, updated_by) VALUES (?, ?, 'APQP', 'APQP Automotive', 1, 'published', ?, ?, ?)`)
    .run(tmplV1, companyId, tmplV1, ADMIN_A, ADMIN_A);
  raw.prepare(`INSERT INTO project_template_milestones (id, company_id, project_template_id, sequence_no, milestone_code, milestone_name, sort_order, created_by, updated_by) VALUES (?, ?, ?, 1, 'PFMEA', 'PFMEA', 1, ?, ?)`)
    .run(milestoneV1, companyId, tmplV1, ADMIN_A, ADMIN_A);
  raw.prepare(`INSERT INTO projects (id, company_id, source_template_id, source_template_version, created_by) VALUES (?, ?, ?, 1, ?)`)
    .run(projectId, companyId, tmplV1, OWNER_A);
  raw.prepare(`INSERT INTO project_tasks (id, company_id, project_id, source_milestone_id, assigned_user_id) VALUES (?, ?, ?, ?, ?)`)
    .run(taskId, companyId, projectId, milestoneV1, ASSIGNEE_A);

  return { companyId, tmplV1, milestoneV1, projectId, taskId };
}

describe('Activity Format / Sample — service (real code, prod-shape schema)', () => {
  let raw: DatabaseSync, db: any, storage: R2Mock;
  beforeEach(() => { raw = new DatabaseSync(':memory:'); buildSchema(raw); db = new D1Adapter(raw); storage = new R2Mock(); });

  // 1. Template format attachment
  it('[1] attaches a template activity format', async () => {
    const { tmplV1, milestoneV1 } = seedTemplateAndProject(raw);
    const r = await attachTemplateActivityFormat(db, storage as any, asUser(ADMIN_A, COMP_A, 'admin'),
      { template_id: tmplV1, milestone_id: milestoneV1, file: file('PFMEA_Format.xlsx') }, '1.1.1.1');
    expect(r.success).toBe(true);
    const cur = await getTemplateMilestoneFormat(db, COMP_A, tmplV1, milestoneV1);
    expect(cur?.file_name).toBe('PFMEA_Format.xlsx');
    // stored as category activity_format with activity_id NULL
    const doc = raw.prepare(`SELECT category, activity_id, project_id FROM documents WHERE id = ?`).get((r as any).data.document_id) as any;
    expect(doc.category).toBe('activity_format');
    expect(doc.activity_id).toBeNull();
    expect(doc.project_id).toBeNull();
  });

  // 2. Template format replacement
  it('[2] replaces a template activity format', async () => {
    const { tmplV1, milestoneV1 } = seedTemplateAndProject(raw);
    await attachTemplateActivityFormat(db, storage as any, asUser(ADMIN_A, COMP_A, 'admin'),
      { template_id: tmplV1, milestone_id: milestoneV1, file: file('PFMEA_v1.xlsx') }, 'ip');
    const r = await replaceTemplateActivityFormat(db, storage as any, asUser(ADMIN_A, COMP_A, 'admin'),
      { template_id: tmplV1, milestone_id: milestoneV1, file: file('PFMEA_v2.xlsx') }, 'ip');
    expect(r.success).toBe(true);
    const cur = await getTemplateMilestoneFormat(db, COMP_A, tmplV1, milestoneV1);
    expect(cur?.file_name).toBe('PFMEA_v2.xlsx');
    const count = raw.prepare(`SELECT COUNT(*) c FROM project_template_milestone_formats WHERE milestone_id = ?`).get(milestoneV1) as any;
    expect(count.c).toBe(1); // old mapping removed
  });

  // 3. Template format removal
  it('[3] removes a template activity format', async () => {
    const { tmplV1, milestoneV1 } = seedTemplateAndProject(raw);
    await attachTemplateActivityFormat(db, storage as any, asUser(ADMIN_A, COMP_A, 'admin'),
      { template_id: tmplV1, milestone_id: milestoneV1, file: file('PFMEA.xlsx') }, 'ip');
    const r = await removeTemplateActivityFormat(db, storage as any, asUser(ADMIN_A, COMP_A, 'admin'),
      { template_id: tmplV1, milestone_id: milestoneV1 }, 'ip');
    expect(r.success).toBe(true);
    expect(await getTemplateMilestoneFormat(db, COMP_A, tmplV1, milestoneV1)).toBeNull();
  });

  // 4. Project inherits template format
  it('[4] project activity inherits the template format', async () => {
    const { tmplV1, milestoneV1, taskId } = seedTemplateAndProject(raw);
    await attachTemplateActivityFormat(db, storage as any, asUser(ADMIN_A, COMP_A, 'admin'),
      { template_id: tmplV1, milestone_id: milestoneV1, file: file('PFMEA_Format.xlsx') }, 'ip');
    const eff = await resolveEffectiveActivityFormat(db, COMP_A, taskId);
    expect(eff.source).toBe('template');
    expect(eff.file_name).toBe('PFMEA_Format.xlsx');
    expect(eff.template_version).toBe(1);
  });

  // 5. Project override  &  6. Override takes precedence
  it('[5][6] project override is attached and takes precedence over template', async () => {
    const { tmplV1, milestoneV1, taskId } = seedTemplateAndProject(raw);
    await attachTemplateActivityFormat(db, storage as any, asUser(ADMIN_A, COMP_A, 'admin'),
      { template_id: tmplV1, milestone_id: milestoneV1, file: file('PFMEA_Format.xlsx') }, 'ip');
    const r = await attachProjectActivityFormat(db, storage as any, asUser(OWNER_A, COMP_A, 'product_development'),
      { task_id: taskId, file: file('Customer_PFMEA.xlsx') }, 'ip');
    expect(r.success).toBe(true);
    const eff = await resolveEffectiveActivityFormat(db, COMP_A, taskId);
    expect(eff.source).toBe('project_override');
    expect(eff.file_name).toBe('Customer_PFMEA.xlsx');
  });

  // 7. Removing override falls back to template  &  24. restores template format
  it('[7][24] removing the override falls back to the template format', async () => {
    const { tmplV1, milestoneV1, taskId } = seedTemplateAndProject(raw);
    await attachTemplateActivityFormat(db, storage as any, asUser(ADMIN_A, COMP_A, 'admin'),
      { template_id: tmplV1, milestone_id: milestoneV1, file: file('PFMEA_Format.xlsx') }, 'ip');
    await attachProjectActivityFormat(db, storage as any, asUser(OWNER_A, COMP_A, 'product_development'),
      { task_id: taskId, file: file('Customer_PFMEA.xlsx') }, 'ip');
    await removeProjectActivityFormat(db, storage as any, asUser(OWNER_A, COMP_A, 'product_development'),
      { task_id: taskId }, 'ip');
    const eff = await resolveEffectiveActivityFormat(db, COMP_A, taskId);
    expect(eff.source).toBe('template');
    expect(eff.file_name).toBe('PFMEA_Format.xlsx');
  });

  // 8. Project without template
  it('[8] project created without a template resolves to none, override still possible', async () => {
    const projectId = `proj-${crypto.randomUUID()}`;
    const taskId = `task-${crypto.randomUUID()}`;
    raw.prepare(`INSERT INTO projects (id, company_id, source_template_id, source_template_version, created_by) VALUES (?, ?, NULL, NULL, ?)`)
      .run(projectId, COMP_A, OWNER_A);
    raw.prepare(`INSERT INTO project_tasks (id, company_id, project_id, source_milestone_id, assigned_user_id) VALUES (?, ?, ?, NULL, ?)`)
      .run(taskId, COMP_A, projectId, ASSIGNEE_A);

    let eff = await resolveEffectiveActivityFormat(db, COMP_A, taskId);
    expect(eff.source).toBe('none');

    const r = await attachProjectActivityFormat(db, storage as any, asUser(OWNER_A, COMP_A, 'product_development'),
      { task_id: taskId, file: file('Customer_PFMEA.xlsx') }, 'ip');
    expect(r.success).toBe(true);
    eff = await resolveEffectiveActivityFormat(db, COMP_A, taskId);
    expect(eff.source).toBe('project_override');
  });

  // 9. Project without format
  it('[9] project with template but no attached format resolves to none', async () => {
    const { taskId } = seedTemplateAndProject(raw);
    const eff = await resolveEffectiveActivityFormat(db, COMP_A, taskId);
    expect(eff.source).toBe('none');
    expect(eff.document_id).toBeNull();
  });

  // 10/11/12/22/23. Template versioning + freeze
  it('[10][11][12][22][23] version clone carries format forward; v1 projects stay on v1, v2 projects get v2', async () => {
    const { tmplV1, milestoneV1, taskId: taskV1 } = seedTemplateAndProject(raw);
    // Attach v1 format
    await attachTemplateActivityFormat(db, storage as any, asUser(ADMIN_A, COMP_A, 'admin'),
      { template_id: tmplV1, milestone_id: milestoneV1, file: file('PFMEA_v1.xlsx') }, 'ip');

    // Create v2 via the real versioning engine (should carry forward the mapping) — [22]
    const created = await createNewVersion(db, COMP_A, { source_template_id: tmplV1 }, ADMIN_A, 'admin@a.com', 'ip');
    expect(created.success).toBe(true);
    const tmplV2 = (created as any).data.id;
    const v2Milestone = raw.prepare(`SELECT id FROM project_template_milestones WHERE project_template_id = ?`).get(tmplV2) as any;
    expect(v2Milestone).toBeTruthy();

    // Carry-forward created a mapping for v2 referencing the SAME document (no copy)
    const v2Fmt = await getTemplateMilestoneFormat(db, COMP_A, tmplV2, v2Milestone.id);
    expect(v2Fmt?.file_name).toBe('PFMEA_v1.xlsx');

    // Now REPLACE the v2 format with PFMEA_v2.xlsx (template evolves)
    await replaceTemplateActivityFormat(db, storage as any, asUser(ADMIN_A, COMP_A, 'admin'),
      { template_id: tmplV2, milestone_id: v2Milestone.id, file: file('PFMEA_v2.xlsx') }, 'ip');

    // Existing v1 project remains on v1 format — [10][12][23]
    const effV1 = await resolveEffectiveActivityFormat(db, COMP_A, taskV1);
    expect(effV1.source).toBe('template');
    expect(effV1.file_name).toBe('PFMEA_v1.xlsx');

    // A NEW project created from v2 gets v2 format — [11]
    const projV2 = `proj2-${crypto.randomUUID()}`;
    const taskV2 = `task2-${crypto.randomUUID()}`;
    raw.prepare(`INSERT INTO projects (id, company_id, source_template_id, source_template_version, created_by) VALUES (?, ?, ?, 2, ?)`)
      .run(projV2, COMP_A, tmplV2, OWNER_A);
    raw.prepare(`INSERT INTO project_tasks (id, company_id, project_id, source_milestone_id, assigned_user_id) VALUES (?, ?, ?, ?, ?)`)
      .run(taskV2, COMP_A, projV2, v2Milestone.id, ASSIGNEE_A);
    const effV2 = await resolveEffectiveActivityFormat(db, COMP_A, taskV2);
    expect(effV2.source).toBe('template');
    expect(effV2.file_name).toBe('PFMEA_v2.xlsx');
    expect(effV2.template_version).toBe(2);
  });

  // 23 (explicit): override survives template change
  it('[23b] project override survives a template version change and still wins', async () => {
    const { tmplV1, milestoneV1, taskId } = seedTemplateAndProject(raw);
    await attachTemplateActivityFormat(db, storage as any, asUser(ADMIN_A, COMP_A, 'admin'),
      { template_id: tmplV1, milestone_id: milestoneV1, file: file('PFMEA_v1.xlsx') }, 'ip');
    await attachProjectActivityFormat(db, storage as any, asUser(OWNER_A, COMP_A, 'product_development'),
      { task_id: taskId, file: file('Customer_PFMEA.xlsx') }, 'ip');
    // New template version published
    await createNewVersion(db, COMP_A, { source_template_id: tmplV1 }, ADMIN_A, 'admin@a.com', 'ip');
    const eff = await resolveEffectiveActivityFormat(db, COMP_A, taskId);
    expect(eff.source).toBe('project_override');
    expect(eff.file_name).toBe('Customer_PFMEA.xlsx');
  });

  // 13. Format is not counted as activity evidence
  it('[13] format documents are NOT counted as activity evidence', async () => {
    const { tmplV1, milestoneV1, taskId } = seedTemplateAndProject(raw);
    await attachTemplateActivityFormat(db, storage as any, asUser(ADMIN_A, COMP_A, 'admin'),
      { template_id: tmplV1, milestone_id: milestoneV1, file: file('PFMEA_Format.xlsx') }, 'ip');
    await attachProjectActivityFormat(db, storage as any, asUser(OWNER_A, COMP_A, 'product_development'),
      { task_id: taskId, file: file('Customer_PFMEA.xlsx') }, 'ip');
    const counts = await getActivityDocumentCounts(db, COMP_A, [taskId]);
    expect(counts[taskId]).toBe(0); // format docs have activity_id NULL → not counted
  });

  // 14. Format does not appear in normal activity document queries / readiness
  it('[14] format documents do NOT appear in activity document search results', async () => {
    const { tmplV1, milestoneV1, taskId } = seedTemplateAndProject(raw);
    await attachProjectActivityFormat(db, storage as any, asUser(OWNER_A, COMP_A, 'product_development'),
      { task_id: taskId, file: file('Customer_PFMEA.xlsx') }, 'ip');
    const res = await searchDocuments(db, { company_id: COMP_A, activity_id: taskId });
    expect(res.total).toBe(0);
    expect(res.documents.length).toBe(0);
  });

  // 15. Activity Owner can download effective format
  it('[15] activity assignee can download the effective format', async () => {
    const { tmplV1, milestoneV1, taskId } = seedTemplateAndProject(raw);
    await attachTemplateActivityFormat(db, storage as any, asUser(ADMIN_A, COMP_A, 'admin'),
      { template_id: tmplV1, milestone_id: milestoneV1, file: file('PFMEA_Format.xlsx') }, 'ip');
    const resolved = await resolveActivityFormatForDownload(db, asUser(ASSIGNEE_A, COMP_A, 'read_only'), taskId);
    expect(resolved.success).toBe(true);
    const streamed = await streamActivityFormat(db, storage as any, asUser(ASSIGNEE_A, COMP_A, 'read_only'), taskId, 'ip');
    expect('stream' in streamed).toBe(true);
    // download audited
    const dl = raw.prepare(`SELECT COUNT(*) c FROM document_downloads`).get() as any;
    expect(dl.c).toBe(1);
  });

  // 16. Unauthorized user cannot download
  it('[16] an unrelated same-company user cannot download the format', async () => {
    const { tmplV1, milestoneV1, taskId } = seedTemplateAndProject(raw);
    await attachTemplateActivityFormat(db, storage as any, asUser(ADMIN_A, COMP_A, 'admin'),
      { template_id: tmplV1, milestone_id: milestoneV1, file: file('PFMEA_Format.xlsx') }, 'ip');
    const resolved = await resolveActivityFormatForDownload(db, asUser(OUTSIDER_A, COMP_A, 'read_only'), taskId);
    expect(resolved.success).toBe(false);
    expect((resolved as any).status).toBe(403);
  });

  // 17. Unauthorized user cannot replace project format
  it('[17] the plain activity assignee cannot attach/replace the project format', async () => {
    const { taskId } = seedTemplateAndProject(raw);
    const r = await attachProjectActivityFormat(db, storage as any, asUser(ASSIGNEE_A, COMP_A, 'read_only'),
      { task_id: taskId, file: file('Customer_PFMEA.xlsx') }, 'ip');
    expect(r.success).toBe(false);
    expect((r as any).status).toBe(403);
  });

  // 18. Unauthorized user cannot remove
  it('[18] a non-project-authority user cannot remove template or project format', async () => {
    const { tmplV1, milestoneV1, taskId } = seedTemplateAndProject(raw);
    await attachTemplateActivityFormat(db, storage as any, asUser(ADMIN_A, COMP_A, 'admin'),
      { template_id: tmplV1, milestone_id: milestoneV1, file: file('PFMEA_Format.xlsx') }, 'ip');
    const rTmpl = await removeTemplateActivityFormat(db, storage as any, asUser(OUTSIDER_A, COMP_A, 'read_only'),
      { template_id: tmplV1, milestone_id: milestoneV1 }, 'ip');
    expect(rTmpl.success).toBe(false);
    const rProj = await removeProjectActivityFormat(db, storage as any, asUser(ASSIGNEE_A, COMP_A, 'read_only'),
      { task_id: taskId }, 'ip');
    expect(rProj.success).toBe(false);
  });

  // 19. Cross-company isolation
  it('[19] cross-company: company B admin cannot resolve/download company A format; resolver is company-scoped', async () => {
    const { tmplV1, milestoneV1, taskId } = seedTemplateAndProject(raw); // company A
    await attachTemplateActivityFormat(db, storage as any, asUser(ADMIN_A, COMP_A, 'admin'),
      { template_id: tmplV1, milestone_id: milestoneV1, file: file('PFMEA_Format.xlsx') }, 'ip');

    // Company B admin tries to download company A's task format
    const resolved = await resolveActivityFormatForDownload(db, asUser(ADMIN_B, COMP_B, 'admin'), taskId);
    expect(resolved.success).toBe(false); // activity not in company B

    // Resolver scoped to company B returns none for a company A task id
    const eff = await resolveEffectiveActivityFormat(db, COMP_B, taskId);
    expect(eff.source).toBe('none');
  });

  // 20. Manipulated document ID rejected (client cannot supply document_id at all)
  it('[20] download resolves document from the task only — a foreign document_id cannot be injected', async () => {
    // Company B has its own format document; company A assignee must never reach it.
    const b = seedTemplateAndProject(raw, { companyId: COMP_B });
    await attachTemplateActivityFormat(db, storage as any, asUser(ADMIN_B, COMP_B, 'admin'),
      { template_id: b.tmplV1, milestone_id: b.milestoneV1, file: file('B_SECRET.xlsx') }, 'ip');
    const bDocId = (raw.prepare(`SELECT id FROM documents WHERE original_name = 'B_SECRET.xlsx'`).get() as any).id;

    // Company A task with NO format
    const a = seedTemplateAndProject(raw, { companyId: COMP_A });
    // The download API resolves strictly by task → mapping; there is no doc id input.
    const streamed = await streamActivityFormat(db, storage as any, asUser(a.taskId ? ASSIGNEE_A : ADMIN_A, COMP_A, 'read_only'), a.taskId, 'ip');
    expect('error' in streamed).toBe(true); // no format for A's task → 404, cannot reach B's doc
    // sanity: the foreign doc exists but is unreachable via A's task
    expect(bDocId).toBeTruthy();
  });

  // 21. Manipulated project/task ID rejected
  it('[21] a guessed/nonexistent task id is rejected (404), not leaked', async () => {
    const resolved = await resolveActivityFormatForDownload(db, asUser(ADMIN_A, COMP_A, 'admin'), 'task-does-not-exist');
    expect(resolved.success).toBe(false);
    expect((resolved as any).status).toBe(404);
  });

  // ─── ONE-FORMAT INVARIANT (hardening) ──────────────────────────────────────

  // [A] Template duplicate ATTACH → one mapping, second wins, no arbitrary pick.
  it('[A] template duplicate attach yields exactly ONE mapping and the latest wins', async () => {
    const { tmplV1, milestoneV1, taskId } = seedTemplateAndProject(raw);
    await attachTemplateActivityFormat(db, storage as any, asUser(ADMIN_A, COMP_A, 'admin'),
      { template_id: tmplV1, milestone_id: milestoneV1, file: file('PFMEA_Format_A.xlsx') }, 'ip');
    await attachTemplateActivityFormat(db, storage as any, asUser(ADMIN_A, COMP_A, 'admin'),
      { template_id: tmplV1, milestone_id: milestoneV1, file: file('PFMEA_Format_B.xlsx') }, 'ip');

    const count = raw.prepare(`SELECT COUNT(*) c FROM project_template_milestone_formats WHERE milestone_id = ?`).get(milestoneV1) as any;
    expect(count.c).toBe(1); // upsert: exactly one mapping

    const eff = await resolveEffectiveActivityFormat(db, COMP_A, taskId);
    expect(eff.source).toBe('template');
    expect(eff.file_name).toBe('PFMEA_Format_B.xlsx'); // B effective, A gone
  });

  // [B] Project duplicate ATTACH → one override, second wins.
  it('[B] project duplicate attach yields exactly ONE override and the latest wins', async () => {
    const { taskId } = seedTemplateAndProject(raw);
    await attachProjectActivityFormat(db, storage as any, asUser(OWNER_A, COMP_A, 'product_development'),
      { task_id: taskId, file: file('Override_A.xlsx') }, 'ip');
    await attachProjectActivityFormat(db, storage as any, asUser(OWNER_A, COMP_A, 'product_development'),
      { task_id: taskId, file: file('Override_B.xlsx') }, 'ip');

    const count = raw.prepare(`SELECT COUNT(*) c FROM project_task_formats WHERE task_id = ?`).get(taskId) as any;
    expect(count.c).toBe(1);

    const eff = await resolveEffectiveActivityFormat(db, COMP_A, taskId);
    expect(eff.source).toBe('project_override');
    expect(eff.file_name).toBe('Override_B.xlsx');
  });

  // [C] Replace after existing format → exactly one mapping, B effective.
  it('[C] replace after an existing format leaves exactly ONE mapping (B effective)', async () => {
    const { tmplV1, milestoneV1, taskId } = seedTemplateAndProject(raw);
    await attachTemplateActivityFormat(db, storage as any, asUser(ADMIN_A, COMP_A, 'admin'),
      { template_id: tmplV1, milestone_id: milestoneV1, file: file('A.xlsx') }, 'ip');
    await replaceTemplateActivityFormat(db, storage as any, asUser(ADMIN_A, COMP_A, 'admin'),
      { template_id: tmplV1, milestone_id: milestoneV1, file: file('B.xlsx') }, 'ip');
    const count = raw.prepare(`SELECT COUNT(*) c FROM project_template_milestone_formats WHERE milestone_id = ?`).get(milestoneV1) as any;
    expect(count.c).toBe(1);
    const eff = await resolveEffectiveActivityFormat(db, COMP_A, taskId);
    expect(eff.file_name).toBe('B.xlsx');

    // Project-level replace too
    await attachProjectActivityFormat(db, storage as any, asUser(OWNER_A, COMP_A, 'product_development'),
      { task_id: taskId, file: file('OA.xlsx') }, 'ip');
    await replaceProjectActivityFormat(db, storage as any, asUser(OWNER_A, COMP_A, 'product_development'),
      { task_id: taskId, file: file('OB.xlsx') }, 'ip');
    const pcount = raw.prepare(`SELECT COUNT(*) c FROM project_task_formats WHERE task_id = ?`).get(taskId) as any;
    expect(pcount.c).toBe(1);
    expect((await resolveEffectiveActivityFormat(db, COMP_A, taskId)).file_name).toBe('OB.xlsx');
  });

  // [D] Same-second duplicate protection — deterministic resolver (defense-in-depth).
  // The production DB (migration 130) forbids duplicate rows, but the resolver must
  // still be deterministic for legacy/corrupt data. We simulate corrupt data in a
  // SEPARATE in-memory DB WITHOUT the unique indexes, insert two rows with identical
  // created_at differing only by id, and assert the resolver deterministically picks
  // the higher id (ORDER BY created_at DESC, id DESC) — never arbitrary.
  it('[D] resolver is deterministic for same-created_at duplicate rows (id DESC tiebreak)', async () => {
    const raw2 = new DatabaseSync(':memory:');
    // Minimal schema WITHOUT the migration-130 unique indexes (legacy/corrupt state)
    raw2.exec(`CREATE TABLE projects (id TEXT PRIMARY KEY, company_id TEXT, source_template_id TEXT, source_template_version INTEGER, created_by TEXT)`);
    raw2.exec(`CREATE TABLE project_tasks (id TEXT PRIMARY KEY, company_id TEXT, project_id TEXT, source_milestone_id TEXT, assigned_user_id TEXT)`);
    raw2.exec(`CREATE TABLE documents (id TEXT PRIMARY KEY, company_id TEXT, original_name TEXT, category TEXT)`);
    raw2.exec(`CREATE TABLE project_task_formats (id TEXT PRIMARY KEY, company_id TEXT, project_id TEXT, task_id TEXT, document_id TEXT, label TEXT, created_by TEXT, created_at TEXT)`);
    raw2.exec(`CREATE TABLE project_template_milestone_formats (id TEXT PRIMARY KEY, company_id TEXT, project_template_id TEXT, milestone_id TEXT, document_id TEXT, label TEXT, created_by TEXT, created_at TEXT)`);
    const db2: any = new D1Adapter(raw2);

    const SAME_TS = '2026-09-14 10:00:00';
    raw2.prepare(`INSERT INTO projects (id, company_id, created_by) VALUES ('p','${COMP_A}','${OWNER_A}')`).run();
    raw2.prepare(`INSERT INTO project_tasks (id, company_id, project_id, source_milestone_id) VALUES ('t','${COMP_A}','p',NULL)`).run();
    raw2.prepare(`INSERT INTO documents (id, company_id, original_name, category) VALUES ('doc-aaa','${COMP_A}','AAA.xlsx','activity_format'),('doc-zzz','${COMP_A}','ZZZ.xlsx','activity_format')`).run();
    // Two override rows, identical created_at, ids 'm-aaa' < 'm-zzz'
    raw2.prepare(`INSERT INTO project_task_formats (id, company_id, project_id, task_id, document_id, label, created_by, created_at) VALUES ('m-aaa','${COMP_A}','p','t','doc-aaa','A','${OWNER_A}','${SAME_TS}')`).run();
    raw2.prepare(`INSERT INTO project_task_formats (id, company_id, project_id, task_id, document_id, label, created_by, created_at) VALUES ('m-zzz','${COMP_A}','p','t','doc-zzz','Z','${OWNER_A}','${SAME_TS}')`).run();

    // Resolver must pick the higher id ('m-zzz' → ZZZ.xlsx) every time, deterministically.
    for (let i = 0; i < 5; i++) {
      const eff = await resolveEffectiveActivityFormat(db2, COMP_A, 't');
      expect(eff.source).toBe('project_override');
      expect(eff.file_name).toBe('ZZZ.xlsx');
    }
  });

  // ─── EVIDENCE / READINESS ISOLATION (explicit) ──────────────────────────────

  // A format document must NOT be able to satisfy an activity evidence requirement,
  // become satisfied_document_id, or count as evidence.
  it('[E] a format document cannot satisfy an evidence requirement (category mismatch) and stays out of evidence', async () => {
    const { tmplV1, milestoneV1, taskId, projectId } = seedTemplateAndProject(raw);
    // Create an evidence requirement for the task (category 'test_report').
    raw.exec(`CREATE TABLE IF NOT EXISTS activity_evidence_requirements (
      id TEXT PRIMARY KEY, company_id TEXT, task_id TEXT, project_id TEXT, label TEXT,
      document_category TEXT, is_required INTEGER DEFAULT 1, is_satisfied INTEGER DEFAULT 0,
      satisfied_document_id TEXT, sort_order INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')))`);
    raw.prepare(`INSERT INTO activity_evidence_requirements (id, company_id, task_id, project_id, label, document_category, is_required, is_satisfied)
      VALUES ('req-1', ?, ?, ?, 'Completed PFMEA', 'test_report', 1, 0)`).run(COMP_A, taskId, projectId);

    // Attach a project format (creates an activity_format document).
    const att = await attachProjectActivityFormat(db, storage as any, asUser(OWNER_A, COMP_A, 'product_development'),
      { task_id: taskId, file: file('Customer_PFMEA.xlsx') }, 'ip');
    const formatDocId = (att as any).data.document_id;

    // Attempt to satisfy the requirement with the format doc WITHOUT skipCategoryCheck.
    const r = await satisfyEvidenceRequirement(db, COMP_A, 'req-1', formatDocId);
    expect(r.success).toBe(false); // category 'activity_format' !== 'test_report'

    // Requirement remains unsatisfied; satisfied_document_id null.
    const req = raw.prepare(`SELECT is_satisfied, satisfied_document_id FROM activity_evidence_requirements WHERE id='req-1'`).get() as any;
    expect(req.is_satisfied).toBe(0);
    expect(req.satisfied_document_id).toBeNull();

    // And it never appears as activity evidence / count.
    const counts = await getActivityDocumentCounts(db, COMP_A, [taskId]);
    expect(counts[taskId]).toBe(0);
    const search = await searchDocuments(db, { company_id: COMP_A, activity_id: taskId });
    expect(search.total).toBe(0);
  });

  // ─── DOWNLOAD POSITIVE PATHS (authorized roles) + retained negatives ────────

  it('[F] authorized roles can download the effective format (assignee, project owner, admin, BD, PD)', async () => {
    const { tmplV1, milestoneV1, taskId } = seedTemplateAndProject(raw);
    await attachTemplateActivityFormat(db, storage as any, asUser(ADMIN_A, COMP_A, 'admin'),
      { template_id: tmplV1, milestone_id: milestoneV1, file: file('PFMEA_Format.xlsx') }, 'ip');

    const cases: Array<[string, string]> = [
      [ASSIGNEE_A, 'read_only'],        // activity assignee
      [OWNER_A, 'product_development'], // project owner (also PD)
      [ADMIN_A, 'admin'],               // admin
      ['bd-user', 'business_development'],
      ['pd-user', 'product_development'],
    ];
    for (const [uid, at] of cases) {
      const resolved = await resolveActivityFormatForDownload(db, asUser(uid, COMP_A, at), taskId);
      expect(resolved.success, `download should succeed for ${at}`).toBe(true);
      const streamed = await streamActivityFormat(db, storage as any, asUser(uid, COMP_A, at), taskId, 'ip');
      expect('stream' in streamed, `stream should be returned for ${at}`).toBe(true);
    }
  });

  // ─── MANAGEMENT ACCESS — intentional behavior (documented, not changed) ─────

  it('[G] Management CANNOT download an activity format (intentional — assignee/project authority only)', async () => {
    const { tmplV1, milestoneV1, taskId } = seedTemplateAndProject(raw);
    await attachTemplateActivityFormat(db, storage as any, asUser(ADMIN_A, COMP_A, 'admin'),
      { template_id: tmplV1, milestone_id: milestoneV1, file: file('PFMEA_Format.xlsx') }, 'ip');
    // Management is NOT admin/owner/BD/PD, not project owner, not assignee → denied by
    // authorizeActivityExecution. This documents the intentional current behavior; do
    // NOT broaden without a product requirement.
    const resolved = await resolveActivityFormatForDownload(db, asUser('mgmt-user', COMP_A, 'management'), taskId);
    expect(resolved.success).toBe(false);
    expect((resolved as any).status).toBe(403);
  });

  it('[G2] Management CANNOT attach/replace/remove a project format override', async () => {
    const { taskId } = seedTemplateAndProject(raw);
    const r = await attachProjectActivityFormat(db, storage as any, asUser('mgmt-user', COMP_A, 'management'),
      { task_id: taskId, file: file('X.xlsx') }, 'ip');
    expect(r.success).toBe(false);
    expect((r as any).status).toBe(403);
  });

  // ─── TEMPLATE FORMAT DOWNLOAD (template managers only) ──────────────────────

  it('[H] template managers can download a template format; non-managers cannot', async () => {
    const { tmplV1, milestoneV1 } = seedTemplateAndProject(raw);
    await attachTemplateActivityFormat(db, storage as any, asUser(ADMIN_A, COMP_A, 'admin'),
      { template_id: tmplV1, milestone_id: milestoneV1, file: file('PFMEA_Format.xlsx') }, 'ip');

    // Admin / BD (canManageTemplateFormat) → allowed
    const okAdmin = await streamTemplateMilestoneFormat(db, storage as any, asUser(ADMIN_A, COMP_A, 'admin'), tmplV1, milestoneV1, 'ip');
    expect('stream' in okAdmin).toBe(true);
    const okBd = await streamTemplateMilestoneFormat(db, storage as any, asUser('bd', COMP_A, 'business_development'), tmplV1, milestoneV1, 'ip');
    expect('stream' in okBd).toBe(true);

    // PD / read_only (not template managers) → denied
    const denyPd = await streamTemplateMilestoneFormat(db, storage as any, asUser('pd', COMP_A, 'product_development'), tmplV1, milestoneV1, 'ip');
    expect('error' in denyPd && (denyPd as any).status).toBe(403);
    const denyRo = await streamTemplateMilestoneFormat(db, storage as any, asUser('ro', COMP_A, 'read_only'), tmplV1, milestoneV1, 'ip');
    expect('error' in denyRo && (denyRo as any).status).toBe(403);

    // Cross-company manager cannot download company A's template format
    const denyB = await streamTemplateMilestoneFormat(db, storage as any, asUser(ADMIN_B, COMP_B, 'admin'), tmplV1, milestoneV1, 'ip');
    expect('error' in denyB).toBe(true); // resolves to none in company B → 404
  });
});
