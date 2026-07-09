-- Migration 059: Material Review Documents
-- Material dept uploads their own review documents (source_type = 'material_review')
-- before completing their parallel review task.
-- Minimum 1 document required before submission; locked after submission.

-- Index for efficient lookup of material_review documents per RFQ
CREATE INDEX IF NOT EXISTS idx_documents_rfq_material_review ON documents(rfq_id, source_type)
  WHERE source_type = 'material_review';
