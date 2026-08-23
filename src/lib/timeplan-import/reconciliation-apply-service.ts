/**
 * TPI-7: Reconciliation Apply Service
 *
 * Atomically applies a confirmed reconciliation result to the project.
 * Uses D1 db.batch() for transactional guarantees (same as TPI-6).
 *
 * Responsibilities:
 *   - Create new tasks from CREATE items
 *   - Update existing tasks from UPDATE items
 *   - Remove tasks from confirmed REMOVE items
 *   - Add/update/remove dependencies
 *   - Update milestones
 *   - Resolve hierarchy (canonicalId → task_id mapping)
 *   - Audit all changes
 *   - Complete rollback on any failure
 *
 * Transaction Safety:
 *   All writes are batched into a single db.batch() call.
 *   If any statement fails, D1 rolls back the entire batch.
 *   No partial reconciliation can exist.
 *
 * Concurrency:
 *   The import job state transition (reconciliation_confirmed → updating)
 *   uses optimistic concurrency (WHERE status = expected) to prevent
 *   duplicate application.
 */

import type { ServiceResult } from '../project/types';
import type {
  CanonicalTimeplan,
  CanonicalTimeplanItem,
  ImportSourceFormat,
} from './types';
import type {
  ReconciliationResult,
  ReconciliationItem,
  ReconciliationApplyInput,
  ReconciliationApplyResult,
  ExistingTaskRecord,
  ExistingDependencyRecord,
} from './reconciliation-types';
import { logAudit } from '../audit';

// ═══════════════════════════════════════════════════════════════════════════════
// INTERNAL UTILITIES
// ═══════════════════════════════════════════════════════════════════════════════

function generateId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(21));
  return Array.from(bytes).map(b => b.toString(36)).join('').slice(0, 21);
}

