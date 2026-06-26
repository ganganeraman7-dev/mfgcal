-- Migration 049: Backfill quote_submission_due_date from due_date
-- Root cause: commit fe90624 switched KPI queries from due_date to quote_submission_due_date,
-- but existing production RFQs only had due_date populated.

UPDATE rfqs SET quote_submission_due_date = due_date
WHERE quote_submission_due_date IS NULL AND due_date IS NOT NULL;
