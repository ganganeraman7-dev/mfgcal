-- Seed Demo Project Instances (Direct Insert)
-- Pre-computed schedules based on manufacturing_6day calendar (Mon-Sat working, Sun off)
-- Template: MAHINDRA (947d1734-5453-4e30-b2f8-c32539123485)
-- Calendar: cal-demo-mfg-6day
-- Company: demo_co

-- ─── Project Number Sequence ──────────────────────────────────────────────────

INSERT OR IGNORE INTO project_number_sequences (id, company_id, year, last_number, updated_at)
VALUES ('seq-demo-2026', 'demo_co', 2026, 8, datetime('now'));

-- ─── 8 Demo Projects ──────────────────────────────────────────────────────────

INSERT INTO projects (id, company_id, project_number, project_name, description, source_template_id, source_template_version, calendar_id, status, planned_start_date, planned_end_date, deadline, progress_percentage, total_tasks, completed_tasks, is_critical_path_enabled, created_by, updated_by, created_at, updated_at)
VALUES
  ('prj-demo-001', 'demo_co', 'PRJ-2026-00001', 'Chassis Bracket Assembly — XUV700', 'EV chassis mounting brackets for Mahindra XUV700 platform', '947d1734-5453-4e30-b2f8-c32539123485', 1, 'cal-demo-mfg-6day', 'active', '2026-06-02', '2026-09-10', NULL, 35, 10, 3, 1, 'user_admin', 'user_admin', '2026-06-01 09:00:00', '2026-07-29 10:00:00'),
  ('prj-demo-002', 'demo_co', 'PRJ-2026-00002', 'Engine Mount Bracket — Thar', 'Heavy-duty engine mounting components for next-gen Thar', '947d1734-5453-4e30-b2f8-c32539123485', 1, 'cal-demo-mfg-6day', 'active', '2026-06-16', '2026-09-24', NULL, 20, 10, 2, 1, 'user_admin', 'user_admin', '2026-06-15 09:00:00', '2026-07-29 10:00:00'),
  ('prj-demo-003', 'demo_co', 'PRJ-2026-00003', 'Battery Tray — XEV 9e', 'Electric vehicle battery enclosure tray for Born Electric platform', '947d1734-5453-4e30-b2f8-c32539123485', 1, 'cal-demo-mfg-6day', 'active', '2026-05-12', '2026-08-20', NULL, 55, 10, 5, 1, 'user_admin', 'user_admin', '2026-05-11 09:00:00', '2026-07-29 10:00:00'),
  ('prj-demo-004', 'demo_co', 'PRJ-2026-00004', 'Door Hinge Assembly — Scorpio N', 'Upper and lower door hinge assemblies', '947d1734-5453-4e30-b2f8-c32539123485', 1, 'cal-demo-mfg-6day', 'planning', '2026-07-01', '2026-10-09', NULL, 10, 10, 1, 1, 'user_admin', 'user_admin', '2026-06-30 09:00:00', '2026-07-29 10:00:00'),
  ('prj-demo-005', 'demo_co', 'PRJ-2026-00005', 'Cross Member — Bolero Neo', 'Front cross member structural component', '947d1734-5453-4e30-b2f8-c32539123485', 1, 'cal-demo-mfg-6day', 'active', '2026-04-14', '2026-07-23', NULL, 75, 10, 7, 1, 'user_admin', 'user_admin', '2026-04-13 09:00:00', '2026-07-29 10:00:00'),
  ('prj-demo-006', 'demo_co', 'PRJ-2026-00006', 'Seat Frame Bracket — XUV 3XO', 'Front seat frame mounting brackets', '947d1734-5453-4e30-b2f8-c32539123485', 1, 'cal-demo-mfg-6day', 'planning', '2026-07-14', '2026-10-22', NULL, 5, 10, 0, 1, 'user_admin', 'user_admin', '2026-07-13 09:00:00', '2026-07-29 10:00:00'),
  ('prj-demo-007', 'demo_co', 'PRJ-2026-00007', 'Suspension Tower — XUV400 EV', 'Front suspension strut tower assembly', '947d1734-5453-4e30-b2f8-c32539123485', 1, 'cal-demo-mfg-6day', 'active', '2026-05-26', '2026-09-03', NULL, 40, 10, 4, 1, 'user_admin', 'user_admin', '2026-05-25 09:00:00', '2026-07-29 10:00:00'),
  ('prj-demo-008', 'demo_co', 'PRJ-2026-00008', 'Steering Column Bracket — Thar Roxx', 'Steering column support bracket', '947d1734-5453-4e30-b2f8-c32539123485', 1, 'cal-demo-mfg-6day', 'planning', '2026-08-04', '2026-11-12', NULL, 0, 10, 0, 1, 'user_admin', 'user_admin', '2026-08-03 09:00:00', '2026-07-29 10:00:00');


-- ─── Project Tasks for PRJ-001 (Chassis Bracket, start 2026-06-02, active, 3 tasks done) ───

