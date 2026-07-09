-- Migration 061: Product Development Consolidation Documents
-- PD uploads consolidation documents (source_type = 'pd_consolidation')
-- after all parallel reviews are complete, before submitting to Customer Pricing.
-- Minimum 1 document required before submission; locked after submission.

-- Index for efficient lookup of pd_consolidation documents per RFQ
CREATE INDEX IF NOT EXISTS idx_documents_rfq_pd_consolidation ON documents(rfq_id, source_type)
  WHERE source_type = 'pd_consolidation';
