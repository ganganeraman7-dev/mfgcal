import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { resolveAccessType } from '../../../../../lib/rbac';
import { getClientIp } from '../../../../../lib/audit';

/**
 * Tool Engineering Review Documents API
 * 
 * TOOL ENG uploads unlimited documents during their parallel review before submission.
 * source_type = 'tool_eng_review' distinguishes these from other document types.
 * 
 * GET    - Returns Tool Engineering review documents + validation summary
 * POST   - Upload a new document (document_name + file + optional remarks)
 * PUT    - Replace an existing document (re-upload with new file or update metadata)
 * DELETE - Remove a document before submission
 * 
 * Editing permissions: Only Tool Engineering can upload/replace/delete.
 * After submission (is_locked = 1): read-only for everyone.
 * Preview/Download: All workflow participants (handled by [docId].ts).
 */

const ALLOWED_EXTENSIONS = new Set([
  'pdf', 'xlsx', 'xls', 'docx', 'doc', 'step', 'stp', 'dxf', 'dwg',
  'zip', 'rar', '7z', 'png', 'jpg', 'jpeg', 'gif', 'bmp', 'tif', 'tiff',
  'pptx', 'csv',
]);

const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB

// ─── GET ─────────────────────────────────────────────────────────────────────
// Returns Tool Engineering review documents with count + validation status

export const GET: APIRoute = async ({ params, locals }) => {
  const db = env.DB;
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  const rfqId = params.id;
  if (!rfqId) return json({ error: 'Missing RFQ ID' }, 400);

  const companyId = user.company_id;
  if (!companyId) return json({ error: 'No company context' }, 403);

  // Verify RFQ belongs to this company
  const rfq = await db.prepare('SELECT id, status FROM rfqs WHERE id = ? AND company_id = ?')
    .bind(rfqId, companyId).first<{ id: string; status: string }>();
  if (!rfq) return json({ error: 'RFQ not found' }, 404);

  // Get all tool_eng_review documents for this RFQ
  const { results: docs } = await db.prepare(
    `SELECT d.*, u.name as uploader_name
     FROM documents d
     LEFT JOIN users u ON d.uploaded_by = u.id
     WHERE d.rfq_id = ? AND d.company_id = ? AND d.source_type = 'tool_eng_review'
     ORDER BY d.created_at`
  ).bind(rfqId, companyId).all<any>();

  const allDocs = docs || [];
  const documentCount = allDocs.length;
  const isLocked = allDocs.length > 0 && allDocs[0].is_locked === 1;

  return json({
    documents: allDocs,
    validation: {
      document_count: documentCount,
      is_satisfied: documentCount >= 1,
      is_locked: isLocked,
    },
    rfq_status: rfq.status,
  });
};

// ─── POST ────────────────────────────────────────────────────────────────────
// Upload a new Tool Engineering review document

