-- Migration 130: Backfill users.department_id for Management users
--
-- ROOT CAUSE: Migration 073 (which backfilled users.department_id from access_type)
-- explicitly EXCLUDED access_type IN ('admin', 'read_only', 'management'). As a result,
-- users with access_type = 'management' were never linked to their company's
-- "Management" department, even though that department exists.
--
-- IMPACT: The Activity "Assign Owner" drawer filters the "Assign To" list by the
-- authoritative users.department_id → departments(id) relationship. Because
-- Management users had department_id = NULL, selecting the "Management" department
-- produced an EMPTY user list — no one could be assigned to Management activities.
--
-- FIX: Link every active-or-inactive user whose access_type = 'management' to their
-- OWN company's Management department, matched by department_name = 'Management' or
-- department_code = 'MGMT' (same matching strategy used by migration 073). This makes
-- Management behave exactly like every other department in the Assign To flow.
--
-- SCOPE / SAFETY:
--   • Company-agnostic: each user is linked to a Management department in the SAME company.
--   • Only touches rows where department_id IS NULL (idempotent — safe to re-run).
--   • Only touches access_type = 'management'. Does NOT touch admin / read_only users.
--   • Does NOT modify access_type, roles, RBAC, or any other column.
--   • Companies without a Management department are left untouched (nothing to link to).

UPDATE users
SET department_id = (
  SELECT d.id FROM departments d
  WHERE d.company_id = users.company_id
    AND d.is_active = 1
    AND (LOWER(d.department_name) = 'management' OR LOWER(d.department_code) = 'mgmt')
  LIMIT 1
)
WHERE users.access_type = 'management'
  AND users.department_id IS NULL
  AND users.company_id IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM departments d
    WHERE d.company_id = users.company_id
      AND d.is_active = 1
      AND (LOWER(d.department_name) = 'management' OR LOWER(d.department_code) = 'mgmt')
  );
