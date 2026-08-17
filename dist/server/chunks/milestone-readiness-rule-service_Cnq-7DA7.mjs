globalThis.process ??= {};
globalThis.process.env ??= {};
import { r as logAudit } from "./audit_BpYC0cKo.mjs";
//#region src/lib/project-instance/milestone-readiness-rule-service.ts
var VALID_RULE_TYPES = [
	"completion_policy",
	"readiness_threshold",
	"requirement_weight",
	"optional_behavior",
	"evidence_behavior"
];
var VALID_COMPLETION_POLICIES = ["ALL_REQUIRED", "THRESHOLD"];
var VALID_OPTIONAL_BEHAVIORS = ["EXCLUDE", "INCLUDE_IN_PERCENTAGE"];
var VALID_EVIDENCE_BEHAVIORS = ["NOT_SATISFIED", "SATISFIED_WHEN_EMPTY"];
var DEFAULT_PAGE = 1;
var DEFAULT_PER_PAGE = 50;
/**
* Default rules applied when no custom rules are configured.
* This preserves Phase 11B behavior exactly.
*/
var DEFAULT_EFFECTIVE_RULES = {
	completion_policy: "ALL_REQUIRED",
	readiness_threshold: 100,
	requirement_weights: /* @__PURE__ */ new Map(),
	optional_behavior: "EXCLUDE",
	evidence_behavior: "NOT_SATISFIED"
};
async function auditLog(db, action, userId, userEmail, entityId, oldValue, newValue, ipAddress) {
	await logAudit(db, {
		userId,
		userEmail,
		action,
		entityType: "milestone_readiness_rule",
		entityId,
		oldValue,
		newValue,
		ipAddress
	});
}
function validateRuleValue(ruleType, ruleValue, requirementId) {
	const errors = [];
	switch (ruleType) {
		case "completion_policy":
			if (!VALID_COMPLETION_POLICIES.includes(ruleValue)) errors.push({
				field: "rule_value",
				message: `Must be one of: ${VALID_COMPLETION_POLICIES.join(", ")}`,
				code: "invalid_value"
			});
			break;
		case "readiness_threshold": {
			const num = parseFloat(ruleValue);
			if (isNaN(num) || num < 0 || num > 100) errors.push({
				field: "rule_value",
				message: "Must be a number between 0 and 100.",
				code: "invalid_value"
			});
			break;
		}
		case "requirement_weight": {
			const weight = parseFloat(ruleValue);
			if (isNaN(weight) || weight <= 0) errors.push({
				field: "rule_value",
				message: "Weight must be a positive number greater than 0.",
				code: "invalid_value"
			});
			if (!requirementId) errors.push({
				field: "requirement_id",
				message: "requirement_id is required for requirement_weight rules.",
				code: "required"
			});
			break;
		}
		case "optional_behavior":
			if (!VALID_OPTIONAL_BEHAVIORS.includes(ruleValue)) errors.push({
				field: "rule_value",
				message: `Must be one of: ${VALID_OPTIONAL_BEHAVIORS.join(", ")}`,
				code: "invalid_value"
			});
			break;
		case "evidence_behavior":
			if (!VALID_EVIDENCE_BEHAVIORS.includes(ruleValue)) errors.push({
				field: "rule_value",
				message: `Must be one of: ${VALID_EVIDENCE_BEHAVIORS.join(", ")}`,
				code: "invalid_value"
			});
			break;
		default: errors.push({
			field: "rule_type",
			message: `Unknown rule type: ${ruleType}`,
			code: "invalid_value"
		});
	}
	return errors;
}
function validateCreateInput(input) {
	const errors = [];
	if (!input.rule_type) {
		errors.push({
			field: "rule_type",
			message: "rule_type is required.",
			code: "required"
		});
		return errors;
	}
	if (!VALID_RULE_TYPES.includes(input.rule_type)) {
		errors.push({
			field: "rule_type",
			message: `Must be one of: ${VALID_RULE_TYPES.join(", ")}`,
			code: "invalid_value"
		});
		return errors;
	}
	if (!input.rule_value && input.rule_value !== "0") {
		errors.push({
			field: "rule_value",
			message: "rule_value is required.",
			code: "required"
		});
		return errors;
	}
	if (input.milestone_task_id && !input.project_id) errors.push({
		field: "project_id",
		message: "project_id is required when milestone_task_id is specified.",
		code: "required"
	});
	if (input.rule_type === "requirement_weight" && !input.requirement_id) errors.push({
		field: "requirement_id",
		message: "requirement_id is required for requirement_weight rules.",
		code: "required"
	});
	if (input.rule_type !== "requirement_weight" && input.requirement_id) errors.push({
		field: "requirement_id",
		message: "requirement_id is only applicable for requirement_weight rules.",
		code: "invalid_value"
	});
	if (input.sort_order !== void 0 && input.sort_order !== null) {
		if (!Number.isInteger(input.sort_order) || input.sort_order < 0) errors.push({
			field: "sort_order",
			message: "Sort order must be a non-negative integer.",
			code: "invalid_value"
		});
	}
	const valueErrors = validateRuleValue(input.rule_type, input.rule_value, input.requirement_id);
	errors.push(...valueErrors);
	return errors;
}
function validateUpdateInput(input, existingRuleType) {
	const errors = [];
	if (input.rule_value !== void 0) {
		const valueErrors = validateRuleValue(existingRuleType, input.rule_value, input.requirement_id);
		errors.push(...valueErrors);
	}
	if (input.sort_order !== void 0 && input.sort_order !== null) {
		if (!Number.isInteger(input.sort_order) || input.sort_order < 0) errors.push({
			field: "sort_order",
			message: "Sort order must be a non-negative integer.",
			code: "invalid_value"
		});
	}
	return errors;
}
/**
* Create a new milestone readiness rule.
*
* Validates:
* - Rule type is valid
* - Rule value matches expected format for the rule type
* - Scope references exist (project_id, milestone_task_id)
* - No duplicate rule at the same scope
* - Company isolation
*/
async function createRule(db, companyId, input, userId, userEmail, ipAddress) {
	const errors = validateCreateInput(input);
	if (errors.length > 0) return {
		success: false,
		error: errors[0].message,
		errors
	};
	if (input.project_id) {
		if (!await db.prepare(`SELECT id FROM projects WHERE id = ? AND company_id = ?`).bind(input.project_id, companyId).first()) return {
			success: false,
			error: "Project not found.",
			errors: [{
				field: "project_id",
				message: "Project not found.",
				code: "not_found"
			}]
		};
	}
	if (input.milestone_task_id) {
		const milestone = await db.prepare(`SELECT id, project_id, is_milestone FROM project_tasks WHERE id = ? AND company_id = ?`).bind(input.milestone_task_id, companyId).first();
		if (!milestone) return {
			success: false,
			error: "Milestone task not found.",
			errors: [{
				field: "milestone_task_id",
				message: "Milestone task not found.",
				code: "not_found"
			}]
		};
		if (milestone.is_milestone !== 1) return {
			success: false,
			error: "The specified task is not a milestone.",
			errors: [{
				field: "milestone_task_id",
				message: "The specified task is not a milestone.",
				code: "not_milestone"
			}]
		};
		if (milestone.project_id !== input.project_id) return {
			success: false,
			error: "Milestone does not belong to the specified project.",
			errors: [{
				field: "milestone_task_id",
				message: "Milestone does not belong to the specified project.",
				code: "wrong_project"
			}]
		};
	}
	if (input.requirement_id) {
		if (!await db.prepare(`SELECT id FROM milestone_readiness_requirements WHERE id = ? AND company_id = ?`).bind(input.requirement_id, companyId).first()) return {
			success: false,
			error: "Requirement not found.",
			errors: [{
				field: "requirement_id",
				message: "Requirement not found.",
				code: "not_found"
			}]
		};
	}
	if (await db.prepare(`SELECT id FROM milestone_readiness_rules
     WHERE company_id = ?
       AND COALESCE(project_id, '') = ?
       AND COALESCE(milestone_task_id, '') = ?
       AND rule_type = ?
       AND COALESCE(requirement_id, '') = ?`).bind(companyId, input.project_id || "", input.milestone_task_id || "", input.rule_type, input.requirement_id || "").first()) return {
		success: false,
		error: "A rule of this type already exists at this scope.",
		errors: [{
			field: "rule_type",
			message: "Duplicate rule: a rule of this type already exists at this scope.",
			code: "duplicate"
		}]
	};
	const id = crypto.randomUUID();
	const now = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	await db.prepare(`INSERT INTO milestone_readiness_rules (id, company_id, project_id, milestone_task_id, rule_type, rule_value, requirement_id, sort_order, is_active, created_by, updated_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`).bind(id, companyId, input.project_id || null, input.milestone_task_id || null, input.rule_type, input.rule_value, input.requirement_id || null, input.sort_order ?? 0, userId, userId, now, now).run();
	const created = await db.prepare(`SELECT * FROM milestone_readiness_rules WHERE id = ?`).bind(id).first();
	await auditLog(db, "milestone_readiness_rule.created", userId, userEmail, id, null, created, ipAddress);
	return {
		success: true,
		data: created
	};
}
/**
* Update an existing milestone readiness rule.
*/
async function updateRule(db, companyId, ruleId, input, userId, userEmail, ipAddress) {
	const existing = await db.prepare(`SELECT * FROM milestone_readiness_rules WHERE id = ? AND company_id = ?`).bind(ruleId, companyId).first();
	if (!existing) return {
		success: false,
		error: "Rule not found.",
		errors: [{
			field: "id",
			message: "Rule not found.",
			code: "not_found"
		}]
	};
	const errors = validateUpdateInput(input, existing.rule_type);
	if (errors.length > 0) return {
		success: false,
		error: errors[0].message,
		errors
	};
	const setClauses = [];
	const params = [];
	if (input.rule_value !== void 0) {
		setClauses.push("rule_value = ?");
		params.push(input.rule_value);
	}
	if (input.requirement_id !== void 0) {
		setClauses.push("requirement_id = ?");
		params.push(input.requirement_id);
	}
	if (input.sort_order !== void 0) {
		setClauses.push("sort_order = ?");
		params.push(input.sort_order);
	}
	if (input.is_active !== void 0) {
		setClauses.push("is_active = ?");
		params.push(input.is_active ? 1 : 0);
	}
	if (setClauses.length === 0) return {
		success: true,
		data: existing
	};
	setClauses.push("updated_by = ?");
	params.push(userId);
	setClauses.push("updated_at = datetime('now')");
	params.push(ruleId);
	params.push(companyId);
	await db.prepare(`UPDATE milestone_readiness_rules SET ${setClauses.join(", ")} WHERE id = ? AND company_id = ?`).bind(...params).run();
	const updated = await db.prepare(`SELECT * FROM milestone_readiness_rules WHERE id = ?`).bind(ruleId).first();
	let auditAction = "milestone_readiness_rule.updated";
	if (input.is_active === false && existing.is_active === 1) auditAction = "milestone_readiness_rule.deactivated";
	else if (input.is_active === true && existing.is_active === 0) auditAction = "milestone_readiness_rule.activated";
	await auditLog(db, auditAction, userId, userEmail, ruleId, existing, updated, ipAddress);
	return {
		success: true,
		data: updated
	};
}
/**
* Delete (deactivate) a milestone readiness rule.
* Performs soft delete by setting is_active = 0.
*/
async function deleteRule(db, companyId, ruleId, userId, userEmail, ipAddress) {
	const existing = await db.prepare(`SELECT * FROM milestone_readiness_rules WHERE id = ? AND company_id = ?`).bind(ruleId, companyId).first();
	if (!existing) return {
		success: false,
		error: "Rule not found.",
		errors: [{
			field: "id",
			message: "Rule not found.",
			code: "not_found"
		}]
	};
	await db.prepare(`UPDATE milestone_readiness_rules SET is_active = 0, updated_by = ?, updated_at = datetime('now') WHERE id = ? AND company_id = ?`).bind(userId, ruleId, companyId).run();
	await auditLog(db, "milestone_readiness_rule.deleted", userId, userEmail, ruleId, existing, null, ipAddress);
	return { success: true };
}
/**
* Get a single rule by ID with company isolation.
*/
async function getRule(db, companyId, ruleId) {
	return db.prepare(`SELECT * FROM milestone_readiness_rules WHERE id = ? AND company_id = ?`).bind(ruleId, companyId).first();
}
/**
* List rules with pagination, filtering, and sorting.
*/
async function listRules(db, companyId, options) {
	const page = options?.page || DEFAULT_PAGE;
	const perPage = options?.per_page || DEFAULT_PER_PAGE;
	const offset = (page - 1) * perPage;
	const sortBy = options?.sort_by || "sort_order";
	const sortDir = options?.sort_dir || "asc";
	const whereClauses = ["company_id = ?"];
	const whereParams = [companyId];
	if (options?.project_id !== void 0) if (options.project_id === null) whereClauses.push("project_id IS NULL");
	else {
		whereClauses.push("project_id = ?");
		whereParams.push(options.project_id);
	}
	if (options?.milestone_task_id !== void 0) if (options.milestone_task_id === null) whereClauses.push("milestone_task_id IS NULL");
	else {
		whereClauses.push("milestone_task_id = ?");
		whereParams.push(options.milestone_task_id);
	}
	if (options?.rule_type) {
		whereClauses.push("rule_type = ?");
		whereParams.push(options.rule_type);
	}
	if (options?.is_active !== void 0) {
		whereClauses.push("is_active = ?");
		whereParams.push(options.is_active ? 1 : 0);
	}
	const whereSQL = whereClauses.join(" AND ");
	const total = (await db.prepare(`SELECT COUNT(*) as cnt FROM milestone_readiness_rules WHERE ${whereSQL}`).bind(...whereParams).first())?.cnt || 0;
	return {
		items: (await db.prepare(`SELECT * FROM milestone_readiness_rules WHERE ${whereSQL} ORDER BY ${sortBy} ${sortDir} LIMIT ? OFFSET ?`).bind(...whereParams, perPage, offset).all()).results || [],
		total,
		page,
		per_page: perPage,
		total_pages: Math.ceil(total / perPage)
	};
}
/**
* Resolve effective rules for a milestone using scope hierarchy.
*
* Resolution order (most specific wins):
*   1. Milestone-specific rules (company_id + project_id + milestone_task_id)
*   2. Project-level rules (company_id + project_id + milestone_task_id IS NULL)
*   3. Company-wide rules (company_id + project_id IS NULL + milestone_task_id IS NULL)
*
* For each rule type, the most specific scope takes precedence.
* For requirement_weight rules, ALL applicable weights from all scopes are merged,
* with more specific scopes overriding less specific ones for the same requirement.
*
* Returns defaults when no rules are configured (backward compatible with Phase 11B).
*/
async function resolveEffectiveRules(db, companyId, projectId, milestoneTaskId) {
	const rules = (await db.prepare(`SELECT * FROM milestone_readiness_rules
     WHERE company_id = ?
       AND is_active = 1
       AND (project_id IS NULL OR project_id = ?)
       AND (milestone_task_id IS NULL OR milestone_task_id = ?)
     ORDER BY sort_order ASC`).bind(companyId, projectId, milestoneTaskId).all()).results || [];
	if (rules.length === 0) return {
		...DEFAULT_EFFECTIVE_RULES,
		requirement_weights: /* @__PURE__ */ new Map()
	};
	function scopePriority(rule) {
		if (rule.project_id && rule.milestone_task_id) return 3;
		if (rule.project_id && !rule.milestone_task_id) return 2;
		return 1;
	}
	let completionPolicy = "ALL_REQUIRED";
	let completionPolicyPriority = 0;
	let readinessThreshold = 100;
	let thresholdPriority = 0;
	let optionalBehavior = "EXCLUDE";
	let optionalBehaviorPriority = 0;
	let evidenceBehavior = "NOT_SATISFIED";
	let evidenceBehaviorPriority = 0;
	const weightsByRequirement = /* @__PURE__ */ new Map();
	for (const rule of rules) {
		const priority = scopePriority(rule);
		switch (rule.rule_type) {
			case "completion_policy":
				if (priority >= completionPolicyPriority) {
					completionPolicy = rule.rule_value;
					completionPolicyPriority = priority;
				}
				break;
			case "readiness_threshold":
				if (priority >= thresholdPriority) {
					readinessThreshold = parseFloat(rule.rule_value);
					thresholdPriority = priority;
				}
				break;
			case "optional_behavior":
				if (priority >= optionalBehaviorPriority) {
					optionalBehavior = rule.rule_value;
					optionalBehaviorPriority = priority;
				}
				break;
			case "evidence_behavior":
				if (priority >= evidenceBehaviorPriority) {
					evidenceBehavior = rule.rule_value;
					evidenceBehaviorPriority = priority;
				}
				break;
			case "requirement_weight":
				if (rule.requirement_id) {
					const existing = weightsByRequirement.get(rule.requirement_id);
					if (!existing || priority >= existing.priority) weightsByRequirement.set(rule.requirement_id, {
						weight: parseFloat(rule.rule_value),
						priority
					});
				}
				break;
		}
	}
	const requirementWeights = /* @__PURE__ */ new Map();
	for (const [reqId, entry] of weightsByRequirement) requirementWeights.set(reqId, entry.weight);
	return {
		completion_policy: completionPolicy,
		readiness_threshold: readinessThreshold,
		requirement_weights: requirementWeights,
		optional_behavior: optionalBehavior,
		evidence_behavior: evidenceBehavior
	};
}
/**
* Batch-resolve effective rules for multiple milestones in the same project.
* Used by project-level readiness calculation to avoid N+1 queries.
* Loads all rules for the project once and resolves per milestone.
*/
async function batchResolveEffectiveRules(db, companyId, projectId, milestoneTaskIds) {
	const result = /* @__PURE__ */ new Map();
	if (milestoneTaskIds.length === 0) return result;
	const placeholders = milestoneTaskIds.map(() => "?").join(",");
	const rules = (await db.prepare(`SELECT * FROM milestone_readiness_rules
     WHERE company_id = ?
       AND is_active = 1
       AND (project_id IS NULL OR project_id = ?)
       AND (milestone_task_id IS NULL OR milestone_task_id IN (${placeholders}))
     ORDER BY sort_order ASC`).bind(companyId, projectId, ...milestoneTaskIds).all()).results || [];
	if (rules.length === 0) {
		for (const msId of milestoneTaskIds) result.set(msId, {
			...DEFAULT_EFFECTIVE_RULES,
			requirement_weights: /* @__PURE__ */ new Map()
		});
		return result;
	}
	const companyWideRules = [];
	const projectLevelRules = [];
	const milestoneRulesMap = /* @__PURE__ */ new Map();
	for (const rule of rules) if (!rule.project_id && !rule.milestone_task_id) companyWideRules.push(rule);
	else if (rule.project_id && !rule.milestone_task_id) projectLevelRules.push(rule);
	else if (rule.milestone_task_id) {
		const existing = milestoneRulesMap.get(rule.milestone_task_id) || [];
		existing.push(rule);
		milestoneRulesMap.set(rule.milestone_task_id, existing);
	}
	for (const msId of milestoneTaskIds) {
		const milestoneSpecificRules = milestoneRulesMap.get(msId) || [];
		const applicableRules = [
			...companyWideRules,
			...projectLevelRules,
			...milestoneSpecificRules
		];
		if (applicableRules.length === 0) {
			result.set(msId, {
				...DEFAULT_EFFECTIVE_RULES,
				requirement_weights: /* @__PURE__ */ new Map()
			});
			continue;
		}
		result.set(msId, resolveRulesFromList(applicableRules));
	}
	return result;
}
/**
* Pure function: resolve effective rules from a pre-loaded list of rules.
* Used internally by batchResolveEffectiveRules.
*/
function resolveRulesFromList(rules) {
	function scopePriority(rule) {
		if (rule.project_id && rule.milestone_task_id) return 3;
		if (rule.project_id && !rule.milestone_task_id) return 2;
		return 1;
	}
	let completionPolicy = "ALL_REQUIRED";
	let completionPolicyPriority = 0;
	let readinessThreshold = 100;
	let thresholdPriority = 0;
	let optionalBehavior = "EXCLUDE";
	let optionalBehaviorPriority = 0;
	let evidenceBehavior = "NOT_SATISFIED";
	let evidenceBehaviorPriority = 0;
	const weightsByRequirement = /* @__PURE__ */ new Map();
	for (const rule of rules) {
		const priority = scopePriority(rule);
		switch (rule.rule_type) {
			case "completion_policy":
				if (priority >= completionPolicyPriority) {
					completionPolicy = rule.rule_value;
					completionPolicyPriority = priority;
				}
				break;
			case "readiness_threshold":
				if (priority >= thresholdPriority) {
					readinessThreshold = parseFloat(rule.rule_value);
					thresholdPriority = priority;
				}
				break;
			case "optional_behavior":
				if (priority >= optionalBehaviorPriority) {
					optionalBehavior = rule.rule_value;
					optionalBehaviorPriority = priority;
				}
				break;
			case "evidence_behavior":
				if (priority >= evidenceBehaviorPriority) {
					evidenceBehavior = rule.rule_value;
					evidenceBehaviorPriority = priority;
				}
				break;
			case "requirement_weight":
				if (rule.requirement_id) {
					const existing = weightsByRequirement.get(rule.requirement_id);
					if (!existing || priority >= existing.priority) weightsByRequirement.set(rule.requirement_id, {
						weight: parseFloat(rule.rule_value),
						priority
					});
				}
				break;
		}
	}
	const requirementWeights = /* @__PURE__ */ new Map();
	for (const [reqId, entry] of weightsByRequirement) requirementWeights.set(reqId, entry.weight);
	return {
		completion_policy: completionPolicy,
		readiness_threshold: readinessThreshold,
		requirement_weights: requirementWeights,
		optional_behavior: optionalBehavior,
		evidence_behavior: evidenceBehavior
	};
}
//#endregion
export { getRule as a, updateRule as c, deleteRule as i, batchResolveEffectiveRules as n, listRules as o, createRule as r, resolveEffectiveRules as s, DEFAULT_EFFECTIVE_RULES as t };
