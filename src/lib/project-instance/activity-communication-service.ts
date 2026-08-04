/**
 * Activity Communication Service — Phase 8.1
 *
 * Core communication infrastructure for project activities.
 * Handles automatic notifications (reminders, escalations) and manual updates.
 *
 * Responsibilities:
 *   - Runtime notification config management (snapshot from template)
 *   - Idempotency for automatic communication events
 *   - Activity eligibility checks for automatic communications
 *   - Recipient resolution (reminder → assignee; escalation → assignee + owner)
 *   - Working calendar integration for trigger date calculation
 *   - Communication recording with timeline event tracking
 *   - Communication history retrieval with pagination
 *   - Permission model for communication actions
 *
 * Platform Service compliance:
 *   - All operations scoped by company_id
 *   - No hardcoded industry/domain terms
 *   - ServiceResult pattern for all async operations
 *   - D1Database parameter pattern
 *
 * Does NOT:
 *   - Send notifications/emails directly (Phase 8.2+ cron integration)
 *   - Modify activity status or scheduling
 *   - Duplicate timeline/audit logic
 */

import type { ServiceResult } from './types';
import { recordTimelineEvent } from './project-timeline-service';
import { subtractWorkingDays, addWorkingDays } from '../calendar/calendar-calculation-engine';
import { can } from '../rbac';
import type { AccessType } from '../rbac';

// ─── Types ────────────────────────────────────────────────────────────────────

export type CommunicationType = 'reminder' | 'escalation' | 'update' | 'assignment' | 'reassignment' | 'unassignment';
export type CommunicationSource = 'automatic' | 'manual';
export type DeliveryStatus = 'pending' | 'partial' | 'sent' | 'failed';
export type RecipientType = 'to' | 'cc';

/** Stored communication event record */
export interface ActivityCommunication {
  id: string;
  company_id: string;
  project_id: string;
  task_id: string;
  communication_type: CommunicationType;
  communication_source: CommunicationSource;
  subject: string;
  message: string;
  send_in_app: number;
  send_email: number;
  delivery_status: DeliveryStatus;
  idempotency_key: string | null;
  effective_due_date: string | null;
  sent_by: string;
  created_at: string;
}

/** Per-recipient delivery tracking record */
export interface CommunicationRecipient {
  id: string;
  communication_id: string;
  recipient_user_id: string;
  recipient_type: RecipientType;
  delivery_channel: 'in_app' | 'email' | 'both';
  in_app_status: 'pending' | 'created' | 'failed' | null;
  email_status: 'queued' | 'sent' | 'failed' | null;
  created_at: string;
}

/** Input for recording a communication event */
export interface SendCommunicationInput {
  project_id: string;
  task_id: string;
  communication_type: CommunicationType;
  communication_source: CommunicationSource;
  subject: string;
  message: string;
  send_in_app?: boolean;
  send_email?: boolean;
  recipients: SendRecipientInput[];
  effective_due_date?: string | null;
  sent_by: string;
  /** Explicit idempotency key for manual communications (format: manual:{companyId}:{requestId}) */
  idempotency_key?: string | null;
}

/** Recipient entry for SendCommunicationInput */
export interface SendRecipientInput {
  user_id: string;
  recipient_type: RecipientType;
  delivery_channel?: 'in_app' | 'email' | 'both';
}

/** Result of activity eligibility check */
export interface AutomaticEventEligibility {
  eligible: boolean;
  reason: string;
  task_id: string;
  task_status: string;
  has_assigned_user: boolean;
  notify_assignee: boolean;
}

/** Runtime notification config for a task */
export interface NotificationConfig {
  notify_assignee: number | null;
  reminder_before_due_days: number | null;
  escalation_after_due_days: number | null;
}

/** Resolved recipient for automatic communications */
export interface ResolvedRecipient {
  user_id: string;
  recipient_type: RecipientType;
  role: string;
}

// ─── Utility Functions ────────────────────────────────────────────────────────

function generateId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(21));
  return Array.from(bytes).map(b => b.toString(36)).join('').slice(0, 21);
}

function nowISO(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}


// ─── Runtime Config ───────────────────────────────────────────────────────────

