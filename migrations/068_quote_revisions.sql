-- Migration 068: Quote Revisions table
-- Tracks quote revision history when customer requests price revisions.
-- Each revision records the new quote value, changes summary, and links to uploaded revised quote document.

CREATE TABLE IF NOT EXISTS quote_revisions (
  id TEXT PRIMARY KEY,
  rfq_id TEXT NOT NULL,
  company_id TEXT NOT NULL,
  revision_number INTEGER NOT NULL DEFAULT 1,
  quote_value REAL,
  currency TEXT DEFAULT 'INR',
  previous_value REAL,
  changes_summary TEXT,
  reason TEXT,
  remarks TEXT,
  document_id TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (rfq_id) REFERENCES rfqs(id),
  FOREIGN KEY (company_id) REFERENCES companies(id),
  FOREIGN KEY (created_by) REFERENCES users(id),
  FOREIGN KEY (document_id) REFERENCES documents(id)
);

CREATE INDEX idx_quote_revisions_rfq ON quote_revisions(rfq_id);
CREATE INDEX idx_quote_revisions_company ON quote_revisions(company_id);
