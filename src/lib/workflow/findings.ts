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

export const VALID_FEASIBILITY = ['yes', 'no', 'conditional'] as const;
export const VALID_RISK_LEVEL = ['low', 'medium', 'high'] as const;

export type Feasibility = (typeof VALID_FEASIBILITY)[number];
export type RiskLevel = (typeof VALID_RISK_LEVEL)[number];

export interface RawFindings {
  feasibility?: string | null;
  risk_level?: string | null;
  recommendation?: string | null;
}

export interface NormalizedFindings {
  feasibility: Feasibility | null;
  risk_level: RiskLevel | null;
  recommendation: string | null;
}

/**
 * Normalize raw (form) findings to valid enum values or null.
 * - Trims + lowercases the enumerated fields.
 * - Invalid or empty enum values become null (never throws — the DB CHECK is the
 *   hard backstop; completion gating is what turns "missing" into a blocker).
 * - recommendation is trimmed; empty string becomes null.
 */
export function normalizeFindings(raw: RawFindings): NormalizedFindings {
  const f = (raw.feasibility ?? '').toString().trim().toLowerCase();
  const r = (raw.risk_level ?? '').toString().trim().toLowerCase();
  const rec = (raw.recommendation ?? '').toString().trim();
  return {
    feasibility: (VALID_FEASIBILITY as readonly string[]).includes(f) ? (f as Feasibility) : null,
    risk_level: (VALID_RISK_LEVEL as readonly string[]).includes(r) ? (r as RiskLevel) : null,
    recommendation: rec.length > 0 ? rec : null,
  };
}

/**
 * Compute the EFFECTIVE findings for a completion attempt.
 * The effective value is the value submitted in THIS request OR the value already
 * persisted on the task (from an earlier start / save_findings). This lets a
 * reviewer who saved findings earlier complete without re-entering them, while
 * still blocking completion when a finding was never recorded.
 */
export function effectiveFindings(
  submitted: NormalizedFindings,
  existing: RawFindings | null | undefined
): NormalizedFindings {
  const existingNorm = normalizeFindings(existing ?? {});
  return {
    feasibility: submitted.feasibility ?? existingNorm.feasibility,
    risk_level: submitted.risk_level ?? existingNorm.risk_level,
    recommendation: submitted.recommendation ?? existingNorm.recommendation,
  };
}

export interface FindingsGateResult {
  ok: boolean;
  /** Human-readable names of the missing required findings (e.g. ['Feasibility','Risk']). */
  missing: string[];
}

/**
 * THE B4 STRUCTURED-FINDINGS COMPLETION GATE.
 *
 * A department task can only be COMPLETED when ALL THREE findings are present:
 *   feasibility present AND risk_level present AND recommendation present.
 *
 * This is ONE HALF of the overall completion gate. The other half — the existing
 * required-document rule — is enforced separately and unchanged. The overall gate is:
 *
 *   Cannot complete:
 *     feasibility missing OR risk missing OR recommendation missing OR required document missing
 *   Can complete:
 *     all three findings present AND existing document requirement satisfied
 */
export function checkFindingsGate(eff: NormalizedFindings): FindingsGateResult {
  const missing: string[] = [];
  if (!eff.feasibility) missing.push('Feasibility');
  if (!eff.risk_level) missing.push('Risk');
  if (!eff.recommendation) missing.push('Recommendation');
  return { ok: missing.length === 0, missing };
}

// ═══════════════════════════════════════════════════════════════════════════
// PHASE B5 — Department specialization + configurable completion + quote-ready
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Controlled vocabulary of structured-finding field tokens a workflow step may
 * require. This is INTENTIONALLY small and fixed — NOT a generic form builder.
 * A template step's required_fields is a JSON array of these tokens only.
 */
export const CORE_FIELD_TOKENS = ['feasibility', 'risk_level', 'recommendation'] as const;
export const SPECIALIZED_FIELD_TOKENS = ['tooling_required', 'lead_time_risk', 'sourcing_cost_risk'] as const;
export const SUPPORTED_FIELD_TOKENS = [...CORE_FIELD_TOKENS, ...SPECIALIZED_FIELD_TOKENS] as const;

