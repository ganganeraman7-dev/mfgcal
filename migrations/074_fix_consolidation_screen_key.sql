-- Migration 074: Fix screen_key for Product Development consolidation steps
--
-- Problem: Migration 072 set screen_key='consolidation' for PD steps after parallel steps,
-- but it requires the step to currently have screen_key='document_review'. If another
-- migration or template update changed the step, or if the step was created after 072 ran,
-- it may still have the default 'document_review' screen_key.
--
-- This migration ensures ANY Product Development step that appears AFTER a parallel group
-- (and is NOT the first PD step in the template) gets screen_key='consolidation'.
-- This is the definitive rule: if PD appears after parallel steps, it's consolidation.

-- Fix: Product Development steps that come after any parallel step and still have 'document_review'
UPDATE workflow_template_steps SET screen_key = 'consolidation'
WHERE LOWER(department_name) IN ('product development', 'pd', 'design', 'engineering')
  AND is_parallel = 0
  AND screen_key = 'document_review'
  AND sequence > (
    SELECT COALESCE(MAX(wts2.sequence), 0)
    FROM workflow_template_steps wts2
    WHERE wts2.template_id = workflow_template_steps.template_id
      AND wts2.is_parallel = 1
  )
  AND EXISTS (
    SELECT 1 FROM workflow_template_steps wts3
    WHERE wts3.template_id = workflow_template_steps.template_id
      AND wts3.is_parallel = 1
  );
