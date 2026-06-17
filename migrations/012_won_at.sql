-- Add won_at timestamp to track when RFQ was won (for lead time KPI)
ALTER TABLE rfqs ADD COLUMN won_at TEXT;

-- Backfill won_at from activity log (status_changed or won events)
UPDATE rfqs SET won_at = (
  SELECT a.created_at FROM activity a
  WHERE a.entity_id = rfqs.id AND a.entity_type = 'rfq'
  AND (a.type = 'won' OR (a.type = 'status_changed' AND a.description LIKE '%won%'))
  ORDER BY a.created_at DESC LIMIT 1
) WHERE status = 'won' AND won_at IS NULL;

-- Fallback: if no activity found, use updated_at
UPDATE rfqs SET won_at = updated_at WHERE status = 'won' AND won_at IS NULL;
