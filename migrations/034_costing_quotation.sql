-- Migration 034: Costing, Commercial Review & Quotation Management Engine

-- Cost Sheets (master record per RFQ)
CREATE TABLE IF NOT EXISTS cost_sheets (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  rfq_id TEXT NOT NULL REFERENCES rfqs(id) ON DELETE CASCADE,
  version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'draft',
  currency TEXT NOT NULL DEFAULT 'INR',
  total_material_cost REAL NOT NULL DEFAULT 0,
  total_process_cost REAL NOT NULL DEFAULT 0,
  total_tool_cost REAL NOT NULL DEFAULT 0,
  total_bop_cost REAL NOT NULL DEFAULT 0,
  total_packaging_cost REAL NOT NULL DEFAULT 0,
  total_logistics_cost REAL NOT NULL DEFAULT 0,
  total_overhead_cost REAL NOT NULL DEFAULT 0,
  total_cost_per_part REAL NOT NULL DEFAULT 0,
  target_margin_pct REAL,
  minimum_margin_pct REAL,
  recommended_margin_pct REAL,
  final_margin_pct REAL,
  final_price_per_part REAL,
  annual_volume INTEGER,
  annual_revenue REAL,
  prepared_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  approved_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  approved_at TEXT,
  rejection_reason TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(rfq_id, version)
);

CREATE INDEX IF NOT EXISTS idx_cost_sheets_rfq ON cost_sheets(rfq_id);
CREATE INDEX IF NOT EXISTS idx_cost_sheets_company ON cost_sheets(company_id);
CREATE INDEX IF NOT EXISTS idx_cost_sheets_status ON cost_sheets(company_id, status);

