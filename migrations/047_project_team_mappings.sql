-- Migration 047: Project Team Mappings
-- Replaces customer_team_mappings. Project determines ownership, not customer.
-- Each project can have different department owners.

CREATE TABLE IF NOT EXISTS project_team_mappings (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  department_id TEXT NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
  primary_owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  backup_owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(project_id, department_id)
);

CREATE INDEX IF NOT EXISTS idx_ptm_project ON project_team_mappings(project_id);
CREATE INDEX IF NOT EXISTS idx_ptm_company ON project_team_mappings(company_id);
CREATE INDEX IF NOT EXISTS idx_ptm_primary_owner ON project_team_mappings(primary_owner_id);

-- Drop customer_team_mappings (no longer needed)
DROP TABLE IF EXISTS customer_team_mappings;
