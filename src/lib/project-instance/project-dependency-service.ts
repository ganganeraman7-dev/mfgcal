/**
 * Project Dependency Management Service — Runtime Dependency CRUD
 *
 * Phase 7.4: Timeline, Scheduling, Dependencies, Milestones, and Critical Path
 *
 * Provides CRUD operations for dependencies on live (runtime) projects.
 * All mutations trigger automatic schedule recalculation.
 *
 * Responsibilities:
 *   - Add dependencies between project activities
 *   - Remove/deactivate dependencies
 *   - Update dependency type or lag
 *   - Validate dependencies (circular detection, task existence)
 *   - List dependencies for a project or task
 *   - Trigger recalculation after any change
 *
 * Reuses (does NOT duplicate):
 *   - Dependency Engine (Phase 4) — cycle detection, graph validation
 *   - Project Scheduling Service — recalculation trigger
 *
 * Platform Service compliance:
 *   - All operations scoped by company_id
 *   - Audit trail for all mutations
 *   - Validation before mutation
 */

import { buildGraphFromData, topologicalSort } from '../dependency/dependency-graph';
import { recalculateProjectSchedule } from './project-scheduling-service';
import type { ServiceResult } from '../scheduling/types';

// ─── Types ────────────────────────────────────────────────────────────────────

export type DependencyType = 'FS' | 'SS' | 'FF' | 'SF';

export interface ProjectDependency {
  id: string;
  project_id: string;
  predecessor_task_id: string;
  successor_task_id: string;
  dependency_type: DependencyType;
  lag_days: number;
  is_active: number;
  predecessor_name?: string;
  successor_name?: string;
  predecessor_code?: string;
  successor_code?: string;
  created_at: string;
  updated_at: string;
}

export interface AddDependencyInput {
  predecessor_task_id: string;
  successor_task_id: string;
  dependency_type: DependencyType;
  lag_days?: number;
}

export interface UpdateDependencyInput {
  dependency_type?: DependencyType;
  lag_days?: number;
}

export interface DependencyValidationResult {
  valid: boolean;
  error?: string;
  cycle_path?: string[];
}

// ─── CRUD Operations ──────────────────────────────────────────────────────────

/**
 * Add a dependency between two tasks in a project.
 * Validates the dependency, checks for cycles, and triggers schedule recalculation.
 *
 * @param db - D1 database connection
 * @param companyId - Company isolation
 * @param projectId - The project
 * @param userId - Who is making the change
 * @param input - Dependency details
 * @returns Created dependency or error
 */
