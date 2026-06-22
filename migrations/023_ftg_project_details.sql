-- Add project detail columns to ftg_projects
ALTER TABLE ftg_projects ADD COLUMN project_code TEXT;
ALTER TABLE ftg_projects ADD COLUMN customer_id TEXT;
ALTER TABLE ftg_projects ADD COLUMN program TEXT;
ALTER TABLE ftg_projects ADD COLUMN sop_date TEXT;
