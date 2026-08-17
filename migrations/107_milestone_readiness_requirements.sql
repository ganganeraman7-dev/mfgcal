-- Migration 107: Milestone Readiness Requirements
-- Phase 11A: Foundation for milestone readiness tracking
--
-- This table defines which tasks (activities) must be completed/approved/evidence-submitted
-- BEFORE a milestone can be considered "ready". This is SEPARATE from scheduling dependencies
-- (project_task_dependencies), which define temporal ordering (FS/SS/FF/SF).
--
-- Milestone Readiness = "What must be done before this milestone is considered achieved?"
-- Scheduling Dependencies = "What temporal order must tasks execute in?"

CREATE TABLE IF NOT EXISTS milestone_readiness_requirements (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  milestone_task_id TEXT NOT NULL REFERENCES project_tasks(id) ON DELETE CASCADE,
  required_task_id TEXT NOT NULL REFERENCES project_tasks(id) ON DELETE CASCADE,
  requirement_type TEXT NOT NULL DEFAULT 'required' CHECK(requirement_type IN ('required', 'optional')),
  completion_criteria TEXT NOT NULL DEFAULT 'completed' CHECK(completion_criteria IN ('completed', 'approved', 'evidence_submitted')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(project_id, milestone_task_id, required_task_id)
);

-- Index: company isolation
CREATE INDEX IF NOT EXISTS idx_milestone_readiness_req_company
  ON milestone_readiness_requirements(company_id);

-- Index: by project
CREATE INDEX IF NOT EXISTS idx_milestone_readiness_req_project
  ON milestone_readiness_requirements(project_id);

-- Index: by milestone task (find all requirements for a milestone)
CREATE INDEX IF NOT EXISTS idx_milestone_readiness_req_milestone
  ON milestone_readiness_requirements(milestone_task_id);

-- Index: by required task (find all milestones that depend on a task)
CREATE INDEX IF NOT EXISTS idx_milestone_readiness_req_task
  ON milestone_readiness_requirements(required_task_id);

-- Index: compound for active requirements listing
CREATE INDEX IF NOT EXISTS idx_milestone_readiness_req_project_milestone_active
  ON milestone_readiness_requirements(project_id, milestone_task_id, is_active);
