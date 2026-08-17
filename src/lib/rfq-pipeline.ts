/**
 * RFQ Pipeline stage progression rules (SaaS-Ready).
 * No hardcoded review departments. Parallel reviews are dynamic from DB.
 *
 * The Dynamic Workflow Engine in `./workflow/engine.ts` drives all transitions
 * from the template. Labels and stage definitions are still derived from the
 * Workflow Ownership Matrix for backward-compatible display.
 */

import { resolveCanonicalAccessType, SCREEN_KEY_TO_LEGACY_STATUS } from './workflow/template-service';
import {
  initializeWorkflow,
  getWorkflowState,
  isParallelGroupComplete,
  setTerminalState,
  resolveNextSteps,
  resolvePreviousStep,
  type WorkflowStep,
} from './workflow/engine';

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

// Stage labels and owner labels derived from the single-source Workflow Ownership Matrix.
import { WORKFLOW_MATRIX, STAGE_ALIASES as MATRIX_STAGE_ALIASES } from './workflow/ownership-matrix';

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

export const BACKWARD_MSG = "RFQs can only move forward in the pipeline. Use RFQ Revisions to handle customer changes.";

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
  // All companies use the Dynamic Workflow Engine (migrations 078/079 ensured this).
  return advanceWorkflowDynamic(db, rfqId, fromStatus, toStatus, userId, companyId);
}

// ============================================================
// DYNAMIC WORKFLOW ENGINE PATH (feature flag ON)
// ============================================================

/**
 * Template-driven workflow advancement.
 * Executes entirely from workflow_template_steps — no hardcoded stage names.
 *
 * This function translates the legacy `fromStatus`/`toStatus` API into
 * engine-driven step transitions. When the RFQ has no workflow_instance yet
 * (i.e., it's a new RFQ entering the engine for the first time), one is created.
 *
 * Parallel handling:
 * - When entering a parallel group, the engine stays at that group's sequence
 *   and individual department_tasks track per-department completion.
 * - When all parallel tasks complete, the engine advances past the group.
 *
 * Terminal states (won/lost/cancelled) bypass step progression entirely.
 */
