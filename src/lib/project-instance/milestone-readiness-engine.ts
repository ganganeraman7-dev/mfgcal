/**
 * Milestone Readiness Engine — Deterministic Calculation Service
 *
 * Phase 11B + 11C: Calculates milestone readiness from actual project execution records,
 * Phase 11A readiness requirements, and Phase 11C configurable readiness rules.
 *
 * DESIGN PRINCIPLES:
 * - Deterministic: Same inputs always produce the same output.
 * - Industry-agnostic: No awareness of T0, PPAP, SOP, automotive, etc.
 * - Uses existing execution semantics: TaskStatus, ApprovalStatus, EvidenceStatus.
 * - No manual readiness percentages. All derived from execution records.
 * - No N+1 queries. Batch-loads requirements, then batch-loads execution state.
 * - Configurable via rules (Phase 11C). Falls back to Phase 11B defaults when no rules configured.
 *
 * REQUIREMENT EVALUATION:
 * - 'completed': Task status must be 'completed'.
 * - 'approved': Most recent approval request for the task must have status 'approved'.
 * - 'evidence_submitted': All required evidence items for the task must be satisfied.
 *
 * PHASE 11C RULE APPLICATION:
 * - completion_policy: ALL_REQUIRED or THRESHOLD.
 * - readiness_threshold: Minimum percentage for is_ready (default 100).
 * - requirement_weight: Per-requirement weights (default 1 each).
 * - optional_behavior: EXCLUDE (default) or INCLUDE_IN_PERCENTAGE.
 * - evidence_behavior: NOT_SATISFIED (default) or SATISFIED_WHEN_EMPTY.
 *
 * ZERO-REQUIREMENT BEHAVIOR:
 * - Returns configuration_state = 'not_configured', is_ready = false, readiness_percent = 0.
 * - This prevents a misleading "100% ready" when nothing has been configured.
 *
 * DEFAULT BEHAVIOR (no rules):
 * - Only 'required' requirements count toward readiness_percent and is_ready.
 * - 'optional' requirements are evaluated and reported but do NOT block readiness.
 * - All required requirements must be satisfied (ALL_REQUIRED, threshold=100).
 * - Equal weight per requirement.
 * - evidence_submitted with no evidence records = not satisfied.
 *
 * DATA INTEGRITY:
 * - Company isolation enforced on all queries.
 * - Project ownership validated.
 * - Milestone ownership validated (must belong to stated project).
 * - Inactive requirements excluded.
 * - Deleted/missing execution records handled gracefully (reported as 'not_found').
 */

import type {
  MilestoneReadinessRequirement,
  MilestoneReadinessResult,
  ProjectMilestoneReadinessResult,
  EvaluatedRequirement,
  BlockingRequirementDetail,
  RequirementExecutionState,
  ReadinessConfigurationState,
  EffectiveReadinessRules,
} from './types';
import type { ServiceResult } from '../project/types';
import { listMilestoneRequirements } from './milestone-readiness-requirement-service';
import {
  resolveEffectiveRules,
  batchResolveEffectiveRules,
  DEFAULT_EFFECTIVE_RULES,
} from './milestone-readiness-rule-service';

// ─── Core Engine Functions ────────────────────────────────────────────────────

/**
 * Calculate readiness for a single milestone.
 *
 * Algorithm:
 * 1. Load all active requirements for the milestone.
 * 2. If none → return 'not_configured' result.
 * 3. Resolve effective readiness rules (Phase 11C).
 * 4. Batch-load execution state for all required_task_ids.
 * 5. Batch-load approval status for tasks with 'approved' criteria.
 * 6. Batch-load evidence status for tasks with 'evidence_submitted' criteria.
 * 7. Evaluate each requirement (applying evidence_behavior rule).
 * 8. Apply rules: weighted readiness, completion policy, threshold.
 * 9. Identify blocking requirements (unsatisfied required items).
 * 10. Return deterministic result with evaluated_at timestamp.
 */
