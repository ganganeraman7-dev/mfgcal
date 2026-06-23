-- Migration 033: Document Management & Engineering Data Control System
-- Versioned files, revision mapping, approvals, download audit, tags

-- Core document registry
CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  rfq_id TEXT REFERENCES rfqs(id) ON DELETE SET NULL,
  revision_id TEXT REFERENCES rfq_revisions(id) ON DELETE SET NULL,
  department_id TEXT REFERENCES departments(id) ON DELETE SET NULL,
  category TEXT NOT NULL,
  file_name TEXT NOT NULL,
  original_name TEXT NOT NULL,
  file_extension TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  checksum TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  current_version INTEGER NOT NULL DEFAULT 1,
  approval_status TEXT NOT NULL DEFAULT 'none',
  is_locked INTEGER NOT NULL DEFAULT 0,
  uploaded_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_documents_company ON documents(company_id);
CREATE INDEX IF NOT EXISTS idx_documents_rfq ON documents(rfq_id);
CREATE INDEX IF NOT EXISTS idx_documents_revision ON documents(revision_id);
CREATE INDEX IF NOT EXISTS idx_documents_dept ON documents(department_id);
CREATE INDEX IF NOT EXISTS idx_documents_category ON documents(company_id, category);
CREATE INDEX IF NOT EXISTS idx_documents_name ON documents(company_id, file_name);

-- Document versions (every upload creates a version, never overwrite)
CREATE TABLE IF NOT EXISTS document_versions (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  file_size INTEGER NOT NULL,
  checksum TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  uploaded_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  upload_reason TEXT,
  linked_rfq_revision_id TEXT REFERENCES rfq_revisions(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(document_id, version_number)
);

CREATE INDEX IF NOT EXISTS idx_doc_versions_doc ON document_versions(document_id);
CREATE INDEX IF NOT EXISTS idx_doc_versions_company ON document_versions(company_id);

-- Download audit log (every download tracked)
CREATE TABLE IF NOT EXISTS document_downloads (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  downloaded_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  ip_address TEXT,
  downloaded_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_doc_downloads_doc ON document_downloads(document_id);
CREATE INDEX IF NOT EXISTS idx_doc_downloads_user ON document_downloads(downloaded_by);
CREATE INDEX IF NOT EXISTS idx_doc_downloads_company ON document_downloads(company_id);

-- Document approvals
CREATE TABLE IF NOT EXISTS document_approvals (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'draft',
  submitted_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  review_remarks TEXT,
  submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
  reviewed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_doc_approvals_doc ON document_approvals(document_id);
CREATE INDEX IF NOT EXISTS idx_doc_approvals_status ON document_approvals(company_id, status);

-- Document tags
CREATE TABLE IF NOT EXISTS document_tags (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  tag_type TEXT NOT NULL,
  tag_value TEXT NOT NULL,
  UNIQUE(document_id, tag_type, tag_value)
);

CREATE INDEX IF NOT EXISTS idx_doc_tags_doc ON document_tags(document_id);
CREATE INDEX IF NOT EXISTS idx_doc_tags_search ON document_tags(company_id, tag_type, tag_value);

-- Document activity log
CREATE TABLE IF NOT EXISTS document_activity_logs (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  details TEXT,
  performed_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  ip_address TEXT,
  performed_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_doc_activity_doc ON document_activity_logs(document_id);
CREATE INDEX IF NOT EXISTS idx_doc_activity_company ON document_activity_logs(company_id, performed_at);
