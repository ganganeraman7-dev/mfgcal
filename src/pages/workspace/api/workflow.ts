import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { transitionRfqStatus, transitionTaskStatus, managementAction, createRevision, recordOutcome } from '../../../lib/workflow/service';
import { getWorkflowRole, resolveAccessType } from '../../../lib/rbac';
import { canPerformAction, canPerformActionDynamic, isWorkflowOwnerDynamic } from '../../../lib/workflow/permissions';
import { useDynamicWorkflow } from '../../../lib/workflow/template-service';

const json = (d: any, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'Content-Type': 'application/json' } });

export const POST: APIRoute = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return json({error:'Unauthorized'}, 401);
  if (!user.company_id) return json({error:'No workspace'}, 403);
  const db = env.DB;

  let body: any;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON body' }, 400);
  }

  const { action } = body;
  const companyId = user.company_id;

  try {
    const dept = getWorkflowRole(user).toUpperCase() as any;
    const userAccessType = resolveAccessType(user);
    const isDynamic = await useDynamicWorkflow(db, companyId);

    if (action === 'transition') {
      if (!body.rfq_id || !body.to_status) return json({ error: 'Missing rfq_id or to_status' }, 400);

      // ─── AUTHORIZATION: Validate user can perform this transition ────────
      const rfq = await db.prepare('SELECT status, assigned_to, rfq_owner_id FROM rfqs WHERE id = ? AND company_id = ?')
        .bind(body.rfq_id, companyId).first<{ status: string; assigned_to: string | null; rfq_owner_id: string | null }>();
      if (!rfq) return json({ error: 'RFQ not found' }, 404);

      // Anti-replay: reject if submitted from_status doesn't match actual current status
      if (body.from_status && body.from_status !== rfq.status) {
        return json({ error: 'Workflow state has changed. Please refresh and try again.' }, 409);
      }

      if (isDynamic) {
        const hasPermission = await canPerformActionDynamic(db, {
          rfqId: body.rfq_id, companyId, userAccessType, userId: user.id,
        }, body.to_status);
        if (!hasPermission) {
          return json({ error: 'You do not have permission to perform this transition.' }, 403);
        }
      } else {
        const hasPermission = canPerformAction({
          currentStatus: rfq.status, userAccessType: userAccessType as any,
          userId: user.id, assignedUserId: rfq.assigned_to || rfq.rfq_owner_id || null,
        }, body.to_status);
        if (!hasPermission) {
          return json({ error: 'You do not have permission to perform this transition.' }, 403);
        }
      }

      const result = await transitionRfqStatus(db, env, body.rfq_id, body.to_status, user.id, dept, companyId, body.reason);
      return json(result, result.success ? 200 : 400);
    }

    if (action === 'task_transition') {
      if (!body.task_id || !body.to_status) return json({ error: 'Missing task_id or to_status' }, 400);

      // ─── AUTHORIZATION: Validate user owns this task or is admin ─────────
      const task = await db.prepare(
        'SELECT assigned_to, department_id, rfq_id FROM rfq_department_tasks WHERE id = ? AND company_id = ?'
      ).bind(body.task_id, companyId).first<{ assigned_to: string; department_id: string; rfq_id: string }>();
      if (!task) return json({ error: 'Task not found' }, 404);

      // Only the assigned user or an admin can transition a task
      const isTaskOwner = task.assigned_to === user.id;
      const isAdmin = userAccessType === 'admin';
      if (!isTaskOwner && !isAdmin) {
        return json({ error: 'You do not have permission to modify this task.' }, 403);
      }

      const result = await transitionTaskStatus(db, env, body.task_id, body.to_status, user.id, companyId, body);
      return json(result, result.success ? 200 : 400);
    }

    if (action === 'management_action') {
      if (!body.rfq_id || !body.mgmt_action) return json({ error: 'Missing rfq_id or mgmt_action' }, 400);

      // ─── AUTHORIZATION: Only management or admin can perform management actions ──
      const rfq = await db.prepare('SELECT status FROM rfqs WHERE id = ? AND company_id = ?')
        .bind(body.rfq_id, companyId).first<{ status: string }>();
      if (!rfq) return json({ error: 'RFQ not found' }, 404);

      if (isDynamic) {
        const hasPermission = await isWorkflowOwnerDynamic(db, {
          rfqId: body.rfq_id, companyId, userAccessType, userId: user.id,
        });
        if (!hasPermission) {
          return json({ error: 'You do not have permission to perform this management action.' }, 403);
        }
      } else {
        // Legacy: only management or admin can approve/reject
        if (userAccessType !== 'management' && userAccessType !== 'admin') {
          return json({ error: 'Only Management can perform this action.' }, 403);
        }
        // Verify RFQ is actually in management_review state
        if (rfq.status !== 'management_review') {
          return json({ error: 'RFQ is not in management review state.' }, 409);
        }
      }

      const result = await managementAction(db, env, body.rfq_id, body.mgmt_action, user.id, companyId, body.reason);
      return json(result, result.success ? 200 : 400);
    }

    if (action === 'revision') {
      if (!body.rfq_id) return json({ error: 'Missing rfq_id' }, 400);

      // ─── AUTHORIZATION: Only BD or admin can create revisions ────────────
      if (userAccessType !== 'business_development' && userAccessType !== 'admin') {
        return json({ error: 'Only Business Development can create revisions.' }, 403);
      }

      // Verify RFQ exists and belongs to company
      const rfq = await db.prepare('SELECT id FROM rfqs WHERE id = ? AND company_id = ?')
        .bind(body.rfq_id, companyId).first();
      if (!rfq) return json({ error: 'RFQ not found' }, 404);

      const result = await createRevision(db, env, body.rfq_id, user.id, dept, companyId, body);
      return json(result, result.success ? 200 : 400);
    }

    if (action === 'outcome') {
      if (!body.rfq_id || !body.outcome) return json({ error: 'Missing rfq_id or outcome' }, 400);

      // ─── AUTHORIZATION: Only BD, admin, or current step owner can record outcomes ──
      if (isDynamic) {
        const hasPermission = await canPerformActionDynamic(db, {
          rfqId: body.rfq_id, companyId, userAccessType, userId: user.id,
        }, body.outcome);
        if (!hasPermission) {
          return json({ error: 'You do not have permission to record this outcome.' }, 403);
        }
      } else {
        // Legacy: only BD or admin can record outcomes
        if (userAccessType !== 'business_development' && userAccessType !== 'admin') {
          return json({ error: 'Only Business Development can record outcomes.' }, 403);
        }
      }

      // Verify RFQ exists
      const rfq = await db.prepare('SELECT id, status FROM rfqs WHERE id = ? AND company_id = ?')
        .bind(body.rfq_id, companyId).first<{ id: string; status: string }>();
      if (!rfq) return json({ error: 'RFQ not found' }, 404);

      // Prevent recording outcome on already-terminal RFQs
      if (['won', 'lost', 'cancelled', 'completed'].includes(rfq.status)) {
        return json({ error: 'Cannot change outcome of a completed/closed RFQ.' }, 409);
      }

      const result = await recordOutcome(db, env, body.rfq_id, body.outcome, user.id, companyId, body);
      return json(result, result.success ? 200 : 400);
    }

    return json({error:'Invalid action'}, 400);
  } catch (e: any) { return json({error: e.message}, 500); }
};
