-- Migration 064: Management Review Documents
-- Management uploads documents (source_type = 'management_review')
-- during the management review stage, along with approval/rejection.
-- Documents are locked after approval; rejection requires a reason.

-- Index for efficient lookup of management_review documents per RFQ
CREATE INDEX IF NOT EXISTS idx_documents_rfq_management_review ON documents(rfq_id, source_type)
  WHERE source_type = 'management_review';

-- Management approval/rejection fields on rfqs table
ALTER TABLE rfqs ADD COLUMN management_approved_at TEXT;
ALTER TABLE rfqs ADD COLUMN management_approved_by TEXT;
ALTER TABLE rfqs ADD COLUMN management_rejection_reason TEXT;
