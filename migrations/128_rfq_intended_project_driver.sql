-- Migration 128: RFQ Intended Project Driver (Phase 1)
-- =====================================================
--
-- PURPOSE
-- -------
-- Allow Business Development to OPTIONALLY capture, on an RFQ, the person who is
-- EXPECTED to drive the eventual Project — an "intended Project Driver". This is
-- a SUGGESTION only and is NOT authoritative.
--
-- The AUTHORITATIVE Project Driver continues to live on the PROJECT (migration
-- 127, Phase 0). MfgCal is Project-First (one Project may contain many RFQs), so
-- different RFQs under the same Project may name different intended drivers, and
-- some may name none. Reconciliation into the authoritative Project Driver is
-- deferred to Phase 2 ("Start Project Execution") and is explicitly NOT done here.
--
--     RFQ.intended_project_driver   →  suggestion only  →  Project.project_driver (authoritative)
--
-- The intended driver is composed of:
--     Intended Project Driver Role  (sourced from the existing company_roles
--                                     foundation, migration 121 — NEVER a
--                                     hardcoded title/enum)
--   + Intended Project Driver User  (the expected person)
--
-- SCOPE (Phase 1 ONLY — data layer + RFQ-scoped history)
-- ------------------------------------------------------
-- ADDITIVE / NON-BREAKING. This migration:
--   1. Adds two NULLABLE columns to `rfqs` (role + user). Existing RFQs therefore
--      default to intended driver = NULL ("Not Assigned") automatically — no
--      UPDATE, no fabricated intent, no required BD input.
--   2. Creates `rfq_intended_driver_history` for RFQ intended-driver change
--      auditing, mirroring the existing RFQ audit conventions (rfq_status_log,
--      migration 006) and the Phase 0 project_driver_history shape (from_/to_
--      snapshot pairs + action + reason + performed_by + performed_at) so we can
--      answer WHO changed it, PREVIOUS/NEW intended driver, and WHEN.
--
-- EXPLICITLY DOES NOT (Phase 1 scope boundary):
--   - touch access_type / RBAC (intended driver is DATA on the RFQ, not a
--     permission tier — no access_type = project_driver is introduced)
--   - touch workflow templates (RFQ or Project) or workflow ownership rules
--   - touch project_team_mappings / activity ownership
--   - modify the Phase 0 projects driver columns or project_driver_history
--   - copy anything onto the Project, or change WON behavior / Project status
--
-- FK strategy: ON DELETE SET NULL for the RFQ driver columns so that
-- deactivating/removing a role/user degrades the RFQ's intended driver to
-- "unassigned" rather than cascade-deleting the RFQ. History rows preserve prior
-- ids/names regardless.
--
-- Platform: Cloudflare D1 (SQLite).

-- ─── 1. RFQs — intended Project Driver (Role + User), both NULLABLE ───────────

-- Configurable intended Driver Role — references the company_roles foundation
-- (migration 121). Never a hardcoded title.
ALTER TABLE rfqs ADD COLUMN intended_project_driver_role_id TEXT
    REFERENCES company_roles(id) ON DELETE SET NULL;

-- Intended (expected) Driver User.
ALTER TABLE rfqs ADD COLUMN intended_project_driver_user_id TEXT
    REFERENCES users(id) ON DELETE SET NULL;

-- Partial indexes: only index RFQs that actually name an intended driver
-- (RFQs with NULL intended driver — the default — are excluded).
CREATE INDEX IF NOT EXISTS idx_rfqs_intended_driver_user
    ON rfqs(intended_project_driver_user_id)
    WHERE intended_project_driver_user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_rfqs_intended_driver_role
    ON rfqs(intended_project_driver_role_id)
    WHERE intended_project_driver_role_id IS NOT NULL;

-- ─── 2. RFQ Intended Driver History — audit trail for intended-driver change ──
-- Mirrors the Phase 0 project_driver_history shape (migration 127) but is a
-- SEPARATE, RFQ-scoped table so RFQ intent is never conflated with the
-- authoritative Project Driver history. Names are denormalized snapshots so the
-- history survives later role/user renames or deletions.

CREATE TABLE IF NOT EXISTS rfq_intended_driver_history (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    rfq_id TEXT NOT NULL,
    -- assigned    : NULL intended driver -> an intended driver (first capture)
    -- reassigned  : an intended driver -> a different intended driver (changed)
    -- unassigned  : an intended driver -> NULL (intended driver removed)
    action TEXT NOT NULL CHECK(action IN ('assigned', 'reassigned', 'unassigned')),
    -- Previous intended driver (snapshot).
    from_role_id TEXT,
    from_role_name TEXT,
    from_user_id TEXT,
    from_user_name TEXT,
    -- New intended driver (snapshot).
    to_role_id TEXT,
    to_role_name TEXT,
    to_user_id TEXT,
    to_user_name TEXT,
    reason TEXT,
    performed_by TEXT NOT NULL,
    performed_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (rfq_id) REFERENCES rfqs(id) ON DELETE CASCADE,
    -- Role/user FKs SET NULL on delete so the id degrades but the *_name
    -- snapshot still preserves who the intended driver was.
    FOREIGN KEY (from_role_id) REFERENCES company_roles(id) ON DELETE SET NULL,
    FOREIGN KEY (to_role_id) REFERENCES company_roles(id) ON DELETE SET NULL,
    FOREIGN KEY (from_user_id) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (to_user_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_rfq_intended_driver_history_rfq
    ON rfq_intended_driver_history(rfq_id);
CREATE INDEX IF NOT EXISTS idx_rfq_intended_driver_history_company
    ON rfq_intended_driver_history(company_id);
CREATE INDEX IF NOT EXISTS idx_rfq_intended_driver_history_performed
    ON rfq_intended_driver_history(performed_at);
CREATE INDEX IF NOT EXISTS idx_rfq_intended_driver_history_to_user
    ON rfq_intended_driver_history(to_user_id)
    WHERE to_user_id IS NOT NULL;

-- Post-migration validation (manual):
--   PRAGMA foreign_key_check;
--   PRAGMA table_info(rfqs);   -- expect intended_project_driver_role_id, intended_project_driver_user_id
--   SELECT name FROM sqlite_master WHERE type='table' AND name='rfq_intended_driver_history';
