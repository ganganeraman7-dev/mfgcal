-- Migration 035: Reporting, Export, Audit & Executive MIS Engine

-- Saved Reports (user-created custom reports)
CREATE TABLE IF NOT EXISTS saved_reports (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  report_type TEXT NOT NULL,
  category TEXT NOT NULL,
  filters TEXT NOT NULL DEFAULT '{}',
  columns TEXT NOT NULL DEFAULT '[]',
  grouping TEXT,
  sorting TEXT,
  is_shared INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_saved_reports_company ON saved_reports(company_id);
CREATE INDEX IF NOT EXISTS idx_saved_reports_user ON saved_reports(created_by);
CREATE INDEX IF NOT EXISTS idx_saved_reports_type ON saved_reports(company_id, report_type);

-- Scheduled Reports
CREATE TABLE IF NOT EXISTS scheduled_reports (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  report_id TEXT NOT NULL REFERENCES saved_reports(id) ON DELETE CASCADE,
  schedule TEXT NOT NULL,
  format TEXT NOT NULL DEFAULT 'pdf',
  recipients TEXT NOT NULL DEFAULT '[]',
  is_active INTEGER NOT NULL DEFAULT 1,
  last_run_at TEXT,
  next_run_at TEXT,
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_scheduled_reports_company ON scheduled_reports(company_id);
CREATE INDEX IF NOT EXISTS idx_scheduled_reports_next ON scheduled_reports(next_run_at, is_active);

-- Report Generation Logs (audit)
CREATE TABLE IF NOT EXISTS report_logs (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  report_type TEXT NOT NULL,
  report_name TEXT NOT NULL,
  format TEXT NOT NULL,
  filters_applied TEXT,
  generated_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  file_path TEXT,
  file_size INTEGER,
  generation_time_ms INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_report_logs_company ON report_logs(company_id, created_at);
CREATE INDEX IF NOT EXISTS idx_report_logs_user ON report_logs(generated_by);