INSERT INTO project_tasks (id, company_id, project_id, source_milestone_id, task_code, task_name, description, sequence_no, sort_order, category, is_required, is_milestone, estimated_duration_days, planned_start, planned_finish, actual_start, actual_finish, status, is_critical, total_float, free_float, early_start_offset, early_finish_offset, late_start_offset, late_finish_offset, created_by, updated_by, created_at, updated_at)
VALUES
  ('t-001-01', 'demo_co', 'prj-demo-001', 'ms-001', 'RFQ-REVIEW', 'RFQ Review & Feasibility', NULL, 1, 10, 'planning', 1, 0, 3, '2026-06-02', '2026-06-04', '2026-06-02', '2026-06-04', 'completed', 1, 0, 0, 0, 3, 0, 3, 'user_admin', 'user_admin', '2026-06-01 09:00:00', '2026-07-29 10:00:00'),
  ('t-001-02', 'demo_co', 'prj-demo-001', 'ms-002', 'DESIGN-START', 'Design & Engineering', NULL, 2, 20, 'engineering', 1, 0, 8, '2026-06-05', '2026-06-15', '2026-06-05', '2026-06-15', 'completed', 1, 0, 0, 3, 11, 3, 11, 'user_admin', 'user_admin', '2026-06-01 09:00:00', '2026-07-29 10:00:00'),
  ('t-001-03', 'demo_co', 'prj-demo-001', 'ms-003', 'TOOL-DESIGN', 'Tool Design', NULL, 3, 30, 'engineering', 1, 0, 10, '2026-06-16', '2026-06-27', '2026-06-16', '2026-06-27', 'completed', 1, 0, 0, 11, 21, 11, 21, 'user_admin', 'user_admin', '2026-06-01 09:00:00', '2026-07-29 10:00:00'),
  ('t-001-04', 'demo_co', 'prj-demo-001', 'ms-004', 'MATERIAL-PROC', 'Material Procurement', NULL, 4, 40, 'procurement', 1, 0, 12, '2026-06-16', '2026-06-30', '2026-06-16', NULL, 'in_progress', 0, 8, 0, 11, 23, 19, 31, 'user_admin', 'user_admin', '2026-06-01 09:00:00', '2026-07-29 10:00:00'),
  ('t-001-05', 'demo_co', 'prj-demo-001', 'ms-005', 'TOOL-MFG', 'Tool Manufacturing', NULL, 5, 50, 'manufacturing', 1, 0, 20, '2026-06-30', '2026-07-25', NULL, NULL, 'not_started', 1, 0, 0, 21, 41, 21, 41, 'user_admin', 'user_admin', '2026-06-01 09:00:00', '2026-07-29 10:00:00'),
  ('t-001-06', 'demo_co', 'prj-demo-001', 'ms-006', 'TOOL-TRIAL', 'Tool Trial & Validation', NULL, 6, 60, 'manufacturing', 1, 0, 5, '2026-07-27', '2026-08-01', NULL, NULL, 'not_started', 1, 0, 0, 41, 46, 41, 46, 'user_admin', 'user_admin', '2026-06-01 09:00:00', '2026-07-29 10:00:00'),
  ('t-001-07', 'demo_co', 'prj-demo-001', 'ms-007', 'SAMPLE-SUB', 'Sample Submission', NULL, 7, 70, 'quality', 1, 0, 4, '2026-08-03', '2026-08-06', NULL, NULL, 'not_started', 1, 0, 0, 46, 50, 46, 50, 'user_admin', 'user_admin', '2026-06-01 09:00:00', '2026-07-29 10:00:00'),
  ('t-001-08', 'demo_co', 'prj-demo-001', 'ms-008', 'CUST-APPROVAL', 'Customer Approval', NULL, 8, 80, 'quality', 1, 0, 10, '2026-08-07', '2026-08-20', NULL, NULL, 'not_started', 1, 0, 0, 50, 60, 50, 60, 'user_admin', 'user_admin', '2026-06-01 09:00:00', '2026-07-29 10:00:00'),
  ('t-001-09', 'demo_co', 'prj-demo-001', 'ms-009', 'PROD-RAMPUP', 'Production Ramp-Up', NULL, 9, 90, 'manufacturing', 1, 0, 6, '2026-08-21', '2026-08-28', NULL, NULL, 'not_started', 1, 0, 0, 60, 66, 60, 66, 'user_admin', 'user_admin', '2026-06-01 09:00:00', '2026-07-29 10:00:00'),
  ('t-001-10', 'demo_co', 'prj-demo-001', 'ms-010', 'SOP', 'Start of Production', NULL, 10, 100, 'manufacturing', 1, 1, 0, '2026-08-29', '2026-08-29', NULL, NULL, 'not_started', 1, 0, 0, 66, 66, 66, 66, 'user_admin', 'user_admin', '2026-06-01 09:00:00', '2026-07-29 10:00:00');


-- ─── Project Tasks for PRJ-002 (Engine Mount, start 2026-06-16, active, 2 tasks done) ──────

INSERT INTO project_tasks (id, company_id, project_id, source_milestone_id, task_code, task_name, description, sequence_no, sort_order, category, is_required, is_milestone, estimated_duration_days, planned_start, planned_finish, actual_start, actual_finish, status, is_critical, total_float, free_float, early_start_offset, early_finish_offset, late_start_offset, late_finish_offset, created_by, updated_by, created_at, updated_at)
VALUES
  ('t-002-01', 'demo_co', 'prj-demo-002', 'ms-001', 'RFQ-REVIEW', 'RFQ Review & Feasibility', NULL, 1, 10, 'planning', 1, 0, 3, '2026-06-16', '2026-06-18', '2026-06-16', '2026-06-18', 'completed', 1, 0, 0, 0, 3, 0, 3, 'user_admin', 'user_admin', '2026-06-15 09:00:00', '2026-07-29 10:00:00'),
  ('t-002-02', 'demo_co', 'prj-demo-002', 'ms-002', 'DESIGN-START', 'Design & Engineering', NULL, 2, 20, 'engineering', 1, 0, 8, '2026-06-19', '2026-06-29', '2026-06-19', '2026-06-30', 'completed', 1, 0, 0, 3, 11, 3, 11, 'user_admin', 'user_admin', '2026-06-15 09:00:00', '2026-07-29 10:00:00'),
  ('t-002-03', 'demo_co', 'prj-demo-002', 'ms-003', 'TOOL-DESIGN', 'Tool Design', NULL, 3, 30, 'engineering', 1, 0, 10, '2026-06-30', '2026-07-11', '2026-07-01', NULL, 'in_progress', 1, 0, 0, 11, 21, 11, 21, 'user_admin', 'user_admin', '2026-06-15 09:00:00', '2026-07-29 10:00:00'),
  ('t-002-04', 'demo_co', 'prj-demo-002', 'ms-004', 'MATERIAL-PROC', 'Material Procurement', NULL, 4, 40, 'procurement', 1, 0, 12, '2026-06-30', '2026-07-14', NULL, NULL, 'not_started', 0, 8, 0, 11, 23, 19, 31, 'user_admin', 'user_admin', '2026-06-15 09:00:00', '2026-07-29 10:00:00'),
  ('t-002-05', 'demo_co', 'prj-demo-002', 'ms-005', 'TOOL-MFG', 'Tool Manufacturing', NULL, 5, 50, 'manufacturing', 1, 0, 20, '2026-07-14', '2026-08-08', NULL, NULL, 'not_started', 1, 0, 0, 21, 41, 21, 41, 'user_admin', 'user_admin', '2026-06-15 09:00:00', '2026-07-29 10:00:00'),
  ('t-002-06', 'demo_co', 'prj-demo-002', 'ms-006', 'TOOL-TRIAL', 'Tool Trial & Validation', NULL, 6, 60, 'manufacturing', 1, 0, 5, '2026-08-10', '2026-08-15', NULL, NULL, 'not_started', 1, 0, 0, 41, 46, 41, 46, 'user_admin', 'user_admin', '2026-06-15 09:00:00', '2026-07-29 10:00:00'),
  ('t-002-07', 'demo_co', 'prj-demo-002', 'ms-007', 'SAMPLE-SUB', 'Sample Submission', NULL, 7, 70, 'quality', 1, 0, 4, '2026-08-17', '2026-08-20', NULL, NULL, 'not_started', 1, 0, 0, 46, 50, 46, 50, 'user_admin', 'user_admin', '2026-06-15 09:00:00', '2026-07-29 10:00:00'),
  ('t-002-08', 'demo_co', 'prj-demo-002', 'ms-008', 'CUST-APPROVAL', 'Customer Approval', NULL, 8, 80, 'quality', 1, 0, 10, '2026-08-21', '2026-09-03', NULL, NULL, 'not_started', 1, 0, 0, 50, 60, 50, 60, 'user_admin', 'user_admin', '2026-06-15 09:00:00', '2026-07-29 10:00:00'),
  ('t-002-09', 'demo_co', 'prj-demo-002', 'ms-009', 'PROD-RAMPUP', 'Production Ramp-Up', NULL, 9, 90, 'manufacturing', 1, 0, 6, '2026-09-04', '2026-09-11', NULL, NULL, 'not_started', 1, 0, 0, 60, 66, 60, 66, 'user_admin', 'user_admin', '2026-06-15 09:00:00', '2026-07-29 10:00:00'),
  ('t-002-10', 'demo_co', 'prj-demo-002', 'ms-010', 'SOP', 'Start of Production', NULL, 10, 100, 'manufacturing', 1, 1, 0, '2026-09-12', '2026-09-12', NULL, NULL, 'not_started', 1, 0, 0, 66, 66, 66, 66, 'user_admin', 'user_admin', '2026-06-15 09:00:00', '2026-07-29 10:00:00');

