-- Migration 063: Customer Pricing Documents
-- Customer Pricing uploads documents (source_type = 'customer_pricing')
-- during the costing stage, along with quote information.
-- Minimum 1 document required before submission; locked after submission.

-- Index for efficient lookup of customer_pricing documents per RFQ
CREATE INDEX IF NOT EXISTS idx_documents_rfq_customer_pricing ON documents(rfq_id, source_type)
  WHERE source_type = 'customer_pricing';

-- Additional quote fields on rfqs table (commercial_remarks already exists from migration 009)
ALTER TABLE rfqs ADD COLUMN quote_valid_until TEXT;
ALTER TABLE rfqs ADD COLUMN payment_terms TEXT;
ALTER TABLE rfqs ADD COLUMN delivery_terms TEXT;
