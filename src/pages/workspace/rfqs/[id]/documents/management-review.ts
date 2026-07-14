import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { resolveAccessType } from '../../../../../lib/rbac';
import { getClientIp } from '../../../../../lib/audit';

/**
 * Management Review Documents API
 *
 * Management uploads documents during the management_review stage.
 * source_type = 'management_review' distinguishes these from other document types.
 *
 * GET    - Returns Management Review documents + validation summary + review_checklist + approval_summary
 * POST   - Upload a new document (document_name + file + optional remarks)
 * PUT    - Replace an existing document (re-upload with new file or update metadata)
 * DELETE - Remove a document before approval
 *
 * Editing permissions: Only 'management' or 'admin' can upload/replace/delete.
 * After approval (rfq.status past management_review): read-only for everyone.
 * Preview/Download: All workflow participants (handled by [docId].ts).
 */

const ALLOWED_EXTENSIONS = new Set([
  'pdf', 'xlsx', 'xls', 'docx', 'doc', 'step', 'stp', 'dxf', 'dwg',
  'zip', 'rar', '7z', 'png', 'jpg', 'jpeg', 'gif', 'bmp', 'tif', 'tiff',
  'pptx', 'csv',
]);

const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB

const LOCKED_STATUSES = new Set([
  'quote_ready', 'quote_sent', 'won', 'lost', 'cancelled', 'completed',
]);

