-- Migration 041: Workflow Templates
-- Creates workflow_templates and workflow_template_steps tables for admin-configured
-- workflow templates that define department sequences, durations, and parallel/sequential flags.

CREATE TABLE IF NOT EXISTS workflow_templates (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    manufacturing_process TEXT,
    is_default INTEGER DEFAULT 0,
    is_active INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now')),
    UNIQUE(company_id, name)
);

CREATE TABLE IF NOT EXISTS workflow_template_steps (
    id TEXT PRIMARY KEY,
    template_id TEXT NOT NULL REFERENCES workflow_templates(id) ON DELETE CASCADE,
    department_id TEXT NOT NULL,
    department_name TEXT NOT NULL,
    sequence INTEGER NOT NULL,
    duration_days INTEGER NOT NULL DEFAULT 1,
    is_parallel INTEGER NOT NULL DEFAULT 0,
    parallel_group INTEGER,
    is_mandatory INTEGER NOT NULL DEFAULT 1,
    UNIQUE(template_id, department_id)
);

CREATE INDEX IF NOT EXISTS idx_workflow_templates_company_id ON workflow_templates(company_id);
CREATE INDEX IF NOT EXISTS idx_workflow_template_steps_template_id ON workflow_template_steps(template_id);
