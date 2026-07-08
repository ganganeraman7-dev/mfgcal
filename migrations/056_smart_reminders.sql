-- Migration 056: Smart Reminder & Escalation System
-- Records all manual reminders and escalations sent by BD/Management/Admin

CREATE TABLE IF NOT EXISTS rfq_reminders (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL,
  rfq_id TEXT NOT NULL,
  reminder_type TEXT NOT NULL DEFAULT 'reminder',  -- 'reminder' | 'escalation'
  sent_by TEXT NOT NULL,
  sent_to_email TEXT NOT NULL,
  sent_to_user_id TEXT,
  escalation_targets TEXT,  -- JSON array for escalation recipients
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  reason TEXT,  -- optional escalation reason
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_rfq_reminders_rfq ON rfq_reminders(rfq_id);
CREATE INDEX IF NOT EXISTS idx_rfq_reminders_company ON rfq_reminders(company_id);
CREATE INDEX IF NOT EXISTS idx_rfq_reminders_cooldown ON rfq_reminders(rfq_id, reminder_type, created_at);
