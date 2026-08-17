globalThis.process ??= {};
globalThis.process.env ??= {};
import { s as recordTimelineEvent } from "./project-timeline-service_CdJDxVMQ.mjs";
import { i as recalculateProjectSchedule } from "./project-scheduling-service_BRssnZAM.mjs";
//#region src/lib/project-instance/scheduling-constraint-service.ts
var VALID_CONSTRAINT_TYPES = /* @__PURE__ */ new Set([
	"MSO",
	"MFO",
	"SNET",
	"FNLT"
]);
var VALID_SCHEDULE_MODES = /* @__PURE__ */ new Set(["auto", "manual"]);
var DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
function isValidDate(dateStr) {
	if (!DATE_REGEX.test(dateStr)) return false;
	const d = /* @__PURE__ */ new Date(dateStr + "T00:00:00Z");
	if (isNaN(d.getTime())) return false;
	const [year, month, day] = dateStr.split("-").map(Number);
	return d.getUTCFullYear() === year && d.getUTCMonth() + 1 === month && d.getUTCDate() === day;
}
/**
* Per TDD Appendix B Decision #5: completed activities cannot receive constraints.
* Constraints are forward-looking; completed activities use actual dates.
*
* Skipped activities: constraint becomes moot (duration=0). Allow removal but
* block setting new constraints (no practical value).
*/
var STATUS_BLOCKS_NEW_CONSTRAINT = /* @__PURE__ */ new Set(["completed", "skipped"]);
/**
* Set or update a scheduling constraint on a task.
*
* Validation:
*   - constraint_type must be valid (MSO, MFO, SNET, FNLT)
*   - constraint_date must be valid YYYY-MM-DD
*   - task must exist and belong to specified project/company
*   - task must not be completed/skipped (forward-looking constraint)
*   - task must not be archived/deleted
*
* Behavior:
*   - Persists constraint_type and constraint_date
*   - Triggers project schedule recalculation
*   - Records audit/timeline event
*   - Returns updated conflict state from recalculation
*
* Idempotency:
*   - If constraint_type and constraint_date match current state, no-op
*   - No duplicate timeline events for identical mutations
*
* @param db - D1 database
* @param companyId - Company isolation
* @param userId - Actor performing the change
* @param userName - Actor name for audit
* @param input - Constraint parameters
*/
async function setConstraint(db, companyId, userId, userName, input) {
	if (!VALID_CONSTRAINT_TYPES.has(input.constraint_type)) return {
		success: false,
		error: `Invalid constraint type: ${input.constraint_type}. Must be MSO, MFO, SNET, or FNLT.`
	};
	if (!input.constraint_date) return {
		success: false,
		error: "constraint_date is required for non-none constraint types."
	};
	if (!isValidDate(input.constraint_date)) return {
		success: false,
		error: `Invalid constraint_date: ${input.constraint_date}. Must be valid YYYY-MM-DD.`
	};
	const task = await db.prepare(`SELECT id, status, constraint_type, constraint_date, schedule_mode,
            constraint_conflict_status, is_archived
     FROM project_tasks
     WHERE id = ? AND project_id = ? AND company_id = ?`).bind(input.task_id, input.project_id, companyId).first();
	if (!task) return {
		success: false,
		error: "Task not found in this project."
	};
	if (task.is_archived === 1) return {
		success: false,
		error: "Cannot set constraint on archived task."
	};
	if (STATUS_BLOCKS_NEW_CONSTRAINT.has(task.status)) return {
		success: false,
		error: `Cannot set constraint on ${task.status} task. Constraints are forward-looking.`
	};
	if (task.constraint_type === input.constraint_type && task.constraint_date === input.constraint_date) return {
		success: true,
		data: {
			task_id: input.task_id,
			constraint_type: task.constraint_type,
			constraint_date: task.constraint_date,
			schedule_mode: task.schedule_mode || "auto",
			constraint_conflict_status: task.constraint_conflict_status || "none",
			constraint_conflict_details: null,
			schedule_version: 0,
			recalculated: false
		}
	};
	const oldType = task.constraint_type || "none";
	const oldDate = task.constraint_date || null;
	const isCreate = oldType === "none";
	const eventType = isCreate ? "constraint_set" : "constraint_changed";
	const nowStr = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	await db.prepare(`UPDATE project_tasks SET
       constraint_type = ?,
       constraint_date = ?,
       updated_by = ?,
       updated_at = ?
     WHERE id = ? AND project_id = ? AND company_id = ?`).bind(input.constraint_type, input.constraint_date, userId, nowStr, input.task_id, input.project_id, companyId).run();
	const recalcResult = await recalculateProjectSchedule(db, companyId, input.project_id, userId);
	if (!recalcResult.success) return {
		success: false,
		error: `Constraint saved but recalculation failed: ${recalcResult.error}`
	};
	await recordTimelineEvent(db, companyId, {
		project_id: input.project_id,
		task_id: input.task_id,
		event_type: eventType,
		event_title: isCreate ? `Constraint set: ${input.constraint_type} (${input.constraint_date})` : `Constraint changed: ${oldType} → ${input.constraint_type} (${input.constraint_date})`,
		event_description: isCreate ? `${input.constraint_type} constraint set to ${input.constraint_date}` : `Changed from ${oldType} (${oldDate || "none"}) to ${input.constraint_type} (${input.constraint_date})`,
		event_data: {
			old_constraint_type: oldType,
			old_constraint_date: oldDate,
			new_constraint_type: input.constraint_type,
			new_constraint_date: input.constraint_date
		},
		performed_by: userId,
		performed_by_name: userName
	});
	const updatedTask = await db.prepare(`SELECT constraint_conflict_status, constraint_conflict_details
     FROM project_tasks WHERE id = ? AND company_id = ?`).bind(input.task_id, companyId).first();
	let conflictDetails = null;
	if (updatedTask?.constraint_conflict_details) try {
		conflictDetails = JSON.parse(updatedTask.constraint_conflict_details);
	} catch {}
	return {
		success: true,
		data: {
			task_id: input.task_id,
			constraint_type: input.constraint_type,
			constraint_date: input.constraint_date,
			schedule_mode: task.schedule_mode || "auto",
			constraint_conflict_status: updatedTask?.constraint_conflict_status || "none",
			constraint_conflict_details: conflictDetails,
			schedule_version: recalcResult.data.schedule_version,
			recalculated: true
		}
	};
}
/**
* Remove a scheduling constraint from a task.
*
* Sets constraint_type='none', constraint_date=NULL.
* Clears conflict status and details.
* Triggers project recalculation (CPM calculates freely).
* Records audit/timeline event.
*
* Idempotency:
*   - If already constraint_type='none', no-op
*/
async function removeConstraint(db, companyId, userId, userName, input) {
	const task = await db.prepare(`SELECT id, status, constraint_type, constraint_date, schedule_mode,
            constraint_conflict_status, is_archived
     FROM project_tasks
     WHERE id = ? AND project_id = ? AND company_id = ?`).bind(input.task_id, input.project_id, companyId).first();
	if (!task) return {
		success: false,
		error: "Task not found in this project."
	};
	if (task.is_archived === 1) return {
		success: false,
		error: "Cannot modify constraints on archived task."
	};
	if (task.constraint_type === "none" || !task.constraint_type) return {
		success: true,
		data: {
			task_id: input.task_id,
			constraint_type: "none",
			constraint_date: null,
			schedule_mode: task.schedule_mode || "auto",
			constraint_conflict_status: "none",
			constraint_conflict_details: null,
			schedule_version: 0,
			recalculated: false
		}
	};
	const oldType = task.constraint_type;
	const oldDate = task.constraint_date;
	const nowStr = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	await db.prepare(`UPDATE project_tasks SET
       constraint_type = 'none',
       constraint_date = NULL,
       constraint_conflict_status = 'none',
       constraint_conflict_details = NULL,
       updated_by = ?,
       updated_at = ?
     WHERE id = ? AND project_id = ? AND company_id = ?`).bind(userId, nowStr, input.task_id, input.project_id, companyId).run();
	const recalcResult = await recalculateProjectSchedule(db, companyId, input.project_id, userId);
	if (!recalcResult.success) return {
		success: false,
		error: `Constraint removed but recalculation failed: ${recalcResult.error}`
	};
	await recordTimelineEvent(db, companyId, {
		project_id: input.project_id,
		task_id: input.task_id,
		event_type: "constraint_removed",
		event_title: `Constraint removed: ${oldType} (${oldDate})`,
		event_description: `Removed ${oldType} constraint (date: ${oldDate}). Activity now scheduled by CPM.`,
		event_data: {
			old_constraint_type: oldType,
			old_constraint_date: oldDate,
			new_constraint_type: "none",
			new_constraint_date: null
		},
		performed_by: userId,
		performed_by_name: userName
	});
	return {
		success: true,
		data: {
			task_id: input.task_id,
			constraint_type: "none",
			constraint_date: null,
			schedule_mode: task.schedule_mode || "auto",
			constraint_conflict_status: "none",
			constraint_conflict_details: null,
			schedule_version: recalcResult.data.schedule_version,
			recalculated: true
		}
	};
}
/**
* Get the current scheduling constraint state for an activity.
*
* Returns constraint_type, constraint_date, schedule_mode, conflict_status,
* conflict_details, and effective scheduled dates.
*
* Does NOT duplicate scheduling calculations — reads persisted state.
*/
async function getConstraint(db, companyId, taskId, projectId) {
	const task = await db.prepare(`SELECT id, constraint_type, constraint_date, schedule_mode,
            constraint_conflict_status, constraint_conflict_details,
            planned_start, planned_finish,
            early_start_offset, early_finish_offset
     FROM project_tasks
     WHERE id = ? AND project_id = ? AND company_id = ?`).bind(taskId, projectId, companyId).first();
	if (!task) return {
		success: false,
		error: "Task not found in this project."
	};
	let conflictDetails = null;
	if (task.constraint_conflict_details) try {
		conflictDetails = JSON.parse(task.constraint_conflict_details);
	} catch {}
	return {
		success: true,
		data: {
			task_id: taskId,
			constraint_type: task.constraint_type || "none",
			constraint_date: task.constraint_date || null,
			schedule_mode: task.schedule_mode || "auto",
			constraint_conflict_status: task.constraint_conflict_status || "none",
			constraint_conflict_details: conflictDetails,
			planned_start: task.planned_start || null,
			planned_finish: task.planned_finish || null,
			early_start_offset: task.early_start_offset ?? null,
			early_finish_offset: task.early_finish_offset ?? null
		}
	};
}
/**
* Switch an activity's schedule mode between 'auto' and 'manual'.
*
* AUTO → MANUAL:
*   - Preserves current planned_start/planned_finish as the manual dates
*   - Stores early_start_offset/early_finish_offset for the engine
*   - Activity remains in dependency graph
*   - Successors continue using manual task's finish
*   - No recalculation needed (dates don't change)
*   - Constraint (if set) becomes inert (stored but not enforced by CPM)
*
* MANUAL → AUTO:
*   - Task becomes CPM-controlled again
*   - Engine calculates new dates from dependencies/constraints
*   - Triggers full project recalculation
*   - If constraint_type was set while manual, it becomes active
*   - Successors update accordingly
*
* TDD Section 6 — Manual mode + constraint interaction:
*   - A task CAN be manual AND have constraint_type != 'none' simultaneously
*   - While manual, constraint is stored but inert
*   - When switched back to auto, constraint becomes active
*
* Validation:
*   - Task must exist and belong to project/company
*   - Task must not be archived
*   - schedule_mode must be 'auto' or 'manual'
*   - No switching completed tasks to manual (actual dates are authoritative)
*
* Idempotency:
*   - If already at target mode, no-op
*/
async function setScheduleMode(db, companyId, userId, userName, input) {
	if (!VALID_SCHEDULE_MODES.has(input.schedule_mode)) return {
		success: false,
		error: `Invalid schedule mode: ${input.schedule_mode}. Must be 'auto' or 'manual'.`
	};
	const task = await db.prepare(`SELECT id, status, constraint_type, constraint_date, schedule_mode,
            constraint_conflict_status, planned_start, planned_finish,
            early_start_offset, early_finish_offset, is_archived
     FROM project_tasks
     WHERE id = ? AND project_id = ? AND company_id = ?`).bind(input.task_id, input.project_id, companyId).first();
	if (!task) return {
		success: false,
		error: "Task not found in this project."
	};
	if (task.is_archived === 1) return {
		success: false,
		error: "Cannot change schedule mode on archived task."
	};
	if (task.status === "completed" && input.schedule_mode === "manual") return {
		success: false,
		error: "Cannot switch completed task to manual mode. Actual dates are authoritative."
	};
	if ((task.schedule_mode || "auto") === input.schedule_mode) return {
		success: true,
		data: {
			task_id: input.task_id,
			constraint_type: task.constraint_type || "none",
			constraint_date: task.constraint_date || null,
			schedule_mode: input.schedule_mode,
			constraint_conflict_status: task.constraint_conflict_status || "none",
			constraint_conflict_details: null,
			schedule_version: 0,
			recalculated: false
		}
	};
	const nowStr = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	if (input.schedule_mode === "manual") {
		await db.prepare(`UPDATE project_tasks SET
         schedule_mode = 'manual',
         updated_by = ?,
         updated_at = ?
       WHERE id = ? AND project_id = ? AND company_id = ?`).bind(userId, nowStr, input.task_id, input.project_id, companyId).run();
		await recordTimelineEvent(db, companyId, {
			project_id: input.project_id,
			task_id: input.task_id,
			event_type: "schedule_mode_changed",
			event_title: `Schedule mode: auto → manual`,
			event_description: `Activity dates locked at ${task.planned_start || "N/A"} – ${task.planned_finish || "N/A"}. Engine will not move this activity.`,
			event_data: {
				old_mode: "auto",
				new_mode: "manual",
				locked_start: task.planned_start,
				locked_finish: task.planned_finish,
				locked_start_offset: task.early_start_offset,
				locked_finish_offset: task.early_finish_offset
			},
			performed_by: userId,
			performed_by_name: userName
		});
		const recalcResult = await recalculateProjectSchedule(db, companyId, input.project_id, userId);
		return {
			success: true,
			data: {
				task_id: input.task_id,
				constraint_type: task.constraint_type || "none",
				constraint_date: task.constraint_date || null,
				schedule_mode: "manual",
				constraint_conflict_status: "none",
				constraint_conflict_details: null,
				schedule_version: recalcResult.success ? recalcResult.data.schedule_version : 0,
				recalculated: recalcResult.success
			}
		};
	}
	await db.prepare(`UPDATE project_tasks SET
       schedule_mode = 'auto',
       updated_by = ?,
       updated_at = ?
     WHERE id = ? AND project_id = ? AND company_id = ?`).bind(userId, nowStr, input.task_id, input.project_id, companyId).run();
	const recalcResult = await recalculateProjectSchedule(db, companyId, input.project_id, userId);
	if (!recalcResult.success) return {
		success: false,
		error: `Schedule mode changed but recalculation failed: ${recalcResult.error}`
	};
	await recordTimelineEvent(db, companyId, {
		project_id: input.project_id,
		task_id: input.task_id,
		event_type: "schedule_mode_changed",
		event_title: `Schedule mode: manual → auto`,
		event_description: `Activity returned to CPM control. Engine will calculate dates from dependencies/constraints.`,
		event_data: {
			old_mode: "manual",
			new_mode: "auto",
			previous_manual_start: task.planned_start,
			previous_manual_finish: task.planned_finish
		},
		performed_by: userId,
		performed_by_name: userName
	});
	const updatedTask = await db.prepare(`SELECT constraint_conflict_status, constraint_conflict_details, constraint_type, constraint_date
     FROM project_tasks WHERE id = ? AND company_id = ?`).bind(input.task_id, companyId).first();
	let conflictDetails = null;
	if (updatedTask?.constraint_conflict_details) try {
		conflictDetails = JSON.parse(updatedTask.constraint_conflict_details);
	} catch {}
	return {
		success: true,
		data: {
			task_id: input.task_id,
			constraint_type: updatedTask?.constraint_type || task.constraint_type || "none",
			constraint_date: updatedTask?.constraint_date || task.constraint_date || null,
			schedule_mode: "auto",
			constraint_conflict_status: updatedTask?.constraint_conflict_status || "none",
			constraint_conflict_details: conflictDetails,
			schedule_version: recalcResult.data.schedule_version,
			recalculated: true
		}
	};
}
//#endregion
export { setScheduleMode as i, removeConstraint as n, setConstraint as r, getConstraint as t };