-- Material Costing
CREATE TABLE IF NOT EXISTS cost_materials (
  id TEXT PRIMARY KEY,
  cost_sheet_id TEXT NOT NULL REFERENCES cost_sheets(id) ON DELETE CASCADE,
  material_grade TEXT NOT NULL,
  material_description TEXT,
  density REAL,
  raw_material_rate REAL NOT NULL,
  blank_weight REAL NOT NULL,
  finished_weight REAL NOT NULL,
  scrap_pct REAL NOT NULL DEFAULT 0,
  material_utilization_pct REAL NOT NULL DEFAULT 100,
  material_cost_per_part REAL NOT NULL DEFAULT 0,
  annual_material_cost REAL NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_cost_materials_sheet ON cost_materials(cost_sheet_id);

-- Process Costing (multiple processes per part)
CREATE TABLE IF NOT EXISTS cost_processes (
  id TEXT PRIMARY KEY,
  cost_sheet_id TEXT NOT NULL REFERENCES cost_sheets(id) ON DELETE CASCADE,
  process_name TEXT NOT NULL,
  machine_type TEXT,
  cycle_time_sec REAL NOT NULL DEFAULT 0,
  machine_rate_per_hr REAL NOT NULL DEFAULT 0,
  labor_rate_per_hr REAL NOT NULL DEFAULT 0,
  setup_cost REAL NOT NULL DEFAULT 0,
  tool_change_cost REAL NOT NULL DEFAULT 0,
  process_cost_per_part REAL NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_cost_processes_sheet ON cost_processes(cost_sheet_id);

-- Tool Costing
CREATE TABLE IF NOT EXISTS cost_tools (
  id TEXT PRIMARY KEY,
  cost_sheet_id TEXT NOT NULL REFERENCES cost_sheets(id) ON DELETE CASCADE,
  tool_type TEXT NOT NULL,
  tool_cost REAL NOT NULL DEFAULT 0,
  development_cost REAL NOT NULL DEFAULT 0,
  tryout_cost REAL NOT NULL DEFAULT 0,
  validation_cost REAL NOT NULL DEFAULT 0,
  maintenance_cost REAL NOT NULL DEFAULT 0,
  total_tool_cost REAL NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_cost_tools_sheet ON cost_tools(cost_sheet_id);

-- Bought-Out Parts
CREATE TABLE IF NOT EXISTS cost_bought_out (
  id TEXT PRIMARY KEY,
  cost_sheet_id TEXT NOT NULL REFERENCES cost_sheets(id) ON DELETE CASCADE,
  supplier_name TEXT NOT NULL,
  part_name TEXT NOT NULL,
  supplier_quote REAL NOT NULL DEFAULT 0,
  lead_time_days INTEGER,
  moq INTEGER,
  currency TEXT NOT NULL DEFAULT 'INR',
  cost_per_part REAL NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_cost_bop_sheet ON cost_bought_out(cost_sheet_id);

-- Packaging, Logistics, Overheads (single row per cost sheet)
CREATE TABLE IF NOT EXISTS cost_indirect (
  id TEXT PRIMARY KEY,
  cost_sheet_id TEXT NOT NULL REFERENCES cost_sheets(id) ON DELETE CASCADE,
  packaging_material REAL NOT NULL DEFAULT 0,
  returnable_packaging REAL NOT NULL DEFAULT 0,
  one_time_packaging REAL NOT NULL DEFAULT 0,
  packaging_cost_per_part REAL NOT NULL DEFAULT 0,
  transport_cost REAL NOT NULL DEFAULT 0,
  freight_cost REAL NOT NULL DEFAULT 0,
  export_cost REAL NOT NULL DEFAULT 0,
  insurance_cost REAL NOT NULL DEFAULT 0,
  logistics_cost_per_part REAL NOT NULL DEFAULT 0,
  plant_overhead REAL NOT NULL DEFAULT 0,
  quality_cost REAL NOT NULL DEFAULT 0,
  admin_cost REAL NOT NULL DEFAULT 0,
  energy_cost REAL NOT NULL DEFAULT 0,
  maintenance_cost REAL NOT NULL DEFAULT 0,
  other_costs REAL NOT NULL DEFAULT 0,
  overhead_cost_per_part REAL NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_cost_indirect_sheet ON cost_indirect(cost_sheet_id);

-- Commercial Review
CREATE TABLE IF NOT EXISTS commercial_reviews (
  id TEXT PRIMARY KEY,
  cost_sheet_id TEXT NOT NULL REFERENCES cost_sheets(id) ON DELETE CASCADE,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  payment_terms TEXT,
  credit_period TEXT,
  incoterms TEXT,
  delivery_terms TEXT,
  tooling_terms TEXT,
  warranty_terms TEXT,
  penalty_clauses TEXT,
  special_conditions TEXT,
  competitor_price REAL,
  target_market_price REAL,
  price_gap REAL,
  reviewed_by TEXT REFERENCES users(id),
  reviewed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_commercial_reviews_sheet ON commercial_reviews(cost_sheet_id);

-- Quotations
CREATE TABLE IF NOT EXISTS quotations (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  rfq_id TEXT NOT NULL REFERENCES rfqs(id) ON DELETE CASCADE,
  cost_sheet_id TEXT NOT NULL REFERENCES cost_sheets(id) ON DELETE RESTRICT,
  quotation_number TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0,
  quoted_price REAL NOT NULL,
  tooling_price REAL NOT NULL DEFAULT 0,
  annual_volume INTEGER,
  validity_days INTEGER NOT NULL DEFAULT 30,
  delivery_terms TEXT,
  payment_terms TEXT,
  status TEXT NOT NULL DEFAULT 'draft',
  submitted_by TEXT REFERENCES users(id),
  submitted_at TEXT,
  submission_method TEXT,
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(company_id, quotation_number, revision)
);

CREATE INDEX IF NOT EXISTS idx_quotations_rfq ON quotations(rfq_id);
CREATE INDEX IF NOT EXISTS idx_quotations_company ON quotations(company_id);
CREATE INDEX IF NOT EXISTS idx_quotations_number ON quotations(company_id, quotation_number);
CREATE INDEX IF NOT EXISTS idx_quotations_status ON quotations(company_id, status);

-- Quotation number sequence
CREATE TABLE IF NOT EXISTS quotation_number_seq (
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  year_month TEXT NOT NULL,
  last_seq INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (company_id, year_month)
);

-- Win/Loss capture (rfq_outcomes with all extended columns)
CREATE TABLE IF NOT EXISTS rfq_outcomes (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL,
  rfq_id TEXT NOT NULL REFERENCES rfqs(id) ON DELETE CASCADE,
  outcome TEXT NOT NULL,
  outcome_date TEXT NOT NULL,
  loss_reason TEXT,
  business_value REAL,
  awarded_price REAL,
  annual_revenue REAL,
  tool_revenue REAL,
  winning_competitor TEXT,
  winning_price REAL,
  loss_category TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_rfq_outcomes_rfq ON rfq_outcomes(rfq_id);
CREATE INDEX IF NOT EXISTS idx_rfq_outcomes_company ON rfq_outcomes(company_id, outcome);
