-- Migration 130: Activity Format — ONE effective format invariant (DB-level)
-- Feature hardening for Activity Format / Sample Documents (Migration 129).
--
-- Business rule: an activity has ZERO or ONE effective format/sample.
--
-- Migration 129 created:
--   project_template_milestone_formats  UNIQUE(milestone_id, document_id)
--   project_task_formats                UNIQUE(task_id, document_id)
-- Those pair-uniques only stop the SAME document being mapped twice; they do
-- NOT prevent two DIFFERENT documents mapping to the same milestone/task:
--   milestone X -> document A
--   milestone X -> document B   (allowed by 129 — undesirable)
--
-- This migration adds the hard invariant: at most ONE mapping row per milestone
-- and at most ONE mapping row per task. Combined with the service-level UPSERT
-- (attach now removes any existing mapping first) and the deterministic resolver
-- (ORDER BY created_at DESC, id DESC), this guarantees a single effective format.
--
-- SAFETY / CONVENTIONS:
--   - Additive only. No table/column altered, no data deleted.
--   - Uses CREATE UNIQUE INDEX IF NOT EXISTS (idempotent, matches existing
--     migration style, e.g. 129/128).
--   - The 129 pair-unique indexes remain in place (harmless; the single-column
--     unique index below is strictly stronger).
--   - Activity Format is a NEW feature: migration 129 is not yet deployed and no
--     production rows exist, so creating a single-column UNIQUE index cannot
--     conflict with existing data. (If duplicate rows ever existed at apply
--     time, index creation would fail loudly — the correct, non-destructive
--     behavior; we deliberately do NOT blind-delete data to force it through.)

-- One template format per template activity (milestone).
CREATE UNIQUE INDEX IF NOT EXISTS uq_ptmf_one_per_milestone
    ON project_template_milestone_formats(milestone_id);

-- One project-specific format override per project activity (task).
CREATE UNIQUE INDEX IF NOT EXISTS uq_ptf_one_per_task
    ON project_task_formats(task_id);
