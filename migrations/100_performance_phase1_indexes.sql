-- Performance Phase 1 (P1-04): Add compound index for the most common dashboard query pattern.
--
-- Nearly ALL dashboard KPI queries use: WHERE company_id = ? AND status IN (...)
-- Currently only idx_rfqs_company (company_id) exists — SQLite must scan all
-- company rows then filter by status. This compound index enables direct range
-- lookups on (company_id, status) pairs.
--
-- Also adds idx_rfqs_company_due_date for the overdue/due-today queries that
-- filter by company_id + quote_submission_due_date.
--
-- Safe: additive, no schema change, no data modification.

CREATE INDEX IF NOT EXISTS idx_rfqs_company_status ON rfqs(company_id, status);
CREATE INDEX IF NOT EXISTS idx_rfqs_company_due_date ON rfqs(company_id, quote_submission_due_date);
