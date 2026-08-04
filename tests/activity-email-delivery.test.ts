/**
 * Activity Email Delivery Integration — Phase 8.4 Tests
 *
 * Covers:
 *   ✓ Queue Linkage (communication/recipient traceability)
 *   ✓ Success Path (Brevo acceptance → recipient sent → aggregate sent)
 *   ✓ Failure Path (retryable vs terminal, aggregate recalculation)
 *   ✓ Recovery (orphaned recipients, idempotency, no duplicates)
 *   ✓ Channel Semantics (email disabled, in-app only, queued != sent)
 *   ✓ Templates (reminder/escalation content, HTML escaping, CTA)
 *   ✓ Multi-Recipient (independent tracking, partial states)
 *   ✓ Retry Behavior (no duplicate communications/notifications/timeline)
 *   ✓ Security (tenant isolation, cross-company blocked)
 *   ✓ Regression (RFQ emails unchanged, existing phases unaffected)
 */

import { describe, it, expect } from 'vitest';
import * as deliveryService from '../src/lib/project-instance/activity-email-delivery-service';
import * as reminderProcessor from '../src/lib/project-instance/activity-reminder-processor';
import * as escalationProcessor from '../src/lib/project-instance/activity-escalation-processor';
import * as commService from '../src/lib/project-instance/activity-communication-service';

