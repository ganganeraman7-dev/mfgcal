-- Migration 070: Workflow Instances
-- Tracks which workflow step each RFQ is currently on and records step completions.

-- ============================================================================
-- workflow_instances: Active workflow tracking for each RFQ
-- Each RFQ can have one active workflow instance per company.
-- current_step_id is NULL when the workflow reaches a terminal state.
-- ============================================================================
CREATE TABLE IF NOT EXISTS workflow_instances (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    rfq_id TEXT NOT NULL,
    template_id TEXT NOT NULL,
    current_step_id TEXT,          -- NULL when workflow is completed/terminal
    current_sequence INTEGER,      -- sequence number of current step (for quick lookups)
    status TEXT NOT NULL DEFAULT 'active',  -- 'active', 'completed', 'cancelled'
    started_at TEXT NOT NULL DEFAULT (datetime('now')),
    completed_at TEXT,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(company_id, rfq_id)
);

-- ============================================================================
-- workflow_step_completions: Records individual step completions
-- Used to track parallel step completions and audit who completed each step.
-- ============================================================================
CREATE TABLE IF NOT EXISTS workflow_step_completions (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    rfq_id TEXT NOT NULL,
    step_id TEXT NOT NULL,          -- workflow_template_steps.id
    parallel_group INTEGER,         -- denormalized from step for easy group queries
    completed_by TEXT,
    completed_at TEXT NOT NULL DEFAULT (datetime('now')),
    remarks TEXT,
    UNIQUE(company_id, rfq_id, step_id)
);

-- ============================================================================
-- Indexes for performance
-- ============================================================================

-- Look up workflow instance by RFQ
CREATE INDEX IF NOT EXISTS idx_workflow_instances_rfq
    ON workflow_instances(rfq_id);

-- List active/completed workflows per company
CREATE INDEX IF NOT EXISTS idx_workflow_instances_company
    ON workflow_instances(company_id, status);

-- Look up step completions by RFQ
CREATE INDEX IF NOT EXISTS idx_workflow_step_completions_rfq
    ON workflow_step_completions(rfq_id);

-- Look up completions by step (useful for reporting)
CREATE INDEX IF NOT EXISTS idx_workflow_step_completions_step
    ON workflow_step_completions(step_id);
