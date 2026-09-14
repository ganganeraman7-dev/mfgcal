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
import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import {
  canAccessProjectChat,
  sendMessage,
  listMessages,
  deleteMessage,
  markAsRead,
  getUnreadCounts,
  getUnreadCount,
  getMentionableUsers,
  listChatAttachments,
  markMessageHasAttachments,
  canViewTask,
} from '../../../lib/project-chat/service';
import { resolveAccessType } from '../../../lib/rbac';
import { logAudit, getClientIp } from '../../../lib/audit';
import type { AuditAction } from '../../../lib/audit';

const json = (data: any, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

// ─── GET ──────────────────────────────────────────────────────────────────────

export const GET: APIRoute = async ({ locals, url, request }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);

  const db = env.DB;
  const companyId = user.company_id;

  try {
    // Unread counts for all accessible projects
    if (url.searchParams.get('unread_all') === 'true') {
      const counts = await getUnreadCounts(db, companyId, user.id);
      return json({ success: true, data: counts });
    }

    const projectId = url.searchParams.get('project_id');
    if (!projectId) {
      return json({ success: false, error: 'Missing required parameter: project_id' }, 400);
    }

    // Authorization check
    const authResult = await canAccessProjectChat(db, user, projectId);
    if (!authResult.authorized) {
      return json({ success: false, error: authResult.reason }, 403);
    }

    // Unread count for specific project
    if (url.searchParams.get('unread') === 'true') {
      const count = await getUnreadCount(db, companyId, user.id, projectId);
      return json({ success: true, data: { unread_count: count } });
    }

    // Mentionable users
    if (url.searchParams.get('mentionable') === 'true') {
      const users = await getMentionableUsers(db, companyId, projectId);
      return json({ success: true, data: users });
    }

    // Chat attachments
    if (url.searchParams.get('attachments') === 'true') {
      const page = parseInt(url.searchParams.get('page') || '1');
      const perPage = parseInt(url.searchParams.get('per_page') || '20');
      const result = await listChatAttachments(db, companyId, projectId, { page, per_page: perPage });
      return json({ success: true, data: result });
    }

    // Task visibility check
    const taskId = url.searchParams.get('can_view_task');
    if (taskId) {
      const canView = await canViewTask(db, user, taskId);
      return json({ success: true, data: { can_view: canView } });
    }

    // List messages (default)
    const page = parseInt(url.searchParams.get('page') || '1');
    const perPage = parseInt(url.searchParams.get('per_page') || '50');
    const beforeId = url.searchParams.get('before_id') || undefined;
    const afterId = url.searchParams.get('after_id') || undefined;

    const result = await listMessages(db, companyId, projectId, { page, per_page: perPage, before_id: beforeId, after_id: afterId });
    return json({ success: true, data: result });
  } catch (e: any) {
    console.error('Project chat GET error:', e);
    return json({ success: false, error: 'Internal server error' }, 500);
  }
};

// ─── POST ─────────────────────────────────────────────────────────────────────

