-- Migration 045: Create departments table (was missing from migration chain)
CREATE TABLE IF NOT EXISTS departments (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL,
  department_code TEXT NOT NULL,
  department_name TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  manager_id TEXT,
  default_sla_days INTEGER NOT NULL DEFAULT 5,
  sort_order INTEGER NOT NULL DEFAULT 99,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(company_id, department_code)
);

CREATE INDEX IF NOT EXISTS idx_departments_company ON departments(company_id);
CREATE INDEX IF NOT EXISTS idx_departments_manager ON departments(manager_id);
