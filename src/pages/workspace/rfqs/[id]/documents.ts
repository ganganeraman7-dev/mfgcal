import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { resolveAccessType } from '../../../../lib/rbac';
import { getClientIp } from '../../../../lib/audit';
import { getTemplateSteps, toAccessType } from '../../../../lib/workflow/template-service';

const ALLOWED_EXTENSIONS = new Set([
  'pdf', 'xlsx', 'xls', 'docx', 'doc', 'step', 'stp', 'dxf', 'dwg',
  'zip', 'rar', '7z', 'png', 'jpg', 'jpeg', 'gif', 'bmp', 'tif', 'tiff',
  'pptx', 'csv',
]);

const CUSTOMER_CATEGORIES = [
  'customer_rfq', 'rfq_revision', '2d_drawing', '3d_drawing', 'step_file',
  'dxf_file', 'customer_specification', 'images', 'other',
] as const;

type CustomerCategory = typeof CUSTOMER_CATEGORIES[number];

function isValidCustomerCategory(val: string): val is CustomerCategory {
  return CUSTOMER_CATEGORIES.includes(val as CustomerCategory);
}

const DEPT_CODE_TO_NAME: Record<string, string> = {
  BD: 'Business Development',
  PD: 'Product Development',
  MFG_ENG: 'Manufacturing Engineering',
  TOOL_ENG: 'Tool Engineering',
  MATERIAL: 'Material',
  SOURCING: 'Sourcing',
  PRICING: 'Customer Pricing',
  MGMT: 'Management',
};

/**
 * Map of known legacy source_type values to display names.
 * Used as a fallback when department_id is NULL (documents uploaded before the fix).
 */
const SOURCE_TYPE_TO_NAME: Record<string, string> = {
  mfg_review: 'Manufacturing Engineering',
  tool_eng_review: 'Tool Engineering',
  material_review: 'Material',
  sourcing_review: 'Sourcing',
  management_review: 'Management',
  department_handoff: 'Product Development',
};

// ─── GET ─────────────────────────────────────────────────────────────────────

export const GET: APIRoute = async ({ params, url, locals }) => {
  const db = env.DB;
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  const rfqId = params.id;
  if (!rfqId) return json({ error: 'Missing RFQ ID' }, 400);

  const userAccessType = resolveAccessType(user);
  const companyId = user.company_id;
  if (!companyId) return json({ error: 'No company context' }, 403);

  // Verify RFQ belongs to this company
  const rfq = await db.prepare('SELECT id FROM rfqs WHERE id = ? AND company_id = ?')
    .bind(rfqId, companyId).first<any>();
  if (!rfq) return json({ error: 'RFQ not found' }, 404);

  const sourceTypeFilter = url.searchParams.get('source_type');

  // All RFQ workflow participants (any AccessType except read_only) can see all documents.
  // Dynamic: system roles + any department in the active workflow template.
  const SYSTEM_PARTICIPANT_TYPES = ['admin', 'management', 'business_development', 'product_development', 'customer_pricing'];
  let isWorkflowParticipant = SYSTEM_PARTICIPANT_TYPES.includes(userAccessType);
  if (!isWorkflowParticipant) {
    const DEPT_REVIEWER_ROLES = ['manufacturing_engineering', 'tool_engineering', 'material', 'sourcing'];
    try {
      // NOTE: workflow_template_steps.department_id is NOT a FK to departments.id.
      // Resolution goes through wts.department_name directly.
      const r = await db.prepare(
        `SELECT COUNT(*) as cnt FROM workflow_template_steps wts
         JOIN workflow_templates wt ON wts.template_id = wt.id
         WHERE wt.company_id = ? AND wt.is_active = 1
           AND LOWER(REPLACE(wts.department_name, ' ', '_')) = ?`
      ).bind(companyId, userAccessType).first<{ cnt: number }>();
      isWorkflowParticipant = (r?.cnt || 0) > 0 || DEPT_REVIEWER_ROLES.includes(userAccessType);
    } catch {
      isWorkflowParticipant = DEPT_REVIEWER_ROLES.includes(userAccessType);
    }
  }

  if (!isWorkflowParticipant) {
    return json({ error: 'Forbidden: You do not have access to RFQ documents' }, 403);
  }

  let query: string;
  let bindings: any[];

  if (sourceTypeFilter) {
    query = `SELECT d.*, u.name as uploader_name, dept.department_code, dept.department_name
             FROM documents d
             LEFT JOIN users u ON d.uploaded_by = u.id
             LEFT JOIN departments dept ON d.department_id = dept.id
             WHERE d.rfq_id = ? AND d.company_id = ? AND d.source_type = ?
             ORDER BY d.created_at DESC`;
    bindings = [rfqId, companyId, sourceTypeFilter];
  } else {
    query = `SELECT d.*, u.name as uploader_name, dept.department_code, dept.department_name
             FROM documents d
             LEFT JOIN users u ON d.uploaded_by = u.id
             LEFT JOIN departments dept ON d.department_id = dept.id
             WHERE d.rfq_id = ? AND d.company_id = ?
             ORDER BY d.created_at DESC`;
    bindings = [rfqId, companyId];
  }

  const { results } = await db.prepare(query).bind(...bindings).all<any>();
  const docs = results || [];

  // Group into customer_documents and department_documents
  const customerDocs: any[] = [];
  const deptDocsMap: Record<string, any[]> = {};

  // Build a dynamic source_type → department_name map from the workflow template.
  // This resolves names for dynamically created departments (e.g., "Mold Engineer")
  // whose documents may have department_id = NULL (uploaded before the dept_id fix).
  let templateSourceTypeMap: Record<string, string> = {};
  try {
    const steps = await getTemplateSteps(db, companyId);
    for (const step of steps) {
      const accessType = toAccessType(step.department_name);
      // Dynamic departments use source_type = accessType + '_review'
      templateSourceTypeMap[accessType + '_review'] = step.department_name;
      // Also map the plain access_type (for source_type values without '_review' suffix)
      templateSourceTypeMap[accessType] = step.department_name;
    }
  } catch {
    // Template lookup failed — fall through to static maps
  }

  for (const doc of docs) {
    if (doc.source_type === 'customer') {
      customerDocs.push(doc);
    } else {
      // Resolution order:
      // 1. department_name from JOIN (department_id correctly stored and matched)
      // 2. DEPT_CODE_TO_NAME for legacy department_code values
      // 3. SOURCE_TYPE_TO_NAME for known legacy source_types
      // 4. Workflow template lookup by source_type (handles dynamic departments)
      // 5. Fallback: humanize source_type
      const deptName = doc.department_name
        || DEPT_CODE_TO_NAME[doc.department_code]
        || SOURCE_TYPE_TO_NAME[doc.source_type]
        || templateSourceTypeMap[doc.source_type]
        || humanizeSourceType(doc.source_type);
      if (!deptDocsMap[deptName]) deptDocsMap[deptName] = [];
      deptDocsMap[deptName].push(doc);
    }
  }

  return json({
    customer_documents: customerDocs,
    department_documents: deptDocsMap,
  });
};

