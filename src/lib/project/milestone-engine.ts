/**
 * Milestone Template Engine — Service Layer
 *
 * Phase 2.2: CRUD operations for project template milestones.
 * Handles create, read, update, delete, archive, activate, restore,
 * reorder, duplicate, copy between templates, bulk operations,
 * search, filtering, sorting, and pagination.
 *
 * All operations are company-scoped. No cross-company data access.
 * Reuses existing Audit Engine for change tracking.
 * Reuses existing Permission Engine (admin-only access enforced at API layer).
 *
 * Pattern: Follows the same service approach as template-engine.ts (Phase 2.1).
 */

import type {
  ProjectTemplateMilestone,
  CreateMilestoneInput,
  UpdateMilestoneInput,
  ServiceResult,
  ValidationError,
  PaginatedResult,
  ListMilestonesOptions,
  MilestoneSortField,
  MilestoneAuditAction,
  ReorderMilestoneInput,
  DuplicateMilestoneInput,
  CopyMilestonesInput,
  BulkMilestoneInput,
} from './types';
import { MILESTONE_LIMITS, PAGINATION_DEFAULTS } from './types';
import { logAudit } from '../audit';

// ─── Validation ───────────────────────────────────────────────────────────────

/**
 * Validate milestone code format.
 * Must be alphanumeric with underscores/hyphens, starting with a letter.
 */
function isValidMilestoneCode(code: string): boolean {
  return /^[A-Za-z][A-Za-z0-9_-]*$/.test(code);
}

/**
 * Validate input for creating a milestone.
 */
export function validateCreateMilestone(input: CreateMilestoneInput): ValidationError[] {
  const errors: ValidationError[] = [];

  // Required: milestone_code
  if (!input.milestone_code || !input.milestone_code.trim()) {
    errors.push({ field: 'milestone_code', message: 'Milestone code is required.', code: 'required' });
  } else if (input.milestone_code.trim().length > MILESTONE_LIMITS.MILESTONE_CODE_MAX) {
    errors.push({ field: 'milestone_code', message: `Milestone code must be at most ${MILESTONE_LIMITS.MILESTONE_CODE_MAX} characters.`, code: 'max_length' });
  } else if (!isValidMilestoneCode(input.milestone_code.trim())) {
    errors.push({ field: 'milestone_code', message: 'Milestone code must start with a letter and contain only letters, numbers, hyphens, and underscores.', code: 'format' });
  }

  // Required: milestone_name
  if (!input.milestone_name || !input.milestone_name.trim()) {
    errors.push({ field: 'milestone_name', message: 'Milestone name is required.', code: 'required' });
  } else if (input.milestone_name.trim().length > MILESTONE_LIMITS.MILESTONE_NAME_MAX) {
    errors.push({ field: 'milestone_name', message: `Milestone name must be at most ${MILESTONE_LIMITS.MILESTONE_NAME_MAX} characters.`, code: 'max_length' });
  }

  // Optional: description
  if (input.description && input.description.length > MILESTONE_LIMITS.DESCRIPTION_MAX) {
    errors.push({ field: 'description', message: `Description must be at most ${MILESTONE_LIMITS.DESCRIPTION_MAX} characters.`, code: 'max_length' });
  }

  // Optional: category
  if (input.category && input.category.length > MILESTONE_LIMITS.CATEGORY_MAX) {
    errors.push({ field: 'category', message: `Category must be at most ${MILESTONE_LIMITS.CATEGORY_MAX} characters.`, code: 'max_length' });
  }

  // Optional: estimated_duration_days
  if (input.estimated_duration_days !== undefined && input.estimated_duration_days !== null) {
    if (!Number.isInteger(input.estimated_duration_days)) {
      errors.push({ field: 'estimated_duration_days', message: 'Duration must be a whole number.', code: 'integer' });
    } else if (input.estimated_duration_days < MILESTONE_LIMITS.MIN_DURATION_DAYS) {
      errors.push({ field: 'estimated_duration_days', message: `Duration must be at least ${MILESTONE_LIMITS.MIN_DURATION_DAYS} day.`, code: 'min_value' });
    } else if (input.estimated_duration_days > MILESTONE_LIMITS.MAX_DURATION_DAYS) {
      errors.push({ field: 'estimated_duration_days', message: `Duration must be at most ${MILESTONE_LIMITS.MAX_DURATION_DAYS} days.`, code: 'max_value' });
    }
  }

  // Optional: sequence_no
  if (input.sequence_no !== undefined) {
    if (!Number.isInteger(input.sequence_no) || input.sequence_no < 1) {
      errors.push({ field: 'sequence_no', message: 'Sequence number must be a positive integer.', code: 'min_value' });
    } else if (input.sequence_no > MILESTONE_LIMITS.MAX_SEQUENCE_NO) {
      errors.push({ field: 'sequence_no', message: `Sequence number must be at most ${MILESTONE_LIMITS.MAX_SEQUENCE_NO}.`, code: 'max_value' });
    }
  }

  // Optional: reminder_before_due_days
  if (input.reminder_before_due_days !== undefined && input.reminder_before_due_days !== null) {
    if (!Number.isInteger(input.reminder_before_due_days) || input.reminder_before_due_days < 0) {
      errors.push({ field: 'reminder_before_due_days', message: 'Reminder days must be a non-negative integer.', code: 'min_value' });
    }
  }
  // Optional: escalation_after_due_days
  if (input.escalation_after_due_days !== undefined && input.escalation_after_due_days !== null) {
    if (!Number.isInteger(input.escalation_after_due_days) || input.escalation_after_due_days < 0) {
      errors.push({ field: 'escalation_after_due_days', message: 'Escalation days must be a non-negative integer.', code: 'min_value' });
    }
  }
  // Cross-validation: escalation >= reminder
  if (input.reminder_before_due_days != null && input.escalation_after_due_days != null) {
    if (input.escalation_after_due_days < input.reminder_before_due_days) {
      errors.push({ field: 'escalation_after_due_days', message: 'Escalation days must be >= reminder days.', code: 'cross_validation' });
    }
  }

  // Phase 9.4: Approval validation
  if (input.requires_approval && !input.approval_department_id?.trim()) {
    errors.push({ field: 'approval_department_id', message: 'Approval department is required when approval is enabled.', code: 'required' });
  }

  // Phase 9.4: Evidence config validation
  if (input.evidence_config) {
    const evidenceErrors = validateEvidenceConfigJson(input.evidence_config);
    errors.push(...evidenceErrors);
  }

  return errors;
}

