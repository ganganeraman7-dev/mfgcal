-- Migration 094: Activity Planning & Schedule Management Enhancement
-- Pre-Phase 7.6: Project Activity Planning & Schedule Management
-- Platform: Cloudflare D1 (SQLite)
--
-- Purpose:
--   Enable manual activity creation, subactivity hierarchy, and schedule editing
--   on live projects. Extends existing project_tasks without destructive changes.
--
-- Changes:
--   1. Add parent_task_id to project_tasks (hierarchy/subactivities)
--   2. Add activity_source to project_tasks (template vs manual origin)
--
-- Backward Compatibility:
--   - Both columns are nullable with safe defaults
--   - Existing project_tasks remain unchanged (parent_task_id=NULL, activity_source=NULL)
--   - NULL activity_source on legacy data can be inferred as 'template' where source_milestone_id IS NOT NULL
--   - sort_order already exists for display ordering (no new column needed)
--
-- Non-breaking: All new columns are nullable. Existing data and behavior preserved.

-- ─── 1. Parent Task ID — Subactivity Hierarchy ───────────────────────────────

-- Enables parent-child relationships between activities.
-- Root activities have parent_task_id = NULL.
-- Subactivities reference their parent activity within the SAME project.
-- A subactivity is still a project_task — same table, same schema, same rules.
ALTER TABLE project_tasks ADD COLUMN parent_task_id TEXT REFERENCES project_tasks(id) ON DELETE SET NULL;

-- Index for efficient hierarchy queries (get children of a parent)
CREATE INDEX IF NOT EXISTS idx_project_tasks_parent
    ON project_tasks(parent_task_id)
    WHERE parent_task_id IS NOT NULL;

-- Index for hierarchy within a project (get all children for a project)
CREATE INDEX IF NOT EXISTS idx_project_tasks_hierarchy
    ON project_tasks(project_id, parent_task_id);

-- ─── 2. Activity Source — Template vs Manual Origin ───────────────────────────

-- Distinguishes activities generated from template milestones from manually-created activities.
-- 'template' = generated from project template milestone during Start Project Execution
-- 'manual'   = manually created by a user for a specific project
-- NULL       = legacy data (can be inferred: if source_milestone_id IS NOT NULL → template)
ALTER TABLE project_tasks ADD COLUMN activity_source TEXT CHECK(activity_source IN ('template', 'manual'));

-- Index for filtering by source type
CREATE INDEX IF NOT EXISTS idx_project_tasks_source
    ON project_tasks(project_id, activity_source)
    WHERE activity_source IS NOT NULL;
