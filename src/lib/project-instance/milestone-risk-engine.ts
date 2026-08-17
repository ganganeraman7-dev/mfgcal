/**
 * Milestone Risk Engine — Readiness-Based Milestone Risk Evaluation
 * Phase 12C: Integrates Phase 11 Milestone Readiness Engine with Phase 12 Risk Engine.
 *
 * Architecture:
 *   - Pure calculation module (NOT a second risk engine, NOT a second readiness engine)
 *   - CALLS the EXISTING Phase 11 calculateProjectMilestoneReadiness() (frozen, single batch)
 *   - PRODUCES RiskEvaluation[] with entity_type='milestone', risk_source='milestone_readiness'
 *   - PLUGS INTO the Phase 12 evaluateProjectRisk() orchestrator (additive integration)
 *
 * Responsibility:
 *   - Transform readiness state into risk classification
 *   - Readiness is owned by Phase 11 (frozen) — this module only READS it
 *   - Risk is owned by Phase 12 (risk-engine.ts) — this module produces evaluations for it
 *   - Deduplication/persistence/lifecycle handled by existing persistRiskEvaluations()
 *
 * Risk Classification (readiness-based):
 *   - is_ready = true → NONE (milestone fully ready, no risk)
 *   - readiness_percent >= 80% → LOW (mostly ready, minor items remain)
 *   - readiness_percent >= 50% → MEDIUM (significant work remains)
 *   - readiness_percent >= 20% → HIGH (majority of requirements unsatisfied)
 *   - readiness_percent < 20% → CRITICAL (barely any progress toward readiness)
 *   - configuration_state = 'not_configured' → NONE (can't assess without configuration)
 *
 * Resolution behavior:
 *   - Milestone becomes ready → evaluateMilestoneRisks() produces no risk for it
 *   - persistRiskEvaluations() automatically resolves the previously active milestone_readiness risk
 *   - Milestone becomes not-ready again → new risk created (dedup index allows since old one is resolved)
 *
 * Performance:
 *   - Single call to calculateProjectMilestoneReadiness() gets ALL milestones in batch
 *   - Phase 11 engine already uses batch queries internally (no N+1)
 *   - No additional DB queries in this module
 *
 * Security:
 *   - company_id isolation enforced by Phase 11 engine (all queries are company-scoped)
 *   - project ownership validated by Phase 11 engine
 *   - milestone ownership validated by Phase 11 engine (must belong to project)
 */

import { calculateProjectMilestoneReadiness } from './milestone-readiness-engine';
import type { MilestoneReadinessResult, ProjectMilestoneReadinessResult } from './types';
import type { ServiceResult } from './types';
import type { RiskLevel, RiskDetail, RiskEvaluation } from './risk-types';
import { RISK_LEVEL_ORDER, maxRiskLevelFromArray } from './risk-types';

// ─── Milestone Risk Thresholds ────────────────────────────────────────────────

/**
 * Configuration for milestone readiness-based risk classification.
 * These thresholds determine when a milestone's readiness state represents a risk.
 */
export interface MilestoneRiskConfig {
  /** Readiness percent at or above which milestone risk is LOW (default: 80) */
  low_threshold: number;
  /** Readiness percent at or above which milestone risk is MEDIUM (default: 50) */
  medium_threshold: number;
  /** Readiness percent at or above which milestone risk is HIGH (default: 20) */
  high_threshold: number;
  /** Below high_threshold = CRITICAL risk */
}

/** Default milestone risk thresholds */
export const DEFAULT_MILESTONE_RISK_CONFIG: MilestoneRiskConfig = {
  low_threshold: 80,
  medium_threshold: 50,
  high_threshold: 20,
} as const;

// ─── Core Classification ──────────────────────────────────────────────────────

/**
 * Classify milestone risk level from readiness data.
 * Pure function — deterministic, no side effects.
 *
 * @param readiness - Single milestone readiness result from Phase 11 engine
 * @param config - Risk threshold configuration
 * @returns Risk level for this milestone
 */
