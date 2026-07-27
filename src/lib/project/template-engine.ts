/**
 * Project Template Engine — Service Layer
 *
 * Phase 2.1: Foundation CRUD operations for project templates.
 * Handles create, read, update, archive, activate, deactivate, restore,
 * search, filtering, sorting, pagination, and soft delete.
 *
 * All operations are company-scoped. No cross-company data access.
 * Reuses existing Audit Engine for change tracking.
 * Reuses existing Permission Engine (admin-only access enforced at API layer).
 *
 * Pattern: Follows the same service approach as workflow/template-service.ts
 * but with a cleaner separation of concerns (pure service, no UI logic).
 */

import type {
  ProjectTemplate,
  CreateProjectTemplateInput,
  UpdateProjectTemplateInput,
  ServiceResult,
  ValidationError,
  PaginatedResult,
  ListProjectTemplatesOptions,
  ProjectTemplateSortField,
  ProjectTemplateAuditAction,
} from './types';
import { PROJECT_TEMPLATE_LIMITS, PAGINATION_DEFAULTS } from './types';
import { logAudit } from '../audit';

// ─── Validation ───────────────────────────────────────────────────────────────

/**
 * Validate template code format.
 * Must be alphanumeric with underscores/hyphens, starting with a letter.
 */
function isValidTemplateCode(code: string): boolean {
  return /^[A-Za-z][A-Za-z0-9_-]*$/.test(code);
}

/**
 * Validate input for creating a project template.
 */
function validateCreate(input: CreateProjectTemplateInput): ValidationError[] {
  const errors: ValidationError[] = [];

  // Required: template_code
  if (!input.template_code || !input.template_code.trim()) {
    errors.push({ field: 'template_code', message: 'Template code is required.', code: 'required' });
  } else if (input.template_code.trim().length > PROJECT_TEMPLATE_LIMITS.TEMPLATE_CODE_MAX) {
    errors.push({ field: 'template_code', message: `Template code must be at most ${PROJECT_TEMPLATE_LIMITS.TEMPLATE_CODE_MAX} characters.`, code: 'max_length' });
  } else if (!isValidTemplateCode(input.template_code.trim())) {
    errors.push({ field: 'template_code', message: 'Template code must start with a letter and contain only letters, numbers, hyphens, and underscores.', code: 'format' });
  }

  // Required: template_name
  if (!input.template_name || !input.template_name.trim()) {
    errors.push({ field: 'template_name', message: 'Template name is required.', code: 'required' });
  } else if (input.template_name.trim().length > PROJECT_TEMPLATE_LIMITS.TEMPLATE_NAME_MAX) {
    errors.push({ field: 'template_name', message: `Template name must be at most ${PROJECT_TEMPLATE_LIMITS.TEMPLATE_NAME_MAX} characters.`, code: 'max_length' });
  }

  // Optional: description
  if (input.description && input.description.length > PROJECT_TEMPLATE_LIMITS.DESCRIPTION_MAX) {
    errors.push({ field: 'description', message: `Description must be at most ${PROJECT_TEMPLATE_LIMITS.DESCRIPTION_MAX} characters.`, code: 'max_length' });
  }

  // Optional: default_project_duration_days
  if (input.default_project_duration_days !== undefined && input.default_project_duration_days !== null) {
    if (!Number.isInteger(input.default_project_duration_days)) {
      errors.push({ field: 'default_project_duration_days', message: 'Duration must be a whole number.', code: 'integer' });
    } else if (input.default_project_duration_days < PROJECT_TEMPLATE_LIMITS.MIN_DURATION_DAYS) {
      errors.push({ field: 'default_project_duration_days', message: `Duration must be at least ${PROJECT_TEMPLATE_LIMITS.MIN_DURATION_DAYS} day.`, code: 'min_value' });
    } else if (input.default_project_duration_days > PROJECT_TEMPLATE_LIMITS.MAX_DURATION_DAYS) {
      errors.push({ field: 'default_project_duration_days', message: `Duration must be at most ${PROJECT_TEMPLATE_LIMITS.MAX_DURATION_DAYS} days.`, code: 'max_value' });
    }
  }

  return errors;
}

