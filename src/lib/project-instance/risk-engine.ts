/**
 * Project Risk Engine — Core Task-Level Risk Detection
 * Phase 12A: Foundation layer
 *
 * Architecture:
 *   - Pure calculation engine (deterministic: same inputs → same output)
 *   - Float-based classification: severity derived from CPM data
 *   - Batch-oriented: evaluates all tasks in one pass (no N+1)
 *   - Persistence layer: create/update/resolve risk assessments
 *
 * Consumes (read-only):
 *   - project_tasks data (status, dates, float, critical path)
 *   - projects data (deadline, status)
 *
 * Does NOT:
 *   - Modify frozen engines (scheduling, dependency, readiness)
 *   - Send notifications (deferred to Phase 12F)
 *   - Trigger schedule recalculation
 *   - Propagate through dependencies (deferred to Phase 12B)
 */

import type {
  RiskLevel,
  RiskSource,
  RiskEntityType,
  RiskDetail,
  RiskEvaluation,
  RiskAssessment,
  ProjectRiskSummary,
  RiskEntityReference,
  RiskDriver,
  TaskRiskInput,
  ProjectRiskInput,
  RiskThresholdConfig,
  PersistRiskInput,
  RiskEvaluationResult,
} from './risk-types';

import {
  DEFAULT_RISK_THRESHOLDS,
  RISK_LEVEL_ORDER,
  maxRiskLevel,
  maxRiskLevelFromArray,
} from './risk-types';

import type { ServiceResult } from './types';

import {
  buildProjectGraph,
  propagateRiskThroughGraph,
  mergePropagatatedRisksIntoEvaluations,
} from './risk-propagation-engine';
import type { PropagationConfig } from './risk-propagation-engine';

import { evaluateProjectMilestoneRisks } from './milestone-risk-engine';
import type { MilestoneRiskConfig } from './milestone-risk-engine';

// ─── Utility ──────────────────────────────────────────────────────────────────

function generateId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(21));
  return Array.from(bytes).map(b => b.toString(36)).join('').slice(0, 21);
}