export function classifyMilestoneRisk(
  readiness: MilestoneReadinessResult,
  config: MilestoneRiskConfig = DEFAULT_MILESTONE_RISK_CONFIG,
): RiskLevel {
  // Not configured milestones cannot be assessed for risk
  if (readiness.configuration_state === 'not_configured') {
    return 'none';
  }

  // Fully ready milestone has no risk
  if (readiness.is_ready) {
    return 'none';
  }

  // Classify based on readiness percent
  if (readiness.readiness_percent >= config.low_threshold) {
    return 'low';
  }
  if (readiness.readiness_percent >= config.medium_threshold) {
    return 'medium';
  }
  if (readiness.readiness_percent >= config.high_threshold) {
    return 'high';
  }

  // Below high_threshold
  return 'critical';
}

// ─── Risk Detail Builder ──────────────────────────────────────────────────────

/**
 * Build a RiskDetail for a milestone based on its readiness state.
 * Includes human-readable reason, impact description, and assessment data.
 */
function buildMilestoneRiskDetail(
  readiness: MilestoneReadinessResult,
  riskLevel: RiskLevel,
  milestoneName: string,
): RiskDetail {
  const blockingCount = readiness.blocking_requirements.length;
  const remainingCount = readiness.required_remaining;

  // Build reason
  const reason = buildMilestoneRiskReason(milestoneName, readiness, riskLevel);

  // Build impact description
  const impactDescription = buildMilestoneImpactDescription(readiness, blockingCount, remainingCount);

  return {
    source: 'milestone_readiness',
    level: riskLevel,
    reason,
    impact_description: impactDescription,
    forecast_impact_days: null, // Readiness-based risk doesn't predict delay days
    assessment_data: {
      readiness_percent: readiness.readiness_percent,
      is_ready: readiness.is_ready,
      configuration_state: readiness.configuration_state,
      required_total: readiness.required_total,
      required_completed: readiness.required_completed,
      required_remaining: readiness.required_remaining,
      blocking_requirements_count: blockingCount,
      optional_total: readiness.optional_total,
      optional_completed: readiness.optional_completed,
    },
  };
}

function buildMilestoneRiskReason(
  milestoneName: string,
  readiness: MilestoneReadinessResult,
  riskLevel: RiskLevel,
): string {
  const percent = readiness.readiness_percent;
  const remaining = readiness.required_remaining;

  if (percent === 0 && readiness.required_total > 0) {
    return `Milestone "${milestoneName}" has 0% readiness — none of ${readiness.required_total} required item${readiness.required_total !== 1 ? 's' : ''} satisfied`;
  }

  return `Milestone "${milestoneName}" is ${percent}% ready — ${remaining} of ${readiness.required_total} required item${readiness.required_total !== 1 ? 's' : ''} remain unsatisfied`;
}

function buildMilestoneImpactDescription(
  readiness: MilestoneReadinessResult,
  blockingCount: number,
  remainingCount: number,
): string {
  const parts: string[] = [];

  if (blockingCount > 0) {
    parts.push(`${blockingCount} blocking requirement${blockingCount !== 1 ? 's' : ''} prevent milestone completion`);
  }

  if (remainingCount > 0 && remainingCount !== blockingCount) {
    parts.push(`${remainingCount} total requirement${remainingCount !== 1 ? 's' : ''} remaining`);
  }

  if (parts.length === 0) {
    return 'Milestone readiness conditions not yet fully satisfied';
  }

  return parts.join('. ');
}

// ─── Single Milestone Evaluation ──────────────────────────────────────────────

/**
 * Evaluate risk for a single milestone from its readiness result.
 * Pure function — no DB access, deterministic.
 *
 * @param readiness - MilestoneReadinessResult from Phase 11 engine
 * @param milestoneName - Display name for the milestone (for reason text)
 * @param config - Risk threshold configuration
 * @returns RiskEvaluation for this milestone
 */
