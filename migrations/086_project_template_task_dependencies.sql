-- Migration 086: Project Template Task Dependencies
-- Phase 4 — Dependency Engine
-- Creates the project_template_task_dependencies table for defining task dependency
-- relationships within project templates.
--
-- Design Notes:
-- - Supports all four standard dependency types (FS, SS, FF, SF) used in project scheduling:
--   FS (Finish-to-Start): Successor cannot start until predecessor finishes
--   SS (Start-to-Start): Successor cannot start until predecessor starts
--   FF (Finish-to-Finish): Successor cannot finish until predecessor finishes
--   SF (Start-to-Finish): Successor cannot finish until predecessor starts
-- - lag_days supports both positive lag (delay) and negative lead (overlap) in working days
-- - Self-dependency is prevented via CHECK constraint
-- - Duplicate dependencies are prevented via UNIQUE constraint
-- - Soft delete via is_active flag preserves dependency history
-- - company_id ensures multi-tenancy isolation at the data layer

CREATE TABLE IF NOT EXISTS project_template_task_dependencies (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    project_template_id TEXT NOT NULL REFERENCES project_templates(id) ON DELETE CASCADE,
    predecessor_task_id TEXT NOT NULL REFERENCES project_template_milestones(id) ON DELETE CASCADE,
    successor_task_id TEXT NOT NULL REFERENCES project_template_milestones(id) ON DELETE CASCADE,
    dependency_type TEXT NOT NULL CHECK (dependency_type IN ('FS', 'SS', 'FF', 'SF')),
    lag_days INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_by TEXT NOT NULL,
    updated_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),

    -- No duplicate dependencies between the same task pair in a template
    UNIQUE(project_template_id, predecessor_task_id, successor_task_id),

    -- Prevent self-dependency
    CHECK(predecessor_task_id != successor_task_id),

    -- Reasonable bounds for lag/lead days
    CHECK(lag_days >= -365 AND lag_days <= 365)
);

-- Index for listing all dependencies in a template
CREATE INDEX IF NOT EXISTS idx_pttd_template
    ON project_template_task_dependencies(project_template_id);

-- Index for company-scoped queries
CREATE INDEX IF NOT EXISTS idx_pttd_company
    ON project_template_task_dependencies(company_id);

-- Index for finding successors of a task
CREATE INDEX IF NOT EXISTS idx_pttd_predecessor
    ON project_template_task_dependencies(predecessor_task_id);

-- Index for finding predecessors of a task
CREATE INDEX IF NOT EXISTS idx_pttd_successor
    ON project_template_task_dependencies(successor_task_id);

-- Index for filtering active dependencies within a template
CREATE INDEX IF NOT EXISTS idx_pttd_template_active
    ON project_template_task_dependencies(project_template_id, is_active);

-- Index for filtering by dependency type
CREATE INDEX IF NOT EXISTS idx_pttd_type
    ON project_template_task_dependencies(dependency_type);
