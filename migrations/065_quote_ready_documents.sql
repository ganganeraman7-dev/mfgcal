-- Migration 065: Quote Ready Documents
-- Customer Pricing uploads final quotation documents (source_type = 'quote_ready')
-- during the quote_ready stage before submitting the quote to the customer.
-- Documents are locked after submission (quote_sent).
-- Also adds quote_submitted_at and quote_submitted_by fields.

-- Index for efficient lookup of quote_ready documents per RFQ
CREATE INDEX IF NOT EXISTS idx_documents_rfq_quote_ready ON documents(rfq_id, source_type)
  WHERE source_type = 'quote_ready';

-- Quote submission tracking fields on rfqs table
ALTER TABLE rfqs ADD COLUMN quote_submitted_at TEXT;
ALTER TABLE rfqs ADD COLUMN quote_submitted_by TEXT;