/**
 * Validate evidence_config JSON string.
 * Ensures valid JSON, proper structure, non-empty labels, and warns about duplicate categories.
 */
export function validateEvidenceConfigJson(configStr: string): ValidationError[] {
  const errors: ValidationError[] = [];
  if (!configStr || configStr.trim() === '') return errors;

  let parsed: any;
  try {
    parsed = JSON.parse(configStr);
  } catch {
    errors.push({ field: 'evidence_config', message: 'Evidence configuration is not valid JSON.', code: 'invalid_json' });
    return errors;
  }

  // Extract requirements array from either format
  let requirements: any[];
  if (Array.isArray(parsed)) {
    requirements = parsed;
  } else if (typeof parsed === 'object' && parsed !== null) {
    requirements = parsed.requirements || [];
  } else {
    errors.push({ field: 'evidence_config', message: 'Evidence configuration must be a JSON object or array.', code: 'invalid_format' });
    return errors;
  }

  if (!Array.isArray(requirements)) {
    errors.push({ field: 'evidence_config', message: 'Evidence requirements must be an array.', code: 'invalid_format' });
    return errors;
  }

  if (requirements.length > 20) {
    errors.push({ field: 'evidence_config', message: 'Maximum 20 evidence requirements allowed.', code: 'max_length' });
    return errors;
  }

  const categories: string[] = [];
  for (let i = 0; i < requirements.length; i++) {
    const item = requirements[i];
    if (!item || typeof item !== 'object') {
      errors.push({ field: 'evidence_config', message: `Evidence requirement #${i + 1} is invalid.`, code: 'invalid_item' });
      continue;
    }
    if (!item.label || typeof item.label !== 'string' || item.label.trim() === '') {
      errors.push({ field: 'evidence_config', message: `Evidence requirement #${i + 1}: label is required.`, code: 'empty_label' });
    }
    if (!item.category || typeof item.category !== 'string' || item.category.trim() === '') {
      errors.push({ field: 'evidence_config', message: `Evidence requirement #${i + 1}: category is required.`, code: 'empty_category' });
    } else {
      const cat = item.category.trim().toLowerCase();
      if (categories.includes(cat)) {
        errors.push({ field: 'evidence_config', message: `Evidence requirement #${i + 1}: duplicate category "${item.category.trim()}".`, code: 'duplicate_category' });
      }
      categories.push(cat);
    }
  }

  return errors;
}

/**
 * Validate input for updating a milestone.
 * Only validates provided (non-undefined) fields.
 */
