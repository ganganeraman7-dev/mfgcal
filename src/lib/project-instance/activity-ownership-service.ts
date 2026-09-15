/**
 * Activity Ownership Service
 *
 * Manages activity assignment lifecycle:
 * - Auto-assignment based on template ownership configuration
 * - Manual reassignment by project managers
 * - Assignment audit history
 * - Unassigned activity detection and dashboard summaries
 *
 * All queries are company-scoped for multi-tenant isolation.
 */

import { logAudit } from '../audit';
import type { ServiceResult } from './types';
import {
  createBulkAssignmentNotifications,
  dispatchAssignmentNotification,
} from './activity-assignment-notification-service';
import type { BulkAssignmentEntry } from './activity-assignment-notification-service';

// ─── Type Definitions ─────────────────────────────────────────────────────────

export interface AutoAssignResult {
  success: boolean;
  assigned: number;
  unassigned: number;
  skipped: number;
  details: AutoAssignDetail[];
}

export interface AutoAssignDetail {
  task_id: string;
  task_name: string;
  department_name: string | null;
  assigned_user_id: string | null;
  status: 'assigned' | 'unassigned' | 'skipped';
  reason?: string;
}

export interface ReassignActivityInput {
  task_id: string;
  new_department_id?: string | null;
  new_user_id?: string | null;
  reason?: string;
  performed_by: string;
}

export interface ActivityAssignment {
  task_id: string;
  assigned_department_id: string | null;
  assigned_department: string | null;
  assigned_user_id: string | null;
  assignment_source: 'auto' | 'manual';
  assignment_status: 'assigned' | 'unassigned' | 'reassigned';
}

export interface AssignmentHistoryEntry {
  id: string;
  action: string;
  from_department_name: string | null;
  to_department_name: string | null;
  from_user_name: string | null;
  to_user_name: string | null;
  reason: string | null;
  performed_by: string;
  performed_at: string;
}

export interface UnassignedActivity {
  task_id: string;
  task_name: string;
  task_code: string;
  source_department_name: string | null;
  source_department_id: string | null;
}

export interface AssignmentSummary {
  total_tasks: number;
  assigned: number;
  unassigned: number;
  reassigned: number;
  by_department: DepartmentAssignmentCount[];
}

export interface DepartmentAssignmentCount {
  department_id: string;
  department_name: string;
  total: number;
  assigned: number;
  unassigned: number;
}

// ─── Internal Types ───────────────────────────────────────────────────────────

interface TaskWithMilestone {
  id: string;
  task_name: string;
  task_code: string;
  source_milestone_id: string | null;
  responsible_department_id: string | null;
  auto_assign: number | null;
  department_name: string | null;
}

interface TeamMapping {
  department_id: string;
  primary_owner_id: string | null;
  backup_owner_id: string | null;
}

interface CurrentAssignment {
  id: string;
  task_name: string;
  assigned_department_id: string | null;
  assigned_department: string | null;
  assigned_user_id: string | null;
  assignment_status: string | null;
}

// ─── Pre-Execution Ownership Validation ───────────────────────────────────────

/**
 * Validation issue for a single milestone/activity that would become unassigned.
 */
export interface OwnershipValidationIssue {
  milestone_id: string;
  milestone_name: string;
  responsible_department_id: string | null;
  responsible_department_name: string | null;
  team_mapping_found: boolean;
  primary_owner_found: boolean;
  issue: 'missing_department' | 'missing_team_mapping' | 'missing_primary_owner';
}

/**
 * Result of pre-execution ownership validation.
 */
export interface OwnershipValidationResult {
  valid: boolean;
  total_milestones: number;
  milestones_with_department: number;
  milestones_with_mapping: number;
  milestones_with_owner: number;
  issues: OwnershipValidationIssue[];
}

/**
 * Validate ownership configuration before starting execution.
 *
 * Checks:
 * A. Every milestone requiring ownership has responsible_department_id
 * B. Every responsible department has a Project Team Mapping
 * C. Every required Project Team Mapping has a Primary Owner
 *
 * Returns issues list with exact problems so the UI can display them.
 * Only milestones with auto_assign enabled (or null = default on) are checked.
 */
