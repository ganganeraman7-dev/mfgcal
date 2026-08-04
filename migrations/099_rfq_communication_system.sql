-- Migration 099: RFQ Communication & Escalation System
--
-- Adds:
--   1. workflow_step_id to rfq_department_tasks (links to workflow_template_steps.id)
--   2. rfq_communications table (replaces limited rfq_reminders for full communication history)
--   3. rfq_communication_recipients table (multiple TO/CC per communication)
--   4. Idempotency support via request_id and automatic event identity
--
-- Does NOT:
--   - Create new email queue (reuses existing email_queue)
--   - Create new notification system (reuses existing notifications table)
--   - Add Working Calendar integration

-- ============================================================================
-- 1. Add workflow_step_id to rfq_department_tasks
--    Links each task to the exact workflow_template_steps occurrence.
--    NULL for legacy tasks where mapping is ambiguous.
-- ============================================================================
ALTER TABLE rfq_department_tasks ADD COLUMN workflow_step_id TEXT;

CREATE INDEX IF NOT EXISTS idx_rfq_dept_tasks_step
    ON rfq_department_tasks(workflow_step_id);

-- ============================================================================
-- 2. rfq_communications: Complete communication history for RFQ reminder/escalation
--    Tracks both manual and automatic communications with full audit trail.
-- ============================================================================
CREATE TABLE IF NOT EXISTS rfq_communications (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    rfq_id TEXT NOT NULL,
    workflow_step_id TEXT,               -- workflow_template_steps.id (exact occurrence)
    department_task_id TEXT,             -- rfq_department_tasks.id (if applicable)

    -- Type classification
    communication_type TEXT NOT NULL,    -- 'reminder' | 'manager_escalation' | 'management_escalation'
    source TEXT NOT NULL,                -- 'manual' | 'automatic'
    escalation_level INTEGER,           -- For automatic: 1-5 from ESCALATION_MATRIX

    -- Content
    subject TEXT NOT NULL,
    message TEXT NOT NULL,

    -- Sender
    sent_by TEXT,                        -- user_id (NULL for automatic/system)
    sent_by_name TEXT,

    -- Idempotency
    request_id TEXT,                     -- Frontend-generated UUID for manual dedup
    auto_event_key TEXT,                 -- Composite key for automatic dedup (company:rfq:step:type:level)

    -- Metadata
    status TEXT NOT NULL DEFAULT 'sent', -- 'sent' | 'failed' | 'partially_sent'
    error_message TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),

    -- Prevent duplicate manual requests
    UNIQUE(request_id)
);

CREATE INDEX IF NOT EXISTS idx_rfq_comms_rfq ON rfq_communications(rfq_id, company_id);
CREATE INDEX IF NOT EXISTS idx_rfq_comms_step ON rfq_communications(workflow_step_id);
CREATE INDEX IF NOT EXISTS idx_rfq_comms_auto_key ON rfq_communications(auto_event_key);
CREATE INDEX IF NOT EXISTS idx_rfq_comms_type ON rfq_communications(communication_type, source);
CREATE INDEX IF NOT EXISTS idx_rfq_comms_created ON rfq_communications(company_id, created_at);

-- ============================================================================
-- 3. rfq_communication_recipients: Multiple TO/CC recipients per communication
-- ============================================================================
CREATE TABLE IF NOT EXISTS rfq_communication_recipients (
    id TEXT PRIMARY KEY,
    communication_id TEXT NOT NULL REFERENCES rfq_communications(id) ON DELETE CASCADE,
    recipient_type TEXT NOT NULL,        -- 'to' | 'cc'
    user_id TEXT,                        -- NULL for external email addresses
    email TEXT NOT NULL,
    name TEXT,
    is_external INTEGER NOT NULL DEFAULT 0,  -- 1 if manually entered external address
    channel TEXT NOT NULL DEFAULT 'email',    -- 'email' | 'in_app' | 'both'
    delivery_status TEXT DEFAULT 'pending',   -- 'pending' | 'sent' | 'failed'
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_rfq_comm_recipients_comm ON rfq_communication_recipients(communication_id);
CREATE INDEX IF NOT EXISTS idx_rfq_comm_recipients_user ON rfq_communication_recipients(user_id);

-- ============================================================================
-- 4. Backfill workflow_step_id for existing rfq_department_tasks
--    Strategy: Use company's default active template (not workflow_instances)
--    Only where mapping is unambiguous (department appears once in template)
--    NULL department_id tasks are skipped safely.
-- ============================================================================
UPDATE rfq_department_tasks SET workflow_step_id = (
    SELECT wts.id
    FROM workflow_templates wt
    JOIN workflow_template_steps wts ON wts.template_id = wt.id
    WHERE wt.company_id = rfq_department_tasks.company_id
      AND wt.is_default = 1 AND wt.is_active = 1
      AND wts.department_id = rfq_department_tasks.department_id
      AND rfq_department_tasks.department_id IS NOT NULL
      -- Only backfill if department appears EXACTLY ONCE in the template
      AND (SELECT COUNT(*) FROM workflow_template_steps wts2
           WHERE wts2.template_id = wt.id
             AND wts2.department_id = rfq_department_tasks.department_id) = 1
)
WHERE workflow_step_id IS NULL
  AND department_id IS NOT NULL;
