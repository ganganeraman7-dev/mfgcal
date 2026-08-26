/**
 * Template Validation Engine — Service Layer
 *
 * Phase 2.5: Validates that a Project Template is complete, internally
 * consistent, and ready for project generation.
 *
 * Validation Categories:
 *   - Template: Required fields, active status, valid version, published state
 *   - Milestones: Existence, uniqueness, completeness, valid values
 *   - Mappings: RFQ Workflow Template mapping presence
 *   - Versioning: Single published version, valid lifecycle
 *   - Company: Isolation and ownership verification
 *
 * Returns structured results with Errors, Warnings, Info items,
 * a numeric score (0-100), and readiness indicators.
 *
 * All operations are company-scoped. No cross-company data access.
 * Reuses existing Audit Engine for change tracking.
 * Reuses existing Permission Engine (admin-only access enforced at API layer).
 *
 * Pattern: Follows the same service approach as template-engine.ts (Phase 2.1).
 */

import type {
  ValidationLevel,
  ValidationItem,
  ValidationSummary,
  ValidationAuditAction,
  VersionStatus,
  ProjectTemplateVersioned,
  ProjectTemplateMilestone,
  ServiceResult,
} from './types';
import { logAudit } from '../audit';

// ─── Audit Helper ─────────────────────────────────────────────────────────────

/**
 * Log an audit event for validation operations.
 */
async function auditValidationAction(
  db: D1Database,
  action: ValidationAuditAction,
  userId: string,
  userEmail: string,
  templateId: string,
  details?: unknown,
  ipAddress?: string,
): Promise<void> {
  await logAudit(db, {
    userId,
    userEmail,
    action: action as any,
    entityType: 'project_template_validation',
    entityId: templateId,
    newValue: details,
    ipAddress,
  });
}

// ─── Validation Rule Functions ────────────────────────────────────────────────

/**
 * Validate template-level fields (required fields, active status, etc.)
 */
function validateTemplateFields(template: ProjectTemplateVersioned): ValidationItem[] {
  const items: ValidationItem[] = [];

  // Required: template_code
  if (!template.template_code || !template.template_code.trim()) {
    items.push({
      level: 'error',
      category: 'template',
      field: 'template_code',
      message: 'Template code is required.',
      code: 'template.code_required',
    });
  }

  // Required: template_name
  if (!template.template_name || !template.template_name.trim()) {
    items.push({
      level: 'error',
      category: 'template',
      field: 'template_name',
      message: 'Template name is required.',
      code: 'template.name_required',
    });
  }

  // Active status check
  if (!template.is_active) {
    items.push({
      level: 'warning',
      category: 'template',
      field: 'is_active',
      message: 'Template is not active. It cannot be used for new projects until activated.',
      code: 'template.inactive',
    });
  }

  // Description recommendation
  if (!template.description || !template.description.trim()) {
    items.push({
      level: 'info',
      category: 'template',
      field: 'description',
      message: 'Template has no description. Adding a description helps administrators understand its purpose.',
      code: 'template.no_description',
    });
  }

  // Default duration recommendation
  if (!template.default_project_duration_days) {
    items.push({
      level: 'info',
      category: 'template',
      field: 'default_project_duration_days',
      message: 'No default project duration set. Duration will be calculated from milestone sum.',
      code: 'template.no_default_duration',
    });
  }

  return items;
}

/**
 * Validate version-level fields (lifecycle state, published state)
 */
