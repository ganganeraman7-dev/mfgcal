-- Migration 078: Enable Dynamic Workflow Engine for ALL companies
--
-- ROOT CAUSE: Migration 069 added use_dynamic_workflow with DEFAULT 0.
-- No subsequent migration or code path ever set it to 1.
-- The Dynamic Workflow Engine (template-driven workflow, permissions,
-- dashboard routing, KPI profiles) has been fully implemented but
-- never activated in production.
--
-- EFFECT: All workflow requests will now execute the template-driven
-- engine path instead of the legacy hardcoded path.
--
-- DATA SAFETY: This migration does NOT modify any RFQ data, documents,
-- workflow history, notifications, timeline, commercial data, approvals,
-- reports, or analytics. It only changes which code path executes at runtime.
--
-- ROLLBACK: UPDATE companies SET use_dynamic_workflow = 0;

UPDATE companies SET use_dynamic_workflow = 1;
