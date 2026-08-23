/**
 * TPI-2: Import Job Service
 *
 * Core service managing the lifecycle of timeplan imports.
 * Uses the existing `timeplan_imports` table as persistence.
 *
 * Responsibilities:
 *   - CRUD operations for import jobs
 *   - State machine enforcement (valid transitions only)
 *   - Company isolation on all queries
 *   - Import number generation (sequential per project)
 *   - Canonical snapshot persistence
 *   - Audit trail integration
 *
 * State Machine:
 *   uploaded → analyzing → mapping_required → validating → ready → importing → completed
 *                       → validating (skip mapping for MPP/XML)
 *   analyzing → failed
 *   validating → failed
 *   importing → failed
 *   Any non-terminal state → failed (via cancel)
 *
 * Does NOT handle:
 *   - File upload to R2 (caller responsibility)
 *   - Format detection (separate service)
 *   - Parsing / validation / execution (separate services)
 */

import type { ServiceResult } from '../project/types';
import type {
  ImportJobStatus,
  ImportSourceFormat,
  CanonicalTimeplan,
} from './types';
import { VALID_IMPORT_STATUSES } from './types';

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

/** Database row shape for timeplan_imports */
export interface ImportJobRecord {
  id: string;
  company_id: string;
  project_id: string;
  import_number: number;
  status: ImportJobStatus;
  source_format: ImportSourceFormat;
  original_file_name: string;
  original_file_size: number;
  storage_key: string;
  profile_id: string | null;
  uploaded_by: string;
  uploaded_at: string;
  records_detected: number;
  tasks_detected: number;
  milestones_detected: number;
  dependencies_detected: number;
  records_created: number;
  records_updated: number;
  records_skipped: number;
  warning_count: number;
  error_count: number;
  completed_at: string | null;
  failure_reason: string | null;
  canonical_snapshot: string | null;
  mapping_state: string | null;
  validation_result: string | null;
  transformed_snapshot: string | null;
  created_at: string;
  updated_at: string;
}

/** Input for creating a new import job */
export interface CreateImportJobInput {
  project_id: string;
  source_format: ImportSourceFormat;
  original_file_name: string;
  original_file_size: number;
  storage_key: string;
  profile_id?: string;
  uploaded_by: string;
}

/** Input for updating analysis results */
export interface UpdateAnalysisResultsInput {
  records_detected: number;
  tasks_detected: number;
  milestones_detected: number;
  dependencies_detected: number;
}

/** Input for updating import execution results */
export interface UpdateImportResultsInput {
  records_created: number;
  records_updated: number;
  records_skipped: number;
  warning_count: number;
  error_count: number;
}

/** Options for listing import jobs */
export interface ListImportJobsOptions {
  project_id: string;
  status?: ImportJobStatus;
  page?: number;
  per_page?: number;
}

// ═══════════════════════════════════════════════════════════════════════════════
// STATE MACHINE — Valid Transitions
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Defines all valid state transitions.
 * Key = current state, Value = array of states that can be transitioned TO.
 *
 * TPI-5 Extended Flow:
 *   uploaded → analyzing → mapping_required → transforming → validating → preview_ready → ready → importing → completed
 *   analyzing → transforming (skip mapping for MPP/XML)
 *   mapping_required → transforming (after user mapping)
 *   validating → failed (validation errors block)
 *   Any non-terminal state → failed (via cancel)
 */
