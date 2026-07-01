-- Migration 051: Reconcile department-review tables for the Department Review stage.
--
-- Two problems this fixes:
--  1. `rfq_department_tasks` was never created by any migration (it only existed in
--     the unbuilt db/schema design), so entering "parallel_review" had no table to
--     write to. Created here.
--  2. `rfq_department_targets` was created twice with conflicting shapes
--     (038 won via CREATE IF NOT EXISTS, lacking department_name/assigned_to/status),
--     so every writer that inserts those columns failed silently. Reconciled here to
--     the full shape (with UNIQUE(rfq_id, department_id) for the ON CONFLICT upserts),
--     preserving existing rows via the standard SQLite table-rebuild pattern.

-- ---- rfq_department_targets: rebuild to canonical shape, preserve data ----
CREATE TABLE IF NOT EXISTS rfq_department_targets_v2 (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL,
  rfq_id TEXT NOT NULL,
  department_id TEXT NOT NULL,
  department_name TEXT,
  assigned_to TEXT,
  target_date TEXT,
  actual_completion_date TEXT,
  status TEXT NOT NULL DEFAULT 'not_started',
  is_mandatory INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(rfq_id, department_id)
);

INSERT OR IGNORE INTO rfq_department_targets_v2 (id, company_id, rfq_id, department_id, target_date)
  SELECT id, company_id, rfq_id, department_id, target_date FROM rfq_department_targets;

DROP TABLE rfq_department_targets;
ALTER TABLE rfq_department_targets_v2 RENAME TO rfq_department_targets;

CREATE INDEX IF NOT EXISTS idx_dept_targets_rfq ON rfq_department_targets(rfq_id, company_id);
CREATE INDEX IF NOT EXISTS idx_dept_targets_dept ON rfq_department_targets(department_id);

-- ---- rfq_department_tasks: create (was missing entirely) ----
CREATE TABLE IF NOT EXISTS rfq_department_tasks (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL,
  rfq_id TEXT NOT NULL,
  department_id TEXT NOT NULL,
  assigned_to TEXT,
  assigned_by TEXT,
  assigned_date TEXT,
  target_date TEXT,
  actual_completion_date TEXT,
  status TEXT NOT NULL DEFAULT 'assigned',
  remarks TEXT,
  rejection_reason TEXT,
  clarification_reason TEXT,
  revision_required INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_rfq_dept_tasks_rfq ON rfq_department_tasks(rfq_id, company_id);
CREATE INDEX IF NOT EXISTS idx_rfq_dept_tasks_dept ON rfq_department_tasks(company_id, department_id);
CREATE INDEX IF NOT EXISTS idx_rfq_dept_tasks_assignee ON rfq_department_tasks(assigned_to);
