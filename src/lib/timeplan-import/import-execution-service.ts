/**
 * TPI-2: Import Execution Service
 *
 * Writes a validated, confirmed CanonicalTimeplan into the project's
 * task model (project_tasks, project_task_dependencies, project_milestones).
 *
 * Responsibilities:
 *   - Create project_tasks records from CanonicalTimeplanItems
 *   - Create project_task_dependencies from CanonicalTimeplanDependencies
 *   - Create project_milestones for milestone items
 *   - Set activity_source = 'imported' on all created records
 *   - Set external_source, external_task_id, import_id for provenance
 *   - Resolve canonicalId → project_task.id for dependency references
 *   - Resolve parent_canonical_id → parent_task_id for hierarchy
 *   - Trigger scheduling recalculation after import
 *   - Record timeline events and audit log entries
 *   - Update the import job record with results
 *
 * Does NOT handle:
 *   - Parsing source files (adapter responsibility)
 *   - Validation (validation engine responsibility)
 *   - User confirmation (API/UI layer responsibility)
 *
 * Rollback strategy:
 *   Rollback is handled via db.batch() atomic transaction (no partial writes)
 *   and failure handling in executeTimeplanImport(). If any statement in the
 *   core batch fails, D1 rolls back the entire batch automatically.
 *
 * Company isolation enforced on all operations.
 */

import type { ServiceResult } from '../project/types';
import type {
  CanonicalTimeplan,
  CanonicalTimeplanItem,
  CanonicalTimeplanDependency,
  ImportSourceFormat,
} from './types';
import type { GenerateScheduleInput, ScheduleTaskInput, ScheduleDependencyInput } from '../scheduling/types';
import { generateSchedule } from '../scheduling/scheduling-engine';
import { logAudit } from '../audit';
import {
  getImportJob,
  transitionImportStatus,
  updateImportResults,
} from './import-job-service';
import type { ValidationStatus } from './types';

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

/** Result of executing an import */
export interface ImportExecutionResult {
  /** Number of project_tasks created */
  tasksCreated: number;

  /** Number of project_task_dependencies created */
  dependenciesCreated: number;

  /** Number of project_milestones created */
  milestonesCreated: number;

  /** Number of items skipped (e.g., summary tasks with no schedule impact) */
  itemsSkipped: number;

  /** Whether scheduling was successfully run after import */
  schedulingCompleted: boolean;

  /** Map of canonicalId → project_tasks.id for reference */
  taskIdMap: Record<string, string>;

  /** Any warnings encountered during execution */
  warnings: string[];
}

/** Options for import execution */
export interface ImportExecutionOptions {
  /** Import job ID (stored as import_id on tasks) */
  importId: string;

  /** Project ID to import into */
  projectId: string;

  /** Company ID (for isolation) */
  companyId: string;

  /** User performing the import */
  userId: string;

  /** User email (for audit) */
  userEmail: string;

  /** Calendar ID for scheduling (from project) */
  calendarId: string;

  /** Project start date (for scheduling, YYYY-MM-DD) */
  projectStartDate: string;

  /** Optional project deadline */
  projectDeadline?: string;

  /** Whether to run scheduling engine after import */
  runScheduling?: boolean;

  /** IP address for audit logging */
  ipAddress?: string;
}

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

/**
 * Generate a task code for imported tasks.
 * Format: IMP-{sequenceNo} (padded to 3 digits)
 */
