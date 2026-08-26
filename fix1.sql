PRAGMA foreign_keys = OFF;
ALTER TABLE project_timeline_events RENAME TO _pte_old;
CREATE TABLE project_timeline_events (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, project_id TEXT NOT NULL, task_id TEXT, event_type TEXT NOT NULL, event_title TEXT NOT NULL, event_description TEXT, event_data TEXT, performed_by TEXT NOT NULL, performed_by_name TEXT, performed_at TEXT NOT NULL DEFAULT (datetime('now')), FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE, FOREIGN KEY (task_id) REFERENCES project_tasks(id) ON DELETE SET NULL);
INSERT INTO project_timeline_events SELECT * FROM _pte_old;
DROP TABLE _pte_old;
PRAGMA foreign_keys = ON;
