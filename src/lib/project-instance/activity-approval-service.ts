/**
 * Activity Approval Service — Approval Lifecycle Management
 *
 * Phase 9.3: Approval Framework
 *
 * Provides:
 *   - Create approval request (triggered when activity transitions to 'submitted')
 *   - Approve activity (transition approval to 'approved', activity to 'completed')
 *   - Reject activity (transition approval to 'rejected', activity to 'in_progress')
 *   - List pending approvals (for a user, department, or project)
 *   - Get approval history (for an activity)
 *   - Validate approval permissions (only authorized approvers can decide)
 *   - Batch approval status (for activities grid display)
 *   - Lookup by activity (single task)
 *
 * Architecture Rules:
 *   - Approvals are SEPARATE from activity status (Decision #23)
 *   - Only ONE pending approval per activity at a time
 *   - Single approver for Version 1 (designed for future multi-approver support)
 *   - Rejection reason is MANDATORY
 *   - Activity must be 'submitted' to create approval request
 *   - Full history preserved (immutable once decided)
 *
 * Integration points:
 *   - activity-execution-service: calls createApprovalRequest on submission
 *   - activity-execution-service: called BY approveActivity/rejectActivity to transition status
 *
 * Platform Service compliance:
 *   - All operations scoped by company_id
 *   - Audit trail via timeline events
 *   - No hardcoded departments or users
 */

import type { ServiceResult, PaginatedResult } from './types';

// ─── Types ────────────────────────────────────────────────────────────────────

/** Approval request status */
export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

/** Approval request record (from activity_approval_requests table) */
export interface ApprovalRequest {
  id: string;
  company_id: string;
  project_id: string;
  task_id: string;
  requested_by: string;
  approver_user_id: string | null;
  approver_department_id: string | null;
  status: ApprovalStatus;
  requested_at: string;
  decided_at: string | null;
  decision_remarks: string | null;
  created_at: string;
  updated_at: string;
}

/** Input for creating an approval request */
export interface CreateApprovalInput {
  project_id: string;
  task_id: string;
  requested_by: string;
}

/** Input for approving an activity */
export interface ApproveInput {
  approval_id: string;
  approver_user_id: string;
  remarks?: string;
}

/** Input for rejecting an activity */
export interface RejectInput {
  approval_id: string;
  approver_user_id: string;
  remarks: string; // Required — must explain rejection
}

/** Options for listing pending approvals */
export interface ListApprovalsOptions {
  approver_user_id?: string;
  approver_department_id?: string;
  project_id?: string;
  status?: ApprovalStatus;
  page?: number;
  per_page?: number;
}

/** Pending approval with context (joined data for display) */
export interface PendingApproval {
  approval_id: string;
  task_id: string;
  task_name: string;
  task_code: string;
  project_id: string;
  project_name: string;
  project_number: string;
  requested_by: string;
  requested_by_name: string;
  requested_at: string;
  activity_category: string | null;
  activity_priority: string;
  approver_user_id: string | null;
  approver_department_id: string | null;
}

/** Approval decision result (returned after approve/reject) */
export interface ApprovalDecision {
  approval: ApprovalRequest;
  activity_status: string;
}

/** Batch approval status for a single task (for grid display) */
export interface ApprovalStatusInfo {
  task_id: string;
  has_active_request: boolean;
  current_status: ApprovalStatus | null;
  latest_decided_at: string | null;
  /** Configured approver name (from task config, for grid display) */
  configured_approver_name: string | null;
}

// ─── Internal Utility ─────────────────────────────────────────────────────────

function generateId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(21));
  return Array.from(bytes).map(b => b.toString(36)).join('').slice(0, 21);
}