async function advanceWorkflowDynamic(
  db: D1Database,
  rfqId: string,
  fromStatus: string,
  toStatus: string,
  userId: string,
  companyId: string
): Promise<TransitionResult> {
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);

  // Terminal outcomes can happen from any step
  const TERMINAL = ['won', 'lost', 'cancelled'];
  if (TERMINAL.includes(toStatus)) {
    try {
      await setTerminalState(db, rfqId, companyId, toStatus as 'won' | 'lost' | 'cancelled');
      await db.prepare(
        "INSERT INTO activity (id, user_id, type, entity_type, entity_id, description, metadata) VALUES (?, ?, 'status_changed', 'rfq', ?, ?, ?)"
      ).bind(crypto.randomUUID(), userId, rfqId, `Workflow outcome: ${toStatus}`, JSON.stringify({ from: fromStatus, to: toStatus })).run();
      try {
        await db.prepare("INSERT INTO rfq_status_history (id, company_id, rfq_id, old_status, new_status, changed_by, change_reason, changed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
          .bind(crypto.randomUUID(), companyId, rfqId, fromStatus, toStatus, userId, `Outcome: ${toStatus}`, ts).run();
      } catch (_) {}
    } catch (e: any) {
      return { success: false, error: e?.message || 'Failed to set terminal state.' };
    }
    return { success: true };
  }

  // Ensure workflow instance exists
  let state = await getWorkflowState(db, rfqId, companyId);
  if (!state) {
    // First time entering the dynamic engine — initialize from the company's template.
    // CRITICAL: If the RFQ already has a legacy status (e.g. 'reviewing'), we must
    // initialize the workflow at the MATCHING step, not at step 1. Otherwise the engine
    // thinks the RFQ is at BD and advances to PD instead of the parallel group.
    try {
      await initializeWorkflow(db, rfqId, companyId);
      state = await getWorkflowState(db, rfqId, companyId);

      // Reconcile: if fromStatus indicates the RFQ is further along than step 1,
      // fast-forward the workflow_instance to the correct position.
      if (state && fromStatus) {
        const correctStep = resolveLegacyStatusToStep(state.allSteps, fromStatus);
        if (correctStep && correctStep.id !== state.instance.current_step_id) {
          const reconcileTs = new Date().toISOString().replace('T', ' ').slice(0, 19);
          await db.prepare(
            "UPDATE workflow_instances SET current_step_id = ?, current_sequence = ?, updated_at = ? WHERE id = ?"
          ).bind(correctStep.id, correctStep.sequence, reconcileTs, state.instance.id).run();
          // Re-read state after reconciliation
          state = await getWorkflowState(db, rfqId, companyId);
        }
      }
    } catch (e: any) {
      return { success: false, error: `Failed to initialize workflow: ${e?.message}` };
    }
  }
  if (!state) return { success: false, error: 'Failed to load workflow state.' };

  const { instance, allSteps, currentStep } = state;

  // If the workflow is already terminal, block further transitions
  if (state.isTerminal) {
    return { success: false, error: 'Workflow is already in a terminal state.' };
  }

  // Determine the target step from template
  // ─── ENGINE-FIRST ARCHITECTURE ─────────────────────────────────────────────
  // The dynamic engine uses ONLY these inputs to determine the next step:
  //   1. workflow_instances.current_step_id
  //   2. workflow_instances.current_sequence
  //   3. resolveNextSteps(allSteps, current_sequence)
  //
  // Special signals from the caller:
  //   '__advance_next__' → natural forward progression (resolveNextSteps)
  //   '__go_back_one__'  → move to previous step (management reject → pricing)
  //   '__go_back_two__'  → move back two steps (management reject → PD)
  //   UUID step_id       → explicit jump to a specific step
  //   'won'/'lost'/etc.  → terminal state (handled above)
  //
  // Legacy status codes (management_review, costing, quote_ready) are NEVER used
  // to determine the next step. resolveLegacyStatusToStep() is NOT called.
  // ───────────────────────────────────────────────────────────────────────────

  let targetStep: WorkflowStep | undefined;

  if (toStatus === '__advance_next__' || toStatus === '') {
    // ─── FORWARD PROGRESSION ─────────────────────────────────────────────
    // Use resolveNextSteps() which selects by sequence > current_sequence.
    const nextSteps = resolveNextSteps(allSteps, instance.current_sequence);
    if (nextSteps.length === 0) {
      // No more steps: complete workflow
      try {
        await setTerminalState(db, rfqId, companyId, 'completed');
        await logTransition(db, companyId, rfqId, userId, fromStatus, 'completed', ts);
      } catch (e: any) {
        return { success: false, error: e?.message || 'Failed to complete workflow.' };
      }
      return { success: true };
    }
    targetStep = nextSteps[0];

  } else if (toStatus === '__go_back_one__') {
    // ─── BACKWARD: ONE STEP ──────────────────────────────────────────────
    // Used by management reject → goes back to the immediately previous step.
    const prevStep = resolvePreviousStep(allSteps, instance.current_sequence);
    if (!prevStep) {
      return { success: false, error: 'Cannot go back: already at the first step.' };
    }
    targetStep = prevStep;

  } else if (toStatus === '__go_back_two__') {
    // ─── BACKWARD: TWO STEPS ─────────────────────────────────────────────
    // Used by management send_back_pd → goes back two sequential steps.
    const prevStep = resolvePreviousStep(allSteps, instance.current_sequence);
    if (!prevStep) {
      return { success: false, error: 'Cannot go back: already at the first step.' };
    }
    const prevPrevStep = resolvePreviousStep(allSteps, prevStep.sequence);
    targetStep = prevPrevStep || prevStep; // If can't go back two, go back one

  } else if (toStatus === 'completed') {
    // ─── EXPLICIT COMPLETION ─────────────────────────────────────────────
    try {
      await setTerminalState(db, rfqId, companyId, 'completed');
      await logTransition(db, companyId, rfqId, userId, fromStatus, 'completed', ts);
    } catch (e: any) {
      return { success: false, error: e?.message || 'Failed to complete workflow.' };
    }
    return { success: true };

  } else {
    // ─── EXPLICIT STEP ID ────────────────────────────────────────────────
    // Caller passed a specific step_id (UUID). Use it directly.
    targetStep = allSteps.find(s => s.id === toStatus);

    if (!targetStep) {
      // Fallback: try matching by department_name (for explicit navigation requests)
      const normalizedTarget = toStatus.toLowerCase().replace(/[-\s]+/g, '_');
      targetStep = allSteps.find(s =>
        s.department_name.toLowerCase().replace(/\s+/g, '_') === normalizedTarget
      );
      // Guard: never resolve to current or backward step via name matching
      if (targetStep && targetStep.sequence <= instance.current_sequence) {
        // Treat as forward advancement instead
        const nextSteps = resolveNextSteps(allSteps, instance.current_sequence);
        targetStep = nextSteps.length > 0 ? nextSteps[0] : undefined;
      }
    }

    // If still not found, fall through to auto-advance (last resort)
    if (!targetStep) {
      const nextSteps = resolveNextSteps(allSteps, instance.current_sequence);
      if (nextSteps.length === 0) {
        try {
          await setTerminalState(db, rfqId, companyId, 'completed');
          await logTransition(db, companyId, rfqId, userId, fromStatus, 'completed', ts);
        } catch (e: any) {
          return { success: false, error: e?.message || 'Failed to complete workflow.' };
        }
        return { success: true };
      }
      targetStep = nextSteps[0];
    }
  }

  if (!targetStep) {
    return { success: false, error: 'Could not determine next workflow step.' };
  }

  // Validate: backward movement is only allowed via explicit __go_back_* signals
  const isExplicitBackward = toStatus === '__go_back_one__' || toStatus === '__go_back_two__';
  if (targetStep.sequence < instance.current_sequence && !isExplicitBackward) {
    return { success: false, error: 'Cannot move backward in workflow. Use a revision workflow if needed.' };
  }

  // If current step is in a parallel group, check all parallel tasks are complete first
  if (currentStep?.is_parallel === 1 && currentStep.parallel_group !== null && targetStep.sequence > currentStep.sequence) {
    const groupComplete = await isParallelGroupComplete(db, rfqId, companyId, currentStep.parallel_group);
    if (!groupComplete) {
      // Check via department_tasks (legacy parallel tracking still works)
      const { complete, pending } = await areParallelReviewsComplete(db, rfqId);
      if (!complete) {
        return { success: false, error: `Cannot advance: pending reviews from ${pending.join(', ')}` };
      }
    }
  }

  // If entering a parallel group, create department tasks
  if (targetStep.is_parallel === 1 && targetStep.parallel_group !== null) {
    const groupSteps = allSteps.filter(s => s.parallel_group === targetStep!.parallel_group);
    const existing = await db.prepare(
      "SELECT COUNT(*) as cnt FROM rfq_department_tasks WHERE rfq_id = ? AND company_id = ?"
    ).bind(rfqId, companyId).first<{ cnt: number }>();

    if (!existing || existing.cnt === 0) {
      // Create department tasks using the same logic as the legacy path
      const createResult = await createDynamicDepartmentTasks(db, rfqId, companyId, userId, groupSteps, ts);
      if (!createResult.success) {
        return { success: false, error: createResult.error };
      }
    }
  }

  // Advance the workflow instance
  const stmts: D1PreparedStatement[] = [];

  // Update workflow_instances
  stmts.push(
    db.prepare("UPDATE workflow_instances SET current_step_id = ?, current_sequence = ?, updated_at = ? WHERE id = ?")
      .bind(targetStep.id, targetStep.sequence, ts, instance.id)
  );

  // Update RFQ status to the CANONICAL PIPELINE STAGE via screen_key mapping.
  // The workflow engine uses workflow_instances.current_step_id for position truth.
  // rfqs.status is the canonical stage for display consumers (list, pipeline, dashboards).
  //
  // For parallel groups: use 'parallel_review' (represents the group, not individual step)
  // For sequential steps: map screen_key → canonical status via SCREEN_KEY_TO_LEGACY_STATUS
  const isEnteringParallel = targetStep.is_parallel === 1 && targetStep.parallel_group !== null;
  const stepStatusCode = isEnteringParallel
    ? 'parallel_review'
    : (SCREEN_KEY_TO_LEGACY_STATUS[targetStep.screen_key] || targetStep.department_name.toLowerCase().replace(/\s+/g, '_'));
  stmts.push(
    db.prepare("UPDATE rfqs SET status = ?, updated_at = ? WHERE id = ? AND company_id = ?")
      .bind(stepStatusCode, ts, rfqId, companyId)
  );

  // Activity log
  const fromLabel = currentStep?.department_name || fromStatus;
  const toLabel = isEnteringParallel ? 'Department Review' : targetStep.department_name;
  stmts.push(
    db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description, metadata) VALUES (?, ?, 'status_changed', 'rfq', ?, ?, ?)")
      .bind(crypto.randomUUID(), userId, rfqId, `Workflow: ${fromLabel} → ${toLabel}`, JSON.stringify({ from: fromStatus, to: stepStatusCode, step_id: targetStep.id, department: targetStep.department_name }))
  );

  // Notify the next step owner
  const notifyStmts = await buildStepNotifications(db, rfqId, companyId, userId, targetStep, ts);
  stmts.push(...notifyStmts);

  try {
    await db.batch(stmts);
  } catch (e: any) {
    console.error('[advanceWorkflowDynamic] DB batch failed', JSON.stringify({
      rfqId, companyId, userId, from: fromStatus, to: stepStatusCode,
      error: e?.message || String(e),
    }));
    return { success: false, error: 'Failed to advance workflow. Please try again or contact support.' };
  }

  // Non-critical: status history
  try {
    await db.prepare("INSERT INTO rfq_status_history (id, company_id, rfq_id, old_status, new_status, changed_by, change_reason, changed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(crypto.randomUUID(), companyId, rfqId, fromStatus, stepStatusCode, userId, `Workflow advanced: ${fromLabel} → ${toLabel}`, ts).run();
  } catch (_) {}

  return { success: true };
}