export async function addProjectDependency(
  db: D1Database,
  companyId: string,
  projectId: string,
  userId: string,
  input: AddDependencyInput,
): Promise<ServiceResult<ProjectDependency>> {
  const { predecessor_task_id, successor_task_id, dependency_type, lag_days = 0 } = input;

  // Validate inputs
  if (!predecessor_task_id || !successor_task_id) {
    return { success: false, error: 'Both predecessor_task_id and successor_task_id are required.' };
  }
  if (predecessor_task_id === successor_task_id) {
    return { success: false, error: 'A task cannot depend on itself.' };
  }
  if (!['FS', 'SS', 'FF', 'SF'].includes(dependency_type)) {
    return { success: false, error: `Invalid dependency_type: ${dependency_type}. Must be FS, SS, FF, or SF.` };
  }
  if (lag_days < -365 || lag_days > 365) {
    return { success: false, error: 'Lag value must be between -365 and 365 days.' };
  }

  // Verify both tasks exist in this project
  const predTask = await db.prepare(
    `SELECT id, task_name, task_code FROM project_tasks WHERE id = ? AND project_id = ? AND company_id = ?`
  ).bind(predecessor_task_id, projectId, companyId).first<any>();

  if (!predTask) {
    return { success: false, error: 'Predecessor task not found in this project.' };
  }

  const succTask = await db.prepare(
    `SELECT id, task_name, task_code FROM project_tasks WHERE id = ? AND project_id = ? AND company_id = ?`
  ).bind(successor_task_id, projectId, companyId).first<any>();

  if (!succTask) {
    return { success: false, error: 'Successor task not found in this project.' };
  }

  // Check for duplicate dependency
  const existing = await db.prepare(
    `SELECT id FROM project_task_dependencies
     WHERE project_id = ? AND predecessor_task_id = ? AND successor_task_id = ? AND is_active = 1`
  ).bind(projectId, predecessor_task_id, successor_task_id).first<any>();

  if (existing) {
    return { success: false, error: 'This dependency already exists.' };
  }

  // Check for circular dependencies using the Dependency Engine's cycle detection
  const cycleResult = await checkForCycles(db, companyId, projectId, predecessor_task_id, successor_task_id);
  if (!cycleResult.valid) {
    return { success: false, error: cycleResult.error || 'Adding this dependency would create a circular dependency.' };
  }

  // Create the dependency
  const id = generateId();
  const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);

  await db.prepare(
    `INSERT INTO project_task_dependencies
       (id, company_id, project_id, predecessor_task_id, successor_task_id, dependency_type, lag_days, is_active, created_by, updated_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`
  ).bind(
    id, companyId, projectId, predecessor_task_id, successor_task_id,
    dependency_type, lag_days, userId, userId, nowStr, nowStr
  ).run();

  // Trigger schedule recalculation
  await recalculateProjectSchedule(db, companyId, projectId, userId);

  const dep: ProjectDependency = {
    id,
    project_id: projectId,
    predecessor_task_id,
    successor_task_id,
    dependency_type,
    lag_days,
    is_active: 1,
    predecessor_name: predTask.task_name,
    successor_name: succTask.task_name,
    predecessor_code: predTask.task_code,
    successor_code: succTask.task_code,
    created_at: nowStr,
    updated_at: nowStr,
  };

  return { success: true, data: dep };
}

/**
 * Update an existing dependency (type or lag).
 * Triggers schedule recalculation.
 *
 * @param db - D1 database connection
 * @param companyId - Company isolation
 * @param projectId - The project
 * @param dependencyId - ID of the dependency to update
 * @param userId - Who is making the change
 * @param input - Fields to update
 * @returns Updated dependency
 */
export async function updateProjectDependency(
  db: D1Database,
  companyId: string,
  projectId: string,
  dependencyId: string,
  userId: string,
  input: UpdateDependencyInput,
): Promise<ServiceResult<ProjectDependency>> {
  // Verify dependency exists
  const existing = await db.prepare(
    `SELECT d.*, p.task_name as pred_name, p.task_code as pred_code,
            s.task_name as succ_name, s.task_code as succ_code
     FROM project_task_dependencies d
     JOIN project_tasks p ON p.id = d.predecessor_task_id
     JOIN project_tasks s ON s.id = d.successor_task_id
     WHERE d.id = ? AND d.project_id = ? AND d.company_id = ? AND d.is_active = 1`
  ).bind(dependencyId, projectId, companyId).first<any>();

  if (!existing) {
    return { success: false, error: 'Dependency not found.' };
  }

  // Validate new values
  if (input.dependency_type && !['FS', 'SS', 'FF', 'SF'].includes(input.dependency_type)) {
    return { success: false, error: `Invalid dependency_type: ${input.dependency_type}. Must be FS, SS, FF, or SF.` };
  }
  if (input.lag_days !== undefined && (input.lag_days < -365 || input.lag_days > 365)) {
    return { success: false, error: 'Lag value must be between -365 and 365 days.' };
  }

  const newType = input.dependency_type || existing.dependency_type;
  const newLag = input.lag_days !== undefined ? input.lag_days : existing.lag_days;
  const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);

  await db.prepare(
    `UPDATE project_task_dependencies SET dependency_type = ?, lag_days = ?, updated_by = ?, updated_at = ?
     WHERE id = ? AND company_id = ?`
  ).bind(newType, newLag, userId, nowStr, dependencyId, companyId).run();

  // Trigger schedule recalculation
  await recalculateProjectSchedule(db, companyId, projectId, userId);

  return {
    success: true,
    data: {
      id: dependencyId,
      project_id: projectId,
      predecessor_task_id: existing.predecessor_task_id,
      successor_task_id: existing.successor_task_id,
      dependency_type: newType,
      lag_days: newLag,
      is_active: 1,
      predecessor_name: existing.pred_name,
      successor_name: existing.succ_name,
      predecessor_code: existing.pred_code,
      successor_code: existing.succ_code,
      created_at: existing.created_at,
      updated_at: nowStr,
    },
  };
}

