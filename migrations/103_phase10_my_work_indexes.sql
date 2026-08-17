-- Migration 103: Phase 10 — Unified My Work Performance Indexes
-- All indexes are additive. No table modifications.
-- Date: 2026-08-07

-- project_tasks: User assignment + active status lookup
-- Powers: 'My Activities' query — tasks assigned to me that need action
CREATE INDEX IF NOT EXISTS idx_project_tasks_assigned_user_active
  ON project_tasks(company_id, assigned_user_id, status)
  WHERE status IN ('not_started', 'in_progress', 'submitted', 'blocked');

-- project_tasks: Department assignment + active status lookup
-- Powers: 'Department Activities' query for department heads
CREATE INDEX IF NOT EXISTS idx_project_tasks_assigned_dept_active
  ON project_tasks(company_id, assigned_department_id, status)
  WHERE status IN ('not_started', 'in_progress', 'submitted', 'blocked');

-- project_tasks: Due date lookup for overdue/due-today calculation
-- Powers: 'Overdue' and 'Due Today' badges across all users
CREATE INDEX IF NOT EXISTS idx_project_tasks_company_planned_finish
  ON project_tasks(company_id, planned_finish)
  WHERE status IN ('not_started', 'in_progress', 'submitted');

-- project_tasks: Priority + status for sorting
-- Powers: Priority-based sorting within My Work
CREATE INDEX IF NOT EXISTS idx_project_tasks_priority_status
  ON project_tasks(company_id, priority, status);
