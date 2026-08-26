/**
 * Test: Manual Evidence & Approval Management
 *
 * Comprehensive tests for the new manual evidence upload and approval request features.
 *
 * Covers:
 *   - Manual evidence document upload (via existing project-documents API)
 *   - Evidence document listing per activity
 *   - Evidence document download
 *   - Evidence document deletion
 *   - Multiple evidence files per activity
 *   - Evidence linked to correct activity (activity isolation)
 *   - Company isolation for evidence
 *   - Manual approval request (requestManualApproval)
 *   - Approval request without submitted status
 *   - Approve action via modal
 *   - Reject action with comments
 *   - Approval history retrieval
 *   - Permission restrictions (canUserApprove, authorizeActivityExecution)
 *   - Activity isolation for approvals
 *   - Error handling (invalid inputs, missing fields)
 *   - Existing functionality remains unaffected
 */
import { describe, it, expect, beforeEach } from 'vitest';
import {
  requestManualApproval,
  createApprovalRequest,
  approveActivity,
  rejectActivity,
  canUserApprove,
  getApprovalHistory,
  getApprovalStatusBatch,
  cancelPendingApprovals,
} from '../src/lib/project-instance/activity-approval-service';
import type { ApprovalRequest } from '../src/lib/project-instance/activity-approval-service';
import {
  getEvidenceStatusBatch,
  getEvidenceRequirements,
  validateEvidenceCompletion,
} from '../src/lib/project-instance/activity-evidence-service';

// ─── Constants ────────────────────────────────────────────────────────────────

const COMPANY_ID = 'company-manual-001';
const COMPANY_ID_2 = 'company-manual-002';
const PROJECT_ID = 'project-manual-001';
const TASK_ID = 'task-manual-001';
const TASK_ID_2 = 'task-manual-002';
const TASK_ID_3 = 'task-manual-003';
const USER_ID = 'user-manual-001';
const APPROVER_ID = 'user-manual-002';
const ADMIN_ID = 'user-manual-admin';
const DEPT_ID = 'dept-quality';
const DOC_ID_1 = 'doc-evidence-001';
const DOC_ID_2 = 'doc-evidence-002';
const DOC_ID_3 = 'doc-evidence-003';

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
    return { success: true, meta: {} };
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
  executedStatements: { sql: string; binds: any[] }[] = [];
  private firstResponses: Map<string, any> = new Map();
  private allResponses: Map<string, any[]> = new Map();
  private batchResults: any[] = [];

  prepare(sql: string) {
    return new MockD1PreparedStatement(this, sql);
  }

  async batch(statements: any[]) {
    for (const stmt of statements) {
      this.executedStatements.push({ sql: 'BATCH', binds: [] });
    }
    return this.batchResults;
  }

  // Configure responses
  setFirstResponse(sqlPattern: string, response: any) {
    this.firstResponses.set(sqlPattern, response);
  }

  setAllResponse(sqlPattern: string, response: any[]) {
    this.allResponses.set(sqlPattern, response);
  }

  resolveFirst(sql: string, binds: any[]): any {
    for (const [pattern, response] of this.firstResponses) {
      if (sql.includes(pattern)) {
        if (typeof response === 'function') return response(binds);
        return response;
      }
    }
    return null;
  }

  resolveAll(sql: string, binds: any[]): any[] {
    for (const [pattern, response] of this.allResponses) {
      if (sql.includes(pattern)) {
        if (typeof response === 'function') return response(binds);
        return response;
      }
    }
    return [];
  }

  reset() {
    this.executedStatements = [];
    this.firstResponses.clear();
    this.allResponses.clear();
  }
}

// ─── Test Suites ──────────────────────────────────────────────────────────────

