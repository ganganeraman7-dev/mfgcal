-- Migration: 096_email_queue_communication_link
-- Description: Add activity communication traceability to email_queue
-- Date: 2026-08-03
-- Dependencies: 031 (email_queue table creation)
--
-- Links email_queue records to activity_communication and
-- activity_communication_recipient for full audit traceability.
-- No FK constraints: D1/SQLite ALTER TABLE doesn't support adding FK
-- after creation, and we preserve audit history independent of parent deletion.
-- All new columns are nullable for backward compatibility with existing RFQ emails.

-- Link to the parent activity_communication record
ALTER TABLE email_queue ADD COLUMN activity_communication_id TEXT DEFAULT NULL;

-- Link to the specific recipient entry within the communication
ALTER TABLE email_queue ADD COLUMN activity_communication_recipient_id TEXT DEFAULT NULL;

-- Store sanitized error information on send failure
ALTER TABLE email_queue ADD COLUMN email_error TEXT DEFAULT NULL;

-- Composite index for efficient lookups by communication lineage
-- Partial index: only indexes rows that are linked to an activity_communication
CREATE INDEX IF NOT EXISTS idx_email_queue_activity_comm
  ON email_queue(activity_communication_id, activity_communication_recipient_id)
  WHERE activity_communication_id IS NOT NULL;
