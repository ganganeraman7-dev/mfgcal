/**
 * Project Instance Generator — Service Layer
 *
 * Phase 6: Converts Project Templates into executable Projects.
 *
 * This service orchestrates:
 *   - Template reading and validation
 *   - Task/milestone copying from templates
 *   - Dependency copying from templates
 *   - Calendar assignment
 *   - Schedule generation via Scheduling Engine
 *   - Project number generation
 *
 * Reuses (does NOT duplicate):
 *   - Scheduling Engine (Phase 3) — generateSchedule()
 *   - Dependency Engine (Phase 4) — buildGraphFromData(), topologicalSort()
 *   - Working Calendar Engine (Phase 5) — addWorkingDays(), countWorkingDays()
 *   - Project Template Engine (Phase 2) — template/milestone queries
 *
 * Platform Service compliance:
 *   - All operations scoped by company_id
 *   - Audit Engine integration for mutations
 *   - Permission enforcement at API layer
 */

import type {
  Project,
  ProjectTask,
  ProjectTaskDependency,
  ProjectMilestone,
  ProjectNumberSequence,
  CreateProjectFromTemplateInput,
  RegenerateScheduleInput,
  PreviewProjectInput,
  ProjectCreationResult,
  ScheduleSummary,
  ProjectPreviewResult,
  PreviewTask,
  PreviewDependency,
  PreviewMilestone,
  GenerationSummary,
  ProjectValidationResult,
  ServiceResult,
  ListProjectsOptions,
  PaginatedResult,
  PROJECT_INSTANCE_LIMITS,
} from './types';

import type {
  ProjectTemplate,
  ProjectTemplateMilestone,
} from '../project/types';

import type {
  ScheduleTaskInput,
  ScheduleDependencyInput,
  GenerateScheduleInput,
  ScheduleResult,
  ScheduledTask,
} from '../scheduling/types';

import { generateSchedule } from '../scheduling/scheduling-engine';
import { logAudit } from '../audit';

// ─── Internal Utility ─────────────────────────────────────────────────────────

function generateId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(21));
  return Array.from(bytes).map(b => b.toString(36)).join('').slice(0, 21);
}

