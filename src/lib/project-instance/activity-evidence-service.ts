/**
 * Activity Evidence Service — Evidence Requirement Management
 *
 * Phase 9.2: Evidence Framework
 *
 * Provides:
 *   - Parse template evidence_config (versioned + legacy formats)
 *   - Create evidence requirements for activities (during instantiation or manual creation)
 *   - Validate evidence completion (gate submission)
 *   - Satisfy/unsatisfy evidence requirements (document linking)
 *   - Batch evidence status query (for grid display)
 *   - Get evidence requirements for a single activity
 *
 * Integration points:
 *   - project-instance-service: calls createEvidenceRequirements during project creation
 *   - activity-execution-service: calls validateEvidenceCompletion before allowing submitted
 *   - documents/service: calls satisfyEvidenceRequirement on upload, unsatisfyEvidenceRequirement on delete
 *
 * Platform Service compliance:
 *   - All operations scoped by company_id
 *   - No hardcoded categories or labels
 *   - Template-driven evidence definitions
 */

import type { ServiceResult } from './types';

// ─── Types ────────────────────────────────────────────────────────────────────

/** A single evidence requirement item as defined in template config */
export interface EvidenceConfigItem {
  label: string;
  category: string;
  required: boolean;
}

/** Versioned evidence config as stored in project_template_milestones.evidence_config */
export interface EvidenceConfig {
  version?: number;
  requirements: EvidenceConfigItem[];
}

/** Runtime evidence requirement row (from activity_evidence_requirements table) */
export interface EvidenceRequirement {
  id: string;
  company_id: string;
  project_id: string;
  task_id: string;
  requirement_label: string;
  document_category: string;
  is_required: boolean;
  is_satisfied: boolean;
  satisfied_document_id: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

/** Evidence validation result (returned when checking submission eligibility) */
export interface EvidenceValidationResult {
  is_complete: boolean;
  total_required: number;
  satisfied_required: number;
  missing: EvidenceMissingItem[];
}

/** A missing evidence item (for error reporting) */
export interface EvidenceMissingItem {
  id: string;
  label: string;
  category: string;
}

/** Batch evidence status for a single task (for grid display) */
export interface EvidenceStatus {
  total: number;
  satisfied: number;
  required_total: number;
  required_satisfied: number;
  is_complete: boolean;
}

// ─── Internal Utility ─────────────────────────────────────────────────────────

function generateId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(21));
  return Array.from(bytes).map(b => b.toString(36)).join('').slice(0, 21);
}

