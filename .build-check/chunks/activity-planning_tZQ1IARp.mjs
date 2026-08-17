globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { n as countWorkingDays, t as addWorkingDays } from "./calendar-calculation-engine_C1Qa-qCq.mjs";
import { i as recalculateProjectSchedule } from "./project-scheduling-service_DLv-qRl5.mjs";
import { s as recordTimelineEvent } from "./project-timeline-service_CdJDxVMQ.mjs";
import { env } from "cloudflare:workers";
//#region src/lib/project-instance/activity-planning-service.ts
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
async function editActivitySchedule(db, companyId, projectId, userId, input) {
	const { task_id, planned_start, planned_finish, estimated_duration_days } = input;
	const task = await db.prepare(`SELECT id, task_name, planned_start, planned_finish, estimated_duration_days,
            actual_start, actual_finish, status, project_id
     FROM project_tasks WHERE id = ? AND project_id = ? AND company_id = ?`).bind(task_id, projectId, companyId).first();
	if (!task) return {
		success: false,
		error: "Activity not found."
	};
	const project = await db.prepare(`SELECT calendar_id FROM projects WHERE id = ? AND company_id = ?`).bind(projectId, companyId).first();
	if (!project?.calendar_id) return {
		success: false,
		error: "Project has no calendar assigned."
	};
	const calendarId = project.calendar_id;
	function normDate(val) {
		if (val === void 0 || val === null) return val;
		const trimmed = val.trim();
		if (!trimmed) return null;
		if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
		const ddmm = trimmed.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})$/);
		if (ddmm) return `${ddmm[3]}-${ddmm[2].padStart(2, "0")}-${ddmm[1].padStart(2, "0")}`;
		const d = new Date(trimmed);
		if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
		return trimmed;
	}
	const normalizedStart = normDate(planned_start);
	const normalizedFinish = normDate(planned_finish);
	const hasStart = normalizedStart !== void 0 && normalizedStart !== null;
	const hasFinish = normalizedFinish !== void 0 && normalizedFinish !== null;
	const hasDuration = estimated_duration_days !== void 0 && estimated_duration_days !== null;
	let caseApplied;
	let newStart = task.planned_start;
	let newFinish = task.planned_finish;
	let newDuration = task.estimated_duration_days;
	if (hasStart && hasDuration && !hasFinish) {
		caseApplied = "start_and_duration";
		newStart = normalizedStart;
		newDuration = estimated_duration_days;
		if (newDuration < 0) return {
			success: false,
			error: "Duration cannot be negative."
		};
		if (newDuration === 0) newFinish = newStart;
		else {
			const calcResult = await addWorkingDays(db, calendarId, newStart, newDuration);
			if (!calcResult.success || !calcResult.data) return {
				success: false,
				error: calcResult.error || "Failed to calculate finish date."
			};
			newFinish = calcResult.data.end_date;
		}
	} else if (hasStart && hasFinish && !hasDuration) {
		caseApplied = "start_and_finish";
		newStart = normalizedStart;
		newFinish = normalizedFinish;
		if (newFinish < newStart) return {
			success: false,
			error: "Planned finish cannot be before planned start."
		};
		const countResult = await countWorkingDays(db, calendarId, newStart, newFinish);
		if (!countResult.success || countResult.data === void 0) return {
			success: false,
			error: countResult.error || "Failed to count working days."
		};
		newDuration = countResult.data.working_days;
	} else if (hasDuration && !hasStart && !hasFinish) {
		caseApplied = "duration_only";
		newDuration = estimated_duration_days;
		if (newDuration < 0) return {
			success: false,
			error: "Duration cannot be negative."
		};
		if (newStart) if (newDuration === 0) newFinish = newStart;
		else {
			const calcResult = await addWorkingDays(db, calendarId, newStart, newDuration);
			if (!calcResult.success || !calcResult.data) return {
				success: false,
				error: calcResult.error || "Failed to calculate finish date."
			};
			newFinish = calcResult.data.end_date;
		}
	} else if (hasFinish && !hasStart && !hasDuration) {
		caseApplied = "finish_only";
		newFinish = normalizedFinish;
		if (newStart) {
			if (newFinish < newStart) return {
				success: false,
				error: "Planned finish cannot be before planned start."
			};
			const countResult = await countWorkingDays(db, calendarId, newStart, newFinish);
			if (!countResult.success || countResult.data === void 0) return {
				success: false,
				error: countResult.error || "Failed to count working days."
			};
			newDuration = countResult.data.working_days;
		}
	} else if (hasFinish && hasDuration && !hasStart) {
		caseApplied = "finish_and_duration";
		newFinish = normalizedFinish;
		newDuration = estimated_duration_days;
		if (newDuration < 0) return {
			success: false,
			error: "Duration cannot be negative."
		};
		if (newStart && newFinish < newStart) return {
			success: false,
			error: "Planned finish cannot be before planned start."
		};
	} else if (hasStart && !hasFinish && !hasDuration) {
		caseApplied = "start_only";
		newStart = normalizedStart;
		if (newDuration > 0) {
			const calcResult = await addWorkingDays(db, calendarId, newStart, newDuration);
			if (!calcResult.success || !calcResult.data) return {
				success: false,
				error: calcResult.error || "Failed to calculate finish date."
			};
			newFinish = calcResult.data.end_date;
		} else newFinish = newStart;
	} else if (hasStart && hasDuration && hasFinish) return {
		success: false,
		error: "Cannot specify all three: start, finish, and duration. Provide at most two."
	};
	else return {
		success: false,
		error: "Must provide at least one schedule field to edit (start, finish, or duration)."
	};
	const nowStr = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	await db.prepare(`UPDATE project_tasks SET
       planned_start = ?,
       planned_finish = ?,
       estimated_duration_days = ?,
       updated_by = ?,
       updated_at = ?
     WHERE id = ? AND project_id = ? AND company_id = ?`).bind(newStart, newFinish, newDuration, userId, nowStr, task_id, projectId, companyId).run();
	await recordTimelineEvent(db, companyId, {
		project_id: projectId,
		task_id,
		event_type: "task_dates_recorded",
		event_title: `Schedule edited: ${task.task_name}`,
		event_description: `Case: ${caseApplied}. Duration: ${task.estimated_duration_days}→${newDuration}d, Start: ${task.planned_start || "N/A"}→${newStart || "N/A"}, Finish: ${task.planned_finish || "N/A"}→${newFinish || "N/A"}`,
		performed_by: userId
	});
	let tasksAffected = 0;
	let propagationTriggered = false;
	const recalcResult = await recalculateProjectSchedule(db, companyId, projectId, userId, { exclude_task_ids: [task_id] });
	if (recalcResult.success && recalcResult.data) {
		propagationTriggered = true;
		tasksAffected = recalcResult.data.tasks_updated;
	}
	return {
		success: true,
		data: {
			task_id,
			planned_start: newStart,
			planned_finish: newFinish,
			estimated_duration_days: newDuration,
			case_applied: caseApplied,
			propagation_triggered: propagationTriggered,
			tasks_affected: tasksAffected
		}
	};
}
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
async function createManualActivity(db, companyId, projectId, userId, input) {
	const { task_name, parent_task_id, predecessor_task_id, dependency_type } = input;
	const project = await db.prepare(`SELECT id, status, calendar_id FROM projects WHERE id = ? AND company_id = ?`).bind(projectId, companyId).first();
	if (!project) return {
		success: false,
		error: "Project not found."
	};
	if (project.status === "completed" || project.status === "cancelled" || project.status === "archived") return {
		success: false,
		error: `Cannot add activities to a ${project.status} project.`
	};
	if (!task_name || task_name.trim().length === 0) return {
		success: false,
		error: "Activity name is required."
	};
	if (parent_task_id) {
		const parent = await db.prepare(`SELECT id, project_id FROM project_tasks WHERE id = ? AND company_id = ?`).bind(parent_task_id, companyId).first();
		if (!parent) return {
			success: false,
			error: "Parent activity not found."
		};
		if (parent.project_id !== projectId) return {
			success: false,
			error: "Parent activity must belong to the same project."
		};
	}
	if (predecessor_task_id) {
		const predecessor = await db.prepare(`SELECT id, project_id FROM project_tasks WHERE id = ? AND company_id = ?`).bind(predecessor_task_id, companyId).first();
		if (!predecessor) return {
			success: false,
			error: "Predecessor activity not found."
		};
		if (predecessor.project_id !== projectId) return {
			success: false,
			error: "Predecessor must belong to the same project."
		};
	}
	const taskCode = input.task_code || await generateTaskCode(db, companyId, projectId);
	const newSortOrder = ((await db.prepare(parent_task_id ? `SELECT MAX(sort_order) as max_sort FROM project_tasks WHERE project_id = ? AND company_id = ? AND parent_task_id = ?` : `SELECT MAX(sort_order) as max_sort FROM project_tasks WHERE project_id = ? AND company_id = ? AND parent_task_id IS NULL`).bind(...parent_task_id ? [
		projectId,
		companyId,
		parent_task_id
	] : [projectId, companyId]).first())?.max_sort || 0) + 10;
	const newSequenceNo = ((await db.prepare(`SELECT MAX(sequence_no) as max_seq FROM project_tasks WHERE project_id = ? AND company_id = ?`).bind(projectId, companyId).first())?.max_seq || 0) + 1;
	const taskId = generateId();
	const nowStr = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	const duration = input.estimated_duration_days || 0;
	let resolvedUserId = input.assigned_user_id || null;
	let resolvedAssignmentSource = null;
	let resolvedAssignmentStatus = null;
	let resolvedDeptName = input.assigned_department || null;
	if (input.assigned_department_id) {
		const teamMapping = await db.prepare(`SELECT ptm.primary_owner_id, d.department_name
       FROM project_team_mappings ptm
       JOIN departments d ON ptm.department_id = d.id
       WHERE ptm.project_id = ? AND ptm.company_id = ? AND ptm.department_id = ?`).bind(projectId, companyId, input.assigned_department_id).first();
		if (teamMapping) {
			resolvedDeptName = teamMapping.department_name;
			if (!resolvedUserId && teamMapping.primary_owner_id) {
				resolvedUserId = teamMapping.primary_owner_id;
				resolvedAssignmentSource = "auto";
				resolvedAssignmentStatus = "assigned";
			} else if (resolvedUserId) {
				resolvedAssignmentSource = "manual";
				resolvedAssignmentStatus = "assigned";
			} else {
				resolvedAssignmentSource = null;
				resolvedAssignmentStatus = "unassigned";
			}
		} else resolvedAssignmentStatus = "unassigned";
	} else if (resolvedUserId) {
		resolvedAssignmentSource = "manual";
		resolvedAssignmentStatus = "assigned";
	}
	await db.prepare(`INSERT INTO project_tasks (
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
     )`).bind(taskId, companyId, projectId, taskCode, task_name.trim(), input.description || null, newSequenceNo, newSortOrder, input.category || null, input.is_required !== false ? 1 : 0, input.is_milestone ? 1 : 0, duration, input.planned_start || null, input.planned_finish || null, resolvedDeptName, input.assigned_department_id || null, resolvedUserId, resolvedAssignmentSource, resolvedAssignmentStatus, input.priority || "medium", parent_task_id || null, userId, userId, nowStr, nowStr).run();
	if (resolvedUserId && resolvedAssignmentStatus === "assigned") {
		const historyId = generateId();
		await db.prepare(`INSERT INTO activity_assignment_history (
         id, company_id, project_id, task_id, action,
         to_department_id, to_department_name, to_user_id,
         performed_by, performed_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(historyId, companyId, projectId, taskId, resolvedAssignmentSource === "auto" ? "auto_assigned" : "manual_assigned", input.assigned_department_id || null, resolvedDeptName, resolvedUserId, userId, nowStr).run();
	}
	let dependencyCreated = false;
	if (predecessor_task_id) {
		const depId = generateId();
		const depType = dependency_type || "FS";
		await db.prepare(`INSERT INTO project_task_dependencies (
         id, company_id, project_id, predecessor_task_id, successor_task_id,
         dependency_type, lag_days, is_active, created_by, updated_by, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, 0, 1, ?, ?, ?, ?)`).bind(depId, companyId, projectId, predecessor_task_id, taskId, depType, userId, userId, nowStr, nowStr).run();
		dependencyCreated = true;
	}
	await db.prepare(`UPDATE projects SET total_tasks = total_tasks + 1, updated_by = ?, updated_at = ?
     WHERE id = ? AND company_id = ?`).bind(userId, nowStr, projectId, companyId).run();
	await recordTimelineEvent(db, companyId, {
		project_id: projectId,
		task_id: taskId,
		event_type: "task_status_changed",
		event_title: `Activity created: ${task_name.trim()}`,
		event_description: `Manual activity added. Source: manual. Parent: ${parent_task_id || "root"}`,
		performed_by: userId
	});
	let scheduleRecalculated = false;
	if (input.planned_start || dependencyCreated) scheduleRecalculated = (await recalculateProjectSchedule(db, companyId, projectId, userId)).success === true;
	return {
		success: true,
		data: {
			task: {
				id: taskId,
				task_code: taskCode,
				task_name: task_name.trim(),
				parent_task_id: parent_task_id || null,
				activity_source: "manual",
				sort_order: newSortOrder,
				planned_start: input.planned_start || null,
				planned_finish: input.planned_finish || null,
				estimated_duration_days: duration
			},
			dependency_created: dependencyCreated,
			schedule_recalculated: scheduleRecalculated
		}
	};
}
/**
* Get activities for a project organized as a hierarchy (tree structure).
* Root activities (parent_task_id IS NULL) are top-level.
* Child activities are nested under their parents.
* Sorted by sort_order within each level.
*/
async function getActivityHierarchy(db, companyId, projectId) {
	const rows = await db.prepare(`SELECT id, task_name, task_code, parent_task_id, sort_order, status,
            progress_percentage, estimated_duration_days, planned_start, planned_finish,
            actual_start, actual_finish, assigned_department, assigned_user_id,
            priority, is_critical, activity_source, is_milestone
     FROM project_tasks
     WHERE project_id = ? AND company_id = ?
     ORDER BY sort_order ASC`).bind(projectId, companyId).all();
	if (!rows.results) return {
		success: true,
		data: []
	};
	const taskMap = /* @__PURE__ */ new Map();
	const roots = [];
	for (const row of rows.results) {
		const node = {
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
			priority: row.priority || "medium",
			is_critical: row.is_critical || 0,
			activity_source: row.activity_source,
			is_milestone: row.is_milestone || 0,
			children: []
		};
		taskMap.set(row.id, node);
	}
	for (const node of taskMap.values()) if (node.parent_task_id && taskMap.has(node.parent_task_id)) taskMap.get(node.parent_task_id).children.push(node);
	else roots.push(node);
	return {
		success: true,
		data: roots
	};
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
async function reorderActivity(db, companyId, projectId, userId, input) {
	const { task_id, new_sort_order, new_parent_task_id } = input;
	const task = await db.prepare(`SELECT id, sort_order, parent_task_id, task_name FROM project_tasks
     WHERE id = ? AND project_id = ? AND company_id = ?`).bind(task_id, projectId, companyId).first();
	if (!task) return {
		success: false,
		error: "Activity not found."
	};
	const oldSortOrder = task.sort_order;
	const oldParentId = task.parent_task_id;
	const newParentId = new_parent_task_id !== void 0 ? new_parent_task_id : oldParentId;
	if (newParentId !== oldParentId && newParentId !== null) {
		if (newParentId === task_id) return {
			success: false,
			error: "An activity cannot be its own parent."
		};
		const parent = await db.prepare(`SELECT id, project_id, parent_task_id FROM project_tasks WHERE id = ? AND company_id = ?`).bind(newParentId, companyId).first();
		if (!parent) return {
			success: false,
			error: "Target parent activity not found."
		};
		if (parent.project_id !== projectId) return {
			success: false,
			error: "Parent must belong to the same project."
		};
		if (await isDescendantOf(db, companyId, newParentId, task_id)) return {
			success: false,
			error: "Cannot move activity under its own descendant (circular hierarchy)."
		};
	}
	const subtreeIds = await getDescendantSubtree(db, companyId, projectId, task_id);
	const subtreeCount = subtreeIds.length;
	const blockSize = (subtreeCount + 1) * 10;
	const nowStr = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	const excludeIds = [task_id, ...subtreeIds];
	const excludePlaceholders = excludeIds.map(() => "?").join(",");
	if (newParentId !== null) await db.prepare(`UPDATE project_tasks SET sort_order = sort_order + ${blockSize}, updated_at = ?
       WHERE project_id = ? AND company_id = ? AND parent_task_id = ? AND sort_order >= ? AND id NOT IN (${excludePlaceholders})`).bind(nowStr, projectId, companyId, newParentId, new_sort_order, ...excludeIds).run();
	else await db.prepare(`UPDATE project_tasks SET sort_order = sort_order + ${blockSize}, updated_at = ?
       WHERE project_id = ? AND company_id = ? AND parent_task_id IS NULL AND sort_order >= ? AND id NOT IN (${excludePlaceholders})`).bind(nowStr, projectId, companyId, new_sort_order, ...excludeIds).run();
	await db.prepare(`UPDATE project_tasks SET sort_order = ?, parent_task_id = ?, updated_by = ?, updated_at = ?
     WHERE id = ? AND project_id = ? AND company_id = ?`).bind(new_sort_order, newParentId, userId, nowStr, task_id, projectId, companyId).run();
	if (subtreeCount > 0) await resequenceDescendants(db, companyId, projectId, task_id, nowStr);
	if (newParentId !== oldParentId) await recordTimelineEvent(db, companyId, {
		project_id: projectId,
		task_id,
		event_type: "task_status_changed",
		event_title: `Activity moved: ${task.task_name}`,
		event_description: `Parent changed from ${oldParentId || "root"} to ${newParentId || "root"}. Sort order: ${oldSortOrder} → ${new_sort_order}. Subtree of ${subtreeCount} descendants moved together.`,
		performed_by: userId
	});
	return {
		success: true,
		data: {
			task_id,
			old_sort_order: oldSortOrder,
			new_sort_order,
			old_parent_task_id: oldParentId,
			new_parent_task_id: newParentId,
			siblings_reordered: (await db.prepare(newParentId !== null ? `SELECT COUNT(*) as cnt FROM project_tasks WHERE project_id = ? AND company_id = ? AND parent_task_id = ?` : `SELECT COUNT(*) as cnt FROM project_tasks WHERE project_id = ? AND company_id = ? AND parent_task_id IS NULL`).bind(...newParentId !== null ? [
				projectId,
				companyId,
				newParentId
			] : [projectId, companyId]).first())?.cnt || 0,
			subtree_moved: subtreeCount
		}
	};
}
/**
* Calculate parent activity rollup from children.
* Uses simple average progress weighted by duration.
* Rule: Parent progress = sum(child_progress * child_duration) / sum(child_duration)
* If all children have 0 duration, uses simple average.
*/
async function calculateParentRollup(db, companyId, projectId, parentTaskId) {
	const children = await db.prepare(`SELECT id, progress_percentage, estimated_duration_days, status,
            planned_start, planned_finish
     FROM project_tasks
     WHERE project_id = ? AND company_id = ? AND parent_task_id = ?
     ORDER BY sort_order ASC`).bind(projectId, companyId, parentTaskId).all();
	if (!children.results || children.results.length === 0) return {
		success: true,
		data: {
			task_id: parentTaskId,
			progress_percentage: 0,
			child_count: 0,
			completed_children: 0,
			earliest_start: null,
			latest_finish: null
		}
	};
	const childList = children.results;
	const totalDuration = childList.reduce((sum, c) => sum + (c.estimated_duration_days || 0), 0);
	const completedChildren = childList.filter((c) => c.status === "completed").length;
	let progress;
	if (totalDuration > 0) {
		const weightedSum = childList.reduce((sum, c) => {
			return sum + (c.progress_percentage || 0) * (c.estimated_duration_days || 0);
		}, 0);
		progress = Math.round(weightedSum / totalDuration);
	} else {
		const simpleSum = childList.reduce((sum, c) => sum + (c.progress_percentage || 0), 0);
		progress = Math.round(simpleSum / childList.length);
	}
	const starts = childList.map((c) => c.planned_start).filter(Boolean).sort();
	const finishes = childList.map((c) => c.planned_finish).filter(Boolean).sort();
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
			latest_finish: latestFinish
		}
	};
}
/**
* Update a parent task's progress based on its children's rollup.
* Called after any child's progress or status changes.
*/
async function updateParentRollup(db, companyId, projectId, parentTaskId, userId) {
	const rollup = await calculateParentRollup(db, companyId, projectId, parentTaskId);
	if (!rollup.success || !rollup.data) return rollup;
	const nowStr = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	await db.prepare(`UPDATE project_tasks SET progress_percentage = ?, updated_by = ?, updated_at = ?
     WHERE id = ? AND project_id = ? AND company_id = ?`).bind(rollup.data.progress_percentage, userId, nowStr, parentTaskId, projectId, companyId).run();
	return rollup;
}
/**
* Archive/soft-delete an activity with safety checks.
* Cannot delete if: has children, has actual dates, is completed, has successors.
*/
async function archiveActivity(db, companyId, projectId, userId, taskId, force = false) {
	const task = await db.prepare(`SELECT id, task_name, status, actual_start, actual_finish, parent_task_id
     FROM project_tasks WHERE id = ? AND project_id = ? AND company_id = ?`).bind(taskId, projectId, companyId).first();
	if (!task) return {
		success: false,
		error: "Activity not found."
	};
	if (!force) {
		const childCount = await db.prepare(`SELECT COUNT(*) as cnt FROM project_tasks WHERE parent_task_id = ? AND company_id = ?`).bind(taskId, companyId).first();
		if (childCount?.cnt > 0) return {
			success: false,
			error: `Cannot archive activity with ${childCount.cnt} child activities. Remove children first or use force.`
		};
		if (task.status === "completed" && (task.actual_start || task.actual_finish)) return {
			success: false,
			error: "Cannot archive a completed activity with execution history. Use force to override."
		};
		const successorCount = await db.prepare(`SELECT COUNT(*) as cnt FROM project_task_dependencies
       WHERE predecessor_task_id = ? AND project_id = ? AND is_active = 1`).bind(taskId, projectId).first();
		if (successorCount?.cnt > 0) return {
			success: false,
			error: `Cannot archive activity with ${successorCount.cnt} dependent successors. Remove dependencies first.`
		};
	}
	const nowStr = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	await db.prepare(`UPDATE project_tasks SET status = 'skipped', updated_by = ?, updated_at = ?
     WHERE id = ? AND project_id = ? AND company_id = ?`).bind(userId, nowStr, taskId, projectId, companyId).run();
	await db.prepare(`UPDATE project_task_dependencies SET is_active = 0, updated_by = ?, updated_at = ?
     WHERE (predecessor_task_id = ? OR successor_task_id = ?) AND project_id = ? AND company_id = ?`).bind(userId, nowStr, taskId, taskId, projectId, companyId).run();
	await recordTimelineEvent(db, companyId, {
		project_id: projectId,
		task_id: taskId,
		event_type: "task_status_changed",
		event_title: `Activity archived: ${task.task_name}`,
		event_description: force ? "Force archived (safety checks overridden)" : "Archived",
		performed_by: userId
	});
	await recalculateProjectSchedule(db, companyId, projectId, userId);
	return {
		success: true,
		data: { archived: true }
	};
}
/**
* Get all descendant task IDs recursively for a given parent task.
* Returns a flat array of all descendant IDs (children, grandchildren, etc.)
* preserving depth-first order for correct subtree representation.
*/
async function getDescendantSubtree(db, companyId, projectId, parentTaskId) {
	const descendants = [];
	const queue = [parentTaskId];
	while (queue.length > 0) {
		const current = queue.shift();
		const children = await db.prepare(`SELECT id FROM project_tasks WHERE parent_task_id = ? AND project_id = ? AND company_id = ? ORDER BY sort_order ASC`).bind(current, projectId, companyId).all();
		if (children.results) for (const child of children.results) {
			descendants.push(child.id);
			queue.push(child.id);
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
async function resequenceDescendants(db, companyId, projectId, parentTaskId, nowStr) {
	const children = await db.prepare(`SELECT id FROM project_tasks WHERE parent_task_id = ? AND project_id = ? AND company_id = ? ORDER BY sort_order ASC`).bind(parentTaskId, projectId, companyId).all();
	if (!children.results || children.results.length === 0) return;
	for (let i = 0; i < children.results.length; i++) {
		const childId = children.results[i].id;
		const newOrder = (i + 1) * 10;
		await db.prepare(`UPDATE project_tasks SET sort_order = ?, updated_at = ? WHERE id = ? AND project_id = ? AND company_id = ?`).bind(newOrder, nowStr, childId, projectId, companyId).run();
		await resequenceDescendants(db, companyId, projectId, childId, nowStr);
	}
}
/** Check if targetId is a descendant of ancestorId (prevent circular hierarchy) */
async function isDescendantOf(db, companyId, targetId, ancestorId) {
	const visited = /* @__PURE__ */ new Set();
	const queue = [ancestorId];
	while (queue.length > 0) {
		const current = queue.shift();
		if (visited.has(current)) continue;
		visited.add(current);
		const children = await db.prepare(`SELECT id FROM project_tasks WHERE parent_task_id = ? AND company_id = ?`).bind(current, companyId).all();
		if (children.results) for (const child of children.results) {
			if (child.id === targetId) return true;
			queue.push(child.id);
		}
	}
	return false;
}
/** Generate a unique task code for manual activities */
async function generateTaskCode(db, companyId, projectId) {
	const nextNum = ((await db.prepare(`SELECT COUNT(*) as cnt FROM project_tasks WHERE project_id = ? AND company_id = ?`).bind(projectId, companyId).first())?.cnt || 0) + 1;
	return `MAN-${String(nextNum).padStart(3, "0")}`;
}
/** Generate a UUID-like ID */
function generateId() {
	const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
	return [
		8,
		4,
		4,
		4,
		12
	].map((len) => Array.from({ length: len }, () => chars[Math.floor(Math.random() * 36)]).join("")).join("-");
}
//#endregion
//#region src/pages/workspace/api/activity-planning.ts
/**
* Activity Planning — REST API Endpoint
*
* Pre-Phase 7.6 Enhancement: Project Activity Planning & Schedule Management
*
* GET Endpoints:
*   ?project_id=<id>&hierarchy=true          — Get hierarchical activity tree
*   ?project_id=<id>&parent_rollup=<task_id> — Get parent rollup calculation
*
* POST Endpoints (action-based):
*   { action: "edit_schedule", project_id, task_id, planned_start?, planned_finish?, estimated_duration_days? }
*   { action: "create_activity", project_id, task_name, ... }
*   { action: "create_subactivity", project_id, parent_task_id, task_name, ... }
*   { action: "reorder", project_id, task_id, new_sort_order, new_parent_task_id? }
*   { action: "archive_activity", project_id, task_id, force? }
*   { action: "update_parent_rollup", project_id, parent_task_id }
*
* All operations scoped by company_id.
* Schedule editing requires 'projects.edit' permission.
* Activity creation requires 'projects.edit' permission.
*/
var activity_planning_exports = /* @__PURE__ */ __exportAll({
	GET: () => GET,
	POST: () => POST,
	prerender: () => false
});
var json = (data, status = 200) => new Response(JSON.stringify(data), {
	status,
	headers: { "Content-Type": "application/json" }
});
var GET = async ({ locals, url }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	const can = locals.can;
	if (!can("projects", "view")) return json({ error: "Forbidden. Insufficient permissions." }, 403);
	const db = env.DB;
	const companyId = user.company_id;
	const projectId = url.searchParams.get("project_id");
	if (!projectId) return json({ error: "project_id is required." }, 400);
	if (url.searchParams.get("hierarchy") === "true") {
		const result = await getActivityHierarchy(db, companyId, projectId);
		if (!result.success) return json({
			success: false,
			error: result.error
		}, 500);
		return json({
			success: true,
			data: result.data
		});
	}
	const parentRollupId = url.searchParams.get("parent_rollup");
	if (parentRollupId) {
		const result = await calculateParentRollup(db, companyId, projectId, parentRollupId);
		if (!result.success) return json({
			success: false,
			error: result.error
		}, 500);
		return json({
			success: true,
			data: result.data
		});
	}
	return json({ error: "Invalid GET request. Use hierarchy=true or parent_rollup=<task_id>." }, 400);
};
var POST = async ({ locals, request }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	const can = locals.can;
	if (!can("projects", "edit")) return json({ error: "Forbidden. Schedule management requires edit permission." }, 403);
	const db = env.DB;
	const companyId = user.company_id;
	let body;
	try {
		body = await request.json();
	} catch {
		return json({ error: "Invalid JSON body." }, 400);
	}
	const { action, project_id } = body;
	if (!action) return json({ error: "action is required." }, 400);
	if (!project_id) return json({ error: "project_id is required." }, 400);
	const userId = user.id;
	switch (action) {
		case "edit_schedule": {
			const { task_id, planned_start, planned_finish, estimated_duration_days } = body;
			if (!task_id) return json({ error: "task_id is required." }, 400);
			const result = await editActivitySchedule(db, companyId, project_id, userId, {
				task_id,
				planned_start,
				planned_finish,
				estimated_duration_days
			});
			if (!result.success) return json({
				success: false,
				error: result.error
			}, 400);
			return json({
				success: true,
				data: result.data
			});
		}
		case "create_activity":
		case "create_subactivity": {
			const { task_name, task_code, description, category, parent_task_id, assigned_department_id, assigned_department, assigned_user_id, priority, estimated_duration_days, planned_start, planned_finish, is_required, is_milestone, predecessor_task_id, dependency_type } = body;
			if (!task_name) return json({ error: "task_name is required." }, 400);
			if (action === "create_subactivity" && !parent_task_id) return json({ error: "parent_task_id is required for create_subactivity." }, 400);
			const result = await createManualActivity(db, companyId, project_id, userId, {
				project_id,
				task_name,
				task_code,
				description,
				category,
				parent_task_id: parent_task_id || null,
				assigned_department_id,
				assigned_department,
				assigned_user_id,
				priority,
				estimated_duration_days,
				planned_start,
				planned_finish,
				is_required,
				is_milestone,
				predecessor_task_id,
				dependency_type
			});
			if (!result.success) return json({
				success: false,
				error: result.error
			}, 400);
			return json({
				success: true,
				data: result.data
			}, 201);
		}
		case "reorder": {
			const { task_id, new_sort_order, new_parent_task_id } = body;
			if (!task_id) return json({ error: "task_id is required." }, 400);
			if (new_sort_order === void 0 || new_sort_order === null) return json({ error: "new_sort_order is required." }, 400);
			const result = await reorderActivity(db, companyId, project_id, userId, {
				task_id,
				new_sort_order,
				new_parent_task_id
			});
			if (!result.success) return json({
				success: false,
				error: result.error
			}, 400);
			return json({
				success: true,
				data: result.data
			});
		}
		case "archive_activity": {
			const { task_id, force } = body;
			if (!task_id) return json({ error: "task_id is required." }, 400);
			const result = await archiveActivity(db, companyId, project_id, userId, task_id, force === true);
			if (!result.success) return json({
				success: false,
				error: result.error
			}, 400);
			return json({
				success: true,
				data: result.data
			});
		}
		case "update_parent_rollup": {
			const { parent_task_id } = body;
			if (!parent_task_id) return json({ error: "parent_task_id is required." }, 400);
			const result = await updateParentRollup(db, companyId, project_id, parent_task_id, userId);
			if (!result.success) return json({
				success: false,
				error: result.error
			}, 400);
			return json({
				success: true,
				data: result.data
			});
		}
		default: return json({ error: `Unknown action: ${action}` }, 400);
	}
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/activity-planning@_@ts
var page = () => activity_planning_exports;
//#endregion
export { page };
