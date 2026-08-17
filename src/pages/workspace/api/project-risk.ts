/**
 * Project Risk — API Endpoint (Phase 12A + Phase 12D + Phase 12F)
 *
 * Provides:
 *   GET  ?action=summary&project_id=...         → ProjectRiskSummary (enhanced 12D)
 *   GET  ?action=batch_summary&project_ids=...  → Multi-project risk summaries (12D)
 *   GET  ?action=tasks&project_id=...           → Active task-level risks
 *   GET  ?action=entity&entity_type=...&entity_id=...  → Risks for specific entity
 *   GET  ?action=history&project_id=...         → Risk history (active + resolved)
 *   GET  ?action=portfolio                      → Portfolio risk overview (12F)
 *   GET  ?action=kpis                           → Portfolio risk KPI metrics (12F)
 *   GET  ?action=task_context&task_ids=...      → Batch task risk context (12F)
 *   POST ?action=evaluate&project_id=...        → Trigger risk re-evaluation
 *
 * Company isolation enforced on all operations.
 * No modification to frozen engines.
 */
import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import {
  evaluateProjectRisk,
  getProjectRiskSummary,
  getMultiProjectRiskSummary,
  getActiveRisks,
  getEntityRisks,
  getRiskHistory,
} from '../../../lib/project-instance/risk-engine';
import {
  getPortfolioRiskOverview,
  getPortfolioRiskKpis,
  batchGetTaskRiskContext,
} from '../../../lib/project-instance/risk-platform-integration';
import type { RiskEntityType } from '../../../lib/project-instance/risk-types';

const json = (data: any, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

export const GET: APIRoute = async ({ locals, url }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);

  const db = env.DB;
  const companyId = user.company_id;
  const action = url.searchParams.get('action');

  if (!action) {
    return json({ error: 'action parameter required (summary, tasks, entity, history)' }, 400);
  }

  switch (action) {
    case 'summary': {
      const projectId = url.searchParams.get('project_id');
      if (!projectId) return json({ error: 'project_id required' }, 400);

      const result = await getProjectRiskSummary(db, companyId, projectId);
      if (!result.success) return json({ success: false, error: result.error }, 400);
      return json({ success: true, data: result.data });
    }

    case 'tasks': {
      const projectId = url.searchParams.get('project_id');
      if (!projectId) return json({ error: 'project_id required' }, 400);

      const result = await getActiveRisks(db, companyId, projectId);
      if (!result.success) return json({ success: false, error: result.error }, 400);

      // Filter to task-level risks only
      const taskRisks = (result.data || []).filter(r => r.entity_type === 'task');
      return json({ success: true, data: taskRisks });
    }

    case 'entity': {
      const entityType = url.searchParams.get('entity_type') as RiskEntityType | null;
      const entityId = url.searchParams.get('entity_id');

      if (!entityType || !entityId) {
        return json({ error: 'entity_type and entity_id required' }, 400);
      }
      if (!['task', 'milestone', 'project'].includes(entityType)) {
        return json({ error: 'entity_type must be task, milestone, or project' }, 400);
      }

      const result = await getEntityRisks(db, companyId, entityType, entityId);
      if (!result.success) return json({ success: false, error: result.error }, 400);
      return json({ success: true, data: result.data });
    }

    case 'history': {
      const projectId = url.searchParams.get('project_id');
      if (!projectId) return json({ error: 'project_id required' }, 400);

      const limit = parseInt(url.searchParams.get('limit') || '50', 10);
      const offset = parseInt(url.searchParams.get('offset') || '0', 10);

      const result = await getRiskHistory(db, companyId, projectId, { limit, offset });
      if (!result.success) return json({ success: false, error: result.error }, 400);
      return json({ success: true, data: result.data });
    }

    case 'batch_summary': {
      const projectIdsParam = url.searchParams.get('project_ids');
      if (!projectIdsParam) return json({ error: 'project_ids required (comma-separated)' }, 400);

      const projectIds = projectIdsParam.split(',').map(id => id.trim()).filter(id => id.length > 0);
      if (projectIds.length === 0) return json({ error: 'project_ids must contain at least one ID' }, 400);
      if (projectIds.length > 25) return json({ error: 'Maximum 25 projects per batch' }, 400);

      const result = await getMultiProjectRiskSummary(db, companyId, projectIds);
      if (!result.success) return json({ success: false, error: result.error }, 400);
      return json({ success: true, data: result.data });
    }

    case 'portfolio': {
      const result = await getPortfolioRiskOverview(db, companyId);
      if (!result.success) return json({ success: false, error: result.error }, 400);
      return json({ success: true, data: result.data });
    }

    case 'kpis': {
      const result = await getPortfolioRiskKpis(db, companyId);
      if (!result.success) return json({ success: false, error: result.error }, 400);
      return json({ success: true, data: result.data });
    }

    case 'task_context': {
      const taskIdsParam = url.searchParams.get('task_ids');
      if (!taskIdsParam) return json({ error: 'task_ids required (comma-separated)' }, 400);

      const taskIds = taskIdsParam.split(',').map(id => id.trim()).filter(id => id.length > 0);
      if (taskIds.length === 0) return json({ error: 'task_ids must contain at least one ID' }, 400);
      if (taskIds.length > 50) return json({ error: 'Maximum 50 tasks per batch' }, 400);

      const contextMap = await batchGetTaskRiskContext(db, companyId, taskIds);
      // Convert Map to object for JSON serialization
      const data: Record<string, any> = {};
      for (const [taskId, context] of contextMap) {
        data[taskId] = context;
      }
      return json({ success: true, data });
    }

    default:
      return json({ error: `Unknown action: ${action}. Valid: summary, batch_summary, tasks, entity, history, portfolio, kpis, task_context` }, 400);
  }
};

export const POST: APIRoute = async ({ locals, url }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);

  const db = env.DB;
  const companyId = user.company_id;
  const action = url.searchParams.get('action');

  if (!action) {
    return json({ error: 'action parameter required (evaluate)' }, 400);
  }

  switch (action) {
    case 'evaluate': {
      const projectId = url.searchParams.get('project_id');
      if (!projectId) return json({ error: 'project_id required' }, 400);

      const result = await evaluateProjectRisk(db, companyId, projectId);
      if (!result.success) return json({ success: false, error: result.error }, 400);
      return json({
        success: true,
        data: {
          project_id: result.data!.project_id,
          new_risks: result.data!.new_risks,
          updated_risks: result.data!.updated_risks,
          resolved_risks: result.data!.resolved_risks,
          evaluated_at: result.data!.evaluated_at,
          total_evaluations: result.data!.evaluations.length,
          tasks_with_risk: result.data!.evaluations.filter(e => e.risk_level !== 'none').length,
        },
      });
    }

    default:
      return json({ error: `Unknown action: ${action}. Valid: evaluate` }, 400);
  }
};
