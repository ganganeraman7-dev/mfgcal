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
import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import {
  searchDocuments,
  getVersionHistory,
  getProjectDocumentCount,
  getActivityDocumentCounts,
  getDocumentDetail,
  uploadDocument,
  downloadDocument,
  deleteDocument,
  logPreview,
  isPreviewable,
  canDownload,
} from '../../../lib/documents/service';
import type { FileCategory } from '../../../lib/documents/service';
import {
  addComment,
  editComment,
  deleteComment,
  listComments,
  getProjectCommentCount,
} from '../../../lib/project-instance/comments-service';
import { authorizeActivityExecution } from '../../../lib/project-instance/activity-authorization';
import { handleApiError, htmlErrorResponse } from '../../../lib/documents/api-errors';

const json = (data: any, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

// ─── GET: List documents, counts, versions, comments ──────────────────────────

export const GET: APIRoute = async ({ locals, url, request }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);

  const can = locals.can;
  if (!can('projects', 'view')) {
    return json({ error: 'Forbidden. Insufficient permissions.' }, 403);
  }

  const db = env.DB;
  const storage = env.STORAGE;
  const companyId = user.company_id;

  try {
    // Handle file download (returns binary stream, not JSON)
    const action = url.searchParams.get('action');
    if (action === 'download') {
      const documentId = url.searchParams.get('document_id') || url.searchParams.get('id');
      if (!documentId) return htmlErrorResponse('No document was specified.', 400);
      try {
        const ip = request.headers.get('cf-connecting-ip') || 'unknown';
        const { resolveAccessType } = await import('../../../lib/rbac');
        const userRole = resolveAccessType(user);
        const versionParam = url.searchParams.get('version');
        const version = versionParam ? parseInt(versionParam) : undefined;
        const result = await downloadDocument(db, storage, documentId, user.id, userRole, companyId, ip, version);
        if ('error' in result) return htmlErrorResponse(result.error, 403);
        return new Response(result.stream as any, {
          status: 200,
          headers: {
            'Content-Type': result.mimeType || 'application/octet-stream',
            'Content-Disposition': `attachment; filename="${encodeURIComponent(result.fileName)}"`,
          },
        });
      } catch (e: any) {
        console.error('[project-documents.download]', e?.message, e?.stack);
        return htmlErrorResponse('This document could not be downloaded right now. Please try again later.', 500);
      }
    }

    const projectId = url.searchParams.get('project_id');
    const activityId = url.searchParams.get('activity_id');
    const documentId = url.searchParams.get('document_id');

    // Document version history
    if (documentId && url.searchParams.get('versions') === 'true') {
      const versions = await getVersionHistory(db, documentId, companyId);
      return json({ success: true, data: versions });
    }

    // Document detail
    if (documentId && url.searchParams.get('detail') === 'true') {
      const doc = await getDocumentDetail(db, documentId, companyId);
      if (!doc) return json({ success: false, error: 'Document not found.' }, 404);
      return json({ success: true, data: { ...doc, is_previewable: isPreviewable(doc.mime_type), can_download: canDownload(user.access_type) } });
    }

    // Comments
    if (url.searchParams.get('comments') === 'true') {
      if (!projectId && !activityId) return json({ error: 'project_id or activity_id required' }, 400);
      const pId = projectId || url.searchParams.get('comment_project_id') || '';
      const result = await listComments(db, companyId, {
        project_id: pId,
        activity_id: activityId || undefined,
        include_replies: url.searchParams.get('include_replies') === 'true',
        page: parseInt(url.searchParams.get('page') || '1'),
        limit: parseInt(url.searchParams.get('limit') || '20'),
      });
      return json(result);
    }

    // Comment count
    if (projectId && url.searchParams.get('comment_count') === 'true') {
      const count = await getProjectCommentCount(db, companyId, projectId);
      return json({ success: true, data: { count } });
    }

    if (!projectId) return json({ error: 'project_id required' }, 400);

    // Document count (project-level only)
    if (url.searchParams.get('count') === 'true') {
      const count = await getProjectDocumentCount(db, companyId, projectId);
      return json({ success: true, data: { count } });
    }

    // Activity document counts (batch)
    if (url.searchParams.get('activity_counts') === 'true') {
      const ids = url.searchParams.get('activity_ids');
      if (!ids) return json({ error: 'activity_ids required' }, 400);
      const activityIds = ids.split(',').filter(Boolean);
      const counts = await getActivityDocumentCounts(db, companyId, activityIds);
      return json({ success: true, data: counts });
    }

    // List documents (project or activity level)
    const result = await searchDocuments(db, {
      company_id: companyId,
      project_id: activityId ? undefined : projectId,
      activity_id: activityId || undefined,
      search: url.searchParams.get('search') || undefined,
      category: url.searchParams.get('category') || undefined,
      page: parseInt(url.searchParams.get('page') || '1'),
      limit: parseInt(url.searchParams.get('limit') || '20'),
    });

    return json({ success: true, data: result });
  } catch (e: any) {
    return handleApiError('project-documents.get', e, 'Unable to load documents. Please try again.');
  }
};

// ─── POST: Upload, delete, preview, comments ──────────────────────────────────

