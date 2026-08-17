/**
 * Activity Evidence — REST API Endpoint
 *
 * Phase 9.5: Activity UI Integration
 *
 * GET Endpoints:
 *   ?task_id=<id>                         — Get evidence requirements for an activity
 *   ?project_id=<id>&summary=true         — Evidence summary for project (bulk status)
 *
 * POST Endpoints (action-based):
 *   { action: "link_document", requirement_id, document_id }
 *   { action: "unlink_document", requirement_id }
 *
 * All operations scoped by company_id.
 * Requires 'projects' view/edit permission.
 */
import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import {
  getEvidenceRequirements,
  validateEvidenceCompletion,
  satisfyEvidenceRequirement,
  unsatisfyEvidenceRequirement,
  getEvidenceStatusBatch,
} from '../../../lib/project-instance/activity-evidence-service';
import { authorizeActivityExecution } from '../../../lib/project-instance/activity-authorization';

const json = (data: any, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

// ─── GET: Evidence requirements, validation, and batch status ─────────────────

export const GET: APIRoute = async ({ locals, url }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);

  const can = locals.can;
  if (!can('projects', 'view')) {
    return json({ error: 'Forbidden. Insufficient permissions.' }, 403);
  }

  const db = env.DB;
  const companyId = user.company_id;

  // Single task evidence requirements
  const taskId = url.searchParams.get('task_id');
  if (taskId) {
    const [reqResult, validationResult] = await Promise.all([
      getEvidenceRequirements(db, companyId, taskId),
      validateEvidenceCompletion(db, companyId, taskId),
    ]);

    if (!reqResult.success) {
      return json({ success: false, error: reqResult.error }, 500);
    }

    return json({
      success: true,
      data: {
        requirements: reqResult.data,
        validation: validationResult,
      },
    });
  }

  // Batch evidence status for a project
  const projectId = url.searchParams.get('project_id');
  if (projectId && url.searchParams.get('summary') === 'true') {
    // Get all task IDs for this project
    const tasksResult = await db.prepare(
      `SELECT id FROM project_tasks WHERE project_id = ? AND company_id = ?`
    ).bind(projectId, companyId).all<{ id: string }>();

    const taskIds = (tasksResult.results || []).map(r => r.id);
    const statusMap = await getEvidenceStatusBatch(db, companyId, taskIds);

    // Convert Map to plain object for JSON serialization
    const statusObj: Record<string, any> = {};
    statusMap.forEach((value, key) => {
      statusObj[key] = value;
    });

    return json({ success: true, data: { tasks: statusObj } });
  }

  return json({ success: false, error: 'Missing required parameter: task_id or project_id' }, 400);
};

// ─── POST: Link / Unlink document ─────────────────────────────────────────────

export const POST: APIRoute = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);

  const db = env.DB;
  const companyId = user.company_id;

  let body: any;
  try {
    body = await request.json();
  } catch {
    return json({ success: false, error: 'Invalid JSON body' }, 400);
  }

  const { action } = body;

  if (!action) {
    return json({ success: false, error: 'Missing required field: action' }, 400);
  }

  switch (action) {
    case 'link_document': {
      if (!body.requirement_id) {
        return json({ success: false, error: 'Missing required field: requirement_id' }, 400);
      }
      if (!body.document_id) {
        return json({ success: false, error: 'Missing required field: document_id' }, 400);
      }

      // Get the task_id for this requirement to authorize
      const reqRow = await db.prepare(
        `SELECT task_id FROM activity_evidence_requirements WHERE id = ? AND company_id = ?`
      ).bind(body.requirement_id, companyId).first<{ task_id: string }>();
      if (!reqRow) return json({ success: false, error: 'Requirement not found' }, 404);

      // Activity-level execution authorization
      const authResult = await authorizeActivityExecution(db, user, reqRow.task_id);
      if (authResult === null) return json({ success: false, error: 'Activity not found' }, 404);
      if (!authResult.authorized) return json({ success: false, error: authResult.reason }, 403);

      const result = await satisfyEvidenceRequirement(db, companyId, body.requirement_id, body.document_id);
      if (!result.success) {
        return json({ success: false, error: result.error }, 400);
      }
      return json({ success: true });
    }

    case 'unlink_document': {
      if (!body.requirement_id) {
        return json({ success: false, error: 'Missing required field: requirement_id' }, 400);
      }

      // Get the requirement with task_id and current document
      const req = await db.prepare(
        `SELECT task_id, satisfied_document_id FROM activity_evidence_requirements
         WHERE id = ? AND company_id = ?`
      ).bind(body.requirement_id, companyId).first<{ task_id: string; satisfied_document_id: string | null }>();

      if (!req || !req.satisfied_document_id) {
        return json({ success: false, error: 'No document linked to this requirement' }, 400);
      }

      // Activity-level execution authorization
      const authResult = await authorizeActivityExecution(db, user, req.task_id);
      if (authResult === null) return json({ success: false, error: 'Activity not found' }, 404);
      if (!authResult.authorized) return json({ success: false, error: authResult.reason }, 403);

      const result = await unsatisfyEvidenceRequirement(db, companyId, req.satisfied_document_id);
      if (!result.success) {
        return json({ success: false, error: result.error }, 400);
      }
      return json({ success: true });
    }

    default:
      return json({ success: false, error: `Unknown action: ${action}` }, 400);
  }
};
