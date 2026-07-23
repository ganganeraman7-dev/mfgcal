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
 * Admin and business_development always have access (consistent with legacy behavior).
 */
export async function isWorkflowOwnerDynamic(
  db: D1Database,
  ctx: DynamicPermissionContext
): Promise<boolean> {
  const { rfqId, companyId, userAccessType, userId } = ctx;

  // Admin and BD always have permission (BD has universal workflow access)
  if (userAccessType === 'admin' || userAccessType === 'business_development') return true;

  // Terminal states — no actions
  const rfq = await db.prepare('SELECT status FROM rfqs WHERE id = ? AND company_id = ?')
    .bind(rfqId, companyId).first<{ status: string }>();
  if (!rfq) return false;
  if (['won', 'lost', 'cancelled', 'completed'].includes(rfq.status)) return false;

  // Get the workflow state from the engine
  const state = await getWorkflowState(db, rfqId, companyId);
  if (!state || !state.currentStep) {
    // No workflow_instances record yet (legacy RFQ entering dynamic engine for the first time).
    // Infer the current owner from rfq.status using the legacy status-to-step mapping.
    // This allows the correct user to trigger the transition that will initialize the instance.
    const { getTemplateSteps: getSteps } = await import('./template-service');
    const steps = await getSteps(db, companyId);
    if (steps.length === 0) return false;
    const { SCREEN_KEY_TO_LEGACY_STATUS } = await import('./template-service');
    // Find the step whose screen_key maps to the current rfq.status
    const matchedStep = steps.find(s => SCREEN_KEY_TO_LEGACY_STATUS[s.screen_key] === rfq.status);
    if (matchedStep) {
      const stepOwner = resolveCanonicalAccessType(matchedStep.department_name);
      return userAccessType === stepOwner;
    }
    return false;
  }

  // Check if user's access type matches the step owner
  // Uses resolveCanonicalAccessType to normalize the department_name through the
  // same canonical mapping that resolveAccessType() uses for users, ensuring
  // "Commercial" → "customer_pricing" matches the user's "customer_pricing".
  const stepOwnerAccessType = resolveCanonicalAccessType(state.currentStep.department_name);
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
  const isOwner = await isWorkflowOwnerDynamic(db, ctx);
  if (!isOwner) return [];

  const state = await getWorkflowState(db, ctx.rfqId, ctx.companyId);
  if (!state || state.isTerminal || !state.currentStep) return [];

  const { currentStep, allSteps, instance } = state;
  const actions: WorkflowAction[] = [];

  // If in a parallel group, no advance action (auto-advance handles it)
  if (currentStep.is_parallel === 1) {
    return [];
  }

  // Get next steps from template
  const nextSteps = resolveNextSteps(allSteps, instance.current_sequence);

  if (nextSteps.length === 0) {
    // Workflow completion
    actions.push({
      id: 'complete_workflow',
      label: 'Complete Workflow',
      targetStatus: 'completed',
      style: 'success',
    });
  } else if (nextSteps.length === 1 && nextSteps[0].is_parallel === 0) {
    // Single sequential next step
    const next = nextSteps[0];
    actions.push({
      id: `advance_to_${next.department_name.toLowerCase().replace(/\s+/g, '_')}`,
      label: `Send to ${next.department_name}`,
      targetStatus: next.department_name.toLowerCase().replace(/\s+/g, '_'),
      style: 'primary',
    });
  } else if (nextSteps.length > 0 && nextSteps[0].is_parallel === 1) {
    // Entering a parallel group
    actions.push({
      id: 'advance_to_parallel_review',
      label: 'Send to Department Review',
      targetStatus: nextSteps[0].department_name.toLowerCase().replace(/\s+/g, '_'),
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

  // Last step can mark outcomes
  if (currentSeqIdx === sequential.length - 1) {
    actions.push(
      { id: 'mark_won', label: '🏆 Mark Won', targetStatus: 'won', style: 'success' },
      { id: 'mark_lost', label: '✕ Mark Lost', targetStatus: 'lost', style: 'danger' },
    );
  }

  return actions;
}

/**
 * Dynamic permission check for a specific target status.
 * Used by the workflow API endpoint when dynamic workflow is enabled.
 */
export async function canPerformActionDynamic(
  db: D1Database,
  ctx: DynamicPermissionContext,
  targetStatus: string
): Promise<boolean> {
  const actions = await getVisibleActionsDynamic(db, ctx);
  if (actions.some(a => a.targetStatus === targetStatus)) return true;

  // Also allow if user is the owner and target is a valid next step
  const isOwner = await isWorkflowOwnerDynamic(db, ctx);
  return isOwner;
}
