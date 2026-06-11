-- Migration: Upgrade RFQ for real manufacturing workflows
-- New columns on rfqs table
ALTER TABLE rfqs ADD COLUMN customer_location TEXT;
ALTER TABLE rfqs ADD COLUMN product_category TEXT;
ALTER TABLE rfqs ADD COLUMN product_number TEXT;
ALTER TABLE rfqs ADD COLUMN rfq_received_date TEXT;
ALTER TABLE rfqs ADD COLUMN quote_submission_due_date TEXT;
ALTER TABLE rfqs ADD COLUMN customer_decision_date TEXT;
ALTER TABLE rfqs ADD COLUMN sop_date TEXT;
ALTER TABLE rfqs ADD COLUMN target_price REAL;
ALTER TABLE rfqs ADD COLUMN expected_award_date TEXT;
ALTER TABLE rfqs ADD COLUMN drawing_2d_available INTEGER NOT NULL DEFAULT 0;
ALTER TABLE rfqs ADD COLUMN drawing_3d_available INTEGER NOT NULL DEFAULT 0;
ALTER TABLE rfqs ADD COLUMN step_file_available INTEGER NOT NULL DEFAULT 0;
ALTER TABLE rfqs ADD COLUMN dxf_file_available INTEGER NOT NULL DEFAULT 0;

-- Child Parts for Assembly RFQs
CREATE TABLE IF NOT EXISTS rfq_child_parts (
  id TEXT PRIMARY KEY,
  rfq_id TEXT NOT NULL REFERENCES rfqs(id) ON DELETE CASCADE,
  part_name TEXT NOT NULL,
  material TEXT,
  thickness REAL,
  quantity INTEGER,
  quantity_unit TEXT DEFAULT 'pieces',
  notes TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_rfq_child_parts_rfq ON rfq_child_parts(rfq_id);

-- Program Volumes (yearly planning)
CREATE TABLE IF NOT EXISTS rfq_program_volumes (
  id TEXT PRIMARY KEY,
  rfq_id TEXT NOT NULL REFERENCES rfqs(id) ON DELETE CASCADE,
  year INTEGER NOT NULL,
  volume INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_rfq_program_volumes_rfq ON rfq_program_volumes(rfq_id);