function generateTaskCode(sequenceNo: number): string {
  return `IMP-${String(sequenceNo).padStart(3, '0')}`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN EXECUTION FUNCTION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Execute an import — write the canonical timeplan into project_tasks.
 *
 * This function performs the actual database writes and is called
 * only after the user has reviewed the preview and confirmed.
 *
 * Transaction Safety (TPI-2 Hardening):
 *   D1's db.batch() executes all statements in a single implicit transaction.
 *   If any statement fails, the entire batch is rolled back.
 *   We batch all core writes (tasks + dependencies + milestones) together
 *   to guarantee atomicity. If the batch fails, no partial import exists.
 *
 *   Scheduling updates and metadata are in a separate follow-up batch
 *   because they are non-critical and can be retried.
 *
 *   If the import batch fails, the import_id on cleanup allows identification
 *   of any orphaned records (should not happen with batch guarantee).
 */
export async function executeImport(
  db: D1Database,
  timeplan: CanonicalTimeplan,
  options: ImportExecutionOptions
): Promise<ServiceResult<ImportExecutionResult>> {
  const {
    importId, projectId, companyId, userId, userEmail,
    calendarId, projectStartDate, projectDeadline,
    runScheduling = true, ipAddress,
  } = options;

  const now = nowISO();
  const warnings: string[] = [];

  // Verify project exists and belongs to company
  const project = await db.prepare(
    `SELECT id, project_number FROM projects WHERE id = ? AND company_id = ?`
  ).bind(projectId, companyId).first<{ id: string; project_number: string }>();

  if (!project) {
    return { success: false, error: 'Project not found or access denied' };
  }

  // ─── Audit: Record that the import was confirmed (user initiated execution) ─

  await logAudit(db, {
    userId,
    userEmail,
    action: 'timeplan_import.confirmed',
    entityType: 'timeplan_import',
    entityId: importId,
    newValue: {
      project_id: projectId,
      source_format: timeplan.source.format,
      file_name: timeplan.source.fileName,
      tasks_count: timeplan.items.length,
      dependencies_count: timeplan.dependencies.length,
    },
    ipAddress: ipAddress || 'unknown',
  });

  // ─── Step 1: Determine existing task count for sequence numbering ───────────

  const existingCount = await db.prepare(
    `SELECT COALESCE(MAX(sequence_no), 0) as max_seq FROM project_tasks WHERE project_id = ? AND company_id = ?`
  ).bind(projectId, companyId).first<{ max_seq: number }>();

  let sequenceBase = (existingCount?.max_seq ?? 0);

  // ─── Step 2: Prepare all task INSERT statements ─────────────────────────────

  const canonicalToTaskId = new Map<string, string>();
  const createdTasks: Array<{ id: string; name: string; duration: number; isMilestone: boolean }> = [];
  const taskStatements: D1PreparedStatement[] = [];
  let itemsSkipped = 0;

  for (let i = 0; i < timeplan.items.length; i++) {
    const item = timeplan.items[i];
    const taskId = generateId();
    canonicalToTaskId.set(item.canonicalId, taskId);

    sequenceBase++;
    const sequenceNo = sequenceBase;
    const sortOrder = sequenceNo * 10;
    const taskCode = generateTaskCode(sequenceNo);

    const status = item.status || 'not_started';
    const isMilestone = item.itemType === 'MILESTONE' ? 1 : 0;

    // Resolve parent task ID
    let parentTaskId: string | null = null;
    if (item.parentCanonicalId) {
      parentTaskId = canonicalToTaskId.get(item.parentCanonicalId) || null;
      if (!parentTaskId) {
        warnings.push(`Parent not found for task "${item.name}" (parent: ${item.parentCanonicalId}). Placed at root level.`);
      }
    }

    const duration = item.itemType === 'MILESTONE' ? 0
      : item.itemType === 'SUMMARY_TASK' ? 0
      : (item.durationDays ?? 0);

    taskStatements.push(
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
        status, item.priority || 'medium', item.percentComplete ?? 0,
        parentTaskId,
        item.externalSource, item.externalTaskId, importId,
        item.constraintType || 'none', item.constraintDate || null,
        item.baseline?.baselineStart || null,
        item.baseline?.baselineFinish || null,
        item.baseline?.baselineDurationDays || null,
        userId, userId, now, now
      )
    );

    createdTasks.push({
      id: taskId,
      name: item.name,
      duration,
      isMilestone: isMilestone === 1,
    });
  }

  // ─── Step 3: Prepare dependency INSERT statements ───────────────────────────

  const depStatements: D1PreparedStatement[] = [];
  let dependenciesCreated = 0;

  for (const dep of timeplan.dependencies) {
    const predecessorId = canonicalToTaskId.get(dep.predecessorCanonicalId);
    const successorId = canonicalToTaskId.get(dep.successorCanonicalId);

    if (!predecessorId || !successorId) {
      warnings.push(`Skipping dependency: predecessor (${dep.predecessorCanonicalId}) or successor (${dep.successorCanonicalId}) not found`);
      continue;
    }

    const depId = generateId();

    depStatements.push(
      db.prepare(`
        INSERT INTO project_task_dependencies (
          id, company_id, project_id,
          predecessor_task_id, successor_task_id,
          dependency_type, lag_days,
          created_by, updated_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(
        depId, companyId, projectId,
        predecessorId, successorId,
        dep.type, dep.lagDays,
        userId, userId, now, now
      )
    );

    dependenciesCreated++;
  }

  // ─── Step 4: Prepare milestone INSERT statements ────────────────────────────

  const milestoneStatements: D1PreparedStatement[] = [];
  let milestonesCreated = 0;

  for (const item of timeplan.items) {
    if (item.itemType !== 'MILESTONE') continue;

    const taskId = canonicalToTaskId.get(item.canonicalId);
    if (!taskId) continue;

    const milestoneId = generateId();
    const plannedDate = item.startDate || item.finishDate || null;

    milestoneStatements.push(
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

  // ─── Step 5: Execute core import as a single batch (atomic) ─────────────────

  const coreStatements = [...taskStatements, ...depStatements, ...milestoneStatements];

  if (coreStatements.length > 0) {
    try {
      // D1 batch() executes all statements in a single implicit transaction.
      // If any statement fails, all are rolled back — no partial import possible.
      await db.batch(coreStatements);
    } catch (err: any) {
      // Batch failed — no records were written (atomic rollback)
      return {
        success: false,
        error: `Import batch failed (atomic rollback — no data written): ${err.message || 'unknown error'}`,
      };
    }
  }

  // ─── Step 6: Run scheduling engine (if requested and data available) ────────

  let schedulingCompleted = false;

  if (runScheduling && createdTasks.length > 0 && calendarId) {
    try {
      const scheduleInput: GenerateScheduleInput = {
        template_id: importId,
        company_id: companyId,
        calendar_id: calendarId,
        tasks: createdTasks.map(t => ({
          id: t.id,
          name: t.name,
          duration: t.duration,
          is_milestone: t.isMilestone,
        })),
        dependencies: timeplan.dependencies
          .filter(d => canonicalToTaskId.has(d.predecessorCanonicalId) && canonicalToTaskId.has(d.successorCanonicalId))
          .map(d => ({
            id: generateId(),
            predecessor_id: canonicalToTaskId.get(d.predecessorCanonicalId)!,
            successor_id: canonicalToTaskId.get(d.successorCanonicalId)!,
            type: d.type,
            lag_days: d.lagDays,
          })),
        start_date: projectStartDate,
        deadline: projectDeadline,
      };

      const scheduleResult = await generateSchedule(db, scheduleInput);

      if (scheduleResult.success && scheduleResult.data) {
        // Batch-update tasks with scheduled dates
        const scheduleUpdateStatements: D1PreparedStatement[] = [];

        for (const scheduledTask of scheduleResult.data.tasks) {
          scheduleUpdateStatements.push(
            db.prepare(`
              UPDATE project_tasks
              SET planned_start = ?, planned_finish = ?, is_critical = ?,
                  total_float = ?, free_float = ?, updated_at = ?
              WHERE id = ? AND company_id = ?
            `).bind(
              scheduledTask.early_start, scheduledTask.early_finish,
              scheduledTask.is_critical ? 1 : 0,
              scheduledTask.total_float, scheduledTask.free_float,
              now, scheduledTask.id, companyId
            )
          );

          // Update milestone planned_date
          scheduleUpdateStatements.push(
            db.prepare(`
              UPDATE project_milestones SET planned_date = ?, is_critical = ?, updated_at = ?
              WHERE task_id = ? AND company_id = ?
            `).bind(
              scheduledTask.early_start,
              scheduledTask.is_critical ? 1 : 0,
              now, scheduledTask.id, companyId
            )
          );
        }

        if (scheduleUpdateStatements.length > 0) {
          await db.batch(scheduleUpdateStatements);
        }
        schedulingCompleted = true;
      } else {
        warnings.push(`Scheduling engine completed with issues: ${scheduleResult.error || 'unknown'}`);
      }
    } catch (err: any) {
      warnings.push(`Scheduling engine failed: ${err.message || 'unknown error'}`);
    }
  }

  // ─── Step 7: Update project metadata + timeline + audit (non-critical batch) ─

  const metadataStatements: D1PreparedStatement[] = [];

  // Update projects.external_source, external_project_id, import_id
  if (timeplan.project.externalProjectId) {
    metadataStatements.push(
      db.prepare(`
        UPDATE projects
        SET external_source = ?, external_project_id = ?, import_id = ?, updated_at = ?
        WHERE id = ? AND company_id = ?
      `).bind(
        timeplan.source.format,
        timeplan.project.externalProjectId,
        importId, now, projectId, companyId
      )
    );
  }

  // Update total_tasks count on the project
  const totalTasks = await db.prepare(
    `SELECT COUNT(*) as count FROM project_tasks WHERE project_id = ? AND company_id = ?`
  ).bind(projectId, companyId).first<{ count: number }>();

  if (totalTasks) {
    metadataStatements.push(
      db.prepare(`
        UPDATE projects SET total_tasks = ?, updated_at = ? WHERE id = ? AND company_id = ?
      `).bind(totalTasks.count, now, projectId, companyId)
    );
  }

  // Timeline event
  metadataStatements.push(
    db.prepare(`
      INSERT INTO project_timeline_events (
        id, company_id, project_id, event_type, title, description,
        performed_by, performed_at, metadata
      ) VALUES (?, ?, ?, 'timeplan_imported', ?, ?, ?, ?, ?)
    `).bind(
      generateId(), companyId, projectId,
      `Timeplan imported from ${timeplan.source.fileName}`,
      `Imported ${createdTasks.length} tasks, ${dependenciesCreated} dependencies, ${milestonesCreated} milestones from ${timeplan.source.format} source.`,
      userId, now,
      JSON.stringify({
        import_id: importId,
        source_format: timeplan.source.format,
        file_name: timeplan.source.fileName,
        tasks_created: createdTasks.length,
        dependencies_created: dependenciesCreated,
        milestones_created: milestonesCreated,
        scheduling_completed: schedulingCompleted,
      })
    )
  );

  if (metadataStatements.length > 0) {
    try {
      await db.batch(metadataStatements);
    } catch (err: any) {
      warnings.push(`Metadata/timeline update failed: ${err.message || 'unknown'}. Core import data is intact.`);
    }
  }

  // ─── Step 8: Audit log ──────────────────────────────────────────────────────

  await logAudit(db, {
    userId,
    userEmail,
    action: 'timeplan_import.completed',
    entityType: 'timeplan_import',
    entityId: importId,
    newValue: {
      project_id: projectId,
      source_format: timeplan.source.format,
      file_name: timeplan.source.fileName,
      tasks_created: createdTasks.length,
      dependencies_created: dependenciesCreated,
      milestones_created: milestonesCreated,
    },
    ipAddress: ipAddress || 'unknown',
  });

  // ─── Build Result ───────────────────────────────────────────────────────────

  const taskIdMap: Record<string, string> = {};
  for (const [canonicalId, taskId] of canonicalToTaskId) {
    taskIdMap[canonicalId] = taskId;
  }

  const result: ImportExecutionResult = {
    tasksCreated: createdTasks.length,
    dependenciesCreated,
    milestonesCreated,
    itemsSkipped,
    schedulingCompleted,
    taskIdMap,
    warnings,
  };

  return { success: true, data: result };
}


// ═══════════════════════════════════════════════════════════════════════════════
// TPI-6: EXECUTION SUMMARY & PRODUCTION ENTRY POINT
// ═══════════════════════════════════════════════════════════════════════════════

/** Summary of a completed timeplan execution */
export interface ExecutionSummary {
  importId: string;
  projectId: string;
  companyId: string;
  tasksCreated: number;
  summaryTasksCreated: number;
  milestonesCreated: number;
  dependenciesCreated: number;
  resourceCount: number;
  executionDurationMs: number;
  snapshotIdentity: string;
  completedAt: string;
  schedulingCompleted: boolean;
  warnings: string[];
}

/**
 * TPI-6: Execute a confirmed timeplan import — production entry point.
 *
 * This wrapper performs ALL precondition checks, acquires the concurrency lock
 * via atomic state transition (ready → importing), then delegates to executeImport().
 *
 * Concurrency Safety:
 *   The transitionImportStatus(db, companyId, importId, 'importing') call uses
 *   optimistic concurrency (WHERE status = 'ready'). If another request already
 *   moved the job to 'importing' or 'completed', the transition fails and this
 *   function returns an error. This is the idempotency guard.
 *
 * Failure Handling:
 *   If executeImport() throws or returns an error, the job is transitioned to 'failed'
 *   and the failure reason is stored. Because executeImport() uses db.batch() for
 *   core writes, a failure results in zero partial data (atomic rollback by D1).
 */
export async function executeTimeplanImport(
  db: D1Database,
  params: {
    importId: string;
    companyId: string;
    projectId: string;
    userId: string;
    userEmail: string;
    ipAddress: string;
  }
): Promise<ServiceResult<ExecutionSummary>> {
  const { importId, companyId, projectId, userId, userEmail, ipAddress } = params;
  const startTime = Date.now();

  try {
    // ─── Precondition 1: Import exists and belongs to company ───────────────
    const jobResult = await getImportJob(db, companyId, importId);
    if (!jobResult.success) {
      return { success: false, error: `Import not found: ${jobResult.error}` };
    }

    const job = jobResult.data!;

    // ─── Precondition 2: Import is in 'ready' state ────────────────────────
    if (job.status !== 'ready') {
      return {
        success: false,
        error: `Import is in '${job.status}' state, expected 'ready'. Cannot execute.`,
      };
    }

    // ─── Precondition 3: Project exists and belongs to company ─────────────
    const project = await db.prepare(
      `SELECT id, calendar_id, planned_start_date, deadline FROM projects WHERE id = ? AND company_id = ?`
    ).bind(projectId, companyId).first<{
      id: string;
      calendar_id: string | null;
      planned_start_date: string | null;
      deadline: string | null;
    }>();

    if (!project) {
      return { success: false, error: 'Project not found or does not belong to this company.' };
    }

    // ─── Precondition 4: transformed_snapshot exists and is valid ──────────
    if (!job.transformed_snapshot) {
      return { success: false, error: 'No transformed snapshot available. Validation must be completed first.' };
    }

    let timeplan: CanonicalTimeplan;
    try {
      timeplan = JSON.parse(job.transformed_snapshot);
    } catch {
      return { success: false, error: 'Failed to parse transformed snapshot. Data may be corrupted.' };
    }

    // ─── Precondition 5: Validation status is VALID or VALID_WITH_WARNINGS ─
    if (job.validation_result) {
      try {
        const valResult = JSON.parse(job.validation_result);
        if (!valResult.valid && valResult.errors && valResult.errors.length > 0) {
          return { success: false, error: `Import has validation errors (${valResult.errors.length} error(s)). Cannot execute an invalid import.` };
        }
      } catch {
        // If we can't parse validation_result, allow execution if job reached 'ready' state
      }
    }

    // ─── Atomic state transition: ready → importing (concurrency lock) ─────
    const transitionResult = await transitionImportStatus(db, companyId, importId, 'importing');
    if (!transitionResult.success) {
      return {
        success: false,
        error: `Concurrent execution detected or state changed: ${transitionResult.error}`,
      };
    }

    // ─── Audit: execution started ──────────────────────────────────────────
    await logAudit(db, {
      userId,
      userEmail,
      action: 'timeplan_import.execution_started',
      entityType: 'timeplan_import',
      entityId: importId,
      newValue: {
        project_id: projectId,
        tasks_count: timeplan.items.length,
        dependencies_count: timeplan.dependencies.length,
      },
      ipAddress,
    });

    // ─── Execute the import ────────────────────────────────────────────────
    const calendarId = project.calendar_id || 'default';
    const projectStartDate = project.planned_start_date || new Date().toISOString().slice(0, 10);

    const execResult = await executeImport(db, timeplan, {
      importId,
      projectId,
      companyId,
      userId,
      userEmail,
      calendarId,
      projectStartDate,
      projectDeadline: project.deadline || undefined,
      runScheduling: true,
      ipAddress,
    });

    if (!execResult.success) {
      // ─── Failure: transition to failed, audit, return error ─────────────
      await transitionImportStatus(db, companyId, importId, 'failed', execResult.error);

      await logAudit(db, {
        userId,
        userEmail,
        action: 'timeplan_import.execution_failed',
        entityType: 'timeplan_import',
        entityId: importId,
        newValue: { reason: execResult.error, duration_ms: Date.now() - startTime },
        ipAddress,
      });

      return { success: false, error: execResult.error || 'Import execution failed.' };
    }

    // ─── Success: transition to completed, update results, audit ───────────
    const executionData = execResult.data!;
    const completedAt = new Date().toISOString();

    await transitionImportStatus(db, companyId, importId, 'completed');

    await updateImportResults(db, companyId, importId, {
      records_created: executionData.tasksCreated + executionData.dependenciesCreated + executionData.milestonesCreated,
      records_updated: 0,
      records_skipped: executionData.itemsSkipped,
      warning_count: executionData.warnings.length,
      error_count: 0,
    });

    await logAudit(db, {
      userId,
      userEmail,
      action: 'timeplan_import.execution_completed',
      entityType: 'timeplan_import',
      entityId: importId,
      newValue: {
        project_id: projectId,
        tasks_created: executionData.tasksCreated,
        dependencies_created: executionData.dependenciesCreated,
        milestones_created: executionData.milestonesCreated,
        scheduling_completed: executionData.schedulingCompleted,
        duration_ms: Date.now() - startTime,
      },
      ipAddress,
    });

    // ─── Build ExecutionSummary ────────────────────────────────────────────
    const summaryTasksCreated = timeplan.items.filter(i => i.itemType === 'SUMMARY_TASK').length;
    const resourceCount = timeplan.resources ? timeplan.resources.length : 0;

    const summary: ExecutionSummary = {
      importId,
      projectId,
      companyId,
      tasksCreated: executionData.tasksCreated,
      summaryTasksCreated,
      milestonesCreated: executionData.milestonesCreated,
      dependenciesCreated: executionData.dependenciesCreated,
      resourceCount,
      executionDurationMs: Date.now() - startTime,
      snapshotIdentity: `${timeplan.source.format}:${timeplan.source.fileName}`,
      completedAt,
      schedulingCompleted: executionData.schedulingCompleted,
      warnings: executionData.warnings,
    };

    return { success: true, data: summary };
  } catch (err: any) {
    // ─── Top-level catch: any unhandled exception → fail the import ────────
    const errorMessage = err.message || 'Unexpected error during import execution';

    try {
      await transitionImportStatus(db, companyId, importId, 'failed', errorMessage);

      await logAudit(db, {
        userId,
        userEmail,
        action: 'timeplan_import.execution_failed',
        entityType: 'timeplan_import',
        entityId: importId,
        newValue: { reason: errorMessage, duration_ms: Date.now() - startTime, unexpected: true },
        ipAddress,
      });
    } catch {
      // If even the failure handling fails, we can't do much — log to console
      console.error('[TPI-6] Critical: failed to record failure state for import', importId, err);
    }

    return { success: false, error: errorMessage };
  }
}
