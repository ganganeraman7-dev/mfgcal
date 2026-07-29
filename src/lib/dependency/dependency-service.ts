/**
 * Dependency Engine — Service Layer
 *
 * Phase 4: CRUD operations, validation, graph utilities, and cycle detection
 * for task dependencies within project templates.
 *
 * All operations are company-scoped. No cross-company data access.
 * Reuses existing Audit Engine for change tracking.
 * Reuses existing Permission Engine (admin-only access enforced at API layer).
 *
 * IMPORTANT: This engine models dependencies ONLY.
 * - NO date calculations
 * - NO scheduling logic
 * - NO critical path calculations
 * - NO project instance generation
 */

import type {
  ProjectTemplateTaskDependency,
  CreateDependencyInput,
  UpdateDependencyInput,
  ListDependenciesOptions,
  ServiceResult,
  ValidationError,
  PaginatedResult,
  DependencyGraph,
  TopologicalSortResult,
  GraphValidationResult,
  DependencySortField,
} from './types';
import { DEPENDENCY_LIMITS, PAGINATION_DEFAULTS, VALID_DEPENDENCY_TYPES } from './types';
import { logAudit } from '../audit';
import {
  buildGraphFromData,
  topologicalSort as topologicalSortPure,
  validateGraphData,
  detectCycleInAdjacency,
} from './dependency-graph';

// ─── ID Generation ────────────────────────────────────────────────────────────

/** Generate a unique ID using crypto random values */
function generateId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(21));
  return Array.from(bytes).map(b => b.toString(36)).join('').slice(0, 21);
}

// ─── Internal Helpers ─────────────────────────────────────────────────────────

/**
 * Verify a project template exists and belongs to the given company.
 */
async function verifyTemplateOwnership(db: D1Database, companyId: string, templateId: string): Promise<boolean> {
  const row = await db.prepare(
    `SELECT id FROM project_templates WHERE id = ? AND company_id = ?`
  ).bind(templateId, companyId).first();
  return row !== null;
}

/**
 * Verify a milestone/task belongs to a given template and company.
 */
async function verifyTaskBelongsToTemplate(db: D1Database, companyId: string, templateId: string, taskId: string): Promise<boolean> {
  const row = await db.prepare(
    `SELECT id FROM project_template_milestones WHERE id = ? AND company_id = ? AND project_template_id = ? AND is_active = 1`
  ).bind(taskId, companyId, templateId).first();
  return row !== null;
}

/**
 * Count active dependencies for a template.
 */
async function countTemplateDependencies(db: D1Database, templateId: string): Promise<number> {
  const row = await db.prepare(
    `SELECT COUNT(*) as cnt FROM project_template_task_dependencies WHERE project_template_id = ? AND is_active = 1`
  ).bind(templateId).first<{ cnt: number }>();
  return row?.cnt ?? 0;
}

/**
 * Check if a duplicate dependency (same predecessor→successor) already exists in a template.
 */
async function isDuplicateDependency(db: D1Database, templateId: string, predecessorId: string, successorId: string, excludeId?: string): Promise<boolean> {
  let sql = `SELECT id FROM project_template_task_dependencies WHERE project_template_id = ? AND predecessor_task_id = ? AND successor_task_id = ?`;
  const params: any[] = [templateId, predecessorId, successorId];
  if (excludeId) {
    sql += ` AND id != ?`;
    params.push(excludeId);
  }
  const row = await db.prepare(sql).bind(...params).first();
  return row !== null;
}

/**
 * Validate CreateDependencyInput fields.
 */
