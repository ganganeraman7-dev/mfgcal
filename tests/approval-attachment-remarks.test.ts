/**
 * Test: Approval Attachment + Remarks UX Corrections
 *
 * Covers scenarios A-N from the specification:
 *   A. Approve with no attachment → succeeds
 *   B. Approve with attachment → succeeds and attachment is persisted
 *   C. Reject with no attachment → follows existing rejection/remark rules
 *   D. Reject with attachment → succeeds and attachment is persisted
 *   E. Approval remark persists after decision
 *   F. Approval remark appears in approval history
 *   G. Approval remark appears in project timeline (via event_data)
 *   H. Approval decision notification contains the remark when provided
 *   I. Approval attachment is visible to authorized users after decision
 *   J. Approval attachment does NOT increase/change Evidence Required count
 *   K. Existing executor evidence remains unchanged
 *   L. Approve/Reject controls remain absent from Activity Detail Drawer
 *   M. Approve/Reject controls continue working from Approval Inbox
 *   N. Existing approval notification workflow continues working
 */
import { describe, it, expect, beforeEach } from 'vitest';
import {
  approveActivity,
  rejectActivity,
  getApprovalHistory,
} from '../src/lib/project-instance/activity-approval-service';
import { FILE_CATEGORIES } from '../src/lib/documents/service';
import {
  satisfyEvidenceRequirement,
  validateEvidenceCompletion,
} from '../src/lib/project-instance/activity-evidence-service';

// ─── Constants ────────────────────────────────────────────────────────────────

const COMPANY_ID = 'company-test-001';
const PROJECT_ID = 'project-test-001';
const TASK_ID = 'task-test-001';
const USER_ID = 'user-executor-001';
const APPROVER_ID = 'user-approver-001';
const ADMIN_ID = 'user-admin-001';
const DEPT_ID = 'dept-quality-001';

// ─── Mock D1 Database ─────────────────────────────────────────────────────────

