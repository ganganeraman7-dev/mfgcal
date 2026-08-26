/**
 * Project Execution — Type Definitions
 *
 * Phase 2.1: Project Template Foundation types.
 * Future phases will extend this file with milestone, dependency,
 * scheduling, and project instance types.
 */

// ─── Project Template ─────────────────────────────────────────────────────────

/** Database row shape for project_templates */
export interface ProjectTemplate {
  id: string;
  company_id: string;
  template_code: string;
  template_name: string;
  description: string | null;
  industry_id: string | null;
  product_type_id: string | null;
  default_project_duration_days: number | null;
  is_default: number; // 0 or 1 (SQLite integer boolean)
  is_active: number;  // 0 or 1
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
}

/** Input for creating a new project template */
export interface CreateProjectTemplateInput {
  template_code: string;
  template_name: string;
  description?: string | null;
  industry_id?: string | null;
  product_type_id?: string | null;
  default_project_duration_days?: number | null;
  is_default?: boolean;
}

/** Input for updating an existing project template */
export interface UpdateProjectTemplateInput {
  template_code?: string;
  template_name?: string;
  description?: string | null;
  industry_id?: string | null;
  product_type_id?: string | null;
  default_project_duration_days?: number | null;
  is_default?: boolean;
}

// ─── Service Result Types ─────────────────────────────────────────────────────

/** Standard service result with success/error pattern */
export interface ServiceResult<T = void> {
  success: boolean;
  data?: T;
  error?: string;
  errors?: ValidationError[];
}

/** Validation error with field-level detail */
export interface ValidationError {
  field: string;
  message: string;
  code: string;
}

/** Paginated list result */
export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  per_page: number;
  total_pages: number;
}

// ─── Query Parameters ─────────────────────────────────────────────────────────

/** Supported sort fields for project templates */
export type ProjectTemplateSortField =
  | 'template_name'
  | 'template_code'
  | 'created_at'
  | 'updated_at'
  | 'is_default';

/** Sort direction */
export type SortDirection = 'asc' | 'desc';

/** Filter and pagination options for listing project templates */
export interface ListProjectTemplatesOptions {
  search?: string;
  is_active?: boolean;
  is_default?: boolean;
  industry_id?: string;
  product_type_id?: string;
  sort_by?: ProjectTemplateSortField;
  sort_dir?: SortDirection;
  page?: number;
  per_page?: number;
}

// ─── Project Template Milestone ───────────────────────────────────────────────

/** Database row shape for project_template_milestones */
export interface ProjectTemplateMilestone {
  id: string;
  company_id: string;
  project_template_id: string;
  sequence_no: number;
  milestone_code: string;
  milestone_name: string;
  description: string | null;
  category: string | null;
  is_required: number; // 0 or 1 (SQLite integer boolean)
  estimated_duration_days: number | null;
  sort_order: number;
  is_active: number; // 0 or 1
  responsible_department_id: string | null;
  responsible_role: string | null;
  auto_assign: number; // 0 or 1 (default: 1 = enabled)
  notify_assignee: number; // 0 or 1
  reminder_before_due_days: number | null;
  escalation_after_due_days: number | null;
  // Phase 9.1: Approval & Evidence config (frozen at template level)
  requires_approval: number; // 0 or 1
  approval_department_id: string | null;
  approval_user_id: string | null;
  evidence_config: string | null; // JSON string — parsed by activity-evidence-service
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
}

/** Input for creating a new milestone template */
export interface CreateMilestoneInput {
  milestone_code: string;
  milestone_name: string;
  description?: string | null;
  category?: string | null;
  is_required?: boolean;
  estimated_duration_days?: number | null;
  sequence_no?: number; // Auto-assigned if not provided
  sort_order?: number;  // Auto-assigned if not provided
  responsible_department_id?: string | null;
  responsible_role?: string | null;
  auto_assign?: boolean;
  notify_assignee?: boolean;
  reminder_before_due_days?: number | null;
  escalation_after_due_days?: number | null;
  // Phase 9.4: Approval & Evidence configuration
  requires_approval?: boolean;
  approval_department_id?: string | null;
  approval_user_id?: string | null;
  evidence_config?: string | null; // JSON string: { version: 1, requirements: [...] }
}

/** Input for updating an existing milestone template */
export interface UpdateMilestoneInput {
  milestone_code?: string;
  milestone_name?: string;
  description?: string | null;
  category?: string | null;
  is_required?: boolean;
  estimated_duration_days?: number | null;
  sequence_no?: number;
  sort_order?: number;
  responsible_department_id?: string | null;
  responsible_role?: string | null;
  auto_assign?: boolean;
  notify_assignee?: boolean;
  reminder_before_due_days?: number | null;
  escalation_after_due_days?: number | null;
  // Phase 9.4: Approval & Evidence configuration
  requires_approval?: boolean;
  approval_department_id?: string | null;
  approval_user_id?: string | null;
  evidence_config?: string | null; // JSON string: { version: 1, requirements: [...] }
}

/** Filter and pagination options for listing milestones */
export interface ListMilestonesOptions {
  search?: string;
  is_active?: boolean;
  is_required?: boolean;
  category?: string;
  sort_by?: MilestoneSortField;
  sort_dir?: SortDirection;
  page?: number;
  per_page?: number;
}