function validateCreateInput(input: CreateDependencyInput): ValidationError[] {
  const errors: ValidationError[] = [];

  if (!input.predecessor_task_id || !input.predecessor_task_id.trim()) {
    errors.push({ field: 'predecessor_task_id', message: 'Predecessor task ID is required.', code: 'required' });
  }

  if (!input.successor_task_id || !input.successor_task_id.trim()) {
    errors.push({ field: 'successor_task_id', message: 'Successor task ID is required.', code: 'required' });
  }

  if (!input.dependency_type) {
    errors.push({ field: 'dependency_type', message: 'Dependency type is required.', code: 'required' });
  } else if (!VALID_DEPENDENCY_TYPES.includes(input.dependency_type)) {
    errors.push({ field: 'dependency_type', message: `Invalid dependency type. Must be one of: ${VALID_DEPENDENCY_TYPES.join(', ')}`, code: 'invalid' });
  }

  if (input.lag_days !== undefined && input.lag_days !== null) {
    if (!Number.isInteger(input.lag_days)) {
      errors.push({ field: 'lag_days', message: 'Lag days must be a whole number.', code: 'integer' });
    } else if (input.lag_days < DEPENDENCY_LIMITS.MIN_LAG_DAYS) {
      errors.push({ field: 'lag_days', message: `Lag days must be at least ${DEPENDENCY_LIMITS.MIN_LAG_DAYS}.`, code: 'min_value' });
    } else if (input.lag_days > DEPENDENCY_LIMITS.MAX_LAG_DAYS) {
      errors.push({ field: 'lag_days', message: `Lag days must be at most ${DEPENDENCY_LIMITS.MAX_LAG_DAYS}.`, code: 'max_value' });
    }
  }

  if (input.predecessor_task_id && input.successor_task_id && input.predecessor_task_id === input.successor_task_id) {
    errors.push({ field: 'successor_task_id', message: 'A task cannot depend on itself.', code: 'self_dependency' });
  }

  return errors;
}

/**
 * Validate UpdateDependencyInput fields.
 */
function validateUpdateInput(input: UpdateDependencyInput): ValidationError[] {
  const errors: ValidationError[] = [];

  if (input.dependency_type !== undefined) {
    if (!VALID_DEPENDENCY_TYPES.includes(input.dependency_type)) {
      errors.push({ field: 'dependency_type', message: `Invalid dependency type. Must be one of: ${VALID_DEPENDENCY_TYPES.join(', ')}`, code: 'invalid' });
    }
  }

  if (input.lag_days !== undefined && input.lag_days !== null) {
    if (!Number.isInteger(input.lag_days)) {
      errors.push({ field: 'lag_days', message: 'Lag days must be a whole number.', code: 'integer' });
    } else if (input.lag_days < DEPENDENCY_LIMITS.MIN_LAG_DAYS) {
      errors.push({ field: 'lag_days', message: `Lag days must be at least ${DEPENDENCY_LIMITS.MIN_LAG_DAYS}.`, code: 'min_value' });
    } else if (input.lag_days > DEPENDENCY_LIMITS.MAX_LAG_DAYS) {
      errors.push({ field: 'lag_days', message: `Lag days must be at most ${DEPENDENCY_LIMITS.MAX_LAG_DAYS}.`, code: 'max_value' });
    }
  }

  return errors;
}

// ─── CRUD Operations ──────────────────────────────────────────────────────────

/**
 * Create a new task dependency within a project template.
 *
 * Validates input, checks ownership, detects duplicates and cycles.
 */