/**
 * Snapshot template notification config to a project task.
 *
 * Called during project generation to copy template-defined notification
 * settings onto the generated activity. Only tasks with non-null config
 * are eligible for automatic communications.
 *
 * @param db - D1 database connection
 * @param companyId - Company isolation scope
 * @param taskId - Target project_tasks.id
 * @param config - Notification configuration to snapshot
 */
export async function snapshotNotificationConfig(
  db: D1Database,
  companyId: string,
  taskId: string,
  config: NotificationConfig,
): Promise<ServiceResult<void>> {
  try {
    const result = await db.prepare(
      `UPDATE project_tasks
       SET notify_assignee = ?, reminder_before_due_days = ?, escalation_after_due_days = ?
       WHERE id = ? AND company_id = ?`
    ).bind(
      config.notify_assignee,
      config.reminder_before_due_days,
      config.escalation_after_due_days,
      taskId,
      companyId,
    ).run();

    if (!result.meta.changes) {
      return { success: false, error: 'Task not found or not owned by company.' };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: `Failed to snapshot notification config: ${err.message}` };
  }
}

/**
 * Update runtime notification config on a project task.
 *
 * Allows manual override of notification settings for a specific activity.
 * Only provided fields are updated; omitted fields remain unchanged.
 *
 * @param db - D1 database connection
 * @param companyId - Company isolation scope
 * @param taskId - Target project_tasks.id
 * @param config - Partial notification configuration to update
 */
export async function updateNotificationConfig(
  db: D1Database,
  companyId: string,
  taskId: string,
  config: Partial<NotificationConfig>,
): Promise<ServiceResult<void>> {
  const setClauses: string[] = [];
  const params: any[] = [];

  if (config.notify_assignee !== undefined) {
    setClauses.push('notify_assignee = ?');
    params.push(config.notify_assignee);
  }
  if (config.reminder_before_due_days !== undefined) {
    setClauses.push('reminder_before_due_days = ?');
    params.push(config.reminder_before_due_days);
  }
  if (config.escalation_after_due_days !== undefined) {
    setClauses.push('escalation_after_due_days = ?');
    params.push(config.escalation_after_due_days);
  }

  if (setClauses.length === 0) {
    return { success: false, error: 'No config fields provided to update.' };
  }

  try {
    const result = await db.prepare(
      `UPDATE project_tasks SET ${setClauses.join(', ')} WHERE id = ? AND company_id = ?`
    ).bind(...params, taskId, companyId).run();

    if (!result.meta.changes) {
      return { success: false, error: 'Task not found or not owned by company.' };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: `Failed to update notification config: ${err.message}` };
  }
}

/**
 * Get runtime notification config for a task.
 *
 * Returns the current notification settings. NULL values indicate the
 * feature is disabled/unconfigured for that dimension.
 *
 * @param db - D1 database connection
 * @param companyId - Company isolation scope
 * @param taskId - Target project_tasks.id
 */
export async function getNotificationConfig(
  db: D1Database,
  companyId: string,
  taskId: string,
): Promise<ServiceResult<NotificationConfig>> {
  try {
    const row = await db.prepare(
      `SELECT notify_assignee, reminder_before_due_days, escalation_after_due_days
       FROM project_tasks WHERE id = ? AND company_id = ?`
    ).bind(taskId, companyId).first<NotificationConfig>();

    if (!row) {
      return { success: false, error: 'Task not found.' };
    }
    return { success: true, data: row };
  } catch (err: any) {
    return { success: false, error: `Failed to get notification config: ${err.message}` };
  }
}


// ─── Idempotency ──────────────────────────────────────────────────────────────

/**
 * Generate a deterministic idempotency key for automatic events.
 *
 * Format: `auto:{projectId}:{taskId}:{type}:{effectiveDueDate}`
 *
 * Semantics:
 *   - Same logical event for same effective schedule cannot be sent twice
 *   - If planned_finish changes, the key changes → new event eligible
 *   - Manual sends have NO idempotency key (NULL) → always allowed
 *
 * @param projectId - Project identifier
 * @param taskId - Task identifier
 * @param communicationType - Type of communication
 * @param effectiveDueDate - The planned_finish date at time of evaluation (YYYY-MM-DD)
 */
