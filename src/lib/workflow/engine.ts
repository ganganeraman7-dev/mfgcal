/**
 * Workflow Engine - Core execution engine for dynamic workflow templates.
 *
 * This engine is entirely template-driven. It does NOT hardcode any department names,
 * stage names, or business logic. All workflow structure comes from the
 * workflow_templates and workflow_template_steps tables.
 *
 * Key concepts:
 * - Steps are ordered by `sequence` within a template
 * - Parallel groups: steps sharing a `parallel_group` value execute simultaneously
 * - Terminal states ('completed', 'won', 'lost', 'cancelled') are engine-level states
 * - The workflow_instances table tracks per-RFQ progress through a template
 */

import { CANONICAL_ACCESS_TYPE_MAP } from './template-service';
import { getRfqWorkflowStageSteps } from './rfq-workflow-stages';

// ─── Types ───────────────────────────────────────────────────────────────────

export interface WorkflowStep {
  id: string;
  template_id: string;
  department_id: string;
  department_name: string;
  sequence: number;
  duration_days: number;
  is_parallel: number; // 0 or 1
  parallel_group: number | null;
  is_mandatory: number; // 0 or 1
  screen_key: string; // UI screen reference — engine does NOT interpret this
}

export interface WorkflowInstance {
  id: string;
  rfq_id: string;
  company_id: string;
  template_id: string;
  current_step_id: string | null;
  current_sequence: number;
  status: 'active' | 'completed' | 'won' | 'lost' | 'cancelled';
  started_at: string;
  completed_at: string | null;
}

export interface WorkflowState {
  instance: WorkflowInstance;
  currentStep: WorkflowStep | null;
  allSteps: WorkflowStep[];
  isTerminal: boolean;
  isParallelActive: boolean;
  activeParallelGroup: number | null;
}

export interface TransitionResult {
  success: boolean;
  previousStepId: string | null;
  newStepId: string | null;
  newSequence: number | null;
  isTerminal: boolean;
  error?: string;
}

export interface AvailableAction {
  action: 'advance' | 'complete_parallel_task' | 'reject' | 'skip';
  label: string;
  targetStepId: string | null;
  targetSequence: number | null;
  requiresAllParallel: boolean;
}

// Terminal states that are engine-level, not template steps
const TERMINAL_STATES = ['completed', 'won', 'lost', 'cancelled'] as const;
type TerminalState = typeof TERMINAL_STATES[number];

// ─── Helper ──────────────────────────────────────────────────────────────────

/**
 * Converts a department name to an access type identifier.
 * e.g. "Sheet Metal" -> "sheet_metal"
 *
 * Uses the canonical mapping from template-service to ensure department names
 * like "Commercial" resolve to their legacy access_type equivalents (e.g.
 * "customer_pricing") so that permission comparisons are consistent with
 * how resolveAccessType() normalizes user access types.
 */
function toAccessType(departmentName: string): string {
  const raw = departmentName.toLowerCase().replace(/\s+/g, '_');
  return CANONICAL_ACCESS_TYPE_MAP[raw] || raw;
}

// ─── Core Engine Functions ───────────────────────────────────────────────────

/**
 * Initializes a workflow instance for an RFQ.
 * Creates the workflow_instances record and sets the RFQ to the first step.
 *
 * @param db - D1 database binding
 * @param rfqId - The RFQ to initialize a workflow for
 * @param companyId - The company owning this RFQ
 * @param templateId - Optional specific template ID; if omitted, uses the default active template
 * @returns The created WorkflowInstance
 */
