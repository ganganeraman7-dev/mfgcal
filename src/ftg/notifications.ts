// FTG Email Notifications

const BREVO_API = 'https://api.brevo.com/v3/smtp/email';
const FROM_EMAIL = 'notifications@mfgcal.com';
const FROM_NAME = 'MfgCal FTG';

export type FtgNotificationType =
  | 'activity_updated'
  | 'document_uploaded'
  | 'target_date_missed'
  | 'ftg_delayed'
  | 'ftg_completed'
  | 'project_readiness_changed';

interface NotifyOptions {
  db: D1Database;
  apiKey: string;
  to: string;
  userId: string;
  type: FtgNotificationType;
  subject: string;
  body: string;
  resourceId?: string;
}

export async function sendFtgNotification(opts: NotifyOptions): Promise<void> {
  const { db, apiKey, to, userId, type, subject, body, resourceId } = opts;

  // Send email
  const res = await fetch(BREVO_API, {
    method: 'POST',
    headers: { 'api-key': apiKey.trim(), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sender: { name: FROM_NAME, email: FROM_EMAIL },
      to: [{ email: to }],
      subject,
      htmlContent: emailTemplate(subject, body),
    }),
  });

  const sent = res.ok;

  // Log to history
  await db.prepare(
    `INSERT INTO ftg_notifications (id, user_id, type, recipient, subject, resource_id, sent, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))`
  ).bind(crypto.randomUUID(), userId, type, to, subject, resourceId || null, sent ? 1 : 0).run();
}

// Batch notify multiple recipients
export async function notifyMultiple(db: D1Database, apiKey: string, recipients: {email:string, userId:string}[], type: FtgNotificationType, subject: string, body: string, resourceId?: string): Promise<void> {
  await Promise.allSettled(
    recipients.map(r => sendFtgNotification({ db, apiKey, to: r.email, userId: r.userId, type, subject, body, resourceId }))
  );
}

// --- Trigger Helpers ---

export async function notifyActivityUpdated(db: D1Database, apiKey: string, ftgNumber: string, activityTitle: string, status: string, recipients: {email:string,userId:string}[]): Promise<void> {
  await notifyMultiple(db, apiKey, recipients, 'activity_updated',
    `Activity Updated: ${activityTitle}`,
    `<p>Activity <strong>${activityTitle}</strong> on FTG <strong>${ftgNumber}</strong> has been updated to <strong>${status.replace(/_/g,' ')}</strong>.</p>`
  );
}

export async function notifyDocumentUploaded(db: D1Database, apiKey: string, ftgNumber: string, fileName: string, uploaderName: string, recipients: {email:string,userId:string}[]): Promise<void> {
  await notifyMultiple(db, apiKey, recipients, 'document_uploaded',
    `New Document: ${fileName}`,
    `<p><strong>${uploaderName}</strong> uploaded <strong>${fileName}</strong> to FTG <strong>${ftgNumber}</strong>.</p>`
  );
}

export async function notifyTargetDateMissed(db: D1Database, apiKey: string, ftgNumber: string, ftgTitle: string, dueDate: string, recipients: {email:string,userId:string}[]): Promise<void> {
  await notifyMultiple(db, apiKey, recipients, 'target_date_missed',
    `⚠️ Target Date Missed: ${ftgNumber}`,
    `<p>FTG <strong>${ftgNumber} — ${ftgTitle}</strong> has missed its target date of <strong>${dueDate}</strong>. Please review and update status.</p>`
  );
}

export async function notifyFtgDelayed(db: D1Database, apiKey: string, ftgNumber: string, ftgTitle: string, vendorName: string, recipients: {email:string,userId:string}[]): Promise<void> {
  await notifyMultiple(db, apiKey, recipients, 'ftg_delayed',
    `🔴 FTG Delayed: ${ftgNumber}`,
    `<p>FTG <strong>${ftgNumber} — ${ftgTitle}</strong> (Vendor: ${vendorName}) has been marked as <strong>Delayed</strong>.</p>`
  );
}

export async function notifyFtgCompleted(db: D1Database, apiKey: string, ftgNumber: string, ftgTitle: string, recipients: {email:string,userId:string}[]): Promise<void> {
  await notifyMultiple(db, apiKey, recipients, 'ftg_completed',
    `✅ FTG Completed: ${ftgNumber}`,
    `<p>FTG <strong>${ftgNumber} — ${ftgTitle}</strong> has been marked as <strong>Completed</strong>.</p>`
  );
}

export async function notifyProjectReadiness(db: D1Database, apiKey: string, projectName: string, readiness: number, recipients: {email:string,userId:string}[]): Promise<void> {
  await notifyMultiple(db, apiKey, recipients, 'project_readiness_changed',
    `Project Readiness: ${projectName} — ${readiness}%`,
    `<p>Project <strong>${projectName}</strong> readiness has reached <strong>${readiness}%</strong>.</p>`
  );
}

// --- Get recipients for an FTG (project engineer + admin + vendor admin) ---
export async function getFtgRecipients(db: D1Database, ftgId: string): Promise<{email:string, userId:string}[]> {
  const rows = await db.prepare(`
    SELECT DISTINCT u.id as userId, u.email FROM users u
    WHERE u.company_id = (SELECT company_id FROM ftgs WHERE id = ?)
    AND u.ftg_role IN ('super_admin','admin','project_engineer')
    UNION
    SELECT u.id, u.email FROM users u
    WHERE u.vendor_id = (SELECT vendor_id FROM ftgs WHERE id = ?)
    AND u.ftg_role = 'vendor_admin'
  `).bind(ftgId, ftgId).all<{userId:string, email:string}>();
  return rows.results;
}

// --- Email template wrapper ---
function emailTemplate(title: string, body: string): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:600px;margin:0 auto;padding:20px;color:#333"><div style="border-bottom:3px solid #6366f1;padding-bottom:12px;margin-bottom:20px"><strong style="font-size:16px;color:#6366f1">MfgCal FTG</strong></div><h2 style="font-size:18px;margin:0 0 16px">${title}</h2>${body}<hr style="border:none;border-top:1px solid #eee;margin:24px 0"><p style="font-size:12px;color:#888">This is an automated notification from MfgCal FTG Development Portal.</p></body></html>`;
}
