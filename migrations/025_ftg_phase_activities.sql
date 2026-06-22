-- Phase-based activity tracking

-- Activity templates (admin-configurable workflows)
CREATE TABLE IF NOT EXISTS ftg_activity_templates (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL,
  name TEXT NOT NULL,
  ftg_type TEXT NOT NULL DEFAULT 'tool',
  phases TEXT NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ftg_templates_company ON ftg_activity_templates(company_id, ftg_type);

-- Replace ftg_activities with phase-aware structure
DROP TABLE IF EXISTS ftg_activity_documents;
DROP TABLE IF EXISTS ftg_activity_history;
DROP TABLE IF EXISTS ftg_activities;

CREATE TABLE ftg_activities (
  id TEXT PRIMARY KEY,
  ftg_id TEXT NOT NULL REFERENCES ftgs(id) ON DELETE CASCADE,
  phase_number INTEGER NOT NULL,
  phase_name TEXT NOT NULL,
  sequence INTEGER NOT NULL,
  title TEXT NOT NULL,
  applicable INTEGER NOT NULL DEFAULT 1,
  responsible_team TEXT,
  responsible_user TEXT,
  plan_start_date TEXT,
  plan_end_date TEXT,
  actual_start_date TEXT,
  actual_end_date TEXT,
  status TEXT NOT NULL DEFAULT 'not_started',
  remarks TEXT,
  deleted_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ftg_activities_ftg ON ftg_activities(ftg_id, phase_number, sequence);

-- Activity documents (re-create)
CREATE TABLE IF NOT EXISTS ftg_activity_documents (
  id TEXT PRIMARY KEY,
  activity_id TEXT NOT NULL REFERENCES ftg_activities(id) ON DELETE CASCADE,
  document_id TEXT NOT NULL REFERENCES ftg_documents(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(activity_id, document_id)
);

-- Activity history (re-create)
CREATE TABLE IF NOT EXISTS ftg_activity_history (
  id TEXT PRIMARY KEY,
  activity_id TEXT NOT NULL REFERENCES ftg_activities(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  action TEXT NOT NULL,
  details TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ftg_activity_history_activity ON ftg_activity_history(activity_id);