export const POST: APIRoute = async ({ params, request, locals }) => {
  const db = env.DB;
  const storage = env.STORAGE;
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  const rfqId = params.id;
  if (!rfqId) return json({ error: 'Missing RFQ ID' }, 400);

  const userAccessType = resolveAccessType(user);
  const companyId = user.company_id;
  if (!companyId) return json({ error: 'No company context' }, 403);

  // Only Tool Engineering can upload their review documents
  if (userAccessType !== 'tool_engineering') {
    return json({ error: 'Only Tool Engineering can upload review documents' }, 403);
  }

  // Verify RFQ belongs to this company
  const rfq = await db.prepare('SELECT id, status FROM rfqs WHERE id = ? AND company_id = ?')
    .bind(rfqId, companyId).first<{ id: string; status: string }>();
  if (!rfq) return json({ error: 'RFQ not found' }, 404);

  // Only allow uploads during parallel review
  if (rfq.status !== 'parallel_review') {
    return json({ error: `Cannot upload review documents in current status: ${rfq.status}` }, 400);
  }

  // Check if documents are already locked (review already submitted)
  const lockedCheck = await db.prepare(
    `SELECT id FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = 'tool_eng_review' AND is_locked = 1 LIMIT 1`
  ).bind(rfqId, companyId).first<{ id: string }>();

  if (lockedCheck) {
    return json({ error: 'Review already submitted. Documents are locked.' }, 403);
  }

  // Parse FormData
  const formData = await request.formData();
  const file = formData.get('file') as File | null;
  const documentName = formData.get('document_name') as string | null;
  const remarks = formData.get('remarks') as string | null;

  if (!file) return json({ error: 'No file provided' }, 400);
  if (!documentName || !documentName.trim()) return json({ error: 'document_name is required' }, 400);

  // Validate file size
  if (file.size > MAX_FILE_SIZE) {
    return json({ error: 'File too large. Maximum size is 50 MB.' }, 400);
  }

  // Validate file extension
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return json({ error: `File type .${ext} is not allowed. Allowed: ${[...ALLOWED_EXTENSIONS].join(', ')}` }, 400);
  }

  // Get the Tool Engineering department ID for this company
  const toolDept = await db.prepare(
    `SELECT id FROM departments WHERE company_id = ? AND department_code = 'TOOL_ENG' LIMIT 1`
  ).bind(companyId).first<{ id: string }>();

  const departmentId = toolDept?.id || null;

  const ip = getClientIp(request);
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const docId = crypto.randomUUID();
  const versionId = crypto.randomUUID();

  // Generate storage path
  const storagePath = `docs/${companyId}/${rfqId}/tool-eng-review/${docId}_v1.${ext}`;

  // Compute SHA-256 checksum
  const arrayBuf = await file.arrayBuffer();
  const hashBuf = await crypto.subtle.digest('SHA-256', arrayBuf);
  const checksum = Array.from(new Uint8Array(hashBuf)).map(b => b.toString(16).padStart(2, '0')).join('');

  // Store in R2
  await storage.put(storagePath, arrayBuf, { httpMetadata: { contentType: file.type } });

  // Insert into documents table
  await db.batch([
    db.prepare(
      `INSERT INTO documents (id, company_id, rfq_id, department_id, category, file_name, original_name, file_extension, mime_type, file_size, checksum, storage_path, current_version, source_type, document_name, remarks, uploaded_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'tool_eng_review', ?, ?, ?, ?, ?, ?, ?, 1, 'tool_eng_review', ?, ?, ?, ?, ?)`
    ).bind(
      docId, companyId, rfqId, departmentId,
      file.name, file.name, ext, file.type, file.size,
      checksum, storagePath, documentName.trim(), remarks?.trim() || null,
      user.id, ts, ts
    ),
    db.prepare(
      `INSERT INTO document_versions (id, document_id, company_id, version_number, file_size, checksum, storage_path, uploaded_by, upload_reason, linked_rfq_revision_id, created_at)
       VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      versionId, docId, companyId, file.size, checksum, storagePath,
      user.id, `Tool Eng review: ${documentName.trim()}`, null, ts
    ),
    db.prepare(
      `INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at)
       VALUES (?, ?, ?, 'uploaded', ?, ?, ?, ?)`
    ).bind(
      crypto.randomUUID(), companyId, docId,
      JSON.stringify({ source_type: 'tool_eng_review', department_id: departmentId, document_name: documentName.trim(), size: file.size }),
      user.id, ip, ts
    ),
  ]);

  // Return the created document
  const newDoc = await db.prepare(
    `SELECT d.*, u.name as uploader_name
     FROM documents d LEFT JOIN users u ON d.uploaded_by = u.id
     WHERE d.id = ?`
  ).bind(docId).first<any>();

  return json(newDoc, 201);
};

// ─── PUT ─────────────────────────────────────────────────────────────────────
// Replace an existing document (new file upload, keeps same document_id)

export const PUT: APIRoute = async ({ params, request, locals }) => {
  const db = env.DB;
  const storage = env.STORAGE;
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  const rfqId = params.id;
  if (!rfqId) return json({ error: 'Missing RFQ ID' }, 400);

  const userAccessType = resolveAccessType(user);
  const companyId = user.company_id;
  if (!companyId) return json({ error: 'No company context' }, 403);

  if (userAccessType !== 'tool_engineering') {
    return json({ error: 'Only Tool Engineering can replace review documents' }, 403);
  }

  // Parse FormData
  const formData = await request.formData();
  const file = formData.get('file') as File | null;
  const documentId = formData.get('document_id') as string | null;
  const documentName = formData.get('document_name') as string | null;
  const remarks = formData.get('remarks') as string | null;

  if (!documentId) return json({ error: 'document_id is required' }, 400);

  // Fetch existing document
  const doc = await db.prepare(
    `SELECT * FROM documents WHERE id = ? AND rfq_id = ? AND company_id = ? AND source_type = 'tool_eng_review'`
  ).bind(documentId, rfqId, companyId).first<any>();

  if (!doc) return json({ error: 'Document not found' }, 404);

  // Cannot replace locked documents
  if (doc.is_locked) {
    return json({ error: 'Cannot replace a locked document. Review already submitted.' }, 403);
  }

  const ip = getClientIp(request);
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);

  // If a new file is provided, replace the file
  if (file) {
    if (file.size > MAX_FILE_SIZE) {
      return json({ error: 'File too large. Maximum size is 50 MB.' }, 400);
    }

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return json({ error: `File type .${ext} is not allowed.` }, 400);
    }

    const nextVersion = doc.current_version + 1;
    const versionId = crypto.randomUUID();
    const storagePath = `docs/${companyId}/${rfqId}/tool-eng-review/${documentId}_v${nextVersion}.${ext}`;

    const arrayBuf = await file.arrayBuffer();
    const hashBuf = await crypto.subtle.digest('SHA-256', arrayBuf);
    const checksum = Array.from(new Uint8Array(hashBuf)).map(b => b.toString(16).padStart(2, '0')).join('');

    await storage.put(storagePath, arrayBuf, { httpMetadata: { contentType: file.type } });

    await db.batch([
      db.prepare(
        `UPDATE documents SET current_version = ?, file_name = ?, original_name = ?, file_extension = ?, mime_type = ?, file_size = ?, checksum = ?, storage_path = ?, document_name = ?, remarks = ?, updated_at = ? WHERE id = ?`
      ).bind(
        nextVersion, file.name, file.name, ext, file.type, file.size, checksum, storagePath,
        documentName?.trim() || doc.document_name, remarks !== null ? (remarks.trim() || null) : doc.remarks,
        ts, documentId
      ),
      db.prepare(
        `INSERT INTO document_versions (id, document_id, company_id, version_number, file_size, checksum, storage_path, uploaded_by, upload_reason, linked_rfq_revision_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        versionId, documentId, companyId, nextVersion, file.size, checksum, storagePath,
        user.id, 'Document replaced', null, ts
      ),
      db.prepare(
        `INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at)
         VALUES (?, ?, ?, 'replaced', ?, ?, ?, ?)`
      ).bind(
        crypto.randomUUID(), companyId, documentId,
        JSON.stringify({ version: nextVersion, document_name: documentName?.trim() || doc.document_name }),
        user.id, ip, ts
      ),
    ]);
  } else {
    // No new file — just update metadata (document_name, remarks)
    const updates: string[] = [];
    const bindings: any[] = [];

    if (documentName !== null && documentName.trim()) {
      updates.push('document_name = ?');
      bindings.push(documentName.trim());
    }
    if (remarks !== null) {
      updates.push('remarks = ?');
      bindings.push(remarks.trim() || null);
    }

    if (updates.length > 0) {
      updates.push('updated_at = ?');
      bindings.push(ts);
      bindings.push(documentId);

      await db.prepare(
        `UPDATE documents SET ${updates.join(', ')} WHERE id = ?`
      ).bind(...bindings).run();
    }
  }

  // Return updated document
  const updatedDoc = await db.prepare(
    `SELECT d.*, u.name as uploader_name
     FROM documents d LEFT JOIN users u ON d.uploaded_by = u.id
     WHERE d.id = ?`
  ).bind(documentId).first<any>();

  return json(updatedDoc);
};

