globalThis.process ??= {};
globalThis.process.env ??= {};
import { c as recordTimelineEvent, s as recordTaskStatusEvent } from "./project-timeline-service_CiwANnkZ.mjs";
import { i as recalculateProjectSchedule } from "./project-scheduling-service_BRssnZAM.mjs";
import { a as reassignActivity } from "./activity-ownership-service_BoswOCrJ.mjs";
//#region src/lib/project-instance/activity-execution-service.ts
/** Valid status transitions: key = current status, value = allowed next statuses */
var STATUS_TRANSITIONS = {
	not_started: [
		"in_progress",
		"skipped",
		"blocked"
	],
	in_progress: [
		"completed",
		"submitted",
		"blocked",
		"not_started"
	],
	submitted: ["completed", "in_progress"],
	completed: ["in_progress"],
	skipped: ["not_started"],
	blocked: ["not_started", "in_progress"]
};
/** Activity list defaults */
var DEFAULT_PAGE = 1;
var DEFAULT_PER_PAGE = 25;
var MAX_PER_PAGE = 100;
/**
* Enforce dependency constraints before allowing a status transition.
* Consumes the existing dependency architecture — does NOT duplicate calculations.
*
* Rules by dependency type:
*   FS (Finish-to-Start): Predecessor must be completed/skipped before successor starts
*   SS (Start-to-Start): Predecessor must be started (in_progress/completed/skipped) before successor starts
*   FF (Finish-to-Finish): Predecessor must be completed/skipped before successor completes
*   SF (Start-to-Finish): Predecessor must be started before successor finishes
*
* @returns null if no blocking dependencies, or a structured DependencyBlockedError
*/
async function enforceDependencyConstraints(db, companyId, taskId, newStatus) {
	if (newStatus !== "in_progress" && newStatus !== "completed" && newStatus !== "submitted") return null;
	const predecessors = (await db.prepare(`SELECT ptd.dependency_type, ptd.lag_days,
            pt.id as task_id, pt.task_name, pt.task_code, pt.status
     FROM project_task_dependencies ptd
     JOIN project_tasks pt ON pt.id = ptd.predecessor_task_id
     WHERE ptd.successor_task_id = ? AND ptd.company_id = ? AND ptd.is_active = 1`).bind(taskId, companyId).all()).results || [];
	if (predecessors.length === 0) return null;
	const blockingPreds = [];
	for (const pred of predecessors) {
		const depType = pred.dependency_type;
		const predStatus = pred.status;
		const isFinished = predStatus === "completed" || predStatus === "skipped";
		const isStarted = predStatus === "in_progress" || predStatus === "submitted" || isFinished;
		let blocked = false;
		let reason = "";
		if (newStatus === "in_progress") switch (depType) {
			case "FS":
				if (!isFinished) {
					blocked = true;
					reason = `Predecessor must be completed before this activity can start (FS dependency)`;
				}
				break;
			case "SS":
				if (!isStarted) {
					blocked = true;
					reason = `Predecessor must be started before this activity can start (SS dependency)`;
				}
				break;
		}
		else if (newStatus === "completed" || newStatus === "submitted") switch (depType) {
			case "FF":
				if (!isFinished) {
					blocked = true;
					reason = `Predecessor must be completed before this activity can ${newStatus === "submitted" ? "be submitted" : "complete"} (FF dependency)`;
				}
				break;
			case "SF":
				if (!isStarted) {
					blocked = true;
					reason = `Predecessor must be started before this activity can ${newStatus === "submitted" ? "be submitted" : "complete"} (SF dependency)`;
				}
				break;
			case "FS":
				if (!isFinished) {
					blocked = true;
					reason = `Predecessor must be completed (FS dependency)`;
				}
				break;
		}
		if (blocked) blockingPreds.push({
			task_id: pred.task_id,
			task_name: pred.task_name,
			task_code: pred.task_code,
			status: predStatus,
			dependency_type: depType,
			lag_days: pred.lag_days || 0,
			reason
		});
	}
	if (blockingPreds.length === 0) return null;
	const names = blockingPreds.map((p) => p.task_name).join(", ");
	return {
		success: false,
		code: "DEPENDENCY_BLOCKED",
		error: `Cannot ${newStatus === "in_progress" ? "start" : newStatus === "submitted" ? "submit" : "complete"} activity. Blocking predecessor${blockingPreds.length > 1 ? "s" : ""}: ${names}`,
		blocking_predecessors: blockingPreds
	};
}
/**
* Validate whether a status transition is allowed.
* Returns validation result with error message if invalid.
*/
function validateStatusTransition(currentStatus, newStatus) {
	if (currentStatus === newStatus) return {
		valid: false,
		error: "Status is already " + newStatus,
		from: currentStatus,
		to: newStatus
	};
	const allowed = STATUS_TRANSITIONS[currentStatus];
	if (!allowed || !allowed.includes(newStatus)) return {
		valid: false,
		error: `Cannot transition from "${currentStatus}" to "${newStatus}". Allowed: ${(allowed || []).join(", ")}`,
		from: currentStatus,
		to: newStatus
	};
	return {
		valid: true,
		from: currentStatus,
		to: newStatus
	};
}
/**
* Get allowed next statuses for a given current status.
*/
function getAllowedTransitions(currentStatus) {
	return STATUS_TRANSITIONS[currentStatus] || [];
}
/**
* List activities for a project with filtering, sorting, and pagination.
* Supports all grid columns as filter/sort criteria.
*/
async function listActivities(db, companyId, options) {
	const page = Math.max(1, options.page || DEFAULT_PAGE);
	const perPage = Math.min(MAX_PER_PAGE, Math.max(1, options.per_page || DEFAULT_PER_PAGE));
	const offset = (page - 1) * perPage;
	const conditions = ["pt.company_id = ?", "pt.project_id = ?"];
	const params = [companyId, options.project_id];
	if (options.status) {
		conditions.push("pt.status = ?");
		params.push(options.status);
	}
	if (options.priority) {
		conditions.push("pt.priority = ?");
		params.push(options.priority);
	}
	if (options.assigned_department) {
		conditions.push("pt.assigned_department = ?");
		params.push(options.assigned_department);
	}
	if (options.assigned_user_id) {
		conditions.push("pt.assigned_user_id = ?");
		params.push(options.assigned_user_id);
	}
	if (options.is_critical === true) conditions.push("pt.is_critical = 1");
	else if (options.is_critical === false) conditions.push("pt.is_critical = 0");
	if (options.is_overdue === true) {
		const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
		conditions.push("pt.planned_finish < ? AND pt.status NOT IN ('completed', 'skipped')");
		params.push(today);
	}
	if (options.search) {
		conditions.push("(pt.task_name LIKE ? OR pt.task_code LIKE ? OR pt.description LIKE ?)");
		const searchTerm = `%${options.search}%`;
		params.push(searchTerm, searchTerm, searchTerm);
	}
	const whereClause = conditions.join(" AND ");
	const validSortFields = {
		sort_order: "pt.sort_order",
		sequence_no: "pt.sequence_no",
		task_name: "pt.task_name",
		status: "pt.status",
		priority: "CASE pt.priority WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'medium' THEN 3 WHEN 'low' THEN 4 END",
		planned_start: "pt.planned_start",
		planned_finish: "pt.planned_finish",
		actual_start: "pt.actual_start",
		actual_finish: "pt.actual_finish",
		progress_percentage: "pt.progress_percentage",
		assigned_department: "pt.assigned_department",
		estimated_duration_days: "pt.estimated_duration_days",
		is_critical: "pt.is_critical"
	};
	const sortBy = options.sort_by && validSortFields[options.sort_by] ? validSortFields[options.sort_by] : "pt.sort_order";
	const sortDir = options.sort_dir === "desc" ? "DESC" : "ASC";
	const countSql = `SELECT COUNT(*) as total FROM project_tasks pt WHERE ${whereClause}`;
	const total = (await db.prepare(countSql).bind(...params).first())?.total || 0;
	const dataSql = `SELECT pt.*, u.name as assigned_user_name FROM project_tasks pt LEFT JOIN users u ON u.id = pt.assigned_user_id WHERE ${whereClause} ORDER BY ${sortBy} ${sortDir}, pt.sequence_no ASC LIMIT ? OFFSET ?`;
	return {
		success: true,
		data: {
			items: (await db.prepare(dataSql).bind(...params, perPage, offset).all()).results || [],
			total,
			page,
			per_page: perPage,
			total_pages: Math.ceil(total / perPage)
		}
	};
}
/**
* Get full activity detail including dependencies and project context.
*/
async function getActivityDetail(db, companyId, taskId) {
	const [taskResult, projectResult, predsResult, succsResult, activePredsResult] = await db.batch([
		db.prepare(`SELECT pt.*, u.name as assigned_user_name, d.department_name as department_name
       FROM project_tasks pt
       LEFT JOIN users u ON u.id = pt.assigned_user_id AND u.company_id = pt.company_id
       LEFT JOIN departments d ON d.id = pt.assigned_department_id AND d.company_id = pt.company_id
       WHERE pt.id = ? AND pt.company_id = ?`).bind(taskId, companyId),
		db.prepare(`SELECT p.project_name, p.project_number, p.status
       FROM projects p
       WHERE p.id = (SELECT project_id FROM project_tasks WHERE id = ? AND company_id = ?)
         AND p.company_id = ?`).bind(taskId, companyId, companyId),
		db.prepare(`SELECT ptd.dependency_type, ptd.lag_days, pt.id as task_id, pt.task_name, pt.task_code, pt.status
       FROM project_task_dependencies ptd
       JOIN project_tasks pt ON pt.id = ptd.predecessor_task_id
       WHERE ptd.successor_task_id = ? AND ptd.company_id = ?`).bind(taskId, companyId),
		db.prepare(`SELECT ptd.dependency_type, ptd.lag_days, pt.id as task_id, pt.task_name, pt.task_code, pt.status
       FROM project_task_dependencies ptd
       JOIN project_tasks pt ON pt.id = ptd.successor_task_id
       WHERE ptd.predecessor_task_id = ? AND ptd.company_id = ?`).bind(taskId, companyId),
		db.prepare(`SELECT ptd.dependency_type, ptd.lag_days,
              pt.id as task_id, pt.task_name, pt.task_code, pt.status
       FROM project_task_dependencies ptd
       JOIN project_tasks pt ON pt.id = ptd.predecessor_task_id
       WHERE ptd.successor_task_id = ? AND ptd.company_id = ? AND ptd.is_active = 1`).bind(taskId, companyId)
	]);
	const task = taskResult.results?.[0];
	if (!task) return {
		success: false,
		error: "Activity not found"
	};
	const assignedUserName = task.assigned_user_name || null;
	const departmentName = task.department_name || task.assigned_department || null;
	delete task.assigned_user_name;
	delete task.department_name;
	const project = projectResult.results?.[0];
	if (!project) return {
		success: false,
		error: "Parent project not found"
	};
	const predecessors = (predsResult.results || []).map((r) => ({
		task_id: r.task_id,
		task_name: r.task_name,
		task_code: r.task_code,
		status: r.status,
		dependency_type: r.dependency_type,
		lag_days: r.lag_days
	}));
	const successors = (succsResult.results || []).map((r) => ({
		task_id: r.task_id,
		task_name: r.task_name,
		task_code: r.task_code,
		status: r.status,
		dependency_type: r.dependency_type,
		lag_days: r.lag_days
	}));
	const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
	const isOverdue = !!(task.planned_finish && task.planned_finish < today && task.status !== "completed" && task.status !== "skipped");
	let delayDays = null;
	if (task.status === "completed" && task.actual_finish && task.planned_finish) {
		const planned = new Date(task.planned_finish);
		const actual = new Date(task.actual_finish);
		delayDays = Math.round((actual.getTime() - planned.getTime()) / 864e5);
	} else if (isOverdue && task.planned_finish) {
		const planned = new Date(task.planned_finish);
		const todayDate = new Date(today);
		delayDays = Math.round((todayDate.getTime() - planned.getTime()) / 864e5);
	}
	let scheduleVarianceDays = null;
	if (task.planned_start && task.actual_start) {
		const planned = new Date(task.planned_start);
		const actual = new Date(task.actual_start);
		scheduleVarianceDays = Math.round((actual.getTime() - planned.getTime()) / 864e5);
	}
	const activePreds = activePredsResult.results || [];
	const blockingForStart = [];
	for (const pred of activePreds) {
		const depType = pred.dependency_type;
		const predStatus = pred.status;
		const isFinished = predStatus === "completed" || predStatus === "skipped";
		const isStarted = predStatus === "in_progress" || predStatus === "submitted" || isFinished;
		let blocked = false;
		let reason = "";
		switch (depType) {
			case "FS":
				if (!isFinished) {
					blocked = true;
					reason = `Predecessor must be completed before this activity can start (FS dependency)`;
				}
				break;
			case "SS":
				if (!isStarted) {
					blocked = true;
					reason = `Predecessor must be started before this activity can start (SS dependency)`;
				}
				break;
		}
		if (blocked) blockingForStart.push({
			task_id: pred.task_id,
			task_name: pred.task_name,
			task_code: pred.task_code,
			status: predStatus,
			dependency_type: depType,
			lag_days: pred.lag_days || 0,
			reason
		});
	}
	const canStart = blockingForStart.length === 0;
	const blockingPredecessors = blockingForStart.map((bp) => bp.task_name);
	const blockingForCompletion = [];
	for (const pred of activePreds) {
		const depType = pred.dependency_type;
		const predStatus = pred.status;
		const isFinished = predStatus === "completed" || predStatus === "skipped";
		const isStarted = predStatus === "in_progress" || predStatus === "submitted" || isFinished;
		let blocked = false;
		let reason = "";
		switch (depType) {
			case "FF":
				if (!isFinished) {
					blocked = true;
					reason = `Predecessor must be completed before this activity can complete (FF dependency)`;
				}
				break;
			case "SF":
				if (!isStarted) {
					blocked = true;
					reason = `Predecessor must be started before this activity can complete (SF dependency)`;
				}
				break;
			case "FS":
				if (!isFinished) {
					blocked = true;
					reason = `Predecessor must be completed (FS dependency)`;
				}
				break;
		}
		if (blocked) blockingForCompletion.push({
			task_id: pred.task_id,
			task_name: pred.task_name,
			task_code: pred.task_code,
			status: predStatus,
			dependency_type: depType,
			lag_days: pred.lag_days || 0,
			reason
		});
	}
	const canComplete = blockingForCompletion.length === 0;
	return {
		success: true,
		data: {
			task,
			project_name: project.project_name,
			project_number: project.project_number,
			project_status: project.status,
			assigned_user_name: assignedUserName,
			department_name: departmentName,
			predecessors,
			successors,
			is_overdue: isOverdue,
			delay_days: delayDays,
			schedule_variance_days: scheduleVarianceDays,
			can_start: canStart,
			can_complete: canComplete,
			blocking_predecessors: blockingPredecessors,
			blocking_for_completion: blockingForCompletion.map((bp) => bp.task_name),
			allowed_transitions: getAllowedTransitions(task.status)
		}
	};
}
/**
* Update an activity's status with full validation.
* Enforces dependency constraints, validates transition rules, records actual dates,
* records timeline events, recalculates project progress, and triggers schedule
* recalculation when actual dates affect forecast.
*
* Dependency Enforcement Decision:
*   - Starting (→ in_progress): FS predecessors must be complete, SS predecessors must be started
*   - Completing (→ completed): FF predecessors must be complete, SF predecessors must be started, FS predecessors must be complete
*   - Blocking/Skipping/Reopening: No dependency check (manual override by user)
*
* Actual Date Decision:
*   - Start → sets actual_start if not already populated (never overwrites planned_start)
*   - Complete → sets actual_finish if not already populated (never overwrites planned_finish)
*   - Reopen (completed → in_progress) → clears actual_finish, keeps actual_start intact
*   - Reset (→ not_started) → clears actual_start and actual_finish
*
* Schedule Recalculation Triggers:
*   - Activity completed (affects successor forecasts via actual_finish)
*   - Activity started (affects SS/SF successor forecasts via actual_start)
*   - Activity reopened (previously complete, now reverts successor forecasts)
*/
async function updateActivityStatus(db, companyId, userId, input) {
	const task = await db.prepare(`SELECT * FROM project_tasks WHERE id = ? AND company_id = ?`).bind(input.task_id, companyId).first();
	if (!task) return {
		success: false,
		error: "Activity not found"
	};
	const transition = validateStatusTransition(task.status, input.new_status);
	if (!transition.valid) return {
		success: false,
		error: transition.error
	};
	const depBlock = await enforceDependencyConstraints(db, companyId, input.task_id, input.new_status);
	if (depBlock !== null) return depBlock;
	if (input.new_status === "submitted") {
		const { validateEvidenceCompletion } = await import("./activity-evidence-service_BR0_XEhL.mjs").then((n) => n.t);
		const evidenceResult = await validateEvidenceCompletion(db, companyId, input.task_id);
		if (!evidenceResult.is_complete) return {
			success: false,
			error: `Cannot submit: ${evidenceResult.missing.length} required evidence item(s) missing`,
			code: "EVIDENCE_INCOMPLETE",
			missing: evidenceResult.missing
		};
	}
	const now = (/* @__PURE__ */ new Date()).toISOString();
	const today = now.slice(0, 10);
	let actualStart = task.actual_start;
	let actualFinish = task.actual_finish;
	let progressPercentage = task.progress_percentage;
	if (input.new_status === "in_progress" && !task.actual_start) actualStart = today;
	if (input.new_status === "completed") {
		actualFinish = today;
		progressPercentage = 100;
		if (!actualStart) actualStart = today;
	}
	if (task.status === "completed" && input.new_status === "in_progress") {
		actualFinish = null;
		progressPercentage = task.progress_percentage < 100 ? task.progress_percentage : 90;
	}
	if (task.status === "submitted" && input.new_status === "in_progress") {}
	if (input.new_status === "not_started") {
		actualStart = null;
		actualFinish = null;
		progressPercentage = 0;
	}
	await db.prepare(`UPDATE project_tasks
     SET status = ?, actual_start = ?, actual_finish = ?, progress_percentage = ?,
         notes = COALESCE(?, notes), updated_by = ?, updated_at = ?
     WHERE id = ? AND company_id = ?`).bind(input.new_status, actualStart, actualFinish, progressPercentage, input.notes || null, userId, now, input.task_id, companyId).run();
	const userName = (await db.prepare(`SELECT name FROM users WHERE id = ? AND company_id = ?`).bind(userId, companyId).first())?.name || userId;
	await recordTaskStatusEvent(db, companyId, task.project_id, input.task_id, userId, userName, {
		task_name: task.task_name,
		from_status: task.status,
		to_status: input.new_status
	});
	if (input.new_status === "in_progress" && !task.actual_start && actualStart) await recordTimelineEvent(db, companyId, {
		project_id: task.project_id,
		task_id: input.task_id,
		event_type: "task_dates_recorded",
		event_title: `${task.task_name}: Actual Start recorded`,
		event_description: `Actual Start: ${actualStart}`,
		event_data: {
			actual_start: actualStart,
			task_name: task.task_name
		},
		performed_by: userId,
		performed_by_name: userName
	});
	if (input.new_status === "completed" && actualFinish) await recordTimelineEvent(db, companyId, {
		project_id: task.project_id,
		task_id: input.task_id,
		event_type: "task_dates_recorded",
		event_title: `${task.task_name}: Actual Finish recorded`,
		event_description: `Actual Finish: ${actualFinish}`,
		event_data: {
			actual_finish: actualFinish,
			task_name: task.task_name
		},
		performed_by: userId,
		performed_by_name: userName
	});
	await recalculateProjectProgress(db, companyId, task.project_id);
	const scheduleRecalcTriggers = ["completed", "skipped"];
	const wasCompleted = task.status === "completed" && input.new_status !== "completed";
	const wasSkipped = task.status === "skipped" && input.new_status !== "skipped";
	if (scheduleRecalcTriggers.includes(input.new_status) || wasCompleted || wasSkipped) await recalculateProjectSchedule(db, companyId, task.project_id, userId);
	if (input.new_status === "completed" || input.new_status === "skipped") try {
		const { waitUntil } = await import("cloudflare:workers");
		waitUntil((async () => {
			try {
				const { notifyEligibleSuccessors } = await import("./dependency-ready-notification-service_DkTUepcc.mjs");
				await notifyEligibleSuccessors(db, companyId, input.task_id, task.project_id);
			} catch (notifErr) {
				console.error(`[ActivityExecution] Dependency-ready notification failed: ${notifErr.message}`);
			}
		})());
	} catch {
		import("./dependency-ready-notification-service_DkTUepcc.mjs").then(({ notifyEligibleSuccessors }) => notifyEligibleSuccessors(db, companyId, input.task_id, task.project_id)).catch((e) => console.error(`[ActivityExecution] Dependency-ready notification failed: ${e.message}`));
	}
	try {
		const { waitUntil: waitUntilReadiness } = await import("cloudflare:workers");
		waitUntilReadiness((async () => {
			try {
				const { evaluateReadinessAfterMutation } = await import("./milestone-readiness-integration-service_CAzY0Gj8.mjs").then((n) => n.i);
				await evaluateReadinessAfterMutation(db, companyId, task.project_id, userId, userName);
			} catch (readinessErr) {
				console.error(`[ActivityExecution] Readiness integration failed: ${readinessErr.message}`);
			}
		})());
	} catch {
		import("./milestone-readiness-integration-service_CAzY0Gj8.mjs").then((n) => n.i).then(({ evaluateReadinessAfterMutation }) => evaluateReadinessAfterMutation(db, companyId, task.project_id, userId, userName)).catch((e) => console.error(`[ActivityExecution] Readiness integration failed: ${e.message}`));
	}
	try {
		const { waitUntil: waitUntilRisk } = await import("cloudflare:workers");
		waitUntilRisk((async () => {
			try {
				const { triggerRiskEvaluationAfterMutation } = await import("./risk-platform-integration_CqGzsbYf.mjs").then((n) => n.i);
				await triggerRiskEvaluationAfterMutation(db, {
					company_id: companyId,
					project_id: task.project_id,
					task_id: input.task_id,
					triggered_by: userId,
					triggered_by_name: userName,
					trigger_reason: input.new_status === "completed" ? "task_completion" : task.status === "completed" && input.new_status !== "completed" ? "task_reopened" : "task_status_change"
				});
			} catch (riskErr) {
				console.error(`[ActivityExecution] Risk evaluation failed: ${riskErr.message}`);
			}
		})());
	} catch {
		import("./risk-platform-integration_CqGzsbYf.mjs").then((n) => n.i).then(({ triggerRiskEvaluationAfterMutation }) => triggerRiskEvaluationAfterMutation(db, {
			company_id: companyId,
			project_id: task.project_id,
			task_id: input.task_id,
			triggered_by: userId,
			triggered_by_name: userName,
			trigger_reason: input.new_status === "completed" ? "task_completion" : task.status === "completed" && input.new_status !== "completed" ? "task_reopened" : "task_status_change"
		})).catch((e) => console.error(`[ActivityExecution] Risk evaluation failed: ${e.message}`));
	}
	if (input.new_status === "submitted" && task.requires_approval === 1) try {
		const { createApprovalRequest } = await import("./activity-approval-service_CP80k-9G.mjs").then((n) => n.t);
		const approvalResult = await createApprovalRequest(db, companyId, {
			project_id: task.project_id,
			task_id: input.task_id,
			requested_by: userId
		});
		if (!approvalResult.success) console.error(`[ActivityExecution] Automatic approval creation returned error: ${approvalResult.error}`);
	} catch (approvalErr) {
		console.error(`[ActivityExecution] Automatic approval creation failed: ${approvalErr.message}`);
	}
	return {
		success: true,
		data: await db.prepare(`SELECT * FROM project_tasks WHERE id = ? AND company_id = ?`).bind(input.task_id, companyId).first()
	};
}
/**
* Update activity progress percentage.
* Validates range (0-100), enforces dependency constraints, records timeline events.
*
* Progress Rules:
*   - 0–100 integer validation
*   - Progress > 0 on a not_started activity auto-starts it (with dependency check)
*   - Progress = 100 does NOT auto-complete the activity (prefer explicit completion)
*   - Progress < 100 on a completed activity reverts to in_progress
*   - Cannot update progress on skipped/blocked tasks
*   - Starting via progress sets Actual Start if not already populated
*/
async function updateActivityProgress(db, companyId, userId, input) {
	if (input.progress_percentage < 0 || input.progress_percentage > 100) return {
		success: false,
		error: "Progress must be between 0 and 100"
	};
	if (!Number.isInteger(input.progress_percentage)) return {
		success: false,
		error: "Progress must be a whole number"
	};
	const task = await db.prepare(`SELECT * FROM project_tasks WHERE id = ? AND company_id = ?`).bind(input.task_id, companyId).first();
	if (!task) return {
		success: false,
		error: "Activity not found"
	};
	if (task.status === "skipped" || task.status === "blocked") return {
		success: false,
		error: `Cannot update progress on ${task.status} activities`
	};
	const now = (/* @__PURE__ */ new Date()).toISOString();
	const today = now.slice(0, 10);
	let newStatus = task.status;
	let actualStart = task.actual_start;
	let actualFinish = task.actual_finish;
	if (input.progress_percentage > 0 && task.status === "not_started") {
		const depBlock = await enforceDependencyConstraints(db, companyId, input.task_id, "in_progress");
		if (depBlock !== null) return depBlock;
		newStatus = "in_progress";
		if (!actualStart) actualStart = today;
	}
	if (input.progress_percentage < 100 && task.status === "completed") {
		newStatus = "in_progress";
		actualFinish = null;
	}
	await db.prepare(`UPDATE project_tasks
     SET progress_percentage = ?, status = ?, actual_start = ?, actual_finish = ?,
         updated_by = ?, updated_at = ?
     WHERE id = ? AND company_id = ?`).bind(input.progress_percentage, newStatus, actualStart, actualFinish, userId, now, input.task_id, companyId).run();
	const userName = (await db.prepare(`SELECT name FROM users WHERE id = ? AND company_id = ?`).bind(userId, companyId).first())?.name || userId;
	await recordTimelineEvent(db, companyId, {
		project_id: task.project_id,
		task_id: input.task_id,
		event_type: "task_progress_updated",
		event_title: `${task.task_name}: Progress updated to ${input.progress_percentage}%`,
		event_description: `Progress: ${task.progress_percentage}% → ${input.progress_percentage}%`,
		event_data: {
			task_name: task.task_name,
			from_progress: task.progress_percentage,
			to_progress: input.progress_percentage
		},
		performed_by: userId,
		performed_by_name: userName
	});
	if (newStatus !== task.status) await recordTaskStatusEvent(db, companyId, task.project_id, input.task_id, userId, userName, {
		task_name: task.task_name,
		from_status: task.status,
		to_status: newStatus
	});
	await recalculateProjectProgress(db, companyId, task.project_id);
	return {
		success: true,
		data: await db.prepare(`SELECT * FROM project_tasks WHERE id = ? AND company_id = ?`).bind(input.task_id, companyId).first()
	};
}
/**
* Update activity department and/or user assignment.
*
* Delegates ownership mutation to reassignActivity() from the ownership service
* to ensure ALL ownership fields (assigned_user_id, assigned_department_id,
* assigned_department, assignment_source, assignment_status) are updated atomically
* and consistently.
*
* reassignActivity() also handles:
*   - Assignment history recording
*   - Notification dispatch (Phase 8.5)
*   - Department name resolution
*   - Audit logging
*
* This function adds:
*   - Skipped activity guard
*   - User validation (users table)
*   - Same-user no-op detection (skip if no meaningful change)
*   - Department-only change passthrough
*
* INVARIANT: After this function returns successfully, the ownership state in
* project_tasks is fully consistent (all five fields agree).
*/
async function updateActivityAssignment(db, companyId, userId, input) {
	const task = await db.prepare(`SELECT * FROM project_tasks WHERE id = ? AND company_id = ?`).bind(input.task_id, companyId).first();
	if (!task) return {
		success: false,
		error: "Activity not found"
	};
	if (task.status === "skipped") return {
		success: false,
		error: "Cannot assign skipped activities"
	};
	if (input.assigned_user_id !== void 0 && input.assigned_user_id !== null) {
		if (!await db.prepare(`SELECT id FROM users WHERE id = ? AND company_id = ?`).bind(input.assigned_user_id, companyId).first()) return {
			success: false,
			error: "Assigned user not found in this workspace"
		};
	}
	let newDepartmentId = void 0;
	if (input.assigned_department_id !== void 0) newDepartmentId = input.assigned_department_id;
	else if (input.assigned_department !== void 0) if (input.assigned_department === null || input.assigned_department === "") newDepartmentId = null;
	else newDepartmentId = (await db.prepare(`SELECT id FROM departments WHERE department_name = ? AND company_id = ?`).bind(input.assigned_department, companyId).first())?.id ?? task.assigned_department_id;
	const currentUserId = task.assigned_user_id || null;
	const newUserId = input.assigned_user_id !== void 0 ? input.assigned_user_id || null : currentUserId;
	const currentDeptId = task.assigned_department_id || null;
	const finalDeptId = newDepartmentId !== void 0 ? newDepartmentId || null : currentDeptId;
	if (!(currentUserId !== newUserId) && !(currentDeptId !== finalDeptId)) return {
		success: true,
		data: await db.prepare(`SELECT * FROM project_tasks WHERE id = ? AND company_id = ?`).bind(input.task_id, companyId).first()
	};
	const reassignResult = await reassignActivity(db, companyId, {
		task_id: input.task_id,
		new_department_id: newDepartmentId !== void 0 ? finalDeptId : void 0,
		new_user_id: input.assigned_user_id !== void 0 ? newUserId : void 0,
		reason: "Updated via activity execution interface",
		performed_by: userId
	});
	if (!reassignResult.success) return {
		success: false,
		error: reassignResult.error
	};
	return {
		success: true,
		data: await db.prepare(`SELECT * FROM project_tasks WHERE id = ? AND company_id = ?`).bind(input.task_id, companyId).first()
	};
}
/**
* Record or update actual start/finish dates for an activity.
* Validates date logic (start <= finish, proper format).
*/
async function recordActivityDates(db, companyId, userId, input) {
	const task = await db.prepare(`SELECT * FROM project_tasks WHERE id = ? AND company_id = ?`).bind(input.task_id, companyId).first();
	if (!task) return {
		success: false,
		error: "Activity not found"
	};
	const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
	if (input.actual_start !== void 0 && input.actual_start !== null) {
		if (!dateRegex.test(input.actual_start)) return {
			success: false,
			error: "Invalid actual_start date format. Use YYYY-MM-DD."
		};
		if (isNaN(new Date(input.actual_start).getTime())) return {
			success: false,
			error: "Invalid actual_start date value"
		};
	}
	if (input.actual_finish !== void 0 && input.actual_finish !== null) {
		if (!dateRegex.test(input.actual_finish)) return {
			success: false,
			error: "Invalid actual_finish date format. Use YYYY-MM-DD."
		};
		if (isNaN(new Date(input.actual_finish).getTime())) return {
			success: false,
			error: "Invalid actual_finish date value"
		};
	}
	const effectiveStart = input.actual_start !== void 0 ? input.actual_start : task.actual_start;
	const effectiveFinish = input.actual_finish !== void 0 ? input.actual_finish : task.actual_finish;
	if (effectiveStart && effectiveFinish && effectiveStart > effectiveFinish) return {
		success: false,
		error: "Actual start date must be on or before actual finish date"
	};
	const now = (/* @__PURE__ */ new Date()).toISOString();
	const updates = ["updated_by = ?", "updated_at = ?"];
	const params = [userId, now];
	if (input.actual_start !== void 0) {
		updates.push("actual_start = ?");
		params.push(input.actual_start);
	}
	if (input.actual_finish !== void 0) {
		updates.push("actual_finish = ?");
		params.push(input.actual_finish);
	}
	if (input.actual_start && task.status === "not_started") {
		updates.push("status = ?");
		params.push("in_progress");
	}
	if (input.actual_finish && task.status !== "completed") {
		updates.push("status = ?");
		params.push("completed");
		updates.push("progress_percentage = ?");
		params.push(100);
	}
	params.push(input.task_id, companyId);
	await db.prepare(`UPDATE project_tasks SET ${updates.join(", ")} WHERE id = ? AND company_id = ?`).bind(...params).run();
	await recalculateProjectProgress(db, companyId, task.project_id);
	return {
		success: true,
		data: await db.prepare(`SELECT * FROM project_tasks WHERE id = ? AND company_id = ?`).bind(input.task_id, companyId).first()
	};
}
/**
* Recalculate overall project progress from task completion data.
* Updates projects table with new totals and percentage.
*/
async function recalculateProjectProgress(db, companyId, projectId) {
	const result = await db.prepare(`SELECT
       COUNT(*) as total,
       SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed,
       ROUND(AVG(progress_percentage)) as avg_progress
     FROM project_tasks
     WHERE project_id = ? AND company_id = ?`).bind(projectId, companyId).first();
	if (!result) return;
	const progressPercentage = result.total > 0 ? Math.round(result.completed / result.total * 100) : 0;
	let statusUpdate = "";
	const statusParams = [];
	if (result.total > 0 && result.completed === result.total) {
		statusUpdate = ", status = 'completed', actual_end_date = ?";
		statusParams.push((/* @__PURE__ */ new Date()).toISOString().slice(0, 10));
	}
	await db.prepare(`UPDATE projects
     SET progress_percentage = ?, total_tasks = ?, completed_tasks = ?,
         updated_at = datetime('now')${statusUpdate}
     WHERE id = ? AND company_id = ?`).bind(progressPercentage, result.total, result.completed, ...statusParams, projectId, companyId).run();
}
/**
* Comprehensive validation for activity mutations.
* Returns array of validation errors (empty = valid).
*/
function validateActivityOperation(operation, input, task) {
	const errors = [];
	if (!input.task_id) {
		errors.push({
			code: "missing_task_id",
			field: "task_id",
			message: "Task ID is required"
		});
		return errors;
	}
	switch (operation) {
		case "status":
			if (!input.new_status) errors.push({
				code: "missing_status",
				field: "new_status",
				message: "New status is required"
			});
			else if (![
				"not_started",
				"in_progress",
				"submitted",
				"completed",
				"skipped",
				"blocked"
			].includes(input.new_status)) errors.push({
				code: "invalid_status",
				field: "new_status",
				message: "Invalid status value"
			});
			break;
		case "progress":
			if (input.progress_percentage === void 0 || input.progress_percentage === null) errors.push({
				code: "missing_progress",
				field: "progress_percentage",
				message: "Progress percentage is required"
			});
			else if (typeof input.progress_percentage !== "number") errors.push({
				code: "invalid_progress_type",
				field: "progress_percentage",
				message: "Progress must be a number"
			});
			else if (input.progress_percentage < 0 || input.progress_percentage > 100) errors.push({
				code: "progress_out_of_range",
				field: "progress_percentage",
				message: "Progress must be between 0 and 100"
			});
			else if (!Number.isInteger(input.progress_percentage)) errors.push({
				code: "progress_not_integer",
				field: "progress_percentage",
				message: "Progress must be a whole number"
			});
			break;
		case "assignment":
			if (input.assigned_department === void 0 && input.assigned_user_id === void 0 && input.assigned_department_id === void 0) errors.push({
				code: "no_assignment_fields",
				field: null,
				message: "At least one of assigned_department, assigned_department_id, or assigned_user_id is required"
			});
			break;
		case "dates":
			if (input.actual_start === void 0 && input.actual_finish === void 0) errors.push({
				code: "no_date_fields",
				field: null,
				message: "At least one of actual_start or actual_finish is required"
			});
			break;
	}
	return errors;
}
/**
* Get a quick summary of activity stats for a project (for grid header).
*/
async function getActivitiesSummary(db, companyId, projectId) {
	const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
	const result = await db.prepare(`SELECT
       COUNT(*) as total,
       SUM(CASE WHEN status = 'not_started' THEN 1 ELSE 0 END) as not_started,
       SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) as in_progress,
       SUM(CASE WHEN status = 'submitted' THEN 1 ELSE 0 END) as submitted,
       SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed,
       SUM(CASE WHEN status = 'skipped' THEN 1 ELSE 0 END) as skipped,
       SUM(CASE WHEN status = 'blocked' THEN 1 ELSE 0 END) as blocked,
       SUM(CASE WHEN priority = 'low' THEN 1 ELSE 0 END) as p_low,
       SUM(CASE WHEN priority = 'medium' THEN 1 ELSE 0 END) as p_medium,
       SUM(CASE WHEN priority = 'high' THEN 1 ELSE 0 END) as p_high,
       SUM(CASE WHEN priority = 'critical' THEN 1 ELSE 0 END) as p_critical,
       SUM(CASE WHEN planned_finish < '${today}' AND status NOT IN ('completed','skipped') THEN 1 ELSE 0 END) as overdue,
       SUM(CASE WHEN assigned_department IS NULL AND assigned_user_id IS NULL THEN 1 ELSE 0 END) as unassigned,
       SUM(CASE WHEN is_critical = 1 THEN 1 ELSE 0 END) as critical
     FROM project_tasks
     WHERE project_id = ? AND company_id = ?`).bind(projectId, companyId).first();
	if (!result) return {
		success: false,
		error: "Project not found"
	};
	return {
		success: true,
		data: {
			total: result.total || 0,
			by_status: {
				not_started: result.not_started || 0,
				in_progress: result.in_progress || 0,
				submitted: result.submitted || 0,
				completed: result.completed || 0,
				skipped: result.skipped || 0,
				blocked: result.blocked || 0
			},
			by_priority: {
				low: result.p_low || 0,
				medium: result.p_medium || 0,
				high: result.p_high || 0,
				critical: result.p_critical || 0
			},
			overdue: result.overdue || 0,
			unassigned: result.unassigned || 0,
			critical: result.critical || 0
		}
	};
}
//#endregion
export { recordActivityDates as a, updateActivityStatus as c, listActivities as i, validateActivityOperation as l, getActivityDetail as n, updateActivityAssignment as o, getAllowedTransitions as r, updateActivityProgress as s, getActivitiesSummary as t };