const VALID_TRANSITIONS: Record<ImportJobStatus, ImportJobStatus[]> = {
  uploaded: ['analyzing', 'failed'],
  analyzing: ['mapping_required', 'transforming', 'validating', 'failed'],
  mapping_required: ['transforming', 'validating', 'failed'],
  transforming: ['validating', 'failed'],
  validating: ['preview_ready', 'ready', 'failed'],
  preview_ready: ['ready', 'failed'],
  ready: ['importing', 'failed'],
  importing: ['completed', 'failed'],
  completed: ['reconciling'],  // TPI-7: completed imports can enter reconciliation
  failed: [],     // terminal
  rolled_back: [], // terminal
  // TPI-7: Reconciliation states
  reconciling: ['reconciliation_ready', 'failed'],
  reconciliation_ready: ['reconciliation_confirmed', 'reconciling', 'failed'],
  reconciliation_confirmed: ['updating', 'failed'],
  updating: ['update_completed', 'update_failed'],
  update_completed: ['reconciling'],  // Allow re-reconciliation
  update_failed: ['reconciling', 'failed'],  // Allow retry
};

/** Terminal states — no further transitions allowed */
const TERMINAL_STATES: ImportJobStatus[] = ['failed', 'rolled_back'];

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

// ═══════════════════════════════════════════════════════════════════════════════
// SERVICE FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Create a new import job.
 *
 * - Generates a unique ID
 * - Assigns the next import_number for this project
 * - Sets initial status to 'uploaded'
 * - Enforces company isolation
 */