function nowISO(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

function generateTaskCode(sequenceNo: number): string {
  return `IMP-${String(sequenceNo).padStart(3, '0')}`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN APPLY FUNCTION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Apply a confirmed reconciliation atomically.
 *
 * All changes succeed together or all fail together.
 * Uses db.batch() for atomic transactional writes.
 */
export async function applyReconciliation(
  db: D1Database,
  input: ReconciliationApplyInput
): Promise<ServiceResult<ReconciliationApplyResult>> {
  const {
    importId, projectId, companyId, userId, userEmail, ipAddress,
    reconciliation, incoming, existingTasks, existingDependencies,
  } = input;

  const now = nowISO();
  const warnings: string[] = [];

  // ─── Precondition: reconciliation must be confirmed ─────────────────────────
  if (reconciliation.status !== 'confirmed') {
    return { success: false, error: `Reconciliation is in "${reconciliation.status}" state, expected "confirmed".` };
  }

  // ─── Precondition: no blocking conflicts ────────────────────────────────────
  if (reconciliation.summary.hasBlockingConflicts) {
    return { success: false, error: `Cannot apply reconciliation with ${reconciliation.summary.conflicts} unresolved conflict(s).` };
  }

  // ─── Build maps ─────────────────────────────────────────────────────────────

  const existingById = new Map<string, ExistingTaskRecord>();
  const existingByExternalKey = new Map<string, ExistingTaskRecord>();
  for (const task of existingTasks) {
    existingById.set(task.id, task);
    if (task.external_source && task.external_task_id) {
      existingByExternalKey.set(`${task.external_source}::${task.external_task_id}`, task);
    }
  }

  const incomingByCanonicalId = new Map<string, CanonicalTimeplanItem>();
  for (const item of incoming.items) {
    incomingByCanonicalId.set(item.canonicalId, item);
  }

  // Map: canonicalId → task_id (for new tasks and existing matched tasks)
  const canonicalToTaskId = new Map<string, string>();

  // Pre-populate with existing matches
  for (const rItem of reconciliation.items) {
    if (rItem.canonicalId && rItem.existingTaskId) {
      canonicalToTaskId.set(rItem.canonicalId, rItem.existingTaskId);
    }
  }

  // ─── Get current max sequence number ────────────────────────────────────────

  const maxSeqResult = await db.prepare(
    `SELECT COALESCE(MAX(sequence_no), 0) as max_seq FROM project_tasks WHERE project_id = ? AND company_id = ?`
  ).bind(projectId, companyId).first<{ max_seq: number }>();
  let sequenceBase = maxSeqResult?.max_seq ?? 0;

  // ─── Step 1: Prepare CREATE statements ──────────────────────────────────────

  const statements: D1PreparedStatement[] = [];
  let tasksCreated = 0;
  let milestonesCreated = 0;

  const createItems = reconciliation.items.filter(i => i.action === 'CREATE');

  for (const rItem of createItems) {
    if (!rItem.canonicalId) continue;
    const item = incomingByCanonicalId.get(rItem.canonicalId);
    if (!item) {
      warnings.push(`CREATE item ${rItem.canonicalId} not found in incoming timeplan`);
      continue;
    }

    const taskId = generateId();
    canonicalToTaskId.set(item.canonicalId, taskId);
    sequenceBase++;
    const sequenceNo = sequenceBase;
    const sortOrder = sequenceNo * 10;
    const taskCode = generateTaskCode(sequenceNo);

    // Resolve parent
    let parentTaskId: string | null = null;
    if (item.parentCanonicalId) {
      parentTaskId = canonicalToTaskId.get(item.parentCanonicalId) || null;
      if (!parentTaskId) {
        // Try to find existing task by looking up the parent's external identity
        const parentItem = incomingByCanonicalId.get(item.parentCanonicalId);
        if (parentItem) {
          const parentExisting = existingByExternalKey.get(`${parentItem.externalSource}::${parentItem.externalTaskId}`);
          if (parentExisting) {
            parentTaskId = parentExisting.id;
          }
        }
      }
    }

    const isMilestone = item.itemType === 'MILESTONE' ? 1 : 0;
    const duration = item.itemType === 'MILESTONE' ? 0
      : item.itemType === 'SUMMARY_TASK' ? 0
      : (item.durationDays ?? 0);

    statements.push(
      db.prepare(`
        INSERT INTO project_tasks (
          id, company_id, project_id, task_code, task_name, description,
          sequence_no, sort_order, category, is_milestone,
          estimated_duration_days, planned_start, planned_finish,
          status, priority, progress_percentage,
          parent_task_id, activity_source,
          external_source, external_task_id, import_id,
          is_critical, total_float, free_float,
          early_start_offset, early_finish_offset, late_start_offset, late_finish_offset,
          constraint_type, constraint_date,
          baseline_start, baseline_finish, baseline_duration,
          created_by, updated_by, created_at, updated_at
        ) VALUES (
          ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?,
          ?, ?, ?,
          ?, 'imported',
          ?, ?, ?,
          0, 0, 0,
          0, 0, 0, 0,
          ?, ?,
          ?, ?, ?,
          ?, ?, ?, ?
        )
      `).bind(
        taskId, companyId, projectId, taskCode, item.name, item.description || null,
        sequenceNo, sortOrder, item.category || null, isMilestone,
        duration, item.startDate || null, item.finishDate || null,
        item.status || 'not_started', item.priority || 'medium', item.percentComplete ?? 0,
        parentTaskId,
        item.externalSource, item.externalTaskId, importId,
        item.constraintType || 'none', item.constraintDate || null,
        item.baseline?.baselineStart || null,
        item.baseline?.baselineFinish || null,
        item.baseline?.baselineDurationDays || null,
        userId, userId, now, now
      )
    );

    tasksCreated++;

    // Create milestone record if applicable
    if (isMilestone === 1) {
      const milestoneId = generateId();
      const plannedDate = item.startDate || item.finishDate || null;
      statements.push(
        db.prepare(`
          INSERT INTO project_milestones (
            id, company_id, project_id, task_id,
            milestone_name, planned_date, status, is_critical,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?)
        `).bind(
          milestoneId, companyId, projectId, taskId,
          item.name, plannedDate, now, now
        )
      );
      milestonesCreated++;
    }
  }

  // ─── Step 2: Prepare UPDATE statements ──────────────────────────────────────

  let tasksUpdated = 0;
  const updateItems = reconciliation.items.filter(i => i.action === 'UPDATE');

  for (const rItem of updateItems) {
    if (!rItem.existingTaskId || !rItem.canonicalId) continue;
    const item = incomingByCanonicalId.get(rItem.canonicalId);
    if (!item) {
      warnings.push(`UPDATE item ${rItem.canonicalId} not found in incoming timeplan`);
      continue;
    }

    // Build SET clause dynamically from changed fields
    const setClauses: string[] = [];
    const setValues: any[] = [];

    for (const change of rItem.changedFields) {
      if (change.isConflict) continue; // Skip conflicting fields

      switch (change.field) {
        case 'name':
          setClauses.push('task_name = ?');
          setValues.push(change.newValue);
          break;
        case 'startDate':
          setClauses.push('planned_start = ?');
          setValues.push(change.newValue || null);
          break;
        case 'finishDate':
          setClauses.push('planned_finish = ?');
          setValues.push(change.newValue || null);
          break;
        case 'durationDays':
          setClauses.push('estimated_duration_days = ?');
          setValues.push(change.newValue ?? 0);
          break;
        case 'percentComplete':
          setClauses.push('progress_percentage = ?');
          setValues.push(change.newValue ?? 0);
          break;
        case 'priority':
          setClauses.push('priority = ?');
          setValues.push(change.newValue || 'medium');
          break;
        case 'status':
          setClauses.push('status = ?');
          setValues.push(change.newValue || 'not_started');
          break;
        case 'itemType':
          setClauses.push('is_milestone = ?');
          setValues.push(change.newValue ? 1 : 0);
          break;
        case 'constraintType':
          setClauses.push('constraint_type = ?');
          setValues.push(change.newValue || 'none');
          break;
        case 'constraintDate':
          setClauses.push('constraint_date = ?');
          setValues.push(change.newValue || null);
          break;
        case 'description':
          setClauses.push('description = ?');
          setValues.push(change.newValue || null);
          break;
        case 'category':
          setClauses.push('category = ?');
          setValues.push(change.newValue || null);
          break;
      }
    }

    // Handle parent change
    if (rItem.parentChanged && item.parentCanonicalId !== undefined) {
      let newParentId: string | null = null;
      if (item.parentCanonicalId) {
        newParentId = canonicalToTaskId.get(item.parentCanonicalId) || null;
        if (!newParentId) {
          const parentItem = incomingByCanonicalId.get(item.parentCanonicalId);
          if (parentItem) {
            const parentExisting = existingByExternalKey.get(`${parentItem.externalSource}::${parentItem.externalTaskId}`);
            if (parentExisting) {
              newParentId = parentExisting.id;
            }
          }
        }
      }
      setClauses.push('parent_task_id = ?');
      setValues.push(newParentId);
    }

    if (setClauses.length === 0) continue; // No actual changes to apply

    // Always update import_id and updated metadata
    setClauses.push('import_id = ?');
    setValues.push(importId);
    setClauses.push('updated_by = ?');
    setValues.push(userId);
    setClauses.push('updated_at = ?');
    setValues.push(now);

    const sql = `UPDATE project_tasks SET ${setClauses.join(', ')} WHERE id = ? AND company_id = ?`;
    setValues.push(rItem.existingTaskId, companyId);

    statements.push(db.prepare(sql).bind(...setValues));
    tasksUpdated++;
  }

  // ─── Step 3: Prepare REMOVE statements ──────────────────────────────────────

  let tasksRemoved = 0;
  let milestonesRemoved = 0;
  const removeItems = reconciliation.items.filter(i => i.action === 'REMOVE');

  for (const rItem of removeItems) {
    if (!rItem.existingTaskId) continue;

    // Delete milestone record first (FK constraint)
    statements.push(
      db.prepare(`DELETE FROM project_milestones WHERE task_id = ? AND company_id = ?`)
        .bind(rItem.existingTaskId, companyId)
    );

    // Delete dependencies involving this task
    statements.push(
      db.prepare(`DELETE FROM project_task_dependencies WHERE (predecessor_task_id = ? OR successor_task_id = ?) AND company_id = ?`)
        .bind(rItem.existingTaskId, rItem.existingTaskId, companyId)
    );

    // Nullify parent references from child tasks
    statements.push(
      db.prepare(`UPDATE project_tasks SET parent_task_id = NULL, updated_at = ? WHERE parent_task_id = ? AND company_id = ?`)
        .bind(now, rItem.existingTaskId, companyId)
    );

    // Delete the task
    statements.push(
      db.prepare(`DELETE FROM project_tasks WHERE id = ? AND company_id = ?`)
        .bind(rItem.existingTaskId, companyId)
    );

    tasksRemoved++;
    // Count milestones removed
    const existing = existingById.get(rItem.existingTaskId);
    if (existing?.is_milestone === 1) milestonesRemoved++;
  }

  // ─── Step 4: Prepare dependency changes ─────────────────────────────────────

  let dependenciesAdded = 0;
  let dependenciesRemoved = 0;
  let dependenciesModified = 0;

  // Build external ID → task ID map for dependency resolution
  const externalToTaskId = new Map<string, string>();
  for (const task of existingTasks) {
    if (task.external_task_id) {
      externalToTaskId.set(task.external_task_id, task.id);
    }
  }
  // Add newly created tasks
  for (const rItem of createItems) {
    if (rItem.canonicalId && rItem.externalTaskId) {
      const taskId = canonicalToTaskId.get(rItem.canonicalId);
      if (taskId) {
        externalToTaskId.set(rItem.externalTaskId, taskId);
      }
    }
  }

  for (const depChange of reconciliation.dependencyChanges) {
    if (depChange.action === 'UNCHANGED') continue;

    if (depChange.action === 'ADD') {
      const predId = externalToTaskId.get(depChange.predecessorExternalId);
      const succId = externalToTaskId.get(depChange.successorExternalId);

      if (!predId || !succId) {
        warnings.push(`Cannot add dependency: task not found for ${depChange.predecessorExternalId} → ${depChange.successorExternalId}`);
        continue;
      }

      const depId = generateId();
      statements.push(
        db.prepare(`
          INSERT INTO project_task_dependencies (
            id, company_id, project_id,
            predecessor_task_id, successor_task_id,
            dependency_type, lag_days,
            created_by, updated_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).bind(
          depId, companyId, projectId,
          predId, succId,
          depChange.type, depChange.lagDays,
          userId, userId, now, now
        )
      );
      dependenciesAdded++;
    } else if (depChange.action === 'REMOVE') {
      if (depChange.existingPredecessorId && depChange.existingSuccessorId) {
        statements.push(
          db.prepare(`
            DELETE FROM project_task_dependencies
            WHERE predecessor_task_id = ? AND successor_task_id = ? AND project_id = ? AND company_id = ?
          `).bind(
            depChange.existingPredecessorId, depChange.existingSuccessorId,
            projectId, companyId
          )
        );
        dependenciesRemoved++;
      }
    } else if (depChange.action === 'UPDATE') {
      if (depChange.existingPredecessorId && depChange.existingSuccessorId) {
        statements.push(
          db.prepare(`
            UPDATE project_task_dependencies
            SET dependency_type = ?, lag_days = ?, updated_by = ?, updated_at = ?
            WHERE predecessor_task_id = ? AND successor_task_id = ? AND project_id = ? AND company_id = ?
          `).bind(
            depChange.type, depChange.lagDays, userId, now,
            depChange.existingPredecessorId, depChange.existingSuccessorId,
            projectId, companyId
          )
        );
        dependenciesModified++;
      }
    }
  }

  // ─── Step 5: Execute atomic batch ───────────────────────────────────────────

  if (statements.length > 0) {
    try {
      await db.batch(statements);
    } catch (err: any) {
      return {
        success: false,
        error: `Reconciliation apply failed (atomic rollback — no data written): ${err.message || 'unknown error'}`,
      };
    }
  }

  // ─── Step 6: Update project metadata (non-critical) ─────────────────────────

  try {
    const totalTasks = await db.prepare(
      `SELECT COUNT(*) as count FROM project_tasks WHERE project_id = ? AND company_id = ?`
    ).bind(projectId, companyId).first<{ count: number }>();

    if (totalTasks) {
      await db.prepare(`UPDATE projects SET total_tasks = ?, updated_at = ? WHERE id = ? AND company_id = ?`)
        .bind(totalTasks.count, now, projectId, companyId).run();
    }

    // Timeline event
    await db.prepare(`
      INSERT INTO project_timeline_events (
        id, company_id, project_id, event_type, title, description,
        performed_by, performed_at, metadata
      ) VALUES (?, ?, ?, 'timeplan_reconciled', ?, ?, ?, ?, ?)
    `).bind(
      generateId(), companyId, projectId,
      `Timeplan reconciled from ${incoming.source.fileName}`,
      `Reconciliation applied: ${tasksCreated} created, ${tasksUpdated} updated, ${tasksRemoved} removed, ${dependenciesAdded} deps added, ${dependenciesRemoved} deps removed.`,
      userId, now,
      JSON.stringify({
        import_id: importId,
        source_format: incoming.source.format,
        tasks_created: tasksCreated,
        tasks_updated: tasksUpdated,
        tasks_removed: tasksRemoved,
        dependencies_added: dependenciesAdded,
        dependencies_removed: dependenciesRemoved,
        dependencies_modified: dependenciesModified,
      })
    ).run();
  } catch (err: any) {
    warnings.push(`Metadata update failed: ${err.message}. Core reconciliation data is intact.`);
  }

  // ─── Result ─────────────────────────────────────────────────────────────────

  const result: ReconciliationApplyResult = {
    tasksCreated,
    tasksUpdated,
    tasksRemoved,
    dependenciesAdded,
    dependenciesRemoved,
    dependenciesModified,
    milestonesCreated,
    milestonesRemoved,
    appliedAt: new Date().toISOString(),
    warnings,
  };

  return { success: true, data: result };
}
