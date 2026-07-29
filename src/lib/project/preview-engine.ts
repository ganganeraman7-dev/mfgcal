/**
 * Template Preview Engine — Service Layer
 *
 * Phase 2.5: Generates a preview of what a project created from this
 * template would contain — WITHOUT creating any project instance.
 *
 * Preview includes:
 *   - Template metadata (name, code, version, status)
 *   - Milestone list in execution order
 *   - Summary statistics (totals, categories, duration sum)
 *   - Validation panel (errors, warnings, info)
 *   - Overall preview status (ready / ready_with_warnings / not_ready)
 *   - RFQ mapping information
 *
 * IMPORTANT:
 *   - Does NOT create any project instance
 *   - Does NOT calculate schedules or dates
 *   - Does NOT resolve dependencies
 *   - Does NOT use working calendar
 *   - Simple duration sum only (not scheduled timeline)
 *
 * All operations are company-scoped. No cross-company data access.
 * Reuses existing Audit Engine for change tracking.
 * Reuses existing Permission Engine (admin-only access enforced at API layer).
 *
 * Pattern: Follows the same service approach as template-engine.ts (Phase 2.1).
 */

import type {
  TemplatePreview,
  PreviewSummary,
  MilestonePreviewItem,
  PreviewStatus,
  ValidationSummary,
  ValidationAuditAction,
  ProjectTemplateVersioned,
  ProjectTemplateMilestone,
  ServiceResult,
} from './types';
import { getValidationSummary } from './validation-engine';
import { logAudit } from '../audit';

// ─── Audit Helper ─────────────────────────────────────────────────────────────

/**
 * Log an audit event for preview operations.
 */
async function auditPreviewAction(
  db: D1Database,
  userId: string,
  userEmail: string,
  templateId: string,
  details?: unknown,
  ipAddress?: string,
): Promise<void> {
  await logAudit(db, {
    userId,
    userEmail,
    action: 'template_preview.generated' as any,
    entityType: 'project_template_preview',
    entityId: templateId,
    newValue: details,
    ipAddress,
  });
}

// ─── Preview Status Resolution ────────────────────────────────────────────────

/**
 * Determine overall preview status from validation summary.
 *
 * 🟢 Ready — No errors, published, active
 * 🟡 Ready with warnings — No errors but has warnings
 * 🔴 Not ready — Has errors
 */
function resolvePreviewStatus(validation: ValidationSummary): PreviewStatus {
  if (validation.total_errors > 0) {
    return 'not_ready';
  }
  if (validation.total_warnings > 0) {
    return 'ready_with_warnings';
  }
  return 'ready';
}

// ─── Preview Generation ───────────────────────────────────────────────────────

/**
 * Generate a complete template preview.
 *
 * Simulates what a project created from this template would contain:
 * - Lists all active milestones in execution order
 * - Calculates total estimated duration (simple sum, no scheduling)
 * - Shows validation status and readiness
 * - Shows RFQ mapping information
 *
 * Does NOT:
 * - Create any project record
 * - Calculate dates or schedules
 * - Resolve dependencies
 * - Use working calendars
 *
 * @param db - D1 database
 * @param companyId - Company ID for scoping
 * @param templateId - Template ID to preview
 * @param userId - User generating preview (for audit)
 * @param userEmail - User email (for audit)
 * @param ipAddress - Client IP (for audit)
 * @returns ServiceResult containing TemplatePreview
 */
