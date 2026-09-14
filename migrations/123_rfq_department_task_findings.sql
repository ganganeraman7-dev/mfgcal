-- Migration 123: Structured Findings Core (Phase B4)
-- ===================================================
--
-- PURPOSE
-- -------
-- Add a small amount of STRUCTURED MANUFACTURING INFORMATION to the department
-- task execution leaf (rfq_department_tasks) so that "completion" means the
-- department actually recorded its conclusion — while the uploaded document
-- remains the supporting evidence.
--
-- This is ADDITIVE ONLY:
--   - Three NULLABLE columns are appended to rfq_department_tasks.
--   - No existing column is altered, no data is mutated, no row is backfilled.
--   - Existing tasks (including completed ones) keep NULL findings and stay valid.
--
-- SCOPE (exactly three core fields — no department-specific fields in B4):
--   feasibility      : the department's go/no-go conclusion
--   risk_level       : the department's risk assessment
--   recommendation   : free-text conclusion / next-step note
--
-- ARCHITECTURE BOUNDARY
-- ---------------------
--   rfq_workflow_stages   = what workflow this RFQ follows (B1–B3 snapshot; untouched)
--   rfq_department_tasks  = what the department actually did  <-- findings live HERE
--   documents             = evidence                          (untouched)
-- The findings are TASK EXECUTION DATA, not workflow-definition data. They do NOT
-- touch WORKFLOW_MATRIX, workflow templates, or the B3 snapshot resolution.
--
-- CONSTRAINTS
-- -----------
-- Column-level CHECK constraints restrict the enumerated fields to their semantic
-- values. SQLite CHECK constraints PASS on NULL (a CHECK only fails on a non-NULL
-- value that violates the predicate), so existing rows with NULL findings — and any
-- future in-progress task that has not yet recorded a finding — remain valid.
-- recommendation is free text with no CHECK.
--
-- SAFETY / ROLLBACK
-- -----------------
-- SQLite ADD COLUMN is online and non-destructive. To roll back on a platform
-- without DROP COLUMN, recreate the table from 001_full_schema.sql without these
-- three columns (no production data depends on them being present).
--
-- POST-MIGRATION VALIDATION (manual):
--   PRAGMA foreign_key_check;
--   PRAGMA table_info(rfq_department_tasks);   -- expect the 3 new columns, all nullable

ALTER TABLE rfq_department_tasks
  ADD COLUMN feasibility TEXT
    CHECK (feasibility IS NULL OR feasibility IN ('yes','no','conditional'));

ALTER TABLE rfq_department_tasks
  ADD COLUMN risk_level TEXT
    CHECK (risk_level IS NULL OR risk_level IN ('low','medium','high'));

ALTER TABLE rfq_department_tasks
  ADD COLUMN recommendation TEXT;