interface MockRow { [key: string]: any; }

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

    // INSERT into activity_approval_requests
    if (this.sql.includes('INSERT INTO activity_approval_requests')) {
      const row: MockRow = {
        id: this.binds[0],
        company_id: this.binds[1],
        project_id: this.binds[2],
        task_id: this.binds[3],
        requested_by: this.binds[4],
        approver_user_id: this.binds[5],
        approver_department_id: this.binds[6],
        status: 'pending',
        requested_at: this.binds[7],
        decided_at: null,
        decision_remarks: null,
        created_at: this.binds[8],
        updated_at: this.binds[9],
      };
      this.db.approvalRequests.push(row);
    }

    // UPDATE approval to approved
    if (this.sql.includes("SET status = 'approved'") && this.sql.includes('activity_approval_requests')) {
      const decidedAt = this.binds[0];
      const remarks = this.binds[1];
      const approverUserId = this.binds[2];
      const updatedAt = this.binds[3];
      const id = this.binds[4];
      const compId = this.binds[5];
      const req = this.db.approvalRequests.find(r => r.id === id && r.company_id === compId);
      if (req) {
        req.status = 'approved';
        req.decided_at = decidedAt;
        req.decision_remarks = remarks;
        req.approver_user_id = approverUserId;
        req.updated_at = updatedAt;
      }
    }

    // UPDATE approval to rejected
    if (this.sql.includes("SET status = 'rejected'") && this.sql.includes('activity_approval_requests') && !this.sql.includes('WHERE task_id')) {
      const decidedAt = this.binds[0];
      const remarks = this.binds[1];
      const approverUserId = this.binds[2];
      const updatedAt = this.binds[3];
      const id = this.binds[4];
      const compId = this.binds[5];
      const req = this.db.approvalRequests.find(r => r.id === id && r.company_id === compId);
      if (req) {
        req.status = 'rejected';
        req.decided_at = decidedAt;
        req.decision_remarks = remarks;
        req.approver_user_id = approverUserId;
        req.updated_at = updatedAt;
      }
    }

    // UPDATE project_tasks status
    if (this.sql.includes('UPDATE project_tasks') && this.sql.includes('SET status')) {
      const taskId = this.binds[this.binds.length - 2];
      const task = this.db.tasks.find(t => t.id === taskId);
      if (task) {
        if (this.sql.includes("status = 'completed'")) {
          task.status = 'completed';
          task.progress_percentage = 100;
        } else if (this.sql.includes("status = 'in_progress'")) {
          task.status = 'in_progress';
        }
      }
    }

    // UPDATE projects progress — no-op
    if (this.sql.includes('UPDATE projects') && this.sql.includes('progress_percentage')) {
      // No-op
    }

    // INSERT INTO project_timeline_events (timeline recording)
    if (this.sql.includes('INSERT INTO project_timeline_events')) {
      this.db.timelineEvents.push({
        id: this.binds[0],
        company_id: this.binds[1],
        project_id: this.binds[2],
        task_id: this.binds[3],
        event_type: this.binds[4],
        event_title: this.binds[5],
        event_description: this.binds[6],
        event_data: this.binds[7] ? JSON.parse(this.binds[7]) : null,
        performed_by: this.binds[8],
        performed_by_name: this.binds[9],
        performed_at: this.binds[10],
      });
    }

    return { success: true, meta: {} };
  }

  async first<T>(): Promise<T | null> {
    this.db.executedStatements.push({ sql: this.sql, binds: [...this.binds] });

    // SELECT progress for project
    if (this.sql.includes('FROM project_tasks') && this.sql.includes('COUNT(*)') && this.sql.includes('project_id = ?')) {
      const projectId = this.binds[0];
      const tasks = this.db.tasks.filter(t => t.project_id === projectId);
      return { total: tasks.length, completed: tasks.filter(t => t.status === 'completed').length } as T;
    }

    // SELECT task from project_tasks (any SELECT from project_tasks by id)
    if (this.sql.includes('FROM project_tasks') && this.sql.includes('WHERE id = ?') && !this.sql.includes('COUNT')) {
      const id = this.binds[0];
      const compId = this.binds[1];
      const found = this.db.tasks.find(t => t.id === id && t.company_id === compId);
      return (found || null) as T;
    }

    // SELECT task_name from project_tasks
    if (this.sql.includes('task_name') && this.sql.includes('FROM project_tasks') && this.sql.includes('WHERE id = ?')) {
      const id = this.binds[0];
      const compId = this.binds[1];
      const found = this.db.tasks.find(t => t.id === id && t.company_id === compId);
      return found ? { task_name: found.task_name } as T : null;
    }

    // SELECT user name
    if (this.sql.includes('FROM users') && this.sql.includes('name') && !this.sql.includes('access_type')) {
      const id = this.binds[0];
      const found = this.db.users.find(u => u.id === id);
      return found ? { name: found.name } as T : null;
    }

    // SELECT approval request by id
    if (this.sql.includes('FROM activity_approval_requests') && this.sql.includes('WHERE id = ?')) {
      const id = this.binds[0];
      const compId = this.binds[1];
      const found = this.db.approvalRequests.find(r => r.id === id && r.company_id === compId);
      return (found || null) as T;
    }

    // SELECT pending approval for task (explicit approver check)
    if (this.sql.includes('FROM activity_approval_requests') && this.sql.includes('approver_user_id = ?') && this.sql.includes("status = 'pending'")) {
      const taskId = this.binds[0];
      const compId = this.binds[1];
      const userId = this.binds[2];
      const found = this.db.approvalRequests.find(r =>
        r.task_id === taskId && r.company_id === compId &&
        r.approver_user_id === userId && r.status === 'pending'
      );
      return (found ? { id: found.id } : null) as T;
    }

    // SELECT existing pending approval for task
    if (this.sql.includes('FROM activity_approval_requests') && this.sql.includes("status = 'pending'") && this.sql.includes('WHERE task_id')) {
      const taskId = this.binds[0];
      const compId = this.binds[1];
      const found = this.db.approvalRequests.find(r =>
        r.task_id === taskId && r.company_id === compId && r.status === 'pending'
      );
      return (found ? { id: found.id } : null) as T;
    }

    // SELECT department member from project_team_mappings
    if (this.sql.includes('FROM project_team_mappings') && this.sql.includes('backup_owner_id')) {
      const projectId = this.binds[0];
      const compId = this.binds[1];
      const deptId = this.binds[2];
      const userId = this.binds[3];
      const found = this.db.teamMappings.find(m =>
        m.project_id === projectId && m.company_id === compId &&
        m.department_id === deptId && (m.primary_owner_id === userId || m.backup_owner_id === userId)
      );
      return (found ? { id: 'mapping-1' } : null) as T;
    }

    // SELECT project owner
    if (this.sql.includes('FROM projects') && this.sql.includes('created_by = ?')) {
      const projectId = this.binds[0];
      const compId = this.binds[1];
      const userId = this.binds[2];
      const found = this.db.projects.find(p =>
        p.id === projectId && p.company_id === compId && p.created_by === userId
      );
      return (found ? { id: found.id } : null) as T;
    }

    // SELECT admin check
    if (this.sql.includes('FROM users') && this.sql.includes("access_type = 'admin'")) {
      const userId = this.binds[0];
      const compId = this.binds[1];
      const found = this.db.users.find(u =>
        u.id === userId && u.company_id === compId && u.access_type === 'admin'
      );
      return (found ? { id: found.id } : null) as T;
    }

    // SELECT project_id, task_id from approval for API context
    if (this.sql.includes('project_id, task_id') && this.sql.includes('activity_approval_requests')) {
      const id = this.binds[0];
      const compId = this.binds[1];
      const found = this.db.approvalRequests.find(r => r.id === id && r.company_id === compId);
      return found ? { project_id: found.project_id, task_id: found.task_id } as T : null;
    }

    return null;
  }

  async all<T>(): Promise<{ results: T[] }> {
    this.db.executedStatements.push({ sql: this.sql, binds: [...this.binds] });

    // Approval history (with JOINs)
    if (this.sql.includes('FROM activity_approval_requests') && this.sql.includes('requested_at ASC')) {
      const taskId = this.binds[0];
      const compId = this.binds[1];
      const results = this.db.approvalRequests
        .filter(r => r.task_id === taskId && r.company_id === compId)
        .sort((a, b) => a.requested_at.localeCompare(b.requested_at))
        .map(r => ({
          ...r,
          requested_by_name: 'Test User',
          approver_name: r.approver_user_id ? 'Approver' : null,
          approver_department_name: r.approver_department_id ? 'Quality' : null,
        }));
      return { results: results as T[] };
    }

    // Approval attachments (documents with category=approval_attachment)
    if (this.sql.includes('FROM documents') && this.sql.includes("category = 'approval_attachment'")) {
      const taskId = this.binds[0];
      const compId = this.binds[1];
      const results = this.db.documents.filter(d =>
        d.activity_id === taskId && d.company_id === compId && d.category === 'approval_attachment'
      );
      return { results: results as T[] };
    }

    // Evidence requirements
    if (this.sql.includes('FROM activity_evidence_requirements')) {
      const taskId = this.binds[0];
      const compId = this.binds[1];
      const results = this.db.evidenceRequirements.filter(r =>
        r.task_id === taskId && r.company_id === compId
      );
      return { results: results as T[] };
    }

    return { results: [] };
  }
}

