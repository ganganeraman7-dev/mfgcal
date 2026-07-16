globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { f as resolveAccessType } from "./rbac_Q9gMpFWR.mjs";
import { t as getClientIp } from "./audit_eI0ID59Q.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/rfqs/[id]/documents/[docId].ts
var _docId__exports = /* @__PURE__ */ __exportAll({
	GET: () => GET,
	prerender: () => false
});
var MIME_TYPES = {
	pdf: "application/pdf",
	xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
	xls: "application/vnd.ms-excel",
	docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
	doc: "application/msword",
	step: "application/step",
	stp: "application/step",
	dxf: "application/dxf",
	dwg: "application/acad",
	zip: "application/zip",
	rar: "application/vnd.rar",
	"7z": "application/x-7z-compressed",
	png: "image/png",
	jpg: "image/jpeg",
	jpeg: "image/jpeg",
	gif: "image/gif",
	bmp: "image/bmp",
	tif: "image/tiff",
	tiff: "image/tiff",
	pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
	csv: "text/csv"
};
var GET = async ({ params, url, locals, request }) => {
	const db = env.DB;
	const storage = env.STORAGE;
	const user = locals.user;
	if (!user) return new Response("Unauthorized", { status: 401 });
	const rfqId = params.id;
	const docId = params.docId;
	if (!rfqId || !docId) return new Response("Missing parameters", { status: 400 });
	const companyId = user.company_id;
	if (!companyId) return new Response("No company context", { status: 403 });
	const userAccessType = resolveAccessType(user);
	const doc = await db.prepare(`SELECT d.*, dept.department_code, dept.department_name
     FROM documents d
     LEFT JOIN departments dept ON d.department_id = dept.id
     WHERE d.id = ? AND d.rfq_id = ? AND d.company_id = ?`).bind(docId, rfqId, companyId).first();
	if (!doc) return new Response("Document not found", { status: 404 });
	let isWorkflowParticipant = [
		"admin",
		"management",
		"business_development",
		"product_development",
		"customer_pricing"
	].includes(userAccessType);
	if (!isWorkflowParticipant) {
		const DEPT_REVIEWER_ROLES = [
			"manufacturing_engineering",
			"tool_engineering",
			"material",
			"sourcing"
		];
		try {
			isWorkflowParticipant = ((await db.prepare(`SELECT COUNT(*) as cnt FROM workflow_template_steps wts
         JOIN workflow_templates wt ON wts.template_id = wt.id
         JOIN departments d ON wts.department_id = d.id
         WHERE wt.company_id = ? AND wt.is_active = 1
           AND LOWER(REPLACE(d.department_name, ' ', '_')) = ?`).bind(companyId, userAccessType).first())?.cnt || 0) > 0 || DEPT_REVIEWER_ROLES.includes(userAccessType);
		} catch {
			isWorkflowParticipant = DEPT_REVIEWER_ROLES.includes(userAccessType);
		}
	}
	if (!isWorkflowParticipant) return new Response("Forbidden: You do not have access to this document", { status: 403 });
	const storagePath = doc.storage_path;
	const object = await storage.get(storagePath);
	if (!object) return new Response("File not found in storage", { status: 404 });
	const ip = getClientIp(request);
	const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	await db.batch([db.prepare(`INSERT INTO document_downloads (id, company_id, document_id, version_number, downloaded_by, ip_address, downloaded_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`).bind(crypto.randomUUID(), companyId, docId, doc.current_version, user.id, ip, ts), db.prepare(`INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at)
       VALUES (?, ?, ?, 'downloaded', ?, ?, ?, ?)`).bind(crypto.randomUUID(), companyId, docId, JSON.stringify({
		version: doc.current_version,
		user_access_type: userAccessType
	}), user.id, ip, ts)]);
	const contentType = doc.mime_type || MIME_TYPES[doc.file_extension] || "application/octet-stream";
	const disposition = url.searchParams.get("download") === "1" ? `attachment; filename="${encodeFileName(doc.original_name)}"` : `inline; filename="${encodeFileName(doc.original_name)}"`;
	return new Response(object.body, { headers: {
		"Content-Type": contentType,
		"Content-Disposition": disposition,
		"Content-Length": String(doc.file_size),
		"Cache-Control": "private, no-cache",
		"X-Content-Type-Options": "nosniff"
	} });
};
/** Encode filename for Content-Disposition header (RFC 5987) */
function encodeFileName(name) {
	return name.replace(/["\\\n\r]/g, "_");
}
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/rfqs/[id]/documents/[docId]@_@ts
var page = () => _docId__exports;
//#endregion
export { page };
