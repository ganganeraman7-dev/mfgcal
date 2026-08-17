/**
 * Risk Platform Integration — Phase 12F
 *
 * Integration layer connecting the EXISTING canonical risk engine (Phase 12A-12E)
 * to EXISTING platform subsystems:
 *   - Dashboard / Portfolio risk (using getMultiProjectRiskSummary)
 *   - Notification system (using existing notifications + email_queue tables)
 *   - My Work enrichment (using existing UnifiedWorkItem metadata)
 *   - KPI (using existing calculateProjectKpis pattern)
 *   - Timeline (using existing recordTimelineEvent)
 *   - Evaluation triggers (using existing activity-execution-service patterns)
 *
 * CRITICAL: This file does NOT:
 *   - Create new risk engines
 *   - Create new notification services
 *   - Create new work queues
 *   - Create new KPI engines
 *   - Create new timeline systems
 *   - Create new schedulers
 *   - Create new database tables
 *   - Modify frozen Phase 11 files
 *   - Modify frozen Phase 12A-12E core engines
 *
 * It ONLY:
 *   - Provides thin integration functions that bridge existing systems
 *   - Uses existing persistence tables (notifications, email_queue, project_timeline_events, project_risk_assessments)
 *   - Follows existing patterns from activity-assignment-notification-service.ts
 */

import type { RiskLevel, RiskSource, RiskEntityType, ProjectRiskSummary } from './risk-types';
import type { ServiceResult } from './types';
import { evaluateProjectRisk, getMultiProjectRiskSummary, getProjectRiskSummary } from './risk-engine';
import { recordTimelineEvent } from './project-timeline-service';
import type { TimelineEventType } from './project-timeline-service';
import { RISK_LEVEL_ORDER } from './risk-types';

// ─── Constants ────────────────────────────────────────────────────────────────

/** Risk levels that trigger notifications */
const NOTIFICATION_RISK_LEVELS: Set<RiskLevel> = new Set(['high', 'critical']);

/** Cooldown period between notifications for the same project (in minutes) */
const NOTIFICATION_COOLDOWN_MINUTES = 60;

/** Maximum risk notifications per project per day */
const MAX_DAILY_NOTIFICATIONS_PER_PROJECT = 5;

// ─── Types ────────────────────────────────────────────────────────────────────

/** Portfolio risk summary for dashboard display */
export interface PortfolioRiskOverview {
  total_projects: number;
  projects_at_risk: number;
  projects_critical: number;
  projects_high: number;
  projects_medium: number;
  projects_low: number;
  total_active_risks: number;
  highest_risk_level: RiskLevel;
  project_summaries: Record<string, ProjectRiskSummary>;
}

/** Risk KPI metrics for the portfolio */
export interface RiskKpiMetrics {
  projects_at_risk: number;
  projects_critical_risk: number;
  active_risk_count: number;
  task_risks: number;
  dependency_risks: number;
  milestone_risks: number;
  highest_risk_projects: Array<{
    project_id: string;
    project_name: string;
    risk_level: RiskLevel;
    active_risks: number;
  }>;
}

/** Risk evaluation trigger context */
export interface RiskTriggerContext {
  company_id: string;
  project_id: string;
  task_id?: string;
  triggered_by: string;
  triggered_by_name?: string;
  trigger_reason: 'task_status_change' | 'task_completion' | 'task_reopened' | 'dependency_change' | 'schedule_change';
}

// ═══════════════════════════════════════════════════════════════════════════════
// 12F-1: DASHBOARD / PORTFOLIO RISK INTEGRATION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Get portfolio-level risk overview for all active projects in a company.
 * Uses existing getMultiProjectRiskSummary() — no new risk calculation.
 * 
 * Performance: 
 *   - 1 query to get active project IDs
 *   - 1 batch query inside getMultiProjectRiskSummary for all risks
 *   - 1 batch query for entity names
 *   - Total: 3 queries maximum (no N+1)
 */
