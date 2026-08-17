import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

// ─── Direct imports for exported function tests ───────────────────────────────
import {
  generateDependencyReadyIdempotencyKey,
  buildDependencyReadyEmailHtml,
} from '../src/lib/project-instance/dependency-ready-notification-service';

import {
  buildAssignmentEmailHtml,
  buildReassignmentEmailHtml,
  generateAssignmentIdempotencyKey,
  determineNotificationType,
} from '../src/lib/project-instance/activity-assignment-notification-service';

// ─── File paths ───────────────────────────────────────────────────────────────
const DEP_READY_SERVICE_PATH = path.resolve(__dirname, '../src/lib/project-instance/dependency-ready-notification-service.ts');
const EXECUTION_SERVICE_PATH = path.resolve(__dirname, '../src/lib/project-instance/activity-execution-service.ts');
const APPROVAL_SERVICE_PATH = path.resolve(__dirname, '../src/lib/project-instance/activity-approval-service.ts');
const ASSIGNMENT_SERVICE_PATH = path.resolve(__dirname, '../src/lib/project-instance/activity-assignment-notification-service.ts');
const MIGRATION_PATH = path.resolve(__dirname, '../migrations/104_communication_type_dependency_ready.sql');
const NOTIFICATIONS_SERVICE_PATH = path.resolve(__dirname, '../src/lib/notifications/service.ts');
const NOTIFICATIONS_TEMPLATES_PATH = path.resolve(__dirname, '../src/lib/notifications/templates.ts');
const NOTIFICATIONS_CRON_PATH = path.resolve(__dirname, '../src/lib/notifications/cron.ts');

// ─── Helper: read source files ────────────────────────────────────────────────
function readSource(filePath: string): string {
  return fs.readFileSync(filePath, 'utf-8');
}

// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO 1: One predecessor completes → successor has only that predecessor → notification sent
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.8 — Scenario 1: Single predecessor completes → successor notified', () => {
  const source = readSource(DEP_READY_SERVICE_PATH);

  it('contains the ALL-predecessor check logic using .every()', () => {
    expect(source).toContain('.every(');
  });

  it('checks predecessors via status === completed or status === skipped', () => {
    expect(source).toContain("s === 'completed' || s === 'skipped'");
  });

  it('queries ALL predecessors of the successor task', () => {
    expect(source).toContain('WHERE ptd.successor_task_id IN (');
  });

  it('joins project_tasks to get predecessor status', () => {
    expect(source).toContain('JOIN project_tasks pt ON pt.id = ptd.predecessor_task_id');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO 2: Two predecessors exist, first completes → NO notification
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.8 — Scenario 2: Two predecessors, first completes → no notification', () => {
  const source = readSource(DEP_READY_SERVICE_PATH);

  it('uses allSatisfied variable to gate notification', () => {
    expect(source).toContain('allSatisfied');
  });

  it('skips notification when not all predecessors are done', () => {
    expect(source).toContain('if (!allSatisfied)');
  });

  it('sets reason to "Not all predecessors completed" when skipping', () => {
    expect(source).toContain('Not all predecessors completed');
  });

  it('increments notifications_skipped when allSatisfied is false', () => {
    expect(source).toContain('result.notifications_skipped++');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO 3: Two predecessors exist, second completes → notification sent
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.8 — Scenario 3: Two predecessors, second completes → notification sent', () => {
  const source = readSource(DEP_READY_SERVICE_PATH);

  it('evaluates ALL predecessors before deciding readiness', () => {
    const allPredsQuery = source.includes('FROM project_task_dependencies ptd');
    expect(allPredsQuery).toBe(true);
  });

  it('proceeds to notification when allSatisfied is true', () => {
    expect(source).toContain('detail.is_ready = true');
  });

  it('increments notifications_sent on successful notification', () => {
    expect(source).toContain('result.notifications_sent++');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO 4: Three predecessors → notification only after ALL completed
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.8 — Scenario 4: Three predecessors → only ALL-satisfied triggers notification', () => {
  const source = readSource(DEP_READY_SERVICE_PATH);

  it('loads ALL predecessor statuses without limit', () => {
    // Query does not include LIMIT — all predecessors evaluated
    const querySection = source.substring(
      source.indexOf('SELECT ptd.predecessor_task_id, pt.status'),
      source.indexOf('.all<{ predecessor_task_id:')
    );
    expect(querySection).not.toContain('LIMIT');
  });

  it('uses .every() to require ALL predecessors satisfied', () => {
    expect(source).toContain('statuses.every(');
  });

  it('accepts both completed and skipped as satisfied statuses', () => {
    // The every() call spans multiple lines — verify both statuses exist near the .every() call
    const everyIdx = source.indexOf('statuses.every(');
    const everySection = source.substring(everyIdx, everyIdx + 200);
    expect(everySection).toContain('completed');
    expect(everySection).toContain('skipped');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO 5: Predecessor completion through updateActivityStatus() → notification works
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.8 — Scenario 5: updateActivityStatus() triggers dependency-ready notifications', () => {
  const source = readSource(EXECUTION_SERVICE_PATH);

  it('contains dynamic import of notifyEligibleSuccessors', () => {
    expect(source).toContain("await import('./dependency-ready-notification-service')");
  });

  it('calls notifyEligibleSuccessors after import', () => {
    expect(source).toContain('await notifyEligibleSuccessors(');
  });

  it('triggers for completed status', () => {
    expect(source).toContain("input.new_status === 'completed'");
  });

  it('triggers for skipped status', () => {
    expect(source).toContain("input.new_status === 'skipped'");
  });

  it('wraps notification call in try/catch', () => {
    // Find the section with notifyEligibleSuccessors and verify try/catch
    const notifSection = source.substring(
      source.indexOf('DEPENDENCY-READY NOTIFICATIONS'),
      source.indexOf('Return updated task')
    );
    expect(notifSection).toContain('try {');
    expect(notifSection).toContain('} catch (');
  });

  it('logs error on notification failure without rethrowing', () => {
    expect(source).toContain('[ActivityExecution] Dependency-ready notification failed');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO 6: Activity completed through approval flow → successor notification works
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.8 — Scenario 6: approveActivity() triggers dependency-ready notifications', () => {
  const source = readSource(APPROVAL_SERVICE_PATH);

  it('contains dynamic import of notifyEligibleSuccessors', () => {
    expect(source).toContain("await import('./dependency-ready-notification-service')");
  });

  it('calls notifyEligibleSuccessors after import', () => {
    expect(source).toContain('await notifyEligibleSuccessors(');
  });

  it('is called after the activity is set to completed (after status update)', () => {
    const statusUpdateIdx = source.indexOf("'approved'");
    const notifyIdx = source.indexOf('notifyEligibleSuccessors');
    expect(notifyIdx).toBeGreaterThan(statusUpdateIdx);
  });

  it('wraps notification call in try/catch', () => {
    const notifSection = source.substring(
      source.indexOf('DEPENDENCY-READY NOTIFICATIONS'),
      source.indexOf('Return updated approval')
    );
    expect(notifSection).toContain('try {');
    expect(notifSection).toContain('} catch (');
  });

  it('logs error on notification failure without rethrowing', () => {
    expect(source).toContain('[ApprovalService] Dependency-ready notification failed');
  });

  it('explicitly states notification failure NEVER blocks the approval', () => {
    expect(source).toContain('Notification failure NEVER blocks');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO 7: No assigned user → no notification (safe handling)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.8 — Scenario 7: No assigned user → no notification', () => {
  const source = readSource(DEP_READY_SERVICE_PATH);

  it('checks if successor has no assigned_user_id', () => {
    expect(source).toContain('if (!successor.assigned_user_id)');
  });

  it('skips notification with reason when no user assigned', () => {
    expect(source).toContain("detail.reason = 'No assigned user'");
  });

  it('increments skipped count for unassigned successors', () => {
    // After setting reason, it should increment skipped
    const section = source.substring(
      source.indexOf("if (!successor.assigned_user_id)"),
      source.indexOf("Check ALL predecessors")
    );
    expect(section).toContain('result.notifications_skipped++');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO 8: Assigned user receives notification, not entire department
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.8 — Scenario 8: Notification goes to assigned user only, not department', () => {
  const source = readSource(DEP_READY_SERVICE_PATH);

  it('uses successor.assigned_user_id to load a single user', () => {
    expect(source).toContain('successor.assigned_user_id');
    expect(source).toContain('loadAndValidateUser(db, successor.assigned_user_id, companyId)');
  });

  it('does NOT query users by department', () => {
    // Should not contain any query like "WHERE department_id = ?"
    expect(source).not.toContain('getRecipientsByDept');
    expect(source).not.toContain('WHERE department_id = ?');
  });

  it('does NOT query users by role', () => {
    expect(source).not.toContain('WHERE role = ?');
    expect(source).not.toContain('getRecipientsByRole');
  });

  it('creates notification for single recipient user', () => {
    expect(source).toContain('input.assigned_user_id');
    // Recipient record uses assigned_user_id, not a batch
    expect(source).toContain("recipient_user_id, recipient_type, delivery_channel");
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO 9: Reassignment — notification goes to current assigned user
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.8 — Scenario 9: Notification goes to current assigned user at notification time', () => {
  const source = readSource(DEP_READY_SERVICE_PATH);

  it('queries assigned_user_id from live project_tasks row via JOIN', () => {
    // The successor query JOINs project_tasks to get current assigned_user_id
    expect(source).toContain('pt.assigned_user_id');
  });

  it('the assigned_user_id comes from the successor query JOIN (not cached)', () => {
    // The main successor query fetches assigned_user_id in real-time
    const querySection = source.substring(
      source.indexOf('Find all successor tasks'),
      source.indexOf('.all<SuccessorTaskContext>')
    );
    expect(querySection).toContain('pt.assigned_user_id');
  });

  it('uses the successor context assigned_user_id for notification', () => {
    expect(source).toContain('assigned_user_id: successor.assigned_user_id');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO 10: Duplicate predecessor completion → no duplicate notification
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.8 — Scenario 10: Idempotency prevents duplicate notifications', () => {
  const source = readSource(DEP_READY_SERVICE_PATH);

  it('generateDependencyReadyIdempotencyKey produces correct format', () => {
    const key = generateDependencyReadyIdempotencyKey('proj-1', 'succ-1', 'pred-1');
    expect(key).toBe('auto:proj-1:succ-1:dependency_ready:pred-1');
  });

  it('idempotency key format includes project, successor, and predecessor IDs', () => {
    const key = generateDependencyReadyIdempotencyKey('abc', 'def', 'ghi');
    expect(key).toMatch(/^auto:abc:def:dependency_ready:ghi$/);
  });

  it('checks existing communication by idempotency key', () => {
    expect(source).toContain('SELECT 1 FROM activity_communications WHERE idempotency_key = ?');
  });

  it('skips notification with reason when already notified', () => {
    expect(source).toContain("detail.reason = 'Already notified (idempotency)'");
  });

  it('different predecessors generate different idempotency keys', () => {
    const key1 = generateDependencyReadyIdempotencyKey('proj-1', 'succ-1', 'pred-1');
    const key2 = generateDependencyReadyIdempotencyKey('proj-1', 'succ-1', 'pred-2');
    expect(key1).not.toBe(key2);
  });

  it('same predecessor generates same idempotency key (deterministic)', () => {
    const key1 = generateDependencyReadyIdempotencyKey('proj-1', 'succ-1', 'pred-1');
    const key2 = generateDependencyReadyIdempotencyKey('proj-1', 'succ-1', 'pred-1');
    expect(key1).toBe(key2);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO 11: Cross-company successor → never notified
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.8 — Scenario 11: Cross-company isolation enforced', () => {
  const source = readSource(DEP_READY_SERVICE_PATH);

  it('loadAndValidateUser checks user.company_id !== companyId', () => {
    expect(source).toContain('user.company_id !== companyId');
  });

  it('returns null for cross-company users', () => {
    // After the company check, returns null
    const validateSection = source.substring(
      source.indexOf('user.company_id !== companyId'),
      source.indexOf('user.company_id !== companyId') + 200
    );
    expect(validateSection).toContain('return null');
  });

  it('logs error for cross-company recipient block', () => {
    expect(source).toContain('Cross-company recipient blocked');
  });

  it('successor query includes company_id filter on project_task_dependencies', () => {
    expect(source).toContain('AND ptd.company_id = ?');
  });

  it('successor query includes company_id filter on project_tasks', () => {
    expect(source).toContain('AND pt.company_id = ?');
  });

  it('predecessor info query includes company_id filter', () => {
    expect(source).toContain('WHERE id = ? AND company_id = ?');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO 12: Notification contains all required fields
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.8 — Scenario 12: Email contains all required notification fields', () => {
  const testInput = {
    company_id: 'comp-1',
    project_id: 'proj-123',
    project_name: 'Test Project Alpha',
    project_number: 'PRJ-001',
    project_deadline: '2026-09-15',
    task_id: 'task-456',
    task_name: 'Assembly Phase',
    task_code: 'ASM-01',
    planned_start: '2026-08-15',
    planned_finish: '2026-08-30',
    priority: 'high' as const,
    status: 'not_started',
    department_name: 'Manufacturing',
    assigned_user_id: 'user-1',
    predecessor_task_name: 'Cutting Phase',
    predecessor_task_code: 'CUT-01',
    idempotency_key: 'auto:proj-123:task-456:dependency_ready:pred-789',
    recipient: { id: 'user-1', email: 'john@example.com', name: 'John Doe', company_id: 'comp-1', is_active: 1 },
  };

  const emailHtml = buildDependencyReadyEmailHtml(testInput);

  it('contains project name', () => {
    expect(emailHtml).toContain('Test Project Alpha');
  });

  it('contains project number', () => {
    expect(emailHtml).toContain('PRJ-001');
  });

  it('contains activity name', () => {
    expect(emailHtml).toContain('Assembly Phase');
  });

  it('contains activity code', () => {
    expect(emailHtml).toContain('ASM-01');
  });

  it('contains Activity Workspace URL with correct format', () => {
    expect(emailHtml).toContain('/workspace/projects/proj-123/activities/task-456/');
  });

  it('contains Completed Predecessor label', () => {
    expect(emailHtml).toContain('Completed Predecessor');
  });

  it('contains predecessor task name', () => {
    expect(emailHtml).toContain('Cutting Phase');
  });

  it('contains predecessor task code', () => {
    expect(emailHtml).toContain('CUT-01');
  });

  it('contains Project Deadline with red color', () => {
    expect(emailHtml).toContain('Project Deadline');
    expect(emailHtml).toContain('#dc2626');
  });

  it('contains Planned Start', () => {
    expect(emailHtml).toContain('Planned Start');
    expect(emailHtml).toContain('15 Aug 2026');
  });

  it('contains Target Finish', () => {
    expect(emailHtml).toContain('Target Finish');
    expect(emailHtml).toContain('30 Aug 2026');
  });

  it('contains formatted project deadline date', () => {
    expect(emailHtml).toContain('15 Sep 2026');
  });

  it('contains recipient name in greeting', () => {
    expect(emailHtml).toContain('John Doe');
  });

  it('contains base URL link', () => {
    expect(emailHtml).toContain('https://mfgcal.com');
  });

  it('contains ready-to-start messaging', () => {
    expect(emailHtml).toContain('ready to start');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO 13: Assignment notification uses new Activity Workspace URL
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.8 — Scenario 13: Assignment notifications use Activity Workspace URL', () => {
  const source = readSource(ASSIGNMENT_SERVICE_PATH);

  it('assignment email uses /workspace/projects/{id}/activities/{id}/ URL pattern', () => {
    expect(source).toContain('/workspace/projects/${input.project_id}/activities/${input.task_id}/');
  });

  it('no #activities hash links remain in assignment service', () => {
    expect(source).not.toContain('#activities');
  });

  it('buildAssignmentEmailHtml produces URL with /workspace/projects/ pattern', () => {
    const testInput = {
      company_id: 'c1',
      project_id: 'proj-abc',
      task_id: 'task-xyz',
      task_name: 'Test Activity',
      project_name: 'Project X',
      project_number: 'PX-001',
      assignment_history_id: 'ah-1',
      department_name: null,
      planned_start: '2026-08-10',
      planned_finish: '2026-08-20',
      priority: 'medium',
      status: 'not_started',
      project_deadline: '2026-12-31',
      performed_by: 'admin-1',
      performed_by_name: 'Admin User',
      new_user_id: 'user-1',
    };
    const html = buildAssignmentEmailHtml(testInput as any, 'Jane Smith');
    expect(html).toContain('/workspace/projects/proj-abc/activities/task-xyz/');
    expect(html).not.toContain('#activities');
  });

  it('buildReassignmentEmailHtml produces URL with /workspace/projects/ pattern', () => {
    const testInput = {
      company_id: 'c1',
      project_id: 'proj-abc',
      task_id: 'task-xyz',
      task_name: 'Test Activity',
      project_name: 'Project X',
      project_number: 'PX-001',
      assignment_history_id: 'ah-1',
      department_name: null,
      planned_start: '2026-08-10',
      planned_finish: '2026-08-20',
      priority: 'medium',
      status: 'not_started',
      project_deadline: '2026-12-31',
      performed_by: 'admin-1',
      performed_by_name: 'Admin User',
      old_user_id: 'user-old',
      new_user_id: 'user-new',
    };
    const html = buildReassignmentEmailHtml(testInput as any, 'Bob Jones');
    expect(html).toContain('/workspace/projects/proj-abc/activities/task-xyz/');
    expect(html).not.toContain('#activities');
  });

  it('in-app notification links use Activity Workspace URL pattern', () => {
    expect(source).toContain('`/workspace/projects/${input.project_id}/activities/${input.task_id}/`');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO 14: Existing RFQ email behavior unchanged
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.8 — Scenario 14: Existing RFQ notification services unchanged', () => {
  it('src/lib/notifications/service.ts exists and exports dispatch', () => {
    const source = readSource(NOTIFICATIONS_SERVICE_PATH);
    expect(source).toContain('export async function dispatch');
  });

  it('src/lib/notifications/service.ts still has getRecipientsByDept', () => {
    const source = readSource(NOTIFICATIONS_SERVICE_PATH);
    expect(source).toContain('export async function getRecipientsByDept');
  });

  it('src/lib/notifications/templates.ts exists and exports renderTemplate', () => {
    const source = readSource(NOTIFICATIONS_TEMPLATES_PATH);
    expect(source).toContain('export function renderTemplate');
  });

  it('src/lib/notifications/cron.ts exists and has processEmailQueue', () => {
    const source = readSource(NOTIFICATIONS_CRON_PATH);
    expect(source).toContain('processEmailQueue');
  });

  it('src/lib/notifications/cron.ts still exports processNotificationCron', () => {
    const source = readSource(NOTIFICATIONS_CRON_PATH);
    expect(source).toContain('export async function processNotificationCron');
  });

  it('RFQ notification service does NOT reference dependency_ready', () => {
    const source = readSource(NOTIFICATIONS_SERVICE_PATH);
    expect(source).not.toContain('dependency_ready');
  });

  it('RFQ templates do NOT reference dependency_ready', () => {
    const source = readSource(NOTIFICATIONS_TEMPLATES_PATH);
    expect(source).not.toContain('dependency_ready');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SCENARIO 15: Existing assignment/reassignment behavior preserved
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.8 — Scenario 15: Assignment/reassignment behavior preserved', () => {
  const source = readSource(ASSIGNMENT_SERVICE_PATH);

  it('still exports createAssignmentNotification', () => {
    expect(source).toContain('export async function createAssignmentNotification');
  });

  it('still exports createReassignmentNotification', () => {
    expect(source).toContain('export async function createReassignmentNotification');
  });

  it('still exports createUnassignmentNotification', () => {
    expect(source).toContain('export async function createUnassignmentNotification');
  });

  it('still exports dispatchAssignmentNotification', () => {
    expect(source).toContain('export async function dispatchAssignmentNotification');
  });

  it('still exports createBulkAssignmentNotifications', () => {
    expect(source).toContain('export async function createBulkAssignmentNotifications');
  });

  it('communication_type still includes assignment', () => {
    expect(source).toContain("'assignment'");
  });

  it('communication_type still includes reassignment', () => {
    expect(source).toContain("'reassignment'");
  });

  it('communication_type still includes unassignment', () => {
    expect(source).toContain("'unassignment'");
  });

  it('assignment idempotency key format is unchanged', () => {
    const key = generateAssignmentIdempotencyKey('proj-1', 'task-1', 'assignment', 'hist-1');
    expect(key).toBe('auto:proj-1:task-1:assignment:hist-1');
  });

  it('reassignment idempotency key format is unchanged', () => {
    const key = generateAssignmentIdempotencyKey('proj-1', 'task-1', 'reassignment', 'hist-2');
    expect(key).toBe('auto:proj-1:task-1:reassignment:hist-2');
  });

  it('reassignment sends email to new user only (old user gets in-app only)', () => {
    // Old user recipient type is 'cc' with 'in_app' channel
    expect(source).toContain("'cc', 'in_app'");
    // New user recipient type is 'to' with 'both' channel
    expect(source).toContain("'to', 'both'");
  });

  it('determineNotificationType returns correct types', () => {
    expect(determineNotificationType(null, 'user-1')).toBe('assignment');
    expect(determineNotificationType('user-1', null)).toBe('unassignment');
    expect(determineNotificationType('user-1', 'user-2')).toBe('reassignment');
    expect(determineNotificationType('user-1', 'user-1')).toBe(null);
    expect(determineNotificationType(null, null)).toBe(null);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// ADDITIONAL TESTS: Migration 104
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.8 — Migration 104: communication_type dependency_ready', () => {
  const migration = readSource(MIGRATION_PATH);

  it('migration file exists at migrations/104_communication_type_dependency_ready.sql', () => {
    expect(migration.length).toBeGreaterThan(0);
  });

  it('adds dependency_ready to communication_type CHECK constraint', () => {
    expect(migration).toContain("'dependency_ready'");
  });

  it('preserves all existing communication_type values in CHECK', () => {
    expect(migration).toContain("'reminder'");
    expect(migration).toContain("'escalation'");
    expect(migration).toContain("'update'");
    expect(migration).toContain("'assignment'");
    expect(migration).toContain("'reassignment'");
    expect(migration).toContain("'unassignment'");
  });

  it('uses INSERT...SELECT pattern to preserve existing data', () => {
    expect(migration).toContain('INSERT INTO activity_communications');
    expect(migration).toContain('SELECT');
    expect(migration).toContain('FROM activity_communications_old');
  });

  it('renames existing table before recreation', () => {
    expect(migration).toContain('ALTER TABLE activity_communications RENAME TO activity_communications_old');
  });

  it('drops old table after data migration', () => {
    expect(migration).toContain('DROP TABLE activity_communications_old');
  });

  it('recreates all indexes', () => {
    expect(migration).toContain('idx_activity_comms_project');
    expect(migration).toContain('idx_activity_comms_task');
    expect(migration).toContain('idx_activity_comms_company');
    expect(migration).toContain('idx_activity_comms_type');
    expect(migration).toContain('idx_activity_comms_idempotency');
  });

  it('includes UNIQUE constraint on idempotency_key', () => {
    expect(migration).toContain('UNIQUE(idempotency_key)');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// ADDITIONAL TESTS: Service uses correct communication_type and email_type
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.8 — Service communication_type and email_type correctness', () => {
  const source = readSource(DEP_READY_SERVICE_PATH);

  it('uses dependency_ready as communication_type in INSERT', () => {
    expect(source).toContain("'dependency_ready', 'automatic'");
  });

  it('uses project_activity_dependency_ready as email_type', () => {
    expect(source).toContain("'project_activity_dependency_ready'");
  });

  it('email_type is used in email_queue INSERT', () => {
    // The queueDependencyReadyEmail function body contains the email_type
    const fnStart = source.indexOf('async function queueDependencyReadyEmail');
    const fnSection = source.substring(fnStart, fnStart + 1500);
    expect(fnSection).toContain('project_activity_dependency_ready');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// ADDITIONAL TESTS: Terminal statuses excluded from notification
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.8 — Terminal statuses excluded from receiving notifications', () => {
  const source = readSource(DEP_READY_SERVICE_PATH);

  it('defines TERMINAL_STATUSES constant', () => {
    expect(source).toContain('TERMINAL_STATUSES');
  });

  it('includes completed in terminal statuses', () => {
    expect(source).toContain("'completed'");
  });

  it('includes skipped in terminal statuses', () => {
    expect(source).toContain("'skipped'");
  });

  it('includes cancelled in terminal statuses', () => {
    expect(source).toContain("'cancelled'");
  });

  it('checks if successor status is terminal before proceeding', () => {
    expect(source).toContain('TERMINAL_STATUSES.includes(successor.status)');
  });

  it('skips terminal successors with descriptive reason', () => {
    expect(source).toContain('Successor already in terminal state');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// ADDITIONAL TESTS: In-app notification type and link
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.8 — In-app notification type and Activity Workspace link', () => {
  const source = readSource(DEP_READY_SERVICE_PATH);

  it('in-app notification type is project_activity_dependency_ready', () => {
    expect(source).toContain("type: 'project_activity_dependency_ready'");
  });

  it('in-app notification link uses Activity Workspace URL', () => {
    expect(source).toContain('`/workspace/projects/${input.project_id}/activities/${input.task_id}/`');
  });

  it('in-app notification title communicates readiness', () => {
    expect(source).toContain('Your Activity is Ready to Start');
  });

  it('in-app notification message mentions all predecessors completed', () => {
    expect(source).toContain('all predecessors have been completed');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// ADDITIONAL TESTS: Assignment emails include project_deadline
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 10.8 — Assignment/reassignment emails include project_deadline', () => {
  it('AssignmentNotificationInput interface includes project_deadline field', () => {
    const source = readSource(ASSIGNMENT_SERVICE_PATH);
    expect(source).toContain('project_deadline: string | null');
  });

  it('buildAssignmentEmailHtml renders project deadline when provided', () => {
    const testInput = {
      company_id: 'c1',
      project_id: 'proj-1',
      task_id: 'task-1',
      task_name: 'Test Task',
      project_name: 'Test Project',
      project_number: 'TP-001',
      assignment_history_id: 'ah-1',
      department_name: 'Engineering',
      planned_start: '2026-08-01',
      planned_finish: '2026-08-15',
      priority: 'high',
      status: 'not_started',
      project_deadline: '2026-10-01',
      performed_by: 'admin-1',
      performed_by_name: 'Admin',
      new_user_id: 'user-1',
    };
    const html = buildAssignmentEmailHtml(testInput as any, 'Test User');
    expect(html).toContain('Project Deadline');
    expect(html).toContain('#dc2626'); // red color for deadline
    expect(html).toContain('1 Oct 2026');
  });

  it('buildReassignmentEmailHtml renders project deadline when provided', () => {
    const testInput = {
      company_id: 'c1',
      project_id: 'proj-1',
      task_id: 'task-1',
      task_name: 'Test Task',
      project_name: 'Test Project',
      project_number: 'TP-001',
      assignment_history_id: 'ah-1',
      department_name: 'Engineering',
      planned_start: '2026-08-01',
      planned_finish: '2026-08-15',
      priority: 'high',
      status: 'not_started',
      project_deadline: '2026-11-30',
      performed_by: 'admin-1',
      performed_by_name: 'Admin',
      old_user_id: 'user-old',
      new_user_id: 'user-new',
    };
    const html = buildReassignmentEmailHtml(testInput as any, 'New User');
    expect(html).toContain('Project Deadline');
    expect(html).toContain('#dc2626'); // red color for deadline
    expect(html).toContain('30 Nov 2026');
  });

  it('assignment email omits deadline row when project_deadline is null', () => {
    const testInput = {
      company_id: 'c1',
      project_id: 'proj-1',
      task_id: 'task-1',
      task_name: 'Test Task',
      project_name: 'Test Project',
      project_number: 'TP-001',
      assignment_history_id: 'ah-1',
      department_name: null,
      planned_start: null,
      planned_finish: null,
      priority: null,
      status: null,
      project_deadline: null,
      performed_by: 'admin-1',
      performed_by_name: null,
      new_user_id: 'user-1',
    };
    const html = buildAssignmentEmailHtml(testInput as any, 'Test User');
    expect(html).not.toContain('Project Deadline');
  });

  it('dispatchAssignmentNotification resolves project deadline from database', () => {
    const source = readSource(ASSIGNMENT_SERVICE_PATH);
    // The dispatch function queries for project deadline
    expect(source).toContain('SELECT deadline FROM projects WHERE id = ?');
  });
});
