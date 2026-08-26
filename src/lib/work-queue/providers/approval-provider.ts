/**
 * Approval Provider — Work Queue Provider for Pending Approvals
 *
 * Phase 9.5: Surfaces pending approval requests in the My Work queue.
 *
 * Scopes supported:
 *   - user: Approvals assigned to the current user (approver_user_id = userId)
 *   - company: All pending approvals in the company
 *
 * Returns UnifiedWorkItem[] with source='approval' for pending approval requests.
 */

import { env } from 'cloudflare:workers';
import type {
  UnifiedWorkItem,
  WorkSourceProvider,
  WorkScope,
  WorkQueryContext,
} from '../unified-work-item';

export const approvalProvider: WorkSourceProvider = {
  id: 'approval',
  label: 'Pending Approvals',
  priority: 5, // Higher priority than activities (10) and RFQs (20)

  supportsScope(scope: WorkScope): boolean {
    return ['user', 'team', 'department', 'company'].includes(scope);
  },

  async getWork(context: WorkQueryContext): Promise<UnifiedWorkItem[]> {
    const db = env.DB;
    if (!db) return [];

    const { company_id, user_id, scope } = context;
    if (!company_id) return [];

    // Build query based on scope
    let scopeCondition = '';
    const params: any[] = [company_id];

    if (scope === 'user' && user_id) {
      scopeCondition = 'AND aar.approver_user_id = ?';
      params.push(user_id);
    }

    const sql = `
      SELECT
        aar.id as approval_id,
        aar.task_id,
        aar.project_id,
        aar.requested_by,
        aar.requested_at,
        aar.approver_user_id,
        aar.approver_department_id,
        pt.task_name,
        pt.task_code,
        pt.priority,
        pt.planned_finish,
        pt.assigned_user_id,
        p.project_name,
        p.project_number,
        c.company_name as customer_name,
        u.name as requested_by_name,
        d.department_name as approver_department_name
      FROM activity_approval_requests aar
      JOIN project_tasks pt ON pt.id = aar.task_id
      JOIN projects p ON p.id = aar.project_id
      LEFT JOIN customers c ON p.customer_id = c.id
      LEFT JOIN users u ON u.id = aar.requested_by
      LEFT JOIN departments d ON d.id = aar.approver_department_id
      WHERE aar.company_id = ? AND aar.status = 'pending'
      ${scopeCondition}
      ORDER BY aar.requested_at ASC
      LIMIT 100
    `;

    try {
      const result = await db.prepare(sql).bind(...params).all<any>();
      const rows = result.results || [];

      return rows.map((row: any): UnifiedWorkItem => {
        const dueDate = row.planned_finish || null;
        const requestedAt = row.requested_at || '';

        return {
          id: `work_approval_${row.approval_id}`,
          source: 'approval',
          source_id: row.approval_id,
          title: `Approve: ${row.task_name}`,
          subtitle: `${row.project_name || ''} ${row.project_number ? '· ' + row.project_number : ''}`.trim(),
          description: `Submitted by ${row.requested_by_name || 'Unknown'} for approval`,
          project_name: row.project_name || null,
          project_number: row.project_number || null,
          project_id: row.project_id,
          customer_name: row.customer_name || null,
          department: row.approver_department_name || null,
          priority: row.priority || 'medium',
          status: 'pending',
          due_date: dueDate,
          started_at: requestedAt,
          created_at: requestedAt,
          age_days: requestedAt ? Math.max(0, Math.floor((Date.now() - new Date(requestedAt).getTime()) / 86400000)) : 0,
          is_overdue: dueDate ? new Date(dueDate) < new Date() : false,
          sla_badge: null,
          approval_status: 'pending',
          assigned_to_name: null,
          action_label: 'Review',
          action_href: `/workspace/projects/${row.project_id}/activities/${row.task_id}/`,
          metadata: {
            task_id: row.task_id,
            approval_id: row.approval_id,
            requested_by: row.requested_by,
            requested_by_name: row.requested_by_name,
          },
        };
      });
    } catch (err: any) {
      console.error('[ApprovalProvider] Failed to fetch approvals:', err?.message);
      return [];
    }
  },
};
