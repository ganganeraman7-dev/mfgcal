/**
 * Activity Communications — REST API Endpoint
 *
 * Phase 8.6: Activity Drawer Communication Center
 *
 * GET Endpoints:
 *   ?task_id=<id>&project_id=<id>                          — Communication history
 *   ?task_id=<id>&project_id=<id>&recipients=true          — Available recipients
 *   ?task_id=<id>&project_id=<id>&defaults=<type>          — Default composer values
 *
 * POST Endpoint:
 *   { action: "send_communication", ... }                  — Send manual reminder/escalation
 *
 * All operations scoped by company_id.
 * Requires appropriate RBAC permissions per communication type.
 */
import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import {
  sendManualCommunication,
  getAvailableRecipients,
  getActivityCommunicationHistory,
  buildDefaultReminderMessage,
  buildDefaultEscalationMessage,
} from '../../../lib/project-instance/manual-communication-service';
import { canSendCommunication } from '../../../lib/project-instance/activity-communication-service';
import { authorizeActivityExecution } from '../../../lib/project-instance/activity-authorization';

const json = (data: any, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

// ─── GET: Communication history, recipients, defaults ─────────────────────────

export const GET: APIRoute = async ({ locals, url }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);

  const can = locals.can;
  if (!can || !can('projects', 'view')) {
    return json({ success: false, error: 'Forbidden. Insufficient permissions.' }, 403);
  }

  const db = env.DB;
  const companyId = user.company_id;

  const taskId = url.searchParams.get('task_id');
  const projectId = url.searchParams.get('project_id');

  if (!taskId || !projectId) {
    return json({ success: false, error: 'Missing required parameters: task_id and project_id' }, 400);
  }

  try {

  // Verify project belongs to company
  const projectExists = await db.prepare(
    `SELECT id FROM projects WHERE id = ? AND company_id = ?`
  ).bind(projectId, companyId).first();
  if (!projectExists) {
    return json({ success: false, error: 'Project not found' }, 404);
  }

  // ─── Available Recipients ────────────────────────────────────────────
  if (url.searchParams.get('recipients') === 'true') {
    const result = await getAvailableRecipients(db, companyId, projectId, taskId);
    if (!result.success) return json({ success: false, error: result.error }, 500);
    return json({ success: true, data: result.data });
  }

  // ─── Default Composer Values ─────────────────────────────────────────
  const defaultsType = url.searchParams.get('defaults');
  if (defaultsType === 'reminder' || defaultsType === 'escalation') {
    const task = await db.prepare(
      `SELECT id, task_name, status, planned_finish, progress_percentage,
              assigned_user_id, assigned_department_id, assigned_department
       FROM project_tasks WHERE id = ? AND project_id = ? AND company_id = ?`
    ).bind(taskId, projectId, companyId).first<{
      id: string; task_name: string; status: string;
      planned_finish: string | null; progress_percentage: number;
      assigned_user_id: string | null; assigned_department_id: string | null;
      assigned_department: string | null;
    }>();

    if (!task) {
      return json({ success: false, error: 'Activity not found.' }, 404);
    }

    const project = await db.prepare(
      `SELECT project_name, project_number FROM projects WHERE id = ? AND company_id = ?`
    ).bind(projectId, companyId).first<{ project_name: string; project_number: string }>();

    if (!project) {
      return json({ success: false, error: 'Project not found.' }, 404);
    }

    if (defaultsType === 'reminder') {
      // Default TO: current assignee
      const defaultTo: string[] = task.assigned_user_id ? [task.assigned_user_id] : [];
      const defaultCc: string[] = [];
      const subject = `Reminder: ${task.task_name} — ${project.project_name}`;
      const message = buildDefaultReminderMessage(task.task_name, task.planned_finish, task.status);

      return json({
        success: true,
        data: {
          default_to: defaultTo,
          default_cc: defaultCc,
          subject,
          message,
          can_send: canSendCommunication(user.access_type || user.role || 'read_only', 'reminder'),
        },
      });
    }

    if (defaultsType === 'escalation') {
      // Default TO: department manager (from departments.manager_id)
      // Default CC: current assignee
      let defaultTo: string[] = [];
      let defaultCc: string[] = [];
      let managerConfigured = true;
      let managerWarning = '';

      // Resolve department manager for the task's department
      if (task.assigned_department_id) {
        const deptMgr = await db.prepare(
          `SELECT d.manager_id, u.id as uid
           FROM departments d
           LEFT JOIN users u ON d.manager_id = u.id AND u.company_id = ? AND u.is_active = 1
           WHERE d.id = ? AND d.company_id = ?`
        ).bind(companyId, task.assigned_department_id, companyId).first<{ manager_id: string | null; uid: string | null }>();

        if (deptMgr?.manager_id && deptMgr.uid) {
          defaultTo = [deptMgr.uid];
        } else {
          managerConfigured = false;
          const deptName = task.assigned_department || 'Unknown';
          managerWarning = `Manager not configured for ${deptName}.`;
        }
      } else {
        managerConfigured = false;
        managerWarning = 'No department assigned to this activity.';
      }

      // CC: current assignee (if different from TO)
      if (task.assigned_user_id) {
        if (defaultTo.length > 0 && defaultTo[0] === task.assigned_user_id) {
          // Same person — deduplicate: keep as TO, no CC
        } else if (defaultTo.length === 0) {
          // No department manager — DO NOT fall back to assignee as TO.
          // Show warning, user can manually add a recipient.
        } else {
          defaultCc = [task.assigned_user_id];
        }
      }

      const subject = `Escalation: ${task.task_name} — ${project.project_name}`;

      // Calculate overdue days if applicable
      let overdueDays: number | null = null;
      if (task.planned_finish) {
        const today = new Date().toISOString().slice(0, 10);
        if (today > task.planned_finish) {
          const plannedDate = new Date(task.planned_finish);
          const todayDate = new Date(today);
          const diffMs = todayDate.getTime() - plannedDate.getTime();
          overdueDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
        }
      }

      const message = buildDefaultEscalationMessage(
        task.task_name, project.project_name,
        task.assigned_department, task.planned_finish,
        task.status, task.progress_percentage, overdueDays,
      );

      return json({
        success: true,
        data: {
          default_to: defaultTo,
          default_cc: defaultCc,
          subject,
          message,
          can_send: canSendCommunication(user.access_type || user.role || 'read_only', 'escalation'),
          is_overdue: overdueDays !== null && overdueDays > 0,
          overdue_days: overdueDays,
          manager_configured: managerConfigured,
          warnings: managerWarning ? [managerWarning] : [],
        },
      });
    }
  }

  // ─── Communication History (default) ─────────────────────────────────
  const limit = parseInt(url.searchParams.get('limit') || '10');
  const offset = parseInt(url.searchParams.get('offset') || '0');
  const typeFilter = url.searchParams.get('type') || undefined;

  const result = await getActivityCommunicationHistory(db, companyId, taskId, {
    limit: Math.min(limit, 50),
    offset: Math.max(offset, 0),
    type: typeFilter,
  });

  if (!result.success) return json({ success: false, error: result.error }, 500);
  return json({ success: true, data: result.data });
  } catch (err: any) {
    console.error('[ActivityCommunications GET] Error:', err?.message || err);
    return json({ success: false, error: `Server error: ${err?.message || 'Unknown error'}` }, 500);
  }
};



