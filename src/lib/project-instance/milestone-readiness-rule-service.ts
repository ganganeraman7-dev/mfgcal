/**
 * Milestone Readiness Rule Service
 *
 * Phase 11C: Configurable Milestone Readiness Rules
 *
 * Provides CRUD operations and rule resolution for configuring how milestone
 * readiness is evaluated. Supports scope hierarchy (Company → Project → Milestone)
 * where more specific rules override broader defaults.
 *
 * RULE TYPES:
 * - completion_policy: ALL_REQUIRED | THRESHOLD
 * - readiness_threshold: number (0-100), only applicable when policy is THRESHOLD
 * - requirement_weight: number (>0), per-requirement weight
 * - optional_behavior: EXCLUDE | INCLUDE_IN_PERCENTAGE
 * - evidence_behavior: NOT_SATISFIED | SATISFIED_WHEN_EMPTY
 *
 * DEFAULT BEHAVIOR (no rules configured):
 * - completion_policy = ALL_REQUIRED
 * - readiness_threshold = 100
 * - requirement_weight = 1 (equal weight for all)
 * - optional_behavior = EXCLUDE
 * - evidence_behavior = NOT_SATISFIED
 *
 * This preserves Phase 11B backward compatibility.
 *
 * All operations are company-scoped. No cross-company data access.
 */

import type {
  ServiceResult,
  ValidationError,
  PaginatedResult,
} from '../project/types';
import type {
  MilestoneReadinessRule,
  CreateReadinessRuleInput,
  UpdateReadinessRuleInput,
  ListReadinessRulesOptions,
  EffectiveReadinessRules,
  ReadinessRuleType,
  CompletionPolicyValue,
  OptionalBehaviorValue,
  EvidenceBehaviorValue,
  MilestoneReadinessRuleAuditAction,
} from './types';
import { logAudit } from '../audit';

// ─── Constants ────────────────────────────────────────────────────────────────

const VALID_RULE_TYPES: ReadinessRuleType[] = [
  'completion_policy',
  'readiness_threshold',
  'requirement_weight',
  'optional_behavior',
  'evidence_behavior',
];

const VALID_COMPLETION_POLICIES: CompletionPolicyValue[] = ['ALL_REQUIRED', 'THRESHOLD'];
const VALID_OPTIONAL_BEHAVIORS: OptionalBehaviorValue[] = ['EXCLUDE', 'INCLUDE_IN_PERCENTAGE'];
const VALID_EVIDENCE_BEHAVIORS: EvidenceBehaviorValue[] = ['NOT_SATISFIED', 'SATISFIED_WHEN_EMPTY'];

const DEFAULT_PAGE = 1;
const DEFAULT_PER_PAGE = 50;

/**
 * Default rules applied when no custom rules are configured.
 * This preserves Phase 11B behavior exactly.
 */
export const DEFAULT_EFFECTIVE_RULES: EffectiveReadinessRules = {
  completion_policy: 'ALL_REQUIRED',
  readiness_threshold: 100,
  requirement_weights: new Map(),
  optional_behavior: 'EXCLUDE',
  evidence_behavior: 'NOT_SATISFIED',
};

// ─── Internal Audit Helper ────────────────────────────────────────────────────

async function auditLog(
  db: D1Database,
  action: MilestoneReadinessRuleAuditAction,
  userId: string,
  userEmail: string,
  entityId: string,
  oldValue?: unknown,
  newValue?: unknown,
  ipAddress?: string,
): Promise<void> {
  await logAudit(db, {
    userId,
    userEmail,
    action: action as any,
    entityType: 'milestone_readiness_rule',
    entityId,
    oldValue,
    newValue,
    ipAddress,
  });
}

// ─── Validation ───────────────────────────────────────────────────────────────

