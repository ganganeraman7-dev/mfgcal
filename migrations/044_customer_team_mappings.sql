-- Customer Team Mapping: defines which team member handles each department for a customer
CREATE TABLE IF NOT EXISTS customer_team_mappings (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  department_name TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(company_id, customer_id, department_name)
);

CREATE INDEX IF NOT EXISTS idx_ctm_company_customer ON customer_team_mappings(company_id, customer_id);
