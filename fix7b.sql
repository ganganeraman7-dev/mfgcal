PRAGMA foreign_keys = OFF;
ALTER TABLE milestone_readiness_requirements RENAME TO _mrr_old2;
CREATE TABLE milestone_readiness_requirements (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, project_id TEXT NOT NULL, milestone_task_id TEXT NOT NULL, required_task_id TEXT NOT NULL, requirement_type TEXT NOT NULL DEFAULT 'task_completion', completion_criteria TEXT, sort_order INTEGER NOT NULL DEFAULT 0, notes TEXT, is_active INTEGER NOT NULL DEFAULT 1, created_by TEXT NOT NULL, updated_by TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')), FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE, FOREIGN KEY (milestone_task_id) REFERENCES project_tasks(id) ON DELETE CASCADE, FOREIGN KEY (required_task_id) REFERENCES project_tasks(id) ON DELETE CASCADE);
INSERT INTO milestone_readiness_requirements SELECT * FROM _mrr_old2;
DROP TABLE _mrr_old2;
PRAGMA foreign_keys = ON;
