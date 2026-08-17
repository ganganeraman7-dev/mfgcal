globalThis.process ??= {};
globalThis.process.env ??= {};
import { i as listMilestoneRequirements } from "./milestone-readiness-requirement-service_BETd1VN8.mjs";
import { n as batchResolveEffectiveRules, s as resolveEffectiveRules, t as DEFAULT_EFFECTIVE_RULES } from "./milestone-readiness-rule-service_Cnq-7DA7.mjs";
//#region src/lib/project-instance/milestone-readiness-engine.ts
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
async function calculateMilestoneReadiness(db, companyId, projectId, milestoneTaskId) {
	const milestoneTask = await db.prepare(`SELECT id, project_id, company_id, is_milestone FROM project_tasks WHERE id = ? AND company_id = ?`).bind(milestoneTaskId, companyId).first();
	if (!milestoneTask) return {
		success: false,
		error: "Milestone task not found."
	};
	if (milestoneTask.project_id !== projectId) return {
		success: false,
		error: "Milestone task does not belong to the specified project."
	};
	if (milestoneTask.is_milestone !== 1) return {
		success: false,
		error: "The specified task is not a milestone."
	};
	if (!await db.prepare(`SELECT id, company_id FROM projects WHERE id = ? AND company_id = ?`).bind(projectId, companyId).first()) return {
		success: false,
		error: "Project not found."
	};
	const requirements = await listMilestoneRequirements(db, companyId, projectId, milestoneTaskId);
	const evaluatedAt = (/* @__PURE__ */ new Date()).toISOString();
	if (requirements.length === 0) return {
		success: true,
		data: {
			milestone_id: milestoneTaskId,
			project_id: projectId,
			configuration_state: "not_configured",
			required_total: 0,
			required_completed: 0,
			required_remaining: 0,
			readiness_percent: 0,
			is_ready: false,
			optional_total: 0,
			optional_completed: 0,
			blocking_requirements: [],
			evaluated_requirements: [],
			evaluated_at: evaluatedAt
		}
	};
	const effectiveRules = await resolveEffectiveRules(db, companyId, projectId, milestoneTaskId);
	const taskStatusMap = await batchLoadTaskStatuses(db, companyId, [...new Set(requirements.map((r) => r.required_task_id))]);
	const approvalStatusMap = await batchLoadApprovalStatuses(db, companyId, [...new Set(requirements.filter((r) => r.completion_criteria === "approved").map((r) => r.required_task_id))]);
	const evidenceStatusMap = await batchLoadEvidenceStatuses(db, companyId, [...new Set(requirements.filter((r) => r.completion_criteria === "evidence_submitted").map((r) => r.required_task_id))]);
	const evaluatedRequirements = [];
	for (const req of requirements) {
		const evaluated = evaluateRequirement(req, taskStatusMap, approvalStatusMap, evidenceStatusMap, effectiveRules);
		evaluatedRequirements.push(evaluated);
	}
	return {
		success: true,
		data: applyRulesAndComputeReadiness(evaluatedRequirements, requirements, effectiveRules, milestoneTaskId, projectId, evaluatedAt)
	};
}
/**
* Calculate readiness for all milestones in a project.
*
* Finds all tasks marked as milestones in the project, then evaluates
* readiness for each one. This is the project-level summary.
*
* Phase 11C: Uses batchResolveEffectiveRules to avoid N+1 queries for rules.
*/
async function calculateProjectMilestoneReadiness(db, companyId, projectId) {
	if (!await db.prepare(`SELECT id, company_id FROM projects WHERE id = ? AND company_id = ?`).bind(projectId, companyId).first()) return {
		success: false,
		error: "Project not found."
	};
	const milestoneIds = (await db.prepare(`SELECT id FROM project_tasks WHERE project_id = ? AND company_id = ? AND is_milestone = 1 ORDER BY sort_order ASC, sequence_no ASC`).bind(projectId, companyId).all()).results || [];
	const evaluatedAt = (/* @__PURE__ */ new Date()).toISOString();
	if (milestoneIds.length === 0) return {
		success: true,
		data: {
			project_id: projectId,
			milestones: [],
			summary: {
				total_milestones: 0,
				configured_milestones: 0,
				ready_milestones: 0,
				not_ready_milestones: 0,
				not_configured_milestones: 0
			},
			evaluated_at: evaluatedAt
		}
	};
	const allReqs = (await db.prepare(`SELECT * FROM milestone_readiness_requirements WHERE project_id = ? AND company_id = ? AND is_active = 1 ORDER BY sort_order ASC`).bind(projectId, companyId).all()).results || [];
	const reqsByMilestone = /* @__PURE__ */ new Map();
	for (const req of allReqs) {
		const existing = reqsByMilestone.get(req.milestone_task_id) || [];
		existing.push(req);
		reqsByMilestone.set(req.milestone_task_id, existing);
	}
	const milestoneIdsWithReqs = milestoneIds.filter((m) => (reqsByMilestone.get(m.id) || []).length > 0).map((m) => m.id);
	const effectiveRulesMap = milestoneIdsWithReqs.length > 0 ? await batchResolveEffectiveRules(db, companyId, projectId, milestoneIdsWithReqs) : /* @__PURE__ */ new Map();
	const allTaskIds = [...new Set(allReqs.map((r) => r.required_task_id))];
	const taskStatusMap = allTaskIds.length > 0 ? await batchLoadTaskStatuses(db, companyId, allTaskIds) : /* @__PURE__ */ new Map();
	const allApprovalTaskIds = [...new Set(allReqs.filter((r) => r.completion_criteria === "approved").map((r) => r.required_task_id))];
	const approvalStatusMap = allApprovalTaskIds.length > 0 ? await batchLoadApprovalStatuses(db, companyId, allApprovalTaskIds) : /* @__PURE__ */ new Map();
	const allEvidenceTaskIds = [...new Set(allReqs.filter((r) => r.completion_criteria === "evidence_submitted").map((r) => r.required_task_id))];
	const evidenceStatusMap = allEvidenceTaskIds.length > 0 ? await batchLoadEvidenceStatuses(db, companyId, allEvidenceTaskIds) : /* @__PURE__ */ new Map();
	const milestoneResults = [];
	for (const milestone of milestoneIds) {
		const reqs = reqsByMilestone.get(milestone.id) || [];
		if (reqs.length === 0) {
			milestoneResults.push({
				milestone_id: milestone.id,
				project_id: projectId,
				configuration_state: "not_configured",
				required_total: 0,
				required_completed: 0,
				required_remaining: 0,
				readiness_percent: 0,
				is_ready: false,
				optional_total: 0,
				optional_completed: 0,
				blocking_requirements: [],
				evaluated_requirements: [],
				evaluated_at: evaluatedAt
			});
			continue;
		}
		const effectiveRules = effectiveRulesMap.get(milestone.id) || {
			...DEFAULT_EFFECTIVE_RULES,
			requirement_weights: /* @__PURE__ */ new Map()
		};
		const evaluatedRequirements = [];
		for (const req of reqs) {
			const evaluated = evaluateRequirement(req, taskStatusMap, approvalStatusMap, evidenceStatusMap, effectiveRules);
			evaluatedRequirements.push(evaluated);
		}
		const result = applyRulesAndComputeReadiness(evaluatedRequirements, reqs, effectiveRules, milestone.id, projectId, evaluatedAt);
		milestoneResults.push(result);
	}
	const configured = milestoneResults.filter((m) => m.configuration_state === "configured");
	const notConfigured = milestoneResults.filter((m) => m.configuration_state === "not_configured");
	const ready = milestoneResults.filter((m) => m.is_ready);
	const notReady = configured.filter((m) => !m.is_ready);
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
				not_configured_milestones: notConfigured.length
			},
			evaluated_at: evaluatedAt
		}
	};
}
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
function evaluateRequirement(requirement, taskStatusMap, approvalStatusMap, evidenceStatusMap, effectiveRules) {
	const taskStatus = taskStatusMap.get(requirement.required_task_id) || "not_found";
	let isSatisfied = false;
	let reason;
	switch (requirement.completion_criteria) {
		case "completed":
			isSatisfied = taskStatus === "completed";
			if (!isSatisfied) reason = taskStatus === "not_found" ? "Execution record not found." : `Task status is '${taskStatus}', expected 'completed'.`;
			break;
		case "approved": {
			const approvalStatus = approvalStatusMap.get(requirement.required_task_id);
			isSatisfied = approvalStatus === "approved";
			if (!isSatisfied) if (!approvalStatus) reason = "No approval request found for this task.";
			else reason = `Approval status is '${approvalStatus}', expected 'approved'.`;
			break;
		}
		case "evidence_submitted": {
			const evidenceComplete = evidenceStatusMap.get(requirement.required_task_id);
			if (evidenceComplete === void 0) if ((effectiveRules?.evidence_behavior || "NOT_SATISFIED") === "SATISFIED_WHEN_EMPTY") isSatisfied = true;
			else {
				isSatisfied = false;
				reason = "No evidence requirements found for this task.";
			}
			else {
				isSatisfied = evidenceComplete === true;
				if (!isSatisfied) reason = "Required evidence has not been fully submitted.";
			}
			break;
		}
		default:
			reason = `Unknown completion criteria: ${requirement.completion_criteria}`;
			break;
	}
	return {
		requirement_id: requirement.id,
		required_task_id: requirement.required_task_id,
		requirement_type: requirement.requirement_type,
		completion_criteria: requirement.completion_criteria,
		is_satisfied: isSatisfied,
		current_execution_state: taskStatus,
		reason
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
function identifyBlockingRequirements(evaluatedRequirements, effectiveRules) {
	return evaluatedRequirements.filter((r) => r.requirement_type === "required" && !r.is_satisfied).map((r) => ({
		requirement_id: r.requirement_id,
		required_task_id: r.required_task_id,
		requirement_type: r.requirement_type,
		completion_criteria: r.completion_criteria,
		current_execution_state: r.current_execution_state,
		reason_not_satisfied: r.reason || "Requirement not satisfied."
	}));
}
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
function applyRulesAndComputeReadiness(evaluatedRequirements, requirements, effectiveRules, milestoneTaskId, projectId, evaluatedAt) {
	const requiredReqs = evaluatedRequirements.filter((r) => r.requirement_type === "required");
	const optionalReqs = evaluatedRequirements.filter((r) => r.requirement_type === "optional");
	const requiredTotal = requiredReqs.length;
	const optionalTotal = optionalReqs.length;
	const optionalCompleted = optionalReqs.filter((r) => r.is_satisfied).length;
	let percentageReqs;
	if (effectiveRules.optional_behavior === "INCLUDE_IN_PERCENTAGE") percentageReqs = evaluatedRequirements;
	else percentageReqs = requiredReqs;
	let totalWeight = 0;
	let satisfiedWeight = 0;
	let hasCustomWeights = false;
	for (const evalReq of percentageReqs) {
		const weight = effectiveRules.requirement_weights.get(evalReq.requirement_id) || 1;
		if (weight !== 1) hasCustomWeights = true;
		totalWeight += weight;
		if (evalReq.is_satisfied) satisfiedWeight += weight;
	}
	let readinessPercent;
	if (totalWeight > 0) if (hasCustomWeights) readinessPercent = Math.round(satisfiedWeight / totalWeight * 1e4) / 100;
	else readinessPercent = Math.round(satisfiedWeight / totalWeight * 100);
	else readinessPercent = 0;
	const requiredCompleted = requiredReqs.filter((r) => r.is_satisfied).length;
	const requiredRemaining = requiredTotal - requiredCompleted;
	let isReady;
	if (requiredTotal === 0 && effectiveRules.optional_behavior !== "INCLUDE_IN_PERCENTAGE") isReady = false;
	else if (effectiveRules.completion_policy === "THRESHOLD") isReady = readinessPercent >= effectiveRules.readiness_threshold;
	else isReady = requiredTotal > 0 && requiredRemaining === 0;
	const blockingRequirements = identifyBlockingRequirements(evaluatedRequirements, effectiveRules);
	return {
		milestone_id: milestoneTaskId,
		project_id: projectId,
		configuration_state: "configured",
		required_total: requiredTotal,
		required_completed: requiredCompleted,
		required_remaining: requiredRemaining,
		readiness_percent: readinessPercent,
		is_ready: isReady,
		optional_total: optionalTotal,
		optional_completed: optionalCompleted,
		blocking_requirements: blockingRequirements,
		evaluated_requirements: evaluatedRequirements,
		evaluated_at: evaluatedAt
	};
}
/**
* Batch-load task statuses for multiple task IDs.
* Returns a Map of task_id → RequirementExecutionState.
* Tasks not found in the database will not appear in the map.
*/
async function batchLoadTaskStatuses(db, companyId, taskIds) {
	const statusMap = /* @__PURE__ */ new Map();
	if (taskIds.length === 0) return statusMap;
	const placeholders = taskIds.map(() => "?").join(",");
	const result = await db.prepare(`SELECT id, status FROM project_tasks WHERE company_id = ? AND id IN (${placeholders})`).bind(companyId, ...taskIds).all();
	for (const row of result.results || []) statusMap.set(row.id, row.status);
	return statusMap;
}
/**
* Batch-load approval statuses for multiple task IDs.
* Returns a Map of task_id → latest approval status string ('pending' | 'approved' | 'rejected').
* Only the LATEST approval request per task is considered.
*/
async function batchLoadApprovalStatuses(db, companyId, taskIds) {
	const statusMap = /* @__PURE__ */ new Map();
	if (taskIds.length === 0) return statusMap;
	const placeholders = taskIds.map(() => "?").join(",");
	const result = await db.prepare(`SELECT task_id, status, ROW_NUMBER() OVER (PARTITION BY task_id ORDER BY requested_at DESC) as rn
     FROM activity_approval_requests
     WHERE company_id = ? AND task_id IN (${placeholders})`).bind(companyId, ...taskIds).all();
	for (const row of result.results || []) if (row.rn === 1) statusMap.set(row.task_id, row.status);
	return statusMap;
}
/**
* Batch-load evidence completion status for multiple task IDs.
* Returns a Map of task_id → boolean (true = all required evidence satisfied).
* A task with zero required evidence items is considered complete (true).
*/
async function batchLoadEvidenceStatuses(db, companyId, taskIds) {
	const statusMap = /* @__PURE__ */ new Map();
	if (taskIds.length === 0) return statusMap;
	const placeholders = taskIds.map(() => "?").join(",");
	const result = await db.prepare(`SELECT task_id,
            SUM(CASE WHEN is_required = 1 THEN 1 ELSE 0 END) as required_total,
            SUM(CASE WHEN is_required = 1 AND is_satisfied = 1 THEN 1 ELSE 0 END) as required_satisfied
     FROM activity_evidence_requirements
     WHERE company_id = ? AND task_id IN (${placeholders})
     GROUP BY task_id`).bind(companyId, ...taskIds).all();
	for (const row of result.results || []) {
		const isComplete = (row.required_total || 0) === 0 || (row.required_satisfied || 0) >= (row.required_total || 0);
		statusMap.set(row.task_id, isComplete);
	}
	return statusMap;
}
//#endregion
export { calculateProjectMilestoneReadiness as n, calculateMilestoneReadiness as t };