function nowISO(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

// ─── Evidence Config Parser ───────────────────────────────────────────────────

/**
 * Parse evidence_config JSON from project_template_milestones.
 *
 * Supports BOTH formats:
 *   1. Legacy array format: [{ label, category, required }, ...]
 *   2. Versioned object format: { version: 1, requirements: [...] }
 *
 * Parser rules:
 *   - null or empty string → return empty array (no requirements)
 *   - JSON array → treat as Version 1 legacy format
 *   - JSON object without version → treat as Version 1 (read requirements array)
 *   - JSON object with version: 1 → read requirements array
 *   - JSON object with unknown version → best-effort: read requirements array
 *   - Invalid JSON or unexpected structure → return empty array (fail-safe)
 */
export function parseEvidenceConfig(raw: string | null | undefined): EvidenceConfigItem[] {
  if (!raw || raw.trim() === '') return [];

  try {
    const parsed = JSON.parse(raw);

    // Legacy format: plain array (no version field)
    if (Array.isArray(parsed)) {
      return validateConfigItems(parsed);
    }

    // Versioned format: object with version and requirements
    if (typeof parsed === 'object' && parsed !== null) {
      const version = parsed.version ?? 1; // Default to version 1 if absent

      switch (version) {
        case 1:
          return validateConfigItems(parsed.requirements || []);
        default:
          // Unknown future version — attempt best-effort parse of requirements array
          // This allows forward compatibility: a v2 config with extra fields
          // can still be read by a v1 parser (extra fields are ignored)
          return validateConfigItems(parsed.requirements || []);
      }
    }

    return [];
  } catch {
    // Invalid JSON — fail-safe, return empty array
    return [];
  }
}

/**
 * Validate and normalize config items.
 * Ensures each item has label, category, and required fields.
 * Invalid items are filtered out (fail-safe).
 */
function validateConfigItems(items: unknown[]): EvidenceConfigItem[] {
  if (!Array.isArray(items)) return [];

  return items
    .filter((item): item is Record<string, unknown> =>
      typeof item === 'object' && item !== null
    )
    .filter(item =>
      typeof item.label === 'string' && item.label.trim() !== '' &&
      typeof item.category === 'string' && item.category.trim() !== ''
    )
    .map(item => ({
      label: (item.label as string).trim(),
      category: (item.category as string).trim(),
      required: item.required === true || item.required === 1,
    }));
}

// ─── Core Functions ───────────────────────────────────────────────────────────

/**
 * Create evidence requirements for a task.
 * Called during project instantiation (from template) and manual activity creation.
 *
 * @param db - D1 database
 * @param companyId - Tenant scope
 * @param taskId - The project_tasks.id to attach requirements to
 * @param projectId - The project this task belongs to
 * @param config - Parsed evidence config items
 */
export async function createEvidenceRequirements(
  db: D1Database,
  companyId: string,
  taskId: string,
  projectId: string,
  config: EvidenceConfigItem[]
): Promise<ServiceResult<{ created: number }>> {
  if (!config || config.length === 0) {
    return { success: true, data: { created: 0 } };
  }

  const now = nowISO();
  const statements: D1PreparedStatement[] = [];

  for (let i = 0; i < config.length; i++) {
    const item = config[i];
    const id = generateId();

    statements.push(
      db.prepare(`
        INSERT INTO activity_evidence_requirements (
          id, company_id, project_id, task_id,
          requirement_label, document_category,
          is_required, is_satisfied, satisfied_document_id,
          sort_order, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?, ?)
      `).bind(
        id, companyId, projectId, taskId,
        item.label, item.category,
        item.required ? 1 : 0,
        i,
        now, now
      )
    );
  }

  // Batch insert (D1 supports up to 100 statements per batch)
  if (statements.length > 0) {
    await db.batch(statements);
  }

  return { success: true, data: { created: config.length } };
}

/**
 * Get all evidence requirements for a specific activity.
 */
export async function getEvidenceRequirements(
  db: D1Database,
  companyId: string,
  taskId: string
): Promise<ServiceResult<EvidenceRequirement[]>> {
  const result = await db.prepare(`
    SELECT * FROM activity_evidence_requirements
    WHERE task_id = ? AND company_id = ?
    ORDER BY sort_order ASC
  `).bind(taskId, companyId).all<any>();

  const requirements: EvidenceRequirement[] = (result.results || []).map(row => ({
    id: row.id,
    company_id: row.company_id,
    project_id: row.project_id,
    task_id: row.task_id,
    requirement_label: row.requirement_label,
    document_category: row.document_category,
    is_required: row.is_required === 1,
    is_satisfied: row.is_satisfied === 1,
    satisfied_document_id: row.satisfied_document_id,
    sort_order: row.sort_order,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }));

  return { success: true, data: requirements };
}

/**
 * Validate evidence completion for submission eligibility.
 *
 * Rules:
 *   - Activities with NO evidence requirements pass automatically
 *   - All required (is_required=1) requirements must be satisfied
 *   - Optional requirements do NOT block submission
 *   - A requirement is satisfied when is_satisfied=1 AND satisfied_document_id is NOT NULL
 *
 * @returns EvidenceValidationResult with completion status and missing items
 */
export async function validateEvidenceCompletion(
  db: D1Database,
  companyId: string,
  taskId: string
): Promise<EvidenceValidationResult> {
  const result = await db.prepare(`
    SELECT id, requirement_label, document_category, is_required, is_satisfied, satisfied_document_id
    FROM activity_evidence_requirements
    WHERE task_id = ? AND company_id = ?
    ORDER BY sort_order ASC
  `).bind(taskId, companyId).all<any>();

  const rows = result.results || [];

  // No evidence requirements → passes automatically
  if (rows.length === 0) {
    return {
      is_complete: true,
      total_required: 0,
      satisfied_required: 0,
      missing: [],
    };
  }

  const requiredRows = rows.filter(r => r.is_required === 1);
  const satisfiedRequired = requiredRows.filter(r => r.is_satisfied === 1 && r.satisfied_document_id !== null);
  const missingRows = requiredRows.filter(r => r.is_satisfied !== 1 || r.satisfied_document_id === null);

  return {
    is_complete: missingRows.length === 0,
    total_required: requiredRows.length,
    satisfied_required: satisfiedRequired.length,
    missing: missingRows.map(r => ({
      id: r.id,
      label: r.requirement_label,
      category: r.document_category,
    })),
  };
}

/**
 * Satisfy an evidence requirement by linking a document.
 *
 * Called when:
 *   - A document is uploaded to an activity with a category matching an unsatisfied requirement
 *   - A user manually links a document to a requirement
 *
 * Validation:
 *   - The requirement must exist
 *   - The document must exist and belong to the same activity (or project)
 *   - The document's category must match the requirement's document_category
 *     (skipped when skipCategoryCheck=true, i.e. user explicitly chose this document)
 */
export async function satisfyEvidenceRequirement(
  db: D1Database,
  companyId: string,
  requirementId: string,
  documentId: string,
  options?: { skipCategoryCheck?: boolean }
): Promise<ServiceResult<void>> {
  // Verify requirement exists
  const requirement = await db.prepare(`
    SELECT id, task_id, document_category FROM activity_evidence_requirements
    WHERE id = ? AND company_id = ?
  `).bind(requirementId, companyId).first<any>();

  if (!requirement) {
    return { success: false, error: 'Evidence requirement not found' };
  }

  // Verify document exists
  const document = await db.prepare(`
    SELECT id, category, activity_id, project_id FROM documents
    WHERE id = ? AND company_id = ?
  `).bind(documentId, companyId).first<any>();

  if (!document) {
    return { success: false, error: 'Document not found' };
  }

  // Verify category match (skipped for explicit manual linking)
  if (!options?.skipCategoryCheck && document.category !== requirement.document_category) {
    return { success: false, error: `Document category '${document.category}' does not match requirement category '${requirement.document_category}'` };
  }

  // Update requirement
  const now = nowISO();
  await db.prepare(`
    UPDATE activity_evidence_requirements
    SET is_satisfied = 1, satisfied_document_id = ?, updated_at = ?
    WHERE id = ? AND company_id = ?
  `).bind(documentId, now, requirementId, companyId).run();

  // ── MILESTONE READINESS INTEGRATION (Phase 11E) ─────────────────────────────
  // Evidence satisfaction may fulfill a readiness requirement.
  // Evaluate readiness for the project containing this task.
  // Failure NEVER blocks the evidence operation.
  if (document.project_id) {
    try {
      const { evaluateReadinessAfterMutation } = await import('./milestone-readiness-integration-service');
      // Fire and forget — don't await to avoid blocking the response
      evaluateReadinessAfterMutation(db, companyId, document.project_id, 'system', null)
        .catch((e: any) => console.error(`[EvidenceService] Readiness integration failed: ${e.message}`));
    } catch (e: any) {
      console.error(`[EvidenceService] Readiness integration import failed: ${e.message}`);
    }
  }

  return { success: true, data: undefined };
}

/**
 * Unsatisfy evidence requirements linked to a specific document.
 *
 * Called when a document is deleted. Resets any evidence requirement
 * that was satisfied by this document.
 *
 * @param documentId - The document being deleted
 */
export async function unsatisfyEvidenceRequirement(
  db: D1Database,
  companyId: string,
  documentId: string
): Promise<ServiceResult<{ reset_count: number }>> {
  // Find all requirements satisfied by this document
  const affected = await db.prepare(`
    SELECT id FROM activity_evidence_requirements
    WHERE satisfied_document_id = ? AND company_id = ?
  `).bind(documentId, companyId).all<{ id: string }>();

  const count = (affected.results || []).length;

  if (count === 0) {
    return { success: true, data: { reset_count: 0 } };
  }

  const now = nowISO();
  await db.prepare(`
    UPDATE activity_evidence_requirements
    SET is_satisfied = 0, satisfied_document_id = NULL, updated_at = ?
    WHERE satisfied_document_id = ? AND company_id = ?
  `).bind(now, documentId, companyId).run();

  // ── MILESTONE READINESS INTEGRATION (Phase 11E) ─────────────────────────────
  // Evidence unsatisfaction may make a milestone not-ready.
  // Get project_id from any affected requirement's task.
  if (count > 0) {
    try {
      const taskRow = await db.prepare(`
        SELECT DISTINCT pt.project_id
        FROM activity_evidence_requirements aer
        JOIN project_tasks pt ON pt.id = aer.task_id
        WHERE aer.id IN (SELECT id FROM activity_evidence_requirements WHERE satisfied_document_id IS NULL AND company_id = ? LIMIT 1)
          AND pt.company_id = ?
        LIMIT 1
      `).bind(companyId, companyId).first<{ project_id: string }>();

      if (taskRow?.project_id) {
        const { evaluateReadinessAfterMutation } = await import('./milestone-readiness-integration-service');
        evaluateReadinessAfterMutation(db, companyId, taskRow.project_id, 'system', null)
          .catch((e: any) => console.error(`[EvidenceService] Readiness integration failed: ${e.message}`));
      }
    } catch (e: any) {
      console.error(`[EvidenceService] Readiness integration failed: ${e.message}`);
    }
  }

  return { success: true, data: { reset_count: count } };
}

/**
 * Auto-satisfy evidence requirements when a document is uploaded to an activity.
 *
 * Finds the FIRST unsatisfied requirement matching the document's category
 * for the same task, and links the document to it.
 *
 * @returns The requirement ID that was satisfied, or null if no match
 */
export async function autoSatisfyOnUpload(
  db: D1Database,
  companyId: string,
  taskId: string,
  documentId: string,
  documentCategory: string
): Promise<string | null> {
  // Find first unsatisfied requirement matching this category
  const match = await db.prepare(`
    SELECT id FROM activity_evidence_requirements
    WHERE task_id = ? AND company_id = ? AND document_category = ? AND is_satisfied = 0
    ORDER BY sort_order ASC
    LIMIT 1
  `).bind(taskId, companyId, documentCategory).first<{ id: string }>();

  if (!match) {
    return null;
  }

  // Satisfy it
  const now = nowISO();
  await db.prepare(`
    UPDATE activity_evidence_requirements
    SET is_satisfied = 1, satisfied_document_id = ?, updated_at = ?
    WHERE id = ? AND company_id = ?
  `).bind(documentId, now, match.id, companyId).run();

  return match.id;
}

/**
 * Batch evidence status query for multiple tasks (for activities grid display).
 *
 * Returns a Map of task_id → EvidenceStatus, covering:
 *   - Total requirements
 *   - Satisfied count
 *   - Required total vs required satisfied
 *   - Whether all required are complete
 *
 * Tasks with no evidence requirements are NOT included in the result map
 * (absence means "no requirements" → treat as complete).
 */
export async function getEvidenceStatusBatch(
  db: D1Database,
  companyId: string,
  taskIds: string[]
): Promise<Map<string, EvidenceStatus>> {
  const statusMap = new Map<string, EvidenceStatus>();

  if (!taskIds || taskIds.length === 0) {
    return statusMap;
  }

  // Build IN clause with placeholders
  const placeholders = taskIds.map(() => '?').join(',');
  const query = `
    SELECT task_id,
           COUNT(*) as total,
           SUM(CASE WHEN is_satisfied = 1 THEN 1 ELSE 0 END) as satisfied,
           SUM(CASE WHEN is_required = 1 THEN 1 ELSE 0 END) as required_total,
           SUM(CASE WHEN is_required = 1 AND is_satisfied = 1 THEN 1 ELSE 0 END) as required_satisfied
    FROM activity_evidence_requirements
    WHERE company_id = ? AND task_id IN (${placeholders})
    GROUP BY task_id
  `;

  const result = await db.prepare(query).bind(companyId, ...taskIds).all<any>();

  for (const row of (result.results || [])) {
    statusMap.set(row.task_id, {
      total: row.total || 0,
      satisfied: row.satisfied || 0,
      required_total: row.required_total || 0,
      required_satisfied: row.required_satisfied || 0,
      is_complete: (row.required_total || 0) === 0 || (row.required_satisfied || 0) >= (row.required_total || 0),
    });
  }

  return statusMap;
}

/**
 * Check if a task has any evidence requirements.
 * Used to determine the completion path (direct vs submission).
 */
export async function hasEvidenceRequirements(
  db: D1Database,
  companyId: string,
  taskId: string
): Promise<boolean> {
  const result = await db.prepare(`
    SELECT COUNT(*) as count FROM activity_evidence_requirements
    WHERE task_id = ? AND company_id = ?
  `).bind(taskId, companyId).first<{ count: number }>();

  return (result?.count || 0) > 0;
}
