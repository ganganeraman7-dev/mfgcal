-- Migration 036: SaaS Subscription, Licensing & Tenant Management

-- Subscription Plans (defined by MfgCal super admin)
CREATE TABLE IF NOT EXISTS subscription_plans (
  id TEXT PRIMARY KEY,
  plan_code TEXT NOT NULL UNIQUE,
  plan_name TEXT NOT NULL,
  description TEXT,
  tier INTEGER NOT NULL,
  max_users INTEGER NOT NULL,
  max_rfqs INTEGER NOT NULL,
  max_customers INTEGER NOT NULL,
  max_storage_gb INTEGER NOT NULL,
  features TEXT NOT NULL DEFAULT '[]',
  price_monthly_inr REAL NOT NULL DEFAULT 0,
  price_yearly_inr REAL NOT NULL DEFAULT 0,
  price_monthly_usd REAL NOT NULL DEFAULT 0,
  price_yearly_usd REAL NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Tenant Subscriptions
CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL REFERENCES subscription_plans(id),
  status TEXT NOT NULL DEFAULT 'trial',
  billing_cycle TEXT NOT NULL DEFAULT 'monthly',
  currency TEXT NOT NULL DEFAULT 'INR',
  trial_start_date TEXT,
  trial_end_date TEXT,
  current_period_start TEXT,
  current_period_end TEXT,
  cancelled_at TEXT,
  payment_method TEXT,
  payment_provider TEXT,
  external_subscription_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_company ON subscriptions(company_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_status ON subscriptions(status);

-- Usage Tracking (per tenant, updated incrementally)
CREATE TABLE IF NOT EXISTS tenant_usage (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  users_count INTEGER NOT NULL DEFAULT 0,
  rfqs_count INTEGER NOT NULL DEFAULT 0,
  customers_count INTEGER NOT NULL DEFAULT 0,
  storage_bytes INTEGER NOT NULL DEFAULT 0,
  attachments_count INTEGER NOT NULL DEFAULT 0,
  api_calls_month INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(company_id)
);

-- Invoices
CREATE TABLE IF NOT EXISTS invoices (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  subscription_id TEXT NOT NULL REFERENCES subscriptions(id),
  invoice_number TEXT NOT NULL UNIQUE,
  invoice_date TEXT NOT NULL,
  due_date TEXT NOT NULL,
  plan_name TEXT NOT NULL,
  amount REAL NOT NULL,
  tax REAL NOT NULL DEFAULT 0,
  total REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  status TEXT NOT NULL DEFAULT 'pending',
  paid_at TEXT,
  payment_reference TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_invoices_company ON invoices(company_id);
CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status);

-- Payment History
CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  invoice_id TEXT REFERENCES invoices(id),
  amount REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  payment_method TEXT NOT NULL,
  provider TEXT NOT NULL,
  provider_transaction_id TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_payments_company ON payments(company_id);

-- Subscription Activity Log
CREATE TABLE IF NOT EXISTS subscription_logs (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  details TEXT,
  performed_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_subscription_logs_company ON subscription_logs(company_id);

-- Seed default plans
INSERT INTO subscription_plans (id, plan_code, plan_name, description, tier, max_users, max_rfqs, max_customers, max_storage_gb, features, price_monthly_inr, price_yearly_inr, price_monthly_usd, price_yearly_usd) VALUES
  ('plan_trial', 'free_trial', 'Free Trial', '14-day full access trial', 0, 5, 25, 25, 2, '["rfq_management","customer_management","basic_dashboard","basic_reports"]', 0, 0, 0, 0),
  ('plan_starter', 'starter', 'Starter', 'For small manufacturing companies', 1, 10, 500, 250, 10, '["rfq_management","customer_management","email_notifications","reports","customer_intelligence","basic_dashboard"]', 2999, 29999, 35, 359),
  ('plan_pro', 'professional', 'Professional', 'For growing manufacturing companies', 2, 50, 5000, -1, 100, '["rfq_management","customer_management","email_notifications","reports","customer_intelligence","advanced_analytics","workflow_templates","revision_management","custom_fields","advanced_reports","forecasting"]', 6999, 69999, 83, 839),
  ('plan_enterprise', 'enterprise', 'Enterprise', 'For large organizations', 3, -1, -1, -1, -1, '["rfq_management","customer_management","email_notifications","reports","customer_intelligence","advanced_analytics","workflow_templates","revision_management","custom_fields","advanced_reports","forecasting","sso","multi_plant","custom_branding","api_access","dedicated_support","custom_workflows"]', 0, 0, 0, 0);
