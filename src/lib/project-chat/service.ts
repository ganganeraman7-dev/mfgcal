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

import { isOwnerOrAdmin, resolveAccessType } from '../rbac';
import type { User } from '../auth';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ChatMessage {
  id: string;
  company_id: string;
  project_id: string;
  conversation_id: string;
  sender_user_id: string;
  sender_name?: string;
  sender_email?: string;
  message_text: string;
  related_task_id: string | null;
  related_task_name?: string | null;
  has_attachments: number;
  attachments?: ChatAttachment[];
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface ChatAttachment {
  id: string;
  file_name: string;
  original_name: string;
  mime_type: string;
  file_size: number;
  created_at: string;
}

export interface ChatReadPosition {
  id: string;
  company_id: string;
  project_id: string;
  user_id: string;
  last_read_message_id: string | null;
  last_read_at: string;
}

export interface ChatMention {
  id: string;
  company_id: string;
  message_id: string;
  mentioned_user_id: string;
  created_at: string;
}

export interface ChatConversation {
  id: string;
  company_id: string;
  project_id: string;
  created_at: string;
  updated_at: string;
}

export interface SendMessageInput {
  message_text: string;
  related_task_id?: string | null;
  mentioned_user_ids?: string[];
}

export interface ChatMessageListResult {
  messages: ChatMessage[];
  total: number;
  page: number;
  per_page: number;
  has_more: boolean;
}

export interface UnreadCountResult {
  project_id: string;
  unread_count: number;
}

// ─── Authorization ────────────────────────────────────────────────────────────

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
export async function canAccessProjectChat(
  db: D1Database,
  user: Pick<User, 'id' | 'company_id' | 'role' | 'access_type'>,
  projectId: string
): Promise<{ authorized: boolean; reason: string }> {
  if (!user || !user.id) {
    return { authorized: false, reason: 'User not authenticated.' };
  }
  if (!user.company_id) {
    return { authorized: false, reason: 'User has no workspace.' };
  }

  // Verify project exists and belongs to company
  const project = await db.prepare(
    `SELECT id, created_by FROM projects WHERE id = ? AND company_id = ?`
  ).bind(projectId, user.company_id).first<{ id: string; created_by: string }>();

  if (!project) {
    return { authorized: false, reason: 'Project not found.' };
  }

  // Rule 3: Elevated roles have full access
  const accessType = resolveAccessType(user);
  if (['admin', 'management', 'business_development', 'product_development'].includes(accessType)) {
    return { authorized: true, reason: `User has project-level access (${accessType}).` };
  }

  // Rule 6: Project creator
  if (project.created_by === user.id) {
    return { authorized: true, reason: 'User is the project creator.' };
  }

  // Rule 4: Project team member
  const teamMember = await db.prepare(
    `SELECT 1 FROM project_team_mappings
     WHERE project_id = ? AND company_id = ?
       AND (primary_owner_id = ? OR backup_owner_id = ?)
     LIMIT 1`
  ).bind(projectId, user.company_id, user.id, user.id).first();

  if (teamMember) {
    return { authorized: true, reason: 'User is a project team member.' };
  }

  // Rule 5: Assigned to any task in the project
  const taskAssignment = await db.prepare(
    `SELECT 1 FROM project_tasks
     WHERE project_id = ? AND company_id = ? AND assigned_user_id = ?
     LIMIT 1`
  ).bind(projectId, user.company_id, user.id).first();

  if (taskAssignment) {
    return { authorized: true, reason: 'User is assigned to a task in this project.' };
  }

  return { authorized: false, reason: 'User is not authorized to access this project chat.' };
}

// ─── Conversations ────────────────────────────────────────────────────────────

/**
 * Get or create the conversation for a project.
 * Enforces one conversation per project per company.
 */
export async function getOrCreateConversation(
  db: D1Database,
  companyId: string,
  projectId: string
): Promise<ChatConversation> {
  // Try to get existing
  const existing = await db.prepare(
    `SELECT id, company_id, project_id, created_at, updated_at
     FROM project_chat_conversations
     WHERE company_id = ? AND project_id = ?`
  ).bind(companyId, projectId).first<ChatConversation>();

  if (existing) return existing;

  // Create new
  const id = crypto.randomUUID();
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);

  await db.prepare(
    `INSERT INTO project_chat_conversations (id, company_id, project_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)`
  ).bind(id, companyId, projectId, ts, ts).run();

  return { id, company_id: companyId, project_id: projectId, created_at: ts, updated_at: ts };
}

