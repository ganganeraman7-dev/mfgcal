-- Migration 118b: Fix broken FK references to project_tasks_old
-- The table recreation in 118 caused SQLite to update FK references
-- in dependent tables to point to the renamed "project_tasks_old" table.
-- This migration fixes all affected tables.

PRAGMA foreign_keys = OFF;

-- Fix project_timeline_events (causes INSERT failure on status change)
ALTER TABLE project_timeline_events RENAME TO project_timeline_events_broken;
CREATE TABLE project_timeline_events (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    project_id TEXT NOT NULL,
    task_id TEXT,
    event_type TEXT NOT NULL,
    event_title TEXT NOT NULL,
    event_description TEXT,
    event_data TEXT,
    performed_by TEXT NOT NULL,
    performed_by_name TEXT,
    performed_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    FOREIGN KEY (task_id) REFERENCES project_tasks(id) ON DELETE SET NULL
);
INSERT INTO project_timeline_events SELECT * FROM project_timeline_events_broken;
DROP TABLE project_timeline_events_broken;
CREATE INDEX IF NOT EXISTS idx_timeline_events_project ON project_timeline_events(project_id, performed_at DESC);
CREATE INDEX IF NOT EXISTS idx_timeline_events_company ON project_timeline_events(company_id);
CREATE INDEX IF NOT EXISTS idx_timeline_events_task ON project_timeline_events(task_id) WHERE task_id IS NOT NULL;

-- Fix project_task_dependencies
ALTER TABLE project_task_dependencies RENAME TO project_task_dependencies_broken;
CREATE TABLE project_task_dependencies (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    project_id TEXT NOT NULL,
    predecessor_task_id TEXT NOT NULL,
    successor_task_id TEXT NOT NULL,
    dependency_type TEXT NOT NULL CHECK(dependency_type IN ('FS','SS','FF','SF')),
    lag_days INTEGER NOT NULL DEFAULT 0,
    source_dependency_id TEXT,
    created_by TEXT NOT NULL,
    updated_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    is_active INTEGER NOT NULL DEFAULT 1,
    UNIQUE(project_id, predecessor_task_id, successor_task_id),
    CHECK(predecessor_task_id != successor_task_id),
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    FOREIGN KEY (predecessor_task_id) REFERENCES project_tasks(id) ON DELETE CASCADE,
    FOREIGN KEY (successor_task_id) REFERENCES project_tasks(id) ON DELETE CASCADE
);
INSERT INTO project_task_dependencies SELECT * FROM project_task_dependencies_broken;
DROP TABLE project_task_dependencies_broken;
CREATE INDEX IF NOT EXISTS idx_task_deps_project ON project_task_dependencies(project_id);
CREATE INDEX IF NOT EXISTS idx_task_deps_predecessor ON project_task_dependencies(predecessor_task_id);
CREATE INDEX IF NOT EXISTS idx_task_deps_successor ON project_task_dependencies(successor_task_id);
CREATE INDEX IF NOT EXISTS idx_task_deps_company ON project_task_dependencies(company_id);

-- Fix documents
ALTER TABLE documents RENAME TO documents_broken;
CREATE TABLE documents (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    rfq_id TEXT REFERENCES rfqs(id) ON DELETE SET NULL,
    revision_id TEXT REFERENCES rfq_revisions(id) ON DELETE SET NULL,
    department_id TEXT REFERENCES departments(id) ON DELETE SET NULL,
    category TEXT NOT NULL,
    file_name TEXT NOT NULL,
    original_name TEXT NOT NULL,
    file_extension TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    checksum TEXT NOT NULL,
    storage_path TEXT NOT NULL,
    current_version INTEGER NOT NULL DEFAULT 1,
    approval_status TEXT NOT NULL DEFAULT 'none',
    is_locked INTEGER NOT NULL DEFAULT 0,
    uploaded_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    source_type TEXT NOT NULL DEFAULT 'customer',
    child_part_id TEXT,
    document_name TEXT,
    remarks TEXT,
    project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
    activity_id TEXT REFERENCES project_tasks(id) ON DELETE SET NULL
);
INSERT INTO documents SELECT * FROM documents_broken;
DROP TABLE documents_broken;
CREATE INDEX IF NOT EXISTS idx_documents_company ON documents(company_id);
CREATE INDEX IF NOT EXISTS idx_documents_rfq ON documents(rfq_id);
CREATE INDEX IF NOT EXISTS idx_documents_project ON documents(project_id);
CREATE INDEX IF NOT EXISTS idx_documents_activity ON documents(activity_id) WHERE activity_id IS NOT NULL;

