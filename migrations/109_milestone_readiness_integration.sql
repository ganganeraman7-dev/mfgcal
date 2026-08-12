-- =============================================================
-- Migration 109: Milestone Readiness Integration (Phase 11E)
-- =============================================================
-- Tracks readiness state transitions for:
--   - Notification deduplication (prevent spam)
--   - Audit trail of readiness changes
--   - State comparison (before vs after)
--
-- Does NOT duplicate any existing table.
-- Uses existing activity_communications + email_queue for notifications.
-- Uses existing project_timeline_events for audit.
-- =============================================================

-- Readiness state snapshots — one row per milestone per project.
-- Updated after each meaningful readiness change.
-- Used for transition detection and notification deduplication.
CREATE TABLE IF NOT EXISTS milestone_readiness_state (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL,
  project_id TEXT NOT NULL,
  milestone_task_id TEXT NOT NULL,
  readiness_percent INTEGER NOT NULL DEFAULT 0,
  is_ready INTEGER NOT NULL DEFAULT 0,
  required_total INTEGER NOT NULL DEFAULT 0,
  required_completed INTEGER NOT NULL DEFAULT 0,
  optional_total INTEGER NOT NULL DEFAULT 0,
  optional_completed INTEGER NOT NULL DEFAULT 0,
  configuration_state TEXT NOT NULL DEFAULT 'not_configured',
  last_notified_at TEXT,
  last_transition_type TEXT,
  last_evaluated_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(company_id, project_id, milestone_task_id),
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
  FOREIGN KEY (milestone_task_id) REFERENCES project_tasks(id) ON DELETE CASCADE
);

-- Index for efficient lookup by project
CREATE INDEX IF NOT EXISTS idx_readiness_state_project
  ON milestone_readiness_state(company_id, project_id);

-- Index for finding milestones that recently changed state
CREATE INDEX IF NOT EXISTS idx_readiness_state_transition
  ON milestone_readiness_state(company_id, last_transition_type, updated_at);
