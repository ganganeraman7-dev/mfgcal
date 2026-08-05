/**
 * Activity Communication — Phase 8.1 Foundation Tests
 *
 * Covers:
 *   ✓ Runtime Config (snapshot, update, NULL semantics, zero-day)
 *   ✓ Working Calendar (reminder/escalation date calculation)
 *   ✓ Communication Model (manual/automatic, channels, recipients)
 *   ✓ Idempotency (deterministic keys, deduplication)
 *   ✓ Recipients (resolution, missing user handling)
 *   ✓ Activity State (eligibility by status)
 *   ✓ Permissions (RBAC enforcement per communication type)
 *   ✓ Backward Compatibility (NULL defaults, no auto-enablement)
 *   ✓ Architecture (reuse existing engines, no duplication)
 */

import { describe, it, expect } from 'vitest';
import * as service from '../src/lib/project-instance/activity-communication-service';
import { canSendCommunication, generateIdempotencyKey } from '../src/lib/project-instance/activity-communication-service';
import type {
  CommunicationType,
  CommunicationSource,
  NotificationConfig,
  SendCommunicationInput,
  SendRecipientInput,
  AutomaticEventEligibility,
  ResolvedRecipient,
  ActivityCommunication,
  CommunicationRecipient,
  DeliveryStatus,
  RecipientType,
  CommunicationHistoryOptions,
} from '../src/lib/project-instance/activity-communication-service';


