-- FTG Notification History
CREATE TABLE IF NOT EXISTS ftg_notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  type TEXT NOT NULL,
  recipient TEXT NOT NULL,
  subject TEXT NOT NULL,
  resource_id TEXT,
  sent INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ftg_notifications_user ON ftg_notifications(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_ftg_notifications_type ON ftg_notifications(type, created_at);
