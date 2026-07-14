-- Migration 066: Quote Submitted Documents
-- Two new source_types for the Quote Submitted stage:
--   'quote_submitted_customer' - Documents actually sent to the customer
--   'quote_submitted_communication' - Evidence of customer communication (email screenshots, courier receipts, etc.)
-- All Quote Submitted documents are automatically locked (read-only archive).

-- Index for quote_submitted_customer documents
CREATE INDEX IF NOT EXISTS idx_documents_rfq_quote_submitted_customer ON documents(rfq_id, source_type)
  WHERE source_type = 'quote_submitted_customer';

-- Index for quote_submitted_communication documents
CREATE INDEX IF NOT EXISTS idx_documents_rfq_quote_submitted_comm ON documents(rfq_id, source_type)
  WHERE source_type = 'quote_submitted_communication';
