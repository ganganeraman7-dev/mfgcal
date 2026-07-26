globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { i as can } from "./rbac_D6b7ntBf.mjs";
import { n as logAudit, t as getClientIp } from "./audit_eI0ID59Q.mjs";
import { a as verifySignedToken, i as verifyRfqAttachmentAccess, n as generateSignedToken, t as SECURITY_HEADERS } from "./storage_DBy2Ypg1.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/rfqs/[id]/attachments/[attachmentId].ts
var _attachmentId__exports = /* @__PURE__ */ __exportAll({ GET: () => GET });
var GET = async ({ params, url, locals, request }) => {
	const { id: rfqId, attachmentId } = params;
	const db = env.DB;
	const storage = env.STORAGE;
	const user = locals.user;
	if (!user) return new Response("Unauthorized", {
		status: 401,
		headers: SECURITY_HEADERS
	});
	if (!can(user.role, "attachments", "download")) return new Response("Forbidden", {
		status: 403,
		headers: SECURITY_HEADERS
	});
	const token = url.searchParams.get("token");
	if (token) {
		const verified = await verifySignedToken(token);
		if (!verified || verified.attachmentId !== attachmentId || verified.userId !== user.id) return new Response("Invalid or expired download link", {
			status: 403,
			headers: SECURITY_HEADERS
		});
		const object = await storage.get(verified.storageKey);
		if (!object) return new Response("File not found", {
			status: 404,
			headers: SECURITY_HEADERS
		});
		const att = await db.prepare("SELECT file_name, file_size, file_type FROM rfq_attachments WHERE id = ? AND rfq_id = ?").bind(attachmentId, rfqId).first();
		const isDownload = url.searchParams.has("download");
		const contentType = att?.file_type || "application/octet-stream";
		const disposition = isDownload ? `attachment; filename="${att?.file_name || "file"}"` : `inline; filename="${att?.file_name || "file"}"`;
		if (isDownload) await logAudit(db, {
			userId: user.id,
			userEmail: user.email,
			action: "file.downloaded",
			entityType: "file",
			entityId: attachmentId,
			newValue: {
				file_name: att?.file_name,
				rfq_id: rfqId
			},
			ipAddress: getClientIp(request)
		});
		return new Response(object.body, { headers: {
			...SECURITY_HEADERS,
			"content-type": contentType,
			"content-disposition": disposition,
			"content-length": String(att?.file_size || "")
		} });
	}
	const att = await verifyRfqAttachmentAccess(db, attachmentId, rfqId, user.id);
	if (!att) return new Response("Attachment not found", {
		status: 404,
		headers: SECURITY_HEADERS
	});
	const signedToken = await generateSignedToken({
		storageKey: att.storage_key,
		attachmentId,
		userId: user.id
	});
	const redirectUrl = new URL(url);
	redirectUrl.searchParams.set("token", signedToken);
	return Response.redirect(redirectUrl.toString(), 302);
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/rfqs/[id]/attachments/[attachmentId]@_@ts
var page = () => _attachmentId__exports;
//#endregion
export { page };
