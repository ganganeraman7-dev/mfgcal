globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as toAccessType, d as getTemplateSteps } from "./template-service_DxDPreWZ.mjs";
import { f as resolveAccessType } from "./rbac_DRrRTgag.mjs";
import { t as getClientIp } from "./audit_eI0ID59Q.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/rfqs/[id]/documents.ts
var documents_exports = /* @__PURE__ */ __exportAll({
	DELETE: () => DELETE,
	GET: () => GET,
	POST: () => POST,
	prerender: () => false
});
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
var CUSTOMER_CATEGORIES = [
	"customer_rfq",
	"rfq_revision",
	"2d_drawing",
	"3d_drawing",
	"step_file",
	"dxf_file",
	"customer_specification",
	"images",
	"other"
];
function isValidCustomerCategory(val) {
	return CUSTOMER_CATEGORIES.includes(val);
}
var DEPT_CODE_TO_NAME = {
	BD: "Business Development",
	PD: "Product Development",
	MFG_ENG: "Manufacturing Engineering",
	TOOL_ENG: "Tool Engineering",
	MATERIAL: "Material",
	SOURCING: "Sourcing",
	PRICING: "Customer Pricing",
	MGMT: "Management"
};
/**
* Map of known legacy source_type values to display names.
* Used as a fallback when department_id is NULL (documents uploaded before the fix).
*/
var SOURCE_TYPE_TO_NAME = {
	mfg_review: "Manufacturing Engineering",
	tool_eng_review: "Tool Engineering",
	material_review: "Material",
	sourcing_review: "Sourcing",
	management_review: "Management",
	department_handoff: "Product Development"
};
var GET = async ({ params, url, locals }) => {
	const db = env.DB;
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	const rfqId = params.id;
	if (!rfqId) return json({ error: "Missing RFQ ID" }, 400);
	const userAccessType = resolveAccessType(user);
	const companyId = user.company_id;
	if (!companyId) return json({ error: "No company context" }, 403);
	if (!await db.prepare("SELECT id FROM rfqs WHERE id = ? AND company_id = ?").bind(rfqId, companyId).first()) return json({ error: "RFQ not found" }, 404);
	const sourceTypeFilter = url.searchParams.get("source_type");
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
         WHERE wt.company_id = ? AND wt.is_active = 1
           AND LOWER(REPLACE(wts.department_name, ' ', '_')) = ?`).bind(companyId, userAccessType).first())?.cnt || 0) > 0 || DEPT_REVIEWER_ROLES.includes(userAccessType);
		} catch {
			isWorkflowParticipant = DEPT_REVIEWER_ROLES.includes(userAccessType);
		}
	}
	if (!isWorkflowParticipant) return json({ error: "Forbidden: You do not have access to RFQ documents" }, 403);
	let query;
	let bindings;
	if (sourceTypeFilter) {
		query = `SELECT d.*, u.name as uploader_name, dept.department_code, dept.department_name
             FROM documents d
             LEFT JOIN users u ON d.uploaded_by = u.id
             LEFT JOIN departments dept ON d.department_id = dept.id
             WHERE d.rfq_id = ? AND d.company_id = ? AND d.source_type = ?
             ORDER BY d.created_at DESC`;
		bindings = [
			rfqId,
			companyId,
			sourceTypeFilter
		];
	} else {
		query = `SELECT d.*, u.name as uploader_name, dept.department_code, dept.department_name
             FROM documents d
             LEFT JOIN users u ON d.uploaded_by = u.id
             LEFT JOIN departments dept ON d.department_id = dept.id
             WHERE d.rfq_id = ? AND d.company_id = ?
             ORDER BY d.created_at DESC`;
		bindings = [rfqId, companyId];
	}
	const { results } = await db.prepare(query).bind(...bindings).all();
	const docs = results || [];
	const customerDocs = [];
	const deptDocsMap = {};
	let templateSourceTypeMap = {};
	try {
		const steps = await getTemplateSteps(db, companyId);
		for (const step of steps) {
			const accessType = toAccessType(step.department_name);
			templateSourceTypeMap[accessType + "_review"] = step.department_name;
			templateSourceTypeMap[accessType] = step.department_name;
		}
	} catch {}
	for (const doc of docs) if (doc.source_type === "customer") customerDocs.push(doc);
	else {
		const deptName = doc.department_name || DEPT_CODE_TO_NAME[doc.department_code] || SOURCE_TYPE_TO_NAME[doc.source_type] || templateSourceTypeMap[doc.source_type] || humanizeSourceType(doc.source_type);
		if (!deptDocsMap[deptName]) deptDocsMap[deptName] = [];
		deptDocsMap[deptName].push(doc);
	}
	return json({
		customer_documents: customerDocs,
		department_documents: deptDocsMap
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
	if (!await db.prepare("SELECT id FROM rfqs WHERE id = ? AND company_id = ?").bind(rfqId, companyId).first()) return json({ error: "RFQ not found" }, 404);
	const formData = await request.formData();
	const file = formData.get("file");
	const category = formData.get("category") || "";
	const sourceType = formData.get("source_type") || "customer";
	const departmentId = formData.get("department_id");
	if (!file) return json({ error: "No file provided" }, 400);
	if (sourceType === "customer") {
		if (userAccessType !== "business_development" && userAccessType !== "admin") return json({ error: "Only Business Development or Admin can upload customer documents" }, 403);
		if (!isValidCustomerCategory(category)) return json({ error: `Invalid category. Allowed: ${CUSTOMER_CATEGORIES.join(", ")}` }, 400);
	}
	const ext = file.name.split(".").pop()?.toLowerCase() || "";
	if (!ALLOWED_EXTENSIONS.has(ext)) return json({ error: `File type .${ext} is not allowed. Allowed: ${[...ALLOWED_EXTENSIONS].join(", ")}` }, 400);
	const ip = getClientIp(request);
	const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	const docId = crypto.randomUUID();
	const versionId = crypto.randomUUID();
	const storagePath = `docs/${companyId}/${rfqId}/${docId}_v1.${ext}`;
	const arrayBuf = await file.arrayBuffer();
	const hashBuf = await crypto.subtle.digest("SHA-256", arrayBuf);
	const checksum = Array.from(new Uint8Array(hashBuf)).map((b) => b.toString(16).padStart(2, "0")).join("");
	await storage.put(storagePath, arrayBuf, { httpMetadata: { contentType: file.type } });
	await db.batch([
		db.prepare(`INSERT INTO documents (id, company_id, rfq_id, department_id, category, file_name, original_name, file_extension, mime_type, file_size, checksum, storage_path, current_version, source_type, uploaded_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`).bind(docId, companyId, rfqId, departmentId || null, category, file.name, file.name, ext, file.type, file.size, checksum, storagePath, sourceType, user.id, ts, ts),
		db.prepare(`INSERT INTO document_versions (id, document_id, company_id, version_number, file_size, checksum, storage_path, uploaded_by, upload_reason, linked_rfq_revision_id, created_at)
       VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?)`).bind(versionId, docId, companyId, file.size, checksum, storagePath, user.id, null, null, ts),
		db.prepare(`INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at)
       VALUES (?, ?, ?, 'uploaded', ?, ?, ?, ?)`).bind(crypto.randomUUID(), companyId, docId, JSON.stringify({
			category,
			source_type: sourceType,
			size: file.size,
			department_id: departmentId
		}), user.id, ip, ts)
	]);
	return json(await db.prepare(`SELECT d.*, u.name as uploader_name
     FROM documents d LEFT JOIN users u ON d.uploaded_by = u.id
     WHERE d.id = ?`).bind(docId).first(), 201);
};
var DELETE = async ({ params, request, locals }) => {
	const db = env.DB;
	const storage = env.STORAGE;
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	const rfqId = params.id;
	if (!rfqId) return json({ error: "Missing RFQ ID" }, 400);
	const companyId = user.company_id;
	if (!companyId) return json({ error: "No company context" }, 403);
	let body;
	try {
		body = await request.json();
	} catch {
		return json({ error: "Invalid JSON body" }, 400);
	}
	const docId = body.document_id;
	if (!docId) return json({ error: "Missing document_id in body" }, 400);
	const doc = await db.prepare("SELECT * FROM documents WHERE id = ? AND rfq_id = ? AND company_id = ?").bind(docId, rfqId, companyId).first();
	if (!doc) return json({ error: "Document not found" }, 404);
	resolveAccessType(user);
	let canDelete = false;
	if (doc.uploaded_by === user.id) canDelete = true;
	else if (doc.department_id) {
		const userDept = await db.prepare(`SELECT id FROM departments WHERE company_id = ? AND (department_name = ? OR department_code = ?)`).bind(companyId, user.department || "", user.department || "").first();
		if (userDept && userDept.id === doc.department_id) canDelete = true;
	}
	if (!canDelete) return json({ error: "Only the department that uploaded this document can delete it" }, 403);
	if (doc.is_locked) return json({ error: "Cannot delete a locked document" }, 403);
	const ip = getClientIp(request);
	const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	const { results: versions } = await db.prepare("SELECT storage_path FROM document_versions WHERE document_id = ?").bind(docId).all();
	for (const ver of versions || []) await storage.delete(ver.storage_path);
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
			rfq_id: rfqId,
			source_type: doc.source_type
		}), ip, ts).run();
	} catch {}
	return json({
		success: true,
		deleted_id: docId
	});
};
/**
* Convert a source_type string into a human-readable department name.
* e.g., "mold_engineer_review" → "Mold Engineer"
* Used as last-resort fallback when all other resolution methods fail.
*/
function humanizeSourceType(sourceType) {
	if (!sourceType) return "Unknown Department";
	return sourceType.replace(/_review$/, "").split("_").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}
function json(data, status = 200) {
	return new Response(JSON.stringify(data), {
		status,
		headers: { "Content-Type": "application/json" }
	});
}
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/rfqs/[id]/documents@_@ts
var page = () => documents_exports;
//#endregion
export { page };