// ─── DELETE ──────────────────────────────────────────────────────────────────
// Remove a document before submission

export const DELETE: APIRoute = async ({ params, request, locals }) => {
  const db = env.DB;
  const storage = env.STORAGE;
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  const rfqId = params.id;
  if (!rfqId) return json({ error: 'Missing RFQ ID' }, 400);

  const userAccessType = resolveAccessType(user);
  const companyId = user.company_id;
  if (!companyId) return json({ error: 'No company context' }, 403);

  if (userAccessType !== 'tool_engineering') {
    return json({ error: 'Only Tool Engineering can delete review documents' }, 403);
  }

  let body: any;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON body' }, 400);
  }

  const docId = body.document_id;
  if (!docId) return json({ error: 'Missing document_id in body' }, 400);

  // Fetch document - must be a tool_eng_review doc
  const doc = await db.prepare(
    `SELECT * FROM documents WHERE id = ? AND rfq_id = ? AND company_id = ? AND source_type = 'tool_eng_review'`
  ).bind(docId, rfqId, companyId).first<any>();

  if (!doc) return json({ error: 'Document not found' }, 404);

  // Cannot delete locked documents
  if (doc.is_locked) {
    return json({ error: 'Cannot delete a locked document. Review already submitted.' }, 403);
  }

  const ip = getClientIp(request);
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);

  // Delete from R2 (all versions)
  const { results: versions } = await db.prepare(
    'SELECT storage_path FROM document_versions WHERE document_id = ?'
  ).bind(docId).all<{ storage_path: string }>();

  for (const ver of versions || []) {
    try { await storage.delete(ver.storage_path); } catch {}
  }

  // Delete from DB
  await db.batch([
    db.prepare('DELETE FROM document_versions WHERE document_id = ?').bind(docId),
    db.prepare('DELETE FROM document_activity_logs WHERE document_id = ?').bind(docId),
    db.prepare('DELETE FROM document_downloads WHERE document_id = ?').bind(docId),
    db.prepare('DELETE FROM documents WHERE id = ?').bind(docId),
  ]);

  // Audit log
  try {
    await db.prepare(
      `INSERT INTO audit_logs (id, user_id, user_email, action, entity_type, entity_id, new_value, ip_address, created_at)
       VALUES (?, ?, ?, 'document.deleted', 'document', ?, ?, ?, ?)`
    ).bind(
      crypto.randomUUID(), user.id, user.email, docId,
      JSON.stringify({ file_name: doc.original_name, document_name: doc.document_name, rfq_id: rfqId, source_type: 'tool_eng_review' }),
      ip, ts
    ).run();
  } catch {
    // Non-critical
  }

  return json({ success: true, deleted_id: docId });
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

function json(data: any, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
