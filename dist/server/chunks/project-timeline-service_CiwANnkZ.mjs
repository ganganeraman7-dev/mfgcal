globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
//#region src/lib/project-instance/project-timeline-service.ts
var project_timeline_service_exports = /* @__PURE__ */ __exportAll({
	getActivityTimeline: () => getActivityTimeline,
	getTimelineEventCounts: () => getTimelineEventCounts,
	listTimelineEvents: () => listTimelineEvents,
	recordDependencyEvent: () => recordDependencyEvent,
	recordScheduleEvent: () => recordScheduleEvent,
	recordTaskStatusEvent: () => recordTaskStatusEvent,
	recordTimelineEvent: () => recordTimelineEvent
});
/**
* Record a single timeline event.
*
* @param db - D1 database connection
* @param companyId - Company isolation
* @param input - Event details
* @returns The created event record
*/
async function recordTimelineEvent(db, companyId, input) {
	const id = generateId();
	const nowStr = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	const eventDataStr = input.event_data ? JSON.stringify(input.event_data) : null;
	await db.prepare(`INSERT INTO project_timeline_events
       (id, company_id, project_id, task_id, event_type, event_title, event_description, event_data, performed_by, performed_by_name, performed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(id, companyId, input.project_id, input.task_id || null, input.event_type, input.event_title, input.event_description || null, eventDataStr, input.performed_by, input.performed_by_name || null, nowStr).run();
	return {
		success: true,
		data: {
			id,
			project_id: input.project_id,
			task_id: input.task_id || null,
			event_type: input.event_type,
			event_title: input.event_title,
			event_description: input.event_description || null,
			event_data: input.event_data || null,
			performed_by: input.performed_by,
			performed_by_name: input.performed_by_name || null,
			performed_at: nowStr
		}
	};
}
/**
* List timeline events for a project with filtering and pagination.
*
* @param db - D1 database connection
* @param companyId - Company isolation
* @param projectId - The project
* @param options - Filtering and pagination options
* @returns Paginated list of timeline events
*/
async function listTimelineEvents(db, companyId, projectId, options = {}) {
	const page = options.page || 1;
	const perPage = options.per_page || 25;
	const offset = (page - 1) * perPage;
	let whereClause = "WHERE e.project_id = ? AND e.company_id = ?";
	const params = [projectId, companyId];
	if (options.event_type) if (Array.isArray(options.event_type)) {
		const placeholders = options.event_type.map(() => "?").join(",");
		whereClause += ` AND e.event_type IN (${placeholders})`;
		params.push(...options.event_type);
	} else {
		whereClause += " AND e.event_type = ?";
		params.push(options.event_type);
	}
	if (options.task_id) {
		whereClause += " AND e.task_id = ?";
		params.push(options.task_id);
	}
	if (options.from_date) {
		whereClause += " AND e.performed_at >= ?";
		params.push(options.from_date);
	}
	if (options.to_date) {
		whereClause += " AND e.performed_at <= ?";
		params.push(options.to_date + " 23:59:59");
	}
	if (options.performed_by) {
		whereClause += " AND e.performed_by = ?";
		params.push(options.performed_by);
	}
	const countQuery = `SELECT COUNT(*) as cnt FROM project_timeline_events e ${whereClause}`;
	const total = (await db.prepare(countQuery).bind(...params).first())?.cnt || 0;
	const dataQuery = `
    SELECT e.id, e.project_id, e.task_id, e.event_type, e.event_title,
           e.event_description, e.event_data, e.performed_by, e.performed_by_name, e.performed_at
    FROM project_timeline_events e
    ${whereClause}
    ORDER BY e.performed_at DESC
    LIMIT ? OFFSET ?
  `;
	return {
		success: true,
		data: {
			items: ((await db.prepare(dataQuery).bind(...params, perPage, offset).all()).results || []).map((row) => ({
				id: row.id,
				project_id: row.project_id,
				task_id: row.task_id,
				event_type: row.event_type,
				event_title: row.event_title,
				event_description: row.event_description,
				event_data: row.event_data ? JSON.parse(row.event_data) : null,
				performed_by: row.performed_by,
				performed_by_name: row.performed_by_name,
				performed_at: row.performed_at
			})),
			total,
			page,
			per_page: perPage,
			total_pages: Math.ceil(total / perPage)
		}
	};
}
/**
* Get activity-level timeline (events for a specific task).
*
* @param db - D1 database connection
* @param companyId - Company isolation
* @param projectId - The project
* @param taskId - The specific task
* @param limit - Maximum events to return (default 50)
* @returns Task-level events in chronological order
*/
async function getActivityTimeline(db, companyId, projectId, taskId, limit = 50) {
	return {
		success: true,
		data: ((await db.prepare(`SELECT id, project_id, task_id, event_type, event_title,
            event_description, event_data, performed_by, performed_by_name, performed_at
     FROM project_timeline_events
     WHERE project_id = ? AND company_id = ? AND task_id = ?
     ORDER BY performed_at DESC
     LIMIT ?`).bind(projectId, companyId, taskId, limit).all()).results || []).map((row) => ({
			id: row.id,
			project_id: row.project_id,
			task_id: row.task_id,
			event_type: row.event_type,
			event_title: row.event_title,
			event_description: row.event_description,
			event_data: row.event_data ? JSON.parse(row.event_data) : null,
			performed_by: row.performed_by,
			performed_by_name: row.performed_by_name,
			performed_at: row.performed_at
		}))
	};
}
/**
* Get event counts by type for a project (for summary/dashboard).
*
* @param db - D1 database connection
* @param companyId - Company isolation
* @param projectId - The project
* @returns Event count per type
*/
async function getTimelineEventCounts(db, companyId, projectId) {
	const rows = await db.prepare(`SELECT event_type, COUNT(*) as cnt
     FROM project_timeline_events
     WHERE project_id = ? AND company_id = ?
     GROUP BY event_type`).bind(projectId, companyId).all();
	const counts = {};
	for (const row of rows.results || []) counts[row.event_type] = row.cnt;
	return {
		success: true,
		data: counts
	};
}
/**
* Record a schedule recalculation event.
*/
async function recordScheduleEvent(db, companyId, projectId, userId, userName, data) {
	await recordTimelineEvent(db, companyId, {
		project_id: projectId,
		event_type: "schedule_recalculated",
		event_title: `Schedule recalculated (v${data.version})`,
		event_description: `${data.tasks_updated} tasks updated. Triggered by: ${data.trigger}`,
		event_data: data,
		performed_by: userId,
		performed_by_name: userName
	});
}
/**
* Record a dependency change event.
*/
async function recordDependencyEvent(db, companyId, projectId, userId, userName, action, data) {
	await recordTimelineEvent(db, companyId, {
		project_id: projectId,
		event_type: action,
		event_title: {
			dependency_added: `Dependency added: ${data.predecessor_name} → ${data.successor_name}`,
			dependency_removed: `Dependency removed: ${data.predecessor_name} → ${data.successor_name}`,
			dependency_updated: `Dependency updated: ${data.predecessor_name} → ${data.successor_name}`
		}[action],
		event_description: `Type: ${data.type}${data.lag ? `, Lag: ${data.lag} days` : ""}`,
		event_data: data,
		performed_by: userId,
		performed_by_name: userName
	});
}
/**
* Record a task status change event.
*/
async function recordTaskStatusEvent(db, companyId, projectId, taskId, userId, userName, data) {
	let eventType = "task_status_changed";
	if (data.to_status === "in_progress") eventType = "task_started";
	if (data.to_status === "completed") eventType = "task_completed";
	if (data.to_status === "blocked") eventType = "task_blocked";
	await recordTimelineEvent(db, companyId, {
		project_id: projectId,
		task_id: taskId,
		event_type: eventType,
		event_title: `${data.task_name}: ${data.from_status} → ${data.to_status}`,
		event_data: data,
		performed_by: userId,
		performed_by_name: userName
	});
}
function generateId() {
	const bytes = crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(21));
	return Array.from(bytes).map((b) => b.toString(36)).join("").slice(0, 21);
}
//#endregion
export { recordDependencyEvent as a, recordTimelineEvent as c, project_timeline_service_exports as i, getTimelineEventCounts as n, recordScheduleEvent as o, listTimelineEvents as r, recordTaskStatusEvent as s, getActivityTimeline as t };
