/**
 * Activity Planning Service — Schedule Editing, Manual Activities, Hierarchy, Reorder
 *
 * Pre-Phase 7.6 Enhancement: Project Activity Planning & Schedule Management
 *
 * Responsibilities:
 *   - Edit live activity schedules (duration, start, finish) with working calendar
 *   - Create manual activities (not from template)
 *   - Create subactivities (parent-child hierarchy)
 *   - Reorder activities (drag/drop persistent ordering)
 *   - Parent activity rollup (progress aggregation)
 *   - Validate schedule edits (deterministic rules)
 *   - Trigger dependency propagation after schedule changes
 *
 * Reuses (does NOT duplicate):
 *   - Project Scheduling Service — recalculateProjectSchedule()
 *   - Calendar Calculation Engine — addWorkingDays(), countWorkingDays()
 *   - Project Dependency Service — dependency validation
 *   - Activity Ownership Service — assignment on manual activities
 *   - Project Timeline Service — audit events
 *
 * Architecture Principle:
 *   Template = default. Project activities = independent runtime source of truth.
 *   Editing a project activity NEVER modifies the template.
 *   Actual dates are NEVER overwritten by replanning.
 */

import { addWorkingDays, countWorkingDays } from '../calendar/calendar-calculation-engine';
import { recalculateProjectSchedule } from './project-scheduling-service';
import { recordTimelineEvent } from './project-timeline-service';
import { logAudit } from '../audit';
import { createAssignmentNotification } from './activity-assignment-notification-service';
import type { ServiceResult } from './types';

// ─── Type Definitions ─────────────────────────────────────────────────────────

export type ActivitySource = 'template' | 'manual';

export type ScheduleEditCase = 'start_and_duration' | 'start_and_finish' | 'duration_only' | 'finish_only' | 'finish_and_duration' | 'start_only';

export interface EditScheduleInput {
  task_id: string;
  planned_start?: string | null;
  planned_finish?: string | null;
  estimated_duration_days?: number | null;
}

export interface EditScheduleResult {
  task_id: string;
  planned_start: string | null;
  planned_finish: string | null;
  estimated_duration_days: number;
  case_applied: ScheduleEditCase;
  propagation_triggered: boolean;
  tasks_affected: number;
  /** When the engine adjusts dates to enforce dependency constraints, explains why */
  schedule_adjustment?: string;
}

export interface CreateActivityInput {
  project_id: string;
  task_name: string;
  task_code?: string;
  description?: string | null;
  category?: string | null;
  parent_task_id?: string | null;
  assigned_department_id?: string | null;
  assigned_department?: string | null;
  assigned_user_id?: string | null;
  priority?: 'low' | 'medium' | 'high' | 'critical';
  estimated_duration_days?: number;
  planned_start?: string | null;
  planned_finish?: string | null;
  is_required?: boolean;
  is_milestone?: boolean;
  predecessor_task_id?: string | null;
  dependency_type?: 'FS' | 'SS' | 'FF' | 'SF';
}

export interface CreateActivityResult {
  task: {
    id: string;
    task_code: string;
    task_name: string;
    parent_task_id: string | null;
    activity_source: ActivitySource;
    sort_order: number;
    planned_start: string | null;
    planned_finish: string | null;
    estimated_duration_days: number;
  };
  dependency_created: boolean;
  schedule_recalculated: boolean;
}

export interface ReorderInput {
  task_id: string;
  new_sort_order: number;
  new_parent_task_id?: string | null;
}

export interface ReorderResult {
  task_id: string;
  old_sort_order: number;
  new_sort_order: number;
  old_parent_task_id: string | null;
  new_parent_task_id: string | null;
  siblings_reordered: number;
  subtree_moved: number; // count of descendant tasks moved with parent
}

export interface HierarchyTask {
  id: string;
  task_name: string;
  task_code: string;
  parent_task_id: string | null;
  sort_order: number;
  status: string;
  progress_percentage: number;
  estimated_duration_days: number;
  planned_start: string | null;
  planned_finish: string | null;
  actual_start: string | null;
  actual_finish: string | null;
  assigned_department: string | null;
  assigned_user_id: string | null;
  priority: string;
  is_critical: number;
  activity_source: string | null;
  is_milestone: number;
  children: HierarchyTask[];
}

export interface ParentRollup {
  task_id: string;
  progress_percentage: number;
  child_count: number;
  completed_children: number;
  earliest_start: string | null;
  latest_finish: string | null;
}

// ─── Schedule Editing ─────────────────────────────────────────────────────────

/**
 * Edit an activity's planned schedule.
 * Applies deterministic calculation rules:
 *   CASE A: Start + Duration → calculate Finish
 *   CASE B: Start + Finish → calculate Duration
 *   CASE C: Duration only → keep Start, recalculate Finish
 *   CASE D: Finish only → keep Start, recalculate Duration
 *
 * After editing, triggers schedule propagation to dependent activities.
 * NEVER modifies actual_start or actual_finish.
 * NEVER modifies the source template.
 */
