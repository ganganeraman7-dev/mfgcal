-- Migration: Add access_type column to users and invitations tables

ALTER TABLE users ADD COLUMN access_type TEXT NOT NULL DEFAULT 'read_only';

UPDATE users SET access_type = CASE
  WHEN role IN ('super_admin', 'owner', 'admin') THEN 'admin'
  WHEN role = 'management' THEN 'management'
  WHEN role = 'sales' THEN 'business_development'
  WHEN role = 'engineering' AND department LIKE '%Manufacturing%' THEN 'manufacturing_engineering'
  WHEN role = 'engineering' AND department LIKE '%Tool%' THEN 'tool_engineering'
  WHEN role = 'engineering' AND department LIKE '%Material%' THEN 'material'
  WHEN role = 'engineering' AND department LIKE '%Sourcing%' THEN 'sourcing'
  WHEN role = 'engineering' THEN 'product_development'
  WHEN role = 'procurement' AND department LIKE '%Material%' THEN 'material'
  WHEN role = 'procurement' THEN 'sourcing'
  WHEN role = 'costing' THEN 'customer_pricing'
  WHEN role IN ('quality', 'viewer') THEN 'read_only'
  ELSE 'read_only'
END;

ALTER TABLE invitations ADD COLUMN access_type TEXT NOT NULL DEFAULT 'read_only';

UPDATE invitations SET access_type = CASE
  WHEN role IN ('super_admin', 'owner', 'admin') THEN 'admin'
  WHEN role = 'management' THEN 'management'
  WHEN role = 'sales' THEN 'business_development'
  WHEN role = 'engineering' AND department LIKE '%Manufacturing%' THEN 'manufacturing_engineering'
  WHEN role = 'engineering' AND department LIKE '%Tool%' THEN 'tool_engineering'
  WHEN role = 'engineering' AND department LIKE '%Material%' THEN 'material'
  WHEN role = 'engineering' AND department LIKE '%Sourcing%' THEN 'sourcing'
  WHEN role = 'engineering' THEN 'product_development'
  WHEN role = 'procurement' AND department LIKE '%Material%' THEN 'material'
  WHEN role = 'procurement' THEN 'sourcing'
  WHEN role = 'costing' THEN 'customer_pricing'
  WHEN role IN ('quality', 'viewer') THEN 'read_only'
  ELSE 'read_only'
END;
