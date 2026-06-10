-- Migration: Add new RFQ columns
ALTER TABLE rfqs ADD COLUMN customer_rfq_number TEXT;
ALTER TABLE rfqs ADD COLUMN rfq_type TEXT NOT NULL DEFAULT 'single_part';
ALTER TABLE rfqs ADD COLUMN rfq_source TEXT;
ALTER TABLE rfqs ADD COLUMN quantity_unit TEXT DEFAULT 'pieces';
ALTER TABLE rfqs ADD COLUMN win_probability INTEGER;
ALTER TABLE rfqs ADD COLUMN follow_up_date TEXT;
ALTER TABLE rfqs ADD COLUMN is_draft INTEGER NOT NULL DEFAULT 0;
ALTER TABLE rfqs ADD COLUMN parent_rfq_id TEXT REFERENCES rfqs(id) ON DELETE SET NULL;

-- RFQ Attachments table
CREATE TABLE IF NOT EXISTS rfq_attachments (
  id TEXT PRIMARY KEY,
  rfq_id TEXT NOT NULL REFERENCES rfqs(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  file_type TEXT NOT NULL,
  storage_key TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_rfq_attachments_rfq ON rfq_attachments(rfq_id);
CREATE INDEX IF NOT EXISTS idx_rfqs_parent ON rfqs(parent_rfq_id);
CREATE INDEX IF NOT EXISTS idx_rfqs_draft ON rfqs(user_id, is_draft);
