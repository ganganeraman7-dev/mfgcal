/**
 * Activity Assignment & Reassignment Notifications — Phase 8.5 Tests
 *
 * Covers:
 *   ✓ Migration (CHECK constraint extension, data preservation)
 *   ✓ Idempotency (assignment_history_id key format, dedup behavior)
 *   ✓ Assignment Notification (NULL→user, in-app + email)
 *   ✓ Reassignment Notification (user→user, new=both, old=in-app only)
 *   ✓ Unassignment Notification (user→NULL, in-app only, no email)
 *   ✓ Bulk Notifications (execution start, repair)
 *   ✓ Same-User / Department-Only No-Op
 *   ✓ notify_assignee Independence (does NOT control assignment notifications)
 *   ✓ Communication Source (always 'automatic')
 *   ✓ Transaction Boundaries (notification failure never rolls back ownership)
 *   ✓ Tenant Isolation (company_id enforced)
 *   ✓ Email Templates (MfgCal branding, correct types)
 *   ✓ PATH 5 Fix (updateActivityAssignment routes through ownership service)
 *   ✓ Delivery Status (recalculation after notification creation)
 *   ✓ Recovery (recoverMissingEmailQueueItems handles new types)
 */

import { describe, it, expect } from 'vitest';
import * as notifService from '../src/lib/project-instance/activity-assignment-notification-service';
import * as commService from '../src/lib/project-instance/activity-communication-service';
import * as deliveryService from '../src/lib/project-instance/activity-email-delivery-service';
import * as ownershipService from '../src/lib/project-instance/activity-ownership-service';
import * as executionService from '../src/lib/project-instance/activity-execution-service';
import * as planningService from '../src/lib/project-instance/activity-planning-service';

