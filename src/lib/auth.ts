function generateId(length?: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length || 21));
  return Array.from(bytes).map(b => b.toString(36)).join('').slice(0, length || 21);
}

export interface User {
  id: string;
  email: string;
  name: string;
  company: string | null;
  created_at: string;
}

export interface Session {
  id: string;
  user_id: string;
  expires_at: string;
}

const SESSION_DURATION = 30 * 24 * 60 * 60 * 1000; // 30 days

// Password hashing using Web Crypto API (Cloudflare Workers compatible)
export async function hashPassword(password: string): Promise<string> {
  const encoder = new TextEncoder();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const hash = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, keyMaterial, 256);
  const saltHex = Array.from(salt).map(b => b.toString(16).padStart(2, '0')).join('');
  const hashHex = Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
  return `${saltHex}:${hashHex}`;
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [saltHex, hashHex] = stored.split(':');
  const salt = new Uint8Array(saltHex.match(/.{2}/g)!.map(b => parseInt(b, 16)));
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const hash = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, keyMaterial, 256);
  const computedHex = Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
  return computedHex === hashHex;
}

export async function createUser(db: D1Database, email: string, password: string, name: string, company?: string): Promise<User> {
  const id = generateId();
  const password_hash = await hashPassword(password);
  await db.prepare('INSERT INTO users (id, email, password_hash, name, company) VALUES (?, ?, ?, ?, ?)').bind(id, email.toLowerCase(), password_hash, name, company || null).run();
  await db.prepare('INSERT INTO user_settings (user_id) VALUES (?)').bind(id).run();
  return { id, email: email.toLowerCase(), name, company: company || null, created_at: new Date().toISOString() };
}

export async function authenticateUser(db: D1Database, email: string, password: string): Promise<User | null> {
  const row = await db.prepare('SELECT id, email, password_hash, name, company, created_at FROM users WHERE email = ?').bind(email.toLowerCase()).first<any>();
  if (!row) return null;
  const valid = await verifyPassword(password, row.password_hash);
  if (!valid) return null;
  return { id: row.id, email: row.email, name: row.name, company: row.company, created_at: row.created_at };
}

export async function createSession(db: D1Database, userId: string): Promise<Session> {
  const id = generateId(32);
  const expires_at = new Date(Date.now() + SESSION_DURATION).toISOString();
  await db.prepare('INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)').bind(id, userId, expires_at).run();
  return { id, user_id: userId, expires_at };
}

export async function validateSession(db: D1Database, sessionId: string): Promise<{ user: User; session: Session } | null> {
  const row = await db.prepare(`
    SELECT s.id as sid, s.user_id, s.expires_at, u.id as uid, u.email, u.name, u.company, u.created_at
    FROM sessions s JOIN users u ON s.user_id = u.id WHERE s.id = ?
  `).bind(sessionId).first<any>();
  if (!row) return null;
  if (new Date(row.expires_at) < new Date()) {
    await db.prepare('DELETE FROM sessions WHERE id = ?').bind(sessionId).run();
    return null;
  }
  return {
    user: { id: row.uid, email: row.email, name: row.name, company: row.company, created_at: row.created_at },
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

export function getSessionCookie(sessionId: string): string {
  return `session=${sessionId}; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=${30 * 24 * 60 * 60}`;
}

export function clearSessionCookie(): string {
  return 'session=; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=0';
}

export function getSessionIdFromCookie(cookie: string | null): string | null {
  if (!cookie) return null;
  const match = cookie.match(/session=([^;]+)/);
  return match ? match[1] : null;
}
