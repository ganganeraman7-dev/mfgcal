-- ============================================================
-- MfgCal RFQ Tracker — Production Database Schema v1.0
-- Technology: Cloudflare D1 (SQLite)
-- Multi-tenant: All tables scoped by company_id
-- ============================================================

-- ============================================================
-- TABLE 1: companies
-- ============================================================
CREATE TABLE IF NOT EXISTS companies (
  id TEXT PRIMARY KEY,
  company_code TEXT NOT NULL UNIQUE,
  company_name TEXT NOT NULL,
  industry TEXT,
  company_type TEXT,
  gst_number TEXT,
  address TEXT,
  city TEXT,
  state TEXT,
  country TEXT NOT NULL DEFAULT 'India',
  contact_person TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  contact_phone TEXT,
  subscription_plan TEXT NOT NULL DEFAULT 'free',
  workspace_status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_companies_code ON companies(company_code);
CREATE INDEX IF NOT EXISTS idx_companies_name ON companies(company_name);

-- ============================================================
-- TABLE 2: departments
-- ============================================================
CREATE TABLE IF NOT EXISTS departments (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  department_code TEXT NOT NULL,
  department_name TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(company_id, department_code)
);

CREATE INDEX IF NOT EXISTS idx_departments_company ON departments(company_id);

-- ============================================================
-- TABLE 3: roles
-- ============================================================
CREATE TABLE IF NOT EXISTS roles (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  role_name TEXT NOT NULL,
  role_description TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(company_id, role_name)
);

CREATE INDEX IF NOT EXISTS idx_roles_company ON roles(company_id);

-- ============================================================
-- TABLE 4: users
-- ============================================================
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  department_id TEXT REFERENCES departments(id) ON DELETE SET NULL,
  role_id TEXT REFERENCES roles(id) ON DELETE SET NULL,
  employee_code TEXT,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  password_hash TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  last_login TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_users_company ON users(company_id);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_employee_code ON users(company_id, employee_code);
CREATE INDEX IF NOT EXISTS idx_users_department ON users(department_id);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role_id);

-- ============================================================
-- TABLE 5: customers
-- ============================================================
CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  customer_code TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  customer_type TEXT NOT NULL DEFAULT 'other',
  gst_number TEXT,
  address TEXT,
  city TEXT,
  state TEXT,
  country TEXT NOT NULL DEFAULT 'India',
  website TEXT,
  primary_contact_name TEXT,
  primary_contact_email TEXT,
  primary_contact_phone TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(company_id, customer_code)
);

CREATE INDEX IF NOT EXISTS idx_customers_company ON customers(company_id);
CREATE INDEX IF NOT EXISTS idx_customers_code ON customers(company_id, customer_code);
CREATE INDEX IF NOT EXISTS idx_customers_name ON customers(company_id, customer_name);
CREATE INDEX IF NOT EXISTS idx_customers_type ON customers(company_id, customer_type);

-- ============================================================
-- TABLE 6: rfqs (Core Table)
-- ============================================================
CREATE TABLE IF NOT EXISTS rfqs (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  internal_rfq_number TEXT NOT NULL,
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  customer_rfq_number TEXT,
  customer_part_number TEXT,
  customer_drawing_number TEXT,
  customer_revision TEXT,
  industry TEXT,
  product_type TEXT,
  manufacturing_process TEXT NOT NULL,
  part_name TEXT,
  part_description TEXT,
  annual_volume INTEGER,
  sop_date TEXT,
  rfq_received_date TEXT NOT NULL,
  quote_due_date TEXT NOT NULL,
  business_potential REAL,
  target_price REAL,
  priority TEXT NOT NULL DEFAULT 'normal',
  current_status TEXT NOT NULL DEFAULT 'new',
  rfq_age_days INTEGER NOT NULL DEFAULT 0,
  revision_count INTEGER NOT NULL DEFAULT 0,
  rfq_owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  assigned_development_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  is_archived INTEGER NOT NULL DEFAULT 0,
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(company_id, internal_rfq_number)
);

CREATE INDEX IF NOT EXISTS idx_rfqs_company ON rfqs(company_id);
CREATE INDEX IF NOT EXISTS idx_rfqs_number ON rfqs(company_id, internal_rfq_number);
CREATE INDEX IF NOT EXISTS idx_rfqs_customer_rfq ON rfqs(company_id, customer_rfq_number);
CREATE INDEX IF NOT EXISTS idx_rfqs_customer_part ON rfqs(company_id, customer_part_number);
CREATE INDEX IF NOT EXISTS idx_rfqs_status ON rfqs(company_id, current_status);
CREATE INDEX IF NOT EXISTS idx_rfqs_due_date ON rfqs(company_id, quote_due_date);
CREATE INDEX IF NOT EXISTS idx_rfqs_priority ON rfqs(company_id, priority);
CREATE INDEX IF NOT EXISTS idx_rfqs_owner ON rfqs(rfq_owner_id);
CREATE INDEX IF NOT EXISTS idx_rfqs_customer ON rfqs(customer_id);
CREATE INDEX IF NOT EXISTS idx_rfqs_archived ON rfqs(company_id, is_archived);

