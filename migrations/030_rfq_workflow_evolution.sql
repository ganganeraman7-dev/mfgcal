-- Migration 030: Evolve RFQ workflow with new stages, parallel reviews, revisions
-- Additive changes only — preserves all existing data and status values

-- Add new columns to existing rfqs table
ALTER TABLE rfqs ADD COLUMN customer_drawing_number TEXT;
ALTER TABLE rfqs ADD COLUMN customer_part_number TEXT;
ALTER TABLE rfqs ADD COLUMN industry TEXT;
ALTER TABLE rfqs ADD COLUMN revision_number INTEGER NOT NULL DEFAULT 0;
ALTER TABLE rfqs ADD COLUMN assigned_to TEXT;

-- RFQ auto-number sequence (for auto-generated RFQ numbers going forward)
CREATE TABLE IF NOT EXISTS rfq_number_seq (
  company_id TEXT NOT NULL,
  year_month TEXT NOT NULL,
  last_seq INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (company_id, year_month)
);

-- RFQ Revisions (snapshot-based audit trail)
CREATE TABLE IF NOT EXISTS rfq_revisions (
  id TEXT PRIMARY KEY,
  rfq_id TEXT NOT NULL REFERENCES rfqs(id) ON DELETE CASCADE,
  revision_number INTEGER NOT NULL,
  changed_by TEXT NOT NULL,
  change_reason TEXT NOT NULL,
  snapshot TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_rfq_revisions_rfq ON rfq_revisions(rfq_id);

-- Parallel review stages (one per department per RFQ)
CREATE TABLE IF NOT EXISTS rfq_parallel_reviews (
  id TEXT PRIMARY KEY,
  rfq_id TEXT NOT NULL REFERENCES rfqs(id) ON DELETE CASCADE,
  review_type TEXT NOT NULL,
  assigned_to TEXT REFERENCES users(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  remarks TEXT,
  completed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_rfq_parallel_reviews_rfq ON rfq_parallel_reviews(rfq_id);
CREATE INDEX IF NOT EXISTS idx_rfq_parallel_reviews_assigned ON rfq_parallel_reviews(assigned_to);
CREATE INDEX IF NOT EXISTS idx_rfq_parallel_reviews_type ON rfq_parallel_reviews(rfq_id, review_type);

-- RFQ Pricing breakdown (separated from rfqs table for clean structure)
CREATE TABLE IF NOT EXISTS rfq_pricing (
  id TEXT PRIMARY KEY,
  rfq_id TEXT NOT NULL REFERENCES rfqs(id) ON DELETE CASCADE,
  material_cost REAL,
  manufacturing_cost REAL,
  tooling_cost REAL,
  overhead_cost REAL,
  profit_margin REAL,
  total_piece_price REAL,
  total_tooling_price REAL,
  total_quotation_value REAL,
  remarks TEXT,
  prepared_by TEXT NOT NULL,
  approved_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_rfq_pricing_rfq ON rfq_pricing(rfq_id);