export function validateUpdateMilestone(input: UpdateMilestoneInput): ValidationError[] {
  const errors: ValidationError[] = [];

  if (input.milestone_code !== undefined) {
    if (!input.milestone_code || !input.milestone_code.trim()) {
      errors.push({ field: 'milestone_code', message: 'Milestone code cannot be empty.', code: 'required' });
    } else if (input.milestone_code.trim().length > MILESTONE_LIMITS.MILESTONE_CODE_MAX) {
      errors.push({ field: 'milestone_code', message: `Milestone code must be at most ${MILESTONE_LIMITS.MILESTONE_CODE_MAX} characters.`, code: 'max_length' });
    } else if (!isValidMilestoneCode(input.milestone_code.trim())) {
      errors.push({ field: 'milestone_code', message: 'Milestone code must start with a letter and contain only letters, numbers, hyphens, and underscores.', code: 'format' });
    }
  }

  if (input.milestone_name !== undefined) {
    if (!input.milestone_name || !input.milestone_name.trim()) {
      errors.push({ field: 'milestone_name', message: 'Milestone name cannot be empty.', code: 'required' });
    } else if (input.milestone_name.trim().length > MILESTONE_LIMITS.MILESTONE_NAME_MAX) {
      errors.push({ field: 'milestone_name', message: `Milestone name must be at most ${MILESTONE_LIMITS.MILESTONE_NAME_MAX} characters.`, code: 'max_length' });
    }
  }

  if (input.description !== undefined && input.description !== null) {
    if (input.description.length > MILESTONE_LIMITS.DESCRIPTION_MAX) {
      errors.push({ field: 'description', message: `Description must be at most ${MILESTONE_LIMITS.DESCRIPTION_MAX} characters.`, code: 'max_length' });
    }
  }

  if (input.category !== undefined && input.category !== null) {
    if (input.category.length > MILESTONE_LIMITS.CATEGORY_MAX) {
      errors.push({ field: 'category', message: `Category must be at most ${MILESTONE_LIMITS.CATEGORY_MAX} characters.`, code: 'max_length' });
    }
  }

  if (input.estimated_duration_days !== undefined && input.estimated_duration_days !== null) {
    if (!Number.isInteger(input.estimated_duration_days)) {
      errors.push({ field: 'estimated_duration_days', message: 'Duration must be a whole number.', code: 'integer' });
    } else if (input.estimated_duration_days < MILESTONE_LIMITS.MIN_DURATION_DAYS) {
      errors.push({ field: 'estimated_duration_days', message: `Duration must be at least ${MILESTONE_LIMITS.MIN_DURATION_DAYS} day.`, code: 'min_value' });
    } else if (input.estimated_duration_days > MILESTONE_LIMITS.MAX_DURATION_DAYS) {
      errors.push({ field: 'estimated_duration_days', message: `Duration must be at most ${MILESTONE_LIMITS.MAX_DURATION_DAYS} days.`, code: 'max_value' });
    }
  }

  if (input.sequence_no !== undefined) {
    if (!Number.isInteger(input.sequence_no) || input.sequence_no < 1) {
      errors.push({ field: 'sequence_no', message: 'Sequence number must be a positive integer.', code: 'min_value' });
    } else if (input.sequence_no > MILESTONE_LIMITS.MAX_SEQUENCE_NO) {
      errors.push({ field: 'sequence_no', message: `Sequence number must be at most ${MILESTONE_LIMITS.MAX_SEQUENCE_NO}.`, code: 'max_value' });
    }
  }

  // Optional: reminder_before_due_days
  if (input.reminder_before_due_days !== undefined && input.reminder_before_due_days !== null) {
    if (!Number.isInteger(input.reminder_before_due_days) || input.reminder_before_due_days < 0) {
      errors.push({ field: 'reminder_before_due_days', message: 'Reminder days must be a non-negative integer.', code: 'min_value' });
    }
  }
  // Optional: escalation_after_due_days
  if (input.escalation_after_due_days !== undefined && input.escalation_after_due_days !== null) {
    if (!Number.isInteger(input.escalation_after_due_days) || input.escalation_after_due_days < 0) {
      errors.push({ field: 'escalation_after_due_days', message: 'Escalation days must be a non-negative integer.', code: 'min_value' });
    }
  }
  // Cross-validation: escalation >= reminder
  if (input.reminder_before_due_days != null && input.escalation_after_due_days != null) {
    if (input.escalation_after_due_days < input.reminder_before_due_days) {
      errors.push({ field: 'escalation_after_due_days', message: 'Escalation days must be >= reminder days.', code: 'cross_validation' });
    }
  }

  // Phase 9.4: Approval validation
  if (input.requires_approval === true && input.approval_department_id !== undefined && !input.approval_department_id?.trim()) {
    errors.push({ field: 'approval_department_id', message: 'Approval department is required when approval is enabled.', code: 'required' });
  }

  // Phase 9.4: Evidence config validation
  if (input.evidence_config !== undefined && input.evidence_config !== null) {
    const evidenceErrors = validateEvidenceConfigJson(input.evidence_config);
    errors.push(...evidenceErrors);
  }

  return errors;
}

// ─── Duplicate Checks ─────────────────────────────────────────────────────────

/**
 * Check if a milestone_code already exists within this template (excluding a given ID).
 */
async function isCodeDuplicate(
  db: D1Database, templateId: string, code: string, excludeId?: string
): Promise<boolean> {
  const normalizedCode = code.trim().toUpperCase();
  const query = excludeId
    ? `SELECT id FROM project_template_milestones WHERE project_template_id = ? AND UPPER(milestone_code) = ? AND id != ?`
    : `SELECT id FROM project_template_milestones WHERE project_template_id = ? AND UPPER(milestone_code) = ?`;
  const params = excludeId ? [templateId, normalizedCode, excludeId] : [templateId, normalizedCode];
  const row = await db.prepare(query).bind(...params).first();
  return !!row;
}

/**
 * Check if a sequence_no already exists within this template (excluding a given ID).
 */
