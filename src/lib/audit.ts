// Enterprise Audit Logging Helper

export type AuditAction =
  | 'rfq.created' | 'rfq.updated' | 'rfq.deleted' | 'rfq.status_changed'
  | 'costing.approved' | 'management.approved'
  | 'file.uploaded' | 'file.downloaded'
  | 'customer.created' | 'customer.updated' | 'customer.deleted'
  | 'export.generated'
  | 'auth.login' | 'auth.logout'
  | 'timeplan_import.uploaded' | 'timeplan_import.mapping_submitted'
  | 'timeplan_import.confirmed' | 'timeplan_import.completed'
  | 'timeplan_import.failed' | 'timeplan_import.cancelled'
  | 'timeplan_import.rolled_back'
  | 'timeplan_import.profile_created' | 'timeplan_import.profile_updated'
  | 'timeplan_import.profile_deleted'
  | 'timeplan_import.transformation_completed'
  | 'timeplan_import.validation_completed'
  | 'timeplan_import.validation_failed'
  | 'timeplan_import.preview_generated'
  | 'timeplan_import.ready_for_execution'
  | 'timeplan_import.execution_started'
  | 'timeplan_import.execution_completed'
  | 'timeplan_import.execution_failed'
  | 'timeplan_import.execution_rolled_back'
  | 'timeplan_import.reconciliation_started'
  | 'timeplan_import.reconciliation_generated'
  | 'timeplan_import.reconciliation_confirmed'
  | 'timeplan_import.reconciliation_applied'
  | 'timeplan_import.reconciliation_failed';

export interface AuditEntry {
  userId: string;
  userEmail: string;
  action: AuditAction;
  entityType: string;
  entityId?: string;
  oldValue?: unknown;
  newValue?: unknown;
  ipAddress?: string;
}

function generateId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(21));
  return Array.from(bytes).map(b => b.toString(36)).join('').slice(0, 21);
}

export async function logAudit(db: D1Database, entry: AuditEntry): Promise<void> {
  await db.prepare(
    `INSERT INTO audit_logs (id, user_id, user_email, action, entity_type, entity_id, old_value, new_value, ip_address) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    generateId(),
    entry.userId,
    entry.userEmail,
    entry.action,
    entry.entityType,
    entry.entityId || null,
    entry.oldValue ? JSON.stringify(entry.oldValue) : null,
    entry.newValue ? JSON.stringify(entry.newValue) : null,
    entry.ipAddress || null,
  ).run();
}

/** Extract client IP from request headers (CF, X-Forwarded-For, or direct) */
export function getClientIp(request: Request): string {
  return request.headers.get('cf-connecting-ip')
    || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || 'unknown';
}