export async function calculateMilestoneReadiness(
  db: D1Database,
  companyId: string,
  projectId: string,
  milestoneTaskId: string,
): Promise<ServiceResult<MilestoneReadinessResult>> {
  // Validate milestone belongs to the project and company
  const milestoneTask = await db.prepare(
    `SELECT id, project_id, company_id, is_milestone FROM project_tasks WHERE id = ? AND company_id = ?`
  ).bind(milestoneTaskId, companyId).first<{ id: string; project_id: string; company_id: string; is_milestone: number }>();

  if (!milestoneTask) {
    return { success: false, error: 'Milestone task not found.' };
  }

  if (milestoneTask.project_id !== projectId) {
    return { success: false, error: 'Milestone task does not belong to the specified project.' };
  }

  if (milestoneTask.is_milestone !== 1) {
    return { success: false, error: 'The specified task is not a milestone.' };
  }

  // Validate project belongs to company
  const project = await db.prepare(
    `SELECT id, company_id FROM projects WHERE id = ? AND company_id = ?`
  ).bind(projectId, companyId).first<{ id: string; company_id: string }>();

  if (!project) {
    return { success: false, error: 'Project not found.' };
  }

  // Step 1: Load all active requirements for this milestone
  const requirements = await listMilestoneRequirements(db, companyId, projectId, milestoneTaskId);

  const evaluatedAt = new Date().toISOString();

  // Step 2: If no requirements → not_configured
  if (requirements.length === 0) {
    return {
      success: true,
      data: {
        milestone_id: milestoneTaskId,
        project_id: projectId,
        configuration_state: 'not_configured',
        required_total: 0,
        required_completed: 0,
        required_remaining: 0,
        readiness_percent: 0,
        is_ready: false,
        optional_total: 0,
        optional_completed: 0,
        blocking_requirements: [],
        evaluated_requirements: [],
        evaluated_at: evaluatedAt,
      },
    };
  }

  // Step 3: Resolve effective readiness rules (Phase 11C)
  const effectiveRules = await resolveEffectiveRules(db, companyId, projectId, milestoneTaskId);

  // Step 4: Batch-load execution state for all required_task_ids
  const taskIds = [...new Set(requirements.map(r => r.required_task_id))];
  const taskStatusMap = await batchLoadTaskStatuses(db, companyId, taskIds);

  // Step 5: Batch-load approval status for tasks needing 'approved' criteria
  const approvalTaskIds = [...new Set(
    requirements
      .filter(r => r.completion_criteria === 'approved')
      .map(r => r.required_task_id)
  )];
  const approvalStatusMap = await batchLoadApprovalStatuses(db, companyId, approvalTaskIds);

  // Step 6: Batch-load evidence status for tasks needing 'evidence_submitted' criteria
  const evidenceTaskIds = [...new Set(
    requirements
      .filter(r => r.completion_criteria === 'evidence_submitted')
      .map(r => r.required_task_id)
  )];
  const evidenceStatusMap = await batchLoadEvidenceStatuses(db, companyId, evidenceTaskIds);

  // Step 7: Evaluate each requirement (with evidence_behavior rule)
  const evaluatedRequirements: EvaluatedRequirement[] = [];
  for (const req of requirements) {
    const evaluated = evaluateRequirement(req, taskStatusMap, approvalStatusMap, evidenceStatusMap, effectiveRules);
    evaluatedRequirements.push(evaluated);
  }

  // Step 8: Apply rules and compute summary
  const result = applyRulesAndComputeReadiness(
    evaluatedRequirements,
    requirements,
    effectiveRules,
    milestoneTaskId,
    projectId,
    evaluatedAt,
  );

  return { success: true, data: result };
}

/**
 * Calculate readiness for all milestones in a project.
 *
 * Finds all tasks marked as milestones in the project, then evaluates
 * readiness for each one. This is the project-level summary.
 *
 * Phase 11C: Uses batchResolveEffectiveRules to avoid N+1 queries for rules.
 */
