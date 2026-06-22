// FTG Security Middleware — Auth hardening, lockout, session timeout, headers

const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_DURATION_MIN = 15;
const SESSION_TIMEOUT_MIN = 60;
const PASSWORD_MIN_LENGTH = 10;

// --- Password Policy ---
export interface PasswordValidation { valid: boolean; errors: string[] }

export function validatePassword(password: string): PasswordValidation {
  const errors: string[] = [];
  if (password.length < PASSWORD_MIN_LENGTH) errors.push(`Minimum ${PASSWORD_MIN_LENGTH} characters`);
  if (!/[A-Z]/.test(password)) errors.push('At least one uppercase letter');
  if (!/[a-z]/.test(password)) errors.push('At least one lowercase letter');
  if (!/[0-9]/.test(password)) errors.push('At least one number');
  if (!/[^A-Za-z0-9]/.test(password)) errors.push('At least one special character');
  return { valid: errors.length === 0, errors };
}

// --- Account Lockout ---
export async function checkAccountLocked(db: D1Database, email: string): Promise<boolean> {
  const row = await db.prepare(
    `SELECT COUNT(*) as c FROM login_attempts WHERE email = ? AND success = 0 AND attempted_at > datetime('now', ?)`,
  ).bind(email, `-${LOCKOUT_DURATION_MIN} minutes`).first<{c:number}>();
  return (row?.c || 0) >= MAX_LOGIN_ATTEMPTS;
}

export async function recordLoginAttempt(db: D1Database, email: string, success: boolean, ip: string): Promise<void> {
  const id = crypto.randomUUID();
  await db.prepare(
    `INSERT INTO login_attempts (id, email, success, ip_address, attempted_at) VALUES (?, ?, ?, ?, datetime('now'))`,
  ).bind(id, email, success ? 1 : 0, ip).run();
  // Clear old attempts on success
  if (success) {
    await db.prepare(`DELETE FROM login_attempts WHERE email = ? AND success = 0`).bind(email).run();
  }
}

export function getRemainingAttempts(failedCount: number): number {
  return Math.max(0, MAX_LOGIN_ATTEMPTS - failedCount);
}

// --- Session Timeout ---
export function isSessionExpired(expiresAt: string): boolean {
  return new Date(expiresAt) < new Date();
}

export function getSessionExpiry(): string {
  const d = new Date();
  d.setMinutes(d.getMinutes() + SESSION_TIMEOUT_MIN);
  return d.toISOString();
}

// --- Security Headers ---
export function applySecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('X-XSS-Protection', '1; mode=block');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  headers.set('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

// --- CSRF Protection ---
export function generateCsrfToken(): string {
  return crypto.randomUUID();
}

export function validateCsrfToken(request: Request, sessionToken: string): boolean {
  const formToken = request.headers.get('x-csrf-token');
  if (!formToken) return false;
  return formToken === sessionToken;
}

// --- Secure Cookie Options ---
export const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'Strict' as const,
  path: '/',
  maxAge: SESSION_TIMEOUT_MIN * 60,
};

export function setSecureCookie(name: string, value: string): string {
  return `${name}=${value}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${SESSION_TIMEOUT_MIN * 60}`;
}

export function clearCookie(name: string): string {
  return `${name}=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0`;
}
