/**
 * RFQ Workflow Stage Builder (Phase B1)
 * =====================================
 *
 * Pure, deterministic snapshot builder: given a workflow template (header +
 * steps) and an RFQ, produce the per-RFQ workflow-stage rows for the
 * `rfq_workflow_stages` table (migration 122).
 *
 * This is a FOUNDATION service. It does NOT persist anything, does NOT change
 * RFQ creation, and does NOT touch WORKFLOW_MATRIX or existing workflow behavior.
 * Persistence and wiring into RFQ creation are deferred to a later phase.
 *
 * Snapshot semantics: every stage field (name, sequence, owning department_id,
 * duration, parallel/mandatory) is COPIED from the template step at build time,
 * so later template edits cannot mutate a previously-built snapshot. The template
 * and step ids are carried for traceability only.
 */

import type { TemplateStep } from './template-service';

// ─── Inputs ──────────────────────────────────────────────────────────────────
export interface RfqWorkflowTemplateInput {
  id: string;
  company_id: string;
  name?: string;
  steps: TemplateStep[];
}

export interface RfqInput {
  id: string;
  company_id: string;
}

// ─── Output row (mirrors rfq_workflow_stages columns) ────────────────────────
export interface RfqWorkflowStage {
  id: string;
  company_id: string;
  rfq_id: string;
  workflow_template_id: string | null;
  workflow_template_step_id: string | null;
  stage_sequence: number;
  stage_name: string;
  stage_slug: string;
  owning_department_id: string | null;
  owning_role_id: string | null;   // nullable in B1
  assigned_user_id: string | null; // nullable in B1
  duration_days: number;
  is_parallel: number;
  parallel_group: number | null;
  is_mandatory: number;
  status: 'not_started' | 'in_progress' | 'completed' | 'skipped' | 'blocked';
  /** B5: frozen JSON array of required-field tokens copied from the template step. */
  required_fields?: string | null;
  /** B5: frozen completion criterion — whether a document is required (default 1). */
  require_document?: number | null;
}

export interface BuildOptions {
  /** Injectable id generator for deterministic tests. Defaults to crypto.randomUUID. */
  generateId?: (stage: { rfq_id: string; sequence: number; departmentId: string; index: number }) => string;
}

