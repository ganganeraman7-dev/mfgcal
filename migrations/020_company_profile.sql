-- Company profile: add company_type and manufacturing_processes
ALTER TABLE companies ADD COLUMN company_type TEXT;
ALTER TABLE companies ADD COLUMN manufacturing_processes TEXT; -- JSON array

-- Migrate existing data
UPDATE companies SET industry = 'General Manufacturing', manufacturing_processes = '["Sheet Metal"]' WHERE industry = 'Sheet Metal';
UPDATE companies SET company_type = 'Tier-1 Supplier' WHERE industry = 'Automotive' AND company_type IS NULL;
UPDATE companies SET company_type = 'Contract Manufacturer' WHERE company_type IS NULL AND industry IS NOT NULL;
