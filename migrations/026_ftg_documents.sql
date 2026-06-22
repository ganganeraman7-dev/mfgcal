-- Document management enhancements

-- Link documents to projects and FTGs directly (not just via activities)
ALTER TABLE ftg_documents ADD COLUMN project_id TEXT;
ALTER TABLE ftg_documents ADD COLUMN ftg_id TEXT;
ALTER TABLE ftg_documents ADD COLUMN category TEXT DEFAULT 'general';
ALTER TABLE ftg_documents ADD COLUMN description TEXT;

-- Document versions
CREATE TABLE IF NOT EXISTS ftg_document_versions (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES ftg_documents(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL DEFAULT 1,
  file_size INTEGER NOT NULL,
  storage_key TEXT NOT NULL,
  uploaded_by TEXT NOT NULL,
  change_note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ftg_doc_versions ON ftg_document_versions(document_id, version_number);
