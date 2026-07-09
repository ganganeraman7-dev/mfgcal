-- Migration 060: Sourcing Review Documents
-- Sourcing dept uploads their own review documents (source_type = 'sourcing_review')
-- before completing their parallel review task.
-- Minimum 1 document required before submission; locked after submission.

-- Index for efficient lookup of sourcing_review documents per RFQ
CREATE INDEX IF NOT EXISTS idx_documents_rfq_sourcing_review ON documents(rfq_id, source_type)
  WHERE source_type = 'sourcing_review';
