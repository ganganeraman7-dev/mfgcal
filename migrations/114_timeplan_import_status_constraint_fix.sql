-- ═══════════════════════════════════════════════════════════════════════════════
-- Migration 114: Timeplan Import Status Constraint Fix
-- ═══════════════════════════════════════════════════════════════════════════════
--
-- Problem:
--   Migration 111 created timeplan_imports with a column-level CHECK constraint:
--     CHECK(status IN ('uploaded','analyzing','mapping_required','validating',
--                      'ready','importing','completed','failed','rolled_back'))
--
--   Migrations 112 and 113 attempted to extend this via BEFORE INSERT/UPDATE
--   triggers to allow new status values ('transforming', 'preview_ready',
--   'reconciling', etc.). However, SQLite column-level CHECK constraints
--   CANNOT be relaxed by triggers — the CHECK fires after triggers and will
--   still reject values not in the original set.
--
-- Fix:
--   Since SQLite does not support ALTER COLUMN, we must recreate the table
--   with the correct extended CHECK constraint covering all 17 status values.
--
-- Strategy:
--   1. Create timeplan_imports_new with full schema + corrected CHECK
--   2. Copy all data from timeplan_imports
--   3. Drop old table
--   4. Rename new table to timeplan_imports
--   5. Recreate all indexes (from migrations 111, 112, 113)
--   6. Drop and recreate triggers as defense-in-depth
--
-- Backward Compatibility:
--   Data is fully preserved. All columns from migrations 111, 112, 113 are
--   included. Indexes are recreated. Triggers are recreated with full value set.
-- ═══════════════════════════════════════════════════════════════════════════════

-- ─── 1. Create new table with corrected CHECK constraint ─────────────────────

CREATE TABLE timeplan_imports_new (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  import_number INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'uploaded'
    CHECK(status IN (
      'uploaded','analyzing','mapping_required','transforming','validating',
      'preview_ready','ready','importing','completed','failed','rolled_back',
      'reconciling','reconciliation_ready','reconciliation_confirmed',
      'updating','update_completed','update_failed'
    )),
  source_format TEXT NOT NULL
    CHECK(source_format IN ('excel','microsoft_project_mpp','microsoft_project_xml')),
  original_file_name TEXT NOT NULL,
  original_file_size INTEGER NOT NULL,
  storage_key TEXT NOT NULL,
  profile_id TEXT,
  uploaded_by TEXT NOT NULL,
  uploaded_at TEXT NOT NULL DEFAULT (datetime('now')),

  -- Analysis results
  records_detected INTEGER NOT NULL DEFAULT 0,
  tasks_detected INTEGER NOT NULL DEFAULT 0,
  milestones_detected INTEGER NOT NULL DEFAULT 0,
  dependencies_detected INTEGER NOT NULL DEFAULT 0,

  -- Import results
  records_created INTEGER NOT NULL DEFAULT 0,
  records_updated INTEGER NOT NULL DEFAULT 0,
  records_skipped INTEGER NOT NULL DEFAULT 0,
  warning_count INTEGER NOT NULL DEFAULT 0,
  error_count INTEGER NOT NULL DEFAULT 0,

  -- Completion
  completed_at TEXT,
  failure_reason TEXT,

  -- Canonical model snapshot (JSON, for preview regeneration)
  canonical_snapshot TEXT,
  -- Mapping state (JSON, for Excel column mapping persistence)
  mapping_state TEXT,

  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),

  -- Added in migration 112 (TPI-5)
  validation_result TEXT,
  transformed_snapshot TEXT,

  -- Added in migration 113 (TPI-7)
  reconciliation_snapshot TEXT,
  reconciliation_summary TEXT,
  reconciliation_status TEXT,
  reconciliation_confirmed_at TEXT,
  reconciliation_applied_at TEXT
);

-- ─── 2. Copy all data from old table ────────────────────────────────────────

