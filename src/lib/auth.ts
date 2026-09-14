function generateId(length?: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length || 21));
  return Array.from(bytes).map(b => b.toString(36)).join('').slice(0, length || 21);
}

function generateJoinCode(companyName: string): string {
  const prefix = companyName.replace(/[^A-Za-z]/g, '').slice(0, 4).toUpperCase() || 'COMP';
  const num = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${num}`;
}

export interface User {
  id: string;
  email: string;
  name: string;
  company: string | null;
  company_id: string | null;
  department: string | null;
  created_at: string;
  role: import('./rbac').Role;
  access_type: import('./rbac').AccessType | null;
  vendor_id?: string | null;
  onboarding_completed?: number;
}

export interface Session {
  id: string;
  user_id: string;
  expires_at: string;
}

const SESSION_DURATION = 30 * 24 * 60 * 60 * 1000; // 30 days

// Password hashing using PBKDF2 via Web Crypto API (Cloudflare Workers compatible)
// Argon2/bcrypt are unavailable in Workers runtime; PBKDF2-SHA256 at 100k iterations
// is the maximum supported by Cloudflare Workers Web Crypto API.
const PBKDF2_ITERATIONS = 100_000;

export async function hashPassword(password: string): Promise<string> {
  const encoder = new TextEncoder();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const hash = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' }, keyMaterial, 256);
  const saltHex = Array.from(salt).map(b => b.toString(16).padStart(2, '0')).join('');
  const hashHex = Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
  return `pbkdf2:100000:${saltHex}:${hashHex}`;
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  // Support both legacy (salt:hash) and new (pbkdf2:iterations:salt:hash) formats
  let salt: BufferSource, iterations: number, storedHash: string;
  if (stored.startsWith('pbkdf2:')) {
    const parts = stored.split(':');
    iterations = parseInt(parts[1]);
    salt = new Uint8Array(parts[2].match(/.{2}/g)!.map(b => parseInt(b, 16)));
    storedHash = parts[3];
  } else {
    // Legacy format: salt:hash with 100k iterations
    const [saltHex, hashHex] = stored.split(':');
    salt = new Uint8Array(saltHex.match(/.{2}/g)!.map(b => parseInt(b, 16)));
    iterations = 100_000;
    storedHash = hashHex;
  }
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const hash = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, keyMaterial, 256);
  const computedHash = Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
  return timingSafeEqual(computedHash, storedHash);
}

/** Constant-time string comparison to prevent timing attacks */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

export async function createUser(db: D1Database, email: string, password: string, name: string, company?: string): Promise<User> {
  const id = generateId();
  const companyId = generateId();
  const companyName = company || `${name}'s Workspace`;
  const password_hash = await hashPassword(password);
  const joinCode = generateJoinCode(companyName);
  await db.batch([
    db.prepare('INSERT INTO companies (id, name, owner_id, join_code, use_dynamic_workflow) VALUES (?, ?, ?, ?, 1)').bind(companyId, companyName, id, joinCode),
    db.prepare('INSERT INTO users (id, email, password_hash, name, company, company_id, role, onboarding_completed) VALUES (?, ?, ?, ?, ?, ?, ?, 0)').bind(id, email.toLowerCase(), password_hash, name, company || null, companyId, 'owner'),
    db.prepare('INSERT INTO user_settings (user_id) VALUES (?)').bind(id),
  ]);
  return { id, email: email.toLowerCase(), name, company: company || null, company_id: companyId, department: null, created_at: new Date().toISOString(), role: 'owner', access_type: null };
}

