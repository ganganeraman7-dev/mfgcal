-- FTG Security Tables

-- Login attempts tracking (account lockout)
CREATE TABLE IF NOT EXISTS login_attempts (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  success INTEGER NOT NULL DEFAULT 0,
  ip_address TEXT NOT NULL,
  attempted_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_login_attempts_email ON login_attempts(email, attempted_at);

-- FTG Audit Logs
CREATE TABLE IF NOT EXISTS ftg_audit_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  action TEXT NOT NULL,
  resource TEXT NOT NULL,
  resource_id TEXT,
  details TEXT,
  ip_address TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ftg_audit_user ON ftg_audit_logs(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_ftg_audit_resource ON ftg_audit_logs(resource, resource_id);

-- Soft delete support: add deleted_at to FTG tables
ALTER TABLE ftg_projects ADD COLUMN deleted_at TEXT;
ALTER TABLE ftgs ADD COLUMN deleted_at TEXT;
ALTER TABLE ftg_activities ADD COLUMN deleted_at TEXT;
ALTER TABLE vendors ADD COLUMN deleted_at TEXT;
ALTER TABLE ftg_documents ADD COLUMN deleted_at TEXT;

-- FTG role on users
ALTER TABLE users ADD COLUMN ftg_role TEXT DEFAULT 'project_engineer';
ALTER TABLE users ADD COLUMN vendor_id TEXT;
