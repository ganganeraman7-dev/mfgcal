-- Migration 121: Company-scoped Roles Foundation (Phase A)
-- =========================================================
--
-- PURPOSE
-- -------
-- Introduce the FOUNDATION for company-scoped, configurable roles while keeping
-- the existing manufacturing AccessType model fully intact. This migration is
-- ADDITIVE ONLY — it creates two new tables and touches nothing that already
-- exists (no ALTERs, no data mutation, no changes to users/companies/departments,
-- and nothing related to the document infrastructure or migration 120).
--
-- CONCEPTUAL MODEL (does NOT assume department == role)
-- -----------------------------------------------------
--   company_roles : a named role scoped to a company, classified by a workflow
--                   role_category. A role MAY belong to a department (nullable
--                   department_id) — a department can therefore have MULTIPLE
--                   roles, and a role can exist without a department.
--   user_roles    : many-to-many mapping of users to company_roles. A role may
--                   be assigned to many users; a user may hold multiple roles.
--
-- role_category supports the workflow concepts:
--   initiator | coordinator | reviewer | approver | decision_maker
--
-- COMPATIBILITY ANCHOR
-- --------------------
-- company_roles.compat_access_type records which legacy AccessType this role
-- maps to. This lets the compatibility layer (src/lib/role-model.ts) resolve
-- between the existing AccessType model and the new role model WITHOUT changing
-- resolveAccessType(), can(), the permission MATRIX, or the WORKFLOW_MATRIX.
-- Existing users continue to authorize via users.access_type exactly as today;
-- the role model is layered on top and is not yet on the enforcement path.

-- ─── 1. company_roles ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS company_roles (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    role_category TEXT NOT NULL DEFAULT 'reviewer'
        CHECK (role_category IN ('initiator','coordinator','reviewer','approver','decision_maker')),
    description TEXT,
    -- Optional link to a department. A department may have many roles; a role
    -- may be department-less (e.g. a company-wide "Approver").
    department_id TEXT REFERENCES departments(id) ON DELETE SET NULL,
    -- Compatibility anchor: the legacy AccessType this role maps to (nullable
    -- for future roles that have no legacy equivalent).
    compat_access_type TEXT,
    -- System roles (admin/management/read_only equivalents) are seeded/managed by
    -- the platform and should not be deletable by company admins.
    is_system INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    -- Role names are unique within a company.
    UNIQUE (company_id, name)
);

CREATE INDEX IF NOT EXISTS idx_company_roles_company ON company_roles(company_id);
CREATE INDEX IF NOT EXISTS idx_company_roles_category ON company_roles(company_id, role_category);
CREATE INDEX IF NOT EXISTS idx_company_roles_department ON company_roles(department_id) WHERE department_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_company_roles_compat ON company_roles(company_id, compat_access_type);

-- ─── 2. user_roles (user ↔ company_role mapping) ────────────────────────────────
CREATE TABLE IF NOT EXISTS user_roles (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id TEXT NOT NULL REFERENCES company_roles(id) ON DELETE CASCADE,
    -- Marks the user's primary role (used later to derive a single effective
    -- AccessType when a user holds several roles). At most one per user is the
    -- intended convention; enforcement is left to the application layer.
    is_primary INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (user_id, role_id)
);

CREATE INDEX IF NOT EXISTS idx_user_roles_company ON user_roles(company_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_user ON user_roles(user_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_role ON user_roles(role_id);

-- Post-migration validation (manual):
--   PRAGMA foreign_key_check;
--   SELECT name FROM sqlite_master WHERE type='table' AND name IN ('company_roles','user_roles');
