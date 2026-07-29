/**
 * RFQ ↔ Project Template Mapping Engine — Service Layer
 *
 * Phase 2.3: Maps RFQ Workflow Templates to Project Templates.
 * When an RFQ is won, the system suggests the appropriate Project Template
 * based on which Workflow Template was used during the RFQ process.
 *
 * Supports:
 *   - Create Mapping
 *   - Update Mapping
 *   - Delete Mapping
 *   - Get Mapping (by ID)
 *   - List Mappings (with search, filtering, pagination)
 *   - Auto-suggest Project Template (given a workflow template)
 *   - Manual Override Validation (validate a user's template choice)
 *
 * All operations are company-scoped. No cross-company data access.
 * Reuses existing Audit Engine for change tracking.
 * Reuses existing Permission Engine (admin-only access enforced at API layer).
 *
 * Pattern: Follows the same service approach as template-engine.ts (Phase 2.1).
 */

import type {
  RfqProjectTemplateMapping,
  RfqProjectTemplateMappingWithNames,
  CreateMappingInput,
  UpdateMappingInput,
  ServiceResult,
  ValidationError,
  PaginatedResult,
  ListMappingsOptions,
  MappingSortField,
  MappingAuditAction,
  MappingSuggestion,
} from './types';
import { PAGINATION_DEFAULTS } from './types';
import { logAudit } from '../audit';

// ─── Validation ───────────────────────────────────────────────────────────────

/**
 * Validate input for creating a mapping.
 */
function validateCreate(input: CreateMappingInput): ValidationError[] {
  const errors: ValidationError[] = [];

  if (!input.workflow_template_id || !input.workflow_template_id.trim()) {
    errors.push({ field: 'workflow_template_id', message: 'Workflow template is required.', code: 'required' });
  }

  if (!input.project_template_id || !input.project_template_id.trim()) {
    errors.push({ field: 'project_template_id', message: 'Project template is required.', code: 'required' });
  }

  return errors;
}

/**
 * Validate input for updating a mapping.
 */
function validateUpdate(input: UpdateMappingInput): ValidationError[] {
  const errors: ValidationError[] = [];

  if (input.workflow_template_id !== undefined) {
    if (!input.workflow_template_id || !input.workflow_template_id.trim()) {
      errors.push({ field: 'workflow_template_id', message: 'Workflow template cannot be empty.', code: 'required' });
    }
  }

  if (input.project_template_id !== undefined) {
    if (!input.project_template_id || !input.project_template_id.trim()) {
      errors.push({ field: 'project_template_id', message: 'Project template cannot be empty.', code: 'required' });
    }
  }

  return errors;
}

// ─── Existence Checks ─────────────────────────────────────────────────────────

/**
 * Verify a workflow template exists and belongs to the company.
 */
async function workflowTemplateExists(db: D1Database, companyId: string, templateId: string): Promise<boolean> {
  const row = await db.prepare(
    `SELECT id FROM workflow_templates WHERE id = ? AND company_id = ?`
  ).bind(templateId, companyId).first();
  return !!row;
}

/**
 * Verify a project template exists, belongs to the company, and is active.
 */
async function projectTemplateExists(db: D1Database, companyId: string, templateId: string): Promise<boolean> {
  const row = await db.prepare(
    `SELECT id FROM project_templates WHERE id = ? AND company_id = ? AND is_active = 1`
  ).bind(templateId, companyId).first();
  return !!row;
}

/**
 * Check if a mapping already exists for this workflow + project template pair.
 */
async function isDuplicateMapping(
  db: D1Database,
  companyId: string,
  workflowTemplateId: string,
  projectTemplateId: string,
  excludeId?: string,
): Promise<boolean> {
  const query = excludeId
    ? `SELECT id FROM rfq_project_template_mappings WHERE company_id = ? AND workflow_template_id = ? AND project_template_id = ? AND id != ?`
    : `SELECT id FROM rfq_project_template_mappings WHERE company_id = ? AND workflow_template_id = ? AND project_template_id = ?`;
  const params = excludeId
    ? [companyId, workflowTemplateId, projectTemplateId, excludeId]
    : [companyId, workflowTemplateId, projectTemplateId];
  const row = await db.prepare(query).bind(...params).first();
  return !!row;
}

// ─── Audit Helper ─────────────────────────────────────────────────────────────

/**
 * Log an audit event for mapping operations.
 */
