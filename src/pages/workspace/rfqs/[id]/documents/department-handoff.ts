import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { resolveAccessType } from '../../../../../lib/rbac';
import { getClientIp } from '../../../../../lib/audit';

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

const ALLOWED_EXTENSIONS = new Set([
  'pdf', 'xlsx', 'xls', 'docx', 'doc', 'step', 'stp', 'dxf', 'dwg',
  'zip', 'rar', '7z', 'png', 'jpg', 'jpeg', 'gif', 'bmp', 'tif', 'tiff',
  'pptx', 'csv',
]);

const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB

// ─── GET ─────────────────────────────────────────────────────────────────────
// Returns documents grouped by department with counts + validation status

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

  // Get assigned departments for this RFQ (from rfq_department_targets)
  // Exclude Customer Pricing and Management — they are not part of parallel review
  const { results: assignedDepts } = await db.prepare(
    `SELECT t.department_id, d.department_name, d.department_code, t.target_date
     FROM rfq_department_targets t
     JOIN departments d ON t.department_id = d.id
     WHERE t.rfq_id = ? AND t.company_id = ? AND d.department_code NOT IN ('PRICING', 'MGMT', 'BD', 'PD')
     ORDER BY d.sort_order`
  ).bind(rfqId, companyId).all<{
    department_id: string;
    department_name: string;
    department_code: string;
    target_date: string;
  }>();

  const departments = assignedDepts || [];

  // Get all department_handoff documents for this RFQ
  const { results: docs } = await db.prepare(
    `SELECT d.*, u.name as uploader_name
     FROM documents d
     LEFT JOIN users u ON d.uploaded_by = u.id
     WHERE d.rfq_id = ? AND d.company_id = ? AND d.source_type = 'department_handoff'
     ORDER BY d.department_id, d.created_at`
  ).bind(rfqId, companyId).all<any>();

  const allDocs = docs || [];

  // Group documents by department_id
  const docsByDept: Record<string, any[]> = {};
  for (const doc of allDocs) {
    if (!docsByDept[doc.department_id]) docsByDept[doc.department_id] = [];
    docsByDept[doc.department_id].push(doc);
  }

  // Build response grouped by department with validation status
  const departmentSummary = departments.map(dept => ({
    department_id: dept.department_id,
    department_name: dept.department_name,
    department_code: dept.department_code,
    target_date: dept.target_date,
    documents: docsByDept[dept.department_id] || [],
    document_count: (docsByDept[dept.department_id] || []).length,
    is_satisfied: (docsByDept[dept.department_id] || []).length >= 1,
  }));

  const allSatisfied = departmentSummary.every(d => d.is_satisfied);
  const totalDocuments = allDocs.length;

  return json({
    departments: departmentSummary,
    validation: {
      all_satisfied: allSatisfied,
      total_documents: totalDocuments,
      departments_with_docs: departmentSummary.filter(d => d.is_satisfied).length,
      departments_total: departmentSummary.length,
    },
    rfq_status: rfq.status,
  });
};

