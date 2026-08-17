/**
 * Milestone Readiness Requirement Service
 *
 * Phase 11A: Foundation for milestone readiness tracking.
 *
 * Provides CRUD operations for defining which activities (tasks) must be
 * completed/approved/evidence-submitted before a milestone is considered "ready".
 *
 * This is SEPARATE from scheduling dependencies (project_task_dependencies).
 * Scheduling = temporal ordering. Readiness = completion gate for milestones.
 *
 * All operations are company-scoped. No cross-company data access.
 * Reuses existing Audit Engine for change tracking.
 */

import type {
  ServiceResult,
  ValidationError,
  PaginatedResult,
} from '../project/types';
import type {
  MilestoneReadinessRequirement,
  CreateReadinessRequirementInput,
  UpdateReadinessRequirementInput,
  ListReadinessRequirementsOptions,
  MilestoneReadinessAuditAction,
} from './types';
import { logAudit } from '../audit';

// ─── Constants ────────────────────────────────────────────────────────────────

const VALID_REQUIREMENT_TYPES = ['required', 'optional'] as const;
const VALID_COMPLETION_CRITERIA = ['completed', 'approved', 'evidence_submitted'] as const;
const DEFAULT_PAGE = 1;
const DEFAULT_PER_PAGE = 50;

// ─── Internal Audit Helper ────────────────────────────────────────────────────

async function auditLog(
  db: D1Database,
  action: MilestoneReadinessAuditAction,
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
    entityType: 'milestone_readiness_requirement',
    entityId,
    oldValue,
    newValue,
    ipAddress,
  });
}

// ─── Validation ───────────────────────────────────────────────────────────────

function validateCreateInput(input: CreateReadinessRequirementInput): ValidationError[] {
  const errors: ValidationError[] = [];

  if (!input.project_id || !input.project_id.trim()) {
    errors.push({ field: 'project_id', message: 'Project ID is required.', code: 'required' });
  }

  if (!input.milestone_task_id || !input.milestone_task_id.trim()) {
    errors.push({ field: 'milestone_task_id', message: 'Milestone task ID is required.', code: 'required' });
  }

  if (!input.required_task_id || !input.required_task_id.trim()) {
    errors.push({ field: 'required_task_id', message: 'Required task ID is required.', code: 'required' });
  }

  if (input.milestone_task_id && input.required_task_id && input.milestone_task_id === input.required_task_id) {
    errors.push({ field: 'required_task_id', message: 'Required task cannot be the same as the milestone task.', code: 'self_reference' });
  }

  if (input.requirement_type && !VALID_REQUIREMENT_TYPES.includes(input.requirement_type as any)) {
    errors.push({ field: 'requirement_type', message: 'Must be "required" or "optional".', code: 'invalid_value' });
  }

  if (input.completion_criteria && !VALID_COMPLETION_CRITERIA.includes(input.completion_criteria as any)) {
    errors.push({ field: 'completion_criteria', message: 'Must be "completed", "approved", or "evidence_submitted".', code: 'invalid_value' });
  }

  if (input.sort_order !== undefined && input.sort_order !== null) {
    if (!Number.isInteger(input.sort_order) || input.sort_order < 0) {
      errors.push({ field: 'sort_order', message: 'Sort order must be a non-negative integer.', code: 'invalid_value' });
    }
  }

  return errors;
}

