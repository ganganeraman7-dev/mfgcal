PRAGMA foreign_keys = OFF;

ALTER TABLE quote_revisions RENAME TO _qr_old;
CREATE TABLE quote_revisions (id TEXT PRIMARY KEY, rfq_id TEXT NOT NULL, company_id TEXT NOT NULL, revision_number INTEGER NOT NULL, quote_value REAL, currency TEXT, previous_value REAL, changes_summary TEXT, reason TEXT, remarks TEXT, document_id TEXT REFERENCES documents(id) ON DELETE SET NULL, created_by TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')));
INSERT INTO quote_revisions SELECT * FROM _qr_old;
DROP TABLE _qr_old;

PRAGMA foreign_keys = ON;
