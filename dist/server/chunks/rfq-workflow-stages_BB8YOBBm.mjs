globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
//#region src/lib/workflow/rfq-workflow-stages.ts
var rfq_workflow_stages_exports = /* @__PURE__ */ __exportAll({
	buildRfqWorkflowStages: () => buildRfqWorkflowStages,
	getRfqWorkflowStageSteps: () => getRfqWorkflowStageSteps,
	getRfqWorkflowStages: () => getRfqWorkflowStages,
	persistRfqWorkflowStages: () => persistRfqWorkflowStages,
	projectSnapshotToWorkflowSteps: () => projectSnapshotToWorkflowSteps,
	snapshotRfqWorkflowStages: () => snapshotRfqWorkflowStages,
	toStageSlug: () => toStageSlug
});
/** Convert a department/stage name to a stable slug. */
function toStageSlug(name) {
	return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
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
function buildRfqWorkflowStages(template, rfq, options = {}) {
	if (!template || !rfq) throw new Error("buildRfqWorkflowStages: template and rfq are required");
	if (template.company_id !== rfq.company_id) throw new Error(`buildRfqWorkflowStages: company mismatch — template.company_id=${template.company_id} rfq.company_id=${rfq.company_id}`);
	const gen = options.generateId ?? (() => typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `stage_${Math.random().toString(36).slice(2)}`);
	return [...template.steps ?? []].sort((a, b) => {
		if (a.sequence !== b.sequence) return a.sequence - b.sequence;
		const da = a.department_id ?? "";
		const db = b.department_id ?? "";
		if (da !== db) return da < db ? -1 : 1;
		return (a.id ?? "") < (b.id ?? "") ? -1 : (a.id ?? "") > (b.id ?? "") ? 1 : 0;
	}).map((step, index) => {
		const stageName = step.department_name;
		return {
			id: gen({
				rfq_id: rfq.id,
				sequence: step.sequence,
				departmentId: step.department_id,
				index
			}),
			company_id: rfq.company_id,
			rfq_id: rfq.id,
			workflow_template_id: template.id ?? null,
			workflow_template_step_id: step.id ?? null,
			stage_sequence: step.sequence,
			stage_name: stageName,
			stage_slug: toStageSlug(stageName),
			owning_department_id: step.department_id ?? null,
			owning_role_id: null,
			assigned_user_id: null,
			duration_days: step.duration_days ?? 1,
			is_parallel: step.is_parallel ? 1 : 0,
			parallel_group: step.parallel_group ?? null,
			is_mandatory: step.is_mandatory ? 1 : 0,
			status: "not_started",
			required_fields: step.required_fields ?? null,
			require_document: step.require_document ?? 1 ? 1 : 0
		};
	});
}
/**
* Persist a built stage snapshot (company-scoped, idempotent per RFQ).
* Separated from the pure builder so the builder stays testable without a DB.
* Not wired into RFQ creation in B1 — provided for controlled use/testing.
*/
async function persistRfqWorkflowStages(db, stages) {
	if (stages.length === 0) return 0;
	const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	let written = 0;
	for (const s of stages) {
		await db.prepare(`INSERT OR IGNORE INTO rfq_workflow_stages
         (id, company_id, rfq_id, workflow_template_id, workflow_template_step_id,
          stage_sequence, stage_name, stage_slug, owning_department_id, owning_role_id,
          assigned_user_id, duration_days, is_parallel, parallel_group, is_mandatory,
          status, required_fields, require_document, entered_at, started_at, completed_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?, ?)`).bind(s.id, s.company_id, s.rfq_id, s.workflow_template_id, s.workflow_template_step_id, s.stage_sequence, s.stage_name, s.stage_slug, s.owning_department_id, s.owning_role_id, s.assigned_user_id, s.duration_days, s.is_parallel, s.parallel_group, s.is_mandatory, s.status, s.required_fields ?? null, s.require_document ?? 1 ? 1 : 0, ts, ts).run();
		written++;
	}
	return written;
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
async function snapshotRfqWorkflowStages(db, companyId, rfqId, templateId, options = {}) {
	if (((await db.prepare(`SELECT COUNT(*) AS c FROM rfq_workflow_stages WHERE company_id = ? AND rfq_id = ?`).bind(companyId, rfqId).first())?.c ?? 0) > 0) return {
		written: 0,
		templateId: templateId ?? null,
		alreadyExisted: true
	};
	if (!templateId) return {
		written: 0,
		templateId: null,
		alreadyExisted: false
	};
	const template = await db.prepare(`SELECT id, company_id, name FROM workflow_templates WHERE id = ?`).bind(templateId).first();
	if (!template) return {
		written: 0,
		templateId,
		alreadyExisted: false
	};
	if (template.company_id !== companyId) throw new Error(`snapshotRfqWorkflowStages: company isolation violation — template ${templateId} belongs to ${template.company_id}, RFQ belongs to ${companyId}`);
	const { results: steps } = await db.prepare(`SELECT * FROM workflow_template_steps WHERE template_id = ? ORDER BY sequence, department_name`).bind(templateId).all();
	return {
		written: await persistRfqWorkflowStages(db, buildRfqWorkflowStages({
			id: template.id,
			company_id: template.company_id,
			name: template.name ?? void 0,
			steps: steps ?? []
		}, {
			id: rfqId,
			company_id: companyId
		}, options)),
		templateId,
		alreadyExisted: false
	};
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
function projectScreenKey(stage, templateScreenKeyByStepId) {
	const provenance = stage.workflow_template_step_id ? templateScreenKeyByStepId[stage.workflow_template_step_id] : void 0;
	if (provenance) return provenance;
	if (stage.is_parallel === 1) return "document_review";
	return "document_review";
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
function projectSnapshotToWorkflowSteps(stages, options = {}) {
	const screenKeyMap = options.templateScreenKeyByStepId ?? {};
	const steps = stages.slice().sort((a, b) => {
		if (a.stage_sequence !== b.stage_sequence) return a.stage_sequence - b.stage_sequence;
		const da = a.owning_department_id ?? "";
		const db = b.owning_department_id ?? "";
		return da < db ? -1 : da > db ? 1 : 0;
	}).map((s) => ({
		id: s.id,
		template_id: s.workflow_template_id ?? "",
		department_id: s.owning_department_id ?? "",
		department_name: s.stage_name,
		sequence: s.stage_sequence,
		duration_days: s.duration_days,
		is_parallel: s.is_parallel,
		parallel_group: s.parallel_group,
		is_mandatory: s.is_mandatory,
		screen_key: projectScreenKey(s, screenKeyMap),
		workflow_template_step_id: s.workflow_template_step_id,
		required_fields: s.required_fields ?? null,
		require_document: s.require_document ?? 1
	}));
	const byTemplateStepId = {};
	for (const s of steps) if (s.workflow_template_step_id) byTemplateStepId[s.workflow_template_step_id] = s.id;
	const mapCurrentStepId = (templateStepId, currentSequence) => {
		if (steps.length === 0) return null;
		if (templateStepId && byTemplateStepId[templateStepId]) return byTemplateStepId[templateStepId];
		if (templateStepId && steps.some((s) => s.id === templateStepId)) return templateStepId;
		if (currentSequence != null) {
			const atSeq = steps.filter((s) => s.sequence === currentSequence).sort((a, b) => a.department_id.localeCompare(b.department_id));
			if (atSeq.length > 0) return atSeq[0].id;
		}
		return null;
	};
	return {
		steps,
		mapCurrentStepId
	};
}
/**
* Load and project an RFQ's snapshot for runtime use (B3). Returns null when the
* RFQ has NO snapshot — the caller must then fall back to the existing live-template
* path (per-RFQ strangler-fig migration).
*
* Company-scoped throughout: a Company A snapshot can never be read for Company B.
*/
async function getRfqWorkflowStageSteps(db, companyId, rfqId) {
	const stages = await getRfqWorkflowStages(db, companyId, rfqId);
	if (stages.length === 0) return null;
	const templateStepIds = stages.map((s) => s.workflow_template_step_id).filter((x) => !!x);
	const screenKeyByStepId = {};
	if (templateStepIds.length > 0) {
		const placeholders = templateStepIds.map(() => "?").join(",");
		try {
			const { results } = await db.prepare(`SELECT id, screen_key FROM workflow_template_steps WHERE id IN (${placeholders})`).bind(...templateStepIds).all();
			for (const r of results || []) if (r.screen_key) screenKeyByStepId[r.id] = r.screen_key;
		} catch {}
	}
	return projectSnapshotToWorkflowSteps(stages, { templateScreenKeyByStepId: screenKeyByStepId });
}
/** Read an RFQ's workflow-stage snapshot, company-scoped, ordered by sequence. */
async function getRfqWorkflowStages(db, companyId, rfqId) {
	const { results } = await db.prepare(`SELECT id, company_id, rfq_id, workflow_template_id, workflow_template_step_id,
            stage_sequence, stage_name, stage_slug, owning_department_id, owning_role_id,
            assigned_user_id, duration_days, is_parallel, parallel_group, is_mandatory, status,
            required_fields, require_document
       FROM rfq_workflow_stages
      WHERE company_id = ? AND rfq_id = ?
      ORDER BY stage_sequence ASC, owning_department_id ASC`).bind(companyId, rfqId).all();
	return results || [];
}
//#endregion
export { rfq_workflow_stages_exports as n, getRfqWorkflowStageSteps as t };
