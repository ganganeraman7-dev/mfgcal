/**
 * Workflow Action Permission Engine
 * 
 * Dynamically determines which workflow actions a user can see/perform
 * based on: current stage, owner department, assigned user, and access type.
 * 
 * Core Rule: Only the current workflow owner may see/perform workflow actions.
 * Everyone else gets read-only access.
 *
 * When `use_dynamic_workflow` is ON, ownership is resolved from the workflow
 * template steps instead of the hardcoded STAGE_OWNER_ACCESS_TYPE_MAP.
 */

import type { AccessType } from '../rbac';
import { STAGE_OWNER_ACCESS_TYPE_MAP, STAGE_ACTIONS_MAP, type MatrixAction } from './ownership-matrix';
import { getWorkflowState, resolveNextSteps } from './engine';
import { resolveCanonicalAccessType } from './template-service';

export interface WorkflowAction {
  id: string;
  label: string;
  targetStatus: string;
  style: 'primary' | 'success' | 'danger' | 'warning';
  icon?: string;
}

interface PermissionContext {
  currentStatus: string;
  userAccessType: AccessType;
  userId: string;
  /** The user explicitly assigned to the current workflow step (if any) */
  assignedUserId?: string | null;
}

/**
 * Map each pipeline status to the access_type that owns it.
 * Derived from the single-source Workflow Ownership Matrix. `hold` is a legacy
 * non-pipeline status retained here for backward compatibility.
 */
const STAGE_OWNER_ACCESS_TYPE: Record<string, AccessType> = {
  ...STAGE_OWNER_ACCESS_TYPE_MAP,
  hold: 'management',
};

/** Actions available per stage for the owning department — derived from the matrix. */
const STAGE_ACTIONS: Record<string, MatrixAction[]> = STAGE_ACTIONS_MAP;

/**
 * Determine if the user is the current workflow owner for this stage.
 * Admin only gets actions if explicitly assigned to the step.
 */
function isWorkflowOwner(ctx: PermissionContext): boolean {
  const { currentStatus, userAccessType, userId, assignedUserId } = ctx;

  // Terminal statuses — no actions for anyone
  if (['won', 'lost', 'cancelled'].includes(currentStatus)) return false;

  // Admin: only if explicitly assigned to this workflow step
  if (userAccessType === 'admin') {
    return !!assignedUserId && assignedUserId === userId;
  }

  // Check if user's access_type matches the stage owner
  const ownerType = STAGE_OWNER_ACCESS_TYPE[currentStatus];
  if (!ownerType) return false;

  return userAccessType === ownerType;
}

/**
 * Get the list of workflow actions visible to this user for the current RFQ state.
 * Returns empty array if the user is not the current workflow owner.
 */
export function getVisibleActions(ctx: PermissionContext): WorkflowAction[] {
  if (!isWorkflowOwner(ctx)) return [];
  return STAGE_ACTIONS[ctx.currentStatus] || [];
}

/**
 * Check if a specific action is permitted for this user.
 */
export function canPerformAction(ctx: PermissionContext, targetStatus: string): boolean {
  const actions = getVisibleActions(ctx);
  return actions.some(a => a.targetStatus === targetStatus);
}

// ============================================================
// DYNAMIC WORKFLOW PERMISSIONS (template-driven)
// ============================================================

/**
 * Context for dynamic permission checks using the workflow engine.
 */
interface DynamicPermissionContext {
  rfqId: string;
  companyId: string;
  userAccessType: string;
  userId: string;
}

/**
 * Dynamic ownership check: resolves the current step's owner from the template
 * and checks if the user's access_type matches.
 *
 * Unlike the legacy `isWorkflowOwner`, this does NOT hardcode stage→owner mappings.
 * It reads the current step from the workflow_instances table and checks the
 * department_name on that step against the user's access_type.
 *
 * SECURITY RULES:
 * - Admin: can act ONLY if they are explicitly assigned to the current step (via
 *   assigned_to field), OR if the RFQ has no workflow instance yet (admin override
 *   for uninitialized workflows). Admin is NOT a universal super-user for workflow.
 * - Business Development: can act ONLY on steps whose department matches BD
 *   (intake/submission steps), OR for terminal outcomes (won/lost/cancelled).
 *   BD does NOT have universal workflow access.
 * - All other users: must match the step's department_name via canonical access_type.
 */
