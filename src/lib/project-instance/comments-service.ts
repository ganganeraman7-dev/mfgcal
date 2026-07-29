/**
 * Comments Service — Project & Activity Collaboration
 *
 * Phase 7.3: Documents & Comments
 *
 * Provides:
 *   - Add comment (project-level or activity-level)
 *   - Edit own comment
 *   - Delete own comment (soft delete)
 *   - Reply to comment (threaded)
 *   - List comments with pagination
 *   - Comment count per entity
 *
 * Reuses:
 *   - document_activity_logs for audit (comment_added, comment_edited, comment_deleted)
 *   - Permission Engine — enforced at API layer
 *   - company_id scoping — multi-tenancy isolation
 *
 * Platform Service compliance:
 *   - All operations scoped by company_id
 *   - Soft delete for comment removal
 *   - Rich text support (basic formatting)
 *   - No hardcoded industry references
 */

// ─── Types ────────────────────────────────────────────────────────────────────

/** Comment record from the project_comments table */
export interface Comment {
  id: string;
  company_id: string;
  project_id: string;
  activity_id: string | null;
  parent_comment_id: string | null;
  author_id: string;
  author_name?: string;
  content: string;
  content_format: 'plain' | 'rich';
  is_edited: number;
  edited_at: string | null;
  is_deleted: number;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
  replies?: Comment[];
  reply_count?: number;
}

/** Input for creating a comment */
export interface CreateCommentInput {
  project_id: string;
  activity_id?: string;
  parent_comment_id?: string;
  content: string;
  content_format?: 'plain' | 'rich';
}

/** Input for editing a comment */
export interface EditCommentInput {
  content: string;
  content_format?: 'plain' | 'rich';
}

/** Options for listing comments */
export interface ListCommentsOptions {
  project_id: string;
  activity_id?: string;
  include_replies?: boolean;
  page?: number;
  limit?: number;
}

/** Service result pattern (consistent with other services) */
export interface CommentServiceResult<T = any> {
  success: boolean;
  data?: T;
  error?: string;
}

// ─── Add Comment ──────────────────────────────────────────────────────────────

/**
 * Add a new comment to a project or activity.
 * If parent_comment_id is provided, this is a reply.
 */
