-- Migration 084: Calendar Foundation
-- Phase 5.1 — Working Calendar Engine Foundation
-- Creates the calendar_master and calendar_working_days tables.
-- Platform Service (Decision #21) — domain-agnostic, company-scoped.
--
-- Design notes:
--   - calendar_master stores calendar metadata and lifecycle state
--   - calendar_working_days uses extensible model (1 row per weekday per calendar)
--     so future phases can add start_time, end_time, breaks, shifts without redesign
--   - company_id scoping for multi-tenancy isolation
--   - Soft lifecycle via is_active flag
--   - One default calendar per company (is_default constraint)
--   - calendar_code and calendar_name unique per company
--   - CASCADE delete from calendar_master → calendar_working_days
--   - Tables have NO module prefix (platform service convention)

-- ─── Calendar Master ──────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS calendar_master (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    calendar_code TEXT NOT NULL,
    calendar_name TEXT NOT NULL,
    description TEXT,
    timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    is_default INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_by TEXT NOT NULL,
    updated_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(company_id, calendar_code),
    UNIQUE(company_id, calendar_name)
);

-- Index for company-scoped queries (list all calendars for a company)
CREATE INDEX IF NOT EXISTS idx_calendar_master_company
    ON calendar_master(company_id);

-- Index for filtering by active status within a company
CREATE INDEX IF NOT EXISTS idx_calendar_master_company_active
    ON calendar_master(company_id, is_active);

-- Index for finding the default calendar for a company
CREATE INDEX IF NOT EXISTS idx_calendar_master_company_default
    ON calendar_master(company_id, is_default)
    WHERE is_default = 1;

-- ─── Calendar Working Days ────────────────────────────────────────────────────
-- Extensible model: one record per weekday per calendar.
-- Future phases can add start_time, end_time, breaks, shifts
-- without schema redesign — just ALTER TABLE ADD COLUMN.

CREATE TABLE IF NOT EXISTS calendar_working_days (
    id TEXT PRIMARY KEY,
    calendar_id TEXT NOT NULL,
    weekday INTEGER NOT NULL CHECK (weekday >= 0 AND weekday <= 6),
    is_working_day INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(calendar_id, weekday),
    FOREIGN KEY (calendar_id) REFERENCES calendar_master(id) ON DELETE CASCADE
);

-- Index for calendar+weekday lookups (fast pattern resolution)
CREATE INDEX IF NOT EXISTS idx_calendar_working_days_calendar
    ON calendar_working_days(calendar_id);

-- Index for weekday lookups within a calendar
CREATE INDEX IF NOT EXISTS idx_calendar_working_days_calendar_weekday
    ON calendar_working_days(calendar_id, weekday);