-- Fix project_milestones
ALTER TABLE project_milestones RENAME TO project_milestones_broken;
CREATE TABLE project_milestones (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    project_id TEXT NOT NULL,
    task_id TEXT NOT NULL,
    milestone_name TEXT NOT NULL,
    planned_date TEXT,
    actual_date TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','reached','missed','skipped')),
    is_critical INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    FOREIGN KEY (task_id) REFERENCES project_tasks(id) ON DELETE CASCADE
);
INSERT INTO project_milestones SELECT * FROM project_milestones_broken;
DROP TABLE project_milestones_broken;

-- Fix project_comments
ALTER TABLE project_comments RENAME TO project_comments_broken;
CREATE TABLE project_comments (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    project_id TEXT NOT NULL,
    task_id TEXT,
    comment_text TEXT NOT NULL,
    comment_type TEXT NOT NULL DEFAULT 'general',
    author_id TEXT NOT NULL,
    author_name TEXT,
    parent_comment_id TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    FOREIGN KEY (task_id) REFERENCES project_tasks(id) ON DELETE SET NULL,
    FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE
);
INSERT INTO project_comments SELECT * FROM project_comments_broken;
DROP TABLE project_comments_broken;

-- Fix activity_assignment_history
ALTER TABLE activity_assignment_history RENAME TO activity_assignment_history_broken;
CREATE TABLE activity_assignment_history (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    project_id TEXT NOT NULL,
    task_id TEXT NOT NULL,
    action TEXT NOT NULL CHECK(action IN ('auto_assigned', 'manual_assigned', 'reassigned', 'unassigned', 'department_changed')),
    from_department_id TEXT,
    to_department_id TEXT,
    from_department_name TEXT,
    to_department_name TEXT,
    from_user_id TEXT,
    to_user_id TEXT,
    from_user_name TEXT,
    to_user_name TEXT,
    reason TEXT,
    performed_by TEXT NOT NULL,
    performed_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    FOREIGN KEY (task_id) REFERENCES project_tasks(id) ON DELETE CASCADE,
    FOREIGN KEY (from_department_id) REFERENCES departments(id) ON DELETE SET NULL,
    FOREIGN KEY (to_department_id) REFERENCES departments(id) ON DELETE SET NULL
);
INSERT INTO activity_assignment_history SELECT * FROM activity_assignment_history_broken;
DROP TABLE activity_assignment_history_broken;

-- Fix activity_approval_requests
ALTER TABLE activity_approval_requests RENAME TO activity_approval_requests_broken;
CREATE TABLE activity_approval_requests (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    project_id TEXT NOT NULL,
    task_id TEXT NOT NULL,
    requested_by TEXT NOT NULL,
    approver_user_id TEXT,
    approver_department_id TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
    requested_at TEXT NOT NULL DEFAULT (datetime('now')),
    decided_at TEXT,
    decision_remarks TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    FOREIGN KEY (task_id) REFERENCES project_tasks(id) ON DELETE CASCADE,
    FOREIGN KEY (requested_by) REFERENCES users(id),
    FOREIGN KEY (approver_user_id) REFERENCES users(id),
    FOREIGN KEY (approver_department_id) REFERENCES departments(id) ON DELETE SET NULL
);
INSERT INTO activity_approval_requests SELECT * FROM activity_approval_requests_broken;
DROP TABLE activity_approval_requests_broken;
CREATE INDEX IF NOT EXISTS idx_approval_requests_company_project ON activity_approval_requests(company_id, project_id);
CREATE INDEX IF NOT EXISTS idx_approval_requests_task ON activity_approval_requests(task_id);
CREATE INDEX IF NOT EXISTS idx_approval_requests_approver_status ON activity_approval_requests(approver_user_id, status);
CREATE INDEX IF NOT EXISTS idx_approval_requests_dept_status ON activity_approval_requests(approver_department_id, status);
CREATE INDEX IF NOT EXISTS idx_approval_requests_company_status ON activity_approval_requests(company_id, status);