export async function generateTemplatePreview(
  db: D1Database,
  companyId: string,
  templateId: string,
  userId: string,
  userEmail: string,
  ipAddress?: string,
): Promise<ServiceResult<TemplatePreview>> {
  // 1. Fetch the template
  const template = await db.prepare(
    `SELECT * FROM project_templates WHERE id = ? AND company_id = ?`
  ).bind(templateId, companyId).first<ProjectTemplateVersioned>();

  if (!template) {
    return { success: false, error: 'Template not found.' };
  }

  // 2. Fetch active milestones in execution order
  const milestonesResult = await db.prepare(
    `SELECT * FROM project_template_milestones
     WHERE project_template_id = ? AND company_id = ? AND is_active = 1
     ORDER BY sort_order ASC, sequence_no ASC`
  ).bind(templateId, companyId).all<ProjectTemplateMilestone>();
  const milestones: ProjectTemplateMilestone[] = (milestonesResult.results as ProjectTemplateMilestone[]) || [];

  // 3. Build milestone preview items
  const milestonePreviewItems: MilestonePreviewItem[] = milestones.map((m: ProjectTemplateMilestone) => ({
    id: m.id,
    sequence_no: m.sequence_no,
    milestone_code: m.milestone_code,
    milestone_name: m.milestone_name,
    category: m.category,
    estimated_duration_days: m.estimated_duration_days,
    is_required: m.is_required === 1,
    sort_order: m.sort_order,
  }));

  // 4. Calculate summary statistics
  const totalDuration = milestones.reduce(
    (sum: number, m: ProjectTemplateMilestone) => sum + (m.estimated_duration_days || 0),
    0,
  );

  const categories: string[] = [...new Set(
    milestones
      .map((m: ProjectTemplateMilestone) => m.category)
      .filter((c): c is string => c !== null && c !== undefined && c.trim() !== ''),
  )].sort();

  const requiredCount = milestones.filter((m: ProjectTemplateMilestone) => m.is_required === 1).length;
  const optionalCount = milestones.length - requiredCount;

  // 5. Fetch RFQ mapping info
  const mappingRow = await db.prepare(
    `SELECT COUNT(*) as cnt FROM rfq_project_template_mappings WHERE project_template_id = ? AND company_id = ?`
  ).bind(templateId, companyId).first<{ cnt: number }>();
  const mappingCount = mappingRow?.cnt || 0;

  // 6. Fetch current published version for this family
  const parentId = template.parent_template_id || templateId;
  const publishedRow = await db.prepare(
    `SELECT version_number FROM project_templates WHERE parent_template_id = ? AND version_status = 'published' AND company_id = ? LIMIT 1`
  ).bind(parentId, companyId).first<{ version_number: number }>();
  const currentPublishedVersion = publishedRow?.version_number || null;

  // 7. Build preview summary
  const summary: PreviewSummary = {
    total_milestones: milestones.length,
    required_milestones: requiredCount,
    optional_milestones: optionalCount,
    total_estimated_duration_days: totalDuration,
    categories,
    has_rfq_mapping: mappingCount > 0,
    rfq_mapping_count: mappingCount,
    current_published_version: currentPublishedVersion,
  };

  // 8. Run validation
  const validationResult = await getValidationSummary(db, companyId, templateId);
  const validation: ValidationSummary = validationResult.data || {
    template_id: templateId,
    template_name: template.template_name,
    template_code: template.template_code,
    version_number: template.version_number || null,
    version_status: template.version_status || null,
    total_errors: 0,
    total_warnings: 0,
    total_info: 0,
    validation_score: 0,
    ready_for_publish: false,
    ready_for_project_generation: false,
    validated_at: new Date().toISOString(),
    items: [],
  };

  // 9. Determine preview status
  const previewStatus = resolvePreviewStatus(validation);

  // 10. Build the full preview
  const preview: TemplatePreview = {
    template_id: templateId,
    template_name: template.template_name,
    template_code: template.template_code,
    description: template.description,
    version_number: template.version_number || null,
    version_status: template.version_status || null,
    is_active: template.is_active === 1,
    is_default: template.is_default === 1,
    milestones: milestonePreviewItems,
    summary,
    validation,
    preview_status: previewStatus,
    generated_at: new Date().toISOString(),
  };

  // 11. Audit the preview generation
  await auditPreviewAction(
    db,
    userId,
    userEmail,
    templateId,
    {
      total_milestones: milestones.length,
      total_duration: totalDuration,
      preview_status: previewStatus,
      validation_score: validation.validation_score,
    },
    ipAddress,
  );

  return { success: true, data: preview };
}

/**
 * Get preview data (lightweight, no audit).
 * Same as generateTemplatePreview but without audit logging.
 * Useful for embedded preview panels that refresh frequently.
 *
 * @param db - D1 database
 * @param companyId - Company ID for scoping
 * @param templateId - Template ID to preview
 * @returns ServiceResult containing TemplatePreview
 */