/** Create user from invitation (joins existing company, does NOT create a new one) */
export async function createInvitedUser(db: D1Database, email: string, password: string, name: string, companyId: string, role: string, department?: string, accessType?: string): Promise<User> {
  const id = generateId();
  const password_hash = await hashPassword(password);
  const companyRow = await db.prepare('SELECT name FROM companies WHERE id = ?').bind(companyId).first<any>();
  await db.batch([
    db.prepare('INSERT INTO users (id, email, password_hash, name, company, company_id, role, department, access_type) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(id, email.toLowerCase(), password_hash, name, companyRow?.name || null, companyId, role, department || null, accessType || null),
    db.prepare('INSERT INTO user_settings (user_id) VALUES (?)').bind(id),
  ]);
  return { id, email: email.toLowerCase(), name, company: companyRow?.name || null, company_id: companyId, department: department || null, created_at: new Date().toISOString(), role: role as any, access_type: (accessType as any) || null };
}

export async function authenticateUser(db: D1Database, email: string, password: string): Promise<User | null> {
  const row = await db.prepare('SELECT id, email, password_hash, name, company, company_id, department, created_at, role, access_type FROM users WHERE email = ?').bind(email.toLowerCase()).first<any>();
  if (!row) return null;
  const valid = await verifyPassword(password, row.password_hash);
  if (!valid) return null;
  return { id: row.id, email: row.email, name: row.name, company: row.company, company_id: row.company_id || null, department: row.department || null, created_at: row.created_at, role: row.role || 'viewer', access_type: row.access_type || null };
}

export async function createSession(db: D1Database, userId: string, request?: Request): Promise<Session> {
  const id = generateId(32);
  const expires_at = new Date(Date.now() + SESSION_DURATION).toISOString();
  const ip = request?.headers.get('cf-connecting-ip') || request?.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || null;
  const ua = request?.headers.get('user-agent')?.slice(0, 256) || null;
  try {
    await db.prepare('INSERT INTO sessions (id, user_id, expires_at, ip_address, user_agent) VALUES (?, ?, ?, ?, ?)').bind(id, userId, expires_at, ip, ua).run();
  } catch {
    // Fallback if migration 016 not yet applied
    await db.prepare('INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)').bind(id, userId, expires_at).run();
  }
  // Track last login time
  await db.prepare("UPDATE users SET last_login_at = datetime('now') WHERE id = ?").bind(userId).run();
  return { id, user_id: userId, expires_at };
}

export async function validateSession(db: D1Database, sessionId: string): Promise<{ user: User; session: Session } | null> {
  const row = await db.prepare(`
    SELECT s.id as sid, s.user_id, s.expires_at, u.id as uid, u.email, u.name, u.company, u.company_id, u.department, u.created_at, u.role, u.vendor_id, u.access_type, u.onboarding_completed
    FROM sessions s JOIN users u ON s.user_id = u.id WHERE s.id = ?
  `).bind(sessionId).first<any>();
  if (!row) return null;
  if (new Date(row.expires_at) < new Date()) {
    await db.prepare('DELETE FROM sessions WHERE id = ?').bind(sessionId).run();
    return null;
  }
  return {
    user: { id: row.uid, email: row.email, name: row.name, company: row.company, company_id: row.company_id || null, department: row.department || null, created_at: row.created_at, role: row.role || 'viewer', access_type: row.access_type || null, vendor_id: row.vendor_id || null, onboarding_completed: row.onboarding_completed ?? 1 },
    session: { id: row.sid, user_id: row.user_id, expires_at: row.expires_at }
  };
}

export async function deleteSession(db: D1Database, sessionId: string): Promise<void> {
  await db.prepare('DELETE FROM sessions WHERE id = ?').bind(sessionId).run();
}

export async function createPasswordReset(db: D1Database, email: string): Promise<string | null> {
  const user = await db.prepare('SELECT id FROM users WHERE email = ?').bind(email.toLowerCase()).first<any>();
  if (!user) return null;
  const id = generateId(32);
  const expires_at = new Date(Date.now() + 60 * 60 * 1000).toISOString(); // 1 hour
  await db.prepare('INSERT INTO password_resets (id, user_id, expires_at) VALUES (?, ?, ?)').bind(id, user.id, expires_at).run();
  return id;
}

export async function resetPassword(db: D1Database, token: string, newPassword: string): Promise<boolean> {
  const row = await db.prepare('SELECT id, user_id, expires_at, used FROM password_resets WHERE id = ?').bind(token).first<any>();
  if (!row || row.used || new Date(row.expires_at) < new Date()) return false;
  const password_hash = await hashPassword(newPassword);
  await db.batch([
    db.prepare('UPDATE users SET password_hash = ?, updated_at = datetime(\'now\') WHERE id = ?').bind(password_hash, row.user_id),
    db.prepare('UPDATE password_resets SET used = 1 WHERE id = ?').bind(token),
    db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(row.user_id),
  ]);
  return true;
}

const COOKIE_NAME = '__Host-session';

export function getSessionCookie(sessionId: string): string {
  return `${COOKIE_NAME}=${sessionId}; Path=/; HttpOnly; SameSite=Strict; Secure; Max-Age=${30 * 24 * 60 * 60}`;
}

export function clearSessionCookie(): string {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Strict; Secure; Max-Age=0`;
}

/** Clear both new and legacy cookie names */
export function clearAllSessionCookies(): string[] {
  return [
    `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Strict; Secure; Max-Age=0`,
    'session=; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=0',
  ];
}

export function getSessionIdFromCookie(cookie: string | null): string | null {
  if (!cookie) return null;
  const match = cookie.match(/__Host-session=([^;]+)/);
  if (match) return match[1];
  // Fallback: support legacy cookie name during migration
  const legacy = cookie.match(/session=([^;]+)/);
  return legacy ? legacy[1] : null;
}

/** Invalidate all sessions for a user (call after password change) */
export async function invalidateAllSessions(db: D1Database, userId: string, exceptSessionId?: string): Promise<void> {
  if (exceptSessionId) {
    await db.prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?').bind(userId, exceptSessionId).run();
  } else {
    await db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(userId).run();
  }
}

/** List all active sessions for a user */
export async function listSessions(db: D1Database, userId: string): Promise<Array<{ id: string; ip_address: string | null; user_agent: string | null; created_at: string; expires_at: string }>> {
  try {
    const { results } = await db.prepare(
      "SELECT id, ip_address, user_agent, created_at, expires_at FROM sessions WHERE user_id = ? AND expires_at > datetime('now') ORDER BY created_at DESC"
    ).bind(userId).all<any>();
    return results || [];
  } catch {
    // Fallback if migration 016 not yet applied
    const { results } = await db.prepare(
      "SELECT id, created_at, expires_at FROM sessions WHERE user_id = ? AND expires_at > datetime('now') ORDER BY created_at DESC"
    ).bind(userId).all<any>();
    return (results || []).map((r: any) => ({ ...r, ip_address: null, user_agent: null }));
  }
}

/** Force logout a specific session by ID (ownership must be verified by caller) */
export async function forceLogoutSession(db: D1Database, sessionId: string, userId: string): Promise<boolean> {
  const { meta } = await db.prepare('DELETE FROM sessions WHERE id = ? AND user_id = ?').bind(sessionId, userId).run();
  return (meta?.changes || 0) > 0;
}
