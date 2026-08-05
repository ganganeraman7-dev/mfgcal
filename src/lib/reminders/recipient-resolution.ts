/**
 * Recipient Resolution Utility — RFQ Communication System
 *
 * Resolves recipients for Send Reminder, Manager Escalation, and Management Escalation.
 * Uses EXACT workflow_step_id for repeated-department safety.
 *
 * CRITICAL FIX: Supports PARALLEL workflow stages by resolving ALL pending tasks
 * in the current parallel group, not just the single task pointed to by current_step_id.
 */

export interface ResolvedRecipient {
  user_id: string;
  name: string;
  email: string;
  department_name: string;
  department_id: string;
  role: string; // 'Step Owner' | 'Department Manager' | 'Management' | 'Workflow Participant' | 'Company User'
  is_external: false;
}

export interface ExternalRecipient {
  email: string;
  name?: string;
  is_external: true;
}

export type Recipient = ResolvedRecipient | ExternalRecipient;

export interface WorkflowParticipant {
  user_id: string;
  name: string;
  email: string;
  department_name: string;
  department_id: string;
  role: string; // What role they play in this RFQ workflow
}

/**
 * Represents a single currently-actionable RFQ workflow task.
 * A parallel group may have multiple of these simultaneously.
 */
export interface ActionableTask {
  task_id: string;
  workflow_step_id: string;
  department_id: string;
  department_name: string;
  assigned_user_id: string | null;
  assigned_user_name: string | null;
  assigned_user_email: string | null;
  assigned_user_active: boolean;
  status: string;
  target_date: string | null;
  /** True if the owner is missing (no assigned_to or user not found) */
  owner_missing: boolean;
  /** True if the owner exists but has no email configured */
  email_missing: boolean;
  /** True if the owner references an inactive user */
  owner_inactive: boolean;
}

/**
 * Result from the canonical resolver.
 */
export interface ActionableTasksResult {
  tasks: ActionableTask[];
  /** The workflow step name / parallel group label for subject generation */
  stage_label: string;
  /** Whether the current stage is a parallel group */
  is_parallel: boolean;
  /** The parallel_group number (null for sequential) */
  parallel_group: number | null;
  /** The workflow_step_id of the primary current step (from workflow_instances.current_step_id) */
  primary_step_id: string | null;
}

// ══════════════════════════════════════════════════════════════════════════════
// CANONICAL RESOLVER: resolveCurrentlyActionableRfqTasks()
//
// This is the ONE canonical resolver for all communication defaults.
// It returns ALL currently actionable tasks for the RFQ, correctly handling:
//   - Sequential stages (1 task)
//   - Parallel groups (N tasks — one per department in the group)
//   - Repeated departments (exact workflow_step_id identity)
//   - Legacy NULL workflow_step_id (safe fallback rules)
//   - Missing owners, inactive users, missing emails
// ══════════════════════════════════════════════════════════════════════════════

