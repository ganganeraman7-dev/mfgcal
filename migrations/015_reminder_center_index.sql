-- Composite index for Reminder Center queries (status + due_date filtering)
CREATE INDEX IF NOT EXISTS idx_rfqs_reminder ON rfqs(user_id, status, due_date);