export async function createImportJob(
  db: D1Database,
  companyId: string,
  input: CreateImportJobInput
): Promise<ServiceResult<ImportJobRecord>> {
  // Verify project belongs to company
  const project = await db.prepare(
    `SELECT id FROM projects WHERE id = ? AND company_id = ?`
  ).bind(input.project_id, companyId).first<{ id: string }>();

  if (!project) {
    return { success: false, error: 'Project not found or access denied' };
  }

  // Get next import number for this project
  const maxNumber = await db.prepare(
    `SELECT COALESCE(MAX(import_number), 0) as max_num FROM timeplan_imports WHERE project_id = ?`
  ).bind(input.project_id).first<{ max_num: number }>();

  const importNumber = (maxNumber?.max_num ?? 0) + 1;

  const id = generateId();
  const now = nowISO();

  const record: ImportJobRecord = {
    id,
    company_id: companyId,
    project_id: input.project_id,
    import_number: importNumber,
    status: 'uploaded',
    source_format: input.source_format,
    original_file_name: input.original_file_name,
    original_file_size: input.original_file_size,
    storage_key: input.storage_key,
    profile_id: input.profile_id || null,
    uploaded_by: input.uploaded_by,
    uploaded_at: now,
    records_detected: 0,
    tasks_detected: 0,
    milestones_detected: 0,
    dependencies_detected: 0,
    records_created: 0,
    records_updated: 0,
    records_skipped: 0,
    warning_count: 0,
    error_count: 0,
    completed_at: null,
    failure_reason: null,
    canonical_snapshot: null,
    mapping_state: null,
    validation_result: null,
    transformed_snapshot: null,
    created_at: now,
    updated_at: now,
  };

  await db.prepare(`
    INSERT INTO timeplan_imports (
      id, company_id, project_id, import_number, status, source_format,
      original_file_name, original_file_size, storage_key, profile_id,
      uploaded_by, uploaded_at, records_detected, tasks_detected,
      milestones_detected, dependencies_detected, records_created,
      records_updated, records_skipped, warning_count, error_count,
      completed_at, failure_reason, canonical_snapshot, mapping_state,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    record.id, record.company_id, record.project_id, record.import_number,
    record.status, record.source_format, record.original_file_name,
    record.original_file_size, record.storage_key, record.profile_id,
    record.uploaded_by, record.uploaded_at, record.records_detected,
    record.tasks_detected, record.milestones_detected, record.dependencies_detected,
    record.records_created, record.records_updated, record.records_skipped,
    record.warning_count, record.error_count, record.completed_at,
    record.failure_reason, record.canonical_snapshot, record.mapping_state,
    record.created_at, record.updated_at
  ).run();

  return { success: true, data: record };
}

/**
 * Get an import job by ID (company-scoped).
 */
export async function getImportJob(
  db: D1Database,
  companyId: string,
  importId: string
): Promise<ServiceResult<ImportJobRecord>> {
  const record = await db.prepare(
    `SELECT * FROM timeplan_imports WHERE id = ? AND company_id = ?`
  ).bind(importId, companyId).first<ImportJobRecord>();

  if (!record) {
    return { success: false, error: 'Import job not found' };
  }

  return { success: true, data: record };
}

/**
 * List import jobs for a project (company-scoped, paginated).
 */
export async function listImportJobs(
  db: D1Database,
  companyId: string,
  options: ListImportJobsOptions
): Promise<ServiceResult<{ items: ImportJobRecord[]; total: number }>> {
  const { project_id, status, page = 1, per_page = 20 } = options;
  const offset = (page - 1) * per_page;

  let countQuery = `SELECT COUNT(*) as total FROM timeplan_imports WHERE company_id = ? AND project_id = ?`;
  let listQuery = `SELECT * FROM timeplan_imports WHERE company_id = ? AND project_id = ?`;
  const params: any[] = [companyId, project_id];

  if (status) {
    countQuery += ` AND status = ?`;
    listQuery += ` AND status = ?`;
    params.push(status);
  }

  listQuery += ` ORDER BY import_number DESC LIMIT ? OFFSET ?`;

  const countResult = await db.prepare(countQuery).bind(...params).first<{ total: number }>();
  const total = countResult?.total ?? 0;

  const listResult = await db.prepare(listQuery).bind(...params, per_page, offset).all<ImportJobRecord>();
  const items = listResult.results || [];

  return { success: true, data: { items, total } };
}

/**
 * Transition an import job to a new state.
 *
 * Enforces the state machine: only valid transitions are allowed.
 * Uses optimistic concurrency: the UPDATE includes WHERE status = ?
 * to prevent race conditions where two requests transition simultaneously.
 *
 * Returns error if:
 *   - Import job not found
 *   - Transition is not valid from current state
 *   - Import is in a terminal state
 *   - Concurrent modification detected (0 rows updated)
 */
export async function transitionImportStatus(
  db: D1Database,
  companyId: string,
  importId: string,
  newStatus: ImportJobStatus,
  failureReason?: string
): Promise<ServiceResult<ImportJobRecord>> {
  const current = await db.prepare(
    `SELECT * FROM timeplan_imports WHERE id = ? AND company_id = ?`
  ).bind(importId, companyId).first<ImportJobRecord>();

  if (!current) {
    return { success: false, error: 'Import job not found' };
  }

  // Check if transition is valid
  const currentStatus = current.status as ImportJobStatus;
  const allowedTransitions = VALID_TRANSITIONS[currentStatus];
  if (!allowedTransitions || !allowedTransitions.includes(newStatus)) {
    return {
      success: false,
      error: `Invalid state transition: ${current.status} → ${newStatus}. Allowed: [${allowedTransitions?.join(', ') || 'none'}]`,
    };
  }

  const now = nowISO();
  const completedAt = (newStatus === 'completed' || newStatus === 'failed' || newStatus === 'rolled_back') ? now : null;

  // Optimistic concurrency: WHERE status = ? ensures no race condition.
  // If another request already transitioned the status, this UPDATE affects 0 rows.
  const result = await db.prepare(`
    UPDATE timeplan_imports
    SET status = ?, failure_reason = ?, completed_at = COALESCE(?, completed_at), updated_at = ?
    WHERE id = ? AND company_id = ? AND status = ?
  `).bind(
    newStatus,
    newStatus === 'failed' ? (failureReason || null) : current.failure_reason,
    completedAt,
    now,
    importId,
    companyId,
    currentStatus  // Optimistic concurrency guard
  ).run();

  // Check if the update actually modified a row
  if (!result.meta?.changes || result.meta.changes === 0) {
    return {
      success: false,
      error: `Concurrent modification detected: import ${importId} status was changed by another request. Expected status "${currentStatus}" but it was already modified.`,
    };
  }

  // Return updated record
  const updated = await db.prepare(
    `SELECT * FROM timeplan_imports WHERE id = ? AND company_id = ?`
  ).bind(importId, companyId).first<ImportJobRecord>();

  return { success: true, data: updated! };
}

/**
 * Update analysis results (records/tasks/milestones/dependencies detected).
 * Typically called after format adapter parsing.
 */
export async function updateAnalysisResults(
  db: D1Database,
  companyId: string,
  importId: string,
  results: UpdateAnalysisResultsInput
): Promise<ServiceResult<void>> {
  const existing = await db.prepare(
    `SELECT id FROM timeplan_imports WHERE id = ? AND company_id = ?`
  ).bind(importId, companyId).first();

  if (!existing) {
    return { success: false, error: 'Import job not found' };
  }

  await db.prepare(`
    UPDATE timeplan_imports
    SET records_detected = ?, tasks_detected = ?, milestones_detected = ?,
        dependencies_detected = ?, updated_at = ?
    WHERE id = ? AND company_id = ?
  `).bind(
    results.records_detected, results.tasks_detected,
    results.milestones_detected, results.dependencies_detected,
    nowISO(), importId, companyId
  ).run();

  return { success: true };
}

/**
 * Update import execution results.
 * Called after the import execution service finishes.
 */
export async function updateImportResults(
  db: D1Database,
  companyId: string,
  importId: string,
  results: UpdateImportResultsInput
): Promise<ServiceResult<void>> {
  const existing = await db.prepare(
    `SELECT id FROM timeplan_imports WHERE id = ? AND company_id = ?`
  ).bind(importId, companyId).first();

  if (!existing) {
    return { success: false, error: 'Import job not found' };
  }

  await db.prepare(`
    UPDATE timeplan_imports
    SET records_created = ?, records_updated = ?, records_skipped = ?,
        warning_count = ?, error_count = ?, updated_at = ?
    WHERE id = ? AND company_id = ?
  `).bind(
    results.records_created, results.records_updated, results.records_skipped,
    results.warning_count, results.error_count,
    nowISO(), importId, companyId
  ).run();

  return { success: true };
}

/**
 * Store the canonical snapshot (serialized JSON) on the import job.
 * Used to regenerate previews without re-parsing the source file.
 */
export async function storeCanonicalSnapshot(
  db: D1Database,
  companyId: string,
  importId: string,
  canonical: CanonicalTimeplan
): Promise<ServiceResult<void>> {
  const existing = await db.prepare(
    `SELECT id FROM timeplan_imports WHERE id = ? AND company_id = ?`
  ).bind(importId, companyId).first();

  if (!existing) {
    return { success: false, error: 'Import job not found' };
  }

  const snapshot = JSON.stringify(canonical);

  await db.prepare(`
    UPDATE timeplan_imports SET canonical_snapshot = ?, updated_at = ? WHERE id = ? AND company_id = ?
  `).bind(snapshot, nowISO(), importId, companyId).run();

  return { success: true };
}

/**
 * Store the mapping state (for Excel column mapping persistence).
 */
export async function storeMappingState(
  db: D1Database,
  companyId: string,
  importId: string,
  mappingState: Record<string, unknown>
): Promise<ServiceResult<void>> {
  const existing = await db.prepare(
    `SELECT id FROM timeplan_imports WHERE id = ? AND company_id = ?`
  ).bind(importId, companyId).first();

  if (!existing) {
    return { success: false, error: 'Import job not found' };
  }

  await db.prepare(`
    UPDATE timeplan_imports SET mapping_state = ?, updated_at = ? WHERE id = ? AND company_id = ?
  `).bind(JSON.stringify(mappingState), nowISO(), importId, companyId).run();

  return { success: true };
}

/**
 * TPI-5: Store the validation result (serialized JSON) on the import job.
 * Used to retrieve validation status without re-running validation.
 */
export async function storeValidationResult(
  db: D1Database,
  companyId: string,
  importId: string,
  validationResult: Record<string, unknown>
): Promise<ServiceResult<void>> {
  const existing = await db.prepare(
    `SELECT id FROM timeplan_imports WHERE id = ? AND company_id = ?`
  ).bind(importId, companyId).first();

  if (!existing) {
    return { success: false, error: 'Import job not found' };
  }

  await db.prepare(`
    UPDATE timeplan_imports SET validation_result = ?, updated_at = ? WHERE id = ? AND company_id = ?
  `).bind(JSON.stringify(validationResult), nowISO(), importId, companyId).run();

  return { success: true };
}

/**
 * TPI-5: Store the transformed canonical snapshot (serialized JSON).
 * This is the normalized representation that both preview and execution use.
 */
export async function storeTransformedSnapshot(
  db: D1Database,
  companyId: string,
  importId: string,
  transformedCanonical: CanonicalTimeplan
): Promise<ServiceResult<void>> {
  const existing = await db.prepare(
    `SELECT id FROM timeplan_imports WHERE id = ? AND company_id = ?`
  ).bind(importId, companyId).first();

  if (!existing) {
    return { success: false, error: 'Import job not found' };
  }

  await db.prepare(`
    UPDATE timeplan_imports SET transformed_snapshot = ?, updated_at = ? WHERE id = ? AND company_id = ?
  `).bind(JSON.stringify(transformedCanonical), nowISO(), importId, companyId).run();

  return { success: true };
}

/**
 * Cancel an import job (transition to 'failed' from any non-terminal state).
 */
export async function cancelImportJob(
  db: D1Database,
  companyId: string,
  importId: string,
  reason: string = 'Cancelled by user'
): Promise<ServiceResult<ImportJobRecord>> {
  const current = await db.prepare(
    `SELECT * FROM timeplan_imports WHERE id = ? AND company_id = ?`
  ).bind(importId, companyId).first<ImportJobRecord>();

  if (!current) {
    return { success: false, error: 'Import job not found' };
  }

  if (TERMINAL_STATES.includes(current.status)) {
    return { success: false, error: `Cannot cancel import in terminal state: ${current.status}` };
  }

  return transitionImportStatus(db, companyId, importId, 'failed', reason);
}

/**
 * Delete an import job record (only if in terminal state).
 * Does NOT delete the R2 file — caller responsibility.
 */
export async function deleteImportJob(
  db: D1Database,
  companyId: string,
  importId: string
): Promise<ServiceResult<void>> {
  const current = await db.prepare(
    `SELECT status FROM timeplan_imports WHERE id = ? AND company_id = ?`
  ).bind(importId, companyId).first<{ status: ImportJobStatus }>();

  if (!current) {
    return { success: false, error: 'Import job not found' };
  }

  if (!TERMINAL_STATES.includes(current.status)) {
    return { success: false, error: `Cannot delete import in non-terminal state: ${current.status}` };
  }

  await db.prepare(
    `DELETE FROM timeplan_imports WHERE id = ? AND company_id = ?`
  ).bind(importId, companyId).run();

  return { success: true };
}

// ═══════════════════════════════════════════════════════════════════════════════
// QUERY HELPERS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Check if a transition is valid.
 * Exposed for testing and for services that need to validate before attempting.
 */
export function isValidTransition(from: ImportJobStatus, to: ImportJobStatus): boolean {
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}

/**
 * Get allowed transitions from a given state.
 */
export function getAllowedTransitions(status: ImportJobStatus): ImportJobStatus[] {
  return VALID_TRANSITIONS[status] || [];
}

/**
 * Check if a status is terminal (no further transitions).
 */
export function isTerminalState(status: ImportJobStatus): boolean {
  return TERMINAL_STATES.includes(status);
}