export async function getPreviewData(
  db: D1Database,
  companyId: string,
  templateId: string,
): Promise<ServiceResult<TemplatePreview>> {
  // 1. Fetch the template
  const template = await db.prepare(
    `SELECT * FROM project_templates WHERE id = ? AND company_id = ?`
  ).bind(templateId, companyId).first<ProjectTemplateVersioned>();

  if (!template) {
    return { success: false, error: 'Template not found.' };
  }

  // 2. Fetch active milestones in execution order
  const milestonesResult = await db.prepare(
    `SELECT * FROM project_template_milestones
     WHERE project_template_id = ? AND company_id = ? AND is_active = 1
     ORDER BY sort_order ASC, sequence_no ASC`
  ).bind(templateId, companyId).all<ProjectTemplateMilestone>();
  const milestones: ProjectTemplateMilestone[] = (milestonesResult.results as ProjectTemplateMilestone[]) || [];

  // 3. Build milestone preview items
  const milestonePreviewItems: MilestonePreviewItem[] = milestones.map((m: ProjectTemplateMilestone) => ({
    id: m.id,
    sequence_no: m.sequence_no,
    milestone_code: m.milestone_code,
    milestone_name: m.milestone_name,
    category: m.category,
    estimated_duration_days: m.estimated_duration_days,
    is_required: m.is_required === 1,
    sort_order: m.sort_order,
  }));

  // 4. Calculate summary statistics
  const totalDuration = milestones.reduce(
    (sum: number, m: ProjectTemplateMilestone) => sum + (m.estimated_duration_days || 0),
    0,
  );

  const categories: string[] = [...new Set(
    milestones
      .map((m: ProjectTemplateMilestone) => m.category)
      .filter((c): c is string => c !== null && c !== undefined && c.trim() !== ''),
  )].sort();

  const requiredCount = milestones.filter((m: ProjectTemplateMilestone) => m.is_required === 1).length;
  const optionalCount = milestones.length - requiredCount;

  // 5. Fetch RFQ mapping info
  const mappingRow = await db.prepare(
    `SELECT COUNT(*) as cnt FROM rfq_project_template_mappings WHERE project_template_id = ? AND company_id = ?`
  ).bind(templateId, companyId).first<{ cnt: number }>();
  const mappingCount = mappingRow?.cnt || 0;

  // 6. Fetch current published version for this family
  const parentId = template.parent_template_id || templateId;
  const publishedRow = await db.prepare(
    `SELECT version_number FROM project_templates WHERE parent_template_id = ? AND version_status = 'published' AND company_id = ? LIMIT 1`
  ).bind(parentId, companyId).first<{ version_number: number }>();
  const currentPublishedVersion = publishedRow?.version_number || null;

  // 7. Build preview summary
  const summary: PreviewSummary = {
    total_milestones: milestones.length,
    required_milestones: requiredCount,
    optional_milestones: optionalCount,
    total_estimated_duration_days: totalDuration,
    categories,
    has_rfq_mapping: mappingCount > 0,
    rfq_mapping_count: mappingCount,
    current_published_version: currentPublishedVersion,
  };

  // 8. Run validation
  const validationResult = await getValidationSummary(db, companyId, templateId);
  const validation: ValidationSummary = validationResult.data || {
    template_id: templateId,
    template_name: template.template_name,
    template_code: template.template_code,
    version_number: template.version_number || null,
    version_status: template.version_status || null,
    total_errors: 0,
    total_warnings: 0,
    total_info: 0,
    validation_score: 0,
    ready_for_publish: false,
    ready_for_project_generation: false,
    validated_at: new Date().toISOString(),
    items: [],
  };

  // 9. Determine preview status
  const previewStatus = resolvePreviewStatus(validation);

  // 10. Build the full preview
  const preview: TemplatePreview = {
    template_id: templateId,
    template_name: template.template_name,
    template_code: template.template_code,
    description: template.description,
    version_number: template.version_number || null,
    version_status: template.version_status || null,
    is_active: template.is_active === 1,
    is_default: template.is_default === 1,
    milestones: milestonePreviewItems,
    summary,
    validation,
    preview_status: previewStatus,
    generated_at: new Date().toISOString(),
  };

  return { success: true, data: preview };
}