-- ─── Project Tasks for PRJ-003 (Battery Tray, start 2026-05-12, active, 5 tasks done) ──────

INSERT INTO project_tasks (id, company_id, project_id, source_milestone_id, task_code, task_name, description, sequence_no, sort_order, category, is_required, is_milestone, estimated_duration_days, planned_start, planned_finish, actual_start, actual_finish, status, is_critical, total_float, free_float, early_start_offset, early_finish_offset, late_start_offset, late_finish_offset, created_by, updated_by, created_at, updated_at)
VALUES
  ('t-003-01', 'demo_co', 'prj-demo-003', 'ms-001', 'RFQ-REVIEW', 'RFQ Review & Feasibility', NULL, 1, 10, 'planning', 1, 0, 3, '2026-05-12', '2026-05-14', '2026-05-12', '2026-05-14', 'completed', 1, 0, 0, 0, 3, 0, 3, 'user_admin', 'user_admin', '2026-05-11 09:00:00', '2026-07-29 10:00:00'),
  ('t-003-02', 'demo_co', 'prj-demo-003', 'ms-002', 'DESIGN-START', 'Design & Engineering', NULL, 2, 20, 'engineering', 1, 0, 8, '2026-05-15', '2026-05-25', '2026-05-15', '2026-05-26', 'completed', 1, 0, 0, 3, 11, 3, 11, 'user_admin', 'user_admin', '2026-05-11 09:00:00', '2026-07-29 10:00:00'),
  ('t-003-03', 'demo_co', 'prj-demo-003', 'ms-003', 'TOOL-DESIGN', 'Tool Design', NULL, 3, 30, 'engineering', 1, 0, 10, '2026-05-26', '2026-06-06', '2026-05-27', '2026-06-07', 'completed', 1, 0, 0, 11, 21, 11, 21, 'user_admin', 'user_admin', '2026-05-11 09:00:00', '2026-07-29 10:00:00'),
  ('t-003-04', 'demo_co', 'prj-demo-003', 'ms-004', 'MATERIAL-PROC', 'Material Procurement', NULL, 4, 40, 'procurement', 1, 0, 12, '2026-05-26', '2026-06-10', '2026-05-27', '2026-06-10', 'completed', 0, 8, 0, 11, 23, 19, 31, 'user_admin', 'user_admin', '2026-05-11 09:00:00', '2026-07-29 10:00:00'),
  ('t-003-05', 'demo_co', 'prj-demo-003', 'ms-005', 'TOOL-MFG', 'Tool Manufacturing', NULL, 5, 50, 'manufacturing', 1, 0, 20, '2026-06-09', '2026-07-04', '2026-06-09', '2026-07-05', 'completed', 1, 0, 0, 21, 41, 21, 41, 'user_admin', 'user_admin', '2026-05-11 09:00:00', '2026-07-29 10:00:00'),
  ('t-003-06', 'demo_co', 'prj-demo-003', 'ms-006', 'TOOL-TRIAL', 'Tool Trial & Validation', NULL, 6, 60, 'manufacturing', 1, 0, 5, '2026-07-06', '2026-07-11', '2026-07-07', NULL, 'in_progress', 1, 0, 0, 41, 46, 41, 46, 'user_admin', 'user_admin', '2026-05-11 09:00:00', '2026-07-29 10:00:00'),
  ('t-003-07', 'demo_co', 'prj-demo-003', 'ms-007', 'SAMPLE-SUB', 'Sample Submission', NULL, 7, 70, 'quality', 1, 0, 4, '2026-07-13', '2026-07-16', NULL, NULL, 'not_started', 1, 0, 0, 46, 50, 46, 50, 'user_admin', 'user_admin', '2026-05-11 09:00:00', '2026-07-29 10:00:00'),
  ('t-003-08', 'demo_co', 'prj-demo-003', 'ms-008', 'CUST-APPROVAL', 'Customer Approval', NULL, 8, 80, 'quality', 1, 0, 10, '2026-07-17', '2026-07-30', NULL, NULL, 'not_started', 1, 0, 0, 50, 60, 50, 60, 'user_admin', 'user_admin', '2026-05-11 09:00:00', '2026-07-29 10:00:00'),
  ('t-003-09', 'demo_co', 'prj-demo-003', 'ms-009', 'PROD-RAMPUP', 'Production Ramp-Up', NULL, 9, 90, 'manufacturing', 1, 0, 6, '2026-07-31', '2026-08-07', NULL, NULL, 'not_started', 1, 0, 0, 60, 66, 60, 66, 'user_admin', 'user_admin', '2026-05-11 09:00:00', '2026-07-29 10:00:00'),
  ('t-003-10', 'demo_co', 'prj-demo-003', 'ms-010', 'SOP', 'Start of Production', NULL, 10, 100, 'manufacturing', 1, 1, 0, '2026-08-08', '2026-08-08', NULL, NULL, 'not_started', 1, 0, 0, 66, 66, 66, 66, 'user_admin', 'user_admin', '2026-05-11 09:00:00', '2026-07-29 10:00:00');

-- ─── Project Tasks for PRJ-004 (Door Hinge, start 2026-07-01, planning, 1 task done) ───────

