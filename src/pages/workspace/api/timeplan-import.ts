/**
 * TPI-4: Timeplan Import — REST API Endpoint
 *
 * Orchestrates the timeplan import workflow:
 *   Upload file → Create job → Detect format → Resolve adapter → Parse → Return status
 *
 * GET Endpoints:
 *   ?import_id=<id>                           — Get import job status/detail
 *   ?project_id=<id>                          — List import jobs for project
 *   ?import_id=<id>&mapping=true              — Get detected columns for mapping UI
 *   ?project_id=<id>&profiles=true            — List available import profiles
 *
 * POST Endpoints (action-based):
 *   { action: "upload" }                      — Upload file + create import job (multipart)
 *   { action: "analyze" }                     — Detect format + parse file
 *   { action: "submit_mapping" }              — Submit user column mapping
 *   { action: "save_profile" }                — Save mapping as reusable profile
 *   { action: "cancel" }                      — Cancel import job
 *
 * Security:
 *   - Authentication required (session-based)
 *   - timeplan_import:create permission for mutations
 *   - timeplan_import:view permission for reads
 *   - Company isolation enforced on all operations
 *   - Project ownership verified against company
 *   - File size limit: 50 MB
 *   - Allowed extensions: .xlsx, .xls, .xml, .mpp
 */
import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import {
  createImportJob,
  getImportJob,
  listImportJobs,
  transitionImportStatus,
  updateAnalysisResults,
  storeCanonicalSnapshot,
  storeMappingState,
  cancelImportJob,
  storeValidationResult,
  storeTransformedSnapshot,
} from '../../../lib/timeplan-import/import-job-service';
import type { CreateImportJobInput } from '../../../lib/timeplan-import/import-job-service';
import { detectFormat } from '../../../lib/timeplan-import/format-detection-service';
import { resolveAdapter, adapterRegistry } from '../../../lib/timeplan-import/adapters/adapter-registry';
import type { ColumnMapping, DetectedColumns } from '../../../lib/timeplan-import/adapters/adapter-registry';
import { listProfiles, getProfile, createProfile } from '../../../lib/timeplan-import/import-profile-service';
import type { CreateProfileInput } from '../../../lib/timeplan-import/import-profile-service';
import { transformCanonicalTimeplan } from '../../../lib/timeplan-import/import-transformation-engine';
import { validateCanonicalTimeplan } from '../../../lib/timeplan-import/import-validation-engine';
import { generateFullImportPreview, determineValidationStatus } from '../../../lib/timeplan-import/import-preview-engine';
import {
  IMPORT_FILE_LIMITS,
  ALL_ALLOWED_EXTENSIONS,
} from '../../../lib/timeplan-import/types';
import type { ImportSourceFormat, CanonicalTimeplan, ValidationStatus } from '../../../lib/timeplan-import/types';
import { logAudit, getClientIp } from '../../../lib/audit';
import { executeTimeplanImport } from '../../../lib/timeplan-import/import-execution-service';
import {
  runReconciliation,
  getReconciliation,
  confirmReconciliation,
  applyConfirmedReconciliation,
} from '../../../lib/timeplan-import/reconciliation-service';

// Ensure adapters are registered
import '../../../lib/timeplan-import/adapters/register-excel-adapter';
import '../../../lib/timeplan-import/adapters/register-ms-project-xml-adapter';

const json = (data: any, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

/** TPI-8A: Allowed extensions (extends TPI-4 to include .mpp) */
const TPI4_ALLOWED_EXTENSIONS = ['.xlsx', '.xls', '.xml', '.mpp'];

/** Extract file extension (lowercase, with dot) */
function extractExtension(fileName: string): string {
  const lastDot = fileName.lastIndexOf('.');
  if (lastDot === -1) return '';
  return fileName.slice(lastDot).toLowerCase();
}

/** Generate secure storage key */
function generateStorageKey(companyId: string, projectId: string, importId: string, fileName: string): string {
  const ext = extractExtension(fileName);
  const timestamp = Date.now();
  return `timeplan-imports/${companyId}/${projectId}/${importId}_${timestamp}${ext}`;
}

/** User-friendly format names */
function getFormatDisplayName(format: ImportSourceFormat): string {
  switch (format) {
    case 'excel': return 'Excel';
    case 'microsoft_project_xml': return 'Microsoft Project XML';
    case 'microsoft_project_mpp': return 'Microsoft Project';
    default: return format;
  }
}

// ─── GET: Import job status, list, mapping columns, profiles ──────────────────

export const GET: APIRoute = async ({ locals, url }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);

  const can = locals.can;
  if (!can('timeplan_import', 'view')) {
    return json({ error: 'Forbidden. Insufficient permissions.' }, 403);
  }

  const db = env.DB;
  const companyId = user.company_id;

  try {
    const importId = url.searchParams.get('import_id');
    const projectId = url.searchParams.get('project_id');
    const wantMapping = url.searchParams.get('mapping') === 'true';
    const wantProfiles = url.searchParams.get('profiles') === 'true';

    // ─── Get import job detail ──────────────────────────────────────────
    if (importId && !wantMapping) {
      const result = await getImportJob(db, companyId, importId);
      if (!result.success) return json({ error: result.error }, 404);

      const job = result.data!;
      return json({
        success: true,
        data: {
          id: job.id,
          project_id: job.project_id,
          import_number: job.import_number,
          status: job.status,
          source_format: job.source_format,
          format_display_name: getFormatDisplayName(job.source_format),
          original_file_name: job.original_file_name,
          original_file_size: job.original_file_size,
          uploaded_at: job.uploaded_at,
          tasks_detected: job.tasks_detected,
          milestones_detected: job.milestones_detected,
          dependencies_detected: job.dependencies_detected,
          records_detected: job.records_detected,
          warning_count: job.warning_count,
          error_count: job.error_count,
          failure_reason: job.failure_reason,
          completed_at: job.completed_at,
          mapping_state: job.mapping_state ? JSON.parse(job.mapping_state) : null,
          profile_id: job.profile_id,
        },
      });
    }

    // ─── Get detected columns for mapping UI ────────────────────────────
    if (importId && wantMapping) {
      const jobResult = await getImportJob(db, companyId, importId);
      if (!jobResult.success) return json({ error: jobResult.error }, 404);

      const job = jobResult.data!;

      // Only applicable for Excel format
      if (job.source_format !== 'excel') {
        return json({
          success: true,
          data: {
            mapping_required: false,
            message: `${getFormatDisplayName(job.source_format)} uses a fixed schema and does not require column mapping.`,
          },
        });
      }

      // Retrieve file from R2 to detect columns
      const file = await env.STORAGE.get(job.storage_key);
      if (!file) {
        return json({ error: 'Import file not found in storage' }, 404);
      }

      const fileBuffer = await file.arrayBuffer();
      const adapterResult = resolveAdapter(job.source_format);
      if (!adapterResult.success) return json({ error: adapterResult.error }, 500);

      const adapter = adapterResult.data!;
      if (!adapter.detectColumns) {
        return json({
          success: true,
          data: { mapping_required: false, message: 'Adapter does not support column detection.' },
        });
      }

      const columnsResult = await adapter.detectColumns(fileBuffer);
      if (!columnsResult.success) {
        return json({ error: `Column detection failed: ${columnsResult.error}` }, 422);
      }

      // Check if there's an existing mapping state on the job
      const existingMapping = job.mapping_state ? JSON.parse(job.mapping_state) : null;

      return json({
        success: true,
        data: {
          mapping_required: true,
          columns: columnsResult.data,
          existing_mapping: existingMapping,
        },
      });
    }

    // ─── List import profiles ───────────────────────────────────────────
    if (projectId && wantProfiles) {
      const format = url.searchParams.get('format') as ImportSourceFormat | null;
      const profilesResult = await listProfiles(db, companyId, {
        source_format: format || undefined,
        is_active: true,
      });
      if (!profilesResult.success) return json({ error: profilesResult.error }, 500);
      return json({ success: true, data: profilesResult.data });
    }

    // ─── List import jobs for project ───────────────────────────────────
    if (projectId) {
      const page = parseInt(url.searchParams.get('page') || '1');
      const perPage = parseInt(url.searchParams.get('per_page') || '20');
      const status = url.searchParams.get('status') as any;

      const result = await listImportJobs(db, companyId, {
        project_id: projectId,
        status: status || undefined,
        page,
        per_page: perPage,
      });
      if (!result.success) return json({ error: result.error }, 500);

      return json({
        success: true,
        data: result.data!.items.map(job => ({
          id: job.id,
          import_number: job.import_number,
          status: job.status,
          source_format: job.source_format,
          format_display_name: getFormatDisplayName(job.source_format),
          original_file_name: job.original_file_name,
          original_file_size: job.original_file_size,
          uploaded_at: job.uploaded_at,
          tasks_detected: job.tasks_detected,
          milestones_detected: job.milestones_detected,
          dependencies_detected: job.dependencies_detected,
          failure_reason: job.failure_reason,
        })),
        total: result.data!.total,
      });
    }

    return json({ error: 'Missing required parameter: import_id or project_id' }, 400);
  } catch (err: any) {
    console.error('[TPI-4] GET error:', err);
    return json({ error: 'Internal server error' }, 500);
  }
};

