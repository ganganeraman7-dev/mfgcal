-- Migration 067: Customer Response Summary fields
-- Adds fields for tracking customer follow-up status after quotation submission.
-- These fields are editable by BD while status=quote_sent, locked after won/lost.

ALTER TABLE rfqs ADD COLUMN customer_response_status TEXT;
ALTER TABLE rfqs ADD COLUMN last_customer_contact_date TEXT;
ALTER TABLE rfqs ADD COLUMN next_followup_date TEXT;
ALTER TABLE rfqs ADD COLUMN response_summary_updated_at TEXT;
ALTER TABLE rfqs ADD COLUMN response_summary_updated_by TEXT;

-- Note: customer_decision_date, expected_award_date, win_probability already exist.
-- customer_decision_date was added in schema.sql
-- expected_award_date was added in migration 004
-- win_probability was added in migration 002