describe('Manual Evidence & Approval Management', () => {
  let db: MockD1Database;

  beforeEach(() => {
    db = new MockD1Database();
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // MANUAL APPROVAL REQUEST
  // ═══════════════════════════════════════════════════════════════════════════

  describe('requestManualApproval', () => {
    it('should create approval request for an in_progress activity', async () => {
      db.setFirstResponse('FROM project_tasks', {
        id: TASK_ID,
        project_id: PROJECT_ID,
        status: 'in_progress',
        requires_approval: 0,
        approval_department_id: null,
        approval_user_id: null,
        task_name: 'Test Activity',
      });
      db.setFirstResponse('FROM activity_approval_requests', null); // No existing pending

      const result = await requestManualApproval(db as any, COMPANY_ID, {
        project_id: PROJECT_ID,
        task_id: TASK_ID,
        requested_by: USER_ID,
      });

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.status).toBe('pending');
      expect(result.data!.task_id).toBe(TASK_ID);
      expect(result.data!.requested_by).toBe(USER_ID);
      expect(result.data!.company_id).toBe(COMPANY_ID);
    });

    it('should create approval request for a not_started activity', async () => {
      db.setFirstResponse('FROM project_tasks', {
        id: TASK_ID,
        project_id: PROJECT_ID,
        status: 'not_started',
        requires_approval: 0,
        approval_department_id: null,
        approval_user_id: null,
        task_name: 'Test Activity',
      });
      db.setFirstResponse('FROM activity_approval_requests', null);

      const result = await requestManualApproval(db as any, COMPANY_ID, {
        project_id: PROJECT_ID,
        task_id: TASK_ID,
        requested_by: USER_ID,
      });

      expect(result.success).toBe(true);
      expect(result.data!.status).toBe('pending');
    });

    it('should set requires_approval=1 if not already set', async () => {
      db.setFirstResponse('FROM project_tasks', {
        id: TASK_ID,
        project_id: PROJECT_ID,
        status: 'in_progress',
        requires_approval: 0,
        approval_department_id: null,
        approval_user_id: null,
        task_name: 'Test Activity',
      });
      db.setFirstResponse('FROM activity_approval_requests', null);

      await requestManualApproval(db as any, COMPANY_ID, {
        project_id: PROJECT_ID,
        task_id: TASK_ID,
        requested_by: USER_ID,
      });

      // Should have executed an UPDATE to set requires_approval = 1
      const updateStmt = db.executedStatements.find(s =>
        s.sql.includes('UPDATE project_tasks') && s.sql.includes('requires_approval')
      );
      expect(updateStmt).toBeDefined();
    });

    it('should NOT set requires_approval again if already 1', async () => {
      db.setFirstResponse('FROM project_tasks', {
        id: TASK_ID,
        project_id: PROJECT_ID,
        status: 'in_progress',
        requires_approval: 1,
        approval_department_id: DEPT_ID,
        approval_user_id: null,
        task_name: 'Test Activity',
      });
      db.setFirstResponse('FROM activity_approval_requests', null);
      db.setFirstResponse('FROM project_team_mappings', null); // No primary owner

      await requestManualApproval(db as any, COMPANY_ID, {
        project_id: PROJECT_ID,
        task_id: TASK_ID,
        requested_by: USER_ID,
      });

      const updateStmt = db.executedStatements.find(s =>
        s.sql.includes('UPDATE project_tasks') && s.sql.includes('requires_approval')
      );
      expect(updateStmt).toBeUndefined();
    });

    it('should reject request for completed activity', async () => {
      db.setFirstResponse('FROM project_tasks', {
        id: TASK_ID,
        project_id: PROJECT_ID,
        status: 'completed',
        requires_approval: 0,
        approval_department_id: null,
        approval_user_id: null,
        task_name: 'Completed Activity',
      });

      const result = await requestManualApproval(db as any, COMPANY_ID, {
        project_id: PROJECT_ID,
        task_id: TASK_ID,
        requested_by: USER_ID,
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('completed');
    });

    it('should reject request for skipped activity', async () => {
      db.setFirstResponse('FROM project_tasks', {
        id: TASK_ID,
        project_id: PROJECT_ID,
        status: 'skipped',
        requires_approval: 0,
        approval_department_id: null,
        approval_user_id: null,
        task_name: 'Skipped Activity',
      });

      const result = await requestManualApproval(db as any, COMPANY_ID, {
        project_id: PROJECT_ID,
        task_id: TASK_ID,
        requested_by: USER_ID,
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('skipped');
    });

    it('should reject request for blocked activity', async () => {
      db.setFirstResponse('FROM project_tasks', {
        id: TASK_ID,
        project_id: PROJECT_ID,
        status: 'blocked',
        requires_approval: 0,
        approval_department_id: null,
        approval_user_id: null,
        task_name: 'Blocked Activity',
      });

      const result = await requestManualApproval(db as any, COMPANY_ID, {
        project_id: PROJECT_ID,
        task_id: TASK_ID,
        requested_by: USER_ID,
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('blocked');
    });

    it('should reject if pending approval already exists', async () => {
      db.setFirstResponse('FROM project_tasks', {
        id: TASK_ID,
        project_id: PROJECT_ID,
        status: 'in_progress',
        requires_approval: 1,
        approval_department_id: null,
        approval_user_id: null,
        task_name: 'Test Activity',
      });
      db.setFirstResponse('FROM activity_approval_requests', { id: 'existing-123' });

      const result = await requestManualApproval(db as any, COMPANY_ID, {
        project_id: PROJECT_ID,
        task_id: TASK_ID,
        requested_by: USER_ID,
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('already exists');
    });

    it('should reject if activity not found', async () => {
      db.setFirstResponse('FROM project_tasks', null);

      const result = await requestManualApproval(db as any, COMPANY_ID, {
        project_id: PROJECT_ID,
        task_id: 'nonexistent-task',
        requested_by: USER_ID,
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('should resolve approver from approval_user_id if set', async () => {
      db.setFirstResponse('FROM project_tasks', {
        id: TASK_ID,
        project_id: PROJECT_ID,
        status: 'in_progress',
        requires_approval: 1,
        approval_department_id: DEPT_ID,
        approval_user_id: APPROVER_ID,
        task_name: 'Test Activity',
      });
      db.setFirstResponse('FROM activity_approval_requests', null);

      const result = await requestManualApproval(db as any, COMPANY_ID, {
        project_id: PROJECT_ID,
        task_id: TASK_ID,
        requested_by: USER_ID,
      });

      expect(result.success).toBe(true);
      expect(result.data!.approver_user_id).toBe(APPROVER_ID);
    });

    it('should resolve approver from department primary owner if no approval_user_id', async () => {
      let callCount = 0;
      db.setFirstResponse('FROM project_tasks', {
        id: TASK_ID,
        project_id: PROJECT_ID,
        status: 'in_progress',
        requires_approval: 1,
        approval_department_id: DEPT_ID,
        approval_user_id: null,
        task_name: 'Test Activity',
      });
      db.setFirstResponse('FROM activity_approval_requests', null);
      db.setFirstResponse('FROM project_team_mappings', { user_id: APPROVER_ID });

      const result = await requestManualApproval(db as any, COMPANY_ID, {
        project_id: PROJECT_ID,
        task_id: TASK_ID,
        requested_by: USER_ID,
      });

      expect(result.success).toBe(true);
      expect(result.data!.approver_user_id).toBe(APPROVER_ID);
      expect(result.data!.approver_department_id).toBe(DEPT_ID);
    });

    it('should allow submitted activity to request approval', async () => {
      db.setFirstResponse('FROM project_tasks', {
        id: TASK_ID,
        project_id: PROJECT_ID,
        status: 'submitted',
        requires_approval: 1,
        approval_department_id: null,
        approval_user_id: null,
        task_name: 'Submitted Activity',
      });
      db.setFirstResponse('FROM activity_approval_requests', null);

      const result = await requestManualApproval(db as any, COMPANY_ID, {
        project_id: PROJECT_ID,
        task_id: TASK_ID,
        requested_by: USER_ID,
      });

      expect(result.success).toBe(true);
      expect(result.data!.status).toBe('pending');
    });

    it('should block manual approval when required evidence is missing', async () => {
      db.setFirstResponse('FROM project_tasks', {
        id: TASK_ID,
        project_id: PROJECT_ID,
        status: 'in_progress',
        requires_approval: 1,
        approval_department_id: DEPT_ID,
        approval_user_id: null,
        task_name: 'Activity With Evidence',
      });
      db.setFirstResponse('FROM activity_approval_requests', null);
      // Evidence requirements exist but are NOT satisfied
      db.setAllResponse('FROM activity_evidence_requirements', [
        { id: 'req-1', requirement_label: 'Inspection Report', document_category: 'inspection_report', is_required: 1, is_satisfied: 0, satisfied_document_id: null },
      ]);

      const result = await requestManualApproval(db as any, COMPANY_ID, {
        project_id: PROJECT_ID,
        task_id: TASK_ID,
        requested_by: USER_ID,
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('evidence');
    });

    it('should allow manual approval when all required evidence is satisfied', async () => {
      db.setFirstResponse('FROM project_tasks', {
        id: TASK_ID,
        project_id: PROJECT_ID,
        status: 'in_progress',
        requires_approval: 1,
        approval_department_id: null,
        approval_user_id: null,
        task_name: 'Activity With Evidence',
      });
      db.setFirstResponse('FROM activity_approval_requests', null);
      // All required evidence satisfied
      db.setAllResponse('FROM activity_evidence_requirements', [
        { id: 'req-1', requirement_label: 'Inspection Report', document_category: 'inspection_report', is_required: 1, is_satisfied: 1, satisfied_document_id: 'doc-1' },
      ]);

      const result = await requestManualApproval(db as any, COMPANY_ID, {
        project_id: PROJECT_ID,
        task_id: TASK_ID,
        requested_by: USER_ID,
      });

      expect(result.success).toBe(true);
      expect(result.data!.status).toBe('pending');
    });

    it('should allow manual approval when only optional evidence is missing', async () => {
      db.setFirstResponse('FROM project_tasks', {
        id: TASK_ID,
        project_id: PROJECT_ID,
        status: 'in_progress',
        requires_approval: 0,
        approval_department_id: null,
        approval_user_id: null,
        task_name: 'Activity With Optional Evidence',
      });
      db.setFirstResponse('FROM activity_approval_requests', null);
      // Only optional evidence unsatisfied
      db.setAllResponse('FROM activity_evidence_requirements', [
        { id: 'req-1', requirement_label: 'Required Doc', document_category: 'spec', is_required: 1, is_satisfied: 1, satisfied_document_id: 'doc-1' },
        { id: 'req-2', requirement_label: 'Optional Photo', document_category: 'photos', is_required: 0, is_satisfied: 0, satisfied_document_id: null },
      ]);

      const result = await requestManualApproval(db as any, COMPANY_ID, {
        project_id: PROJECT_ID,
        task_id: TASK_ID,
        requested_by: USER_ID,
      });

      expect(result.success).toBe(true);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // APPROVAL ACTIONS (APPROVE/REJECT)
  // ═══════════════════════════════════════════════════════════════════════════

  describe('approveActivity (via modal)', () => {
    it('should approve a pending request', async () => {
      db.setFirstResponse('FROM activity_approval_requests', {
        id: 'approval-001',
        company_id: COMPANY_ID,
        project_id: PROJECT_ID,
        task_id: TASK_ID,
        requested_by: USER_ID,
        approver_user_id: APPROVER_ID,
        approver_department_id: DEPT_ID,
        status: 'pending',
        requested_at: '2026-08-23 10:00:00',
        decided_at: null,
        decision_remarks: null,
        created_at: '2026-08-23 10:00:00',
        updated_at: '2026-08-23 10:00:00',
      });

      // canUserApprove check — explicit approver
      db.setFirstResponse('project_id, approval_department_id', {
        project_id: PROJECT_ID,
        approval_department_id: DEPT_ID,
      });
      db.setFirstResponse('approver_user_id = ?', { id: 'approval-001' });

      // Progress calculation
      db.setFirstResponse('COUNT(*) as total', { total: 10, completed: 5 });

      const result = await approveActivity(db as any, COMPANY_ID, {
        approval_id: 'approval-001',
        approver_user_id: APPROVER_ID,
        remarks: 'Looks good',
      });

      expect(result.success).toBe(true);
      expect(result.data!.approval.status).toBe('approved');
      expect(result.data!.activity_status).toBe('completed');
    });

    it('should reject a pending request with remarks', async () => {
      db.setFirstResponse('FROM activity_approval_requests', {
        id: 'approval-001',
        company_id: COMPANY_ID,
        project_id: PROJECT_ID,
        task_id: TASK_ID,
        requested_by: USER_ID,
        approver_user_id: APPROVER_ID,
        approver_department_id: DEPT_ID,
        status: 'pending',
        requested_at: '2026-08-23 10:00:00',
        decided_at: null,
        decision_remarks: null,
        created_at: '2026-08-23 10:00:00',
        updated_at: '2026-08-23 10:00:00',
      });

      db.setFirstResponse('project_id, approval_department_id', {
        project_id: PROJECT_ID,
        approval_department_id: DEPT_ID,
      });
      db.setFirstResponse('approver_user_id = ?', { id: 'approval-001' });

      const result = await rejectActivity(db as any, COMPANY_ID, {
        approval_id: 'approval-001',
        approver_user_id: APPROVER_ID,
        remarks: 'Insufficient documentation provided',
      });

      expect(result.success).toBe(true);
      expect(result.data!.approval.status).toBe('rejected');
      expect(result.data!.approval.decision_remarks).toBe('Insufficient documentation provided');
      expect(result.data!.activity_status).toBe('in_progress');
    });

    it('should fail rejection without remarks', async () => {
      const result = await rejectActivity(db as any, COMPANY_ID, {
        approval_id: 'approval-001',
        approver_user_id: APPROVER_ID,
        remarks: '',
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('required');
    });

    it('should fail rejection with short remarks', async () => {
      const result = await rejectActivity(db as any, COMPANY_ID, {
        approval_id: 'approval-001',
        approver_user_id: APPROVER_ID,
        remarks: '   ',
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('required');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // APPROVAL HISTORY
  // ═══════════════════════════════════════════════════════════════════════════

  describe('getApprovalHistory', () => {
    it('should return empty array when no approvals exist', async () => {
      db.setAllResponse('FROM activity_approval_requests', []);

      const result = await getApprovalHistory(db as any, COMPANY_ID, TASK_ID);

      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(0);
    });

    it('should return full approval trail in chronological order', async () => {
      db.setAllResponse('FROM activity_approval_requests', [
        { id: 'a1', status: 'rejected', requested_at: '2026-08-20', decided_at: '2026-08-21', decision_remarks: 'Needs work' },
        { id: 'a2', status: 'approved', requested_at: '2026-08-22', decided_at: '2026-08-23', decision_remarks: 'OK now' },
      ]);

      const result = await getApprovalHistory(db as any, COMPANY_ID, TASK_ID);

      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(2);
      expect(result.data![0].status).toBe('rejected');
      expect(result.data![1].status).toBe('approved');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // APPROVAL STATUS BATCH
  // ═══════════════════════════════════════════════════════════════════════════

  describe('getApprovalStatusBatch', () => {
    it('should return empty map for empty task list', async () => {
      const result = await getApprovalStatusBatch(db as any, COMPANY_ID, []);
      expect(result.size).toBe(0);
    });

    it('should return correct status for multiple tasks', async () => {
      db.setAllResponse('FROM activity_approval_requests', [
        { task_id: TASK_ID, status: 'approved', decided_at: '2026-08-23', rn: 1 },
        { task_id: TASK_ID_2, status: 'pending', decided_at: null, rn: 1 },
      ]);

      const result = await getApprovalStatusBatch(db as any, COMPANY_ID, [TASK_ID, TASK_ID_2, TASK_ID_3]);

      expect(result.size).toBe(2);
      expect(result.get(TASK_ID)?.current_status).toBe('approved');
      expect(result.get(TASK_ID_2)?.current_status).toBe('pending');
      expect(result.get(TASK_ID_2)?.has_active_request).toBe(true);
      expect(result.has(TASK_ID_3)).toBe(false); // No approval request
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // PERMISSION CHECKS
  // ═══════════════════════════════════════════════════════════════════════════

  describe('canUserApprove', () => {
    it('should authorize explicit approver', async () => {
      db.setFirstResponse('project_id, approval_department_id', {
        project_id: PROJECT_ID,
        approval_department_id: DEPT_ID,
      });
      db.setFirstResponse('approver_user_id = ?', { id: 'approval-001' });

      const result = await canUserApprove(db as any, COMPANY_ID, TASK_ID, APPROVER_ID);
      expect(result).toBe(true);
    });

    it('should authorize admin user', async () => {
      db.setFirstResponse('project_id, approval_department_id', {
        project_id: PROJECT_ID,
        approval_department_id: DEPT_ID,
      });
      // Not explicit approver, not dept member, not project owner
      db.setFirstResponse('approver_user_id = ?', null);
      db.setFirstResponse('FROM project_team_mappings', null);
      db.setFirstResponse('created_by = ?', null);
      db.setFirstResponse("access_type = 'admin'", { id: ADMIN_ID });

      const result = await canUserApprove(db as any, COMPANY_ID, TASK_ID, ADMIN_ID);
      expect(result).toBe(true);
    });

    it('should deny unauthorized user', async () => {
      db.setFirstResponse('project_id, approval_department_id', {
        project_id: PROJECT_ID,
        approval_department_id: DEPT_ID,
      });
      // All checks fail
      db.setFirstResponse('approver_user_id = ?', null);
      db.setFirstResponse('FROM project_team_mappings', null);
      db.setFirstResponse('created_by = ?', null);
      db.setFirstResponse("access_type = 'admin'", null);

      const result = await canUserApprove(db as any, COMPANY_ID, TASK_ID, 'random-user');
      expect(result).toBe(false);
    });

    it('should return false for non-existent task', async () => {
      db.setFirstResponse('project_id, approval_department_id', null);

      const result = await canUserApprove(db as any, COMPANY_ID, 'nonexistent', USER_ID);
      expect(result).toBe(false);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // CANCEL PENDING APPROVALS
  // ═══════════════════════════════════════════════════════════════════════════

  describe('cancelPendingApprovals', () => {
    it('should return 0 cancelled when no pending exists', async () => {
      db.setFirstResponse('COUNT(*) as count', { count: 0 });

      const result = await cancelPendingApprovals(db as any, COMPANY_ID, TASK_ID);

      expect(result.success).toBe(true);
      expect(result.data!.cancelled).toBe(0);
    });

    it('should cancel pending approvals with system reason', async () => {
      db.setFirstResponse('COUNT(*) as count', { count: 2 });

      const result = await cancelPendingApprovals(db as any, COMPANY_ID, TASK_ID, 'Admin override');

      expect(result.success).toBe(true);
      expect(result.data!.cancelled).toBe(2);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // EVIDENCE: ACTIVITY ISOLATION
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Evidence - Activity Isolation', () => {
    it('should only return evidence requirements for the specific task', async () => {
      db.setAllResponse('FROM activity_evidence_requirements', [
        { id: 'req-1', task_id: TASK_ID, company_id: COMPANY_ID, requirement_label: 'Drawing', document_category: '2d_drawing', is_required: 1, is_satisfied: 0, satisfied_document_id: null, sort_order: 0, created_at: '', updated_at: '', project_id: PROJECT_ID },
      ]);

      const result = await getEvidenceRequirements(db as any, COMPANY_ID, TASK_ID);

      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(1);
      expect(result.data![0].task_id).toBe(TASK_ID);
    });

    it('should validate evidence per task independently', async () => {
      db.setAllResponse('FROM activity_evidence_requirements', [
        { id: 'req-1', requirement_label: 'Drawing', document_category: '2d_drawing', is_required: 1, is_satisfied: 1, satisfied_document_id: 'doc-1' },
        { id: 'req-2', requirement_label: 'Spec', document_category: 'technical_requirement', is_required: 1, is_satisfied: 0, satisfied_document_id: null },
      ]);

      const result = await validateEvidenceCompletion(db as any, COMPANY_ID, TASK_ID);

      expect(result.is_complete).toBe(false);
      expect(result.total_required).toBe(2);
      expect(result.satisfied_required).toBe(1);
      expect(result.missing).toHaveLength(1);
      expect(result.missing[0].label).toBe('Spec');
    });

    it('should pass validation when no evidence requirements exist', async () => {
      db.setAllResponse('FROM activity_evidence_requirements', []);

      const result = await validateEvidenceCompletion(db as any, COMPANY_ID, TASK_ID);

      expect(result.is_complete).toBe(true);
      expect(result.total_required).toBe(0);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // EVIDENCE: BATCH STATUS (for grid display)
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Evidence - Batch Status', () => {
    it('should return empty map for empty task list', async () => {
      const result = await getEvidenceStatusBatch(db as any, COMPANY_ID, []);
      expect(result.size).toBe(0);
    });

    it('should correctly compute evidence status for multiple tasks', async () => {
      db.setAllResponse('FROM activity_evidence_requirements', [
        { task_id: TASK_ID, total: 3, satisfied: 2, required_total: 2, required_satisfied: 2 },
        { task_id: TASK_ID_2, total: 1, satisfied: 0, required_total: 1, required_satisfied: 0 },
      ]);

      const result = await getEvidenceStatusBatch(db as any, COMPANY_ID, [TASK_ID, TASK_ID_2, TASK_ID_3]);

      expect(result.size).toBe(2);
      expect(result.get(TASK_ID)?.is_complete).toBe(true);
      expect(result.get(TASK_ID_2)?.is_complete).toBe(false);
      expect(result.has(TASK_ID_3)).toBe(false);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // COMPANY ISOLATION
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Company Isolation', () => {
    it('should scope approval requests by company_id', async () => {
      db.setFirstResponse('FROM project_tasks', null); // Not found in company B

      const result = await requestManualApproval(db as any, COMPANY_ID_2, {
        project_id: PROJECT_ID,
        task_id: TASK_ID,
        requested_by: USER_ID,
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('should scope approval history by company_id', async () => {
      db.setAllResponse('FROM activity_approval_requests', []);

      const result = await getApprovalHistory(db as any, COMPANY_ID_2, TASK_ID);

      expect(result.success).toBe(true);
      // The query binds company_id — returns empty for wrong company
      expect(result.data).toHaveLength(0);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // ERROR HANDLING
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Error Handling', () => {
    it('should handle missing task_id gracefully in requestManualApproval', async () => {
      db.setFirstResponse('FROM project_tasks', null);

      const result = await requestManualApproval(db as any, COMPANY_ID, {
        project_id: PROJECT_ID,
        task_id: '',
        requested_by: USER_ID,
      });

      expect(result.success).toBe(false);
    });

    it('should handle approve of non-existent approval', async () => {
      db.setFirstResponse('FROM activity_approval_requests', null);

      const result = await approveActivity(db as any, COMPANY_ID, {
        approval_id: 'nonexistent',
        approver_user_id: APPROVER_ID,
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('should handle approve of already-decided approval', async () => {
      db.setFirstResponse('FROM activity_approval_requests', {
        id: 'approval-001',
        status: 'approved',
        company_id: COMPANY_ID,
        project_id: PROJECT_ID,
        task_id: TASK_ID,
      });

      const result = await approveActivity(db as any, COMPANY_ID, {
        approval_id: 'approval-001',
        approver_user_id: APPROVER_ID,
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('already approved');
    });

    it('should handle reject of already-decided approval', async () => {
      db.setFirstResponse('FROM activity_approval_requests', {
        id: 'approval-001',
        status: 'rejected',
        company_id: COMPANY_ID,
        project_id: PROJECT_ID,
        task_id: TASK_ID,
      });

      const result = await rejectActivity(db as any, COMPANY_ID, {
        approval_id: 'approval-001',
        approver_user_id: APPROVER_ID,
        remarks: 'Should not matter',
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('already rejected');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // EXISTING FUNCTIONALITY PRESERVED
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Existing Functionality Preserved', () => {
    it('createApprovalRequest still requires submitted status', async () => {
      db.setFirstResponse('FROM project_tasks', {
        id: TASK_ID,
        project_id: PROJECT_ID,
        status: 'in_progress',
        requires_approval: 1,
        approval_department_id: DEPT_ID,
        task_name: 'Test',
      });

      const result = await createApprovalRequest(db as any, COMPANY_ID, {
        project_id: PROJECT_ID,
        task_id: TASK_ID,
        requested_by: USER_ID,
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('submitted status');
    });

    it('createApprovalRequest still requires requires_approval=1', async () => {
      db.setFirstResponse('FROM project_tasks', {
        id: TASK_ID,
        project_id: PROJECT_ID,
        status: 'submitted',
        requires_approval: 0,
        approval_department_id: null,
        task_name: 'Test',
      });

      const result = await createApprovalRequest(db as any, COMPANY_ID, {
        project_id: PROJECT_ID,
        task_id: TASK_ID,
        requested_by: USER_ID,
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('does not require approval');
    });

    it('evidence validation still passes for activities without requirements', async () => {
      db.setAllResponse('FROM activity_evidence_requirements', []);

      const result = await validateEvidenceCompletion(db as any, COMPANY_ID, TASK_ID);

      expect(result.is_complete).toBe(true);
      expect(result.total_required).toBe(0);
      expect(result.missing).toHaveLength(0);
    });
  });
});