function validateVersionFields(template: ProjectTemplateVersioned): ValidationItem[] {
  const items: ValidationItem[] = [];

  // Version status check
  if (template.version_status === 'deprecated') {
    items.push({
      level: 'error',
      category: 'version',
      field: 'version_status',
      message: 'Template version is deprecated and cannot be used for project generation.',
      code: 'version.deprecated',
    });
  }

  if (template.version_status === 'archived') {
    items.push({
      level: 'warning',
      category: 'version',
      field: 'version_status',
      message: 'Template version is archived. Restore to draft before publishing.',
      code: 'version.archived',
    });
  }

  if (template.version_status === 'draft') {
    items.push({
      level: 'info',
      category: 'version',
      field: 'version_status',
      message: 'Template is in draft state. Publish when ready for use.',
      code: 'version.draft',
    });
  }

  // Version number check
  if (!template.version_number || template.version_number < 1) {
    items.push({
      level: 'error',
      category: 'version',
      field: 'version_number',
      message: 'Template has an invalid version number.',
      code: 'version.invalid_number',
    });
  }

  return items;
}

/**
 * Validate milestone completeness and consistency.
 */
function validateMilestones(milestones: ProjectTemplateMilestone[]): ValidationItem[] {
  const items: ValidationItem[] = [];

  // At least one milestone exists
  if (milestones.length === 0) {
    items.push({
      level: 'error',
      category: 'milestones',
      field: null,
      message: 'Template has no milestones. At least one milestone is required.',
      code: 'milestones.none_exist',
    });
    return items; // Can't validate further without milestones
  }

  // Check for unique sequence numbers (among active milestones)
  const activeMilestones = milestones.filter(m => m.is_active);
  const sequenceNos = activeMilestones.map(m => m.sequence_no);
  const duplicateSequences = sequenceNos.filter((seq, idx) => sequenceNos.indexOf(seq) !== idx);
  if (duplicateSequences.length > 0) {
    const unique = [...new Set(duplicateSequences)];
    items.push({
      level: 'error',
      category: 'milestones',
      field: 'sequence_no',
      message: `Duplicate sequence numbers found: ${unique.join(', ')}. Each milestone must have a unique sequence number.`,
      code: 'milestones.duplicate_sequence',
    });
  }

  // Check for unique milestone codes
  const codes = activeMilestones.map(m => m.milestone_code.toLowerCase());
  const duplicateCodes = codes.filter((code, idx) => codes.indexOf(code) !== idx);
  if (duplicateCodes.length > 0) {
    const unique = [...new Set(duplicateCodes)];
    items.push({
      level: 'error',
      category: 'milestones',
      field: 'milestone_code',
      message: `Duplicate milestone codes found: ${unique.join(', ')}. Each milestone must have a unique code.`,
      code: 'milestones.duplicate_code',
    });
  }

  // Check each milestone for completeness
  for (const milestone of activeMilestones) {
    // Name must not be empty
    if (!milestone.milestone_name || !milestone.milestone_name.trim()) {
      items.push({
        level: 'error',
        category: 'milestones',
        field: 'milestone_name',
        message: `Milestone "${milestone.milestone_code}" has an empty name.`,
        code: 'milestones.empty_name',
      });
    }

    // Duration validation
    // Duration = 0 is valid: it represents a true milestone (zero-duration marker event).
    // The scheduling engine and project instance generator both handle duration=0 correctly
    // (is_milestone = 1 in project_tasks). Only negative durations are invalid.
    if (milestone.estimated_duration_days !== null && milestone.estimated_duration_days !== undefined) {
      if (milestone.estimated_duration_days < 0) {
        items.push({
          level: 'error',
          category: 'milestones',
          field: 'estimated_duration_days',
          message: `Milestone "${milestone.milestone_code}" has an invalid duration (${milestone.estimated_duration_days}). Duration must be at least 0 days.`,
          code: 'milestones.invalid_duration',
        });
      }
      if (milestone.estimated_duration_days > 365) {
        items.push({
          level: 'warning',
          category: 'milestones',
          field: 'estimated_duration_days',
          message: `Milestone "${milestone.milestone_code}" has a duration of ${milestone.estimated_duration_days} days (over 1 year). Verify this is intended.`,
          code: 'milestones.long_duration',
        });
      }
    } else {
      // No duration set
      items.push({
        level: 'warning',
        category: 'milestones',
        field: 'estimated_duration_days',
        message: `Milestone "${milestone.milestone_code}" has no estimated duration. Schedule calculations will be incomplete.`,
        code: 'milestones.no_duration',
      });
    }
  }

  // Check ordering is valid (sequence numbers are positive)
  for (const milestone of activeMilestones) {
    if (milestone.sequence_no < 1) {
      items.push({
        level: 'error',
        category: 'milestones',
        field: 'sequence_no',
        message: `Milestone "${milestone.milestone_code}" has an invalid sequence number (${milestone.sequence_no}).`,
        code: 'milestones.invalid_sequence',
      });
    }
  }

  // Check if there are any required milestones
  const requiredMilestones = activeMilestones.filter(m => m.is_required);
  if (requiredMilestones.length === 0) {
    items.push({
      level: 'warning',
      category: 'milestones',
      field: 'is_required',
      message: 'No milestones are marked as required. Consider marking critical milestones as required.',
      code: 'milestones.none_required',
    });
  }

  // Info: milestone count
  if (activeMilestones.length === 1) {
    items.push({
      level: 'info',
      category: 'milestones',
      field: null,
      message: 'Template has only 1 milestone. Most projects have multiple milestones.',
      code: 'milestones.single_milestone',
    });
  }

  return items;
}

