-- Migration 129: Activity Format / Sample Documents
-- Feature: Activity Format/Sample references for APQP / project execution tracking.
--
-- Reuses the existing Document Engine (Migration 033 + 090) and private R2 storage.
-- Adds ONLY two thin mapping tables that reference existing `documents` rows.
-- No new storage subsystem. No new document table. No file copying.
--
-- Concept:
--   - A "format" is a standard reference/sample/checklist for an activity
--     (e.g. PFMEA_Format.xlsx). It is NOT activity evidence.
--   - Format documents live in the existing `documents` table with
--     category = 'activity_format' and activity_id = NULL, so they NEVER appear
--     in activity evidence lists, counts, readiness, or approval evidence.
--
-- Two levels:
--   1. Template level  — project_template_milestone_formats
--      Standard/company format attached to a template activity (milestone).
--      Frozen per template VERSION (each version has its own milestone rows,
--      so each version has its own format mappings — freeze is automatic).
--   2. Project level    — project_task_formats
--      Project-specific override attached to a project activity (task).
--      Sparse: a row exists ONLY when a project overrides the template default.
--
-- Effective format resolution precedence (computed server-side):
--   project_task_formats  ->  project_template_milestone_formats (frozen version)  ->  none
--
-- All queries are company-scoped for tenant isolation.
-- Additive only: no existing table/column is modified.

-- ─── 1. Template-level format mapping ─────────────────────────────────────────
-- Attaches a standard format document to a template activity (milestone).
CREATE TABLE IF NOT EXISTS project_template_milestone_formats (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    project_template_id TEXT NOT NULL REFERENCES project_templates(id) ON DELETE CASCADE,
    milestone_id TEXT NOT NULL REFERENCES project_template_milestones(id) ON DELETE CASCADE,
    document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    label TEXT,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(milestone_id, document_id)
);

CREATE INDEX IF NOT EXISTS idx_ptmf_company
    ON project_template_milestone_formats(company_id);
CREATE INDEX IF NOT EXISTS idx_ptmf_milestone
    ON project_template_milestone_formats(milestone_id);
CREATE INDEX IF NOT EXISTS idx_ptmf_template
    ON project_template_milestone_formats(project_template_id);
CREATE INDEX IF NOT EXISTS idx_ptmf_document
    ON project_template_milestone_formats(document_id);

-- ─── 2. Project-level format override mapping (sparse) ────────────────────────
-- Attaches a project-specific format document to a project activity (task).
-- Present ONLY when the project overrides the template default.
CREATE TABLE IF NOT EXISTS project_task_formats (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    task_id TEXT NOT NULL REFERENCES project_tasks(id) ON DELETE CASCADE,
    document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    label TEXT,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(task_id, document_id)
);

CREATE INDEX IF NOT EXISTS idx_ptf_company
    ON project_task_formats(company_id);
CREATE INDEX IF NOT EXISTS idx_ptf_task
    ON project_task_formats(task_id);
CREATE INDEX IF NOT EXISTS idx_ptf_project
    ON project_task_formats(project_id);
CREATE INDEX IF NOT EXISTS idx_ptf_document
    ON project_task_formats(document_id);
