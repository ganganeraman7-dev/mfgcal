globalThis.process ??= {}; globalThis.process.env ??= {};
import { d as can } from '../../../../../chunks/rbac_kD9lRziG.mjs';
import { l as logAudit, g as getClientIp } from '../../../../../chunks/audit_Da4RSEQ0.mjs';
import { S as SECURITY_HEADERS, v as verifySignedToken, a as verifyRfqAttachmentAccess, g as generateSignedToken } from '../../../../../chunks/storage_8ZTUV_zj.mjs';
export { renderers } from '../../../../../renderers.mjs';

const GET = async ({ params, url, locals, request }) => {
  const { id: rfqId, attachmentId } = params;
  const db = locals.runtime.env.DB;
  const storage = locals.runtime.env.STORAGE;
  const user = locals.user;
  if (!user) return new Response("Unauthorized", { status: 401, headers: SECURITY_HEADERS });
  if (!can(user.role, "attachments", "download")) return new Response("Forbidden", { status: 403, headers: SECURITY_HEADERS });
  const token = url.searchParams.get("token");
  if (token) {
    const verified = await verifySignedToken(token);
    if (!verified || verified.attachmentId !== attachmentId || verified.userId !== user.id) {
      return new Response("Invalid or expired download link", { status: 403, headers: SECURITY_HEADERS });
    }
    const object = await storage.get(verified.storageKey);
    if (!object) return new Response("File not found", { status: 404, headers: SECURITY_HEADERS });
    const att2 = await db.prepare(
      "SELECT file_name, file_size, file_type FROM rfq_attachments WHERE id = ? AND rfq_id = ?"
    ).bind(attachmentId, rfqId).first();
    const isDownload = url.searchParams.has("download");
    const contentType = att2?.file_type || "application/octet-stream";
    const disposition = isDownload ? `attachment; filename="${att2?.file_name || "file"}"` : `inline; filename="${att2?.file_name || "file"}"`;
    if (isDownload) {
      await logAudit(db, { userId: user.id, userEmail: user.email, action: "file.downloaded", entityType: "file", entityId: attachmentId, newValue: { file_name: att2?.file_name, rfq_id: rfqId }, ipAddress: getClientIp(request) });
    }
    return new Response(object.body, {
      headers: { ...SECURITY_HEADERS, "content-type": contentType, "content-disposition": disposition, "content-length": String(att2?.file_size || "") }
    });
  }
  const att = await verifyRfqAttachmentAccess(db, attachmentId, rfqId, user.id);
  if (!att) return new Response("Attachment not found", { status: 404, headers: SECURITY_HEADERS });
  const signedToken = await generateSignedToken({ storageKey: att.storage_key, attachmentId, userId: user.id });
  const redirectUrl = new URL(url);
  redirectUrl.searchParams.set("token", signedToken);
  return Response.redirect(redirectUrl.toString(), 302);
};

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  GET
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
