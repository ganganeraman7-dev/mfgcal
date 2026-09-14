globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { m as resolveAccessType } from "./rbac_CovylN5n.mjs";
import { n as getClientIp, r as logAudit } from "./audit_BpYC0cKo.mjs";
import { env } from "cloudflare:workers";
//#region src/lib/project-chat/service.ts
/**
* Project Chat Service — V1
*
* Core business logic for project-level chat:
* - Authorization (who can access project chat)
* - Messages (create, list, delete)
* - Read tracking (mark as read, unread counts)
* - Mentions (@user tracking)
* - Conversations (auto-create on first message)
*
* Company isolation enforced in EVERY query.
*/
/**
* Determine if a user can access a project's chat.
*
* Authorization rules (evaluated in order):
* 1. Must be authenticated with a company_id
* 2. Project must exist and belong to user's company
* 3. Admin / Management / BD / PD → full access to all company projects
* 4. User is a project team member (primary_owner_id or backup_owner_id)
* 5. User is assigned to ANY task in the project
* 6. User is the project creator (created_by)
* 7. Otherwise → DENY
*/
async function canAccessProjectChat(db, user, projectId) {
	if (!user || !user.id) return {
		authorized: false,
		reason: "User not authenticated."
	};
	if (!user.company_id) return {
		authorized: false,
		reason: "User has no workspace."
	};
	const project = await db.prepare(`SELECT id, created_by FROM projects WHERE id = ? AND company_id = ?`).bind(projectId, user.company_id).first();
	if (!project) return {
		authorized: false,
		reason: "Project not found."
	};
	const accessType = resolveAccessType(user);
	if ([
		"admin",
		"management",
		"business_development",
		"product_development"
	].includes(accessType)) return {
		authorized: true,
		reason: `User has project-level access (${accessType}).`
	};
	if (project.created_by === user.id) return {
		authorized: true,
		reason: "User is the project creator."
	};
	if (await db.prepare(`SELECT 1 FROM project_team_mappings
     WHERE project_id = ? AND company_id = ?
       AND (primary_owner_id = ? OR backup_owner_id = ?)
     LIMIT 1`).bind(projectId, user.company_id, user.id, user.id).first()) return {
		authorized: true,
		reason: "User is a project team member."
	};
	if (await db.prepare(`SELECT 1 FROM project_tasks
     WHERE project_id = ? AND company_id = ? AND assigned_user_id = ?
     LIMIT 1`).bind(projectId, user.company_id, user.id).first()) return {
		authorized: true,
		reason: "User is assigned to a task in this project."
	};
	return {
		authorized: false,
		reason: "User is not authorized to access this project chat."
	};
}
/**
* Get or create the conversation for a project.
* Enforces one conversation per project per company.
*/
async function getOrCreateConversation(db, companyId, projectId) {
	const existing = await db.prepare(`SELECT id, company_id, project_id, created_at, updated_at
     FROM project_chat_conversations
     WHERE company_id = ? AND project_id = ?`).bind(companyId, projectId).first();
	if (existing) return existing;
	const id = crypto.randomUUID();
	const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	await db.prepare(`INSERT INTO project_chat_conversations (id, company_id, project_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)`).bind(id, companyId, projectId, ts, ts).run();
	return {
		id,
		company_id: companyId,
		project_id: projectId,
		created_at: ts,
		updated_at: ts
	};
}
/**
* Send a new chat message.
* Automatically creates conversation if needed.
* Returns the created message ID.
*/
async function sendMessage(db, companyId, projectId, userId, input) {
	if (!input.message_text || input.message_text.trim().length === 0) return {
		success: false,
		error: "Message text is required."
	};
	if (input.message_text.length > 5e3) return {
		success: false,
		error: "Message text exceeds maximum length (5000 characters)."
	};
	if (input.related_task_id) {
		if (!await db.prepare(`SELECT id FROM project_tasks WHERE id = ? AND project_id = ? AND company_id = ?`).bind(input.related_task_id, projectId, companyId).first()) return {
			success: false,
			error: "Related task not found in this project."
		};
	}
	const conversation = await getOrCreateConversation(db, companyId, projectId);
	const messageId = crypto.randomUUID();
	const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	await db.prepare(`INSERT INTO project_chat_messages (id, company_id, project_id, conversation_id, sender_user_id, message_text, related_task_id, has_attachments, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`).bind(messageId, companyId, projectId, conversation.id, userId, input.message_text.trim(), input.related_task_id || null, ts, ts).run();
	await db.prepare(`UPDATE project_chat_conversations SET updated_at = ? WHERE id = ?`).bind(ts, conversation.id).run();
	if (input.mentioned_user_ids && input.mentioned_user_ids.length > 0) {
		const mentionStmts = [...new Set(input.mentioned_user_ids)].map((mentionedUserId) => db.prepare(`INSERT INTO project_chat_mentions (id, company_id, message_id, mentioned_user_id, created_at) VALUES (?, ?, ?, ?, ?)`).bind(crypto.randomUUID(), companyId, messageId, mentionedUserId, ts));
		if (mentionStmts.length > 0) await db.batch(mentionStmts);
	}
	await markAsRead(db, companyId, projectId, userId, messageId);
	return {
		success: true,
		message_id: messageId
	};
}
/**
* List messages for a project chat (paginated, newest first by default).
* Excludes soft-deleted messages.
* Joins sender name for display.
*/
async function listMessages(db, companyId, projectId, options = {}) {
	const page = options.page || 1;
	const perPage = Math.min(options.per_page || 50, 100);
	const offset = (page - 1) * perPage;
	let whereClause = `m.company_id = ? AND m.project_id = ? AND m.deleted_at IS NULL`;
	const params = [companyId, projectId];
	if (options.before_id) {
		whereClause += ` AND m.created_at < (SELECT created_at FROM project_chat_messages WHERE id = ? AND company_id = ?)`;
		params.push(options.before_id, companyId);
	}
	if (options.after_id) {
		whereClause += ` AND m.created_at > (SELECT created_at FROM project_chat_messages WHERE id = ? AND company_id = ?)`;
		params.push(options.after_id, companyId);
	}
	const total = (await db.prepare(`SELECT COUNT(*) as cnt FROM project_chat_messages m WHERE ${whereClause}`).bind(...params).first())?.cnt || 0;
	const { results } = await db.prepare(`SELECT m.id, m.company_id, m.project_id, m.conversation_id,
            m.sender_user_id, u.name as sender_name, u.email as sender_email,
            m.message_text, m.related_task_id,
            pt.task_name as related_task_name,
            m.has_attachments, m.created_at, m.updated_at, m.deleted_at
     FROM project_chat_messages m
     JOIN users u ON u.id = m.sender_user_id
     LEFT JOIN project_tasks pt ON pt.id = m.related_task_id AND pt.company_id = m.company_id
     WHERE ${whereClause}
     ORDER BY m.created_at DESC
     LIMIT ? OFFSET ?`).bind(...params, perPage, offset).all();
	const messagesWithAttachments = (results || []).filter((m) => m.has_attachments);
	if (messagesWithAttachments.length > 0) {
		const msgIds = messagesWithAttachments.map((m) => m.id);
		const placeholders = msgIds.map(() => "?").join(",");
		const { results: attachments } = await db.prepare(`SELECT id, message_id, file_name, original_name, mime_type, file_size, created_at
       FROM documents
       WHERE message_id IN (${placeholders}) AND company_id = ? AND category = 'chat_attachment'`).bind(...msgIds, companyId).all();
		const attachmentMap = /* @__PURE__ */ new Map();
		for (const att of attachments || []) {
			if (!attachmentMap.has(att.message_id)) attachmentMap.set(att.message_id, []);
			attachmentMap.get(att.message_id).push({
				id: att.id,
				file_name: att.file_name,
				original_name: att.original_name,
				mime_type: att.mime_type,
				file_size: att.file_size,
				created_at: att.created_at
			});
		}
		for (const msg of results || []) msg.attachments = attachmentMap.get(msg.id) || [];
	}
	return {
		messages: results || [],
		total,
		page,
		per_page: perPage,
		has_more: offset + perPage < total
	};
}
/**
* Delete a message (soft-delete).
* Only the sender or an admin can delete.
*/
async function deleteMessage(db, companyId, messageId, userId, userAccessType) {
	const message = await db.prepare(`SELECT id, sender_user_id FROM project_chat_messages
     WHERE id = ? AND company_id = ? AND deleted_at IS NULL`).bind(messageId, companyId).first();
	if (!message) return {
		success: false,
		error: "Message not found."
	};
	const isAdmin = [
		"admin",
		"management",
		"business_development"
	].includes(userAccessType);
	if (message.sender_user_id !== userId && !isAdmin) return {
		success: false,
		error: "You can only delete your own messages."
	};
	const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	await db.prepare(`UPDATE project_chat_messages SET deleted_at = ?, updated_at = ? WHERE id = ? AND company_id = ?`).bind(ts, ts, messageId, companyId).run();
	return { success: true };
}
/**
* Mark messages as read up to a specific message ID.
*/
async function markAsRead(db, companyId, projectId, userId, messageId) {
	const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	let readMessageId = messageId;
	if (!readMessageId) readMessageId = (await db.prepare(`SELECT id FROM project_chat_messages
       WHERE company_id = ? AND project_id = ? AND deleted_at IS NULL
       ORDER BY created_at DESC LIMIT 1`).bind(companyId, projectId).first())?.id || null;
	const existing = await db.prepare(`SELECT id FROM project_chat_reads WHERE company_id = ? AND project_id = ? AND user_id = ?`).bind(companyId, projectId, userId).first();
	if (existing) await db.prepare(`UPDATE project_chat_reads SET last_read_message_id = ?, last_read_at = ? WHERE id = ?`).bind(readMessageId, ts, existing.id).run();
	else await db.prepare(`INSERT INTO project_chat_reads (id, company_id, project_id, user_id, last_read_message_id, last_read_at)
       VALUES (?, ?, ?, ?, ?, ?)`).bind(crypto.randomUUID(), companyId, projectId, userId, readMessageId, ts).run();
	return { success: true };
}
/**
* Get unread message count for a user across one or more projects.
*/
async function getUnreadCounts(db, companyId, userId, projectIds) {
	if (projectIds && projectIds.length === 0) return [];
	let readPositions;
	if (projectIds) {
		const placeholders = projectIds.map(() => "?").join(",");
		const { results } = await db.prepare(`SELECT project_id, last_read_message_id
       FROM project_chat_reads
       WHERE company_id = ? AND user_id = ? AND project_id IN (${placeholders})`).bind(companyId, userId, ...projectIds).all();
		readPositions = new Map((results || []).map((r) => [r.project_id, r.last_read_message_id]));
	} else {
		const { results } = await db.prepare(`SELECT project_id, last_read_message_id
       FROM project_chat_reads
       WHERE company_id = ? AND user_id = ?`).bind(companyId, userId).all();
		readPositions = new Map((results || []).map((r) => [r.project_id, r.last_read_message_id]));
	}
	const results = [];
	const targetProjects = projectIds || [...readPositions.keys()];
	if (!projectIds) {
		const { results: projectsWithMsgs } = await db.prepare(`SELECT DISTINCT project_id FROM project_chat_messages
       WHERE company_id = ? AND deleted_at IS NULL`).bind(companyId).all();
		for (const p of projectsWithMsgs || []) if (!targetProjects.includes(p.project_id)) targetProjects.push(p.project_id);
	}
	for (const pid of targetProjects) {
		const lastReadId = readPositions.get(pid) || null;
		let count;
		if (!lastReadId) count = (await db.prepare(`SELECT COUNT(*) as cnt FROM project_chat_messages
         WHERE company_id = ? AND project_id = ? AND deleted_at IS NULL`).bind(companyId, pid).first())?.cnt || 0;
		else count = (await db.prepare(`SELECT COUNT(*) as cnt FROM project_chat_messages
         WHERE company_id = ? AND project_id = ? AND deleted_at IS NULL
           AND created_at > (SELECT created_at FROM project_chat_messages WHERE id = ? AND company_id = ?)`).bind(companyId, pid, lastReadId, companyId).first())?.cnt || 0;
		if (count > 0 || projectIds && projectIds.includes(pid)) results.push({
			project_id: pid,
			unread_count: count
		});
	}
	return results;
}
/**
* Get unread count for a single project for a user.
*/
async function getUnreadCount(db, companyId, userId, projectId) {
	return (await getUnreadCounts(db, companyId, userId, [projectId]))[0]?.unread_count || 0;
}
/**
* Get list of mentionable users for a project (those with chat access).
*/
async function getMentionableUsers(db, companyId, projectId) {
	const { results: elevatedUsers } = await db.prepare(`SELECT id, name, email, access_type FROM users
     WHERE company_id = ? AND status = 'active'
       AND access_type IN ('admin', 'management', 'business_development', 'product_development')`).bind(companyId).all();
	const { results: teamMembers } = await db.prepare(`SELECT DISTINCT u.id, u.name, u.email, u.access_type
     FROM project_team_mappings ptm
     JOIN users u ON (u.id = ptm.primary_owner_id OR u.id = ptm.backup_owner_id)
     WHERE ptm.project_id = ? AND ptm.company_id = ? AND u.status = 'active'`).bind(projectId, companyId).all();
	const { results: taskAssignees } = await db.prepare(`SELECT DISTINCT u.id, u.name, u.email, u.access_type
     FROM project_tasks pt
     JOIN users u ON u.id = pt.assigned_user_id
     WHERE pt.project_id = ? AND pt.company_id = ? AND u.status = 'active'`).bind(projectId, companyId).all();
	const userMap = /* @__PURE__ */ new Map();
	for (const u of [
		...elevatedUsers || [],
		...teamMembers || [],
		...taskAssignees || []
	]) if (!userMap.has(u.id)) userMap.set(u.id, u);
	return Array.from(userMap.values()).sort((a, b) => a.name.localeCompare(b.name));
}
/**
* List chat attachments for a project (separate view from project documents).
*/
async function listChatAttachments(db, companyId, projectId, options = {}) {
	const page = options.page || 1;
	const perPage = Math.min(options.per_page || 20, 50);
	const offset = (page - 1) * perPage;
	const countResult = await db.prepare(`SELECT COUNT(*) as cnt FROM documents
     WHERE company_id = ? AND project_id = ? AND category = 'chat_attachment'`).bind(companyId, projectId).first();
	const { results } = await db.prepare(`SELECT d.id, d.file_name, d.original_name, d.mime_type, d.file_size, d.created_at,
            d.message_id, u.name as uploaded_by_name
     FROM documents d
     JOIN users u ON u.id = d.uploaded_by
     WHERE d.company_id = ? AND d.project_id = ? AND d.category = 'chat_attachment'
     ORDER BY d.created_at DESC
     LIMIT ? OFFSET ?`).bind(companyId, projectId, perPage, offset).all();
	return {
		attachments: results || [],
		total: countResult?.cnt || 0,
		page,
		per_page: perPage
	};
}
/**
* Update message has_attachments flag after uploading an attachment.
*/
async function markMessageHasAttachments(db, companyId, messageId) {
	await db.prepare(`UPDATE project_chat_messages SET has_attachments = 1, updated_at = ?
     WHERE id = ? AND company_id = ?`).bind((/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19), messageId, companyId).run();
}
/**
* Check if user can view a specific task (for task references in chat).
* Task visibility rules are kept separate from chat access.
*/
async function canViewTask(db, user, taskId) {
	if (!user.company_id) return false;
	const accessType = resolveAccessType(user);
	if ([
		"admin",
		"management",
		"business_development",
		"product_development"
	].includes(accessType)) return true;
	const task = await db.prepare(`SELECT assigned_user_id, project_id FROM project_tasks WHERE id = ? AND company_id = ?`).bind(taskId, user.company_id).first();
	if (!task) return false;
	if (task.assigned_user_id === user.id) return true;
	return !!await db.prepare(`SELECT 1 FROM project_team_mappings
     WHERE project_id = ? AND company_id = ?
       AND (primary_owner_id = ? OR backup_owner_id = ?)
     LIMIT 1`).bind(task.project_id, user.company_id, user.id, user.id).first();
}
//#endregion
//#region src/pages/workspace/api/project-chat.ts
/**
* Project Chat — REST API Endpoint
*
* Phase: Project Chat V1
*
* GET Endpoints:
*   ?project_id=<id>                          — List messages (paginated)
*   ?project_id=<id>&unread=true              — Get unread count
*   ?project_id=<id>&mentionable=true         — Get mentionable users
*   ?project_id=<id>&attachments=true         — List chat attachments
*   ?unread_all=true                          — Get unread counts for all projects
*   ?project_id=<id>&can_view_task=<taskId>   — Check task visibility
*
* POST Endpoints (action-based):
*   { action: "send_message", project_id, message_text, related_task_id?, mentioned_user_ids? }
*   { action: "mark_read", project_id, message_id? }
*   { action: "delete_message", message_id }
*   { action: "upload_attachment", ... } — Multipart form upload
*
* All operations enforce:
*   - Authentication (session)
*   - Company isolation (company_id from session)
*   - Project chat authorization (canAccessProjectChat)
*/
var project_chat_exports = /* @__PURE__ */ __exportAll({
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
	const db = env.DB;
	const companyId = user.company_id;
	try {
		if (url.searchParams.get("unread_all") === "true") return json({
			success: true,
			data: await getUnreadCounts(db, companyId, user.id)
		});
		const projectId = url.searchParams.get("project_id");
		if (!projectId) return json({
			success: false,
			error: "Missing required parameter: project_id"
		}, 400);
		const authResult = await canAccessProjectChat(db, user, projectId);
		if (!authResult.authorized) return json({
			success: false,
			error: authResult.reason
		}, 403);
		if (url.searchParams.get("unread") === "true") return json({
			success: true,
			data: { unread_count: await getUnreadCount(db, companyId, user.id, projectId) }
		});
		if (url.searchParams.get("mentionable") === "true") return json({
			success: true,
			data: await getMentionableUsers(db, companyId, projectId)
		});
		if (url.searchParams.get("attachments") === "true") return json({
			success: true,
			data: await listChatAttachments(db, companyId, projectId, {
				page: parseInt(url.searchParams.get("page") || "1"),
				per_page: parseInt(url.searchParams.get("per_page") || "20")
			})
		});
		const taskId = url.searchParams.get("can_view_task");
		if (taskId) return json({
			success: true,
			data: { can_view: await canViewTask(db, user, taskId) }
		});
		return json({
			success: true,
			data: await listMessages(db, companyId, projectId, {
				page: parseInt(url.searchParams.get("page") || "1"),
				per_page: parseInt(url.searchParams.get("per_page") || "50"),
				before_id: url.searchParams.get("before_id") || void 0,
				after_id: url.searchParams.get("after_id") || void 0
			})
		});
	} catch (e) {
		console.error("Project chat GET error:", e);
		return json({
			success: false,
			error: "Internal server error"
		}, 500);
	}
};
var POST = async ({ locals, request }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	const db = env.DB;
	const storage = env.STORAGE;
	const companyId = user.company_id;
	const ip = getClientIp(request);
	try {
		if ((request.headers.get("content-type") || "").includes("multipart/form-data")) {
			const form = await request.formData();
			const file = form.get("file");
			if (!file) return json({ error: "File required" }, 400);
			const projectId = form.get("project_id");
			const messageId = form.get("message_id");
			if (!projectId) return json({ error: "project_id required" }, 400);
			const authResult = await canAccessProjectChat(db, user, projectId);
			if (!authResult.authorized) return json({
				success: false,
				error: authResult.reason
			}, 403);
			if (file.size > 10 * 1024 * 1024) return json({
				success: false,
				error: "File too large. Maximum 10MB for chat attachments."
			}, 400);
			const { uploadDocument } = await import("./service_CFg3C3hT.mjs").then((n) => n.f);
			const result = await uploadDocument(db, storage, file, {
				project_id: projectId,
				category: "chat_attachment"
			}, user.id, companyId, ip);
			if (messageId) {
				if (await db.prepare(`SELECT id FROM project_chat_messages WHERE id = ? AND company_id = ? AND project_id = ?`).bind(messageId, companyId, projectId).first()) {
					await db.prepare(`UPDATE documents SET message_id = ? WHERE id = ? AND company_id = ?`).bind(messageId, result.document_id, companyId).run();
					await markMessageHasAttachments(db, companyId, messageId);
				}
			}
			await logAudit(db, {
				userId: user.id,
				userEmail: user.email,
				action: "file.uploaded",
				entityType: "chat_attachment",
				entityId: result.document_id,
				newValue: {
					project_id: projectId,
					message_id: messageId,
					file_name: file.name,
					file_size: file.size
				},
				ipAddress: ip
			});
			return json({
				success: true,
				data: {
					document_id: result.document_id,
					version: result.version
				}
			}, 201);
		}
		const body = await request.json();
		const action = body.action;
		switch (action) {
			case "send_message": {
				const { project_id, message_text, related_task_id, mentioned_user_ids } = body;
				if (!project_id) return json({
					success: false,
					error: "project_id required"
				}, 400);
				const authResult = await canAccessProjectChat(db, user, project_id);
				if (!authResult.authorized) return json({
					success: false,
					error: authResult.reason
				}, 403);
				const result = await sendMessage(db, companyId, project_id, user.id, {
					message_text,
					related_task_id: related_task_id || null,
					mentioned_user_ids: mentioned_user_ids || []
				});
				if (!result.success) return json({
					success: false,
					error: result.error
				}, 400);
				if (mentioned_user_ids && mentioned_user_ids.length > 0) await createMentionNotifications(db, companyId, project_id, user, result.message_id, mentioned_user_ids, message_text);
				await logAudit(db, {
					userId: user.id,
					userEmail: user.email,
					action: "file.uploaded",
					entityType: "chat_message",
					entityId: result.message_id,
					newValue: {
						project_id,
						message_text: message_text?.slice(0, 100)
					},
					ipAddress: ip
				});
				return json({
					success: true,
					data: { message_id: result.message_id }
				}, 201);
			}
			case "mark_read": {
				const { project_id, message_id } = body;
				if (!project_id) return json({
					success: false,
					error: "project_id required"
				}, 400);
				const authResult = await canAccessProjectChat(db, user, project_id);
				if (!authResult.authorized) return json({
					success: false,
					error: authResult.reason
				}, 403);
				await markAsRead(db, companyId, project_id, user.id, message_id || void 0);
				return json({ success: true });
			}
			case "delete_message": {
				const { message_id } = body;
				if (!message_id) return json({
					success: false,
					error: "message_id required"
				}, 400);
				const msg = await db.prepare(`SELECT project_id FROM project_chat_messages WHERE id = ? AND company_id = ?`).bind(message_id, companyId).first();
				if (!msg) return json({
					success: false,
					error: "Message not found"
				}, 404);
				const authResult = await canAccessProjectChat(db, user, msg.project_id);
				if (!authResult.authorized) return json({
					success: false,
					error: authResult.reason
				}, 403);
				const accessType = resolveAccessType(user);
				const result = await deleteMessage(db, companyId, message_id, user.id, accessType);
				if (!result.success) return json({
					success: false,
					error: result.error
				}, 403);
				await logAudit(db, {
					userId: user.id,
					userEmail: user.email,
					action: "rfq.deleted",
					entityType: "chat_message",
					entityId: message_id,
					ipAddress: ip
				});
				return json({ success: true });
			}
			default: return json({
				success: false,
				error: `Unknown action: ${action}`
			}, 400);
		}
	} catch (e) {
		console.error("Project chat POST error:", e);
		return json({
			success: false,
			error: "Internal server error"
		}, 500);
	}
};
async function createMentionNotifications(db, companyId, projectId, sender, messageId, mentionedUserIds, messageText) {
	const projectName = (await db.prepare(`SELECT project_name FROM projects WHERE id = ? AND company_id = ?`).bind(projectId, companyId).first())?.project_name || "Unknown Project";
	const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	const preview = messageText.length > 80 ? messageText.slice(0, 80) + "..." : messageText;
	const stmts = mentionedUserIds.filter((uid) => uid !== sender.id).map((userId) => db.prepare(`INSERT INTO notifications (id, company_id, user_id, type, title, message, link, is_read, created_at)
         VALUES (?, ?, ?, 'chat_mention', ?, ?, ?, 0, ?)`).bind(crypto.randomUUID(), companyId, userId, `${sender.name} mentioned you in ${projectName}`, preview, `/workspace/projects/${projectId}/?tab=chat`, ts));
	if (stmts.length > 0) await db.batch(stmts);
}
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/project-chat@_@ts
var page = () => project_chat_exports;
//#endregion
export { page };
