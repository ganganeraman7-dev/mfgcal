import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { resolveAccessType } from '../../../lib/rbac';
import {
  canSendReminderV2,
  canEscalateToManager,
  canEscalateToManagement,
  isTerminalRfq,
  validateCommunicationRequest,
  type ManualCommunicationRequest,
  type CommunicationType,
  type RecipientInput,
} from '../../../lib/reminders/communication-service';
import {
  sendManualCommunication,
  resolveDepartmentManager,
  resolveManagementRecipient,
  getCommunicationHistory,
} from '../../../lib/reminders/communication-send';
import { buildDefaultSubject, buildDefaultMessage } from '../../../lib/reminders/communication-defaults';
import {
  resolveCurrentlyActionableRfqTasks,
  getWorkflowParticipants,
  searchCompanyUsers,
  type ActionableTask,
} from '../../../lib/reminders/recipient-resolution';
import { sendEmail } from '../../../lib/email';

const json = (d: any, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'Content-Type': 'application/json' } });

export const POST: APIRoute = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);

  const accessType = resolveAccessType(user);
  const db = env.DB;
  let body: any;
  try {
    body = await request.json();
  } catch (parseErr: any) {
    return json({ error: 'Invalid JSON body' }, 400);
  }
  const { action } = body;

  try {
    // ──────────────────────────────────────────────────────────────
    // ACTION: send_communication (Send Reminder / Escalate to Manager / Escalate to Management)
    // ──────────────────────────────────────────────────────────────
    if (action === 'send_communication') {
      const commType: CommunicationType = body.communication_type;

      // Permission check
      if (commType === 'reminder' && !canSendReminderV2(accessType)) {
        return json({ error: 'You do not have permission to send reminders.' }, 403);
      }
      if (commType === 'manager_escalation' && !canEscalateToManager(accessType)) {
        return json({ error: 'You do not have permission to escalate to manager.' }, 403);
      }
      if (commType === 'management_escalation' && !canEscalateToManagement(accessType)) {
        return json({ error: 'You do not have permission to escalate to management.' }, 403);
      }

      // Verify RFQ belongs to company and is not terminal
      const rfq = await db.prepare(
        `SELECT id, status, company_id FROM rfqs WHERE id = ? AND company_id = ?`
      ).bind(body.rfq_id, user.company_id).first<{ id: string; status: string; company_id: string }>();

      if (!rfq) {
        return json({ error: 'RFQ not found or access denied' }, 404);
      }
      if (isTerminalRfq(rfq.status)) {
        return json({ error: 'Cannot send communications for completed/archived RFQs' }, 400);
      }

      // Tenant isolation: verify internal user_ids belong to same company
      const recipients: RecipientInput[] = body.recipients || [];
      for (const r of recipients) {
        if (r.user_id && !r.is_external) {
          const userCheck = await db.prepare(
            `SELECT id FROM users WHERE id = ? AND company_id = ?`
          ).bind(r.user_id, user.company_id).first<{ id: string }>();
          if (!userCheck) {
            return json({ error: `Recipient user ${r.user_id} not found in your company` }, 400);
          }
        }
      }

      const req: ManualCommunicationRequest = {
        company_id: user.company_id,
        rfq_id: body.rfq_id,
        communication_type: commType,
        sent_by_user_id: user.id,
        sent_by_name: user.name || user.email,
        request_id: body.request_id,
        recipients,
        subject: (body.subject || '').trim(),
        message: (body.message || '').trim(),
        workflow_step_id: body.workflow_step_id || undefined,
        department_task_id: body.department_task_id || undefined,
      };

      const result = await sendManualCommunication(db, req);

      // Immediately send queued emails (don't wait for cron)
      if (result.success && result.communication_id) {
        try {
          const pendingEmails = await db.prepare(
            `SELECT id, recipient_email, subject, body_html FROM email_queue WHERE rfq_id = ? AND status = 'pending' AND created_at >= datetime('now', '-30 seconds') ORDER BY created_at DESC LIMIT 20`
          ).bind(body.rfq_id).all<{ id: string; recipient_email: string; subject: string; body_html: string }>();

          for (const email of pendingEmails.results || []) {
            try {
              const emailResult = await sendEmail(env.BREVO_API_KEY, {
                to: email.recipient_email,
                subject: email.subject,
                html: email.body_html,
              });
              if (emailResult.success) {
                await db.prepare(`UPDATE email_queue SET status = 'sent', sent_at = datetime('now') WHERE id = ?`).bind(email.id).run();
              } else {
                await db.prepare(`UPDATE email_queue SET status = 'retrying', retry_count = 1, email_error = ? WHERE id = ?`).bind(emailResult.error || 'Send failed', email.id).run();
              }
            } catch (emailErr: any) {
              console.error('[RFQ Communications] Email send error:', emailErr?.message);
            }
          }
        } catch (queueErr: any) {
          // Non-fatal: emails will be picked up by cron later
          console.error('[RFQ Communications] Immediate email delivery failed:', queueErr?.message);
        }
      }

      return json(result, result.success ? 200 : 400);
    }

    // ──────────────────────────────────────────────────────────────
    // ACTION: get_defaults (resolve recipients + default subject/message)
    // Uses the CANONICAL resolveCurrentlyActionableRfqTasks() resolver
    // which correctly handles both sequential and parallel workflows.
    // ──────────────────────────────────────────────────────────────
    if (action === 'get_defaults') {
      const commType: CommunicationType = body.communication_type;
      const rfqId = body.rfq_id;

      // Get RFQ context
      const rfq = await db.prepare(`
        SELECT r.id, r.rfq_number, r.status, r.assigned_to, r.user_id,
               c.company_name as customer_name
        FROM rfqs r
        LEFT JOIN customers c ON r.customer_id = c.id
        WHERE r.id = ? AND r.company_id = ?
      `).bind(rfqId, user.company_id).first<any>();

      if (!rfq) return json({ error: 'RFQ not found' }, 404);

      // ── Use canonical resolver: supports parallel + sequential ──
      // Wrapped in try-catch so that resolver failures don't crash the entire handler.
      // If the resolver throws, fall back to DIRECT rfq_department_tasks query.
      let actionableResult: { tasks: ActionableTask[]; stage_label: string; is_parallel: boolean; parallel_group: number | null; primary_step_id: string | null };
      try {
        actionableResult = await resolveCurrentlyActionableRfqTasks(db, user.company_id, rfqId);
      } catch (resolverErr: any) {
        console.error('[RFQ get_defaults] Resolver threw, using direct fallback:', resolverErr?.message || resolverErr);
        actionableResult = { tasks: [], stage_label: '', is_parallel: false, parallel_group: null, primary_step_id: null };
      }

      // If resolver returned empty tasks (either from failure or from resolution chain issues),
      // try the DIRECT approach: query rfq_department_tasks without workflow engine indirection.
      // This mirrors Project Tracking's approach (query task table directly).
      if (actionableResult.tasks.length === 0 || actionableResult.tasks.every(t => t.owner_missing && t.task_id === '')) {
        try {
          const directResult = await db.prepare(`
            SELECT dt.id as task_id, dt.department_id, dt.assigned_to, dt.target_date, dt.status,
                   dt.workflow_step_id,
                   u.id as user_id, u.name as user_name, u.email as user_email,
                   u.status as user_status,
                   d.department_name
            FROM rfq_department_tasks dt
            LEFT JOIN users u ON dt.assigned_to = u.id AND u.company_id = ?
            LEFT JOIN departments d ON dt.department_id = d.id
            WHERE dt.rfq_id = ? AND dt.company_id = ?
              AND dt.status NOT IN ('completed', 'rejected')
            ORDER BY d.sort_order, d.department_name, dt.created_at DESC
          `).bind(user.company_id, rfqId, user.company_id).all<{
            task_id: string; department_id: string; assigned_to: string | null;
            target_date: string | null; status: string; workflow_step_id: string | null;
            user_id: string | null; user_name: string | null; user_email: string | null;
            user_status: string | null; department_name: string | null;
          }>();

          const rows = directResult.results || [];
          if (rows.length > 0) {
            const seenDepts = new Set<string>();
            const directTasks: ActionableTask[] = [];
            for (const row of rows) {
              if (seenDepts.has(row.department_id)) continue;
              seenDepts.add(row.department_id);
              const isActive = !row.user_status || row.user_status === 'active';
              directTasks.push({
                task_id: row.task_id,
                workflow_step_id: row.workflow_step_id || '',
                department_id: row.department_id,
                department_name: row.department_name || '',
                assigned_user_id: row.user_id || null,
                assigned_user_name: row.user_name || null,
                assigned_user_email: row.user_email || null,
                assigned_user_active: isActive,
                status: row.status || 'assigned',
                target_date: row.target_date || null,
                owner_missing: !row.user_id,
                email_missing: !!row.user_id && !row.user_email,
                owner_inactive: !!row.user_id && !isActive,
              });
            }
            actionableResult = {
              tasks: directTasks,
              stage_label: directTasks.length > 1 ? 'Department Review' : (directTasks[0]?.department_name || ''),
              is_parallel: directTasks.length > 1,
              parallel_group: null,
              primary_step_id: actionableResult.primary_step_id,
            };
          }
        } catch (directErr: any) {
          console.error('[RFQ get_defaults] Direct fallback also failed:', directErr?.message || directErr);
        }
      }

      const { tasks, stage_label, is_parallel, primary_step_id } = actionableResult;

      // Build context for subject/message generation
      const stageLabel = stage_label || 'Current Step';
      const pendingDepartments = tasks
        .filter(t => !t.owner_missing || t.department_name)
        .map(t => t.department_name)
        .filter(Boolean);

      // For parallel stage, use the list of pending departments in the message
      const assignedUserNames = tasks
        .filter(t => t.assigned_user_name && !t.owner_missing && !t.owner_inactive)
        .map(t => t.assigned_user_name!)
        .join(', ');

      // Get a representative target date
      const targetDates = tasks.map(t => t.target_date).filter(Boolean);
      const targetDate = targetDates.length > 0 ? targetDates[0]! : '';

      // Status-based fallback for stage label (if workflow has no actionable tasks)
      let effectiveStageLabel = stageLabel;
      if (!effectiveStageLabel && rfq.status) {
        const STATUS_DEPT_MAP: Record<string, string> = {
          new: 'Business Development', reviewing: 'Product Development',
          parallel_review: 'Department Review', consolidation: 'Product Development',
          costing: 'Customer Pricing', management_review: 'Management',
          quote_ready: 'Customer Pricing', quote_sent: 'Business Development',
        };
        effectiveStageLabel = STATUS_DEPT_MAP[rfq.status] || '';
      }

      const ctx = {
        rfq_number: rfq.rfq_number || rfq.id,
        customer_name: rfq.customer_name || undefined,
        department_name: effectiveStageLabel || undefined,
        step_name: effectiveStageLabel || undefined,
        target_date: targetDate || undefined,
        assigned_user_name: assignedUserNames || undefined,
      };

      // Build default subject/message
      const defaultSubject = buildDefaultSubject(commType, ctx);
      const defaultMessage = buildDefaultMessage(commType, ctx);

      // ── Build recipients based on communication type ──
      let defaultRecipients: {
        type: string;
        user_id?: string;
        email: string;
        name?: string;
        role?: string;
        department_name?: string;
        department_id?: string;
      }[] = [];

      let managerConfigured = true;
      let managementConfigured = true;
      const warnings: string[] = [];
      const seenEmails = new Set<string>();

      // Helper: add recipient with deduplication
      const addRecipient = (type: 'to' | 'cc', task: ActionableTask | null, overrides?: {
        user_id?: string; email?: string; name?: string; role?: string;
        department_name?: string; department_id?: string;
      }) => {
        const email = overrides?.email || task?.assigned_user_email;
        if (!email) return;
        const emailLower = email.toLowerCase();
        if (seenEmails.has(emailLower)) return;
        seenEmails.add(emailLower);

        defaultRecipients.push({
          type,
          user_id: overrides?.user_id || task?.assigned_user_id || undefined,
          email,
          name: overrides?.name || task?.assigned_user_name || undefined,
          role: overrides?.role || 'Step Owner',
          department_name: overrides?.department_name || task?.department_name || '',
          department_id: overrides?.department_id || task?.department_id || '',
        });
      };

      if (commType === 'reminder') {
        // ── SEND REMINDER ──
        // Default TO: ALL valid currently pending task owners
        // For parallel stages, this means all 4 department owners (not just one)
        for (const task of tasks) {
          if (task.owner_missing) {
            warnings.push(`Owner not assigned for ${task.department_name}.`);
          } else if (task.owner_inactive) {
            warnings.push(`Owner for ${task.department_name} (${task.assigned_user_name}) is inactive.`);
          } else if (task.email_missing) {
            warnings.push(`Email not configured for ${task.assigned_user_name} (${task.department_name}).`);
          } else if (task.assigned_user_email) {
            addRecipient('to', task);
          }
        }
      } else if (commType === 'manager_escalation') {
        // ── ESCALATE TO MANAGER ──
        // Default TO: managers of ALL currently pending departments
        // Default CC: owners of ALL currently pending tasks
        const managersSeen = new Set<string>();

        for (const task of tasks) {
          if (task.department_id) {
            const mgr = await resolveDepartmentManager(db, user.company_id, task.department_id);
            if (mgr.configured && mgr.email) {
              const mgrEmailLower = mgr.email.toLowerCase();
              if (!managersSeen.has(mgrEmailLower) && !seenEmails.has(mgrEmailLower)) {
                managersSeen.add(mgrEmailLower);
                seenEmails.add(mgrEmailLower);
                defaultRecipients.push({
                  type: 'to',
                  user_id: mgr.user_id!,
                  email: mgr.email,
                  name: mgr.name || undefined,
                  role: 'Department Manager',
                  department_name: task.department_name,
                  department_id: task.department_id,
                });
              }
            } else {
              managerConfigured = false;
              warnings.push(`Manager not configured for ${task.department_name}.`);
            }
          } else {
            managerConfigured = false;
          }
        }

        // CC: task owners
        for (const task of tasks) {
          if (task.owner_missing) {
            // Already warned above for manager, don't double-warn
          } else if (task.owner_inactive) {
            warnings.push(`Owner for ${task.department_name} (${task.assigned_user_name}) is inactive.`);
          } else if (task.email_missing) {
            warnings.push(`Email not configured for ${task.assigned_user_name} (${task.department_name}).`);
          } else if (task.assigned_user_email) {
            addRecipient('cc', task);
          }
        }
      } else if (commType === 'management_escalation') {
        // ── ESCALATE TO MANAGEMENT ──
        // Default TO: configured Management recipient ONLY
        // Default CC: managers of pending departments + owners of pending tasks
        const mgmt = await resolveManagementRecipient(db, user.company_id);
        if (mgmt.configured && mgmt.email) {
          seenEmails.add(mgmt.email.toLowerCase());
          defaultRecipients.push({
            type: 'to',
            user_id: mgmt.user_id!,
            email: mgmt.email,
            name: mgmt.name || undefined,
            role: 'Management',
          });
        } else {
          managementConfigured = false;
          warnings.push('Management recipient not configured.');
        }

        // CC: department managers
        const managersSeen = new Set<string>();
        for (const task of tasks) {
          if (task.department_id) {
            const mgr = await resolveDepartmentManager(db, user.company_id, task.department_id);
            if (mgr.configured && mgr.email) {
              const mgrEmailLower = mgr.email.toLowerCase();
              if (!managersSeen.has(mgrEmailLower) && !seenEmails.has(mgrEmailLower)) {
                managersSeen.add(mgrEmailLower);
                seenEmails.add(mgrEmailLower);
                defaultRecipients.push({
                  type: 'cc',
                  user_id: mgr.user_id!,
                  email: mgr.email,
                  name: mgr.name || undefined,
                  role: 'Department Manager',
                  department_name: task.department_name,
                  department_id: task.department_id,
                });
              }
            }
          }
        }

        // CC: task owners
        for (const task of tasks) {
          if (!task.owner_missing && !task.owner_inactive && !task.email_missing && task.assigned_user_email) {
            addRecipient('cc', task);
          }
        }
      }

      // Determine overall owner_missing state
      const anyOwnerMissing = tasks.some(t => t.owner_missing);
      const allOwnersMissing = tasks.length > 0 && tasks.every(t => t.owner_missing);

      return json({
        defaults: {
          subject: defaultSubject,
          message: defaultMessage,
          recipients: defaultRecipients,
          workflow_step_id: primary_step_id || null,
          step_name: effectiveStageLabel,
          department_name: effectiveStageLabel,
          department_id: tasks.length === 1 ? tasks[0].department_id : '',
          target_date: targetDate,
          manager_configured: managerConfigured,
          management_configured: managementConfigured,
          owner_missing: allOwnersMissing,
          is_parallel: is_parallel,
          pending_departments: pendingDepartments,
          warnings,
        },
      });
    }

    // ──────────────────────────────────────────────────────────────
    // ACTION: get_history
    // ──────────────────────────────────────────────────────────────
    if (action === 'get_history') {
      if (!canSendReminderV2(accessType)) {
        return json({ error: 'Forbidden' }, 403);
      }
      const history = await getCommunicationHistory(db, body.rfq_id, user.company_id);
      return json({ history });
    }

    // ──────────────────────────────────────────────────────────────
    // ACTION: get_workflow_participants
    // ──────────────────────────────────────────────────────────────
    if (action === 'get_workflow_participants') {
      if (!canSendReminderV2(accessType)) return json({ error: 'Forbidden' }, 403);
      const participants = await getWorkflowParticipants(db, user.company_id, body.rfq_id);
      return json({ participants });
    }

    // ──────────────────────────────────────────────────────────────
    // ACTION: search_company_users
    // ──────────────────────────────────────────────────────────────
    if (action === 'search_company_users') {
      if (!canSendReminderV2(accessType)) return json({ error: 'Forbidden' }, 403);
      const query = (body.query || '').trim();
      if (query.length < 2) return json({ users: [] });
      const users = await searchCompanyUsers(db, user.company_id, query, body.exclude_ids || []);
      return json({ users });
    }

    // ──────────────────────────────────────────────────────────────
    // ACTION: get_internal_users (for recipient autocomplete)
    // ──────────────────────────────────────────────────────────────
    if (action === 'get_internal_users') {
      const users = await db.prepare(
        `SELECT id, name, email, access_type FROM users WHERE company_id = ? AND status = 'active' ORDER BY name`
      ).bind(user.company_id).all<{ id: string; name: string; email: string; access_type: string }>();
      return json({ users: users.results || [] });
    }

    return json({ error: 'Invalid action' }, 400);
  } catch (e: any) {
    console.error('[RFQ Communications API]', e?.message || e);
    return json({ error: e.message || 'Internal error' }, 500);
  }
};
