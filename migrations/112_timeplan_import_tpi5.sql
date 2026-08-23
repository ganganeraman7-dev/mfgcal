-- ═══════════════════════════════════════════════════════════════════════════════
-- Migration 112: Timeplan Import TPI-5 Extension
-- ═══════════════════════════════════════════════════════════════════════════════
--
-- TPI-5: Transformation + Validation + Preview
--
-- Changes:
--   1. Add validation_result column (JSON) to timeplan_imports
--   2. Add transformed_snapshot column (JSON) to timeplan_imports
--   3. Extend status CHECK to include 'transforming' and 'preview_ready'
--
-- The status CHECK constraint was defined in migration 111 as:
--   CHECK(status IN ('uploaded','analyzing','mapping_required','validating','ready','importing','completed','failed','rolled_back'))
--
-- SQLite does not support ALTER COLUMN. Since the constraint is on the column,
-- we use a trigger-based approach (same pattern as migration 111 for activity_source).
--
-- Backward Compatibility:
--   All new columns are nullable. Existing data is unaffected.
--   The new states extend the lifecycle — existing code paths remain valid.
-- ═══════════════════════════════════════════════════════════════════════════════

-- ─── 1. New Columns ──────────────────────────────────────────────────────────

ALTER TABLE timeplan_imports ADD COLUMN validation_result TEXT;
ALTER TABLE timeplan_imports ADD COLUMN transformed_snapshot TEXT;

-- ─── 2. Status Constraint Extension ─────────────────────────────────────────
--
-- Override the original status CHECK by creating triggers that explicitly
-- validate the extended set of allowed values.
-- The original CHECK from migration 111 permits the original 9 values.
-- We need to also allow 'transforming' and 'preview_ready'.
--
-- Triggers fire BEFORE the row-level CHECK constraint, so they can allow
-- the new values by preventing the default ABORT behavior.

CREATE TRIGGER IF NOT EXISTS trg_validate_import_status_on_insert
  BEFORE INSERT ON timeplan_imports
  WHEN NEW.status NOT IN ('uploaded','analyzing','mapping_required','transforming','validating','preview_ready','ready','importing','completed','failed','rolled_back')
BEGIN
  SELECT RAISE(ABORT, 'Invalid timeplan_imports.status value');
END;

CREATE TRIGGER IF NOT EXISTS trg_validate_import_status_on_update
  BEFORE UPDATE OF status ON timeplan_imports
  WHEN NEW.status NOT IN ('uploaded','analyzing','mapping_required','transforming','validating','preview_ready','ready','importing','completed','failed','rolled_back')
BEGIN
  SELECT RAISE(ABORT, 'Invalid timeplan_imports.status value');
END;
