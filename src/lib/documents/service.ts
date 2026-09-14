/**
 * MfgCal Document Management & Engineering Data Control v1.0
 * Versioned, secure, revision-linked, audit-logged.
 */

// ============================================================
// TYPES
// ============================================================

export const FILE_CATEGORIES = [
  'customer_rfq', '2d_drawing', '3d_model', 'step_file', 'pdf_drawing',
  'customer_specification', 'technical_requirement', 'material_specification',
  'manufacturing_feasibility', 'tool_feasibility', 'material_feasibility',
  'supplier_quote', 'cost_sheet', 'management_approval', 'customer_quotation',
  'contract', 'nda', 'approval_attachment', 'chat_attachment',
  'activity_format', 'other',
] as const;

export type FileCategory = typeof FILE_CATEGORIES[number];

export type ApprovalStatus = 'none' | 'draft' | 'under_review' | 'approved' | 'obsolete';

export const PREVIEWABLE_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg', 'text/plain'];

export const DOWNLOAD_ALLOWED_ROLES = ['management', 'admin', 'super_admin', 'owner', 'business_development', 'product_development', 'manufacturing_engineering', 'tool_engineering', 'material', 'sourcing', 'customer_pricing'] as const;

export interface UploadInput {
  rfq_id?: string;
  revision_id?: string;
  department_id?: string;
  project_id?: string;
  activity_id?: string;
  category: FileCategory;
  upload_reason?: string;
  linked_rfq_revision_id?: string;
}

export interface DocumentRecord {
  id: string;
  rfq_id: string | null;
  project_id: string | null;
  activity_id: string | null;
  category: FileCategory;
  file_name: string;
  original_name: string;
  file_extension: string;
  mime_type: string;
  file_size: number;
  current_version: number;
  approval_status: ApprovalStatus;
  is_locked: number;
  uploaded_by: string;
  created_at: string;
}

export interface DocumentVersion {
  id: string;
  version_number: number;
  file_size: number;
  uploaded_by: string;
  upload_reason: string | null;
  linked_rfq_revision_id: string | null;
  created_at: string;
}

export interface SearchFilters {
  company_id: string;
  search?: string;
  rfq_id?: string;
  project_id?: string;
  activity_id?: string;
  customer_id?: string;
  category?: string;
  department_id?: string;
  revision_id?: string;
  uploaded_by?: string;
  page?: number;
  limit?: number;
}

// ============================================================
// SECURITY CHECK
// ============================================================

export function canDownload(userRole: string): boolean {
  return DOWNLOAD_ALLOWED_ROLES.includes(userRole as any);
}

export function canUpload(userRole: string): boolean {
  return userRole !== 'viewer';
}

export function isPreviewable(mimeType: string): boolean {
  return PREVIEWABLE_TYPES.includes(mimeType);
}

// ============================================================
// UPLOAD (with versioning)
// ============================================================

