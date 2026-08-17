-- Migration 104: Extend communication_type for Dependency-Ready Notifications
-- Date: 2026-08-09
-- Phase: 10.8 — Dependency-Ready Activity Notifications
--
-- Rationale:
--   Phase 8.5 (migration 098) limited communication_type to:
--     ('reminder', 'escalation', 'update', 'assignment', 'reassignment', 'unassignment')
--
--   Phase 10.8 adds:
--     'dependency_ready' — all predecessors completed, successor is now eligible to start
--
--   This notification fires ONLY when ALL required predecessors are completed,
--   NOT when a single predecessor completes (unless it is the only one).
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

-- Step 1: Rename existing table
ALTER TABLE activity_communications RENAME TO activity_communications_old;

-- Step 2: Create new table with extended CHECK constraint
CREATE TABLE activity_communications (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    task_id TEXT NOT NULL REFERENCES project_tasks(id) ON DELETE CASCADE,
    communication_type TEXT NOT NULL CHECK(communication_type IN ('reminder', 'escalation', 'update', 'assignment', 'reassignment', 'unassignment', 'dependency_ready')),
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

-- Step 3: Copy all existing data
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