async function isSequenceDuplicate(
  db: D1Database, templateId: string, seqNo: number, excludeId?: string
): Promise<boolean> {
  const query = excludeId
    ? `SELECT id FROM project_template_milestones WHERE project_template_id = ? AND sequence_no = ? AND id != ?`
    : `SELECT id FROM project_template_milestones WHERE project_template_id = ? AND sequence_no = ?`;
  const params = excludeId ? [templateId, seqNo, excludeId] : [templateId, seqNo];
  const row = await db.prepare(query).bind(...params).first();
  return !!row;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Get the next available sequence number for a template.
 */
async function getNextSequenceNo(db: D1Database, templateId: string): Promise<number> {
  const row = await db.prepare(
    `SELECT MAX(sequence_no) as max_seq FROM project_template_milestones WHERE project_template_id = ?`
  ).bind(templateId).first<{ max_seq: number | null }>();
  return (row?.max_seq ?? 0) + 1;
}

/**
 * Get the next available sort_order for a template.
 */
async function getNextSortOrder(db: D1Database, templateId: string): Promise<number> {
  const row = await db.prepare(
    `SELECT MAX(sort_order) as max_sort FROM project_template_milestones WHERE project_template_id = ?`
  ).bind(templateId).first<{ max_sort: number | null }>();
  return (row?.max_sort ?? 0) + 1;
}

/**
 * Verify that a project template exists and belongs to the company.
 */
async function verifyTemplateOwnership(
  db: D1Database, companyId: string, templateId: string
): Promise<boolean> {
  const row = await db.prepare(
    `SELECT id FROM project_templates WHERE id = ? AND company_id = ?`
  ).bind(templateId, companyId).first();
  return !!row;
}

// ─── Audit Helper ─────────────────────────────────────────────────────────────

/**
 * Log an audit event for milestone template operations.
 */
async function auditMilestoneAction(
  db: D1Database,
  action: MilestoneAuditAction,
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
    entityType: 'milestone_template',
    entityId,
    oldValue,
    newValue,
    ipAddress,
  });
}


// ─── CRUD Operations ──────────────────────────────────────────────────────────

/**
 * Create a new milestone within a project template.
 *
 * @param db - D1 Database instance
 * @param companyId - Company scope
 * @param templateId - Parent project template ID
 * @param input - Milestone creation input
 * @param userId - User performing the action
 * @param userEmail - User email for audit
 * @param ipAddress - Client IP for audit
 */
