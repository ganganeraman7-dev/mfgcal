globalThis.process ??= {}; globalThis.process.env ??= {};
function generateId(length) {
  const bytes = crypto.getRandomValues(new Uint8Array(length || 21));
  return Array.from(bytes).map((b) => b.toString(36)).join("").slice(0, length || 21);
}
const SESSION_DURATION = 30 * 24 * 60 * 60 * 1e3;
async function hashPassword(password) {
  const encoder = new TextEncoder();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const hash = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 1e5, hash: "SHA-256" }, keyMaterial, 256);
  const saltHex = Array.from(salt).map((b) => b.toString(16).padStart(2, "0")).join("");
  const hashHex = Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${saltHex}:${hashHex}`;
}
async function verifyPassword(password, stored) {
  const [saltHex, hashHex] = stored.split(":");
  const salt = new Uint8Array(saltHex.match(/.{2}/g).map((b) => parseInt(b, 16)));
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const hash = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 1e5, hash: "SHA-256" }, keyMaterial, 256);
  const computedHex = Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, "0")).join("");
  return computedHex === hashHex;
}
async function createUser(db, email, password, name, company) {
  const id = generateId();
  const password_hash = await hashPassword(password);
  await db.prepare("INSERT INTO users (id, email, password_hash, name, company) VALUES (?, ?, ?, ?, ?)").bind(id, email.toLowerCase(), password_hash, name, company || null).run();
  await db.prepare("INSERT INTO user_settings (user_id) VALUES (?)").bind(id).run();
  return { id, email: email.toLowerCase(), name, company: company || null, created_at: (/* @__PURE__ */ new Date()).toISOString() };
}
async function authenticateUser(db, email, password) {
  const row = await db.prepare("SELECT id, email, password_hash, name, company, created_at FROM users WHERE email = ?").bind(email.toLowerCase()).first();
  if (!row) return null;
  const valid = await verifyPassword(password, row.password_hash);
  if (!valid) return null;
  return { id: row.id, email: row.email, name: row.name, company: row.company, created_at: row.created_at };
}
async function createSession(db, userId) {
  const id = generateId(32);
  const expires_at = new Date(Date.now() + SESSION_DURATION).toISOString();
  await db.prepare("INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)").bind(id, userId, expires_at).run();
  return { id, user_id: userId, expires_at };
}
async function validateSession(db, sessionId) {
  const row = await db.prepare(`
    SELECT s.id as sid, s.user_id, s.expires_at, u.id as uid, u.email, u.name, u.company, u.created_at
    FROM sessions s JOIN users u ON s.user_id = u.id WHERE s.id = ?
  `).bind(sessionId).first();
  if (!row) return null;
  if (new Date(row.expires_at) < /* @__PURE__ */ new Date()) {
    await db.prepare("DELETE FROM sessions WHERE id = ?").bind(sessionId).run();
    return null;
  }
  return {
    user: { id: row.uid, email: row.email, name: row.name, company: row.company, created_at: row.created_at },
    session: { id: row.sid, user_id: row.user_id, expires_at: row.expires_at }
  };
}
async function deleteSession(db, sessionId) {
  await db.prepare("DELETE FROM sessions WHERE id = ?").bind(sessionId).run();
}
async function createPasswordReset(db, email) {
  const user = await db.prepare("SELECT id FROM users WHERE email = ?").bind(email.toLowerCase()).first();
  if (!user) return null;
  const id = generateId(32);
  const expires_at = new Date(Date.now() + 60 * 60 * 1e3).toISOString();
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
function getSessionCookie(sessionId) {
  return `session=${sessionId}; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=${30 * 24 * 60 * 60}`;
}
function clearSessionCookie() {
  return "session=; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=0";
}
function getSessionIdFromCookie(cookie) {
  if (!cookie) return null;
  const match = cookie.match(/session=([^;]+)/);
  return match ? match[1] : null;
}

export { getSessionIdFromCookie as a, createPasswordReset as b, createSession as c, authenticateUser as d, deleteSession as e, clearSessionCookie as f, getSessionCookie as g, createUser as h, hashPassword as i, resetPassword as r, validateSession as v };
