/**
 * Workflow Action Permission Engine
 * 
 * Dynamically determines which workflow actions a user can see/perform
 * based on: current stage, owner department, assigned user, and access type.
 * 
 * Core Rule: Only the current workflow owner may see/perform workflow actions.
 * Everyone else gets read-only access.
 */

import type { AccessType } from '../rbac';
import { STAGE_OWNER_ACCESS_TYPE_MAP, STAGE_ACTIONS_MAP, type MatrixAction } from './ownership-matrix';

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