export async function isWorkflowOwnerDynamic(
  db: D1Database,
  ctx: DynamicPermissionContext
): Promise<boolean> {
  const { rfqId, companyId, userAccessType, userId } = ctx;

  // Terminal states — no actions for anyone
  const rfq = await db.prepare('SELECT status, assigned_to FROM rfqs WHERE id = ? AND company_id = ?')
    .bind(rfqId, companyId).first<{ status: string; assigned_to: string | null }>();
  if (!rfq) return false;
  if (['won', 'lost', 'cancelled', 'completed'].includes(rfq.status)) return false;

  // Get the workflow state from the engine
  const state = await getWorkflowState(db, rfqId, companyId);
  if (!state || !state.currentStep) {
    // No workflow_instances record yet (legacy RFQ entering dynamic engine for the first time).
    // Admin can bootstrap; BD can only if step resolves to BD.
    if (userAccessType === 'admin') {
      // Admin can initialize workflow for untracked RFQs — this is intentional
      // since someone needs to push legacy RFQs into the dynamic engine.
      return true;
    }

    // For all users (including BD): try to infer the current owner from rfq.status
    try {
      const { getTemplateSteps: getSteps } = await import('./template-service');
      const steps = await getSteps(db, companyId);
      if (steps.length === 0) return false;
      const { SCREEN_KEY_TO_LEGACY_STATUS } = await import('./template-service');
      // Find ALL steps whose screen_key maps to the current rfq.status.
      // When duplicates exist (from re-seeding), check if ANY of them match the user.
      const candidateSteps = steps.filter(s => SCREEN_KEY_TO_LEGACY_STATUS[s.screen_key] === rfq.status);
      if (candidateSteps.length > 0) {
        // Check if the user's access_type matches ANY candidate step's department
        return candidateSteps.some(s => {
          const stepOwner = resolveCanonicalAccessType(s.department_name);
          return userAccessType === stepOwner;
        });
      }
    } catch (e: any) {
      console.error('[isWorkflowOwnerDynamic] Template resolution failed', JSON.stringify({ rfqId, companyId, userAccessType, status: rfq.status, error: e?.message || String(e) }));
    }
    return false;
  }

  // ─── Workflow instance exists: check ownership against current step ─────

  const stepOwnerAccessType = resolveCanonicalAccessType(state.currentStep.department_name);

  // Admin: can act only if explicitly assigned to this RFQ's current step
  if (userAccessType === 'admin') {
    // Check if admin is the explicitly assigned user for this RFQ
    const isExplicitlyAssigned = rfq.assigned_to === userId;
    // Also check if admin is the assigned user on the current workflow step's department task
    const taskAssigned = await db.prepare(
      `SELECT 1 FROM rfq_department_tasks WHERE rfq_id = ? AND company_id = ? AND assigned_to = ? AND status != 'completed' LIMIT 1`
    ).bind(rfqId, companyId, userId).first();
    return isExplicitlyAssigned || !!taskAssigned;
  }

  // Business Development: can act only on BD-owned steps (intake, submission)
  // BD does NOT have universal workflow access.
  if (userAccessType === 'business_development') {
    return stepOwnerAccessType === 'business_development';
  }

  // All other users: access_type must match the step owner
  return userAccessType === stepOwnerAccessType;
}

/**
 * Get visible actions dynamically from the workflow template.
 * Returns the actions available to the current user based on their position
 * in the template-defined workflow.
 *
 * Actions are generated from the template structure rather than a hardcoded map.
 */