// ─── Messages ─────────────────────────────────────────────────────────────────

/**
 * Send a new chat message.
 * Automatically creates conversation if needed.
 * Returns the created message ID.
 */
export async function sendMessage(
  db: D1Database,
  companyId: string,
  projectId: string,
  userId: string,
  input: SendMessageInput
): Promise<{ success: boolean; message_id?: string; error?: string }> {
  if (!input.message_text || input.message_text.trim().length === 0) {
    return { success: false, error: 'Message text is required.' };
  }

  if (input.message_text.length > 5000) {
    return { success: false, error: 'Message text exceeds maximum length (5000 characters).' };
  }

  // Validate related_task_id if provided
  if (input.related_task_id) {
    const task = await db.prepare(
      `SELECT id FROM project_tasks WHERE id = ? AND project_id = ? AND company_id = ?`
    ).bind(input.related_task_id, projectId, companyId).first();
    if (!task) {
      return { success: false, error: 'Related task not found in this project.' };
    }
  }

  const conversation = await getOrCreateConversation(db, companyId, projectId);
  const messageId = crypto.randomUUID();
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);

  // Insert message
  await db.prepare(
    `INSERT INTO project_chat_messages (id, company_id, project_id, conversation_id, sender_user_id, message_text, related_task_id, has_attachments, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
  ).bind(messageId, companyId, projectId, conversation.id, userId, input.message_text.trim(), input.related_task_id || null, ts, ts).run();

  // Update conversation timestamp
  await db.prepare(
    `UPDATE project_chat_conversations SET updated_at = ? WHERE id = ?`
  ).bind(ts, conversation.id).run();

  // Insert mentions
  if (input.mentioned_user_ids && input.mentioned_user_ids.length > 0) {
    const uniqueMentions = [...new Set(input.mentioned_user_ids)];
    const mentionStmts = uniqueMentions.map(mentionedUserId =>
      db.prepare(
        `INSERT INTO project_chat_mentions (id, company_id, message_id, mentioned_user_id, created_at) VALUES (?, ?, ?, ?, ?)`
      ).bind(crypto.randomUUID(), companyId, messageId, mentionedUserId, ts)
    );
    if (mentionStmts.length > 0) {
      await db.batch(mentionStmts);
    }
  }

  // Auto-update sender's read position
  await markAsRead(db, companyId, projectId, userId, messageId);

  return { success: true, message_id: messageId };
}

/**
 * List messages for a project chat (paginated, newest first by default).
 * Excludes soft-deleted messages.
 * Joins sender name for display.
 */
export async function listMessages(
  db: D1Database,
  companyId: string,
  projectId: string,
  options: { page?: number; per_page?: number; before_id?: string; after_id?: string } = {}
): Promise<ChatMessageListResult> {
  const page = options.page || 1;
  const perPage = Math.min(options.per_page || 50, 100);
  const offset = (page - 1) * perPage;

  // Build query with optional cursor-based pagination
  let whereClause = `m.company_id = ? AND m.project_id = ? AND m.deleted_at IS NULL`;
  const params: any[] = [companyId, projectId];

  if (options.before_id) {
    whereClause += ` AND m.created_at < (SELECT created_at FROM project_chat_messages WHERE id = ? AND company_id = ?)`;
    params.push(options.before_id, companyId);
  }

  if (options.after_id) {
    whereClause += ` AND m.created_at > (SELECT created_at FROM project_chat_messages WHERE id = ? AND company_id = ?)`;
    params.push(options.after_id, companyId);
  }

  // Count total
  const countResult = await db.prepare(
    `SELECT COUNT(*) as cnt FROM project_chat_messages m WHERE ${whereClause}`
  ).bind(...params).first<{ cnt: number }>();
  const total = countResult?.cnt || 0;

  // Fetch messages with sender info
  const { results } = await db.prepare(
    `SELECT m.id, m.company_id, m.project_id, m.conversation_id,
            m.sender_user_id, u.name as sender_name, u.email as sender_email,
            m.message_text, m.related_task_id,
            pt.task_name as related_task_name,
            m.has_attachments, m.created_at, m.updated_at, m.deleted_at
     FROM project_chat_messages m
     JOIN users u ON u.id = m.sender_user_id
     LEFT JOIN project_tasks pt ON pt.id = m.related_task_id AND pt.company_id = m.company_id
     WHERE ${whereClause}
     ORDER BY m.created_at DESC
     LIMIT ? OFFSET ?`
  ).bind(...params, perPage, offset).all<ChatMessage>();

  // Fetch attachments for messages that have them
  const messagesWithAttachments = (results || []).filter(m => m.has_attachments);
  if (messagesWithAttachments.length > 0) {
    const msgIds = messagesWithAttachments.map(m => m.id);
    const placeholders = msgIds.map(() => '?').join(',');
    const { results: attachments } = await db.prepare(
      `SELECT id, message_id, file_name, original_name, mime_type, file_size, created_at
       FROM documents
       WHERE message_id IN (${placeholders}) AND company_id = ? AND category = 'chat_attachment'`
    ).bind(...msgIds, companyId).all<any>();

    const attachmentMap = new Map<string, ChatAttachment[]>();
    for (const att of (attachments || [])) {
      if (!attachmentMap.has(att.message_id)) {
        attachmentMap.set(att.message_id, []);
      }
      attachmentMap.get(att.message_id)!.push({
        id: att.id,
        file_name: att.file_name,
        original_name: att.original_name,
        mime_type: att.mime_type,
        file_size: att.file_size,
        created_at: att.created_at,
      });
    }

    for (const msg of (results || [])) {
      msg.attachments = attachmentMap.get(msg.id) || [];
    }
  }

  return {
    messages: results || [],
    total,
    page,
    per_page: perPage,
    has_more: offset + perPage < total,
  };
}

/**
 * Delete a message (soft-delete).
 * Only the sender or an admin can delete.
 */
export async function deleteMessage(
  db: D1Database,
  companyId: string,
  messageId: string,
  userId: string,
  userAccessType: string
): Promise<{ success: boolean; error?: string }> {
  const message = await db.prepare(
    `SELECT id, sender_user_id FROM project_chat_messages
     WHERE id = ? AND company_id = ? AND deleted_at IS NULL`
  ).bind(messageId, companyId).first<{ id: string; sender_user_id: string }>();

  if (!message) {
    return { success: false, error: 'Message not found.' };
  }

  // Only sender or admin can delete
  const isAdmin = ['admin', 'management', 'business_development'].includes(userAccessType);
  if (message.sender_user_id !== userId && !isAdmin) {
    return { success: false, error: 'You can only delete your own messages.' };
  }

  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
  await db.prepare(
    `UPDATE project_chat_messages SET deleted_at = ?, updated_at = ? WHERE id = ? AND company_id = ?`
  ).bind(ts, ts, messageId, companyId).run();

  return { success: true };
}

// ─── Read Tracking ────────────────────────────────────────────────────────────

/**
 * Mark messages as read up to a specific message ID.
 */
export async function markAsRead(
  db: D1Database,
  companyId: string,
  projectId: string,
  userId: string,
  messageId?: string
): Promise<{ success: boolean }> {
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);

  // If no messageId, use the latest message in the conversation
  let readMessageId = messageId;
  if (!readMessageId) {
    const latest = await db.prepare(
      `SELECT id FROM project_chat_messages
       WHERE company_id = ? AND project_id = ? AND deleted_at IS NULL
       ORDER BY created_at DESC LIMIT 1`
    ).bind(companyId, projectId).first<{ id: string }>();
    readMessageId = latest?.id || null;
  }

  // Upsert read position
  const existing = await db.prepare(
    `SELECT id FROM project_chat_reads WHERE company_id = ? AND project_id = ? AND user_id = ?`
  ).bind(companyId, projectId, userId).first<{ id: string }>();

  if (existing) {
    await db.prepare(
      `UPDATE project_chat_reads SET last_read_message_id = ?, last_read_at = ? WHERE id = ?`
    ).bind(readMessageId, ts, existing.id).run();
  } else {
    await db.prepare(
      `INSERT INTO project_chat_reads (id, company_id, project_id, user_id, last_read_message_id, last_read_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).bind(crypto.randomUUID(), companyId, projectId, userId, readMessageId, ts).run();
  }

  return { success: true };
}

