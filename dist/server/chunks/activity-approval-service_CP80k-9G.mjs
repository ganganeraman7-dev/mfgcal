globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
//#region src/lib/project-instance/activity-approval-service.ts
var activity_approval_service_exports = /* @__PURE__ */ __exportAll({
	approveActivity: () => approveActivity,
	canUserApprove: () => canUserApprove,
	createApprovalRequest: () => createApprovalRequest,
	getApprovalHistory: () => getApprovalHistory,
	getApprovalStatusBatch: () => getApprovalStatusBatch,
	getPendingApprovals: () => getPendingApprovals,
	rejectActivity: () => rejectActivity,
	requestManualApproval: () => requestManualApproval
});
function generateId() {
	const bytes = crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(21));
	return Array.from(bytes).map((b) => b.toString(36)).join("").slice(0, 21);
}
function nowISO() {
	return (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
}
var DEFAULT_PAGE = 1;
var DEFAULT_PER_PAGE = 25;
var MAX_PER_PAGE = 100;
/**
* Create an approval request when an activity is submitted.
*
* Validation:
*   - Activity must exist and belong to the company
*   - Activity must be in 'submitted' status
*   - Activity must have requires_approval = 1
*   - No existing PENDING approval request for this activity
*
* Approver resolution:
*   - If task.approval_department_id is set, resolve primary owner from project team
*   - If no primary owner found, leave approver_user_id NULL (any admin can approve)
*   - approver_department_id is always set from the task config
*
* Designed for future multi-approver support:
*   - Currently creates a single approval request
*   - Future versions can create multiple requests (parallel/sequential) without schema changes
*/
async function createApprovalRequest(db, companyId, input) {
	const task = await db.prepare(`SELECT id, project_id, status, requires_approval, approval_department_id, approval_user_id, task_name
     FROM project_tasks
     WHERE id = ? AND company_id = ?`).bind(input.task_id, companyId).first();
	if (!task) return {
		success: false,
		error: "Activity not found"
	};
	if (task.status !== "submitted") return {
		success: false,
		error: "Activity must be in submitted status to create approval request"
	};
	if (task.requires_approval !== 1) return {
		success: false,
		error: "Activity does not require approval"
	};
	if (await db.prepare(`SELECT id FROM activity_approval_requests
     WHERE task_id = ? AND company_id = ? AND status = 'pending'`).bind(input.task_id, companyId).first()) return {
		success: false,
		error: "An active approval request already exists for this activity"
	};
	const isResubmission = !!await db.prepare(`SELECT id FROM activity_approval_requests
     WHERE task_id = ? AND company_id = ? AND status = 'rejected'
     ORDER BY decided_at DESC LIMIT 1`).bind(input.task_id, companyId).first();
	let approverUserId = task.approval_user_id || null;
	const approverDepartmentId = task.approval_department_id || null;
	if (!approverUserId && approverDepartmentId) {
		const primaryOwner = await db.prepare(`SELECT primary_owner_id as user_id FROM project_team_mappings
       WHERE project_id = ? AND company_id = ? AND department_id = ?
       LIMIT 1`).bind(input.project_id, companyId, approverDepartmentId).first();
		if (primaryOwner) approverUserId = primaryOwner.user_id;
	}
	const now = nowISO();
	const id = generateId();
	await db.prepare(`INSERT INTO activity_approval_requests (
       id, company_id, project_id, task_id, requested_by,
       approver_user_id, approver_department_id,
       status, requested_at, decided_at, decision_remarks,
       created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, NULL, NULL, ?, ?)`).bind(id, companyId, input.project_id, input.task_id, input.requested_by, approverUserId, approverDepartmentId, now, now, now).run();
	const approvalRequest = {
		id,
		company_id: companyId,
		project_id: input.project_id,
		task_id: input.task_id,
		requested_by: input.requested_by,
		approver_user_id: approverUserId,
		approver_department_id: approverDepartmentId,
		status: "pending",
		requested_at: now,
		decided_at: null,
		decision_remarks: null,
		created_at: now,
		updated_at: now
	};
	if (approverUserId) {
		const notifEventType = isResubmission ? "approval_resubmitted" : "approval_requested";
		try {
			const { waitUntil } = await import("cloudflare:workers");
			waitUntil((async () => {
				try {
					const { dispatchApprovalNotification } = await import("./activity-approval-notification-service_XvtEqNv7.mjs");
					await dispatchApprovalNotification(db, companyId, id, input.task_id, input.project_id, notifEventType);
				} catch (notifErr) {
					console.error(`[ApprovalService] Approval notification failed: ${notifErr.message}`);
				}
			})());
		} catch {
			import("./activity-approval-notification-service_XvtEqNv7.mjs").then(({ dispatchApprovalNotification }) => dispatchApprovalNotification(db, companyId, id, input.task_id, input.project_id, notifEventType)).catch((e) => console.error(`[ApprovalService] Approval notification failed: ${e.message}`));
		}
	}
	return {
		success: true,
		data: approvalRequest
	};
}
/**
* Approve an activity — transitions approval to 'approved', activity to 'completed'.
*
* Validation:
*   - Approval request must exist and be in 'pending' status
*   - Approver must be authorized (department member, project owner, or admin)
*
* Side effects:
*   - Approval request status → 'approved'
*   - Activity status → 'completed' (via direct update)
*   - actual_finish recorded
*   - Project progress recalculated
*/
async function approveActivity(db, companyId, input) {
	const approval = await db.prepare(`SELECT * FROM activity_approval_requests
     WHERE id = ? AND company_id = ?`).bind(input.approval_id, companyId).first();
	if (!approval) return {
		success: false,
		error: "Approval request not found"
	};
	if (approval.status !== "pending") return {
		success: false,
		error: `Approval request is already ${approval.status}`
	};
	if (!await canUserApprove(db, companyId, approval.task_id, input.approver_user_id)) return {
		success: false,
		error: "User is not authorized to approve this activity"
	};
	const now = nowISO();
	const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
	await db.prepare(`UPDATE activity_approval_requests
     SET status = 'approved', decided_at = ?, decision_remarks = ?,
         approver_user_id = ?, updated_at = ?
     WHERE id = ? AND company_id = ?`).bind(now, input.remarks || null, input.approver_user_id, now, input.approval_id, companyId).run();
	await db.prepare(`UPDATE project_tasks
     SET status = 'completed', actual_finish = ?, progress_percentage = 100, updated_at = ?
     WHERE id = ? AND company_id = ?`).bind(today, now, approval.task_id, companyId).run();
	const progressResult = await db.prepare(`SELECT
       COUNT(*) as total,
       SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed
     FROM project_tasks
     WHERE project_id = ? AND company_id = ?`).bind(approval.project_id, companyId).first();
	if (progressResult && progressResult.total > 0) {
		const percentage = Math.round(progressResult.completed / progressResult.total * 100);
		await db.prepare(`UPDATE projects
       SET progress_percentage = ?, total_tasks = ?, completed_tasks = ?, updated_at = ?
       WHERE id = ? AND company_id = ?`).bind(percentage, progressResult.total, progressResult.completed, now, approval.project_id, companyId).run();
	}
	try {
		const { waitUntil } = await import("cloudflare:workers");
		waitUntil((async () => {
			try {
				const { notifyEligibleSuccessors } = await import("./dependency-ready-notification-service_DkTUepcc.mjs");
				await notifyEligibleSuccessors(db, companyId, approval.task_id, approval.project_id);
			} catch (notifErr) {
				console.error(`[ApprovalService] Dependency-ready notification failed: ${notifErr.message}`);
			}
		})());
	} catch (waitUntilErr) {
		import("./dependency-ready-notification-service_DkTUepcc.mjs").then(({ notifyEligibleSuccessors }) => notifyEligibleSuccessors(db, companyId, approval.task_id, approval.project_id)).catch((e) => console.error(`[ApprovalService] Dependency-ready notification failed: ${e.message}`));
	}
	try {
		const { waitUntil: waitUntilReadiness } = await import("cloudflare:workers");
		waitUntilReadiness((async () => {
			try {
				const { evaluateReadinessAfterMutation } = await import("./milestone-readiness-integration-service_CAzY0Gj8.mjs").then((n) => n.i);
				await evaluateReadinessAfterMutation(db, companyId, approval.project_id, input.approver_user_id, null);
			} catch (readinessErr) {
				console.error(`[ApprovalService] Readiness integration failed: ${readinessErr.message}`);
			}
		})());
	} catch {
		import("./milestone-readiness-integration-service_CAzY0Gj8.mjs").then((n) => n.i).then(({ evaluateReadinessAfterMutation }) => evaluateReadinessAfterMutation(db, companyId, approval.project_id, input.approver_user_id, null)).catch((e) => console.error(`[ApprovalService] Readiness integration failed: ${e.message}`));
	}
	const updatedApproval = {
		...approval,
		status: "approved",
		decided_at: now,
		decision_remarks: input.remarks || null,
		approver_user_id: input.approver_user_id,
		updated_at: now
	};
	try {
		const [taskInfo, approverInfo] = await Promise.all([db.prepare(`SELECT task_name FROM project_tasks WHERE id = ? AND company_id = ?`).bind(approval.task_id, companyId).first(), db.prepare(`SELECT name FROM users WHERE id = ? AND company_id = ?`).bind(input.approver_user_id, companyId).first()]);
		const taskName = taskInfo?.task_name || "Activity";
		const approverName = approverInfo?.name || "Unknown";
		const { recordTimelineEvent } = await import("./project-timeline-service_CiwANnkZ.mjs").then((n) => n.i);
		await recordTimelineEvent(db, companyId, {
			project_id: approval.project_id,
			task_id: approval.task_id,
			event_type: "task_completed",
			event_title: `${taskName}: Approved`,
			event_description: input.remarks ? `Approval Remark: ${input.remarks}` : "Activity approved.",
			event_data: {
				decision: "approved",
				approval_id: input.approval_id,
				approver_name: approverName,
				remarks: input.remarks || null,
				attachment_document_id: input.attachment_document_id || null
			},
			performed_by: input.approver_user_id,
			performed_by_name: approverName
		});
	} catch (timelineErr) {
		console.error(`[ApprovalService] Timeline event recording failed: ${timelineErr.message}`);
	}
	try {
		const { waitUntil: waitUntilNotif } = await import("cloudflare:workers");
		waitUntilNotif((async () => {
			try {
				const { dispatchApprovalNotification } = await import("./activity-approval-notification-service_XvtEqNv7.mjs");
				await dispatchApprovalNotification(db, companyId, input.approval_id, approval.task_id, approval.project_id, "approval_approved");
			} catch (notifErr) {
				console.error(`[ApprovalService] Approval decision notification failed: ${notifErr.message}`);
			}
		})());
	} catch {
		import("./activity-approval-notification-service_XvtEqNv7.mjs").then(({ dispatchApprovalNotification }) => dispatchApprovalNotification(db, companyId, input.approval_id, approval.task_id, approval.project_id, "approval_approved")).catch((e) => console.error(`[ApprovalService] Approval decision notification failed: ${e.message}`));
	}
	return {
		success: true,
		data: {
			approval: updatedApproval,
			activity_status: "completed"
		}
	};
}
/**
* Reject an activity — transitions approval to 'rejected', activity to 'in_progress'.
*
* Validation:
*   - Approval request must exist and be in 'pending' status
*   - Approver must be authorized
*   - Rejection reason (remarks) is MANDATORY
*
* Side effects:
*   - Approval request status → 'rejected'
*   - Activity status → 'in_progress' (returned for rework)
*   - Approval history preserved (immutable record)
*/
async function rejectActivity(db, companyId, input) {
	if (!input.remarks || input.remarks.trim() === "") return {
		success: false,
		error: "Rejection reason is required"
	};
	const approval = await db.prepare(`SELECT * FROM activity_approval_requests
     WHERE id = ? AND company_id = ?`).bind(input.approval_id, companyId).first();
	if (!approval) return {
		success: false,
		error: "Approval request not found"
	};
	if (approval.status !== "pending") return {
		success: false,
		error: `Approval request is already ${approval.status}`
	};
	if (!await canUserApprove(db, companyId, approval.task_id, input.approver_user_id)) return {
		success: false,
		error: "User is not authorized to reject this activity"
	};
	const now = nowISO();
	await db.prepare(`UPDATE activity_approval_requests
     SET status = 'rejected', decided_at = ?, decision_remarks = ?,
         approver_user_id = ?, updated_at = ?
     WHERE id = ? AND company_id = ?`).bind(now, input.remarks.trim(), input.approver_user_id, now, input.approval_id, companyId).run();
	await db.prepare(`UPDATE project_tasks
     SET status = 'in_progress', updated_at = ?
     WHERE id = ? AND company_id = ?`).bind(now, approval.task_id, companyId).run();
	try {
		const { waitUntil: waitUntilReadiness } = await import("cloudflare:workers");
		waitUntilReadiness((async () => {
			try {
				const { evaluateReadinessAfterMutation } = await import("./milestone-readiness-integration-service_CAzY0Gj8.mjs").then((n) => n.i);
				await evaluateReadinessAfterMutation(db, companyId, approval.project_id, input.approver_user_id, null);
			} catch (readinessErr) {
				console.error(`[ApprovalService] Readiness integration failed: ${readinessErr.message}`);
			}
		})());
	} catch {
		import("./milestone-readiness-integration-service_CAzY0Gj8.mjs").then((n) => n.i).then(({ evaluateReadinessAfterMutation }) => evaluateReadinessAfterMutation(db, companyId, approval.project_id, input.approver_user_id, null)).catch((e) => console.error(`[ApprovalService] Readiness integration failed: ${e.message}`));
	}
	const updatedApproval = {
		...approval,
		status: "rejected",
		decided_at: now,
		decision_remarks: input.remarks.trim(),
		approver_user_id: input.approver_user_id,
		updated_at: now
	};
	try {
		const [taskInfo, approverInfo] = await Promise.all([db.prepare(`SELECT task_name FROM project_tasks WHERE id = ? AND company_id = ?`).bind(approval.task_id, companyId).first(), db.prepare(`SELECT name FROM users WHERE id = ? AND company_id = ?`).bind(input.approver_user_id, companyId).first()]);
		const taskName = taskInfo?.task_name || "Activity";
		const approverName = approverInfo?.name || "Unknown";
		const { recordTimelineEvent } = await import("./project-timeline-service_CiwANnkZ.mjs").then((n) => n.i);
		await recordTimelineEvent(db, companyId, {
			project_id: approval.project_id,
			task_id: approval.task_id,
			event_type: "task_status_changed",
			event_title: `${taskName}: Rejected`,
			event_description: `Rejection Remark: ${input.remarks.trim()}`,
			event_data: {
				decision: "rejected",
				approval_id: input.approval_id,
				approver_name: approverName,
				remarks: input.remarks.trim(),
				attachment_document_id: input.attachment_document_id || null
			},
			performed_by: input.approver_user_id,
			performed_by_name: approverName
		});
	} catch (timelineErr) {
		console.error(`[ApprovalService] Timeline event recording failed: ${timelineErr.message}`);
	}
	try {
		const { waitUntil: waitUntilNotif } = await import("cloudflare:workers");
		waitUntilNotif((async () => {
			try {
				const { dispatchApprovalNotification } = await import("./activity-approval-notification-service_XvtEqNv7.mjs");
				await dispatchApprovalNotification(db, companyId, input.approval_id, approval.task_id, approval.project_id, "approval_rejected");
			} catch (notifErr) {
				console.error(`[ApprovalService] Rejection notification failed: ${notifErr.message}`);
			}
		})());
	} catch {
		import("./activity-approval-notification-service_XvtEqNv7.mjs").then(({ dispatchApprovalNotification }) => dispatchApprovalNotification(db, companyId, input.approval_id, approval.task_id, approval.project_id, "approval_rejected")).catch((e) => console.error(`[ApprovalService] Rejection notification failed: ${e.message}`));
	}
	return {
		success: true,
		data: {
			approval: updatedApproval,
			activity_status: "in_progress"
		}
	};
}
/**
* Check if a user is authorized to approve/reject a specific activity.
*
* Authorization rules (any ONE is sufficient):
*   1. User is the explicitly resolved approver (approver_user_id on the request)
*   2. User belongs to the approval department (via project_team_mappings)
*   3. User is the project owner (projects.created_by)
*   4. User has 'admin' access_type in the company (users.access_type)
*
* Designed for future expansion:
*   - Additional approval roles can be added without changing the interface
*   - Multi-level approvals can check per-level authorization
*/
async function canUserApprove(db, companyId, taskId, userId) {
	const task = await db.prepare(`SELECT project_id, approval_department_id FROM project_tasks
     WHERE id = ? AND company_id = ?`).bind(taskId, companyId).first();
	if (!task) return false;
	const [explicitApprover, deptMember, projectOwner, admin] = await Promise.all([
		db.prepare(`SELECT id FROM activity_approval_requests
       WHERE task_id = ? AND company_id = ? AND approver_user_id = ? AND status = 'pending' LIMIT 1`).bind(taskId, companyId, userId).first(),
		task.approval_department_id ? db.prepare(`SELECT id FROM project_team_mappings
           WHERE project_id = ? AND company_id = ? AND department_id = ? AND (primary_owner_id = ? OR backup_owner_id = ?) LIMIT 1`).bind(task.project_id, companyId, task.approval_department_id, userId, userId).first() : Promise.resolve(null),
		db.prepare(`SELECT id FROM projects
       WHERE id = ? AND company_id = ? AND created_by = ? LIMIT 1`).bind(task.project_id, companyId, userId).first(),
		db.prepare(`SELECT id FROM users
       WHERE id = ? AND company_id = ? AND access_type = 'admin' LIMIT 1`).bind(userId, companyId).first()
	]);
	return !!(explicitApprover || deptMember || projectOwner || admin);
}
/**
* Get approval history for a specific activity.
* Returns ALL approval requests (pending, approved, rejected) in chronological order.
* Preserves the full trail: submitted → rejected → resubmitted → approved.
*/
async function getApprovalHistory(db, companyId, taskId) {
	const result = await db.prepare(`SELECT aar.*,
            u1.name as requested_by_name,
            u2.name as approver_name,
            d.department_name as approver_department_name
     FROM activity_approval_requests aar
     LEFT JOIN users u1 ON aar.requested_by = u1.id AND u1.company_id = aar.company_id
     LEFT JOIN users u2 ON aar.approver_user_id = u2.id AND u2.company_id = aar.company_id
     LEFT JOIN departments d ON aar.approver_department_id = d.id
     WHERE aar.task_id = ? AND aar.company_id = ?
     ORDER BY aar.requested_at ASC`).bind(taskId, companyId).all();
	const attachmentResult = await db.prepare(`SELECT id, original_name, file_extension, mime_type, file_size, uploaded_by, created_at
     FROM documents
     WHERE activity_id = ? AND company_id = ? AND category = 'approval_attachment'
     ORDER BY created_at ASC`).bind(taskId, companyId).all();
	return {
		success: true,
		data: result.results || [],
		attachments: attachmentResult.results || []
	};
}
/**
* List pending approvals with context for display.
*
* Supports filtering by:
*   - approver_user_id (my approvals)
*   - approver_department_id (department approvals)
*   - project_id (project-specific)
*   - status (pending/approved/rejected or all)
*
* Paginated with sensible defaults.
*/
async function getPendingApprovals(db, companyId, options) {
	const page = Math.max(1, options.page || DEFAULT_PAGE);
	const perPage = Math.min(MAX_PER_PAGE, Math.max(1, options.per_page || DEFAULT_PER_PAGE));
	const offset = (page - 1) * perPage;
	const conditions = ["aar.company_id = ?"];
	const params = [companyId];
	if (options.status) {
		conditions.push("aar.status = ?");
		params.push(options.status);
	} else conditions.push("aar.status = 'pending'");
	if (options.approver_user_id) {
		conditions.push(`(aar.approver_user_id = ? OR aar.approver_department_id IN (
        SELECT department_id FROM project_team_mappings
        WHERE (primary_owner_id = ? OR backup_owner_id = ?) AND company_id = ?
      ))`);
		params.push(options.approver_user_id, options.approver_user_id, options.approver_user_id, companyId);
	}
	if (options.approver_department_id) {
		conditions.push("aar.approver_department_id = ?");
		params.push(options.approver_department_id);
	}
	if (options.project_id) {
		conditions.push("aar.project_id = ?");
		params.push(options.project_id);
	}
	const whereClause = conditions.join(" AND ");
	const countSql = `SELECT COUNT(*) as total FROM activity_approval_requests aar WHERE ${whereClause}`;
	const total = (await db.prepare(countSql).bind(...params).first())?.total || 0;
	const dataSql = `
    SELECT
      aar.id as approval_id,
      aar.task_id,
      pt.task_name,
      pt.task_code,
      aar.project_id,
      p.project_name,
      p.project_number,
      aar.requested_by,
      COALESCE(tm.name, aar.requested_by) as requested_by_name,
      aar.requested_at,
      aar.status,
      pt.category as activity_category,
      pt.priority as activity_priority,
      aar.approver_user_id,
      aar.approver_department_id
    FROM activity_approval_requests aar
    JOIN project_tasks pt ON pt.id = aar.task_id
    JOIN projects p ON p.id = aar.project_id
    LEFT JOIN users tm ON tm.id = aar.requested_by AND tm.company_id = aar.company_id
    WHERE ${whereClause}
    ORDER BY aar.requested_at DESC
    LIMIT ? OFFSET ?
  `;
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
* Batch approval status query for multiple tasks (for activities grid display).
*
* Returns a Map of task_id → ApprovalStatusInfo.
* Tasks with no approval requests are NOT included in the result map
* UNLESS they have requires_approval = 1 (then they are included with null status
* but with the configured_approver_name populated).
*/
async function getApprovalStatusBatch(db, companyId, taskIds) {
	const statusMap = /* @__PURE__ */ new Map();
	if (!taskIds || taskIds.length === 0) return statusMap;
	const placeholders = taskIds.map(() => "?").join(",");
	const query = `
    SELECT task_id, status, decided_at,
           ROW_NUMBER() OVER (PARTITION BY task_id ORDER BY requested_at DESC) as rn
    FROM activity_approval_requests
    WHERE company_id = ? AND task_id IN (${placeholders})
  `;
	const configQuery = `
    SELECT pt.id as task_id, pt.requires_approval, pt.approval_user_id, pt.approval_department_id,
           COALESCE(u.name, d.department_name) as configured_approver_name,
           u.name as approval_user_name,
           d.department_name as approval_department_name
    FROM project_tasks pt
    LEFT JOIN users u ON pt.approval_user_id = u.id AND u.company_id = pt.company_id
    LEFT JOIN departments d ON pt.approval_department_id = d.id
    WHERE pt.company_id = ? AND pt.id IN (${placeholders}) AND pt.requires_approval = 1
  `;
	const [result, configResult] = await Promise.all([db.prepare(query).bind(companyId, ...taskIds).all(), db.prepare(configQuery).bind(companyId, ...taskIds).all()]);
	for (const row of configResult.results || []) {
		const approverDisplay = row.approval_user_name || (row.approval_department_name ? `${row.approval_department_name} (Primary Owner)` : null);
		statusMap.set(row.task_id, {
			task_id: row.task_id,
			has_active_request: false,
			current_status: null,
			latest_decided_at: null,
			configured_approver_name: approverDisplay
		});
	}
	for (const row of result.results || []) if (row.rn === 1) {
		const existing = statusMap.get(row.task_id);
		statusMap.set(row.task_id, {
			task_id: row.task_id,
			has_active_request: row.status === "pending",
			current_status: row.status,
			latest_decided_at: row.decided_at,
			configured_approver_name: existing?.configured_approver_name || null
		});
	}
	return statusMap;
}
/**
* Request manual approval for an activity.
*
* Unlike createApprovalRequest (which requires submitted status + requires_approval=1),
* this function allows a user to manually request approval for any activity that is
* in_progress, submitted, or not_started — enabling the "Request Approval" workflow
* from the Activities table UI.
*
* Validation:
*   - Activity must exist and belong to the company
*   - Activity must NOT already have a pending approval request
*   - Activity must NOT be completed/skipped/blocked
*
* If requires_approval is 0, this function sets it to 1 (enabling the approval gate).
*
* Approver resolution:
*   - If task.approval_user_id is set, use it directly
*   - Else if task.approval_department_id is set, resolve primary owner
*   - Else leave approver_user_id NULL (any admin/project owner can approve)
*/
async function requestManualApproval(db, companyId, input) {
	const task = await db.prepare(`SELECT id, project_id, status, requires_approval, approval_department_id, approval_user_id, task_name
     FROM project_tasks
     WHERE id = ? AND company_id = ?`).bind(input.task_id, companyId).first();
	if (!task) return {
		success: false,
		error: "Activity not found"
	};
	if ([
		"completed",
		"skipped",
		"blocked"
	].includes(task.status)) return {
		success: false,
		error: `Cannot request approval for activity in '${task.status}' status`
	};
	if (await db.prepare(`SELECT id FROM activity_approval_requests
     WHERE task_id = ? AND company_id = ? AND status = 'pending'`).bind(input.task_id, companyId).first()) return {
		success: false,
		error: "An active approval request already exists for this activity"
	};
	const { validateEvidenceCompletion } = await import("./activity-evidence-service_BR0_XEhL.mjs").then((n) => n.t);
	const evidenceResult = await validateEvidenceCompletion(db, companyId, input.task_id);
	if (!evidenceResult.is_complete) return {
		success: false,
		error: `Cannot request approval: ${evidenceResult.missing.length} required evidence item(s) missing`
	};
	if (task.requires_approval !== 1) await db.prepare(`UPDATE project_tasks SET requires_approval = 1, updated_at = ? WHERE id = ? AND company_id = ?`).bind(nowISO(), input.task_id, companyId).run();
	let approverUserId = task.approval_user_id || null;
	const approverDepartmentId = task.approval_department_id || null;
	if (!approverUserId && approverDepartmentId) {
		const primaryOwner = await db.prepare(`SELECT primary_owner_id as user_id FROM project_team_mappings
       WHERE project_id = ? AND company_id = ? AND department_id = ?
       LIMIT 1`).bind(task.project_id, companyId, approverDepartmentId).first();
		if (primaryOwner) approverUserId = primaryOwner.user_id;
	}
	const now = nowISO();
	const id = generateId();
	await db.prepare(`INSERT INTO activity_approval_requests (
       id, company_id, project_id, task_id, requested_by,
       approver_user_id, approver_department_id,
       status, requested_at, decided_at, decision_remarks,
       created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, NULL, NULL, ?, ?)`).bind(id, companyId, task.project_id, input.task_id, input.requested_by, approverUserId, approverDepartmentId, now, now, now).run();
	const approvalRequest = {
		id,
		company_id: companyId,
		project_id: task.project_id,
		task_id: input.task_id,
		requested_by: input.requested_by,
		approver_user_id: approverUserId,
		approver_department_id: approverDepartmentId,
		status: "pending",
		requested_at: now,
		decided_at: null,
		decision_remarks: null,
		created_at: now,
		updated_at: now
	};
	if (approverUserId) try {
		const { waitUntil } = await import("cloudflare:workers");
		const eventType = await db.prepare(`SELECT id FROM activity_approval_requests
         WHERE task_id = ? AND company_id = ? AND status = 'rejected' AND id != ?
         LIMIT 1`).bind(input.task_id, companyId, id).first() ? "approval_resubmitted" : "approval_requested";
		waitUntil((async () => {
			try {
				const { dispatchApprovalNotification } = await import("./activity-approval-notification-service_XvtEqNv7.mjs");
				await dispatchApprovalNotification(db, companyId, id, input.task_id, task.project_id, eventType);
			} catch (notifErr) {
				console.error(`[ApprovalService] ${eventType} notification failed: ${notifErr.message}`);
			}
		})());
	} catch {
		import("./activity-approval-notification-service_XvtEqNv7.mjs").then(({ dispatchApprovalNotification }) => dispatchApprovalNotification(db, companyId, id, input.task_id, task.project_id, "approval_requested")).catch((e) => console.error(`[ApprovalService] Approval notification failed: ${e.message}`));
	}
	return {
		success: true,
		data: approvalRequest
	};
}
//#endregion
export { getApprovalStatusBatch as a, requestManualApproval as c, getApprovalHistory as i, approveActivity as n, getPendingApprovals as o, canUserApprove as r, rejectActivity as s, activity_approval_service_exports as t };
