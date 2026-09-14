/**
 * Project Template Versioning Engine — Service Layer
 *
 * Phase 2.4: Immutable versioning for project templates.
 * Handles version creation, publishing, archiving, deprecation,
 * history tracking, version comparison, duplication, and restoration.
 *
 * Architectural Principles:
 *   - Editing a published template NEVER modifies that version
 *   - Creating a new version creates a completely new immutable record
 *   - Projects always reference Template ID + Version Number (freeze-on-create)
 *   - Only ONE published version per template family
 *   - Version numbers increase sequentially within a family
 *   - Deleting published versions is prohibited
 *   - Every version action is fully audited
 *
 * All operations are company-scoped. No cross-company data access.
 * Reuses existing Audit Engine for change tracking.
 * Reuses existing Permission Engine (admin-only access enforced at API layer).
 *
 * Pattern: Follows the same service approach as template-engine.ts (Phase 2.1).
 */

import type {
  ProjectTemplateVersioned,
  CreateVersionInput,
  PublishVersionInput,
  ArchiveVersionInput,
  DeprecateVersionInput,
  RestoreVersionInput,
  VersionHistoryEntry,
  VersionComparison,
  VersionComparisonSide,
  VersionComparisonMilestone,
  VersionDifference,
  VersionStatusCounts,
  VersionStatus,
  VersioningAuditAction,
  ServiceResult,
  ValidationError,
} from './types';
import { VALID_VERSION_TRANSITIONS, PROJECT_TEMPLATE_LIMITS } from './types';
import { logAudit } from '../audit';

// ─── Audit Helper ─────────────────────────────────────────────────────────────

/**
 * Log an audit event for versioning operations.
 */
async function auditVersionAction(
  db: D1Database,
  action: VersioningAuditAction,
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
    action: action as any,
    entityType: 'project_template_version',
    entityId: templateId,
    oldValue,
    newValue,
    ipAddress,
  });
}

// ─── Internal Helpers ─────────────────────────────────────────────────────────

/**
 * Get a versioned template by ID, company-scoped.
 */
async function getVersionedTemplate(
  db: D1Database,
  companyId: string,
  templateId: string,
): Promise<ProjectTemplateVersioned | null> {
  const row = await db.prepare(
    `SELECT * FROM project_templates WHERE id = ? AND company_id = ?`
  ).bind(templateId, companyId).first<ProjectTemplateVersioned>();
  return row || null;
}

/**
 * Get the next version number for a template family.
 */
async function getNextVersionNumber(
  db: D1Database,
  parentTemplateId: string,
): Promise<number> {
  const row = await db.prepare(
    `SELECT MAX(version_number) as max_ver FROM project_templates WHERE parent_template_id = ?`
  ).bind(parentTemplateId).first<{ max_ver: number | null }>();
  return (row?.max_ver || 0) + 1;
}

/**
 * Check if a template family already has a published version.
 */
async function hasPublishedVersion(
  db: D1Database,
  parentTemplateId: string,
  excludeId?: string,
): Promise<boolean> {
  const query = excludeId
    ? `SELECT id FROM project_templates WHERE parent_template_id = ? AND version_status = 'published' AND id != ?`
    : `SELECT id FROM project_templates WHERE parent_template_id = ? AND version_status = 'published'`;
  const params = excludeId ? [parentTemplateId, excludeId] : [parentTemplateId];
  const row = await db.prepare(query).bind(...params).first();
  return !!row;
}

/**
 * Validate a version status transition.
 */
function isValidTransition(from: VersionStatus, to: VersionStatus): boolean {
  return VALID_VERSION_TRANSITIONS[from]?.includes(to) ?? false;
}

/**
 * Get milestones for a template (for comparison/duplication).
 */
async function getTemplateMilestones(
  db: D1Database,
  templateId: string,
): Promise<VersionComparisonMilestone[]> {
  const { results } = await db.prepare(
    `SELECT milestone_code, milestone_name, sequence_no, category, is_required, estimated_duration_days
     FROM project_template_milestones
     WHERE project_template_id = ? AND is_active = 1
     ORDER BY sort_order ASC`
  ).bind(templateId).all<VersionComparisonMilestone>();
  return results || [];
}

