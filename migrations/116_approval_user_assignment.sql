-- Migration 116: Approval User Assignment
-- Adds approval_user_id to template milestones and project tasks.
-- Enables specific person assignment for activity approvals (not just department).
-- Platform: Cloudflare D1 (SQLite)
--
-- Design:
--   - Template level: default approver person (copied to project on instantiation)
--   - Project level: runtime approver (can be reassigned by project manager)
--   - If approval_user_id is NULL, falls back to department primary owner (existing behavior)
--   - approval_user_id references a company_users record (not enforced via FK due to D1 limitations)
--
-- Non-breaking: Both columns are nullable. Existing data and behavior preserved.

-- ─── 1. Template Milestones — Default Approver Person ─────────────────────────

ALTER TABLE project_template_milestones ADD COLUMN approval_user_id TEXT;

-- ─── 2. Project Tasks — Runtime Approver Person ───────────────────────────────

ALTER TABLE project_tasks ADD COLUMN approval_user_id TEXT;

-- Index for finding tasks awaiting a specific approver's action
CREATE INDEX IF NOT EXISTS idx_project_tasks_approval_user
    ON project_tasks(approval_user_id)
    WHERE approval_user_id IS NOT NULL;