// ─── POST ────────────────────────────────────────────────────────────────────
// Upload a new document for a specific department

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

  // Only PD and Admin can upload department handoff documents
  if (userAccessType !== 'product_development' && userAccessType !== 'admin') {
    return json({ error: 'Only Product Development or Admin can upload department handoff documents' }, 403);
  }

  // Verify RFQ belongs to this company and is in a state that allows handoff uploads
  const rfq = await db.prepare('SELECT id, status FROM rfqs WHERE id = ? AND company_id = ?')
    .bind(rfqId, companyId).first<{ id: string; status: string }>();
  if (!rfq) return json({ error: 'RFQ not found' }, 404);

  // Allow uploads during reviewing/rfq_preparation stages (before parallel_review is triggered)
  const allowedStatuses = ['new', 'reviewing', 'rfq_preparation', 'parallel_review'];
  if (!allowedStatuses.includes(rfq.status)) {
    return json({ error: `Cannot upload handoff documents in current status: ${rfq.status}` }, 400);
  }

  // Parse FormData
  const formData = await request.formData();
  const file = formData.get('file') as File | null;
  const departmentId = formData.get('department_id') as string | null;
  const documentName = formData.get('document_name') as string | null;
  const remarks = formData.get('remarks') as string | null;

  if (!file) return json({ error: 'No file provided' }, 400);
  if (!departmentId) return json({ error: 'department_id is required' }, 400);
  if (!documentName || !documentName.trim()) return json({ error: 'document_name is required' }, 400);

  // Validate file size
  if (file.size > MAX_FILE_SIZE) {
    return json({ error: `File too large. Maximum size is 50 MB.` }, 400);
  }

  // Validate file extension
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return json({ error: `File type .${ext} is not allowed. Allowed: ${[...ALLOWED_EXTENSIONS].join(', ')}` }, 400);
  }

  // Validate department is assigned to this RFQ
  const deptTarget = await db.prepare(
    'SELECT department_id FROM rfq_department_targets WHERE rfq_id = ? AND company_id = ? AND department_id = ?'
  ).bind(rfqId, companyId, departmentId).first<{ department_id: string }>();

  if (!deptTarget) {
    return json({ error: 'Department is not assigned to this RFQ' }, 400);
  }

  const ip = getClientIp(request);
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const docId = crypto.randomUUID();
  const versionId = crypto.randomUUID();

  // Generate storage path
  const storagePath = `docs/${companyId}/${rfqId}/handoff/${departmentId}/${docId}_v1.${ext}`;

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
       VALUES (?, ?, ?, ?, 'department_handoff', ?, ?, ?, ?, ?, ?, ?, 1, 'department_handoff', ?, ?, ?, ?, ?)`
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
      user.id, `Department handoff: ${documentName.trim()}`, null, ts
    ),
    db.prepare(
      `INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at)
       VALUES (?, ?, ?, 'uploaded', ?, ?, ?, ?)`
    ).bind(
      crypto.randomUUID(), companyId, docId,
      JSON.stringify({ source_type: 'department_handoff', department_id: departmentId, document_name: documentName.trim(), size: file.size }),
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

  if (userAccessType !== 'product_development' && userAccessType !== 'admin') {
    return json({ error: 'Only Product Development or Admin can replace department handoff documents' }, 403);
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
    `SELECT * FROM documents WHERE id = ? AND rfq_id = ? AND company_id = ? AND source_type = 'department_handoff'`
  ).bind(documentId, rfqId, companyId).first<any>();

  if (!doc) return json({ error: 'Document not found' }, 404);

  // Cannot replace locked documents
  if (doc.is_locked) {
    return json({ error: 'Cannot replace a locked document' }, 403);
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
    const storagePath = `docs/${companyId}/${rfqId}/handoff/${doc.department_id}/${documentId}_v${nextVersion}.${ext}`;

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

  if (userAccessType !== 'product_development' && userAccessType !== 'admin') {
    return json({ error: 'Only Product Development or Admin can delete department handoff documents' }, 403);
  }

  let body: any;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON body' }, 400);
  }

  const docId = body.document_id;
  if (!docId) return json({ error: 'Missing document_id in body' }, 400);

  // Fetch document - must be a department_handoff doc
  const doc = await db.prepare(
    `SELECT * FROM documents WHERE id = ? AND rfq_id = ? AND company_id = ? AND source_type = 'department_handoff'`
  ).bind(docId, rfqId, companyId).first<any>();

  if (!doc) return json({ error: 'Document not found' }, 404);

  // Cannot delete locked documents
  if (doc.is_locked) {
    return json({ error: 'Cannot delete a locked document (RFQ already submitted for review)' }, 403);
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
      JSON.stringify({ file_name: doc.original_name, document_name: doc.document_name, rfq_id: rfqId, department_id: doc.department_id, source_type: 'department_handoff' }),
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
