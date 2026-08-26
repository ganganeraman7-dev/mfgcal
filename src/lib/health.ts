/**
 * Shared Health Calculation — Pure, Dependency-Free Function
 *
 * CANONICAL source for project health logic. Imported by:
 *   - src/lib/project-instance/project-execution-service.ts (Project Detail)
 *   - src/lib/reporting/project-status-service.ts (Customer Project Status)
 *
 * WHY EXTRACTED:
 *   Previously, project-status-service.ts mirrored the health logic because
 *   importing project-execution-service.ts pulled in heavy dependencies
 *   (risk-engine, milestone-readiness) that caused CJS interop issues.
 *
 *   This shared module has ZERO imports — it's pure TypeScript with no
 *   external dependencies, so it can be safely imported by any consumer
 *   without triggering transitive dependency chains.
 *
 * RULES:
 *   - NO imports from other project modules
 *   - NO database access
 *   - NO side effects
 *   - Primitive parameters only (no complex types)
 *   - All logic must be deterministic
 */

// ─── Types ────────────────────────────────────────────────────────────────────

/** Project health status */
export type ProjectHealth = 'on_track' | 'at_risk' | 'delayed' | 'completed' | 'on_hold';

/** Risk level (subset used by health calculation) */
export type HealthRiskLevel = 'none' | 'low' | 'medium' | 'high' | 'critical';

// ─── Health Calculation ───────────────────────────────────────────────────────

/**
 * Calculate project health based on task metrics and risk level.
 *
 * Heuristic rules:
 *   1. completed/archived → 'completed'
 *   2. on_hold/cancelled → 'on_hold'
 *   3. No tasks → 'on_track' (planning phase)
 *   4. >20% overdue OR on-time <50% → 'delayed'
 *   5. Any overdue tasks → 'at_risk'
 *   6. Deadline within 3 days with work remaining → 'at_risk'
 *   7. On-time <75% → 'at_risk'
 *   8. Risk engine escalation (high/critical): on_track→at_risk, at_risk+critical→delayed
 *
 * @param status - Project status (planning, active, on_hold, completed, cancelled, archived)
 * @param progressPercentage - Overall completion 0-100
 * @param totalTasks - Total tasks in project
 * @param overdueTasks - Number of tasks past their planned finish date
 * @param onTimePercentage - Percentage of completed tasks that finished on or before planned date
 * @param daysToDeadline - Days until project deadline (negative = overdue), or null
 * @param riskLevel - Optional risk engine assessment level
 */
export function calculateProjectHealth(
  status: string,
  progressPercentage: number,
  totalTasks: number,
  overdueTasks: number,
  onTimePercentage: number,
  daysToDeadline: number | null,
  riskLevel?: string
): ProjectHealth {
  // Completed or on-hold projects have explicit health states
  if (status === 'completed' || status === 'archived') return 'completed';
  if (status === 'on_hold') return 'on_hold';
  if (status === 'cancelled') return 'on_hold';

  // No tasks = planning phase
  if (totalTasks === 0) return 'on_track';

  const overdueRatio = overdueTasks / totalTasks;

  // Heuristic-based health
  let health: ProjectHealth = 'on_track';

  // Delayed: > 20% tasks overdue OR on-time < 50%
  if (overdueRatio > 0.2 || onTimePercentage < 50) {
    health = 'delayed';
  }
  // At risk: any overdue tasks OR deadline within 3 days with work remaining OR on-time < 75%
  else if (overdueTasks > 0) {
    health = 'at_risk';
  } else if (daysToDeadline !== null && daysToDeadline <= 3 && progressPercentage < 100) {
    health = 'at_risk';
  } else if (onTimePercentage < 75) {
    health = 'at_risk';
  }

  // Phase 12E: Risk engine escalation (never downgrades, only escalates)
  if (riskLevel && (riskLevel === 'high' || riskLevel === 'critical')) {
    if (health === 'on_track') health = 'at_risk';
    else if (health === 'at_risk' && riskLevel === 'critical') health = 'delayed';
  }

  return health;
}

/**
 * Calculate health for a single task based on status and dates.
 *
 * @param status - Task status
 * @param plannedFinish - Planned finish date (ISO string) or null
 * @param today - Today's date (ISO string, YYYY-MM-DD)
 */
export function calculateTaskHealth(
  status: string,
  plannedFinish: string | null,
  today: string
): string {
  if (status === 'completed' || status === 'skipped') return 'completed';
  if (status === 'blocked') return 'at_risk';
  if (!plannedFinish) return 'on_track';
  if (plannedFinish < today) return 'delayed';
  // Within 2 days of target
  const diffMs = new Date(plannedFinish).getTime() - new Date(today).getTime();
  const daysRemaining = Math.ceil(diffMs / 86400000);
  if (daysRemaining <= 2) return 'at_risk';
  return 'on_track';
}
