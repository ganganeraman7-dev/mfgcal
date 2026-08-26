PRAGMA foreign_keys = OFF;
ALTER TABLE project_milestones RENAME TO _pm_old2;
CREATE TABLE project_milestones (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, project_id TEXT NOT NULL, task_id TEXT NOT NULL, milestone_name TEXT NOT NULL, planned_date TEXT, actual_date TEXT, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','reached','missed','skipped')), is_critical INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')), FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE, FOREIGN KEY (task_id) REFERENCES project_tasks(id) ON DELETE CASCADE);
INSERT INTO project_milestones SELECT * FROM _pm_old2;
DROP TABLE _pm_old2;
PRAGMA foreign_keys = ON;