/** Supported sort fields for milestone templates */
export type MilestoneSortField =
  | 'sort_order'
  | 'sequence_no'
  | 'milestone_name'
  | 'milestone_code'
  | 'created_at'
  | 'updated_at';

/** Input for reordering milestones */
export interface ReorderMilestoneInput {
  id: string;
  sort_order: number;
}

/** Input for duplicating a milestone */
export interface DuplicateMilestoneInput {
  source_id: string;
  new_milestone_code: string;
  new_milestone_name?: string;
}

/** Input for copying milestones between templates */
export interface CopyMilestonesInput {
  source_template_id: string;
  milestone_ids: string[];
}

/** Input for bulk operations */
export interface BulkMilestoneInput {
  milestone_ids: string[];
}

// ─── Audit Action Types ───────────────────────────────────────────────────────

// ─── Project Template Versioning ──────────────────────────────────────────────

/** Version lifecycle status for project templates */
export type VersionStatus = 'draft' | 'published' | 'archived' | 'deprecated';

/**
 * Valid version status transitions.
 * draft → published, archived
 * published → archived, deprecated
 * archived → draft (restore)
 * deprecated → (terminal, no transitions out)
 */
export const VALID_VERSION_TRANSITIONS: Record<VersionStatus, VersionStatus[]> = {
  draft: ['published', 'archived'],
  published: ['archived', 'deprecated'],
  archived: ['draft'],
  deprecated: [],
} as const;

/** Extended ProjectTemplate with versioning fields */
export interface ProjectTemplateVersioned extends ProjectTemplate {
  version_number: number;
  version_status: VersionStatus;
  parent_template_id: string;
  previous_version_id: string | null;
  published_at: string | null;
  published_by: string | null;
  version_notes: string | null;
}

/** Input for creating a new version from an existing template */
export interface CreateVersionInput {
  source_template_id: string;
  version_notes?: string | null;
}

/** Input for publishing a draft version */
export interface PublishVersionInput {
  template_id: string;
  version_notes?: string | null;
}

/** Input for archiving a version */
export interface ArchiveVersionInput {
  template_id: string;
}

/** Input for deprecating a version */
export interface DeprecateVersionInput {
  template_id: string;
  version_notes?: string | null;
}

/** Input for restoring an archived version to draft */
export interface RestoreVersionInput {
  template_id: string;
}

/** Version history entry for display */
export interface VersionHistoryEntry {
  id: string;
  version_number: number;
  version_status: VersionStatus;
  version_notes: string | null;
  published_at: string | null;
  published_by: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  template_name: string;
  template_code: string;
  is_active: number;
}

/** Version comparison result */
export interface VersionComparison {
  version_a: VersionComparisonSide;
  version_b: VersionComparisonSide;
  differences: VersionDifference[];
}

/** One side of a version comparison */
export interface VersionComparisonSide {
  id: string;
  version_number: number;
  template_name: string;
  template_code: string;
  description: string | null;
  default_project_duration_days: number | null;
  version_status: VersionStatus;
  version_notes: string | null;
  created_at: string;
  milestones: VersionComparisonMilestone[];
}

/** Milestone data for comparison */
export interface VersionComparisonMilestone {
  milestone_code: string;
  milestone_name: string;
  sequence_no: number;
  category: string | null;
  is_required: number;
  estimated_duration_days: number | null;
}

/** Individual difference between two versions */
export interface VersionDifference {
  field: string;
  type: 'added' | 'removed' | 'changed';
  old_value?: unknown;
  new_value?: unknown;
}

/** Version status counts for a template family */
export interface VersionStatusCounts {
  total: number;
  draft: number;
  published: number;
  archived: number;
  deprecated: number;
}

// ─── Audit Action Types ───────────────────────────────────────────────────────

/** Audit actions specific to project templates */
export type ProjectTemplateAuditAction =
  | 'project_template.created'
  | 'project_template.updated'
  | 'project_template.archived'
  | 'project_template.activated'
  | 'project_template.deactivated'
  | 'project_template.deleted'
  | 'project_template.restored';

/** Audit actions specific to template versioning */
export type VersioningAuditAction =
  | 'template_version.created'
  | 'template_version.published'
  | 'template_version.archived'
  | 'template_version.deprecated'
  | 'template_version.restored'
  | 'template_version.compared';

/** Audit actions specific to milestone templates */
export type MilestoneAuditAction =
  | 'milestone_template.created'
  | 'milestone_template.updated'
  | 'milestone_template.deleted'
  | 'milestone_template.archived'
  | 'milestone_template.activated'
  | 'milestone_template.restored'
  | 'milestone_template.reordered'
  | 'milestone_template.duplicated'
  | 'milestone_template.copied'
  | 'milestone_template.bulk_deleted'
  | 'milestone_template.bulk_archived'
  | 'milestone_template.bulk_activated';

// ─── RFQ ↔ Project Template Mapping ───────────────────────────────────────────