/**
 * Get unread message count for a user across one or more projects.
 */
export async function getUnreadCounts(
  db: D1Database,
  companyId: string,
  userId: string,
  projectIds?: string[]
): Promise<UnreadCountResult[]> {
  if (projectIds && projectIds.length === 0) return [];

  // Get read positions for this user
  let readPositions: Map<string, string | null>;

  if (projectIds) {
    const placeholders = projectIds.map(() => '?').join(',');
    const { results } = await db.prepare(
      `SELECT project_id, last_read_message_id
       FROM project_chat_reads
       WHERE company_id = ? AND user_id = ? AND project_id IN (${placeholders})`
    ).bind(companyId, userId, ...projectIds).all<{ project_id: string; last_read_message_id: string | null }>();
    readPositions = new Map((results || []).map(r => [r.project_id, r.last_read_message_id]));
  } else {
    const { results } = await db.prepare(
      `SELECT project_id, last_read_message_id
       FROM project_chat_reads
       WHERE company_id = ? AND user_id = ?`
    ).bind(companyId, userId).all<{ project_id: string; last_read_message_id: string | null }>();
    readPositions = new Map((results || []).map(r => [r.project_id, r.last_read_message_id]));
  }

  // Count unread for each project
  const results: UnreadCountResult[] = [];
  const targetProjects = projectIds || [...readPositions.keys()];

  // Also find projects with messages but no read position
  if (!projectIds) {
    const { results: projectsWithMsgs } = await db.prepare(
      `SELECT DISTINCT project_id FROM project_chat_messages
       WHERE company_id = ? AND deleted_at IS NULL`
    ).bind(companyId).all<{ project_id: string }>();
    for (const p of (projectsWithMsgs || [])) {
      if (!targetProjects.includes(p.project_id)) {
        targetProjects.push(p.project_id);
      }
    }
  }

  for (const pid of targetProjects) {
    const lastReadId = readPositions.get(pid) || null;

    let count: number;
    if (!lastReadId) {
      // Never read — all messages are unread
      const result = await db.prepare(
        `SELECT COUNT(*) as cnt FROM project_chat_messages
         WHERE company_id = ? AND project_id = ? AND deleted_at IS NULL`
      ).bind(companyId, pid).first<{ cnt: number }>();
      count = result?.cnt || 0;
    } else {
      // Count messages created after the last-read message
      const result = await db.prepare(
        `SELECT COUNT(*) as cnt FROM project_chat_messages
         WHERE company_id = ? AND project_id = ? AND deleted_at IS NULL
           AND created_at > (SELECT created_at FROM project_chat_messages WHERE id = ? AND company_id = ?)`
      ).bind(companyId, pid, lastReadId, companyId).first<{ cnt: number }>();
      count = result?.cnt || 0;
    }

    if (count > 0 || (projectIds && projectIds.includes(pid))) {
      results.push({ project_id: pid, unread_count: count });
    }
  }

  return results;
}

