-- Migration 091: Project-First Architecture Refactor
-- Purpose: Make Project the master business entity.
-- Changes:
--   1. Add customer_id to projects table
--   2. Add responsible_department, responsible_role, auto_assign fields to project_template_milestones
--   3. Add project_id to notifications table
--   4. Backfill customer_id from linked RFQs
-- Platform: Cloudflare D1 (SQLite)
-- Non-breaking: All new columns are nullable or have defaults

-- ─── 1. Projects — Add customer_id ───────────────────────────────────────────

ALTER TABLE projects ADD COLUMN customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_projects_customer ON projects(customer_id);

-- ─── 2. Project Template Milestones — Responsible Department Enhancement ──────

-- Required: Which department is responsible for this activity
ALTER TABLE project_template_milestones ADD COLUMN responsible_department_id TEXT REFERENCES departments(id) ON DELETE SET NULL;

-- Optional: Which role within the department
ALTER TABLE project_template_milestones ADD COLUMN responsible_role TEXT;

-- Auto-assignment flag (default: enabled)
ALTER TABLE project_template_milestones ADD COLUMN auto_assign INTEGER NOT NULL DEFAULT 1;

-- Future notification fields (data model only — engine not yet implemented)
ALTER TABLE project_template_milestones ADD COLUMN notify_assignee INTEGER NOT NULL DEFAULT 0;
ALTER TABLE project_template_milestones ADD COLUMN reminder_before_due_days INTEGER;
ALTER TABLE project_template_milestones ADD COLUMN escalation_after_due_days INTEGER;

CREATE INDEX IF NOT EXISTS idx_ptm_responsible_dept
    ON project_template_milestones(responsible_department_id)
    WHERE responsible_department_id IS NOT NULL;

-- ─── 3. Notifications — Add project_id ───────────────────────────────────────

ALTER TABLE notifications ADD COLUMN project_id TEXT REFERENCES projects(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_notifications_project ON notifications(project_id);

-- ─── 4. Backfill customer_id on projects from linked RFQs ────────────────────

UPDATE projects SET customer_id = (
  SELECT r.customer_id FROM rfqs r
  WHERE r.project_id = projects.id AND r.customer_id IS NOT NULL
  LIMIT 1
) WHERE customer_id IS NULL;
