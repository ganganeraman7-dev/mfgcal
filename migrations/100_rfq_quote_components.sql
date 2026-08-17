-- Migration 100: RFQ Quote Components
-- Stores additional one-time / tooling / fixture charges per RFQ quotation.
-- Each component is a named line item with an amount.
-- Components are scoped to rfq + company and respect revision history
-- via the optional revision_id link.

CREATE TABLE IF NOT EXISTS rfq_quote_components (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  rfq_id TEXT NOT NULL REFERENCES rfqs(id) ON DELETE CASCADE,
  revision_id TEXT REFERENCES rfq_revisions(id) ON DELETE SET NULL,
  component_name TEXT NOT NULL,
  amount REAL NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_rfq_quote_components_rfq ON rfq_quote_components(rfq_id);
CREATE INDEX IF NOT EXISTS idx_rfq_quote_components_company ON rfq_quote_components(company_id);
CREATE INDEX IF NOT EXISTS idx_rfq_quote_components_revision ON rfq_quote_components(revision_id);

-- Add quoted_price_per_unit column to rfqs if not exists (some instances may already have quoted_price)
-- The existing quoted_price column on rfqs is reused as the "Quoted Price Per Unit".
-- No new column needed for that.

-- Ensure rfqs has a quote_submitted_at column for automatic submission timestamp
-- This is the system-generated "Customer Submission Date" (set on Submit Quote only).
-- NOTE: This column may already exist from a prior deployment. Safe to skip if present.
-- ALTER TABLE rfqs ADD COLUMN quote_submitted_at TEXT;
