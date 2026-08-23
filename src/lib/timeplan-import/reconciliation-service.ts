/**
 * TPI-7: Reconciliation Service
 *
 * Orchestrates the full reconciliation workflow:
 *   1. Load existing project data
 *   2. Load baseline (previous import's transformed_snapshot)
 *   3. Run reconciliation engine
 *   4. Persist reconciliation result
 *   5. Handle confirmation and application
 *
 * This service handles database access and delegates pure computation
 * to the reconciliation-engine.ts module.
 *
 * State Machine Extension:
 *   completed → reconciling → reconciliation_ready → reconciliation_confirmed → updating → update_completed
 *
 * Reuses:
 *   - Existing import job table (timeplan_imports) with new columns
 *   - Existing audit system (logAudit)
 *   - Existing RBAC/company isolation
 *   - Existing D1 batch() transaction strategy
 */

import type { ServiceResult } from '../project/types';
import type {
  CanonicalTimeplan,
  ImportSourceFormat,
} from './types';
import type {
  ReconciliationResult,
  ReconciliationInput,
  ReconciliationApplyResult,
  ExistingTaskRecord,
  ExistingDependencyRecord,
  ExistingMilestoneRecord,
  ReconciliationStatus,
} from './reconciliation-types';
import { reconcile } from './reconciliation-engine';
import { applyReconciliation } from './reconciliation-apply-service';
import { getImportJob } from './import-job-service';
import type { ImportJobRecord } from './import-job-service';
import { logAudit } from '../audit';

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

/** Parameters for running reconciliation */
export interface RunReconciliationParams {
  importId: string;
  projectId: string;
  companyId: string;
  userId: string;
  userEmail: string;
  ipAddress: string;
}

/** Parameters for confirming reconciliation */
export interface ConfirmReconciliationParams {
  importId: string;
  companyId: string;
  userId: string;
  userEmail: string;
  ipAddress: string;
}

/** Parameters for applying reconciliation */
export interface ApplyReconciliationParams {
  importId: string;
  projectId: string;
  companyId: string;
  userId: string;
  userEmail: string;
  ipAddress: string;
}

// ═══════════════════════════════════════════════════════════════════════════════
// EXTENDED STATE MACHINE
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * TPI-7 extends the import job status with reconciliation states.
 * These are stored in the same status column on timeplan_imports.
 *
 * Extended states:
 *   'reconciling'              — Reconciliation computation in progress
 *   'reconciliation_ready'     — Reconciliation result available for review
 *   'reconciliation_confirmed' — User confirmed the change set
 *   'updating'                 — Applying reconciliation atomically
 *   'update_completed'         — Reconciliation successfully applied
 *   'update_failed'            — Reconciliation application failed
 */
export type ReconciliationJobStatus =
  | 'reconciling'
  | 'reconciliation_ready'
  | 'reconciliation_confirmed'
  | 'updating'
  | 'update_completed'
  | 'update_failed';

/** Valid reconciliation state transitions */
const RECONCILIATION_TRANSITIONS: Record<string, string[]> = {
  // From completed (previous import) → start reconciliation
  'completed': ['reconciling'],
  // Reconciliation flow
  'reconciling': ['reconciliation_ready', 'failed'],
  'reconciliation_ready': ['reconciliation_confirmed', 'reconciling', 'failed'],
  'reconciliation_confirmed': ['updating', 'failed'],
  'updating': ['update_completed', 'update_failed'],
  'update_failed': ['reconciling'], // Allow retry
};

function isValidReconciliationTransition(from: string, to: string): boolean {
  return RECONCILIATION_TRANSITIONS[from]?.includes(to) ?? false;
}

// ═══════════════════════════════════════════════════════════════════════════════
// INTERNAL UTILITIES
// ═══════════════════════════════════════════════════════════════════════════════

