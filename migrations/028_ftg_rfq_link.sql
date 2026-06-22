-- Link FTG projects to originating RFQ
ALTER TABLE ftg_projects ADD COLUMN rfq_id TEXT;
ALTER TABLE ftg_projects ADD COLUMN rfq_number TEXT;