-- ============================================================
-- TABLE 7: rfq_revisions
-- ============================================================
CREATE TABLE IF NOT EXISTS rfq_revisions (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  rfq_id TEXT NOT NULL REFERENCES rfqs(id) ON DELETE CASCADE,
  revision_number INTEGER NOT NULL,
  revision_reference TEXT,
  revision_reason TEXT NOT NULL,
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  revision_date TEXT NOT NULL DEFAULT (datetime('now')),
  affected_departments TEXT,
  revision_status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(rfq_id, revision_number)
);

CREATE INDEX IF NOT EXISTS idx_rfq_revisions_rfq ON rfq_revisions(rfq_id);
CREATE INDEX IF NOT EXISTS idx_rfq_revisions_company ON rfq_revisions(company_id);
CREATE INDEX IF NOT EXISTS idx_rfq_revisions_status ON rfq_revisions(revision_status);

-- ============================================================
-- TABLE 8: rfq_department_targets
-- ============================================================
CREATE TABLE IF NOT EXISTS rfq_department_targets (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  rfq_id TEXT NOT NULL REFERENCES rfqs(id) ON DELETE CASCADE,
  department_id TEXT NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
  assigned_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  target_date TEXT NOT NULL,
  sla_days INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(rfq_id, department_id)
);

CREATE INDEX IF NOT EXISTS idx_rfq_dept_targets_rfq ON rfq_department_targets(rfq_id);
CREATE INDEX IF NOT EXISTS idx_rfq_dept_targets_dept ON rfq_department_targets(department_id);
CREATE INDEX IF NOT EXISTS idx_rfq_dept_targets_company ON rfq_department_targets(company_id);

