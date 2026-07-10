import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { resolveAccessType } from '../../../../../lib/rbac';
import { getClientIp } from '../../../../../lib/audit';

/**
 * Quote Ready Documents API
 * 
 * Customer Pricing uploads final quotation documents during the quote_ready stage.
 * source_type = 'quote_ready' distinguishes these from other document types.
 * 
 * GET    - Returns Quote Ready documents + verification checklist + quote info
 * POST   - Upload a new document (document_name + file + optional remarks)
 * PUT    - Replace an existing document (re-upload with new file or update metadata)
 * DELETE - Remove a document before quote submission
 * 
 * Editing permissions: Only customer_pricing (and admin) can upload/replace/delete.
 * After submission (quote_sent): all documents become read-only (is_locked = 1).
 * Preview/Download: All workflow participants (handled by [docId].ts).
 */

const ALLOWED_EXTENSIONS = new Set([
  'pdf', 'xlsx', 'xls', 'docx', 'doc', 'step', 'stp', 'dxf', 'dwg',
  'zip', 'rar', '7z', 'png', 'jpg', 'jpeg', 'gif', 'bmp', 'tif', 'tiff',
  'pptx', 'csv',
]);

const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB

export const GET: APIRoute = async ({ params, locals }) => {
  const db = env.DB;
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  const rfqId = params.id;
  if (!rfqId) return json({ error: 'Missing RFQ ID' }, 400);

  const companyId = user.company_id;
  if (!companyId) return json({ error: 'No company context' }, 403);

  const rfq = await db.prepare(
    `SELECT id, status, estimated_value, currency_code, quote_valid_until,
            customer_submission_date, payment_terms, delivery_terms, commercial_remarks,
            management_approved_at, management_approved_by, customer_id,
            quote_submitted_at, quote_submitted_by
     FROM rfqs WHERE id = ? AND company_id = ?`
  ).bind(rfqId, companyId).first<any>();
  if (!rfq) return json({ error: 'RFQ not found' }, 404);

  // Fetch quote_ready documents
  const { results: docs } = await db.prepare(
    `SELECT d.*, u.name as uploader_name
     FROM documents d
     LEFT JOIN users u ON d.uploaded_by = u.id
     WHERE d.rfq_id = ? AND d.company_id = ? AND d.source_type = 'quote_ready'
     ORDER BY d.created_at`
  ).bind(rfqId, companyId).all<any>();

  const allDocs = docs || [];
  const documentCount = allDocs.length;
  const isLocked = rfq.status === 'quote_sent' || rfq.status === 'won' || rfq.status === 'lost';

  // Count commercial documents (customer_pricing source_type)
  const cpDocCount = await db.prepare(
    "SELECT COUNT(*) as cnt FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = 'customer_pricing'"
  ).bind(rfqId, companyId).first<{ cnt: number }>();

  // Fetch customer info
  let customerName = '';
  if (rfq.customer_id) {
    const cust = await db.prepare('SELECT company_name FROM customers WHERE id = ?').bind(rfq.customer_id).first<{ company_name: string }>();
    customerName = cust?.company_name || '';
  }

  // Fetch approver name
  let approverName = '';
  if (rfq.management_approved_by) {
    const approver = await db.prepare('SELECT name FROM users WHERE id = ?').bind(rfq.management_approved_by).first<{ name: string }>();
    approverName = approver?.name || '';
  }

  // Build verification checklist
  // If RFQ is at quote_ready or beyond, management approval is implicitly complete
  const hasManagementApproval = !!rfq.management_approved_at || ['quote_ready', 'quote_sent', 'won', 'lost'].includes(rfq.status);
  const hasFinalDocument = documentCount >= 1;
  const hasQuoteValue = !!rfq.estimated_value && rfq.estimated_value > 0;
  const hasCurrency = !!rfq.currency_code;
  const hasSubmissionDate = !!rfq.customer_submission_date;
  const hasCustomer = !!rfq.customer_id && customerName.length > 0;
  const hasCommercialDocs = (cpDocCount?.cnt || 0) >= 1;

  const allChecksPassed = hasManagementApproval && hasFinalDocument && hasQuoteValue &&
    hasCurrency && hasSubmissionDate && hasCustomer;

  return json({
    documents: allDocs,
    verification: {
      management_approval: hasManagementApproval,
      final_document_available: hasFinalDocument,
      quote_value_entered: hasQuoteValue,
      currency_selected: hasCurrency,
      submission_date_ready: hasSubmissionDate,
      customer_verified: hasCustomer,
      all_passed: allChecksPassed,
      is_locked: isLocked,
      document_count: documentCount,
      commercial_doc_count: cpDocCount?.cnt || 0,
    },
    quote_info: {
      estimated_value: rfq.estimated_value,
      currency_code: rfq.currency_code,
      quote_valid_until: rfq.quote_valid_until,
      customer_submission_date: rfq.customer_submission_date,
      payment_terms: rfq.payment_terms,
      delivery_terms: rfq.delivery_terms,
      commercial_remarks: rfq.commercial_remarks,
    },
    approval_info: {
      approved_at: rfq.management_approved_at,
      approved_by: approverName,
    },
    customer_name: customerName,
    rfq_status: rfq.status,
    quote_submitted_at: rfq.quote_submitted_at,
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

  if (userAccessType !== 'customer_pricing' && userAccessType !== 'admin') {
    return json({ error: 'Only Customer Pricing can upload Quote Ready documents' }, 403);
  }

  const rfq = await db.prepare('SELECT id, status FROM rfqs WHERE id = ? AND company_id = ?')
    .bind(rfqId, companyId).first<{ id: string; status: string }>();
  if (!rfq) return json({ error: 'RFQ not found' }, 404);

  if (rfq.status !== 'quote_ready') {
    return json({ error: `Cannot upload documents in current status: ${rfq.status}. RFQ must be in Quote Ready stage.` }, 400);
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

  const pricingDept = await db.prepare(
    `SELECT id FROM departments WHERE company_id = ? AND department_code = 'CUSTOMER_PRICING' LIMIT 1`
  ).bind(companyId).first<{ id: string }>();

  const departmentId = pricingDept?.id || null;

  const ip = getClientIp(request);
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const docId = crypto.randomUUID();
  const versionId = crypto.randomUUID();

  const storagePath = `docs/${companyId}/${rfqId}/quote-ready/${docId}_v1.${ext}`;

  const arrayBuf = await file.arrayBuffer();
  const hashBuf = await crypto.subtle.digest('SHA-256', arrayBuf);
  const checksum = Array.from(new Uint8Array(hashBuf)).map(b => b.toString(16).padStart(2, '0')).join('');

  await storage.put(storagePath, arrayBuf, { httpMetadata: { contentType: file.type } });

  await db.batch([
    db.prepare(
      `INSERT INTO documents (id, company_id, rfq_id, department_id, category, file_name, original_name, file_extension, mime_type, file_size, checksum, storage_path, current_version, source_type, document_name, remarks, uploaded_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'quote_ready_doc', ?, ?, ?, ?, ?, ?, ?, 1, 'quote_ready', ?, ?, ?, ?, ?)`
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
      user.id, `Quote ready: ${documentName.trim()}`, null, ts
    ),
    db.prepare(
      `INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at)
       VALUES (?, ?, ?, 'uploaded', ?, ?, ?, ?)`
    ).bind(
      crypto.randomUUID(), companyId, docId,
      JSON.stringify({ source_type: 'quote_ready', department_id: departmentId, document_name: documentName.trim(), size: file.size }),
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

  if (userAccessType !== 'customer_pricing' && userAccessType !== 'admin') {
    return json({ error: 'Only Customer Pricing can replace Quote Ready documents' }, 403);
  }

  const rfq = await db.prepare('SELECT id, status FROM rfqs WHERE id = ? AND company_id = ?')
    .bind(rfqId, companyId).first<{ id: string; status: string }>();
  if (!rfq) return json({ error: 'RFQ not found' }, 404);

  if (rfq.status !== 'quote_ready') {
    return json({ error: `Cannot modify documents in current status: ${rfq.status}` }, 400);
  }

  const formData = await request.formData();
  const file = formData.get('file') as File | null;
  const documentId = formData.get('document_id') as string | null;
  const documentName = formData.get('document_name') as string | null;
  const remarks = formData.get('remarks') as string | null;

  if (!documentId) return json({ error: 'document_id is required' }, 400);

  const doc = await db.prepare(
    `SELECT * FROM documents WHERE id = ? AND rfq_id = ? AND company_id = ? AND source_type = 'quote_ready'`
  ).bind(documentId, rfqId, companyId).first<any>();

  if (!doc) return json({ error: 'Document not found' }, 404);

  if (doc.is_locked) {
    return json({ error: 'Cannot replace a locked document. Quote already submitted.' }, 403);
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
    const storagePath = `docs/${companyId}/${rfqId}/quote-ready/${documentId}_v${nextVersion}.${ext}`;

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
    // Metadata-only update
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

  if (userAccessType !== 'customer_pricing' && userAccessType !== 'admin') {
    return json({ error: 'Only Customer Pricing can delete Quote Ready documents' }, 403);
  }

  const rfq = await db.prepare('SELECT id, status FROM rfqs WHERE id = ? AND company_id = ?')
    .bind(rfqId, companyId).first<{ id: string; status: string }>();
  if (!rfq) return json({ error: 'RFQ not found' }, 404);

  if (rfq.status !== 'quote_ready') {
    return json({ error: `Cannot delete documents in current status: ${rfq.status}` }, 400);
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
    `SELECT * FROM documents WHERE id = ? AND rfq_id = ? AND company_id = ? AND source_type = 'quote_ready'`
  ).bind(docId, rfqId, companyId).first<any>();

  if (!doc) return json({ error: 'Document not found' }, 404);

  if (doc.is_locked) {
    return json({ error: 'Cannot delete a locked document. Quote already submitted.' }, 403);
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
      JSON.stringify({ file_name: doc.original_name, document_name: doc.document_name, rfq_id: rfqId, source_type: 'quote_ready' }),
      ip, ts
    ).run();
  } catch {}

  return json({ success: true, deleted_id: docId });
};

function json(data: any, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
