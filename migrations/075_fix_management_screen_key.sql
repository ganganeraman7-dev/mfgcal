-- Migration 075: Fix Management steps with incorrect screen_key
--
-- Problem: Migration 072 may not have caught all Management steps if:
-- 1. The departments table didn't have responsibility='approval' set
-- 2. The department_name didn't exactly match the hardcoded list
--
-- This migration catches any remaining Management-type steps that still
-- have the default 'document_review' screen_key and corrects them to
-- 'management_approval'.

-- Match by common management department names (case-insensitive)
UPDATE workflow_template_steps SET screen_key = 'management_approval'
WHERE screen_key = 'document_review'
  AND LOWER(TRIM(department_name)) IN (
    'management',
    'management review',
    'director',
    'gm approval',
    'general manager',
    'managing director',
    'md approval',
    'ceo approval',
    'vp approval'
  );

-- Match by departments table responsibility (if set)
UPDATE workflow_template_steps SET screen_key = 'management_approval'
WHERE screen_key = 'document_review'
  AND id IN (
    SELECT wts.id FROM workflow_template_steps wts
    JOIN workflow_templates wt ON wts.template_id = wt.id
    JOIN departments d ON (LOWER(TRIM(d.department_name)) = LOWER(TRIM(wts.department_name)) AND d.company_id = wt.company_id)
    WHERE d.responsibility = 'approval'
  );
