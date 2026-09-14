-- Migration 120: Repair broken FK references to "documents_broken"
--
-- ROOT CAUSE
-- ----------
-- Migration 118b ran `ALTER TABLE documents RENAME TO documents_broken` with
-- PRAGMA foreign_keys = OFF. Under D1/SQLite defaults (legacy_alter_table OFF),
-- a RENAME rewrites foreign-key clauses in every DEPENDENT table so they keep
-- pointing at the renamed table. 118b then recreated `documents` and dropped
-- `documents_broken`, but it never repaired those dependent tables. As a result
-- the following tables still declare `REFERENCES "documents_broken"(id)`:
--
--   document_versions, document_downloads, document_approvals,
--   document_tags, document_activity_logs, quote_revisions(document_id)
--
-- With foreign_keys = ON (D1 default), any INSERT/UPDATE that must validate one
-- of these FKs fails with:  "no such table: main.documents_broken".
-- Upload writes to document_versions + document_activity_logs; download writes to
-- document_downloads + document_activity_logs — so BOTH break for RFQ AND Project
-- documents (they share this infrastructure).
--
-- FIX
-- ---
-- Rebuild ONLY the six dependent tables with correct FKs -> documents(id),
-- preserving all existing rows. The `documents` table itself is correct and is
-- left untouched. We disable foreign_keys during the rebuild so the temporary
-- copy does not re-validate, then re-enable it. Explicit column lists are used
-- (never SELECT *) so the copy is order-independent and self-documenting.

PRAGMA foreign_keys = OFF;

-- ─── 1. document_versions ─────────────────────────────────────────────────────
ALTER TABLE document_versions RENAME TO document_versions_fk_repair;
CREATE TABLE document_versions (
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
INSERT INTO document_versions
    (id, document_id, company_id, version_number, file_size, checksum, storage_path,
     uploaded_by, upload_reason, linked_rfq_revision_id, created_at)
SELECT
    id, document_id, company_id, version_number, file_size, checksum, storage_path,
    uploaded_by, upload_reason, linked_rfq_revision_id, created_at
FROM document_versions_fk_repair;
DROP TABLE document_versions_fk_repair;
CREATE INDEX IF NOT EXISTS idx_document_versions_doc ON document_versions(document_id);
CREATE INDEX IF NOT EXISTS idx_document_versions_company ON document_versions(company_id);

-- ─── 2. document_downloads ────────────────────────────────────────────────────
ALTER TABLE document_downloads RENAME TO document_downloads_fk_repair;
CREATE TABLE document_downloads (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    version_number INTEGER,
    downloaded_by TEXT NOT NULL,
    ip_address TEXT,
    downloaded_at TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT INTO document_downloads
    (id, company_id, document_id, version_number, downloaded_by, ip_address, downloaded_at)
SELECT
    id, company_id, document_id, version_number, downloaded_by, ip_address, downloaded_at
FROM document_downloads_fk_repair;
DROP TABLE document_downloads_fk_repair;
CREATE INDEX IF NOT EXISTS idx_document_downloads_doc ON document_downloads(document_id);
CREATE INDEX IF NOT EXISTS idx_document_downloads_company ON document_downloads(company_id);

-- ─── 3. document_approvals ────────────────────────────────────────────────────
ALTER TABLE document_approvals RENAME TO document_approvals_fk_repair;
CREATE TABLE document_approvals (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    status TEXT NOT NULL,
    submitted_by TEXT,
    reviewed_by TEXT,
    review_remarks TEXT,
    submitted_at TEXT,
    reviewed_at TEXT
);
INSERT INTO document_approvals
    (id, company_id, document_id, status, submitted_by, reviewed_by, review_remarks, submitted_at, reviewed_at)
SELECT
    id, company_id, document_id, status, submitted_by, reviewed_by, review_remarks, submitted_at, reviewed_at
FROM document_approvals_fk_repair;
DROP TABLE document_approvals_fk_repair;
CREATE INDEX IF NOT EXISTS idx_document_approvals_doc ON document_approvals(document_id);
CREATE INDEX IF NOT EXISTS idx_document_approvals_company ON document_approvals(company_id);

-- ─── 4. document_tags ─────────────────────────────────────────────────────────
ALTER TABLE document_tags RENAME TO document_tags_fk_repair;
CREATE TABLE document_tags (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    tag_type TEXT NOT NULL,
    tag_value TEXT NOT NULL
);
INSERT INTO document_tags
    (id, company_id, document_id, tag_type, tag_value)
SELECT
    id, company_id, document_id, tag_type, tag_value
FROM document_tags_fk_repair;
DROP TABLE document_tags_fk_repair;
CREATE INDEX IF NOT EXISTS idx_document_tags_doc ON document_tags(document_id);
CREATE INDEX IF NOT EXISTS idx_document_tags_company ON document_tags(company_id);

-- ─── 5. document_activity_logs ────────────────────────────────────────────────
ALTER TABLE document_activity_logs RENAME TO document_activity_logs_fk_repair;
CREATE TABLE document_activity_logs (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    action TEXT NOT NULL,
    details TEXT,
    performed_by TEXT NOT NULL,
    ip_address TEXT,
    performed_at TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT INTO document_activity_logs
    (id, company_id, document_id, action, details, performed_by, ip_address, performed_at)
SELECT
    id, company_id, document_id, action, details, performed_by, ip_address, performed_at
FROM document_activity_logs_fk_repair;
DROP TABLE document_activity_logs_fk_repair;
CREATE INDEX IF NOT EXISTS idx_document_activity_logs_doc ON document_activity_logs(document_id);
CREATE INDEX IF NOT EXISTS idx_document_activity_logs_company ON document_activity_logs(company_id);

-- ─── 6. quote_revisions (document_id FK only) ─────────────────────────────────
ALTER TABLE quote_revisions RENAME TO quote_revisions_fk_repair;
CREATE TABLE quote_revisions (
    id TEXT PRIMARY KEY,
    rfq_id TEXT NOT NULL,
    company_id TEXT NOT NULL,
    revision_number INTEGER NOT NULL,
    quote_value REAL,
    currency TEXT,
    previous_value REAL,
    changes_summary TEXT,
    reason TEXT,
    remarks TEXT,
    document_id TEXT REFERENCES documents(id) ON DELETE SET NULL,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT INTO quote_revisions
    (id, rfq_id, company_id, revision_number, quote_value, currency, previous_value,
     changes_summary, reason, remarks, document_id, created_by, created_at)
SELECT
    id, rfq_id, company_id, revision_number, quote_value, currency, previous_value,
    changes_summary, reason, remarks, document_id, created_by, created_at
FROM quote_revisions_fk_repair;
DROP TABLE quote_revisions_fk_repair;
CREATE INDEX IF NOT EXISTS idx_quote_revisions_rfq ON quote_revisions(rfq_id);
CREATE INDEX IF NOT EXISTS idx_quote_revisions_company ON quote_revisions(company_id);

PRAGMA foreign_keys = ON;

-- Post-migration validation is performed manually with:
--   PRAGMA foreign_key_check;
--   SELECT sql FROM sqlite_master WHERE sql LIKE '%documents_broken%';  -- expect 0 rows
