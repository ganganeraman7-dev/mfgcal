-- Migration 053: Document Handoff - Add source_type to documents table
-- Enables separation of customer-uploaded documents from department-uploaded documents

ALTER TABLE documents ADD COLUMN source_type TEXT NOT NULL DEFAULT 'customer';

CREATE INDEX IF NOT EXISTS idx_documents_rfq_source ON documents(rfq_id, source_type);
CREATE INDEX IF NOT EXISTS idx_documents_rfq_dept ON documents(rfq_id, department_id, source_type);