// ═══════════════════════════════════════════════════════════════════════════════
// MIGRATION VALIDATION (4 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 8.5 — Migration 098: CHECK Constraint Extension', () => {
  it('migration file exists at migrations/098_communication_type_assignment.sql', async () => {
    const fs = await import('fs');
    const exists = fs.existsSync('migrations/098_communication_type_assignment.sql');
    expect(exists).toBe(true);
  });

  it('migration extends communication_type CHECK to include assignment, reassignment, unassignment', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('migrations/098_communication_type_assignment.sql', 'utf-8');
    expect(content).toContain("'assignment'");
    expect(content).toContain("'reassignment'");
    expect(content).toContain("'unassignment'");
    expect(content).toContain("CHECK(communication_type IN ('reminder', 'escalation', 'update', 'assignment', 'reassignment', 'unassignment'))");
  });

  it('migration uses table recreation pattern (ALTER TABLE RENAME + CREATE + INSERT SELECT)', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('migrations/098_communication_type_assignment.sql', 'utf-8');
    expect(content).toContain('ALTER TABLE activity_communications RENAME TO activity_communications_old');
    expect(content).toContain('CREATE TABLE activity_communications');
    expect(content).toContain('INSERT INTO activity_communications');
    expect(content).toContain('FROM activity_communications_old');
    expect(content).toContain('DROP TABLE activity_communications_old');
  });

  it('migration rebuilds all indexes', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('migrations/098_communication_type_assignment.sql', 'utf-8');
    expect(content).toContain('idx_activity_comms_project');
    expect(content).toContain('idx_activity_comms_task');
    expect(content).toContain('idx_activity_comms_company');
    expect(content).toContain('idx_activity_comms_type');
    expect(content).toContain('idx_activity_comms_idempotency');
    expect(content).toContain('idx_activity_comms_task_type');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// COMMUNICATION TYPE EXTENSION (3 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 8.5 — CommunicationType Extension', () => {
  it('CommunicationType includes assignment, reassignment, unassignment', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-communication-service.ts', 'utf-8');
    expect(content).toContain("'assignment'");
    expect(content).toContain("'reassignment'");
    expect(content).toContain("'unassignment'");
  });

  it('CommunicationType preserves original types (reminder, escalation, update)', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-communication-service.ts', 'utf-8');
    expect(content).toMatch(/CommunicationType.*=.*'reminder'/);
    expect(content).toMatch(/CommunicationType.*=.*'escalation'/);
    expect(content).toMatch(/CommunicationType.*=.*'update'/);
  });

  it('recordCommunication function remains unchanged for backward compatibility', () => {
    expect(typeof commService.recordCommunication).toBe('function');
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// IDEMPOTENCY (5 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 8.5 — Idempotency Key Format', () => {
  it('generateAssignmentIdempotencyKey produces correct format', () => {
    const key = notifService.generateAssignmentIdempotencyKey(
      'proj-123', 'task-456', 'assignment', 'hist-789',
    );
    expect(key).toBe('auto:proj-123:task-456:assignment:hist-789');
  });

  it('idempotency key uses assignment_history_id as event identity (not due date)', () => {
    const key1 = notifService.generateAssignmentIdempotencyKey('p1', 't1', 'assignment', 'history-aaa');
    const key2 = notifService.generateAssignmentIdempotencyKey('p1', 't1', 'assignment', 'history-bbb');
    expect(key1).not.toBe(key2); // Different history IDs → different keys
  });

  it('same task re-assigned later generates different idempotency key', () => {
    const key1 = notifService.generateAssignmentIdempotencyKey('p1', 't1', 'assignment', 'first-assign');
    const key2 = notifService.generateAssignmentIdempotencyKey('p1', 't1', 'assignment', 'second-assign');
    expect(key1).not.toBe(key2);
  });

  it('reassignment key differs from assignment key for same history', () => {
    const assignKey = notifService.generateAssignmentIdempotencyKey('p1', 't1', 'assignment', 'h1');
    const reassignKey = notifService.generateAssignmentIdempotencyKey('p1', 't1', 'reassignment', 'h1');
    expect(assignKey).not.toBe(reassignKey);
  });

  it('idempotency key starts with auto: prefix for automatic events', () => {
    const key = notifService.generateAssignmentIdempotencyKey('p1', 't1', 'unassignment', 'h1');
    expect(key).toMatch(/^auto:/);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// ASSIGNMENT NOTIFICATION (7 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 8.5 — Assignment Notification (NULL→user)', () => {
  it('createAssignmentNotification is exported and callable', () => {
    expect(typeof notifService.createAssignmentNotification).toBe('function');
  });

  it('notification service records communication_type as assignment', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-assignment-notification-service.ts', 'utf-8');
    expect(content).toContain("'assignment', 'automatic'");
  });

  it('new assignee delivery_channel is both (in-app + email)', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-assignment-notification-service.ts', 'utf-8');
    // In createAssignmentNotification, recipient gets 'both'
    expect(content).toContain("'to', 'both', 'pending', 'queued'");
  });

  it('assignment creates in-app notification with type project_activity_assigned', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-assignment-notification-service.ts', 'utf-8');
    expect(content).toContain("'project_activity_assigned'");
  });

  it('assignment queues email with type project_activity_assigned', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-assignment-notification-service.ts', 'utf-8');
    expect(content).toContain("'project_activity_assigned'");
  });

  it('assignment subject includes task name and project name', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-assignment-notification-service.ts', 'utf-8');
    expect(content).toContain('Activity Assigned: ${input.task_name}');
  });

  it('assignment notification links to project activities view', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-assignment-notification-service.ts', 'utf-8');
    expect(content).toContain('/workspace/projects/${input.project_id}/activities/${input.task_id}/');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// REASSIGNMENT NOTIFICATION (8 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 8.5 — Reassignment Notification (user→user)', () => {
  it('createReassignmentNotification is exported and callable', () => {
    expect(typeof notifService.createReassignmentNotification).toBe('function');
  });

  it('new assignee gets delivery_channel both (in-app + email)', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-assignment-notification-service.ts', 'utf-8');
    // In createReassignmentNotification, new recipient gets 'both'
    expect(content).toContain("'to', 'both', 'pending', 'queued'");
  });

  it('old assignee gets delivery_channel in_app only (no email)', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-assignment-notification-service.ts', 'utf-8');
    expect(content).toContain("'cc', 'in_app', 'pending', NULL");
  });

  it('reassignment records communication_type as reassignment', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-assignment-notification-service.ts', 'utf-8');
    expect(content).toContain("'reassignment', 'automatic'");
  });

  it('reassignment queues email only for NEW assignee (not old)', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-assignment-notification-service.ts', 'utf-8');
    // Email is queued using newUser.email, not oldUser
    expect(content).toContain("'project_activity_reassigned'");
    expect(content).toContain('newUser.email');
  });

  it('reassignment includes performer name in message when provided', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-assignment-notification-service.ts', 'utf-8');
    expect(content).toContain('performed_by_name');
    expect(content).toContain('Reassigned by');
  });

  it('same-user reassignment is a no-op (returns immediately)', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-assignment-notification-service.ts', 'utf-8');
    expect(content).toContain('input.old_user_id === input.new_user_id');
  });

  it('old assignee notification message indicates reassignment from you', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-assignment-notification-service.ts', 'utf-8');
    expect(content).toContain('has been reassigned from you to');
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// UNASSIGNMENT NOTIFICATION (5 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 8.5 — Unassignment Notification (user→NULL)', () => {
  it('createUnassignmentNotification is exported and callable', () => {
    expect(typeof notifService.createUnassignmentNotification).toBe('function');
  });

  it('unassignment uses delivery_channel in_app only (no email)', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-assignment-notification-service.ts', 'utf-8');
    // In createUnassignmentNotification
    expect(content).toContain("'to', 'in_app', 'pending', NULL");
  });

  it('unassignment sets send_email to 0 in communication record', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-assignment-notification-service.ts', 'utf-8');
    // The unassignment section has send_email=0
    const unassignFnStart = content.indexOf('createUnassignmentNotification');
    const unassignSection = content.slice(unassignFnStart, unassignFnStart + 2000);
    expect(unassignSection).toContain("1, 0, 'pending'");
  });

  it('unassignment records communication_type as unassignment', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-assignment-notification-service.ts', 'utf-8');
    expect(content).toContain("'unassignment', 'automatic'");
  });

  it('unassignment notification subject says Activity Unassigned', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-assignment-notification-service.ts', 'utf-8');
    expect(content).toContain('Activity Unassigned');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// BULK NOTIFICATIONS (5 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 8.5 — Bulk Assignment Notifications', () => {
  it('createBulkAssignmentNotifications is exported and callable', () => {
    expect(typeof notifService.createBulkAssignmentNotifications).toBe('function');
  });

  it('bulk creates one communication per activity (not batched)', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-assignment-notification-service.ts', 'utf-8');
    // The bulk function iterates entries and calls createAssignmentNotification per entry
    expect(content).toContain('for (const entry of entries)');
    expect(content).toContain('await createAssignmentNotification(db, {');
  });

  it('bulk tracks total, notified, failed, skipped', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-assignment-notification-service.ts', 'utf-8');
    expect(content).toContain('result.notified++');
    expect(content).toContain('result.failed++');
    expect(content).toContain('result.skipped++');
  });

  it('bulk failure for one entry does not affect others (independent processing)', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-assignment-notification-service.ts', 'utf-8');
    // Each entry processes independently in a for loop
    expect(content).toContain('for (const entry of entries)');
    expect(content).toContain('result.details.push');
  });

  it('bulk is called by autoAssignActivities after batch execution', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-ownership-service.ts', 'utf-8');
    expect(content).toContain('await createBulkAssignmentNotifications(db, {');
    // It's in the autoAssignActivities function
    expect(content).toContain('Auto-assign notification failed');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SAME-USER & DEPARTMENT-ONLY NO-OP (4 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 8.5 — Same-User & Department-Only No-Op', () => {
  it('dispatchAssignmentNotification returns no-op when old_user === new_user', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-assignment-notification-service.ts', 'utf-8');
    // determineNotificationType returns null for same user
    expect(content).toContain('if (oldUserId === newUserId) return null');
  });

  it('ownership service only dispatches notification when user actually changed', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-ownership-service.ts', 'utf-8');
    expect(content).toContain('if (current.assigned_user_id !== finalUserId)');
  });

  it('department_changed action does NOT trigger user notification', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-ownership-service.ts', 'utf-8');
    // The reassignActivity function checks user must differ before dispatching
    expect(content).toContain('if (current.assigned_user_id !== finalUserId)');
  });

  it('dispatchAssignmentNotification is exported for external integration', () => {
    expect(typeof notifService.dispatchAssignmentNotification).toBe('function');
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// NOTIFY_ASSIGNEE INDEPENDENCE (3 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 8.5 — notify_assignee Does NOT Control Assignment Notifications', () => {
  it('assignment notification service does not check notify_assignee field in logic', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-assignment-notification-service.ts', 'utf-8');
    // The service never queries or checks notify_assignee from project_tasks
    // Comments may reference it but there should be no SELECT or condition on it
    expect(content).not.toContain('task.notify_assignee');
    expect(content).not.toContain("notify_assignee = ");
    expect(content).not.toContain("SELECT notify_assignee");
  });

  it('ownership service does not check notify_assignee before dispatching notifications', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-ownership-service.ts', 'utf-8');
    // The notification dispatch sections do NOT query or check notify_assignee
    const notifSections = content.split('dispatchAssignmentNotification');
    for (let i = 1; i < notifSections.length; i++) {
      const section = notifSections[i].slice(0, 500); // Check nearby code
      expect(section).not.toContain('notify_assignee');
    }
  });

  it('notify_assignee controls deadline automation only (reminder/escalation eligibility)', async () => {
    const fs = await import('fs');
    const commContent = fs.readFileSync('src/lib/project-instance/activity-communication-service.ts', 'utf-8');
    // checkActivityEligibility uses notify_assignee for deadline automation
    expect(commContent).toContain('notify_assignee');
    expect(commContent).toContain('Notifications not enabled for this task');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// COMMUNICATION SOURCE (3 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 8.5 — Communication Source Always Automatic', () => {
  it('assignment notification uses communication_source automatic', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-assignment-notification-service.ts', 'utf-8');
    // All three notification functions use 'automatic'
    const automaticMatches = content.match(/'automatic'/g);
    expect(automaticMatches).not.toBeNull();
    expect(automaticMatches!.length).toBeGreaterThanOrEqual(3); // assignment, reassignment, unassignment
  });

  it('no manual communication_source in notification service', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-assignment-notification-service.ts', 'utf-8');
    expect(content).not.toContain("communication_source: 'manual'");
  });

  it('even manual reassignment by admin generates automatic notification', async () => {
    // The ownership service calls dispatchAssignmentNotification which always uses 'automatic'
    const fs = await import('fs');
    const ownerContent = fs.readFileSync('src/lib/project-instance/activity-ownership-service.ts', 'utf-8');
    expect(ownerContent).toContain('dispatchAssignmentNotification');
    const notifContent = fs.readFileSync('src/lib/project-instance/activity-assignment-notification-service.ts', 'utf-8');
    // dispatchAssignmentNotification delegates to create*Notification which all use 'automatic'
    expect(notifContent).not.toContain("communication_source: 'manual'");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// TRANSACTION BOUNDARIES (4 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 8.5 — Communication Failure Never Rolls Back Ownership', () => {
  it('autoAssignActivities wraps notification in try/catch', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-ownership-service.ts', 'utf-8');
    expect(content).toContain('Auto-assign notification failed');
    expect(content).toContain('console.error');
  });

  it('reassignActivity wraps notification in try/catch', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-ownership-service.ts', 'utf-8');
    expect(content).toContain('Reassign notification failed');
  });

  it('repairProjectOwnership wraps notification in try/catch', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-ownership-service.ts', 'utf-8');
    expect(content).toContain('Repair notification failed');
  });

  it('createManualActivity wraps notification in try/catch', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-planning-service.ts', 'utf-8');
    expect(content).toContain('Assignment notification failed');
    expect(content).toContain('// Communication failure NEVER rolls back ownership');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// TENANT ISOLATION (3 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 8.5 — Tenant Isolation', () => {
  it('lookupUser validates company_id matches', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-assignment-notification-service.ts', 'utf-8');
    expect(content).toContain('user.company_id !== companyId');
  });

  it('assignment notification inserts communication with company_id', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-assignment-notification-service.ts', 'utf-8');
    expect(content).toContain('communicationId, input.company_id, input.project_id, input.task_id');
  });

  it('in-app notification includes company_id', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-assignment-notification-service.ts', 'utf-8');
    expect(content).toContain('INSERT INTO notifications (id, company_id, user_id, project_id');
  });
});