export type FieldToken = (typeof SUPPORTED_FIELD_TOKENS)[number];

/** Human-readable labels for UI rendering + gate messages. */
export const FIELD_LABELS: Record<FieldToken, string> = {
  feasibility: 'Feasibility',
  risk_level: 'Risk',
  recommendation: 'Recommendation',
  tooling_required: 'Tooling Required',
  lead_time_risk: 'Lead Time Risk',
  sourcing_cost_risk: 'Sourcing Cost Risk',
};

/** Allowed values per enumerated field (recommendation is free text → no enum). */
export const FIELD_ENUMS: Record<Exclude<FieldToken, 'recommendation'>, readonly string[]> = {
  feasibility: VALID_FEASIBILITY,
  risk_level: VALID_RISK_LEVEL,
  tooling_required: ['yes', 'no'],
  lead_time_risk: ['low', 'medium', 'high'],
  sourcing_cost_risk: ['low', 'medium', 'high'],
};

export const VALID_TOOLING_REQUIRED = ['yes', 'no'] as const;

export interface RawSpecializedFindings {
  tooling_required?: string | null;
  lead_time_risk?: string | null;
  sourcing_cost_risk?: string | null;
}
export interface NormalizedSpecializedFindings {
  tooling_required: 'yes' | 'no' | null;
  lead_time_risk: RiskLevel | null;
  sourcing_cost_risk: RiskLevel | null;
}

/** Normalize specialized findings to valid enum values or null (mirrors normalizeFindings). */
export function normalizeSpecializedFindings(raw: RawSpecializedFindings): NormalizedSpecializedFindings {
  const norm = (v: string | null | undefined, allowed: readonly string[]) => {
    const s = (v ?? '').toString().trim().toLowerCase();
    return allowed.includes(s) ? s : null;
  };
  return {
    tooling_required: norm(raw.tooling_required, VALID_TOOLING_REQUIRED) as 'yes' | 'no' | null,
    lead_time_risk: norm(raw.lead_time_risk, VALID_RISK_LEVEL) as RiskLevel | null,
    sourcing_cost_risk: norm(raw.sourcing_cost_risk, VALID_RISK_LEVEL) as RiskLevel | null,
  };
}

export interface ParsedRequiredFields {
  /** Recognized, supported field tokens (deduped, in canonical order). */
  fields: FieldToken[];
  /** Tokens that were present but are NOT in the controlled vocabulary. */
  invalid: string[];
  /** True when config was provided (non-empty). False → use B4 default. */
  configured: boolean;
}

/**
 * Parse a step's required_fields config (JSON array string) into a validated token
 * set. Unsupported tokens are rejected (collected in `invalid`, never silently kept).
 * NULL / '' / '[]' / malformed → configured:false so callers apply the B4 default.
 */
export function parseRequiredFields(raw: string | null | undefined): ParsedRequiredFields {
  if (raw == null || raw === '') return { fields: [], invalid: [], configured: false };
  let arr: unknown;
  try {
    arr = JSON.parse(raw);
  } catch {
    return { fields: [], invalid: [], configured: false };
  }
  if (!Array.isArray(arr)) return { fields: [], invalid: [], configured: false };
  const seen = new Set<string>();
  const invalid: string[] = [];
  for (const item of arr) {
    const tok = String(item).trim().toLowerCase();
    if (!tok) continue;
    if ((SUPPORTED_FIELD_TOKENS as readonly string[]).includes(tok)) seen.add(tok);
    else invalid.push(tok);
  }
  // Canonical order (core first, then specialized).
  const fields = SUPPORTED_FIELD_TOKENS.filter((t) => seen.has(t)) as FieldToken[];
  return { fields, invalid, configured: seen.size > 0 || arr.length > 0 };
}

/**
 * Serialize a set of tokens to the canonical required_fields JSON string. Drops
 * unsupported tokens. Returns null when empty (→ B4 default). Used by the template editor.
 */
