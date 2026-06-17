-- Manufacturing Process field and process-specific cost columns
ALTER TABLE rfqs ADD COLUMN manufacturing_process TEXT NOT NULL DEFAULT 'press_parts';
-- Process-specific cost fields for quotation
ALTER TABLE rfqs ADD COLUMN press_tool_cost REAL;
ALTER TABLE rfqs ADD COLUMN prototype_cost REAL;
ALTER TABLE rfqs ADD COLUMN development_cost REAL;
ALTER TABLE rfqs ADD COLUMN mold_cost REAL;
ALTER TABLE rfqs ADD COLUMN hot_runner_cost REAL;
ALTER TABLE rfqs ADD COLUMN prototype_mold_cost REAL;
ALTER TABLE rfqs ADD COLUMN fixture_cost REAL;
ALTER TABLE rfqs ADD COLUMN cnc_programming_cost REAL;
ALTER TABLE rfqs ADD COLUMN jig_fixture_cost REAL;