// ─── POST: Upload, analyze, submit mapping, save profile, cancel ──────────────

export const POST: APIRoute = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return json({ error: 'Unauthorized' }, 401);
  if (!user.company_id) return json({ error: 'No workspace' }, 403);

  const can = locals.can;
  const db = env.DB;
  const companyId = user.company_id;
  const clientIp = getClientIp(request);

  try {
    const contentType = request.headers.get('content-type') || '';

    // ─── Multipart upload ─────────────────────────────────────────────
    if (contentType.includes('multipart/form-data')) {
      if (!can('timeplan_import', 'create')) {
        return json({ error: 'Forbidden. Insufficient permissions to create imports.' }, 403);
      }

      const formData = await request.formData();
      const action = formData.get('action') as string;

      if (action !== 'upload') {
        return json({ error: `Unknown multipart action: ${action}` }, 400);
      }

      return handleUpload(db, companyId, user, formData, clientIp);
    }

    // ─── JSON actions ─────────────────────────────────────────────────
    const body = await request.json() as Record<string, any>;
    const action = body.action;

    switch (action) {
      case 'analyze':
        if (!can('timeplan_import', 'create')) {
          return json({ error: 'Forbidden. Insufficient permissions.' }, 403);
        }
        return handleAnalyze(db, companyId, user, body, clientIp);

      case 'submit_mapping':
        if (!can('timeplan_import', 'create')) {
          return json({ error: 'Forbidden. Insufficient permissions.' }, 403);
        }
        return handleSubmitMapping(db, companyId, user, body, clientIp);

      case 'save_profile':
        if (!can('timeplan_import', 'create')) {
          return json({ error: 'Forbidden. Insufficient permissions.' }, 403);
        }
        return handleSaveProfile(db, companyId, user, body);

      case 'validate':
        if (!can('timeplan_import', 'create')) {
          return json({ error: 'Forbidden. Insufficient permissions.' }, 403);
        }
        return handleValidate(db, companyId, user, body, clientIp);

      case 'get_preview':
        if (!can('timeplan_import', 'view')) {
          return json({ error: 'Forbidden. Insufficient permissions.' }, 403);
        }
        return handleGetPreview(db, companyId, user, body);

      case 'confirm_ready':
        if (!can('timeplan_import', 'create')) {
          return json({ error: 'Forbidden. Insufficient permissions.' }, 403);
        }
        return handleConfirmReady(db, companyId, user, body, clientIp);

      case 'execute':
        if (!can('timeplan_import', 'create')) {
          return json({ error: 'Forbidden. Insufficient permissions.' }, 403);
        }
        return handleExecute(db, companyId, user, body, clientIp);

      case 'cancel':
        if (!can('timeplan_import', 'create')) {
          return json({ error: 'Forbidden. Insufficient permissions.' }, 403);
        }
        return handleCancel(db, companyId, user, body, clientIp);

      // TPI-7: Reconciliation actions
      case 'reconcile':
        if (!can('timeplan_import', 'create')) {
          return json({ error: 'Forbidden. Insufficient permissions.' }, 403);
        }
        return handleReconcile(db, companyId, user, body, clientIp);

      case 'get_reconciliation':
        if (!can('timeplan_import', 'view')) {
          return json({ error: 'Forbidden. Insufficient permissions.' }, 403);
        }
        return handleGetReconciliation(db, companyId, user, body);

      case 'confirm_reconciliation':
        if (!can('timeplan_import', 'create')) {
          return json({ error: 'Forbidden. Insufficient permissions.' }, 403);
        }
        return handleConfirmReconciliation(db, companyId, user, body, clientIp);

      case 'apply_reconciliation':
        if (!can('timeplan_import', 'create')) {
          return json({ error: 'Forbidden. Insufficient permissions.' }, 403);
        }
        return handleApplyReconciliation(db, companyId, user, body, clientIp);

      default:
        return json({ error: `Unknown action: ${action}` }, 400);
    }
  } catch (err: any) {
    console.error('[TPI-4] POST error:', err);

    // Differentiate error types for the client
    const message = err?.message || '';
    if (message.includes('D1') || message.includes('database') || message.includes('SQL')) {
      return json({ error: 'Database operation failed. Please try again in a moment.' }, 503);
    }
    if (message.includes('R2') || message.includes('storage') || message.includes('put')) {
      return json({ error: 'File storage service unavailable. Please try again.' }, 503);
    }
    if (message.includes('timeout') || message.includes('Timeout')) {
      return json({ error: 'Server processing timed out. Try uploading a smaller file.' }, 504);
    }

    return json({ error: 'Internal server error. Please try again or contact support if this persists.' }, 500);
  }
};

