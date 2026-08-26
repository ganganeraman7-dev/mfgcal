/**
 * Test: Activity Approval Notification Service (Phase 9.5)
 *
 * Comprehensive tests for the approval notification service that integrates
 * with the existing activity_communications + notifications + email_queue pipeline.
 *
 * Covers:
 *   1. notifyApprovalRequested — approver receives in-app + email with full context
 *   2. notifyApprovalApproved — requester + assignee notified (deduplicated)
 *   3. notifyApprovalRejected — requester + assignee notified with rejection reason
 *   4. notifyApprovalResubmitted — approver notified with previous rejection context
 *   5. Idempotency — duplicate calls do not create duplicate notifications
 *   6. Company isolation — cross-company recipients blocked
 *   7. Notification uses existing communication pipeline (activity_communications)
 *   8. Notification uses existing email_queue
 *   9. In-app notification uses existing notifications table
 *   10. Deduplication when requester === assignee
 *   11. Context loader assembles full approval context
 *
 * Architecture Compliance:
 *   - Uses EXISTING activity_communications pipeline (NO parallel notification system)
 *   - Uses EXISTING email_queue (NO direct SMTP)
 *   - Uses EXISTING notifications table for in-app
 *   - Idempotency via approval_id + event type
 *   - Cross-company isolation enforced
 */
import { describe, it, expect, beforeEach } from 'vitest';
import {
  notifyApprovalRequested,
  notifyApprovalApproved,
  notifyApprovalRejected,
  notifyApprovalResubmitted,
  generateApprovalIdempotencyKey,
  dispatchApprovalNotification,
} from '../src/lib/project-instance/activity-approval-notification-service';

// ─── Constants ────────────────────────────────────────────────────────────────

const COMPANY_ID = 'company-approval-notif-001';
const OTHER_COMPANY_ID = 'company-other-999';
const PROJECT_ID = 'project-approval-notif-001';
const PROJECT_NAME = 'ABC Manufacturing Project';
const PROJECT_NUMBER = 'PRJ-2026-001';
const TASK_ID = 'task-approval-notif-001';
const TASK_NAME = 'Tool Validation';
const TASK_CODE = 'TV-001';
const APPROVAL_ID = 'approval-notif-001';
const USER_APPROVER = 'user-approver-001';
const USER_APPROVER_EMAIL = 'approver@example.com';
const USER_REQUESTER = 'user-requester-001';
const USER_REQUESTER_EMAIL = 'requester@example.com';
const USER_ASSIGNEE = 'user-assignee-001';
const USER_ASSIGNEE_EMAIL = 'assignee@example.com';
const DEPT_MFG_ENG = 'dept-mfg-eng-001';

// ─── Mock D1 Database ─────────────────────────────────────────────────────────

interface ExecutedStatement { sql: string; binds: any[]; }

class MockD1PreparedStatement {
  private db: MockD1Database;
  private sql: string;
  private binds: any[] = [];

  constructor(db: MockD1Database, sql: string) {
    this.db = db;
    this.sql = sql;
  }

  bind(...args: any[]) {
    this.binds = args;
    return this;
  }

  async run() {
    this.db.executedStatements.push({ sql: this.sql, binds: [...this.binds] });
    return { success: true, meta: { changes: 1 } };
  }

  async first<T = any>(): Promise<T | null> {
    this.db.executedStatements.push({ sql: this.sql, binds: [...this.binds] });
    return this.db.resolveFirst(this.sql, this.binds) as T | null;
  }

  async all<T = any>(): Promise<{ results: T[]; success: boolean }> {
    this.db.executedStatements.push({ sql: this.sql, binds: [...this.binds] });
    return { results: this.db.resolveAll(this.sql, this.binds) as T[], success: true };
  }
}

class MockD1Database {
  executedStatements: ExecutedStatement[] = [];
  private firstResolvers: Array<(sql: string, binds: any[]) => any> = [];
  private allResolvers: Array<(sql: string, binds: any[]) => any[]> = [];

  prepare(sql: string) {
    return new MockD1PreparedStatement(this, sql);
  }