/**
 * Get unread count for a single project for a user.
 */
export async function getUnreadCount(
  db: D1Database,
  companyId: string,
  userId: string,
  projectId: string
): Promise<number> {
  const results = await getUnreadCounts(db, companyId, userId, [projectId]);
  return results[0]?.unread_count || 0;
}

// ─── Mentions ─────────────────────────────────────────────────────────────────

/**
 * Get list of mentionable users for a project (those with chat access).
 */
export async function getMentionableUsers(
  db: D1Database,
  companyId: string,
  projectId: string
): Promise<Array<{ id: string; name: string; email: string; access_type: string }>> {
  // Get elevated role users (they always have access)
  const { results: elevatedUsers } = await db.prepare(
    `SELECT id, name, email, access_type FROM users
     WHERE company_id = ? AND status = 'active'
       AND access_type IN ('admin', 'management', 'business_development', 'product_development')`
  ).bind(companyId).all<{ id: string; name: string; email: string; access_type: string }>();

  // Get project team members
  const { results: teamMembers } = await db.prepare(
    `SELECT DISTINCT u.id, u.name, u.email, u.access_type
     FROM project_team_mappings ptm
     JOIN users u ON (u.id = ptm.primary_owner_id OR u.id = ptm.backup_owner_id)
     WHERE ptm.project_id = ? AND ptm.company_id = ? AND u.status = 'active'`
  ).bind(projectId, companyId).all<{ id: string; name: string; email: string; access_type: string }>();

  // Get task assignees
  const { results: taskAssignees } = await db.prepare(
    `SELECT DISTINCT u.id, u.name, u.email, u.access_type
     FROM project_tasks pt
     JOIN users u ON u.id = pt.assigned_user_id
     WHERE pt.project_id = ? AND pt.company_id = ? AND u.status = 'active'`
  ).bind(projectId, companyId).all<{ id: string; name: string; email: string; access_type: string }>();

  // Deduplicate
  const userMap = new Map<string, { id: string; name: string; email: string; access_type: string }>();
  for (const u of [...(elevatedUsers || []), ...(teamMembers || []), ...(taskAssignees || [])]) {
    if (!userMap.has(u.id)) {
      userMap.set(u.id, u);
    }
  }

  return Array.from(userMap.values()).sort((a, b) => a.name.localeCompare(b.name));
}