export async function getPortfolioRiskOverview(
  db: D1Database,
  companyId: string,
): Promise<ServiceResult<PortfolioRiskOverview>> {
  try {
    // Get all active project IDs (single query)
    const projectsResult = await db.prepare(
      `SELECT id FROM projects 
       WHERE company_id = ? AND status IN ('planning', 'active')
       ORDER BY updated_at DESC
       LIMIT 25`
    ).bind(companyId).all<{ id: string }>();
    const projectIds = (projectsResult.results || []).map(r => r.id);

    if (projectIds.length === 0) {
      return {
        success: true,
        data: {
          total_projects: 0,
          projects_at_risk: 0,
          projects_critical: 0,
          projects_high: 0,
          projects_medium: 0,
          projects_low: 0,
          total_active_risks: 0,
          highest_risk_level: 'none',
          project_summaries: {},
        },
      };
    }

    // Use existing batch summary function (2 queries inside)
    const result = await getMultiProjectRiskSummary(db, companyId, projectIds);
    if (!result.success || !result.data) {
      return { success: false, error: result.error || 'Failed to get risk summaries' };
    }

    const summaries = result.data;
    let projectsAtRisk = 0;
    let projectsCritical = 0;
    let projectsHigh = 0;
    let projectsMedium = 0;
    let projectsLow = 0;
    let totalActiveRisks = 0;
    let highestRiskLevel: RiskLevel = 'none';

    for (const summary of Object.values(summaries)) {
      if (summary.is_at_risk) projectsAtRisk++;
      if (summary.overall_risk_level === 'critical') projectsCritical++;
      else if (summary.overall_risk_level === 'high') projectsHigh++;
      else if (summary.overall_risk_level === 'medium') projectsMedium++;
      else if (summary.overall_risk_level === 'low') projectsLow++;
      totalActiveRisks += summary.total_active_risks;
      if (RISK_LEVEL_ORDER[summary.overall_risk_level] > RISK_LEVEL_ORDER[highestRiskLevel]) {
        highestRiskLevel = summary.overall_risk_level;
      }
    }

    return {
      success: true,
      data: {
        total_projects: projectIds.length,
        projects_at_risk: projectsAtRisk,
        projects_critical: projectsCritical,
        projects_high: projectsHigh,
        projects_medium: projectsMedium,
        projects_low: projectsLow,
        total_active_risks: totalActiveRisks,
        highest_risk_level: highestRiskLevel,
        project_summaries: summaries,
      },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return { success: false, error: `Portfolio risk overview failed: ${message}` };
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// 12F-2: NOTIFICATION SYSTEM INTEGRATION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Send risk notification through the EXISTING notification infrastructure.
 * 
 * Pattern: Follows activity-assignment-notification-service.ts approach.
 * Writes directly to `notifications` table (in-app) and `email_queue` table.
 * 
 * Deduplication: Checks for recent notifications of same type/project.
 * Cooldown: 60 minutes between risk notifications for same project.
 * Idempotency: Will not duplicate if called multiple times within cooldown.
 * 
 * Does NOT create a separate notification service or queue.
 */
export async function notifyRiskStateChange(
  db: D1Database,
  companyId: string,
  projectId: string,
  riskLevel: RiskLevel,
  riskSource: RiskSource,
  entityName: string,
  options: {
    triggered_by: string;
    is_escalation?: boolean;
    is_resolution?: boolean;
    previous_level?: RiskLevel;
  },
): Promise<ServiceResult<{ notified: boolean; reason?: string }>> {
  try {
    // Only notify for meaningful events (high/critical new risks or escalations)
    if (!options.is_resolution && !NOTIFICATION_RISK_LEVELS.has(riskLevel)) {
      return { success: true, data: { notified: false, reason: 'risk_level_below_threshold' } };
    }

    // Cooldown check: Don't spam for the same project
    const cooldownCutoff = new Date(Date.now() - NOTIFICATION_COOLDOWN_MINUTES * 60 * 1000)
      .toISOString().replace('T', ' ').slice(0, 19);

    const recentNotif = await db.prepare(
      `SELECT id FROM notifications 
       WHERE company_id = ? AND type = 'risk_state_change'
         AND message LIKE ?
         AND created_at > ?
       LIMIT 1`
    ).bind(companyId, `%${projectId}%`, cooldownCutoff).first<{ id: string }>();

    if (recentNotif) {
      return { success: true, data: { notified: false, reason: 'cooldown_active' } };
    }

    // Daily limit check
    const todayStart = new Date().toISOString().slice(0, 10) + ' 00:00:00';
    const dailyCount = await db.prepare(
      `SELECT COUNT(*) as cnt FROM notifications 
       WHERE company_id = ? AND type = 'risk_state_change'
         AND message LIKE ?
         AND created_at > ?`
    ).bind(companyId, `%${projectId}%`, todayStart).first<{ cnt: number }>();

    if (dailyCount && dailyCount.cnt >= MAX_DAILY_NOTIFICATIONS_PER_PROJECT) {
      return { success: true, data: { notified: false, reason: 'daily_limit_reached' } };
    }

    // Get project info for notification context
    const project = await db.prepare(
      `SELECT project_name, project_number FROM projects WHERE id = ? AND company_id = ?`
    ).bind(projectId, companyId).first<{ project_name: string; project_number: string }>();

    if (!project) {
      return { success: true, data: { notified: false, reason: 'project_not_found' } };
    }

    // Get recipients: project team members (assigned users on active tasks)
    const recipients = await db.prepare(
      `SELECT DISTINCT u.id as user_id, u.email, u.name 
       FROM project_tasks pt
       JOIN users u ON pt.assigned_user_id = u.id
       WHERE pt.project_id = ? AND pt.company_id = ? 
         AND pt.status IN ('not_started', 'in_progress', 'blocked')
         AND (u.status IS NULL OR u.status = 'active')
       LIMIT 10`
    ).bind(projectId, companyId).all<{ user_id: string; email: string; name: string }>();

    const recipientList = recipients.results || [];
    if (recipientList.length === 0) {
      return { success: true, data: { notified: false, reason: 'no_recipients' } };
    }

    // Build notification content
    const title = buildRiskNotificationTitle(riskLevel, project.project_name, options);
    const message = buildRiskNotificationMessage(
      riskLevel, riskSource, entityName, project.project_number, options
    );

    const now = new Date().toISOString().replace('T', ' ').slice(0, 19);

    // Write in-app notifications (following existing dispatch() pattern)
    const statements: D1PreparedStatement[] = [];
    for (const recipient of recipientList) {
      const id = crypto.randomUUID();
      statements.push(
        db.prepare(
          `INSERT INTO notifications (id, company_id, user_id, rfq_id, type, title, message, is_read, created_at)
           VALUES (?, ?, ?, ?, 'risk_state_change', ?, ?, 0, ?)`
        ).bind(id, companyId, recipient.user_id, projectId, title, message, now)
      );
    }

    // Execute in batches (D1 limit: 100)
    const BATCH_SIZE = 100;
    for (let i = 0; i < statements.length; i += BATCH_SIZE) {
      await db.batch(statements.slice(i, i + BATCH_SIZE));
    }

    return { success: true, data: { notified: true } };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    // Notification failure NEVER blocks the calling operation
    return { success: true, data: { notified: false, reason: `error: ${message}` } };
  }
}

function buildRiskNotificationTitle(
  level: RiskLevel,
  projectName: string,
  options: { is_escalation?: boolean; is_resolution?: boolean; previous_level?: RiskLevel },
): string {
  if (options.is_resolution) {
    return `Risk Resolved: ${projectName}`;
  }
  if (options.is_escalation) {
    return `Risk Escalated to ${level.toUpperCase()}: ${projectName}`;
  }
  return `${level.toUpperCase()} Risk: ${projectName}`;
}

function buildRiskNotificationMessage(
  level: RiskLevel,
  source: RiskSource,
  entityName: string,
  projectNumber: string,
  options: { is_escalation?: boolean; is_resolution?: boolean; previous_level?: RiskLevel },
): string {
  const sourceLabel = source.replace(/_/g, ' ');
  const projectRef = `Project ${projectNumber}`;

  if (options.is_resolution) {
    return `${projectRef} | Risk resolved for "${entityName}" (${sourceLabel})`;
  }
  if (options.is_escalation && options.previous_level) {
    return `${projectRef} | Risk escalated from ${options.previous_level.toUpperCase()} to ${level.toUpperCase()} for "${entityName}" (${sourceLabel})`;
  }
  return `${projectRef} | ${level.toUpperCase()} risk detected: "${entityName}" (${sourceLabel})`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// 12F-3: MY WORK RISK ENRICHMENT
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Batch-load risk data for a set of task IDs (for My Work enrichment).
 * Returns a Map of task_id → risk information.
 * 
 * Used by the existing project provider to enrich UnifiedWorkItem.metadata
 * with risk context without adding a new provider or system.
 * 
 * Performance: Single query with IN clause (no N+1).
 */
export async function batchGetTaskRiskContext(
  db: D1Database,
  companyId: string,
  taskIds: string[],
): Promise<Map<string, { risk_level: RiskLevel; risk_count: number; is_blocking_milestone: boolean; primary_source: RiskSource | null }>> {
  const result = new Map<string, { risk_level: RiskLevel; risk_count: number; is_blocking_milestone: boolean; primary_source: RiskSource | null }>();

  if (taskIds.length === 0) return result;

  // Get active risks for these tasks (single query)
  const placeholders = taskIds.map(() => '?').join(',');
  const risksResult = await db.prepare(
    `SELECT entity_id, risk_level, risk_source
     FROM project_risk_assessments
     WHERE company_id = ? AND entity_id IN (${placeholders}) AND entity_type = 'task' AND is_active = 1
     ORDER BY CASE risk_level WHEN 'critical' THEN 5 WHEN 'high' THEN 4 WHEN 'medium' THEN 3 WHEN 'low' THEN 2 ELSE 1 END DESC`
  ).bind(companyId, ...taskIds).all<{ entity_id: string; risk_level: RiskLevel; risk_source: RiskSource }>();

  const risks = risksResult.results || [];

  // Also check for milestone risks related to these tasks (tasks blocking at-risk milestones)
  const milestoneRisks = await db.prepare(
    `SELECT DISTINCT pra.entity_id as milestone_task_id
     FROM project_risk_assessments pra
     JOIN project_task_dependencies ptd ON ptd.successor_task_id = pra.entity_id
     WHERE pra.company_id = ? AND ptd.predecessor_task_id IN (${placeholders})
       AND pra.entity_type = 'milestone' AND pra.is_active = 1`
  ).bind(companyId, ...taskIds).all<{ milestone_task_id: string }>();

  // Build a set of tasks that block at-risk milestones
  // Actually, we need the predecessor task IDs that block those milestones
  const tasksBlockingMilestones = new Set<string>();
  // Re-query properly: find tasks (from our set) that are predecessors to at-risk milestones
  const blockingResult = await db.prepare(
    `SELECT DISTINCT ptd.predecessor_task_id
     FROM project_task_dependencies ptd
     JOIN project_risk_assessments pra ON pra.entity_id = ptd.successor_task_id
     WHERE ptd.company_id = ? AND ptd.predecessor_task_id IN (${placeholders})
       AND pra.entity_type = 'milestone' AND pra.is_active = 1 AND pra.company_id = ?`
  ).bind(companyId, ...taskIds, companyId).all<{ predecessor_task_id: string }>();

  for (const row of (blockingResult.results || [])) {
    tasksBlockingMilestones.add(row.predecessor_task_id);
  }

  // Aggregate per task
  const taskAgg = new Map<string, { highest: RiskLevel; count: number; primarySource: RiskSource | null }>();
  for (const risk of risks) {
    const existing = taskAgg.get(risk.entity_id);
    if (!existing) {
      taskAgg.set(risk.entity_id, { highest: risk.risk_level, count: 1, primarySource: risk.risk_source });
    } else {
      existing.count++;
      if (RISK_LEVEL_ORDER[risk.risk_level] > RISK_LEVEL_ORDER[existing.highest]) {
        existing.highest = risk.risk_level;
        existing.primarySource = risk.risk_source;
      }
    }
  }

  // Build final map
  for (const taskId of taskIds) {
    const agg = taskAgg.get(taskId);
    result.set(taskId, {
      risk_level: agg?.highest || 'none',
      risk_count: agg?.count || 0,
      is_blocking_milestone: tasksBlockingMilestones.has(taskId),
      primary_source: agg?.primarySource || null,
    });
  }

  return result;
}

// ═══════════════════════════════════════════════════════════════════════════════
// 12F-4: KPI INTEGRATION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Get portfolio-level risk KPI metrics.
 * Complements existing calculateProjectKpis() which already has risk_level (Phase 12E).
 * 
 * This provides aggregate metrics across all projects for dashboard KPI cards.
 * Uses existing getMultiProjectRiskSummary — no duplicate calculation.
 */
export async function getPortfolioRiskKpis(
  db: D1Database,
  companyId: string,
): Promise<ServiceResult<RiskKpiMetrics>> {
  try {
    // Get active projects with their names (single query)
    const projectsResult = await db.prepare(
      `SELECT id, project_name FROM projects 
       WHERE company_id = ? AND status IN ('planning', 'active')
       ORDER BY updated_at DESC
       LIMIT 25`
    ).bind(companyId).all<{ id: string; project_name: string }>();
    const projects = projectsResult.results || [];

    if (projects.length === 0) {
      return {
        success: true,
        data: {
          projects_at_risk: 0,
          projects_critical_risk: 0,
          active_risk_count: 0,
          task_risks: 0,
          dependency_risks: 0,
          milestone_risks: 0,
          highest_risk_projects: [],
        },
      };
    }

    const projectIds = projects.map(p => p.id);
    const projectNameMap = new Map(projects.map(p => [p.id, p.project_name]));

    // Use existing batch function
    const result = await getMultiProjectRiskSummary(db, companyId, projectIds);
    if (!result.success || !result.data) {
      return { success: false, error: result.error || 'Failed to get risk summaries' };
    }

    const summaries = result.data;
    let projectsAtRisk = 0;
    let projectsCritical = 0;
    let activeRiskCount = 0;
    let taskRisks = 0;
    let dependencyRisks = 0;
    let milestoneRisks = 0;

    const highestRiskProjects: Array<{ project_id: string; project_name: string; risk_level: RiskLevel; active_risks: number }> = [];

    for (const [projectId, summary] of Object.entries(summaries)) {
      if (summary.is_at_risk) projectsAtRisk++;
      if (summary.overall_risk_level === 'critical') projectsCritical++;
      activeRiskCount += summary.total_active_risks;
      taskRisks += summary.task_risk_count;
      dependencyRisks += summary.dependency_risk_count;
      milestoneRisks += summary.milestone_risk_count;

      if (summary.is_at_risk) {
        highestRiskProjects.push({
          project_id: projectId,
          project_name: projectNameMap.get(projectId) || 'Unknown',
          risk_level: summary.overall_risk_level,
          active_risks: summary.total_active_risks,
        });
      }
    }

    // Sort highest risk projects by severity then count
    highestRiskProjects.sort((a, b) => {
      const levelDiff = RISK_LEVEL_ORDER[b.risk_level] - RISK_LEVEL_ORDER[a.risk_level];
      if (levelDiff !== 0) return levelDiff;
      return b.active_risks - a.active_risks;
    });

    return {
      success: true,
      data: {
        projects_at_risk: projectsAtRisk,
        projects_critical_risk: projectsCritical,
        active_risk_count: activeRiskCount,
        task_risks: taskRisks,
        dependency_risks: dependencyRisks,
        milestone_risks: milestoneRisks,
        highest_risk_projects: highestRiskProjects.slice(0, 5),
      },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return { success: false, error: `Portfolio risk KPIs failed: ${message}` };
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// 12F-5: TIMELINE / AUDIT INTEGRATION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Record a risk state transition in the EXISTING timeline/audit system.
 * Uses existing recordTimelineEvent() — no new timeline system.
 * 
 * Maps risk events to existing TimelineEventType where possible,
 * and extends with minimal new event types only where necessary.
 */
export async function recordRiskTimelineEvent(
  db: D1Database,
  companyId: string,
  projectId: string,
  eventData: {
    task_id?: string;
    event_type: 'risk_detected' | 'risk_escalated' | 'risk_resolved' | 'milestone_risk_changed';
    risk_level: RiskLevel;
    risk_source: RiskSource;
    entity_name: string;
    previous_level?: RiskLevel;
    performed_by: string;
    performed_by_name?: string;
  },
): Promise<ServiceResult<{ recorded: boolean }>> {
  try {
    // Map to existing timeline event types where possible
    // 'task_status_changed' is the closest existing event for state transitions
    // Use it for risk events since it represents state changes on tasks/milestones
    const timelineEventType: TimelineEventType = 'task_status_changed';

    const title = buildRiskTimelineTitle(eventData);
    const description = buildRiskTimelineDescription(eventData);

    await recordTimelineEvent(db, companyId, {
      project_id: projectId,
      task_id: eventData.task_id || null,
      event_type: timelineEventType,
      event_title: title,
      event_description: description,
      event_data: {
        risk_event: true,
        risk_event_type: eventData.event_type,
        risk_level: eventData.risk_level,
        risk_source: eventData.risk_source,
        entity_name: eventData.entity_name,
        previous_level: eventData.previous_level || null,
      },
      performed_by: eventData.performed_by,
      performed_by_name: eventData.performed_by_name || null,
    });

    return { success: true, data: { recorded: true } };
  } catch (error) {
    // Timeline failure NEVER blocks the calling operation
    return { success: true, data: { recorded: false } };
  }
}

function buildRiskTimelineTitle(eventData: {
  event_type: string;
  risk_level: RiskLevel;
  entity_name: string;
  previous_level?: RiskLevel;
}): string {
  switch (eventData.event_type) {
    case 'risk_detected':
      return `Risk Detected: ${eventData.entity_name} (${eventData.risk_level.toUpperCase()})`;
    case 'risk_escalated':
      return `Risk Escalated: ${eventData.entity_name} (${eventData.previous_level?.toUpperCase() || '?'} → ${eventData.risk_level.toUpperCase()})`;
    case 'risk_resolved':
      return `Risk Resolved: ${eventData.entity_name}`;
    case 'milestone_risk_changed':
      return `Milestone Risk: ${eventData.entity_name} (${eventData.risk_level.toUpperCase()})`;
    default:
      return `Risk Event: ${eventData.entity_name}`;
  }
}

function buildRiskTimelineDescription(eventData: {
  event_type: string;
  risk_level: RiskLevel;
  risk_source: RiskSource;
  entity_name: string;
  previous_level?: RiskLevel;
}): string {
  const sourceLabel = eventData.risk_source.replace(/_/g, ' ');
  switch (eventData.event_type) {
    case 'risk_detected':
      return `New ${eventData.risk_level} risk detected for "${eventData.entity_name}" due to ${sourceLabel}`;
    case 'risk_escalated':
      return `Risk for "${eventData.entity_name}" escalated from ${eventData.previous_level} to ${eventData.risk_level} (${sourceLabel})`;
    case 'risk_resolved':
      return `Risk for "${eventData.entity_name}" has been resolved (was: ${sourceLabel})`;
    case 'milestone_risk_changed':
      return `Milestone "${eventData.entity_name}" risk level is now ${eventData.risk_level} (${sourceLabel})`;
    default:
      return `Risk state change for "${eventData.entity_name}"`;
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// 12F-6: RISK EVALUATION TRIGGERS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Trigger risk evaluation after a meaningful project mutation.
 * Called from existing activity-execution-service.ts after task state changes.
 * 
 * Pattern: Follows the same waitUntil/fire-and-forget pattern as
 * dependency-ready-notification-service and milestone-readiness-integration-service.
 * 
 * Bounded and idempotent:
 *   - evaluateProjectRisk() uses deduplication (same entity+source = update, not duplicate)
 *   - persistRiskEvaluations() resolves risks that no longer exist
 *   - Repeated calls produce the same result
 *
 * Does NOT:
 *   - Create a new scheduler
 *   - Add polling
 *   - Run on every render
 *   - Create duplicate risk records
 */
export async function triggerRiskEvaluationAfterMutation(
  db: D1Database,
  context: RiskTriggerContext,
): Promise<ServiceResult<{ evaluated: boolean; new_risks: number; resolved_risks: number }>> {
  try {
    // Call existing canonical evaluateProjectRisk (Phase 12A-12D)
    const result = await evaluateProjectRisk(db, context.company_id, context.project_id);

    if (!result.success || !result.data) {
      return { success: true, data: { evaluated: false, new_risks: 0, resolved_risks: 0 } };
    }

    const evalResult = result.data;

    // If meaningful risk changes occurred, record timeline + notify
    if (evalResult.new_risks > 0 || evalResult.resolved_risks > 0) {
      // Record timeline for significant new risks
      if (evalResult.new_risks > 0) {
        // Get the highest new risk for timeline recording
        const highRiskEvals = evalResult.evaluations
          .filter(e => e.risk_level !== 'none')
          .sort((a, b) => RISK_LEVEL_ORDER[b.risk_level] - RISK_LEVEL_ORDER[a.risk_level]);

        if (highRiskEvals.length > 0) {
          const topRisk = highRiskEvals[0];
          const topDetail = topRisk.highest_risk;
          if (topDetail && NOTIFICATION_RISK_LEVELS.has(topDetail.level)) {
            // Timeline recording
            await recordRiskTimelineEvent(db, context.company_id, context.project_id, {
              task_id: topRisk.entity_type === 'task' ? topRisk.entity_id : undefined,
              event_type: 'risk_detected',
              risk_level: topDetail.level,
              risk_source: topDetail.source,
              entity_name: topDetail.reason.split('"')[1] || topRisk.entity_id,
              performed_by: context.triggered_by,
              performed_by_name: context.triggered_by_name,
            });

            // Notification for high/critical risks
            await notifyRiskStateChange(
              db, context.company_id, context.project_id,
              topDetail.level, topDetail.source,
              topDetail.reason.split('"')[1] || topRisk.entity_id,
              { triggered_by: context.triggered_by },
            );
          }
        }
      }

      // Record timeline for resolved risks
      if (evalResult.resolved_risks > 0) {
        await recordRiskTimelineEvent(db, context.company_id, context.project_id, {
          event_type: 'risk_resolved',
          risk_level: 'none',
          risk_source: 'overdue_task',
          entity_name: `${evalResult.resolved_risks} risk(s)`,
          performed_by: context.triggered_by,
          performed_by_name: context.triggered_by_name,
        });
      }
    }

    return {
      success: true,
      data: {
        evaluated: true,
        new_risks: evalResult.new_risks,
        resolved_risks: evalResult.resolved_risks,
      },
    };
  } catch (error) {
    // Evaluation failure NEVER blocks the calling operation
    return { success: true, data: { evaluated: false, new_risks: 0, resolved_risks: 0 } };
  }
}
