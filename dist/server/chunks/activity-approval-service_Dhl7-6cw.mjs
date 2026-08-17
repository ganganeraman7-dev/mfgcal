globalThis.process ??= {};
globalThis.process.env ??= {};
//#region src/lib/project-instance/activity-approval-service.ts
function nowISO() {
	return (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
}
var DEFAULT_PAGE = 1;
var DEFAULT_PER_PAGE = 25;
var MAX_PER_PAGE = 100;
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
				const { evaluateReadinessAfterMutation } = await import("./milestone-readiness-integration-service_BO81WpWs.mjs").then((n) => n.i);
				await evaluateReadinessAfterMutation(db, companyId, approval.project_id, input.approver_user_id, null);
			} catch (readinessErr) {
				console.error(`[ApprovalService] Readiness integration failed: ${readinessErr.message}`);
			}
		})());
	} catch {
		import("./milestone-readiness-integration-service_BO81WpWs.mjs").then((n) => n.i).then(({ evaluateReadinessAfterMutation }) => evaluateReadinessAfterMutation(db, companyId, approval.project_id, input.approver_user_id, null)).catch((e) => console.error(`[ApprovalService] Readiness integration failed: ${e.message}`));
	}
	return {
		success: true,
		data: {
			approval: {
				...approval,
				status: "approved",
				decided_at: now,
				decision_remarks: input.remarks || null,
				approver_user_id: input.approver_user_id,
				updated_at: now
			},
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
				const { evaluateReadinessAfterMutation } = await import("./milestone-readiness-integration-service_BO81WpWs.mjs").then((n) => n.i);
				await evaluateReadinessAfterMutation(db, companyId, approval.project_id, input.approver_user_id, null);
			} catch (readinessErr) {
				console.error(`[ApprovalService] Readiness integration failed: ${readinessErr.message}`);
			}
		})());
	} catch {
		import("./milestone-readiness-integration-service_BO81WpWs.mjs").then((n) => n.i).then(({ evaluateReadinessAfterMutation }) => evaluateReadinessAfterMutation(db, companyId, approval.project_id, input.approver_user_id, null)).catch((e) => console.error(`[ApprovalService] Readiness integration failed: ${e.message}`));
	}
	return {
		success: true,
		data: {
			approval: {
				...approval,
				status: "rejected",
				decided_at: now,
				decision_remarks: input.remarks.trim(),
				approver_user_id: input.approver_user_id,
				updated_at: now
			},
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
           WHERE project_id = ? AND company_id = ? AND department_id = ? AND user_id = ? LIMIT 1`).bind(task.project_id, companyId, task.approval_department_id, userId).first() : Promise.resolve(null),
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
	return {
		success: true,
		data: (await db.prepare(`SELECT * FROM activity_approval_requests
     WHERE task_id = ? AND company_id = ?
     ORDER BY requested_at ASC`).bind(taskId, companyId).all()).results || []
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
		conditions.push("aar.approver_user_id = ?");
		params.push(options.approver_user_id);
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
* Tasks with no approval requests are NOT included in the result map.
*/
async function getApprovalStatusBatch(db, companyId, taskIds) {
	const statusMap = /* @__PURE__ */ new Map();
	if (!taskIds || taskIds.length === 0) return statusMap;
	const query = `
    SELECT task_id, status, decided_at,
           ROW_NUMBER() OVER (PARTITION BY task_id ORDER BY requested_at DESC) as rn
    FROM activity_approval_requests
    WHERE company_id = ? AND task_id IN (${taskIds.map(() => "?").join(",")})
  `;
	const result = await db.prepare(query).bind(companyId, ...taskIds).all();
	for (const row of result.results || []) if (row.rn === 1) statusMap.set(row.task_id, {
		task_id: row.task_id,
		has_active_request: row.status === "pending",
		current_status: row.status,
		latest_decided_at: row.decided_at
	});
	return statusMap;
}
//#endregion
export { getPendingApprovals as a, getApprovalStatusBatch as i, canUserApprove as n, rejectActivity as o, getApprovalHistory as r, approveActivity as t };
