-- Migration 127: Project Driver Foundation (Phase 0)
-- ===================================================
--
-- PURPOSE
-- -------
-- Introduce a first-class, CONFIGURABLE "Project Driver" — the single person
-- accountable for driving an overall Project. The authoritative Driver lives on
-- the PROJECT (MfgCal is Project-First; one Project may contain many RFQs, so
-- the RFQ must NOT be authoritative for driver ownership).
--
-- The Project Driver is composed of:
--     Project Driver Role  (sourced from the existing company_roles foundation,
--                           migration 121 — NEVER a hardcoded title/enum)
--   + Project Driver User  (the accountable person)
--
-- SCOPE (Phase 0 ONLY — data layer + history)
-- -------------------------------------------
-- ADDITIVE / NON-BREAKING. This migration:
--   1. Adds two NULLABLE columns to `projects` (role + user). Existing/planning
--      projects therefore backfill to Driver = NULL automatically — no UPDATE,
--      no fabricated ownership (Product Engineering / PM / BD are NOT assumed).
--   2. Creates `project_driver_history` for driver assignment/change auditing,
--      mirroring the existing `activity_assignment_history` pattern (migration
--      092): from_/to_ pairs + action + reason + performed_by + performed_at.
--
-- EXPLICITLY DOES NOT (per Phase 0 scope boundary):
--   - touch access_type / RBAC (Driver is accountability, not a permission tier)
--   - touch workflow templates or workflow ownership rules
--   - touch project_team_mappings (Driver sits ABOVE dept/team ownership)
--   - touch activity ownership / activity assignment logic
--   - add an RFQ driver field (that is Phase 1)
--
-- FK strategy: ON DELETE SET NULL for the driver columns so that deactivating or
-- removing a role/user degrades the project's driver to "unassigned" rather than
-- cascade-deleting the project. History rows preserve prior ids/names regardless.
--
-- Platform: Cloudflare D1 (SQLite).

-- ─── 1. Projects — authoritative Project Driver (Role + User), both NULLABLE ──

-- Configurable Driver Role — references the company_roles foundation (mig 121).
ALTER TABLE projects ADD COLUMN project_driver_role_id TEXT
    REFERENCES company_roles(id) ON DELETE SET NULL;

-- Accountable Driver User.
ALTER TABLE projects ADD COLUMN project_driver_user_id TEXT
    REFERENCES users(id) ON DELETE SET NULL;

-- Partial indexes: only index projects that actually have a driver assigned
-- (existing/planning projects with NULL driver are excluded — cheap + small).
CREATE INDEX IF NOT EXISTS idx_projects_driver_user
    ON projects(project_driver_user_id)
    WHERE project_driver_user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_projects_driver_role
    ON projects(project_driver_role_id)
    WHERE project_driver_role_id IS NOT NULL;

-- ─── 2. Project Driver History — audit trail for driver assignment/change ─────
-- Mirrors activity_assignment_history (mig 092): captures Project, previous
-- driver (role+user), new driver (role+user), changed_by, changed_at, reason.
-- Names are denormalized snapshots so history survives later role/user renames
-- or deletions (do not lose previous ownership information).

CREATE TABLE IF NOT EXISTS project_driver_history (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    project_id TEXT NOT NULL,
    -- assigned    : NULL driver -> a driver (first assignment)
    -- reassigned  : a driver -> a different driver
    -- unassigned  : a driver -> NULL (driver removed)
    action TEXT NOT NULL CHECK(action IN ('assigned', 'reassigned', 'unassigned')),
    -- Previous driver (snapshot).
    from_role_id TEXT,
    from_role_name TEXT,
    from_user_id TEXT,
    from_user_name TEXT,
    -- New driver (snapshot).
    to_role_id TEXT,
    to_role_name TEXT,
    to_user_id TEXT,
    to_user_name TEXT,
    reason TEXT,
    performed_by TEXT NOT NULL,
    performed_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    -- Role/user FKs SET NULL on delete so the id degrades but the *_name
    -- snapshot still preserves who the driver was.
    FOREIGN KEY (from_role_id) REFERENCES company_roles(id) ON DELETE SET NULL,
    FOREIGN KEY (to_role_id) REFERENCES company_roles(id) ON DELETE SET NULL,
    FOREIGN KEY (from_user_id) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (to_user_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_project_driver_history_project
    ON project_driver_history(project_id);
CREATE INDEX IF NOT EXISTS idx_project_driver_history_company
    ON project_driver_history(company_id);
CREATE INDEX IF NOT EXISTS idx_project_driver_history_performed
    ON project_driver_history(performed_at);
CREATE INDEX IF NOT EXISTS idx_project_driver_history_to_user
    ON project_driver_history(to_user_id)
    WHERE to_user_id IS NOT NULL;

-- Post-migration validation (manual):
--   PRAGMA foreign_key_check;
--   PRAGMA table_info(projects);   -- expect project_driver_role_id, project_driver_user_id
--   SELECT name FROM sqlite_master WHERE type='table' AND name='project_driver_history';
