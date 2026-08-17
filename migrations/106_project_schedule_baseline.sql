-- ═══════════════════════════════════════════════════════════════════════════════
-- Migration 106: Project Schedule Baseline (Phase 11.3C-3)
-- ═══════════════════════════════════════════════════════════════════════════════
--
-- Adds baseline columns to project_tasks and projects for schedule baseline.
--
-- A baseline is a point-in-time snapshot of the approved planned schedule:
--   baseline_start  = planned_start at baseline time
--   baseline_finish = planned_finish at baseline time
--   baseline_duration = estimated_duration_days at baseline time
--
-- Design:
--   - Single baseline per project (no versioning in v1)
--   - Baseline fields are NEVER modified by the scheduling engine
--   - NULL means "not baselined" (default for all existing tasks)
--   - Activities created after baseline have NULL baseline fields ("Not in baseline")
--
-- Backward Compatibility:
--   All columns are nullable or have safe defaults.
--   Existing tasks behave identically — baseline_* = NULL has no effect.
--
-- ═══════════════════════════════════════════════════════════════════════════════

-- 1. Baseline columns on project_tasks (per-task snapshot)
ALTER TABLE project_tasks ADD COLUMN baseline_start TEXT;
ALTER TABLE project_tasks ADD COLUMN baseline_finish TEXT;
ALTER TABLE project_tasks ADD COLUMN baseline_duration INTEGER;

-- 2. Project-level baseline metadata
ALTER TABLE projects ADD COLUMN baseline_set_at TEXT;
ALTER TABLE projects ADD COLUMN baseline_set_by TEXT;
ALTER TABLE projects ADD COLUMN has_baseline INTEGER NOT NULL DEFAULT 0;

-- 3. Partial index for baseline queries (find tasks with baseline in a project)
CREATE INDEX IF NOT EXISTS idx_project_tasks_baseline
  ON project_tasks(project_id, baseline_start)
  WHERE baseline_start IS NOT NULL;
