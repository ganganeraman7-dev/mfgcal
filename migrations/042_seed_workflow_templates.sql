-- Migration 042: Seed default workflow template for existing company
-- Inserts "Automotive Sheet Metal" template with 9 department steps

INSERT INTO workflow_templates (id, company_id, name, description, manufacturing_process, is_default, is_active)
VALUES ('wt-auto-sheetmetal', '1b3c4e4i3h656g6p6xq5r', 'Automotive Sheet Metal', 'Standard automotive press parts workflow with parallel department reviews', 'press_parts', 1, 1);

INSERT INTO workflow_template_steps (id, template_id, department_id, department_name, sequence, duration_days, is_parallel, parallel_group, is_mandatory) VALUES
('wts-01-bd',   'wt-auto-sheetmetal', 'dept-bd',   'Business Development',      1, 2, 0, NULL, 1),
('wts-02-pd',   'wt-auto-sheetmetal', 'dept-pd',   'Product Development',       2, 2, 0, NULL, 1),
('wts-03-mfg',  'wt-auto-sheetmetal', 'dept-mfg',  'Manufacturing Engineering', 3, 1, 1, 1, 1),
('wts-04-tool', 'wt-auto-sheetmetal', 'dept-tool', 'Tool Engineering',          3, 1, 1, 1, 1),
('wts-05-mat',  'wt-auto-sheetmetal', 'dept-mat',  'Material',                  3, 1, 1, 1, 1),
('wts-06-src',  'wt-auto-sheetmetal', 'dept-src',  'Sourcing',                  3, 1, 1, 1, 0),
('wts-07-qa',   'wt-auto-sheetmetal', 'dept-qa',   'Quality',                   4, 1, 0, NULL, 1),
('wts-08-cost', 'wt-auto-sheetmetal', 'dept-cost', 'Costing',                   5, 1, 0, NULL, 1),
('wts-09-mgmt', 'wt-auto-sheetmetal', 'dept-mgmt', 'Management',                6, 1, 0, NULL, 1);
