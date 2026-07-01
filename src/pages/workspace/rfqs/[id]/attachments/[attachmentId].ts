import { env } from 'cloudflare:workers';
import type { APIRoute } from 'astro';
import { can } from '../../../../../lib/rbac';
import { logAudit, getClientIp } from '../../../../../lib/audit';
import { generateSignedToken, verifySignedToken, verifyRfqAttachmentAccess, SECURITY_HEADERS } from '../../../../../lib/storage';

export const GET: APIRoute = async ({ params, url, locals, request }) => {
  const { id: rfqId, attachmentId } = params;
  const db = env.DB;
  const storage = env.STORAGE;
  const user = locals.user;

  if (!user) return new Response('Unauthorized', { status: 401, headers: SECURITY_HEADERS });
  if (!can(user.role, 'attachments', 'download')) return new Response('Forbidden', { status: 403, headers: SECURITY_HEADERS });

  // Signed token flow: if token param present, validate and serve
  const token = url.searchParams.get('token');
  if (token) {
    const verified = await verifySignedToken(token);
    if (!verified || verified.attachmentId !== attachmentId || verified.userId !== user.id) {
      return new Response('Invalid or expired download link', { status: 403, headers: SECURITY_HEADERS });
    }

    const object = await storage.get(verified.storageKey);
    if (!object) return new Response('File not found', { status: 404, headers: SECURITY_HEADERS });

    // Get file metadata for response headers
    const att = await db.prepare(
      "SELECT file_name, file_size, file_type FROM rfq_attachments WHERE id = ? AND rfq_id = ?"
    ).bind(attachmentId, rfqId).first<any>();

    const isDownload = url.searchParams.has('download');
    const contentType = att?.file_type || 'application/octet-stream';
    const disposition = isDownload
      ? `attachment; filename="${att?.file_name || 'file'}"`
      : `inline; filename="${att?.file_name || 'file'}"`;

    if (isDownload) {
      await logAudit(db, { userId: user.id, userEmail: user.email, action: 'file.downloaded', entityType: 'file', entityId: attachmentId!, newValue: { file_name: att?.file_name, rfq_id: rfqId }, ipAddress: getClientIp(request) });
    }

    return new Response(object.body as unknown as ReadableStream, {
      headers: { ...SECURITY_HEADERS, 'content-type': contentType, 'content-disposition': disposition, 'content-length': String(att?.file_size || '') },
    });
  }

  // No token: verify ownership + workspace, then issue signed URL redirect
  const att = await verifyRfqAttachmentAccess(db, attachmentId!, rfqId!, user.id);
  if (!att) return new Response('Attachment not found', { status: 404, headers: SECURITY_HEADERS });

  const signedToken = await generateSignedToken({ storageKey: att.storage_key, attachmentId: attachmentId!, userId: user.id });
  const redirectUrl = new URL(url);
  redirectUrl.searchParams.set('token', signedToken);
  // Preserve download flag
  return Response.redirect(redirectUrl.toString(), 302);
};