export async function calculateProjectMilestoneReadiness(
  db: D1Database,
  companyId: string,
  projectId: string,
): Promise<ServiceResult<ProjectMilestoneReadinessResult>> {
  // Validate project belongs to company
  const project = await db.prepare(
    `SELECT id, company_id FROM projects WHERE id = ? AND company_id = ?`
  ).bind(projectId, companyId).first<{ id: string; company_id: string }>();

  if (!project) {
    return { success: false, error: 'Project not found.' };
  }

  // Load all milestone tasks for this project
  const milestoneTasks = await db.prepare(
    `SELECT id FROM project_tasks WHERE project_id = ? AND company_id = ? AND is_milestone = 1 ORDER BY sort_order ASC, sequence_no ASC`
  ).bind(projectId, companyId).all<{ id: string }>();

  const milestoneIds = milestoneTasks.results || [];

  const evaluatedAt = new Date().toISOString();

  // If no milestones in project
  if (milestoneIds.length === 0) {
    return {
      success: true,
      data: {
        project_id: projectId,
        milestones: [],
        summary: {
          total_milestones: 0,
          configured_milestones: 0,
          ready_milestones: 0,
          not_ready_milestones: 0,
          not_configured_milestones: 0,
        },
        evaluated_at: evaluatedAt,
      },
    };
  }

  // Batch-load all active requirements for the project (avoids N+1)
  const allRequirements = await db.prepare(
    `SELECT * FROM milestone_readiness_requirements WHERE project_id = ? AND company_id = ? AND is_active = 1 ORDER BY sort_order ASC`
  ).bind(projectId, companyId).all<MilestoneReadinessRequirement>();

  const allReqs = allRequirements.results || [];

  // Group requirements by milestone_task_id
  const reqsByMilestone = new Map<string, MilestoneReadinessRequirement[]>();
  for (const req of allReqs) {
    const existing = reqsByMilestone.get(req.milestone_task_id) || [];
    existing.push(req);
    reqsByMilestone.set(req.milestone_task_id, existing);
  }

  // Phase 11C: Batch-resolve effective rules for all milestones (single query)
  const milestoneIdsWithReqs = milestoneIds
    .filter(m => (reqsByMilestone.get(m.id) || []).length > 0)
    .map(m => m.id);
  const effectiveRulesMap = milestoneIdsWithReqs.length > 0
    ? await batchResolveEffectiveRules(db, companyId, projectId, milestoneIdsWithReqs)
    : new Map<string, EffectiveReadinessRules>();

  // Batch-load ALL referenced task statuses across all requirements
  const allTaskIds = [...new Set(allReqs.map(r => r.required_task_id))];
  const taskStatusMap = allTaskIds.length > 0
    ? await batchLoadTaskStatuses(db, companyId, allTaskIds)
    : new Map<string, RequirementExecutionState>();

  // Batch-load approval statuses for all 'approved' criteria tasks
  const allApprovalTaskIds = [...new Set(
    allReqs
      .filter(r => r.completion_criteria === 'approved')
      .map(r => r.required_task_id)
  )];
  const approvalStatusMap = allApprovalTaskIds.length > 0
    ? await batchLoadApprovalStatuses(db, companyId, allApprovalTaskIds)
    : new Map<string, string>();

  // Batch-load evidence statuses for all 'evidence_submitted' criteria tasks
  const allEvidenceTaskIds = [...new Set(
    allReqs
      .filter(r => r.completion_criteria === 'evidence_submitted')
      .map(r => r.required_task_id)
  )];
  const evidenceStatusMap = allEvidenceTaskIds.length > 0
    ? await batchLoadEvidenceStatuses(db, companyId, allEvidenceTaskIds)
    : new Map<string, boolean>();

  // Evaluate each milestone
  const milestoneResults: MilestoneReadinessResult[] = [];

  for (const milestone of milestoneIds) {
    const reqs = reqsByMilestone.get(milestone.id) || [];

    if (reqs.length === 0) {
      milestoneResults.push({
        milestone_id: milestone.id,
        project_id: projectId,
        configuration_state: 'not_configured',
        required_total: 0,
        required_completed: 0,
        required_remaining: 0,
        readiness_percent: 0,
        is_ready: false,
        optional_total: 0,
        optional_completed: 0,
        blocking_requirements: [],
        evaluated_requirements: [],
        evaluated_at: evaluatedAt,
      });
      continue;
    }

    // Get effective rules for this milestone (from batch resolution)
    const effectiveRules = effectiveRulesMap.get(milestone.id) || { ...DEFAULT_EFFECTIVE_RULES, requirement_weights: new Map() };

    // Evaluate requirements using pre-loaded data
    const evaluatedRequirements: EvaluatedRequirement[] = [];
    for (const req of reqs) {
      const evaluated = evaluateRequirement(req, taskStatusMap, approvalStatusMap, evidenceStatusMap, effectiveRules);
      evaluatedRequirements.push(evaluated);
    }

    // Apply rules and compute readiness
    const result = applyRulesAndComputeReadiness(
      evaluatedRequirements,
      reqs,
      effectiveRules,
      milestone.id,
      projectId,
      evaluatedAt,
    );

    milestoneResults.push(result);
  }

  // Summary
  const configured = milestoneResults.filter(m => m.configuration_state === 'configured');
  const notConfigured = milestoneResults.filter(m => m.configuration_state === 'not_configured');
  const ready = milestoneResults.filter(m => m.is_ready);
  const notReady = configured.filter(m => !m.is_ready);

  return {
    success: true,
    data: {
      project_id: projectId,
      milestones: milestoneResults,
      summary: {
        total_milestones: milestoneResults.length,
        configured_milestones: configured.length,
        ready_milestones: ready.length,
        not_ready_milestones: notReady.length,
        not_configured_milestones: notConfigured.length,
      },
      evaluated_at: evaluatedAt,
    },
  };
}

