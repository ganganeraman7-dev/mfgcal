-- Migration: Add business_priority to RFQs
ALTER TABLE rfqs ADD COLUMN business_priority TEXT NOT NULL DEFAULT 'normal';
