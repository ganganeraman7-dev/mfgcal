/**
 * Project Risk Engine — Type Definitions
 * Phase 12A: Universal risk model for project execution
 *
 * Design principles:
 *   - Universal: no industry/module-specific concepts
 *   - Traceable: every risk has source, reason, and explanation
 *   - Deterministic: same inputs always produce same risk assessment
 *   - Float-based: severity derived from CPM data, not arbitrary thresholds
 */

// ─── Risk Level ───────────────────────────────────────────────────────────────

/**
 * Risk severity levels, ordered from least to most severe.
 * Classification uses float-based logic from the CPM engine.
 */
export type RiskLevel = 'none' | 'low' | 'medium' | 'high' | 'critical';

/** Ordered levels for comparison */
export const RISK_LEVEL_ORDER: Record<RiskLevel, number> = {
  none: 0,
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
} as const;

/** All risk levels for validation */
export const VALID_RISK_LEVELS: readonly RiskLevel[] = ['none', 'low', 'medium', 'high', 'critical'] as const;

// ─── Risk Entity Type ─────────────────────────────────────────────────────────

/**
 * Types of entities that can have risk assessments.
 * 'deliverable' is intentionally omitted — milestones serve as delivery gates.
 */
export type RiskEntityType = 'task' | 'milestone' | 'project';

// ─── Risk Source ──────────────────────────────────────────────────────────────

/**
 * Generic risk sources — applicable to any project type.
 * No industry-specific concepts (no FTG, no automotive, etc.)
 */
export type RiskSource =
  | 'overdue_task'            // Task past planned_finish without completion
  | 'approaching_deadline'    // Task nearing planned_finish with low buffer
  | 'dependency_delay'        // Predecessor delay impacting this entity
  | 'blocked_task'            // Task in blocked status
  | 'milestone_readiness'     // Milestone readiness below threshold (Phase 11)
  | 'schedule_overrun'        // Project planned_end exceeds deadline
  | 'critical_path_delay'     // Critical path task overdue (zero float)
  | 'forecast_variance';      // Forecast diverges from baseline

/** All valid risk sources for validation */
export const VALID_RISK_SOURCES: readonly RiskSource[] = [
  'overdue_task',
  'approaching_deadline',
  'dependency_delay',
  'blocked_task',
  'milestone_readiness',
  'schedule_overrun',
  'critical_path_delay',
  'forecast_variance',
] as const;

// ─── Risk Status ──────────────────────────────────────────────────────────────

/** Active risks are unresolved; resolved risks have resolved_at set */
export type RiskStatus = 'active' | 'resolved';

// ─── Database Entity ──────────────────────────────────────────────────────────

/** Row shape from project_risk_assessments table */
export interface RiskAssessment {
  id: string;
  company_id: string;
  project_id: string;
  entity_type: RiskEntityType;
  entity_id: string;
  risk_level: RiskLevel;
  risk_source: RiskSource;
  risk_reason: string;
  impact_description: string | null;
  forecast_impact_days: number | null;
  detected_at: string;
  resolved_at: string | null;
  is_active: number; // 0 or 1 (SQLite integer boolean)
  assessed_by: string;
  assessment_data: string | null; // JSON with calculation details
  created_at: string;
  updated_at: string;
}

// ─── Risk Evaluation (Calculation Output) ─────────────────────────────────────

/**
 * A single risk detail produced by the risk engine for an entity.
 * Contains the "why" — source, level, reason, impact.
 */
export interface RiskDetail {
  source: RiskSource;
  level: RiskLevel;
  reason: string;
  impact_description: string | null;
  forecast_impact_days: number | null;
  /** Calculation data for persistence and debugging */
  assessment_data?: Record<string, unknown>;
}

/**
 * Complete risk evaluation for a single entity.
 * Produced by evaluateTaskRisk() / evaluateMilestoneRisk() / etc.
 */
export interface RiskEvaluation {
  entity_type: RiskEntityType;
  entity_id: string;
  /** Overall risk level = max of individual risk levels */
  risk_level: RiskLevel;
  /** All detected risks for this entity */
  risks: RiskDetail[];
  /** The highest-severity risk (null if risk_level = none) */
  highest_risk: RiskDetail | null;
}

// ─── Project Risk Summary ─────────────────────────────────────────────────────

/**
 * Aggregated risk summary for an entire project.
 * Returned by the project risk API endpoint.
 *
 * Phase 12D extends this with source categorization, entity references,
 * and risk drivers for richer project-level aggregation.
 */
export interface ProjectRiskSummary {
  project_id: string;
  overall_risk_level: RiskLevel;
  tasks_at_risk: number;
  milestones_at_risk: number;
  critical_risks: number;
  high_risks: number;
  medium_risks: number;
  low_risks: number;
  /** Top N most severe active risks for display */
  top_risks: RiskDetail[];
  /** Risk explanation — why the project is at this risk level */
  risk_explanation: string;
  evaluated_at: string;

