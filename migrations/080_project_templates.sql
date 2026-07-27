-- Migration 080: Project Templates
-- Phase 2.1 — Project Template Foundation
-- Creates the project_templates table for template-driven project execution.
-- Templates store only project-level metadata. Milestones, dependencies,
-- scheduling, and project instances are handled by later phases.
--
-- Design notes:
--   - Follows same patterns as workflow_templates (041)
--   - company_id scoping for multi-tenancy isolation
--   - Soft delete via is_active flag (same as workflow_templates)
--   - Unique constraints per company for template_code and template_name
--   - industry_id and product_type_id are nullable (optional classification)
--   - default_project_duration_days is nullable (calculated from milestones in Phase 2.2+)
--   - is_default allows one default template per company
--   - created_by / updated_by track audit ownership
--   - Future milestone tables will reference project_templates(id)

CREATE TABLE IF NOT EXISTS project_templates (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    template_code TEXT NOT NULL,
    template_name TEXT NOT NULL,
    description TEXT,
    industry_id TEXT,
    product_type_id TEXT,
    default_project_duration_days INTEGER,
    is_default INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_by TEXT NOT NULL,
    updated_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(company_id, template_code),
    UNIQUE(company_id, template_name)
);

-- Index for company-scoped queries (list all templates for a company)
CREATE INDEX IF NOT EXISTS idx_project_templates_company
    ON project_templates(company_id);

-- Index for filtering by active status within a company
CREATE INDEX IF NOT EXISTS idx_project_templates_company_active
    ON project_templates(company_id, is_active);

-- Index for finding the default template for a company
CREATE INDEX IF NOT EXISTS idx_project_templates_company_default
    ON project_templates(company_id, is_default)
    WHERE is_default = 1;

-- Index for filtering by industry
CREATE INDEX IF NOT EXISTS idx_project_templates_industry
    ON project_templates(company_id, industry_id)
    WHERE industry_id IS NOT NULL;

-- Index for filtering by product type
CREATE INDEX IF NOT EXISTS idx_project_templates_product_type
    ON project_templates(company_id, product_type_id)
    WHERE product_type_id IS NOT NULL;
