-- Migration 069: Add use_dynamic_workflow feature flag to companies
-- Controls whether the system reads workflow configuration from template tables
-- (new behavior) or from hardcoded constants (old behavior).
-- Default OFF (0) = existing companies keep working with hardcoded paths.
-- Flip to ON (1) per-company after validation.

ALTER TABLE companies ADD COLUMN use_dynamic_workflow INTEGER NOT NULL DEFAULT 0;
