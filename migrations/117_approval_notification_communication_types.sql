-- Migration 117: Extend communication_type for Approval Notifications
-- Date: 2026-08-23
-- Phase: 9.5 — Approval Notification Integration
--
-- Rationale:
--   Phase 10.8 (migration 104) limited communication_type to:
--     ('reminder', 'escalation', 'update', 'assignment', 'reassignment', 'unassignment', 'dependency_ready')
--
--   This migration adds approval workflow communication types:
--     'approval_requested'   — approver notified when an activity is submitted for approval
--     'approval_approved'    — requester/assignee notified when their activity is approved
--     'approval_rejected'    — requester/assignee notified when their activity is rejected
--     'approval_resubmitted' — approver notified when a rejected activity is resubmitted
--
--   These notifications route through the existing activity_communications +
--   activity_communication_recipients pipeline (same as assignment notifications).
--   No new notification service or architecture is introduced.
--
-- Changes:
--   1. Recreate activity_communications with extended CHECK constraint
--   2. Preserve all existing data
--   3. Recreate all indexes
--
-- Safety:
--   - Standard SQLite table recreation pattern (only way to alter CHECK constraints)
--   - Data preserved via INSERT...SELECT
--   - Indexes fully rebuilt
--   - No data loss
--   - Existing communication types remain unchanged
--   - No schema changes to activity_communication_recipients (already generic)

-- Step 1: Rename existing table
ALTER TABLE activity_communications RENAME TO activity_communications_old;

-- Step 2: Create new table with extended CHECK constraint (11 types total)
CREATE TABLE activity_communications (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    task_id TEXT NOT NULL REFERENCES project_tasks(id) ON DELETE CASCADE,
    communication_type TEXT NOT NULL CHECK(communication_type IN ('reminder', 'escalation', 'update', 'assignment', 'reassignment', 'unassignment', 'dependency_ready', 'approval_requested', 'approval_approved', 'approval_rejected', 'approval_resubmitted')),
    communication_source TEXT NOT NULL CHECK(communication_source IN ('automatic', 'manual')),
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    send_in_app INTEGER NOT NULL DEFAULT 1,
    send_email INTEGER NOT NULL DEFAULT 0,
    delivery_status TEXT NOT NULL DEFAULT 'pending' CHECK(delivery_status IN ('pending', 'partial', 'sent', 'failed')),
    idempotency_key TEXT,
    effective_due_date TEXT,
    sent_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(idempotency_key)
);

-- Step 3: Copy all existing data (no conversion needed — existing types unchanged)
INSERT INTO activity_communications
  (id, company_id, project_id, task_id, communication_type, communication_source,
   subject, message, send_in_app, send_email, delivery_status, idempotency_key,
   effective_due_date, sent_by, created_at)
SELECT
  id, company_id, project_id, task_id, communication_type, communication_source,
  subject, message, send_in_app, send_email, delivery_status, idempotency_key,
  effective_due_date, sent_by, created_at
FROM activity_communications_old;

-- Step 4: Drop old table
DROP TABLE activity_communications_old;

-- Step 5: Recreate indexes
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