// ═══════════════════════════════════════════════════════════════════════════════
// ACTION HANDLERS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Handle file upload: validate → store → create import job → detect format → analyze.
 *
 * This is the primary entry point for the import workflow.
 * After upload, it immediately runs format detection and parsing.
 */
async function handleUpload(
  db: D1Database,
  companyId: string,
  user: any,
  formData: FormData,
  clientIp: string
): Promise<Response> {
  const file = formData.get('file') as File | null;
  const projectId = formData.get('project_id') as string | null;
  const profileId = formData.get('profile_id') as string | null;

  // ─── Validation ─────────────────────────────────────────────────────
  if (!file) return json({ error: 'No file provided' }, 400);
  if (!projectId) return json({ error: 'project_id is required' }, 400);

  const fileName = file.name;
  const fileSize = file.size;

  // File size check
  if (fileSize > IMPORT_FILE_LIMITS.MAX_FILE_SIZE_BYTES) {
    return json({
      error: `File too large. Maximum size is ${IMPORT_FILE_LIMITS.MAX_FILE_SIZE_BYTES / (1024 * 1024)} MB.`,
    }, 413);
  }

  if (fileSize === 0) {
    return json({ error: 'File is empty' }, 400);
  }

  // Extension check (TPI-4 scope: .xlsx, .xls, .xml only)
  const extension = extractExtension(fileName);
  if (!extension) {
    return json({ error: 'File has no extension' }, 400);
  }
  if (!TPI4_ALLOWED_EXTENSIONS.includes(extension)) {
    return json({
      error: `Unsupported file type: ${extension}. Supported formats: .xlsx, .xls, .xml, .mpp`,
    }, 415);
  }

  // Verify project belongs to company
  const project = await db.prepare(
    `SELECT id, name FROM projects WHERE id = ? AND company_id = ?`
  ).bind(projectId, companyId).first<{ id: string; name: string }>();

  if (!project) {
    return json({ error: 'Project not found or access denied' }, 404);
  }

  // ─── Read file content ──────────────────────────────────────────────
  let fileBuffer: ArrayBuffer;
  try {
    fileBuffer = await file.arrayBuffer();
  } catch (readErr: any) {
    console.error('[TPI-4] Failed to read uploaded file buffer:', readErr);
    return json({ error: 'Failed to read uploaded file. The file may be corrupted or the upload was interrupted.' }, 400);
  }

  // ─── Detect format ──────────────────────────────────────────────────
  const formatResult = await detectFormat(fileName, fileBuffer);
  if (!formatResult.success) {
    return json({ error: formatResult.error }, 422);
  }

  const detectedFormat = formatResult.data!.format;

  const adapterResult = resolveAdapter(detectedFormat);
  if (!adapterResult.success) {
    return json({ error: `No adapter available for format: ${getFormatDisplayName(detectedFormat)}` }, 422);
  }

  // ─── Generate storage key and store file ────────────────────────────
  const importId = generateId();
  const storageKey = generateStorageKey(companyId, projectId, importId, fileName);

  try {
    await env.STORAGE.put(storageKey, fileBuffer, {
      customMetadata: {
        company_id: companyId,
        project_id: projectId,
        import_id: importId,
        original_name: fileName,
        uploaded_by: user.id,
      },
    });
  } catch (storageErr: any) {
    console.error('[TPI-4] R2 storage put failed:', storageErr);
    return json({
      error: 'Failed to store uploaded file. Please try again in a moment.',
      detail: 'Storage service temporarily unavailable.',
    }, 503);
  }

  // ─── Create import job ──────────────────────────────────────────────
  const createInput: CreateImportJobInput = {
    project_id: projectId,
    source_format: detectedFormat,
    original_file_name: fileName,
    original_file_size: fileSize,
    storage_key: storageKey,
    profile_id: profileId || undefined,
    uploaded_by: user.id,
  };

  let jobResult;
  try {
    jobResult = await createImportJob(db, companyId, createInput);
  } catch (dbErr: any) {
    console.error('[TPI-4] D1 createImportJob crashed:', dbErr);
    // Cleanup stored file
    try { await env.STORAGE.delete(storageKey); } catch (_) {}
    return json({
      error: 'Failed to create import record. Please try again.',
      detail: 'Database temporarily unavailable.',
    }, 503);
  }

  if (!jobResult.success) {
    // Cleanup stored file
    try { await env.STORAGE.delete(storageKey); } catch (_) {}
    return json({ error: jobResult.error }, 500);
  }

  const job = jobResult.data!;

  // ─── Audit: uploaded (non-blocking — failure here shouldn't stop import) ──
  try {
    await logAudit(db, {
      userId: user.id,
      userEmail: user.email,
      action: 'timeplan_import.uploaded',
      entityType: 'timeplan_import',
      entityId: job.id,
      newValue: {
        project_id: projectId,
        file_name: fileName,
        file_size: fileSize,
        format: detectedFormat,
      },
      ipAddress: clientIp,
    });
  } catch (auditErr: any) {
    console.error('[TPI-4] Audit log failed (non-fatal):', auditErr.message);
  }

  // ─── Transition to analyzing ───────────────────────────────────────
  let transitionResult;
  try {
    transitionResult = await transitionImportStatus(db, companyId, job.id, 'analyzing');
  } catch (transErr: any) {
    console.error('[TPI-4] Status transition crashed:', transErr);
    return json({ error: 'Failed to initialize file analysis. Please try again.' }, 503);
  }
  if (!transitionResult.success) {
    return json({ error: 'Failed to start analysis' }, 500);
  }

  // ─── Parse file ─────────────────────────────────────────────────────
  const adapter = adapterResult.data!;
  let columnMapping: ColumnMapping | undefined;

  // If a profile was specified, load its mapping
  if (profileId) {
    const profileResult = await getProfile(db, companyId, profileId);
    if (profileResult.success && profileResult.data) {
      const profile = profileResult.data;
      if (profile.mappings.length > 0) {
        const fieldMappings: Record<string, string> = {};
        for (const m of profile.mappings) {
          fieldMappings[m.source_column] = m.target_field;
        }
        columnMapping = {
          fieldMappings,
          headerRow: 0,
          dataStartRow: 1,
        };
      }
    }
  }

  // For Excel format without profile, check if mapping is needed
  if (detectedFormat === 'excel' && !columnMapping) {
    // Detect columns first to see if we need user mapping
    if (adapter.detectColumns) {
      const columnsResult = await adapter.detectColumns(fileBuffer);
      if (columnsResult.success && columnsResult.data) {
        const detected = columnsResult.data;
        // Store detected columns in mapping state for the UI
        await storeMappingState(db, companyId, job.id, {
          detected_columns: detected,
          auto_mapped: false,
          needs_user_input: true,
        });

        // Try auto-mapping with common column names
        const autoMapping = attemptAutoMapping(detected.columns);
        if (autoMapping && Object.keys(autoMapping.fieldMappings).length >= 3) {
          // Have at least name + start + finish — can try parsing
          columnMapping = {
            ...autoMapping,
            headerRow: detected.headerRow,
            dataStartRow: detected.headerRow + 1,
          };

          await storeMappingState(db, companyId, job.id, {
            detected_columns: detected,
            auto_mapped: true,
            auto_mapping: autoMapping.fieldMappings,
            needs_user_input: false,
          });
        } else {
          // Insufficient auto-mapping — need user input
          await transitionImportStatus(db, companyId, job.id, 'mapping_required');

          return json({
            success: true,
            data: {
              id: job.id,
              status: 'mapping_required',
              source_format: detectedFormat,
              format_display_name: getFormatDisplayName(detectedFormat),
              original_file_name: fileName,
              message: 'Column mapping required. Please map your spreadsheet columns to timeplan fields.',
              detected_columns: detected,
            },
          });
        }
      }
    }
  }

  // ─── Full parse ─────────────────────────────────────────────────────
  try {
    const parseResult = await adapter.parse({
      fileBuffer,
      fileName,
      importId: job.id,
      columnMapping,
    });

    if (!parseResult.success) {
      // Parse failed — transition to failed
      await transitionImportStatus(db, companyId, job.id, 'failed', parseResult.error);

      await logAudit(db, {
        userId: user.id,
        userEmail: user.email,
        action: 'timeplan_import.failed',
        entityType: 'timeplan_import',
        entityId: job.id,
        newValue: { reason: parseResult.error },
        ipAddress: clientIp,
      });

      return json({
        success: false,
        error: `Failed to parse file: ${parseResult.error}`,
        data: {
          id: job.id,
          status: 'failed',
          failure_reason: parseResult.error,
        },
      }, 422);
    }

    const canonical: CanonicalTimeplan = parseResult.data!;

    // Update analysis results
    const taskCount = canonical.items.filter(i => i.itemType === 'TASK' || i.itemType === 'SUMMARY_TASK').length;
    const milestoneCount = canonical.items.filter(i => i.itemType === 'MILESTONE').length;
    const depCount = canonical.dependencies.length;

    await updateAnalysisResults(db, companyId, job.id, {
      records_detected: canonical.items.length,
      tasks_detected: taskCount,
      milestones_detected: milestoneCount,
      dependencies_detected: depCount,
    });

    // Store canonical snapshot
    await storeCanonicalSnapshot(db, companyId, job.id, canonical);

    // Determine next state
    // For Excel with auto-mapping, go to mapping_required so user can verify
    // For XML (structured), skip to transforming (TPI-5 pipeline)
    let nextStatus: 'mapping_required' | 'transforming';
    if (detectedFormat === 'excel') {
      nextStatus = 'mapping_required';
      // Store the auto-mapping for user verification
      if (columnMapping) {
        await storeMappingState(db, companyId, job.id, {
          detected_columns: null,
          auto_mapped: true,
          auto_mapping: columnMapping.fieldMappings,
          needs_user_input: false,
          parse_successful: true,
        });
      }
    } else {
      // XML/structured formats skip mapping entirely — go to transforming
      nextStatus = 'transforming';
    }

    await transitionImportStatus(db, companyId, job.id, nextStatus);

    // Get final job state
    const finalJob = await getImportJob(db, companyId, job.id);
    const finalData = finalJob.success ? finalJob.data! : job;

    return json({
      success: true,
      data: {
        id: finalData.id,
        status: finalData.status,
        source_format: detectedFormat,
        format_display_name: getFormatDisplayName(detectedFormat),
        original_file_name: fileName,
        original_file_size: fileSize,
        tasks_detected: taskCount,
        milestones_detected: milestoneCount,
        dependencies_detected: depCount,
        records_detected: canonical.items.length,
        message: nextStatus === 'mapping_required'
          ? 'File parsed successfully. Please verify column mapping.'
          : 'File parsed successfully. Ready for validation.',
      },
    });
  } catch (parseError: any) {
    // Unexpected parse error
    await transitionImportStatus(db, companyId, job.id, 'failed', parseError.message || 'Unexpected parsing error');

    await logAudit(db, {
      userId: user.id,
      userEmail: user.email,
      action: 'timeplan_import.failed',
      entityType: 'timeplan_import',
      entityId: job.id,
      newValue: { reason: parseError.message || 'Unexpected parsing error' },
      ipAddress: clientIp,
    });

    return json({
      success: false,
      error: 'An unexpected error occurred while parsing the file. Please verify the file is not corrupted.',
      data: {
        id: job.id,
        status: 'failed',
      },
    }, 500);
  }
}