/**
 * Remove (deactivate) a dependency. Uses soft-delete for audit trail.
 * Triggers schedule recalculation.
 *
 * @param db - D1 database connection
 * @param companyId - Company isolation
 * @param projectId - The project
 * @param dependencyId - ID of the dependency to remove
 * @param userId - Who is making the change
 * @returns Success/failure
 */
export async function removeProjectDependency(
  db: D1Database,
  companyId: string,
  projectId: string,
  dependencyId: string,
  userId: string,
): Promise<ServiceResult<void>> {
  // Verify dependency exists and is active
  const existing = await db.prepare(
    `SELECT id FROM project_task_dependencies
     WHERE id = ? AND project_id = ? AND company_id = ? AND is_active = 1`
  ).bind(dependencyId, projectId, companyId).first<any>();

  if (!existing) {
    return { success: false, error: 'Dependency not found or already removed.' };
  }

  const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);

  // Soft-delete (deactivate)
  await db.prepare(
    `UPDATE project_task_dependencies SET is_active = 0, updated_by = ?, updated_at = ?
     WHERE id = ? AND company_id = ?`
  ).bind(userId, nowStr, dependencyId, companyId).run();

  // Trigger schedule recalculation
  await recalculateProjectSchedule(db, companyId, projectId, userId);

  return { success: true };
}

/**
 * List all active dependencies for a project.
 *
 * @param db - D1 database connection
 * @param companyId - Company isolation
 * @param projectId - The project
 * @returns List of dependencies with task names
 */
export async function listProjectDependencies(
  db: D1Database,
  companyId: string,
  projectId: string,
): Promise<ServiceResult<ProjectDependency[]>> {
  const rows = await db.prepare(
    `SELECT d.id, d.project_id, d.predecessor_task_id, d.successor_task_id,
            d.dependency_type, d.lag_days, d.is_active, d.created_at, d.updated_at,
            p.task_name as predecessor_name, p.task_code as predecessor_code,
            s.task_name as successor_name, s.task_code as successor_code
     FROM project_task_dependencies d
     JOIN project_tasks p ON p.id = d.predecessor_task_id
     JOIN project_tasks s ON s.id = d.successor_task_id
     WHERE d.project_id = ? AND d.company_id = ? AND d.is_active = 1
     ORDER BY p.sequence_no ASC`
  ).bind(projectId, companyId).all<any>();

  const deps: ProjectDependency[] = (rows.results || []).map((row: any) => ({
    id: row.id,
    project_id: row.project_id,
    predecessor_task_id: row.predecessor_task_id,
    successor_task_id: row.successor_task_id,
    dependency_type: row.dependency_type,
    lag_days: row.lag_days,
    is_active: row.is_active,
    predecessor_name: row.predecessor_name,
    successor_name: row.successor_name,
    predecessor_code: row.predecessor_code,
    successor_code: row.successor_code,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }));

  return { success: true, data: deps };
}

/**
 * Get dependencies for a specific task (as predecessor or successor).
 *
 * @param db - D1 database connection
 * @param companyId - Company isolation
 * @param projectId - The project
 * @param taskId - The task
 * @returns Predecessors and successors
 */