function validateRuleValue(ruleType: ReadinessRuleType, ruleValue: string, requirementId?: string | null): ValidationError[] {
  const errors: ValidationError[] = [];

  switch (ruleType) {
    case 'completion_policy': {
      if (!VALID_COMPLETION_POLICIES.includes(ruleValue as CompletionPolicyValue)) {
        errors.push({
          field: 'rule_value',
          message: `Must be one of: ${VALID_COMPLETION_POLICIES.join(', ')}`,
          code: 'invalid_value',
        });
      }
      break;
    }
    case 'readiness_threshold': {
      const num = parseFloat(ruleValue);
      if (isNaN(num) || num < 0 || num > 100) {
        errors.push({
          field: 'rule_value',
          message: 'Must be a number between 0 and 100.',
          code: 'invalid_value',
        });
      }
      break;
    }
    case 'requirement_weight': {
      const weight = parseFloat(ruleValue);
      if (isNaN(weight) || weight <= 0) {
        errors.push({
          field: 'rule_value',
          message: 'Weight must be a positive number greater than 0.',
          code: 'invalid_value',
        });
      }
      if (!requirementId) {
        errors.push({
          field: 'requirement_id',
          message: 'requirement_id is required for requirement_weight rules.',
          code: 'required',
        });
      }
      break;
    }
    case 'optional_behavior': {
      if (!VALID_OPTIONAL_BEHAVIORS.includes(ruleValue as OptionalBehaviorValue)) {
        errors.push({
          field: 'rule_value',
          message: `Must be one of: ${VALID_OPTIONAL_BEHAVIORS.join(', ')}`,
          code: 'invalid_value',
        });
      }
      break;
    }
    case 'evidence_behavior': {
      if (!VALID_EVIDENCE_BEHAVIORS.includes(ruleValue as EvidenceBehaviorValue)) {
        errors.push({
          field: 'rule_value',
          message: `Must be one of: ${VALID_EVIDENCE_BEHAVIORS.join(', ')}`,
          code: 'invalid_value',
        });
      }
      break;
    }
    default: {
      errors.push({
        field: 'rule_type',
        message: `Unknown rule type: ${ruleType}`,
        code: 'invalid_value',
      });
    }
  }

  return errors;
}

function validateCreateInput(input: CreateReadinessRuleInput): ValidationError[] {
  const errors: ValidationError[] = [];

  if (!input.rule_type) {
    errors.push({ field: 'rule_type', message: 'rule_type is required.', code: 'required' });
    return errors;
  }

  if (!VALID_RULE_TYPES.includes(input.rule_type)) {
    errors.push({
      field: 'rule_type',
      message: `Must be one of: ${VALID_RULE_TYPES.join(', ')}`,
      code: 'invalid_value',
    });
    return errors;
  }

  if (!input.rule_value && input.rule_value !== '0') {
    errors.push({ field: 'rule_value', message: 'rule_value is required.', code: 'required' });
    return errors;
  }

  // milestone_task_id requires project_id
  if (input.milestone_task_id && !input.project_id) {
    errors.push({
      field: 'project_id',
      message: 'project_id is required when milestone_task_id is specified.',
      code: 'required',
    });
  }

  // requirement_weight requires requirement_id
  if (input.rule_type === 'requirement_weight' && !input.requirement_id) {
    errors.push({
      field: 'requirement_id',
      message: 'requirement_id is required for requirement_weight rules.',
      code: 'required',
    });
  }

  // Only requirement_weight should have requirement_id
  if (input.rule_type !== 'requirement_weight' && input.requirement_id) {
    errors.push({
      field: 'requirement_id',
      message: 'requirement_id is only applicable for requirement_weight rules.',
      code: 'invalid_value',
    });
  }

  if (input.sort_order !== undefined && input.sort_order !== null) {
    if (!Number.isInteger(input.sort_order) || input.sort_order < 0) {
      errors.push({ field: 'sort_order', message: 'Sort order must be a non-negative integer.', code: 'invalid_value' });
    }
  }

  // Validate rule_value for the given rule_type
  const valueErrors = validateRuleValue(input.rule_type, input.rule_value, input.requirement_id);
  errors.push(...valueErrors);

  return errors;
}

