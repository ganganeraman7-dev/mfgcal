globalThis.process ??= {}; globalThis.process.env ??= {};
export { renderers } from '../../../renderers.mjs';

async function uploadDocument(db, storage, file, input, userId, companyId, ip) {
  const docId = crypto.randomUUID();
  const versionId = crypto.randomUUID();
  const ext = file.name.split(".").pop()?.toLowerCase() || "";
  const ts = (/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 19);
  const storagePath = `docs/${companyId}/${input.rfq_id || "_general"}/${docId}_v1.${ext}`;
  const arrayBuf = await file.arrayBuffer();
  const hashBuf = await crypto.subtle.digest("SHA-256", arrayBuf);
  const checksum = Array.from(new Uint8Array(hashBuf)).map((b) => b.toString(16).padStart(2, "0")).join("");
  const existing = input.rfq_id ? await db.prepare(
    `SELECT id, current_version FROM documents WHERE company_id = ? AND rfq_id = ? AND original_name = ? AND is_locked = 0`
  ).bind(companyId, input.rfq_id, file.name).first() : null;
  if (existing) {
    const nextVersion = existing.current_version + 1;
    const versionPath = `docs/${companyId}/${input.rfq_id}/${existing.id}_v${nextVersion}.${ext}`;
    await storage.put(versionPath, arrayBuf, { httpMetadata: { contentType: file.type } });
    await db.batch([
      db.prepare(`UPDATE documents SET current_version = ?, file_size = ?, checksum = ?, storage_path = ?, updated_at = ? WHERE id = ?`).bind(nextVersion, file.size, checksum, versionPath, ts, existing.id),
      db.prepare(`INSERT INTO document_versions (id, document_id, company_id, version_number, file_size, checksum, storage_path, uploaded_by, upload_reason, linked_rfq_revision_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(versionId, existing.id, companyId, nextVersion, file.size, checksum, versionPath, userId, input.upload_reason || null, input.linked_rfq_revision_id || null, ts),
      db.prepare(`INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at) VALUES (?, ?, ?, 'version_created', ?, ?, ?, ?)`).bind(crypto.randomUUID(), companyId, existing.id, JSON.stringify({ version: nextVersion, reason: input.upload_reason }), userId, ip, ts)
    ]);
    return { document_id: existing.id, version: nextVersion, storage_path: versionPath };
  }
  await storage.put(storagePath, arrayBuf, { httpMetadata: { contentType: file.type } });
  await db.batch([
    db.prepare(`INSERT INTO documents (id, company_id, rfq_id, revision_id, department_id, category, file_name, original_name, file_extension, mime_type, file_size, checksum, storage_path, current_version, uploaded_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`).bind(docId, companyId, input.rfq_id || null, input.revision_id || null, input.department_id || null, input.category, `${file.name}`, file.name, ext, file.type, file.size, checksum, storagePath, userId, ts, ts),
    db.prepare(`INSERT INTO document_versions (id, document_id, company_id, version_number, file_size, checksum, storage_path, uploaded_by, upload_reason, linked_rfq_revision_id, created_at) VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?)`).bind(versionId, docId, companyId, file.size, checksum, storagePath, userId, input.upload_reason || null, input.linked_rfq_revision_id || null, ts),
    db.prepare(`INSERT INTO document_activity_logs (id, company_id, document_id, action, details, performed_by, ip_address, performed_at) VALUES (?, ?, ?, 'uploaded', ?, ?, ?, ?)`).bind(crypto.randomUUID(), companyId, docId, JSON.stringify({ category: input.category, size: file.size }), userId, ip, ts)
  ]);
  return { document_id: docId, version: 1, storage_path: storagePath };
}
async function searchDocuments(db, filters) {
  let where = "WHERE d.company_id = ?";
  const params = [filters.company_id];
  if (filters.rfq_id) {
    where += " AND d.rfq_id = ?";
    params.push(filters.rfq_id);
  }
  if (filters.category) {
    where += " AND d.category = ?";
    params.push(filters.category);
  }
  if (filters.department_id) {
    where += " AND d.department_id = ?";
    params.push(filters.department_id);
  }
  if (filters.revision_id) {
    where += " AND d.revision_id = ?";
    params.push(filters.revision_id);
  }
  if (filters.uploaded_by) {
    where += " AND d.uploaded_by = ?";
    params.push(filters.uploaded_by);
  }
  if (filters.search) {
    where += " AND (d.file_name LIKE ? OR d.original_name LIKE ?)";
    params.push(`%${filters.search}%`, `%${filters.search}%`);
  }
  if (filters.customer_id) {
    where += " AND d.rfq_id IN (SELECT id FROM rfqs WHERE customer_id = ?)";
    params.push(filters.customer_id);
  }
  const page = filters.page || 1;
  const limit = filters.limit || 20;
  const offset = (page - 1) * limit;
  const [countResult, dataResult] = await Promise.all([
    db.prepare(`SELECT COUNT(*) as total FROM documents d ${where}`).bind(...params).first(),
    db.prepare(`SELECT d.*, u.first_name || ' ' || u.last_name as uploader_name FROM documents d JOIN users u ON d.uploaded_by = u.id ${where} ORDER BY d.created_at DESC LIMIT ? OFFSET ?`).bind(...params, limit, offset).all()
  ]);
  return { documents: dataResult.results || [], total: countResult?.total || 0 };
}
async function getVersionHistory(db, documentId, companyId) {
  const { results } = await db.prepare(
    `SELECT dv.*, u.first_name || ' ' || u.last_name as uploader_name FROM document_versions dv JOIN users u ON dv.uploaded_by = u.id WHERE dv.document_id = ? AND dv.company_id = ? ORDER BY dv.version_number DESC`
  ).bind(documentId, companyId).all();
  return results || [];
}
async function getDocumentMetrics(db, companyId) {
  const [total, storage, recent, byCategory] = await Promise.all([
    db.prepare(`SELECT COUNT(*) as cnt FROM documents WHERE company_id = ?`).bind(companyId).first(),
    db.prepare(`SELECT COALESCE(SUM(file_size),0) as bytes FROM documents WHERE company_id = ?`).bind(companyId).first(),
    db.prepare(`SELECT d.id, d.original_name, d.category, d.current_version, d.created_at, u.first_name || ' ' || u.last_name as uploader FROM documents d JOIN users u ON d.uploaded_by = u.id WHERE d.company_id = ? ORDER BY d.created_at DESC LIMIT 10`).bind(companyId).all(),
    db.prepare(`SELECT category, COUNT(*) as cnt FROM documents WHERE company_id = ? GROUP BY category ORDER BY cnt DESC`).bind(companyId).all()
  ]);
  return {
    total_files: total?.cnt || 0,
    storage_bytes: storage?.bytes || 0,
    storage_display: formatBytes(storage?.bytes || 0),
    recent_uploads: recent.results || [],
    by_category: byCategory.results || []
  };
}
function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1073741824) return `${(bytes / 1048576).toFixed(1)} MB`;
  return `${(bytes / 1073741824).toFixed(2)} GB`;
}

const prerender = false;
const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { "Content-Type": "application/json" } });
const GET = async ({ locals, url }) => {
  const user = locals.user;
  if (!user) return json({ error: "Unauthorized" }, 401);
  if (!user.company_id) return json({ error: "No workspace" }, 403);
  const db = locals.runtime.env.DB;
  const action = url.searchParams.get("action");
  try {
    if (action === "metrics") return json(await getDocumentMetrics(db, user.company_id));
    if (action === "versions") return json(await getVersionHistory(db, url.searchParams.get("id"), user.company_id));
    const result = await searchDocuments(db, { company_id: user.company_id, search: url.searchParams.get("search") || void 0, rfq_id: url.searchParams.get("rfq_id") || void 0, category: url.searchParams.get("category") || void 0, page: parseInt(url.searchParams.get("page") || "1") });
    return json(result);
  } catch (e) {
    return json({ error: e.message }, 500);
  }
};
const POST = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return json({ error: "Unauthorized" }, 401);
  if (!user.company_id) return json({ error: "No workspace" }, 403);
  const db = locals.runtime.env.DB;
  const storage = locals.runtime.env.STORAGE;
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!file) return json({ error: "File required" }, 400);
    const ip = request.headers.get("cf-connecting-ip") || "unknown";
    const result = await uploadDocument(db, storage, file, { rfq_id: form.get("rfq_id") || void 0, category: form.get("category") || "other", department_id: form.get("department_id") || void 0, upload_reason: form.get("reason") || void 0 }, user.id, user.company_id, ip);
    return json(result, 201);
  } catch (e) {
    return json({ error: e.message }, 500);
  }
};

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  GET,
  POST,
  prerender
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