INSERT INTO project_tasks (id, company_id, project_id, source_milestone_id, task_code, task_name, description, sequence_no, sort_order, category, is_required, is_milestone, estimated_duration_days, planned_start, planned_finish, actual_start, actual_finish, status, is_critical, total_float, free_float, early_start_offset, early_finish_offset, late_start_offset, late_finish_offset, created_by, updated_by, created_at, updated_at)
VALUES
  ('t-004-01', 'demo_co', 'prj-demo-004', 'ms-001', 'RFQ-REVIEW', 'RFQ Review & Feasibility', NULL, 1, 10, 'planning', 1, 0, 3, '2026-07-01', '2026-07-03', '2026-07-01', '2026-07-03', 'completed', 1, 0, 0, 0, 3, 0, 3, 'user_admin', 'user_admin', '2026-06-30 09:00:00', '2026-07-29 10:00:00'),
  ('t-004-02', 'demo_co', 'prj-demo-004', 'ms-002', 'DESIGN-START', 'Design & Engineering', NULL, 2, 20, 'engineering', 1, 0, 8, '2026-07-04', '2026-07-14', NULL, NULL, 'not_started', 1, 0, 0, 3, 11, 3, 11, 'user_admin', 'user_admin', '2026-06-30 09:00:00', '2026-07-29 10:00:00'),
  ('t-004-03', 'demo_co', 'prj-demo-004', 'ms-003', 'TOOL-DESIGN', 'Tool Design', NULL, 3, 30, 'engineering', 1, 0, 10, '2026-07-15', '2026-07-28', NULL, NULL, 'not_started', 1, 0, 0, 11, 21, 11, 21, 'user_admin', 'user_admin', '2026-06-30 09:00:00', '2026-07-29 10:00:00'),
  ('t-004-04', 'demo_co', 'prj-demo-004', 'ms-004', 'MATERIAL-PROC', 'Material Procurement', NULL, 4, 40, 'procurement', 1, 0, 12, '2026-07-15', '2026-07-30', NULL, NULL, 'not_started', 0, 8, 0, 11, 23, 19, 31, 'user_admin', 'user_admin', '2026-06-30 09:00:00', '2026-07-29 10:00:00'),
  ('t-004-05', 'demo_co', 'prj-demo-004', 'ms-005', 'TOOL-MFG', 'Tool Manufacturing', NULL, 5, 50, 'manufacturing', 1, 0, 20, '2026-07-29', '2026-08-25', NULL, NULL, 'not_started', 1, 0, 0, 21, 41, 21, 41, 'user_admin', 'user_admin', '2026-06-30 09:00:00', '2026-07-29 10:00:00'),
  ('t-004-06', 'demo_co', 'prj-demo-004', 'ms-006', 'TOOL-TRIAL', 'Tool Trial & Validation', NULL, 6, 60, 'manufacturing', 1, 0, 5, '2026-08-26', '2026-09-01', NULL, NULL, 'not_started', 1, 0, 0, 41, 46, 41, 46, 'user_admin', 'user_admin', '2026-06-30 09:00:00', '2026-07-29 10:00:00'),
  ('t-004-07', 'demo_co', 'prj-demo-004', 'ms-007', 'SAMPLE-SUB', 'Sample Submission', NULL, 7, 70, 'quality', 1, 0, 4, '2026-09-02', '2026-09-05', NULL, NULL, 'not_started', 1, 0, 0, 46, 50, 46, 50, 'user_admin', 'user_admin', '2026-06-30 09:00:00', '2026-07-29 10:00:00'),
  ('t-004-08', 'demo_co', 'prj-demo-004', 'ms-008', 'CUST-APPROVAL', 'Customer Approval', NULL, 8, 80, 'quality', 1, 0, 10, '2026-09-06', '2026-09-19', NULL, NULL, 'not_started', 1, 0, 0, 50, 60, 50, 60, 'user_admin', 'user_admin', '2026-06-30 09:00:00', '2026-07-29 10:00:00'),
  ('t-004-09', 'demo_co', 'prj-demo-004', 'ms-009', 'PROD-RAMPUP', 'Production Ramp-Up', NULL, 9, 90, 'manufacturing', 1, 0, 6, '2026-09-20', '2026-09-27', NULL, NULL, 'not_started', 1, 0, 0, 60, 66, 60, 66, 'user_admin', 'user_admin', '2026-06-30 09:00:00', '2026-07-29 10:00:00'),
  ('t-004-10', 'demo_co', 'prj-demo-004', 'ms-010', 'SOP', 'Start of Production', NULL, 10, 100, 'manufacturing', 1, 1, 0, '2026-09-28', '2026-09-28', NULL, NULL, 'not_started', 1, 0, 0, 66, 66, 66, 66, 'user_admin', 'user_admin', '2026-06-30 09:00:00', '2026-07-29 10:00:00');


-- ─── Project Tasks for PRJ-005 (Cross Member, start 2026-04-14, active, 7 tasks done) ──────

INSERT INTO project_tasks (id, company_id, project_id, source_milestone_id, task_code, task_name, description, sequence_no, sort_order, category, is_required, is_milestone, estimated_duration_days, planned_start, planned_finish, actual_start, actual_finish, status, is_critical, total_float, free_float, early_start_offset, early_finish_offset, late_start_offset, late_finish_offset, created_by, updated_by, created_at, updated_at)
VALUES
  ('t-005-01', 'demo_co', 'prj-demo-005', 'ms-001', 'RFQ-REVIEW', 'RFQ Review & Feasibility', NULL, 1, 10, 'planning', 1, 0, 3, '2026-04-14', '2026-04-16', '2026-04-14', '2026-04-16', 'completed', 1, 0, 0, 0, 3, 0, 3, 'user_admin', 'user_admin', '2026-04-13 09:00:00', '2026-07-29 10:00:00'),
  ('t-005-02', 'demo_co', 'prj-demo-005', 'ms-002', 'DESIGN-START', 'Design & Engineering', NULL, 2, 20, 'engineering', 1, 0, 8, '2026-04-17', '2026-04-27', '2026-04-17', '2026-04-27', 'completed', 1, 0, 0, 3, 11, 3, 11, 'user_admin', 'user_admin', '2026-04-13 09:00:00', '2026-07-29 10:00:00'),
  ('t-005-03', 'demo_co', 'prj-demo-005', 'ms-003', 'TOOL-DESIGN', 'Tool Design', NULL, 3, 30, 'engineering', 1, 0, 10, '2026-04-28', '2026-05-11', '2026-04-28', '2026-05-11', 'completed', 1, 0, 0, 11, 21, 11, 21, 'user_admin', 'user_admin', '2026-04-13 09:00:00', '2026-07-29 10:00:00'),
  ('t-005-04', 'demo_co', 'prj-demo-005', 'ms-004', 'MATERIAL-PROC', 'Material Procurement', NULL, 4, 40, 'procurement', 1, 0, 12, '2026-04-28', '2026-05-13', '2026-04-28', '2026-05-12', 'completed', 0, 8, 0, 11, 23, 19, 31, 'user_admin', 'user_admin', '2026-04-13 09:00:00', '2026-07-29 10:00:00'),
  ('t-005-05', 'demo_co', 'prj-demo-005', 'ms-005', 'TOOL-MFG', 'Tool Manufacturing', NULL, 5, 50, 'manufacturing', 1, 0, 20, '2026-05-12', '2026-06-06', '2026-05-12', '2026-06-08', 'completed', 1, 0, 0, 21, 41, 21, 41, 'user_admin', 'user_admin', '2026-04-13 09:00:00', '2026-07-29 10:00:00'),
  ('t-005-06', 'demo_co', 'prj-demo-005', 'ms-006', 'TOOL-TRIAL', 'Tool Trial & Validation', NULL, 6, 60, 'manufacturing', 1, 0, 5, '2026-06-08', '2026-06-13', '2026-06-09', '2026-06-14', 'completed', 1, 0, 0, 41, 46, 41, 46, 'user_admin', 'user_admin', '2026-04-13 09:00:00', '2026-07-29 10:00:00'),
  ('t-005-07', 'demo_co', 'prj-demo-005', 'ms-007', 'SAMPLE-SUB', 'Sample Submission', NULL, 7, 70, 'quality', 1, 0, 4, '2026-06-15', '2026-06-18', '2026-06-15', '2026-06-19', 'completed', 1, 0, 0, 46, 50, 46, 50, 'user_admin', 'user_admin', '2026-04-13 09:00:00', '2026-07-29 10:00:00'),
  ('t-005-08', 'demo_co', 'prj-demo-005', 'ms-008', 'CUST-APPROVAL', 'Customer Approval', NULL, 8, 80, 'quality', 1, 0, 10, '2026-06-19', '2026-07-02', '2026-06-20', NULL, 'in_progress', 1, 0, 0, 50, 60, 50, 60, 'user_admin', 'user_admin', '2026-04-13 09:00:00', '2026-07-29 10:00:00'),
  ('t-005-09', 'demo_co', 'prj-demo-005', 'ms-009', 'PROD-RAMPUP', 'Production Ramp-Up', NULL, 9, 90, 'manufacturing', 1, 0, 6, '2026-07-03', '2026-07-10', NULL, NULL, 'not_started', 1, 0, 0, 60, 66, 60, 66, 'user_admin', 'user_admin', '2026-04-13 09:00:00', '2026-07-29 10:00:00'),
  ('t-005-10', 'demo_co', 'prj-demo-005', 'ms-010', 'SOP', 'Start of Production', NULL, 10, 100, 'manufacturing', 1, 1, 0, '2026-07-11', '2026-07-11', NULL, NULL, 'not_started', 1, 0, 0, 66, 66, 66, 66, 'user_admin', 'user_admin', '2026-04-13 09:00:00', '2026-07-29 10:00:00');