export function generateIdempotencyKey(
  projectId: string,
  taskId: string,
  communicationType: CommunicationType,
  effectiveDueDate: string,
): string {
  return `auto:${projectId}:${taskId}:${communicationType}:${effectiveDueDate}`;
}

/**
 * Check if an automatic event has already been sent.
 *
 * Queries the activity_communications table for an existing record
 * with the given idempotency_key.
 *
 * @param db - D1 database connection
 * @param idempotencyKey - The deterministic key to check
 * @returns true if a record with this key already exists
 */
export async function isAutomaticEventSent(
  db: D1Database,
  idempotencyKey: string,
): Promise<boolean> {
  const row = await db.prepare(
    `SELECT 1 FROM activity_communications WHERE idempotency_key = ? LIMIT 1`
  ).bind(idempotencyKey).first();
  return row !== null;
}


// ─── Eligibility ──────────────────────────────────────────────────────────────

/**
 * Check if an activity is eligible for automatic communication.
 *
 * Eligibility rules:
 *   - status = 'completed' → NOT eligible
 *   - status = 'skipped' → NOT eligible
 *   - status = 'not_started' | 'in_progress' | 'blocked' → eligible
 *   - Parent activities (has children): eligible ONLY if the task itself has an
 *     assigned user AND is independently executable (is_milestone = 0, duration > 0).
 *     Pure rollup parents with 0 duration are excluded.
 *   - notify_assignee must be enabled (= 1)
 *   - Must have an assigned user
 *
 * @param db - D1 database connection
 * @param companyId - Company isolation scope
 * @param taskId - Task to evaluate
 */
export async function checkActivityEligibility(
  db: D1Database,
  companyId: string,
  taskId: string,
): Promise<ServiceResult<AutomaticEventEligibility>> {
  try {
    const task = await db.prepare(
      `SELECT id, status, notify_assignee, assigned_user_id, is_milestone, estimated_duration_days
       FROM project_tasks WHERE id = ? AND company_id = ?`
    ).bind(taskId, companyId).first<{
      id: string;
      status: string;
      notify_assignee: number | null;
      assigned_user_id: string | null;
      is_milestone: number;
      estimated_duration_days: number;
    }>();

    if (!task) {
      return { success: false, error: 'Task not found.' };
    }

    const hasAssignedUser = !!task.assigned_user_id;
    const notifyEnabled = task.notify_assignee === 1;

    // Terminal statuses are never eligible
    if (task.status === 'completed' || task.status === 'skipped') {
      return {
        success: true,
        data: {
          eligible: false,
          reason: `Task status is '${task.status}' — no further communications needed.`,
          task_id: task.id,
          task_status: task.status,
          has_assigned_user: hasAssignedUser,
          notify_assignee: notifyEnabled,
        },
      };
    }

    // Check if notify_assignee is enabled
    if (!notifyEnabled) {
      return {
        success: true,
        data: {
          eligible: false,
          reason: 'Notifications not enabled for this task (notify_assignee is not set).',
          task_id: task.id,
          task_status: task.status,
          has_assigned_user: hasAssignedUser,
          notify_assignee: false,
        },
      };
    }

    // Must have an assigned user
    if (!hasAssignedUser) {
      return {
        success: true,
        data: {
          eligible: false,
          reason: 'No user assigned to this task.',
          task_id: task.id,
          task_status: task.status,
          has_assigned_user: false,
          notify_assignee: notifyEnabled,
        },
      };
    }

    // Check if parent activity (has children) — only eligible if independently executable
    const childCount = await db.prepare(
      `SELECT COUNT(*) as cnt FROM project_tasks WHERE parent_task_id = ? AND company_id = ?`
    ).bind(taskId, companyId).first<{ cnt: number }>();

    const isParent = (childCount?.cnt ?? 0) > 0;
    if (isParent) {
      // Pure rollup parents (milestones or zero-duration) are not eligible
      if (task.is_milestone === 1 || task.estimated_duration_days === 0) {
        return {
          success: true,
          data: {
            eligible: false,
            reason: 'Parent activity is a pure rollup (milestone or zero duration) — not independently executable.',
            task_id: task.id,
            task_status: task.status,
            has_assigned_user: hasAssignedUser,
            notify_assignee: notifyEnabled,
          },
        };
      }
    }

    // All checks passed — eligible
    return {
      success: true,
      data: {
        eligible: true,
        reason: 'Task is eligible for automatic communication.',
        task_id: task.id,
        task_status: task.status,
        has_assigned_user: hasAssignedUser,
        notify_assignee: notifyEnabled,
      },
    };
  } catch (err: any) {
    return { success: false, error: `Eligibility check failed: ${err.message}` };
  }
}