export async function createDependency(
  db: D1Database,
  companyId: string,
  templateId: string,
  input: CreateDependencyInput,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<ProjectTemplateTaskDependency>> {
  // Input validation
  const errors = validateCreateInput(input);
  if (errors.length > 0) {
    return { success: false, errors };
  }

  // Verify template ownership
  const templateExists = await verifyTemplateOwnership(db, companyId, templateId);
  if (!templateExists) {
    return { success: false, error: 'Project template not found or access denied.' };
  }

  // Verify predecessor task belongs to template
  const predExists = await verifyTaskBelongsToTemplate(db, companyId, templateId, input.predecessor_task_id);
  if (!predExists) {
    return { success: false, error: 'Predecessor task not found in this template.' };
  }

  // Verify successor task belongs to template
  const succExists = await verifyTaskBelongsToTemplate(db, companyId, templateId, input.successor_task_id);
  if (!succExists) {
    return { success: false, error: 'Successor task not found in this template.' };
  }

  // Check for duplicate dependency
  const duplicate = await isDuplicateDependency(db, templateId, input.predecessor_task_id, input.successor_task_id);
  if (duplicate) {
    return { success: false, error: 'A dependency between these two tasks already exists.' };
  }

  // Check max dependencies per template
  const count = await countTemplateDependencies(db, templateId);
  if (count >= DEPENDENCY_LIMITS.MAX_DEPENDENCIES_PER_TEMPLATE) {
    return { success: false, error: `Maximum of ${DEPENDENCY_LIMITS.MAX_DEPENDENCIES_PER_TEMPLATE} dependencies per template reached.` };
  }

  // Check for cycles (simulate adding the new edge)
  const cycleCheck = await hasCycle(db, companyId, templateId, input.predecessor_task_id, input.successor_task_id);
  if (cycleCheck.hasCycle) {
    await logAudit(db, {
      userId, userEmail,
      action: 'dependency.validation_failed' as any,
      entityType: 'project_template_task_dependency',
      entityId: templateId,
      newValue: { reason: 'cycle_detected', path: cycleCheck.cyclePath, input },
      ipAddress: ipAddress || undefined,
    });
    return { success: false, error: `Adding this dependency would create a circular dependency: ${(cycleCheck.cyclePath || []).join(' → ')}` };
  }

  // Insert the dependency
  const id = generateId();
  const lagDays = input.lag_days ?? 0;

  await db.prepare(
    `INSERT INTO project_template_task_dependencies (id, company_id, project_template_id, predecessor_task_id, successor_task_id, dependency_type, lag_days, is_active, created_by, updated_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
  ).bind(id, companyId, templateId, input.predecessor_task_id, input.successor_task_id, input.dependency_type, lagDays, userId, userId).run();

  // Fetch created record
  const created = await db.prepare(
    `SELECT * FROM project_template_task_dependencies WHERE id = ?`
  ).bind(id).first<ProjectTemplateTaskDependency>();

  // Audit
  await logAudit(db, {
    userId, userEmail,
    action: 'dependency.created' as any,
    entityType: 'project_template_task_dependency',
    entityId: id,
    newValue: { predecessor_task_id: input.predecessor_task_id, successor_task_id: input.successor_task_id, dependency_type: input.dependency_type, lag_days: lagDays },
    ipAddress: ipAddress || undefined,
  });

  return { success: true, data: created! };
}

/**
 * Get a single dependency by ID, scoped by company.
 */
export async function getDependency(
  db: D1Database,
  companyId: string,
  dependencyId: string,
): Promise<ServiceResult<ProjectTemplateTaskDependency>> {
  const row = await db.prepare(
    `SELECT * FROM project_template_task_dependencies WHERE id = ? AND company_id = ?`
  ).bind(dependencyId, companyId).first<ProjectTemplateTaskDependency>();

  if (!row) {
    return { success: false, error: 'Dependency not found.' };
  }

  return { success: true, data: row };
}

/**
 * Update an existing dependency (type and/or lag).
 */
export async function updateDependency(
  db: D1Database,
  companyId: string,
  dependencyId: string,
  input: UpdateDependencyInput,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<ProjectTemplateTaskDependency>> {
  // Validate input
  const errors = validateUpdateInput(input);
  if (errors.length > 0) {
    return { success: false, errors };
  }

  // Verify dependency exists and belongs to company
  const existing = await db.prepare(
    `SELECT * FROM project_template_task_dependencies WHERE id = ? AND company_id = ?`
  ).bind(dependencyId, companyId).first<ProjectTemplateTaskDependency>();

  if (!existing) {
    return { success: false, error: 'Dependency not found.' };
  }

  // Build update
  const updates: string[] = [];
  const params: any[] = [];

  if (input.dependency_type !== undefined) {
    updates.push('dependency_type = ?');
    params.push(input.dependency_type);
  }
  if (input.lag_days !== undefined) {
    updates.push('lag_days = ?');
    params.push(input.lag_days);
  }

  if (updates.length === 0) {
    return { success: true, data: existing };
  }

  updates.push('updated_by = ?');
  params.push(userId);
  updates.push("updated_at = datetime('now')");
  params.push(dependencyId, companyId);

  await db.prepare(
    `UPDATE project_template_task_dependencies SET ${updates.join(', ')} WHERE id = ? AND company_id = ?`
  ).bind(...params).run();

  // Fetch updated record
  const updated = await db.prepare(
    `SELECT * FROM project_template_task_dependencies WHERE id = ?`
  ).bind(dependencyId).first<ProjectTemplateTaskDependency>();

  // Audit
  await logAudit(db, {
    userId, userEmail,
    action: 'dependency.updated' as any,
    entityType: 'project_template_task_dependency',
    entityId: dependencyId,
    oldValue: { dependency_type: existing.dependency_type, lag_days: existing.lag_days },
    newValue: { dependency_type: updated!.dependency_type, lag_days: updated!.lag_days },
    ipAddress: ipAddress || undefined,
  });

  return { success: true, data: updated! };
}

/**
 * Hard-delete a dependency. Removes the relationship entirely.
 */
export async function deleteDependency(
  db: D1Database,
  companyId: string,
  dependencyId: string,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<void>> {
  const existing = await db.prepare(
    `SELECT * FROM project_template_task_dependencies WHERE id = ? AND company_id = ?`
  ).bind(dependencyId, companyId).first<ProjectTemplateTaskDependency>();

  if (!existing) {
    return { success: false, error: 'Dependency not found.' };
  }

  await db.prepare(
    `DELETE FROM project_template_task_dependencies WHERE id = ? AND company_id = ?`
  ).bind(dependencyId, companyId).run();

  await logAudit(db, {
    userId, userEmail,
    action: 'dependency.deleted' as any,
    entityType: 'project_template_task_dependency',
    entityId: dependencyId,
    oldValue: { predecessor_task_id: existing.predecessor_task_id, successor_task_id: existing.successor_task_id, dependency_type: existing.dependency_type, lag_days: existing.lag_days },
    ipAddress: ipAddress || undefined,
  });

  return { success: true };
}

/**
 * Soft-archive a dependency (set is_active = 0).
 */
export async function archiveDependency(
  db: D1Database,
  companyId: string,
  dependencyId: string,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<void>> {
  const existing = await db.prepare(
    `SELECT * FROM project_template_task_dependencies WHERE id = ? AND company_id = ?`
  ).bind(dependencyId, companyId).first<ProjectTemplateTaskDependency>();

  if (!existing) {
    return { success: false, error: 'Dependency not found.' };
  }

  if (existing.is_active === 0) {
    return { success: false, error: 'Dependency is already archived.' };
  }

  await db.prepare(
    `UPDATE project_template_task_dependencies SET is_active = 0, updated_by = ?, updated_at = datetime('now') WHERE id = ? AND company_id = ?`
  ).bind(userId, dependencyId, companyId).run();

  await logAudit(db, {
    userId, userEmail,
    action: 'dependency.archived' as any,
    entityType: 'project_template_task_dependency',
    entityId: dependencyId,
    ipAddress: ipAddress || undefined,
  });

  return { success: true };
}

/**
 * Re-activate an archived dependency.
 * Re-checks for cycles before reactivation.
 */
export async function activateDependency(
  db: D1Database,
  companyId: string,
  dependencyId: string,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<void>> {
  const existing = await db.prepare(
    `SELECT * FROM project_template_task_dependencies WHERE id = ? AND company_id = ?`
  ).bind(dependencyId, companyId).first<ProjectTemplateTaskDependency>();

  if (!existing) {
    return { success: false, error: 'Dependency not found.' };
  }

  if (existing.is_active === 1) {
    return { success: false, error: 'Dependency is already active.' };
  }

  // Check that reactivation would not create a cycle
  const cycleCheck = await hasCycle(db, companyId, existing.project_template_id, existing.predecessor_task_id, existing.successor_task_id);
  if (cycleCheck.hasCycle) {
    return { success: false, error: `Reactivating this dependency would create a circular dependency: ${(cycleCheck.cyclePath || []).join(' → ')}` };
  }

  await db.prepare(
    `UPDATE project_template_task_dependencies SET is_active = 1, updated_by = ?, updated_at = datetime('now') WHERE id = ? AND company_id = ?`
  ).bind(userId, dependencyId, companyId).run();

  await logAudit(db, {
    userId, userEmail,
    action: 'dependency.activated' as any,
    entityType: 'project_template_task_dependency',
    entityId: dependencyId,
    ipAddress: ipAddress || undefined,
  });

  return { success: true };
}

/**
 * List dependencies for a template with filtering, sorting, and pagination.
 */
export async function listDependencies(
  db: D1Database,
  companyId: string,
  templateId: string,
  options: ListDependenciesOptions = {},
): Promise<ServiceResult<PaginatedResult<ProjectTemplateTaskDependency>>> {
  const page = options.page ?? PAGINATION_DEFAULTS.PAGE;
  const perPage = Math.min(options.per_page ?? PAGINATION_DEFAULTS.PER_PAGE, PAGINATION_DEFAULTS.MAX_PER_PAGE);
  const offset = (page - 1) * perPage;
  const sortBy = options.sort_by ?? 'created_at';
  const sortDir = options.sort_dir ?? 'asc';

  // Build WHERE clauses
  const conditions: string[] = ['company_id = ?', 'project_template_id = ?'];
  const params: any[] = [companyId, templateId];

  if (options.predecessor_task_id) {
    conditions.push('predecessor_task_id = ?');
    params.push(options.predecessor_task_id);
  }
  if (options.successor_task_id) {
    conditions.push('successor_task_id = ?');
    params.push(options.successor_task_id);
  }
  if (options.dependency_type) {
    conditions.push('dependency_type = ?');
    params.push(options.dependency_type);
  }
  if (options.is_active !== undefined) {
    conditions.push('is_active = ?');
    params.push(options.is_active ? 1 : 0);
  }

  const whereClause = conditions.join(' AND ');

  // Validate sort field
  const validSortFields: DependencySortField[] = ['created_at', 'updated_at', 'dependency_type', 'lag_days'];
  const safeSortBy = validSortFields.includes(sortBy) ? sortBy : 'created_at';
  const safeSortDir = sortDir === 'desc' ? 'DESC' : 'ASC';

  // Count
  const countRow = await db.prepare(
    `SELECT COUNT(*) as cnt FROM project_template_task_dependencies WHERE ${whereClause}`
  ).bind(...params).first<{ cnt: number }>();
  const total = countRow?.cnt ?? 0;

  // Fetch page
  const listParams = [...params, perPage, offset];
  const { results } = await db.prepare(
    `SELECT * FROM project_template_task_dependencies WHERE ${whereClause} ORDER BY ${safeSortBy} ${safeSortDir} LIMIT ? OFFSET ?`
  ).bind(...listParams).all<ProjectTemplateTaskDependency>();

  return {
    success: true,
    data: {
      items: results || [],
      total,
      page,
      per_page: perPage,
      total_pages: Math.ceil(total / perPage),
    },
  };
}

// ─── Query Operations ─────────────────────────────────────────────────────────

/**
 * Get all predecessors (incoming dependencies) for a task.
 * Returns dependencies where successor_task_id = taskId.
 */
export async function getPredecessors(
  db: D1Database,
  companyId: string,
  templateId: string,
  taskId: string,
): Promise<ServiceResult<ProjectTemplateTaskDependency[]>> {
  const { results } = await db.prepare(
    `SELECT * FROM project_template_task_dependencies WHERE company_id = ? AND project_template_id = ? AND successor_task_id = ? AND is_active = 1 ORDER BY created_at ASC`
  ).bind(companyId, templateId, taskId).all<ProjectTemplateTaskDependency>();

  return { success: true, data: results || [] };
}

/**
 * Get all successors (outgoing dependencies) for a task.
 * Returns dependencies where predecessor_task_id = taskId.
 */
export async function getSuccessors(
  db: D1Database,
  companyId: string,
  templateId: string,
  taskId: string,
): Promise<ServiceResult<ProjectTemplateTaskDependency[]>> {
  const { results } = await db.prepare(
    `SELECT * FROM project_template_task_dependencies WHERE company_id = ? AND project_template_id = ? AND predecessor_task_id = ? AND is_active = 1 ORDER BY created_at ASC`
  ).bind(companyId, templateId, taskId).all<ProjectTemplateTaskDependency>();

  return { success: true, data: results || [] };
}


// ─── Graph Operations ─────────────────────────────────────────────────────────

/**
 * Build a dependency graph from all active dependencies and milestones in a template.
 *
 * Returns a graph structure with nodes (tasks) and directed edges (dependencies).
 * Includes all active milestones as nodes, even those without dependencies (isolated nodes).
 */
export async function buildDependencyGraph(
  db: D1Database,
  companyId: string,
  templateId: string,
): Promise<ServiceResult<DependencyGraph>> {
  // Verify template ownership
  const templateExists = await verifyTemplateOwnership(db, companyId, templateId);
  if (!templateExists) {
    return { success: false, error: 'Project template not found or access denied.' };
  }

  // Load all active milestones for the template
  const { results: milestones } = await db.prepare(
    `SELECT id FROM project_template_milestones WHERE company_id = ? AND project_template_id = ? AND is_active = 1`
  ).bind(companyId, templateId).all<{ id: string }>();

  const taskIds = (milestones || []).map(m => m.id);

  // Load all active dependencies for the template
  const { results: deps } = await db.prepare(
    `SELECT * FROM project_template_task_dependencies WHERE company_id = ? AND project_template_id = ? AND is_active = 1`
  ).bind(companyId, templateId).all<ProjectTemplateTaskDependency>();

  // Delegate graph construction to pure function
  const graph = buildGraphFromData(taskIds, deps || []);

  return { success: true, data: graph };
}

/**
 * Perform a topological sort on a dependency graph.
 *
 * Uses Kahn's algorithm (BFS-based). Returns tasks in valid execution order.
 * If a cycle is detected (not all nodes processed), reports failure with cycle path.
 *
 * Pure function — delegates to dependency-graph module.
 */
export function topologicalSort(graph: DependencyGraph): TopologicalSortResult {
  return topologicalSortPure(graph);
}

/**
 * Validate the complete dependency graph for a template.
 *
 * Checks for:
 * - Circular dependencies (cycles)
 * - References to missing/inactive tasks
 * - Self-references (should be caught by DB constraint, but validated here too)
 */
export async function validateGraph(
  db: D1Database,
  companyId: string,
  templateId: string,
): Promise<ServiceResult<GraphValidationResult>> {
  const graphResult = await buildDependencyGraph(db, companyId, templateId);
  if (!graphResult.success || !graphResult.data) {
    return { success: false, error: graphResult.error || 'Failed to build dependency graph.' };
  }

  // Delegate validation to pure function
  const validationResult = validateGraphData(graphResult.data);

  // Audit the validation
  await logAudit(db, {
    userId: 'system',
    userEmail: 'system',
    action: 'dependency.graph_validated' as any,
    entityType: 'project_template_task_dependency',
    entityId: templateId,
    newValue: { valid: validationResult.valid, error_count: validationResult.errors.length },
  });

  return { success: true, data: validationResult };
}

// ─── Cycle Detection ──────────────────────────────────────────────────────────

/**
 * Check if adding a new edge (predecessor → successor) would create a cycle.
 *
 * Builds the current active dependency graph, optionally adds a proposed edge,
 * then uses DFS-based cycle detection.
 *
 * @param newPredecessorId - Optional: predecessor of the proposed new edge
 * @param newSuccessorId - Optional: successor of the proposed new edge
 */
export async function hasCycle(
  db: D1Database,
  companyId: string,
  templateId: string,
  newPredecessorId?: string,
  newSuccessorId?: string,
): Promise<{ hasCycle: boolean; cyclePath?: string[] }> {
  // Load all active dependencies
  const { results: deps } = await db.prepare(
    `SELECT predecessor_task_id, successor_task_id FROM project_template_task_dependencies WHERE company_id = ? AND project_template_id = ? AND is_active = 1`
  ).bind(companyId, templateId).all<{ predecessor_task_id: string; successor_task_id: string }>();

  // Delegate cycle detection to pure function
  const proposedEdge = (newPredecessorId && newSuccessorId)
    ? { from: newPredecessorId, to: newSuccessorId }
    : undefined;

  return detectCycleInAdjacency(deps || [], proposedEdge);
}
