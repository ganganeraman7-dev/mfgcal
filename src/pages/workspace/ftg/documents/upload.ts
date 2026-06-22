import type { APIRoute } from 'astro';

function generateId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(21));
  return Array.from(bytes).map(b => b.toString(36)).join('').slice(0, 21);
}

export const POST: APIRoute = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return new Response('Unauthorized', { status: 401 });

  const db = locals.runtime.env.DB;
  const storage = locals.runtime.env.STORAGE;
  const companyId = user.company_id;

  const form = await request.formData();
  const file = form.get('file') as File | null;
  if (!file) return new Response(JSON.stringify({ error: 'No file' }), { status: 400 });

  const id = generateId();
  const storageKey = `ftg-docs/${companyId}/${id}/${file.name}`;

  await storage.put(storageKey, file.stream(), { httpMetadata: { contentType: file.type } });

  const projectId = form.get('project_id') as string || null;
  const ftgId = form.get('ftg_id') as string || null;
  const description = form.get('description') as string || null;

  await db.prepare(
    `INSERT INTO ftg_documents (id, company_id, file_name, file_size, file_type, storage_key, uploaded_by, project_id, ftg_id, description)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(id, companyId, file.name, file.size, file.type || 'application/octet-stream', storageKey, user.id, projectId, ftgId, description).run();

  return new Response(JSON.stringify({ success: true, id }), { status: 200, headers: { 'content-type': 'application/json' } });
};
