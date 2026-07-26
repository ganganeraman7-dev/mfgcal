-- Migration 073: Add department_id to users and backfill from access_type
--
-- ROOT CAUSE: The users table never had a department_id column in production.
-- The workflow engine's fallback (which queries users by department_id) always failed.
-- Team.astro also could not sync department_id when changing access_type.
--
-- This migration:
-- 1. Adds department_id column to users table
-- 2. Backfills it for all existing users by matching access_type against departments

-- Step 1: Add the column
ALTER TABLE users ADD COLUMN department_id TEXT REFERENCES departments(id) ON DELETE SET NULL;

-- Step 2: Backfill using department_name-derived matching
-- Match users.access_type against LOWER(REPLACE(departments.department_name, ' ', '_'))
-- e.g., access_type='mold_engineer' matches department_name='Mold Engineer'
UPDATE users
SET department_id = (
  SELECT d.id FROM departments d
  WHERE d.company_id = users.company_id
    AND d.is_active = 1
    AND LOWER(REPLACE(d.department_name, ' ', '_')) = users.access_type
  LIMIT 1
)
WHERE users.access_type IS NOT NULL
  AND users.access_type NOT IN ('admin', 'read_only', 'management')
  AND users.company_id IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM departments d
    WHERE d.company_id = users.company_id
      AND d.is_active = 1
      AND LOWER(REPLACE(d.department_name, ' ', '_')) = users.access_type
  );

-- Step 3: Handle canonical access_type codes that don't directly match department names
-- 'customer_pricing' → department_code 'PRICING' or department_name 'Customer Pricing'
UPDATE users
SET department_id = (
  SELECT d.id FROM departments d
  WHERE d.company_id = users.company_id
    AND d.is_active = 1
    AND (d.department_code = 'PRICING' OR d.department_name = 'Customer Pricing')
  LIMIT 1
)
WHERE users.department_id IS NULL
  AND users.access_type = 'customer_pricing'
  AND users.company_id IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM departments d
    WHERE d.company_id = users.company_id
      AND d.is_active = 1
      AND (d.department_code = 'PRICING' OR d.department_name = 'Customer Pricing')
  );

-- Step 4: Fallback — match by LOWER(department_code)
-- e.g., access_type='mfg_eng' matches department_code='MFG_ENG'
UPDATE users
SET department_id = (
  SELECT d.id FROM departments d
  WHERE d.company_id = users.company_id
    AND d.is_active = 1
    AND LOWER(d.department_code) = users.access_type
  LIMIT 1
)
WHERE users.department_id IS NULL
  AND users.access_type IS NOT NULL
  AND users.access_type NOT IN ('admin', 'read_only', 'management')
  AND users.company_id IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM departments d
    WHERE d.company_id = users.company_id
      AND d.is_active = 1
      AND LOWER(d.department_code) = users.access_type
  );

-- Step 5: Create an index for efficient lookups
CREATE INDEX IF NOT EXISTS idx_users_department_id ON users(department_id);
