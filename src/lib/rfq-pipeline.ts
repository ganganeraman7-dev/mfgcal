/**
 * RFQ Pipeline stage progression rules (SaaS-Ready).
 * No hardcoded review departments. Parallel reviews are dynamic from DB.
 */

export const PIPELINE_STAGES = [
  'new',
  'reviewing',
  'parallel_review',
  'consolidation',
  'costing',
  'management_review',
  'quote_ready',
  'quote_sent',
  'won',
  'lost',
  'cancelled',
  'archived',
] as const;

export type PipelineStage = typeof PIPELINE_STAGES[number];

const TERMINAL: PipelineStage[] = ['won', 'lost', 'cancelled', 'archived'];

// Transitions are derived from the single-source Workflow Ownership Matrix.
import { WORKFLOW_MATRIX, STAGE_ALIASES as MATRIX_STAGE_ALIASES } from './workflow/ownership-matrix';

const VALID_TRANSITIONS: Record<PipelineStage, PipelineStage[]> = Object.fromEntries(
  PIPELINE_STAGES.map((s) => [s, (WORKFLOW_MATRIX[s]?.next ?? []) as PipelineStage[]])
) as Record<PipelineStage, PipelineStage[]>;

export function canTransition(from: string, to: string): boolean {
  return VALID_TRANSITIONS[from as PipelineStage]?.includes(to as PipelineStage) ?? false;
}

export function requiresCostingValidation(from: string, to: string): boolean {
  return from === 'costing' && to === 'quote_ready';
}

export function requiresManagementApproval(from: string, to: string): boolean {
  return from === 'management_review' && to === 'quote_ready';
}

export function isRejection(from: string, to: string): boolean {
  return from === 'management_review' && to === 'costing';
}

export function requiresParallelReviewCompletion(from: string, to: string): boolean {
  return from === 'parallel_review' && to === 'consolidation';
}

export function isTerminal(status: string): boolean {
  return TERMINAL.includes(status as PipelineStage);
}

export function getStageIndex(status: string): number {
  return PIPELINE_STAGES.indexOf(status as PipelineStage);
}

export function getNextStages(current: string): PipelineStage[] {
  return VALID_TRANSITIONS[current as PipelineStage] || [];
}

export const BACKWARD_MSG = "RFQs can only move forward in the pipeline. Use Reopen RFQ if a previous stage is required.";

export const STAGE_LABELS: Record<PipelineStage, string> = Object.fromEntries(
  PIPELINE_STAGES.map((s) => [s, WORKFLOW_MATRIX[s]?.label ?? s])
) as Record<PipelineStage, string>;

/**
 * Legacy / refactor-era status values mapped onto the canonical pipeline stage,
 * so every surface (list, detail, dashboard, timeline, queue) renders the SAME label.
 * Sourced from the single Workflow Ownership Matrix.
 */
const STAGE_ALIASES: Record<string, PipelineStage> = MATRIX_STAGE_ALIASES as Record<string, PipelineStage>;

/**
 * SINGLE SOURCE OF TRUTH for the human-readable workflow stage label.
 * All pages MUST use this so the same RFQ always shows the same stage everywhere.
 */
