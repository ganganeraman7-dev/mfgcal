-- Migration 057: Manufacturing Engineering Review Documents
-- MFG ENG uploads their own review documents (source_type = 'mfg_review')
-- before completing their parallel review task.
-- Minimum 1 document required before submission; locked after submission.

-- Index for efficient lookup of mfg_review documents per RFQ
CREATE INDEX IF NOT EXISTS idx_documents_rfq_mfg_review ON documents(rfq_id, source_type)
  WHERE source_type = 'mfg_review';
