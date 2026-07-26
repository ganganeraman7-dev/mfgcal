globalThis.process ??= {};
globalThis.process.env ??= {};
import { _ as toAccessType, b as useDynamicWorkflow, l as getStepByDepartmentCode, p as resolveCanonicalAccessType, t as CANONICAL_ACCESS_TYPE_MAP } from "./template-service_DxDPreWZ.mjs";
import { f as resolveAccessType } from "./rbac_DRrRTgag.mjs";
import { t as getClientIp } from "./audit_eI0ID59Q.mjs";
//#region src/lib/documents/department-handler.ts
/**
* Static map for the 4 reviewer departments.
* This preserves exact existing behaviour when feature flag is OFF.
*/
var DEPARTMENT_MAP = {
	"mfg-review": {
		access_type: "manufacturing_engineering",
		source_type: "mfg_review",
		dept_code: "MFG_ENG",
		storage_folder: "mfg-review",
		display_name: "Manufacturing Engineering"
	},
	"tool-eng-review": {
		access_type: "tool_engineering",
		source_type: "tool_eng_review",
		dept_code: "TOOL_ENG",
		storage_folder: "tool-eng-review",
		display_name: "Tool Engineering"
	},
	"material-review": {
		access_type: "material",
		source_type: "material_review",
		dept_code: "MATERIAL",
		storage_folder: "material-review",
		display_name: "Material"
	},
	"sourcing-review": {
		access_type: "sourcing",
		source_type: "sourcing_review",
		dept_code: "SOURCING",
		storage_folder: "sourcing-review",
		display_name: "Sourcing"
	}
};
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
/**
* Resolve department config from the URL slug.
*
* When feature flag is OFF: use DEPARTMENT_MAP (hardcoded, 4 known depts).
* When feature flag is ON: try DEPARTMENT_MAP first (backward compat),
* then fall back to template lookup (supports new departments).
*/
async function resolveDepartmentConfig(db, companyId, slug) {
	if (DEPARTMENT_MAP[slug]) return DEPARTMENT_MAP[slug];
	if (!await useDynamicWorkflow(db, companyId)) return null;
	const step = await getStepByDepartmentCode(db, companyId, slug);
	if (!step) return null;
	const accessType = toAccessType(step.department_name);
	const sourceType = step.is_parallel === 1 ? accessType + "_review" : accessType + "_step";
	const storageFolder = slug;
	const dept = await db.prepare(`SELECT id FROM departments WHERE company_id = ? AND LOWER(department_name) = LOWER(?) AND is_active = 1 LIMIT 1`).bind(companyId, step.department_name).first();
	return {
		access_type: accessType,
		source_type: sourceType,
		dept_code: dept ? "__direct_id__" + dept.id : "__none__",
		storage_folder: storageFolder,
		display_name: step.department_name
	};
}
/**
* Create GET/POST/PUT/DELETE Astro API route handlers for a specific department slug.
* Used by backward-compatible wrapper route files.
*
* Each handler resolves env.DB and env.STORAGE at request time from cloudflare:workers.
*/
function createDepartmentHandlers(departmentSlug) {
	const GET = async (context) => {
		const { env } = await import("cloudflare:workers");
		context.params.department = departmentSlug;
		return handleGET(env.DB, context);
	};
	const POST = async (context) => {
		const { env } = await import("cloudflare:workers");
		context.params.department = departmentSlug;
		return handlePOST(env.DB, env.STORAGE, context);
	};
	const PUT = async (context) => {
		const { env } = await import("cloudflare:workers");
		context.params.department = departmentSlug;
		return handlePUT(env.DB, env.STORAGE, context);
	};
	const DELETE = async (context) => {
		const { env } = await import("cloudflare:workers");
		context.params.department = departmentSlug;
		return handleDELETE(env.DB, env.STORAGE, context);
	};
	return {
		GET,
		POST,
		PUT,
		DELETE
	};
}
async function handleGET(db, { params, locals }) {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	const rfqId = params.id;
	const deptSlug = params.department;
	if (!rfqId) return json({ error: "Missing RFQ ID" }, 400);
	if (!deptSlug) return json({ error: "Missing department" }, 400);
	const companyId = user.company_id;
	if (!companyId) return json({ error: "No company context" }, 403);
	const config = await resolveDepartmentConfig(db, companyId, deptSlug);
	if (!config) return json({ error: "Department not found" }, 404);
	const rfq = await db.prepare("SELECT id, status FROM rfqs WHERE id = ? AND company_id = ?").bind(rfqId, companyId).first();
	if (!rfq) return json({ error: "RFQ not found" }, 404);
	const { results: docs } = await db.prepare(`SELECT d.*, u.name as uploader_name
     FROM documents d
     LEFT JOIN users u ON d.uploaded_by = u.id
     WHERE d.rfq_id = ? AND d.company_id = ? AND d.source_type = ?
     ORDER BY d.created_at`).bind(rfqId, companyId, config.source_type).all();
	const allDocs = docs || [];
	const documentCount = allDocs.length;
	const isLocked = allDocs.length > 0 && allDocs[0].is_locked === 1;
	return json({
		documents: allDocs,
		validation: {
			document_count: documentCount,
			is_satisfied: documentCount >= 1,
			is_locked: isLocked
		},
		rfq_status: rfq.status
	});
}
async function handlePOST(db, storage, { params, request, locals }) {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	const rfqId = params.id;
	const deptSlug = params.department;
	if (!rfqId) return json({ error: "Missing RFQ ID" }, 400);
	if (!deptSlug) return json({ error: "Missing department" }, 400);
	const userAccessType = resolveAccessType(user);
	const companyId = user.company_id;
	if (!companyId) return json({ error: "No company context" }, 403);
	const config = await resolveDepartmentConfig(db, companyId, deptSlug);
	if (!config) return json({ error: "Department not found" }, 404);
	const isDynamicForPermCheck = await useDynamicWorkflow(db, companyId);
	if (isDynamicForPermCheck) {
		const hasTaskForDept = await db.prepare(`SELECT dt.id FROM rfq_department_tasks dt
       JOIN departments d ON dt.department_id = d.id
       WHERE dt.rfq_id = ? AND dt.company_id = ? AND dt.assigned_to = ?
         AND LOWER(REPLACE(d.department_name, ' ', '_')) = ?
         AND dt.status NOT IN ('completed', 'rejected')`).bind(rfqId, companyId, user.id, config.access_type).first();
		let isSequentialStepOwner = false;
		if (!hasTaskForDept) try {
			const stepOwnerCheck = await db.prepare(`SELECT wts.department_name, wts.is_parallel
           FROM workflow_instances wi
           JOIN workflow_template_steps wts ON wi.current_step_id = wts.id
           WHERE wi.rfq_id = ? AND wi.company_id = ? AND wi.status = 'active'
           LIMIT 1`).bind(rfqId, companyId).first();
			if (stepOwnerCheck && stepOwnerCheck.is_parallel === 0) {
				const stepAccessType = stepOwnerCheck.department_name.toLowerCase().replace(/\s+/g, "_");
				const stepCanonical = resolveCanonicalAccessType(stepOwnerCheck.department_name);
				if (userAccessType === stepAccessType || userAccessType === config.access_type || userAccessType === stepCanonical || CANONICAL_ACCESS_TYPE_MAP[config.access_type] && userAccessType === CANONICAL_ACCESS_TYPE_MAP[config.access_type]) isSequentialStepOwner = true;
			}
		} catch {}
		if (!hasTaskForDept && !isSequentialStepOwner && userAccessType !== "admin" && userAccessType !== "business_development") return json({ error: `Only assigned ${config.display_name} reviewers can upload documents` }, 403);
	} else if (userAccessType !== config.access_type) return json({ error: `Only ${config.display_name} can upload review documents` }, 403);
	const rfq = await db.prepare("SELECT id, status FROM rfqs WHERE id = ? AND company_id = ?").bind(rfqId, companyId).first();
	if (!rfq) return json({ error: "RFQ not found" }, 404);
	if (!isDynamicForPermCheck && rfq.status !== "parallel_review") return json({ error: `Cannot upload review documents in current status: ${rfq.status}` }, 400);
	if (isDynamicForPermCheck) {
		if (!await db.prepare(`SELECT id FROM rfq_department_tasks WHERE rfq_id = ? AND company_id = ? AND assigned_to = ? AND status NOT IN ('completed', 'rejected')`).bind(rfqId, companyId, user.id).first()) {
			let isActiveStepOwner = false;
			try {
				const stepCheck = await db.prepare(`SELECT wts.department_name, wts.is_parallel
           FROM workflow_instances wi
           JOIN workflow_template_steps wts ON wi.current_step_id = wts.id
           WHERE wi.rfq_id = ? AND wi.company_id = ? AND wi.status = 'active'
           LIMIT 1`).bind(rfqId, companyId).first();
				if (stepCheck && stepCheck.is_parallel === 0) {
					const stepAccessType = stepCheck.department_name.toLowerCase().replace(/\s+/g, "_");
					const stepCanonical2 = resolveCanonicalAccessType(stepCheck.department_name);
					if (userAccessType === stepAccessType || userAccessType === config.access_type || userAccessType === stepCanonical2 || CANONICAL_ACCESS_TYPE_MAP[config.access_type] && userAccessType === CANONICAL_ACCESS_TYPE_MAP[config.access_type]) isActiveStepOwner = true;
				}
			} catch {}
			if (!isActiveStepOwner) return json({ error: `Cannot upload documents: no active task assigned to you for this RFQ.` }, 400);
		}
	}
	if (await db.prepare(`SELECT id FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = ? AND is_locked = 1 LIMIT 1`).bind(rfqId, companyId, config.source_type).first()) return json({ error: "Review already submitted. Documents are locked." }, 403);
	const formData = await request.formData();
	const file = formData.get("file");
	const documentName = formData.get("document_name");
	const remarks = formData.get("remarks");
	if (!file) return json({ error: "No file provided" }, 400);
	if (!documentName || !documentName.trim()) return json({ error: "document_name is required" }, 400);
	if (file.size > MAX_FILE_SIZE) return json({ error: "File too large. Maximum size is 50 MB." }, 400);
	const ext = file.name.split(".").pop()?.toLowerCase() || "";
	if (!ALLOWED_EXTENSIONS.has(ext)) return json({ error: `File type .${ext} is not allowed. Allowed: ${[...ALLOWED_EXTENSIONS].join(", ")}` }, 400);
	let departmentId = null;
	if (config.dept_code.startsWith("__direct_id__")) departmentId = config.dept_code.replace("__direct_id__", "") || null;
	else if (config.dept_code === "__none__") departmentId = null;
	else departmentId = (await db.prepare(`SELECT id FROM departments WHERE company_id = ? AND department_code = ? LIMIT 1`).bind(companyId, config.dept_code).first())?.id || null;
	const ip = getClientIp(request);
	const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	const docId = crypto.randomUUID();
	const versionId = crypto.randomUUID();
	const storagePath = `docs/${companyId}/${rfqId}/${config.storage_folder}/${docId}_v1.${ext}`;
	const arrayBuf = await file.arrayBuffer();
	const hashBuf = await crypto.subtle.digest("SHA-256", arrayBuf);
	const checksum = Array.from(new Uint8Array(hashBuf)).map((b) => b.toString(16).padStart(2, "0")).join("");
	await storage.put(storagePath, arrayBuf, { httpMetadata: { contentType: file.type } });
	await db.batch([
		db.prepare(`INSERT INTO documents (id, company_id, rfq_id, department_id, category, file_name, original_name, file_extension, mime_type, file_size, checksum, storage_path, current_version, source_type, document_name, remarks, uploaded_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)`).bind(docId, companyId, rfqId, departmentId, config.source_type, file.name, file.name, ext, file.type, file.size, checksum, storagePath, config.source_type, documentName.trim(), remarks?.trim() || null, user.id, ts, ts),
		db.prepare(`INSERT INTO document_versions (id, document_id, company_id, version_number, file_size, checksum, storage_path, uploaded_by, upload_reason, linked_rfq_revision_id, created_at)
       VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?)`).bind(versionId, docId, companyId, file.size, checksum, storagePath, user.id, `${config.display_name} review: ${documentName.trim()}`, null, ts),
		db.prepare(`INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at)
       VALUES (?, ?, ?, 'uploaded', ?, ?, ?, ?)`).bind(crypto.randomUUID(), companyId, docId, JSON.stringify({
			source_type: config.source_type,
			department_id: departmentId,
			document_name: documentName.trim(),
			size: file.size
		}), user.id, ip, ts)
	]);
	return json(await db.prepare(`SELECT d.*, u.name as uploader_name
     FROM documents d LEFT JOIN users u ON d.uploaded_by = u.id
     WHERE d.id = ?`).bind(docId).first(), 201);
}
async function handlePUT(db, storage, { params, request, locals }) {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	const rfqId = params.id;
	const deptSlug = params.department;
	if (!rfqId) return json({ error: "Missing RFQ ID" }, 400);
	if (!deptSlug) return json({ error: "Missing department" }, 400);
	const userAccessType = resolveAccessType(user);
	const companyId = user.company_id;
	if (!companyId) return json({ error: "No company context" }, 403);
	const config = await resolveDepartmentConfig(db, companyId, deptSlug);
	if (!config) return json({ error: "Department not found" }, 404);
	const isDynamicForPermCheck = await useDynamicWorkflow(db, companyId);
	if (isDynamicForPermCheck) {
		if (!await db.prepare(`SELECT dt.id FROM rfq_department_tasks dt
       JOIN departments d ON dt.department_id = d.id
       WHERE dt.rfq_id = ? AND dt.company_id = ? AND dt.assigned_to = ?
         AND LOWER(REPLACE(d.department_name, ' ', '_')) = ?
         AND dt.status NOT IN ('completed', 'rejected')`).bind(rfqId, companyId, user.id, config.access_type).first() && userAccessType !== "admin" && userAccessType !== "business_development") return json({ error: `Only assigned ${config.display_name} reviewers can replace documents` }, 403);
	} else if (userAccessType !== config.access_type) return json({ error: `Only ${config.display_name} can replace review documents` }, 403);
	const rfq = await db.prepare("SELECT id, status FROM rfqs WHERE id = ? AND company_id = ?").bind(rfqId, companyId).first();
	if (!rfq) return json({ error: "RFQ not found" }, 404);
	if (!isDynamicForPermCheck && rfq.status !== "parallel_review") return json({ error: `Cannot replace review documents in current status: ${rfq.status}` }, 400);
	if (isDynamicForPermCheck) {
		if (!await db.prepare(`SELECT id FROM rfq_department_tasks WHERE rfq_id = ? AND company_id = ? AND assigned_to = ? AND status NOT IN ('completed', 'rejected')`).bind(rfqId, companyId, user.id).first()) return json({ error: `Cannot replace review documents: no active task assigned to you for this RFQ.` }, 400);
	}
	if (await db.prepare(`SELECT id FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = ? AND is_locked = 1 LIMIT 1`).bind(rfqId, companyId, config.source_type).first()) return json({ error: "Cannot replace a locked document. Review already submitted." }, 403);
	const formData = await request.formData();
	const file = formData.get("file");
	const documentId = formData.get("document_id");
	const documentName = formData.get("document_name");
	const remarks = formData.get("remarks");
	if (!documentId) return json({ error: "document_id is required" }, 400);
	const doc = await db.prepare(`SELECT * FROM documents WHERE id = ? AND rfq_id = ? AND company_id = ? AND source_type = ?`).bind(documentId, rfqId, companyId, config.source_type).first();
	if (!doc) return json({ error: "Document not found" }, 404);
	if (doc.is_locked) return json({ error: "Cannot replace a locked document. Review already submitted." }, 403);
	const ip = getClientIp(request);
	const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	if (file) {
		if (file.size > MAX_FILE_SIZE) return json({ error: "File too large. Maximum size is 50 MB." }, 400);
		const ext = file.name.split(".").pop()?.toLowerCase() || "";
		if (!ALLOWED_EXTENSIONS.has(ext)) return json({ error: `File type .${ext} is not allowed.` }, 400);
		const nextVersion = doc.current_version + 1;
		const versionId = crypto.randomUUID();
		const storagePath = `docs/${companyId}/${rfqId}/${config.storage_folder}/${documentId}_v${nextVersion}.${ext}`;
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
async function handleDELETE(db, storage, { params, request, locals }) {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	const rfqId = params.id;
	const deptSlug = params.department;
	if (!rfqId) return json({ error: "Missing RFQ ID" }, 400);
	if (!deptSlug) return json({ error: "Missing department" }, 400);
	const userAccessType = resolveAccessType(user);
	const companyId = user.company_id;
	if (!companyId) return json({ error: "No company context" }, 403);
	const config = await resolveDepartmentConfig(db, companyId, deptSlug);
	if (!config) return json({ error: "Department not found" }, 404);
	const isDynamicForPermCheck = await useDynamicWorkflow(db, companyId);
	if (isDynamicForPermCheck) {
		if (!await db.prepare(`SELECT dt.id FROM rfq_department_tasks dt
       JOIN departments d ON dt.department_id = d.id
       WHERE dt.rfq_id = ? AND dt.company_id = ? AND dt.assigned_to = ?
         AND LOWER(REPLACE(d.department_name, ' ', '_')) = ?
         AND dt.status NOT IN ('completed', 'rejected')`).bind(rfqId, companyId, user.id, config.access_type).first() && userAccessType !== "admin" && userAccessType !== "business_development") return json({ error: `Only assigned ${config.display_name} reviewers can delete documents` }, 403);
	} else if (userAccessType !== config.access_type) return json({ error: `Only ${config.display_name} can delete review documents` }, 403);
	const rfq = await db.prepare("SELECT id, status FROM rfqs WHERE id = ? AND company_id = ?").bind(rfqId, companyId).first();
	if (!rfq) return json({ error: "RFQ not found" }, 404);
	if (!isDynamicForPermCheck && rfq.status !== "parallel_review") return json({ error: `Cannot delete review documents in current status: ${rfq.status}` }, 400);
	if (isDynamicForPermCheck) {
		if (!await db.prepare(`SELECT id FROM rfq_department_tasks WHERE rfq_id = ? AND company_id = ? AND assigned_to = ? AND status NOT IN ('completed', 'rejected')`).bind(rfqId, companyId, user.id).first()) return json({ error: `Cannot delete review documents: no active task assigned to you for this RFQ.` }, 400);
	}
	if (await db.prepare(`SELECT id FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = ? AND is_locked = 1 LIMIT 1`).bind(rfqId, companyId, config.source_type).first()) return json({ error: "Cannot delete a locked document. Review already submitted." }, 403);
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
	if (doc.is_locked) return json({ error: "Cannot delete a locked document. Review already submitted." }, 403);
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
function json(data, status = 200) {
	return new Response(JSON.stringify(data), {
		status,
		headers: { "Content-Type": "application/json" }
	});
}
//#endregion
export { createDepartmentHandlers as t };
