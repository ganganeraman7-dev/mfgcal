import { env } from 'cloudflare:workers';
export const prerender = false;

/**
 * Unified Dynamic Route: /workspace/rfqs/[id]/documents/[param]
 * ─────────────────────────────────────────────────────────────
 * Handles BOTH:
 *   - Single document operations (GET by doc UUID) → /documents/{docId}
 *   - Department review document CRUD → /documents/{dept-slug}
 *
 * Detection logic:
 *   - If param matches UUID format (8-4-4-4-12 hex) → document operations
 *   - Otherwise → department document operations
 *
 * This eliminates the Astro route collision between [docId].ts and [department].ts.
 */

import type { APIRoute } from 'astro';
import { resolveAccessType } from '../../../../../lib/rbac';
import { getClientIp } from '../../../../../lib/audit';
import { createDepartmentHandlers } from '../../../../../lib/documents/department-handler';

// UUID v4 pattern (loose: 8-4-4-4-12 hex chars)
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(s: string): boolean {
  return UUID_PATTERN.test(s);
}

// ─── MIME Types for document download ─────────────────────────────────────────

const MIME_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  doc: 'application/msword',
  step: 'application/step',
  stp: 'application/step',
  dxf: 'application/dxf',
  dwg: 'application/acad',
  zip: 'application/zip',
  rar: 'application/vnd.rar',
  '7z': 'application/x-7z-compressed',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  bmp: 'image/bmp',
  tif: 'image/tiff',
  tiff: 'image/tiff',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  csv: 'text/csv',
};

function encodeFileName(name: string): string {
  return name.replace(/["\\\n\r]/g, '_');
}

// ─── GET: Document download (UUID) OR Department document list (slug) ─────────

export const GET: APIRoute = async (context) => {
  const param = context.params.param;
  if (!param) return jsonResponse({ error: 'Missing parameter' }, 400);

  // Department slug → delegate to department handler
  if (!isUuid(param)) {
    const handlers = createDepartmentHandlers(param);
    return handlers.GET(context);
  }

  // UUID → document download
  const db = env.DB;
  const storage = env.STORAGE;
  const user = context.locals.user;
  if (!user) return new Response('Unauthorized', { status: 401 });

  const rfqId = context.params.id;
  const docId = param;
  if (!rfqId) return new Response('Missing parameters', { status: 400 });

  const companyId = user.company_id;
  if (!companyId) return new Response('No company context', { status: 403 });

  const userAccessType = resolveAccessType(user);

  const doc = await db.prepare(
    `SELECT d.*, dept.department_code, dept.department_name
     FROM documents d
     LEFT JOIN departments dept ON d.department_id = dept.id
     WHERE d.id = ? AND d.rfq_id = ? AND d.company_id = ?`
  ).bind(docId, rfqId, companyId).first<any>();

  if (!doc) return new Response('Document not found', { status: 404 });

  // Access control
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
    return new Response('Forbidden: You do not have access to this document', { status: 403 });
  }

  const storagePath = doc.storage_path;
  const object = await storage.get(storagePath);
  if (!object) return new Response('File not found in storage', { status: 404 });

  // Log download
  const ip = getClientIp(context.request);
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);

  await db.batch([
    db.prepare(
      `INSERT INTO document_downloads (id, company_id, document_id, version_number, downloaded_by, ip_address, downloaded_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).bind(crypto.randomUUID(), companyId, docId, doc.current_version, user.id, ip, ts),
    db.prepare(
      `INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at)
       VALUES (?, ?, ?, 'downloaded', ?, ?, ?, ?)`
    ).bind(
      crypto.randomUUID(), companyId, docId,
      JSON.stringify({ version: doc.current_version, user_access_type: userAccessType }),
      user.id, ip, ts
    ),
  ]);

  const contentType = doc.mime_type || MIME_TYPES[doc.file_extension] || 'application/octet-stream';
  const forceDownload = context.url.searchParams.get('download') === '1';
  const disposition = forceDownload
    ? `attachment; filename="${encodeFileName(doc.original_name)}"`
    : `inline; filename="${encodeFileName(doc.original_name)}"`;

  return new Response(object.body as unknown as ReadableStream, {
    headers: {
      'Content-Type': contentType,
      'Content-Disposition': disposition,
      'Content-Length': String(doc.file_size),
      'Cache-Control': 'private, no-cache',
      'X-Content-Type-Options': 'nosniff',
    },
  });
};

// ─── POST: Department document upload (slug only) ─────────────────────────────

export const POST: APIRoute = async (context) => {
  const param = context.params.param;
  if (!param) return jsonResponse({ error: 'Missing parameter' }, 400);

  // POST is only valid for department slugs (not doc IDs)
  if (isUuid(param)) {
    return jsonResponse({ error: 'POST not supported for document IDs' }, 405);
  }

  const handlers = createDepartmentHandlers(param);
  return handlers.POST(context);
};

// ─── PUT: Department document update (slug only) ──────────────────────────────

export const PUT: APIRoute = async (context) => {
  const param = context.params.param;
  if (!param) return jsonResponse({ error: 'Missing parameter' }, 400);

  if (isUuid(param)) {
    return jsonResponse({ error: 'PUT not supported for document IDs' }, 405);
  }

  const handlers = createDepartmentHandlers(param);
  return handlers.PUT(context);
};

// ─── DELETE: Document delete (UUID) OR Department doc delete (slug) ────────────

export const DELETE: APIRoute = async (context) => {
  const param = context.params.param;
  if (!param) return jsonResponse({ error: 'Missing parameter' }, 400);

  // For both UUIDs and slugs, delegate to department handler
  // The department handler handles deletion by document ID within a department context
  if (!isUuid(param)) {
    const handlers = createDepartmentHandlers(param);
    return handlers.DELETE(context);
  }

  // UUID delete not implemented at this level (handled via department endpoints)
  return jsonResponse({ error: 'Use department endpoint for document deletion' }, 405);
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function jsonResponse(data: any, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
