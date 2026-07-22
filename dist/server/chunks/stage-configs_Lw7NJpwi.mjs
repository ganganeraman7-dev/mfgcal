globalThis.process ??= {};
globalThis.process.env ??= {};
import { b as useDynamicWorkflow, p as resolveCanonicalAccessType } from "./template-service_CPc-C7uG.mjs";
import { f as resolveAccessType } from "./rbac_CPxhprCX.mjs";
import { t as getClientIp } from "./audit_eI0ID59Q.mjs";
import { n as getWorkflowState } from "./engine_Duz_TkhB.mjs";
//#region src/lib/documents/stage-document-handler.ts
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
var ALLOWED_EXTENSIONS_EXTENDED = /* @__PURE__ */ new Set([
	...ALLOWED_EXTENSIONS,
	"msg",
	"eml"
]);
function json(data, status = 200) {
	return new Response(JSON.stringify(data), {
		status,
		headers: { "Content-Type": "application/json" }
	});
}
function hasWriteAccess(userAccessType, config, dynamicAllowed) {
	if (dynamicAllowed) return true;
	return config.write_access.includes(userAccessType);
}
function hasDeleteAccess(userAccessType, config, dynamicAllowed) {
	if (dynamicAllowed) return true;
	return (config.delete_access || config.write_access).includes(userAccessType);
}
function isLocked(config, rfq, doc) {
	switch (config.lock_mode) {
		case "status": return config.locked_statuses?.includes(rfq.status) ?? false;
		case "always": return true;
		default: return doc?.is_locked === 1;
	}
}
function validateFile(file, allowExtended = false) {
	if (file.size > 52428800) return "File too large. Maximum size is 50 MB.";
	const ext = file.name.split(".").pop()?.toLowerCase() || "";
	const allowed = allowExtended ? ALLOWED_EXTENSIONS_EXTENDED : ALLOWED_EXTENSIONS;
	if (!allowed.has(ext)) return `File type .${ext} is not allowed. Allowed: ${[...allowed].join(", ")}`;
	return null;
}
/**
* Determines whether the current RFQ state allows document mutations for the given config.
*
* Resolution order:
* 1. If config has no allowed_statuses AND no allowed_screen_keys → always allowed.
* 2. Try direct match: rfq.status ∈ allowed_statuses (legacy workflows with standard statuses).
* 3. Try workflow engine: resolve current step's screen_key from workflow_instances,
*    then check screen_key ∈ allowed_screen_keys.
* 4. If both checks fail → blocked.
*
* This ensures:
* - Manufacturing workflows (rfq.status = 'costing') pass at step 2.
* - Dynamic workflows (rfq.status = 'commercial', screen_key = 'cost_entry') pass at step 3.
* - No hardcoded department names or workflow-specific statuses in the handler.
*/
async function isStatusAllowedForMutation(db, rfq, companyId, config) {
	const hasStatusRestriction = config.allowed_statuses && config.allowed_statuses.length > 0;
	const hasScreenKeyRestriction = config.allowed_screen_keys && config.allowed_screen_keys.length > 0;
	if (!hasStatusRestriction && !hasScreenKeyRestriction) return { allowed: true };
	if (hasStatusRestriction && config.allowed_statuses.includes(rfq.status)) return { allowed: true };
	if (hasScreenKeyRestriction) try {
		const instance = await db.prepare(`SELECT wts.screen_key
         FROM workflow_instances wi
         JOIN workflow_template_steps wts ON wi.current_step_id = wts.id
         WHERE wi.rfq_id = ? AND wi.company_id = ? AND wi.status = 'active'
         LIMIT 1`).bind(rfq.id, companyId).first();
		if (instance?.screen_key && config.allowed_screen_keys.includes(instance.screen_key)) return { allowed: true };
	} catch {}
	if (hasScreenKeyRestriction) try {
		const normalized = rfq.status.toLowerCase().replace(/[-\s]+/g, "_");
		const stepByDeptName = await db.prepare(`SELECT wts.screen_key
         FROM workflow_template_steps wts
         JOIN workflow_templates wt ON wts.template_id = wt.id
         WHERE wt.company_id = ? AND wt.is_active = 1
           AND LOWER(REPLACE(wts.department_name, ' ', '_')) = ?
         LIMIT 1`).bind(companyId, normalized).first();
		if (stepByDeptName?.screen_key && config.allowed_screen_keys.includes(stepByDeptName.screen_key)) return { allowed: true };
	} catch {}
	return {
		allowed: false,
		reason: `Cannot upload documents in current status: ${rfq.status}`
	};
}
/**
* Create GET/POST/PUT/DELETE Astro API route handlers for a given stage config.
* Used by backward-compatible wrapper route files.
*/
function createStageHandlers(config) {
	const GET = async (context) => {
		const { env } = await import("cloudflare:workers");
		return stageGET(env.DB, config, context);
	};
	const POST = async (context) => {
		const { env } = await import("cloudflare:workers");
		return stagePOST(env.DB, env.STORAGE, config, context);
	};
	const handlers = {
		GET,
		POST
	};
	if (config.supports_put !== false) handlers.PUT = async (context) => {
		const { env } = await import("cloudflare:workers");
		return stagePUT(env.DB, env.STORAGE, config, context);
	};
	if (config.supports_delete !== false) handlers.DELETE = async (context) => {
		const { env } = await import("cloudflare:workers");
		return stageDELETE(env.DB, env.STORAGE, config, context);
	};
	return handlers;
}
async function stageGET(db, config, { params, locals }) {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	const rfqId = params.id;
	if (!rfqId) return json({ error: "Missing RFQ ID" }, 400);
	const companyId = user.company_id;
	if (!companyId) return json({ error: "No company context" }, 403);
	const rfq = await db.prepare(`SELECT * FROM rfqs WHERE id = ? AND company_id = ?`).bind(rfqId, companyId).first();
	if (!rfq) return json({ error: "RFQ not found" }, 404);
	let allDocs;
	if (config.customGetQuery) allDocs = (await config.customGetQuery(db, rfqId, companyId)).documents;
	else {
		const { results } = await db.prepare(`SELECT d.*, u.name as uploader_name
       FROM documents d
       LEFT JOIN users u ON d.uploaded_by = u.id
       WHERE d.rfq_id = ? AND d.company_id = ? AND d.source_type = ?
       ORDER BY d.created_at`).bind(rfqId, companyId, config.source_type).all();
		allDocs = results || [];
	}
	const documentCount = allDocs.length;
	const locked = isLocked(config, rfq, allDocs[0]);
	const response = {
		documents: allDocs,
		validation: {
			document_count: documentCount,
			is_satisfied: documentCount >= 1,
			is_locked: locked
		},
		rfq_status: rfq.status
	};
	if (config.getEnrichment) {
		const extra = await config.getEnrichment(db, rfqId, companyId, rfq);
		Object.assign(response, extra);
	}
	return json(response);
}
async function stagePOST(db, storage, config, { params, request, locals }) {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	const rfqId = params.id;
	if (!rfqId) return json({ error: "Missing RFQ ID" }, 400);
	const userAccessType = resolveAccessType(user);
	const companyId = user.company_id;
	if (!companyId) return json({ error: "No company context" }, 403);
	if ((request.headers.get("content-type") || "").includes("application/json") && config.jsonPostHandler) {
		if (!hasWriteAccess(userAccessType, config)) return json({ error: `Only ${config.display_name} can perform this action` }, 403);
		const body = await request.json();
		const result = await config.jsonPostHandler(db, rfqId, companyId, user, body, request);
		if (result) return result;
		return json({ error: "Unknown JSON action" }, 400);
	}
	let dynamicWriteAllowed = false;
	if (config.allowed_screen_keys && config.allowed_screen_keys.length > 0) try {
		if (await useDynamicWorkflow(db, companyId)) if (userAccessType === "admin") dynamicWriteAllowed = true;
		else {
			const state = await getWorkflowState(db, (await db.prepare("SELECT id, status FROM rfqs WHERE id = ? AND company_id = ?").bind(rfqId, companyId).first() || {
				id: rfqId,
				status: ""
			}).id, companyId);
			if (state && state.currentStep) {
				if (userAccessType === resolveCanonicalAccessType(state.currentStep.department_name)) dynamicWriteAllowed = true;
			}
		}
	} catch {}
	if (!hasWriteAccess(userAccessType, config, dynamicWriteAllowed)) return json({ error: `Only ${config.display_name} can upload documents` }, 403);
	const rfq = await db.prepare("SELECT id, status FROM rfqs WHERE id = ? AND company_id = ?").bind(rfqId, companyId).first();
	if (!rfq) return json({ error: "RFQ not found" }, 404);
	const statusCheck = await isStatusAllowedForMutation(db, rfq, companyId, config);
	if (!statusCheck.allowed) return json({ error: statusCheck.reason }, 400);
	if (config.lock_mode === "field") {
		if (await db.prepare(`SELECT id FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = ? AND is_locked = 1 LIMIT 1`).bind(rfqId, companyId, config.source_type).first()) return json({ error: `${config.display_name} already submitted. Documents are locked.` }, 403);
	}
	const formData = await request.formData();
	const file = formData.get("file");
	const documentName = formData.get("document_name");
	const remarks = formData.get("remarks");
	if (!file) return json({ error: "No file provided" }, 400);
	if (!documentName || !documentName.trim()) return json({ error: "document_name is required" }, 400);
	const fileError = validateFile(file, config.slug === "quote-submitted");
	if (fileError) return json({ error: fileError }, 400);
	const ext = file.name.split(".").pop()?.toLowerCase() || "";
	let departmentId = null;
	let sourceType = config.source_type;
	let storagePath;
	if (config.extraPostFields) {
		const extra = await config.extraPostFields(formData, db, rfqId, companyId);
		if (extra === null) return json({ error: "Required field validation failed" }, 400);
		if (extra.error) return json({ error: extra.error }, 400);
		if (extra.department_id) departmentId = extra.department_id;
		if (extra.source_type_override) sourceType = extra.source_type_override;
	}
	if (!departmentId && config.dept_code) if (config.dept_code.startsWith("__direct_id__")) departmentId = config.dept_code.replace("__direct_id__", "");
	else departmentId = (await db.prepare(`SELECT id FROM departments WHERE company_id = ? AND department_code = ? LIMIT 1`).bind(companyId, config.dept_code).first())?.id || null;
	const ip = getClientIp(request);
	const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	const docId = crypto.randomUUID();
	const versionId = crypto.randomUUID();
	storagePath = config.buildStoragePath ? config.buildStoragePath(companyId, rfqId, docId, 1, ext, departmentId) : `docs/${companyId}/${rfqId}/${config.storage_folder}/${docId}_v1.${ext}`;
	const arrayBuf = await file.arrayBuffer();
	const hashBuf = await crypto.subtle.digest("SHA-256", arrayBuf);
	const checksum = Array.from(new Uint8Array(hashBuf)).map((b) => b.toString(16).padStart(2, "0")).join("");
	await storage.put(storagePath, arrayBuf, { httpMetadata: { contentType: file.type } });
	const insertLocked = config.auto_lock_on_create ? 1 : 0;
	await db.batch([
		db.prepare(`INSERT INTO documents (id, company_id, rfq_id, department_id, category, file_name, original_name, file_extension, mime_type, file_size, checksum, storage_path, current_version, source_type, document_name, remarks, is_locked, uploaded_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?)`).bind(docId, companyId, rfqId, departmentId, config.category, file.name, file.name, ext, file.type, file.size, checksum, storagePath, sourceType, documentName.trim(), remarks?.trim() || null, insertLocked, user.id, ts, ts),
		db.prepare(`INSERT INTO document_versions (id, document_id, company_id, version_number, file_size, checksum, storage_path, uploaded_by, upload_reason, linked_rfq_revision_id, created_at)
       VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?)`).bind(versionId, docId, companyId, file.size, checksum, storagePath, user.id, `${config.display_name}: ${documentName.trim()}`, null, ts),
		db.prepare(`INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at)
       VALUES (?, ?, ?, 'uploaded', ?, ?, ?, ?)`).bind(crypto.randomUUID(), companyId, docId, JSON.stringify({
			source_type: sourceType,
			department_id: departmentId,
			document_name: documentName.trim(),
			size: file.size
		}), user.id, ip, ts)
	]);
	return json(await db.prepare(`SELECT d.*, u.name as uploader_name
     FROM documents d LEFT JOIN users u ON d.uploaded_by = u.id
     WHERE d.id = ?`).bind(docId).first(), 201);
}
async function stagePUT(db, storage, config, { params, request, locals }) {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	const rfqId = params.id;
	if (!rfqId) return json({ error: "Missing RFQ ID" }, 400);
	const userAccessType = resolveAccessType(user);
	const companyId = user.company_id;
	if (!companyId) return json({ error: "No company context" }, 403);
	let dynamicWriteAllowed = false;
	if (config.allowed_screen_keys && config.allowed_screen_keys.length > 0) try {
		if (await useDynamicWorkflow(db, companyId)) if (userAccessType === "admin") dynamicWriteAllowed = true;
		else {
			const state = await getWorkflowState(db, (await db.prepare("SELECT id, status FROM rfqs WHERE id = ? AND company_id = ?").bind(rfqId, companyId).first() || {
				id: rfqId,
				status: ""
			}).id, companyId);
			if (state && state.currentStep) {
				if (userAccessType === resolveCanonicalAccessType(state.currentStep.department_name)) dynamicWriteAllowed = true;
			}
		}
	} catch {}
	if (!hasWriteAccess(userAccessType, config, dynamicWriteAllowed)) return json({ error: `Only ${config.display_name} can replace documents` }, 403);
	const formData = await request.formData();
	const file = formData.get("file");
	const documentId = formData.get("document_id");
	const documentName = formData.get("document_name");
	const remarks = formData.get("remarks");
	if (!documentId) return json({ error: "document_id is required" }, 400);
	const doc = await db.prepare(`SELECT * FROM documents WHERE id = ? AND rfq_id = ? AND company_id = ? AND source_type = ?`).bind(documentId, rfqId, companyId, config.source_type).first();
	if (!doc) return json({ error: "Document not found" }, 404);
	const rfq = await db.prepare("SELECT id, status FROM rfqs WHERE id = ? AND company_id = ?").bind(rfqId, companyId).first();
	if (!rfq) return json({ error: "RFQ not found" }, 404);
	if (isLocked(config, rfq, doc)) return json({ error: `Cannot replace a locked document. ${config.display_name} already submitted.` }, 403);
	const statusCheck = await isStatusAllowedForMutation(db, rfq, companyId, config);
	if (!statusCheck.allowed) return json({ error: statusCheck.reason.replace("upload", "modify") }, 400);
	const ip = getClientIp(request);
	const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	if (file) {
		const fileError = validateFile(file);
		if (fileError) return json({ error: fileError }, 400);
		const ext = file.name.split(".").pop()?.toLowerCase() || "";
		const nextVersion = doc.current_version + 1;
		const versionId = crypto.randomUUID();
		const storagePath = config.buildStoragePath ? config.buildStoragePath(companyId, rfqId, documentId, nextVersion, ext, doc.department_id) : `docs/${companyId}/${rfqId}/${config.storage_folder}/${documentId}_v${nextVersion}.${ext}`;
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
}
async function stageDELETE(db, storage, config, { params, request, locals }) {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	const rfqId = params.id;
	if (!rfqId) return json({ error: "Missing RFQ ID" }, 400);
	const userAccessType = resolveAccessType(user);
	const companyId = user.company_id;
	if (!companyId) return json({ error: "No company context" }, 403);
	let dynamicDeleteAllowed = false;
	if (config.allowed_screen_keys && config.allowed_screen_keys.length > 0) try {
		if (await useDynamicWorkflow(db, companyId)) if (userAccessType === "admin") dynamicDeleteAllowed = true;
		else {
			const state = await getWorkflowState(db, (await db.prepare("SELECT id, status FROM rfqs WHERE id = ? AND company_id = ?").bind(rfqId, companyId).first() || {
				id: rfqId,
				status: ""
			}).id, companyId);
			if (state && state.currentStep) {
				if (userAccessType === resolveCanonicalAccessType(state.currentStep.department_name)) dynamicDeleteAllowed = true;
			}
		}
	} catch {}
	if (!hasDeleteAccess(userAccessType, config, dynamicDeleteAllowed)) return json({ error: `Only ${config.display_name} can delete documents` }, 403);
	let body;
	try {
		body = await request.json();
	} catch {
		return json({ error: "Invalid JSON body" }, 400);
	}
	const docId = body.document_id;
	if (!docId) return json({ error: "Missing document_id in body" }, 400);
	const doc = await db.prepare(`SELECT * FROM documents WHERE id = ? AND rfq_id = ? AND company_id = ? AND source_type = ?`).bind(docId, rfqId, companyId, config.source_type).first();
	if (!doc) return json({ error: "Document not found" }, 404);
	const rfq = await db.prepare("SELECT id, status FROM rfqs WHERE id = ? AND company_id = ?").bind(rfqId, companyId).first();
	if (!rfq) return json({ error: "RFQ not found" }, 404);
	if (isLocked(config, rfq, doc)) return json({ error: `Cannot delete a locked document. ${config.display_name} already submitted.` }, 403);
	const statusCheck = await isStatusAllowedForMutation(db, rfq, companyId, config);
	if (!statusCheck.allowed) return json({ error: statusCheck.reason.replace("upload", "delete") }, 400);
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
			source_type: config.source_type
		}), ip, ts).run();
	} catch {}
	return json({
		success: true,
		deleted_id: docId
	});
}
//#endregion
//#region src/lib/documents/stage-configs/customer-pricing.config.ts
var CUSTOMER_PRICING_CONFIG = {
	slug: "customer-pricing",
	source_type: "customer_pricing",
	dept_code: "CUSTOMER_PRICING",
	storage_folder: "customer-pricing",
	display_name: "Customer Pricing",
	category: "customer_pricing_doc",
	write_access: [
		"customer_pricing",
		"admin",
		"management"
	],
	delete_access: ["customer_pricing"],
	allowed_statuses: ["costing"],
	allowed_screen_keys: ["cost_entry"],
	lock_mode: "field",
	async getEnrichment(db, rfqId, companyId, rfq) {
		const { results: docs } = await db.prepare(`SELECT id, is_locked FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = 'customer_pricing'`).bind(rfqId, companyId).all();
		const allDocs = docs || [];
		const documentCount = allDocs.length;
		const docIsLocked = allDocs.length > 0 && allDocs[0].is_locked === 1;
		return {
			validation: {
				document_count: documentCount,
				has_quote_value: !!(rfq.total_quote_value || rfq.estimated_value) && (rfq.total_quote_value || rfq.estimated_value) > 0,
				has_submission_date: !!rfq.customer_submission_date,
				has_currency: !!rfq.currency_code,
				is_satisfied: documentCount >= 1,
				is_locked: docIsLocked
			},
			quote_info: {
				estimated_value: rfq.total_quote_value || rfq.estimated_value,
				currency_code: rfq.currency_code,
				quote_valid_until: rfq.quote_valid_until,
				customer_submission_date: rfq.customer_submission_date,
				payment_terms: rfq.payment_terms,
				delivery_terms: rfq.delivery_terms,
				commercial_remarks: rfq.commercial_remarks
			}
		};
	}
};
//#endregion
//#region src/lib/documents/stage-configs/management-review.config.ts
var LOCKED_STATUSES = /* @__PURE__ */ new Set([
	"quote_ready",
	"quote_sent",
	"won",
	"lost",
	"cancelled",
	"completed"
]);
var MANAGEMENT_REVIEW_CONFIG = {
	slug: "management-review",
	source_type: "management_review",
	dept_code: "MGMT",
	storage_folder: "management-review",
	display_name: "Management Review",
	category: "management_review_doc",
	write_access: ["management", "admin"],
	allowed_statuses: ["management_review"],
	allowed_screen_keys: ["management_approval"],
	lock_mode: "status",
	locked_statuses: [...LOCKED_STATUSES],
	async getEnrichment(db, rfqId, companyId, rfq) {
		const stmts = [
			db.prepare(`SELECT id FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = 'pd_consolidation' LIMIT 1`).bind(rfqId, companyId),
			db.prepare(`SELECT COUNT(*) as cnt FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = 'customer_pricing'`).bind(rfqId, companyId),
			db.prepare(`SELECT id FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type IN ('pd_consolidation', 'manufacturing', 'tool_engineering', 'material', 'sourcing') LIMIT 1`).bind(rfqId, companyId),
			db.prepare("SELECT company_name FROM customers WHERE id = ? AND company_id = ?").bind(rfq.customer_id || "___none___", companyId),
			db.prepare(`SELECT COUNT(*) as cnt FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = 'management_review'`).bind(rfqId, companyId),
			db.prepare(`SELECT d.id, d.document_name, d.original_name, d.file_size, d.source_type, d.created_at, d.remarks, d.is_locked, u.name as uploader_name
         FROM documents d LEFT JOIN users u ON d.uploaded_by = u.id
         WHERE d.rfq_id = ? AND d.company_id = ?
         ORDER BY d.created_at`).bind(rfqId, companyId)
		];
		const results = await db.batch(stmts);
		const pdConsolidationCompleted = (results[0].results?.length || 0) > 0;
		const normalizedStatus = rfq.status?.toLowerCase().replace(/\s+/g, "_") || "";
		const customerPricingCompleted = normalizedStatus === "management_review" || normalizedStatus === "management" || LOCKED_STATUSES.has(rfq.status);
		const customerPricingDocsUploaded = ((results[1].results?.[0])?.cnt || 0) > 0;
		const technicalPackageAvailable = (results[2].results || []).length > 0;
		const allPassed = pdConsolidationCompleted && customerPricingCompleted && customerPricingDocsUploaded && technicalPackageAvailable;
		const customerName = (results[3].results?.[0])?.company_name || null;
		const documentCount = (results[4].results?.[0])?.cnt || 0;
		const isLocked = LOCKED_STATUSES.has(rfq.status);
		const allDocuments = results[5].results || [];
		return {
			validation: {
				document_count: documentCount,
				is_locked: isLocked
			},
			review_checklist: {
				pd_consolidation_completed: pdConsolidationCompleted,
				customer_pricing_completed: customerPricingCompleted,
				customer_pricing_docs_uploaded: customerPricingDocsUploaded,
				technical_package_available: technicalPackageAvailable,
				all_passed: allPassed
			},
			all_documents: allDocuments,
			rfq_summary: {
				customer_name: customerName,
				part_name: rfq.part_name || null,
				rfq_number: rfq.rfq_number || null,
				manufacturing_process: rfq.manufacturing_process || null,
				priority: rfq.priority || null
			}
		};
	},
	async jsonPostHandler(db, rfqId, companyId, user, body, request) {
		if (body.action === "clarification") {
			const comment = body.comment;
			if (!comment || !comment.trim()) return json({ error: "Comment is required for clarification." }, 400);
			(/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
			await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description, metadata) VALUES (?, ?, 'comment', 'rfq', ?, ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, `Management Review: ${comment.trim()}`, JSON.stringify({
				action: "management_clarification",
				comment: comment.trim()
			})).run();
			return json({
				success: true,
				message: "Clarification comment added to activity timeline."
			});
		}
		return json({ error: "Unknown JSON action" }, 400);
	}
};
//#endregion
//#region src/lib/documents/stage-configs/pd-consolidation.config.ts
var PD_CONSOLIDATION_CONFIG = {
	slug: "pd-consolidation",
	source_type: "pd_consolidation",
	dept_code: "PD",
	storage_folder: "pd-consolidation",
	display_name: "PD Consolidation",
	category: "pd_consolidation",
	write_access: ["product_development"],
	allowed_statuses: ["consolidation"],
	allowed_screen_keys: ["consolidation"],
	lock_mode: "field"
};
//#endregion
//#region src/lib/documents/stage-configs/quote-ready.config.ts
var QUOTE_READY_CONFIG = {
	slug: "quote-ready",
	source_type: "quote_ready",
	dept_code: "CUSTOMER_PRICING",
	storage_folder: "quote-ready",
	display_name: "Quote Ready",
	category: "quote_ready_doc",
	write_access: ["customer_pricing", "admin"],
	allowed_statuses: ["quote_ready"],
	allowed_screen_keys: ["quote_preparation"],
	lock_mode: "status",
	locked_statuses: [
		"quote_sent",
		"won",
		"lost"
	],
	async getEnrichment(db, rfqId, companyId, rfq) {
		const stmts = [
			db.prepare(`SELECT id FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = 'quote_ready'`).bind(rfqId, companyId),
			db.prepare(`SELECT COUNT(*) as cnt FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = 'customer_pricing'`).bind(rfqId, companyId),
			db.prepare("SELECT company_name FROM customers WHERE id = ?").bind(rfq.customer_id || "___none___"),
			db.prepare("SELECT name FROM users WHERE id = ?").bind(rfq.management_approved_by || "___none___")
		];
		const results = await db.batch(stmts);
		const documentCount = (results[0].results || []).length;
		const isLocked = rfq.status === "quote_sent" || rfq.status === "won" || rfq.status === "lost";
		const cpDocCount = (results[1].results?.[0])?.cnt || 0;
		const customerName = (results[2].results?.[0])?.company_name || "";
		const approverName = (results[3].results?.[0])?.name || "";
		const hasManagementApproval = !!rfq.management_approved_at || [
			"quote_ready",
			"quote_sent",
			"won",
			"lost"
		].includes(rfq.status);
		const hasFinalDocument = documentCount >= 1;
		const quoteValue = rfq.total_quote_value || rfq.estimated_value;
		const hasQuoteValue = !!quoteValue && quoteValue > 0;
		const hasCurrency = !!rfq.currency_code;
		const hasSubmissionDate = !!rfq.customer_submission_date;
		const hasCustomer = !!rfq.customer_id && customerName.length > 0;
		return {
			verification: {
				management_approval: hasManagementApproval,
				final_document_available: hasFinalDocument,
				quote_value_entered: hasQuoteValue,
				currency_selected: hasCurrency,
				submission_date_ready: hasSubmissionDate,
				customer_verified: hasCustomer,
				all_passed: hasManagementApproval && hasFinalDocument && hasQuoteValue && hasCurrency && hasSubmissionDate && hasCustomer,
				is_locked: isLocked,
				document_count: documentCount,
				commercial_doc_count: cpDocCount
			},
			quote_info: {
				estimated_value: rfq.total_quote_value || rfq.estimated_value,
				total_quote_value: rfq.total_quote_value,
				currency_code: rfq.currency_code,
				quote_valid_until: rfq.quote_valid_until,
				customer_submission_date: rfq.customer_submission_date,
				payment_terms: rfq.payment_terms,
				delivery_terms: rfq.delivery_terms,
				commercial_remarks: rfq.commercial_remarks
			},
			approval_info: {
				approved_at: rfq.management_approved_at,
				approved_by: approverName
			},
			customer_name: customerName,
			quote_submitted_at: rfq.quote_submitted_at
		};
	}
};
//#endregion
//#region src/lib/documents/stage-configs/quote-submitted.config.ts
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
var QUOTE_SUBMITTED_CONFIG = {
	slug: "quote-submitted",
	source_type: "quote_submitted_customer",
	dept_code: "CUSTOMER_PRICING",
	storage_folder: "quote-submitted",
	display_name: "Quote Submitted",
	category: "quote_submitted",
	write_access: [
		"customer_pricing",
		"business_development",
		"admin"
	],
	allowed_statuses: ["quote_sent"],
	allowed_screen_keys: ["submission"],
	lock_mode: "always",
	auto_lock_on_create: true,
	supports_put: false,
	supports_delete: false,
	async extraPostFields(formData, db, rfqId, companyId) {
		return { source_type_override: (formData.get("doc_type") || "customer_submission") === "communication" ? "quote_submitted_communication" : "quote_submitted_customer" };
	},
	async getEnrichment(db, rfqId, companyId, rfq) {
		const stmts = [
			db.prepare("SELECT name, email FROM users WHERE id = ?").bind(rfq.quote_submitted_by || "___none___"),
			db.prepare("SELECT company_name FROM customers WHERE id = ?").bind(rfq.customer_id || "___none___"),
			db.prepare(`SELECT d.*, u.name as uploader_name
         FROM documents d LEFT JOIN users u ON d.uploaded_by = u.id
         WHERE d.rfq_id = ? AND d.company_id = ? AND d.source_type = 'quote_submitted_customer'
         ORDER BY d.created_at`).bind(rfqId, companyId),
			db.prepare(`SELECT d.*, u.name as uploader_name
         FROM documents d LEFT JOIN users u ON d.uploaded_by = u.id
         WHERE d.rfq_id = ? AND d.company_id = ? AND d.source_type = 'quote_submitted_communication'
         ORDER BY d.created_at`).bind(rfqId, companyId),
			db.prepare(`SELECT d.*, u.name as uploader_name
         FROM documents d LEFT JOIN users u ON d.uploaded_by = u.id
         WHERE d.rfq_id = ? AND d.company_id = ?
         ORDER BY d.created_at`).bind(rfqId, companyId)
		];
		const results = await db.batch(stmts);
		const submitterRow = results[0].results?.[0];
		const submitterName = submitterRow?.name || submitterRow?.email || "";
		const customerName = (results[1].results?.[0])?.company_name || "";
		const customerSubmissionDocs = results[2].results || [];
		const communicationDocs = results[3].results || [];
		const allDocs = results[4].results || [];
		const stagePackage = {};
		for (const stage of STAGE_ORDER) stagePackage[stage.label] = {
			label: stage.label,
			order: stage.order,
			status: getStageStatus(stage.order, rfq.status),
			documents: []
		};
		for (const doc of allDocs) if (SOURCE_TYPE_STAGES.find((s) => s.source_type === doc.source_type)) {
			const stageLabel = STAGE_ORDER.find((s) => s.source_types.includes(doc.source_type))?.label;
			if (stageLabel && stagePackage[stageLabel]) stagePackage[stageLabel].documents.push(doc);
		}
		const totalDocuments = allDocs.length;
		const departmentsUploaded = Object.values(stagePackage).filter((s) => s.documents.length > 0).length;
		let latestUploadDept = "";
		let latestUploadDate = "";
		for (const stage of Object.values(stagePackage)) for (const doc of stage.documents) if (!latestUploadDate || doc.created_at > latestUploadDate) {
			latestUploadDate = doc.created_at;
			latestUploadDept = stage.label;
		}
		return {
			customer_submission_documents: customerSubmissionDocs,
			customer_communication: communicationDocs,
			submission_info: {
				submitted_by: submitterName,
				submitted_at: rfq.quote_submitted_at,
				quote_value: rfq.total_quote_value || rfq.estimated_value,
				currency: rfq.currency_code,
				quote_valid_until: rfq.quote_valid_until,
				customer_name: customerName,
				rfq_status: rfq.status
			},
			documents_summary: {
				total_documents: totalDocuments,
				departments_uploaded: departmentsUploaded,
				latest_upload_dept: latestUploadDept,
				latest_upload_date: latestUploadDate
			},
			rfq_package: Object.values(stagePackage).sort((a, b) => a.order - b.order),
			rfq_number: rfq.rfq_number
		};
	}
};
//#endregion
//#region src/lib/documents/stage-configs/department-handoff.config.ts
var DEPARTMENT_HANDOFF_CONFIG = {
	slug: "department-handoff",
	source_type: "department_handoff",
	dept_code: "PD",
	storage_folder: "handoff",
	display_name: "Department Handoff",
	category: "department_handoff",
	write_access: ["product_development"],
	allowed_statuses: ["reviewing", "rfq_preparation"],
	allowed_screen_keys: ["document_review"],
	lock_mode: "field",
	async extraPostFields(formData, db, rfqId, companyId) {
		const departmentId = formData.get("department_id");
		if (!departmentId) return { error: "department_id is required" };
		if (!await db.prepare("SELECT department_id FROM rfq_department_targets WHERE rfq_id = ? AND company_id = ? AND department_id = ?").bind(rfqId, companyId, departmentId).first()) return { error: "Department is not assigned to this RFQ" };
		return { department_id: departmentId };
	},
	buildStoragePath(companyId, rfqId, docId, version, ext, departmentId) {
		return `docs/${companyId}/${rfqId}/handoff/${departmentId}/${docId}_v${version}.${ext}`;
	},
	async getEnrichment(db, rfqId, companyId, rfq) {
		const [deptResult, docsResult] = await db.batch([db.prepare(`SELECT t.department_id, d.department_name, d.department_code, t.target_date
         FROM rfq_department_targets t
         JOIN departments d ON t.department_id = d.id
         WHERE t.rfq_id = ? AND t.company_id = ? AND d.department_code NOT IN ('PRICING', 'MGMT', 'BD', 'PD')
         ORDER BY d.sort_order`).bind(rfqId, companyId), db.prepare(`SELECT d.*, u.name as uploader_name
         FROM documents d
         LEFT JOIN users u ON d.uploaded_by = u.id
         WHERE d.rfq_id = ? AND d.company_id = ? AND d.source_type = 'department_handoff'
         ORDER BY d.department_id, d.created_at`).bind(rfqId, companyId)]);
		const departments = deptResult.results || [];
		const allDocs = docsResult.results || [];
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
		return {
			departments: departmentSummary,
			validation: {
				all_satisfied: departmentSummary.every((d) => d.is_satisfied),
				total_documents: allDocs.length,
				departments_with_docs: departmentSummary.filter((d) => d.is_satisfied).length,
				departments_total: departmentSummary.length
			}
		};
	}
};
//#endregion
export { MANAGEMENT_REVIEW_CONFIG as a, PD_CONSOLIDATION_CONFIG as i, QUOTE_SUBMITTED_CONFIG as n, CUSTOMER_PRICING_CONFIG as o, QUOTE_READY_CONFIG as r, createStageHandlers as s, DEPARTMENT_HANDOFF_CONFIG as t };