function validateUpdateInput(input: UpdateReadinessRuleInput, existingRuleType: ReadinessRuleType): ValidationError[] {
  const errors: ValidationError[] = [];

  if (input.rule_value !== undefined) {
    const valueErrors = validateRuleValue(existingRuleType, input.rule_value, input.requirement_id);
    errors.push(...valueErrors);
  }

  if (input.sort_order !== undefined && input.sort_order !== null) {
    if (!Number.isInteger(input.sort_order) || input.sort_order < 0) {
      errors.push({ field: 'sort_order', message: 'Sort order must be a non-negative integer.', code: 'invalid_value' });
    }
  }

  return errors;
}

// ─── CRUD Operations ──────────────────────────────────────────────────────────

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
export async function createRule(
  db: D1Database,
  companyId: string,
  input: CreateReadinessRuleInput,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<MilestoneReadinessRule>> {
  // Input validation
  const errors = validateCreateInput(input);
  if (errors.length > 0) {
    return { success: false, error: errors[0].message, errors };
  }

  // Validate project_id if provided
  if (input.project_id) {
    const project = await db.prepare(
      `SELECT id FROM projects WHERE id = ? AND company_id = ?`
    ).bind(input.project_id, companyId).first<{ id: string }>();

    if (!project) {
      return { success: false, error: 'Project not found.', errors: [{ field: 'project_id', message: 'Project not found.', code: 'not_found' }] };
    }
  }

  // Validate milestone_task_id if provided
  if (input.milestone_task_id) {
    const milestone = await db.prepare(
      `SELECT id, project_id, is_milestone FROM project_tasks WHERE id = ? AND company_id = ?`
    ).bind(input.milestone_task_id, companyId).first<{ id: string; project_id: string; is_milestone: number }>();

    if (!milestone) {
      return { success: false, error: 'Milestone task not found.', errors: [{ field: 'milestone_task_id', message: 'Milestone task not found.', code: 'not_found' }] };
    }

    if (milestone.is_milestone !== 1) {
      return { success: false, error: 'The specified task is not a milestone.', errors: [{ field: 'milestone_task_id', message: 'The specified task is not a milestone.', code: 'not_milestone' }] };
    }

    if (milestone.project_id !== input.project_id) {
      return { success: false, error: 'Milestone does not belong to the specified project.', errors: [{ field: 'milestone_task_id', message: 'Milestone does not belong to the specified project.', code: 'wrong_project' }] };
    }
  }

  // Validate requirement_id if provided
  if (input.requirement_id) {
    const requirement = await db.prepare(
      `SELECT id FROM milestone_readiness_requirements WHERE id = ? AND company_id = ?`
    ).bind(input.requirement_id, companyId).first<{ id: string }>();

    if (!requirement) {
      return { success: false, error: 'Requirement not found.', errors: [{ field: 'requirement_id', message: 'Requirement not found.', code: 'not_found' }] };
    }
  }

  // Check for duplicate rule at the same scope
  const existing = await db.prepare(
    `SELECT id FROM milestone_readiness_rules
     WHERE company_id = ?
       AND COALESCE(project_id, '') = ?
       AND COALESCE(milestone_task_id, '') = ?
       AND rule_type = ?
       AND COALESCE(requirement_id, '') = ?`
  ).bind(
    companyId,
    input.project_id || '',
    input.milestone_task_id || '',
    input.rule_type,
    input.requirement_id || '',
  ).first<{ id: string }>();

  if (existing) {
    return { success: false, error: 'A rule of this type already exists at this scope.', errors: [{ field: 'rule_type', message: 'Duplicate rule: a rule of this type already exists at this scope.', code: 'duplicate' }] };
  }

  // Create the rule
  const id = crypto.randomUUID();
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19);

  await db.prepare(
    `INSERT INTO milestone_readiness_rules (id, company_id, project_id, milestone_task_id, rule_type, rule_value, requirement_id, sort_order, is_active, created_by, updated_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`
  ).bind(
    id,
    companyId,
    input.project_id || null,
    input.milestone_task_id || null,
    input.rule_type,
    input.rule_value,
    input.requirement_id || null,
    input.sort_order ?? 0,
    userId,
    userId,
    now,
    now,
  ).run();

  // Fetch the created row
  const created = await db.prepare(
    `SELECT * FROM milestone_readiness_rules WHERE id = ?`
  ).bind(id).first<MilestoneReadinessRule>();

  // Audit
  await auditLog(db, 'milestone_readiness_rule.created', userId, userEmail, id, null, created, ipAddress);

  return { success: true, data: created! };
}

