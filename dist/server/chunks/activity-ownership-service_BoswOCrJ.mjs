globalThis.process ??= {};
globalThis.process.env ??= {};
import { r as logAudit } from "./audit_BpYC0cKo.mjs";
import { n as createBulkAssignmentNotifications, r as dispatchAssignmentNotification } from "./activity-assignment-notification-service_CBI6Bc5Y.mjs";
//#region src/lib/project-instance/activity-ownership-service.ts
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
async function validatePreExecutionOwnership(db, companyId, projectId, templateId) {
	const milestones = (await db.prepare(`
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
  `).bind(templateId).all()).results ?? [];
	const totalMilestones = milestones.length;
	if (totalMilestones === 0) return {
		valid: true,
		total_milestones: 0,
		milestones_with_department: 0,
		milestones_with_mapping: 0,
		milestones_with_owner: 0,
		issues: []
	};
	const mappingsResult = await db.prepare(`
    SELECT department_id, primary_owner_id
    FROM project_team_mappings
    WHERE company_id = ? AND project_id = ?
  `).bind(companyId, projectId).all();
	const teamMappings = /* @__PURE__ */ new Map();
	for (const mapping of mappingsResult.results ?? []) teamMappings.set(mapping.department_id, mapping.primary_owner_id);
	const issues = [];
	let milestonesWithDepartment = 0;
	let milestonesWithMapping = 0;
	let milestonesWithOwner = 0;
	for (const milestone of milestones) {
		if (!milestone.responsible_department_id) {
			issues.push({
				milestone_id: milestone.id,
				milestone_name: milestone.milestone_name,
				responsible_department_id: null,
				responsible_department_name: null,
				team_mapping_found: false,
				primary_owner_found: false,
				issue: "missing_department"
			});
			continue;
		}
		milestonesWithDepartment++;
		if (!teamMappings.has(milestone.responsible_department_id)) {
			issues.push({
				milestone_id: milestone.id,
				milestone_name: milestone.milestone_name,
				responsible_department_id: milestone.responsible_department_id,
				responsible_department_name: milestone.department_name,
				team_mapping_found: false,
				primary_owner_found: false,
				issue: "missing_team_mapping"
			});
			continue;
		}
		milestonesWithMapping++;
		if (!teamMappings.get(milestone.responsible_department_id)) {
			issues.push({
				milestone_id: milestone.id,
				milestone_name: milestone.milestone_name,
				responsible_department_id: milestone.responsible_department_id,
				responsible_department_name: milestone.department_name,
				team_mapping_found: true,
				primary_owner_found: false,
				issue: "missing_primary_owner"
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
		issues
	};
}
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
async function repairProjectOwnership(db, companyId, projectId, performedBy) {
	try {
		const tasks = (await db.prepare(`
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
    `).bind(companyId, projectId).all()).results ?? [];
		const mappingsResult = await db.prepare(`
      SELECT department_id, primary_owner_id, backup_owner_id
      FROM project_team_mappings
      WHERE company_id = ? AND project_id = ?
    `).bind(companyId, projectId).all();
		const teamMappings = /* @__PURE__ */ new Map();
		for (const mapping of mappingsResult.results ?? []) teamMappings.set(mapping.department_id, mapping);
		let repaired = 0;
		let alreadyAssigned = 0;
		let stillUnassigned = 0;
		let skippedManual = 0;
		const details = [];
		const now = (/* @__PURE__ */ new Date()).toISOString();
		const updateStatements = [];
		const historyStatements = [];
		for (const task of tasks) {
			if (task.assignment_source === "manual") {
				skippedManual++;
				details.push({
					task_id: task.id,
					task_name: task.task_name,
					department_name: task.department_name,
					assigned_user_id: task.assigned_user_id,
					status: "skipped",
					reason: "Manually reassigned — not overwritten"
				});
				continue;
			}
			if (task.assigned_user_id && (task.assignment_status === "assigned" || task.assignment_status === "reassigned")) {
				alreadyAssigned++;
				details.push({
					task_id: task.id,
					task_name: task.task_name,
					department_name: task.department_name,
					assigned_user_id: task.assigned_user_id,
					status: "assigned",
					reason: "Already assigned"
				});
				continue;
			}
			if (!task.source_milestone_id || !task.responsible_department_id) {
				stillUnassigned++;
				details.push({
					task_id: task.id,
					task_name: task.task_name,
					department_name: task.department_name,
					assigned_user_id: null,
					status: "unassigned",
					reason: "No linked template milestone or responsible department"
				});
				continue;
			}
			const mapping = teamMappings.get(task.responsible_department_id);
			const assignedUserId = mapping?.primary_owner_id ?? null;
			if (mapping && assignedUserId) {
				repaired++;
				updateStatements.push(db.prepare(`
            UPDATE project_tasks
            SET assigned_department_id = ?,
                assigned_department = ?,
                assigned_user_id = ?,
                assignment_source = 'auto',
                assignment_status = 'assigned',
                updated_at = ?
            WHERE id = ? AND company_id = ?
          `).bind(task.responsible_department_id, task.department_name, assignedUserId, now, task.id, companyId));
				historyStatements.push(db.prepare(`
            INSERT INTO activity_assignment_history
              (id, company_id, project_id, task_id, action, to_department_id, to_department_name, to_user_id, reason, performed_by, performed_at)
            VALUES (?, ?, ?, ?, 'auto_assigned', ?, ?, ?, 'Ownership repair — auto-assigned from team mapping', ?, ?)
          `).bind(crypto.randomUUID(), companyId, projectId, task.id, task.responsible_department_id, task.department_name, assignedUserId, performedBy, now));
				details.push({
					task_id: task.id,
					task_name: task.task_name,
					department_name: task.department_name,
					assigned_user_id: assignedUserId,
					status: "assigned",
					reason: "Repaired from team mapping"
				});
			} else {
				stillUnassigned++;
				details.push({
					task_id: task.id,
					task_name: task.task_name,
					department_name: task.department_name,
					assigned_user_id: null,
					status: "unassigned",
					reason: mapping ? "No primary owner in team mapping" : "No team mapping for department"
				});
			}
		}
		if (updateStatements.length > 0 || historyStatements.length > 0) await db.batch([...updateStatements, ...historyStatements]);
		try {
			const notificationEntries = [];
			for (const detail of details) if (detail.status === "assigned" && detail.assigned_user_id && detail.reason === "Repaired from team mapping") {
				const historyRow = await db.prepare(`SELECT id FROM activity_assignment_history
             WHERE company_id = ? AND project_id = ? AND task_id = ? AND action = 'auto_assigned'
             ORDER BY performed_at DESC LIMIT 1`).bind(companyId, projectId, detail.task_id).first();
				if (historyRow) notificationEntries.push({
					task_id: detail.task_id,
					task_name: detail.task_name,
					assignment_history_id: historyRow.id,
					assigned_user_id: detail.assigned_user_id,
					department_name: detail.department_name
				});
			}
			if (notificationEntries.length > 0) {
				const projectRow = await db.prepare(`SELECT project_name, project_number FROM projects WHERE id = ? AND company_id = ?`).bind(projectId, companyId).first();
				if (projectRow) await createBulkAssignmentNotifications(db, {
					company_id: companyId,
					project_id: projectId,
					project_name: projectRow.project_name,
					project_number: projectRow.project_number,
					performed_by: performedBy,
					entries: notificationEntries
				});
			}
		} catch (notifErr) {
			console.error(`[OwnershipService] Repair notification failed: ${notifErr.message}`);
		}
		return {
			success: true,
			data: {
				repaired,
				already_assigned: alreadyAssigned,
				still_unassigned: stillUnassigned,
				skipped_manual: skippedManual,
				details
			}
		};
	} catch (error) {
		return {
			success: false,
			error: error instanceof Error ? error.message : "Unknown error during repair"
		};
	}
}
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
async function autoAssignActivities(db, companyId, projectId, performedBy) {
	const details = [];
	let assigned = 0;
	let unassigned = 0;
	let skipped = 0;
	try {
		const tasks = (await db.prepare(`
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
    `).bind(companyId, projectId).all()).results ?? [];
		if (tasks.length === 0) return {
			success: true,
			assigned: 0,
			unassigned: 0,
			skipped: 0,
			details: []
		};
		const mappingsResult = await db.prepare(`
      SELECT department_id, primary_owner_id, backup_owner_id
      FROM project_team_mappings
      WHERE company_id = ? AND project_id = ?
    `).bind(companyId, projectId).all();
		const teamMappings = /* @__PURE__ */ new Map();
		for (const mapping of mappingsResult.results ?? []) teamMappings.set(mapping.department_id, mapping);
		const now = (/* @__PURE__ */ new Date()).toISOString();
		const historyStatements = [];
		const updateStatements = [];
		for (const task of tasks) {
			if (!task.source_milestone_id || !task.responsible_department_id) {
				skipped++;
				details.push({
					task_id: task.id,
					task_name: task.task_name,
					department_name: task.department_name,
					assigned_user_id: null,
					status: "skipped",
					reason: "No linked template milestone or responsible department"
				});
				continue;
			}
			if (task.auto_assign === 0) {
				skipped++;
				details.push({
					task_id: task.id,
					task_name: task.task_name,
					department_name: task.department_name,
					assigned_user_id: null,
					status: "skipped",
					reason: "Auto-assign disabled on template milestone"
				});
				continue;
			}
			const mapping = teamMappings.get(task.responsible_department_id);
			const assignedUserId = mapping?.primary_owner_id ?? null;
			const departmentName = task.department_name;
			if (mapping && assignedUserId) {
				assigned++;
				updateStatements.push(db.prepare(`
            UPDATE project_tasks
            SET assigned_department_id = ?,
                assigned_department = ?,
                assigned_user_id = ?,
                assignment_source = 'auto',
                assignment_status = 'assigned',
                updated_at = ?
            WHERE id = ? AND company_id = ?
          `).bind(task.responsible_department_id, departmentName, assignedUserId, now, task.id, companyId));
				historyStatements.push(db.prepare(`
            INSERT INTO activity_assignment_history
              (id, company_id, project_id, task_id, action, to_department_id, to_department_name, to_user_id, performed_by, performed_at)
            VALUES (?, ?, ?, ?, 'auto_assigned', ?, ?, ?, ?, ?)
          `).bind(crypto.randomUUID(), companyId, projectId, task.id, task.responsible_department_id, departmentName, assignedUserId, performedBy, now));
				details.push({
					task_id: task.id,
					task_name: task.task_name,
					department_name: departmentName,
					assigned_user_id: assignedUserId,
					status: "assigned"
				});
			} else {
				unassigned++;
				updateStatements.push(db.prepare(`
            UPDATE project_tasks
            SET assigned_department_id = ?,
                assigned_department = ?,
                assigned_user_id = NULL,
                assignment_source = 'auto',
                assignment_status = 'unassigned',
                updated_at = ?
            WHERE id = ? AND company_id = ?
          `).bind(task.responsible_department_id, departmentName, now, task.id, companyId));
				historyStatements.push(db.prepare(`
            INSERT INTO activity_assignment_history
              (id, company_id, project_id, task_id, action, to_department_id, to_department_name, reason, performed_by, performed_at)
            VALUES (?, ?, ?, ?, 'unassigned', ?, ?, ?, ?, ?)
          `).bind(crypto.randomUUID(), companyId, projectId, task.id, task.responsible_department_id, departmentName, mapping ? "No primary owner in team mapping" : "No team mapping for department", performedBy, now));
				details.push({
					task_id: task.id,
					task_name: task.task_name,
					department_name: departmentName,
					assigned_user_id: null,
					status: "unassigned",
					reason: mapping ? "No primary owner in team mapping" : "No team mapping for department"
				});
			}
		}
		if (updateStatements.length > 0 || historyStatements.length > 0) await db.batch([...updateStatements, ...historyStatements]);
		await logAudit(db, {
			userId: performedBy,
			userEmail: "",
			action: "rfq.updated",
			entityType: "project_assignment",
			entityId: projectId,
			newValue: {
				assigned,
				unassigned,
				skipped
			}
		});
		try {
			const notificationEntries = [];
			for (const detail of details) if (detail.status === "assigned" && detail.assigned_user_id) {
				const historyRow = await db.prepare(`SELECT id FROM activity_assignment_history
             WHERE company_id = ? AND project_id = ? AND task_id = ? AND action = 'auto_assigned'
             ORDER BY performed_at DESC LIMIT 1`).bind(companyId, projectId, detail.task_id).first();
				if (historyRow) notificationEntries.push({
					task_id: detail.task_id,
					task_name: detail.task_name,
					assignment_history_id: historyRow.id,
					assigned_user_id: detail.assigned_user_id,
					department_name: detail.department_name
				});
			}
			if (notificationEntries.length > 0) {
				const projectRow = await db.prepare(`SELECT project_name, project_number FROM projects WHERE id = ? AND company_id = ?`).bind(projectId, companyId).first();
				if (projectRow) await createBulkAssignmentNotifications(db, {
					company_id: companyId,
					project_id: projectId,
					project_name: projectRow.project_name,
					project_number: projectRow.project_number,
					performed_by: performedBy,
					entries: notificationEntries
				});
			}
		} catch (notifErr) {
			console.error(`[OwnershipService] Auto-assign notification failed: ${notifErr.message}`);
		}
		return {
			success: true,
			assigned,
			unassigned,
			skipped,
			details
		};
	} catch (error) {
		error instanceof Error && error.message;
		return {
			success: false,
			assigned,
			unassigned,
			skipped,
			details
		};
	}
}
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
async function reassignActivity(db, companyId, input) {
	const { task_id, new_department_id, new_user_id, reason, performed_by } = input;
	try {
		const current = await db.prepare(`
      SELECT id, task_name, assigned_department_id, assigned_department, assigned_user_id, assignment_status
      FROM project_tasks
      WHERE id = ? AND company_id = ?
    `).bind(task_id, companyId).first();
		if (!current) return {
			success: false,
			error: "Activity not found or access denied"
		};
		let newDepartmentName = current.assigned_department;
		if (new_department_id !== void 0) if (new_department_id) {
			const dept = await db.prepare(`
          SELECT department_name FROM departments WHERE id = ? AND company_id = ?
        `).bind(new_department_id, companyId).first();
			if (!dept) return {
				success: false,
				error: "Target department not found"
			};
			newDepartmentName = dept.department_name;
		} else newDepartmentName = null;
		const finalDepartmentId = new_department_id !== void 0 ? new_department_id ?? null : current.assigned_department_id;
		const finalUserId = new_user_id !== void 0 ? new_user_id ?? null : current.assigned_user_id;
		const finalStatus = finalUserId ? current.assigned_user_id && current.assigned_user_id !== finalUserId ? "reassigned" : "assigned" : "unassigned";
		const now = (/* @__PURE__ */ new Date()).toISOString();
		let action;
		const userActuallyChanged = finalUserId !== current.assigned_user_id;
		const deptActuallyChanged = new_department_id !== void 0 && (new_department_id ?? null) !== current.assigned_department_id;
		if (userActuallyChanged) if (!current.assigned_user_id && finalUserId) action = "manual_assigned";
		else if (current.assigned_user_id && !finalUserId) action = "unassigned";
		else action = "reassigned";
		else if (deptActuallyChanged) action = "department_changed";
		else action = "manual_assigned";
		const projectId = (await db.prepare(`
      SELECT project_id FROM project_tasks WHERE id = ? AND company_id = ?
    `).bind(task_id, companyId).first())?.project_id ?? "";
		const updateStmt = db.prepare(`
      UPDATE project_tasks
      SET assigned_department_id = ?,
          assigned_department = ?,
          assigned_user_id = ?,
          assignment_source = 'manual',
          assignment_status = ?,
          updated_at = ?
      WHERE id = ? AND company_id = ?
    `).bind(finalDepartmentId, newDepartmentName, finalUserId, finalStatus, now, task_id, companyId);
		const historyStmt = db.prepare(`
      INSERT INTO activity_assignment_history
        (id, company_id, project_id, task_id, action,
         from_department_id, to_department_id, from_department_name, to_department_name,
         from_user_id, to_user_id, reason, performed_by, performed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(crypto.randomUUID(), companyId, projectId, task_id, action, current.assigned_department_id ?? null, finalDepartmentId, current.assigned_department ?? null, newDepartmentName, current.assigned_user_id ?? null, finalUserId, reason ?? null, performed_by, now);
		await db.batch([updateStmt, historyStmt]);
		await logAudit(db, {
			userId: performed_by,
			userEmail: "",
			action: "rfq.updated",
			entityType: "project_task_assignment",
			entityId: task_id,
			oldValue: {
				department_id: current.assigned_department_id,
				user_id: current.assigned_user_id
			},
			newValue: {
				department_id: finalDepartmentId,
				user_id: finalUserId
			}
		});
		try {
			if (current.assigned_user_id !== finalUserId) {
				const historyRow = await db.prepare(`SELECT id FROM activity_assignment_history
           WHERE company_id = ? AND project_id = ? AND task_id = ?
           ORDER BY performed_at DESC LIMIT 1`).bind(companyId, projectId, task_id).first();
				if (historyRow) {
					const projectRow = await db.prepare(`SELECT project_name, project_number FROM projects WHERE id = ? AND company_id = ?`).bind(projectId, companyId).first();
					if (projectRow) await dispatchAssignmentNotification(db, {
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
						performed_by
					});
				}
			}
		} catch (notifErr) {
			console.error(`[OwnershipService] Reassign notification failed: ${notifErr.message}`);
		}
		return {
			success: true,
			data: {
				task_id,
				assigned_department_id: finalDepartmentId,
				assigned_department: newDepartmentName,
				assigned_user_id: finalUserId,
				assignment_source: "manual",
				assignment_status: finalStatus
			}
		};
	} catch (error) {
		return {
			success: false,
			error: error instanceof Error ? error.message : "Unknown error during reassignment"
		};
	}
}
/**
* Get assignment history for a specific activity.
* Returns all assignment changes in reverse chronological order.
*
* @param db - D1 database binding
* @param companyId - Company scope
* @param taskId - The task to retrieve history for
* @returns List of assignment history entries
*/
async function getAssignmentHistory(db, companyId, taskId) {
	try {
		return {
			success: true,
			data: (await db.prepare(`
      SELECT
        id, action,
        from_department_name, to_department_name,
        from_user_name, to_user_name,
        reason, performed_by, performed_at
      FROM activity_assignment_history
      WHERE company_id = ? AND task_id = ?
      ORDER BY performed_at DESC
    `).bind(companyId, taskId).all()).results ?? []
		};
	} catch (error) {
		return {
			success: false,
			error: error instanceof Error ? error.message : "Unknown error fetching assignment history"
		};
	}
}
/**
* Get all unassigned activities for a project.
* Useful for project managers to identify tasks needing manual assignment.
*
* @param db - D1 database binding
* @param companyId - Company scope
* @param projectId - The project to check
* @returns List of unassigned activities with their expected department info
*/
async function getUnassignedActivities(db, companyId, projectId) {
	try {
		return {
			success: true,
			data: (await db.prepare(`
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
    `).bind(companyId, projectId).all()).results ?? []
		};
	} catch (error) {
		return {
			success: false,
			error: error instanceof Error ? error.message : "Unknown error fetching unassigned activities"
		};
	}
}
/**
* Get assignment summary for a project.
* Used by dashboard: counts by department, assigned vs unassigned.
*
* @param db - D1 database binding
* @param companyId - Company scope
* @param projectId - The project to summarize
* @returns Aggregate counts and per-department breakdown
*/
async function getAssignmentSummary(db, companyId, projectId) {
	try {
		const totalsResult = await db.prepare(`
      SELECT
        COUNT(*) AS total_tasks,
        SUM(CASE WHEN assignment_status = 'assigned' THEN 1 ELSE 0 END) AS assigned,
        SUM(CASE WHEN assignment_status = 'unassigned' OR assignment_status IS NULL THEN 1 ELSE 0 END) AS unassigned,
        SUM(CASE WHEN assignment_status = 'reassigned' THEN 1 ELSE 0 END) AS reassigned
      FROM project_tasks
      WHERE company_id = ? AND project_id = ?
    `).bind(companyId, projectId).first();
		if (!totalsResult) return {
			success: true,
			data: {
				total_tasks: 0,
				assigned: 0,
				unassigned: 0,
				reassigned: 0,
				by_department: []
			}
		};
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
    `).bind(companyId, projectId).all();
		return {
			success: true,
			data: {
				total_tasks: totalsResult.total_tasks ?? 0,
				assigned: totalsResult.assigned ?? 0,
				unassigned: totalsResult.unassigned ?? 0,
				reassigned: totalsResult.reassigned ?? 0,
				by_department: deptResult.results ?? []
			}
		};
	} catch (error) {
		return {
			success: false,
			error: error instanceof Error ? error.message : "Unknown error fetching assignment summary"
		};
	}
}
//#endregion
export { reassignActivity as a, getUnassignedActivities as i, getAssignmentHistory as n, repairProjectOwnership as o, getAssignmentSummary as r, validatePreExecutionOwnership as s, autoAssignActivities as t };
