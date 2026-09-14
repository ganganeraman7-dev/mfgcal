globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
//#region src/lib/auth.ts
var auth_exports = /* @__PURE__ */ __exportAll({
	authenticateUser: () => authenticateUser,
	clearSessionCookie: () => clearSessionCookie,
	createInvitedUser: () => createInvitedUser,
	createPasswordReset: () => createPasswordReset,
	createSession: () => createSession,
	createUser: () => createUser,
	deleteSession: () => deleteSession,
	forceLogoutSession: () => forceLogoutSession,
	getSessionCookie: () => getSessionCookie,
	getSessionIdFromCookie: () => getSessionIdFromCookie,
	hashPassword: () => hashPassword,
	invalidateAllSessions: () => invalidateAllSessions,
	listSessions: () => listSessions,
	resetPassword: () => resetPassword,
	validateSession: () => validateSession
});
function generateId(length) {
	const bytes = crypto.getRandomValues(new Uint8Array(length || 21));
	return Array.from(bytes).map((b) => b.toString(36)).join("").slice(0, length || 21);
}
function generateJoinCode(companyName) {
	return `${companyName.replace(/[^A-Za-z]/g, "").slice(0, 4).toUpperCase() || "COMP"}-${Math.floor(1e3 + Math.random() * 9e3)}`;
}
var SESSION_DURATION = 720 * 60 * 60 * 1e3;
var PBKDF2_ITERATIONS = 1e5;
async function hashPassword(password) {
	const encoder = new TextEncoder();
	const salt = crypto.getRandomValues(/* @__PURE__ */ new Uint8Array(16));
	const keyMaterial = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
	const hash = await crypto.subtle.deriveBits({
		name: "PBKDF2",
		salt,
		iterations: PBKDF2_ITERATIONS,
		hash: "SHA-256"
	}, keyMaterial, 256);
	return `pbkdf2:100000:${Array.from(salt).map((b) => b.toString(16).padStart(2, "0")).join("")}:${Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}
async function verifyPassword(password, stored) {
	let salt, iterations, storedHash;
	if (stored.startsWith("pbkdf2:")) {
		const parts = stored.split(":");
		iterations = parseInt(parts[1]);
		salt = new Uint8Array(parts[2].match(/.{2}/g).map((b) => parseInt(b, 16)));
		storedHash = parts[3];
	} else {
		const [saltHex, hashHex] = stored.split(":");
		salt = new Uint8Array(saltHex.match(/.{2}/g).map((b) => parseInt(b, 16)));
		iterations = 1e5;
		storedHash = hashHex;
	}
	const encoder = new TextEncoder();
	const keyMaterial = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
	const hash = await crypto.subtle.deriveBits({
		name: "PBKDF2",
		salt,
		iterations,
		hash: "SHA-256"
	}, keyMaterial, 256);
	return timingSafeEqual(Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, "0")).join(""), storedHash);
}
/** Constant-time string comparison to prevent timing attacks */
function timingSafeEqual(a, b) {
	if (a.length !== b.length) return false;
	let mismatch = 0;
	for (let i = 0; i < a.length; i++) mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
	return mismatch === 0;
}
async function createUser(db, email, password, name, company) {
	const id = generateId();
	const companyId = generateId();
	const companyName = company || `${name}'s Workspace`;
	const password_hash = await hashPassword(password);
	const joinCode = generateJoinCode(companyName);
	await db.batch([
		db.prepare("INSERT INTO companies (id, name, owner_id, join_code, use_dynamic_workflow) VALUES (?, ?, ?, ?, 1)").bind(companyId, companyName, id, joinCode),
		db.prepare("INSERT INTO users (id, email, password_hash, name, company, company_id, role, onboarding_completed) VALUES (?, ?, ?, ?, ?, ?, ?, 0)").bind(id, email.toLowerCase(), password_hash, name, company || null, companyId, "owner"),
		db.prepare("INSERT INTO user_settings (user_id) VALUES (?)").bind(id)
	]);
	return {
		id,
		email: email.toLowerCase(),
		name,
		company: company || null,
		company_id: companyId,
		department: null,
		created_at: (/* @__PURE__ */ new Date()).toISOString(),
		role: "owner",
		access_type: null
	};
}
/** Create user from invitation (joins existing company, does NOT create a new one) */
async function createInvitedUser(db, email, password, name, companyId, role, department, accessType) {
	const id = generateId();
	const password_hash = await hashPassword(password);
	const companyRow = await db.prepare("SELECT name FROM companies WHERE id = ?").bind(companyId).first();
	await db.batch([db.prepare("INSERT INTO users (id, email, password_hash, name, company, company_id, role, department, access_type) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(id, email.toLowerCase(), password_hash, name, companyRow?.name || null, companyId, role, department || null, accessType || null), db.prepare("INSERT INTO user_settings (user_id) VALUES (?)").bind(id)]);
	return {
		id,
		email: email.toLowerCase(),
		name,
		company: companyRow?.name || null,
		company_id: companyId,
		department: department || null,
		created_at: (/* @__PURE__ */ new Date()).toISOString(),
		role,
		access_type: accessType || null
	};
}
async function authenticateUser(db, email, password) {
	const row = await db.prepare("SELECT id, email, password_hash, name, company, company_id, department, created_at, role, access_type FROM users WHERE email = ?").bind(email.toLowerCase()).first();
	if (!row) return null;
	if (!await verifyPassword(password, row.password_hash)) return null;
	return {
		id: row.id,
		email: row.email,
		name: row.name,
		company: row.company,
		company_id: row.company_id || null,
		department: row.department || null,
		created_at: row.created_at,
		role: row.role || "viewer",
		access_type: row.access_type || null
	};
}
async function createSession(db, userId, request) {
	const id = generateId(32);
	const expires_at = new Date(Date.now() + SESSION_DURATION).toISOString();
	const ip = request?.headers.get("cf-connecting-ip") || request?.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
	const ua = request?.headers.get("user-agent")?.slice(0, 256) || null;
	try {
		await db.prepare("INSERT INTO sessions (id, user_id, expires_at, ip_address, user_agent) VALUES (?, ?, ?, ?, ?)").bind(id, userId, expires_at, ip, ua).run();
	} catch {
		await db.prepare("INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)").bind(id, userId, expires_at).run();
	}
	await db.prepare("UPDATE users SET last_login_at = datetime('now') WHERE id = ?").bind(userId).run();
	return {
		id,
		user_id: userId,
		expires_at
	};
}
async function validateSession(db, sessionId) {
	const row = await db.prepare(`
    SELECT s.id as sid, s.user_id, s.expires_at, u.id as uid, u.email, u.name, u.company, u.company_id, u.department, u.created_at, u.role, u.vendor_id, u.access_type, u.onboarding_completed
    FROM sessions s JOIN users u ON s.user_id = u.id WHERE s.id = ?
  `).bind(sessionId).first();
	if (!row) return null;
	if (new Date(row.expires_at) < /* @__PURE__ */ new Date()) {
		await db.prepare("DELETE FROM sessions WHERE id = ?").bind(sessionId).run();
		return null;
	}
	return {
		user: {
			id: row.uid,
			email: row.email,
			name: row.name,
			company: row.company,
			company_id: row.company_id || null,
			department: row.department || null,
			created_at: row.created_at,
			role: row.role || "viewer",
			access_type: row.access_type || null,
			vendor_id: row.vendor_id || null,
			onboarding_completed: row.onboarding_completed ?? 1
		},
		session: {
			id: row.sid,
			user_id: row.user_id,
			expires_at: row.expires_at
		}
	};
}
async function deleteSession(db, sessionId) {
	await db.prepare("DELETE FROM sessions WHERE id = ?").bind(sessionId).run();
}
async function createPasswordReset(db, email) {
	const user = await db.prepare("SELECT id FROM users WHERE email = ?").bind(email.toLowerCase()).first();
	if (!user) return null;
	const id = generateId(32);
	const expires_at = new Date(Date.now() + 3600 * 1e3).toISOString();
	await db.prepare("INSERT INTO password_resets (id, user_id, expires_at) VALUES (?, ?, ?)").bind(id, user.id, expires_at).run();
	return id;
}
async function resetPassword(db, token, newPassword) {
	const row = await db.prepare("SELECT id, user_id, expires_at, used FROM password_resets WHERE id = ?").bind(token).first();
	if (!row || row.used || new Date(row.expires_at) < /* @__PURE__ */ new Date()) return false;
	const password_hash = await hashPassword(newPassword);
	await db.batch([
		db.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?").bind(password_hash, row.user_id),
		db.prepare("UPDATE password_resets SET used = 1 WHERE id = ?").bind(token),
		db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(row.user_id)
	]);
	return true;
}
var COOKIE_NAME = "__Host-session";
function getSessionCookie(sessionId) {
	return `${COOKIE_NAME}=${sessionId}; Path=/; HttpOnly; SameSite=Strict; Secure; Max-Age=${720 * 60 * 60}`;
}
function clearSessionCookie() {
	return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Strict; Secure; Max-Age=0`;
}
function getSessionIdFromCookie(cookie) {
	if (!cookie) return null;
	const match = cookie.match(/__Host-session=([^;]+)/);
	if (match) return match[1];
	const legacy = cookie.match(/session=([^;]+)/);
	return legacy ? legacy[1] : null;
}
/** Invalidate all sessions for a user (call after password change) */
async function invalidateAllSessions(db, userId, exceptSessionId) {
	if (exceptSessionId) await db.prepare("DELETE FROM sessions WHERE user_id = ? AND id != ?").bind(userId, exceptSessionId).run();
	else await db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(userId).run();
}
/** List all active sessions for a user */
async function listSessions(db, userId) {
	try {
		const { results } = await db.prepare("SELECT id, ip_address, user_agent, created_at, expires_at FROM sessions WHERE user_id = ? AND expires_at > datetime('now') ORDER BY created_at DESC").bind(userId).all();
		return results || [];
	} catch {
		const { results } = await db.prepare("SELECT id, created_at, expires_at FROM sessions WHERE user_id = ? AND expires_at > datetime('now') ORDER BY created_at DESC").bind(userId).all();
		return (results || []).map((r) => ({
			...r,
			ip_address: null,
			user_agent: null
		}));
	}
}
/** Force logout a specific session by ID (ownership must be verified by caller) */
async function forceLogoutSession(db, sessionId, userId) {
	const { meta } = await db.prepare("DELETE FROM sessions WHERE id = ? AND user_id = ?").bind(sessionId, userId).run();
	return (meta?.changes || 0) > 0;
}
//#endregion
export { createPasswordReset as a, deleteSession as c, getSessionIdFromCookie as d, hashPassword as f, validateSession as g, resetPassword as h, createInvitedUser as i, forceLogoutSession as l, listSessions as m, authenticateUser as n, createSession as o, invalidateAllSessions as p, clearSessionCookie as r, createUser as s, auth_exports as t, getSessionCookie as u };