// ─── Recipient Resolution ─────────────────────────────────────────────────────

/**
 * Resolve automatic reminder recipients.
 *
 * Reminders are sent TO the assigned user only.
 *
 * @param db - D1 database connection
 * @param companyId - Company isolation scope
 * @param projectId - Project identifier
 * @param taskId - Task identifier
 * @returns List of resolved recipients (assigned user as TO)
 */
export async function resolveReminderRecipients(
  db: D1Database,
  companyId: string,
  projectId: string,
  taskId: string,
): Promise<ServiceResult<ResolvedRecipient[]>> {
  try {
    const task = await db.prepare(
      `SELECT assigned_user_id FROM project_tasks WHERE id = ? AND company_id = ? AND project_id = ?`
    ).bind(taskId, companyId, projectId).first<{ assigned_user_id: string | null }>();

    if (!task) {
      return { success: false, error: 'Task not found.' };
    }
    if (!task.assigned_user_id) {
      return { success: false, error: 'No assigned user for this task.' };
    }

    return {
      success: true,
      data: [
        { user_id: task.assigned_user_id, recipient_type: 'to', role: 'assignee' },
      ],
    };
  } catch (err: any) {
    return { success: false, error: `Failed to resolve reminder recipients: ${err.message}` };
  }
}

/**
 * Resolve automatic escalation recipients.
 *
 * Escalations are sent TO the assigned user AND CC the project team's
 * primary owner for the responsible department.
 *
 * @param db - D1 database connection
 * @param companyId - Company isolation scope
 * @param projectId - Project identifier
 * @param taskId - Task identifier
 * @returns List of resolved recipients (assignee as TO + department owner as CC)
 */
export async function resolveEscalationRecipients(
  db: D1Database,
  companyId: string,
  projectId: string,
  taskId: string,
): Promise<ServiceResult<ResolvedRecipient[]>> {
  try {
    const task = await db.prepare(
      `SELECT assigned_user_id, assigned_department_id
       FROM project_tasks WHERE id = ? AND company_id = ? AND project_id = ?`
    ).bind(taskId, companyId, projectId).first<{
      assigned_user_id: string | null;
      assigned_department_id: string | null;
    }>();

    if (!task) {
      return { success: false, error: 'Task not found.' };
    }
    if (!task.assigned_user_id) {
      return { success: false, error: 'No assigned user for this task.' };
    }

    const recipients: ResolvedRecipient[] = [
      { user_id: task.assigned_user_id, recipient_type: 'to', role: 'assignee' },
    ];

    // Resolve department primary owner for CC escalation
    if (task.assigned_department_id) {
      const mapping = await db.prepare(
        `SELECT primary_owner_id FROM project_team_mappings
         WHERE project_id = ? AND department_id = ? AND company_id = ?`
      ).bind(projectId, task.assigned_department_id, companyId).first<{ primary_owner_id: string | null }>();

      if (mapping?.primary_owner_id && mapping.primary_owner_id !== task.assigned_user_id) {
        recipients.push({
          user_id: mapping.primary_owner_id,
          recipient_type: 'cc',
          role: 'department_owner',
        });
      }
    }

    return { success: true, data: recipients };
  } catch (err: any) {
    return { success: false, error: `Failed to resolve escalation recipients: ${err.message}` };
  }
}


// ─── Calendar Integration ─────────────────────────────────────────────────────

/**
 * Calculate the reminder trigger date for an activity.
 *
 * Uses subtractWorkingDays to determine when the reminder should fire
 * relative to the planned finish date.
 *
 * Zero-day semantics: reminder_before_due_days = 0 → trigger ON the planned_finish date.
 *
 * @param db - D1 database connection
 * @param calendarId - Working calendar for date calculations
 * @param plannedFinish - Activity planned finish date (YYYY-MM-DD)
 * @param reminderDaysBefore - Working days before due date to trigger
 * @returns The calculated trigger date (YYYY-MM-DD)
 */
