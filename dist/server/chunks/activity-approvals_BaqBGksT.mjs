globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { d as isOwnerOrAdmin } from "./rbac_CovylN5n.mjs";
import { c as requestManualApproval, i as getApprovalHistory, n as approveActivity, o as getPendingApprovals, r as canUserApprove, s as rejectActivity } from "./activity-approval-service_CP80k-9G.mjs";
import { t as authorizeActivityExecution } from "./activity-authorization_CdAJAu1R.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/api/activity-approvals.ts
/**
* Activity Approvals — REST API Endpoint
*
* Phase 9.5: Activity UI Integration
*
* GET Endpoints:
*   ?task_id=<id>                      — Approval history for an activity
*   ?pending=true                      — My pending approvals (current user)
*   ?project_id=<id>&pending=true      — Pending approvals for a project
*   ?project_id=<id>                   — All approvals for a project
*   ?task_id=<id>&can_approve=true     — Check if current user can approve
*
* POST Endpoints (action-based):
*   { action: "approve", approval_id, remarks? }
*   { action: "reject", approval_id, remarks }
*
* All operations scoped by company_id.
* Requires 'projects' view/edit permission.
*/
var activity_approvals_exports = /* @__PURE__ */ __exportAll({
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
	const taskId = url.searchParams.get("task_id");
	if (taskId) {
		if (url.searchParams.get("can_approve") === "true") return json({
			success: true,
			data: { can_approve: await canUserApprove(db, companyId, taskId, user.id) }
		});
		const includeCanApprove = url.searchParams.get("include_can_approve") === "true";
		const [result, canApproveResult, taskConfig] = await Promise.all([
			getApprovalHistory(db, companyId, taskId),
			includeCanApprove ? canUserApprove(db, companyId, taskId, user.id) : Promise.resolve(false),
			db.prepare(`SELECT pt.requires_approval, pt.approval_department_id, pt.approval_user_id,
                d.department_name as approval_department_name,
                u.name as approval_user_name
         FROM project_tasks pt
         LEFT JOIN departments d ON pt.approval_department_id = d.id
         LEFT JOIN users u ON pt.approval_user_id = u.id AND u.company_id = pt.company_id
         WHERE pt.id = ? AND pt.company_id = ?`).bind(taskId, companyId).first()
		]);
		if (!result.success) return json({
			success: false,
			error: result.error
		}, 500);
		return json({
			success: true,
			data: {
				approvals: result.data,
				approval_attachments: result.attachments || [],
				...includeCanApprove ? { can_approve: canApproveResult } : {},
				task: taskConfig ? {
					requires_approval: taskConfig.requires_approval,
					approval_department_id: taskConfig.approval_department_id,
					approval_user_id: taskConfig.approval_user_id,
					approval_department_name: taskConfig.approval_department_name || null,
					approval_user_name: taskConfig.approval_user_name || null
				} : null
			}
		});
	}
	const pending = url.searchParams.get("pending") === "true";
	const projectId = url.searchParams.get("project_id");
	if (pending || projectId) {
		const explicitStatus = url.searchParams.get("status");
		const effectiveStatus = explicitStatus === "all" ? void 0 : explicitStatus || (pending ? "pending" : void 0);
		const result = await getPendingApprovals(db, companyId, {
			approver_user_id: pending ? user.id : void 0,
			project_id: projectId || void 0,
			status: effectiveStatus || void 0,
			page: parseInt(url.searchParams.get("page") || "1", 10),
			per_page: parseInt(url.searchParams.get("per_page") || "25", 10)
		});
		if (!result.success) return json({
			success: false,
			error: result.error
		}, 500);
		return json({
			success: true,
			data: result.data
		});
	}
	return json({
		success: false,
		error: "Missing required parameter: task_id or project_id"
	}, 400);
};
var POST = async ({ locals, request }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	const can = locals.can;
	if (!can("projects", "view")) return json({ error: "Forbidden. Insufficient permissions." }, 403);
	const db = env.DB;
	const storage = env.STORAGE;
	const companyId = user.company_id;
	const ip = request.headers.get("cf-connecting-ip") || "unknown";
	let body;
	let attachmentFile = null;
	if ((request.headers.get("content-type") || "").includes("multipart/form-data")) {
		const form = await request.formData();
		body = {
			action: form.get("action"),
			approval_id: form.get("approval_id"),
			remarks: form.get("remarks") || "",
			task_id: form.get("task_id") || "",
			project_id: form.get("project_id") || ""
		};
		const file = form.get("file");
		if (file && file.size > 0) attachmentFile = file;
	} else try {
		body = await request.json();
	} catch {
		return json({
			success: false,
			error: "Invalid JSON body"
		}, 400);
	}
	const { action } = body;
	if (!action) return json({
		success: false,
		error: "Missing required field: action"
	}, 400);
	try {
		switch (action) {
			case "request_approval": {
				if (!body.task_id) return json({
					success: false,
					error: "Missing required field: task_id"
				}, 400);
				const authResult = await authorizeActivityExecution(db, user, body.task_id);
				if (authResult === null) return json({
					success: false,
					error: "Activity not found"
				}, 404);
				if (!authResult.authorized) return json({
					success: false,
					error: authResult.reason
				}, 403);
				const result = await requestManualApproval(db, companyId, {
					project_id: body.project_id || "",
					task_id: body.task_id,
					requested_by: user.id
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
			case "configure_approval": {
				if (!can("projects", "edit")) return json({ error: "Forbidden. Insufficient permissions to edit projects." }, 403);
				if (!body.task_id) return json({
					success: false,
					error: "Missing required field: task_id"
				}, 400);
				if (!isOwnerOrAdmin(user.access_type || user.role)) return json({
					success: false,
					error: "Only Project Managers and Administrators may configure approval settings."
				}, 403);
				const requiresApproval = body.requires_approval === true || body.requires_approval === 1;
				const approvalDeptId = requiresApproval ? body.approval_department_id || null : null;
				const approvalUserId = requiresApproval ? body.approval_user_id || null : null;
				if (!await db.prepare(`SELECT id, project_id FROM project_tasks WHERE id = ? AND company_id = ?`).bind(body.task_id, companyId).first()) return json({
					success: false,
					error: "Activity not found"
				}, 404);
				const now = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
				await db.prepare(`UPDATE project_tasks
         SET requires_approval = ?, approval_department_id = ?, approval_user_id = ?, updated_at = ?
         WHERE id = ? AND company_id = ?`).bind(requiresApproval ? 1 : 0, approvalDeptId, approvalUserId, now, body.task_id, companyId).run();
				return json({
					success: true,
					data: {
						requires_approval: requiresApproval ? 1 : 0,
						approval_department_id: approvalDeptId,
						approval_user_id: approvalUserId
					}
				});
			}
			case "approve": {
				if (!body.approval_id) return json({
					success: false,
					error: "Missing required field: approval_id"
				}, 400);
				let attachmentDocumentId = null;
				if (attachmentFile) {
					const approvalCtx = await db.prepare(`SELECT project_id, task_id FROM activity_approval_requests WHERE id = ? AND company_id = ?`).bind(body.approval_id, companyId).first();
					if (approvalCtx) {
						const { uploadDocument } = await import("./service_CFg3C3hT.mjs").then((n) => n.f);
						attachmentDocumentId = (await uploadDocument(db, storage, attachmentFile, {
							project_id: approvalCtx.project_id,
							activity_id: approvalCtx.task_id,
							category: "approval_attachment",
							upload_reason: `Approval supporting document (approved)`
						}, user.id, companyId, ip)).document_id;
					}
				}
				const result = await approveActivity(db, companyId, {
					approval_id: body.approval_id,
					approver_user_id: user.id,
					remarks: body.remarks || void 0,
					attachment_document_id: attachmentDocumentId
				});
				if (!result.success) return json({
					success: false,
					error: result.error
				}, 400);
				return json({
					success: true,
					data: {
						...result.data,
						attachment_document_id: attachmentDocumentId
					}
				});
			}
			case "reject": {
				if (!body.approval_id) return json({
					success: false,
					error: "Missing required field: approval_id"
				}, 400);
				if (!body.remarks || body.remarks.trim().length < 10) return json({
					success: false,
					error: "Rejection reason is required (minimum 10 characters)"
				}, 400);
				let attachmentDocumentId = null;
				if (attachmentFile) {
					const approvalCtx = await db.prepare(`SELECT project_id, task_id FROM activity_approval_requests WHERE id = ? AND company_id = ?`).bind(body.approval_id, companyId).first();
					if (approvalCtx) {
						const { uploadDocument } = await import("./service_CFg3C3hT.mjs").then((n) => n.f);
						attachmentDocumentId = (await uploadDocument(db, storage, attachmentFile, {
							project_id: approvalCtx.project_id,
							activity_id: approvalCtx.task_id,
							category: "approval_attachment",
							upload_reason: `Approval supporting document (rejected)`
						}, user.id, companyId, ip)).document_id;
					}
				}
				const result = await rejectActivity(db, companyId, {
					approval_id: body.approval_id,
					approver_user_id: user.id,
					remarks: body.remarks.trim(),
					attachment_document_id: attachmentDocumentId
				});
				if (!result.success) return json({
					success: false,
					error: result.error
				}, 400);
				return json({
					success: true,
					data: {
						...result.data,
						attachment_document_id: attachmentDocumentId
					}
				});
			}
			default: return json({
				success: false,
				error: `Unknown action: ${action}`
			}, 400);
		}
	} catch (err) {
		console.error("[ActivityApprovals POST] Unhandled error:", err?.message || err, err?.stack || "");
		return json({
			success: false,
			error: "Internal server error"
		}, 500);
	}
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/activity-approvals@_@ts
var page = () => activity_approvals_exports;
//#endregion
export { page };
