-- Migration 118: Add 'submitted' to project_tasks.status CHECK constraint
-- Date: 2026-08-24
-- Phase: 9.1 fix — The 'submitted' status was added at the application layer
-- (STATUS_TRANSITIONS map) but the DB CHECK constraint was never updated.
--
-- SQLite cannot ALTER CHECK constraints. Must recreate table.
-- Using PRAGMA foreign_keys = OFF to avoid FK validation during recreation.

PRAGMA foreign_keys = OFF;

-- Step 1: Rename existing table
ALTER TABLE project_tasks RENAME TO project_tasks_old;

-- Step 2: Recreate with 'submitted' in the CHECK constraint
CREATE TABLE project_tasks (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    project_id TEXT NOT NULL,
    source_milestone_id TEXT,
    task_code TEXT NOT NULL,
    task_name TEXT NOT NULL,
    description TEXT,
    sequence_no INTEGER NOT NULL,
    sort_order INTEGER NOT NULL,
    category TEXT,
    is_required INTEGER NOT NULL DEFAULT 1,
    is_milestone INTEGER NOT NULL DEFAULT 0,
    estimated_duration_days INTEGER NOT NULL DEFAULT 0,
    planned_start TEXT,
    planned_finish TEXT,
    actual_start TEXT,
    actual_finish TEXT,
    status TEXT NOT NULL DEFAULT 'not_started' CHECK(status IN ('not_started','in_progress','submitted','completed','skipped','blocked')),
    is_critical INTEGER NOT NULL DEFAULT 0,
    total_float INTEGER NOT NULL DEFAULT 0,
    free_float INTEGER NOT NULL DEFAULT 0,
    early_start_offset INTEGER NOT NULL DEFAULT 0,
    early_finish_offset INTEGER NOT NULL DEFAULT 0,
    late_start_offset INTEGER NOT NULL DEFAULT 0,
    late_finish_offset INTEGER NOT NULL DEFAULT 0,
    created_by TEXT NOT NULL,
    updated_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    assigned_department TEXT,
    assigned_user_id TEXT,
    progress_percentage INTEGER NOT NULL DEFAULT 0 CHECK(progress_percentage >= 0 AND progress_percentage <= 100),
    priority TEXT NOT NULL DEFAULT 'medium' CHECK(priority IN ('low','medium','high','critical')),
    notes TEXT,
    assignment_source TEXT CHECK(assignment_source IN ('auto', 'manual')),
    assignment_status TEXT CHECK(assignment_status IN ('assigned', 'unassigned', 'reassigned')),
    assigned_department_id TEXT REFERENCES departments(id) ON DELETE SET NULL,
    parent_task_id TEXT REFERENCES project_tasks(id) ON DELETE SET NULL,
    activity_source TEXT CHECK(activity_source IN ('template', 'manual')),
    notify_assignee INTEGER DEFAULT NULL,
    reminder_before_due_days INTEGER DEFAULT NULL,
    escalation_after_due_days INTEGER DEFAULT NULL,
    requires_approval INTEGER NOT NULL DEFAULT 0,
    approval_department_id TEXT REFERENCES departments(id) ON DELETE SET NULL,
    constraint_type TEXT NOT NULL DEFAULT 'none' CHECK(constraint_type IN ('none', 'MSO', 'MFO', 'SNET', 'FNLT')),
    constraint_date TEXT,
    schedule_mode TEXT NOT NULL DEFAULT 'auto' CHECK(schedule_mode IN ('auto', 'manual')),
    constraint_conflict_status TEXT NOT NULL DEFAULT 'none' CHECK(constraint_conflict_status IN ('none', 'warning', 'conflict')),
    constraint_conflict_details TEXT,
    baseline_start TEXT,
    baseline_finish TEXT,
    baseline_duration INTEGER,
    is_archived INTEGER DEFAULT 0,
    external_source TEXT,
    external_task_id TEXT,
    import_id TEXT REFERENCES timeplan_imports(id) ON DELETE SET NULL,
    approval_user_id TEXT,
    UNIQUE(project_id, task_code),
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    FOREIGN KEY (source_milestone_id) REFERENCES project_template_milestones(id) ON DELETE SET NULL
);

-- Step 3: Copy all data
INSERT INTO project_tasks SELECT * FROM project_tasks_old;

-- Step 4: Drop old table
DROP TABLE project_tasks_old;

-- Step 5: Recreate indexes
CREATE INDEX IF NOT EXISTS idx_project_tasks_project ON project_tasks(project_id);
CREATE INDEX IF NOT EXISTS idx_project_tasks_company ON project_tasks(company_id);
CREATE INDEX IF NOT EXISTS idx_project_tasks_status ON project_tasks(status);
CREATE INDEX IF NOT EXISTS idx_project_tasks_assigned_user ON project_tasks(assigned_user_id);
CREATE INDEX IF NOT EXISTS idx_project_tasks_assigned_dept ON project_tasks(assigned_department_id);
CREATE INDEX IF NOT EXISTS idx_project_tasks_project_status ON project_tasks(project_id, status);
CREATE INDEX IF NOT EXISTS idx_project_tasks_company_status ON project_tasks(company_id, status);
CREATE INDEX IF NOT EXISTS idx_project_tasks_approval_user ON project_tasks(approval_user_id) WHERE approval_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_project_tasks_import ON project_tasks(import_id) WHERE import_id IS NOT NULL;

PRAGMA foreign_keys = ON;
