-- ═══════════════════════════════════════════════════════════════════════════════
-- Migration 105: Scheduling Constraints (Phase 11.3A)
-- ═══════════════════════════════════════════════════════════════════════════════
--
-- Adds scheduling constraint columns to project_tasks and project-level tracking.
--
-- Constraint Types:
--   none  — Default. Engine calculates freely.
--   MSO   — Must Start On: ES = constraint_date
--   MFO   — Must Finish On: EF = constraint_date
--   SNET  — Start No Earlier Than: ES >= constraint_date (floor)
--   FNLT  — Finish No Later Than: LF <= constraint_date (ceiling)
--
-- Schedule Modes:
--   auto   — Default. Engine calculates dates.
--   manual — User-owned dates; engine reads but does not overwrite.
--
-- Conflict Status:
--   none    — No constraint violation
--   warning — Informational (SNET/FNLT where float reduced)
--   conflict — Dependency forces dates beyond constraint
--
-- Backward Compatibility:
--   All columns have safe defaults. Existing tasks with constraint_type='none'
--   and schedule_mode='auto' behave identically to Phase 11.2.
--
-- ═══════════════════════════════════════════════════════════════════════════════

-- 1. Constraint and schedule mode columns on project_tasks
ALTER TABLE project_tasks ADD COLUMN constraint_type TEXT NOT NULL DEFAULT 'none'
  CHECK(constraint_type IN ('none', 'MSO', 'MFO', 'SNET', 'FNLT'));

ALTER TABLE project_tasks ADD COLUMN constraint_date TEXT;

ALTER TABLE project_tasks ADD COLUMN schedule_mode TEXT NOT NULL DEFAULT 'auto'
  CHECK(schedule_mode IN ('auto', 'manual'));

ALTER TABLE project_tasks ADD COLUMN constraint_conflict_status TEXT NOT NULL DEFAULT 'none'
  CHECK(constraint_conflict_status IN ('none', 'warning', 'conflict'));

ALTER TABLE project_tasks ADD COLUMN constraint_conflict_details TEXT;

-- 2. Project-level constraint conflict tracking
ALTER TABLE projects ADD COLUMN constraint_conflicts_count INTEGER NOT NULL DEFAULT 0;

-- 3. Partial indexes for efficient constraint queries
-- Find all constrained tasks in a project (sparse — most tasks have none)
CREATE INDEX IF NOT EXISTS idx_project_tasks_constraint
  ON project_tasks(project_id, constraint_type)
  WHERE constraint_type != 'none';

-- Find all tasks with active conflicts (sparse — conflicts are exceptional)
CREATE INDEX IF NOT EXISTS idx_project_tasks_conflicts
  ON project_tasks(project_id, constraint_conflict_status)
  WHERE constraint_conflict_status != 'none';

-- Find all manual-mode tasks in a project (sparse — most are auto)
CREATE INDEX IF NOT EXISTS idx_project_tasks_schedule_mode
  ON project_tasks(project_id, schedule_mode)
  WHERE schedule_mode != 'auto';
