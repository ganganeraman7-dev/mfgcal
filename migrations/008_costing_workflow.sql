-- Costing Workflow Templates
CREATE TABLE IF NOT EXISTS costing_templates (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  is_default INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_costing_templates_user ON costing_templates(user_id);

-- Template Review Categories (which categories are required/optional per template)
CREATE TABLE IF NOT EXISTS costing_template_categories (
  id TEXT PRIMARY KEY,
  template_id TEXT NOT NULL REFERENCES costing_templates(id) ON DELETE CASCADE,
  category_key TEXT NOT NULL,
  is_required INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  responsible_department TEXT
);
CREATE INDEX IF NOT EXISTS idx_costing_template_categories_template ON costing_template_categories(template_id);

-- Template Sub-Activities (configurable per template+category)
CREATE TABLE IF NOT EXISTS costing_template_activities (
  id TEXT PRIMARY KEY,
  template_category_id TEXT NOT NULL REFERENCES costing_template_categories(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_costing_template_activities_cat ON costing_template_activities(template_category_id);

-- RFQ Review Categories (instances for a specific RFQ in costing)
CREATE TABLE IF NOT EXISTS rfq_review_categories (
  id TEXT PRIMARY KEY,
  rfq_id TEXT NOT NULL REFERENCES rfqs(id) ON DELETE CASCADE,
  category_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'not_started',
  is_required INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  assigned_department TEXT,
  assigned_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  target_date TEXT,
  completed_date TEXT,
  remarks TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_rfq_review_categories_rfq ON rfq_review_categories(rfq_id);

-- RFQ Review Sub-Activities (instances for a specific RFQ review category)
CREATE TABLE IF NOT EXISTS rfq_review_activities (
  id TEXT PRIMARY KEY,
  review_category_id TEXT NOT NULL REFERENCES rfq_review_categories(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'not_started',
  sort_order INTEGER NOT NULL DEFAULT 0,
  assigned_department TEXT,
  assigned_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  target_date TEXT,
  completed_date TEXT,
  remarks TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_rfq_review_activities_cat ON rfq_review_activities(review_category_id);

-- RFQ Review Attachments
CREATE TABLE IF NOT EXISTS rfq_review_attachments (
  id TEXT PRIMARY KEY,
  review_category_id TEXT REFERENCES rfq_review_categories(id) ON DELETE CASCADE,
  review_activity_id TEXT REFERENCES rfq_review_activities(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  file_type TEXT NOT NULL,
  storage_key TEXT NOT NULL,
  uploaded_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_rfq_review_attachments_cat ON rfq_review_attachments(review_category_id);
CREATE INDEX IF NOT EXISTS idx_rfq_review_attachments_act ON rfq_review_attachments(review_activity_id);
