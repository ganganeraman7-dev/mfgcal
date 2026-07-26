/**
 * Generic Reviewer Document Handler
 * ──────────────────────────────────
 * Shared logic for all reviewer department document endpoints.
 * Replaces 4 duplicated endpoint implementations with a single parameterized handler.
 *
 * Usage (from route wrapper files like mfg-review.ts):
 *   import { createDepartmentHandlers } from '../../../../../lib/documents/department-handler';
 *   const { GET, POST, PUT, DELETE } = createDepartmentHandlers('mfg-review');
 *   export { GET, POST, PUT, DELETE };
 *
 * Feature flag:
 *   - use_dynamic_workflow OFF → uses DEPARTMENT_MAP (hardcoded, matches old behavior exactly)
 *   - use_dynamic_workflow ON  → resolves from template (future departments work automatically)
 */

import type { APIRoute } from 'astro';
import { resolveAccessType } from '../rbac';
import { getClientIp } from '../audit';
import {
  useDynamicWorkflow,
  getStepByDepartmentCode,
  toAccessType,
  resolveCanonicalAccessType,
  CANONICAL_ACCESS_TYPE_MAP,
} from '../workflow/template-service';

// ─── Department Configuration ─────────────────────────────────────────────────

export interface DepartmentConfig {
  /** The access_type value that grants write permission */
  access_type: string;
  /** The source_type value stored in documents.source_type and used as category */
  source_type: string;
  /** The department_code in the departments table (for department_id lookup) */
  dept_code: string;
  /** The folder name in R2 storage path */
  storage_folder: string;
  /** Human-readable name for error messages */
  display_name: string;
}

/**
 * Static map for the 4 reviewer departments.
 * This preserves exact existing behaviour when feature flag is OFF.
 */
export const DEPARTMENT_MAP: Record<string, DepartmentConfig> = {
  'mfg-review': {
    access_type: 'manufacturing_engineering',
    source_type: 'mfg_review',
    dept_code: 'MFG_ENG',
    storage_folder: 'mfg-review',
    display_name: 'Manufacturing Engineering',
  },
  'tool-eng-review': {
    access_type: 'tool_engineering',
    source_type: 'tool_eng_review',
    dept_code: 'TOOL_ENG',
    storage_folder: 'tool-eng-review',
    display_name: 'Tool Engineering',
  },
  'material-review': {
    access_type: 'material',
    source_type: 'material_review',
    dept_code: 'MATERIAL',
    storage_folder: 'material-review',
    display_name: 'Material',
  },
  'sourcing-review': {
    access_type: 'sourcing',
    source_type: 'sourcing_review',
    dept_code: 'SOURCING',
    storage_folder: 'sourcing-review',
    display_name: 'Sourcing',
  },
};

// ─── File Validation ──────────────────────────────────────────────────────────

const ALLOWED_EXTENSIONS = new Set([
  'pdf', 'xlsx', 'xls', 'docx', 'doc', 'step', 'stp', 'dxf', 'dwg',
  'zip', 'rar', '7z', 'png', 'jpg', 'jpeg', 'gif', 'bmp', 'tif', 'tiff',
  'pptx', 'csv',
]);

const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB

// ─── Department Resolution ────────────────────────────────────────────────────

/**
 * Resolve department config from the URL slug.
 *
 * When feature flag is OFF: use DEPARTMENT_MAP (hardcoded, 4 known depts).
 * When feature flag is ON: try DEPARTMENT_MAP first (backward compat),
 * then fall back to template lookup (supports new departments).
 */