/**
 * Maps legacy hardcoded status codes to their equivalent template step position.
 * Used during the transition period when old UI code still sends legacy status names.
 * Once Task #11 (cleanup) removes all legacy code, this can be deleted.
 */
function resolveLegacyStatusToStep(steps: WorkflowStep[], legacyStatus: string): WorkflowStep | undefined {
  const sequential = steps.filter(s => s.is_parallel === 0);
  const parallel = steps.filter(s => s.is_parallel === 1);

  switch (legacyStatus) {
    case 'new':
    case 'rfq_received':
      return sequential[0];

    case 'reviewing':
    case 'rfq_preparation':
      return sequential[1] || sequential[0];

    case 'parallel_review':
    case 'department_reviews':
      // Return first parallel step (entering the parallel group)
      return parallel[0] || sequential[2];

    case 'consolidation':
    case 'development_consolidation': {
      // First sequential step after the parallel group
      if (parallel.length > 0) {
        const maxParallelSeq = Math.max(...parallel.map(s => s.sequence));
        return sequential.find(s => s.sequence > maxParallelSeq) || sequential[2];
      }
      return sequential[2];
    }

    case 'costing':
    case 'pricing_review': {
      // Sequential step after consolidation equivalent
      if (parallel.length > 0) {
        const maxParallelSeq = Math.max(...parallel.map(s => s.sequence));
        const postParallel = sequential.filter(s => s.sequence > maxParallelSeq);
        return postParallel[1] || postParallel[0];
      }
      return sequential[sequential.length - 3] || sequential[2];
    }

    case 'management_review': {
      // Second-to-last or last sequential step
      return sequential[sequential.length - 2] || sequential[sequential.length - 1];
    }

    case 'quote_ready': {
      // Last sequential step before the final (BD-owned) step
      return sequential[sequential.length - 2] || sequential[sequential.length - 1];
    }

    case 'quote_sent':
    case 'quote_submitted': {
      // Last sequential step (the final step in the workflow)
      return sequential[sequential.length - 1];
    }

    default:
      return undefined;
  }
}