function nowISO(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

/**
 * Calculate calendar days between two dates.
 * Returns positive if target is in the past (overdue).
 */
function daysBetween(dateStr: string, referenceDate: string): number {
  const d1 = new Date(dateStr);
  const d2 = new Date(referenceDate);
  const diffMs = d2.getTime() - d1.getTime();
  return Math.floor(diffMs / (1000 * 60 * 60 * 24));
}

/**
 * Get today's date as YYYY-MM-DD string.
 * Accepts optional override for deterministic testing.
 */
function getToday(overrideDate?: string): string {
  if (overrideDate) return overrideDate;
  return new Date().toISOString().slice(0, 10);
}

// ─── Task Risk Evaluation (Pure Calculation) ──────────────────────────────────

/**
 * Evaluate risk for a single task.
 *
 * Classification logic:
 *   1. Completed/skipped tasks → no risk (NONE)
 *   2. Blocked tasks → risk based on blocking duration
 *   3. Overdue tasks → float-based severity:
 *      - overdue_days > total_float → immediate project impact → elevated
 *      - is_critical → always elevated (zero float = any delay impacts project)
 *   4. Approaching deadline → warning-level risk
 *
 * @param task - Task data from project_tasks table
 * @param today - Current date (YYYY-MM-DD) for deterministic testing
 * @param config - Risk threshold configuration
 * @returns RiskEvaluation with all detected risks
 */
export function evaluateTaskRisk(
  task: TaskRiskInput,
  today: string,
  config: RiskThresholdConfig = DEFAULT_RISK_THRESHOLDS,
): RiskEvaluation {
  const risks: RiskDetail[] = [];

  // Completed or skipped tasks have no risk
  if (task.status === 'completed' || task.status === 'skipped') {
    return {
      entity_type: 'task',
      entity_id: task.id,
      risk_level: 'none',
      risks: [],
      highest_risk: null,
    };
  }

  // ─── Blocked Task Detection ─────────────────────────────────────────
  if (task.status === 'blocked') {
    const level = classifyBlockedRisk(task);
    risks.push({
      source: 'blocked_task',
      level,
      reason: `Task "${task.task_name}" is blocked`,
      impact_description: task.is_critical
        ? 'Critical path task is blocked — direct project schedule impact'
        : 'Task is blocked and cannot progress',
      forecast_impact_days: null, // Unknown until unblocked
      assessment_data: {
        is_critical: task.is_critical === 1,
        total_float: task.total_float,
      },
    });
  }

  // ─── Overdue Task Detection ─────────────────────────────────────────
  if (task.planned_finish && task.status !== 'blocked') {
    const overdueDays = daysBetween(task.planned_finish, today);

    if (overdueDays > 0) {
      // Task is overdue
      const level = classifyOverdueRisk(overdueDays, task, config);
      const source: RiskSource = task.is_critical === 1 ? 'critical_path_delay' : 'overdue_task';

      risks.push({
        source,
        level,
        reason: buildOverdueReason(task, overdueDays),
        impact_description: buildOverdueImpact(task, overdueDays),
        forecast_impact_days: overdueDays,
        assessment_data: {
          overdue_days: overdueDays,
          total_float: task.total_float,
          free_float: task.free_float,
          is_critical: task.is_critical === 1,
          planned_finish: task.planned_finish,
          float_consumed: overdueDays > task.total_float,
        },
      });
    } else if (overdueDays >= -config.approaching_deadline_days && overdueDays <= 0) {
      // Task approaching deadline (within N days)
      // Only flag if not yet started or insufficient progress
      if (task.status === 'not_started' || (task.status === 'in_progress' && task.actual_start === null)) {
        const daysRemaining = Math.abs(overdueDays);
        risks.push({
          source: 'approaching_deadline',
          level: classifyApproachingRisk(daysRemaining, task, config),
          reason: `Task "${task.task_name}" is due in ${daysRemaining} day${daysRemaining !== 1 ? 's' : ''} but has not started`,
          impact_description: task.is_critical
            ? 'Critical path task approaching deadline without progress'
            : null,
          forecast_impact_days: null,
          assessment_data: {
            days_remaining: daysRemaining,
            is_critical: task.is_critical === 1,
            status: task.status,
          },
        });
      }
    }
  }

  // ─── Forecast Variance Detection ────────────────────────────────────
  if (task.baseline_finish && task.planned_finish) {
    const baselineVarianceDays = daysBetween(task.baseline_finish, task.planned_finish);
    if (baselineVarianceDays > 0 && task.status !== 'completed' && task.status !== 'skipped') {
      // Current schedule is later than baseline
      const level = classifyForecastVarianceRisk(baselineVarianceDays, task, config);
      if (RISK_LEVEL_ORDER[level] > RISK_LEVEL_ORDER['none']) {
        risks.push({
          source: 'forecast_variance',
          level,
          reason: `Task "${task.task_name}" finish slipped ${baselineVarianceDays} day${baselineVarianceDays !== 1 ? 's' : ''} from baseline`,
          impact_description: `Baseline finish: ${task.baseline_finish}, Current planned: ${task.planned_finish}`,
          forecast_impact_days: baselineVarianceDays,
          assessment_data: {
            baseline_finish: task.baseline_finish,
            planned_finish: task.planned_finish,
            variance_days: baselineVarianceDays,
            is_critical: task.is_critical === 1,
          },
        });
      }
    }
  }

  // ─── Build Final Evaluation ─────────────────────────────────────────
  const riskLevel = maxRiskLevelFromArray(risks.map(r => r.level));
  const highestRisk = risks.length > 0
    ? risks.reduce((max, r) => RISK_LEVEL_ORDER[r.level] > RISK_LEVEL_ORDER[max.level] ? r : max, risks[0])
    : null;

  return {
    entity_type: 'task',
    entity_id: task.id,
    risk_level: riskLevel,
    risks,
    highest_risk: highestRisk,
  };
}

// ─── Classification Functions (Float-Based) ───────────────────────────────────

/**
 * Classify overdue risk using float-based logic.
 *
 * Key insight: A task overdue by N days with M days of total float:
 *   - If N > M: float is consumed → immediate downstream/project impact
 *   - If N <= M: float absorbs the delay → lower risk
 *   - Critical path tasks (float = 0): any delay is immediate impact
 */
function classifyOverdueRisk(
  overdueDays: number,
  task: TaskRiskInput,
  config: RiskThresholdConfig,
): RiskLevel {
  const floatRemaining = task.total_float - overdueDays;

  // Critical path: zero float means any overdue is immediately impactful
  if (task.is_critical === 1) {
    if (overdueDays >= config.critical_overdue_days) return 'critical';
    if (overdueDays >= config.medium_overdue_days) return 'high';
    return 'medium'; // Any overdue on critical path = at minimum MEDIUM
  }

  // Non-critical: use float consumption as primary signal
  if (overdueDays >= config.critical_overdue_days) return 'critical';
  if (overdueDays >= config.high_overdue_days_absolute) return 'high';

  // Float exhausted: downstream tasks now impacted
  if (floatRemaining < 0) {
    return overdueDays >= config.medium_overdue_days ? 'high' : 'medium';
  }

  // Float still available: delay absorbed
  if (overdueDays >= config.medium_overdue_days) return 'medium';
  return 'low';
}

/**
 * Classify blocked task risk.
 * Critical path blocked = HIGH (immediate schedule impact).
 * Non-critical blocked = MEDIUM (potential future impact).
 */
function classifyBlockedRisk(task: TaskRiskInput): RiskLevel {
  if (task.is_critical === 1) return 'high';
  if (task.total_float <= 0) return 'high'; // No buffer even if not formally critical
  return 'medium';
}

/**
 * Classify approaching deadline risk.
 * Critical path + not started + 1 day remaining = HIGH
 * Non-critical + not started + 3 days = LOW
 */
function classifyApproachingRisk(
  daysRemaining: number,
  task: TaskRiskInput,
  config: RiskThresholdConfig,
): RiskLevel {
  if (task.is_critical === 1) {
    if (daysRemaining <= 1) return 'high';
    return 'medium';
  }
  if (daysRemaining <= 1) return 'medium';
  return 'low';
}

/**
 * Classify forecast variance (baseline drift) risk.
 * Significant variance on critical path = concern.
 */
function classifyForecastVarianceRisk(
  varianceDays: number,
  task: TaskRiskInput,
  config: RiskThresholdConfig,
): RiskLevel {
  if (task.is_critical === 1) {
    if (varianceDays >= config.high_overdue_days_absolute) return 'high';
    if (varianceDays >= config.medium_overdue_days) return 'medium';
    return 'low';
  }
  // Non-critical: only flag significant variance
  if (varianceDays >= config.high_overdue_days_absolute) return 'medium';
  if (varianceDays >= config.medium_overdue_days) return 'low';
  return 'none';
}

// ─── Reason Builders ──────────────────────────────────────────────────────────

function buildOverdueReason(task: TaskRiskInput, overdueDays: number): string {
  const pathLabel = task.is_critical === 1 ? ' (critical path)' : '';
  return `Task "${task.task_name}"${pathLabel} is ${overdueDays} day${overdueDays !== 1 ? 's' : ''} overdue`;
}

function buildOverdueImpact(task: TaskRiskInput, overdueDays: number): string {
  if (task.is_critical === 1) {
    return `Critical path delay of ${overdueDays} day${overdueDays !== 1 ? 's' : ''} — direct project completion impact`;
  }
  if (overdueDays > task.total_float) {
    const excessDays = overdueDays - task.total_float;
    return `Float exhausted by ${excessDays} day${excessDays !== 1 ? 's' : ''} — downstream tasks now impacted`;
  }
  return `${task.total_float - overdueDays} day${(task.total_float - overdueDays) !== 1 ? 's' : ''} of float remaining — delay currently absorbed`;
}

// ─── Batch Evaluation ─────────────────────────────────────────────────────────

/**
 * Evaluate risk for all tasks in a project.
 * Batch operation — single pass, no N+1.
 *
 * @param tasks - All project tasks (pre-loaded in batch)
 * @param today - Current date for deterministic evaluation
 * @param config - Risk threshold configuration
 * @returns Array of risk evaluations for all tasks
 */
export function evaluateAllTaskRisks(
  tasks: TaskRiskInput[],
  today: string,
  config: RiskThresholdConfig = DEFAULT_RISK_THRESHOLDS,
): RiskEvaluation[] {
  return tasks.map(task => evaluateTaskRisk(task, today, config));
}

/**
 * Build a project risk summary from task-level evaluations.
 * Phase 12A: simple aggregation from task risks only.
 * Phase 12B-12D will add dependency propagation and milestone aggregation.
 *
 * Note: This is the in-memory variant used by evaluateProjectRisk().
 * Entity names are not available here (no DB access), so entity references
 * use entity_id as the name. The full getProjectRiskSummary() resolves names.
 */
export function buildProjectRiskSummary(
  projectId: string,
  evaluations: RiskEvaluation[],
  today: string,
): ProjectRiskSummary {
  const taskEvals = evaluations.filter(e => e.entity_type === 'task');
  const milestoneEvals = evaluations.filter(e => e.entity_type === 'milestone');

  const tasksAtRisk = taskEvals.filter(e => e.risk_level !== 'none').length;
  const milestonesAtRisk = milestoneEvals.filter(e => e.risk_level !== 'none').length;

  // Count by level
  const allRisks = evaluations.flatMap(e => e.risks);
  const criticalRisks = allRisks.filter(r => r.level === 'critical').length;
  const highRisks = allRisks.filter(r => r.level === 'high').length;
  const mediumRisks = allRisks.filter(r => r.level === 'medium').length;
  const lowRisks = allRisks.filter(r => r.level === 'low').length;

  // Overall project risk = max of all entity risk levels
  const overallRiskLevel = maxRiskLevelFromArray(evaluations.map(e => e.risk_level));

  // Top risks: highest severity first, limit to 5
  const topRisks = allRisks
    .filter(r => r.level !== 'none')
    .sort((a, b) => RISK_LEVEL_ORDER[b.level] - RISK_LEVEL_ORDER[a.level])
    .slice(0, 5);

  const riskExplanation = buildProjectRiskExplanation(
    overallRiskLevel, tasksAtRisk, milestonesAtRisk, criticalRisks, highRisks, topRisks
  );

  // Phase 12D: source categorization
  const taskRiskCount = allRisks.filter(r => TASK_RISK_SOURCES.has(r.source)).length;
  const dependencyRiskCount = allRisks.filter(r => DEPENDENCY_RISK_SOURCES.has(r.source)).length;
  const milestoneRiskCount = allRisks.filter(r => MILESTONE_RISK_SOURCES.has(r.source)).length;

  // Phase 12D: highest risk entities (from evaluations, without DB names)
  const highestRiskEntities: RiskEntityReference[] = evaluations
    .filter(e => e.risk_level !== 'none')
    .sort((a, b) => {
      const levelDiff = RISK_LEVEL_ORDER[b.risk_level] - RISK_LEVEL_ORDER[a.risk_level];
      if (levelDiff !== 0) return levelDiff;
      return b.risks.length - a.risks.length;
    })
    .slice(0, 5)
    .map(e => ({
      entity_type: e.entity_type,
      entity_id: e.entity_id,
      entity_name: e.entity_id, // No DB access — use ID as placeholder
      risk_level: e.risk_level,
      risk_count: e.risks.length,
      primary_source: e.highest_risk?.source || e.risks[0]?.source || 'overdue_task' as RiskSource,
    }));

  // Phase 12D: primary risk drivers (from top risks with evaluation context)
  const primaryRiskDrivers: RiskDriver[] = [];
  for (const evaluation of evaluations) {
    if (evaluation.risk_level === 'none') continue;
    for (const risk of evaluation.risks) {
      primaryRiskDrivers.push({
        source: risk.source,
        level: risk.level,
        reason: risk.reason,
        entity_type: evaluation.entity_type,
        entity_id: evaluation.entity_id,
        entity_name: evaluation.entity_id, // No DB access — use ID as placeholder
        impact_description: risk.impact_description,
        forecast_impact_days: risk.forecast_impact_days,
      });
    }
  }
  primaryRiskDrivers.sort((a, b) => RISK_LEVEL_ORDER[b.level] - RISK_LEVEL_ORDER[a.level]);
  const boundedDrivers = primaryRiskDrivers.slice(0, 5);

  return {
    project_id: projectId,
    overall_risk_level: overallRiskLevel,
    tasks_at_risk: tasksAtRisk,
    milestones_at_risk: milestonesAtRisk,
    critical_risks: criticalRisks,
    high_risks: highRisks,
    medium_risks: mediumRisks,
    low_risks: lowRisks,
    top_risks: topRisks,
    risk_explanation: riskExplanation,
    evaluated_at: today,
    // Phase 12D fields
    is_at_risk: overallRiskLevel !== 'none',
    total_active_risks: allRisks.length,
    task_risk_count: taskRiskCount,
    dependency_risk_count: dependencyRiskCount,
    milestone_risk_count: milestoneRiskCount,
    highest_risk_entities: highestRiskEntities,
    primary_risk_drivers: boundedDrivers,
  };
}

function buildProjectRiskExplanation(
  level: RiskLevel,
  tasksAtRisk: number,
  milestonesAtRisk: number,
  criticalRisks: number,
  highRisks: number,
  topRisks: RiskDetail[],
): string {
  if (level === 'none') return 'No active risks detected. Project execution is on track.';

  const parts: string[] = [];

  if (criticalRisks > 0) {
    parts.push(`${criticalRisks} critical risk${criticalRisks !== 1 ? 's' : ''}`);
  }
  if (highRisks > 0) {
    parts.push(`${highRisks} high risk${highRisks !== 1 ? 's' : ''}`);
  }
  if (tasksAtRisk > 0) {
    parts.push(`${tasksAtRisk} task${tasksAtRisk !== 1 ? 's' : ''} at risk`);
  }
  if (milestonesAtRisk > 0) {
    parts.push(`${milestonesAtRisk} milestone${milestonesAtRisk !== 1 ? 's' : ''} at risk`);
  }

  let explanation = `Project risk: ${level.toUpperCase()}. `;
  explanation += parts.join(', ') + '.';

  // Add top risk reason
  if (topRisks.length > 0) {
    explanation += ` Primary concern: ${topRisks[0].reason}.`;
  }

  return explanation;
}

// ─── Persistence Layer ────────────────────────────────────────────────────────

/**
 * Persist risk evaluations to the database.
 * Uses INSERT OR REPLACE with deduplication index (entity+source while active).
 *
 * Strategy:
 *   1. For each detected risk: upsert (create if new, update level if changed)
 *   2. For each previously active risk no longer detected: resolve it
 *
 * @param db - D1 database handle
 * @param companyId - Company isolation
 * @param projectId - Project scope
 * @param evaluations - Risk evaluations from calculateAllTaskRisks()
 * @returns Counts of new, updated, and resolved risks
 */
export async function persistRiskEvaluations(
  db: D1Database,
  companyId: string,
  projectId: string,
  evaluations: RiskEvaluation[],
): Promise<RiskEvaluationResult> {
  const now = nowISO();
  let newRisks = 0;
  let updatedRisks = 0;
  let resolvedRisks = 0;

  // 1. Batch-load all currently active risks for this project
  const existingResult = await db.prepare(
    `SELECT id, entity_type, entity_id, risk_source, risk_level
     FROM project_risk_assessments
     WHERE project_id = ? AND company_id = ? AND is_active = 1`
  ).bind(projectId, companyId).all<{
    id: string;
    entity_type: string;
    entity_id: string;
    risk_source: string;
    risk_level: string;
  }>();
  const existingRisks = existingResult.results || [];

  // Build lookup map: "entity_type:entity_id:source" → existing risk
  const existingMap = new Map<string, { id: string; risk_level: string }>();
  for (const row of existingRisks) {
    const key = `${row.entity_type}:${row.entity_id}:${row.risk_source}`;
    existingMap.set(key, { id: row.id, risk_level: row.risk_level });
  }

  // Track which existing risks are still active
  const stillActiveKeys = new Set<string>();

  // 2. Process each evaluation
  const statements: D1PreparedStatement[] = [];

  for (const evaluation of evaluations) {
    for (const risk of evaluation.risks) {
      const key = `${evaluation.entity_type}:${evaluation.entity_id}:${risk.source}`;
      stillActiveKeys.add(key);

      const existing = existingMap.get(key);
      if (!existing) {
        // New risk — insert
        const id = generateId();
        statements.push(
          db.prepare(
            `INSERT INTO project_risk_assessments
             (id, company_id, project_id, entity_type, entity_id, risk_level, risk_source,
              risk_reason, impact_description, forecast_impact_days, detected_at,
              is_active, assessed_by, assessment_data, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'system', ?, ?, ?)`
          ).bind(
            id, companyId, projectId,
            evaluation.entity_type, evaluation.entity_id,
            risk.level, risk.source,
            risk.reason, risk.impact_description || null,
            risk.forecast_impact_days || null, now,
            risk.assessment_data ? JSON.stringify(risk.assessment_data) : null,
            now, now
          )
        );
        newRisks++;
      } else if (existing.risk_level !== risk.level) {
        // Existing risk level changed — update
        statements.push(
          db.prepare(
            `UPDATE project_risk_assessments
             SET risk_level = ?, risk_reason = ?, impact_description = ?,
                 forecast_impact_days = ?, assessment_data = ?, updated_at = ?
             WHERE id = ?`
          ).bind(
            risk.level, risk.reason, risk.impact_description || null,
            risk.forecast_impact_days || null,
            risk.assessment_data ? JSON.stringify(risk.assessment_data) : null,
            now, existing.id
          )
        );
        updatedRisks++;
      }
      // If same level, no action needed (idempotent)
    }
  }

  // 3. Resolve risks that are no longer active
  for (const [key, existing] of existingMap) {
    if (!stillActiveKeys.has(key)) {
      statements.push(
        db.prepare(
          `UPDATE project_risk_assessments
           SET is_active = 0, resolved_at = ?, updated_at = ?
           WHERE id = ?`
        ).bind(now, now, existing.id)
      );
      resolvedRisks++;
    }
  }

  // 4. Execute in batches (D1 limit: 100 statements per batch)
  const BATCH_SIZE = 100;
  for (let i = 0; i < statements.length; i += BATCH_SIZE) {
    const batch = statements.slice(i, i + BATCH_SIZE);
    await db.batch(batch);
  }

  return {
    project_id: projectId,
    evaluations,
    new_risks: newRisks,
    updated_risks: updatedRisks,
    resolved_risks: resolvedRisks,
    evaluated_at: now,
  };
}

// ─── Query Functions ──────────────────────────────────────────────────────────

/**
 * Get all active risk assessments for a project.
 */
export async function getActiveRisks(
  db: D1Database,
  companyId: string,
  projectId: string,
): Promise<ServiceResult<RiskAssessment[]>> {
  try {
    const result = await db.prepare(
      `SELECT * FROM project_risk_assessments
       WHERE project_id = ? AND company_id = ? AND is_active = 1
       ORDER BY
         CASE risk_level
           WHEN 'critical' THEN 5
           WHEN 'high' THEN 4
           WHEN 'medium' THEN 3
           WHEN 'low' THEN 2
           ELSE 1
         END DESC,
         detected_at ASC`
    ).bind(projectId, companyId).all<RiskAssessment>();

    return { success: true, data: result.results || [] };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return { success: false, error: `Failed to get active risks: ${message}` };
  }
}

/**
 * Get risk assessments for a specific entity (task, milestone, or project).
 */
export async function getEntityRisks(
  db: D1Database,
  companyId: string,
  entityType: RiskEntityType,
  entityId: string,
): Promise<ServiceResult<RiskAssessment[]>> {
  try {
    const result = await db.prepare(
      `SELECT * FROM project_risk_assessments
       WHERE entity_type = ? AND entity_id = ? AND company_id = ? AND is_active = 1
       ORDER BY
         CASE risk_level
           WHEN 'critical' THEN 5
           WHEN 'high' THEN 4
           WHEN 'medium' THEN 3
           WHEN 'low' THEN 2
           ELSE 1
         END DESC`
    ).bind(entityType, entityId, companyId).all<RiskAssessment>();

    return { success: true, data: result.results || [] };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return { success: false, error: `Failed to get entity risks: ${message}` };
  }
}

/**
 * Get risk history for a project (active + resolved).
 */
export async function getRiskHistory(
  db: D1Database,
  companyId: string,
  projectId: string,
  options?: { limit?: number; offset?: number },
): Promise<ServiceResult<RiskAssessment[]>> {
  try {
    const limit = options?.limit ?? 50;
    const offset = options?.offset ?? 0;

    const result = await db.prepare(
      `SELECT * FROM project_risk_assessments
       WHERE project_id = ? AND company_id = ?
       ORDER BY detected_at DESC
       LIMIT ? OFFSET ?`
    ).bind(projectId, companyId, limit, offset).all<RiskAssessment>();

    return { success: true, data: result.results || [] };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return { success: false, error: `Failed to get risk history: ${message}` };
  }
}

// ─── Full Evaluation Orchestrator ─────────────────────────────────────────────

/**
 * Full project risk evaluation: load tasks, evaluate, propagate, milestone risks, persist.
 *
 * This is the main entry point for risk evaluation.
 * Called by:
 *   - API endpoint (POST /api/project-risk/evaluate)
 *   - Event-driven triggers (task status change)
 *   - Cron job (daily time-based check)
 *
 * Steps:
 *   1. Verify project + load tasks (single batch query)
 *   2. Evaluate all tasks for direct risks (Phase 12A)
 *   3. Load dependencies + build graph using EXISTING dependency engine (Phase 12B)
 *   4. Propagate risk through dependency graph (BFS, attenuated)
 *   5. Evaluate milestone risks from readiness state (Phase 12C)
 *   6. Merge all evaluations + persist results (batched writes)
 *
 * @param db - D1 database handle
 * @param companyId - Company isolation
 * @param projectId - Project to evaluate
 * @param options - Optional: override date, config, propagation config, milestone risk config
 * @returns Evaluation result with risk counts and details
 */
export async function evaluateProjectRisk(
  db: D1Database,
  companyId: string,
  projectId: string,
  options?: { today?: string; config?: RiskThresholdConfig; propagationConfig?: PropagationConfig; milestoneRiskConfig?: MilestoneRiskConfig },
): Promise<ServiceResult<RiskEvaluationResult>> {
  try {
    const today = options?.today ?? getToday();
    const config = options?.config ?? DEFAULT_RISK_THRESHOLDS;

    // 1. Verify project exists and belongs to company
    const project = await db.prepare(
      `SELECT id, company_id, status, planned_start_date, planned_end_date,
              deadline, progress_percentage, total_tasks, completed_tasks
       FROM projects WHERE id = ? AND company_id = ?`
    ).bind(projectId, companyId).first<ProjectRiskInput>();

    if (!project) {
      return { success: false, error: 'Project not found or access denied' };
    }

    // Completed/cancelled/archived projects don't need risk evaluation
    if (['completed', 'cancelled', 'archived'].includes(project.status)) {
      // Resolve all active risks
      await db.prepare(
        `UPDATE project_risk_assessments
         SET is_active = 0, resolved_at = ?, updated_at = ?
         WHERE project_id = ? AND company_id = ? AND is_active = 1`
      ).bind(nowISO(), nowISO(), projectId, companyId).run();

      return {
        success: true,
        data: {
          project_id: projectId,
          evaluations: [],
          new_risks: 0,
          updated_risks: 0,
          resolved_risks: 0,
          evaluated_at: today,
        },
      };
    }

    // 2. Batch-load all project tasks (single query, no N+1)
    const tasksResult = await db.prepare(
      `SELECT id, task_name, status, is_milestone, is_critical,
              total_float, free_float, planned_start, planned_finish,
              actual_start, actual_finish, baseline_start, baseline_finish,
              estimated_duration_days
       FROM project_tasks
       WHERE project_id = ? AND company_id = ?
       ORDER BY sequence_no ASC`
    ).bind(projectId, companyId).all<TaskRiskInput>();
    const tasks = tasksResult.results || [];

    // 3. Evaluate all tasks in a single pass
    const evaluations = evaluateAllTaskRisks(tasks, today, config);

    // 4. Dependency risk propagation (Phase 12B)
    //    Load dependencies (single query) → build graph → propagate → merge
    const depsResult = await db.prepare(
      `SELECT id, predecessor_task_id, successor_task_id, dependency_type, lag_days
       FROM project_task_dependencies
       WHERE project_id = ? AND company_id = ?`
    ).bind(projectId, companyId).all<{
      id: string;
      predecessor_task_id: string;
      successor_task_id: string;
      dependency_type: string;
      lag_days: number;
    }>();
    const dependencies = depsResult.results || [];

    let finalEvaluations = evaluations;

    if (dependencies.length > 0) {
      // Build task map for the propagation engine
      const taskMap = new Map<string, TaskRiskInput>();
      for (const task of tasks) {
        taskMap.set(task.id, task);
      }

      // Build graph using EXISTING dependency-graph.ts buildGraphFromData()
      const taskIds = tasks.map(t => t.id);
      const graph = buildProjectGraph(taskIds, dependencies);

      // Propagate risks through the dependency graph
      const propagationResult = propagateRiskThroughGraph(
        graph, evaluations, taskMap, options?.propagationConfig
      );

      // Merge propagated risks into evaluations
      if (propagationResult.tasks_affected > 0) {
        finalEvaluations = mergePropagatatedRisksIntoEvaluations(evaluations, propagationResult);
      }
    }

    // 5. Milestone risk evaluation (Phase 12C)
    //    Calls Phase 11 readiness engine (batch) → classifies readiness as risk → merges into evaluations
    const milestoneRiskResult = await evaluateProjectMilestoneRisks(
      db, companyId, projectId, options?.milestoneRiskConfig
    );

    if (milestoneRiskResult.success && milestoneRiskResult.data && milestoneRiskResult.data.length > 0) {
      finalEvaluations = [...finalEvaluations, ...milestoneRiskResult.data];
    }

    // 6. Persist results (batched writes)
    const result = await persistRiskEvaluations(db, companyId, projectId, finalEvaluations);

    return { success: true, data: result };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return { success: false, error: `Risk evaluation failed: ${message}` };
  }
}

/**
 * Get project risk summary from persisted assessments.
 * Fast read-only operation — no recalculation.
 *
 * Phase 12D: Enhanced with source categorization, entity references, and risk drivers.
 * Maximum 2 queries: active risks + entity names.
 */
export async function getProjectRiskSummary(
  db: D1Database,
  companyId: string,
  projectId: string,
): Promise<ServiceResult<ProjectRiskSummary>> {
  try {
    // Verify project exists
    const project = await db.prepare(
      `SELECT id FROM projects WHERE id = ? AND company_id = ?`
    ).bind(projectId, companyId).first<{ id: string }>();

    if (!project) {
      return { success: false, error: 'Project not found or access denied' };
    }

    // Get active risks (single batch query)
    const risksResult = await db.prepare(
      `SELECT entity_type, entity_id, risk_level, risk_source, risk_reason,
              impact_description, forecast_impact_days
       FROM project_risk_assessments
       WHERE project_id = ? AND company_id = ? AND is_active = 1
       ORDER BY
         CASE risk_level
           WHEN 'critical' THEN 5
           WHEN 'high' THEN 4
           WHEN 'medium' THEN 3
           WHEN 'low' THEN 2
           ELSE 1
         END DESC`
    ).bind(projectId, companyId).all<{
      entity_type: RiskEntityType;
      entity_id: string;
      risk_level: RiskLevel;
      risk_source: RiskSource;
      risk_reason: string;
      impact_description: string | null;
      forecast_impact_days: number | null;
    }>();
    const risks = risksResult.results || [];

    // Load entity names for referenced entities (single bounded query)
    const entityNames = await loadEntityNames(db, companyId, risks);

    // Build the enhanced summary
    const summary = buildEnhancedProjectRiskSummary(projectId, risks, entityNames);

    return { success: true, data: summary };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return { success: false, error: `Failed to get risk summary: ${message}` };
  }
}

/**
 * Get risk summaries for multiple projects in a single batch.
 * Phase 12D: Multi-project aggregation for dashboard use.
 *
 * Maximum 2 queries: active risks for all projects + entity names.
 * No N+1. Groups results in memory.
 *
 * @param db - D1 database handle
 * @param companyId - Company isolation
 * @param projectIds - Array of project IDs to summarize
 * @returns Map of project_id → ProjectRiskSummary for valid projects
 */
export async function getMultiProjectRiskSummary(
  db: D1Database,
  companyId: string,
  projectIds: string[],
): Promise<ServiceResult<Record<string, ProjectRiskSummary>>> {
  try {
    if (projectIds.length === 0) {
      return { success: true, data: {} };
    }

    // 1. Validate that requested projects belong to the company (single query)
    const placeholders = projectIds.map(() => '?').join(',');
    const validProjectsResult = await db.prepare(
      `SELECT id FROM projects WHERE id IN (${placeholders}) AND company_id = ?`
    ).bind(...projectIds, companyId).all<{ id: string }>();
    const validProjectIds = new Set((validProjectsResult.results || []).map(r => r.id));

    if (validProjectIds.size === 0) {
      return { success: true, data: {} };
    }

    // 2. Load active risks for all valid projects (single IN query)
    const validIds = [...validProjectIds];
    const riskPlaceholders = validIds.map(() => '?').join(',');
    const risksResult = await db.prepare(
      `SELECT project_id, entity_type, entity_id, risk_level, risk_source, risk_reason,
              impact_description, forecast_impact_days
       FROM project_risk_assessments
       WHERE company_id = ? AND project_id IN (${riskPlaceholders}) AND is_active = 1
       ORDER BY
         CASE risk_level
           WHEN 'critical' THEN 5
           WHEN 'high' THEN 4
           WHEN 'medium' THEN 3
           WHEN 'low' THEN 2
           ELSE 1
         END DESC`
    ).bind(companyId, ...validIds).all<{
      project_id: string;
      entity_type: RiskEntityType;
      entity_id: string;
      risk_level: RiskLevel;
      risk_source: RiskSource;
      risk_reason: string;
      impact_description: string | null;
      forecast_impact_days: number | null;
    }>();
    const allRisks = risksResult.results || [];

    // 3. Group risks by project_id
    const risksByProject = new Map<string, Array<{
      entity_type: RiskEntityType;
      entity_id: string;
      risk_level: RiskLevel;
      risk_source: RiskSource;
      risk_reason: string;
      impact_description: string | null;
      forecast_impact_days: number | null;
    }>>();

    for (const projectId of validIds) {
      risksByProject.set(projectId, []);
    }
    for (const risk of allRisks) {
      const projectRisks = risksByProject.get(risk.project_id);
      if (projectRisks) {
        projectRisks.push(risk);
      }
    }

    // 4. Load entity names for all referenced entities across all projects (single query)
    const entityNames = await loadEntityNames(db, companyId, allRisks);

    // 5. Build summaries for each project
    const results: Record<string, ProjectRiskSummary> = {};
    for (const [projectId, projectRisks] of risksByProject) {
      results[projectId] = buildEnhancedProjectRiskSummary(projectId, projectRisks, entityNames);
    }

    return { success: true, data: results };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return { success: false, error: `Failed to get multi-project risk summary: ${message}` };
  }
}

// ─── Phase 12D: Internal Aggregation Helpers ──────────────────────────────────

/** Risk sources that count as task-origin risks */
const TASK_RISK_SOURCES: Set<RiskSource> = new Set([
  'overdue_task',
  'approaching_deadline',
  'blocked_task',
  'critical_path_delay',
  'forecast_variance',
]);

/** Risk sources that count as dependency-origin risks */
const DEPENDENCY_RISK_SOURCES: Set<RiskSource> = new Set([
  'dependency_delay',
]);

/** Risk sources that count as milestone-origin risks */
const MILESTONE_RISK_SOURCES: Set<RiskSource> = new Set([
  'milestone_readiness',
]);

/**
 * Load entity names for a set of risk records (single bounded query).
 * Returns a Map of entity_id → entity_name.
 */
async function loadEntityNames(
  db: D1Database,
  companyId: string,
  risks: Array<{ entity_type: RiskEntityType; entity_id: string }>,
): Promise<Map<string, string>> {
  const nameMap = new Map<string, string>();
  if (risks.length === 0) return nameMap;

  // Collect unique entity IDs (tasks and milestones both stored in project_tasks)
  const entityIds = [...new Set(risks.map(r => r.entity_id))];
  if (entityIds.length === 0) return nameMap;

  // Single bounded query — safe IN clause
  const placeholders = entityIds.map(() => '?').join(',');
  const result = await db.prepare(
    `SELECT id, task_name FROM project_tasks
     WHERE id IN (${placeholders}) AND company_id = ?`
  ).bind(...entityIds, companyId).all<{ id: string; task_name: string }>();

  for (const row of (result.results || [])) {
    nameMap.set(row.id, row.task_name);
  }

  return nameMap;
}

/**
 * Build the enhanced ProjectRiskSummary from risk records and entity names.
 * Pure computation — no DB access.
 */
function buildEnhancedProjectRiskSummary(
  projectId: string,
  risks: Array<{
    entity_type: RiskEntityType;
    entity_id: string;
    risk_level: RiskLevel;
    risk_source: RiskSource;
    risk_reason: string;
    impact_description: string | null;
    forecast_impact_days: number | null;
  }>,
  entityNames: Map<string, string>,
): ProjectRiskSummary {
  // ─── Existing aggregation (unchanged) ───────────────────────────────
  const taskRisks = risks.filter(r => r.entity_type === 'task');
  const milestoneRisks = risks.filter(r => r.entity_type === 'milestone');

  const tasksAtRisk = new Set(taskRisks.map(r => r.entity_id)).size;
  const milestonesAtRisk = new Set(milestoneRisks.map(r => r.entity_id)).size;

  const criticalRisks = risks.filter(r => r.risk_level === 'critical').length;
  const highRisks = risks.filter(r => r.risk_level === 'high').length;
  const mediumRisks = risks.filter(r => r.risk_level === 'medium').length;
  const lowRisks = risks.filter(r => r.risk_level === 'low').length;

  const overallRiskLevel = risks.length > 0
    ? maxRiskLevelFromArray(risks.map(r => r.risk_level))
    : 'none' as RiskLevel;

  // Top 5 risks (existing field)
  const topRisks: RiskDetail[] = risks.slice(0, 5).map(r => ({
    source: r.risk_source,
    level: r.risk_level,
    reason: r.risk_reason,
    impact_description: r.impact_description,
    forecast_impact_days: r.forecast_impact_days,
  }));

  const riskExplanation = buildProjectRiskExplanation(
    overallRiskLevel, tasksAtRisk, milestonesAtRisk, criticalRisks, highRisks, topRisks
  );

  // ─── Phase 12D: Source categorization ─────────────────────────────────
  const taskRiskCount = risks.filter(r => TASK_RISK_SOURCES.has(r.risk_source)).length;
  const dependencyRiskCount = risks.filter(r => DEPENDENCY_RISK_SOURCES.has(r.risk_source)).length;
  const milestoneRiskCount = risks.filter(r => MILESTONE_RISK_SOURCES.has(r.risk_source)).length;

  // ─── Phase 12D: Highest risk entities ─────────────────────────────────
  const highestRiskEntities = buildHighestRiskEntities(risks, entityNames);

  // ─── Phase 12D: Primary risk drivers ──────────────────────────────────
  const primaryRiskDrivers = buildPrimaryRiskDrivers(risks, entityNames);

  return {
    project_id: projectId,
    overall_risk_level: overallRiskLevel,
    tasks_at_risk: tasksAtRisk,
    milestones_at_risk: milestonesAtRisk,
    critical_risks: criticalRisks,
    high_risks: highRisks,
    medium_risks: mediumRisks,
    low_risks: lowRisks,
    top_risks: topRisks,
    risk_explanation: riskExplanation,
    evaluated_at: nowISO(),
    // Phase 12D fields
    is_at_risk: overallRiskLevel !== 'none',
    total_active_risks: risks.length,
    task_risk_count: taskRiskCount,
    dependency_risk_count: dependencyRiskCount,
    milestone_risk_count: milestoneRiskCount,
    highest_risk_entities: highestRiskEntities,
    primary_risk_drivers: primaryRiskDrivers,
  };
}

/**
 * Build highest_risk_entities: top 5 entities carrying the most risk.
 * Groups by entity, takes max level and primary source, sorted by severity.
 */
function buildHighestRiskEntities(
  risks: Array<{
    entity_type: RiskEntityType;
    entity_id: string;
    risk_level: RiskLevel;
    risk_source: RiskSource;
  }>,
  entityNames: Map<string, string>,
): RiskEntityReference[] {
  if (risks.length === 0) return [];

  // Group by entity_id
  const entityMap = new Map<string, {
    entity_type: RiskEntityType;
    entity_id: string;
    highest_level: RiskLevel;
    risk_count: number;
    primary_source: RiskSource;
  }>();

  for (const risk of risks) {
    const existing = entityMap.get(risk.entity_id);
    if (!existing) {
      entityMap.set(risk.entity_id, {
        entity_type: risk.entity_type,
        entity_id: risk.entity_id,
        highest_level: risk.level ?? risk.risk_level,
        risk_count: 1,
        primary_source: risk.risk_source,
      });
    } else {
      existing.risk_count++;
      const currentLevel = risk.level ?? risk.risk_level;
      if (RISK_LEVEL_ORDER[currentLevel] > RISK_LEVEL_ORDER[existing.highest_level]) {
        existing.highest_level = currentLevel;
        existing.primary_source = risk.risk_source;
      }
    }
  }

  // Sort by risk level descending, then risk count descending
  const sorted = [...entityMap.values()].sort((a, b) => {
    const levelDiff = RISK_LEVEL_ORDER[b.highest_level] - RISK_LEVEL_ORDER[a.highest_level];
    if (levelDiff !== 0) return levelDiff;
    return b.risk_count - a.risk_count;
  });

  // Return top 5
  return sorted.slice(0, 5).map(entity => ({
    entity_type: entity.entity_type,
    entity_id: entity.entity_id,
    entity_name: entityNames.get(entity.entity_id) || 'Unknown',
    risk_level: entity.highest_level,
    risk_count: entity.risk_count,
    primary_source: entity.primary_source,
  }));
}

/**
 * Build primary_risk_drivers: top 5 highest-severity risks with entity context.
 * Sorted by severity descending. Includes entity name.
 */
function buildPrimaryRiskDrivers(
  risks: Array<{
    entity_type: RiskEntityType;
    entity_id: string;
    risk_level: RiskLevel;
    risk_source: RiskSource;
    risk_reason: string;
    impact_description: string | null;
    forecast_impact_days: number | null;
  }>,
  entityNames: Map<string, string>,
): RiskDriver[] {
  if (risks.length === 0) return [];

  // Already sorted by severity descending from the query
  return risks.slice(0, 5).map(r => ({
    source: r.risk_source,
    level: r.risk_level,
    reason: r.risk_reason,
    entity_type: r.entity_type,
    entity_id: r.entity_id,
    entity_name: entityNames.get(r.entity_id) || 'Unknown',
    impact_description: r.impact_description,
    forecast_impact_days: r.forecast_impact_days,
  }));
}