// ─── Requirement Evaluation ───────────────────────────────────────────────────

/**
 * Evaluate a single requirement against its execution state.
 *
 * Pure function: uses pre-loaded maps, no database queries.
 *
 * Evaluation logic:
 * - 'completed': Satisfied when task status = 'completed'.
 * - 'approved': Satisfied when latest approval request status = 'approved'.
 * - 'evidence_submitted': Satisfied when all required evidence is satisfied.
 *   If no evidence records exist: behavior determined by evidence_behavior rule.
 *   Default (NOT_SATISFIED): unsatisfied. SATISFIED_WHEN_EMPTY: satisfied.
 *
 * Phase 11C: Accepts optional effectiveRules for evidence_behavior configuration.
 */
export function evaluateRequirement(
  requirement: MilestoneReadinessRequirement,
  taskStatusMap: Map<string, RequirementExecutionState>,
  approvalStatusMap: Map<string, string>,
  evidenceStatusMap: Map<string, boolean>,
  effectiveRules?: EffectiveReadinessRules,
): EvaluatedRequirement {
  const taskStatus = taskStatusMap.get(requirement.required_task_id) || 'not_found';

  let isSatisfied = false;
  let reason: string | undefined;

  switch (requirement.completion_criteria) {
    case 'completed': {
      isSatisfied = taskStatus === 'completed';
      if (!isSatisfied) {
        reason = taskStatus === 'not_found'
          ? 'Execution record not found.'
          : `Task status is '${taskStatus}', expected 'completed'.`;
      }
      break;
    }
    case 'approved': {
      const approvalStatus = approvalStatusMap.get(requirement.required_task_id);
      isSatisfied = approvalStatus === 'approved';
      if (!isSatisfied) {
        if (!approvalStatus) {
          reason = 'No approval request found for this task.';
        } else {
          reason = `Approval status is '${approvalStatus}', expected 'approved'.`;
        }
      }
      break;
    }
    case 'evidence_submitted': {
      const evidenceComplete = evidenceStatusMap.get(requirement.required_task_id);
      if (evidenceComplete === undefined) {
        // No evidence records found — apply evidence_behavior rule
        const evidenceBehavior = effectiveRules?.evidence_behavior || 'NOT_SATISFIED';
        if (evidenceBehavior === 'SATISFIED_WHEN_EMPTY') {
          isSatisfied = true;
        } else {
          isSatisfied = false;
          reason = 'No evidence requirements found for this task.';
        }
      } else {
        isSatisfied = evidenceComplete === true;
        if (!isSatisfied) {
          reason = 'Required evidence has not been fully submitted.';
        }
      }
      break;
    }
    default: {
      reason = `Unknown completion criteria: ${requirement.completion_criteria}`;
      break;
    }
  }

  return {
    requirement_id: requirement.id,
    required_task_id: requirement.required_task_id,
    requirement_type: requirement.requirement_type,
    completion_criteria: requirement.completion_criteria,
    is_satisfied: isSatisfied,
    current_execution_state: taskStatus,
    reason: reason,
  };
}

/**
 * Identify blocking requirements from evaluated results.
 * A blocking requirement is one that is 'required' AND not satisfied.
 *
 * Phase 11C extension: When optional_behavior is INCLUDE_IN_PERCENTAGE and
 * completion_policy is THRESHOLD, optional requirements that are unsatisfied
 * are NOT blockers (they reduce percentage but don't individually block).
 */