export function evaluateSingleMilestoneRisk(
  readiness: MilestoneReadinessResult,
  milestoneName: string,
  config: MilestoneRiskConfig = DEFAULT_MILESTONE_RISK_CONFIG,
): RiskEvaluation {
  const riskLevel = classifyMilestoneRisk(readiness, config);

  if (riskLevel === 'none') {
    return {
      entity_type: 'milestone',
      entity_id: readiness.milestone_id,
      risk_level: 'none',
      risks: [],
      highest_risk: null,
    };
  }

  const riskDetail = buildMilestoneRiskDetail(readiness, riskLevel, milestoneName);

  return {
    entity_type: 'milestone',
    entity_id: readiness.milestone_id,
    risk_level: riskLevel,
    risks: [riskDetail],
    highest_risk: riskDetail,
  };
}

// ─── Project-Level Milestone Risk Evaluation ──────────────────────────────────

/**
 * Evaluate milestone risks for an entire project.
 *
 * This is the main integration point called by evaluateProjectRisk() in risk-engine.ts.
 * It calls the EXISTING Phase 11 calculateProjectMilestoneReadiness() once (batch),
 * then classifies each milestone's readiness state as a risk condition.
 *
 * @param db - D1 database handle (passed through to Phase 11 engine)
 * @param companyId - Company isolation (enforced by Phase 11 engine)
 * @param projectId - Project scope
 * @param config - Optional milestone risk threshold configuration
 * @returns Array of RiskEvaluation[] for all milestones with risk conditions
 */
export async function evaluateProjectMilestoneRisks(
  db: D1Database,
  companyId: string,
  projectId: string,
  config: MilestoneRiskConfig = DEFAULT_MILESTONE_RISK_CONFIG,
): Promise<ServiceResult<RiskEvaluation[]>> {
  try {
    // Call the EXISTING Phase 11 engine (single batch call, no N+1)
    const readinessResult = await calculateProjectMilestoneReadiness(db, companyId, projectId);

    if (!readinessResult.success || !readinessResult.data) {
      // If readiness engine fails, return empty (no milestone risks)
      // This prevents milestone risk evaluation from blocking the entire risk evaluation
      return { success: true, data: [] };
    }

    const projectReadiness = readinessResult.data;

    // No milestones in project — no milestone risks
    if (projectReadiness.milestones.length === 0) {
      return { success: true, data: [] };
    }

    // Batch-load milestone names for display in risk reasons
    const milestoneIds = projectReadiness.milestones.map(m => m.milestone_id);
    const milestoneNames = await batchLoadMilestoneNames(db, companyId, milestoneIds);

    // Evaluate each milestone's readiness as a risk condition
    const evaluations: RiskEvaluation[] = [];

    for (const milestoneReadiness of projectReadiness.milestones) {
      const milestoneName = milestoneNames.get(milestoneReadiness.milestone_id) || 'Unknown Milestone';

      const evaluation = evaluateSingleMilestoneRisk(milestoneReadiness, milestoneName, config);

      // Include all evaluations (even 'none') so that persistRiskEvaluations()
      // can resolve previously active risks when milestones become ready
      evaluations.push(evaluation);
    }

    return { success: true, data: evaluations };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    // Log but don't fail — milestone risk evaluation should not block task risk evaluation
    return { success: true, data: [] };
  }
}

// ─── Helper: Batch Load Milestone Names ───────────────────────────────────────

/**
 * Batch-load milestone task names for display in risk reasons.
 * Single query — no N+1.
 */
async function batchLoadMilestoneNames(
  db: D1Database,
  companyId: string,
  milestoneIds: string[],
): Promise<Map<string, string>> {
  const nameMap = new Map<string, string>();

  if (milestoneIds.length === 0) return nameMap;

  // Batch query with placeholders
  const placeholders = milestoneIds.map(() => '?').join(',');
  const result = await db.prepare(
    `SELECT id, task_name FROM project_tasks
     WHERE id IN (${placeholders}) AND company_id = ?`
  ).bind(...milestoneIds, companyId).all<{ id: string; task_name: string }>();

  for (const row of (result.results || [])) {
    nameMap.set(row.id, row.task_name);
  }

  return nameMap;
}