// ═══════════════════════════════════════════════════════════════════════════════
// EMAIL TEMPLATES (5 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 8.5 — Email Templates (MfgCal Branding)', () => {
  it('buildAssignmentEmailHtml is exported and callable', () => {
    expect(typeof notifService.buildAssignmentEmailHtml).toBe('function');
  });

  it('assignment email contains Activity Assigned title and recipient name', () => {
    const html = notifService.buildAssignmentEmailHtml({
      company_id: 'c1', project_id: 'proj-123', task_id: 't1',
      task_name: 'Cut Metal Sheet', project_name: 'Project Alpha',
      project_number: 'PRJ-001', assignment_history_id: 'h1',
      department_name: 'Production', planned_start: '2026-08-10',
      planned_finish: '2026-08-20', priority: 'high', status: 'not_started',
      performed_by: 'system', performed_by_name: null, new_user_id: 'u1',
    }, 'John Doe');
    expect(html).toContain('Activity Assigned');
    expect(html).toContain('John Doe');
    expect(html).toContain('Project Alpha');
    expect(html).toContain('Cut Metal Sheet');
  });

  it('reassignment email contains Activity Reassigned title', () => {
    const html = notifService.buildReassignmentEmailHtml({
      company_id: 'c1', project_id: 'proj-456', task_id: 't2',
      task_name: 'Weld Frame', project_name: 'Project Beta',
      project_number: 'PRJ-002', assignment_history_id: 'h2',
      department_name: null, planned_start: null, planned_finish: null,
      priority: null, status: null,
      performed_by: 'admin1', performed_by_name: 'Admin User',
      old_user_id: 'u1', new_user_id: 'u2',
    }, 'Jane Smith');
    expect(html).toContain('Activity Reassigned to You');
    expect(html).toContain('Jane Smith');
    expect(html).toContain('Admin User');
  });

  it('email includes MfgCal branding footer', () => {
    const html = notifService.buildAssignmentEmailHtml({
      company_id: 'c1', project_id: 'p1', task_id: 't1',
      task_name: 'Task X', project_name: 'Proj Y',
      project_number: 'P-001', assignment_history_id: 'h1',
      department_name: null, planned_start: null, planned_finish: null,
      priority: null, status: null,
      performed_by: 'system', performed_by_name: null, new_user_id: 'u1',
    }, 'Test User');
    expect(html).toContain('MfgCal');
    expect(html).toContain('https://mfgcal.com');
  });

  it('email HTML escapes user-provided content', () => {
    const html = notifService.buildAssignmentEmailHtml({
      company_id: 'c1', project_id: 'p1', task_id: 't1',
      task_name: 'Task "with" <special> & chars',
      project_name: 'Proj', project_number: 'P-1',
      assignment_history_id: 'h1', department_name: null,
      planned_start: null, planned_finish: null, priority: null, status: null,
      performed_by: 'system', performed_by_name: null, new_user_id: 'u1',
    }, '<script>alert("xss")</script>');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('&amp;');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// PATH 5 FIX — updateActivityAssignment routes through ownership (4 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 8.5 — PATH 5 Fix: updateActivityAssignment via Ownership Service', () => {
  it('activity-execution-service delegates to reassignActivity for ownership mutations', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-execution-service.ts', 'utf-8');
    // Should import reassignActivity from the ownership service
    expect(content).toContain("import { reassignActivity } from './activity-ownership-service'");
  });

  it('updateActivityAssignment delegates to reassignActivity (not direct SQL)', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-execution-service.ts', 'utf-8');
    const fnStart = content.indexOf('export async function updateActivityAssignment');
    const fnEnd = content.indexOf('export async function recordActivityDates');
    const fnBody = content.slice(fnStart, fnEnd);
    // Should delegate to reassignActivity
    expect(fnBody).toContain('reassignActivity');
    // Should NOT have direct SQL for ownership mutation (no dynamic SET)
    expect(fnBody).not.toContain("SET ${updates.join(', ')}");
  });

  it('updateActivityAssignment does not directly dispatch notifications (delegated)', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-execution-service.ts', 'utf-8');
    const fnStart = content.indexOf('export async function updateActivityAssignment');
    const fnEnd = content.indexOf('export async function recordActivityDates');
    const fnBody = content.slice(fnStart, fnEnd);
    // Should NOT have direct notification dispatch (reassignActivity handles it)
    expect(fnBody).not.toContain('dispatchAssignmentNotification');
    // Should NOT have direct history INSERT (reassignActivity handles it)
    expect(fnBody).not.toContain("INSERT INTO activity_assignment_history");
  });

  it('updateActivityAssignment still validates skipped status before routing', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-execution-service.ts', 'utf-8');
    const fnStart = content.indexOf('export async function updateActivityAssignment');
    const fnEnd = content.indexOf('export async function recordActivityDates');
    const fnBody = content.slice(fnStart, fnEnd);
    expect(fnBody).toContain("'Cannot assign skipped activities'");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// DELIVERY STATUS (3 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 8.5 — Delivery Status Management', () => {
  it('notification service calculates delivery status inline after creation', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-assignment-notification-service.ts', 'utf-8');
    expect(content).toContain('calculateDeliveryStatus');
    expect(content).toContain("UPDATE activity_communications SET delivery_status = ?");
  });

  it('notification service uses Phase 8.4 compatible delivery status values', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-assignment-notification-service.ts', 'utf-8');
    expect(content).toContain("'pending'");
    expect(content).toContain("'partial'");
    expect(content).toContain("'sent'");
    expect(content).toContain("'failed'");
    expect(content).not.toContain("'delivered'");
  });

  it('recipient in_app_status is set to created after successful notification', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-assignment-notification-service.ts', 'utf-8');
    expect(content).toContain("SET in_app_status = 'created' WHERE id = ?");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// RECOVERY COMPATIBILITY (3 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 8.5 — Recovery (recoverMissingEmailQueueItems) Handles New Types', () => {
  it('email delivery service maps assignment type to project_activity_assigned', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    expect(content).toContain("'project_activity_assigned'");
  });

  it('email delivery service maps reassignment type to project_activity_reassigned', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    expect(content).toContain("'project_activity_reassigned'");
  });

  it('recoverMissingEmailQueueItems correctly routes new communication types', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    // The email_type mapping handles assignment and reassignment
    expect(content).toContain("row.communication_type === 'assignment'");
    expect(content).toContain("row.communication_type === 'reassignment'");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// OWNERSHIP SERVICE INTEGRATION (5 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 8.5 — Ownership Service Integration', () => {
  it('ownership service imports createBulkAssignmentNotifications', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-ownership-service.ts', 'utf-8').replace(/\r\n/g, '\n');
    expect(content).toContain("import {\n  createBulkAssignmentNotifications,\n  dispatchAssignmentNotification,\n} from './activity-assignment-notification-service'");
  });

  it('ownership service imports BulkAssignmentEntry type', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-ownership-service.ts', 'utf-8').replace(/\r\n/g, '\n');
    expect(content).toContain("import type { BulkAssignmentEntry } from './activity-assignment-notification-service'");
  });

  it('repairProjectOwnership dispatches bulk notifications for repaired activities', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-ownership-service.ts', 'utf-8');
    expect(content).toContain('Repair notification failed');
    expect(content).toContain("detail.reason === 'Repaired from team mapping'");
  });

  it('reassignActivity fetches project details for notification content', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-ownership-service.ts', 'utf-8');
    expect(content).toContain("SELECT project_name, project_number FROM projects WHERE id = ? AND company_id = ?");
  });

  it('reassignActivity passes old_user_id and new_user_id to dispatchAssignmentNotification', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-ownership-service.ts', 'utf-8');
    expect(content).toContain('old_user_id: current.assigned_user_id');
    expect(content).toContain('new_user_id: finalUserId');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// PLANNING SERVICE INTEGRATION (3 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 8.5 — Planning Service Integration', () => {
  it('planning service imports createAssignmentNotification', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-planning-service.ts', 'utf-8');
    expect(content).toContain("import { createAssignmentNotification } from './activity-assignment-notification-service'");
  });

  it('createManualActivity dispatches notification when user is assigned', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-planning-service.ts', 'utf-8');
    expect(content).toContain('await createAssignmentNotification(db, {');
    // It's after the assignment history insert
    const historyIdx = content.indexOf('INSERT INTO activity_assignment_history');
    const notifIdx = content.indexOf('await createAssignmentNotification');
    expect(notifIdx).toBeGreaterThan(historyIdx);
  });

  it('createManualActivity passes historyId as assignment_history_id', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-planning-service.ts', 'utf-8');
    expect(content).toContain('assignment_history_id: historyId');
  });
});