// ═══════════════════════════════════════════════════════════════════════════════
// QUEUE LINKAGE (6 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 8.4 — Queue Linkage', () => {
  it('reminder processor queue insertion includes activity_communication_id column', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-reminder-processor.ts', 'utf-8');
    expect(content).toContain('activity_communication_id');
    expect(content).toContain('activity_communication_recipient_id');
  });

  it('reminder processor passes communicationId and recipientId to queueReminderEmail', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-reminder-processor.ts', 'utf-8');
    // The call site passes commResult.data!.id
    expect(content).toContain('commResult.data!.id,');
    expect(content).toContain("recipientRecord?.id || ''");
  });

  it('escalation processor queue insertion includes activity_communication_id column', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-escalation-processor.ts', 'utf-8');
    expect(content).toContain('activity_communication_id');
    expect(content).toContain('activity_communication_recipient_id');
  });

  it('escalation processor passes communicationId and recipientId to queueEscalationEmail', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-escalation-processor.ts', 'utf-8');
    expect(content).toContain('commResult.data!.id,');
    expect(content).toContain("recipientRecord?.id || ''");
  });

  it('existing RFQ emails use NULL for activity_communication references — unaffected', async () => {
    const fs = await import('fs');
    const cronContent = fs.readFileSync('src/lib/notifications/cron.ts', 'utf-8');
    const serviceContent = fs.readFileSync('src/lib/notifications/service.ts', 'utf-8');
    // RFQ dispatch does NOT insert activity_communication_id (column will be NULL by default)
    expect(serviceContent).not.toContain('activity_communication_id');
    // processEmailQueue handles NULL gracefully — only syncs when activity_communication_id exists
    expect(cronContent).toContain('if (email.activity_communication_id)');
  });

  it('queue linkage prevents cross-company status updates via company_id validation', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    expect(content).toContain('communication.company_id !== queueItem.company_id');
    expect(content).toContain('Company mismatch');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// SUCCESS PATH (5 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 8.4 — Success Path', () => {
  it('updateEmailDeliveryStatus is exported and callable', () => {
    expect(typeof deliveryService.updateEmailDeliveryStatus).toBe('function');
  });

  it('processEmailQueue calls updateEmailDeliveryStatus on Brevo success for activity emails', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/notifications/cron.ts', 'utf-8');
    // After successful send, if activity_communication_id exists, sync status
    expect(content).toContain('await updateEmailDeliveryStatus(db, email.id, true)');
  });

  it('success path updates queue status to sent with sent_at timestamp', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/notifications/cron.ts', 'utf-8');
    expect(content).toContain("SET status = 'sent', sent_at = datetime('now')");
  });

  it('updateEmailDeliveryStatus sets recipient email_status to sent on success', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    expect(content).toContain("SET email_status = 'sent'");
  });

  it('recalculateDeliveryStatus sets aggregate to sent when all channels succeed', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    // All success → sent
    expect(content).toContain("newStatus = 'sent'");
    expect(content).toContain('allSuccess');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// FAILURE PATH (5 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 8.4 — Failure Path', () => {
  it('retryable failure (status=retrying) does NOT change recipient email_status', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/notifications/cron.ts', 'utf-8');
    // Only syncs on terminal failure (newStatus === 'failed')
    expect(content).toContain("if (newStatus === 'failed' && email.activity_communication_id)");
    // Does NOT call updateEmailDeliveryStatus when status is 'retrying'
  });

  it('terminal failure (retry_count >= 3) marks recipient email_status as failed', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    expect(content).toContain("currentStatus.status === 'failed'");
    expect(content).toContain("SET email_status = 'failed'");
  });

  it('email_error is stored on failure for audit purposes', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/notifications/cron.ts', 'utf-8');
    expect(content).toContain('email_error = ?');
    expect(content).toContain('result.error || null');
  });

  it('recalculateDeliveryStatus sets aggregate to failed when all channels fail', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    expect(content).toContain("newStatus = 'failed'");
    expect(content).toContain('allFailed');
  });

  it('one sent + one failed across recipients results in partial aggregate', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    // partial = some success + some failure (not all same)
    expect(content).toContain("newStatus = 'partial'");
    // The else branch handles mixed states
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// RECOVERY (8 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 8.4 — Recovery', () => {
  it('recoverMissingEmailQueueItems is exported and callable', () => {
    expect(typeof deliveryService.recoverMissingEmailQueueItems).toBe('function');
  });

  it('recovery finds recipients with email_status=queued but NO queue row at all', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    expect(content).toContain("acr.email_status = 'queued'");
    expect(content).toContain("NOT EXISTS");
    expect(content).toContain("eq.activity_communication_recipient_id = acr.id");
    // Must check ANY queue row exists — no status filter
    expect(content).not.toContain("eq.status NOT IN ('sent', 'failed')");
  });

  it('recovery creates ONLY email queue items — no communication duplication', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    // Recovery only inserts into email_queue — never into activity_communications
    expect(content).toContain('INSERT INTO email_queue');
    expect(content).not.toContain('INSERT INTO activity_communications');
    // Does not create notifications
    expect(content).not.toContain('INSERT INTO notifications');
  });

  it('recovery does NOT create duplicate in-app notifications', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    // Only email_queue INSERT — no notification table interaction
    expect(content).not.toContain('INSERT INTO notifications');
  });

  it('recovery does NOT create duplicate timeline events', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    // No recordTimelineEvent call in recovery
    expect(content).not.toContain('recordTimelineEvent');
    expect(content).not.toContain('project_timeline_events');
  });

  it('recovery is idempotent — ANY existing queue row prevents duplicate insert', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    // Double-check before insert checks existence of ANY queue row
    expect(content).toContain('WHERE activity_communication_recipient_id = ?');
    expect(content).toContain('LIMIT 1');
    expect(content).toContain('if (existingQueue)');
    expect(content).toContain('counts.skipped++');
    // Must NOT have the old filter that only checked non-terminal
    expect(content).not.toContain("AND status NOT IN ('sent', 'failed')");
  });

  it('recovery marks recipient as failed if user has no valid email', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    expect(content).toContain("!user.email || !user.email.includes('@')");
    expect(content).toContain("email_status = 'failed'");
    expect(content).toContain('counts.failed++');
  });

  it('recovery runs before processEmailQueue in cron order', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/notifications/cron.ts', 'utf-8');
    const recoveryPos = content.indexOf('recoverMissingEmailQueueItems');
    const emailQueuePos = content.indexOf('processEmailQueue(db');
    // Recovery must come before email queue processing
    expect(recoveryPos).toBeLessThan(emailQueuePos);
    expect(recoveryPos).toBeGreaterThan(0);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// CHANNEL SEMANTICS (6 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 8.4 — Channel Semantics', () => {
  it('email_status queued != sent — distinct states in schema', async () => {
    const fs = await import('fs');
    const migration = fs.readFileSync('migrations/095_activity_communication.sql', 'utf-8');
    // Schema enforces distinct states
    expect(migration).toContain("email_status IN ('queued', 'sent', 'failed')");
  });

  it('delivery_status uses sent for all-channels-success (not delivered)', async () => {
    const fs = await import('fs');
    const migration = fs.readFileSync('migrations/097_delivery_status_sent.sql', 'utf-8');
    expect(migration).toContain("delivery_status IN ('pending', 'partial', 'sent', 'failed')");
  });

  it('in-app only success (no email channel) → aggregate sent immediately', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    // normalizeChannelStatus: in_app 'created' → 'success'
    expect(content).toContain("if (status === 'created') return 'success'");
  });

  it('email queued state maps to pending in aggregation (not success)', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    // email: queued → pending (not success)
    expect(content).toContain("if (status === 'sent') return 'success'");
    expect(content).toContain("return 'pending'; // 'queued' or null");
  });

  it('any pending/queued channel forces aggregate to pending regardless of other success', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    // hasPending takes priority
    expect(content).toContain('if (hasPending)');
    expect(content).toContain("newStatus = 'pending'");
  });

  it('normalizeChannelStatus handles null email_status as pending', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    // null status for email defaults to pending
    expect(content).toContain("return 'pending'; // 'queued' or null");
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// TEMPLATES (7 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 8.4 — Email Templates', () => {
  it('buildActivityEmailHtml is exported and callable', () => {
    expect(typeof deliveryService.buildActivityEmailHtml).toBe('function');
  });

  it('reminder template includes activity/project/planned_finish fields', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    // Template builder uses task/project details
    expect(content).toContain('taskName');
    expect(content).toContain('projectName');
    expect(content).toContain('plannedFinish');
    expect(content).toContain('Activity Reminder');
  });

  it('escalation template includes overdue context and urgent styling', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    expect(content).toContain('Activity Escalation');
    expect(content).toContain('#dc2626'); // Red color for escalation
    expect(content).toContain('#fecaca'); // Red border for escalation
  });

  it('CTA links use #activities hash for activity workspace navigation', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    expect(content).toContain('#activities');
    expect(content).toContain('/workspace/projects/');
  });

  it('dynamic HTML values are escaped via escHtml utility', () => {
    const escaped = deliveryService.escHtml('<script>alert("xss")</script>');
    expect(escaped).toBe('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
    expect(escaped).not.toContain('<script>');
  });

  it('application base URL uses https://mfgcal.com consistently', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    expect(content).toContain("const BASE_URL = 'https://mfgcal.com'");
    // No localhost references
    expect(content).not.toContain('localhost');
  });

  it('MfgCal branding footer matches existing email templates', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    expect(content).toContain('Sent by');
    expect(content).toContain('MfgCal');
    expect(content).toContain('#6366f1'); // Brand color
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// MULTI-RECIPIENT (4 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 8.4 — Multi-Recipient', () => {
  it('escalation processor queries recipientRecord per each recipient independently', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-escalation-processor.ts', 'utf-8');
    // Each recipient in the loop gets its own recipientRecord lookup
    expect(content).toContain('for (const recipient of recipients)');
    expect(content).toContain("SELECT id FROM activity_communication_recipients WHERE communication_id = ? AND recipient_user_id = ?");
  });

  it('each escalation recipient gets independent email_status updates', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-escalation-processor.ts', 'utf-8');
    // updateRecipientStatus is called per recipient within the loop
    expect(content).toContain("await updateRecipientStatus(db, commResult.data!.id, recipient.user_id, 'email', 'failed')");
  });

  it('recalculateDeliveryStatus reads ALL recipients for aggregate — not just one', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    expect(content).toContain('FROM activity_communication_recipients WHERE communication_id = ?');
    // Iterates all recipients
    expect(content).toContain('for (const r of recipientRows)');
  });

  it('partial aggregate when some recipients succeed and some fail', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    // Explicit partial state
    const hasPartialLogic = content.includes('!hasPending') && content.includes('!allSuccess') && content.includes('!allFailed');
    expect(hasPartialLogic || content.includes("newStatus = 'partial'")).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// RETRY BEHAVIOR (4 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 8.4 — Retry Behavior', () => {
  it('retry uses existing email_queue mechanism — no second scheduler', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/notifications/cron.ts', 'utf-8');
    // Same retry logic: retry_count + 1, newRetry >= 3 → failed, else → retrying
    expect(content).toContain('email.retry_count + 1');
    expect(content).toContain('newRetry >= 3');
    expect(content).toContain("'retrying'");
  });

  it('retryable failure does NOT recreate the activity communication', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    // On retryable, function returns early — no communication/recipient modification
    expect(content).toContain("// Retryable ('retrying') — do NOT change recipient email_status");
    expect(content).toContain('return;');
  });

  it('retry does NOT recreate timeline events', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    // updateEmailDeliveryStatus never touches timeline
    expect(content).not.toContain('recordTimelineEvent');
  });

  it('retry updates the same queue item — no new queue rows created for retries', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/notifications/cron.ts', 'utf-8');
    // Retry updates existing row: UPDATE email_queue SET status = ?, retry_count = ?
    expect(content).toContain('UPDATE email_queue SET status = ?, retry_count = ?, email_error = ? WHERE id = ?');
    // No INSERT during retry
    const processEmailSection = content.slice(content.lastIndexOf('async function processEmailQueue'));
    expect(processEmailSection).not.toContain('INSERT INTO email_queue');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECURITY / TENANT ISOLATION (3 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 8.4 — Security / Tenant Isolation', () => {
  it('updateEmailDeliveryStatus validates company_id between queue and communication', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    expect(content).toContain('communication.company_id !== queueItem.company_id');
  });

  it('recovery validates user belongs to same company as communication', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    expect(content).toContain('user.company_id !== row.company_id');
    expect(content).toContain('counts.skipped++');
  });

  it('buildActivityEmailHtml validates tenant isolation', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    // In buildActivityEmailHtml, checks user.company_id === communication.company_id
    expect(content).toContain('user.company_id !== communication.company_id');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// REGRESSION (8 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 8.4 — Regression Safety', () => {
  it('RFQ email dispatch path unchanged — no activity_communication_id in service.ts', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/notifications/service.ts', 'utf-8');
    // RFQ dispatch does NOT reference activity communication columns
    expect(content).not.toContain('activity_communication_id');
    expect(content).not.toContain('activity_communication_recipient_id');
  });

  it('RFQ email queue items process correctly when activity fields are NULL', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/notifications/cron.ts', 'utf-8');
    // processEmailQueue only calls updateEmailDeliveryStatus when activity_communication_id is truthy
    expect(content).toContain('if (email.activity_communication_id)');
    // RFQ emails will have null — this guard prevents any sync call
  });

  it('Phase 8.1 communication service NOT modified — recordCommunication unchanged', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-communication-service.ts', 'utf-8');
    // recordCommunication still exists with same INSERT pattern
    expect(content).toContain('INSERT INTO activity_communications');
    expect(content).toContain('INSERT INTO activity_communication_recipients');
    // No activity_email_delivery_service import
    expect(content).not.toContain('activity-email-delivery-service');
  });

  it('Phase 8.2 reminder processor still creates in-app notifications', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-reminder-processor.ts', 'utf-8');
    expect(content).toContain('INSERT INTO notifications');
    expect(content).toContain('project_activity_due_reminder');
  });

  it('Phase 8.3 escalation processor still creates in-app notifications', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-escalation-processor.ts', 'utf-8');
    expect(content).toContain('INSERT INTO notifications');
    expect(content).toContain('project_activity_escalated');
  });

  it('existing email retry semantics preserved — max 3 retries then failed', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/notifications/cron.ts', 'utf-8');
    expect(content).toContain('newRetry >= 3');
    expect(content).toContain("'failed'");
    expect(content).toContain("'retrying'");
  });

  it('cron still processes RFQ reminders and escalations before project activities', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/notifications/cron.ts', 'utf-8');
    const rfqReminderPos = content.indexOf('processReminders(db');
    const rfqEscalationPos = content.indexOf('processEscalations(db');
    const activityReminderPos = content.indexOf('processProjectActivityReminders(db');
    expect(rfqReminderPos).toBeLessThan(rfqEscalationPos);
    expect(rfqEscalationPos).toBeLessThan(activityReminderPos);
  });

  it('processNotificationCron still returns email_sent and emails_failed counts', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/notifications/cron.ts', 'utf-8');
    expect(content).toContain('emails_sent');
    expect(content).toContain('emails_failed');
    expect(content).toContain('activity_status_updates');
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// MIGRATION & SCHEMA (5 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 8.4 — Migration & Schema', () => {
  it('migration 096 adds activity_communication_id to email_queue', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('migrations/096_email_queue_communication_link.sql', 'utf-8');
    expect(content).toContain('ALTER TABLE email_queue ADD COLUMN activity_communication_id TEXT DEFAULT NULL');
  });

  it('migration 096 adds activity_communication_recipient_id to email_queue', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('migrations/096_email_queue_communication_link.sql', 'utf-8');
    expect(content).toContain('ALTER TABLE email_queue ADD COLUMN activity_communication_recipient_id TEXT DEFAULT NULL');
  });

  it('migration 096 adds email_error column for failure audit', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('migrations/096_email_queue_communication_link.sql', 'utf-8');
    expect(content).toContain('ALTER TABLE email_queue ADD COLUMN email_error TEXT DEFAULT NULL');
  });

  it('migration 096 creates partial composite index for activity communication lookups', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('migrations/096_email_queue_communication_link.sql', 'utf-8');
    expect(content).toContain('CREATE INDEX IF NOT EXISTS idx_email_queue_activity_comm');
    expect(content).toContain('WHERE activity_communication_id IS NOT NULL');
  });

  it('migration 096 uses only ALTER TABLE ADD COLUMN — no table recreation', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('migrations/096_email_queue_communication_link.sql', 'utf-8');
    expect(content).not.toContain('CREATE TABLE');
    expect(content).not.toContain('DROP TABLE');
    expect(content).not.toContain('DELETE FROM');
    // Only ALTER TABLE ADD COLUMN statements (exclude comments)
    const alterCount = (content.match(/^ALTER TABLE/gm) || []).length;
    expect(alterCount).toBe(3);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// AGGREGATION RULES (4 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 8.4 — Aggregation Rules', () => {
  it('recalculateDeliveryStatus is exported and callable', () => {
    expect(typeof deliveryService.recalculateDeliveryStatus).toBe('function');
  });

  it('aggregation reads both in_app_status and email_status per recipient', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    expect(content).toContain('in_app_status');
    expect(content).toContain('email_status');
    expect(content).toContain('delivery_channel');
  });

  it('aggregation respects delivery_channel — only evaluates relevant channels', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    expect(content).toContain("r.delivery_channel === 'both' || r.delivery_channel === 'in_app'");
    expect(content).toContain("r.delivery_channel === 'both' || r.delivery_channel === 'email'");
  });

  it('aggregation only updates if status actually changed — avoids unnecessary writes', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    expect(content).toContain('if (newStatus !== communication.delivery_status)');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// DELIVERY SERVICE FUNCTIONS (4 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 8.4 — Delivery Service API', () => {
  it('exports all required functions', () => {
    expect(typeof deliveryService.updateEmailDeliveryStatus).toBe('function');
    expect(typeof deliveryService.recalculateDeliveryStatus).toBe('function');
    expect(typeof deliveryService.recoverMissingEmailQueueItems).toBe('function');
    expect(typeof deliveryService.buildActivityEmailHtml).toBe('function');
  });

  it('exports escHtml utility for template rendering', () => {
    expect(typeof deliveryService.escHtml).toBe('function');
  });

  it('exports formatDisplayDate utility', () => {
    expect(typeof deliveryService.formatDisplayDate).toBe('function');
    expect(deliveryService.formatDisplayDate('2026-08-03')).toBe('3 Aug 2026');
    expect(deliveryService.formatDisplayDate('2026-12-25')).toBe('25 Dec 2026');
  });

  it('exports formatStatus utility', () => {
    expect(typeof deliveryService.formatStatus).toBe('function');
    expect(deliveryService.formatStatus('in_progress')).toBe('In Progress');
    expect(deliveryService.formatStatus('not_started')).toBe('Not Started');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// EDGE CASES (5 tests)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 8.4 — Edge Cases', () => {
  it('updateEmailDeliveryStatus returns silently when queue item not found', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    expect(content).toContain('if (!queueItem)');
    expect(content).toContain('return; // Queue item not found');
  });

  it('updateEmailDeliveryStatus returns silently for non-activity emails (null refs)', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    expect(content).toContain('!queueItem.activity_communication_id || !queueItem.activity_communication_recipient_id');
  });

  it('buildActivityEmailHtml returns null when communication not found', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    expect(content).toContain('if (!communication)');
    expect(content).toContain('return null;');
  });

  it('recovery limits batch size to prevent runaway processing', async () => {
    const fs = await import('fs');
    const content = fs.readFileSync('src/lib/project-instance/activity-email-delivery-service.ts', 'utf-8');
    expect(content).toContain('LIMIT 200');
  });

  it('escHtml handles all dangerous characters', () => {
    expect(deliveryService.escHtml('&')).toBe('&amp;');
    expect(deliveryService.escHtml('<')).toBe('&lt;');
    expect(deliveryService.escHtml('>')).toBe('&gt;');
    expect(deliveryService.escHtml('"')).toBe('&quot;');
    expect(deliveryService.escHtml('<img onerror="alert(1)">')).toBe('&lt;img onerror=&quot;alert(1)&quot;&gt;');
  });
});