export async function getTaskDependencies(
  db: D1Database,
  companyId: string,
  projectId: string,
  taskId: string,
): Promise<ServiceResult<{ predecessors: ProjectDependency[]; successors: ProjectDependency[] }>> {
  const rows = await db.prepare(
    `SELECT d.id, d.project_id, d.predecessor_task_id, d.successor_task_id,
            d.dependency_type, d.lag_days, d.is_active, d.created_at, d.updated_at,
            p.task_name as predecessor_name, p.task_code as predecessor_code,
            s.task_name as successor_name, s.task_code as successor_code
     FROM project_task_dependencies d
     JOIN project_tasks p ON p.id = d.predecessor_task_id
     JOIN project_tasks s ON s.id = d.successor_task_id
     WHERE d.project_id = ? AND d.company_id = ? AND d.is_active = 1
       AND (d.predecessor_task_id = ? OR d.successor_task_id = ?)
     ORDER BY p.sequence_no ASC`
  ).bind(projectId, companyId, taskId, taskId).all<any>();

  const predecessors: ProjectDependency[] = [];
  const successors: ProjectDependency[] = [];

  for (const row of (rows.results || []) as any[]) {
    const dep: ProjectDependency = {
      id: row.id,
      project_id: row.project_id,
      predecessor_task_id: row.predecessor_task_id,
      successor_task_id: row.successor_task_id,
      dependency_type: row.dependency_type,
      lag_days: row.lag_days,
      is_active: row.is_active,
      predecessor_name: row.predecessor_name,
      successor_name: row.successor_name,
      predecessor_code: row.predecessor_code,
      successor_code: row.successor_code,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };

    if (row.successor_task_id === taskId) {
      predecessors.push(dep);
    }
    if (row.predecessor_task_id === taskId) {
      successors.push(dep);
    }
  }

  return { success: true, data: { predecessors, successors } };
}

// ─── Validation ───────────────────────────────────────────────────────────────

/**
 * Check if adding a new edge would create a cycle in the dependency graph.
 * Uses the Phase 4 Dependency Engine's graph utilities.
 */
async function checkForCycles(
  db: D1Database,
  companyId: string,
  projectId: string,
  newPredecessorId: string,
  newSuccessorId: string,
): Promise<DependencyValidationResult> {
  // Load all current active dependencies + the proposed new one
  const depRows = await db.prepare(
    `SELECT predecessor_task_id, successor_task_id, dependency_type, lag_days, id
     FROM project_task_dependencies
     WHERE project_id = ? AND company_id = ? AND is_active = 1`
  ).bind(projectId, companyId).all<any>();

  // Load all task IDs
  const taskRows = await db.prepare(
    `SELECT id FROM project_tasks WHERE project_id = ? AND company_id = ?`
  ).bind(projectId, companyId).all<any>();

  const taskIds = (taskRows.results || []).map((r: any) => r.id);

  // Create dep records including the proposed new dependency
  const allDeps = [
    ...(depRows.results || []).map((d: any) => ({
      id: d.id,
      company_id: companyId,
      project_template_id: projectId,
      predecessor_task_id: d.predecessor_task_id,
      successor_task_id: d.successor_task_id,
      dependency_type: d.dependency_type,
      lag_days: d.lag_days,
      is_active: 1,
      created_by: '',
      updated_by: '',
      created_at: '',
      updated_at: '',
    })),
    {
      id: 'proposed',
      company_id: companyId,
      project_template_id: projectId,
      predecessor_task_id: newPredecessorId,
      successor_task_id: newSuccessorId,
      dependency_type: 'FS' as const,
      lag_days: 0,
      is_active: 1,
      created_by: '',
      updated_by: '',
      created_at: '',
      updated_at: '',
    },
  ];

  // Build graph and check for cycles via topological sort
  const graph = buildGraphFromData(taskIds, allDeps);
  const sortResult = topologicalSort(graph);

  if (!sortResult.success) {
    return {
      valid: false,
      error: `Adding this dependency would create a circular dependency: ${(sortResult.cycle || []).join(' → ')}`,
      cycle_path: sortResult.cycle,
    };
  }

  return { valid: true };
}

// ─── Utility ──────────────────────────────────────────────────────────────────

function generateId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(21));
  return Array.from(bytes).map(b => b.toString(36)).join('').slice(0, 21);
}