export const GET: APIRoute = async ({ params, locals }) => {
  const db = env.DB;
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  const rfqId = params.id;
  if (!rfqId) return json({ error: 'Missing RFQ ID' }, 400);

  const companyId = user.company_id;
  if (!companyId) return json({ error: 'No company context' }, 403);

  const rfq = await db.prepare(
    'SELECT id, status, estimated_value, currency_code, part_name, customer_id FROM rfqs WHERE id = ? AND company_id = ?'
  ).bind(rfqId, companyId).first<any>();
  if (!rfq) return json({ error: 'RFQ not found' }, 404);

  // Fetch management review documents
  const { results: docs } = await db.prepare(
    `SELECT d.*, u.name as uploader_name
     FROM documents d
     LEFT JOIN users u ON d.uploaded_by = u.id
     WHERE d.rfq_id = ? AND d.company_id = ? AND d.source_type = 'management_review'
     ORDER BY d.created_at`
  ).bind(rfqId, companyId).all<any>();

  const allDocs = docs || [];
  const documentCount = allDocs.length;
  const isLocked = LOCKED_STATUSES.has(rfq.status);

  // Build review_checklist
  // pd_consolidation_completed: check docs with source_type='pd_consolidation' exist
  const pdConsolidationDoc = await db.prepare(
    `SELECT id FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = 'pd_consolidation' LIMIT 1`
  ).bind(rfqId, companyId).first<{ id: string }>();
  const pdConsolidationCompleted = !!pdConsolidationDoc;

  // customer_pricing_completed: current status is management_review or beyond means it passed costing
  const customerPricingCompleted = rfq.status === 'management_review' || LOCKED_STATUSES.has(rfq.status);

  // quote_value_entered
  const quoteValueEntered = !!rfq.estimated_value && rfq.estimated_value > 0;

  // customer_pricing_docs_uploaded
  const cpDocCount = await db.prepare(
    `SELECT COUNT(*) as cnt FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = 'customer_pricing'`
  ).bind(rfqId, companyId).first<{ cnt: number }>();
  const customerPricingDocsUploaded = (cpDocCount?.cnt || 0) > 0;

  // technical_package_available: at least 1 doc across pd_consolidation, manufacturing, tool_engineering, material, sourcing
  const techDoc = await db.prepare(
    `SELECT id FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type IN ('pd_consolidation', 'manufacturing', 'tool_engineering', 'material', 'sourcing') LIMIT 1`
  ).bind(rfqId, companyId).first<{ id: string }>();
  const technicalPackageAvailable = !!techDoc;

  const allPassed = pdConsolidationCompleted && customerPricingCompleted && customerPricingDocsUploaded && technicalPackageAvailable;

  // Build approval_summary
  let customerName: string | null = null;
  if (rfq.customer_id) {
    const customer = await db.prepare(
      'SELECT company_name FROM customers WHERE id = ? AND company_id = ?'
    ).bind(rfq.customer_id, companyId).first<{ company_name: string }>();
    customerName = customer?.company_name || null;
  }

  const managementDocCount = documentCount;
  const customerPricingDocCount = cpDocCount?.cnt || 0;

  return json({
    documents: allDocs,
    validation: {
      document_count: documentCount,
      is_locked: isLocked,
    },
    rfq_status: rfq.status,
    review_checklist: {
      pd_consolidation_completed: pdConsolidationCompleted,
      customer_pricing_completed: customerPricingCompleted,
      customer_pricing_docs_uploaded: customerPricingDocsUploaded,
      technical_package_available: technicalPackageAvailable,
      all_passed: allPassed,
    },
    approval_summary: {
      quote_value: rfq.estimated_value || null,
      currency: rfq.currency_code || null,
      customer_name: customerName,
      part_name: rfq.part_name || null,
      customer_pricing_doc_count: customerPricingDocCount,
      management_doc_count: managementDocCount,
    },
  });
};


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

  if (userAccessType !== 'management' && userAccessType !== 'admin') {
    return json({ error: 'Only Management or Admin can perform this action' }, 403);
  }

  const rfq = await db.prepare('SELECT id, status FROM rfqs WHERE id = ? AND company_id = ?')
    .bind(rfqId, companyId).first<{ id: string; status: string }>();
  if (!rfq) return json({ error: 'RFQ not found' }, 404);

  // Handle JSON requests (clarification action)
  const contentType = request.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const body = await request.json() as any;
    if (body.action === 'clarification') {
      const comment = body.comment as string;
      if (!comment || !comment.trim()) {
        return json({ error: 'Comment is required for clarification.' }, 400);
      }
      const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
      await db.prepare(
        "INSERT INTO activity (id, user_id, type, entity_type, entity_id, description, metadata) VALUES (?, ?, 'comment', 'rfq', ?, ?, ?)"
      ).bind(
        crypto.randomUUID(), user.id, rfqId,
        `Management Review: ${comment.trim()}`,
        JSON.stringify({ action: 'management_clarification', comment: comment.trim() })
      ).run();
      return json({ success: true, message: 'Clarification comment added to activity timeline.' });
    }
    return json({ error: 'Unknown JSON action' }, 400);
  }

  if (rfq.status !== 'management_review') {
    return json({ error: `Cannot upload documents in current status: ${rfq.status}` }, 400);
  }

  const lockedCheck = await db.prepare(
    `SELECT id FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = 'management_review' AND is_locked = 1 LIMIT 1`
  ).bind(rfqId, companyId).first<{ id: string }>();

  if (lockedCheck) {
    return json({ error: 'Review already approved. Documents are locked.' }, 403);
  }

  const formData = await request.formData();
  const file = formData.get('file') as File | null;
  const documentName = formData.get('document_name') as string | null;
  const remarks = formData.get('remarks') as string | null;

  if (!file) return json({ error: 'No file provided' }, 400);
  if (!documentName || !documentName.trim()) return json({ error: 'document_name is required' }, 400);

  if (file.size > MAX_FILE_SIZE) {
    return json({ error: 'File too large. Maximum size is 50 MB.' }, 400);
  }

  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return json({ error: `File type .${ext} is not allowed. Allowed: ${[...ALLOWED_EXTENSIONS].join(', ')}` }, 400);
  }

  const mgmtDept = await db.prepare(
    `SELECT id FROM departments WHERE company_id = ? AND department_code = 'MGMT' LIMIT 1`
  ).bind(companyId).first<{ id: string }>();

  const departmentId = mgmtDept?.id || null;

  const ip = getClientIp(request);
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const docId = crypto.randomUUID();
  const versionId = crypto.randomUUID();

  const storagePath = `docs/${companyId}/${rfqId}/management-review/${docId}_v1.${ext}`;

  const arrayBuf = await file.arrayBuffer();
  const hashBuf = await crypto.subtle.digest('SHA-256', arrayBuf);
  const checksum = Array.from(new Uint8Array(hashBuf)).map(b => b.toString(16).padStart(2, '0')).join('');

  await storage.put(storagePath, arrayBuf, { httpMetadata: { contentType: file.type } });

  await db.batch([
    db.prepare(
      `INSERT INTO documents (id, company_id, rfq_id, department_id, category, file_name, original_name, file_extension, mime_type, file_size, checksum, storage_path, current_version, source_type, document_name, remarks, uploaded_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'management_review_doc', ?, ?, ?, ?, ?, ?, ?, 1, 'management_review', ?, ?, ?, ?, ?)`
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
      user.id, `Management review: ${documentName.trim()}`, null, ts
    ),
    db.prepare(
      `INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at)
       VALUES (?, ?, ?, 'uploaded', ?, ?, ?, ?)`
    ).bind(
      crypto.randomUUID(), companyId, docId,
      JSON.stringify({ source_type: 'management_review', department_id: departmentId, document_name: documentName.trim(), size: file.size }),
      user.id, ip, ts
    ),
  ]);

  const newDoc = await db.prepare(
    `SELECT d.*, u.name as uploader_name
     FROM documents d LEFT JOIN users u ON d.uploaded_by = u.id
     WHERE d.id = ?`
  ).bind(docId).first<any>();

  return json(newDoc, 201);
};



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

  if (userAccessType !== 'management' && userAccessType !== 'admin') {
    return json({ error: 'Only Management or Admin can replace documents' }, 403);
  }

  const formData = await request.formData();
  const file = formData.get('file') as File | null;
  const documentId = formData.get('document_id') as string | null;
  const documentName = formData.get('document_name') as string | null;
  const remarks = formData.get('remarks') as string | null;

  if (!documentId) return json({ error: 'document_id is required' }, 400);

  const doc = await db.prepare(
    `SELECT * FROM documents WHERE id = ? AND rfq_id = ? AND company_id = ? AND source_type = 'management_review'`
  ).bind(documentId, rfqId, companyId).first<any>();

  if (!doc) return json({ error: 'Document not found' }, 404);

  if (doc.is_locked) {
    return json({ error: 'Cannot replace a locked document. Review already approved.' }, 403);
  }

  const rfq = await db.prepare('SELECT id, status FROM rfqs WHERE id = ? AND company_id = ?')
    .bind(rfqId, companyId).first<{ id: string; status: string }>();
  if (!rfq) return json({ error: 'RFQ not found' }, 404);

  if (rfq.status !== 'management_review') {
    return json({ error: `Cannot modify documents in current status: ${rfq.status}` }, 400);
  }

  const ip = getClientIp(request);
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);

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
    const storagePath = `docs/${companyId}/${rfqId}/management-review/${documentId}_v${nextVersion}.${ext}`;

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

  const updatedDoc = await db.prepare(
    `SELECT d.*, u.name as uploader_name
     FROM documents d LEFT JOIN users u ON d.uploaded_by = u.id
     WHERE d.id = ?`
  ).bind(documentId).first<any>();

  return json(updatedDoc);
};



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

  if (userAccessType !== 'management' && userAccessType !== 'admin') {
    return json({ error: 'Only Management or Admin can delete documents' }, 403);
  }

  let body: any;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON body' }, 400);
  }

  const docId = body.document_id;
  if (!docId) return json({ error: 'Missing document_id in body' }, 400);

  const doc = await db.prepare(
    `SELECT * FROM documents WHERE id = ? AND rfq_id = ? AND company_id = ? AND source_type = 'management_review'`
  ).bind(docId, rfqId, companyId).first<any>();

  if (!doc) return json({ error: 'Document not found' }, 404);

  if (doc.is_locked) {
    return json({ error: 'Cannot delete a locked document. Review already approved.' }, 403);
  }

  const rfq = await db.prepare('SELECT id, status FROM rfqs WHERE id = ? AND company_id = ?')
    .bind(rfqId, companyId).first<{ id: string; status: string }>();
  if (!rfq) return json({ error: 'RFQ not found' }, 404);

  if (rfq.status !== 'management_review') {
    return json({ error: `Cannot delete documents in current status: ${rfq.status}` }, 400);
  }

  const ip = getClientIp(request);
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);

  const { results: versions } = await db.prepare(
    'SELECT storage_path FROM document_versions WHERE document_id = ?'
  ).bind(docId).all<{ storage_path: string }>();

  for (const ver of versions || []) {
    try { await storage.delete(ver.storage_path); } catch {}
  }

  await db.batch([
    db.prepare('DELETE FROM document_versions WHERE document_id = ?').bind(docId),
    db.prepare('DELETE FROM document_activity_logs WHERE document_id = ?').bind(docId),
    db.prepare('DELETE FROM document_downloads WHERE document_id = ?').bind(docId),
    db.prepare('DELETE FROM documents WHERE id = ?').bind(docId),
  ]);

  try {
    await db.prepare(
      `INSERT INTO audit_logs (id, user_id, user_email, action, entity_type, entity_id, new_value, ip_address, created_at)
       VALUES (?, ?, ?, 'document.deleted', 'document', ?, ?, ?, ?)`
    ).bind(
      crypto.randomUUID(), user.id, user.email, docId,
      JSON.stringify({ file_name: doc.original_name, document_name: doc.document_name, rfq_id: rfqId, source_type: 'management_review' }),
      ip, ts
    ).run();
  } catch {
  }

  return json({ success: true, deleted_id: docId });
};

function json(data: any, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
