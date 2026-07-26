/**
 * Workflow Service v2.1 (SaaS-Ready + Full Email Notifications)
 * Every status transition dispatches email + in-app notifications.
 */

import type { RfqStatus, TaskStatus, DepartmentCode, ManagementAction } from './types';
import { STAGE_OWNER } from './types';
import { validateTransition, validateEntryConditions, validateTaskTransition, validateRevision } from './validation';
import type { TransitionRequest, RfqContext, TaskTransitionRequest, RevisionRequest } from './validation';
import {
  notifyRfqCreated, notifyRfqAssigned, notifyRfqCompleted,
  notifyClarificationRequested, notifyClarificationResolved, notifyRejected,
  notifyRevisionCreated, notifyManagementApprovalRequired,
  notifyManagementApproved, notifyManagementRejected,
  notifyQuoteSubmitted, notifyRfqOutcome,
  getRecipientsByDept, getRecipientById, getParticipatingDepts, dispatch,
} from '../notifications/service';

interface Env { BREVO_API_KEY: string }

function id() { return crypto.randomUUID(); }
function now() { return new Date().toISOString().replace('T', ' ').slice(0, 19); }

// ============================================================
// RFQ STATUS TRANSITION (with notifications)
// ============================================================

export async function transitionRfqStatus(
  db: D1Database,
  env: Env,
  rfqId: string,
  toStatus: RfqStatus,
  userId: string,
  userDept: DepartmentCode,
  companyId: string,
  reason?: string
): Promise<{ success: boolean; errors: string[] }> {
  const rfq = await db.prepare(
    `SELECT current_status, internal_rfq_number, rfq_owner_id, customer_id FROM rfqs WHERE id = ? AND company_id = ?`
  ).bind(rfqId, companyId).first<{ current_status: RfqStatus; internal_rfq_number: string; rfq_owner_id: string; customer_id: string }>();
  if (!rfq) return { success: false, errors: ['RFQ not found.'] };

  const transReq: TransitionRequest = { rfq_id: rfqId, from_status: rfq.current_status, to_status: toStatus, user_department: userDept, user_id: userId };
  const transResult = validateTransition(transReq);
  if (!transResult.allowed) return { success: false, errors: transResult.errors };

  const ctx = await buildRfqContext(db, rfqId, companyId, toStatus);
  const entryResult = validateEntryConditions(toStatus, ctx);
  if (!entryResult.allowed) return { success: false, errors: entryResult.errors };

  const ts = now();
  const stmts = [
    db.prepare(`UPDATE rfqs SET current_status = ?, updated_at = ? WHERE id = ? AND company_id = ?`)
      .bind(toStatus, ts, rfqId, companyId),
    db.prepare(`INSERT INTO rfq_status_history (id, company_id, rfq_id, old_status, new_status, changed_by, change_reason, changed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(id(), companyId, rfqId, rfq.current_status, toStatus, userId, reason || null, ts),
    db.prepare(`INSERT INTO rfq_activity_logs (id, company_id, rfq_id, action_type, old_value, new_value, performed_by, performed_at) VALUES (?, ?, ?, 'rfq.status_changed', ?, ?, ?, ?)`)
      .bind(id(), companyId, rfqId, JSON.stringify({ status: rfq.current_status }), JSON.stringify({ status: toStatus }), userId, ts),
  ];

  // Side effects: create department tasks when entering department_reviews
  if (toStatus === 'department_reviews') {
    const taskStmts = await createDepartmentTasks(db, rfqId, companyId, userId);
    stmts.push(...taskStmts);
  }

  await db.batch(stmts);

  // --- DISPATCH NOTIFICATIONS (fire-and-forget, don't block transition) ---
  const customer = await db.prepare(`SELECT customer_name FROM customers WHERE id = ?`).bind(rfq.customer_id).first<{ customer_name: string }>();
  const baseVars = {
    rfq_number: rfq.internal_rfq_number,
    customer_name: customer?.customer_name || '',
    rfq_link: `https://mfgcal.com/workspace/rfqs/${rfqId}/`,
  };

  try {
    await dispatchForTransition(db, env, companyId, rfqId, rfq.current_status, toStatus, userId, baseVars, reason);
  } catch (_) { /* notification failure should not break workflow */ }

  return { success: true, errors: [] };
}

// ============================================================
// DISPATCH NOTIFICATIONS BASED ON TARGET STATUS
// ============================================================

async function dispatchForTransition(
  db: D1Database, env: Env, companyId: string, rfqId: string,
  fromStatus: RfqStatus, toStatus: RfqStatus, triggeredBy: string,
  baseVars: Record<string, string>, reason?: string
): Promise<void> {
  switch (toStatus) {
    case 'rfq_preparation':
      // BD → PD: "New RFQ, prepare it"
      await notifyRfqCreated(db, env, companyId, rfqId, baseVars, triggeredBy);
      break;

    case 'department_reviews':
      // PD → All departments: handled by createDepartmentTasks (emails queued there)
      // Also notify BD that reviews started
      await dispatch(db, env, {
        type: 'rfq_assigned', company_id: companyId, rfq_id: rfqId,
        recipients: await getRecipientsByDept(db, companyId, 'BD'),
        vars: { ...baseVars, department: 'All Departments' },
        triggered_by: triggeredBy,
      });
      break;

    case 'development_consolidation':
      // All departments done → PD: "All reviews complete, consolidate"
      await notifyRfqCompleted(db, env, companyId, rfqId, baseVars, triggeredBy);
      break;

    case 'pricing_review':
      // PD/MGMT → Pricing: "Ready for pricing" or "Rework pricing"
      if (fromStatus === 'management_review') {
        await notifyManagementRejected(db, env, companyId, rfqId, { ...baseVars, rejection_reason: reason || '', remarks: reason || '' }, triggeredBy);
      } else {
        await dispatch(db, env, {
          type: 'rfq_assigned', company_id: companyId, rfq_id: rfqId,
          recipients: await getRecipientsByDept(db, companyId, 'PRICING'),
          vars: { ...baseVars, department: 'Customer Pricing' },
          triggered_by: triggeredBy,
        });
      }
      break;

    case 'management_review':
      // Pricing → MGMT: "Approval required"
      await notifyManagementApprovalRequired(db, env, companyId, rfqId, baseVars, triggeredBy);
      break;

    case 'quote_ready':
      // MGMT → Pricing: "Approved, prepare quotation"
      await notifyManagementApproved(db, env, companyId, rfqId, baseVars, triggeredBy);
      break;

    case 'quote_submitted':
      // Pricing → BD + MGMT: "Quote sent to customer"
      await notifyQuoteSubmitted(db, env, companyId, rfqId, baseVars, triggeredBy);
      break;

    case 'won':
    case 'lost':
    case 'hold':
    case 'cancelled':
      // Outcome → everyone
      await notifyRfqOutcome(db, env, companyId, rfqId, toStatus, { ...baseVars, rejection_reason: reason || '' }, triggeredBy);
      break;
  }
}

// ============================================================
// BUILD RFQ CONTEXT
// ============================================================

async function buildRfqContext(db: D1Database, rfqId: string, companyId: string, toStatus: RfqStatus): Promise<RfqContext> {
  const rfq = await db.prepare(
    `SELECT customer_id, internal_rfq_number, rfq_received_date, quote_due_date, assigned_development_user_id FROM rfqs WHERE id = ? AND company_id = ?`
  ).bind(rfqId, companyId).first<any>();

  const targets = await db.prepare(
    `SELECT COUNT(*) as cnt FROM rfq_department_targets WHERE rfq_id = ? AND company_id = ?`
  ).bind(rfqId, companyId).first<{ cnt: number }>();

  const tasks = await db.prepare(
    `SELECT dt.status, d.department_name FROM rfq_department_tasks dt JOIN departments d ON dt.department_id = d.id WHERE dt.rfq_id = ? AND dt.company_id = ?`
  ).bind(rfqId, companyId).all<{ status: string; department_name: string }>();

  const pendingTasks = (tasks.results || []).filter(t => t.status !== 'completed');
  const allComplete = (tasks.results || []).length > 0 && pendingTasks.length === 0;

  const pricing = await db.prepare(`SELECT id FROM rfq_pricing WHERE rfq_id = ?`).bind(rfqId).first();
  const quotation = await db.prepare(`SELECT id FROM rfq_attachments WHERE rfq_id = ? AND attachment_category = 'quotation'`).bind(rfqId).first();

  const mgmtDecision = await db.prepare(
    `SELECT new_status, change_reason FROM rfq_status_history WHERE rfq_id = ? AND old_status = 'management_review' ORDER BY changed_at DESC LIMIT 1`
  ).bind(rfqId).first<{ new_status: string; change_reason: string }>();

  return {
    has_customer: !!rfq?.customer_id,
    has_rfq_number: !!rfq?.internal_rfq_number,
    has_received_date: !!rfq?.rfq_received_date,
    has_due_date: !!rfq?.quote_due_date,
    has_development_assignee: !!rfq?.assigned_development_user_id,
    has_department_targets: (targets?.cnt || 0) > 0,
    development_remarks_complete: true,
    mandatory_fields_complete: !!rfq?.customer_id && !!rfq?.quote_due_date,
    attachments_verified: true,
    all_dept_tasks_complete: allComplete,
    pending_dept_tasks: pendingTasks.map(t => t.department_name),
    consolidation_complete: allComplete,
    pricing_complete: !!pricing,
    management_decision: mgmtDecision?.new_status === 'quote_ready' ? 'approved' : mgmtDecision?.new_status === 'pricing_review' ? 'rejected' : null,
    quotation_uploaded: !!quotation,
  };
}

// ============================================================
// CREATE DEPARTMENT TASKS (with email notifications)
// ============================================================

async function createDepartmentTasks(db: D1Database, rfqId: string, companyId: string, assignedBy: string): Promise<D1PreparedStatement[]> {
  const targets = await db.prepare(
    `SELECT department_id, target_date FROM rfq_department_targets WHERE rfq_id = ? AND company_id = ?`
  ).bind(rfqId, companyId).all<{ department_id: string; target_date: string }>();

  const stmts: D1PreparedStatement[] = [];
  const ts = now();

  // Load project_team_mappings for this RFQ's project
  const rfqProject = await db.prepare(`SELECT project_id FROM rfqs WHERE id = ? AND company_id = ?`).bind(rfqId, companyId).first<{ project_id: string | null }>();
  let ptmMap: Record<string, string> = {};
  if (rfqProject?.project_id) {
    const ptm = await db.prepare(`SELECT department_id, primary_owner_id FROM project_team_mappings WHERE project_id = ? AND company_id = ?`).bind(rfqProject.project_id, companyId).all<{ department_id: string; primary_owner_id: string }>();
    for (const m of ptm.results || []) ptmMap[m.department_id] = m.primary_owner_id;
  }

  for (const target of targets.results || []) {
    // Priority: project_team_mapping owner > department manager > dept_id user > access_type user
    let assigneeId = ptmMap[target.department_id] || null;
    if (!assigneeId) {
      try {
        const assignee = await db.prepare(
          `SELECT u.id FROM users u
           LEFT JOIN departments d ON d.id = ? AND d.manager_id = u.id
           WHERE u.department_id = ? AND u.company_id = ? AND (u.is_active = 1 OR u.status = 'active')
           ORDER BY CASE WHEN d.manager_id = u.id THEN 0 ELSE 1 END
           LIMIT 1`
        ).bind(target.department_id, target.department_id, companyId).first<{ id: string }>();
        assigneeId = assignee?.id || null;
      } catch {
        // department_id column may not exist yet (pre-migration 073) — skip to access_type fallback
      }
    }
    // Fallback: match by access_type derived from department name/code.
    // This handles users whose department_id hasn't been backfilled yet OR column doesn't exist.
    if (!assigneeId) {
      try {
        const dept = await db.prepare(`SELECT department_name, department_code FROM departments WHERE id = ?`).bind(target.department_id).first<{ department_name: string; department_code: string }>();
        if (dept) {
          const deptAccessType = dept.department_code.toLowerCase();
          const assignee = await db.prepare(
            `SELECT id FROM users WHERE access_type = ? AND company_id = ? AND (is_active = 1 OR status = 'active') LIMIT 1`
          ).bind(deptAccessType, companyId).first<{ id: string }>();
          assigneeId = assignee?.id || null;
          // Also try the department_name-derived form (e.g. 'mold_engineer' from 'Mold Engineer')
          if (!assigneeId) {
            const nameAccessType = dept.department_name.toLowerCase().replace(/\s+/g, '_');
            if (nameAccessType !== deptAccessType) {
              const assignee2 = await db.prepare(
                `SELECT id FROM users WHERE access_type = ? AND company_id = ? AND (is_active = 1 OR status = 'active') LIMIT 1`
              ).bind(nameAccessType, companyId).first<{ id: string }>();
              assigneeId = assignee2?.id || null;
            }
          }
        }
      } catch {}
    }

    if (assigneeId) {
      const taskId = id();
      stmts.push(
        db.prepare(
          `INSERT INTO rfq_department_tasks (id, company_id, rfq_id, department_id, assigned_to, assigned_by, assigned_date, target_date, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'assigned', ?, ?)`
        ).bind(taskId, companyId, rfqId, target.department_id, assigneeId, assignedBy, ts, target.target_date, ts, ts)
      );
      const email = await db.prepare(`SELECT email FROM users WHERE id = ?`).bind(assigneeId).first<{ email: string }>();
      if (email) {
        const dept = await db.prepare(`SELECT department_name FROM departments WHERE id = ?`).bind(target.department_id).first<{ department_name: string }>();
        const rfq = await db.prepare(`SELECT internal_rfq_number FROM rfqs WHERE id = ?`).bind(rfqId).first<{ internal_rfq_number: string }>();
        const subject = `RFQ Assigned: ${rfq?.internal_rfq_number || ''} — ${dept?.department_name || ''}`;
        const bodyHtml = `<p>You have been assigned a review task for <strong>${rfq?.internal_rfq_number || ''}</strong> in <strong>${dept?.department_name || ''}</strong>. Target date: ${target.target_date}.</p><p><a href="https://mfgcal.com/workspace/rfqs/${rfqId}">View Task →</a></p>`;
        stmts.push(
          db.prepare(
            `INSERT INTO email_queue (id, company_id, rfq_id, recipient_email, email_type, subject, status, created_at, retry_count, body_html) VALUES (?, ?, ?, ?, 'rfq_assigned', ?, 'pending', ?, 0, ?)`
          ).bind(id(), companyId, rfqId, email.email, subject, ts, bodyHtml)
        );
        stmts.push(
          db.prepare(
            `INSERT INTO notifications (id, company_id, user_id, rfq_id, notification_type, title, message, is_read, created_at) VALUES (?, ?, ?, ?, 'rfq_assigned', ?, ?, 0, ?)`
          ).bind(id(), companyId, assigneeId, rfqId, subject, `Review task assigned: ${dept?.department_name || ''}`, ts)
        );
      }
    }
  }
  return stmts;
}

// ============================================================
// TASK STATUS TRANSITION (with email notifications)
// ============================================================

export async function transitionTaskStatus(
  db: D1Database,
  env: Env,
  taskId: string,
  toStatus: TaskStatus,
  userId: string,
  companyId: string,
  opts: { remarks?: string; rejection_category?: string; rejection_reason?: string; clarification_reason?: string } = {}
): Promise<{ success: boolean; errors: string[] }> {
  const task = await db.prepare(
    `SELECT dt.id, dt.rfq_id, dt.status, dt.assigned_by, dt.assigned_to, dt.department_id,
            d.department_name, d.department_code,
            r.internal_rfq_number, c.customer_name
     FROM rfq_department_tasks dt
     JOIN departments d ON dt.department_id = d.id
     JOIN rfqs r ON dt.rfq_id = r.id
     LEFT JOIN customers c ON r.customer_id = c.id
     WHERE dt.id = ? AND dt.company_id = ?`
  ).bind(taskId, companyId).first<{
    id: string; rfq_id: string; status: TaskStatus; assigned_by: string; assigned_to: string;
    department_id: string; department_name: string; department_code: string;
    internal_rfq_number: string; customer_name: string;
  }>();
  if (!task) return { success: false, errors: ['Task not found.'] };

  const req: TaskTransitionRequest = {
    task_id: taskId, from_status: task.status, to_status: toStatus, user_id: userId,
    remarks: opts.remarks, rejection_category: opts.rejection_category as any, rejection_reason: opts.rejection_reason, clarification_reason: opts.clarification_reason,
  };
  const result = validateTaskTransition(req);
  if (!result.allowed) return { success: false, errors: result.errors };

  // Document upload requirement: at least 1 document must be uploaded by the department before completing
  if (toStatus === 'completed') {
    const docCount = await db.prepare(
      `SELECT COUNT(*) as cnt FROM documents WHERE rfq_id = ? AND company_id = ? AND department_id = ?`
    ).bind(task.rfq_id, companyId, task.department_id).first<{ cnt: number }>();
    if (!docCount || docCount.cnt < 1) {
      return { success: false, errors: [`Please upload at least one document for ${task.department_name} before completing the review.`] };
    }
  }

  const ts = now();
  const stmts: D1PreparedStatement[] = [
    db.prepare(`UPDATE rfq_department_tasks SET status = ?, remarks = ?, rejection_reason = ?, clarification_reason = ?, updated_at = ? WHERE id = ? AND company_id = ?`)
      .bind(toStatus, opts.remarks || null, opts.rejection_reason || null, opts.clarification_reason || null, ts, taskId, companyId),
    db.prepare(`INSERT INTO rfq_activity_logs (id, company_id, rfq_id, action_type, old_value, new_value, performed_by, performed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(id(), companyId, task.rfq_id, `task.${toStatus}`, JSON.stringify({ status: task.status }), JSON.stringify({ status: toStatus, remarks: opts.remarks }), userId, ts),
  ];

  if (toStatus === 'completed') {
    stmts.push(db.prepare(`UPDATE rfq_department_tasks SET actual_completion_date = ? WHERE id = ?`).bind(ts, taskId));
  }

  await db.batch(stmts);

  // --- DISPATCH EMAIL NOTIFICATIONS ---
  const baseVars = {
    rfq_number: task.internal_rfq_number,
    customer_name: task.customer_name || '',
    department: task.department_name,
    rfq_link: `https://mfgcal.com/workspace/rfqs/${task.rfq_id}/`,
  };

  try {
    if (toStatus === 'rejected') {
      await notifyRejected(db, env, companyId, task.rfq_id, task.assigned_by, {
        ...baseVars, rejection_reason: opts.rejection_reason || '', remarks: opts.remarks || '',
      }, userId);
    } else if (toStatus === 'clarification_requested') {
      await notifyClarificationRequested(db, env, companyId, task.rfq_id, task.assigned_by, {
        ...baseVars, clarification_reason: opts.clarification_reason || '', assigned_user: '',
      }, userId);
    } else if (toStatus === 'in_progress' && task.status === 'clarification_requested') {
      // Clarification resolved → notify the person who requested it
      await notifyClarificationResolved(db, env, companyId, task.rfq_id, task.assigned_to, {
        ...baseVars, remarks: opts.remarks || 'Clarification provided',
      }, userId);
    } else if (toStatus === 'completed') {
      // Task completed → notify PD (assigned_by)
      await dispatch(db, env, {
        type: 'rfq_completed', company_id: companyId, rfq_id: task.rfq_id,
        recipients: (await getRecipientById(db, task.assigned_by)) ? [await getRecipientById(db, task.assigned_by) as any] : [],
        vars: { ...baseVars, completion_date: ts },
        triggered_by: userId,
      });
    }
  } catch (_) { /* notification failure should not break workflow */ }

  return { success: true, errors: [] };
}

// ============================================================
// MANAGEMENT REVIEW ACTION (with email notifications)
// ============================================================

export async function managementAction(
  db: D1Database,
  env: Env,
  rfqId: string,
  action: ManagementAction,
  userId: string,
  companyId: string,
  reason?: string
): Promise<{ success: boolean; errors: string[] }> {
  if (action === 'approve') {
    return transitionRfqStatus(db, env, rfqId, 'quote_ready', userId, 'MGMT', companyId, 'Management approved');
  }
  if (action === 'reject' || action === 'rework') {
    if (!reason) return { success: false, errors: ['Rejection/rework reason is mandatory.'] };
    return transitionRfqStatus(db, env, rfqId, 'pricing_review', userId, 'MGMT', companyId, reason);
  }
  return { success: false, errors: ['Invalid management action.'] };
}

// ============================================================
// RFQ REVISION (with email notifications)
// ============================================================

export async function createRevision(
  db: D1Database,
  env: Env,
  rfqId: string,
  userId: string,
  userDept: DepartmentCode,
  companyId: string,
  data: { customer_revision: string; revision_reason: string; affected_department_ids: string[]; has_documents: boolean }
): Promise<{ success: boolean; errors: string[]; revision_number?: number }> {
  const req: RevisionRequest = { rfq_id: rfqId, user_department: userDept, ...data };
  const result = validateRevision(req);
  if (!result.allowed) return { success: false, errors: result.errors };

  const rfq = await db.prepare(`SELECT revision_count, internal_rfq_number, customer_id FROM rfqs WHERE id = ? AND company_id = ?`).bind(rfqId, companyId).first<{ revision_count: number; internal_rfq_number: string; customer_id: string }>();
  if (!rfq) return { success: false, errors: ['RFQ not found.'] };

  const nextRev = rfq.revision_count + 1;
  const ts = now();
  const revId = id();

  const stmts: D1PreparedStatement[] = [
    db.prepare(`INSERT INTO rfq_revisions (id, company_id, rfq_id, revision_number, revision_reason, created_by, revision_date, affected_departments, revision_status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`)
      .bind(revId, companyId, rfqId, nextRev, data.revision_reason, userId, ts, JSON.stringify(data.affected_department_ids), ts),
    db.prepare(`UPDATE rfqs SET revision_count = ?, customer_revision = ?, updated_at = ? WHERE id = ? AND company_id = ?`)
      .bind(nextRev, data.customer_revision, ts, rfqId, companyId),
    db.prepare(`INSERT INTO rfq_activity_logs (id, company_id, rfq_id, action_type, new_value, performed_by, performed_at) VALUES (?, ?, ?, 'rfq.revision_created', ?, ?, ?)`)
      .bind(id(), companyId, rfqId, JSON.stringify({ revision: nextRev, reason: data.revision_reason }), userId, ts),
  ];

  // Mark affected department tasks as revision_pending
  for (const deptId of data.affected_department_ids) {
    stmts.push(
      db.prepare(`UPDATE rfq_department_tasks SET status = 'revision_pending', revision_required = 1, updated_at = ? WHERE rfq_id = ? AND company_id = ? AND department_id = ? AND status = 'completed'`)
        .bind(ts, rfqId, companyId, deptId)
    );
  }

  await db.batch(stmts);

  // --- DISPATCH: notify affected department users ---
  try {
    const deptCodes = await db.prepare(
      `SELECT department_code FROM departments WHERE id IN (${data.affected_department_ids.map(() => '?').join(',')}) AND company_id = ?`
    ).bind(...data.affected_department_ids, companyId).all<{ department_code: string }>();

    const customer = await db.prepare(`SELECT customer_name FROM customers WHERE id = ?`).bind(rfq.customer_id).first<{ customer_name: string }>();
    await notifyRevisionCreated(db, env, companyId, rfqId, (deptCodes.results || []).map(d => d.department_code), {
      rfq_number: rfq.internal_rfq_number,
      customer_name: customer?.customer_name || '',
      revision_number: String(nextRev),
      remarks: data.revision_reason,
      rfq_link: `https://mfgcal.com/workspace/rfqs/${rfqId}/`,
    }, userId);
  } catch (_) { /* notification failure should not break workflow */ }

  return { success: true, errors: [], revision_number: nextRev };
}

// ============================================================
// RFQ OUTCOME (with email notifications)
// ============================================================

export async function recordOutcome(
  db: D1Database,
  env: Env,
  rfqId: string,
  outcome: 'won' | 'lost' | 'hold' | 'cancelled',
  userId: string,
  companyId: string,
  opts: { loss_reason?: string; business_value?: number } = {}
): Promise<{ success: boolean; errors: string[] }> {
  const result = await transitionRfqStatus(db, env, rfqId, outcome as RfqStatus, userId, 'BD', companyId, opts.loss_reason);
  if (!result.success) return result;

  const ts = now();
  await db.batch([
    db.prepare(`INSERT INTO rfq_outcomes (id, company_id, rfq_id, outcome, outcome_date, loss_reason, business_value, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(id(), companyId, rfqId, outcome, ts, opts.loss_reason || null, opts.business_value || null, userId),
    db.prepare(`INSERT INTO rfq_activity_logs (id, company_id, rfq_id, action_type, new_value, performed_by, performed_at) VALUES (?, ?, ?, 'outcome.recorded', ?, ?, ?)`)
      .bind(id(), companyId, rfqId, JSON.stringify({ outcome, value: opts.business_value }), userId, ts),
  ]);

  return { success: true, errors: [] };
}
