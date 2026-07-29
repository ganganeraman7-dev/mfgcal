-- Migration 081: Project Template Milestones
-- Phase 2.2 — Milestone Template Engine
-- Creates the project_template_milestones table for template-driven milestone definitions.
-- Milestones belong to a Project Template and define WHAT work exists in a project.
--
-- Design notes:
--   - Follows same patterns as workflow_template_steps (041) and project_templates (080)
--   - company_id on milestones for efficient company-scoped queries (denormalized from parent)
--   - project_template_id references project_templates(id) with CASCADE delete
--   - sequence_no: Logical sequence (business meaning — the order the milestone appears)
--   - sort_order: Display ordering (allows reordering without changing sequence semantics)
--   - milestone_code: Unique per template (like template_code is unique per company)
--   - category: Optional grouping/classification of milestones (free text, not enum)
--   - is_required: Mandatory vs optional milestone flag
--   - estimated_duration_days: Default duration in working days (used by Scheduling Engine in Phase 3)
--   - is_active: Soft delete / archive support
--   - Supports unlimited milestones per template
--   - No dependency columns (Phase 4 — Dependency Engine)
--   - No scheduling columns (Phase 3 — Scheduling Engine)
--   - No execution columns (Phase 6+ — Project Instance)

CREATE TABLE IF NOT EXISTS project_template_milestones (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    project_template_id TEXT NOT NULL REFERENCES project_templates(id) ON DELETE CASCADE,
    sequence_no INTEGER NOT NULL,
    milestone_code TEXT NOT NULL,
    milestone_name TEXT NOT NULL,
    description TEXT,
    category TEXT,
    is_required INTEGER NOT NULL DEFAULT 1,
    estimated_duration_days INTEGER,
    sort_order INTEGER NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_by TEXT NOT NULL,
    updated_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(project_template_id, milestone_code),
    UNIQUE(project_template_id, sequence_no)
);

-- Index for listing milestones within a template (sorted by display order)
CREATE INDEX IF NOT EXISTS idx_ptm_template_sort
    ON project_template_milestones(project_template_id, sort_order);

-- Index for company-scoped queries (e.g. cross-template search)
CREATE INDEX IF NOT EXISTS idx_ptm_company
    ON project_template_milestones(company_id);

-- Index for filtering by active status within a template
CREATE INDEX IF NOT EXISTS idx_ptm_template_active
    ON project_template_milestones(project_template_id, is_active);

-- Index for category filtering within a template
CREATE INDEX IF NOT EXISTS idx_ptm_template_category
    ON project_template_milestones(project_template_id, category)
    WHERE category IS NOT NULL;

-- Index for required milestones lookup
CREATE INDEX IF NOT EXISTS idx_ptm_template_required
    ON project_template_milestones(project_template_id, is_required)
    WHERE is_required = 1;
