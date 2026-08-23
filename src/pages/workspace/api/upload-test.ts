/**
 * TPI Upload Handler — Standalone endpoint for file upload.
 * This is separated from the main timeplan-import endpoint to avoid
 * module initialization issues with heavy imports (xlsx, MPP adapter).
 */
export const prerender = false;
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { detectFormat } from '../../../lib/timeplan-import/format-detection-service';
import { createImportJob } from '../../../lib/timeplan-import/import-job-service';
import type { CreateImportJobInput } from '../../../lib/timeplan-import/import-job-service';
import { IMPORT_FILE_LIMITS } from '../../../lib/timeplan-import/types';
import type { ImportSourceFormat } from '../../../lib/timeplan-import/types';
import { logAudit, getClientIp } from '../../../lib/audit';

const json = (data: any, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const TPI_ALLOWED_EXTENSIONS = ['.xlsx', '.xls', '.xml', '.mpp'];

function extractExtension(fileName: string): string {
  const lastDot = fileName.lastIndexOf('.');
  if (lastDot === -1) return '';
  return fileName.slice(lastDot).toLowerCase();
}

function generateStorageKey(companyId: string, projectId: string, importId: string, fileName: string): string {
  const ext = extractExtension(fileName);
  const timestamp = Date.now();
  return `timeplan-imports/${companyId}/${projectId}/${importId}_${timestamp}${ext}`;
}

function generateId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(21));
  return Array.from(bytes).map(b => b.toString(36)).join('').slice(0, 21);
}

function getFormatDisplayName(format: ImportSourceFormat): string {
  switch (format) {
    case 'excel': return 'Excel';
    case 'microsoft_project_xml': return 'Microsoft Project XML';
    case 'microsoft_project_mpp': return 'Microsoft Project';
    default: return format;
  }
}

export const POST: APIRoute = async ({ locals, request }) => {
  try {
    const user = locals.user;
    if (!user) return json({ error: 'Unauthorized' }, 401);
    if (!user.company_id) return json({ error: 'No workspace' }, 403);

    const can = locals.can;
    if (!can || !can('timeplan_import', 'create')) {
      return json({ error: 'Forbidden. Insufficient permissions to create imports.' }, 403);
    }

    const db = env.DB;
    const companyId = user.company_id;
    const clientIp = getClientIp(request);

    const contentType = request.headers.get('content-type') || '';
    if (!contentType.includes('multipart/form-data')) {
      return json({ error: 'Expected multipart/form-data' }, 400);
    }

    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const projectId = formData.get('project_id') as string | null;
    const profileId = formData.get('profile_id') as string | null;

    // ─── Validation ─────────────────────────────────────────────────────
    if (!file) return json({ error: 'No file provided' }, 400);
    if (!projectId) return json({ error: 'project_id is required' }, 400);

    const fileName = file.name;
    const fileSize = file.size;

    if (fileSize > IMPORT_FILE_LIMITS.MAX_FILE_SIZE_BYTES) {
      return json({ error: `File too large. Maximum size is ${IMPORT_FILE_LIMITS.MAX_FILE_SIZE_BYTES / (1024 * 1024)} MB.` }, 413);
    }
    if (fileSize === 0) {
      return json({ error: 'File is empty' }, 400);
    }

    const extension = extractExtension(fileName);
    if (!extension || !TPI_ALLOWED_EXTENSIONS.includes(extension)) {
      return json({ error: `Unsupported file type: ${extension || 'none'}. Supported: .xlsx, .xls, .xml, .mpp` }, 415);
    }

    // Verify project belongs to company
    const project = await db.prepare(
      `SELECT id, project_name FROM projects WHERE id = ? AND company_id = ?`
    ).bind(projectId, companyId).first<{ id: string; project_name: string }>();

    if (!project) {
      return json({ error: 'Project not found or access denied' }, 404);
    }

    // ─── Read file content ──────────────────────────────────────────────
    let fileBuffer: ArrayBuffer;
    try {
      fileBuffer = await file.arrayBuffer();
    } catch (readErr: any) {
      return json({ error: 'Failed to read uploaded file.' }, 400);
    }

    // ─── Detect format ──────────────────────────────────────────────────
    const formatResult = await detectFormat(fileName, fileBuffer);
    if (!formatResult.success) {
      return json({ error: formatResult.error }, 422);
    }
    const detectedFormat = formatResult.data!.format;

    // ─── Store file in R2 ───────────────────────────────────────────────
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
      console.error('[TPI] R2 storage put failed:', storageErr);
      return json({ error: 'Failed to store uploaded file. Please try again.' }, 503);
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
      console.error('[TPI] createImportJob failed:', dbErr);
      try { await env.STORAGE.delete(storageKey); } catch (_) {}
      return json({ error: 'Failed to create import record. Please try again.' }, 503);
    }

    if (!jobResult.success) {
      try { await env.STORAGE.delete(storageKey); } catch (_) {}
      return json({ error: jobResult.error }, 500);
    }

    const job = jobResult.data!;

    // ─── Audit ──────────────────────────────────────────────────────────
    try {
      await logAudit(db, {
        userId: user.id,
        userEmail: user.email,
        action: 'timeplan_import.uploaded',
        entityType: 'timeplan_import',
        entityId: job.id,
        newValue: { project_id: projectId, file_name: fileName, file_size: fileSize, format: detectedFormat },
        ipAddress: clientIp,
      });
    } catch (_) {}

    // ─── Return ─────────────────────────────────────────────────────────
    return json({
      success: true,
      data: {
        id: job.id,
        status: 'uploaded',
        source_format: detectedFormat,
        format_display_name: getFormatDisplayName(detectedFormat),
        original_file_name: fileName,
        original_file_size: fileSize,
        profile_id: profileId || null,
        message: 'File uploaded successfully. Analyzing...',
      },
    });
  } catch (err: any) {
    console.error('[TPI] Upload endpoint fatal error:', err?.message, err?.stack);
    return json({ error: `Upload failed: ${err?.message || 'Unknown error'}` }, 500);
  }
};
