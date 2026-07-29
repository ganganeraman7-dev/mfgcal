-- Migration 088: Activity Execution Columns
-- Phase 7.2: Project Activities & Execution
-- Platform: Cloudflare D1 (SQLite)
--
-- Adds columns required for activity execution workflow:
--   - Assignment tracking (department, user)
--   - Progress tracking (percentage)
--   - Priority classification
--   - Notes for execution context

-- ─── 1. Add assignment columns to project_tasks ───────────────────────────────

ALTER TABLE project_tasks ADD COLUMN assigned_department TEXT;
ALTER TABLE project_tasks ADD COLUMN assigned_user_id TEXT;
ALTER TABLE project_tasks ADD COLUMN progress_percentage INTEGER NOT NULL DEFAULT 0 CHECK(progress_percentage >= 0 AND progress_percentage <= 100);
ALTER TABLE project_tasks ADD COLUMN priority TEXT NOT NULL DEFAULT 'medium' CHECK(priority IN ('low','medium','high','critical'));
ALTER TABLE project_tasks ADD COLUMN notes TEXT;

-- ─── 2. Indexes for activity execution queries ────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_project_tasks_department ON project_tasks(project_id, assigned_department);
CREATE INDEX IF NOT EXISTS idx_project_tasks_user ON project_tasks(project_id, assigned_user_id);
CREATE INDEX IF NOT EXISTS idx_project_tasks_priority ON project_tasks(project_id, priority);
CREATE INDEX IF NOT EXISTS idx_project_tasks_progress ON project_tasks(project_id, progress_percentage);
