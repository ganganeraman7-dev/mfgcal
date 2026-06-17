-- Additional quotation fields for Send Quotation workflow
ALTER TABLE rfqs ADD COLUMN total_quote_value REAL;
ALTER TABLE rfqs ADD COLUMN quotation_reference TEXT;
ALTER TABLE rfqs ADD COLUMN customer_submission_date TEXT;
-- Category column to distinguish quotation PDFs from general attachments
ALTER TABLE rfq_attachments ADD COLUMN category TEXT DEFAULT 'general';