-- Fix activity_evidence_requirements
ALTER TABLE activity_evidence_requirements RENAME TO activity_evidence_requirements_broken;
CREATE TABLE activity_evidence_requirements (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    project_id TEXT NOT NULL,
    task_id TEXT NOT NULL,
    requirement_label TEXT NOT NULL,
    document_category TEXT NOT NULL,
    is_required INTEGER NOT NULL DEFAULT 1,
    is_satisfied INTEGER NOT NULL DEFAULT 0,
    satisfied_document_id TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    FOREIGN KEY (task_id) REFERENCES project_tasks(id) ON DELETE CASCADE,
    FOREIGN KEY (satisfied_document_id) REFERENCES documents(id) ON DELETE SET NULL
);
INSERT INTO activity_evidence_requirements SELECT * FROM activity_evidence_requirements_broken;
DROP TABLE activity_evidence_requirements_broken;
CREATE INDEX IF NOT EXISTS idx_evidence_requirements_task ON activity_evidence_requirements(task_id);
CREATE INDEX IF NOT EXISTS idx_evidence_requirements_company_project ON activity_evidence_requirements(company_id, project_id);

-- Fix activity_communications
ALTER TABLE activity_communications RENAME TO activity_communications_broken;
CREATE TABLE activity_communications (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    task_id TEXT NOT NULL REFERENCES project_tasks(id) ON DELETE CASCADE,
    communication_type TEXT NOT NULL CHECK(communication_type IN ('reminder', 'escalation', 'update', 'assignment', 'reassignment', 'unassignment', 'dependency_ready', 'approval_requested', 'approval_approved', 'approval_rejected', 'approval_resubmitted')),
    communication_source TEXT NOT NULL CHECK(communication_source IN ('automatic', 'manual')),
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    send_in_app INTEGER NOT NULL DEFAULT 1,
    send_email INTEGER NOT NULL DEFAULT 0,
    delivery_status TEXT NOT NULL DEFAULT 'pending' CHECK(delivery_status IN ('pending', 'partial', 'sent', 'failed')),
    idempotency_key TEXT,
    effective_due_date TEXT,
    sent_by TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(idempotency_key)
);
INSERT INTO activity_communications SELECT * FROM activity_communications_broken;
DROP TABLE activity_communications_broken;
CREATE INDEX IF NOT EXISTS idx_activity_comms_project ON activity_communications(project_id);
CREATE INDEX IF NOT EXISTS idx_activity_comms_task ON activity_communications(task_id);
CREATE INDEX IF NOT EXISTS idx_activity_comms_company ON activity_communications(company_id);

-- Fix milestone_readiness_requirements
ALTER TABLE milestone_readiness_requirements RENAME TO milestone_readiness_requirements_broken;
CREATE TABLE milestone_readiness_requirements (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    project_id TEXT NOT NULL,
    milestone_task_id TEXT NOT NULL,
    required_task_id TEXT NOT NULL,
    requirement_type TEXT NOT NULL DEFAULT 'task_completion',
    is_satisfied INTEGER NOT NULL DEFAULT 0,
    satisfied_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    FOREIGN KEY (milestone_task_id) REFERENCES project_tasks(id) ON DELETE CASCADE,
    FOREIGN KEY (required_task_id) REFERENCES project_tasks(id) ON DELETE CASCADE
);
INSERT INTO milestone_readiness_requirements SELECT * FROM milestone_readiness_requirements_broken;
DROP TABLE milestone_readiness_requirements_broken;

-- Fix milestone_readiness_rules
ALTER TABLE milestone_readiness_rules RENAME TO milestone_readiness_rules_broken;
CREATE TABLE milestone_readiness_rules (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    project_id TEXT NOT NULL,
    milestone_task_id TEXT NOT NULL,
    rule_type TEXT NOT NULL,
    rule_config TEXT,
    is_satisfied INTEGER NOT NULL DEFAULT 0,
    satisfied_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    FOREIGN KEY (milestone_task_id) REFERENCES project_tasks(id) ON DELETE CASCADE
);
INSERT INTO milestone_readiness_rules SELECT * FROM milestone_readiness_rules_broken;
DROP TABLE milestone_readiness_rules_broken;

-- Fix milestone_readiness_state
ALTER TABLE milestone_readiness_state RENAME TO milestone_readiness_state_broken;
CREATE TABLE milestone_readiness_state (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    project_id TEXT NOT NULL,
    milestone_task_id TEXT NOT NULL UNIQUE,
    is_ready INTEGER NOT NULL DEFAULT 0,
    readiness_percentage INTEGER NOT NULL DEFAULT 0,
    last_evaluated_at TEXT,
    became_ready_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    FOREIGN KEY (milestone_task_id) REFERENCES project_tasks(id) ON DELETE CASCADE
);
INSERT INTO milestone_readiness_state SELECT * FROM milestone_readiness_state_broken;
DROP TABLE milestone_readiness_state_broken;

PRAGMA foreign_keys = ON;