  // ─── Phase 12D: Project-Level Risk Aggregation ────────────────────────
  /** Simple boolean: does this project have any active risk? */
  is_at_risk: boolean;
  /** Total count of active risk records */
  total_active_risks: number;
  /** Risks from task-level sources (overdue_task, approaching_deadline, blocked_task, critical_path_delay, forecast_variance) */
  task_risk_count: number;
  /** Risks from dependency propagation (dependency_delay) */
  dependency_risk_count: number;
  /** Risks from milestone readiness (milestone_readiness) */
  milestone_risk_count: number;
  /** Top entities carrying highest risk (bounded, sorted by severity) */
  highest_risk_entities: RiskEntityReference[];
  /** Primary risk drivers with entity context (bounded, sorted by severity) */
  primary_risk_drivers: RiskDriver[];
}

// ─── Phase 12D: Risk Entity Reference ─────────────────────────────────────────

/**
 * Reference to a specific entity carrying risk.
 * Used in highest_risk_entities to identify which tasks/milestones are most at risk.
 */
export interface RiskEntityReference {
  entity_type: RiskEntityType;
  entity_id: string;
  entity_name: string;
  risk_level: RiskLevel;
  risk_count: number;
  primary_source: RiskSource;
}

// ─── Phase 12D: Risk Driver ───────────────────────────────────────────────────

/**
 * A primary risk driver with full entity context.
 * Used in primary_risk_drivers for dashboard display and drill-down.
 */
export interface RiskDriver {
  source: RiskSource;
  level: RiskLevel;
  reason: string;
  entity_type: RiskEntityType;
  entity_id: string;
  entity_name: string;
  impact_description: string | null;
  forecast_impact_days: number | null;
}

// ─── Risk Engine Input Types ──────────────────────────────────────────────────

/**
 * Task data needed by the risk engine for evaluation.
 * Subset of ProjectTask — read-only input from project_tasks table.
 */
export interface TaskRiskInput {
  id: string;
  task_name: string;
  status: string;
  is_milestone: number;
  is_critical: number;
  total_float: number;
  free_float: number;
  planned_start: string | null;
  planned_finish: string | null;
  actual_start: string | null;
  actual_finish: string | null;
  baseline_start: string | null;
  baseline_finish: string | null;
  estimated_duration_days: number;
}

/**
 * Project-level data needed by the risk engine.
 * Subset of Project — read-only input.
 */
export interface ProjectRiskInput {
  id: string;
  company_id: string;
  status: string;
  planned_start_date: string | null;
  planned_end_date: string | null;
  deadline: string | null;
  progress_percentage: number;
  total_tasks: number;
  completed_tasks: number;
}

// ─── Risk Engine Configuration ────────────────────────────────────────────────

/**
 * Configuration for risk level thresholds.
 * Float-based: risk severity is relative to available buffer (total_float).
 *
 * A task overdue by 2 days with 10 days of float = LOW risk.
 * A task overdue by 1 day with 0 float = HIGH risk (immediate project impact).
 */
export interface RiskThresholdConfig {
  /**
   * Days before deadline to trigger approaching_deadline risk.
   * Default: 3 days. If task is due within this window and not completed.
   */
  approaching_deadline_days: number;

  /**
   * Overdue days threshold where non-critical tasks become MEDIUM risk.
   * Default: 3. Below this = LOW (if float covers it).
   */
  medium_overdue_days: number;

  /**
   * Overdue days threshold where tasks become HIGH risk regardless of float.
   * Default: 7. Above this = always HIGH even with remaining float.
   */
  high_overdue_days_absolute: number;

  /**
   * Overdue days threshold for CRITICAL risk.
   * Default: 14. Combined with critical path or deadline breach.
   */
  critical_overdue_days: number;
}

/** Default thresholds — deterministic, no industry bias */
export const DEFAULT_RISK_THRESHOLDS: RiskThresholdConfig = {
  approaching_deadline_days: 3,
  medium_overdue_days: 3,
  high_overdue_days_absolute: 7,
  critical_overdue_days: 14,
} as const;

// ─── Risk Persistence Types ───────────────────────────────────────────────────

/** Input for creating/upserting a risk assessment */
export interface PersistRiskInput {
  company_id: string;
  project_id: string;
  entity_type: RiskEntityType;
  entity_id: string;
  risk_level: RiskLevel;
  risk_source: RiskSource;
  risk_reason: string;
  impact_description?: string | null;
  forecast_impact_days?: number | null;
  assessment_data?: Record<string, unknown> | null;
}

/** Result of a risk evaluation cycle (batch) */
export interface RiskEvaluationResult {
  project_id: string;
  evaluations: RiskEvaluation[];
  new_risks: number;
  updated_risks: number;
  resolved_risks: number;
  evaluated_at: string;
}

// ─── Utility Functions ────────────────────────────────────────────────────────

/**
 * Compare two risk levels. Returns positive if a > b, negative if a < b, 0 if equal.
 */
export function compareRiskLevels(a: RiskLevel, b: RiskLevel): number {
  return RISK_LEVEL_ORDER[a] - RISK_LEVEL_ORDER[b];
}

/**
 * Get the higher of two risk levels.
 */
export function maxRiskLevel(a: RiskLevel, b: RiskLevel): RiskLevel {
  return RISK_LEVEL_ORDER[a] >= RISK_LEVEL_ORDER[b] ? a : b;
}

/**
 * Get the maximum risk level from an array.
 * Returns 'none' for empty arrays.
 */
export function maxRiskLevelFromArray(levels: RiskLevel[]): RiskLevel {
  if (levels.length === 0) return 'none';
  return levels.reduce((max, level) => maxRiskLevel(max, level), 'none' as RiskLevel);
}