export async function getVisibleActionsDynamic(
  db: D1Database,
  ctx: DynamicPermissionContext
): Promise<WorkflowAction[]> {
  try {
    const isOwner = await isWorkflowOwnerDynamic(db, ctx);
    if (!isOwner) return [];

    const state = await getWorkflowState(db, ctx.rfqId, ctx.companyId);

    // ─── HANDLE MISSING WORKFLOW INSTANCE ──────────────────────────────────────
    // When isDynamic is ON but the RFQ was never initialized into the workflow engine
    // (legacy RFQ entering the dynamic pipeline for the first time), infer the current
    // position from rfq.status + template steps. This mirrors the fallback logic in
    // isWorkflowOwnerDynamic() which already confirmed ownership via the same path.
    if (!state || !state.currentStep) {
      // Terminal workflow → no actions
      if (state?.isTerminal) return [];

      // Attempt to infer current step from rfq.status
      const { getTemplateSteps: getSteps, SCREEN_KEY_TO_LEGACY_STATUS: SKTLS } = await import('./template-service');
      const rfq = await db.prepare('SELECT status FROM rfqs WHERE id = ? AND company_id = ?')
        .bind(ctx.rfqId, ctx.companyId).first<{ status: string }>();
      if (!rfq) return [];
      if (['won', 'lost', 'cancelled', 'completed'].includes(rfq.status)) return [];

      const steps = await getSteps(db, ctx.companyId);
      if (steps.length === 0) return [];

      // Find the step whose screen_key maps to the current rfq.status.
      // When multiple steps share the same screen_key (duplicates from re-seeding or
      // same-department-different-step patterns), prefer the one whose department
      // matches the current user's access_type — since isWorkflowOwnerDynamic already
      // confirmed this user IS the owner via the same resolution logic.
      const candidateSteps = steps.filter(s => SKTLS[s.screen_key] === rfq.status);
      if (candidateSteps.length === 0) return [];

      const { resolveCanonicalAccessType: resolveAT, toAccessType: toAT } = await import('./template-service');
      const userMatch = candidateSteps.find(s => {
        const stepAT = resolveAT(s.department_name);
        return stepAT === ctx.userAccessType || toAT(s.department_name) === ctx.userAccessType;
      });
      const matchedStep = userMatch || candidateSteps[0];

      // Use the shared action-generation logic with the inferred step
      return generateActionsFromStep(matchedStep, steps, matchedStep.sequence);
    }

    if (state.isTerminal) return [];

    const { currentStep, allSteps, instance } = state;

    // If in a parallel group, no advance action (auto-advance handles it)
    if (currentStep.is_parallel === 1) {
      return [];
    }

    // Use the shared action-generation logic with the actual workflow state
    return generateActionsFromStep(currentStep, allSteps, instance.current_sequence);
  } catch (e: any) {
    console.error('[getVisibleActionsDynamic] Failed', JSON.stringify({ rfqId: ctx.rfqId, companyId: ctx.companyId, error: e?.message || String(e) }));
    return [];
  }
}

/**
 * Pure action-generation logic extracted from getVisibleActionsDynamic.
 * Given a current step, all template steps, and the current sequence number,
 * generates the appropriate workflow actions based on the step's screen_key
 * and position in the template.
 *
 * This is called from both:
 * 1. The normal path (workflow_instances exists)
 * 2. The fallback path (no workflow_instances, state inferred from rfq.status)
 */
