-- Migration 040: Workflow Stage Target Dates & Department Review Planning
-- Enables SLA calculations, bottleneck detection, and department performance tracking

-- Workflow stage target dates (one row per stage per RFQ)
CREATE TABLE IF NOT EXISTS rfq_stage_targets (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL,
  rfq_id TEXT NOT NULL,
  stage TEXT NOT NULL,
  owner_department TEXT NOT NULL,
  target_date TEXT NOT NULL,
  actual_completion_date TEXT,
  started_at TEXT,
  status TEXT NOT NULL DEFAULT 'not_started',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(rfq_id, stage)
);
CREATE INDEX IF NOT EXISTS idx_stage_targets_rfq ON rfq_stage_targets(rfq_id);
CREATE INDEX IF NOT EXISTS idx_stage_targets_company ON rfq_stage_targets(company_id, stage);

-- Department review planning (one row per department per RFQ in parallel review)
CREATE TABLE IF NOT EXISTS rfq_department_targets (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL,
  rfq_id TEXT NOT NULL,
  department_id TEXT NOT NULL,
  department_name TEXT NOT NULL,
  assigned_to TEXT,
  target_date TEXT NOT NULL,
  actual_completion_date TEXT,
  status TEXT NOT NULL DEFAULT 'not_started',
  is_mandatory INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(rfq_id, department_id)
);
CREATE INDEX IF NOT EXISTS idx_dept_targets_rfq ON rfq_department_targets(rfq_id);
CREATE INDEX IF NOT EXISTS idx_dept_targets_company ON rfq_department_targets(company_id);
CREATE INDEX IF NOT EXISTS idx_dept_targets_dept ON rfq_department_targets(department_id);
