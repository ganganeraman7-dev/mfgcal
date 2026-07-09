-- Migration 058: Tool Engineering Review Documents
-- TOOL ENG uploads their own review documents (source_type = 'tool_eng_review')
-- before completing their parallel review task.
-- Minimum 1 document required before submission; locked after submission.

-- Index for efficient lookup of tool_eng_review documents per RFQ
CREATE INDEX IF NOT EXISTS idx_documents_rfq_tool_eng_review ON documents(rfq_id, source_type)
  WHERE source_type = 'tool_eng_review';