export async function calculateReminderDate(
  db: D1Database,
  calendarId: string,
  plannedFinish: string,
  reminderDaysBefore: number,
): Promise<ServiceResult<string>> {
  // Zero days before = trigger on the due date itself
  if (reminderDaysBefore === 0) {
    return { success: true, data: plannedFinish };
  }

  const result = await subtractWorkingDays(db, calendarId, plannedFinish, reminderDaysBefore);
  if (!result.success) {
    return { success: false, error: result.error };
  }

  return { success: true, data: result.data!.end_date };
}

/**
 * Calculate the escalation trigger date for an activity.
 *
 * Uses addWorkingDays to determine when the escalation should fire
 * relative to the planned finish date.
 *
 * INVARIANT: Automatic escalation must NEVER occur before the activity is actually
 * overdue. An activity is overdue starting the first working day AFTER its
 * planned_finish date. The assignee has the entire planned_finish working day
 * to complete the activity.
 *
 * Zero-day semantics:
 *   escalation_after_due_days = 0 → first working day AFTER planned_finish
 *   escalation_after_due_days = 1 → second working day AFTER planned_finish
 *   escalation_after_due_days = N → (N+1) working days AFTER planned_finish
 *
 * Formula: addWorkingDays(plannedFinish, escalationDaysAfter + 1)
 *
 * This ensures:
 *   - escalation_after_due_days=0 never fires ON the due date
 *   - Weekends/holidays after planned_finish are skipped correctly
 *   - The assignee always has the full due date to complete the work
 *
 * @param db - D1 database connection
 * @param calendarId - Working calendar for date calculations
 * @param plannedFinish - Activity planned finish date (YYYY-MM-DD)
 * @param escalationDaysAfter - Working days of grace AFTER the activity becomes overdue
 * @returns The calculated trigger date (YYYY-MM-DD)
 */
export async function calculateEscalationDate(
  db: D1Database,
  calendarId: string,
  plannedFinish: string,
  escalationDaysAfter: number,
): Promise<ServiceResult<string>> {
  // Always add at least 1 working day past planned_finish to guarantee
  // escalation never fires on or before the due date.
  // escalationDaysAfter=0 → 1 working day after (first overdue day)
  // escalationDaysAfter=1 → 2 working days after (1 grace day then escalate)
  const result = await addWorkingDays(db, calendarId, plannedFinish, escalationDaysAfter + 1);
  if (!result.success) {
    return { success: false, error: result.error };
  }

  return { success: true, data: result.data!.end_date };
}


// ─── Communication Recording ──────────────────────────────────────────────────

/**
 * Record a communication event (manual or automatic).
 *
 * This function:
 *   - Creates the activity_communications record
 *   - Creates activity_communication_recipients records for each TO and CC
 *   - For automatic events: checks idempotency first (if already sent → error)
 *   - For manual events: always allowed (no idempotency check)
 *   - Records timeline event via project-timeline-service
 *   - Does NOT send notifications/emails directly (Phase 8.2+ cron integration)
 *
 * @param db - D1 database connection
 * @param companyId - Company isolation scope
 * @param input - Communication details and recipients
 * @returns The created communication record
 */