export function getStageLabel(status: string | null | undefined): string {
  if (!status) return '—';
  const canonical = (STAGE_ALIASES[status] || status) as PipelineStage;
  return STAGE_LABELS[canonical] || status.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export const STAGE_COLORS: Record<PipelineStage, string> = {
  new: 'bg-blue-500/15 text-blue-400',
  reviewing: 'bg-indigo-500/15 text-indigo-400',
  parallel_review: 'bg-purple-500/15 text-purple-400',
  consolidation: 'bg-violet-500/15 text-violet-400',
  costing: 'bg-amber-500/15 text-amber-400',
  management_review: 'bg-orange-500/15 text-orange-400',
  quote_ready: 'bg-cyan-500/15 text-cyan-400',
  quote_sent: 'bg-teal-500/15 text-teal-400',
  won: 'bg-success/15 text-success',
  lost: 'bg-danger/15 text-danger',
  cancelled: 'bg-gray-500/15 text-gray-400',
  archived: 'bg-gray-500/10 text-gray-500',
};

export interface StatusLogEntry {
  rfq_id: string;
  old_status: string;
  new_status: string;
  user_id: string;
  reason: string;
  created_at?: string;
}

/** Generate auto RFQ number: RFQ-YYYY-MM-XXXX */
export async function generateRfqNumber(db: D1Database, companyId: string): Promise<string> {
  const now = new Date(Date.now() + 5.5 * 3600_000);
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const key = `${year}-${month}`;

  const row = await db.prepare(
    `SELECT last_seq FROM rfq_number_seq WHERE company_id = ? AND year_month = ?`
  ).bind(companyId, key).first<{ last_seq: number }>();

  const next = (row?.last_seq ?? 0) + 1;

  if (row) {
    await db.prepare(`UPDATE rfq_number_seq SET last_seq = ? WHERE company_id = ? AND year_month = ?`)
      .bind(next, companyId, key).run();
  } else {
    await db.prepare(`INSERT INTO rfq_number_seq (company_id, year_month, last_seq) VALUES (?, ?, ?)`)
      .bind(companyId, key, next).run();
  }

  return `RFQ-${year}-${month}-${String(next).padStart(4, '0')}`;
}

/**
 * Check if all department reviews are complete for an RFQ.
 * Dynamic — queries rfq_department_tasks table, not a hardcoded list.
 */
export async function areParallelReviewsComplete(db: D1Database, rfqId: string): Promise<{ complete: boolean; pending: string[] }> {
  const { results } = await db.prepare(
    `SELECT dt.status, d.department_name FROM rfq_department_tasks dt JOIN departments d ON dt.department_id = d.id WHERE dt.rfq_id = ?`
  ).bind(rfqId).all<{ status: string; department_name: string }>();

  if (!results || results.length === 0) return { complete: false, pending: ['No reviews initialized'] };

  const pending = results
    .filter(r => r.status !== 'completed')
    .map(r => r.department_name);

  return { complete: pending.length === 0, pending };
}

// ============================================================
// OWNER MAP (status → department label) — derived from the matrix
// ============================================================

export const OWNER_MAP: Record<string, string> = Object.fromEntries(
  PIPELINE_STAGES.map((s) => [s, WORKFLOW_MATRIX[s]?.ownerLabel ?? 'Unknown'])
);

// ============================================================
// FULL WORKFLOW TRANSITION (with all side effects)
// ============================================================

export interface TransitionResult {
  success: boolean;
  error?: string;
}

/**
 * Advance RFQ workflow status with full side effects:
 * - Validates transition is legal
 * - For parallel_review: validates all dept tasks are complete before allowing consolidation
 * - For reviewing → parallel_review: initializes department tasks
 * - Logs activity and audit trail
 * - Creates notifications
 */
export async function advanceWorkflow(
  db: D1Database,
  rfqId: string,
  fromStatus: string,
  toStatus: string,
  userId: string,
  companyId: string
): Promise<TransitionResult> {
  if (!canTransition(fromStatus, toStatus)) {
    return { success: false, error: 'Invalid status transition.' };
  }

  // Block parallel_review → consolidation if parallel tasks are not all complete
  if (fromStatus === 'parallel_review' && toStatus === 'consolidation') {
    const { complete, pending } = await areParallelReviewsComplete(db, rfqId);
    if (!complete) {
      return { success: false, error: `Cannot advance: pending reviews from ${pending.join(', ')}` };
    }
  }

  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const stmts: D1PreparedStatement[] = [
    db.prepare("UPDATE rfqs SET status = ?, updated_at = ? WHERE id = ? AND company_id = ?")
      .bind(toStatus, ts, rfqId, companyId),
    db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description, metadata) VALUES (?, ?, 'status_changed', 'rfq', ?, ?, ?)")
      .bind(crypto.randomUUID(), userId, rfqId, `Workflow: ${STAGE_LABELS[fromStatus as PipelineStage] || fromStatus} → ${STAGE_LABELS[toStatus as PipelineStage] || toStatus}`, JSON.stringify({ from: fromStatus, to: toStatus, owner: OWNER_MAP[toStatus] || 'Unknown' })),
  ];
  // rfq_status_history is non-critical — log separately after the main batch succeeds
  const statusHistoryStmt = db.prepare("INSERT INTO rfq_status_history (id, company_id, rfq_id, old_status, new_status, changed_by, change_reason, changed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(crypto.randomUUID(), companyId, rfqId, fromStatus, toStatus, userId, `Workflow advanced: ${fromStatus} → ${toStatus}`, ts);

  // Entering Department Review (parallel_review): require department assignments,
  // resolve an owner per department from PROJECT TEAM MAPPING, and create tasks.
  // Emails are queued immediately so each assignee is notified right away.
  if (toStatus === 'parallel_review') {
    const existing = await db.prepare(
      "SELECT COUNT(*) as cnt FROM rfq_department_tasks WHERE rfq_id = ? AND company_id = ?"
    ).bind(rfqId, companyId).first<{ cnt: number }>();

    if (!existing || existing.cnt === 0) {
      // Resolve the RFQ's project_id (needed for project_team_mappings lookup).
      const rfqRow = await db.prepare(
        "SELECT project_id, rfq_number, customer_id FROM rfqs WHERE id = ? AND company_id = ?"
      ).bind(rfqId, companyId).first<{ project_id: string | null; rfq_number: string; customer_id: string | null }>();
      const projectId = rfqRow?.project_id || null;
      const rfqNumber = rfqRow?.rfq_number || rfqId;

      // Load department targets that are PARALLEL REVIEW departments in the template.
      // Dynamic: checks workflow_template_steps.is_parallel to filter only parallel departments.
      // Matches by department_name (case-insensitive) since department IDs in template steps
      // may differ from department IDs in the departments table (seeded at different times).
      const targets = await db.prepare(
        `SELECT t.department_id, t.target_date, d.department_name, d.department_code
         FROM rfq_department_targets t
         JOIN departments d ON t.department_id = d.id
         WHERE t.rfq_id = ? AND t.company_id = ?
           AND EXISTS (
             SELECT 1 FROM workflow_template_steps wts
             JOIN workflow_templates wt ON wts.template_id = wt.id
             WHERE wt.company_id = ? AND wt.is_active = 1 AND wts.is_parallel = 1
               AND (wts.department_id = d.id OR LOWER(wts.department_name) = LOWER(d.department_name))
           )`
      ).bind(rfqId, companyId, companyId).all<{ department_id: string; target_date: string; department_name: string; department_code: string }>();

      const targetRows = targets.results || [];
      if (targetRows.length === 0) {
        return { success: false, error: 'Cannot start Department Review: select at least one department (with a target date) before sending for review.' };
      }

      // Validate: every assigned department (except Pricing/Management) must have at least 1 handoff document
      const { results: handoffDocs } = await db.prepare(
        `SELECT department_id, COUNT(*) as doc_count FROM documents
         WHERE rfq_id = ? AND company_id = ? AND source_type = 'department_handoff'
         GROUP BY department_id`
      ).bind(rfqId, companyId).all<{ department_id: string; doc_count: number }>();

      const docCountByDept: Record<string, number> = {};
      for (const row of handoffDocs || []) {
        docCountByDept[row.department_id] = row.doc_count;
      }

      // Require documents for parallel review departments only.
      // The targets query above already filters to is_parallel=1, so all targetRows are parallel depts.
      const { results: deptCodeLookup } = await db.prepare(
        `SELECT id, department_code FROM departments WHERE company_id = ?`
      ).bind(companyId).all<{ id: string; department_code: string }>();
      const deptIdToCode: Record<string, string> = {};
      for (const d of deptCodeLookup || []) { deptIdToCode[d.id] = d.department_code; }

      // All target rows ARE the parallel departments — no further filtering needed.
      const deptsWithoutDocs = targetRows.filter(t => !docCountByDept[t.department_id] || docCountByDept[t.department_id] < 1);
      if (deptsWithoutDocs.length > 0) {
        const deptNames = deptsWithoutDocs.map(t => t.department_name).join(', ');
        return { success: false, error: `Please upload at least one document for every assigned department before submitting this RFQ for parallel review. Missing documents for: ${deptNames}` };
      }

      const unassigned: string[] = [];
      const reviewStmts: D1PreparedStatement[] = [];
      const emailStmts: D1PreparedStatement[] = [];

      for (const t of targetRows) {
        // PRIMARY RESOLUTION: Project Team Mapping (primary_owner_id, fallback backup_owner_id).
        let assigneeId: string | null = null;
        let resolutionMethod = 'none';

        if (projectId) {
          const ptm = await db.prepare(
            `SELECT ptm.primary_owner_id, ptm.backup_owner_id,
                    u1.email as primary_email, u1.name as primary_name,
                    u2.email as backup_email, u2.name as backup_name
             FROM project_team_mappings ptm
             LEFT JOIN users u1 ON ptm.primary_owner_id = u1.id
             LEFT JOIN users u2 ON ptm.backup_owner_id = u2.id
             WHERE ptm.project_id = ? AND ptm.department_id = ? AND ptm.company_id = ?`
          ).bind(projectId, t.department_id, companyId).first<{
            primary_owner_id: string; backup_owner_id: string | null;
            primary_email: string | null; primary_name: string | null;
            backup_email: string | null; backup_name: string | null;
          }>();

          if (ptm) {
            // Prefer primary if active, else backup.
            const primaryActive = ptm.primary_email ? await db.prepare(
              "SELECT id FROM users WHERE id = ? AND (status IS NULL OR status = 'active')"
            ).bind(ptm.primary_owner_id).first<{ id: string }>() : null;

            if (primaryActive) {
              assigneeId = ptm.primary_owner_id;
              resolutionMethod = 'ptm_primary';
            } else if (ptm.backup_owner_id) {
              const backupActive = await db.prepare(
                "SELECT id FROM users WHERE id = ? AND (status IS NULL OR status = 'active')"
              ).bind(ptm.backup_owner_id).first<{ id: string }>();
              if (backupActive) { assigneeId = ptm.backup_owner_id; resolutionMethod = 'ptm_backup'; }
            }
          }
        }

        // FALLBACK 1: rfq_department_targets.assigned_to (set during RFQ creation from timeline).
        if (!assigneeId) {
          const targetAssignee = await db.prepare(
            "SELECT assigned_to FROM rfq_department_targets WHERE rfq_id = ? AND company_id = ? AND department_id = ? AND assigned_to IS NOT NULL"
          ).bind(rfqId, companyId, t.department_id).first<{ assigned_to: string }>();
          if (targetAssignee?.assigned_to) {
            const active = await db.prepare("SELECT id FROM users WHERE id = ? AND (status IS NULL OR status = 'active')").bind(targetAssignee.assigned_to).first<{ id: string }>();
            if (active) { assigneeId = targetAssignee.assigned_to; resolutionMethod = 'target_assigned_to'; }
          }
        }

        // FALLBACK 2: Match by access_type using the department_name → access_type convention.
        // Dynamic: derives access_type from department_name (lowercase, spaces→underscores).
        if (!assigneeId) {
          // Resolve the department info for this department_id.
          const deptInfo = await db.prepare(
            "SELECT department_code, department_name FROM departments WHERE id = ? AND company_id = ?"
          ).bind(t.department_id, companyId).first<{ department_code: string; department_name: string }>();
          if (deptInfo) {
            // Derive access_type from department_name: "Manufacturing Engineering" → "manufacturing_engineering"
            const targetAccessType = deptInfo.department_name.toLowerCase().replace(/\s+/g, '_');
            const fallback = await db.prepare(
              "SELECT id FROM users WHERE access_type = ? AND company_id = ? AND (status IS NULL OR status = 'active') ORDER BY created_at LIMIT 1"
            ).bind(targetAccessType, companyId).first<{ id: string }>();
            if (fallback) { assigneeId = fallback.id; resolutionMethod = 'access_type_fallback'; }
            // Additional fallback: match user.department against department_code or name.
            if (!assigneeId) {
              const fallback2 = await db.prepare(
                "SELECT id FROM users WHERE (department = ? OR department = ?) AND company_id = ? AND (status IS NULL OR status = 'active') ORDER BY created_at LIMIT 1"
              ).bind(deptInfo.department_code, t.department_name, companyId).first<{ id: string }>();
              if (fallback2) { assigneeId = fallback2.id; resolutionMethod = 'dept_code_fallback'; }
            }
          }
        }

        if (!assigneeId) {
          console.warn('[advanceWorkflow] No owner found for department', JSON.stringify({
            rfqId, companyId, department: t.department_name, departmentId: t.department_id,
            projectId, hasProject: !!projectId,
            resolution: 'FAILED — no PTM, no target assignee, no access_type match, no dept_code match',
          }));
          unassigned.push(t.department_name);
          continue;
        }

        console.info('[advanceWorkflow] Owner resolved', JSON.stringify({
          rfqId, department: t.department_name, assigneeId, method: resolutionMethod,
        }));

        // Resolve assignee email + name for the immediate notification email.
        const assigneeInfo = await db.prepare(
          "SELECT email, name FROM users WHERE id = ?"
        ).bind(assigneeId).first<{ email: string; name: string }>();

        const taskId = crypto.randomUUID();
        reviewStmts.push(
          db.prepare(
            "INSERT INTO rfq_department_tasks (id, company_id, rfq_id, department_id, assigned_to, assigned_by, assigned_date, target_date, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'assigned', ?, ?)"
          ).bind(taskId, companyId, rfqId, t.department_id, assigneeId, userId, ts, t.target_date, ts, ts)
        );
        reviewStmts.push(
          db.prepare(
            "UPDATE rfq_department_targets SET assigned_to = ?, status = 'assigned' WHERE rfq_id = ? AND company_id = ? AND department_id = ?"
          ).bind(assigneeId, rfqId, companyId, t.department_id)
        );
        // In-app notification
        reviewStmts.push(
          db.prepare(
            "INSERT INTO notifications (id, user_id, rfq_id, type, title, message, link, is_read, created_at) VALUES (?, ?, ?, 'task_assigned', ?, ?, ?, 0, ?)"
          ).bind(crypto.randomUUID(), assigneeId, rfqId, `Review Task Assigned: ${t.department_name}`, `You have been assigned a department review task for ${rfqNumber}.`, `/workspace/rfqs/${rfqId}/`, ts)
        );
        // Immediate email via email_queue (processed by cron or on next tick)
        if (assigneeInfo?.email) {
          const subject = `[MfgCal] Review Task Assigned: ${t.department_name} — ${rfqNumber}`;
          const html = `<p>Hi ${assigneeInfo.name || 'Team'},</p><p>You have been assigned the <strong>${t.department_name}</strong> review for <strong>${rfqNumber}</strong>.</p><p>Target date: <strong>${t.target_date}</strong></p><p><a href="https://mfgcal.com/workspace/rfqs/${rfqId}">Open RFQ →</a></p><p>— MfgCal Workflow</p>`;
          emailStmts.push(
            db.prepare(
              "INSERT INTO email_queue (id, company_id, rfq_id, recipient_email, email_type, subject, status, created_at, body_html) VALUES (?, ?, ?, ?, 'task_assigned', ?, 'pending', ?, ?)"
            ).bind(crypto.randomUUID(), companyId, rfqId, assigneeInfo.email, subject, ts, html)
          );
        }
      }

      if (unassigned.length > 0) {
        return { success: false, error: `No active owner found for: ${unassigned.join(', ')}. Configure Project Team Mapping for these departments before starting Department Review.` };
      }
      console.info('[advanceWorkflow] Department tasks created', JSON.stringify({
        rfqId, companyId, rfqNumber, departmentsCount: targetRows.length,
        departments: targetRows.map(t => t.department_name),
        tasksCreated: reviewStmts.length / 3, // Each task = INSERT + UPDATE + notification
      }));
      stmts.push(...reviewStmts, ...emailStmts);
    }
  }

  // Notify next owner when entering a sequential stage.
  // Resolve the owner from Project Team Mapping and send both in-app + email.
  const STAGE_DEPT_CODE: Record<string, string> = {
    reviewing: 'PD',
    consolidation: 'PD',
    costing: 'PRICING',
    management_review: 'MGMT',
    quote_ready: 'PRICING',
    quote_sent: 'BD',
  };

  const seqDeptCode = STAGE_DEPT_CODE[toStatus];
  if (seqDeptCode) {
    const ownerLabel = OWNER_MAP[toStatus] || 'Unknown';

    // Resolve the RFQ's project_id + rfq_number for context.
    let seqProjectId: string | null = null;
    let seqRfqNumber = rfqId;
    try {
      const rfqInfo = await db.prepare("SELECT project_id, rfq_number FROM rfqs WHERE id = ? AND company_id = ?").bind(rfqId, companyId).first<{ project_id: string | null; rfq_number: string }>();
      if (rfqInfo) { seqProjectId = rfqInfo.project_id; seqRfqNumber = rfqInfo.rfq_number || rfqId; }
    } catch {}

    // Resolve owner from project_team_mappings → fallback.
    let seqOwnerId: string | null = null;
    let seqOwnerEmail: string | null = null;
    let seqOwnerName: string | null = null;

    if (seqProjectId) {
      try {
        const dept = await db.prepare("SELECT id FROM departments WHERE company_id = ? AND department_code = ? AND is_active = 1").bind(companyId, seqDeptCode).first<{ id: string }>();
        if (dept) {
          const ptm = await db.prepare(
            "SELECT primary_owner_id, backup_owner_id FROM project_team_mappings WHERE project_id = ? AND department_id = ? AND company_id = ?"
          ).bind(seqProjectId, dept.id, companyId).first<{ primary_owner_id: string; backup_owner_id: string | null }>();
          if (ptm) {
            const primary = await db.prepare("SELECT id, email, name FROM users WHERE id = ? AND (status IS NULL OR status = 'active')").bind(ptm.primary_owner_id).first<{ id: string; email: string; name: string }>();
            if (primary) { seqOwnerId = primary.id; seqOwnerEmail = primary.email; seqOwnerName = primary.name; }
            else if (ptm.backup_owner_id) {
              const backup = await db.prepare("SELECT id, email, name FROM users WHERE id = ? AND (status IS NULL OR status = 'active')").bind(ptm.backup_owner_id).first<{ id: string; email: string; name: string }>();
              if (backup) { seqOwnerId = backup.id; seqOwnerEmail = backup.email; seqOwnerName = backup.name; }
            }
          }
        }
      } catch {}
    }

    // Fallback: first active user in that department.
    if (!seqOwnerId) {
      try {
        const deptName = ownerLabel; // Human-readable name
        const fallback = await db.prepare(
          "SELECT id, email, name FROM users WHERE company_id = ? AND (status IS NULL OR status = 'active') AND (department LIKE ? OR access_type = ?) ORDER BY created_at LIMIT 1"
        ).bind(companyId, `%${deptName}%`, seqDeptCode.toLowerCase()).first<{ id: string; email: string; name: string }>();
        if (fallback) { seqOwnerId = fallback.id; seqOwnerEmail = fallback.email; seqOwnerName = fallback.name; }
      } catch {}
    }

    // In-app notification to the resolved owner (or triggering user as fallback).
    const notifyUserId = seqOwnerId || userId;
    stmts.push(
      db.prepare(
        "INSERT INTO notifications (id, user_id, rfq_id, type, title, message, link, is_read, created_at) VALUES (?, ?, ?, 'rfq_assigned', ?, ?, ?, 0, ?)"
      ).bind(crypto.randomUUID(), notifyUserId, rfqId, `RFQ Assigned to ${ownerLabel}`, `${seqRfqNumber} — Workflow advanced to ${ownerLabel}. Action required.`, `/workspace/rfqs/${rfqId}/`, ts)
    );

    // Immediate email (only if we resolved a real owner with an email).
    if (seqOwnerEmail) {
      const subject = `[MfgCal] RFQ ${seqRfqNumber} — Action Required: ${ownerLabel}`;
      const html = `<p>Hi ${seqOwnerName || 'Team'},</p><p>RFQ <strong>${seqRfqNumber}</strong> has advanced to <strong>${ownerLabel}</strong> and requires your action.</p><p><a href="https://mfgcal.com/workspace/rfqs/${rfqId}">Open RFQ →</a></p><p>— MfgCal Workflow</p>`;
      stmts.push(
        db.prepare(
          "INSERT INTO email_queue (id, company_id, rfq_id, recipient_email, email_type, subject, status, created_at, body_html) VALUES (?, ?, ?, ?, 'rfq_assigned', ?, 'pending', ?, ?)"
        ).bind(crypto.randomUUID(), companyId, rfqId, seqOwnerEmail, subject, ts, html)
      );
    }
  }

  try {
    await db.batch(stmts);
  } catch (e: any) {
    // Structured logging — surface the real failure instead of crashing with a 500
    console.error('[advanceWorkflow] DB batch failed', JSON.stringify({
      rfqId, companyId, userId, fromStatus, toStatus,
      owner: OWNER_MAP[toStatus] || 'Unknown',
      error: e?.message || String(e),
      cause: e?.cause?.message || undefined,
    }));
    return { success: false, error: 'Failed to advance workflow. Please try again or contact support.' };
  }
  // Non-critical: log to rfq_status_history (table may not exist in older DBs)
  try { await statusHistoryStmt.run(); } catch (_) {}
  return { success: true };
}

/**
 * Auto-advance RFQ from parallel_review → consolidation when all dept tasks are complete.
 * Call this after completing a department task.
 */
export async function autoAdvanceIfParallelComplete(
  db: D1Database,
  rfqId: string,
  companyId: string,
  userId: string
): Promise<boolean> {
  const rfq = await db.prepare("SELECT status FROM rfqs WHERE id = ? AND company_id = ?")
    .bind(rfqId, companyId).first<{ status: string }>();

  if (!rfq || rfq.status !== 'parallel_review') return false;

  const { complete } = await areParallelReviewsComplete(db, rfqId);
  if (!complete) return false;

  const result = await advanceWorkflow(db, rfqId, 'parallel_review', 'consolidation', userId, companyId);
  return result.success;
}

/**
 * Initialize department review tasks for an RFQ.
 * Dynamic — reads from rfq_department_targets, not a hardcoded list.
 */
export async function initParallelReviews(db: D1Database, rfqId: string, companyId: string): Promise<void> {
  const existing = await db.prepare(
    `SELECT COUNT(*) as cnt FROM rfq_department_tasks WHERE rfq_id = ? AND company_id = ?`
  ).bind(rfqId, companyId).first<{ cnt: number }>();

  if (existing && existing.cnt > 0) return;

  const targets = await db.prepare(
    `SELECT department_id, target_date FROM rfq_department_targets WHERE rfq_id = ? AND company_id = ?`
  ).bind(rfqId, companyId).all<{ department_id: string; target_date: string }>();

  if (!targets.results || targets.results.length === 0) return;

  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const stmts = [];

  for (const t of targets.results) {
    const user = await db.prepare(
      `SELECT id FROM users WHERE department_id = ? AND company_id = ? AND is_active = 1 LIMIT 1`
    ).bind(t.department_id, companyId).first<{ id: string }>();

    if (user) {
      stmts.push(
        db.prepare(
          `INSERT INTO rfq_department_tasks (id, company_id, rfq_id, department_id, assigned_to, assigned_by, assigned_date, target_date, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'assigned', ?, ?)`
        ).bind(crypto.randomUUID(), companyId, rfqId, t.department_id, user.id, user.id, ts, t.target_date, ts, ts)
      );
    }
  }

  if (stmts.length > 0) await db.batch(stmts);
}
