globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { f as resolveAccessType } from "./rbac_CQSs_r3b.mjs";
import { t as getClientIp } from "./audit_eI0ID59Q.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/rfqs/[id]/documents/department-handoff.ts
var department_handoff_exports = /* @__PURE__ */ __exportAll({
	DELETE: () => DELETE,
	GET: () => GET,
	POST: () => POST,
	PUT: () => PUT,
	prerender: () => false
});
/**
* Department Document Handoff API
* 
* PD uploads unlimited documents per department before submitting for parallel review.
* source_type = 'department_handoff' distinguishes these from customer-uploaded docs.
* 
* GET  - Returns documents grouped by department + validation summary
* POST - Upload a document for a specific department (with document_name + optional remarks)
* PUT  - Replace an existing document (re-upload)
* DELETE - Remove a document before submission
*/
var ALLOWED_EXTENSIONS = /* @__PURE__ */ new Set([
	"pdf",
	"xlsx",
	"xls",
	"docx",
	"doc",
	"step",
	"stp",
	"dxf",
	"dwg",
	"zip",
	"rar",
	"7z",
	"png",
	"jpg",
	"jpeg",
	"gif",
	"bmp",
	"tif",
	"tiff",
	"pptx",
	"csv"
]);
var MAX_FILE_SIZE = 50 * 1024 * 1024;
var GET = async ({ params, locals }) => {
	const db = env.DB;
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	const rfqId = params.id;
	if (!rfqId) return json({ error: "Missing RFQ ID" }, 400);
	const companyId = user.company_id;
	if (!companyId) return json({ error: "No company context" }, 403);
	const rfq = await db.prepare("SELECT id, status FROM rfqs WHERE id = ? AND company_id = ?").bind(rfqId, companyId).first();
	if (!rfq) return json({ error: "RFQ not found" }, 404);
	const { results: assignedDepts } = await db.prepare(`SELECT t.department_id, d.department_name, d.department_code, t.target_date
     FROM rfq_department_targets t
     JOIN departments d ON t.department_id = d.id
     WHERE t.rfq_id = ? AND t.company_id = ? AND d.department_code NOT IN ('PRICING', 'MGMT', 'BD', 'PD')
     ORDER BY d.sort_order`).bind(rfqId, companyId).all();
	const departments = assignedDepts || [];
	const { results: docs } = await db.prepare(`SELECT d.*, u.name as uploader_name
     FROM documents d
     LEFT JOIN users u ON d.uploaded_by = u.id
     WHERE d.rfq_id = ? AND d.company_id = ? AND d.source_type = 'department_handoff'
     ORDER BY d.department_id, d.created_at`).bind(rfqId, companyId).all();
	const allDocs = docs || [];
	const docsByDept = {};
	for (const doc of allDocs) {
		if (!docsByDept[doc.department_id]) docsByDept[doc.department_id] = [];
		docsByDept[doc.department_id].push(doc);
	}
	const departmentSummary = departments.map((dept) => ({
		department_id: dept.department_id,
		department_name: dept.department_name,
		department_code: dept.department_code,
		target_date: dept.target_date,
		documents: docsByDept[dept.department_id] || [],
		document_count: (docsByDept[dept.department_id] || []).length,
		is_satisfied: (docsByDept[dept.department_id] || []).length >= 1
	}));
	const allSatisfied = departmentSummary.every((d) => d.is_satisfied);
	const totalDocuments = allDocs.length;
	return json({
		departments: departmentSummary,
		validation: {
			all_satisfied: allSatisfied,
			total_documents: totalDocuments,
			departments_with_docs: departmentSummary.filter((d) => d.is_satisfied).length,
			departments_total: departmentSummary.length
		},
		rfq_status: rfq.status
	});
};
var POST = async ({ params, request, locals }) => {
	const db = env.DB;
	const storage = env.STORAGE;
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	const rfqId = params.id;
	if (!rfqId) return json({ error: "Missing RFQ ID" }, 400);
	const userAccessType = resolveAccessType(user);
	const companyId = user.company_id;
	if (!companyId) return json({ error: "No company context" }, 403);
	if (userAccessType !== "product_development" && userAccessType !== "admin") return json({ error: "Only Product Development or Admin can upload department handoff documents" }, 403);
	const rfq = await db.prepare("SELECT id, status FROM rfqs WHERE id = ? AND company_id = ?").bind(rfqId, companyId).first();
	if (!rfq) return json({ error: "RFQ not found" }, 404);
	if (![
		"new",
		"reviewing",
		"rfq_preparation",
		"parallel_review"
	].includes(rfq.status)) return json({ error: `Cannot upload handoff documents in current status: ${rfq.status}` }, 400);
	const formData = await request.formData();
	const file = formData.get("file");
	const departmentId = formData.get("department_id");
	const documentName = formData.get("document_name");
	const remarks = formData.get("remarks");
	if (!file) return json({ error: "No file provided" }, 400);
	if (!departmentId) return json({ error: "department_id is required" }, 400);
	if (!documentName || !documentName.trim()) return json({ error: "document_name is required" }, 400);
	if (file.size > MAX_FILE_SIZE) return json({ error: `File too large. Maximum size is 50 MB.` }, 400);
	const ext = file.name.split(".").pop()?.toLowerCase() || "";
	if (!ALLOWED_EXTENSIONS.has(ext)) return json({ error: `File type .${ext} is not allowed. Allowed: ${[...ALLOWED_EXTENSIONS].join(", ")}` }, 400);
	if (!await db.prepare("SELECT department_id FROM rfq_department_targets WHERE rfq_id = ? AND company_id = ? AND department_id = ?").bind(rfqId, companyId, departmentId).first()) return json({ error: "Department is not assigned to this RFQ" }, 400);
	const ip = getClientIp(request);
	const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	const docId = crypto.randomUUID();
	const versionId = crypto.randomUUID();
	const storagePath = `docs/${companyId}/${rfqId}/handoff/${departmentId}/${docId}_v1.${ext}`;
	const arrayBuf = await file.arrayBuffer();
	const hashBuf = await crypto.subtle.digest("SHA-256", arrayBuf);
	const checksum = Array.from(new Uint8Array(hashBuf)).map((b) => b.toString(16).padStart(2, "0")).join("");
	await storage.put(storagePath, arrayBuf, { httpMetadata: { contentType: file.type } });
	await db.batch([
		db.prepare(`INSERT INTO documents (id, company_id, rfq_id, department_id, category, file_name, original_name, file_extension, mime_type, file_size, checksum, storage_path, current_version, source_type, document_name, remarks, uploaded_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'department_handoff', ?, ?, ?, ?, ?, ?, ?, 1, 'department_handoff', ?, ?, ?, ?, ?)`).bind(docId, companyId, rfqId, departmentId, file.name, file.name, ext, file.type, file.size, checksum, storagePath, documentName.trim(), remarks?.trim() || null, user.id, ts, ts),
		db.prepare(`INSERT INTO document_versions (id, document_id, company_id, version_number, file_size, checksum, storage_path, uploaded_by, upload_reason, linked_rfq_revision_id, created_at)
       VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?)`).bind(versionId, docId, companyId, file.size, checksum, storagePath, user.id, `Department handoff: ${documentName.trim()}`, null, ts),
		db.prepare(`INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at)
       VALUES (?, ?, ?, 'uploaded', ?, ?, ?, ?)`).bind(crypto.randomUUID(), companyId, docId, JSON.stringify({
			source_type: "department_handoff",
			department_id: departmentId,
			document_name: documentName.trim(),
			size: file.size
		}), user.id, ip, ts)
	]);
	return json(await db.prepare(`SELECT d.*, u.name as uploader_name
     FROM documents d LEFT JOIN users u ON d.uploaded_by = u.id
     WHERE d.id = ?`).bind(docId).first(), 201);
};
var PUT = async ({ params, request, locals }) => {
	const db = env.DB;
	const storage = env.STORAGE;
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	const rfqId = params.id;
	if (!rfqId) return json({ error: "Missing RFQ ID" }, 400);
	const userAccessType = resolveAccessType(user);
	const companyId = user.company_id;
	if (!companyId) return json({ error: "No company context" }, 403);
	if (userAccessType !== "product_development" && userAccessType !== "admin") return json({ error: "Only Product Development or Admin can replace department handoff documents" }, 403);
	const formData = await request.formData();
	const file = formData.get("file");
	const documentId = formData.get("document_id");
	const documentName = formData.get("document_name");
	const remarks = formData.get("remarks");
	if (!documentId) return json({ error: "document_id is required" }, 400);
	const doc = await db.prepare(`SELECT * FROM documents WHERE id = ? AND rfq_id = ? AND company_id = ? AND source_type = 'department_handoff'`).bind(documentId, rfqId, companyId).first();
	if (!doc) return json({ error: "Document not found" }, 404);
	if (doc.is_locked) return json({ error: "Cannot replace a locked document" }, 403);
	const ip = getClientIp(request);
	const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	if (file) {
		if (file.size > MAX_FILE_SIZE) return json({ error: "File too large. Maximum size is 50 MB." }, 400);
		const ext = file.name.split(".").pop()?.toLowerCase() || "";
		if (!ALLOWED_EXTENSIONS.has(ext)) return json({ error: `File type .${ext} is not allowed.` }, 400);
		const nextVersion = doc.current_version + 1;
		const versionId = crypto.randomUUID();
		const storagePath = `docs/${companyId}/${rfqId}/handoff/${doc.department_id}/${documentId}_v${nextVersion}.${ext}`;
		const arrayBuf = await file.arrayBuffer();
		const hashBuf = await crypto.subtle.digest("SHA-256", arrayBuf);
		const checksum = Array.from(new Uint8Array(hashBuf)).map((b) => b.toString(16).padStart(2, "0")).join("");
		await storage.put(storagePath, arrayBuf, { httpMetadata: { contentType: file.type } });
		await db.batch([
			db.prepare(`UPDATE documents SET current_version = ?, file_name = ?, original_name = ?, file_extension = ?, mime_type = ?, file_size = ?, checksum = ?, storage_path = ?, document_name = ?, remarks = ?, updated_at = ? WHERE id = ?`).bind(nextVersion, file.name, file.name, ext, file.type, file.size, checksum, storagePath, documentName?.trim() || doc.document_name, remarks !== null ? remarks.trim() || null : doc.remarks, ts, documentId),
			db.prepare(`INSERT INTO document_versions (id, document_id, company_id, version_number, file_size, checksum, storage_path, uploaded_by, upload_reason, linked_rfq_revision_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(versionId, documentId, companyId, nextVersion, file.size, checksum, storagePath, user.id, "Document replaced", null, ts),
			db.prepare(`INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at)
         VALUES (?, ?, ?, 'replaced', ?, ?, ?, ?)`).bind(crypto.randomUUID(), companyId, documentId, JSON.stringify({
				version: nextVersion,
				document_name: documentName?.trim() || doc.document_name
			}), user.id, ip, ts)
		]);
	} else {
		const updates = [];
		const bindings = [];
		if (documentName !== null && documentName.trim()) {
			updates.push("document_name = ?");
			bindings.push(documentName.trim());
		}
		if (remarks !== null) {
			updates.push("remarks = ?");
			bindings.push(remarks.trim() || null);
		}
		if (updates.length > 0) {
			updates.push("updated_at = ?");
			bindings.push(ts);
			bindings.push(documentId);
			await db.prepare(`UPDATE documents SET ${updates.join(", ")} WHERE id = ?`).bind(...bindings).run();
		}
	}
	return json(await db.prepare(`SELECT d.*, u.name as uploader_name
     FROM documents d LEFT JOIN users u ON d.uploaded_by = u.id
     WHERE d.id = ?`).bind(documentId).first());
};
var DELETE = async ({ params, request, locals }) => {
	const db = env.DB;
	const storage = env.STORAGE;
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	const rfqId = params.id;
	if (!rfqId) return json({ error: "Missing RFQ ID" }, 400);
	const userAccessType = resolveAccessType(user);
	const companyId = user.company_id;
	if (!companyId) return json({ error: "No company context" }, 403);
	if (userAccessType !== "product_development" && userAccessType !== "admin") return json({ error: "Only Product Development or Admin can delete department handoff documents" }, 403);
	let body;
	try {
		body = await request.json();
	} catch {
		return json({ error: "Invalid JSON body" }, 400);
	}
	const docId = body.document_id;
	if (!docId) return json({ error: "Missing document_id in body" }, 400);
	const doc = await db.prepare(`SELECT * FROM documents WHERE id = ? AND rfq_id = ? AND company_id = ? AND source_type = 'department_handoff'`).bind(docId, rfqId, companyId).first();
	if (!doc) return json({ error: "Document not found" }, 404);
	if (doc.is_locked) return json({ error: "Cannot delete a locked document (RFQ already submitted for review)" }, 403);
	const ip = getClientIp(request);
	const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	const { results: versions } = await db.prepare("SELECT storage_path FROM document_versions WHERE document_id = ?").bind(docId).all();
	for (const ver of versions || []) try {
		await storage.delete(ver.storage_path);
	} catch {}
	await db.batch([
		db.prepare("DELETE FROM document_versions WHERE document_id = ?").bind(docId),
		db.prepare("DELETE FROM document_activity_logs WHERE document_id = ?").bind(docId),
		db.prepare("DELETE FROM document_downloads WHERE document_id = ?").bind(docId),
		db.prepare("DELETE FROM documents WHERE id = ?").bind(docId)
	]);
	try {
		await db.prepare(`INSERT INTO audit_logs (id, user_id, user_email, action, entity_type, entity_id, new_value, ip_address, created_at)
       VALUES (?, ?, ?, 'document.deleted', 'document', ?, ?, ?, ?)`).bind(crypto.randomUUID(), user.id, user.email, docId, JSON.stringify({
			file_name: doc.original_name,
			document_name: doc.document_name,
			rfq_id: rfqId,
			department_id: doc.department_id,
			source_type: "department_handoff"
		}), ip, ts).run();
	} catch {}
	return json({
		success: true,
		deleted_id: docId
	});
};
function json(data, status = 200) {
	return new Response(JSON.stringify(data), {
		status,
		headers: { "Content-Type": "application/json" }
	});
}
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/rfqs/[id]/documents/department-handoff@_@ts
var page = () => department_handoff_exports;
//#endregion
export { page };