export function identifyBlockingRequirements(
  evaluatedRequirements: EvaluatedRequirement[],
  effectiveRules?: EffectiveReadinessRules,
): BlockingRequirementDetail[] {
  // Under ALL_REQUIRED policy (or no rules), only unsatisfied required items block
  // Under THRESHOLD policy, unsatisfied required items still block if they prevent
  // reaching the threshold — but we report all unsatisfied required items as blockers
  // so the caller can explain "why is this not ready"
  return evaluatedRequirements
    .filter(r => r.requirement_type === 'required' && !r.is_satisfied)
    .map(r => ({
      requirement_id: r.requirement_id,
      required_task_id: r.required_task_id,
      requirement_type: r.requirement_type,
      completion_criteria: r.completion_criteria,
      current_execution_state: r.current_execution_state,
      reason_not_satisfied: r.reason || 'Requirement not satisfied.',
    }));
}

// ─── Rule Application (Phase 11C) ────────────────────────────────────────────

/**
 * Apply effective rules to evaluated requirements and compute readiness.
 *
 * Pure function: no database queries. Deterministic and testable.
 *
 * WEIGHTING:
 *   Each requirement has a weight (default 1). Readiness percent is calculated
 *   as (sum of satisfied weights) / (total weight) * 100.
 *
 * COMPLETION POLICY:
 *   - ALL_REQUIRED: is_ready = (all required requirements are satisfied)
 *   - THRESHOLD: is_ready = (readiness_percent >= readiness_threshold)
 *
 * OPTIONAL BEHAVIOR:
 *   - EXCLUDE: Optional requirements don't affect readiness_percent.
 *   - INCLUDE_IN_PERCENTAGE: Optional requirements contribute to readiness_percent
 *     (but still don't individually block under ALL_REQUIRED policy).
 *
 * ROUNDING:
 *   readiness_percent is rounded to 2 decimal places (Math.round(x * 100) / 100).
 *   This preserves precision for threshold comparisons.
 */
export function applyRulesAndComputeReadiness(
  evaluatedRequirements: EvaluatedRequirement[],
  requirements: MilestoneReadinessRequirement[],
  effectiveRules: EffectiveReadinessRules,
  milestoneTaskId: string,
  projectId: string,
  evaluatedAt: string,
): MilestoneReadinessResult {
  const requiredReqs = evaluatedRequirements.filter(r => r.requirement_type === 'required');
  const optionalReqs = evaluatedRequirements.filter(r => r.requirement_type === 'optional');

  const requiredTotal = requiredReqs.length;
  const optionalTotal = optionalReqs.length;
  const optionalCompleted = optionalReqs.filter(r => r.is_satisfied).length;

  // Determine which requirements contribute to readiness percentage
  let percentageReqs: EvaluatedRequirement[];
  if (effectiveRules.optional_behavior === 'INCLUDE_IN_PERCENTAGE') {
    percentageReqs = evaluatedRequirements; // All requirements contribute
  } else {
    percentageReqs = requiredReqs; // Only required requirements (default)
  }

  // Calculate weighted readiness
  let totalWeight = 0;
  let satisfiedWeight = 0;
  let hasCustomWeights = false;

  for (const evalReq of percentageReqs) {
    const weight = effectiveRules.requirement_weights.get(evalReq.requirement_id) || 1;
    if (weight !== 1) hasCustomWeights = true;
    totalWeight += weight;
    if (evalReq.is_satisfied) {
      satisfiedWeight += weight;
    }
  }

  // Calculate readiness percent.
  // When custom weights are used: 2-decimal precision for accurate threshold comparisons.
  // When default weights (all 1): integer rounding for Phase 11B backward compatibility.
  let readinessPercent: number;
  if (totalWeight > 0) {
    if (hasCustomWeights) {
      readinessPercent = Math.round((satisfiedWeight / totalWeight) * 10000) / 100;
    } else {
      readinessPercent = Math.round((satisfiedWeight / totalWeight) * 100);
    }
  } else {
    readinessPercent = 0;
  }

  // Count required completed (unweighted count for backward compatibility)
  const requiredCompleted = requiredReqs.filter(r => r.is_satisfied).length;
  const requiredRemaining = requiredTotal - requiredCompleted;

  // Determine is_ready based on completion policy
  let isReady: boolean;
  if (requiredTotal === 0 && effectiveRules.optional_behavior !== 'INCLUDE_IN_PERCENTAGE') {
    // No required requirements and optional not included → not ready (same as not_configured)
    isReady = false;
  } else if (effectiveRules.completion_policy === 'THRESHOLD') {
    // THRESHOLD policy: is_ready when readiness_percent >= threshold
    isReady = readinessPercent >= effectiveRules.readiness_threshold;
  } else {
    // ALL_REQUIRED policy (default): All required must be satisfied
    isReady = requiredTotal > 0 && requiredRemaining === 0;
  }

  // Identify blocking requirements
  const blockingRequirements = identifyBlockingRequirements(evaluatedRequirements, effectiveRules);

  return {
    milestone_id: milestoneTaskId,
    project_id: projectId,
    configuration_state: 'configured',
    required_total: requiredTotal,
    required_completed: requiredCompleted,
    required_remaining: requiredRemaining,
    readiness_percent: readinessPercent,
    is_ready: isReady,
    optional_total: optionalTotal,
    optional_completed: optionalCompleted,
    blocking_requirements: blockingRequirements,
    evaluated_requirements: evaluatedRequirements,
    evaluated_at: evaluatedAt,
  };
}

