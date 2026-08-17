-- ═══════════════════════════════════════════════════════════════════════════════
-- Migration 110: Project Risk Engine (Phase 12A)
-- ═══════════════════════════════════════════════════════════════════════════════
--
-- Creates the risk assessment persistence layer for the Project Risk Engine.
--
-- Design:
--   - Universal risk model: entity_type (task/milestone/project)
--   - Float-based classification: uses CPM data for deterministic risk levels
--   - Traceable: every risk has source, reason, and explanation
--   - Auditable: is_active flag + resolved_at for lifecycle tracking
--   - Assessment_data: JSON with calculation details for explainability
--
-- Risk Levels: none < low < medium < high < critical
-- Risk Sources: overdue_task, dependency_delay, blocked_task,
--               milestone_readiness, schedule_overrun, critical_path_delay,
--               forecast_variance, approaching_deadline
--
-- This table persists detected risks so they can be:
--   1. Queried by API without re-evaluation
--   2. Tracked over time (history of risks)
--   3. Used for notifications (transition detection)
--   4. Displayed in dashboards and KPIs
--
-- Performance:
--   - Indexes optimized for common query patterns
--   - Partial index on is_active for fast "current risks" queries
--   - Company isolation via company_id on all indexes
--
-- Backward Compatibility:
--   New table — no existing behavior affected.
--
-- ═══════════════════════════════════════════════════════════════════════════════

-- ─── 1. Risk Assessment Table ─────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS project_risk_assessments (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    project_id TEXT NOT NULL,
    entity_type TEXT NOT NULL CHECK(entity_type IN ('task', 'milestone', 'project')),
    entity_id TEXT NOT NULL,
    risk_level TEXT NOT NULL CHECK(risk_level IN ('none', 'low', 'medium', 'high', 'critical')),
    risk_source TEXT NOT NULL CHECK(risk_source IN (
        'overdue_task',
        'dependency_delay',
        'blocked_task',
        'milestone_readiness',
        'schedule_overrun',
        'critical_path_delay',
        'forecast_variance',
        'approaching_deadline'
    )),
    risk_reason TEXT NOT NULL,
    impact_description TEXT,
    forecast_impact_days INTEGER,
    detected_at TEXT NOT NULL DEFAULT (datetime('now')),
    resolved_at TEXT,
    is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0, 1)),
    assessed_by TEXT NOT NULL DEFAULT 'system',
    assessment_data TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

-- ─── 2. Indexes ──────────────────────────────────────────────────────────────

-- Company isolation (all queries must be company-scoped)
CREATE INDEX IF NOT EXISTS idx_risk_company
    ON project_risk_assessments(company_id);

-- Active risks for a project (most common query pattern)
CREATE INDEX IF NOT EXISTS idx_risk_project_active
    ON project_risk_assessments(project_id, is_active)
    WHERE is_active = 1;

-- Entity lookup: find all risks for a specific task/milestone/project
CREATE INDEX IF NOT EXISTS idx_risk_entity
    ON project_risk_assessments(entity_type, entity_id, is_active);

-- Risk level distribution per project (dashboard/KPI)
CREATE INDEX IF NOT EXISTS idx_risk_level_distribution
    ON project_risk_assessments(company_id, project_id, risk_level)
    WHERE is_active = 1;

-- Source-based lookup (for targeted resolution)
CREATE INDEX IF NOT EXISTS idx_risk_source
    ON project_risk_assessments(project_id, risk_source, is_active)
    WHERE is_active = 1;

-- Deduplication: prevent duplicate active risks for same entity+source
CREATE UNIQUE INDEX IF NOT EXISTS idx_risk_dedup
    ON project_risk_assessments(project_id, entity_type, entity_id, risk_source)
    WHERE is_active = 1;
