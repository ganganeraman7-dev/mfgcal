-- Add quotation fields for Commercial & Quotation Information at Quote Ready stage
ALTER TABLE rfqs ADD COLUMN quoted_price REAL;
ALTER TABLE rfqs ADD COLUMN tooling_cost REAL;
ALTER TABLE rfqs ADD COLUMN annual_business_potential REAL;
ALTER TABLE rfqs ADD COLUMN commercial_remarks TEXT;
