-- Migration 050: Remove follow_up_date column (workflow refactor)
-- The follow-up workflow stage has been removed. Customer follow-ups
-- are handled outside the RFQ workflow. RFQs remain in 'quote_submitted'
-- until BD records the customer decision (won/lost/cancelled).

-- SQLite doesn't support DROP COLUMN before v3.35, so we null out the column
-- and leave it as a no-op field until full schema recreation.
UPDATE rfqs SET follow_up_date = NULL WHERE follow_up_date IS NOT NULL;

-- Add 'archived' to valid statuses (informational, application enforces this)
-- No DDL changes needed for TEXT status columns in SQLite.