export async function resolveDepartmentConfig(
  db: D1Database,
  companyId: string,
  slug: string
): Promise<DepartmentConfig | null> {
  // Always check static map first (covers existing 4 departments regardless of flag)
  if (DEPARTMENT_MAP[slug]) {
    return DEPARTMENT_MAP[slug];
  }

  // If slug not in static map, check feature flag for dynamic resolution
  const dynamic = await useDynamicWorkflow(db, companyId);
  if (!dynamic) {
    // Feature flag OFF and slug not recognized → not a valid department
    return null;
  }

  // Dynamic resolution: convert slug to department code and look up in template
  const step = await getStepByDepartmentCode(db, companyId, slug);
  if (!step) return null;

  // Allow parallel (reviewer) departments through this endpoint unconditionally.
  // Also allow sequential departments — the active step work area uses this endpoint
  // for document upload when the sequential step owner doesn't have a dedicated section.
  // Permission enforcement happens in the POST/PUT/DELETE handlers, not here.

  const accessType = toAccessType(step.department_name);
  const sourceType = step.is_parallel === 1
    ? accessType + '_review'
    : accessType + '_step';
  const storageFolder = slug;

  // IMPORTANT: workflow_template_steps.department_id is an internal step identifier,
  // NOT a FK to departments.id. We must resolve the real departments.id via department_name.
  const dept = await db.prepare(
    `SELECT id FROM departments WHERE company_id = ? AND LOWER(department_name) = LOWER(?) AND is_active = 1 LIMIT 1`
  ).bind(companyId, step.department_name).first<{ id: string }>();

  return {
    access_type: accessType,
    source_type: sourceType,
    dept_code: dept ? ('__direct_id__' + dept.id) : '__none__',
    storage_folder: storageFolder,
    display_name: step.department_name,
  };
}

// ─── Handler Factory ──────────────────────────────────────────────────────────

/**
 * Create GET/POST/PUT/DELETE Astro API route handlers for a specific department slug.
 * Used by backward-compatible wrapper route files.
 *
 * Each handler resolves env.DB and env.STORAGE at request time from cloudflare:workers.
 */
export function createDepartmentHandlers(departmentSlug: string) {
  const GET: APIRoute = async (context) => {
    const { env } = await import('cloudflare:workers');
    context.params.department = departmentSlug;
    return handleGET(env.DB, context);
  };
  const POST: APIRoute = async (context) => {
    const { env } = await import('cloudflare:workers');
    context.params.department = departmentSlug;
    return handlePOST(env.DB, env.STORAGE, context);
  };
  const PUT: APIRoute = async (context) => {
    const { env } = await import('cloudflare:workers');
    context.params.department = departmentSlug;
    return handlePUT(env.DB, env.STORAGE, context);
  };
  const DELETE: APIRoute = async (context) => {
    const { env } = await import('cloudflare:workers');
    context.params.department = departmentSlug;
    return handleDELETE(env.DB, env.STORAGE, context);
  };
  return { GET, POST, PUT, DELETE };
}

// ─── GET ─────────────────────────────────────────────────────────────────────
// Returns department review documents with count + validation status

export async function handleGET(db: D1Database, { params, locals }: any): Promise<Response> {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  const rfqId = params.id;
  const deptSlug = params.department;
  if (!rfqId) return json({ error: 'Missing RFQ ID' }, 400);
  if (!deptSlug) return json({ error: 'Missing department' }, 400);

  const companyId = user.company_id;
  if (!companyId) return json({ error: 'No company context' }, 403);

  const config = await resolveDepartmentConfig(db, companyId, deptSlug);
  if (!config) return json({ error: 'Department not found' }, 404);

  // Verify RFQ belongs to this company
  const rfq = await db.prepare('SELECT id, status FROM rfqs WHERE id = ? AND company_id = ?')
    .bind(rfqId, companyId).first<{ id: string; status: string }>();
  if (!rfq) return json({ error: 'RFQ not found' }, 404);

  // Get all documents for this department's source_type
  const { results: docs } = await db.prepare(
    `SELECT d.*, u.name as uploader_name
     FROM documents d
     LEFT JOIN users u ON d.uploaded_by = u.id
     WHERE d.rfq_id = ? AND d.company_id = ? AND d.source_type = ?
     ORDER BY d.created_at`
  ).bind(rfqId, companyId, config.source_type).all<any>();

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
}

// ─── POST ────────────────────────────────────────────────────────────────────
// Upload a new review document

