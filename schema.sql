-- MfgCal Workspace Database Schema
-- Cloudflare D1 (SQLite)

-- Users
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  company TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Sessions
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

-- Password Reset Tokens
CREATE TABLE IF NOT EXISTS password_resets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Customers
CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company_name TEXT NOT NULL,
  contact_person TEXT,
  email TEXT,
  phone TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_customers_user ON customers(user_id);

-- Projects
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_projects_user ON projects(user_id);
CREATE INDEX IF NOT EXISTS idx_projects_customer ON projects(customer_id);

-- RFQs
CREATE TABLE IF NOT EXISTS rfqs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
  parent_rfq_id TEXT REFERENCES rfqs(id) ON DELETE SET NULL,
  rfq_number TEXT NOT NULL,
  customer_rfq_number TEXT,
  rfq_type TEXT NOT NULL DEFAULT 'single_part',
  rfq_source TEXT,
  part_name TEXT,
  quantity INTEGER,
  quantity_unit TEXT DEFAULT 'pieces',
  due_date TEXT,
  priority TEXT NOT NULL DEFAULT 'medium',
  status TEXT NOT NULL DEFAULT 'new',
  estimated_value REAL,
  currency_code TEXT NOT NULL DEFAULT 'INR',
  win_probability INTEGER,
  follow_up_date TEXT,
  material TEXT,
  thickness REAL,
  notes TEXT,
  is_draft INTEGER NOT NULL DEFAULT 0,
  -- Manufacturing workflow fields
  customer_location TEXT,
  product_category TEXT,
  product_number TEXT,
  rfq_received_date TEXT,
  quote_submission_due_date TEXT,
  customer_decision_date TEXT,
  sop_date TEXT,
  target_price REAL,
  expected_award_date TEXT,
  business_priority TEXT NOT NULL DEFAULT 'normal',
  drawing_2d_available INTEGER NOT NULL DEFAULT 0,
  drawing_3d_available INTEGER NOT NULL DEFAULT 0,
  step_file_available INTEGER NOT NULL DEFAULT 0,
  dxf_file_available INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_rfqs_user ON rfqs(user_id);
CREATE INDEX IF NOT EXISTS idx_rfqs_status ON rfqs(user_id, status);
CREATE INDEX IF NOT EXISTS idx_rfqs_due ON rfqs(user_id, due_date);
CREATE INDEX IF NOT EXISTS idx_rfqs_project ON rfqs(project_id);
CREATE INDEX IF NOT EXISTS idx_rfqs_customer ON rfqs(customer_id);
CREATE INDEX IF NOT EXISTS idx_rfqs_parent ON rfqs(parent_rfq_id);
CREATE INDEX IF NOT EXISTS idx_rfqs_draft ON rfqs(user_id, is_draft);

-- RFQ Attachments
CREATE TABLE IF NOT EXISTS rfq_attachments (
  id TEXT PRIMARY KEY,
  rfq_id TEXT NOT NULL REFERENCES rfqs(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  file_type TEXT NOT NULL,
  storage_key TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_rfq_attachments_rfq ON rfq_attachments(rfq_id);

-- RFQ Child Parts (for Assembly RFQs)
CREATE TABLE IF NOT EXISTS rfq_child_parts (
  id TEXT PRIMARY KEY,
  rfq_id TEXT NOT NULL REFERENCES rfqs(id) ON DELETE CASCADE,
  part_name TEXT NOT NULL,
  material TEXT,
  thickness REAL,
  quantity INTEGER,
  quantity_unit TEXT DEFAULT 'pieces',
  notes TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_rfq_child_parts_rfq ON rfq_child_parts(rfq_id);

-- RFQ Program Volumes (yearly planning)
CREATE TABLE IF NOT EXISTS rfq_program_volumes (
  id TEXT PRIMARY KEY,
  rfq_id TEXT NOT NULL REFERENCES rfqs(id) ON DELETE CASCADE,
  year INTEGER NOT NULL,
  volume INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_rfq_program_volumes_rfq ON rfq_program_volumes(rfq_id);

-- Saved Calculations
CREATE TABLE IF NOT EXISTS saved_calculations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  calculator_type TEXT NOT NULL,
  inputs TEXT NOT NULL,
  results TEXT NOT NULL,
  name TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_calcs_user ON saved_calculations(user_id);
CREATE INDEX IF NOT EXISTS idx_calcs_project ON saved_calculations(project_id);
CREATE INDEX IF NOT EXISTS idx_calcs_type ON saved_calculations(user_id, calculator_type);

-- Project Notes
CREATE TABLE IF NOT EXISTS notes (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
  rfq_id TEXT REFERENCES rfqs(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_notes_project ON notes(project_id);
CREATE INDEX IF NOT EXISTS idx_notes_rfq ON notes(rfq_id);

-- Activity Log
CREATE TABLE IF NOT EXISTS activity (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  description TEXT NOT NULL,
  metadata TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_activity_user ON activity(user_id);
CREATE INDEX IF NOT EXISTS idx_activity_entity ON activity(entity_type, entity_id);

-- Reminders
CREATE TABLE IF NOT EXISTS reminders (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rfq_id TEXT REFERENCES rfqs(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  message TEXT NOT NULL,
  due_at TEXT NOT NULL,
  sent INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_reminders_due ON reminders(user_id, due_at, sent);

-- User Settings
CREATE TABLE IF NOT EXISTS user_settings (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  email_rfq_due INTEGER NOT NULL DEFAULT 1,
  email_rfq_overdue INTEGER NOT NULL DEFAULT 1,
  email_no_activity INTEGER NOT NULL DEFAULT 1,
  default_currency TEXT NOT NULL DEFAULT 'INR',
  sound_enabled INTEGER NOT NULL DEFAULT 1,
  due_date_reminders INTEGER NOT NULL DEFAULT 1,
  overdue_reminders INTEGER NOT NULL DEFAULT 1,
  desktop_notifications INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Notifications
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rfq_id TEXT REFERENCES rfqs(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  link TEXT,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON notifications(user_id, is_read, created_at);


-- RFQ Status Log (audit trail for reopen actions)
CREATE TABLE IF NOT EXISTS rfq_status_log (
  id TEXT PRIMARY KEY,
  rfq_id TEXT NOT NULL REFERENCES rfqs(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  old_status TEXT NOT NULL,
  new_status TEXT NOT NULL,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_rfq_status_log_rfq ON rfq_status_log(rfq_id);