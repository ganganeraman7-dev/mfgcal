PRAGMA foreign_keys = OFF;
ALTER TABLE activity_assignment_history RENAME TO _aah_old;
CREATE TABLE activity_assignment_history (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, project_id TEXT NOT NULL, task_id TEXT NOT NULL, action TEXT NOT NULL CHECK(action IN ('auto_assigned', 'manual_assigned', 'reassigned', 'unassigned', 'department_changed')), from_department_id TEXT, to_department_id TEXT, from_department_name TEXT, to_department_name TEXT, from_user_id TEXT, to_user_id TEXT, from_user_name TEXT, to_user_name TEXT, reason TEXT, performed_by TEXT NOT NULL, performed_at TEXT NOT NULL DEFAULT (datetime('now')), FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE, FOREIGN KEY (task_id) REFERENCES project_tasks(id) ON DELETE CASCADE, FOREIGN KEY (from_department_id) REFERENCES departments(id) ON DELETE SET NULL, FOREIGN KEY (to_department_id) REFERENCES departments(id) ON DELETE SET NULL);
INSERT INTO activity_assignment_history SELECT * FROM _aah_old;
DROP TABLE _aah_old;
PRAGMA foreign_keys = ON;