export async function handlePOST(db: D1Database, storage: R2Bucket, { params, request, locals }: any): Promise<Response> {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  const rfqId = params.id;
  const deptSlug = params.department;
  if (!rfqId) return json({ error: 'Missing RFQ ID' }, 400);
  if (!deptSlug) return json({ error: 'Missing department' }, 400);

  const userAccessType = resolveAccessType(user);
  const companyId = user.company_id;
  if (!companyId) return json({ error: 'No company context' }, 403);

  const config = await resolveDepartmentConfig(db, companyId, deptSlug);
  if (!config) return json({ error: 'Department not found' }, 404);

  // Only the owning department can upload their review documents
  // In dynamic mode: check if user is assigned to a task for this department
  const isDynamicForPermCheck = await useDynamicWorkflow(db, companyId);
  if (isDynamicForPermCheck) {
    // Check 1: user has an active parallel department task (parallel review)
    const hasTaskForDept = await db.prepare(
      `SELECT dt.id FROM rfq_department_tasks dt
       JOIN departments d ON dt.department_id = d.id
       WHERE dt.rfq_id = ? AND dt.company_id = ? AND dt.assigned_to = ?
         AND LOWER(REPLACE(d.department_name, ' ', '_')) = ?
         AND dt.status NOT IN ('completed', 'rejected')`
    ).bind(rfqId, companyId, user.id, config.access_type).first<{ id: string }>();

    // Check 2: user is the current sequential step owner (active step work area)
    let isSequentialStepOwner = false;
    if (!hasTaskForDept) {
      try {
        const stepOwnerCheck = await db.prepare(
          `SELECT wts.department_name, wts.is_parallel
           FROM workflow_instances wi
           JOIN workflow_template_steps wts ON wi.current_step_id = wts.id
           WHERE wi.rfq_id = ? AND wi.company_id = ? AND wi.status = 'active'
           LIMIT 1`
        ).bind(rfqId, companyId).first<{ department_name: string; is_parallel: number }>();
        if (stepOwnerCheck && stepOwnerCheck.is_parallel === 0) {
          const stepAccessType = stepOwnerCheck.department_name.toLowerCase().replace(/\s+/g, '_');
          // Match user against step via direct code OR canonical equivalence.
          // e.g. userAccessType='customer_pricing' matches stepAccessType='commercial'
          // because resolveCanonicalAccessType('Commercial') → 'customer_pricing'.
          const stepCanonical = resolveCanonicalAccessType(stepOwnerCheck.department_name);
          if (userAccessType === stepAccessType
            || userAccessType === config.access_type
            || userAccessType === stepCanonical
            || (CANONICAL_ACCESS_TYPE_MAP[config.access_type] && userAccessType === CANONICAL_ACCESS_TYPE_MAP[config.access_type])) {
            isSequentialStepOwner = true;
          }
        }
      } catch { /* workflow tables may not exist */ }
    }

    if (!hasTaskForDept && !isSequentialStepOwner && userAccessType !== 'admin' && userAccessType !== 'business_development') {
      return json({ error: `Only assigned ${config.display_name} reviewers can upload documents` }, 403);
    }
  } else {
    if (userAccessType !== config.access_type) {
      return json({ error: `Only ${config.display_name} can upload review documents` }, 403);
    }
  }

  // Verify RFQ belongs to this company
  const rfq = await db.prepare('SELECT id, status FROM rfqs WHERE id = ? AND company_id = ?')
    .bind(rfqId, companyId).first<{ id: string; status: string }>();
  if (!rfq) return json({ error: 'RFQ not found' }, 404);

  // Only allow uploads during the relevant workflow stage.
  // Parallel reviews: status must be 'parallel_review' (legacy) or user has active task (dynamic).
  // Sequential steps: the current workflow step must be owned by the user's department.
  if (!isDynamicForPermCheck && rfq.status !== 'parallel_review') {
    return json({ error: `Cannot upload review documents in current status: ${rfq.status}` }, 400);
  }
  if (isDynamicForPermCheck) {
    // In dynamic mode, allow uploads if the user has an active department task OR is the sequential step owner
    const activeTask = await db.prepare(
      `SELECT id FROM rfq_department_tasks WHERE rfq_id = ? AND company_id = ? AND assigned_to = ? AND status NOT IN ('completed', 'rejected')`
    ).bind(rfqId, companyId, user.id).first<{ id: string }>();
    if (!activeTask) {
      // Check if the user is the current sequential step owner
      let isActiveStepOwner = false;
      try {
        const stepCheck = await db.prepare(
          `SELECT wts.department_name, wts.is_parallel
           FROM workflow_instances wi
           JOIN workflow_template_steps wts ON wi.current_step_id = wts.id
           WHERE wi.rfq_id = ? AND wi.company_id = ? AND wi.status = 'active'
           LIMIT 1`
        ).bind(rfqId, companyId).first<{ department_name: string; is_parallel: number }>();
        if (stepCheck && stepCheck.is_parallel === 0) {
          const stepAccessType = stepCheck.department_name.toLowerCase().replace(/\s+/g, '_');
          const stepCanonical2 = resolveCanonicalAccessType(stepCheck.department_name);
          if (userAccessType === stepAccessType
            || userAccessType === config.access_type
            || userAccessType === stepCanonical2
            || (CANONICAL_ACCESS_TYPE_MAP[config.access_type] && userAccessType === CANONICAL_ACCESS_TYPE_MAP[config.access_type])) {
            isActiveStepOwner = true;
          }
        }
      } catch { /* workflow tables may not exist */ }
      if (!isActiveStepOwner) {
        return json({ error: `Cannot upload documents: no active task assigned to you for this RFQ.` }, 400);
      }
    }
  }

  // Check if documents are already locked (review already submitted)
  const lockedCheck = await db.prepare(
    `SELECT id FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = ? AND is_locked = 1 LIMIT 1`
  ).bind(rfqId, companyId, config.source_type).first<{ id: string }>();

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

  // Get the real department ID from the departments table for this company.
  // NOTE: workflow_template_steps.department_id is NOT a FK to departments.id.
  // Resolution MUST go through department_name or department_code.
  let departmentId: string | null = null;
  if (config.dept_code.startsWith('__direct_id__')) {
    // Dynamic department: already resolved to real departments.id during resolveDepartmentConfig()
    departmentId = config.dept_code.replace('__direct_id__', '') || null;
  } else if (config.dept_code === '__none__') {
    // Department not found in departments table — use NULL (FK allows NULL via ON DELETE SET NULL)
    departmentId = null;
  } else {
    // Legacy department: look up by department_code
    const dept = await db.prepare(
      `SELECT id FROM departments WHERE company_id = ? AND department_code = ? LIMIT 1`
    ).bind(companyId, config.dept_code).first<{ id: string }>();
    departmentId = dept?.id || null;
  }

  const ip = getClientIp(request);
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const docId = crypto.randomUUID();
  const versionId = crypto.randomUUID();

  // Generate storage path
  const storagePath = `docs/${companyId}/${rfqId}/${config.storage_folder}/${docId}_v1.${ext}`;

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
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)`
    ).bind(
      docId, companyId, rfqId, departmentId,
      config.source_type, // category
      file.name, file.name, ext, file.type, file.size,
      checksum, storagePath,
      config.source_type, // source_type
      documentName.trim(), remarks?.trim() || null,
      user.id, ts, ts
    ),
    db.prepare(
      `INSERT INTO document_versions (id, document_id, company_id, version_number, file_size, checksum, storage_path, uploaded_by, upload_reason, linked_rfq_revision_id, created_at)
       VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      versionId, docId, companyId, file.size, checksum, storagePath,
      user.id, `${config.display_name} review: ${documentName.trim()}`, null, ts
    ),
    db.prepare(
      `INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at)
       VALUES (?, ?, ?, 'uploaded', ?, ?, ?, ?)`
    ).bind(
      crypto.randomUUID(), companyId, docId,
      JSON.stringify({ source_type: config.source_type, department_id: departmentId, document_name: documentName.trim(), size: file.size }),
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
}