/**
 * Handle analyze action — re-parse an existing uploaded file.
 * Used when mapping changes or profile is selected after upload.
 */
async function handleAnalyze(
  db: D1Database,
  companyId: string,
  user: any,
  body: Record<string, any>,
  clientIp: string
): Promise<Response> {
  const { import_id, profile_id } = body;

  if (!import_id) return json({ error: 'import_id is required' }, 400);

  const jobResult = await getImportJob(db, companyId, import_id);
  if (!jobResult.success) return json({ error: jobResult.error }, 404);

  const job = jobResult.data!;

  // Only allowed in mapping_required or analyzing state
  if (!['mapping_required', 'analyzing'].includes(job.status)) {
    return json({ error: `Cannot re-analyze import in state: ${job.status}` }, 409);
  }

  // Get file from storage
  const file = await env.STORAGE.get(job.storage_key);
  if (!file) return json({ error: 'Import file not found in storage' }, 404);

  const fileBuffer = await file.arrayBuffer();
  const adapterResult = resolveAdapter(job.source_format);
  if (!adapterResult.success) return json({ error: adapterResult.error }, 500);

  const adapter = adapterResult.data!;

  // Load mapping from profile if specified
  let columnMapping: ColumnMapping | undefined;
  if (profile_id) {
    const profileResult = await getProfile(db, companyId, profile_id);
    if (profileResult.success && profileResult.data) {
      const fieldMappings: Record<string, string> = {};
      for (const m of profileResult.data.mappings) {
        fieldMappings[m.source_column] = m.target_field;
      }
      columnMapping = {
        fieldMappings,
        headerRow: 0,
        dataStartRow: 1,
      };
    }
  }

  // Parse
  const parseResult = await adapter.parse({
    fileBuffer,
    fileName: job.original_file_name,
    importId: job.id,
    columnMapping,
  });

  if (!parseResult.success) {
    await transitionImportStatus(db, companyId, job.id, 'failed', parseResult.error);
    return json({
      success: false,
      error: `Parse failed: ${parseResult.error}`,
      data: { id: job.id, status: 'failed' },
    }, 422);
  }

  const canonical = parseResult.data!;
  const taskCount = canonical.items.filter(i => i.itemType === 'TASK' || i.itemType === 'SUMMARY_TASK').length;
  const milestoneCount = canonical.items.filter(i => i.itemType === 'MILESTONE').length;
  const depCount = canonical.dependencies.length;

  await updateAnalysisResults(db, companyId, job.id, {
    records_detected: canonical.items.length,
    tasks_detected: taskCount,
    milestones_detected: milestoneCount,
    dependencies_detected: depCount,
  });

  await storeCanonicalSnapshot(db, companyId, job.id, canonical);

  // TPI-5: Transition to transforming (real validation pipeline)
  if (job.status === 'mapping_required') {
    await transitionImportStatus(db, companyId, job.id, 'transforming');
  } else {
    await transitionImportStatus(db, companyId, job.id, 'transforming');
  }

  const finalJob = await getImportJob(db, companyId, job.id);

  return json({
    success: true,
    data: {
      id: job.id,
      status: finalJob.success ? finalJob.data!.status : 'transforming',
      source_format: job.source_format,
      format_display_name: getFormatDisplayName(job.source_format),
      tasks_detected: taskCount,
      milestones_detected: milestoneCount,
      dependencies_detected: depCount,
      records_detected: canonical.items.length,
      message: 'File re-analyzed successfully. Ready for validation.',
    },
  });
}

