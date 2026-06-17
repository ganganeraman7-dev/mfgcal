-- Company workspace: add company_id to all data tables + company metadata

-- Company metadata
ALTER TABLE companies ADD COLUMN gst_number TEXT;
ALTER TABLE companies ADD COLUMN industry TEXT;
ALTER TABLE companies ADD COLUMN workspace_slug TEXT;
ALTER TABLE companies ADD COLUMN domain TEXT;

-- User status/last_login
ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'active';
ALTER TABLE users ADD COLUMN last_login_at TEXT;

-- company_id on data tables
ALTER TABLE rfqs ADD COLUMN company_id TEXT;
ALTER TABLE customers ADD COLUMN company_id TEXT;
ALTER TABLE projects ADD COLUMN company_id TEXT;
ALTER TABLE saved_calculations ADD COLUMN company_id TEXT;
ALTER TABLE notes ADD COLUMN company_id TEXT;
ALTER TABLE activity ADD COLUMN company_id TEXT;
ALTER TABLE reminders ADD COLUMN company_id TEXT;
ALTER TABLE notifications ADD COLUMN company_id TEXT;

-- Indexes for company scoping
CREATE INDEX IF NOT EXISTS idx_rfqs_company ON rfqs(company_id);
CREATE INDEX IF NOT EXISTS idx_customers_company ON customers(company_id);
CREATE INDEX IF NOT EXISTS idx_projects_company ON projects(company_id);
CREATE INDEX IF NOT EXISTS idx_calcs_company ON saved_calculations(company_id);
CREATE INDEX IF NOT EXISTS idx_activity_company ON activity(company_id);

-- Access requests table
CREATE TABLE IF NOT EXISTS access_requests (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending',
  reviewed_by TEXT REFERENCES users(id),
  reviewed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_access_requests_company ON access_requests(company_id, status);

-- Backfill company_id from user's company for existing data
UPDATE rfqs SET company_id = (SELECT company_id FROM users WHERE users.id = rfqs.user_id) WHERE company_id IS NULL;
UPDATE customers SET company_id = (SELECT company_id FROM users WHERE users.id = customers.user_id) WHERE company_id IS NULL;
UPDATE projects SET company_id = (SELECT company_id FROM users WHERE users.id = projects.user_id) WHERE company_id IS NULL;
UPDATE saved_calculations SET company_id = (SELECT company_id FROM users WHERE users.id = saved_calculations.user_id) WHERE company_id IS NULL;
UPDATE notes SET company_id = (SELECT company_id FROM users WHERE users.id = notes.user_id) WHERE company_id IS NULL;
UPDATE activity SET company_id = (SELECT company_id FROM users WHERE users.id = activity.user_id) WHERE company_id IS NULL;
UPDATE reminders SET company_id = (SELECT company_id FROM users WHERE users.id = reminders.user_id) WHERE company_id IS NULL;
UPDATE notifications SET company_id = (SELECT company_id FROM users WHERE users.id = notifications.user_id) WHERE company_id IS NULL;