export async function resolveCurrentlyActionableRfqTasks(
  db: D1Database,
  companyId: string,
  rfqId: string
): Promise<ActionableTasksResult> {
  const emptyResult: ActionableTasksResult = {
    tasks: [],
    stage_label: '',
    is_parallel: false,
    parallel_group: null,
    primary_step_id: null,
  };

  // 1. Get active workflow instance
  const wi = await db.prepare(
    `SELECT id, current_step_id, current_sequence, template_id
     FROM workflow_instances
     WHERE rfq_id = ? AND company_id = ? AND status = 'active'
     ORDER BY started_at DESC LIMIT 1`
  ).bind(rfqId, companyId).first<{
    id: string;
    current_step_id: string | null;
    current_sequence: number;
    template_id: string;
  }>();

  if (!wi?.current_step_id) {
    // ──────────────────────────────────────────────────────────────────────────
    // FALLBACK: No workflow instance exists (demo data, pre-workflow-engine RFQs).
    // Resolve recipients DIRECTLY from rfq_department_tasks — analogous to how
    // Project Tracking resolves from project_tasks.assigned_user_id.
    //
    // This mirrors the reliable Project system approach: go directly to the
    // task table without requiring workflow engine intermediate tables.
    // ──────────────────────────────────────────────────────────────────────────
    const fallbackTasks = await db.prepare(`
      SELECT dt.id as task_id, dt.department_id, dt.assigned_to, dt.target_date, dt.status,
             dt.workflow_step_id,
             u.id as user_id, u.name as user_name, u.email as user_email,
             CASE WHEN u.status = 'active' THEN 1 ELSE 0 END as is_active,
             d.department_name
      FROM rfq_department_tasks dt
      LEFT JOIN users u ON dt.assigned_to = u.id AND u.company_id = ?
      LEFT JOIN departments d ON dt.department_id = d.id
      WHERE dt.rfq_id = ? AND dt.company_id = ?
        AND dt.status NOT IN ('completed', 'rejected')
      ORDER BY d.sort_order, d.department_name, dt.created_at DESC
    `).bind(companyId, rfqId, companyId).all<{
      task_id: string;
      department_id: string;
      assigned_to: string | null;
      target_date: string | null;
      status: string;
      workflow_step_id: string | null;
      user_id: string | null;
      user_name: string | null;
      user_email: string | null;
      is_active: number;
      department_name: string | null;
    }>();

    const fallbackResults = fallbackTasks.results || [];
    if (fallbackResults.length === 0) {
      return emptyResult;
    }

    // Deduplicate by department_id (keep first = most recent for each dept)
    const seenDepts = new Set<string>();
    const tasks: ActionableTask[] = [];

    for (const row of fallbackResults) {
      if (seenDepts.has(row.department_id)) continue;
      seenDepts.add(row.department_id);

      const ownerMissing = !row.user_id;
      const emailMissing = !!row.user_id && !row.user_email;
      const ownerInactive = !!row.user_id && row.is_active === 0;

      tasks.push({
        task_id: row.task_id,
        workflow_step_id: row.workflow_step_id || '',
        department_id: row.department_id,
        department_name: row.department_name || '',
        assigned_user_id: row.user_id || null,
        assigned_user_name: row.user_name || null,
        assigned_user_email: row.user_email || null,
        assigned_user_active: row.is_active === 1,
        status: row.status || 'assigned',
        target_date: row.target_date || null,
        owner_missing: ownerMissing,
        email_missing: emailMissing,
        owner_inactive: ownerInactive,
      });
    }

    const isParallelFallback = tasks.length > 1;
    const stageLabel = isParallelFallback ? 'Department Review' : (tasks[0]?.department_name || '');

    return {
      tasks,
      stage_label: stageLabel,
      is_parallel: isParallelFallback,
      parallel_group: null,
      primary_step_id: null,
    };
  }

  // 2. Get the current step to determine if it's parallel
  const currentStep = await db.prepare(
    `SELECT id, department_name, department_id, sequence, is_parallel, parallel_group
     FROM workflow_template_steps WHERE id = ?`
  ).bind(wi.current_step_id).first<{
    id: string;
    department_name: string;
    department_id: string;
    sequence: number;
    is_parallel: number;
    parallel_group: number | null;
  }>();

  if (!currentStep) {
    return emptyResult;
  }

  // 3. Determine ALL steps in the current actionable group
  let activeStepIds: string[];
  let isParallel = false;
  let parallelGroup: number | null = null;
  let stageLabel = currentStep.department_name;

  if (currentStep.is_parallel === 1 && currentStep.parallel_group !== null) {
    // PARALLEL: Get ALL steps in this parallel group
    isParallel = true;
    parallelGroup = currentStep.parallel_group;
    stageLabel = 'Department Review'; // Generic label for parallel stages

    const groupSteps = await db.prepare(
      `SELECT id, department_name, department_id
       FROM workflow_template_steps
       WHERE template_id = ? AND parallel_group = ?
       ORDER BY sequence`
    ).bind(wi.template_id, currentStep.parallel_group).all<{
      id: string;
      department_name: string;
      department_id: string;
    }>();

    activeStepIds = (groupSteps.results || []).map(s => s.id);
  } else {
    // SEQUENTIAL: Only the single current step
    activeStepIds = [currentStep.id];
  }

  if (activeStepIds.length === 0) {
    return emptyResult;
  }

  // 4. Get completion status — exclude already-completed parallel tasks
  const completionPlaceholders = activeStepIds.map(() => '?').join(',');
  const completions = await db.prepare(
    `SELECT step_id FROM workflow_step_completions
     WHERE rfq_id = ? AND company_id = ? AND step_id IN (${completionPlaceholders})`
  ).bind(rfqId, companyId, ...activeStepIds).all<{ step_id: string }>();

  const completedStepIds = new Set((completions.results || []).map(c => c.step_id));

  // Filter to only PENDING (not yet completed) steps
  const pendingStepIds = activeStepIds.filter(id => !completedStepIds.has(id));

  if (pendingStepIds.length === 0) {
    // All tasks in this group are completed — no actionable tasks
    return { ...emptyResult, stage_label: stageLabel, is_parallel: isParallel, parallel_group: parallelGroup, primary_step_id: wi.current_step_id };
  }

  // 5. Get the step metadata for pending steps
  const stepPlaceholders = pendingStepIds.map(() => '?').join(',');
  const pendingSteps = await db.prepare(
    `SELECT id, department_name, department_id
     FROM workflow_template_steps
     WHERE id IN (${stepPlaceholders})`
  ).bind(...pendingStepIds).all<{
    id: string;
    department_name: string;
    department_id: string;
  }>();

  const stepMap = new Map<string, { department_name: string; department_id: string }>();
  for (const s of (pendingSteps.results || [])) {
    stepMap.set(s.id, { department_name: s.department_name, department_id: s.department_id });
  }

  // 6. Resolve rfq_department_tasks for each pending step
  const tasks: ActionableTask[] = [];

  for (const stepId of pendingStepIds) {
    const stepMeta = stepMap.get(stepId);
    if (!stepMeta) continue;

    // Try to find task by workflow_step_id first (exact match)
    let deptTask = await db.prepare(`
      SELECT dt.id as task_id, dt.assigned_to, dt.target_date, dt.status,
             u.id as user_id, u.name as user_name, u.email as user_email,
             CASE WHEN u.status = 'active' THEN 1 ELSE 0 END as is_active
      FROM rfq_department_tasks dt
      LEFT JOIN users u ON dt.assigned_to = u.id AND u.company_id = ?
      WHERE dt.rfq_id = ? AND dt.company_id = ?
        AND dt.workflow_step_id = ?
        AND dt.status NOT IN ('completed', 'rejected')
      ORDER BY dt.created_at DESC LIMIT 1
    `).bind(companyId, rfqId, companyId, stepId).first<any>();

    // Legacy fallback: if no task with workflow_step_id, try department_id
    // SAFETY: Only if this department appears ONCE in the template (unambiguous)
    if (!deptTask) {
      // First, try matching by the template step's department_id directly
      const deptOccurrences = await db.prepare(
        `SELECT COUNT(*) as cnt FROM workflow_template_steps
         WHERE template_id = ? AND department_id = ?`
      ).bind(wi.template_id, stepMeta.department_id).first<{ cnt: number }>();

      if ((deptOccurrences?.cnt || 0) <= 1) {
        deptTask = await db.prepare(`
          SELECT dt.id as task_id, dt.assigned_to, dt.target_date, dt.status,
                 u.id as user_id, u.name as user_name, u.email as user_email,
                 CASE WHEN u.status = 'active' THEN 1 ELSE 0 END as is_active
          FROM rfq_department_tasks dt
          LEFT JOIN users u ON dt.assigned_to = u.id AND u.company_id = ?
          WHERE dt.rfq_id = ? AND dt.company_id = ?
            AND dt.department_id = ?
            AND dt.workflow_step_id IS NULL
            AND dt.status NOT IN ('completed', 'rejected')
          ORDER BY dt.created_at DESC LIMIT 1
        `).bind(companyId, rfqId, companyId, stepMeta.department_id).first<any>();
      }

      // If still no match: the template step's department_id may not match the actual
      // departments table (phantom IDs from template creation). Resolve by department_name.
      if (!deptTask && stepMeta.department_name) {
        // Find the REAL department_id via department_name match
        const realDept = await db.prepare(
          `SELECT id FROM departments WHERE company_id = ? AND LOWER(department_name) = LOWER(?)`
        ).bind(companyId, stepMeta.department_name).first<{ id: string }>();

        if (realDept?.id && realDept.id !== stepMeta.department_id) {
          // Check ambiguity: does this department_name appear more than once in the template?
          const nameOccurrences = await db.prepare(
            `SELECT COUNT(*) as cnt FROM workflow_template_steps
             WHERE template_id = ? AND LOWER(department_name) = LOWER(?)`
          ).bind(wi.template_id, stepMeta.department_name).first<{ cnt: number }>();

          if ((nameOccurrences?.cnt || 0) <= 1) {
            deptTask = await db.prepare(`
              SELECT dt.id as task_id, dt.assigned_to, dt.target_date, dt.status,
                     u.id as user_id, u.name as user_name, u.email as user_email,
                     CASE WHEN u.status = 'active' THEN 1 ELSE 0 END as is_active
              FROM rfq_department_tasks dt
              LEFT JOIN users u ON dt.assigned_to = u.id AND u.company_id = ?
              WHERE dt.rfq_id = ? AND dt.company_id = ?
                AND dt.department_id = ?
                AND dt.workflow_step_id IS NULL
                AND dt.status NOT IN ('completed', 'rejected')
              ORDER BY dt.created_at DESC LIMIT 1
            `).bind(companyId, rfqId, companyId, realDept.id).first<any>();
          }
          // If nameOccurrences > 1 and no workflow_step_id: AMBIGUOUS — do NOT resolve.
        }
      }
      // If deptOccurrences > 1: AMBIGUOUS — do NOT resolve. Leave owner_missing = true.
    }

    if (deptTask) {
      const ownerMissing = !deptTask.user_id;
      const emailMissing = deptTask.user_id && !deptTask.user_email;
      const ownerInactive = deptTask.user_id && deptTask.is_active === 0;

      tasks.push({
        task_id: deptTask.task_id,
        workflow_step_id: stepId,
        department_id: stepMeta.department_id,
        department_name: stepMeta.department_name,
        assigned_user_id: deptTask.user_id || null,
        assigned_user_name: deptTask.user_name || null,
        assigned_user_email: deptTask.user_email || null,
        assigned_user_active: deptTask.is_active === 1,
        status: deptTask.status || 'assigned',
        target_date: deptTask.target_date || null,
        owner_missing: ownerMissing,
        email_missing: !!emailMissing,
        owner_inactive: !!ownerInactive,
      });
    } else {
      // No task found for this step — owner_missing
      tasks.push({
        task_id: '',
        workflow_step_id: stepId,
        department_id: stepMeta.department_id,
        department_name: stepMeta.department_name,
        assigned_user_id: null,
        assigned_user_name: null,
        assigned_user_email: null,
        assigned_user_active: false,
        status: 'pending',
        target_date: null,
        owner_missing: true,
        email_missing: false,
        owner_inactive: false,
      });
    }
  }

  // ──────────────────────────────────────────────────────────────────────────
  // CRITICAL FALLBACK: If workflow-based resolution produced ONLY owner_missing
  // tasks (every task_id is empty), the workflow_step_id / department_id matching
  // chain failed entirely. This happens in production when:
  //   - rfq_department_tasks.workflow_step_id is NULL (never set by rfq-pipeline.ts)
  //   - workflow_template_steps.department_id is a random UUID (not real dept ID)
  //   - department_name text matching fails (typos, trailing spaces, etc.)
  //
  // Fall back to the DIRECT resolution approach — the same approach that works
  // when no workflow_instance exists, and the same approach Project Tracking uses
  // (query task table directly by rfq_id + status, no workflow engine indirection).
  // ──────────────────────────────────────────────────────────────────────────
  const allOwnerMissing = tasks.length > 0 && tasks.every(t => t.owner_missing && t.task_id === '');

  if (allOwnerMissing) {
    const directTasks = await db.prepare(`
      SELECT dt.id as task_id, dt.department_id, dt.assigned_to, dt.target_date, dt.status,
             dt.workflow_step_id,
             u.id as user_id, u.name as user_name, u.email as user_email,
             CASE WHEN u.status = 'active' THEN 1 ELSE 0 END as is_active,
             d.department_name
      FROM rfq_department_tasks dt
      LEFT JOIN users u ON dt.assigned_to = u.id AND u.company_id = ?
      LEFT JOIN departments d ON dt.department_id = d.id
      WHERE dt.rfq_id = ? AND dt.company_id = ?
        AND dt.status NOT IN ('completed', 'rejected')
      ORDER BY d.sort_order, d.department_name, dt.created_at DESC
    `).bind(companyId, rfqId, companyId).all<{
      task_id: string;
      department_id: string;
      assigned_to: string | null;
      target_date: string | null;
      status: string;
      workflow_step_id: string | null;
      user_id: string | null;
      user_name: string | null;
      user_email: string | null;
      is_active: number;
      department_name: string | null;
    }>();

    const directResults = directTasks.results || [];
    if (directResults.length > 0) {
      // Deduplicate by department_id (keep first = most recent for each dept)
      const seenDepts = new Set<string>();
      const resolvedTasks: ActionableTask[] = [];

      for (const row of directResults) {
        if (seenDepts.has(row.department_id)) continue;
        seenDepts.add(row.department_id);

        const ownerMissing = !row.user_id;
        const emailMissing = !!row.user_id && !row.user_email;
        const ownerInactive = !!row.user_id && row.is_active === 0;

        resolvedTasks.push({
          task_id: row.task_id,
          workflow_step_id: row.workflow_step_id || '',
          department_id: row.department_id,
          department_name: row.department_name || '',
          assigned_user_id: row.user_id || null,
          assigned_user_name: row.user_name || null,
          assigned_user_email: row.user_email || null,
          assigned_user_active: row.is_active === 1,
          status: row.status || 'assigned',
          target_date: row.target_date || null,
          owner_missing: ownerMissing,
          email_missing: emailMissing,
          owner_inactive: ownerInactive,
        });
      }

      // Use resolved tasks instead of the failed workflow tasks
      return {
        tasks: resolvedTasks,
        stage_label: resolvedTasks.length > 1 ? 'Department Review' : (resolvedTasks[0]?.department_name || stageLabel),
        is_parallel: resolvedTasks.length > 1 || isParallel,
        parallel_group: parallelGroup,
        primary_step_id: wi.current_step_id,
      };
    }
  }

  return {
    tasks,
    stage_label: stageLabel,
    is_parallel: isParallel,
    parallel_group: parallelGroup,
    primary_step_id: wi.current_step_id,
  };
}