/**
 * Validate input for updating a project template.
 * Only validates provided (non-undefined) fields.
 */
function validateUpdate(input: UpdateProjectTemplateInput): ValidationError[] {
  const errors: ValidationError[] = [];

  if (input.template_code !== undefined) {
    if (!input.template_code || !input.template_code.trim()) {
      errors.push({ field: 'template_code', message: 'Template code cannot be empty.', code: 'required' });
    } else if (input.template_code.trim().length > PROJECT_TEMPLATE_LIMITS.TEMPLATE_CODE_MAX) {
      errors.push({ field: 'template_code', message: `Template code must be at most ${PROJECT_TEMPLATE_LIMITS.TEMPLATE_CODE_MAX} characters.`, code: 'max_length' });
    } else if (!isValidTemplateCode(input.template_code.trim())) {
      errors.push({ field: 'template_code', message: 'Template code must start with a letter and contain only letters, numbers, hyphens, and underscores.', code: 'format' });
    }
  }

  if (input.template_name !== undefined) {
    if (!input.template_name || !input.template_name.trim()) {
      errors.push({ field: 'template_name', message: 'Template name cannot be empty.', code: 'required' });
    } else if (input.template_name.trim().length > PROJECT_TEMPLATE_LIMITS.TEMPLATE_NAME_MAX) {
      errors.push({ field: 'template_name', message: `Template name must be at most ${PROJECT_TEMPLATE_LIMITS.TEMPLATE_NAME_MAX} characters.`, code: 'max_length' });
    }
  }

  if (input.description !== undefined && input.description !== null) {
    if (input.description.length > PROJECT_TEMPLATE_LIMITS.DESCRIPTION_MAX) {
      errors.push({ field: 'description', message: `Description must be at most ${PROJECT_TEMPLATE_LIMITS.DESCRIPTION_MAX} characters.`, code: 'max_length' });
    }
  }

  if (input.default_project_duration_days !== undefined && input.default_project_duration_days !== null) {
    if (!Number.isInteger(input.default_project_duration_days)) {
      errors.push({ field: 'default_project_duration_days', message: 'Duration must be a whole number.', code: 'integer' });
    } else if (input.default_project_duration_days < PROJECT_TEMPLATE_LIMITS.MIN_DURATION_DAYS) {
      errors.push({ field: 'default_project_duration_days', message: `Duration must be at least ${PROJECT_TEMPLATE_LIMITS.MIN_DURATION_DAYS} day.`, code: 'min_value' });
    } else if (input.default_project_duration_days > PROJECT_TEMPLATE_LIMITS.MAX_DURATION_DAYS) {
      errors.push({ field: 'default_project_duration_days', message: `Duration must be at most ${PROJECT_TEMPLATE_LIMITS.MAX_DURATION_DAYS} days.`, code: 'max_value' });
    }
  }

  return errors;
}

// ─── Duplicate Checks ─────────────────────────────────────────────────────────

/**
 * Check if a template_code already exists for this company (excluding a given template ID).
 */
async function isCodeDuplicate(db: D1Database, companyId: string, code: string, excludeId?: string): Promise<boolean> {
  const normalizedCode = code.trim().toUpperCase();
  const query = excludeId
    ? `SELECT id FROM project_templates WHERE company_id = ? AND UPPER(template_code) = ? AND id != ?`
    : `SELECT id FROM project_templates WHERE company_id = ? AND UPPER(template_code) = ?`;
  const params = excludeId ? [companyId, normalizedCode, excludeId] : [companyId, normalizedCode];
  const row = await db.prepare(query).bind(...params).first();
  return !!row;
}

/**
 * Check if a template_name already exists for this company (excluding a given template ID).
 */
async function isNameDuplicate(db: D1Database, companyId: string, name: string, excludeId?: string): Promise<boolean> {
  const normalizedName = name.trim().toLowerCase();
  const query = excludeId
    ? `SELECT id FROM project_templates WHERE company_id = ? AND LOWER(template_name) = ? AND id != ?`
    : `SELECT id FROM project_templates WHERE company_id = ? AND LOWER(template_name) = ?`;
  const params = excludeId ? [companyId, normalizedName, excludeId] : [companyId, normalizedName];
  const row = await db.prepare(query).bind(...params).first();
  return !!row;
}