export async function validatePreExecutionOwnership(
  db: D1Database,
  companyId: string,
  projectId: string,
  templateId: string
): Promise<OwnershipValidationResult> {
  // Get all template milestones for this template that have auto_assign enabled
  const milestonesResult = await db.prepare(`
    SELECT
      ptm.id,
      ptm.milestone_name,
      ptm.responsible_department_id,
      d.department_name
    FROM project_template_milestones ptm
    LEFT JOIN departments d ON ptm.responsible_department_id = d.id
    WHERE ptm.project_template_id = ?
      AND ptm.is_active = 1
      AND (ptm.auto_assign IS NULL OR ptm.auto_assign = 1)
    ORDER BY ptm.sort_order ASC
  `).bind(templateId).all<{
    id: string;
    milestone_name: string;
    responsible_department_id: string | null;
    department_name: string | null;
  }>();

  const milestones = milestonesResult.results ?? [];
  const totalMilestones = milestones.length;

  if (totalMilestones === 0) {
    return {
      valid: true,
      total_milestones: 0,
      milestones_with_department: 0,
      milestones_with_mapping: 0,
      milestones_with_owner: 0,
      issues: [],
    };
  }

  // Get all team mappings for this project
  const mappingsResult = await db.prepare(`
    SELECT department_id, primary_owner_id
    FROM project_team_mappings
    WHERE company_id = ? AND project_id = ?
  `).bind(companyId, projectId).all<{ department_id: string; primary_owner_id: string | null }>();

  const teamMappings = new Map<string, string | null>();
  for (const mapping of mappingsResult.results ?? []) {
    teamMappings.set(mapping.department_id, mapping.primary_owner_id);
  }

  const issues: OwnershipValidationIssue[] = [];
  let milestonesWithDepartment = 0;
  let milestonesWithMapping = 0;
  let milestonesWithOwner = 0;

  for (const milestone of milestones) {
    // Check A: has responsible department
    if (!milestone.responsible_department_id) {
      issues.push({
        milestone_id: milestone.id,
        milestone_name: milestone.milestone_name,
        responsible_department_id: null,
        responsible_department_name: null,
        team_mapping_found: false,
        primary_owner_found: false,
        issue: 'missing_department',
      });
      continue;
    }

    milestonesWithDepartment++;

    // Check B: has team mapping for this department
    const hasMappingEntry = teamMappings.has(milestone.responsible_department_id);
    if (!hasMappingEntry) {
      issues.push({
        milestone_id: milestone.id,
        milestone_name: milestone.milestone_name,
        responsible_department_id: milestone.responsible_department_id,
        responsible_department_name: milestone.department_name,
        team_mapping_found: false,
        primary_owner_found: false,
        issue: 'missing_team_mapping',
      });
      continue;
    }

    milestonesWithMapping++;

    // Check C: team mapping has primary owner
    const primaryOwnerId = teamMappings.get(milestone.responsible_department_id);
    if (!primaryOwnerId) {
      issues.push({
        milestone_id: milestone.id,
        milestone_name: milestone.milestone_name,
        responsible_department_id: milestone.responsible_department_id,
        responsible_department_name: milestone.department_name,
        team_mapping_found: true,
        primary_owner_found: false,
        issue: 'missing_primary_owner',
      });
      continue;
    }

    milestonesWithOwner++;
  }

  return {
    valid: issues.length === 0,
    total_milestones: totalMilestones,
    milestones_with_department: milestonesWithDepartment,
    milestones_with_mapping: milestonesWithMapping,
    milestones_with_owner: milestonesWithOwner,
    issues,
  };
}

// ─── Repair Existing Active Projects ──────────────────────────────────────────

/**
 * Safely repair unassigned activities in existing active projects.
 *
 * For each unassigned activity:
 * 1. Look up source_milestone_id → template milestone → responsible_department_id
 * 2. Find matching project_team_mapping for that department
 * 3. Assign primary_owner_id if mapping exists
 * 4. NEVER overwrite manually reassigned activities (assignment_source = 'manual')
 *
 * Idempotent: Can be run multiple times safely.
 *
 * @returns Summary with counts of repaired, already_assigned, and still_unassigned tasks
 */