/** Database row shape for rfq_project_template_mappings */
export interface RfqProjectTemplateMapping {
  id: string;
  company_id: string;
  workflow_template_id: string;
  project_template_id: string;
  is_default: number; // 0 or 1 (SQLite integer boolean)
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
}

/** Mapping with joined template names for display */
export interface RfqProjectTemplateMappingWithNames extends RfqProjectTemplateMapping {
  workflow_template_name: string | null;
  project_template_name: string | null;
  project_template_code: string | null;
}

/** Input for creating a new mapping */
export interface CreateMappingInput {
  workflow_template_id: string;
  project_template_id: string;
  is_default?: boolean;
}

/** Input for updating an existing mapping */
export interface UpdateMappingInput {
  workflow_template_id?: string;
  project_template_id?: string;
  is_default?: boolean;
}

/** Filter and pagination options for listing mappings */
export interface ListMappingsOptions {
  search?: string;
  workflow_template_id?: string;
  project_template_id?: string;
  is_default?: boolean;
  sort_by?: MappingSortField;
  sort_dir?: SortDirection;
  page?: number;
  per_page?: number;
}

/** Supported sort fields for mappings */
export type MappingSortField =
  | 'created_at'
  | 'updated_at'
  | 'workflow_template_name'
  | 'project_template_name';

/** Auto-suggestion result */
export interface MappingSuggestion {
  project_template_id: string;
  project_template_name: string;
  project_template_code: string;
  is_default: boolean;
  mapping_id: string;
}

/** Audit actions specific to RFQ-Project Template mappings */
export type MappingAuditAction =
  | 'rfq_project_mapping.created'
  | 'rfq_project_mapping.updated'
  | 'rfq_project_mapping.deleted'
  | 'rfq_project_mapping.default_changed';

// ─── Template Validation & Preview (Phase 2.5) ───────────────────────────────

/** Severity level of a validation item */
export type ValidationLevel = 'error' | 'warning' | 'info';

/** A single validation result item */
export interface ValidationItem {
  level: ValidationLevel;
  category: string;
  field: string | null;
  message: string;
  code: string;
}

/** Overall validation summary for a template */
export interface ValidationSummary {
  template_id: string;
  template_name: string;
  template_code: string;
  version_number: number | null;
  version_status: VersionStatus | null;
  total_errors: number;
  total_warnings: number;
  total_info: number;
  validation_score: number; // 0–100
  ready_for_publish: boolean;
  ready_for_project_generation: boolean;
  validated_at: string;
  items: ValidationItem[];
}

/** Preview status indicator */
export type PreviewStatus = 'ready' | 'ready_with_warnings' | 'not_ready';

/** A milestone entry in the preview */
export interface MilestonePreviewItem {
  id: string;
  sequence_no: number;
  milestone_code: string;
  milestone_name: string;
  category: string | null;
  estimated_duration_days: number | null;
  is_required: boolean;
  sort_order: number;
}

/** The full template preview (what a project would look like) */
export interface TemplatePreview {
  template_id: string;
  template_name: string;
  template_code: string;
  description: string | null;
  version_number: number | null;
  version_status: VersionStatus | null;
  is_active: boolean;
  is_default: boolean;
  /** Milestones in execution order (by sort_order) */
  milestones: MilestonePreviewItem[];
  /** Summary statistics */
  summary: PreviewSummary;
  /** Validation panel */
  validation: ValidationSummary;
  /** Overall preview status */
  preview_status: PreviewStatus;
  /** Generated timestamp */
  generated_at: string;
}

/** Summary statistics within a preview */
export interface PreviewSummary {
  total_milestones: number;
  required_milestones: number;
  optional_milestones: number;
  total_estimated_duration_days: number;
  categories: string[];
  has_rfq_mapping: boolean;
  rfq_mapping_count: number;
  current_published_version: number | null;
}

/** Audit actions specific to validation and preview */
export type ValidationAuditAction =
  | 'template_validation.executed'
  | 'template_validation.passed'
  | 'template_validation.failed'
  | 'template_preview.generated';

// ─── Constants ────────────────────────────────────────────────────────────────

/** Maximum field lengths for validation */
export const PROJECT_TEMPLATE_LIMITS = {
  TEMPLATE_CODE_MAX: 50,
  TEMPLATE_NAME_MAX: 200,
  DESCRIPTION_MAX: 1000,
  MAX_DURATION_DAYS: 3650, // 10 years
  MIN_DURATION_DAYS: 1,
  VERSION_NOTES_MAX: 2000,
} as const;

/** Maximum field lengths for milestone validation */
export const MILESTONE_LIMITS = {
  MILESTONE_CODE_MAX: 50,
  MILESTONE_NAME_MAX: 200,
  DESCRIPTION_MAX: 2000,
  CATEGORY_MAX: 100,
  MAX_DURATION_DAYS: 365, // 1 year per milestone
  MIN_DURATION_DAYS: 1,
  MAX_SEQUENCE_NO: 9999,
  MAX_SORT_ORDER: 99999,
} as const;

/** Default pagination values */
export const PAGINATION_DEFAULTS = {
  PAGE: 1,
  PER_PAGE: 25,
  MAX_PER_PAGE: 100,
} as const;