-- ─── Project Tasks for PRJ-006 (Seat Frame, start 2026-07-14, planning, 0 tasks done) ──────

INSERT INTO project_tasks (id, company_id, project_id, source_milestone_id, task_code, task_name, description, sequence_no, sort_order, category, is_required, is_milestone, estimated_duration_days, planned_start, planned_finish, actual_start, actual_finish, status, is_critical, total_float, free_float, early_start_offset, early_finish_offset, late_start_offset, late_finish_offset, created_by, updated_by, created_at, updated_at)
VALUES
  ('t-006-01', 'demo_co', 'prj-demo-006', 'ms-001', 'RFQ-REVIEW', 'RFQ Review & Feasibility', NULL, 1, 10, 'planning', 1, 0, 3, '2026-07-14', '2026-07-16', NULL, NULL, 'not_started', 1, 0, 0, 0, 3, 0, 3, 'user_admin', 'user_admin', '2026-07-13 09:00:00', '2026-07-29 10:00:00'),
  ('t-006-02', 'demo_co', 'prj-demo-006', 'ms-002', 'DESIGN-START', 'Design & Engineering', NULL, 2, 20, 'engineering', 1, 0, 8, '2026-07-17', '2026-07-27', NULL, NULL, 'not_started', 1, 0, 0, 3, 11, 3, 11, 'user_admin', 'user_admin', '2026-07-13 09:00:00', '2026-07-29 10:00:00'),
  ('t-006-03', 'demo_co', 'prj-demo-006', 'ms-003', 'TOOL-DESIGN', 'Tool Design', NULL, 3, 30, 'engineering', 1, 0, 10, '2026-07-28', '2026-08-08', NULL, NULL, 'not_started', 1, 0, 0, 11, 21, 11, 21, 'user_admin', 'user_admin', '2026-07-13 09:00:00', '2026-07-29 10:00:00'),
  ('t-006-04', 'demo_co', 'prj-demo-006', 'ms-004', 'MATERIAL-PROC', 'Material Procurement', NULL, 4, 40, 'procurement', 1, 0, 12, '2026-07-28', '2026-08-12', NULL, NULL, 'not_started', 0, 8, 0, 11, 23, 19, 31, 'user_admin', 'user_admin', '2026-07-13 09:00:00', '2026-07-29 10:00:00'),
  ('t-006-05', 'demo_co', 'prj-demo-006', 'ms-005', 'TOOL-MFG', 'Tool Manufacturing', NULL, 5, 50, 'manufacturing', 1, 0, 20, '2026-08-10', '2026-09-04', NULL, NULL, 'not_started', 1, 0, 0, 21, 41, 21, 41, 'user_admin', 'user_admin', '2026-07-13 09:00:00', '2026-07-29 10:00:00'),
  ('t-006-06', 'demo_co', 'prj-demo-006', 'ms-006', 'TOOL-TRIAL', 'Tool Trial & Validation', NULL, 6, 60, 'manufacturing', 1, 0, 5, '2026-09-05', '2026-09-11', NULL, NULL, 'not_started', 1, 0, 0, 41, 46, 41, 46, 'user_admin', 'user_admin', '2026-07-13 09:00:00', '2026-07-29 10:00:00'),
  ('t-006-07', 'demo_co', 'prj-demo-006', 'ms-007', 'SAMPLE-SUB', 'Sample Submission', NULL, 7, 70, 'quality', 1, 0, 4, '2026-09-12', '2026-09-16', NULL, NULL, 'not_started', 1, 0, 0, 46, 50, 46, 50, 'user_admin', 'user_admin', '2026-07-13 09:00:00', '2026-07-29 10:00:00'),
  ('t-006-08', 'demo_co', 'prj-demo-006', 'ms-008', 'CUST-APPROVAL', 'Customer Approval', NULL, 8, 80, 'quality', 1, 0, 10, '2026-09-17', '2026-09-30', NULL, NULL, 'not_started', 1, 0, 0, 50, 60, 50, 60, 'user_admin', 'user_admin', '2026-07-13 09:00:00', '2026-07-29 10:00:00'),
  ('t-006-09', 'demo_co', 'prj-demo-006', 'ms-009', 'PROD-RAMPUP', 'Production Ramp-Up', NULL, 9, 90, 'manufacturing', 1, 0, 6, '2026-10-01', '2026-10-08', NULL, NULL, 'not_started', 1, 0, 0, 60, 66, 60, 66, 'user_admin', 'user_admin', '2026-07-13 09:00:00', '2026-07-29 10:00:00'),
  ('t-006-10', 'demo_co', 'prj-demo-006', 'ms-010', 'SOP', 'Start of Production', NULL, 10, 100, 'manufacturing', 1, 1, 0, '2026-10-09', '2026-10-09', NULL, NULL, 'not_started', 1, 0, 0, 66, 66, 66, 66, 'user_admin', 'user_admin', '2026-07-13 09:00:00', '2026-07-29 10:00:00');


-- ─── Project Tasks for PRJ-007 (Suspension Tower, start 2026-05-26, active, 4 tasks done) ──