// ─── POST: Send manual communication ──────────────────────────────────────────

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

  if (body.action !== 'send_communication') {
    return json({ success: false, error: 'Unknown action' }, 400);
  }

  // Activity-level execution authorization
  if (!body.task_id) {
    return json({ success: false, error: 'Missing required field: task_id' }, 400);
  }
  const authResult = await authorizeActivityExecution(db, user, body.task_id);
  if (authResult === null) return json({ success: false, error: 'Activity not found' }, 404);
  if (!authResult.authorized) return json({ success: false, error: authResult.reason }, 403);

  // Validate required fields
  const {
    project_id, task_id, communication_type,
    to_recipients, cc_recipients,
    subject, message,
    send_in_app, send_email, request_id,
  } = body;

  const result = await sendManualCommunication(db, companyId, user.access_type || user.role || 'read_only', {
    project_id,
    task_id,
    sender_user_id: user.id,
    communication_type,
    to_recipients: to_recipients || [],
    cc_recipients: cc_recipients || [],
    subject: subject || '',
    message: message || '',
    send_in_app: send_in_app !== false,
    send_email: send_email === true,
    request_id: request_id || '',
  });

  if (!result.success) {
    return json({ success: false, error: result.error }, 400);
  }

  return json({ success: true, data: result.data });
};
