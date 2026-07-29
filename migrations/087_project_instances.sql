-- Migration 087: Project Instance Generator
-- Phase 6: Tables for instantiated projects from templates
-- Platform: Cloudflare D1 (SQLite)
--
-- NOTE: A legacy "projects" table exists from an older module with different schema
-- (id, user_id, customer_id, name, description, status, created_at, updated_at, company_id).
-- Per Architecture Decision #1: "Evolve existing Projects module into Project Execution".
-- The old table contains only demo/test data (12 rows, most with null company_id).
-- We drop and recreate with the production schema.

-- ─── 1. Projects — Main project instance table ───────────────────────────────

DROP TABLE IF EXISTS projects;

CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    project_number TEXT NOT NULL,
    project_name TEXT NOT NULL,
    description TEXT,
    source_template_id TEXT,
    source_template_version INTEGER,
    calendar_id TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'planning' CHECK(status IN ('planning','active','on_hold','completed','cancelled','archived')),
    planned_start_date TEXT,
    planned_end_date TEXT,
    actual_start_date TEXT,
    actual_end_date TEXT,
    deadline TEXT,
    progress_percentage INTEGER NOT NULL DEFAULT 0 CHECK(progress_percentage >= 0 AND progress_percentage <= 100),
    total_tasks INTEGER NOT NULL DEFAULT 0,
    completed_tasks INTEGER NOT NULL DEFAULT 0,
    is_critical_path_enabled INTEGER NOT NULL DEFAULT 1,
    created_by TEXT NOT NULL,
    updated_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(company_id, project_number),
    FOREIGN KEY (source_template_id) REFERENCES project_templates(id) ON DELETE SET NULL,
    FOREIGN KEY (calendar_id) REFERENCES calendar_master(id)
);

CREATE INDEX IF NOT EXISTS idx_projects_company ON projects(company_id);
CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(company_id, status);
CREATE INDEX IF NOT EXISTS idx_projects_template ON projects(source_template_id);
CREATE INDEX IF NOT EXISTS idx_projects_calendar ON projects(calendar_id);
CREATE INDEX IF NOT EXISTS idx_projects_number ON projects(project_number);
CREATE INDEX IF NOT EXISTS idx_projects_dates ON projects(company_id, planned_start_date, planned_end_date);

-- ─── 2. Project Tasks — Instantiated tasks/milestones ─────────────────────────

CREATE TABLE IF NOT EXISTS project_tasks (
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
    status TEXT NOT NULL DEFAULT 'not_started' CHECK(status IN ('not_started','in_progress','completed','skipped','blocked')),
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
    UNIQUE(project_id, task_code),
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    FOREIGN KEY (source_milestone_id) REFERENCES project_template_milestones(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_project_tasks_project ON project_tasks(project_id);
CREATE INDEX IF NOT EXISTS idx_project_tasks_company ON project_tasks(company_id);
CREATE INDEX IF NOT EXISTS idx_project_tasks_status ON project_tasks(project_id, status);
CREATE INDEX IF NOT EXISTS idx_project_tasks_critical ON project_tasks(project_id, is_critical);
CREATE INDEX IF NOT EXISTS idx_project_tasks_dates ON project_tasks(project_id, planned_start, planned_finish);
CREATE INDEX IF NOT EXISTS idx_project_tasks_sequence ON project_tasks(project_id, sequence_no);

-- ─── 3. Project Task Dependencies — Instantiated dependencies ─────────────────

CREATE TABLE IF NOT EXISTS project_task_dependencies (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    project_id TEXT NOT NULL,
    predecessor_task_id TEXT NOT NULL,
    successor_task_id TEXT NOT NULL,
    dependency_type TEXT NOT NULL CHECK(dependency_type IN ('FS','SS','FF','SF')),
    lag_days INTEGER NOT NULL DEFAULT 0,
    source_dependency_id TEXT,
    created_by TEXT NOT NULL,
    updated_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(project_id, predecessor_task_id, successor_task_id),
    CHECK(predecessor_task_id != successor_task_id),
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    FOREIGN KEY (predecessor_task_id) REFERENCES project_tasks(id) ON DELETE CASCADE,
    FOREIGN KEY (successor_task_id) REFERENCES project_tasks(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_project_deps_project ON project_task_dependencies(project_id);
CREATE INDEX IF NOT EXISTS idx_project_deps_company ON project_task_dependencies(company_id);
CREATE INDEX IF NOT EXISTS idx_project_deps_predecessor ON project_task_dependencies(predecessor_task_id);
CREATE INDEX IF NOT EXISTS idx_project_deps_successor ON project_task_dependencies(successor_task_id);

-- ─── 4. Project Milestones — Key milestone dates (summary level) ──────────────

CREATE TABLE IF NOT EXISTS project_milestones (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    project_id TEXT NOT NULL,
    task_id TEXT NOT NULL,
    milestone_name TEXT NOT NULL,
    planned_date TEXT,
    actual_date TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','reached','missed','skipped')),
    is_critical INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    FOREIGN KEY (task_id) REFERENCES project_tasks(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_project_milestones_project ON project_milestones(project_id);
CREATE INDEX IF NOT EXISTS idx_project_milestones_company ON project_milestones(company_id);
CREATE INDEX IF NOT EXISTS idx_project_milestones_status ON project_milestones(project_id, status);

-- ─── 5. Project Number Sequences — Auto-incrementing per company per year ─────

CREATE TABLE IF NOT EXISTS project_number_sequences (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    year INTEGER NOT NULL,
    last_number INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(company_id, year)
);

CREATE INDEX IF NOT EXISTS idx_project_number_seq_company ON project_number_sequences(company_id, year);
