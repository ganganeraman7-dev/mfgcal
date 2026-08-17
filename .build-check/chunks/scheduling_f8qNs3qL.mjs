globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { c as isOwnerOrAdmin } from "./rbac_3zVccNoL.mjs";
import { a as isWorkingDay } from "./calendar-calculation-engine_C1Qa-qCq.mjs";
import { i as topologicalSort, t as buildGraphFromData } from "./dependency-graph_CprdKplO.mjs";
import { a as recalculateSchedule, i as generateSchedule, n as calculateCriticalPath, r as forwardSchedule, t as backwardSchedule } from "./scheduling-engine_CxzPH2bn.mjs";
import { r as logAudit } from "./audit_BpYC0cKo.mjs";
import { env } from "cloudflare:workers";
//#region src/lib/scheduling/schedule-validator.ts
/**
* Validate a schedule configuration before generation.
* Detects errors (blocking) and warnings (advisory).
*
* @param db - Database connection (for calendar checks)
* @param calendarId - Calendar to validate against
* @param tasks - Tasks to validate
* @param dependencies - Dependencies to validate
* @param startDate - Optional start date to validate
* @param deadline - Optional deadline to validate
* @returns Structured validation result
*/
async function validateSchedule(db, calendarId, tasks, dependencies, startDate, deadline) {
	const errors = [];
	const warnings = [];
	if (!tasks || tasks.length === 0) {
		errors.push({
			type: "no_tasks",
			message: "No tasks provided. At least one task is required for scheduling."
		});
		return buildResult(errors, warnings, 0, 0);
	}
	const taskIds = /* @__PURE__ */ new Set();
	for (const task of tasks) {
		taskIds.add(task.id);
		if (task.duration < 0) errors.push({
			type: "negative_duration",
			message: `Task "${task.name}" has a negative duration (${task.duration} days).`,
			task_ids: [task.id]
		});
		if (task.duration === 0 && !task.is_milestone) warnings.push({
			type: "zero_duration_non_milestone",
			message: `Task "${task.name}" has zero duration but is not marked as a milestone.`,
			task_ids: [task.id]
		});
		if (task.duration > 180) warnings.push({
			type: "excessive_duration",
			message: `Task "${task.name}" has a very long duration (${task.duration} days). Consider breaking into smaller tasks.`,
			task_ids: [task.id]
		});
	}
	const depPairs = /* @__PURE__ */ new Set();
	for (const dep of dependencies) {
		if (dep.predecessor_id === dep.successor_id) {
			errors.push({
				type: "self_dependency",
				message: `Dependency references the same task as both predecessor and successor: ${dep.predecessor_id}`,
				task_ids: [dep.predecessor_id],
				dependency_ids: [dep.id]
			});
			continue;
		}
		if (!taskIds.has(dep.predecessor_id)) errors.push({
			type: "missing_predecessor",
			message: `Dependency references non-existent predecessor task: ${dep.predecessor_id}`,
			task_ids: [dep.predecessor_id],
			dependency_ids: [dep.id]
		});
		if (!taskIds.has(dep.successor_id)) errors.push({
			type: "missing_successor",
			message: `Dependency references non-existent successor task: ${dep.successor_id}`,
			task_ids: [dep.successor_id],
			dependency_ids: [dep.id]
		});
		const pairKey = `${dep.predecessor_id}→${dep.successor_id}`;
		if (depPairs.has(pairKey)) errors.push({
			type: "duplicate_dependency",
			message: `Duplicate dependency: ${dep.predecessor_id} → ${dep.successor_id}`,
			task_ids: [dep.predecessor_id, dep.successor_id],
			dependency_ids: [dep.id]
		});
		depPairs.add(pairKey);
		if (Math.abs(dep.lag_days) > 60) warnings.push({
			type: "large_lag",
			message: `Dependency has a large lag value (${dep.lag_days} days): ${dep.predecessor_id} → ${dep.successor_id}`,
			task_ids: [dep.predecessor_id, dep.successor_id]
		});
		if (dep.lag_days < 0 && dep.type === "FS") {
			const predTask = tasks.find((t) => t.id === dep.predecessor_id);
			if (predTask && Math.abs(dep.lag_days) > predTask.duration) warnings.push({
				type: "negative_lag_exceeds_duration",
				message: `Lead time (${Math.abs(dep.lag_days)} days) exceeds predecessor duration (${predTask.duration} days) on FS dependency: ${dep.predecessor_id} → ${dep.successor_id}. This may produce an impossible schedule.`,
				task_ids: [dep.predecessor_id, dep.successor_id]
			});
		}
	}
	const depRecords = dependencies.filter((d) => taskIds.has(d.predecessor_id) && taskIds.has(d.successor_id)).map((d) => ({
		id: d.id,
		company_id: "",
		project_template_id: "",
		predecessor_task_id: d.predecessor_id,
		successor_task_id: d.successor_id,
		dependency_type: d.type,
		lag_days: d.lag_days,
		is_active: 1,
		created_by: "",
		updated_by: "",
		created_at: "",
		updated_at: ""
	}));
	const sortResult = topologicalSort(buildGraphFromData([...taskIds], depRecords));
	if (!sortResult.success) errors.push({
		type: "circular_dependency",
		message: `Circular dependency detected: ${(sortResult.cycle || []).join(" → ")}`,
		task_ids: sortResult.cycle
	});
	if (sortResult.success && dependencies.length > 0) {
		const disconnected = findDisconnectedTasks(tasks, dependencies);
		if (disconnected.length > 0) warnings.push({
			type: "isolated_task",
			message: `${disconnected.length} task(s) have no dependencies (isolated): ${disconnected.map((t) => t.name).join(", ")}`,
			task_ids: disconnected.map((t) => t.id)
		});
	}
	if (dependencies.length === 0 && tasks.length > 1) warnings.push({
		type: "no_dependencies",
		message: "No dependencies defined. All tasks will be scheduled to start on the same day."
	});
	if (calendarId) {
		const calResult = await isWorkingDay(db, calendarId, startDate || "2026-01-05");
		if (!calResult.success) errors.push({
			type: "calendar_not_found",
			message: `Calendar not found or misconfigured: ${calResult.error}`
		});
	}
	if (startDate && !isValidDate(startDate)) errors.push({
		type: "invalid_date",
		message: `Invalid start date format: ${startDate}. Expected YYYY-MM-DD.`
	});
	if (deadline && !isValidDate(deadline)) errors.push({
		type: "invalid_date",
		message: `Invalid deadline format: ${deadline}. Expected YYYY-MM-DD.`
	});
	if (startDate && deadline && startDate > deadline) errors.push({
		type: "impossible_schedule",
		message: `Start date (${startDate}) is after deadline (${deadline}). Schedule is impossible.`
	});
	return buildResult(errors, warnings, tasks.length, dependencies.length);
}
/**
* Find tasks that have zero incoming AND zero outgoing dependencies.
* These are "isolated" tasks that won't be affected by the dependency graph.
*/
function findDisconnectedTasks(tasks, dependencies) {
	const connected = /* @__PURE__ */ new Set();
	for (const dep of dependencies) {
		connected.add(dep.predecessor_id);
		connected.add(dep.successor_id);
	}
	return tasks.filter((t) => !connected.has(t.id));
}
/**
* Validate date format (YYYY-MM-DD) and calendar validity.
*/
function isValidDate(dateStr) {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
	const [year, month, day] = dateStr.split("-").map(Number);
	const d = new Date(Date.UTC(year, month - 1, day));
	return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}
