export const prerender = false;
import type { APIRoute } from 'astro';
import { uploadDocument, downloadDocument, searchDocuments, getVersionHistory, getDocumentMetrics } from '../../../lib/documents/service';

const json = (d: any, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'Content-Type': 'application/json' } });

export const GET: APIRoute = async ({ locals, url }) => {
  const user = locals.user;
  if (!user) return json({error:'Unauthorized'}, 401);
  if (!user.company_id) return json({error:'No workspace'}, 403);
  const db = locals.runtime.env.DB;
  const action = url.searchParams.get('action');
  try {
    if (action === 'metrics') return json(await getDocumentMetrics(db, user.company_id));
    if (action === 'versions') return json(await getVersionHistory(db, url.searchParams.get('id')!, user.company_id));
    const result = await searchDocuments(db, { company_id: user.company_id, search: url.searchParams.get('search') || undefined, rfq_id: url.searchParams.get('rfq_id') || undefined, category: url.searchParams.get('category') || undefined, page: parseInt(url.searchParams.get('page') || '1') });
    return json(result);
  } catch (e: any) { return json({error: e.message}, 500); }
};

export const POST: APIRoute = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return json({error:'Unauthorized'}, 401);
  if (!user.company_id) return json({error:'No workspace'}, 403);
  const db = locals.runtime.env.DB;
  const storage = locals.runtime.env.STORAGE;
  try {
    const form = await request.formData();
    const file = form.get('file') as File;
    if (!file) return json({error:'File required'}, 400);
    const ip = request.headers.get('cf-connecting-ip') || 'unknown';
    const result = await uploadDocument(db, storage, file, { rfq_id: form.get('rfq_id') as string || undefined, category: (form.get('category') as string || 'other') as any, department_id: form.get('department_id') as string || undefined, upload_reason: form.get('reason') as string || undefined }, user.id, user.company_id, ip);
    return json(result, 201);
  } catch (e: any) { return json({error: e.message}, 500); }
};