/** Convert a department/stage name to a stable slug. */
export function toStageSlug(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/**
 * Deterministically build the RFQ workflow-stage snapshot from a template.
 *
 * Determinism:
 *   - steps are sorted by (sequence, department_id) with a stable tiebreaker on
 *     the source step id, so the same input always yields the same output order.
 *   - all snapshot values are copied verbatim from the template step.
 *
 * Validation:
 *   - throws if the RFQ and template belong to different companies (guards against
 *     cross-company template application).
 */
export function buildRfqWorkflowStages(
  template: RfqWorkflowTemplateInput,
  rfq: RfqInput,
  options: BuildOptions = {},
): RfqWorkflowStage[] {
  if (!template || !rfq) throw new Error('buildRfqWorkflowStages: template and rfq are required');
  if (template.company_id !== rfq.company_id) {
    throw new Error(
      `buildRfqWorkflowStages: company mismatch — template.company_id=${template.company_id} rfq.company_id=${rfq.company_id}`,
    );
  }

  const gen =
    options.generateId ??
    (() => (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `stage_${Math.random().toString(36).slice(2)}`));

  const steps = [...(template.steps ?? [])].sort((a, b) => {
    if (a.sequence !== b.sequence) return a.sequence - b.sequence;
    const da = a.department_id ?? '';
    const db = b.department_id ?? '';
    if (da !== db) return da < db ? -1 : 1;
    // Stable tiebreaker on source step id.
    return (a.id ?? '') < (b.id ?? '') ? -1 : (a.id ?? '') > (b.id ?? '') ? 1 : 0;
  });

  return steps.map((step, index) => {
    const stageName = step.department_name;
    return {
      id: gen({ rfq_id: rfq.id, sequence: step.sequence, departmentId: step.department_id, index }),
      company_id: rfq.company_id,
      rfq_id: rfq.id,
      workflow_template_id: template.id ?? null,
      workflow_template_step_id: step.id ?? null,
      stage_sequence: step.sequence,
      stage_name: stageName,
      stage_slug: toStageSlug(stageName),
      owning_department_id: step.department_id ?? null,
      owning_role_id: null,   // deferred to a later phase
      assigned_user_id: null, // deferred to a later phase
      duration_days: step.duration_days ?? 1,
      is_parallel: step.is_parallel ? 1 : 0,
      parallel_group: step.parallel_group ?? null,
      is_mandatory: step.is_mandatory ? 1 : 0,
      status: 'not_started',
      // B5: freeze the step's field-requirement config into the snapshot so later
      // template edits cannot change this RFQ's execution requirements.
      required_fields: step.required_fields ?? null,
      require_document: (step.require_document ?? 1) ? 1 : 0,
    };
  });
}

/**
 * Persist a built stage snapshot (company-scoped, idempotent per RFQ).
 * Separated from the pure builder so the builder stays testable without a DB.
 * Not wired into RFQ creation in B1 — provided for controlled use/testing.
 */
export async function persistRfqWorkflowStages(
  db: D1Database,
  stages: RfqWorkflowStage[],
): Promise<number> {
  if (stages.length === 0) return 0;
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
  let written = 0;
  for (const s of stages) {
    await db.prepare(
      `INSERT OR IGNORE INTO rfq_workflow_stages
         (id, company_id, rfq_id, workflow_template_id, workflow_template_step_id,
          stage_sequence, stage_name, stage_slug, owning_department_id, owning_role_id,
          assigned_user_id, duration_days, is_parallel, parallel_group, is_mandatory,
          status, required_fields, require_document, entered_at, started_at, completed_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?, ?)`,
    ).bind(
      s.id, s.company_id, s.rfq_id, s.workflow_template_id, s.workflow_template_step_id,
      s.stage_sequence, s.stage_name, s.stage_slug, s.owning_department_id, s.owning_role_id,
      s.assigned_user_id, s.duration_days, s.is_parallel, s.parallel_group, s.is_mandatory,
      s.status, s.required_fields ?? null, (s.require_document ?? 1) ? 1 : 0, ts, ts,
    ).run();
    written++;
  }
  return written;
}

// ─── Phase B2: snapshot orchestration at RFQ creation ────────────────────────
export interface SnapshotResult {
  /** Number of stage rows written (0 if none / already present / no steps). */
  written: number;
  /** The template id whose steps were snapshotted, or null if none resolved. */
  templateId: string | null;
  /** True when a snapshot already existed and this call was a no-op (idempotent). */
  alreadyExisted: boolean;
}

/**
 * Freeze a per-RFQ workflow snapshot at creation time (Phase B2).
 *
 * This is an ADDITIVE orchestration around the pure B1 builder + persist. It is
 * intended to be called at NEW RFQ creation, AFTER the workflow instance has been
 * initialised, passing the template id that the engine actually resolved (so the
 * snapshot always matches the workflow the RFQ will execute). It does NOT change
 * the engine's template resolution, does NOT alter WORKFLOW_MATRIX, and does NOT
 * become the execution source — it only records an immutable copy.
 *
 * Safety properties:
 *  - Company isolation: the template header is loaded and its company_id is
 *    verified against the RFQ's company_id (the builder also throws on mismatch),
 *    so a Company A template can never seed a Company B RFQ's snapshot.
 *  - Idempotent: if the RFQ already has any snapshot rows, this is a no-op. The
 *    underlying persist also uses INSERT OR IGNORE, so retries never duplicate.
 *  - Non-destructive: existing RFQs are never touched — this only ever writes the
 *    stages for the single rfqId passed in.
 *
 * @param db            D1 binding
 * @param companyId     Owning company of the RFQ (authoritative isolation scope)
 * @param rfqId         The newly created RFQ
 * @param templateId    The template the engine resolved (from the workflow instance)
 * @param options       Optional id generator (for deterministic tests)
 */
export async function snapshotRfqWorkflowStages(
  db: D1Database,
  companyId: string,
  rfqId: string,
  templateId: string | null | undefined,
  options: BuildOptions = {},
): Promise<SnapshotResult> {
  // Idempotency guard: never create a second snapshot for the same RFQ.
  const existing = await db
    .prepare(`SELECT COUNT(*) AS c FROM rfq_workflow_stages WHERE company_id = ? AND rfq_id = ?`)
    .bind(companyId, rfqId)
    .first<{ c: number }>();
  if ((existing?.c ?? 0) > 0) {
    return { written: 0, templateId: templateId ?? null, alreadyExisted: true };
  }

  if (!templateId) {
    // No template resolved for this RFQ — nothing to snapshot (legacy / template-less).
    return { written: 0, templateId: null, alreadyExisted: false };
  }

  // Load the template header for company-isolation verification. The snapshot must
  // only ever be built from a template owned by the SAME company as the RFQ.
  const template = await db
    .prepare(`SELECT id, company_id, name FROM workflow_templates WHERE id = ?`)
    .bind(templateId)
    .first<{ id: string; company_id: string; name: string | null }>();
  if (!template) {
    // Template was deleted between instance creation and snapshot — nothing to copy.
    return { written: 0, templateId, alreadyExisted: false };
  }
  if (template.company_id !== companyId) {
    throw new Error(
      `snapshotRfqWorkflowStages: company isolation violation — template ${templateId} belongs to ${template.company_id}, RFQ belongs to ${companyId}`,
    );
  }

  // Read the template's live steps and freeze them into a snapshot via the B1 builder.
  const { results: steps } = await db
    .prepare(
      `SELECT * FROM workflow_template_steps WHERE template_id = ? ORDER BY sequence, department_name`,
    )
    .bind(templateId)
    .all<TemplateStep>();

  const stages = buildRfqWorkflowStages(
    { id: template.id, company_id: template.company_id, name: template.name ?? undefined, steps: steps ?? [] },
    { id: rfqId, company_id: companyId },
    options,
  );

  const written = await persistRfqWorkflowStages(db, stages);
  return { written, templateId, alreadyExisted: false };
}

// ─── Phase B3: snapshot projection into the runtime engine ───────────────────

/**
 * The subset of engine `WorkflowStep` fields this module projects. Kept structurally
 * compatible with engine.ts::WorkflowStep so downstream engine logic is unchanged.
 */
export interface ProjectedWorkflowStep {
  id: string;                    // snapshot stage id (stable per RFQ)
  template_id: string;           // provenance: originating template id (may be '')
  department_id: string;         // authoritative owning department id from the snapshot
  department_name: string;       // authoritative stage name from the snapshot
  sequence: number;              // authoritative stage_sequence from the snapshot
  duration_days: number;
  is_parallel: number;
  parallel_group: number | null;
  is_mandatory: number;
  screen_key: string;            // provenance-derived screen_key (see below)
  /** Snapshot provenance: the originating template step id, if any. */
  workflow_template_step_id: string | null;
  /** B5: frozen required-field tokens (JSON array string) or null (B4 default). */
  required_fields?: string | null;
  /** B5: frozen document-required completion criterion (default 1). */
  require_document?: number | null;
}

/**
 * Result of projecting an RFQ's snapshot into runtime steps.
 * `mappedCurrentStepId` re-points the workflow_instances cursor (a TEMPLATE step id)
 * onto the corresponding SNAPSHOT stage id, so engine.getWorkflowState can find the
 * current step within the projected snapshot steps.
 */
export interface SnapshotProjection {
  steps: ProjectedWorkflowStep[];
  /** Given the live cursor's current_step_id (template step id), the snapshot stage id. */
  mapCurrentStepId: (templateStepId: string | null, currentSequence: number | null) => string | null;
}

/**
 * Derive a screen_key for a snapshot stage. The snapshot table does NOT store
 * screen_key (it is UI metadata, not part of the frozen workflow definition), so
 * we recover it from the originating template step where available, and otherwise
 * infer a safe default from position/parallelism. This keeps the UI's screen_key
 * driven rendering working for snapshotted RFQs without adding new snapshot columns.
 *
 * NOTE: screen_key is intentionally NOT authoritative in the snapshot — only the
 * stage definition (name/sequence/department/duration/parallel/mandatory) is frozen
 * per the B3 boundary. screen_key is a display hint resolved from provenance.
 */
function projectScreenKey(
  stage: RfqWorkflowStage,
  templateScreenKeyByStepId: Record<string, string>,
): string {
  const provenance = stage.workflow_template_step_id
    ? templateScreenKeyByStepId[stage.workflow_template_step_id]
    : undefined;
  if (provenance) return provenance;
  if (stage.is_parallel === 1) return 'document_review';
  return 'document_review';
}

/**
 * Project an RFQ's frozen snapshot rows into engine-compatible steps (B3).
 *
 * This is the authoritative-boundary layer: for a snapshotted RFQ, the returned
 * steps come ENTIRELY from rfq_workflow_stages — name, sequence, owning department,
 * duration, parallel group, mandatory — so later edits to workflow_template_steps
 * can never change this RFQ's runtime behavior.
 *
 * The snapshot rows carry `workflow_template_step_id` (provenance) which lets us
 * map the live workflow_instances cursor (which still references a template step id)
 * onto the corresponding snapshot stage. When that provenance link is absent (e.g.
 * template step later deleted so the cursor id no longer resolves), we fall back to
 * matching by the cursor's current_sequence.
 *
 * @param stages    The RFQ's snapshot rows (from getRfqWorkflowStages), ordered.
 * @param options   Optional map of template step id → screen_key for display hints.
 */
export function projectSnapshotToWorkflowSteps(
  stages: RfqWorkflowStage[],
  options: { templateScreenKeyByStepId?: Record<string, string> } = {},
): SnapshotProjection {
  const screenKeyMap = options.templateScreenKeyByStepId ?? {};

  const steps: ProjectedWorkflowStep[] = stages
    .slice()
    .sort((a, b) => {
      if (a.stage_sequence !== b.stage_sequence) return a.stage_sequence - b.stage_sequence;
      const da = a.owning_department_id ?? '';
      const db = b.owning_department_id ?? '';
      return da < db ? -1 : da > db ? 1 : 0;
    })
    .map((s) => ({
      id: s.id,
      template_id: s.workflow_template_id ?? '',
      department_id: s.owning_department_id ?? '',
      department_name: s.stage_name,
      sequence: s.stage_sequence,
      duration_days: s.duration_days,
      is_parallel: s.is_parallel,
      parallel_group: s.parallel_group,
      is_mandatory: s.is_mandatory,
      screen_key: projectScreenKey(s, screenKeyMap),
      workflow_template_step_id: s.workflow_template_step_id,
      required_fields: s.required_fields ?? null,
      require_document: s.require_document ?? 1,
    }));

  // Build a provenance index: template step id → snapshot stage id.
  const byTemplateStepId: Record<string, string> = {};
  for (const s of steps) {
    if (s.workflow_template_step_id) byTemplateStepId[s.workflow_template_step_id] = s.id;
  }

  const mapCurrentStepId = (templateStepId: string | null, currentSequence: number | null): string | null => {
    if (steps.length === 0) return null;
    // 1) Direct provenance match on the live cursor's template step id.
    if (templateStepId && byTemplateStepId[templateStepId]) return byTemplateStepId[templateStepId];
    // 2) The cursor might already reference a snapshot stage id (post-B3 RFQs).
    if (templateStepId && steps.some((s) => s.id === templateStepId)) return templateStepId;
    // 3) Fallback: match by the cursor's current_sequence (first stage at that sequence).
    if (currentSequence != null) {
      const atSeq = steps
        .filter((s) => s.sequence === currentSequence)
        .sort((a, b) => a.department_id.localeCompare(b.department_id));
      if (atSeq.length > 0) return atSeq[0].id;
    }
    return null;
  };

  return { steps, mapCurrentStepId };
}

/**
 * Load and project an RFQ's snapshot for runtime use (B3). Returns null when the
 * RFQ has NO snapshot — the caller must then fall back to the existing live-template
 * path (per-RFQ strangler-fig migration).
 *
 * Company-scoped throughout: a Company A snapshot can never be read for Company B.
 */
export async function getRfqWorkflowStageSteps(
  db: D1Database,
  companyId: string,
  rfqId: string,
): Promise<SnapshotProjection | null> {
  const stages = await getRfqWorkflowStages(db, companyId, rfqId);
  if (stages.length === 0) return null;

  // Recover screen_key display hints from the originating template steps (best-effort,
  // provenance-only). These are NOT authoritative and never redefine stage properties.
  const templateStepIds = stages
    .map((s) => s.workflow_template_step_id)
    .filter((x): x is string => !!x);
  const screenKeyByStepId: Record<string, string> = {};
  if (templateStepIds.length > 0) {
    const placeholders = templateStepIds.map(() => '?').join(',');
    try {
      const { results } = await db
        .prepare(
          `SELECT id, screen_key FROM workflow_template_steps WHERE id IN (${placeholders})`,
        )
        .bind(...templateStepIds)
        .all<{ id: string; screen_key: string }>();
      for (const r of results || []) {
        if (r.screen_key) screenKeyByStepId[r.id] = r.screen_key;
      }
    } catch {
      // Template steps table unavailable or steps deleted — screen_key falls back to default.
    }
  }

  return projectSnapshotToWorkflowSteps(stages, { templateScreenKeyByStepId: screenKeyByStepId });
}

/** Read an RFQ's workflow-stage snapshot, company-scoped, ordered by sequence. */
export async function getRfqWorkflowStages(
  db: D1Database,
  companyId: string,
  rfqId: string,
): Promise<RfqWorkflowStage[]> {
  const { results } = await db.prepare(
    `SELECT id, company_id, rfq_id, workflow_template_id, workflow_template_step_id,
            stage_sequence, stage_name, stage_slug, owning_department_id, owning_role_id,
            assigned_user_id, duration_days, is_parallel, parallel_group, is_mandatory, status,
            required_fields, require_document
       FROM rfq_workflow_stages
      WHERE company_id = ? AND rfq_id = ?
      ORDER BY stage_sequence ASC, owning_department_id ASC`,
  ).bind(companyId, rfqId).all<RfqWorkflowStage>();
  return results || [];
}