// ══════════════════════════════════════════════════════════════════════════════
// LEGACY: resolveCurrentStepOwner() — kept for backward compatibility with
// automatic communication processor (cron.ts) which only sends to the single
// current-step owner. The new manual communication UI uses
// resolveCurrentlyActionableRfqTasks() instead.
// ══════════════════════════════════════════════════════════════════════════════

/**
 * Resolve the current pending workflow step owner (SINGULAR).
 * For parallel workflows, this only returns the owner of the first step in the group
 * (the one pointed to by current_step_id). For full parallel support, use
 * resolveCurrentlyActionableRfqTasks() instead.
 *
 * Resolution order:
 *   1. workflow_instances.current_step_id → rfq_department_tasks WHERE workflow_step_id = current_step_id
 *   2. If no workflow_step_id match, try department_id match (legacy fallback, only if unambiguous)
 *   3. Return null if no owner found (DO NOT GUESS)
 *
 * CRITICAL: Uses workflow_step_id FIRST. This handles repeated departments correctly.
 */
export async function resolveCurrentStepOwner(
  db: D1Database,
  companyId: string,
  rfqId: string
): Promise<{ recipient: ResolvedRecipient | null; stepName: string; departmentName: string; workflowStepId: string | null }> {
  // 1. Get active workflow instance
  const wi = await db.prepare(
    `SELECT current_step_id FROM workflow_instances WHERE rfq_id = ? AND company_id = ? AND status = 'active'`
  ).bind(rfqId, companyId).first<{ current_step_id: string | null }>();

  if (!wi?.current_step_id) {
    return { recipient: null, stepName: '', departmentName: '', workflowStepId: null };
  }

  // 2. Get step details
  const step = await db.prepare(
    `SELECT id, department_name, department_id, sequence FROM workflow_template_steps WHERE id = ?`
  ).bind(wi.current_step_id).first<{ id: string; department_name: string; department_id: string; sequence: number }>();

  if (!step) {
    return { recipient: null, stepName: '', departmentName: '', workflowStepId: wi.current_step_id };
  }

  // 3. Find dept task for THIS SPECIFIC STEP (workflow_step_id match first)
  const deptTask = await db.prepare(`
    SELECT dt.assigned_to, dt.target_date, u.id as user_id, u.name, u.email
    FROM rfq_department_tasks dt
    LEFT JOIN users u ON dt.assigned_to = u.id AND u.company_id = ?
    WHERE dt.rfq_id = ? AND dt.company_id = ?
      AND dt.workflow_step_id = ?
      AND dt.status NOT IN ('completed', 'rejected')
    ORDER BY dt.created_at DESC LIMIT 1
  `).bind(companyId, rfqId, companyId, wi.current_step_id).first<any>();

  if (deptTask?.user_id && deptTask.email) {
    return {
      recipient: {
        user_id: deptTask.user_id,
        name: deptTask.name || '',
        email: deptTask.email,
        department_name: step.department_name,
        department_id: step.department_id,
        role: 'Step Owner',
        is_external: false,
      },
      stepName: step.department_name,
      departmentName: step.department_name,
      workflowStepId: wi.current_step_id,
    };
  }

  // 4. Fallback: dept task by department_id (for legacy data without workflow_step_id)
  // SAFETY: If this department_id appears MULTIPLE times in the template, the legacy
  // fallback is AMBIGUOUS — we cannot determine which occurrence the task belongs to.
  const templateStepsForDept = await db.prepare(
    `SELECT id FROM workflow_template_steps WHERE template_id = (
      SELECT template_id FROM workflow_template_steps WHERE id = ?
    ) AND department_id = ?`
  ).bind(wi.current_step_id, step.department_id).all<{ id: string }>();

  const deptOccurrences = templateStepsForDept.results?.length || 0;

  // Only use legacy department_id fallback if department appears EXACTLY ONCE (unambiguous)
  if (deptOccurrences <= 1) {
    const deptTaskFallback = await db.prepare(`
      SELECT dt.assigned_to, dt.target_date, u.id as user_id, u.name, u.email
      FROM rfq_department_tasks dt
      LEFT JOIN users u ON dt.assigned_to = u.id AND u.company_id = ?
      WHERE dt.rfq_id = ? AND dt.company_id = ?
        AND dt.department_id = ?
        AND dt.workflow_step_id IS NULL
        AND dt.status NOT IN ('completed', 'rejected')
      ORDER BY dt.created_at DESC LIMIT 1
    `).bind(companyId, rfqId, companyId, step.department_id).first<any>();

    if (deptTaskFallback?.user_id && deptTaskFallback.email) {
      return {
        recipient: {
          user_id: deptTaskFallback.user_id,
          name: deptTaskFallback.name || '',
          email: deptTaskFallback.email,
          department_name: step.department_name,
          department_id: step.department_id,
          role: 'Step Owner',
          is_external: false,
        },
        stepName: step.department_name,
        departmentName: step.department_name,
        workflowStepId: wi.current_step_id,
      };
    }
  }

  // 5. No owner found — DO NOT GUESS.
  // SAFETY: rfq.assigned_to / rfq.user_id is the RFQ creator (typically BD/Sales).
  // They are NOT the owner of the current workflow step.
  return { recipient: null, stepName: step.department_name, departmentName: step.department_name, workflowStepId: wi.current_step_id };
}