// ─── Create New Version ───────────────────────────────────────────────────────

/**
 * Create a new draft version from an existing template.
 * Copies the template metadata and all active milestones into a new record.
 * The new version starts in 'draft' status.
 *
 * @param db - D1 Database instance
 * @param companyId - Company scope
 * @param input - Source template ID and optional version notes
 * @param userId - User performing the action
 * @param userEmail - User email for audit
 * @param ipAddress - Client IP for audit
 */
export async function createNewVersion(
  db: D1Database,
  companyId: string,
  input: CreateVersionInput,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<ProjectTemplateVersioned>> {
  // Validate input
  if (!input.source_template_id || !input.source_template_id.trim()) {
    return { success: false, error: 'Validation failed.', errors: [{ field: 'source_template_id', message: 'Source template is required.', code: 'required' }] };
  }

  if (input.version_notes && input.version_notes.length > PROJECT_TEMPLATE_LIMITS.VERSION_NOTES_MAX) {
    return { success: false, error: 'Validation failed.', errors: [{ field: 'version_notes', message: `Version notes must be at most ${PROJECT_TEMPLATE_LIMITS.VERSION_NOTES_MAX} characters.`, code: 'max_length' }] };
  }

  // Get source template
  const source = await getVersionedTemplate(db, companyId, input.source_template_id);
  if (!source) {
    return { success: false, error: 'Source template not found.' };
  }

  // Determine parent template ID (use source's parent, or source itself if it IS the parent)
  const parentTemplateId = source.parent_template_id || source.id;

  // Get next version number
  const nextVersion = await getNextVersionNumber(db, parentTemplateId);

  // Create new version record
  const newId = crypto.randomUUID();
  const versionNotes = input.version_notes?.trim() || null;

  await db.prepare(
    `INSERT INTO project_templates (
      id, company_id, template_code, template_name, description,
      industry_id, product_type_id, default_project_duration_days,
      is_default, is_active, created_by, updated_by,
      version_number, version_status, parent_template_id,
      previous_version_id, published_at, published_by, version_notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?, ?, ?, 'draft', ?, ?, NULL, NULL, ?)`
  ).bind(
    newId,
    companyId,
    source.template_code,
    source.template_name,
    source.description || null,
    source.industry_id || null,
    source.product_type_id || null,
    source.default_project_duration_days ?? null,
    userId,
    userId,
    nextVersion,
    parentTemplateId,
    source.id,
    versionNotes,
  ).run();

  // Copy milestones from source template
  const { results: milestones } = await db.prepare(
    `SELECT * FROM project_template_milestones WHERE project_template_id = ? AND is_active = 1 ORDER BY sort_order ASC`
  ).bind(source.id).all<any>();

  if (milestones && milestones.length > 0) {
    // Map old milestone id → new milestone id so we can carry forward any
    // attached activity formats (Activity Format / Sample feature) to the new
    // version. This preserves template-version freeze semantics: the new version
    // gets its own format mappings referencing the SAME underlying documents.
    const milestoneIdMap = new Map<string, string>();
    for (const m of milestones) {
      const milestoneId = crypto.randomUUID();
      milestoneIdMap.set(m.id, milestoneId);
      await db.prepare(
        `INSERT INTO project_template_milestones (
          id, company_id, project_template_id, sequence_no, milestone_code,
          milestone_name, description, category, is_required,
          estimated_duration_days, sort_order, is_active, created_by, updated_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
      ).bind(
        milestoneId,
        companyId,
        newId,
        m.sequence_no,
        m.milestone_code,
        m.milestone_name,
        m.description || null,
        m.category || null,
        m.is_required,
        m.estimated_duration_days ?? null,
        m.sort_order,
        userId,
        userId,
      ).run();
    }

    // Carry forward attached activity format mappings to the new version.
    try {
      const { carryForwardTemplateFormats } = await import('../project-instance/activity-format-service');
      await carryForwardTemplateFormats(db, companyId, newId, milestoneIdMap, userId);
    } catch (e) {
      // Non-fatal: version + milestones are already created. Format carry-forward
      // failure must not break template versioning.
      console.error('[versioning-engine] activity format carry-forward failed:', (e as any)?.message);
    }
  }

  // Fetch created record
  const created = await getVersionedTemplate(db, companyId, newId);

  // Audit
  await auditVersionAction(db, 'template_version.created', userId, userEmail, newId, { source_id: source.id, source_version: source.version_number }, created, ipAddress);

  return { success: true, data: created! };
}

// ─── Publish Version ──────────────────────────────────────────────────────────

/**
 * Publish a draft version. This makes it the active published version.
 * Any previously published version in the same family is automatically archived.
 * Only drafts can be published.
 */
export async function publishVersion(
  db: D1Database,
  companyId: string,
  input: PublishVersionInput,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<ProjectTemplateVersioned>> {
  if (!input.template_id || !input.template_id.trim()) {
    return { success: false, error: 'Validation failed.', errors: [{ field: 'template_id', message: 'Template ID is required.', code: 'required' }] };
  }

  if (input.version_notes && input.version_notes.length > PROJECT_TEMPLATE_LIMITS.VERSION_NOTES_MAX) {
    return { success: false, error: 'Validation failed.', errors: [{ field: 'version_notes', message: `Version notes must be at most ${PROJECT_TEMPLATE_LIMITS.VERSION_NOTES_MAX} characters.`, code: 'max_length' }] };
  }

  const template = await getVersionedTemplate(db, companyId, input.template_id);
  if (!template) {
    return { success: false, error: 'Template not found.' };
  }

  // Validate transition
  if (template.version_status !== 'draft') {
    return { success: false, error: `Cannot publish a template in '${template.version_status}' status. Only drafts can be published.` };
  }

  const parentTemplateId = template.parent_template_id || template.id;

  // Archive any currently published version in this family
  await db.prepare(
    `UPDATE project_templates
     SET version_status = 'archived', updated_at = datetime('now'), updated_by = ?
     WHERE parent_template_id = ? AND version_status = 'published' AND id != ?`
  ).bind(userId, parentTemplateId, template.id).run();

  // Publish this version
  const versionNotes = input.version_notes !== undefined
    ? (input.version_notes?.trim() || null)
    : template.version_notes;

  await db.prepare(
    `UPDATE project_templates
     SET version_status = 'published',
         published_at = datetime('now'),
         published_by = ?,
         version_notes = ?,
         updated_at = datetime('now'),
         updated_by = ?
     WHERE id = ? AND company_id = ?`
  ).bind(userId, versionNotes, userId, template.id, companyId).run();

  const updated = await getVersionedTemplate(db, companyId, template.id);

  // Audit
  await auditVersionAction(db, 'template_version.published', userId, userEmail, template.id, template, updated, ipAddress);

  return { success: true, data: updated! };
}

// ─── Archive Version ──────────────────────────────────────────────────────────

/**
 * Archive a published or draft version.
 * Archived versions are read-only historical records.
 */
export async function archiveVersion(
  db: D1Database,
  companyId: string,
  input: ArchiveVersionInput,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<ProjectTemplateVersioned>> {
  if (!input.template_id || !input.template_id.trim()) {
    return { success: false, error: 'Validation failed.', errors: [{ field: 'template_id', message: 'Template ID is required.', code: 'required' }] };
  }

  const template = await getVersionedTemplate(db, companyId, input.template_id);
  if (!template) {
    return { success: false, error: 'Template not found.' };
  }

  if (!isValidTransition(template.version_status as VersionStatus, 'archived')) {
    return { success: false, error: `Cannot archive a template in '${template.version_status}' status.` };
  }

  await db.prepare(
    `UPDATE project_templates
     SET version_status = 'archived', updated_at = datetime('now'), updated_by = ?
     WHERE id = ? AND company_id = ?`
  ).bind(userId, template.id, companyId).run();

  const updated = await getVersionedTemplate(db, companyId, template.id);

  // Audit
  await auditVersionAction(db, 'template_version.archived', userId, userEmail, template.id, template, updated, ipAddress);

  return { success: true, data: updated! };
}

// ─── Deprecate Version ────────────────────────────────────────────────────────

/**
 * Deprecate a published version.
 * Deprecated versions remain visible but cannot be used for new projects.
 * This is a terminal state — deprecated versions cannot be restored.
 */
export async function deprecateVersion(
  db: D1Database,
  companyId: string,
  input: DeprecateVersionInput,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<ProjectTemplateVersioned>> {
  if (!input.template_id || !input.template_id.trim()) {
    return { success: false, error: 'Validation failed.', errors: [{ field: 'template_id', message: 'Template ID is required.', code: 'required' }] };
  }

  if (input.version_notes && input.version_notes.length > PROJECT_TEMPLATE_LIMITS.VERSION_NOTES_MAX) {
    return { success: false, error: 'Validation failed.', errors: [{ field: 'version_notes', message: `Version notes must be at most ${PROJECT_TEMPLATE_LIMITS.VERSION_NOTES_MAX} characters.`, code: 'max_length' }] };
  }

  const template = await getVersionedTemplate(db, companyId, input.template_id);
  if (!template) {
    return { success: false, error: 'Template not found.' };
  }

  if (!isValidTransition(template.version_status as VersionStatus, 'deprecated')) {
    return { success: false, error: `Cannot deprecate a template in '${template.version_status}' status. Only published versions can be deprecated.` };
  }

  const versionNotes = input.version_notes !== undefined
    ? (input.version_notes?.trim() || null)
    : template.version_notes;

  await db.prepare(
    `UPDATE project_templates
     SET version_status = 'deprecated', version_notes = ?, updated_at = datetime('now'), updated_by = ?
     WHERE id = ? AND company_id = ?`
  ).bind(versionNotes, userId, template.id, companyId).run();

  const updated = await getVersionedTemplate(db, companyId, template.id);

  // Audit
  await auditVersionAction(db, 'template_version.deprecated', userId, userEmail, template.id, template, updated, ipAddress);

  return { success: true, data: updated! };
}

// ─── Restore Archived Version ─────────────────────────────────────────────────

/**
 * Restore an archived version back to draft status.
 * This allows re-editing and eventual re-publishing.
 * Deprecated versions cannot be restored.
 */
export async function restoreVersion(
  db: D1Database,
  companyId: string,
  input: RestoreVersionInput,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<ProjectTemplateVersioned>> {
  if (!input.template_id || !input.template_id.trim()) {
    return { success: false, error: 'Validation failed.', errors: [{ field: 'template_id', message: 'Template ID is required.', code: 'required' }] };
  }

  const template = await getVersionedTemplate(db, companyId, input.template_id);
  if (!template) {
    return { success: false, error: 'Template not found.' };
  }

  if (!isValidTransition(template.version_status as VersionStatus, 'draft')) {
    return { success: false, error: `Cannot restore a template in '${template.version_status}' status. Only archived versions can be restored.` };
  }

  await db.prepare(
    `UPDATE project_templates
     SET version_status = 'draft', updated_at = datetime('now'), updated_by = ?
     WHERE id = ? AND company_id = ?`
  ).bind(userId, template.id, companyId).run();

  const updated = await getVersionedTemplate(db, companyId, template.id);

  // Audit
  await auditVersionAction(db, 'template_version.restored', userId, userEmail, template.id, template, updated, ipAddress);

  return { success: true, data: updated! };
}

// ─── Get Version History ──────────────────────────────────────────────────────

/**
 * Get the complete version history for a template family.
 * Returns all versions ordered by version_number descending (newest first).
 */
export async function getVersionHistory(
  db: D1Database,
  companyId: string,
  templateId: string,
): Promise<ServiceResult<VersionHistoryEntry[]>> {
  // First, determine the parent_template_id from the given template
  const template = await getVersionedTemplate(db, companyId, templateId);
  if (!template) {
    return { success: false, error: 'Template not found.' };
  }

  const parentId = template.parent_template_id || template.id;

  const { results } = await db.prepare(
    `SELECT id, version_number, version_status, version_notes, published_at, published_by,
            created_by, created_at, updated_at, template_name, template_code, is_active
     FROM project_templates
     WHERE parent_template_id = ? AND company_id = ?
     ORDER BY version_number DESC`
  ).bind(parentId, companyId).all<VersionHistoryEntry>();

  return { success: true, data: results || [] };
}

// ─── Get Version Status Counts ────────────────────────────────────────────────

/**
 * Get counts of versions by status for a template family.
 */
export async function getVersionStatusCounts(
  db: D1Database,
  companyId: string,
  templateId: string,
): Promise<ServiceResult<VersionStatusCounts>> {
  const template = await getVersionedTemplate(db, companyId, templateId);
  if (!template) {
    return { success: false, error: 'Template not found.' };
  }

  const parentId = template.parent_template_id || template.id;

  const { results } = await db.prepare(
    `SELECT version_status, COUNT(*) as cnt
     FROM project_templates
     WHERE parent_template_id = ? AND company_id = ?
     GROUP BY version_status`
  ).bind(parentId, companyId).all<{ version_status: string; cnt: number }>();

  const counts: VersionStatusCounts = { total: 0, draft: 0, published: 0, archived: 0, deprecated: 0 };
  for (const row of (results || [])) {
    const status = row.version_status as VersionStatus;
    if (status in counts) {
      (counts as any)[status] = row.cnt;
    }
    counts.total += row.cnt;
  }

  return { success: true, data: counts };
}

// ─── Compare Versions ─────────────────────────────────────────────────────────

/**
 * Compare two versions of a template.
 * Returns structured differences between the two versions.
 */
export async function compareVersions(
  db: D1Database,
  companyId: string,
  versionAId: string,
  versionBId: string,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<VersionComparison>> {
  const versionA = await getVersionedTemplate(db, companyId, versionAId);
  if (!versionA) {
    return { success: false, error: 'Version A not found.' };
  }

  const versionB = await getVersionedTemplate(db, companyId, versionBId);
  if (!versionB) {
    return { success: false, error: 'Version B not found.' };
  }

  // Ensure both belong to the same family
  const parentA = versionA.parent_template_id || versionA.id;
  const parentB = versionB.parent_template_id || versionB.id;
  if (parentA !== parentB) {
    return { success: false, error: 'Cannot compare versions from different template families.' };
  }

  // Get milestones for both
  const milestonesA = await getTemplateMilestones(db, versionAId);
  const milestonesB = await getTemplateMilestones(db, versionBId);

  // Build comparison sides
  const sideA: VersionComparisonSide = {
    id: versionA.id,
    version_number: versionA.version_number,
    template_name: versionA.template_name,
    template_code: versionA.template_code,
    description: versionA.description,
    default_project_duration_days: versionA.default_project_duration_days,
    version_status: versionA.version_status as VersionStatus,
    version_notes: versionA.version_notes,
    created_at: versionA.created_at,
    milestones: milestonesA,
  };

  const sideB: VersionComparisonSide = {
    id: versionB.id,
    version_number: versionB.version_number,
    template_name: versionB.template_name,
    template_code: versionB.template_code,
    description: versionB.description,
    default_project_duration_days: versionB.default_project_duration_days,
    version_status: versionB.version_status as VersionStatus,
    version_notes: versionB.version_notes,
    created_at: versionB.created_at,
    milestones: milestonesB,
  };

  // Calculate differences
  const differences: VersionDifference[] = [];

  // Compare template-level fields
  if (versionA.template_name !== versionB.template_name) {
    differences.push({ field: 'template_name', type: 'changed', old_value: versionA.template_name, new_value: versionB.template_name });
  }
  if (versionA.description !== versionB.description) {
    differences.push({ field: 'description', type: 'changed', old_value: versionA.description, new_value: versionB.description });
  }
  if (versionA.default_project_duration_days !== versionB.default_project_duration_days) {
    differences.push({ field: 'default_project_duration_days', type: 'changed', old_value: versionA.default_project_duration_days, new_value: versionB.default_project_duration_days });
  }

  // Compare milestones by milestone_code
  const codesA = new Set(milestonesA.map(m => m.milestone_code));
  const codesB = new Set(milestonesB.map(m => m.milestone_code));

  // Milestones removed in B
  for (const code of Array.from(codesA)) {
    if (!codesB.has(code)) {
      const m = milestonesA.find(x => x.milestone_code === code)!;
      differences.push({ field: `milestone.${code}`, type: 'removed', old_value: m });
    }
  }

  // Milestones added in B
  for (const code of Array.from(codesB)) {
    if (!codesA.has(code)) {
      const m = milestonesB.find(x => x.milestone_code === code)!;
      differences.push({ field: `milestone.${code}`, type: 'added', new_value: m });
    }
  }

  // Milestones changed
  for (const code of Array.from(codesA)) {
    if (codesB.has(code)) {
      const mA = milestonesA.find(x => x.milestone_code === code)!;
      const mB = milestonesB.find(x => x.milestone_code === code)!;
      if (mA.milestone_name !== mB.milestone_name ||
          mA.sequence_no !== mB.sequence_no ||
          mA.category !== mB.category ||
          mA.is_required !== mB.is_required ||
          mA.estimated_duration_days !== mB.estimated_duration_days) {
        differences.push({ field: `milestone.${code}`, type: 'changed', old_value: mA, new_value: mB });
      }
    }
  }

  // Audit the comparison
  await auditVersionAction(db, 'template_version.compared', userId, userEmail, versionAId, { version_a: versionAId }, { version_b: versionBId }, ipAddress);

  return {
    success: true,
    data: { version_a: sideA, version_b: sideB, differences },
  };
}

// ─── Latest Published Version Lookup ──────────────────────────────────────────

/**
 * Get the latest published version for a template family.
 * This is the version that should be used for new project creation.
 */
export async function getLatestPublishedVersion(
  db: D1Database,
  companyId: string,
  templateId: string,
): Promise<ServiceResult<ProjectTemplateVersioned | null>> {
  // Determine parent
  const template = await getVersionedTemplate(db, companyId, templateId);
  if (!template) {
    return { success: false, error: 'Template not found.' };
  }

  const parentId = template.parent_template_id || template.id;

  const row = await db.prepare(
    `SELECT * FROM project_templates
     WHERE parent_template_id = ? AND company_id = ? AND version_status = 'published'
     ORDER BY version_number DESC LIMIT 1`
  ).bind(parentId, companyId).first<ProjectTemplateVersioned>();

  return { success: true, data: row || null };
}

// ─── Duplicate Version ────────────────────────────────────────────────────────

/**
 * Duplicate a version — alias for createNewVersion.
 * Creates a new draft version copying from the specified source version.
 * Useful for creating a new version from any historical version (not just latest).
 */
export async function duplicateVersion(
  db: D1Database,
  companyId: string,
  sourceTemplateId: string,
  versionNotes: string | null,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<ProjectTemplateVersioned>> {
  return createNewVersion(db, companyId, {
    source_template_id: sourceTemplateId,
    version_notes: versionNotes,
  }, userId, userEmail, ipAddress);
}

// ─── Get Single Version ───────────────────────────────────────────────────────

/**
 * Get a single versioned template by ID.
 * Public wrapper around the internal helper.
 */
export async function getVersion(
  db: D1Database,
  companyId: string,
  templateId: string,
): Promise<ProjectTemplateVersioned | null> {
  return getVersionedTemplate(db, companyId, templateId);
}

// ─── Get Version by Family + Version Number ───────────────────────────────────

/**
 * Get a specific version by its family parent ID and version number.
 * Useful for looking up the exact version a project was created from.
 */
export async function getVersionByNumber(
  db: D1Database,
  companyId: string,
  parentTemplateId: string,
  versionNumber: number,
): Promise<ProjectTemplateVersioned | null> {
  const row = await db.prepare(
    `SELECT * FROM project_templates
     WHERE parent_template_id = ? AND company_id = ? AND version_number = ?`
  ).bind(parentTemplateId, companyId, versionNumber).first<ProjectTemplateVersioned>();
  return row || null;
}
