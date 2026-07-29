globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
//#region src/lib/audit.ts
var audit_exports = /* @__PURE__ */ __exportAll({
	getClientIp: () => getClientIp,
	logAudit: () => logAudit
});
function generateId() {
	const bytes = crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(21));
	return Array.from(bytes).map((b) => b.toString(36)).join("").slice(0, 21);
}
async function logAudit(db, entry) {
	await db.prepare(`INSERT INTO audit_logs (id, user_id, user_email, action, entity_type, entity_id, old_value, new_value, ip_address) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(generateId(), entry.userId, entry.userEmail, entry.action, entry.entityType, entry.entityId || null, entry.oldValue ? JSON.stringify(entry.oldValue) : null, entry.newValue ? JSON.stringify(entry.newValue) : null, entry.ipAddress || null).run();
}
/** Extract client IP from request headers (CF, X-Forwarded-For, or direct) */
function getClientIp(request) {
	return request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}
//#endregion
export { getClientIp as n, logAudit as r, audit_exports as t };
