globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { n as canModifyScheduleConstraint } from "./scheduling-authorization_BdIvBJDQ.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/api/activity-workspace.ts
/**
* Activity Execution Workspace — REST API Endpoint
*
* Phase 10.7: Activity Execution Workspace
* Phase 11.3C-1: Scheduling Controls UI (adds scheduling data + authorization)
*
* Endpoints:
*   GET ?task_id=<id> — Full workspace data for a single activity (optimized single request)
*
* Loads ALL data needed for the Activity Execution Workspace page:
* - Activity detail with project context (single JOIN query)
* - Evidence requirements and validation status
* - Approval status and history
* - Recent documents
* - Timeline/history events
* - Dependencies (predecessors + successors)
* - Computed permissions and allowed transitions
* - Scheduling constraint state and authorization (Phase 11.3C-1)
*
* All operations scoped by company_id.
* Requires 'projects' view permission.
*/
var activity_workspace_exports = /* @__PURE__ */ __exportAll({
	GET: () => GET,
	prerender: () => false
});
var json = (data, status = 200) => new Response(JSON.stringify(data), {
	status,
	headers: {
		"Content-Type": "application/json",
		"Cache-Control": "no-store"
	}
});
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
var GET = async ({ locals, url }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	const can = locals.can;
	if (!can("projects", "view")) return json({ error: "Forbidden. Insufficient permissions." }, 403);
	const db = env.DB;
	const companyId = user.company_id;
	const taskId = url.searchParams.get("task_id");
	if (!taskId) return json({
		success: false,
		error: "Missing required parameter: task_id"
	}, 400);
	try {
		const activity = await db.prepare(`SELECT pt.*, 
                p.project_name, p.project_number, p.status as project_status,
                p.customer_id, p.created_by as project_owner,
                c.company_name as customer_name,
                d.department_name as assigned_department_name,
                u.name as assigned_user_name,
                u.email as assigned_user_email
         FROM project_tasks pt
         JOIN projects p ON p.id = pt.project_id
         LEFT JOIN customers c ON p.customer_id = c.id
         LEFT JOIN departments d ON pt.assigned_department_id = d.id
         LEFT JOIN users u ON pt.assigned_user_id = u.id
         WHERE pt.id = ? AND pt.company_id = ?`).bind(taskId, companyId).first();
		if (!activity) return json({
			success: false,
			error: "Activity not found"
		}, 404);
		const [evidenceResult, approvalResult, documentsResult, timelineResult, dependenciesResult] = await Promise.all([
			(async () => {
				try {
					return {
						success: true,
						data: (await db.prepare(`SELECT aer.*, doc.file_name as satisfied_document_name
                 FROM activity_evidence_requirements aer
                 LEFT JOIN documents doc ON aer.satisfied_document_id = doc.id
                 WHERE aer.task_id = ? AND aer.company_id = ?
                 ORDER BY aer.sort_order ASC`).bind(taskId, companyId).all()).results || []
					};
				} catch {
					return {
						success: true,
						data: []
					};
				}
			})(),
			(async () => {
				try {
					return {
						success: true,
						data: (await db.prepare(`SELECT aar.*, 
                        u1.name as requested_by_name,
                        u2.name as approver_name,
                        d.department_name as approver_department_name
                 FROM activity_approval_requests aar
                 LEFT JOIN users u1 ON aar.requested_by = u1.id
                 LEFT JOIN users u2 ON aar.approver_user_id = u2.id
                 LEFT JOIN departments d ON aar.approver_department_id = d.id
                 WHERE aar.task_id = ? AND aar.company_id = ?
                 ORDER BY aar.created_at DESC`).bind(taskId, companyId).all()).results || []
					};
				} catch {
					return {
						success: true,
						data: []
					};
				}
			})(),
			(async () => {
				try {
					const [activityDocs, projectDocs] = await Promise.all([db.prepare(`SELECT id, file_name, file_size, mime_type, category, uploaded_by, created_at
                   FROM documents
                   WHERE activity_id = ? AND company_id = ?
                   ORDER BY created_at DESC
                   LIMIT 50`).bind(taskId, companyId).all(), db.prepare(`SELECT id, file_name, file_size, mime_type, category, uploaded_by, created_at
                   FROM documents
                   WHERE project_id = ? AND company_id = ?
                   ORDER BY created_at DESC
                   LIMIT 100`).bind(activity.project_id, companyId).all()]);
					return {
						success: true,
						data: {
							activity_documents: activityDocs.results || [],
							project_documents: projectDocs.results || []
						}
					};
				} catch {
					return {
						success: true,
						data: {
							activity_documents: [],
							project_documents: []
						}
					};
				}
			})(),
			(async () => {
				try {
					return {
						success: true,
						data: (await db.prepare(`SELECT *
                 FROM project_timeline_events
                 WHERE task_id = ? AND company_id = ?
                 ORDER BY created_at DESC
                 LIMIT 50`).bind(taskId, companyId).all()).results || []
					};
				} catch {
					return {
						success: true,
						data: []
					};
				}
			})(),
			(async () => {
				try {
					const [predecessorsResult, successorsResult] = await Promise.all([db.prepare(`SELECT ptd.dependency_type, ptd.lag_days,
                          pt.id as task_id, pt.task_name, pt.task_code, pt.status
                   FROM project_task_dependencies ptd
                   JOIN project_tasks pt ON pt.id = ptd.predecessor_task_id
                   WHERE ptd.successor_task_id = ? AND ptd.company_id = ? AND ptd.is_active = 1`).bind(taskId, companyId).all(), db.prepare(`SELECT ptd.dependency_type, ptd.lag_days,
                          pt.id as task_id, pt.task_name, pt.task_code, pt.status
                   FROM project_task_dependencies ptd
                   JOIN project_tasks pt ON pt.id = ptd.successor_task_id
                   WHERE ptd.predecessor_task_id = ? AND ptd.company_id = ? AND ptd.is_active = 1`).bind(taskId, companyId).all()]);
					return {
						success: true,
						data: {
							predecessors: predecessorsResult.results || [],
							successors: successorsResult.results || []
						}
					};
				} catch {
					return {
						success: true,
						data: {
							predecessors: [],
							successors: []
						}
					};
				}
			})()
		]);
		const evidenceRequirements = evidenceResult.data;
		const requiredEvidence = evidenceRequirements.filter((e) => e.is_required === 1);
		const satisfiedRequired = requiredEvidence.filter((e) => e.is_satisfied === 1 || e.satisfied_document_id);
		const missingEvidence = requiredEvidence.filter((e) => e.is_satisfied !== 1 && !e.satisfied_document_id).map((e) => ({
			id: e.id,
			name: e.requirement_name,
			description: e.description
		}));
		const evidenceValidation = {
			is_complete: missingEvidence.length === 0,
			total_required: requiredEvidence.length,
			satisfied_required: satisfiedRequired.length,
			missing: missingEvidence
		};
		const approvalHistory = approvalResult.data;
		const currentRequest = approvalHistory.length > 0 ? approvalHistory[0] : null;
		const requiresApproval = !!activity.requires_approval;
		const currentApprovalStatus = currentRequest ? currentRequest.status : null;
		const isAdmin = user.access_type === "admin";
		const isProjectOwner = activity.project_owner === user.id;
		const isConfiguredApprover = currentRequest && currentRequest.approver_user_id === user.id;
		const isApprovalDepartmentMatch = !isConfiguredApprover && activity.approval_department_id && activity.approval_department_id === user.department_id;
		const canApprove = isAdmin || isConfiguredApprover || isApprovalDepartmentMatch;
		const currentStatus = activity.status || "not_started";
		let allowedTransitions = STATUS_TRANSITIONS[currentStatus] || [];
		if (currentStatus === "in_progress") if (requiresApproval) {
			allowedTransitions = allowedTransitions.filter((t) => t !== "completed");
			if (!allowedTransitions.includes("submitted")) allowedTransitions.push("submitted");
		} else if (evidenceRequirements.length > 0) {
			allowedTransitions = allowedTransitions.filter((t) => t !== "completed");
			if (!allowedTransitions.includes("submitted")) allowedTransitions.push("submitted");
		} else allowedTransitions = allowedTransitions.filter((t) => t !== "submitted");
		if (currentStatus === "submitted") {
			if (requiresApproval && currentApprovalStatus !== "approved") allowedTransitions = allowedTransitions.filter((t) => t !== "completed");
		}
		if (currentStatus === "completed") {
			if (!isAdmin && !isProjectOwner) allowedTransitions = [];
		}
		const isAssignee = activity.assigned_user_id === user.id;
		const canEdit = isAdmin || isAssignee || isProjectOwner;
		const canSubmit = canEdit && allowedTransitions.includes("submitted");
		const canModifySchedule = canModifyScheduleConstraint(user, {
			project_id: activity.project_id,
			company_id: companyId,
			project_owner_id: activity.project_owner || null,
			task_status: currentStatus,
			is_archived: activity.is_archived === 1
		}).authorized;
		let constraintConflictDetails = null;
		if (activity.constraint_conflict_details) try {
			constraintConflictDetails = JSON.parse(activity.constraint_conflict_details);
		} catch {}
		const scheduling = {
			schedule_mode: activity.schedule_mode || "auto",
			constraint_type: activity.constraint_type || "none",
			constraint_date: activity.constraint_date || null,
			constraint_conflict_status: activity.constraint_conflict_status || "none",
			constraint_conflict_details: constraintConflictDetails,
			planned_start: activity.planned_start || null,
			planned_finish: activity.planned_finish || null
		};
		const dependencies = dependenciesResult.data;
		const documentsData = documentsResult.data;
		return json({
			success: true,
			data: {
				activity,
				project: {
					id: activity.project_id,
					project_name: activity.project_name,
					project_number: activity.project_number,
					status: activity.project_status,
					customer_name: activity.customer_name,
					owner_id: activity.project_owner
				},
				evidence: {
					requirements: evidenceRequirements,
					validation: evidenceValidation
				},
				approval: {
					requires_approval: requiresApproval,
					current_status: currentApprovalStatus,
					current_request: currentRequest,
					history: approvalHistory,
					can_approve: canApprove
				},
				documents: documentsData.activity_documents,
				project_documents: documentsData.project_documents,
				timeline: timelineResult.data,
				dependencies: {
					predecessors: dependencies.predecessors,
					successors: dependencies.successors
				},
				scheduling,
				permissions: {
					can_edit: canEdit,
					can_approve: canApprove,
					can_submit: canSubmit,
					can_modify_schedule: canModifySchedule,
					is_assignee: isAssignee,
					is_admin: isAdmin,
					allowed_transitions: allowedTransitions
				}
			}
		});
	} catch (err) {
		console.error("Activity workspace error:", err);
		return json({
			success: false,
			error: "Internal server error"
		}, 500);
	}
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/activity-workspace@_@ts
var page = () => activity_workspace_exports;
//#endregion
export { page };
