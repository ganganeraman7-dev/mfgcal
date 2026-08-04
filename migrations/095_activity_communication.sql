-- Migration 095: Activity Communication Foundation
-- Phase 8.1: Project Execution — Activity Communication
-- Platform: Cloudflare D1 (SQLite)
--
-- Purpose:
--   Establish the communication infrastructure for project activities.
--   Supports automatic notifications (reminders, escalations) and manual
--   updates sent by users. Each communication event is tracked with per-recipient
--   delivery status across in-app and email channels.
--
-- Changes:
--   1. Add runtime notification config columns to project_tasks
--      (notify_assignee, reminder_before_due_days, escalation_after_due_days)
--   2. Create activity_communications table (communication events)
--   3. Create activity_communication_recipients table (per-recipient delivery)
--   4. Add indexes for efficient querying scoped by company_id
--
-- Backward Compatibility:
--   - All new columns on project_tasks are nullable with DEFAULT NULL
--   - Existing rows remain unchanged (NULL = feature disabled/unconfigured)
--   - New tables use CREATE TABLE IF NOT EXISTS
--   - No destructive changes to existing schema
--
-- Non-breaking: All new columns are nullable. Existing data and behavior preserved.

-- ─── 1. Runtime Notification Config on project_tasks ─────────────────────────

-- Snapshot from template at project start; NULL = disabled/unconfigured.
-- Controls whether the assigned user receives automatic communications.
ALTER TABLE project_tasks ADD COLUMN notify_assignee INTEGER DEFAULT NULL;

-- Number of days BEFORE planned_finish to send a reminder.
-- NULL = no reminder; 0 = remind on the due day itself.
ALTER TABLE project_tasks ADD COLUMN reminder_before_due_days INTEGER DEFAULT NULL;

-- Number of days AFTER planned_finish to trigger escalation.
-- NULL = no escalation; 0 = escalate on the first working day AFTER the due date.
-- INVARIANT: Escalation never fires on or before the due date.
ALTER TABLE project_tasks ADD COLUMN escalation_after_due_days INTEGER DEFAULT NULL;

-- Partial indexes for scheduler queries — only scan tasks with reminders/escalations enabled
CREATE INDEX IF NOT EXISTS idx_project_tasks_reminder
    ON project_tasks(project_id, reminder_before_due_days)
    WHERE reminder_before_due_days IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_project_tasks_escalation
    ON project_tasks(project_id, escalation_after_due_days)
    WHERE escalation_after_due_days IS NOT NULL;

-- ─── 2. activity_communications — Communication Events ───────────────────────

-- Stores every communication event, both automatic (system-generated reminders,
-- escalations) and manual (user-sent updates). The idempotency_key prevents
-- duplicate automatic events when the scheduler runs multiple times.
CREATE TABLE IF NOT EXISTS activity_communications (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    task_id TEXT NOT NULL REFERENCES project_tasks(id) ON DELETE CASCADE,
    communication_type TEXT NOT NULL CHECK(communication_type IN ('reminder', 'escalation', 'update')),
    communication_source TEXT NOT NULL CHECK(communication_source IN ('automatic', 'manual')),
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    send_in_app INTEGER NOT NULL DEFAULT 1,
    send_email INTEGER NOT NULL DEFAULT 0,
    delivery_status TEXT NOT NULL DEFAULT 'pending' CHECK(delivery_status IN ('pending', 'partial', 'delivered', 'failed')),
    idempotency_key TEXT,
    effective_due_date TEXT,
    sent_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(idempotency_key)
);

-- Indexes for activity_communications
CREATE INDEX IF NOT EXISTS idx_activity_comms_project
    ON activity_communications(project_id);

CREATE INDEX IF NOT EXISTS idx_activity_comms_task
    ON activity_communications(task_id);

CREATE INDEX IF NOT EXISTS idx_activity_comms_company
    ON activity_communications(company_id);

CREATE INDEX IF NOT EXISTS idx_activity_comms_type
    ON activity_communications(communication_type, communication_source);

CREATE INDEX IF NOT EXISTS idx_activity_comms_idempotency
    ON activity_communications(idempotency_key)
    WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_activity_comms_task_type
    ON activity_communications(task_id, communication_type, communication_source);

-- ─── 3. activity_communication_recipients — Per-Recipient Delivery ───────────

-- Tracks TO/CC recipients for each communication with independent delivery
-- status per channel (in_app, email). Enables partial delivery tracking
-- and retry logic for failed deliveries.
CREATE TABLE IF NOT EXISTS activity_communication_recipients (
    id TEXT PRIMARY KEY,
    communication_id TEXT NOT NULL REFERENCES activity_communications(id) ON DELETE CASCADE,
    recipient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    recipient_type TEXT NOT NULL CHECK(recipient_type IN ('to', 'cc')),
    delivery_channel TEXT NOT NULL CHECK(delivery_channel IN ('in_app', 'email', 'both')),
    in_app_status TEXT DEFAULT 'pending' CHECK(in_app_status IN ('pending', 'created', 'failed')),
    email_status TEXT DEFAULT NULL CHECK(email_status IN ('queued', 'sent', 'failed')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Indexes for activity_communication_recipients
CREATE INDEX IF NOT EXISTS idx_activity_comm_recipients_comm
    ON activity_communication_recipients(communication_id);

CREATE INDEX IF NOT EXISTS idx_activity_comm_recipients_user
    ON activity_communication_recipients(recipient_user_id);
