-- Migration 082: RFQ ↔ Project Template Mapping
-- Phase 2.3 — Maps RFQ Workflow Templates to Project Templates.
-- When an RFQ is won, the system suggests the appropriate Project Template
-- based on which RFQ Workflow Template was used.
--
-- Design notes:
--   - Follows same patterns as project_templates (080) and milestones (081)
--   - company_id scoping for multi-tenancy isolation
--   - workflow_template_id references workflow_templates(id)
--   - project_template_id references project_templates(id)
--   - is_default: One default mapping per workflow template per company
--   - Supports multiple project templates mapped to one workflow template
--     (future expansion) but only one can be is_default = 1
--   - UNIQUE(company_id, workflow_template_id, project_template_id) prevents
--     duplicate mappings of the same pair
--   - No CASCADE on delete — mappings are independent records. If a template
--     is deleted, the mapping becomes orphaned (handled by service layer validation).
--   - created_by / updated_by track audit ownership

CREATE TABLE IF NOT EXISTS rfq_project_template_mappings (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    workflow_template_id TEXT NOT NULL,
    project_template_id TEXT NOT NULL,
    is_default INTEGER NOT NULL DEFAULT 1,
    created_by TEXT NOT NULL,
    updated_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(company_id, workflow_template_id, project_template_id)
);

-- Index for company-scoped queries (list all mappings for a company)
CREATE INDEX IF NOT EXISTS idx_rptm_company
    ON rfq_project_template_mappings(company_id);

-- Index for lookup by workflow template (auto-suggest scenario)
CREATE INDEX IF NOT EXISTS idx_rptm_workflow_template
    ON rfq_project_template_mappings(company_id, workflow_template_id);

-- Index for lookup by project template (reverse lookup)
CREATE INDEX IF NOT EXISTS idx_rptm_project_template
    ON rfq_project_template_mappings(company_id, project_template_id);

-- Index for finding the default mapping for a workflow template
CREATE INDEX IF NOT EXISTS idx_rptm_default
    ON rfq_project_template_mappings(company_id, workflow_template_id, is_default)
    WHERE is_default = 1;