// ─── Chat Attachments ─────────────────────────────────────────────────────────

/**
 * List chat attachments for a project (separate view from project documents).
 */
export async function listChatAttachments(
  db: D1Database,
  companyId: string,
  projectId: string,
  options: { page?: number; per_page?: number } = {}
): Promise<{ attachments: ChatAttachment[]; total: number; page: number; per_page: number }> {
  const page = options.page || 1;
  const perPage = Math.min(options.per_page || 20, 50);
  const offset = (page - 1) * perPage;

  const countResult = await db.prepare(
    `SELECT COUNT(*) as cnt FROM documents
     WHERE company_id = ? AND project_id = ? AND category = 'chat_attachment'`
  ).bind(companyId, projectId).first<{ cnt: number }>();

  const { results } = await db.prepare(
    `SELECT d.id, d.file_name, d.original_name, d.mime_type, d.file_size, d.created_at,
            d.message_id, u.name as uploaded_by_name
     FROM documents d
     JOIN users u ON u.id = d.uploaded_by
     WHERE d.company_id = ? AND d.project_id = ? AND d.category = 'chat_attachment'
     ORDER BY d.created_at DESC
     LIMIT ? OFFSET ?`
  ).bind(companyId, projectId, perPage, offset).all<any>();

  return {
    attachments: results || [],
    total: countResult?.cnt || 0,
    page,
    per_page: perPage,
  };
}

/**
 * Update message has_attachments flag after uploading an attachment.
 */
export async function markMessageHasAttachments(
  db: D1Database,
  companyId: string,
  messageId: string
): Promise<void> {
  await db.prepare(
    `UPDATE project_chat_messages SET has_attachments = 1, updated_at = ?
     WHERE id = ? AND company_id = ?`
  ).bind(new Date().toISOString().replace('T', ' ').slice(0, 19), messageId, companyId).run();
}

/**
 * Check if user can view a specific task (for task references in chat).
 * Task visibility rules are kept separate from chat access.
 */
export async function canViewTask(
  db: D1Database,
  user: Pick<User, 'id' | 'company_id' | 'role' | 'access_type'>,
  taskId: string
): Promise<boolean> {
  if (!user.company_id) return false;

  // Elevated roles can see all tasks
  const accessType = resolveAccessType(user);
  if (['admin', 'management', 'business_development', 'product_development'].includes(accessType)) {
    return true;
  }

  // Check if user is the task assignee
  const task = await db.prepare(
    `SELECT assigned_user_id, project_id FROM project_tasks WHERE id = ? AND company_id = ?`
  ).bind(taskId, user.company_id).first<{ assigned_user_id: string; project_id: string }>();

  if (!task) return false;
  if (task.assigned_user_id === user.id) return true;

  // Check if user is a project team member (team members can see all project tasks)
  const teamMember = await db.prepare(
    `SELECT 1 FROM project_team_mappings
     WHERE project_id = ? AND company_id = ?
       AND (primary_owner_id = ? OR backup_owner_id = ?)
     LIMIT 1`
  ).bind(task.project_id, user.company_id, user.id, user.id).first();

  return !!teamMember;
}
