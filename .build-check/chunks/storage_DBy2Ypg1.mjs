globalThis.process ??= {};
globalThis.process.env ??= {};
//#region src/lib/storage.ts
var TOKEN_EXPIRY_SECONDS = 300;
/** Generate an HMAC-SHA256 signed download token with expiry */
async function generateSignedToken(params) {
	const expires = Math.floor(Date.now() / 1e3) + TOKEN_EXPIRY_SECONDS;
	const payload = `${params.storageKey}|${params.attachmentId}|${params.userId}|${expires}`;
	const sig = await hmacSign(await getSigningKey(), payload);
	return btoa(JSON.stringify({
		k: params.storageKey,
		a: params.attachmentId,
		u: params.userId,
		e: expires,
		s: sig
	}));
}
/** Verify a signed download token. Returns payload or null if invalid/expired */
async function verifySignedToken(token) {
	try {
		const { k, a, u, e, s } = JSON.parse(atob(token));
		if (Math.floor(Date.now() / 1e3) > e) return null;
		const payload = `${k}|${a}|${u}|${e}`;
		if (s !== await hmacSign(await getSigningKey(), payload)) return null;
		return {
			storageKey: k,
			attachmentId: a,
			userId: u
		};
	} catch {
		return null;
	}
}
/** Verify user owns the RFQ attachment (ownership + workspace validation) */
async function verifyRfqAttachmentAccess(db, attachmentId, rfqId, userId) {
	return await db.prepare(`SELECT a.file_name, a.file_size, a.file_type, a.storage_key
     FROM rfq_attachments a
     JOIN rfqs r ON a.rfq_id = r.id
     WHERE a.id = ? AND a.rfq_id = ? AND r.user_id = ?`).bind(attachmentId, rfqId, userId).first() || null;
}
/** Verify user owns the review attachment (ownership + workspace validation) */
async function verifyReviewAttachmentAccess(db, attachmentId, userId) {
	return await db.prepare(`SELECT ra.file_name, ra.file_size, ra.file_type, ra.storage_key
     FROM rfq_review_attachments ra
     JOIN rfq_review_categories rc ON ra.review_category_id = rc.id OR ra.review_activity_id IN (
       SELECT id FROM rfq_review_activities WHERE review_category_id = rc.id
     )
     JOIN rfqs r ON rc.rfq_id = r.id
     WHERE ra.id = ? AND r.user_id = ?`).bind(attachmentId, userId).first() || null;
}
/** Security headers to prevent caching/leaking of signed responses */
var SECURITY_HEADERS = {
	"Cache-Control": "no-store, no-cache, must-revalidate, private",
	"X-Content-Type-Options": "nosniff",
	"X-Frame-Options": "DENY",
	"Content-Security-Policy": "default-src 'none'"
};
async function getSigningKey() {
	const raw = new TextEncoder().encode("mfgcal-storage-signing-key-v1");
	return crypto.subtle.importKey("raw", raw, {
		name: "HMAC",
		hash: "SHA-256"
	}, false, ["sign"]);
}
async function hmacSign(key, data) {
	const encoded = new TextEncoder().encode(data);
	const sig = await crypto.subtle.sign("HMAC", key, encoded);
	return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
//#endregion
export { verifySignedToken as a, verifyRfqAttachmentAccess as i, generateSignedToken as n, verifyReviewAttachmentAccess as r, SECURITY_HEADERS as t };