/**
 * Create department tasks for parallel steps in the dynamic engine.
 * Mirrors the legacy parallel_review task creation logic but operates from
 * template steps instead of hardcoded department lists.
 */
async function createDynamicDepartmentTasks(
  db: D1Database,
  rfqId: string,
  companyId: string,
  userId: string,
  parallelSteps: WorkflowStep[],
  ts: string
): Promise<{ success: boolean; error?: string }> {
  // Load the RFQ context
  const rfqRow = await db.prepare(
    "SELECT project_id, rfq_number FROM rfqs WHERE id = ? AND company_id = ?"
  ).bind(rfqId, companyId).first<{ project_id: string | null; rfq_number: string }>();
  const projectId = rfqRow?.project_id || null;
  const rfqNumber = rfqRow?.rfq_number || rfqId;

  // Match template steps to actual departments in the departments table
  const stmts: D1PreparedStatement[] = [];
  const unassigned: string[] = [];

  for (const step of parallelSteps) {
    // Find the department in the company's departments table
    const dept = await db.prepare(
      "SELECT id, department_code, department_name FROM departments WHERE company_id = ? AND (id = ? OR LOWER(department_name) = LOWER(?)) AND is_active = 1 LIMIT 1"
    ).bind(companyId, step.department_id, step.department_name).first<{ id: string; department_code: string; department_name: string }>();

    if (!dept) {
      unassigned.push(step.department_name);
      continue;
    }

    // Look for a target date in rfq_department_targets
    const targetRow = await db.prepare(
      "SELECT target_date FROM rfq_department_targets WHERE rfq_id = ? AND company_id = ? AND department_id = ?"
    ).bind(rfqId, companyId, dept.id).first<{ target_date: string }>();
    const targetDate = targetRow?.target_date || new Date(Date.now() + step.duration_days * 86400000).toISOString().slice(0, 10);

    // Resolve owner: project_team_mapping → target assigned_to → access_type match
    let assigneeId: string | null = null;

    if (projectId) {
      const ptm = await db.prepare(
        "SELECT primary_owner_id, backup_owner_id FROM project_team_mappings WHERE project_id = ? AND department_id = ? AND company_id = ?"
      ).bind(projectId, dept.id, companyId).first<{ primary_owner_id: string; backup_owner_id: string | null }>();
      if (ptm) {
        const primary = await db.prepare("SELECT id FROM users WHERE id = ? AND (status IS NULL OR status = 'active')").bind(ptm.primary_owner_id).first<{ id: string }>();
        if (primary) assigneeId = primary.id;
        else if (ptm.backup_owner_id) {
          const backup = await db.prepare("SELECT id FROM users WHERE id = ? AND (status IS NULL OR status = 'active')").bind(ptm.backup_owner_id).first<{ id: string }>();
          if (backup) assigneeId = backup.id;
        }
      }
    }

    if (!assigneeId) {
      const targetAssignee = await db.prepare(
        "SELECT assigned_to FROM rfq_department_targets WHERE rfq_id = ? AND company_id = ? AND department_id = ? AND assigned_to IS NOT NULL"
      ).bind(rfqId, companyId, dept.id).first<{ assigned_to: string }>();
      if (targetAssignee?.assigned_to) {
        const active = await db.prepare("SELECT id FROM users WHERE id = ? AND (status IS NULL OR status = 'active')").bind(targetAssignee.assigned_to).first<{ id: string }>();
        if (active) assigneeId = active.id;
      }
    }

    if (!assigneeId) {
      const accessType = resolveCanonicalAccessType(step.department_name);
      const fallback = await db.prepare(
        "SELECT id FROM users WHERE access_type = ? AND company_id = ? AND (status IS NULL OR status = 'active') ORDER BY created_at LIMIT 1"
      ).bind(accessType, companyId).first<{ id: string }>();
      if (fallback) assigneeId = fallback.id;
    }

    if (!assigneeId) {
      unassigned.push(step.department_name);
      continue;
    }

    const taskId = crypto.randomUUID();
    stmts.push(
      db.prepare(
        "INSERT INTO rfq_department_tasks (id, company_id, rfq_id, department_id, assigned_to, assigned_by, assigned_date, target_date, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'assigned', ?, ?)"
      ).bind(taskId, companyId, rfqId, dept.id, assigneeId, userId, ts, targetDate, ts, ts)
    );

    // Notification
    const assigneeInfo = await db.prepare("SELECT email, name FROM users WHERE id = ?").bind(assigneeId).first<{ email: string; name: string }>();
    if (assigneeInfo) {
      stmts.push(
        db.prepare("INSERT INTO notifications (id, company_id, user_id, rfq_id, type, title, message, link, is_read, created_at) VALUES (?, ?, ?, ?, 'task_assigned', ?, ?, ?, 0, ?)")
          .bind(crypto.randomUUID(), companyId, assigneeId, rfqId, `Review Task: ${dept.department_name}`, `You have been assigned a review task for ${rfqNumber}.`, `/workspace/rfqs/${rfqId}/`, ts)
      );
      if (assigneeInfo.email) {
        const subject = `[MfgCal] Review Task: ${dept.department_name} — ${rfqNumber}`;
        const html = `<p>Hi ${assigneeInfo.name || 'Team'},</p><p>You have been assigned the <strong>${dept.department_name}</strong> review for <strong>${rfqNumber}</strong>. Target: <strong>${targetDate}</strong></p><p><a href="https://mfgcal.com/workspace/rfqs/${rfqId}">Open RFQ →</a></p>`;
        stmts.push(
          db.prepare("INSERT INTO email_queue (id, company_id, rfq_id, recipient_email, email_type, subject, status, created_at, body_html) VALUES (?, ?, ?, ?, 'task_assigned', ?, 'pending', ?, ?)")
            .bind(crypto.randomUUID(), companyId, rfqId, assigneeInfo.email, subject, ts, html)
        );
      }
    }
  }

  if (unassigned.length > 0) {
    return { success: false, error: `No active owner found for: ${unassigned.join(', ')}. Configure Project Team Mapping for these departments.` };
  }

  if (stmts.length > 0) {
    try { await db.batch(stmts); } catch (e: any) {
      return { success: false, error: `Failed to create department tasks: ${e?.message}` };
    }
  }
  return { success: true };
}

