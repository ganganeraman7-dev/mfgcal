PRAGMA foreign_keys = OFF;

ALTER TABLE document_approvals RENAME TO _da_old;
CREATE TABLE document_approvals (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE, status TEXT NOT NULL, submitted_by TEXT, reviewed_by TEXT, review_remarks TEXT, submitted_at TEXT, reviewed_at TEXT);
INSERT INTO document_approvals SELECT * FROM _da_old;
DROP TABLE _da_old;

ALTER TABLE document_tags RENAME TO _dt_old;
CREATE TABLE document_tags (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE, tag_type TEXT NOT NULL, tag_value TEXT NOT NULL);
INSERT INTO document_tags SELECT * FROM _dt_old;
DROP TABLE _dt_old;

ALTER TABLE document_activity_logs RENAME TO _dal_old;
CREATE TABLE document_activity_logs (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE, action TEXT NOT NULL, details TEXT, performed_by TEXT NOT NULL, ip_address TEXT, performed_at TEXT NOT NULL DEFAULT (datetime('now')));
INSERT INTO document_activity_logs SELECT * FROM _dal_old;
DROP TABLE _dal_old;

PRAGMA foreign_keys = ON;
