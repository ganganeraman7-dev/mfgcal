-- Migration 115: Seed MFG-PROD-LAUNCH-FULL Template
-- Comprehensive manufacturing project template for testing the complete Project Execution system.
-- Platform: Cloudflare D1 (SQLite)
--
-- Template: Manufacturing Product Development & Launch — Full Execution
-- Code: MFG-PROD-LAUNCH-FULL
-- Purpose: Stress-test scheduling, dependencies, parallel paths, convergence, critical path,
--          milestone dependencies, float/slack, department assignments, and hierarchy.
--
-- Architecture:
--   Template level = FLAT (project_template_milestones has no parent_milestone_id).
--   Subactivities stored as regular milestones with category grouping.
--   After instantiation, parent_task_id is set on project_tasks for hierarchy.
--
-- IMPORTANT: Does NOT modify or conflict with existing MAHINDRA template (947d1734...).
-- Company: demo_co (same as existing seed data)

-- ─── 1. Create the Project Template ──────────────────────────────────────────

INSERT OR IGNORE INTO project_templates (
  id, company_id, template_code, template_name, description,
  industry_id, product_type_id, default_project_duration_days,
  is_default, is_active, created_by, updated_by, created_at, updated_at
) VALUES (
  'tpl-mfg-full-001',
  'demo_co',
  'MFG-PROD-LAUNCH-FULL',
  'Manufacturing Product Development & Launch — Full Execution',
  'Comprehensive manufacturing template covering project initiation through SOP. Includes design, tooling, procurement, trials, quality validation, customer approval, and production readiness. For testing scheduling, dependencies, parallel paths, convergence, critical path, and hierarchy.',
  NULL, NULL, 130,
  0, 1,
  'user_admin', 'user_admin',
  datetime('now'), datetime('now')
);

-- ─── 2. Seed Template Milestones (Activities) ─────────────────────────────────
-- All activities are flat at template level. Category field groups them logically.
-- Milestones (duration=0) are marked with is_required=1.
-- responsible_department_id left NULL (resolved at project level from department_code lookup).
-- responsible_role provides the department code for assignment during instantiation.
--
-- Naming convention for IDs: mfg-ms-NNN (template milestone IDs)