/**
 * Build notification statements for the next step owner.
 */
async function buildStepNotifications(
  db: D1Database,
  rfqId: string,
  companyId: string,
  userId: string,
  targetStep: WorkflowStep,
  ts: string
): Promise<D1PreparedStatement[]> {
  const stmts: D1PreparedStatement[] = [];

  // Skip notifications for parallel steps (handled by task creation)
  if (targetStep.is_parallel === 1) return stmts;

  // Resolve owner for the target step
  const accessType = resolveCanonicalAccessType(targetStep.department_name);
  const rfqInfo = await db.prepare("SELECT project_id, rfq_number FROM rfqs WHERE id = ? AND company_id = ?")
    .bind(rfqId, companyId).first<{ project_id: string | null; rfq_number: string }>();
  const rfqNumber = rfqInfo?.rfq_number || rfqId;
  const projectId = rfqInfo?.project_id || null;

  let ownerId: string | null = null;
  let ownerEmail: string | null = null;
  let ownerName: string | null = null;

  // Try project team mapping
  if (projectId) {
    try {
      const dept = await db.prepare("SELECT id FROM departments WHERE company_id = ? AND (LOWER(department_name) = LOWER(?) OR id = ?) AND is_active = 1 LIMIT 1")
        .bind(companyId, targetStep.department_name, targetStep.department_id).first<{ id: string }>();
      if (dept) {
        const ptm = await db.prepare("SELECT primary_owner_id FROM project_team_mappings WHERE project_id = ? AND department_id = ? AND company_id = ?")
          .bind(projectId, dept.id, companyId).first<{ primary_owner_id: string }>();
        if (ptm) {
          const user = await db.prepare("SELECT id, email, name FROM users WHERE id = ? AND (status IS NULL OR status = 'active')").bind(ptm.primary_owner_id).first<{ id: string; email: string; name: string }>();
          if (user) { ownerId = user.id; ownerEmail = user.email; ownerName = user.name; }
        }
      }
    } catch {}
  }

  // Fallback: access_type match
  if (!ownerId) {
    try {
      const user = await db.prepare("SELECT id, email, name FROM users WHERE access_type = ? AND company_id = ? AND (status IS NULL OR status = 'active') ORDER BY created_at LIMIT 1")
        .bind(accessType, companyId).first<{ id: string; email: string; name: string }>();
      if (user) { ownerId = user.id; ownerEmail = user.email; ownerName = user.name; }
    } catch {}
  }

  if (ownerId) {
    stmts.push(
      db.prepare("INSERT INTO notifications (id, company_id, user_id, rfq_id, type, title, message, link, is_read, created_at) VALUES (?, ?, ?, ?, 'rfq_assigned', ?, ?, ?, 0, ?)")
        .bind(crypto.randomUUID(), companyId, ownerId, rfqId, `RFQ Assigned: ${targetStep.department_name}`, `${rfqNumber} — Action required at ${targetStep.department_name}.`, `/workspace/rfqs/${rfqId}/`, ts)
    );
    if (ownerEmail) {
      const subject = `[MfgCal] RFQ ${rfqNumber} — Action Required: ${targetStep.department_name}`;
      const html = `<p>Hi ${ownerName || 'Team'},</p><p>RFQ <strong>${rfqNumber}</strong> has advanced to <strong>${targetStep.department_name}</strong> and requires your action.</p><p><a href="https://mfgcal.com/workspace/rfqs/${rfqId}">Open RFQ →</a></p>`;
      stmts.push(
        db.prepare("INSERT INTO email_queue (id, company_id, rfq_id, recipient_email, email_type, subject, status, created_at, body_html) VALUES (?, ?, ?, ?, 'rfq_assigned', ?, 'pending', ?, ?)")
          .bind(crypto.randomUUID(), companyId, rfqId, ownerEmail, subject, ts, html)
      );
    }
  }

  return stmts;
}