export async function initializeWorkflow(
  db: D1Database,
  rfqId: string,
  companyId: string,
  templateId?: string
): Promise<WorkflowInstance> {
  // Resolve template
  let resolvedTemplateId = templateId;
  if (!resolvedTemplateId) {
    const defaultTemplate = await db
      .prepare(
        `SELECT id FROM workflow_templates WHERE company_id = ? AND is_default = 1 AND is_active = 1 LIMIT 1`
      )
      .bind(companyId)
      .first<{ id: string }>();

    if (!defaultTemplate) {
      throw new Error(`No default active workflow template found for company ${companyId}`);
    }
    resolvedTemplateId = defaultTemplate.id;
  }

  // Get the first step (lowest sequence)
  const firstStep = await db
    .prepare(
      `SELECT id, sequence FROM workflow_template_steps WHERE template_id = ? ORDER BY sequence ASC LIMIT 1`
    )
    .bind(resolvedTemplateId)
    .first<{ id: string; sequence: number }>();

  if (!firstStep) {
    throw new Error(`Workflow template ${resolvedTemplateId} has no steps defined`);
  }

  const instanceId = crypto.randomUUID();
  const now = new Date().toISOString();

  const instance: WorkflowInstance = {
    id: instanceId,
    rfq_id: rfqId,
    company_id: companyId,
    template_id: resolvedTemplateId,
    current_step_id: firstStep.id,
    current_sequence: firstStep.sequence,
    status: 'active',
    started_at: now,
    completed_at: null,
  };

  await db
    .prepare(
      `INSERT INTO workflow_instances (id, rfq_id, company_id, template_id, current_step_id, current_sequence, status, started_at, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      instance.id,
      instance.rfq_id,
      instance.company_id,
      instance.template_id,
      instance.current_step_id,
      instance.current_sequence,
      instance.status,
      instance.started_at,
      instance.completed_at
    )
    .run();

  // Update RFQ status to the first step ID
  await db
    .prepare(`UPDATE rfqs SET status = ? WHERE id = ? AND company_id = ?`)
    .bind(firstStep.id, rfqId, companyId)
    .run();

  return instance;
}

/**
 * Gets the full current workflow state for an RFQ.
 * Returns the instance, current step details, all template steps, and derived state flags.
 *
 * @param db - D1 database binding
 * @param rfqId - The RFQ to get state for
 * @param companyId - The company owning this RFQ
 * @returns The complete WorkflowState or null if no workflow instance exists
 */
export async function getWorkflowState(
  db: D1Database,
  rfqId: string,
  companyId: string
): Promise<WorkflowState | null> {
  const instance = await db
    .prepare(
      `SELECT * FROM workflow_instances WHERE rfq_id = ? AND company_id = ? ORDER BY started_at DESC LIMIT 1`
    )
    .bind(rfqId, companyId)
    .first<WorkflowInstance>();

  if (!instance) return null;

  // ─── B3: SNAPSHOT-AUTHORITATIVE PATH (per-RFQ strangler-fig) ────────────────
  // If this RFQ has a frozen workflow snapshot (rfq_workflow_stages), the snapshot
  // is the AUTHORITATIVE definition of the workflow: stage sequence, name, owning
  // department, duration, parallel group and mandatory flag ALL come from the
  // snapshot — NOT from the live (mutable) workflow_template_steps. This guarantees
  // that editing a Workflow Template later can never change a previously-created
  // RFQ's workflow behavior.
  //
  // The workflow_instances cursor (current_step_id / current_sequence) is preserved
  // as the runtime position; we map that cursor onto the corresponding snapshot stage
  // via the snapshot's template-step provenance (falling back to current_sequence).
  //
  // RFQs WITHOUT a snapshot fall through to the existing live-template path below,
  // exactly as before — no behavior change for legacy / non-snapshotted RFQs.
  const projection = await getRfqWorkflowStageSteps(db, companyId, rfqId);
  if (projection && projection.steps.length > 0) {
    const snapSteps = projection.steps as unknown as WorkflowStep[];
    const mappedCurrentId = projection.mapCurrentStepId(
      instance.current_step_id,
      instance.current_sequence,
    );
    const currentStepSnap = mappedCurrentId
      ? snapSteps.find((s) => s.id === mappedCurrentId) || null
      : null;

    const isTerminalSnap = TERMINAL_STATES.includes(instance.status as TerminalState);
    const isParallelActiveSnap = currentStepSnap?.is_parallel === 1;
    const activeParallelGroupSnap = currentStepSnap?.parallel_group ?? null;

    return {
      instance,
      currentStep: currentStepSnap,
      allSteps: snapSteps,
      isTerminal: isTerminalSnap,
      isParallelActive: isParallelActiveSnap,
      activeParallelGroup: activeParallelGroupSnap,
    };
  }

  const allSteps = await db
    .prepare(`SELECT * FROM workflow_template_steps WHERE template_id = ? ORDER BY sequence ASC`)
    .bind(instance.template_id)
    .all<WorkflowStep>();

  const steps = allSteps.results || [];

  const currentStep = instance.current_step_id
    ? steps.find((s) => s.id === instance.current_step_id) || null
    : null;

  const isTerminal = TERMINAL_STATES.includes(instance.status as TerminalState);
  const isParallelActive = currentStep?.is_parallel === 1;
  const activeParallelGroup = currentStep?.parallel_group ?? null;

  return {
    instance,
    currentStep,
    allSteps: steps,
    isTerminal,
    isParallelActive,
    activeParallelGroup,
  };
}

/**
 * Determines what actions are available for a user on the current workflow step.
 * Actions depend on the step type (sequential vs parallel) and user permissions.
 *
 * @param db - D1 database binding
 * @param rfqId - The RFQ to check actions for
 * @param companyId - The company owning this RFQ
 * @param userAccessType - The user's access type (e.g. 'engineering', 'sheet_metal')
 * @returns Array of available actions the user can take
 */
export async function getAvailableActions(
  db: D1Database,
  rfqId: string,
  companyId: string,
  userAccessType: string
): Promise<AvailableAction[]> {
  const state = await getWorkflowState(db, rfqId, companyId);
  if (!state || state.isTerminal) return [];

  const { currentStep, allSteps, instance } = state;
  if (!currentStep) return [];

  // Check if user has permission for this step
  // SECURITY: Admin does NOT get unconditional access here.
  // The caller (API layer) must validate admin assignment before calling this function.
  // If admin is passed through, it means upstream already validated the admin is assigned.
  const stepAccessType = toAccessType(currentStep.department_name);
  const hasAccess = userAccessType === 'admin' || userAccessType === stepAccessType;

  if (!hasAccess) return [];

  const actions: AvailableAction[] = [];
  const nextSteps = resolveNextSteps(allSteps, instance.current_sequence);

  if (currentStep.is_parallel === 1 && currentStep.parallel_group !== null) {
    // This is a parallel task - user can complete their portion
    actions.push({
      action: 'complete_parallel_task',
      label: `Complete ${currentStep.department_name} task`,
      targetStepId: currentStep.id,
      targetSequence: currentStep.sequence,
      requiresAllParallel: false,
    });
  } else if (nextSteps.length > 0) {
    // Sequential step - can advance to next
    const nextStep = nextSteps[0];
    actions.push({
      action: 'advance',
      label: `Advance to next step`,
      targetStepId: nextStep.id,
      targetSequence: nextStep.sequence,
      requiresAllParallel: nextStep.is_parallel === 1,
    });
  } else {
    // No more steps - can complete the workflow
    actions.push({
      action: 'advance',
      label: 'Complete workflow',
      targetStepId: null,
      targetSequence: null,
      requiresAllParallel: false,
    });
  }

  // Non-mandatory steps can be skipped
  if (currentStep.is_mandatory === 0) {
    const skipTarget = nextSteps.length > 0 ? nextSteps[0] : null;
    actions.push({
      action: 'skip',
      label: `Skip ${currentStep.department_name} step`,
      targetStepId: skipTarget?.id ?? null,
      targetSequence: skipTarget?.sequence ?? null,
      requiresAllParallel: false,
    });
  }

  return actions;
}

/**
 * Advances the workflow to the next step (or completes it if at the end).
 * Handles both sequential and parallel group transitions.
 *
 * @param db - D1 database binding
 * @param rfqId - The RFQ to advance
 * @param companyId - The company owning this RFQ
 * @param userId - The user performing the action (for audit)
 * @param targetStepId - Optional explicit target step; if omitted, uses natural next step
 * @returns TransitionResult indicating success/failure and new state
 */
export async function advanceWorkflowStep(
  db: D1Database,
  rfqId: string,
  companyId: string,
  userId: string,
  targetStepId?: string
): Promise<TransitionResult> {
  const state = await getWorkflowState(db, rfqId, companyId);
  if (!state) {
    return { success: false, previousStepId: null, newStepId: null, newSequence: null, isTerminal: false, error: 'No workflow instance found' };
  }

  if (state.isTerminal) {
    return { success: false, previousStepId: state.instance.current_step_id, newStepId: null, newSequence: null, isTerminal: true, error: 'Workflow is already in a terminal state' };
  }

  const { instance, allSteps, currentStep } = state;
  const previousStepId = instance.current_step_id;

  // If current step is part of a parallel group, check group completion
  if (currentStep?.is_parallel === 1 && currentStep.parallel_group !== null) {
    const groupComplete = await isParallelGroupComplete(db, rfqId, companyId, currentStep.parallel_group);
    if (!groupComplete) {
      return { success: false, previousStepId, newStepId: null, newSequence: null, isTerminal: false, error: 'Not all parallel tasks in the group are complete' };
    }
  }

  // Determine target step
  let newStep: WorkflowStep | null = null;

  if (targetStepId) {
    newStep = allSteps.find((s) => s.id === targetStepId) || null;
    if (!newStep) {
      return { success: false, previousStepId, newStepId: null, newSequence: null, isTerminal: false, error: `Target step ${targetStepId} not found in template` };
    }
  } else {
    const nextSteps = resolveNextSteps(allSteps, instance.current_sequence);
    newStep = nextSteps.length > 0 ? nextSteps[0] : null;
  }

  const now = new Date().toISOString();

  if (!newStep) {
    // No more steps - workflow is complete
    await db
      .prepare(
        `UPDATE workflow_instances SET status = 'completed', current_step_id = NULL, completed_at = ? WHERE id = ?`
      )
      .bind(now, instance.id)
      .run();

    await db
      .prepare(`UPDATE rfqs SET status = 'completed' WHERE id = ? AND company_id = ?`)
      .bind(rfqId, companyId)
      .run();

    return { success: true, previousStepId, newStepId: null, newSequence: null, isTerminal: true };
  }

  // Advance to the new step
  await db
    .prepare(
      `UPDATE workflow_instances SET current_step_id = ?, current_sequence = ? WHERE id = ?`
    )
    .bind(newStep.id, newStep.sequence, instance.id)
    .run();

  await db
    .prepare(`UPDATE rfqs SET status = ? WHERE id = ? AND company_id = ?`)
    .bind(newStep.id, rfqId, companyId)
    .run();

  return {
    success: true,
    previousStepId,
    newStepId: newStep.id,
    newSequence: newStep.sequence,
    isTerminal: false,
  };
}

/**
 * Checks whether all steps in a parallel group have been completed.
 * Uses the workflow_parallel_completions table to track individual task completions.
 *
 * @param db - D1 database binding
 * @param rfqId - The RFQ to check
 * @param companyId - The company owning this RFQ
 * @param parallelGroup - The parallel group number to check
 * @returns True if all steps in the group are complete
 */
export async function isParallelGroupComplete(
  db: D1Database,
  rfqId: string,
  companyId: string,
  parallelGroup: number
): Promise<boolean> {
  const state = await getWorkflowState(db, rfqId, companyId);
  if (!state) return false;

  const groupSteps = state.allSteps.filter((s) => s.parallel_group === parallelGroup);
  if (groupSteps.length === 0) return true;

  const stepIds = groupSteps.map(s => s.id);
  const placeholders = stepIds.map(() => '?').join(',');

  const completions = await db
    .prepare(
      `SELECT step_id FROM workflow_step_completions WHERE rfq_id = ? AND company_id = ? AND step_id IN (${placeholders})`
    )
    .bind(rfqId, companyId, ...stepIds)
    .all<{ step_id: string }>();

  const completedIds = new Set((completions.results || []).map((c) => c.step_id));
  return groupSteps.every((step) => completedIds.has(step.id));
}

/**
 * Gets the department that owns the current workflow step.
 *
 * @param db - D1 database binding
 * @param rfqId - The RFQ to check
 * @param companyId - The company owning this RFQ
 * @returns The department info or null if workflow is terminal/not found
 */
export async function getStepOwner(
  db: D1Database,
  rfqId: string,
  companyId: string
): Promise<{ departmentId: string; departmentName: string; accessType: string } | null> {
  const state = await getWorkflowState(db, rfqId, companyId);
  if (!state || !state.currentStep || state.isTerminal) return null;

  return {
    departmentId: state.currentStep.department_id,
    departmentName: state.currentStep.department_name,
    accessType: toAccessType(state.currentStep.department_name),
  };
}

/**
 * Checks if a user with the given access type can act on the current workflow step.
 * 
 * SECURITY: Admin does NOT have unconditional access. Admin can only act if:
 * - They are explicitly assigned to the RFQ, OR
 * - They are assigned to a pending task for this RFQ
 * 
 * BD can only act on steps owned by BD (intake/submission).
 * All other users must match the step's department access type exactly.
 *
 * @param db - D1 database binding
 * @param rfqId - The RFQ to check
 * @param companyId - The company owning this RFQ
 * @param userAccessType - The user's access type
 * @param userId - The user's ID (needed for admin assignment checks)
 * @returns True if the user can act on the current step
 */
export async function canUserActOnStep(
  db: D1Database,
  rfqId: string,
  companyId: string,
  userAccessType: string,
  userId?: string
): Promise<boolean> {
  const owner = await getStepOwner(db, rfqId, companyId);
  if (!owner) return false;

  // Admin: only if explicitly assigned to this RFQ or has a pending task
  if (userAccessType === 'admin') {
    if (!userId) return false;
    // Check explicit RFQ assignment
    const rfq = await db.prepare(
      'SELECT assigned_to, rfq_owner_id FROM rfqs WHERE id = ? AND company_id = ?'
    ).bind(rfqId, companyId).first<{ assigned_to: string | null; rfq_owner_id: string | null }>();
    if (rfq && (rfq.assigned_to === userId || rfq.rfq_owner_id === userId)) return true;
    // Check task assignment
    const task = await db.prepare(
      `SELECT 1 FROM rfq_department_tasks WHERE rfq_id = ? AND company_id = ? AND assigned_to = ? AND status != 'completed' LIMIT 1`
    ).bind(rfqId, companyId, userId).first();
    return !!task;
  }

  // BD: can only act on BD-owned steps
  if (userAccessType === 'business_development') {
    return owner.accessType === 'business_development';
  }

  return userAccessType === owner.accessType;
}

/**
 * Returns workflow progress information for UI display.
 * Provides total steps, completed count, current position, and completion percentage.
 *
 * @param db - D1 database binding
 * @param rfqId - The RFQ to get progress for
 * @param companyId - The company owning this RFQ
 * @returns Progress data or null if no workflow exists
 */
export async function getWorkflowProgress(
  db: D1Database,
  rfqId: string,
  companyId: string
): Promise<{
  totalSteps: number;
  completedSteps: number;
  currentSequence: number;
  percentComplete: number;
  currentDepartment: string | null;
  isComplete: boolean;
} | null> {
  const state = await getWorkflowState(db, rfqId, companyId);
  if (!state) return null;

  const { instance, allSteps, currentStep, isTerminal } = state;

  // Deduplicate parallel groups: count a group as 1 logical step
  const uniqueSequences = new Set(allSteps.map((s) => s.sequence));
  const totalSteps = uniqueSequences.size;

  const completedSteps = allSteps.filter((s) => s.sequence < instance.current_sequence).length
    ? new Set(allSteps.filter((s) => s.sequence < instance.current_sequence).map((s) => s.sequence)).size
    : 0;

  const percentComplete = isTerminal
    ? 100
    : totalSteps > 0
      ? Math.round((completedSteps / totalSteps) * 100)
      : 0;

  return {
    totalSteps,
    completedSteps: isTerminal ? totalSteps : completedSteps,
    currentSequence: instance.current_sequence,
    percentComplete,
    currentDepartment: currentStep?.department_name ?? null,
    isComplete: isTerminal,
  };
}

/**
 * Pure function: resolves the next step(s) from a given sequence position.
 * If the next step is part of a parallel group, returns all steps in that group.
 * If sequential, returns the single next step.
 *
 * @param steps - All steps in the template, ordered by sequence
 * @param currentSequence - The current sequence number
 * @returns Array of next step(s) to execute
 */
export function resolveNextSteps(steps: WorkflowStep[], currentSequence: number): WorkflowStep[] {
  // Find all steps with sequence greater than current
  const futureSteps = steps.filter((s) => s.sequence > currentSequence);
  if (futureSteps.length === 0) return [];

  // Get the minimum next sequence
  const nextSequence = Math.min(...futureSteps.map((s) => s.sequence));
  const nextStep = futureSteps.find((s) => s.sequence === nextSequence);

  if (!nextStep) return [];

  // If the next step is parallel, return all steps in that parallel group
  if (nextStep.is_parallel === 1 && nextStep.parallel_group !== null) {
    return steps.filter((s) => s.parallel_group === nextStep.parallel_group);
  }

  // Otherwise return just the single next step
  return [nextStep];
}

/**
 * Pure function: resolves the previous step from a given sequence position.
 * If the previous position was a parallel group, returns the first step of that group
 * (the group is treated as a single logical unit when going back).
 *
 * @param steps - All steps in the template, ordered by sequence
 * @param currentSequence - The current sequence number
 * @returns The previous step or null if at the beginning
 */
export function resolvePreviousStep(steps: WorkflowStep[], currentSequence: number): WorkflowStep | null {
  // Find all steps with sequence less than current
  const priorSteps = steps.filter((s) => s.sequence < currentSequence);
  if (priorSteps.length === 0) return null;

  // Get the maximum prior sequence
  const prevSequence = Math.max(...priorSteps.map((s) => s.sequence));
  const prevStep = priorSteps.find((s) => s.sequence === prevSequence);

  return prevStep || null;
}

/**
 * Marks a specific parallel task as complete for an RFQ.
 * If all tasks in the parallel group are now complete, allows advancement.
 *
 * @param db - D1 database binding
 * @param rfqId - The RFQ this task belongs to
 * @param companyId - The company owning this RFQ
 * @param stepId - The specific parallel step being completed
 * @param userId - The user completing the task
 * @returns Whether the entire parallel group is now complete
 */
export async function completeParallelTask(
  db: D1Database,
  rfqId: string,
  companyId: string,
  stepId: string,
  userId: string
): Promise<{ groupComplete: boolean; parallelGroup: number | null }> {
  const state = await getWorkflowState(db, rfqId, companyId);
  if (!state) throw new Error('No workflow instance found');

  const step = state.allSteps.find((s) => s.id === stepId);
  if (!step || step.is_parallel !== 1 || step.parallel_group === null) {
    throw new Error(`Step ${stepId} is not a parallel step`);
  }

  const now = new Date().toISOString();

  // Record the completion (INSERT OR REPLACE for idempotency)
  await db
    .prepare(
      `INSERT OR REPLACE INTO workflow_step_completions (id, company_id, rfq_id, step_id, completed_by, completed_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .bind(crypto.randomUUID(), companyId, rfqId, stepId, userId, now)
    .run();

  const groupComplete = await isParallelGroupComplete(db, rfqId, companyId, step.parallel_group);

  return { groupComplete, parallelGroup: step.parallel_group };
}

/**
 * Sets a workflow instance to a terminal state.
 * Used for won/lost/cancelled outcomes that bypass normal step progression.
 *
 * @param db - D1 database binding
 * @param rfqId - The RFQ to terminate
 * @param companyId - The company owning this RFQ
 * @param terminalState - The terminal state to set
 */
export async function setTerminalState(
  db: D1Database,
  rfqId: string,
  companyId: string,
  terminalState: 'completed' | 'won' | 'lost' | 'cancelled'
): Promise<void> {
  if (!TERMINAL_STATES.includes(terminalState)) {
    throw new Error(`Invalid terminal state: ${terminalState}`);
  }

  const now = new Date().toISOString();

  await db
    .prepare(
      `UPDATE workflow_instances SET status = ?, completed_at = ?, current_step_id = NULL WHERE rfq_id = ? AND company_id = ? AND status = 'active'`
    )
    .bind(terminalState, now, rfqId, companyId)
    .run();

  await db
    .prepare(`UPDATE rfqs SET status = ? WHERE id = ? AND company_id = ?`)
    .bind(terminalState, rfqId, companyId)
    .run();
}

/**
 * Validates whether a transition from the current step to a target step is valid.
 * A transition is valid if the target is the natural next step, or if it's within
 * the same parallel group, or if the user is going to a terminal state.
 *
 * @param steps - All template steps
 * @param currentSequence - Current sequence position
 * @param targetStepId - The target step ID
 * @returns Whether the transition is valid and the reason if not
 */
export function validateTransition(
  steps: WorkflowStep[],
  currentSequence: number,
  targetStepId: string
): { valid: boolean; reason?: string } {
  const targetStep = steps.find((s) => s.id === targetStepId);
  if (!targetStep) {
    return { valid: false, reason: 'Target step not found in template' };
  }

  // Forward progression is always valid
  if (targetStep.sequence > currentSequence) {
    return { valid: true };
  }

  // Same sequence (parallel group member) is valid
  if (targetStep.sequence === currentSequence) {
    return { valid: true };
  }

  // Backward movement is not allowed through normal advancement
  return { valid: false, reason: 'Cannot move backward in workflow through advancement' };
}
