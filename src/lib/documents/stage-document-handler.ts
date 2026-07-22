/**
 * Stage Document Handler — Generic engine for ALL document endpoints.
 * ──────────────────────────────────────────────────────────────────
 * Extends the reviewer-focused department-handler.ts (Task #1) to support
 * all remaining document stages:
 *   - customer-pricing
 *   - management-review
 *   - pd-consolidation
 *   - quote-ready
 *   - quote-submitted
 *   - department-handoff
 *
 * Each stage provides a StageDocumentConfig that describes:
 *   - access control (who can read/write)
 *   - allowed RFQ statuses for mutations
 *   - locking behaviour
 *   - source_type / storage folder
 *   - optional GET enrichment (extra data returned beyond documents)
 *   - optional POST hooks (JSON actions, auto-lock, etc.)
 *
 * Usage (from route wrapper):
 *   import { createStageHandlers } from '../../../../../lib/documents/stage-document-handler';
 *   import { CUSTOMER_PRICING_CONFIG } from '../../../../../lib/documents/stage-configs';
 *   export const { GET, POST, PUT, DELETE } = createStageHandlers(CUSTOMER_PRICING_CONFIG);
 */

import type { APIRoute } from 'astro';
import { resolveAccessType } from '../rbac';
import { getClientIp } from '../audit';
import { useDynamicWorkflow, resolveCanonicalAccessType } from '../workflow/template-service';
import { getWorkflowState } from '../workflow/engine';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface StageDocumentConfig {
  /** URL slug (used for storage folder naming) */
  slug: string;
  /** source_type stored in documents table */
  source_type: string;
  /** Department code for lookup in departments table */
  dept_code: string;
  /** Storage subfolder under docs/{company}/{rfq}/ */
  storage_folder: string;
  /** Human-readable name for error messages */
  display_name: string;
  /** Category value in documents table */
  category: string;

  /**
   * Access control: who can upload/replace/delete.
   * Array of access_type values that have write permission.
   */
  write_access: string[];

  /**
   * Access control for DELETE (if different from write_access).
   * Falls back to write_access if not specified.
   */
  delete_access?: string[];

  /**
   * RFQ statuses that allow uploads/mutations.
   * If empty/undefined, any status is allowed.
   * NOTE: For dynamic workflows, prefer allowed_screen_keys instead.
   */
  allowed_statuses?: string[];

  /**
   * Workflow screen_keys that allow uploads/mutations.
   * When set, the handler resolves the current workflow step's screen_key
   * from workflow_instances and checks against this list.
   * This enables template-driven validation without hardcoded status strings.
   *
   * Example: customer-pricing allows uploads when screen_key = 'cost_entry',
   * regardless of whether rfq.status is 'costing' or 'commercial'.
   */
  allowed_screen_keys?: string[];

  /**
   * How to determine if documents are locked.
   * - 'field': check documents.is_locked field (default)
   * - 'status': locked when rfq.status is in locked_statuses set
   * - 'always': documents are always created locked (quote-submitted)
   */
  lock_mode: 'field' | 'status' | 'always';

  /**
   * RFQ statuses that make documents locked (for lock_mode='status').
   */
  locked_statuses?: string[];

  /**
   * Whether PUT and DELETE are supported. Default true.
   */
  supports_put?: boolean;
  supports_delete?: boolean;

  /**
   * If true, POST auto-locks documents (is_locked = 1 on insert).
   */
  auto_lock_on_create?: boolean;

  /**
   * Optional: custom GET enrichment function.
   * Returns additional data merged into GET response.
   */
  getEnrichment?: (db: D1Database, rfqId: string, companyId: string, rfq: any) => Promise<Record<string, any>>;

  /**
   * Optional: custom JSON POST handler for non-file actions.
   * Return a Response to short-circuit, or null to continue with file upload flow.
   */
  jsonPostHandler?: (db: D1Database, rfqId: string, companyId: string, user: any, body: any, request: Request) => Promise<Response | null>;

  /**
   * Optional: custom POST form data fields beyond file/document_name/remarks.
   * Called after file validation, returns extra bindings for the document insert.
   */
  extraPostFields?: (formData: FormData, db: D1Database, rfqId: string, companyId: string) => Promise<{ department_id?: string; source_type_override?: string; error?: string } | null>;

  /**
   * Optional: custom storage path builder.
   * If not provided, uses: docs/{companyId}/{rfqId}/{storage_folder}/{docId}_v{version}.{ext}
   * Department-handoff uses this to add a department_id subfolder.
   */
  buildStoragePath?: (companyId: string, rfqId: string, docId: string, version: number, ext: string, departmentId: string | null) => string;

  /**
   * Optional: custom validation on GET for the documents list query.
   * Returns modified SQL WHERE clause additions. Default: source_type filter.
   */
  customGetQuery?: (db: D1Database, rfqId: string, companyId: string) => Promise<{ documents: any[]; }>;
}