// ══════════════════════════════════════════════════════════════════════════════
// WORKFLOW PARTICIPANTS
// ══════════════════════════════════════════════════════════════════════════════

/**
 * Get all participants in this RFQ's workflow.
 * Sources:
 *   - rfq_department_tasks.assigned_to (each dept task assignee)
 *   - rfq.assigned_to / rfq.user_id (BD owner)
 *   - workflow_step_completions.completed_by (anyone who has completed a step)
 *
 * FIX: Uses LEFT JOIN on departments and verifies user exists via company_id in JOIN.
 */
export async function getWorkflowParticipants(
  db: D1Database,
  companyId: string,
  rfqId: string
): Promise<WorkflowParticipant[]> {
  const participants = new Map<string, WorkflowParticipant>();

  // 1. Department task assignees — ALL tasks for this RFQ
  // JOIN on users with company_id ensures tenant isolation
  const taskAssignees = await db.prepare(`
    SELECT DISTINCT dt.assigned_to, u.name, u.email, u.status as user_status,
           d.department_name, d.id as department_id
    FROM rfq_department_tasks dt
    JOIN users u ON dt.assigned_to = u.id AND u.company_id = ?
    LEFT JOIN departments d ON dt.department_id = d.id
    WHERE dt.rfq_id = ? AND dt.company_id = ? AND dt.assigned_to IS NOT NULL
  `).bind(companyId, rfqId, companyId).all<any>();

  for (const row of (taskAssignees.results || [])) {
    if (row.email && row.assigned_to && !participants.has(row.assigned_to)) {
      participants.set(row.assigned_to, {
        user_id: row.assigned_to,
        name: row.name || '',
        email: row.email,
        department_name: row.department_name || '',
        department_id: row.department_id || '',
        role: 'Department Reviewer',
      });
    }
  }

  // 2. RFQ owner / assigned_to
  const rfq = await db.prepare(
    `SELECT assigned_to, user_id FROM rfqs WHERE id = ? AND company_id = ?`
  ).bind(rfqId, companyId).first<{ assigned_to: string | null; user_id: string | null }>();

  const ownerIds = [rfq?.assigned_to, rfq?.user_id].filter(Boolean) as string[];
  for (const oid of ownerIds) {
    if (!participants.has(oid)) {
      const u = await db.prepare(
        `SELECT id, name, email, access_type FROM users WHERE id = ? AND company_id = ?`
      ).bind(oid, companyId).first<any>();
      if (u?.email) {
        const deptName = u.access_type ? u.access_type.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase()) : '';
        participants.set(u.id, {
          user_id: u.id,
          name: u.name || '',
          email: u.email,
          department_name: deptName,
          department_id: '',
          role: 'RFQ Owner',
        });
      }
    }
  }

  // 3. Step completions (people who already completed steps)
  const completions = await db.prepare(`
    SELECT DISTINCT wsc.completed_by, u.name, u.email, u.access_type
    FROM workflow_step_completions wsc
    JOIN users u ON wsc.completed_by = u.id AND u.company_id = ?
    WHERE wsc.rfq_id = ? AND wsc.company_id = ? AND wsc.completed_by IS NOT NULL
  `).bind(companyId, rfqId, companyId).all<any>();

  for (const row of (completions.results || [])) {
    if (row.email && row.completed_by && !participants.has(row.completed_by)) {
      const deptName = row.access_type ? row.access_type.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase()) : '';
      participants.set(row.completed_by, {
        user_id: row.completed_by,
        name: row.name || '',
        email: row.email,
        department_name: deptName,
        department_id: '',
        role: 'Previous Reviewer',
      });
    }
  }

  return [...participants.values()];
}

