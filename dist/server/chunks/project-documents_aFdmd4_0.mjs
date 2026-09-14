globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { t as authorizeActivityExecution } from "./activity-authorization_CdAJAu1R.mjs";
import { a as getDocumentDetail, c as getVersionHistory, d as searchDocuments, i as getActivityDocumentCounts, l as isPreviewable, n as deleteDocument, p as uploadDocument, r as downloadDocument, s as getProjectDocumentCount, t as canDownload, u as logPreview } from "./service_CFg3C3hT.mjs";
import { n as htmlErrorResponse, t as handleApiError } from "./api-errors_DXSDHB4U.mjs";
import { env } from "cloudflare:workers";
//#region src/lib/project-instance/comments-service.ts
/**
* Add a new comment to a project or activity.
* If parent_comment_id is provided, this is a reply.
*/
async function addComment(db, companyId, userId, input, ip) {
	if (!input.content || input.content.trim().length === 0) return {
		success: false,
		error: "Comment content cannot be empty."
	};
	if (input.content.length > 1e4) return {
		success: false,
		error: "Comment content exceeds maximum length (10,000 characters)."
	};
	if (!await db.prepare(`SELECT id FROM projects WHERE id = ? AND company_id = ?`).bind(input.project_id, companyId).first()) return {
		success: false,
		error: "Project not found."
	};
	if (input.activity_id) {
		if (!await db.prepare(`SELECT id FROM project_tasks WHERE id = ? AND project_id = ? AND company_id = ?`).bind(input.activity_id, input.project_id, companyId).first()) return {
			success: false,
			error: "Activity not found in this project."
		};
	}
	if (input.parent_comment_id) {
		const parent = await db.prepare(`SELECT id, project_id FROM project_comments WHERE id = ? AND company_id = ? AND is_deleted = 0`).bind(input.parent_comment_id, companyId).first();
		if (!parent) return {
			success: false,
			error: "Parent comment not found."
		};
		if (parent.project_id !== input.project_id) return {
			success: false,
			error: "Parent comment belongs to a different project."
		};
	}
	const id = crypto.randomUUID();
	const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	const format = input.content_format || "plain";
	await db.batch([db.prepare(`INSERT INTO project_comments (id, company_id, project_id, activity_id, parent_comment_id, author_id, content, content_format, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(id, companyId, input.project_id, input.activity_id || null, input.parent_comment_id || null, userId, input.content.trim(), format, ts, ts), db.prepare(`INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at) VALUES (?, ?, ?, 'comment_added', ?, ?, ?, ?)`).bind(crypto.randomUUID(), companyId, input.project_id, JSON.stringify({
		comment_id: id,
		project_id: input.project_id,
		activity_id: input.activity_id || null,
		is_reply: !!input.parent_comment_id
	}), userId, ip, ts)]);
	return {
		success: true,
		data: {
			id,
			company_id: companyId,
			project_id: input.project_id,
			activity_id: input.activity_id || null,
			parent_comment_id: input.parent_comment_id || null,
			author_id: userId,
			content: input.content.trim(),
			content_format: format,
			is_edited: 0,
			edited_at: null,
			is_deleted: 0,
			deleted_at: null,
			created_at: ts,
			updated_at: ts
		}
	};
}
/**
* Edit a comment. Only the original author can edit their own comment.
*/
async function editComment(db, companyId, userId, commentId, input, ip) {
	if (!input.content || input.content.trim().length === 0) return {
		success: false,
		error: "Comment content cannot be empty."
	};
	if (input.content.length > 1e4) return {
		success: false,
		error: "Comment content exceeds maximum length (10,000 characters)."
	};
	const comment = await db.prepare(`SELECT * FROM project_comments WHERE id = ? AND company_id = ? AND is_deleted = 0`).bind(commentId, companyId).first();
	if (!comment) return {
		success: false,
		error: "Comment not found."
	};
	if (comment.author_id !== userId) return {
		success: false,
		error: "You can only edit your own comments."
	};
	const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	const format = input.content_format || comment.content_format;
	await db.batch([db.prepare(`UPDATE project_comments SET content = ?, content_format = ?, is_edited = 1, edited_at = ?, updated_at = ? WHERE id = ? AND company_id = ?`).bind(input.content.trim(), format, ts, ts, commentId, companyId), db.prepare(`INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at) VALUES (?, ?, ?, 'comment_edited', ?, ?, ?, ?)`).bind(crypto.randomUUID(), companyId, comment.project_id, JSON.stringify({
		comment_id: commentId,
		project_id: comment.project_id
	}), userId, ip, ts)]);
	return {
		success: true,
		data: {
			...comment,
			content: input.content.trim(),
			content_format: format,
			is_edited: 1,
			edited_at: ts,
			updated_at: ts
		}
	};
}
/**
* Soft-delete a comment. Only the original author can delete their own comment.
* Admin/management can delete any comment.
*/
async function deleteComment(db, companyId, userId, userRole, commentId, ip) {
	const comment = await db.prepare(`SELECT * FROM project_comments WHERE id = ? AND company_id = ? AND is_deleted = 0`).bind(commentId, companyId).first();
	if (!comment) return {
		success: false,
		error: "Comment not found."
	};
	const isAuthor = comment.author_id === userId;
	const isPrivileged = ["admin", "management"].includes(userRole);
	if (!isAuthor && !isPrivileged) return {
		success: false,
		error: "You can only delete your own comments."
	};
	const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	await db.batch([db.prepare(`UPDATE project_comments SET is_deleted = 1, deleted_at = ?, updated_at = ? WHERE id = ? AND company_id = ?`).bind(ts, ts, commentId, companyId), db.prepare(`INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at) VALUES (?, ?, ?, 'comment_deleted', ?, ?, ?, ?)`).bind(crypto.randomUUID(), companyId, comment.project_id, JSON.stringify({
		comment_id: commentId,
		project_id: comment.project_id,
		deleted_by: userId,
		was_own: isAuthor
	}), userId, ip, ts)]);
	return { success: true };
}
/**
* List comments for a project or activity. Returns top-level comments with reply counts.
* Optionally includes nested replies.
*/
async function listComments(db, companyId, options) {
	const page = options.page || 1;
	const limit = options.limit || 20;
	const offset = (page - 1) * limit;
	let where = "WHERE c.company_id = ? AND c.project_id = ? AND c.is_deleted = 0 AND c.parent_comment_id IS NULL";
	const params = [companyId, options.project_id];
	if (options.activity_id) {
		where += " AND c.activity_id = ?";
		params.push(options.activity_id);
	} else where += " AND c.activity_id IS NULL";
	const [countResult, dataResult] = await Promise.all([db.prepare(`SELECT COUNT(*) as total FROM project_comments c ${where}`).bind(...params).first(), db.prepare(`SELECT c.*, u.name as author_name FROM project_comments c JOIN users u ON c.author_id = u.id ${where} ORDER BY c.created_at DESC LIMIT ? OFFSET ?`).bind(...params, limit, offset).all()]);
	const comments = dataResult.results || [];
	if (comments.length > 0) {
		const commentIds = comments.map((c) => c.id);
		const placeholders = commentIds.map(() => "?").join(",");
		const { results: replyCounts } = await db.prepare(`SELECT parent_comment_id, COUNT(*) as cnt FROM project_comments WHERE parent_comment_id IN (${placeholders}) AND company_id = ? AND is_deleted = 0 GROUP BY parent_comment_id`).bind(...commentIds, companyId).all();
		const countMap = {};
		for (const r of replyCounts || []) countMap[r.parent_comment_id] = r.cnt;
		for (const comment of comments) comment.reply_count = countMap[comment.id] || 0;
		if (options.include_replies) {
			const { results: replies } = await db.prepare(`SELECT c.*, u.name as author_name FROM project_comments c JOIN users u ON c.author_id = u.id WHERE c.parent_comment_id IN (${placeholders}) AND c.company_id = ? AND c.is_deleted = 0 ORDER BY c.created_at ASC`).bind(...commentIds, companyId).all();
			const replyMap = {};
			for (const reply of replies || []) {
				if (!replyMap[reply.parent_comment_id]) replyMap[reply.parent_comment_id] = [];
				replyMap[reply.parent_comment_id].push(reply);
			}
			for (const comment of comments) comment.replies = replyMap[comment.id] || [];
		}
	}
	return {
		success: true,
		data: {
			comments,
			total: countResult?.total || 0
		}
	};
}
/**
* Get comment count for a project (project-level only, excludes activity comments).
*/
async function getProjectCommentCount(db, companyId, projectId) {
	return (await db.prepare(`SELECT COUNT(*) as cnt FROM project_comments WHERE company_id = ? AND project_id = ? AND activity_id IS NULL AND is_deleted = 0`).bind(companyId, projectId).first())?.cnt || 0;
}
//#endregion
//#region src/pages/workspace/api/project-documents.ts
/**
* Project Documents & Comments — REST API Endpoint
*
* Phase 7.3: Documents & Comments
*
* GET Endpoints:
*   ?project_id=<id>                          — List project documents
*   ?project_id=<id>&activity_id=<id>         — List activity documents
*   ?project_id=<id>&count=true               — Document count (project-level)
*   ?project_id=<id>&activity_counts=true     — Activity document counts (batch)
*   ?document_id=<id>&versions=true           — Version history for a document
*   ?document_id=<id>&detail=true             — Document metadata
*   ?project_id=<id>&comments=true            — List project comments
*   ?activity_id=<id>&comments=true           — List activity comments
*   ?project_id=<id>&comment_count=true       — Comment count (project-level)
*
* POST Endpoints (action-based):
*   { action: "upload" }                      — Upload file (multipart)
*   { action: "delete", document_id }         — Delete document (permission-gated)
*   { action: "preview", document_id }        — Log preview action
*   { action: "add_comment", ... }            — Add comment
*   { action: "edit_comment", ... }           — Edit own comment
*   { action: "delete_comment", comment_id }  — Delete own comment
*
* All operations scoped by company_id.
* Requires 'projects' view/edit permission.
* Reuses existing Document Engine — no new upload/storage system.
*/
var project_documents_exports = /* @__PURE__ */ __exportAll({
	GET: () => GET,
	POST: () => POST,
	prerender: () => false
});
var json = (data, status = 200) => new Response(JSON.stringify(data), {
	status,
	headers: { "Content-Type": "application/json" }
});
var GET = async ({ locals, url, request }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	const can = locals.can;
	if (!can("projects", "view")) return json({ error: "Forbidden. Insufficient permissions." }, 403);
	const db = env.DB;
	const storage = env.STORAGE;
	const companyId = user.company_id;
	try {
		if (url.searchParams.get("action") === "download") {
			const documentId = url.searchParams.get("document_id") || url.searchParams.get("id");
			if (!documentId) return htmlErrorResponse("No document was specified.", 400);
			try {
				const ip = request.headers.get("cf-connecting-ip") || "unknown";
				const { resolveAccessType } = await import("./rbac_CovylN5n.mjs").then((n) => n.p);
				const userRole = resolveAccessType(user);
				const versionParam = url.searchParams.get("version");
				const version = versionParam ? parseInt(versionParam) : void 0;
				const result = await downloadDocument(db, storage, documentId, user.id, userRole, companyId, ip, version);
				if ("error" in result) return htmlErrorResponse(result.error, 403);
				return new Response(result.stream, {
					status: 200,
					headers: {
						"Content-Type": result.mimeType || "application/octet-stream",
						"Content-Disposition": `attachment; filename="${encodeURIComponent(result.fileName)}"`
					}
				});
			} catch (e) {
				console.error("[project-documents.download]", e?.message, e?.stack);
				return htmlErrorResponse("This document could not be downloaded right now. Please try again later.", 500);
			}
		}
		const projectId = url.searchParams.get("project_id");
		const activityId = url.searchParams.get("activity_id");
		const documentId = url.searchParams.get("document_id");
		if (documentId && url.searchParams.get("versions") === "true") return json({
			success: true,
			data: await getVersionHistory(db, documentId, companyId)
		});
		if (documentId && url.searchParams.get("detail") === "true") {
			const doc = await getDocumentDetail(db, documentId, companyId);
			if (!doc) return json({
				success: false,
				error: "Document not found."
			}, 404);
			return json({
				success: true,
				data: {
					...doc,
					is_previewable: isPreviewable(doc.mime_type),
					can_download: canDownload(user.access_type)
				}
			});
		}
		if (url.searchParams.get("comments") === "true") {
			if (!projectId && !activityId) return json({ error: "project_id or activity_id required" }, 400);
			return json(await listComments(db, companyId, {
				project_id: projectId || url.searchParams.get("comment_project_id") || "",
				activity_id: activityId || void 0,
				include_replies: url.searchParams.get("include_replies") === "true",
				page: parseInt(url.searchParams.get("page") || "1"),
				limit: parseInt(url.searchParams.get("limit") || "20")
			}));
		}
		if (projectId && url.searchParams.get("comment_count") === "true") return json({
			success: true,
			data: { count: await getProjectCommentCount(db, companyId, projectId) }
		});
		if (!projectId) return json({ error: "project_id required" }, 400);
		if (url.searchParams.get("count") === "true") return json({
			success: true,
			data: { count: await getProjectDocumentCount(db, companyId, projectId) }
		});
		if (url.searchParams.get("activity_counts") === "true") {
			const ids = url.searchParams.get("activity_ids");
			if (!ids) return json({ error: "activity_ids required" }, 400);
			return json({
				success: true,
				data: await getActivityDocumentCounts(db, companyId, ids.split(",").filter(Boolean))
			});
		}
		return json({
			success: true,
			data: await searchDocuments(db, {
				company_id: companyId,
				project_id: activityId ? void 0 : projectId,
				activity_id: activityId || void 0,
				search: url.searchParams.get("search") || void 0,
				category: url.searchParams.get("category") || void 0,
				page: parseInt(url.searchParams.get("page") || "1"),
				limit: parseInt(url.searchParams.get("limit") || "20")
			})
		});
	} catch (e) {
		return handleApiError("project-documents.get", e, "Unable to load documents. Please try again.");
	}
};
var POST = async ({ locals, request }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	const can = locals.can;
	const db = env.DB;
	const storage = env.STORAGE;
	const companyId = user.company_id;
	const ip = request.headers.get("cf-connecting-ip") || "unknown";
	try {
		if ((request.headers.get("content-type") || "").includes("multipart/form-data")) {
			const form = await request.formData();
			const file = form.get("file");
			if (!file) return json({ error: "File required" }, 400);
			const projectId = form.get("project_id");
			const activityId = form.get("activity_id");
			if (!projectId) return json({ error: "project_id required" }, 400);
			if (activityId) {
				const authResult = await authorizeActivityExecution(db, user, activityId);
				if (authResult === null) return json({ error: "Activity not found" }, 404);
				if (!authResult.authorized) if ((form.get("category") || "") === "approval_attachment") {
					const { canUserApprove } = await import("./activity-approval-service_CP80k-9G.mjs").then((n) => n.t);
					if (!await canUserApprove(db, companyId, activityId, user.id)) return json({ error: authResult.reason }, 403);
				} else return json({ error: authResult.reason }, 403);
			} else if (!can("projects", "edit")) return json({ error: "Forbidden. Upload requires edit permission." }, 403);
			return json({
				success: true,
				data: await uploadDocument(db, storage, file, {
					project_id: projectId,
					activity_id: activityId || void 0,
					category: form.get("category") || "other",
					upload_reason: form.get("reason") || void 0
				}, user.id, companyId, ip)
			}, 201);
		}
		const body = await request.json();
		const action = body.action;
		switch (action) {
			case "delete": {
				if (!body.document_id) return json({ error: "document_id required" }, 400);
				const docToDelete = await db.prepare(`SELECT activity_id, uploaded_by FROM documents WHERE id = ? AND company_id = ?`).bind(body.document_id, companyId).first();
				if (!docToDelete) return json({ error: "Document not found" }, 404);
				let effectiveRole = user.access_type;
				if (docToDelete.activity_id) {
					const authResult = await authorizeActivityExecution(db, user, docToDelete.activity_id);
					const isUploader = docToDelete.uploaded_by === user.id;
					if (authResult && authResult.authorized || isUploader) effectiveRole = "admin";
				}
				if (effectiveRole !== "admin" && !can("projects", "delete")) return json({ error: "Forbidden. Delete requires delete permission." }, 403);
				const result = await deleteDocument(db, storage, body.document_id, user.id, effectiveRole, companyId, ip);
				return json({
					success: result.success,
					error: result.error
				}, result.success ? 200 : 403);
			}
			case "preview":
				if (!body.document_id) return json({ error: "document_id required" }, 400);
				await logPreview(db, body.document_id, user.id, companyId, ip);
				return json({ success: true });
			case "download": {
				if (!body.document_id) return json({ error: "document_id required" }, 400);
				const result = await downloadDocument(db, storage, body.document_id, user.id, user.access_type, companyId, ip, body.version);
				if ("error" in result) return json({
					success: false,
					error: result.error
				}, 403);
				return json({
					success: true,
					data: { message: "Use GET /api/documents?action=download&id=<id> for file stream" }
				});
			}
			case "add_comment": {
				if (!can("projects", "view")) return json({ error: "Forbidden." }, 403);
				if (!body.project_id || !body.content) return json({ error: "project_id and content required" }, 400);
				const result = await addComment(db, companyId, user.id, {
					project_id: body.project_id,
					activity_id: body.activity_id || void 0,
					parent_comment_id: body.parent_comment_id || void 0,
					content: body.content,
					content_format: body.content_format || "plain"
				}, ip);
				return json(result, result.success ? 201 : 400);
			}
			case "edit_comment": {
				if (!body.comment_id || !body.content) return json({ error: "comment_id and content required" }, 400);
				const result = await editComment(db, companyId, user.id, body.comment_id, {
					content: body.content,
					content_format: body.content_format || void 0
				}, ip);
				return json(result, result.success ? 200 : 400);
			}
			case "delete_comment": {
				if (!body.comment_id) return json({ error: "comment_id required" }, 400);
				const result = await deleteComment(db, companyId, user.id, user.access_type, body.comment_id, ip);
				return json(result, result.success ? 200 : 400);
			}
			default: return json({ error: `Unknown action: ${action}` }, 400);
		}
	} catch (e) {
		return handleApiError("project-documents.post", e, "The operation could not be completed. Please try again.");
	}
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/project-documents@_@ts
var page = () => project_documents_exports;
//#endregion
export { page };