function validateUpdateInput(input: UpdateReadinessRequirementInput): ValidationError[] {
  const errors: ValidationError[] = [];

  if (input.requirement_type !== undefined && !VALID_REQUIREMENT_TYPES.includes(input.requirement_type as any)) {
    errors.push({ field: 'requirement_type', message: 'Must be "required" or "optional".', code: 'invalid_value' });
  }

  if (input.completion_criteria !== undefined && !VALID_COMPLETION_CRITERIA.includes(input.completion_criteria as any)) {
    errors.push({ field: 'completion_criteria', message: 'Must be "completed", "approved", or "evidence_submitted".', code: 'invalid_value' });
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
 * Create a new milestone readiness requirement.
 *
 * Validates that:
 * - milestone_task_id exists, belongs to the project, and is a milestone (is_milestone=1)
 * - required_task_id exists and belongs to the same project
 * - No duplicate mapping already exists
 * - Company isolation is maintained
 */
export async function createRequirement(
  db: D1Database,
  companyId: string,
  input: CreateReadinessRequirementInput,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<MilestoneReadinessRequirement>> {
  // Input validation
  const errors = validateCreateInput(input);
  if (errors.length > 0) {
    return { success: false, error: errors[0].message, errors };
  }

  // Verify milestone_task_id exists, belongs to project, and is a milestone
  const milestoneTask = await db.prepare(
    `SELECT id, project_id, company_id, is_milestone FROM project_tasks WHERE id = ? AND company_id = ?`
  ).bind(input.milestone_task_id, companyId).first<{ id: string; project_id: string; company_id: string; is_milestone: number }>();

  if (!milestoneTask) {
    return { success: false, error: 'Milestone task not found.', errors: [{ field: 'milestone_task_id', message: 'Milestone task not found.', code: 'not_found' }] };
  }

  if (milestoneTask.project_id !== input.project_id) {
    return { success: false, error: 'Milestone task does not belong to the specified project.', errors: [{ field: 'milestone_task_id', message: 'Milestone task does not belong to the specified project.', code: 'wrong_project' }] };
  }

  if (milestoneTask.is_milestone !== 1) {
    return { success: false, error: 'The specified task is not a milestone.', errors: [{ field: 'milestone_task_id', message: 'The specified task is not a milestone (is_milestone must be 1).', code: 'not_milestone' }] };
  }

  // Verify required_task_id exists and belongs to the same project
  const requiredTask = await db.prepare(
    `SELECT id, project_id, company_id FROM project_tasks WHERE id = ? AND company_id = ?`
  ).bind(input.required_task_id, companyId).first<{ id: string; project_id: string; company_id: string }>();

  if (!requiredTask) {
    return { success: false, error: 'Required task not found.', errors: [{ field: 'required_task_id', message: 'Required task not found.', code: 'not_found' }] };
  }

  if (requiredTask.project_id !== input.project_id) {
    return { success: false, error: 'Required task does not belong to the specified project.', errors: [{ field: 'required_task_id', message: 'Required task does not belong to the specified project.', code: 'wrong_project' }] };
  }

  // Check for duplicate mapping
  const existing = await db.prepare(
    `SELECT id FROM milestone_readiness_requirements WHERE project_id = ? AND milestone_task_id = ? AND required_task_id = ? AND company_id = ?`
  ).bind(input.project_id, input.milestone_task_id, input.required_task_id, companyId).first<{ id: string }>();

  if (existing) {
    return { success: false, error: 'This requirement mapping already exists.', errors: [{ field: 'required_task_id', message: 'Duplicate requirement: this task is already mapped to this milestone.', code: 'duplicate' }] };
  }

  // Create the requirement
  const id = crypto.randomUUID();
  const now = new Date().toISOString().replace('T', ' ').slice(0, 19);

  await db.prepare(
    `INSERT INTO milestone_readiness_requirements (id, company_id, project_id, milestone_task_id, required_task_id, requirement_type, completion_criteria, sort_order, notes, is_active, created_by, updated_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`
  ).bind(
    id,
    companyId,
    input.project_id,
    input.milestone_task_id,
    input.required_task_id,
    input.requirement_type || 'required',
    input.completion_criteria || 'completed',
    input.sort_order ?? 0,
    input.notes || null,
    userId,
    userId,
    now,
    now,
  ).run();

  // Fetch the created row
  const created = await db.prepare(
    `SELECT * FROM milestone_readiness_requirements WHERE id = ?`
  ).bind(id).first<MilestoneReadinessRequirement>();

  // Audit
  await auditLog(db, 'milestone_readiness_requirement.created', userId, userEmail, id, null, created, ipAddress);

  return { success: true, data: created! };
}

/**
 * Update an existing milestone readiness requirement.
 */
export async function updateRequirement(
  db: D1Database,
  companyId: string,
  requirementId: string,
  input: UpdateReadinessRequirementInput,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<MilestoneReadinessRequirement>> {
  // Input validation
  const errors = validateUpdateInput(input);
  if (errors.length > 0) {
    return { success: false, error: errors[0].message, errors };
  }

  // Fetch existing
  const existing = await db.prepare(
    `SELECT * FROM milestone_readiness_requirements WHERE id = ? AND company_id = ?`
  ).bind(requirementId, companyId).first<MilestoneReadinessRequirement>();

  if (!existing) {
    return { success: false, error: 'Requirement not found.', errors: [{ field: 'id', message: 'Requirement not found.', code: 'not_found' }] };
  }

  // Build SET clause dynamically
  const setClauses: string[] = [];
  const params: any[] = [];

  if (input.requirement_type !== undefined) {
    setClauses.push('requirement_type = ?');
    params.push(input.requirement_type);
  }

  if (input.completion_criteria !== undefined) {
    setClauses.push('completion_criteria = ?');
    params.push(input.completion_criteria);
  }

  if (input.sort_order !== undefined) {
    setClauses.push('sort_order = ?');
    params.push(input.sort_order);
  }

  if (input.notes !== undefined) {
    setClauses.push('notes = ?');
    params.push(input.notes);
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

  params.push(requirementId);
  params.push(companyId);

  await db.prepare(
    `UPDATE milestone_readiness_requirements SET ${setClauses.join(', ')} WHERE id = ? AND company_id = ?`
  ).bind(...params).run();

  // Fetch updated row
  const updated = await db.prepare(
    `SELECT * FROM milestone_readiness_requirements WHERE id = ?`
  ).bind(requirementId).first<MilestoneReadinessRequirement>();

  // Determine audit action
  let auditAction: MilestoneReadinessAuditAction = 'milestone_readiness_requirement.updated';
  if (input.is_active === false && existing.is_active === 1) {
    auditAction = 'milestone_readiness_requirement.deactivated';
  } else if (input.is_active === true && existing.is_active === 0) {
    auditAction = 'milestone_readiness_requirement.activated';
  }

  await auditLog(db, auditAction, userId, userEmail, requirementId, existing, updated, ipAddress);

  return { success: true, data: updated! };
}

/**
 * Delete (deactivate) a milestone readiness requirement.
 * Performs soft delete by setting is_active = 0.
 */
export async function deleteRequirement(
  db: D1Database,
  companyId: string,
  requirementId: string,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<void>> {
  // Fetch existing
  const existing = await db.prepare(
    `SELECT * FROM milestone_readiness_requirements WHERE id = ? AND company_id = ?`
  ).bind(requirementId, companyId).first<MilestoneReadinessRequirement>();

  if (!existing) {
    return { success: false, error: 'Requirement not found.', errors: [{ field: 'id', message: 'Requirement not found.', code: 'not_found' }] };
  }

  await db.prepare(
    `UPDATE milestone_readiness_requirements SET is_active = 0, updated_by = ?, updated_at = datetime('now') WHERE id = ? AND company_id = ?`
  ).bind(userId, requirementId, companyId).run();

  await auditLog(db, 'milestone_readiness_requirement.deleted', userId, userEmail, requirementId, existing, null, ipAddress);

  return { success: true };
}

/**
 * Get a single requirement by ID with company isolation.
 */
export async function getRequirement(
  db: D1Database,
  companyId: string,
  requirementId: string,
): Promise<MilestoneReadinessRequirement | null> {
  return db.prepare(
    `SELECT * FROM milestone_readiness_requirements WHERE id = ? AND company_id = ?`
  ).bind(requirementId, companyId).first<MilestoneReadinessRequirement>();
}

/**
 * List requirements for a milestone with pagination, filtering, and sorting.
 */
export async function listRequirements(
  db: D1Database,
  companyId: string,
  projectId: string,
  milestoneTaskId: string,
  options?: ListReadinessRequirementsOptions,
): Promise<PaginatedResult<MilestoneReadinessRequirement>> {
  const page = options?.page || DEFAULT_PAGE;
  const perPage = options?.per_page || DEFAULT_PER_PAGE;
  const offset = (page - 1) * perPage;
  const sortBy = options?.sort_by || 'sort_order';
  const sortDir = options?.sort_dir || 'asc';

  // Build WHERE clauses
  const whereClauses: string[] = ['company_id = ?', 'project_id = ?', 'milestone_task_id = ?'];
  const whereParams: any[] = [companyId, projectId, milestoneTaskId];

  if (options?.is_active !== undefined) {
    whereClauses.push('is_active = ?');
    whereParams.push(options.is_active ? 1 : 0);
  }

  if (options?.requirement_type) {
    whereClauses.push('requirement_type = ?');
    whereParams.push(options.requirement_type);
  }

  const whereSQL = whereClauses.join(' AND ');

  // Count total
  const countResult = await db.prepare(
    `SELECT COUNT(*) as cnt FROM milestone_readiness_requirements WHERE ${whereSQL}`
  ).bind(...whereParams).first<{ cnt: number }>();
  const total = countResult?.cnt || 0;

  // Fetch rows
  const rows = await db.prepare(
    `SELECT * FROM milestone_readiness_requirements WHERE ${whereSQL} ORDER BY ${sortBy} ${sortDir} LIMIT ? OFFSET ?`
  ).bind(...whereParams, perPage, offset).all<MilestoneReadinessRequirement>();

  return {
    items: rows.results || [],
    total,
    page,
    per_page: perPage,
    total_pages: Math.ceil(total / perPage),
  };
}

/**
 * List all active requirements for a milestone (no pagination).
 * Used by the future readiness calculation engine.
 */
export async function listMilestoneRequirements(
  db: D1Database,
  companyId: string,
  projectId: string,
  milestoneTaskId: string,
): Promise<MilestoneReadinessRequirement[]> {
  const rows = await db.prepare(
    `SELECT * FROM milestone_readiness_requirements WHERE company_id = ? AND project_id = ? AND milestone_task_id = ? AND is_active = 1 ORDER BY sort_order ASC`
  ).bind(companyId, projectId, milestoneTaskId).all<MilestoneReadinessRequirement>();

  return rows.results || [];
}