  async batch(statements: any[]) {
    for (const _ of statements) {
      this.executedStatements.push({ sql: 'BATCH', binds: [] });
    }
    return statements.map(() => ({ success: true, meta: { changes: 1 } }));
  }

  addFirstResolver(fn: (sql: string, binds: any[]) => any) {
    this.firstResolvers.push(fn);
  }

  addAllResolver(fn: (sql: string, binds: any[]) => any[]) {
    this.allResolvers.push(fn);
  }

  resolveFirst(sql: string, binds: any[]): any {
    for (const fn of this.firstResolvers) {
      const result = fn(sql, binds);
      if (result !== undefined) return result;
    }
    return null;
  }

  resolveAll(sql: string, binds: any[]): any[] {
    for (const fn of this.allResolvers) {
      const result = fn(sql, binds);
      if (result !== undefined) return result;
    }
    return [];
  }

  reset() {
    this.executedStatements = [];
    this.firstResolvers = [];
    this.allResolvers = [];
  }

  findStatements(sqlPattern: string): ExecutedStatement[] {
    return this.executedStatements.filter(s => s.sql.includes(sqlPattern));
  }

  countInserts(table: string): number {
    return this.executedStatements.filter(s => s.sql.includes(`INSERT INTO ${table}`)).length;
  }
}

// ─── Helper: Set up a healthy user lookup ─────────────────────────────────────

function setupUser(db: MockD1Database, userId: string, email: string, companyId: string = COMPANY_ID, name: string = 'Test User') {
  db.addFirstResolver((sql, binds) => {
    if (sql.includes('FROM users WHERE id = ?') && binds[0] === userId && !sql.includes('SELECT name')) {
      return { id: userId, email, name, company_id: companyId, status: 'active' };
    }
    return undefined;
  });
}

// ─── Test Suites ──────────────────────────────────────────────────────────────

