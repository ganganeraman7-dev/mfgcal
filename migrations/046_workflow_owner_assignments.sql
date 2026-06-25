-- Migration 046: Workflow Owner Assignments + RFQ Override Table
-- Adds default owner to workflow template steps and creates override table for per-RFQ reassignments

-- Add default owner to workflow template steps
ALTER TABLE workflow_template_steps ADD COLUMN default_owner_id TEXT REFERENCES users(id) ON DELETE SET NULL;

-- RFQ-level owner overrides (does NOT modify the template)
CREATE TABLE IF NOT EXISTS rfq_owner_overrides (
  id TEXT PRIMARY KEY,
  rfq_id TEXT NOT NULL REFERENCES rfqs(id) ON DELETE CASCADE,
  department_id TEXT NOT NULL,
  original_owner_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  new_owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  changed_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason TEXT,
  changed_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(rfq_id, department_id)
);

CREATE INDEX IF NOT EXISTS idx_rfq_owner_overrides_rfq ON rfq_owner_overrides(rfq_id);
CREATE INDEX IF NOT EXISTS idx_rfq_owner_overrides_new_owner ON rfq_owner_overrides(new_owner_id);