export async function addComment(
  db: D1Database,
  companyId: string,
  userId: string,
  input: CreateCommentInput,
  ip: string
): Promise<CommentServiceResult<Comment>> {
  // Validate content
  if (!input.content || input.content.trim().length === 0) {
    return { success: false, error: 'Comment content cannot be empty.' };
  }
  if (input.content.length > 10000) {
    return { success: false, error: 'Comment content exceeds maximum length (10,000 characters).' };
  }

  // Verify project belongs to company
  const project = await db.prepare(
    `SELECT id FROM projects WHERE id = ? AND company_id = ?`
  ).bind(input.project_id, companyId).first<{ id: string }>();
  if (!project) {
    return { success: false, error: 'Project not found.' };
  }

  // If activity_id provided, verify it belongs to the project
  if (input.activity_id) {
    const activity = await db.prepare(
      `SELECT id FROM project_tasks WHERE id = ? AND project_id = ? AND company_id = ?`
    ).bind(input.activity_id, input.project_id, companyId).first<{ id: string }>();
    if (!activity) {
      return { success: false, error: 'Activity not found in this project.' };
    }
  }

  // If reply, verify parent exists and belongs to same project
  if (input.parent_comment_id) {
    const parent = await db.prepare(
      `SELECT id, project_id FROM project_comments WHERE id = ? AND company_id = ? AND is_deleted = 0`
    ).bind(input.parent_comment_id, companyId).first<{ id: string; project_id: string }>();
    if (!parent) {
      return { success: false, error: 'Parent comment not found.' };
    }
    if (parent.project_id !== input.project_id) {
      return { success: false, error: 'Parent comment belongs to a different project.' };
    }
  }

  const id = crypto.randomUUID();
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const format = input.content_format || 'plain';

  await db.batch([
    db.prepare(
      `INSERT INTO project_comments (id, company_id, project_id, activity_id, parent_comment_id, author_id, content, content_format, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(id, companyId, input.project_id, input.activity_id || null, input.parent_comment_id || null, userId, input.content.trim(), format, ts, ts),
    // Audit log — reuse document_activity_logs for consistency
    db.prepare(
      `INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at) VALUES (?, ?, ?, 'comment_added', ?, ?, ?, ?)`
    ).bind(crypto.randomUUID(), companyId, input.project_id, JSON.stringify({ comment_id: id, project_id: input.project_id, activity_id: input.activity_id || null, is_reply: !!input.parent_comment_id }), userId, ip, ts),
  ]);

  const comment: Comment = {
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
    updated_at: ts,
  };

  return { success: true, data: comment };
}

// ─── Edit Comment ─────────────────────────────────────────────────────────────

/**
 * Edit a comment. Only the original author can edit their own comment.
 */
export async function editComment(
  db: D1Database,
  companyId: string,
  userId: string,
  commentId: string,
  input: EditCommentInput,
  ip: string
): Promise<CommentServiceResult<Comment>> {
  // Validate content
  if (!input.content || input.content.trim().length === 0) {
    return { success: false, error: 'Comment content cannot be empty.' };
  }
  if (input.content.length > 10000) {
    return { success: false, error: 'Comment content exceeds maximum length (10,000 characters).' };
  }

  // Fetch comment and verify ownership
  const comment = await db.prepare(
    `SELECT * FROM project_comments WHERE id = ? AND company_id = ? AND is_deleted = 0`
  ).bind(commentId, companyId).first<Comment>();
  if (!comment) {
    return { success: false, error: 'Comment not found.' };
  }
  if (comment.author_id !== userId) {
    return { success: false, error: 'You can only edit your own comments.' };
  }

  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const format = input.content_format || comment.content_format;

  await db.batch([
    db.prepare(
      `UPDATE project_comments SET content = ?, content_format = ?, is_edited = 1, edited_at = ?, updated_at = ? WHERE id = ? AND company_id = ?`
    ).bind(input.content.trim(), format, ts, ts, commentId, companyId),
    db.prepare(
      `INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at) VALUES (?, ?, ?, 'comment_edited', ?, ?, ?, ?)`
    ).bind(crypto.randomUUID(), companyId, comment.project_id, JSON.stringify({ comment_id: commentId, project_id: comment.project_id }), userId, ip, ts),
  ]);

  return {
    success: true,
    data: {
      ...comment,
      content: input.content.trim(),
      content_format: format,
      is_edited: 1,
      edited_at: ts,
      updated_at: ts,
    },
  };
}

// ─── Delete Comment ───────────────────────────────────────────────────────────

/**
 * Soft-delete a comment. Only the original author can delete their own comment.
 * Admin/management can delete any comment.
 */
export async function deleteComment(
  db: D1Database,
  companyId: string,
  userId: string,
  userRole: string,
  commentId: string,
  ip: string
): Promise<CommentServiceResult<void>> {
  const comment = await db.prepare(
    `SELECT * FROM project_comments WHERE id = ? AND company_id = ? AND is_deleted = 0`
  ).bind(commentId, companyId).first<Comment>();
  if (!comment) {
    return { success: false, error: 'Comment not found.' };
  }

  // Only author, admin, or management can delete
  const isAuthor = comment.author_id === userId;
  const isPrivileged = ['admin', 'management'].includes(userRole);
  if (!isAuthor && !isPrivileged) {
    return { success: false, error: 'You can only delete your own comments.' };
  }

  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);

  await db.batch([
    db.prepare(
      `UPDATE project_comments SET is_deleted = 1, deleted_at = ?, updated_at = ? WHERE id = ? AND company_id = ?`
    ).bind(ts, ts, commentId, companyId),
    db.prepare(
      `INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at) VALUES (?, ?, ?, 'comment_deleted', ?, ?, ?, ?)`
    ).bind(crypto.randomUUID(), companyId, comment.project_id, JSON.stringify({ comment_id: commentId, project_id: comment.project_id, deleted_by: userId, was_own: isAuthor }), userId, ip, ts),
  ]);

  return { success: true };
}

// ─── List Comments ────────────────────────────────────────────────────────────

/**
 * List comments for a project or activity. Returns top-level comments with reply counts.
 * Optionally includes nested replies.
 */
export async function listComments(
  db: D1Database,
  companyId: string,
  options: ListCommentsOptions
): Promise<CommentServiceResult<{ comments: Comment[]; total: number }>> {
  const page = options.page || 1;
  const limit = options.limit || 20;
  const offset = (page - 1) * limit;

  // Build WHERE clause
  let where = 'WHERE c.company_id = ? AND c.project_id = ? AND c.is_deleted = 0 AND c.parent_comment_id IS NULL';
  const params: any[] = [companyId, options.project_id];

  if (options.activity_id) {
    where += ' AND c.activity_id = ?';
    params.push(options.activity_id);
  } else {
    // Project-level comments only (no activity_id)
    where += ' AND c.activity_id IS NULL';
  }

  const [countResult, dataResult] = await Promise.all([
    db.prepare(`SELECT COUNT(*) as total FROM project_comments c ${where}`).bind(...params).first<{ total: number }>(),
    db.prepare(
      `SELECT c.*, u.first_name || ' ' || u.last_name as author_name FROM project_comments c JOIN users u ON c.author_id = u.id ${where} ORDER BY c.created_at DESC LIMIT ? OFFSET ?`
    ).bind(...params, limit, offset).all<Comment>(),
  ]);

  const comments: Comment[] = dataResult.results || [];

  // Include reply counts and optionally load replies
  if (comments.length > 0) {
    const commentIds = comments.map(c => c.id);
    const placeholders = commentIds.map(() => '?').join(',');

    // Get reply counts
    const { results: replyCounts } = await db.prepare(
      `SELECT parent_comment_id, COUNT(*) as cnt FROM project_comments WHERE parent_comment_id IN (${placeholders}) AND company_id = ? AND is_deleted = 0 GROUP BY parent_comment_id`
    ).bind(...commentIds, companyId).all<{ parent_comment_id: string; cnt: number }>();

    const countMap: Record<string, number> = {};
    for (const r of replyCounts || []) {
      countMap[r.parent_comment_id] = r.cnt;
    }

    for (const comment of comments) {
      comment.reply_count = countMap[comment.id] || 0;
    }

    // Load replies if requested
    if (options.include_replies) {
      const { results: replies } = await db.prepare(
        `SELECT c.*, u.first_name || ' ' || u.last_name as author_name FROM project_comments c JOIN users u ON c.author_id = u.id WHERE c.parent_comment_id IN (${placeholders}) AND c.company_id = ? AND c.is_deleted = 0 ORDER BY c.created_at ASC`
      ).bind(...commentIds, companyId).all<Comment>();

      const replyMap: Record<string, Comment[]> = {};
      for (const reply of replies || []) {
        if (!replyMap[reply.parent_comment_id!]) replyMap[reply.parent_comment_id!] = [];
        replyMap[reply.parent_comment_id!].push(reply);
      }
      for (const comment of comments) {
        comment.replies = replyMap[comment.id] || [];
      }
    }
  }

  return {
    success: true,
    data: {
      comments,
      total: countResult?.total || 0,
    },
  };
}

// ─── Comment Count ────────────────────────────────────────────────────────────

/**
 * Get comment count for a project (project-level only, excludes activity comments).
 */
export async function getProjectCommentCount(
  db: D1Database, companyId: string, projectId: string
): Promise<number> {
  const result = await db.prepare(
    `SELECT COUNT(*) as cnt FROM project_comments WHERE company_id = ? AND project_id = ? AND activity_id IS NULL AND is_deleted = 0`
  ).bind(companyId, projectId).first<{ cnt: number }>();
  return result?.cnt || 0;
}

/**
 * Get comment count for a specific activity.
 */
export async function getActivityCommentCount(
  db: D1Database, companyId: string, activityId: string
): Promise<number> {
  const result = await db.prepare(
    `SELECT COUNT(*) as cnt FROM project_comments WHERE company_id = ? AND activity_id = ? AND is_deleted = 0`
  ).bind(companyId, activityId).first<{ cnt: number }>();
  return result?.cnt || 0;
}
