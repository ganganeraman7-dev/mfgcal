-- RBAC: Add role to users table
ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'viewer';

-- Valid roles: admin, sales, engineering, procurement, quality, management, viewer
