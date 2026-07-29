globalThis.process ??= {};
globalThis.process.env ??= {};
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
	const [countResult, dataResult] = await Promise.all([db.prepare(`SELECT COUNT(*) as total FROM project_comments c ${where}`).bind(...params).first(), db.prepare(`SELECT c.*, u.first_name || ' ' || u.last_name as author_name FROM project_comments c JOIN users u ON c.author_id = u.id ${where} ORDER BY c.created_at DESC LIMIT ? OFFSET ?`).bind(...params, limit, offset).all()]);
	const comments = dataResult.results || [];
	if (comments.length > 0) {
		const commentIds = comments.map((c) => c.id);
		const placeholders = commentIds.map(() => "?").join(",");
		const { results: replyCounts } = await db.prepare(`SELECT parent_comment_id, COUNT(*) as cnt FROM project_comments WHERE parent_comment_id IN (${placeholders}) AND company_id = ? AND is_deleted = 0 GROUP BY parent_comment_id`).bind(...commentIds, companyId).all();
		const countMap = {};
		for (const r of replyCounts || []) countMap[r.parent_comment_id] = r.cnt;
		for (const comment of comments) comment.reply_count = countMap[comment.id] || 0;
		if (options.include_replies) {
			const { results: replies } = await db.prepare(`SELECT c.*, u.first_name || ' ' || u.last_name as author_name FROM project_comments c JOIN users u ON c.author_id = u.id WHERE c.parent_comment_id IN (${placeholders}) AND c.company_id = ? AND c.is_deleted = 0 ORDER BY c.created_at ASC`).bind(...commentIds, companyId).all();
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
export { listComments as a, getProjectCommentCount as i, deleteComment as n, editComment as r, addComment as t };
