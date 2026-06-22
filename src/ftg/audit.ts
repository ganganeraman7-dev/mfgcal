// FTG Audit Logging — Comprehensive action tracking

export type FtgAuditAction =
  | 'auth.login' | 'auth.logout' | 'auth.login_failed' | 'auth.password_reset'
  | 'project.created' | 'project.updated' | 'project.deleted' | 'project.archived'
  | 'ftg.created' | 'ftg.updated' | 'ftg.deleted' | 'ftg.status_changed'
  | 'activity.created' | 'activity.updated' | 'activity.completed'
  | 'vendor.created' | 'vendor.updated' | 'vendor.deleted'
  | 'file.uploaded' | 'file.downloaded' | 'file.deleted'
  | 'user.invited' | 'user.role_changed' | 'user.removed';

export interface FtgAuditEntry {
  userId: string;
  action: FtgAuditAction;
  resource: string;
  resourceId?: string;
  details?: Record<string, unknown>;
  ipAddress: string;
}

export async function ftgAuditLog(db: D1Database, entry: FtgAuditEntry): Promise<void> {
  const id = crypto.randomUUID();
  await db.prepare(
    `INSERT INTO ftg_audit_logs (id, user_id, action, resource, resource_id, details, ip_address, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))`
  ).bind(
    id,
    entry.userId,
    entry.action,
    entry.resource,
    entry.resourceId || null,
    entry.details ? JSON.stringify(entry.details) : null,
    entry.ipAddress,
  ).run();
}

export function getClientIp(request: Request): string {
  return request.headers.get('cf-connecting-ip')
    || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || 'unknown';
}
