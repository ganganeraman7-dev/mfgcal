-- Migration 090: Documents & Comments for Project Execution
-- Phase 7.3: Extend existing Document Engine with project/activity scoping + Comments system
-- Platform: Cloudflare D1 (SQLite)
--
-- EXTENDS existing documents table (Migration 033) with:
--   - project_id: Link documents to a project
--   - activity_id: Link documents to a specific project activity
--
-- CREATES comments table for project-level and activity-level collaboration.
--
-- DOES NOT create new document tables, upload services, or storage systems.
-- Reuses: R2, document_versions, document_activity_logs, existing Document Engine.

-- ─── 1. Extend documents table with project/activity scope ────────────────────

ALTER TABLE documents ADD COLUMN project_id TEXT REFERENCES projects(id) ON DELETE SET NULL;
ALTER TABLE documents ADD COLUMN activity_id TEXT REFERENCES project_tasks(id) ON DELETE SET NULL;

-- Indexes for project and activity document lookups
CREATE INDEX IF NOT EXISTS idx_documents_project ON documents(project_id);
CREATE INDEX IF NOT EXISTS idx_documents_activity ON documents(activity_id);
CREATE INDEX IF NOT EXISTS idx_documents_project_company ON documents(company_id, project_id);
CREATE INDEX IF NOT EXISTS idx_documents_activity_company ON documents(company_id, activity_id);

-- ─── 2. Comments table — Project-level and Activity-level ─────────────────────

CREATE TABLE IF NOT EXISTS project_comments (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    activity_id TEXT REFERENCES project_tasks(id) ON DELETE CASCADE,
    parent_comment_id TEXT REFERENCES project_comments(id) ON DELETE CASCADE,
    author_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    content TEXT NOT NULL,
    content_format TEXT NOT NULL DEFAULT 'plain' CHECK(content_format IN ('plain', 'rich')),
    is_edited INTEGER NOT NULL DEFAULT 0,
    edited_at TEXT,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    deleted_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_comments_company ON project_comments(company_id);
CREATE INDEX IF NOT EXISTS idx_comments_project ON project_comments(project_id);
CREATE INDEX IF NOT EXISTS idx_comments_activity ON project_comments(activity_id);
CREATE INDEX IF NOT EXISTS idx_comments_parent ON project_comments(parent_comment_id);
CREATE INDEX IF NOT EXISTS idx_comments_author ON project_comments(author_id);
CREATE INDEX IF NOT EXISTS idx_comments_project_created ON project_comments(project_id, created_at);
CREATE INDEX IF NOT EXISTS idx_comments_activity_created ON project_comments(activity_id, created_at);
