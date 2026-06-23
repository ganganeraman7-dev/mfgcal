-- Migration 038: Department Configuration Engine (SaaS-Ready)
-- Adds manager_id, default_sla_days, sort_order to departments table.
-- No hardcoded department names — companies configure their own.

-- Add new columns to departments table for SaaS configurability
ALTER TABLE departments ADD COLUMN manager_id TEXT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE departments ADD COLUMN default_sla_days INTEGER NOT NULL DEFAULT 5;
ALTER TABLE departments ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 99;

-- Index for manager lookup
CREATE INDEX IF NOT EXISTS idx_departments_manager ON departments(manager_id);

-- Department targets table (which departments are assigned per RFQ)
CREATE TABLE IF NOT EXISTS rfq_department_targets (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  rfq_id TEXT NOT NULL REFERENCES rfqs(id) ON DELETE CASCADE,
  department_id TEXT NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
  target_date TEXT NOT NULL,
  is_mandatory INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_rfq_dept_targets_rfq ON rfq_department_targets(rfq_id, company_id);
CREATE INDEX IF NOT EXISTS idx_rfq_dept_targets_dept ON rfq_department_targets(department_id);
