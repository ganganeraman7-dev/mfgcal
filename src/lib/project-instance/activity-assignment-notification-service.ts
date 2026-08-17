/**
 * Activity Assignment Notification Service — Phase 8.5
 *
 * Event-driven notifications for activity ownership changes.
 * Integrates with existing Activity Communication architecture (Phase 8.1-8.4).
 *
 * Responsibilities:
 *   - Create assignment communications after successful ownership mutations
 *   - In-app notifications for new/old assignees
 *   - Email queueing for new assignees only
 *   - Idempotency via assignment_history_id
 *   - Delivery status management
 *   - Tenant isolation enforcement
 *
 * Architectural constraints:
 *   - Communication failure NEVER rolls back ownership
 *   - Assignment notifications are ALWAYS enabled (independent of notify_assignee)
 *   - Event-driven: called immediately after ownership mutation succeeds
 *   - No cron required for ownership event creation
 *   - Uses existing email_queue → Brevo → delivery status pipeline
 *
 * Does NOT:
 *   - Modify ownership state
 *   - Create new notification/email systems
 *   - Introduce delivered terminology
 *   - Build digest/consolidated emails (future Phase 8.7 enhancement)
 */

import { recordTimelineEvent } from './project-timeline-service';

// ─── Types ────────────────────────────────────────────────────────────────────

export type AssignmentNotificationType = 'assignment' | 'reassignment' | 'unassignment';

/** Input for creating an assignment notification */
export interface AssignmentNotificationInput {
  company_id: string;
  project_id: string;
  task_id: string;
  task_name: string;
  project_name: string;
  project_number: string;
  assignment_history_id: string;
  department_name: string | null;
  planned_start: string | null;
  planned_finish: string | null;
  priority: string | null;
  status: string | null;
  project_deadline: string | null;
  performed_by: string;
  performed_by_name: string | null;
}

/** Input for initial assignment (NULL → User) */
export interface InitialAssignmentInput extends AssignmentNotificationInput {
  new_user_id: string;
}

/** Input for reassignment (User A → User B) */
export interface ReassignmentInput extends AssignmentNotificationInput {
  old_user_id: string;
  new_user_id: string;
}

/** Input for unassignment (User → NULL) */
export interface UnassignmentInput extends AssignmentNotificationInput {
  old_user_id: string;
}

/** Result of notification processing */
export interface AssignmentNotificationResult {
  success: boolean;
  communication_id: string | null;
  new_assignee_notified: boolean;
  old_assignee_notified: boolean;
  email_queued: boolean;
  error?: string;
}

/** Batch result for bulk operations */
export interface BulkAssignmentNotificationResult {
  total: number;
  notified: number;
  failed: number;
  skipped: number;
  details: Array<{ task_id: string; result: AssignmentNotificationResult }>;
}

/** User details for notification */
interface RecipientUser {
  id: string;
  email: string;
  name: string;
  company_id: string;
  is_active: number;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const BASE_URL = 'https://mfgcal.com';

// ─── Utility Functions ────────────────────────────────────────────────────────

function generateId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(21));
  return Array.from(bytes).map(b => b.toString(36)).join('').slice(0, 21);
}

