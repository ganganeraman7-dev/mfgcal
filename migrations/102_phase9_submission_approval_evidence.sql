-- Migration 102: Phase 9 — Submission, Approval & Evidence Schema
-- Phase 9.1: Schema & Status Machine Extension
-- Platform: Cloudflare D1 (SQLite)
--
-- This migration adds the foundational schema for the submission/approval/evidence workflow.
-- All changes are additive — existing data and behavior are fully backward-compatible.
--
-- Changes:
--   1. ALTER project_template_milestones — add approval & evidence config columns
--   2. ALTER project_tasks — add runtime approval flags
--   3. CREATE activity_approval_requests — approval lifecycle tracking
--   4. CREATE activity_evidence_requirements — evidence checklist per activity
--
-- NOTE: The 'submitted' status is enforced at application level via STATUS_TRANSITIONS map
-- (Architecture Decision #26). The existing CHECK constraint on project_tasks.status is NOT
-- recreated — D1/SQLite limitations make table recreation risky. The service layer is the
-- authoritative enforcement point.

-- ─── 1. ALTER project_template_milestones — Approval & Evidence Config ────────

ALTER TABLE project_template_milestones ADD COLUMN requires_approval INTEGER NOT NULL DEFAULT 0;
ALTER TABLE project_template_milestones ADD COLUMN approval_department_id TEXT REFERENCES departments(id) ON DELETE SET NULL;
ALTER TABLE project_template_milestones ADD COLUMN evidence_config TEXT DEFAULT NULL;

-- ─── 2. ALTER project_tasks — Runtime Approval Flags ──────────────────────────

ALTER TABLE project_tasks ADD COLUMN requires_approval INTEGER NOT NULL DEFAULT 0;
ALTER TABLE project_tasks ADD COLUMN approval_department_id TEXT REFERENCES departments(id) ON DELETE SET NULL;

-- ─── 3. CREATE activity_approval_requests ─────────────────────────────────────

CREATE TABLE IF NOT EXISTS activity_approval_requests (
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

CREATE INDEX IF NOT EXISTS idx_approval_requests_company_project ON activity_approval_requests(company_id, project_id);
CREATE INDEX IF NOT EXISTS idx_approval_requests_task ON activity_approval_requests(task_id);
CREATE INDEX IF NOT EXISTS idx_approval_requests_approver_status ON activity_approval_requests(approver_user_id, status);
CREATE INDEX IF NOT EXISTS idx_approval_requests_dept_status ON activity_approval_requests(approver_department_id, status);
CREATE INDEX IF NOT EXISTS idx_approval_requests_company_status ON activity_approval_requests(company_id, status);

-- ─── 4. CREATE activity_evidence_requirements ─────────────────────────────────

CREATE TABLE IF NOT EXISTS activity_evidence_requirements (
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

CREATE INDEX IF NOT EXISTS idx_evidence_requirements_task ON activity_evidence_requirements(task_id);
CREATE INDEX IF NOT EXISTS idx_evidence_requirements_project_status ON activity_evidence_requirements(project_id, is_required, is_satisfied);
CREATE INDEX IF NOT EXISTS idx_evidence_requirements_company_project ON activity_evidence_requirements(company_id, project_id);
