globalThis.process ??= {};
globalThis.process.env ??= {};
import { p as resolveCanonicalAccessType } from "./template-service_BnaU4rYa.mjs";
import { m as resolveAccessType } from "./rbac_CovylN5n.mjs";
import { n as getClientIp } from "./audit_BpYC0cKo.mjs";
import { r as getWorkflowState } from "./engine_Dkz1RP_o.mjs";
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
		try {
			return await stagePOST(env.DB, env.STORAGE, config, context);
		} catch (err) {
			console.error("[stagePOST crash]", config.slug, err?.message, err?.stack);
			return new Response(JSON.stringify({
				error: err?.message || "Internal server error",
				_debug_stack: err?.stack?.split("\n").slice(0, 5)
			}), {
				status: 500,
				headers: { "Content-Type": "application/json" }
			});
		}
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
		if (userAccessType === "admin") dynamicWriteAllowed = true;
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
		if (userAccessType === "admin") dynamicWriteAllowed = true;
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
		if (userAccessType === "admin") dynamicDeleteAllowed = true;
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
export { createStageHandlers as n, MANAGEMENT_REVIEW_CONFIG as t };