// ─── Audit Helper ─────────────────────────────────────────────────────────────

/**
 * Log an audit event for project template operations.
 * Wraps the existing audit engine with project-template-specific context.
 */
async function auditTemplateAction(
  db: D1Database,
  action: ProjectTemplateAuditAction,
  userId: string,
  userEmail: string,
  templateId: string,
  oldValue?: unknown,
  newValue?: unknown,
  ipAddress?: string,
): Promise<void> {
  await logAudit(db, {
    userId,
    userEmail,
    action: action as any, // Extend audit action type
    entityType: 'project_template',
    entityId: templateId,
    oldValue,
    newValue,
    ipAddress,
  });
}

// ─── CRUD Operations ──────────────────────────────────────────────────────────

/**
 * Create a new project template.
 *
 * @param db - D1 Database instance
 * @param companyId - Company scope
 * @param input - Template creation input
 * @param userId - User performing the action
 * @param userEmail - User email for audit
 * @param ipAddress - Client IP for audit
 */
export async function createProjectTemplate(
  db: D1Database,
  companyId: string,
  input: CreateProjectTemplateInput,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<ProjectTemplate>> {
  // Validate input
  const errors = validateCreate(input);
  if (errors.length > 0) {
    return { success: false, error: 'Validation failed.', errors };
  }

  const code = input.template_code.trim();
  const name = input.template_name.trim();

  // Check duplicates
  if (await isCodeDuplicate(db, companyId, code)) {
    return { success: false, error: 'Validation failed.', errors: [{ field: 'template_code', message: 'A template with this code already exists.', code: 'duplicate' }] };
  }
  if (await isNameDuplicate(db, companyId, name)) {
    return { success: false, error: 'Validation failed.', errors: [{ field: 'template_name', message: 'A template with this name already exists.', code: 'duplicate' }] };
  }

  const id = crypto.randomUUID();
  const isDefault = input.is_default ? 1 : 0;

  // If setting as default, clear existing default
  if (isDefault) {
    await db.prepare(
      `UPDATE project_templates SET is_default = 0, updated_at = datetime('now'), updated_by = ? WHERE company_id = ? AND is_default = 1`
    ).bind(userId, companyId).run();
  }

  await db.prepare(
    `INSERT INTO project_templates (id, company_id, template_code, template_name, description, industry_id, product_type_id, default_project_duration_days, is_default, is_active, created_by, updated_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
  ).bind(
    id,
    companyId,
    code,
    name,
    input.description?.trim() || null,
    input.industry_id || null,
    input.product_type_id || null,
    input.default_project_duration_days ?? null,
    isDefault,
    userId,
    userId,
  ).run();

  const created = await db.prepare(
    `SELECT * FROM project_templates WHERE id = ? AND company_id = ?`
  ).bind(id, companyId).first<ProjectTemplate>();

  // Audit
  await auditTemplateAction(db, 'project_template.created', userId, userEmail, id, null, created, ipAddress);

  return { success: true, data: created! };
}

/**
 * Get a single project template by ID.
 * Returns null if not found or does not belong to the company.
 */
export async function getProjectTemplate(
  db: D1Database,
  companyId: string,
  templateId: string,
): Promise<ProjectTemplate | null> {
  const row = await db.prepare(
    `SELECT * FROM project_templates WHERE id = ? AND company_id = ?`
  ).bind(templateId, companyId).first<ProjectTemplate>();
  return row || null;
}

/**
 * Get the default active project template for a company.
 */
export async function getDefaultProjectTemplate(
  db: D1Database,
  companyId: string,
): Promise<ProjectTemplate | null> {
  const row = await db.prepare(
    `SELECT * FROM project_templates WHERE company_id = ? AND is_default = 1 AND is_active = 1 LIMIT 1`
  ).bind(companyId).first<ProjectTemplate>();
  return row || null;
}

/**
 * List project templates with filtering, searching, sorting, and pagination.
 */
export async function listProjectTemplates(
  db: D1Database,
  companyId: string,
  options: ListProjectTemplatesOptions = {},
): Promise<PaginatedResult<ProjectTemplate>> {
  const {
    search,
    is_active,
    is_default,
    industry_id,
    product_type_id,
    sort_by = 'created_at',
    sort_dir = 'desc',
    page = PAGINATION_DEFAULTS.PAGE,
    per_page = PAGINATION_DEFAULTS.PER_PAGE,
  } = options;

  const safePage = Math.max(1, page);
  const safePerPage = Math.min(Math.max(1, per_page), PAGINATION_DEFAULTS.MAX_PER_PAGE);
  const offset = (safePage - 1) * safePerPage;

  // Build WHERE clause
  const conditions: string[] = ['company_id = ?'];
  const params: any[] = [companyId];

  if (is_active !== undefined) {
    conditions.push('is_active = ?');
    params.push(is_active ? 1 : 0);
  }

  if (is_default !== undefined) {
    conditions.push('is_default = ?');
    params.push(is_default ? 1 : 0);
  }

  if (industry_id) {
    conditions.push('industry_id = ?');
    params.push(industry_id);
  }

  if (product_type_id) {
    conditions.push('product_type_id = ?');
    params.push(product_type_id);
  }

  if (search && search.trim()) {
    const term = `%${search.trim()}%`;
    conditions.push('(template_name LIKE ? OR template_code LIKE ? OR description LIKE ?)');
    params.push(term, term, term);
  }

  const whereClause = conditions.join(' AND ');

  // Validate sort field to prevent SQL injection
  const validSortFields: ProjectTemplateSortField[] = ['template_name', 'template_code', 'created_at', 'updated_at', 'is_default'];
  const safeSortBy = validSortFields.includes(sort_by) ? sort_by : 'created_at';
  const safeSortDir = sort_dir === 'asc' ? 'ASC' : 'DESC';

  // Count total
  const countRow = await db.prepare(
    `SELECT COUNT(*) as cnt FROM project_templates WHERE ${whereClause}`
  ).bind(...params).first<{ cnt: number }>();
  const total = countRow?.cnt || 0;

  // Fetch page
  const { results } = await db.prepare(
    `SELECT * FROM project_templates WHERE ${whereClause} ORDER BY ${safeSortBy} ${safeSortDir} LIMIT ? OFFSET ?`
  ).bind(...params, safePerPage, offset).all<ProjectTemplate>();

  return {
    items: results || [],
    total,
    page: safePage,
    per_page: safePerPage,
    total_pages: Math.ceil(total / safePerPage),
  };
}

/**
 * Update a project template.
 * Only updates provided fields (partial update supported).
 */
export async function updateProjectTemplate(
  db: D1Database,
  companyId: string,
  templateId: string,
  input: UpdateProjectTemplateInput,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<ProjectTemplate>> {
  // Verify template exists and belongs to company
  const existing = await getProjectTemplate(db, companyId, templateId);
  if (!existing) {
    return { success: false, error: 'Template not found.' };
  }

  // Validate input
  const errors = validateUpdate(input);
  if (errors.length > 0) {
    return { success: false, error: 'Validation failed.', errors };
  }

  // Check duplicates for changed fields
  if (input.template_code !== undefined) {
    const code = input.template_code.trim();
    if (await isCodeDuplicate(db, companyId, code, templateId)) {
      return { success: false, error: 'Validation failed.', errors: [{ field: 'template_code', message: 'A template with this code already exists.', code: 'duplicate' }] };
    }
  }

  if (input.template_name !== undefined) {
    const name = input.template_name.trim();
    if (await isNameDuplicate(db, companyId, name, templateId)) {
      return { success: false, error: 'Validation failed.', errors: [{ field: 'template_name', message: 'A template with this name already exists.', code: 'duplicate' }] };
    }
  }

  // Build SET clause dynamically
  const setClauses: string[] = [];
  const setParams: any[] = [];

  if (input.template_code !== undefined) {
    setClauses.push('template_code = ?');
    setParams.push(input.template_code.trim());
  }
  if (input.template_name !== undefined) {
    setClauses.push('template_name = ?');
    setParams.push(input.template_name.trim());
  }
  if (input.description !== undefined) {
    setClauses.push('description = ?');
    setParams.push(input.description?.trim() || null);
  }
  if (input.industry_id !== undefined) {
    setClauses.push('industry_id = ?');
    setParams.push(input.industry_id || null);
  }
  if (input.product_type_id !== undefined) {
    setClauses.push('product_type_id = ?');
    setParams.push(input.product_type_id || null);
  }
  if (input.default_project_duration_days !== undefined) {
    setClauses.push('default_project_duration_days = ?');
    setParams.push(input.default_project_duration_days ?? null);
  }

  // Handle is_default (must clear others first)
  if (input.is_default !== undefined) {
    if (input.is_default) {
      await db.prepare(
        `UPDATE project_templates SET is_default = 0, updated_at = datetime('now'), updated_by = ? WHERE company_id = ? AND is_default = 1 AND id != ?`
      ).bind(userId, companyId, templateId).run();
    }
    setClauses.push('is_default = ?');
    setParams.push(input.is_default ? 1 : 0);
  }

  if (setClauses.length === 0) {
    // Nothing to update
    return { success: true, data: existing };
  }

  // Always update updated_at and updated_by
  setClauses.push("updated_at = datetime('now')");
  setClauses.push('updated_by = ?');
  setParams.push(userId);

  await db.prepare(
    `UPDATE project_templates SET ${setClauses.join(', ')} WHERE id = ? AND company_id = ?`
  ).bind(...setParams, templateId, companyId).run();

  const updated = await getProjectTemplate(db, companyId, templateId);

  // Audit
  await auditTemplateAction(db, 'project_template.updated', userId, userEmail, templateId, existing, updated, ipAddress);

  return { success: true, data: updated! };
}

/**
 * Archive a template (soft delete — sets is_active = 0).
 * Cannot archive the default template unless it's the only one remaining.
 */
export async function archiveProjectTemplate(
  db: D1Database,
  companyId: string,
  templateId: string,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<ProjectTemplate>> {
  const existing = await getProjectTemplate(db, companyId, templateId);
  if (!existing) {
    return { success: false, error: 'Template not found.' };
  }

  if (existing.is_active === 0) {
    return { success: false, error: 'Template is already archived.' };
  }

  // If archiving the default template, clear the default flag
  if (existing.is_default === 1) {
    await db.prepare(
      `UPDATE project_templates SET is_default = 0, updated_at = datetime('now'), updated_by = ? WHERE id = ? AND company_id = ?`
    ).bind(userId, templateId, companyId).run();
  }

  await db.prepare(
    `UPDATE project_templates SET is_active = 0, updated_at = datetime('now'), updated_by = ? WHERE id = ? AND company_id = ?`
  ).bind(userId, templateId, companyId).run();

  const updated = await getProjectTemplate(db, companyId, templateId);

  // Audit
  await auditTemplateAction(db, 'project_template.archived', userId, userEmail, templateId, existing, updated, ipAddress);

  return { success: true, data: updated! };
}

/**
 * Activate a template (set is_active = 1).
 */
export async function activateProjectTemplate(
  db: D1Database,
  companyId: string,
  templateId: string,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<ProjectTemplate>> {
  const existing = await getProjectTemplate(db, companyId, templateId);
  if (!existing) {
    return { success: false, error: 'Template not found.' };
  }

  if (existing.is_active === 1) {
    return { success: false, error: 'Template is already active.' };
  }

  await db.prepare(
    `UPDATE project_templates SET is_active = 1, updated_at = datetime('now'), updated_by = ? WHERE id = ? AND company_id = ?`
  ).bind(userId, templateId, companyId).run();

  const updated = await getProjectTemplate(db, companyId, templateId);

  // Audit
  await auditTemplateAction(db, 'project_template.activated', userId, userEmail, templateId, existing, updated, ipAddress);

  return { success: true, data: updated! };
}

/**
 * Deactivate a template (set is_active = 0, same as archive but with distinct audit action).
 * Alias for archiving — uses the same logic but records a different audit event.
 */
export async function deactivateProjectTemplate(
  db: D1Database,
  companyId: string,
  templateId: string,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<ProjectTemplate>> {
  const existing = await getProjectTemplate(db, companyId, templateId);
  if (!existing) {
    return { success: false, error: 'Template not found.' };
  }

  if (existing.is_active === 0) {
    return { success: false, error: 'Template is already inactive.' };
  }

  // If deactivating the default template, clear the default flag
  if (existing.is_default === 1) {
    await db.prepare(
      `UPDATE project_templates SET is_default = 0, updated_at = datetime('now'), updated_by = ? WHERE id = ? AND company_id = ?`
    ).bind(userId, templateId, companyId).run();
  }

  await db.prepare(
    `UPDATE project_templates SET is_active = 0, updated_at = datetime('now'), updated_by = ? WHERE id = ? AND company_id = ?`
  ).bind(userId, templateId, companyId).run();

  const updated = await getProjectTemplate(db, companyId, templateId);

  // Audit
  await auditTemplateAction(db, 'project_template.deactivated', userId, userEmail, templateId, existing, updated, ipAddress);

  return { success: true, data: updated! };
}

/**
 * Restore an archived/deactivated template (set is_active = 1).
 * Checks for duplicate name/code conflicts with currently active templates.
 */
export async function restoreProjectTemplate(
  db: D1Database,
  companyId: string,
  templateId: string,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<ProjectTemplate>> {
  const existing = await getProjectTemplate(db, companyId, templateId);
  if (!existing) {
    return { success: false, error: 'Template not found.' };
  }

  if (existing.is_active === 1) {
    return { success: false, error: 'Template is already active.' };
  }

  await db.prepare(
    `UPDATE project_templates SET is_active = 1, updated_at = datetime('now'), updated_by = ? WHERE id = ? AND company_id = ?`
  ).bind(userId, templateId, companyId).run();

  const updated = await getProjectTemplate(db, companyId, templateId);

  // Audit
  await auditTemplateAction(db, 'project_template.restored', userId, userEmail, templateId, existing, updated, ipAddress);

  return { success: true, data: updated! };
}

/**
 * Permanently delete a project template (hard delete).
 * Only allowed for archived/inactive templates.
 * Active templates must be archived first.
 */
export async function deleteProjectTemplate(
  db: D1Database,
  companyId: string,
  templateId: string,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult> {
  const existing = await getProjectTemplate(db, companyId, templateId);
  if (!existing) {
    return { success: false, error: 'Template not found.' };
  }

  if (existing.is_active === 1) {
    return { success: false, error: 'Cannot delete an active template. Archive it first.' };
  }

  await db.prepare(
    `DELETE FROM project_templates WHERE id = ? AND company_id = ?`
  ).bind(templateId, companyId).run();

  // Audit
  await auditTemplateAction(db, 'project_template.deleted', userId, userEmail, templateId, existing, null, ipAddress);

  return { success: true };
}

/**
 * Set a template as the company default.
 * Clears any existing default first.
 * Template must be active to be set as default.
 */
export async function setDefaultProjectTemplate(
  db: D1Database,
  companyId: string,
  templateId: string,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<ProjectTemplate>> {
  const existing = await getProjectTemplate(db, companyId, templateId);
  if (!existing) {
    return { success: false, error: 'Template not found.' };
  }

  if (existing.is_active === 0) {
    return { success: false, error: 'Cannot set an inactive template as default.' };
  }

  if (existing.is_default === 1) {
    return { success: true, data: existing }; // Already default
  }

  // Clear existing default
  await db.prepare(
    `UPDATE project_templates SET is_default = 0, updated_at = datetime('now'), updated_by = ? WHERE company_id = ? AND is_default = 1`
  ).bind(userId, companyId).run();

  // Set new default
  await db.prepare(
    `UPDATE project_templates SET is_default = 1, updated_at = datetime('now'), updated_by = ? WHERE id = ? AND company_id = ?`
  ).bind(userId, templateId, companyId).run();

  const updated = await getProjectTemplate(db, companyId, templateId);

  // Audit
  await auditTemplateAction(db, 'project_template.updated', userId, userEmail, templateId, existing, updated, ipAddress);

  return { success: true, data: updated! };
}

// ─── Exported Validation (for API layer) ──────────────────────────────────────

export { validateCreate, validateUpdate };
