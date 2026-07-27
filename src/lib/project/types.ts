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

// ─── Constants ────────────────────────────────────────────────────────────────

/** Maximum field lengths for validation */
export const PROJECT_TEMPLATE_LIMITS = {
  TEMPLATE_CODE_MAX: 50,
  TEMPLATE_NAME_MAX: 200,
  DESCRIPTION_MAX: 1000,
  MAX_DURATION_DAYS: 3650, // 10 years
  MIN_DURATION_DAYS: 1,
} as const;

/** Default pagination values */
export const PAGINATION_DEFAULTS = {
  PAGE: 1,
  PER_PAGE: 25,
  MAX_PER_PAGE: 100,
} as const;
