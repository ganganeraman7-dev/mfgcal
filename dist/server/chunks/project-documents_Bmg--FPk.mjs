globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { t as authorizeActivityExecution } from "./activity-authorization_DhWtuHd4.mjs";
import { a as getDocumentDetail, c as getVersionHistory, d as searchDocuments, i as getActivityDocumentCounts, l as isPreviewable, n as deleteDocument, p as uploadDocument, r as downloadDocument, s as getProjectDocumentCount, t as canDownload, u as logPreview } from "./service_CFg3C3hT.mjs";
import { a as listComments, i as getProjectCommentCount, n as deleteComment, r as editComment, t as addComment } from "./comments-service_BlRaaxtZ.mjs";
import { env } from "cloudflare:workers";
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
			if (!documentId) return json({ error: "document_id required" }, 400);
			const ip = request.headers.get("cf-connecting-ip") || "unknown";
			const { resolveAccessType } = await import("./rbac_CXsJaLWw.mjs").then((n) => n.f);
			const userRole = resolveAccessType(user);
			const versionParam = url.searchParams.get("version");
			const version = versionParam ? parseInt(versionParam) : void 0;
			const result = await downloadDocument(db, storage, documentId, user.id, userRole, companyId, ip, version);
			if ("error" in result) return json({ error: result.error }, 403);
			return new Response(result.stream, {
				status: 200,
				headers: {
					"Content-Type": result.mimeType || "application/octet-stream",
					"Content-Disposition": `attachment; filename="${encodeURIComponent(result.fileName)}"`
				}
			});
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
		return json({ error: e.message }, 500);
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
		return json({ error: e.message }, 500);
	}
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/project-documents@_@ts
var page = () => project_documents_exports;
//#endregion
export { page };