async function auditMappingAction(
  db: D1Database,
  action: MappingAuditAction,
  userId: string,
  userEmail: string,
  mappingId: string,
  oldValue?: unknown,
  newValue?: unknown,
  ipAddress?: string,
): Promise<void> {
  await logAudit(db, {
    userId,
    userEmail,
    action: action as any,
    entityType: 'rfq_project_template_mapping',
    entityId: mappingId,
    oldValue,
    newValue,
    ipAddress,
  });
}

// ─── CRUD Operations ──────────────────────────────────────────────────────────

/**
 * Create a new RFQ ↔ Project Template mapping.
 *
 * Business Rules:
 *   - Workflow template must exist and belong to company
 *   - Project template must exist, be active, and belong to company
 *   - No duplicate mappings for the same pair
 *   - Only one default mapping per workflow template (if is_default = true,
 *     clears existing defaults for that workflow template)
 */
export async function createMapping(
  db: D1Database,
  companyId: string,
  input: CreateMappingInput,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<RfqProjectTemplateMapping>> {
  // Validate input
  const errors = validateCreate(input);
  if (errors.length > 0) {
    return { success: false, error: 'Validation failed.', errors };
  }

  const workflowId = input.workflow_template_id.trim();
  const projectId = input.project_template_id.trim();

  // Verify workflow template exists
  if (!(await workflowTemplateExists(db, companyId, workflowId))) {
    return { success: false, error: 'Validation failed.', errors: [
      { field: 'workflow_template_id', message: 'Workflow template not found or does not belong to this company.', code: 'not_found' },
    ] };
  }

  // Verify project template exists and is active
  if (!(await projectTemplateExists(db, companyId, projectId))) {
    return { success: false, error: 'Validation failed.', errors: [
      { field: 'project_template_id', message: 'Project template not found, inactive, or does not belong to this company.', code: 'not_found' },
    ] };
  }

  // Check for duplicate mapping
  if (await isDuplicateMapping(db, companyId, workflowId, projectId)) {
    return { success: false, error: 'Validation failed.', errors: [
      { field: 'workflow_template_id', message: 'This mapping already exists.', code: 'duplicate' },
    ] };
  }

  const id = crypto.randomUUID();
  const isDefault = input.is_default !== false ? 1 : 0; // Default to true if not specified

  // If setting as default, clear existing default for this workflow template
  if (isDefault) {
    await db.prepare(
      `UPDATE rfq_project_template_mappings SET is_default = 0, updated_at = datetime('now'), updated_by = ? WHERE company_id = ? AND workflow_template_id = ? AND is_default = 1`
    ).bind(userId, companyId, workflowId).run();
  }

  await db.prepare(
    `INSERT INTO rfq_project_template_mappings (id, company_id, workflow_template_id, project_template_id, is_default, created_by, updated_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).bind(id, companyId, workflowId, projectId, isDefault, userId, userId).run();

  const created = await db.prepare(
    `SELECT * FROM rfq_project_template_mappings WHERE id = ? AND company_id = ?`
  ).bind(id, companyId).first<RfqProjectTemplateMapping>();

  // Audit
  await auditMappingAction(db, 'rfq_project_mapping.created', userId, userEmail, id, null, created, ipAddress);

  return { success: true, data: created! };
}

/**
 * Get a single mapping by ID.
 */
export async function getMapping(
  db: D1Database,
  companyId: string,
  mappingId: string,
): Promise<RfqProjectTemplateMapping | null> {
  const row = await db.prepare(
    `SELECT * FROM rfq_project_template_mappings WHERE id = ? AND company_id = ?`
  ).bind(mappingId, companyId).first<RfqProjectTemplateMapping>();
  return row || null;
}

/**
 * Get a single mapping by ID with joined template names.
 */
export async function getMappingWithNames(
  db: D1Database,
  companyId: string,
  mappingId: string,
): Promise<RfqProjectTemplateMappingWithNames | null> {
  const row = await db.prepare(
    `SELECT m.*,
            wt.name as workflow_template_name,
            pt.template_name as project_template_name,
            pt.template_code as project_template_code
     FROM rfq_project_template_mappings m
     LEFT JOIN workflow_templates wt ON m.workflow_template_id = wt.id
     LEFT JOIN project_templates pt ON m.project_template_id = pt.id
     WHERE m.id = ? AND m.company_id = ?`
  ).bind(mappingId, companyId).first<RfqProjectTemplateMappingWithNames>();
  return row || null;
}

/**
 * List mappings with filtering, searching, sorting, and pagination.
 * Returns mappings with joined workflow and project template names.
 */
export async function listMappings(
  db: D1Database,
  companyId: string,
  options: ListMappingsOptions = {},
): Promise<PaginatedResult<RfqProjectTemplateMappingWithNames>> {
  const {
    search,
    workflow_template_id,
    project_template_id,
    is_default,
    sort_by = 'created_at',
    sort_dir = 'desc',
    page = PAGINATION_DEFAULTS.PAGE,
    per_page = PAGINATION_DEFAULTS.PER_PAGE,
  } = options;

  const safePage = Math.max(1, page);
  const safePerPage = Math.min(Math.max(1, per_page), PAGINATION_DEFAULTS.MAX_PER_PAGE);
  const offset = (safePage - 1) * safePerPage;

  // Build WHERE clause
  const conditions: string[] = ['m.company_id = ?'];
  const params: any[] = [companyId];

  if (workflow_template_id) {
    conditions.push('m.workflow_template_id = ?');
    params.push(workflow_template_id);
  }

  if (project_template_id) {
    conditions.push('m.project_template_id = ?');
    params.push(project_template_id);
  }

  if (is_default !== undefined) {
    conditions.push('m.is_default = ?');
    params.push(is_default ? 1 : 0);
  }

  if (search && search.trim()) {
    const term = `%${search.trim()}%`;
    conditions.push('(wt.name LIKE ? OR pt.template_name LIKE ? OR pt.template_code LIKE ?)');
    params.push(term, term, term);
  }

  const whereClause = conditions.join(' AND ');

  // Validate sort field
  const sortFieldMap: Record<MappingSortField, string> = {
    'created_at': 'm.created_at',
    'updated_at': 'm.updated_at',
    'workflow_template_name': 'wt.name',
    'project_template_name': 'pt.template_name',
  };
  const validSortFields: MappingSortField[] = ['created_at', 'updated_at', 'workflow_template_name', 'project_template_name'];
  const safeSortBy = validSortFields.includes(sort_by) ? sortFieldMap[sort_by] : 'm.created_at';
  const safeSortDir = sort_dir === 'asc' ? 'ASC' : 'DESC';

  // Count total
  const countRow = await db.prepare(
    `SELECT COUNT(*) as cnt
     FROM rfq_project_template_mappings m
     LEFT JOIN workflow_templates wt ON m.workflow_template_id = wt.id
     LEFT JOIN project_templates pt ON m.project_template_id = pt.id
     WHERE ${whereClause}`
  ).bind(...params).first<{ cnt: number }>();
  const total = countRow?.cnt || 0;

  // Fetch page
  const { results } = await db.prepare(
    `SELECT m.*,
            wt.name as workflow_template_name,
            pt.template_name as project_template_name,
            pt.template_code as project_template_code
     FROM rfq_project_template_mappings m
     LEFT JOIN workflow_templates wt ON m.workflow_template_id = wt.id
     LEFT JOIN project_templates pt ON m.project_template_id = pt.id
     WHERE ${whereClause}
     ORDER BY ${safeSortBy} ${safeSortDir}
     LIMIT ? OFFSET ?`
  ).bind(...params, safePerPage, offset).all<RfqProjectTemplateMappingWithNames>();

  return {
    items: results || [],
    total,
    page: safePage,
    per_page: safePerPage,
    total_pages: Math.ceil(total / safePerPage),
  };
}

/**
 * Update a mapping.
 * Only updates provided fields (partial update supported).
 */
export async function updateMapping(
  db: D1Database,
  companyId: string,
  mappingId: string,
  input: UpdateMappingInput,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<RfqProjectTemplateMapping>> {
  // Verify mapping exists and belongs to company
  const existing = await getMapping(db, companyId, mappingId);
  if (!existing) {
    return { success: false, error: 'Mapping not found.' };
  }

  // Validate input
  const errors = validateUpdate(input);
  if (errors.length > 0) {
    return { success: false, error: 'Validation failed.', errors };
  }

  const workflowId = input.workflow_template_id?.trim() || existing.workflow_template_id;
  const projectId = input.project_template_id?.trim() || existing.project_template_id;

  // If workflow template is changing, verify the new one exists
  if (input.workflow_template_id !== undefined && input.workflow_template_id !== existing.workflow_template_id) {
    if (!(await workflowTemplateExists(db, companyId, workflowId))) {
      return { success: false, error: 'Validation failed.', errors: [
        { field: 'workflow_template_id', message: 'Workflow template not found or does not belong to this company.', code: 'not_found' },
      ] };
    }
  }

  // If project template is changing, verify the new one exists and is active
  if (input.project_template_id !== undefined && input.project_template_id !== existing.project_template_id) {
    if (!(await projectTemplateExists(db, companyId, projectId))) {
      return { success: false, error: 'Validation failed.', errors: [
        { field: 'project_template_id', message: 'Project template not found, inactive, or does not belong to this company.', code: 'not_found' },
      ] };
    }
  }

  // Check for duplicate if either FK changed
  if (input.workflow_template_id !== undefined || input.project_template_id !== undefined) {
    if (await isDuplicateMapping(db, companyId, workflowId, projectId, mappingId)) {
      return { success: false, error: 'Validation failed.', errors: [
        { field: 'workflow_template_id', message: 'This mapping already exists.', code: 'duplicate' },
      ] };
    }
  }

  // Build SET clause dynamically
  const setClauses: string[] = [];
  const setParams: any[] = [];

  if (input.workflow_template_id !== undefined) {
    setClauses.push('workflow_template_id = ?');
    setParams.push(workflowId);
  }

  if (input.project_template_id !== undefined) {
    setClauses.push('project_template_id = ?');
    setParams.push(projectId);
  }

  // Handle is_default
  if (input.is_default !== undefined) {
    if (input.is_default) {
      // Clear existing default for this workflow template
      await db.prepare(
        `UPDATE rfq_project_template_mappings SET is_default = 0, updated_at = datetime('now'), updated_by = ? WHERE company_id = ? AND workflow_template_id = ? AND is_default = 1 AND id != ?`
      ).bind(userId, companyId, workflowId, mappingId).run();
    }
    setClauses.push('is_default = ?');
    setParams.push(input.is_default ? 1 : 0);
  }

  if (setClauses.length === 0) {
    return { success: true, data: existing };
  }

  // Always update updated_at and updated_by
  setClauses.push("updated_at = datetime('now')");
  setClauses.push('updated_by = ?');
  setParams.push(userId);

  await db.prepare(
    `UPDATE rfq_project_template_mappings SET ${setClauses.join(', ')} WHERE id = ? AND company_id = ?`
  ).bind(...setParams, mappingId, companyId).run();

  const updated = await getMapping(db, companyId, mappingId);

  // Audit
  const auditAction: MappingAuditAction = input.is_default !== undefined
    ? 'rfq_project_mapping.default_changed'
    : 'rfq_project_mapping.updated';
  await auditMappingAction(db, auditAction, userId, userEmail, mappingId, existing, updated, ipAddress);

  return { success: true, data: updated! };
}

/**
 * Delete a mapping (hard delete).
 */
export async function deleteMapping(
  db: D1Database,
  companyId: string,
  mappingId: string,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult> {
  const existing = await getMapping(db, companyId, mappingId);
  if (!existing) {
    return { success: false, error: 'Mapping not found.' };
  }

  await db.prepare(
    `DELETE FROM rfq_project_template_mappings WHERE id = ? AND company_id = ?`
  ).bind(mappingId, companyId).run();

  // Audit
  await auditMappingAction(db, 'rfq_project_mapping.deleted', userId, userEmail, mappingId, existing, null, ipAddress);

  return { success: true };
}

// ─── Auto-Suggestion ──────────────────────────────────────────────────────────

/**
 * Auto-suggest a Project Template for a given Workflow Template.
 *
 * Returns the default mapping's project template. If no default exists,
 * returns the most recently created mapping for that workflow template.
 *
 * This is the core "suggestion" logic used when an RFQ is won and
 * the user needs to select a Project Template.
 */
export async function suggestProjectTemplate(
  db: D1Database,
  companyId: string,
  workflowTemplateId: string,
): Promise<MappingSuggestion | null> {
  // First try the default mapping
  const defaultMapping = await db.prepare(
    `SELECT m.id as mapping_id, m.project_template_id, m.is_default,
            pt.template_name as project_template_name,
            pt.template_code as project_template_code
     FROM rfq_project_template_mappings m
     JOIN project_templates pt ON m.project_template_id = pt.id AND pt.is_active = 1
     WHERE m.company_id = ? AND m.workflow_template_id = ? AND m.is_default = 1
     LIMIT 1`
  ).bind(companyId, workflowTemplateId).first<{
    mapping_id: string;
    project_template_id: string;
    is_default: number;
    project_template_name: string;
    project_template_code: string;
  }>();

  if (defaultMapping) {
    return {
      project_template_id: defaultMapping.project_template_id,
      project_template_name: defaultMapping.project_template_name,
      project_template_code: defaultMapping.project_template_code,
      is_default: true,
      mapping_id: defaultMapping.mapping_id,
    };
  }

  // Fallback: most recently created mapping for this workflow template
  const fallback = await db.prepare(
    `SELECT m.id as mapping_id, m.project_template_id, m.is_default,
            pt.template_name as project_template_name,
            pt.template_code as project_template_code
     FROM rfq_project_template_mappings m
     JOIN project_templates pt ON m.project_template_id = pt.id AND pt.is_active = 1
     WHERE m.company_id = ? AND m.workflow_template_id = ?
     ORDER BY m.created_at DESC
     LIMIT 1`
  ).bind(companyId, workflowTemplateId).first<{
    mapping_id: string;
    project_template_id: string;
    is_default: number;
    project_template_name: string;
    project_template_code: string;
  }>();

  if (fallback) {
    return {
      project_template_id: fallback.project_template_id,
      project_template_name: fallback.project_template_name,
      project_template_code: fallback.project_template_code,
      is_default: fallback.is_default === 1,
      mapping_id: fallback.mapping_id,
    };
  }

  return null;
}

/**
 * Get all Project Template suggestions for a Workflow Template.
 * Returns all active mappings, with the default one marked.
 * Used in the project creation UI where the user can override the suggestion.
 */
export async function getAllSuggestionsForWorkflow(
  db: D1Database,
  companyId: string,
  workflowTemplateId: string,
): Promise<MappingSuggestion[]> {
  const { results } = await db.prepare(
    `SELECT m.id as mapping_id, m.project_template_id, m.is_default,
            pt.template_name as project_template_name,
            pt.template_code as project_template_code
     FROM rfq_project_template_mappings m
     JOIN project_templates pt ON m.project_template_id = pt.id AND pt.is_active = 1
     WHERE m.company_id = ? AND m.workflow_template_id = ?
     ORDER BY m.is_default DESC, m.created_at DESC`
  ).bind(companyId, workflowTemplateId).all<{
    mapping_id: string;
    project_template_id: string;
    is_default: number;
    project_template_name: string;
    project_template_code: string;
  }>();

  return (results || []).map((r: { mapping_id: string; project_template_id: string; is_default: number; project_template_name: string; project_template_code: string }) => ({
    project_template_id: r.project_template_id,
    project_template_name: r.project_template_name,
    project_template_code: r.project_template_code,
    is_default: r.is_default === 1,
    mapping_id: r.mapping_id,
  }));
}

// ─── Override Validation ──────────────────────────────────────────────────────

/**
 * Validate that a user's manual override (chosen project template)
 * is valid for project creation.
 *
 * Rules:
 *   - Project template must exist
 *   - Project template must be active
 *   - Project template must belong to the same company
 *
 * This does NOT require a mapping to exist — users can select any
 * valid project template as an override.
 */
export async function validateOverride(
  db: D1Database,
  companyId: string,
  projectTemplateId: string,
): Promise<ServiceResult<{ project_template_id: string; project_template_name: string }>> {
  const template = await db.prepare(
    `SELECT id, template_name FROM project_templates WHERE id = ? AND company_id = ? AND is_active = 1`
  ).bind(projectTemplateId, companyId).first<{ id: string; template_name: string }>();

  if (!template) {
    return { success: false, error: 'Validation failed.', errors: [
      { field: 'project_template_id', message: 'Project template not found, inactive, or does not belong to this company.', code: 'not_found' },
    ] };
  }

  return {
    success: true,
    data: {
      project_template_id: template.id,
      project_template_name: template.template_name,
    },
  };
}

/**
 * Set a mapping as the default for its workflow template.
 * Clears any existing default for that workflow template.
 */
export async function setDefaultMapping(
  db: D1Database,
  companyId: string,
  mappingId: string,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<RfqProjectTemplateMapping>> {
  const existing = await getMapping(db, companyId, mappingId);
  if (!existing) {
    return { success: false, error: 'Mapping not found.' };
  }

  if (existing.is_default === 1) {
    return { success: true, data: existing }; // Already default
  }

  // Clear existing default for this workflow template
  await db.prepare(
    `UPDATE rfq_project_template_mappings SET is_default = 0, updated_at = datetime('now'), updated_by = ? WHERE company_id = ? AND workflow_template_id = ? AND is_default = 1`
  ).bind(userId, companyId, existing.workflow_template_id).run();

  // Set this one as default
  await db.prepare(
    `UPDATE rfq_project_template_mappings SET is_default = 1, updated_at = datetime('now'), updated_by = ? WHERE id = ? AND company_id = ?`
  ).bind(userId, mappingId, companyId).run();

  const updated = await getMapping(db, companyId, mappingId);

  // Audit
  await auditMappingAction(db, 'rfq_project_mapping.default_changed', userId, userEmail, mappingId, existing, updated, ipAddress);

  return { success: true, data: updated! };
}

// ─── Exported Validation (for API layer) ──────────────────────────────────────

export { validateCreate, validateUpdate };
