-- ============================================================
-- MfgCal RFQ Tracker — Seed Data v1.0
-- Demo company with departments, roles, users, customers, RFQs
-- ============================================================

-- Company
INSERT INTO companies (id, company_code, company_name, industry, company_type, gst_number, contact_person, contact_email, contact_phone, city, state, country, subscription_plan, workspace_status)
VALUES ('comp_001', 'MFGCAL', 'MfgCal Manufacturing Pvt Ltd', 'automotive', 'manufacturer', '27AABCM1234F1ZP', 'Rajesh Kumar', 'rajesh@mfgcal.com', '+91-9876543210', 'Pune', 'Maharashtra', 'India', 'professional', 'active');

-- Departments
INSERT INTO departments (id, company_id, department_code, department_name) VALUES
  ('dept_bd', 'comp_001', 'BD', 'Business Development'),
  ('dept_dev', 'comp_001', 'DEV', 'Development'),
  ('dept_mfg', 'comp_001', 'MFG_ENG', 'Manufacturing Engineering'),
  ('dept_tool', 'comp_001', 'TOOL_ENG', 'Tool Engineering'),
  ('dept_mat', 'comp_001', 'MATERIAL', 'Material'),
  ('dept_src', 'comp_001', 'SOURCING', 'Sourcing'),
  ('dept_price', 'comp_001', 'PRICING', 'Customer Pricing'),
  ('dept_mgmt', 'comp_001', 'MGMT', 'Management'),
  ('dept_admin', 'comp_001', 'ADMIN', 'Admin');

-- Roles
INSERT INTO roles (id, company_id, role_name, role_description) VALUES
  ('role_bd', 'comp_001', 'business_development', 'Creates RFQs, manages customer relationships, updates outcomes'),
  ('role_dev', 'comp_001', 'development', 'Owns RFQ preparation and consolidation'),
  ('role_mfg_eng', 'comp_001', 'manufacturing_engineering', 'Manufacturing feasibility review'),
  ('role_tool_eng', 'comp_001', 'tool_engineering', 'Tooling feasibility review'),
  ('role_material', 'comp_001', 'material', 'Material specification review'),
  ('role_sourcing', 'comp_001', 'sourcing', 'Vendor and procurement review'),
  ('role_pricing', 'comp_001', 'customer_pricing', 'Costing and quotation preparation'),
  ('role_mgmt', 'comp_001', 'management', 'Approves quotations, full view access'),
  ('role_admin', 'comp_001', 'admin', 'Full system access');

-- Users (password_hash is bcrypt of 'demo123')
INSERT INTO users (id, company_id, department_id, role_id, employee_code, first_name, last_name, email, phone, password_hash, is_active) VALUES
  ('user_admin', 'comp_001', 'dept_admin', 'role_admin', 'EMP001', 'Rajesh', 'Kumar', 'rajesh@mfgcal.com', '+91-9876543210', '$2a$10$demoHashPlaceholder', 1),
  ('user_bd', 'comp_001', 'dept_bd', 'role_bd', 'EMP002', 'Priya', 'Sharma', 'priya@mfgcal.com', '+91-9876543211', '$2a$10$demoHashPlaceholder', 1),
  ('user_dev', 'comp_001', 'dept_dev', 'role_dev', 'EMP003', 'Amit', 'Patel', 'amit@mfgcal.com', '+91-9876543212', '$2a$10$demoHashPlaceholder', 1),
  ('user_mfg', 'comp_001', 'dept_mfg', 'role_mfg_eng', 'EMP004', 'Suresh', 'Reddy', 'suresh@mfgcal.com', '+91-9876543213', '$2a$10$demoHashPlaceholder', 1),
  ('user_tool', 'comp_001', 'dept_tool', 'role_tool_eng', 'EMP005', 'Vikram', 'Singh', 'vikram@mfgcal.com', '+91-9876543214', '$2a$10$demoHashPlaceholder', 1),
  ('user_mat', 'comp_001', 'dept_mat', 'role_material', 'EMP006', 'Deepa', 'Nair', 'deepa@mfgcal.com', '+91-9876543215', '$2a$10$demoHashPlaceholder', 1),
  ('user_src', 'comp_001', 'dept_src', 'role_sourcing', 'EMP007', 'Kiran', 'Deshmukh', 'kiran@mfgcal.com', '+91-9876543216', '$2a$10$demoHashPlaceholder', 1),
  ('user_price', 'comp_001', 'dept_price', 'role_pricing', 'EMP008', 'Neha', 'Joshi', 'neha@mfgcal.com', '+91-9876543217', '$2a$10$demoHashPlaceholder', 1),
  ('user_mgmt', 'comp_001', 'dept_mgmt', 'role_mgmt', 'EMP009', 'Anil', 'Mehta', 'anil@mfgcal.com', '+91-9876543218', '$2a$10$demoHashPlaceholder', 1);