function nowISO(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

/**
 * Transition reconciliation status with optimistic concurrency.
 */
async function transitionReconciliationStatus(
  db: D1Database,
  companyId: string,
  importId: string,
  expectedStatus: string,
  newStatus: string
): Promise<ServiceResult<void>> {
  const result = await db.prepare(`
    UPDATE timeplan_imports
    SET status = ?, updated_at = ?
    WHERE id = ? AND company_id = ? AND status = ?
  `).bind(newStatus, nowISO(), importId, companyId, expectedStatus).run();

  if (!result.meta?.changes || result.meta.changes === 0) {
    return {
      success: false,
      error: `State transition failed: expected status "${expectedStatus}" but import was already modified.`,
    };
  }

  return { success: true };
}

// ═══════════════════════════════════════════════════════════════════════════════
// RUN RECONCILIATION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Run reconciliation for a completed import against an existing project.
 *
 * Prerequisites:
 *   - Import must be in 'completed' or 'reconciliation_ready' or 'update_failed' state
 *   - Import must have a transformed_snapshot
 *   - Project must have existing imported tasks from the same source
 *
 * Steps:
 *   1. Verify preconditions
 *   2. Load CURRENT project data
 *   3. Load BASELINE from the previous completed import
 *   4. Parse INCOMING from transformed_snapshot
 *   5. Run reconciliation engine
 *   6. Persist result
 *   7. Transition to reconciliation_ready
 */
export async function runReconciliation(
  db: D1Database,
  params: RunReconciliationParams
): Promise<ServiceResult<ReconciliationResult>> {
  const { importId, projectId, companyId, userId, userEmail, ipAddress } = params;

  // ─── Precondition 1: Import exists and belongs to company ───────────────────
  const jobResult = await getImportJob(db, companyId, importId);
  if (!jobResult.success) {
    return { success: false, error: `Import not found: ${jobResult.error}` };
  }
  const job = jobResult.data!;

  // ─── Precondition 2: Correct state ─────────────────────────────────────────
  const allowedStates = ['completed', 'reconciliation_ready', 'update_failed'];
  if (!allowedStates.includes(job.status)) {
    return {
      success: false,
      error: `Import is in '${job.status}' state. Reconciliation requires: ${allowedStates.join(', ')}.`,
    };
  }

  // ─── Precondition 3: Project exists and belongs to company ─────────────────
  const project = await db.prepare(
    `SELECT id FROM projects WHERE id = ? AND company_id = ?`
  ).bind(projectId, companyId).first<{ id: string }>();

  if (!project) {
    return { success: false, error: 'Project not found or access denied' };
  }

  // ─── Precondition 4: Import belongs to this project ────────────────────────
  if (job.project_id !== projectId) {
    return { success: false, error: 'Import does not belong to the specified project' };
  }

  // ─── Precondition 5: transformed_snapshot exists ───────────────────────────
  if (!job.transformed_snapshot) {
    return { success: false, error: 'No transformed snapshot available on this import' };
  }

  let incoming: CanonicalTimeplan;
  try {
    incoming = JSON.parse(job.transformed_snapshot);
  } catch {
    return { success: false, error: 'Failed to parse transformed snapshot' };
  }

  // ─── Transition to reconciling ─────────────────────────────────────────────
  const transResult = await transitionReconciliationStatus(
    db, companyId, importId, job.status, 'reconciling'
  );
  if (!transResult.success) {
    return { success: false, error: transResult.error || 'Failed to transition to reconciling state' };
  }

  // ─── Audit: reconciliation started ─────────────────────────────────────────
  await logAudit(db, {
    userId,
    userEmail,
    action: 'timeplan_import.reconciliation_started' as any,
    entityType: 'timeplan_import',
    entityId: importId,
    newValue: { project_id: projectId, source_format: incoming.source.format },
    ipAddress,
  });

  try {
    // ─── Load CURRENT project data ─────────────────────────────────────────
    const existingTasks = await loadExistingTasks(db, projectId, companyId);
    const existingDependencies = await loadExistingDependencies(db, projectId, companyId);
    const existingMilestones = await loadExistingMilestones(db, projectId, companyId);

    // ─── Load BASELINE (previous completed import's snapshot) ──────────────
    const baselineResult = await loadBaseline(db, projectId, companyId, importId, incoming.source.format);

    // ─── Run reconciliation engine ─────────────────────────────────────────
    const reconciliationInput: ReconciliationInput = {
      projectId,
      importId,
      incoming,
      existingTasks,
      existingDependencies,
      existingMilestones,
      baseline: baselineResult.baseline,
      baselineImportId: baselineResult.baselineImportId,
    };

    const result = reconcile(reconciliationInput);

    // ─── Persist reconciliation result ─────────────────────────────────────
    await db.prepare(`
      UPDATE timeplan_imports
      SET reconciliation_snapshot = ?,
          reconciliation_summary = ?,
          reconciliation_status = 'generated',
          status = 'reconciliation_ready',
          updated_at = ?
      WHERE id = ? AND company_id = ?
    `).bind(
      JSON.stringify(result),
      JSON.stringify(result.summary),
      nowISO(),
      importId, companyId
    ).run();

    // ─── Audit: reconciliation generated ───────────────────────────────────
    await logAudit(db, {
      userId,
      userEmail,
      action: 'timeplan_import.reconciliation_generated' as any,
      entityType: 'timeplan_import',
      entityId: importId,
      newValue: {
        project_id: projectId,
        summary: result.summary,
        three_way: result.threeWayComparison,
        baseline_import_id: result.baselineImportId,
      },
      ipAddress,
    });

    return { success: true, data: result };
  } catch (err: any) {
    // Failure: transition to failed
    await db.prepare(`
      UPDATE timeplan_imports SET status = 'failed', failure_reason = ?, updated_at = ?
      WHERE id = ? AND company_id = ?
    `).bind(err.message || 'Reconciliation failed', nowISO(), importId, companyId).run();

    await logAudit(db, {
      userId,
      userEmail,
      action: 'timeplan_import.reconciliation_failed' as any,
      entityType: 'timeplan_import',
      entityId: importId,
      newValue: { reason: err.message || 'unknown' },
      ipAddress,
    });

    return { success: false, error: `Reconciliation failed: ${err.message || 'unknown error'}` };
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// GET RECONCILIATION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Retrieve the stored reconciliation result for an import.
 */
export async function getReconciliation(
  db: D1Database,
  companyId: string,
  importId: string
): Promise<ServiceResult<ReconciliationResult>> {
  const job = await db.prepare(
    `SELECT reconciliation_snapshot, status FROM timeplan_imports WHERE id = ? AND company_id = ?`
  ).bind(importId, companyId).first<{ reconciliation_snapshot: string | null; status: string }>();

  if (!job) {
    return { success: false, error: 'Import not found' };
  }

  if (!job.reconciliation_snapshot) {
    return { success: false, error: 'No reconciliation result available. Run reconciliation first.' };
  }

  try {
    const result: ReconciliationResult = JSON.parse(job.reconciliation_snapshot);
    return { success: true, data: result };
  } catch {
    return { success: false, error: 'Failed to parse stored reconciliation result' };
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// CONFIRM RECONCILIATION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Confirm a reconciliation result (user has reviewed and accepted the changes).
 * Transitions: reconciliation_ready → reconciliation_confirmed
 */
export async function confirmReconciliation(
  db: D1Database,
  params: ConfirmReconciliationParams
): Promise<ServiceResult<void>> {
  const { importId, companyId, userId, userEmail, ipAddress } = params;

  // Verify import exists
  const job = await db.prepare(
    `SELECT status, reconciliation_snapshot FROM timeplan_imports WHERE id = ? AND company_id = ?`
  ).bind(importId, companyId).first<{ status: string; reconciliation_snapshot: string | null }>();

  if (!job) {
    return { success: false, error: 'Import not found' };
  }

  if (job.status !== 'reconciliation_ready') {
    return { success: false, error: `Cannot confirm reconciliation in state: ${job.status}. Expected: reconciliation_ready.` };
  }

  if (!job.reconciliation_snapshot) {
    return { success: false, error: 'No reconciliation result to confirm' };
  }

  // Check for blocking conflicts
  const result: ReconciliationResult = JSON.parse(job.reconciliation_snapshot);
  if (result.summary.hasBlockingConflicts) {
    return { success: false, error: `Cannot confirm: ${result.summary.conflicts} unresolved conflict(s) remain.` };
  }

  // Transition state
  const transResult = await transitionReconciliationStatus(
    db, companyId, importId, 'reconciliation_ready', 'reconciliation_confirmed'
  );
  if (!transResult.success) {
    return { success: false, error: transResult.error || 'State transition failed' };
  }

  // Update reconciliation status in snapshot
  const confirmedResult = { ...result, status: 'confirmed' as const };
  await db.prepare(`
    UPDATE timeplan_imports
    SET reconciliation_snapshot = ?,
        reconciliation_status = 'confirmed',
        reconciliation_confirmed_at = ?,
        updated_at = ?
    WHERE id = ? AND company_id = ?
  `).bind(
    JSON.stringify(confirmedResult),
    nowISO(), nowISO(),
    importId, companyId
  ).run();

  // Audit
  await logAudit(db, {
    userId,
    userEmail,
    action: 'timeplan_import.reconciliation_confirmed' as any,
    entityType: 'timeplan_import',
    entityId: importId,
    newValue: { summary: result.summary },
    ipAddress,
  });

  return { success: true };
}

// ═══════════════════════════════════════════════════════════════════════════════
// APPLY RECONCILIATION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Apply a confirmed reconciliation.
 *
 * Concurrency: Uses optimistic state transition (reconciliation_confirmed → updating)
 * to ensure only one apply request succeeds.
 *
 * Idempotency: If already in 'update_completed', returns error (already applied).
 */
export async function applyConfirmedReconciliation(
  db: D1Database,
  params: ApplyReconciliationParams
): Promise<ServiceResult<ReconciliationApplyResult>> {
  const { importId, projectId, companyId, userId, userEmail, ipAddress } = params;

  // ─── Precondition checks ────────────────────────────────────────────────────
  const job = await db.prepare(
    `SELECT * FROM timeplan_imports WHERE id = ? AND company_id = ?`
  ).bind(importId, companyId).first<ImportJobRecord & {
    reconciliation_snapshot: string | null;
    reconciliation_status: string | null;
  }>();

  if (!job) {
    return { success: false, error: 'Import not found' };
  }

  if (job.project_id !== projectId) {
    return { success: false, error: 'Import does not belong to the specified project' };
  }

  // Check if already applied
  if (job.status === 'update_completed') {
    return { success: false, error: 'Reconciliation has already been applied. Cannot apply twice.' };
  }

  if (job.status !== 'reconciliation_confirmed') {
    return { success: false, error: `Cannot apply reconciliation in state: ${job.status}. Expected: reconciliation_confirmed.` };
  }

  if (!job.reconciliation_snapshot) {
    return { success: false, error: 'No reconciliation result available' };
  }

  if (!job.transformed_snapshot) {
    return { success: false, error: 'No transformed snapshot available' };
  }

  // ─── Atomic state transition (concurrency lock) ─────────────────────────────
  const transResult = await transitionReconciliationStatus(
    db, companyId, importId, 'reconciliation_confirmed', 'updating'
  );
  if (!transResult.success) {
    return { success: false, error: `Concurrent apply detected: ${transResult.error}` };
  }

  // ─── Audit: apply started ───────────────────────────────────────────────────
  await logAudit(db, {
    userId,
    userEmail,
    action: 'timeplan_import.reconciliation_applied' as any,
    entityType: 'timeplan_import',
    entityId: importId,
    newValue: { project_id: projectId, phase: 'started' },
    ipAddress,
  });

  try {
    // Parse reconciliation and incoming
    const reconciliation: ReconciliationResult = JSON.parse(job.reconciliation_snapshot);
    const incoming: CanonicalTimeplan = JSON.parse(job.transformed_snapshot);

    // Load current project data for apply
    const existingTasks = await loadExistingTasks(db, projectId, companyId);
    const existingDependencies = await loadExistingDependencies(db, projectId, companyId);

    // Apply
    const applyResult = await applyReconciliation(db, {
      importId,
      projectId,
      companyId,
      userId,
      userEmail,
      ipAddress,
      reconciliation,
      incoming,
      existingTasks,
      existingDependencies,
    });

    if (!applyResult.success) {
      // Failed — transition to update_failed
      await db.prepare(`
        UPDATE timeplan_imports
        SET status = 'update_failed', failure_reason = ?, reconciliation_status = 'failed', updated_at = ?
        WHERE id = ? AND company_id = ?
      `).bind(applyResult.error, nowISO(), importId, companyId).run();

      await logAudit(db, {
        userId,
        userEmail,
        action: 'timeplan_import.reconciliation_failed' as any,
        entityType: 'timeplan_import',
        entityId: importId,
        newValue: { reason: applyResult.error, phase: 'apply' },
        ipAddress,
      });

      return { success: false, error: applyResult.error || 'Reconciliation apply failed' };
    }

    // Success — transition to update_completed
    await db.prepare(`
      UPDATE timeplan_imports
      SET status = 'update_completed',
          reconciliation_status = 'applied',
          reconciliation_applied_at = ?,
          records_created = ?,
          records_updated = ?,
          updated_at = ?
      WHERE id = ? AND company_id = ?
    `).bind(
      nowISO(),
      applyResult.data!.tasksCreated,
      applyResult.data!.tasksUpdated,
      nowISO(),
      importId, companyId
    ).run();

    // Audit: successfully applied
    await logAudit(db, {
      userId,
      userEmail,
      action: 'timeplan_import.reconciliation_applied' as any,
      entityType: 'timeplan_import',
      entityId: importId,
      newValue: {
        project_id: projectId,
        phase: 'completed',
        ...applyResult.data,
      },
      ipAddress,
    });

    return { success: true, data: applyResult.data! };
  } catch (err: any) {
    // Unexpected error — transition to update_failed
    const errorMsg = err.message || 'Unexpected error during reconciliation apply';

    await db.prepare(`
      UPDATE timeplan_imports
      SET status = 'update_failed', failure_reason = ?, reconciliation_status = 'failed', updated_at = ?
      WHERE id = ? AND company_id = ?
    `).bind(errorMsg, nowISO(), importId, companyId).run();

    await logAudit(db, {
      userId,
      userEmail,
      action: 'timeplan_import.reconciliation_failed' as any,
      entityType: 'timeplan_import',
      entityId: importId,
      newValue: { reason: errorMsg, phase: 'apply', unexpected: true },
      ipAddress,
    });

    return { success: false, error: errorMsg };
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// DATA LOADING HELPERS
// ═══════════════════════════════════════════════════════════════════════════════

/** Load all existing tasks for a project (company-scoped) */
async function loadExistingTasks(
  db: D1Database,
  projectId: string,
  companyId: string
): Promise<ExistingTaskRecord[]> {
  const result = await db.prepare(`
    SELECT id, company_id, project_id, task_name, description,
           sequence_no, sort_order, category, is_milestone,
           estimated_duration_days, planned_start, planned_finish,
           status, priority, progress_percentage,
           parent_task_id, activity_source,
           external_source, external_task_id, import_id,
           constraint_type, constraint_date,
           baseline_start, baseline_finish, baseline_duration,
           assigned_department, assigned_user_id
    FROM project_tasks
    WHERE project_id = ? AND company_id = ?
    ORDER BY sequence_no ASC
  `).bind(projectId, companyId).all<ExistingTaskRecord>();

  return result.results || [];
}

/** Load all existing dependencies for a project */
async function loadExistingDependencies(
  db: D1Database,
  projectId: string,
  companyId: string
): Promise<ExistingDependencyRecord[]> {
  const result = await db.prepare(`
    SELECT id, predecessor_task_id, successor_task_id, dependency_type, lag_days
    FROM project_task_dependencies
    WHERE project_id = ? AND company_id = ?
  `).bind(projectId, companyId).all<ExistingDependencyRecord>();

  return result.results || [];
}

/** Load all existing milestones for a project */
async function loadExistingMilestones(
  db: D1Database,
  projectId: string,
  companyId: string
): Promise<ExistingMilestoneRecord[]> {
  const result = await db.prepare(`
    SELECT id, task_id, milestone_name, planned_date, status, is_critical
    FROM project_milestones
    WHERE project_id = ? AND company_id = ?
  `).bind(projectId, companyId).all<ExistingMilestoneRecord>();

  return result.results || [];
}

/**
 * Load baseline from the PREVIOUS completed import for the same project and source.
 * The baseline is the transformed_snapshot from the most recent completed import
 * that is NOT the current import being reconciled.
 */
async function loadBaseline(
  db: D1Database,
  projectId: string,
  companyId: string,
  currentImportId: string,
  sourceFormat: ImportSourceFormat
): Promise<{ baseline: CanonicalTimeplan | null; baselineImportId: string | null }> {
  // Find the most recent completed import for this project + source that isn't the current one
  const baselineJob = await db.prepare(`
    SELECT id, transformed_snapshot
    FROM timeplan_imports
    WHERE project_id = ? AND company_id = ? AND source_format = ?
      AND id != ?
      AND status IN ('completed', 'update_completed')
      AND transformed_snapshot IS NOT NULL
    ORDER BY completed_at DESC, created_at DESC
    LIMIT 1
  `).bind(projectId, companyId, sourceFormat, currentImportId)
    .first<{ id: string; transformed_snapshot: string }>();

  if (!baselineJob || !baselineJob.transformed_snapshot) {
    return { baseline: null, baselineImportId: null };
  }

  try {
    const baseline: CanonicalTimeplan = JSON.parse(baselineJob.transformed_snapshot);
    return { baseline, baselineImportId: baselineJob.id };
  } catch {
    return { baseline: null, baselineImportId: null };
  }
}