export function serializeRequiredFields(tokens: string[] | null | undefined): string | null {
  if (!tokens || tokens.length === 0) return null;
  const seen = new Set(tokens.map((t) => String(t).trim().toLowerCase()));
  const fields = SUPPORTED_FIELD_TOKENS.filter((t) => seen.has(t));
  return fields.length > 0 ? JSON.stringify(fields) : null;
}

/** The complete set of finding values on a task (core + specialized), for gating. */
export interface AllFindingValues extends NormalizedFindings, NormalizedSpecializedFindings {}

/**
 * Read a field token's value from a combined findings object.
 * recommendation is "present" when non-empty; enumerated fields when non-null.
 */
function fieldValuePresent(token: FieldToken, values: Partial<AllFindingValues>): boolean {
  const v = (values as any)[token];
  if (token === 'recommendation') return typeof v === 'string' && v.trim().length > 0;
  return v != null && v !== '';
}

export interface CompletionGateResult {
  ok: boolean;
  /** Human-readable labels of missing required fields. */
  missing: string[];
  /** The effective required field tokens applied (after B4-default fallback). */
  requiredFields: FieldToken[];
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
export function checkCompletionGate(
  requiredFieldsConfig: string | null | undefined,
  values: Partial<AllFindingValues>,
): CompletionGateResult {
  const parsed = parseRequiredFields(requiredFieldsConfig);
  const required: FieldToken[] = parsed.configured
    ? parsed.fields
    : [...CORE_FIELD_TOKENS];
  const missing = required.filter((t) => !fieldValuePresent(t, values)).map((t) => FIELD_LABELS[t]);
  return { ok: missing.length === 0, missing, requiredFields: required };
}

// ─── Management Quote-Ready roll-up (deterministic) ──────────────────────────

/** A stage row (snapshot) as needed by the quote-ready roll-up. */
export interface QuoteReadyStageInput {
  stage_name: string;
  is_mandatory: number;
  required_fields?: string | null;
  require_document?: number | null;
  /** Task status for this stage's department, if a task exists. */
  task_status?: string | null;
  /** Task findings (core + specialized), if a task exists. */
  findings?: Partial<AllFindingValues> | null;
  /** Whether the stage's required document (if any) is satisfied. */
  document_satisfied?: boolean;
}

export interface QuoteReadyResult {
  ready: boolean;
  /** Ordered, human-readable blocking reasons when not ready (empty when ready). */
  reasons: string[];
  /** Positive confirmations when ready (for the READY panel). */
  confirmations: string[];
}

const COMPLETED_STATUSES = new Set(['completed']);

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
export function computeQuoteReady(stages: QuoteReadyStageInput[]): QuoteReadyResult {
  const reasons: string[] = [];
  const mandatory = stages.filter((s) => (s.is_mandatory ?? 1) === 1);

  for (const s of mandatory) {
    const status = s.task_status ?? null;
    const complete = status != null && COMPLETED_STATUSES.has(status);
    if (!complete) {
      reasons.push(`${s.stage_name} review incomplete`);
      // If the review isn't complete, still surface a "no" feasibility if already recorded.
    }
    const findings = s.findings ?? {};
    if ((findings as any).feasibility === 'no') {
      reasons.push(`${s.stage_name} feasibility is "No"`);
    }
    // Missing required structured findings (per frozen config / B4 default).
    const gate = checkCompletionGate(s.required_fields, findings);
    if (!gate.ok) {
      reasons.push(`${s.stage_name} missing required finding: ${gate.missing.join(', ')}`);
    }
    // Document requirement, where the caller supplied its satisfaction state.
    if ((s.require_document ?? 1) === 1 && s.document_satisfied === false) {
      reasons.push(`${s.stage_name} missing required document`);
    }
  }

  if (mandatory.length === 0) {
    reasons.push('No mandatory review stages defined');
  }

  const ready = reasons.length === 0;
  const confirmations = ready
    ? [
        'All required reviews complete',
        'No "No" feasibility',
        'No required findings missing',
        'No blocking issue',
      ]
    : [];
  return { ready, reasons, confirmations };
}