export async function repairProjectOwnership(
  db: D1Database,
  companyId: string,
  projectId: string,
  performedBy: string
): Promise<ServiceResult<{
  repaired: number;
  already_assigned: number;
  still_unassigned: number;
  skipped_manual: number;
  details: AutoAssignDetail[];
}>> {
  try {
    // Fetch all tasks that are unassigned or null (never overwrite manual)
    const tasksResult = await db.prepare(`
      SELECT
        pt.id,
        pt.task_name,
        pt.task_code,
        pt.source_milestone_id,
        pt.assigned_user_id,
        pt.assignment_source,
        pt.assignment_status,
        ptm.responsible_department_id,
        ptm.auto_assign,
        d.department_name
      FROM project_tasks pt
      LEFT JOIN project_template_milestones ptm ON pt.source_milestone_id = ptm.id
      LEFT JOIN departments d ON ptm.responsible_department_id = d.id
      WHERE pt.company_id = ? AND pt.project_id = ?
      ORDER BY pt.sort_order ASC
    `).bind(companyId, projectId).all<{
      id: string;
      task_name: string;
      task_code: string;
      source_milestone_id: string | null;
      assigned_user_id: string | null;
      assignment_source: string | null;
      assignment_status: string | null;
      responsible_department_id: string | null;
      auto_assign: number | null;
      department_name: string | null;
    }>();

    const tasks = tasksResult.results ?? [];

    // Fetch team mappings for this project
    const mappingsResult = await db.prepare(`
      SELECT department_id, primary_owner_id, backup_owner_id
      FROM project_team_mappings
      WHERE company_id = ? AND project_id = ?
    `).bind(companyId, projectId).all<TeamMapping>();

    const teamMappings = new Map<string, TeamMapping>();
    for (const mapping of mappingsResult.results ?? []) {
      teamMappings.set(mapping.department_id, mapping);
    }

    let repaired = 0;
    let alreadyAssigned = 0;
    let stillUnassigned = 0;
    let skippedManual = 0;
    const details: AutoAssignDetail[] = [];
    const now = new Date().toISOString();
    const updateStatements: D1PreparedStatement[] = [];
    const historyStatements: D1PreparedStatement[] = [];

    for (const task of tasks) {
      // Skip manually reassigned activities — NEVER overwrite
      if (task.assignment_source === 'manual') {
        skippedManual++;
        details.push({
          task_id: task.id,
          task_name: task.task_name,
          department_name: task.department_name,
          assigned_user_id: task.assigned_user_id,
          status: 'skipped',
          reason: 'Manually reassigned — not overwritten',
        });
        continue;
      }

      // Skip already-assigned activities (assigned_user_id is set and status is assigned/reassigned)
      if (task.assigned_user_id && (task.assignment_status === 'assigned' || task.assignment_status === 'reassigned')) {
        alreadyAssigned++;
        details.push({
          task_id: task.id,
          task_name: task.task_name,
          department_name: task.department_name,
          assigned_user_id: task.assigned_user_id,
          status: 'assigned',
          reason: 'Already assigned',
        });
        continue;
      }

      // No source milestone → can't repair
      if (!task.source_milestone_id || !task.responsible_department_id) {
        stillUnassigned++;
        details.push({
          task_id: task.id,
          task_name: task.task_name,
          department_name: task.department_name,
          assigned_user_id: null,
          status: 'unassigned',
          reason: 'No linked template milestone or responsible department',
        });
        continue;
      }

      // Find team mapping
      const mapping = teamMappings.get(task.responsible_department_id);
      const assignedUserId = mapping?.primary_owner_id ?? null;

      if (mapping && assignedUserId) {
        repaired++;

        updateStatements.push(
          db.prepare(`
            UPDATE project_tasks
            SET assigned_department_id = ?,
                assigned_department = ?,
                assigned_user_id = ?,
                assignment_source = 'auto',
                assignment_status = 'assigned',
                updated_at = ?
            WHERE id = ? AND company_id = ?
          `).bind(
            task.responsible_department_id,
            task.department_name,
            assignedUserId,
            now,
            task.id,
            companyId
          )
        );

        historyStatements.push(
          db.prepare(`
            INSERT INTO activity_assignment_history
              (id, company_id, project_id, task_id, action, to_department_id, to_department_name, to_user_id, reason, performed_by, performed_at)
            VALUES (?, ?, ?, ?, 'auto_assigned', ?, ?, ?, 'Ownership repair — auto-assigned from team mapping', ?, ?)
          `).bind(
            crypto.randomUUID(),
            companyId,
            projectId,
            task.id,
            task.responsible_department_id,
            task.department_name,
            assignedUserId,
            performedBy,
            now
          )
        );

        details.push({
          task_id: task.id,
          task_name: task.task_name,
          department_name: task.department_name,
          assigned_user_id: assignedUserId,
          status: 'assigned',
          reason: 'Repaired from team mapping',
        });
      } else {
        stillUnassigned++;
        details.push({
          task_id: task.id,
          task_name: task.task_name,
          department_name: task.department_name,
          assigned_user_id: null,
          status: 'unassigned',
          reason: mapping ? 'No primary owner in team mapping' : 'No team mapping for department',
        });
      }
    }

    // Execute all in a batch
    if (updateStatements.length > 0 || historyStatements.length > 0) {
      await db.batch([...updateStatements, ...historyStatements]);
    }

    // ── Phase 8.5: Dispatch repair assignment notifications (non-blocking) ─
    try {
      const notificationEntries: BulkAssignmentEntry[] = [];
      for (const detail of details) {
        if (detail.status === 'assigned' && detail.assigned_user_id && detail.reason === 'Repaired from team mapping') {
          const historyRow = await db.prepare(
            `SELECT id FROM activity_assignment_history
             WHERE company_id = ? AND project_id = ? AND task_id = ? AND action = 'auto_assigned'
             ORDER BY performed_at DESC LIMIT 1`
          ).bind(companyId, projectId, detail.task_id).first<{ id: string }>();

          if (historyRow) {
            notificationEntries.push({
              task_id: detail.task_id,
              task_name: detail.task_name,
              assignment_history_id: historyRow.id,
              assigned_user_id: detail.assigned_user_id,
              department_name: detail.department_name,
            });
          }
        }
      }

      if (notificationEntries.length > 0) {
        const projectRow = await db.prepare(
          `SELECT project_name, project_number FROM projects WHERE id = ? AND company_id = ?`
        ).bind(projectId, companyId).first<{ project_name: string; project_number: string }>();

        if (projectRow) {
          await createBulkAssignmentNotifications(db, {
            company_id: companyId,
            project_id: projectId,
            project_name: projectRow.project_name,
            project_number: projectRow.project_number,
            performed_by: performedBy,
            entries: notificationEntries,
          });
        }
      }
    } catch (notifErr: any) {
      // Communication failure NEVER rolls back ownership
      console.error(`[OwnershipService] Repair notification failed: ${notifErr.message}`);
    }

    return {
      success: true,
      data: { repaired, already_assigned: alreadyAssigned, still_unassigned: stillUnassigned, skipped_manual: skippedManual, details },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error during repair';
    return { success: false, error: message };
  }
}

// ─── Auto-Assignment ──────────────────────────────────────────────────────────

/**
 * Auto-assign all activities in a project based on template ownership configuration.
 * Called when project execution starts.
 *
 * For each task:
 * 1. Look up source_milestone_id → template milestone → responsible_department_id
 * 2. Check auto_assign flag (skip if disabled)
 * 3. Find matching project_team_mapping for that department
 * 4. Assign primary_owner_id as the assigned_user_id
 * 5. Set assignment_source = 'auto', assignment_status = 'assigned'
 * 6. If no match: set assignment_status = 'unassigned', leave user null
 * 7. Record history entry for each assignment
 *
 * @returns Summary with counts of assigned, unassigned, and skipped tasks
 */
export async function autoAssignActivities(
  db: D1Database,
  companyId: string,
  projectId: string,
  performedBy: string
): Promise<AutoAssignResult> {
  const details: AutoAssignDetail[] = [];
  let assigned = 0;
  let unassigned = 0;
  let skipped = 0;

  try {
    // Fetch all tasks with their linked template milestone info
    const tasksResult = await db.prepare(`
      SELECT
        pt.id,
        pt.task_name,
        pt.task_code,
        pt.source_milestone_id,
        ptm.responsible_department_id,
        ptm.auto_assign,
        d.department_name
      FROM project_tasks pt
      LEFT JOIN project_template_milestones ptm ON pt.source_milestone_id = ptm.id
      LEFT JOIN departments d ON ptm.responsible_department_id = d.id
      WHERE pt.company_id = ? AND pt.project_id = ?
      ORDER BY pt.sort_order ASC
    `).bind(companyId, projectId).all<TaskWithMilestone>();

    const tasks = tasksResult.results ?? [];

    if (tasks.length === 0) {
      return { success: true, assigned: 0, unassigned: 0, skipped: 0, details: [] };
    }

    // Fetch all team mappings for this project in one query
    const mappingsResult = await db.prepare(`
      SELECT department_id, primary_owner_id, backup_owner_id
      FROM project_team_mappings
      WHERE company_id = ? AND project_id = ?
    `).bind(companyId, projectId).all<TeamMapping>();

    const teamMappings = new Map<string, TeamMapping>();
    for (const mapping of mappingsResult.results ?? []) {
      teamMappings.set(mapping.department_id, mapping);
    }

    // Process each task
    const now = new Date().toISOString();
    const historyStatements: D1PreparedStatement[] = [];
    const updateStatements: D1PreparedStatement[] = [];

    for (const task of tasks) {
      // No source milestone → skip
      if (!task.source_milestone_id || !task.responsible_department_id) {
        skipped++;
        details.push({
          task_id: task.id,
          task_name: task.task_name,
          department_name: task.department_name,
          assigned_user_id: null,
          status: 'skipped',
          reason: 'No linked template milestone or responsible department',
        });
        continue;
      }

      // auto_assign disabled → skip
      if (task.auto_assign === 0) {
        skipped++;
        details.push({
          task_id: task.id,
          task_name: task.task_name,
          department_name: task.department_name,
          assigned_user_id: null,
          status: 'skipped',
          reason: 'Auto-assign disabled on template milestone',
        });
        continue;
      }

      const mapping = teamMappings.get(task.responsible_department_id);
      const assignedUserId = mapping?.primary_owner_id ?? null;
      const departmentName = task.department_name;

      if (mapping && assignedUserId) {
        // Successful assignment
        assigned++;

        updateStatements.push(
          db.prepare(`
            UPDATE project_tasks
            SET assigned_department_id = ?,
                assigned_department = ?,
                assigned_user_id = ?,
                assignment_source = 'auto',
                assignment_status = 'assigned',
                updated_at = ?
            WHERE id = ? AND company_id = ?
          `).bind(
            task.responsible_department_id,
            departmentName,
            assignedUserId,
            now,
            task.id,
            companyId
          )
        );

        historyStatements.push(
          db.prepare(`
            INSERT INTO activity_assignment_history
              (id, company_id, project_id, task_id, action, to_department_id, to_department_name, to_user_id, performed_by, performed_at)
            VALUES (?, ?, ?, ?, 'auto_assigned', ?, ?, ?, ?, ?)
          `).bind(
            crypto.randomUUID(),
            companyId,
            projectId,
            task.id,
            task.responsible_department_id,
            departmentName,
            assignedUserId,
            performedBy,
            now
          )
        );

        details.push({
          task_id: task.id,
          task_name: task.task_name,
          department_name: departmentName,
          assigned_user_id: assignedUserId,
          status: 'assigned',
        });
      } else {
        // No team mapping or no primary owner → mark unassigned
        unassigned++;

        updateStatements.push(
          db.prepare(`
            UPDATE project_tasks
            SET assigned_department_id = ?,
                assigned_department = ?,
                assigned_user_id = NULL,
                assignment_source = 'auto',
                assignment_status = 'unassigned',
                updated_at = ?
            WHERE id = ? AND company_id = ?
          `).bind(
            task.responsible_department_id,
            departmentName,
            now,
            task.id,
            companyId
          )
        );

        historyStatements.push(
          db.prepare(`
            INSERT INTO activity_assignment_history
              (id, company_id, project_id, task_id, action, to_department_id, to_department_name, reason, performed_by, performed_at)
            VALUES (?, ?, ?, ?, 'unassigned', ?, ?, ?, ?, ?)
          `).bind(
            crypto.randomUUID(),
            companyId,
            projectId,
            task.id,
            task.responsible_department_id,
            departmentName,
            mapping ? 'No primary owner in team mapping' : 'No team mapping for department',
            performedBy,
            now
          )
        );

        details.push({
          task_id: task.id,
          task_name: task.task_name,
          department_name: departmentName,
          assigned_user_id: null,
          status: 'unassigned',
          reason: mapping ? 'No primary owner in team mapping' : 'No team mapping for department',
        });
      }
    }

    // Execute all updates and history inserts in a batch
    if (updateStatements.length > 0 || historyStatements.length > 0) {
      await db.batch([...updateStatements, ...historyStatements]);
    }

    // Log audit event for the overall operation
    await logAudit(db, {
      userId: performedBy,
      userEmail: '',
      action: 'rfq.updated',
      entityType: 'project_assignment',
      entityId: projectId,
      newValue: { assigned, unassigned, skipped },
    });

    // ── Phase 8.5: Dispatch assignment notifications (non-blocking) ────────
    try {
      // Collect successfully assigned entries for bulk notification
      const notificationEntries: BulkAssignmentEntry[] = [];
      for (const detail of details) {
        if (detail.status === 'assigned' && detail.assigned_user_id) {
          // Find the corresponding history entry ID
          // History was just inserted — fetch it by task_id and action
          const historyRow = await db.prepare(
            `SELECT id FROM activity_assignment_history
             WHERE company_id = ? AND project_id = ? AND task_id = ? AND action = 'auto_assigned'
             ORDER BY performed_at DESC LIMIT 1`
          ).bind(companyId, projectId, detail.task_id).first<{ id: string }>();

          if (historyRow) {
            notificationEntries.push({
              task_id: detail.task_id,
              task_name: detail.task_name,
              assignment_history_id: historyRow.id,
              assigned_user_id: detail.assigned_user_id,
              department_name: detail.department_name,
            });
          }
        }
      }

      if (notificationEntries.length > 0) {
        // Fetch project details for notification content
        const projectRow = await db.prepare(
          `SELECT project_name, project_number FROM projects WHERE id = ? AND company_id = ?`
        ).bind(projectId, companyId).first<{ project_name: string; project_number: string }>();

        if (projectRow) {
          await createBulkAssignmentNotifications(db, {
            company_id: companyId,
            project_id: projectId,
            project_name: projectRow.project_name,
            project_number: projectRow.project_number,
            performed_by: performedBy,
            entries: notificationEntries,
          });
        }
      }
    } catch (notifErr: any) {
      // Communication failure NEVER rolls back ownership
      console.error(`[OwnershipService] Auto-assign notification failed: ${notifErr.message}`);
    }

    return { success: true, assigned, unassigned, skipped, details };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error during auto-assignment';
    return {
      success: false,
      assigned,
      unassigned,
      skipped,
      details,
    };
  }
}

// ─── Manual Reassignment ──────────────────────────────────────────────────────

/**
 * Manually reassign an activity to a different user/department.
 * Only admins/project managers may do this.
 * Records full audit history including reason.
 *
 * @param db - D1 database binding
 * @param companyId - Company scope
 * @param input - Reassignment details including task, target user/department, and reason
 * @returns Updated assignment state or error
 */
export async function reassignActivity(
  db: D1Database,
  companyId: string,
  input: ReassignActivityInput
): Promise<ServiceResult<ActivityAssignment>> {
  const { task_id, new_department_id, new_user_id, reason, performed_by } = input;

  try {
    // Fetch current task state
    const current = await db.prepare(`
      SELECT id, task_name, assigned_department_id, assigned_department, assigned_user_id, assignment_status
      FROM project_tasks
      WHERE id = ? AND company_id = ?
    `).bind(task_id, companyId).first<CurrentAssignment>();

    if (!current) {
      return { success: false, error: 'Activity not found or access denied' };
    }

    // Resolve new department name if department is changing
    let newDepartmentName: string | null = current.assigned_department;
    if (new_department_id !== undefined) {
      if (new_department_id) {
        const dept = await db.prepare(`
          SELECT department_name FROM departments WHERE id = ? AND company_id = ?
        `).bind(new_department_id, companyId).first<{ department_name: string }>();
        if (!dept) {
          return { success: false, error: 'Target department not found' };
        }
        newDepartmentName = dept.department_name;
      } else {
        newDepartmentName = null;
      }
    }

    const finalDepartmentId = new_department_id !== undefined ? (new_department_id ?? null) : current.assigned_department_id;
    const finalUserId = new_user_id !== undefined ? (new_user_id ?? null) : current.assigned_user_id;
    const finalStatus: 'assigned' | 'unassigned' | 'reassigned' =
      finalUserId
        ? (current.assigned_user_id && current.assigned_user_id !== finalUserId ? 'reassigned' : 'assigned')
        : 'unassigned';

    // ─── Server-side Assignment Invariant (authoritative) ──────────────────
    // The server is the source of truth. After ANY assignment mutation, if the
    // activity ends up with an assigned user (finalUserId != null), that user MUST:
    //   1. exist and belong to the authenticated user's company (multi-tenant isolation)
    //   2. be active (per existing active-user rules)
    //   3. have department_id equal to the effective activity department (finalDepartmentId)
    //      using the authoritative users.department_id relationship — NOT access_type.
    //
    // Crucially this is validated against the RESULTING state (finalUserId), so it
    // holds for every path:
    //   - assigning a new user
    //   - changing department + user together
    //   - changing department while RETAINING the existing user (the gap being closed:
    //     a Quality user retained after switching the activity to Management is rejected)
    //   - reassigning through any delegating path (updateActivityAssignment)
    //
    // Unassignment (finalUserId == null) is always allowed and never validated,
    // preserving existing legitimate unassignment behavior.
    if (finalUserId) {
      // Tolerate schema drift between environments: production users use
      // `status = 'active'`, base/test schema uses `is_active = 1`.
      const candidate = await db.prepare(`
        SELECT id, department_id
        FROM users
        WHERE id = ? AND company_id = ?
          AND (is_active = 1 OR status = 'active')
      `).bind(finalUserId, companyId).first<{ id: string; department_id: string | null }>();

      // Rejects: user from another company, non-existent user, or inactive user.
      if (!candidate) {
        return { success: false, error: 'Selected user is not a valid, active member of this company.' };
      }

      // The department the activity will belong to after this mutation. When a
      // department is present, the assigned user must belong to exactly that
      // department. If no department is set on the activity, there is no
      // department constraint to validate against.
      const effectiveDepartmentId = finalDepartmentId;
      if (effectiveDepartmentId) {
        if (candidate.department_id !== effectiveDepartmentId) {
          return {
            success: false,
            error: 'Selected user does not belong to the selected department.',
          };
        }
      }
    }

    const now = new Date().toISOString();

    // Determine the history action
    let action: string;
    const userActuallyChanged = finalUserId !== current.assigned_user_id;
    const deptActuallyChanged = new_department_id !== undefined && (new_department_id ?? null) !== current.assigned_department_id;

    if (userActuallyChanged) {
      if (!current.assigned_user_id && finalUserId) {
        action = 'manual_assigned';
      } else if (current.assigned_user_id && !finalUserId) {
        action = 'unassigned';
      } else {
        action = 'reassigned';
      }
    } else if (deptActuallyChanged) {
      action = 'department_changed';
    } else {
      action = 'manual_assigned';
    }

    // Fetch project_id for the history entry
    const taskProject = await db.prepare(`
      SELECT project_id FROM project_tasks WHERE id = ? AND company_id = ?
    `).bind(task_id, companyId).first<{ project_id: string }>();

    const projectId = taskProject?.project_id ?? '';

    // Execute update and history insert in a batch
    const updateStmt = db.prepare(`
      UPDATE project_tasks
      SET assigned_department_id = ?,
          assigned_department = ?,
          assigned_user_id = ?,
          assignment_source = 'manual',
          assignment_status = ?,
          updated_at = ?
      WHERE id = ? AND company_id = ?
    `).bind(
      finalDepartmentId,
      newDepartmentName,
      finalUserId,
      finalStatus,
      now,
      task_id,
      companyId
    );

    const historyStmt = db.prepare(`
      INSERT INTO activity_assignment_history
        (id, company_id, project_id, task_id, action,
         from_department_id, to_department_id, from_department_name, to_department_name,
         from_user_id, to_user_id, reason, performed_by, performed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
      crypto.randomUUID(),
      companyId,
      projectId,
      task_id,
      action,
      current.assigned_department_id ?? null,
      finalDepartmentId,
      current.assigned_department ?? null,
      newDepartmentName,
      current.assigned_user_id ?? null,
      finalUserId,
      reason ?? null,
      performed_by,
      now
    );

    await db.batch([updateStmt, historyStmt]);

    // Log to audit system
    await logAudit(db, {
      userId: performed_by,
      userEmail: '',
      action: 'rfq.updated',
      entityType: 'project_task_assignment',
      entityId: task_id,
      oldValue: {
        department_id: current.assigned_department_id,
        user_id: current.assigned_user_id,
      },
      newValue: {
        department_id: finalDepartmentId,
        user_id: finalUserId,
      },
    });

    // ── Phase 8.5: Dispatch assignment notification (non-blocking) ─────────
    try {
      // Only notify if user actually changed (not department-only change)
      if (current.assigned_user_id !== finalUserId) {
        // Fetch the assignment history ID we just created
        const historyRow = await db.prepare(
          `SELECT id FROM activity_assignment_history
           WHERE company_id = ? AND project_id = ? AND task_id = ?
           ORDER BY performed_at DESC LIMIT 1`
        ).bind(companyId, projectId, task_id).first<{ id: string }>();

        if (historyRow) {
          // Fetch project details
          const projectRow = await db.prepare(
            `SELECT project_name, project_number FROM projects WHERE id = ? AND company_id = ?`
          ).bind(projectId, companyId).first<{ project_name: string; project_number: string }>();

          if (projectRow) {
            await dispatchAssignmentNotification(db, {
              company_id: companyId,
              project_id: projectId,
              task_id,
              task_name: current.task_name,
              project_name: projectRow.project_name,
              project_number: projectRow.project_number,
              assignment_history_id: historyRow.id,
              old_user_id: current.assigned_user_id,
              new_user_id: finalUserId,
              department_name: newDepartmentName,
              reason: reason ?? null,
              performed_by,
            });
          }
        }
      }
    } catch (notifErr: any) {
      // Communication failure NEVER rolls back ownership
      console.error(`[OwnershipService] Reassign notification failed: ${notifErr.message}`);
    }

    const result: ActivityAssignment = {
      task_id,
      assigned_department_id: finalDepartmentId,
      assigned_department: newDepartmentName,
      assigned_user_id: finalUserId,
      assignment_source: 'manual',
      assignment_status: finalStatus,
    };

    return { success: true, data: result };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error during reassignment';
    return { success: false, error: message };
  }
}

// ─── Assignment History ───────────────────────────────────────────────────────

/**
 * Get assignment history for a specific activity.
 * Returns all assignment changes in reverse chronological order.
 *
 * @param db - D1 database binding
 * @param companyId - Company scope
 * @param taskId - The task to retrieve history for
 * @returns List of assignment history entries
 */
export async function getAssignmentHistory(
  db: D1Database,
  companyId: string,
  taskId: string
): Promise<ServiceResult<AssignmentHistoryEntry[]>> {
  try {
    const result = await db.prepare(`
      SELECT
        id, action,
        from_department_name, to_department_name,
        from_user_name, to_user_name,
        reason, performed_by, performed_at
      FROM activity_assignment_history
      WHERE company_id = ? AND task_id = ?
      ORDER BY performed_at DESC
    `).bind(companyId, taskId).all<AssignmentHistoryEntry>();

    return { success: true, data: result.results ?? [] };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error fetching assignment history';
    return { success: false, error: message };
  }
}

// ─── Unassigned Activities ────────────────────────────────────────────────────

/**
 * Get all unassigned activities for a project.
 * Useful for project managers to identify tasks needing manual assignment.
 *
 * @param db - D1 database binding
 * @param companyId - Company scope
 * @param projectId - The project to check
 * @returns List of unassigned activities with their expected department info
 */
export async function getUnassignedActivities(
  db: D1Database,
  companyId: string,
  projectId: string
): Promise<ServiceResult<UnassignedActivity[]>> {
  try {
    const result = await db.prepare(`
      SELECT
        pt.id AS task_id,
        pt.task_name,
        pt.task_code,
        d.department_name AS source_department_name,
        ptm.responsible_department_id AS source_department_id
      FROM project_tasks pt
      LEFT JOIN project_template_milestones ptm ON pt.source_milestone_id = ptm.id
      LEFT JOIN departments d ON ptm.responsible_department_id = d.id
      WHERE pt.company_id = ?
        AND pt.project_id = ?
        AND (pt.assignment_status = 'unassigned' OR pt.assignment_status IS NULL)
      ORDER BY pt.sort_order ASC
    `).bind(companyId, projectId).all<UnassignedActivity>();

    return { success: true, data: result.results ?? [] };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error fetching unassigned activities';
    return { success: false, error: message };
  }
}

// ─── Assignment Summary ───────────────────────────────────────────────────────

/**
 * Get assignment summary for a project.
 * Used by dashboard: counts by department, assigned vs unassigned.
 *
 * @param db - D1 database binding
 * @param companyId - Company scope
 * @param projectId - The project to summarize
 * @returns Aggregate counts and per-department breakdown
 */
export async function getAssignmentSummary(
  db: D1Database,
  companyId: string,
  projectId: string
): Promise<ServiceResult<AssignmentSummary>> {
  try {
    // Get overall counts
    const totalsResult = await db.prepare(`
      SELECT
        COUNT(*) AS total_tasks,
        SUM(CASE WHEN assignment_status = 'assigned' THEN 1 ELSE 0 END) AS assigned,
        SUM(CASE WHEN assignment_status = 'unassigned' OR assignment_status IS NULL THEN 1 ELSE 0 END) AS unassigned,
        SUM(CASE WHEN assignment_status = 'reassigned' THEN 1 ELSE 0 END) AS reassigned
      FROM project_tasks
      WHERE company_id = ? AND project_id = ?
    `).bind(companyId, projectId).first<{
      total_tasks: number;
      assigned: number;
      unassigned: number;
      reassigned: number;
    }>();

    if (!totalsResult) {
      return {
        success: true,
        data: { total_tasks: 0, assigned: 0, unassigned: 0, reassigned: 0, by_department: [] },
      };
    }

    // Get per-department breakdown
    const deptResult = await db.prepare(`
      SELECT
        COALESCE(pt.assigned_department_id, 'unassigned') AS department_id,
        COALESCE(pt.assigned_department, 'Unassigned') AS department_name,
        COUNT(*) AS total,
        SUM(CASE WHEN pt.assignment_status = 'assigned' OR pt.assignment_status = 'reassigned' THEN 1 ELSE 0 END) AS assigned,
        SUM(CASE WHEN pt.assignment_status = 'unassigned' OR pt.assignment_status IS NULL THEN 1 ELSE 0 END) AS unassigned
      FROM project_tasks pt
      WHERE pt.company_id = ? AND pt.project_id = ?
      GROUP BY pt.assigned_department_id, pt.assigned_department
      ORDER BY department_name ASC
    `).bind(companyId, projectId).all<DepartmentAssignmentCount>();

    const summary: AssignmentSummary = {
      total_tasks: totalsResult.total_tasks ?? 0,
      assigned: totalsResult.assigned ?? 0,
      unassigned: totalsResult.unassigned ?? 0,
      reassigned: totalsResult.reassigned ?? 0,
      by_department: deptResult.results ?? [],
    };

    return { success: true, data: summary };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error fetching assignment summary';
    return { success: false, error: message };
  }
}
