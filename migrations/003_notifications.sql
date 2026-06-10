-- Migration: Notifications system
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rfq_id TEXT REFERENCES rfqs(id) ON DELETE CASCADE,
  type TEXT NOT NULL, -- 'due_3days', 'due_tomorrow', 'due_today', 'overdue', 'followup_required'
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  link TEXT,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON notifications(user_id, is_read, created_at);

-- Add sound/notification settings columns
ALTER TABLE user_settings ADD COLUMN sound_enabled INTEGER NOT NULL DEFAULT 1;
ALTER TABLE user_settings ADD COLUMN due_date_reminders INTEGER NOT NULL DEFAULT 1;
ALTER TABLE user_settings ADD COLUMN overdue_reminders INTEGER NOT NULL DEFAULT 1;
ALTER TABLE user_settings ADD COLUMN desktop_notifications INTEGER NOT NULL DEFAULT 0;