-- Customers
INSERT INTO customers (id, company_id, customer_code, customer_name, customer_type, city, state, primary_contact_name, primary_contact_email, primary_contact_phone) VALUES
  ('cust_tata', 'comp_001', 'CUST001', 'Tata Motors', 'oem', 'Pune', 'Maharashtra', 'Ramesh Iyer', 'ramesh.iyer@tatamotors.com', '+91-9900112233'),
  ('cust_maruti', 'comp_001', 'CUST002', 'Maruti Suzuki', 'oem', 'Gurugram', 'Haryana', 'Sanjay Gupta', 'sanjay.gupta@maruti.co.in', '+91-9900223344'),
  ('cust_mahindra', 'comp_001', 'CUST003', 'Mahindra & Mahindra', 'oem', 'Mumbai', 'Maharashtra', 'Prashant Kulkarni', 'prashant.k@mahindra.com', '+91-9900334455'),
  ('cust_bajaj', 'comp_001', 'CUST004', 'Bajaj Auto', 'oem', 'Pune', 'Maharashtra', 'Vinod Patil', 'vinod.patil@bajajauto.com', '+91-9900445566'),
  ('cust_bosch', 'comp_001', 'CUST005', 'Bosch India', 'tier1', 'Bangalore', 'Karnataka', 'Martin Schmidt', 'martin.schmidt@bosch.com', '+91-9900556677');

-- RFQ Number Sequence
INSERT INTO rfq_number_sequence (company_id, year_month, last_seq) VALUES ('comp_001', '2026-06', 5);

-- RFQs (5 across different stages)
INSERT INTO rfqs (id, company_id, internal_rfq_number, customer_id, customer_rfq_number, customer_part_number, customer_drawing_number, customer_revision, industry, product_type, manufacturing_process, part_name, annual_volume, sop_date, rfq_received_date, quote_due_date, business_potential, target_price, priority, current_status, rfq_age_days, rfq_owner_id, assigned_development_user_id, created_by) VALUES
  ('rfq_001', 'comp_001', 'RFQ-2026-06-0001', 'cust_tata', 'TATA/RFQ/2026/034', 'TML-BRK-4521', 'DWG-TML-4521-A', 'L1', 'automotive', 'bracket', 'press_parts', 'Front Bumper Bracket LH', 120000, '2027-01-01', '2026-06-10', '2026-06-25', 4500000, 85.50, 'high', 'parallel_review', 9, 'user_bd', 'user_dev', 'user_bd'),
  ('rfq_002', 'comp_001', 'RFQ-2026-06-0002', 'cust_maruti', 'MSIL/Q/2026/119', 'MSIL-HNG-7832', 'DWG-MSIL-7832-B', 'L2', 'automotive', 'hinge', 'press_parts', 'Door Hinge Assembly', 200000, '2027-04-01', '2026-06-12', '2026-06-28', 8200000, 42.00, 'critical', 'customer_pricing', 7, 'user_bd', 'user_dev', 'user_bd'),
  ('rfq_003', 'comp_001', 'RFQ-2026-06-0003', 'cust_mahindra', 'M&M/PUR/RFQ/456', 'MAH-XMB-1123', 'DWG-MAH-1123-A', 'L1', 'automotive', 'cross_member', 'fabrication', 'Chassis Cross Member', 80000, '2027-06-01', '2026-06-15', '2026-07-05', 12000000, 310.00, 'normal', 'development', 4, 'user_bd', 'user_dev', 'user_bd'),
  ('rfq_004', 'comp_001', 'RFQ-2026-06-0004', 'cust_bajaj', 'BAL/PROC/2026/087', 'BAL-CVR-9045', 'DWG-BAL-9045-C', 'L1', 'automotive', 'cover', 'press_parts', 'Engine Cover Panel', 150000, '2027-03-01', '2026-06-05', '2026-06-20', 5600000, 38.00, 'high', 'quote_sent', 14, 'user_bd', 'user_dev', 'user_bd'),
  ('rfq_005', 'comp_001', 'RFQ-2026-06-0005', 'cust_bosch', 'BSH/SRC/2026/221', 'BSH-HSK-3301', 'DWG-BSH-3301-A', 'L1', 'automotive', 'heat_sink', 'machining', 'ECU Heat Sink Housing', 50000, '2027-02-01', '2026-06-01', '2026-06-18', 3200000, 125.00, 'normal', 'won', 18, 'user_bd', 'user_dev', 'user_bd');

