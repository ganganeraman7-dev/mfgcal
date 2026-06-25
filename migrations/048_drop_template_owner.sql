-- Migration 048: Remove default_owner_id from workflow_template_steps
-- Templates store process only (department sequence, durations, parallel groups).
-- User assignments come from project_team_mappings at RFQ creation time.

-- SQLite does not support DROP COLUMN prior to 3.35.0, so recreate table
CREATE TABLE IF NOT EXISTS workflow_template_steps_new (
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

INSERT INTO workflow_template_steps_new (id, template_id, department_id, department_name, sequence, duration_days, is_parallel, parallel_group, is_mandatory)
  SELECT id, template_id, department_id, department_name, sequence, duration_days, is_parallel, parallel_group, is_mandatory
  FROM workflow_template_steps;

DROP TABLE workflow_template_steps;
ALTER TABLE workflow_template_steps_new RENAME TO workflow_template_steps;

CREATE INDEX IF NOT EXISTS idx_workflow_template_steps_template_id ON workflow_template_steps(template_id);