/**
 * Validate RFQ-Project Template mapping presence.
 */
function validateMappings(mappingCount: number): ValidationItem[] {
  const items: ValidationItem[] = [];

  if (mappingCount === 0) {
    items.push({
      level: 'warning',
      category: 'mappings',
      field: null,
      message: 'No RFQ Workflow Template mapping exists. This template will not be auto-suggested when creating projects from RFQs.',
      code: 'mappings.none_exist',
    });
  } else {
    items.push({
      level: 'info',
      category: 'mappings',
      field: null,
      message: `Template is mapped to ${mappingCount} RFQ workflow template(s).`,
      code: 'mappings.count',
    });
  }

  return items;
}

/**
 * Validate published version consistency within the family.
 */
function validatePublishedVersion(
  publishedCount: number,
  currentTemplate: ProjectTemplateVersioned,
): ValidationItem[] {
  const items: ValidationItem[] = [];

  if (publishedCount > 1) {
    items.push({
      level: 'error',
      category: 'version',
      field: null,
      message: `Multiple published versions found (${publishedCount}). Only one published version should exist per template family.`,
      code: 'version.multiple_published',
    });
  }

  if (publishedCount === 0 && currentTemplate.version_status !== 'published') {
    items.push({
      level: 'info',
      category: 'version',
      field: null,
      message: 'No published version exists for this template family. Publish a version to make it available for project generation.',
      code: 'version.no_published',
    });
  }

  return items;
}

/**
 * Validate company isolation and ownership.
 */
function validateCompany(template: ProjectTemplateVersioned, companyId: string): ValidationItem[] {
  const items: ValidationItem[] = [];

  if (template.company_id !== companyId) {
    items.push({
      level: 'error',
      category: 'company',
      field: 'company_id',
      message: 'Template does not belong to this company. Access denied.',
      code: 'company.isolation_violation',
    });
  }

  if (!template.created_by) {
    items.push({
      level: 'warning',
      category: 'company',
      field: 'created_by',
      message: 'Template has no creator recorded. Ownership cannot be verified.',
      code: 'company.no_creator',
    });
  }

  return items;
}

// ─── Score Calculation ────────────────────────────────────────────────────────

/**
 * Calculate a validation score (0-100) based on validation items.
 *
 * Scoring:
 * - Starts at 100
 * - Each error: -20 points (capped at total)
 * - Each warning: -5 points
 * - Minimum: 0
 */
