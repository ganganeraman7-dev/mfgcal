-- Migration 092: Activity Ownership Enhancement
-- Prerequisite for Phase 7.4 (Timeline & Milestones)
-- Purpose: Establish departmental ownership of every activity in project execution.
--
-- Changes:
--   1. Add ownership columns to project_tasks (assignment_source, assignment_status, assigned_department_id FK)
--   2. Create activity_assignment_history table for audit trail
--
-- Platform: Cloudflare D1 (SQLite)
-- Non-breaking: All new columns are nullable or have defaults. Existing data preserved.

-- ─── 1. Project Tasks — Ownership Columns ─────────────────────────────────────

-- Assignment source: how was this activity assigned?
-- 'auto' = assigned by the auto-assignment engine during project execution start
-- 'manual' = manually assigned or reassigned by a project manager
-- NULL = not yet assigned (legacy data)
ALTER TABLE project_tasks ADD COLUMN assignment_source TEXT CHECK(assignment_source IN ('auto', 'manual'));

-- Assignment status: current ownership state
-- 'assigned' = has a valid assigned user
-- 'unassigned' = no user assigned (department may exist but no user match)
-- 'reassigned' = was previously assigned to someone else
-- NULL for legacy rows that predate this migration
ALTER TABLE project_tasks ADD COLUMN assignment_status TEXT CHECK(assignment_status IN ('assigned', 'unassigned', 'reassigned'));

-- Foreign key to departments table for the responsible department (normalized)
-- This complements the existing assigned_department TEXT column (denormalized name)
ALTER TABLE project_tasks ADD COLUMN assigned_department_id TEXT REFERENCES departments(id) ON DELETE SET NULL;

-- Index for querying by assignment status (find unassigned activities)
CREATE INDEX IF NOT EXISTS idx_project_tasks_assignment_status
    ON project_tasks(project_id, assignment_status)
    WHERE assignment_status IS NOT NULL;

-- Index for querying by department_id (department workload queries)
CREATE INDEX IF NOT EXISTS idx_project_tasks_dept_id
    ON project_tasks(assigned_department_id)
    WHERE assigned_department_id IS NOT NULL;

-- ─── 2. Activity Assignment History — Audit Trail ─────────────────────────────

CREATE TABLE IF NOT EXISTS activity_assignment_history (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    project_id TEXT NOT NULL,
    task_id TEXT NOT NULL,
    action TEXT NOT NULL CHECK(action IN ('auto_assigned', 'manual_assigned', 'reassigned', 'unassigned', 'department_changed')),
    from_department_id TEXT,
    to_department_id TEXT,
    from_department_name TEXT,
    to_department_name TEXT,
    from_user_id TEXT,
    to_user_id TEXT,
    from_user_name TEXT,
    to_user_name TEXT,
    reason TEXT,
    performed_by TEXT NOT NULL,
    performed_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    FOREIGN KEY (task_id) REFERENCES project_tasks(id) ON DELETE CASCADE,
    FOREIGN KEY (from_department_id) REFERENCES departments(id) ON DELETE SET NULL,
    FOREIGN KEY (to_department_id) REFERENCES departments(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_assignment_history_task ON activity_assignment_history(task_id);
CREATE INDEX IF NOT EXISTS idx_assignment_history_project ON activity_assignment_history(project_id);
CREATE INDEX IF NOT EXISTS idx_assignment_history_company ON activity_assignment_history(company_id);
CREATE INDEX IF NOT EXISTS idx_assignment_history_performed ON activity_assignment_history(performed_at);
CREATE INDEX IF NOT EXISTS idx_assignment_history_to_user ON activity_assignment_history(to_user_id)
    WHERE to_user_id IS NOT NULL;
