/**
 * Activity Approvals — REST API Endpoint
 *
 * Phase 9.5: Activity UI Integration
 *
 * GET Endpoints:
 *   ?task_id=<id>                      — Approval history for an activity
 *   ?pending=true                      — My pending approvals (current user)
 *   ?project_id=<id>&pending=true      — Pending approvals for a project
 *   ?project_id=<id>                   — All approvals for a project
 *   ?task_id=<id>&can_approve=true     — Check if current user can approve
 *
 * POST Endpoints (action-based):
 *   { action: "approve", approval_id, remarks? }
 *   { action: "reject", approval_id, remarks }
 *
 * All operations scoped by company_id.
 * Requires 'projects' view/edit permission.
 */
import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import {
  getApprovalHistory,
  getPendingApprovals,
  approveActivity,
  rejectActivity,
  canUserApprove,
  getApprovalStatusBatch,
} from '../../../lib/project-instance/activity-approval-service';
import type { ApprovalStatus } from '../../../lib/project-instance/activity-approval-service';
import { isOwnerOrAdmin } from '../../../lib/rbac';

const json = (data: any, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

// ─── GET: Approval history, pending approvals ─────────────────────────────────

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

  // Single task approval history
  const taskId = url.searchParams.get('task_id');
  if (taskId) {
    // Check if user can approve this specific task
    if (url.searchParams.get('can_approve') === 'true') {
      const canApprove = await canUserApprove(db, companyId, taskId, user.id);
      return json({ success: true, data: { can_approve: canApprove } });
    }

    // Phase 10.6: include_can_approve=true returns can_approve alongside history (merges 2 calls into 1)
    const includeCanApprove = url.searchParams.get('include_can_approve') === 'true';
    const [result, canApproveResult] = await Promise.all([
      getApprovalHistory(db, companyId, taskId),
      includeCanApprove ? canUserApprove(db, companyId, taskId, user.id) : Promise.resolve(false),
    ]);
    if (!result.success) return json({ success: false, error: result.error }, 500);
    return json({
      success: true,
      data: {
        approvals: result.data,
        ...(includeCanApprove ? { can_approve: canApproveResult } : {}),
      },
    });
  }

  // Pending approvals (user or project scoped)
  const pending = url.searchParams.get('pending') === 'true';
  const projectId = url.searchParams.get('project_id');

  if (pending || projectId) {
    const result = await getPendingApprovals(db, companyId, {
      approver_user_id: pending ? user.id : undefined,
      project_id: projectId || undefined,
      status: pending ? 'pending' : (url.searchParams.get('status') as ApprovalStatus) || undefined,
      page: parseInt(url.searchParams.get('page') || '1', 10),
      per_page: parseInt(url.searchParams.get('per_page') || '25', 10),
    });

    if (!result.success) return json({ success: false, error: result.error }, 500);
    return json({ success: true, data: result.data });
  }

  return json({ success: false, error: 'Missing required parameter: task_id or project_id' }, 400);
};

// ─── POST: Approve / Reject ───────────────────────────────────────────────────

export const POST: APIRoute = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);

  const can = locals.can;
  if (!can('projects', 'view')) {
    return json({ error: 'Forbidden. Insufficient permissions.' }, 403);
  }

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
    case 'approve': {
      if (!body.approval_id) {
        return json({ success: false, error: 'Missing required field: approval_id' }, 400);
      }

      const result = await approveActivity(db, companyId, {
        approval_id: body.approval_id,
        approver_user_id: user.id,
        remarks: body.remarks || undefined,
      });

      if (!result.success) {
        return json({ success: false, error: result.error }, 400);
      }
      return json({ success: true, data: result.data });
    }

    case 'reject': {
      if (!body.approval_id) {
        return json({ success: false, error: 'Missing required field: approval_id' }, 400);
      }
      if (!body.remarks || body.remarks.trim().length < 10) {
        return json({ success: false, error: 'Rejection reason is required (minimum 10 characters)' }, 400);
      }

      const result = await rejectActivity(db, companyId, {
        approval_id: body.approval_id,
        approver_user_id: user.id,
        remarks: body.remarks.trim(),
      });

      if (!result.success) {
        return json({ success: false, error: result.error }, 400);
      }
      return json({ success: true, data: result.data });
    }

    default:
      return json({ success: false, error: `Unknown action: ${action}` }, 400);
  }
};