function calculateScore(items: ValidationItem[]): number {
  let score = 100;
  const errors = items.filter(i => i.level === 'error').length;
  const warnings = items.filter(i => i.level === 'warning').length;

  score -= errors * 20;
  score -= warnings * 5;

  return Math.max(0, Math.min(100, score));
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Validate a project template completely.
 *
 * Checks:
 * - Template fields (required, active, etc.)
 * - Version fields (lifecycle state)
 * - Milestones (existence, uniqueness, completeness)
 * - RFQ mappings (presence)
 * - Published version consistency
 * - Company isolation
 *
 * @param db - D1 database
 * @param companyId - Company ID for scoping
 * @param templateId - Template ID to validate
 * @param userId - User performing validation (for audit)
 * @param userEmail - User email (for audit)
 * @param ipAddress - Client IP (for audit)
 * @returns ServiceResult containing ValidationSummary
 */
export async function validateTemplate(
  db: D1Database,
  companyId: string,
  templateId: string,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<ValidationSummary>> {
  // 1. Fetch the template
  const template = await db.prepare(
    `SELECT * FROM project_templates WHERE id = ? AND company_id = ?`
  ).bind(templateId, companyId).first<ProjectTemplateVersioned>();

  if (!template) {
    return { success: false, error: 'Template not found.' };
  }

  // 2. Fetch milestones for this template
  const milestonesResult = await db.prepare(
    `SELECT * FROM project_template_milestones WHERE project_template_id = ? AND company_id = ? ORDER BY sort_order ASC, sequence_no ASC`
  ).bind(templateId, companyId).all<ProjectTemplateMilestone>();
  const milestones: ProjectTemplateMilestone[] = (milestonesResult.results as ProjectTemplateMilestone[]) || [];

  // 3. Fetch mapping count
  const mappingRow = await db.prepare(
    `SELECT COUNT(*) as cnt FROM rfq_project_template_mappings WHERE project_template_id = ? AND company_id = ?`
  ).bind(templateId, companyId).first<{ cnt: number }>();
  const mappingCount = mappingRow?.cnt || 0;

  // 4. Fetch published version count for this family
  const parentId = template.parent_template_id || templateId;
  const publishedRow = await db.prepare(
    `SELECT COUNT(*) as cnt FROM project_templates WHERE parent_template_id = ? AND version_status = 'published' AND company_id = ?`
  ).bind(parentId, companyId).first<{ cnt: number }>();
  const publishedCount = publishedRow?.cnt || 0;

  // 5. Run all validation rules
  const items: ValidationItem[] = [
    ...validateTemplateFields(template),
    ...validateVersionFields(template),
    ...validateMilestones(milestones),
    ...validateMappings(mappingCount),
    ...validatePublishedVersion(publishedCount, template),
    ...validateCompany(template, companyId),
  ];

  // 6. Calculate score and readiness
  const score = calculateScore(items);
  const errors = items.filter(i => i.level === 'error');
  const warnings = items.filter(i => i.level === 'warning');
  const info = items.filter(i => i.level === 'info');

  const readyForPublish = errors.length === 0 && template.version_status === 'draft';
  const readyForProjectGeneration =
    errors.length === 0 &&
    template.version_status === 'published' &&
    template.is_active === 1 &&
    milestones.filter(m => m.is_active).length > 0;

  const summary: ValidationSummary = {
    template_id: templateId,
    template_name: template.template_name,
    template_code: template.template_code,
    version_number: template.version_number || null,
    version_status: template.version_status || null,
    total_errors: errors.length,
    total_warnings: warnings.length,
    total_info: info.length,
    validation_score: score,
    ready_for_publish: readyForPublish,
    ready_for_project_generation: readyForProjectGeneration,
    validated_at: new Date().toISOString(),
    items,
  };

  // 7. Audit the validation
  const auditAction: ValidationAuditAction = errors.length === 0
    ? 'template_validation.passed'
    : 'template_validation.failed';

  await auditValidationAction(
    db,
    'template_validation.executed',
    userId,
    userEmail,
    templateId,
    { score, errors: errors.length, warnings: warnings.length, ready_for_publish: readyForPublish },
    ipAddress,
  );

  await auditValidationAction(
    db,
    auditAction,
    userId,
    userEmail,
    templateId,
    { score, total_items: items.length },
    ipAddress,
  );

  return { success: true, data: summary };
}

/**
 * Get a lightweight validation summary (score + readiness) without full audit.
 * Useful for UI badges and list displays.
 *
 * @param db - D1 database
 * @param companyId - Company ID for scoping
 * @param templateId - Template ID to validate
 * @returns ServiceResult containing ValidationSummary
 */
export async function getValidationSummary(
  db: D1Database,
  companyId: string,
  templateId: string,
): Promise<ServiceResult<ValidationSummary>> {
  // 1. Fetch the template
  const template = await db.prepare(
    `SELECT * FROM project_templates WHERE id = ? AND company_id = ?`
  ).bind(templateId, companyId).first<ProjectTemplateVersioned>();

  if (!template) {
    return { success: false, error: 'Template not found.' };
  }

  // 2. Fetch milestones
  const milestonesResult = await db.prepare(
    `SELECT * FROM project_template_milestones WHERE project_template_id = ? AND company_id = ? ORDER BY sort_order ASC, sequence_no ASC`
  ).bind(templateId, companyId).all<ProjectTemplateMilestone>();
  const milestones: ProjectTemplateMilestone[] = (milestonesResult.results as ProjectTemplateMilestone[]) || [];

  // 3. Fetch mapping count
  const mappingRow = await db.prepare(
    `SELECT COUNT(*) as cnt FROM rfq_project_template_mappings WHERE project_template_id = ? AND company_id = ?`
  ).bind(templateId, companyId).first<{ cnt: number }>();
  const mappingCount = mappingRow?.cnt || 0;

  // 4. Fetch published version count
  const parentId = template.parent_template_id || templateId;
  const publishedRow = await db.prepare(
    `SELECT COUNT(*) as cnt FROM project_templates WHERE parent_template_id = ? AND version_status = 'published' AND company_id = ?`
  ).bind(parentId, companyId).first<{ cnt: number }>();
  const publishedCount = publishedRow?.cnt || 0;

  // 5. Run all validation rules
  const items: ValidationItem[] = [
    ...validateTemplateFields(template),
    ...validateVersionFields(template),
    ...validateMilestones(milestones),
    ...validateMappings(mappingCount),
    ...validatePublishedVersion(publishedCount, template),
    ...validateCompany(template, companyId),
  ];

  // 6. Calculate
  const score = calculateScore(items);
  const errors = items.filter(i => i.level === 'error');
  const warnings = items.filter(i => i.level === 'warning');
  const info = items.filter(i => i.level === 'info');

  const readyForPublish = errors.length === 0 && template.version_status === 'draft';
  const readyForProjectGeneration =
    errors.length === 0 &&
    template.version_status === 'published' &&
    template.is_active === 1 &&
    milestones.filter(m => m.is_active).length > 0;

  const summary: ValidationSummary = {
    template_id: templateId,
    template_name: template.template_name,
    template_code: template.template_code,
    version_number: template.version_number || null,
    version_status: template.version_status || null,
    total_errors: errors.length,
    total_warnings: warnings.length,
    total_info: info.length,
    validation_score: score,
    ready_for_publish: readyForPublish,
    ready_for_project_generation: readyForProjectGeneration,
    validated_at: new Date().toISOString(),
    items,
  };

  return { success: true, data: summary };
}

/**
 * Get the validation score as a simple number (0-100).
 * Lightest-weight check for badges and indicators.
 *
 * @param db - D1 database
 * @param companyId - Company ID
 * @param templateId - Template ID
 * @returns Score 0-100 or null if template not found
 */
export async function getValidationScore(
  db: D1Database,
  companyId: string,
  templateId: string,
): Promise<number | null> {
  const result = await getValidationSummary(db, companyId, templateId);
  if (!result.success || !result.data) return null;
  return result.data.validation_score;
}