/**
 * Helper: log a transition to activity + rfq_status_history.
 */
async function logTransition(db: D1Database, companyId: string, rfqId: string, userId: string, from: string, to: string, ts: string): Promise<void> {
  try {
    await db.batch([
      db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description, metadata) VALUES (?, ?, 'status_changed', 'rfq', ?, ?, ?)")
        .bind(crypto.randomUUID(), userId, rfqId, `Workflow: ${from} → ${to}`, JSON.stringify({ from, to })),
      db.prepare("INSERT INTO rfq_status_history (id, company_id, rfq_id, old_status, new_status, changed_by, change_reason, changed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(crypto.randomUUID(), companyId, rfqId, from, to, userId, `Workflow: ${from} → ${to}`, ts),
    ]);
  } catch (_) {}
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
  const state = await getWorkflowState(db, rfqId, companyId);
  if (!state || !state.currentStep || !state.isParallelActive || state.activeParallelGroup === null) return false;

  const groupComplete = await isParallelGroupComplete(db, rfqId, companyId, state.activeParallelGroup);
  if (!groupComplete) {
    // Also check legacy department_tasks table
    const { complete } = await areParallelReviewsComplete(db, rfqId);
    if (!complete) return false;
  }

  // Advance to the next step after the parallel group
  // The next step after a parallel group is the first step with sequence > all parallel steps in this group
  const groupSteps = state.allSteps.filter(s => s.parallel_group === state.activeParallelGroup);
  const maxGroupSeq = Math.max(...groupSteps.map(s => s.sequence));
  const postGroupStep = state.allSteps.find(s => s.sequence > maxGroupSeq && s.is_parallel === 0);

  if (postGroupStep) {
    const result = await advanceWorkflow(db, rfqId, state.currentStep.department_name.toLowerCase().replace(/\s+/g, '_'), postGroupStep.department_name.toLowerCase().replace(/\s+/g, '_'), userId, companyId);
    return result.success;
  }
  return false;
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
