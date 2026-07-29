/**
 * Project Instance Generator — Type Definitions
 * Phase 6: Project Instance Generator
 */

// Re-export shared types
export type { ServiceResult, ValidationError, PaginatedResult, SortDirection } from '../project/types';

// ─── Project Status ───────────────────────────────────────────────────────────

export type ProjectStatus = 'planning' | 'active' | 'on_hold' | 'completed' | 'cancelled' | 'archived';

export type TaskStatus = 'not_started' | 'in_progress' | 'completed' | 'skipped' | 'blocked';

export type MilestoneStatus = 'pending' | 'reached' | 'missed' | 'skipped';

// ─── Database Entities ────────────────────────────────────────────────────────

export interface Project {
  id: string;
  company_id: string;
  project_number: string;
  project_name: string;
  description: string | null;
  customer_id: string | null;
  source_template_id: string | null;
  source_template_version: number | null;
  calendar_id: string;
  status: ProjectStatus;
  planned_start_date: string | null;
  planned_end_date: string | null;
  actual_start_date: string | null;
  actual_end_date: string | null;
  deadline: string | null;
  progress_percentage: number;
  total_tasks: number;
  completed_tasks: number;
  is_critical_path_enabled: number;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
}

export interface ProjectTask {
  id: string;
  company_id: string;
  project_id: string;
  source_milestone_id: string | null;
  task_code: string;
  task_name: string;
  description: string | null;
  sequence_no: number;
  sort_order: number;
  category: string | null;
  is_required: number;
  is_milestone: number;
  estimated_duration_days: number;
  planned_start: string | null;
  planned_finish: string | null;
  actual_start: string | null;
  actual_finish: string | null;
  status: TaskStatus;
  is_critical: number;
  total_float: number;
  free_float: number;
  early_start_offset: number;
  early_finish_offset: number;
  late_start_offset: number;
  late_finish_offset: number;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
}

export interface ProjectTaskDependency {
  id: string;
  company_id: string;
  project_id: string;
  predecessor_task_id: string;
  successor_task_id: string;
  dependency_type: 'FS' | 'SS' | 'FF' | 'SF';
  lag_days: number;
  source_dependency_id: string | null;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
}

export interface ProjectMilestone {
  id: string;
  company_id: string;
  project_id: string;
  task_id: string;
  milestone_name: string;
  planned_date: string | null;
  actual_date: string | null;
  status: MilestoneStatus;
  is_critical: number;
  created_at: string;
  updated_at: string;
}

export interface ProjectNumberSequence {
  id: string;
  company_id: string;
  year: number;
  last_number: number;
  updated_at: string;
}

// ─── Input Types ──────────────────────────────────────────────────────────────

export interface CreateProjectFromTemplateInput {
  template_id: string;
  project_name: string;
  description?: string | null;
  customer_id?: string | null;
  calendar_id: string;
  start_date: string; // YYYY-MM-DD
  deadline?: string | null; // YYYY-MM-DD, optional customer deadline
}

export interface RegenerateScheduleInput {
  project_id: string;
  start_date?: string; // New start date (optional, uses existing if not provided)
  deadline?: string | null; // New deadline
}

export interface PreviewProjectInput {
  template_id: string;
  calendar_id: string;
  start_date: string;
  deadline?: string | null;
}

// ─── Output Types ─────────────────────────────────────────────────────────────

export interface ProjectCreationResult {
  project: Project;
  tasks: ProjectTask[];
  dependencies: ProjectTaskDependency[];
  milestones: ProjectMilestone[];
  schedule_summary: ScheduleSummary;
}

export interface ScheduleSummary {
  total_tasks: number;
  total_milestones: number;
  total_dependencies: number;
  planned_start: string;
  planned_finish: string;
  total_working_days: number;
  total_calendar_days: number;
  critical_path_length: number;
  critical_tasks: number;
  has_deadline: boolean;
  deadline_met: boolean | null; // null if no deadline
}

export interface ProjectPreviewResult {
  template_name: string;
  template_code: string;
  tasks: PreviewTask[];
  dependencies: PreviewDependency[];
  milestones: PreviewMilestone[];
  schedule_summary: ScheduleSummary;
  validation: ProjectValidationResult;
}

export interface PreviewTask {
  task_code: string;
  task_name: string;
  category: string | null;
  is_required: boolean;
  is_milestone: boolean;
  estimated_duration_days: number;
  planned_start: string | null;
  planned_finish: string | null;
  is_critical: boolean;
  total_float: number;
  free_float: number;
}

export interface PreviewDependency {
  predecessor_code: string;
  successor_code: string;
  dependency_type: string;
  lag_days: number;
}

export interface PreviewMilestone {
  task_code: string;
  milestone_name: string;
  planned_date: string | null;
  is_critical: boolean;
}

export interface GenerationSummary {
  project_id: string;
  project_number: string;
  project_name: string;
  status: ProjectStatus;
  template_used: string;
  template_version: number | null;
  calendar_used: string;
  tasks_created: number;
  dependencies_created: number;
  milestones_created: number;
  planned_start: string | null;
  planned_finish: string | null;
  critical_path_tasks: number;
  generation_timestamp: string;
}

// ─── Validation Types ─────────────────────────────────────────────────────────

export interface ProjectValidationResult {
  is_valid: boolean;
  errors: ProjectValidationError[];
  warnings: ProjectValidationWarning[];
}

export interface ProjectValidationError {
  code: string;
  field: string | null;
  message: string;
}

export interface ProjectValidationWarning {
  code: string;
  field: string | null;
  message: string;
}

export type ProjectValidationErrorCode =
  | 'template_not_found'
  | 'template_not_active'
  | 'template_not_published'
  | 'template_no_milestones'
  | 'calendar_not_found'
  | 'calendar_not_active'
  | 'invalid_start_date'
  | 'invalid_deadline'
  | 'deadline_before_start'
  | 'template_wrong_company'
  | 'calendar_wrong_company'
  | 'dependency_cycle'
  | 'orphaned_tasks'
  | 'scheduling_failed'
  | 'project_name_required'
  | 'project_name_too_long'
  | 'start_date_required';

export type ProjectValidationWarningCode =
  | 'no_dependencies'
  | 'all_tasks_optional'
  | 'deadline_tight'
  | 'large_template'
  | 'zero_duration_tasks';

// ─── List/Query Types ─────────────────────────────────────────────────────────

export interface ListProjectsOptions {
  search?: string;
  status?: ProjectStatus;
  calendar_id?: string;
  template_id?: string;
  sort_by?: ProjectSortField;
  sort_dir?: 'asc' | 'desc';
  page?: number;
  per_page?: number;
}

export type ProjectSortField =
  | 'project_number'
  | 'project_name'
  | 'status'
  | 'planned_start_date'
  | 'planned_end_date'
  | 'progress_percentage'
  | 'created_at'
  | 'updated_at';

// ─── Audit Action Types ───────────────────────────────────────────────────────

export type ProjectInstanceAuditAction =
  | 'project.created'
  | 'project.schedule_generated'
  | 'project.schedule_regenerated'
  | 'project.template_selected'
  | 'project.validated';

// ─── Constants ────────────────────────────────────────────────────────────────

export const PROJECT_INSTANCE_LIMITS = {
  PROJECT_NAME_MAX: 200,
  DESCRIPTION_MAX: 2000,
  MAX_TASKS_PER_PROJECT: 500,
  MAX_DEPENDENCIES_PER_PROJECT: 500,
} as const;
