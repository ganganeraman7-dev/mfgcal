-- Migration 122: Per-RFQ Workflow Stage Foundation (Phase B1)
-- ===========================================================
--
-- PURPOSE
-- -------
-- Give each RFQ its OWN immutable snapshot of the workflow stages derived from
-- the workflow template that was selected when the RFQ was created. This is the
-- foundation for future dynamic ownership. It is ADDITIVE ONLY and changes no
-- existing behavior:
--   - WORKFLOW_MATRIX (src/lib/workflow/ownership-matrix.ts) is untouched and
--     remains the live ownership source for the current pipeline.
--   - No existing table is altered; no data is mutated.
--
-- WHY A NEW TABLE (non-duplication)
-- ---------------------------------
-- None of the existing tables is a per-RFQ, sequence-ordered, department_id-owned,
-- template-step-referenced IMMUTABLE snapshot:
--   * workflow_template_steps — MUTABLE master step definitions per template
--     (editing them would change every RFQ that joins to them).
--   * workflow_instances — a CURSOR (current_step_id/sequence) into the live steps.
--   * workflow_step_completions — an EVENT LOG referencing live step ids.
--   * rfq_stage_targets — SLA tracker keyed by a legacy stage STRING and owner-by
--     NAME; cannot represent a template where a department appears in multiple
--     stages, has no department_id/sequence/parallel_group/template refs.
--   * rfq_department_targets / rfq_department_tasks — per-department SLA and the
--     execution TASK leaf; not stage definitions.
-- rfq_workflow_stages is the snapshot layer that sits BETWEEN the mutable template
-- and the execution tables.
--
-- SNAPSHOT SEMANTICS
-- ------------------
-- Stage fields (name, sequence, owning department_id, duration, parallel/mandatory)
-- are COPIED into this table at creation. The template/step references are kept for
-- traceability but use ON DELETE SET NULL, so editing OR deleting a template/step
-- later never mutates or deletes an existing RFQ's stages. Historical RFQs are
-- therefore stable.
--
-- OWNERSHIP
-- ---------
-- owning_department_id (by ID) is the authoritative stage owner — NOT a department
-- NAME and NOT an AccessType. owning_role_id / assigned_user_id are nullable in B1
-- (a stage need not resolve to exactly one role yet).
--
-- STATUS
-- ------
-- Reuses the canonical project_tasks lifecycle vocabulary (migration 087):
-- ('not_started','in_progress','completed','skipped','blocked'). The B1 spec's
-- "pending" maps to the canonical "not_started" — no duplicate status system.

CREATE TABLE IF NOT EXISTS rfq_workflow_stages (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    rfq_id TEXT NOT NULL REFERENCES rfqs(id) ON DELETE CASCADE,

    -- Snapshot provenance (nullable + SET NULL so template/step edits or deletes
    -- never cascade-mutate or remove an RFQ's stage snapshot).
    workflow_template_id TEXT REFERENCES workflow_templates(id) ON DELETE SET NULL,
    workflow_template_step_id TEXT,   -- soft reference to the originating step id (no hard FK: steps are mutable/rebuildable)

    -- Snapshotted stage definition (copied at creation).
    stage_sequence INTEGER NOT NULL,
    stage_name TEXT NOT NULL,
    stage_slug TEXT NOT NULL,

    -- Authoritative ownership by department_id (not name, not AccessType).
    owning_department_id TEXT REFERENCES departments(id) ON DELETE SET NULL,
    owning_role_id TEXT REFERENCES company_roles(id) ON DELETE SET NULL,   -- nullable in B1
    assigned_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,         -- nullable in B1

    duration_days INTEGER NOT NULL DEFAULT 1,
    is_parallel INTEGER NOT NULL DEFAULT 0,
    parallel_group INTEGER,
    is_mandatory INTEGER NOT NULL DEFAULT 1,

    status TEXT NOT NULL DEFAULT 'not_started'
        CHECK (status IN ('not_started','in_progress','completed','skipped','blocked')),

    entered_at TEXT,
    started_at TEXT,
    completed_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),

    -- Prevent duplicate stages for the same (rfq, sequence, owning department) while
    -- still allowing multiple parallel departments to share a sequence.
    UNIQUE (rfq_id, stage_sequence, owning_department_id)
);

CREATE INDEX IF NOT EXISTS idx_rfq_workflow_stages_rfq ON rfq_workflow_stages(rfq_id);
CREATE INDEX IF NOT EXISTS idx_rfq_workflow_stages_rfq_seq ON rfq_workflow_stages(rfq_id, stage_sequence);
CREATE INDEX IF NOT EXISTS idx_rfq_workflow_stages_company ON rfq_workflow_stages(company_id);
CREATE INDEX IF NOT EXISTS idx_rfq_workflow_stages_template ON rfq_workflow_stages(workflow_template_id);
CREATE INDEX IF NOT EXISTS idx_rfq_workflow_stages_department ON rfq_workflow_stages(owning_department_id) WHERE owning_department_id IS NOT NULL;

-- Post-migration validation (manual):
--   PRAGMA foreign_key_check;
--   SELECT name FROM sqlite_master WHERE type='table' AND name='rfq_workflow_stages';