// ─── PUT ─────────────────────────────────────────────────────────────────────
// Replace an existing document (new file upload, keeps same document_id)

export async function handlePUT(db: D1Database, storage: R2Bucket, { params, request, locals }: any): Promise<Response> {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  const rfqId = params.id;
  const deptSlug = params.department;
  if (!rfqId) return json({ error: 'Missing RFQ ID' }, 400);
  if (!deptSlug) return json({ error: 'Missing department' }, 400);

  const userAccessType = resolveAccessType(user);
  const companyId = user.company_id;
  if (!companyId) return json({ error: 'No company context' }, 403);

  const config = await resolveDepartmentConfig(db, companyId, deptSlug);
  if (!config) return json({ error: 'Department not found' }, 404);

  // Permission check — matches POST: dynamic workflow uses task assignment, legacy uses access_type
  const isDynamicForPermCheck = await useDynamicWorkflow(db, companyId);
  if (isDynamicForPermCheck) {
    const hasTaskForDept = await db.prepare(
      `SELECT dt.id FROM rfq_department_tasks dt
       JOIN departments d ON dt.department_id = d.id
       WHERE dt.rfq_id = ? AND dt.company_id = ? AND dt.assigned_to = ?
         AND LOWER(REPLACE(d.department_name, ' ', '_')) = ?
         AND dt.status NOT IN ('completed', 'rejected')`
    ).bind(rfqId, companyId, user.id, config.access_type).first<{ id: string }>();
    if (!hasTaskForDept && userAccessType !== 'admin' && userAccessType !== 'business_development') {
      return json({ error: `Only assigned ${config.display_name} reviewers can replace documents` }, 403);
    }
  } else {
    if (userAccessType !== config.access_type) {
      return json({ error: `Only ${config.display_name} can replace review documents` }, 403);
    }
  }

  // Verify RFQ belongs to this company
  const rfq = await db.prepare('SELECT id, status FROM rfqs WHERE id = ? AND company_id = ?')
    .bind(rfqId, companyId).first<{ id: string; status: string }>();
  if (!rfq) return json({ error: 'RFQ not found' }, 404);

  // Status check — matches POST: legacy requires parallel_review, dynamic requires active task
  if (!isDynamicForPermCheck && rfq.status !== 'parallel_review') {
    return json({ error: `Cannot replace review documents in current status: ${rfq.status}` }, 400);
  }
  if (isDynamicForPermCheck) {
    const activeTask = await db.prepare(
      `SELECT id FROM rfq_department_tasks WHERE rfq_id = ? AND company_id = ? AND assigned_to = ? AND status NOT IN ('completed', 'rejected')`
    ).bind(rfqId, companyId, user.id).first<{ id: string }>();
    if (!activeTask) {
      return json({ error: `Cannot replace review documents: no active task assigned to you for this RFQ.` }, 400);
    }
  }

  // Check if documents are already locked (review already submitted)
  const lockedCheck = await db.prepare(
    `SELECT id FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = ? AND is_locked = 1 LIMIT 1`
  ).bind(rfqId, companyId, config.source_type).first<{ id: string }>();
  if (lockedCheck) {
    return json({ error: 'Cannot replace a locked document. Review already submitted.' }, 403);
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
    `SELECT * FROM documents WHERE id = ? AND rfq_id = ? AND company_id = ? AND source_type = ?`
  ).bind(documentId, rfqId, companyId, config.source_type).first<any>();

  if (!doc) return json({ error: 'Document not found' }, 404);

  // Individual document lock check (belt-and-suspenders with the batch check above)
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
    const storagePath = `docs/${companyId}/${rfqId}/${config.storage_folder}/${documentId}_v${nextVersion}.${ext}`;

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
}