describe('Activity Approval Notification Service — Phase 9.5', () => {
  let db: MockD1Database;

  beforeEach(() => {
    db = new MockD1Database();
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // Idempotency Key Generation
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Idempotency Key Generation', () => {
    it('should generate deterministic keys per event type', () => {
      const key1 = generateApprovalIdempotencyKey(PROJECT_ID, TASK_ID, 'approval_requested', APPROVAL_ID);
      const key2 = generateApprovalIdempotencyKey(PROJECT_ID, TASK_ID, 'approval_requested', APPROVAL_ID);
      expect(key1).toBe(key2);
      expect(key1).toContain('approval_requested');
      expect(key1).toContain(APPROVAL_ID);
    });

    it('should generate different keys for different event types', () => {
      const requested = generateApprovalIdempotencyKey(PROJECT_ID, TASK_ID, 'approval_requested', APPROVAL_ID);
      const approved = generateApprovalIdempotencyKey(PROJECT_ID, TASK_ID, 'approval_approved', APPROVAL_ID);
      const rejected = generateApprovalIdempotencyKey(PROJECT_ID, TASK_ID, 'approval_rejected', APPROVAL_ID);
      const resubmitted = generateApprovalIdempotencyKey(PROJECT_ID, TASK_ID, 'approval_resubmitted', APPROVAL_ID);
      const all = new Set([requested, approved, rejected, resubmitted]);
      expect(all.size).toBe(4);
    });

    it('should generate different keys for different approvals', () => {
      const key1 = generateApprovalIdempotencyKey(PROJECT_ID, TASK_ID, 'approval_requested', 'approval-a');
      const key2 = generateApprovalIdempotencyKey(PROJECT_ID, TASK_ID, 'approval_requested', 'approval-b');
      expect(key1).not.toBe(key2);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 1. notifyApprovalRequested — approver receives notification
  // ═══════════════════════════════════════════════════════════════════════════

  describe('notifyApprovalRequested — approver notified with context', () => {
    const input = {
      company_id: COMPANY_ID,
      project_id: PROJECT_ID,
      project_name: PROJECT_NAME,
      project_number: PROJECT_NUMBER,
      task_id: TASK_ID,
      task_name: TASK_NAME,
      task_code: TASK_CODE,
      approval_id: APPROVAL_ID,
      approver_user_id: USER_APPROVER,
      requested_by: USER_REQUESTER,
      requested_by_name: 'Vikas Singh',
      responsible_department_name: 'Manufacturing Engineering',
      assigned_user_name: 'Amit Kumar',
      planned_start: '2026-09-01',
      planned_finish: '2026-09-15',
      evidence_count: 3,
    };

    it('should create an activity_communications record with approval_requested type', async () => {
      setupUser(db, USER_APPROVER, USER_APPROVER_EMAIL);

      const result = await notifyApprovalRequested(db as any, input);

      expect(result.success).toBe(true);
      const comms = db.findStatements('INSERT INTO activity_communications');
      expect(comms.length).toBe(1);
      // Verify the communication_type is 'approval_requested'
      expect(comms[0].sql).toContain('approval_requested');
    });

    it('should create an in-app notification in the notifications table', async () => {
      setupUser(db, USER_APPROVER, USER_APPROVER_EMAIL);

      const result = await notifyApprovalRequested(db as any, input);

      expect(result.recipients_notified).toBe(1);
      const notifs = db.findStatements('INSERT INTO notifications');
      expect(notifs.length).toBe(1);
    });

    it('should queue an email using the existing email_queue table', async () => {
      setupUser(db, USER_APPROVER, USER_APPROVER_EMAIL);

      const result = await notifyApprovalRequested(db as any, input);

      expect(result.email_queued).toBe(true);
      const emails = db.findStatements('INSERT INTO email_queue');
      expect(emails.length).toBe(1);
      // Email is sent to the approver
      expect(emails[0].binds).toContain(USER_APPROVER_EMAIL);
    });

    it('should include a link to the approval in the notification', async () => {
      setupUser(db, USER_APPROVER, USER_APPROVER_EMAIL);

      await notifyApprovalRequested(db as any, input);

      const notifs = db.findStatements('INSERT INTO notifications');
      const notifBinds = notifs[0].binds.join(' ');
      expect(notifBinds).toContain(`/workspace/approvals/?approval_id=${APPROVAL_ID}`);
    });

    it('should block cross-company approver', async () => {
      setupUser(db, USER_APPROVER, USER_APPROVER_EMAIL, OTHER_COMPANY_ID);

      const result = await notifyApprovalRequested(db as any, input);

      expect(result.success).toBe(false);
      expect(result.error).toContain('cross-company');
      // No communication should be created
      expect(db.findStatements('INSERT INTO activity_communications').length).toBe(0);
    });

    it('should be idempotent — duplicate call does not create second notification', async () => {
      setupUser(db, USER_APPROVER, USER_APPROVER_EMAIL);
      // Simulate an existing communication with the same idempotency key
      db.addFirstResolver((sql) => {
        if (sql.includes('SELECT 1 FROM activity_communications WHERE idempotency_key')) {
          return { 1: 1 };
        }
        return undefined;
      });

      const result = await notifyApprovalRequested(db as any, input);

      expect(result.success).toBe(true);
      expect(result.error).toContain('idempotency');
      // No new communication record created
      expect(db.findStatements('INSERT INTO activity_communications').length).toBe(0);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 2. notifyApprovalApproved — requester + assignee notified
  // ═══════════════════════════════════════════════════════════════════════════

  describe('notifyApprovalApproved — requester + assignee notified', () => {
    const baseInput = {
      company_id: COMPANY_ID,
      project_id: PROJECT_ID,
      project_name: PROJECT_NAME,
      project_number: PROJECT_NUMBER,
      task_id: TASK_ID,
      task_name: TASK_NAME,
      task_code: TASK_CODE,
      approval_id: APPROVAL_ID,
      decision: 'approved' as const,
      approver_user_id: USER_APPROVER,
      approver_name: 'Quality Head',
      remarks: 'Looks good',
      requester_user_id: USER_REQUESTER,
      assigned_user_id: USER_ASSIGNEE,
    };

    it('should notify both requester (email+in-app) and assignee (in-app) when different', async () => {
      setupUser(db, USER_REQUESTER, USER_REQUESTER_EMAIL, COMPANY_ID, 'Vikas Singh');
      setupUser(db, USER_ASSIGNEE, USER_ASSIGNEE_EMAIL, COMPANY_ID, 'Amit Kumar');

      const result = await notifyApprovalApproved(db as any, baseInput);

      expect(result.success).toBe(true);
      // 2 in-app notifications (requester + assignee)
      expect(result.recipients_notified).toBe(2);
      expect(db.findStatements('INSERT INTO notifications').length).toBe(2);
      // 1 email (requester only)
      expect(db.findStatements('INSERT INTO email_queue').length).toBe(1);
      expect(db.findStatements('INSERT INTO email_queue')[0].binds).toContain(USER_REQUESTER_EMAIL);
    });

    it('should deduplicate when requester === assignee (only one notification)', async () => {
      setupUser(db, USER_REQUESTER, USER_REQUESTER_EMAIL, COMPANY_ID, 'Vikas Singh');

      const result = await notifyApprovalApproved(db as any, {
        ...baseInput,
        assigned_user_id: USER_REQUESTER, // Same as requester
      });

      expect(result.success).toBe(true);
      // Only 1 in-app notification (deduplicated)
      expect(result.recipients_notified).toBe(1);
      expect(db.findStatements('INSERT INTO notifications').length).toBe(1);
    });

    it('should use approval_approved communication type', async () => {
      setupUser(db, USER_REQUESTER, USER_REQUESTER_EMAIL);
      setupUser(db, USER_ASSIGNEE, USER_ASSIGNEE_EMAIL);

      await notifyApprovalApproved(db as any, baseInput);

      const comms = db.findStatements('INSERT INTO activity_communications');
      expect(comms.length).toBe(1);
      expect(comms[0].binds.join(' ')).toContain('approval_approved');
    });

    it('should handle assignee-only when no separate requester needed', async () => {
      setupUser(db, USER_REQUESTER, USER_REQUESTER_EMAIL);

      const result = await notifyApprovalApproved(db as any, {
        ...baseInput,
        assigned_user_id: null,
      });

      expect(result.success).toBe(true);
      expect(result.recipients_notified).toBe(1);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 3. notifyApprovalRejected — requester + assignee notified with reason
  // ═══════════════════════════════════════════════════════════════════════════

  describe('notifyApprovalRejected — rejection reason included', () => {
    const rejectInput = {
      company_id: COMPANY_ID,
      project_id: PROJECT_ID,
      project_name: PROJECT_NAME,
      project_number: PROJECT_NUMBER,
      task_id: TASK_ID,
      task_name: TASK_NAME,
      task_code: TASK_CODE,
      approval_id: APPROVAL_ID,
      decision: 'rejected' as const,
      approver_user_id: USER_APPROVER,
      approver_name: 'Quality Head',
      remarks: 'Trial report is incomplete — missing dimensional data',
      requester_user_id: USER_REQUESTER,
      assigned_user_id: USER_ASSIGNEE,
    };

    it('should use approval_rejected communication type and include reason', async () => {
      setupUser(db, USER_REQUESTER, USER_REQUESTER_EMAIL);
      setupUser(db, USER_ASSIGNEE, USER_ASSIGNEE_EMAIL);

      const result = await notifyApprovalRejected(db as any, rejectInput);

      expect(result.success).toBe(true);
      const comms = db.findStatements('INSERT INTO activity_communications');
      expect(comms[0].binds.join(' ')).toContain('approval_rejected');
      // Rejection reason should appear in the message body
      const messageBind = comms[0].binds.find((b: any) => typeof b === 'string' && b.includes('incomplete'));
      expect(messageBind).toBeTruthy();
    });

    it('should notify both requester and assignee on rejection', async () => {
      setupUser(db, USER_REQUESTER, USER_REQUESTER_EMAIL);
      setupUser(db, USER_ASSIGNEE, USER_ASSIGNEE_EMAIL);

      const result = await notifyApprovalRejected(db as any, rejectInput);

      expect(result.recipients_notified).toBe(2);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 4. notifyApprovalResubmitted — approver notified with previous rejection
  // ═══════════════════════════════════════════════════════════════════════════

  describe('notifyApprovalResubmitted — approver notified of resubmission', () => {
    const resubmitInput = {
      company_id: COMPANY_ID,
      project_id: PROJECT_ID,
      project_name: PROJECT_NAME,
      project_number: PROJECT_NUMBER,
      task_id: TASK_ID,
      task_name: TASK_NAME,
      task_code: TASK_CODE,
      approval_id: APPROVAL_ID,
      approver_user_id: USER_APPROVER,
      resubmitted_by: USER_REQUESTER,
      resubmitted_by_name: 'Vikas Singh',
      responsible_department_name: 'Manufacturing Engineering',
      assigned_user_name: 'Amit Kumar',
      evidence_count: 4,
      previous_rejection_remarks: 'Trial report was incomplete',
    };

    it('should use approval_resubmitted communication type', async () => {
      setupUser(db, USER_APPROVER, USER_APPROVER_EMAIL);

      const result = await notifyApprovalResubmitted(db as any, resubmitInput);

      expect(result.success).toBe(true);
      const comms = db.findStatements('INSERT INTO activity_communications');
      expect(comms[0].binds.join(' ')).toContain('approval_resubmitted');
    });

    it('should notify the approver via in-app + email', async () => {
      setupUser(db, USER_APPROVER, USER_APPROVER_EMAIL);

      const result = await notifyApprovalResubmitted(db as any, resubmitInput);

      expect(result.recipients_notified).toBe(1);
      expect(result.email_queued).toBe(true);
      expect(db.findStatements('INSERT INTO notifications').length).toBe(1);
      expect(db.findStatements('INSERT INTO email_queue').length).toBe(1);
    });

    it('should include previous rejection context in message', async () => {
      setupUser(db, USER_APPROVER, USER_APPROVER_EMAIL);

      await notifyApprovalResubmitted(db as any, resubmitInput);

      const comms = db.findStatements('INSERT INTO activity_communications');
      const messageBind = comms[0].binds.find((b: any) => typeof b === 'string' && b.includes('incomplete'));
      expect(messageBind).toBeTruthy();
    });

    it('should be idempotent for resubmission', async () => {
      setupUser(db, USER_APPROVER, USER_APPROVER_EMAIL);
      db.addFirstResolver((sql) => {
        if (sql.includes('SELECT 1 FROM activity_communications WHERE idempotency_key')) {
          return { 1: 1 };
        }
        return undefined;
      });

      const result = await notifyApprovalResubmitted(db as any, resubmitInput);

      expect(result.success).toBe(true);
      expect(result.error).toContain('idempotency');
      expect(db.findStatements('INSERT INTO activity_communications').length).toBe(0);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 5. dispatchApprovalNotification — context loader + routing
  // ═══════════════════════════════════════════════════════════════════════════

  describe('dispatchApprovalNotification — context assembly and routing', () => {
    function setupContextResolvers(db: MockD1Database, opts: { approverUserId?: string | null } = {}) {
      const approverUserId = opts.approverUserId === undefined ? USER_APPROVER : opts.approverUserId;
      db.addFirstResolver((sql, binds) => {
        // Approval request lookup
        if (sql.includes('FROM activity_approval_requests WHERE id = ?')) {
          return {
            requested_by: USER_REQUESTER,
            approver_user_id: approverUserId,
            approver_department_id: DEPT_MFG_ENG,
            decision_remarks: 'Approved',
            status: 'approved',
          };
        }
        // Task lookup
        if (sql.includes('FROM project_tasks WHERE id = ?')) {
          return {
            task_name: TASK_NAME,
            task_code: TASK_CODE,
            assigned_user_id: USER_ASSIGNEE,
            assigned_department_id: DEPT_MFG_ENG,
            planned_start: '2026-09-01',
            planned_finish: '2026-09-15',
          };
        }
        // Project lookup
        if (sql.includes('FROM projects WHERE id = ?')) {
          return { project_name: PROJECT_NAME, project_number: PROJECT_NUMBER };
        }
        // Name lookups
        if (sql.includes('SELECT name FROM users WHERE id = ?')) {
          return { name: 'Some User' };
        }
        if (sql.includes('SELECT name FROM departments WHERE id = ?')) {
          return { name: 'Manufacturing Engineering' };
        }
        // Evidence count
        if (sql.includes('COUNT(*) as count FROM activity_evidence_requirements')) {
          return { count: 3 };
        }
        // Previous rejection
        if (sql.includes("status = 'rejected'")) {
          return { decision_remarks: 'Previous rejection reason' };
        }
        // User validation for notification
        if (sql.includes('FROM users WHERE id = ?') && !sql.includes('SELECT name')) {
          return { id: binds[0], email: 'user@example.com', name: 'User', company_id: COMPANY_ID, status: 'active' };
        }
        return undefined;
      });
    }

    it('should load context and dispatch approval_requested notification', async () => {
      setupContextResolvers(db);

      await dispatchApprovalNotification(db as any, COMPANY_ID, APPROVAL_ID, TASK_ID, PROJECT_ID, 'approval_requested');

      // Should create a communication (approver notification)
      expect(db.findStatements('INSERT INTO activity_communications').length).toBe(1);
      expect(db.findStatements('INSERT INTO activity_communications')[0].sql).toContain('approval_requested');
    });

    it('should dispatch approval_approved decision notification', async () => {
      setupContextResolvers(db);

      await dispatchApprovalNotification(db as any, COMPANY_ID, APPROVAL_ID, TASK_ID, PROJECT_ID, 'approval_approved');

      const comms = db.findStatements('INSERT INTO activity_communications');
      expect(comms.length).toBe(1);
      expect(comms[0].binds.join(' ')).toContain('approval_approved');
    });

    it('should not throw when approval context cannot be loaded', async () => {
      // No resolvers set up — everything returns null
      await expect(
        dispatchApprovalNotification(db as any, COMPANY_ID, APPROVAL_ID, TASK_ID, PROJECT_ID, 'approval_requested')
      ).resolves.toBeUndefined();

      // No communication created
      expect(db.findStatements('INSERT INTO activity_communications').length).toBe(0);
    });

    it('should skip approval_requested notification when no approver resolved', async () => {
      setupContextResolvers(db, { approverUserId: null });

      await dispatchApprovalNotification(db as any, COMPANY_ID, APPROVAL_ID, TASK_ID, PROJECT_ID, 'approval_requested');

      // No approver means no notification
      expect(db.findStatements('INSERT INTO activity_communications').length).toBe(0);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // 6. Architecture Compliance — uses existing pipeline
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Architecture Compliance — reuses existing pipeline', () => {
    const input = {
      company_id: COMPANY_ID,
      project_id: PROJECT_ID,
      project_name: PROJECT_NAME,
      project_number: PROJECT_NUMBER,
      task_id: TASK_ID,
      task_name: TASK_NAME,
      task_code: TASK_CODE,
      approval_id: APPROVAL_ID,
      approver_user_id: USER_APPROVER,
      requested_by: USER_REQUESTER,
      requested_by_name: 'Vikas Singh',
      responsible_department_name: 'Manufacturing Engineering',
      assigned_user_name: 'Amit Kumar',
      planned_start: '2026-09-01',
      planned_finish: '2026-09-15',
      evidence_count: 3,
    };

    it('should write to activity_communication_recipients (existing per-recipient tracking)', async () => {
      setupUser(db, USER_APPROVER, USER_APPROVER_EMAIL);

      await notifyApprovalRequested(db as any, input);

      expect(db.findStatements('INSERT INTO activity_communication_recipients').length).toBeGreaterThanOrEqual(1);
    });

    it('should link email_queue to activity_communication (existing FK pattern)', async () => {
      setupUser(db, USER_APPROVER, USER_APPROVER_EMAIL);

      await notifyApprovalRequested(db as any, input);

      const emails = db.findStatements('INSERT INTO email_queue');
      expect(emails.length).toBe(1);
      // email_queue INSERT includes activity_communication_id and recipient_id columns
      expect(emails[0].sql).toContain('activity_communication_id');
      expect(emails[0].sql).toContain('activity_communication_recipient_id');
    });

    it('should update delivery_status on the communication record', async () => {
      setupUser(db, USER_APPROVER, USER_APPROVER_EMAIL);

      await notifyApprovalRequested(db as any, input);

      const updates = db.findStatements('UPDATE activity_communications SET delivery_status');
      expect(updates.length).toBeGreaterThanOrEqual(1);
    });
  });
});