export const POST: APIRoute = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);

  const db = env.DB;
  const storage = env.STORAGE;
  const companyId = user.company_id;
  const ip = getClientIp(request);

  try {
    const contentType = request.headers.get('content-type') || '';

    // Handle multipart upload (chat attachment)
    if (contentType.includes('multipart/form-data')) {
      const form = await request.formData();
      const file = form.get('file') as File;
      if (!file) return json({ error: 'File required' }, 400);

      const projectId = form.get('project_id') as string;
      const messageId = form.get('message_id') as string;
      if (!projectId) return json({ error: 'project_id required' }, 400);

      // Authorization
      const authResult = await canAccessProjectChat(db, user, projectId);
      if (!authResult.authorized) {
        return json({ success: false, error: authResult.reason }, 403);
      }

      // Validate file size (10MB max for chat attachments)
      if (file.size > 10 * 1024 * 1024) {
        return json({ success: false, error: 'File too large. Maximum 10MB for chat attachments.' }, 400);
      }

      // Upload using existing document service
      const { uploadDocument } = await import('../../../lib/documents/service');
      const result = await uploadDocument(db, storage, file, {
        project_id: projectId,
        category: 'chat_attachment' as any,
      }, user.id, companyId, ip);

      // Link to message if provided
      if (messageId) {
        // Verify message belongs to this project and company
        const msg = await db.prepare(
          `SELECT id FROM project_chat_messages WHERE id = ? AND company_id = ? AND project_id = ?`
        ).bind(messageId, companyId, projectId).first();

        if (msg) {
          await db.prepare(
            `UPDATE documents SET message_id = ? WHERE id = ? AND company_id = ?`
          ).bind(messageId, result.document_id, companyId).run();

          await markMessageHasAttachments(db, companyId, messageId);
        }
      }

      // Audit
      await logAudit(db, {
        userId: user.id,
        userEmail: user.email,
        action: 'file.uploaded' as AuditAction,
        entityType: 'chat_attachment',
        entityId: result.document_id,
        newValue: { project_id: projectId, message_id: messageId, file_name: file.name, file_size: file.size },
        ipAddress: ip,
      });

      return json({ success: true, data: { document_id: result.document_id, version: result.version } }, 201);
    }

    // Handle JSON actions
    const body = await request.json() as any;
    const action = body.action;

    switch (action) {
      case 'send_message': {
        const { project_id, message_text, related_task_id, mentioned_user_ids } = body;
        if (!project_id) return json({ success: false, error: 'project_id required' }, 400);

        // Authorization
        const authResult = await canAccessProjectChat(db, user, project_id);
        if (!authResult.authorized) {
          return json({ success: false, error: authResult.reason }, 403);
        }

        const result = await sendMessage(db, companyId, project_id, user.id, {
          message_text,
          related_task_id: related_task_id || null,
          mentioned_user_ids: mentioned_user_ids || [],
        });

        if (!result.success) {
          return json({ success: false, error: result.error }, 400);
        }

        // Create notifications for mentions
        if (mentioned_user_ids && mentioned_user_ids.length > 0) {
          await createMentionNotifications(db, companyId, project_id, user, result.message_id!, mentioned_user_ids, message_text);
        }

        // Audit
        await logAudit(db, {
          userId: user.id,
          userEmail: user.email,
          action: 'file.uploaded' as AuditAction, // Reusing closest existing action
          entityType: 'chat_message',
          entityId: result.message_id,
          newValue: { project_id, message_text: message_text?.slice(0, 100) },
          ipAddress: ip,
        });

        return json({ success: true, data: { message_id: result.message_id } }, 201);
      }

      case 'mark_read': {
        const { project_id, message_id } = body;
        if (!project_id) return json({ success: false, error: 'project_id required' }, 400);

        // Authorization
        const authResult = await canAccessProjectChat(db, user, project_id);
        if (!authResult.authorized) {
          return json({ success: false, error: authResult.reason }, 403);
        }

        await markAsRead(db, companyId, project_id, user.id, message_id || undefined);
        return json({ success: true });
      }

      case 'delete_message': {
        const { message_id } = body;
        if (!message_id) return json({ success: false, error: 'message_id required' }, 400);

        // Get message to verify project access
        const msg = await db.prepare(
          `SELECT project_id FROM project_chat_messages WHERE id = ? AND company_id = ?`
        ).bind(message_id, companyId).first<{ project_id: string }>();

        if (!msg) return json({ success: false, error: 'Message not found' }, 404);

        // Authorization
        const authResult = await canAccessProjectChat(db, user, msg.project_id);
        if (!authResult.authorized) {
          return json({ success: false, error: authResult.reason }, 403);
        }

        const accessType = resolveAccessType(user);
        const result = await deleteMessage(db, companyId, message_id, user.id, accessType);

        if (!result.success) {
          return json({ success: false, error: result.error }, 403);
        }

        // Audit
        await logAudit(db, {
          userId: user.id,
          userEmail: user.email,
          action: 'rfq.deleted' as AuditAction, // Reusing closest existing action
          entityType: 'chat_message',
          entityId: message_id,
          ipAddress: ip,
        });

        return json({ success: true });
      }

      default:
        return json({ success: false, error: `Unknown action: ${action}` }, 400);
    }
  } catch (e: any) {
    console.error('Project chat POST error:', e);
    return json({ success: false, error: 'Internal server error' }, 500);
  }
};

// ─── Notification Helper ──────────────────────────────────────────────────────

async function createMentionNotifications(
  db: D1Database,
  companyId: string,
  projectId: string,
  sender: { id: string; name: string },
  messageId: string,
  mentionedUserIds: string[],
  messageText: string
): Promise<void> {
  // Get project name for notification
  const project = await db.prepare(
    `SELECT project_name FROM projects WHERE id = ? AND company_id = ?`
  ).bind(projectId, companyId).first<{ project_name: string }>();

  const projectName = project?.project_name || 'Unknown Project';
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const preview = messageText.length > 80 ? messageText.slice(0, 80) + '...' : messageText;

  const stmts = mentionedUserIds
    .filter(uid => uid !== sender.id) // Don't notify sender about their own mention
    .map(userId =>
      db.prepare(
        `INSERT INTO notifications (id, company_id, user_id, type, title, message, link, is_read, created_at)
         VALUES (?, ?, ?, 'chat_mention', ?, ?, ?, 0, ?)`
      ).bind(
        crypto.randomUUID(),
        companyId,
        userId,
        `${sender.name} mentioned you in ${projectName}`,
        preview,
        `/workspace/projects/${projectId}/?tab=chat`,
        ts
      )
    );

  if (stmts.length > 0) {
    await db.batch(stmts);
  }
}