/**
 * Handle submit_mapping — user provides column mapping for Excel files.
 */
async function handleSubmitMapping(
  db: D1Database,
  companyId: string,
  user: any,
  body: Record<string, any>,
  clientIp: string
): Promise<Response> {
  const { import_id, field_mappings, header_row, data_start_row } = body;

  if (!import_id) return json({ error: 'import_id is required' }, 400);
  if (!field_mappings || typeof field_mappings !== 'object') {
    return json({ error: 'field_mappings is required (object: source_column → target_field)' }, 400);
  }

  // Validate at least name is mapped
  const targetFields = Object.values(field_mappings) as string[];
  if (!targetFields.includes('name')) {
    return json({ error: 'Task name mapping is required. Please map at least one column to "name".' }, 400);
  }

  const jobResult = await getImportJob(db, companyId, import_id);
  if (!jobResult.success) return json({ error: jobResult.error }, 404);

  const job = jobResult.data!;
  if (job.status !== 'mapping_required') {
    return json({ error: `Cannot submit mapping for import in state: ${job.status}` }, 409);
  }

  // Store the user's mapping
  const columnMapping: ColumnMapping = {
    fieldMappings: field_mappings,
    headerRow: header_row ?? 0,
    dataStartRow: data_start_row ?? (header_row ?? 0) + 1,
  };

  await storeMappingState(db, companyId, job.id, {
    user_mapping: field_mappings,
    header_row: columnMapping.headerRow,
    data_start_row: columnMapping.dataStartRow,
    submitted_at: new Date().toISOString(),
  });

  // Audit
  await logAudit(db, {
    userId: user.id,
    userEmail: user.email,
    action: 'timeplan_import.mapping_submitted',
    entityType: 'timeplan_import',
    entityId: job.id,
    newValue: { field_mappings, header_row: columnMapping.headerRow },
    ipAddress: clientIp,
  });

  // Re-parse with user mapping
  const file = await env.STORAGE.get(job.storage_key);
  if (!file) return json({ error: 'Import file not found in storage' }, 404);

  const fileBuffer = await file.arrayBuffer();
  const adapterResult = resolveAdapter(job.source_format);
  if (!adapterResult.success) return json({ error: adapterResult.error }, 500);

  const adapter = adapterResult.data!;
  const parseResult = await adapter.parse({
    fileBuffer,
    fileName: job.original_file_name,
    importId: job.id,
    columnMapping,
  });

  if (!parseResult.success) {
    await transitionImportStatus(db, companyId, job.id, 'failed', parseResult.error);
    return json({
      success: false,
      error: `Parse failed with provided mapping: ${parseResult.error}`,
      data: { id: job.id, status: 'failed' },
    }, 422);
  }

  const canonical = parseResult.data!;
  const taskCount = canonical.items.filter(i => i.itemType === 'TASK' || i.itemType === 'SUMMARY_TASK').length;
  const milestoneCount = canonical.items.filter(i => i.itemType === 'MILESTONE').length;
  const depCount = canonical.dependencies.length;

  await updateAnalysisResults(db, companyId, job.id, {
    records_detected: canonical.items.length,
    tasks_detected: taskCount,
    milestones_detected: milestoneCount,
    dependencies_detected: depCount,
  });

  await storeCanonicalSnapshot(db, companyId, job.id, canonical);

  // TPI-5: Transition to transforming (validation pipeline will be triggered by 'validate' action)
  await transitionImportStatus(db, companyId, job.id, 'transforming');

  return json({
    success: true,
    data: {
      id: job.id,
      status: 'transforming',
      tasks_detected: taskCount,
      milestones_detected: milestoneCount,
      dependencies_detected: depCount,
      records_detected: canonical.items.length,
      message: 'Mapping applied successfully. Ready for validation.',
    },
  });
}

/**
 * Handle save_profile — save current mapping as a reusable profile.
 */