export const POST: APIRoute = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);

  const can = locals.can;
  const db = env.DB;
  const storage = env.STORAGE;
  const companyId = user.company_id;
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';

  try {
    const contentType = request.headers.get('content-type') || '';

    // Handle multipart upload
    if (contentType.includes('multipart/form-data')) {
      const form = await request.formData();
      const file = form.get('file') as File;
      if (!file) return json({ error: 'File required' }, 400);

      const projectId = form.get('project_id') as string;
      const activityId = form.get('activity_id') as string;
      if (!projectId) return json({ error: 'project_id required' }, 400);

      // Authorization: activity-level for activity uploads, project-level for project uploads
      if (activityId) {
        // Activity-specific upload — authorize via activity assignment
        const authResult = await authorizeActivityExecution(db, user, activityId);
        if (authResult === null) return json({ error: 'Activity not found' }, 404);
        if (!authResult.authorized) {
          // For approval_attachment category, also allow the designated approver
          const category = (form.get('category') as string) || '';
          if (category === 'approval_attachment') {
            const { canUserApprove } = await import('../../../lib/project-instance/activity-approval-service');
            const isApprover = await canUserApprove(db, companyId, activityId, user.id);
            if (!isApprover) {
              return json({ error: authResult.reason }, 403);
            }
          } else {
            return json({ error: authResult.reason }, 403);
          }
        }
      } else {
        // Project-level upload — requires project edit permission
        if (!can('projects', 'edit')) {
          return json({ error: 'Forbidden. Upload requires edit permission.' }, 403);
        }
      }

      const result = await uploadDocument(db, storage, file, {
        project_id: projectId,
        activity_id: activityId || undefined,
        category: (form.get('category') as FileCategory) || 'other',
        upload_reason: (form.get('reason') as string) || undefined,
      }, user.id, companyId, ip);

      return json({ success: true, data: result }, 201);
    }

    // Handle JSON actions
    const body = await request.json() as any;
    const action = body.action;

    switch (action) {
      case 'delete': {
        if (!body.document_id) return json({ error: 'document_id required' }, 400);

        // Check if this is an activity-level document where the user is the assignee
        const docToDelete = await db.prepare(
          `SELECT activity_id, uploaded_by FROM documents WHERE id = ? AND company_id = ?`
        ).bind(body.document_id, companyId).first<{ activity_id: string | null; uploaded_by: string | null }>();

        if (!docToDelete) return json({ error: 'Document not found' }, 404);

        let effectiveRole = user.access_type;

        if (docToDelete.activity_id) {
          // Activity-level document: allow if user is assignee or uploaded it
          const authResult = await authorizeActivityExecution(db, user, docToDelete.activity_id);
          const isUploader = docToDelete.uploaded_by === user.id;
          if ((authResult && authResult.authorized) || isUploader) {
            // Grant elevated role for deletion — user owns this activity/document
            effectiveRole = 'admin';
          }
        }

        // Fallback: standard permission check for non-activity docs
        if (effectiveRole !== 'admin' && !can('projects', 'delete')) {
          return json({ error: 'Forbidden. Delete requires delete permission.' }, 403);
        }

        const result = await deleteDocument(db, storage, body.document_id, user.id, effectiveRole, companyId, ip);
        return json({ success: result.success, error: result.error }, result.success ? 200 : 403);
      }

      case 'preview': {
        if (!body.document_id) return json({ error: 'document_id required' }, 400);
        await logPreview(db, body.document_id, user.id, companyId, ip);
        return json({ success: true });
      }

      case 'download': {
        if (!body.document_id) return json({ error: 'document_id required' }, 400);
        const result = await downloadDocument(db, storage, body.document_id, user.id, user.access_type, companyId, ip, body.version);
        if ('error' in result) return json({ success: false, error: result.error }, 403);
        // For JSON endpoint, return download URL (client should use direct download)
        return json({ success: true, data: { message: 'Use GET /api/documents?action=download&id=<id> for file stream' } });
      }

      case 'add_comment': {
        if (!can('projects', 'view')) {
          return json({ error: 'Forbidden.' }, 403);
        }
        if (!body.project_id || !body.content) {
          return json({ error: 'project_id and content required' }, 400);
        }
        const result = await addComment(db, companyId, user.id, {
          project_id: body.project_id,
          activity_id: body.activity_id || undefined,
          parent_comment_id: body.parent_comment_id || undefined,
          content: body.content,
          content_format: body.content_format || 'plain',
        }, ip);
        return json(result, result.success ? 201 : 400);
      }

      case 'edit_comment': {
        if (!body.comment_id || !body.content) {
          return json({ error: 'comment_id and content required' }, 400);
        }
        const result = await editComment(db, companyId, user.id, body.comment_id, {
          content: body.content,
          content_format: body.content_format || undefined,
        }, ip);
        return json(result, result.success ? 200 : 400);
      }

      case 'delete_comment': {
        if (!body.comment_id) return json({ error: 'comment_id required' }, 400);
        const result = await deleteComment(db, companyId, user.id, user.access_type, body.comment_id, ip);
        return json(result, result.success ? 200 : 400);
      }

      default:
        return json({ error: `Unknown action: ${action}` }, 400);
    }
  } catch (e: any) {
    return handleApiError('project-documents.post', e, 'The operation could not be completed. Please try again.');
  }
};