function nowISO(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

function escHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDisplayDate(dateStr: string): string {
  try {
    const [year, month, day] = dateStr.split('-').map(Number);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${day} ${months[month - 1]} ${year}`;
  } catch {
    return dateStr;
  }
}

function formatStatus(status: string): string {
  return status.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

/**
 * Generate idempotency key for assignment communications.
 * Uses assignment_history_id as the event identity (not due date).
 * This ensures each real ownership event is independently communicable.
 */
export function generateAssignmentIdempotencyKey(
  projectId: string,
  taskId: string,
  communicationType: AssignmentNotificationType,
  assignmentHistoryId: string,
): string {
  return `auto:${projectId}:${taskId}:${communicationType}:${assignmentHistoryId}`;
}



// ─── Core Notification Functions ──────────────────────────────────────────────

/**
 * Create an ASSIGNMENT notification for initial assignment (NULL → User).
 *
 * New assignee receives: In-App + Email
 * Communication failure does NOT affect ownership.
 */
export async function createAssignmentNotification(
  db: D1Database,
  input: InitialAssignmentInput,
): Promise<AssignmentNotificationResult> {
  const result: AssignmentNotificationResult = {
    success: false,
    communication_id: null,
    new_assignee_notified: false,
    old_assignee_notified: false,
    email_queued: false,
  };

  try {
    // 1. Validate recipient exists and belongs to same company
    const newUser = await loadAndValidateUser(db, input.new_user_id, input.company_id);
    if (!newUser) {
      result.error = 'New assignee not found, inactive, or cross-company';
      console.error(`[AssignmentNotification] ${result.error}: user=${input.new_user_id} company=${input.company_id}`);
      return result;
    }

    // 2. Check idempotency
    const idempotencyKey = generateAssignmentIdempotencyKey(
      input.project_id, input.task_id, 'assignment', input.assignment_history_id,
    );
    const existing = await db.prepare(
      `SELECT 1 FROM activity_communications WHERE idempotency_key = ? LIMIT 1`
    ).bind(idempotencyKey).first();
    if (existing) {
      result.success = true;
      result.error = 'Already sent (idempotency)';
      return result;
    }

    // 3. Create activity communication record
    const communicationId = generateId();
    const now = nowISO();
    const subject = `Activity Assigned: ${input.task_name} — ${input.project_name}`;
    const message = buildAssignmentMessage(input);

    await db.prepare(
      `INSERT INTO activity_communications
         (id, company_id, project_id, task_id, communication_type, communication_source,
          subject, message, send_in_app, send_email, delivery_status, idempotency_key,
          effective_due_date, sent_by, created_at)
       VALUES (?, ?, ?, ?, 'assignment', 'automatic', ?, ?, 1, 1, 'pending', ?, ?, 'system', ?)`
    ).bind(
      communicationId, input.company_id, input.project_id, input.task_id,
      subject, message, idempotencyKey, input.planned_finish || null, now,
    ).run();

    result.communication_id = communicationId;

    // 4. Create recipient record (new assignee: in-app + email)
    const recipientId = generateId();
    await db.prepare(
      `INSERT INTO activity_communication_recipients
         (id, communication_id, recipient_user_id, recipient_type, delivery_channel,
          in_app_status, email_status, created_at)
       VALUES (?, ?, ?, 'to', 'both', 'pending', 'queued', ?)`
    ).bind(recipientId, communicationId, input.new_user_id, now).run();

    // 5. Create in-app notification
    const notifSuccess = await createInAppNotification(db, {
      company_id: input.company_id,
      project_id: input.project_id,
      user_id: input.new_user_id,
      title: 'Activity Assigned',
      message: `You are now responsible for ${input.task_name} in ${input.project_name}.`,
      link: `/workspace/projects/${input.project_id}/activities/${input.task_id}/`,
      type: 'project_activity_assigned',
    });

    if (notifSuccess) {
      result.new_assignee_notified = true;
      await db.prepare(
        `UPDATE activity_communication_recipients SET in_app_status = 'created' WHERE id = ?`
      ).bind(recipientId).run();
    } else {
      await db.prepare(
        `UPDATE activity_communication_recipients SET in_app_status = 'failed' WHERE id = ?`
      ).bind(recipientId).run();
    }

    // 6. Queue email for new assignee
    const emailSuccess = await queueAssignmentEmail(db, {
      company_id: input.company_id,
      project_id: input.project_id,
      recipient_email: newUser.email,
      subject,
      body_html: buildAssignmentEmailHtml(input, newUser.name),
      communication_id: communicationId,
      recipient_id: recipientId,
    });

    if (emailSuccess) {
      result.email_queued = true;
    } else {
      await db.prepare(
        `UPDATE activity_communication_recipients SET email_status = 'failed' WHERE id = ?`
      ).bind(recipientId).run();
    }

    // 7. Update delivery status
    const deliveryStatus = calculateDeliveryStatus(notifSuccess, emailSuccess, true, true);
    await db.prepare(
      `UPDATE activity_communications SET delivery_status = ? WHERE id = ?`
    ).bind(deliveryStatus, communicationId).run();

    result.success = true;
  } catch (err: any) {
    result.error = err.message || 'Unknown error';
    console.error(`[AssignmentNotification] Failed for task=${input.task_id}: ${result.error}`);
  }

  return result;
}

/**
 * Create a REASSIGNMENT notification (User A → User B).
 *
 * New assignee receives: In-App + Email
 * Old assignee receives: In-App ONLY (no email)
 * Same-user reassignment (A → A): NO notification.
 */
export async function createReassignmentNotification(
  db: D1Database,
  input: ReassignmentInput,
): Promise<AssignmentNotificationResult> {
  const result: AssignmentNotificationResult = {
    success: false,
    communication_id: null,
    new_assignee_notified: false,
    old_assignee_notified: false,
    email_queued: false,
  };

  try {
    // Same-user reassignment = no-op
    if (input.old_user_id === input.new_user_id) {
      result.success = true;
      result.error = 'Same user — no reassignment notification needed';
      return result;
    }

    // 1. Validate new assignee
    const newUser = await loadAndValidateUser(db, input.new_user_id, input.company_id);
    if (!newUser) {
      result.error = 'New assignee not found, inactive, or cross-company';
      console.error(`[ReassignmentNotification] ${result.error}: user=${input.new_user_id}`);
      return result;
    }

    // 2. Idempotency check
    const idempotencyKey = generateAssignmentIdempotencyKey(
      input.project_id, input.task_id, 'reassignment', input.assignment_history_id,
    );
    const existing = await db.prepare(
      `SELECT 1 FROM activity_communications WHERE idempotency_key = ? LIMIT 1`
    ).bind(idempotencyKey).first();
    if (existing) {
      result.success = true;
      result.error = 'Already sent (idempotency)';
      return result;
    }

    // 3. Create communication record
    const communicationId = generateId();
    const now = nowISO();
    const subject = `Activity Reassigned to You: ${input.task_name} — ${input.project_name}`;
    const message = buildReassignmentMessage(input);

    await db.prepare(
      `INSERT INTO activity_communications
         (id, company_id, project_id, task_id, communication_type, communication_source,
          subject, message, send_in_app, send_email, delivery_status, idempotency_key,
          effective_due_date, sent_by, created_at)
       VALUES (?, ?, ?, ?, 'reassignment', 'automatic', ?, ?, 1, 1, 'pending', ?, ?, 'system', ?)`
    ).bind(
      communicationId, input.company_id, input.project_id, input.task_id,
      subject, message, idempotencyKey, input.planned_finish || null, now,
    ).run();

    result.communication_id = communicationId;

    // 4. Create recipient record for NEW assignee (in-app + email)
    const newRecipientId = generateId();
    await db.prepare(
      `INSERT INTO activity_communication_recipients
         (id, communication_id, recipient_user_id, recipient_type, delivery_channel,
          in_app_status, email_status, created_at)
       VALUES (?, ?, ?, 'to', 'both', 'pending', 'queued', ?)`
    ).bind(newRecipientId, communicationId, input.new_user_id, now).run();

    // 5. Create recipient record for OLD assignee (in-app ONLY)
    const oldUser = await loadAndValidateUser(db, input.old_user_id, input.company_id);
    let oldRecipientId: string | null = null;
    if (oldUser) {
      oldRecipientId = generateId();
      await db.prepare(
        `INSERT INTO activity_communication_recipients
           (id, communication_id, recipient_user_id, recipient_type, delivery_channel,
            in_app_status, email_status, created_at)
         VALUES (?, ?, ?, 'cc', 'in_app', 'pending', NULL, ?)`
      ).bind(oldRecipientId, communicationId, input.old_user_id, now).run();
    }

    // 6. In-app notification for NEW assignee
    const newNotifSuccess = await createInAppNotification(db, {
      company_id: input.company_id,
      project_id: input.project_id,
      user_id: input.new_user_id,
      title: 'Activity Reassigned to You',
      message: `You are now responsible for ${input.task_name} in ${input.project_name}.`,
      link: `/workspace/projects/${input.project_id}/activities/${input.task_id}/`,
      type: 'project_activity_reassigned',
    });

    if (newNotifSuccess) {
      result.new_assignee_notified = true;
      await db.prepare(
        `UPDATE activity_communication_recipients SET in_app_status = 'created' WHERE id = ?`
      ).bind(newRecipientId).run();
    } else {
      await db.prepare(
        `UPDATE activity_communication_recipients SET in_app_status = 'failed' WHERE id = ?`
      ).bind(newRecipientId).run();
    }

    // 7. In-app notification for OLD assignee (no email)
    if (oldUser && oldRecipientId) {
      const oldNotifSuccess = await createInAppNotification(db, {
        company_id: input.company_id,
        project_id: input.project_id,
        user_id: input.old_user_id,
        title: 'Activity Reassigned',
        message: `${input.task_name} has been reassigned from you to ${newUser.name}.`,
        link: `/workspace/projects/${input.project_id}/activities/${input.task_id}/`,
        type: 'project_activity_reassigned_from',
      });

      if (oldNotifSuccess) {
        result.old_assignee_notified = true;
        await db.prepare(
          `UPDATE activity_communication_recipients SET in_app_status = 'created' WHERE id = ?`
        ).bind(oldRecipientId).run();
      } else {
        await db.prepare(
          `UPDATE activity_communication_recipients SET in_app_status = 'failed' WHERE id = ?`
        ).bind(oldRecipientId).run();
      }
    }

    // 8. Queue email for NEW assignee only
    const emailSuccess = await queueAssignmentEmail(db, {
      company_id: input.company_id,
      project_id: input.project_id,
      recipient_email: newUser.email,
      subject,
      body_html: buildReassignmentEmailHtml(input, newUser.name),
      communication_id: communicationId,
      recipient_id: newRecipientId,
    });

    if (emailSuccess) {
      result.email_queued = true;
    } else {
      await db.prepare(
        `UPDATE activity_communication_recipients SET email_status = 'failed' WHERE id = ?`
      ).bind(newRecipientId).run();
    }

    // 9. Delivery status
    const deliveryStatus = calculateDeliveryStatus(newNotifSuccess, emailSuccess, true, true);
    await db.prepare(
      `UPDATE activity_communications SET delivery_status = ? WHERE id = ?`
    ).bind(deliveryStatus, communicationId).run();

    result.success = true;
  } catch (err: any) {
    result.error = err.message || 'Unknown error';
    console.error(`[ReassignmentNotification] Failed for task=${input.task_id}: ${result.error}`);
  }

  return result;
}

/**
 * Create an UNASSIGNMENT notification (User → NULL).
 *
 * Old assignee receives: In-App ONLY (no email, no NULL-recipient email)
 */
export async function createUnassignmentNotification(
  db: D1Database,
  input: UnassignmentInput,
): Promise<AssignmentNotificationResult> {
  const result: AssignmentNotificationResult = {
    success: false,
    communication_id: null,
    new_assignee_notified: false,
    old_assignee_notified: false,
    email_queued: false,
  };

  try {
    // 1. Validate old assignee
    const oldUser = await loadAndValidateUser(db, input.old_user_id, input.company_id);
    if (!oldUser) {
      result.error = 'Old assignee not found, inactive, or cross-company';
      console.error(`[UnassignmentNotification] ${result.error}: user=${input.old_user_id}`);
      return result;
    }

    // 2. Idempotency check
    const idempotencyKey = generateAssignmentIdempotencyKey(
      input.project_id, input.task_id, 'unassignment', input.assignment_history_id,
    );
    const existing = await db.prepare(
      `SELECT 1 FROM activity_communications WHERE idempotency_key = ? LIMIT 1`
    ).bind(idempotencyKey).first();
    if (existing) {
      result.success = true;
      result.error = 'Already sent (idempotency)';
      return result;
    }

    // 3. Create communication record (in-app only, no email)
    const communicationId = generateId();
    const now = nowISO();
    const subject = `Activity Unassigned: ${input.task_name} — ${input.project_name}`;
    const message = `${input.task_name} is no longer assigned to you.`;

    await db.prepare(
      `INSERT INTO activity_communications
         (id, company_id, project_id, task_id, communication_type, communication_source,
          subject, message, send_in_app, send_email, delivery_status, idempotency_key,
          effective_due_date, sent_by, created_at)
       VALUES (?, ?, ?, ?, 'unassignment', 'automatic', ?, ?, 1, 0, 'pending', ?, ?, 'system', ?)`
    ).bind(
      communicationId, input.company_id, input.project_id, input.task_id,
      subject, message, idempotencyKey, input.planned_finish || null, now,
    ).run();

    result.communication_id = communicationId;

    // 4. Recipient record (in-app only)
    const recipientId = generateId();
    await db.prepare(
      `INSERT INTO activity_communication_recipients
         (id, communication_id, recipient_user_id, recipient_type, delivery_channel,
          in_app_status, email_status, created_at)
       VALUES (?, ?, ?, 'to', 'in_app', 'pending', NULL, ?)`
    ).bind(recipientId, communicationId, input.old_user_id, now).run();

    // 5. In-app notification
    const notifSuccess = await createInAppNotification(db, {
      company_id: input.company_id,
      project_id: input.project_id,
      user_id: input.old_user_id,
      title: 'Activity Unassigned',
      message: `${input.task_name} is no longer assigned to you.`,
      link: `/workspace/projects/${input.project_id}/activities/${input.task_id}/`,
      type: 'project_activity_unassigned',
    });

    if (notifSuccess) {
      result.old_assignee_notified = true;
      await db.prepare(
        `UPDATE activity_communication_recipients SET in_app_status = 'created' WHERE id = ?`
      ).bind(recipientId).run();
    } else {
      await db.prepare(
        `UPDATE activity_communication_recipients SET in_app_status = 'failed' WHERE id = ?`
      ).bind(recipientId).run();
    }

    // 6. Delivery status (in-app only)
    const deliveryStatus = notifSuccess ? 'sent' : 'failed';
    await db.prepare(
      `UPDATE activity_communications SET delivery_status = ? WHERE id = ?`
    ).bind(deliveryStatus, communicationId).run();

    result.success = true;
  } catch (err: any) {
    result.error = err.message || 'Unknown error';
    console.error(`[UnassignmentNotification] Failed for task=${input.task_id}: ${result.error}`);
  }

  return result;
}



// ─── Types for Ownership Service Integration ─────────────────────────────────

/** Entry for bulk assignment notification */
export interface BulkAssignmentEntry {
  task_id: string;
  task_name: string;
  assignment_history_id: string;
  assigned_user_id: string;
  department_name: string | null;
}

/** Input for bulk assignment notification (matches ownership service call pattern) */
export interface BulkAssignmentNotificationInput {
  company_id: string;
  project_id: string;
  project_name: string;
  project_number: string;
  performed_by: string;
  entries: BulkAssignmentEntry[];
}

/** Input for dispatch assignment notification (single reassignment) */
export interface DispatchAssignmentInput {
  company_id: string;
  project_id: string;
  task_id: string;
  task_name: string;
  project_name: string;
  project_number: string;
  assignment_history_id: string;
  old_user_id: string | null;
  new_user_id: string | null;
  department_name: string | null;
  reason: string | null;
  performed_by: string;
}

// ─── Bulk Assignment Notifications ────────────────────────────────────────────

/**
 * Process assignment notifications for bulk operations (execution start, repair).
 *
 * Creates one communication per activity (preserves activity-level audit history).
 * Each activity gets its own email (architecture correctness over premature digest).
 *
 * NOTE: Future Phase 8.7 may consolidate emails per user for bulk operations.
 * The current architecture does not cleanly support one email representing
 * multiple activity_communications records.
 */
export async function createBulkAssignmentNotifications(
  db: D1Database,
  input: BulkAssignmentNotificationInput,
): Promise<BulkAssignmentNotificationResult> {
  const { company_id, project_id, project_name, project_number, performed_by, entries } = input;

  const result: BulkAssignmentNotificationResult = {
    total: entries.length,
    notified: 0,
    failed: 0,
    skipped: 0,
    details: [],
  };

  // Skip if no assignments
  if (entries.length === 0) return result;

  // Load project deadline for notification content
  const projDeadlineRow = await db.prepare(
    `SELECT deadline FROM projects WHERE id = ? AND company_id = ?`
  ).bind(project_id, company_id).first<{ deadline: string | null }>();
  const projectDeadline = projDeadlineRow?.deadline || null;

  // Batch-load task details for planned dates/priority/status
  const taskIds = entries.map(a => a.task_id);
  const taskDetailsMap = await batchLoadTaskDetails(db, company_id, taskIds);

  for (const entry of entries) {
    // Skip if no valid user assigned
    if (!entry.assigned_user_id) {
      result.skipped++;
      result.details.push({ task_id: entry.task_id, result: { success: true, communication_id: null, new_assignee_notified: false, old_assignee_notified: false, email_queued: false, error: 'No user assigned' } });
      continue;
    }

    const taskDetail = taskDetailsMap.get(entry.task_id);

    const notifResult = await createAssignmentNotification(db, {
      company_id,
      project_id,
      task_id: entry.task_id,
      task_name: entry.task_name,
      project_name,
      project_number,
      assignment_history_id: entry.assignment_history_id,
      department_name: entry.department_name,
      planned_start: taskDetail?.planned_start || null,
      planned_finish: taskDetail?.planned_finish || null,
      priority: taskDetail?.priority || null,
      status: taskDetail?.status || null,
      project_deadline: projectDeadline,
      performed_by,
      performed_by_name: null,
      new_user_id: entry.assigned_user_id,
    });

    result.details.push({ task_id: entry.task_id, result: notifResult });

    if (notifResult.success && !notifResult.error?.includes('idempotency')) {
      result.notified++;
    } else if (notifResult.error?.includes('idempotency')) {
      result.skipped++;
    } else {
      result.failed++;
    }
  }

  return result;
}

// ─── Single Dispatch (for reassignActivity integration) ───────────────────────

/**
 * Dispatch the correct assignment notification based on old/new user state.
 * Called by reassignActivity() after successful ownership mutation.
 *
 * Determines notification type automatically:
 *   - NULL → User: createAssignmentNotification
 *   - User → NULL: createUnassignmentNotification
 *   - User A → User B: createReassignmentNotification
 *   - Same user or department-only: no notification
 */
export async function dispatchAssignmentNotification(
  db: D1Database,
  input: DispatchAssignmentInput,
): Promise<AssignmentNotificationResult> {
  const notifType = determineNotificationType(input.old_user_id, input.new_user_id);

  if (!notifType) {
    return {
      success: true,
      communication_id: null,
      new_assignee_notified: false,
      old_assignee_notified: false,
      email_queued: false,
      error: 'No user change — notification not needed',
    };
  }

  // Fetch task details for notification content
  const taskDetail = await db.prepare(
    `SELECT planned_start, planned_finish, priority, status
     FROM project_tasks WHERE id = ? AND company_id = ?`
  ).bind(input.task_id, input.company_id).first<{
    planned_start: string | null;
    planned_finish: string | null;
    priority: string | null;
    status: string | null;
  }>();

  // Resolve performer name
  let performedByName: string | null = null;
  if (input.performed_by && input.performed_by !== 'system') {
    const performer = await db.prepare(
      `SELECT name FROM users WHERE id = ?`
    ).bind(input.performed_by).first<{ name: string }>();
    performedByName = performer?.name || null;
  }

  // Resolve project deadline for notification context
  const projectRow = await db.prepare(
    `SELECT deadline FROM projects WHERE id = ? AND company_id = ?`
  ).bind(input.project_id, input.company_id).first<{ deadline: string | null }>();

  const baseInput: AssignmentNotificationInput = {
    company_id: input.company_id,
    project_id: input.project_id,
    task_id: input.task_id,
    task_name: input.task_name,
    project_name: input.project_name,
    project_number: input.project_number,
    assignment_history_id: input.assignment_history_id,
    department_name: input.department_name,
    planned_start: taskDetail?.planned_start || null,
    planned_finish: taskDetail?.planned_finish || null,
    priority: taskDetail?.priority || null,
    status: taskDetail?.status || null,
    project_deadline: projectRow?.deadline || null,
    performed_by: input.performed_by,
    performed_by_name: performedByName,
  };

  switch (notifType) {
    case 'assignment':
      return createAssignmentNotification(db, {
        ...baseInput,
        new_user_id: input.new_user_id!,
      });

    case 'reassignment':
      return createReassignmentNotification(db, {
        ...baseInput,
        old_user_id: input.old_user_id!,
        new_user_id: input.new_user_id!,
      });

    case 'unassignment':
      return createUnassignmentNotification(db, {
        ...baseInput,
        old_user_id: input.old_user_id!,
      });

    default:
      return {
        success: true,
        communication_id: null,
        new_assignee_notified: false,
        old_assignee_notified: false,
        email_queued: false,
      };
  }
}

// ─── Helper: Determine Notification Type from Ownership Change ────────────────

/**
 * Determine the correct notification action based on old/new user state.
 * Called by ownership service after mutation succeeds.
 *
 * Returns null if no notification is needed (e.g., same user, department-only change).
 */
export function determineNotificationType(
  oldUserId: string | null,
  newUserId: string | null,
): AssignmentNotificationType | null {
  // No user change → no notification
  if (oldUserId === newUserId) return null;

  // NULL → User: assignment
  if (!oldUserId && newUserId) return 'assignment';

  // User → NULL: unassignment
  if (oldUserId && !newUserId) return 'unassignment';

  // User A → User B: reassignment
  if (oldUserId && newUserId && oldUserId !== newUserId) return 'reassignment';

  return null;
}

// ─── Internal Helpers ─────────────────────────────────────────────────────────

/**
 * Load and validate a user for notification.
 * Returns null if user doesn't exist, is inactive, or belongs to different company.
 */
async function loadAndValidateUser(
  db: D1Database,
  userId: string,
  companyId: string,
): Promise<RecipientUser | null> {
  const user = await db.prepare(
    `SELECT id, email, name, company_id, status
     FROM users WHERE id = ?`
  ).bind(userId).first<RecipientUser>();

  if (!user) return null;
  if (user.status && user.status !== 'active') return null;
  if (user.company_id !== companyId) {
    console.error(`[AssignmentNotification] Cross-company recipient blocked: user=${userId} userCompany=${user.company_id} expected=${companyId}`);
    return null;
  }
  if (!user.email || !user.email.includes('@')) return null;

  return user;
}

/**
 * Batch load task details for bulk operations.
 */
async function batchLoadTaskDetails(
  db: D1Database,
  companyId: string,
  taskIds: string[],
): Promise<Map<string, { planned_start: string | null; planned_finish: string | null; priority: string | null; status: string | null }>> {
  const map = new Map();
  if (taskIds.length === 0) return map;

  const BATCH_SIZE = 50;
  for (let i = 0; i < taskIds.length; i += BATCH_SIZE) {
    const batch = taskIds.slice(i, i + BATCH_SIZE);
    const placeholders = batch.map(() => '?').join(',');
    const rows = await db.prepare(
      `SELECT id, planned_start, planned_finish, priority, status
       FROM project_tasks WHERE id IN (${placeholders}) AND company_id = ?`
    ).bind(...batch, companyId).all<any>();

    for (const row of (rows.results || [])) {
      map.set(row.id, { planned_start: row.planned_start, planned_finish: row.planned_finish, priority: row.priority, status: row.status });
    }
  }

  return map;
}

/**
 * Create an in-app notification in the existing notifications table.
 * Same pattern as activity-reminder-processor.ts.
 */
async function createInAppNotification(
  db: D1Database,
  input: {
    company_id: string;
    project_id: string;
    user_id: string;
    title: string;
    message: string;
    link: string;
    type: string;
  },
): Promise<boolean> {
  try {
    const notifId = generateId();
    await db.prepare(
      `INSERT INTO notifications (id, company_id, user_id, project_id, type, title, message, link, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
    ).bind(
      notifId, input.company_id, input.user_id, input.project_id,
      input.type, input.title, input.message, input.link || null, nowISO(),
    ).run();
    return true;
  } catch (err: any) {
    console.error(`[AssignmentNotification] In-app notification failed: ${err.message}`);
    return false;
  }
}

/**
 * Queue an assignment email using the existing email_queue table.
 * Same pattern as activity-reminder-processor.ts.
 */
async function queueAssignmentEmail(
  db: D1Database,
  input: {
    company_id: string;
    project_id: string;
    recipient_email: string;
    subject: string;
    body_html: string;
    communication_id: string;
    recipient_id: string;
  },
): Promise<boolean> {
  try {
    const emailId = generateId();
    await db.prepare(
      `INSERT INTO email_queue
         (id, company_id, rfq_id, recipient_email, email_type, subject, body_html,
          status, retry_count, created_at,
          activity_communication_id, activity_communication_recipient_id)
       VALUES (?, ?, NULL, ?, ?, ?, ?, 'pending', 0, ?, ?, ?)`
    ).bind(
      emailId, input.company_id, input.recipient_email,
      'project_activity_assigned', input.subject, input.body_html,
      nowISO(), input.communication_id, input.recipient_id,
    ).run();
    return true;
  } catch (err: any) {
    console.error(`[AssignmentNotification] Email queue failed: ${err.message}`);
    return false;
  }
}

/**
 * Calculate delivery status based on channel results.
 * Reuses Phase 8.2/8.4 semantics exactly.
 */
function calculateDeliveryStatus(
  inAppSuccess: boolean,
  emailSuccess: boolean,
  sendInApp: boolean,
  sendEmail: boolean,
): 'pending' | 'partial' | 'sent' | 'failed' {
  if (!inAppSuccess && !emailSuccess) return 'failed';

  if (sendInApp && sendEmail) {
    if (inAppSuccess && emailSuccess) return 'pending'; // email queued, not yet sent by Brevo
    return 'partial';
  }

  if (sendInApp && !sendEmail) {
    return inAppSuccess ? 'sent' : 'failed';
  }

  // email only
  return emailSuccess ? 'pending' : 'failed';
}

// ─── Message Builders ─────────────────────────────────────────────────────────

function buildAssignmentMessage(input: AssignmentNotificationInput): string {
  const parts = [`You have been assigned responsibility for activity "${input.task_name}".`];
  parts.push(`Project: ${input.project_name} (${input.project_number})`);
  if (input.department_name) parts.push(`Department: ${input.department_name}`);
  if (input.planned_start) parts.push(`Planned Start: ${input.planned_start}`);
  if (input.planned_finish) parts.push(`Planned Finish: ${input.planned_finish}`);
  if (input.priority) parts.push(`Priority: ${input.priority}`);
  if (input.status) parts.push(`Status: ${input.status}`);
  return parts.join('\n');
}

function buildReassignmentMessage(input: ReassignmentInput): string {
  const parts = [`Activity "${input.task_name}" has been reassigned to you.`];
  parts.push(`Project: ${input.project_name} (${input.project_number})`);
  if (input.department_name) parts.push(`Department: ${input.department_name}`);
  if (input.planned_start) parts.push(`Planned Start: ${input.planned_start}`);
  if (input.planned_finish) parts.push(`Planned Finish: ${input.planned_finish}`);
  if (input.priority) parts.push(`Priority: ${input.priority}`);
  if (input.status) parts.push(`Status: ${input.status}`);
  if (input.performed_by_name) parts.push(`Reassigned by: ${input.performed_by_name}`);
  return parts.join('\n');
}



// ─── Email HTML Templates ─────────────────────────────────────────────────────

/**
 * Build HTML email for ASSIGNMENT notification.
 * Uses MfgCal branding consistent with Phase 8.4 templates.
 */
export function buildAssignmentEmailHtml(input: InitialAssignmentInput, recipientName: string): string {
  const activityLink = `${BASE_URL}/workspace/projects/${input.project_id}/activities/${input.task_id}/`;

  const deptRow = input.department_name
    ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Department</td><td style="padding:10px 0">${escHtml(input.department_name)}</td></tr>`
    : '';
  const startRow = input.planned_start
    ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Planned Start</td><td style="padding:10px 0">${formatDisplayDate(input.planned_start)}</td></tr>`
    : '';
  const finishRow = input.planned_finish
    ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Planned Finish</td><td style="padding:10px 0">${formatDisplayDate(input.planned_finish)}</td></tr>`
    : '';
  const deadlineRow = input.project_deadline
    ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Project Deadline</td><td style="padding:10px 0;color:#dc2626;font-weight:500">${formatDisplayDate(input.project_deadline)}</td></tr>`
    : '';
  const priorityRow = input.priority
    ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Priority</td><td style="padding:10px 0">${escHtml(formatStatus(input.priority))}</td></tr>`
    : '';
  const statusRow = input.status
    ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Status</td><td style="padding:10px 0">${escHtml(formatStatus(input.status))}</td></tr>`
    : '';

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f4f4f5;color:#18181b">
<div style="max-width:600px;margin:0 auto;padding:32px 16px">
  <div style="background:#fff;border-radius:12px;border:1px solid #e4e4e7;padding:32px">
    <h1 style="font-size:20px;margin:0 0 8px;color:#18181b">Activity Assigned</h1>
    <p style="color:#71717a;font-size:14px;margin:0 0 24px">Hi ${escHtml(recipientName)},</p>
    <p style="font-size:14px;line-height:1.6;margin:0 0 20px">You have been assigned responsibility for this project activity.</p>
    <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:24px">
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Project</td><td style="padding:10px 0;font-weight:500">${escHtml(input.project_name)} (${escHtml(input.project_number)})</td></tr>
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Activity</td><td style="padding:10px 0">${escHtml(input.task_name)}</td></tr>
      ${deptRow}${startRow}${finishRow}${deadlineRow}${priorityRow}${statusRow}
    </table>
    <a href="${activityLink}" style="display:inline-block;padding:12px 24px;background:#6366f1;color:#fff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:500">View Activity</a>
  </div>
  <p style="text-align:center;font-size:12px;color:#a1a1aa;margin:16px 0 0">Sent by <a href="${BASE_URL}" style="color:#6366f1;text-decoration:none">MfgCal</a></p>
</div></body></html>`;
}

/**
 * Build HTML email for REASSIGNMENT notification.
 * Sent only to the NEW assignee.
 */
export function buildReassignmentEmailHtml(input: ReassignmentInput, recipientName: string): string {
  const activityLink = `${BASE_URL}/workspace/projects/${input.project_id}/activities/${input.task_id}/`;

  const deptRow = input.department_name
    ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Department</td><td style="padding:10px 0">${escHtml(input.department_name)}</td></tr>`
    : '';
  const startRow = input.planned_start
    ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Planned Start</td><td style="padding:10px 0">${formatDisplayDate(input.planned_start)}</td></tr>`
    : '';
  const finishRow = input.planned_finish
    ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Planned Finish</td><td style="padding:10px 0">${formatDisplayDate(input.planned_finish)}</td></tr>`
    : '';
  const deadlineRow = input.project_deadline
    ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Project Deadline</td><td style="padding:10px 0;color:#dc2626;font-weight:500">${formatDisplayDate(input.project_deadline)}</td></tr>`
    : '';
  const priorityRow = input.priority
    ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Priority</td><td style="padding:10px 0">${escHtml(formatStatus(input.priority))}</td></tr>`
    : '';
  const statusRow = input.status
    ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Status</td><td style="padding:10px 0">${escHtml(formatStatus(input.status))}</td></tr>`
    : '';
  const performerRow = input.performed_by_name
    ? `<tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Reassigned by</td><td style="padding:10px 0">${escHtml(input.performed_by_name)}</td></tr>`
    : '';

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f4f4f5;color:#18181b">
<div style="max-width:600px;margin:0 auto;padding:32px 16px">
  <div style="background:#fff;border-radius:12px;border:1px solid #e4e4e7;padding:32px">
    <h1 style="font-size:20px;margin:0 0 8px;color:#18181b">Activity Reassigned to You</h1>
    <p style="color:#71717a;font-size:14px;margin:0 0 24px">Hi ${escHtml(recipientName)},</p>
    <p style="font-size:14px;line-height:1.6;margin:0 0 20px">This activity has been reassigned to you.</p>
    <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:24px">
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a;width:40%">Project</td><td style="padding:10px 0;font-weight:500">${escHtml(input.project_name)} (${escHtml(input.project_number)})</td></tr>
      <tr style="border-bottom:1px solid #e4e4e7"><td style="padding:10px 0;color:#71717a">Activity</td><td style="padding:10px 0">${escHtml(input.task_name)}</td></tr>
      ${deptRow}${startRow}${finishRow}${deadlineRow}${priorityRow}${statusRow}${performerRow}
    </table>
    <a href="${activityLink}" style="display:inline-block;padding:12px 24px;background:#6366f1;color:#fff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:500">View Activity</a>
  </div>
  <p style="text-align:center;font-size:12px;color:#a1a1aa;margin:16px 0 0">Sent by <a href="${BASE_URL}" style="color:#6366f1;text-decoration:none">MfgCal</a></p>
</div></body></html>`;
}
