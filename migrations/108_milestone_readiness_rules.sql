-- Migration 108: Milestone Readiness Rules
-- Phase 11C: Configurable Milestone Readiness Rules
--
-- Makes milestone readiness evaluation configurable. Instead of hardcoded
-- "all required must pass, equal weight, 100% threshold" semantics,
-- companies can define rules per milestone (or project-wide).
--
-- RULE SCOPE HIERARCHY:
--   Company → Project → Milestone
--   More specific rules override broader defaults.
--   If no rules configured → Phase 11B default behavior is preserved.
--
-- RULE TYPES:
--   'completion_policy'   — How many requirements must pass (ALL_REQUIRED, THRESHOLD)
--   'readiness_threshold' — Minimum percentage for is_ready (0-100)
--   'requirement_weight'  — Custom weight for a specific requirement
--   'optional_behavior'   — How optional requirements are treated (EXCLUDE, INCLUDE_IN_PERCENTAGE)
--   'evidence_behavior'   — How evidence_submitted behaves when no evidence records exist
--
-- BACKWARD COMPATIBILITY:
--   No rules configured → existing Phase 11B semantics apply:
--     - ALL required requirements must pass
--     - Equal weight per requirement
--     - 100% threshold
--     - Optional requirements excluded from readiness percentage
--     - evidence_submitted with no evidence records = not satisfied

CREATE TABLE IF NOT EXISTS milestone_readiness_rules (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL,
  project_id TEXT,
  milestone_task_id TEXT REFERENCES project_tasks(id) ON DELETE CASCADE,
  rule_type TEXT NOT NULL CHECK(rule_type IN ('completion_policy', 'readiness_threshold', 'requirement_weight', 'optional_behavior', 'evidence_behavior')),
  rule_value TEXT NOT NULL,
  requirement_id TEXT REFERENCES milestone_readiness_requirements(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Index: company isolation
CREATE INDEX IF NOT EXISTS idx_milestone_readiness_rules_company
  ON milestone_readiness_rules(company_id);

-- Index: by project (project-scoped rules)
CREATE INDEX IF NOT EXISTS idx_milestone_readiness_rules_project
  ON milestone_readiness_rules(company_id, project_id);

-- Index: by milestone (milestone-scoped rules)
CREATE INDEX IF NOT EXISTS idx_milestone_readiness_rules_milestone
  ON milestone_readiness_rules(company_id, project_id, milestone_task_id);

-- Index: by requirement (requirement-specific weight rules)
CREATE INDEX IF NOT EXISTS idx_milestone_readiness_rules_requirement
  ON milestone_readiness_rules(requirement_id);

-- Index: rule type + active (for rule resolution)
CREATE INDEX IF NOT EXISTS idx_milestone_readiness_rules_type_active
  ON milestone_readiness_rules(company_id, rule_type, is_active);

-- Prevent duplicate rules of same type at same scope
-- (e.g., only one completion_policy per milestone)
-- requirement_id included to allow different weights per requirement
CREATE UNIQUE INDEX IF NOT EXISTS idx_milestone_readiness_rules_unique
  ON milestone_readiness_rules(company_id, COALESCE(project_id, ''), COALESCE(milestone_task_id, ''), rule_type, COALESCE(requirement_id, ''));
