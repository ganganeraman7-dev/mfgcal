import type { APIRoute } from 'astro';

export const GET: APIRoute = async ({ params, locals }) => {
  const user = locals.user;
  if (!user) return new Response('Unauthorized', { status: 401 });

  const db = locals.runtime.env.DB;
  const storage = locals.runtime.env.STORAGE;

  const doc = await db.prepare(
    `SELECT file_name, file_size, file_type, storage_key FROM ftg_documents WHERE id = ? AND company_id = ? AND deleted_at IS NULL`
  ).bind(params.id, user.company_id).first<{ file_name: string; file_size: number; file_type: string; storage_key: string }>();

  if (!doc) return new Response('Not found', { status: 404 });

  const object = await storage.get(doc.storage_key);
  if (!object) return new Response('File not found', { status: 404 });

  return new Response(object.body, {
    headers: {
      'content-type': doc.file_type || 'application/octet-stream',
      'content-disposition': `attachment; filename="${doc.file_name}"`,
      'content-length': String(doc.file_size),
    },
  });
};