// ─── File Validation (shared) ─────────────────────────────────────────────────

const ALLOWED_EXTENSIONS = new Set([
  'pdf', 'xlsx', 'xls', 'docx', 'doc', 'step', 'stp', 'dxf', 'dwg',
  'zip', 'rar', '7z', 'png', 'jpg', 'jpeg', 'gif', 'bmp', 'tif', 'tiff',
  'pptx', 'csv',
]);

const ALLOWED_EXTENSIONS_EXTENDED = new Set([
  ...ALLOWED_EXTENSIONS, 'msg', 'eml',
]);

const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB

export { ALLOWED_EXTENSIONS, ALLOWED_EXTENSIONS_EXTENDED, MAX_FILE_SIZE };

// ─── Helpers ──────────────────────────────────────────────────────────────────

function json(data: any, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function hasWriteAccess(userAccessType: string, config: StageDocumentConfig, dynamicAllowed?: boolean): boolean {
  if (dynamicAllowed) return true;
  return config.write_access.includes(userAccessType);
}

function hasDeleteAccess(userAccessType: string, config: StageDocumentConfig, dynamicAllowed?: boolean): boolean {
  if (dynamicAllowed) return true;
  const deleteList = config.delete_access || config.write_access;
  return deleteList.includes(userAccessType);
}

function isLocked(config: StageDocumentConfig, rfq: any, doc?: any): boolean {
  switch (config.lock_mode) {
    case 'status':
      return config.locked_statuses?.includes(rfq.status) ?? false;
    case 'always':
      return true;
    case 'field':
    default:
      return doc?.is_locked === 1;
  }
}

function validateFile(file: File, allowExtended = false): string | null {
  if (file.size > MAX_FILE_SIZE) {
    return 'File too large. Maximum size is 50 MB.';
  }
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const allowed = allowExtended ? ALLOWED_EXTENSIONS_EXTENDED : ALLOWED_EXTENSIONS;
  if (!allowed.has(ext)) {
    return `File type .${ext} is not allowed. Allowed: ${[...allowed].join(', ')}`;
  }
  return null;
}

export { json, hasWriteAccess, hasDeleteAccess, isLocked, validateFile };


// ─── Workflow-Aware Status Validation ─────────────────────────────────────────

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
async function isStatusAllowedForMutation(
  db: D1Database,
  rfq: { id: string; status: string },
  companyId: string,
  config: StageDocumentConfig
): Promise<{ allowed: boolean; reason?: string }> {
  const hasStatusRestriction = config.allowed_statuses && config.allowed_statuses.length > 0;
  const hasScreenKeyRestriction = config.allowed_screen_keys && config.allowed_screen_keys.length > 0;

  // No restrictions configured → always allowed
  if (!hasStatusRestriction && !hasScreenKeyRestriction) {
    return { allowed: true };
  }

  // Step 2: Direct legacy status match (fast path for manufacturing workflows)
  if (hasStatusRestriction && config.allowed_statuses!.includes(rfq.status)) {
    return { allowed: true };
  }

  // Step 3: Resolve current workflow step's screen_key from workflow_instances
  if (hasScreenKeyRestriction) {
    try {
      const instance = await db.prepare(
        `SELECT wts.screen_key
         FROM workflow_instances wi
         JOIN workflow_template_steps wts ON wi.current_step_id = wts.id
         WHERE wi.rfq_id = ? AND wi.company_id = ? AND wi.status = 'active'
         LIMIT 1`
      ).bind(rfq.id, companyId).first<{ screen_key: string }>();

      if (instance?.screen_key && config.allowed_screen_keys!.includes(instance.screen_key)) {
        return { allowed: true };
      }
    } catch {
      // workflow_instances table may not exist (pre-migration) — fall through
    }
  }

  // Step 3b: If we have screen_key restrictions but no workflow_instances row,
  // try resolving the rfq.status as a department slug → find matching template step → check screen_key.
  // This handles the case where workflow_instances hasn't been backfilled for older RFQs.
  if (hasScreenKeyRestriction) {
    try {
      const normalized = rfq.status.toLowerCase().replace(/[-\s]+/g, '_');
      const stepByDeptName = await db.prepare(
        `SELECT wts.screen_key
         FROM workflow_template_steps wts
         JOIN workflow_templates wt ON wts.template_id = wt.id
         WHERE wt.company_id = ? AND wt.is_active = 1
           AND LOWER(REPLACE(wts.department_name, ' ', '_')) = ?
         LIMIT 1`
      ).bind(companyId, normalized).first<{ screen_key: string }>();

      if (stepByDeptName?.screen_key && config.allowed_screen_keys!.includes(stepByDeptName.screen_key)) {
        return { allowed: true };
      }
    } catch {
      // Template tables may not exist — fall through to rejection
    }
  }

  // All checks failed
  return {
    allowed: false,
    reason: `Cannot upload documents in current status: ${rfq.status}`,
  };
}


// ─── Handler Factory ──────────────────────────────────────────────────────────

/**
 * Create GET/POST/PUT/DELETE Astro API route handlers for a given stage config.
 * Used by backward-compatible wrapper route files.
 */
export function createStageHandlers(config: StageDocumentConfig) {
  const GET: APIRoute = async (context) => {
    const { env } = await import('cloudflare:workers');
    return stageGET(env.DB, config, context);
  };

  const POST: APIRoute = async (context) => {
    const { env } = await import('cloudflare:workers');
    return stagePOST(env.DB, env.STORAGE, config, context);
  };

  const handlers: Record<string, APIRoute> = { GET, POST };

  if (config.supports_put !== false) {
    handlers.PUT = async (context) => {
      const { env } = await import('cloudflare:workers');
      return stagePUT(env.DB, env.STORAGE, config, context);
    };
  }

  if (config.supports_delete !== false) {
    handlers.DELETE = async (context) => {
      const { env } = await import('cloudflare:workers');
      return stageDELETE(env.DB, env.STORAGE, config, context);
    };
  }

  return handlers as { GET: APIRoute; POST: APIRoute; PUT?: APIRoute; DELETE?: APIRoute };
}

// ─── GET Handler ──────────────────────────────────────────────────────────────

async function stageGET(db: D1Database, config: StageDocumentConfig, { params, locals }: any): Promise<Response> {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  const rfqId = params.id;
  if (!rfqId) return json({ error: 'Missing RFQ ID' }, 400);

  const companyId = user.company_id;
  if (!companyId) return json({ error: 'No company context' }, 403);

  // Verify RFQ belongs to company — select broadly for enrichment functions
  const rfq = await db.prepare(
    `SELECT * FROM rfqs WHERE id = ? AND company_id = ?`
  ).bind(rfqId, companyId).first<any>();
  if (!rfq) return json({ error: 'RFQ not found' }, 404);

  // Fetch documents (custom query or standard)
  let allDocs: any[];
  if (config.customGetQuery) {
    const result = await config.customGetQuery(db, rfqId, companyId);
    allDocs = result.documents;
  } else {
    const { results } = await db.prepare(
      `SELECT d.*, u.name as uploader_name
       FROM documents d
       LEFT JOIN users u ON d.uploaded_by = u.id
       WHERE d.rfq_id = ? AND d.company_id = ? AND d.source_type = ?
       ORDER BY d.created_at`
    ).bind(rfqId, companyId, config.source_type).all<any>();
    allDocs = results || [];
  }

  const documentCount = allDocs.length;
  const locked = isLocked(config, rfq, allDocs[0]);

  // Base response
  const response: Record<string, any> = {
    documents: allDocs,
    validation: {
      document_count: documentCount,
      is_satisfied: documentCount >= 1,
      is_locked: locked,
    },
    rfq_status: rfq.status,
  };

  // Merge enrichment data if provided
  if (config.getEnrichment) {
    const extra = await config.getEnrichment(db, rfqId, companyId, rfq);
    Object.assign(response, extra);
  }

  return json(response);
}


// ─── POST Handler ─────────────────────────────────────────────────────────────

async function stagePOST(db: D1Database, storage: R2Bucket, config: StageDocumentConfig, { params, request, locals }: any): Promise<Response> {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  const rfqId = params.id;
  if (!rfqId) return json({ error: 'Missing RFQ ID' }, 400);

  const userAccessType = resolveAccessType(user);
  const companyId = user.company_id;
  if (!companyId) return json({ error: 'No company context' }, 403);

  // Handle JSON POST actions (e.g. management clarification)
  const contentType = request.headers.get('content-type') || '';
  if (contentType.includes('application/json') && config.jsonPostHandler) {
    // Permission check — same as file upload
    if (!hasWriteAccess(userAccessType, config)) {
      return json({ error: `Only ${config.display_name} can perform this action` }, 403);
    }
    const body = await request.json();
    const result = await config.jsonPostHandler(db, rfqId, companyId, user, body, request);
    if (result) return result;
    // If handler returns null, fall through — but JSON requests can't have files
    return json({ error: 'Unknown JSON action' }, 400);
  }

  // Permission check — dynamic workflow uses step ownership instead of hardcoded write_access
  let dynamicWriteAllowed = false;
  if (config.allowed_screen_keys && config.allowed_screen_keys.length > 0) {
    try {
      const isDynamic = await useDynamicWorkflow(db, companyId);
      if (isDynamic) {
        // Admin always has write access
        if (userAccessType === 'admin') {
          dynamicWriteAllowed = true;
        } else {
          // Check if user's access_type matches the current workflow step's department
          const rfqForPerm = await db.prepare('SELECT id, status FROM rfqs WHERE id = ? AND company_id = ?')
            .bind(rfqId, companyId).first<{ id: string; status: string }>() || { id: rfqId, status: '' };
          const state = await getWorkflowState(db, rfqForPerm.id, companyId);
          if (state && state.currentStep) {
            const stepOwnerAccessType = resolveCanonicalAccessType(state.currentStep.department_name);
            if (userAccessType === stepOwnerAccessType) {
              dynamicWriteAllowed = true;
            }
          }
        }
      }
    } catch {
      // Template tables may not exist — fall back to hardcoded write_access
    }
  }
  if (!hasWriteAccess(userAccessType, config, dynamicWriteAllowed)) {
    return json({ error: `Only ${config.display_name} can upload documents` }, 403);
  }

  // Verify RFQ
  const rfq = await db.prepare('SELECT id, status FROM rfqs WHERE id = ? AND company_id = ?')
    .bind(rfqId, companyId).first<{ id: string; status: string }>();
  if (!rfq) return json({ error: 'RFQ not found' }, 404);

  // Status check — workflow-aware (resolves screen_key for dynamic workflows)
  const statusCheck = await isStatusAllowedForMutation(db, rfq, companyId, config);
  if (!statusCheck.allowed) {
    return json({ error: statusCheck.reason }, 400);
  }

  // Lock check (existing docs locked = no more uploads)
  if (config.lock_mode === 'field') {
    const lockedCheck = await db.prepare(
      `SELECT id FROM documents WHERE rfq_id = ? AND company_id = ? AND source_type = ? AND is_locked = 1 LIMIT 1`
    ).bind(rfqId, companyId, config.source_type).first<{ id: string }>();
    if (lockedCheck) {
      return json({ error: `${config.display_name} already submitted. Documents are locked.` }, 403);
    }
  }

  // Parse FormData
  const formData = await request.formData();
  const file = formData.get('file') as File | null;
  const documentName = formData.get('document_name') as string | null;
  const remarks = formData.get('remarks') as string | null;

  if (!file) return json({ error: 'No file provided' }, 400);
  if (!documentName || !documentName.trim()) return json({ error: 'document_name is required' }, 400);

  // File validation
  const fileError = validateFile(file, config.slug === 'quote-submitted');
  if (fileError) return json({ error: fileError }, 400);

  const ext = file.name.split('.').pop()?.toLowerCase() || '';

  // Resolve department_id and possible source_type override
  let departmentId: string | null = null;
  let sourceType = config.source_type;
  let storagePath: string;

  if (config.extraPostFields) {
    const extra = await config.extraPostFields(formData, db, rfqId, companyId);
    if (extra === null) {
      return json({ error: 'Required field validation failed' }, 400);
    }
    if (extra.error) {
      return json({ error: extra.error }, 400);
    }
    if (extra.department_id) departmentId = extra.department_id;
    if (extra.source_type_override) sourceType = extra.source_type_override;
  }

  // If no custom department_id, look it up from config.dept_code
  if (!departmentId && config.dept_code) {
    if (config.dept_code.startsWith('__direct_id__')) {
      // Dynamic department: dept_code contains the direct departments.id
      departmentId = config.dept_code.replace('__direct_id__', '');
    } else {
      const dept = await db.prepare(
        `SELECT id FROM departments WHERE company_id = ? AND department_code = ? LIMIT 1`
      ).bind(companyId, config.dept_code).first<{ id: string }>();
      departmentId = dept?.id || null;
    }
  }

  const ip = getClientIp(request);
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const docId = crypto.randomUUID();
  const versionId = crypto.randomUUID();

  storagePath = config.buildStoragePath
    ? config.buildStoragePath(companyId, rfqId, docId, 1, ext, departmentId)
    : `docs/${companyId}/${rfqId}/${config.storage_folder}/${docId}_v1.${ext}`;

  // Compute checksum + store in R2
  const arrayBuf = await file.arrayBuffer();
  const hashBuf = await crypto.subtle.digest('SHA-256', arrayBuf);
  const checksum = Array.from(new Uint8Array(hashBuf)).map(b => b.toString(16).padStart(2, '0')).join('');

  await storage.put(storagePath, arrayBuf, { httpMetadata: { contentType: file.type } });

  // Determine is_locked for insert
  const insertLocked = config.auto_lock_on_create ? 1 : 0;

  // Insert document + version + activity log
  await db.batch([
    db.prepare(
      `INSERT INTO documents (id, company_id, rfq_id, department_id, category, file_name, original_name, file_extension, mime_type, file_size, checksum, storage_path, current_version, source_type, document_name, remarks, is_locked, uploaded_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      docId, companyId, rfqId, departmentId,
      config.category,
      file.name, file.name, ext, file.type, file.size,
      checksum, storagePath,
      sourceType, documentName.trim(), remarks?.trim() || null,
      insertLocked,
      user.id, ts, ts
    ),
    db.prepare(
      `INSERT INTO document_versions (id, document_id, company_id, version_number, file_size, checksum, storage_path, uploaded_by, upload_reason, linked_rfq_revision_id, created_at)
       VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      versionId, docId, companyId, file.size, checksum, storagePath,
      user.id, `${config.display_name}: ${documentName.trim()}`, null, ts
    ),
    db.prepare(
      `INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at)
       VALUES (?, ?, ?, 'uploaded', ?, ?, ?, ?)`
    ).bind(
      crypto.randomUUID(), companyId, docId,
      JSON.stringify({ source_type: sourceType, department_id: departmentId, document_name: documentName.trim(), size: file.size }),
      user.id, ip, ts
    ),
  ]);

  const newDoc = await db.prepare(
    `SELECT d.*, u.name as uploader_name
     FROM documents d LEFT JOIN users u ON d.uploaded_by = u.id
     WHERE d.id = ?`
  ).bind(docId).first<any>();

  return json(newDoc, 201);
}


// ─── PUT Handler ──────────────────────────────────────────────────────────────

async function stagePUT(db: D1Database, storage: R2Bucket, config: StageDocumentConfig, { params, request, locals }: any): Promise<Response> {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  const rfqId = params.id;
  if (!rfqId) return json({ error: 'Missing RFQ ID' }, 400);

  const userAccessType = resolveAccessType(user);
  const companyId = user.company_id;
  if (!companyId) return json({ error: 'No company context' }, 403);

  // Permission check — dynamic workflow uses step ownership instead of hardcoded write_access
  let dynamicWriteAllowed = false;
  if (config.allowed_screen_keys && config.allowed_screen_keys.length > 0) {
    try {
      const isDynamic = await useDynamicWorkflow(db, companyId);
      if (isDynamic) {
        // Admin always has write access
        if (userAccessType === 'admin') {
          dynamicWriteAllowed = true;
        } else {
          // Check if user's access_type matches the current workflow step's department
          const rfqForPerm = await db.prepare('SELECT id, status FROM rfqs WHERE id = ? AND company_id = ?')
            .bind(rfqId, companyId).first<{ id: string; status: string }>() || { id: rfqId, status: '' };
          const state = await getWorkflowState(db, rfqForPerm.id, companyId);
          if (state && state.currentStep) {
            const stepOwnerAccessType = resolveCanonicalAccessType(state.currentStep.department_name);
            if (userAccessType === stepOwnerAccessType) {
              dynamicWriteAllowed = true;
            }
          }
        }
      }
    } catch {
      // Template tables may not exist — fall back to hardcoded write_access
    }
  }
  if (!hasWriteAccess(userAccessType, config, dynamicWriteAllowed)) {
    return json({ error: `Only ${config.display_name} can replace documents` }, 403);
  }

  const formData = await request.formData();
  const file = formData.get('file') as File | null;
  const documentId = formData.get('document_id') as string | null;
  const documentName = formData.get('document_name') as string | null;
  const remarks = formData.get('remarks') as string | null;

  if (!documentId) return json({ error: 'document_id is required' }, 400);

  const doc = await db.prepare(
    `SELECT * FROM documents WHERE id = ? AND rfq_id = ? AND company_id = ? AND source_type = ?`
  ).bind(documentId, rfqId, companyId, config.source_type).first<any>();

  if (!doc) return json({ error: 'Document not found' }, 404);

  // Lock check
  const rfq = await db.prepare('SELECT id, status FROM rfqs WHERE id = ? AND company_id = ?')
    .bind(rfqId, companyId).first<{ id: string; status: string }>();
  if (!rfq) return json({ error: 'RFQ not found' }, 404);

  if (isLocked(config, rfq, doc)) {
    return json({ error: `Cannot replace a locked document. ${config.display_name} already submitted.` }, 403);
  }

  // Status check — workflow-aware (resolves screen_key for dynamic workflows)
  const statusCheck = await isStatusAllowedForMutation(db, rfq, companyId, config);
  if (!statusCheck.allowed) {
    return json({ error: statusCheck.reason!.replace('upload', 'modify') }, 400);
  }

  const ip = getClientIp(request);
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);

  if (file) {
    const fileError = validateFile(file);
    if (fileError) return json({ error: fileError }, 400);

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const nextVersion = doc.current_version + 1;
    const versionId = crypto.randomUUID();
    const storagePath = config.buildStoragePath
      ? config.buildStoragePath(companyId, rfqId, documentId, nextVersion, ext, doc.department_id)
      : `docs/${companyId}/${rfqId}/${config.storage_folder}/${documentId}_v${nextVersion}.${ext}`;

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
}


// ─── DELETE Handler ───────────────────────────────────────────────────────────

async function stageDELETE(db: D1Database, storage: R2Bucket, config: StageDocumentConfig, { params, request, locals }: any): Promise<Response> {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);

  const rfqId = params.id;
  if (!rfqId) return json({ error: 'Missing RFQ ID' }, 400);

  const userAccessType = resolveAccessType(user);
  const companyId = user.company_id;
  if (!companyId) return json({ error: 'No company context' }, 403);

  // Permission check — dynamic workflow uses step ownership instead of hardcoded delete_access
  let dynamicDeleteAllowed = false;
  if (config.allowed_screen_keys && config.allowed_screen_keys.length > 0) {
    try {
      const isDynamic = await useDynamicWorkflow(db, companyId);
      if (isDynamic) {
        // Admin always has delete access
        if (userAccessType === 'admin') {
          dynamicDeleteAllowed = true;
        } else {
          // Check if user's access_type matches the current workflow step's department
          const rfqForPerm = await db.prepare('SELECT id, status FROM rfqs WHERE id = ? AND company_id = ?')
            .bind(rfqId, companyId).first<{ id: string; status: string }>() || { id: rfqId, status: '' };
          const state = await getWorkflowState(db, rfqForPerm.id, companyId);
          if (state && state.currentStep) {
            const stepOwnerAccessType = resolveCanonicalAccessType(state.currentStep.department_name);
            if (userAccessType === stepOwnerAccessType) {
              dynamicDeleteAllowed = true;
            }
          }
        }
      }
    } catch {
      // Template tables may not exist — fall back to hardcoded delete_access
    }
  }
  if (!hasDeleteAccess(userAccessType, config, dynamicDeleteAllowed)) {
    return json({ error: `Only ${config.display_name} can delete documents` }, 403);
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
    `SELECT * FROM documents WHERE id = ? AND rfq_id = ? AND company_id = ? AND source_type = ?`
  ).bind(docId, rfqId, companyId, config.source_type).first<any>();

  if (!doc) return json({ error: 'Document not found' }, 404);

  // Lock + status check
  const rfq = await db.prepare('SELECT id, status FROM rfqs WHERE id = ? AND company_id = ?')
    .bind(rfqId, companyId).first<{ id: string; status: string }>();
  if (!rfq) return json({ error: 'RFQ not found' }, 404);

  if (isLocked(config, rfq, doc)) {
    return json({ error: `Cannot delete a locked document. ${config.display_name} already submitted.` }, 403);
  }

  // Status check — workflow-aware (resolves screen_key for dynamic workflows)
  const statusCheck = await isStatusAllowedForMutation(db, rfq, companyId, config);
  if (!statusCheck.allowed) {
    return json({ error: statusCheck.reason!.replace('upload', 'delete') }, 400);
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
