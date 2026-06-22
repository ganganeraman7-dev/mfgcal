globalThis.process ??= {}; globalThis.process.env ??= {};
const TOKEN_EXPIRY_SECONDS = 300;
async function generateSignedToken(params) {
  const expires = Math.floor(Date.now() / 1e3) + TOKEN_EXPIRY_SECONDS;
  const payload = `${params.storageKey}|${params.attachmentId}|${params.userId}|${expires}`;
  const key = await getSigningKey();
  const sig = await hmacSign(key, payload);
  return btoa(JSON.stringify({ k: params.storageKey, a: params.attachmentId, u: params.userId, e: expires, s: sig }));
}
async function verifySignedToken(token) {
  try {
    const { k, a, u, e, s } = JSON.parse(atob(token));
    if (Math.floor(Date.now() / 1e3) > e) return null;
    const payload = `${k}|${a}|${u}|${e}`;
    const key = await getSigningKey();
    const expected = await hmacSign(key, payload);
    if (s !== expected) return null;
    return { storageKey: k, attachmentId: a, userId: u };
  } catch {
    return null;
  }
}
async function verifyRfqAttachmentAccess(db, attachmentId, rfqId, userId) {
  const att = await db.prepare(
    `SELECT a.file_name, a.file_size, a.file_type, a.storage_key
     FROM rfq_attachments a
     JOIN rfqs r ON a.rfq_id = r.id
     WHERE a.id = ? AND a.rfq_id = ? AND r.user_id = ?`
  ).bind(attachmentId, rfqId, userId).first();
  return att || null;
}
async function verifyReviewAttachmentAccess(db, attachmentId, userId) {
  const att = await db.prepare(
    `SELECT ra.file_name, ra.file_size, ra.file_type, ra.storage_key
     FROM rfq_review_attachments ra
     JOIN rfq_review_categories rc ON ra.review_category_id = rc.id OR ra.review_activity_id IN (
       SELECT id FROM rfq_review_activities WHERE review_category_id = rc.id
     )
     JOIN rfqs r ON rc.rfq_id = r.id
     WHERE ra.id = ? AND r.user_id = ?`
  ).bind(attachmentId, userId).first();
  return att || null;
}
const SECURITY_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, private",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Content-Security-Policy": "default-src 'none'"
};
async function getSigningKey() {
  const encoder = new TextEncoder();
  const raw = encoder.encode("mfgcal-storage-signing-key-v1");
  return crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
}
async function hmacSign(key, data) {
  const encoded = new TextEncoder().encode(data);
  const sig = await crypto.subtle.sign("HMAC", key, encoded);
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export { SECURITY_HEADERS as S, verifyRfqAttachmentAccess as a, verifyReviewAttachmentAccess as b, generateSignedToken as g, verifySignedToken as v };
