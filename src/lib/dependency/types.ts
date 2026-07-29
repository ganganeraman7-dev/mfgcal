/**
 * Project Execution — Dependency Engine Type Definitions
 *
 * Phase 4: Task dependency types for graph operations,
 * topological sorting, and cycle detection.
 */

// ─── Dependency Type ──────────────────────────────────────────────────────────

/** Task dependency relationship types (precedence network) */
export type DependencyType = 'FS' | 'SS' | 'FF' | 'SF';

/** Human-readable labels for dependency types */
export const DEPENDENCY_TYPE_LABELS: Record<DependencyType, string> = {
  FS: 'Finish-to-Start',
  SS: 'Start-to-Start',
  FF: 'Finish-to-Finish',
  SF: 'Start-to-Finish',
} as const;

/** All valid dependency types */
export const VALID_DEPENDENCY_TYPES: readonly DependencyType[] = ['FS', 'SS', 'FF', 'SF'] as const;

// ─── Database Row ─────────────────────────────────────────────────────────────

/** Database row shape for project_template_task_dependencies */
export interface ProjectTemplateTaskDependency {
  id: string;
  company_id: string;
  project_template_id: string;
  predecessor_task_id: string;
  successor_task_id: string;
  dependency_type: DependencyType;
  lag_days: number;
  is_active: number; // 0 or 1 (SQLite integer boolean)
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
}

// ─── Input Types ──────────────────────────────────────────────────────────────

/** Input for creating a new task dependency */
export interface CreateDependencyInput {
  predecessor_task_id: string;
  successor_task_id: string;
  dependency_type: DependencyType;
  /** Lag in days; defaults to 0 */
  lag_days?: number;
}

/** Input for updating an existing task dependency */
export interface UpdateDependencyInput {
  dependency_type?: DependencyType;
  lag_days?: number;
}

// ─── Query Parameters ─────────────────────────────────────────────────────────

/** Supported sort fields for dependencies */
export type DependencySortField =
  | 'created_at'
  | 'updated_at'
  | 'dependency_type'
  | 'lag_days';

/** Sort direction */
export type SortDirection = 'asc' | 'desc';

/** Filter and pagination options for listing dependencies */
export interface ListDependenciesOptions {
  predecessor_task_id?: string;
  successor_task_id?: string;
  dependency_type?: DependencyType;
  is_active?: boolean;
  sort_by?: DependencySortField;
  sort_dir?: SortDirection;
  page?: number;
  per_page?: number;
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

// ─── Dependency Graph ─────────────────────────────────────────────────────────

/** A node in the dependency graph representing a single task */
export interface DependencyGraphNode {
  taskId: string;
  predecessors: DependencyEdge[];
  successors: DependencyEdge[];
}

/** An edge in the dependency graph representing a relationship between tasks */
export interface DependencyEdge {
  /** Predecessor task id */
  from: string;
  /** Successor task id */
  to: string;
  type: DependencyType;
  lagDays: number;
  dependencyId: string;
}

/** Full dependency graph structure for graph operations */
export interface DependencyGraph {
  nodes: Map<string, DependencyGraphNode>;
  edges: DependencyEdge[];
  taskIds: string[];
}

// ─── Topological Sort ─────────────────────────────────────────────────────────

/** Result of a topological sort operation on the dependency graph */
export interface TopologicalSortResult {
  success: boolean;
  /** Task IDs in topological order */
  order: string[];
  /** Cycle path if detected */
  cycle?: string[];
}

// ─── Graph Validation ─────────────────────────────────────────────────────────

/** Types of graph validation errors */
export interface GraphValidationError {
  type: 'cycle' | 'orphan' | 'missing_task' | 'self_reference';
  message: string;
  taskIds?: string[];
  dependencyId?: string;
}

/** Result of validating the dependency graph */
export interface GraphValidationResult {
  valid: boolean;
  errors: GraphValidationError[];
}

// ─── Audit Action Types ───────────────────────────────────────────────────────

/** Audit actions specific to task dependencies */
export type DependencyAuditAction =
  | 'dependency.created'
  | 'dependency.updated'
  | 'dependency.deleted'
  | 'dependency.archived'
  | 'dependency.activated'
  | 'dependency.restored'
  | 'dependency.validation_failed'
  | 'dependency.graph_validated';

// ─── Constants ────────────────────────────────────────────────────────────────

/** Dependency engine limits for validation */
export const DEPENDENCY_LIMITS = {
  MAX_LAG_DAYS: 365,
  MIN_LAG_DAYS: -365,
  MAX_DEPENDENCIES_PER_TEMPLATE: 500,
  MAX_DEPENDENCIES_PER_TASK: 50,
} as const;

/** Default pagination values */
export const PAGINATION_DEFAULTS = {
  PAGE: 1,
  PER_PAGE: 25,
  MAX_PER_PAGE: 100,
} as const;