INSERT INTO project_tasks (id, company_id, project_id, source_milestone_id, task_code, task_name, description, sequence_no, sort_order, category, is_required, is_milestone, estimated_duration_days, planned_start, planned_finish, actual_start, actual_finish, status, is_critical, total_float, free_float, early_start_offset, early_finish_offset, late_start_offset, late_finish_offset, created_by, updated_by, created_at, updated_at)
VALUES
  ('t-007-01', 'demo_co', 'prj-demo-007', 'ms-001', 'RFQ-REVIEW', 'RFQ Review & Feasibility', NULL, 1, 10, 'planning', 1, 0, 3, '2026-05-26', '2026-05-28', '2026-05-26', '2026-05-28', 'completed', 1, 0, 0, 0, 3, 0, 3, 'user_admin', 'user_admin', '2026-05-25 09:00:00', '2026-07-29 10:00:00'),
  ('t-007-02', 'demo_co', 'prj-demo-007', 'ms-002', 'DESIGN-START', 'Design & Engineering', NULL, 2, 20, 'engineering', 1, 0, 8, '2026-05-29', '2026-06-08', '2026-05-29', '2026-06-09', 'completed', 1, 0, 0, 3, 11, 3, 11, 'user_admin', 'user_admin', '2026-05-25 09:00:00', '2026-07-29 10:00:00'),
  ('t-007-03', 'demo_co', 'prj-demo-007', 'ms-003', 'TOOL-DESIGN', 'Tool Design', NULL, 3, 30, 'engineering', 1, 0, 10, '2026-06-09', '2026-06-20', '2026-06-10', '2026-06-22', 'completed', 1, 0, 0, 11, 21, 11, 21, 'user_admin', 'user_admin', '2026-05-25 09:00:00', '2026-07-29 10:00:00'),
  ('t-007-04', 'demo_co', 'prj-demo-007', 'ms-004', 'MATERIAL-PROC', 'Material Procurement', NULL, 4, 40, 'procurement', 1, 0, 12, '2026-06-09', '2026-06-24', '2026-06-10', '2026-06-25', 'completed', 0, 8, 0, 11, 23, 19, 31, 'user_admin', 'user_admin', '2026-05-25 09:00:00', '2026-07-29 10:00:00'),
  ('t-007-05', 'demo_co', 'prj-demo-007', 'ms-005', 'TOOL-MFG', 'Tool Manufacturing', NULL, 5, 50, 'manufacturing', 1, 0, 20, '2026-06-22', '2026-07-18', '2026-06-23', NULL, 'in_progress', 1, 0, 0, 21, 41, 21, 41, 'user_admin', 'user_admin', '2026-05-25 09:00:00', '2026-07-29 10:00:00'),
  ('t-007-06', 'demo_co', 'prj-demo-007', 'ms-006', 'TOOL-TRIAL', 'Tool Trial & Validation', NULL, 6, 60, 'manufacturing', 1, 0, 5, '2026-07-20', '2026-07-25', NULL, NULL, 'not_started', 1, 0, 0, 41, 46, 41, 46, 'user_admin', 'user_admin', '2026-05-25 09:00:00', '2026-07-29 10:00:00'),
  ('t-007-07', 'demo_co', 'prj-demo-007', 'ms-007', 'SAMPLE-SUB', 'Sample Submission', NULL, 7, 70, 'quality', 1, 0, 4, '2026-07-27', '2026-07-30', NULL, NULL, 'not_started', 1, 0, 0, 46, 50, 46, 50, 'user_admin', 'user_admin', '2026-05-25 09:00:00', '2026-07-29 10:00:00'),
  ('t-007-08', 'demo_co', 'prj-demo-007', 'ms-008', 'CUST-APPROVAL', 'Customer Approval', NULL, 8, 80, 'quality', 1, 0, 10, '2026-07-31', '2026-08-13', NULL, NULL, 'not_started', 1, 0, 0, 50, 60, 50, 60, 'user_admin', 'user_admin', '2026-05-25 09:00:00', '2026-07-29 10:00:00'),
  ('t-007-09', 'demo_co', 'prj-demo-007', 'ms-009', 'PROD-RAMPUP', 'Production Ramp-Up', NULL, 9, 90, 'manufacturing', 1, 0, 6, '2026-08-14', '2026-08-21', NULL, NULL, 'not_started', 1, 0, 0, 60, 66, 60, 66, 'user_admin', 'user_admin', '2026-05-25 09:00:00', '2026-07-29 10:00:00'),
  ('t-007-10', 'demo_co', 'prj-demo-007', 'ms-010', 'SOP', 'Start of Production', NULL, 10, 100, 'manufacturing', 1, 1, 0, '2026-08-22', '2026-08-22', NULL, NULL, 'not_started', 1, 0, 0, 66, 66, 66, 66, 'user_admin', 'user_admin', '2026-05-25 09:00:00', '2026-07-29 10:00:00');

-- ─── Project Tasks for PRJ-008 (Steering Column, start 2026-08-04, planning, 0 done) ───────

