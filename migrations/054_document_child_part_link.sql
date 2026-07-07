-- Migration 054: Add child_part_id to documents table
-- Links documents to specific child parts in Assembly RFQs

ALTER TABLE documents ADD COLUMN child_part_id TEXT;

CREATE INDEX IF NOT EXISTS idx_documents_child_part ON documents(child_part_id);