/**
 * Update an existing milestone readiness rule.
 */
export async function updateRule(
  db: D1Database,
  companyId: string,
  ruleId: string,
  input: UpdateReadinessRuleInput,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<MilestoneReadinessRule>> {
  // Fetch existing
  const existing = await db.prepare(
    `SELECT * FROM milestone_readiness_rules WHERE id = ? AND company_id = ?`
  ).bind(ruleId, companyId).first<MilestoneReadinessRule>();

  if (!existing) {
    return { success: false, error: 'Rule not found.', errors: [{ field: 'id', message: 'Rule not found.', code: 'not_found' }] };
  }

  // Input validation
  const errors = validateUpdateInput(input, existing.rule_type);
  if (errors.length > 0) {
    return { success: false, error: errors[0].message, errors };
  }

  // Build SET clause dynamically
  const setClauses: string[] = [];
  const params: any[] = [];

  if (input.rule_value !== undefined) {
    setClauses.push('rule_value = ?');
    params.push(input.rule_value);
  }

  if (input.requirement_id !== undefined) {
    setClauses.push('requirement_id = ?');
    params.push(input.requirement_id);
  }

  if (input.sort_order !== undefined) {
    setClauses.push('sort_order = ?');
    params.push(input.sort_order);
  }

  if (input.is_active !== undefined) {
    setClauses.push('is_active = ?');
    params.push(input.is_active ? 1 : 0);
  }

  if (setClauses.length === 0) {
    return { success: true, data: existing };
  }

  setClauses.push('updated_by = ?');
  params.push(userId);
  setClauses.push("updated_at = datetime('now')");

  params.push(ruleId);
  params.push(companyId);

  await db.prepare(
    `UPDATE milestone_readiness_rules SET ${setClauses.join(', ')} WHERE id = ? AND company_id = ?`
  ).bind(...params).run();

  // Fetch updated row
  const updated = await db.prepare(
    `SELECT * FROM milestone_readiness_rules WHERE id = ?`
  ).bind(ruleId).first<MilestoneReadinessRule>();

  // Determine audit action
  let auditAction: MilestoneReadinessRuleAuditAction = 'milestone_readiness_rule.updated';
  if (input.is_active === false && existing.is_active === 1) {
    auditAction = 'milestone_readiness_rule.deactivated';
  } else if (input.is_active === true && existing.is_active === 0) {
    auditAction = 'milestone_readiness_rule.activated';
  }

  await auditLog(db, auditAction, userId, userEmail, ruleId, existing, updated, ipAddress);

  return { success: true, data: updated! };
}

/**
 * Delete (deactivate) a milestone readiness rule.
 * Performs soft delete by setting is_active = 0.
 */
export async function deleteRule(
  db: D1Database,
  companyId: string,
  ruleId: string,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<void>> {
  const existing = await db.prepare(
    `SELECT * FROM milestone_readiness_rules WHERE id = ? AND company_id = ?`
  ).bind(ruleId, companyId).first<MilestoneReadinessRule>();

  if (!existing) {
    return { success: false, error: 'Rule not found.', errors: [{ field: 'id', message: 'Rule not found.', code: 'not_found' }] };
  }

  await db.prepare(
    `UPDATE milestone_readiness_rules SET is_active = 0, updated_by = ?, updated_at = datetime('now') WHERE id = ? AND company_id = ?`
  ).bind(userId, ruleId, companyId).run();

  await auditLog(db, 'milestone_readiness_rule.deleted', userId, userEmail, ruleId, existing, null, ipAddress);

  return { success: true };
}

/**
 * Get a single rule by ID with company isolation.
 */
export async function getRule(
  db: D1Database,
  companyId: string,
  ruleId: string,
): Promise<MilestoneReadinessRule | null> {
  return db.prepare(
    `SELECT * FROM milestone_readiness_rules WHERE id = ? AND company_id = ?`
  ).bind(ruleId, companyId).first<MilestoneReadinessRule>();
}

/**
 * List rules with pagination, filtering, and sorting.
 */
export async function listRules(
  db: D1Database,
  companyId: string,
  options?: ListReadinessRulesOptions,
): Promise<PaginatedResult<MilestoneReadinessRule>> {
  const page = options?.page || DEFAULT_PAGE;
  const perPage = options?.per_page || DEFAULT_PER_PAGE;
  const offset = (page - 1) * perPage;
  const sortBy = options?.sort_by || 'sort_order';
  const sortDir = options?.sort_dir || 'asc';

  const whereClauses: string[] = ['company_id = ?'];
  const whereParams: any[] = [companyId];

  if (options?.project_id !== undefined) {
    if (options.project_id === null) {
      whereClauses.push('project_id IS NULL');
    } else {
      whereClauses.push('project_id = ?');
      whereParams.push(options.project_id);
    }
  }

  if (options?.milestone_task_id !== undefined) {
    if (options.milestone_task_id === null) {
      whereClauses.push('milestone_task_id IS NULL');
    } else {
      whereClauses.push('milestone_task_id = ?');
      whereParams.push(options.milestone_task_id);
    }
  }

  if (options?.rule_type) {
    whereClauses.push('rule_type = ?');
    whereParams.push(options.rule_type);
  }

  if (options?.is_active !== undefined) {
    whereClauses.push('is_active = ?');
    whereParams.push(options.is_active ? 1 : 0);
  }

  const whereSQL = whereClauses.join(' AND ');

  const countResult = await db.prepare(
    `SELECT COUNT(*) as cnt FROM milestone_readiness_rules WHERE ${whereSQL}`
  ).bind(...whereParams).first<{ cnt: number }>();
  const total = countResult?.cnt || 0;

  const rows = await db.prepare(
    `SELECT * FROM milestone_readiness_rules WHERE ${whereSQL} ORDER BY ${sortBy} ${sortDir} LIMIT ? OFFSET ?`
  ).bind(...whereParams, perPage, offset).all<MilestoneReadinessRule>();

  return {
    items: rows.results || [],
    total,
    page,
    per_page: perPage,
    total_pages: Math.ceil(total / perPage),
  };
}

// ─── Rule Resolution ──────────────────────────────────────────────────────────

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
export async function resolveEffectiveRules(
  db: D1Database,
  companyId: string,
  projectId: string,
  milestoneTaskId: string,
): Promise<EffectiveReadinessRules> {
  // Load ALL active rules that could apply to this milestone in a single query.
  // Scopes: company-wide (project_id IS NULL), project-level, or milestone-specific.
  const allRules = await db.prepare(
    `SELECT * FROM milestone_readiness_rules
     WHERE company_id = ?
       AND is_active = 1
       AND (project_id IS NULL OR project_id = ?)
       AND (milestone_task_id IS NULL OR milestone_task_id = ?)
     ORDER BY sort_order ASC`
  ).bind(companyId, projectId, milestoneTaskId).all<MilestoneReadinessRule>();

  const rules = allRules.results || [];

  // If no rules → return defaults (Phase 11B behavior)
  if (rules.length === 0) {
    return { ...DEFAULT_EFFECTIVE_RULES, requirement_weights: new Map() };
  }

  // Group rules by scope priority (higher = more specific)
  // Scope 3: milestone-specific (project_id + milestone_task_id)
  // Scope 2: project-level (project_id, milestone_task_id IS NULL)
  // Scope 1: company-wide (project_id IS NULL, milestone_task_id IS NULL)
  function scopePriority(rule: MilestoneReadinessRule): number {
    if (rule.project_id && rule.milestone_task_id) return 3;
    if (rule.project_id && !rule.milestone_task_id) return 2;
    return 1;
  }

  // Resolve scalar rules: most specific scope wins
  let completionPolicy: CompletionPolicyValue = 'ALL_REQUIRED';
  let completionPolicyPriority = 0;

  let readinessThreshold = 100;
  let thresholdPriority = 0;

  let optionalBehavior: OptionalBehaviorValue = 'EXCLUDE';
  let optionalBehaviorPriority = 0;

  let evidenceBehavior: EvidenceBehaviorValue = 'NOT_SATISFIED';
  let evidenceBehaviorPriority = 0;

  // Merge requirement weights (more specific overrides less specific per requirement_id)
  const weightsByRequirement = new Map<string, { weight: number; priority: number }>();

  for (const rule of rules) {
    const priority = scopePriority(rule);

    switch (rule.rule_type) {
      case 'completion_policy': {
        if (priority >= completionPolicyPriority) {
          completionPolicy = rule.rule_value as CompletionPolicyValue;
          completionPolicyPriority = priority;
        }
        break;
      }
      case 'readiness_threshold': {
        if (priority >= thresholdPriority) {
          readinessThreshold = parseFloat(rule.rule_value);
          thresholdPriority = priority;
        }
        break;
      }
      case 'optional_behavior': {
        if (priority >= optionalBehaviorPriority) {
          optionalBehavior = rule.rule_value as OptionalBehaviorValue;
          optionalBehaviorPriority = priority;
        }
        break;
      }
      case 'evidence_behavior': {
        if (priority >= evidenceBehaviorPriority) {
          evidenceBehavior = rule.rule_value as EvidenceBehaviorValue;
          evidenceBehaviorPriority = priority;
        }
        break;
      }
      case 'requirement_weight': {
        if (rule.requirement_id) {
          const existing = weightsByRequirement.get(rule.requirement_id);
          if (!existing || priority >= existing.priority) {
            weightsByRequirement.set(rule.requirement_id, {
              weight: parseFloat(rule.rule_value),
              priority,
            });
          }
        }
        break;
      }
    }
  }

  // Build final weights map
  const requirementWeights = new Map<string, number>();
  for (const [reqId, entry] of weightsByRequirement) {
    requirementWeights.set(reqId, entry.weight);
  }

  return {
    completion_policy: completionPolicy,
    readiness_threshold: readinessThreshold,
    requirement_weights: requirementWeights,
    optional_behavior: optionalBehavior,
    evidence_behavior: evidenceBehavior,
  };
}

/**
 * Batch-resolve effective rules for multiple milestones in the same project.
 * Used by project-level readiness calculation to avoid N+1 queries.
 * Loads all rules for the project once and resolves per milestone.
 */
export async function batchResolveEffectiveRules(
  db: D1Database,
  companyId: string,
  projectId: string,
  milestoneTaskIds: string[],
): Promise<Map<string, EffectiveReadinessRules>> {
  const result = new Map<string, EffectiveReadinessRules>();

  if (milestoneTaskIds.length === 0) {
    return result;
  }

  // Load ALL active rules that could apply to any milestone in this project
  // Scopes: company-wide, project-level, or milestone-specific for any of the given milestones
  const placeholders = milestoneTaskIds.map(() => '?').join(',');
  const allRules = await db.prepare(
    `SELECT * FROM milestone_readiness_rules
     WHERE company_id = ?
       AND is_active = 1
       AND (project_id IS NULL OR project_id = ?)
       AND (milestone_task_id IS NULL OR milestone_task_id IN (${placeholders}))
     ORDER BY sort_order ASC`
  ).bind(companyId, projectId, ...milestoneTaskIds).all<MilestoneReadinessRule>();

  const rules = allRules.results || [];

  // If no rules at all → all milestones get defaults
  if (rules.length === 0) {
    for (const msId of milestoneTaskIds) {
      result.set(msId, { ...DEFAULT_EFFECTIVE_RULES, requirement_weights: new Map() });
    }
    return result;
  }

  // Categorize rules by their applicability
  const companyWideRules: MilestoneReadinessRule[] = [];
  const projectLevelRules: MilestoneReadinessRule[] = [];
  const milestoneRulesMap = new Map<string, MilestoneReadinessRule[]>();

  for (const rule of rules) {
    if (!rule.project_id && !rule.milestone_task_id) {
      companyWideRules.push(rule);
    } else if (rule.project_id && !rule.milestone_task_id) {
      projectLevelRules.push(rule);
    } else if (rule.milestone_task_id) {
      const existing = milestoneRulesMap.get(rule.milestone_task_id) || [];
      existing.push(rule);
      milestoneRulesMap.set(rule.milestone_task_id, existing);
    }
  }

  // Resolve for each milestone
  for (const msId of milestoneTaskIds) {
    const milestoneSpecificRules = milestoneRulesMap.get(msId) || [];
    const applicableRules = [...companyWideRules, ...projectLevelRules, ...milestoneSpecificRules];

    if (applicableRules.length === 0) {
      result.set(msId, { ...DEFAULT_EFFECTIVE_RULES, requirement_weights: new Map() });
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
function resolveRulesFromList(rules: MilestoneReadinessRule[]): EffectiveReadinessRules {
  function scopePriority(rule: MilestoneReadinessRule): number {
    if (rule.project_id && rule.milestone_task_id) return 3;
    if (rule.project_id && !rule.milestone_task_id) return 2;
    return 1;
  }

  let completionPolicy: CompletionPolicyValue = 'ALL_REQUIRED';
  let completionPolicyPriority = 0;

  let readinessThreshold = 100;
  let thresholdPriority = 0;

  let optionalBehavior: OptionalBehaviorValue = 'EXCLUDE';
  let optionalBehaviorPriority = 0;

  let evidenceBehavior: EvidenceBehaviorValue = 'NOT_SATISFIED';
  let evidenceBehaviorPriority = 0;

  const weightsByRequirement = new Map<string, { weight: number; priority: number }>();

  for (const rule of rules) {
    const priority = scopePriority(rule);

    switch (rule.rule_type) {
      case 'completion_policy': {
        if (priority >= completionPolicyPriority) {
          completionPolicy = rule.rule_value as CompletionPolicyValue;
          completionPolicyPriority = priority;
        }
        break;
      }
      case 'readiness_threshold': {
        if (priority >= thresholdPriority) {
          readinessThreshold = parseFloat(rule.rule_value);
          thresholdPriority = priority;
        }
        break;
      }
      case 'optional_behavior': {
        if (priority >= optionalBehaviorPriority) {
          optionalBehavior = rule.rule_value as OptionalBehaviorValue;
          optionalBehaviorPriority = priority;
        }
        break;
      }
      case 'evidence_behavior': {
        if (priority >= evidenceBehaviorPriority) {
          evidenceBehavior = rule.rule_value as EvidenceBehaviorValue;
          evidenceBehaviorPriority = priority;
        }
        break;
      }
      case 'requirement_weight': {
        if (rule.requirement_id) {
          const existing = weightsByRequirement.get(rule.requirement_id);
          if (!existing || priority >= existing.priority) {
            weightsByRequirement.set(rule.requirement_id, {
              weight: parseFloat(rule.rule_value),
              priority,
            });
          }
        }
        break;
      }
    }
  }

  const requirementWeights = new Map<string, number>();
  for (const [reqId, entry] of weightsByRequirement) {
    requirementWeights.set(reqId, entry.weight);
  }

  return {
    completion_policy: completionPolicy,
    readiness_threshold: readinessThreshold,
    requirement_weights: requirementWeights,
    optional_behavior: optionalBehavior,
    evidence_behavior: evidenceBehavior,
  };
}