// ─── POST ────────────────────────────────────────────────────────────────────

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

  // Verify RFQ belongs to this company
  const rfq = await db.prepare('SELECT id FROM rfqs WHERE id = ? AND company_id = ?')
    .bind(rfqId, companyId).first<any>();
  if (!rfq) return json({ error: 'RFQ not found' }, 404);

  // Parse FormData
  const formData = await request.formData();
  const file = formData.get('file') as File | null;
  const category = formData.get('category') as string || '';
  const sourceType = (formData.get('source_type') as string) || 'customer';
  const departmentId = formData.get('department_id') as string | null;

  if (!file) return json({ error: 'No file provided' }, 400);

  // Validate: BD/admin can upload customer docs; department users can upload department docs
  if (sourceType === 'customer') {
    if (userAccessType !== 'business_development' && userAccessType !== 'admin') {
      return json({ error: 'Only Business Development or Admin can upload customer documents' }, 403);
    }
    if (!isValidCustomerCategory(category)) {
      return json({ error: `Invalid category. Allowed: ${CUSTOMER_CATEGORIES.join(', ')}` }, 400);
    }
  }

  // Validate file extension
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return json({ error: `File type .${ext} is not allowed. Allowed: ${[...ALLOWED_EXTENSIONS].join(', ')}` }, 400);
  }

  const ip = getClientIp(request);
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const docId = crypto.randomUUID();
  const versionId = crypto.randomUUID();

  // Generate storage path
  const storagePath = `docs/${companyId}/${rfqId}/${docId}_v1.${ext}`;

  // Compute SHA-256 checksum
  const arrayBuf = await file.arrayBuffer();
  const hashBuf = await crypto.subtle.digest('SHA-256', arrayBuf);
  const checksum = Array.from(new Uint8Array(hashBuf)).map(b => b.toString(16).padStart(2, '0')).join('');

  // Store in R2
  await storage.put(storagePath, arrayBuf, { httpMetadata: { contentType: file.type } });

  // Insert into documents table
  await db.batch([
    db.prepare(
      `INSERT INTO documents (id, company_id, rfq_id, department_id, category, file_name, original_name, file_extension, mime_type, file_size, checksum, storage_path, current_version, source_type, uploaded_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`
    ).bind(
      docId, companyId, rfqId, departmentId || null, category,
      file.name, file.name, ext, file.type, file.size,
      checksum, storagePath, sourceType, user.id, ts, ts
    ),
    db.prepare(
      `INSERT INTO document_versions (id, document_id, company_id, version_number, file_size, checksum, storage_path, uploaded_by, upload_reason, linked_rfq_revision_id, created_at)
       VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      versionId, docId, companyId, file.size, checksum, storagePath,
      user.id, null, null, ts
    ),
    db.prepare(
      `INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at)
       VALUES (?, ?, ?, 'uploaded', ?, ?, ?, ?)`
    ).bind(
      crypto.randomUUID(), companyId, docId,
      JSON.stringify({ category, source_type: sourceType, size: file.size, department_id: departmentId }),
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

// ─── DELETE ──────────────────────────────────────────────────────────────────

export const DELETE: APIRoute = async ({ params, request, locals }) => {
  const db = env.DB;
  const storage = env.STORAGE;
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  const rfqId = params.id;
  if (!rfqId) return json({ error: 'Missing RFQ ID' }, 400);

  const companyId = user.company_id;
  if (!companyId) return json({ error: 'No company context' }, 403);

  let body: any;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON body' }, 400);
  }

  const docId = body.document_id;
  if (!docId) return json({ error: 'Missing document_id in body' }, 400);

  // Fetch document - must belong to same RFQ and company
  const doc = await db.prepare(
    'SELECT * FROM documents WHERE id = ? AND rfq_id = ? AND company_id = ?'
  ).bind(docId, rfqId, companyId).first<any>();

  if (!doc) return json({ error: 'Document not found' }, 404);

  // Only the department that uploaded can delete
  // Check: user must belong to the same department as the document
  const userAccessType = resolveAccessType(user);
  let canDelete = false;

  if (doc.uploaded_by === user.id) {
    // The individual uploader can always delete their own doc (within lock rules)
    canDelete = true;
  } else if (doc.department_id) {
    // Check if the user belongs to the same department that owns this document
    const userDept = await db.prepare(
      `SELECT id FROM departments WHERE company_id = ? AND (department_name = ? OR department_code = ?)`
    ).bind(companyId, user.department || '', user.department || '').first<{ id: string }>();
    if (userDept && userDept.id === doc.department_id) {
      canDelete = true;
    }
  }

  if (!canDelete) {
    return json({ error: 'Only the department that uploaded this document can delete it' }, 403);
  }

  // Cannot delete locked documents
  if (doc.is_locked) {
    return json({ error: 'Cannot delete a locked document' }, 403);
  }

  const ip = getClientIp(request);
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);

  // Delete from R2 (all versions)
  const { results: versions } = await db.prepare(
    'SELECT storage_path FROM document_versions WHERE document_id = ?'
  ).bind(docId).all<{ storage_path: string }>();

  for (const ver of versions || []) {
    await storage.delete(ver.storage_path);
  }

  // Delete from DB
  await db.batch([
    db.prepare('DELETE FROM document_versions WHERE document_id = ?').bind(docId),
    db.prepare('DELETE FROM document_activity_logs WHERE document_id = ?').bind(docId),
    db.prepare('DELETE FROM document_downloads WHERE document_id = ?').bind(docId),
    db.prepare('DELETE FROM documents WHERE id = ?').bind(docId),
  ]);

  // Log deletion (in a separate statement since the doc is now gone)
  // We'll use audit log instead since doc_activity references are deleted
  try {
    await db.prepare(
      `INSERT INTO audit_logs (id, user_id, user_email, action, entity_type, entity_id, new_value, ip_address, created_at)
       VALUES (?, ?, ?, 'document.deleted', 'document', ?, ?, ?, ?)`
    ).bind(
      crypto.randomUUID(), user.id, user.email, docId,
      JSON.stringify({ file_name: doc.original_name, rfq_id: rfqId, source_type: doc.source_type }),
      ip, ts
    ).run();
  } catch {
    // Non-critical: audit table may not have all columns
  }

  return json({ success: true, deleted_id: docId });
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Convert a source_type string into a human-readable department name.
 * e.g., "mold_engineer_review" → "Mold Engineer"
 * Used as last-resort fallback when all other resolution methods fail.
 */
function humanizeSourceType(sourceType: string | null | undefined): string {
  if (!sourceType) return 'Unknown Department';
  // Strip common suffixes like '_review'
  const base = sourceType.replace(/_review$/, '');
  // Title-case each word
  return base
    .split('_')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function json(data: any, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