/**
* Build the final validation result.
*/
function buildResult(errors, warnings, tasksValidated, dependenciesValidated) {
	const summary = {
		total_errors: errors.length,
		total_warnings: warnings.length,
		tasks_validated: tasksValidated,
		dependencies_validated: dependenciesValidated
	};
	return {
		valid: errors.length === 0,
		errors,
		warnings,
		summary
	};
}
//#endregion
//#region src/pages/workspace/api/scheduling.ts
/**
* Scheduling Engine — REST API Endpoint
*
* Phase 3: Scheduling calculation API.
* Supports POST-based operations for schedule generation, validation,
* forward/backward scheduling, critical path analysis, and project summary.
*
* All operations require admin permissions.
* Company-scoped — all queries are isolated by company_id.
*
* This endpoint ONLY calculates schedules. It does NOT:
*   - Persist schedule data
*   - Track project execution
*   - Manage resources or assignments
*   - Modify any existing data
*
* All operations are read-only calculations (except audit of generation events).
*/
var scheduling_exports = /* @__PURE__ */ __exportAll({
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
	if (!isOwnerOrAdmin(user.access_type || user.role)) return json({ error: "Forbidden. Admin access required." }, 403);
	if (url.searchParams.get("info") !== null) return json({
		success: true,
		data: {
			engine: "Scheduling Engine",
			version: "1.0",
			capabilities: [
				"forward_scheduling",
				"backward_scheduling",
				"critical_path",
				"schedule_validation",
				"recalculation"
			],
			dependency_types: [
				"FS",
				"SS",
				"FF",
				"SF"
			],
			limits: {
				max_tasks: 1e3,
				max_dependencies: 5e3,
				max_duration_days: 3650,
				max_lag_days: 365
			}
		}
	});
	return json({ error: "Use ?info for engine info, or POST for schedule operations." }, 400);
};
var POST = async ({ locals, request, url }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	if (!isOwnerOrAdmin(user.access_type || user.role)) return json({ error: "Forbidden. Admin access required." }, 403);
	const db = env.DB;
	const companyId = user.company_id;
	let body;
	try {
		body = await request.json();
	} catch {
		return json({ error: "Invalid JSON body." }, 400);
	}
	const action = body.action;
	if (!action) return json({ error: "Missing \"action\" field. Supported: generate, validate, forward, backward, critical_path, recalculate" }, 400);
	switch (action) {
		case "generate": return handleGenerate(db, companyId, user, body);
		case "validate": return handleValidate(db, body);
		case "forward": return handleForward(db, body);
		case "backward": return handleBackward(db, body);
		case "critical_path": return handleCriticalPath(body);
		case "recalculate": return handleRecalculate(db, body);
		default: return json({ error: `Unknown action: "${action}". Supported: generate, validate, forward, backward, critical_path, recalculate` }, 400);
	}
};
async function handleGenerate(db, companyId, user, body) {
	const { calendar_id, tasks, dependencies, start_date, deadline, template_id } = body;
	if (!calendar_id || typeof calendar_id !== "string") return json({ error: "calendar_id is required." }, 400);
	if (!tasks || !Array.isArray(tasks) || tasks.length === 0) return json({ error: "tasks array is required and must not be empty." }, 400);
	if (!start_date || typeof start_date !== "string") return json({ error: "start_date is required (YYYY-MM-DD)." }, 400);
	const input = {
		template_id: template_id || "",
		company_id: companyId,
		calendar_id,
		tasks,
		dependencies: dependencies || [],
		start_date,
		deadline
	};
	const result = await generateSchedule(db, input);
	if (result.success && result.data) await logAudit(db, {
		userId: user.id,
		userEmail: user.email,
		action: "schedule.generated",
		entityType: "schedule",
		entityId: input.template_id || void 0,
		newValue: {
			template_id: input.template_id,
			calendar_id: input.calendar_id,
			start_date: input.start_date,
			deadline: input.deadline,
			tasks_count: input.tasks.length,
			dependencies_count: input.dependencies.length,
			critical_path_length: result.data.critical_path.length
		}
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
async function handleValidate(db, body) {
	const { calendar_id, tasks, dependencies, start_date, deadline } = body;
	if (!calendar_id || typeof calendar_id !== "string") return json({ error: "calendar_id is required." }, 400);
	return json({
		success: true,
		data: await validateSchedule(db, calendar_id, tasks || [], dependencies || [], start_date, deadline)
	});
}
async function handleForward(db, body) {
	const { calendar_id, tasks, dependencies, start_date } = body;
	if (!calendar_id || typeof calendar_id !== "string") return json({ error: "calendar_id is required." }, 400);
	if (!tasks || !Array.isArray(tasks) || tasks.length === 0) return json({ error: "tasks array is required and must not be empty." }, 400);
	if (!start_date || typeof start_date !== "string") return json({ error: "start_date is required (YYYY-MM-DD)." }, 400);
	const result = await forwardSchedule(db, {
		calendar_id,
		tasks,
		dependencies: dependencies || [],
		start_date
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
async function handleBackward(db, body) {
	const { calendar_id, tasks, dependencies, deadline } = body;
	if (!calendar_id || typeof calendar_id !== "string") return json({ error: "calendar_id is required." }, 400);
	if (!tasks || !Array.isArray(tasks) || tasks.length === 0) return json({ error: "tasks array is required and must not be empty." }, 400);
	if (!deadline || typeof deadline !== "string") return json({ error: "deadline is required (YYYY-MM-DD)." }, 400);
	const result = await backwardSchedule(db, {
		calendar_id,
		tasks,
		dependencies: dependencies || [],
		deadline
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
function handleCriticalPath(body) {
	const { tasks, dependencies } = body;
	if (!tasks || !Array.isArray(tasks) || tasks.length === 0) return json({ error: "tasks array is required and must not be empty." }, 400);
	const result = calculateCriticalPath(tasks, dependencies || []);
	if (!result.success) return json({
		success: false,
		error: result.error
	}, 400);
	return json({
		success: true,
		data: result.data
	});
}
async function handleRecalculate(db, body) {
	const { calendar_id, tasks, dependencies, start_date, deadline } = body;
	if (!calendar_id || typeof calendar_id !== "string") return json({ error: "calendar_id is required." }, 400);
	if (!tasks || !Array.isArray(tasks) || tasks.length === 0) return json({ error: "tasks array is required and must not be empty." }, 400);
	if (!start_date && !deadline) return json({ error: "Either start_date or deadline is required." }, 400);
	const result = await recalculateSchedule(db, {
		calendar_id,
		tasks,
		dependencies: dependencies || [],
		start_date: start_date || "",
		deadline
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
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/scheduling@_@ts
var page = () => scheduling_exports;
//#endregion
export { page };
