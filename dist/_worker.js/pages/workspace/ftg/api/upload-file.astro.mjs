globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent } from '../../../../chunks/astro/server_BaikB3hC.mjs';
export { renderers } from '../../../../renderers.mjs';

const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$UploadFile = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$UploadFile;
  if (Astro2.request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const user = Astro2.locals.user;
  const db = Astro2.locals.runtime.env.DB;
  const bucket = Astro2.locals.runtime.env.STORAGE;
  const companyId = user.company_id;
  const form = await Astro2.request.formData();
  const file = form.get("file");
  const activityId = form.get("activity_id");
  if (!file || !activityId) return new Response(JSON.stringify({ error: "file and activity_id required" }), { status: 400 });
  const act = await db.prepare(
    `SELECT a.ftg_id, f.company_id, f.vendor_id, f.project_id FROM ftg_activities a JOIN ftgs f ON f.id = a.ftg_id WHERE a.id = ?`
  ).bind(activityId).first();
  if (!act || act.company_id !== companyId && act.vendor_id !== user.vendor_id) {
    return new Response(JSON.stringify({ error: "Forbidden" }), { status: 403 });
  }
  const docId = crypto.randomUUID();
  const storageKey = `ftg/${companyId}/${act.ftg_id}/${docId}/${file.name}`;
  if (bucket) {
    await bucket.put(storageKey, await file.arrayBuffer(), { httpMetadata: { contentType: file.type } });
  }
  await db.batch([
    db.prepare(`INSERT INTO ftg_documents (id, company_id, file_name, file_size, file_type, storage_key, uploaded_by, ftg_id, project_id, created_at) VALUES (?,?,?,?,?,?,?,?,?,datetime('now'))`).bind(
      docId,
      companyId,
      file.name,
      file.size,
      file.type,
      storageKey,
      user.id,
      act.ftg_id,
      act.project_id
    ),
    db.prepare(`INSERT INTO ftg_activity_documents (id, activity_id, document_id, created_at) VALUES (?,?,?,datetime('now'))`).bind(
      crypto.randomUUID(),
      activityId,
      docId
    )
  ]);
  return new Response(JSON.stringify({ success: true, document_id: docId, file_name: file.name }), {
    status: 200,
    headers: { "Content-Type": "application/json" }
  });
}, "C:/Sheet Metal Calculator/src/pages/workspace/ftg/api/upload-file.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/ftg/api/upload-file.astro";
const $$url = "/workspace/ftg/api/upload-file/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$UploadFile,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
