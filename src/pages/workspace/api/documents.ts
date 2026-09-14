import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { uploadDocument, searchDocuments, getVersionHistory, getDocumentMetrics, downloadDocument } from '../../../lib/documents/service';
import { resolveAccessType } from '../../../lib/rbac';
import { handleApiError, htmlErrorResponse } from '../../../lib/documents/api-errors';

const json = (d: any, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'Content-Type': 'application/json' } });

export const GET: APIRoute = async ({ locals, url, request }) => {
  const user = locals.user;
  if (!user) return json({error:'Unauthorized'}, 401);
  if (!user.company_id) return json({error:'No workspace'}, 403);
  const db = env.DB;
  const storage = env.STORAGE;
  const action = url.searchParams.get('action');
  try {
    if (action === 'metrics') return json(await getDocumentMetrics(db, user.company_id));
    if (action === 'versions') return json(await getVersionHistory(db, url.searchParams.get('id')!, user.company_id));

    if (action === 'download') {
      const documentId = url.searchParams.get('id');
      if (!documentId) return htmlErrorResponse('No document was specified.', 400);
      try {
        const ip = request.headers.get('cf-connecting-ip') || 'unknown';
        const userRole = resolveAccessType(user);
        const versionParam = url.searchParams.get('version');
        const version = versionParam ? parseInt(versionParam) : undefined;
        const result = await downloadDocument(db, storage, documentId, user.id, userRole, user.company_id, ip, version);
        if ('error' in result) return htmlErrorResponse(result.error, 403);
        return new Response(result.stream as any, {
          status: 200,
          headers: {
            'Content-Type': result.mimeType || 'application/octet-stream',
            'Content-Disposition': `attachment; filename="${encodeURIComponent(result.fileName)}"`,
          },
        });
      } catch (e: any) {
        // Download links open in a new tab — return a friendly HTML page, never raw SQL.
        console.error('[documents.download]', e?.message, e?.stack);
        return htmlErrorResponse('This document could not be downloaded right now. Please try again later.', 500);
      }
    }

    const result = await searchDocuments(db, { company_id: user.company_id, search: url.searchParams.get('search') || undefined, rfq_id: url.searchParams.get('rfq_id') || undefined, category: url.searchParams.get('category') || undefined, page: parseInt(url.searchParams.get('page') || '1') });
    return json(result);
  } catch (e: any) { return handleApiError('documents.get', e, 'Unable to load documents. Please try again.'); }
};

export const POST: APIRoute = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return json({error:'Unauthorized'}, 401);
  if (!user.company_id) return json({error:'No workspace'}, 403);
  const db = env.DB;
  const storage = env.STORAGE;
  try {
    const form = await request.formData();
    const file = form.get('file') as File;
    if (!file) return json({error:'File required'}, 400);
    const ip = request.headers.get('cf-connecting-ip') || 'unknown';
    const result = await uploadDocument(db, storage, file, { rfq_id: form.get('rfq_id') as string || undefined, category: (form.get('category') as string || 'other') as any, department_id: form.get('department_id') as string || undefined, upload_reason: form.get('reason') as string || undefined }, user.id, user.company_id, ip);
    return json(result, 201);
  } catch (e: any) { return handleApiError('documents.upload', e, 'Document upload failed. Please try again.'); }
};