// ─── Batch Data Loading (No N+1) ─────────────────────────────────────────────

/**
 * Batch-load task statuses for multiple task IDs.
 * Returns a Map of task_id → RequirementExecutionState.
 * Tasks not found in the database will not appear in the map.
 */
async function batchLoadTaskStatuses(
  db: D1Database,
  companyId: string,
  taskIds: string[],
): Promise<Map<string, RequirementExecutionState>> {
  const statusMap = new Map<string, RequirementExecutionState>();

  if (taskIds.length === 0) return statusMap;

  const placeholders = taskIds.map(() => '?').join(',');
  const result = await db.prepare(
    `SELECT id, status FROM project_tasks WHERE company_id = ? AND id IN (${placeholders})`
  ).bind(companyId, ...taskIds).all<{ id: string; status: string }>();

  for (const row of (result.results || [])) {
    statusMap.set(row.id, row.status as RequirementExecutionState);
  }

  return statusMap;
}

/**
 * Batch-load approval statuses for multiple task IDs.
 * Returns a Map of task_id → latest approval status string ('pending' | 'approved' | 'rejected').
 * Only the LATEST approval request per task is considered.
 */
async function batchLoadApprovalStatuses(
  db: D1Database,
  companyId: string,
  taskIds: string[],
): Promise<Map<string, string>> {
  const statusMap = new Map<string, string>();

  if (taskIds.length === 0) return statusMap;

  const placeholders = taskIds.map(() => '?').join(',');
  const result = await db.prepare(
    `SELECT task_id, status, ROW_NUMBER() OVER (PARTITION BY task_id ORDER BY requested_at DESC) as rn
     FROM activity_approval_requests
     WHERE company_id = ? AND task_id IN (${placeholders})`
  ).bind(companyId, ...taskIds).all<{ task_id: string; status: string; rn: number }>();

  for (const row of (result.results || [])) {
    if (row.rn === 1) {
      statusMap.set(row.task_id, row.status);
    }
  }

  return statusMap;
}

/**
 * Batch-load evidence completion status for multiple task IDs.
 * Returns a Map of task_id → boolean (true = all required evidence satisfied).
 * A task with zero required evidence items is considered complete (true).
 */
async function batchLoadEvidenceStatuses(
  db: D1Database,
  companyId: string,
  taskIds: string[],
): Promise<Map<string, boolean>> {
  const statusMap = new Map<string, boolean>();

  if (taskIds.length === 0) return statusMap;

  const placeholders = taskIds.map(() => '?').join(',');
  const result = await db.prepare(
    `SELECT task_id,
            SUM(CASE WHEN is_required = 1 THEN 1 ELSE 0 END) as required_total,
            SUM(CASE WHEN is_required = 1 AND is_satisfied = 1 THEN 1 ELSE 0 END) as required_satisfied
     FROM activity_evidence_requirements
     WHERE company_id = ? AND task_id IN (${placeholders})
     GROUP BY task_id`
  ).bind(companyId, ...taskIds).all<{ task_id: string; required_total: number; required_satisfied: number }>();

  for (const row of (result.results || [])) {
    // All required evidence must be satisfied (or zero required items = complete)
    const isComplete = (row.required_total || 0) === 0 || (row.required_satisfied || 0) >= (row.required_total || 0);
    statusMap.set(row.task_id, isComplete);
  }

  return statusMap;
}
