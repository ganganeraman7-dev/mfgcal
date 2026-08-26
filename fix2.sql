PRAGMA foreign_keys = OFF;
ALTER TABLE project_task_dependencies RENAME TO _ptd_old;
CREATE TABLE project_task_dependencies (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, project_id TEXT NOT NULL, predecessor_task_id TEXT NOT NULL, successor_task_id TEXT NOT NULL, dependency_type TEXT NOT NULL CHECK(dependency_type IN ('FS','SS','FF','SF')), lag_days INTEGER NOT NULL DEFAULT 0, source_dependency_id TEXT, created_by TEXT NOT NULL, updated_by TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')), is_active INTEGER NOT NULL DEFAULT 1, UNIQUE(project_id, predecessor_task_id, successor_task_id), CHECK(predecessor_task_id != successor_task_id), FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE, FOREIGN KEY (predecessor_task_id) REFERENCES project_tasks(id) ON DELETE CASCADE, FOREIGN KEY (successor_task_id) REFERENCES project_tasks(id) ON DELETE CASCADE);
INSERT INTO project_task_dependencies SELECT * FROM _ptd_old;
DROP TABLE _ptd_old;
PRAGMA foreign_keys = ON;
