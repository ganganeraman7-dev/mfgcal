-- Migration 077: Fix screen_key for the second pricing/commercial department occurrence
--
-- Problem: Migration 072's rule #4 (set quote_preparation for pricing depts after management_approval)
-- depends on the management_approval step already being seeded by rules #1-#2.
-- If those rules didn't match (e.g., department name was slightly different, or the
-- responsibility column wasn't set), the second Commercial/Pricing step retains
-- 'document_review' instead of getting 'quote_preparation'.
--
-- Fix: Directly identify pricing/commercial departments that appear AFTER a
-- management_approval step in the same template and set their screen_key to 'quote_preparation'.
-- This is idempotent — it won't affect steps that are already correctly set.

-- Strategy:
-- 1. Find all steps where department_name matches pricing patterns
-- 2. That currently have screen_key = 'document_review' (wrong) or 'cost_entry' (wrong for 2nd occurrence)
-- 3. That have sequence > the management_approval step in the same template
-- 4. Set them to 'quote_preparation'

-- Fix steps stuck at 'document_review' that should be 'quote_preparation'
UPDATE workflow_template_steps SET screen_key = 'quote_preparation'
WHERE screen_key = 'document_review'
  AND is_parallel = 0
  AND LOWER(department_name) IN ('commercial', 'customer pricing', 'costing', 'pricing', 'quotation', 'quotations')
  AND EXISTS (
    SELECT 1 FROM workflow_template_steps mgmt
    WHERE mgmt.template_id = workflow_template_steps.template_id
      AND mgmt.sequence < workflow_template_steps.sequence
      AND mgmt.is_parallel = 0
      AND (
        mgmt.screen_key = 'management_approval'
        OR LOWER(mgmt.department_name) IN ('management', 'management review', 'director', 'gm approval', 'general manager')
      )
  );

-- Also fix steps stuck at 'cost_entry' that should be 'quote_preparation'
-- (if migration 072 rule #3 ran but rule #4 failed)
UPDATE workflow_template_steps SET screen_key = 'quote_preparation'
WHERE screen_key = 'cost_entry'
  AND is_parallel = 0
  AND sequence > (
    SELECT MIN(mgmt.sequence) FROM workflow_template_steps mgmt
    WHERE mgmt.template_id = workflow_template_steps.template_id
      AND mgmt.is_parallel = 0
      AND (
        mgmt.screen_key = 'management_approval'
        OR LOWER(mgmt.department_name) IN ('management', 'management review', 'director', 'gm approval', 'general manager')
      )
  );

-- Also fix RFQ status for any RFQ currently at the affected step.
-- If an RFQ's workflow_instance points to a step that was just corrected,
-- its rfq.status should reflect 'quote_ready' (the legacy equivalent of 'quote_preparation').
-- We use a JOIN to find active workflow instances pointing to these now-corrected steps.
UPDATE rfqs SET status = 'quote_ready', updated_at = datetime('now')
WHERE id IN (
  SELECT wi.rfq_id FROM workflow_instances wi
  JOIN workflow_template_steps wts ON wi.current_step_id = wts.id
  WHERE wi.status = 'active'
    AND wts.screen_key = 'quote_preparation'
)
AND status NOT IN ('won', 'lost', 'cancelled', 'completed', 'quote_ready');
