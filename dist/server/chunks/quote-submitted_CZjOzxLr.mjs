globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { f as resolveAccessType } from "./rbac_ByeGJx0i.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/rfqs/[id]/documents/quote-submitted.ts
var quote_submitted_exports = /* @__PURE__ */ __exportAll({
	GET: () => GET,
	POST: () => POST,
	prerender: () => false
});
/**
* Quote Submitted Documents API
* 
* This is the final archive view for an RFQ that has been sent to the customer.
* It returns:
* 1. Customer Submission Documents (source_type = 'quote_submitted_customer')
* 2. Customer Communication (source_type = 'quote_submitted_communication')
* 3. Submission Information (quote metadata from rfqs table)
* 4. Documents Summary (aggregate stats)
* 5. Final RFQ Package (ALL documents grouped by workflow stage)
* 
* GET  - Returns complete read-only archive data
* POST - Upload a document (only when status is quote_sent, customer_pricing/admin)
* 
* Everything is read-only in the UI. Upload is allowed only during the quote_sent stage
* for adding submission evidence documents.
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
	"csv",
	"msg",
	"eml"
]);
var MAX_FILE_SIZE = 50 * 1024 * 1024;
/** Map source_type to workflow stage label and order */
var SOURCE_TYPE_STAGES = [
	{
		source_type: "customer",
		label: "Business Development",
		order: 1
	},
	{
		source_type: "department_handoff",
		label: "Product Development",
		order: 2
	},
	{
		source_type: "mfg_review",
		label: "Manufacturing Engineering",
		order: 3
	},
	{
		source_type: "tool_eng_review",
		label: "Tool Engineering",
		order: 4
	},
	{
		source_type: "material_review",
		label: "Material",
		order: 5
	},
	{
		source_type: "sourcing_review",
		label: "Sourcing",
		order: 6
	},
	{
		source_type: "pd_consolidation",
		label: "Product Development Consolidation",
		order: 7
	},
	{
		source_type: "customer_pricing",
		label: "Customer Pricing",
		order: 8
	},
	{
		source_type: "management_review",
		label: "Management Review",
		order: 9
	},
	{
		source_type: "quote_ready",
		label: "Quote Ready",
		order: 10
	},
	{
		source_type: "quote_submitted_customer",
		label: "Quote Submitted",
		order: 11
	},
	{
		source_type: "quote_submitted_communication",
		label: "Quote Submitted",
		order: 11
	}
];
var STAGE_ORDER = [
	{
		label: "Business Development",
		source_types: ["customer"],
		order: 1
	},
	{
		label: "Product Development",
		source_types: ["department_handoff"],
		order: 2
	},
	{
		label: "Manufacturing Engineering",
		source_types: ["mfg_review"],
		order: 3
	},
	{
		label: "Tool Engineering",
		source_types: ["tool_eng_review"],
		order: 4
	},
	{
		label: "Material",
		source_types: ["material_review"],
		order: 5
	},
	{
		label: "Sourcing",
		source_types: ["sourcing_review"],
		order: 6
	},
	{
		label: "Product Development Consolidation",
		source_types: ["pd_consolidation"],
		order: 7
	},
	{
		label: "Customer Pricing",
		source_types: ["customer_pricing"],
		order: 8
	},
	{
		label: "Management Review",
		source_types: ["management_review"],
		order: 9
	},
	{
		label: "Quote Ready",
		source_types: ["quote_ready"],
		order: 10
	},
	{
		label: "Quote Submitted",
		source_types: ["quote_submitted_customer", "quote_submitted_communication"],
		order: 11
	}
];
var GET = async ({ params, locals }) => {
	const db = env.DB;
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	const rfqId = params.id;
	if (!rfqId) return json({ error: "Missing RFQ ID" }, 400);
	const companyId = user.company_id;
	if (!companyId) return json({ error: "No company context" }, 403);
	const rfq = await db.prepare(`SELECT r.id, r.status, r.rfq_number, r.estimated_value, r.currency_code, 
            r.quote_valid_until, r.quote_submitted_at, r.quote_submitted_by,
            r.customer_id, r.customer_submission_date,
            c.company_name as customer_name
     FROM rfqs r
     LEFT JOIN customers c ON r.customer_id = c.id
     WHERE r.id = ? AND r.company_id = ?`).bind(rfqId, companyId).first();
	if (!rfq) return json({ error: "RFQ not found" }, 404);
	let submitterName = "";
	if (rfq.quote_submitted_by) {
		const submitter = await db.prepare("SELECT name, email FROM users WHERE id = ?").bind(rfq.quote_submitted_by).first();
		submitterName = submitter?.name || submitter?.email || "";
	}
	const { results: customerSubmissionDocs } = await db.prepare(`SELECT d.*, u.name as uploader_name
     FROM documents d
     LEFT JOIN users u ON d.uploaded_by = u.id
     WHERE d.rfq_id = ? AND d.company_id = ? AND d.source_type = 'quote_submitted_customer'
     ORDER BY d.created_at`).bind(rfqId, companyId).all();
	const { results: communicationDocs } = await db.prepare(`SELECT d.*, u.name as uploader_name
     FROM documents d
     LEFT JOIN users u ON d.uploaded_by = u.id
     WHERE d.rfq_id = ? AND d.company_id = ? AND d.source_type = 'quote_submitted_communication'
     ORDER BY d.created_at`).bind(rfqId, companyId).all();
	const { results: allDocs } = await db.prepare(`SELECT d.*, u.name as uploader_name
     FROM documents d
     LEFT JOIN users u ON d.uploaded_by = u.id
     WHERE d.rfq_id = ? AND d.company_id = ?
     ORDER BY d.created_at`).bind(rfqId, companyId).all();
	const stagePackage = {};
	for (const stage of STAGE_ORDER) stagePackage[stage.label] = {
		label: stage.label,
		order: stage.order,
		status: getStageStatus(stage.order, rfq.status),
		documents: []
	};
	for (const doc of allDocs || []) if (SOURCE_TYPE_STAGES.find((s) => s.source_type === doc.source_type)) {
		const stageLabel = STAGE_ORDER.find((s) => s.source_types.includes(doc.source_type))?.label;
		if (stageLabel && stagePackage[stageLabel]) stagePackage[stageLabel].documents.push(doc);
	}
	const totalDocuments = (allDocs || []).length;
	const departmentsUploaded = Object.values(stagePackage).filter((s) => s.documents.length > 0).length;
	let latestUploadDept = "";
	let latestUploadDate = "";
	for (const stage of Object.values(stagePackage)) for (const doc of stage.documents) if (!latestUploadDate || doc.created_at > latestUploadDate) {
		latestUploadDate = doc.created_at;
		latestUploadDept = stage.label;
	}
	return json({
		customer_submission_documents: customerSubmissionDocs || [],
		customer_communication: communicationDocs || [],
		submission_info: {
			submitted_by: submitterName,
			submitted_at: rfq.quote_submitted_at,
			quote_value: rfq.estimated_value,
			currency: rfq.currency_code,
			quote_valid_until: rfq.quote_valid_until,
			customer_name: rfq.customer_name,
			rfq_status: rfq.status
		},
		documents_summary: {
			total_documents: totalDocuments,
			departments_uploaded: departmentsUploaded,
			latest_upload_dept: latestUploadDept,
			latest_upload_date: latestUploadDate
		},
		rfq_package: Object.values(stagePackage).sort((a, b) => a.order - b.order),
		rfq_status: rfq.status,
		rfq_number: rfq.rfq_number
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
	if (userAccessType !== "customer_pricing" && userAccessType !== "business_development" && userAccessType !== "admin") return json({ error: "Only Business Development, Customer Pricing, or Admin can upload documents here." }, 403);
	const rfq = await db.prepare("SELECT id, status FROM rfqs WHERE id = ? AND company_id = ?").bind(rfqId, companyId).first();
	if (!rfq) return json({ error: "RFQ not found" }, 404);
	if (rfq.status !== "quote_sent") return json({ error: `Cannot upload documents in current status. RFQ must be in Quote Submitted stage.` }, 400);
	const formData = await request.formData();
	const file = formData.get("file");
	const documentName = formData.get("document_name");
	const remarks = formData.get("remarks");
	const docType = formData.get("doc_type") || "customer_submission";
	if (!file) return json({ error: "No file provided" }, 400);
	if (!documentName || !documentName.trim()) return json({ error: "document_name is required" }, 400);
	if (file.size > MAX_FILE_SIZE) return json({ error: "File too large. Maximum size is 50 MB." }, 400);
	const ext = file.name.split(".").pop()?.toLowerCase() || "";
	if (!ALLOWED_EXTENSIONS.has(ext)) return json({ error: `File type .${ext} is not allowed.` }, 400);
	const sourceType = docType === "communication" ? "quote_submitted_communication" : "quote_submitted_customer";
	const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	const docId = crypto.randomUUID();
	const versionId = crypto.randomUUID();
	const storagePath = `docs/${companyId}/${rfqId}/quote-submitted/${docId}_v1.${ext}`;
	const arrayBuf = await file.arrayBuffer();
	const hashBuf = await crypto.subtle.digest("SHA-256", arrayBuf);
	const checksum = Array.from(new Uint8Array(hashBuf)).map((b) => b.toString(16).padStart(2, "0")).join("");
	await storage.put(storagePath, arrayBuf, { httpMetadata: { contentType: file.type } });
	const pricingDept = await db.prepare(`SELECT id FROM departments WHERE company_id = ? AND department_code = 'CUSTOMER_PRICING' LIMIT 1`).bind(companyId).first();
	await db.batch([
		db.prepare(`INSERT INTO documents (id, company_id, rfq_id, department_id, category, file_name, original_name, file_extension, mime_type, file_size, checksum, storage_path, current_version, source_type, document_name, remarks, is_locked, uploaded_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'quote_submitted', ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, 1, ?, ?, ?)`).bind(docId, companyId, rfqId, pricingDept?.id || null, file.name, file.name, ext, file.type, file.size, checksum, storagePath, sourceType, documentName.trim(), remarks?.trim() || null, user.id, ts, ts),
		db.prepare(`INSERT INTO document_versions (id, document_id, company_id, version_number, file_size, checksum, storage_path, uploaded_by, upload_reason, linked_rfq_revision_id, created_at)
       VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?)`).bind(versionId, docId, companyId, file.size, checksum, storagePath, user.id, `Quote submitted: ${documentName.trim()}`, null, ts),
		db.prepare(`INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at)
       VALUES (?, ?, ?, 'uploaded', ?, ?, ?, ?)`).bind(crypto.randomUUID(), companyId, docId, JSON.stringify({
			source_type: sourceType,
			document_name: documentName.trim(),
			size: file.size
		}), user.id, null, ts)
	]);
	return json(await db.prepare(`SELECT d.*, u.name as uploader_name
     FROM documents d LEFT JOIN users u ON d.uploaded_by = u.id
     WHERE d.id = ?`).bind(docId).first(), 201);
};
function getStageStatus(order, rfqStatus) {
	const currentLevel = {
		rfq_received: 1,
		rfq_preparation: 2,
		department_reviews: 3,
		development_consolidation: 7,
		pricing_review: 8,
		management_review: 9,
		quote_ready: 10,
		quote_sent: 11,
		won: 12,
		lost: 12
	}[rfqStatus] || 0;
	if (order < currentLevel) return "Completed";
	if (order === currentLevel) return "Current";
	return "Pending";
}
function json(data, status = 200) {
	return new Response(JSON.stringify(data), {
		status,
		headers: { "Content-Type": "application/json" }
	});
}
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/rfqs/[id]/documents/quote-submitted@_@ts
var page = () => quote_submitted_exports;
//#endregion
export { page };