-- ============================================================
-- TABLE 9: rfq_department_tasks (Most Important Table)
-- ============================================================
CREATE TABLE IF NOT EXISTS rfq_department_tasks (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  rfq_id TEXT NOT NULL REFERENCES rfqs(id) ON DELETE CASCADE,
  department_id TEXT NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
  assigned_to TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  assigned_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  assigned_date TEXT NOT NULL DEFAULT (datetime('now')),
  target_date TEXT NOT NULL,
  actual_completion_date TEXT,
  status TEXT NOT NULL DEFAULT 'assigned',
  remarks TEXT,
  rejection_reason TEXT,
  clarification_reason TEXT,
  revision_required INTEGER NOT NULL DEFAULT 0,
  attachment_count INTEGER NOT NULL DEFAULT 0,
  -- Structured findings (Phase B4, migration 123). Nullable & additive:
  -- the department's recorded conclusion. Documents remain supporting evidence.
  feasibility TEXT CHECK (feasibility IS NULL OR feasibility IN ('yes','no','conditional')),
  risk_level TEXT CHECK (risk_level IS NULL OR risk_level IN ('low','medium','high')),
  recommendation TEXT,
  -- Department-specialized findings (Phase B5, migration 124). Nullable & additive.
  -- WHICH step requires these is declared by workflow-step config, not department identity.
  tooling_required TEXT CHECK (tooling_required IS NULL OR tooling_required IN ('yes','no')),
  lead_time_risk TEXT CHECK (lead_time_risk IS NULL OR lead_time_risk IN ('low','medium','high')),
  sourcing_cost_risk TEXT CHECK (sourcing_cost_risk IS NULL OR sourcing_cost_risk IN ('low','medium','high')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_rfq_dept_tasks_rfq ON rfq_department_tasks(rfq_id);
CREATE INDEX IF NOT EXISTS idx_rfq_dept_tasks_dept ON rfq_department_tasks(company_id, department_id);
CREATE INDEX IF NOT EXISTS idx_rfq_dept_tasks_status ON rfq_department_tasks(company_id, status);
CREATE INDEX IF NOT EXISTS idx_rfq_dept_tasks_assigned ON rfq_department_tasks(assigned_to);
CREATE INDEX IF NOT EXISTS idx_rfq_dept_tasks_target ON rfq_department_tasks(company_id, target_date);

-- ============================================================
-- TABLE 10: rfq_attachments
-- ============================================================
CREATE TABLE IF NOT EXISTS rfq_attachments (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  rfq_id TEXT NOT NULL REFERENCES rfqs(id) ON DELETE CASCADE,
  revision_id TEXT REFERENCES rfq_revisions(id) ON DELETE SET NULL,
  department_id TEXT REFERENCES departments(id) ON DELETE SET NULL,
  attachment_category TEXT NOT NULL DEFAULT 'general',
  file_name TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  uploaded_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  uploaded_at TEXT NOT NULL DEFAULT (datetime('now')),
  download_count INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_rfq_attachments_rfq ON rfq_attachments(rfq_id);
CREATE INDEX IF NOT EXISTS idx_rfq_attachments_company ON rfq_attachments(company_id);
CREATE INDEX IF NOT EXISTS idx_rfq_attachments_revision ON rfq_attachments(revision_id);
CREATE INDEX IF NOT EXISTS idx_rfq_attachments_category ON rfq_attachments(rfq_id, attachment_category);

-- ============================================================
-- TABLE 11: rfq_comments
-- ============================================================
CREATE TABLE IF NOT EXISTS rfq_comments (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  rfq_id TEXT NOT NULL REFERENCES rfqs(id) ON DELETE CASCADE,
  department_id TEXT REFERENCES departments(id) ON DELETE SET NULL,
  comment_text TEXT NOT NULL,
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_rfq_comments_rfq ON rfq_comments(rfq_id);
CREATE INDEX IF NOT EXISTS idx_rfq_comments_company ON rfq_comments(company_id);

-- ============================================================
-- TABLE 12: rfq_activity_logs (Audit Trail)
-- ============================================================
CREATE TABLE IF NOT EXISTS rfq_activity_logs (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  rfq_id TEXT NOT NULL REFERENCES rfqs(id) ON DELETE CASCADE,
  action_type TEXT NOT NULL,
  old_value TEXT,
  new_value TEXT,
  performed_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  performed_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_rfq_activity_logs_rfq ON rfq_activity_logs(rfq_id);
CREATE INDEX IF NOT EXISTS idx_rfq_activity_logs_company ON rfq_activity_logs(company_id);
CREATE INDEX IF NOT EXISTS idx_rfq_activity_logs_action ON rfq_activity_logs(action_type);
CREATE INDEX IF NOT EXISTS idx_rfq_activity_logs_performed_at ON rfq_activity_logs(company_id, performed_at);

-- ============================================================
-- TABLE 13: notifications
-- ============================================================
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rfq_id TEXT REFERENCES rfqs(id) ON DELETE CASCADE,
  notification_type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_notifications_company ON notifications(company_id);
CREATE INDEX IF NOT EXISTS idx_notifications_rfq ON notifications(rfq_id);

-- ============================================================
-- TABLE 14: email_queue
-- ============================================================
CREATE TABLE IF NOT EXISTS email_queue (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  rfq_id TEXT REFERENCES rfqs(id) ON DELETE SET NULL,
  recipient_email TEXT NOT NULL,
  email_type TEXT NOT NULL,
  subject TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  sent_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_email_queue_status ON email_queue(status);
CREATE INDEX IF NOT EXISTS idx_email_queue_company ON email_queue(company_id);

-- ============================================================
-- TABLE 15: rfq_status_history
-- ============================================================
CREATE TABLE IF NOT EXISTS rfq_status_history (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  rfq_id TEXT NOT NULL REFERENCES rfqs(id) ON DELETE CASCADE,
  old_status TEXT NOT NULL,
  new_status TEXT NOT NULL,
  changed_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  change_reason TEXT,
  changed_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_rfq_status_history_rfq ON rfq_status_history(rfq_id);
CREATE INDEX IF NOT EXISTS idx_rfq_status_history_company ON rfq_status_history(company_id);

-- ============================================================
-- TABLE 16: rfq_outcomes
-- ============================================================
CREATE TABLE IF NOT EXISTS rfq_outcomes (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  rfq_id TEXT NOT NULL REFERENCES rfqs(id) ON DELETE CASCADE,
  outcome TEXT NOT NULL,
  outcome_date TEXT NOT NULL,
  loss_reason TEXT,
  business_value REAL,
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  UNIQUE(rfq_id)
);

CREATE INDEX IF NOT EXISTS idx_rfq_outcomes_rfq ON rfq_outcomes(rfq_id);
CREATE INDEX IF NOT EXISTS idx_rfq_outcomes_company ON rfq_outcomes(company_id);
CREATE INDEX IF NOT EXISTS idx_rfq_outcomes_outcome ON rfq_outcomes(company_id, outcome);

-- ============================================================
-- SUPPORTING TABLE: rfq_number_sequence
-- Auto-increment per company per month for RFQ-YYYY-MM-XXXX
-- ============================================================
CREATE TABLE IF NOT EXISTS rfq_number_sequence (
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  year_month TEXT NOT NULL,
  last_seq INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (company_id, year_month)
);