INSERT INTO timeplan_imports_new (
  id, company_id, project_id, import_number, status, source_format,
  original_file_name, original_file_size, storage_key, profile_id,
  uploaded_by, uploaded_at,
  records_detected, tasks_detected, milestones_detected, dependencies_detected,
  records_created, records_updated, records_skipped, warning_count, error_count,
  completed_at, failure_reason, canonical_snapshot, mapping_state,
  created_at, updated_at,
  validation_result, transformed_snapshot,
  reconciliation_snapshot, reconciliation_summary, reconciliation_status,
  reconciliation_confirmed_at, reconciliation_applied_at
)
SELECT
  id, company_id, project_id, import_number, status, source_format,
  original_file_name, original_file_size, storage_key, profile_id,
  uploaded_by, uploaded_at,
  records_detected, tasks_detected, milestones_detected, dependencies_detected,
  records_created, records_updated, records_skipped, warning_count, error_count,
  completed_at, failure_reason, canonical_snapshot, mapping_state,
  created_at, updated_at,
  validation_result, transformed_snapshot,
  reconciliation_snapshot, reconciliation_summary, reconciliation_status,
  reconciliation_confirmed_at, reconciliation_applied_at
FROM timeplan_imports;

-- ─── 3. Drop old table ──────────────────────────────────────────────────────

DROP TABLE timeplan_imports;

-- ─── 4. Rename new table ────────────────────────────────────────────────────

ALTER TABLE timeplan_imports_new RENAME TO timeplan_imports;

-- ─── 5. Recreate all indexes ────────────────────────────────────────────────

-- From migration 111
CREATE INDEX idx_timeplan_imports_company ON timeplan_imports(company_id);
CREATE INDEX idx_timeplan_imports_project ON timeplan_imports(project_id);
CREATE INDEX idx_timeplan_imports_status ON timeplan_imports(company_id, status);
CREATE INDEX idx_timeplan_imports_uploaded_by ON timeplan_imports(uploaded_by);
CREATE UNIQUE INDEX idx_timeplan_imports_project_number ON timeplan_imports(project_id, import_number);

-- From migration 113
CREATE INDEX idx_timeplan_imports_reconciliation
  ON timeplan_imports(project_id, source_format, status)
  WHERE reconciliation_snapshot IS NOT NULL;

-- ─── 6. Drop and recreate triggers (defense-in-depth) ───────────────────────

-- Drop old status triggers from migrations 112/113
DROP TRIGGER IF EXISTS trg_validate_import_status_on_insert;
DROP TRIGGER IF EXISTS trg_validate_import_status_on_update;

-- Recreate with full status set (defense-in-depth — CHECK constraint is authoritative)
CREATE TRIGGER trg_validate_import_status_on_insert
  BEFORE INSERT ON timeplan_imports
  WHEN NEW.status NOT IN (
    'uploaded','analyzing','mapping_required','transforming','validating',
    'preview_ready','ready','importing','completed','failed','rolled_back',
    'reconciling','reconciliation_ready','reconciliation_confirmed',
    'updating','update_completed','update_failed'
  )
BEGIN
  SELECT RAISE(ABORT, 'Invalid timeplan_imports.status value');
END;

CREATE TRIGGER trg_validate_import_status_on_update
  BEFORE UPDATE OF status ON timeplan_imports
  WHEN NEW.status NOT IN (
    'uploaded','analyzing','mapping_required','transforming','validating',
    'preview_ready','ready','importing','completed','failed','rolled_back',
    'reconciling','reconciliation_ready','reconciliation_confirmed',
    'updating','update_completed','update_failed'
  )
BEGIN
  SELECT RAISE(ABORT, 'Invalid timeplan_imports.status value');
END;

-- Drop and recreate activity_source triggers from migration 111
-- (they reference project_tasks which is unaffected, but we recreate for consistency)
DROP TRIGGER IF EXISTS trg_validate_activity_source_on_insert;
DROP TRIGGER IF EXISTS trg_validate_activity_source_on_update;

CREATE TRIGGER trg_validate_activity_source_on_insert
  BEFORE INSERT ON project_tasks
  WHEN NEW.activity_source IS NOT NULL
    AND NEW.activity_source NOT IN ('template', 'manual', 'imported')
BEGIN
  SELECT RAISE(ABORT, 'Invalid activity_source value. Must be template, manual, or imported.');
END;

CREATE TRIGGER trg_validate_activity_source_on_update
  BEFORE UPDATE OF activity_source ON project_tasks
  WHEN NEW.activity_source IS NOT NULL
    AND NEW.activity_source NOT IN ('template', 'manual', 'imported')
BEGIN
  SELECT RAISE(ABORT, 'Invalid activity_source value. Must be template, manual, or imported.');
END;
