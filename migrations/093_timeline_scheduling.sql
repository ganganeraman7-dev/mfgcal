-- Migration 093: Timeline & Scheduling Enhancement
-- Phase 7.4: Timeline, Scheduling, Dependencies, Milestones, and Critical Path
-- Platform: Cloudflare D1 (SQLite)
--
-- Changes:
--   1. Add scheduling metadata to projects (schedule_version, last_scheduled_at)
--   2. Create project_timeline_events table for project/activity event history
--   3. Add is_active column to project_task_dependencies for soft-delete support
--
-- Non-breaking: All new columns are nullable or have defaults. Existing data preserved.

-- ─── 1. Projects — Scheduling Metadata ────────────────────────────────────────

-- Track schedule generation count and last calculation time for cache invalidation
ALTER TABLE projects ADD COLUMN schedule_version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE projects ADD COLUMN last_scheduled_at TEXT;

-- ─── 2. Project Task Dependencies — Soft Delete ───────────────────────────────

-- Allow deactivating dependencies without deleting (for undo/audit trail)
ALTER TABLE project_task_dependencies ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1;

CREATE INDEX IF NOT EXISTS idx_project_deps_active
    ON project_task_dependencies(project_id, is_active);

-- ─── 3. Project Timeline Events — Event History ───────────────────────────────

CREATE TABLE IF NOT EXISTS project_timeline_events (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    project_id TEXT NOT NULL,
    task_id TEXT,
    event_type TEXT NOT NULL CHECK(event_type IN (
        'project_created',
        'project_started',
        'project_completed',
        'project_on_hold',
        'project_cancelled',
        'project_resumed',
        'schedule_generated',
        'schedule_recalculated',
        'task_started',
        'task_completed',
        'task_blocked',
        'task_unblocked',
        'task_status_changed',
        'task_progress_updated',
        'task_assigned',
        'task_reassigned',
        'task_dates_recorded',
        'dependency_added',
        'dependency_removed',
        'dependency_updated',
        'milestone_reached',
        'milestone_missed',
        'milestone_date_changed',
        'comment_added',
        'document_uploaded',
        'document_deleted'
    )),
    event_title TEXT NOT NULL,
    event_description TEXT,
    event_data TEXT,
    performed_by TEXT NOT NULL,
    performed_by_name TEXT,
    performed_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    FOREIGN KEY (task_id) REFERENCES project_tasks(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_timeline_events_project ON project_timeline_events(project_id, performed_at DESC);
CREATE INDEX IF NOT EXISTS idx_timeline_events_company ON project_timeline_events(company_id);
CREATE INDEX IF NOT EXISTS idx_timeline_events_task ON project_timeline_events(task_id) WHERE task_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_timeline_events_type ON project_timeline_events(project_id, event_type);
CREATE INDEX IF NOT EXISTS idx_timeline_events_date ON project_timeline_events(performed_at DESC);
