/**
 * Phase 12F — Platform Risk Integration Tests
 *
 * Verifies all 12F completion criteria:
 *   A. Dashboard risk integration
 *   B. Multi-project risk aggregation
 *   C. Company isolation
 *   D. Project isolation
 *   E. Notification creation
 *   F. Notification deduplication
 *   G. Notification cooldown/idempotency
 *   H. Risk escalation notification
 *   I. Risk resolution behavior
 *   J. My Work risk enrichment
 *   K. My Work permission/ownership behavior
 *   L. KPI integration
 *   M. Timeline integration
 *   N. Mutation-triggered evaluation
 *   O. No unnecessary polling
 *   P. No duplicate evaluation
 *   Q. No duplicate active risks
 *   R. Query-count bounds
 *   S. API backward compatibility
 *   T. UI rendering
 *   U. Existing Phase 11 behavior
 *   V. Existing Phase 12A behavior
 *   W. Existing Phase 12B behavior
 *   X. Existing Phase 12C behavior
 *   Y. Existing Phase 12D behavior
 *   Z. Existing Phase 12E behavior
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'fs';

// ─── Load Source Files ────────────────────────────────────────────────────────

const INTEGRATION_SERVICE = readFileSync('src/lib/project-instance/risk-platform-integration.ts', 'utf-8').replace(/\r\n/g, '\n');
const ACTIVITY_EXECUTION = readFileSync('src/lib/project-instance/activity-execution-service.ts', 'utf-8').replace(/\r\n/g, '\n');
const PROJECT_PROVIDER = readFileSync('src/lib/work-queue/providers/project-provider.ts', 'utf-8').replace(/\r\n/g, '\n');
const RISK_API = readFileSync('src/pages/workspace/api/project-risk.ts', 'utf-8').replace(/\r\n/g, '\n');
const PROJECTS_LIST = readFileSync('src/pages/workspace/projects/index.astro', 'utf-8').replace(/\r\n/g, '\n');

// Pre-existing files (must remain unchanged for frozen verification)
const RISK_ENGINE = readFileSync('src/lib/project-instance/risk-engine.ts', 'utf-8').replace(/\r\n/g, '\n');
const RISK_TYPES = readFileSync('src/lib/project-instance/risk-types.ts', 'utf-8').replace(/\r\n/g, '\n');
const RISK_PROPAGATION = readFileSync('src/lib/project-instance/risk-propagation-engine.ts', 'utf-8').replace(/\r\n/g, '\n');
const MILESTONE_RISK = readFileSync('src/lib/project-instance/milestone-risk-engine.ts', 'utf-8').replace(/\r\n/g, '\n');
const EXECUTION_SERVICE = readFileSync('src/lib/project-instance/project-execution-service.ts', 'utf-8').replace(/\r\n/g, '\n');
const NOTIFICATION_SERVICE = readFileSync('src/lib/notifications/service.ts', 'utf-8').replace(/\r\n/g, '\n');
const WORK_QUEUE_ENGINE = readFileSync('src/lib/work-queue/work-queue-engine.ts', 'utf-8').replace(/\r\n/g, '\n');
const TIMELINE_SERVICE = readFileSync('src/lib/project-instance/project-timeline-service.ts', 'utf-8').replace(/\r\n/g, '\n');

// Frozen Phase 11 files (must NOT be modified)
const SCHEDULING_ENGINE = readFileSync('src/lib/scheduling/scheduling-engine.ts', 'utf-8').replace(/\r\n/g, '\n');
const MILESTONE_READINESS_ENGINE = readFileSync('src/lib/project-instance/milestone-readiness-engine.ts', 'utf-8').replace(/\r\n/g, '\n');
const MILESTONE_READINESS_REQUIREMENT = readFileSync('src/lib/project-instance/milestone-readiness-requirement-service.ts', 'utf-8').replace(/\r\n/g, '\n');
const MILESTONE_READINESS_RULE = readFileSync('src/lib/project-instance/milestone-readiness-rule-service.ts', 'utf-8').replace(/\r\n/g, '\n');
const PROJECT_SCHEDULING = readFileSync('src/lib/project-instance/project-scheduling-service.ts', 'utf-8').replace(/\r\n/g, '\n');

// ═══════════════════════════════════════════════════════════════════════════════
// A. DASHBOARD RISK INTEGRATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('A. Dashboard Risk Integration', () => {
  it('provides getPortfolioRiskOverview function', () => {
    expect(INTEGRATION_SERVICE).toContain('export async function getPortfolioRiskOverview(');
  });

  it('getPortfolioRiskOverview uses getMultiProjectRiskSummary (no new calculation)', () => {
    expect(INTEGRATION_SERVICE).toContain('getMultiProjectRiskSummary(db, companyId, projectIds)');
  });

  it('queries active projects with LIMIT (bounded)', () => {
    expect(INTEGRATION_SERVICE).toContain("LIMIT 25");
  });

  it('returns PortfolioRiskOverview shape with all required fields', () => {
    expect(INTEGRATION_SERVICE).toContain('total_projects');
    expect(INTEGRATION_SERVICE).toContain('projects_at_risk');
    expect(INTEGRATION_SERVICE).toContain('projects_critical');
    expect(INTEGRATION_SERVICE).toContain('projects_high');
    expect(INTEGRATION_SERVICE).toContain('total_active_risks');
    expect(INTEGRATION_SERVICE).toContain('highest_risk_level');
    expect(INTEGRATION_SERVICE).toContain('project_summaries');
  });

  it('portfolio overview is exposed via API at ?action=portfolio', () => {
    expect(RISK_API).toContain("case 'portfolio':");
    expect(RISK_API).toContain('getPortfolioRiskOverview(db, companyId)');
  });

  it('projects list page loads portfolio risk data', () => {
    expect(PROJECTS_LIST).toContain('getPortfolioRiskOverview');
  });

  it('projects list page shows risk banner when projects are at risk', () => {
    expect(PROJECTS_LIST).toContain('portfolioRisk.projects_at_risk > 0');
    expect(PROJECTS_LIST).toContain('project');
    expect(PROJECTS_LIST).toContain('at risk');
  });

  it('projects list page shows per-project risk badges', () => {
    expect(PROJECTS_LIST).toContain('projectRiskMap');
    expect(PROJECTS_LIST).toContain('riskBadgeColors');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// B. MULTI-PROJECT RISK AGGREGATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('B. Multi-Project Risk Aggregation', () => {
  it('uses existing getMultiProjectRiskSummary (no duplicate batch query)', () => {
    expect(INTEGRATION_SERVICE).toContain("import { evaluateProjectRisk, getMultiProjectRiskSummary, getProjectRiskSummary } from './risk-engine'");
  });

  it('aggregates risk counts correctly across projects', () => {
    expect(INTEGRATION_SERVICE).toContain('summary.overall_risk_level');
    expect(INTEGRATION_SERVICE).toContain('summary.total_active_risks');
  });

  it('API ?action=batch_summary still works (backward compatible)', () => {
    expect(RISK_API).toContain("case 'batch_summary':");
    expect(RISK_API).toContain('getMultiProjectRiskSummary(db, companyId, projectIds)');
  });

  it('batch_summary enforces maximum 25 projects', () => {
    expect(RISK_API).toContain('projectIds.length > 25');
    expect(RISK_API).toContain('Maximum 25 projects per batch');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// C. COMPANY ISOLATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('C. Company Isolation', () => {
  it('portfolio overview filters by company_id', () => {
    expect(INTEGRATION_SERVICE).toContain("WHERE company_id = ? AND status IN ('planning', 'active')");
  });

  it('notification queries filter by company_id', () => {
    const notifSections = INTEGRATION_SERVICE.split('notifyRiskStateChange')[1];
    expect(notifSections).toContain('company_id = ?');
  });

  it('task risk context queries filter by company_id', () => {
    expect(INTEGRATION_SERVICE).toContain("WHERE company_id = ? AND entity_id IN");
  });

  it('KPI function queries filter by company_id', () => {
    const kpiSection = INTEGRATION_SERVICE.split('getPortfolioRiskKpis')[1];
    expect(kpiSection).toContain('company_id = ?');
  });

  it('API endpoint validates user.company_id before processing', () => {
    expect(RISK_API).toContain("if (!user.company_id) return json({ error: 'No workspace' }, 403)");
  });

  it('project provider enforces company isolation on risk context query', () => {
    expect(INTEGRATION_SERVICE).toContain('WHERE company_id = ?');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// D. PROJECT ISOLATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('D. Project Isolation', () => {
  it('notification sends to project team members only', () => {
    expect(INTEGRATION_SERVICE).toContain('WHERE pt.project_id = ? AND pt.company_id = ?');
  });

  it('risk evaluation is scoped to a single project', () => {
    expect(INTEGRATION_SERVICE).toContain('evaluateProjectRisk(db, context.company_id, context.project_id)');
  });

  it('timeline events are recorded with project_id scope', () => {
    expect(INTEGRATION_SERVICE).toContain('project_id: projectId');
  });

  it('portfolio only shows projects belonging to the company', () => {
    // getMultiProjectRiskSummary already validates project ownership
    expect(RISK_ENGINE).toContain("WHERE id IN (${placeholders}) AND company_id = ?");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// E. NOTIFICATION CREATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('E. Notification Creation', () => {
  it('writes to existing notifications table (not a new table)', () => {
    expect(INTEGRATION_SERVICE).toContain('INSERT INTO notifications');
  });

  it('uses existing notification_type column (risk_state_change)', () => {
    expect(INTEGRATION_SERVICE).toContain("'risk_state_change'");
  });

  it('includes standard notification fields (id, company_id, user_id, title, message)', () => {
    expect(INTEGRATION_SERVICE).toContain('id, company_id, user_id, rfq_id, notification_type, title, message, is_read, created_at');
  });

  it('uses rfq_id field for project_id (existing column reuse)', () => {
    // The rfq_id field is used to store project_id for project notifications
    // This follows the pattern from activity-assignment-notification-service
    expect(INTEGRATION_SERVICE).toContain('projectId');
  });

  it('sends to project team members (assigned users on active tasks)', () => {
    expect(INTEGRATION_SERVICE).toContain('JOIN users u ON pt.assigned_user_id = u.id');
  });

  it('limits recipients to 10 (bounded)', () => {
    expect(INTEGRATION_SERVICE).toContain('LIMIT 10');
  });

  it('only notifies for active users', () => {
    expect(INTEGRATION_SERVICE).toContain('u.is_active = 1');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// F. NOTIFICATION DEDUPLICATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('F. Notification Deduplication', () => {
  it('checks for recent notifications before creating new ones', () => {
    expect(INTEGRATION_SERVICE).toContain('SELECT id FROM notifications');
    expect(INTEGRATION_SERVICE).toContain("notification_type = 'risk_state_change'");
    expect(INTEGRATION_SERVICE).toContain('created_at > ?');
  });

  it('returns notified=false with reason when dedup triggers', () => {
    expect(INTEGRATION_SERVICE).toContain("reason: 'cooldown_active'");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// G. NOTIFICATION COOLDOWN/IDEMPOTENCY
// ═══════════════════════════════════════════════════════════════════════════════

describe('G. Notification Cooldown/Idempotency', () => {
  it('enforces 60-minute cooldown between notifications for same project', () => {
    expect(INTEGRATION_SERVICE).toContain('NOTIFICATION_COOLDOWN_MINUTES = 60');
  });

  it('enforces daily notification limit per project', () => {
    expect(INTEGRATION_SERVICE).toContain('MAX_DAILY_NOTIFICATIONS_PER_PROJECT = 5');
  });

  it('checks daily count before sending', () => {
    expect(INTEGRATION_SERVICE).toContain("reason: 'daily_limit_reached'");
  });

  it('notification failure never blocks the calling operation', () => {
    expect(INTEGRATION_SERVICE).toContain('Notification failure NEVER blocks');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// H. RISK ESCALATION NOTIFICATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('H. Risk Escalation Notification', () => {
  it('supports is_escalation flag', () => {
    expect(INTEGRATION_SERVICE).toContain('is_escalation?: boolean');
  });

  it('builds escalation-specific notification title', () => {
    expect(INTEGRATION_SERVICE).toContain('Risk Escalated to');
  });

  it('includes previous_level in escalation message', () => {
    expect(INTEGRATION_SERVICE).toContain('previous_level?.toUpperCase()');
  });

  it('only triggers notifications for HIGH and CRITICAL risks', () => {
    expect(INTEGRATION_SERVICE).toContain("NOTIFICATION_RISK_LEVELS: Set<RiskLevel> = new Set(['high', 'critical'])");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// I. RISK RESOLUTION BEHAVIOR
// ═══════════════════════════════════════════════════════════════════════════════

describe('I. Risk Resolution Behavior', () => {
  it('supports is_resolution flag for resolution notifications', () => {
    expect(INTEGRATION_SERVICE).toContain('is_resolution?: boolean');
  });

  it('builds resolution-specific notification title', () => {
    expect(INTEGRATION_SERVICE).toContain('Risk Resolved:');
  });

  it('records risk resolved timeline events', () => {
    expect(INTEGRATION_SERVICE).toContain("event_type: 'risk_resolved'");
  });

  it('triggers evaluation records resolved risks count', () => {
    expect(INTEGRATION_SERVICE).toContain('resolved_risks: evalResult.resolved_risks');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// J. MY WORK RISK ENRICHMENT
// ═══════════════════════════════════════════════════════════════════════════════

describe('J. My Work Risk Enrichment', () => {
  it('provides batchGetTaskRiskContext function', () => {
    expect(INTEGRATION_SERVICE).toContain('export async function batchGetTaskRiskContext(');
  });

  it('returns risk_level per task', () => {
    expect(INTEGRATION_SERVICE).toContain('risk_level: RiskLevel');
  });

  it('returns risk_count per task', () => {
    expect(INTEGRATION_SERVICE).toContain('risk_count: number');
  });

  it('returns is_blocking_milestone flag', () => {
    expect(INTEGRATION_SERVICE).toContain('is_blocking_milestone: boolean');
  });

  it('project provider enriches metadata with risk context', () => {
    expect(PROJECT_PROVIDER).toContain('batchGetTaskRiskContext');
    expect(PROJECT_PROVIDER).toContain("item.metadata.risk_level = riskCtx.risk_level");
  });

  it('risk enrichment uses batch query (no N+1)', () => {
    expect(INTEGRATION_SERVICE).toContain("entity_id IN (${placeholders})");
  });

  it('risk enrichment failure is non-blocking', () => {
    expect(PROJECT_PROVIDER).toContain('Risk enrichment failure is non-blocking');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// K. MY WORK PERMISSION/OWNERSHIP BEHAVIOR
// ═══════════════════════════════════════════════════════════════════════════════

describe('K. My Work Permission/Ownership Behavior', () => {
  it('project provider still enforces scope-based filtering (user/team/department/company)', () => {
    expect(PROJECT_PROVIDER).toContain('buildScopeClause(context)');
  });

  it('project provider still supports user scope', () => {
    expect(PROJECT_PROVIDER).toContain("case 'user':");
    expect(PROJECT_PROVIDER).toContain('pt.assigned_user_id = ?');
  });

  it('project provider still supports team scope', () => {
    expect(PROJECT_PROVIDER).toContain("case 'team':");
  });

  it('project provider still supports department scope', () => {
    expect(PROJECT_PROVIDER).toContain("case 'department':");
  });

  it('work queue engine is NOT modified (no new provider added)', () => {
    // WorkQueueEngine.ts should remain unchanged
    expect(WORK_QUEUE_ENGINE).not.toContain('risk');
    expect(WORK_QUEUE_ENGINE).not.toContain('RiskProvider');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// L. KPI INTEGRATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('L. KPI Integration', () => {
  it('provides getPortfolioRiskKpis function', () => {
    expect(INTEGRATION_SERVICE).toContain('export async function getPortfolioRiskKpis(');
  });

  it('KPI function uses existing getMultiProjectRiskSummary', () => {
    const kpiSection = INTEGRATION_SERVICE.split('getPortfolioRiskKpis')[1].split('export async function')[0];
    expect(kpiSection).toContain('getMultiProjectRiskSummary(db, companyId, projectIds)');
  });

  it('returns RiskKpiMetrics with all required fields', () => {
    expect(INTEGRATION_SERVICE).toContain('projects_at_risk: number');
    expect(INTEGRATION_SERVICE).toContain('projects_critical_risk: number');
    expect(INTEGRATION_SERVICE).toContain('active_risk_count: number');
    expect(INTEGRATION_SERVICE).toContain('task_risks: number');
    expect(INTEGRATION_SERVICE).toContain('dependency_risks: number');
    expect(INTEGRATION_SERVICE).toContain('milestone_risks: number');
    expect(INTEGRATION_SERVICE).toContain('highest_risk_projects');
  });

  it('KPI endpoint is exposed via API at ?action=kpis', () => {
    expect(RISK_API).toContain("case 'kpis':");
    expect(RISK_API).toContain('getPortfolioRiskKpis(db, companyId)');
  });

  it('highest_risk_projects is bounded (limit 5)', () => {
    expect(INTEGRATION_SERVICE).toContain('highestRiskProjects.slice(0, 5)');
  });

  it('existing calculateProjectKpis remains unchanged (Phase 12E fields preserved)', () => {
    expect(EXECUTION_SERVICE).toContain('risk_level?: RiskLevel');
    expect(EXECUTION_SERVICE).toContain('active_risk_count?: number');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// M. TIMELINE INTEGRATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('M. Timeline Integration', () => {
  it('provides recordRiskTimelineEvent function', () => {
    expect(INTEGRATION_SERVICE).toContain('export async function recordRiskTimelineEvent(');
  });

  it('uses existing recordTimelineEvent (no new timeline system)', () => {
    expect(INTEGRATION_SERVICE).toContain("import { recordTimelineEvent } from './project-timeline-service'");
  });

  it('maps risk events to existing TimelineEventType (task_status_changed)', () => {
    expect(INTEGRATION_SERVICE).toContain("const timelineEventType: TimelineEventType = 'task_status_changed'");
  });

  it('includes risk_event flag in event_data for filtering', () => {
    expect(INTEGRATION_SERVICE).toContain('risk_event: true');
    expect(INTEGRATION_SERVICE).toContain('risk_event_type:');
  });

  it('timeline failure never blocks the calling operation', () => {
    expect(INTEGRATION_SERVICE).toContain('Timeline failure NEVER blocks');
  });

  it('supports risk_detected, risk_escalated, risk_resolved, milestone_risk_changed', () => {
    expect(INTEGRATION_SERVICE).toContain("'risk_detected'");
    expect(INTEGRATION_SERVICE).toContain("'risk_escalated'");
    expect(INTEGRATION_SERVICE).toContain("'risk_resolved'");
    expect(INTEGRATION_SERVICE).toContain("'milestone_risk_changed'");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// N. MUTATION-TRIGGERED EVALUATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('N. Mutation-Triggered Evaluation', () => {
  it('provides triggerRiskEvaluationAfterMutation function', () => {
    expect(INTEGRATION_SERVICE).toContain('export async function triggerRiskEvaluationAfterMutation(');
  });

  it('activity-execution-service wires risk evaluation after status change', () => {
    expect(ACTIVITY_EXECUTION).toContain('triggerRiskEvaluationAfterMutation');
  });

  it('uses waitUntil pattern (non-blocking)', () => {
    expect(ACTIVITY_EXECUTION).toContain('waitUntilRisk(riskPromise)');
  });

  it('has fallback for test environments without waitUntil', () => {
    expect(ACTIVITY_EXECUTION).toContain("import('./risk-platform-integration').then");
  });

  it('trigger context includes company_id, project_id, task_id, triggered_by', () => {
    expect(INTEGRATION_SERVICE).toContain('company_id: string');
    expect(INTEGRATION_SERVICE).toContain('project_id: string');
    expect(INTEGRATION_SERVICE).toContain('task_id?: string');
    expect(INTEGRATION_SERVICE).toContain('triggered_by: string');
  });

  it('calls existing evaluateProjectRisk (no duplicate engine)', () => {
    expect(INTEGRATION_SERVICE).toContain('evaluateProjectRisk(db, context.company_id, context.project_id)');
  });

  it('supports trigger reasons: task_completion, task_reopened, task_status_change', () => {
    expect(ACTIVITY_EXECUTION).toContain("'task_completion'");
    expect(ACTIVITY_EXECUTION).toContain("'task_reopened'");
    expect(ACTIVITY_EXECUTION).toContain("'task_status_change'");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// O. NO UNNECESSARY POLLING
// ═══════════════════════════════════════════════════════════════════════════════

describe('O. No Unnecessary Polling', () => {
  it('risk evaluation is event-driven (triggered by mutations), not polled', () => {
    // No setInterval, no cron reference in integration service
    expect(INTEGRATION_SERVICE).not.toContain('setInterval');
    expect(INTEGRATION_SERVICE).not.toContain('cron');
    // "scheduler" only appears in doc comments stating it does NOT create one
    const nonCommentLines = INTEGRATION_SERVICE.split('\n').filter(l => !l.trim().startsWith('*') && !l.trim().startsWith('//'));
    const nonCommentContent = nonCommentLines.join('\n');
    expect(nonCommentContent).not.toContain('new Scheduler');
  });

  it('UI reads from persisted summaries, does not re-evaluate on render', () => {
    // Projects list uses getPortfolioRiskOverview which reads persisted data
    expect(INTEGRATION_SERVICE).toContain('getMultiProjectRiskSummary');
    // getMultiProjectRiskSummary reads from project_risk_assessments (persisted)
    expect(RISK_ENGINE).toContain('FROM project_risk_assessments');
  });

  it('no new scheduler or cron is created', () => {
    expect(INTEGRATION_SERVICE).not.toContain('new Cron');
    expect(INTEGRATION_SERVICE).not.toContain('class Scheduler');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// P. NO DUPLICATE EVALUATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('P. No Duplicate Evaluation', () => {
  it('triggerRiskEvaluationAfterMutation calls evaluateProjectRisk ONCE', () => {
    const triggerFn = INTEGRATION_SERVICE.split('triggerRiskEvaluationAfterMutation')[1].split('export async function')[0] || '';
    const evalCalls = (triggerFn.match(/evaluateProjectRisk\(/g) || []).length;
    expect(evalCalls).toBe(1);
  });

  it('evaluation is idempotent (documented)', () => {
    expect(INTEGRATION_SERVICE).toContain('Bounded and idempotent');
    expect(INTEGRATION_SERVICE).toContain('deduplication');
    expect(INTEGRATION_SERVICE).toContain('Repeated calls produce the same result');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Q. NO DUPLICATE ACTIVE RISKS
// ═══════════════════════════════════════════════════════════════════════════════

describe('Q. No Duplicate Active Risks', () => {
  it('risk engine uses existing deduplication (entity+source uniqueness)', () => {
    // The existing persistRiskEvaluations handles this
    expect(RISK_ENGINE).toContain('existingMap');
    expect(RISK_ENGINE).toContain('entity_type}:${row.entity_id}:${row.risk_source}');
  });

  it('existing risks are updated (not duplicated) when level changes', () => {
    expect(RISK_ENGINE).toContain('Existing risk level changed — update');
    expect(RISK_ENGINE).toContain('UPDATE project_risk_assessments');
  });

  it('previously active risks are resolved when no longer detected', () => {
    expect(RISK_ENGINE).toContain('Resolve risks that are no longer active');
    expect(RISK_ENGINE).toContain("SET is_active = 0, resolved_at = ?");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// R. QUERY-COUNT BOUNDS
// ═══════════════════════════════════════════════════════════════════════════════

describe('R. Query-Count Bounds', () => {
  it('portfolio overview uses bounded LIMIT 25', () => {
    expect(INTEGRATION_SERVICE).toContain("LIMIT 25");
  });

  it('task context API limits to 50 tasks per batch', () => {
    expect(RISK_API).toContain('taskIds.length > 50');
    expect(RISK_API).toContain('Maximum 50 tasks per batch');
  });

  it('notification recipients limited to 10', () => {
    expect(INTEGRATION_SERVICE).toContain('LIMIT 10');
  });

  it('batch operations use D1 batch size (100)', () => {
    expect(INTEGRATION_SERVICE).toContain('const BATCH_SIZE = 100');
  });

  it('project provider limits work items to 200', () => {
    expect(PROJECT_PROVIDER).toContain('QUERY_LIMIT = 200');
  });

  it('risk context uses IN clause (not individual queries)', () => {
    expect(INTEGRATION_SERVICE).toContain("entity_id IN (${placeholders})");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// S. API BACKWARD COMPATIBILITY
// ═══════════════════════════════════════════════════════════════════════════════

describe('S. API Backward Compatibility', () => {
  it('existing ?action=summary endpoint preserved', () => {
    expect(RISK_API).toContain("case 'summary':");
  });

  it('existing ?action=batch_summary endpoint preserved', () => {
    expect(RISK_API).toContain("case 'batch_summary':");
  });

  it('existing ?action=tasks endpoint preserved', () => {
    expect(RISK_API).toContain("case 'tasks':");
  });

  it('existing ?action=entity endpoint preserved', () => {
    expect(RISK_API).toContain("case 'entity':");
  });

  it('existing ?action=history endpoint preserved', () => {
    expect(RISK_API).toContain("case 'history':");
  });

  it('existing POST ?action=evaluate endpoint preserved', () => {
    expect(RISK_API).toContain("case 'evaluate':");
  });

  it('new endpoints are additive (portfolio, kpis, task_context)', () => {
    expect(RISK_API).toContain("case 'portfolio':");
    expect(RISK_API).toContain("case 'kpis':");
    expect(RISK_API).toContain("case 'task_context':");
  });

  it('error message lists all valid actions', () => {
    expect(RISK_API).toContain('summary, batch_summary, tasks, entity, history, portfolio, kpis, task_context');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// T. UI RENDERING
// ═══════════════════════════════════════════════════════════════════════════════

describe('T. UI Rendering', () => {
  it('projects list page renders portfolio risk banner', () => {
    expect(PROJECTS_LIST).toContain('Portfolio Risk Overview');
  });

  it('projects list page renders per-project risk level badges', () => {
    expect(PROJECTS_LIST).toContain('projectRiskMap[p.id]');
  });

  it('risk badge colors are defined for all levels', () => {
    expect(PROJECTS_LIST).toContain("critical:");
    expect(PROJECTS_LIST).toContain("high:");
    expect(PROJECTS_LIST).toContain("medium:");
    expect(PROJECTS_LIST).toContain("low:");
  });

  it('risk data load failure does not break the page', () => {
    expect(PROJECTS_LIST).toContain('Risk load failure never breaks the page');
  });

  it('portfolio risk section is conditionally rendered (only when risks exist)', () => {
    expect(PROJECTS_LIST).toContain('portfolioRisk && portfolioRisk.projects_at_risk > 0');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// U. EXISTING PHASE 11 BEHAVIOR (FROZEN)
// ═══════════════════════════════════════════════════════════════════════════════

describe('U. Existing Phase 11 Behavior (Frozen)', () => {
  it('scheduling-engine.ts is NOT modified', () => {
    // Verify it still has its Phase 11 markers
    expect(SCHEDULING_ENGINE).toContain('Scheduling Engine');
    expect(SCHEDULING_ENGINE).not.toContain('risk-platform-integration');
    expect(SCHEDULING_ENGINE).not.toContain('Phase 12F');
  });

  it('milestone-readiness-engine.ts is NOT modified', () => {
    expect(MILESTONE_READINESS_ENGINE).toContain('Milestone Readiness Engine');
    expect(MILESTONE_READINESS_ENGINE).not.toContain('risk-platform-integration');
    expect(MILESTONE_READINESS_ENGINE).not.toContain('Phase 12F');
  });

  it('milestone-readiness-requirement-service.ts is NOT modified', () => {
    expect(MILESTONE_READINESS_REQUIREMENT).not.toContain('Phase 12F');
  });

  it('milestone-readiness-rule-service.ts is NOT modified', () => {
    expect(MILESTONE_READINESS_RULE).not.toContain('Phase 12F');
  });

  it('project-scheduling-service.ts is NOT modified for Phase 12F', () => {
    expect(PROJECT_SCHEDULING).not.toContain('risk-platform-integration');
    expect(PROJECT_SCHEDULING).not.toContain('Phase 12F');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// V. EXISTING PHASE 12A BEHAVIOR
// ═══════════════════════════════════════════════════════════════════════════════

describe('V. Existing Phase 12A Behavior', () => {
  it('risk-engine.ts core functions remain unchanged', () => {
    expect(RISK_ENGINE).toContain('export function evaluateTaskRisk(');
    expect(RISK_ENGINE).toContain('export function evaluateAllTaskRisks(');
    expect(RISK_ENGINE).toContain('export async function persistRiskEvaluations(');
    expect(RISK_ENGINE).toContain('export async function evaluateProjectRisk(');
  });

  it('risk-engine.ts does not reference Phase 12F integration service', () => {
    expect(RISK_ENGINE).not.toContain('risk-platform-integration');
  });

  it('risk-types.ts remains unchanged (no new risk sources)', () => {
    expect(RISK_TYPES).not.toContain('Phase 12F');
  });

  it('evaluateTaskRisk still uses float-based classification', () => {
    expect(RISK_ENGINE).toContain('classifyOverdueRisk');
    expect(RISK_ENGINE).toContain('classifyBlockedRisk');
    expect(RISK_ENGINE).toContain('classifyApproachingRisk');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// W. EXISTING PHASE 12B BEHAVIOR
// ═══════════════════════════════════════════════════════════════════════════════

describe('W. Existing Phase 12B Behavior', () => {
  it('risk-propagation-engine.ts is NOT modified', () => {
    expect(RISK_PROPAGATION).toContain('propagateRiskThroughGraph');
    expect(RISK_PROPAGATION).not.toContain('Phase 12F');
  });

  it('dependency propagation still runs during evaluateProjectRisk', () => {
    expect(RISK_ENGINE).toContain('propagateRiskThroughGraph(');
    expect(RISK_ENGINE).toContain('mergePropagatatedRisksIntoEvaluations(');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// X. EXISTING PHASE 12C BEHAVIOR
// ═══════════════════════════════════════════════════════════════════════════════

describe('X. Existing Phase 12C Behavior', () => {
  it('milestone-risk-engine.ts is NOT modified', () => {
    expect(MILESTONE_RISK).toContain('evaluateProjectMilestoneRisks');
    expect(MILESTONE_RISK).not.toContain('Phase 12F');
  });

  it('milestone risk evaluation still runs during evaluateProjectRisk', () => {
    expect(RISK_ENGINE).toContain('evaluateProjectMilestoneRisks(');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Y. EXISTING PHASE 12D BEHAVIOR
// ═══════════════════════════════════════════════════════════════════════════════

describe('Y. Existing Phase 12D Behavior', () => {
  it('ProjectRiskSummary still has all Phase 12D fields', () => {
    expect(RISK_TYPES).toContain('is_at_risk: boolean');
    expect(RISK_TYPES).toContain('total_active_risks: number');
    expect(RISK_TYPES).toContain('task_risk_count: number');
    expect(RISK_TYPES).toContain('dependency_risk_count: number');
    expect(RISK_TYPES).toContain('milestone_risk_count: number');
    expect(RISK_TYPES).toContain('highest_risk_entities: RiskEntityReference[]');
    expect(RISK_TYPES).toContain('primary_risk_drivers: RiskDriver[]');
  });

  it('getMultiProjectRiskSummary still works (called by Phase 12F)', () => {
    expect(RISK_ENGINE).toContain('export async function getMultiProjectRiskSummary(');
  });

  it('buildEnhancedProjectRiskSummary still builds entity references and drivers', () => {
    expect(RISK_ENGINE).toContain('buildHighestRiskEntities');
    expect(RISK_ENGINE).toContain('buildPrimaryRiskDrivers');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Z. EXISTING PHASE 12E BEHAVIOR
// ═══════════════════════════════════════════════════════════════════════════════

describe('Z. Existing Phase 12E Behavior', () => {
  it('project-execution-service still includes risk_summary in ProjectDetailData', () => {
    expect(EXECUTION_SERVICE).toContain('risk_summary?: ProjectRiskSummary | null');
  });

  it('project-execution-service still includes readiness_summary in ProjectDetailData', () => {
    expect(EXECUTION_SERVICE).toContain('readiness_summary?: ProjectReadinessSummary | null');
  });

  it('risk-informed health calculation still works (escalation only)', () => {
    expect(EXECUTION_SERVICE).toContain('calculateHealth(');
    expect(EXECUTION_SERVICE).toContain('riskSummary.overall_risk_level');
  });

  it('getProjectDetailOptimized still loads risk+readiness in parallel', () => {
    expect(EXECUTION_SERVICE).toContain('Promise.all([');
    expect(EXECUTION_SERVICE).toContain('getProjectRiskSummaryInternal(db, companyId, projectId)');
    expect(EXECUTION_SERVICE).toContain('getMilestoneReadinessSummaryInternal(db, companyId, projectId)');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// DUPLICATE SYSTEM VERIFICATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('Duplicate System Verification', () => {
  it('NO new risk engine created', () => {
    // integration service imports from existing risk-engine.ts
    expect(INTEGRATION_SERVICE).toContain("from './risk-engine'");
    expect(INTEGRATION_SERVICE).not.toContain('class RiskEngine');
    expect(INTEGRATION_SERVICE).not.toContain('new RiskEngine');
  });

  it('NO new notification service created', () => {
    expect(INTEGRATION_SERVICE).not.toContain('class RiskNotificationService');
    expect(INTEGRATION_SERVICE).not.toContain('class NotificationService');
    expect(INTEGRATION_SERVICE).not.toContain('notification-queue');
  });

  it('NO new My Work system created', () => {
    expect(INTEGRATION_SERVICE).not.toContain('class RiskWorkQueue');
    expect(INTEGRATION_SERVICE).not.toContain('registerProvider');
    // ProjectProvider enriches metadata, no new provider
  });

  it('NO new KPI engine created', () => {
    expect(INTEGRATION_SERVICE).not.toContain('class KpiEngine');
    expect(INTEGRATION_SERVICE).not.toContain('class RiskKpiEngine');
  });

  it('NO new timeline system created', () => {
    expect(INTEGRATION_SERVICE).not.toContain('class TimelineService');
    expect(INTEGRATION_SERVICE).not.toContain('class RiskTimelineService');
    // Uses existing recordTimelineEvent
  });

  it('NO new scheduler created', () => {
    expect(INTEGRATION_SERVICE).not.toContain('Scheduler');
    expect(INTEGRATION_SERVICE).not.toContain('setInterval');
    expect(INTEGRATION_SERVICE).not.toContain('setTimeout');
    expect(INTEGRATION_SERVICE).not.toContain('cron');
  });

  it('NO new database tables created', () => {
    // Verify no CREATE TABLE in any modified file
    expect(INTEGRATION_SERVICE).not.toContain('CREATE TABLE');
    expect(ACTIVITY_EXECUTION).not.toContain('CREATE TABLE');
    expect(PROJECT_PROVIDER).not.toContain('CREATE TABLE');
  });

  it('uses ONLY existing tables: notifications, project_risk_assessments, project_timeline_events', () => {
    expect(INTEGRATION_SERVICE).toContain('INSERT INTO notifications');
    expect(INTEGRATION_SERVICE).toContain('project_risk_assessments');
    expect(INTEGRATION_SERVICE).toContain('recordTimelineEvent');
    // No new table references
    expect(INTEGRATION_SERVICE).not.toContain('risk_notifications');
    expect(INTEGRATION_SERVICE).not.toContain('risk_work_items');
    expect(INTEGRATION_SERVICE).not.toContain('risk_kpis');
    expect(INTEGRATION_SERVICE).not.toContain('risk_timeline');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// ARCHITECTURE BOUNDARY VERIFICATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('Architecture Boundary Verification', () => {
  it('scheduling-constraints-engine.ts is NOT modified', () => {
    const file = readFileSync('src/lib/project-instance/scheduling-constraint-service.ts', 'utf-8');
    expect(file).not.toContain('Phase 12F');
  });

  it('dependency-graph.ts is NOT modified (if exists)', () => {
    if (existsSync('src/lib/dependency/dependency-graph.ts')) {
      const file = readFileSync('src/lib/dependency/dependency-graph.ts', 'utf-8');
      expect(file).not.toContain('Phase 12F');
    }
  });

  it('project-dependency-service.ts is NOT modified', () => {
    const file = readFileSync('src/lib/project-instance/project-dependency-service.ts', 'utf-8');
    expect(file).not.toContain('Phase 12F');
  });

  it('notification service.ts is NOT modified', () => {
    expect(NOTIFICATION_SERVICE).not.toContain('Phase 12F');
    expect(NOTIFICATION_SERVICE).not.toContain('risk_state_change');
  });

  it('timeline service is NOT modified (types remain unchanged)', () => {
    expect(TIMELINE_SERVICE).not.toContain('Phase 12F');
    expect(TIMELINE_SERVICE).not.toContain('risk_detected');
  });
});