export async function editActivitySchedule(
  db: D1Database,
  companyId: string,
  projectId: string,
  userId: string,
  input: EditScheduleInput,
): Promise<ServiceResult<EditScheduleResult>> {
  const { task_id, planned_start, planned_finish, estimated_duration_days } = input;

  // 1. Load task and project
  const task = await db.prepare(
    `SELECT id, task_name, planned_start, planned_finish, estimated_duration_days,
            actual_start, actual_finish, status, project_id, schedule_mode
     FROM project_tasks WHERE id = ? AND project_id = ? AND company_id = ?`
  ).bind(task_id, projectId, companyId).first<any>();

  if (!task) {
    return { success: false, error: 'Activity not found.' };
  }

  const project = await db.prepare(
    `SELECT calendar_id FROM projects WHERE id = ? AND company_id = ?`
  ).bind(projectId, companyId).first<any>();

  if (!project?.calendar_id) {
    return { success: false, error: 'Project has no calendar assigned.' };
  }

  const calendarId = project.calendar_id;

  // 2. Normalize input dates before processing
  function normDate(val: string | null | undefined): string | null | undefined {
    if (val === undefined || val === null) return val;
    const trimmed = val.trim();
    if (!trimmed) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    const ddmm = trimmed.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})$/);
    if (ddmm) return `${ddmm[3]}-${ddmm[2].padStart(2,'0')}-${ddmm[1].padStart(2,'0')}`;
    const d = new Date(trimmed);
    if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
    return trimmed; // pass through, let downstream validate
  }

  const normalizedStart = normDate(planned_start) as string | null | undefined;
  const normalizedFinish = normDate(planned_finish) as string | null | undefined;

  // 3. Determine which case applies
  const hasStart = normalizedStart !== undefined && normalizedStart !== null;
  const hasFinish = normalizedFinish !== undefined && normalizedFinish !== null;
  const hasDuration = estimated_duration_days !== undefined && estimated_duration_days !== null;

  let caseApplied: ScheduleEditCase;
  let newStart: string | null = task.planned_start;
  let newFinish: string | null = task.planned_finish;
  let newDuration: number = task.estimated_duration_days;

  if (hasStart && hasDuration && !hasFinish) {
    // CASE A: Start + Duration → calculate Finish
    caseApplied = 'start_and_duration';
    newStart = normalizedStart!;
    newDuration = estimated_duration_days!;
    if (newDuration < 0) return { success: false, error: 'Duration cannot be negative.' };
    if (newDuration === 0) {
      newFinish = newStart;
    } else {
      const calcResult = await addWorkingDays(db, calendarId, newStart, newDuration);
      if (!calcResult.success || !calcResult.data) {
        return { success: false, error: calcResult.error || 'Failed to calculate finish date.' };
      }
      newFinish = calcResult.data.end_date;
    }
  } else if (hasStart && hasFinish && !hasDuration) {
    // CASE B: Start + Finish → calculate Duration
    caseApplied = 'start_and_finish';
    newStart = normalizedStart!;
    newFinish = normalizedFinish!;
    if (newFinish < newStart) {
      return { success: false, error: 'Planned finish cannot be before planned start.' };
    }
    const countResult = await countWorkingDays(db, calendarId, newStart, newFinish);
    if (!countResult.success || countResult.data === undefined) {
      return { success: false, error: countResult.error || 'Failed to count working days.' };
    }
    newDuration = countResult.data.working_days;
  } else if (hasDuration && !hasStart && !hasFinish) {
    // CASE C: Duration only → keep Start, recalculate Finish
    caseApplied = 'duration_only';
    newDuration = estimated_duration_days!;
    if (newDuration < 0) return { success: false, error: 'Duration cannot be negative.' };
    if (newStart) {
      if (newDuration === 0) {
        newFinish = newStart;
      } else {
        const calcResult = await addWorkingDays(db, calendarId, newStart, newDuration);
        if (!calcResult.success || !calcResult.data) {
          return { success: false, error: calcResult.error || 'Failed to calculate finish date.' };
        }
        newFinish = calcResult.data.end_date;
      }
    }
  } else if (hasFinish && !hasStart && !hasDuration) {
    // CASE D: Finish only → keep Start, recalculate Duration
    caseApplied = 'finish_only';
    newFinish = normalizedFinish!;
    if (newStart) {
      if (newFinish < newStart) {
        // Milestone special case: for zero-duration milestones, start always equals finish.
        // Allow moving a milestone earlier by automatically adjusting start = finish.
        if (task.estimated_duration_days === 0) {
          newStart = newFinish;
          newDuration = 0;
        } else {
          return { success: false, error: 'Planned finish cannot be before planned start.' };
        }
      } else {
        const countResult = await countWorkingDays(db, calendarId, newStart, newFinish);
        if (!countResult.success || countResult.data === undefined) {
          return { success: false, error: countResult.error || 'Failed to count working days.' };
        }
        newDuration = countResult.data.working_days;
      }
    }
  } else if (hasFinish && hasDuration && !hasStart) {
    // CASE E: Finish + Duration (no Start) → keep Start, apply new Finish and Duration
    caseApplied = 'finish_and_duration';
    newFinish = normalizedFinish!;
    newDuration = estimated_duration_days!;
    if (newDuration < 0) return { success: false, error: 'Duration cannot be negative.' };
    if (newStart && newFinish < newStart) {
      return { success: false, error: 'Planned finish cannot be before planned start.' };
    }
  } else if (hasStart && !hasFinish && !hasDuration) {
    // CASE F: Start only → keep Duration, recalculate Finish
    caseApplied = 'start_only';
    newStart = normalizedStart!;
    if (newDuration > 0) {
      const calcResult = await addWorkingDays(db, calendarId, newStart, newDuration);
      if (!calcResult.success || !calcResult.data) {
        return { success: false, error: calcResult.error || 'Failed to calculate finish date.' };
      }
      newFinish = calcResult.data.end_date;
    } else {
      newFinish = newStart;
    }
  } else if (hasStart && hasDuration && hasFinish) {
    // All three provided — accept if consistent, reject if contradictory.
    // This commonly happens with milestones where start=finish and duration=0,
    // or when the UI sends all fields because the user changed multiple inputs.
    caseApplied = 'start_and_finish';
    newStart = normalizedStart!;
    newFinish = normalizedFinish!;
    newDuration = estimated_duration_days!;
    if (newDuration < 0) return { success: false, error: 'Duration cannot be negative.' };
    if (newFinish < newStart) {
      // Milestone special case: if duration=0, allow start=finish=newFinish
      if (newDuration === 0) {
        newStart = newFinish;
      } else {
        return { success: false, error: 'Planned finish cannot be before planned start.' };
      }
    }
    // For milestones (duration=0), enforce start=finish regardless of input
    if (newDuration === 0) {
      newFinish = newStart;
    }
  } else {
    return { success: false, error: 'Must provide at least one schedule field to edit (start, finish, or duration).' };
  }

  // Dates already normalized in step 2 — no further validation needed here

  // 4. Persist schedule changes (NEVER touch actual_start/actual_finish)
  const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
  await db.prepare(
    `UPDATE project_tasks SET
       planned_start = ?,
       planned_finish = ?,
       estimated_duration_days = ?,
       updated_by = ?,
       updated_at = ?
     WHERE id = ? AND project_id = ? AND company_id = ?`
  ).bind(newStart, newFinish, newDuration, userId, nowStr, task_id, projectId, companyId).run();

  // 5. Record timeline event for audit
  await recordTimelineEvent(db, companyId, {
    project_id: projectId,
    task_id,
    event_type: 'task_dates_recorded',
    event_title: `Schedule edited: ${task.task_name}`,
    event_description: `Case: ${caseApplied}. Duration: ${task.estimated_duration_days}→${newDuration}d, Start: ${task.planned_start || 'N/A'}→${newStart || 'N/A'}, Finish: ${task.planned_finish || 'N/A'}→${newFinish || 'N/A'}`,
    performed_by: userId,
  });

  // 6. Trigger schedule propagation (recalculate dependent activities)
  //
  // MANUAL DATE OVERRIDE FIX: When a user explicitly edits an activity's dates,
  // the system must preserve those dates through subsequent scheduling passes.
  // The existing architecture supports this via schedule_mode='manual':
  //   - The constrained CPM engine treats manual tasks as fixed inputs
  //   - Successors calculate from the manual task's finish offset
  //   - The project-scheduling-service excludes manual tasks from batch date updates
  //
  // When an auto-mode task is manually edited, we automatically switch it to manual
  // mode. This ensures:
  //   1. The user's date change is never overwritten by recalculation
  //   2. The constrained engine correctly propagates to successors
  //   3. Unrelated activities remain unchanged
  //   4. Project planned_start_date is NOT used as a reset anchor
  //
  // This is architecturally consistent with setScheduleMode() which states:
  // "Preserves current planned_start/planned_finish as the manual dates"
  const wasAutoMode = (task.schedule_mode || 'auto') === 'auto';

  if (wasAutoMode && (newStart || newFinish)) {
    // Switch to manual mode: compute working-day offsets from project start
    // so the constrained CPM engine can use them as fixed inputs for propagation.
    const projectForOffsets = await db.prepare(
      `SELECT planned_start_date FROM projects WHERE id = ? AND company_id = ?`
    ).bind(projectId, companyId).first<any>();

    let newStartOffset = 0;
    let newFinishOffset = 0;

    if (projectForOffsets?.planned_start_date && newStart) {
      const startCountResult = await countWorkingDays(db, calendarId, projectForOffsets.planned_start_date, newStart);
      if (startCountResult.success && startCountResult.data) {
        // countWorkingDays returns inclusive count, offset is 0-based
        newStartOffset = Math.max(0, startCountResult.data.working_days - 1);
      }
    }

    if (projectForOffsets?.planned_start_date && newFinish) {
      const finishCountResult = await countWorkingDays(db, calendarId, projectForOffsets.planned_start_date, newFinish);
      if (finishCountResult.success && finishCountResult.data) {
        newFinishOffset = Math.max(0, finishCountResult.data.working_days - 1);
      }
    }

    // For milestones (duration=0): finish offset equals start offset
    if (newDuration === 0) {
      newFinishOffset = newStartOffset;
    }

    // Persist: switch to manual mode + store computed offsets
    await db.prepare(
      `UPDATE project_tasks SET
         schedule_mode = 'manual',
         early_start_offset = ?,
         early_finish_offset = ?,
         updated_by = ?,
         updated_at = ?
       WHERE id = ? AND project_id = ? AND company_id = ?`
    ).bind(newStartOffset, newFinishOffset, userId, nowStr, task_id, projectId, companyId).run();
  }

  // After switching to manual (or if already manual), exclude from recalculation
  const recalcOptions = { exclude_task_ids: [task_id] };

  let tasksAffected = 0;
  let propagationTriggered = false;
  let scheduleAdjustment: string | undefined;
  const recalcResult = await recalculateProjectSchedule(db, companyId, projectId, userId, recalcOptions);
  if (recalcResult.success && recalcResult.data) {
    propagationTriggered = true;
    tasksAffected = recalcResult.data.tasks_updated;
  }

  // 7. Read back final dates (manual mode tasks are excluded from overwrite, so dates are preserved)
  let finalStart = newStart;
  let finalFinish = newFinish;

  return {
    success: true,
    data: {
      task_id,
      planned_start: finalStart,
      planned_finish: finalFinish,
      estimated_duration_days: newDuration,
      case_applied: caseApplied,
      propagation_triggered: propagationTriggered,
      tasks_affected: tasksAffected,
      schedule_adjustment: scheduleAdjustment,
    },
  };
}


