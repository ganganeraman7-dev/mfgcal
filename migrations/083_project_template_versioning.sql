-- Migration 083: Project Template Versioning
-- Phase 2.4 — Immutable versioning for project templates.
-- Adds versioning columns to project_templates to support version lifecycle,
-- history tracking, and immutable published versions.
--
-- Design notes:
--   - Versioning is added directly to project_templates table (no separate table)
--   - parent_template_id: Links all versions of the same logical template together
--     (self-referencing FK — the first version is its own parent)
--   - previous_version_id: Direct link to the immediately preceding version (linked list)
--   - version_number: Sequential integer within a template family (1, 2, 3, ...)
--   - version_status: Lifecycle state (draft, published, archived, deprecated)
--   - published_at / published_by: When/who published this version
--   - Only ONE published version allowed per template family (parent_template_id)
--   - Draft versions may coexist (e.g., working on v4 while v3 is published)
--   - Published versions are immutable — cannot be edited, only archived/deprecated
--   - Projects reference template_id + version_number at creation (freeze-on-create)
--   - Existing templates (pre-versioning) become version 1 with status 'published'
--
-- Version Status Lifecycle:
--   draft → published → archived
--   draft → published → deprecated
--   archived → draft (restore)
--   deprecated: terminal (informational only — cannot be restored)
--
-- Backward Compatibility:
--   - Existing rows get version_number = 1, version_status = 'published'
--   - parent_template_id = id (self-referencing for v1)
--   - previous_version_id = NULL (first version has no predecessor)
--   - published_at = created_at, published_by = created_by

-- Add versioning columns to project_templates
ALTER TABLE project_templates ADD COLUMN version_number INTEGER NOT NULL DEFAULT 1;
ALTER TABLE project_templates ADD COLUMN version_status TEXT NOT NULL DEFAULT 'published';
ALTER TABLE project_templates ADD COLUMN parent_template_id TEXT;
ALTER TABLE project_templates ADD COLUMN previous_version_id TEXT;
ALTER TABLE project_templates ADD COLUMN published_at TEXT;
ALTER TABLE project_templates ADD COLUMN published_by TEXT;
ALTER TABLE project_templates ADD COLUMN version_notes TEXT;

-- Seed existing templates as version 1 (published, self-referencing parent)
UPDATE project_templates
SET parent_template_id = id,
    published_at = created_at,
    published_by = created_by
WHERE parent_template_id IS NULL;

-- Index for looking up all versions of a template family
CREATE INDEX IF NOT EXISTS idx_project_templates_parent
    ON project_templates(parent_template_id);

-- Index for finding the published version of a template family
CREATE INDEX IF NOT EXISTS idx_project_templates_parent_published
    ON project_templates(parent_template_id, version_status)
    WHERE version_status = 'published';

-- Index for version history ordering within a family
CREATE INDEX IF NOT EXISTS idx_project_templates_parent_version
    ON project_templates(parent_template_id, version_number);

-- Index for version status filtering
CREATE INDEX IF NOT EXISTS idx_project_templates_version_status
    ON project_templates(company_id, version_status);

-- Index for previous version chain traversal
CREATE INDEX IF NOT EXISTS idx_project_templates_previous_version
    ON project_templates(previous_version_id)
    WHERE previous_version_id IS NOT NULL;