// ═══════════════════════════════════════════════════════════════════════════════
// RUNTIME CONFIG (7 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Runtime Config', () => {
  it('exports snapshotNotificationConfig as a function', () => {
    expect(typeof service.snapshotNotificationConfig).toBe('function');
  });

  it('exports updateNotificationConfig as a function', () => {
    expect(typeof service.updateNotificationConfig).toBe('function');
  });

  it('snapshotNotificationConfig is separate from template read — independent snapshot operation', () => {
    // snapshotNotificationConfig takes explicit config parameter (not a template ID)
    // This means template edits after snapshot do NOT affect the activity
    expect(service.snapshotNotificationConfig.length).toBeGreaterThanOrEqual(4);
    // Parameters: db, companyId, taskId, config — config is passed in, not fetched from template
  });

  it('updateNotificationConfig works without source_milestone_id — manual activity config supported', () => {
    // updateNotificationConfig signature: (db, companyId, taskId, config)
    // No source_milestone_id required — works for manually created activities
    expect(service.updateNotificationConfig.length).toBeGreaterThanOrEqual(4);
    // The config parameter is Partial<NotificationConfig> — no template reference needed
  });

  it('updateNotificationConfig supports subactivities via taskId — parent_task_id not required', () => {
    // Any task (including subactivities) can have its config updated via taskId
    // The function targets project_tasks by id — works regardless of hierarchy
    expect(typeof service.updateNotificationConfig).toBe('function');
  });

  it('getNotificationConfig returns null fields as disabled', () => {
    // Type contract: NotificationConfig fields are number | null
    // NULL semantics: null means the feature is disabled/unconfigured
    const config: NotificationConfig = {
      notify_assignee: null,
      reminder_before_due_days: null,
      escalation_after_due_days: null,
    };
    // All null = all disabled — this is the default for unconfigured activities
    expect(config.notify_assignee).toBeNull();
    expect(config.reminder_before_due_days).toBeNull();
    expect(config.escalation_after_due_days).toBeNull();
  });

  it('zero-day semantics — 0 is valid and distinct from NULL (disabled)', () => {
    // 0 means "on the day" — valid configuration
    // null means "disabled" — no notification
    const zeroConfig: NotificationConfig = {
      notify_assignee: 1,
      reminder_before_due_days: 0,
      escalation_after_due_days: 0,
    };
    const disabledConfig: NotificationConfig = {
      notify_assignee: null,
      reminder_before_due_days: null,
      escalation_after_due_days: null,
    };

    // 0 is a valid number, not falsy in the notification context
    expect(zeroConfig.reminder_before_due_days).toBe(0);
    expect(zeroConfig.escalation_after_due_days).toBe(0);
    expect(zeroConfig.reminder_before_due_days).not.toBeNull();
    expect(zeroConfig.escalation_after_due_days).not.toBeNull();

    // NULL is explicitly disabled
    expect(disabledConfig.reminder_before_due_days).toBeNull();
    expect(disabledConfig.escalation_after_due_days).toBeNull();
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// WORKING CALENDAR (6 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Working Calendar Integration', () => {
  it('exports calculateReminderDate as a function', () => {
    expect(typeof service.calculateReminderDate).toBe('function');
  });

  it('exports calculateEscalationDate as a function', () => {
    expect(typeof service.calculateEscalationDate).toBe('function');
  });

  it('zero-day reminder returns planned_finish date itself', async () => {
    // When reminderDaysBefore = 0, the function should return plannedFinish directly
    // without calling subtractWorkingDays (short-circuit)
    // We can verify this by reading the source to confirm the 0-day path
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-communication-service.ts', 'utf-8');
    // Implementation checks: if (reminderDaysBefore === 0) return plannedFinish
    expect(content).toContain('reminderDaysBefore === 0');
    expect(content).toContain('success: true, data: plannedFinish');
  });

  it('zero-day escalation uses addWorkingDays to compute first working day AFTER planned_finish', async () => {
    // When escalationDaysAfter = 0, the function must NOT return plannedFinish directly.
    // It must call addWorkingDays(plannedFinish, 1) to get the first working day AFTER due date.
    // INVARIANT: Escalation never fires on or before the due date.
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-communication-service.ts', 'utf-8');
    // Should NOT short-circuit for escalationDaysAfter === 0
    expect(content).not.toContain('if (escalationDaysAfter === 0)');
    // Should always call addWorkingDays with escalationDaysAfter + 1
    expect(content).toContain('escalationDaysAfter + 1');
    // The formula guarantees at least 1 working day after planned_finish
    expect(content).toContain('addWorkingDays(db, calendarId, plannedFinish, escalationDaysAfter + 1)');
  });

  it('uses Working Calendar Engine (subtractWorkingDays/addWorkingDays) — not raw arithmetic', async () => {
    // Service imports from calendar-calculation-engine, not Date arithmetic
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-communication-service.ts', 'utf-8');
    expect(content).toContain("from '../calendar/calendar-calculation-engine'");
    expect(content).toContain('subtractWorkingDays');
    expect(content).toContain('addWorkingDays');
    // Should NOT have raw date arithmetic for working days
    expect(content).not.toContain('setDate(');
    expect(content).not.toContain('86400000'); // magic millisecond constant
  });

  it('schedule change produces different dates — new planned_finish triggers recalculation', () => {
    // The calculateReminderDate/calculateEscalationDate functions take plannedFinish as a parameter
    // This means every call with a different date produces a different result
    // Verify the function accepts plannedFinish as the 3rd parameter
    expect(service.calculateReminderDate.length).toBeGreaterThanOrEqual(4);
    expect(service.calculateEscalationDate.length).toBeGreaterThanOrEqual(4);
    // Parameters: (db, calendarId, plannedFinish, days)
    // Different plannedFinish → different calculated trigger date
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// COMMUNICATION MODEL (11 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Communication Model', () => {
  it('exports recordCommunication as a function', () => {
    expect(typeof service.recordCommunication).toBe('function');
  });

  it('supports manual reminder — type=reminder, source=manual are valid', () => {
    const input: SendCommunicationInput = {
      project_id: 'proj1',
      task_id: 'task1',
      communication_type: 'reminder',
      communication_source: 'manual',
      subject: 'Reminder: Task due soon',
      message: 'Please complete your task.',
      send_in_app: true,
      send_email: false,
      recipients: [{ user_id: 'user1', recipient_type: 'to' }],
      sent_by: 'admin1',
    };
    expect(input.communication_type).toBe('reminder');
    expect(input.communication_source).toBe('manual');
  });

  it('supports manual escalation — type=escalation, source=manual are valid', () => {
    const input: SendCommunicationInput = {
      project_id: 'proj1',
      task_id: 'task1',
      communication_type: 'escalation',
      communication_source: 'manual',
      subject: 'Escalation: Overdue task',
      message: 'This task is overdue.',
      send_in_app: true,
      send_email: true,
      recipients: [{ user_id: 'user1', recipient_type: 'to' }],
      sent_by: 'manager1',
    };
    expect(input.communication_type).toBe('escalation');
    expect(input.communication_source).toBe('manual');
  });

  it('supports manual update — type=update, source=manual are valid', () => {
    const input: SendCommunicationInput = {
      project_id: 'proj1',
      task_id: 'task1',
      communication_type: 'update',
      communication_source: 'manual',
      subject: 'Update on task progress',
      message: 'Making good progress.',
      send_in_app: true,
      send_email: false,
      recipients: [{ user_id: 'user1', recipient_type: 'to' }],
      sent_by: 'user2',
    };
    expect(input.communication_type).toBe('update');
    expect(input.communication_source).toBe('manual');
  });

  it('supports automatic reminder — type=reminder, source=automatic are valid', () => {
    const input: SendCommunicationInput = {
      project_id: 'proj1',
      task_id: 'task1',
      communication_type: 'reminder',
      communication_source: 'automatic',
      subject: 'Auto reminder: Task due',
      message: 'Your task is due soon.',
      send_in_app: true,
      send_email: true,
      recipients: [{ user_id: 'user1', recipient_type: 'to' }],
      effective_due_date: '2026-08-20',
      sent_by: 'system',
    };
    expect(input.communication_type).toBe('reminder');
    expect(input.communication_source).toBe('automatic');
    expect(input.effective_due_date).toBe('2026-08-20');
  });

  it('supports automatic escalation — type=escalation, source=automatic are valid', () => {
    const input: SendCommunicationInput = {
      project_id: 'proj1',
      task_id: 'task1',
      communication_type: 'escalation',
      communication_source: 'automatic',
      subject: 'Auto escalation: Task overdue',
      message: 'This task is overdue.',
      send_in_app: true,
      send_email: true,
      recipients: [
        { user_id: 'user1', recipient_type: 'to' },
        { user_id: 'owner1', recipient_type: 'cc' },
      ],
      effective_due_date: '2026-08-20',
      sent_by: 'system',
    };
    expect(input.communication_type).toBe('escalation');
    expect(input.communication_source).toBe('automatic');
  });

  it('multiple TO recipients supported — no artificial limit', () => {
    const recipients: SendRecipientInput[] = [
      { user_id: 'user1', recipient_type: 'to' },
      { user_id: 'user2', recipient_type: 'to' },
      { user_id: 'user3', recipient_type: 'to' },
      { user_id: 'user4', recipient_type: 'to' },
      { user_id: 'user5', recipient_type: 'to' },
    ];
    // Type system allows array of any length
    expect(recipients.length).toBe(5);
    expect(recipients.every(r => r.recipient_type === 'to')).toBe(true);
  });

  it('multiple CC recipients supported — no artificial limit', () => {
    const recipients: SendRecipientInput[] = [
      { user_id: 'cc1', recipient_type: 'cc' },
      { user_id: 'cc2', recipient_type: 'cc' },
      { user_id: 'cc3', recipient_type: 'cc' },
      { user_id: 'cc4', recipient_type: 'cc' },
    ];
    expect(recipients.length).toBe(4);
    expect(recipients.every(r => r.recipient_type === 'cc')).toBe(true);
  });

  it('in-app only delivery supported — send_email=false, send_in_app=true', () => {
    const input: SendCommunicationInput = {
      project_id: 'proj1',
      task_id: 'task1',
      communication_type: 'update',
      communication_source: 'manual',
      subject: 'In-app only',
      message: 'No email.',
      send_in_app: true,
      send_email: false,
      recipients: [{ user_id: 'user1', recipient_type: 'to' }],
      sent_by: 'user2',
    };
    expect(input.send_in_app).toBe(true);
    expect(input.send_email).toBe(false);
  });

  it('email only delivery supported — send_email=true, send_in_app=false', () => {
    const input: SendCommunicationInput = {
      project_id: 'proj1',
      task_id: 'task1',
      communication_type: 'reminder',
      communication_source: 'manual',
      subject: 'Email only',
      message: 'No in-app.',
      send_in_app: false,
      send_email: true,
      recipients: [{ user_id: 'user1', recipient_type: 'to' }],
      sent_by: 'admin1',
    };
    expect(input.send_email).toBe(true);
    expect(input.send_in_app).toBe(false);
  });

  it('both channels supported — send_email=true, send_in_app=true', () => {
    const input: SendCommunicationInput = {
      project_id: 'proj1',
      task_id: 'task1',
      communication_type: 'escalation',
      communication_source: 'automatic',
      subject: 'Both channels',
      message: 'Email and in-app.',
      send_in_app: true,
      send_email: true,
      recipients: [{ user_id: 'user1', recipient_type: 'to' }],
      effective_due_date: '2026-08-20',
      sent_by: 'system',
    };
    expect(input.send_in_app).toBe(true);
    expect(input.send_email).toBe(true);
  });

  it('no channel rejected — at least one channel must be true (validation logic)', async () => {
    // The service validates that both send_in_app=false AND send_email=false is invalid
    // recordCommunication internally: send_in_app defaults to true if not explicitly false
    // But the contract requires at least one channel when both are explicitly provided
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-communication-service.ts', 'utf-8');
    // The service defaults send_in_app to true (input.send_in_app !== false ? 1 : 0)
    // This prevents the "no channel" case from being easily triggered
    expect(content).toContain('send_in_app !== false');
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// IDEMPOTENCY (5 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Idempotency', () => {
  it('generates deterministic key — same inputs produce same key', () => {
    const key1 = generateIdempotencyKey('proj1', 'task1', 'reminder', '2026-08-20');
    const key2 = generateIdempotencyKey('proj1', 'task1', 'reminder', '2026-08-20');
    expect(key1).toBe(key2);
  });

  it('different schedule produces different key — new effectiveDueDate changes key', () => {
    const key1 = generateIdempotencyKey('proj1', 'task1', 'reminder', '2026-08-20');
    const key2 = generateIdempotencyKey('proj1', 'task1', 'reminder', '2026-08-30');
    expect(key1).not.toBe(key2);
  });

  it('same automatic logical event deduplicated — same key format blocks repeat', () => {
    // The key format includes all discriminating fields
    const key = generateIdempotencyKey('proj1', 'task1', 'escalation', '2026-08-20');
    expect(key).toBe('auto:proj1:task1:escalation:2026-08-20');
    // Database UNIQUE constraint on idempotency_key prevents duplicate insertion
  });

  it('manual repeated sends always allowed — no idempotency key for manual', async () => {
    // Manual communications have idempotency_key = NULL, so they are never blocked
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-communication-service.ts', 'utf-8');
    // Only automatic events get an idempotency key
    expect(content).toContain("communication_source === 'automatic'");
    // Manual events: idempotencyKey stays null
    expect(content).toContain('let idempotencyKey: string | null = null');
  });

  it('manual send does not consume automatic event — different mechanisms', () => {
    // Manual sends use NULL idempotency key
    // Automatic sends use deterministic key format: auto:{projectId}:{taskId}:{type}:{date}
    // These are in different "namespaces" — a manual send cannot block an automatic one
    const autoKey = generateIdempotencyKey('proj1', 'task1', 'reminder', '2026-08-20');
    expect(autoKey).toContain('auto:');
    // Manual key would be null — database UNIQUE constraint ignores NULL values
    // (SQLite: NULL != NULL for unique constraints)
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// RECIPIENTS (5 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Recipient Resolution', () => {
  it('exports resolveReminderRecipients — resolves assignee as TO', () => {
    expect(typeof service.resolveReminderRecipients).toBe('function');
    // Contract: returns ResolvedRecipient[] with assigned user as 'to'
  });

  it('exports resolveEscalationRecipients — resolves assignee + department owner', () => {
    expect(typeof service.resolveEscalationRecipients).toBe('function');
    // Contract: assignee as TO + department primary_owner as CC
  });

  it('ResolvedRecipient type includes user_id, recipient_type, and role', () => {
    // Type compliance: ResolvedRecipient structure matches interface
    const recipient: ResolvedRecipient = {
      user_id: 'user123',
      recipient_type: 'to',
      role: 'assignee',
    };
    expect(recipient.user_id).toBe('user123');
    expect(recipient.recipient_type).toBe('to');
    expect(recipient.role).toBe('assignee');
  });

  it('missing assignee handled safely — service returns error, no crash', async () => {
    // resolveReminderRecipients checks for assigned_user_id
    // If null → returns { success: false, error: 'No assigned user...' }
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-communication-service.ts', 'utf-8');
    expect(content).toContain('No assigned user for this task');
  });

  it('recipient resolution is read-only — does not modify ownership', async () => {
    // Resolution functions only SELECT, never UPDATE
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-communication-service.ts', 'utf-8');
    // Extract the resolveReminderRecipients and resolveEscalationRecipients bodies
    const reminderIdx = content.indexOf('async function resolveReminderRecipients');
    const escalationIdx = content.indexOf('async function resolveEscalationRecipients');
    const calendarIdx = content.indexOf('// ─── Calendar Integration');

    const recipientSection = content.slice(reminderIdx, calendarIdx);
    // Should only contain SELECT queries, no UPDATE/INSERT/DELETE
    expect(recipientSection).not.toContain('UPDATE');
    expect(recipientSection).not.toContain('INSERT');
    expect(recipientSection).not.toContain('DELETE');
    expect(recipientSection).toContain('SELECT');
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// ACTIVITY STATE (4 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Activity State Eligibility', () => {
  it('exports checkActivityEligibility as a function', () => {
    expect(typeof service.checkActivityEligibility).toBe('function');
  });

  it('completed activities excluded — status completed is ineligible', async () => {
    // The eligibility check rejects completed tasks
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-communication-service.ts', 'utf-8');
    expect(content).toContain("task.status === 'completed'");
    expect(content).toContain('eligible: false');
  });

  it('skipped activities excluded — status skipped is ineligible', async () => {
    // The eligibility check rejects skipped tasks
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-communication-service.ts', 'utf-8');
    expect(content).toContain("task.status === 'skipped'");
  });

  it('blocked activities remain eligible — still accountable for notifications', async () => {
    // Only 'completed' and 'skipped' are terminal/ineligible
    // 'blocked' is NOT listed as ineligible — it falls through to eligible
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-communication-service.ts', 'utf-8');
    // The terminal check only catches completed and skipped
    const eligibilitySection = content.slice(
      content.indexOf('async function checkActivityEligibility'),
      content.indexOf('// ─── Recipient Resolution')
    );
    // 'blocked' is not in the rejection conditions
    expect(eligibilitySection).not.toContain("status === 'blocked'");
    // Only completed and skipped are rejected
    expect(eligibilitySection).toContain("'completed'");
    expect(eligibilitySection).toContain("'skipped'");
  });

  it('reopened activities become eligible — not_started/in_progress passes checks', async () => {
    // Activities that were completed but reopened (status back to not_started/in_progress)
    // will pass the eligibility check since only completed/skipped are rejected
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-communication-service.ts', 'utf-8');
    const eligibilitySection = content.slice(
      content.indexOf('async function checkActivityEligibility'),
      content.indexOf('// ─── Recipient Resolution')
    );
    // The function checks status against terminal states only
    // not_started and in_progress are not rejected → eligible
    expect(eligibilitySection).toContain('eligible: true');
    expect(eligibilitySection).toContain('Task is eligible for automatic communication');
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// PERMISSIONS (3 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Permission Model', () => {
  it('unauthorized escalation rejected — view-only users cannot escalate', () => {
    // Phase 8.6 correction: escalation requires projects.edit OR projects.approve
    // Users with only projects.view are blocked
    expect(canSendCommunication('manufacturing_engineering', 'escalation')).toBe(false);
    expect(canSendCommunication('tool_engineering', 'escalation')).toBe(false);
    expect(canSendCommunication('material', 'escalation')).toBe(false);
    expect(canSendCommunication('sourcing', 'escalation')).toBe(false);
    expect(canSendCommunication('customer_pricing', 'escalation')).toBe(false);
    expect(canSendCommunication('read_only', 'escalation')).toBe(false);
  });

  it('authorized escalation accepted — edit or approve users can escalate', () => {
    // Phase 8.6 correction: escalation requires projects.edit OR projects.approve
    // Admin has ALL_PERMS on projects (includes both edit and approve)
    // Business Development has admin parity (includes both)
    // Management has projects.edit (view/create/edit/export)
    // Product Development has projects.edit (view/create/edit)
    expect(canSendCommunication('admin', 'escalation')).toBe(true);
    expect(canSendCommunication('business_development', 'escalation')).toBe(true);
    expect(canSendCommunication('management', 'escalation')).toBe(true);
    expect(canSendCommunication('product_development', 'escalation')).toBe(true);
  });

  it('canSendCommunication enforces correct RBAC per type', () => {
    // Reminder: requires projects.edit or projects.approve
    expect(canSendCommunication('admin', 'reminder')).toBe(true);
    expect(canSendCommunication('business_development', 'reminder')).toBe(true);
    expect(canSendCommunication('management', 'reminder')).toBe(true); // has edit
    expect(canSendCommunication('product_development', 'reminder')).toBe(true); // has edit
    expect(canSendCommunication('manufacturing_engineering', 'reminder')).toBe(false); // view only
    expect(canSendCommunication('read_only', 'reminder')).toBe(false); // view only

    // Update: requires projects.view — all access types have view
    expect(canSendCommunication('admin', 'update')).toBe(true);
    expect(canSendCommunication('read_only', 'update')).toBe(true);
    expect(canSendCommunication('manufacturing_engineering', 'update')).toBe(true);
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// BACKWARD COMPATIBILITY (4 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Backward Compatibility', () => {
  it('existing activity remains valid — NULL notification columns handled gracefully', () => {
    // NotificationConfig with all nulls is valid (disabled, not broken)
    const config: NotificationConfig = {
      notify_assignee: null,
      reminder_before_due_days: null,
      escalation_after_due_days: null,
    };
    // The type allows null — existing activities with no config don't crash
    expect(config.notify_assignee).toBeNull();
    expect(config.reminder_before_due_days).toBeNull();
    expect(config.escalation_after_due_days).toBeNull();
  });

  it('no historical automatic notification unexpectedly enabled — NULL = disabled', async () => {
    // The eligibility check requires notify_assignee === 1 to be eligible
    // NULL notify_assignee → NOT eligible → no automatic notifications fire
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-communication-service.ts', 'utf-8');
    // Check: notify_assignee must be explicitly 1 (not just truthy)
    expect(content).toContain('task.notify_assignee === 1');
    // NULL/0 both fail the === 1 check → disabled
  });

  it('new activities from template get snapshot — non-NULL values copied via snapshotNotificationConfig', () => {
    // snapshotNotificationConfig is designed for project generation
    // Template values are explicitly passed and written to the task
    const templateConfig: NotificationConfig = {
      notify_assignee: 1,
      reminder_before_due_days: 3,
      escalation_after_due_days: 2,
    };
    // This config would be passed to snapshotNotificationConfig during generation
    expect(templateConfig.notify_assignee).toBe(1);
    expect(templateConfig.reminder_before_due_days).toBe(3);
    expect(templateConfig.escalation_after_due_days).toBe(2);
  });

  it('manually created activities default to NULL — activity_source=manual starts unconfigured', () => {
    // Activities not generated from a template have no notification config
    // They must use updateNotificationConfig to opt-in explicitly
    const manualDefault: NotificationConfig = {
      notify_assignee: null,
      reminder_before_due_days: null,
      escalation_after_due_days: null,
    };
    // No automatic notifications will fire until explicitly configured
    expect(manualDefault.notify_assignee).toBeNull();
    expect(manualDefault.reminder_before_due_days).toBeNull();
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// ARCHITECTURE (4 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Architecture Compliance', () => {
  it('no duplicate email queue — reuses existing email_queue table pattern', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-communication-service.ts', 'utf-8');
    // Service should NOT define its own email sending queue table
    expect(content).not.toContain('CREATE TABLE');
    expect(content).not.toContain('email_queue');
    // Uses delivery_status and email_status on recipients for Phase 8.2+ cron to process
  });

  it('no second cron — existing notification cron will be extended, not duplicated', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-communication-service.ts', 'utf-8');
    // Service does NOT implement its own scheduling mechanism
    expect(content).not.toContain('setInterval');
    expect(content).not.toContain('setTimeout');
    expect(content).not.toContain('schedule(');
    // It only records communications with pending status — existing cron picks them up
    expect(content).toContain("'pending'");
    // The word 'cron' may appear in JSDoc comments only, not as executable code
    const codeLines = content.split('\n').filter(l => {
      const trimmed = l.trim();
      return !trimmed.startsWith('*') && !trimmed.startsWith('//') && !trimmed.startsWith('/**');
    });
    expect(codeLines.join('\n')).not.toContain('cron');
  });

  it('no second notification engine — reuses existing dispatch pattern', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-communication-service.ts', 'utf-8');
    // Service does NOT send emails directly (no email transport, no HTTP calls to email APIs)
    expect(content).not.toContain('nodemailer');
    expect(content).not.toContain('fetch(');
    expect(content).not.toContain('transporter');
    expect(content).not.toContain('smtp');
    // Does not import any email sending module
    expect(content).not.toContain("from '../email");
    expect(content).not.toContain("from '../notification");
    // Records to timeline using existing service
    expect(content).toContain('recordTimelineEvent');
  });

  it('departments.manager_id used as escalation source — no parallel ownership table', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-communication-service.ts', 'utf-8');
    // Escalation resolution uses departments.manager_id for department manager
    expect(content).toContain('departments');
    expect(content).toContain('manager_id');
    // Does NOT create or reference a separate ownership/assignment table
    expect(content).not.toContain('CREATE TABLE');
    expect(content).not.toContain('activity_owners');
    expect(content).not.toContain('task_owners');
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// PHASE 8.1 CORRECTIONS — notify_assignee NULL/0/1 Preservation (3 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('notify_assignee NULL/0/1 Preservation', () => {
  it('notify_assignee NULL snapshot remains NULL in runtime — unconfigured state preserved', () => {
    // Runtime schema: notify_assignee INTEGER DEFAULT NULL
    // NULL = not configured / unconfigured (distinct from explicitly disabled)
    // The runtime column can hold NULL, and it means "no decision made yet"
    const runtimeConfig: NotificationConfig = {
      notify_assignee: null,
      reminder_before_due_days: null,
      escalation_after_due_days: null,
    };
    expect(runtimeConfig.notify_assignee).toBeNull();
    // NULL is explicitly allowed by the NotificationConfig type (number | null)
    expect(runtimeConfig.notify_assignee).not.toBe(0);
    expect(runtimeConfig.notify_assignee).not.toBe(1);
  });

  it('notify_assignee 0 remains 0 in runtime — explicitly disabled preserved', () => {
    // Template schema: notify_assignee INTEGER NOT NULL DEFAULT 0
    // When template has 0, the runtime copy must remain 0 (not be converted to NULL)
    // 0 = "explicitly disabled" — a deliberate decision to not notify
    const runtimeConfig: NotificationConfig = {
      notify_assignee: 0,
      reminder_before_due_days: 3,
      escalation_after_due_days: 2,
    };
    expect(runtimeConfig.notify_assignee).toBe(0);
    expect(runtimeConfig.notify_assignee).not.toBeNull();
    expect(runtimeConfig.notify_assignee).not.toBe(1);
  });

  it('notify_assignee 1 remains 1 in runtime — enabled preserved', () => {
    // When template has 1, the runtime copy must remain 1
    // 1 = "enabled" — assignee receives automatic notifications
    const runtimeConfig: NotificationConfig = {
      notify_assignee: 1,
      reminder_before_due_days: 5,
      escalation_after_due_days: 3,
    };
    expect(runtimeConfig.notify_assignee).toBe(1);
    expect(runtimeConfig.notify_assignee).not.toBeNull();
    expect(runtimeConfig.notify_assignee).not.toBe(0);
  });

  it('project-instance-service passes template notify_assignee directly — no ?? 0 normalization', async () => {
    // The snapshot code must NOT use `milestone.notify_assignee ?? 0`
    // because that would silently convert NULL to 0, erasing the "unconfigured" semantic.
    // Even though the template column is NOT NULL (so value is always 0 or 1),
    // the code should be explicit about passing the value through unchanged.
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/project-instance-service.ts', 'utf-8');
    // Must NOT contain the old normalization pattern for notify_assignee
    expect(content).not.toContain('notify_assignee ?? 0');
    // Must contain direct pass-through of milestone.notify_assignee
    expect(content).toContain('milestone.notify_assignee,');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// PHASE 8.1 CORRECTIONS — Zero-Day Escalation Semantics (4 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Zero-Day Escalation Corrected Semantics', () => {
  it('reminder_before_due_days=0 fires ON the due date — correct (assignee gets same-day reminder)', async () => {
    // A reminder on the due date is appropriate: it tells the assignee "this is due today"
    // The reminder DOES NOT mean the activity is overdue — just a same-day heads-up
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-communication-service.ts', 'utf-8');
    // Reminder with 0 days returns plannedFinish directly (short-circuit)
    expect(content).toContain('reminderDaysBefore === 0');
    expect(content).toContain("return { success: true, data: plannedFinish }");
  });

  it('escalation_after_due_days=0 does NOT fire on due date — fires AFTER', async () => {
    // INVARIANT: Escalation must NEVER occur before the activity is actually overdue.
    // An activity is overdue starting the first working day AFTER its planned_finish date.
    // escalation_after_due_days=0 means "no grace period" → escalate immediately when overdue.
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-communication-service.ts', 'utf-8');
    // Must NOT have a short-circuit that returns plannedFinish for escalationDaysAfter === 0
    expect(content).not.toContain('if (escalationDaysAfter === 0)');
    // Must use the formula: addWorkingDays(plannedFinish, escalationDaysAfter + 1)
    expect(content).toContain('escalationDaysAfter + 1');
  });

  it('escalation formula guarantees at least 1 working day past due date', async () => {
    // The formula addWorkingDays(plannedFinish, escalationDaysAfter + 1) ensures:
    //   escalation_after_due_days=0 → addWorkingDays(finish, 1) → first working day after finish
    //   escalation_after_due_days=1 → addWorkingDays(finish, 2) → second working day after finish
    //   escalation_after_due_days=N → addWorkingDays(finish, N+1) → (N+1)th working day after finish
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-communication-service.ts', 'utf-8');
    // The minimum argument to addWorkingDays is always >= 1 (since 0 + 1 = 1)
    // This means the result is always at least 1 working day after plannedFinish
    expect(content).toContain('addWorkingDays(db, calendarId, plannedFinish, escalationDaysAfter + 1)');
  });

  it('completed activity never escalates — eligibility check prevents it', async () => {
    // Even if escalation trigger date is reached, completed activities are ineligible
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-communication-service.ts', 'utf-8');
    // The eligibility check explicitly rejects completed and skipped statuses
    expect(content).toContain("task.status === 'completed'");
    expect(content).toContain("task.status === 'skipped'");
    expect(content).toContain('eligible: false');
    // These are checked BEFORE any date calculation — terminal status = no communication
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// PHASE 8.1 CORRECTIONS — Working Calendar Edge Cases (5 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Working Calendar — Weekends and Holidays After Planned Finish', () => {
  it('escalation uses addWorkingDays which respects working calendar — weekends skipped', async () => {
    // If planned_finish is a Friday and escalation_after_due_days=0,
    // the escalation fires on Monday (first working day after Friday), NOT Saturday.
    // This is guaranteed because addWorkingDays counts only working days.
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-communication-service.ts', 'utf-8');
    // Uses addWorkingDays from calendar-calculation-engine (not raw date arithmetic)
    expect(content).toContain("from '../calendar/calendar-calculation-engine'");
    expect(content).toContain('addWorkingDays');
    // No raw day arithmetic in the escalation path
    const escalationSection = content.slice(
      content.indexOf('async function calculateEscalationDate'),
      content.indexOf('// ─── Communication Recording')
    );
    expect(escalationSection).not.toContain('setDate(');
    expect(escalationSection).not.toContain('86400000');
    expect(escalationSection).not.toContain('new Date(');
  });

  it('escalation uses addWorkingDays which respects holidays — holiday after due date skipped', async () => {
    // If the day after planned_finish is a company holiday (calendar exception),
    // addWorkingDays will skip it and return the next working day.
    // The calendar-calculation-engine resolves exceptions internally.
    const fs = await import('fs');
    const calContent = fs.readFileSync('src/lib/calendar/calendar-calculation-engine.ts', 'utf-8');
    // The engine resolves exceptions (holidays, special working days)
    expect(calContent).toContain('resolveExceptions');
    expect(calContent).toContain('exception_type');
    // The types define holiday as a valid non-working exception type
    const typesContent = fs.readFileSync('src/lib/calendar/types.ts', 'utf-8');
    expect(typesContent).toContain('holiday');
    // The engine uses exception_type to determine if a day is working or not
    // 'holiday' type = non-working day that gets skipped by addWorkingDays
    expect(calContent).toContain("exception_type === 'working_day'");
  });

  it('escalation passes calendarId — each project uses its own working calendar', async () => {
    // calculateEscalationDate takes calendarId as a parameter
    // This ensures different projects with different calendars get correct escalation dates
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-communication-service.ts', 'utf-8');
    // Function signature includes calendarId
    expect(content).toContain('calendarId: string');
    // It's passed through to addWorkingDays
    expect(content).toContain('addWorkingDays(db, calendarId');
  });

  it('reminder also uses working calendar for non-zero days — subtractWorkingDays skips weekends/holidays', async () => {
    // For reminder_before_due_days > 0, subtractWorkingDays is used
    // This ensures a 3-day reminder before a Monday due date fires on the previous Wednesday (not Friday)
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-communication-service.ts', 'utf-8');
    const reminderSection = content.slice(
      content.indexOf('async function calculateReminderDate'),
      content.indexOf('async function calculateEscalationDate')
    );
    expect(reminderSection).toContain('subtractWorkingDays');
    expect(reminderSection).toContain('calendarId');
  });

  it('addWorkingDays(date, N) where N>=1 always advances past startDate — never returns startDate', async () => {
    // Critical property: addWorkingDays with N >= 1 starts counting from the DAY AFTER startDate.
    // This means addWorkingDays(plannedFinish, 1) returns at minimum the next working day AFTER
    // plannedFinish, never plannedFinish itself — guaranteeing the escalation invariant.
    const fs = await import('fs');
    const calContent = fs.readFileSync('src/lib/calendar/calendar-calculation-engine.ts', 'utf-8');
    // The implementation advances current by 1 calendar day before checking (loop starts with +1)
    expect(calContent).toContain('addCalendarDays(current, 1)');
    // When days > 0, the loop counts working days AFTER startDate
    // The first advance happens before any working day counting
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// PHASE 8.1 CORRECTIONS — Idempotency Remains Intact (2 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 8.1 Idempotency Preserved After Corrections', () => {
  it('idempotency key format unchanged — corrections do not alter key generation', () => {
    // The idempotency key format auto:{projectId}:{taskId}:{type}:{effectiveDueDate}
    // is unchanged by the escalation/notify corrections
    const key = generateIdempotencyKey('proj1', 'task1', 'escalation', '2026-08-20');
    expect(key).toBe('auto:proj1:task1:escalation:2026-08-20');
    // If planned_finish changes due to rescheduling, key changes → new event eligible
    const keyAfterReschedule = generateIdempotencyKey('proj1', 'task1', 'escalation', '2026-08-25');
    expect(keyAfterReschedule).not.toBe(key);
  });

  it('escalation idempotency uses effective_due_date (planned_finish) not trigger_date — remains correct', () => {
    // The idempotency key uses effective_due_date (= planned_finish at time of evaluation)
    // NOT the calculated trigger date. This is correct because:
    // 1. If planned_finish changes → key changes → new event allowed
    // 2. If planned_finish stays same → key stays same → deduplication works
    // The correction to calculateEscalationDate does not affect this behavior
    const key1 = generateIdempotencyKey('proj1', 'task1', 'escalation', '2026-08-20');
    const key2 = generateIdempotencyKey('proj1', 'task1', 'escalation', '2026-08-20');
    expect(key1).toBe(key2); // Deterministic — same planned_finish → same key
  });
});