INSERT INTO project_tasks (id, company_id, project_id, source_milestone_id, task_code, task_name, description, sequence_no, sort_order, category, is_required, is_milestone, estimated_duration_days, planned_start, planned_finish, actual_start, actual_finish, status, is_critical, total_float, free_float, early_start_offset, early_finish_offset, late_start_offset, late_finish_offset, created_by, updated_by, created_at, updated_at)
VALUES
  ('t-008-01', 'demo_co', 'prj-demo-008', 'ms-001', 'RFQ-REVIEW', 'RFQ Review & Feasibility', NULL, 1, 10, 'planning', 1, 0, 3, '2026-08-04', '2026-08-06', NULL, NULL, 'not_started', 1, 0, 0, 0, 3, 0, 3, 'user_admin', 'user_admin', '2026-08-03 09:00:00', '2026-07-29 10:00:00'),
  ('t-008-02', 'demo_co', 'prj-demo-008', 'ms-002', 'DESIGN-START', 'Design & Engineering', NULL, 2, 20, 'engineering', 1, 0, 8, '2026-08-07', '2026-08-18', NULL, NULL, 'not_started', 1, 0, 0, 3, 11, 3, 11, 'user_admin', 'user_admin', '2026-08-03 09:00:00', '2026-07-29 10:00:00'),
  ('t-008-03', 'demo_co', 'prj-demo-008', 'ms-003', 'TOOL-DESIGN', 'Tool Design', NULL, 3, 30, 'engineering', 1, 0, 10, '2026-08-19', '2026-09-01', NULL, NULL, 'not_started', 1, 0, 0, 11, 21, 11, 21, 'user_admin', 'user_admin', '2026-08-03 09:00:00', '2026-07-29 10:00:00'),
  ('t-008-04', 'demo_co', 'prj-demo-008', 'ms-004', 'MATERIAL-PROC', 'Material Procurement', NULL, 4, 40, 'procurement', 1, 0, 12, '2026-08-19', '2026-09-03', NULL, NULL, 'not_started', 0, 8, 0, 11, 23, 19, 31, 'user_admin', 'user_admin', '2026-08-03 09:00:00', '2026-07-29 10:00:00'),
  ('t-008-05', 'demo_co', 'prj-demo-008', 'ms-005', 'TOOL-MFG', 'Tool Manufacturing', NULL, 5, 50, 'manufacturing', 1, 0, 20, '2026-09-02', '2026-09-29', NULL, NULL, 'not_started', 1, 0, 0, 21, 41, 21, 41, 'user_admin', 'user_admin', '2026-08-03 09:00:00', '2026-07-29 10:00:00'),
  ('t-008-06', 'demo_co', 'prj-demo-008', 'ms-006', 'TOOL-TRIAL', 'Tool Trial & Validation', NULL, 6, 60, 'manufacturing', 1, 0, 5, '2026-09-30', '2026-10-06', NULL, NULL, 'not_started', 1, 0, 0, 41, 46, 41, 46, 'user_admin', 'user_admin', '2026-08-03 09:00:00', '2026-07-29 10:00:00'),
  ('t-008-07', 'demo_co', 'prj-demo-008', 'ms-007', 'SAMPLE-SUB', 'Sample Submission', NULL, 7, 70, 'quality', 1, 0, 4, '2026-10-07', '2026-10-10', NULL, NULL, 'not_started', 1, 0, 0, 46, 50, 46, 50, 'user_admin', 'user_admin', '2026-08-03 09:00:00', '2026-07-29 10:00:00'),
  ('t-008-08', 'demo_co', 'prj-demo-008', 'ms-008', 'CUST-APPROVAL', 'Customer Approval', NULL, 8, 80, 'quality', 1, 0, 10, '2026-10-12', '2026-10-23', NULL, NULL, 'not_started', 1, 0, 0, 50, 60, 50, 60, 'user_admin', 'user_admin', '2026-08-03 09:00:00', '2026-07-29 10:00:00'),
  ('t-008-09', 'demo_co', 'prj-demo-008', 'ms-009', 'PROD-RAMPUP', 'Production Ramp-Up', NULL, 9, 90, 'manufacturing', 1, 0, 6, '2026-10-24', '2026-10-31', NULL, NULL, 'not_started', 1, 0, 0, 60, 66, 60, 66, 'user_admin', 'user_admin', '2026-08-03 09:00:00', '2026-07-29 10:00:00'),
  ('t-008-10', 'demo_co', 'prj-demo-008', 'ms-010', 'SOP', 'Start of Production', NULL, 10, 100, 'manufacturing', 1, 1, 0, '2026-11-02', '2026-11-02', NULL, NULL, 'not_started', 1, 0, 0, 66, 66, 66, 66, 'user_admin', 'user_admin', '2026-08-03 09:00:00', '2026-07-29 10:00:00');


-- ─── Project Task Dependencies (same FS chain pattern for all projects) ───────

