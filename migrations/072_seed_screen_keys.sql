-- Migration 072: Seed screen_key for existing workflow template steps
--
-- Assigns the correct screen_key to each step in existing templates based on:
-- 1. Department responsibility (from the departments table)
-- 2. Position in the workflow (first sequential = intake, last = approval)
-- 3. The CANONICAL_ACCESS_TYPE_MAP equivalences (Costing/Commercial → pricing)
--
-- Logic:
-- - Business Development at sequence 1 → intake_form
-- - Parallel steps (is_parallel = 1) → document_review (already the default)
-- - Departments with responsibility='pricing' that appear BEFORE any approval step → cost_entry
-- - Departments with responsibility='pricing' that appear AFTER an approval step → quote_preparation
-- - Departments with responsibility='approval' or name like '%Management%' → management_approval
-- - Department name containing 'consolidation' or PD at second occurrence → consolidation
-- - Business Development at last position → submission
-- - Everything else → document_review (default, already set)
--
-- Since SQLite doesn't support complex UPDATE with window functions or CTEs easily,
-- we use targeted UPDATEs based on known patterns.

-- 1. Management/Approval steps → management_approval
UPDATE workflow_template_steps SET screen_key = 'management_approval'
WHERE id IN (
  SELECT wts.id FROM workflow_template_steps wts
  JOIN departments d ON (LOWER(d.department_name) = LOWER(wts.department_name) AND d.company_id = (
    SELECT wt.company_id FROM workflow_templates wt WHERE wt.id = wts.template_id
  ))
  WHERE d.responsibility = 'approval'
);

-- Also catch 'Management' by name (in case responsibility not set)
UPDATE workflow_template_steps SET screen_key = 'management_approval'
WHERE LOWER(department_name) IN ('management', 'management review', 'director', 'gm approval')
  AND screen_key = 'document_review';

-- 2. Intake departments at sequence 1 → intake_form
UPDATE workflow_template_steps SET screen_key = 'intake_form'
WHERE id IN (
  SELECT wts.id FROM workflow_template_steps wts
  JOIN departments d ON (LOWER(d.department_name) = LOWER(wts.department_name) AND d.company_id = (
    SELECT wt.company_id FROM workflow_templates wt WHERE wt.id = wts.template_id
  ))
  WHERE d.responsibility = 'intake' AND wts.is_parallel = 0
);

-- Also catch BD at sequence 1 by name
UPDATE workflow_template_steps SET screen_key = 'intake_form'
WHERE LOWER(department_name) IN ('business development', 'sales', 'bd')
  AND sequence = (
    SELECT MIN(wts2.sequence) FROM workflow_template_steps wts2 WHERE wts2.template_id = workflow_template_steps.template_id
  )
  AND screen_key = 'document_review';

-- 3. Pricing/Commercial/Costing departments → cost_entry (first occurrence)
-- We set ALL pricing departments to cost_entry first, then fix the second occurrence below.
UPDATE workflow_template_steps SET screen_key = 'cost_entry'
WHERE id IN (
  SELECT wts.id FROM workflow_template_steps wts
  JOIN departments d ON (LOWER(d.department_name) = LOWER(wts.department_name) AND d.company_id = (
    SELECT wt.company_id FROM workflow_templates wt WHERE wt.id = wts.template_id
  ))
  WHERE d.responsibility = 'pricing' AND wts.is_parallel = 0
);

-- Also catch by name
UPDATE workflow_template_steps SET screen_key = 'cost_entry'
WHERE LOWER(department_name) IN ('customer pricing', 'costing', 'commercial', 'pricing', 'quotation', 'quotations')
  AND is_parallel = 0
  AND screen_key = 'document_review';

-- 4. If a pricing department appears AFTER a management_approval step, it's quote_preparation
-- This handles the "Commercial appears twice" pattern:
--   Commercial (cost_entry) → Management (approval) → Commercial (quote_preparation)
UPDATE workflow_template_steps SET screen_key = 'quote_preparation'
WHERE screen_key = 'cost_entry'
  AND sequence > (
    SELECT MIN(wts2.sequence) FROM workflow_template_steps wts2
    WHERE wts2.template_id = workflow_template_steps.template_id
      AND wts2.screen_key = 'management_approval'
  );

-- 5. Business Development at the LAST sequential position → submission
UPDATE workflow_template_steps SET screen_key = 'submission'
WHERE LOWER(department_name) IN ('business development', 'sales', 'bd')
  AND is_parallel = 0
  AND screen_key NOT IN ('intake_form')
  AND sequence = (
    SELECT MAX(wts2.sequence) FROM workflow_template_steps wts2
    WHERE wts2.template_id = workflow_template_steps.template_id AND wts2.is_parallel = 0
  );

-- 6. Consolidation steps (PD at second occurrence, or name contains 'consolidation')
UPDATE workflow_template_steps SET screen_key = 'consolidation'
WHERE LOWER(department_name) LIKE '%consolidation%'
  AND screen_key = 'document_review';

-- PD/Product Development appearing after parallel steps but not first = consolidation
UPDATE workflow_template_steps SET screen_key = 'consolidation'
WHERE LOWER(department_name) IN ('product development', 'pd', 'design')
  AND is_parallel = 0
  AND screen_key = 'document_review'
  AND sequence > (
    SELECT MIN(wts2.sequence) FROM workflow_template_steps wts2
    WHERE wts2.template_id = workflow_template_steps.template_id AND wts2.is_parallel = 1
  );