export async function uploadDocument(
  db: D1Database, storage: R2Bucket,
  file: File, input: UploadInput,
  userId: string, companyId: string, ip: string
): Promise<{ document_id: string; version: number; storage_path: string }> {
  const docId = crypto.randomUUID();
  const versionId = crypto.randomUUID();
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);

  // Determine storage scope: rfq, project, activity, or general
  const scope = input.activity_id ? `activity/${input.activity_id}` :
                input.project_id ? `project/${input.project_id}` :
                input.rfq_id ? input.rfq_id : '_general';

  // Generate unique storage path (never overwrite)
  const storagePath = `docs/${companyId}/${scope}/${docId}_v1.${ext}`;

  // Compute checksum
  const arrayBuf = await file.arrayBuffer();
  const hashBuf = await crypto.subtle.digest('SHA-256', arrayBuf);
  const checksum = Array.from(new Uint8Array(hashBuf)).map(b => b.toString(16).padStart(2, '0')).join('');

  // Check if this is a new version of existing file (same name + same scope)
  let existing: { id: string; current_version: number } | null = null;
  if (input.rfq_id) {
    existing = await db.prepare(
      `SELECT id, current_version FROM documents WHERE company_id = ? AND rfq_id = ? AND original_name = ? AND is_locked = 0`
    ).bind(companyId, input.rfq_id, file.name).first<{ id: string; current_version: number }>();
  } else if (input.activity_id) {
    existing = await db.prepare(
      `SELECT id, current_version FROM documents WHERE company_id = ? AND activity_id = ? AND original_name = ? AND is_locked = 0`
    ).bind(companyId, input.activity_id, file.name).first<{ id: string; current_version: number }>();
  } else if (input.project_id) {
    existing = await db.prepare(
      `SELECT id, current_version FROM documents WHERE company_id = ? AND project_id = ? AND activity_id IS NULL AND original_name = ? AND is_locked = 0`
    ).bind(companyId, input.project_id, file.name).first<{ id: string; current_version: number }>();
  }

  if (existing) {
    // New version of existing document — get actual max version from versions table to avoid UNIQUE constraint issues
    const maxVer = await db.prepare(
      `SELECT COALESCE(MAX(version_number), 0) as max_ver FROM document_versions WHERE document_id = ? AND company_id = ?`
    ).bind(existing.id, companyId).first<{ max_ver: number }>();
    const nextVersion = Math.max(existing.current_version, maxVer?.max_ver || 0) + 1;
    const versionPath = `docs/${companyId}/${scope}/${existing.id}_v${nextVersion}.${ext}`;

    await storage.put(versionPath, arrayBuf, { httpMetadata: { contentType: file.type } });

    await db.batch([
      db.prepare(`UPDATE documents SET current_version = ?, file_size = ?, checksum = ?, storage_path = ?, updated_at = ? WHERE id = ?`)
        .bind(nextVersion, file.size, checksum, versionPath, ts, existing.id),
      db.prepare(`INSERT INTO document_versions (id, document_id, company_id, version_number, file_size, checksum, storage_path, uploaded_by, upload_reason, linked_rfq_revision_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(versionId, existing.id, companyId, nextVersion, file.size, checksum, versionPath, userId, input.upload_reason || null, input.linked_rfq_revision_id || null, ts),
      db.prepare(`INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at) VALUES (?, ?, ?, 'version_created', ?, ?, ?, ?)`)
        .bind(crypto.randomUUID(), companyId, existing.id, JSON.stringify({ version: nextVersion, reason: input.upload_reason }), userId, ip, ts),
    ]);

    return { document_id: existing.id, version: nextVersion, storage_path: versionPath };
  }

  // New document
  await storage.put(storagePath, arrayBuf, { httpMetadata: { contentType: file.type } });

  await db.batch([
    db.prepare(`INSERT INTO documents (id, company_id, rfq_id, revision_id, department_id, project_id, activity_id, category, file_name, original_name, file_extension, mime_type, file_size, checksum, storage_path, current_version, uploaded_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`)
      .bind(docId, companyId, input.rfq_id || null, input.revision_id || null, input.department_id || null, input.project_id || null, input.activity_id || null, input.category, `${file.name}`, file.name, ext, file.type, file.size, checksum, storagePath, userId, ts, ts),
    db.prepare(`INSERT INTO document_versions (id, document_id, company_id, version_number, file_size, checksum, storage_path, uploaded_by, upload_reason, linked_rfq_revision_id, created_at) VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(versionId, docId, companyId, file.size, checksum, storagePath, userId, input.upload_reason || null, input.linked_rfq_revision_id || null, ts),
    db.prepare(`INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at) VALUES (?, ?, ?, 'uploaded', ?, ?, ?, ?)`)
      .bind(crypto.randomUUID(), companyId, docId, JSON.stringify({ category: input.category, size: file.size, project_id: input.project_id || null, activity_id: input.activity_id || null }), userId, ip, ts),
  ]);

  return { document_id: docId, version: 1, storage_path: storagePath };
}

// ============================================================
// DOWNLOAD (with audit)
// ============================================================

export async function downloadDocument(
  db: D1Database, storage: R2Bucket,
  documentId: string, userId: string, userRole: string, companyId: string, ip: string,
  versionNumber?: number
): Promise<{ stream: ReadableStream; fileName: string; mimeType: string } | { error: string }> {
  if (!canDownload(userRole)) return { error: 'Download restricted to Management and Admin only.' };

  const doc = await db.prepare(`SELECT * FROM documents WHERE id = ? AND company_id = ?`).bind(documentId, companyId).first<any>();
  if (!doc) return { error: 'Document not found.' };

  const version = versionNumber || doc.current_version;
  const ver = await db.prepare(`SELECT storage_path FROM document_versions WHERE document_id = ? AND version_number = ?`).bind(documentId, version).first<{ storage_path: string }>();
  const path = ver?.storage_path || doc.storage_path;

  const obj = await storage.get(path);
  if (!obj) return { error: 'File not found in storage.' };

  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
  await db.batch([
    db.prepare(`INSERT INTO document_downloads (id, company_id, document_id, version_number, downloaded_by, ip_address, downloaded_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .bind(crypto.randomUUID(), companyId, documentId, version, userId, ip, ts),
    db.prepare(`INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at) VALUES (?, ?, ?, 'downloaded', ?, ?, ?, ?)`)
      .bind(crypto.randomUUID(), companyId, documentId, JSON.stringify({ version, user_role: userRole }), userId, ip, ts),
  ]);

  return { stream: obj.body as unknown as ReadableStream, fileName: doc.original_name, mimeType: doc.mime_type };
}

// ============================================================
// SEARCH
// ============================================================

export async function searchDocuments(db: D1Database, filters: SearchFilters): Promise<{ documents: any[]; total: number }> {
  let where = 'WHERE d.company_id = ?';
  const params: any[] = [filters.company_id];

  if (filters.rfq_id) { where += ' AND d.rfq_id = ?'; params.push(filters.rfq_id); }
  if (filters.project_id) { where += ' AND d.project_id = ?'; params.push(filters.project_id); }
  if (filters.activity_id) { where += ' AND d.activity_id = ?'; params.push(filters.activity_id); }
  if (filters.category) { where += ' AND d.category = ?'; params.push(filters.category); }
  if (filters.department_id) { where += ' AND d.department_id = ?'; params.push(filters.department_id); }
  if (filters.revision_id) { where += ' AND d.revision_id = ?'; params.push(filters.revision_id); }
  if (filters.uploaded_by) { where += ' AND d.uploaded_by = ?'; params.push(filters.uploaded_by); }
  if (filters.search) {
    where += ' AND (d.file_name LIKE ? OR d.original_name LIKE ?)';
    params.push(`%${filters.search}%`, `%${filters.search}%`);
  }
  if (filters.customer_id) {
    where += ' AND d.rfq_id IN (SELECT id FROM rfqs WHERE customer_id = ?)';
    params.push(filters.customer_id);
  }

  const page = filters.page || 1;
  const limit = filters.limit || 20;
  const offset = (page - 1) * limit;

  const [countResult, dataResult] = await Promise.all([
    db.prepare(`SELECT COUNT(*) as total FROM documents d ${where}`).bind(...params).first<{ total: number }>(),
    db.prepare(`SELECT d.*, u.name as uploader_name FROM documents d JOIN users u ON d.uploaded_by = u.id ${where} ORDER BY d.created_at DESC LIMIT ? OFFSET ?`).bind(...params, limit, offset).all<any>(),
  ]);

  return { documents: dataResult.results || [], total: countResult?.total || 0 };
}

// ============================================================
// VERSION HISTORY
// ============================================================

export async function getVersionHistory(db: D1Database, documentId: string, companyId: string): Promise<DocumentVersion[]> {
  const { results } = await db.prepare(
    `SELECT dv.*, u.name as uploader_name FROM document_versions dv JOIN users u ON dv.uploaded_by = u.id WHERE dv.document_id = ? AND dv.company_id = ? ORDER BY dv.version_number DESC`
  ).bind(documentId, companyId).all<any>();
  return results || [];
}

// ============================================================
// LOCK/UNLOCK (when RFQ closed)
// ============================================================

export async function lockRfqDocuments(db: D1Database, rfqId: string, companyId: string): Promise<number> {
  const result = await db.prepare(`UPDATE documents SET is_locked = 1, updated_at = datetime('now') WHERE rfq_id = ? AND company_id = ? AND is_locked = 0`).bind(rfqId, companyId).run();
  return result.meta.changes || 0;
}

export async function unlockDocument(db: D1Database, documentId: string, companyId: string, userId: string, ip: string): Promise<void> {
  await db.batch([
    db.prepare(`UPDATE documents SET is_locked = 0, updated_at = datetime('now') WHERE id = ? AND company_id = ?`).bind(documentId, companyId),
    db.prepare(`INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at) VALUES (?, ?, ?, 'unlocked', '{"admin_override":true}', ?, ?, datetime('now'))`)
      .bind(crypto.randomUUID(), companyId, documentId, userId, ip),
  ]);
}

// ============================================================
// DOCUMENT DASHBOARD METRICS
// ============================================================

export async function getDocumentMetrics(db: D1Database, companyId: string) {
  const [total, storage, recent, byCategory] = await Promise.all([
    db.prepare(`SELECT COUNT(*) as cnt FROM documents WHERE company_id = ?`).bind(companyId).first<{cnt:number}>(),
    db.prepare(`SELECT COALESCE(SUM(file_size),0) as bytes FROM documents WHERE company_id = ?`).bind(companyId).first<{bytes:number}>(),
    db.prepare(`SELECT d.id, d.original_name, d.category, d.current_version, d.created_at, u.name as uploader FROM documents d JOIN users u ON d.uploaded_by = u.id WHERE d.company_id = ? ORDER BY d.created_at DESC LIMIT 10`).bind(companyId).all<any>(),
    db.prepare(`SELECT category, COUNT(*) as cnt FROM documents WHERE company_id = ? GROUP BY category ORDER BY cnt DESC`).bind(companyId).all<any>(),
  ]);

  return {
    total_files: total?.cnt || 0,
    storage_bytes: storage?.bytes || 0,
    storage_display: formatBytes(storage?.bytes || 0),
    recent_uploads: recent.results || [],
    by_category: byCategory.results || [],
  };
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1073741824) return `${(bytes / 1048576).toFixed(1)} MB`;
  return `${(bytes / 1073741824).toFixed(2)} GB`;
}

// ============================================================
// DELETE (with audit + permission check)
// ============================================================

/**
 * Delete a document and all its versions from storage and database.
 * Only admin/management can delete. Logs the action in document_activity_logs.
 */
export async function deleteDocument(
  db: D1Database, storage: R2Bucket,
  documentId: string, userId: string, userRole: string, companyId: string, ip: string
): Promise<{ success: boolean; error?: string }> {
  // Permission check: only admin and management can delete
  if (!['admin', 'management'].includes(userRole)) {
    return { success: false, error: 'Delete restricted to Admin and Management only.' };
  }

  const doc = await db.prepare(`SELECT * FROM documents WHERE id = ? AND company_id = ?`).bind(documentId, companyId).first<any>();
  if (!doc) return { success: false, error: 'Document not found.' };

  // Get all versions for storage cleanup
  const { results: versions } = await db.prepare(
    `SELECT storage_path FROM document_versions WHERE document_id = ? AND company_id = ?`
  ).bind(documentId, companyId).all<{ storage_path: string }>();

  // Delete from R2 storage (all versions)
  const deletePaths = (versions || []).map(v => v.storage_path).filter(Boolean);
  if (doc.storage_path && !deletePaths.includes(doc.storage_path)) {
    deletePaths.push(doc.storage_path);
  }
  for (const path of deletePaths) {
    try { await storage.delete(path); } catch { /* best effort */ }
  }

  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);

  // Log deletion before removing the record
  await db.prepare(
    `INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at) VALUES (?, ?, ?, 'deleted', ?, ?, ?, ?)`
  ).bind(crypto.randomUUID(), companyId, documentId, JSON.stringify({ file_name: doc.original_name, category: doc.category, versions: doc.current_version }), userId, ip, ts).run();

  // Delete database records (cascading: versions, downloads, approvals, tags via FK)
  await db.batch([
    db.prepare(`DELETE FROM document_tags WHERE document_id = ? AND company_id = ?`).bind(documentId, companyId),
    db.prepare(`DELETE FROM document_approvals WHERE document_id = ? AND company_id = ?`).bind(documentId, companyId),
    db.prepare(`DELETE FROM document_downloads WHERE document_id = ? AND company_id = ?`).bind(documentId, companyId),
    db.prepare(`DELETE FROM document_versions WHERE document_id = ? AND company_id = ?`).bind(documentId, companyId),
    db.prepare(`DELETE FROM documents WHERE id = ? AND company_id = ?`).bind(documentId, companyId),
  ]);

  return { success: true };
}

// ============================================================
// DOCUMENT COUNTS (for project/activity display)
// ============================================================

/**
 * Get document count for a specific project (project-level only, excludes activity documents).
 */
export async function getProjectDocumentCount(db: D1Database, companyId: string, projectId: string): Promise<number> {
  const result = await db.prepare(
    `SELECT COUNT(*) as cnt FROM documents WHERE company_id = ? AND project_id = ? AND activity_id IS NULL`
  ).bind(companyId, projectId).first<{ cnt: number }>();
  return result?.cnt || 0;
}

/**
 * Get document counts for multiple activities in a single query (batch).
 * Returns a map of activity_id → document count.
 */
export async function getActivityDocumentCounts(
  db: D1Database, companyId: string, activityIds: string[]
): Promise<Record<string, number>> {
  if (activityIds.length === 0) return {};

  const placeholders = activityIds.map(() => '?').join(',');
  const { results } = await db.prepare(
    `SELECT activity_id, COUNT(*) as cnt FROM documents WHERE company_id = ? AND activity_id IN (${placeholders}) GROUP BY activity_id`
  ).bind(companyId, ...activityIds).all<{ activity_id: string; cnt: number }>();

  const counts: Record<string, number> = {};
  for (const id of activityIds) counts[id] = 0;
  for (const row of results || []) {
    counts[row.activity_id] = row.cnt;
  }
  return counts;
}

/**
 * Get a single document's metadata for preview purposes.
 */
export async function getDocumentDetail(
  db: D1Database, documentId: string, companyId: string
): Promise<DocumentRecord | null> {
  return await db.prepare(
    `SELECT * FROM documents WHERE id = ? AND company_id = ?`
  ).bind(documentId, companyId).first<DocumentRecord>();
}

/**
 * Record a preview action in the audit log.
 */
export async function logPreview(
  db: D1Database, documentId: string, userId: string, companyId: string, ip: string
): Promise<void> {
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
  await db.prepare(
    `INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at) VALUES (?, ?, ?, 'previewed', ?, ?, ?, ?)`
  ).bind(crypto.randomUUID(), companyId, documentId, JSON.stringify({ user_id: userId }), userId, ip, ts).run();
}
