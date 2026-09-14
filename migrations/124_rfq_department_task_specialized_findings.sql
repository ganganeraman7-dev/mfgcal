-- Migration 124: Department-Specialized Findings (Phase B5, Part 1)
-- =================================================================
--
-- PURPOSE
-- -------
-- Add the FIRST three department-specialized structured findings to the task
-- execution leaf (rfq_department_tasks). These sit alongside the B4 core findings
-- (feasibility / risk_level / recommendation) and use the SAME typed/explicit
-- storage pattern — NOT an EAV / generic field system.
--
--   tooling_required    : 'yes' | 'no'                (Tool Engineering)
--   lead_time_risk      : 'low' | 'medium' | 'high'   (Material)
--   sourcing_cost_risk  : 'low' | 'medium' | 'high'   (Sourcing)
--
-- The low/medium/high vocabulary intentionally reuses the established B4 risk_level
-- vocabulary rather than inventing a new scale.
--
-- IMPORTANT — NOT department-hardcoded:
-- The columns are named after the FIELD, not the department. WHICH fields a step
-- requires is declared by the workflow step configuration (migration 125/126), not
-- by department identity. A step for any department can require any of these fields.
--
-- ADDITIVE ONLY:
--   - Nullable columns; no existing column altered; no data mutated; no backfill.
--   - Existing tasks (incl. completed) keep NULL specialized findings and stay valid.
--   - CHECK constraints PASS on NULL (only non-NULL invalid values are rejected).
--
-- POST-MIGRATION VALIDATION (manual):
--   PRAGMA foreign_key_check;
--   PRAGMA table_info(rfq_department_tasks);  -- expect 3 new nullable columns

ALTER TABLE rfq_department_tasks
  ADD COLUMN tooling_required TEXT
    CHECK (tooling_required IS NULL OR tooling_required IN ('yes','no'));

ALTER TABLE rfq_department_tasks
  ADD COLUMN lead_time_risk TEXT
    CHECK (lead_time_risk IS NULL OR lead_time_risk IN ('low','medium','high'));

ALTER TABLE rfq_department_tasks
  ADD COLUMN sourcing_cost_risk TEXT
    CHECK (sourcing_cost_risk IS NULL OR sourcing_cost_risk IN ('low','medium','high'));
