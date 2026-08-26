globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
//#region src/lib/documents/service.ts
var service_exports = /* @__PURE__ */ __exportAll({
	DOWNLOAD_ALLOWED_ROLES: () => DOWNLOAD_ALLOWED_ROLES,
	PREVIEWABLE_TYPES: () => PREVIEWABLE_TYPES,
	canDownload: () => canDownload,
	deleteDocument: () => deleteDocument,
	downloadDocument: () => downloadDocument,
	getActivityDocumentCounts: () => getActivityDocumentCounts,
	getDocumentDetail: () => getDocumentDetail,
	getDocumentMetrics: () => getDocumentMetrics,
	getProjectDocumentCount: () => getProjectDocumentCount,
	getVersionHistory: () => getVersionHistory,
	isPreviewable: () => isPreviewable,
	logPreview: () => logPreview,
	searchDocuments: () => searchDocuments,
	uploadDocument: () => uploadDocument
});
var PREVIEWABLE_TYPES = [
	"application/pdf",
	"image/png",
	"image/jpeg",
	"image/jpg",
	"text/plain"
];
var DOWNLOAD_ALLOWED_ROLES = [
	"management",
	"admin",
	"super_admin",
	"owner",
	"business_development",
	"product_development",
	"manufacturing_engineering",
	"tool_engineering",
	"material",
	"sourcing",
	"customer_pricing"
];
function canDownload(userRole) {
	return DOWNLOAD_ALLOWED_ROLES.includes(userRole);
}
function isPreviewable(mimeType) {
	return PREVIEWABLE_TYPES.includes(mimeType);
}
async function uploadDocument(db, storage, file, input, userId, companyId, ip) {
	const docId = crypto.randomUUID();
	const versionId = crypto.randomUUID();
	const ext = file.name.split(".").pop()?.toLowerCase() || "";
	const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	const scope = input.activity_id ? `activity/${input.activity_id}` : input.project_id ? `project/${input.project_id}` : input.rfq_id ? input.rfq_id : "_general";
	const storagePath = `docs/${companyId}/${scope}/${docId}_v1.${ext}`;
	const arrayBuf = await file.arrayBuffer();
	const hashBuf = await crypto.subtle.digest("SHA-256", arrayBuf);
	const checksum = Array.from(new Uint8Array(hashBuf)).map((b) => b.toString(16).padStart(2, "0")).join("");
	let existing = null;
	if (input.rfq_id) existing = await db.prepare(`SELECT id, current_version FROM documents WHERE company_id = ? AND rfq_id = ? AND original_name = ? AND is_locked = 0`).bind(companyId, input.rfq_id, file.name).first();
	else if (input.activity_id) existing = await db.prepare(`SELECT id, current_version FROM documents WHERE company_id = ? AND activity_id = ? AND original_name = ? AND is_locked = 0`).bind(companyId, input.activity_id, file.name).first();
	else if (input.project_id) existing = await db.prepare(`SELECT id, current_version FROM documents WHERE company_id = ? AND project_id = ? AND activity_id IS NULL AND original_name = ? AND is_locked = 0`).bind(companyId, input.project_id, file.name).first();
	if (existing) {
		const maxVer = await db.prepare(`SELECT COALESCE(MAX(version_number), 0) as max_ver FROM document_versions WHERE document_id = ? AND company_id = ?`).bind(existing.id, companyId).first();
		const nextVersion = Math.max(existing.current_version, maxVer?.max_ver || 0) + 1;
		const versionPath = `docs/${companyId}/${scope}/${existing.id}_v${nextVersion}.${ext}`;
		await storage.put(versionPath, arrayBuf, { httpMetadata: { contentType: file.type } });
		await db.batch([
			db.prepare(`UPDATE documents SET current_version = ?, file_size = ?, checksum = ?, storage_path = ?, updated_at = ? WHERE id = ?`).bind(nextVersion, file.size, checksum, versionPath, ts, existing.id),
			db.prepare(`INSERT INTO document_versions (id, document_id, company_id, version_number, file_size, checksum, storage_path, uploaded_by, upload_reason, linked_rfq_revision_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(versionId, existing.id, companyId, nextVersion, file.size, checksum, versionPath, userId, input.upload_reason || null, input.linked_rfq_revision_id || null, ts),
			db.prepare(`INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at) VALUES (?, ?, ?, 'version_created', ?, ?, ?, ?)`).bind(crypto.randomUUID(), companyId, existing.id, JSON.stringify({
				version: nextVersion,
				reason: input.upload_reason
			}), userId, ip, ts)
		]);
		return {
			document_id: existing.id,
			version: nextVersion,
			storage_path: versionPath
		};
	}
	await storage.put(storagePath, arrayBuf, { httpMetadata: { contentType: file.type } });
	await db.batch([
		db.prepare(`INSERT INTO documents (id, company_id, rfq_id, revision_id, department_id, project_id, activity_id, category, file_name, original_name, file_extension, mime_type, file_size, checksum, storage_path, current_version, uploaded_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`).bind(docId, companyId, input.rfq_id || null, input.revision_id || null, input.department_id || null, input.project_id || null, input.activity_id || null, input.category, `${file.name}`, file.name, ext, file.type, file.size, checksum, storagePath, userId, ts, ts),
		db.prepare(`INSERT INTO document_versions (id, document_id, company_id, version_number, file_size, checksum, storage_path, uploaded_by, upload_reason, linked_rfq_revision_id, created_at) VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?)`).bind(versionId, docId, companyId, file.size, checksum, storagePath, userId, input.upload_reason || null, input.linked_rfq_revision_id || null, ts),
		db.prepare(`INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at) VALUES (?, ?, ?, 'uploaded', ?, ?, ?, ?)`).bind(crypto.randomUUID(), companyId, docId, JSON.stringify({
			category: input.category,
			size: file.size,
			project_id: input.project_id || null,
			activity_id: input.activity_id || null
		}), userId, ip, ts)
	]);
	return {
		document_id: docId,
		version: 1,
		storage_path: storagePath
	};
}
async function downloadDocument(db, storage, documentId, userId, userRole, companyId, ip, versionNumber) {
	if (!canDownload(userRole)) return { error: "Download restricted to Management and Admin only." };
	const doc = await db.prepare(`SELECT * FROM documents WHERE id = ? AND company_id = ?`).bind(documentId, companyId).first();
	if (!doc) return { error: "Document not found." };
	const version = versionNumber || doc.current_version;
	const path = (await db.prepare(`SELECT storage_path FROM document_versions WHERE document_id = ? AND version_number = ?`).bind(documentId, version).first())?.storage_path || doc.storage_path;
	const obj = await storage.get(path);
	if (!obj) return { error: "File not found in storage." };
	const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	await db.batch([db.prepare(`INSERT INTO document_downloads (id, company_id, document_id, version_number, downloaded_by, ip_address, downloaded_at) VALUES (?, ?, ?, ?, ?, ?, ?)`).bind(crypto.randomUUID(), companyId, documentId, version, userId, ip, ts), db.prepare(`INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at) VALUES (?, ?, ?, 'downloaded', ?, ?, ?, ?)`).bind(crypto.randomUUID(), companyId, documentId, JSON.stringify({
		version,
		user_role: userRole
	}), userId, ip, ts)]);
	return {
		stream: obj.body,
		fileName: doc.original_name,
		mimeType: doc.mime_type
	};
}
async function searchDocuments(db, filters) {
	let where = "WHERE d.company_id = ?";
	const params = [filters.company_id];
	if (filters.rfq_id) {
		where += " AND d.rfq_id = ?";
		params.push(filters.rfq_id);
	}
	if (filters.project_id) {
		where += " AND d.project_id = ?";
		params.push(filters.project_id);
	}
	if (filters.activity_id) {
		where += " AND d.activity_id = ?";
		params.push(filters.activity_id);
	}
	if (filters.category) {
		where += " AND d.category = ?";
		params.push(filters.category);
	}
	if (filters.department_id) {
		where += " AND d.department_id = ?";
		params.push(filters.department_id);
	}
	if (filters.revision_id) {
		where += " AND d.revision_id = ?";
		params.push(filters.revision_id);
	}
	if (filters.uploaded_by) {
		where += " AND d.uploaded_by = ?";
		params.push(filters.uploaded_by);
	}
	if (filters.search) {
		where += " AND (d.file_name LIKE ? OR d.original_name LIKE ?)";
		params.push(`%${filters.search}%`, `%${filters.search}%`);
	}
	if (filters.customer_id) {
		where += " AND d.rfq_id IN (SELECT id FROM rfqs WHERE customer_id = ?)";
		params.push(filters.customer_id);
	}
	const page = filters.page || 1;
	const limit = filters.limit || 20;
	const offset = (page - 1) * limit;
	const [countResult, dataResult] = await Promise.all([db.prepare(`SELECT COUNT(*) as total FROM documents d ${where}`).bind(...params).first(), db.prepare(`SELECT d.*, u.name as uploader_name FROM documents d JOIN users u ON d.uploaded_by = u.id ${where} ORDER BY d.created_at DESC LIMIT ? OFFSET ?`).bind(...params, limit, offset).all()]);
	return {
		documents: dataResult.results || [],
		total: countResult?.total || 0
	};
}
async function getVersionHistory(db, documentId, companyId) {
	const { results } = await db.prepare(`SELECT dv.*, u.name as uploader_name FROM document_versions dv JOIN users u ON dv.uploaded_by = u.id WHERE dv.document_id = ? AND dv.company_id = ? ORDER BY dv.version_number DESC`).bind(documentId, companyId).all();
	return results || [];
}
async function getDocumentMetrics(db, companyId) {
	const [total, storage, recent, byCategory] = await Promise.all([
		db.prepare(`SELECT COUNT(*) as cnt FROM documents WHERE company_id = ?`).bind(companyId).first(),
		db.prepare(`SELECT COALESCE(SUM(file_size),0) as bytes FROM documents WHERE company_id = ?`).bind(companyId).first(),
		db.prepare(`SELECT d.id, d.original_name, d.category, d.current_version, d.created_at, u.name as uploader FROM documents d JOIN users u ON d.uploaded_by = u.id WHERE d.company_id = ? ORDER BY d.created_at DESC LIMIT 10`).bind(companyId).all(),
		db.prepare(`SELECT category, COUNT(*) as cnt FROM documents WHERE company_id = ? GROUP BY category ORDER BY cnt DESC`).bind(companyId).all()
	]);
	return {
		total_files: total?.cnt || 0,
		storage_bytes: storage?.bytes || 0,
		storage_display: formatBytes(storage?.bytes || 0),
		recent_uploads: recent.results || [],
		by_category: byCategory.results || []
	};
}
function formatBytes(bytes) {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
	if (bytes < 1073741824) return `${(bytes / 1048576).toFixed(1)} MB`;
	return `${(bytes / 1073741824).toFixed(2)} GB`;
}
/**
* Delete a document and all its versions from storage and database.
* Only admin/management can delete. Logs the action in document_activity_logs.
*/
async function deleteDocument(db, storage, documentId, userId, userRole, companyId, ip) {
	if (!["admin", "management"].includes(userRole)) return {
		success: false,
		error: "Delete restricted to Admin and Management only."
	};
	const doc = await db.prepare(`SELECT * FROM documents WHERE id = ? AND company_id = ?`).bind(documentId, companyId).first();
	if (!doc) return {
		success: false,
		error: "Document not found."
	};
	const { results: versions } = await db.prepare(`SELECT storage_path FROM document_versions WHERE document_id = ? AND company_id = ?`).bind(documentId, companyId).all();
	const deletePaths = (versions || []).map((v) => v.storage_path).filter(Boolean);
	if (doc.storage_path && !deletePaths.includes(doc.storage_path)) deletePaths.push(doc.storage_path);
	for (const path of deletePaths) try {
		await storage.delete(path);
	} catch {}
	const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	await db.prepare(`INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at) VALUES (?, ?, ?, 'deleted', ?, ?, ?, ?)`).bind(crypto.randomUUID(), companyId, documentId, JSON.stringify({
		file_name: doc.original_name,
		category: doc.category,
		versions: doc.current_version
	}), userId, ip, ts).run();
	await db.batch([
		db.prepare(`DELETE FROM document_tags WHERE document_id = ? AND company_id = ?`).bind(documentId, companyId),
		db.prepare(`DELETE FROM document_approvals WHERE document_id = ? AND company_id = ?`).bind(documentId, companyId),
		db.prepare(`DELETE FROM document_downloads WHERE document_id = ? AND company_id = ?`).bind(documentId, companyId),
		db.prepare(`DELETE FROM document_versions WHERE document_id = ? AND company_id = ?`).bind(documentId, companyId),
		db.prepare(`DELETE FROM documents WHERE id = ? AND company_id = ?`).bind(documentId, companyId)
	]);
	return { success: true };
}
/**
* Get document count for a specific project (project-level only, excludes activity documents).
*/
async function getProjectDocumentCount(db, companyId, projectId) {
	return (await db.prepare(`SELECT COUNT(*) as cnt FROM documents WHERE company_id = ? AND project_id = ? AND activity_id IS NULL`).bind(companyId, projectId).first())?.cnt || 0;
}
/**
* Get document counts for multiple activities in a single query (batch).
* Returns a map of activity_id → document count.
*/
async function getActivityDocumentCounts(db, companyId, activityIds) {
	if (activityIds.length === 0) return {};
	const placeholders = activityIds.map(() => "?").join(",");
	const { results } = await db.prepare(`SELECT activity_id, COUNT(*) as cnt FROM documents WHERE company_id = ? AND activity_id IN (${placeholders}) GROUP BY activity_id`).bind(companyId, ...activityIds).all();
	const counts = {};
	for (const id of activityIds) counts[id] = 0;
	for (const row of results || []) counts[row.activity_id] = row.cnt;
	return counts;
}
/**
* Get a single document's metadata for preview purposes.
*/
async function getDocumentDetail(db, documentId, companyId) {
	return await db.prepare(`SELECT * FROM documents WHERE id = ? AND company_id = ?`).bind(documentId, companyId).first();
}
/**
* Record a preview action in the audit log.
*/
async function logPreview(db, documentId, userId, companyId, ip) {
	const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
	await db.prepare(`INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at) VALUES (?, ?, ?, 'previewed', ?, ?, ?, ?)`).bind(crypto.randomUUID(), companyId, documentId, JSON.stringify({ user_id: userId }), userId, ip, ts).run();
}
//#endregion
export { getDocumentDetail as a, getVersionHistory as c, searchDocuments as d, service_exports as f, getActivityDocumentCounts as i, isPreviewable as l, deleteDocument as n, getDocumentMetrics as o, uploadDocument as p, downloadDocument as r, getProjectDocumentCount as s, canDownload as t, logPreview as u };
