-- Migration 085: Calendar Exceptions
-- Phase 5.3 — Holiday & Calendar Exception Management
-- Creates the calendar_exceptions table for managing holidays, special working days,
-- and half-days that override the default weekly working pattern.
--
-- Platform Service (Decision #21) — domain-agnostic, company-scoped.
-- Consumed by any module that needs to know about calendar exceptions.
--
-- Design notes:
--   - exception_type drives calculation logic (holiday/working_day/half_day)
--   - exception_category provides classification metadata for reporting/filtering
--   - is_recurring marks exceptions that repeat annually (e.g., Independence Day)
--   - recurrence_type supports future expansion (yearly for now, future: monthly, etc.)
--   - UNIQUE(calendar_id, exception_date, exception_type) prevents duplicate exceptions
--     of the same type on the same date for the same calendar
--   - company_id included for efficient company-scoped queries without joins
--   - CASCADE delete from calendar_master ensures cleanup
--   - Indexes optimised for common query patterns: date range, type filter, calendar lookup

-- ─── Calendar Exceptions ──────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS calendar_exceptions (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    calendar_id TEXT NOT NULL,
    exception_date TEXT NOT NULL,
    exception_type TEXT NOT NULL CHECK (exception_type IN ('holiday', 'working_day', 'half_day')),
    exception_category TEXT NOT NULL CHECK (exception_category IN (
        'national_holiday', 'company_holiday', 'plant_shutdown',
        'maintenance_shutdown', 'festival_holiday', 'emergency_shutdown',
        'special_working_day', 'half_day', 'other'
    )),
    name TEXT NOT NULL,
    description TEXT,
    is_recurring INTEGER NOT NULL DEFAULT 0,
    recurrence_type TEXT NOT NULL DEFAULT 'none' CHECK (recurrence_type IN ('none', 'yearly')),
    created_by TEXT NOT NULL,
    updated_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(calendar_id, exception_date, exception_type),
    FOREIGN KEY (calendar_id) REFERENCES calendar_master(id) ON DELETE CASCADE
);

-- Index for company-scoped queries (list all exceptions for a company)
CREATE INDEX IF NOT EXISTS idx_calendar_exceptions_company
    ON calendar_exceptions(company_id);

-- Index for calendar-scoped queries (list exceptions for a specific calendar)
CREATE INDEX IF NOT EXISTS idx_calendar_exceptions_calendar
    ON calendar_exceptions(calendar_id);

-- Index for date range queries within a calendar (most common query pattern)
CREATE INDEX IF NOT EXISTS idx_calendar_exceptions_calendar_date
    ON calendar_exceptions(calendar_id, exception_date);

-- Index for filtering by exception type within a calendar
CREATE INDEX IF NOT EXISTS idx_calendar_exceptions_calendar_type
    ON calendar_exceptions(calendar_id, exception_type);

-- Index for filtering by exception category within a calendar
CREATE INDEX IF NOT EXISTS idx_calendar_exceptions_calendar_category
    ON calendar_exceptions(calendar_id, exception_category);

-- Index for recurring exception lookups (needed for annual holiday resolution)
CREATE INDEX IF NOT EXISTS idx_calendar_exceptions_recurring
    ON calendar_exceptions(calendar_id, is_recurring)
    WHERE is_recurring = 1;