function nowISO(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

// ─── Constants ────────────────────────────────────────────────────────────────

const DEFAULT_PAGE = 1;
const DEFAULT_PER_PAGE = 25;
const MAX_PER_PAGE = 100;

// ─── Core Functions ───────────────────────────────────────────────────────────

/**
 * Create an approval request when an activity is submitted.
 *
 * Validation:
 *   - Activity must exist and belong to the company
 *   - Activity must be in 'submitted' status
 *   - Activity must have requires_approval = 1
 *   - No existing PENDING approval request for this activity
 *
 * Approver resolution:
 *   - If task.approval_department_id is set, resolve primary owner from project team
 *   - If no primary owner found, leave approver_user_id NULL (any admin can approve)
 *   - approver_department_id is always set from the task config
 *
 * Designed for future multi-approver support:
 *   - Currently creates a single approval request
 *   - Future versions can create multiple requests (parallel/sequential) without schema changes
 */
export async function createApprovalRequest(
  db: D1Database,
  companyId: string,
  input: CreateApprovalInput
): Promise<ServiceResult<ApprovalRequest>> {
  // Validate activity exists and is in correct state
  const task = await db.prepare(
    `SELECT id, project_id, status, requires_approval, approval_department_id, approval_user_id, task_name
     FROM project_tasks
     WHERE id = ? AND company_id = ?`
  ).bind(input.task_id, companyId).first<any>();

  if (!task) {
    return { success: false, error: 'Activity not found' };
  }

  if (task.status !== 'submitted') {
    return { success: false, error: 'Activity must be in submitted status to create approval request' };
  }

  if (task.requires_approval !== 1) {
    return { success: false, error: 'Activity does not require approval' };
  }

  // Check for existing pending approval
  const existingPending = await db.prepare(
    `SELECT id FROM activity_approval_requests
     WHERE task_id = ? AND company_id = ? AND status = 'pending'`
  ).bind(input.task_id, companyId).first<{ id: string }>();

  if (existingPending) {
    return { success: false, error: 'An active approval request already exists for this activity' };
  }

  // Detect resubmission: if there's a prior rejected approval for this task,
  // this is a resubmission cycle (not a first-time approval request).
  const priorRejected = await db.prepare(
    `SELECT id FROM activity_approval_requests
     WHERE task_id = ? AND company_id = ? AND status = 'rejected'
     ORDER BY decided_at DESC LIMIT 1`
  ).bind(input.task_id, companyId).first<{ id: string }>();

  const isResubmission = !!priorRejected;

  // Resolve approver — priority: approval_user_id (explicit) > department primary owner
  let approverUserId: string | null = task.approval_user_id || null;
  const approverDepartmentId = task.approval_department_id || null;

  if (!approverUserId && approverDepartmentId) {
    // Resolve primary owner of the approval department in this project's team
    const primaryOwner = await db.prepare(
      `SELECT primary_owner_id as user_id FROM project_team_mappings
       WHERE project_id = ? AND company_id = ? AND department_id = ?
       LIMIT 1`
    ).bind(input.project_id, companyId, approverDepartmentId).first<{ user_id: string }>();

    if (primaryOwner) {
      approverUserId = primaryOwner.user_id;
    }
  }

  // Create the approval request
  const now = nowISO();
  const id = generateId();

  await db.prepare(
    `INSERT INTO activity_approval_requests (
       id, company_id, project_id, task_id, requested_by,
       approver_user_id, approver_department_id,
       status, requested_at, decided_at, decision_remarks,
       created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, NULL, NULL, ?, ?)`
  ).bind(
    id, companyId, input.project_id, input.task_id, input.requested_by,
    approverUserId, approverDepartmentId,
    now, now, now
  ).run();

  const approvalRequest: ApprovalRequest = {
    id,
    company_id: companyId,
    project_id: input.project_id,
    task_id: input.task_id,
    requested_by: input.requested_by,
    approver_user_id: approverUserId,
    approver_department_id: approverDepartmentId,
    status: 'pending',
    requested_at: now,
    decided_at: null,
    decision_remarks: null,
    created_at: now,
    updated_at: now,
  };

  // ── APPROVAL NOTIFICATION (Phase 9.5) ───────────────────────────────────────
  // Notify the approver that an activity requires their approval.
  // Uses 'approval_resubmitted' when this is a resubmission after rejection.
  // Notification failure NEVER blocks or rolls back the approval request.
  if (approverUserId) {
    const notifEventType = isResubmission ? 'approval_resubmitted' : 'approval_requested';
    try {
      const { waitUntil } = await import('cloudflare:workers');
      const notifPromise = (async () => {
        try {
          const { dispatchApprovalNotification } = await import('./activity-approval-notification-service');
          await dispatchApprovalNotification(db, companyId, id, input.task_id, input.project_id, notifEventType);
        } catch (notifErr: any) {
          console.error(`[ApprovalService] Approval notification failed: ${notifErr.message}`);
        }
      })();
      waitUntil(notifPromise);
    } catch {
      import('./activity-approval-notification-service').then(
        ({ dispatchApprovalNotification }) => dispatchApprovalNotification(db, companyId, id, input.task_id, input.project_id, notifEventType)
      ).catch((e: any) => console.error(`[ApprovalService] Approval notification failed: ${e.message}`));
    }
  }

  return { success: true, data: approvalRequest };
}

/**
 * Approve an activity — transitions approval to 'approved', activity to 'completed'.
 *
 * Validation:
 *   - Approval request must exist and be in 'pending' status
 *   - Approver must be authorized (department member, project owner, or admin)
 *
 * Side effects:
 *   - Approval request status → 'approved'
 *   - Activity status → 'completed' (via direct update)
 *   - actual_finish recorded
 *   - Project progress recalculated
 */
export async function approveActivity(
  db: D1Database,
  companyId: string,
  input: ApproveInput
): Promise<ServiceResult<ApprovalDecision>> {
  // Get the approval request
  const approval = await db.prepare(
    `SELECT * FROM activity_approval_requests
     WHERE id = ? AND company_id = ?`
  ).bind(input.approval_id, companyId).first<ApprovalRequest>();

  if (!approval) {
    return { success: false, error: 'Approval request not found' };
  }

  if (approval.status !== 'pending') {
    return { success: false, error: `Approval request is already ${approval.status}` };
  }

  // Validate approver is authorized
  const authorized = await canUserApprove(db, companyId, approval.task_id, input.approver_user_id);
  if (!authorized) {
    return { success: false, error: 'User is not authorized to approve this activity' };
  }

  const now = nowISO();
  const today = new Date().toISOString().slice(0, 10);

  // Update approval request
  await db.prepare(
    `UPDATE activity_approval_requests
     SET status = 'approved', decided_at = ?, decision_remarks = ?,
         approver_user_id = ?, updated_at = ?
     WHERE id = ? AND company_id = ?`
  ).bind(now, input.remarks || null, input.approver_user_id, now, input.approval_id, companyId).run();

  // Transition activity to completed
  await db.prepare(
    `UPDATE project_tasks
     SET status = 'completed', actual_finish = ?, progress_percentage = 100, updated_at = ?
     WHERE id = ? AND company_id = ?`
  ).bind(today, now, approval.task_id, companyId).run();

  // Recalculate project progress
  const progressResult = await db.prepare(
    `SELECT
       COUNT(*) as total,
       SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed
     FROM project_tasks
     WHERE project_id = ? AND company_id = ?`
  ).bind(approval.project_id, companyId).first<{ total: number; completed: number }>();

  if (progressResult && progressResult.total > 0) {
    const percentage = Math.round((progressResult.completed / progressResult.total) * 100);
    await db.prepare(
      `UPDATE projects
       SET progress_percentage = ?, total_tasks = ?, completed_tasks = ?, updated_at = ?
       WHERE id = ? AND company_id = ?`
    ).bind(percentage, progressResult.total, progressResult.completed, now, approval.project_id, companyId).run();
  }

  // ── DEPENDENCY-READY NOTIFICATIONS (Phase 10.8) ─────────────────────────────
  // Approval completes the activity — evaluate successor eligibility and notify.
  // Notification failure NEVER blocks or rolls back the approval.
  // Phase 11.2: Use waitUntil() to run notifications in background without blocking.
  try {
    const { waitUntil } = await import('cloudflare:workers');
    const notificationPromise = (async () => {
      try {
        const { notifyEligibleSuccessors } = await import('./dependency-ready-notification-service');
        await notifyEligibleSuccessors(db, companyId, approval.task_id, approval.project_id);
      } catch (notifErr: any) {
        console.error(`[ApprovalService] Dependency-ready notification failed: ${(notifErr as Error).message}`);
      }
    })();
    waitUntil(notificationPromise);
  } catch (waitUntilErr: any) {
    // Fallback: if waitUntil is not available (e.g., test environment), fire-and-forget
    const notifPromise = import('./dependency-ready-notification-service').then(
      ({ notifyEligibleSuccessors }) => notifyEligibleSuccessors(db, companyId, approval.task_id, approval.project_id)
    ).catch((e: any) => console.error(`[ApprovalService] Dependency-ready notification failed: ${e.message}`));
    // Intentionally not awaited
  }

  // ── MILESTONE READINESS INTEGRATION (Phase 11E) ─────────────────────────────
  // Approval completes the activity — evaluate readiness for dependent milestones.
  // Notification/audit failure NEVER blocks or rolls back the approval.
  try {
    const { waitUntil: waitUntilReadiness } = await import('cloudflare:workers');
    const readinessPromise = (async () => {
      try {
        const { evaluateReadinessAfterMutation } = await import('./milestone-readiness-integration-service');
        await evaluateReadinessAfterMutation(db, companyId, approval.project_id, input.approver_user_id, null);
      } catch (readinessErr: any) {
        console.error(`[ApprovalService] Readiness integration failed: ${readinessErr.message}`);
      }
    })();
    waitUntilReadiness(readinessPromise);
  } catch {
    import('./milestone-readiness-integration-service').then(
      ({ evaluateReadinessAfterMutation }) => evaluateReadinessAfterMutation(db, companyId, approval.project_id, input.approver_user_id, null)
    ).catch((e: any) => console.error(`[ApprovalService] Readiness integration failed: ${e.message}`));
  }

  // Return updated approval
  const updatedApproval: ApprovalRequest = {
    ...approval,
    status: 'approved',
    decided_at: now,
    decision_remarks: input.remarks || null,
    approver_user_id: input.approver_user_id,
    updated_at: now,
  };

  // ── TIMELINE EVENT (Approval Decision) ──────────────────────────────────────
  // Record the approval decision in the project timeline for visibility.
  // Timeline failure NEVER blocks the approval.
  try {
    const [taskInfo, approverInfo] = await Promise.all([
      db.prepare(`SELECT task_name FROM project_tasks WHERE id = ? AND company_id = ?`)
        .bind(approval.task_id, companyId).first<{ task_name: string }>(),
      db.prepare(`SELECT name FROM users WHERE id = ? AND company_id = ?`)
        .bind(input.approver_user_id, companyId).first<{ name: string }>(),
    ]);
    const taskName = taskInfo?.task_name || 'Activity';
    const approverName = approverInfo?.name || 'Unknown';
    const { recordTimelineEvent } = await import('./project-timeline-service');
    await recordTimelineEvent(db, companyId, {
      project_id: approval.project_id,
      task_id: approval.task_id,
      event_type: 'task_completed',
      event_title: `${taskName}: Approved`,
      event_description: input.remarks ? `Approval Remark: ${input.remarks}` : 'Activity approved.',
      event_data: {
        decision: 'approved',
        approval_id: input.approval_id,
        approver_name: approverName,
        remarks: input.remarks || null,
        attachment_document_id: (input as any).attachment_document_id || null,
      },
      performed_by: input.approver_user_id,
      performed_by_name: approverName,
    });
  } catch (timelineErr: any) {
    console.error(`[ApprovalService] Timeline event recording failed: ${timelineErr.message}`);
  }

  // ── APPROVAL DECISION NOTIFICATION (Phase 9.5) ──────────────────────────────
  // Notify requester/assignee that their activity was approved.
  // Notification failure NEVER blocks or rolls back the approval.
  try {
    const { waitUntil: waitUntilNotif } = await import('cloudflare:workers');
    const decisionNotifPromise = (async () => {
      try {
        const { dispatchApprovalNotification } = await import('./activity-approval-notification-service');
        await dispatchApprovalNotification(db, companyId, input.approval_id, approval.task_id, approval.project_id, 'approval_approved');
      } catch (notifErr: any) {
        console.error(`[ApprovalService] Approval decision notification failed: ${notifErr.message}`);
      }
    })();
    waitUntilNotif(decisionNotifPromise);
  } catch {
    import('./activity-approval-notification-service').then(
      ({ dispatchApprovalNotification }) => dispatchApprovalNotification(db, companyId, input.approval_id, approval.task_id, approval.project_id, 'approval_approved')
    ).catch((e: any) => console.error(`[ApprovalService] Approval decision notification failed: ${e.message}`));
  }

  return {
    success: true,
    data: {
      approval: updatedApproval,
      activity_status: 'completed',
    },
  };
}

/**
 * Reject an activity — transitions approval to 'rejected', activity to 'in_progress'.
 *
 * Validation:
 *   - Approval request must exist and be in 'pending' status
 *   - Approver must be authorized
 *   - Rejection reason (remarks) is MANDATORY
 *
 * Side effects:
 *   - Approval request status → 'rejected'
 *   - Activity status → 'in_progress' (returned for rework)
 *   - Approval history preserved (immutable record)
 */
export async function rejectActivity(
  db: D1Database,
  companyId: string,
  input: RejectInput
): Promise<ServiceResult<ApprovalDecision>> {
  // Validate rejection reason is provided
  if (!input.remarks || input.remarks.trim() === '') {
    return { success: false, error: 'Rejection reason is required' };
  }

  // Get the approval request
  const approval = await db.prepare(
    `SELECT * FROM activity_approval_requests
     WHERE id = ? AND company_id = ?`
  ).bind(input.approval_id, companyId).first<ApprovalRequest>();

  if (!approval) {
    return { success: false, error: 'Approval request not found' };
  }

  if (approval.status !== 'pending') {
    return { success: false, error: `Approval request is already ${approval.status}` };
  }

  // Validate approver is authorized
  const authorized = await canUserApprove(db, companyId, approval.task_id, input.approver_user_id);
  if (!authorized) {
    return { success: false, error: 'User is not authorized to reject this activity' };
  }

  const now = nowISO();

  // Update approval request
  await db.prepare(
    `UPDATE activity_approval_requests
     SET status = 'rejected', decided_at = ?, decision_remarks = ?,
         approver_user_id = ?, updated_at = ?
     WHERE id = ? AND company_id = ?`
  ).bind(now, input.remarks.trim(), input.approver_user_id, now, input.approval_id, companyId).run();

  // Transition activity back to in_progress
  await db.prepare(
    `UPDATE project_tasks
     SET status = 'in_progress', updated_at = ?
     WHERE id = ? AND company_id = ?`
  ).bind(now, approval.task_id, companyId).run();

  // ── MILESTONE READINESS INTEGRATION (Phase 11E) ─────────────────────────────
  // Rejection reverts the activity — this may make milestones not-ready.
  // Notification/audit failure NEVER blocks the rejection.
  try {
    const { waitUntil: waitUntilReadiness } = await import('cloudflare:workers');
    const readinessPromise = (async () => {
      try {
        const { evaluateReadinessAfterMutation } = await import('./milestone-readiness-integration-service');
        await evaluateReadinessAfterMutation(db, companyId, approval.project_id, input.approver_user_id, null);
      } catch (readinessErr: any) {
        console.error(`[ApprovalService] Readiness integration failed: ${readinessErr.message}`);
      }
    })();
    waitUntilReadiness(readinessPromise);
  } catch {
    import('./milestone-readiness-integration-service').then(
      ({ evaluateReadinessAfterMutation }) => evaluateReadinessAfterMutation(db, companyId, approval.project_id, input.approver_user_id, null)
    ).catch((e: any) => console.error(`[ApprovalService] Readiness integration failed: ${e.message}`));
  }

  // Return updated approval
  const updatedApproval: ApprovalRequest = {
    ...approval,
    status: 'rejected',
    decided_at: now,
    decision_remarks: input.remarks.trim(),
    approver_user_id: input.approver_user_id,
    updated_at: now,
  };

  // ── TIMELINE EVENT (Rejection Decision) ─────────────────────────────────────
  // Record the rejection decision in the project timeline for visibility.
  // Timeline failure NEVER blocks the rejection.
  try {
    const [taskInfo, approverInfo] = await Promise.all([
      db.prepare(`SELECT task_name FROM project_tasks WHERE id = ? AND company_id = ?`)
        .bind(approval.task_id, companyId).first<{ task_name: string }>(),
      db.prepare(`SELECT name FROM users WHERE id = ? AND company_id = ?`)
        .bind(input.approver_user_id, companyId).first<{ name: string }>(),
    ]);
    const taskName = taskInfo?.task_name || 'Activity';
    const approverName = approverInfo?.name || 'Unknown';
    const { recordTimelineEvent } = await import('./project-timeline-service');
    await recordTimelineEvent(db, companyId, {
      project_id: approval.project_id,
      task_id: approval.task_id,
      event_type: 'task_status_changed',
      event_title: `${taskName}: Rejected`,
      event_description: `Rejection Remark: ${input.remarks.trim()}`,
      event_data: {
        decision: 'rejected',
        approval_id: input.approval_id,
        approver_name: approverName,
        remarks: input.remarks.trim(),
        attachment_document_id: (input as any).attachment_document_id || null,
      },
      performed_by: input.approver_user_id,
      performed_by_name: approverName,
    });
  } catch (timelineErr: any) {
    console.error(`[ApprovalService] Timeline event recording failed: ${timelineErr.message}`);
  }

  // ── REJECTION NOTIFICATION (Phase 9.5) ──────────────────────────────────────
  // Notify requester/assignee that their activity was rejected.
  // Includes the rejection reason. Notification failure NEVER blocks.
  try {
    const { waitUntil: waitUntilNotif } = await import('cloudflare:workers');
    const rejectNotifPromise = (async () => {
      try {
        const { dispatchApprovalNotification } = await import('./activity-approval-notification-service');
        await dispatchApprovalNotification(db, companyId, input.approval_id, approval.task_id, approval.project_id, 'approval_rejected');
      } catch (notifErr: any) {
        console.error(`[ApprovalService] Rejection notification failed: ${notifErr.message}`);
      }
    })();
    waitUntilNotif(rejectNotifPromise);
  } catch {
    import('./activity-approval-notification-service').then(
      ({ dispatchApprovalNotification }) => dispatchApprovalNotification(db, companyId, input.approval_id, approval.task_id, approval.project_id, 'approval_rejected')
    ).catch((e: any) => console.error(`[ApprovalService] Rejection notification failed: ${e.message}`));
  }

  return {
    success: true,
    data: {
      approval: updatedApproval,
      activity_status: 'in_progress',
    },
  };
}

/**
 * Check if a user is authorized to approve/reject a specific activity.
 *
 * Authorization rules (any ONE is sufficient):
 *   1. User is the explicitly resolved approver (approver_user_id on the request)
 *   2. User belongs to the approval department (via project_team_mappings)
 *   3. User is the project owner (projects.created_by)
 *   4. User has 'admin' access_type in the company (users.access_type)
 *
 * Designed for future expansion:
 *   - Additional approval roles can be added without changing the interface
 *   - Multi-level approvals can check per-level authorization
 */
export async function canUserApprove(
  db: D1Database,
  companyId: string,
  taskId: string,
  userId: string
): Promise<boolean> {
  // Phase 11.2 Performance: Run all checks in parallel via Promise.all.
  // Previously 4-5 sequential queries (~400-500ms), now 2 round-trips (~200ms).

  // First: get task context (needed for project_id and approval_department_id)
  const task = await db.prepare(
    `SELECT project_id, approval_department_id FROM project_tasks
     WHERE id = ? AND company_id = ?`
  ).bind(taskId, companyId).first<{ project_id: string; approval_department_id: string | null }>();

  if (!task) return false;

  // Run all 4 authorization checks in parallel (single D1 round-trip via concurrent prepared stmts)
  const [explicitApprover, deptMember, projectOwner, admin] = await Promise.all([
    // Check 1: Is user the explicitly resolved approver on any pending request?
    db.prepare(
      `SELECT id FROM activity_approval_requests
       WHERE task_id = ? AND company_id = ? AND approver_user_id = ? AND status = 'pending' LIMIT 1`
    ).bind(taskId, companyId, userId).first<{ id: string }>(),
    // Check 2: Does user belong to the approval department (via project team)?
    task.approval_department_id
      ? db.prepare(
          `SELECT id FROM project_team_mappings
           WHERE project_id = ? AND company_id = ? AND department_id = ? AND (primary_owner_id = ? OR backup_owner_id = ?) LIMIT 1`
        ).bind(task.project_id, companyId, task.approval_department_id, userId, userId).first<{ id: string }>()
      : Promise.resolve(null),
    // Check 3: Is user the project owner?
    db.prepare(
      `SELECT id FROM projects
       WHERE id = ? AND company_id = ? AND created_by = ? LIMIT 1`
    ).bind(task.project_id, companyId, userId).first<{ id: string }>(),
    // Check 4: Is user an admin?
    db.prepare(
      `SELECT id FROM users
       WHERE id = ? AND company_id = ? AND access_type = 'admin' LIMIT 1`
    ).bind(userId, companyId).first<{ id: string }>(),
  ]);

  // Any match → user can approve
  return !!(explicitApprover || deptMember || projectOwner || admin);
}

/**
 * Get approval history for a specific activity.
 * Returns ALL approval requests (pending, approved, rejected) in chronological order.
 * Preserves the full trail: submitted → rejected → resubmitted → approved.
 */
export async function getApprovalHistory(
  db: D1Database,
  companyId: string,
  taskId: string
): Promise<ServiceResult<ApprovalRequest[]>> {
  const result = await db.prepare(
    `SELECT aar.*,
            u1.name as requested_by_name,
            u2.name as approver_name,
            d.department_name as approver_department_name
     FROM activity_approval_requests aar
     LEFT JOIN users u1 ON aar.requested_by = u1.id AND u1.company_id = aar.company_id
     LEFT JOIN users u2 ON aar.approver_user_id = u2.id AND u2.company_id = aar.company_id
     LEFT JOIN departments d ON aar.approver_department_id = d.id
     WHERE aar.task_id = ? AND aar.company_id = ?
     ORDER BY aar.requested_at ASC`
  ).bind(taskId, companyId).all<ApprovalRequest>();

  // Also fetch approval attachment documents for this activity
  const attachmentResult = await db.prepare(
    `SELECT id, original_name, file_extension, mime_type, file_size, uploaded_by, created_at
     FROM documents
     WHERE activity_id = ? AND company_id = ? AND category = 'approval_attachment'
     ORDER BY created_at ASC`
  ).bind(taskId, companyId).all<any>();

  const approvals = result.results || [];
  const attachments = attachmentResult.results || [];

  // Attach document info to the response (extra field for UI consumption)
  return { success: true, data: approvals, attachments } as any;
}

/**
 * List pending approvals with context for display.
 *
 * Supports filtering by:
 *   - approver_user_id (my approvals)
 *   - approver_department_id (department approvals)
 *   - project_id (project-specific)
 *   - status (pending/approved/rejected or all)
 *
 * Paginated with sensible defaults.
 */
export async function getPendingApprovals(
  db: D1Database,
  companyId: string,
  options: ListApprovalsOptions
): Promise<ServiceResult<PaginatedResult<PendingApproval>>> {
  const page = Math.max(1, options.page || DEFAULT_PAGE);
  const perPage = Math.min(MAX_PER_PAGE, Math.max(1, options.per_page || DEFAULT_PER_PAGE));
  const offset = (page - 1) * perPage;

  // Build WHERE conditions
  const conditions: string[] = ['aar.company_id = ?'];
  const params: any[] = [companyId];

  if (options.status) {
    conditions.push('aar.status = ?');
    params.push(options.status);
  } else {
    // Default to pending if no status specified
    conditions.push("aar.status = 'pending'");
  }

  if (options.approver_user_id) {
    // Match both directly-assigned approvals AND department-based approvals
    // This ensures department-level approvers also see their pending items
    conditions.push(
      `(aar.approver_user_id = ? OR aar.approver_department_id IN (
        SELECT department_id FROM project_team_mappings
        WHERE (primary_owner_id = ? OR backup_owner_id = ?) AND company_id = ?
      ))`
    );
    params.push(options.approver_user_id, options.approver_user_id, options.approver_user_id, companyId);
  }

  if (options.approver_department_id) {
    conditions.push('aar.approver_department_id = ?');
    params.push(options.approver_department_id);
  }

  if (options.project_id) {
    conditions.push('aar.project_id = ?');
    params.push(options.project_id);
  }

  const whereClause = conditions.join(' AND ');

  // Count total
  const countSql = `SELECT COUNT(*) as total FROM activity_approval_requests aar WHERE ${whereClause}`;
  const countResult = await db.prepare(countSql).bind(...params).first<{ total: number }>();
  const total = countResult?.total || 0;

  // Fetch page with JOINs for context
  const dataSql = `
    SELECT
      aar.id as approval_id,
      aar.task_id,
      pt.task_name,
      pt.task_code,
      aar.project_id,
      p.project_name,
      p.project_number,
      aar.requested_by,
      COALESCE(tm.name, aar.requested_by) as requested_by_name,
      aar.requested_at,
      aar.status,
      pt.category as activity_category,
      pt.priority as activity_priority,
      aar.approver_user_id,
      aar.approver_department_id
    FROM activity_approval_requests aar
    JOIN project_tasks pt ON pt.id = aar.task_id
    JOIN projects p ON p.id = aar.project_id
    LEFT JOIN users tm ON tm.id = aar.requested_by AND tm.company_id = aar.company_id
    WHERE ${whereClause}
    ORDER BY aar.requested_at DESC
    LIMIT ? OFFSET ?
  `;

  const dataResult = await db.prepare(dataSql).bind(...params, perPage, offset).all<PendingApproval>();
  const items = dataResult.results || [];

  return {
    success: true,
    data: {
      items,
      total,
      page,
      per_page: perPage,
      total_pages: Math.ceil(total / perPage),
    },
  };
}

/**
 * Get the current approval status for a single activity.
 * Returns the latest approval request (if any).
 */
export async function getApprovalByActivity(
  db: D1Database,
  companyId: string,
  taskId: string
): Promise<ServiceResult<ApprovalRequest | null>> {
  const result = await db.prepare(
    `SELECT * FROM activity_approval_requests
     WHERE task_id = ? AND company_id = ?
     ORDER BY requested_at DESC
     LIMIT 1`
  ).bind(taskId, companyId).first<ApprovalRequest>();

  return { success: true, data: result || null };
}

/**
 * Batch approval status query for multiple tasks (for activities grid display).
 *
 * Returns a Map of task_id → ApprovalStatusInfo.
 * Tasks with no approval requests are NOT included in the result map
 * UNLESS they have requires_approval = 1 (then they are included with null status
 * but with the configured_approver_name populated).
 */
export async function getApprovalStatusBatch(
  db: D1Database,
  companyId: string,
  taskIds: string[]
): Promise<Map<string, ApprovalStatusInfo>> {
  const statusMap = new Map<string, ApprovalStatusInfo>();

  if (!taskIds || taskIds.length === 0) {
    return statusMap;
  }

  const placeholders = taskIds.map(() => '?').join(',');

  // Query 1: Approval requests (existing logic)
  const query = `
    SELECT task_id, status, decided_at,
           ROW_NUMBER() OVER (PARTITION BY task_id ORDER BY requested_at DESC) as rn
    FROM activity_approval_requests
    WHERE company_id = ? AND task_id IN (${placeholders})
  `;

  // Query 2: Task-level approval config with resolved approver name
  const configQuery = `
    SELECT pt.id as task_id, pt.requires_approval, pt.approval_user_id, pt.approval_department_id,
           COALESCE(u.name, d.department_name) as configured_approver_name,
           u.name as approval_user_name,
           d.department_name as approval_department_name
    FROM project_tasks pt
    LEFT JOIN users u ON pt.approval_user_id = u.id AND u.company_id = pt.company_id
    LEFT JOIN departments d ON pt.approval_department_id = d.id
    WHERE pt.company_id = ? AND pt.id IN (${placeholders}) AND pt.requires_approval = 1
  `;

  const [result, configResult] = await Promise.all([
    db.prepare(query).bind(companyId, ...taskIds).all<any>(),
    db.prepare(configQuery).bind(companyId, ...taskIds).all<any>(),
  ]);

  // Process config results first — add entries for tasks that require approval
  for (const row of (configResult.results || [])) {
    // Determine display name: explicit user > department name > null
    const approverDisplay = row.approval_user_name || (row.approval_department_name ? `${row.approval_department_name} (Primary Owner)` : null);
    statusMap.set(row.task_id, {
      task_id: row.task_id,
      has_active_request: false,
      current_status: null,
      latest_decided_at: null,
      configured_approver_name: approverDisplay,
    });
  }

  // Process approval request results — override/enrich config entries
  for (const row of (result.results || [])) {
    if (row.rn === 1) {
      const existing = statusMap.get(row.task_id);
      statusMap.set(row.task_id, {
        task_id: row.task_id,
        has_active_request: row.status === 'pending',
        current_status: row.status,
        latest_decided_at: row.decided_at,
        configured_approver_name: existing?.configured_approver_name || null,
      });
    }
  }

  return statusMap;
}

/**
 * Request manual approval for an activity.
 *
 * Unlike createApprovalRequest (which requires submitted status + requires_approval=1),
 * this function allows a user to manually request approval for any activity that is
 * in_progress, submitted, or not_started — enabling the "Request Approval" workflow
 * from the Activities table UI.
 *
 * Validation:
 *   - Activity must exist and belong to the company
 *   - Activity must NOT already have a pending approval request
 *   - Activity must NOT be completed/skipped/blocked
 *
 * If requires_approval is 0, this function sets it to 1 (enabling the approval gate).
 *
 * Approver resolution:
 *   - If task.approval_user_id is set, use it directly
 *   - Else if task.approval_department_id is set, resolve primary owner
 *   - Else leave approver_user_id NULL (any admin/project owner can approve)
 */
export async function requestManualApproval(
  db: D1Database,
  companyId: string,
  input: CreateApprovalInput
): Promise<ServiceResult<ApprovalRequest>> {
  // Validate activity exists
  const task = await db.prepare(
    `SELECT id, project_id, status, requires_approval, approval_department_id, approval_user_id, task_name
     FROM project_tasks
     WHERE id = ? AND company_id = ?`
  ).bind(input.task_id, companyId).first<any>();

  if (!task) {
    return { success: false, error: 'Activity not found' };
  }

  // Cannot request approval for terminal states
  const blockedStatuses = ['completed', 'skipped', 'blocked'];
  if (blockedStatuses.includes(task.status)) {
    return { success: false, error: `Cannot request approval for activity in '${task.status}' status` };
  }

  // Check for existing pending approval
  const existingPending = await db.prepare(
    `SELECT id FROM activity_approval_requests
     WHERE task_id = ? AND company_id = ? AND status = 'pending'`
  ).bind(input.task_id, companyId).first<{ id: string }>();

  if (existingPending) {
    return { success: false, error: 'An active approval request already exists for this activity' };
  }

  // ── EVIDENCE VALIDATION GATE ────────────────────────────────────────────────
  // If the activity has evidence requirements, all required evidence must be
  // satisfied before an approval request can be created. This ensures manual
  // approval cannot bypass the evidence prerequisite defined in the architecture
  // (Phase 9 TDD §7: "evidence check must work before approval can be triggered").
  const { validateEvidenceCompletion } = await import('./activity-evidence-service');
  const evidenceResult = await validateEvidenceCompletion(db, companyId, input.task_id);
  if (!evidenceResult.is_complete) {
    return {
      success: false,
      error: `Cannot request approval: ${evidenceResult.missing.length} required evidence item(s) missing`,
    };
  }

  // Enable requires_approval if not already set
  if (task.requires_approval !== 1) {
    await db.prepare(
      `UPDATE project_tasks SET requires_approval = 1, updated_at = ? WHERE id = ? AND company_id = ?`
    ).bind(nowISO(), input.task_id, companyId).run();
  }

  // Resolve approver
  let approverUserId: string | null = task.approval_user_id || null;
  const approverDepartmentId = task.approval_department_id || null;

  if (!approverUserId && approverDepartmentId) {
    const primaryOwner = await db.prepare(
      `SELECT primary_owner_id as user_id FROM project_team_mappings
       WHERE project_id = ? AND company_id = ? AND department_id = ?
       LIMIT 1`
    ).bind(task.project_id, companyId, approverDepartmentId).first<{ user_id: string }>();

    if (primaryOwner) {
      approverUserId = primaryOwner.user_id;
    }
  }

  // Create the approval request
  const now = nowISO();
  const id = generateId();

  await db.prepare(
    `INSERT INTO activity_approval_requests (
       id, company_id, project_id, task_id, requested_by,
       approver_user_id, approver_department_id,
       status, requested_at, decided_at, decision_remarks,
       created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, NULL, NULL, ?, ?)`
  ).bind(
    id, companyId, task.project_id, input.task_id, input.requested_by,
    approverUserId, approverDepartmentId,
    now, now, now
  ).run();

  const approvalRequest: ApprovalRequest = {
    id,
    company_id: companyId,
    project_id: task.project_id,
    task_id: input.task_id,
    requested_by: input.requested_by,
    approver_user_id: approverUserId,
    approver_department_id: approverDepartmentId,
    status: 'pending',
    requested_at: now,
    decided_at: null,
    decision_remarks: null,
    created_at: now,
    updated_at: now,
  };

  // ── APPROVAL/RESUBMISSION NOTIFICATION (Phase 9.5) ──────────────────────────
  // Determine whether this is a fresh request or a resubmission (previous rejection exists).
  // Notification failure NEVER blocks or rolls back the approval request.
  if (approverUserId) {
    try {
      const { waitUntil } = await import('cloudflare:workers');

      // Check if there's a previous rejection for this task (= resubmission)
      const previousRejection = await db.prepare(
        `SELECT id FROM activity_approval_requests
         WHERE task_id = ? AND company_id = ? AND status = 'rejected' AND id != ?
         LIMIT 1`
      ).bind(input.task_id, companyId, id).first<{ id: string }>();

      const eventType = previousRejection ? 'approval_resubmitted' : 'approval_requested';

      const notifPromise = (async () => {
        try {
          const { dispatchApprovalNotification } = await import('./activity-approval-notification-service');
          await dispatchApprovalNotification(db, companyId, id, input.task_id, task.project_id, eventType);
        } catch (notifErr: any) {
          console.error(`[ApprovalService] ${eventType} notification failed: ${notifErr.message}`);
        }
      })();
      waitUntil(notifPromise);
    } catch {
      import('./activity-approval-notification-service').then(
        ({ dispatchApprovalNotification }) => dispatchApprovalNotification(db, companyId, id, input.task_id, task.project_id, 'approval_requested')
      ).catch((e: any) => console.error(`[ApprovalService] Approval notification failed: ${e.message}`));
    }
  }

  return { success: true, data: approvalRequest };
}

/**
 * Cancel any pending approval requests for a task.
 * Used when an admin force-completes a submitted activity or the activity is reset.
 *
 * Sets pending requests to 'rejected' with system remarks.
 * Returns the number of cancelled requests.
 */
export async function cancelPendingApprovals(
  db: D1Database,
  companyId: string,
  taskId: string,
  reason?: string
): Promise<ServiceResult<{ cancelled: number }>> {
  const now = nowISO();
  const remarks = reason || 'Cancelled by system (activity state changed)';

  // Count pending
  const pendingResult = await db.prepare(
    `SELECT COUNT(*) as count FROM activity_approval_requests
     WHERE task_id = ? AND company_id = ? AND status = 'pending'`
  ).bind(taskId, companyId).first<{ count: number }>();

  const count = pendingResult?.count || 0;

  if (count === 0) {
    return { success: true, data: { cancelled: 0 } };
  }

  // Cancel all pending
  await db.prepare(
    `UPDATE activity_approval_requests
     SET status = 'rejected', decided_at = ?, decision_remarks = ?, updated_at = ?
     WHERE task_id = ? AND company_id = ? AND status = 'pending'`
  ).bind(now, remarks, now, taskId, companyId).run();

  return { success: true, data: { cancelled: count } };
}
