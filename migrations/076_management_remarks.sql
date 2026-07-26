-- Migration 076: Add management_remarks column to rfqs
-- Stores remarks entered by Management when approving an RFQ.
-- Separate from management_rejection_reason (used for send-back).
-- Both are displayed on the target department's page after the decision.

ALTER TABLE rfqs ADD COLUMN management_remarks TEXT;