export async function recordCommunication(
  db: D1Database,
  companyId: string,
  input: SendCommunicationInput,
): Promise<ServiceResult<ActivityCommunication>> {
  try {
    // Validate recipients
    if (!input.recipients || input.recipients.length === 0) {
      return { success: false, error: 'At least one recipient is required.' };
    }

    // Determine idempotency key
    let idempotencyKey: string | null = null;
    if (input.communication_source === 'automatic') {
      if (!input.effective_due_date) {
        return { success: false, error: 'Automatic events require an effective_due_date for idempotency.' };
      }
      idempotencyKey = generateIdempotencyKey(
        input.project_id,
        input.task_id,
        input.communication_type,
        input.effective_due_date,
      );

      // Check idempotency — prevent duplicate automatic events
      const alreadySent = await isAutomaticEventSent(db, idempotencyKey);
      if (alreadySent) {
        return {
          success: false,
          error: `Automatic ${input.communication_type} already sent for this task and due date.`,
        };
      }
    } else if (input.idempotency_key) {
      // Manual communication with explicit idempotency key (request_id based)
      idempotencyKey = input.idempotency_key;
    }

    const communicationId = generateId();
    const now = nowISO();
    const sendInApp = input.send_in_app !== false ? 1 : 0;
    const sendEmail = input.send_email === true ? 1 : 0;

    // Insert the communication record
    await db.prepare(
      `INSERT INTO activity_communications
         (id, company_id, project_id, task_id, communication_type, communication_source,
          subject, message, send_in_app, send_email, delivery_status, idempotency_key,
          effective_due_date, sent_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      communicationId,
      companyId,
      input.project_id,
      input.task_id,
      input.communication_type,
      input.communication_source,
      input.subject,
      input.message,
      sendInApp,
      sendEmail,
      'pending',
      idempotencyKey,
      input.effective_due_date || null,
      input.sent_by,
      now,
    ).run();

    // Insert recipient records
    for (const recipient of input.recipients) {
      const recipientId = generateId();
      const channel = recipient.delivery_channel || (sendEmail ? 'both' : 'in_app');
      const emailStatus = (channel === 'email' || channel === 'both') ? 'queued' : null;

      await db.prepare(
        `INSERT INTO activity_communication_recipients
           (id, communication_id, recipient_user_id, recipient_type, delivery_channel,
            in_app_status, email_status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        recipientId,
        communicationId,
        recipient.user_id,
        recipient.recipient_type,
        channel,
        'pending',
        emailStatus,
        now,
      ).run();
    }

    // Record timeline event
    const eventType = input.communication_type === 'reminder'
      ? 'task_status_changed'
      : input.communication_type === 'escalation'
        ? 'task_status_changed'
        : 'task_status_changed';

    await recordTimelineEvent(db, companyId, {
      project_id: input.project_id,
      task_id: input.task_id,
      event_type: eventType,
      event_title: `${input.communication_source === 'automatic' ? 'Automatic' : 'Manual'} ${input.communication_type} sent`,
      event_description: input.subject,
      event_data: {
        communication_id: communicationId,
        communication_type: input.communication_type,
        communication_source: input.communication_source,
        recipient_count: input.recipients.length,
      },
      performed_by: input.sent_by,
    });

    // Build and return the created record
    const communication: ActivityCommunication = {
      id: communicationId,
      company_id: companyId,
      project_id: input.project_id,
      task_id: input.task_id,
      communication_type: input.communication_type,
      communication_source: input.communication_source,
      subject: input.subject,
      message: input.message,
      send_in_app: sendInApp,
      send_email: sendEmail,
      delivery_status: 'pending',
      idempotency_key: idempotencyKey,
      effective_due_date: input.effective_due_date || null,
      sent_by: input.sent_by,
      created_at: now,
    };

    return { success: true, data: communication };
  } catch (err: any) {
    // Handle unique constraint violation on idempotency_key (race condition guard)
    if (err.message?.includes('UNIQUE constraint failed') || err.message?.includes('idempotency_key')) {
      return { success: false, error: `Duplicate communication detected (idempotency conflict).` };
    }
    return { success: false, error: `Failed to record communication: ${err.message}` };
  }
}


// ─── Communication History ────────────────────────────────────────────────────

/** Options for communication history queries */
export interface CommunicationHistoryOptions {
  limit?: number;
  offset?: number;
  type?: CommunicationType;
}

/**
 * Get communication history for an activity.
 *
 * Returns all communication events for a specific task, ordered by
 * most recent first. Supports pagination.
 *
 * @param db - D1 database connection
 * @param companyId - Company isolation scope
 * @param taskId - Task to retrieve history for
 * @param options - Pagination options
 */