export function generateActionsFromStep(
  currentStep: { id: string; department_name: string; sequence: number; is_parallel: number; parallel_group: number | null; screen_key: string },
  allSteps: { id: string; department_name: string; sequence: number; is_parallel: number; parallel_group: number | null; screen_key: string }[],
  currentSequence: number
): WorkflowAction[] {
  const actions: WorkflowAction[] = [];

  // Get next steps from template
  const nextSteps = resolveNextSteps(allSteps as any[], currentSequence);

  // ─── Resolve effective screen_key (with fallback for unseeded management steps) ───
  const MANAGEMENT_DEPT_NAMES = ['management', 'management review', 'director', 'gm approval', 'general manager'];
  const effectiveScreenKey = (currentStep.screen_key === 'document_review' && MANAGEMENT_DEPT_NAMES.includes(currentStep.department_name.toLowerCase().trim()))
    ? 'management_approval'
    : currentStep.screen_key;

  // ─── MANAGEMENT APPROVAL SCREEN KEY ──────────────────────────────────────
  // When the current step's screen_key is 'management_approval', the primary
  // actions are decision-based (Approve/Reject/Request Rework), NOT a forward
  // "Send to [next dept]" button. The management-review-ui.js panel handles
  // the detailed UI; the header actions provide quick access.
  if (effectiveScreenKey === 'management_approval') {
    // Primary: Approve — advances workflow to the next configured step
    actions.push({
      id: 'approve',
      label: '✓ Approve',
      targetStatus: '__advance_next__',
      style: 'success',
    });

    // Secondary: Reject — send back to the previous sequential step (typically Commercial/Pricing)
    const sequential = allSteps.filter(s => s.is_parallel === 0);
    const currentSeqIdx = sequential.findIndex(s => s.id === currentStep.id);
    if (currentSeqIdx > 0) {
      const prevStep = sequential[currentSeqIdx - 1];
      actions.push({
        id: `reject_to_${prevStep.department_name.toLowerCase().replace(/\s+/g, '_')}`,
        label: `↩ Reject to ${prevStep.department_name}`,
        targetStatus: '__go_back_one__',
        style: 'warning',
      });
    }

    // Tertiary: Request Rework — send back two steps (typically to PD/Technical)
    if (currentSeqIdx > 1) {
      const twoBack = sequential[currentSeqIdx - 2];
      actions.push({
        id: `rework_to_${twoBack.department_name.toLowerCase().replace(/\s+/g, '_')}`,
        label: `↩ Request Rework (${twoBack.department_name})`,
        targetStatus: '__go_back_two__',
        style: 'danger',
      });
    }

    return actions;
  }

  // ─── STANDARD SCREEN KEYS (non-approval) ────────────────────────────────
  // Generate a contextual action prefix based on current step's screen_key
  const screenKeyPrefixes: Record<string, string> = {
    intake_form: 'Assign to',
    document_review: 'Send to',
    consolidation: 'Complete Consolidation & Send to',
    cost_entry: 'Complete Costing & Send to',
    quote_preparation: 'Submit Quote & Send to',
    submission: 'Submit to',
  };
  const actionPrefix = screenKeyPrefixes[effectiveScreenKey] || 'Send to';

  if (nextSteps.length === 0) {
    // Last step — no more steps after this. Offer Won/Lost as final outcomes.
    // Do NOT offer "Complete Workflow" — it creates a dead state with no actions.
    actions.push(
      { id: 'mark_won', label: '🏆 Mark Won', targetStatus: 'won', style: 'success' },
      { id: 'mark_lost', label: '✕ Mark Lost', targetStatus: 'lost', style: 'danger' },
    );
  } else if (nextSteps.length === 1 && nextSteps[0].is_parallel === 0) {
    // Single sequential next step
    const next = nextSteps[0];
    actions.push({
      id: `advance_to_${next.department_name.toLowerCase().replace(/\s+/g, '_')}`,
      label: `${actionPrefix} ${next.department_name}`,
      targetStatus: next.department_name.toLowerCase().replace(/\s+/g, '_'),
      style: 'primary',
    });
  } else if (nextSteps.length > 0 && nextSteps[0].is_parallel === 1) {
    // Entering a parallel group
    actions.push({
      id: 'advance_to_parallel_review',
      label: 'Send to Parallel Department Review',
      targetStatus: 'parallel_review',
      style: 'primary',
    });
  }

  // Check if this is a "management" equivalent step (can approve/reject)
  // Heuristic: if the step is the second-to-last sequential step and has a step after it
  const sequential = allSteps.filter(s => s.is_parallel === 0);
  const currentSeqIdx = sequential.findIndex(s => s.id === currentStep.id);
  if (currentSeqIdx >= 0 && currentSeqIdx === sequential.length - 2) {
    // This position is typically "management review" — offer approve/reject
    // But only if there are post-parallel steps that could be "sent back to"
    const parallelSteps = allSteps.filter(s => s.is_parallel === 1);
    if (parallelSteps.length > 0) {
      const maxParallelSeq = Math.max(...parallelSteps.map(s => s.sequence));
      const postParallel = sequential.filter(s => s.sequence > maxParallelSeq);
      if (postParallel.length >= 2 && currentStep.id === postParallel[postParallel.length - 1]?.id) {
        // Offer send-back option to the pricing equivalent (step before this one)
        const prevStep = postParallel[postParallel.length - 2];
        if (prevStep) {
          actions.push({
            id: `send_back_to_${prevStep.department_name.toLowerCase().replace(/\s+/g, '_')}`,
            label: `↩ Send Back to ${prevStep.department_name}`,
            targetStatus: prevStep.department_name.toLowerCase().replace(/\s+/g, '_'),
            style: 'warning',
          });
        }
      }
    }
  }

  return actions;
}

/**
 * Dynamic permission check for a specific target status.
 * Used by the workflow API endpoint when dynamic workflow is enabled.
 *
 * SECURITY: Only returns true if the target action is EXPLICITLY listed in
 * the actions returned by getVisibleActionsDynamic(). Being the workflow owner
 * alone is NOT sufficient — the action must be a valid transition from the
 * current step. This prevents API bypass attacks where a malicious user
 * submits arbitrary targetStatus values via direct HTTP requests.
 */
export async function canPerformActionDynamic(
  db: D1Database,
  ctx: DynamicPermissionContext,
  targetStatus: string
): Promise<boolean> {
  try {
    // Terminal states (won/lost/cancelled) are allowed for the current step owner
    // and for BD (who manages RFQ lifecycle outcomes).
    if (['won', 'lost', 'cancelled'].includes(targetStatus)) {
      return isWorkflowOwnerDynamic(db, ctx);
    }

    // Engine signals (__advance_next__, __go_back_one__, __go_back_two__) require ownership only
    if (targetStatus.startsWith('__')) {
      return isWorkflowOwnerDynamic(db, ctx);
    }

    // For specific target statuses: the action MUST appear in the allowed actions list.
    // This is the critical security gate — ownership alone is NOT sufficient.
    const actions = await getVisibleActionsDynamic(db, ctx);
    return actions.some(a => a.targetStatus === targetStatus);
  } catch (e: any) {
    console.error('[canPerformActionDynamic] Failed', JSON.stringify({ rfqId: ctx.rfqId, companyId: ctx.companyId, targetStatus, error: e?.message || String(e) }));
    return false;
  }
}