async function handleSaveProfile(
  db: D1Database,
  companyId: string,
  user: any,
  body: Record<string, any>
): Promise<Response> {
  const { import_id, profile_name, description } = body;

  if (!import_id) return json({ error: 'import_id is required' }, 400);
  if (!profile_name || typeof profile_name !== 'string' || profile_name.trim().length === 0) {
    return json({ error: 'profile_name is required' }, 400);
  }

  const jobResult = await getImportJob(db, companyId, import_id);
  if (!jobResult.success) return json({ error: jobResult.error }, 404);

  const job = jobResult.data!;
  if (!job.mapping_state) {
    return json({ error: 'No mapping state available to save as profile' }, 400);
  }

  const mappingState = JSON.parse(job.mapping_state);
  const fieldMappings = mappingState.user_mapping || mappingState.auto_mapping;

  if (!fieldMappings || Object.keys(fieldMappings).length === 0) {
    return json({ error: 'No field mappings to save' }, 400);
  }

  // Create profile
  const createInput: CreateProfileInput = {
    profile_name: profile_name.trim(),
    description: description || `Auto-saved from import of ${job.original_file_name}`,
    source_format: job.source_format,
    mappings: Object.entries(fieldMappings).map(([source, target], i) => ({
      source_column: source,
      target_field: target as string,
      sort_order: i,
    })),
  };

  const profileResult = await createProfile(db, companyId, user.id, createInput);
  if (!profileResult.success) return json({ error: profileResult.error }, 409);

  // Audit
  await logAudit(db, {
    userId: user.id,
    userEmail: user.email,
    action: 'timeplan_import.profile_created',
    entityType: 'timeplan_import_profile',
    entityId: profileResult.data!.profile.id,
    newValue: { profile_name: profile_name.trim(), source_format: job.source_format },
  });

  return json({
    success: true,
    data: {
      profile_id: profileResult.data!.profile.id,
      profile_name: profileResult.data!.profile.profile_name,
      message: 'Import profile saved successfully.',
    },
  });
}

/**
 * TPI-6: Handle execute — execute the confirmed import.
 * This is the production entry point for timeplan execution.
 *
 * Preconditions enforced:
 * - Import exists and belongs to company
 * - Import is in 'ready' state
 * - transformed_snapshot exists and is valid
 * - Project exists and belongs to company
 * - Atomic state transition prevents concurrent execution
 */
async function handleExecute(
  db: D1Database,
  companyId: string,
  user: any,
  body: Record<string, any>,
  clientIp: string
): Promise<Response> {
  const { import_id, project_id } = body;

  if (!import_id) return json({ error: 'import_id is required' }, 400);
  if (!project_id) return json({ error: 'project_id is required' }, 400);

  const result = await executeTimeplanImport(db, {
    importId: import_id,
    companyId,
    projectId: project_id,
    userId: user.id,
    userEmail: user.email,
    ipAddress: clientIp,
  });

  if (!result.success) {
    return json({ success: false, error: result.error }, 409);
  }

  return json({
    success: true,
    data: {
      id: import_id,
      status: 'completed',
      execution_summary: result.data,
      message: `Timeplan imported successfully: ${result.data!.tasksCreated} tasks, ${result.data!.dependenciesCreated} dependencies, ${result.data!.milestonesCreated} milestones created.`,
    },
  });
}

/**
 * Handle cancel — cancel an active import job.
 */
async function handleCancel(
  db: D1Database,
  companyId: string,
  user: any,
  body: Record<string, any>,
  clientIp: string
): Promise<Response> {
  const { import_id } = body;

  if (!import_id) return json({ error: 'import_id is required' }, 400);

  const result = await cancelImportJob(db, companyId, import_id, 'Cancelled by user');
  if (!result.success) return json({ error: result.error }, 409);

  await logAudit(db, {
    userId: user.id,
    userEmail: user.email,
    action: 'timeplan_import.cancelled',
    entityType: 'timeplan_import',
    entityId: import_id,
    ipAddress: clientIp,
  });

  return json({ success: true, data: { id: import_id, status: 'failed', message: 'Import cancelled.' } });
}

// ═══════════════════════════════════════════════════════════════════════════════
// TPI-5: VALIDATE, PREVIEW, CONFIRM READY HANDLERS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * TPI-5: Handle validate — run transformation + validation pipeline.
 * Transitions: transforming → validating → preview_ready (or failed)
 *
 * This is the core TPI-5 pipeline:
 *   canonical_snapshot → transform → validate → store results → preview_ready
 */
