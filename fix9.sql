PRAGMA foreign_keys = OFF;
ALTER TABLE activity_communication_recipients RENAME TO _acr_old;
CREATE TABLE activity_communication_recipients (id TEXT PRIMARY KEY, communication_id TEXT NOT NULL REFERENCES activity_communications(id) ON DELETE CASCADE, recipient_user_id TEXT NOT NULL, recipient_type TEXT NOT NULL DEFAULT 'to', delivery_channel TEXT NOT NULL DEFAULT 'both', in_app_status TEXT NOT NULL DEFAULT 'pending', email_status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL DEFAULT (datetime('now')));
INSERT INTO activity_communication_recipients SELECT * FROM _acr_old;
DROP TABLE _acr_old;
PRAGMA foreign_keys = ON;