export async function createMilestone(
  db: D1Database,
  companyId: string,
  templateId: string,
  input: CreateMilestoneInput,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<ProjectTemplateMilestone>> {
  // Verify template exists and belongs to company
  if (!(await verifyTemplateOwnership(db, companyId, templateId))) {
    return { success: false, error: 'Project template not found.' };
  }

  // Validate input
  const errors = validateCreateMilestone(input);
  if (errors.length > 0) {
    return { success: false, error: 'Validation failed.', errors };
  }

  const code = input.milestone_code.trim();
  const name = input.milestone_name.trim();

  // Check milestone_code duplicate within template
  if (await isCodeDuplicate(db, templateId, code)) {
    return { success: false, error: 'Validation failed.', errors: [{ field: 'milestone_code', message: 'A milestone with this code already exists in this template.', code: 'duplicate' }] };
  }

  // Auto-assign sequence_no if not provided
  const sequenceNo = input.sequence_no ?? await getNextSequenceNo(db, templateId);

  // Check sequence_no duplicate within template
  if (await isSequenceDuplicate(db, templateId, sequenceNo)) {
    return { success: false, error: 'Validation failed.', errors: [{ field: 'sequence_no', message: 'A milestone with this sequence number already exists in this template.', code: 'duplicate' }] };
  }

  // Auto-assign sort_order if not provided
  const sortOrder = input.sort_order ?? await getNextSortOrder(db, templateId);

  const id = crypto.randomUUID();

  await db.prepare(
    `INSERT INTO project_template_milestones (id, company_id, project_template_id, sequence_no, milestone_code, milestone_name, description, category, is_required, estimated_duration_days, sort_order, is_active, responsible_department_id, responsible_role, auto_assign, notify_assignee, reminder_before_due_days, escalation_after_due_days, requires_approval, approval_department_id, approval_user_id, evidence_config, created_by, updated_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    id,
    companyId,
    templateId,
    sequenceNo,
    code,
    name,
    input.description?.trim() || null,
    input.category?.trim() || null,
    input.is_required === false ? 0 : 1,
    input.estimated_duration_days ?? null,
    sortOrder,
    input.responsible_department_id?.trim() || null,
    input.responsible_role?.trim() || null,
    input.auto_assign === false ? 0 : 1,
    input.notify_assignee ? 1 : 0,
    input.reminder_before_due_days ?? null,
    input.escalation_after_due_days ?? null,
    input.requires_approval ? 1 : 0,
    input.approval_department_id?.trim() || null,
    input.approval_user_id?.trim() || null,
    input.evidence_config?.trim() || null,
    userId,
    userId,
  ).run();

  const created = await db.prepare(
    `SELECT * FROM project_template_milestones WHERE id = ?`
  ).bind(id).first<ProjectTemplateMilestone>();

  // Audit
  await auditMilestoneAction(db, 'milestone_template.created', userId, userEmail, id, null, created, ipAddress);

  return { success: true, data: created! };
}

/**
 * Get a single milestone by ID.
 * Verifies company ownership through the parent template.
 */
export async function getMilestone(
  db: D1Database,
  companyId: string,
  milestoneId: string,
): Promise<ProjectTemplateMilestone | null> {
  const row = await db.prepare(
    `SELECT * FROM project_template_milestones WHERE id = ? AND company_id = ?`
  ).bind(milestoneId, companyId).first<ProjectTemplateMilestone>();
  return row || null;
}

/**
 * List milestones for a template with filtering, searching, sorting, and pagination.
 */
export async function listMilestones(
  db: D1Database,
  companyId: string,
  templateId: string,
  options: ListMilestonesOptions = {},
): Promise<PaginatedResult<ProjectTemplateMilestone>> {
  // Verify template belongs to company
  if (!(await verifyTemplateOwnership(db, companyId, templateId))) {
    return { items: [], total: 0, page: 1, per_page: PAGINATION_DEFAULTS.PER_PAGE, total_pages: 0 };
  }

  const {
    search,
    is_active,
    is_required,
    category,
    sort_by = 'sort_order',
    sort_dir = 'asc',
    page = PAGINATION_DEFAULTS.PAGE,
    per_page = PAGINATION_DEFAULTS.PER_PAGE,
  } = options;

  const safePage = Math.max(1, page);
  const safePerPage = Math.min(Math.max(1, per_page), PAGINATION_DEFAULTS.MAX_PER_PAGE);
  const offset = (safePage - 1) * safePerPage;

  // Build WHERE clause
  const conditions: string[] = ['project_template_id = ?', 'company_id = ?'];
  const params: any[] = [templateId, companyId];

  if (is_active !== undefined) {
    conditions.push('is_active = ?');
    params.push(is_active ? 1 : 0);
  }

  if (is_required !== undefined) {
    conditions.push('is_required = ?');
    params.push(is_required ? 1 : 0);
  }

  if (category) {
    conditions.push('category = ?');
    params.push(category);
  }

  if (search && search.trim()) {
    const term = `%${search.trim()}%`;
    conditions.push('(milestone_name LIKE ? OR milestone_code LIKE ? OR description LIKE ?)');
    params.push(term, term, term);
  }

  const whereClause = conditions.join(' AND ');

  // Validate sort field
  const validSortFields: MilestoneSortField[] = ['sort_order', 'sequence_no', 'milestone_name', 'milestone_code', 'created_at', 'updated_at'];
  const safeSortBy = validSortFields.includes(sort_by) ? sort_by : 'sort_order';
  const safeSortDir = sort_dir === 'desc' ? 'DESC' : 'ASC';

  // Count total
  const countRow = await db.prepare(
    `SELECT COUNT(*) as cnt FROM project_template_milestones WHERE ${whereClause}`
  ).bind(...params).first<{ cnt: number }>();
  const total = countRow?.cnt || 0;

  // Fetch page
  const { results } = await db.prepare(
    `SELECT * FROM project_template_milestones WHERE ${whereClause} ORDER BY ${safeSortBy} ${safeSortDir} LIMIT ? OFFSET ?`
  ).bind(...params, safePerPage, offset).all<ProjectTemplateMilestone>();

  return {
    items: results || [],
    total,
    page: safePage,
    per_page: safePerPage,
    total_pages: Math.ceil(total / safePerPage),
  };
}


/**
 * Update a milestone.
 * Only updates provided fields (partial update supported).
 */
export async function updateMilestone(
  db: D1Database,
  companyId: string,
  milestoneId: string,
  input: UpdateMilestoneInput,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<ProjectTemplateMilestone>> {
  const existing = await getMilestone(db, companyId, milestoneId);
  if (!existing) {
    return { success: false, error: 'Milestone not found.' };
  }

  // Validate input
  const errors = validateUpdateMilestone(input);
  if (errors.length > 0) {
    return { success: false, error: 'Validation failed.', errors };
  }

  // Phase 9.4: Cross-validate approval — check resulting state
  const resultingRequiresApproval = input.requires_approval !== undefined ? input.requires_approval : (existing.requires_approval === 1);
  const resultingApprovalDept = input.approval_department_id !== undefined ? input.approval_department_id : existing.approval_department_id;
  if (resultingRequiresApproval && !resultingApprovalDept?.trim()) {
    return { success: false, error: 'Validation failed.', errors: [{ field: 'approval_department_id', message: 'Approval department is required when approval is enabled.', code: 'required' }] };
  }

  // Check code duplicate if changing
  if (input.milestone_code !== undefined) {
    const code = input.milestone_code.trim();
    if (await isCodeDuplicate(db, existing.project_template_id, code, milestoneId)) {
      return { success: false, error: 'Validation failed.', errors: [{ field: 'milestone_code', message: 'A milestone with this code already exists in this template.', code: 'duplicate' }] };
    }
  }

  // Check sequence_no duplicate if changing
  if (input.sequence_no !== undefined) {
    if (await isSequenceDuplicate(db, existing.project_template_id, input.sequence_no, milestoneId)) {
      return { success: false, error: 'Validation failed.', errors: [{ field: 'sequence_no', message: 'A milestone with this sequence number already exists in this template.', code: 'duplicate' }] };
    }
  }

  // Build SET clause dynamically
  const setClauses: string[] = [];
  const setParams: any[] = [];

  if (input.milestone_code !== undefined) {
    setClauses.push('milestone_code = ?');
    setParams.push(input.milestone_code.trim());
  }
  if (input.milestone_name !== undefined) {
    setClauses.push('milestone_name = ?');
    setParams.push(input.milestone_name.trim());
  }
  if (input.description !== undefined) {
    setClauses.push('description = ?');
    setParams.push(input.description?.trim() || null);
  }
  if (input.category !== undefined) {
    setClauses.push('category = ?');
    setParams.push(input.category?.trim() || null);
  }
  if (input.is_required !== undefined) {
    setClauses.push('is_required = ?');
    setParams.push(input.is_required ? 1 : 0);
  }
  if (input.estimated_duration_days !== undefined) {
    setClauses.push('estimated_duration_days = ?');
    setParams.push(input.estimated_duration_days ?? null);
  }
  if (input.sequence_no !== undefined) {
    setClauses.push('sequence_no = ?');
    setParams.push(input.sequence_no);
  }
  if (input.sort_order !== undefined) {
    setClauses.push('sort_order = ?');
    setParams.push(input.sort_order);
  }
  if (input.responsible_department_id !== undefined) {
    setClauses.push('responsible_department_id = ?');
    setParams.push(input.responsible_department_id?.trim() || null);
  }
  if (input.responsible_role !== undefined) {
    setClauses.push('responsible_role = ?');
    setParams.push(input.responsible_role?.trim() || null);
  }
  if (input.auto_assign !== undefined) {
    setClauses.push('auto_assign = ?');
    setParams.push(input.auto_assign ? 1 : 0);
  }
  if (input.notify_assignee !== undefined) {
    setClauses.push('notify_assignee = ?');
    setParams.push(input.notify_assignee ? 1 : 0);
  }
  if (input.reminder_before_due_days !== undefined) {
    setClauses.push('reminder_before_due_days = ?');
    setParams.push(input.reminder_before_due_days ?? null);
  }
  if (input.escalation_after_due_days !== undefined) {
    setClauses.push('escalation_after_due_days = ?');
    setParams.push(input.escalation_after_due_days ?? null);
  }
  // Phase 9.4: Approval & Evidence fields
  if (input.requires_approval !== undefined) {
    setClauses.push('requires_approval = ?');
    setParams.push(input.requires_approval ? 1 : 0);
  }
  if (input.approval_department_id !== undefined) {
    setClauses.push('approval_department_id = ?');
    setParams.push(input.approval_department_id?.trim() || null);
  }
  if (input.approval_user_id !== undefined) {
    setClauses.push('approval_user_id = ?');
    setParams.push(input.approval_user_id?.trim() || null);
  }
  if (input.evidence_config !== undefined) {
    setClauses.push('evidence_config = ?');
    setParams.push(input.evidence_config?.trim() || null);
  }

  if (setClauses.length === 0) {
    return { success: true, data: existing };
  }

  // Always update timestamps
  setClauses.push("updated_at = datetime('now')");
  setClauses.push('updated_by = ?');
  setParams.push(userId);

  await db.prepare(
    `UPDATE project_template_milestones SET ${setClauses.join(', ')} WHERE id = ? AND company_id = ?`
  ).bind(...setParams, milestoneId, companyId).run();

  const updated = await getMilestone(db, companyId, milestoneId);

  // Audit
  await auditMilestoneAction(db, 'milestone_template.updated', userId, userEmail, milestoneId, existing, updated, ipAddress);

  return { success: true, data: updated! };
}

/**
 * Archive a milestone (soft delete — sets is_active = 0).
 */
export async function archiveMilestone(
  db: D1Database,
  companyId: string,
  milestoneId: string,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<ProjectTemplateMilestone>> {
  const existing = await getMilestone(db, companyId, milestoneId);
  if (!existing) {
    return { success: false, error: 'Milestone not found.' };
  }

  if (existing.is_active === 0) {
    return { success: false, error: 'Milestone is already archived.' };
  }

  await db.prepare(
    `UPDATE project_template_milestones SET is_active = 0, updated_at = datetime('now'), updated_by = ? WHERE id = ? AND company_id = ?`
  ).bind(userId, milestoneId, companyId).run();

  const updated = await getMilestone(db, companyId, milestoneId);

  await auditMilestoneAction(db, 'milestone_template.archived', userId, userEmail, milestoneId, existing, updated, ipAddress);

  return { success: true, data: updated! };
}

/**
 * Activate a milestone (set is_active = 1).
 */
export async function activateMilestone(
  db: D1Database,
  companyId: string,
  milestoneId: string,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<ProjectTemplateMilestone>> {
  const existing = await getMilestone(db, companyId, milestoneId);
  if (!existing) {
    return { success: false, error: 'Milestone not found.' };
  }

  if (existing.is_active === 1) {
    return { success: false, error: 'Milestone is already active.' };
  }

  await db.prepare(
    `UPDATE project_template_milestones SET is_active = 1, updated_at = datetime('now'), updated_by = ? WHERE id = ? AND company_id = ?`
  ).bind(userId, milestoneId, companyId).run();

  const updated = await getMilestone(db, companyId, milestoneId);

  await auditMilestoneAction(db, 'milestone_template.activated', userId, userEmail, milestoneId, existing, updated, ipAddress);

  return { success: true, data: updated! };
}

/**
 * Restore an archived milestone (alias for activate with different audit action).
 */
export async function restoreMilestone(
  db: D1Database,
  companyId: string,
  milestoneId: string,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<ProjectTemplateMilestone>> {
  const existing = await getMilestone(db, companyId, milestoneId);
  if (!existing) {
    return { success: false, error: 'Milestone not found.' };
  }

  if (existing.is_active === 1) {
    return { success: false, error: 'Milestone is already active.' };
  }

  await db.prepare(
    `UPDATE project_template_milestones SET is_active = 1, updated_at = datetime('now'), updated_by = ? WHERE id = ? AND company_id = ?`
  ).bind(userId, milestoneId, companyId).run();

  const updated = await getMilestone(db, companyId, milestoneId);

  await auditMilestoneAction(db, 'milestone_template.restored', userId, userEmail, milestoneId, existing, updated, ipAddress);

  return { success: true, data: updated! };
}

/**
 * Permanently delete a milestone (hard delete).
 * Only allowed for archived/inactive milestones.
 */
export async function deleteMilestone(
  db: D1Database,
  companyId: string,
  milestoneId: string,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult> {
  const existing = await getMilestone(db, companyId, milestoneId);
  if (!existing) {
    return { success: false, error: 'Milestone not found.' };
  }

  if (existing.is_active === 1) {
    return { success: false, error: 'Cannot delete an active milestone. Archive it first.' };
  }

  await db.prepare(
    `DELETE FROM project_template_milestones WHERE id = ? AND company_id = ?`
  ).bind(milestoneId, companyId).run();

  await auditMilestoneAction(db, 'milestone_template.deleted', userId, userEmail, milestoneId, existing, null, ipAddress);

  return { success: true };
}


// ─── Reorder ──────────────────────────────────────────────────────────────────

/**
 * Reorder milestones within a template.
 * Accepts an array of { id, sort_order } pairs and updates all at once.
 */
export async function reorderMilestones(
  db: D1Database,
  companyId: string,
  templateId: string,
  items: ReorderMilestoneInput[],
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult> {
  if (!items || items.length === 0) {
    return { success: false, error: 'No items provided for reorder.' };
  }

  // Verify template belongs to company
  if (!(await verifyTemplateOwnership(db, companyId, templateId))) {
    return { success: false, error: 'Project template not found.' };
  }

  // Validate all IDs belong to this template and company
  for (const item of items) {
    const milestone = await getMilestone(db, companyId, item.id);
    if (!milestone) {
      return { success: false, error: `Milestone ${item.id} not found.` };
    }
    if (milestone.project_template_id !== templateId) {
      return { success: false, error: `Milestone ${item.id} does not belong to this template.` };
    }
  }

  // Update sort_order for each milestone
  for (const item of items) {
    await db.prepare(
      `UPDATE project_template_milestones SET sort_order = ?, updated_at = datetime('now'), updated_by = ? WHERE id = ? AND company_id = ?`
    ).bind(item.sort_order, userId, item.id, companyId).run();
  }

  // Audit
  await auditMilestoneAction(
    db, 'milestone_template.reordered', userId, userEmail, templateId,
    null, { items: items.map(i => ({ id: i.id, sort_order: i.sort_order })) }, ipAddress
  );

  return { success: true };
}

// ─── Duplicate ────────────────────────────────────────────────────────────────

/**
 * Duplicate a milestone within the same template.
 * Creates a copy with a new code (and optionally new name).
 */
export async function duplicateMilestone(
  db: D1Database,
  companyId: string,
  templateId: string,
  input: DuplicateMilestoneInput,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<ProjectTemplateMilestone>> {
  // Verify template belongs to company
  if (!(await verifyTemplateOwnership(db, companyId, templateId))) {
    return { success: false, error: 'Project template not found.' };
  }

  // Get source milestone
  const source = await getMilestone(db, companyId, input.source_id);
  if (!source) {
    return { success: false, error: 'Source milestone not found.' };
  }
  if (source.project_template_id !== templateId) {
    return { success: false, error: 'Source milestone does not belong to this template.' };
  }

  // Create a copy with new code
  const result = await createMilestone(db, companyId, templateId, {
    milestone_code: input.new_milestone_code,
    milestone_name: input.new_milestone_name || `${source.milestone_name} (Copy)`,
    description: source.description,
    category: source.category,
    is_required: source.is_required === 1,
    estimated_duration_days: source.estimated_duration_days,
  }, userId, userEmail, ipAddress);

  if (result.success) {
    // Update audit to record duplication context
    await auditMilestoneAction(
      db, 'milestone_template.duplicated', userId, userEmail, result.data!.id,
      { source_id: input.source_id }, result.data, ipAddress
    );
  }

  return result;
}

// ─── Copy Between Templates ───────────────────────────────────────────────────

/**
 * Copy milestones from one template to another.
 * Milestones are duplicated with new IDs and auto-assigned sequences.
 */
export async function copyMilestones(
  db: D1Database,
  companyId: string,
  targetTemplateId: string,
  input: CopyMilestonesInput,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<ProjectTemplateMilestone[]>> {
  // Verify target template belongs to company
  if (!(await verifyTemplateOwnership(db, companyId, targetTemplateId))) {
    return { success: false, error: 'Target project template not found.' };
  }

  // Verify source template belongs to company
  if (!(await verifyTemplateOwnership(db, companyId, input.source_template_id))) {
    return { success: false, error: 'Source project template not found.' };
  }

  if (!input.milestone_ids || input.milestone_ids.length === 0) {
    return { success: false, error: 'No milestone IDs provided.' };
  }

  const copied: ProjectTemplateMilestone[] = [];
  const errors: string[] = [];

  for (const sourceId of input.milestone_ids) {
    const source = await getMilestone(db, companyId, sourceId);
    if (!source) {
      errors.push(`Milestone ${sourceId} not found.`);
      continue;
    }
    if (source.project_template_id !== input.source_template_id) {
      errors.push(`Milestone ${sourceId} does not belong to source template.`);
      continue;
    }

    // Generate a unique code for the target template
    let newCode = source.milestone_code;
    let attempt = 0;
    while (await isCodeDuplicate(db, targetTemplateId, newCode)) {
      attempt++;
      newCode = `${source.milestone_code}-${attempt}`;
    }

    const result = await createMilestone(db, companyId, targetTemplateId, {
      milestone_code: newCode,
      milestone_name: source.milestone_name,
      description: source.description,
      category: source.category,
      is_required: source.is_required === 1,
      estimated_duration_days: source.estimated_duration_days,
    }, userId, userEmail, ipAddress);

    if (result.success && result.data) {
      copied.push(result.data);
    } else {
      errors.push(`Failed to copy milestone ${sourceId}: ${result.error}`);
    }
  }

  if (copied.length > 0) {
    await auditMilestoneAction(
      db, 'milestone_template.copied', userId, userEmail, targetTemplateId,
      { source_template_id: input.source_template_id, milestone_ids: input.milestone_ids },
      { copied_count: copied.length, copied_ids: copied.map(m => m.id) },
      ipAddress
    );
  }

  if (errors.length > 0 && copied.length === 0) {
    return { success: false, error: errors.join(' ') };
  }

  return { success: true, data: copied };
}

// ─── Bulk Operations ──────────────────────────────────────────────────────────

/**
 * Bulk archive milestones.
 */
export async function bulkArchiveMilestones(
  db: D1Database,
  companyId: string,
  input: BulkMilestoneInput,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<{ archived: number; skipped: number }>> {
  if (!input.milestone_ids || input.milestone_ids.length === 0) {
    return { success: false, error: 'No milestone IDs provided.' };
  }

  let archived = 0;
  let skipped = 0;

  for (const id of input.milestone_ids) {
    const milestone = await getMilestone(db, companyId, id);
    if (!milestone || milestone.is_active === 0) {
      skipped++;
      continue;
    }
    await db.prepare(
      `UPDATE project_template_milestones SET is_active = 0, updated_at = datetime('now'), updated_by = ? WHERE id = ? AND company_id = ?`
    ).bind(userId, id, companyId).run();
    archived++;
  }

  await auditMilestoneAction(
    db, 'milestone_template.bulk_archived', userId, userEmail, input.milestone_ids[0],
    null, { milestone_ids: input.milestone_ids, archived, skipped }, ipAddress
  );

  return { success: true, data: { archived, skipped } };
}

/**
 * Bulk activate milestones.
 */
export async function bulkActivateMilestones(
  db: D1Database,
  companyId: string,
  input: BulkMilestoneInput,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<{ activated: number; skipped: number }>> {
  if (!input.milestone_ids || input.milestone_ids.length === 0) {
    return { success: false, error: 'No milestone IDs provided.' };
  }

  let activated = 0;
  let skipped = 0;

  for (const id of input.milestone_ids) {
    const milestone = await getMilestone(db, companyId, id);
    if (!milestone || milestone.is_active === 1) {
      skipped++;
      continue;
    }
    await db.prepare(
      `UPDATE project_template_milestones SET is_active = 1, updated_at = datetime('now'), updated_by = ? WHERE id = ? AND company_id = ?`
    ).bind(userId, id, companyId).run();
    activated++;
  }

  await auditMilestoneAction(
    db, 'milestone_template.bulk_activated', userId, userEmail, input.milestone_ids[0],
    null, { milestone_ids: input.milestone_ids, activated, skipped }, ipAddress
  );

  return { success: true, data: { activated, skipped } };
}

/**
 * Bulk delete milestones (hard delete).
 * Only deletes archived/inactive milestones.
 */
export async function bulkDeleteMilestones(
  db: D1Database,
  companyId: string,
  input: BulkMilestoneInput,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<{ deleted: number; skipped: number }>> {
  if (!input.milestone_ids || input.milestone_ids.length === 0) {
    return { success: false, error: 'No milestone IDs provided.' };
  }

  let deleted = 0;
  let skipped = 0;

  for (const id of input.milestone_ids) {
    const milestone = await getMilestone(db, companyId, id);
    if (!milestone) {
      skipped++;
      continue;
    }
    if (milestone.is_active === 1) {
      skipped++; // Cannot hard-delete active milestones
      continue;
    }
    await db.prepare(
      `DELETE FROM project_template_milestones WHERE id = ? AND company_id = ?`
    ).bind(id, companyId).run();
    deleted++;
  }

  await auditMilestoneAction(
    db, 'milestone_template.bulk_deleted', userId, userEmail, input.milestone_ids[0],
    null, { milestone_ids: input.milestone_ids, deleted, skipped }, ipAddress
  );

  return { success: true, data: { deleted, skipped } };
}