async function handleValidate(
  db: D1Database,
  companyId: string,
  user: any,
  body: Record<string, any>,
  clientIp: string
): Promise<Response> {
  const { import_id } = body;

  if (!import_id) return json({ error: 'import_id is required' }, 400);

  const jobResult = await getImportJob(db, companyId, import_id);
  if (!jobResult.success) return json({ error: jobResult.error }, 404);

  const job = jobResult.data!;

  // Must be in transforming or mapping_required state
  if (!['transforming', 'mapping_required', 'analyzing'].includes(job.status)) {
    return json({ error: `Cannot validate import in state: ${job.status}. Expected: transforming, mapping_required, or analyzing.` }, 409);
  }

  // Retrieve canonical snapshot
  if (!job.canonical_snapshot) {
    return json({ error: 'No canonical snapshot available. File must be parsed first.' }, 400);
  }

  let canonical: CanonicalTimeplan;
  try {
    canonical = JSON.parse(job.canonical_snapshot);
  } catch (err) {
    return json({ error: 'Failed to parse canonical snapshot. File may need to be re-uploaded.' }, 500);
  }

  // ─── Step 1: Transition to transforming (if not already) ────────────────
  if (job.status === 'mapping_required' || job.status === 'analyzing') {
    const transResult = await transitionImportStatus(db, companyId, import_id, 'transforming');
    if (!transResult.success) {
      return json({ error: `State transition failed: ${transResult.error}` }, 409);
    }
  }

  // ─── Step 2: Transform ──────────────────────────────────────────────────
  const transformResult = transformCanonicalTimeplan(canonical);

  if (!transformResult.success) {
    await transitionImportStatus(db, companyId, import_id, 'failed', transformResult.error);
    return json({
      success: false,
      error: `Transformation failed: ${transformResult.error}`,
      data: { id: import_id, status: 'failed' },
    }, 422);
  }

  // Store transformed snapshot
  await storeTransformedSnapshot(db, companyId, import_id, transformResult.timeplan);

  // Audit transformation
  await logAudit(db, {
    userId: user.id,
    userEmail: user.email,
    action: 'timeplan_import.transformation_completed',
    entityType: 'timeplan_import',
    entityId: import_id,
    newValue: {
      items_normalized: transformResult.summary.itemsNormalized,
      duplicates_removed: transformResult.summary.duplicateDependenciesRemoved,
      warnings: transformResult.warnings.length,
    },
    ipAddress: clientIp,
  });

  // ─── Step 3: Transition to validating ───────────────────────────────────
  await transitionImportStatus(db, companyId, import_id, 'validating');

  // ─── Step 4: Validate ───────────────────────────────────────────────────
  const validationResult = validateCanonicalTimeplan(transformResult.timeplan);

  // Store validation result
  await storeValidationResult(db, companyId, import_id, {
    valid: validationResult.valid,
    errors: validationResult.errors,
    warnings: validationResult.warnings,
    summary: validationResult.summary,
  });

  // Update job error/warning counts
  await db.prepare(`
    UPDATE timeplan_imports SET error_count = ?, warning_count = ?, updated_at = ?
    WHERE id = ? AND company_id = ?
  `).bind(
    validationResult.errors.length,
    validationResult.warnings.length,
    new Date().toISOString().replace('T', ' ').slice(0, 19),
    import_id, companyId
  ).run();

  // ─── Step 5: Determine outcome ─────────────────────────────────────────
  const validationStatus = determineValidationStatus(validationResult);

  if (validationStatus === 'INVALID') {
    // Validation failed — transition to failed
    await transitionImportStatus(db, companyId, import_id, 'failed',
      `Validation failed: ${validationResult.errors.length} blocking error(s)`);

    await logAudit(db, {
      userId: user.id,
      userEmail: user.email,
      action: 'timeplan_import.validation_failed',
      entityType: 'timeplan_import',
      entityId: import_id,
      newValue: {
        error_count: validationResult.errors.length,
        warning_count: validationResult.warnings.length,
        top_errors: validationResult.errors.slice(0, 5).map(e => e.code),
      },
      ipAddress: clientIp,
    });

    // Generate preview even for failed validation (so user can see what went wrong)
    const preview = generateFullImportPreview(transformResult.timeplan, validationResult, transformResult);

    return json({
      success: true,
      data: {
        id: import_id,
        status: 'failed',
        validation_status: validationStatus,
        preview,
        message: `Validation failed with ${validationResult.errors.length} error(s). Please fix the issues and re-import.`,
      },
    });
  }

  // ─── Step 6: Transition to preview_ready ────────────────────────────────
  await transitionImportStatus(db, companyId, import_id, 'preview_ready');

  // Audit validation success
  await logAudit(db, {
    userId: user.id,
    userEmail: user.email,
    action: 'timeplan_import.validation_completed',
    entityType: 'timeplan_import',
    entityId: import_id,
    newValue: {
      validation_status: validationStatus,
      error_count: 0,
      warning_count: validationResult.warnings.length,
    },
    ipAddress: clientIp,
  });

  // Generate full preview
  const preview = generateFullImportPreview(transformResult.timeplan, validationResult, transformResult);

  // Audit preview generation
  await logAudit(db, {
    userId: user.id,
    userEmail: user.email,
    action: 'timeplan_import.preview_generated',
    entityType: 'timeplan_import',
    entityId: import_id,
    newValue: {
      total_tasks: preview.summary.totalItems,
      total_dependencies: preview.summary.dependencyCount,
    },
    ipAddress: clientIp,
  });

  return json({
    success: true,
    data: {
      id: import_id,
      status: 'preview_ready',
      validation_status: validationStatus,
      preview,
      message: validationStatus === 'VALID'
        ? 'Validation successful. Review the preview and confirm when ready.'
        : `Validation passed with ${validationResult.warnings.length} warning(s). Review and confirm.`,
    },
  });
}

/**
 * TPI-5: Handle get_preview — retrieve the preview for an import job.
 * Reads from stored transformed_snapshot and validation_result.
 */
async function handleGetPreview(
  db: D1Database,
  companyId: string,
  user: any,
  body: Record<string, any>
): Promise<Response> {
  const { import_id } = body;

  if (!import_id) return json({ error: 'import_id is required' }, 400);

  const jobResult = await getImportJob(db, companyId, import_id);
  if (!jobResult.success) return json({ error: jobResult.error }, 404);

  const job = jobResult.data!;

  // Preview is available in preview_ready, ready, or failed states
  if (!['preview_ready', 'ready', 'failed'].includes(job.status)) {
    return json({ error: `Preview not available in state: ${job.status}. Run validation first.` }, 409);
  }

  // Retrieve transformed snapshot
  const snapshotStr = job.transformed_snapshot || job.canonical_snapshot;
  if (!snapshotStr) {
    return json({ error: 'No data snapshot available.' }, 400);
  }

  let timeplan: CanonicalTimeplan;
  try {
    timeplan = JSON.parse(snapshotStr);
  } catch (err) {
    return json({ error: 'Failed to parse data snapshot.' }, 500);
  }

  // Retrieve validation result
  let validationResult;
  if (job.validation_result) {
    try {
      validationResult = JSON.parse(job.validation_result);
    } catch {
      validationResult = { valid: true, errors: [], warnings: [], summary: { totalItems: timeplan.items.length, validItems: timeplan.items.length, errorCount: 0, warningCount: 0 } };
    }
  } else {
    // Re-validate if no stored result
    validationResult = validateCanonicalTimeplan(timeplan);
  }

  const preview = generateFullImportPreview(timeplan, validationResult);

  return json({
    success: true,
    data: {
      id: import_id,
      status: job.status,
      validation_status: preview.validationStatus,
      preview,
    },
  });
}

/**
 * TPI-5: Handle confirm_ready — user confirms the preview and moves to ready state.
 * This is the final TPI-5 gate before TPI-6 execution.
 *
 * HARD BOUNDARY: This does NOT execute the import. It only marks it as ready.
 * Actual execution belongs exclusively to TPI-6.
 */
async function handleConfirmReady(
  db: D1Database,
  companyId: string,
  user: any,
  body: Record<string, any>,
  clientIp: string
): Promise<Response> {
  const { import_id } = body;

  if (!import_id) return json({ error: 'import_id is required' }, 400);

  const jobResult = await getImportJob(db, companyId, import_id);
  if (!jobResult.success) return json({ error: jobResult.error }, 404);

  const job = jobResult.data!;

  // Must be in preview_ready state
  if (job.status !== 'preview_ready') {
    return json({ error: `Cannot confirm import in state: ${job.status}. Expected: preview_ready.` }, 409);
  }

  // Transition to ready (for TPI-6 execution)
  const transResult = await transitionImportStatus(db, companyId, import_id, 'ready');
  if (!transResult.success) {
    return json({ error: `State transition failed: ${transResult.error}` }, 409);
  }

  // Audit
  await logAudit(db, {
    userId: user.id,
    userEmail: user.email,
    action: 'timeplan_import.ready_for_execution',
    entityType: 'timeplan_import',
    entityId: import_id,
    newValue: {
      confirmed_by: user.email,
      tasks_detected: job.tasks_detected,
      dependencies_detected: job.dependencies_detected,
    },
    ipAddress: clientIp,
  });

  return json({
    success: true,
    data: {
      id: import_id,
      status: 'ready',
      message: 'Import confirmed and ready for execution. The timeplan will be imported when you proceed.',
    },
  });
}

