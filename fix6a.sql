PRAGMA foreign_keys = OFF;
ALTER TABLE project_comments RENAME TO _pc_old;
CREATE TABLE project_comments (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, project_id TEXT NOT NULL, activity_id TEXT, parent_comment_id TEXT, author_id TEXT NOT NULL, content TEXT NOT NULL, content_format TEXT DEFAULT 'plain', is_edited INTEGER NOT NULL DEFAULT 0, edited_at TEXT, is_deleted INTEGER NOT NULL DEFAULT 0, deleted_at TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')), FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE, FOREIGN KEY (activity_id) REFERENCES project_tasks(id) ON DELETE SET NULL, FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE);
INSERT INTO project_comments SELECT * FROM _pc_old;
DROP TABLE _pc_old;
PRAGMA foreign_keys = ON;