-- Department tasks for RFQ-001 (in parallel_review)
INSERT INTO rfq_department_tasks (id, company_id, rfq_id, department_id, assigned_to, assigned_by, target_date, status) VALUES
  ('task_001', 'comp_001', 'rfq_001', 'dept_mfg', 'user_mfg', 'user_dev', '2026-06-20', 'in_progress'),
  ('task_002', 'comp_001', 'rfq_001', 'dept_tool', 'user_tool', 'user_dev', '2026-06-20', 'completed'),
  ('task_003', 'comp_001', 'rfq_001', 'dept_mat', 'user_mat', 'user_dev', '2026-06-20', 'completed'),
  ('task_004', 'comp_001', 'rfq_001', 'dept_src', 'user_src', 'user_dev', '2026-06-20', 'assigned');

-- Department targets
INSERT INTO rfq_department_targets (id, company_id, rfq_id, department_id, assigned_by, target_date, sla_days) VALUES
  ('target_001', 'comp_001', 'rfq_001', 'dept_mfg', 'user_dev', '2026-06-20', 5),
  ('target_002', 'comp_001', 'rfq_001', 'dept_tool', 'user_dev', '2026-06-20', 5),
  ('target_003', 'comp_001', 'rfq_001', 'dept_mat', 'user_dev', '2026-06-20', 5),
  ('target_004', 'comp_001', 'rfq_001', 'dept_src', 'user_dev', '2026-06-20', 5);

-- RFQ outcome for won RFQ
INSERT INTO rfq_outcomes (id, company_id, rfq_id, outcome, outcome_date, business_value, created_by)
VALUES ('outcome_001', 'comp_001', 'rfq_005', 'won', '2026-06-18', 3200000, 'user_bd');

-- Status history entries
INSERT INTO rfq_status_history (id, company_id, rfq_id, old_status, new_status, changed_by, change_reason) VALUES
  ('hist_001', 'comp_001', 'rfq_001', 'new', 'development', 'user_dev', 'Assigned for development review'),
  ('hist_002', 'comp_001', 'rfq_001', 'development', 'parallel_review', 'user_dev', 'Sent to departments for parallel review'),
  ('hist_003', 'comp_001', 'rfq_005', 'new', 'development', 'user_dev', NULL),
  ('hist_004', 'comp_001', 'rfq_005', 'development', 'parallel_review', 'user_dev', NULL),
  ('hist_005', 'comp_001', 'rfq_005', 'parallel_review', 'consolidation', 'user_dev', NULL),
  ('hist_006', 'comp_001', 'rfq_005', 'consolidation', 'customer_pricing', 'user_dev', NULL),
  ('hist_007', 'comp_001', 'rfq_005', 'customer_pricing', 'management_review', 'user_price', NULL),
  ('hist_008', 'comp_001', 'rfq_005', 'management_review', 'quote_ready', 'user_mgmt', 'Approved'),
  ('hist_009', 'comp_001', 'rfq_005', 'quote_ready', 'quote_sent', 'user_bd', NULL),
  ('hist_010', 'comp_001', 'rfq_005', 'quote_sent', 'won', 'user_bd', 'Customer awarded business');

-- Activity logs
INSERT INTO rfq_activity_logs (id, company_id, rfq_id, action_type, new_value, performed_by) VALUES
  ('log_001', 'comp_001', 'rfq_001', 'rfq.created', '{"rfq_number":"RFQ-2026-06-0001"}', 'user_bd'),
  ('log_002', 'comp_001', 'rfq_001', 'rfq.status_changed', '{"from":"new","to":"development"}', 'user_dev'),
  ('log_003', 'comp_001', 'rfq_001', 'task.assigned', '{"dept":"Manufacturing Engineering","user":"Suresh Reddy"}', 'user_dev'),
  ('log_004', 'comp_001', 'rfq_005', 'rfq.created', '{"rfq_number":"RFQ-2026-06-0005"}', 'user_bd'),
  ('log_005', 'comp_001', 'rfq_005', 'outcome.recorded', '{"outcome":"won","value":3200000}', 'user_bd');

-- Notifications
INSERT INTO notifications (id, company_id, user_id, rfq_id, notification_type, title, message) VALUES
  ('notif_001', 'comp_001', 'user_mfg', 'rfq_001', 'task_assigned', 'New task assigned', 'You have been assigned manufacturing review for RFQ-2026-06-0001'),
  ('notif_002', 'comp_001', 'user_dev', 'rfq_001', 'task_completed', 'Review completed', 'Tool Engineering review completed for RFQ-2026-06-0001'),
  ('notif_003', 'comp_001', 'user_bd', 'rfq_005', 'rfq_won', 'RFQ Won!', 'RFQ-2026-06-0005 has been awarded by Bosch India');