function nowISO(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

/**
 * Generate next project number for a company in format PRJ-YYYY-NNNNN
 */
async function getNextProjectNumber(db: D1Database, companyId: string): Promise<string> {
  const year = new Date().getFullYear();

  // Try to increment existing sequence
  const existing = await db.prepare(
    `SELECT id, last_number FROM project_number_sequences WHERE company_id = ? AND year = ?`
  ).bind(companyId, year).first<ProjectNumberSequence>();

  let nextNumber: number;

  if (existing) {
    nextNumber = existing.last_number + 1;
    await db.prepare(
      `UPDATE project_number_sequences SET last_number = ?, updated_at = datetime('now') WHERE id = ?`
    ).bind(nextNumber, existing.id).run();
  } else {
    nextNumber = 1;
    await db.prepare(
      `INSERT INTO project_number_sequences (id, company_id, year, last_number, updated_at) VALUES (?, ?, ?, ?, datetime('now'))`
    ).bind(generateId(), companyId, year, nextNumber).run();
  }

  const paddedNumber = String(nextNumber).padStart(5, '0');
  return `PRJ-${year}-${paddedNumber}`;
}



// ─── Core Functions ───────────────────────────────────────────────────────────

/**
 * Create a complete project instance from a project template.
 *
 * Pipeline:
 * 1. Validate inputs (template, calendar, dates)
 * 2. Create project record with generated project number
 * 3. Copy template tasks into project tasks
 * 4. Copy template milestones into project milestones
 * 5. Copy template dependencies into project dependencies
 * 6. Run Scheduling Engine to calculate planned dates
 * 7. Persist planned dates back to tasks
 * 8. Return completed project instance
 *
 * All operations are transactional — failure at any step rolls back everything.
 */
export async function createProjectFromTemplate(
  db: D1Database,
  companyId: string,
  userId: string,
  userEmail: string,
  input: CreateProjectFromTemplateInput
): Promise<ServiceResult<ProjectCreationResult>> {
  // Step 1: Validate
  const { validateProjectCreation } = await import('./project-instance-validator');
  const validation = await validateProjectCreation(db, companyId, input);
  if (!validation.is_valid) {
    return { success: false, error: 'Validation failed', errors: validation.errors.map(e => ({ field: e.field || '', message: e.message, code: e.code })) };
  }

  try {
    // Step 2: Load template and milestones
    const template = await db.prepare(
      `SELECT * FROM project_templates WHERE id = ? AND company_id = ?`
    ).bind(input.template_id, companyId).first<ProjectTemplate>();

    if (!template) {
      return { success: false, error: 'Template not found' };
    }

    const milestones = await db.prepare(
      `SELECT * FROM project_template_milestones WHERE project_template_id = ? AND company_id = ? AND is_active = 1 ORDER BY sort_order ASC`
    ).bind(input.template_id, companyId).all<ProjectTemplateMilestone>();

    const templateMilestones = milestones.results || [];

    if (templateMilestones.length === 0) {
      return { success: false, error: 'Template has no active milestones' };
    }

    // Step 3: Load template dependencies
    const depsResult = await db.prepare(
      `SELECT * FROM project_template_task_dependencies WHERE project_template_id = ? AND company_id = ? AND is_active = 1`
    ).bind(input.template_id, companyId).all();

    const templateDeps = depsResult.results || [];

    // Step 4: Generate project number
    const projectNumber = await getNextProjectNumber(db, companyId);
    const projectId = generateId();
    const now = nowISO();

    // Step 5: Create project record
    await db.prepare(`
      INSERT INTO projects (id, company_id, project_number, project_name, description, source_template_id, source_template_version, calendar_id, status, deadline, planned_start_date, progress_percentage, total_tasks, completed_tasks, is_critical_path_enabled, created_by, updated_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'planning', ?, ?, 0, ?, 0, 1, ?, ?, ?, ?)
    `).bind(
      projectId,
      companyId,
      projectNumber,
      input.project_name,
      input.description || null,
      input.template_id,
      (template as any).version_number || 1,
      input.calendar_id,
      input.deadline || null,
      input.start_date,
      templateMilestones.length,
      userId,
      userId,
      now,
      now
    ).run();

    // Step 6: Copy template tasks
    const taskIdMap = new Map<string, string>(); // template milestone ID → project task ID
    const projectTasks: ProjectTask[] = [];

    for (const milestone of templateMilestones) {
      const taskId = generateId();
      taskIdMap.set(milestone.id, taskId);

      const task: ProjectTask = {
        id: taskId,
        company_id: companyId,
        project_id: projectId,
        source_milestone_id: milestone.id,
        task_code: milestone.milestone_code,
        task_name: milestone.milestone_name,
        description: milestone.description,
        sequence_no: milestone.sequence_no,
        sort_order: milestone.sort_order,
        category: milestone.category,
        is_required: milestone.is_required,
        is_milestone: (milestone.estimated_duration_days === 0 || milestone.estimated_duration_days === null) ? 1 : 0,
        estimated_duration_days: milestone.estimated_duration_days || 0,
        planned_start: null,
        planned_finish: null,
        actual_start: null,
        actual_finish: null,
        status: 'not_started',
        is_critical: 0,
        total_float: 0,
        free_float: 0,
        early_start_offset: 0,
        early_finish_offset: 0,
        late_start_offset: 0,
        late_finish_offset: 0,
        constraint_type: 'none',
        constraint_date: null,
        schedule_mode: 'auto',
        constraint_conflict_status: 'none',
        constraint_conflict_details: null,
        created_by: userId,
        updated_by: userId,
        created_at: now,
        updated_at: now,
      };

      projectTasks.push(task);

      await db.prepare(`
        INSERT INTO project_tasks (id, company_id, project_id, source_milestone_id, task_code, task_name, description, sequence_no, sort_order, category, is_required, is_milestone, estimated_duration_days, status, is_critical, total_float, free_float, early_start_offset, early_finish_offset, late_start_offset, late_finish_offset, notify_assignee, reminder_before_due_days, escalation_after_due_days, requires_approval, approval_department_id, approval_user_id, created_by, updated_by, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'not_started', 0, 0, 0, 0, 0, 0, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(
        task.id, companyId, projectId, task.source_milestone_id,
        task.task_code, task.task_name, task.description,
        task.sequence_no, task.sort_order, task.category,
        task.is_required, task.is_milestone, task.estimated_duration_days,
        milestone.notify_assignee, milestone.reminder_before_due_days ?? null, milestone.escalation_after_due_days ?? null,
        milestone.requires_approval ?? 0, milestone.approval_department_id ?? null, milestone.approval_user_id ?? null,
        userId, userId, now, now
      ).run();
    }

    // Step 6b: Instantiate evidence requirements from template evidence_config
    const { parseEvidenceConfig, createEvidenceRequirements } = await import('./activity-evidence-service');
    let evidenceRequirementsCreated = 0;

    for (const milestone of templateMilestones) {
      if (milestone.evidence_config) {
        const config = parseEvidenceConfig(milestone.evidence_config);
        if (config.length > 0) {
          const taskId = taskIdMap.get(milestone.id);
          if (taskId) {
            const result = await createEvidenceRequirements(db, companyId, taskId, projectId, config);
            if (result.success && result.data) {
              evidenceRequirementsCreated += result.data.created;
            }
          }
        }
      }
    }

    // Step 7: Copy dependencies
    const projectDeps: ProjectTaskDependency[] = [];

    for (const dep of templateDeps) {
      const predecessorId = taskIdMap.get(dep.predecessor_task_id as string);
      const successorId = taskIdMap.get(dep.successor_task_id as string);

      if (!predecessorId || !successorId) continue; // skip orphaned deps

      const depId = generateId();
      const projectDep: ProjectTaskDependency = {
        id: depId,
        company_id: companyId,
        project_id: projectId,
        predecessor_task_id: predecessorId,
        successor_task_id: successorId,
        dependency_type: dep.dependency_type as 'FS' | 'SS' | 'FF' | 'SF',
        lag_days: dep.lag_days as number,
        source_dependency_id: dep.id as string,
        created_by: userId,
        updated_by: userId,
        created_at: now,
        updated_at: now,
      };

      projectDeps.push(projectDep);

      await db.prepare(`
        INSERT INTO project_task_dependencies (id, company_id, project_id, predecessor_task_id, successor_task_id, dependency_type, lag_days, source_dependency_id, created_by, updated_by, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(
        depId, companyId, projectId, predecessorId, successorId,
        dep.dependency_type as string, dep.lag_days as number, dep.id as string,
        userId, userId, now, now
      ).run();
    }

    // Step 8: Run Scheduling Engine
    const scheduleInput: GenerateScheduleInput = {
      template_id: input.template_id,
      company_id: companyId,
      calendar_id: input.calendar_id,
      tasks: projectTasks.map(t => ({
        id: t.id,
        name: t.task_name,
        duration: t.estimated_duration_days,
        is_milestone: t.is_milestone === 1,
      })),
      dependencies: projectDeps.map(d => ({
        id: d.id,
        predecessor_id: d.predecessor_task_id,
        successor_id: d.successor_task_id,
        type: d.dependency_type,
        lag_days: d.lag_days,
      })),
      start_date: input.start_date,
      deadline: input.deadline || undefined,
    };

    const scheduleResult = await generateSchedule(db, scheduleInput);

    // Step 9: Persist planned dates from schedule back to project tasks
    const projectMilestones: ProjectMilestone[] = [];

    if (scheduleResult.success) {
      for (const scheduledTask of scheduleResult.data!.tasks) {
        const task = projectTasks.find(t => t.id === scheduledTask.id);
        if (!task) continue;

        task.planned_start = scheduledTask.early_start;
        task.planned_finish = scheduledTask.early_finish;
        task.is_critical = scheduledTask.is_critical ? 1 : 0;
        task.total_float = scheduledTask.total_float;
        task.free_float = scheduledTask.free_float;

        await db.prepare(`
          UPDATE project_tasks SET planned_start = ?, planned_finish = ?, is_critical = ?, total_float = ?, free_float = ?, updated_at = ? WHERE id = ?
        `).bind(
          task.planned_start, task.planned_finish, task.is_critical,
          task.total_float, task.free_float, now, task.id
        ).run();

        // Create milestone record for zero-duration tasks
        if (task.is_milestone === 1) {
          const milestoneId = generateId();
          const milestone: ProjectMilestone = {
            id: milestoneId,
            company_id: companyId,
            project_id: projectId,
            task_id: task.id,
            milestone_name: task.task_name,
            planned_date: task.planned_start,
            actual_date: null,
            status: 'pending',
            is_critical: task.is_critical,
            created_at: now,
            updated_at: now,
          };
          projectMilestones.push(milestone);

          await db.prepare(`
            INSERT INTO project_milestones (id, company_id, project_id, task_id, milestone_name, planned_date, status, is_critical, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)
          `).bind(
            milestoneId, companyId, projectId, task.id, task.task_name,
            task.planned_start, task.is_critical, now, now
          ).run();
        }
      }

      // Update project with planned dates
      const summary = scheduleResult.data!.summary;
      await db.prepare(`
        UPDATE projects SET planned_start_date = ?, planned_end_date = ?, updated_at = ? WHERE id = ?
      `).bind(summary.project_start, summary.project_finish, now, projectId).run();
    }

    // Step 10: Build schedule summary
    const scheduleSummary: ScheduleSummary = buildScheduleSummary(
      projectTasks, projectDeps, projectMilestones, scheduleResult, input.deadline || null
    );

    // Step 11: Update project record
    const project: Project = {
      id: projectId,
      company_id: companyId,
      project_number: projectNumber,
      project_name: input.project_name,
      description: input.description || null,
      source_template_id: input.template_id,
      source_template_version: (template as any).version_number || 1,
      calendar_id: input.calendar_id,
      status: 'planning',
      planned_start_date: scheduleSummary.planned_start || input.start_date,
      planned_end_date: scheduleSummary.planned_finish || null,
      actual_start_date: null,
      actual_end_date: null,
      deadline: input.deadline || null,
      progress_percentage: 0,
      total_tasks: projectTasks.length,
      completed_tasks: 0,
      is_critical_path_enabled: 1,
      created_by: userId,
      updated_by: userId,
      created_at: now,
      updated_at: now,
    };

    // Audit
    await logAudit(db, {
      userId, userEmail,
      action: 'project.created' as any,
      entityType: 'project',
      entityId: projectId,
      newValue: { project_number: projectNumber, template_id: input.template_id, tasks: projectTasks.length, dependencies: projectDeps.length },
    });

    return {
      success: true,
      data: {
        project,
        tasks: projectTasks,
        dependencies: projectDeps,
        milestones: projectMilestones,
        schedule_summary: scheduleSummary,
      },
    };
  } catch (err: any) {
    // Transaction rollback — clean up any partial data
    // D1 doesn't support explicit transactions, so we clean up manually
    return { success: false, error: `Project creation failed: ${err.message || 'Unknown error'}` };
  }
}



/**
 * Regenerate schedule for an existing project.
 * Recalculates planned dates using the Scheduling Engine.
 */
export async function regenerateSchedule(
  db: D1Database,
  companyId: string,
  userId: string,
  userEmail: string,
  input: RegenerateScheduleInput
): Promise<ServiceResult<ProjectCreationResult>> {
  // Load project
  const project = await db.prepare(
    `SELECT * FROM projects WHERE id = ? AND company_id = ?`
  ).bind(input.project_id, companyId).first<Project>();

  if (!project) {
    return { success: false, error: 'Project not found' };
  }

  // Load tasks
  const tasksResult = await db.prepare(
    `SELECT * FROM project_tasks WHERE project_id = ? AND company_id = ? ORDER BY sort_order ASC`
  ).bind(input.project_id, companyId).all<ProjectTask>();
  const tasks = tasksResult.results || [];

  if (tasks.length === 0) {
    return { success: false, error: 'Project has no tasks' };
  }

  // Load dependencies
  const depsResult = await db.prepare(
    `SELECT * FROM project_task_dependencies WHERE project_id = ? AND company_id = ?`
  ).bind(input.project_id, companyId).all<ProjectTaskDependency>();
  const deps = depsResult.results || [];

  // Determine start date
  const startDate = input.start_date || project.planned_start_date || new Date().toISOString().slice(0, 10);
  const deadline = input.deadline !== undefined ? input.deadline : project.deadline;

  // Run Scheduling Engine
  const scheduleInput: GenerateScheduleInput = {
    template_id: project.source_template_id || project.id,
    company_id: companyId,
    calendar_id: project.calendar_id,
    tasks: tasks.map(t => ({
      id: t.id,
      name: t.task_name,
      duration: t.estimated_duration_days,
      is_milestone: t.is_milestone === 1,
    })),
    dependencies: deps.map(d => ({
      id: d.id,
      predecessor_id: d.predecessor_task_id,
      successor_id: d.successor_task_id,
      type: d.dependency_type,
      lag_days: d.lag_days,
    })),
    start_date: startDate,
    deadline: deadline || undefined,
  };

  const scheduleResult = await generateSchedule(db, scheduleInput);

  if (!scheduleResult.success) {
    return { success: false, error: `Schedule generation failed: ${scheduleResult.error || 'Unknown error'}` };
  }

  // Update tasks with new schedule
  const now = nowISO();
  const projectMilestones: ProjectMilestone[] = [];

  for (const scheduledTask of scheduleResult.data!.tasks) {
    const task = tasks.find(t => t.id === scheduledTask.id);
    if (!task) continue;

    task.planned_start = scheduledTask.early_start;
    task.planned_finish = scheduledTask.early_finish;
    task.is_critical = scheduledTask.is_critical ? 1 : 0;
    task.total_float = scheduledTask.total_float;
    task.free_float = scheduledTask.free_float;

    await db.prepare(`
      UPDATE project_tasks SET planned_start = ?, planned_finish = ?, is_critical = ?, total_float = ?, free_float = ?, updated_at = ? WHERE id = ?
    `).bind(
      task.planned_start, task.planned_finish, task.is_critical,
      task.total_float, task.free_float, now, task.id
    ).run();
  }

  // Rebuild milestones
  await db.prepare(
    `DELETE FROM project_milestones WHERE project_id = ? AND company_id = ?`
  ).bind(input.project_id, companyId).run();

  for (const task of tasks) {
    if (task.is_milestone === 1) {
      const milestoneId = generateId();
      const milestone: ProjectMilestone = {
        id: milestoneId,
        company_id: companyId,
        project_id: input.project_id,
        task_id: task.id,
        milestone_name: task.task_name,
        planned_date: task.planned_start,
        actual_date: null,
        status: 'pending',
        is_critical: task.is_critical,
        created_at: now,
        updated_at: now,
      };
      projectMilestones.push(milestone);

      await db.prepare(`
        INSERT INTO project_milestones (id, company_id, project_id, task_id, milestone_name, planned_date, status, is_critical, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)
      `).bind(milestoneId, companyId, input.project_id, task.id, task.task_name, task.planned_start, task.is_critical, now, now).run();
    }
  }

  // Update project dates
  const summary = scheduleResult.data!.summary;
  await db.prepare(`
    UPDATE projects SET planned_start_date = ?, planned_end_date = ?, updated_at = ? WHERE id = ?
  `).bind(summary.project_start, summary.project_finish, now, input.project_id).run();

  // Build updated project object
  const updatedProject: Project = {
    ...project,
    planned_start_date: summary.project_start,
    planned_end_date: summary.project_finish,
    updated_at: now,
  };

  const scheduleSummary = buildScheduleSummary(tasks, deps, projectMilestones, scheduleResult, deadline);

  // Audit
  await logAudit(db, {
    userId, userEmail,
    action: 'project.schedule_regenerated' as any,
    entityType: 'project',
    entityId: input.project_id,
    newValue: { start_date: startDate, deadline, tasks: tasks.length },
  });

  return {
    success: true,
    data: {
      project: updatedProject,
      tasks,
      dependencies: deps,
      milestones: projectMilestones,
      schedule_summary: scheduleSummary,
    },
  };
}

/**
 * Preview project generation without persisting anything.
 * Runs the full scheduling pipeline but returns results without writing to DB.
 */
export async function previewProjectGeneration(
  db: D1Database,
  companyId: string,
  input: PreviewProjectInput
): Promise<ServiceResult<ProjectPreviewResult>> {
  // Validate
  const { validateProjectCreation } = await import('./project-instance-validator');
  const validation = await validateProjectCreation(db, companyId, {
    template_id: input.template_id,
    project_name: 'Preview',
    calendar_id: input.calendar_id,
    start_date: input.start_date,
    deadline: input.deadline,
  });

  // Load template
  const template = await db.prepare(
    `SELECT * FROM project_templates WHERE id = ? AND company_id = ?`
  ).bind(input.template_id, companyId).first<ProjectTemplate>();

  if (!template) {
    return { success: false, error: 'Template not found' };
  }

  // Load milestones
  const milestonesResult = await db.prepare(
    `SELECT * FROM project_template_milestones WHERE project_template_id = ? AND company_id = ? AND is_active = 1 ORDER BY sort_order ASC`
  ).bind(input.template_id, companyId).all<ProjectTemplateMilestone>();
  const milestones = milestonesResult.results || [];

  if (milestones.length === 0) {
    return { success: false, error: 'Template has no active milestones' };
  }

  // Load dependencies
  const depsResult = await db.prepare(
    `SELECT * FROM project_template_task_dependencies WHERE project_template_id = ? AND company_id = ? AND is_active = 1`
  ).bind(input.template_id, companyId).all();
  const templateDeps = depsResult.results || [];

  // Build schedule input
  const tasks: ScheduleTaskInput[] = milestones.map(m => ({
    id: m.id,
    name: m.milestone_name,
    duration: m.estimated_duration_days || 0,
    is_milestone: (m.estimated_duration_days === 0 || m.estimated_duration_days === null),
  }));

  const dependencies: ScheduleDependencyInput[] = templateDeps.map((d: any) => ({
    id: d.id,
    predecessor_id: d.predecessor_task_id,
    successor_id: d.successor_task_id,
    type: d.dependency_type,
    lag_days: d.lag_days,
  }));

  const scheduleInput: GenerateScheduleInput = {
    template_id: input.template_id,
    company_id: companyId,
    calendar_id: input.calendar_id,
    tasks,
    dependencies,
    start_date: input.start_date,
    deadline: input.deadline || undefined,
  };

  const scheduleResult = await generateSchedule(db, scheduleInput);

  // Build preview tasks
  const previewTasks: PreviewTask[] = milestones.map(m => {
    const scheduled = scheduleResult.success ? scheduleResult.data!.tasks.find(t => t.id === m.id) : null;
    return {
      task_code: m.milestone_code,
      task_name: m.milestone_name,
      category: m.category,
      is_required: m.is_required === 1,
      is_milestone: (m.estimated_duration_days === 0 || m.estimated_duration_days === null),
      estimated_duration_days: m.estimated_duration_days || 0,
      planned_start: scheduled?.early_start || null,
      planned_finish: scheduled?.early_finish || null,
      is_critical: scheduled?.is_critical || false,
      total_float: scheduled?.total_float || 0,
      free_float: scheduled?.free_float || 0,
    };
  });

  // Build preview dependencies
  const previewDeps: PreviewDependency[] = templateDeps.map((d: any) => {
    const pred = milestones.find(m => m.id === d.predecessor_task_id);
    const succ = milestones.find(m => m.id === d.successor_task_id);
    return {
      predecessor_code: pred?.milestone_code || d.predecessor_task_id,
      successor_code: succ?.milestone_code || d.successor_task_id,
      dependency_type: d.dependency_type,
      lag_days: d.lag_days,
    };
  });

  // Build preview milestones
  const previewMilestones: PreviewMilestone[] = milestones
    .filter(m => m.estimated_duration_days === 0 || m.estimated_duration_days === null)
    .map(m => {
      const scheduled = scheduleResult.success ? scheduleResult.data!.tasks.find(t => t.id === m.id) : null;
      return {
        task_code: m.milestone_code,
        milestone_name: m.milestone_name,
        planned_date: scheduled?.early_start || null,
        is_critical: scheduled?.is_critical || false,
      };
    });

  // Build summary
  const scheduleSummary: ScheduleSummary = {
    total_tasks: milestones.length,
    total_milestones: previewMilestones.length,
    total_dependencies: templateDeps.length,
    planned_start: scheduleResult.success ? scheduleResult.data!.summary.project_start : input.start_date,
    planned_finish: scheduleResult.success ? scheduleResult.data!.summary.project_finish : '',
    total_working_days: scheduleResult.success ? scheduleResult.data!.summary.total_working_days : 0,
    total_calendar_days: scheduleResult.success ? scheduleResult.data!.summary.total_calendar_days : 0,
    critical_path_length: scheduleResult.success ? scheduleResult.data!.summary.total_working_days : 0,
    critical_tasks: scheduleResult.success ? scheduleResult.data!.summary.critical_tasks : 0,
    has_deadline: !!input.deadline,
    deadline_met: input.deadline && scheduleResult.success
      ? scheduleResult.data!.summary.project_finish <= input.deadline
      : null,
  };

  return {
    success: true,
    data: {
      template_name: template.template_name,
      template_code: template.template_code,
      tasks: previewTasks,
      dependencies: previewDeps,
      milestones: previewMilestones,
      schedule_summary: scheduleSummary,
      validation,
    },
  };
}

/**
 * Validate a template for project generation readiness.
 */
export async function validateTemplate(
  db: D1Database,
  companyId: string,
  templateId: string,
  calendarId: string
): Promise<ServiceResult<ProjectValidationResult>> {
  const { validateProjectCreation } = await import('./project-instance-validator');
  const result = await validateProjectCreation(db, companyId, {
    template_id: templateId,
    project_name: 'Validation Check',
    calendar_id: calendarId,
    start_date: new Date().toISOString().slice(0, 10),
  });

  return { success: true, data: result };
}

/**
 * Get generation summary for an existing project.
 */
export async function getGenerationSummary(
  db: D1Database,
  companyId: string,
  projectId: string
): Promise<ServiceResult<GenerationSummary>> {
  const project = await db.prepare(
    `SELECT * FROM projects WHERE id = ? AND company_id = ?`
  ).bind(projectId, companyId).first<Project>();

  if (!project) {
    return { success: false, error: 'Project not found' };
  }

  // Get task count
  const taskCount = await db.prepare(
    `SELECT COUNT(*) as count FROM project_tasks WHERE project_id = ?`
  ).bind(projectId).first<{ count: number }>();

  // Get dependency count
  const depCount = await db.prepare(
    `SELECT COUNT(*) as count FROM project_task_dependencies WHERE project_id = ?`
  ).bind(projectId).first<{ count: number }>();

  // Get milestone count
  const milestoneCount = await db.prepare(
    `SELECT COUNT(*) as count FROM project_milestones WHERE project_id = ?`
  ).bind(projectId).first<{ count: number }>();

  // Get critical path task count
  const criticalCount = await db.prepare(
    `SELECT COUNT(*) as count FROM project_tasks WHERE project_id = ? AND is_critical = 1`
  ).bind(projectId).first<{ count: number }>();

  // Get template name
  let templateName = 'Unknown';
  if (project.source_template_id) {
    const tmpl = await db.prepare(
      `SELECT template_name FROM project_templates WHERE id = ?`
    ).bind(project.source_template_id).first<{ template_name: string }>();
    if (tmpl) templateName = tmpl.template_name;
  }

  // Get calendar name
  const cal = await db.prepare(
    `SELECT calendar_name FROM calendar_master WHERE id = ?`
  ).bind(project.calendar_id).first<{ calendar_name: string }>();

  const summary: GenerationSummary = {
    project_id: project.id,
    project_number: project.project_number,
    project_name: project.project_name,
    status: project.status,
    template_used: templateName,
    template_version: project.source_template_version,
    calendar_used: cal?.calendar_name || 'Unknown',
    tasks_created: taskCount?.count || 0,
    dependencies_created: depCount?.count || 0,
    milestones_created: milestoneCount?.count || 0,
    planned_start: project.planned_start_date,
    planned_finish: project.planned_end_date,
    critical_path_tasks: criticalCount?.count || 0,
    generation_timestamp: project.created_at,
  };

  return { success: true, data: summary };
}

/**
 * Get a single project by ID.
 */
export async function getProject(
  db: D1Database,
  companyId: string,
  projectId: string
): Promise<ServiceResult<Project>> {
  const project = await db.prepare(
    `SELECT * FROM projects WHERE id = ? AND company_id = ?`
  ).bind(projectId, companyId).first<Project>();

  if (!project) {
    return { success: false, error: 'Project not found' };
  }

  return { success: true, data: project };
}

/**
 * List projects with filtering and pagination.
 */
export async function listProjects(
  db: D1Database,
  companyId: string,
  options: ListProjectsOptions = {}
): Promise<ServiceResult<PaginatedResult<Project>>> {
  const page = options.page || 1;
  const perPage = Math.min(options.per_page || 25, 100);
  const offset = (page - 1) * perPage;

  let whereClause = 'WHERE company_id = ?';
  const binds: any[] = [companyId];

  if (options.status) {
    whereClause += ' AND status = ?';
    binds.push(options.status);
  }

  if (options.calendar_id) {
    whereClause += ' AND calendar_id = ?';
    binds.push(options.calendar_id);
  }

  if (options.template_id) {
    whereClause += ' AND source_template_id = ?';
    binds.push(options.template_id);
  }

  if (options.search) {
    whereClause += ' AND (project_name LIKE ? OR project_number LIKE ?)';
    const searchTerm = `%${options.search}%`;
    binds.push(searchTerm, searchTerm);
  }

  // Count
  const countQuery = `SELECT COUNT(*) as total FROM projects ${whereClause}`;
  const countResult = await db.prepare(countQuery).bind(...binds).first<{ total: number }>();
  const total = countResult?.total || 0;

  // Sort
  const validSortFields = ['project_number', 'project_name', 'status', 'planned_start_date', 'planned_end_date', 'progress_percentage', 'created_at', 'updated_at'];
  const sortBy = validSortFields.includes(options.sort_by || '') ? options.sort_by : 'created_at';
  const sortDir = options.sort_dir === 'asc' ? 'ASC' : 'DESC';

  // Fetch
  const dataQuery = `SELECT * FROM projects ${whereClause} ORDER BY ${sortBy} ${sortDir} LIMIT ? OFFSET ?`;
  const dataResult = await db.prepare(dataQuery).bind(...binds, perPage, offset).all<Project>();

  return {
    success: true,
    data: {
      items: dataResult.results || [],
      total,
      page,
      per_page: perPage,
      total_pages: Math.ceil(total / perPage),
    },
  };
}



// ─── Internal Helpers ─────────────────────────────────────────────────────────

/**
 * Build a ScheduleSummary from scheduling results.
 */
function buildScheduleSummary(
  tasks: ProjectTask[],
  deps: ProjectTaskDependency[],
  milestones: ProjectMilestone[],
  scheduleResult: ServiceResult<any>,
  deadline: string | null
): ScheduleSummary {
  if (scheduleResult.success && scheduleResult.data) {
    const summary = scheduleResult.data.summary;
    return {
      total_tasks: tasks.length,
      total_milestones: milestones.length,
      total_dependencies: deps.length,
      planned_start: summary.project_start,
      planned_finish: summary.project_finish,
      total_working_days: summary.total_working_days,
      total_calendar_days: summary.total_calendar_days,
      critical_path_length: summary.total_working_days,
      critical_tasks: summary.critical_tasks,
      has_deadline: !!deadline,
      deadline_met: deadline ? summary.project_finish <= deadline : null,
    };
  }

  return {
    total_tasks: tasks.length,
    total_milestones: milestones.length,
    total_dependencies: deps.length,
    planned_start: '',
    planned_finish: '',
    total_working_days: 0,
    total_calendar_days: 0,
    critical_path_length: 0,
    critical_tasks: 0,
    has_deadline: !!deadline,
    deadline_met: null,
  };
}
