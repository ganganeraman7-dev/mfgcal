-- Migration 032: Customer Management & Intelligence Engine
-- Enhanced customer fields, contacts, documents, health tracking

-- Enhance customers table
ALTER TABLE customers ADD COLUMN industry TEXT;
ALTER TABLE customers ADD COLUMN pan_number TEXT;
ALTER TABLE customers ADD COLUMN postal_code TEXT;
ALTER TABLE customers ADD COLUMN category TEXT NOT NULL DEFAULT 'other';
ALTER TABLE customers ADD COLUMN bd_owner_id TEXT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE customers ADD COLUMN account_manager_id TEXT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE customers ADD COLUMN preferred_currency TEXT NOT NULL DEFAULT 'INR';
ALTER TABLE customers ADD COLUMN preferred_language TEXT NOT NULL DEFAULT 'English';
ALTER TABLE customers ADD COLUMN payment_terms TEXT;
ALTER TABLE customers ADD COLUMN incoterms TEXT;
ALTER TABLE customers ADD COLUMN delivery_terms TEXT;
ALTER TABLE customers ADD COLUMN tax_information TEXT;
ALTER TABLE customers ADD COLUMN health_status TEXT NOT NULL DEFAULT 'active';
ALTER TABLE customers ADD COLUMN health_score INTEGER NOT NULL DEFAULT 50;
ALTER TABLE customers ADD COLUMN last_rfq_date TEXT;
ALTER TABLE customers ADD COLUMN days_since_last_rfq INTEGER NOT NULL DEFAULT 0;

-- Customer Contacts (multiple per customer)
CREATE TABLE IF NOT EXISTS customer_contacts (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  contact_type TEXT NOT NULL DEFAULT 'primary',
  name TEXT NOT NULL,
  designation TEXT,
  department TEXT,
  email TEXT,
  phone TEXT,
  mobile TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_customer_contacts_customer ON customer_contacts(customer_id);
CREATE INDEX IF NOT EXISTS idx_customer_contacts_company ON customer_contacts(company_id);

-- Customer Documents
CREATE TABLE IF NOT EXISTS customer_documents (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  document_type TEXT NOT NULL,
  file_name TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  uploaded_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  uploaded_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_customer_documents_customer ON customer_documents(customer_id);
CREATE INDEX IF NOT EXISTS idx_customer_documents_company ON customer_documents(company_id);

-- Customer Activity Log (audit)
CREATE TABLE IF NOT EXISTS customer_activity_logs (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  action_type TEXT NOT NULL,
  old_value TEXT,
  new_value TEXT,
  performed_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  performed_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_customer_activity_customer ON customer_activity_logs(customer_id);
CREATE INDEX IF NOT EXISTS idx_customer_activity_company ON customer_activity_logs(company_id);

-- Indexes for health/intelligence queries
CREATE INDEX IF NOT EXISTS idx_customers_health ON customers(company_id, health_status);
CREATE INDEX IF NOT EXISTS idx_customers_bd_owner ON customers(bd_owner_id);
CREATE INDEX IF NOT EXISTS idx_customers_last_rfq ON customers(company_id, last_rfq_date);
