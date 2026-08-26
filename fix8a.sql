PRAGMA foreign_keys = OFF;

ALTER TABLE document_versions RENAME TO _dv_old;
CREATE TABLE document_versions (id TEXT PRIMARY KEY, document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE, company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE, version_number INTEGER NOT NULL, file_size INTEGER NOT NULL, checksum TEXT NOT NULL, storage_path TEXT NOT NULL, uploaded_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT, upload_reason TEXT, linked_rfq_revision_id TEXT REFERENCES rfq_revisions(id) ON DELETE SET NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')), UNIQUE(document_id, version_number));
INSERT INTO document_versions SELECT * FROM _dv_old;
DROP TABLE _dv_old;

ALTER TABLE document_downloads RENAME TO _dd_old;
CREATE TABLE document_downloads (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE, version_number INTEGER, downloaded_by TEXT NOT NULL, ip_address TEXT, downloaded_at TEXT NOT NULL DEFAULT (datetime('now')));
INSERT INTO document_downloads SELECT * FROM _dd_old;
DROP TABLE _dd_old;

PRAGMA foreign_keys = ON;
