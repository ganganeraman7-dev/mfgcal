-- Migration 039: Add internal_rfq_reference for company-specific RFQ numbering
ALTER TABLE rfqs ADD COLUMN internal_rfq_reference TEXT;
CREATE INDEX IF NOT EXISTS idx_rfqs_internal_ref ON rfqs(company_id, internal_rfq_reference);
