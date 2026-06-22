-- FTG Development Portal Schema

CREATE TABLE IF NOT EXISTS ftg_projects (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ftg_projects_company ON ftg_projects(company_id);

CREATE TABLE IF NOT EXISTS vendors (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL,
  name TEXT NOT NULL,
  code TEXT,
  contact_name TEXT,
  email TEXT,
  phone TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_vendors_company ON vendors(company_id);

CREATE TABLE IF NOT EXISTS vendor_users (
  id TEXT PRIMARY KEY,
  vendor_id TEXT NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  role TEXT NOT NULL DEFAULT 'member',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_vendor_users_vendor ON vendor_users(vendor_id);

CREATE TABLE IF NOT EXISTS ftgs (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES ftg_projects(id) ON DELETE CASCADE,
  vendor_id TEXT REFERENCES vendors(id) ON DELETE SET NULL,
  company_id TEXT NOT NULL,
  ftg_number TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'draft',
  priority TEXT NOT NULL DEFAULT 'normal',
  due_date TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ftgs_project ON ftgs(project_id);
CREATE INDEX IF NOT EXISTS idx_ftgs_vendor ON ftgs(vendor_id);
CREATE INDEX IF NOT EXISTS idx_ftgs_company ON ftgs(company_id);

CREATE TABLE IF NOT EXISTS ftg_activities (
  id TEXT PRIMARY KEY,
  ftg_id TEXT NOT NULL REFERENCES ftgs(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  type TEXT NOT NULL DEFAULT 'task',
  status TEXT NOT NULL DEFAULT 'pending',
  assigned_to TEXT,
  due_date TEXT,
  completed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ftg_activities_ftg ON ftg_activities(ftg_id);

CREATE TABLE IF NOT EXISTS ftg_documents (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  file_type TEXT NOT NULL,
  storage_key TEXT NOT NULL,
  uploaded_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ftg_documents_company ON ftg_documents(company_id);

CREATE TABLE IF NOT EXISTS ftg_activity_documents (
  id TEXT PRIMARY KEY,
  activity_id TEXT NOT NULL REFERENCES ftg_activities(id) ON DELETE CASCADE,
  document_id TEXT NOT NULL REFERENCES ftg_documents(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(activity_id, document_id)
);

CREATE TABLE IF NOT EXISTS ftg_activity_history (
  id TEXT PRIMARY KEY,
  activity_id TEXT NOT NULL REFERENCES ftg_activities(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  action TEXT NOT NULL,
  details TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ftg_activity_history_activity ON ftg_activity_history(activity_id);
