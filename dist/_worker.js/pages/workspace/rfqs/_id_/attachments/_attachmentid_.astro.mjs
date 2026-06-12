globalThis.process ??= {}; globalThis.process.env ??= {};
export { renderers } from '../../../../../renderers.mjs';

const GET = async ({ params, url, locals }) => {
  const { id: rfqId, attachmentId } = params;
  const db = locals.runtime.env.DB;
  const storage = locals.runtime.env.STORAGE;
  const user = locals.user;
  if (!user) return new Response("Unauthorized", { status: 401 });
  const att = await db.prepare(
    "SELECT * FROM rfq_attachments WHERE id = ? AND rfq_id = ? AND user_id = ?"
  ).bind(attachmentId, rfqId, user.id).first();
  if (!att) {
    return new Response("Attachment not found.", { status: 404, headers: { "content-type": "text/plain" } });
  }
  const object = await storage.get(att.storage_key);
  if (!object) {
    return new Response("Unable to access attachment.", { status: 404, headers: { "content-type": "text/plain" } });
  }
  const isDownload = url.searchParams.has("download");
  const contentType = att.file_type || "application/octet-stream";
  const disposition = isDownload ? `attachment; filename="${att.file_name}"` : `inline; filename="${att.file_name}"`;
  if (isDownload) {
    await db.prepare(
      "INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'attachment_downloaded', 'rfq', ?, ?)"
    ).bind(crypto.randomUUID(), user.id, rfqId, `Downloaded ${att.file_name}`).run();
  }
  return new Response(object.body, {
    headers: {
      "content-type": contentType,
      "content-disposition": disposition,
      "content-length": att.file_size.toString()
    }
  });
};

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  GET
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
