-- ============================================================
-- 052: Instant RFQ → Product Development handoff
-- ------------------------------------------------------------
-- Creating an RFQ is an INSTANT action, not a pending workflow stage.
-- A saved RFQ must never sit in the entry stage ('new') as a "Create RFQ"
-- task in Business Development's queue. Every already-saved (non-draft) RFQ
-- still parked in 'new' is therefore handed off to Product Development
-- ('reviewing'), which becomes the current owner.
--
-- Drafts (is_draft = 1) are work-in-progress and are intentionally left in
-- 'new' — they are excluded from every work queue and only finalise into
-- 'reviewing' when the user saves them.
-- ============================================================

-- Record the stage change for the audit trail / timeline before mutating.
INSERT INTO rfq_status_history (id, company_id, rfq_id, old_status, new_status, changed_by, change_reason, changed_at)
SELECT
  lower(hex(randomblob(16))),
  r.company_id,
  r.id,
  'new',
  'reviewing',
  r.user_id,
  'Migration 052: RFQ creation made instant — ownership transferred to Product Development',
  datetime('now')
FROM rfqs r
WHERE r.status = 'new' AND COALESCE(r.is_draft, 0) = 0;

-- Hand the RFQs off to Product Development.
UPDATE rfqs
SET status = 'reviewing', updated_at = datetime('now')
WHERE status = 'new' AND COALESCE(is_draft, 0) = 0;

-- Normalise the legacy 'rfq_received' alias the same way.
INSERT INTO rfq_status_history (id, company_id, rfq_id, old_status, new_status, changed_by, change_reason, changed_at)
SELECT
  lower(hex(randomblob(16))),
  r.company_id,
  r.id,
  'rfq_received',
  'reviewing',
  r.user_id,
  'Migration 052: RFQ creation made instant — ownership transferred to Product Development',
  datetime('now')
FROM rfqs r
WHERE r.status = 'rfq_received' AND COALESCE(r.is_draft, 0) = 0;

UPDATE rfqs
SET status = 'reviewing', updated_at = datetime('now')
WHERE status = 'rfq_received' AND COALESCE(is_draft, 0) = 0;
