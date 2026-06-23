/**
 * Workflow Service v2.0 (SaaS-Ready)
 * Dynamic department task creation from rfq_department_targets.
 * No hardcoded department names — all resolved from DB.
 */

import type { RfqStatus, TaskStatus, DepartmentCode, ManagementAction } from './types';
import { STAGE_OWNER } from './types';
import { validateTransition, validateEntryConditions, validateTaskTransition, validateRevision } from './validation';
import type { TransitionRequest, RfqContext, TaskTransitionRequest, RevisionRequest } from './validation';

function id() { return crypto.randomUUID(); }
function now() { return new Date().toISOString().replace('T', ' ').slice(0, 19); }

// ============================================================
// RFQ STATUS TRANSITION
// ============================================================

export async function transitionRfqStatus(
  db: D1Database,
  rfqId: string,
  toStatus: RfqStatus,
  userId: string,
  userDept: DepartmentCode,
  companyId: string,
  reason?: string
): Promise<{ success: boolean; errors: string[] }> {
  const rfq = await db.prepare(
    `SELECT current_status FROM rfqs WHERE id = ? AND company_id = ?`
  ).bind(rfqId, companyId).first<{ current_status: RfqStatus }>();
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

  // Side effects: create department tasks dynamically when entering department_reviews
  if (toStatus === 'department_reviews') {
    const taskStmts = await createDepartmentTasks(db, rfqId, companyId, userId);
    stmts.push(...taskStmts);
  }

  await db.batch(stmts);
  return { success: true, errors: [] };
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

  // Dynamic: query all department tasks regardless of department type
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
// CREATE DEPARTMENT TASKS (dynamic — reads from rfq_department_targets)
// ============================================================

async function createDepartmentTasks(db: D1Database, rfqId: string, companyId: string, assignedBy: string): Promise<D1PreparedStatement[]> {
  // Dynamically fetches whatever departments were targeted for this RFQ
  const targets = await db.prepare(
    `SELECT department_id, target_date FROM rfq_department_targets WHERE rfq_id = ? AND company_id = ?`
  ).bind(rfqId, companyId).all<{ department_id: string; target_date: string }>();

  const stmts: D1PreparedStatement[] = [];
  const ts = now();

  for (const target of targets.results || []) {
    // Prefer department manager, fallback to any active user in that department
    const assignee = await db.prepare(
      `SELECT u.id FROM users u
       LEFT JOIN departments d ON d.id = ? AND d.manager_id = u.id
       WHERE u.department_id = ? AND u.company_id = ? AND u.is_active = 1
       ORDER BY CASE WHEN d.manager_id = u.id THEN 0 ELSE 1 END
       LIMIT 1`
    ).bind(target.department_id, target.department_id, companyId).first<{ id: string }>();

    if (assignee) {
      const taskId = id();
      stmts.push(
        db.prepare(
          `INSERT INTO rfq_department_tasks (id, company_id, rfq_id, department_id, assigned_to, assigned_by, assigned_date, target_date, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'assigned', ?, ?)`
        ).bind(taskId, companyId, rfqId, target.department_id, assignee.id, assignedBy, ts, target.target_date, ts, ts)
      );
      stmts.push(
        db.prepare(
          `INSERT INTO notifications (id, company_id, user_id, rfq_id, notification_type, title, message, created_at) VALUES (?, ?, ?, ?, 'task_assigned', 'New Task Assigned', ?, ?)`
        ).bind(id(), companyId, assignee.id, rfqId, 'You have been assigned a department review task.', ts)
      );
      const email = await db.prepare(`SELECT email FROM users WHERE id = ?`).bind(assignee.id).first<{ email: string }>();
      if (email) {
        stmts.push(
          db.prepare(
            `INSERT INTO email_queue (id, company_id, rfq_id, recipient_email, email_type, subject, status, created_at) VALUES (?, ?, ?, ?, 'task_assigned', 'New RFQ Review Task Assigned', 'pending', ?)`
          ).bind(id(), companyId, rfqId, email.email, ts)
        );
      }
    }
  }
  return stmts;
}

// ============================================================
// TASK STATUS TRANSITION
// ============================================================

export async function transitionTaskStatus(
  db: D1Database,
  taskId: string,
  toStatus: TaskStatus,
  userId: string,
  companyId: string,
  opts: { remarks?: string; rejection_category?: string; rejection_reason?: string; clarification_reason?: string } = {}
): Promise<{ success: boolean; errors: string[] }> {
  const task = await db.prepare(
    `SELECT id, rfq_id, status, assigned_by, department_id FROM rfq_department_tasks WHERE id = ? AND company_id = ?`
  ).bind(taskId, companyId).first<{ id: string; rfq_id: string; status: TaskStatus; assigned_by: string; department_id: string }>();
  if (!task) return { success: false, errors: ['Task not found.'] };

  const req: TaskTransitionRequest = {
    task_id: taskId, from_status: task.status, to_status: toStatus, user_id: userId,
    remarks: opts.remarks, rejection_category: opts.rejection_category as any, rejection_reason: opts.rejection_reason, clarification_reason: opts.clarification_reason,
  };
  const result = validateTaskTransition(req);
  if (!result.allowed) return { success: false, errors: result.errors };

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
  if (toStatus === 'rejected') {
    stmts.push(
      db.prepare(`INSERT INTO notifications (id, company_id, user_id, rfq_id, notification_type, title, message, created_at) VALUES (?, ?, ?, ?, 'task_rejected', 'Task Rejected', ?, ?)`)
        .bind(id(), companyId, task.assigned_by, task.rfq_id, `Task rejected: ${opts.rejection_reason}`, ts)
    );
  }
  if (toStatus === 'clarification_requested') {
    stmts.push(
      db.prepare(`INSERT INTO notifications (id, company_id, user_id, rfq_id, notification_type, title, message, created_at) VALUES (?, ?, ?, ?, 'clarification_requested', 'Clarification Needed', ?, ?)`)
        .bind(id(), companyId, task.assigned_by, task.rfq_id, `Clarification requested: ${opts.clarification_reason}`, ts)
    );
  }

  await db.batch(stmts);
  return { success: true, errors: [] };
}

// ============================================================
// MANAGEMENT REVIEW ACTION
// ============================================================

export async function managementAction(
  db: D1Database,
  rfqId: string,
  action: ManagementAction,
  userId: string,
  companyId: string,
  reason?: string
): Promise<{ success: boolean; errors: string[] }> {
  if (action === 'approve') {
    return transitionRfqStatus(db, rfqId, 'quote_ready', userId, 'MGMT', companyId, 'Management approved');
  }
  if (action === 'reject' || action === 'rework') {
    if (!reason) return { success: false, errors: ['Rejection/rework reason is mandatory.'] };
    return transitionRfqStatus(db, rfqId, 'pricing_review', userId, 'MGMT', companyId, reason);
  }
  return { success: false, errors: ['Invalid management action.'] };
}

// ============================================================
// RFQ REVISION (dynamic — uses department IDs not codes)
// ============================================================

export async function createRevision(
  db: D1Database,
  rfqId: string,
  userId: string,
  userDept: DepartmentCode,
  companyId: string,
  data: { customer_revision: string; revision_reason: string; affected_department_ids: string[]; has_documents: boolean }
): Promise<{ success: boolean; errors: string[]; revision_number?: number }> {
  const req: RevisionRequest = { rfq_id: rfqId, user_department: userDept, ...data };
  const result = validateRevision(req);
  if (!result.allowed) return { success: false, errors: result.errors };

  const rfq = await db.prepare(`SELECT revision_count FROM rfqs WHERE id = ? AND company_id = ?`).bind(rfqId, companyId).first<{ revision_count: number }>();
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

  // Mark only affected department tasks as revision_pending (by department ID)
  for (const deptId of data.affected_department_ids) {
    stmts.push(
      db.prepare(`UPDATE rfq_department_tasks SET status = 'revision_pending', revision_required = 1, updated_at = ? WHERE rfq_id = ? AND company_id = ? AND department_id = ? AND status = 'completed'`)
        .bind(ts, rfqId, companyId, deptId)
    );
  }

  await db.batch(stmts);
  return { success: true, errors: [], revision_number: nextRev };
}

// ============================================================
// RFQ OUTCOME
// ============================================================

export async function recordOutcome(
  db: D1Database,
  rfqId: string,
  outcome: 'won' | 'lost' | 'hold' | 'cancelled',
  userId: string,
  companyId: string,
  opts: { loss_reason?: string; business_value?: number } = {}
): Promise<{ success: boolean; errors: string[] }> {
  const result = await transitionRfqStatus(db, rfqId, outcome as RfqStatus, userId, 'BD', companyId, opts.loss_reason);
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
