-- Migration 071: Add screen_key to workflow_template_steps
--
-- Phase 1 of the Screen/UI Template architecture.
--
-- Each workflow step now declares WHAT UI to render via screen_key.
-- This separates WHO (department) from WHAT (screen/form).
-- The same department can appear multiple times with different screen_keys.
--
-- Built-in screen_key values (Phase 1):
--   intake_form          - RFQ creation, customer assignment, target dates
--   document_review      - Document upload, checklist, submit (generic for any review)
--   consolidation        - Merged review summary, annotations, handoff docs
--   cost_entry           - Cost sheets, pricing documents, commercial data entry
--   quote_preparation    - Quote Value, Currency, Validity, Terms, PDF, Send Quote
--   management_approval  - View-only summary, Approve/Reject/Send-back
--   submission           - Send to customer, email, finalize
--
-- The workflow engine does NOT interpret screen_key. It is metadata for the UI layer.

-- Step 1: Add screen_key column with a safe default
ALTER TABLE workflow_template_steps ADD COLUMN screen_key TEXT NOT NULL DEFAULT 'document_review';

-- Step 2: Drop the UNIQUE(template_id, department_id) constraint that prevents
-- the same department from appearing multiple times in the same template.
-- SQLite does not support DROP CONSTRAINT, so we must rebuild the table.

CREATE TABLE workflow_template_steps_v2 (
    id TEXT PRIMARY KEY,
    template_id TEXT NOT NULL REFERENCES workflow_templates(id) ON DELETE CASCADE,
    department_id TEXT NOT NULL,
    department_name TEXT NOT NULL,
    sequence INTEGER NOT NULL,
    duration_days INTEGER NOT NULL DEFAULT 1,
    is_parallel INTEGER NOT NULL DEFAULT 0,
    parallel_group INTEGER,
    is_mandatory INTEGER NOT NULL DEFAULT 1,
    screen_key TEXT NOT NULL DEFAULT 'document_review'
);

-- Migrate existing data (all existing steps get 'document_review' by default;
-- the seed migration 072 will update them to correct screen_keys)
INSERT INTO workflow_template_steps_v2 (id, template_id, department_id, department_name, sequence, duration_days, is_parallel, parallel_group, is_mandatory, screen_key)
  SELECT id, template_id, department_id, department_name, sequence, duration_days, is_parallel, parallel_group, is_mandatory, 'document_review'
  FROM workflow_template_steps;

DROP TABLE workflow_template_steps;
ALTER TABLE workflow_template_steps_v2 RENAME TO workflow_template_steps;

-- Recreate indexes
CREATE INDEX IF NOT EXISTS idx_workflow_template_steps_template_id ON workflow_template_steps(template_id);
CREATE INDEX IF NOT EXISTS idx_workflow_template_steps_sequence ON workflow_template_steps(template_id, sequence);