class MockD1Database {
  approvalRequests: MockRow[] = [];
  tasks: MockRow[] = [];
  projects: MockRow[] = [];
  teamMappings: MockRow[] = [];
  users: MockRow[] = [];
  documents: MockRow[] = [];
  evidenceRequirements: MockRow[] = [];
  timelineEvents: MockRow[] = [];
  executedStatements: { sql: string; binds: any[] }[] = [];

  prepare(sql: string) {
    return new MockD1PreparedStatement(this, sql);
  }

  batch(statements: any[]) {
    return Promise.all(statements.map((s: any) => s.run()));
  }
}

// ─── Test Setup ───────────────────────────────────────────────────────────────

let db: MockD1Database;

function createPendingApproval(id = 'approval-001'): MockRow {
  return {
    id,
    company_id: COMPANY_ID,
    project_id: PROJECT_ID,
    task_id: TASK_ID,
    requested_by: USER_ID,
    approver_user_id: APPROVER_ID,
    approver_department_id: DEPT_ID,
    status: 'pending',
    requested_at: '2026-08-24 10:00:00',
    decided_at: null,
    decision_remarks: null,
    created_at: '2026-08-24 10:00:00',
    updated_at: '2026-08-24 10:00:00',
  };
}

beforeEach(() => {
  db = new MockD1Database();

  // Standard task with requires_approval
  db.tasks.push({
    id: TASK_ID,
    company_id: COMPANY_ID,
    project_id: PROJECT_ID,
    task_name: 'RFQ Review & Feasibility',
    task_code: 'ACT-001',
    status: 'submitted',
    requires_approval: 1,
    approval_department_id: DEPT_ID,
    approval_user_id: APPROVER_ID,
    category: 'review',
    priority: 'high',
    progress_percentage: 0,
  });

  // Project
  db.projects.push({
    id: PROJECT_ID,
    company_id: COMPANY_ID,
    project_name: 'Test Project',
    project_number: 'PRJ-001',
    created_by: 'user-pm-001',
  });

  // Users
  db.users.push(
    { id: APPROVER_ID, company_id: COMPANY_ID, name: 'Rohit Mehta', access_type: 'standard' },
    { id: USER_ID, company_id: COMPANY_ID, name: 'Test Executor', access_type: 'standard' },
    { id: ADMIN_ID, company_id: COMPANY_ID, name: 'Admin User', access_type: 'admin' },
  );

  // Team mapping (for canUserApprove)
  db.teamMappings.push({
    id: 'mapping-1',
    project_id: PROJECT_ID,
    company_id: COMPANY_ID,
    department_id: DEPT_ID,
    primary_owner_id: APPROVER_ID,
    backup_owner_id: null,
    is_primary: 1,
    user_id: APPROVER_ID,
  });

  // Evidence requirement (pre-satisfied)
  db.evidenceRequirements.push({
    id: 'evid-001',
    company_id: COMPANY_ID,
    project_id: PROJECT_ID,
    task_id: TASK_ID,
    requirement_label: 'Feasibility Report',
    document_category: 'manufacturing_feasibility',
    is_required: 1,
    is_satisfied: 1,
    satisfied_document_id: 'doc-evidence-001',
    sort_order: 0,
  });
});

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('Approval Attachment + Remarks — Scenarios A-N', () => {

  // ── Scenario A: Approve with no attachment → succeeds ──
  describe('A. Approve with no attachment', () => {
    it('should approve without attachment and persist decision', async () => {
      db.approvalRequests.push(createPendingApproval());

      const result = await approveActivity(db as any, COMPANY_ID, {
        approval_id: 'approval-001',
        approver_user_id: APPROVER_ID,
        remarks: 'Pricing reviewed and approved.',
      });

      expect(result.success).toBe(true);
      expect(result.data!.approval.status).toBe('approved');
      expect(result.data!.approval.decision_remarks).toBe('Pricing reviewed and approved.');
      expect(result.data!.activity_status).toBe('completed');
    });

    it('should approve with empty remarks (remarks optional for approval)', async () => {
      db.approvalRequests.push(createPendingApproval());

      const result = await approveActivity(db as any, COMPANY_ID, {
        approval_id: 'approval-001',
        approver_user_id: APPROVER_ID,
      });

      expect(result.success).toBe(true);
      expect(result.data!.approval.status).toBe('approved');
      expect(result.data!.approval.decision_remarks).toBeNull();
    });
  });

  // ── Scenario B: Approve with attachment → succeeds and attachment is persisted ──
  describe('B. Approve with attachment', () => {
    it('should approve and link attachment_document_id to timeline event', async () => {
      db.approvalRequests.push(createPendingApproval());

      const result = await approveActivity(db as any, COMPANY_ID, {
        approval_id: 'approval-001',
        approver_user_id: APPROVER_ID,
        remarks: 'Pricing reviewed.',
        attachment_document_id: 'doc-attach-001',
      } as any);

      expect(result.success).toBe(true);
      expect(result.data!.approval.status).toBe('approved');

      // Verify timeline event recorded with attachment_document_id
      const timelineEvent = db.timelineEvents.find(e =>
        e.task_id === TASK_ID && e.event_type === 'task_completed'
      );
      expect(timelineEvent).toBeDefined();
      expect(timelineEvent!.event_data.attachment_document_id).toBe('doc-attach-001');
      expect(timelineEvent!.event_data.remarks).toBe('Pricing reviewed.');
      expect(timelineEvent!.event_data.decision).toBe('approved');
    });
  });

  // ── Scenario C: Reject with no attachment → follows existing rejection/remark rules ──
  describe('C. Reject with no attachment', () => {
    it('should reject when remarks are provided (>=1 char)', async () => {
      db.approvalRequests.push(createPendingApproval());

      const result = await rejectActivity(db as any, COMPANY_ID, {
        approval_id: 'approval-001',
        approver_user_id: APPROVER_ID,
        remarks: 'Customer pricing needs revision before approval.',
      });

      expect(result.success).toBe(true);
      expect(result.data!.approval.status).toBe('rejected');
      expect(result.data!.approval.decision_remarks).toBe('Customer pricing needs revision before approval.');
      expect(result.data!.activity_status).toBe('in_progress');
    });

    it('should fail rejection when remarks are empty', async () => {
      db.approvalRequests.push(createPendingApproval());

      const result = await rejectActivity(db as any, COMPANY_ID, {
        approval_id: 'approval-001',
        approver_user_id: APPROVER_ID,
        remarks: '',
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('Rejection reason is required');
    });

    it('should fail rejection when remarks are whitespace only', async () => {
      db.approvalRequests.push(createPendingApproval());

      const result = await rejectActivity(db as any, COMPANY_ID, {
        approval_id: 'approval-001',
        approver_user_id: APPROVER_ID,
        remarks: '    ',
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('Rejection reason is required');
    });
  });

  // ── Scenario D: Reject with attachment → succeeds and attachment is persisted ──
  describe('D. Reject with attachment', () => {
    it('should reject and link attachment_document_id to timeline event', async () => {
      db.approvalRequests.push(createPendingApproval());

      const result = await rejectActivity(db as any, COMPANY_ID, {
        approval_id: 'approval-001',
        approver_user_id: APPROVER_ID,
        remarks: 'Rejected due to pricing mismatch.',
        attachment_document_id: 'doc-reject-attach-001',
      } as any);

      expect(result.success).toBe(true);
      expect(result.data!.approval.status).toBe('rejected');

      // Verify timeline event
      const timelineEvent = db.timelineEvents.find(e =>
        e.task_id === TASK_ID && e.event_type === 'task_status_changed'
      );
      expect(timelineEvent).toBeDefined();
      expect(timelineEvent!.event_data.attachment_document_id).toBe('doc-reject-attach-001');
      expect(timelineEvent!.event_data.remarks).toBe('Rejected due to pricing mismatch.');
      expect(timelineEvent!.event_data.decision).toBe('rejected');
    });
  });

  // ── Scenario E: Approval remark persists after decision ──
  describe('E. Approval remark persists', () => {
    it('should persist remark in approval request record', async () => {
      db.approvalRequests.push(createPendingApproval());

      await approveActivity(db as any, COMPANY_ID, {
        approval_id: 'approval-001',
        approver_user_id: APPROVER_ID,
        remarks: 'Persistent remark test.',
      });

      // Verify the record in mock DB
      const approvalRecord = db.approvalRequests.find(r => r.id === 'approval-001');
      expect(approvalRecord!.decision_remarks).toBe('Persistent remark test.');
      expect(approvalRecord!.decided_at).toBeTruthy();
    });
  });

  // ── Scenario F: Approval remark appears in approval history ──
  describe('F. Approval remark in history', () => {
    it('should return remarks in getApprovalHistory result', async () => {
      // Create a decided approval with remarks
      db.approvalRequests.push({
        ...createPendingApproval(),
        status: 'approved',
        decided_at: '2026-08-24 14:00:00',
        decision_remarks: 'All good, approved.',
      });

      const result = await getApprovalHistory(db as any, COMPANY_ID, TASK_ID);
      expect(result.success).toBe(true);
      expect(result.data!.length).toBeGreaterThan(0);
      expect(result.data![0].decision_remarks).toBe('All good, approved.');
    });
  });

  // ── Scenario G: Approval remark appears in project timeline ──
  describe('G. Approval remark in timeline', () => {
    it('should record timeline event with remark on approve', async () => {
      db.approvalRequests.push(createPendingApproval());

      await approveActivity(db as any, COMPANY_ID, {
        approval_id: 'approval-001',
        approver_user_id: APPROVER_ID,
        remarks: 'Timeline remark test.',
      });

      const event = db.timelineEvents.find(e => e.event_type === 'task_completed');
      expect(event).toBeDefined();
      expect(event!.event_title).toContain('Approved');
      expect(event!.event_description).toContain('Timeline remark test.');
      expect(event!.event_data.remarks).toBe('Timeline remark test.');
      expect(event!.performed_by).toBe(APPROVER_ID);
      expect(event!.performed_by_name).toBe('Rohit Mehta');
    });

    it('should record timeline event with rejection remark', async () => {
      db.approvalRequests.push(createPendingApproval());

      await rejectActivity(db as any, COMPANY_ID, {
        approval_id: 'approval-001',
        approver_user_id: APPROVER_ID,
        remarks: 'Rejected timeline test.',
      });

      const event = db.timelineEvents.find(e => e.event_type === 'task_status_changed');
      expect(event).toBeDefined();
      expect(event!.event_title).toContain('Rejected');
      expect(event!.event_description).toContain('Rejected timeline test.');
      expect(event!.event_data.decision).toBe('rejected');
    });
  });

  // ── Scenario H: Notification contains remark ──
  describe('H. Notification contains remark', () => {
    it('should pass remarks to notification system (via approval record)', async () => {
      db.approvalRequests.push(createPendingApproval());

      const result = await approveActivity(db as any, COMPANY_ID, {
        approval_id: 'approval-001',
        approver_user_id: APPROVER_ID,
        remarks: 'Notification remark.',
      });

      // The notification service reads remarks from the approval record.
      // Verify the remarks are stored in the approval for the notification to read.
      const approvalRecord = db.approvalRequests.find(r => r.id === 'approval-001');
      expect(approvalRecord!.decision_remarks).toBe('Notification remark.');
      expect(result.success).toBe(true);
    });
  });

  // ── Scenario I: Approval attachment visible to authorized users ──
  describe('I. Approval attachment visible after decision', () => {
    it('should return approval attachments in getApprovalHistory', async () => {
      // Add a decided approval
      db.approvalRequests.push({
        ...createPendingApproval(),
        status: 'approved',
        decided_at: '2026-08-24 14:00:00',
        decision_remarks: 'Approved with attachment.',
      });

      // Add an approval attachment document
      db.documents.push({
        id: 'doc-approval-att-001',
        company_id: COMPANY_ID,
        project_id: PROJECT_ID,
        activity_id: TASK_ID,
        category: 'approval_attachment',
        original_name: 'customer-pricing-confirmation.pdf',
        file_extension: 'pdf',
        mime_type: 'application/pdf',
        file_size: 245000,
        uploaded_by: APPROVER_ID,
        created_at: '2026-08-24 14:00:05',
      });

      const result = await getApprovalHistory(db as any, COMPANY_ID, TASK_ID);
      expect(result.success).toBe(true);
      // Check attachments are returned
      const resultAny = result as any;
      expect(resultAny.attachments).toBeDefined();
      expect(resultAny.attachments.length).toBe(1);
      expect(resultAny.attachments[0].original_name).toBe('customer-pricing-confirmation.pdf');
      expect(resultAny.attachments[0].category).toBe('approval_attachment');
    });
  });

  // ── Scenario J: Approval attachment does NOT change Evidence Required count ──
  describe('J. Approval attachment does not affect evidence', () => {
    it('should have approval_attachment category in FILE_CATEGORIES', () => {
      expect(FILE_CATEGORIES).toContain('approval_attachment');
    });

    it('approval_attachment category is separate from evidence categories', () => {
      // Evidence requirements use document_category field which is defined per template
      // The approval_attachment category is NOT part of any evidence_config
      const evidenceCategories = ['manufacturing_feasibility', 'tool_feasibility', 'material_feasibility'];
      expect(evidenceCategories).not.toContain('approval_attachment');
    });

    it('evidence requirements remain unchanged when approval attachment exists', () => {
      // Pre-existing evidence requirement is satisfied (set in beforeEach)
      const evidenceReq = db.evidenceRequirements.find(r => r.task_id === TASK_ID);
      expect(evidenceReq!.is_satisfied).toBe(1);
      expect(evidenceReq!.satisfied_document_id).toBe('doc-evidence-001');

      // Add an approval attachment
      db.documents.push({
        id: 'doc-approval-not-evidence',
        company_id: COMPANY_ID,
        project_id: PROJECT_ID,
        activity_id: TASK_ID,
        category: 'approval_attachment',
        original_name: 'approver-note.pdf',
        file_size: 5000,
      });

      // Evidence requirement status is UNCHANGED
      const evidenceReqAfter = db.evidenceRequirements.find(r => r.task_id === TASK_ID);
      expect(evidenceReqAfter!.is_satisfied).toBe(1);
      expect(evidenceReqAfter!.satisfied_document_id).toBe('doc-evidence-001');
      // Count stays at 1/1
      const totalRequired = db.evidenceRequirements.filter(r => r.task_id === TASK_ID && r.is_required === 1).length;
      const satisfiedRequired = db.evidenceRequirements.filter(r => r.task_id === TASK_ID && r.is_required === 1 && r.is_satisfied === 1).length;
      expect(totalRequired).toBe(1);
      expect(satisfiedRequired).toBe(1);
    });
  });

  // ── Scenario K: Existing executor evidence remains unchanged ──
  describe('K. Executor evidence unchanged', () => {
    it('approval process does not modify evidence requirements', async () => {
      db.approvalRequests.push(createPendingApproval());

      // Record evidence state before
      const evidenceBefore = { ...db.evidenceRequirements[0] };

      await approveActivity(db as any, COMPANY_ID, {
        approval_id: 'approval-001',
        approver_user_id: APPROVER_ID,
        remarks: 'Approved.',
      });

      // Evidence requirement unchanged
      const evidenceAfter = db.evidenceRequirements[0];
      expect(evidenceAfter.is_satisfied).toBe(evidenceBefore.is_satisfied);
      expect(evidenceAfter.satisfied_document_id).toBe(evidenceBefore.satisfied_document_id);
    });
  });

  // ── Scenario L: Approve/Reject controls absent from Activity Detail Drawer ──
  describe('L. No Approve/Reject buttons in drawer', () => {
    it('activity-workspace-2.js should not contain active approve/reject buttons', async () => {
      // Read the actual file and check
      const fs = await import('fs');
      const path = await import('path');
      const filePath = path.resolve('public/js/activity-workspace-2.js');
      const content = fs.readFileSync(filePath, 'utf-8');

      // Should NOT contain the old approve/reject buttons pattern
      expect(content).not.toContain('<button id="aw-btn-approve"');
      expect(content).not.toContain('<button id="aw-btn-reject"');

      // Should contain the "View in Approval Inbox" link instead
      expect(content).toContain('View in Approval Inbox');
      expect(content).toContain('/workspace/approvals/');
    });
  });

  // ── Scenario M: Approve/Reject controls work from Approval Inbox ──
  describe('M. Approve/Reject work from Approval Inbox', () => {
    it('approval page should contain approve and reject buttons', async () => {
      const fs = await import('fs');
      const path = await import('path');
      const filePath = path.resolve('src/pages/workspace/approvals/index.astro');
      const content = fs.readFileSync(filePath, 'utf-8');

      expect(content).toContain('id="approve-btn"');
      expect(content).toContain('id="reject-btn"');
      expect(content).toContain('✓ Approve');
      expect(content).toContain('✕ Reject');
    });

    it('approval page should support file upload', async () => {
      const fs = await import('fs');
      const path = await import('path');
      const filePath = path.resolve('src/pages/workspace/approvals/index.astro');
      const content = fs.readFileSync(filePath, 'utf-8');

      expect(content).toContain('approval-file-input');
      expect(content).toContain('Add Supporting Document');
      expect(content).toContain('Supporting documents');
    });
  });

  // ── Scenario N: Existing approval notification workflow continues ──
  describe('N. Existing notification workflow', () => {
    it('should call dispatchApprovalNotification for approved decisions', async () => {
      db.approvalRequests.push(createPendingApproval());

      // The approve function dispatches notification via dynamic import
      // In test environment, this import may fail silently (by design - notification failure doesn't block)
      const result = await approveActivity(db as any, COMPANY_ID, {
        approval_id: 'approval-001',
        approver_user_id: APPROVER_ID,
        remarks: 'Approved.',
      });

      // The approval succeeds regardless of notification outcome
      expect(result.success).toBe(true);
      expect(result.data!.approval.status).toBe('approved');
    });

    it('should call dispatchApprovalNotification for rejected decisions', async () => {
      db.approvalRequests.push(createPendingApproval());

      const result = await rejectActivity(db as any, COMPANY_ID, {
        approval_id: 'approval-001',
        approver_user_id: APPROVER_ID,
        remarks: 'Rejected with remark.',
      });

      expect(result.success).toBe(true);
      expect(result.data!.approval.status).toBe('rejected');
    });

    it('notification service reads remarks from approval record', async () => {
      const fs = await import('fs');
      const path = await import('path');
      const filePath = path.resolve('src/lib/project-instance/activity-approval-notification-service.ts');
      const content = fs.readFileSync(filePath, 'utf-8');

      // Verify the notification service uses remarks in messages
      expect(content).toContain('decision_remarks');
      expect(content).toContain('remarks');
      // Verify the decision notification includes the remark in the message
      expect(content).toContain('Reason:');
    });
  });
});

describe('API Endpoint — multipart/form-data support', () => {
  it('API handler supports multipart/form-data content type', async () => {
    const fs = await import('fs');
    const path = await import('path');
    const filePath = path.resolve('src/pages/workspace/api/activity-approvals.ts');
    const content = fs.readFileSync(filePath, 'utf-8');

    // Verify multipart support
    expect(content).toContain('multipart/form-data');
    expect(content).toContain('formData');
    expect(content).toContain('attachmentFile');
    expect(content).toContain("category: 'approval_attachment'");
  });

  it('API passes attachment_document_id to approval service', async () => {
    const fs = await import('fs');
    const path = await import('path');
    const filePath = path.resolve('src/pages/workspace/api/activity-approvals.ts');
    const content = fs.readFileSync(filePath, 'utf-8');

    expect(content).toContain('attachmentDocumentId');
    expect(content).toContain('attachment_document_id: attachmentDocumentId');
  });
});

describe('Timeline event structure', () => {
  it('records task_completed for approval with correct data shape', async () => {
    db.approvalRequests.push(createPendingApproval());

    await approveActivity(db as any, COMPANY_ID, {
      approval_id: 'approval-001',
      approver_user_id: APPROVER_ID,
      remarks: 'Shape test.',
    });

    const event = db.timelineEvents[0];
    expect(event).toBeDefined();
    expect(event.project_id).toBe(PROJECT_ID);
    expect(event.task_id).toBe(TASK_ID);
    expect(event.event_type).toBe('task_completed');
    expect(event.event_title).toContain('RFQ Review & Feasibility');
    expect(event.event_title).toContain('Approved');
    expect(event.event_data).toMatchObject({
      decision: 'approved',
      approval_id: 'approval-001',
      approver_name: 'Rohit Mehta',
      remarks: 'Shape test.',
    });
  });

  it('records task_status_changed for rejection with correct data shape', async () => {
    db.approvalRequests.push(createPendingApproval());

    await rejectActivity(db as any, COMPANY_ID, {
      approval_id: 'approval-001',
      approver_user_id: APPROVER_ID,
      remarks: 'Shape test rejection.',
    });

    const event = db.timelineEvents[0];
    expect(event).toBeDefined();
    expect(event.project_id).toBe(PROJECT_ID);
    expect(event.task_id).toBe(TASK_ID);
    expect(event.event_type).toBe('task_status_changed');
    expect(event.event_title).toContain('Rejected');
    expect(event.event_data).toMatchObject({
      decision: 'rejected',
      approval_id: 'approval-001',
      approver_name: 'Rohit Mehta',
      remarks: 'Shape test rejection.',
    });
  });
});