INSERT INTO project_task_dependencies (id, company_id, project_id, predecessor_task_id, successor_task_id, dependency_type, lag_days, source_dependency_id, created_by, updated_by, created_at, updated_at)
VALUES
  -- PRJ-001
  ('d-001-01', 'demo_co', 'prj-demo-001', 't-001-01', 't-001-02', 'FS', 0, 'dep-001', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-001-02', 'demo_co', 'prj-demo-001', 't-001-02', 't-001-03', 'FS', 0, 'dep-002', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-001-03', 'demo_co', 'prj-demo-001', 't-001-02', 't-001-04', 'FS', 0, 'dep-003', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-001-04', 'demo_co', 'prj-demo-001', 't-001-03', 't-001-05', 'FS', 0, 'dep-004', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-001-05', 'demo_co', 'prj-demo-001', 't-001-04', 't-001-05', 'FS', 0, 'dep-005', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-001-06', 'demo_co', 'prj-demo-001', 't-001-05', 't-001-06', 'FS', 0, 'dep-006', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-001-07', 'demo_co', 'prj-demo-001', 't-001-06', 't-001-07', 'FS', 0, 'dep-007', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-001-08', 'demo_co', 'prj-demo-001', 't-001-07', 't-001-08', 'FS', 0, 'dep-008', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-001-09', 'demo_co', 'prj-demo-001', 't-001-08', 't-001-09', 'FS', 0, 'dep-009', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-001-10', 'demo_co', 'prj-demo-001', 't-001-09', 't-001-10', 'FS', 0, 'dep-010', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  -- PRJ-002
  ('d-002-01', 'demo_co', 'prj-demo-002', 't-002-01', 't-002-02', 'FS', 0, 'dep-001', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-002-02', 'demo_co', 'prj-demo-002', 't-002-02', 't-002-03', 'FS', 0, 'dep-002', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-002-03', 'demo_co', 'prj-demo-002', 't-002-02', 't-002-04', 'FS', 0, 'dep-003', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-002-04', 'demo_co', 'prj-demo-002', 't-002-03', 't-002-05', 'FS', 0, 'dep-004', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-002-05', 'demo_co', 'prj-demo-002', 't-002-04', 't-002-05', 'FS', 0, 'dep-005', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-002-06', 'demo_co', 'prj-demo-002', 't-002-05', 't-002-06', 'FS', 0, 'dep-006', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-002-07', 'demo_co', 'prj-demo-002', 't-002-06', 't-002-07', 'FS', 0, 'dep-007', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-002-08', 'demo_co', 'prj-demo-002', 't-002-07', 't-002-08', 'FS', 0, 'dep-008', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-002-09', 'demo_co', 'prj-demo-002', 't-002-08', 't-002-09', 'FS', 0, 'dep-009', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-002-10', 'demo_co', 'prj-demo-002', 't-002-09', 't-002-10', 'FS', 0, 'dep-010', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  -- PRJ-003
  ('d-003-01', 'demo_co', 'prj-demo-003', 't-003-01', 't-003-02', 'FS', 0, 'dep-001', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-003-02', 'demo_co', 'prj-demo-003', 't-003-02', 't-003-03', 'FS', 0, 'dep-002', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-003-03', 'demo_co', 'prj-demo-003', 't-003-02', 't-003-04', 'FS', 0, 'dep-003', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-003-04', 'demo_co', 'prj-demo-003', 't-003-03', 't-003-05', 'FS', 0, 'dep-004', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-003-05', 'demo_co', 'prj-demo-003', 't-003-04', 't-003-05', 'FS', 0, 'dep-005', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-003-06', 'demo_co', 'prj-demo-003', 't-003-05', 't-003-06', 'FS', 0, 'dep-006', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-003-07', 'demo_co', 'prj-demo-003', 't-003-06', 't-003-07', 'FS', 0, 'dep-007', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-003-08', 'demo_co', 'prj-demo-003', 't-003-07', 't-003-08', 'FS', 0, 'dep-008', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-003-09', 'demo_co', 'prj-demo-003', 't-003-08', 't-003-09', 'FS', 0, 'dep-009', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-003-10', 'demo_co', 'prj-demo-003', 't-003-09', 't-003-10', 'FS', 0, 'dep-010', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  -- PRJ-004
  ('d-004-01', 'demo_co', 'prj-demo-004', 't-004-01', 't-004-02', 'FS', 0, 'dep-001', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-004-02', 'demo_co', 'prj-demo-004', 't-004-02', 't-004-03', 'FS', 0, 'dep-002', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-004-03', 'demo_co', 'prj-demo-004', 't-004-02', 't-004-04', 'FS', 0, 'dep-003', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-004-04', 'demo_co', 'prj-demo-004', 't-004-03', 't-004-05', 'FS', 0, 'dep-004', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-004-05', 'demo_co', 'prj-demo-004', 't-004-04', 't-004-05', 'FS', 0, 'dep-005', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-004-06', 'demo_co', 'prj-demo-004', 't-004-05', 't-004-06', 'FS', 0, 'dep-006', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-004-07', 'demo_co', 'prj-demo-004', 't-004-06', 't-004-07', 'FS', 0, 'dep-007', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-004-08', 'demo_co', 'prj-demo-004', 't-004-07', 't-004-08', 'FS', 0, 'dep-008', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-004-09', 'demo_co', 'prj-demo-004', 't-004-08', 't-004-09', 'FS', 0, 'dep-009', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-004-10', 'demo_co', 'prj-demo-004', 't-004-09', 't-004-10', 'FS', 0, 'dep-010', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  -- PRJ-005
  ('d-005-01', 'demo_co', 'prj-demo-005', 't-005-01', 't-005-02', 'FS', 0, 'dep-001', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-005-02', 'demo_co', 'prj-demo-005', 't-005-02', 't-005-03', 'FS', 0, 'dep-002', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-005-03', 'demo_co', 'prj-demo-005', 't-005-02', 't-005-04', 'FS', 0, 'dep-003', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-005-04', 'demo_co', 'prj-demo-005', 't-005-03', 't-005-05', 'FS', 0, 'dep-004', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-005-05', 'demo_co', 'prj-demo-005', 't-005-04', 't-005-05', 'FS', 0, 'dep-005', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-005-06', 'demo_co', 'prj-demo-005', 't-005-05', 't-005-06', 'FS', 0, 'dep-006', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-005-07', 'demo_co', 'prj-demo-005', 't-005-06', 't-005-07', 'FS', 0, 'dep-007', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-005-08', 'demo_co', 'prj-demo-005', 't-005-07', 't-005-08', 'FS', 0, 'dep-008', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-005-09', 'demo_co', 'prj-demo-005', 't-005-08', 't-005-09', 'FS', 0, 'dep-009', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-005-10', 'demo_co', 'prj-demo-005', 't-005-09', 't-005-10', 'FS', 0, 'dep-010', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  -- PRJ-006
  ('d-006-01', 'demo_co', 'prj-demo-006', 't-006-01', 't-006-02', 'FS', 0, 'dep-001', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-006-02', 'demo_co', 'prj-demo-006', 't-006-02', 't-006-03', 'FS', 0, 'dep-002', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-006-03', 'demo_co', 'prj-demo-006', 't-006-02', 't-006-04', 'FS', 0, 'dep-003', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-006-04', 'demo_co', 'prj-demo-006', 't-006-03', 't-006-05', 'FS', 0, 'dep-004', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-006-05', 'demo_co', 'prj-demo-006', 't-006-04', 't-006-05', 'FS', 0, 'dep-005', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-006-06', 'demo_co', 'prj-demo-006', 't-006-05', 't-006-06', 'FS', 0, 'dep-006', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-006-07', 'demo_co', 'prj-demo-006', 't-006-06', 't-006-07', 'FS', 0, 'dep-007', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-006-08', 'demo_co', 'prj-demo-006', 't-006-07', 't-006-08', 'FS', 0, 'dep-008', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-006-09', 'demo_co', 'prj-demo-006', 't-006-08', 't-006-09', 'FS', 0, 'dep-009', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-006-10', 'demo_co', 'prj-demo-006', 't-006-09', 't-006-10', 'FS', 0, 'dep-010', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  -- PRJ-007
  ('d-007-01', 'demo_co', 'prj-demo-007', 't-007-01', 't-007-02', 'FS', 0, 'dep-001', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-007-02', 'demo_co', 'prj-demo-007', 't-007-02', 't-007-03', 'FS', 0, 'dep-002', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-007-03', 'demo_co', 'prj-demo-007', 't-007-02', 't-007-04', 'FS', 0, 'dep-003', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-007-04', 'demo_co', 'prj-demo-007', 't-007-03', 't-007-05', 'FS', 0, 'dep-004', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-007-05', 'demo_co', 'prj-demo-007', 't-007-04', 't-007-05', 'FS', 0, 'dep-005', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-007-06', 'demo_co', 'prj-demo-007', 't-007-05', 't-007-06', 'FS', 0, 'dep-006', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-007-07', 'demo_co', 'prj-demo-007', 't-007-06', 't-007-07', 'FS', 0, 'dep-007', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-007-08', 'demo_co', 'prj-demo-007', 't-007-07', 't-007-08', 'FS', 0, 'dep-008', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-007-09', 'demo_co', 'prj-demo-007', 't-007-08', 't-007-09', 'FS', 0, 'dep-009', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-007-10', 'demo_co', 'prj-demo-007', 't-007-09', 't-007-10', 'FS', 0, 'dep-010', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  -- PRJ-008
  ('d-008-01', 'demo_co', 'prj-demo-008', 't-008-01', 't-008-02', 'FS', 0, 'dep-001', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-008-02', 'demo_co', 'prj-demo-008', 't-008-02', 't-008-03', 'FS', 0, 'dep-002', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-008-03', 'demo_co', 'prj-demo-008', 't-008-02', 't-008-04', 'FS', 0, 'dep-003', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-008-04', 'demo_co', 'prj-demo-008', 't-008-03', 't-008-05', 'FS', 0, 'dep-004', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-008-05', 'demo_co', 'prj-demo-008', 't-008-04', 't-008-05', 'FS', 0, 'dep-005', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-008-06', 'demo_co', 'prj-demo-008', 't-008-05', 't-008-06', 'FS', 0, 'dep-006', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-008-07', 'demo_co', 'prj-demo-008', 't-008-06', 't-008-07', 'FS', 0, 'dep-007', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-008-08', 'demo_co', 'prj-demo-008', 't-008-07', 't-008-08', 'FS', 0, 'dep-008', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-008-09', 'demo_co', 'prj-demo-008', 't-008-08', 't-008-09', 'FS', 0, 'dep-009', 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('d-008-10', 'demo_co', 'prj-demo-008', 't-008-09', 't-008-10', 'FS', 0, 'dep-010', 'user_admin', 'user_admin', datetime('now'), datetime('now'));
