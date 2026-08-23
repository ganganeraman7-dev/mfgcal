-- ═══════════════════════════════════════════════════════════════════════════════
-- Migration 113: Timeplan Import TPI-7 Reconciliation Extension
-- ═══════════════════════════════════════════════════════════════════════════════
--
-- TPI-7: Reconciliation / Update Existing Timeplans
--
-- Changes:
--   1. Add reconciliation_snapshot column (JSON) to timeplan_imports
--   2. Add reconciliation_summary column (JSON) to timeplan_imports
--   3. Add reconciliation_status column to timeplan_imports
--   4. Add reconciliation_confirmed_at column to timeplan_imports
--   5. Add reconciliation_applied_at column to timeplan_imports
--   6. Extend status CHECK to include reconciliation states
--
-- New States:
--   'reconciling'              — Computing reconciliation result
--   'reconciliation_ready'     — Result available for user review
--   'reconciliation_confirmed' — User confirmed the change set
--   'updating'                 — Applying reconciliation atomically
--   'update_completed'         — Reconciliation successfully applied
--   'update_failed'            — Reconciliation application failed
--
-- Backward Compatibility:
--   All new columns are nullable. Existing data is unaffected.
--   New states extend the lifecycle — existing code paths remain valid.
--   Completed imports can now optionally enter the reconciliation flow.
--
-- Company Isolation:
--   No new tables — reuses existing timeplan_imports with its indexes.
-- ═══════════════════════════════════════════════════════════════════════════════

-- ─── 1. New Columns (idempotent — skip if already applied) ───────────────────

-- D1/SQLite does not support IF NOT EXISTS for ALTER TABLE ADD COLUMN.
-- These columns were partially applied in a prior run. The triggers and index
-- below are the remaining items. If columns already exist, this is a no-op
-- (handled by marking migration as applied after triggers succeed).

-- Columns already exist in production from partial apply:
-- ALTER TABLE timeplan_imports ADD COLUMN reconciliation_snapshot TEXT;
-- ALTER TABLE timeplan_imports ADD COLUMN reconciliation_summary TEXT;
-- ALTER TABLE timeplan_imports ADD COLUMN reconciliation_status TEXT;
-- ALTER TABLE timeplan_imports ADD COLUMN reconciliation_confirmed_at TEXT;
-- ALTER TABLE timeplan_imports ADD COLUMN reconciliation_applied_at TEXT;

-- ─── 2. Status Constraint Extension ─────────────────────────────────────────
--
-- Extend the existing status trigger to allow reconciliation states.
-- Drop the previous TPI-5 triggers and create new ones that include all states.

DROP TRIGGER IF EXISTS trg_validate_import_status_on_insert;
DROP TRIGGER IF EXISTS trg_validate_import_status_on_update;

CREATE TRIGGER IF NOT EXISTS trg_validate_import_status_on_insert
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

CREATE TRIGGER IF NOT EXISTS trg_validate_import_status_on_update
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

-- ─── 3. Index for reconciliation queries ─────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_timeplan_imports_reconciliation
  ON timeplan_imports(project_id, source_format, status)
  WHERE reconciliation_snapshot IS NOT NULL;