/**
 * Search active company users (tenant-isolated).
 * Searches by name, email, or department.
 * Excludes users already in excludeIds (to avoid showing already-selected).
 */
export async function searchCompanyUsers(
  db: D1Database,
  companyId: string,
  query: string,
  excludeIds: string[] = []
): Promise<{ user_id: string; name: string; email: string; department_name: string; department_id: string }[]> {
  const searchTerm = `%${query.toLowerCase()}%`;

  // Search by name, email, or department
  const results = await db.prepare(`
    SELECT u.id, u.name, u.email, u.access_type,
           d.department_name, d.id as department_id
    FROM users u
    LEFT JOIN departments d ON u.department = d.department_name AND d.company_id = u.company_id
    WHERE u.company_id = ? AND u.status = 'active'
      AND (LOWER(u.name) LIKE ? OR LOWER(u.email) LIKE ? OR LOWER(COALESCE(d.department_name, u.access_type, '')) LIKE ?)
    ORDER BY u.name
    LIMIT 20
  `).bind(companyId, searchTerm, searchTerm, searchTerm).all<any>();

  const excludeSet = new Set(excludeIds);
  return (results.results || [])
    .filter((r: any) => !excludeSet.has(r.id))
    .map((r: any) => ({
      user_id: r.id,
      name: r.name || '',
      email: r.email || '',
      department_name: r.department_name || (r.access_type ? r.access_type.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase()) : ''),
      department_id: r.department_id || '',
    }));
}