// ─── Manual Activity Creation ─────────────────────────────────────────────────

/**
 * Create a manual activity for a project.
 * Manual activities belong ONLY to the project — never written back to template.
 * Uses existing activity ownership service for assignment if department specified.
 *
 * @param db - D1 database connection
 * @param companyId - Company isolation
 * @param projectId - Target project
 * @param userId - Who is creating
 * @param input - Activity details
 */
export async function createManualActivity(
  db: D1Database,
  companyId: string,
  projectId: string,
  userId: string,
  input: CreateActivityInput,
): Promise<ServiceResult<CreateActivityResult>> {
  const { task_name, parent_task_id, predecessor_task_id, dependency_type } = input;

  // 1. Validate project exists and is in editable state
  const project = await db.prepare(
    `SELECT id, status, calendar_id FROM projects WHERE id = ? AND company_id = ?`
  ).bind(projectId, companyId).first<any>();

  if (!project) {
    return { success: false, error: 'Project not found.' };
  }
  if (project.status === 'completed' || project.status === 'cancelled' || project.status === 'archived') {
    return { success: false, error: `Cannot add activities to a ${project.status} project.` };
  }

  // 2. Validate task_name
  if (!task_name || task_name.trim().length === 0) {
    return { success: false, error: 'Activity name is required.' };
  }

  // 3. Validate parent_task_id if provided (must be in same project)
  if (parent_task_id) {
    const parent = await db.prepare(
      `SELECT id, project_id FROM project_tasks WHERE id = ? AND company_id = ?`
    ).bind(parent_task_id, companyId).first<any>();

    if (!parent) {
      return { success: false, error: 'Parent activity not found.' };
    }
    if (parent.project_id !== projectId) {
      return { success: false, error: 'Parent activity must belong to the same project.' };
    }
  }

  // 4. Validate predecessor if provided (must be in same project)
  if (predecessor_task_id) {
    const predecessor = await db.prepare(
      `SELECT id, project_id FROM project_tasks WHERE id = ? AND company_id = ?`
    ).bind(predecessor_task_id, companyId).first<any>();

    if (!predecessor) {
      return { success: false, error: 'Predecessor activity not found.' };
    }
    if (predecessor.project_id !== projectId) {
      return { success: false, error: 'Predecessor must belong to the same project.' };
    }
  }

  // 5. Generate task_code if not provided
  const taskCode = input.task_code || await generateTaskCode(db, companyId, projectId);

  // 6. Determine sort_order: place after last sibling (or last root if no parent)
  const maxSortResult = await db.prepare(
    parent_task_id
      ? `SELECT MAX(sort_order) as max_sort FROM project_tasks WHERE project_id = ? AND company_id = ? AND parent_task_id = ?`
      : `SELECT MAX(sort_order) as max_sort FROM project_tasks WHERE project_id = ? AND company_id = ? AND parent_task_id IS NULL`
  ).bind(...(parent_task_id ? [projectId, companyId, parent_task_id] : [projectId, companyId])).first<any>();

  const newSortOrder = (maxSortResult?.max_sort || 0) + 10;

  // 7. Determine sequence_no (max + 1 in project)
  const maxSeqResult = await db.prepare(
    `SELECT MAX(sequence_no) as max_seq FROM project_tasks WHERE project_id = ? AND company_id = ?`
  ).bind(projectId, companyId).first<any>();
  const newSequenceNo = (maxSeqResult?.max_seq || 0) + 1;

  // 8. Create the activity — resolve ownership via project_team_mappings
  const taskId = generateId();
  const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const duration = input.estimated_duration_days || 0;

  // Ownership resolution: if department given but no explicit user, resolve from project_team_mappings
  let resolvedUserId = input.assigned_user_id || null;
  let resolvedAssignmentSource: 'auto' | 'manual' | null = null;
  let resolvedAssignmentStatus: 'assigned' | 'unassigned' | null = null;
  let resolvedDeptName = input.assigned_department || null;

  if (input.assigned_department_id) {
    // Lookup project_team_mappings for auto-assignment
    const teamMapping = await db.prepare(
      `SELECT ptm.primary_owner_id, d.department_name
       FROM project_team_mappings ptm
       JOIN departments d ON ptm.department_id = d.id
       WHERE ptm.project_id = ? AND ptm.company_id = ? AND ptm.department_id = ?`
    ).bind(projectId, companyId, input.assigned_department_id).first<any>();

    if (teamMapping) {
      resolvedDeptName = teamMapping.department_name;
      if (!resolvedUserId && teamMapping.primary_owner_id) {
        // Auto-assign from project team mapping
        resolvedUserId = teamMapping.primary_owner_id;
        resolvedAssignmentSource = 'auto';
        resolvedAssignmentStatus = 'assigned';
      } else if (resolvedUserId) {
        // User explicitly chose someone — manual assignment
        resolvedAssignmentSource = 'manual';
        resolvedAssignmentStatus = 'assigned';
      } else {
        // Department exists in team but no primary owner configured
        resolvedAssignmentSource = null;
        resolvedAssignmentStatus = 'unassigned';
      }
    } else {
      // Department not in project team mappings
      resolvedAssignmentStatus = 'unassigned';
    }
  } else if (resolvedUserId) {
    // User explicitly assigned without department
    resolvedAssignmentSource = 'manual';
    resolvedAssignmentStatus = 'assigned';
  }

  await db.prepare(
    `INSERT INTO project_tasks (
       id, company_id, project_id, source_milestone_id, task_code, task_name,
       description, sequence_no, sort_order, category, is_required, is_milestone,
       estimated_duration_days, planned_start, planned_finish, status,
       assigned_department, assigned_department_id, assigned_user_id,
       assignment_source, assignment_status, progress_percentage, priority,
       parent_task_id, activity_source, is_critical, total_float, free_float,
       early_start_offset, early_finish_offset, late_start_offset, late_finish_offset,
       created_by, updated_by, created_at, updated_at
     ) VALUES (
       ?, ?, ?, NULL, ?, ?,
       ?, ?, ?, ?, ?, ?,
       ?, ?, ?, 'not_started',
       ?, ?, ?,
       ?, ?, 0, ?,
       ?, 'manual', 0, 0, 0,
       0, 0, 0, 0,
       ?, ?, ?, ?
     )`
  ).bind(
    taskId, companyId, projectId, taskCode, task_name.trim(),
    input.description || null, newSequenceNo, newSortOrder, input.category || null,
    input.is_required !== false ? 1 : 0, input.is_milestone ? 1 : 0,
    duration, input.planned_start || null, input.planned_finish || null,
    resolvedDeptName, input.assigned_department_id || null,
    resolvedUserId,
    resolvedAssignmentSource,
    resolvedAssignmentStatus,
    input.priority || 'medium',
    parent_task_id || null,
    userId, userId, nowStr, nowStr,
  ).run();

  // 8b. Record assignment history if assigned
  if (resolvedUserId && resolvedAssignmentStatus === 'assigned') {
    const historyId = generateId();
    await db.prepare(
      `INSERT INTO activity_assignment_history (
         id, company_id, project_id, task_id, action,
         to_department_id, to_department_name, to_user_id,
         performed_by, performed_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      historyId, companyId, projectId, taskId,
      resolvedAssignmentSource === 'auto' ? 'auto_assigned' : 'manual_assigned',
      input.assigned_department_id || null, resolvedDeptName,
      resolvedUserId, userId, nowStr,
    ).run();

    // ── Phase 8.5: Dispatch assignment notification (non-blocking) ─────────
    try {
      const projectRow = await db.prepare(
        `SELECT project_name, project_number FROM projects WHERE id = ? AND company_id = ?`
      ).bind(projectId, companyId).first<{ project_name: string; project_number: string }>();

      if (projectRow) {
        await createAssignmentNotification(db, {
          company_id: companyId,
          project_id: projectId,
          task_id: taskId,
          task_name: task_name.trim(),
          project_name: projectRow.project_name,
          project_number: projectRow.project_number,
          assignment_history_id: historyId,
          new_user_id: resolvedUserId,
          department_name: resolvedDeptName,
          planned_start: input.planned_start || null,
          planned_finish: input.planned_finish || null,
          priority: input.priority || null,
          status: 'not_started',
          performed_by: userId,
          performed_by_name: null,
        });
      }
    } catch (notifErr: any) {
      // Communication failure NEVER rolls back ownership
      console.error(`[PlanningService] Assignment notification failed: ${notifErr.message}`);
    }
  }

  // 9. Create dependency if predecessor specified
  let dependencyCreated = false;
  if (predecessor_task_id) {
    const depId = generateId();
    const depType = dependency_type || 'FS';
    await db.prepare(
      `INSERT INTO project_task_dependencies (
         id, company_id, project_id, predecessor_task_id, successor_task_id,
         dependency_type, lag_days, is_active, created_by, updated_by, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, 0, 1, ?, ?, ?, ?)`
    ).bind(
      depId, companyId, projectId, predecessor_task_id, taskId,
      depType, userId, userId, nowStr, nowStr,
    ).run();
    dependencyCreated = true;
  }

  // 9b. Implicit hierarchy scheduling: If activity has a parent but NO explicit predecessor,
  // auto-create an SS (Start-to-Start) dependency from parent → child.
  // This ensures sub-activities don't independently jump to project start date.
  // Explicit dependencies always take precedence — this only fires when no predecessor was specified.
  let implicitHierarchyDependencyCreated = false;
  if (parent_task_id && !predecessor_task_id) {
    // Verify no existing dependency already links this child to the parent
    const existingParentDep = await db.prepare(
      `SELECT id FROM project_task_dependencies
       WHERE project_id = ? AND company_id = ? AND predecessor_task_id = ? AND successor_task_id = ? AND is_active = 1`
    ).bind(projectId, companyId, parent_task_id, taskId).first<any>();

    if (!existingParentDep) {
      const implicitDepId = generateId();
      await db.prepare(
        `INSERT INTO project_task_dependencies (
           id, company_id, project_id, predecessor_task_id, successor_task_id,
           dependency_type, lag_days, is_active, created_by, updated_by, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, 'SS', 0, 1, ?, ?, ?, ?)`
      ).bind(
        implicitDepId, companyId, projectId, parent_task_id, taskId,
        userId, userId, nowStr, nowStr,
      ).run();
      implicitHierarchyDependencyCreated = true;
      // Update dependencyCreated flag so scheduling is triggered
      if (!dependencyCreated) {
        dependencyCreated = true;
      }
    }
  }

  // 10. Update project task count
  await db.prepare(
    `UPDATE projects SET total_tasks = total_tasks + 1, updated_by = ?, updated_at = ?
     WHERE id = ? AND company_id = ?`
  ).bind(userId, nowStr, projectId, companyId).run();

  // 11. Record timeline event
  await recordTimelineEvent(db, companyId, {
    project_id: projectId,
    task_id: taskId,
    event_type: 'task_status_changed',
    event_title: `Activity created: ${task_name.trim()}`,
    event_description: `Manual activity added. Source: manual. Parent: ${parent_task_id || 'root'}`,
    performed_by: userId,
  });

  // 12. Trigger schedule recalculation
  // Always recalculate when a new activity is added with any scheduling-relevant input:
  //   - Has duration > 0 (needs scheduled dates from the engine)
  //   - Has planned_start or planned_finish (user-specified dates)
  //   - Has a dependency (affects successor scheduling)
  // This ensures the new activity and all downstream tasks get correct dates.
  //
  // SCHEDULING INTEGRITY FIX: When the task has a dependency, the engine is authoritative
  // for auto-mode tasks. Do NOT exclude from recalculation even if user provided dates.
  // The engine enforces the dependency constraint — user dates that violate dependencies
  // will be corrected. Only exclude when user provided dates AND no dependency exists
  // (the task has no constraint from predecessors, so user dates are safe to preserve).
  //
  // Manual-mode tasks are already permanently excluded via manualTaskIds in
  // project-scheduling-service.ts, so this exclusion logic only affects auto-mode tasks.
  let scheduleRecalculated = false;
  const hasSchedulingRelevance = duration > 0 || input.planned_start || input.planned_finish || dependencyCreated || input.is_milestone;
  if (hasSchedulingRelevance) {
    const userProvidedDates = !!(input.planned_start || input.planned_finish);
    // Only exclude from recalc if: user provided dates AND no dependency was created.
    // With a dependency, the engine must enforce the constraint on the new task's dates.
    const shouldExclude = userProvidedDates && !dependencyCreated;
    const recalcOptions = shouldExclude ? { exclude_task_ids: [taskId] } : {};
    const recalcResult = await recalculateProjectSchedule(db, companyId, projectId, userId, recalcOptions);
    scheduleRecalculated = recalcResult.success === true;
  }

  // Read back final dates after recalculation (engine may have adjusted them)
  let finalPlannedStart = input.planned_start || null;
  let finalPlannedFinish = input.planned_finish || null;
  if (scheduleRecalculated && dependencyCreated) {
    const updatedTask = await db.prepare(
      `SELECT planned_start, planned_finish FROM project_tasks
       WHERE id = ? AND project_id = ? AND company_id = ?`
    ).bind(taskId, projectId, companyId).first<any>();
    if (updatedTask) {
      finalPlannedStart = updatedTask.planned_start;
      finalPlannedFinish = updatedTask.planned_finish;
    }
  }

  return {
    success: true,
    data: {
      task: {
        id: taskId,
        task_code: taskCode,
        task_name: task_name.trim(),
        parent_task_id: parent_task_id || null,
        activity_source: 'manual',
        sort_order: newSortOrder,
        planned_start: finalPlannedStart,
        planned_finish: finalPlannedFinish,
        estimated_duration_days: duration,
      },
      dependency_created: dependencyCreated,
      schedule_recalculated: scheduleRecalculated,
    },
  };
}


// ─── Hierarchy & Subactivities ────────────────────────────────────────────────

/**
 * Get activities for a project organized as a hierarchy (tree structure).
 * Root activities (parent_task_id IS NULL) are top-level.
 * Child activities are nested under their parents.
 * Sorted by sort_order within each level.
 */
export async function getActivityHierarchy(
  db: D1Database,
  companyId: string,
  projectId: string,
): Promise<ServiceResult<HierarchyTask[]>> {
  const rows = await db.prepare(
    `SELECT id, task_name, task_code, parent_task_id, sort_order, status,
            progress_percentage, estimated_duration_days, planned_start, planned_finish,
            actual_start, actual_finish, assigned_department, assigned_user_id,
            priority, is_critical, activity_source, is_milestone
     FROM project_tasks
     WHERE project_id = ? AND company_id = ?
     ORDER BY sort_order ASC`
  ).bind(projectId, companyId).all<any>();

  if (!rows.results) {
    return { success: true, data: [] };
  }

  // Build tree from flat list
  const taskMap = new Map<string, HierarchyTask>();
  const roots: HierarchyTask[] = [];

  for (const row of rows.results) {
    const node: HierarchyTask = {
      id: row.id,
      task_name: row.task_name,
      task_code: row.task_code,
      parent_task_id: row.parent_task_id,
      sort_order: row.sort_order,
      status: row.status,
      progress_percentage: row.progress_percentage || 0,
      estimated_duration_days: row.estimated_duration_days,
      planned_start: row.planned_start,
      planned_finish: row.planned_finish,
      actual_start: row.actual_start,
      actual_finish: row.actual_finish,
      assigned_department: row.assigned_department,
      assigned_user_id: row.assigned_user_id,
      priority: row.priority || 'medium',
      is_critical: row.is_critical || 0,
      activity_source: row.activity_source,
      is_milestone: row.is_milestone || 0,
      children: [],
    };
    taskMap.set(row.id, node);
  }

  for (const node of taskMap.values()) {
    if (node.parent_task_id && taskMap.has(node.parent_task_id)) {
      taskMap.get(node.parent_task_id)!.children.push(node);
    } else {
      roots.push(node);
    }
  }

  return { success: true, data: roots };
}

/**
 * Move an activity to a new position and/or parent (hierarchy change).
 * This changes ONLY display ordering — NOT dependencies.
 * Dependencies must be managed separately through the dependency service.
 *
 * SUBTREE BEHAVIOR:
 * - When a parent activity is reordered, its complete descendant subtree moves with it.
 * - Child activities keep their parent_task_id relationships unchanged.
 * - Internal child sort_order is preserved relative to siblings.
 * - Only the dragged task's sort_order changes among its siblings at its level.
 * - Descendants get sequential sort_order values to maintain correct visual ordering.
 */
export async function reorderActivity(
  db: D1Database,
  companyId: string,
  projectId: string,
  userId: string,
  input: ReorderInput,
): Promise<ServiceResult<ReorderResult>> {
  const { task_id, new_sort_order, new_parent_task_id } = input;

  // 1. Load current task
  const task = await db.prepare(
    `SELECT id, sort_order, parent_task_id, task_name FROM project_tasks
     WHERE id = ? AND project_id = ? AND company_id = ?`
  ).bind(task_id, projectId, companyId).first<any>();

  if (!task) {
    return { success: false, error: 'Activity not found.' };
  }

  const oldSortOrder = task.sort_order;
  const oldParentId = task.parent_task_id;
  const newParentId = new_parent_task_id !== undefined ? new_parent_task_id : oldParentId;

  // 2. Validate new parent if changing hierarchy
  if (newParentId !== oldParentId && newParentId !== null) {
    // Cannot make a task its own parent
    if (newParentId === task_id) {
      return { success: false, error: 'An activity cannot be its own parent.' };
    }
    // Verify parent exists and is in same project
    const parent = await db.prepare(
      `SELECT id, project_id, parent_task_id FROM project_tasks WHERE id = ? AND company_id = ?`
    ).bind(newParentId, companyId).first<any>();

    if (!parent) {
      return { success: false, error: 'Target parent activity not found.' };
    }
    if (parent.project_id !== projectId) {
      return { success: false, error: 'Parent must belong to the same project.' };
    }
    // Prevent circular hierarchy: newParent cannot be a descendant of task
    if (await isDescendantOf(db, companyId, newParentId, task_id)) {
      return { success: false, error: 'Cannot move activity under its own descendant (circular hierarchy).' };
    }
  }

  // 3. Get the complete descendant subtree (to move with parent)
  const subtreeIds = await getDescendantSubtree(db, companyId, projectId, task_id);
  const subtreeCount = subtreeIds.length;

  const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);

  // 4. RENORMALIZATION STRATEGY (deterministic, works for upward and downward moves):
  //    a. Load all siblings in current sort_order
  //    b. Remove the dragged task from the list
  //    c. Insert it at the desired position (new_sort_order / 10 - 1 = target index)
  //    d. Renumber all siblings sequentially (10, 20, 30, ...)
  //
  // This approach is idempotent and eliminates drift from repeated moves.

  // Load all siblings at the target level (excluding the dragged task)
  let siblings: Array<{ id: string; sort_order: number }>;
  if (newParentId !== null) {
    const result = await db.prepare(
      `SELECT id, sort_order FROM project_tasks
       WHERE project_id = ? AND company_id = ? AND parent_task_id = ? AND id != ?
       ORDER BY sort_order ASC, sequence_no ASC`
    ).bind(projectId, companyId, newParentId, task_id).all<any>();
    siblings = result.results || [];
  } else {
    const result = await db.prepare(
      `SELECT id, sort_order FROM project_tasks
       WHERE project_id = ? AND company_id = ? AND parent_task_id IS NULL AND id != ?
       ORDER BY sort_order ASC, sequence_no ASC`
    ).bind(projectId, companyId, task_id).all<any>();
    siblings = result.results || [];
  }

  // Determine target index: frontend sends (index+1)*10, so target index = new_sort_order/10 - 1
  // Clamp to valid range [0, siblings.length]
  const targetIndex = Math.max(0, Math.min(siblings.length, Math.round(new_sort_order / 10) - 1));

  // Build the new ordered list with the dragged task inserted at targetIndex
  const newOrder: string[] = [];
  for (let i = 0; i < siblings.length; i++) {
    if (i === targetIndex) newOrder.push(task_id);
    newOrder.push(siblings[i].id);
  }
  // If targetIndex equals siblings.length, append at end
  if (targetIndex >= siblings.length) {
    newOrder.push(task_id);
  }

  // 5. Batch update all siblings with new sequential sort_order values (10, 20, 30, ...)
  const statements: any[] = [];
  for (let i = 0; i < newOrder.length; i++) {
    const newSortVal = (i + 1) * 10;
    statements.push(
      db.prepare(
        `UPDATE project_tasks SET sort_order = ?, updated_at = ?
         WHERE id = ? AND project_id = ? AND company_id = ?`
      ).bind(newSortVal, nowStr, newOrder[i], projectId, companyId)
    );
  }

  // Also update parent_task_id if hierarchy changed
  if (newParentId !== oldParentId) {
    statements.push(
      db.prepare(
        `UPDATE project_tasks SET parent_task_id = ?, updated_by = ?, updated_at = ?
         WHERE id = ? AND project_id = ? AND company_id = ?`
      ).bind(newParentId, userId, nowStr, task_id, projectId, companyId)
    );
  }

  // Execute batch (D1 limit: 100 per batch)
  const BATCH_SIZE = 100;
  for (let i = 0; i < statements.length; i += BATCH_SIZE) {
    await db.batch(statements.slice(i, i + BATCH_SIZE));
  }

  // 6. Re-sequence descendant subtree sort_orders to ensure correct ordering after move
  // Descendants keep their parent_task_id unchanged — only sort_order is normalized
  if (subtreeCount > 0) {
    await resequenceDescendants(db, companyId, projectId, task_id, nowStr);
  }

  // 8. Record timeline event if hierarchy changed
  if (newParentId !== oldParentId) {
    await recordTimelineEvent(db, companyId, {
      project_id: projectId,
      task_id,
      event_type: 'task_status_changed',
      event_title: `Activity moved: ${task.task_name}`,
      event_description: `Parent changed from ${oldParentId || 'root'} to ${newParentId || 'root'}. Sort order: ${oldSortOrder} → ${new_sort_order}. Subtree of ${subtreeCount} descendants moved together.`,
      performed_by: userId,
    });
  }

  // 9. Count affected siblings
  const siblingCountResult = await db.prepare(
    newParentId !== null
      ? `SELECT COUNT(*) as cnt FROM project_tasks WHERE project_id = ? AND company_id = ? AND parent_task_id = ?`
      : `SELECT COUNT(*) as cnt FROM project_tasks WHERE project_id = ? AND company_id = ? AND parent_task_id IS NULL`
  ).bind(...(newParentId !== null ? [projectId, companyId, newParentId] : [projectId, companyId])).first<any>();

  return {
    success: true,
    data: {
      task_id,
      old_sort_order: oldSortOrder,
      new_sort_order,
      old_parent_task_id: oldParentId,
      new_parent_task_id: newParentId,
      siblings_reordered: siblingCountResult?.cnt || 0,
      subtree_moved: subtreeCount,
    },
  };
}

// ─── Parent Rollup ────────────────────────────────────────────────────────────

/**
 * Calculate parent activity rollup from children.
 * Uses simple average progress weighted by duration.
 * Rule: Parent progress = sum(child_progress * child_duration) / sum(child_duration)
 * If all children have 0 duration, uses simple average.
 */
export async function calculateParentRollup(
  db: D1Database,
  companyId: string,
  projectId: string,
  parentTaskId: string,
): Promise<ServiceResult<ParentRollup>> {
  const children = await db.prepare(
    `SELECT id, progress_percentage, estimated_duration_days, status,
            planned_start, planned_finish
     FROM project_tasks
     WHERE project_id = ? AND company_id = ? AND parent_task_id = ?
     ORDER BY sort_order ASC`
  ).bind(projectId, companyId, parentTaskId).all<any>();

  if (!children.results || children.results.length === 0) {
    return {
      success: true,
      data: {
        task_id: parentTaskId,
        progress_percentage: 0,
        child_count: 0,
        completed_children: 0,
        earliest_start: null,
        latest_finish: null,
      },
    };
  }

  const childList = children.results;
  const totalDuration = childList.reduce((sum: number, c: any) => sum + (c.estimated_duration_days || 0), 0);
  const completedChildren = childList.filter((c: any) => c.status === 'completed').length;

  let progress: number;
  if (totalDuration > 0) {
    // Duration-weighted progress
    const weightedSum = childList.reduce((sum: number, c: any) => {
      return sum + (c.progress_percentage || 0) * (c.estimated_duration_days || 0);
    }, 0);
    progress = Math.round(weightedSum / totalDuration);
  } else {
    // Simple average if all children have 0 duration
    const simpleSum = childList.reduce((sum: number, c: any) => sum + (c.progress_percentage || 0), 0);
    progress = Math.round(simpleSum / childList.length);
  }

  // Earliest start and latest finish among children
  const starts = childList.map((c: any) => c.planned_start).filter(Boolean).sort();
  const finishes = childList.map((c: any) => c.planned_finish).filter(Boolean).sort();
  const earliestStart = starts.length > 0 ? starts[0] : null;
  const latestFinish = finishes.length > 0 ? finishes[finishes.length - 1] : null;

  return {
    success: true,
    data: {
      task_id: parentTaskId,
      progress_percentage: progress,
      child_count: childList.length,
      completed_children: completedChildren,
      earliest_start: earliestStart,
      latest_finish: latestFinish,
    },
  };
}

/**
 * Update a parent task's progress based on its children's rollup.
 * Called after any child's progress or status changes.
 */
export async function updateParentRollup(
  db: D1Database,
  companyId: string,
  projectId: string,
  parentTaskId: string,
  userId: string,
): Promise<ServiceResult<ParentRollup>> {
  const rollup = await calculateParentRollup(db, companyId, projectId, parentTaskId);
  if (!rollup.success || !rollup.data) return rollup;

  const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
  await db.prepare(
    `UPDATE project_tasks SET progress_percentage = ?, updated_by = ?, updated_at = ?
     WHERE id = ? AND project_id = ? AND company_id = ?`
  ).bind(rollup.data.progress_percentage, userId, nowStr, parentTaskId, projectId, companyId).run();

  return rollup;
}

// ─── Deletion Safety ──────────────────────────────────────────────────────────

/**
 * Archive/soft-delete an activity with safety checks.
 * Cannot delete if: has children, has actual dates, is completed, has successors.
 */
export async function archiveActivity(
  db: D1Database,
  companyId: string,
  projectId: string,
  userId: string,
  taskId: string,
  force: boolean = false,
): Promise<ServiceResult<{ archived: boolean; reason?: string }>> {
  const task = await db.prepare(
    `SELECT id, task_name, status, actual_start, actual_finish, parent_task_id
     FROM project_tasks WHERE id = ? AND project_id = ? AND company_id = ?`
  ).bind(taskId, projectId, companyId).first<any>();

  if (!task) {
    return { success: false, error: 'Activity not found.' };
  }

  // Safety checks
  if (!force) {
    // Check children
    const childCount = await db.prepare(
      `SELECT COUNT(*) as cnt FROM project_tasks WHERE parent_task_id = ? AND company_id = ?`
    ).bind(taskId, companyId).first<any>();
    if (childCount?.cnt > 0) {
      return { success: false, error: `Cannot archive activity with ${childCount.cnt} child activities. Remove children first or use force.` };
    }

    // Check completed with actual dates
    if (task.status === 'completed' && (task.actual_start || task.actual_finish)) {
      return { success: false, error: 'Cannot archive a completed activity with execution history. Use force to override.' };
    }

    // Check successors
    const successorCount = await db.prepare(
      `SELECT COUNT(*) as cnt FROM project_task_dependencies
       WHERE predecessor_task_id = ? AND project_id = ? AND is_active = 1`
    ).bind(taskId, projectId).first<any>();
    if (successorCount?.cnt > 0) {
      return { success: false, error: `Cannot archive activity with ${successorCount.cnt} dependent successors. Remove dependencies first.` };
    }
  }

  // Archive: set status to 'skipped' (existing valid status — acts as soft-delete)
  const nowStr = new Date().toISOString().replace('T', ' ').slice(0, 19);
  await db.prepare(
    `UPDATE project_tasks SET status = 'skipped', updated_by = ?, updated_at = ?
     WHERE id = ? AND project_id = ? AND company_id = ?`
  ).bind(userId, nowStr, taskId, projectId, companyId).run();

  // Deactivate dependencies involving this task
  await db.prepare(
    `UPDATE project_task_dependencies SET is_active = 0, updated_by = ?, updated_at = ?
     WHERE (predecessor_task_id = ? OR successor_task_id = ?) AND project_id = ? AND company_id = ?`
  ).bind(userId, nowStr, taskId, taskId, projectId, companyId).run();

  // Record event
  await recordTimelineEvent(db, companyId, {
    project_id: projectId,
    task_id: taskId,
    event_type: 'task_status_changed',
    event_title: `Activity archived: ${task.task_name}`,
    event_description: force ? 'Force archived (safety checks overridden)' : 'Archived',
    performed_by: userId,
  });

  // Trigger recalculation
  await recalculateProjectSchedule(db, companyId, projectId, userId);

  return { success: true, data: { archived: true } };
}

// ─── Utility Functions ────────────────────────────────────────────────────────

/**
 * Get all descendant task IDs recursively for a given parent task.
 * Returns a flat array of all descendant IDs (children, grandchildren, etc.)
 * preserving depth-first order for correct subtree representation.
 */
export async function getDescendantSubtree(
  db: D1Database,
  companyId: string,
  projectId: string,
  parentTaskId: string,
): Promise<string[]> {
  const descendants: string[] = [];
  const queue = [parentTaskId];

  while (queue.length > 0) {
    const current = queue.shift()!;
    const children = await db.prepare(
      `SELECT id FROM project_tasks WHERE parent_task_id = ? AND project_id = ? AND company_id = ? ORDER BY sort_order ASC`
    ).bind(current, projectId, companyId).all<any>();

    if (children.results) {
      for (const child of children.results) {
        descendants.push(child.id);
        queue.push(child.id);
      }
    }
  }
  return descendants;
}

/**
 * Re-sequence descendant sort_orders after a parent is moved.
 * This normalizes sort_order values within each level of the subtree
 * so that children remain correctly ordered relative to their siblings.
 * parent_task_id relationships are NEVER modified — only sort_order.
 */
async function resequenceDescendants(
  db: D1Database,
  companyId: string,
  projectId: string,
  parentTaskId: string,
  nowStr: string,
): Promise<void> {
  // Get direct children in their current sort order
  const children = await db.prepare(
    `SELECT id FROM project_tasks WHERE parent_task_id = ? AND project_id = ? AND company_id = ? ORDER BY sort_order ASC`
  ).bind(parentTaskId, projectId, companyId).all<any>();

  if (!children.results || children.results.length === 0) return;

  // Assign sequential sort_order values (10, 20, 30...) to preserve relative order
  for (let i = 0; i < children.results.length; i++) {
    const childId = children.results[i].id;
    const newOrder = (i + 1) * 10;
    await db.prepare(
      `UPDATE project_tasks SET sort_order = ?, updated_at = ? WHERE id = ? AND project_id = ? AND company_id = ?`
    ).bind(newOrder, nowStr, childId, projectId, companyId).run();
    // Recursively resequence grandchildren
    await resequenceDescendants(db, companyId, projectId, childId, nowStr);
  }
}

/** Check if targetId is a descendant of ancestorId (prevent circular hierarchy) */
async function isDescendantOf(
  db: D1Database,
  companyId: string,
  targetId: string,
  ancestorId: string,
): Promise<boolean> {
  // BFS traversal to check if ancestorId appears in targetId's descendant tree
  const visited = new Set<string>();
  const queue = [ancestorId];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current)) continue;
    visited.add(current);

    const children = await db.prepare(
      `SELECT id FROM project_tasks WHERE parent_task_id = ? AND company_id = ?`
    ).bind(current, companyId).all<any>();

    if (children.results) {
      for (const child of children.results) {
        if (child.id === targetId) return true;
        queue.push(child.id);
      }
    }
  }
  return false;
}

/** Generate a unique task code for manual activities */
async function generateTaskCode(
  db: D1Database,
  companyId: string,
  projectId: string,
): Promise<string> {
  const countResult = await db.prepare(
    `SELECT COUNT(*) as cnt FROM project_tasks WHERE project_id = ? AND company_id = ?`
  ).bind(projectId, companyId).first<any>();
  const nextNum = (countResult?.cnt || 0) + 1;
  return `MAN-${String(nextNum).padStart(3, '0')}`;
}

/** Generate a UUID-like ID */
function generateId(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const segments = [8, 4, 4, 4, 12];
  return segments.map(len =>
    Array.from({ length: len }, () => chars[Math.floor(Math.random() * chars.length)]).join('')
  ).join('-');
}
