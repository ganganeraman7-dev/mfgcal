globalThis.process ??= {};
globalThis.process.env ??= {};
//#region src/lib/workflow/findings.ts
/**
* Structured Findings — Phase B4
* ==============================
* Pure, importable helpers for the THREE core structured findings recorded on a
* dynamic department task (rfq_department_tasks):
*
*   feasibility     : 'yes' | 'no' | 'conditional'
*   risk_level      : 'low' | 'medium' | 'high'
*   recommendation  : free text
*
* These helpers back the ONE dynamic department-task completion path
* (`dept_task_action` in src/pages/workspace/rfqs/[id]/index.astro). Keeping the
* normalization + completion-gate logic here (rather than inline in the .astro
* page) makes the exact rule testable via the real code path.
*
* ARCHITECTURE BOUNDARY: findings are TASK EXECUTION DATA on rfq_department_tasks.
* They do not touch workflow definition (rfq_workflow_stages / WORKFLOW_MATRIX),
* the B3 snapshot, or the document infrastructure. Documents remain the supporting
* evidence and their own completion requirement is enforced separately.
*/
var VALID_FEASIBILITY = [
	"yes",
	"no",
	"conditional"
];
var VALID_RISK_LEVEL = [
	"low",
	"medium",
	"high"
];
/**
* Normalize raw (form) findings to valid enum values or null.
* - Trims + lowercases the enumerated fields.
* - Invalid or empty enum values become null (never throws — the DB CHECK is the
*   hard backstop; completion gating is what turns "missing" into a blocker).
* - recommendation is trimmed; empty string becomes null.
*/
function normalizeFindings(raw) {
	const f = (raw.feasibility ?? "").toString().trim().toLowerCase();
	const r = (raw.risk_level ?? "").toString().trim().toLowerCase();
	const rec = (raw.recommendation ?? "").toString().trim();
	return {
		feasibility: VALID_FEASIBILITY.includes(f) ? f : null,
		risk_level: VALID_RISK_LEVEL.includes(r) ? r : null,
		recommendation: rec.length > 0 ? rec : null
	};
}
/**
* Compute the EFFECTIVE findings for a completion attempt.
* The effective value is the value submitted in THIS request OR the value already
* persisted on the task (from an earlier start / save_findings). This lets a
* reviewer who saved findings earlier complete without re-entering them, while
* still blocking completion when a finding was never recorded.
*/
function effectiveFindings(submitted, existing) {
	const existingNorm = normalizeFindings(existing ?? {});
	return {
		feasibility: submitted.feasibility ?? existingNorm.feasibility,
		risk_level: submitted.risk_level ?? existingNorm.risk_level,
		recommendation: submitted.recommendation ?? existingNorm.recommendation
	};
}
/**
* Controlled vocabulary of structured-finding field tokens a workflow step may
* require. This is INTENTIONALLY small and fixed — NOT a generic form builder.
* A template step's required_fields is a JSON array of these tokens only.
*/
var CORE_FIELD_TOKENS = [
	"feasibility",
	"risk_level",
	"recommendation"
];
var SPECIALIZED_FIELD_TOKENS = [
	"tooling_required",
	"lead_time_risk",
	"sourcing_cost_risk"
];
var SUPPORTED_FIELD_TOKENS = [...CORE_FIELD_TOKENS, ...SPECIALIZED_FIELD_TOKENS];
/** Human-readable labels for UI rendering + gate messages. */
var FIELD_LABELS = {
	feasibility: "Feasibility",
	risk_level: "Risk",
	recommendation: "Recommendation",
	tooling_required: "Tooling Required",
	lead_time_risk: "Lead Time Risk",
	sourcing_cost_risk: "Sourcing Cost Risk"
};
var VALID_TOOLING_REQUIRED = ["yes", "no"];
/** Normalize specialized findings to valid enum values or null (mirrors normalizeFindings). */
function normalizeSpecializedFindings(raw) {
	const norm = (v, allowed) => {
		const s = (v ?? "").toString().trim().toLowerCase();
		return allowed.includes(s) ? s : null;
	};
	return {
		tooling_required: norm(raw.tooling_required, VALID_TOOLING_REQUIRED),
		lead_time_risk: norm(raw.lead_time_risk, VALID_RISK_LEVEL),
		sourcing_cost_risk: norm(raw.sourcing_cost_risk, VALID_RISK_LEVEL)
	};
}
/**
* Parse a step's required_fields config (JSON array string) into a validated token
* set. Unsupported tokens are rejected (collected in `invalid`, never silently kept).
* NULL / '' / '[]' / malformed → configured:false so callers apply the B4 default.
*/
function parseRequiredFields(raw) {
	if (raw == null || raw === "") return {
		fields: [],
		invalid: [],
		configured: false
	};
	let arr;
	try {
		arr = JSON.parse(raw);
	} catch {
		return {
			fields: [],
			invalid: [],
			configured: false
		};
	}
	if (!Array.isArray(arr)) return {
		fields: [],
		invalid: [],
		configured: false
	};
	const seen = /* @__PURE__ */ new Set();
	const invalid = [];
	for (const item of arr) {
		const tok = String(item).trim().toLowerCase();
		if (!tok) continue;
		if (SUPPORTED_FIELD_TOKENS.includes(tok)) seen.add(tok);
		else invalid.push(tok);
	}
	return {
		fields: SUPPORTED_FIELD_TOKENS.filter((t) => seen.has(t)),
		invalid,
		configured: seen.size > 0 || arr.length > 0
	};
}
/**
* Serialize a set of tokens to the canonical required_fields JSON string. Drops
* unsupported tokens. Returns null when empty (→ B4 default). Used by the template editor.
*/
function serializeRequiredFields(tokens) {
	if (!tokens || tokens.length === 0) return null;
	const seen = new Set(tokens.map((t) => String(t).trim().toLowerCase()));
	const fields = SUPPORTED_FIELD_TOKENS.filter((t) => seen.has(t));
	return fields.length > 0 ? JSON.stringify(fields) : null;
}
/**
* Read a field token's value from a combined findings object.
* recommendation is "present" when non-empty; enumerated fields when non-null.
*/
function fieldValuePresent(token, values) {
	const v = values[token];
	if (token === "recommendation") return typeof v === "string" && v.trim().length > 0;
	return v != null && v !== "";
}
/**
* THE B5 CONFIG-DRIVEN COMPLETION GATE (superset of the B4 gate).
*
* Given a step's frozen required_fields config and the task's current findings,
* determine which required structured fields are missing.
*
*  - When the step HAS config (configured:true): require exactly the configured tokens.
*  - When the step has NO config (NULL/empty): fall back to the B4 default
*    (feasibility + risk_level + recommendation). This preserves B4 behavior for
*    existing tasks / snapshots created before B5 and for steps left unconfigured.
*
* The document requirement is handled separately (see require_document) and is NOT
* part of this structured-field gate — exactly as in B4.
*/
function checkCompletionGate(requiredFieldsConfig, values) {
	const parsed = parseRequiredFields(requiredFieldsConfig);
	const required = parsed.configured ? parsed.fields : [...CORE_FIELD_TOKENS];
	const missing = required.filter((t) => !fieldValuePresent(t, values)).map((t) => FIELD_LABELS[t]);
	return {
		ok: missing.length === 0,
		missing,
		requiredFields: required
	};
}
var COMPLETED_STATUSES = /* @__PURE__ */ new Set(["completed"]);
/**
* DETERMINISTIC management "Quote Ready" rule (Part 8). No AI, no percentage.
*
* Quote Ready = YES only when, across all MANDATORY review stages:
*   - every mandatory stage's task is complete,
*   - no stage has feasibility = 'no',
*   - no stage is missing a required structured finding (per its frozen config, B4 fallback),
*   - (document requirement, where known, is satisfied).
*
* Reasons are returned for every failing condition so management sees WHY.
* Non-mandatory stages are informational only and never block.
*/
function computeQuoteReady(stages) {
	const reasons = [];
	const mandatory = stages.filter((s) => (s.is_mandatory ?? 1) === 1);
	for (const s of mandatory) {
		const status = s.task_status ?? null;
		if (!(status != null && COMPLETED_STATUSES.has(status))) reasons.push(`${s.stage_name} review incomplete`);
		const findings = s.findings ?? {};
		if (findings.feasibility === "no") reasons.push(`${s.stage_name} feasibility is "No"`);
		const gate = checkCompletionGate(s.required_fields, findings);
		if (!gate.ok) reasons.push(`${s.stage_name} missing required finding: ${gate.missing.join(", ")}`);
		if ((s.require_document ?? 1) === 1 && s.document_satisfied === false) reasons.push(`${s.stage_name} missing required document`);
	}
	if (mandatory.length === 0) reasons.push("No mandatory review stages defined");
	const ready = reasons.length === 0;
	return {
		ready,
		reasons,
		confirmations: ready ? [
			"All required reviews complete",
			"No \"No\" feasibility",
			"No required findings missing",
			"No blocking issue"
		] : []
	};
}
//#endregion
export { normalizeSpecializedFindings as a, normalizeFindings as i, computeQuoteReady as n, parseRequiredFields as o, effectiveFindings as r, serializeRequiredFields as s, checkCompletionGate as t };
