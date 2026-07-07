-- Migration 055: Add document_name and remarks columns for Department Document Handoff
-- PD can upload multiple documents per department with custom names and optional remarks

ALTER TABLE documents ADD COLUMN document_name TEXT;
ALTER TABLE documents ADD COLUMN remarks TEXT;

-- Index for efficient lookup of department handoff documents per RFQ
CREATE INDEX IF NOT EXISTS idx_documents_rfq_dept_handoff ON documents(rfq_id, department_id, source_type)
  WHERE source_type = 'department_handoff';