export async function getCommunicationHistory(
  db: D1Database,
  companyId: string,
  taskId: string,
  options?: Pick<CommunicationHistoryOptions, 'limit' | 'offset'>,
): Promise<ServiceResult<{ items: ActivityCommunication[]; total: number }>> {
  try {
    const limit = options?.limit ?? 20;
    const offset = options?.offset ?? 0;

    const countRow = await db.prepare(
      `SELECT COUNT(*) as cnt FROM activity_communications WHERE task_id = ? AND company_id = ?`
    ).bind(taskId, companyId).first<{ cnt: number }>();
    const total = countRow?.cnt ?? 0;

    const rows = await db.prepare(
      `SELECT id, company_id, project_id, task_id, communication_type, communication_source,
              subject, message, send_in_app, send_email, delivery_status,
              idempotency_key, effective_due_date, sent_by, created_at
       FROM activity_communications
       WHERE task_id = ? AND company_id = ?
       ORDER BY created_at DESC
       LIMIT ? OFFSET ?`
    ).bind(taskId, companyId, limit, offset).all<ActivityCommunication>();

    return {
      success: true,
      data: { items: rows.results || [], total },
    };
  } catch (err: any) {
    return { success: false, error: `Failed to get communication history: ${err.message}` };
  }
}

/**
 * Get communication history for a project.
 *
 * Returns all communication events across all tasks in a project,
 * ordered by most recent first. Supports pagination and type filtering.
 *
 * @param db - D1 database connection
 * @param companyId - Company isolation scope
 * @param projectId - Project to retrieve history for
 * @param options - Pagination and filter options
 */
export async function getProjectCommunicationHistory(
  db: D1Database,
  companyId: string,
  projectId: string,
  options?: CommunicationHistoryOptions,
): Promise<ServiceResult<{ items: ActivityCommunication[]; total: number }>> {
  try {
    const limit = options?.limit ?? 20;
    const offset = options?.offset ?? 0;
    const typeFilter = options?.type;

    let countSql = `SELECT COUNT(*) as cnt FROM activity_communications WHERE project_id = ? AND company_id = ?`;
    let querySql = `SELECT id, company_id, project_id, task_id, communication_type, communication_source,
              subject, message, send_in_app, send_email, delivery_status,
              idempotency_key, effective_due_date, sent_by, created_at
       FROM activity_communications
       WHERE project_id = ? AND company_id = ?`;

    const countParams: any[] = [projectId, companyId];
    const queryParams: any[] = [projectId, companyId];

    if (typeFilter) {
      countSql += ` AND communication_type = ?`;
      querySql += ` AND communication_type = ?`;
      countParams.push(typeFilter);
      queryParams.push(typeFilter);
    }

    querySql += ` ORDER BY created_at DESC LIMIT ? OFFSET ?`;
    queryParams.push(limit, offset);

    const countRow = await db.prepare(countSql).bind(...countParams).first<{ cnt: number }>();
    const total = countRow?.cnt ?? 0;

    const rows = await db.prepare(querySql).bind(...queryParams).all<ActivityCommunication>();

    return {
      success: true,
      data: { items: rows.results || [], total },
    };
  } catch (err: any) {
    return { success: false, error: `Failed to get project communication history: ${err.message}` };
  }
}


// ─── Permission Model ─────────────────────────────────────────────────────────

/**
 * Check if a user can perform a communication action.
 *
 * Permission rules:
 *   - Send Reminder: requires projects.edit or projects.approve
 *     (admin, management, business_development, product_development)
 *   - Send Update: requires projects.view
 *     (any activity participant can send updates)
 *   - Escalate: requires projects.edit or projects.approve
 *     (operational project users: admin, management, business_development, product_development)
 *     Manual escalation is an operational action for proactive risk management.
 *     It does NOT require approve-only permission because manual escalation
 *     can occur before an activity is overdue (supplier risk, resource shortage, etc.).
 *     Automatic escalation rules remain controlled by Phase 8.3.
 *
 * @param accessType - User's access type from RBAC
 * @param communicationType - The type of communication being attempted
 * @returns true if the user has permission for this communication type
 */
export function canSendCommunication(
  accessType: AccessType,
  communicationType: CommunicationType,
): boolean {
  switch (communicationType) {
    case 'reminder':
      // Requires edit or approve on projects
      return can(accessType, 'projects', 'edit') || can(accessType, 'projects', 'approve');

    case 'update':
      // Anyone who can view projects can send updates
      return can(accessType, 'projects', 'view');

    case 'escalation':
      // Requires edit or approve on projects (same as reminder)
      // Manual escalation is an operational action — users who can manage the project can escalate
      return can(accessType, 'projects', 'edit') || can(accessType, 'projects', 'approve');

    default:
      return false;
  }
}