INSERT OR IGNORE INTO project_template_milestones (
  id, company_id, project_template_id, sequence_no, milestone_code, milestone_name,
  description, category, is_required, estimated_duration_days, sort_order, is_active,
  responsible_role, created_by, updated_by, created_at, updated_at
) VALUES
-- ═══ MILESTONE M0: Project Kickoff ═══
('mfg-ms-001', 'demo_co', 'tpl-mfg-full-001', 1, 'M0-KICKOFF', 'M0 — Project Kickoff',
 'Project kickoff milestone. All stakeholders aligned, resources confirmed.', 'milestone', 1, 0, 10, 1,
 'MGMT', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

-- ═══ 1. PROJECT INITIATION ═══
('mfg-ms-010', 'demo_co', 'tpl-mfg-full-001', 2, 'PI-KICKOFF', 'Project Kickoff Meeting',
 'Formal project kickoff with all stakeholders', 'initiation', 1, 1, 20, 1,
 'MGMT', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-011', 'demo_co', 'tpl-mfg-full-001', 3, 'PI-REQ-REVIEW', 'Requirement Review',
 'Review customer requirements, drawings, specifications', 'initiation', 1, 2, 30, 1,
 'DEV', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-012', 'demo_co', 'tpl-mfg-full-001', 4, 'PI-SCOPE', 'Project Scope Confirmation',
 'Confirm project scope, deliverables, and constraints', 'initiation', 1, 1, 40, 1,
 'BD', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-013', 'demo_co', 'tpl-mfg-full-001', 5, 'PI-CUST-FREEZE', 'Customer Requirement Freeze',
 'Customer requirements finalized and signed off', 'initiation', 1, 2, 50, 1,
 'BD', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

-- ═══ 2. PRODUCT DESIGN & ENGINEERING ═══
('mfg-ms-020', 'demo_co', 'tpl-mfg-full-001', 6, 'DE-CONCEPT', 'Concept Design',
 'Initial product concept development', 'engineering', 1, 4, 60, 1,
 'DEV', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-021', 'demo_co', 'tpl-mfg-full-001', 7, 'DE-3D', '3D Design',
 'Detailed 3D CAD modeling', 'engineering', 1, 8, 70, 1,
 'DEV', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-022', 'demo_co', 'tpl-mfg-full-001', 8, 'DE-REVIEW', 'Design Review',
 'Cross-functional design review meeting', 'engineering', 1, 2, 80, 1,
 'DEV', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-023', 'demo_co', 'tpl-mfg-full-001', 9, 'DE-ANALYSIS', 'Engineering Analysis',
 'FEA, simulation, tolerancing', 'engineering', 1, 5, 90, 1,
 'DEV', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-024', 'demo_co', 'tpl-mfg-full-001', 10, 'DE-DWG-PREP', 'Drawing Preparation',
 '2D engineering drawings from 3D model', 'engineering', 1, 4, 100, 1,
 'DEV', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-025', 'demo_co', 'tpl-mfg-full-001', 11, 'DE-DWG-APPROVAL', 'Drawing Approval',
 'Drawing sign-off and release for manufacturing', 'engineering', 1, 2, 110, 1,
 'DEV', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

-- ═══ MILESTONE T0: Design Freeze ═══
('mfg-ms-002', 'demo_co', 'tpl-mfg-full-001', 12, 'T0-DESIGN-FREEZE', 'T0 — Design Freeze',
 'Design frozen. No further design changes without formal change request.', 'milestone', 1, 0, 120, 1,
 'DEV', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

-- ═══ 3. TOOL DESIGN ═══
('mfg-ms-030', 'demo_co', 'tpl-mfg-full-001', 13, 'TD-CONCEPT', 'Tool Concept',
 'Tooling concept and strategy definition', 'tooling', 1, 3, 130, 1,
 'TOOL_ENG', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-031', 'demo_co', 'tpl-mfg-full-001', 14, 'TD-DESIGN', 'Tool Design',
 '3D tool design and assembly modeling', 'tooling', 1, 10, 140, 1,
 'TOOL_ENG', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-032', 'demo_co', 'tpl-mfg-full-001', 15, 'TD-REVIEW', 'Tool Design Review',
 'Tool design review with cross-functional team', 'tooling', 1, 2, 150, 1,
 'TOOL_ENG', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-033', 'demo_co', 'tpl-mfg-full-001', 16, 'TD-DETAIL', 'Tool Detailing',
 'Detailed drawings and BOM generation', 'tooling', 1, 5, 160, 1,
 'TOOL_ENG', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-034', 'demo_co', 'tpl-mfg-full-001', 17, 'TD-RELEASE', 'Tool Drawing Release',
 'Release tool drawings for manufacturing', 'tooling', 1, 1, 170, 1,
 'TOOL_ENG', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

-- ═══ 4. MATERIAL PLANNING & PROCUREMENT ═══
('mfg-ms-040', 'demo_co', 'tpl-mfg-full-001', 18, 'MP-SPEC', 'Material Specification',
 'Define material specifications from design requirements', 'procurement', 1, 2, 180, 1,
 'MATERIAL', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-041', 'demo_co', 'tpl-mfg-full-001', 19, 'MP-SUPPLIER-ID', 'Supplier Identification',
 'Identify potential suppliers meeting material specifications', 'procurement', 1, 3, 190, 1,
 'SOURCING', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-042', 'demo_co', 'tpl-mfg-full-001', 20, 'MP-RFQ', 'RFQ to Supplier',
 'Issue request for quotation to shortlisted suppliers', 'procurement', 1, 3, 200, 1,
 'SOURCING', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-043', 'demo_co', 'tpl-mfg-full-001', 21, 'MP-SUPPLIER-SEL', 'Supplier Selection',
 'Evaluate quotes and select supplier', 'procurement', 1, 2, 210, 1,
 'SOURCING', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-044', 'demo_co', 'tpl-mfg-full-001', 22, 'MP-PO', 'Purchase Order',
 'Issue purchase order to selected supplier', 'procurement', 1, 1, 220, 1,
 'SOURCING', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-045', 'demo_co', 'tpl-mfg-full-001', 23, 'MP-RECEIPT', 'Material Receipt',
 'Material delivery, unloading, and GRN', 'procurement', 1, 12, 230, 1,
 'MATERIAL', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-046', 'demo_co', 'tpl-mfg-full-001', 24, 'MP-INSPECT', 'Material Inspection',
 'Incoming material quality inspection', 'procurement', 1, 2, 240, 1,
 'MATERIAL', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

-- ═══ 5. TOOL MANUFACTURING ═══
('mfg-ms-050', 'demo_co', 'tpl-mfg-full-001', 25, 'TM-RAW', 'Raw Material Preparation',
 'Steel block cutting and preparation for machining', 'manufacturing', 1, 3, 250, 1,
 'MFG_ENG', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-051', 'demo_co', 'tpl-mfg-full-001', 26, 'TM-CNC', 'CNC Machining',
 'CNC milling and turning operations', 'manufacturing', 1, 8, 260, 1,
 'MFG_ENG', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-052', 'demo_co', 'tpl-mfg-full-001', 27, 'TM-EDM', 'EDM',
 'Wire and sinker EDM for complex geometries', 'manufacturing', 1, 5, 270, 1,
 'MFG_ENG', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-053', 'demo_co', 'tpl-mfg-full-001', 28, 'TM-GRIND', 'Grinding',
 'Surface and profile grinding to final tolerances', 'manufacturing', 1, 4, 280, 1,
 'MFG_ENG', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-054', 'demo_co', 'tpl-mfg-full-001', 29, 'TM-ASSEMBLY', 'Tool Assembly',
 'Assemble tool components, fit, and align', 'manufacturing', 1, 5, 290, 1,
 'MFG_ENG', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-055', 'demo_co', 'tpl-mfg-full-001', 30, 'TM-INSPECT', 'Tool Inspection',
 'Dimensional inspection and validation of assembled tool', 'manufacturing', 1, 2, 300, 1,
 'MFG_ENG', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

-- ═══ 6. QUALITY PLANNING (Parallel with tooling/procurement) ═══
('mfg-ms-060', 'demo_co', 'tpl-mfg-full-001', 31, 'QP-PLAN', 'Quality Plan Development',
 'Develop quality plan: inspection criteria, gauges, fixtures', 'quality_planning', 1, 4, 310, 1,
 'MFG_ENG', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-061', 'demo_co', 'tpl-mfg-full-001', 32, 'QP-GAUGE', 'Gauge & Fixture Design',
 'Design checking gauges and quality fixtures', 'quality_planning', 1, 6, 320, 1,
 'TOOL_ENG', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-062', 'demo_co', 'tpl-mfg-full-001', 33, 'QP-GAUGE-MFG', 'Gauge Manufacturing',
 'Manufacture and calibrate checking gauges', 'quality_planning', 1, 8, 330, 1,
 'MFG_ENG', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

-- ═══ MILESTONE T1: Tool / Prototype Ready ═══
('mfg-ms-003', 'demo_co', 'tpl-mfg-full-001', 34, 'T1-TOOL-READY', 'T1 — Tool / Prototype Ready',
 'Tool manufactured, material received, gauges ready. Ready for first trial.', 'milestone', 1, 0, 340, 1,
 'MFG_ENG', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

-- ═══ 7. PROTOTYPE / TRIAL ═══
('mfg-ms-070', 'demo_co', 'tpl-mfg-full-001', 35, 'TR-PREP', 'Trial Preparation',
 'Setup tool on press, prepare material, trial plan', 'trial', 1, 2, 350, 1,
 'MFG_ENG', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-071', 'demo_co', 'tpl-mfg-full-001', 36, 'TR-FIRST', 'First Trial',
 'First-off trial run on production press', 'trial', 1, 2, 360, 1,
 'MFG_ENG', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-072', 'demo_co', 'tpl-mfg-full-001', 37, 'TR-INSPECT', 'Trial Inspection',
 'Dimensional and visual inspection of trial parts', 'trial', 1, 3, 370, 1,
 'MFG_ENG', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-073', 'demo_co', 'tpl-mfg-full-001', 38, 'TR-ISSUES', 'Issue Identification',
 'Document trial issues and required corrections', 'trial', 1, 1, 380, 1,
 'TOOL_ENG', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-074', 'demo_co', 'tpl-mfg-full-001', 39, 'TR-CORRECTION', 'Design Correction',
 'Tool modifications based on trial findings', 'trial', 1, 5, 390, 1,
 'TOOL_ENG', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-075', 'demo_co', 'tpl-mfg-full-001', 40, 'TR-SECOND', 'Second Trial',
 'Second trial run after corrections', 'trial', 1, 2, 400, 1,
 'MFG_ENG', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

-- ═══ 8. QUALITY VALIDATION ═══
('mfg-ms-080', 'demo_co', 'tpl-mfg-full-001', 41, 'QV-DIM', 'Dimensional Inspection',
 'Full dimensional report of trial parts against drawing', 'quality', 1, 3, 410, 1,
 'MFG_ENG', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-081', 'demo_co', 'tpl-mfg-full-001', 42, 'QV-REPORT', 'Quality Report',
 'Prepare comprehensive quality report (PPAP Level 3)', 'quality', 1, 2, 420, 1,
 'MFG_ENG', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-082', 'demo_co', 'tpl-mfg-full-001', 43, 'QV-CAPABILITY', 'Capability Study',
 'Cp/Cpk process capability study on critical dimensions', 'quality', 1, 5, 430, 1,
 'MFG_ENG', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-083', 'demo_co', 'tpl-mfg-full-001', 44, 'QV-PROCESS-VAL', 'Process Validation',
 'Validate production process parameters', 'quality', 1, 3, 440, 1,
 'MFG_ENG', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-084', 'demo_co', 'tpl-mfg-full-001', 45, 'QV-SAMPLE-PREP', 'Customer Sample Preparation',
 'Prepare submission samples per customer specifications', 'quality', 1, 2, 450, 1,
 'MFG_ENG', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

-- ═══ 9. CUSTOMER APPROVAL ═══
('mfg-ms-090', 'demo_co', 'tpl-mfg-full-001', 46, 'CA-SUBMIT', 'Sample Submission',
 'Submit samples and PPAP package to customer', 'customer_approval', 1, 1, 460, 1,
 'BD', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-091', 'demo_co', 'tpl-mfg-full-001', 47, 'CA-REVIEW', 'Customer Review',
 'Customer evaluates samples and documentation', 'customer_approval', 1, 10, 470, 1,
 'BD', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-092', 'demo_co', 'tpl-mfg-full-001', 48, 'CA-FEEDBACK', 'Customer Feedback',
 'Receive and analyze customer feedback', 'customer_approval', 1, 2, 480, 1,
 'BD', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-093', 'demo_co', 'tpl-mfg-full-001', 49, 'CA-CORRECTIONS', 'Approval Corrections',
 'Implement corrections based on customer feedback if needed', 'customer_approval', 1, 3, 490, 1,
 'TOOL_ENG', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-094', 'demo_co', 'tpl-mfg-full-001', 50, 'CA-FINAL', 'Final Approval',
 'Customer gives final production approval (PPAP PSW signed)', 'customer_approval', 1, 2, 500, 1,
 'BD', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

-- ═══ 10. PRODUCTION READINESS ═══
('mfg-ms-100', 'demo_co', 'tpl-mfg-full-001', 51, 'PR-PLAN', 'Production Planning',
 'Plan production layout, cycle times, batch sizes', 'production', 1, 3, 510, 1,
 'MFG_ENG', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-101', 'demo_co', 'tpl-mfg-full-001', 52, 'PR-WI', 'Work Instruction',
 'Create operator work instructions and visual aids', 'production', 1, 3, 520, 1,
 'MFG_ENG', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-102', 'demo_co', 'tpl-mfg-full-001', 53, 'PR-TRAIN', 'Operator Training',
 'Train operators on new process and quality requirements', 'production', 1, 2, 530, 1,
 'MFG_ENG', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-103', 'demo_co', 'tpl-mfg-full-001', 54, 'PR-QPLAN', 'Quality Control Plan',
 'Finalize production quality control plan and checkpoints', 'production', 1, 2, 540, 1,
 'MFG_ENG', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-104', 'demo_co', 'tpl-mfg-full-001', 55, 'PR-TRIAL', 'Production Trial',
 'Small batch production run to validate readiness', 'production', 1, 3, 550, 1,
 'MFG_ENG', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-105', 'demo_co', 'tpl-mfg-full-001', 56, 'PR-REVIEW', 'Production Readiness Review',
 'Management review confirming production readiness', 'production', 1, 1, 560, 1,
 'MGMT', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

-- ═══ 11. SOP ACTIVITIES ═══
('mfg-ms-110', 'demo_co', 'tpl-mfg-full-001', 57, 'SOP-RELEASE', 'Final Production Release',
 'Formal production release authorization', 'sop', 1, 1, 570, 1,
 'MGMT', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

('mfg-ms-111', 'demo_co', 'tpl-mfg-full-001', 58, 'SOP-START', 'Production Start',
 'Begin regular production to customer schedule', 'sop', 1, 1, 580, 1,
 'MFG_ENG', 'user_admin', 'user_admin', datetime('now'), datetime('now')),

-- ═══ MILESTONE SOP: Start of Production ═══
('mfg-ms-004', 'demo_co', 'tpl-mfg-full-001', 59, 'SOP-MILESTONE', 'SOP — Start of Production',
 'Production formally started. Project execution complete.', 'milestone', 1, 0, 590, 1,
 'MGMT', 'user_admin', 'user_admin', datetime('now'), datetime('now'));


-- ─── 3. Seed Template Dependencies ───────────────────────────────────────────
-- Dependencies define the scheduling relationships between activities.
-- Supports FS (Finish-to-Start), SS (Start-to-Start), FF (Finish-to-Finish), SF (Start-to-Finish).
--
-- Key dependency patterns:
--   A) Sequential chain through initiation and engineering (critical path candidate)
--   B) Parallel paths after T0 Design Freeze (tool design, material, quality planning)
--   C) Convergence point: First Trial requires tool + material + gauges all ready
--   D) Milestone dependencies: milestones participate in scheduling
--   E) At least one SS and one FF dependency for testing all types

INSERT OR IGNORE INTO project_template_task_dependencies (
  id, company_id, project_template_id, predecessor_task_id, successor_task_id,
  dependency_type, lag_days, is_active, created_by, updated_by, created_at, updated_at
) VALUES

-- ─── M0 Kickoff → Project Initiation ────────────────────────────────────────
('mfg-dep-001', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-001', 'mfg-ms-010', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),

-- ─── Project Initiation chain ────────────────────────────────────────────────
('mfg-dep-002', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-010', 'mfg-ms-011', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-003', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-011', 'mfg-ms-012', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-004', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-012', 'mfg-ms-013', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),

-- ─── Initiation → Engineering ────────────────────────────────────────────────
('mfg-dep-005', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-013', 'mfg-ms-020', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),

-- ─── Engineering sequential chain ────────────────────────────────────────────
('mfg-dep-006', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-020', 'mfg-ms-021', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-007', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-021', 'mfg-ms-022', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
-- Engineering Analysis starts when 3D Design starts (SS dependency — testing SS type)
('mfg-dep-008', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-021', 'mfg-ms-023', 'SS', 2, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-009', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-022', 'mfg-ms-024', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
-- Drawing Preparation also waits for Engineering Analysis (parallel convergence within engineering)
('mfg-dep-010', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-023', 'mfg-ms-024', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-011', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-024', 'mfg-ms-025', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),

-- ─── Drawing Approval → T0 Design Freeze ────────────────────────────────────
('mfg-dep-012', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-025', 'mfg-ms-002', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),

-- ─── T0 Design Freeze → PARALLEL PATHS ──────────────────────────────────────
-- Path A: Tool Design
('mfg-dep-013', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-002', 'mfg-ms-030', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
-- Path B: Material Planning & Procurement
('mfg-dep-014', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-002', 'mfg-ms-040', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
-- Path C: Quality Planning
('mfg-dep-015', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-002', 'mfg-ms-060', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),

-- ─── Tool Design chain ───────────────────────────────────────────────────────
('mfg-dep-016', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-030', 'mfg-ms-031', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-017', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-031', 'mfg-ms-032', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-018', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-032', 'mfg-ms-033', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-019', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-033', 'mfg-ms-034', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),

-- ─── Tool Design → Tool Manufacturing ────────────────────────────────────────
('mfg-dep-020', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-034', 'mfg-ms-050', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),

-- ─── Tool Manufacturing chain ────────────────────────────────────────────────
('mfg-dep-021', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-050', 'mfg-ms-051', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-022', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-051', 'mfg-ms-052', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
-- Grinding can start 1 day before EDM finishes (FF dependency — testing FF type)
('mfg-dep-023', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-052', 'mfg-ms-053', 'FF', 1, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-024', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-053', 'mfg-ms-054', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-025', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-054', 'mfg-ms-055', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),

-- ─── Material Procurement chain ──────────────────────────────────────────────
('mfg-dep-026', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-040', 'mfg-ms-041', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-027', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-041', 'mfg-ms-042', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-028', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-042', 'mfg-ms-043', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-029', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-043', 'mfg-ms-044', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-030', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-044', 'mfg-ms-045', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-031', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-045', 'mfg-ms-046', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),

-- ─── Quality Planning chain ──────────────────────────────────────────────────
('mfg-dep-032', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-060', 'mfg-ms-061', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-033', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-061', 'mfg-ms-062', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),

-- ─── CONVERGENCE POINT: T1 — Tool/Prototype Ready ───────────────────────────
-- T1 requires: Tool Inspection (done) + Material Inspection (done) + Gauge Manufacturing (done)
('mfg-dep-034', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-055', 'mfg-ms-003', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-035', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-046', 'mfg-ms-003', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-036', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-062', 'mfg-ms-003', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),

-- ─── T1 → Trial chain ───────────────────────────────────────────────────────
('mfg-dep-037', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-003', 'mfg-ms-070', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-038', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-070', 'mfg-ms-071', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-039', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-071', 'mfg-ms-072', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-040', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-072', 'mfg-ms-073', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-041', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-073', 'mfg-ms-074', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-042', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-074', 'mfg-ms-075', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),

-- ─── Trial → Quality Validation ──────────────────────────────────────────────
('mfg-dep-043', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-075', 'mfg-ms-080', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-044', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-080', 'mfg-ms-081', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-045', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-080', 'mfg-ms-082', 'SS', 1, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-046', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-082', 'mfg-ms-083', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-047', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-081', 'mfg-ms-084', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-048', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-083', 'mfg-ms-084', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),

-- ─── Quality Validation → Customer Approval ──────────────────────────────────
('mfg-dep-049', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-084', 'mfg-ms-090', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-050', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-090', 'mfg-ms-091', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-051', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-091', 'mfg-ms-092', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-052', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-092', 'mfg-ms-093', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-053', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-093', 'mfg-ms-094', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),

-- ─── Customer Approval → Production Readiness ────────────────────────────────
('mfg-dep-054', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-094', 'mfg-ms-100', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-055', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-100', 'mfg-ms-101', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
-- Work Instruction and Training can run in parallel (SS)
('mfg-dep-056', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-101', 'mfg-ms-102', 'SS', 1, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-057', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-100', 'mfg-ms-103', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
-- Production Trial requires WI + Training + QC Plan all ready
('mfg-dep-058', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-101', 'mfg-ms-104', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-059', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-102', 'mfg-ms-104', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-060', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-103', 'mfg-ms-104', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-061', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-104', 'mfg-ms-105', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),

-- ─── Production Readiness → SOP ──────────────────────────────────────────────
('mfg-dep-062', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-105', 'mfg-ms-110', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-063', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-110', 'mfg-ms-111', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now')),
('mfg-dep-064', 'demo_co', 'tpl-mfg-full-001', 'mfg-ms-111', 'mfg-ms-004', 'FS', 0, 1, 'user_admin', 'user_admin', datetime('now'), datetime('now'));
