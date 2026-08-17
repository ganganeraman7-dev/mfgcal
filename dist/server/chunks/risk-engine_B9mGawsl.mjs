globalThis.process ??= {};
globalThis.process.env ??= {};
import { t as buildGraphFromData } from "./dependency-graph_CprdKplO.mjs";
import { n as calculateProjectMilestoneReadiness } from "./milestone-readiness-engine_BwmWUeA8.mjs";
//#region src/lib/project-instance/risk-types.ts
/** Ordered levels for comparison */
var RISK_LEVEL_ORDER = {
	none: 0,
	low: 1,
	medium: 2,
	high: 3,
	critical: 4
};
/** Default thresholds — deterministic, no industry bias */
var DEFAULT_RISK_THRESHOLDS = {
	approaching_deadline_days: 3,
	medium_overdue_days: 3,
	high_overdue_days_absolute: 7,
	critical_overdue_days: 14
};
/**
* Get the higher of two risk levels.
*/
function maxRiskLevel(a, b) {
	return RISK_LEVEL_ORDER[a] >= RISK_LEVEL_ORDER[b] ? a : b;
}
/**
* Get the maximum risk level from an array.
* Returns 'none' for empty arrays.
*/
function maxRiskLevelFromArray(levels) {
	if (levels.length === 0) return "none";
	return levels.reduce((max, level) => maxRiskLevel(max, level), "none");
}
//#endregion
//#region src/lib/project-instance/risk-propagation-engine.ts
/**
* Risk Propagation Engine — Dependency-Based Risk Impact Analysis
* Phase 12B: Uses EXISTING dependency engine for downstream impact propagation.
*
* Architecture:
*   - IMPORTS from existing dependency-graph.ts (frozen, pure algorithms)
*   - CALLS buildGraphFromData() to construct traversable graph from loaded data
*   - WALKS successors using BFS with visited set (circular prevention)
*   - ATTENUATES risk level as it propagates downstream
*   - NO new graph engine — extends risk engine with dependency-aware analysis
*
* Data flow:
*   1. Load project dependencies via listProjectDependencies() (single query)
*   2. Feed into buildGraphFromData() → DependencyGraph
*   3. For each at-risk task, traverse successors via graph.nodes
*   4. Assign dependency_delay risk to downstream tasks (attenuated)
*   5. Return enriched RiskEvaluation[] with propagated risks
*
* Attenuation strategy:
*   Predecessor risk → Successor risk (one level lower)
*   CRITICAL → HIGH → MEDIUM → LOW → (stop)
*   Propagation stops when attenuated level reaches NONE or max depth reached.
*
* Performance:
*   - Single query for all dependencies
*   - In-memory BFS traversal (O(V+E))
*   - Visited set prevents re-processing (bounded)
*   - Max propagation depth configurable (default: 5)
*/
var DEFAULT_PROPAGATION_CONFIG = {
	max_depth: 5,
	propagate_through_completed: false,
	min_propagation_level: "low"
};
/**
* Propagate risk through the dependency graph for all at-risk tasks.
*
* Uses the EXISTING dependency graph (buildGraphFromData from dependency-graph.ts)
* to traverse successors of at-risk tasks and assign attenuated dependency_delay risks.
*
* @param graph - DependencyGraph built from existing buildGraphFromData()
* @param taskEvaluations - Risk evaluations from Phase 12A evaluateAllTaskRisks()
* @param taskMap - Map of task ID → TaskRiskInput (for status/name lookup)
* @param config - Propagation configuration
* @returns PropagationResult with all downstream impacts
*/
function propagateRiskThroughGraph(graph, taskEvaluations, taskMap, config = DEFAULT_PROPAGATION_CONFIG) {
	const propagatedRisks = /* @__PURE__ */ new Map();
	let totalPropagations = 0;
	const atRiskTasks = taskEvaluations.filter((e) => e.risk_level !== "none" && e.entity_type === "task");
	for (const evaluation of atRiskTasks) {
		const sourceTaskId = evaluation.entity_id;
		const sourceTask = taskMap.get(sourceTaskId);
		if (!sourceTask) continue;
		const propagations = propagateFromSource(graph, sourceTaskId, sourceTask.task_name, evaluation.risk_level, taskMap, config);
		for (const prop of propagations) {
			const existing = propagatedRisks.get(prop.target_task_id) || [];
			existing.push(prop);
			propagatedRisks.set(prop.target_task_id, existing);
			totalPropagations++;
		}
	}
	return {
		propagated_risks: propagatedRisks,
		tasks_affected: propagatedRisks.size,
		total_propagations: totalPropagations
	};
}
/**
* Propagate risk from a single source task through its downstream successors.
* Uses BFS with visited set to prevent circular traversal.
* Attenuates risk level at each hop.
*/
function propagateFromSource(graph, sourceTaskId, sourceTaskName, sourceRiskLevel, taskMap, config) {
	const results = [];
	const visited = /* @__PURE__ */ new Set();
	visited.add(sourceTaskId);
	const queue = [];
	const sourceNode = graph.nodes.get(sourceTaskId);
	if (!sourceNode) return results;
	const attenuatedLevel = attenuateRiskLevel(sourceRiskLevel);
	if (RISK_LEVEL_ORDER[attenuatedLevel] < RISK_LEVEL_ORDER[config.min_propagation_level]) return results;
	for (const edge of sourceNode.successors) if (!visited.has(edge.to)) queue.push({
		taskId: edge.to,
		level: attenuatedLevel,
		depth: 1,
		chain: [sourceTaskId, edge.to]
	});
	while (queue.length > 0) {
		const { taskId, level, depth, chain } = queue.shift();
		if (visited.has(taskId)) continue;
		visited.add(taskId);
		if (depth > config.max_depth) continue;
		const targetTask = taskMap.get(taskId);
		if (targetTask && !config.propagate_through_completed) {
			if (targetTask.status === "completed" || targetTask.status === "skipped") continue;
		}
		const targetNode = graph.nodes.get(taskId);
		const incomingEdge = targetNode?.predecessors.find((e) => chain.includes(e.from) || e.from === chain[chain.length - 2]);
		results.push({
			target_task_id: taskId,
			source_task_id: sourceTaskId,
			source_task_name: sourceTaskName,
			propagated_level: level,
			source_risk_level: sourceRiskLevel,
			depth,
			dependency_type: incomingEdge?.type || "FS",
			lag_days: incomingEdge?.lagDays || 0,
			propagation_chain: [...chain]
		});
		const nextLevel = attenuateRiskLevel(level);
		if (RISK_LEVEL_ORDER[nextLevel] >= RISK_LEVEL_ORDER[config.min_propagation_level]) {
			if (targetNode) {
				for (const edge of targetNode.successors) if (!visited.has(edge.to)) queue.push({
					taskId: edge.to,
					level: nextLevel,
					depth: depth + 1,
					chain: [...chain, edge.to]
				});
			}
		}
	}
	return results;
}
/**
* Attenuate risk level by one step.
* CRITICAL → HIGH → MEDIUM → LOW → NONE
*
* This ensures downstream tasks have progressively lower risk
* as distance from the source increases.
*/
function attenuateRiskLevel(level) {
	switch (level) {
		case "critical": return "high";
		case "high": return "medium";
		case "medium": return "low";
		case "low": return "none";
		case "none": return "none";
	}
}
/**
* Merge propagated dependency risks into the task risk evaluations.
*
* For each task that receives propagated risk:
*   - Add a 'dependency_delay' RiskDetail
*   - Update the overall risk_level if propagated risk is higher
*   - Preserve existing risks (additive, not replacement)
*
* @param evaluations - Original task evaluations from Phase 12A
* @param propagationResult - Result from propagateRiskThroughGraph()
* @returns Updated evaluations with propagated risks merged in
*/
function mergePropagatatedRisksIntoEvaluations(evaluations, propagationResult) {
	const evalMap = /* @__PURE__ */ new Map();
	for (const evaluation of evaluations) evalMap.set(evaluation.entity_id, evaluation);
	for (const [targetTaskId, propagations] of propagationResult.propagated_risks) {
		let evaluation = evalMap.get(targetTaskId);
		if (!evaluation) {
			evaluation = {
				entity_type: "task",
				entity_id: targetTaskId,
				risk_level: "none",
				risks: [],
				highest_risk: null
			};
			evalMap.set(targetTaskId, evaluation);
		}
		const highestPropagation = propagations.reduce((max, p) => RISK_LEVEL_ORDER[p.propagated_level] > RISK_LEVEL_ORDER[max.propagated_level] ? p : max, propagations[0]);
		if (RISK_LEVEL_ORDER[highestPropagation.propagated_level] > RISK_LEVEL_ORDER["none"]) {
			const chainDescription = buildPropagationChainDescription(propagations);
			const dependencyRisk = {
				source: "dependency_delay",
				level: highestPropagation.propagated_level,
				reason: `Predecessor "${highestPropagation.source_task_name}" is at risk (${highestPropagation.source_risk_level})`,
				impact_description: chainDescription,
				forecast_impact_days: null,
				assessment_data: {
					source_task_id: highestPropagation.source_task_id,
					source_task_name: highestPropagation.source_task_name,
					source_risk_level: highestPropagation.source_risk_level,
					propagated_level: highestPropagation.propagated_level,
					depth: highestPropagation.depth,
					dependency_type: highestPropagation.dependency_type,
					lag_days: highestPropagation.lag_days,
					propagation_chain: highestPropagation.propagation_chain,
					total_upstream_risks: propagations.length
				}
			};
			evaluation.risks.push(dependencyRisk);
			evaluation.risk_level = maxRiskLevel(evaluation.risk_level, highestPropagation.propagated_level);
			if (!evaluation.highest_risk || RISK_LEVEL_ORDER[highestPropagation.propagated_level] > RISK_LEVEL_ORDER[evaluation.highest_risk.level]) evaluation.highest_risk = dependencyRisk;
		}
	}
	return evaluations.map((e) => evalMap.get(e.entity_id) || e);
}
/**
* Build a human-readable description of propagation chain(s).
*/
function buildPropagationChainDescription(propagations) {
	if (propagations.length === 1) {
		const p = propagations[0];
		if (p.depth === 1) return `Direct dependency: delay propagates via ${p.dependency_type} relationship`;
		return `Indirect dependency (${p.depth} hops): ${p.propagation_chain.map((_, i) => `Task ${i + 1}`).join(" → ")}`;
	}
	const sources = [...new Set(propagations.map((p) => p.source_task_name))];
	return `${propagations.length} upstream risk${propagations.length !== 1 ? "s" : ""} from: ${sources.join(", ")}`;
}
/**
* Build a DependencyGraph from project dependency records.
*
* This is a thin adapter that converts ProjectDependency[] (from listProjectDependencies)
* into the format expected by the EXISTING buildGraphFromData() function.
*
* @param taskIds - All task IDs in the project
* @param dependencies - Dependencies from listProjectDependencies()
* @returns DependencyGraph ready for traversal
*/
function buildProjectGraph(taskIds, dependencies) {
	return buildGraphFromData(taskIds, dependencies.map((d) => ({
		id: d.id,
		company_id: "",
		project_template_id: "",
		predecessor_task_id: d.predecessor_task_id,
		successor_task_id: d.successor_task_id,
		dependency_type: d.dependency_type,
		lag_days: d.lag_days,
		is_active: 1,
		created_by: "",
		updated_by: "",
		created_at: "",
		updated_at: ""
	})));
}
//#endregion
//#region src/lib/project-instance/milestone-risk-engine.ts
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
/** Default milestone risk thresholds */
var DEFAULT_MILESTONE_RISK_CONFIG = {
	low_threshold: 80,
	medium_threshold: 50,
	high_threshold: 20
};
/**
* Classify milestone risk level from readiness data.
* Pure function — deterministic, no side effects.
*
* @param readiness - Single milestone readiness result from Phase 11 engine
* @param config - Risk threshold configuration
* @returns Risk level for this milestone
*/
function classifyMilestoneRisk(readiness, config = DEFAULT_MILESTONE_RISK_CONFIG) {
	if (readiness.configuration_state === "not_configured") return "none";
	if (readiness.is_ready) return "none";
	if (readiness.readiness_percent >= config.low_threshold) return "low";
	if (readiness.readiness_percent >= config.medium_threshold) return "medium";
	if (readiness.readiness_percent >= config.high_threshold) return "high";
	return "critical";
}
/**
* Build a RiskDetail for a milestone based on its readiness state.
* Includes human-readable reason, impact description, and assessment data.
*/
function buildMilestoneRiskDetail(readiness, riskLevel, milestoneName) {
	const blockingCount = readiness.blocking_requirements.length;
	const remainingCount = readiness.required_remaining;
	return {
		source: "milestone_readiness",
		level: riskLevel,
		reason: buildMilestoneRiskReason(milestoneName, readiness, riskLevel),
		impact_description: buildMilestoneImpactDescription(readiness, blockingCount, remainingCount),
		forecast_impact_days: null,
		assessment_data: {
			readiness_percent: readiness.readiness_percent,
			is_ready: readiness.is_ready,
			configuration_state: readiness.configuration_state,
			required_total: readiness.required_total,
			required_completed: readiness.required_completed,
			required_remaining: readiness.required_remaining,
			blocking_requirements_count: blockingCount,
			optional_total: readiness.optional_total,
			optional_completed: readiness.optional_completed
		}
	};
}
function buildMilestoneRiskReason(milestoneName, readiness, riskLevel) {
	const percent = readiness.readiness_percent;
	const remaining = readiness.required_remaining;
	if (percent === 0 && readiness.required_total > 0) return `Milestone "${milestoneName}" has 0% readiness — none of ${readiness.required_total} required item${readiness.required_total !== 1 ? "s" : ""} satisfied`;
	return `Milestone "${milestoneName}" is ${percent}% ready — ${remaining} of ${readiness.required_total} required item${readiness.required_total !== 1 ? "s" : ""} remain unsatisfied`;
}
function buildMilestoneImpactDescription(readiness, blockingCount, remainingCount) {
	const parts = [];
	if (blockingCount > 0) parts.push(`${blockingCount} blocking requirement${blockingCount !== 1 ? "s" : ""} prevent milestone completion`);
	if (remainingCount > 0 && remainingCount !== blockingCount) parts.push(`${remainingCount} total requirement${remainingCount !== 1 ? "s" : ""} remaining`);
	if (parts.length === 0) return "Milestone readiness conditions not yet fully satisfied";
	return parts.join(". ");
}
/**
* Evaluate risk for a single milestone from its readiness result.
* Pure function — no DB access, deterministic.
*
* @param readiness - MilestoneReadinessResult from Phase 11 engine
* @param milestoneName - Display name for the milestone (for reason text)
* @param config - Risk threshold configuration
* @returns RiskEvaluation for this milestone
*/
function evaluateSingleMilestoneRisk(readiness, milestoneName, config = DEFAULT_MILESTONE_RISK_CONFIG) {
	const riskLevel = classifyMilestoneRisk(readiness, config);
	if (riskLevel === "none") return {
		entity_type: "milestone",
		entity_id: readiness.milestone_id,
		risk_level: "none",
		risks: [],
		highest_risk: null
	};
	const riskDetail = buildMilestoneRiskDetail(readiness, riskLevel, milestoneName);
	return {
		entity_type: "milestone",
		entity_id: readiness.milestone_id,
		risk_level: riskLevel,
		risks: [riskDetail],
		highest_risk: riskDetail
	};
}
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
async function evaluateProjectMilestoneRisks(db, companyId, projectId, config = DEFAULT_MILESTONE_RISK_CONFIG) {
	try {
		const readinessResult = await calculateProjectMilestoneReadiness(db, companyId, projectId);
		if (!readinessResult.success || !readinessResult.data) return {
			success: true,
			data: []
		};
		const projectReadiness = readinessResult.data;
		if (projectReadiness.milestones.length === 0) return {
			success: true,
			data: []
		};
		const milestoneNames = await batchLoadMilestoneNames(db, companyId, projectReadiness.milestones.map((m) => m.milestone_id));
		const evaluations = [];
		for (const milestoneReadiness of projectReadiness.milestones) {
			const evaluation = evaluateSingleMilestoneRisk(milestoneReadiness, milestoneNames.get(milestoneReadiness.milestone_id) || "Unknown Milestone", config);
			evaluations.push(evaluation);
		}
		return {
			success: true,
			data: evaluations
		};
	} catch (error) {
		error instanceof Error && error.message;
		return {
			success: true,
			data: []
		};
	}
}
/**
* Batch-load milestone task names for display in risk reasons.
* Single query — no N+1.
*/
async function batchLoadMilestoneNames(db, companyId, milestoneIds) {
	const nameMap = /* @__PURE__ */ new Map();
	if (milestoneIds.length === 0) return nameMap;
	const placeholders = milestoneIds.map(() => "?").join(",");
	const result = await db.prepare(`SELECT id, task_name FROM project_tasks
     WHERE id IN (${placeholders}) AND company_id = ?`).bind(...milestoneIds, companyId).all();
	for (const row of result.results || []) nameMap.set(row.id, row.task_name);
	return nameMap;
}
//#endregion
//#region src/lib/project-instance/risk-engine.ts
function generateId() {
	const bytes = crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(21));
	return Array.from(bytes).map((b) => b.toString(36)).join("").slice(0, 21);
}
function nowISO() {
	return (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
}
/**
* Calculate calendar days between two dates.
* Returns positive if target is in the past (overdue).
*/
function daysBetween(dateStr, referenceDate) {
	const d1 = new Date(dateStr);
	const diffMs = new Date(referenceDate).getTime() - d1.getTime();
	return Math.floor(diffMs / (1e3 * 60 * 60 * 24));
}
/**
* Get today's date as YYYY-MM-DD string.
* Accepts optional override for deterministic testing.
*/
function getToday(overrideDate) {
	if (overrideDate) return overrideDate;
	return (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
}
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
function evaluateTaskRisk(task, today, config = DEFAULT_RISK_THRESHOLDS) {
	const risks = [];
	if (task.status === "completed" || task.status === "skipped") return {
		entity_type: "task",
		entity_id: task.id,
		risk_level: "none",
		risks: [],
		highest_risk: null
	};
	if (task.status === "blocked") {
		const level = classifyBlockedRisk(task);
		risks.push({
			source: "blocked_task",
			level,
			reason: `Task "${task.task_name}" is blocked`,
			impact_description: task.is_critical ? "Critical path task is blocked — direct project schedule impact" : "Task is blocked and cannot progress",
			forecast_impact_days: null,
			assessment_data: {
				is_critical: task.is_critical === 1,
				total_float: task.total_float
			}
		});
	}
	if (task.planned_finish && task.status !== "blocked") {
		const overdueDays = daysBetween(task.planned_finish, today);
		if (overdueDays > 0) {
			const level = classifyOverdueRisk(overdueDays, task, config);
			const source = task.is_critical === 1 ? "critical_path_delay" : "overdue_task";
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
					float_consumed: overdueDays > task.total_float
				}
			});
		} else if (overdueDays >= -config.approaching_deadline_days && overdueDays <= 0) {
			if (task.status === "not_started" || task.status === "in_progress" && task.actual_start === null) {
				const daysRemaining = Math.abs(overdueDays);
				risks.push({
					source: "approaching_deadline",
					level: classifyApproachingRisk(daysRemaining, task, config),
					reason: `Task "${task.task_name}" is due in ${daysRemaining} day${daysRemaining !== 1 ? "s" : ""} but has not started`,
					impact_description: task.is_critical ? "Critical path task approaching deadline without progress" : null,
					forecast_impact_days: null,
					assessment_data: {
						days_remaining: daysRemaining,
						is_critical: task.is_critical === 1,
						status: task.status
					}
				});
			}
		}
	}
	if (task.baseline_finish && task.planned_finish) {
		const baselineVarianceDays = daysBetween(task.baseline_finish, task.planned_finish);
		if (baselineVarianceDays > 0 && task.status !== "completed" && task.status !== "skipped") {
			const level = classifyForecastVarianceRisk(baselineVarianceDays, task, config);
			if (RISK_LEVEL_ORDER[level] > RISK_LEVEL_ORDER["none"]) risks.push({
				source: "forecast_variance",
				level,
				reason: `Task "${task.task_name}" finish slipped ${baselineVarianceDays} day${baselineVarianceDays !== 1 ? "s" : ""} from baseline`,
				impact_description: `Baseline finish: ${task.baseline_finish}, Current planned: ${task.planned_finish}`,
				forecast_impact_days: baselineVarianceDays,
				assessment_data: {
					baseline_finish: task.baseline_finish,
					planned_finish: task.planned_finish,
					variance_days: baselineVarianceDays,
					is_critical: task.is_critical === 1
				}
			});
		}
	}
	const riskLevel = maxRiskLevelFromArray(risks.map((r) => r.level));
	const highestRisk = risks.length > 0 ? risks.reduce((max, r) => RISK_LEVEL_ORDER[r.level] > RISK_LEVEL_ORDER[max.level] ? r : max, risks[0]) : null;
	return {
		entity_type: "task",
		entity_id: task.id,
		risk_level: riskLevel,
		risks,
		highest_risk: highestRisk
	};
}
/**
* Classify overdue risk using float-based logic.
*
* Key insight: A task overdue by N days with M days of total float:
*   - If N > M: float is consumed → immediate downstream/project impact
*   - If N <= M: float absorbs the delay → lower risk
*   - Critical path tasks (float = 0): any delay is immediate impact
*/
function classifyOverdueRisk(overdueDays, task, config) {
	const floatRemaining = task.total_float - overdueDays;
	if (task.is_critical === 1) {
		if (overdueDays >= config.critical_overdue_days) return "critical";
		if (overdueDays >= config.medium_overdue_days) return "high";
		return "medium";
	}
	if (overdueDays >= config.critical_overdue_days) return "critical";
	if (overdueDays >= config.high_overdue_days_absolute) return "high";
	if (floatRemaining < 0) return overdueDays >= config.medium_overdue_days ? "high" : "medium";
	if (overdueDays >= config.medium_overdue_days) return "medium";
	return "low";
}
/**
* Classify blocked task risk.
* Critical path blocked = HIGH (immediate schedule impact).
* Non-critical blocked = MEDIUM (potential future impact).
*/
function classifyBlockedRisk(task) {
	if (task.is_critical === 1) return "high";
	if (task.total_float <= 0) return "high";
	return "medium";
}
/**
* Classify approaching deadline risk.
* Critical path + not started + 1 day remaining = HIGH
* Non-critical + not started + 3 days = LOW
*/
function classifyApproachingRisk(daysRemaining, task, config) {
	if (task.is_critical === 1) {
		if (daysRemaining <= 1) return "high";
		return "medium";
	}
	if (daysRemaining <= 1) return "medium";
	return "low";
}
/**
* Classify forecast variance (baseline drift) risk.
* Significant variance on critical path = concern.
*/
function classifyForecastVarianceRisk(varianceDays, task, config) {
	if (task.is_critical === 1) {
		if (varianceDays >= config.high_overdue_days_absolute) return "high";
		if (varianceDays >= config.medium_overdue_days) return "medium";
		return "low";
	}
	if (varianceDays >= config.high_overdue_days_absolute) return "medium";
	if (varianceDays >= config.medium_overdue_days) return "low";
	return "none";
}
function buildOverdueReason(task, overdueDays) {
	const pathLabel = task.is_critical === 1 ? " (critical path)" : "";
	return `Task "${task.task_name}"${pathLabel} is ${overdueDays} day${overdueDays !== 1 ? "s" : ""} overdue`;
}
function buildOverdueImpact(task, overdueDays) {
	if (task.is_critical === 1) return `Critical path delay of ${overdueDays} day${overdueDays !== 1 ? "s" : ""} — direct project completion impact`;
	if (overdueDays > task.total_float) {
		const excessDays = overdueDays - task.total_float;
		return `Float exhausted by ${excessDays} day${excessDays !== 1 ? "s" : ""} — downstream tasks now impacted`;
	}
	return `${task.total_float - overdueDays} day${task.total_float - overdueDays !== 1 ? "s" : ""} of float remaining — delay currently absorbed`;
}
/**
* Evaluate risk for all tasks in a project.
* Batch operation — single pass, no N+1.
*
* @param tasks - All project tasks (pre-loaded in batch)
* @param today - Current date for deterministic evaluation
* @param config - Risk threshold configuration
* @returns Array of risk evaluations for all tasks
*/
function evaluateAllTaskRisks(tasks, today, config = DEFAULT_RISK_THRESHOLDS) {
	return tasks.map((task) => evaluateTaskRisk(task, today, config));
}
function buildProjectRiskExplanation(level, tasksAtRisk, milestonesAtRisk, criticalRisks, highRisks, topRisks) {
	if (level === "none") return "No active risks detected. Project execution is on track.";
	const parts = [];
	if (criticalRisks > 0) parts.push(`${criticalRisks} critical risk${criticalRisks !== 1 ? "s" : ""}`);
	if (highRisks > 0) parts.push(`${highRisks} high risk${highRisks !== 1 ? "s" : ""}`);
	if (tasksAtRisk > 0) parts.push(`${tasksAtRisk} task${tasksAtRisk !== 1 ? "s" : ""} at risk`);
	if (milestonesAtRisk > 0) parts.push(`${milestonesAtRisk} milestone${milestonesAtRisk !== 1 ? "s" : ""} at risk`);
	let explanation = `Project risk: ${level.toUpperCase()}. `;
	explanation += parts.join(", ") + ".";
	if (topRisks.length > 0) explanation += ` Primary concern: ${topRisks[0].reason}.`;
	return explanation;
}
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
async function persistRiskEvaluations(db, companyId, projectId, evaluations) {
	const now = nowISO();
	let newRisks = 0;
	let updatedRisks = 0;
	let resolvedRisks = 0;
	const existingRisks = (await db.prepare(`SELECT id, entity_type, entity_id, risk_source, risk_level
     FROM project_risk_assessments
     WHERE project_id = ? AND company_id = ? AND is_active = 1`).bind(projectId, companyId).all()).results || [];
	const existingMap = /* @__PURE__ */ new Map();
	for (const row of existingRisks) {
		const key = `${row.entity_type}:${row.entity_id}:${row.risk_source}`;
		existingMap.set(key, {
			id: row.id,
			risk_level: row.risk_level
		});
	}
	const stillActiveKeys = /* @__PURE__ */ new Set();
	const statements = [];
	for (const evaluation of evaluations) for (const risk of evaluation.risks) {
		const key = `${evaluation.entity_type}:${evaluation.entity_id}:${risk.source}`;
		stillActiveKeys.add(key);
		const existing = existingMap.get(key);
		if (!existing) {
			const id = generateId();
			statements.push(db.prepare(`INSERT INTO project_risk_assessments
             (id, company_id, project_id, entity_type, entity_id, risk_level, risk_source,
              risk_reason, impact_description, forecast_impact_days, detected_at,
              is_active, assessed_by, assessment_data, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'system', ?, ?, ?)`).bind(id, companyId, projectId, evaluation.entity_type, evaluation.entity_id, risk.level, risk.source, risk.reason, risk.impact_description || null, risk.forecast_impact_days || null, now, risk.assessment_data ? JSON.stringify(risk.assessment_data) : null, now, now));
			newRisks++;
		} else if (existing.risk_level !== risk.level) {
			statements.push(db.prepare(`UPDATE project_risk_assessments
             SET risk_level = ?, risk_reason = ?, impact_description = ?,
                 forecast_impact_days = ?, assessment_data = ?, updated_at = ?
             WHERE id = ?`).bind(risk.level, risk.reason, risk.impact_description || null, risk.forecast_impact_days || null, risk.assessment_data ? JSON.stringify(risk.assessment_data) : null, now, existing.id));
			updatedRisks++;
		}
	}
	for (const [key, existing] of existingMap) if (!stillActiveKeys.has(key)) {
		statements.push(db.prepare(`UPDATE project_risk_assessments
           SET is_active = 0, resolved_at = ?, updated_at = ?
           WHERE id = ?`).bind(now, now, existing.id));
		resolvedRisks++;
	}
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
		evaluated_at: now
	};
}
/**
* Get all active risk assessments for a project.
*/
async function getActiveRisks(db, companyId, projectId) {
	try {
		return {
			success: true,
			data: (await db.prepare(`SELECT * FROM project_risk_assessments
       WHERE project_id = ? AND company_id = ? AND is_active = 1
       ORDER BY
         CASE risk_level
           WHEN 'critical' THEN 5
           WHEN 'high' THEN 4
           WHEN 'medium' THEN 3
           WHEN 'low' THEN 2
           ELSE 1
         END DESC,
         detected_at ASC`).bind(projectId, companyId).all()).results || []
		};
	} catch (error) {
		return {
			success: false,
			error: `Failed to get active risks: ${error instanceof Error ? error.message : "Unknown error"}`
		};
	}
}
/**
* Get risk assessments for a specific entity (task, milestone, or project).
*/
async function getEntityRisks(db, companyId, entityType, entityId) {
	try {
		return {
			success: true,
			data: (await db.prepare(`SELECT * FROM project_risk_assessments
       WHERE entity_type = ? AND entity_id = ? AND company_id = ? AND is_active = 1
       ORDER BY
         CASE risk_level
           WHEN 'critical' THEN 5
           WHEN 'high' THEN 4
           WHEN 'medium' THEN 3
           WHEN 'low' THEN 2
           ELSE 1
         END DESC`).bind(entityType, entityId, companyId).all()).results || []
		};
	} catch (error) {
		return {
			success: false,
			error: `Failed to get entity risks: ${error instanceof Error ? error.message : "Unknown error"}`
		};
	}
}
/**
* Get risk history for a project (active + resolved).
*/
async function getRiskHistory(db, companyId, projectId, options) {
	try {
		const limit = options?.limit ?? 50;
		const offset = options?.offset ?? 0;
		return {
			success: true,
			data: (await db.prepare(`SELECT * FROM project_risk_assessments
       WHERE project_id = ? AND company_id = ?
       ORDER BY detected_at DESC
       LIMIT ? OFFSET ?`).bind(projectId, companyId, limit, offset).all()).results || []
		};
	} catch (error) {
		return {
			success: false,
			error: `Failed to get risk history: ${error instanceof Error ? error.message : "Unknown error"}`
		};
	}
}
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
async function evaluateProjectRisk(db, companyId, projectId, options) {
	try {
		const today = options?.today ?? getToday();
		const config = options?.config ?? DEFAULT_RISK_THRESHOLDS;
		const project = await db.prepare(`SELECT id, company_id, status, planned_start_date, planned_end_date,
              deadline, progress_percentage, total_tasks, completed_tasks
       FROM projects WHERE id = ? AND company_id = ?`).bind(projectId, companyId).first();
		if (!project) return {
			success: false,
			error: "Project not found or access denied"
		};
		if ([
			"completed",
			"cancelled",
			"archived"
		].includes(project.status)) {
			await db.prepare(`UPDATE project_risk_assessments
         SET is_active = 0, resolved_at = ?, updated_at = ?
         WHERE project_id = ? AND company_id = ? AND is_active = 1`).bind(nowISO(), nowISO(), projectId, companyId).run();
			return {
				success: true,
				data: {
					project_id: projectId,
					evaluations: [],
					new_risks: 0,
					updated_risks: 0,
					resolved_risks: 0,
					evaluated_at: today
				}
			};
		}
		const tasks = (await db.prepare(`SELECT id, task_name, status, is_milestone, is_critical,
              total_float, free_float, planned_start, planned_finish,
              actual_start, actual_finish, baseline_start, baseline_finish,
              estimated_duration_days
       FROM project_tasks
       WHERE project_id = ? AND company_id = ?
       ORDER BY sequence_no ASC`).bind(projectId, companyId).all()).results || [];
		const evaluations = evaluateAllTaskRisks(tasks, today, config);
		const dependencies = (await db.prepare(`SELECT id, predecessor_task_id, successor_task_id, dependency_type, lag_days
       FROM project_task_dependencies
       WHERE project_id = ? AND company_id = ?`).bind(projectId, companyId).all()).results || [];
		let finalEvaluations = evaluations;
		if (dependencies.length > 0) {
			const taskMap = /* @__PURE__ */ new Map();
			for (const task of tasks) taskMap.set(task.id, task);
			const propagationResult = propagateRiskThroughGraph(buildProjectGraph(tasks.map((t) => t.id), dependencies), evaluations, taskMap, options?.propagationConfig);
			if (propagationResult.tasks_affected > 0) finalEvaluations = mergePropagatatedRisksIntoEvaluations(evaluations, propagationResult);
		}
		const milestoneRiskResult = await evaluateProjectMilestoneRisks(db, companyId, projectId, options?.milestoneRiskConfig);
		if (milestoneRiskResult.success && milestoneRiskResult.data && milestoneRiskResult.data.length > 0) finalEvaluations = [...finalEvaluations, ...milestoneRiskResult.data];
		return {
			success: true,
			data: await persistRiskEvaluations(db, companyId, projectId, finalEvaluations)
		};
	} catch (error) {
		return {
			success: false,
			error: `Risk evaluation failed: ${error instanceof Error ? error.message : "Unknown error"}`
		};
	}
}
/**
* Get project risk summary from persisted assessments.
* Fast read-only operation — no recalculation.
*
* Phase 12D: Enhanced with source categorization, entity references, and risk drivers.
* Maximum 2 queries: active risks + entity names.
*/
async function getProjectRiskSummary(db, companyId, projectId) {
	try {
		if (!await db.prepare(`SELECT id FROM projects WHERE id = ? AND company_id = ?`).bind(projectId, companyId).first()) return {
			success: false,
			error: "Project not found or access denied"
		};
		const risks = (await db.prepare(`SELECT entity_type, entity_id, risk_level, risk_source, risk_reason,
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
         END DESC`).bind(projectId, companyId).all()).results || [];
		return {
			success: true,
			data: buildEnhancedProjectRiskSummary(projectId, risks, await loadEntityNames(db, companyId, risks))
		};
	} catch (error) {
		return {
			success: false,
			error: `Failed to get risk summary: ${error instanceof Error ? error.message : "Unknown error"}`
		};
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
async function getMultiProjectRiskSummary(db, companyId, projectIds) {
	try {
		if (projectIds.length === 0) return {
			success: true,
			data: {}
		};
		const placeholders = projectIds.map(() => "?").join(",");
		const validProjectsResult = await db.prepare(`SELECT id FROM projects WHERE id IN (${placeholders}) AND company_id = ?`).bind(...projectIds, companyId).all();
		const validProjectIds = new Set((validProjectsResult.results || []).map((r) => r.id));
		if (validProjectIds.size === 0) return {
			success: true,
			data: {}
		};
		const validIds = [...validProjectIds];
		const riskPlaceholders = validIds.map(() => "?").join(",");
		const allRisks = (await db.prepare(`SELECT project_id, entity_type, entity_id, risk_level, risk_source, risk_reason,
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
         END DESC`).bind(companyId, ...validIds).all()).results || [];
		const risksByProject = /* @__PURE__ */ new Map();
		for (const projectId of validIds) risksByProject.set(projectId, []);
		for (const risk of allRisks) {
			const projectRisks = risksByProject.get(risk.project_id);
			if (projectRisks) projectRisks.push(risk);
		}
		const entityNames = await loadEntityNames(db, companyId, allRisks);
		const results = {};
		for (const [projectId, projectRisks] of risksByProject) results[projectId] = buildEnhancedProjectRiskSummary(projectId, projectRisks, entityNames);
		return {
			success: true,
			data: results
		};
	} catch (error) {
		return {
			success: false,
			error: `Failed to get multi-project risk summary: ${error instanceof Error ? error.message : "Unknown error"}`
		};
	}
}
/** Risk sources that count as task-origin risks */
var TASK_RISK_SOURCES = /* @__PURE__ */ new Set([
	"overdue_task",
	"approaching_deadline",
	"blocked_task",
	"critical_path_delay",
	"forecast_variance"
]);
/** Risk sources that count as dependency-origin risks */
var DEPENDENCY_RISK_SOURCES = /* @__PURE__ */ new Set(["dependency_delay"]);
/** Risk sources that count as milestone-origin risks */
var MILESTONE_RISK_SOURCES = /* @__PURE__ */ new Set(["milestone_readiness"]);
/**
* Load entity names for a set of risk records (single bounded query).
* Returns a Map of entity_id → entity_name.
*/
async function loadEntityNames(db, companyId, risks) {
	const nameMap = /* @__PURE__ */ new Map();
	if (risks.length === 0) return nameMap;
	const entityIds = [...new Set(risks.map((r) => r.entity_id))];
	if (entityIds.length === 0) return nameMap;
	const placeholders = entityIds.map(() => "?").join(",");
	const result = await db.prepare(`SELECT id, task_name FROM project_tasks
     WHERE id IN (${placeholders}) AND company_id = ?`).bind(...entityIds, companyId).all();
	for (const row of result.results || []) nameMap.set(row.id, row.task_name);
	return nameMap;
}
/**
* Build the enhanced ProjectRiskSummary from risk records and entity names.
* Pure computation — no DB access.
*/
function buildEnhancedProjectRiskSummary(projectId, risks, entityNames) {
	const taskRisks = risks.filter((r) => r.entity_type === "task");
	const milestoneRisks = risks.filter((r) => r.entity_type === "milestone");
	const tasksAtRisk = new Set(taskRisks.map((r) => r.entity_id)).size;
	const milestonesAtRisk = new Set(milestoneRisks.map((r) => r.entity_id)).size;
	const criticalRisks = risks.filter((r) => r.risk_level === "critical").length;
	const highRisks = risks.filter((r) => r.risk_level === "high").length;
	const mediumRisks = risks.filter((r) => r.risk_level === "medium").length;
	const lowRisks = risks.filter((r) => r.risk_level === "low").length;
	const overallRiskLevel = risks.length > 0 ? maxRiskLevelFromArray(risks.map((r) => r.risk_level)) : "none";
	const topRisks = risks.slice(0, 5).map((r) => ({
		source: r.risk_source,
		level: r.risk_level,
		reason: r.risk_reason,
		impact_description: r.impact_description,
		forecast_impact_days: r.forecast_impact_days
	}));
	const riskExplanation = buildProjectRiskExplanation(overallRiskLevel, tasksAtRisk, milestonesAtRisk, criticalRisks, highRisks, topRisks);
	const taskRiskCount = risks.filter((r) => TASK_RISK_SOURCES.has(r.risk_source)).length;
	const dependencyRiskCount = risks.filter((r) => DEPENDENCY_RISK_SOURCES.has(r.risk_source)).length;
	const milestoneRiskCount = risks.filter((r) => MILESTONE_RISK_SOURCES.has(r.risk_source)).length;
	const highestRiskEntities = buildHighestRiskEntities(risks, entityNames);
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
		is_at_risk: overallRiskLevel !== "none",
		total_active_risks: risks.length,
		task_risk_count: taskRiskCount,
		dependency_risk_count: dependencyRiskCount,
		milestone_risk_count: milestoneRiskCount,
		highest_risk_entities: highestRiskEntities,
		primary_risk_drivers: primaryRiskDrivers
	};
}
/**
* Build highest_risk_entities: top 5 entities carrying the most risk.
* Groups by entity, takes max level and primary source, sorted by severity.
*/
function buildHighestRiskEntities(risks, entityNames) {
	if (risks.length === 0) return [];
	const entityMap = /* @__PURE__ */ new Map();
	for (const risk of risks) {
		const existing = entityMap.get(risk.entity_id);
		if (!existing) entityMap.set(risk.entity_id, {
			entity_type: risk.entity_type,
			entity_id: risk.entity_id,
			highest_level: risk.level ?? risk.risk_level,
			risk_count: 1,
			primary_source: risk.risk_source
		});
		else {
			existing.risk_count++;
			const currentLevel = risk.level ?? risk.risk_level;
			if (RISK_LEVEL_ORDER[currentLevel] > RISK_LEVEL_ORDER[existing.highest_level]) {
				existing.highest_level = currentLevel;
				existing.primary_source = risk.risk_source;
			}
		}
	}
	return [...entityMap.values()].sort((a, b) => {
		const levelDiff = RISK_LEVEL_ORDER[b.highest_level] - RISK_LEVEL_ORDER[a.highest_level];
		if (levelDiff !== 0) return levelDiff;
		return b.risk_count - a.risk_count;
	}).slice(0, 5).map((entity) => ({
		entity_type: entity.entity_type,
		entity_id: entity.entity_id,
		entity_name: entityNames.get(entity.entity_id) || "Unknown",
		risk_level: entity.highest_level,
		risk_count: entity.risk_count,
		primary_source: entity.primary_source
	}));
}
/**
* Build primary_risk_drivers: top 5 highest-severity risks with entity context.
* Sorted by severity descending. Includes entity name.
*/
function buildPrimaryRiskDrivers(risks, entityNames) {
	if (risks.length === 0) return [];
	return risks.slice(0, 5).map((r) => ({
		source: r.risk_source,
		level: r.risk_level,
		reason: r.risk_reason,
		entity_type: r.entity_type,
		entity_id: r.entity_id,
		entity_name: entityNames.get(r.entity_id) || "Unknown",
		impact_description: r.impact_description,
		forecast_impact_days: r.forecast_impact_days
	}));
}
//#endregion
export { getProjectRiskSummary as a, getMultiProjectRiskSummary as i, getActiveRisks as n, getRiskHistory as o, getEntityRisks as r, RISK_LEVEL_ORDER as s, evaluateProjectRisk as t };
