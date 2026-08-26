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
import { isOwnerOrAdmin } from '../../../lib/rbac';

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

    // Enrich requirements with document file names for display (approver needs to see file names)
    const requirements = reqResult.data || [];
    const docIds = requirements
      .filter((r: any) => r.satisfied_document_id)
      .map((r: any) => r.satisfied_document_id);

    let docNameMap: Record<string, { file_name: string; file_size: number | null; mime_type: string | null }> = {};
    if (docIds.length > 0) {
      // Batch lookup document metadata for all satisfied requirements
      const placeholders = docIds.map(() => '?').join(',');
      const docRows = await db.prepare(
        `SELECT id, file_name, file_size, mime_type FROM documents WHERE id IN (${placeholders}) AND company_id = ?`
      ).bind(...docIds, companyId).all<{ id: string; file_name: string; file_size: number | null; mime_type: string | null }>();
      for (const doc of (docRows.results || [])) {
        docNameMap[doc.id] = { file_name: doc.file_name, file_size: doc.file_size, mime_type: doc.mime_type };
      }
    }

    // Attach document metadata to each requirement
    const enrichedRequirements = requirements.map((r: any) => ({
      ...r,
      satisfied_document_name: r.satisfied_document_id ? (docNameMap[r.satisfied_document_id]?.file_name || null) : null,
      satisfied_document_size: r.satisfied_document_id ? (docNameMap[r.satisfied_document_id]?.file_size || null) : null,
      satisfied_document_mime: r.satisfied_document_id ? (docNameMap[r.satisfied_document_id]?.mime_type || null) : null,
    }));

    return json({
      success: true,
      data: {
        requirements: enrichedRequirements,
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

  try {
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

      const result = await satisfyEvidenceRequirement(db, companyId, body.requirement_id, body.document_id, { skipCategoryCheck: true });
      if (!result.success) {
        return json({ success: false, error: result.error }, 400);
      }
      return json({ success: true });
    }

    case 'configure_evidence': {
      // Runtime configuration of evidence requirements on an activity
      if (!body.task_id) return json({ success: false, error: 'Missing required field: task_id' }, 400);

      // Authorization: must be admin/owner to configure evidence
      if (!isOwnerOrAdmin(user.access_type || user.role)) {
        return json({ success: false, error: 'Only Project Managers and Administrators may configure evidence requirements.' }, 403);
      }

      // Verify the task belongs to this company
      const taskRow = await db.prepare(
        `SELECT id, project_id FROM project_tasks WHERE id = ? AND company_id = ?`
      ).bind(body.task_id, companyId).first<{ id: string; project_id: string }>();
      if (!taskRow) return json({ success: false, error: 'Activity not found' }, 404);

      const evidenceRequired = body.evidence_required === true || body.evidence_required === 1;

      if (!evidenceRequired) {
        // Evidence NOT required: delete all existing requirements for this task
        await db.prepare(
          `DELETE FROM activity_evidence_requirements WHERE task_id = ? AND company_id = ?`
        ).bind(body.task_id, companyId).run();
        return json({ success: true, data: { evidence_required: false, requirements_count: 0 } });
      }

      // Evidence IS required: replace requirements with new config
      const requirements: Array<{ label: string; category: string; required: boolean }> = body.requirements || [];
      if (requirements.length === 0) {
        return json({ success: false, error: 'At least one evidence requirement is needed when evidence is required.' }, 400);
      }

      // Delete existing requirements and recreate
      await db.prepare(
        `DELETE FROM activity_evidence_requirements WHERE task_id = ? AND company_id = ?`
      ).bind(body.task_id, companyId).run();

      // Use the existing createEvidenceRequirements service function
      const { createEvidenceRequirements } = await import('../../../lib/project-instance/activity-evidence-service');
      const createResult = await createEvidenceRequirements(db, companyId, body.task_id, taskRow.project_id, requirements);
      if (!createResult.success) {
        return json({ success: false, error: createResult.error || 'Failed to create evidence requirements' }, 500);
      }

      return json({ success: true, data: { evidence_required: true, requirements_count: createResult.data!.created } });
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
  } catch (err: any) {
    console.error('[ActivityEvidence POST] Unhandled error:', err?.message || err, err?.stack || '');
    return json({ success: false, error: 'Internal server error' }, 500);
  }
};
