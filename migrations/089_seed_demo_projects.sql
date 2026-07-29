-- Migration 089: Seed Demo Project Data
-- Seeds calendar, template milestones, and dependencies needed for demo projects.
-- Platform: Cloudflare D1 (SQLite)
--
-- Prerequisites: migrations 084 (calendar), 081 (milestones), 086 (dependencies), 087 (projects)
-- Company: demo_co
-- Template: 947d1734-5453-4e30-b2f8-c32539123485 (MAHINDRA)

-- ─── 1. Seed Default Manufacturing Calendar (6-day week) ──────────────────────

INSERT OR IGNORE INTO calendar_master (
  id, company_id, calendar_code, calendar_name, description, timezone, is_default, is_active, created_by, updated_by, created_at, updated_at
) VALUES (
  'cal-demo-mfg-6day',
  'demo_co',
  'DEFAULT',
  'Manufacturing Calendar (6-Day)',
  'Monday–Saturday working, Sunday off. Standard Indian manufacturing schedule.',
  'Asia/Kolkata',
  1, 1,
  'user_admin', 'user_admin',
  datetime('now'), datetime('now')
);

-- Working days: Mon-Sat working, Sunday off
INSERT OR IGNORE INTO calendar_working_days (id, calendar_id, weekday, is_working_day, created_at, updated_at)
VALUES
  ('cwd-demo-sun', 'cal-demo-mfg-6day', 0, 0, datetime('now'), datetime('now')),
  ('cwd-demo-mon', 'cal-demo-mfg-6day', 1, 1, datetime('now'), datetime('now')),
  ('cwd-demo-tue', 'cal-demo-mfg-6day', 2, 1, datetime('now'), datetime('now')),
  ('cwd-demo-wed', 'cal-demo-mfg-6day', 3, 1, datetime('now'), datetime('now')),
  ('cwd-demo-thu', 'cal-demo-mfg-6day', 4, 1, datetime('now'), datetime('now')),
  ('cwd-demo-fri', 'cal-demo-mfg-6day', 5, 1, datetime('now'), datetime('now')),
  ('cwd-demo-sat', 'cal-demo-mfg-6day', 6, 1, datetime('now'), datetime('now'));


-- ─── 2. Seed Template Milestones for MAHINDRA template ────────────────────────
-- Realistic automotive manufacturing project milestones

INSERT OR IGNORE INTO project_template_milestones (
  id, company_id, project_template_id, sequence_no, milestone_code, milestone_name,
  description, category, is_required, estimated_duration_days, sort_order, is_active,
  created_by, updated_by, created_at, updated_at
) VALUES
  ('ms-001', 'demo_co', '947d1734-5453-4e30-b2f8-c32539123485', 1, 'RFQ-REVIEW',
   'RFQ Review & Feasibility', 'Initial review of customer RFQ and feasibility assessment',
   'planning', 1, 3, 10, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),

  ('ms-002', 'demo_co', '947d1734-5453-4e30-b2f8-c32539123485', 2, 'DESIGN-START',
   'Design & Engineering', 'Product design, 3D modeling, and engineering analysis',
   'engineering', 1, 8, 20, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),

  ('ms-003', 'demo_co', '947d1734-5453-4e30-b2f8-c32539123485', 3, 'TOOL-DESIGN',
   'Tool Design', 'Press tool design and simulation',
   'engineering', 1, 10, 30, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),

  ('ms-004', 'demo_co', '947d1734-5453-4e30-b2f8-c32539123485', 4, 'MATERIAL-PROC',
   'Material Procurement', 'Raw material sourcing and procurement',
   'procurement', 1, 12, 40, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),

  ('ms-005', 'demo_co', '947d1734-5453-4e30-b2f8-c32539123485', 5, 'TOOL-MFG',
   'Tool Manufacturing', 'Tool fabrication and assembly',
   'manufacturing', 1, 20, 50, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),

  ('ms-006', 'demo_co', '947d1734-5453-4e30-b2f8-c32539123485', 6, 'TOOL-TRIAL',
   'Tool Trial & Validation', 'First-off trial runs and tool adjustments',
   'manufacturing', 1, 5, 60, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),

  ('ms-007', 'demo_co', '947d1734-5453-4e30-b2f8-c32539123485', 7, 'SAMPLE-SUB',
   'Sample Submission', 'PPAP sample preparation and customer submission',
   'quality', 1, 4, 70, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),

  ('ms-008', 'demo_co', '947d1734-5453-4e30-b2f8-c32539123485', 8, 'CUST-APPROVAL',
   'Customer Approval', 'Customer evaluation and PPAP approval',
   'quality', 1, 10, 80, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),

  ('ms-009', 'demo_co', '947d1734-5453-4e30-b2f8-c32539123485', 9, 'PROD-RAMPUP',
   'Production Ramp-Up', 'Pilot batch production and process validation',
   'manufacturing', 1, 6, 90, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),

  ('ms-010', 'demo_co', '947d1734-5453-4e30-b2f8-c32539123485', 10, 'SOP',
   'Start of Production', 'Full-rate production handover',
   'manufacturing', 1, 0, 100, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now'));


-- ─── 3. Seed Template Dependencies (Finish-to-Start chain) ────────────────────
-- Critical path: RFQ → Design → Tool Design → Tool Mfg → Trial → Sample → Approval → Ramp-Up → SOP
-- Material Procurement runs in parallel with Tool Design

INSERT OR IGNORE INTO project_template_task_dependencies (
  id, company_id, project_template_id, predecessor_task_id, successor_task_id,
  dependency_type, lag_days, is_active, created_by, updated_by, created_at, updated_at
) VALUES
  ('dep-001', 'demo_co', '947d1734-5453-4e30-b2f8-c32539123485', 'ms-001', 'ms-002', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('dep-002', 'demo_co', '947d1734-5453-4e30-b2f8-c32539123485', 'ms-002', 'ms-003', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('dep-003', 'demo_co', '947d1734-5453-4e30-b2f8-c32539123485', 'ms-002', 'ms-004', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('dep-004', 'demo_co', '947d1734-5453-4e30-b2f8-c32539123485', 'ms-003', 'ms-005', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('dep-005', 'demo_co', '947d1734-5453-4e30-b2f8-c32539123485', 'ms-004', 'ms-005', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('dep-006', 'demo_co', '947d1734-5453-4e30-b2f8-c32539123485', 'ms-005', 'ms-006', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('dep-007', 'demo_co', '947d1734-5453-4e30-b2f8-c32539123485', 'ms-006', 'ms-007', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('dep-008', 'demo_co', '947d1734-5453-4e30-b2f8-c32539123485', 'ms-007', 'ms-008', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('dep-009', 'demo_co', '947d1734-5453-4e30-b2f8-c32539123485', 'ms-008', 'ms-009', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
  ('dep-010', 'demo_co', '947d1734-5453-4e30-b2f8-c32539123485', 'ms-009', 'ms-010', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now'));