// ─── DELETE ──────────────────────────────────────────────────────────────────
// Remove a document before submission

export async function handleDELETE(db: D1Database, storage: R2Bucket, { params, request, locals }: any): Promise<Response> {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  const rfqId = params.id;
  const deptSlug = params.department;
  if (!rfqId) return json({ error: 'Missing RFQ ID' }, 400);
  if (!deptSlug) return json({ error: 'Missing department' }, 400);

  const userAccessType = resolveAccessType(user);
  const companyId = user.company_id;
  if (!companyId) return json({ error: 'No company context' }, 403);

  const config = await resolveDepartmentConfig(db, companyId, deptSlug);
  if (!config) return json({ error: 'Department not found' }, 404);

  // Permission check — matches POST: dynamic workflow uses task assignment, legacy uses access_type
  const isDynamicForPermCheck = await useDynamicWorkflow(db, companyId);
  if (isDynamicForPermCheck) {
    const hasTaskForDept = await db.prepare(
      `SELECT dt.id FROM rfq_department_tasks dt
       JOIN departments d ON dt.department_id = d.id
       WHERE dt.rfq_id = ? AND dt.company_id = ? AND dt.assigned_to = ?
         AND LOWER(REPLACE(d.department_name, ' ', '_')) = ?
         AND dt.status NOT IN ('completed', 'rejected')`
    ).bind(rfqId, companyId, user.id, config.access_type).first<{ id: string }>();
    if (!hasTaskForDept && userAccessType !== 'admin' && userAccessType !== 'business_development') {
      return json({ error: `Only assigned ${config.display_name} reviewers can delete documents` }, 403);
    }
  } else {
    if (userAccessType !== config.access_type) {
      return json({ error: `Only ${config.display_name} can delete review documents` }, 403);
    }
  }

  // Verify RFQ belongs to this company
  const rfq = await db.prepare('SELECT id, status FROM rfqs WHERE id = ? AND company_id = ?')
    .bind(rfqId, companyId).first<{ id: string; status: string }>();
  if (!rfq) return json({ error: 'RFQ not found' }, 404);

  // Status check — matches POST: legacy requires parallel_review, dynamic requires active task
  if (!isDynamicForPermCheck && rfq.status !== 'parallel_review') {
    return json({ error: `Cannot delete review documents in current status: ${rfq.status}` }, 400);
  }
  if (isDynamicForPermCheck) {
    const activeTask = await db.prepare(
      `SELECT id FROM rfq_department_tasks WHERE rfq_id = ? AND company_id = ? AND assigned_to = ? AND status NOT IN ('completed', 'rejected')`
    ).bind(rfqId, companyId, user.id).first<{ id: string }>();
    if (!activeTask) {
      return json({ error: `Cannot delete review documents: no active task assigned to you for this RFQ.` }, 400);
    }
  }

  // Check if documents are already locked (review already submitted)
  const lockedCheck = await db.prepare(
    `SELECT id FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = ? AND is_locked = 1 LIMIT 1`
  ).bind(rfqId, companyId, config.source_type).first<{ id: string }>();
  if (lockedCheck) {
    return json({ error: 'Cannot delete a locked document. Review already submitted.' }, 403);
  }

  let body: any;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON body' }, 400);
  }

  const docId = body.document_id;
  if (!docId) return json({ error: 'Missing document_id in body' }, 400);

  // Fetch document - must belong to this department's source_type
  const doc = await db.prepare(
    `SELECT * FROM documents WHERE id = ? AND rfq_id = ? AND company_id = ? AND source_type = ?`
  ).bind(docId, rfqId, companyId, config.source_type).first<any>();

  if (!doc) return json({ error: 'Document not found' }, 404);

  // Individual document lock check (belt-and-suspenders with the batch check above)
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
      JSON.stringify({ file_name: doc.original_name, document_name: doc.document_name, rfq_id: rfqId, source_type: config.source_type }),
      ip, ts
    ).run();
  } catch {
    // Non-critical
  }

  return json({ success: true, deleted_id: docId });
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function json(data: any, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