// ═══════════════════════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════════════════════

function generateId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(21));
  return Array.from(bytes).map(b => b.toString(36)).join('').slice(0, 21);
}

/**
 * Attempt to auto-map common column name patterns to canonical fields.
 * Returns a partial mapping if common patterns are found.
 */
function attemptAutoMapping(columns: string[]): { fieldMappings: Record<string, string> } | null {
  const mappings: Record<string, string> = {};
  const lowerColumns = columns.map(c => c.toLowerCase().trim());

  const patterns: Array<{ target: string; patterns: string[] }> = [
    { target: 'name', patterns: ['task name', 'task_name', 'name', 'activity', 'activity name', 'description', 'title', 'work item'] },
    { target: 'startDate', patterns: ['start', 'start date', 'start_date', 'begin', 'begin date', 'planned start'] },
    { target: 'finishDate', patterns: ['finish', 'finish date', 'finish_date', 'end', 'end date', 'due date', 'planned finish'] },
    { target: 'durationDays', patterns: ['duration', 'duration (days)', 'days', 'effort'] },
    { target: 'percentComplete', patterns: ['% complete', '%complete', 'percent complete', 'progress', 'completion'] },
    { target: 'priority', patterns: ['priority', 'prio'] },
    { target: 'status', patterns: ['status', 'state'] },
    { target: 'ownerRaw', patterns: ['owner', 'resource', 'assigned to', 'assignee', 'resource names', 'responsible'] },
    { target: 'wbs', patterns: ['wbs', 'wbs code', 'outline number'] },
    { target: 'outlineLevel', patterns: ['outline level', 'level', 'indent', 'hierarchy'] },
    { target: 'notes', patterns: ['notes', 'comments', 'remarks'] },
    { target: 'category', patterns: ['category', 'type', 'task type'] },
    { target: 'externalTaskId', patterns: ['id', 'task id', 'uid', 'unique id'] },
    { target: 'departmentRaw', patterns: ['department', 'dept', 'team', 'group'] },
    { target: 'constraintType', patterns: ['constraint', 'constraint type'] },
    { target: 'constraintDate', patterns: ['constraint date', 'deadline'] },
  ];

  for (const { target, patterns: pats } of patterns) {
    for (let i = 0; i < lowerColumns.length; i++) {
      if (pats.includes(lowerColumns[i]) && !Object.values(mappings).includes(target)) {
        mappings[columns[i]] = target;
        break;
      }
    }
  }

  if (Object.keys(mappings).length === 0) return null;
  return { fieldMappings: mappings };
}


// ═══════════════════════════════════════════════════════════════════════════════
// TPI-7: RECONCILIATION HANDLERS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * TPI-7: Handle reconcile — run reconciliation against existing project tasks.
 *
 * Prerequisites:
 * - Import must be in 'completed' or 'reconciliation_ready' or 'update_failed' state
 * - Import must have a transformed_snapshot
 * - Project must have existing tasks
 */
async function handleReconcile(
  db: D1Database,
  companyId: string,
  user: any,
  body: Record<string, any>,
  clientIp: string
): Promise<Response> {
  const { import_id, project_id } = body;

  if (!import_id) return json({ error: 'import_id is required' }, 400);
  if (!project_id) return json({ error: 'project_id is required' }, 400);

  const result = await runReconciliation(db, {
    importId: import_id,
    projectId: project_id,
    companyId,
    userId: user.id,
    userEmail: user.email,
    ipAddress: clientIp,
  });

  if (!result.success) {
    return json({ success: false, error: result.error }, 409);
  }

  return json({
    success: true,
    data: {
      id: import_id,
      status: 'reconciliation_ready',
      reconciliation: result.data,
      message: `Reconciliation complete: ${result.data!.summary.newTasks} new, ${result.data!.summary.modifiedTasks} modified, ${result.data!.summary.unchangedTasks} unchanged, ${result.data!.summary.removedCandidates} removed, ${result.data!.summary.conflicts} conflicts.`,
    },
  });
}

/**
 * TPI-7: Handle get_reconciliation — retrieve stored reconciliation result.
 */
async function handleGetReconciliation(
  db: D1Database,
  companyId: string,
  user: any,
  body: Record<string, any>
): Promise<Response> {
  const { import_id } = body;

  if (!import_id) return json({ error: 'import_id is required' }, 400);

  const result = await getReconciliation(db, companyId, import_id);

  if (!result.success) {
    return json({ success: false, error: result.error }, 404);
  }

  return json({
    success: true,
    data: {
      id: import_id,
      reconciliation: result.data,
    },
  });
}

/**
 * TPI-7: Handle confirm_reconciliation — user confirms the proposed changes.
 * Blocks if there are unresolved conflicts.
 */
async function handleConfirmReconciliation(
  db: D1Database,
  companyId: string,
  user: any,
  body: Record<string, any>,
  clientIp: string
): Promise<Response> {
  const { import_id } = body;

  if (!import_id) return json({ error: 'import_id is required' }, 400);

  const result = await confirmReconciliation(db, {
    importId: import_id,
    companyId,
    userId: user.id,
    userEmail: user.email,
    ipAddress: clientIp,
  });

  if (!result.success) {
    return json({ success: false, error: result.error }, 409);
  }

  return json({
    success: true,
    data: {
      id: import_id,
      status: 'reconciliation_confirmed',
      message: 'Reconciliation confirmed. Ready to apply changes.',
    },
  });
}

/**
 * TPI-7: Handle apply_reconciliation — atomically apply the confirmed changes.
 *
 * Concurrency: Only one apply request can succeed (state transition guard).
 * Idempotency: Returns error if already applied.
 */
async function handleApplyReconciliation(
  db: D1Database,
  companyId: string,
  user: any,
  body: Record<string, any>,
  clientIp: string
): Promise<Response> {
  const { import_id, project_id } = body;

  if (!import_id) return json({ error: 'import_id is required' }, 400);
  if (!project_id) return json({ error: 'project_id is required' }, 400);

  const result = await applyConfirmedReconciliation(db, {
    importId: import_id,
    projectId: project_id,
    companyId,
    userId: user.id,
    userEmail: user.email,
    ipAddress: clientIp,
  });

  if (!result.success) {
    return json({ success: false, error: result.error }, 409);
  }

  return json({
    success: true,
    data: {
      id: import_id,
      status: 'update_completed',
      apply_result: result.data,
      message: `Reconciliation applied successfully: ${result.data!.tasksCreated} created, ${result.data!.tasksUpdated} updated, ${result.data!.tasksRemoved} removed.`,
    },
  });
}
